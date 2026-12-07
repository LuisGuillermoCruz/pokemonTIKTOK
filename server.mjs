import { BUILD } from './build.js';
import http from 'node:http';
import { createReadStream, readFileSync } from 'node:fs';
import { stat, realpath } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import { createRounds, normalizeDisplayName } from './rounds.mjs';
import { createTrainerProgression } from './progression.mjs';
import { normalizeAvatarUrl } from './avatars.js';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const APP = 'pokemon-animation-lab';
const MAX_BODY = 8192;
const ACTIONS = new Set(['preview-start', 'preview-next', 'reset', 'tap', 'demo-duel', 'trainer-reroll', 'trainer-restore', 'gift']);
const RETIRED_ACTIONS = new Set(['move', 'attack', 'hit', 'heal', 'respawn']);
const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.png': 'image/png', '.gif': 'image/gif', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.md': 'text/plain; charset=utf-8',
};

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(data));
}

function validateAction(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return 'Acción inválida.';
  if (!ACTIONS.has(body.action) && !RETIRED_ACTIONS.has(body.action)) return 'Acción inválida.';
  if (body.source !== undefined && (typeof body.source !== 'string' || body.source.length > 80)) return 'source debe ser texto de hasta 80 caracteres.';
  if (['trainer-reroll', 'trainer-restore', 'gift'].includes(body.action)) {
    try { normalizeDisplayName(body.owner); } catch { return 'Indica el nombre del entrenador.'; }
  }
  if (body.action === 'gift' && !['rose', 'donut', 'corgi'].includes(body.gift)) return 'Regalos admitidos: rose (Rosa), donut (Donita) y corgi.';
  if (body.action === 'demo-duel' && body.pokemonIds !== undefined && (!Array.isArray(body.pokemonIds) || body.pokemonIds.length !== 2 || body.pokemonIds.some(id => !Number.isInteger(id) || id < 1 || id > 251) || body.pokemonIds[0] === body.pokemonIds[1])) return 'Elige dos Pokémon diferentes, con números del 1 al 251.';
  if (body.action === 'tap') {
    try { normalizeAvatarUrl(body.avatarUrl); } catch { return 'La foto debe ser una URL HTTPS válida.'; }
    if (body.count !== undefined && (!Number.isInteger(body.count) || body.count < 1 || body.count > 10000)) return 'count debe ser un entero entre 1 y 10000.';
    if (body.owner !== undefined) {
      try { normalizeDisplayName(body.owner); }
      catch { return 'owner debe tener de 1 a 40 caracteres, sin controles.'; }
    }
  }
  return null;
}

function readBody(req, maxBytes = MAX_BODY) {
  return new Promise((resolve, reject) => {
    let size = 0;
    let chunks = [];
    let oversized = false;
    req.on('data', chunk => {
      size += chunk.length;
      if (size > maxBytes) {
        if (!oversized) { oversized = true; chunks = []; reject(Object.assign(new Error(`El JSON supera ${maxBytes / 1024} KB.`), { status: 413 })); }
      } else if (!oversized) chunks.push(chunk);
    });
    req.on('end', () => {
      if (oversized) return;
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { reject(Object.assign(new Error('JSON inválido.'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

export function createDemoServer({ root = ROOT, catalog, randomIndex, roundOptions = {}, trainerProgression = true } = {}) {
  const clients = new Set();
  const pokemonCatalog = catalog ?? JSON.parse(readFileSync(path.join(root, 'assets', 'pokemon', 'catalog.json'), 'utf8'));
  const trainers = trainerProgression ? createTrainerProgression({ file: path.join(root, '.local', 'trainers.json'), randomIndex }) : null;
  const rounds = createRounds({ ...roundOptions, catalog: pokemonCatalog, randomIndex, trainers });
  let nextId = 0;
  let roundTimer;
  const broadcastRound = () => {
    const snapshot = rounds.snapshot();
    if (clients.size) {
      const frame = `event: round\ndata: ${JSON.stringify(snapshot)}\n\n`;
      for (const client of clients) {
        if (!client.destroyed && client.writableLength < 65536) client.write(frame);
      }
    }
    return snapshot;
  };
  const server = http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    let url;
    try { url = new URL(req.url, 'http://localhost'); }
    catch { json(res, 400, { error: 'URL inválida.' }); return; }
    const origin = req.headers.origin;
    if (origin) {
      const port = server.address()?.port;
      if (![ `http://localhost:${port}`, `http://127.0.0.1:${port}` ].includes(origin)) {
        json(res, 403, { error: 'Origen no permitido.' }); return;
      }
    }
    if (url.pathname === '/api/health' && req.method === 'GET') {
      json(res, 200, { ok: true, app: APP, protocol: 1, rounds: 2, build:BUILD }); return;
    }
    if (url.pathname === '/api/events' && req.method === 'GET') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive',
      });
      res.write(`: conectado\n\nevent: round\ndata: ${JSON.stringify(rounds.snapshot())}\n\n`);
      clients.add(res);
      const ping = setInterval(() => {
        if (!res.destroyed && res.writableLength < 65536) res.write(': keepalive\n\n');
      }, 15000);
      ping.unref();
      res.on('close', () => { clients.delete(res); clearInterval(ping); });
      return;
    }
    if (url.pathname === '/api/round' && req.method === 'GET') {
      json(res, 200, rounds.snapshot()); return;
    }
    if (url.pathname === '/api/trainer' && req.method === 'GET') {
      try { json(res, 200, { profile: rounds.trainerProfile(url.searchParams.get('owner') || 'Espectador') }); }
      catch (error) { json(res, 400, { error: error.message }); }
      return;
    }
    if (url.pathname === '/api/taps' && req.method === 'GET') {
      const state = rounds.snapshot();
      json(res, 200, { ...state.taps, threshold: state.threshold, spawned: state.roster.length, roster: state.roster, phase: state.phase }); return;
    }
    if (url.pathname === '/api/battle' && req.method === 'GET') {
      json(res, 200, rounds.snapshot().battle); return;
    }
    if (url.pathname === '/api/state') {
      json(res, 410, { error: 'El estado de la ronda lo controla el servidor. Usa GET /api/round.' }); return;
    }
    if (url.pathname === '/api/settings' && req.method === 'GET') {
      json(res, 200, { streamerName: rounds.snapshot().streamerName }); return;
    }
    if (url.pathname === '/api/settings' && req.method === 'POST') {
      if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) {
        json(res, 415, { error: 'Usa Content-Type: application/json.' }); return;
      }
      try {
        const body = await readBody(req);
        if (!body || typeof body !== 'object' || Array.isArray(body)) throw new TypeError('Configuración inválida.');
        const streamerName = normalizeDisplayName(body.streamerName);
        rounds.setStreamerName(streamerName);
        broadcastRound();
        json(res, 200, { ok: true, streamerName });
      } catch (error) {
        if (!res.headersSent) json(res, error.status || 400, { error: error.message || 'Nombre inválido.' });
      }
      return;
    }
    if (url.pathname === '/api/event' && req.method === 'POST') {
      if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) {
        json(res, 415, { error: 'Usa Content-Type: application/json.' }); return;
      }
      try {
        const body = await readBody(req);
        const error = validateAction(body);
        if (error) { json(res, 400, { error }); return; }
        if (RETIRED_ACTIONS.has(body.action)) {
          json(res, 409, { error: 'El duelo por rondas es automático: no permite mover, curar ni revivir participantes.' }); return;
        }
        const event = { id: ++nextId, action: body.action };
        if (body.source !== undefined) event.source = body.source;
        if (body.action === 'tap') {
          event.count = body.count ?? 1;
          event.owner = body.owner === undefined ? 'Espectador' : normalizeDisplayName(body.owner);
          const result = rounds.tap({ count: event.count, owner: event.owner, avatarUrl: body.avatarUrl });
          broadcastRound();
          json(res, 200, { ok: true, event, accepted: result.accepted, acceptedCount: result.acceptedCount, ignoredCount: result.ignoredCount, reason: result.reason, state: result.state, clients: clients.size });
          return;
        }
        if (body.action === 'gift' && ['donut','corgi'].includes(body.gift)) {
          event.gift = body.gift; event.owner = normalizeDisplayName(body.owner);
          rounds.donut(body.owner,body.gift==='corgi'?100:20);
        }
        else if (['trainer-reroll', 'trainer-restore', 'gift'].includes(body.action)) {
          if (rounds.snapshot().phase !== 'capture') { json(res, 409, { error: 'Espera a la pantalla de inicio para cambiar el Pokémon.' }); return; }
          if (body.action === 'gift') { event.gift = 'rose'; event.owner = normalizeDisplayName(body.owner); }
          rounds.changeTrainerPokemon(body.owner, body.action === 'trainer-restore');
        }
        else if (body.action === 'preview-start' || body.action === 'preview-next') rounds.previewStep(body.action === 'preview-start');
        else if (body.action === 'demo-duel') {
          if (body.pokemonIds !== undefined) event.pokemonIds = body.pokemonIds;
          rounds.startDemoDuel(body.pokemonIds);
        }
        else rounds.reset();
        const state = broadcastRound();
        json(res, 200, { ok: true, event, state, clients: clients.size });
      } catch (error) {
        if (!res.headersSent) json(res, error.status || 400, { error: error.message || 'No se pudo leer el evento.' });
      }
      return;
    }
    if (url.pathname.startsWith('/api/')) { json(res, 404, { error: 'Ruta no encontrada.' }); return; }
    if (!['GET', 'HEAD'].includes(req.method)) { json(res, 405, { error: 'Método no permitido.' }); return; }
    try {
      const pathname = decodeURIComponent(url.pathname);
      if (pathname.includes('\0') || pathname.includes('\\') || pathname.split('/').some(part => part.startsWith('.'))) {
        json(res, 403, { error: 'Ruta no permitida.' }); return;
      }
      const file = path.resolve(root, `.${pathname === '/' ? '/index.html' : pathname}`);
      if (!file.startsWith(`${path.resolve(root)}${path.sep}`) || !TYPES[path.extname(file).toLowerCase()]) {
        json(res, 404, { error: 'Archivo no encontrado.' }); return;
      }
      const [resolved, canonicalRoot] = await Promise.all([realpath(file), realpath(root)]);
      if (!resolved.startsWith(`${canonicalRoot}${path.sep}`)) { json(res, 403, { error: 'Ruta no permitida.' }); return; }
      const info = await stat(resolved);
      if (!info.isFile()) { json(res, 404, { error: 'Archivo no encontrado.' }); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file).toLowerCase()], 'Content-Length': info.size, 'Cache-Control': 'no-cache' });
      if (req.method === 'HEAD') res.end();
      else createReadStream(resolved).on('error', () => res.destroy()).pipe(res);
    } catch (error) {
      json(res, error instanceof URIError ? 400 : 404, { error: 'Archivo no encontrado.' });
    }
  });
  server.on('listening', () => {
    let lastTick = performance.now();
    let lastBroadcast = lastTick;
    roundTimer = setInterval(() => {
      const now = performance.now();
      rounds.tick(Math.max(0, now - lastTick));
      lastTick = now;
      if (now - lastBroadcast >= 90) {
        broadcastRound();
        lastBroadcast = now;
      }
    }, 50);
    roundTimer.unref();
  });
  server.on('close', () => {
    clearInterval(roundTimer);
    for (const client of clients) client.end();
    clients.clear();
  });
  return server;
}

function openBrowser(url) {
  const [command, args] = process.platform === 'darwin' ? ['open', [url]]
    : process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : ['xdg-open', [url]];
  const child = spawn(command, args, { stdio: 'ignore', detached: true });
  child.on('error', () => console.log(`Abre esta dirección en tu navegador: ${url}`));
  child.unref();
}

async function main() {
  const port = Number(process.env.PORT || 8765);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    console.error('PORT debe ser un número entre 1 y 65535.'); process.exitCode = 1; return;
  }
  const url = `http://127.0.0.1:${port}`;
  const shouldOpen = process.argv.includes('--open') && !process.argv.includes('--no-open');
  const server = createDemoServer();
  server.on('error', async error => {
    if (error.code === 'EADDRINUSE') {
      try {
        const response = await fetch(`${url}/api/health`, { signal: AbortSignal.timeout(2000) });
        const health = await response.json();
        if (response.ok && health.app === APP && health.protocol === 1) {
          if(health.build!==BUILD){console.error('Hay un servidor de una versión anterior abierto. Cierra la ventana anterior de Iniciar Pokemon y vuelve a ejecutar este archivo.');process.exitCode=1;return;}
          console.log(`La demo ya está abierta en ${url}`);
          if (shouldOpen) openBrowser(url);
          return;
        }
      } catch { /* Another application owns the port. */ }
      console.error(`El puerto ${port} está ocupado por otra aplicación. Usa otro PORT.`);
    } else console.error(`No se pudo iniciar el servidor: ${error.message}`);
    process.exitCode = 1;
  });
  server.listen(port, '127.0.0.1', () => {
    console.log(`\nPoké Arena · prueba local\n${url}\n\nMantén esta ventana abierta. Ctrl+C detiene el servidor.\n`);
    if (shouldOpen) openBrowser(url);
  });
  const stop = () => { server.close(); server.closeAllConnections?.(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();

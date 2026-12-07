// Original static artwork from Pokémon Database. Requires Node 18+ and curl.
// Run from any directory: node scripts/download-static-pokemon.mjs [--force]
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir, rename, unlink } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const directory = path.join(root, 'assets/pokemon/still');
const sourcesFile = path.join(root, 'assets/pokemon/static-sources.json');
const catalog = JSON.parse(await readFile(path.join(root, 'assets/pokemon/catalog.json'), 'utf8'));
if (catalog.length !== 251 || catalog.some((pokemon, index) => pokemon.id !== index + 1 || !/^[a-z0-9-]+$/.test(pokemon.slug))) {
  throw new Error('El catálogo debe contener los Pokémon 1–251 en orden, con slugs válidos.');
}
await mkdir(directory, { recursive: true });

const force = process.argv.includes('--force');
const previous = await readFile(sourcesFile, 'utf8').then(JSON.parse).catch(() => ({ files: [] }));
const cached = new Map((previous.files || []).map((entry) => [entry.id, entry]));
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
function pngInfo(bytes) {
  if (bytes.length < 45 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a' || bytes.toString('ascii', 12, 16) !== 'IHDR' || bytes.readUInt32BE(8) !== 13) {
    throw new Error('Cabecera PNG inválida.');
  }
  const width = bytes.readUInt32BE(16), height = bytes.readUInt32BE(20);
  if (width < 1 || height < 1 || width > 4096 || height > 4096) throw new Error('Dimensiones PNG inválidas.');
  let offset = 8;
  let hasImageData = false;
  let hasTransparency = [4, 6].includes(bytes[25]);
  let ended = false;
  while (offset + 12 <= bytes.length) {
    const length = bytes.readUInt32BE(offset);
    const type = bytes.toString('ascii', offset + 4, offset + 8);
    if (length > bytes.length - offset - 12) throw new Error('PNG truncado.');
    if (type === 'IDAT') hasImageData = true;
    if (type === 'tRNS') hasTransparency = true;
    offset += length + 12;
    if (type === 'IEND') { ended = length === 0; break; }
  }
  if (!ended || !hasImageData || offset !== bytes.length) throw new Error('PNG incompleto.');
  return { width, height, hasTransparency };
}
function download(url, destination) {
  return new Promise((resolve, reject) => {
    const request = spawn('curl', ['--fail', '--location', '--silent', '--show-error', '--retry', '2', '--connect-timeout', '10', '--max-time', '45', url, '--output', destination], { stdio: ['ignore', 'ignore', 'pipe'] });
    let message = '';
    request.stderr.on('data', (chunk) => { message += chunk; });
    request.on('error', reject);
    request.on('exit', (code) => code === 0 ? resolve() : reject(new Error(`curl ${code}: ${message.trim()}`)));
  });
}

const sources = [];
const errors = [];
let completed = 0;
let downloaded = 0;
async function getPokemon(pokemon) {
  const variants = [
    ...(pokemon.generation === 1 ? [{ game: "Let's Go Pikachu / Eevee", url: `https://img.pokemondb.net/sprites/lets-go-pikachu-eevee/normal/${pokemon.slug}.png` }] : []),
    { game: 'Pokémon HOME', url: `https://img.pokemondb.net/sprites/home/normal/${pokemon.slug}.png` },
  ];
  const file = `assets/pokemon/still/${pokemon.slug}.png`;
  const destination = path.join(directory, `${pokemon.slug}.png`);
  const temporary = `${destination}.part`;
  const old = cached.get(pokemon.id);
  let lastError;
  for (const variant of variants) {
    try {
      let bytes;
      if (!force && old?.url === variant.url && old.file === file) {
        bytes = await readFile(destination).catch(() => null);
        if (bytes && sha256(bytes) !== old.sha256) bytes = null;
        if (bytes) pngInfo(bytes);
      }
      if (!bytes) {
        await download(variant.url, temporary);
        bytes = await readFile(temporary);
        pngInfo(bytes);
        // Replace a previous image only after the complete new PNG is validated.
        await rename(temporary, destination);
        downloaded++;
      }
      const info = pngInfo(bytes);
      sources.push({ id: pokemon.id, name: pokemon.name, file, url: variant.url, gallery: `https://pokemondb.net/sprites/${pokemon.slug}`, game: variant.game, bytes: bytes.length, sha256: sha256(bytes), ...info });
      completed++;
      if (completed % 25 === 0 || completed === catalog.length) console.log(`Diseños estáticos verificados: ${completed}/${catalog.length}`);
      return;
    } catch (error) {
      lastError = error;
      await unlink(temporary).catch(() => {});
    }
  }
  errors.push({ id: pokemon.id, name: pokemon.name, error: lastError?.message || 'Error desconocido.' });
}
let cursor = 0;
await Promise.all(Array.from({ length: 6 }, async () => {
  while (cursor < catalog.length) await getPokemon(catalog[cursor++]);
}));
sources.sort((a, b) => a.id - b.id);
const summary = {
  provider: 'Pokémon Database',
  catalog: 'https://pokemondb.net/sprites',
  retrieved: new Date().toISOString().slice(0, 10),
  attribution: 'Pokémon images & names © Nintendo / Game Freak. Sprite hosting: Pokémon Database.',
  note: "Original static artwork: generation I from Let's Go Pikachu / Eevee, generation II from Pokémon HOME. HOME is the fallback for unavailable Let's Go images. These files are separate designs, not frames extracted from the Black / White GIFs. Combat gestures are applied by the game.",
  count: sources.length,
  games: Object.fromEntries([...new Set(sources.map((entry) => entry.game))].map((game) => [game, sources.filter((entry) => entry.game === game).length])),
  files: sources,
  ...(errors.length ? { errors } : {}),
};
await writeFile(`${sourcesFile}.part`, `${JSON.stringify(summary, null, 2)}\n`);
await rename(`${sourcesFile}.part`, sourcesFile);
console.log(JSON.stringify({ verified: completed, downloaded, games: summary.games, errors }, null, 2));
if (errors.length) process.exitCode = 1;

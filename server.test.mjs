import {BUILD} from './build.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, writeFile, symlink, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { createDemoServer } from './server.mjs';

async function fixture(t, roundOptions = {}) {
  const root = await mkdtemp(path.join(tmpdir(), 'pokemon-demo-'));
  await writeFile(path.join(root, 'index.html'), '<!doctype html><title>Prueba</title>');
  await writeFile(path.join(root, 'README.md'), '# Guía de uso');
  const catalog = Array.from({ length: 251 }, (_, i) => ({ id: i + 1, name: `Pokemon ${i + 1}`, generation: i < 151 ? 1 : 2 }));
  const server = createDemoServer({ root, catalog, randomIndex: () => 0, roundOptions:{battleIntroMs:0,finalRevealMs:0,...roundOptions}, trainerProgression: false });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const url = `http://127.0.0.1:${server.address().port}`;
  t.after(async () => {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
    await rm(root, { recursive: true, force: true });
  });
  return { root, url, server };
}
const post = (url, endpoint, body, headers = {}) => fetch(url + endpoint, {
  method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
});
const getRound = async url => (await fetch(url + '/api/round')).json();

async function stream(url) {
  const abort = new AbortController();
  const response = await fetch(url + '/api/events', { signal: abort.signal });
  assert.equal(response.status, 200);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let pending = '';
  return {
    close() { abort.abort(); },
    async next() {
      const deadline = Date.now() + 4000;
      while (true) {
        while (pending.includes('\n\n')) {
          const split = pending.indexOf('\n\n');
          const frame = pending.slice(0, split);
          pending = pending.slice(split + 2);
          if (frame.includes('event: round\n')) return JSON.parse(frame.split('\n').find(line => line.startsWith('data: ')).slice(6));
        }
        let timer;
        try {
          const result = await Promise.race([
            reader.read(),
            new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('SSE timeout')), Math.max(1, deadline - Date.now())); }),
          ]);
          if (result.done) throw new Error('SSE terminó antes del evento.');
          pending += decoder.decode(result.value, { stream: true });
        } finally { clearTimeout(timer); }
      }
    },
  };
}

async function until(capture, predicate) {
  const deadline = Date.now() + 4000;
  while (Date.now() < deadline) {
    const state = await capture.next();
    if (predicate(state)) return state;
  }
  throw new Error('No llegó el estado esperado.');
}

test('serves local files, identifies rounds and protects paths and origins', async t => {
  const { root, url } = await fixture(t);
  assert.equal((await fetch(url)).status, 200);
  const head = await fetch(url, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const guide = await fetch(url + '/README.md');
  assert.equal(guide.status, 200);
  assert.match(guide.headers.get('content-type'), /text\/plain/);
  assert.deepEqual(await (await fetch(url + '/api/health')).json(), { ok: true, app: 'pokemon-animation-lab', protocol: 1, rounds: 2, build:BUILD });
  assert.equal((await fetch(url + '/%2e%2e%2fsecret.html')).status, 403);
  assert.equal((await fetch(url + '/server.mjs')).status, 404);
  await symlink('/etc/hosts', path.join(root, 'outside.html'));
  assert.equal((await fetch(url + '/outside.html')).status, 403);
  assert.equal((await post(url, '/api/event', { action: 'tap' }, { Origin: 'https://example.com' })).status, 403);
  assert.equal((await post(url, '/api/settings', { streamerName: 'Ejemplo' }, { Origin: 'https://example.com' })).status, 403);
});

test('demo duel broadcasts exactly Charizard and Venusaur and locks new captures', async t => {
  const { url } = await fixture(t);
  const capture = await stream(url);
  t.after(() => capture.close());
  await capture.next();
  await post(url, '/api/event', { action: 'tap', count: 50, owner: 'Ana' });
  const response = await post(url, '/api/event', { action: 'demo-duel' });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.equal(result.state.phase, 'battle');
  assert.deepEqual(result.state.roster.map(p => p.pokemonId), [6, 3]);
  const streamed = await until(capture, state => state.round === result.state.round);
  assert.deepEqual(streamed.battle.fighters.map(f => f.pokemonId), [6, 3]);
  const blocked = await (await post(url, '/api/event', { action: 'tap', count: 500 })).json();
  assert.equal(blocked.accepted, false);
  assert.equal(blocked.state.roster.length, 2);
  const reset = await (await post(url, '/api/event', { action: 'reset' })).json();
  assert.equal(reset.state.phase, 'capture');
  assert.equal(reset.state.roster.length, 0);
});

test('captures every 50 taps, keeps remainder, caps at ten and locks excess taps', async t => {
  const { url } = await fixture(t);
  const capture = await stream(url);
  t.after(() => capture.close());
  const initial = await capture.next();
  assert.equal(initial.phase, 'capture');
  assert.equal(initial.roster.length, 0);
  assert.equal(initial.battle.fighters.length, 0);
  const waiting = await (await post(url, '/api/event', { action: 'tap', count: 49, owner: 'Ana' })).json();
  assert.equal(waiting.accepted, true);
  assert.equal(waiting.state.taps.progress, 49);
  assert.equal(waiting.state.roster.length, 0);
  const first = await (await post(url, '/api/event', { action: 'tap', count: 1, owner: '  Ana  ', source: 'like' })).json();
  assert.equal(first.state.roster.length, 1);
  assert.equal(first.state.roster[0].owner, 'Ana');
  assert.equal(first.state.roster[0].isStreamer, false);
  assert.equal(first.state.battle.attacks, 0);
  const batch = await (await post(url, '/api/event', { action: 'tap', count: 1000, owner: 'Luis' })).json();
  assert.equal(batch.acceptedCount, 450);
  assert.equal(batch.ignoredCount, 550);
  assert.equal(batch.state.phase, 'countdown');
  assert.equal(batch.state.roster.length, 10);
  assert.equal(batch.state.taps.total, 500);
  assert.equal(batch.state.taps.progress, 0);
  assert.ok(batch.state.phaseRemainingMs <= 10000 && batch.state.phaseRemainingMs > 9900);
  const locked = await (await post(url, '/api/event', { action: 'tap', count: 50, owner: 'Nuevo' })).json();
  assert.equal(locked.accepted, false);
  assert.equal(locked.acceptedCount, 0);
  assert.equal(locked.ignoredCount, 50);
  assert.equal(locked.state.roster.length, 10);
  assert.equal(locked.state.taps.total, 500);
  const full = await until(capture, state => state.phase === 'countdown');
  assert.equal(full.roster.length, 10);
  const reconnect = await stream(url);
  t.after(() => reconnect.close());
  const shared = await reconnect.next();
  assert.equal(shared.phase, 'countdown');
  assert.deepEqual(shared.roster, full.roster);
});

test('duel starts on the server without a controller, refuses joins and manual interference', async t => {
  const { url } = await fixture(t, { countdownMs: 120 });
  const response = await post(url, '/api/event', { action: 'tap', count: 500 });
  assert.equal(response.status, 200);
  const capture = await stream(url);
  t.after(() => capture.close());
  const start = await until(capture, state => state.phase === 'battle');
  assert.equal(start.battle.fighters.length, 10);
  const locked = await (await post(url, '/api/event', { action: 'tap', count: 100 })).json();
  assert.equal(locked.accepted, false);
  assert.equal(locked.state.roster.length, 10);
  for (const action of ['move', 'attack', 'hit', 'heal', 'respawn']) {
    assert.equal((await post(url, '/api/event', { action })).status, 409);
  }
  assert.equal((await post(url, '/api/state', { fighters: [] })).status, 410);
  const fighting = await until(capture, state => state.battle.attacks > 0 && state.battle.fighters.some(f => f.hp < 100));
  assert.equal(fighting.phase, 'battle');
  assert.ok(fighting.battle.time > start.battle.time);
  await post(url, '/api/event', { action: 'reset' });
  const reset = await getRound(url);
  assert.equal(reset.phase, 'capture');
  assert.equal(reset.roster.length, 0);
  assert.equal(reset.taps.total, 0);
  assert.equal(reset.battle.fighters.length, 0);
});

test('streamer settings label automatic idle entrants and survive a round reset', async t => {
  const { url } = await fixture(t, { idleMs: 250, countdownMs: 10000 });
  const changed = await (await post(url, '/api/settings', { streamerName: '  El Streamer  ' })).json();
  assert.deepEqual(changed, { ok: true, streamerName: 'El Streamer' });
  const capture = await stream(url);
  t.after(() => capture.close());
  const automatic = await until(capture, state => state.phase === 'countdown');
  assert.equal(automatic.roster.length, 2);
  assert.ok(automatic.roster.every(entry => entry.isStreamer && entry.owner === 'El Streamer'));
  assert.equal((await (await fetch(url + '/api/settings')).json()).streamerName, 'El Streamer');
  await post(url, '/api/event', { action: 'reset' });
  const fresh = await getRound(url);
  assert.equal(fresh.streamerName, 'El Streamer');
  assert.equal(fresh.roster.length, 0);
  await post(url, '/api/event', { action: 'tap', count: 50, owner: 'Ana' });
  const pair = await until(capture, state => state.phase === 'countdown' && state.roster.some(entry => entry.owner === 'Ana'));
  assert.equal(pair.roster.length, 2);
  assert.equal(pair.roster.filter(entry => entry.isStreamer).length, 1);
  assert.equal(pair.roster.find(entry => entry.isStreamer).owner, 'El Streamer');
});

test('validates deltas, owner names, settings, JSON sizes and media type', async t => {
  const { url } = await fixture(t);
  for (const count of [0, -1, 0.5, '50', null, true, 10001]) assert.equal((await post(url, '/api/event', { action: 'tap', count })).status, 400);
  for (const owner of ['', ' ', 1, null, 'a'.repeat(41), 'Ana\nBob']) assert.equal((await post(url, '/api/event', { action: 'tap', owner })).status, 400);
  for (const streamerName of ['', ' ', null, 42, 'x'.repeat(41), 'A\nB']) assert.equal((await post(url, '/api/settings', { streamerName })).status, 400);
  assert.equal((await post(url, '/api/event', { action: 'unknown' })).status, 400);
  assert.equal((await post(url, '/api/event', { action: 'gift', gift: 'other', owner: 'Ana' })).status, 400);
  assert.equal((await post(url, '/api/event', { action: 'gift', gift: 'rose' })).status, 400);
  assert.equal((await post(url, '/api/event', { action: 'tap', source: 123 })).status, 400);
  assert.equal((await post(url, '/api/event', { action: 'tap', source: 'x'.repeat(9000) })).status, 413);
  assert.equal((await fetch(url + '/api/event', { method: 'POST', body: '{}' })).status, 415);
  assert.equal((await fetch(url + '/api/settings', { method: 'POST', body: '{}' })).status, 415);
  assert.equal((await fetch(url + '/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{' })).status, 400);
  assert.equal((await getRound(url)).taps.total, 0);
});


test('selectable demo pairs are validated, broadcast and protected by the same origin rules', async t => {
  const { url } = await fixture(t);
  const capture = await stream(url);
  t.after(() => capture.close());
  await capture.next();
  const before = await getRound(url);
  for (const pokemonIds of [null, [], [25], [25, 9, 6], [0, 25], [25, 252], ['25', 9], [25, 25]]) {
    assert.equal((await post(url, '/api/event', { action: 'demo-duel', pokemonIds })).status, 400);
    const current = await getRound(url);
    assert.equal(current.round, before.round);
    assert.equal(current.phase, before.phase);
    assert.deepEqual(current.roster, before.roster);
  }
  assert.equal((await post(url, '/api/event', { action: 'demo-duel', pokemonIds: [25, 9] }, { Origin: 'https://example.com' })).status, 403);
  const response = await post(url, '/api/event', { action: 'demo-duel', pokemonIds: [25, 9] });
  assert.equal(response.status, 200);
  const result = await response.json();
  assert.deepEqual(result.event.pokemonIds, [25, 9]);
  assert.deepEqual(result.state.roster.map(p => p.pokemonId), [25, 9]);
  const streamed = await until(capture, state => state.round === result.state.round);
  assert.deepEqual(streamed.battle.fighters.map(f => f.pokemonId), [25, 9]);
});

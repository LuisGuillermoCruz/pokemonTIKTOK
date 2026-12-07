import test from 'node:test';
import assert from 'node:assert/strict';
import { createRounds, normalizeDisplayName } from './rounds.mjs';

const catalog = Array.from({ length: 251 }, (_, i) => ({ id: i + 1, name: `Pokémon ${i + 1}`, generation: i < 151 ? 1 : 2 }));
const create = options => createRounds({ catalog, battleIntroMs:0, finalRevealMs:0, randomIndex: () => 0, ...options });

test('capture starts empty, fills one slot per 50 taps and assigns the completing viewer', () => {
  const rounds = create();
  assert.equal(rounds.snapshot().phase, 'capture');
  assert.deepEqual(rounds.snapshot().roster, []);
  assert.deepEqual(rounds.snapshot().battle.fighters, []);
  rounds.tap({ count: 49, owner: 'Ana' });
  assert.equal(rounds.snapshot().roster.length, 0);
  const first = rounds.tap({ count: 1, owner: '  Beto  ' }).state;
  assert.equal(first.roster.length, 1);
  assert.deepEqual(first.taps, { total: 50, progress: 0 });
  assert.deepEqual(first.roster[0], { id: 'round-1-slot-1', pokemonId: 1, slot: 1, owner: 'Beto', isStreamer: false });
  const batch = rounds.tap({ count: 125, owner: 'Caro' }).state;
  assert.equal(batch.roster.length, 3);
  assert.deepEqual(batch.taps, { total: 175, progress: 25 });
  assert.deepEqual(batch.roster.map(p => p.owner), ['Beto', 'Caro', 'Caro']);
  rounds.tick(10000);
  assert.ok(rounds.snapshot().battle.fighters.every(f => f.hp === 100));
  assert.equal(rounds.snapshot().battle.attacks, 0);
});

test('ten slots close captures immediately and the ten-second countdown does no damage', () => {
  const rounds = create();
  const full = rounds.tap({ count: 750, owner: 'Ana' });
  assert.equal(full.accepted, true);
  assert.equal(full.acceptedCount, 500);
  assert.equal(full.ignoredCount, 250);
  assert.equal(full.state.roster.length, 10);
  assert.equal(full.state.phase, 'countdown');
  assert.equal(full.state.phaseRemainingMs, 10000);
  const before = full.state.roster;
  const blocked = rounds.tap({ count: 10000, owner: 'Tarde' });
  assert.equal(blocked.accepted, false);
  assert.equal(blocked.acceptedCount, 0);
  assert.equal(blocked.ignoredCount, 10000);
  assert.deepEqual(blocked.state.roster, before);
  const almost = rounds.tick(9999);
  assert.equal(almost.phase, 'countdown');
  assert.equal(almost.phaseRemainingMs, 1);
  assert.equal(almost.battle.time, 0);
  assert.ok(almost.battle.fighters.every(f => f.hp === 100));
  const start = rounds.tick(1);
  assert.equal(start.phase, 'battle');
  assert.equal(start.battle.time, 0);
  rounds.tick(1000);
  assert.equal(rounds.snapshot().battle.time, 1000);
});

test('two idle minutes with no captures add exactly two streamer Pokémon then count down', () => {
  const rounds = create({ streamerName: 'Canal de Luis' });
  assert.equal(rounds.tick(119999).roster.length, 0);
  const fallback = rounds.tick(1);
  assert.equal(fallback.phase, 'countdown');
  assert.equal(fallback.phaseRemainingMs, 10000);
  assert.equal(fallback.roster.length, 2);
  assert.ok(fallback.roster.every(p => p.isStreamer && p.owner === 'Canal de Luis'));
  assert.deepEqual(fallback.taps, { total: 0, progress: 0 });
  assert.equal(fallback.battle.fighters.length, 2);
});

test('a lone captured Pokémon gets only one streamer rival after two idle minutes', () => {
  const rounds = create({ streamerName: 'Mi Stream' });
  rounds.tap({ count: 50, owner: 'Lector' });
  assert.equal(rounds.tick(119999).phase, 'capture');
  const fallback = rounds.tick(1);
  assert.equal(fallback.phase, 'countdown');
  assert.equal(fallback.roster.length, 2);
  assert.equal(fallback.roster[0].owner, 'Lector');
  assert.equal(fallback.roster[0].isStreamer, false);
  assert.equal(fallback.roster[1].owner, 'Mi Stream');
  assert.equal(fallback.roster[1].isStreamer, true);
});

test('two to nine captured Pokémon start together after inactivity without extra replacements', () => {
  for (const count of [2, 5, 9]) {
    const rounds = create();
    rounds.tap({ count: count * 50, owner: 'Comunidad' });
    const before = rounds.snapshot().roster;
    const after = rounds.tick(120000);
    assert.equal(after.phase, 'countdown');
    assert.deepEqual(after.roster, before);
    assert.equal(after.roster.length, count);
  }
});

test('partial taps do not extend the two-minute capture window; locked taps cannot affect a round', () => {
  const rounds = create();
  rounds.tick(119999);
  rounds.tap({ count: 1, owner: 'Ana' });
  assert.equal(rounds.snapshot().idleRemainingMs, 1);
  assert.equal(rounds.tick(1).phase, 'countdown');
  const before = rounds.snapshot();
  rounds.tap({ count: 50, owner: 'Bloqueado' });
  assert.deepEqual(rounds.snapshot(), before);
});

test('a ten-Pokémon elimination round ends with one winner, frozen celebration and an empty new round', () => {
  const rounds = create({ celebrationMs: 8000 });
  rounds.tap({ count: 500, owner: 'Ana' });
  rounds.tick(10000);
  let result;
  for (let i = 0; i < 6000; i++) {
    result = rounds.tick(50);
    if (result.phase === 'celebration') break;
  }
  assert.equal(result.phase, 'celebration');
  assert.equal(result.battle.totalDefeats, 9);
  assert.equal(result.battle.fighters.filter(f => f.hp > 0).length, 1);
  assert.ok(result.battle.fighters.filter(f => f.hp === 0).every(f => f.respawnAt === 0 && f.motion === 'faint'));
  assert.equal(result.winner.id, result.battle.fighters.find(f => f.hp > 0).id);
  assert.equal(result.winner.owner, 'Ana');
  assert.ok(result.winner.hp > 0);
  assert.equal(result.phaseRemainingMs, 8000);
  assert.equal(rounds.tap({ count: 500, owner: 'No entra' }).accepted, false);
  const frozen = result.battle;
  const almost = rounds.tick(7999);
  assert.equal(almost.phase, 'celebration');
  assert.equal(almost.phaseRemainingMs, 1);
  assert.deepEqual(almost.battle, frozen);
  const next = rounds.tick(1);
  assert.equal(next.phase, 'capture');
  assert.equal(next.round, 2);
  assert.deepEqual(next.roster, []);
  assert.deepEqual(next.battle.fighters, []);
  assert.deepEqual(next.taps, { total: 0, progress: 0 });
  assert.equal(next.idleRemainingMs, 120000);
  assert.equal(next.winner, null);
  assert.deepEqual(next.lastResult, result.winner);
});

test('large ticks cross exact phase boundaries and new rounds use unique participant IDs', () => {
  const rounds = create({ idleMs: 100, countdownMs: 100, celebrationMs: 100 });
  const atBattle = rounds.tick(200);
  assert.equal(atBattle.phase, 'battle');
  assert.equal(atBattle.roster.length, 2);
  assert.equal(atBattle.battle.time, 0);
  const firstIds = atBattle.roster.map(p => p.id);
  rounds.reset();
  const second = rounds.tick(200);
  assert.equal(second.round, 2);
  assert.equal(second.phase, 'battle');
  assert.ok(second.roster.every(p => !firstIds.includes(p.id)));
  assert.equal(rounds.snapshot().streamerName, 'Streamer');
});

test('the demo replaces the current round with exactly Charizard and Venusaur fighting immediately', () => {
  const rounds = create({ streamerName: 'Canal de Luis' });
  rounds.tap({ count: 500, owner: 'Anterior' });
  const previous = rounds.tick(13000);
  assert.ok(previous.battle.attacks > 0);
  const demo = rounds.startDemoDuel();
  assert.equal(demo.round, previous.round + 1);
  assert.equal(demo.phase, 'battle');
  assert.equal(demo.phaseRemainingMs, 0);
  assert.equal(demo.battle.time, 0);
  assert.equal(demo.battle.attacks, 0);
  assert.equal(demo.battle.totalDefeats, 0);
  assert.deepEqual(demo.battle.effects, []);
  assert.deepEqual(demo.roster, [
    { id: 'round-2-slot-1', pokemonId: 6, slot: 1, owner: 'Prueba', isStreamer: false },
    { id: 'round-2-slot-2', pokemonId: 3, slot: 2, owner: 'Prueba', isStreamer: false },
  ]);
  assert.deepEqual(demo.battle.fighters.map(f => f.pokemonId), [6, 3]);
  assert.ok(demo.battle.fighters.every(f => f.hp === 100));
  assert.deepEqual(demo.taps, { total: 100, progress: 0 });
  assert.equal(demo.streamerName, 'Canal de Luis');
  const blocked = rounds.tap({ count: 500, owner: 'No entra' });
  assert.equal(blocked.accepted, false);
  assert.equal(blocked.acceptedCount, 0);
  assert.equal(blocked.ignoredCount, 500);
  assert.deepEqual(blocked.state, demo);
});

test('the demo showcases varied attacks, eliminates one rival and returns to ordinary captures', () => {
  const rounds = create();
  const start = rounds.startDemoDuel();
  const observedStyles = new Set();
  let result = start;
  for (let i = 0; i < 1000 && result.phase === 'battle'; i++) {
    result = rounds.tick(50);
    for (const effect of result.battle.effects) if (effect.type === 'projectile') observedStyles.add(effect.style);
  }
  for (const style of ['flamethrower', 'fire-spin', 'fire-blast', 'heat-wave', 'dragon-claw', 'air-slash', 'dragon-pulse', 'flare-blitz', 'vine-whip', 'leaf', 'solar-beam', 'petal-storm', 'seed-bomb', 'sludge-bomb', 'earthquake', 'energy-ball']) assert.ok(observedStyles.has(style), `show ${style} attacks`);
  assert.equal(result.phase, 'celebration');
  assert.equal(result.battle.totalDefeats, 1);
  assert.equal(result.battle.fighters.filter(f => f.hp > 0).length, 1);
  assert.ok(result.battle.fighters.filter(f => f.hp === 0).every(f => f.respawnAt === 0 && f.motion === 'faint'));
  assert.ok([6, 3].includes(result.winner.pokemonId));
  assert.equal(result.winner.id, result.battle.fighters.find(f => f.hp > 0).id);
  assert.equal(rounds.tap({ count: 50, owner: 'No entra' }).accepted, false);
  const next = rounds.tick(result.phaseRemainingMs);
  assert.equal(next.phase, 'capture');
  assert.equal(next.round, start.round + 1);
  assert.deepEqual(next.roster, []);
  assert.deepEqual(next.battle.fighters, []);
  assert.deepEqual(next.taps, { total: 0, progress: 0 });
  assert.deepEqual(next.lastResult, result.winner);
  const captured = rounds.tap({ count: 50, owner: 'Ana' });
  assert.equal(captured.accepted, true);
  assert.equal(captured.state.roster.length, 1);
  assert.equal(captured.state.roster[0].pokemonId, 1);
  assert.equal(captured.state.roster[0].owner, 'Ana');
});

test('showcase balance does not leak into the next normal round after the demo celebration', () => {
  let selection = 0;
  const rounds = create({ randomIndex: () => [5, 2][selection++ % 2] });
  let result = rounds.startDemoDuel();
  for (let i = 0; i < 1800 && result.phase === 'battle'; i++) result = rounds.tick(50);
  assert.equal(result.phase, 'celebration');
  assert.equal(rounds.tick(result.phaseRemainingMs).phase, 'capture');
  const captured = rounds.tap({ count: 100, owner: 'Normal' }).state;
  assert.deepEqual(captured.roster.map(p => p.pokemonId), [6, 3]);
  assert.equal(rounds.tick(130000).phase, 'battle');
  let normal;
  for (let i = 0; i < 100; i++) {
    normal = rounds.tick(50);
    if (normal.battle.fighters.every(f => f.hp < 100)) break;
  }
  assert.ok(normal.battle.fighters.every(f => f.attackSerial === 1));
  assert.ok(normal.battle.fighters.every(f => 100 - f.hp >= 14 && 100 - f.hp <= 22));
});

test('display names, tap deltas, catalog and clocks are validated without corrupting the state', () => {
  const rounds = create();
  const before = rounds.snapshot();
  for (const count of [0, -1, .5, '50', true, null, 10001, Infinity]) {
    assert.throws(() => rounds.tap({ count }));
    assert.deepEqual(rounds.snapshot(), before);
  }
  for (const name of ['', '   ', 'x'.repeat(41), 'Ana\nBeto', null]) assert.throws(() => normalizeDisplayName(name));
  assert.equal(normalizeDisplayName('  Stream 🌟  '), 'Stream 🌟');
  rounds.setStreamerName('Luis');
  assert.equal(rounds.tick(120000).roster[0].owner, 'Luis');
  for (const dt of [-1, Infinity, NaN]) assert.throws(() => rounds.tick(dt));
  assert.throws(() => create({ catalog: catalog.slice(0, 200) }));
  assert.throws(() => create({ idleMs: 0 }));
  assert.throws(() => create({ countdownMs: -1 }));
});


test('the selectable demo validates its pair before changing the round', () => {
  const rounds = create();
  rounds.tap({ count: 50, owner: 'Ana' });
  const before = rounds.snapshot();
  for (const pair of [null, [], [25], [25, 9, 6], [0, 25], [25, 252], ['25', 9], [25, 25], [NaN, 9]]) {
    assert.throws(() => rounds.startDemoDuel(pair));
    assert.deepEqual(rounds.snapshot(), before);
  }
  const demo = rounds.startDemoDuel([25, 9]);
  assert.equal(demo.phase, 'battle');
  assert.equal(demo.round, before.round + 1);
  assert.deepEqual(demo.roster.map(p => p.pokemonId), [25, 9]);
  assert.deepEqual(demo.battle.fighters.map(f => f.pokemonId), [25, 9]);
  assert.ok(demo.battle.fighters.every(f => f.hp === 100));
  assert.equal(rounds.tap({ count: 50 }).accepted, false);
});

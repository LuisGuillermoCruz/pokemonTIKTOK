import test from 'node:test';
import assert from 'node:assert/strict';
import { createTapCounter, validateCatalog } from './taps.mjs';

const catalog = Array.from({ length: 251 }, (_, i) => ({ id: i + 1, generation: i < 151 ? 1 : 2 }));
const counter = (randomIndex = () => 0) => createTapCounter({ catalog, randomIndex });

test('49 taps wait, the 50th spawns, and a batch preserves all thresholds and remainder', () => {
  const taps = counter();
  assert.deepEqual(taps.add(49), { total: 49, progress: 49, threshold: 50, spawned: 0, roster: [], lastSpawn: null });
  const fiftieth = taps.add();
  assert.equal(fiftieth.total, 50);
  assert.equal(fiftieth.progress, 0);
  assert.deepEqual(fiftieth.lastSpawn, { instanceId: 'spawn-1', pokemonId: 1, spawnIndex: 1 });
  const batch = taps.add(125);
  assert.equal(batch.total, 175);
  assert.equal(batch.progress, 25);
  assert.equal(batch.spawned, 3);
  assert.deepEqual(batch.roster.map(entity => entity.pokemonId), [1, 2, 1]);
});

test('a fresh 125-tap batch spawns twice and leaves 25; both generations are eligible', () => {
  const max = counter(length => length - 1);
  const batch = max.add(125);
  assert.equal(batch.spawned, 2);
  assert.equal(batch.progress, 25);
  assert.deepEqual(batch.roster.map(entity => entity.pokemonId), [251, 250]);
  assert.equal(counter().add(50).lastSpawn.pokemonId, 1);
});

test('catalog includes every national ID exactly once and excludes later generations', () => {
  assert.deepEqual(validateCatalog(catalog), Array.from({ length: 251 }, (_, i) => i + 1));
  assert.throws(() => createTapCounter({ catalog: catalog.slice(0, 151) }), /251/);
  assert.throws(() => createTapCounter({ catalog: [...catalog.slice(0, 250), { id: 252, generation: 3 }] }), /1 al 251/);
  assert.throws(() => createTapCounter({ catalog: [...catalog.slice(0, 250), catalog[0]] }), /una sola entrada/);
  assert.throws(() => createTapCounter({ catalog: catalog.map(p => p.id === 152 ? { ...p, generation: 1 } : p) }), /generación correcta/);
});

test('large batches keep only the newest 10 entries and reset clears the counter', () => {
  const taps = counter();
  const batch = taps.add(10000);
  assert.equal(batch.total, 10000);
  assert.equal(batch.spawned, 200);
  assert.equal(batch.roster.length, 10);
  assert.deepEqual(batch.roster.map(entity => entity.spawnIndex), [191, 192, 193, 194, 195, 196, 197, 198, 199, 200]);
  batch.roster[0].pokemonId = 999;
  assert.notEqual(taps.snapshot().roster[0].pokemonId, 999);
  assert.deepEqual(taps.reset(), { total: 0, progress: 0, threshold: 50, spawned: 0, roster: [], lastSpawn: null });
  assert.equal(taps.add(50).lastSpawn.instanceId, 'spawn-1');
});

test('invalid tap counts cannot change totals', () => {
  const taps = counter();
  taps.add(25);
  for (const invalid of [0, -1, 0.5, '50', null, true, NaN, Infinity, 10001]) {
    assert.throws(() => taps.add(invalid), /entero/);
    assert.equal(taps.snapshot().total, 25);
  }
});

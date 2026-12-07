import test from 'node:test';
import assert from 'node:assert/strict';
import { findEvolutions } from './evolution-scene.js';
const state = (pokemonId, path, round = 1) => ({ round, progression: true,
  roster: [{ id:`round-${round}-slot-1`, owner:'Ana', pokemonId }],
  trainerProfiles: [{owner:'Ana',path}] });
test('one evolution is detected once, and reconnects or new rounds do not replay it', () => {
  const before = state(194,[194]), after = state(195,[194,195]);
  assert.deepEqual(findEvolutions(before,after),[{from:194,to:195,owner:'Ana'}]);
  assert.deepEqual(findEvolutions(after,after),[]);
  assert.deepEqual(findEvolutions(null,after),[]);
  assert.deepEqual(findEvolutions(before,state(195,[194,195],2)),[]);
});
test('a tap batch can reveal both stages, while swapping or restoring is not an evolution', () => {
  assert.deepEqual(findEvolutions(state(1,[1]),state(3,[1,2,3])),[
    {from:1,to:2,owner:'Ana'},{from:2,to:3,owner:'Ana'},
  ]);
  assert.deepEqual(findEvolutions(state(194,[194]),state(1,[1])),[]);
  assert.deepEqual(findEvolutions(state(195,[194,195]),state(194,[194])),[]);
});

test('mega activation produces one animation and is not replayed by a repeated gift', () => {
 const before=state(3,[1,2,3]), after=state(3,[1,2,3]);
 after.roster[0].mega='venusaur-mega';
 assert.deepEqual(findEvolutions(before,after),[{from:3,to:3,owner:'Ana',mega:'venusaur-mega'}]);
 assert.deepEqual(findEvolutions(after,after),[]);
});

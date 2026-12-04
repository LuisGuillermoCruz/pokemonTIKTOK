import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle } from './battle.mjs';

const spawn = (spawnIndex, pokemonId = 25) => ({ instanceId: `spawn-${spawnIndex}`, pokemonId, spawnIndex });

test('starters automatically approach, attack each other and lose real health', () => {
  const battle = createBattle();
  const before = battle.snapshot();
  assert.equal(before.fighters.length, 2);
  assert.equal(before.attacks, 0);
  battle.tick(6000);
  const after = battle.snapshot();
  assert.ok(after.attacks > 0);
  assert.ok(after.fighters.some(f => f.hp < 100));
  assert.ok(after.fighters.every(f => f.targetId !== f.id));
  assert.notDeepEqual(after.fighters.map(f => [f.x, f.y]), before.fighters.map(f => [f.x, f.y]));
});

test('tap arrivals attack and are attacked automatically without a demo toggle', () => {
  const battle = createBattle();
  battle.syncRoster([spawn(1, 25), spawn(2, 152)]);
  let guestAttacked = false;
  let guestDamaged = false;
  for (let i = 0; i < 400; i++) {
    const state = battle.tick(50);
    guestAttacked ||= state.fighters.some(f => f.spawnIndex > 0 && f.motion === 'attack');
    guestDamaged ||= state.fighters.some(f => f.spawnIndex > 0 && f.hp < 100);
  }
  assert.ok(guestAttacked);
  assert.ok(guestDamaged);
});

test('defeats count kills, hold faint fighters, then respawn at full health', () => {
  const battle = createBattle();
  let defeated;
  for (let i = 0; i < 1000 && !defeated; i++) {
    const state = battle.tick(50);
    defeated = state.fighters.find(f => f.hp === 0);
  }
  assert.ok(defeated, 'one fighter should lose the automatic duel');
  const atDefeat = battle.snapshot();
  assert.equal(defeated.motion, 'faint');
  assert.equal(atDefeat.totalDefeats, 1);
  assert.equal(atDefeat.fighters.reduce((sum, f) => sum + f.kills, 0), 1);
  battle.action({ action: 'attack', actor: defeated.id });
  assert.equal(battle.snapshot().attacks, atDefeat.attacks, 'a fainted fighter cannot launch an attack');
  battle.tick(defeated.respawnAt - atDefeat.time - 50);
  assert.equal(battle.snapshot().fighters.find(f => f.id === defeated.id).hp, 0);
  battle.tick(50);
  const reborn = battle.snapshot().fighters.find(f => f.id === defeated.id);
  assert.equal(reborn.hp, 100);
  assert.equal(reborn.motion, 'respawn');
  assert.equal(reborn.respawnAt, 0);
});

test('roster changes preserve existing combat state and invalidate removed targets', () => {
  const battle = createBattle();
  battle.syncRoster([spawn(1, 25), spawn(2, 152)]);
  battle.tick(3000);
  const existing = battle.snapshot().fighters.find(f => f.id === 'spawn-2');
  battle.syncRoster([spawn(2, 152), spawn(3, 251)]);
  const after = battle.snapshot();
  assert.deepEqual(after.fighters.find(f => f.id === 'spawn-2'), existing);
  assert.ok(!after.fighters.some(f => f.id === 'spawn-1'));
  assert.ok(after.fighters.every(f => f.targetId !== 'spawn-1'));
  battle.tick(500);
  assert.ok(!battle.snapshot().fighters.some(f => f.id === 'spawn-1'));
  battle.syncRoster([spawn(2, 1), spawn(3, 251)]);
  const replaced = battle.snapshot().fighters.find(f => f.id === 'spawn-2');
  assert.equal(replaced.pokemonId, 1);
  assert.equal(replaced.hp, 100);
});

test('delayed projectiles cannot damage a manually respawned life', () => {
  const battle = createBattle();
  let launched;
  for (let i = 0; i < 200 && !launched; i++) {
    const state = battle.tick(50);
    const attacker = state.fighters.find(f => f.motion === 'attack');
    if (attacker) launched = state.fighters.find(f => f.id === attacker.targetId);
  }
  assert.ok(launched);
  battle.action({ action: 'respawn', actor: launched.id });
  battle.tick(400);
  assert.equal(battle.snapshot().fighters.find(f => f.id === launched.id).hp, 100);
});

test('crowded automatic battles stay bounded, deterministic and serializable', () => {
  const a = createBattle();
  const b = createBattle();
  const roster = Array.from({ length: 10 }, (_, i) => spawn(i + 1, 15 + i * 23));
  a.syncRoster(roster); b.syncRoster(roster);
  a.tick(60000); b.tick(60000);
  assert.deepEqual(a.snapshot(), b.snapshot());
  const state = a.snapshot();
  assert.equal(state.fighters.length, 12);
  assert.ok(state.effects.length <= 60);
  assert.ok(JSON.stringify(state).length < 32768);
  for (const fighter of state.fighters) {
    assert.ok(fighter.x >= 12 && fighter.x <= 88);
    assert.ok(fighter.y >= 30 && fighter.y <= 86);
    assert.ok(fighter.hp >= 0 && fighter.hp <= fighter.maxHp);
    assert.notEqual(fighter.targetId, fighter.id);
    for (const value of Object.values(fighter)) if (typeof value === 'number') assert.ok(Number.isFinite(value));
  }
  assert.throws(() => a.tick(Infinity));
  assert.throws(() => a.tick(-1));
  a.reset();
  assert.equal(a.snapshot().fighters.length, 2);
  assert.equal(a.snapshot().time, 0);
  assert.equal(a.snapshot().attacks, 0);
  assert.equal(a.snapshot().totalDefeats, 0);
});

test('elimination battles contain only captured entrants and cannot revive defeated fighters', () => {
  const battle = createBattle({ elimination: true });
  assert.equal(battle.snapshot().fighters.length, 0);
  battle.syncRoster([
    { id: 'round-1-slot-1', pokemonId: 25, slot: 1, owner: 'Ana' },
    { id: 'round-1-slot-2', pokemonId: 152, slot: 2, owner: 'Luis' },
  ]);
  assert.deepEqual(battle.snapshot().fighters.map(f => f.owner), ['Ana', 'Luis']);
  let defeated;
  for (let i = 0; i < 1000 && !defeated; i++) defeated = battle.tick(50).fighters.find(f => f.hp === 0);
  assert.ok(defeated);
  assert.equal(defeated.respawnAt, 0);
  for (const action of ['heal', 'respawn', 'move', 'attack']) battle.action({ action, actor: defeated.id, dx: 1, dy: 1 });
  battle.tick(10000);
  const result = battle.snapshot();
  assert.equal(result.fighters.find(f => f.id === defeated.id).hp, 0);
  assert.equal(result.fighters.filter(f => f.hp > 0).length, 1);
  assert.equal(result.totalDefeats, 1);
});

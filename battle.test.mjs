import test from 'node:test';
import assert from 'node:assert/strict';
import { createBattle } from './battle.mjs';
import { getPokemonMoves } from './movesets.js';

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

test('every species can participate in an authoritative elimination duel', () => {
  for (let pokemonId = 1; pokemonId <= 251; pokemonId++) {
    const battle = createBattle({ elimination: true, showcase: true });
    battle.syncRoster([
      { id: 'round-1-slot-1', pokemonId, slot: 1, owner: 'Ana' },
      { id: 'round-1-slot-2', pokemonId: pokemonId === 6 ? 3 : 6, slot: 2, owner: 'Luis' },
    ]);
    let state;
    const seen = new Map();
    for (let i = 0; i < 1800; i++) {
      state = battle.tick(50);
      const fighter = state.fighters[0];
      if (fighter.attackSerial) seen.set(fighter.attackSerial, fighter.attackName);
      if (state.totalDefeats) break;
    }
    assert.ok(state.fighters[0].attackSerial > 0, `#${pokemonId} must cast its repertoire`);
    if (![132, 235].includes(pokemonId)) {
      const expected = getPokemonMoves(pokemonId).map(move => move.name);
      assert.deepEqual([...seen.values()].slice(0, expected.length), expected, `#${pokemonId} uses its complete repertoire before repeating`);
    }
    assert.equal(state.fighters.filter(f => f.hp > 0).length, 1, `#${pokemonId} duel finishes within 90 seconds`);
    assert.ok(state.fighters.every(f => f.maxHp === 100 && f.respawnAt === 0));
    assert.ok(state.effects.length <= 60);
  }
});

test('damage lands with the selected attack travel time and preserves the attacker palette', () => {
  const battle = createBattle({ elimination: true });
  battle.syncRoster([
    { id: 'round-1-slot-1', pokemonId: 6, slot: 1, owner: 'Ana' },
    { id: 'round-1-slot-2', pokemonId: 9, slot: 2, owner: 'Luis' },
  ]);
  let projectile;
  for (let i = 0; i < 150 && !projectile; i++) projectile = battle.tick(50).effects.find(e => e.type === 'projectile' && e.style === 'flamethrower');
  assert.ok(projectile);
  const state = battle.snapshot();
  const targetId = state.fighters[0].targetId;
  const hp = state.fighters.find(f => f.id === targetId).hp;
  const untilImpact = projectile.start + Math.round(projectile.duration * .9) - state.time;
  battle.tick(untilImpact - 1);
  assert.equal(battle.snapshot().fighters.find(f => f.id === targetId).hp, hp);
  const landed = battle.tick(1);
  assert.ok(landed.fighters.find(f => f.id === targetId).hp < hp);
  const impact = landed.effects.find(e => e.type === 'impact' && e.style === 'flamethrower');
  assert.ok(impact);
  assert.equal(impact.hue, projectile.hue);
  assert.equal(impact.attackName, projectile.attackName);
});

const signatureRoster = [
  { id: 'round-1-slot-1', pokemonId: 6, slot: 1, owner: 'Prueba' },
  { id: 'round-1-slot-2', pokemonId: 3, slot: 2, owner: 'Prueba' },
];
const expectedRotations = [
  [
    ['flamethrower', 'Lanzallamas'], ['fire-spin', 'Giro Fuego'],
    ['fire-blast', 'Llamarada'], ['heat-wave', 'Onda Ígnea'],
    ['dragon-claw', 'Garra Dragón'], ['air-slash', 'Tajo Aéreo'],
    ['dragon-pulse', 'Pulso Dragón'], ['flare-blitz', 'Envite Ígneo'],
  ],
  [
    ['vine-whip', 'Látigo Cepa'], ['leaf', 'Hoja Afilada'],
    ['solar-beam', 'Rayo Solar'], ['petal-storm', 'Tormenta Floral'],
    ['seed-bomb', 'Bomba Germen'], ['sludge-bomb', 'Bomba Lodo'],
    ['earthquake', 'Terremoto'], ['energy-ball', 'Energibola'],
  ],
];

test('showcase rivals display eight distinct moves each before a single knockout within ninety seconds', () => {
  const battle = createBattle({ elimination: true, showcase: true });
  battle.syncRoster(signatureRoster);
  const rotations = [new Map(), new Map()];
  const timings = new Set();
  const palettes = new Set();
  let sawCompleteRotationsAlive = false;
  let state;
  for (let i = 0; i < 1800; i++) {
    state = battle.tick(50);
    state.fighters.forEach((fighter, index) => {
      if (fighter.attackSerial) rotations[index].set(fighter.attackSerial, [fighter.attackStyle, fighter.attackName]);
    });
    for (const effect of state.effects.filter(e => e.type === 'projectile')) {
      assert.ok(effect.duration >= 700 && effect.duration <= 1200);
      timings.add(effect.duration);
      palettes.add(effect.hue);
    }
    if (rotations.every(rotation => rotation.size >= 8) && state.fighters.every(f => f.hp > 0)) sawCompleteRotationsAlive = true;
    if (state.totalDefeats) break;
  }
  assert.ok(sawCompleteRotationsAlive, 'both complete repertoires must fit in one 100-PS duel');
  for (let index = 0; index < 2; index++) {
    const rotation = [...rotations[index].values()];
    assert.deepEqual(rotation.slice(0, 8), expectedRotations[index]);
    assert.equal(new Set(rotation.slice(0, 8).map(([style]) => style)).size, 8);
    assert.deepEqual(rotation[8], expectedRotations[index][0], 'only repeat after all eight moves');
  }
  assert.ok(timings.size >= 6, 'moves have distinct visual timing');
  assert.ok(palettes.size >= 10, 'moves carry their own palettes');
  assert.ok(state.time < 90000);
  assert.equal(state.totalDefeats, 1);
  assert.equal(state.fighters.filter(f => f.hp > 0).length, 1);
  assert.ok(state.fighters.every(f => f.maxHp === 100));
  const defeatedId = state.fighters.find(f => f.hp === 0).id;
  const later = battle.tick(10000);
  assert.equal(later.fighters.find(f => f.id === defeatedId).hp, 0);
  assert.equal(later.fighters.find(f => f.id === defeatedId).respawnAt, 0);
});

test('normal rounds retain the original signature-species damage and cadence while showcase tuning stays opt-in', () => {
  const runFirstVolley = showcase => {
    const battle = createBattle({ elimination: true, showcase });
    battle.syncRoster(signatureRoster);
    const projectiles = new Map();
    let state;
    for (let i = 0; i < 100; i++) {
      state = battle.tick(50);
      for (const effect of state.effects) if (effect.type === 'projectile') projectiles.set(effect.style, effect);
      if (state.fighters.every(f => f.hp < 100)) break;
    }
    assert.ok(state.fighters.every(f => f.attackSerial === 1));
    return { ...state, projectiles };
  };
  const normal = runFirstVolley(false);
  const showcase = runFirstVolley(true);
  for (let index = 0; index < 2; index++) {
    const fighter = normal.fighters[index];
    const effect = normal.projectiles.get(fighter.attackStyle);
    assert.ok(effect);
    assert.equal(fighter.cooldown - effect.start, 1200 + fighter.pokemonId * 71 % 550);
    assert.ok(100 - normal.fighters[1 - index].hp >= 14);
    assert.ok(100 - normal.fighters[1 - index].hp <= 22);
    const showcaseFighter = showcase.fighters[index];
    const showcaseEffect = showcase.projectiles.get(showcaseFighter.attackStyle);
    assert.equal(showcaseFighter.cooldown - showcaseEffect.start, 1800);
    assert.equal(showcase.fighters[1 - index].hp, 92);
  }
});

test('expanded signature attacks remain bounded and produce one survivor in mixed-species tournaments', () => {
  const battle = createBattle({ elimination: true });
  battle.syncRoster([6, 3, 9, 25, 65, 94, 95, 144, 152, 248].map((pokemonId, index) => ({
    id: `round-1-slot-${index + 1}`, pokemonId, slot: index + 1, owner: 'Torneo',
  })));
  let state;
  for (let i = 0; i < 1800; i++) {
    state = battle.tick(50);
    assert.ok(state.effects.length <= 60);
    if (state.totalDefeats === 9) break;
  }
  assert.equal(state.totalDefeats, 9);
  assert.equal(state.fighters.filter(f => f.hp > 0).length, 1);
  assert.ok(state.fighters.filter(f => f.hp === 0).every(f => f.respawnAt === 0));
});

const fixtureMove = (name, mode, style = mode === 'damage' ? 'charge' : mode) => ({ id: 1, slug: name, name, mode, style, hue: 42, duration: 500 });
const fixtureRoster = [
  { id: 'round-1-slot-1', pokemonId: 25, slot: 1, owner: 'A' },
  { id: 'round-1-slot-2', pokemonId: 26, slot: 2, owner: 'B' },
];

test('a defensive move protects one incoming strike without healing or stacking', () => {
  const run = protectedFighter => {
    const battle = createBattle({ elimination: true, movesForPokemon: id => id === 25 && protectedFighter
      ? [fixtureMove('Coraza', 'guard'), fixtureMove('Ataque', 'damage'), fixtureMove('Ataque', 'damage')]
      : [fixtureMove('Ataque', 'damage')] });
    battle.syncRoster(fixtureRoster);
    const losses = [];
    let previous = 100;
    for (let i = 0; i < 180 && losses.length < 2; i++) {
      const state = battle.tick(50), hp = state.fighters[0].hp;
      assert.ok(hp <= previous, 'guard cannot heal');
      if (hp < previous) losses.push(previous - hp);
      previous = hp;
    }
    return losses;
  };
  const ordinary = run(false), guarded = run(true);
  assert.equal(guarded[0], Math.round(ordinary[0] * .6));
  assert.ok(guarded[1] >= 14 && guarded[1] <= 22, 'protection is consumed by the first hit');
});

test('Transformación copies the rival moves while preserving identity and current health', () => {
  const attack = fixtureMove('Rayo', 'damage', 'lightning');
  const battle = createBattle({ elimination: true, showcase: true, movesForPokemon: id => id === 25 ? [fixtureMove('Transformación', 'transform')] : [attack] });
  battle.syncRoster(fixtureRoster);
  let state;
  for (let i = 0; i < 160; i++) {
    state = battle.tick(50);
    if (state.fighters[0].attackName === 'Rayo') break;
  }
  assert.equal(state.fighters[0].attackName, 'Rayo');
  assert.equal(state.fighters[0].attackStyle, 'lightning');
  assert.equal(state.fighters[0].pokemonId, 25);
  assert.equal(state.fighters[0].maxHp, 100);
  assert.ok(state.fighters[0].hp < 100 && state.fighters[0].hp > 0);
});

test('two copying-only rivals fall back to Forcejeo and produce a winner', () => {
  const battle = createBattle({ elimination: true, showcase: true, movesForPokemon: () => [fixtureMove('Transformación', 'transform')] });
  battle.syncRoster(fixtureRoster);
  let state, fallbackSeen = false;
  for (let i = 0; i < 1800; i++) {
    state = battle.tick(50);
    fallbackSeen ||= state.fighters.some(f => f.attackName === 'Forcejeo');
    if (state.totalDefeats) break;
  }
  assert.ok(fallbackSeen);
  assert.equal(state.totalDefeats, 1);
  assert.equal(state.fighters.filter(f => f.hp > 0).length, 1);
});


test('trainer levels increase health and damage, and training refreshes lobby stats', () => {
  function firstHit(level) {
    const battle = createBattle({ elimination: true });
    const roster = [1, 2].map(slot => ({id: `round-1-slot-${slot}`,slot,pokemonId:25,owner:`Player ${slot}`,level:slot === 1 ? level : 1}));
    battle.syncRoster(roster);
    assert.equal(battle.snapshot().fighters[0].maxHp,100 + 5 * (level - 1));
    for (let i = 0; i < 500; i++) {
      const state = battle.tick(50);
      const target = state.fighters[1];
      if (target.hp < target.maxHp) return target.maxHp - target.hp;
    }
    assert.fail('attack must land');
  }
  assert.equal(firstHit(10), Math.round(firstHit(1) * 1.36));
  const battle = createBattle({elimination:true});
  const entry = {id:'round-1-slot-1',slot:1,pokemonId:25,owner:'Ana',level:1};
  battle.syncRoster([entry]);
  battle.syncRoster([{...entry,level:2}]);
  assert.equal(battle.snapshot().fighters[0].hp,105);
  assert.equal(battle.snapshot().fighters[0].level,2);
});

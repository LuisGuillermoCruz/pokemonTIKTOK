import { getPokemonMoves } from './movesets.js';

const STARTERS = [
  { id: 'venusaur', pokemonId: 3, spawnIndex: 0, x: 31, y: 72 },
  { id: 'charizard', pokemonId: 6, spawnIndex: 0, x: 70, y: 35 },
];
const SLOTS = [
  { x: 17, y: 48 }, { x: 46, y: 37 }, { x: 83, y: 56 }, { x: 55, y: 85 }, { x: 17, y: 85 },
  { x: 81, y: 83 }, { x: 17, y: 32 }, { x: 51, y: 58 }, { x: 84, y: 35 }, { x: 43, y: 72 },
];
const MOTIONS = new Set(['attack', 'hit', 'respawn', 'heal']);
// Forcejeo is a battle fallback, not an added learned move. It only prevents
// two copying-only repertoires from trapping a demonstration in an endless loop.
const STRUGGLE = Object.freeze({ id: 165, slug: 'struggle', name: 'Forcejeo', type: 'normal', style: 'charge', hue: 42, duration: 700, mode: 'damage', fallback: true });
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const distance = (a, b) => Math.hypot(a.x - b.x, (a.y - b.y) * 1.25);
const clone = value => JSON.parse(JSON.stringify(value));

/** Deterministic, dependency-free combat model shared by all local views. */
export function createBattle({ catalog = [], elimination = false, showcase = false, teams = false, movesForPokemon = getPokemonMoves } = {}) {
  const repertoire = pokemonId => movesForPokemon(pokemonId).map(move => ({ ...move }));
  const pokemonNames = new Map(catalog.map(p => [p.id, p.name]));
  pokemonNames.set(3, 'Venusaur');
  pokemonNames.set(6, 'Charizard');
  let time;
  let fighters;
  let effects;
  let impacts;
  let attacks;
  let totalDefeats;
  let lastEvent;
  let eventId;
  let effectId;
  let lifeId = 0;
  let moveIndex = 0;

  const name = fighter => pokemonNames.get(fighter.pokemonId) || `Pokémon #${fighter.pokemonId}`;
  const hue = fighter => (fighter.pokemonId * 137.508) % 360;
  const emit = (kind, text) => { lastEvent = { id: ++eventId, kind, text }; };
  function effect(type, fighter, extra = {}) {
    effects.push({ id: ++effectId, type, x: fighter.x, y: fighter.y - 5, start: time, duration: 800, hue: hue(fighter), ...extra });
    if (effects.length > 60) effects.splice(0, effects.length - 60);
  }
  function makeFighter({ id, pokemonId, spawnIndex, x, y, owner = 'Espectador', level = 1, team = null }) {
    level = Number.isInteger(level) ? Math.max(1, Math.min(100, level)) : 1;
    const maxHp = (100 + 5 * (level - 1)) * (teams && team==='boss' ? 3 : 1);
    const isStarter = spawnIndex === 0;
    const moves = repertoire(pokemonId);
    return {
      id, pokemonId, spawnIndex, owner, level, team, x:clamp(x,22,78), y:clamp(y,42,82), hp: maxHp, maxHp,
      facing: x < 50 ? -1 : 1, motion: isStarter || elimination ? 'idle' : 'respawn', motionUntil: isStarter || elimination ? 0 : time + 650,
      motionStartedAt:time, targetId: null, kills: 0, respawnAt: 0, cooldown: time + (isStarter || elimination ? 400 : 1000),
      homeX: x, homeY: y, life: ++lifeId, immuneUntil: time + (isStarter || elimination ? 0 : 1000),
      manualUntil: 0, manualTarget: null,
      attackStyle: moves[0].style, attackName: '', attackSerial: 0,
      moves, moveCursor: 0, guarded: false, teleportAt:.8, teleportUntil:0, teleports:0,
    };
  }
  function reset() {
    time = 0;
    fighters = new Map();
    effects = [];
    impacts = [];
    attacks = 0;
    totalDefeats = 0;
    eventId = 0;
    effectId = 0;
    moveIndex = 0;
    lastEvent = { id: 0, text: '¡Combate automático! Todos contra todos.', kind: 'attack' };
    if (!elimination) for (const starter of STARTERS) fighters.set(starter.id, makeFighter(starter));
    return snapshot();
  }
  function syncRoster(roster) {
    if (!Array.isArray(roster) || roster.length > 10) throw new TypeError('La arena acepta hasta diez apariciones.');
    const incoming = new Map();
    for (const supplied of roster) {
      const entry = elimination && supplied ? { instanceId: supplied.id, pokemonId: supplied.pokemonId, spawnIndex: supplied.slot, owner: supplied.owner, level: supplied.level, team:supplied.team, x:supplied.x, y:supplied.y } : supplied;
      const validId = entry && (elimination ? /^round-[1-9]\d*-slot-([1-9]|10)$/.test(entry.instanceId) && entry.instanceId.endsWith(`-slot-${entry.spawnIndex}`) : /^spawn-[1-9]\d*$/.test(entry.instanceId) && entry.instanceId === `spawn-${entry.spawnIndex}`);
      if (!entry || !validId || !Number.isInteger(entry.pokemonId)
        || entry.pokemonId < 1 || entry.pokemonId > 251 || !Number.isSafeInteger(entry.spawnIndex) || entry.spawnIndex < 1
        || (elimination && entry.spawnIndex > 10) || incoming.has(entry.instanceId)) {
        throw new TypeError('La aparición no es válida.');
      }
      incoming.set(entry.instanceId, entry);
    }
    for (const [id, fighter] of fighters) {
      if (fighter.spawnIndex > 0 && (!incoming.has(id) || incoming.get(id).pokemonId !== fighter.pokemonId || (incoming.get(id).level ?? 1) !== fighter.level)) fighters.delete(id);
    }
    for (const entry of incoming.values()) {
      if (fighters.has(entry.instanceId)) continue;
      const slot = SLOTS[(entry.spawnIndex - 1) % SLOTS.length];
      const fighter = makeFighter({ id: entry.instanceId, pokemonId: entry.pokemonId, spawnIndex: entry.spawnIndex, owner: entry.owner, level: entry.level, team:entry.team, ...slot, ...(teams ? {x:entry.x,y:entry.y} : {}) });
      fighters.set(fighter.id, fighter);
      if (!elimination) effect('respawn', fighter, { duration: 750 });
    }
    for (const fighter of fighters.values()) if (fighter.targetId && !fighters.has(fighter.targetId)) fighter.targetId = null;
    impacts = impacts.filter(impact => fighters.has(impact.attackerId) && fighters.has(impact.targetId));
    return snapshot();
  }
  function heal(id, amount) {
    const f=fighters.get(id); if(!f?.hp)return 0;
    const gained=Math.min(amount,f.maxHp-f.hp); f.hp+=gained;
    if(gained)effect('heal',f,{text:`+${gained}`,duration:700}); return gained;
  }
  function upgrade(entry) {
    const fighter = fighters.get(entry.id);
    if (!fighter || fighter.hp <= 0) throw new Error('El Pokémon no está activo.');
    const level = Math.max(fighter.level, Math.min(100, entry.level));
    const maxHp = 100 + 5 * (level - 1);
    fighter.hp = Math.min(maxHp, fighter.hp + maxHp - fighter.maxHp);
    fighter.maxHp = maxHp; fighter.level = level;
    fighter.pokemonId = entry.pokemonId;
    fighter.moves = repertoire(entry.pokemonId); fighter.moveCursor = 0;
    return snapshot();
  }
  function nearest(fighter) {
    let best = null;
    let bestDistance = Infinity;
    for (const other of fighters.values()) {
      if ((teams && other.team === fighter.team) || other.id === fighter.id || other.hp <= 0 || other.immuneUntil > time) continue;
      const d = distance(fighter, other);
      if (d < bestDistance) { best = other; bestDistance = d; }
    }
    return best;
  }
  function animate(fighter, motion, duration) {
    fighter.motionStartedAt=time;
    fighter.motion = motion;
    fighter.motionUntil = time + duration;
  }
  function strike(attacker, defender) {
    if (!attacker || !defender || attacker.id === defender.id || !attacker.hp || !defender.hp
      || attacker.cooldown > time || defender.immuneUntil > time || distance(attacker, defender) > 22) return false;
    attacker.targetId = defender.id;
    attacker.facing = defender.x >= attacker.x ? -1 : 1;
    const move = attacker.moves[attacker.moveCursor++ % attacker.moves.length];
    const style = move.style, attackName = move.name;
    const mode = move.mode || 'damage';
    attacker.cooldown = time + (showcase ? 1800 : 1200 + (attacker.pokemonId * 71 % 550)) + (mode === 'guard' ? 400 : 0);
    attacker.attackStyle = style;
    attacker.attackName = attackName;
    attacker.attackSerial++;
    animate(attacker, 'attack', move.duration + 120);
    attacks++;
    const baseDamage = showcase ? 7 + ((attacker.pokemonId + attacker.attackSerial) % 3) : 14 + ((attacker.pokemonId * 13 + attacks * 7) % 9);
    const damage = Math.round(baseDamage * (1 + .04 * (attacker.level - 1)));
    const effectTarget = mode === 'guard' || mode === 'transform' ? attacker : defender;
    effect('projectile', attacker, { toX: effectTarget.x, toY: effectTarget.y - 5, duration: move.duration, style, attackName, hue: move.hue });
    impacts.push({ at: time + Math.round(move.duration * .9), attackerId: attacker.id, targetId: defender.id, attackerLife: attacker.life, targetLife: defender.life, damage, style, attackName, hue: move.hue, mode });
    emit('attack', mode === 'guard' ? `¡${name(attacker)} usa ${attackName} para protegerse!` : `¡${name(attacker)} usa ${attackName} contra ${name(defender)}!`);
    return true;
  }
  function respawn(fighter) {
    fighter.x = fighter.homeX;
    fighter.y = fighter.homeY;
    fighter.hp = fighter.maxHp;
    fighter.life = ++lifeId;
    fighter.respawnAt = 0;
    fighter.immuneUntil = time + 1100;
    fighter.cooldown = time + 1100;
    fighter.manualTarget = null;
    fighter.manualUntil = 0;
    fighter.targetId = null;
    fighter.moves = repertoire(fighter.pokemonId);
    fighter.moveCursor = 0;
    fighter.guarded = false;
    animate(fighter, 'respawn', 650);
    impacts = impacts.filter(impact => impact.targetId !== fighter.id && impact.attackerId !== fighter.id);
    effect('respawn', fighter, { duration: 800 });
    emit('respawn', `¡${name(fighter)} vuelve al combate!`);
  }
  function applyImpacts() {
    const due = impacts.filter(impact => impact.at <= time);
    impacts = impacts.filter(impact => impact.at > time);
    for (const impact of due) {
      const attacker = fighters.get(impact.attackerId);
      const defender = fighters.get(impact.targetId);
      if (!attacker?.hp || !defender?.hp || attacker.life !== impact.attackerLife || defender.life !== impact.targetLife || defender.immuneUntil > time) continue;
      if (impact.mode === 'guard') {
        attacker.guarded = true;
        effect('impact', attacker, { duration: 420, style: impact.style, attackName: impact.attackName, hue: impact.hue });
        continue;
      }
      if (impact.mode === 'transform') {
        // Copy attacks, not health or identity. Removing copying moves avoids
        // recopying loops; a copying-only opponent gets the arena's Forcejeo.
        const copied = defender.moves.filter(move => move.mode !== 'transform');
        attacker.moves = (copied.some(move => move.mode === 'damage') ? copied : [STRUGGLE]).map(move => ({ ...move }));
        attacker.moveCursor = 0;
        effect('impact', attacker, { duration: 500, style: impact.style, attackName: impact.attackName, hue: impact.hue });
        emit('attack', `¡${name(attacker)} copia los movimientos de ${name(defender)}!`);
        continue;
      }
      const damage = defender.guarded ? Math.max(1, Math.round(impact.damage * .6)) : impact.damage;
      defender.guarded = false;
      defender.hp = Math.max(0, defender.hp - damage);
      effect('damage', defender, { text: `−${damage}`, duration: 900 });
      effect('impact', defender, { duration: 420, style: impact.style, attackName: impact.attackName, hue: impact.hue });
      if (defender.hp === 0) {
        defender.motion = 'faint';
        defender.motionUntil = time + 2600;
        defender.respawnAt = elimination ? 0 : time + 2600;
        defender.targetId = null;
        defender.manualTarget = null;
        attacker.kills++;
        totalDefeats++;
        emit('defeat', `¡${name(attacker)} derrotó a ${name(defender)}!`);
      } else {
        animate(defender,'hit',320);
        if(teams && defender.team==='boss' && defender.hp/defender.maxHp<=defender.teleportAt){
          while(defender.hp/defender.maxHp<=defender.teleportAt)defender.teleportAt-=.2;
          effect('impact',defender,{style:'psychic',duration:600});
          const heroes=[...fighters.values()].filter(f=>f.team==='heroes'&&f.hp>0);
          const spots=[[24,46],[76,46],[26,78],[74,78],[50,43]];
          const score=([x,y])=>Math.min(...heroes.map(f=>Math.hypot(f.x-x,f.y-y)),100)+Math.hypot(defender.x-x,defender.y-y)*.25;
          spots.sort((a,b)=>score(b)-score(a));[defender.x,defender.y]=spots[0];
          defender.teleportUntil=time+600;defender.immuneUntil=time+400;defender.teleports++;
          impacts=impacts.filter(i=>i.targetId!==defender.id);
          effect('impact',defender,{style:'psychic',duration:600});
        }
      }
    }
  }
  function moveToward(fighter, target, dt, speed = 18) {
    const dx = target.x - fighter.x;
    const dy = target.y - fighter.y;
    const d = Math.hypot(dx, dy);
    if (d < .25) return false;
    const amount = Math.min(d, speed * dt / 1000);
    fighter.x = clamp(fighter.x + dx / d * amount, 22, 78);
    fighter.y = clamp(fighter.y + dy / d * amount * .8, 42, 82);
    if (Math.abs(dx) > .1) fighter.facing = dx > 0 ? -1 : 1;
    if (!MOTIONS.has(fighter.motion) || fighter.motionUntil <= time) animate(fighter, 'walk', 110);
    return true;
  }
  function separate(dt) {
    const alive = [...fighters.values()].filter(fighter => fighter.hp > 0);
    for (let i = 0; i < alive.length; i++) for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], b = alive[j];
      let dx = a.x - b.x, dy = a.y - b.y;
      let d = Math.hypot(dx, dy);
      if (d >= 10) continue;
      if (d < .01) {
        const angle = ((a.pokemonId + b.pokemonId + i * 37) % 360) * Math.PI / 180;
        dx = Math.cos(angle); dy = Math.sin(angle); d = 1;
      }
      const push = Math.min((10 - d) / 2, dt * .012);
      a.x = clamp(a.x + dx / d * push, 22, 78);
      a.y = clamp(a.y + dy / d * push, 42, 82);
      b.x = clamp(b.x - dx / d * push, 22, 78);
      b.y = clamp(b.y - dy / d * push, 42, 82);
    }
  }
  function advance(dt) {
    time += dt;
    applyImpacts();
    for (const fighter of fighters.values()) {
      if (!fighter.hp) {
        if (!elimination && fighter.respawnAt && time >= fighter.respawnAt) respawn(fighter);
        continue;
      }
      if (fighter.motionUntil <= time) fighter.motion = 'idle';
      if (fighter.manualTarget && fighter.manualUntil > time) {
        if (!moveToward(fighter, fighter.manualTarget, dt, 25)) fighter.manualTarget = null;
        continue;
      }
      fighter.manualTarget = null;
      const target = nearest(fighter);
      fighter.targetId = target?.id || null;
      if (!target) continue;
      const d = distance(fighter, target);
      if (d > 18) moveToward(fighter, target, dt);
      else {
        fighter.facing = target.x >= fighter.x ? -1 : 1;
        strike(fighter, target);
      }
    }
    separate(dt);
    effects = effects.filter(item => time - item.start < item.duration);
  }
  function tick(dt) {
    if (typeof dt !== 'number' || !Number.isFinite(dt) || dt < 0) throw new TypeError('dt debe ser un tiempo positivo y finito.');
    let remaining = dt;
    while (remaining > 0) {
      const step = Math.min(50, remaining);
      advance(step);
      remaining -= step;
    }
    return snapshot();
  }
  function action(event) {
    if (!event || typeof event !== 'object') return snapshot();
    if (event.action === 'reset') return reset();
    // Tournament participants cannot be healed, moved or revived by manual events.
    if (elimination) return snapshot();
    const fighter = fighters.get(event.actor || 'venusaur');
    if (!fighter) return snapshot();
    if (event.action === 'respawn') { respawn(fighter); return snapshot(); }
    if (!fighter.hp) return snapshot();
    if (event.action === 'heal') {
      const gained = Math.min(25, fighter.maxHp - fighter.hp);
      fighter.hp += gained;
      effect('heal', fighter, { text: gained ? `+${gained}` : 'PS al máximo', duration: 950 });
      animate(fighter, 'heal', 700);
      emit('heal', gained ? `${name(fighter)} recupera ${gained} PS` : `${name(fighter)} ya tiene todos sus PS`);
    } else if (event.action === 'move') {
      const points = [{ x: 21, y: 51 }, { x: 46, y: 60 }, { x: 64, y: 77 }, { x: 31, y: 72 }];
      fighter.manualTarget = Number.isFinite(event.dx) && Number.isFinite(event.dy)
        ? { x: clamp(fighter.x + clamp(event.dx, -1, 1) * 12, 22, 78), y: clamp(fighter.y + clamp(event.dy, -1, 1) * 12, 42, 82) }
        : points[moveIndex++ % points.length];
      fighter.manualUntil = time + 1400;
    } else if (event.action === 'attack') {
      const target = nearest(fighter);
      if (target) { fighter.targetId = target.id; strike(fighter, target); }
    } else if (event.action === 'hit') {
      const enemy = nearest(fighter);
      if (enemy) {
        enemy.targetId = fighter.id;
        strike(enemy, fighter);
      }
    }
    return snapshot();
  }
  function snapshot() {
    const publicFighters = [...fighters.values()].map(fighter => {
      const { id, pokemonId, spawnIndex, owner, level, x, y, hp, maxHp, facing, motion, motionUntil, targetId, kills, respawnAt, cooldown, attackStyle, attackName, attackSerial, teleportUntil, teleports, motionStartedAt } = fighter;
      return { id, pokemonId, spawnIndex, owner, level, x, y, hp, maxHp, facing, motion, motionUntil, targetId, kills, respawnAt, cooldown, attackStyle, attackName, attackSerial, teleportUntil, teleports, motionStartedAt };
    });
    return { version: 1, time, fighters: publicFighters, effects: clone(effects), attacks, totalDefeats, lastEvent: { ...lastEvent } };
  }
  reset();
  return { heal, upgrade, syncRoster, tick, snapshot, action, reset };
}

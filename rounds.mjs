import { randomInt } from 'node:crypto';
import { createBattle } from './battle.mjs';
import { validateCatalog, validateTapDelta } from './taps.mjs';

export const ROUND_CAPACITY = 10;
export const ROUND_TAP_THRESHOLD = 50;

export function normalizeDisplayName(value) {
  if (typeof value !== 'string') throw new TypeError('El nombre debe ser texto.');
  const name = value.trim();
  if (!name || [...name].length > 40 || /[\u0000-\u001f\u007f-\u009f]/u.test(name)) {
    throw new TypeError('El nombre debe contener entre 1 y 40 caracteres sin controles.');
  }
  return name;
}

/** Server-owned round clock: all browser/capture clients receive the same state. */
export function createRounds({
  catalog,
  randomIndex = randomInt,
  streamerName: initialStreamerName = 'Streamer',
  idleMs = 120000,
  countdownMs = 10000,
  celebrationMs = 8000,
} = {}) {
  const pokemonIds = validateCatalog(catalog);
  for (const [label, value] of Object.entries({ idleMs, countdownMs, celebrationMs })) {
    if (!Number.isFinite(value) || value <= 0) throw new TypeError(`${label} debe ser positivo y finito.`);
  }
  let streamerName = normalizeDisplayName(initialStreamerName);
  const battle = createBattle({ catalog, elimination: true });
  let time = 0;
  let round = 1;
  let phase = 'capture';
  let deadline = 0;
  let lastTapAt = 0;
  let total = 0;
  let roster = [];
  let winner = null;
  let lastResult = null;

  function snapshot() {
    return {
      version: 2,
      round,
      phase,
      time,
      phaseRemainingMs: phase === 'countdown' || phase === 'celebration' ? Math.max(0, deadline - time) : 0,
      idleRemainingMs: phase === 'capture' ? Math.max(0, idleMs - (time - lastTapAt)) : 0,
      streamerName,
      capacity: ROUND_CAPACITY,
      threshold: ROUND_TAP_THRESHOLD,
      taps: { total, progress: total % ROUND_TAP_THRESHOLD },
      roster: roster.map(entry => ({ ...entry })),
      battle: battle.snapshot(),
      winner: winner ? { ...winner } : null,
      lastResult: lastResult ? { ...lastResult } : null,
    };
  }
  function clearRound() {
    phase = 'capture';
    deadline = 0;
    lastTapAt = time;
    total = 0;
    roster = [];
    winner = null;
    battle.reset();
  }
  function reset() {
    round++;
    clearRound();
    return snapshot();
  }
  function addPokemon(owner, isStreamer = false) {
    const previousId = roster.at(-1)?.pokemonId;
    const available = previousId ? pokemonIds.filter(id => id !== previousId) : pokemonIds;
    const index = randomIndex(available.length);
    if (!Number.isInteger(index) || index < 0 || index >= available.length) throw new Error('El generador aleatorio devolvió una posición inválida.');
    const slot = roster.length + 1;
    roster.push({ id: `round-${round}-slot-${slot}`, pokemonId: available[index], slot, owner, isStreamer });
    battle.syncRoster(roster);
  }
  function beginCountdown() {
    if (roster.length < 2) throw new Error('Se necesitan al menos dos Pokémon para comenzar.');
    phase = 'countdown';
    deadline = time + countdownMs;
  }
  function tap({ count = 1, owner = 'Espectador' } = {}) {
    if (!validateTapDelta(count)) throw new RangeError('count debe ser un entero entre 1 y 10000.');
    const cleanOwner = normalizeDisplayName(owner);
    if (phase !== 'capture') return { accepted: false, acceptedCount: 0, ignoredCount: count, reason: 'Las capturas están cerradas durante el duelo.', state: snapshot() };
    const acceptedCount = Math.min(count, ROUND_CAPACITY * ROUND_TAP_THRESHOLD - total);
    const capturesBefore = Math.floor(total / ROUND_TAP_THRESHOLD);
    total += acceptedCount;
    lastTapAt = time;
    const captures = Math.floor(total / ROUND_TAP_THRESHOLD) - capturesBefore;
    for (let i = 0; i < captures; i++) addPokemon(cleanOwner);
    if (roster.length === ROUND_CAPACITY) beginCountdown();
    return { accepted: acceptedCount > 0, acceptedCount, ignoredCount: count - acceptedCount, state: snapshot() };
  }
  function checkWinner() {
    const combat = battle.snapshot();
    const alive = combat.fighters.filter(fighter => fighter.hp > 0);
    if (alive.length !== 1 || combat.fighters.length < 2) return;
    const fighter = alive[0];
    const entry = roster.find(item => item.id === fighter.id);
    winner = { ...entry, hp: fighter.hp, kills: fighter.kills, x: fighter.x, y: fighter.y, round };
    lastResult = { ...winner };
    phase = 'celebration';
    deadline = time + celebrationMs;
  }
  function resolvePhase() {
    if (phase === 'capture' && time - lastTapAt >= idleMs) {
      while (roster.length < 2) addPokemon(streamerName, true);
      beginCountdown();
    } else if (phase === 'countdown' && time >= deadline) {
      phase = 'battle';
      deadline = 0;
    } else if (phase === 'celebration' && time >= deadline) {
      round++;
      clearRound();
    }
  }
  function tick(dt) {
    if (!Number.isFinite(dt) || dt < 0) throw new TypeError('dt debe ser positivo y finito.');
    let remaining = dt;
    while (remaining > 0) {
      resolvePhase();
      const untilTransition = phase === 'capture' ? idleMs - (time - lastTapAt)
        : phase === 'countdown' || phase === 'celebration' ? deadline - time : Infinity;
      const step = Math.min(phase === 'battle' ? 50 : remaining, remaining, Math.max(.000001, untilTransition));
      time += step;
      if (phase === 'battle') { battle.tick(step); checkWinner(); }
      remaining -= step;
      resolvePhase();
    }
    return snapshot();
  }
  function setStreamerName(value) {
    streamerName = normalizeDisplayName(value);
    return snapshot();
  }
  return { tick, tap, snapshot, reset, setStreamerName };
}

import { randomInt } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { EVOLUTIONS } from './evolutions.js';
import { normalizeAvatarUrl } from './avatars.js';

export const trainerKey = owner => owner.normalize('NFKC').trim().toLocaleLowerCase('es');
const copy = value => JSON.parse(JSON.stringify(value));
const levelFor = taps => Math.min(100, 1 + Math.floor((taps - 50) / 50));
function validate(profile) {
  normalizeAvatarUrl(profile?.avatarUrl);
  if (!profile || typeof profile.owner !== 'string' || !profile.owner.trim() || [...profile.owner].length > 40
    || !Number.isInteger(profile.taps) || profile.taps < 0 || profile.taps > 5000
    || !Array.isArray(profile.path) || profile.path.length > 3
    || profile.path.some(id => !Number.isInteger(id) || id < 1 || id > 251)) throw new Error('Perfil de entrenador inválido.');
  if (profile.taps < 50 ? profile.path.length !== 0 : !EVOLUTIONS.roots.includes(profile.path[0])) throw new Error('Captura inválida.');
  for (let i = 1; i < profile.path.length; i++) {
    if (!(EVOLUTIONS.children[profile.path[i - 1]] || []).includes(profile.path[i]) || levelFor(profile.taps) < (i === 1 ? 3 : 5)) throw new Error('Evolución inválida.');
  }
}

export function createTrainerProgression({ file, randomIndex = randomInt } = {}) {
  const profiles = new Map();
  if (file) {
    let saved;
    try { saved = JSON.parse(readFileSync(file, 'utf8')); }
    catch (error) { if (error.code !== 'ENOENT') throw new Error(`No se pudo leer el progreso guardado: ${error.message}`); }
    if (saved) {
      if (saved.version !== 1 || !Array.isArray(saved.profiles)) throw new Error('Archivo de progreso inválido.');
      for (const profile of saved.profiles) { validate(profile); profiles.set(trainerKey(profile.owner), profile); }
    }
  }
  function save() {
    if (!file) return;
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(`${file}.tmp`, JSON.stringify({ version: 1, profiles: [...profiles.values()] }), { mode: 0o600 });
    renameSync(`${file}.tmp`, file);
  }
  function describe(profile) {
    const captured = profile.taps >= 50;
    const level = captured ? levelFor(profile.taps) : 1;
    const pokemonId = profile.path.at(-1) ?? null;
    const canEvolve = pokemonId !== null && Boolean(EVOLUTIONS.children[pokemonId]?.length);
    const nextEvolutionLevel = canEvolve ? profile.path.length === 1 ? 3 : 5 : null;
    return { ...copy(profile), pokemonId, captured, level, xp: level === 100 ? 0 : profile.taps % 50,
      nextEvolutionLevel, tapsToEvolution: nextEvolutionLevel ? Math.max(0, 50 + (nextEvolutionLevel - 1) * 50 - profile.taps) : null };
  }
  function peek(owner) {
    return describe(profiles.get(trainerKey(owner)) || { owner, taps: 0, path: [] });
  }
  function replace(owner, restore = false) {
    const key = trainerKey(owner);
    const previous = profiles.get(key);
    let profile;
    if (restore) {
      if (!previous?.previous) throw new Error('No hay un Pokémon anterior para recuperar.');
      profile = copy(previous.previous);
    } else {
      const choices = EVOLUTIONS.roots.filter(id => EVOLUTIONS.children[id]?.length && id !== previous?.path[0] && id !== previous?.path.at(-1));
      const index = randomIndex(choices.length);
      if (!Number.isInteger(index) || index < 0 || index >= choices.length) throw new Error('Selección de Pokémon inválida.');
      profile = { owner: previous?.owner || owner, taps: 50, path: [choices[index]], ...(previous?.avatarUrl ? { avatarUrl: previous.avatarUrl } : {}) };
      if (previous) profile.previous = { owner: previous.owner, taps: previous.taps, path: [...previous.path], ...(previous.avatarUrl ? { avatarUrl: previous.avatarUrl } : {}) };
    }
    validate(profile);
    profiles.set(key, profile);
    try { save(); } catch (error) { if (previous) profiles.set(key, previous); else profiles.delete(key); throw error; }
    return describe(profile);
  }
  function tap(owner, count, avatarUrl) {
    const key = trainerKey(owner);
    const previous = profiles.get(key);
    const profile = previous ? copy(previous) : { owner, taps: 0, path: [] };
    const photo = normalizeAvatarUrl(avatarUrl);
    if (photo !== undefined) profile.avatarUrl = photo;
    profile.taps = Math.min(5000, profile.taps + count);
    const pick = choices => {
      const index = randomIndex(choices.length);
      if (!Number.isInteger(index) || index < 0 || index >= choices.length) throw new Error('Selección de evolución inválida.');
      return choices[index];
    };
    if (profile.taps >= 50 && !profile.path.length) profile.path.push(pick(EVOLUTIONS.roots));
    while (profile.path.length && profile.path.length < 3) {
      const next = EVOLUTIONS.children[profile.path.at(-1)] || [];
      const threshold = profile.path.length === 1 ? 3 : 5;
      if (!next.length || levelFor(profile.taps) < threshold) break;
      profile.path.push(pick(next));
    }
    validate(profile);
    profiles.set(key, profile);
    try { save(); } catch (error) { if (previous) profiles.set(key, previous); else profiles.delete(key); throw error; }
    return describe(profile);
  }
  return { peek, boost: (owner, level = 20) => { const p = peek(owner); if (!p.captured) throw new Error('Primero captura un Pokémon con 50 tap taps.'); return tap(owner, Math.max(0, level * 50 - p.taps)); }, tap, reroll: owner => replace(owner), restore: owner => replace(owner, true) };
}

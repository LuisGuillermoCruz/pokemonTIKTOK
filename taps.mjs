import { randomInt } from 'node:crypto';

export const TAP_THRESHOLD = 50;
export const MAX_TAP_DELTA = 10000;
export const MAX_ROSTER = 10;

export function validateCatalog(catalog) {
  if (!Array.isArray(catalog) || catalog.length !== 251) {
    throw new Error('El catálogo debe incluir los 251 Pokémon de primera y segunda generación.');
  }
  const ids = new Set();
  for (const pokemon of catalog) {
    if (!pokemon || !Number.isInteger(pokemon.id) || pokemon.id < 1 || pokemon.id > 251 || ids.has(pokemon.id)
      || pokemon.generation !== (pokemon.id <= 151 ? 1 : 2)) {
      throw new Error('El catálogo debe contener una sola entrada por Pokémon, del 1 al 251, con su generación correcta.');
    }
    ids.add(pokemon.id);
  }
  return [...ids].sort((a, b) => a - b);
}

export function validateTapDelta(count) {
  return Number.isInteger(count) && count >= 1 && count <= MAX_TAP_DELTA;
}

export function createTapCounter({ catalog, randomIndex = randomInt } = {}) {
  const pokemonIds = validateCatalog(catalog);
  let total = 0;
  let spawned = 0;
  let roster = [];
  let lastSpawn = null;

  function snapshot() {
    return {
      total,
      progress: total % TAP_THRESHOLD,
      threshold: TAP_THRESHOLD,
      spawned,
      roster: roster.map(entity => ({ ...entity })),
      lastSpawn: lastSpawn ? { ...lastSpawn } : null,
    };
  }

  return {
    snapshot,
    add(count = 1) {
      if (!validateTapDelta(count)) throw new RangeError(`count debe ser un entero entre 1 y ${MAX_TAP_DELTA}.`);
      if (!Number.isSafeInteger(total + count)) throw new RangeError('El contador alcanzó su límite. Reinicia la prueba.');
      const newTotal = total + count;
      const newSpawns = Math.floor(newTotal / TAP_THRESHOLD) - Math.floor(total / TAP_THRESHOLD);
      for (let i = 0; i < newSpawns; i++) {
        // Excluding the previous species keeps consecutive appearances distinct.
        // Every remaining species has exactly the same probability.
        const available = lastSpawn ? pokemonIds.filter(id => id !== lastSpawn.pokemonId) : pokemonIds;
        const index = randomIndex(available.length);
        if (!Number.isInteger(index) || index < 0 || index >= available.length) {
          throw new Error('El generador aleatorio devolvió una posición inválida.');
        }
        const spawnIndex = ++spawned;
        lastSpawn = { instanceId: `spawn-${spawnIndex}`, pokemonId: available[index], spawnIndex };
        roster.push(lastSpawn);
        if (roster.length > MAX_ROSTER) roster.shift();
      }
      total = newTotal;
      return snapshot();
    },
    reset() {
      total = 0;
      spawned = 0;
      roster = [];
      lastSpawn = null;
      return snapshot();
    },
  };
}

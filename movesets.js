import { MOVESETS } from './movesets-data.js';

const byId = new Map(MOVESETS.species.map(species => [species.id, species]));

/** Shared, locally stored repertoires for the server and the preview controls. */
export function getPokemonMoves(id) {
  return (byId.get(Number(id))?.moves || []).map(move => ({ ...move }));
}

export function getPokemonMoveInfo(id) {
  const species = byId.get(Number(id));
  return species ? { ...species, moves: getPokemonMoves(id) } : null;
}

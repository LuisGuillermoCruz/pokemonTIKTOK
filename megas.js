import { EVOLUTIONS } from './evolutions.js';
/* Mega forms supported by the local HOME / ORAS sprite pack. Source: https://pokemondb.net/sprites */
export const MEGAS = {"3": ["venusaur-mega"], "6": ["charizard-mega-x", "charizard-mega-y"], "9": ["blastoise-mega"], "15": ["beedrill-mega"], "18": ["pidgeot-mega"], "65": ["alakazam-mega"], "80": ["slowbro-mega"], "94": ["gengar-mega"], "115": ["kangaskhan-mega"], "127": ["pinsir-mega"], "130": ["gyarados-mega"], "142": ["aerodactyl-mega"], "150": ["mewtwo-mega-x", "mewtwo-mega-y"], "181": ["ampharos-mega"], "208": ["steelix-mega"], "212": ["scizor-mega"], "214": ["heracross-mega"], "229": ["houndoom-mega"], "248": ["tyranitar-mega"]};
export const megaForm = (id, round = 0) => { const forms = MEGAS[id]; return forms ? forms[round % forms.length] : null; };

/** Include base stages such as Charmander; branches only qualify before choosing. */
export function hasMegaEvolution(id, visited = new Set()) {
  if (visited.has(id)) return false;
  visited.add(id);
  return Boolean(MEGAS[id]?.length) || (EVOLUTIONS.children[id] || []).some(child => hasMegaEvolution(child, visited));
}

import { MEGAS } from './megas.js';
const STORAGE_KEY = 'poke-arena-sprite-mode';

/** Swap between animated pixel sprites and separately sourced static sprites. */
export function createSpriteMode({ catalog, onChange = () => {} }) {
  let still = false;
  try { still = localStorage.getItem(STORAGE_KEY) === 'still'; } catch {}

  const animatedButton = document.getElementById('sprite-mode-animated');
  const stillButton = document.getElementById('sprite-mode-still');
  function source(pokemon, mega) {
    if (mega && MEGAS[pokemon.id]?.includes(mega)) return `assets/pokemon/mega/${mega}.png`;
    return still ? `assets/pokemon/still/${pokemon.slug}.png` : pokemon.sprite;
  }
  function refresh(root = document) {
    for (const image of root.querySelectorAll('img[data-pokemon-id]')) {
      const pokemon = catalog.get(Number(image.dataset.pokemonId));
      if (!pokemon) continue;
      const nextSource = source(pokemon, image.dataset.mega);
      if (image.getAttribute('src') !== nextSource) image.src = nextSource;
    }
  }
  function update() {
    document.body.classList.toggle('still-sprites', still);
    animatedButton?.setAttribute('aria-pressed', String(!still));
    stillButton?.setAttribute('aria-pressed', String(still));
    refresh();
  }
  function setMode(nextStill) {
    if (still === nextStill) return;
    still = nextStill;
    try { localStorage.setItem(STORAGE_KEY, still ? 'still' : 'animated'); } catch {}
    update();
    onChange(still);
  }
  animatedButton?.addEventListener('click', () => setMode(false));
  stillButton?.addEventListener('click', () => setMode(true));
  window.addEventListener('storage', (event) => {
    if (event.key !== STORAGE_KEY && event.key !== null) return;
    const nextStill = event.key === null ? false : event.newValue === 'still';
    if (nextStill === still) return;
    still = nextStill;
    update();
    onChange(still);
  });
  update();
  return { get still() { return still; }, source, refresh };
}

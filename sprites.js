import { MEGAS } from './megas.js';
const STORAGE_KEY = 'poke-arena-sprite-mode';

/** Swap between animated pixel sprites and separately sourced static sprites. */
export function createSpriteMode({ catalog, onChange = () => {} }) {
  let mode = 'animated';
  try { mode = localStorage.getItem(STORAGE_KEY) || 'animated'; } catch {}
  let still=mode==='still';
  const loaded=new Map();
  function preload(pokemon,mega){for(const back of [false,true]){const src=source(pokemon,mega,back);if(!loaded.has(src)){const image=new Image();image.decoding='async';image.src=src;loaded.set(src,image);}}}

  const animatedButton = document.getElementById('sprite-mode-animated');
  const directionalButton=document.getElementById('sprite-mode-directional');
  const stillButton = document.getElementById('sprite-mode-still');
  function source(pokemon, mega, back=false) {
    if (mega && MEGAS[pokemon.id]?.includes(mega)) return `assets/pokemon/mega/${mega}.png`;
    if(mode==='directional' && back)return `assets/pokemon/back/${pokemon.slug}.gif`;
    return still ? `assets/pokemon/still/${pokemon.slug}.png` : pokemon.sprite;
  }
  function refresh(root = document) {
    for (const image of root.querySelectorAll('img[data-pokemon-id]')) {
      const pokemon = catalog.get(Number(image.dataset.pokemonId));
      if (!pokemon) continue;
      const nextSource = source(pokemon, image.dataset.mega, image.dataset.back==='true');
      if (image.getAttribute('src') !== nextSource) image.src = nextSource;
    }
  }
  function update() {
    document.body.classList.toggle('still-sprites', still);
    animatedButton?.setAttribute('aria-pressed', String(mode==='animated'));
    stillButton?.setAttribute('aria-pressed', String(still));
    directionalButton?.setAttribute('aria-pressed',String(mode==='directional'));
    refresh();
  }
  function setMode(next) {
    if(mode===next)return;mode=next;still=mode==='still';
    try {localStorage.setItem(STORAGE_KEY,mode);}catch{}
    update();onChange(still);
  }
  animatedButton?.addEventListener('click',()=>setMode('animated'));
  stillButton?.addEventListener('click',()=>setMode('still'));
  directionalButton?.addEventListener('click',()=>setMode('directional'));
  window.addEventListener('storage',event=>{if(event.key!==STORAGE_KEY&&event.key!==null)return;setMode(event.newValue||'animated');});
  update();
  return { get directional(){return mode==='directional';}, get still() { return still; }, source, refresh, preload };
}

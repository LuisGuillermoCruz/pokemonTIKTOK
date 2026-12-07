/** A perspective stage with upright sprite billboards and a gently tracking camera. */
export function createArenaCamera({ reducedMotion = false } = {}) {
  const camera = document.getElementById('arena-camera');
  const stage = document.createElement('div');
  stage.className = 'world-stage';
  const ground = document.createElement('div');
  ground.className = 'world-ground';
  stage.append(ground);
  const tree = '<svg viewBox="0 0 100 145" aria-hidden="true"><ellipse cx="55" cy="136" rx="36" ry="8" fill="#61798a" opacity=".22"/><path d="M43 113h15v25H43z" fill="#685e53"/><path d="M50 13L18 60h13L9 94h18L0 126q50 16 100 0L73 94h18L67 60h14Z" fill="#385e59"/><path d="M50 13L18 60q16 8 33-1q11 8 30 1Z M31 66L9 94q18 8 41-1q17 9 41 1L67 66q-16 7-36 0 M27 101L0 126q22 7 50-2q22 9 50 2L73 101q-20 10-46 0" fill="#eef8f8"/><path d="M50 13v110q28 9 50 3L73 94h18L67 60h14Z" fill="#93bfc2" opacity=".15"/></svg>';
  const rock = '<svg viewBox="0 0 100 65" aria-hidden="true"><ellipse cx="52" cy="56" rx="45" ry="8" fill="#61798a" opacity=".24"/><path d="M5 45L21 15 56 3 85 19 98 46 73 59 22 58Z" fill="#8498a4"/><path d="M21 15L56 3 85 19 69 35 46 27 23 38 5 45Z" fill="#f3fbfb"/><path d="M56 3L69 35 73 59 98 46 85 19Z" fill="#b1c8d2"/></svg>';
  const scenery = [[3,32,1.3],[97,33,1.2],[5,48,1.1],[96,54,1.4],[3,72,1.35],[98,82,1.1],[13,22,1.1],[36,22,.95],[65,22,1.1],[89,23,1.2],[4,94,1.6],[98,101,1.6]];
  for (const [x,y,size] of scenery) {
    const prop = document.createElement('div');
    prop.className = 'world-prop world-tree';
    prop.style.cssText = `left:${x}%;top:${y}%;--prop-size:${size};`;
    prop.innerHTML = tree;
    stage.append(prop);
  }
  for (const [x,y,size] of [[13,59,.6],[90,70,.7],[23,28,.6],[76,91,.7]]) {
    const prop = document.createElement('div');
    prop.className = 'world-prop world-rock';
    prop.style.cssText = `left:${x}%;top:${y}%;--prop-size:${size};`;
    prop.innerHTML = rock;
    stage.append(prop);
  }
  for (const element of [...camera.children]) stage.append(element);
  camera.append(stage);
  let moving = true;
  try { moving = localStorage.getItem('poke-camera-moving') !== 'false'; } catch {}
  let previousTime = 0;
  const view = { tilt: 0, roll: 0, x: 0, y: 0, zoom: 1 };
  const button = document.getElementById('camera-motion');
  const sync = () => {
    button.setAttribute('aria-pressed', String(moving));
    button.textContent = moving ? 'Cámara móvil' : 'Cámara fija';
  };
  button.addEventListener('click', () => {
    moving = !moving;
    try { localStorage.setItem('poke-camera-moving', String(moving)); } catch {}
    sync();
  });
  window.addEventListener('storage', event => {
    if (event.key !== 'poke-camera-moving') return;
    moving = event.newValue !== 'false'; sync();
  });
  sync();
  return {
    update(state, now) {
      const active = state.phase === 'battle';
      const travel = active && moving && !reducedMotion;
      const fighters = state.battle.fighters.filter(f => f.hp > 0);
      const center = fighters.length ? fighters.reduce((a,f) => ({ x:a.x+f.x/fighters.length, y:a.y+f.y/fighters.length }), {x:0,y:0}) : {x:50,y:60};
      const t = state.battle.time / 1000;
      const target = { tilt: active ? 29 : 0, roll: travel ? Math.sin(t / 9) * 5 : 0,
        x: travel ? Math.max(-5,Math.min(5,(50-center.x)*.13)) + Math.sin(t/11)*1.8 : 0,
        y: travel ? Math.max(-4,Math.min(4,(59-center.y)*.1)) + Math.cos(t/13)*1.5 : 0,
        zoom: active ? 1.13 : 1 };
      const dt = Math.min(80, Math.max(0, now - previousTime)); previousTime = now;
      const blend = reducedMotion ? 1 : 1 - Math.exp(-dt / 800);
      for (const key of Object.keys(view)) view[key] += (target[key] - view[key]) * blend;
      stage.style.transform = `perspective(1000px) translate(${view.x}%,${view.y}%) rotateX(${view.tilt}deg) rotateZ(${view.roll}deg) scale(${view.zoom})`;
      stage.style.setProperty('--counter-tilt', `${-view.tilt}deg`);
      stage.style.setProperty('--counter-roll', `${-view.roll}deg`);
      stage.classList.toggle('celebrating', state.phase === 'celebration');
    },
  };
}

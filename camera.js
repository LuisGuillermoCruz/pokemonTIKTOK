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
  for (const element of [...camera.children]) stage.append(element);
  camera.append(stage);
  const themes = ['snow', 'forest', 'desert', 'volcano'];
  const names = ['Valle nevado', 'Bosque esmeralda', 'Dunas del sol', 'Cráter volcánico'];
  const forest = '<svg viewBox="0 0 100 145" aria-hidden="true"><ellipse cx="50" cy="137" rx="38" ry="7" fill="#153c32" opacity=".3"/><path d="M43 63h16v75H43z" fill="#79513c"/><path d="M50 80L24 60M51 100L78 74" stroke="#79513c" stroke-width="8"/><circle cx="29" cy="63" r="28" fill="#217452"/><circle cx="72" cy="66" r="27" fill="#195e48"/><circle cx="50" cy="37" r="33" fill="#40965b"/><circle cx="38" cy="29" r="18" fill="#71b76a" opacity=".65"/></svg>';
  const cactus = '<svg viewBox="0 0 100 145" aria-hidden="true"><ellipse cx="52" cy="137" rx="36" ry="7" fill="#95683d" opacity=".25"/><path d="M50 132V28M50 88H24V56M50 105h28V72" stroke="#245f4c" stroke-width="22" stroke-linecap="round" stroke-linejoin="round" fill="none"/><path d="M46 126V29M20 76V57M75 93V73" stroke="#79a263" stroke-width="5" stroke-linecap="round"/><path d="M36 24l10-9 15 5-2 9Z" fill="#ea8d88"/></svg>';
  const basalt = '<svg viewBox="0 0 100 145" aria-hidden="true"><ellipse cx="50" cy="137" rx="43" ry="7" fill="#090d20" opacity=".5"/><path d="M9 130L17 65 37 55 41 17 66 5 84 26 92 131Z" fill="#343647"/><path d="M41 17L66 5 62 122 33 136Z" fill="#585366"/><path d="M17 65l20-10-4 81-24-6Z" fill="#454355"/><path d="M65 13l-8 38 10 17-13 35 4 30M23 81l5 21-9 22" stroke="#ff8a42" stroke-width="3" fill="none"/></svg>';
  const desertRock = rock.replaceAll('#8498a4','#b97b4c').replaceAll('#f3fbfb','#edbf77').replaceAll('#b1c8d2','#d99b61').replaceAll('#61798a','#95683d');
  const lavaRock = rock.replaceAll('#8498a4','#343647').replaceAll('#f3fbfb','#6a5f70').replaceAll('#b1c8d2','#474256').replaceAll('#61798a','#100d20');
  let currentTheme = null;
  function setTheme(round) {
    const index = ((round - 1) % themes.length + themes.length) % themes.length;
    if (currentTheme === index) return;
    currentTheme = index;
    document.getElementById('game-screen').dataset.arena = themes[index];
    stage.dataset.arena = themes[index];
    stage.setAttribute('aria-label', names[index]);
    for (const prop of stage.querySelectorAll('.world-prop')) prop.remove();
    const treeArt = [tree, forest, cactus, basalt][index];
    const rockArt = [rock, desertRock.replaceAll('#b97b4c','#548471').replaceAll('#edbf77','#92b291'), desertRock, lavaRock][index];
    for (const [positions, art, kind] of [[scenery, treeArt, 'tree'], [[[13,59,.6],[90,70,.7],[23,28,.6],[76,91,.7]],rockArt,'rock']]) {
      for (const [x,y,size] of positions) {
        const prop = document.createElement('div');
        prop.className = 'world-prop world-' + kind;
        prop.style.cssText = `left:${x}%;top:${y}%;--prop-size:${size};`;
        prop.innerHTML = art;
        stage.insertBefore(prop, ground.nextSibling);
      }
    }
    const label = document.getElementById('arena-name');
    if (label) label.textContent = names[index] + ' · cambia en cada partida';
  }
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
      setTheme(state.round);
      const active = state.phase === 'battle';
      const travel = active && moving && !reducedMotion;
      const fighters = state.battle.fighters.filter(f => f.hp > 0);
      const center = fighters.length ? fighters.reduce((a,f) => ({ x:a.x+f.x/fighters.length, y:a.y+f.y/fighters.length }), {x:0,y:0}) : {x:50,y:60};
      const t = state.battle.time / 1000;
      const target = { tilt: active ? 24 : 0, roll: travel ? Math.sin(t / 6) * 2 : 0,
        x: travel ? Math.max(-13,Math.min(13,(50-center.x)*.45)) + Math.sin(t/7)*3.5 : 0,
        y: travel ? Math.max(-12,Math.min(12,(59-center.y)*.4)) + Math.cos(t/8)*3 : 0,
        zoom: active ? (travel ? 1.08 + (1 + Math.sin(t / 5)) * .045 : 1.08) : 1 };
      if(active&&fighters.length){
        const angle=target.roll*Math.PI/180, c=Math.cos(angle),s=Math.sin(angle),tilt=Math.cos(target.tilt*Math.PI/180);
        const points=fighters.map(f=>({x:50+((f.x-50)*c-(f.y-62)/.5625*s)*target.zoom,y:62+((f.x-50)*.5625*s+(f.y-62)*c)*tilt*target.zoom}));
        const clampPan=(v,min,max)=>min>max?(min+max)/2:Math.max(min,Math.min(max,v));
        target.x=clampPan(target.x,12-Math.min(...points.map(p=>p.x)),88-Math.max(...points.map(p=>p.x)));
        target.y=clampPan(target.y,28-Math.min(...points.map(p=>p.y)),86-Math.max(...points.map(p=>p.y)));
      }
      if(state.finalMode && state.phase==='countdown'){
        const progress=Math.max(0,Math.min(1,1-Math.min(state.finalRevealMs,state.phaseRemainingMs)/Math.max(1,state.finalRevealMs)));
        const reveal=Math.max(0,Math.min(1,(progress-.25)/.5));
        target.tilt=20;target.roll=0;target.x=0;target.y=-19+reveal*30;target.zoom=1.35-reveal*.25;
        document.getElementById('game-screen').dataset.bossRevealed=String(progress>.45);
      } else document.getElementById('game-screen').dataset.bossRevealed='true';
      const dt = Math.min(80, Math.max(0, now - previousTime)); previousTime = now;
      const blend = reducedMotion ? 1 : 1 - Math.exp(-dt / 650);
      for (const key of Object.keys(view)) view[key] += (target[key] - view[key]) * blend;
      stage.style.transform = `perspective(1000px) translate(${view.x}%,${view.y}%) rotateX(${view.tilt}deg) rotateZ(${view.roll}deg) scale(${view.zoom})`;
      stage.style.setProperty('--counter-tilt', `${-view.tilt}deg`);
      stage.style.setProperty('--counter-roll', `${-view.roll}deg`);
      stage.style.setProperty('--sprite-upright-scale', String(1 / Math.max(.7, Math.cos(view.tilt * Math.PI / 180))));
      stage.classList.toggle('celebrating', state.phase === 'celebration');
    },
  };
}

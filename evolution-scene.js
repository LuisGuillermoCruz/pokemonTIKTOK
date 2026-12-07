/** Detect genuine forward evolutions, including two stages gained in one tap batch. */
export function findEvolutions(before, after) {
  if (!before || before.round !== after.round || !after.progression) return [];
  const events = [];
  for (const entry of after.roster) {
    const old = before.roster.find(p => p.id === entry.id && p.owner === entry.owner);
    if (!old) continue;
    const megaEvent = entry.mega && old.mega !== entry.mega ? {from:old.pokemonId,to:entry.pokemonId,owner:entry.owner,mega:entry.mega} : null;
    if (megaEvent) { events.push(megaEvent); continue; }
    if (old.pokemonId === entry.pokemonId) continue;
    const profile = after.trainerProfiles?.find(p => p.owner === entry.owner);
    const route = profile?.path || [];
    const from = route.indexOf(old.pokemonId), to = route.indexOf(entry.pokemonId);
    if (from < 0 || to <= from) continue;
    for (let index = from; index < to; index++) events.push({ from: route[index], to: route[index + 1], owner: entry.owner });
  }
  return events;
}

export function createEvolutionScene({ catalog, sprites, reducedMotion = false }) {
  const screen = document.getElementById('game-screen');
  const scene = document.createElement('section');
  scene.className = 'evolution-scene';
  scene.hidden = true;
  scene.setAttribute('aria-labelledby', 'evolution-title');
  scene.innerHTML = '<div class="evolution-rays" aria-hidden="true"></div><div class="evolution-orbit" aria-hidden="true"></div><div class="evolution-heading"><span>UN NUEVO PODER DESPIERTA</span><h2 id="evolution-title">¡Está evolucionando!</h2><p id="evolution-owner"></p></div><div class="evolution-art"><div class="evolution-halo" aria-hidden="true"></div><img class="evolution-before" alt=""><img class="evolution-after" alt=""><div class="evolution-sparks" aria-hidden="true"></div></div><div class="evolution-result" role="status"><p id="evolution-message"></p><span id="evolution-hint">Su nueva forma está por aparecer…</span><button type="button" id="evolution-continue">Continuar</button></div>';
  screen.append(scene);
  const beforeImage = scene.querySelector('.evolution-before');
  const afterImage = scene.querySelector('.evolution-after');
  const sparks = scene.querySelector('.evolution-sparks');
  for (let i = 0; i < 12; i++) {
    const spark = document.createElement('i');
    spark.textContent = '✦';
    spark.style.cssText = `--angle:${i * 30}deg;--delay:${i * .13}s;--distance:${90 + i % 3 * 20}px`;
    sparks.append(spark);
  }
  let queue = [], active = null, startedAt = 0;
  const duration = reducedMotion ? 1800 : 5200;
  scene.style.setProperty('--evolution-duration', `${duration}ms`);
  const close = () => { active = null; scene.hidden = true; scene.classList.remove('playing'); };
  scene.querySelector('#evolution-continue').addEventListener('click', close);
  return {
    accept(before, after) {
      if (before && before.round !== after.round) { queue = []; close(); }
      queue.push(...findEvolutions(before, after)); queue = queue.slice(-6);
    },
    update(state, now) {
      if (!['capture', 'countdown'].includes(state.phase)) { queue = []; close(); return; }
      if (!active && queue.length) {
        active = queue.shift(); startedAt = now;
        const from = catalog.get(active.from), to = catalog.get(active.to);
        if (!from || !to) { close(); return; }
        beforeImage.src = sprites.source(from); beforeImage.dataset.pokemonId = from.id; beforeImage.alt = from.name;
        afterImage.src = sprites.source(to); afterImage.dataset.pokemonId = to.id; afterImage.alt = to.name;
        scene.querySelector('#evolution-owner').textContent = active.owner;
        scene.querySelector('#evolution-message').textContent = `¿Qué? ¡${from.name} está evolucionando!`;
        scene.querySelector('#evolution-title').textContent = '¡Está evolucionando!';
        scene.querySelector('#evolution-hint').textContent = 'Su nueva forma está por aparecer…';
        scene.classList.remove('playing'); scene.hidden = false;
        // A new animation instance also restarts correctly for consecutive stages.
        for (const animation of scene.getAnimations({ subtree: true })) animation.cancel();
        scene.classList.add('playing');
      }
      if (!active) return;
      if (!active.revealed && now - startedAt > duration * .72) {
        active.revealed = true;
        scene.querySelector('#evolution-title').textContent = '¡Evolución completada!';
        scene.querySelector('#evolution-message').textContent = `¡${catalog.get(active.from).name} evolucionó a ${catalog.get(active.to).name}!`;
        scene.querySelector('#evolution-hint').textContent = 'Tu progreso y su nueva forma están guardados.';
      }
      if (now - startedAt >= duration) close();
    },
  };
}

import {fighterPose} from './fighter-pose.js';
import {createRenderDiagnostics} from './render-diagnostics.js';
import { createMotionSetting } from './motion.js';
import { createGameViewport } from './viewport.js';
import { sampleRenderClock } from './render-clock.js';
import { hasMegaEvolution } from './megas.js';
import { createBattlePresentation } from './battle-presentation.js';
import { createArenaAudio } from './arena-audio.js';
import { ATTACK_STYLES, renderAttackEffect } from './attacks.js';
import { createSpriteMode } from './sprites.js';
import { getPokemonMoves } from './movesets.js';
import { createArenaCamera } from './camera.js';
import { createMultiEvolution } from './evolution-multi.js';
import { normalizeAvatarUrl } from './avatars.js';

(() => {
  'use strict';
  const $ = (selector) => document.querySelector(selector);
  const overlay = new URLSearchParams(location.search).get('overlay') === '1';
  document.body.classList.toggle('overlay', overlay);
  createGameViewport();
  const catalog = new Map();
  const sprites = createSpriteMode({ catalog });
  const fighterEls = new Map();
  const slotEls = [];
  const reducedMotion = createMotionSetting();
  const arenaView = createArenaCamera({ reducedMotion });
  const evolutionScene = createMultiEvolution({ catalog, sprites, reducedMotion });
  const clamp = (n, min, max) => Math.max(min, Math.min(max, n));
  const xml = (text) => String(text).replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' }[char]));
  const arenaAudio = createArenaAudio();
  const diagnostics=createRenderDiagnostics();
  const battlePresentation = createBattlePresentation({catalog,sprites});
  let state = null;
  let previousState = null;
  let stateAt = 0;
  let finalistsRenderKey='';
  let effectsFrameAt=-Infinity;
  const effectNodes=new Map();
  let connected = false;
  let catalogReady = false;
  let catalogError = false;
  let streamerDirty = false;
  let lastPhaseKey = '';
  let lastResultKey = '';
  let lastRosterKey = '';
  let toastTimer;
  let pendingTaps = false;
  let pendingDemo = false;
  let trainerProfile = null;
  let trainerRequest = 0;
  let trainerTimer;
  const ownerKey = owner => owner.normalize('NFKC').trim().toLocaleLowerCase('es');

  for (let index = 0; index < 10; index++) {
    const slot = document.createElement('div');
    slot.className = 'capture-slot empty';
    slot.setAttribute('aria-label', `Espacio ${index + 1}, disponible`);
    const art = document.createElement('div');
    art.className = 'slot-art';
    const placeholder = document.createElement('span');
    placeholder.className = 'slot-placeholder';
    const number = document.createElement('span');
    number.textContent = String(index + 1).padStart(2, '0');
    placeholder.append(number);
    art.append(placeholder);
    const info = document.createElement('div');
    info.className = 'slot-info';
    const name = document.createElement('strong');
    const owner = document.createElement('span');
    const meta = document.createElement('small');
    name.textContent = 'Por descubrir';
    owner.textContent = '50 tap taps';
    info.append(name, owner, meta);
    const indexLabel = document.createElement('span');
    indexLabel.className = 'slot-index';
    indexLabel.textContent = String(index + 1).padStart(2, '0');
    slot.append(art, info, indexLabel);
    $('#capture-grid').append(slot);
    slotEls.push({ el: slot, art, name, owner, meta, key: '' });
  }

  function validState(value) {
    const finite = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0;
    const integer = (n) => Number.isSafeInteger(n) && n >= 0;
    const text = (s, max) => typeof s === 'string' && s.length > 0 && [...s].length <= max;
    const point = (p) => p && finite(p.x) && finite(p.y) && p.x <= 100 && p.y <= 100;
    const id = (s) => typeof s === 'string' && /^round-[1-9]\d*-slot-([1-9]|10)$/.test(s);
    const entry = (p) => p && id(p.id) && Number.isInteger(p.pokemonId) && p.pokemonId >= 1 && p.pokemonId <= 251 && Number.isInteger(p.slot) && p.slot >= 1 && p.slot <= 10 && text(p.owner, 40) && typeof p.isStreamer === 'boolean';
    if (!value || value.version !== 2 || !integer(value.round) || value.round < 1 || !['capture', 'countdown', 'battle', 'celebration'].includes(value.phase) || !finite(value.time) || !finite(value.phaseRemainingMs) || !finite(value.idleRemainingMs) || !text(value.streamerName, 40) || value.capacity !== 10 || value.threshold !== 50) return false;
    if (!value.taps || !integer(value.taps.total) || (!value.progression && value.taps.total > 500) || value.taps.progress !== value.taps.total % 50) return false;
    if (!Array.isArray(value.roster) || value.roster.length > 10 || !value.roster.every((p, index) => entry(p) && p.slot === index + 1 && p.id === `round-${value.round}-slot-${p.slot}`)) return false;
    const combat = value.battle;
    if (!combat || combat.version !== 1 || !finite(combat.time) || !integer(combat.attacks) || !integer(combat.totalDefeats) || !Array.isArray(combat.fighters) || combat.fighters.length !== value.roster.length || !Array.isArray(combat.effects) || combat.effects.length > 60) return false;
    const roster = new Map(value.roster.map((p) => [p.id, p]));
    const fighterIds = new Set();
    for (const f of combat.fighters) {
      if (!point(f) || !roster.has(f.id) || fighterIds.has(f.id) || f.pokemonId !== roster.get(f.id).pokemonId || !finite(f.hp) || f.hp > f.maxHp || !Number.isInteger(f.level) || f.level < 1 || f.level > 100 || f.maxHp !== (100 + 5 * (f.level - 1)) * (roster.get(f.id).team==='boss'?3:1) || ![1, -1].includes(f.facing) || !['idle', 'walk', 'attack', 'hit', 'faint', 'respawn', 'heal'].includes(f.motion) || !finite(f.motionUntil) || !integer(f.kills) || !finite(f.respawnAt)) return false;
      if (f.attackStyle !== undefined && !ATTACK_STYLES.includes(f.attackStyle) || f.attackName !== undefined && (typeof f.attackName !== 'string' || f.attackName.length > 50) || f.attackSerial !== undefined && !integer(f.attackSerial)) return false;
      fighterIds.add(f.id);
    }
    if (!combat.effects.every((e) => point(e) && integer(e.id) && finite(e.start) && finite(e.duration) && e.duration > 0 && e.duration <= 5000 && finite(e.hue) && e.hue < 360 && ['projectile', 'damage', 'impact', 'respawn', 'heal'].includes(e.type) && (e.type !== 'projectile' || finite(e.toX) && finite(e.toY) && e.toX <= 100 && e.toY <= 100) && (!['damage', 'heal'].includes(e.type) || text(e.text, 50)))) return false;
    if (!combat.effects.every(e => (e.style === undefined || ATTACK_STYLES.includes(e.style)) && (e.attackName === undefined || text(e.attackName, 50)))) return false;
    if (!combat.lastEvent || typeof combat.lastEvent.text !== 'string' || combat.lastEvent.text.length > 250) return false;
    if (value.winner !== null && (!entry(value.winner) || !point(value.winner) || !finite(value.winner.hp) || !integer(value.winner.kills))) return false;
    if (value.phase === 'celebration' && (!value.winner || !roster.has(value.winner.id))) return false;
    if (value.lastResult !== null && (!entry(value.lastResult) || !integer(value.lastResult.round))) return false;
    return true;
  }
  function toast(text) {
    $('#toast').textContent = text;
    $('#toast').classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('#toast').classList.remove('visible'), 3400);
  }
  function updateButtons() {
    const open = connected && (!state?.previewMode || (state?.finalMode&&state.phase==='battle'&&!state.introRemainingMs)) && (state?.phase === 'capture' || (state?.finalMode && state.phase==='battle' && !state.introRemainingMs)) && catalogReady;
    document.querySelectorAll('[data-taps]').forEach((button) => { button.disabled = !open || pendingTaps; });
    $('#trainer-corgi').disabled = !connected || state?.previewMode || state?.phase !== 'capture' || pendingTaps;
    $('#trainer-donut').disabled = !state || state.previewMode || state.phase !== 'capture' || pendingTaps;
    $('#trainer-reroll').disabled = !open || state?.phase !== 'capture' || pendingTaps;
    $('#trainer-restore').disabled = !open || state?.phase !== 'capture' || pendingTaps;
    $('#reset').disabled = !connected || !state;
    const demoReady = connected && state && catalogReady && !pendingDemo;
    $('#demo-duel').disabled = !demoReady || $('#demo-pokemon-a').value === $('#demo-pokemon-b').value;
    $('#demo-random').disabled = !demoReady;
    $('#streamer-form button').disabled = !connected;
  }
  function updateTrainerView() {
    if (!catalogReady || !state?.progression) return;
    const owner = $('#participant-name').value.trim() || 'Espectador';
    const latest = state.trainerProfiles?.find(p => ownerKey(p.owner) === ownerKey(owner));
    if (latest) trainerProfile = latest;
    const p = trainerProfile && ownerKey(trainerProfile.owner) === ownerKey(owner) ? trainerProfile : null;
    const pokemon = p?.pokemonId && catalog.get(p.pokemonId);
    $('#trainer-restore').hidden = !p?.previous;
    const image = $('#trainer-image');
    image.hidden = !pokemon;
    if (pokemon) { image.dataset.pokemonId = pokemon.id; if (image.getAttribute('src') !== sprites.source(pokemon)) image.src = sprites.source(pokemon); image.alt = pokemon.name; }
    else { image.removeAttribute('src'); image.removeAttribute('data-pokemon-id'); }
    $('#trainer-pokemon').textContent = pokemon?.name || 'Primera captura';
    $('#trainer-level').textContent = `Nivel ${p?.level || 1}`;
    $('#trainer-evolution').textContent = !p ? 'Consultando progreso…' : !p.captured ? `Faltan ${50 - p.taps} tap taps para capturarlo.`
      : p.nextEvolutionLevel ? `Evoluciona en nivel ${p.nextEvolutionLevel} · faltan ${p.tapsToEvolution} taps.`
      : p.level === 100 ? 'Nivel máximo alcanzado.' : 'Sin más evoluciones. Puede seguir subiendo de nivel.';
    const progress = p?.xp || 0;
    $('#tap-progress').textContent = progress;
    $('#tap-meter').setAttribute('aria-valuenow', progress);
    $('#tap-progress-bar').style.width = `${progress * 2}%`;
    $('#tap-remaining').textContent = state.phase !== 'capture' ? 'Entrenamiento cerrado' : p?.level === 100 ? 'Nivel máximo' : `Faltan ${50-progress} para ${p?.captured ? 'subir de nivel' : 'capturar'}`;
  }
  async function loadTrainerProfile() {
    const request = ++trainerRequest;
    const owner = $('#participant-name').value.trim() || 'Espectador';
    try {
      const response = await fetch(`/api/trainer?owner=${encodeURIComponent(owner)}`);
      const result = await response.json();
      if (request !== trainerRequest) return;
      if (!response.ok) throw new Error(result.error);
      trainerProfile = result.profile;
      updateTrainerView();
    } catch { if (request === trainerRequest) $('#trainer-evolution').textContent = 'No se pudo consultar tu progreso. Reintenta cambiando el nombre.'; }
  }
  function updateDemoDetails() {
    const ids = [Number($('#demo-pokemon-a').value), Number($('#demo-pokemon-b').value)];
    const moveCounts = [];
    for (const [index, suffix] of ['a', 'b'].entries()) {
      const pokemon = catalog.get(ids[index]);
      const moves = getPokemonMoves(ids[index]);
      moveCounts.push(moves.length);
      $(`#demo-name-${suffix}`).textContent = `${pokemon?.name || 'Pokémon'} · ${moves.length} ${moves.length === 1 ? 'movimiento' : 'movimientos'}`;
      $(`#demo-moves-${suffix}`).replaceChildren(...moves.map(move => {
        const item = document.createElement('li');
        item.textContent = move.name;
        return item;
      }));
    }
    const restricted = ids.filter((id, index) => moveCounts[index] < 8).map(id => catalog.get(id)?.name).filter(Boolean);
    $('#demo-moves-summary').textContent = `Ver sus ${moveCounts.reduce((sum, count) => sum + count, 0)} movimientos`;
    const copying = ids.some(id => id === 132 || id === 235);
    $('#demo-help').textContent = ids[0] === ids[1] ? 'Elige dos Pokémon diferentes.'
      : copying ? 'Ditto usa Transformación y Smeargle usa Esquema: copian los movimientos del rival durante la pelea.'
      : restricted.length ? `${restricted.join(' y ')} ${restricted.length === 1 ? 'tiene' : 'tienen'} un repertorio más limitado. La prueba respeta sus movimientos disponibles.`
      : 'Hasta ocho movimientos por Pokémon. La prueba reduce el daño para que veas su repertorio.';
    updateButtons();
  }
  function updateOwnerBadge(item, entry) {
    item.owner.textContent = entry.owner;
    item.initials.textContent = entry.owner.trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join('').toLocaleUpperCase('es');
    let url = '';
    try { url = normalizeAvatarUrl(entry.avatarUrl) || ''; } catch { /* Use initials for unavailable photos. */ }
    if (item.avatarUrl === url) return;
    item.avatarUrl = url;
    item.photo.hidden = true; item.initials.hidden = false;
    if (url) item.photo.src = url;
    else item.photo.removeAttribute('src');
  }
  function reconcileRoster() {
    if (!state || !catalogReady) return;
    const rosterKey = `${state.round}:${state.roster.map((p) => `${p.id}:${p.pokemonId}:${p.owner}:${p.isStreamer}:${p.level}:${p.xp}:${p.avatarUrl || ''}:${p.mega || ''}`).join('|')}`;
    if (lastRosterKey === rosterKey) return;
    lastRosterKey = rosterKey;
    for (let index = 0; index < 10; index++) {
      const slot = slotEls[index];
      const entry = state.roster[index];
      const pokemon = entry && catalog.get(entry.pokemonId);
      if(pokemon)sprites.preload(pokemon,entry.mega);
      const key = entry ? `${entry.id}:${entry.pokemonId}:${entry.owner}:${entry.level}:${entry.xp}:${entry.mega || ''}` : '';
      if (slot.key === key) continue;
      const wasEmpty = !slot.key;
      slot.key = key;
      slot.el.classList.toggle('filled', Boolean(entry));
      slot.el.classList.toggle('empty', !entry);
      slot.el.classList.remove('new-capture');
      slot.el.querySelector('.mega-capability')?.remove();
      slot.el.classList.toggle('has-mega',Boolean(entry && hasMegaEvolution(entry.pokemonId)));
      if (entry && pokemon) {
        const image = document.createElement('img');
        image.src = sprites.source(pokemon, entry.mega);
        image.dataset.mega = entry.mega || '';
        image.dataset.pokemonId = pokemon.id;
        image.alt = pokemon.name;
        image.draggable = false;
        slot.art.replaceChildren(image);
        if(hasMegaEvolution(entry.pokemonId)){
          const badge=document.createElement('span');badge.className='mega-capability';badge.textContent=entry.mega?'¡Megaevolucionado!':'Tiene megaevolución';
          badge.title='Su cadena tiene una megaforma disponible. La Donita completa la evolución y activa la megaevolución.';
          slot.el.append(badge);
        }
        slot.name.textContent = entry.mega ? `Mega ${pokemon.name}` : pokemon.name;
        slot.owner.textContent = entry.owner;
        slot.owner.classList.toggle('streamer-marker', entry.isStreamer);
        slot.meta.textContent = `NIVEL ${entry.level || 1}${entry.nextEvolutionLevel ? ` · EVO NV ${entry.nextEvolutionLevel}` : ''}${entry.isStreamer ? ' · STREAMER' : ''}`;
        slot.el.setAttribute('aria-label', `Espacio ${index + 1}: ${pokemon.name}, de ${entry.owner}`);
        if (wasEmpty) slot.el.classList.add('new-capture');
      } else {
        const placeholder = document.createElement('span');
        placeholder.className = 'slot-placeholder';
        const number = document.createElement('span');
        number.textContent = String(index + 1).padStart(2, '0');
        placeholder.append(number);
        slot.art.replaceChildren(placeholder);
        slot.name.textContent = 'Por descubrir';
        slot.owner.textContent = '50 tap taps';
        slot.owner.classList.remove('streamer-marker');
        slot.meta.textContent = '';
        slot.el.setAttribute('aria-label', `Espacio ${index + 1}, disponible`);
      }
    }
    const current = new Map(state.roster.map((p) => [p.id, p]));
    for (const [id, item] of fighterEls) {
      if (!current.has(id) || current.get(id).pokemonId !== item.pokemonId) { item.el.remove(); fighterEls.delete(id); }
    }
    for (const entry of state.roster) {
      if (fighterEls.has(entry.id)) { const item = fighterEls.get(entry.id); updateOwnerBadge(item, entry); const image = item.el.querySelector('.fighter-core img'); image.dataset.mega = entry.mega || ''; const src=sprites.source(catalog.get(entry.pokemonId),entry.mega,image.dataset.back==='true');if(image.getAttribute('src')!==src)image.src=src;continue; }
      const pokemon = catalog.get(entry.pokemonId);
      const el = document.createElement('div');
      el.className = 'round-fighter';
      el.dataset.fighterId = entry.id;
      const shadow = document.createElement('span');
      shadow.className = 'fighter-shadow';
      const core = document.createElement('div');
      core.className = 'fighter-core';
      const image = document.createElement('img');
      image.src = sprites.source(pokemon, entry.mega);
      image.dataset.mega = entry.mega || '';
      image.dataset.pokemonId = pokemon.id;
      image.alt = pokemon.name;
      image.draggable = false;
      core.append(image);
      const label = document.createElement('div');
      label.className = 'fighter-label';
      const avatar = document.createElement('span');
      avatar.className = 'owner-avatar';
      const initials = document.createElement('span');
      initials.className = 'owner-initials';
      const photo = document.createElement('img');
      photo.alt = '';
      photo.referrerPolicy = 'no-referrer';
      photo.hidden = true;
      photo.addEventListener('error', () => { photo.hidden = true; initials.hidden = false; });
      photo.addEventListener('load', () => { photo.hidden = false; initials.hidden = true; });
      avatar.append(initials, photo);
      const owner = document.createElement('strong');
      owner.textContent = entry.owner;
      label.append(avatar, owner);
      const health = document.createElement('div');
      health.className = 'fighter-health';
      const fill = document.createElement('span');
      health.append(fill);
      const status = document.createElement('span');
      status.className = 'fighter-status';
      el.append(shadow, core, label, health, status);
      $('#fighter-layer').append(el);
      const item = { el, image, core, pokemonId: entry.pokemonId, health, fill, status, owner, photo, initials, avatarUrl: null };
      updateOwnerBadge(item, entry);
      fighterEls.set(entry.id, item);
    }
  }
  function updatePhase() {
    if (!state) return;
    const phaseKey = `${state.round}:${state.phase}`;
    $('#game-screen').dataset.phase = state.phase;
    const nextPreview=document.getElementById('preview-next');if(nextPreview){nextPreview.disabled=!state.previewMode;nextPreview.textContent=({capture:'Iniciar combate',countdown:'Entrar al combate',battle:'Mostrar ganador',celebration:state.finalists?.length===3&&!state.finalMode?'Ver entrada a la final':'Continuar ronda'})[state.phase];}
    $('#game-screen').classList.toggle('boss-final',Boolean(state.finalMode));
    const teamVictory=state.finalMode&&state.phase==='celebration'&&!state.winner?.isStreamer;
    $('#game-screen').classList.toggle('team-victory',Boolean(teamVictory));
    document.querySelector('.winner-heading>p').textContent=teamVictory?'EQUIPO VICTORIOSO':'ÚLTIMO EN PIE';
    const bossName=catalog.get(state.roster.find(e=>e.team==='boss')?.pokemonId)?.name||'el legendario';
    document.querySelector('.battle-phase').lastChild.textContent = state.finalMode ? ' FINAL CONTRA '+bossName.toLocaleUpperCase('es') : ' DUELO EN CURSO';
    document.querySelector('.battle-footer>span').textContent = state.finalMode ? 'TUS TAPS CURAN A TU POKÉMON · EL PÚBLICO CURA AL JEFE' : 'SOLO UNO SERÁ EL GANADOR';
    document.querySelector('.winner-heading h2').textContent = state.finalMode ? '¡Final terminada!' : '¡Tenemos ganador!';
    const finalists = $('#finalists');finalists.hidden=!state.finalists?.length;
    const finalistKey=JSON.stringify(state.finalists||[]);
    if(finalistKey!==finalistsRenderKey){finalistsRenderKey=finalistKey;finalists.replaceChildren();
    for(const [index,entry] of (state.finalists||[]).entries()){const card=document.createElement('div');const image=document.createElement('img');image.src=sprites.source(catalog.get(entry.pokemonId));image.alt=catalog.get(entry.pokemonId)?.name || 'Pokémon';const label=document.createElement('span');label.textContent=`${index+1}. ${entry.owner} · Nv ${entry.level||1}`;card.append(image,label);finalists.append(card);}
    }
    $('#final-title').hidden = !state.finalists?.length;
    $('#lobby-scene').hidden = state.finalMode || !['capture', 'countdown'].includes(state.phase);
    $('#countdown-scene').hidden = state.phase !== 'countdown';
    $('#battle-scene').hidden = !['battle', 'celebration'].includes(state.phase);
    $('#winner-scene').hidden = state.phase !== 'celebration';
    $('#capture-lock').hidden = state.phase === 'capture' || (state.finalMode && state.phase==='battle');
    const phases = { capture: 'CAPTURA', countdown: 'EN 10 SEGUNDOS', battle: 'DUELO', celebration: 'GANADOR' };
    $('#phase-label').textContent = phases[state.phase];
    $('#phase-label').classList.toggle('closed', state.phase !== 'capture');
    $('#round-number').textContent = String(state.round).padStart(2, '0');
    $('#lobby-count').textContent = String(state.roster.length);
    $('#slot-total').textContent = `${state.roster.length} / 10`;
    $('#support-panel').hidden=!state.finalMode;
    const boss=state.battle.fighters.find(f=>state.roster.find(e=>e.id===f.id)?.team==='boss');
    if(boss){$('#boss-health').max=boss.maxHp;$('#boss-health').value=boss.hp;$('#support-rules').textContent=`${bossName} · nivel ${boss.level} · ${boss.hp}/${boss.maxHp} PS. Público: 100 taps = 2%, máximo 4% cada 5 s. Entrenador: 50 taps = 5%, máximo 10% cada 5 s.`;}
    $('#support-status').textContent=`Público: ${state.support?.audienceProgress||0}/100 taps hacia la próxima curación.`;
    const help=state.support?.last;$('#support-last').textContent=help?`${help.owner}: +${help.healed} PS a ${help.side==='boss'?'jefe':'su Pokémon'} · ${help.progress}/${help.threshold} taps`:'Todavía no hay curación. Espera al primer ataque para probar los taps.';
    $('#round-participants').textContent = String(state.roster.length);
    $('#round-attacks').textContent = state.battle.attacks.toLocaleString('es-MX');
    $('#round-defeats').textContent = String(state.battle.totalDefeats);
    $('#tap-total').textContent = state.taps.total.toLocaleString('es-MX');
    $('#tap-progress').textContent = String(state.taps.progress);
    $('#tap-meter').setAttribute('aria-valuenow', String(state.taps.progress));
    $('#tap-progress-bar').style.width = `${state.taps.progress * 2}%`;
    $('#tap-remaining').textContent = state.phase === 'capture' ? `Faltan ${50 - state.taps.progress}` : 'Capturas cerradas';
    $('#countdown-roster-count').textContent = state.finalMode ? `FINAL: tres campeones contra ${bossName}. Taps propios curan a tu Pokémon; los demás curan al jefe.` : state.awaitingPresentations ? 'Terminando capturas y evoluciones… Después comienza la cuenta de 10.' : `${state.roster.length} Pokémon. Un solo ganador.`;
    const alive = state.battle.fighters.filter((f) => f.hp > 0).length;
    $('#alive-count').textContent = String(alive);
    $('#alive-label').textContent = alive === 1 ? 'EN PIE' : 'EN PIE';
    $('#battle-eliminated').textContent = `${state.battle.totalDefeats} ${state.battle.totalDefeats === 1 ? 'eliminado' : 'eliminados'}`;
    $('#round-event').textContent = state.phase === 'capture' ? (state.trainingEvent || (state.roster.length ? `${state.roster.length} Pokémon esperando el duelo.` : 'Esperando la primera captura.')) : state.phase === 'countdown' ? 'Capturas cerradas. El duelo está por comenzar.' : state.phase === 'celebration' ? '¡Tenemos ganador!' : 'Duelo en curso.';
    if (!streamerDirty && document.activeElement !== $('#streamer-name')) $('#streamer-name').value = state.streamerName;
    if (phaseKey !== lastPhaseKey) {
      lastPhaseKey = phaseKey;
      const camera = $('#arena-camera');
      if (state.phase === 'celebration' && state.winner) {
        const winner = state.winner;
        const teamWin=state.finalMode&&!winner.isStreamer;
        camera.style.transformOrigin = teamWin?'50% 60%':`${winner.x}% ${winner.y}%`;
        camera.style.transform = teamWin?'none':`translate(${50 - winner.x}%,${53 - winner.y}%) scale(2.15)`;
        const pokemon = catalog.get(winner.pokemonId);
        $('#winner-name').textContent = `${winner.mega ? 'Mega ' : ''}${pokemon?.name || 'Pokémon'}`;
        $('#winner-owner').textContent = state.finalMode ? (winner.isStreamer ? 'El jefe ganó la final' : '¡Ganó el equipo de finalistas!') : winner.owner;
        $('#winner-round').textContent = `CAMPEÓN DE LA RONDA ${String(state.round).padStart(2, '0')}`;
        const survivors=$('#team-survivors');survivors.replaceChildren();survivors.hidden=!teamWin;
        if(teamWin)for(const entry of state.finalSurvivors||[]){const card=document.createElement('div');const image=document.createElement('img');image.src=sprites.source(catalog.get(entry.pokemonId));image.alt=catalog.get(entry.pokemonId)?.name||'Pokémon';const label=document.createElement('strong');label.textContent=entry.owner;card.append(image,label);survivors.append(card);}
        $('#winner-name').hidden=teamWin;
        $('#winner-stats').textContent = teamWin ? `${state.finalSurvivors.length} sobrevivientes · ${state.finalSurvivors.reduce((sum,e)=>sum+e.hp,0)} PS de equipo` : `${winner.kills} ${winner.kills === 1 ? 'rival derrotado' : 'rivales derrotados'} · ${winner.hp} PS restantes`;
      } else { camera.style.transform = ''; camera.style.transformOrigin = ''; }
    }
    const result = state.lastResult;
    const resultKey = result ? `${result.id}:${result.pokemonId}:${result.owner}` : '';
    if (lastResultKey !== resultKey) {
      lastResultKey = resultKey;
      $('#previous-winner').hidden = !result;
      if (result) {
        const pokemon = catalog.get(result.pokemonId);
        if (pokemon) { $('#previous-winner-image').src = sprites.source(pokemon, result.mega); $('#previous-winner-image').dataset.mega = result.mega || ''; $('#previous-winner-image').dataset.pokemonId = pokemon.id; $('#previous-winner-image').alt = pokemon.name; }
        $('#previous-winner-name').textContent = pokemon?.name || 'Pokémon';
        $('#previous-winner-owner').textContent = result.owner;
      }
    }
    updateTrainerView();
    updateButtons();
  }
  function renderEffects(time) {
    const host=$('#effects');
    if (!state || state.phase !== 'battle') {if(effectNodes.size){host.replaceChildren();effectNodes.clear();}return;}
    const visible=new Set();
    let markup = '';
    for (const e of state.battle.effects) {
      const p = clamp((time - e.start) / e.duration, 0, 1);
      if (p >= 1) continue;
      visible.add(e.id);markup='';
      const x = e.x * 6, y = e.y * 9;
      if (e.type === 'projectile' || e.type === 'impact') {
        const travel=e.type==='projectile'?Math.min(1,p/.9):0;
        const cx=x+((e.toX??e.x)*6-x)*travel, cy=y+((e.toY??e.y)*9-y)*travel;
        markup += `<g transform="translate(${cx} ${cy}) scale(.6) translate(${-cx} ${-cy})">${renderAttackEffect(e,p,{reducedMotion})}</g>`;
      } else if (e.type === 'damage' || e.type === 'heal') {
        markup += `<text x="${x}" y="${y - 38 - p * 45}" opacity="${1 - p * p}" text-anchor="middle" font-family="system-ui,sans-serif" font-size="18" font-weight="800" stroke="#183326" stroke-width="4" paint-order="stroke" fill="#ffe1ad">${xml(e.text)}</text>`;
      }
      let node=effectNodes.get(e.id);if(!node){node=document.createElementNS('http://www.w3.org/2000/svg','g');host.append(node);effectNodes.set(e.id,node);}
      node.innerHTML=markup;
    }
    for(const [id,node]of effectNodes)if(!visible.has(id)){node.remove();effectNodes.delete(id);}
  }
  function render(now) {
    const healthy = connected && state && catalogReady && now - stateAt < 4000;
    $('#waiting-screen').hidden = Boolean(healthy);
    if (!healthy) {
      $('#waiting-message').textContent = catalogError ? 'No se pudo cargar el catálogo. Copia la carpeta assets completa y recarga.' : connected && !state ? 'Reinicia Iniciar Pokemon para cargar la nueva versión por rondas.' : 'Mantén abierto el servidor local. La arena se reconectará automáticamente.';
    }
    if (!state) return;
    const clock=sampleRenderClock(state,previousState,stateAt,now);
    const {age,time}=clock;
    const alpha=clock.alpha;
    const old = new Map(previousState?.battle.fighters.map((f) => [f.id, f]) || []);
    for (const f of state.battle.fighters) {
      const item = fighterEls.get(f.id);
      if (!item) continue;
      const prior = old.get(f.id);
      const interpolate = state.phase === 'battle' && prior && previousState?.round === state.round && Math.hypot(prior.x - f.x, prior.y - f.y) < 12;
      const x = interpolate ? prior.x + (f.x - prior.x) * alpha : f.x;
      const y = interpolate ? prior.y + (f.y - prior.y) * alpha : f.y;
      item.el.style.setProperty('--fighter-x',`${(x*3.6).toFixed(2)}px`);
      item.el.style.setProperty('--fighter-y',`${(y*6.4).toFixed(2)}px`);
      item.el.style.zIndex = String(200+Math.round(y));
      const image=item.image;
      const target=state.battle.fighters.find(t=>t.id===f.targetId);
      const dy=prior&&Math.abs(f.y-prior.y)>.02?f.y-prior.y:target?target.y-f.y:0;
      if(state.phase==='celebration')image.dataset.back='false';
      else if(Math.abs(dy)>.02)image.dataset.back=String(dy<0);
      const source=sprites.source(catalog.get(f.pokemonId),state.roster.find(e=>e.id===f.id)?.mega,image.dataset.back==='true');
      if(image.getAttribute('src')!==source)image.src=source;
      item.el.classList.toggle('teleporting',Boolean(f.teleportUntil && state.battle.time<f.teleportUntil));
      item.el.style.setProperty('--facing', state.phase==='celebration'?1:f.facing);
      item.el.dataset.attackStyle = f.attackStyle || 'charge';
      item.el.classList.toggle('winner', state.phase === 'celebration' && (state.winner?.id === f.id || (state.finalMode && state.finalSurvivors?.some(e=>e.id===f.id))));
      if (item.el.dataset.motion !== f.motion) item.el.dataset.motion = f.motion;
      const pose=fighterPose(f,time,{winner:item.el.classList.contains('winner'),reduced:reducedMotion});
      item.core.style.transform=pose.transform;item.core.style.opacity=String(pose.opacity);
      if(item.hp===f.hp&&item.maxHp===f.maxHp)continue;item.hp=f.hp;item.maxHp=f.maxHp;
      item.health.classList.toggle('low', f.hp / f.maxHp <= .3);
      item.fill.style.width = `${100 * f.hp / f.maxHp}%`;
      item.status.textContent = f.hp === 0 ? 'ELIMINADO' : `${f.hp} PS`;
      item.el.setAttribute('aria-label', `${catalog.get(f.pokemonId)?.name || 'Pokémon'}, de ${f.owner}: ${f.hp === 0 ? 'eliminado' : `${f.hp} PS`}`);
    }
    arenaView.update(state, now);
    evolutionScene.update(state, now);
    if(now-effectsFrameAt>=1000/30){renderEffects(time);effectsFrameAt=now;}
    if (state.phase === 'capture') {
      const seconds = Math.max(0, Math.ceil((state.idleRemainingMs - age) / 1000));
      $('#idle-time').textContent = `${String(Math.floor(seconds / 60)).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
      $('#idle-note').textContent = state.roster.length === 0 ? `Al cerrar, entrarán 2 Pokémon de ${state.streamerName}.` : state.roster.length === 1 ? `Al cerrar, entrará 1 Pokémon de ${state.streamerName}.` : 'Al cerrar, se muestran las animaciones y comienza el duelo.';
    } else if (state.phase === 'countdown') $('#countdown-number').textContent = state.awaitingPresentations ? '…' : String(Math.max(1, Math.ceil((state.phaseRemainingMs - age) / 1000)));
    else if (state.phase === 'celebration') $('#next-round').textContent = state.previewMode ? 'Pulsa Continuar ronda para avanzar' : `Nueva ronda en ${Math.max(1, Math.ceil((state.phaseRemainingMs - age) / 1000))} s`;
  }
  async function loadCatalog() {
    try {
      const response = await fetch('assets/pokemon/catalog.json');
      if (!response.ok) throw new Error('Catálogo no disponible');
      const entries = await response.json();
      if (!Array.isArray(entries) || entries.length !== 251) throw new Error('Catálogo incompleto');
      for (const p of entries) {
        if (!Number.isInteger(p.id) || p.id < 1 || p.id > 251 || catalog.has(p.id) || typeof p.name !== 'string' || !/^assets\/pokemon\/[a-z0-9-]+\.(gif|png)$/.test(p.sprite)) throw new Error('Catálogo inválido');
        catalog.set(p.id, p);
      }
      catalogReady = true;
      for (const [index, selector] of ['#demo-pokemon-a', '#demo-pokemon-b'].entries()) {
        const select = $(selector);
        select.replaceChildren(...entries.map(pokemon => {
          const option = document.createElement('option');
          option.value = pokemon.id;
          option.textContent = `${String(pokemon.id).padStart(3, '0')} · ${pokemon.name}`;
          return option;
        }));
        select.value = index === 0 ? '6' : '3';
      }
      updateDemoDetails();
      loadTrainerProfile();
      lastRosterKey = '';
      lastPhaseKey = '';
      lastResultKey = '';
      reconcileRoster();
      updatePhase();
    } catch { catalogError = true; }
    updateButtons();
  }
  async function sendAction(action, extra = {}) {
    if (overlay || !connected) return;
    try {
      const response = await fetch('/api/event', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, source: 'Prueba local', ...extra }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo enviar la acción.');
      if(action==='tap' && result.reason && (result.state?.finalMode||!result.accepted))toast(result.reason);
    } catch (error) { toast(error.message || 'No se pudo conectar con el servidor.'); }
  }
  document.querySelectorAll('[data-taps]').forEach((button) => button.addEventListener('click', async () => {
    if (pendingTaps || (state?.phase !== 'capture' && !(state?.finalMode && state.phase==='battle' && !state.introRemainingMs))) return;
    pendingTaps = true;
    updateButtons();
    const owner = $('#participant-name').value.trim() || 'Espectador';
    try {
      await sendAction('tap', { count: Number(button.dataset.taps), owner });
    } catch (error) { toast(error.message); }
    finally { pendingTaps = false; updateButtons(); }
  }));
  for(const image of document.querySelectorAll('[data-gift-icon]'))image.addEventListener('error',()=>{image.hidden=true;});
  $('#trainer-corgi').addEventListener('click',async()=>{try{await sendAction('gift',{gift:'corgi',owner:$('#participant-name').value.trim()||'Espectador'});await loadTrainerProfile();}catch(e){toast(e.message);}});
  $('#trainer-donut').addEventListener('click', async () => {
    if (pendingTaps) return; pendingTaps = true; updateButtons();
    try { await sendAction('gift', {gift:'donut', owner:$('#participant-name').value.trim() || 'Espectador'}); await loadTrainerProfile(); }
    catch (error) { toast(error.message); }
    finally { pendingTaps = false; updateButtons(); }
  });
  const previewPanel=document.createElement('section');previewPanel.className='panel preview-panel';previewPanel.innerHTML='<h2>Recorrido de prueba</h2><p>Llena diez plazas y avanza por las tres rondas y la final. Reiniciar ronda vuelve al juego normal.</p><button id=preview-start>Iniciar recorrido</button> <button id=preview-next>Continuar pantalla</button>';document.querySelector('.control-column').append(previewPanel);
  for(const action of ['preview-start','preview-next'])document.getElementById(action).addEventListener('click',()=>sendAction(action).catch(e=>toast(e.message)));
  $('#reset').addEventListener('click', () => sendAction('reset'));
  document.querySelectorAll('[data-evolution-preview]').forEach(button => button.addEventListener('click', () => { if (catalogReady) evolutionScene.preview(Number(button.dataset.evolutionPreview)); }));
  for (const action of ['trainer-reroll', 'trainer-restore']) {
    $(`#${action}`).addEventListener('click', async () => {
      if (pendingTaps || state?.phase !== 'capture') return;
      pendingTaps = true; updateButtons();
      const owner = $('#participant-name').value.trim() || 'Espectador';
      try { await sendAction(action === 'trainer-reroll' ? 'gift' : action, { owner, ...(action === 'trainer-reroll' ? { gift: 'rose' } : {}) }); await loadTrainerProfile(); }
      finally { pendingTaps = false; updateButtons(); }
    });
  }
  $('#participant-name').addEventListener('input', () => {
    trainerRequest++;
    trainerProfile = null;
    updateTrainerView();
    clearTimeout(trainerTimer);
    trainerTimer = setTimeout(loadTrainerProfile, 250);
  });
  async function startDemoDuel() {
    if (pendingDemo) return;
    const pokemonIds = [Number($('#demo-pokemon-a').value), Number($('#demo-pokemon-b').value)];
    if (pokemonIds[0] === pokemonIds[1]) return;
    pendingDemo = true;
    updateButtons();
    try { await sendAction('demo-duel', { pokemonIds }); }
    finally { pendingDemo = false; updateButtons(); }
  }
  $('#demo-duel').addEventListener('click', startDemoDuel);
  $('#demo-pokemon-a').addEventListener('change', updateDemoDetails);
  $('#demo-pokemon-b').addEventListener('change', updateDemoDetails);
  $('#demo-random').addEventListener('click', () => {
    if (pendingDemo || !catalogReady) return;
    const ids = [...catalog.keys()];
    const first = Math.floor(Math.random() * ids.length);
    const others = ids.filter((_, index) => index !== first);
    $('#demo-pokemon-a').value = ids[first];
    $('#demo-pokemon-b').value = others[Math.floor(Math.random() * others.length)];
    updateDemoDetails();
    startDemoDuel();
  });
  $('#streamer-name').addEventListener('input', () => { streamerDirty = true; });
  $('#streamer-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = $('#streamer-name').value.trim();
    try {
      const response = await fetch('/api/settings', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ streamerName: name }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'No se pudo guardar el nombre.');
      streamerDirty = false;
      $('#streamer-name').value = result.streamerName;
      $('#settings-status').textContent = `Guardado: ${result.streamerName}`;
      $('#settings-status').classList.remove('error');
    } catch (error) { $('#settings-status').textContent = error.message; $('#settings-status').classList.add('error'); }
  });
  const events = new EventSource('/api/events');
  events.addEventListener('open', () => { connected = true; $('#connection-dot').classList.add('connected'); $('#connection-label').textContent = 'Servidor local conectado'; updateButtons(); });
  events.addEventListener('error', () => { connected = false; $('#connection-dot').classList.remove('connected'); $('#connection-label').textContent = 'Reconectando al servidor…'; updateButtons(); });
  events.addEventListener('round', (event) => {
    try {
      const next = JSON.parse(event.data);
      if (!validState(next)) return;
      evolutionScene.accept(state, next);
      previousState = state;
      state = next;
      battlePresentation.update(next);
      arenaAudio.update(next);
      stateAt = performance.now();
      reconcileRoster();
      updatePhase();
    } catch(error) {diagnostics.error(error);}
  });
  function frame(now) { requestAnimationFrame(frame);diagnostics.frame(now);try{render(now);}catch(error){diagnostics.error(error);} }
  updateButtons();
  loadCatalog();
  requestAnimationFrame(frame);
  window.addEventListener('pagehide', () => events.close());
})();

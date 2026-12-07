import { createFinalSupport } from './final-support.js';
import { createPresentationQueue } from './presentation-queue.js';
import { findEvolutions } from './evolution-scene.js';
import { megaForm } from './megas.js';
import { randomInt } from 'node:crypto';
import { createBattle } from './battle.mjs';
import { validateCatalog, validateTapDelta } from './taps.mjs';
import { trainerKey } from './progression.mjs';
import { EVOLUTIONS } from './evolutions.js';
import { normalizeAvatarUrl } from './avatars.js';

export const ROUND_CAPACITY = 10;
export const ROUND_TAP_THRESHOLD = 50;

export function normalizeDisplayName(value) {
  if (typeof value !== 'string') throw new TypeError('El nombre debe ser texto.');
  const name = value.trim();
  if (!name || [...name].length > 40 || /[\u0000-\u001f\u007f-\u009f]/u.test(name)) {
    throw new TypeError('El nombre debe contener entre 1 y 40 caracteres sin controles.');
  }
  return name;
}

/** Server-owned round clock: all browser/capture clients receive the same state. */
export function createRounds({
  catalog,
  randomIndex = randomInt,
  streamerName: initialStreamerName = 'Streamer',
  idleMs = 120000,
  countdownMs = 10000,
  celebrationMs = 8000,
  trainers = null,
  battleIntroMs = 5000,
  finalRevealMs = 15000,
} = {}) {
  const pokemonIds = validateCatalog(catalog);
  const pokemonIdsSet = new Set(pokemonIds);
  for (const [label, value] of Object.entries({ idleMs, countdownMs, celebrationMs })) {
    if (!Number.isFinite(value) || value <= 0) throw new TypeError(`${label} debe ser positivo y finito.`);
  }
  if (![battleIntroMs,finalRevealMs].every(v=>Number.isFinite(v)&&v>=0))throw new Error('Duración de intro inválida.');
  let support=createFinalSupport();
  let openingUntil=0, finalNumber=0, survivors=[];
  const bosses=[150,250,151,243,245,244,249];
  function beginBattle(){phase='battle';deadline=0;openingUntil=time+battleIntroMs;}
  let streamerName = normalizeDisplayName(initialStreamerName);
  let battle = createBattle({ catalog, elimination: true });
  let time = 0;
  let round = 1;
  let phase = 'capture';
  let deadline = 0;
  let captureStartedAt = 0;
  let total = 0;
  let roster = [];
  let winner = null;
  let lastResult = null;
  let trainingOwners = new Map();
  let trainingEvent = '';
  let previewMode=false, previewAdvancing=false;
  let finalists = [], finalMode = false, demoMode = false;
  let presentations = createPresentationQueue();
  function record(entry, old, initialPath) {
    if (!trainers) return;
    let events;
    if (!old) {
      const first = initialPath?.[0] || entry.pokemonId;
      events = [{kind:'capture',from:first,to:first,owner:entry.owner}];
      if (initialPath) for (let i=1;i<initialPath.length;i++) events.push({kind:'evolution',from:initialPath[i-1],to:initialPath[i],owner:entry.owner});
    }
    else events = findEvolutions({round,roster:[old]}, {round,progression:true,roster:[entry],trainerProfiles:[trainers.peek(entry.owner)]}).map(e=>({...e,kind:'evolution'}));
    presentations.add(events.map(e=>({...e,avatarUrl:entry.avatarUrl || ''})),time);
  }

  function snapshot() {
    return {
      introRemainingMs: phase==='battle'?Math.max(0,openingUntil-time):0,
      introDurationMs:battleIntroMs,
      finalRevealMs, finalLineupRemainingMs:finalMode&&phase==='countdown'?Math.max(0,deadline-time-finalRevealMs):0,
      finalSurvivors:survivors.map(e=>({...e})),
      support:support.view(),
      previewMode,
      finalists: finalists.map(e=>({...e})), finalMode,
      version: 2,
      round,
      phase,
      time,
      phaseRemainingMs: phase === 'countdown' || phase === 'celebration' ? deadline ? Math.max(0, deadline - time) : countdownMs : 0,
      idleRemainingMs: phase === 'capture' ? Math.max(0, idleMs - (time - captureStartedAt)) : 0,
      streamerName,
      capacity: ROUND_CAPACITY,
      threshold: ROUND_TAP_THRESHOLD,
      progression: Boolean(trainers),
      trainerProfiles: trainers ? [...trainingOwners.values()].map(owner => trainers.peek(owner)) : [],
      trainingEvent,
      presentations: presentations.view(time),
      awaitingPresentations: phase === 'countdown' && !deadline,
      taps: { total, progress: total % ROUND_TAP_THRESHOLD },
      roster: roster.map(entry => ({ ...entry })),
      battle: battle.snapshot(),
      winner: winner ? { ...winner } : null,
      lastResult: lastResult ? { ...lastResult } : null,
    };
  }
  function clearRound() {
    support=createFinalSupport();
    openingUntil=0;survivors=[];
    finalMode = false; demoMode = false;
    phase = 'capture';
    deadline = 0;
    captureStartedAt = time;
    total = 0;
    roster = [];
    trainingOwners = new Map();
    trainingEvent = '';
    presentations = createPresentationQueue();
    winner = null;
    battle = createBattle({ catalog, elimination: true });
  }
  function reset() {
    round++;
    finalists = []; previewMode=false;
    clearRound();
    return snapshot();
  }
  function startDemoDuel(pokemonIds = [6, 3]) {
    if (!Array.isArray(pokemonIds) || pokemonIds.length !== 2 || pokemonIds.some(id => !Number.isInteger(id) || !pokemonIdsSet.has(id)) || pokemonIds[0] === pokemonIds[1]) {
      throw new TypeError('Elige dos Pokémon diferentes, con números del 1 al 251.');
    }
    round++;
    clearRound();
    previewMode=false;
    demoMode = true;
    roster = pokemonIds.map((pokemonId, index) => ({
      id: `round-${round}-slot-${index + 1}`, pokemonId, slot: index + 1,
      owner: 'Prueba', isStreamer: false,
    }));
    total = roster.length * ROUND_TAP_THRESHOLD;
    battle = createBattle({ catalog, elimination: true, showcase: true });
    battle.syncRoster(roster);
    beginBattle();
    return snapshot();
  }
  function addPokemon(owner, isStreamer = false) {
    const previousId = roster.at(-1)?.pokemonId;
    const pool = trainers ? EVOLUTIONS.roots : pokemonIds;
    const available = previousId ? pool.filter(id => id !== previousId) : pool;
    const index = randomIndex(available.length);
    if (!Number.isInteger(index) || index < 0 || index >= available.length) throw new Error('El generador aleatorio devolvió una posición inválida.');
    const slot = roster.length + 1;
    const pokemonId = available[index];
    roster.push({ id: `round-${round}-slot-${slot}`, pokemonId, slot, owner, isStreamer, ...(trainers ? { level: 1, xp: 0, nextEvolutionLevel: EVOLUTIONS.children[pokemonId]?.length ? 3 : null } : {}) });
    battle.syncRoster(roster);
    record(roster.at(-1));
  }
  function beginCountdown() {
    if (roster.length < 2) throw new Error('Se necesitan al menos dos Pokémon para comenzar.');
    phase = 'countdown';
    deadline = presentations.busy(time) ? 0 : time + countdownMs;
  }
  function changeTrainerPokemon(owner, restore = false) {
    if(previewMode)throw new Error('Termina el recorrido con Reiniciar ronda para usar regalos.');
    const cleanOwner = normalizeDisplayName(owner);
    if (!trainers) throw new Error('Entrenamiento no disponible.');
    if (phase !== 'capture') throw new Error('Espera a la pantalla de inicio para cambiar el Pokémon.');
    const old = roster.find(p=>!p.isStreamer && trainerKey(p.owner)===trainerKey(cleanOwner));
    const beforeEntry = old ? {...old} : null;
    const profile = restore ? trainers.restore(cleanOwner) : trainers.reroll(cleanOwner);
    // Reuse the same enrolment path without adding experience or fake taps.
    trainingOwners.set(trainerKey(cleanOwner), profile.owner);
    let entry = roster.find(p => !p.isStreamer && trainerKey(p.owner) === trainerKey(profile.owner));
    if (profile.captured) {
      if (!entry) { const slot = roster.length + 1; entry = { id: `round-${round}-slot-${slot}`, slot, owner: profile.owner, isStreamer: false }; roster.push(entry); }
      Object.assign(entry, { mega: null, pokemonId: profile.pokemonId, level: profile.level, xp: profile.xp, avatarUrl: profile.avatarUrl || '', nextEvolutionLevel: profile.nextEvolutionLevel, tapsToEvolution: profile.tapsToEvolution });
    } else if (entry) {
      roster.splice(roster.indexOf(entry), 1);
      roster.forEach((p, index) => { p.slot = index + 1; p.id = `round-${round}-slot-${p.slot}`; });
    }
    battle.syncRoster(roster);
    if (entry && profile.captured) record(entry, beforeEntry?.pokemonId === entry.pokemonId ? beforeEntry : null);
    trainingEvent = restore ? `${profile.owner} recuperó su Pokémon anterior.` : `${profile.owner}: nuevo Pokémon en nivel 1, listo para evolucionar.`;
    if (roster.length === ROUND_CAPACITY) beginCountdown();
    return snapshot();
  }
  function donut(owner, level=20) {
    if(previewMode)throw new Error('Termina el recorrido con Reiniciar ronda para usar regalos.');
    const cleanOwner = normalizeDisplayName(owner);
    if (!trainers || phase !== 'capture') throw new Error('Espera a la siguiente captura.');
    const entry = roster.find(p => !p.isStreamer && trainerKey(p.owner) === trainerKey(cleanOwner));
    if (!entry) throw new Error('Primero incorpora tu Pokémon a esta ronda.');
    const fighter = battle.snapshot().fighters.find(f => f.id === entry.id);
    if (!fighter?.hp) throw new Error('Un Pokémon eliminado debe esperar a la siguiente ronda.');
    const old = {...entry};
    const profile = trainers.boost(cleanOwner,level);
    Object.assign(entry, {pokemonId:profile.pokemonId, level:profile.level, xp:profile.xp, nextEvolutionLevel:profile.nextEvolutionLevel, tapsToEvolution:profile.tapsToEvolution, mega:level===20 ? megaForm(profile.pokemonId, round) : entry.mega || null});
    trainingOwners.set(trainerKey(cleanOwner), profile.owner);
    battle.upgrade(entry);
    record(entry, old);
    trainingEvent = entry.mega ? `¡${profile.owner} activó la megaevolución!` : `${profile.owner}: nivel ${profile.level}. Esta especie no tiene una megaforma disponible.`;
    return snapshot();
  }
  function tap({ count = 1, owner = 'Espectador', avatarUrl } = {}) {
    const photo = normalizeAvatarUrl(avatarUrl);
    if(previewMode && !(finalMode&&phase==='battle'&&time>=openingUntil))return {accepted:false,acceptedCount:0,ignoredCount:count,reason:'Recorrido de prueba: usa Continuar pantalla o Reiniciar ronda.',state:snapshot()};
    if (!validateTapDelta(count)) throw new RangeError('count debe ser un entero entre 1 y 10000.');
    const cleanOwner = normalizeDisplayName(owner);
    if(finalMode && phase==='battle' && time>=openingUntil) {
      const owned=roster.filter(e=>e.team==='heroes' && trainerKey(e.owner)===trainerKey(cleanOwner));
      const targets=owned.length?owned:roster.filter(e=>e.team==='boss');
      const result=support.apply({owner:trainerKey(cleanOwner),count,targets,fighters:battle.snapshot().fighters,time:battle.snapshot().time,heal:battle.heal});
      const healed=result.healed;
      return {accepted:true,acceptedCount:count,ignoredCount:0,reason:healed?`+${healed} PS`:`${result.progress}/${result.threshold} taps · vida completa, límite alcanzado o Pokémon eliminado.`,state:snapshot()};
    }
    if (phase !== 'capture') return { accepted: false, acceptedCount: 0, ignoredCount: count, reason: 'Las capturas están cerradas durante el duelo.', state: snapshot() };
    if (trainers) {
      const before = trainers.peek(cleanOwner);
      const profile = trainers.tap(cleanOwner, count, photo);
      trainingOwners.set(trainerKey(cleanOwner), profile.owner);
      total += count;
      if (profile.captured) {
        let entry = roster.find(p => !p.isStreamer && trainerKey(p.owner) === trainerKey(profile.owner));
        const wasEnrolled = Boolean(entry);
        if (!entry) {
          const slot = roster.length + 1;
          entry = { id: `round-${round}-slot-${slot}`, slot, owner: profile.owner, isStreamer: false };
          roster.push(entry);
        }
        const old = before.captured && before.pokemonId ? {...entry, pokemonId:before.pokemonId, mega:entry.mega} : null;
        Object.assign(entry, { pokemonId: profile.pokemonId, level: profile.level, xp: profile.xp, avatarUrl: profile.avatarUrl || '',
          nextEvolutionLevel: profile.nextEvolutionLevel, tapsToEvolution: profile.tapsToEvolution });
        battle.syncRoster(roster);
        record(entry, wasEnrolled ? old : null, !before.captured ? profile.path : null);
        const pokemon = catalog.find(p => p.id === profile.pokemonId)?.name || 'Pokémon';
        trainingEvent = before.pokemonId !== null && before.pokemonId !== profile.pokemonId ? `¡El Pokémon de ${profile.owner} evolucionó a ${pokemon}!`
          : `${profile.owner}: ${pokemon} · nivel ${profile.level}`;
      } else trainingEvent = `${profile.owner}: ${profile.taps}/50 tap taps para su primera captura.`;
      if (roster.length === ROUND_CAPACITY) beginCountdown();
      return { accepted: true, acceptedCount: count, ignoredCount: 0, state: snapshot() };
    }
    const acceptedCount = Math.min(count, ROUND_CAPACITY * ROUND_TAP_THRESHOLD - total);
    const capturesBefore = Math.floor(total / ROUND_TAP_THRESHOLD);
    total += acceptedCount;
    const captures = Math.floor(total / ROUND_TAP_THRESHOLD) - capturesBefore;
    for (let i = 0; i < captures; i++) addPokemon(cleanOwner);
    if (roster.length === ROUND_CAPACITY) beginCountdown();
    return { accepted: acceptedCount > 0, acceptedCount, ignoredCount: count - acceptedCount, state: snapshot() };
  }
  function startFinal() {
    const qualified = finalists.map(e=>({...e}));
    round++; clearRound(); finalMode = true;
    roster = qualified.map((e,i)=>({...e,id:`round-${round}-slot-${i+1}`,slot:i+1,team:'heroes',mega:null,x:28+i*22,y:88}));
    const level = Math.min(100,Math.max(1,Math.ceil(qualified.reduce((n,e)=>n+(e.level||1),0)/qualified.length*1.25)));
    roster.push({id:`round-${round}-slot-4`,slot:4,pokemonId:bosses[finalNumber++ % bosses.length],owner:'Jefe final',isStreamer:true,level,team:'boss',x:50,y:30});
    battle = createBattle({catalog,elimination:true,teams:true}); battle.syncRoster(roster);
    phase='countdown'; deadline=time+countdownMs+finalRevealMs;
  }
  function checkWinner() {
    const combat = battle.snapshot();
    const alive = combat.fighters.filter(fighter => fighter.hp > 0);
    if(finalMode) {
      const boss=alive.find(f=>roster.find(e=>e.id===f.id)?.team==='boss');
      const heroes=alive.filter(f=>roster.find(e=>e.id===f.id)?.team==='heroes');
      if(boss && heroes.length)return;
    } else if (alive.length !== 1 || combat.fighters.length < 2) return;
    const fighter = alive[0];
    if(!fighter)return;
    const entry = roster.find(item => item.id === fighter.id);
    winner = { ...entry, hp: fighter.hp, kills: fighter.kills, x: fighter.x, y: fighter.y, round };
    survivors=finalMode?alive.map(f=>({...roster.find(e=>e.id===f.id),hp:f.hp,kills:f.kills})):[];
    lastResult = { ...winner };
    if(trainers && !finalMode && !demoMode)finalists.push({...winner,mega:null});
    phase = 'celebration';
    deadline = time + celebrationMs;
  }
  function resolvePhase() {
    if (phase === 'capture' && time - captureStartedAt >= idleMs) {
      while (roster.length < 2) addPokemon(streamerName, true);
      beginCountdown();
    } else if (phase === 'countdown' && !deadline && !presentations.busy(time)) {
      deadline = time + countdownMs;
    } else if (phase === 'countdown' && deadline && time >= deadline) {
      beginBattle();
    } else if (phase === 'celebration' && time >= deadline) {
      if(trainers && !finalMode && finalists.length===3) {startFinal();return;}
      if(finalMode)finalists=[];
      round++;
      clearRound();
    }
  }
  function tick(dt) {
    if(previewMode&&!previewAdvancing&&!['battle','countdown'].includes(phase))return snapshot();
    if (!Number.isFinite(dt) || dt < 0) throw new TypeError('dt debe ser positivo y finito.');
    let remaining = dt;
    while (remaining > 0) {
      resolvePhase();
      const untilTransition = phase === 'capture' ? idleMs - (time - captureStartedAt)
        : phase === 'countdown' && !deadline ? presentations.next(time) - time : phase === 'countdown' || phase === 'celebration' ? deadline - time : phase==='battle'&&time<openingUntil?openingUntil-time:Infinity;
      const step = Math.min(phase === 'battle' ? 50 : remaining, remaining, Math.max(.000001, untilTransition));
      const opening = phase==='battle' && time<openingUntil;
      time += step;
      if (phase === 'battle' && !opening) { battle.tick(step); checkWinner(); }
      remaining -= step;
      resolvePhase();
    }
    return snapshot();
  }
  function fillPreviewRoster(){
    roster=Array.from({length:10},(_,i)=>({id:`round-${round}-slot-${i+1}`,slot:i+1,pokemonId:[3,6,9,25,65,94,130,181,212,248][(i+finalists.length)%10],owner:`Viewer ${i+1+finalists.length*10}`,level:20,isStreamer:false}));
    battle=createBattle({catalog,elimination:true});battle.syncRoster(roster);total=500;
  }
  function previewStep(restart=false){
    if(restart){reset();round=1;clearRound();previewMode=true;fillPreviewRoster();return snapshot();}
    if(!previewMode)throw new Error('Primero pulsa Iniciar recorrido de prueba.');
    previewAdvancing=true;
    try{
      if(phase==='capture'){beginBattle();}
      else if(phase==='countdown'){tick(Math.max(0,deadline-time));}
      else if(phase==='battle'){for(let i=0;i<6000&&phase==='battle';i++)tick(50);}
      else if(phase==='celebration'){tick(Math.max(0,deadline-time));if(phase==='capture')fillPreviewRoster();}
    }finally{previewAdvancing=false;}
    return snapshot();
  }
  function setStreamerName(value) {
    streamerName = normalizeDisplayName(value);
    return snapshot();
  }
  return { tick, tap, snapshot, reset, startDemoDuel, setStreamerName,
    previewStep, donut, changeTrainerPokemon, trainerProfile: owner => trainers?.peek(normalizeDisplayName(owner)) ?? null };
}

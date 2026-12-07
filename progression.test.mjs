import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { once } from 'node:events';
import { createTrainerProgression } from './progression.mjs';
import { createRounds } from './rounds.mjs';
import { createDemoServer } from './server.mjs';
import { EVOLUTIONS } from './evolutions.js';

const catalog = JSON.parse(await readFile(new URL('./assets/pokemon/catalog.json', import.meta.url)));
const zero = () => 0;
test('owner photos persist, follow the trainer through changes, and reject unsafe image URLs', () => {
  const trainers = createTrainerProgression({randomIndex:zero});
  const rounds = createRounds({battleIntroMs:0,finalRevealMs:0,catalog,trainers,randomIndex:zero});
  const avatarUrl = 'https://example.com/ana.jpg';
  const initial = rounds.tap({owner:'Ana',count:50,avatarUrl}).state;
  assert.equal(initial.roster[0].avatarUrl,avatarUrl);
  assert.equal(rounds.changeTrainerPokemon('Ana').roster[0].avatarUrl,avatarUrl);
  assert.equal(rounds.changeTrainerPokemon('Ana',true).roster[0].avatarUrl,avatarUrl);
  const saved = trainers.peek('Ana');
  for (const value of ['javascript:alert(1)','http://example.com/a.jpg','https://user:secret@example.com/a.jpg']) {
    assert.throws(()=>rounds.tap({owner:'Ana',count:1,avatarUrl:value}));
    assert.deepEqual(trainers.peek('Ana'),saved);
  }
  assert.equal(rounds.tap({owner:'Ana',count:1,avatarUrl:''}).state.roster[0].avatarUrl,'');
});
test('random replacement is a different evolvable base at level one and can restore saved progress', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'poke-reroll-'));
  t.after(() => rm(root, {recursive:true,force:true}));
  const file = path.join(root, 'trainers.json');
  const trainers = createTrainerProgression({file, randomIndex:zero});
  const original = trainers.tap('Ana',250);
  const other = trainers.tap('Beto',100);
  const next = trainers.reroll('ANA');
  assert.equal(next.level,1); assert.equal(next.xp,0);
  assert.notEqual(next.path[0],original.path[0]);
  assert.ok(EVOLUTIONS.children[next.pokemonId]?.length);
  assert.equal(trainers.tap('Ana',100).level,3);
  const reopened = createTrainerProgression({file,randomIndex:zero});
  assert.deepEqual(reopened.restore('ana'),original);
  assert.deepEqual(reopened.peek('Beto'),other);
});

test('replacement updates the existing slot without adding taps and is blocked during combat', () => {
  const trainers = createTrainerProgression({randomIndex:zero});
  const rounds = createRounds({battleIntroMs:0,finalRevealMs:0,catalog,trainers,randomIndex:zero});
  const before = rounds.tap({owner:'Ana',count:250}).state;
  const next = rounds.changeTrainerPokemon('Ana');
  assert.equal(next.roster.length,1);
  assert.equal(next.roster[0].id,before.roster[0].id);
  assert.equal(next.roster[0].level,1);
  assert.equal(next.taps.total,before.taps.total);
  assert.equal(next.battle.fighters[0].pokemonId,next.roster[0].pokemonId);
  const saved = trainers.peek('Ana');
  rounds.startDemoDuel();
  assert.throws(()=>rounds.changeTrainerPokemon('Ana'));
  assert.deepEqual(trainers.peek('Ana'),saved);
});

test('personal capture, levels, evolution and branch decisions persist through restart', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'poke-training-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const file = path.join(root, 'trainers.json');
  const trainers = createTrainerProgression({ file, randomIndex: zero });
  assert.equal(trainers.tap('Ana', 49).captured, false);
  const captured = trainers.tap('ANA', 1);
  assert.equal(captured.pokemonId, 1);
  assert.equal(captured.level, 1);
  assert.equal(captured.owner, 'Ana');
  assert.equal(trainers.tap('Ana', 50).level, 2);
  const firstEvolution = trainers.tap('Ana', 50);
  assert.equal(firstEvolution.pokemonId, 2);
  assert.equal(firstEvolution.level, 3);
  assert.equal(firstEvolution.tapsToEvolution, 100);
  assert.equal(trainers.peek('Beto').taps, 0);
  const evolved = trainers.tap('Ana', 100);
  assert.equal(evolved.pokemonId, 3);
  assert.equal(evolved.nextEvolutionLevel, null);
  assert.deepEqual(createTrainerProgression({ file }).peek('ana'), evolved);
  assert.equal(trainers.tap('Ana', 10000).level, 100);
  const eevee = createTrainerProgression({ randomIndex: length => length === EVOLUTIONS.roots.length ? EVOLUTIONS.roots.indexOf(133) : 0 });
  const branch = eevee.tap('Eva', 150);
  assert.ok([134,135,136,196,197].includes(branch.pokemonId));
  assert.equal(eevee.tap('Eva', 300).pokemonId, branch.pokemonId);
});

test('training never adds duplicate entrants and locked rounds do not change saved profiles', () => {
  const trainers = createTrainerProgression({ randomIndex: zero });
  const rounds = createRounds({battleIntroMs:0,finalRevealMs:0, catalog, trainers, randomIndex: zero });
  rounds.tap({ owner: 'Ana', count: 49 });
  assert.equal(rounds.snapshot().roster.length, 0);
  rounds.tap({ owner: 'Ana', count: 1 });
  rounds.tap({ owner: 'ana', count: 200 });
  let state = rounds.snapshot();
  assert.equal(state.roster.length, 1);
  assert.equal(state.roster[0].pokemonId, 3);
  assert.equal(state.roster[0].level, 5);
  assert.equal(state.battle.fighters[0].pokemonId, 3);
  for (let i=0;i<9;i++) rounds.tap({owner:`Jugador ${i}`, count:50});
  assert.equal(rounds.snapshot().phase, 'countdown');
  const saved = trainers.peek('Ana');
  assert.equal(rounds.tap({owner:'Ana',count:50}).accepted, false);
  assert.deepEqual(trainers.peek('Ana'), saved);
  rounds.reset();
  assert.equal(rounds.snapshot().roster.length, 0);
  state = rounds.tap({owner:'Ana', count:1}).state;
  assert.equal(state.roster.length, 1);
  assert.equal(state.roster[0].pokemonId, 3);
  assert.equal(state.roster[0].level, 5);
});

test('real server saves progress and returns the same trainer after a server restart', async t => {
  const root = await mkdtemp(path.join(tmpdir(), 'poke-training-server-'));
  t.after(() => rm(root, { recursive:true, force:true }));
  async function start() {
    const server = createDemoServer({ root, catalog, randomIndex: zero });
    server.listen(0, '127.0.0.1'); await once(server, 'listening');
    const base = `http://127.0.0.1:${server.address().port}`;
    return { server, base, close: async () => { server.closeAllConnections(); await new Promise(resolve=>server.close(resolve)); } };
  }
  let running = await start();
  try {
    const response = await fetch(running.base+'/api/event', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'tap',owner:'Luis',count:250,avatarUrl:'https://example.com/luis.jpg'})});
    const { state } = await response.json();
    assert.equal(state.progression,true);
    assert.equal(state.roster.length,1);
    assert.equal(state.roster[0].pokemonId,3);
    assert.equal(state.roster[0].level,5);
    assert.equal(state.battle.fighters[0].maxHp,120);
    assert.equal(state.battle.fighters[0].hp,120);
    assert.equal(state.roster[0].avatarUrl,'https://example.com/luis.jpg');
    const change = await fetch(running.base+'/api/event', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'gift',gift:'rose',owner:'Luis'})});
    const changed = await change.json();
    assert.equal(change.status,200);
    assert.equal(changed.state.roster[0].level,1);
    assert.equal(changed.state.battle.fighters[0].maxHp,100);
    assert.notEqual(changed.state.roster[0].pokemonId,3);
    const restore = await fetch(running.base+'/api/event', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'trainer-restore',owner:'Luis'})});
    assert.equal(restore.status,200);
    assert.equal((await restore.json()).state.roster[0].pokemonId,3);
    const donut = await fetch(running.base+'/api/event', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'gift',gift:'donut',owner:'Luis'})});
    assert.equal(donut.status,200);
    assert.equal((await donut.json()).state.roster[0].mega,'venusaur-mega');
    assert.equal((await fetch(running.base+'/.local/trainers.json')).status,403);
    await running.close(); running = await start();
    const { profile } = await (await fetch(running.base+'/api/trainer?owner=luis')).json();
    assert.equal(profile.level,20); assert.equal(profile.pokemonId,3);
    assert.equal(profile.avatarUrl,'https://example.com/luis.jpg');
    assert.equal((await (await fetch(running.base+'/api/round')).json()).roster.length,0);
  } finally { await running.close(); }
});

test('Donita evolves to level twenty, gives a round-only mega and preserves higher levels', () => {
  const trainers = createTrainerProgression({randomIndex:zero});
  const rounds = createRounds({battleIntroMs:0,finalRevealMs:0,catalog,trainers,randomIndex:zero,idleMs:1000,countdownMs:100});
  assert.throws(()=>rounds.donut('Ana'));
  rounds.tap({owner:'Ana',count:50});
  let state = rounds.donut('Ana');
  assert.equal(state.roster[0].pokemonId,3);
  assert.equal(state.roster[0].level,20);
  assert.equal(state.roster[0].mega,'venusaur-mega');
  assert.equal(state.battle.fighters[0].maxHp,195);
  assert.equal(state.battle.fighters[0].hp,195);
  rounds.donut('Ana');
  assert.equal(rounds.snapshot().battle.fighters[0].hp,195,'repeat gift does not heal');
  rounds.tick(1000);
  assert.equal(rounds.snapshot().phase,'countdown');
  assert.throws(()=>rounds.donut('Ana'));
  rounds.tick(20000);
  assert.notEqual(rounds.snapshot().phase,'capture');
  rounds.reset();
  rounds.tap({owner:'Ana',count:1});
  assert.equal(rounds.snapshot().roster[0].level,20);
  assert.equal(rounds.snapshot().roster[0].mega,undefined);
  rounds.tap({owner:'Ana',count:500});
  state=rounds.donut('Ana');
  assert.equal(state.roster[0].level,30);
});

test('last-second captures and evolutions drain before the full ten-second duel countdown',()=>{
 const trainers=createTrainerProgression({randomIndex:zero});
 const rounds=createRounds({battleIntroMs:0,finalRevealMs:0,catalog,trainers,randomIndex:zero});
 rounds.tick(119000);
 for(let n=0;n<5;n++)rounds.tap({owner:'Viewer '+n,count:50,avatarUrl:'https://example.com/p.jpg'});
 rounds.tick(500);
 assert.equal(rounds.snapshot().presentations.active.length,4);
 assert.equal(rounds.snapshot().presentations.queue.length,1);
 rounds.tap({owner:'Viewer 0',count:100});
 rounds.tick(500);
 const closed=rounds.snapshot();
 assert.equal(closed.phase,'countdown');assert.equal(closed.awaitingPresentations,true);
 assert.equal(rounds.tap({owner:'Late',count:50}).accepted,false);
 assert.throws(()=>rounds.donut('Viewer 0'));assert.throws(()=>rounds.changeTrainerPokemon('Viewer 0'));
 assert.equal(rounds.snapshot().presentations.queue.length,2);
 rounds.tick(10650);
 const drained=rounds.snapshot();assert.equal(drained.presentations.active.length,0);assert.equal(drained.presentations.queue.length,0);
 assert.equal(drained.phase,'countdown');assert.equal(drained.phaseRemainingMs,10000);
 rounds.tick(9999);assert.equal(rounds.snapshot().battle.attacks,0);
 rounds.tick(1);assert.equal(rounds.snapshot().phase,'battle');
});

test('a capture and two evolutions in one tap batch are queued in order',()=>{
 const trainers=createTrainerProgression({randomIndex:zero});
 const rounds=createRounds({battleIntroMs:0,finalRevealMs:0,catalog,trainers,randomIndex:zero});
 const state=rounds.tap({owner:'Ana',count:250}).state;
 assert.deepEqual(state.presentations.queue.map(e=>[e.kind,e.from,e.to]),[['capture',1,1],['evolution',1,2],['evolution',2,3]]);
 rounds.tick(450);assert.equal(rounds.snapshot().presentations.active[0].to,1);
 rounds.tick(5600);assert.equal(rounds.snapshot().presentations.active[0].to,2);
 rounds.tick(5600);assert.equal(rounds.snapshot().presentations.active[0].to,3);
});

test('three qualifying winners enter a team final; audience taps heal boss and never revive heroes',()=>{
 const trainers=createTrainerProgression({randomIndex:zero});
 const rounds=createRounds({battleIntroMs:0,finalRevealMs:0,catalog,trainers,randomIndex:zero,idleMs:20,countdownMs:20,celebrationMs:20});
 for(let n=0;n<3;n++){
  rounds.tap({owner:'Hero '+n,count:1000});
  for(let i=0;i<10000 && rounds.snapshot().phase!=='celebration';i++)rounds.tick(50);
  assert.equal(rounds.snapshot().phase,'celebration');
  assert.equal(rounds.snapshot().finalists.length,n+1);
  rounds.tick(20);
 }
 let state=rounds.snapshot();assert.equal(state.finalMode,true);assert.equal(state.roster.length,4);
 assert.equal(state.roster[3].level,25);
 rounds.tick(20);assert.equal(rounds.snapshot().phase,'battle');
 rounds.tick(5000);state=rounds.snapshot();
 for(const f of state.battle.fighters){if(f.targetId){const other=state.roster.find(e=>e.id===f.targetId);assert.notEqual(other.team,state.roster.find(e=>e.id===f.id).team);}}
 const before=state.battle.fighters[3].hp;
 rounds.tap({owner:'Audience',count:10});
 assert.equal(rounds.snapshot().battle.fighters[3].hp,before);
 assert.throws(()=>rounds.donut('Hero 0'));
 for(let i=0;i<10000 && rounds.snapshot().phase==='battle';i++)rounds.tick(50);
 assert.equal(rounds.snapshot().phase,'celebration');rounds.tick(20);
 assert.equal(rounds.snapshot().finalMode,false);assert.equal(rounds.snapshot().finalists.length,0);
});

test('Corgi raises a captured trainer to level 100 without lowering or duplicating slots',()=>{
 const trainers=createTrainerProgression({randomIndex:zero});
 const rounds=createRounds({battleIntroMs:0,finalRevealMs:0,catalog,trainers,randomIndex:zero});
 rounds.tap({owner:'Corgi viewer',count:50});
 const state=rounds.donut('Corgi viewer',100);
 assert.equal(state.roster.length,1);assert.equal(state.roster[0].level,100);
 assert.equal(state.battle.fighters[0].maxHp,595);
 assert.equal(trainers.peek('Corgi viewer').level,100);
});
test('manual tour fills ten slots and reaches final without modifying saved trainers',()=>{
 const trainers=createTrainerProgression({randomIndex:zero});
 const rounds=createRounds({battleIntroMs:0,finalRevealMs:0,catalog,trainers,randomIndex:zero});
 let state=rounds.previewStep(true);
 assert.equal(state.previewMode,true);assert.equal(state.phase,'capture');assert.equal(state.roster.length,10);
 assert.deepEqual(rounds.tick(10000),state);
 for(let i=0;i<3;i++){
  state=rounds.previewStep();assert.equal(state.phase,'battle');
  state=rounds.previewStep();assert.equal(state.phase,'celebration');assert.equal(state.finalists.length,i+1);
  assert.deepEqual(rounds.tick(30000),state);
  state=rounds.previewStep();
 }
 assert.equal(state.finalMode,true);assert.equal(state.phase,'countdown');
 state=rounds.previewStep();assert.equal(state.phase,'battle');
 state=rounds.previewStep();assert.equal(state.phase,'celebration');
 state=rounds.previewStep();assert.equal(state.phase,'capture');assert.equal(state.finalists.length,0);
 assert.equal(trainers.peek('Viewer 1').captured,false);
 rounds.reset();assert.equal(rounds.snapshot().previewMode,false);
});

test('five-second opening freezes combat and rejects final healing until attacks begin',()=>{
 const rounds=createRounds({catalog,randomIndex:zero});
 let state=rounds.startDemoDuel();assert.equal(state.introRemainingMs,5000);
 rounds.tick(4999);state=rounds.snapshot();assert.equal(state.battle.time,0);assert.equal(state.battle.attacks,0);assert.equal(state.introRemainingMs,1);
 rounds.tick(1);assert.equal(rounds.snapshot().introRemainingMs,0);assert.equal(rounds.snapshot().battle.time,0);
 rounds.tick(5000);assert.ok(rounds.snapshot().battle.attacks>0);
});
test('final includes ten-second lineup, fifteen-second reveal, opening and all surviving winners; bosses rotate',()=>{
 const trainers=createTrainerProgression({randomIndex:zero});
 const rounds=createRounds({catalog,trainers,randomIndex:zero});
 rounds.previewStep(true);
 const reachFinal=()=>{for(let i=0;i<3;i++){rounds.previewStep();rounds.previewStep();rounds.previewStep();}};
 reachFinal();let state=rounds.snapshot();
 assert.equal(state.finalMode,true);assert.equal(state.finalLineupRemainingMs,10000);assert.equal(state.phaseRemainingMs,25000);assert.equal(state.roster[3].pokemonId,150);
 rounds.tick(9999);assert.equal(rounds.snapshot().finalLineupRemainingMs,1);assert.equal(rounds.snapshot().battle.attacks,0);
 rounds.tick(1);assert.equal(rounds.snapshot().finalLineupRemainingMs,0);assert.equal(rounds.snapshot().phaseRemainingMs,15000);
 rounds.tick(15000);assert.equal(rounds.snapshot().introRemainingMs,5000);assert.equal(rounds.snapshot().battle.attacks,0);
 rounds.tick(5000);assert.equal(rounds.snapshot().battle.attacks,0);
 state=rounds.previewStep();assert.equal(state.phase,'celebration');
 assert.deepEqual(state.finalSurvivors.map(e=>e.id),state.battle.fighters.filter(f=>f.hp>0).map(f=>f.id));
 assert.equal(state.finalSurvivors.length,3,'all surviving teammates are included in the final celebration');
 rounds.previewStep();reachFinal();state=rounds.snapshot();assert.equal(state.roster[3].pokemonId,250);
});

test('final preview permits healing tests without altering saved trainer progress',()=>{
 const trainers=createTrainerProgression({randomIndex:zero});
 const rounds=createRounds({catalog,trainers,randomIndex:zero,battleIntroMs:0,finalRevealMs:0});
 rounds.previewStep(true);for(let i=0;i<10;i++)rounds.previewStep();rounds.tick(6000);
 const before=rounds.snapshot();assert.equal(before.roster[3].level,25);assert.equal(before.battle.fighters[3].maxHp,660);
 assert.equal(rounds.tap({owner:'Público',count:99}).accepted,true);assert.equal(rounds.snapshot().support.last.healed,0);
 rounds.tap({owner:'Another viewer',count:1});assert.equal(rounds.snapshot().support.last.healed,13);
 rounds.tap({owner:'Hundreds of viewers',count:10000});assert.equal(rounds.snapshot().support.last.healed,13);
 rounds.tap({owner:'More viewers',count:10000});assert.equal(rounds.snapshot().support.last.healed,0);
 assert.equal(trainers.peek('Público').taps,0);
});

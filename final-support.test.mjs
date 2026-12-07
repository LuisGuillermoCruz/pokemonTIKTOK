import test from 'node:test';
import assert from 'node:assert/strict';
import {createFinalSupport} from './final-support.js';
import {createBattle} from './battle.mjs';
test('audience heals only after 100 taps and thousands of viewers cannot exceed global budget',()=>{
 const support=createFinalSupport();const fighters=[{id:'boss',hp:300,maxHp:660}];const targets=[{id:'boss',team:'boss'}];
 const apply=(count,time,owner='viewer')=>support.apply({owner,count,targets,fighters,time,heal:(id,amount)=>{fighters[0].hp+=amount;return amount;}});
 assert.equal(apply(99,0).healed,0);assert.equal(apply(1,0).healed,13);
 assert.equal(apply(10000,0,'different viewer').healed,13);
 assert.equal(apply(10000,4999).healed,0);
 assert.equal(apply(100,5000).healed,13);
 assert.equal(support.view().audienceProgress,0);
});
test('trainer heals require 50 taps and never revive eliminated partners',()=>{
 const support=createFinalSupport();const fighters=[{id:'hero',hp:0,maxHp:195}];const targets=[{id:'hero',team:'heroes'}];let calls=0;
 const apply=count=>support.apply({owner:'Ana',count,targets,fighters,time:0,heal:(id,amount)=>{calls++;return amount;}});
 apply(10000);assert.equal(calls,0);fighters[0].hp=40;
 assert.equal(apply(49).healed,0);assert.equal(apply(1).healed,9);
 assert.equal(apply(50).healed,9);assert.equal(apply(500).healed,1);assert.equal(apply(500).healed,0);
});
test('boss teleports at damage milestones and stays inside the playable field',()=>{
 const battle=createBattle({elimination:true,teams:true});
 battle.syncRoster([1,2,3].map(slot=>({id:`round-1-slot-${slot}`,slot,pokemonId:6,owner:'Hero '+slot,level:20,team:'heroes',x:30+slot*10,y:75})).concat([{id:'round-1-slot-4',slot:4,pokemonId:150,owner:'Boss',level:25,team:'boss',x:50,y:45}]));
 let observed=0;
 for(let n=0;n<3000;n++){const state=battle.tick(50);for(const f of state.fighters){assert.ok(f.x>=22&&f.x<=78);assert.ok(f.y>=42&&f.y<=82);}observed=Math.max(observed,state.fighters[3].teleports);if(!state.fighters[3].hp)break;}
 assert.ok(observed>=1);assert.ok(observed<=4);
});

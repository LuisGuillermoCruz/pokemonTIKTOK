import test from 'node:test';import assert from 'node:assert/strict';import {readReducedEffects} from './motion.js';import fs from 'node:fs';
test('complete game animation is default on every OS; only an explicit setting reduces it',()=>{
 assert.equal(readReducedEffects({getItem:()=>null}),false);
 assert.equal(readReducedEffects({getItem:()=>'false'}),false);
 assert.equal(readReducedEffects({getItem:()=>'true'}),true);
 assert.equal(readReducedEffects({getItem:()=>{throw Error('blocked');}}),false);
});
test('active game styles never silently hide confetti or openings based on OS settings',()=>{
 for(const file of ['rounds.css','camera.css','attacks.css','extra-attacks.css','evolution.css']){
  const css=fs.readFileSync(new URL(file,import.meta.url),'utf8');assert.equal(css.includes('prefers-reduced-motion'),false,file);
 }
 const css=fs.readFileSync(new URL('rounds.css',import.meta.url),'utf8');assert.match(css,/body\.reduced-effects \.confetti\{display:none\}/);
});

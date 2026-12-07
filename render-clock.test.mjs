import test from 'node:test';import assert from 'node:assert/strict';
import {sampleRenderClock} from './render-clock.js';
const s=(time,phase='battle',round=1)=>({round,phase,battle:{time}});
test('fighters and effects share a clock instead of effects running ahead of position',()=>{
 const start=sampleRenderClock(s(200),s(100),1000,1000);assert.equal(start.time,100);assert.equal(start.alpha,0);
 const mid=sampleRenderClock(s(200),s(100),1000,1050);assert.equal(mid.time,150);assert.equal(mid.alpha,.5);
 const end=sampleRenderClock(s(200),s(100),1000,1100);assert.equal(end.time,200);assert.equal(end.alpha,1);
});
test('late frames freeze at latest authoritative state; reset never interpolates old rounds',()=>{
 assert.equal(sampleRenderClock(s(200),s(100),1000,2000).time,200);
 assert.equal(sampleRenderClock(s(0,'battle',2),s(10000),1000,1010).time,0);
 assert.equal(sampleRenderClock(s(700,'celebration'),s(600),1000,1100).time,700);
});

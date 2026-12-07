import test from 'node:test';import assert from 'node:assert/strict';import {fighterPose} from './fighter-pose.js';
const f={hp:100,facing:1,motionStartedAt:1000,motionUntil:1320,motion:'hit'};
test('hit poses are identical for the same combat time regardless of frame rate',()=>{
 const slow=fighterPose(f,1160);let fast;for(let t=1000;t<=1160;t+=16)fast=fighterPose(f,t);
 assert.deepEqual(slow,fast);assert.ok(slow.opacity>=.6&&slow.opacity<=1);assert.match(slow.transform,/translate/);
});
test('consecutive attacks restart from their server start times even if motion name stays attack',()=>{
 const a={...f,motion:'attack',motionStartedAt:1000,motionUntil:1800};const b={...a,motionStartedAt:2000,motionUntil:2800};
 assert.deepEqual(fighterPose(a,1400),fighterPose(b,2400));assert.notEqual(fighterPose(a,1400).transform,fighterPose(b,2000).transform);
});
test('walking and winning poses follow time, while reduced effects retain a stable neutral pose',()=>{
 assert.notEqual(fighterPose({...f,motion:'walk'},1100).transform,fighterPose({...f,motion:'walk'},1250).transform);
 assert.deepEqual(fighterPose(f,1200,{reduced:true}),{transform:'none',opacity:1});
 assert.match(fighterPose({...f,hp:0},1200).transform,/scale\(0.820\)/);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createPresentationQueue } from './presentation-queue.js';
const event=owner=>({owner,from:1,to:2,kind:'evolution'});
test('nearby captures share a batch; late arrivals wait without replacing it',()=>{
 const queue=createPresentationQueue();queue.add([event('Ana')],0);queue.add([event('Luis')],300);
 assert.equal(queue.view(449).active.length,0);
 const first=queue.view(450);assert.equal(first.active.length,2);
 queue.add([event('Diego')],500);
 assert.deepEqual(queue.view(600).active,first.active);
 assert.equal(queue.view(600).queue[0].owner,'Diego');
 assert.equal(queue.view(6050).active[0].owner,'Diego');
 assert.equal(queue.busy(11650),false);
});
test('five waiting viewers appear four then one, with no duplicate owner in one batch',()=>{
 const queue=createPresentationQueue();queue.add(['A','B','C','D','E'].map(event),0);
 assert.equal(queue.view(450).active.length,4);assert.equal(queue.view(450).queue.length,1);
 assert.equal(queue.view(6050).active.length,1);assert.equal(queue.view(6050).active[0].owner,'E');
 const ordered=createPresentationQueue();ordered.add([event('A'),event('A'),event('B')],0);
 assert.deepEqual(ordered.view(450).active.map(e=>e.owner),['A','B']);
 assert.equal(ordered.view(6050).active[0].owner,'A');
});

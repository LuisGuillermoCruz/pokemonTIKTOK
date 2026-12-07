import test from 'node:test';
import assert from 'node:assert/strict';
import {createArenaAudio} from './arena-audio.js';
test('audio unlocks inside click, switches tracks and ignores cancelled playback',async()=>{
 const elements=[];let audio;
 globalThis.location={search:''};
 globalThis.document={createElement:()=>{const e={children:[],append(x){this.children.push(x);},setAttribute(){},addEventListener(name,fn){this[name]=fn;}};elements.push(e);return e;},querySelector:()=>({append(){}})};
 class FakeAudio{constructor(){audio=this;this.currentTime=0;this.calls=[];this.reject=[];}pause(){}play(){this.calls.push(this.src);return new Promise((_,reject)=>this.reject.push(reject));}}
 globalThis.Audio=FakeAudio;
 const player=createArenaAudio();const button=elements[0];
 player.update({round:1,phase:'capture'});assert.equal(audio.calls.length,0);
 button.click();assert.equal(audio.calls.at(-1),'assets/audio/capture.mp3');
 player.update({round:1,phase:'battle'});assert.equal(audio.calls.at(-1),'assets/audio/qualifiers.mp3');assert.equal(audio.loop,true);
 audio.reject[0]({name:'AbortError'});await Promise.resolve();assert.equal(button.textContent,'Desactivar sonido');
 player.update({round:1,phase:'celebration'});assert.equal(audio.calls.at(-1),'assets/audio/victory.mp3');assert.equal(audio.loop,false);
 player.update({round:2,phase:'countdown',finalMode:true});
 player.update({round:2,phase:'battle',finalMode:true,introRemainingMs:5000});assert.equal(audio.calls.at(-1),'assets/audio/final.mp3');
 const count=audio.calls.length;player.update({round:2,phase:'battle',finalMode:true,introRemainingMs:0});assert.equal(audio.calls.length,count);
 player.update({round:3,phase:'capture'});assert.equal(audio.currentTime,0);
 button.click();assert.equal(button.textContent,'Activar sonido');
 delete globalThis.Audio;delete globalThis.location;delete globalThis.document;
});

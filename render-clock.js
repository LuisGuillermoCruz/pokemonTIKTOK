/** Interpolate positions and effects against the same delayed server clock. */
export function sampleRenderClock(current,previous,receivedAt,now){
 const age=Math.max(0,now-receivedAt);
 const same=previous?.round===current.round && previous.phase==='battle' && current.phase==='battle';
 const gap=same?Math.max(1,current.battle.time-previous.battle.time):100;
 const alpha=same?Math.min(1,age/Math.min(250,gap)):1;
 return {age:Math.min(150,age),alpha,time:same?previous.battle.time+(current.battle.time-previous.battle.time)*alpha:current.battle.time};
}

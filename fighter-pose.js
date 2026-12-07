/** Small deterministic sprite poses driven by the same time as impacts. */
export function fighterPose(fighter,time,{winner=false,reduced=false}={}){
 if(reduced)return {transform:'none',opacity:1};
 const duration=Math.max(1,fighter.motionUntil-(fighter.motionStartedAt||0));
 const progress=Math.max(0,Math.min(1,(time-(fighter.motionStartedAt||0))/duration));
 const facing=fighter.facing||1;
 let x=0,y=0,angle=0,scale=1,opacity=1;
 if(winner)y=-Math.max(0,Math.sin(time/650*Math.PI*2))*10;
 else if(fighter.hp<=0){angle=facing*-18;scale=.82;opacity=.45;}
 else if(fighter.motion==='walk'){y=-Math.abs(Math.sin(time/180))*1.8;angle=Math.sin(time/150)*2;}
 else if(fighter.motion==='attack'){x=-facing*Math.sin(progress*Math.PI)*6;angle=-facing*Math.sin(progress*Math.PI)*4;}
 else if(fighter.motion==='hit'){x=Math.sin(progress*Math.PI*6)*(1-progress)*3;opacity=.6+.4*Math.abs(Math.cos(progress*Math.PI*3));}
 else if(fighter.motion==='respawn')scale=.8+.2*progress;
 return {transform:`translate(${x.toFixed(2)}px,${y.toFixed(2)}px) rotate(${angle.toFixed(2)}deg) scale(${scale.toFixed(3)})`,opacity};
}

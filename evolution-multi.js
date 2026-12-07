import { createPresentationQueue } from './presentation-queue.js';
export function createMultiEvolution({catalog,sprites,reducedMotion=false}) {
 const screen=document.getElementById('game-screen');
 const host=document.createElement('section');host.className='multi-evolution';host.hidden=true;host.setAttribute('aria-label','Capturas y evoluciones');screen.append(host);
 const bar=document.createElement('aside');bar.className='presentation-queue';bar.hidden=true;bar.setAttribute('aria-label','Animaciones en espera');screen.append(bar);
 let received=0,latest=null,key='',barKey='',preview=null;
 function draw(events,start,duration,now) {
  const next=events.map(e=>e.id).join(':');
  if(key===next)return;key=next;host.replaceChildren();host.hidden=!events.length;host.dataset.count=events.length;
  for(const event of events){
   const from=catalog.get(event.from),to=catalog.get(event.to);if(!to)continue;
   const panel=document.createElement('div');panel.className='evolution-panel playing'+(event.kind==='capture'?' capture-reveal':'');panel.style.setProperty('--evolution-duration',duration+'ms');panel.style.setProperty('--presentation-elapsed',-Math.max(0,now-start)+'ms');
   const title=document.createElement('h2');title.textContent=event.kind==='capture'?'¡Pokémon atrapado!':event.mega?'¡Megaevolución!':'¡Está evolucionando!';
   const art=document.createElement('div');art.className='multi-evolution-art';
   if(event.kind==='capture') {const ball=document.createElement('div');ball.className='capture-pokeball';ball.setAttribute('aria-hidden','true');art.append(ball);}
   else if(from){const img=document.createElement('img');img.src=sprites.source(from);img.dataset.pokemonId=from.id;img.alt=from.name;img.className='evolution-before';art.append(img);}
   const img=document.createElement('img');img.src=sprites.source(to,event.mega);img.dataset.pokemonId=to.id;img.dataset.mega=event.mega||'';img.alt=to.name;img.className='evolution-after';art.append(img);
   const owner=document.createElement('strong');owner.className='evolution-viewer';owner.textContent=event.owner;
   const result=document.createElement('p');result.textContent=event.kind==='capture'?'Atrapó a '+to.name:event.mega?'Mega '+to.name:(from?.name||'')+' → '+to.name;
   panel.append(title,art,owner,result);host.append(panel);
  }
 }
 function drawQueue(events){
  const next=events.map(e=>e.id).join(':');if(next===barKey)return;barKey=next;bar.replaceChildren();bar.hidden=!events.length;
  const label=document.createElement('strong');label.textContent='EN COLA · '+events.length;bar.append(label);
  const list=document.createElement('div');list.className='presentation-people';bar.append(list);
  for(const event of events){const person=document.createElement('span');person.className='presentation-person';person.title=event.owner;const photo=document.createElement('span');photo.className='presentation-avatar';photo.textContent=event.owner.slice(0,2).toUpperCase();if(event.avatarUrl){const img=document.createElement('img');img.src=event.avatarUrl;img.alt='';img.referrerPolicy='no-referrer';img.addEventListener('error',()=>img.remove());photo.append(img);}const name=document.createElement('small');name.textContent=event.owner;person.append(photo,name);list.append(person);}
 }
 return {
  preview(count){if(![2,3,4].includes(count)||latest?.presentations?.active.length||latest?.presentations?.queue.length)return;preview=createPresentationQueue();preview.add([{from:1,to:2,owner:'Ana'},{from:4,to:5,owner:'Luis'},{from:7,to:8,owner:'Sofía'},{from:172,to:25,owner:'Diego'}].slice(0,count),performance.now()-450);key='';},
  accept(before,after){received=performance.now();latest=after;if(before?.round!==after.round){preview=null;key='';barKey='';host.hidden=true;bar.hidden=true;}if(after.presentations?.active.length||after.presentations?.queue.length){if(preview){key='';barKey='';}preview=null;}},
  update(state,now){
   const clock=state.time+Math.min(250,Math.max(0,now-received));
   let data=state.presentations||{active:[],queue:[]};let elapsedClock=clock;
   if(preview){data=preview.view(now);elapsedClock=now;if(!preview.busy(now))preview=null;}
   draw(data.active,data.start,data.duration||5600,elapsedClock);drawQueue(data.queue);
   host.classList.toggle('reduced-presentations',reducedMotion);
  }
 };
}

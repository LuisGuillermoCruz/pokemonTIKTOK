/** One audio element unlocked directly by the viewer's click. No file inputs. */
export function createArenaAudio(){
 const button=document.createElement('button');button.type='button';button.id='game-sound';button.textContent='Activar sonido';button.className='game-sound';button.setAttribute('aria-pressed','false');
 const panel=document.createElement('section');panel.className='panel sound-panel';panel.append(button);
 if(new URLSearchParams(location.search).get('overlay')==='1')document.body.append(button);else document.querySelector('.control-column').append(panel);
 const audio=new Audio();audio.preload='auto';audio.volume=.6;
 let enabled=false,state=null,current='',lastCapture=0,round=0,serial=0;
 function stop(){serial++;audio.pause();audio.currentTime=0;current='';}
 function play(name,loop=false){
  if(current===name)return;
  const request=++serial;current=name;audio.src=`assets/audio/${name}.mp3`;audio.loop=loop;
  audio.play().catch(error=>{
   if(request!==serial||error.name==='AbortError')return;
   current='';enabled=false;button.setAttribute('aria-pressed','false');button.textContent=error.name==='NotAllowedError'?'Activar sonido':'Audio no disponible · reintentar';
  });
 }
 function update(next){
  state=next;if(round!==next.round){round=next.round;lastCapture=0;stop();}if(!enabled)return;
  if(next.phase==='battle'){play(next.finalMode?'final':'qualifiers',true);return;}
  if(next.phase==='celebration'){play('victory');return;}
  const id=Math.max(0,...(next.presentations?.active||[]).filter(e=>e.kind==='capture').map(e=>e.id));
  if(id>lastCapture){lastCapture=id;stop();play('capture');}
  else if(['qualifiers','final','victory'].includes(current))stop();
 }
 button.addEventListener('click',()=>{
  enabled=!enabled;button.textContent=enabled?'Desactivar sonido':'Activar sonido';button.setAttribute('aria-pressed',String(enabled));
  if(!enabled){stop();return;}
  // Call play in the click itself to satisfy the browser's autoplay policy.
  if(state){round=state.round;lastCapture=Math.max(0,...(state.presentations?.active||[]).map(e=>e.id));}
  const name=state?.phase==='celebration'?'victory':state?.phase==='battle'?state.finalMode?'final':'qualifiers':'capture';
  current='';play(name,['final','qualifiers'].includes(name));
 });
 return {update};
}

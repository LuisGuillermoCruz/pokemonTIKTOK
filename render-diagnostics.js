import {BUILD} from './build.js';
export function createRenderDiagnostics(){
 const panel=document.createElement('section');panel.className='panel render-diagnostics';
 const title=document.createElement('h2');title.textContent='Estado del renderizado';
 const version=document.createElement('p');version.textContent='Versión '+BUILD;
 const stats=document.createElement('p');stats.textContent='Midiendo fluidez…';
 const server=document.createElement('p');server.textContent='Comprobando servidor…';panel.append(title,version,stats,server);document.querySelector('.control-column').append(panel);
 const params=new URLSearchParams(location.search);
 if(params.get('overlay')==='1'&&params.get('diagnostics')==='1'){document.body.append(panel);panel.classList.add('overlay-diagnostics');}
 const link=document.createElement('a');link.href='?overlay=1&diagnostics=1';link.target='_blank';link.rel='noopener';link.textContent='Comprobar FPS en modo stream';panel.append(link);
 let last=0,start=0,frames=0,slow=0,total=0;
 const failure=document.createElement('p');failure.className='version-mismatch';failure.hidden=true;panel.append(failure);
 fetch('/api/health',{cache:'no-store'}).then(r=>r.json()).then(data=>{server.textContent=data.build===BUILD?'Servidor y página actualizados.':'Servidor anterior: cierra su ventana, vuelve a abrir Iniciar Pokemon y recarga.';server.classList.toggle('version-mismatch',data.build!==BUILD);}).catch(()=>server.textContent='No se pudo comprobar el servidor.');
 return {error(error){failure.hidden=false;failure.textContent='Error de dibujo: '+String(error?.message||error).slice(0,140);},frame(now){
  if(document.hidden){last=0;return;}
  if(last){const dt=now-last;frames++;total+=dt;if(dt>50)slow++;}last=now;
  if(now-start>2000&&frames){stats.textContent=`${Math.round(frames*1000/total)} FPS · ${slow} cuadros de más de 50 ms · escena 360×640`;start=now;frames=slow=total=0;}
 }};
}

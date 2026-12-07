/** Explicit game setting: OS animation preferences must not silently change a stream. */
export function readReducedEffects(storage){
 try{return storage?.getItem('poke-reduced-effects')==='true';}catch{return false;}
}
export function createMotionSetting(){
 const reduced=readReducedEffects(window.localStorage);
 document.body.classList.toggle('reduced-effects',reduced);
 const button=document.createElement('button');button.type='button';button.id='game-motion';button.textContent=reduced?'Activar animaciones completas':'Reducir animaciones';button.title='Controla los efectos del juego en esta vista; cambia al recargar.';
 button.addEventListener('click',()=>{try{localStorage.setItem('poke-reduced-effects',String(!reduced));}catch{}location.reload();});
 document.querySelector('.camera-controls').append(button);
 return reduced;
}

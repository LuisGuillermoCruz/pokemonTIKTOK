/** Layout the game once at 360×640, then scale the complete scene uniformly. */
export function createGameViewport(){
 const screen=document.getElementById('game-screen');
 const viewport=document.createElement('div');viewport.className='game-viewport';screen.before(viewport);viewport.append(screen);
 Object.assign(screen.style,{width:'360px',height:'640px',aspectRatio:'auto',transformOrigin:'0 0'});
 const resize=()=>{const scale=viewport.clientWidth/360;if(scale>0)screen.style.transform=`scale(${scale})`;};
 const observer=new ResizeObserver(resize);observer.observe(viewport);resize();
 return {resize};
}

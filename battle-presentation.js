/** Server-timed opening and finalist presentation; reconnects keep their elapsed time. */
export function createBattlePresentation({catalog,sprites}){
 const screen=document.getElementById('game-screen');
 const opening=document.createElement('section');opening.className='battle-opening';opening.hidden=true;opening.setAttribute('aria-label','Apertura del combate');
 opening.innerHTML='<div class="opening-half opening-top"></div><div class="opening-half opening-bottom"></div><div class="opening-ball"><i></i></div><strong>¡COMIENZA EL COMBATE!</strong>';screen.append(opening);
 const lineup=document.createElement('section');lineup.className='final-lineup';lineup.hidden=true;lineup.innerHTML='<p>EL GRAN COMBATE</p><h2>Estos son los tres finalistas</h2><div class="lineup-cards"></div><strong class="lineup-count"></strong><span>Prepárense. Juntos contra el legendario.</span>';screen.append(lineup);
 let openingKey='',lineupKey='';
 return {update(state){
  const boss=state.roster.find(e=>e.team==='boss');const name=catalog.get(boss?.pokemonId)?.name||'el legendario';
  screen.dataset.finalStage=state.finalMode&&state.phase==='countdown'?(state.finalLineupRemainingMs>0?'lineup':'reveal'):'';
  opening.hidden=!(state.phase==='battle'&&state.introRemainingMs>0);
  if(!opening.hidden&&openingKey!==String(state.round)){openingKey=String(state.round);opening.style.setProperty('--opening-duration',state.introDurationMs+'ms');opening.style.setProperty('--opening-delay',-(state.introDurationMs-state.introRemainingMs)+'ms');}
  lineup.hidden=!(state.finalMode&&state.phase==='countdown'&&state.finalLineupRemainingMs>0);
  if(!lineup.hidden){
   if(lineupKey!==String(state.round)){lineupKey=String(state.round);const cards=lineup.querySelector('.lineup-cards');cards.replaceChildren();
    for(const entry of state.finalists){const card=document.createElement('div');const img=document.createElement('img');img.src=sprites.source(catalog.get(entry.pokemonId),entry.mega);img.alt=catalog.get(entry.pokemonId)?.name||'Pokémon';const title=document.createElement('strong');title.textContent=entry.owner;const level=document.createElement('small');level.textContent='Nivel '+entry.level;card.append(img,title,level);cards.append(card);}
   }
   lineup.querySelector('.lineup-count').textContent='La presentación comienza en '+Math.ceil(state.finalLineupRemainingMs/1000);
  }
  const intro=document.getElementById('final-introduction');intro.hidden=!(state.finalMode&&state.phase==='countdown'&&state.finalLineupRemainingMs<=0);
  intro.querySelector('strong').textContent='LOS FINALISTAS CONTRA '+name.toLocaleUpperCase('es');
  intro.querySelector('p').textContent='ENTRENADORES: 50 taps curan 5% a su Pokémon.\nRESTO DEL CHAT: 100 taps curan 2% a '+name+'.\nCuración limitada cada 5 segundos. Sin revivir. ¡Prepárense!';
 }};
}

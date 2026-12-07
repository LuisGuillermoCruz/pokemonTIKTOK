export function createFinalSupport(){
 const progress=new Map(), budgets=new Map();let last=null;
 return {
  apply({owner,count,targets,fighters,time,heal}){
   const boss=targets[0]?.team==='boss', threshold=boss?100:50, fraction=boss?.02:.05, cap=boss?.04:.1;
   const key=boss?'audience':owner;
   const total=(progress.get(key)||0)+count, blocks=Math.floor(total/threshold);progress.set(key,total%threshold);
   let gained=0;
   for(const target of targets){const f=fighters.find(f=>f.id===target.id);if(!f?.hp)continue;
    const history=(budgets.get(f.id)||[]).filter(e=>e.time>time-5000);
    const used=history.reduce((sum,e)=>sum+e.amount,0);
    const limit=Math.max(1,Math.floor(f.maxHp*cap));
    const amount=Math.min(blocks*Math.max(1,Math.floor(f.maxHp*fraction)),Math.max(0,limit-used));
    const actual=amount?heal(f.id,amount):0;gained+=actual;if(actual)history.push({time,amount:actual});budgets.set(f.id,history);
   }
   last={owner,side:boss?'boss':'heroes',healed:gained,progress:total%threshold,threshold};return last;
  },
  view(){return {audienceProgress:progress.get('audience')||0,bossThreshold:100,heroThreshold:50,last:last?{...last}:null};}
 };
}

'use strict';
// Wolf is played as a points game, in two separate foursomes. This is a
// configurable house scoring convention, not a universal Rules of Golf format.
const WolfGolf=(()=>{
 const T=typeof module!=='undefined'?require('./trip-scoring.js'):TripScoring;
 const enabled=r=>!!r?.games?.includes('wolf');
 const scramble=r=>enabled(r)&&r.wolf_variant==='scramble';
 const ids=(r,g)=>r.teams?.[g-1]||[];
 function rotation(r,g,h){const group=ids(r,g);if(group.length!==4)return [];const offset=(h-1)%4;return group.slice(offset).concat(group.slice(0,offset));}
 function sides(r,g,h,decision){
  const order=rotation(r,g,h);if(!decision||order.length!==4)return null;
  const wolf=order[0],partner=decision.partner;
  if(!['partner','lone','blind'].includes(decision.choice))return null;
  if(decision.choice==='partner'&&(!order.includes(partner)||partner===wolf))return null;
  const a=decision.choice==='partner'?[wolf,partner]:[wolf];
  return {wolf,a,b:order.filter(id=>!a.includes(id))};
 }
 function sideHandicap(r,team){
  const sorted=team.map(id=>T.course(r.roster.find(p=>p.id===id),r)).sort((a,b)=>a-b);
  const weights={1:[1],2:[.35,.15],3:[.30,.20,.10],4:[.25,.20,.15,.10]}[team.length];
  return T.round(T.sum(sorted.map((n,i)=>n*weights[i])));
 }
 function evaluate(r,g,h,decision,scoreRows){
  const side=sides(r,g,h,decision);if(!side)return null;
  const si=r.si[h-1],net=r.wolf_net!==false;
  let a,b;
  if(scramble(r)){
   if(decision.wolf_score==null||decision.pack_score==null)return null;
   a=decision.wolf_score-(net?T.strokes(sideHandicap(r,side.a),si):0);
   b=decision.pack_score-(net?T.strokes(sideHandicap(r,side.b),si):0);
  } else {
   const scores=new Map(scoreRows.filter(s=>s.hole===h&&s.strokes!=null).map(s=>[s.slot,s.strokes]));
   if([...side.a,...side.b].some(id=>!scores.has(id)))return null;
   const score=id=>scores.get(id)-(net?T.strokes(T.play(r.roster.find(p=>p.id===id),r),si):0);
   a=Math.min(...side.a.map(score));b=Math.min(...side.b.map(score));
  }
  const values=r.wolf_points||[1,2,3],value=values[['partner','lone','blind'].indexOf(decision.choice)];
  const winner=a===b?'tie':a<b?'wolf':'pack';
  return {...side,aScore:a,bScore:b,winner,points:winner==='tie'?0:value,winners:winner==='tie'?[]:winner==='wolf'?side.a:side.b};
 }
 function stats(r,decisions,scores){
  return [1,2].map(g=>{
   const group=ids(r,g),players=group.map(id=>({id,name:r.roster.find(p=>p.id===id)?.name||'',points:0,wins:0,wolfTurns:0})),holes=[];
   for(let h=1;h<=18;h++){
    const d=decisions.find(x=>x.group_no===g&&x.hole===h),result=evaluate(r,g,h,d,scores);
    if(result){players.find(p=>p.id===result.wolf).wolfTurns++;for(const id of result.winners){const p=players.find(x=>x.id===id);p.points+=result.points;p.wins++;}}
    holes.push({hole:h,wolf:rotation(r,g,h)[0],decision:d,result});
   }
   return {group:g,players:players.sort((a,b)=>b.points-a.points||b.wins-a.wins||a.id-b.id),holes,complete:holes.filter(h=>h.result).length};
  });
 }
 return {enabled,scramble,rotation,sides,sideHandicap,evaluate,stats};
})();
if(typeof module!=='undefined')module.exports=WolfGolf;

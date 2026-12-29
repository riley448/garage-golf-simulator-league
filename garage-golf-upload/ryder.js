'use strict';
// Custom eight-golfer Ryder Cup inspired competition. The simulator league is untouched.
const TripRyder=(()=>{
 const T=typeof module!=='undefined'?require('./trip-scoring.js'):TripScoring;
 const total=8;
 const sum=a=>a.reduce((n,x)=>n+x,0);
 const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((x,i)=>x===b[i]);
 const perms=a=>a.length<2?[a]:a.flatMap((x,i)=>perms(a.filter((_,j)=>j!==i)).map(p=>[x,...p]));
 function plan(roster,rounds,manualA=null,names=['Team Green','Team Gold']){
  if(roster.length!==8||roster.some(p=>!p.name||!Number.isFinite(p.index)))throw Error('Save all eight names and handicap indexes first.');
  const ids=roster.map(p=>p.id),index=id=>roster.find(p=>p.id===id).index, pine=rounds.find(r=>r.id===2);
  let split=null,best=Infinity;
  const options=manualA?[[manualA,ids.filter(x=>!manualA.includes(x))]]:T.partitions(ids,4);
  for(const [a,b] of options){if(a.length!==4||b.length!==4||new Set([...a,...b]).size!==8||[...a,...b].some(x=>!ids.includes(x)))throw Error('Select four distinct players for Team A.');
   const delta=Math.abs(sum(a.map(index))-sum(b.map(index)))+Math.abs(T.scramble(a,roster,pine)-T.scramble(b,roster,pine))*2;
   if(delta<best){best=delta;split=[a,b];}}
  const [a,b]=split.map(g=>g.slice().sort((x,y)=>index(x)-index(y)||x-y));
  // Optimize matchups separately: balanced strength in each pair, and closest singles.
  let pairs=null,pairCost=Infinity;
  for(const aa of T.partitions(a,2))for(const bb of T.partitions(b,2))for(const bp of [bb,bb.slice().reverse()]){
   const cost=sum(aa.map((g,i)=>Math.abs(sum(g.map(index))-sum(bp[i].map(index)))));
   if(cost<pairCost){pairCost=cost;pairs=[aa[0],bp[0],aa[1],bp[1]];}}
  let singles=null,singleCost=Infinity;
  for(const bp of perms(b)){const cost=sum(a.map((id,i)=>Math.abs(index(id)-index(bp[i]))));if(cost<singleCost){singleCost=cost;singles=a.map((id,i)=>[id,bp[i]]);}}
  return {names,teams:[a,b],dream:pairs,singles,nightmare:[singles.slice(0,2).flat(),singles.slice(2).flat()]};
 }
 const groups=(cfg,id)=>id===1?cfg.dream:id===2?cfg.teams:cfg.nightmare;
 function match(round,rows,a,b,weight,kind){
  const score=(id,h)=>rows.find(s=>s.slot===id&&s.hole===h)?.strokes;
  const scr=kind==='scramble',allow=kind==='fourball'?.9:1;
  let ids=scr?[9,10]:[...a,...b],hands=scr?[T.round(T.scramble(a,round.roster,round)),T.round(T.scramble(b,round.roster,round))]:ids.map(id=>T.play(round.roster.find(p=>p.id===id),round,allow));
  const lowest=Math.min(...hands);hands=hands.map(x=>x-lowest);
  const net=(id,h)=>score(id,h)-T.strokes(hands[ids.indexOf(id)],round.si[h-1]);
  let lead=0,thru=0,closed=false,detail=[],status='Not started';
  for(let h=1;h<=18;h++){
   if(ids.some(id=>score(id,h)==null))break;
   const x=scr?net(9,h):Math.min(...a.map(id=>net(id,h))),y=scr?net(10,h):Math.min(...b.map(id=>net(id,h)));
   lead+=x<y?1:x>y?-1:0;thru=h;detail.push([h,x,y,x===y?'Halved':x<y?'A':'B']);
   if(h===18){closed=true;status=lead===0?'Halved':Math.abs(lead)+' UP';break;}
   if(Math.abs(lead)>18-h){closed=true;status=Math.abs(lead)+' & '+(18-h);break;}
  }
  const winner=lead===0?null:lead>0?0:1;
  if(!closed&&thru)status=winner===null?'All square':Math.abs(lead)+' UP';
  const points=closed?(winner===null?[weight/2,weight/2]:winner===0?[weight,0]:[0,weight]):[0,0];
  return {a,b,kind,weight,thru,closed,lead,winner,status,points,detail};
 }
 function results(cfg,rounds,rows){
  if(!cfg)return null;
  let matches=[],valid=true;
  for(const id of [1,2,3]){
   const r=rounds.find(x=>x.id===id);if(!r||r.roster.length!==8||!same(r.teams.flat(),groups(cfg,id).flat())||r.format!==['pairs','scramble','fours'][id-1]||(id===3&&r.games.includes('wolf')&&r.wolf_variant==='scramble')){valid=false;continue;}
   const s=rows.filter(x=>x.round_id===id);
   const pairs=id===1?[[cfg.dream[0],cfg.dream[1]],[cfg.dream[2],cfg.dream[3]]]:id===2?[[cfg.teams[0],cfg.teams[1]]]:cfg.singles.map(([a,b])=>[[a],[b]]);
   matches.push(...pairs.map(([a,b],i)=>({...match(r,s,a,b,id===2?2:1,['fourball','scramble','singles'][id-1]),round:id,n:i+1})));
  }
  const points=[0,1].map(i=>sum(matches.map(m=>m.points[i]))),remaining=total-sum(points);
  const projected=points.map((p,i)=>p+sum(matches.filter(m=>!m.closed&&m.thru).map(m=>m.lead===0?m.weight/2:m.winner===i?m.weight:0)));
  return {valid,matches,points,remaining,projected,complete:valid&&remaining===0,winning:points[0]>total/2?0:points[1]>total/2?1:null};
 }
 return {plan,groups,results,match,total};
})();
if(typeof module!=='undefined')module.exports=TripRyder;

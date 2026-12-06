(function(root){
"use strict";
const labels={low:"Low Score",blow:"Blow-Up Badge",sand:"Sandbagger",dealer:"Points Dealer"};
function calculate(players,weeks,rounds,settings,score){
 const current=Number(settings.current_week||2), ids=new Set(players.map(p=>p.id)), opened=new Set(weeks.filter(w=>w.is_open&&w.week<=current).map(w=>w.week));
 const valid=rounds.filter(r=>ids.has(r.player_id)&&opened.has(r.week)&&Number.isFinite(r.strokes));
 const out=[], byWeek=new Map();
 for(const w of opened)byWeek.set(w,valid.filter(r=>r.week===w));
 const complete=w=>new Set((byWeek.get(w)||[]).map(r=>r.player_id)).size===players.length;
 function award(kind,w,rows,value,provisional){for(const r of rows)out.push({kind,week:w,player_id:r.player_id,value:value(r),provisional});}
 for(const w of [...opened].sort((a,b)=>a-b)){
  const rs=byWeek.get(w);if(!rs.length)continue;
  const low=Math.min(...rs.map(r=>r.strokes));award("low",w,rs.filter(r=>r.strokes===low),r=>r.strokes,!complete(w));
  if(!opened.has(w-1))continue;
  const prior=new Map(byWeek.get(w-1).map(r=>[r.player_id,r.strokes]));
  const pairs=rs.filter(r=>prior.has(r.player_id)).map(r=>({...r,previous:prior.get(r.player_id),delta:r.strokes-prior.get(r.player_id)}));
  if(!pairs.length)continue;
  const high=Math.max(...pairs.map(r=>r.delta)),drop=Math.min(...pairs.map(r=>r.delta));
  const provisional=!complete(w)||!complete(w-1);
  if(high>0)award("blow",w,pairs.filter(r=>r.delta===high),r=>({from:r.previous,to:r.strokes,delta:r.delta}),provisional);
  if(drop<0)award("sand",w,pairs.filter(r=>r.delta===drop),r=>({from:r.previous,to:r.strokes,delta:r.delta}),provisional);
 }
 if(settings.method==="points"){
  const standings=score.standings(players,weeks,valid,"points",!!settings.handicap,current);
  const max=Math.max(0,...standings.map(r=>r.points));
  if(max>0){const leaders=standings.filter(r=>r.points===max);
   const provisional=[...opened].some(w=>(!settings.handicap||w>=3)&&!complete(w))||standings.some(r=>r.provisional);
   award("dealer",current,leaders.map(r=>({player_id:r.id,points:r.points})),r=>r.points,provisional);
  }
 }
 return out;
}
function asset(a){return a.kind==="low"?(a.week<=12?"badges/low-"+a.week+".webp":null):({blow:"badges/blow-up.webp",sand:"badges/sandbagger.webp",dealer:"badges/points-dealer.webp"})[a.kind];}
const api={labels,calculate,asset};if(typeof module!=="undefined")module.exports=api;else root.GolfAwards=api;
})(globalThis);

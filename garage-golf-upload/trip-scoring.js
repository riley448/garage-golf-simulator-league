'use strict';
// Trip-only calculations; league score and simulator handicap logic are untouched.
const TripScoring=(()=>{
 const sum=a=>a.reduce((s,x)=>s+x,0);
 const round=n=>Math.sign(n)*Math.floor(Math.abs(n)+.5+1e-9);
 const course=(p,r)=>Number(p.index)*r.slope/113+r.rating-sum(r.pars);
 const play=(p,r,allowance=1)=>round(course(p,r)*allowance);
 const strokes=(hcp,si)=>hcp>=0?Math.floor(hcp/18)+(si<=hcp%18?1:0):-(Math.floor(-hcp/18)+(si>18-(-hcp%18)?1:0));
 const scramble=(team,players,r)=>sum(team.map(id=>course(players.find(p=>p.id===id),r)).sort((a,b)=>a-b).map((v,i)=>v*[.25,.20,.15,.10][i]));
 const combos=(a,k)=>k===0?[[]]:a.flatMap((v,i)=>combos(a.slice(i+1),k-1).map(rest=>[v,...rest]));
 function partitions(ids,k){if(!ids.length)return [[]];return combos(ids.slice(1),k-1).flatMap(t=>{const group=[ids[0],...t];return partitions(ids.filter(id=>!group.includes(id)),k).map(rest=>[group,...rest]);});}
 function balance(players,r){
  if(players.length!==8||players.some(p=>!p.name||!Number.isFinite(p.index)))throw Error('Enter all eight names and handicaps first.');
  const k=r.format==='pairs'?2:4, vals=new Map(players.map(p=>[p.id,course(p,r)]));
  let best=null,bestKey=null;
  for(const groups of partitions(players.map(p=>p.id),k)){
   const raw=groups.map(t=>sum(t.map(id=>vals.get(id))));
   const weighted=r.format==='scramble'?groups.map(t=>scramble(t,players,r)):raw;
   const spread=a=>Math.max(...a)-Math.min(...a);
   const ranked=groups.map(t=>sum(t.map(id=>players.slice().sort((a,b)=>a.index-b.index||a.id-b.id).findIndex(p=>p.id===id))));
   const key=[spread(weighted),spread(raw),spread(ranked)];
   if(!bestKey||key.some((v,i)=>Math.abs(v-bestKey[i])>1e-8&&v<bestKey[i]&&key.slice(0,i).every((x,j)=>Math.abs(x-bestKey[j])<1e-8))){best=groups;bestKey=key;}
  }
  return best;
 }
 function stats(r,scores){
  const roster=r.roster||[], teams=r.teams||[], lookup=new Map(scores.map(s=>[s.slot+':'+s.hole,s.strokes]));
  const get=(id,i)=>lookup.get(id+':'+(i+1))??null;
  const make=(id,name,hcp,values,baseCount=1)=>{
   const valid=values.map((v,i)=>v==null?null:i).filter(i=>i!==null);
   return {id,name,hcp,values,holes:valid.length,total:valid.length?sum(valid.map(i=>values[i])):null,toPar:valid.length?sum(valid.map(i=>values[i]-r.pars[i]*baseCount)):null};
  };
  const individuals=r.format==='scramble'?[]:roster.map(p=>{
   const gross=r.pars.map((_,i)=>get(p.id,i)), hcp=play(p,r), net=gross.map((n,i)=>n==null?null:n-strokes(hcp,r.si[i]));
   const row=make(p.id,p.name,hcp,net);
   return {...row,gross, grossTotal:gross.some(v=>v!=null)?sum(gross.filter(v=>v!=null)):null,stableford:sum(net.map((n,i)=>n==null?0:Math.max(0,2+r.pars[i]-n))),skins:0};
  });
  const scr=r.format==='scramble';
  const teamRows=teams.map((team,t)=>{
   const name='Team '+String.fromCharCode(65+t);
   if(scr){
    const hcp=round(scramble(team,roster,r)),gross=r.pars.map((_,i)=>get(9+t,i)),net=gross.map((n,i)=>n==null?null:n-strokes(hcp,r.si[i]));
    return {...make(t,name,hcp,net),gross,grossTotal:gross.some(v=>v!=null)?sum(gross.filter(v=>v!=null)):null,skins:0};
   }
   // For 2-person four-ball use 85%; for 4-person two-best use 85% as a house allowance.
   const count=r.format==='pairs'?1:2;
   const values=r.pars.map((_,i)=>{
    const all=team.map(id=>{const n=get(id,i);return n==null?null:n-strokes(play(roster.find(p=>p.id===id),r,.85),r.si[i]);});
    return all.some(v=>v==null)?null:sum(all.sort((a,b)=>a-b).slice(0,count));
   });
   return make(t,name,null,values,count);
  });
  // Award a skin only after every competing player/team has entered that hole.
  const entrants=scr?teamRows:individuals;let carry=0,pending=0;
  for(let i=0;i<18;i++){
   if(!entrants.length||entrants.some(p=>p.values[i]==null)){pending=18-i;break;}
   carry++;const min=Math.min(...entrants.map(p=>p.values[i])), winners=entrants.filter(p=>p.values[i]===min);
   if(winners.length===1){winners[0].skins+=carry;carry=0;}
  }
  return {individuals,teams:teamRows,carry,pending};
 }
 return {sum,round,course,play,strokes,scramble,balance,partitions,stats};
})();
if(typeof module!=='undefined')module.exports=TripScoring;

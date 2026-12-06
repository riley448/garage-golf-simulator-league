(function(root){
const rank=(items,key,desc=false)=>{const sorted=[...items].sort((a,b)=>(desc?b[key]-a[key]:a[key]-b[key])||a.name.localeCompare(b.name));return sorted.map((x,i)=>({...x,rank:i&&x[key]===sorted[i-1][key]?sorted.findIndex(y=>y[key]===x[key])+1:i+1}));};
const round1=x=>Math.round((x+Number.EPSILON)*10)/10;
function course(w){return {par:Number(w?.par??36),rating:Number(w?.course_rating??w?.par??36),slope:Number(w?.slope_rating??113),estimated:w?.par==null||w?.course_rating==null||w?.slope_rating==null};}
function differential(r,w){const c=course(w);return round1((r.strokes-c.rating)*113/c.slope);}
function handicapFor(rounds,weeks,before=Infinity){const rs=rounds.filter(r=>r.week<before).sort((a,b)=>a.week-b.week);if(!rs.some(r=>r.week===1)||!rs.some(r=>r.week===2))return null;const ds=rs.slice(-20).map(r=>differential(r,weeks.find(w=>w.week===r.week))).sort((a,b)=>a-b);const n=Math.min(ds.length,Math.max(2,Math.ceil(ds.length*.4)));return Math.min(27,round1(ds.slice(0,n).reduce((a,b)=>a+b,0)/n));}
function adjusted(rounds,weeks){return rounds.map(r=>{const own=rounds.filter(x=>x.player_id===r.player_id);const h=r.week<=2?null:handicapFor(own,weeks,r.week);const c=course(weeks.find(w=>w.week===r.week));const allowance=h==null?null:Math.round(h*c.slope/113+c.rating-c.par);const provisional=r.week>2&&Array.from({length:r.week-1},(_,i)=>i+1).some(n=>!own.some(x=>x.week===n));return {...r,handicap:h,allowance,net:allowance==null?null:r.strokes-allowance,provisional,estimated:c.estimated||own.some(x=>x.week<r.week&&course(weeks.find(w=>w.week===x.week)).estimated)};});}
function weekly(players,rounds,week,weeks=[],handicap=false){const rows=(handicap?adjusted(rounds,weeks):rounds).filter(r=>r.week===week).map(r=>({...r,name:players.find(p=>p.id===r.player_id)?.name||''}));if(!handicap||week<=2)return rank(rows,'strokes');return [...rank(rows.filter(r=>r.net!=null),'net'),...rows.filter(r=>r.net==null).map(r=>({...r,rank:null}))];}
function standings(players,weeks,rounds,method='total',handicap=false,current=Math.max(0,...weeks.map(w=>w.week))){const opened=weeks.filter(w=>w.is_open&&w.week<=current&&(!handicap||w.week>=3)).map(w=>w.week);const eligible=(handicap?adjusted(rounds,weeks):rounds).filter(r=>opened.includes(r.week));const pts={};for(const w of opened){for(const r of weekly(players,rounds,w,weeks,handicap).filter(x=>x.rank!=null))pts[r.player_id]=(pts[r.player_id]||0)+players.length-r.rank+1;}
const rows=players.map(p=>{const all=rounds.filter(r=>r.player_id===p.id);const rs=eligible.filter(r=>r.player_id===p.id);const valid=rs.filter(r=>!handicap||r.net!=null);const gross=rs.reduce((s,r)=>s+r.strokes,0);const total=valid.reduce((s,r)=>s+(handicap?r.net:r.strokes),0);return {...p,played:rs.length,allPlayed:all.length,gross:rs.length?gross:null,total:valid.length?total:null,avg:valid.length?total/valid.length:null,points:pts[p.id]||0,complete:opened.length>0&&valid.length===opened.length,handicap:handicap?handicapFor(all,weeks,current+1):null,provisional:handicap&&(valid.some(r=>r.provisional||r.estimated)||all.filter(r=>r.week<=current).some(r=>course(weeks.find(w=>w.week===r.week)).estimated))};});const key=method==='average'?'avg':method==='points'?'points':'total';return [...rank(rows.filter(x=>x.complete),key,method==='points'),...rows.filter(x=>!x.complete).sort((a,b)=>b.played-a.played||a.name.localeCompare(b.name)).map(x=>({...x,rank:null}))];}
function closest(players,entries,week){const rows=entries.filter(r=>r.week===week).map(r=>({...r,name:players.find(p=>p.id===r.player_id)?.name||''}));return [...rank(rows.filter(r=>r.on_green),'distance_inches'),...rows.filter(r=>!r.on_green).map(r=>({...r,rank:null}))];}
function ctpSeason(players,entries,weeks,current=Math.max(0,...weeks.map(w=>w.week))){const open=new Set(weeks.filter(w=>w.is_open&&w.week<=current).map(w=>w.week));return rank(players.map(p=>{const valid=entries.filter(r=>r.player_id===p.id&&r.on_green&&open.has(r.week));let wins=0;for(const w of open)if(closest(players,entries,w).some(r=>r.player_id===p.id&&r.rank===1))wins++;return {...p,wins,qualifying:valid.length,best:valid.length?Math.min(...valid.map(r=>r.distance_inches)):null};}),'wins',true).map(r=>({...r,rank:r.wins?r.rank:null}));}
function awards(players,weeks,rounds,settings={},current=Math.max(0,...weeks.map(w=>w.week))){
 const ids=new Set(players.map(p=>p.id)), open=weeks.filter(w=>w.is_open&&w.week<=current).map(w=>w.week).sort((a,b)=>a-b), openSet=new Set(open);
 const entries=rounds.filter(r=>ids.has(r.player_id)&&openSet.has(r.week)&&Number.isFinite(Number(r.strokes))&&r.strokes!=null).map(r=>({...r,strokes:Number(r.strokes)}));
 const byWeek=new Map(open.map(w=>[w,entries.filter(r=>r.week===w)]));
 const complete=w=>players.length>0&&new Set((byWeek.get(w)||[]).map(r=>r.player_id)).size===players.length;
 const result=[];
 function winners(kind,w,rows,key,small,provisional){if(!rows.length)return;const best=(small?Math.min:Math.max)(...rows.map(r=>r[key]));for(const r of rows.filter(r=>r[key]===best))result.push({kind,week:w,player_id:r.player_id,value:best,provisional});}
 for(const w of open){
  const rows=byWeek.get(w)||[];winners('low',w,rows,'strokes',true,!complete(w));
  if(!openSet.has(w-1))continue;
  const prior=new Map((byWeek.get(w-1)||[]).map(r=>[r.player_id,r.strokes]));
  const changes=rows.filter(r=>prior.has(r.player_id)).map(r=>({...r,change:r.strokes-prior.get(r.player_id)}));
  winners('blow-up',w,changes.filter(r=>r.change>0),'change',false,!complete(w)||!complete(w-1));
  winners('sandbagger',w,changes.filter(r=>r.change<0),'change',true,!complete(w)||!complete(w-1));
 }
 if(settings.method==='points'){
  const h=!!settings.handicap,rows=standings(players,weeks,entries,'points',h,current),competitive=open.filter(w=>!h||w>=3);
  const pending=competitive.some(w=>!complete(w))||(h&&(open.some(w=>!complete(w))||adjusted(entries,weeks).some(r=>r.week>=3&&(r.estimated||r.provisional||r.net==null))));
  winners('points-dealer',current,rows.filter(r=>r.points>0).map(r=>({player_id:r.id,points:r.points})),'points',false,pending);
 }
 return result;
}
const api={rank,course,differential,handicapFor,adjusted,standings,weekly,closest,ctpSeason,awards};if(typeof module!=='undefined')module.exports=api;else root.GolfScore=api;
})(globalThis);

'use strict';
// Standalone games that need additional on-course observations or shared balls.
const QuickFormats=(()=>{
 const G=typeof module!=='undefined'?require('./game-engine.js'):GarageGames,T=typeof module!=='undefined'?require('./trip-scoring.js'):TripScoring;
 const all=[2,3,4,5,6,7,8],four=[4,8],pairs=[2,4,8];
 const add=(key,name,type,desc,rule,sizes)=>G.catalog[key]={name,type,desc,rule,sizes};
 add('team','Scramble','Teams','Play one ball per team from the best available shot.','Four golfers play two pairs; eight play two foursomes. One team score per hole. Net uses 35/15% for pairs or 25/20/15/10% for foursomes; gross is optional.',four);
 add('chapman','Chapman / Pinehurst','Teams','Switch second shots, choose a ball, then alternate.','One team score per pair. Net uses 60% of lower and 40% of higher course handicap (house allowance); gross is optional.',four);
 add('shamble','Shamble','Teams','Select a drive; each golfer finishes their own ball.','Count one best adjusted score per team. Four golfers play two pairs; eight play two foursomes. Use agreed net handicap or gross; not an individual GHIN round.',four);
 add('wolf','Wolf','Pairs','Rotate the Wolf and choose a partner, lone or blind.','Best-ball house scoring: each winning side member receives 1 (partner), 2 (lone) or 3 (blind) points; ties zero. Wolf order rotates every hole. Record the choice before playing.',four);
 add('hammer','Hammer','Pairs','Raise the value of a hole during the match.','Start at 1; accepted challenges double to 2, 4 or 8; a concession awards the current value to the other side. Record accepted value and any concession on the hole. Ties zero.',pairs);
 add('bingo','Bingo Bango Bongo','Side game','First on, closest when all are on, first holed.','Three points per hole. Record each golfer’s number of achievements, 0–3; all players combined must total three per group. Follow normal playing order.',[3,4,8]);
 add('bisque','Bisque','Individual','Choose when to use handicap strokes.','Two singles players. Higher playing handicap receives the difference as a stroke budget. Allocate strokes after finishing and before next tee. Win holes; ties split.',[2]);
 add('poker','Three-putt poker','Side game','Earn cards with great putting.','Physical-deck version: start with one card; 0 putts +2, 1 putt +1, 2–3 no change, 4+ loses one (minimum zero). Record final poker finishing place on hole 18; ties share place. Live card counts and final placed results.',all);
 add('wad','Wad','Side game','Last player making a long putt wins.','Qualifying made putt at least 10 ft or chip-in; holes 16–18 require net par or better. Ties on same hole share possession; longest-distance input in inches, 0 means none.',all);
 add('umbrella','Umbrella','Pairs','Five hole categories, with a sweep bonus.','Low ball, low total, closest approach, both GIR and birdie; one point per category, ties cancel; five wins double to ten. Enter GIR and approach distance (−1 = missed green). Birdie is gross.',four);
 add('ctp','Closest to the pin','Distance','Closest tee shot on the green on designated par 3s.','First par 3 on each nine by default. Enter distance in inches; 0 ace, −1 no qualifying shot. Lowest wins each contest; no qualifying shot means no winner.',all);
 add('putt','Longest putt','Distance','Longest completed putt anywhere in the round.','Enter longest made putt on each hole in inches; 0 means none. Longest wins.',all);
 add('drive','Longest drive','Distance','Longest qualifying drive on the fairway.','First par 4/5 by default. Enter tee-to-ball distance in yards; 0 means no qualifying drive. Longest wins.',all);
 add('sandie','Sandie','Side game','Recover from sand and make par or better.','One point per gross par or better with a bunker incident. Enter bunker incidents on each hole.',all);
 add('arnie','Arnie','Side game','Par or better without ever hitting the fairway.','On par 4/5 record whether the golfer avoided the fairway all hole, not just off the tee. Gross par or better earns one.',all);
 add('greenie','Greenie','Distance','Closest par-three tee shot, then convert for par.','Each par 3, enter tee-shot proximity (−1 missed). Closest must make gross par or better, ties share; if closest fails no point passes down.',all);
 add('chipin','Chip-In','Side game','Hole out from off the green.','Record 1 for a chip-in, 0 otherwise; exclude aces. Highest count wins.',all);
 add('bounce','Bounce Back','Individual','Follow bogey or worse with birdie or better.','Use gross scores; next consecutive hole must be birdie or better. Most wins.',all);
 add('ryder','Ryder Cup-style trip','Teams','Two fixed squads compete across the trip.','Open the Northern Michigan trip to enable its separate eight-point Ryder Cup competition.',[8]);
 G.catalog.king.sizes=[3,4,8];G.catalog.king.rule='Three-person version: first low 2, defending outright 3, defending tie 2, new King 2. Longest made putt settles challenger ties (equal distance leaves crown vacant). Four/eight uses the Garage 4/2/2 version.';
 G.catalog.stjames.sizes=[3,4,8];G.catalog.stjames.rule='Four-person: 3–2–1–0; three-person: 2–1–0. Split tied position points.';
 G.catalog.match.sizes=pairs;G.catalog.nassau.sizes=pairs;
 const keys=Object.keys(G.catalog).filter(k=>k!=='ryder'),extraKeys=['team','chapman','shamble','wolf','hammer','bingo','bisque','poker','wad','umbrella','ctp','putt','drive','sandie','arnie','greenie','chipin','bounce'];
 const primary=r=>r.game_options?.primary||null,shared=r=>['team','chapman'].includes(primary(r)),name=(r,id)=>r.roster.find(p=>p.id===id)?.name||'Player '+id;
 const groupPairs=(r,g)=>g.length===2?[[g[0]],[g[1]]]:G.pairs(r,g);
 const sides=r=>r.game_options?.shared_teams||[],slots=r=>shared(r)?sides(r).map(g=>g[0]):r.roster.map(p=>p.id);
 function teamGroups(r,key){if(key==='team'||key==='shamble')return r.roster.length===8?r.teams:G.pairs(r,r.teams[0]);if(key==='chapman')return r.teams.flatMap(g=>G.pairs(r,g));return [];}
 const teamName=(r,g)=>g.map(id=>name(r,id)).join(' / ');
 const teamHcp=(r,g,key)=>{const h=g.map(id=>{const p=r.roster.find(x=>x.id===id);return Number.isFinite(p.course_handicap)?p.course_handicap:G.hc(r,id);}).sort((a,b)=>a-b);return T.round(h.reduce((n,x,i)=>n+x*(key==='chapman'?[.6,.4]:g.length===2?[.35,.15]:[.25,.20,.15,.10])[i],0));};
 const targetHoles=(r,k)=>k==='ctp'?[r.pars.findIndex((p,i)=>p===3&&i<9)+1,r.pars.findIndex((p,i)=>p===3&&i>=9)+1].filter(Boolean):k==='drive'?[r.pars.findIndex(p=>p>=4)+1].filter(Boolean):[];
 const fields=(r,id,h)=>{const k=primary(r),g=r.teams.find(x=>x.includes(id))||[],first=g[0]===id,wolf=g[(h-1)%4]===id,par=r.pars[h-1],f=(key,label,min,max)=>({key,label,min,max});
  if(k==='wolf'&&wolf)return [f('wolf','Wolf choice (0 lone, -1 blind, partner slot)',-1,8)];
  if(k==='hammer'&&first)return [f('stake','Accepted hole value (1, 2, 4, 8)',1,8),f('concede','Conceded: 0 none, 1 A concedes, 2 B concedes',0,2)];
  if(k==='bingo')return [f('bingo','Bingo / Bango / Bongo points',0,3)];
  if(k==='bisque')return [f('bisque','Handicap strokes declared',0,64)];
  if(k==='poker'&&h===18)return [f('place','Final physical poker hand place (1 = best)',1,r.roster.length)];
  if(k==='wad'||k==='putt'||k==='king'&&r.roster.length===3)return [f('putt_distance','Longest made putt (inches; 0 none)',0,12000),...(k==='wad'?[f('chip','Chip-in? (1 yes, 0 no)',0,1)]:[])];
  if(k==='umbrella')return [f('approach','Closest approach on green (inches; −1 missed)',-1,12000)];
  if((k==='ctp'&&targetHoles(r,k).includes(h))||(k==='greenie'&&par===3))return [f('pin','Tee shot distance (inches; −1 missed)',-1,12000)];
  if(k==='drive'&&targetHoles(r,k).includes(h))return [f('drive','Fairway drive (yards; 0 none)',0,600)];
  if(k==='arnie'&&par>3)return [f('arnie','Never touched fairway (1 yes, 0 no)',0,1)];
  if(k==='chipin')return [f('chip','Chip-in (1 yes, 0 no)',0,1)];
  return [];
 };
 const statRequired=k=>({snake:'putts',camel:'bunkers',frog:'water',gorilla:'lost_balls',sandie:'bunkers',poker:'putts',umbrella:'gir'})[k];
 function complete(r,rows){
  const k=primary(r),lookup=(id,h)=>rows.find(s=>s.slot===id&&s.hole===h),ids=slots(r);
  for(let h=1;h<=18;h++)for(const id of ids){const row=lookup(id,h);if(row?.strokes==null)return false;
   if(statRequired(k)&&row[statRequired(k)]==null||fields(r,id,h).some(f=>row.extra?.[f.key]==null))return false;}
  if(k==='bingo'&&r.teams.some(g=>r.pars.some((_,i)=>g.reduce((n,id)=>n+lookup(id,i+1).extra.bingo,0)!==3)))return false;
  if(k==='bisque'&&r.roster.some(p=>r.pars.reduce((n,_,i)=>n+lookup(p.id,i+1).extra.bisque,0)>G.hc(r,p.id)-Math.min(...r.roster.map(x=>G.hc(r,x.id)))))return false;
  return true;
 }
 function calculate(r,ss,k){
  if(!extraKeys.includes(k)&&!(k==='king'&&r.roster.length===3))return G.calculate(r,ss,k);
  const H=r.pars.length,o=G.opts(r),row=(id,h)=>ss.find(s=>s.slot===id&&s.hole===h),raw=(id,h)=>row(id,h)?.strokes,ex=(id,h,f)=>row(id,h)?.extra?.[f],net=(id,h)=>raw(id,h)-(o.net?T.strokes(G.hc(r,id),r.si[h-1]):0),base=ids=>ids.map(id=>({id,name:name(r,id),points:0,thru:0})),add=(rs,id,p,t=1)=>{const x=rs.find(x=>x.id===id);x.points+=p;x.thru+=t;},mk=(label,rows,detail=[],asc=false,unit='Points')=>({label,rows:rows.sort((a,b)=>a.points==null?1:b.points==null?-1:(asc?a.points-b.points:b.points-a.points)||b.thru-a.thru),detail,asc,unit}),all=r.roster.map(p=>p.id),done=(g,h)=>g.every(id=>raw(id,h)!=null);
  if(['team','chapman','shamble'].includes(k)){
   const gs=k==='shamble'?teamGroups(r,k):sides(r),rs=gs.map((g,i)=>({id:i,name:teamName(r,g),points:0,thru:0}));
   gs.forEach((g,i)=>{for(let h=1;h<=H;h++){if(k==='shamble'?!done(g,h):raw(g[0],h)==null)continue;const v=k==='shamble'?Math.min(...g.map(id=>net(id,h))):raw(g[0],h)-(o.net?T.strokes(teamHcp(r,g,k),r.si[h-1]):0);add(rs,i,v-r.pars[h-1]);}});
   return [mk('Team standings',rs,[],true,o.net?'Net vs par':'Gross vs par')];
  }
  if(['ctp','putt','drive'].includes(k)){
   const holes=k==='putt'?Array.from({length:H},(_,i)=>i+1):targetHoles(r,k),fs=k==='ctp'?'pin':k==='putt'?'putt_distance':'drive';
   return (k==='ctp'?holes.map(h=>[h]):[holes]).map(hs=>mk(k==='ctp'?'Hole '+hs[0]:k==='drive'?'Hole '+hs[0]:'Round longest putt',all.map(id=>{const values=hs.map(h=>ex(id,h,fs)).filter(v=>v!=null),ok=values.filter(v=>k==='ctp'?v>=0:v>0);return {id,name:name(r,id),thru:values.length,points:ok.length?(k==='ctp'?Math.min(...ok):Math.max(...ok)):null};}),[],k==='ctp',k==='drive'?'Yards':'Inches'));
  }
  if(['sandie','arnie','chipin','bounce','greenie','poker','wad','bisque','bingo','wolf','hammer','umbrella','king'].includes(k)){
   const gs=['sandie','arnie','chipin','bounce','greenie','poker','bisque'].includes(k)?[all]:r.teams;
   return gs.map((g,gi)=>{
    const rs=base(g),detail=[];let holder=[],king=null,spent=new Map(g.map(id=>[id,0]));
    if(k==='poker')rs.forEach(x=>x.points=1);
    for(let h=1;h<=H;h++){
     if(!done(g,h)) {if(['wolf','wad','bisque','poker','king'].includes(k))break;continue;}
     const par=r.pars[h-1],ns=g.map(id=>net(id,h)),low=Math.min(...ns),w=g.filter((_,i)=>ns[i]===low);
     const ready=g.every(id=>fields(r,id,h).every(f=>ex(id,h,f.key)!=null)&&(statRequired(k)?row(id,h)[statRequired(k)]!=null:true));if(!ready){if(['wolf','wad','bisque','poker','king'].includes(k))break;continue;}
     if(k==='wolf'){const wolf=g[(h-1)%4],v=ex(wolf,h,'wolf');if(v>0&&(!g.includes(v)||v===wolf))continue;const a=v>0?[wolf,v]:[wolf],b=g.filter(id=>!a.includes(id)),av=Math.min(...a.map(id=>net(id,h))),bv=Math.min(...b.map(id=>net(id,h))),p=v===-1?3:v===0?2:1,winners=av<bv?a:av>bv?b:[];g.forEach(id=>add(rs,id,winners.includes(id)?p:0));detail.push({hole:h,text:name(r,wolf)+' · '+(v>0?'partner '+name(r,v):v===0?'Lone':'Blind')+' · '+(winners.length?winners.map(id=>name(r,id)).join(' / ')+' +'+p:'Tie')});}
     else if(k==='bingo'){const p=g.map(id=>ex(id,h,'bingo'));if(T.sum(p)!==3)continue;g.forEach((id,i)=>add(rs,id,p[i]));}
     else if(k==='bisque'){const used=g.map(id=>ex(id,h,'bisque'));if(g.some((id,i)=>spent.get(id)+used[i]>G.hc(r,id)-Math.min(...g.map(x=>G.hc(r,x)))))break;g.forEach((id,i)=>spent.set(id,spent.get(id)+used[i]));const v=g.map((id,i)=>raw(id,h)-used[i]),m=Math.min(...v),n=v.filter(x=>x===m).length;g.forEach((id,i)=>add(rs,id,v[i]===m?1/n:0));}
     else if(k==='king'){const tie=ids=>{const best=Math.max(...ids.map(id=>ex(id,h,'putt_distance'))),wins=ids.filter(id=>ex(id,h,'putt_distance')===best);return wins.length===1?wins[0]:null;};g.forEach(id=>add(rs,id,0));if(king!=null&&w.includes(king))add(rs,king,w.length===1?3:2,0);else {king=w.length===1?w[0]:tie(w);if(king!=null)add(rs,king,w.length===1?2:1,0);}detail.push({hole:h,text:king==null?'Crown vacant':name(r,king)+' is King'});}
     else if(k==='hammer'||k==='umbrella'){
      const [a,b]=groupPairs(r,g),av=a.map(id=>net(id,h)),bv=b.map(id=>net(id,h));let ap=0,bp=0;
      if(k==='hammer'){const stake=ex(g[0],h,'stake'),con=ex(g[0],h,'concede');if(![1,2,4,8].includes(stake))continue;const aa=Math.min(...av),bb=Math.min(...bv);ap=con===2||con===0&&aa<bb?stake:0;bp=con===1||con===0&&bb<aa?stake:0;}
      else {const win=(x,y,asc=true)=>{if(x!==y)(asc?x<y:x>y)?ap++:bp++;};win(Math.min(...av),Math.min(...bv));win(T.sum(av),T.sum(bv));const proximity=t=>Math.min(...t.map(id=>ex(id,h,'approach')).filter(x=>x>=0),Infinity);win(proximity(a),proximity(b));win(Number(a.every(id=>row(id,h).gir)),Number(b.every(id=>row(id,h).gir)),false);win(Number(a.some(id=>raw(id,h)<par)),Number(b.some(id=>raw(id,h)<par)),false);if(ap===5)ap=10;if(bp===5)bp=10;}
      a.forEach(id=>add(rs,id,ap));b.forEach(id=>add(rs,id,bp));detail.push({hole:h,text:teamName(r,a)+' '+ap+' – '+bp+' '+teamName(r,b)});
     }else if(k==='wad'){const triggered=g.filter(id=>(ex(id,h,'putt_distance')>=120||ex(id,h,'chip')===1)&&(h<16||raw(id,h)-T.strokes(G.hc(r,id),r.si[h-1])<=par));if(triggered.length)holder=triggered;g.forEach(id=>add(rs,id,0));}
     else if(k==='poker'){g.forEach(id=>{const x=rs.find(x=>x.id===id),p=row(id,h).putts;x.points=Math.max(0,x.points+(p===0?2:p===1?1:p>=4?-1:0));x.thru++;});}
     else if(k==='greenie'){if(par!==3){g.forEach(id=>add(rs,id,0));continue;}const vals=g.map(id=>ex(id,h,'pin')),m=Math.min(...vals.filter(x=>x>=0),Infinity);const ws=g.filter((id,i)=>vals[i]===m&&raw(id,h)<=par);g.forEach(id=>add(rs,id,ws.includes(id)?1/ws.length:0));}
     else g.forEach(id=>add(rs,id,Number(k==='sandie'?row(id,h).bunkers>0&&raw(id,h)<=par:k==='arnie'?par>3&&ex(id,h,'arnie')===1&&raw(id,h)<=par:k==='chipin'?ex(id,h,'chip')===1&&raw(id,h)>1:h>1&&raw(id,h-1)>r.pars[h-2]&&raw(id,h)<par)));
    }
    if(k==='wad')rs.forEach(x=>x.points=Number(holder.includes(x.id)));
    if(k==='poker'&&rs.every(x=>x.thru===18))return mk('Final physical hand placement',rs.map(x=>({...x,points:ex(x.id,18,'place')})),detail,true,'Place');
    return mk('Group '+(gi+1)+(k==='bisque'?' · '+g.map(id=>name(r,id)+' used '+spent.get(id)).join(' / '):''),rs,detail,false,k==='poker'?'Cards':k==='wad'?'Holder':'Points');
   });
  }
  return [];
 }
 return {keys,primary,shared,slots,sides,teamGroups,teamHcp,teamName,fields,statRequired,complete,calculate,targetHoles};
})();
if(typeof module!=='undefined')module.exports=QuickFormats;

'use strict';
// Independently implemented Garage Golf scoring. No simulator league logic.
const GarageGames=(()=>{
 const T=typeof module!=='undefined'?require('./trip-scoring.js'):TripScoring;
 const catalog={
 net:{name:'Net stroke play',type:'Individual',desc:'Lowest adjusted total wins. Track gross and net independently.',rule:'100% round playing handicap; ties shared.',sizes:[2,3,4,5,6,7,8]},
 stableford:{name:'Stableford',type:'Individual',desc:'Earn points rather than adding strokes. A big number only costs the hole.',rule:'Net double bogey or worse 0; bogey 1, par 2, birdie 3, eagle 4, and so on.',sizes:[2,3,4,5,6,7,8]},
 skins:{name:'Skins',type:'Individual',desc:'Win outright to claim the skin; tied holes carry forward.',rule:'Lowest net score wins each skin. Unclaimed final carry is not awarded.',sizes:[2,3,4,5,6,7,8]},
 quota:{name:'Chicago / Quota',type:'Individual',desc:'Beat your own handicap-based points target.',rule:'36 minus course handicap; gross bogey 1, par 2, birdie 4, eagle 6, albatross 8. Live target prorated by holes played.',sizes:[2,3,4,5,6,7,8]},
 stjames:{name:'St. James Roll',type:'Individual',desc:'Rank the four scores on every hole; everyone is still in it.',rule:'3–2–1–0 points; ties share the corresponding places equally.',sizes:[4,8]},
 king:{name:"King’s Honors • Garage version",type:'Individual',desc:'Capture the crown and defend it against the group.',rule:'House adaptation: first outright low wins 2; defending outright wins 4, tying low wins 2; new King wins 2. Ties with no reigning King leave crown vacant; tied challengers release the crown. Applies to two foursomes.',sizes:[4,8]},
 rabbit:{name:'Rabbit',type:'Individual',desc:'Capture the rabbit and keep it to win the nine.',rule:'Outright winner captures a free rabbit. A different outright winner releases it. Ties keep holder. Reset at 10; a vacant checkpoint earns no point (house rule).',sizes:[2,3,4,8]},
 vegas:{name:'Vegas',type:'Pairs',desc:'Read both teammates’ scores as a number, then compare.',rule:'Low first: 4 and 5 = 45. Opponent 56 loses 11. Scores below 0 or above 9 are bounded to 0–9 in this house version. Optional winning birdie flip; cap the margin if selected.',sizes:[4,8]},
 daytona:{name:'Daytona',type:'Pairs',desc:'Vegas with an extra consequence when neither player saves par.',rule:'Low first only if at least one player makes par or better; otherwise high first. Digits bounded to 0–9; same agreed cap.',sizes:[4,8]},
 highlow:{name:'High-Low',type:'Pairs',desc:'Both partners count: one point for low ball, one for high ball.',rule:'Compare low and high net scores independently; ties split each point.',sizes:[4,8]},
 sixes:{name:'Sixes / Hollywood',type:'Pairs',desc:'Three six-hole matches. Each golfer partners with every other golfer.',rule:'Switch pairings after holes 6 and 12. One point for a hole win, half for a tie. Each player takes their side’s points.',sizes:[4,8]},
 nassau:{name:'Nassau',type:'Pairs',desc:'Three matches in one: front nine, back nine and full round.',rule:'Best-ball match play, win 1 each segment; halves are 0.5. No presses in this version.',sizes:[4,8]},
 match:{name:'Best-ball match play',type:'Pairs',desc:'See the match in holes up/down rather than strokes.',rule:'Lowest net ball wins the hole. Tied holes halve; show clinched score and current status.',sizes:[4,8]},
 moneyball:{name:'Money Ball',type:'Teams',desc:'A rotating designated golfer must count, plus best remaining score.',rule:'Add designated score to the lowest other score. Rotate through the foursome; lowest total to par wins.',sizes:[4,8]},
 best123:{name:'1-2-3 Best Ball',type:'Teams',desc:'Count one, then two, then three best scores and repeat.',rule:'Lowest total against corresponding combined par wins; all four finish.',sizes:[4,8]},
 team:{name:'Team net / scramble',type:'Teams',desc:'Team scoring with balanced handicaps.',rule:'Existing pairing, two-best or scramble format controls the score. A scramble uses one team score per hole.',sizes:[4,8]},
 wolf:{name:'Wolf',type:'Pairs',desc:'Choose a partner or take on the other three. Rotating tee order.',rule:'Recorded partner, lone or blind choice; existing Garage Golf configurable points and best-ball/scramble options.',sizes:[4,8]},
 snake:{name:'Snake',type:'Side game',desc:'Last golfer to three-putt holds the snake.',rule:'Optional tracked putts. When multiple players trigger on the same hole, share possession until another qualifying hole.',sizes:[2,3,4,5,6,7,8]},
 camel:{name:'Camel',type:'Side game',desc:'Last player to find sand.',rule:'Record bunker incidents; latest completed group hole with incident(s) determines holder(s).',sizes:[2,3,4,5,6,7,8]},
 frog:{name:'Frog',type:'Side game',desc:'Last player to hit into water.',rule:'Record water incidents; same shared-holder tie convention.',sizes:[2,3,4,5,6,7,8]},
 gorilla:{name:'Gorilla',type:'Side game',desc:'Last player to lose a ball or go OB.',rule:'Record lost/OB incidents; water tracked separately.',sizes:[2,3,4,5,6,7,8]},
 ctp:{name:'Closest to the pin',type:'Distance',desc:'One designated par 3 on each nine.',rule:'Measure tee shot on green; shortest distance wins. Existing trip contest scorecard.',sizes:[2,3,4,5,6,7,8]},
 putt:{name:'Longest putt',type:'Distance',desc:'Longest made putt of the round.',rule:'Measure from original location to cup; existing trip contest scorecard.',sizes:[2,3,4,5,6,7,8]},
 shamble:{name:'Shamble',type:'Rules only',desc:'Choose the best drive; everyone finishes their own ball.',rule:'Agree one or two best scores and handicap allowance. Not automated in this release.'},
 chapman:{name:'Chapman',type:'Rules only',desc:'Both drive, switch second shots, choose one ball, alternate shots.',rule:'Not automated in this release.'},
 hammer:{name:'Hammer',type:'Rules only',desc:'Challenge the other side to double the hole’s value.',rule:'Agree the challenge timing, cap and tie rules. Not automated in this release.'},
 bingo:{name:'Bingo Bango Bongo',type:'Rules only',desc:'First on green, closest when all on, first holed.',rule:'Three separate points per hole. Needs manual event order; not yet automated.'},
 bisque:{name:'Bisque',type:'Rules only',desc:'Choose when to spend handicap strokes.',rule:'Declare a stroke before the agreed deadline. Not automated.'},
 poker:{name:'Three-putt poker',type:'Rules only',desc:'Earn cards from good putting and build the best hand.',rule:'Decide card and penalty rules. Not automated.'},
 wad:{name:'Wad',type:'Rules only',desc:'Last qualifying made long putt wins.',rule:'Agree minimum distance and late-hole eligibility. Not automated.'},
 umbrella:{name:'Umbrella',type:'Rules only',desc:'Earn points for different shot and score achievements; sweep bonus.',rule:'Agree categories and point values. Not automated.'},
 ryder:{name:'Ryder Cup-style trip',type:'Rules only',desc:'Team championship across multiple round formats.',rule:'Assign fixed equal round/match values in advance. Trip overview shows a separate provisional individual cup, not automatically a Ryder Cup.'}
 };
 const additions=['quota','stjames','king','rabbit','vegas','daytona','highlow','sixes','nassau','match','moneyball','best123','snake','camel','frog','gorilla'];
 const sideKeys=['snake','camel','frog','gorilla'], pairKeys=['vegas','daytona','highlow','sixes','nassau','match'];
 const quickKeys=['net','stableford','skins',...additions];
 const name=(r,id)=>r.roster.find(p=>p.id===id)?.name||'Player '+id;
 const hc=(r,id)=>{const p=r.roster.find(p=>p.id===id);return Number.isFinite(p?.playing_handicap)?p.playing_handicap:T.play(p,r);};
 const opts=r=>({net:true,vegas_flip:false,vegas_cap:30,...(r.game_options||{})});
 const groups=r=>{
  if(r.format==='scramble')return r.teams||[];
  if(r.format==='pairs')return (r.teams||[]).reduce((a,t,i)=>{if(i%2===0)a.push([...t]);else a.at(-1).push(...t);return a;},[]);
  return r.teams?.length?r.teams:[r.roster.map(p=>p.id)];
 };
 const pairs=(r,g)=>{
  if(g.length===2)return [[g[0]],[g[1]]];
  if(r.format==='pairs'){const a=r.teams.filter(t=>t.every(id=>g.includes(id)));if(a.length===2)return a;}
  const x=[...g].sort((a,b)=>hc(r,a)-hc(r,b)||a-b);return [[x[0],x[3]],[x[1],x[2]]];
 };
 function quickTeams(players){
  const ids=players.map(p=>p.id);
  if(ids.length!==8)return [ids];
  const hp=id=>players.find(p=>p.id===id).playing_handicap;
  let best=null,spread=Infinity;
  for(const p of T.partitions(ids,4)){const delta=Math.abs(T.sum(p[0].map(hp))-T.sum(p[1].map(hp)));if(delta<spread){best=p;spread=delta;}}
  return best;
 }
 function compatible(r,key){
  const g=catalog[key];if(!g||!g.sizes?.includes(r.roster?.length||8))return false;
  if(r.format==='scramble')return ['team','skins','ctp','putt'].includes(key);
  if(r.games?.includes('wolf')&&r.wolf_variant==='scramble')return ['wolf','ctp','putt'].includes(key);
  if([...pairKeys,'king','stjames','moneyball','best123'].includes(key)&&r.teams?.length&&groups(r).some(t=>t.length!==4&&!(t.length===2&&['match','nassau'].includes(key))&&!(t.length===3&&['king','stjames'].includes(key))))return false;
  return true;
 }
 function vegasNumber(a,b,reverse=false){const [lo,hi]=[a,b].sort((x,y)=>x-y);return reverse?hi*10+lo:lo*10+hi;}
 function calculate(r,scoreRows,key){
  if(!catalog[key]||!compatible(r,key))return [];
  const H=r.pars.length,o=opts(r),lookup=new Map(scoreRows.map(s=>[s.slot+':'+s.hole,s])),gscore=(id,h)=>lookup.get(id+':'+h)?.strokes;
  const val=(id,h)=>{const x=gscore(id,h);return x==null?null:x-(o.net?T.strokes(hc(r,id),r.si[h-1]):0);};
  const complete=(ids,h)=>ids.every(id=>gscore(id,h)!=null);
  const make=ids=>ids.map(id=>({id,name:name(r,id),points:0,thru:0}));
  const add=(rows,id,pts,thru=1)=>{const x=rows.find(p=>p.id===id);x.points+=pts;x.thru+=thru;};
  const sorted=(rows,asc=false)=>rows.slice().sort((a,b)=>(asc?a.points-b.points:b.points-a.points)||b.thru-a.thru||a.id-b.id);
  const mk=(label,rows,detail=[],asc=false,unit='Points')=>({label,rows:sorted(rows,asc),detail,unit,asc});
  const all=r.roster.map(p=>p.id);
  if(['net','stableford','skins','quota'].includes(key)){
   const rows=make(all);let carry=0;
   for(let h=1;h<=H;h++){
    if(key==='skins'){
     if(!complete(all,h))break;
     const vs=all.map(id=>gscore(id,h)-T.strokes(hc(r,id),r.si[h-1])),lo=Math.min(...vs),w=all.filter((_,i)=>vs[i]===lo);carry++;all.forEach(id=>add(rows,id,w.length===1&&w[0]===id?carry:0));if(w.length===1)carry=0;
    }else for(const id of all){const raw=gscore(id,h);if(raw==null)continue;const n=key==='net'||key==='stableford'?raw-T.strokes(hc(r,id),r.si[h-1]):raw,p=r.pars[h-1];
     const v=key==='net'?n-p:key==='stableford'?Math.max(0,2+p-n):({1:1,0:2,'-1':4,'-2':6,'-3':8}[n-p]|| (n-p<-3?8:0));add(rows,id,v);
    }
   }
   if(key==='quota')for(const row of rows){row.grossPoints=row.points;row.target=(36-hc(r,row.id))*row.thru/H;row.points=Math.round((row.grossPoints-row.target)*100)/100;}
   return [mk(key==='skins'?'All golfers · '+carry+' carried':'All golfers',rows,[],key==='net',key==='net'?'Net vs par':key==='quota'?'Vs target':'Points')];
  }
  if(key==='moneyball'||key==='best123'){
   const detail=[],rows=groups(r).map((g,i)=>({id:i,name:'Foursome '+(i+1),points:0,thru:0}));
   groups(r).forEach((g,i)=>{for(let h=1;h<=H;h++){if(!complete(g,h))continue;const scores=g.map(id=>val(id,h));const count=key==='moneyball'?2:(h-1)%3+1;const n=key==='moneyball'?scores[(h-1)%4]+Math.min(...scores.filter((_,j)=>j!==(h-1)%4)):T.sum(scores.sort((a,b)=>a-b).slice(0,count));add(rows,i,n-r.pars[h-1]*count);detail.push({group:i+1,hole:h,text:(key==='moneyball'?'Money ball: '+name(r,g[(h-1)%4])+' · ':'')+n+' strokes'});}});
   return [mk('Across foursomes',rows,detail,true,'Vs combined par')];
  }
  return groups(r).map((g,gi)=>{
   const rows=make(g),detail=[];let crown=null,rabbit=null,lead=0,segments=[0,0,0],segmentComplete=[0,0,0],matchThru=0,closed=null;
   let carryState=true;
   for(let h=1;h<=H;h++){
    if(!complete(g,h)){carryState=false;continue;}
    const vs=g.map(id=>val(id,h));const min=Math.min(...vs),w=g.filter((_,i)=>vs[i]===min);
    if(key==='stjames'){for(const id of g){const v=val(id,h),higher=vs.filter(x=>x<v).length,tied=vs.filter(x=>x===v).length;add(rows,id,T.sum(Array.from({length:tied},(_,i)=>g.length-1-higher-i))/tied);}continue;}
    if(key==='king'||key==='rabbit'){
     // Stateful games are only final through the first incomplete hole.
     if(!carryState)continue;g.forEach(id=>add(rows,id,0));
     if(key==='king'){if(crown!=null&&w.includes(crown))add(rows,crown,w.length===1?4:2,0);else if(w.length===1){crown=w[0];add(rows,crown,2,0);}else crown=null;detail.push({hole:h,text:crown==null?'Crown vacant':name(r,crown)+' holds the crown'});}
     else {if(w.length===1){if(rabbit==null)rabbit=w[0];else if(rabbit!==w[0])rabbit=null;}detail.push({hole:h,text:rabbit==null?'Rabbit free':name(r,rabbit)+' holds rabbit'});if(h===9||h===H){if(rabbit!=null)add(rows,rabbit,1,0);rabbit=null;}}
     continue;
    }
    if(sideKeys.includes(key)){
     const field={snake:'putts',camel:'bunkers',frog:'water',gorilla:'lost_balls'}[key];
     if(!carryState||g.some(id=>lookup.get(id+':'+h)?.[field]==null)){carryState=false;continue;}
     g.forEach(id=>add(rows,id,0));const triggers=g.filter(id=>Number(lookup.get(id+':'+h)[field])>=(key==='snake'?3:1));
     if(triggers.length)crown=triggers;
     detail.push({hole:h,text:crown?crown.map(id=>name(r,id)).join(' & ')+' hold'+(crown.length===1?'s':''):'No holder'});continue;
    }
    if(!pairKeys.includes(key))continue;
    let [a,b]=pairs(r,g);
    if(key==='sixes'){const [x,y,z,k]=g;[a,b]=h<=6?[[x,y],[z,k]]:h<=12?[[x,z],[y,k]]:[[x,k],[y,z]];}
    const av=a.map(id=>val(id,h)),bv=b.map(id=>val(id,h)),al=Math.min(...av),bl=Math.min(...bv),ah=Math.max(...av),bh=Math.max(...bv),par=r.pars[h-1];
    let ap=0,bp=0,info='';
    if(key==='vegas'||key==='daytona'){
     if([...av,...bv].some(n=>n<0||n>9)){// Explicit house convention: extreme net scores use bounded digits, keeping points predictable.
      info='Digit bounds 0–9 · ';
     }
     const bounded=v=>Math.max(0,Math.min(9,v));
     const ax=av.map(bounded),bx=bv.map(bounded);
     let an=vegasNumber(...ax,key==='daytona'&&al>par),bn=vegasNumber(...bx,key==='daytona'&&bl>par);
     if(key==='vegas'&&o.vegas_flip){if(an<bn&&al<par&&bl>=par)bn=vegasNumber(...bx,true);if(bn<an&&bl<par&&al>=par)an=vegasNumber(...ax,true);}
     const diff=an-bn,cap=o.vegas_cap>0?o.vegas_cap:Infinity;ap=Math.max(0,Math.min(cap,-diff));bp=Math.max(0,Math.min(cap,diff));info+=an+' vs '+bn+' · '+(ap||bp)+' points';
    }else if(key==='highlow'){ap=(al<bl?1:al===bl?.5:0)+(ah<bh?1:ah===bh?.5:0);bp=2-ap;info=ap+'–'+bp;}
    else {ap=al<bl?1:al===bl?.5:0;bp=1-ap;info=al+' vs '+bl+(key==='sixes'?' · Match '+Math.ceil(h/6):'');}
    if(key==='nassau'){
     const seg=h<=9?0:1;segments[seg]+=ap-bp;segments[2]+=ap-bp;segmentComplete[seg]++;segmentComplete[2]++;a.forEach(id=>add(rows,id,0));b.forEach(id=>add(rows,id,0));
    }else if(key==='match'){
     if(!carryState)continue;
     a.forEach(id=>add(rows,id,closed?0:ap));b.forEach(id=>add(rows,id,closed?0:bp));if(carryState&&!closed){lead+=ap-bp;matchThru++;const remaining=H-h;if(Math.abs(lead)>remaining)closed=(lead>0?'A ':'B ')+Math.abs(lead)+' & '+remaining;}
    }else {a.forEach(id=>add(rows,id,ap));b.forEach(id=>add(rows,id,bp));}
    detail.push({hole:h,text:a.map(id=>name(r,id)).join(' / ')+' vs '+b.map(id=>name(r,id)).join(' / ')+' · '+info});
   }
   let label='Group '+(gi+1);
   if(key==='king')label+=' · '+(crown==null?'Crown vacant':name(r,crown)+' is King');
   if(key==='rabbit')label+=' · '+(rabbit==null?'Rabbit free':name(r,rabbit)+' holds it');
   if(key==='nassau'){const [a,b]=pairs(r,g);[9,H-9,H].forEach((needed,i)=>{if(needed>0&&segmentComplete[i]===needed){const d=segments[i];a.forEach(id=>add(rows,id,d>0?1:d===0?.5:0,0));b.forEach(id=>add(rows,id,d<0?1:d===0?.5:0,0));}});label+=' · Front '+segments[0]+' / Back '+segments[1]+' / Overall '+segments[2];}
   if(key==='match')label+=' · '+(closed||(!lead?'AS':(lead>0?'A ':'B ')+Math.abs(lead)+' UP'))+' thru '+matchThru;
   if(sideKeys.includes(key)){for(const x of rows)x.points=Array.isArray(crown)&&crown.includes(x.id)?1:0;label+=' · '+(crown?crown.map(id=>name(r,id)).join(' & ')+' hold'+(crown.length===1?'s':''):'No holder');}
   return mk(label,rows,detail,false,sideKeys.includes(key)?'Holder (1 = yes)':'Points');
  });
 }
 function awards(r,rows){
  const outcome=r.roster.map(p=>({id:p.id,name:p.name,holes:0,birdies:0,gir:0,girRecorded:0,fairways:0,fairwaysRecorded:0,putts:0,puttRecorded:0,three:0,water:0,lost:0,trees:0,meltdown:null}));
  for(const s of rows){const p=outcome.find(x=>x.id===s.slot);if(!p||s.strokes==null)continue;const par=r.pars[s.hole-1];p.holes++;if(s.strokes===par-1)p.birdies++;p.meltdown=Math.max(p.meltdown??-Infinity,s.strokes-par);if(s.gir!=null){p.girRecorded++;p.gir+=Number(s.gir);}if(par>3&&s.fairway_hit!=null){p.fairwaysRecorded++;p.fairways+=Number(s.fairway_hit);}if(s.putts!=null){p.puttRecorded++;p.putts+=s.putts;p.three+=Number(s.putts>=3);}p.water+=s.water||0;p.lost+=s.lost_balls||0;p.trees+=s.trees||0;}
  return outcome;
 }

 // Cup points are comparable across formats: 8..1 placement scale, average ties,
 // normalize each same-size foursome independently. No result until finalized.
 const cupKeys=['net','team','stableford','skins','wolf','quota','stjames','king','rabbit','vegas','daytona','highlow','sixes','nassau','match','moneyball','best123'];
 function cup(r,scoreRows,wolfResults=[]){
  const key=r.championship_game;if(!key||!r.finalized||!cupKeys.includes(key)||!r.games.includes(key)||r.roster.length!==8)return [];
  const rankGroup=(rows,asc=false)=>{
   if(!rows.length||rows.some(x=>!Number.isFinite(x.value)))return [];
   const n=rows.length,scale=8/n;const ranked=rows.slice().sort((a,b)=>asc?a.value-b.value:b.value-a.value);
   return ranked.map(x=>{const better=ranked.filter(y=>asc?y.value<x.value:y.value>x.value).length,eq=ranked.filter(y=>y.value===x.value).length;
    return {id:x.id,points:8.5-scale*(better+eq/2)};});
  };
  if(key==='wolf'){if(wolfResults.length!==2||wolfResults.some(g=>g.complete!==18))return [];return wolfResults.flatMap(g=>rankGroup(g.players.map(p=>({id:p.id,value:p.points}))));}
  if(r.format==='scramble'||key==='team'||key==='net'||key==='stableford'||key==='skins'){
   const s=T.stats(r,scoreRows),isTeam=r.format==='scramble'||key==='team',source=isTeam?s.teams:s.individuals;
   if(!source.length||source.some(x=>x.holes!==18))return [];
   const rows=isTeam?source.flatMap(x=>r.teams[x.id].map(id=>({id,value:key==='skins'?x.skins:x.toPar}))):source.map(x=>({id:x.id,value:key==='stableford'?x.stableford:key==='skins'?x.skins:x.toPar}));
   return rankGroup(rows,!['stableford','skins'].includes(key));
  }
  const g=calculate(r,scoreRows,key);
  if(!g.length||g.some(x=>x.rows.some(p=>p.thru!==18)))return [];
  if(key==='moneyball'||key==='best123')return rankGroup(g[0].rows.flatMap(x=>groups(r)[x.id].map(id=>({id,value:x.points}))),true);
  return g.flatMap(x=>rankGroup(x.rows.map(p=>({id:p.id,value:p.points})),x.asc));
 }
 return {cup,cupKeys,catalog,additions,sideKeys,pairKeys,quickKeys,groups,pairs,quickTeams,compatible,calculate,awards,hc,opts,vegasNumber};
})();
if(typeof module!=='undefined')module.exports=GarageGames;

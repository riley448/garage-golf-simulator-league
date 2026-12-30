'use strict';
const GolfTrip=(()=>{
 const T=TripScoring,W=WolfGolf,C=TripContests,G=GarageGames,U=GameUI,R=TripRyder, routes=['trip-dream','trip-pineview','trip-nightmare'], courseNames=['The Dream','Pineview Highlands','The Nightmare'], dates=['Thu, Jun 3 · Morning','Thu, Jun 3 · Afternoon','Fri, Jun 4 · Morning'];
 const formatNames={pairs:'2-person best ball',scramble:'4-person scramble',fours:'4-person team · 2 best net scores'};
 const games={net:'Individual net stroke play',team:'Team competition',stableford:'Net Stableford',skins:'Net skins (carryovers)',wolf:'Wolf',...Object.fromEntries(G.additions.map(k=>[k,G.catalog[k].name]))};
 let ryder=null,roster=[],rounds=[],scores=[],wolfRows=[],contestRows=[],contestKey='ctp_front',contestPlayer=1,contestDirty=false,selected=0,hole=1,group=1,entryGroup=0,ready=false,busy=false,loading=false,owner=null,dirty=false,lastSync='',mode='score',err='',lastRoute='',roundPane='score';
 const nfmt=n=>n==null?'—':n>0?'+'+n:n===0?'E':String(n);
 const hfmt=n=>n<0?'+'+Math.abs(n):String(n);
 const route=()=>location.hash.slice(1);
 const isPage=()=>route()==='trip'||route()==='trip-players'||routes.includes(route());
 const roundUrl=id=>'#'+routes[id-1];
 const isDirty=()=>dirty||contestDirty;
 const navigate=hash=>{if(busy)return;if(isDirty()&&!window.confirm('Discard unsaved changes?'))return;dirty=false;contestDirty=false;location.hash=hash;};
 const active=()=>rounds.find(r=>r.id===selected);
 const roundScores=()=>scores.filter(s=>s.round_id===selected);
 const wolfDecisions=r=>wolfRows.filter(x=>x.round_id===r.id);
 const hasScores=r=>scores.some(s=>s.round_id===r.id&&s.strokes!=null)||wolfDecisions(r).length>0||contestRows.some(x=>x.round_id===r.id);
 const memberKey=()=>me?.id??null;
 function reset(){ryder=null;roster=[];rounds=[];scores=[];wolfRows=[];contestRows=[];contestDirty=false;contestKey='ctp_front';contestPlayer=1;ready=false;dirty=false;err='';lastSync='';mode='score';roundPane='score';owner=memberKey();lastRoute='';}
 async function sync(force=false){
  if(!isPage()||!me||loading||busy||(!force&&document.hidden))return;
  loading=true;const key=memberKey();
  try{
   const [a,b,c,d,e]=await Promise.all(['golf_trip_roster?id=eq.1','golf_trip_rounds?order=id','golf_trip_scores?order=round_id,slot,hole','golf_trip_wolf?order=round_id,group_no,hole','golf_trip_contest_results?order=round_id,contest,slot'].map(x=>call('/rest/v1/'+x)));
   if(!isPage()||key!==memberKey()||busy)return;
   if(!a.length||b.length!==3)throw Error('Trip data is unavailable.');
   roster=a[0].roster;ryder=a[0].ryder||null;rounds=b;scores=c;wolfRows=d;contestRows=e;ready=true;err='';lastSync=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});
   if(!$('tripBody')||force){if(!isDirty()){draw();}else updateLive();}
   else if(mode==='overview'){if(!dirty)draw();else if($('tripSync'))$('tripSync').innerHTML=syncLabel();}else if(mode==='score'&&!dirty&&!$('tripScore')?.contains(document.activeElement)){drawScore();}else updateLive();
  }catch(e){if(key===memberKey()&&isPage()){err=e.message;if(!ready&&!dirty)draw();else updateLive();}}
  finally{loading=false;}
 }
 const header=()=>'<section class="trip-banner '+(selected?'rd-compact-banner':'')+'"><div class="eyebrow">GARAGE GOLF · NORTHERN MICHIGAN 2027</div><h1>'+esc(selected?courseNames[selected-1]:route()==='trip-players'?'Trip roster':'Golf trip')+'</h1><p>'+esc(selected?dates[selected-1]+' · 18 holes':'June 3–4 · 8 golfers · 54 holes')+'</p></section>';
 function html(){
  if(owner!==memberKey())reset();
  if(lastRoute!==route()){lastRoute=route();roundPane='score';selected=routes.indexOf(route())+1;hole=1;group=1;entryGroup=0;dirty=false;contestDirty=false;contestKey='ctp_front';contestPlayer=1;mode=route()==='trip-players'?'roster':selected?'score':'overview';}
  return header()+(me?'<div id="tripBody">'+body()+'</div>':card('Golf trip',signInPrompt('Sign in with your league account to view the trip, teams and live scoring.')))+(me?'':'<p><a href="#trip">Trip overview</a> · '+courseNames.map((n,i)=>'<a href="'+roundUrl(i+1)+'">'+esc(n)+'</a>').join(' · ')+'</p>');
 }
 const links=()=>'<div class="trip-top">'+(route()!=='trip'?'<a href="#trip" class="button secondary" data-trip-nav="#trip">← Trip overview</a>':'')+'<a href="#trip-players" class="button secondary" data-trip-nav="#trip-players">Players &amp; handicaps ('+roster.filter(p=>p.name&&Number.isFinite(p.index)).length+'/8)</a><a href="#games" class="button secondary">Games library</a><button class="secondary" id="tripRefresh">Refresh</button><span id="tripSync" class="muted" role="status">'+syncLabel()+'</span></div>';
 function overview(){
  const complete=r=>W.scramble(r)?W.stats(r,wolfDecisions(r),scores.filter(s=>s.round_id===r.id)).reduce((n,g)=>n+g.complete,0):scores.filter(s=>s.round_id===r.id&&s.strokes!=null).length;
  const total=r=>W.scramble(r)?36:r.format==='scramble'?36:144;
  const progress=rounds.reduce((n,r)=>n+complete(r),0),targets=rounds.reduce((n,r)=>n+total(r),0);
  const summaries=rounds.map(r=>{
   const ss=scores.filter(s=>s.round_id===r.id),stat=T.stats(r,ss);
   const row=(r.format==='scramble'?stat.teams:stat.individuals).filter(x=>x.holes>0).sort(order)[0];
   const wolf=W.enabled(r)?W.stats(r,wolfDecisions(r),ss):[];
   const names=wolf.filter(g=>g.complete).map(g=>'G'+g.group+': '+g.players.filter(x=>x.points===g.players[0].points).map(x=>x.name).join(' / ')+' ('+g.players[0].points+' pts)');
   const lead=W.enabled(r)&&names.length?names.join(' · '):row?row.name+' · '+nfmt(row.toPar)+' net ('+row.holes+' thru)':'No scores entered';
   return '<a href="'+roundUrl(r.id)+'" class="trip-round gg-round" data-trip-nav="'+roundUrl(r.id)+'"><small>'+esc(dates[r.id-1])+'</small><b>'+esc(r.course)+'</b><span>'+esc(r.tee)+' tees · '+esc(r.finalized?'Finalized':hasScores(r)?'In progress':r.roster.length?'Ready to play':'Setup pending')+'</span><div class="gg-progress" aria-label="Score entry progress"><span style="width:'+Math.round(100*complete(r)/total(r))+'%"></span></div><span>'+complete(r)+'/'+total(r)+' '+(W.scramble(r)?'group holes':'score cells')+' · '+esc(lead)+'</span><small>'+esc(r.games.map(g=>games[g]||g).join(' · '))+'</small><span class="gg-open">Open round →</span></a>';
  });
  const distance=[];
  for(const r of rounds)for(const def of C.definitions(r)){const ranking=C.ranks(r,contestRows,def);if(ranking.leaders.length)distance.push([r.course,def.short,ranking.leaders.map(x=>x.name).join(' / '),C.fmt(ranking.leaders[0].result.distance_inches),r.finalized?'Final':'Live']);}
  const cupRounds=rounds.filter(r=>r.championship_game),cupScores=new Map(),cupStatus=[];
  for(const r of rounds){const ss=scores.filter(s=>s.round_id===r.id),pts=G.cup(r,ss,W.enabled(r)?W.stats(r,wolfDecisions(r),ss):[]);cupStatus.push([r.course,r.championship_game?games[r.championship_game]||r.championship_game:'Not decided',pts.length?'Final':r.championship_game?'Pending':'Not counted']);for(const x of pts){const p=r.roster.find(y=>y.id===x.id);const prev=cupScores.get(p.name)||{name:p.name,points:0,rounds:0};prev.points+=x.points;prev.rounds++;cupScores.set(p.name,prev);}}
  const cupHtml=listTable(['Course','Cup game','Status'],cupStatus)+(cupScores.size?listTable(['Golfer','Final rounds','Cup points'],Array.from(cupScores.values()).sort((a,b)=>b.points-a.points).map(x=>[x.name,x.rounds,x.points])):'<p class="muted">No finalized cup rounds yet.</p>')+'<p class="muted">Opt in by selecting a championship game in each round setting before play. Each selected round carries the same 8-to-1 placement scale; ties share points, groups are normalized independently, and team placements are shared by their members. Only finalized complete results count.</p>';
  const stats=rounds.filter(r=>r.format!=='scramble'&&!W.scramble(r)).flatMap(r=>G.awards(r,scores.filter(s=>s.round_id===r.id)));
  const byName=new Map();for(const p of stats){const v=byName.get(p.name)||{name:p.name,holes:0,birdies:0,gir:0,girRecorded:0,putts:0,puttRecorded:0,three:0};for(const k of ['holes','birdies','gir','girRecorded','putts','puttRecorded','three'])v[k]+=p[k];byName.set(p.name,v);}
  return ryderPanel()+'<section class="card gg-trip-summary"><div class="gg-kpis"><div><small>GOLFERS</small><strong>'+roster.filter(p=>p.name).length+'/8</strong></div><div><small>ROUNDS FINAL</small><strong>'+rounds.filter(r=>r.finalized).length+'/3</strong></div><div><small>SCORE ENTRY</small><strong>'+Math.round(100*progress/targets)+'%</strong></div></div><p class="muted">One board across all three rounds. Leaders are provisional until the round is finalized. Different games retain their own scoring units.</p></section><div class="trip-overview">'+[1,2].map(day=>'<section class="card"><h2>'+ (day===1?'Thursday, June 3':'Friday, June 4')+'</h2><div class="trip-rounds">'+(day===1?summaries.slice(0,2).join(''):summaries[2])+'</div></section>').join('')+'</div>'+card('Trip challenge leaders',distance.length?listTable(['Course','Challenge','Leader','Distance','Status'],distance):'<p class="muted">Closest-to-pin and longest-putt leaders appear as results are recorded.</p>')+card('Trip individual stats',byName.size&&Array.from(byName.values()).some(x=>x.holes)?listTable(['Golfer','Holes','Birdies','GIR','Putts','3+ putts'],Array.from(byName.values()).sort((a,b)=>b.birdies-a.birdies).map(x=>[x.name,x.holes,x.birdies,x.girRecorded?x.gir+'/'+x.girRecorded:'—',x.puttRecorded?x.putts+' ('+x.puttRecorded+'h)':'—',x.puttRecorded?x.three:'—'])):'<p class="muted">Gross birdies and optional scoring stats roll up across the two individual rounds. Scramble scores are kept separate.</p>')+card('Trip championship',cupHtml+'<a class="button secondary" href="#games">Review game rules</a>');
 }
 function ryderPanel(roundId=null){
  const locked=rounds.some(r=>hasScores(r)||r.finalized),name=id=>roster.find(p=>p.id===id)?.name||'Player '+id;
  if(!ryder){
   if(roundId)return '';
   const rules='<p>Two permanent teams of four. The Dream: two 2v2 net best-ball matches (1 point each). Pineview: 4v4 net scramble (2 points). The Nightmare: four net singles (1 each), alongside best-ball Wolf. Halved matches split points. 4½ of 8 wins; 4–4 is a shared cup.</p><p class="muted">Match play uses relative strokes: 90% four-ball, team scramble allowance, 100% singles. This is a custom trip format, not official Ryder Cup rules.</p>';
   if(!me.is_admin||locked||roster.length!==8)return card('Ryder Cup-style competition',rules+'<p class="muted">'+(locked?'Setup is locked because trip scoring has begun.':'Save all eight golfers before enabling the competition.')+'</p>');
   let p;try{p=R.plan(roster,rounds);}catch(e){return card('Ryder Cup-style competition',rules+'<p>'+esc(e.message)+'</p>');}
   return card('Ryder Cup-style competition',rules+'<form id="ryderSetup"><div class="trip-grid"><label>Team A name<input id="ryderNameA" required maxlength="35" value="Team Green"></label><label>Team B name<input id="ryderNameB" required maxlength="35" value="Team Gold"></label></div><label>Teams<select id="ryderMethod"><option value="auto">Auto-balance by handicap</option><option value="manual">Choose Team A manually</option></select></label><div id="ryderManual" hidden>'+roster.map(x=>'<label class="trip-check"><input type="checkbox" value="'+x.id+'" '+(p.teams[0].includes(x.id)?'checked':'')+'> '+esc(x.name)+' · '+esc(x.index)+'</label>').join('')+'</div><div class="trip-teams">'+p.teams.map((ids,i)=>'<div class="trip-team"><h3>Suggested Team '+(i?'B':'A')+'</h3>'+ids.map(id=>'<div class="trip-player">'+esc(name(id))+'</div>').join('')+'</div>').join('')+'</div><p class="muted">Enabling replaces the round group assignments with these fixed squads and optimized pairings. Existing selected games remain.</p><button type="submit">Enable Ryder Cup</button></form>');
  }
  const x=R.results(ryder,rounds,scores);
  const status=x.complete?(x.winning==null?'Cup halved':ryder.names[x.winning]+' wins the cup'):x.winning!=null?ryder.names[x.winning]+' has clinched the cup':'In progress';
  const ms=x.matches.filter(m=>!roundId||m.round===roundId);
  const cup=RoundDeck.cup({names:ryder.names,points:x.points,projected:x.projected,remaining:x.remaining,total:R.total,status,valid:x.valid,complete:x.complete,members:ryder.teams.map(t=>t.map(name).join(' · '))});
  const matches=(x.valid?(roundId?[roundId]:[1,2,3]).map(id=>'<section class="rd-match-group">'+(!roundId?'<h3>'+esc(courseNames[id-1])+'</h3>':'')+ms.filter(m=>m.round===id).map(m=>RoundDeck.match(m,ryder.names,name,roundId?'':'<a class="rd-match-link" href="'+roundUrl(m.round)+'" data-trip-nav="'+roundUrl(m.round)+'">Open round →</a>',m.detail.length?'<details><summary>Hole-by-hole results</summary>'+listTable(['Hole','Net A','Net B','Winner'],m.detail)+'</details>':'')).join('')+'</section>').join(''):'');
  return '<section class="card rd-cup-card">'+cup+matches+(roundId?'<a class="button secondary" href="#trip" data-trip-nav="#trip">All trip matches</a>':'')+(!roundId&&me.is_admin&&!locked?'<button id="ryderDisable" class="secondary">Disable Ryder Cup</button>':'')+'</section>';
 }
 function body(){
  if(!ready)return card('Trip setup',err?'<p class="muted">'+esc(err)+'</p><button id="tripRefresh">Retry</button>':'<p class="muted">Loading trip…</p>');
  const r=active();
  if(mode!=='score')return links()+(mode==='overview'?overview():mode==='roster'?rosterForm():setupForm(r));
  return '<details class="rd-round-tools"><summary>Round options &amp; trip navigation</summary>'+links()+'</details>'+RoundDeck.workspace('tripRound',roundPane,'<div id="tripScore">'+scoreView(r)+'</div><details id="tripContests" class="card contest-card rd-contests"><summary>Enter side contest result</summary><div id="tripContestEntry">'+contestEntry(r)+'</div></details>','<div id="tripBoard">'+board(r)+'</div><section class="card"><h2>Side contest leaders</h2><div id="tripContestBoard">'+contestBoard(r)+'</div></section>',isDirty());
 }
 function syncLabel(){return err?'Refresh failed: '+esc(err):lastSync?'Live · synced '+esc(lastSync):'Connecting…';}
 function draw(){if(!$('tripBody')||!me)return;$('tripBody').innerHTML=body();bindBody();}
 function updateLive(){updateContests();if($('tripSync'))$('tripSync').innerHTML=syncLabel();if($('tripRoundLive'))$('tripRoundLive').innerHTML=syncLabel();RoundDeck.draft('tripRound',isDirty());RoundDeck.syncState('tripRound',err?'Not synced':lastSync?'Synced '+lastSync:'Connecting…',!!err);const b=$('tripBoard');if(b){RoundDeck.preserveDetails(b,board(active()));b.querySelectorAll('[data-trip-nav]').forEach(a=>a.onclick=e=>{e.preventDefault();navigate(a.dataset.tripNav);});}}
 function drawScore(){const sc=$('tripScore');if(!sc)return;if(RoundDeck.preserveDetails(sc,scoreView(active())))bindScore();updateLive();}
 function rosterForm(){
  const rows=Array.from({length:8},(_,i)=>roster.find(p=>p.id===i+1)||{id:i+1,name:'',index:null});
  if(ryder)return card('Trip roster', '<p>Ryder Cup teams are locked. Disable the competition before changing the roster (only before scoring starts).</p>'+roster.map(p=>'<div class="trip-player"><b>'+esc(p.name)+'</b><span>'+esc(hfmt(p.index))+'</span></div>').join(''));
  if(!me.is_admin)return card('Trip roster','<p class="muted">A league administrator manages trip handicaps. These are separate from simulator scoring.</p>'+rows.map(p=>'<div class="trip-player"><b>'+esc(p.name||'Open spot')+'</b><span>'+esc(p.index==null?'—':hfmt(p.index))+'</span></div>').join('')+'<button id="tripBack" class="secondary">Back to trip</button>');
  return card('Players & trip handicaps','<p class="muted">Enter all eight names and the handicap index you want to use on this trip. Use negative numbers for plus handicaps (e.g. −2 for +2). These do not change GHIN or simulator handicaps.</p><form id="tripRosterForm"><div class="trip-roster-grid">'+rows.map(p=>'<div class="trip-roster-row"><label>Player '+p.id+'<input id="tripName'+p.id+'" maxlength="70" required value="'+esc(p.name)+'" list="tripNames"></label><label>Index<input id="tripIndex'+p.id+'" type="number" min="-10" max="54" step=".1" inputmode="decimal" required value="'+esc(p.index??'')+'"></label></div>').join('')+'</div><datalist id="tripNames">'+data.players.map(p=>'<option value="'+esc(p.name)+'">').join('')+'</datalist><p class="muted">Saving automatically generates balanced teams for all unplayed rounds. Once scoring starts, that round’s roster and teams are frozen.</p><div class="trip-actions"><button type="submit">Save roster & generate teams</button><button type="button" id="tripBack" class="secondary">Cancel</button></div></form>');
 }
 function setupForm(r){
  if(!me.is_admin||!r)return '';
  if(hasScores(r))return card('Round setup locked','<p>Scores or contest decisions have been entered. Settings and handicaps are frozen for fair scoring.</p><button id="tripBack" class="secondary">Back to round</button>');
  return card('Round setup · '+esc(r.course),'<form id="tripSetup"><div class="trip-grid"><label>Tees<input id="tripTee" required maxlength="30" value="'+esc(r.tee)+'"></label><label>Course rating<input id="tripRating" type="number" min="50" max="85" step=".1" required value="'+r.rating+'"></label><label>Slope<input id="tripSlope" type="number" min="55" max="155" required value="'+r.slope+'"></label><label>Yards<input id="tripYards" type="number" min="3000" max="8500" required value="'+r.yards+'"></label></div><p class="muted">Confirm these numbers against the current course scorecard. Hole handicap ranks must include 1–18 exactly once.</p><details><summary>Edit hole pars & stroke indexes</summary><div class="trip-hole-grid">'+r.pars.map((p,i)=>'<div><b>'+ (i+1)+'</b><label>Par<input id="tp'+i+'" type="number" min="3" max="6" required value="'+p+'"></label><label>Rank<input id="ti'+i+'" type="number" min="1" max="18" required value="'+r.si[i]+'"></label></div>').join('')+'</div></details><label>Team format<select id="tripFormat" '+(r.id===2?'disabled':'')+'><option value="pairs" '+(r.format==='pairs'?'selected':'')+'>2-person best ball</option><option value="fours" '+(r.format==='fours'?'selected':'')+'>4-person two best balls</option><option value="scramble" '+(r.format==='scramble'?'selected':'')+' '+(r.id!==2?'disabled':'')+'>4-person scramble</option></select></label><h3>Games</h3><div id="tripGameOptions">'+Object.entries(games).filter(([k])=>r.format!=='scramble'||['team','skins'].includes(k)).map(([k,v])=>'<label class="gg-game-option"><input type="checkbox" value="'+k+'" '+(r.games.includes(k)?'checked':'')+'><span><b>'+esc(v)+'</b><small>'+esc(G.catalog[k]?.desc||'')+'</small></span></label>').join('')+'</div><label>Trip championship scoring<select id="tripCup"><option value="">Not decided / not counted</option>'+G.cupKeys.filter(k=>r.games.includes(k)).map(k=>'<option value="'+k+'" '+(r.championship_game===k?'selected':'')+'>'+esc(games[k]||k)+'</option>').join('')+'</select></label><p class="muted">Optional: count this game toward an equal-weight trip cup after finalizing. Other games remain separate.</p>'+(r.format!=='scramble'?U.settings(r,'tripAdvanced'):'')+wolfSetup(r)+contestSettings(r)+'<label>Other game rules or notes<textarea id="tripNotes" rows="3" maxlength="3000" placeholder="Add rules for games you decide to play later">'+esc(r.game_notes||'')+'</textarea></label><p class="muted">Team generator evaluates every possible pairing or group of four. Scramble uses the 25/20/15/10% allowance; team best-ball uses 85% of course handicap. Individual net uses 100%.</p><div class="trip-actions"><button type="submit">Save & generate teams</button><button type="button" id="tripBack" class="secondary">Cancel</button></div></form>');
 }
 function wolfSetup(r){
  if(r.id===2)return '';
  const p=r.wolf_points||[1,2,3];
  const orders=r.format==='fours'&&r.teams.length===2?r.teams.map((t,g)=>'<div class="trip-team"><h3>Foursome '+(g+1)+' tee order</h3>'+t.map((id,i)=>'<label>Position '+(i+1)+'<select id="wolfOrder'+g+'_'+i+'">'+t.map(x=>'<option value="'+x+'" '+(x===id?'selected':'')+'>'+esc(playerName(r,x))+'</option>').join('')+'</select></label>').join('')+'</div>').join(''):'';
  return '<details '+(W.enabled(r)?'open':'')+'><summary>Wolf settings</summary><p class="muted">Wolf uses two groups of four. Best ball can run alongside your other games. Scramble is a custom variant that replaces individual-scoring games for that round.</p><label>Wolf format<select id="wolfVariant"><option value="bestball" '+(r.wolf_variant!=='scramble'?'selected':'')+'>Best ball (standard)</option><option value="scramble" '+(r.wolf_variant==='scramble'?'selected':'')+'>Scramble (house variant)</option></select></label><label class="trip-check"><input id="wolfNet" type="checkbox" '+(r.wolf_net!==false?'checked':'')+'> Use net handicaps</label><div class="trip-grid">'+['Partner win','Lone Wolf win','Blind Wolf win'].map((label,i)=>'<label>'+label+'<input id="wolfP'+i+'" type="number" required min="1" max="20" value="'+p[i]+'"></label>').join('')+'</div><p class="muted">Each winner earns the stated points. A tie is worth zero; no carryover. Agree to the house rules before teeing off.</p>'+(orders?'<p class="muted">Adjust the starting order within each balanced foursome. Changes are locked after play begins.</p><div class="trip-teams">'+orders+'</div>':'')+'</details>';
 }
 function teamList(r){
  return '<div class="trip-teams">'+r.teams.map((team,i)=>'<div class="trip-team"><h3>'+(W.enabled(r)?'Foursome '+(i+1)+' · Team '+String.fromCharCode(65+i):'Team '+String.fromCharCode(65+i))+'</h3>'+team.map(id=>{const p=r.roster.find(x=>x.id===id);return '<div class="trip-player"><span>'+esc(p.name)+'</span><b>'+esc(hfmt(T.play(p,r)))+'</b></div>';}).join('')+'<small>'+ (r.format==='scramble'?'Scramble handicap: '+hfmt(T.round(T.scramble(team,r.roster,r))):'Combined course handicap: '+hfmt(T.round(T.sum(team.map(id=>T.course(r.roster.find(p=>p.id===id),r))))))+'</small></div>').join('')+'</div>';
 }
 const entries=r=>r.format==='scramble'?r.teams.map((_,i)=>({id:9+i,name:'Team '+String.fromCharCode(65+i)})):r.roster;
 const visibleEntries=r=>W.enabled(r)?W.rotation(r,group,hole).map(id=>r.roster.find(p=>p.id===id)):entryGroup===0?entries(r):r.format==='scramble'?entries(r).filter(x=>x.id===8+entryGroup):entries(r).filter(x=>G.groups(r)[entryGroup-1]?.includes(x.id));
 const currentWolf=r=>wolfDecisions(r).find(x=>x.group_no===group&&x.hole===hole);
 const playerName=(r,id)=>r.roster.find(p=>p.id===id)?.name||'—';
 function wolfRules(r){
  const pts=r.wolf_points||[1,2,3];
  return '<details class="wolf-rules"><summary>How to play Wolf</summary><ol><li>Set the tee order in each foursome. The Wolf role rotates each hole; the first golfer in this order tees off first. The order repeats every four holes; the first two golfers are Wolf five times, the other two four times. The listed order is the starting order.</li><li>After each other tee shot, the Wolf must immediately choose that player or pass. Once the next player tees off, the previous player is no longer eligible.</li><li>Choose a partner for 2 vs 2, go Lone Wolf for 1 vs 3 after watching the drives, or declare Blind Wolf before anyone hits.</li><li>'+ (W.scramble(r)?'Each side plays a scramble ball. Net mode uses house allowances of 100% for solo, 35/15% for a pair and 30/20/10% for three golfers; gross mode uses no allowance.':'Each golfer plays their own ball. Compare the lowest '+(r.wolf_net?'net':'gross')+' score on each side; net uses 100% course handicaps.')+'</li><li>Each winner gets '+pts[0]+' point(s) for a partner win, '+pts[1]+' for Lone Wolf, or '+pts[2]+' for Blind Wolf. Either side gets the same value. Ties earn zero; no carryovers.</li></ol><p class="muted">Group winner: highest points after 18 holes. Tied totals remain tied. The app records your declaration; the group enforces the timing on the tee.</p></details>';
 }
 function wolfEntry(r){
  if(!W.enabled(r))return '';
  const order=W.rotation(r,group,hole),wolf=order[0],d=currentWolf(r),side=W.sides(r,group,hole,d);
  const options='<option value="">Choose before playing the hole</option>'+order.slice(1).map(id=>'<option value="p'+id+'" '+(d?.partner===id?'selected':'')+'>Partner with '+esc(playerName(r,id))+'</option>').join('')+'<option value="lone" '+(d?.choice==='lone'?'selected':'')+'>Lone Wolf (1 vs 3)</option><option value="blind" '+(d?.choice==='blind'?'selected':'')+'>Blind Wolf (declare before tee shots)</option>';
  const result=W.evaluate(r,group,hole,d,roundScores());
  return '<div class="wolf-panel"><div class="wolf-heading"><div><small>HOLE '+hole+' · GROUP '+group+'</small><h3>'+esc(playerName(r,wolf))+' is the Wolf</h3></div><strong>'+esc(W.scramble(r)?'Scramble':'Best ball')+'</strong></div><p class="muted">Tee order: '+order.map(id=>esc(playerName(r,id))).join(' → ')+'</p><form id="wolfChoiceForm" data-version="'+esc(d?.updated_at??'')+'"><label>Wolf’s decision<select id="wolfChoice" required '+(r.finalized?'disabled':'')+'>'+options+'</select></label>'+(!r.finalized?'<button class="secondary" type="submit">'+(d?'Update decision':'Save decision')+'</button>':'')+'</form>'+(side?'<div class="wolf-sides"><div><small>WOLF SIDE</small><b>'+side.a.map(id=>esc(playerName(r,id))).join(' &amp; ')+'</b></div><div><small>HUNTERS</small><b>'+side.b.map(id=>esc(playerName(r,id))).join(' &amp; ')+'</b></div></div>':'')+(side&&W.scramble(r)?'<form id="wolfScoreForm" data-version="'+esc(d?.updated_at??'')+'"><div class="trip-grid"><label>Wolf side gross<input id="wolfSideScore" type="number" min="1" max="30" inputmode="numeric" required value="'+esc(d.wolf_score??'')+'" '+(r.finalized?'disabled':'')+'></label><label>Hunters gross<input id="wolfPackScore" type="number" min="1" max="30" inputmode="numeric" required value="'+esc(d.pack_score??'')+'" '+(r.finalized?'disabled':'')+'></label></div>'+(!r.finalized?'<button type="submit" class="trip-save">Save hole '+hole+' scores</button>':'')+'</form>':'')+(result?'<p class="wolf-result">'+(result.winner==='tie'?'Halved · no points':esc(result.winners.map(id=>playerName(r,id)).join(' & '))+' win '+result.points+' point(s) each')+' · '+result.aScore+'–'+result.bScore+'</p>':'')+'</div>';
 }
 function wolfBoards(r){
  if(!W.enabled(r))return '';
  const data=W.stats(r,wolfDecisions(r),roundScores());
  return card('Wolf live leaderboard',data.map(g=>'<section class="wolf-group"><h3>Foursome '+g.group+' · '+g.complete+'/18 holes decided</h3>'+RoundDeck.ranked(g.players.map(p=>({...p,thru:g.complete})),{unit:'Points',detail:p=>p.wins+' holes won · '+p.wolfTurns+' Wolf turns'})+'<details><summary>Hole-by-hole Wolf results</summary>'+listTable(['Hole','Wolf','Decision','Wolf / hunters','Winner','Pts each'],g.holes.map(x=>[x.hole,playerName(r,x.wolf),x.decision?(x.decision.choice==='partner'?'With '+playerName(r,x.decision.partner):x.decision.choice==='blind'?'Blind Wolf':'Lone Wolf'):'—',x.result?x.result.aScore+' / '+x.result.bScore:'—',x.result?(x.result.winner==='tie'?'Tie':x.result.winner==='wolf'?'Wolf side':'Hunters'):'Pending',x.result?.points??'—']))+'</details></section>').join('')+wolfRules(r));
 }

 function contestSettings(r){
  const parOptions=(pars,front,selected)=>pars.map((p,i)=>({p,h:i+1})).filter(x=>x.p===3&&(front?x.h<=9:x.h>9)).map(x=>'<option value="'+x.h+'" '+(x.h===selected?'selected':'')+'>Hole '+x.h+'</option>').join('');
  return '<h3>Side contest holes</h3><p class="muted">One par 3 on each nine, and one longest-putt contest. Choose an individual putting hole or let the longest putt count from any hole.</p><div class="trip-grid"><label>Closest to pin · front 9<select id="contestFront" required>'+parOptions(r.pars,true,r.ctp_front_hole)+'</select></label><label>Closest to pin · back 9<select id="contestBack" required>'+parOptions(r.pars,false,r.ctp_back_hole)+'</select></label><label>Longest putt<select id="contestPutt"><option value="" '+(r.longest_putt_hole==null?'selected':'')+'>Any hole (entire round)</option>'+r.pars.map((p,i)=>'<option value="'+(i+1)+'" '+(r.longest_putt_hole===i+1?'selected':'')+'>Hole '+(i+1)+'</option>').join('')+'</select></label></div>';
 }
 function updateContestOptions(){
  const pars=active().pars.map((_,i)=>Number($('tp'+i).value));
  for(const [id,front] of [['contestFront',true],['contestBack',false]]){
   const select=$(id),old=Number(select.value);
   select.innerHTML=pars.map((p,i)=>({p,h:i+1})).filter(x=>x.p===3&&(front?x.h<=9:x.h>9)).map(x=>'<option value="'+x.h+'" '+(x.h===old?'selected':'')+'>Hole '+x.h+'</option>').join('');
  }
 }
 const contestHoleLabel=c=>c.hole==null?'Any hole':'Hole '+c.hole+(c.mode==='min'?' · Par 3':'');
 const selectedContest=r=>C.definitions(r).find(c=>c.key===contestKey)||C.definitions(r)[0];
 const contestResult=(r,c,slot)=>contestRows.find(x=>x.round_id===r.id&&x.contest===c.key&&x.slot===slot);
 function contestHoleLinks(r){
  const cs=C.definitions(r).filter(c=>c.hole===hole||c.mode==='max'&&c.hole==null);
  return cs.length?'<div class="contest-hole-actions">'+cs.map(c=>'<button type="button" class="secondary" data-contest-jump="'+c.key+'">'+esc(c.short)+' · Record result ↓</button>').join('')+'</div>':'';
 }
 function contestEntry(r){
  if(!r)return '';
  const cs=C.definitions(r),c=selectedContest(r);
  if(!r.roster.length)return '<p class="muted">Add the eight golfers to record individual contest results.</p><div class="contest-summary">'+cs.map(x=>'<div><b>'+esc(x.short)+'</b><span>'+esc(contestHoleLabel(x))+'</span></div>').join('')+'</div>';
  if(r.finalized)return '<p class="muted">Round finalized. Contest results are locked.</p>';
  if(!r.roster.some(p=>p.id===contestPlayer))contestPlayer=r.roster[0].id;
  const d=contestResult(r,c,contestPlayer),qualified=d?.distance_inches!=null;
  const disabled=d&&!qualified?'disabled':'',hidden=d&&!qualified?'hidden':'';
  return '<div class="contest-form"><div class="trip-grid"><label>Contest<select id="contestSelect">'+cs.map(x=>'<option value="'+x.key+'" '+(c.key===x.key?'selected':'')+'>'+esc(x.short+' · '+contestHoleLabel(x))+'</option>').join('')+'</select></label><label>Golfer<select id="contestPlayer">'+r.roster.map(p=>'<option value="'+p.id+'" '+(p.id===contestPlayer?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label></div><p class="muted">'+(c.mode==='min'?'Measure from the ball to the cup after a qualifying tee shot that finishes on the green. A hole-in-one is 0′ 0″.':'Record a putt holed from the putting surface. '+(c.hole==null?'Keep each golfer’s longest made putt and note the hole.':'Only made putts on hole '+c.hole+' count.'))+'</p><form id="contestResultForm" data-version="'+esc(d?.updated_at??'')+'"><label>Result<select id="contestStatus"><option value="qualified" '+(!d||qualified?'selected':'')+'>Qualifying '+(c.mode==='min'?'tee shot':'made putt')+'</option><option value="miss" '+(d&&!qualified?'selected':'')+'>No qualifying result</option></select></label><div id="contestDistanceFields" '+hidden+'><div class="contest-distance"><label>Feet<input id="contestFeet" type="number" inputmode="numeric" min="0" max="1000" step="1" required '+disabled+' value="'+(qualified?Math.floor(d.distance_inches/12):'')+'"></label><label>Inches<input id="contestInches" type="number" inputmode="numeric" min="0" max="11" step="1" required '+disabled+' value="'+(qualified?d.distance_inches%12:'')+'"></label>'+(c.hole==null?'<label>Hole<select id="contestResultHole" required '+disabled+'><option value="">Choose hole</option>'+r.pars.map((_,i)=>'<option value="'+(i+1)+'" '+(d?.hole===i+1?'selected':'')+'>Hole '+(i+1)+'</option>').join('')+'</select></label>':'')+'</div></div><button type="submit" class="trip-save">'+(d?'Update result':'Save result')+'</button></form></div>';
 }
 function contestBoard(r){
  if(!r||!r.roster.length)return '';
  return '<div class="contest-leaderboards">'+C.definitions(r).map(c=>{
   const stats=C.ranks(r,contestRows,c),label=r.finalized?'Winner':'Current leader';
   const lead=stats.leaders.length?'<div class="contest-leader"><span>'+label+(stats.leaders.length>1?'s · tied':'')+'</span><b>'+stats.leaders.map(x=>esc(x.name)).join(' / ')+'</b><strong>'+esc(C.fmt(stats.leaders[0].result.distance_inches))+'</strong></div>':'<p class="muted">No qualifying result yet</p>';
   const rows=stats.rows.map(x=>[x.rank??'—',x.name,x.result?(x.result.distance_inches==null?'No qualifying result':C.fmt(x.result.distance_inches)):'Not entered',...(c.hole==null?[x.result?.hole??'—']:[])]);
   return '<div class="contest-board"><div class="contest-board-head"><h3>'+esc(c.title)+'</h3><span>'+esc(contestHoleLabel(c))+' · '+stats.recorded+'/8 entered</span></div>'+lead+'<details><summary>All golfer results</summary>'+listTable(['Rank','Golfer','Distance',...(c.hole==null?['Hole']:[])],rows)+'</details></div>';
  }).join('')+'</div><p class="muted">The closest ball or longest made putt wins. Equal distances share the lead; these contests do not affect stroke, team or Wolf scores.</p>';
 }
 function drawContestForm(){
  const root=$('tripContestEntry');if(!root)return;root.innerHTML=contestEntry(active());bindContests();
 }
 function updateContests(){
  const b=$('tripContestBoard');if(b)RoundDeck.preserveDetails(b,contestBoard(active()));
  const root=$('tripContestEntry');if(root&&!contestDirty&&!root.contains(document.activeElement))drawContestForm();
 }
 function bindContests(){
  const select=$('contestSelect'),player=$('contestPlayer'),form=$('contestResultForm');if(!form)return;
  const switchTo=(el,old,action)=>{if(busy||contestDirty&&!window.confirm('Discard unsaved contest result?')){el.value=old;return;}contestDirty=false;action();drawContestForm();};
  select.onchange=()=>switchTo(select,contestKey,()=>{contestKey=select.value;});
  player.onchange=()=>switchTo(player,String(contestPlayer),()=>{contestPlayer=Number(player.value);});
  const status=$('contestStatus');
  status.onchange=()=>{const miss=status.value==='miss';$('contestDistanceFields').hidden=miss;for(const id of ['contestFeet','contestInches','contestResultHole'])if($(id))$(id).disabled=miss;};
  form.oninput=()=>{contestDirty=true;RoundDeck.draft('tripRound',isDirty());};
  form.onsubmit=e=>{e.preventDefault();write(async()=>{
   const r=active(),c=selectedContest(r),slot=contestPlayer,version=form.dataset.version,qualifies=status.value==='qualified';
   const distance_inches=qualifies?C.distance($('contestFeet').value,$('contestInches').value,c.mode):null;
   const contestHole=c.hole??(qualifies?Number($('contestResultHole').value):null);
   if(qualifies&&(!Number.isInteger(contestHole)||contestHole<1||contestHole>18))throw Error('Choose the hole for the made putt.');
   const previous=contestResult(r,c,slot);
   if(c.hole==null&&qualifies&&previous?.distance_inches!=null&&distance_inches<previous.distance_inches&&!window.confirm('This is shorter than the saved longest putt. Replace it as a correction?'))throw Error('Previous longest putt retained.');
   const path='/rest/v1/golf_trip_contest_results',body={hole:contestHole,distance_inches};
   const saved=version
     ?await call(path+'?round_id=eq.'+r.id+'&contest=eq.'+c.key+'&slot=eq.'+slot+'&updated_at=eq.'+encodeURIComponent(version),{method:'PATCH',body,prefer:'return=representation'})
     :await call(path,{method:'POST',body:{round_id:r.id,contest:c.key,slot,...body},prefer:'return=representation'});
   if(saved.length!==1)throw Error('Result was changed by another scorer. Refresh and try again.');
   contestRows=contestRows.filter(x=>!(x.round_id===r.id&&x.contest===c.key&&x.slot===slot)).concat(saved);
   contestDirty=false;drawContestForm();updateContests();if(!dirty)drawScore();
  },true);};
 }
 function scoreView(r){
  if(!r)return '';
  const meta='<p class="muted">'+esc(r.tee)+' tees · '+r.yards.toLocaleString()+' yds · Par '+T.sum(r.pars)+' · '+r.rating+'/'+r.slope+'</p>'+(r.roster.length?'':'<p class="muted">Preloaded tee details: confirm with the course before play.</p>');
  const setup=me.is_admin&&!hasScores(r)&&!r.finalized?'<button id="tripSetupBtn" class="secondary">Round settings & teams</button>':'';
  if(!r.roster.length||!r.teams.length)return card(esc(r.course),meta+'<p>Set up the eight-player roster and generate balanced teams before entering scores.</p><div class="trip-actions">'+setup+(me.is_admin?'<button id="tripRosterInline" class="secondary">Edit roster</button>':'')+'</div><p><b>Games:</b> '+r.games.map(g=>esc(games[g]||g)).join(' · ')+'</p>'+(r.game_notes?'<p class="trip-rules-note">'+esc(r.game_notes)+'</p>':''))+(W.enabled(r)?card('Wolf · '+(W.scramble(r)?'scramble':'best ball'),'<p>Two balanced foursomes, rotating Wolf and live individual points.</p>'+wolfRules(r)):'');
  const source=roundScores();
  const wolfs=W.enabled(r)?W.stats(r,wolfDecisions(r),source):[];
  const holeStatus=r.pars.map((_,i)=>W.enabled(r)?Number(wolfs[group-1].holes[i].result!=null):visibleEntries(r).filter(p=>source.some(s=>s.slot===p.id&&s.hole===i+1&&s.strokes!=null)).length);
  const groupNav=W.enabled(r)?'<div class="wolf-group-switch">'+[1,2].map(g=>'<button type="button" class="'+(group===g?'active':'secondary')+'" data-wolf-group="'+g+'">Foursome '+g+'</button>').join('')+'</div>':'<div class="gg-filters">'+[0,1,2].map(g=>'<button type="button" class="'+(entryGroup===g?'active':'secondary')+'" data-entry-group="'+g+'">'+(g===0?'All golfers':r.format==='scramble'?'Team '+String.fromCharCode(64+g):'Foursome '+g)+'</button>').join('')+'</div>';
  const controls='<div class="trip-hole-nav"><button type="button" id="tripPrev" class="secondary" '+(hole===1?'disabled':'')+'>← Prev</button><div><strong>Hole '+hole+'</strong><small>Par '+r.pars[hole-1]+' · HCP '+r.si[hole-1]+'</small></div><button type="button" id="tripNext" class="secondary" '+(hole===18?'disabled':'')+'>Next →</button></div><div class="trip-hole-strip">'+r.pars.map((_,i)=>'<button type="button" data-trip-hole="'+(i+1)+'" class="'+(hole===i+1?'active ':'')+(holeStatus[i]===(W.enabled(r)?1:visibleEntries(r).length)?'done':'')+'">'+(i+1)+'</button>').join('')+'</div>';
  const inputRows=visibleEntries(r).map(p=>{
   const row=source.find(s=>s.slot===p.id&&s.hole===hole),old=row?.strokes??'';
   return '<div class="rd-player-entry"><div class="trip-score-row"><label for="tripS'+p.id+'">'+esc(p.name)+(r.format!=='scramble'&&r.games.includes('net')?RoundDeck.strokesLabel(T.strokes(T.play(p,r),r.si[hole-1]),'Net stroke play'):'')+'</label><button type="button" class="secondary trip-adjust" data-adjust="-1" data-slot="'+p.id+'" '+(r.finalized?'disabled':'')+'>−</button><input aria-label="'+esc(p.name)+' strokes" id="tripS'+p.id+'" type="number" inputmode="numeric" min="1" max="30" step="1" placeholder="—" data-original="'+old+'" data-version="'+esc(row?.updated_at??'')+'" value="'+old+'" '+(r.finalized?'disabled':'')+'><button type="button" class="secondary trip-adjust" data-adjust="1" data-slot="'+p.id+'" '+(r.finalized?'disabled':'')+'>+</button></div>'+RoundDeck.fast('tripS'+p.id,r.pars[hole-1],r.finalized)+(r.format!=='scramble'?U.statInputs(p.id,row,r.pars[hole-1],r.finalized):'')+'</div>';
  }).join('');
  const allComplete=W.enabled(r)?wolfs.every(g=>g.complete===18):r.pars.every((_,i)=>entries(r).every(p=>source.some(s=>s.slot===p.id&&s.hole===i+1&&s.strokes!=null)));
  return '<div id="tripEntryCard">'+card('Score entry',groupNav+controls+contestHoleLinks(r)+wolfEntry(r)+(W.scramble(r)||W.enabled(r)&&!currentWolf(r)?'':'<form id="tripScoreForm">'+inputRows+(r.finalized?'<p class="muted">Round finalized.</p>':'<div class="gg-save-actions rd-save-actions"><button type="submit" class="secondary">Save hole '+hole+'</button>'+(hole<18?'<button type="submit" value="1">Save &amp; next</button>':'')+'</div>')+'</form>'))+'</div>'+'<details class="card rd-round-details"><summary>Course, teams &amp; round settings</summary>'+meta+(r.game_notes?'<p class="trip-rules-note">'+esc(r.game_notes)+'</p>':'')+'<div class="trip-actions">'+setup+(me.is_admin&&(allComplete||r.finalized)?'<button id="tripFinalize" class="secondary">'+(r.finalized?'Reopen':'Finalize')+' round</button>':'')+'</div>'+teamList(r)+'</details>';
 }
 function listTable(headers,rows){return '<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';}
 const order=(a,b)=>(a.toPar??Infinity)-(b.toPar??Infinity)||b.holes-a.holes||a.id-b.id;
 function board(r){
  if(!r?.roster.length||!r.teams.length)return '';
  const s=T.stats(r,roundScores()),scr=r.format==='scramble',parts=['<p class="rd-board-note">'+(r.finalized?'Final round results':'Live standings · provisional until finalized')+'</p>',ryderPanel(r.id)];
  if(W.enabled(r))parts.push(wolfBoards(r));
  if(W.scramble(r))return parts.join('');
  if(r.games.includes('team'))parts.push(card(scr?'Scramble leaderboard':'Team leaderboard',RoundDeck.ranked(s.teams.slice().sort(order).map(x=>({...x,name:scr&&ryder?ryder.names[x.id]:x.name,thru:x.holes,points:x.toPar})),{unit:'Net vs par',format:RoundDeck.par,detail:x=>x.holes?(scr?'Gross '+x.grossTotal+' · ':'')+'Net '+x.total:'Not started'})+'<p class="muted">'+(scr?'One gross score per team per hole; net uses the rounded team handicap.':r.format==='pairs'?'Best net ball of each pair; scores count when both members have entered the hole.':'Two lowest net scores of four; scores count when all four members have entered the hole.')+'</p>'));
  if(!scr&&r.games.includes('net'))parts.push(card('Individual leaderboard',RoundDeck.ranked(s.individuals.slice().sort(order).map(x=>({...x,thru:x.holes,points:x.toPar})),{unit:'Net vs par',format:RoundDeck.par,detail:x=>x.holes?'Gross '+x.grossTotal+' · Net '+x.total:'Not started'})));
  if(!scr&&r.games.includes('stableford'))parts.push(card('Net Stableford',RoundDeck.ranked(s.individuals.slice().sort((a,b)=>b.stableford-a.stableford).map(x=>({...x,thru:x.holes,points:x.stableford})))));
  if(r.games.includes('skins'))parts.push(card('Net skins',RoundDeck.ranked((scr?s.teams:s.individuals).slice().sort((a,b)=>b.skins-a.skins).map(x=>({...x,points:x.skins,thru:18-s.pending})),{unit:'Skins'})+'<p class="muted">'+s.carry+' carried · '+s.pending+' holes pending complete group scores. Ties carry forward; unclaimed final carry is not awarded.</p>'));
  if(!scr){parts.push(U.boards(r,roundScores(),G.additions));parts.push(U.awards(r,roundScores()));}
  const rows=entries(r).map(p=>{const vals=r.pars.map((_,i)=>roundScores().find(s=>s.slot===p.id&&s.hole===i+1)?.strokes??null);return [p.name,...vals.map(v=>v??'—'),vals.some(v=>v!=null)?T.sum(vals.filter(v=>v!=null)):'—'];});
  parts.push('<details class="card rd-full-card"><summary>Full gross scorecard</summary>'+listTable(['Player/team',...Array.from({length:18},(_,i)=>i+1),'Total'],rows)+'</details>');
  return parts.join('');
 }
 function change(fn){if(busy)return;if(isDirty()&&!window.confirm('Discard unsaved changes?'))return;dirty=false;contestDirty=false;fn();draw();}
 function setError(e){show(e.message||String(e),true);}
 async function write(fn,preserveDirty=false){
  if(busy)return;busy=true;RoundDeck.lock('tripRound',true);
  const focused=document.activeElement; if(focused?.tagName==='BUTTON')focused.disabled=true;
  try{await fn();if(!preserveDirty)dirty=false;if($('tripRoundDeck'))RoundDeck.feedback('tripRound','Saved to server');else show('Trip updated.');}catch(e){if($('tripRoundDeck'))RoundDeck.feedback('tripRound',e.message||String(e),true);else setError(e);}
  finally{busy=false;RoundDeck.lock('tripRound',false);RoundDeck.draft('tripRound',isDirty());if(focused?.isConnected)focused.disabled=false;}
 }
 const patch=(path,body)=>call('/rest/v1/'+path,{method:'PATCH',body,prefer:'return=representation'}).then(rows=>{if(!rows?.length)throw Error('No changes saved. Check your access or refresh.');return rows[0];});
 function bindBody(){
  RoundDeck.bind('tripRound',v=>{roundPane=v;},()=>!busy);RoundDeck.syncState('tripRound',err?'Not synced':lastSync?'Synced '+lastSync:'Connecting…',!!err);
  if($('ryderSetup')){
   $('ryderSetup').oninput=()=>{dirty=true;$('ryderManual').hidden=$('ryderMethod').value!=='manual';};
   $('ryderSetup').onsubmit=e=>{e.preventDefault();write(async()=>{
    const names=[$('ryderNameA').value.trim(),$('ryderNameB').value.trim()];if(!names.every(Boolean)||names[0].toLowerCase()===names[1].toLowerCase())throw Error('Use different team names.');
    const manual=$('ryderMethod').value==='manual'?[...document.querySelectorAll('#ryderManual input:checked')].map(x=>Number(x.value)):null;
    const plan=R.plan(roster,rounds,manual,names);
    if(!confirm('Enable this Ryder Cup with fixed teams? Existing round games remain selected.'))return;
    await call('/rest/v1/rpc/set_trip_ryder',{method:'POST',body:{config:plan}});ryder=plan;rounds=rounds.map(r=>({...r,teams:R.groups(plan,r.id),roster:structuredClone(roster)}));dirty=false;draw();
   });};
  }
  $('ryderDisable')?.addEventListener('click',()=>{if(!confirm('Disable the Ryder Cup? Current round teams remain until you regenerate them.'))return;write(async()=>{await call('/rest/v1/rpc/set_trip_ryder',{method:'POST',body:{config:null}});ryder=null;dirty=false;draw();});});

  $('tripRefresh')?.addEventListener('click',()=>{if(isDirty()&&!window.confirm('Discard unsaved changes and refresh?'))return;dirty=false;contestDirty=false;sync(true);});
  document.querySelectorAll('[data-trip-nav]').forEach(a=>a.onclick=e=>{e.preventDefault();navigate(a.dataset.tripNav);});
  $('tripBack')?.addEventListener('click',()=>{if(mode==='roster')navigate('#trip');else change(()=>{mode='score';});});
  
  if($('tripRosterForm')){
   $('tripRosterForm').oninput=e=>{dirty=true;if(e.target.id.startsWith('tripName')){const p=data.players.find(x=>x.name===e.target.value);const h=data.outdoor?.find(x=>x.player_id===p?.id);const i=$('tripIndex'+e.target.id.slice(8));if(i&&i.value===''&&h)i.value=h.handicap_index;}};
   $('tripRosterForm').onsubmit=e=>{e.preventDefault();write(async()=>{
    const list=Array.from({length:8},(_,i)=>({id:i+1,name:$('tripName'+(i+1)).value.trim(),index:Number($('tripIndex'+(i+1)).value)}));
    if(list.some(p=>!p.name||!Number.isFinite(p.index))||new Set(list.map(p=>p.name.toLowerCase())).size!==8)throw Error('Enter eight distinct names and valid handicap indexes.');
    roster=(await patch('golf_trip_roster?id=eq.1',{roster:list})).roster;
    for(const old of rounds.slice()){if(hasScores(old)||old.finalized)continue;const saved=await patch('golf_trip_rounds?id=eq.'+old.id,{roster:structuredClone(roster),teams:T.balance(roster,old)});rounds=rounds.map(x=>x.id===saved.id?saved:x);}
    mode='overview';dirty=false;location.hash='trip';
   });};
  }
  if($('tripSetup')){
   $('tripSetup').oninput=e=>{dirty=true;if(/^tp\d+$/.test(e.target.id))updateContestOptions();if(e.target.closest('#tripGameOptions')){const sel=$('tripCup'),v=sel.value,chosen=[...document.querySelectorAll('#tripGameOptions input:checked')].map(x=>x.value);sel.innerHTML='<option value="">Not decided / not counted</option>'+G.cupKeys.filter(k=>chosen.includes(k)).map(k=>'<option value="'+k+'">'+esc(games[k]||k)+'</option>').join('');sel.value=chosen.includes(v)?v:'';}};
   $('tripSetup').onsubmit=e=>{e.preventDefault();write(async()=>{
    const old=active(),pars=old.pars.map((_,i)=>Number($('tp'+i).value)),si=old.si.map((_,i)=>Number($('ti'+i).value));
    if(new Set(si).size!==18||si.some(x=>!Number.isInteger(x)||x<1||x>18))throw Error('Enter each handicap rank 1–18 exactly once.');
    const r={tee:$('tripTee').value.trim(),rating:Number($('tripRating').value),slope:Number($('tripSlope').value),yards:Number($('tripYards').value),pars,si,format:$('tripFormat').value,games:Array.from(document.querySelectorAll('#tripGameOptions input:checked')).map(c=>c.value),roster:structuredClone(roster)};
    r.game_notes=$('tripNotes')?.value.trim()||'';r.game_options=$('tripAdvancedNet')?U.readSettings('tripAdvanced'):G.opts(old);
    r.ctp_front_hole=Number($('contestFront').value);
    r.ctp_back_hole=Number($('contestBack').value);
    r.longest_putt_hole=$('contestPutt').value===''?null:Number($('contestPutt').value);
    if(r.ctp_front_hole<1||r.ctp_front_hole>9||r.ctp_back_hole<10||r.ctp_back_hole>18||pars[r.ctp_front_hole-1]!==3||pars[r.ctp_back_hole-1]!==3)throw Error('Choose one par-3 contest hole on each nine.');
    r.wolf_variant=$('wolfVariant')?.value||'bestball';r.wolf_net=$('wolfNet')?.checked??true;r.wolf_points=[0,1,2].map(i=>Number($('wolfP'+i)?.value??i+1));
    if(r.wolf_points.some((p,i)=>!Number.isInteger(p)||p<1||p>20||(i&&p<r.wolf_points[i-1])))throw Error('Wolf points must be whole numbers 1–20, in increasing order.');
    if(r.games.includes('wolf')){
     r.format='fours';
     if(r.wolf_variant==='scramble'&&r.games.length>1){if(!window.confirm('Scramble Wolf uses only side scores. Turn off other games for this round?'))throw Error('Settings not changed.');r.games=['wolf'];}
    }
    if(!r.tee||!r.games.length)throw Error('Choose tees and at least one game.');
    if(r.format==='scramble'){r.games=r.games.filter(k=>['team','skins'].includes(k));if(!r.games.includes('team'))r.games.unshift('team');}
    r.championship_game=r.games.includes($('tripCup')?.value)?$('tripCup').value:null;r.teams=ryder?R.groups(ryder,old.id):r.roster.length===8?T.balance(r.roster,r):[];
    if(!ryder&&W.enabled(r)&&$('wolfOrder0_0')){
     const chosen=[0,1].map(g=>[0,1,2,3].map(i=>Number($('wolfOrder'+g+'_'+i).value)));
     if(chosen.some(t=>new Set(t).size!==4))throw Error('Choose each golfer exactly once in the tee order.');
     const same=(a,b)=>a.length===b.length&&a.every(id=>b.includes(id));
     if(r.teams.every((t,g)=>same(t,chosen[g])))r.teams=chosen;
    }
    const saved=await patch('golf_trip_rounds?id=eq.'+old.id,r);rounds=rounds.map(x=>x.id===saved.id?saved:x);mode='score';dirty=false;draw();
   });};
  }
  bindScore();bindContests();
 }
 function bindScore(){
  $('tripSetupBtn')?.addEventListener('click',()=>change(()=>{mode='setup';}));
  $('tripRosterInline')?.addEventListener('click',()=>navigate('#trip-players'));
  document.querySelectorAll('[data-wolf-group]').forEach(b=>b.onclick=()=>change(()=>{group=Number(b.dataset.wolfGroup);}));document.querySelectorAll('[data-entry-group]').forEach(b=>b.onclick=()=>change(()=>{entryGroup=Number(b.dataset.entryGroup);}));
  bindWolf();
  document.querySelectorAll('[data-trip-jump]').forEach(b=>b.onclick=()=>{const v=b.dataset.tripJump==='tripBoard'?'board':'score';RoundDeck.switchTo('tripRound',v,x=>roundPane=x,false);$(b.dataset.tripJump)?.scrollIntoView({behavior:'smooth',block:'start'});});
  document.querySelectorAll('[data-contest-jump]').forEach(b=>b.onclick=()=>{if(busy)return;if(contestDirty&&!window.confirm('Discard unsaved contest entry?'))return;contestDirty=false;contestKey=b.dataset.contestJump;drawContestForm();if($('tripContests'))$('tripContests').open=true;$('tripContests')?.scrollIntoView({behavior:'smooth',block:'start'});});
  const goto=h=>change(()=>{hole=h;mode='score';});
  $('tripPrev')?.addEventListener('click',()=>goto(hole-1));$('tripNext')?.addEventListener('click',()=>goto(hole+1));
  document.querySelectorAll('[data-trip-hole]').forEach(b=>b.onclick=()=>goto(Number(b.dataset.tripHole)));
  document.querySelectorAll('[data-adjust]').forEach(b=>b.onclick=()=>{const v=$('tripS'+b.dataset.slot);v.value=Math.min(30,Math.max(1,(v.value?Number(v.value):active().pars[hole-1])+Number(b.dataset.adjust)));dirty=true;RoundDeck.draft('tripRound',isDirty());});
  RoundDeck.bindFast($('tripScore'),()=>{dirty=true;RoundDeck.draft('tripRound',isDirty());});
  $('tripFinalize')?.addEventListener('click',()=>{const r=active();const missing=24-contestRows.filter(x=>x.round_id===r.id).length;if(!window.confirm(r.finalized?'Reopen round for score and contest edits?':'Finalize the round and lock scores and contests?'+(missing>0?' '+missing+' individual contest entries are not recorded. Unrecorded golfers will not qualify.':'')))return;write(async()=>{const saved=await patch('golf_trip_rounds?id=eq.'+r.id,{finalized:!r.finalized});rounds=rounds.map(x=>x.id===saved.id?saved:x);draw();});});
  const f=$('tripScoreForm');if(!f)return;f.oninput=()=>{dirty=true;RoundDeck.feedback('tripRound');RoundDeck.draft('tripRound',isDirty());};
  f.onsubmit=e=>{e.preventDefault();write(async()=>{
   const r=active(),h=hole,advance=e.submitter?.value==='1',changed=visibleEntries(r).map(p=>{
    const el=$('tripS'+p.id),stats=U.readStats(p.id);
    return {slot:p.id,value:el.value,original:el.dataset.original,version:el.dataset.version,stats};
   }).filter(p=>p.value!==p.original||p.stats.changed);
   if(!changed.length)throw Error('No changed scores or stats to save.');
   const payload=changed.map(p=>{
    const strokes=p.value===''?null:Number(p.value);
    if(strokes!=null&&(!Number.isInteger(strokes)||strokes<1||strokes>30))throw Error('Use whole-number scores from 1–30.');
    if(strokes==null&&Object.values(p.stats.vals).some(x=>x!=null)||p.stats.vals.putts!=null&&p.stats.vals.putts>strokes)throw Error('Enter strokes before stats; putts cannot exceed strokes.');
    return {...p,body:{strokes,...p.stats.vals}};
   });
   for(const p of payload){
    const path='/rest/v1/golf_trip_scores',where='?round_id=eq.'+r.id+'&slot=eq.'+p.slot+'&hole=eq.'+h+'&updated_at=eq.'+encodeURIComponent(p.version);
    const saved=p.version?await call(path+where,{method:'PATCH',body:p.body,prefer:'return=representation'}):await call(path,{method:'POST',body:{round_id:r.id,slot:p.slot,hole:h,...p.body},prefer:'return=representation'});
    if(saved?.length!==1)throw Error('Another scorer changed a cell. Refresh before retrying; earlier saved cells are retained.');
    scores=scores.filter(s=>!(s.round_id===r.id&&s.slot===p.slot&&s.hole===h)).concat(saved);
    const el=$('tripS'+p.slot);if(el){el.dataset.version=saved[0].updated_at??'';el.dataset.original=el.value;}for(const [field] of U.statFields){const stat=$('stat-'+p.slot+'-'+field);if(stat)stat.dataset.original=stat.value;}
   }
   dirty=false;if(advance&&h<18&&visibleEntries(r).every(p=>scores.some(s=>s.round_id===r.id&&s.slot===p.id&&s.hole===h&&s.strokes!=null)))hole++;drawScore();if(advance&&hole!==h)$('tripRoundDeck')?.scrollIntoView({block:'start'});
  });};
 }
 function bindWolf(){
  const choiceForm=$('wolfChoiceForm'),scoreForm=$('wolfScoreForm');
  async function saveWolf(r,payload,expectedVersion){
   const latest=await call('/rest/v1/golf_trip_wolf?round_id=eq.'+r.id+'&group_no=eq.'+group+'&hole=eq.'+hole);
   if((latest[0]?.updated_at??'')!==expectedVersion)throw Error('Another scorer changed this Wolf hole. Refresh to continue.');
   const path='/rest/v1/golf_trip_wolf';
   const saved=expectedVersion
    ?await call(path+'?round_id=eq.'+r.id+'&group_no=eq.'+group+'&hole=eq.'+hole+'&updated_at=eq.'+encodeURIComponent(expectedVersion),{method:'PATCH',body:payload,prefer:'return=representation'})
    :await call(path,{method:'POST',body:{round_id:r.id,group_no:group,hole,...payload},prefer:'return=representation'});
   if(saved.length!==1)throw Error('Wolf hole was not saved.');
   wolfRows=wolfRows.filter(x=>!(x.round_id===r.id&&x.group_no===group&&x.hole===hole)).concat(saved);dirty=false;drawScore();
  }
  if(choiceForm){
   choiceForm.oninput=()=>{dirty=true;RoundDeck.draft('tripRound',isDirty());};
   choiceForm.onsubmit=e=>{e.preventDefault();write(async()=>{
    const r=active(),d=currentWolf(r),value=$('wolfChoice').value;
    if(!value)throw Error('Select a Wolf decision first.');
    const choice=value.startsWith('p')?'partner':value,partner=choice==='partner'?Number(value.slice(1)):null;
    if(d?.choice===choice&&d?.partner===partner)throw Error('Decision is unchanged.');
    if(d&&(d.wolf_score!=null||d.pack_score!=null||W.evaluate(r,group,hole,d,roundScores()))&&!window.confirm('Correct this recorded decision? Wolf points will be recalculated.'))throw Error('Decision not changed.');
    await saveWolf(r,{choice,partner,wolf_score:null,pack_score:null},choiceForm.dataset.version);
   });};
  }
  if(scoreForm){
   scoreForm.oninput=()=>{dirty=true;RoundDeck.draft('tripRound',isDirty());};
   scoreForm.onsubmit=e=>{e.preventDefault();write(async()=>{
    const r=active(),d=currentWolf(r),wolf_score=Number($('wolfSideScore').value),pack_score=Number($('wolfPackScore').value);
    if(!d||![wolf_score,pack_score].every(x=>Number.isInteger(x)&&x>=1&&x<=30))throw Error('Enter two valid gross scores.');
    await saveWolf(r,{choice:d.choice,partner:d.partner,wolf_score,pack_score},scoreForm.dataset.version);
   });};
  }
 }
 function bind(){if(!me)return;bindBody();sync(!ready);}
 setInterval(()=>sync(),5000);
 return {html,bind};
})();

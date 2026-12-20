'use strict';
const GolfTrip=(()=>{
 const T=TripScoring, dates=['Thu, Jun 3 · Morning','Thu, Jun 3 · Afternoon','Fri, Jun 4 · Morning'];
 const formatNames={pairs:'2-person best ball',scramble:'4-person scramble',fours:'4-person team · 2 best net scores'};
 const games={net:'Individual net stroke play',team:'Team competition',stableford:'Net Stableford',skins:'Net skins (carryovers)'};
 let roster=[],rounds=[],scores=[],selected=1,hole=1,ready=false,busy=false,loading=false,owner=null,dirty=false,lastSync='',mode='score',err='';
 const nfmt=n=>n==null?'—':n>0?'+'+n:n===0?'E':String(n);
 const hfmt=n=>n<0?'+'+Math.abs(n):String(n);
 const isPage=()=>location.hash==='#trip';
 const active=()=>rounds.find(r=>r.id===selected);
 const roundScores=()=>scores.filter(s=>s.round_id===selected);
 const hasScores=r=>scores.some(s=>s.round_id===r.id&&s.strokes!=null);
 const memberKey=()=>me?.id??null;
 function reset(){roster=[];rounds=[];scores=[];ready=false;dirty=false;err='';lastSync='';mode='score';owner=memberKey();}
 async function sync(force=false){
  if(!isPage()||!me||loading||busy||(!force&&document.hidden))return;
  loading=true;const key=memberKey();
  try{
   const [a,b,c]=await Promise.all(['golf_trip_roster?id=eq.1','golf_trip_rounds?order=id','golf_trip_scores?select=round_id,slot,hole,strokes,updated_at&order=round_id,slot,hole'].map(x=>call('/rest/v1/'+x)));
   if(!isPage()||key!==memberKey())return;
   if(!a.length||b.length!==3)throw Error('Trip data is unavailable.');
   roster=a[0].roster;rounds=b;scores=c;ready=true;err='';lastSync=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});
   if(!$('tripBody')||force){if(!dirty){draw();}else updateLive();}
   else if(mode==='score'&&!dirty&&!$('tripScore')?.contains(document.activeElement)){drawScore();}else updateLive();
  }catch(e){if(key===memberKey()&&isPage()){err=e.message;if(!ready&&!dirty)draw();else updateLive();}}
  finally{loading=false;}
 }
 const header=()=>'<section class="trip-banner"><div class="eyebrow">GARAGE GOLF · SUMMER TRIP</div><h1>Northern Michigan 2027</h1><p>June 3–4 · 8 golfers · 54 holes</p></section>';
 function html(){
  if(owner!==memberKey())reset();
  return header()+(me?'<div id="tripBody">'+body()+'</div>':card('Golf trip','<p>Sign in with your league account to view the trip, teams and live scoring.</p><a class="button" href="#login">Sign in</a>'));
 }
 function body(){
  if(!ready)return card('Trip setup',err?'<p class="muted">'+esc(err)+'</p><button id="tripRefresh">Retry</button>':'<p class="muted">Loading trip…</p>');
  const r=active(), filled=roster.filter(p=>p.name&&Number.isFinite(p.index)).length;
  return '<div class="trip-top"><button class="secondary" id="tripRosterBtn">Players & handicaps ('+filled+'/8)</button><button class="secondary" id="tripRefresh">Refresh</button><span id="tripSync" class="muted" role="status">'+syncLabel()+'</span></div>'+
   '<div class="trip-rounds">'+rounds.map(x=>'<button type="button" class="trip-round '+(x.id===selected?'active':'')+'" data-trip-round="'+x.id+'"><small>'+dates[x.id-1]+'</small><b>'+esc(x.course)+'</b><span>'+esc(x.tee)+' · '+esc(formatNames[x.format])+'</span></button>').join('')+'</div>'+
   (mode==='roster'?rosterForm():mode==='setup'?setupForm(r):'<div id="tripScore">'+scoreView(r)+'</div><div id="tripBoard">'+board(r)+'</div>');
 }
 function syncLabel(){return err?'Refresh failed: '+esc(err):lastSync?'Live · synced '+esc(lastSync):'Connecting…';}
 function draw(){if(!$('tripBody')||!me)return;$('tripBody').innerHTML=body();bindBody();}
 function updateLive(){if($('tripSync'))$('tripSync').innerHTML=syncLabel();if($('tripBoard'))$('tripBoard').innerHTML=board(active());}
 function drawScore(){if(!$('tripScore'))return;$('tripScore').innerHTML=scoreView(active());bindScore();updateLive();}
 function rosterForm(){
  const rows=Array.from({length:8},(_,i)=>roster.find(p=>p.id===i+1)||{id:i+1,name:'',index:null});
  if(!me.is_admin)return card('Trip roster','<p class="muted">A league administrator manages trip handicaps. These are separate from simulator scoring.</p>'+rows.map(p=>'<div class="trip-player"><b>'+esc(p.name||'Open spot')+'</b><span>'+esc(p.index==null?'—':hfmt(p.index))+'</span></div>').join('')+'<button id="tripBack" class="secondary">Back to round</button>');
  return card('Players & trip handicaps','<p class="muted">Enter all eight names and the handicap index you want to use on this trip. Use negative numbers for plus handicaps (e.g. −2 for +2). These do not change GHIN or simulator handicaps.</p><form id="tripRosterForm"><div class="trip-roster-grid">'+rows.map(p=>'<div class="trip-roster-row"><label>Player '+p.id+'<input id="tripName'+p.id+'" maxlength="70" required value="'+esc(p.name)+'" list="tripNames"></label><label>Index<input id="tripIndex'+p.id+'" type="number" min="-10" max="54" step=".1" inputmode="decimal" required value="'+esc(p.index??'')+'"></label></div>').join('')+'</div><datalist id="tripNames">'+data.players.map(p=>'<option value="'+esc(p.name)+'">').join('')+'</datalist><p class="muted">Saving automatically generates balanced teams for all unplayed rounds. Once scoring starts, that round’s roster and teams are frozen.</p><div class="trip-actions"><button type="submit">Save roster & generate teams</button><button type="button" id="tripBack" class="secondary">Cancel</button></div></form>');
 }
 function setupForm(r){
  if(!me.is_admin||!r)return '';
  if(hasScores(r))return card('Round setup locked','<p>Scores have been entered. The teams and handicaps are frozen for fair scoring.</p><button id="tripBack" class="secondary">Back to round</button>');
  return card('Round setup · '+esc(r.course),'<form id="tripSetup"><div class="trip-grid"><label>Tees<input id="tripTee" required maxlength="30" value="'+esc(r.tee)+'"></label><label>Course rating<input id="tripRating" type="number" min="50" max="85" step=".1" required value="'+r.rating+'"></label><label>Slope<input id="tripSlope" type="number" min="55" max="155" required value="'+r.slope+'"></label><label>Yards<input id="tripYards" type="number" min="3000" max="8500" required value="'+r.yards+'"></label></div><p class="muted">Confirm these numbers against the current course scorecard. Hole handicap ranks must include 1–18 exactly once.</p><details><summary>Edit hole pars & stroke indexes</summary><div class="trip-hole-grid">'+r.pars.map((p,i)=>'<div><b>'+ (i+1)+'</b><label>Par<input id="tp'+i+'" type="number" min="3" max="6" required value="'+p+'"></label><label>Rank<input id="ti'+i+'" type="number" min="1" max="18" required value="'+r.si[i]+'"></label></div>').join('')+'</div></details><label>Team format<select id="tripFormat" '+(r.id===2?'disabled':'')+'><option value="pairs" '+(r.format==='pairs'?'selected':'')+'>2-person best ball</option><option value="fours" '+(r.format==='fours'?'selected':'')+'>4-person two best balls</option><option value="scramble" '+(r.format==='scramble'?'selected':'')+' '+(r.id!==2?'disabled':'')+'>4-person scramble</option></select></label><h3>Games</h3><div id="tripGameOptions">'+Object.entries(games).filter(([k])=>r.format!=='scramble'||['team','skins'].includes(k)).map(([k,v])=>'<label class="trip-check"><input type="checkbox" value="'+k+'" '+(r.games.includes(k)?'checked':'')+'> '+esc(v)+'</label>').join('')+'</div><p class="muted">Team generator evaluates every possible pairing or group of four. Scramble uses the 25/20/15/10% allowance; team best-ball uses 85% of course handicap. Individual net uses 100%.</p><div class="trip-actions"><button type="submit">Save & generate teams</button><button type="button" id="tripBack" class="secondary">Cancel</button></div></form>');
 }
 function teamList(r){
  return '<div class="trip-teams">'+r.teams.map((team,i)=>'<div class="trip-team"><h3>Team '+String.fromCharCode(65+i)+'</h3>'+team.map(id=>{const p=r.roster.find(x=>x.id===id);return '<div class="trip-player"><span>'+esc(p.name)+'</span><b>'+esc(hfmt(T.play(p,r)))+'</b></div>';}).join('')+'<small>'+ (r.format==='scramble'?'Scramble handicap: '+hfmt(T.round(T.scramble(team,r.roster,r))):'Combined course handicap: '+hfmt(T.round(T.sum(team.map(id=>T.course(r.roster.find(p=>p.id===id),r))))))+'</small></div>').join('')+'</div>';
 }
 const entries=r=>r.format==='scramble'?r.teams.map((_,i)=>({id:9+i,name:'Team '+String.fromCharCode(65+i)})):r.roster;
 function scoreView(r){
  if(!r)return '';
  const meta='<p class="muted">'+esc(r.tee)+' tees · '+r.yards.toLocaleString()+' yds · Par '+T.sum(r.pars)+' · '+r.rating+'/'+r.slope+'</p>'+(r.roster.length?'':'<p class="muted">Preloaded tee details: confirm with the course before play.</p>');
  const setup=me.is_admin&&!hasScores(r)?'<button id="tripSetupBtn" class="secondary">Round settings & teams</button>':'';
  if(!r.roster.length||!r.teams.length)return card(esc(r.course),meta+'<p>Set up the eight-player roster and generate balanced teams before entering scores.</p>'+setup+(me.is_admin?'<button id="tripRosterInline" class="secondary">Edit roster</button>':''));
  const source=roundScores();
  const holeStatus=r.pars.map((_,i)=>entries(r).filter(p=>source.some(s=>s.slot===p.id&&s.hole===i+1&&s.strokes!=null)).length);
  const controls='<div class="trip-hole-nav"><button type="button" id="tripPrev" class="secondary" '+(hole===1?'disabled':'')+'>← Prev</button><div><strong>Hole '+hole+'</strong><small>Par '+r.pars[hole-1]+' · HCP '+r.si[hole-1]+'</small></div><button type="button" id="tripNext" class="secondary" '+(hole===18?'disabled':'')+'>Next →</button></div><div class="trip-hole-strip">'+r.pars.map((_,i)=>'<button type="button" data-trip-hole="'+(i+1)+'" class="'+(hole===i+1?'active ':'')+(holeStatus[i]===entries(r).length?'done':'')+'">'+(i+1)+'</button>').join('')+'</div>';
  const inputRows=entries(r).map(p=>{
   const old=source.find(s=>s.slot===p.id&&s.hole===hole)?.strokes??'';
   return '<div class="trip-score-row"><label for="tripS'+p.id+'">'+esc(p.name)+'</label><button type="button" class="secondary trip-adjust" data-adjust="-1" data-slot="'+p.id+'" '+(r.finalized?'disabled':'')+'>−</button><input aria-label="'+esc(p.name)+' strokes" id="tripS'+p.id+'" type="number" inputmode="numeric" min="1" max="30" step="1" placeholder="—" data-original="'+old+'" value="'+old+'" '+(r.finalized?'disabled':'')+'><button type="button" class="secondary trip-adjust" data-adjust="1" data-slot="'+p.id+'" '+(r.finalized?'disabled':'')+'>+</button></div>';
  }).join('');
  const allComplete=holeStatus.every(x=>x===entries(r).length);
  return card(esc(r.course),meta+'<div class="trip-actions">'+setup+(me.is_admin&&(allComplete||r.finalized)?'<button id="tripFinalize" class="secondary">'+(r.finalized?'Reopen':'Finalize')+' round</button>':'')+'</div><details><summary>Teams & playing handicaps</summary>'+teamList(r)+'</details>')+
   card('Live scorecard',controls+'<form id="tripScoreForm">'+inputRows+(r.finalized?'<p class="muted">Round finalized.</p>':'<button type="submit" class="trip-save">Save hole '+hole+'</button><p class="muted">Enter gross strokes. Save only your group’s changed scores; others can enter theirs. Scoreboards refresh automatically.</p>')+'</form>');
 }
 function listTable(headers,rows){return '<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';}
 const order=(a,b)=>Number(b.holes===18)-Number(a.holes===18)||(a.toPar??Infinity)-(b.toPar??Infinity)||b.holes-a.holes||a.id-b.id;
 function board(r){
  if(!r?.roster.length||!r.teams.length)return '';
  const s=T.stats(r,roundScores()),scr=r.format==='scramble', parts=[];
  if(r.games.includes('team'))parts.push(card(scr?'Scramble leaderboard':'Team leaderboard',listTable((scr?['Team','Thru','Net vs par','Gross','Net total']:['Team','Thru','Net vs par','Net total']),s.teams.slice().sort(order).map(x=>scr?[x.name,x.holes+'/18',nfmt(x.toPar),x.grossTotal,x.total]:[x.name,x.holes+'/18',nfmt(x.toPar),x.total]))+'<p class="muted">'+(scr?'One gross score per team per hole; net uses the rounded team handicap.':r.format==='pairs'?'Best net ball of each pair; scores count when both members have entered the hole.':'Two lowest net scores of four; scores count when all four members have entered the hole.')+'</p>'));
  if(!scr&&r.games.includes('net'))parts.push(card('Individual leaderboard',listTable(['Player','Thru','Gross','Net vs par','Net'],s.individuals.slice().sort(order).map(x=>[x.name,x.holes+'/18',x.grossTotal,nfmt(x.toPar),x.total]))));
  if(!scr&&r.games.includes('stableford'))parts.push(card('Net Stableford',listTable(['Player','Thru','Points'],s.individuals.slice().sort((a,b)=>b.stableford-a.stableford).map(x=>[x.name,x.holes+'/18',x.stableford]))));
  if(r.games.includes('skins'))parts.push(card('Net skins',listTable([scr?'Team':'Player','Skins'],(scr?s.teams:s.individuals).slice().sort((a,b)=>b.skins-a.skins).map(x=>[x.name,x.skins]))+'<p class="muted">'+s.carry+' carried · '+s.pending+' holes pending complete group scores. Ties carry forward; unclaimed final carry is not awarded.</p>'));
  const rows=entries(r).map(p=>{const vals=r.pars.map((_,i)=>roundScores().find(s=>s.slot===p.id&&s.hole===i+1)?.strokes??null);return [p.name,...vals.map(v=>v??'—'),vals.some(v=>v!=null)?T.sum(vals.filter(v=>v!=null)):'—'];});
  parts.push(card('Full gross scorecard',listTable(['Player/team',...Array.from({length:18},(_,i)=>i+1),'Total'],rows)));
  return parts.join('');
 }
 function change(fn){if(dirty&&!window.confirm('Discard unsaved changes?'))return;dirty=false;fn();draw();}
 function setError(e){show(e.message||String(e),true);}
 async function write(fn){
  if(busy)return;busy=true;
  const focused=document.activeElement; if(focused?.tagName==='BUTTON')focused.disabled=true;
  try{await fn();dirty=false;show('Trip updated.');}catch(e){setError(e);}
  finally{busy=false;if(focused?.isConnected)focused.disabled=false;}
 }
 const patch=(path,body)=>call('/rest/v1/'+path,{method:'PATCH',body,prefer:'return=representation'}).then(rows=>{if(!rows?.length)throw Error('No changes saved. Check your access or refresh.');return rows[0];});
 function bindBody(){
  $('tripRefresh')?.addEventListener('click',()=>{if(dirty&&!window.confirm('Discard unsaved changes and refresh?'))return;dirty=false;sync(true);});
  $('tripRosterBtn')?.addEventListener('click',()=>change(()=>{mode='roster';}));
  $('tripBack')?.addEventListener('click',()=>change(()=>{mode='score';}));
  document.querySelectorAll('[data-trip-round]').forEach(b=>b.onclick=()=>change(()=>{selected=Number(b.dataset.tripRound);hole=1;mode='score';}));
  if($('tripRosterForm')){
   $('tripRosterForm').oninput=e=>{dirty=true;if(e.target.id.startsWith('tripName')){const p=data.players.find(x=>x.name===e.target.value);const h=data.outdoor?.find(x=>x.player_id===p?.id);const i=$('tripIndex'+e.target.id.slice(8));if(i&&i.value===''&&h)i.value=h.handicap_index;}};
   $('tripRosterForm').onsubmit=e=>{e.preventDefault();write(async()=>{
    const list=Array.from({length:8},(_,i)=>({id:i+1,name:$('tripName'+(i+1)).value.trim(),index:Number($('tripIndex'+(i+1)).value)}));
    if(list.some(p=>!p.name||!Number.isFinite(p.index))||new Set(list.map(p=>p.name.toLowerCase())).size!==8)throw Error('Enter eight distinct names and valid handicap indexes.');
    roster=(await patch('golf_trip_roster?id=eq.1',{roster:list})).roster;
    for(const old of rounds.slice()){if(hasScores(old)||old.finalized)continue;const saved=await patch('golf_trip_rounds?id=eq.'+old.id,{roster:structuredClone(roster),teams:T.balance(roster,old)});rounds=rounds.map(x=>x.id===saved.id?saved:x);}
    mode='score';dirty=false;draw();
   });};
  }
  if($('tripSetup')){
   $('tripSetup').oninput=()=>{dirty=true;};
   $('tripSetup').onsubmit=e=>{e.preventDefault();write(async()=>{
    const old=active(),pars=old.pars.map((_,i)=>Number($('tp'+i).value)),si=old.si.map((_,i)=>Number($('ti'+i).value));
    if(new Set(si).size!==18||si.some(x=>!Number.isInteger(x)||x<1||x>18))throw Error('Enter each handicap rank 1–18 exactly once.');
    const r={tee:$('tripTee').value.trim(),rating:Number($('tripRating').value),slope:Number($('tripSlope').value),yards:Number($('tripYards').value),pars,si,format:$('tripFormat').value,games:Array.from(document.querySelectorAll('#tripGameOptions input:checked')).map(c=>c.value),roster:structuredClone(roster)};
    if(!r.tee||!r.games.length)throw Error('Choose tees and at least one game.');
    if(r.format==='scramble'&&!r.games.includes('team'))r.games.unshift('team');
    r.teams=T.balance(r.roster,r);const saved=await patch('golf_trip_rounds?id=eq.'+old.id,r);rounds=rounds.map(x=>x.id===saved.id?saved:x);mode='score';dirty=false;draw();
   });};
  }
  bindScore();
 }
 function bindScore(){
  $('tripSetupBtn')?.addEventListener('click',()=>change(()=>{mode='setup';}));
  $('tripRosterInline')?.addEventListener('click',()=>change(()=>{mode='roster';}));
  const goto=h=>change(()=>{hole=h;mode='score';});
  $('tripPrev')?.addEventListener('click',()=>goto(hole-1));$('tripNext')?.addEventListener('click',()=>goto(hole+1));
  document.querySelectorAll('[data-trip-hole]').forEach(b=>b.onclick=()=>goto(Number(b.dataset.tripHole)));
  document.querySelectorAll('[data-adjust]').forEach(b=>b.onclick=()=>{const v=$('tripS'+b.dataset.slot);v.value=Math.min(30,Math.max(1,(v.value?Number(v.value):active().pars[hole-1])+Number(b.dataset.adjust)));dirty=true;});
  $('tripFinalize')?.addEventListener('click',()=>{const r=active();if(!window.confirm(r.finalized?'Reopen round for score edits?':'Finalize the round and lock scores?'))return;write(async()=>{const saved=await patch('golf_trip_rounds?id=eq.'+r.id,{finalized:!r.finalized});rounds=rounds.map(x=>x.id===saved.id?saved:x);draw();});});
  const f=$('tripScoreForm');if(!f)return;f.oninput=()=>{dirty=true;};
  f.onsubmit=e=>{e.preventDefault();write(async()=>{
   const r=active(),h=hole,changed=entries(r).map(p=>{const v=$('tripS'+p.id);return {slot:p.id,value:v.value,original:v.dataset.original};}).filter(p=>p.value!==p.original);
   if(!changed.length)throw Error('No changed scores to save.');
   // Protect concurrent changes by checking each changed cell against the latest server value.
   const latest=await call('/rest/v1/golf_trip_scores?round_id=eq.'+r.id+'&hole=eq.'+h);
   for(const p of changed){const cur=latest.find(x=>x.slot===p.slot)?.strokes??'';if(String(cur)!==p.original)throw Error('Another scorer changed this hole. Refresh before saving that score.');}
   const payload=changed.map(p=>({round_id:r.id,slot:p.slot,hole:h,strokes:p.value===''?null:Number(p.value)}));
   if(payload.some(x=>x.strokes!==null&&(!Number.isInteger(x.strokes)||x.strokes<1||x.strokes>30)))throw Error('Use a whole-number score from 1–30.');
   const saved=await call('/rest/v1/golf_trip_scores?on_conflict=round_id,slot,hole',{method:'POST',body:payload,prefer:'resolution=merge-duplicates,return=representation'});
   if(saved.length!==payload.length)throw Error('Not all scores were saved.');
   scores=scores.filter(s=>!saved.some(x=>s.round_id===x.round_id&&s.slot===x.slot&&s.hole===x.hole)).concat(saved);dirty=false;drawScore();
  });};
 }
 function bind(){if(!me)return;bindBody();sync(!ready);}
 setInterval(()=>sync(),5000);
 return {html,bind};
})();

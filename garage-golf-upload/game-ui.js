'use strict';
// Shared game library, calculators, and quick rounds. Uses league membership only
// for access; does not read or change simulator scores/handicaps.
const GameUI=(()=>{
 const G=GarageGames;
 const fmt=n=>n==null?'—':Number.isInteger(n)?String(n):Number(n).toFixed(2).replace(/0+$/,'').replace(/\.$/,'');
 const table=(headers,rows)=>'<div class="scroll"><table><thead><tr>'+headers.map(x=>'<th>'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+esc(x??'—')+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
 function settings(r,prefix='gg'){
  const o=G.opts(r);
  return '<div class="trip-grid"><label>Scoring for advanced games<select id="'+prefix+'Net"><option value="net" '+(o.net?'selected':'')+'>Net (playing handicap)</option><option value="gross" '+(!o.net?'selected':'')+'>Gross</option></select></label><label>Vegas / Daytona max points per hole<input id="'+prefix+'Cap" type="number" min="0" max="99" step="1" value="'+esc(o.vegas_cap)+'" required></label></div><label class="trip-check"><input id="'+prefix+'Flip" type="checkbox" '+(o.vegas_flip?'checked':'')+'> Vegas birdie flip</label><p class="muted">0 = no cap. Advanced games use net or gross as selected; quota always uses gross scores against a handicap-based target. Existing net stroke play, Stableford, skins and Wolf keep their own rules.</p>';
 }
 function readSettings(prefix='gg'){
  const cap=Number($(prefix+'Cap')?.value);
  if(!Number.isInteger(cap)||cap<0||cap>99)throw Error('Choose a whole-number points cap from 0 to 99.');
  return {net:$(prefix+'Net').value==='net',vegas_cap:cap,vegas_flip:$(prefix+'Flip').checked};
 }
 function options(keys,selected=[],n=8){
  return '<div class="gg-checklist">'+keys.filter(k=>G.catalog[k]?.sizes?.includes(n)).map(k=>{const g=G.catalog[k];return '<label class="gg-game-option"><input type="checkbox" value="'+k+'" '+(selected.includes(k)?'checked':'')+'><span><b>'+esc(g.name)+'</b><small>'+esc(g.desc)+'</small></span></label>';}).join('')+'</div>';
 }
 function boards(r,rows,keys){
  return keys.filter(k=>r.games.includes(k)&&G.compatible(r,k)).map(k=>{
   const g=G.catalog[k],results=G.calculate(r,rows,k);
   return card(esc(g.name),'<p class="muted">'+esc(g.rule)+'</p>'+results.map(result=>'<h3>'+esc(result.label)+'</h3>'+table(['Player / team','Thru',result.unit],result.rows.map(x=>[x.name,x.thru+'/'+r.pars.length,x.thru?fmt(x.points):'—']))+(result.detail.length?'<details><summary>Hole-by-hole results</summary>'+table(['Hole','Result'],result.detail.map(d=>[d.hole,d.text]))+'</details>':'')).join(''));
  }).join('');
 }
 function awards(r,rows){
  if(r.format==='scramble'||!r.roster.length)return '';
  const p=G.awards(r,rows);
  return card('Round stats & awards','<p class="muted">Birdies and worst hole come from gross scores. Other stats are optional; recorded-hole counts keep missing data distinct from zero.</p>'+table(['Player','Holes','Birdies','GIR','Fairways','Putts','3+ putts','Water','OB/lost','Trees','Worst hole'],p.map(x=>[x.name,x.holes,x.birdies,x.girRecorded?x.gir+'/'+x.girRecorded:'—',x.fairwaysRecorded?x.fairways+'/'+x.fairwaysRecorded:'—',x.puttRecorded?x.putts+' ('+x.puttRecorded+'h)':'—',x.puttRecorded?x.three:'—',rows.some(s=>s.slot===x.id&&s.water!=null)?x.water:'—',rows.some(s=>s.slot===x.id&&s.lost_balls!=null)?x.lost:'—',rows.some(s=>s.slot===x.id&&s.trees!=null)?x.trees:'—',x.meltdown==null?'—':(x.meltdown>0?'+':'')+x.meltdown])));
 }
 const statFields=[['putts','Putts'],['gir','GIR'],['fairway_hit','Fairway'],['bunkers','Bunkers'],['water','Water'],['lost_balls','Lost / OB'],['trees','Trees']];
 function statInputs(slot,row,par,disabled=false){
  return '<details class="gg-stats"><summary>Optional stats'+(statFields.some(([k])=>row?.[k]!=null)?' · recorded':'')+'</summary><div class="trip-grid">'+statFields.filter(([k])=>k!=='fairway_hit'||par>3).map(([k,label])=>{
   const v=row?.[k],id='stat-'+slot+'-'+k;
   if(k==='gir'||k==='fairway_hit')return '<label>'+label+'<select id="'+id+'" data-original="'+(v==null?'':String(v))+'" '+(disabled?'disabled':'')+'><option value="" '+(v==null?'selected':'')+'>Not tracked</option><option value="true" '+(v===true?'selected':'')+'>Yes</option><option value="false" '+(v===false?'selected':'')+'>No</option></select></label>';
   return '<label>'+label+'<input id="'+id+'" type="number" min="0" max="30" step="1" inputmode="numeric" placeholder="—" data-original="'+esc(v??'')+'" value="'+esc(v??'')+'" '+(disabled?'disabled':'')+'></label>';
  }).join('')+'</div></details>';
 }
 function readStats(slot){
  const vals={};let changed=false;
  for(const [k] of statFields){const el=$('stat-'+slot+'-'+k);if(!el)continue;let v=el.value;if(v!==el.dataset.original)changed=true;
   vals[k]=v===''?null:k==='gir'||k==='fairway_hit'?v==='true':Number(v);
   if(typeof vals[k]==='number'&&(!Number.isInteger(vals[k])||vals[k]<0||vals[k]>30))throw Error('Stats must be whole numbers 0–30.');
  }
  return {vals,changed};
 }
 const pickGroups=r=>G.groups(r);
 function rosterPreview(r){
  return '<div class="gg-groups">'+pickGroups(r).map((group,i)=>'<div class="trip-team"><h3>Group '+(i+1)+'</h3>'+group.map(id=>{const p=r.roster.find(x=>x.id===id);return '<div class="trip-player"><span>'+esc(p?.name)+'</span><b>'+esc(G.hc(r,id))+'</b></div>';}).join('')+'</div>').join('')+'</div>';
 }
 return {table,settings,readSettings,options,boards,awards,statInputs,readStats,statFields,rosterPreview};
})();
const GolfGamesHub=(()=>{
 const G=GarageGames,U=GameUI;let events=[],event=null,scores=[],lastOwner=null,busy=false,dirty=false,mode='library',filter='All',hole=1,group=0,count=4,loading=false,error='',lastSync='',lastPage='',selectedKeys=['net','skins'];
 const page=()=>location.hash.slice(1),active=()=>page()==='games'||/^game-[0-9a-f-]{36}$/.test(page()),eventId=()=>page().startsWith('game-')?page().slice(5):null;
 const cfg=()=>({...event,format:'fours'});
 const button=(txt,id)=>'<button class="secondary" id="'+id+'">'+txt+'</button>';
 function html(){
  if(lastOwner!==me?.id){events=[];event=null;scores=[];lastOwner=me?.id;dirty=false;mode='library';}
  if(lastPage!==page()){lastPage=page();group=0;hole=1;dirty=false;mode='library';error='';}
  return '<section class="trip-banner"><div class="eyebrow">GARAGE GOLF · PLAY ANYWHERE</div><h1>Golf games</h1><p>Pick your format. Bring the crew. Keep one scorecard.</p></section>'+(me?'<div id="ggHub">'+body()+'</div>':library()+card('Shared quick rounds',signInPrompt('Sign in to create and score a shared round with league members.')));
 }
 function library(){
  const types=['All','Individual','Pairs','Teams','Side game','Distance','Rules only'];
  return card('Games library','<p class="muted">Explore rules before teeing off. Automated games can be combined in a compatible trip or quick round; other rules are references only.</p><div class="gg-filters">'+types.map(t=>'<button class="'+(filter===t?'active':'secondary')+'" data-gg-filter="'+esc(t)+'">'+esc(t)+'</button>').join('')+'</div><div class="gg-library">'+Object.entries(G.catalog).filter(([k,g])=>filter==='All'||g.type===filter).map(([k,g])=>'<article class="gg-library-card"><small>'+esc(g.type)+' · '+(g.sizes?g.sizes.join(', ')+' players':'reference')+'</small><h3>'+esc(g.name)+'</h3><p>'+esc(g.desc)+'</p><details><summary>How to play</summary><p>'+esc(g.rule)+'</p></details><small>'+esc(G.quickKeys.includes(k)?'Quick round + trip':g.type==='Rules only'?'Rules reference':'Trip scoring')+'</small></article>').join('')+'</div>');
 }
 function list(){
  return card('Shared quick rounds','<div class="trip-actions"><button id="ggNew">New round</button><a class="button secondary" href="#trip">Northern Michigan trip</a><button id="ggRefresh" class="secondary">Refresh</button></div><p class="muted">Private to signed-in league members. Set up a separate 18-hole event without touching the simulator schedule.</p>'+(error?'<p class="notice error">'+esc(error)+'</p>':'')+(events.length?'<div class="gg-event-list">'+events.map(e=>'<a class="trip-round" href="#game-'+esc(e.id)+'"><small>'+esc(e.play_date)+' · '+esc(e.finalized?'Finalized':'Open')+'</small><b>'+esc(e.title)+'</b><span>'+esc(e.course)+' · '+e.roster.length+' golfers</span></a>').join('')+'</div>':'<p class="muted">'+(loading?'Loading rounds…':'No shared quick rounds yet.')+'</p>'));
 }
 function form(){
  return card('Create a shared 18-hole round','<form id="ggCreate"><div class="trip-grid"><label>Event name<input required id="ggTitle" maxlength="100" placeholder="Saturday game"></label><label>Course<input required id="ggCourse" maxlength="100" placeholder="Course name"></label><label>Date<input type="date" id="ggDate" required value="'+new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10)+'"></label><label>Golfers<select id="ggCount">'+[2,3,4,5,6,7,8].map(n=>'<option '+(n===count?'selected':'')+'>'+n+'</option>').join('')+'</select></label></div><div id="ggRoster">'+playerInputs(count)+'</div><h3>Scorecard</h3><p class="muted">Enter actual par and unique stroke index for all 18 holes. Default placeholders must be checked against the course. Enter each golfer’s agreed 18-hole playing handicap (not GHIN index).</p><details open><summary>Par & stroke index</summary><div class="trip-hole-grid">'+Array.from({length:18},(_,i)=>'<div><b>'+ (i+1)+'</b><label>Par<input id="ggPar'+i+'" type="number" min="3" max="6" value="4" required></label><label>Rank<input id="ggRank'+i+'" type="number" min="1" max="18" value="'+(i+1)+'" required></label></div>').join('')+'</div></details><label class="trip-check"><input type="checkbox" id="ggConfirmed" required> I confirmed the course scorecard and playing handicaps.</label><h3>Pick games</h3><div id="ggChoices">'+U.options(G.quickKeys,selectedKeys,count)+'</div>'+U.settings({})+'<p class="muted">Four or eight golfers unlock pair/team formats. Eight golfers are automatically balanced into two groups. The setup is fixed once created; start a new round if the setup changes.</p><button type="submit">Create round</button> <button type="button" class="secondary" id="ggCancel">Cancel</button></form>');
 }
 function playerInputs(n){return '<div class="trip-roster-grid">'+Array.from({length:n},(_,i)=>'<div class="trip-roster-row"><label>Player '+(i+1)+'<input id="ggPlayer'+i+'" maxlength="70" required list="ggNames" value="'+esc(i===0?me?.name||'':'')+'"></label><label>Playing HCP<input id="ggHcp'+i+'" type="number" min="-10" max="54" step="1" value="" required></label></div>').join('')+'</div><datalist id="ggNames">'+(data.players||[]).map(p=>'<option value="'+esc(p.name)+'">').join('')+'</datalist>';}
 function scoreEntry(){
  const r=cfg(),ids=r.teams[group]||r.teams[0]||[];
  return card('Enter hole scores','<div class="gg-filters">'+r.teams.map((g,i)=>'<button data-gg-group="'+i+'" class="'+(i===group?'active':'secondary')+'">Group '+(i+1)+'</button>').join('')+'</div><div class="trip-hole-nav"><button class="secondary" id="ggPrev" '+(hole===1?'disabled':'')+'>← Prev</button><div><strong>Hole '+hole+'</strong><small>Par '+r.pars[hole-1]+' · Rank '+r.si[hole-1]+'</small></div><button class="secondary" id="ggNext" '+(hole===18?'disabled':'')+'>Next →</button></div><div class="trip-hole-strip">'+r.pars.map((_,i)=>'<button data-gg-hole="'+(i+1)+'" class="'+(hole===i+1?'active ':'')+(ids.every(id=>scores.some(s=>s.slot===id&&s.hole===i+1&&s.strokes!=null))?'done':'')+'">'+(i+1)+'</button>').join('')+'</div><form id="ggScores">'+ids.map(id=>{const s=scores.find(x=>x.slot===id&&x.hole===hole);return '<div class="gg-score-cell"><div class="trip-score-row"><label for="ggStroke'+id+'">'+esc(r.roster.find(p=>p.id===id).name)+'</label><button type="button" class="secondary trip-adjust" data-gg-adjust="-1" data-slot="'+id+'" '+(r.finalized?'disabled':'')+'>−</button><input id="ggStroke'+id+'" type="number" min="1" max="30" step="1" value="'+esc(s?.strokes??'')+'" data-original="'+esc(s?.strokes??'')+'" data-version="'+esc(s?.updated_at??'')+'" inputmode="numeric" '+(r.finalized?'disabled':'')+'><button type="button" class="secondary trip-adjust" data-gg-adjust="1" data-slot="'+id+'" '+(r.finalized?'disabled':'')+'>+</button></div>'+U.statInputs(id,s,r.pars[hole-1],r.finalized)+'</div>';}).join('')+(r.finalized?'<p>Round finalized.</p>':'<button class="trip-save" type="submit">Save hole '+hole+'</button>')+'</form>');
 }
 function eventBody(){
  if(!event||event.id!==eventId())return card('Quick round',error?'<p class="notice error">'+esc(error)+'</p><button id="ggRefresh">Retry</button>':'<p>Loading round…</p>');
  const r=cfg(),finished=scores.filter(s=>s.strokes!=null).length,total=r.roster.length*18;
  return '<div class="trip-top"><a class="button secondary" href="#games">← Games</a>'+button('Refresh','ggRefresh')+'<span id="ggSync" role="status" class="muted">'+esc(lastSync)+'</span></div>'+card(esc(r.title),'<p>'+esc(r.course)+' · '+esc(r.play_date)+' · '+(r.finalized?'Finalized':'Live')+'</p><div class="gg-progress"><span style="width:'+Math.round(100*finished/total)+'%"></span></div><p class="muted">'+finished+'/'+total+' scores entered</p><p><b>Games:</b> '+r.games.map(k=>esc(G.catalog[k]?.name||k)).join(' · ')+'</p>'+U.rosterPreview(r)+((me.is_admin||me.id===r.owner_id)&&(finished===total||r.finalized)?button(r.finalized?'Reopen round':'Finalize round','ggFinalize'):'')+'<p class="muted">Share this private round by copying its link. All signed-in league members can score.</p>'+button('Copy round link','ggCopy'))+'<div id="ggScoreEntry">'+scoreEntry()+'</div><div id="ggBoards">'+U.boards(r,scores,r.games)+U.awards(r,scores)+'</div>';
 }
 function body(){return eventId()?eventBody():mode==='new'?form():list()+library();}
 function draw(){if(!$('ggHub'))return;$('ggHub').innerHTML=body();bind();}
 async function sync(force=false){
  if(!active()||!me||loading||busy||(!force&&(document.hidden||mode==='new')))return;
  loading=true;const id=eventId(),owner=me.id;
  try{
   if(id){const [e,s]=await Promise.all([call('/rest/v1/golf_game_events?id=eq.'+id),call('/rest/v1/golf_game_event_scores?event_id=eq.'+id+'&order=hole,slot')]);if(!active()||eventId()!==id||me?.id!==owner||busy)return;if(!e.length)throw Error('Round not found or unavailable.');event=e[0];scores=s;lastSync='Synced '+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'});}
   else{const e=await call('/rest/v1/golf_game_events?order=created_at.desc&limit=100');if(!active()||eventId()||me?.id!==owner||busy)return;events=e;}
   error='';if(!dirty&&mode!=='new'&&(force||!id||!$('ggScoreEntry')?.contains(document.activeElement)))draw();else if($('ggBoards')&&event){$('ggBoards').innerHTML=U.boards(cfg(),scores,event.games)+U.awards(cfg(),scores);if($('ggSync'))$('ggSync').textContent=lastSync;}
  }catch(e){error=e.message;if(!dirty&&mode!=='new')draw();}
  finally{loading=false;}
 }
 async function write(fn){if(busy)return;busy=true;try{await fn();show('Saved.');}catch(e){show(e.message,true);}finally{busy=false;}}
 function change(fn){if(busy)return;if(dirty&&!confirm('Discard unsaved scores?'))return;dirty=false;fn();draw();}
 function bind(){
  document.querySelectorAll('[data-gg-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.ggFilter;if(me)draw();else render();});
  if(!me)return;
  $('ggNew')?.addEventListener('click',()=>{mode='new';count=4;selectedKeys=['net','skins'];draw();});
  $('ggCancel')?.addEventListener('click',()=>{mode='library';draw();});
  $('ggRefresh')?.addEventListener('click',()=>{if(dirty&&!confirm('Discard unsaved scores?'))return;dirty=false;sync(true);});
  if($('ggCount'))$('ggCount').onchange=()=>{const old=Array.from({length:count},(_,i)=>[$('ggPlayer'+i).value,$('ggHcp'+i).value]);selectedKeys=[...document.querySelectorAll('#ggChoices input:checked')].map(x=>x.value);count=Number($('ggCount').value);$('ggRoster').innerHTML=playerInputs(count);old.slice(0,count).forEach(([n,h],i)=>{$('ggPlayer'+i).value=n;$('ggHcp'+i).value=h;});$('ggChoices').innerHTML=U.options(G.quickKeys,selectedKeys,count);};
  if($('ggCreate'))$('ggCreate').onsubmit=e=>{e.preventDefault();write(async()=>{
   const roster=Array.from({length:count},(_,i)=>({id:i+1,name:$('ggPlayer'+i).value.trim(),playing_handicap:Number($('ggHcp'+i).value)}));if(roster.some(p=>!p.name||!Number.isInteger(p.playing_handicap)||p.playing_handicap< -10||p.playing_handicap>54)||new Set(roster.map(p=>p.name.toLowerCase())).size!==count)throw Error('Use distinct names and valid playing handicaps.');
   const pars=Array.from({length:18},(_,i)=>Number($('ggPar'+i).value)),si=Array.from({length:18},(_,i)=>Number($('ggRank'+i).value));if(new Set(si).size!==18||si.some(n=>n<1||n>18||!Number.isInteger(n)))throw Error('Use handicap ranks 1–18 exactly once.');
   const games=[...document.querySelectorAll('#ggChoices input:checked')].map(x=>x.value);if(!games.length)throw Error('Select at least one game.');
   const payload={title:$('ggTitle').value.trim(),course:$('ggCourse').value.trim(),play_date:$('ggDate').value,owner_id:me.id,roster,teams:G.quickTeams(roster),pars,si,games,game_options:U.readSettings()};
   const rows=await call('/rest/v1/golf_game_events',{method:'POST',body:payload,prefer:'return=representation'});if(!rows?.length)throw Error('Round was not saved.');event=rows[0];scores=[];mode='library';group=0;hole=1;location.hash='game-'+event.id;});
  };
  document.querySelectorAll('[data-gg-group]').forEach(b=>b.onclick=()=>change(()=>group=Number(b.dataset.ggGroup)));
  document.querySelectorAll('[data-gg-hole]').forEach(b=>b.onclick=()=>change(()=>hole=Number(b.dataset.ggHole)));
  $('ggPrev')?.addEventListener('click',()=>change(()=>hole--));$('ggNext')?.addEventListener('click',()=>change(()=>hole++));
  document.querySelectorAll('[data-gg-adjust]').forEach(b=>b.onclick=()=>{let x=$('ggStroke'+b.dataset.slot);x.value=Math.max(1,Math.min(30,Number(x.value||event.pars[hole-1])+Number(b.dataset.ggAdjust)));dirty=true;});
  $('ggCopy')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.origin+'/#game-'+event.id);show('Round link copied.');}catch{show('Copy the address from your browser.',true);}});
  $('ggFinalize')?.addEventListener('click',()=>{if(!confirm(event.finalized?'Reopen this round?':'Finalize and lock the round?'))return;write(async()=>{const x=await call('/rest/v1/golf_game_events?id=eq.'+event.id,{method:'PATCH',body:{finalized:!event.finalized},prefer:'return=representation'});if(!x.length)throw Error('Round not updated.');event=x[0];draw();});});
  if($('ggScores')){$('ggScores').oninput=()=>{dirty=true;};$('ggScores').onsubmit=e=>{e.preventDefault();write(async()=>{
   const id=event.id,h=hole,patches=[];
   for(const slot of event.teams[group]){const el=$('ggStroke'+slot),stat=U.readStats(slot);if(el.value===el.dataset.original&&!stat.changed)continue;
    const strokes=el.value===''?null:Number(el.value);if(strokes!=null&&(!Number.isInteger(strokes)||strokes<1||strokes>30))throw Error('Enter a score 1–30.');if(strokes==null&&Object.values(stat.vals).some(x=>x!=null)||stat.vals.putts!=null&&stat.vals.putts>strokes)throw Error('Enter strokes before stats; putts cannot exceed strokes.');
    patches.push({slot,version:el.dataset.version,values:{strokes,...stat.vals}});
   }
   if(!patches.length)throw Error('No changed scores or stats.');
   // Each changed cell uses an exact version match, or a unique-key insert.
   for(const p of patches){const url='/rest/v1/golf_game_event_scores',where='?event_id=eq.'+id+'&slot=eq.'+p.slot+'&hole=eq.'+h+'&updated_at=eq.'+encodeURIComponent(p.version);
    const saved=p.version?await call(url+where,{method:'PATCH',body:p.values,prefer:'return=representation'}):await call(url,{method:'POST',body:{event_id:id,slot:p.slot,hole:h,...p.values},prefer:'return=representation'});
    if(saved?.length!==1)throw Error('Another scorer changed a cell. Refresh before retrying. Earlier saved cells are retained.');scores=scores.filter(s=>!(s.slot===p.slot&&s.hole===h)).concat(saved);
   }
   dirty=false;draw();
  });};}
 }
 function enter(){bind();if(me)sync(true);}
 setInterval(()=>sync(),5000);
 return {html,bind:enter};
})();

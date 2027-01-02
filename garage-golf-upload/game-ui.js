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
  const quick=!!r.game_options?.primary;
  return keys.filter(k=>r.games.includes(k)&&(quick||G.compatible(r,k))).map(k=>{
   const g=G.catalog[k],results=quick?QuickFormats.calculate(r,rows,k):G.calculate(r,rows,k);
   return card(esc(g.name),'<details class="rd-rules"><summary>Game rules</summary><p>'+esc(g.rule)+'</p></details>'+results.map(result=>'<h3 class="rd-board-label">'+esc(result.label)+'</h3>'+RoundDeck.ranked(result.rows,{unit:result.unit==='Inches'?'Distance':result.unit,total:['Inches','Yards'].includes(result.unit)?null:r.pars.length,thruLabel:['Inches','Yards'].includes(result.unit)?'Entries':'Holes',format:result.unit.includes('vs par')||result.unit.includes('Vs combined par')?RoundDeck.par:result.unit==='Inches'?v=>Math.floor(v/12)+'′ '+(v%12)+'″':RoundDeck.fmt,rank:!result.unit.includes('Holder')})+(result.detail.length?'<details><summary>Hole-by-hole results</summary>'+table(['Hole','Result'],result.detail.map(d=>[d.hole,d.text]))+'</details>':'')).join(''));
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
 const G=GarageGames,U=GameUI,Q=QuickFormats,T=TripScoring;let events=[],event=null,scores=[],lastOwner=null,busy=false,dirty=false,mode='library',filter='All',hole=1,group=0,count=4,loading=false,error='',lastSync='',lastPage='',selectedKeys=['net','skins'],selectedGame='net',template=null,pendingTemplate=null,roundPane='score';
 const page=()=>location.hash.slice(1),active=()=>page()==='games'||/^game-[0-9a-f-]{36}$/.test(page()),eventId=()=>page().startsWith('game-')?page().slice(5):null;
 const cfg=()=>({...event,format:'fours'});
 const button=(txt,id)=>'<button class="secondary" id="'+id+'">'+txt+'</button>';
 function html(){
  if(lastOwner!==me?.id){events=[];event=null;scores=[];lastOwner=me?.id;roundPane='score';dirty=false;mode='library';template=null;}
  if(lastPage!==page()){lastPage=page();roundPane='score';group=0;hole=1;dirty=false;mode='library';error='';template=null;}
  if(page()==='games'&&pendingTemplate&&me&&pendingTemplate.owner===me.id){template=pendingTemplate;pendingTemplate=null;selectedGame=template.game in G.catalog&&template.game!=='ryder'?template.game:'net';const sizes=G.catalog[selectedGame].sizes;count=sizes.find(n=>n>=template.players.length)||sizes.at(-1);mode='new';}
  return (eventId()?'':'<section class="trip-banner"><div class="eyebrow">GARAGE GOLF · PLAY ANYWHERE</div><h1>Golf games</h1><p>Pick your format. Bring the crew. Keep one scorecard.</p></section><div class="trip-actions"><a href="#personal-new" class="button">Start personal round</a><a href="#personal" class="button secondary">My rounds &amp; GPS</a></div>')+(me?'<div id="ggHub">'+body()+'</div>':library()+card('Shared quick rounds',signInPrompt('Sign in to create and score a shared round with league members.')));
 }
 function gameSelect(id){return '<select id="'+id+'">'+Object.entries(G.catalog).map(([k,g])=>'<option value="'+k+'" '+(selectedGame===k?'selected':'')+'>'+esc(g.name)+'</option>').join('')+'</select>';}
 function description(k){const g=G.catalog[k];return '<h3>'+esc(g.name)+'</h3><p>'+esc(g.desc)+'</p><p>'+esc(g.rule)+'</p><p class="muted">'+(k==='ryder'?'Trip-wide option':g.sizes.join(', ')+' golfers · '+esc(g.type))+'</p>';}
 function library(){
  return card('Choose a golf game','<label>Game format'+gameSelect('ggSelect')+'</label><div id="ggDescription">'+description(selectedGame)+'</div>'+(selectedGame==='ryder'?'<a class="button" href="#trip">Open Ryder Cup trip</a>':me?'<button id="ggStart">Set up '+esc(G.catalog[selectedGame].name)+'</button>':signInPrompt('Sign in to set up this game and share live scoring.'))+'<details><summary>Browse all game formats</summary><div class="gg-library">'+Object.entries(G.catalog).map(([k,g])=>'<article class="gg-library-card"><h3>'+esc(g.name)+'</h3><p>'+esc(g.desc)+'</p><p class="muted">'+esc(g.rule)+'</p><button class="secondary" data-gg-pick="'+k+'">Select game</button></article>').join('')+'</div></details>');
 }
 function list(){
  return card('Shared quick rounds','<div class="trip-actions"><button id="ggNew">New round</button><a class="button secondary" href="#groups">My groups</a><button id="ggRefresh" class="secondary">Refresh</button></div><p class="muted">Private to signed-in league members. Set up a separate 18-hole event without touching the simulator schedule.</p>'+(error?'<p class="notice error">'+esc(error)+'</p>':'')+(events.length?'<div class="gg-event-list">'+events.map(e=>'<a class="trip-round" href="#game-'+esc(e.id)+'"><small>'+esc(e.play_date)+' · '+esc(e.finalized?'Finalized':'Open')+'</small><b>'+esc(e.title)+'</b><span>'+esc(e.course)+' · '+e.roster.length+' golfers</span></a>').join('')+'</div>':'<p class="muted">'+(loading?'Loading rounds…':'No shared quick rounds yet.')+'</p>'));
 }
 function form(){
  const g=G.catalog[selectedGame];if(selectedGame==='ryder')return card('Ryder Cup','<a class="button" href="#trip">Open trip setup</a><button class="secondary" id="ggCancel">Cancel</button>');
  if(!g.sizes.includes(count))count=g.sizes.includes(4)?4:g.sizes[0];
  return card('Set up your game','<form id="ggCreate"><label>Game'+gameSelect('ggSetupGame')+'</label><div id="ggRules">'+description(selectedGame)+'</div><div class="trip-grid"><label>Event name<input required id="ggTitle" maxlength="100" value="'+esc(template?.title||g.name)+'"></label><label>Course<input required id="ggCourse" maxlength="100" placeholder="Course name" value="'+esc(template?.course||'')+'"></label><label>Date<input type="date" id="ggDate" required value="'+esc(template?.date||new Date(Date.now()-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10))+'"></label><label>Golfers<select id="ggCount">'+g.sizes.map(n=>'<option '+(n===count?'selected':'')+'>'+n+'</option>').join('')+'</select></label></div>'+ (typeof GolfPersonal!=='undefined'?'<label>Course scorecard preset<select id="ggCoursePreset"><option value="">Choose a course / enter manually</option>'+GolfPersonal.presets.map((p,i)=>'<option value="'+i+'">'+esc(p.course+' · '+p.tee)+'</option>').join('')+'</select></label><p class="muted">Select a tee to prefill rating, slope, pars and stroke indexes; verify against the course card.</p>':'')+'<label>Handicap entry<select id="ggHcpMode"><option value="index">Handicap Index (calculate playing handicap)</option><option value="playing">Agreed playing handicap (whole number)</option></select></label><div class="trip-grid" id="ggCourseHcp"><label>18-hole course rating<input id="ggRating" type="number" min="50" max="85" step=".1" placeholder="e.g. 71.4" required></label><label>Slope rating<input id="ggSlope" type="number" min="55" max="155" step="1" placeholder="e.g. 130" required></label></div><div id="ggRoster">'+playerInputs(count)+'</div><p class="muted">Negative index = plus handicap. We calculate course handicap as index × slope / 113 + rating − par, round to a playing handicap; team scramble/Chapman allowance is calculated separately. Quick games use house allowances, not official GHIN posting.</p><h3>Scorecard</h3><p class="muted">Check these placeholders against the actual 18-hole scorecard. Enter par and unique stroke ranks 1–18.</p><details class="gg-setup-step"><summary>Verify par & stroke index</summary><div class="trip-hole-grid">'+Array.from({length:18},(_,i)=>'<div><b>'+ (i+1)+'</b><label>Par<input id="ggPar'+i+'" type="number" min="3" max="6" value="4" required></label><label>Rank<input id="ggRank'+i+'" type="number" min="1" max="18" value="'+(i+1)+'" required></label></div>').join('')+'</div></details>'+U.settings({})+'<div id="ggPreview"></div><label class="trip-check"><input type="checkbox" id="ggConfirmed" required> I verified the course rating, pars, stroke indexes and house rules.</label><button type="submit">Start live scoring</button> <button type="button" class="secondary" id="ggCancel">Cancel</button></form>');
 }
 function playerInputs(n){return '<div class="trip-roster-grid">'+Array.from({length:n},(_,i)=>'<div class="trip-roster-row"><label>Player '+(i+1)+'<input id="ggPlayer'+i+'" maxlength="70" required list="ggNames" value="'+esc(template?.players[i]?.name||(i===0?me?.name||'':''))+'"></label><label>Handicap<input id="ggHcp'+i+'" type="number" min="-10" max="54" step=".1" value="'+esc(template?.players[i]?.index??'')+'" required></label></div>').join('')+'</div><datalist id="ggNames">'+(data.players||[]).map(p=>'<option value="'+esc(p.name)+'">').join('')+'</datalist>';}
 function draftRound(strict=false){
  const pars=Array.from({length:18},(_,i)=>Number($('ggPar'+i).value)),si=Array.from({length:18},(_,i)=>Number($('ggRank'+i).value)),index=$('ggHcpMode').value==='index',rating=Number($('ggRating').value),slope=Number($('ggSlope').value);
  if(index&&(!$('ggRating').value||!$('ggSlope').value||rating<50||rating>85||slope<55||slope>155))throw Error('Enter actual course rating and slope.');
  const roster=Array.from({length:count},(_,i)=>{const input=$('ggHcp'+i),v=Number(input.value),c=index?v*slope/113+rating-T.sum(pars):v;return {id:i+1,name:$('ggPlayer'+i).value.trim(),...(index?{index:v}:{}),course_handicap:c,playing_handicap:T.round(c),input_ok:input.value!==''&&(index||Number.isInteger(v))};});
  if(roster.some(p=>!p.name||!p.input_ok||!Number.isFinite(p.course_handicap)||p.playing_handicap< -10||p.playing_handicap>54)||new Set(roster.map(p=>p.name.toLowerCase())).size!==count)throw Error('Enter distinct names and valid handicaps. Calculated playing handicaps must be −10 to 54.');
  if(new Set(si).size!==18||si.some(n=>n<1||n>18||!Number.isInteger(n))||pars.some(p=>!Number.isInteger(p)||p<3||p>6))throw Error('Use valid pars and rank 1–18 exactly once.');
  roster.forEach(p=>delete p.input_ok);
  const r={roster,teams:G.quickTeams(roster),pars,si,games:[selectedGame],format:'fours',game_options:{...U.readSettings(),primary:selectedGame}};
  if(['team','chapman'].includes(selectedGame))r.game_options.shared_teams=Q.teamGroups(r,selectedGame);
  if(['ctp','drive','greenie'].includes(selectedGame)&&(selectedGame==='greenie'?!pars.includes(3):Q.targetHoles(r,selectedGame).length!==(selectedGame==='ctp'?2:1)))throw Error('Set appropriate par-3 or driving holes on your scorecard.');
  return r;
 }
 function preview(){if(!$('ggPreview'))return;try{const r=draftRound();$('ggPreview').innerHTML='<h3>Calculated handicaps & groups</h3>'+U.rosterPreview(r)+(['vegas','daytona','highlow','match','nassau','hammer','umbrella'].includes(selectedGame)?'<p>'+r.teams.map((g,i)=>'Group '+(i+1)+': '+G.pairs(r,g).map(t=>esc(Q.teamName(r,t))).join(' vs ')).join('<br>')+'</p>':'')+(Q.shared(r)?'<p>'+Q.sides(r).map(g=>esc(Q.teamName(r,g))+' · Team HCP '+Q.teamHcp(r,g,selectedGame)).join('<br>')+'</p>':'')+(['ctp','drive'].includes(selectedGame)?'<p>Contest holes: '+Q.targetHoles(r,selectedGame).join(', ')+'</p>':'');}catch(e){$('ggPreview').textContent=e.message;}}
 function extraInput(r,id,h,s){
  return Q.fields(r,id,h).map(f=>{if(f.key==='wolf'){const ids=r.teams.find(g=>g.includes(id));return '<label>Wolf choice · '+esc(scoreName(r,id))+'<select id="extra-'+id+'-wolf" data-original="'+esc(s?.extra?.wolf??'')+'" '+(r.finalized?'disabled':'')+'><option value="">Choose before play</option>'+[[0,'Lone Wolf'],[-1,'Blind Wolf'],...ids.filter(x=>x!==id).map(x=>[x,'Partner with '+scoreName(r,x)])].map(([v,label])=>'<option value="'+v+'" '+(s?.extra?.wolf===v?'selected':'')+'>'+esc(label)+'</option>').join('')+'</select></label>';}return '<label>'+esc(f.label)+'<input class="gg-extra" id="extra-'+id+'-'+f.key+'" type="number" min="'+f.min+'" max="'+f.max+'" step="1" data-original="'+esc(s?.extra?.[f.key]??'')+'" value="'+esc(s?.extra?.[f.key]??'')+'" '+(r.finalized?'disabled':'')+'></label>';}).join('');
 }
 function scoreGroups(r){return Q.shared(r)?[Q.slots(r)]:r.teams;}
 function scoreName(r,id){return Q.shared(r)?Q.teamName(r,Q.sides(r).find(g=>g[0]===id)):r.roster.find(p=>p.id===id).name;}
 function extraValues(r,id,h){
  const vals={},fields=Q.fields(r,id,h);let changed=false;
  for(const f of fields){const el=$('extra-'+id+'-'+f.key);if(!el)continue;const v=el.value===''?null:Number(el.value);if(v!=null&&(!Number.isInteger(v)||v<f.min||v>f.max))throw Error(f.label+' is invalid.');if(f.key==='stake'&&v!=null&&![1,2,4,8].includes(v))throw Error('Hammer value must be 1, 2, 4 or 8.');if(f.key==='wolf'&&v>0){const g=r.teams.find(t=>t.includes(id));if(v===id||!g.includes(v))throw Error('Choose a partner from the Wolf’s group, not the Wolf.');}if(el.value!==el.dataset.original)changed=true;vals[f.key]=v;}
  return {vals,changed};
 }
 function scoreEntry(){
  const r=cfg(),gg=scoreGroups(r),ids=gg[group]||gg[0]||[];
  return card('Enter hole scores','<div class="gg-filters">'+gg.map((g,i)=>'<button data-gg-group="'+i+'" class="'+(i===group?'active':'secondary')+'">Group '+(i+1)+'</button>').join('')+'</div><div class="trip-hole-nav"><button class="secondary" id="ggPrev" '+(hole===1?'disabled':'')+'>← Prev</button><div><strong>Hole '+hole+'</strong><small>Par '+r.pars[hole-1]+' · Rank '+r.si[hole-1]+'</small></div><button class="secondary" id="ggNext" '+(hole===18?'disabled':'')+'>Next →</button></div><div class="trip-hole-strip">'+r.pars.map((_,i)=>'<button data-gg-hole="'+(i+1)+'" class="'+(hole===i+1?'active ':'')+(ids.every(id=>scores.some(s=>s.slot===id&&s.hole===i+1&&s.strokes!=null&&Q.fields(r,id,i+1).every(f=>s.extra?.[f.key]!=null)&&(!Q.statRequired(Q.primary(r))||s[Q.statRequired(Q.primary(r))]!=null)))?'done':'')+'">'+(i+1)+'</button>').join('')+'</div><form id="ggScores">'+ids.map(id=>{const s=scores.find(x=>x.slot===id&&x.hole===hole);return '<div class="gg-score-cell"><div class="trip-score-row"><label for="ggStroke'+id+'">'+esc(scoreName(r,id))+(!Q.shared(r)&&['net','stableford','skins'].includes(Q.primary(r))?RoundDeck.strokesLabel(T.strokes(G.hc(r,id),r.si[hole-1]),'Net allowance'):'')+'</label><button type="button" class="secondary trip-adjust" data-gg-adjust="-1" data-slot="'+id+'" '+(r.finalized?'disabled':'')+'>−</button><input id="ggStroke'+id+'" type="number" min="1" max="30" step="1" value="'+esc(s?.strokes??'')+'" data-original="'+esc(s?.strokes??'')+'" data-version="'+esc(s?.updated_at??'')+'" inputmode="numeric" '+(r.finalized?'disabled':'')+'><button type="button" class="secondary trip-adjust" data-gg-adjust="1" data-slot="'+id+'" '+(r.finalized?'disabled':'')+'>+</button></div>'+RoundDeck.fast('ggStroke'+id,r.pars[hole-1],r.finalized)+(Q.shared(r)?'':U.statInputs(id,s,r.pars[hole-1],r.finalized).replace('<details class="gg-stats">',Q.statRequired(Q.primary(r))?'<details class="gg-stats" open>':'<details class="gg-stats">'))+extraInput(r,id,hole,s)+'</div>';}).join('')+(r.finalized?'<p>Round finalized.</p>':'<div class="gg-save-actions"><button class="secondary" type="submit">Save hole '+hole+'</button>'+(hole<18?'<button type="submit" name="advance" value="1">Save &amp; next</button>':'')+'</div>')+'</form>');
 }
 function grossCard(r){
  const rows=Q.slots(r).map(id=>{const cells=r.pars.map((_,i)=>scores.find(s=>s.slot===id&&s.hole===i+1)?.strokes??null),recorded=cells.filter(x=>x!=null);return [scoreName(r,id),recorded.length,...cells,recorded.length?T.sum(recorded):'—'];});
  return '<details class="card rd-full-card"><summary>Full gross scorecard</summary>'+U.table(['Player / team','Thru',...r.pars.map((_,i)=>i+1),'Total'],rows)+'</details>';
 }
 function gameBoards(r){return GolfFinish.recapButtons('ggRecap')+'<p class="rd-board-note">'+(r.finalized?'Final round results':'Live standings · provisional until finalized')+'</p>'+U.boards(r,scores,r.games)+(Q.shared(r)?'':'<details class="rd-stats-collapse"><summary>Round stats &amp; awards</summary>'+U.awards(r,scores)+'</details>')+grossCard(r);}
 function eventBody(){
  if(!event||event.id!==eventId())return card('Quick round',error?'<p class="notice error">'+esc(error)+'</p><button id="ggRefresh">Retry</button>':'<p>Loading round…</p>');
  const r=cfg(),finished=scores.filter(s=>s.strokes!=null).length,total=Q.slots(r).length*18;
  const details='<details class="card rd-round-details"><summary>Players, handicaps &amp; round options</summary><p><b>Games:</b> '+r.games.map(k=>esc(G.catalog[k]?.name||k)).join(' · ')+'</p>'+(Q.shared(r)?'<div class="trip-teams">'+Q.sides(r).map(g=>'<div class="trip-team"><b>'+esc(Q.teamName(r,g))+'</b><p>Team handicap '+Q.teamHcp(r,g,Q.primary(r))+'</p></div>').join('')+'</div>':U.rosterPreview(r))+((me.is_admin||me.id===r.owner_id)&&((finished===total&&Q.complete(r,scores))||r.finalized)?button(r.finalized?'Reopen round':'Finalize round','ggFinalize'):'')+(finished===total&&!Q.complete(r,scores)&&!r.finalized?'<p class="notice">Complete the game-specific inputs before finalizing.</p>':'')+'<p class="muted">Share this private round with signed-in league members.</p>'+button('Copy round link','ggCopy')+(['hammer','vegas','daytona','highlow','match','nassau','umbrella'].includes(Q.primary(r))?'<h3>Matchups</h3>'+r.teams.map((g,i)=>'<p>Group '+(i+1)+': '+G.pairs(r,g).map((t,j)=>'Side '+(j?'B':'A')+' · '+esc(Q.teamName(r,t))).join(' vs ')+'</p>').join(''):'')+'</details>';
  return '<div id="ggOffline">'+GolfOffline.panel('game-'+r.id)+'</div><div class="rd-round-tools"><a href="#games">← Games</a><button class="secondary" id="ggRefresh">Refresh</button><span id="ggSync" role="status" class="muted">'+esc(lastSync)+'</span></div><div id="ggRoundSummary">'+RoundDeck.summary({label:r.title,sub:r.course+' · '+r.games.map(k=>G.catalog[k]?.name||k).join(' · '),done:finished,total,final:r.finalized})+'</div>'+RoundDeck.workspace('ggRound',roundPane,'<div id="ggScoreEntry">'+scoreEntry()+'</div>'+details,'<div id="ggBoards">'+gameBoards(r)+'</div>'+GolfFinish.shareControls('game-'+r.id,!!me&&(me.is_admin||me.id===r.owner_id)&&!offlineMode),dirty,{key:'game:'+r.id,course:r.course,hole,par:r.pars[hole-1]});
 }
 function body(){return eventId()?eventBody():mode==='new'?form():list()+library();}
 function draw(){if(!$('ggHub'))return;$('ggHub').innerHTML=body();bind();}
 async function sync(force=false){
  if(!active()||!me||loading||busy||(!force&&(document.hidden||mode==='new')))return;
  loading=true;const id=eventId(),owner=me.id,previous=id?JSON.stringify([event,scores]):null;
  try{
   if(id){await GolfOffline.flush('game-'+id);const [e,s]=await Promise.all([call('/rest/v1/golf_game_events?id=eq.'+id),call('/rest/v1/golf_game_event_scores?event_id=eq.'+id+'&order=hole,slot')]);if(!active()||eventId()!==id||me?.id!==owner||busy)return;if(!e.length)throw Error('Round not found or unavailable.');event=e[0];scores=GolfOffline.overlay('game',s,'game-'+id);lastSync=(offlineMode||navigator.onLine===false?'Offline cache · ':'Synced ')+new Date().toLocaleTimeString([], {hour:'numeric',minute:'2-digit',second:'2-digit'});}
   else{const e=await call('/rest/v1/golf_game_events?order=created_at.desc&limit=100');if(!active()||eventId()||me?.id!==owner||busy)return;events=e;}
   error='';if($('ggOffline')){ $('ggOffline').innerHTML=GolfOffline.panel('game-'+id);GolfOffline.bind('game-'+id,()=>sync(true));}const updated=!id||previous!==JSON.stringify([event,scores]);if(!dirty&&mode!=='new'&&(force||updated)&&(!id||!$('ggScoreEntry')?.contains(document.activeElement))){const states=id&&$('ggRoundDeck')?Array.from($('ggRoundDeck').querySelectorAll('details')).map(d=>d.open):null;draw();if(states)$('ggRoundDeck')?.querySelectorAll('details').forEach((d,i)=>d.open=!!states[i]);}
   else if($('ggBoards')&&event){if(updated){if(RoundDeck.preserveDetails($('ggBoards'),gameBoards(cfg())))bindFinish();if($('ggRoundSummary'))$('ggRoundSummary').innerHTML=RoundDeck.summary({label:event.title,sub:event.course+' · '+event.games.map(k=>G.catalog[k]?.name||k).join(' · '),done:scores.filter(s=>s.strokes!=null).length,total:Q.slots(cfg()).length*18,final:event.finalized});}if($('ggSync'))$('ggSync').textContent=lastSync;RoundDeck.syncState('ggRound',GolfOffline.status('game-'+id)||lastSync||'Connecting…',!!GolfOffline.count('game-'+id));RoundDeck.draft('ggRound',dirty);}
  }catch(e){error=e.message;if($('ggSync')){$('ggSync').textContent='Refresh failed · '+e.message;RoundDeck.syncState('ggRound','Not synced',true);}else if(!dirty&&mode!=='new')draw();}
  finally{loading=false;}
 }
 async function write(fn){if(busy)return;busy=true;RoundDeck.lock('ggRound',true);try{const warning=await fn();if($('ggRoundDeck'))RoundDeck.feedback('ggRound',warning||GolfOffline.status('game-'+eventId())||'Saved to server',!!warning||!!GolfOffline.count('game-'+eventId()));else show(warning||'Saved.',!!warning);}catch(e){if($('ggRoundDeck'))RoundDeck.feedback('ggRound',e.message,true);else show(e.message,true);}finally{busy=false;RoundDeck.lock('ggRound',false);RoundDeck.draft('ggRound',dirty);}}
 function change(fn){if(busy)return;if(dirty&&!confirm('Discard unsaved scores?'))return;dirty=false;fn();draw();}
 function bindFinish(){if(!eventId()||!event||event.id!==eventId())return;GolfFinish.recapBind('ggRecap',()=>({kind:'game',round:cfg(),scores}));if($('watchControl')&&!$('watchControl').dataset.loaded){$('watchControl').dataset.loaded='1';GolfFinish.shareBind('game-'+event.id);}}
 function bind(){
  bindFinish();if(eventId())GolfOffline.bind('game-'+eventId(),()=>sync(true));RoundDeck.bind('ggRound',v=>{roundPane=v;},()=>!busy);RoundDeck.syncState('ggRound',GolfOffline.status('game-'+eventId())||(error?'Not synced':lastSync||'Connecting…'),!!error||!!GolfOffline.count('game-'+eventId()));
  document.querySelectorAll('[data-gg-filter]').forEach(b=>b.onclick=()=>{filter=b.dataset.ggFilter;if(me)draw();else render();});
  $('ggSelect')?.addEventListener('change',e=>{selectedGame=e.target.value;if(me)draw();else render();});
  document.querySelectorAll('[data-gg-pick]').forEach(b=>b.onclick=()=>{selectedGame=b.dataset.ggPick;if(me)draw();else render();});
  if(!me)return;
  $('ggStart')?.addEventListener('click',()=>{template=null;mode='new';draw();});
  $('ggNew')?.addEventListener('click',()=>{template=null;mode='new';count=4;draw();});
  $('ggCancel')?.addEventListener('click',()=>{template=null;mode='library';draw();});
  $('ggRefresh')?.addEventListener('click',()=>{if(dirty&&!confirm('Discard unsaved scores?'))return;dirty=false;sync(true);});
  if($('ggSetupGame'))$('ggSetupGame').onchange=()=>{const next=$('ggSetupGame').value;if(confirm('Change game and reset this setup?')){selectedGame=next;draw();}else $('ggSetupGame').value=selectedGame;};
  if($('ggCount'))$('ggCount').onchange=()=>{const old=Array.from({length:count},(_,i)=>[$('ggPlayer'+i).value,$('ggHcp'+i).value]);count=Number($('ggCount').value);$('ggRoster').innerHTML=playerInputs(count);old.slice(0,count).forEach(([n,h],i)=>{$('ggPlayer'+i).value=n;$('ggHcp'+i).value=h;});preview();};
  if($('ggCreate')){
   if($('ggCoursePreset'))$('ggCoursePreset').onchange=()=>{const v=$('ggCoursePreset').value;if(v==='')return;const p=GolfPersonal.presets[Number(v)];if(!p)return;$('ggCourse').value=p.course+' · '+p.tee;$('ggRating').value=p.rating;$('ggSlope').value=p.slope;for(let i=0;i<18;i++){$('ggPar'+i).value=p.pars[i];$('ggRank'+i).value=p.si[i];}$('ggConfirmed').checked=false;preview();};
   $('ggCreate').oninput=e=>{if(e.target.id==='ggHcpMode'){const v=$('ggHcpMode').value==='index';$('ggCourseHcp').hidden=!v;$('ggRating').required=v;$('ggSlope').required=v;}preview();};
   $('ggCreate').onsubmit=e=>{e.preventDefault();write(async()=>{
    const r=draftRound(true),{format,...fields}=r;
    const payload={...fields,title:$('ggTitle').value.trim(),course:$('ggCourse').value.trim(),play_date:$('ggDate').value,owner_id:me.id};
    const rows=await call('/rest/v1/golf_game_events',{method:'POST',body:payload,prefer:'return=representation'});if(!rows?.length)throw Error('Round was not saved.');event=rows[0];scores=[];mode='library';group=0;hole=1;let warning='';if(template?.outing_id){try{await GarageClub.linkOuting(template.outing_id,event.id);}catch(e){warning='Scorecard saved, but could not link it to the plan. Open it from Play.';}}template=null;location.hash='game-'+event.id;return warning;});
   };
  }
  document.querySelectorAll('[data-gg-group]').forEach(b=>b.onclick=()=>change(()=>group=Number(b.dataset.ggGroup)));
  document.querySelectorAll('[data-gg-hole]').forEach(b=>b.onclick=()=>change(()=>hole=Number(b.dataset.ggHole)));
  $('ggPrev')?.addEventListener('click',()=>change(()=>hole--));$('ggNext')?.addEventListener('click',()=>change(()=>hole++));
  document.querySelectorAll('[data-gg-adjust]').forEach(b=>b.onclick=()=>{let x=$('ggStroke'+b.dataset.slot);x.value=Math.max(1,Math.min(30,Number(x.value||event.pars[hole-1])+Number(b.dataset.ggAdjust)));dirty=true;RoundDeck.draft('ggRound',dirty);});
  RoundDeck.bindFast($('ggScoreEntry'),()=>{dirty=true;RoundDeck.draft('ggRound',dirty);});
  $('ggCopy')?.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(location.origin+'/#game-'+event.id);show('Round link copied.');}catch{show('Copy the address from your browser.',true);}});
  $('ggFinalize')?.addEventListener('click',()=>{if(GolfOffline.count('game-'+event.id))return show('Sync pending scores before finalizing.',true);if(!confirm(event.finalized?'Reopen this round?':'Finalize and lock the round?'))return;write(async()=>{const x=await call('/rest/v1/golf_game_events?id=eq.'+event.id,{method:'PATCH',body:{finalized:!event.finalized},prefer:'return=representation'});if(!x.length)throw Error('Round not updated.');event=x[0];draw();});});
  if($('ggScores')){$('ggScores').oninput=()=>{dirty=true;RoundDeck.feedback('ggRound');RoundDeck.draft('ggRound',dirty);};$('ggScores').onsubmit=e=>{e.preventDefault();write(async()=>{
   const id=event.id,h=hole,patches=[],advance=e.submitter?.value==='1';
   for(const slot of scoreGroups(cfg())[group]){const el=$('ggStroke'+slot),stat=U.readStats(slot),extra=extraValues(cfg(),slot,h);if(el.value===el.dataset.original&&!stat.changed&&!extra.changed)continue;
    const strokes=el.value===''?null:Number(el.value);if(strokes!=null&&(!Number.isInteger(strokes)||strokes<1||strokes>30))throw Error('Enter a score 1–30.');if(strokes==null&&[...Object.values(stat.vals),...Object.entries(extra.vals).filter(([key])=>!['wolf','stake','concede'].includes(key)).map(([,v])=>v)].some(x=>x!=null)||stat.vals.putts!=null&&stat.vals.putts>strokes)throw Error('Enter strokes before stats; putts cannot exceed strokes.');
    patches.push({slot,version:el.dataset.version,values:{strokes,...stat.vals,...(Q.primary(cfg())?{extra:extra.vals}:{})}});
   }
   if(!patches.length)throw Error('No changed scores or stats.');
   // Each changed cell uses an exact version match, or a unique-key insert.
   for(const p of patches){const saved=[await GolfOffline.save('game',{event_id:id,slot:p.slot,hole:h},p.version,p.values)];
    scores=scores.filter(s=>!(s.slot===p.slot&&s.hole===h)).concat(saved);
   }
   dirty=false;if(advance&&hole<18&&scoreGroups(cfg())[group].every(slot=>scores.some(s=>s.slot===slot&&s.hole===h&&s.strokes!=null&&Q.fields(cfg(),slot,h).every(f=>s.extra?.[f.key]!=null)&&(!Q.statRequired(Q.primary(cfg()))||s[Q.statRequired(Q.primary(cfg()))]!=null))))hole++;draw();if(advance&&hole!==h)$('ggRoundDeck')?.scrollIntoView({block:'start'});
  });};}
 }
 function enter(){bind();if(me)sync(true);}
 setInterval(()=>sync(),5000);
 function startTemplate(t){if(!me)return;pendingTemplate={...t,owner:me.id};location.hash='#games';}
 return {html,bind:enter,startTemplate};
})();

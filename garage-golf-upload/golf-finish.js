'use strict';
// Outdoor-only finishing utilities. All records are derived from existing scorecards.
const GolfFinish=(()=>{
 const T=typeof module!=='undefined'?require('./trip-scoring.js'):TripScoring;
 const G=typeof module!=='undefined'?require('./game-engine.js'):GarageGames;
 const Q=typeof module!=='undefined'?require('./quick-formats.js'):QuickFormats;
 const W=typeof module!=='undefined'?require('./wolf.js'):WolfGolf;
 const C=typeof module!=='undefined'?require('./contests.js'):TripContests;
 const R=typeof module!=='undefined'?require('./ryder.js'):TripRyder;
 const normalize=n=>String(n||'').trim().toLowerCase().replace(/\s+/g,' ');
 const confirmed=rows=>rows.filter(r=>!r._pending);
 const full=(r,rows,p)=>r.pars.every((_,i)=>rows.some(s=>s.slot===p.id&&s.hole===i+1&&s.strokes!=null));
 const gross=(r,rows,p)=>r.pars.reduce((n,_,i)=>n+rows.find(s=>s.slot===p.id&&s.hole===i+1).strokes,0);
 const net=(r,rows,p)=>gross(r,rows,p)- (Number.isFinite(p.playing_handicap)?G.hc(r,p.id):T.play(p,r));
 const individual=r=>r.format!=='scramble'&&!W.scramble(r)&&!Q.shared(r)&&r.game_options?.primary!=='shamble';
 const display=n=>n==null?'—':String(n);
 function awards(rounds,rows,contests,ryder){
  const final=rounds.filter(r=>r.finalized),all=final.flatMap(r=>{
   if(!individual(r))return [];
   const ss=confirmed(rows).filter(s=>s.round_id===r.id);
   return r.roster.filter(p=>full(r,ss,p)).map(p=>({name:p.name,course:r.course,gross:gross(r,ss,p),net:net(r,ss,p),holes:ss.filter(x=>x.slot===p.id&&x.strokes!=null),pars:r.pars}));
  });
  const award=(label,items,val,mode,fmt=display)=>{
   const v=items.map(x=>({x,v:val(x)})).filter(x=>Number.isFinite(x.v));
   if(!v.length)return null;const best=(mode==='min'?Math.min:Math.max)(...v.map(x=>x.v));
   return {label,names:[...new Set(v.filter(x=>x.v===best).map(x=>x.x.name))],value:fmt(best)};
  };
  const aggregated=new Map();
  for(const p of all){const k=normalize(p.name),v=aggregated.get(k)||{name:p.name,rounds:0,birdies:0,pars:0,putts:0,gir:0,trackedPutts:0,trackedGir:0,holes:0};v.rounds++;for(const h of p.holes){v.holes++;const d=h.strokes-p.pars[h.hole-1];v.birdies+=Number(d<0);v.pars+=Number(d<=0);if(h.putts!=null){v.putts+=h.putts;v.trackedPutts++;}if(h.gir!=null){v.gir+=Number(h.gir);v.trackedGir++;}}aggregated.set(k,v);}
  const eligible=[...aggregated.values()].filter(p=>p.rounds===final.filter(individual).length);
  const out=[award('Low gross round',all,x=>x.gross,'min'),award('Low net round',all,x=>x.net,'min'),award('Birdie machine',eligible,x=>x.birdies,'max'),award('Par machine',eligible,x=>x.pars,'max'),award('Putting wizard',eligible.filter(x=>x.trackedPutts===x.holes),x=>x.putts,'min'),award('Green hunter',eligible.filter(x=>x.trackedGir===x.holes),x=>x.gir,'max')].filter(Boolean);
  for(const r of final)for(const def of C.definitions(r)){const x=C.ranks(r,confirmed(contests),def);if(x.leaders.length)out.push({label:r.course+' · '+def.short,names:x.leaders.map(p=>p.name),value:C.fmt(x.leaders[0].result.distance_inches)});}
  if(ryder){const x=R.results(ryder,rounds,confirmed(rows));if(x?.valid&&x.complete&&final.length===rounds.length)out.unshift({label:'Ryder Cup champions',names:x.winning==null?ryder.names:[ryder.names[x.winning]],value:x.points.join(' – ')});}
  return out;
 }
 function compareRounds(rounds,rows,a,b){
  const result={a,b,gross:[0,0,0],net:[0,0,0],rounds:[]};
  if(!normalize(a)||normalize(a)===normalize(b))return result;
  for(const r of rounds.filter(r=>r.finalized&&individual(r))){
   const pa=r.roster.find(p=>normalize(p.name)===normalize(a)),pb=r.roster.find(p=>normalize(p.name)===normalize(b));
   if(!pa||!pb)continue;
   const ss=confirmed(rows).filter(s=>r.source==='game'?s.event_id===r.id:s.round_id===r.id);
   if(!full(r,ss,pa)||!full(r,ss,pb))continue;
   const ga=gross(r,ss,pa),gb=gross(r,ss,pb),na=net(r,ss,pa),nb=net(r,ss,pb);
   result.gross[ga<gb?0:ga>gb?1:2]++;result.net[na<nb?0:na>nb?1:2]++;
   result.rounds.push({course:r.course,date:r.play_date||'Northern Michigan trip',ga,gb,na,nb});
  }
  return result;
 }
 const awardHtml=(rounds,rows,contests,ryder)=>{
  const a=awards(rounds,rows,contests,ryder),n=rounds.filter(r=>r.finalized).length;
  return card('Trip trophy room','<p class="muted">'+(n===rounds.length?'Final awards':'Provisional trip awards · '+n+'/'+rounds.length+' rounds finalized')+'. Individual awards exclude shared-ball formats; putting and GIR require complete tracking across eligible rounds.</p>'+(a.length?'<div class="finish-awards">'+a.map(x=>'<article><span aria-hidden="true">🏆</span><small>'+esc(x.label)+'</small><b>'+esc(x.names.join(' / '))+'</b><strong>'+esc(x.value)+'</strong></article>').join('')+'</div>':'<p>Awards unlock as completed rounds are finalized.</p>'));
 };
 function scorecard(r,rows,trip=false,ryder=null){
  const ids=trip?r.format==='scramble'?r.teams.map((_,i)=>9+i):r.roster.map(p=>p.id):Q.slots(r);
  if(trip&&W.scramble(r))return '';
  const name=id=>trip?r.format==='scramble'?ryder?.names?.[id-9]||'Team '+String.fromCharCode(65+id-9):r.roster.find(p=>p.id===id)?.name:Q.shared(r)?Q.teamName(r,Q.sides(r).find(t=>t[0]===id)):r.roster.find(p=>p.id===id)?.name;
  return card('Gross scorecard',GameUI.table(['Player / team',...r.pars.map((_,i)=>i+1),'Total'],ids.map(id=>{const cells=r.pars.map((_,i)=>rows.find(s=>s.slot===id&&s.hole===i+1)?.strokes??null);return [name(id),...cells,cells.some(v=>v!=null)?T.sum(cells.filter(v=>v!=null)):'—'];})));
 }
 function tripBoard(r,rows,wolf,contests,ryder){
  if(!r.roster.length||!r.teams.length)return card(esc(r.course),'<p>Round setup is pending.</p>');
  const s=rows.filter(x=>x.round_id===r.id),st=T.stats(r,s);
  const rank=a=>RoundDeck.ranked(a.slice().sort((x,y)=>(x.toPar??Infinity)-(y.toPar??Infinity)||y.holes-x.holes).map(x=>({...x,points:x.toPar,thru:x.holes})),{unit:'Net vs par',format:RoundDeck.par});
  const wolfHtml=W.enabled(r)?W.stats(r,wolf.filter(x=>x.round_id===r.id),s).map(g=>card('Wolf · Group '+g.group,RoundDeck.ranked(g.players.map(p=>({...p,thru:g.complete})),{unit:'Points'}))).join(''):'';
  let html='<h2>'+esc(r.course)+'</h2><p class="muted">'+(r.finalized?'Final results':'Live standings · provisional')+'</p>'+wolfHtml;
  if(!W.scramble(r)){if(r.games.includes('team'))html+=card('Team standings',rank(st.teams.map(t=>({...t,name:r.format==='scramble'&&ryder?ryder.names[t.id]:t.name}))));
   if(r.games.includes('net'))html+=card('Individual net',rank(st.individuals));if(r.games.includes('stableford'))html+=card('Stableford',RoundDeck.ranked(st.individuals.slice().sort((a,b)=>b.stableford-a.stableford).map(x=>({...x,points:x.stableford,thru:x.holes}))));
   if(r.games.includes('skins'))html+=card('Skins',RoundDeck.ranked((r.format==='scramble'?st.teams:st.individuals).slice().sort((a,b)=>b.skins-a.skins).map(p=>({...p,points:p.skins,thru:18-st.pending})),{unit:'Skins'}));
   if(r.format!=='scramble')html+=GameUI.boards(r,s,G.additions);
   html+=scorecard(r,s,true,ryder);
  }
  return html+card('Side contests',GameUI.table(['Challenge','Leader','Distance'],C.definitions(r).map(d=>{const v=C.ranks(r,contests,d);return [d.short,v.leaders.map(x=>x.name).join(' / ')||'—',v.leaders.length?C.fmt(v.leaders[0].result.distance_inches):'—'];})));
 }
 function cupBoard(x){
  if(!x.ryder)return '';const a=R.results(x.ryder,x.rounds,x.scores),name=id=>x.rounds.flatMap(r=>r.roster).find(p=>p.id===id)?.name||'Player '+id;
  return RoundDeck.cup({names:x.ryder.names,points:a.points,projected:a.projected,remaining:a.remaining,total:R.total,status:a.complete?'Final':a.winning==null?'In progress':'Clinched',valid:a.valid,complete:a.complete,members:x.ryder.teams.map(t=>t.map(name).join(' · '))})+(a.valid?a.matches.map(m=>RoundDeck.match(m,x.ryder.names,name,'','')).join(''):'');
 }
 function report(x){
  if(x.kind==='game'){const r={...x.round,format:'fours'};return '<h2>'+esc(r.title)+'</h2><p>'+esc(r.course+' · '+r.play_date)+' · '+(r.finalized?'Final results':'Provisional results')+'</p>'+GameUI.boards(r,x.scores,r.games)+scorecard(r,x.scores)+(Q.shared(r)?'':GameUI.awards(r,x.scores));}
  if(x.kind==='personal'){return '<h2>'+esc(x.round.course)+'</h2><p>'+esc(x.round.play_date+' · '+x.round.tee+' · '+(x.round.status==='complete'?'Complete':'In progress'))+'</p>'+GameUI.table(['Hole','Par','Gross','Putts','Fairway','GIR'],x.scores.map(h=>[h.hole,x.round.pars[h.hole-x.round.start_hole],h.strokes,h.putts,h.fairway_result,h.gir==null?'—':h.gir?'Yes':'No']));}
  return '<h2>Northern Michigan · June 3–4, 2027</h2>'+cupBoard(x)+x.rounds.map(r=>tripBoard(r,x.scores,x.wolf,x.contests,x.ryder)).join('')+awardHtml(x.rounds,x.scores,x.contests,x.ryder);
 }
 // Print in place (no popup blockers); share text with native share sheet or clipboard.
 function recapButtons(id){return '<div class="finish-actions"><button class="secondary" id="'+id+'Print">Print / save PDF</button><button class="secondary" id="'+id+'Share">Share recap</button></div>';}
 function recapBind(id,get){
  const build=()=>{const x=get();if(x.scores.some(s=>s._pending)||x.wolf?.some(s=>s._pending)||x.contests?.some(s=>s._pending))throw Error('Sync pending scores before sharing.');return report(x);};
  $(id+'Print')?.addEventListener('click',()=>{try{let el=$('finishPrint');if(!el){el=document.createElement('section');el.id='finishPrint';document.body.append(el);}el.innerHTML='<h1>Garage Golf · Round recap</h1>'+build();el.querySelectorAll('details').forEach(d=>d.open=true);window.print();}catch(e){show(e.message,true);}});
  $(id+'Share')?.addEventListener('click',async()=>{try{const el=document.createElement('div');el.innerHTML=build();let text='GARAGE GOLF\n'+[...el.querySelectorAll('h2,h3,.rd-rank-row,.rd-match-main,.finish-awards article,.rd-cup-side')].map(n=>n.matches('h2,h3')?n.textContent:[...n.children].map(c=>c.textContent.trim()).filter(Boolean).join(' · ')).join('\n');text+='\n'+(get().kind==='game'?(get().round.finalized?'Final results':'Provisional results'):get().rounds?.every(r=>r.finalized)?'Final results':'Provisional results');if(!text.trim()||get().kind==='personal'){const x=get(),v=x.scores.filter(s=>s.strokes!=null);text='GARAGE GOLF · '+x.round.course+' · '+x.round.play_date+'\n'+v.length+' holes · '+T.sum(v.map(s=>s.strokes))+' strokes';}if(navigator.share)await navigator.share({title:'Garage Golf recap',text});else{await navigator.clipboard.writeText(text);show('Recap copied.');}}catch(e){if(e.name!=='AbortError')show(e.message,true);}});
 }
 function shareControls(scope,can){return can?'<details class="card finish-share" data-watch-scope="'+scope+'"><summary>Spectator link</summary><p>Enable a view-only link to share player names, scoring handicaps, scores and game results with anyone who has the link. No accounts, GHIN numbers, email or GPS are shared. Keep the link private; revoke it at any time.</p><div id="watchControl">Loading link…</div></details>':'';}
 async function shareBind(scope){
  const root=$('watchControl');if(!root||root.closest('[data-watch-scope]')?.dataset.watchScope!==scope)return;
  try{
   const rows=await call('/rest/v1/golf_watch_links?scope=eq.'+encodeURIComponent(scope));if(!root.isConnected)return;
   const link=rows[0];
   if(!link){root.innerHTML='<button id="watchEnable">Enable spectator link</button>';$('watchEnable').onclick=async()=>{if(!confirm('Enable this link and share this scorecard with anyone who receives it?'))return;try{await call('/rest/v1/golf_watch_links',{method:'POST',body:{scope},prefer:'return=representation'});shareBind(scope);}catch(e){show(e.message,true);}};}
   else{const url=location.origin+'/#watch-'+link.token;root.innerHTML='<a class="button secondary" href="#watch-'+esc(link.token)+'">Open spectator view</a><button class="secondary" id="watchCopy">Copy / share link</button><button class="secondary" id="watchRevoke">Revoke link</button>';$('watchCopy').onclick=async()=>{try{if(navigator.share)await navigator.share({title:'Garage Golf live leaderboard',url});else{await navigator.clipboard.writeText(url);show('Spectator link copied.');}}catch(e){if(e.name!=='AbortError')show(e.message,true);}};$('watchRevoke').onclick=async()=>{if(!confirm('Revoke this link? Friends will lose access.'))return;try{await call('/rest/v1/golf_watch_links?scope=eq.'+encodeURIComponent(scope),{method:'DELETE'});shareBind(scope);}catch(e){show(e.message,true);}};}
  }catch(e){if(root.isConnected)root.textContent='Spectator link unavailable: '+e.message;}
 }
 let watchBusy=false,watchTimer=null;
 function watchHtml(){return GarageShell.title('Live scoreboard','Spectator view · read only')+'<p id="watch-status" role="status">Connecting to live scores…</p><div id="watch-report"></div>';}
 async function watchRefresh(){if(watchBusy||!/^#watch-[0-9a-f-]{36}$/.test(location.hash))return;watchBusy=true;const token=location.hash.slice(7);try{const x=await call('/rest/v1/rpc/golf_watch_snapshot',{method:'POST',auth:false,body:{link_token:token}});if(location.hash!=='#watch-'+token||!$('watch-report'))return;if(!x){$('watch-report').innerHTML='';$('watch-status').textContent='This link is unavailable or has been revoked.';return;}const html=report(x);if($('watch-report').innerHTML!==html)RoundDeck.preserveDetails($('watch-report'),html);$('watch-status').textContent='Confirmed server scores · updated '+new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit',second:'2-digit'});}catch(e){if($('watch-status'))$('watch-status').textContent='Connection interrupted · displayed results may be stale.';}finally{watchBusy=false;}}
 function watchBind(){watchRefresh();if(!watchTimer)watchTimer=setInterval(()=>{if(!document.hidden)watchRefresh();},5000);}
 let hist=null,histOwner=null,histA='',histB='',histBusy=false;
 function historyHtml(){return GarageShell.title('Head-to-head','Compare completed outdoor rounds','profile')+(me?'<div id="finishHistory">'+(hist&&histOwner===me.id?historyBody():'<p>Loading completed scorecards…</p>')+'</div>':signInPrompt('Sign in to compare past rounds.'));}
 function leagueCompare(rows,a,b){const result={count:0,wins:[0,0,0],rows:[]};if(!a||!b||a===b)return result;for(const r of rows.filter(r=>r.player_id===a&&Number.isFinite(r.strokes))){const other=rows.find(x=>x.player_id===b&&x.week===r.week&&Number.isFinite(x.strokes));if(!other)continue;result.count++;result.wins[r.strokes<other.strokes?0:r.strokes>other.strokes?1:2]++;result.rows.push([r.week,r.strokes,other.strokes]);}result.rows.sort((x,y)=>y[0]-x[0]);return result;}
 function historyBody(){
  const names=[...new Map([...hist.rounds.filter(individual).flatMap(r=>r.roster),...data.players].map(p=>[normalize(p.name),p.name])).values()].sort((a,b)=>a.localeCompare(b));if(names.length<2)return '<p>Complete and finalize shared outdoor rounds to build head-to-head history.</p>';
  if(!names.includes(histA))histA=names[0];if(!names.includes(histB)||histB===histA)histB=names.find(n=>n!==histA);
  const v=compareRounds(hist.rounds,hist.rows,histA,histB),a=data.players.find(p=>normalize(p.name)===normalize(histA)),b=data.players.find(p=>normalize(p.name)===normalize(histB)),league=leagueCompare(data.rounds,a?.id,b?.id),opt=x=>names.map(n=>'<option '+(n===x?'selected':'')+'>'+esc(n)+'</option>').join('');
  return '<div class="finish-filters"><label>Golfer A<select id="histA">'+opt(histA)+'</select></label><label>Golfer B<select id="histB">'+opt(histB)+'</select></label></div>'+card('Head-to-head · '+v.rounds.length+' rounds',GameUI.table(['Record',histA,histB,'Ties'],[['Gross wins',...v.gross],['Net wins',...v.net]])+'<p class="muted">Only finalized, full individual scorecards played together. Latest 100 shared games and all three trip rounds. Names match exactly (ignoring capitalization and spacing). Net compares round playing handicaps; game points and shared-ball rounds are excluded.</p>')+(v.rounds.length?card('Round history',GameUI.table(['Course','Date','A gross','B gross','A net','B net'],v.rounds.map(r=>[r.course,r.date,r.ga,r.gb,r.na,r.nb]))):'<p>No comparable completed rounds yet.</p>')+card('Simulator league · gross head-to-head',GameUI.table(['Same-week rounds',histA,histB,'Ties'],[[league.count,...league.wins]])+'<p class="muted">Compares submitted scores on the same scheduled week. League scoring and standings are unchanged; corrections may update the record.</p>'+(league.count?GameUI.table(['Week','A gross','B gross'],league.rows):'<p>No shared league weeks yet.</p>'));
 }
 function historyFilters(){['histA','histB'].forEach(id=>{$(id)?.addEventListener('change',()=>{if(id==='histA')histA=$(id).value;else histB=$(id).value;$('finishHistory').innerHTML=historyBody();historyFilters();});});}
 async function historyBind(){if(!me||histBusy)return;historyFilters();histBusy=true;const o=me.id;try{const [tr,ts,ge]=await Promise.all([call('/rest/v1/golf_trip_rounds?finalized=eq.true'),call('/rest/v1/golf_trip_scores?limit=1000'),call('/rest/v1/golf_game_events?finalized=eq.true&order=play_date.desc&limit=100')]);const gs=[];for(let i=0;i<ge.length;i+=5){const ids=ge.slice(i,i+5).map(r=>r.id).join(',');gs.push(...await call('/rest/v1/golf_game_event_scores?event_id=in.('+ids+')&limit=1000'));}if(me?.id!==o||!$('finishHistory'))return;histOwner=o;hist={rounds:[...tr,...ge.map(r=>({...r,source:'game',format:'fours'}))],rows:[...ts,...gs]};$('finishHistory').innerHTML=historyBody();historyFilters();}catch(e){if($('finishHistory'))$('finishHistory').textContent=e.message;}finally{histBusy=false;}}
 function offlineHome(){return '<h1>Offline scorecards</h1><p>Open a saved round. Reconnect to create games, finalize and share results.</p>'+(typeof TimbersOffline!=='undefined'&&TimbersOffline.ready()?'<a class="button" href="#timbers">THE TIMBERS CUP · Downloaded scorecards</a>':'')+['dream','pineview','nightmare'].map(v=>'<a class="button secondary" href="#trip-'+v+'">'+esc('Trip · '+v)+'</a>').join('')+GolfOffline.cachedRoutes().map(r=>'<a class="button secondary" href="#'+esc(r.route)+'">'+esc(r.title)+'</a>').join('');}
 return {awards,compareRounds,leagueCompare,awardHtml,report,recapButtons,recapBind,shareControls,shareBind,watchHtml,watchBind,historyHtml,historyBind,offlineHome};
})();
if(typeof module!=='undefined')module.exports=GolfFinish;

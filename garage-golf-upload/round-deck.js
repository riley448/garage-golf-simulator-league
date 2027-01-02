'use strict';
// Round-only visual layer. The existing scoring engines remain the source of all results.
const RoundDeck=(()=>{
 const text=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const get=id=>typeof $==='function'?$(id):document.getElementById(id);
 const fmt=v=>v==null?'—':Number.isInteger(v)?String(v):Number(v.toFixed(2)).toString();
 const par=v=>v==null?'—':v===0?'E':v>0?'+'+fmt(v):fmt(v);
 function toolbar(prefix,view,dirty=false,gps=null){
  return '<div class="rd-toolbar" id="'+prefix+'Switch"><div class="'+(gps?'rd-gps-tools':'rd-standard-tools')+'"><div class="rd-tabs" role="tablist" aria-label="Round workspace">'+['score','board'].map(v=>'<button type="button" id="'+prefix+'Tab-'+v+'" role="tab" aria-controls="'+prefix+'Pane-'+v+'" aria-selected="'+(view===v)+'" tabindex="'+(view===v?'0':'-1')+'" data-rd-tab="'+v+'">'+(v==='score'?'Score entry':'Leaderboard')+'</button>').join('')+'</div>'+(gps&&typeof CourseGPS!=='undefined'?'<div id="'+prefix+'GPS">'+CourseGPS.button(gps,'GPS')+'</div>':'')+'</div><div class="rd-state"><span id="'+prefix+'Draft" class="'+(dirty?'rd-unsaved':'')+'" role="status">'+(dirty?'Unsaved changes · board shows saved scores':'Swipe or tap to switch')+'</span><span id="'+prefix+'SyncState" class="rd-sync-state"></span></div><p id="'+prefix+'Feedback" class="rd-feedback" role="status" hidden></p></div>';
 }
 function workspace(prefix,view,score,board,dirty=false,gps=null){
  return '<div class="rd-workspace" id="'+prefix+'Deck">'+toolbar(prefix,view,dirty,gps)+'<div id="'+prefix+'Pane-score" class="rd-pane" role="tabpanel" aria-labelledby="'+prefix+'Tab-score" '+(view==='score'?'':'hidden')+'>'+score+'</div><div id="'+prefix+'Pane-board" class="rd-pane" role="tabpanel" aria-labelledby="'+prefix+'Tab-board" '+(view==='board'?'':'hidden')+'>'+board+'</div></div>';
 }
 function draft(prefix,dirty){const el=get(prefix+'Draft');if(el){const label=dirty?'Unsaved changes · board shows saved scores':'Swipe or tap to switch';if(el.textContent!==label)el.textContent=label;el.classList.toggle('rd-unsaved',dirty);}}
 function syncState(prefix,label,stale=false){const el=get(prefix+'SyncState');if(el){if(el.textContent!==label)el.textContent=label;el.classList.toggle('rd-stale',stale);}}
 function feedback(prefix,message='',error=false){const el=get(prefix+'Feedback');if(el){el.textContent=message;el.hidden=!message;el.classList.toggle('rd-failed',error);}}
 function lock(prefix,busy){const root=get(prefix+'Deck');if(!root)return;root.setAttribute('aria-busy',String(busy));const pane=get(prefix+'Pane-score');if(pane)pane.inert=busy;for(const v of ['score','board'])get(prefix+'Tab-'+v)?.setAttribute('aria-disabled',String(busy));if(busy)feedback(prefix,'Saving…');}
 function switchTo(prefix,view,onChange,scroll=true,focus=false){const root=get(prefix+'Deck');if(!root||!['score','board'].includes(view))return;
  for(const v of ['score','board']){const tab=get(prefix+'Tab-'+v),pane=get(prefix+'Pane-'+v);tab.setAttribute('aria-selected',String(v===view));tab.tabIndex=v===view?0:-1;pane.hidden=v!==view;}
  onChange(view);if(focus)get(prefix+'Tab-'+view)?.focus({preventScroll:true});if(scroll)root.scrollIntoView({block:'start',behavior:'auto'});
 }
 function bind(prefix,onChange,canSwitch=()=>true){const root=get(prefix+'Deck');if(!root||root.dataset.rdBound)return;root.dataset.rdBound='1';let start=null;
  const view=()=>get(prefix+'Tab-board')?.getAttribute('aria-selected')==='true'?'board':'score';
  const choose=(v,scroll,focus)=>{if(canSwitch()&&v!==view())switchTo(prefix,v,onChange,scroll,focus);};
  root.querySelectorAll('[data-rd-tab]').forEach(btn=>{btn.onclick=()=>choose(btn.dataset.rdTab,true);btn.onkeydown=e=>{let to={ArrowLeft:'score',ArrowRight:'board',Home:'score',End:'board'}[e.key];if(to){e.preventDefault();choose(to,false,true);}};});
  // Do not intercept horizontal scorecards, number controls or any other editing gestures.
  root.addEventListener('touchstart',e=>{if(e.touches.length!==1||e.target.closest('input,select,textarea,button,a,summary,.scroll,.table-wrap,.trip-hole-strip,.rd-no-swipe')){start=null;return;}const t=e.touches[0];start={x:t.clientX,y:t.clientY};},{passive:true});
  root.addEventListener('touchend',e=>{if(!start||!e.changedTouches.length){start=null;return;}const t=e.changedTouches[0],dx=t.clientX-start.x,dy=t.clientY-start.y;start=null;if(Math.abs(dx)>75&&Math.abs(dx)>Math.abs(dy)*1.7)choose(dx<0?'board':'score',true);},{passive:true});
  root.addEventListener('touchcancel',()=>{start=null;},{passive:true});
 }
 function fast(id,p,locked=false){if(locked)return '';return '<div class="rd-quick" aria-label="Quick strokes">'+[['Birdie',p-1],['Par',p],['Bogey',p+1],['Double',p+2]].map(([s,v])=>'<button type="button" class="secondary" data-rd-score="'+text(id)+'" data-rd-value="'+v+'" aria-label="'+s+', '+v+' strokes">'+s+'</button>').join('')+'</div>';}
 function bindFast(root,onChange){if(!root)return;root.querySelectorAll('[data-rd-score]').forEach(b=>b.onclick=()=>{const el=get(b.dataset.rdScore);if(!el||el.disabled)return;el.value=b.dataset.rdValue;onChange();});}
 function strokesLabel(amount,context='Net allowance'){return '<small class="rd-handicap">'+text(context)+' · '+(amount>0?amount+' stroke'+(amount===1?'':'s')+' received':amount<0?Math.abs(amount)+' given':'No strokes')+'</small>';}
 function summary({label,sub,done,total,final=false}){let ratio=total>0?Math.max(0,Math.min(100,100*done/total)):0;return '<div class="rd-round-head"><div class="rd-head-top"><div><h2>'+text(label)+'</h2><p>'+text(sub)+'</p></div><span class="rd-live-chip">'+(final?'Final':done?'In play':'Ready')+'</span></div><div class="rd-round-progress"><div class="rd-progress-track"><i style="width:'+ratio+'%"></i></div><small>'+text(done)+' / '+text(total)+' scores</small></div></div>';}
 // Ranking simply presents sorted engine results. An unscored or nonqualifying row is not ranked.
 function ranked(rows,{unit='Points',total=18,format=fmt,detail=null,rank=true,thruLabel='Holes'}={}){
  rows=rows.slice().sort((a,b)=>Number(Number.isFinite(b.points)&&b.thru>0)-Number(Number.isFinite(a.points)&&a.thru>0));let place=0,previous=null,shown=0;
  return '<div class="rd-ranking"><div class="rd-rank-head"><span>Player / team</span><span>'+text(thruLabel)+'</span><span>'+text(unit)+'</span></div>'+rows.map((r,i)=>{const has=Number.isFinite(r.points)&&Number(r.thru)>0;let position='—';if(has){shown++;if(previous!==r.points)place=shown;position=rank?(rows.filter(x=>Number(x.thru)>0&&x.points===r.points).length>1?'T':'')+String(place):'—';previous=r.points;}
   return '<div class="rd-rank-row '+(has&&rank&&place===1?'rd-leading':'')+'"><div class="rd-rank-player">'+(rank?'<span class="rd-position" aria-label="'+(has?'Rank '+position:'Unranked')+'">'+position+'</span>':'')+'<div><b>'+text(r.name)+'</b>'+(detail?'<small>'+text(detail(r))+'</small>':'')+'</div></div><span class="rd-rank-thru">'+text(r.thru||'—')+(r.thru&&total?' / '+total:'')+'</span><strong>'+text(has?format(r.points):'—')+'</strong></div>';}).join('')+'</div>';
 }
 function cup({names,points,projected,remaining,total,status,valid,complete,members}){
  if(!valid)return '<div class="rd-cup"><h3>Ryder Cup</h3><p class="rd-cup-message">Round setup does not match the cup. Results are withheld until corrected.</p></div>';
  const half=total/2,goal=half+.5,needed=points.map(p=>Math.max(0,goal-p)),pct=n=>Math.max(0,Math.min(100,100*n/total));
  const side=(i)=>'<div class="rd-cup-side side-'+i+'"><span class="rd-team-mark" aria-hidden="true">'+(i===0?'A':'B')+'</span><div><b>'+text(names[i])+'</b><small>'+text(members?.[i]||'')+'</small></div><strong>'+fmt(points[i])+'</strong><small class="rd-need">'+(complete?'Final points':needed[i]===0?'Clinched':needed[i]>remaining?'Cannot clinch outright':fmt(needed[i])+' to win')+'</small></div>';
  const finalBar='<div class="rd-cup-track" role="img" aria-label="'+text(names[0]+' '+points[0]+' points, '+names[1]+' '+points[1]+' points, '+remaining+' undecided')+'"><span class="rd-green" style="width:'+pct(points[0])+'%"></span><span class="rd-open" style="width:'+pct(remaining)+'%"></span><span class="rd-gold" style="width:'+pct(points[1])+'%"></span></div>';
  return '<div class="rd-cup"><div class="rd-cup-top"><span>Ryder Cup</span><span>'+text(status)+'</span></div>'+side(0)+side(1)+finalBar+'<div class="rd-cup-caption"><span>'+fmt(remaining)+' points undecided</span><strong>'+fmt(goal)+' wins</strong></div>'+(!complete?'<div class="rd-projection"><span>Projected points <small>Current leads only; unstarted matches excluded</small></span><b>'+fmt(projected[0])+' – '+fmt(projected[1])+'</b></div>':'')+'</div>';
 }
 function match(m,names,players,link,detail){
  const side=(v,i)=>'<span class="rd-match-team '+(m.thru&&m.winner===i?'rd-match-winner':'')+'"><i aria-hidden="true" class="rd-team-dot side-'+i+'"></i>'+text(v.map(players).join(' / '))+'</span>';
  const positions=Array.from({length:18},(_,i)=>{const d=m.detail.find(d=>d[0]===i+1),tag=d?.[3];return '<i class="'+(tag==='A'?'a':tag==='B'?'b':tag==='Halved'?'tie':'pending')+'" title="Hole '+(i+1)+': '+(tag==='A'?text(names[0])+' won':tag==='B'?text(names[1])+' won':tag==='Halved'?'Halved':'Not decided')+'"></i>';}).join('');
  return '<article class="rd-match"><div class="rd-match-meta"><small>'+text(m.kind==='fourball'?'Best ball':m.kind==='scramble'?'Scramble':'Singles')+' · '+m.weight+' pt</small><small>'+text(m.closed?'Final':m.thru?'Thru '+m.thru:'Not started')+'</small></div><div class="rd-match-main">'+side(m.a,0)+'<div class="rd-match-result '+(m.winner===0?'green':m.winner===1?'gold':'')+'"><strong>'+text(m.status)+'</strong><small>'+text(m.thru&&m.winner!==null?names[m.winner]:'')+'</small></div>'+side(m.b,1)+'</div><div class="rd-hole-result" aria-label="Hole results">'+positions+'</div>'+(link||'')+detail+'</article>';
 }
 function preserveDetails(el,html){if(!el||el.innerHTML===html)return false;const states=Array.from(el.querySelectorAll('details')).map(d=>d.open),scrolls=Array.from(el.querySelectorAll('.scroll')).map(d=>d.scrollLeft);el.innerHTML=html;el.querySelectorAll('details').forEach((d,i)=>d.open=!!states[i]);el.querySelectorAll('.scroll').forEach((d,i)=>d.scrollLeft=scrolls[i]||0);return true;}
 return {toolbar,workspace,bind,draft,syncState,feedback,lock,switchTo,fast,bindFast,strokesLabel,summary,ranked,cup,match,preserveDetails,fmt,par};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=RoundDeck;

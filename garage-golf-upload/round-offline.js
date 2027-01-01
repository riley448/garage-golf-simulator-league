'use strict';
// Durable, account-scoped queue. No cached credentials; every replay uses current server auth.
const GolfOffline=(()=>{
 const tables={
  game:{table:'golf_game_event_scores',keys:['event_id','slot','hole']},
  trip:{table:'golf_trip_scores',keys:['round_id','slot','hole']},
  wolf:{table:'golf_trip_wolf',keys:['round_id','group_no','hole']},
  contest:{table:'golf_trip_contest_results',keys:['round_id','contest','slot']}
 };
 const prefix='gg-shared-pending-v1:',cachePrefix='gg-round-cache-v1:';
 const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d;}catch{return d;}};
 const write=(k,v)=>{localStorage.setItem(k,JSON.stringify(v));};
 const owner=()=>typeof me!=='undefined'?me?.id:null;
 const id=(kind,keys)=>kind+':'+tables[kind].keys.map(k=>keys[k]).join(':');
 const scope=(kind,keys)=>kind==='game'?'game-'+keys.event_id:'trip';
 const keyFor=o=>prefix+o;
 const pending=o=>read(keyFor(o),{});
 const canonical=v=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):Array.isArray(v)?v.map(canonical):v;
 const same=(row,body)=>!!row&&Object.entries(body).every(([k,v])=>JSON.stringify(canonical(row[k]??null))===JSON.stringify(canonical(v??null)));
 const transient=e=>!e.status||e.status>=500||[401,408,429].includes(e.status);
 const where=e=>'/rest/v1/'+tables[e.kind].table+'?'+tables[e.kind].keys.map(k=>k+'=eq.'+encodeURIComponent(e.keys[k])).join('&');
 let running=null;
 async function transmit(e,o){
  if(owner()!==o||!session||!sessionReady)throw Error('Reconnect and sign in to sync.');
  const p=where(e);let record;
  try{
   const rows=e.base?await call(p+'&updated_at=eq.'+encodeURIComponent(e.base),{method:'PATCH',body:e.body,prefer:'return=representation'}):await call('/rest/v1/'+tables[e.kind].table,{method:'POST',body:{...e.keys,...e.body},prefer:'return=representation'});
   record=rows?.[0];
  }catch(x){if(x.status!==409)throw x;}
  if(!record){const rows=await call(p);if(same(rows[0],e.body))record=rows[0];else{const x=Error('Another scorer changed this entry. Your local copy is retained.');x.status=409;throw x;}}
  // Update the cached score rows as well so a restart before the next poll sees confirmed scores.
  const okey=cachePrefix+o+':',base='/rest/v1/'+tables[e.kind].table+'?';
  try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(okey+base))continue;const rows=read(k,null);if(!Array.isArray(rows))continue;if(e.kind==='game'&&!k.includes('event_id=eq.'+e.keys.event_id+'&'))continue;write(k,rows.filter(r=>id(e.kind,r)!==e.id).concat(record));}}catch{}
  return record;
 }
 async function withLock(fn){
  if(typeof navigator!=='undefined'&&navigator.locks?.request)return navigator.locks.request('gg-shared-score-queue',fn);
  const prior=running;let release;const turn=new Promise(r=>release=r);running=turn;if(prior)await prior;try{return await fn();}finally{release();if(running===turn)running=null;}
 }
 function remember(e,o){const q=pending(o);q[e.id]=e;write(keyFor(o),q);}
 function remove(e,o){const q=pending(o);if(q[e.id]?.nonce===e.nonce){delete q[e.id];write(keyFor(o),q);}}
 function marker(e){return {...e.keys,...e.body,updated_at:e.base||'',_pending:true};}
 async function save(kind,keys,base,body){
  const o=owner();if(!o)throw Error('Sign in before scoring.');
  return withLock(async()=>{
   if(owner()!==o)throw Error('Account changed.');
   const k=id(kind,keys),old=pending(o)[k],e={kind,keys,base:old?old.base:base||'',body,id:k,scope:scope(kind,keys),nonce:Date.now()+'-'+Math.random(),error:old?.error||''};
   remember(e,o); // Must succeed before advancing. Never report saved if device storage failed.
   if(old?.error)return marker(e);
   try{const row=await transmit(e,o);remove(e,o);return row;}catch(x){
    if(!transient(x)){e.error=x.message;remember(e,o);}
    return marker(e);
   }
  });
 }
 async function flush(target){
  const o=owner();if(!o||!session||!sessionReady||typeof navigator!=='undefined'&&navigator.onLine===false)return;
  return withLock(async()=>{
   for(const e of Object.values(pending(o)).filter(e=>!target||e.scope===target)){
    if(owner()!==o||e.error)continue;
    try{await transmit(e,o);remove(e,o);}catch(x){if(transient(x))break;e.error=x.message;remember(e,o);}
   }
  });
 }
 function overlay(kind,rows,target){
  let a=rows.slice();for(const e of Object.values(pending(owner())).filter(e=>e.kind===kind&&(!target||e.scope===target))){a=a.filter(r=>id(kind,r)!==e.id);a.push(marker(e));}return a;
 }
 const entries=target=>Object.values(pending(owner())).filter(e=>!target||e.scope===target);
 const count=target=>entries(target).length;
 const status=target=>{const a=entries(target);return a.length?a.length+' pending on this device'+(a.some(e=>e.error)?' · review required':' · waiting for connection'):'';};
 function panel(target){
  const a=entries(target);return '<div class="offline-panel" data-offline-scope="'+target+'">'+(a.length?'<strong>'+a.length+' local update'+(a.length===1?'':'s')+' not on the live server</strong><p>Standings on this screen include your pending entries. Spectators see confirmed scores only. Keep this device until sync completes.</p>'+a.filter(e=>e.error).map(e=>'<div class="offline-conflict"><b>'+esc(e.kind+' · '+Object.values(e.keys).slice(1).join(' / '))+'</b><p>'+esc(e.error)+'</p><small>Local values: '+esc(JSON.stringify(e.body))+'</small><button type="button" class="secondary" data-offline-drop="'+esc(e.id)+'">Discard this local copy</button></div>').join('')+'<button type="button" class="secondary" data-offline-retry>Retry sync</button>':'<small>Offline ready after this round loads. Saved scores sync when connected.</small>')+'</div>';
 }
 function bind(target,refresh){
  const root=document.querySelector('[data-offline-scope="'+target+'"]');if(!root)return;
  root.querySelector('[data-offline-retry]')?.addEventListener('click',async()=>{await flush(target);refresh();});
  for(const b of root.querySelectorAll('[data-offline-drop]'))b.onclick=async()=>{if(!confirm('Discard just this unsynced local entry? The server score will be retained.'))return;await withLock(()=>{const o=owner(),q=pending(o);delete q[b.dataset.offlineDrop];write(keyFor(o),q);});refresh();};
 }
 // Cache only explicit outdoor round reads; never cache credentials, account records or league data.
 const cacheable=p=>/^\/rest\/v1\/(golf_trip_(roster\?id=eq\.1|rounds\?order=id|scores\?order=|wolf\?order=|contest_results\?order=)|golf_game_events\?id=eq\.[0-9a-f-]{36}$|golf_game_event_scores\?event_id=eq\.[0-9a-f-]{36}&order=|golf_personal_rounds\?id=eq\.[0-9a-f-]{36}$|golf_personal_holes\?round_id=eq\.[0-9a-f-]{36}&order=hole$)/.test(p);
 function cache(p,value){if(!owner()||!cacheable(p))return;try{write(cachePrefix+owner()+':'+p,value);}catch{}}
 function cached(p){if(!owner()||!cacheable(p))return undefined;return read(cachePrefix+owner()+':'+p,undefined);}
 function identity(p){if(p){try{write('gg-offline-owner-v1',{id:p.id,name:p.name});}catch{}}else{try{const o=read('gg-offline-owner-v1',null);if(o&&typeof TimbersOffline!=='undefined')try{TimbersOffline.clearSnapshot(o.id);}catch{}localStorage.removeItem('gg-offline-owner-v1');if(o)for(let i=localStorage.length-1;i>=0;i--){const k=localStorage.key(i);if(k?.startsWith(cachePrefix+o.id+':'))localStorage.removeItem(k);}}catch{}}}
 const lastIdentity=()=>read('gg-offline-owner-v1',null);
 function cachedRoutes(){const o=owner(),a=[];try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(cachePrefix+o+':'))continue;const m=k.match(/golf_(game_events|personal_rounds)\?id=eq\.([0-9a-f-]{36})$/);if(m){const r=read(k,[])[0];if(r)a.push({route:(m[1]==='game_events'?'game-':'personal-round-')+m[2],title:r.title||r.course});}}}catch{}return a;}
 const allowedRoute=p=>p==='timbers'||/^game-[0-9a-f-]{36}$|^trip-(dream|pineview|nightmare)$|^personal-round-[0-9a-f-]{36}$/.test(p);
 return {save,flush,overlay,count,status,panel,bind,cache,cached,identity,lastIdentity,allowedRoute,cachedRoutes,same,entries,marker,transmit};
})();
if(typeof module!=='undefined')module.exports=GolfOffline;

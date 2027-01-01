'use strict';
// Timbers Cup: account-scoped, local-first journal. Only server-authorized members
// may sync. A complete snapshot and pending edits survive reload/airplane mode.
const TimbersOffline=(()=>{
 const prefix='gg-timbers-offline-v1:',R='/rest/v1/';
 const tables={score:{name:'timbers_scores',keys:['round_no','group_no','hole_no'],list:'scores'},bonus:{name:'timbers_bonuses',keys:['round_no','kind'],list:'bonuses'}};
 const empty=()=>({snapshot:null,pending:{}}),clone=x=>JSON.parse(JSON.stringify(x));
 const current=()=>typeof me==='undefined'?null:me?.id??null;
 const storageKey=o=>prefix+o;
 function read(o=current()){if(o==null)return empty();try{const v=JSON.parse(localStorage.getItem(storageKey(o))||'null');return v&&typeof v.pending==='object'?v:empty();}catch{return empty()}}
 function persist(o,v){if(o==null)throw Error('Sign in before scoring.');try{localStorage.setItem(storageKey(o),JSON.stringify(v));}catch{throw Error('Device storage is unavailable or full. This score was NOT saved. Free space or reconnect before continuing.');}}
 const canonical=x=>x&&typeof x==='object'?(Array.isArray(x)?x.map(canonical):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]))):x;
 const equals=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
 const same=(row,body)=>!!row&&Object.entries(body).every(([k,v])=>equals(row[k],v));
 const id=(kind,keys)=>kind+':'+tables[kind].keys.map(k=>keys[k]).join(':');
 const endpoint=e=>R+tables[e.kind].name+'?'+tables[e.kind].keys.map(k=>k+'=eq.'+encodeURIComponent(e.keys[k])).join('&');
 const transient=e=>!e?.status||e.status>=500||[401,408,429].includes(e.status);
 const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
 const verified=o=>current()===o&&typeof sessionReady!=='undefined'&&sessionReady&&typeof session!=='undefined'&&!!session&&!offlineMode&&online();
 function snapshot(o=current()){const v=read(o).snapshot;return v?clone(v):null;}
 function storeSnapshot(o,event,rounds,scores,bonuses){
  if(current()!==o||!event||rounds.length!==3)throw Error('Tournament identity or setup is not available.');
  const v=read(o);v.snapshot={event:clone(event),rounds:clone(rounds),scores:clone(scores),bonuses:clone(bonuses),savedAt:Date.now()};persist(o,v);return snapshot(o);
 }
 function entries(o=current()){return Object.values(read(o).pending);}
 const count=(o=current())=>entries(o).length;
 function marker(e){return {...e.keys,...e.body,version:e.base??0,_pending:true,_error:e.error||''}}
 function overlay(kind,rows,o=current()){
  let a=rows.slice();for(const e of entries(o).filter(e=>e.kind===kind)){a=a.filter(r=>id(kind,r)!==e.id);a.push(marker(e));}return a;
 }
 // No network awaits before a local save: saving one hole is a single durable storage write.
 function save(kind,keys,body,existing){
  const o=current(),v=read(o);if(!v.snapshot)throw Error('Load and prepare the tournament while connected before entering scores.');
  const k=id(kind,keys),old=v.pending[k],round=v.snapshot.rounds.find(r=>r.round_no===keys.round_no);
  if(!round||round.state!=='live')throw Error('This round is not prepared as live. Reconnect and ask an administrator to start it.');
  const e={kind,keys:clone(keys),body:clone(body),base:old?old.base:existing?.version??null,id:k,nonce:Date.now()+'-'+Math.random(),error:old?.error||'',server:old?.server??null};
  v.pending[k]=e;persist(o,v);return marker(e);
 }
 function updateConfirmed(v,e,row){
  if(!v.snapshot)return;
  const list=tables[e.kind].list;
  v.snapshot[list]=v.snapshot[list].filter(x=>id(e.kind,x)!==e.id).concat(row);
 }
 function conflict(e,row,message){const x=Error(message||'Another scorer changed this entry. Review both versions before correcting.');x.status=409;x.server=row??null;throw x;}
 async function transmit(e,o){
  if(!verified(o))throw Error('Reconnect and sign in to sync.');
  const path=endpoint(e);let row;
  try{
   const rows=e.base!==null?await call(path+'&version=eq.'+e.base,{method:'PATCH',body:e.body,prefer:'return=representation',cacheResult:false,timeoutMs:8000}):await call(R+tables[e.kind].name,{method:'POST',body:{...e.keys,...e.body},prefer:'return=representation',cacheResult:false,timeoutMs:8000});
   row=rows?.[0];
  }catch(x){
   if(transient(x))throw x;
   // A write may have committed despite a lost response; read exact server key.
   if(x.status!==409&&x.status!==400&&x.status!==403)throw x;
   const rows=await call(path,{cacheResult:false,timeoutMs:8000});row=rows?.[0];
   if(!same(row,e.body))conflict(e,row,x.status===409?undefined:x.message);
   return row;
  }
  if(!row){const rows=await call(path,{cacheResult:false,timeoutMs:8000});row=rows?.[0];if(!same(row,e.body))conflict(e,row);}
  return row;
 }
 let flight=null;
 async function sync(){
  const o=current();if(!verified(o)||flight)return flight;
  const work=async()=>{
   if(!verified(o))return;
   // Re-read each entry before transmitting. Other tabs/new edits may have changed it.
   for(const id of Object.keys(read(o).pending)){
    if(!verified(o))break;
    const e=read(o).pending[id];if(!e||e.error)continue;
    try{
     const row=await transmit(e,o);
     if(current()!==o)break;
     const v=read(o);updateConfirmed(v,e,row);
     const latest=v.pending[id];
     if(latest?.nonce===e.nonce)delete v.pending[id];
     else if(latest){latest.base=row.version;latest.error='';latest.server=null;}
     persist(o,v); // Keep local copy if storage fails after the server commits.
    }catch(x){
     if(current()!==o||transient(x))break;
     const v=read(o),latest=v.pending[id];if(latest){latest.error=x.message;latest.server=x.server??null;persist(o,v);}
    }
   }
  };
  flight=(typeof navigator!=='undefined'&&navigator.locks?.request?navigator.locks.request('gg-timbers-sync-'+o,work):work()).finally(()=>{flight=null;});
  return flight;
 }
 function discard(entryId){const o=current(),v=read(o);if(v.pending[entryId]){delete v.pending[entryId];persist(o,v);}}
 function ready(o=current()){return !!snapshot(o);}
 function position(o=current()){try{return JSON.parse(localStorage.getItem(prefix+'position:'+o)||'null');}catch{return null;}}
 function rememberPosition(p,o=current()){if(o==null)return;try{let k=prefix+'position:'+o,v=JSON.stringify(p);if(localStorage.getItem(k)!==v)localStorage.setItem(k,v);}catch{}}
 // Explicit sign-out removes the downloaded roster and confirmed scores, not an unsynced journal.
 function clearSnapshot(o){if(o==null)return;const v=read(o);v.snapshot=null;localStorage.removeItem(prefix+'position:'+o);if(Object.keys(v.pending).length)persist(o,v);else localStorage.removeItem(storageKey(o));}
 return {snapshot,storeSnapshot,entries,count,overlay,save,sync,discard,ready,clearSnapshot,same,transient,position,rememberPosition};
})();
if(typeof module!=='undefined')module.exports=TimbersOffline;

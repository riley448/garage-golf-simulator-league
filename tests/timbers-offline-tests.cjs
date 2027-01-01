'use strict';
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),E=require('../garage-golf-upload/timbers-engine');
const values=new Map();
const storage={getItem:k=>values.has(k)?values.get(k):null,setItem:(k,v)=>{if(storage.fail)throw Error('quota');values.set(k,v)},removeItem:k=>values.delete(k)};
const event={id:1,...E.fresh(),version:1};
const rounds=E.courseDefaults().map((config,i)=>({round_no:i+1,state:'live',config,version:2}));
let scores=[],bonuses=[],requests=0,loseResponse=false,rejectNetwork=false,gate=null;
const error=(status,msg)=>Object.assign(Error(msg),{status});
let fake={innerHTML:'',querySelectorAll:()=>[],onclick:null},map={};
const ctx={TimbersEngine:E,structuredClone,location:{hash:'#timbers'},me:{id:1,is_admin:true},session:{access_token:'fake'},sessionReady:true,offlineMode:false,navigator:{onLine:true,serviceWorker:{controller:{}}},localStorage:storage,document:{getElementById:id=>id==='tc-host'?fake:null,querySelector:s=>map[s]||null,hidden:false,activeElement:null},setInterval:()=>1,clearInterval:()=>{},confirm:()=>true,Date,console,call:async(path,opts={})=>{
 requests++;if(!ctx.navigator.onLine||ctx.offlineMode||rejectNetwork)throw Error('network down');if(!ctx.sessionReady)throw error(401,'Unauthorized');
 let t=path.split('/').pop().split('?')[0],params=new URLSearchParams(path.split('?')[1]||''),list=t==='timbers_scores'?scores:t==='timbers_bonuses'?bonuses:t==='timbers_rounds'?rounds:[event];
 const match=row=>[...params].filter(([k,v])=>v.startsWith('eq.')).every(([k,v])=>String(row[k])===v.slice(3));
 if(!opts.method)return structuredClone(list.filter(match));
 let patch=opts.method==='PATCH',idx=patch?list.findIndex(match):-1;
 if(patch&&idx<0)return [];
 if(!patch&&list.some(row=>Object.keys(opts.body).filter(k=>['round_no','group_no','hole_no','kind'].includes(k)).every(k=>row[k]===opts.body[k])))throw error(409,'duplicate key');
 if(gate){const g=gate;gate=null;await g;}
 let row={...(patch?list[idx]:{}),...opts.body,version:patch?list[idx].version+1:1};
 if(['timbers_scores','timbers_bonuses'].includes(t)&&rounds[row.round_no-1].state!=='live')throw error(400,'Round must be live; ask admin to reopen');
 if(patch)list[idx]=row;else list.push(row);
 if(loseResponse){loseResponse=false;throw Error('connection lost after commit');}
 return [structuredClone(row)];
}};
vm.createContext(ctx);
function loadUI(){vm.runInContext('{const TimbersOffline=globalThis.Offline;'+fs.readFileSync(__dirname+'/../garage-golf-upload/timbers-ui.js','utf8')+'\nglobalThis.Cup=TimbersCup;}',ctx)}
vm.runInContext(fs.readFileSync(__dirname+'/../garage-golf-upload/timbers-offline.js','utf8')+'\nglobalThis.Offline=TimbersOffline;',ctx);
const O=ctx.Offline;
const toKey=(r,g,h)=>({round_no:r,group_no:g,hole_no:h});
const p=(r,g,h,score=4)=>{let ids=rounds[r-1].config.groups[g];return r===2?{gross:score,driver:ids[(h-1)%2]}:{strokes:Object.fromEntries(ids.map(i=>[i,score])),...(r===1&&h<=16?{partner:'lone'}:{})}};
const key=toKey(1,0,1),save=(k,b,existing)=>O.save('score',k,{payload:b},existing);
const pause=()=>new Promise(r=>setImmediate(r));
const click=async(tc,attrs={})=>{const el={dataset:{tc,...attrs},disabled:false,isConnected:true};await fake.onclick({target:{closest:()=>el}});await pause()};
(async()=>{
 O.storeSnapshot(1,event,rounds,[],[]);
 ctx.navigator.onLine=false;ctx.offlineMode=true;ctx.sessionReady=false;
 let before=requests;

 const m=save(key,p(1,0,1),null);assert(m._pending);assert.equal(requests,before);
 assert.equal(O.count(),1);assert.deepEqual(JSON.parse(JSON.stringify(O.overlay('score',[])[0].payload)),p(1,0,1));
 // Simulate reload with a new module instance and same persistent storage.
 vm.runInContext('{'+fs.readFileSync(__dirname+'/../garage-golf-upload/timbers-offline.js','utf8')+'\nglobalThis.Reloaded=TimbersOffline;}',ctx);
 assert.equal(ctx.Reloaded.count(),1);assert(ctx.Reloaded.ready());assert.equal(ctx.Reloaded.overlay('score',[]).length,1);
 ctx.me={id:2,is_admin:false};assert.equal(O.count(),0);assert.equal(O.ready(),false);assert.throws(()=>save(key,p(1,0,1),null),/prepare/);ctx.me={id:1,is_admin:true};
 console.log('PASS offline local save, reload persistence, no requests, account isolation');
 // Save all 54 holes for all groups, and both contests in each round while offline.
 for(const rr of rounds)for(let g=0;g<rr.config.groups.length;g++)for(let h=1;h<=18;h++)save(toKey(rr.round_no,g,h),p(rr.round_no,g,h),null);
 for(let r=1;r<=3;r++)for(let kind of ['ctp','ld'])O.save('bonus',{round_no:r,kind},{winners:['p1'],measurement:'test'},null);
 assert.equal(O.count(),150);assert.equal(requests,before);storage.fail=true;assert.throws(()=>save(key,p(1,0,1,5),null),/NOT saved/);storage.fail=false;
 ctx.navigator.onLine=true;ctx.offlineMode=false;ctx.sessionReady=true;loseResponse=true;await O.sync();assert.equal(scores.length,1);assert.equal(O.count(),150);await O.sync();assert.equal(scores.length,144);assert.equal(bonuses.length,6);assert.equal(O.count(),0);
 assert.equal(new Set(scores.map(s=>[s.round_no,s.group_no,s.hole_no].join(':'))).size,144);
 console.log('PASS entire 54-hole weekend: 144 group cards + 6 bonus results; lost acknowledgment retried without duplicates; storage failure blocked');
 // Offline correction uses original optimistic version, not a silent overwrite.
 let existing=scores.find(x=>x.round_no===1&&x.group_no===0&&x.hole_no===1);
 ctx.navigator.onLine=false;save(key,p(1,0,1,6),existing);save(key,p(1,0,1,7),null);
 ctx.navigator.onLine=true;await O.sync();let server=scores.find(x=>x.round_no===1&&x.group_no===0&&x.hole_no===1);assert.equal(server.version,2);assert.equal(server.payload.strokes[Object.keys(server.payload.strokes)[0]],7);
 ctx.navigator.onLine=false;save(key,p(1,0,1,8),server);ctx.navigator.onLine=true;server.version++;server.payload=p(1,0,1,9);await O.sync();assert.equal(O.count(),1);assert(O.entries()[0].error);assert.equal(O.entries()[0].server.version,3);assert.equal(scores.find(x=>x.round_no===1&&x.group_no===0&&x.hole_no===1).payload.strokes[Object.keys(server.payload.strokes)[0]],9);O.discard(O.entries()[0].id);
 console.log('PASS edit coalescing, version conflict retained, remote score not overwritten');
 // Edits made while first sync is in-flight are rebased on confirmed result.
 existing=scores.find(x=>x.round_no===1&&x.group_no===0&&x.hole_no===1);
 save(key,p(1,0,1,10),existing);let release;gate=new Promise(r=>release=r);const f=O.sync();await pause();save(key,p(1,0,1,11),existing);release();await f;assert.equal(O.count(),1);await O.sync();assert.equal(O.count(),0);assert.equal(scores.find(x=>x.round_no===1&&x.group_no===0&&x.hole_no===1).payload.strokes[Object.keys(server.payload.strokes)[0]],11);
 console.log('PASS edit made during upload remains queued and syncs after acknowledgement');
 // Finalized round conflict: never silently discard.
 rounds[0].state='final';existing=scores.find(x=>x.round_no===1&&x.group_no===0&&x.hole_no===1);save(key,p(1,0,1,12),existing);await O.sync();assert.equal(O.count(),1);assert(O.entries()[0].error.includes('Round must be live'));O.discard(O.entries()[0].id);
 rounds[0].state='live';O.storeSnapshot(1,event,rounds,scores,bonuses);
 // Offline cold start (real Timbers UI rendering with fake DOM).
 ctx.navigator.onLine=false;ctx.offlineMode=true;ctx.sessionReady=false;ctx.me.is_admin=false;
 O.rememberPosition({view:'score',r:2,g:1,h:7});
 loadUI();ctx.Cup.bind();await pause();assert(fake.innerHTML.includes('OFFLINE'));assert(fake.innerHTML.includes('Pineview Highlands'));assert(fake.innerHTML.includes('SAVE HOLE &amp; NEXT'));assert(!fake.innerHTML.includes('Finalize round'));
 map['#tc-host #tc-team-gross']={value:'5'};map['#tc-host #tc-driver']={value:rounds[1].config.groups[1][0]};await click('save-hole');assert.equal(O.count(),1);assert(fake.innerHTML.includes('Hole 7 saved on this phone'));assert.equal(O.position().h,8);assert(fake.innerHTML.includes('1 pending'));
 await click('view',{view:'board'});assert(fake.innerHTML.includes('LOCAL · PROJECTED LEADER'));assert(fake.innerHTML.includes('Overall leaderboard'));
 console.log('PASS real Cup UI: offline reopen, restores round/group/hole, save-and-next, local leaderboard, no finalize');
 ctx.navigator.onLine=true;ctx.offlineMode=false;ctx.sessionReady=true;ctx.me.is_admin=true;ctx.Cup.connectionChanged();await pause();await O.sync();assert.equal(O.count(),0);
 console.log('PASS reconnect and automatic pending sync');console.log('ALL TESTS PASSED');
})().catch(e=>{console.error(e);process.exitCode=1});

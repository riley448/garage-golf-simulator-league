const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),F=require('./golf-finish.js');
const storage=new Map(),server=new Map();let offline=false,lost=false,version=0,calls=0;
const keys={game:['event_id','slot','hole'],trip:['round_id','slot','hole'],wolf:['round_id','group_no','hole'],contest:['round_id','contest','slot']};
const types={golf_game_event_scores:'game',golf_trip_scores:'trip',golf_trip_wolf:'wolf',golf_trip_contest_results:'contest'};
function context(){
 const c=vm.createContext({console,Date,Math,JSON,me:{id:1,name:'Test'},session:{},sessionReady:true,navigator:{onLine:true},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k),get length(){return storage.size},key:i=>[...storage.keys()][i]},call:async(path,opt={})=>{
  calls++;if(offline)throw Error('No connection');const [p,q]=path.split('?'),kind=types[p.split('/').at(-1)],b=opt.body||{},params=new URLSearchParams(q),identity=Object.fromEntries(keys[kind].map(k=>[k,b[k]??params.get(k)?.slice(3)])),id=kind+':'+keys[kind].map(k=>identity[k]).join(':'),row=server.get(id);let method=opt.method||'GET';
  if(method==='GET')return row?[row]:[];
  if(method==='POST'&&row){const e=Error('duplicate');e.status=409;throw e;}
  if(method==='PATCH'&&(!row||row.updated_at!==params.get('updated_at')?.slice(3)))return [];
  const next={...row,...identity,...b,updated_at:'v'+(++version)};server.set(id,next);if(lost){lost=false;throw Error('connection lost after server commit');}return [next];
 }});
 vm.runInContext(fs.readFileSync(__dirname+'/round-offline.js','utf8'),c);return c;
}
const run=(c,x)=>vm.runInContext(x,c);
(async()=>{
 const eid='11111111-1111-1111-1111-111111111111',scope='game-'+eid,entry={event_id:eid,slot:1,hole:1};
 let c=context();c.entry=entry;c.scope=scope;c.path='/rest/v1/golf_game_event_scores?event_id=eq.'+eid+'&order=hole,slot'; 
 run(c,'GolfOffline.identity(me);GolfOffline.cache(path,[])');offline=true;
 let a=await run(c,"GolfOffline.save('game',entry,'',{strokes:4})");assert(a._pending);assert.equal(run(c,'GolfOffline.count(scope)'),1);
 a=await run(c,"GolfOffline.save('game',entry,'',{strokes:5})");assert.equal(a.strokes,5);
 // Close/reopen: device queue and scorecard cache survive without remote session.
 c=context();c.entry=entry;c.scope=scope;c.path='/rest/v1/golf_game_event_scores?event_id=eq.'+eid+'&order=hole,slot';
 assert.equal(run(c,"GolfOffline.overlay('game',GolfOffline.cached(path),scope)[0].strokes"),5);
 run(c,'me={id:2,name:"Other"}');assert.equal(run(c,'GolfOffline.count(scope)'),0);assert.equal(run(c,'GolfOffline.cached(path)'),undefined);run(c,'me={id:1,name:"Test"}');
 offline=false;await run(c,'GolfOffline.flush(scope)');assert.equal(run(c,'GolfOffline.count(scope)'),0);assert.equal(server.get('game:'+eid+':1:1').strokes,5);assert.equal(run(c,'GolfOffline.cached(path)[0].strokes'),5);
 const base=server.get('game:'+eid+':1:1').updated_at;c.base=base;
 offline=true;await run(c,"GolfOffline.save('game',entry,base,{strokes:6})");offline=false;
 server.set('game:'+eid+':1:1',{...entry,strokes:3,updated_at:'external-edit'});
 await run(c,'GolfOffline.flush(scope)');assert.equal(server.get('game:'+eid+':1:1').strokes,3);assert.equal(run(c,'GolfOffline.count(scope)'),1);assert.match(run(c,'GolfOffline.entries(scope)[0].error'),/Another scorer/);
 // Lost acknowledgement is recognized idempotently.
 c.entry={event_id:eid,slot:2,hole:1};lost=true;await run(c,"GolfOffline.save('game',entry,'',{strokes:4})");assert.equal(run(c,'GolfOffline.count(scope)'),2);await run(c,'GolfOffline.flush(scope)');assert.equal(run(c,'GolfOffline.count(scope)'),1);
 offline=true;await run(c,"GolfOffline.save('wolf',{round_id:3,group_no:1,hole:1},'',{choice:'lone',partner:null,wolf_score:null,pack_score:null})");await run(c,"GolfOffline.save('wolf',{round_id:3,group_no:1,hole:1},'',{choice:'lone',partner:null,wolf_score:4,pack_score:5})");await run(c,"GolfOffline.save('contest',{round_id:1,contest:'ctp_front',slot:1},'',{hole:3,distance_inches:60})");assert.equal(run(c,"GolfOffline.count('trip')"),2);offline=false;await run(c,"GolfOffline.flush('trip')");assert.equal(run(c,"GolfOffline.count('trip')"),0);assert.equal(server.get('wolf:3:1:1').wolf_score,4);
 // Verified account required for replay.
 offline=true;await run(c,"GolfOffline.save('trip',{round_id:1,slot:1,hole:1},'',{strokes:4})");offline=false;run(c,'sessionReady=false');let n=calls;await run(c,"GolfOffline.flush('trip')");assert.equal(calls,n);assert.equal(run(c,"GolfOffline.count('trip')"),1);
 const r={id:1,course:'Test course',finalized:true,format:'pairs',roster:[{id:1,name:'Riley',index:0},{id:2,name:'Jason',index:4}],teams:[[1,2]],pars:Array(18).fill(4),si:Array.from({length:18},(_,i)=>i+1),slope:113,rating:72,games:['net'],ctp_front_hole:3,ctp_back_hole:12};
 const rows=r.roster.flatMap(p=>Array.from({length:18},(_,i)=>({round_id:1,slot:p.id,hole:i+1,strokes:p.id===1?4:5,putts:p.id===1?2:null,gir:p.id===1?true:null})));
 const awards=F.awards([r],rows,[],null);assert.equal(awards.find(a=>a.label==='Low gross round').names[0],'Riley');assert.equal(awards.find(a=>a.label==='Putting wizard').names[0],'Riley');assert(!F.awards([{...r,finalized:false}],rows,[],null).length);
 const comparison=F.compareRounds([r],rows,'riley','JASON');assert.deepEqual(comparison.gross,[1,0,0]);assert.deepEqual(comparison.net,[1,0,0]);assert.equal(F.compareRounds([{...r,format:'scramble'}],rows,'Riley','Jason').rounds.length,0);
 assert.deepEqual(F.leagueCompare([{player_id:1,week:1,strokes:39},{player_id:2,week:1,strokes:38},{player_id:1,week:2,strokes:40}],1,2).wins,[0,1,0]);
 // Unrecorded or provisional scores cannot qualify.
 assert.equal(F.compareRounds([r],rows.map((x,i)=>i===0?{...x,_pending:true}:x),'Riley','Jason').rounds.length,0);
 console.log('PASS durable queue, reload, account isolation, offline revisions, lost ACK, conflicting scorers, Wolf and contest replay, auth gating, awards, outdoor and league head-to-head');
})().catch(e=>{console.error(e);process.exit(1)});

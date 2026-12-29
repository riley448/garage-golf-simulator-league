const assert=require('node:assert/strict'),T=require('./trip-scoring.js'),G=require('./game-engine.js'),Q=require('./quick-formats.js'),R=require('./ryder.js');
const roster=Array.from({length:8},(_,i)=>({id:i+1,name:'P'+(i+1),index:i,playing_handicap:i,course_handicap:i}));
const round=(id,format)=>({id,format,roster,teams:[],pars:Array(18).fill(4),si:Array.from({length:18},(_,i)=>i+1),rating:72,slope:113,games:['net'],wolf_variant:'bestball'});
let rounds=[round(1,'pairs'),round(2,'scramble'),round(3,'fours')],cfg=R.plan(roster,rounds);
rounds=rounds.map(r=>({...r,teams:R.groups(cfg,r.id)}));
assert.equal(new Set(cfg.teams.flat()).size,8);assert.equal(cfg.singles.length,4);
assert.equal(R.results(cfg,rounds,[]).remaining,8);
let gross=[];for(const r of rounds)for(let h=1;h<=18;h++){const ids=r.id===2?[9,10]:roster.map(x=>x.id);for(const id of ids)gross.push({round_id:r.id,slot:id,hole:h,strokes:(r.id===2?id===9:cfg.teams[0].includes(id))?2:12});}
let res=R.results(cfg,rounds,gross);assert.deepEqual(res.points,[8,0]);assert.equal(res.complete,true);assert.equal(res.winning,0);assert.equal(res.matches[0].thru,10);
let zero=roster.map(p=>({...p,index:0,playing_handicap:0})),tied=rounds.map(r=>({...r,roster:zero}));assert.deepEqual(R.results(cfg,tied,gross.map(x=>({...x,strokes:4}))).points,[4,4]);
assert.equal(R.results(cfg,rounds,gross.filter(x=>x.hole!==1)).remaining,8);
const four=zero.slice(0,4),q=(k,n=4)=>({roster:zero.slice(0,n),teams:[Array.from({length:n},(_,i)=>i+1)],pars:Array(18).fill(4),si:Array.from({length:18},(_,i)=>i+1),games:[k],format:'fours',game_options:{primary:k,net:false}});
const s=(hole,vals,extras=[])=>vals.map((strokes,i)=>({slot:i+1,hole,strokes,putts:2,gir:true,bunkers:1,extra:extras[i]||{}}));
let wolf=q('wolf');assert.equal(Q.calculate(wolf,s(1,[3,4,5,6],[{wolf:0}]),'wolf')[0].rows[0].points,2);
assert.equal(Q.calculate(q('bingo'),s(1,[4,4,4,4],[{bingo:2},{bingo:1},{bingo:0},{bingo:0}]),'bingo')[0].rows[0].points,2);
assert.equal(Q.calculate(q('bingo'),s(1,[4,4,4,4],[{bingo:2},{bingo:2},{bingo:0},{bingo:0}]),'bingo')[0].rows[0].thru,0);
let hammer=q('hammer');assert.equal(Q.calculate(hammer,s(1,[3,4,5,6],[{stake:4,concede:2}]),'hammer')[0].rows[0].points,4);
let bisque=q('bisque',2);bisque.roster[1]={...bisque.roster[1],playing_handicap:2};assert.equal(Q.calculate(bisque,s(1,[4,5],[{bisque:0},{bisque:2}]),'bisque')[0].rows[0].id,2);
let scramble=q('team');scramble.game_options.shared_teams=Q.teamGroups(scramble,'team');assert.equal(Q.slots(scramble).length,2);let rows=Q.slots(scramble).map((slot,i)=>({slot,hole:1,strokes:i+3}));assert.equal(Q.calculate(scramble,rows,'team')[0].rows[0].points,-1);
assert.equal(Q.calculate(q('bounce'),s(1,[5,4,4,4]).concat(s(2,[3,4,4,4])),'bounce')[0].rows[0].points,1);
let ctp=q('ctp');ctp.pars[2]=3;ctp.pars[11]=3;assert.deepEqual(Q.targetHoles(ctp,'ctp'),[3,12]);assert.equal(Q.calculate(ctp,s(3,[3,3,3,3],[{pin:10},{pin:0},{pin:-1},{pin:8}]),'ctp')[0].rows[0].id,2);
assert.equal(Q.calculate(q('poker'),s(1,[3,3,3,3]).map((x,i)=>({...x,putts:i===0?0:2})),'poker')[0].rows[0].points,3);
assert.equal(Q.calculate(q('stjames',3),s(1,[3,4,5]),'stjames')[0].rows[0].points,2);
assert(Q.keys.length>=36);for(const k of Q.keys){const n=G.catalog[k].sizes.includes(4)?4:G.catalog[k].sizes[0],r=q(k,n);if(Q.shared(r))r.game_options.shared_teams=Q.teamGroups(r,k);assert.doesNotThrow(()=>Q.calculate(r,[],k),k);}
console.log('PASS Ryder balance, 8-point result, 4–4 tie, clinches and missing holes; quick Wolf, Bingo, Hammer, Bisque, scramble, bounce, CTP, poker, 3-player games and all catalog formats');

const assert=require('node:assert/strict'),G=require('./game-engine.js');
const roster=Array.from({length:8},(_,i)=>({id:i+1,name:'P'+(i+1),playing_handicap:0,index:0}));
const round={roster,format:'fours',rating:72,slope:113,teams:[[1,2,3,4],[5,6,7,8]],pars:Array(18).fill(4),si:Array.from({length:18},(_,i)=>i+1),games:[...G.quickKeys],game_options:{net:false,vegas_cap:30,vegas_flip:false}};
const rows=(h,v)=>v.map((strokes,i)=>({slot:i+1,hole:h,strokes}));
let s=rows(1,[4,5,5,6,4,4,4,4]);
const pts=(k,ss,id,r=round)=>G.calculate(r,ss,k)[0].rows.find(x=>x.id===id)?.points;
assert.equal(pts('vegas',s,1),9);assert.equal(pts('vegas',s,2),0); // paired [1,4] vs [2,3]: 46 beats 55 by 9, see below
assert.equal(pts('daytona',s,1),9);
assert.equal(pts('highlow',s,1),1);assert.equal(pts('highlow',s,2),1);
assert.equal(pts('stjames',s,1),3);assert.equal(pts('stjames',s,2),1.5);
assert.equal(pts('king',s,1),2);assert.equal(pts('king',s.concat(rows(2,[4,4,5,6,4,4,4,4])),1),4);
const q=G.calculate(round,s,'quota')[0].rows.find(x=>x.id===1);assert.equal(q.points,0);
assert.equal(pts('stableford',s,1),2);
assert.equal(pts('skins',s,1),0);
assert.equal(pts('moneyball',s,0),1); // designated 4 + low remaining 5 minus par 8
assert.equal(pts('best123',s,0),0);
let missing=rows(2,[3,4,5,6,4,4,4,4]);assert.equal(pts('king',missing,1),0);
let snake=s.map(x=>({...x,putts:x.slot===1||x.slot===2?3:2}));assert.equal(pts('snake',snake,1),1);assert.equal(pts('snake',snake,2),1);
snake=snake.concat(rows(2,[4,4,4,4,4,4,4,4]).map(x=>({...x,putts:x.slot===3?3:2})));assert.equal(pts('snake',snake,1),0);assert.equal(pts('snake',snake,3),1);
let balanced=G.quickTeams(roster.map((p,i)=>({...p,playing_handicap:i*2})));assert.equal(balanced.length,2);assert.equal(new Set(balanced.flat()).size,8);
assert.equal(G.calculate({...round,format:'scramble'},s,'vegas').length,0);
assert.equal(G.calculate({...round,roster:roster.slice(0,3),teams:[[1,2,3]]},s,'sixes').length,0);
const full=Array.from({length:18},(_,j)=>rows(j+1,[4,5,5,6,4,4,4,4])).flat();
assert.deepEqual(G.cup({...round,championship_game:'net',finalized:false},full),[]);
const cup=G.cup({...round,championship_game:'net',finalized:true},full);
assert.equal(cup.length,8);assert.equal(cup.reduce((n,x)=>n+x.points,0),36);
let a=G.awards(round,snake);assert.equal(a.find(p=>p.id===1).three,1);
console.log('PASS: Vegas/Daytona/High-Low, rank ties, King, quota, Stableford, skins, Money Ball, 1-2-3, stateful pending, animals, balanced groups, format eligibility, awards');

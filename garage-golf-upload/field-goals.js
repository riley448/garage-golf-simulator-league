'use strict';
const GolfFieldGoals=(()=>{
  const MAX=72, START_WEEK=4;
  const challengeWeeks=weeks=>weeks.filter(w=>w.week>=START_WEEK).sort((a,b)=>a.week-b.week);
  const valid=n=>Number.isInteger(n)&&n>=0&&n<=MAX;
  function parse(value){
    if(typeof value!=='string'||!/^\d+$/.test(value.trim())||!valid(Number(value)))throw Error('Enter a whole-number SkyTrak score from 0 to 72.');
    return Number(value);
  }
  function ranked(rows,key){
    const sorted=rows.slice().sort((a,b)=>(b[key]??-1)-(a[key]??-1)||a.name.localeCompare(b.name));
    let prior=null,rank=null;
    return sorted.map((r,i)=>{
      if(r[key]==null)return {...r,rank:null};
      if(prior!==r[key])rank=i+1;
      prior=r[key];
      return {...r,rank};
    });
  }
  function weekly(players,results,week){
    const byPlayer=new Map(results.filter(r=>week>=START_WEEK&&r.week===week&&valid(r.score)).map(r=>[r.player_id,r.score]));
    return ranked(players.map(p=>({id:p.id,name:p.name,score:byPlayer.get(p.id)??null})),'score');
  }
  function season(players,results,weeks,cutoff){
    const eligible=challengeWeeks(weeks).filter(w=>w.week<=cutoff&&(w.is_open||w.finalized));
    const stats=new Map(players.map(p=>[p.id,{id:p.id,name:p.name,played:0,wins:0,total:null,best:null,avg:null}]));
    for(const w of eligible)for(const r of weekly(players,results,w.week)){
      if(r.score==null)continue;
      const s=stats.get(r.id);
      s.played++;s.total=(s.total??0)+r.score;s.best=Math.max(s.best??0,r.score);if(r.rank===1)s.wins++;
    }
    return ranked([...stats.values()].map(s=>({...s,avg:s.played?s.total/s.played:null})),'total');
  }
  return {MAX,START_WEEK,challengeWeeks,valid,parse,weekly,season};
})();
if(typeof module!=='undefined')module.exports=GolfFieldGoals;

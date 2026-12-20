'use strict';
// Distance contests always track individuals, independent of the round format.
const TripContests=(()=>{
 const definitions=r=>[
  {key:'ctp_front',title:'Closest to the pin · Front 9',short:'Front 9 CTP',hole:r.ctp_front_hole,mode:'min'},
  {key:'ctp_back',title:'Closest to the pin · Back 9',short:'Back 9 CTP',hole:r.ctp_back_hole,mode:'min'},
  {key:'longest_putt',title:'Longest putt',short:'Longest putt',hole:r.longest_putt_hole,mode:'max'}
 ];
 const fmt=n=>n==null?'—':Math.floor(n/12)+'′ '+(n%12)+'″';
 const qualified=x=>x?.distance_inches!=null;
 function ranks(r,results,contest){
  const found=results.filter(x=>x.round_id===r.id&&x.contest===contest.key);
  const items=r.roster.map(p=>({id:p.id,name:p.name,result:found.find(x=>x.slot===p.id)}));
  const sorted=items.filter(x=>qualified(x.result)).sort((a,b)=>(contest.mode==='min'?a.result.distance_inches-b.result.distance_inches:b.result.distance_inches-a.result.distance_inches)||a.id-b.id);
  const best=sorted[0]?.result.distance_inches;
  let previous=null,rank=0;
  const competitive=sorted.map((x,i)=>{if(i===0||x.result.distance_inches!==previous)rank=i+1;previous=x.result.distance_inches;return {...x,rank};});
  return {rows:competitive.concat(items.filter(x=>!qualified(x.result)).map(x=>({...x,rank:null}))),leaders:competitive.filter(x=>x.result.distance_inches===best),recorded:items.filter(x=>x.result).length,qualified:sorted.length};
 }
 function distance(feet,inches,mode){
  if(feet===''||inches==='')throw Error('Enter feet and inches (use 0 where needed).');
  const f=Number(feet),i=Number(inches),n=f*12+i;
  if(!Number.isInteger(f)||!Number.isInteger(i)||f<0||f>1000||i<0||i>11||n>12000||(mode==='max'&&n===0))throw Error('Enter a valid distance: 0–1,000 feet and 0–11 inches. A made putt must be longer than zero.');
  return n;
 }
 return {definitions,fmt,ranks,distance};
})();
if(typeof module!=='undefined')module.exports=TripContests;

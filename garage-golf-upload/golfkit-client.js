'use strict';
// Provider responses other than scorecard facts and selected IDs live only in the current page.
const GarageGolfKit=(()=>{
 const first=(...v)=>v.find(x=>x!==undefined&&x!==null&&x!=='');
 const arr=(...v)=>v.find(Array.isArray)||[];
 const num=(...v)=>{const x=first(...v);return x!=null&&Number.isFinite(Number(x))?Number(x):null;};
 const clean=(v,max=120)=>typeof v==='string'?v.trim().slice(0,max):'';
 const safeId=v=>v!=null&&/^[A-Za-z0-9_-]{1,80}$/.test(String(v))?String(v):null;
 function courses(d){return arr(d.results,d.courses,d.items,d).map(c=>({id:safeId(first(c.courseId,c.course_id,c.id)),name:clean(first(c.name,c.courseName,c.course_name)),place:[c.city,c.state,c.country].filter(x=>typeof x==='string').join(', ').slice(0,120)})).filter(c=>c.id&&c.name).slice(0,20);}
 function tees(d){return arr(d.tees,d.teeSets,d.results,d).map(t=>typeof t==='string'?{name:clean(t,70),gender:null}:{name:clean(first(t.name,t.tee,t.teeName),70),gender:['M','F'].includes(t.gender)?t.gender:null}).filter(x=>x.name).slice(0,40);}
 function retain(d){return d?.terms?.licence?.retain?.allowed===true;}
 function scorecard(d,rating,holes,start){
  const list=arr(d.holes,d.scorecard?.holes,d.scorecard,d.tee?.holes,d.results,d);
  const parsed=list.map(x=>({hole:num(x.hole,x.number,x.holeNumber,x.hole_number),par:num(x.par),si:num(x.strokeIndex,x.handicap,x.si,x.stroke_index),yards:num(x.yardage,x.yards,x.distanceYards,x.distance_yards)}));
  const result={pars:[],si:[],yards:[],rating:null,slope:null};
  for(let h=start;h<start+holes;h++){
   const matches=parsed.filter(x=>x.hole===h);if(matches.length!==1)throw Error('GolfKit did not return each selected hole exactly once. Use the manual scorecard.');
   const x=matches[0];if(!Number.isInteger(x.par)||x.par<3||x.par>6)throw Error('GolfKit scorecard lacks valid par data.');
   result.pars.push(x.par);result.si.push(Number.isInteger(x.si)&&x.si>=1&&x.si<=18?x.si:0);result.yards.push(Number.isInteger(x.yards)&&x.yards>0&&x.yards<=1000?x.yards:0);
  }
  // A full-course rating is never silently applied to nine holes.
  if(holes===18){const z=rating||d;const cr=num(z.courseRating,z.rating?.courseRating,z.rating,z.tee?.courseRating),sl=num(z.slopeRating,z.slope,z.rating?.slopeRating,z.tee?.slopeRating);result.rating=cr>=20&&cr<=90?Math.round(cr*10)/10:null;result.slope=Number.isInteger(sl)&&sl>=55&&sl<=155?sl:null;}
  return result;
 }
 function yards(d){const x=d.distances||d.yardages||d;const out={front:num(x.frontYards,x.front_yards,x.front?.yards,x.front),center:num(x.centerYards,x.center_yards,x.center?.yards,x.center),back:num(x.backYards,x.back_yards,x.back?.yards,x.back)};return Object.values(out).some(v=>v!=null)?out:null;}
 function hazards(d){return arr(d.hazards,d.results,d).slice(0,30).map(x=>({name:clean(first(x.kind,x.type,x.name),40)||'Hazard',side:clean(x.side,20),reach:num(x.reachYards,x.reach,x.distanceYards),carry:num(x.carryYards,x.carry)}));}
 function plays(d){return num(d.playsLikeYards,d.plays_like_yards,d.playsLike?.yards,d.playsLike,d.adjustedYards);}
 function slope(d){const s=d.slope||d.greenSlope||d;const pct=num(s.overallSlopePercent,s.slopePercent,s.overallSlopePct,s.overallSlope,s.overall_slope_percent);const line=first(s.fallLine?.direction,s.fallLine?.compass,s.fallLine?.side,s.fallLine,s.fall_line);const direction=clean(line,80);return pct!=null&&pct>=0&&pct<=100?{pct,direction}:null;}
 function imageUrl(d){const v=first(d.imageUrl,d.mapUrl,d.url,d.image?.url,d.map?.url);if(typeof v==='string'&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(v)&&v.length<4000000)return v;try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}}
 async function request(action,args={}){
  if(typeof session==='undefined'||!session)throw Error('Sign in to use GolfKit.');
  if(nearExpiry()&&!await refresh())throw Error('Please reconnect your session.');
  const response=await fetch('/api/golfkit',{method:'POST',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,...args}),cache:'no-store'});
  const j=await response.json();if(!response.ok)throw Error(j.error||'GolfKit unavailable.');return action==='status'?j:j.data;
 }
 return {request,courses,tees,scorecard,retain,yards,hazards,plays,slope,imageUrl};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=GarageGolfKit;

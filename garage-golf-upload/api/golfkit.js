'use strict';
// Server-only credential, member authorization, bounded explicit requests. No location logging,
// no persistent provider-result caches. No arbitrary tool names or URLs.
const config=require('../config.js');
const id=v=>typeof v==='string'||typeof v==='number'?String(v):'';
const bounded=(v,n)=>typeof v==='string'&&v.trim().length>0&&v.trim().length<=n&&!/[\u0000-\u001f]/.test(v);
const valid=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
const tools={search:'search_courses',tees:'list_tees',card:'get_tee_scorecard',rating:'get_tee_rating',green:'get_green_distances',hazards:'get_hazard_distances',plays:'get_plays_like',map:'get_hole_map',slope:'get_green_slope',green3d:'get_green_3d'};
function input(body){
 if(!body||typeof body!=='object'||!Object.hasOwn(tools,body.action))throw Error('Unsupported GolfKit request.');
 const a=body.action;
 if(a==='search'){if(!bounded(body.query,120))throw Error('Enter a valid course name.');return {tool:tools[a],args:{query:body.query.trim()}};}
 const courseId=id(body.courseId);if(!/^[A-Za-z0-9_-]{1,80}$/.test(courseId))throw Error('Select a valid course.');
 let args={courseId};
 if(a==='card'||a==='rating'){if(!bounded(body.tee,70))throw Error('Select a tee.');args.tee=body.tee.trim();if(body.gender!=null){if(!['M','F'].includes(body.gender))throw Error('Invalid tee gender.');args.gender=body.gender;}}
 if(['green','hazards','plays','map','slope','green3d'].includes(a)){if(!Number.isInteger(body.hole)||body.hole<1||body.hole>18)throw Error('Invalid hole.');args.hole=body.hole;}
 if(['green','hazards','plays'].includes(a)){if(!valid(body.latitude,-90,90)||!valid(body.longitude,-180,180))throw Error('A valid GPS position is required.');args.latitude=+body.latitude.toFixed(6);args.longitude=+body.longitude.toFixed(6);}
 return {tool:tools[a],args};
}
async function member(req){
 const authorization=req.headers.authorization;if(typeof authorization!=='string'||!/^Bearer [A-Za-z0-9._~-]{20,4000}$/.test(authorization))return null;
 const headers={apikey:config.key,Authorization:authorization};
 const [u,m]=await Promise.all([fetch(config.url+'/auth/v1/user',{headers,signal:AbortSignal.timeout(6000)}),fetch(config.url+'/rest/v1/member_access?select=player_id,email',{headers,signal:AbortSignal.timeout(6000)})]);
 if(!u.ok||!m.ok)return null;const user=await u.json(),rows=await m.json();
 return user.email&&Array.isArray(rows)?rows.find(x=>x.email?.toLowerCase()===user.email.toLowerCase())?.player_id??null:null;
}
const requests=new Map();
function limited(player,now=Date.now()){
 // Best-effort instance-local cap; prepaid credits are the hard external spend ceiling.
 for(const [k,v] of requests)if(now-v.time>60000)requests.delete(k);
 const r=requests.get(player)||{time:now,n:0};if(r.n>=15)return true;r.n++;requests.set(player,r);return false;
}
async function handler(req,res){
 res.setHeader('Cache-Control','private, no-store');res.setHeader('Content-Type','application/json');
 if(req.method!=='POST')return res.status(405).json({error:'POST required.'});
 let player;try{player=await member(req)}catch{return res.status(503).json({error:'Unable to verify membership.'})}
 if(player==null)return res.status(401).json({error:'Sign in as a Garage Golf member.'});
 let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{return res.status(400).json({error:'Invalid request.'})}
 const key=process.env.GOLFKIT_API_KEY;
 if(body?.action==='status')return res.status(200).json({configured:!!key});
 if(!key)return res.status(503).json({error:'GolfKit is not connected yet. Manual scorecards and OpenStreetMap still work.'});
 let request;try{request=input(body)}catch(e){return res.status(400).json({error:e.message})}
 if(limited(player))return res.status(429).json({error:'Too many GolfKit requests. Wait one minute.'});
 try{
  const r=await fetch('https://api.golfkit.dev/v1/tools/'+request.tool,{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify(request.args),signal:AbortSignal.timeout(15000)});
  if(!r.ok)return res.status(r.status===402?402:r.status===429?429:r.status===404?404:502).json({error:r.status===402?'GolfKit prepaid credit is exhausted.':r.status===429?'GolfKit is busy. Wait and retry.':r.status===404?'GolfKit has no matching data.':'GolfKit could not complete this request. Check course, hole and GPS; try manual scoring.'});
  const j=await r.json();if(!j||typeof j.data!=='object'||j.data===null)return res.status(502).json({error:'GolfKit returned an unexpected response.'});
  return res.status(200).json({data:j.data});
 }catch{return res.status(503).json({error:'GolfKit temporarily unavailable. Keep scoring manually.'});}
}
module.exports=handler;module.exports._test={input,limited};

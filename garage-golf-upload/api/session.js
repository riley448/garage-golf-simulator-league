'use strict';
// First-party session cookies for the installed Garage Golf app. Supabase is
// the credential authority; no service-role key or league data is used here.
const fallback=require('../config.js');
const ACCESS='__Host-gg-access', REFRESH='__Host-gg-refresh';
const MAX_AGE=400*24*60*60;
const revoked=new Set(['refresh_token_not_found','refresh_token_already_used','session_not_found','session_expired','user_not_found','user_banned','invalid_grant']);
const clean=v=>typeof v==='string'&&v.length>0&&v.length<3500&&/^[A-Za-z0-9._~+\/-]+$/.test(v);
const jwt=v=>clean(v)&&v.split('.').length===3;
const now=()=>Math.floor(Date.now()/1000);
function expiry(token){try{return Number(JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8')).exp)||0;}catch{return 0;}}
function readCookies(req){
 const values={};
 for(const entry of String(req.headers.cookie||'').split(';')){
  const i=entry.indexOf('=');if(i<0)continue;
  const name=entry.slice(0,i).trim();if(name!==ACCESS&&name!==REFRESH)continue;
  try{values[name]=decodeURIComponent(entry.slice(i+1).trim());}catch{}
 }
 return values;
}
function cookie(name,value,age){return name+'='+encodeURIComponent(value)+'; Path=/; Max-Age='+Math.max(0,Math.floor(age))+'; HttpOnly; Secure; SameSite=Lax';}
function clearCookies(res){res.setHeader('Set-Cookie',[cookie(ACCESS,'',0),cookie(REFRESH,'',0)]);}
function saveCookies(res,s){
 const expires=Number(s.expires_at)||expiry(s.access_token);
 if(!jwt(s.access_token)||!clean(s.refresh_token)||expires<=now())throw fail(502,'auth_response_invalid','Sign-in response was incomplete. Please try again.');
 res.setHeader('Set-Cookie',[cookie(ACCESS,s.access_token,Math.min(MAX_AGE,expires-now())),cookie(REFRESH,s.refresh_token,MAX_AGE)]);
 return {access_token:s.access_token,expires_at:expires};
}
function fail(status,code,message){const e=new Error(message);e.status=status;e.code=code;return e;}
function sameOrigin(req){
 if(!req.headers.origin)return req.headers['sec-fetch-site']==='same-origin';
 try{const origin=new URL(req.headers.origin);return origin.protocol==='https:'&&origin.host.toLowerCase()===String(req.headers.host||'').toLowerCase()&&origin.pathname==='/'&&!origin.search&&!origin.hash;}catch{return false;}
}
module.exports=async function(req,res){
 res.setHeader('Cache-Control','private, no-store, max-age=0');res.setHeader('Vary','Cookie');res.setHeader('X-Content-Type-Options','nosniff');
 if(req.method!=='POST'){res.setHeader('Allow','POST');return res.status(405).json({error:'POST required.'});}
 if(!sameOrigin(req)||!String(req.headers['content-type']||'').toLowerCase().startsWith('application/json'))return res.status(403).json({error:'Open Garage Golf directly to sign in.'});
 // Use the same exact project and browser-safe public key as the scoring app.
 const {url,key}=fallback;
 if(!url||!key)return res.status(503).json({error:'League authentication is unavailable. Please retry.'});
 let body;try{body=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!body||typeof body!=='object'||Array.isArray(body)||JSON.stringify(body).length>12000)throw Error();}catch{return res.status(400).json({error:'Invalid sign-in request.'});}
 const auth=async(path,{method='GET',data,token}={})=>{
  const headers={apikey:key,'Content-Type':'application/json'};
  if(token)headers.Authorization='Bearer '+token;
  const response=await fetch(url.replace(/\/$/,'')+'/auth/v1'+path,{method,headers,body:data===undefined?undefined:JSON.stringify(data),signal:AbortSignal.timeout(12000),cache:'no-store'});
  let j={};try{j=await response.json();}catch{}
  if(!response.ok)throw fail(response.status,j?.error_code||j?.code||'',response.status===429?'Too many sign-in attempts. Wait a little and try again.':'Supabase could not complete the sign-in request.');
  return j;
 };
 const cookies=readCookies(req);
 async function renew(token){
  if(!clean(token))return null;
  try{return saveCookies(res,await auth('/token?grant_type=refresh_token',{method:'POST',data:{refresh_token:token}}));}
  catch(e){if(revoked.has(e.code))return null;throw e;}
 }
 async function restore(){
  const access=cookies[ACCESS],refresh=cookies[REFRESH];
  if(!clean(refresh)){if(access||refresh)clearCookies(res);return null;}
  if(jwt(access)&&expiry(access)>now()+90){
   try{await auth('/user',{token:access});return {access_token:access,expires_at:expiry(access)};}
   catch(e){if(![401,403].includes(e.status))throw e;}
  }
  const session=await renew(refresh);if(!session)clearCookies(res);return session;
 }
 try{
  switch(body.action){
   case 'restore':return res.status(200).json({session:await restore()});
   case 'migrate':{
    if(!clean(body.refresh_token))return res.status(400).json({error:'Invalid saved sign-in.'});
    // Prefer the current cookie session when another same-origin tab has already migrated.
    const existing=await restore();if(existing)return res.status(200).json({session:existing});
    const session=await renew(body.refresh_token);return res.status(200).json({session});
   }
   case 'adopt':{
    if(!clean(body.refresh_token))return res.status(400).json({error:'Invalid sign-in link.'});
    const session=await renew(body.refresh_token);if(!session)return res.status(401).json({error:'That sign-in link is no longer valid. Use your password or request a new email.',code:'otp_expired'});
    return res.status(200).json({session});
   }
   case 'password':{
    const email=typeof body.email==='string'?body.email.trim().toLowerCase():'',password=body.password;
    if(!email||email.length>254||typeof password!=='string'||!password||password.length>1024)return res.status(400).json({error:'Enter your email and password.'});
    const s=await auth('/token?grant_type=password',{method:'POST',data:{email,password}});return res.status(200).json({session:saveCookies(res,s)});
   }
   case 'verify':{
    let data;
    if(typeof body.token_hash==='string'&&/^[A-Za-z0-9_-]{20,256}$/.test(body.token_hash))data={token_hash:body.token_hash,type:'email'};
    else if(typeof body.email==='string'&&body.email.length<=254&&typeof body.token==='string'&&/^\d{6,10}$/.test(body.token))data={email:body.email.trim().toLowerCase(),token:body.token,type:'email'};
    else return res.status(400).json({error:'Invalid sign-in proof.'});
    return res.status(200).json({session:saveCookies(res,await auth('/verify',{method:'POST',data}))});
   }
   case 'logout':{
    const current=await restore();
    if(current){try{await auth('/logout?scope=local',{method:'POST',token:current.access_token});}catch(e){if(![401,403].includes(e.status))throw e;}}
    clearCookies(res);return res.status(200).json({session:null});
   }
   default:return res.status(400).json({error:'Invalid sign-in action.'});
  }
 }catch(e){
  if(e.code==='invalid_credentials')return res.status(401).json({error:'Email or password not accepted.',code:e.code});
  if(e.code==='otp_expired')return res.status(403).json({error:'The email link or code has already been used or expired.',code:e.code});
  if(e.status===429)return res.status(429).json({error:e.message,code:e.code});
  if(body.action==='password'&&e.status===400)return res.status(401).json({error:'Email or password not accepted.'});
  return res.status(503).json({error:'Sign-in service is temporarily unavailable. Your saved session has not been deleted.'});
 }
};

const crypto=require('node:crypto');
module.exports=async function(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='POST')return res.status(405).json({error:'POST required.'});
 const token=req.headers.authorization;
 if(typeof token!=='string'||!/^Bearer [A-Za-z0-9._-]+$/.test(token))return res.status(401).json({error:'Sign in first.'});
 const url=process.env.SUPABASE_URL,key=process.env.SUPABASE_PUBLISHABLE_KEY;
 if(!url||!key)return res.status(503).json({error:'League database configuration unavailable.'});
 const api=async path=>{const r=await fetch(url.replace(/\/$/,'')+path,{headers:{apikey:key,Authorization:token}});if(!r.ok)throw Error('Authorization or database request failed.');return r.json();};
 try{
 const user=await api('/auth/v1/user'),access=await api('/rest/v1/member_access?select=player_id,email'),own=access.find(a=>a.email.toLowerCase()===user.email?.toLowerCase());
 if(!own)return res.status(403).json({error:'Administrator access required.'});
 const players=await api('/rest/v1/players?select=id,is_admin');
 if(!players.some(p=>p.id===own.player_id&&p.is_admin))return res.status(403).json({error:'Administrator access required.'});
 if(!process.env.RESEND_API_KEY||!process.env.RECAP_FROM_EMAIL)return res.status(503).json({error:'Direct email is not configured. Use Prepare weekly email to send through your mail app.'});
 const b=typeof req.body==='string'?JSON.parse(req.body):req.body||{},week=Number(b.week),body=String(b.body||'');
 if(!Number.isInteger(week)||week<1||week>104||body.length>16000||!body.startsWith('THE SUNDAY SCORECARD | Garage Golf League\nWeek '+week+' · '))return res.status(400).json({error:'Invalid recap.'});
 const weeks=await api('/rest/v1/weeks?week=eq.'+week+'&select=week,is_open');
 if(!weeks[0]?.is_open)return res.status(400).json({error:'Select an assigned league week.'});
 const emails=[...new Set(access.map(a=>a.email.trim().toLowerCase()).filter(e=>/^[^\s,;?&]+@[^\s,;?&]+\.[^\s,;?&]+$/.test(e)))].sort();
 if(!emails.length||emails.length>100)return res.status(400).json({error:'No valid recipients, or too many recipients.'});
 const subject='Garage Golf | Week '+week+' recap',payload=emails.map(to=>({from:process.env.RECAP_FROM_EMAIL,to:[to],subject,text:body}));
 const idem=crypto.createHash('sha256').update(JSON.stringify(payload)).digest('hex');
 const result=await fetch('https://api.resend.com/emails/batch',{method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'garage-golf-'+idem},body:JSON.stringify(payload)});
 if(!result.ok)return res.status(502).json({error:'Email provider rejected the request. Check the sender configuration or use your email app.'});
 return res.status(200).json({accepted:emails.length});
 }catch(e){return res.status(500).json({error:'Unable to prepare or send recap. Check your session and configuration.'});}
};
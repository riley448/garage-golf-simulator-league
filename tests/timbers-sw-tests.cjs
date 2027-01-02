const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const base=__dirname+'/../garage-golf-upload/',source=fs.readFileSync(base+'sw.js','utf8'),html=fs.readFileSync(base+'index.html','utf8');
const handlers={},files=new Map();let online=true,requests=0;
const cache={put:async(k,v)=>files.set(typeof k==='string'?k:new URL(k.url).pathname,v),match:async k=>files.get(k)};
const self={location:{origin:'https://golf.test'},addEventListener:(n,fn)=>handlers[n]=fn,skipWaiting:async()=>{},clients:{claim:async()=>{}}};
const ctx={self,caches:{open:async()=>cache,keys:async()=>[]},URL,AbortController,setTimeout,clearTimeout,Response:{error:()=>({ok:false})},fetch:async(p)=>{requests++;if(!online)throw Error('offline');return {ok:true,url:p,clone(){return this}}}};
vm.createContext(ctx);vm.runInContext(source,ctx);
function trigger(n,req){let p;handlers[n]({request:req,waitUntil:x=>p=x,respondWith:x=>p=x});return p}
(async()=>{await trigger('install');await trigger('activate');
 for(let m of html.matchAll(/(?:src|href)="([^"]+\?v=\d+)"/g))assert(files.has('/'+m[1].replace(/^\//,'')),m[1]);
 online=false;let prior=requests;
 for(const [url,mode] of [['/','navigate'],['/index.html','navigate'],['/timbers-offline.js?v=1','cors'],['/timbers-ui.js?v=3','cors'],['/app.js?v=25','cors'],...['dream','pineview','nightmare','owosso'].map(n=>['/assets/gps-'+n+'.json?v=1','cors']),['/course-gps.js?v=1','cors'],['/course-gps-core.js?v=1','cors'],['/course-gps.css?v=1','cors']]){
  const result=await trigger('fetch',{url:'https://golf.test'+url,method:'GET',mode});assert(result?.ok,url);
 }
 assert.equal(requests,prior);assert.equal(trigger('fetch',{url:'https://golf.test/api/session',method:'POST',mode:'cors'}),undefined);
 assert.equal(trigger('fetch',{url:'https://api.example.com/rest/v1/timbers_scores',method:'GET',mode:'cors'}),undefined);
 console.log('PASS all versioned shell assets precached, offline navigation + scripts without network, auth/data APIs never cached');
})().catch(e=>{console.error(e);process.exitCode=1});

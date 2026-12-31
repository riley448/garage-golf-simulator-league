const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const script=fs.readFileSync(__dirname+'/offline-register.js','utf8');
const html=fs.readFileSync(__dirname+'/index.html','utf8');
assert(html.includes('id="app-update"')&&html.includes('offline-register.js?v=2'));
function setup(hash='#home',controller=true){
 const w={},d={},s={},buttonEvents={};let reloads=0,updates=0,registers=0,confirms=0,allow=false;
 const button={addEventListener:(k,v)=>buttonEvents[k]=v,disabled:false},status={textContent:''};
 const doc={readyState:'complete',hidden:false,addEventListener:(k,v)=>d[k]=v,getElementById:k=>k==='app-update'?button:status};
 const sw={controller:controller?{}:null,addEventListener:(k,v)=>s[k]=v,register:async(path,opts)=>{assert.equal(path,'/sw.js');assert.equal(opts.updateViaCache,'none');registers++;return {update:async()=>{updates++}}}};
 const location={hash,search:'',reload:()=>reloads++},navigator={serviceWorker:sw,onLine:true};
 vm.runInNewContext(script,{navigator,document:doc,window:{addEventListener:(k,v)=>w[k]=v},location,Date,confirm:()=>{confirms++;return allow;},setTimeout,clearTimeout});
 return {w,d,s,buttonEvents,doc,location,navigator,status,allow:()=>allow=true,get reloads(){return reloads},get updates(){return updates},get registers(){return registers},get confirms(){return confirms}};
}
(async()=>{
 const wait=()=>new Promise(r=>setImmediate(r));
 let t=setup();await wait();assert.equal(t.registers,1);assert.equal(t.updates,1);t.s.controllerchange();assert.equal(t.reloads,1);t.w.focus();assert.equal(t.reloads,1);
 t=setup('#personal-round-abc');await wait();t.s.controllerchange();assert.equal(t.reloads,0);assert(t.status.textContent.includes('Update ready'));await t.buttonEvents.click();assert.equal(t.reloads,0);assert.equal(t.confirms,1);t.allow();await t.buttonEvents.click();assert.equal(t.reloads,1);
 t=setup();await wait();t.doc.hidden=true;t.s.controllerchange();assert.equal(t.reloads,0);t.doc.hidden=false;t.d.visibilitychange();assert.equal(t.reloads,1);
 t=setup('#home',false);await wait();t.s.controllerchange();assert.equal(t.reloads,0);t.navigator.onLine=false;await t.buttonEvents.click();assert.equal(t.reloads,0);assert(t.status.textContent.includes('internet'));
 t=setup();await wait();t.location.search='?code=auth';t.s.controllerchange();assert.equal(t.reloads,0);
 console.log('PASS PWA update on resume, no forced mid-round reload, offline and first-install safeguards, callback safety, manual refresh');
})().catch(e=>{console.error(e);process.exit(1)});

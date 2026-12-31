'use strict';
// Updating the app must never clear sessions, pending rounds, or other player data.
(()=>{
 const sw=navigator.serviceWorker,button=document.getElementById('app-update'),status=document.getElementById('app-update-status');
 let reg=null,pending=false,reloading=false,checking=null,last=0;
 const hadController=!!sw?.controller;
 const home=()=>!location.hash||location.hash==='#home';
 const notice=t=>{if(status)status.textContent=t;};
 const reload=()=>{if(reloading)return;reloading=true;location.reload();};
 const safeAuto=()=>{if(pending&&home()&&!document.hidden&&!location.search&&!reloading)reload();};
 async function check(force=false){
  if(!sw||navigator.onLine===false)return;
  if(checking)return checking;
  if(!force&&Date.now()-last<45000)return;
  last=Date.now();
  checking=(async()=>{
   if(!reg)reg=await sw.register('/sw.js',{updateViaCache:'none'});
   // A suspended standalone iOS app may not navigate on reopen; explicitly check.
   await reg.update();
  })();
  try{await checking;}finally{checking=null;}
 }
 function resume(){safeAuto();if(!document.hidden)check().catch(()=>{});}
 if(sw){
  sw.addEventListener('controllerchange',()=>{
   if(!hadController)return; // first installation is not an update
   pending=true;notice('Update ready. Reload after saving any score.');safeAuto();
  });
  window.addEventListener('pageshow',resume);
  window.addEventListener('focus',resume);
  window.addEventListener('online',resume);
  document.addEventListener('visibilitychange',resume);
  if(document.readyState==='complete')resume();else window.addEventListener('load',resume,{once:true});
 }
 if(button)button.addEventListener('click',async()=>{
  if(reloading)return;
  if(!home()&&!confirm('Reload Garage Golf? Save any unsaved hole or form first.'))return;
  if(navigator.onLine===false){notice('Connect to the internet to check for updates.');return;}
  button.disabled=true;notice('Checking for updates…');
  try{await check(true);
   // Let a newly installing worker finish before reloading. Never force a mid-round reload.
   const worker=reg?.installing||reg?.waiting;
   if(worker&&worker.state!=='activated'&&worker.state!=='redundant'){
    await new Promise(resolve=>{const done=()=>{clearTimeout(timer);worker.removeEventListener('statechange',changed);resolve();};const changed=()=>{if(['activated','redundant'].includes(worker.state))done();};const timer=setTimeout(done,8000);worker.addEventListener('statechange',changed);changed();});
   }
   reload();
  }catch{notice('Could not check the server. Try again when connected.');button.disabled=false;}
 });
})();

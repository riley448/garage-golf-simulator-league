'use strict';
const CACHE='garage-golf-static-gps-v3';
const FILES=["/", "/index.html", "/apple-touch-icon.png", "/assets/league-crest.webp", "/manifest.webmanifest?v=2", "/style.css?v=27", "/config.js?v=2", "/scoring.js?v=3", "/awards.js?v=3", "/roast.js?v=1", "/clubhouse.js?v=5", "/trip-scoring.js?v=1", "/wolf.js?v=1", "/contests.js?v=1", "/game-engine.js?v=2", "/quick-formats.js?v=1", "/ryder.js?v=1", "/round-deck.js?v=2", "/round-offline.js?v=2", "/golf-finish.js?v=2", "/game-ui.js?v=9", "/trip.js?v=9", "/app-shell.js?v=9", "/club-planner.js?v=3", "/strokes-gained.js?v=1", "/golfkit-client.js?v=2", "/personal-golf-core.js?v=4", "/performance-lab.js?v=1", "/personal-golf.js?v=9", "/field-goals.js?v=2", "/round-stories.js?v=3", "/clubhouse-plus.js?v=1", "/app.js?v=25", "/offline-register.js?v=2","/timbers.css?v=2","/timbers-engine.js?v=1","/timbers-offline.js?v=1","/timbers-ui.js?v=3","/assets/timbers-wordmark.webp","/course-gps-core.js?v=1","/course-gps.js?v=1","/course-gps.css?v=1","/assets/gps-dream.json?v=1","/assets/gps-pineview.json?v=1","/assets/gps-nightmare.json?v=1","/assets/gps-owosso.json?v=1"];
self.addEventListener('install',e=>e.waitUntil((async()=>{const c=await caches.open(CACHE);for(const p of FILES){try{const res=await fetch(p,{cache:'reload'});if(!res.ok)throw Error('Asset not available');await c.put(p,res);}catch(e){if(!p.includes('crest.webp')&&!p.includes('apple-touch-icon.png'))throw e;}}await self.skipWaiting();})()));
self.addEventListener('activate',e=>e.waitUntil((async()=>{for(const k of await caches.keys())if(k.startsWith('garage-golf-static-')&&k!==CACHE)await caches.delete(k);await self.clients.claim();})()));
// A complete versioned shell is cache-first, including navigation. This avoids
// mixing versions or waiting on weak cellular service. The update registrar checks
// sw.js online; the new worker installs all assets before switching versions.
self.addEventListener('fetch',e=>{
 const u=new URL(e.request.url);if(e.request.method!=='GET'||u.origin!==self.location.origin)return;
 const path=u.pathname+u.search,nav=e.request.mode==='navigate';
 if(!FILES.includes(path)&&!nav)return;if(nav&&!['/','/index.html'].includes(u.pathname))return;
 e.respondWith((async()=>{
  const c=await caches.open(CACHE),key=nav?'/':path,saved=await c.match(key);
  if(saved)return saved;
  const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),3500);
  try {const res=await fetch(e.request,{cache:nav?'no-store':'no-cache',signal:ctrl.signal});
   if(res.ok){await c.put(key,res.clone());return res;}return saved||res;
  }catch{return saved||Response.error();}finally{clearTimeout(timer);}
 })());
});

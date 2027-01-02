'use strict';
// One optional GPS workspace across outdoor rounds. Scores and scoring state are never mutated.
const CourseGPS=(()=>{
 const C=CourseGPSCore,CACHE='garage-golf-course-maps-v1',SHELL='garage-golf-static-gps-v3',P='/assets/gps-';
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const normalize=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const packs=[{id:'dream',name:'The Dream',aliases:['the dream','the dream gc','the dream golf course','dream','dream golf course']},{id:'nightmare',name:'The Nightmare',aliases:['the nightmare','the nightmare gc','the nightmare golf course','nightmare','nightmare golf course']},{id:'pineview',name:'Pineview Highlands',aliases:['pineview highlands','pine view highlands','pineview','pineview highlands golf course','pine view highlands golf course']},{id:'owosso',name:'Owosso Country Club',aliases:['owosso country club','owosso cc']}];
 const packFor=(name,state='')=>!state||state==='MI'?packs.find(p=>p.aliases.includes(normalize(String(name||'').split(' · ')[0]))):null;
 const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
 const member=()=>typeof session!=='undefined'&&session?.access_token&&typeof me!=='undefined'&&me;
 const button=(context,label='GPS / Map')=>'<button type="button" class="gg-gps-launch secondary" data-gg-gps="'+esc(JSON.stringify({key:String(context.key||''),course:String(context.course||''),hole:Number(context.hole)||1,par:context.par??null,yardage:context.yardage??null,tee:context.tee||'',state:context.state||'',trustedPack:!!context.trustedPack,golfkitId:context.golfkitId||null}))+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s7-6 7-12a7 7 0 1 0-14 0c0 6 7 12 7 12Z"/><circle cx="12" cy="9" r="2.4"/></svg>'+esc(label)+'</button>';
 let dialog=null,ctx=null,map=null,mapName='',mapSaved=false,holeNo=1,pos=null,target=null,watch=null,watchOn=false,lastFix=0,status='',busy=false,search=[],gkSearch=[],gkId=null,gkLabel='',live=null,onlineMap=null,projection=null,epoch=0,opener=null,sessionOwner=null,sourceMap=null,selectedState='MI',uiCourse='',tick=null,ball=null;
 const states='AL AK AZ AR CA CO CT DE FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY DC'.split(' ');
 const d=id=>dialog?.querySelector('#cg-'+id);
 function cacheUrl(c){return new URL('/__gg_public_course_map__/'+encodeURIComponent(c.key+'|'+normalize(c.course)+'|'+c.state),location.origin).href;}
 async function cached(c){try{const s=await caches.open(CACHE),r=await s.match(cacheUrl(c));if(!r)return null;const j=await r.json(),m=C.validate(j.map);return m?{map:m,name:j.name,state:j.state,ref:j.ref}:null;}catch{return null;}}
 async function persist(c,record){const m=C.validate(record.map);if(!m)throw Error('No usable mapped geometry returned.');const data={name:record.name,state:record.state,ref:record.ref||null,map:m};const s=await caches.open(CACHE),k=cacheUrl(c);await s.put(k,new Response(JSON.stringify(data),{headers:{'Content-Type':'application/json'}}));if(!await s.match(k))throw Error('Device did not retain the map.');return data;}
 async function publicPack(p){const url=P+p.id+'.json?v=1';let response;
  try{const shell=await caches.open(SHELL);response=await shell.match(url);}catch{}
  if(!response){if(!online())throw Error('Course map not downloaded. Connect and update the app.');response=await fetch(url);}
  if(!response.ok)throw Error('Course package unavailable.');const x=await response.json(),m=C.unpack(x);if(!m)throw Error('Course geometry invalid.');return {map:m,name:x.name,state:x.state,ref:x.ref};
 }
 async function authMap(params){if(!online()||!member())throw Error('Connect and sign in to download a new course.');if(typeof nearExpiry==='function'&&nearExpiry()&&!await refresh())throw Error('Reconnect your sign-in.');const r=await fetch('/api/osm-golf?'+new URLSearchParams(params),{headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});const j=await r.json();if(!r.ok)throw Error(j.error||'Course map unavailable.');return j;}
 const current=t=>dialog&&epoch===t&&sessionOwner===(typeof me==='undefined'?null:me?.id);
 const n=v=>Number.isFinite(v)?Math.round(v):'—';
 function say(s){status=s;if(d('status'))d('status').textContent=s;}
 function draw(){
  if(!dialog||!ctx)return;
  const p=packFor(ctx.course,ctx.state),c=map?C.coverage(map):null;
  dialog.innerHTML='<div class="cg-shell"><header class="cg-header"><div><small>GARAGE GOLF · GPS</small><h2>'+esc(ctx.course)+'</h2></div><button type="button" id="cg-close" class="cg-close" aria-label="Close GPS">✕</button></header><div class="cg-content">'+
  '<div class="cg-hole"><button id="cg-prev" '+(holeNo===1?'disabled':'')+' aria-label="Previous map hole">‹</button><div><strong>Hole '+holeNo+'</strong><small>'+esc(holeNo===ctx.hole?[ctx.par?'Par '+ctx.par:'',ctx.yardage?ctx.yardage+' yd from tee':'',ctx.tee].filter(Boolean).join(' · '):'Map preview · scorecard unchanged')+'</small></div><button id="cg-next" '+(holeNo===18?'disabled':'')+' aria-label="Next map hole">›</button></div>'+
  '<div class="cg-map-state"><span class="cg-chip '+(mapSaved?'ready':'')+'">'+(mapSaved?'MAP SAVED OFFLINE':map?'MAP LOADED':'MAP NOT DOWNLOADED')+'</span><span class="cg-chip">'+(online()?'Connected':'Offline')+'</span></div>'+
  '<div id="cg-visual"></div><div class="cg-locate"><button id="cg-watch" class="button">'+(watchOn?'Stop live GPS':'Enable live GPS')+'</button><button id="cg-clear" class="secondary" '+(!target?'disabled':'')+'>Clear target</button></div><div class="cg-ball-actions"><button id="cg-mark" class="secondary">Mark my ball</button><button id="cg-unmark" class="secondary" '+(!ball?'disabled':'')+'>Clear ball mark</button></div>'+
  '<div id="cg-results"></div><p id="cg-status" class="cg-status" role="status">'+esc(status)+'</p>'+
  '<details class="cg-details" '+(!map||search.length?'open':'')+'><summary>Course map &amp; offline download</summary>'+
  (map?'<p><b>'+esc(mapName)+'</b> · '+c.paths+'/18 mapped hole paths · '+c.greens+'/18 mapped greens. '+(mapSaved?'Available from this phone without internet.':'Save this map before leaving service.')+'</p><button id="cg-save" class="secondary" '+(mapSaved||busy?'disabled':'')+'>'+ (mapSaved?'Downloaded ✓':'Download for offline')+'</button>':'<p>Download actual public course geometry while connected. No service is needed to calculate distances from a saved map.</p>')+
  (p?'<button id="cg-pack" class="secondary" '+(busy?'disabled':'')+'>Use '+esc(p.name)+' · Michigan map</button>':'')+
  '<label>Course name<input id="cg-course" maxlength="80" value="'+esc(uiCourse||ctx.course)+'"></label><label>State<select id="cg-state">'+states.map(x=>'<option '+(x===selectedState?'selected':'')+'>'+x+'</option>').join('')+'</select></label><button id="cg-search" class="secondary" '+(busy||!online()?'disabled':'')+'>Search course maps</button>'+
  search.map((r,i)=>'<button class="cg-choice secondary" data-cg-map="'+i+'">'+esc(r.name+(r.city?' · '+r.city:''))+' · '+esc(selectedState)+'</button>').join('')+'</details>'+
  '<details class="cg-details" '+(gkSearch.length||gkId||onlineMap?'open':'')+'><summary>Online GolfKit yardages &amp; satellite</summary><p>Optional provider data needs internet and active coverage. Your location is shared with GolfKit only on request; it is not cached.</p>'+
  (gkId?'<p><b>'+esc(gkLabel||ctx.course)+'</b></p><button id="cg-gk-live" class="secondary" '+(!online()||busy||!pos?'disabled':'')+'>Get green &amp; hazard yardages</button><button id="cg-satellite" class="secondary" '+(!online()||busy?'disabled':'')+'>Satellite map</button>':'')+
  '<button id="cg-gk-search" class="secondary" '+(!online()||busy?'disabled':'')+'>Find course in GolfKit</button>'+gkSearch.map((r,i)=>'<button class="cg-choice secondary" data-cg-gk="'+i+'">'+esc(r.name+(r.place?' · '+r.place:''))+'</button>').join('')+
  (onlineMap?'<img class="cg-satellite" alt="Online satellite view of hole '+holeNo+'" referrerpolicy="no-referrer" src="'+esc(onlineMap)+'"><small>© Mapbox · © OpenStreetMap contributors</small>':'')+'</details>'+
  '<p class="cg-attribution"><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">© OpenStreetMap contributors · ODbL</a> · Mapped estimates, not surveyed pin positions. Coverage varies. No elevation or club assistance in shared competition GPS.</p></div><footer class="cg-footer"><button id="cg-return" class="button">Return to scorecard / leaderboard</button></footer></div>';
  d('close').onclick=close;d('return').onclick=close;d('watch').onclick=toggleWatch;d('clear').onclick=()=>{target=null;updateVisual();};d('mark').onclick=()=>{if(pos&&Date.now()-pos.time<60000&&pos.accuracy<=60){ball={lat:pos.lat,lon:pos.lon};say('Ball marked. Move to measure straight-line shot distance.');updateVisual();}};d('unmark').onclick=()=>{ball=null;updateVisual();};d('prev').onclick=()=>changeHole(-1);d('next').onclick=()=>changeHole(1);
  if(d('course'))d('course').oninput=e=>uiCourse=e.target.value;if(d('state'))d('state').onchange=e=>{selectedState=e.target.value;search=[];};
  if(d('save'))d('save').onclick=()=>task(async t=>{const rec=await persist(ctx,{map,name:mapName,state:selectedState});if(current(t)){mapSaved=true;say('Map saved for offline play.');}});
  if(d('pack'))d('pack').onclick=()=>task(async t=>{const rec=await publicPack(p);if(current(t))await useMap(rec,t,true);});
  d('search').onclick=()=>task(async t=>{const j=await authMap({action:'search',q:uiCourse||ctx.course,state:selectedState});if(current(t)){search=Array.isArray(j.courses)?j.courses:[];say(search.length?'Select the correct course.':'No course found. Try a shorter name or verify state.');}});
  dialog.querySelectorAll('[data-cg-map]').forEach(b=>b.onclick=()=>task(async t=>{const r=search[Number(b.dataset.cgMap)];if(!r)return;const m=await authMap({action:'map',type:r.type,id:r.id,lat:r.lat,lon:r.lon});if(current(t))await useMap({map:m,name:r.name,state:selectedState,ref:r},t,true);}));
  d('gk-search').onclick=()=>task(async t=>{const rows=GarageGolfKit.courses(await GarageGolfKit.request('search',{query:ctx.course+' '+(ctx.state||selectedState)}));if(current(t)){gkSearch=rows;say(rows.length?'Select the correct GolfKit course.':'GolfKit has no matching course.');}});
  dialog.querySelectorAll('[data-cg-gk]').forEach(b=>b.onclick=()=>{const r=gkSearch[Number(b.dataset.cgGk)];if(r){gkId=r.id;gkLabel=r.name;gkSearch=[];live=null;onlineMap=null;draw();}});
  if(d('gk-live'))d('gk-live').onclick=()=>task(async t=>{if(!pos||pos.accuracy>60||Date.now()-pos.time>60000)throw Error('Enable GPS and wait for a recent accurate fix.');const args={courseId:gkId,hole:holeNo,latitude:pos.lat,longitude:pos.lon};const y=GarageGolfKit.yards(await GarageGolfKit.request('green',args));let hs=[];try{hs=GarageGolfKit.hazards(await GarageGolfKit.request('hazards',args));}catch{}if(current(t)){live={yards:y,hazards:hs,at:Date.now(),position:{...pos}};say(y?'Online yardages updated.':'No recognized GolfKit green distances.');}});
  if(d('satellite'))d('satellite').onclick=()=>task(async t=>{const url=GarageGolfKit.imageUrl(await GarageGolfKit.request('map',{courseId:gkId,hole:holeNo}));if(current(t)){onlineMap=url;say(url?'Online satellite image loaded.':'No satellite image available.');}});
  updateVisual();
 }
 async function useMap(rec,t,save){const m=C.validate(rec.map);if(!m)throw Error('No usable course geometry.');map=m;mapName=rec.name;mapSaved=false;sourceMap=rec;target=null;ball=null;selectedState=rec.state||selectedState;
  if(save){try{await persist(ctx,rec);if(current(t)){mapSaved=true;say('Course map saved for offline play.');}}catch(e){if(current(t))say('Map loaded, but offline storage could not be verified: '+e.message);}}
 }
 async function task(work){if(busy||!ctx)return;busy=true;const t=epoch;try{await work(t);}catch(e){if(current(t))say(e.message||'Request unavailable.');}finally{if(current(t)){busy=false;draw();}}}
 function changeHole(delta){if(busy)return;holeNo=Math.max(1,Math.min(18,holeNo+delta));target=null;ball=null;live=null;onlineMap=null;draw();}
 function stopWatch(){if(watch!==null)try{navigator.geolocation.clearWatch(watch);}catch{}watch=null;watchOn=false;}
 function toggleWatch(){
  if(watchOn){stopWatch();say('Live GPS paused. Last position is labeled.');draw();return;}
  if(!navigator.geolocation){say('GPS is unavailable on this device.');return;}
  const t=epoch;watchOn=true;say('Waiting for a GPS fix…');try{watch=navigator.geolocation.watchPosition(x=>{
   if(!current(t))return;const e=x.coords;if(!Number.isFinite(e.latitude)||!Number.isFinite(e.longitude)||!Number.isFinite(e.accuracy))return;
   pos={lat:e.latitude,lon:e.longitude,accuracy:e.accuracy,time:x.timestamp||Date.now()};if(Date.now()-lastFix>650){lastFix=Date.now();updateVisual();}
  },e=>{if(!current(t))return;say(e.code===1?'Allow location in your phone settings.':'Waiting for GPS. Move outdoors and try again.');if(e.code===1){stopWatch();draw();}},{enableHighAccuracy:true,maximumAge:3000,timeout:20000});}catch{stopWatch();say('Unable to access GPS. Check location permissions.');}draw();
 }
 function updateVisual(){
  if(!dialog||!ctx||!d('visual'))return;
  const h=map?C.hole(map,holeNo):null,fix=pos&&Date.now()-pos.time<60000,accurate=fix&&pos.accuracy<=60,
   onCourse=accurate&&map?.center&&C.yards(pos,map.center)<2500,usable=accurate&&(!map?.center||onCourse);
  const result=map&&usable?C.greenYards(map,holeNo,pos):null,measure=target&&usable?C.measure(pos,target,h?.center):null,hs=map&&usable?C.hazards(map,holeNo,pos,target):[];
  const v=d('visual');projection=map?PersonalGolfCore.projection(map,holeNo,[],usable?pos:null,340,390):null;
  if(projection){
   const p=projection,xy=q=>{const t=p.project(q);return t.x.toFixed(1)+','+t.y.toFixed(1)},dot=(q,fill,r)=>{const t=p.project(q);return '<circle cx="'+t.x.toFixed(1)+'" cy="'+t.y.toFixed(1)+'" r="'+r+'" fill="'+fill+'" stroke="#fff" stroke-width="1.7"/>'};
   const colors={boundary:'#284b39',rough:'#315b43',fairway:'#78a66a',tee:'#9fca86',green:'#b8d68b',bunker:'#f1d6a3',water:'#528eb5',water_hazard:'#528eb5',lateral_water_hazard:'#528eb5'};
   let poly=['boundary','rough','water','water_hazard','lateral_water_hazard','fairway','bunker','tee','green'].flatMap(k=>p.features.filter(f=>f.kind===k&&f.points.length>=3).map(f=>'<polygon points="'+f.points.map(xy).join(' ')+'" fill="'+colors[k]+'" fill-opacity="'+(k==='boundary'?'.4':'.94')+'" stroke="'+colors[k]+'" stroke-width=".7"/>')).join('');
   const line=(a,b,stroke,dash='')=>'<polyline points="'+xy(a)+' '+xy(b)+'" fill="none" stroke="'+stroke+'" stroke-width="2.1" '+(dash?'stroke-dasharray="'+dash+'"':'')+'/>';
   v.innerHTML='<div class="cg-map-frame"><div class="cg-map-hint">'+(h?'Tap a target to measure':'Course overview · hole path unavailable')+'</div><svg id="cg-svg" viewBox="0 0 340 390" role="img" aria-label="Map of hole '+holeNo+'">'+poly+(h?'<polyline points="'+h.line.map(xy).join(' ')+'" fill="none" stroke="#def3d6" stroke-width="1.4" stroke-dasharray="4 6"/>'+dot(h.tee,'#c7deab',3)+dot(h.center,'#edb74e',5):'')+(usable?dot(pos,'#65ccff',6):'')+(ball?(usable?line(ball,pos,'#80c8ea','5 4'):'')+dot(ball,'#b4d9ee',4):'')+(target?(usable?line(pos,target,'#f4be56','5 4'):'')+(h?line(target,h.center,'#edf7d3','4 5'):'')+dot(target,'#e6a237',5):'')+'</svg></div>';
   d('svg').onclick=e=>{if(!projection)return;try{const svg=d('svg');let q=svg.createSVGPoint();q.x=e.clientX;q.y=e.clientY;q=q.matrixTransform(svg.getScreenCTM().inverse());target=projection.invert(q.x,q.y);updateVisual();}catch{}};
  }else v.innerHTML='<div class="cg-map-empty"><strong>No downloaded map yet</strong><p>Choose a course below to load actual geometry.</p></div>';
  const r=d('results'),vals=result?result:{front:null,center:null,back:null},remote=live&&accurate&&pos&&Date.now()-live.at<60000&&C.yards(pos,live.position)<10?live:null;
  r.innerHTML='<div class="cg-yardages"><div><small>NEAR / FRONT</small><b>'+n(vals.front)+'</b></div><div class="cg-mid"><small>'+(result&&!result.mappedGreen?'MAPPED TARGET':'MIDDLE')+'</small><b>'+n(vals.center)+'</b></div><div><small>FAR / BACK</small><b>'+n(vals.back)+'</b></div></div><div class="cg-location-status">'+(pos?esc(!fix?'GPS fix stale · update location':pos.accuracy>60?'Low GPS accuracy ±'+Math.round(pos.accuracy)+' m':map?.center&&!onCourse?'Outside mapped course area · yardages withheld':'GPS ±'+Math.round(pos.accuracy)+' m · '+(watchOn?'Live position':'Last known position')):'GPS not enabled · yardages wait for a location fix')+'</div>'+
  (measure?'<div class="cg-measure"><strong>'+measure.to+' yd to target</strong>'+(measure.remaining!=null?'<span>'+measure.remaining+' yd target to green</span>':'')+'</div>':target?'<p class="cg-note">Target selected. Enable GPS to measure from your ball.</p>':'')+
  (ball&&usable?'<div class="cg-measure"><strong>'+Math.round(C.yards(ball,pos))+' yd from marked ball</strong><span>Straight-line distance</span></div>':'')+
  (hs.length?'<div class="cg-hazards"><h3>Mapped hazards</h3>'+hs.map(x=>'<div><span><i class="'+(x.name==='Water'?'water':'sand')+'"></i>'+esc(x.name+' '+x.side)+'</span><b>'+(x.carry!=null?x.reach+' reach · '+x.carry+' carry':x.near+' near · '+x.far+' far')+' yd</b></div>').join('')+'<small>Carry shown only where the selected line crosses a mapped hazard.</small></div>':'')+
  (live?'<div class="cg-provider"><h3>GolfKit · online '+(!remote?'(location changed; refresh)':'')+'</h3>'+(remote?'<div class="cg-yardages cg-provider-yards"><div><small>FRONT</small><b>'+n(remote.yards?.front)+'</b></div><div><small>MIDDLE</small><b>'+n(remote.yards?.center)+'</b></div><div><small>BACK</small><b>'+n(remote.yards?.back)+'</b></div></div>'+remote.hazards.map(x=>'<div class="cg-provider-row"><span>'+esc(x.name+' '+x.side)+'</span><b>'+n(x.reach)+' reach · '+n(x.carry)+' carry</b></div>').join(''):'<p>Request updated online distances if needed.</p>')+'</div>':'');
  if(d('clear'))d('clear').disabled=!target;if(d('mark'))d('mark').disabled=!usable;if(d('unmark'))d('unmark').disabled=!ball;
  if(d('gk-live'))d('gk-live').disabled=!online()||busy||!accurate;
 }
 async function open(context,initialMap=null,from=null){
  close();const t=++epoch;ctx={...context,key:String(context.key||context.course),course:String(context.course||'Course'),state:context.state||''};holeNo=Math.max(1,Math.min(18,Number(context.hole)||1));selectedState=ctx.state||'MI';uiCourse=ctx.course;sourceMap=null;map=null;mapName='';mapSaved=false;pos=null;target=null;ball=null;live=null;onlineMap=null;gkId=ctx.golfkitId||null;gkLabel=gkId?ctx.course:'';gkSearch=[];search=[];status='Loading saved map…';busy=true;lastFix=0;sessionOwner=typeof me==='undefined'?null:me?.id;opener=from;dialog=document.createElement('dialog');dialog.className='gg-gps-dialog';dialog.setAttribute('aria-label','On-course GPS and maps');document.body.append(dialog);dialog.addEventListener('cancel',e=>{e.preventDefault();close();});dialog.showModal?dialog.showModal():dialog.setAttribute('open','');draw();tick=setInterval(()=>{if(dialog&&pos)updateVisual();},5000);
  try{
   const rec=await cached(ctx);if(!current(t))return;
   if(rec){selectedState=rec.state||selectedState;map=rec.map;mapName=rec.name;mapSaved=true;sourceMap=rec;status='Downloaded map ready.';}
   else if(initialMap&&C.validate(initialMap)){await useMap({map:initialMap,name:ctx.course,state:selectedState},t,true);}
   else {const p=packFor(ctx.course,ctx.state);if(p&&ctx.trustedPack){const rec=await publicPack(p);if(!current(t))return;await useMap(rec,t,true);}else status='Choose and download your course map.';}
  }catch(e){if(current(t))status=e.message||'Map not downloaded.';}finally{if(current(t)){busy=false;draw();}}
 }
 function close(){epoch++;if(tick!==null)clearInterval(tick);tick=null;stopWatch();if(dialog){try{dialog.close();}catch{}dialog.remove();dialog=null;}if(opener?.isConnected)opener.focus({preventScroll:true});opener=null;ctx=null;map=null;pos=null;target=null;ball=null;projection=null;sourceMap=null;busy=false;}
 function hooks(){document.addEventListener('click',e=>{const b=e.target.closest?.('[data-gg-gps]');if(!b)return;e.preventDefault();try{open(JSON.parse(b.dataset.ggGps),null,b);}catch{};});
  window.addEventListener('hashchange',close);window.addEventListener('offline',()=>{if(dialog){say('Offline. Downloaded map and device GPS still work.');updateVisual();}});window.addEventListener('online',()=>{if(dialog){say('Connection restored.');updateVisual();}});
  document.addEventListener('visibilitychange',()=>{if(dialog&&document.hidden){stopWatch();say('GPS paused while app is backgrounded.');}else if(dialog)draw();});}
 if(typeof document!=='undefined'&&typeof window!=='undefined')hooks();
 return {button,open,close,packFor,cached,persist,publicPack};
})();

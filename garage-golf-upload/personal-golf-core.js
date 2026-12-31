'use strict';
// Math/data helpers independent of account, rendering and network.
const PersonalGolfCore=(()=>{
 const num=(v,min,max)=>v!==null&&v!==undefined&&v!==''&&Number.isFinite(Number(v))&&Number(v)>=min&&Number(v)<=max;
 const point=p=>!!p&&num(p.lat,-90,90)&&num(p.lon,-180,180);
 const rad=x=>x*Math.PI/180;
 function yards(a,b){if(!point(a)||!point(b))return null;const h=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;return Math.round(6371008.8*2*Math.asin(Math.sqrt(Math.min(1,Math.max(0,h))))/0.9144);}
 const sum=a=>a.reduce((s,v)=>s+v,0);
 const pct=(a,n)=>n?Math.round(100*a/n):null;
 const clubs=['Driver','3 Wood','5 Wood','7 Wood','2 Hybrid','3 Hybrid','4 Hybrid','5 Hybrid','2 Iron','3 Iron','4 Iron','5 Iron','6 Iron','7 Iron','8 Iron','9 Iron','PW','GW','SW','LW','Putter','Other'];
 const fields=['strokes','putts','gir','fairway_result','approach_miss','penalties','up_down','sand_save','shots'];
 const blank=(id,hole)=>({round_id:id,hole,strokes:null,putts:null,gir:null,fairway_result:null,approach_miss:null,penalties:null,up_down:null,sand_save:null,shots:[],revision:0});
 function values(row){const r=Object.fromEntries(fields.map(k=>[k,k==='shots'?(row[k]||[]):row[k]??null]));if(row.sg_states!=null)r.sg_states=row.sg_states;return r;}
 function canonical(x){if(Array.isArray(x))return x.map(canonical);if(x&&typeof x==='object')return Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])]));return x;}
 const same=(a,b)=>JSON.stringify(canonical(values(a)))===JSON.stringify(canonical(values(b)));
 function validate(row,par){const r=values(row);const int=(v,m,M)=>v==null||Number.isInteger(v)&&v>=m&&v<=M;
  if(!int(r.strokes,1,30)||!int(r.putts,0,30)||!int(r.penalties,0,30))throw Error('Use whole numbers within the allowed range.');
  if(r.strokes==null&&fields.filter(k=>k!=='strokes'&&k!=='shots').some(k=>r[k]!=null))throw Error('Enter strokes before saving statistics.');
  if(r.strokes!=null&&(r.putts??0)+(r.penalties??0)>r.strokes)throw Error('Putts and penalties cannot exceed strokes.');
  if(par===3&&r.fairway_result!=null)throw Error('Fairway tracking does not apply on par 3.');
  if(r.gir===true&&r.approach_miss!=null)throw Error('A green hit cannot also be a missed green.');
  if(r.sg_states!=null&&typeof GarageSG!=='undefined')r.sg_states=GarageSG.validate(r.sg_states);
  if(!Array.isArray(r.shots)||r.shots.length>40||r.shots.some(s=>typeof s.club!=='string'||!s.club||!point(s.start)||(s.end!=null&&!point(s.end))||(s.aim!=null&&!point(s.aim))||(s.kind!=null&&!['full','partial','recovery','putt'].includes(s.kind))))throw Error('Invalid shot data.');return r;
 }
 function stats(rounds,holes){const byId=new Map(rounds.map(r=>[r.id,r])),s={rounds:0,rounds18:0,rounds9:0,average18:null,average9:null,best18:null,holes:0,score:0,par:0,gir:0,girN:0,fir:0,firN:0,left:0,right:0,short:0,other:0,putts:0,puttsN:0,three:0,penalties:0,penaltiesN:0,up:0,upN:0,sand:0,sandN:0,puttsGir:0,puttsGirN:0,clubDistances:{},birdies:0,pars:0,bogeys:0,double:0};
  const totals=new Map(),dist=new Map();
  for(const h of holes){const r=byId.get(h.round_id);if(!r||r.status==='archived')continue;const par=r.pars[h.hole-r.start_hole];if(!par)continue;
   for(const shot of h.shots||[]){const d=yards(shot.start,shot.end);if(d==null||d<1)continue;if(!dist.has(shot.club))dist.set(shot.club,[]);dist.get(shot.club).push(d);}
   if(h.strokes==null)continue;s.holes++;s.score+=h.strokes;s.par+=par;
   const t=totals.get(r.id)||{count:0,score:0};t.count++;t.score+=h.strokes;totals.set(r.id,t);
   const delta=h.strokes-par;if(delta<0)s.birdies++;else if(delta===0)s.pars++;else if(delta===1)s.bogeys++;else s.double++;
   if(h.gir!=null){s.girN++;if(h.gir)s.gir++;}
   if(par>3&&h.fairway_result){s.firN++;if(h.fairway_result==='hit')s.fir++;else if(['left','right','short','other'].includes(h.fairway_result))s[h.fairway_result]++;}
   if(h.putts!=null){s.puttsN++;s.putts+=h.putts;s.three+=Number(h.putts>=3);if(h.gir===true){s.puttsGirN++;s.puttsGir+=h.putts;}}
   if(h.penalties!=null){s.penaltiesN++;s.penalties+=h.penalties;}
   if(h.up_down!=null){s.upN++;s.up+=Number(h.up_down);}
   if(h.sand_save!=null){s.sandN++;s.sand+=Number(h.sand_save);}
  }
  const a=[],b=[];for(const r of rounds){const t=totals.get(r.id);if(r.status!=='complete'||t?.count!==r.holes)continue;(r.holes===18?a:b).push(t.score);}
  s.rounds18=a.length;s.rounds9=b.length;s.rounds=a.length+b.length;s.average18=a.length?sum(a)/a.length:null;s.average9=b.length?sum(b)/b.length:null;s.best18=a.length?Math.min(...a):null;
  for(const [club,d] of dist){const sorted=d.sort((a,b)=>a-b),m=Math.floor(d.length/2);s.clubDistances[club]={count:d.length,median:d.length%2?d[m]:Math.round((d[m-1]+d[m])/2),longest:d.at(-1),low:sorted[Math.floor((sorted.length-1)*.2)],high:sorted[Math.ceil((sorted.length-1)*.8)]};}
  return s;
 }
 // Geographic geometry is from OSM. Nothing is invented where a course is not mapped.
 const points=f=>(f?.points||[]).filter(point);
 function holePath(map,hole){const matches=(map?.features||[]).filter(f=>f.kind==='hole'&&Number(f.ref)===hole&&points(f).length>=2);return matches.length===1?matches[0]:null;}
 function holeFields(map){const a=[];for(let i=1;i<=18;i++){const f=holePath(map,i);if(f)a.push({hole:i,par:num(f.par,3,6)?Number(f.par):null,si:num(f.si,1,18)?Number(f.si):null});}return a;}
 function projection(map,hole,shots=[],gps=null,W=340,H=430){
  const features=(map?.features||[]).filter(f=>points(f).length>1),path=holePath(map,hole),base=path?points(path):features.flatMap(points);
  const marks=shots.flatMap(s=>[s.start,s.end]).filter(point);if(!base.length&&!marks.length&&!point(gps))return null;
  let center=base[0]||marks[0]||gps,cos=Math.max(.1,Math.cos(rad(center.lat)));
  const raw=p=>({x:(p.lon-center.lon)*cos*111195,y:(center.lat-p.lat)*111195});
  // Place tee at bottom and green at top if unique mapped hole.
  const start=path&&raw(points(path)[0]),end=path&&raw(points(path).at(-1)),angle=start&&end?Math.atan2(end.y-start.y,end.x-start.x)+Math.PI/2:0;
  const rot=p=>{const v=raw(p);return {x:v.x*Math.cos(angle)+v.y*Math.sin(angle),y:-v.x*Math.sin(angle)+v.y*Math.cos(angle)};};
  let coords=[...base,...marks];if(point(gps)&&(!base.length||yards(gps,center)<1500))coords.push(gps);const xy=coords.filter(point).map(rot);
  let minX=Math.min(...xy.map(p=>p.x))-35,maxX=Math.max(...xy.map(p=>p.x))+35,minY=Math.min(...xy.map(p=>p.y))-35,maxY=Math.max(...xy.map(p=>p.y))+35;
  const scale=Math.min((W-12)/(maxX-minX),(H-12)/(maxY-minY)),ox=(W-(maxX-minX)*scale)/2,oy=(H-(maxY-minY)*scale)/2;
  const project=p=>{const v=rot(p);return {x:ox+(v.x-minX)*scale,y:oy+(v.y-minY)*scale};};
  const invert=(x,y)=>{const vx=(x-ox)/scale+minX,vy=(y-oy)/scale+minY,xx=vx*Math.cos(angle)-vy*Math.sin(angle),yy=vx*Math.sin(angle)+vy*Math.cos(angle);return {lat:Math.round((center.lat-yy/111195)*1e7)/1e7,lon:Math.round((center.lon+xx/(cos*111195))*1e7)/1e7,source:'map'};};
  const visible=features.filter(f=>{const pp=points(f).map(rot);return pp.length&&Math.max(...pp.map(p=>p.x))>=minX&&Math.min(...pp.map(p=>p.x))<=maxX&&Math.max(...pp.map(p=>p.y))>=minY&&Math.min(...pp.map(p=>p.y))<=maxY;});
  return {project,invert,features:visible,path,W,H};
 }
 function greenDistance(map,hole,position){const path=holePath(map,hole);if(!path||!point(position))return null;const center=points(path).at(-1);const greens=(map?.features||[]).filter(f=>f.kind==='green'&&points(f).length>2).map(f=>({p:points(f),near:Math.min(...points(f).map(p=>yards(p,center)))})).sort((a,b)=>a.near-b.near);const g=greens[0];const d={center:yards(position,center),near:null,far:null};if(g&&g.near<55){const ys=g.p.map(p=>yards(p,position));d.near=Math.min(...ys);d.far=Math.max(...ys);}return d;}
 function practiceClub(distances,target){if(!Number.isFinite(target)||target<25||target>400)return [];return Object.entries(distances).filter(([club,d])=>club!=='Putter'&&club!=='Other'&&d.count>=5&&Number.isFinite(d.median)).map(([club,d])=>({club,...d,delta:Math.abs(d.median-target)})).sort((a,b)=>a.delta-b.delta).slice(0,3);}
 return {practiceClub,yards,point,clubs,fields,blank,values,same,validate,stats,pct,projection,holePath,holeFields,greenDistance};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=PersonalGolfCore;

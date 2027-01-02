'use strict';
// Pure geographic helpers. Public OSM geometry is used as mapped, never invented.
const CourseGPSCore=(()=>{
 const valid=p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lon)&&Math.abs(p.lat)<=90&&Math.abs(p.lon)<=180;
 const kinds=new Set(['boundary','hole','fairway','green','tee','bunker','water','water_hazard','lateral_water_hazard','rough']);
 const R=6371008.8/0.9144,rad=x=>x*Math.PI/180;
 function yards(a,b){if(!valid(a)||!valid(b))return null;const h=Math.sin(rad(b.lat-a.lat)/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(rad(b.lon-a.lon)/2)**2;return R*2*Math.asin(Math.sqrt(Math.max(0,Math.min(1,h))));}
 const local=c=>{const k=R*Math.PI/180,co=Math.cos(rad(c.lat));return {xy:p=>({x:(p.lon-c.lon)*k*co,y:(p.lat-c.lat)*k}),point:p=>({lat:c.lat+p.y/k,lon:c.lon+p.x/(k*co)})}};
 const pts=f=>(f?.points||[]).filter(valid),len=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y),dot=(a,b)=>a.x*b.x+a.y*b.y,cross=(a,b)=>a.x*b.y-a.y*b.x,sub=(a,b)=>({x:a.x-b.x,y:a.y-b.y});
 function segDistance(p,a,b){const d=sub(b,a),n=dot(d,d),t=n?Math.max(0,Math.min(1,dot(sub(p,a),d)/n)):0;return len(p,{x:a.x+t*d.x,y:a.y+t*d.y});}
 function inside(p,poly){let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){let a=poly[i],b=poly[j];if((a.y>p.y)!==(b.y>p.y)&&p.x<(b.x-a.x)*(p.y-a.y)/(b.y-a.y)+a.x)yes=!yes;}return yes;}
 function edgeDistance(p,poly){if(inside(p,poly))return 0;return Math.min(...poly.map((a,i)=>segDistance(p,a,poly[(i+1)%poly.length])));}
 function lineDistance(p,line){return Math.min(...line.slice(1).map((x,i)=>segDistance(p,line[i],x)));}
 function centroid(poly){let sum=0,x=0,y=0;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],c=cross(a,b);sum+=c;x+=(a.x+b.x)*c;y+=(a.y+b.y)*c;}return Math.abs(sum)>1e-6?{x:x/(3*sum),y:y/(3*sum)}:{x:poly.reduce((t,p)=>t+p.x,0)/poly.length,y:poly.reduce((t,p)=>t+p.y,0)/poly.length};}
 function validate(map){if(!map||map.source!=='OpenStreetMap'||!Array.isArray(map.features)||map.features.length>500)return null;let pointCount=0;const features=[];for(const f of map.features){if(!kinds.has(f.kind)||!Array.isArray(f.points)||f.points.length<2||f.points.length>240||!f.points.every(valid))continue;pointCount+=f.points.length;if(pointCount>24000)return null;features.push({kind:f.kind,ref:String(f.ref||'').slice(0,12),par:String(f.par||'').slice(0,2),si:String(f.si||'').slice(0,2),points:f.points.map(p=>({lat:p.lat,lon:p.lon}))});}if(!features.length)return null;return {source:'OpenStreetMap',attribution:'© OpenStreetMap contributors',license:'ODbL',scope:map.scope==='nearby'?'nearby':'course',retrieved_at:String(map.retrieved_at||''),center:valid(map.center)?map.center:null,features};}
 function unpack(x){if(!x||x.v!==1||!Array.isArray(x.f)||!valid(x.center)||x.f.length>500||!x.f.every(f=>Array.isArray(f)&&Array.isArray(f[4])&&f[4].length>=4&&f[4].length<=480&&f[4].length%2===0&&f[4].every(Number.isFinite)))return null;const map={source:'OpenStreetMap',scope:'course',center:x.center,retrieved_at:x.date,features:x.f.map(f=>({kind:f[0],ref:f[1],par:f[2],si:f[3],points:Array.from({length:Math.floor(f[4].length/2)},(_,i)=>({lat:(Math.round(x.center.lat*1e6)+f[4][i*2])/1e6,lon:(Math.round(x.center.lon*1e6)+f[4][i*2+1])/1e6}))}))};return validate(map);}
 function hole(map,n){
  const paths=(map?.features||[]).filter(f=>f.kind==='hole'&&String(f.ref).trim()===String(n)&&pts(f).length>=2);
  if(paths.length!==1)return null;
  let path=paths[0],line=pts(path),a=line[0],b=line.at(-1),greens=(map.features||[]).filter(f=>f.kind==='green'&&pts(f).length>=3);
  const candidates=end=>{let p=local(end),o={x:0,y:0};return greens.map(f=>({f,d:edgeDistance(o,pts(f).map(p.xy))})).filter(g=>g.d<=48).sort((a,b)=>a.d-b.d)};
  const ga=candidates(a),gb=candidates(b); // OSM hole way is normally tee -> green.
  // Reverse only when the start clearly maps onto a green and the other end does not.
  if(ga[0]&&ga[0].d<12&&!gb.length){line=line.slice().reverse();[a,b]=[b,a];path={...path,points:line};}
  const cc=candidates(b),chosen=cc[0]&&(!cc[1]||cc[1].d-cc[0].d>7)?cc[0].f:null;
  let center=b;if(chosen){const p=local(b),poly=pts(chosen).map(p.xy);let c=centroid(poly);
  // A concave mapped green can have a centroid outside the polygon. In that
  // case select the deepest interior sample rather than claiming an off-green middle.
  if(!inside(c,poly)){const minX=Math.min(...poly.map(q=>q.x)),maxX=Math.max(...poly.map(q=>q.x)),minY=Math.min(...poly.map(q=>q.y)),maxY=Math.max(...poly.map(q=>q.y));let best=-1;
   for(let i=0;i<17;i++)for(let j=0;j<17;j++){const q={x:minX+(maxX-minX)*(i+.5)/17,y:minY+(maxY-minY)*(j+.5)/17};if(!inside(q,poly))continue;const d=Math.min(...poly.map((a,k)=>segDistance(q,a,poly[(k+1)%poly.length])));if(d>best){best=d;c=q;}}
   if(best<0)c=inside({x:0,y:0},poly)?{x:0,y:0}:poly[0];
  }center=p.point(c);}
  return {path,line,tee:a,target:b,center,green:chosen};
 }
 const round=n=>Math.round(n);
 function greenYards(map,n,pos){if(!valid(pos))return null;const h=hole(map,n);if(!h)return null;const mid=yards(pos,h.center);if(!h.green)return {front:null,center:round(mid),back:null,mappedGreen:false};const p=local(pos),o={x:0,y:0},g=pts(h.green).map(p.xy);return {front:round(edgeDistance(o,g)),center:round(mid),back:round(Math.max(...g.map(q=>len(o,q)))),mappedGreen:true};}
 function intersections(poly,unit,limit){const out=[];for(let i=0;i<poly.length;i++){const a=poly[i],d=sub(poly[(i+1)%poly.length],a),den=cross(unit,d);if(Math.abs(den)<1e-9)continue;const t=cross(a,d)/den,u=cross(a,unit)/den;if(t>=0&&t<=limit&&u>=0&&u<=1)out.push(t);}return out.sort((a,b)=>a-b);}
 function hazards(map,n,pos,target=null){
  if(!valid(pos))return [];const h=hole(map,n);if(!h)return [];const p=local(pos),line=h.line.map(p.xy),end=p.xy(valid(target)?target:h.center),d=len({x:0,y:0},end);if(d<1)return [];const unit={x:end.x/d,y:end.y/d},o={x:0,y:0};
  return map.features.filter(f=>['bunker','water','water_hazard','lateral_water_hazard'].includes(f.kind)&&pts(f).length>=3).map((f,i)=>{
   const poly=pts(f).map(p.xy),c=centroid(poly),dist=Math.min(...poly.map(x=>lineDistance(x,line)),lineDistance(c,line)),near=edgeDistance(o,poly),far=Math.max(...poly.map(q=>len(o,q))),along=dot(c,unit),side=cross(unit,c);
   const hits=intersections(poly,unit,d+80);const inHazard=inside(o,poly);
   const onLine=(hits.length>=2||inHazard&&hits.length>=1);
   return {name:f.kind==='bunker'?'Bunker':'Water',side:Math.abs(side)<10?'ahead':side>0?'left':'right',near:round(near),far:round(far),reach:onLine?round(inHazard?0:hits[0]):null,carry:onLine?round(hits.at(-1)):null,dist,along};
  }).filter(x=>x.dist<=60&&x.along>=-15&&x.along<=d+45&&x.near<=650).sort((a,b)=>a.near-b.near).slice(0,10);
 }
 function coverage(map){let paths=0,greens=0;for(let n=1;n<=18;n++){const h=hole(map,n);if(h){paths++;if(h.green)greens++;}}return {paths,greens};}
 function measure(p,t,center){if(!valid(p)||!valid(t))return null;return {to:round(yards(p,t)),remaining:valid(center)?round(yards(t,center)):null};}
 return {valid,yards,local,validate,unpack,hole,greenYards,hazards,coverage,measure};
})();
if(typeof module!=='undefined')module.exports=CourseGPSCore;

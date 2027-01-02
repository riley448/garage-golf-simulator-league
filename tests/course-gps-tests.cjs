const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const dir=fs.existsSync(path.join(__dirname,'course-gps-core.js'))?__dirname:path.join(__dirname,'../garage-golf-upload');
const C=require(path.join(dir,'course-gps-core.js'));
const pack=n=>JSON.parse(fs.readFileSync(path.join(dir,'assets','gps-'+n+'.json'),'utf8'));
const maps=['dream','nightmare','pineview','owosso'];
let count=0;
for(const n of maps){
 const m=C.unpack(pack(n));assert(m,n);assert.deepEqual(C.coverage(m),{paths:18,greens:18},n);
 for(let h=1;h<=18;h++){
  const hole=C.hole(m,h),p=hole.tee,r=C.greenYards(m,h,p);
  assert(r.mappedGreen&&r.front<=r.center&&r.center<=r.back&&r.center>30&&r.center<680,n+' #'+h+' '+JSON.stringify(r));
  assert.equal(C.greenYards(m,h,hole.center).front,0,n+' green #'+h);
  assert.equal(C.measure(p,hole.center,hole.center).remaining,0);
  for(const hz of C.hazards(m,h,p)){assert(hz.near<=hz.far);if(hz.reach!=null)assert(hz.reach<=hz.carry);}
  count++;
 }
}
const origin={lat:44,lon:-84},local=C.local(origin),point=(x,y)=>local.point({x,y}),feature=(kind,xy,ref='')=>({kind,ref,points:xy.map(([x,y])=>point(x,y))});
const real=C.validate({source:'OpenStreetMap',center:origin,features:[feature('hole',[[0,0],[0,200]],'1'),feature('green',[[-10,190],[10,190],[10,210],[-10,210]]),feature('bunker',[[-10,80],[10,80],[10,100],[-10,100]])]});
assert.deepEqual(C.greenYards(real,1,origin),{front:190,center:200,back:210,mappedGreen:true});
const [haz]=C.hazards(real,1,origin);assert.equal(haz.reach,80);assert.equal(haz.carry,100);
assert.deepEqual(C.measure(origin,point(0,100),point(0,200)),{to:100,remaining:100});
assert.deepEqual(C.greenYards({...real,features:[real.features[0]]},1,origin),{front:null,center:200,back:null,mappedGreen:false});
assert.equal(C.hole({...real,features:[...real.features,real.features[0]]},1),null);
assert.equal(C.greenYards(real,2,origin),null);
assert.equal(C.validate({source:'unknown',features:real.features}),null);
assert.equal(C.greenYards(real,1,{lat:NaN,lon:2}),null);
(async()=>{
 const saved=new Map(),scope={URL,Response,console,location:{origin:'https://golf.test'},navigator:{onLine:false},caches:{open:async key=>({match:async url=>key.endsWith('gps-v3')?{ok:true,json:async()=>pack(url.match(/gps-(\w+)\.json/)[1])}:saved.get(url)?.clone(),put:async(k,v)=>saved.set(k,v.clone())})},fetch:async()=>{throw Error('Unexpected network while offline');}};
 vm.createContext(scope);vm.runInContext(fs.readFileSync(path.join(dir,'course-gps-core.js'),'utf8')+'\n'+fs.readFileSync(path.join(dir,'course-gps.js'),'utf8')+'\nthis.GPS=CourseGPS;',scope);
 for(const n of maps){const p=await scope.GPS.publicPack({id:n});assert.equal(C.coverage(p.map).paths,18);}
 const ctx={key:'timbers:1',course:'The Dream',state:'MI'},rec=await scope.GPS.publicPack({id:'dream'});
 await scope.GPS.persist(ctx,rec);assert((await scope.GPS.cached(ctx)).map.features.length>0);
 assert.equal(await scope.GPS.cached({...ctx,course:'The Nightmare'}),null);
 assert.equal(scope.GPS.packFor('Owosso Country Club · White (Men)').id,'owosso');
 for(const file of ['game-ui.js','trip.js','personal-golf.js','timbers-ui.js'])assert(fs.readFileSync(path.join(dir,file),'utf8').includes(file==='game-ui.js'?"key:'game:'":file==='trip.js'?"key:'trip:'":file==='personal-golf.js'?"key:'personal:'":"key:'timbers:'"),file);
 console.log('PASS '+count+' real mapped holes; edge/middle distances, hazards, tap-target geometry, missing/ambiguous map guardrails, offline bundles, cache isolation and all 4 round integrations.');
})().catch(e=>{console.error(e);process.exitCode=1;});

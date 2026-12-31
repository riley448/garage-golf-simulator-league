'use strict';
// Independent implementation of the expected-strokes method. Historical research reference:
// Mark Broadie, Assessing Golfer Performance on the PGA TOUR (2011 working paper, Table 9,
// Figure 4), https://columbia.edu/~mnb2/broadie/Assets/strokes_gained_pga_broadie_20110408.pdf
// Sparse published numerical anchors + interpolation; putting approximated from Figure 4.
// Not Golfmetrics data, not a current TOUR benchmark, not an official handicap.
const GarageSG=(()=>{
 const lies=['tee','fairway','rough','sand','recovery','green'];
 const categories=['Off the tee','Approach','Short game','Putting'];
 const model='historical-tour-2003-2010-v1';
 const label='Historical tour reference (2003–10, approximate)';
 const curve={
  tee:[[100,2.92],[140,2.97],[180,3.05],[220,3.17],[240,3.25],[280,3.65],[320,3.79],[360,3.92],[400,3.99],[440,4.08],[480,4.28],[520,4.54],[560,4.74],[600,4.82]],
  fairway:[[10,2.18],[30,2.52],[50,2.66],[100,2.80],[140,2.91],[180,3.08],[220,3.32],[260,3.58],[300,3.78],[400,4.11],[500,4.50],[600,4.89]],
  rough:[[10,2.34],[30,2.70],[50,2.87],[100,3.02],[140,3.15],[180,3.31],[220,3.53],[260,3.74],[300,3.90],[400,4.30],[500,4.77],[600,5.25]],
  sand:[[10,2.43],[30,2.66],[50,2.92],[100,3.23],[140,3.22],[180,3.40],[220,3.70],[260,3.93],[300,4.04],[400,4.69],[500,5.40],[600,6.10]],
  recovery:[[10,3.45],[50,3.79],[100,3.80],[140,3.80],[180,3.82],[220,3.92],[260,4.03],[300,4.20],[400,4.75],[500,5.22],[600,5.70]],
  green:[[0.1,1],[2,1.01],[3,1.04],[4,1.14],[5,1.24],[6,1.35],[8,1.50],[10,1.62],[15,1.78],[20,1.87],[30,1.97],[33,2.00],[40,2.06],[50,2.16],[60,2.30]]
 };
 function expected(lie,distance){
  if(lie==='holed')return distance===0?0:null;
  if(!lies.includes(lie)||typeof distance!=='number'||!Number.isFinite(distance)||distance<=0)return null;
  const a=curve[lie];if(distance<a[0][0]||distance>a.at(-1)[0])return null;
  for(let i=1;i<a.length;i++)if(distance<=a[i][0]){const [x,y]=a[i-1],[u,v]=a[i];return y+(v-y)*(distance-x)/(u-x);}
  return null;
 }
 const category=(lie,d,par,first)=>lie==='green'?'Putting':lie==='tee'&&par>=4?'Off the tee':d>=100||lie==='tee'?'Approach':'Short game';
 function validate(record){
  if(record==null)return null;
  if(record.version!==1||!Array.isArray(record.starts)||record.starts.length>30||typeof record.holed!=='boolean')throw Error('Invalid shot-by-shot record.');
  const starts=record.starts.map(s=>{
   if(!lies.includes(s.lie)||typeof s.distance!=='number'||!Number.isFinite(s.distance)||s.distance<=0||s.distance>(s.lie==='green'?300:1000)||!Number.isInteger(s.penalties)||s.penalties<0||s.penalties>10)throw Error('Enter a positive remaining distance, lie and valid penalty count for each shot.');
   return {lie:s.lie,distance:s.distance,penalties:s.penalties};
  });
  if(record.holed&&!starts.length)throw Error('Record the starting position before holing out.');
  return {version:1,starts,holed:record.holed};
 }
 function analyze(record,par,score,putts,penalties){
  if(!record?.starts?.length)return {tracked:false,complete:false,shots:[],excluded:0,total:null};
  let r;try{r=validate(record)}catch{return {tracked:true,complete:false,shots:[],excluded:1,total:null,reason:'Invalid shot record'};}
  const count=r.starts.reduce((n,s)=>n+1+s.penalties,0),p=r.starts.filter(s=>s.lie==='green').length,pen=r.starts.reduce((n,s)=>n+s.penalties,0);
  const shots=r.starts.map((s,i)=>{
   const next=r.starts[i+1]||(r.holed?{lie:'holed',distance:0}:null),a=expected(s.lie,s.distance),b=next&&expected(next.lie,next.distance);
   return {lie:s.lie,distance:s.distance,category:category(s.lie,s.distance,par,i===0),penalties:s.penalties,gain:a!=null&&b!=null?a-b-1-s.penalties:null};
  });
  const excluded=shots.filter(s=>s.gain==null).length;
  const complete=r.holed&&r.starts[0].lie==='tee'&&Number.isInteger(score)&&score===count&&(putts==null||putts===p)&&(penalties==null||penalties===pen)&&excluded===0;
  const reason=complete?'':!r.holed?'Mark holed out when finished.':r.starts[0].lie!=='tee'?'Start from the tee.':score!==count?'Shot count including penalties must match your score.':putts!=null&&putts!==p?'Putting starts must match putt total.':penalties!=null&&penalties!==pen?'Penalty totals must match.':excluded?'Some distances are outside the reference range.':'Incomplete hole.';
  const total=complete?shots.reduce((n,s)=>n+s.gain,0):null;
  return {tracked:true,complete,shots,excluded,total,count,putts:p,penalties:pen,reason};
 }
 function summarize(rounds,holes){
  const m=new Map(rounds.map(r=>[r.id,r])),by=Object.fromEntries(categories.map(c=>[c,{total:0,shots:0}])),out={by,complete:0,tracked:0,scored:0,total:0,exclusions:0,putting:{},approach:{}};
  for(const h of holes){const r=m.get(h.round_id);if(!r||r.status==='archived'||h.strokes==null)continue;out.scored++;
   const a=analyze(h.sg_states,r.pars[h.hole-r.start_hole],h.strokes,h.putts,h.penalties);if(!a.tracked)continue;out.tracked++;
   if(!a.complete){out.exclusions++;continue;}out.complete++;out.total+=a.total;for(const s of a.shots){by[s.category].total+=s.gain;by[s.category].shots++;
     if(s.category==='Putting'){const d=s.distance,k=d<=3?'0–3 ft':d<=6?'3–6 ft':d<=10?'6–10 ft':d<=20?'10–20 ft':'20+ ft';const x=out.putting[k]||(out.putting[k]={shots:0,total:0});x.shots++;x.total+=s.gain;}
     if(s.category==='Approach'){const d=s.distance,k=d<150?'100–149 yd':d<200?'150–199 yd':'200+ yd';const x=out.approach[k]||(out.approach[k]={shots:0,total:0});x.shots++;x.total+=s.gain;}
    }
  }
  return out;
 }
 function practice(s){
  if(s.complete<18)return null;
  const eligible=categories.filter(c=>s.by[c].shots>=5).sort((a,b)=>s.by[a].total-s.by[b].total);
  const target=eligible[0];if(!target||s.by[target].total>=0)return null;
  const work={'Off the tee':'Practice start-line control and playable driver dispersion.',Approach:'Practice carry distance control and target dispersion.', 'Short game':'Practice varied lies and a consistent landing spot.',Putting:'Practice start line, short putts and distance control.'};
  return {target,work:work[target],per18:s.by[target].total*18/s.complete};
 }
 return {lies,categories,model,label,expected,validate,analyze,summarize,practice};
})();
if(typeof module!=='undefined'&&module.exports)module.exports=GarageSG;

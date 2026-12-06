(function(root){
"use strict";
const labels={low:"Low Score",blow:"Blow-Up Badge",sand:"Sandbagger",dealer:"Points Leader",sniper:"The Sniper",ace:"The Ace",consistent:"Mr. Consistent",comeback:"The Comeback Kid",heart:"The Heartbreaker",jacket:"The Green Jacket"};
function calculate(players,weeks,rounds,settings,score,ctp=[],aces=[]){
 const current=Number(settings.current_week||2), ids=new Set(players.map(p=>p.id)), opened=new Set(weeks.filter(w=>w.is_open&&w.week<=current).map(w=>w.week));
 const valid=rounds.filter(r=>ids.has(r.player_id)&&opened.has(r.week)&&Number.isFinite(r.strokes));
 const out=[], byWeek=new Map();
 for(const w of opened)byWeek.set(w,valid.filter(r=>r.week===w));
 const complete=w=>new Set((byWeek.get(w)||[]).map(r=>r.player_id)).size===players.length;
 function award(kind,w,rows,value,provisional){for(const r of rows)out.push({kind,week:w,player_id:r.player_id,value:value(r),provisional});}
 for(const w of [...opened].sort((a,b)=>a-b)){
  const rs=byWeek.get(w);
  const ctpRows=ctp.filter(r=>r.week===w&&ids.has(r.player_id)&&r.on_green&&Number.isFinite(r.distance_inches));
  if(ctpRows.length){const min=Math.min(...ctpRows.map(r=>r.distance_inches));award("sniper",w,ctpRows.filter(r=>r.distance_inches===min),r=>r.distance_inches,ctp.filter(r=>r.week===w&&ids.has(r.player_id)).length<players.length);}
  const aceRows=aces.filter(r=>r.week===w&&ids.has(r.player_id));award("ace",w,aceRows,r=>({source:r.source,hole:r.hole}),false);
  if(!rs.length)continue;
  const low=Math.min(...rs.map(r=>r.strokes));award("low",w,rs.filter(r=>r.strokes===low),r=>r.strokes,!complete(w));
  const heart=rs.filter(r=>r.strokes===low+1);award("heart",w,heart,r=>r.strokes,!complete(w));
  if(!opened.has(w-1))continue;
  const prior=new Map(byWeek.get(w-1).map(r=>[r.player_id,r.strokes]));
  const pairs=rs.filter(r=>prior.has(r.player_id)).map(r=>({...r,previous:prior.get(r.player_id),delta:r.strokes-prior.get(r.player_id)}));
  if(!pairs.length)continue;
  const high=Math.max(...pairs.map(r=>r.delta)),drop=Math.min(...pairs.map(r=>r.delta));
  const provisional=!complete(w)||!complete(w-1);
  if(high>0)award("blow",w,pairs.filter(r=>r.delta===high),r=>({from:r.previous,to:r.strokes,delta:r.delta}),provisional);
  if(drop<0)award("sand",w,pairs.filter(r=>r.delta===drop),r=>({from:r.previous,to:r.strokes,delta:r.delta}),provisional);
  const swing=Math.min(...pairs.map(r=>Math.abs(r.delta)));award("consistent",w,pairs.filter(r=>Math.abs(r.delta)===swing),r=>({from:r.previous,to:r.strokes,delta:r.delta}),provisional);
  if(settings.method==="points"&&w>(settings.handicap?3:1)){
   const before=score.standings(players,weeks,valid,"points",!!settings.handicap,w-1),after=score.standings(players,weeks,valid,"points",!!settings.handicap,w);
   const moves=after.filter(r=>r.rank!=null&&pairs.some(p=>p.player_id===r.id)).map(r=>({player_id:r.id,from:before.find(p=>p.id===r.id)?.rank,to:r.rank})).filter(r=>r.from!=null).map(r=>({...r,gain:r.from-r.to}));
   const gain=Math.max(0,...moves.map(r=>r.gain));if(gain>0)award("comeback",w,moves.filter(r=>r.gain===gain),r=>({from:r.from,to:r.to,gain:r.gain}),[...opened].some(n=>n<=w&&!complete(n))||after.some(r=>r.provisional));
  }
 }
 if(settings.method==="points"){
  const standings=score.standings(players,weeks,valid,"points",!!settings.handicap,current);
  const max=Math.max(0,...standings.map(r=>r.points));
  if(max>0){const leaders=standings.filter(r=>r.points===max);
   const provisional=[...opened].some(w=>(!settings.handicap||w>=3)&&!complete(w))||standings.some(r=>r.provisional);
   award("dealer",current,leaders.map(r=>({player_id:r.id,points:r.points})),r=>r.points,provisional);
  }
 }
 if(settings.season_finalized&&settings.method==="points"&&weeks.length&&weeks.every(w=>w.finalized&&w.is_open&&w.week<=current&&complete(w.week))){
 const leaders=score.standings(players,weeks,valid,"points",!!settings.handicap,current).filter(r=>r.rank===1&&r.points>0);
 award("jacket",current,leaders.map(r=>({player_id:r.id,points:r.points})),r=>r.points,false);
 }
 return out;
}
function asset(a){return a.kind==="low"?(a.week<=12?"badges/low-"+a.week+".webp":null):({blow:"badges/blow-up.webp",sand:"badges/sandbagger.webp",dealer:"badges/points-leader.webp"})[a.kind];}
function artwork(a){
 const names={low:"LOW SCORE",blow:"BLOW-UP BADGE",sand:"SANDBAGGER",dealer:"POINTS LEADER",sniper:"THE SNIPER",ace:"THE ACE",consistent:"MR. CONSISTENT",comeback:"COMEBACK KID",heart:"HEARTBREAKER",jacket:"GREEN JACKET"};
 const name=names[a.kind];if(!name)return "";
 const week=Math.max(1,Math.min(104,Number(a.week)||1));
 const subtitle=a.kind==="dealer"?"CURRENT LEAGUE LEADER":a.kind==="jacket"?"2026–27 CHAMPION":"WEEK "+week;
 const id="medal-"+a.kind+"-"+week+"-"+Number(a.player_id||0);
 const gold="url(#"+id+"-gold)",green="url(#"+id+"-green)";
 const ball='<circle cx="160" cy="101" r="31" fill="#fff5d5" stroke="#c9ab68" stroke-width="2"/>'+Array.from({length:5},(_,i)=>Array.from({length:5},(_,j)=>{const x=140+i*10,y=81+j*10;return (x-160)**2+(y-101)**2<690?'<circle cx="'+x+'" cy="'+y+'" r="2" fill="#c9b887" opacity=".55"/>':""}).join("")).join("");
 const trophy='<path d="M134 68H186V88Q186 115 160 120Q134 115 134 88Z" fill="'+gold+'" stroke="#f8dc89" stroke-width="2"/><path d="M134 75H113V83Q113 103 137 103M186 75H207V83Q207 103 183 103" fill="none" stroke="#deb75a" stroke-width="7"/><path d="M155 116H165V137H183V145H137V137H155Z" fill="'+gold+'"/>';
 const crown='<path d="M130 49L140 55L160 37L180 55L190 49L184 67H136Z" fill="'+gold+'" stroke="#ffe4a0" stroke-width="2"/>';
 const motifs={low:ball+'<path d="M145 133H175L165 143L160 155L155 143Z" fill="'+gold+'"/><path d="M201 82V150M201 82L231 92L201 102" fill="#b53c3c" stroke="#fff1d0" stroke-width="2"/>',blow:'<path d="M108 74L194 68L214 137L128 143Z" fill="#fff0cf" stroke="#b9a46e" stroke-width="3"/><path d="M119 92L202 85M123 106L207 99M129 120L210 114M143 73L161 140M172 71L189 138" stroke="#6a8b69" fill="none" stroke-width="2"/><path d="M142 126L165 105L180 114L206 79" stroke="#ab3530" stroke-width="8" fill="none" stroke-linejoin="round"/><path d="M191 80L211 72L211 95Z" fill="#ab3530"/>',sand:'<path d="M91 129Q117 111 146 127Q174 138 200 122Q220 112 229 132L235 153H87Z" fill="#d8ba79" stroke="#f9dfa4" stroke-width="2"/><g transform="translate(-31 17) scale(.83)">'+ball+'</g><g transform="rotate(25 191 106)"><path d="M185 65Q185 55 192 55Q199 55 199 65V74H185Z" fill="none" stroke="#e5bd60" stroke-width="5"/><path d="M192 74V125" stroke="#e5bd60" stroke-width="6"/><path d="M178 124H206V141Q192 159 178 141Z" fill="#f0dfb5" stroke="#d8b252" stroke-width="3"/></g>',dealer:'<g transform="translate(45 40) scale(.72)">'+crown+trophy+'</g>'};
 Object.assign(motifs,{
 sniper:ball+'<g fill="none" stroke="#f1d47f" stroke-width="4"><circle cx="160" cy="101" r="44"/><path d="M160 48V72M160 130V154M107 101H131M189 101H213"/></g>',
 ace:ball+'<path d="M203 67V146M203 67L232 77L203 88" fill="#b53c3c" stroke="#fff1d0" stroke-width="2"/><text x="113" y="119" font-size="42" fill="#f6da88" font-weight="bold">1</text>',
 consistent:'<path d="M103 115H217M103 95H217M103 135H217" fill="none" stroke="#eac570" stroke-width="6" stroke-linecap="round"/>'+[112,144,176,208].map(x=>'<circle cx="'+x+'" cy="115" r="7" fill="#fff5d5"/>').join(""),
 comeback:'<path d="M105 141L139 111L161 125L211 69M183 69H211V97" fill="none" stroke="#efd185" stroke-width="11" stroke-linecap="round" stroke-linejoin="round"/>',
 heart:'<path d="M160 145Q91 106 111 78Q133 52 160 86Q188 52 209 78Q229 106 160 145Z" fill="#b83d39" stroke="#f3d68d" stroke-width="3"/><path d="M165 82L145 110L167 110L153 140" stroke="#fff1d0" stroke-width="5" fill="none"/>',
 jacket:'<path d="M131 65L106 86L91 144L125 153L136 123V153H184V123L195 153L229 144L214 86L189 65L160 82Z" fill="#23774c" stroke="#f2d48a" stroke-width="3"/><path d="M131 65L160 112L189 65M160 112V153" stroke="#f3e4ba" stroke-width="4" fill="none"/><circle cx="160" cy="130" r="3" fill="#e4bf66"/>'
 });
 const leaves=Array.from({length:6},(_,i)=>{let y=80+i*13,x=73+i*3;return '<ellipse cx="'+x+'" cy="'+y+'" rx="5" ry="13" transform="rotate(-36 '+x+' '+y+')" fill="'+gold+'"/><ellipse cx="'+(320-x)+'" cy="'+y+'" rx="5" ry="13" transform="rotate(36 '+(320-x)+' '+y+')" fill="'+gold+'"/>';}).join("");
 const shield=a.kind==="low"&&week%2===1?'<circle cx="160" cy="160" r="145"': '<path d="M160 12Q220 39 289 50V160Q289 250 160 306Q31 250 31 160V50Q100 39 160 12Z"';
 return '<svg class="award-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" role="img" aria-label="'+name+' '+subtitle+'"><defs><linearGradient id="'+id+'-gold" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff0b3"/><stop offset=".33" stop-color="#b8862b"/><stop offset=".60" stop-color="#f9db83"/><stop offset="1" stop-color="#916420"/></linearGradient><radialGradient id="'+id+'-green"><stop stop-color="#266446"/><stop offset="1" stop-color="#062c20"/></radialGradient></defs>'+shield+' fill="'+green+'" stroke="'+gold+'" stroke-width="12"/>'+shield+' fill="none" stroke="#f4df9c" stroke-width="2" transform="translate(9.6 9.6) scale(.94)"/><text x="160" y="58" text-anchor="middle" fill="#fff0cf" font-family="Georgia,serif" font-size="15" font-weight="bold" letter-spacing="2">GARAGE GOLF</text>'+leaves+motifs[a.kind]+'<path d="M24 163Q160 142 296 163L283 213Q160 195 37 213Z" fill="#f8edcd" stroke="'+gold+'" stroke-width="5"/><text x="160" y="193" text-anchor="middle" fill="#103b2a" font-family="Georgia,serif" font-size="'+(name.length>11?23:29)+'" font-weight="bold">'+name+'</text><path d="M69 225H251L239 238L251 252H69L81 238Z" fill="'+gold+'"/><text x="160" y="243" text-anchor="middle" fill="#153e2c" font-family="Georgia,serif" font-size="'+(a.kind==="dealer"||a.kind==="jacket"?12:19)+'" font-weight="bold">'+subtitle+'</text><path d="M133 264L187 285M187 264L133 285" stroke="#e5c67a" stroke-width="5" stroke-linecap="round"/><circle cx="160" cy="284" r="9" fill="#fff2d2" stroke="#cbb57a"/></svg>';
}
const api={labels,calculate,asset,artwork};if(typeof module!=="undefined")module.exports=api;else root.GolfAwards=api;
})(globalThis);

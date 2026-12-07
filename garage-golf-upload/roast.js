(function(root){
"use strict";
const clean=x=>String(x??'').replace(/[\r\n\t]+/g,' ').trim();
const signed=x=>x===0?'E':x>0?'+'+x:String(x);
function hash(s){let h=2166136261;for(const c of String(s)){h=Math.imul(h^c.charCodeAt(0),16777619);}return h>>>0;}
function generate({players=[],weeks=[],rounds=[],ctp=[],awards=[],settings={},week,variant=0,style='clubhouse'}){
 const w=weeks.find(x=>x.week===week),ids=new Set(players.map(p=>p.id)),byId=new Map(players.map(p=>[p.id,clean(p.name)]));
 const rs=rounds.filter(r=>r.week===week&&ids.has(r.player_id)&&Number.isInteger(r.strokes)).sort((a,b)=>a.strokes-b.strokes||a.player_id-b.player_id);
 const shots=ctp.filter(r=>r.week===week&&ids.has(r.player_id));
 const pName=id=>byId.get(id)||'Golfer';
 const pick=(key,choices)=>choices[(hash(week+'|'+key)+Math.max(0,Number(variant)||0))%choices.length];
 const lines=[];
 if(!rs.length&&!shots.length)return 'The roast desk is closed: no scores or closest-to-pin results have been submitted for this week.';
 const complete=rs.length===players.length&&shots.length===players.length;
 lines.push(pick('headline',['THE STATISTICAL CRIME SCENE','THE GARAGE GOLF INVESTIGATION','THE SCORECARD: A DOCUMENTARY NOBODY ASKED FOR','THE WEEKLY CLUBHOUSE INCIDENT REPORT']));
 lines.push('Week '+week+' | '+clean(w?.course||'Course pending')+(w?.finalized?' | Finalized results':' | Provisional results')+'. '+rs.length+' of '+players.length+' golfers have posted rounds. '+(complete?'The evidence is in.':'The investigation remains open.'));
 const best=rs[0]?.strokes,worst=rs.at(-1)?.strokes;
 for(const r of rs){
  const name=pName(r.player_id),prev=rounds.find(x=>x.player_id===r.player_id&&x.week===week-1&&Number.isInteger(x.strokes)),delta=prev?r.strokes-prev.strokes:null;
  const par=Number.isInteger(w?.par)?w.par:null;
  const title=name.toUpperCase()+' — '+r.strokes+' GROSS'+(par==null?'':' ('+signed(r.strokes-par)+')');
  let opening;
  if(best===worst&&rs.length>1)opening=pick('tie'+r.player_id,['The scorecard has apparently been photocopied. Everyone in this group shot the same number.','Nothing says competitive golf like agreeing on the score without holding a meeting.']);
  else if(rs.length>1&&r.strokes===best)opening=pick('best'+r.player_id,['The low gross score among submitted rounds. A rare occasion where the equipment cannot be blamed for anything.','Apparently someone read the instructions before turning on the simulator. The rest of the league may want a copy.','Low gross in the clubhouse. The trophy cabinet has been notified, but it is refusing to comment.']);
  else if(rs.length>1&&r.strokes===worst)opening=pick('worst'+r.player_id,['The highest submitted gross score. The simulator has requested a wellness day.','The scorecard looks like a budget that went through three rounds of committee approval.','The highest gross in the clubhouse. A nine-hole round has no business being this much of a feature film.']);
  else opening=pick('middle'+r.player_id,['A round that can be described as a limited series: some promising moments, several unanswered questions.','The scorecard is not a disaster movie. It is more of an independent film with a confusing ending.','The round is in the books. The prosecution and defense have both requested more evidence.']);
  const detail=[opening];
  if(delta!==null){
   const movement=prev.strokes+' → '+r.strokes+' ('+(delta>0?'+':'')+delta+' strokes). ';
   if(delta>0)detail.push(movement+pick('up'+r.player_id,['If this golfer were a stock, the SEC would be asking about volatility.','That is not a scoring trend. That is a roller coaster with a golf bag.','Last week set expectations. This week filed a formal objection.']));
   else if(delta<0)detail.push(movement+pick('down'+r.player_id,['Somewhere, last week’s scorecard is asking to speak to a lawyer.','The comeback is real. The previous score has requested witness protection.','Same golfer, different episode. The league’s statisticians are checking their calculators.']));
   else detail.push(movement+pick('same'+r.player_id,['The scorecard has a subscription service now. Same delivery every week.','Consistency so impressive that the copy machine is considering retirement.']));
  }else detail.push('No immediately preceding week to compare yet. The analytics department is withholding its verdict.');
  if(Array.isArray(r.holes)&&r.holes.length===9&&r.holes.every(n=>Number.isInteger(n)&&n>0)&&r.holes.reduce((a,b)=>a+b,0)===r.strokes){
   const start=w?.side==='Back 9'?10:1,high=Math.max(...r.holes),low=Math.min(...r.holes),holes=r.holes.map((v,i)=>v===high?start+i:null).filter(x=>x!==null);
   detail.push('Exhibit A: '+r.holes.join('-')+'. '+(high!==low?'Highest hole score: '+high+' on '+(holes.length===1?'hole ':'holes ')+holes.join(', ')+'. '+pick('hole'+r.player_id,['That part of the movie deserves its own director’s commentary.','The scorecard would like to have a word with the scriptwriter.']):'Identical scores on all nine holes. A remarkable commitment to the bit.'));
  }
  const own=awards.filter(a=>a.player_id===r.player_id&&a.week===week).map(a=>a.kind);
  if(own.includes('blow'))detail.push('Blow-Up Badge: '+pick('blow'+r.player_id,['A trophy for turning a manageable scoring trend into a breaking-news story.','The league awards department appreciates the commitment to dramatic pacing.']));
  if(own.includes('sand'))detail.push('Sandbagger award: '+pick('sand'+r.player_id,['The official award is a joke; the improvement is real. The scorecard has changed its story.','The turnaround deserves applause, and perhaps a mock congressional hearing.']));
  if(own.includes('heart'))detail.push('Heartbreaker: one gross stroke behind the low score. '+pick('heart'+r.player_id,['One stroke away from a trophy, and now one week away from telling everyone about it.','The margin is so small the scorecard needs a microscope.']));
  if(own.includes('consistent'))detail.push('Mr. Consistent: smallest week-to-week swing. Finally, a golfer the forecasting department can work with.');
  if(own.includes('comeback'))detail.push('Comeback Kid: a climb up the standings. The sports desk is preparing the redemption montage.');
  lines.push('',title,detail.join(' '));
 }
 if(shots.length){
  const hits=shots.filter(x=>x.on_green&&Number.isFinite(x.distance_inches)&&x.distance_inches>=0).sort((a,b)=>a.distance_inches-b.distance_inches),miss=shots.filter(x=>x.on_green===false);
  lines.push('','CLOSEST TO THE PIN: THE FIVE-SHOT AUDITION');
  if(hits.length){const d=hits[0].distance_inches,names=hits.filter(x=>x.distance_inches===d).map(x=>pName(x.player_id)).join(' & ');lines.push(names+' — '+Math.floor(d/12)+' ft '+d%12+' in. '+(d===0?'The ball found the cup. A flawless result; the roast desk concedes.':pick('ctp',['The flagstick finally met somebody who understood the assignment.','The closest submitted shot. A rare moment of efficiency in this otherwise sprawling investigation.','The best submitted distance. The cup has requested a restraining order against further close approaches.'])));}
  if(miss.length)lines.push(miss.map(x=>pName(x.player_id)).join(', ')+(miss.length===1?' missed':' missed')+' the green on all five attempts. '+pick('miss',['Five auditions, zero callbacks. The putting surface was apparently a private event.','Five opportunities to introduce the ball to the green. The introduction has been rescheduled.','The green remained an optional destination, apparently.']));
 }
 const aces=awards.filter(a=>a.kind==='ace'&&a.week===week);
 if(aces.length)lines.push('','THE ACE DEPARTMENT',aces.map(a=>pName(a.player_id)+' — confirmed hole-in-one, '+clean(a.value?.source)+' hole '+a.value?.hole+'.').join(' ')+' No roast here. Frame it.');
 lines.push('','FINAL VERDICT',rs.length>1&&best!==worst?'Submitted gross scores ranged from '+best+' to '+worst+'. '+pick('verdict',['Same league, same rules, wildly different plotlines. See you next week.','The numbers have spoken. The excuses will be heard at the next clubhouse meeting.','The golf was real. The investigation is fictional. The next scorecard is another chance at redemption.']):'The golf was real; the commentary is for laughs. See you next week.');
 return lines.join('\n');
}
const api={generate};if(typeof module!=='undefined')module.exports=api;else root.GolfRoast=api;
})(globalThis);

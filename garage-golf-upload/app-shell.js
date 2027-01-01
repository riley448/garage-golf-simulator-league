'use strict';
const GarageShell=(()=>{
 const icons={
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
 trophy:'<path d="M8 21h8m-4-4v4M7 3h10v8a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4m10-7h4v3a4 4 0 0 1-4 4"/>',
 flag:'<path d="M6 22V3m0 1c5-4 8 4 14 0v10c-6 4-9-4-14 0"/>',
 trip:'<rect x="4" y="7" width="16" height="14" rx="3"/><path d="M9 7V4h6v3M9 7v14m6-14v14"/>',
 user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
 users:'<circle cx="9" cy="8" r="3"/><path d="M2 20v-2a7 7 0 0 1 14 0v2m2-15a3 3 0 0 1 0 6m0 4a6 6 0 0 1 4 5"/>',
 chart:'<path d="M3 3v18h18M7 16l4-5 4 3 6-8"/>',
 calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18m-13 5h2m4 0h2"/>',
 course:'<path d="M12 22S4 15 4 9a8 8 0 1 1 16 0c0 6-8 13-8 13z"/><circle cx="12" cy="9" r="3"/>',
 score:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M9 7h6M9 12h6m-6 5h3"/>',
 target:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
 medal:'<circle cx="12" cy="15" r="6"/><path d="m7 10-3-7h5l3 6 3-6h5l-3 7"/>',
 book:'<path d="M4 4h7a3 3 0 0 1 3 3v15a4 4 0 0 0-3-2H4zm16 0h-3a3 3 0 0 0-3 3v15a4 4 0 0 1 3-2h3z"/>',
 gear:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>',
 moon:'<path d="M21 13a9 9 0 1 1-10-10 7 7 0 0 0 10 10z"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1m0-14-1 1M6 18l-1 1"/>',
 arrow:'<path d="m9 18 6-6-6-6"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 check:'<path d="m5 12 4 4L19 6"/>'
 };
 const icon=k=>'<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">'+(icons[k]||icons.flag)+'</svg>';
 const tile=(href,k,label,sub='',cls='')=>'<a class="app-tile '+cls+'" href="#'+href+'"><span class="app-tile-icon">'+icon(k)+'</span><span class="app-tile-text"><b>'+esc(label)+'</b>'+(sub?'<small>'+esc(sub)+'</small>':'')+'</span>'+icon('arrow')+'</a>';
 const leaguePages=['league','standings','weekly','ctp','field-goals','schedule','awards','rules','submit','admin'];
 const activeGroup=p=>leaguePages.includes(p)?'league':['games','groups','planner','personal','training'].includes(p)?'games':['trip','trips','timbers'].includes(p)?'trips':['profiles','journal','courses','stories','account','profile','login','history','connections'].includes(p)?'profile':'home';
 function nav(page,dark){
  const group=activeGroup(page);
  return '<div class="app-tabs">'+[['home','home','Home'],['league','trophy','League'],['games','flag','Play'],['trips','trip','Trips'],['profile','user','Profile']].map(([id,k,label])=>'<a href="#'+id+'" class="app-tab '+(group===id?'active':'')+'" '+(group===id?'aria-current="page"':'')+'>'+icon(k)+'<span>'+label+'</span></a>').join('')+'</div><button id="darkToggle" type="button" class="app-theme secondary" aria-label="'+(dark?'Light mode':'Dark mode')+'" title="'+(dark?'Light mode':'Dark mode')+'">'+icon(dark?'sun':'moon')+'<span>'+(dark?'Light':'Dark')+'</span></button>';
 }
 function title(label,sub='',back=''){return '<div class="app-page-heading">'+(back?'<a class="app-back" href="#'+back+'">← Back</a>':'')+'<h1>'+esc(label)+'</h1>'+(sub?'<p>'+esc(sub)+'</p>':'')+'</div>';}
 function leagueNav(page){return '<div class="league-tabs" aria-label="League navigation">'+[['league','Overview'],['standings','Standings'],['weekly','Results'],['ctp','CTP'],['field-goals','Field goals'],['schedule','Schedule'],['awards','Awards'],['profiles','Players'],['rules','Rules'],['submit','Enter score'],...(me?.is_admin?[['admin','Admin']]:[])].map(([id,t])=>'<a class="'+(id===page?'active':'')+'" href="#'+id+'" '+(id===page?'aria-current="page"':'')+'>'+esc(t)+'</a>').join('')+'</div>';}
 function dashboard(){
  const w=data.weeks.find(w=>w.week===currentWeek()), mine=me&&data.rounds.find(r=>r.player_id===me.id&&r.week===currentWeek());
  const list=GolfScore.standings(data.players,data.weeks,data.rounds,data.settings.method,data.settings.handicap,currentWeek());
  const official=list.filter(x=>x.rank!=null),provisional=data.settings.method==='points'&&!official.length;const ranked=(provisional?list.filter(x=>x.points>0).sort((a,b)=>b.points-a.points||a.name.localeCompare(b.name)):official).slice(0,3);
  return '<div class="app-dashboard"><div class="app-page-heading"><h1>'+(me?'Welcome, '+esc(me.name.split(' ')[0]):'Welcome to Garage Golf')+'</h1><p>Your golf, all year long.</p></div><div class="app-feature"><div class="app-feature-copy"><span class="app-kicker">SIMULATOR LEAGUE · WEEK '+currentWeek()+' OF '+seasonWeeks()+'</span><h2>'+esc(w?.course||'League season')+'</h2><p>'+esc([w?.side,w?.tees&&w.tees+' tees'].filter(Boolean).join(' · '))+(mine?' · Score submitted':'')+'</p><div class="app-feature-actions"><a class="button" href="#submit" data-current-league-week="'+currentWeek()+'">'+(mine?'View my score':'Enter league score')+'</a><a class="app-hero-link" href="#league">View league '+icon('arrow')+'</a><a class="app-hero-link" href="#field-goals" data-current-league-week="'+currentWeek()+'">Field goals '+icon('arrow')+'</a></div></div></div>'+TimbersCup.entryLink()+'<div class="app-launch-grid">'+tile('league','trophy','My league','Standings & awards')+tile('personal','chart','My rounds & performance','GolfKit · GPS · Strokes gained')+tile('training','target','Practice & skills','Challenges · range sessions')+tile('stories','book','Round stories','Share scorecards & photos')+tile('games','flag','Play golf','Games & live scoring')+tile('trips','trip','Golf trips','Plan and compete')+tile('groups','users','My groups','Schedule & RSVP')+tile('courses','course','Courses','My rankings')+'</div><div id="appDashboardPlans"></div>'+card(provisional?'Points leaders · provisional':'League leaders',ranked.length?'<div class="app-leaders">'+ranked.map(p=>'<a href="#profiles" data-profile-id="'+p.id+'"><span class="app-rank">'+(p.rank??'—')+'</span><b>'+esc(p.name)+'</b><span>'+esc(data.settings.method==='points'?p.points+' pts':p.total??'—')+'</span></a>').join('')+'</div><a class="app-text-link" href="#standings">Full standings '+icon('arrow')+'</a>':'<p>Official standings will appear when the scheduled rounds are complete.</p><a href="#league" class="button secondary">Open league</a>')+'</div>';
 }
 function profileHub(){return title('Profile',me?me.name:'Golf history & account')+'<div class="app-launch-grid">'+tile('profiles','user','Player profiles','League stats & GHIN')+tile('personal','chart','My rounds & performance','GolfKit · GPS · Strokes gained')+tile('training','target','Practice & skills','Challenges · range sessions')+tile('stories','book','Round stories','Share scorecards & photos')+tile('history','users','Head-to-head','Compare completed rounds')+tile('courses','course','My courses','Rank & review')+tile('awards','medal','Trophy cabinet','League achievements')+tile('connections','gear','Connections','GolfKit · SkyTrak · GHIN')+tile(me?'account':'login','gear',me?'Account':'Sign in',me?'Password and settings':'Access your account')+(me?.is_admin?tile('admin','gear','League admin','Manage the league'):'')+'</div><button id="profileTheme" class="secondary app-profile-theme" type="button">'+icon(darkMode?'sun':'moon')+' '+(darkMode?'Light mode':'Dark mode')+'</button>';}
 function bindTheme(){const buttons=[$('darkToggle'),$('profileTheme')].filter(Boolean);buttons.forEach(b=>b.onclick=()=>{darkMode=!darkMode;document.documentElement.classList.toggle('dark-mode',darkMode);try{localStorage.setItem('garage-golf-dark',darkMode?'1':'0')}catch{}const label=darkMode?'Light mode':'Dark mode';for(const t of buttons){t.title=label;t.setAttribute('aria-label',label);t.innerHTML=icon(darkMode?'sun':'moon')+'<span>'+(t.id==='profileTheme'?label:darkMode?'Light':'Dark')+'</span>';}});}
 return {icon,tile,nav,title,leagueNav,dashboard,profileHub,leaguePages,bindTheme};
})();


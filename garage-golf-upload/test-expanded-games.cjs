const assert=require('node:assert/strict'),{chromium}=require('playwright'),fs=require('fs'),http=require('http'),path=require('path');
const roster=Array.from({length:8},(_,i)=>({id:i+1,name:'Golfer '+(i+1),index:0}));
const rounds=[1,2,3].map(id=>({id,course:['The Dream','Pineview Highlands','The Nightmare'][id-1],tee:'Blue',rating:72,slope:113,yards:6400,pars:[4,4,3,5,4,4,4,4,4,4,4,3,5,4,4,4,4,4],si:Array.from({length:18},(_,i)=>i+1),format:id===2?'scramble':'fours',games:id===1?['net','vegas','snake']:id===2?['team']:['net','wolf'],wolf_variant:'bestball',wolf_net:true,wolf_points:[1,2,3],roster,teams:[[1,2,3,4],[5,6,7,8]],finalized:false,ctp_front_hole:3,ctp_back_hole:12,longest_putt_hole:null}));
const db={golf_trip_roster:[{id:1,roster}],golf_trip_rounds:rounds,golf_trip_scores:[],golf_trip_wolf:[],golf_trip_contest_results:[],golf_game_events:[],golf_game_event_scores:[],players:[{id:1,name:'Test Golfer',is_admin:true}],weeks:[{week:1,course:'Test',is_open:true}],settings:[{method:'total',current_week:1}],member_access:[{player_id:1,email:'mock@example.invalid'}],outdoor_handicaps:[{player_id:1,handicap_index:7.7}]};
const session={access_token:'mock',expires_at:Math.floor(Date.now()/1000)+3600};
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');if(u.pathname==='/api/session'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({session}));return;}const p=path.join(__dirname,u.pathname==='/'?'index.html':u.pathname);if(!fs.existsSync(p)||fs.statSync(p).isDirectory()){res.writeHead(404);res.end();return;}res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(p));});
(async()=>{
await new Promise(r=>server.listen(0,r));const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true,args:['--no-sandbox']});
const pg=await browser.newPage({viewport:{width:390,height:844}});const errors=[];pg.on('pageerror',e=>errors.push(e.message));let tick=0;
await pg.route('https://plnbytsokqdrjsbpsnxq.supabase.co/**',async route=>{
 const req=route.request(),u=new URL(req.url()),n=u.pathname.split('/').at(-1),m=req.method();
 if(n==='user')return route.fulfill({json:{email:'mock@example.invalid'}});
 const base=db[n]||[];const matches=x=>[...u.searchParams.entries()].every(([k,v])=>!v.startsWith('eq.')||String(x[k])===v.slice(3));
 if(m==='PATCH'){const selected=base.filter(matches);for(const x of selected)Object.assign(x,req.postDataJSON(),{updated_at:'v'+(++tick)});return route.fulfill({json:selected});}
 if(m==='POST'){const item={...req.postDataJSON(),updated_at:'v'+(++tick)};if(n==='golf_game_events')Object.assign(item,{id:'12345678-1234-1234-1234-123456789abc',finalized:false,created_at:new Date().toISOString()});base.push(item);db[n]=base;return route.fulfill({json:[item]});}
 return route.fulfill({json:base.filter(matches)});
});
const base='http://localhost:'+server.address().port;
await pg.goto(base+'/#trip');await pg.getByText('Trip challenge leaders',{exact:true}).waitFor();assert(await pg.getByText('Trip individual stats',{exact:true}).isVisible());
await pg.locator('a[href="#trip-dream"]').click();await pg.locator('#tripS1').waitFor();await pg.getByRole('button',{name:'Foursome 1',exact:true}).click();assert.equal(await pg.locator('#tripS5').count(),0);
for(let i=1;i<=4;i++){await pg.locator('#tripS'+i).fill(String([4,5,5,6][i-1]));let d=pg.locator('#stat-'+i+'-putts');await d.evaluate(e=>e.closest('details').open=true);await d.fill(i===1?'3':'2');}
await pg.getByRole('button',{name:'Save hole 1',exact:true}).click();await pg.waitForFunction(()=>document.querySelector('#tripS1')?.dataset.original==='4');
assert.equal(db.golf_trip_scores.length,4);assert.equal(db.golf_trip_scores[0].putts,3);assert(await pg.getByRole('heading',{name:'Vegas',exact:true}).isVisible());assert(await pg.getByRole('heading',{name:'Snake',exact:true}).isVisible());
await pg.screenshot({path:'/tmp/garage-trip-expanded.png',fullPage:true});assert(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2),'trip horizontal overflow');
await pg.goto(base+'/#games');await pg.getByRole('button',{name:'New round',exact:true}).waitFor();await pg.getByRole('button',{name:'New round',exact:true}).click();await pg.locator('#ggSetupGame').selectOption('vegas');await pg.locator('#ggTitle').fill('Saturday test');await pg.locator('#ggCourse').fill('Example Course');await pg.locator('#ggHcpMode').selectOption('playing');for(let i=0;i<4;i++){await pg.locator('#ggPlayer'+i).fill('Quick '+i);await pg.locator('#ggHcp'+i).fill('0');}
await pg.locator('#ggConfirmed').check();await pg.getByRole('button',{name:'Start live scoring',exact:true}).click();await pg.locator('#ggStroke1').waitFor();
for(let i=1;i<=4;i++)await pg.locator('#ggStroke'+i).fill(String([4,5,5,6][i-1]));await pg.getByRole('button',{name:'Save hole 1',exact:true}).click();await pg.waitForFunction(()=>document.querySelector('#ggStroke1')?.dataset.original==='4');
assert.equal(db.golf_game_event_scores.length,4);await pg.reload();await pg.locator('#ggStroke1').waitFor();assert.equal(await pg.locator('#ggStroke1').inputValue(),'4');assert(await pg.getByRole('heading',{name:'Vegas',exact:true}).isVisible());
await pg.screenshot({path:'/tmp/garage-quick-expanded.png',fullPage:true});assert(await pg.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));assert.deepEqual(errors,[]);
await pg.goto(base+'/#home');await pg.locator('#app').waitFor();assert.equal(await pg.locator('#ggHub').count(),0);assert.deepEqual(errors,[]);
console.log('PASS mobile: trip overview, group scoring, stats stored, advanced games, quick round creation, score persistence, route reload, league navigation; no JS errors or horizontal overflow.');await browser.close();server.close();
})().catch(e=>{console.error(e);server.close();process.exit(1);});

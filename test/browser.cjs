/* Offline integration suite. Run with an optional path to the exact unpacked ZIP. */
'use strict';
const {root,out,errors,record,launch,server,popup,assert,path}=require('./harness.cjs');
const {until,delay}=require('./toolbar.cjs');
const ext=process.argv[2]?path.resolve(process.argv[2]):root;
const proof={checks:{},requests:[],errors};let r,u;
const ok=(name,detail=true)=>{proof.checks[name]=detail;console.log('PASS',name);};
const near=(x,ref,delta=.035)=>assert.ok(Math.abs(x-ref)<delta,'saw '+x+' expected '+ref+' ± '+delta);
const status=()=>r.p.evaluate(()=>({time:v.currentTime,rate:v.playbackRate,paused:v.paused,ready:v.readyState}));
async function go(route='/',at=12.008,rate=1.5){
 if(u){await u.close();u=null;}
 await r.p.bringToFront();await r.p.goto(serverURL+route);
 if(!['/empty','/frame','/cross','/shadow'].includes(route)){
   await r.p.waitForFunction(()=>v.readyState>=2 && v.seekable.length);
   await r.p.evaluate(([t,x])=>{v.pause();v.currentTime=t;v.playbackRate=x;},[at,rate]);
   await r.p.waitForFunction(()=>!v.seeking && v.readyState>=2);
 }
}
async function show(){
 u=await popup(r);
 assert.equal((await u.dimensions()).w,368);
}
async function screenshot(name){await u.screenshot({path:path.join(out,name+'.png')})}
async function dismiss(){await u.close();u=null;}
let serverURL;
(async()=>{
 const s=await server();serverURL=s.origin;
 try{
  r=await launch({ext});
  const {p,worker:w,ctx}=r;
  proof.browser=ctx.browser().version();
  proof.version=await w.evaluate(()=>chrome.runtime.getManifest().version);
  proof.utc=new Date().toISOString();
  proof.commands=await w.evaluate(async()=>(await chrome.commands.getAll()).map(x=>[x.name,x.shortcut]));
  proof.permissions=await w.evaluate(()=>chrome.permissions.getAll());
  assert.deepEqual(proof.permissions.origins,[]);
  ctx.on('request',req=>{
   const url=new URL(req.url());
   if(['http:','https:'].includes(url.protocol)&&!['localhost','127.0.0.1'].includes(url.hostname))proof.requests.push(url.hostname);
  });
  await go();
  const pre=await w.evaluate(async()=>Boolean((await chrome.tabs.query({active:true}))[0].url));
  assert.equal(pre,false);
  await show();
  assert.equal(await w.evaluate(async()=>Boolean((await chrome.tabs.query({active:true}))[0].url)),true);
  assert.equal(await u.read('#rate'),'1.5×');
  assert.equal(await u.read('#after'),'Then pause at 00:12');
  assert.equal(await u.read('#apply'),'Set 2×');
  ok('Temporary tab access only after the actual toolbar action');
  proof.fonts=await u.evaluate('Array.from(document.fonts).map(f=>[f.family,f.status])');
  proof.fonts.push(await u.evaluate('[getComputedStyle(document.body).fontFamily,getComputedStyle(document.querySelector("#rate")).fontFamily]'));
  await screenshot('popup');
  await u.click('#replay');
  await u.wait('document.querySelector("#replay").dataset.state==="replay"');
  const begin=await status();near(begin.rate,1);assert.equal(begin.paused,false);assert.ok(begin.time>=2 && begin.time<5);
  await screenshot('replaying');
  await dismiss();
  await p.waitForFunction(()=>v.paused && v.playbackRate===1.5 && !v.seeking,null,{timeout:16000});
  const end=await status();near(end.time,12.008);
  ok('Paused ten-second replay returns to original frame with the popup closed',{begin,end});
  await show();
  await u.click('#apply');
  await p.waitForFunction(()=>v.playbackRate===2);
  await u.wait('!document.querySelector("#note").hidden');
  assert.match(await u.read('#note'),/00:15/);
  ok('Finish in 15 seconds applies 2× without starting a paused player');
  assert.equal((await status()).paused,true);
  await u.change('#minutes','0');
  assert.equal(await u.evaluate('document.querySelector("#apply").disabled'),true);
  await u.change('#minutes','2');
  assert.match(await u.read('#planHint'),/00:10/);
  await u.change('#minutes','18,5');
  await u.wait('document.querySelector("#apply").innerText==="Set 1.63×"');
  ok('Impossible and decimal-comma budgets');
  await u.click('#settings');
  await u.wait('!document.querySelector("#preferences").hidden');
  await u.change('#seconds','5');await u.change('#cap','0.75');await u.change('#step','0.25');
  await u.click('#captions');
  await until(async()=>await w.evaluate(async()=>{const v=await chrome.storage.local.get(null);return v.seconds===5&&v.cap===.75&&v.step===.25&&v.captions===true&&v.shortBudget==='18,5'}),'verified settings');
  await screenshot('toolbar-settings');
  await u.click('#backBtn');
  await u.click('#minus');
  await p.waitForFunction(()=>v.playbackRate===1.75);
  await u.click('#plus');
  await p.waitForFunction(()=>v.playbackRate===2);
  await u.click('#rate');await p.waitForFunction(()=>v.playbackRate===1);
  await u.click('[data-rate="1.5"]');await p.waitForFunction(()=>v.playbackRate===1.5);
  ok('Settings, increments, reset and presets');
  await p.evaluate(()=>{const t=v.addTextTrack('captions','English','en');t.mode='hidden';t.addCue(new VTTCue(0,40,'Caption'));});
  await u.click('#replay');await p.waitForFunction(()=>v.playbackRate===.75&&!v.paused&&v.textTracks[0].mode==='showing');
  await u.click('#replay');await p.waitForFunction(()=>v.playbackRate===1.5&&v.paused&&v.textTracks[0].mode==='hidden');
  near((await status()).time,12.008);
  ok('Return now restores the native captions state, speed and original pause');
  await u.click('#replay');await p.waitForFunction(()=>v.playbackRate===.75&&!v.paused);
  await p.evaluate(()=>v.playbackRate=1.25);
  await p.waitForFunction(()=>v.textTracks[0].mode==='hidden');
  await delay(350);near((await status()).rate,1.25);
  ok('Native rate change wins over replay');
  await p.evaluate(()=>{v.pause();v.currentTime=16;v.playbackRate=1.5});
  await p.waitForFunction(()=>!v.seeking);
  await u.click('#replay');await p.waitForFunction(()=>v.playbackRate===.75&&!v.paused&&!v.seeking);
  await p.evaluate(()=>{v.currentTime=31.5});
  await p.waitForFunction(()=>v.playbackRate===1.5&&!v.seeking);
  assert.ok((await status()).time>=31.5);
  ok('Manual seek keeps the new position');
  await u.click('#replay');await p.waitForFunction(()=>v.playbackRate===.75&&!v.paused);
  await p.evaluate(()=>v.pause());await p.waitForFunction(()=>v.paused&&v.playbackRate===1.5);
  ok('Manual pause cancels replay');
  await p.evaluate(async()=>{v.currentTime=12;v.playbackRate=2;await v.play()});
  await p.waitForFunction(()=>!v.seeking&&!v.paused);
  await u.click('#replay');await p.waitForFunction(()=>v.playbackRate===.75&&!v.paused&&!v.seeking);
  const started=await status();await dismiss();
  await p.waitForFunction(()=>v.playbackRate===2&&!v.paused,null,{timeout:12000});
  const returned=await status();
  near(returned.time-started.time,5,.65);
  ok('Playing replay automatically resumes the previous 2× pace',{started,returned});
  await go('/many');
  await p.waitForFunction(()=>b.readyState>=2);
  await p.evaluate(()=>b.play());
  await show();await u.wait('!document.querySelector("#pickerRow").hidden');
  assert.match(await u.evaluate('document.querySelector("#picker").selectedOptions[0].innerText'),/Audio/);
  await u.click('[data-rate="3"]');await p.waitForFunction(()=>b.playbackRate===3&&v.playbackRate===1.5);
  const chosen=await u.evaluate('Array.from(document.querySelector("#picker").options).find(o=>o.innerText.includes("Video")).value');
  await u.change('#picker',chosen);
  await u.wait('document.querySelector("#rate").innerText==="1.5×"');
  await u.click('[data-rate="0.5"]');await p.waitForFunction(()=>b.playbackRate===3&&v.playbackRate===.5);
  ok('Most relevant playing media wins, manual selection isolates controls');
  await dismiss();
  // Exercise the command handler. Keyboard routing in the operating system is a separate manual test.
  const key=cmd=>w.evaluate(async name=>shortcut(name,(await chrome.tabs.query({active:true}))[0]),cmd);
  await key('faster');await p.waitForFunction(()=>v.playbackRate===.75);
  await p.locator('input').focus();await key('faster');near((await status()).rate,.75);
  await p.evaluate(()=>document.activeElement.blur());await key('normal');near((await status()).rate,1);
  await key('replay');await p.waitForFunction(()=>v.playbackRate===.75&&!v.paused);await key('replay');
  await p.waitForFunction(()=>v.paused&&v.playbackRate===1);
  ok('Shortcut handler after tab grant, typing guard and repeat to return');
  await go('/frame');
  const framed=p.frameLocator('iframe').locator('video');
  await framed.waitFor();
  await show();await u.click('[data-rate="2"]');
  await until(async()=>await framed.evaluate(el=>el.playbackRate===2),'same origin frame');
  ok('Same-origin iframe');
  await go('/shadow');
  await p.locator('video').waitFor();
  await show();await u.click('[data-rate="3"]');
  await until(async()=>await p.locator('video').evaluate(el=>el.playbackRate===3),'open shadow root');
  ok('Open shadow root');
  await go('/audio',4,.5);await show();
  assert.match(await u.read('#replayLabel'),/4s at 0.5×/);
  await u.click('#replay');await p.waitForFunction(()=>!v.paused);near((await status()).rate,.5);
  await u.click('#replay');await p.waitForFunction(()=>v.paused);
  ok('Audio near time zero and slow recordings never accelerate during replay');
  await go('/cross');await show();
  assert.match(await u.read('#help'),/embedded/);
  await screenshot('foreign-frame');
  ok('Foreign embeds explain limited access');
  await go('/empty');await show();
  assert.match(await u.read('#emptyTitle'),/No player/);
  await p.evaluate(()=>{const v=document.createElement('video');v.src='/lesson.webm';v.controls=true;document.body.append(v)});
  await p.waitForFunction(()=>document.querySelector('video').readyState>=2);
  await u.click('#rescan');await u.wait('!document.querySelector("#controls").hidden');
  assert.equal(await u.evaluate('document.querySelector("#replay").disabled'),true);
  ok('Late player rescan and zero-position feedback');
  await p.evaluate(()=>document.querySelector('video').remove());
  await u.wait('!document.querySelector("#empty").hidden');
  ok('Detached players become unavailable');
  await dismiss();await p.goto('about:blank');await show();
  assert.match(await u.read('#help'),/Chrome limits/);
  await screenshot('restricted');
  ok('Restricted page guidance');
  await dismiss();
  assert.deepEqual(proof.requests,[]);
  assert.deepEqual(errors,[]);
  assert.deepEqual(r.failures,[]);
  ok('No external page requests or script errors in the isolated run');
  proof.local=await w.evaluate(()=>chrome.storage.local.get(null));
  assert.deepEqual(Object.keys(proof.local).sort(),['cap','captions','seconds','shortBudget','step']);
  ok('Saved only settings');
  proof.complete=true;
 }catch(e){
  if(u)try{console.error('Popup:',await u.read('body'));await screenshot('debug-toolbar')}catch{}
  if(r)console.error('Player',await status().catch(()=>null));
  throw e;
 }finally{
  proof.popupErrors=r?.failures;
  if(r)await r.ctx.close();s.close();
  record(proof.complete?(ext===root?'browser':'browser-zip'):'browser-unfinished',proof);
 }
})().catch(e=>{console.error(e);process.exitCode=1;});

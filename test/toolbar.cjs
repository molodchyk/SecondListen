/* Drive the actual extension popup on an isolated Chrome for Testing tab.
   Reference: https://developer.chrome.com/blog/debug-extensions-puppeteer-devtools-agents
   Playwright does not surface this type of toolbar page. Use its CDP session. */
const fs=require('node:fs');
const {setTimeout:delay}=require('node:timers/promises');
async function until(f,desc,timeout=6000) {
 const end=Date.now()+timeout;
 do{const res=await f();if(res)return res;await delay(60)}while(Date.now()<end);
 throw new Error('Timed out: '+desc);
}
async function popup(r,page=r.p){
 const cdp=await r.ctx.browser().newBrowserCDPSession();
 const url=page.url();
 const all=await cdp.send('Target.getTargets',{filter:[{type:'tab'}]});
 const matches=all.targetInfos.filter(t=>t.url===url);
 if(matches.length!==1)throw new Error('Expected one test tab, saw '+matches.length);
 await cdp.send('Extensions.triggerAction',{id:r.id,targetId:matches[0].targetId});
 const target=await until(async()=>(await cdp.send('Target.getTargets')).targetInfos
  .find(x=>x.type==='page' && x.url===r.base+'index.html'),'toolbar target');
 const {sessionId}=await cdp.send('Target.attachToTarget',{targetId:target.targetId,flatten:false});
 const messages=new Map();let seq=0;
 cdp.on('Target.receivedMessageFromTarget',ev=>{
   if(ev.sessionId!==sessionId)return;
   const obj=JSON.parse(ev.message);
   if(obj.method==='Runtime.exceptionThrown')r.failures.push(obj.params.exceptionDetails.text);
   const item=messages.get(obj.id);
   if(!item)return;
   clearTimeout(item.timer);
   messages.delete(obj.id);
   if(obj.error)item.reject(new Error(obj.error.message));else item.resolve(obj.result);
 });
 function command(method,params={}){
   const id=++seq;
   return new Promise((resolve,reject)=>{
    messages.set(id,{resolve,reject,timer:setTimeout(()=>{messages.delete(id);reject(new Error('Timeout for toolbar command '+method))},8500)});
    cdp.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method,params})})
      .catch(e=>{clearTimeout(messages.get(id)?.timer);messages.delete(id);reject(e);});
   });
 }
 r.failures??=[];
 await command('Runtime.enable');
 async function evaluate(expression){
  const res=await command('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
  if(res.exceptionDetails)throw new Error('Popup: '+(res.exceptionDetails.exception?.description||res.exceptionDetails.text));
  return res.result.value;
 }
 const wait=(expression,ms)=>until(()=>evaluate(expression),expression,ms);
 const selector=sel=>'document.querySelector('+JSON.stringify(sel)+')';
 const read=sel=>evaluate(selector(sel)+'.innerText');
 const dimensions=()=>evaluate('({width:innerWidth,height:innerHeight,w:document.body.scrollWidth,h:document.body.scrollHeight,dpr:devicePixelRatio})');
 async function click(sel){
  const xy=await evaluate('(()=>{const el='+selector(sel)+';if(!el||!el.checkVisibility()||el.disabled)throw Error("Unavailable: "+'+JSON.stringify(sel)+');el.scrollIntoView({block:"nearest"});const b=el.getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()');
  for(const type of ['mousePressed','mouseReleased'])await command('Input.dispatchMouseEvent',{type,button:'left',clickCount:1,...xy});
 }
 const change=(sel,value)=>evaluate('(()=>{const el='+selector(sel)+';el.value='+JSON.stringify(value)+';el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}))})()');
 async function screenshot({path:file}={}){
  const {data}=await command('Page.captureScreenshot',{format:'png',fromSurface:true,captureBeyondViewport:false});
  fs.writeFileSync(file,Buffer.from(data,'base64'));
 }
 async function close(){
  await cdp.send('Target.closeTarget',{targetId:target.targetId});
  await until(async()=>!(await cdp.send('Target.getTargets')).targetInfos.some(t=>t.targetId===target.targetId),'toolbar closed');
  await cdp.detach();
 }
 await wait('document.readyState==="complete" && (document.querySelector("#controls:not([hidden])") || document.querySelector("#empty:not([hidden])")) !== null');
 await evaluate('document.fonts.ready.then(()=>true)');
 await delay(110);
 return {cdp,target,command,evaluate,wait,dimensions,close,click,change,read,screenshot,viewportSize:dimensions,
  locator:sel=>({innerText:()=>read(sel),click:()=>click(sel)})};
}
module.exports={popup,until,delay};

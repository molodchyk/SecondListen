'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const vm=require('node:vm');
const fs=require('node:fs');
const source=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');

function fakeWorker(mode='normal'){
  const store={futureKey:123};
  let listener,attempts=0,access='';
  const root='chrome-extension://test/';
  const chrome={
    storage:{local:{
      async setAccessLevel({accessLevel}){access=accessLevel},
      async get(keys){return Object.fromEntries(keys.filter(k=>Object.hasOwn(store,k)).map(k=>[k,store[k]]))},
      async set(edit){
        attempts++;
        if(mode==='drop')return;
        if(mode==='retry'&&attempts<3)throw new Error('device busy');
        Object.assign(store,edit);
      }
    }},
    runtime:{id:'test',getURL:()=>root,onMessage:{addListener:fn=>{listener=fn;}},
      onInstalled:{addListener(){}},onStartup:{addListener(){}}},
    commands:{onCommand:{addListener(){}}}
  };
  const ctx=vm.createContext({chrome,setTimeout:fn=>queueMicrotask(fn),importScripts:(...args)=>args.forEach(f=>vm.runInContext(source(f),ctx))});
  vm.runInContext(source('worker.js'),ctx);
  const local={id:'test',url:root+'index.html'};
  const ask=(data,sender=local)=>new Promise(resolve=>{if(listener(data,sender,resolve)!==true)resolve('ignored')});
  return {ask,store,attempts:()=>attempts,access:()=>access,mode:v=>mode=v};
}
test('only extension-origin requests can write recognized local settings',async()=>{
  const w=fakeWorker();
  const data={op:'save',key:'seconds',value:15};
  assert.equal(w.access(),'TRUSTED_CONTEXTS');
  for(const sender of [{id:'test',url:'https://example.test/'},{id:'other',url:'chrome-extension://test/'},{id:'test'},{}]){
    assert.equal(await w.ask(data,sender),'ignored');
  }
  for(const [key,value] of [['__proto__',true],['step',2],['seconds',35],['file','abc']]){
    assert.equal((await w.ask({op:'save',key,value})).ok,false);
  }
  assert.equal(w.attempts(),0);
  assert.equal((await w.ask(data)).options.seconds,15);
  assert.equal(w.store.futureKey,123);
});
test('failed writes retry and verify the actual stored value, including defaults',async()=>{
  const w=fakeWorker('retry');
  const response=await w.ask({op:'save',key:'captions',value:true});
  assert.equal(response.ok,true);
  assert.equal(w.attempts(),3);
  assert.equal(w.store.captions,true);
  w.mode('drop');
  assert.equal((await w.ask({op:'save',key:'seconds',value:10})).ok,false);
  assert.equal(w.attempts(),6);
  w.mode('normal');
  assert.equal((await w.ask({op:'save',key:'seconds',value:10})).ok,true);
});
test('the worker serializes rapid edits and never erases a different field',async()=>{
  const w=fakeWorker();
  const actions=[['captions',true],['step',.05],['minutes','1'],['seconds',30],['minutes','12'],['minutes','12.5']];
  const result=await Promise.all([...actions.map(([key,value])=>w.ask({op:'save',key,value})),w.ask({op:'read'})]);
  assert.ok(result.every(v=>v.ok));
  assert.equal(result.at(-1).options.minutes,'12.5');
  assert.deepEqual(w.store,{futureKey:123,captions:true,step:.05,minutes:'12.5',seconds:30});
});
function page({installed=true,readFailed=false}={}){
  const values=new Map();const states=[];const queue=[];
  let changed,storage,broken=readFailed;
  const chrome={runtime:{sendMessage(msg){
    if(msg.op==='read')return Promise.resolve({ok:!broken,options:Object.fromEntries(values)});
    return new Promise(resolve=>queue.push((ok)=>{if(ok)values.set(msg.key,msg.value);resolve({ok,options:Object.fromEntries(values)})}));
  }},storage:{onChanged:{addListener(fn){changed=fn}}}};
  const ctx=vm.createContext({chrome,location:{protocol:installed?'chrome-extension:':'file:'},
    window:{addEventListener:(name,fn)=>{if(name==='storage')storage=fn}},
    localStorage:{getItem:k=>values.get(k)??null,setItem:(k,v)=>{if(broken)throw new Error('full'); values.set(k,v)}}});
  vm.runInContext(source('src/core.js'),ctx); vm.runInContext(source('src/store.js'),ctx);
  const controller=ctx.SecondListenStore;
  controller.watch((prefs,failed,pending)=>states.push({prefs,failed,pending}));
  return {controller,values,states,queue,changed:(field,value)=>changed({[field]:{newValue:value}},'local'),
    storage:e=>storage(e),latest:()=>states.at(-1),break:yes=>broken=yes};
}
test('an old response cannot replace a later edit and independent tabs update untouched settings',async()=>{
  const p=page();await p.controller.load();
  const first=p.controller.save('minutes','1');const second=p.controller.save('minutes','18');
  assert.equal(p.latest().pending,1);
  p.changed('step',.25);p.changed('minutes','4');
  p.queue.shift()(false);await first;
  assert.equal(p.latest().pending,1);assert.equal(p.latest().prefs.minutes,'18');
  p.queue.shift()(true);await second;
  assert.equal(p.latest().failed,false);assert.equal(p.latest().pending,0);
  assert.equal(p.latest().prefs.step,.25);
  p.changed('minutes','4');assert.equal(p.latest().prefs.minutes,'4');
});
test('unconfirmed changes stay pending through load errors and can be retried',async()=>{
  const p=page({readFailed:true});await p.controller.load();assert.equal(p.latest().failed,true);
  const edit=p.controller.save('seconds',15);p.queue.shift()(false);await edit;
  assert.equal(p.latest().pending,1);assert.equal(p.latest().failed,true);
  p.break(false);const retry=p.controller.retry();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(p.latest().prefs.seconds,15);
  p.queue.shift()(true);await retry;
  assert.equal(p.latest().failed,false);assert.equal(p.latest().pending,0);
  assert.equal(p.values.get('seconds'),15);
});
test('the file demo stores only validated preferences and reports a storage interruption',async()=>{
  const p=page({installed:false});await p.controller.load();
  assert.equal(await p.controller.save('path','demo/video'),false);
  assert.equal(await p.controller.save('seconds',15),true);
  assert.deepEqual([...p.values.keys()],['second-listen-v1-seconds']);
  p.storage({key:'second-listen-v1-step',newValue:'0.25'});assert.equal(p.latest().prefs.step,.25);
  p.break(true);await p.controller.save('captions',true);assert.equal(p.latest().failed,true);
  p.break(false);await p.controller.retry();assert.equal(p.latest().pending,0);
  assert.equal(p.values.get('second-listen-v1-captions'),'true');
});

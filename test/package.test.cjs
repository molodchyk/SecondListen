'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {files,zip,hash,names}=require('../scripts/build.cjs');
const vm=require('node:vm');

test('only the reviewed runtime and media are included, with no site-wide access',()=>{
  const all=files();
  assert.equal(all.size,19);
  assert.deepEqual([...all.keys()],names);
  assert.ok(!names.some(n=>/^(test|scripts|dist|store-listing|docs)\//.test(n)));
  const manifest=JSON.parse(all.get('manifest.json'));
  assert.equal(manifest.incognito,'not_allowed');
  assert.match(manifest.content_security_policy.extension_pages,/connect-src 'none'/);
  for(const [file,b] of all){
    if(file.endsWith('.js')){
      const s=b.toString();
      assert.doesNotThrow(()=>new vm.Script(s,{filename:file}));
      assert.doesNotMatch(s,/\bfetch\s*\(|XMLHttpRequest|sendBeacon\(|WebSocket\(|\beval\(|\bnew Function\(|\.innerHTML\b|\.outerHTML\b/);
    }
  }
});
test('archive uses a fixed date, order and reproducible bytes',()=>{
  const a=zip(files()),b=zip(files());
  assert.equal(a.readUInt32LE(0),0x04034b50);
  assert.equal(a.readUInt32LE(a.length-22),0x06054b50);
  assert.equal(a.readUInt16LE(a.length-12),names.length);
  assert.equal(hash(a),hash(b));
});
test('only fixed, nonspecific values are registered for the voluntary removal page',async()=>{
  for (const lang of ['en-US','de','vi']){
    const events=[];let target='';
    const chrome={storage:{local:{setAccessLevel:async()=>{}}},commands:{onCommand:{addListener(){}}},
      i18n:{getUILanguage:()=>lang},runtime:{
        getURL:()=> 'chrome-extension://test/',getManifest:()=>({version:'1.0.0'}),
        onInstalled:{addListener:cb=>events.push(cb)},onStartup:{addListener:cb=>events.push(cb)},
        setUninstallURL:async url=>{target=url;},onMessage:{addListener(){}}
      }};
    const src=files();
    const ctx=vm.createContext({chrome,URLSearchParams,importScripts:(...args)=>args.forEach(f=>vm.runInContext(src.get(f).toString(),ctx))});
    vm.runInContext(src.get('worker.js').toString(),ctx);
    assert.equal(events.length,2);
    for(const fn of events){
      target='';
      await fn();
      assert.equal(target,'https://molodchyk.com/extensions/uninstall/#product=second-listen&source=chrome&version=1.0.0&lang='+lang);
    }
  }
});

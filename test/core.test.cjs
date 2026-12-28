'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/core.js');
const C = globalThis.SecondListenCore;

test('30 remaining minutes at 1.5× save ten minutes. A 15 minute target needs 2×', () => {
  const m = C.estimate({time:600, duration:2400, rate:1.5});
  assert.deepEqual(m, {remaining:1800, left:1200, saved:600, extra:0, tail:1800});
  assert.deepEqual(C.fit(m.remaining, '15'), {rate:2, earlier:false});
  assert.deepEqual(C.fit(1800,'20'), {rate:1.5, earlier:false});
});
test('duration from seconds supports hours, ends and unavailable values', () => {
  for (const [seconds, text] of [[0,'00:00'],[-4,'00:00'],[59.6,'01:00'],[3599.8,'1:00:00'],[360001,'100:00:01'],[Infinity,'—'],[NaN,'—'],[null,'—']]) {
    assert.equal(C.duration(seconds), text);
  }
  for(const [duration,time,rate] of [[null,22,1],[Infinity,0,1.5],[10,NaN,2],[5,1,0],[0,2,1]]){
    assert.equal(C.estimate({duration,time,rate}), null);
  }
  assert.equal(C.estimate({duration:3,time:20,rate:1}).left,0);
  assert.equal(C.estimate({duration:45,time:15,rate:.75}).saved,-10);
});
test('replay has one remaining segment at the temporary rate plus a tail at the prior speed', () => {
  const m=C.estimate({duration:1020,time:410,rate:1,replay:{anchor:420,before:2}});
  assert.equal(m.left,310);
  assert.equal(m.extra,10);
  assert.equal(m.tail,600);
  assert.equal(C.estimate({duration:40,time:0,rate:.5,replay:{anchor:20,before:1.25}}).left,56);
});
test('finish uses seconds for short clips and accepts decimal commas',()=>{
  assert.equal(C.fit(30,'15',true).rate,2);
  assert.equal(C.fit(30,'15').rate,.5);
  assert.equal(C.fit(60,'0,5').rate,2);
  assert.equal(C.fit(120,'1.5').rate,1.34);
  assert.deepEqual(C.fit(1801,'10'),{error:'tooFast',shortest:601});
  assert.deepEqual(C.fit(42.008-12.008,'2',true),{error:'tooFast',shortest:10});
  assert.deepEqual(C.fit(120,'5'),{rate:.5,earlier:true});
  for(const bad of ['0','00,00','-1','1/2','1e1','',',','.', null, '12345','0012.205','9:00','9999.99',NaN,Infinity,'<script>']) {
    assert.equal(C.fit(60,bad).error,'invalid', String(bad));
  }
  for (const bad of [0,-5,Infinity,NaN,undefined,null])assert.equal(C.fit(bad,'10').error,'unavailable');
});
test('calculated rates always meet feasible budgets, respect bounds and use the smallest qualifying hundredth',()=>{
  for (let tenths = 1; tenths < 100000; tenths += 37) {
    for (const minutes of ['0.1','1','2.3','10','18,5','45','120','9999']) {
      const remaining=tenths/10, seconds=Number(minutes.replace(',','.'))*60;
      const p=C.fit(remaining,minutes);
      if(remaining>3*seconds+1e-7){
        assert.equal(p.error,'tooFast');
        assert.ok(p.shortest>=remaining/3);
      }else{
        assert.ok(C.validRate(p.rate));
        assert.ok(remaining/p.rate<=seconds+1e-7);
        assert.ok(p.rate===.5 || remaining/(p.rate-.01)>seconds-1e-7);
      }
    }
  }
});
test('five presets evenly spaced, ruler is reversible, speed steps do not drift',()=>{
  [.5,1,1.5,2,3].forEach((x,i)=>assert.equal(C.toMark(x),i));
  for(let i=10;i<=60;i++)assert.equal(C.fromMark(C.toMark(i/20)),i/20);
  let speed=.5;
  for(let i=0;i<25;i++)speed=C.adjusted(speed,.1);
  assert.equal(speed,3);
  assert.equal(C.adjusted(3,.25),3);
  assert.equal(C.adjusted(.5,-.05),.5);
  assert.equal(C.adjusted(1.33,-.1),1.23);
  for(const bad of [-1,0,0.499,NaN,'1.5',3.01,Infinity])assert.equal(C.validRate(bad),false);
});
test('replay stays inside the current seekable segment including live DVR windows',()=>{
  const ranges=(...r)=>({length:r.length,start:n=>r[n][0],end:n=>r[n][1]});
  const t=ranges([12,40],[50,83],[90,93]);
  assert.equal(C.replayStart(t,60,30),50);
  assert.equal(C.replayStart(t,36,10),26);
  assert.equal(C.replayStart(t,90.13,10),90);
  assert.equal(C.replayStart(t,40.02,10),30.020000000000003);
  for(const bad of [0,.003,1.1,11,12.01,47.5,85,90,94,NaN,Infinity]){
    assert.equal(C.replayStart(t,bad,10),null);
  }
  assert.equal(C.replayStart(ranges(),100,10),null);
  assert.equal(C.replayStart(ranges([0,5]),2.1,10),0);
});
test('settings parsing preserves valid fields and rejects untrusted or corrupt input',()=>{
  const parsed=C.options({minutes:'1.5',shortBudget:'',seconds:5,cap:.75,step:.25,captions:true,notices:false,other:99});
  assert.deepEqual(parsed,{minutes:'1.5',shortBudget:'',seconds:5,cap:.75,step:.25,captions:true,notices:false});
  assert.deepEqual(C.options({seconds:999,cap:.42,step:2,captions:1,notices:'false',minutes:'<b>',url:'local'}),C.defaults);
  for (const bad of ['__proto__','constructor','prototype','toString','history','url','file'])assert.equal(C.valid(bad,true),false);
  assert.deepEqual(C.options(null),C.defaults);
});

// Node 24. Exercise the production handlers with synthetic vault and route providers.
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const worker=read('./worker/mobility.js');
const timing=await import('./upstream/src/lib/mobilityV7.ts');
const make=new Function('openVault','createTravelServices','mapSettings','leaveBy','signal',
  worker.replace(/^import .*$/gm,'').replaceAll('export function ','function ').replaceAll('export async function ','async function ')+
  '\nreturn {pulse,configure}');
const min=60000,base=Date.parse('2027-01-01T12:00:00+08:00');
const iso=n=>new Date(base+n*min).toISOString();
async function run(t,{end=40,start=60,cancel=false,duplicate=false,offline=false,stale=false}={}){
  let now=base;
  t.mock.method(Date,'now',()=>now);
  const row={title:'A',location:'B',start:iso(-60),end:iso(end)};
  const previous=createHash('sha256').update(JSON.stringify([row.title,row.start,row.location])).digest('hex');
  const w={start:base+start*min,expires:base+start*min,ready:base+10*min,previous,
    mode:'transit',travel:30,access:0,early:0,preparation:0,buffer:0};
  const d={legs:[w]},feed={updated:base-(stale?150:1)*min,expires:base+120*min,rows:cancel?[]:duplicate?[row,row]:[row]};
  const calls=[];
  const api=make((_,k)=>({data:k.startsWith('sync/')?{current:feed}:d,save(){}}),
    ()=>({route:async ({mode,departure})=>{
      calls.push({mode,departure});
      if(offline&&mode==='driving')throw Error();
      return {source:'amap',mode,observedAt:now,duration:mode==='driving'?600:1800};
    }}),()=>({route:true}),timing.leaveBy,timing.signal);
  const env={WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'};
  const request=action=>new Request('https://example.invalid',{method:'POST',headers:{'content-length':'50'},body:JSON.stringify({owner:'a',action,revision:0})});
  const check=()=>api.pulse(request('check'),env,x=>x,assert.fail);
  const first=await check();
  now+=2*min;
  assert.deepEqual((await check()).alerts,[]);
  return {first,w,calls,extend:n=>{now+=2*min;row.end=iso(n);return check()},foreground:()=>api.configure(request('foreground'),env,'a',x=>x,assert.fail)};
}
test('extension recalculates both paths without switching mode',async t=>{
  const {first,w,calls,foreground}=await run(t);
  assert.match(first.alerts[0],/晚到 10 分钟.*12:50/);
  assert.equal(w.mode,'transit');
  assert.equal(calls[0].departure,iso(40));
  assert.equal((await foreground()).legs[0].ready,base+40*min);
});
for(const option of ['cancel','duplicate','stale'])test(option,async t=>{
  const {w,calls}=await run(t,{[option]:true});
  assert.equal(calls.length,0);
  assert.equal(!!w.paused,option!=='stale');
});
test('overlap skips routing',async t=>{
  const {first,calls}=await run(t,{end:65});
  assert.match(first.alerts[0],/冲突/);
  assert.equal(calls.length,0);
});
test('fallback outage preserves warning',async t=>{
  const {first}=await run(t,{offline:true});
  assert.match(first.alerts[0],/晚到 10 分钟/);
  assert.doesNotMatch(first.alerts[0],/可考虑/);
});
test('only material deterioration reopens a late warning',async t=>{
  const {extend}=await run(t);
  assert.deepEqual((await extend(42)).alerts,[]);
  assert.match((await extend(46)).alerts[0],/晚到 16 分钟/);
});
test('early finish keeps the original mode',async t=>{
  const {calls,w}=await run(t,{end:5});
  assert.equal(w.report.ready,base+5*min);
  assert.ok(calls.every(c=>c.mode==='transit'));
});
test('detect evening handoff risk without pretending to know live evening traffic',async t=>{
  const {first,calls,extend}=await run(t,{start:360,end:340});
  assert.match(first.alerts[0],/只有 20 分钟.*还差 10 分钟/);
  assert.deepEqual((await extend(342)).alerts,[]);
  assert.match((await extend(346)).alerts[0],/还差 16 分钟/);
  assert.equal(calls.length,0);
});
test('comfortable evening transfer stays quiet',async t=>{
  const {first,calls}=await run(t,{start:360,end:300});
  assert.deepEqual(first.alerts,[]);
  assert.equal(calls.length,0);
});

function feedback(t){
  let now=base;
  t.mock.method(Date,'now',()=>now);
  const d={legs:[]};
  const api=make((_,key)=>({data:d,save(){}}),null,null,timing.leaveBy,timing.signal);
  const call=async(action,extra={})=>api.configure(new Request('https://example.invalid',{method:'POST',
    body:JSON.stringify({action,revision:d.revision||0,...extra})}),{WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'},'a',x=>x,(n,msg)=>{throw Error(n+msg)});
  async function trip(day,gap,mode='transit',travel=25){
    now=base+day*86400000;
    const id='leg'+d.legs.length+'-'+day+'-'+mode;
    d.legs.push({id,travel,start:now+60*min,expires:now+60*min,mode,repeat:false});
    await call('depart',{id});
    now+=(travel+gap)*min;
    const result=await call('arrive',{id});
    return {id,result};
  }
  return {trip,call,d};
}
test('opt in and count only confirmed samples, undo suppresses learning',async t=>{
  const {trip,call,d}=feedback(t);
  const off=await trip(0,10);
  assert.equal(off.result.legs[0].elapsed,undefined);
  await call('calibration',{enabled:true});
  const {id,result}=await trip(1,10);
  assert.equal(result.legs[0].elapsed,35);
  assert.deepEqual(result.insights,{});
  await call('countTrip',{id});
  assert.equal(d.samples.length,1);
  await call('undo',{id});
  assert.equal(d.samples.length,0);
});
test('robust buffer respects bands, confirmed preferences and reset',async t=>{
  const {trip,call,d}=feedback(t);
  await call('calibration',{enabled:true});
  for(const [i,gap] of [8,7,50].entries()){
    const {id}=await trip(i,gap);
    const result=await call('countTrip',{id});
    assert.equal(result.insights['transit:single:short'].extra,i===2?10:0);
  }
  assert.deepEqual(d.prefs,{});
  const {id}=await trip(3,10,'driving');
  const x=await call('countTrip',{id});
  assert.equal(x.insights['driving:single:short'].extra,0);
  await call('clearSamples',{key:'transit:single:short'});
  assert.equal(d.samples.length,1);
  await call('calibration',{enabled:false});
  assert.deepEqual(d.samples,[]);
});
test('skip, daily deduplication, expiry and cap',async t=>{
  const {trip,call,d}=feedback(t);
  await call('calibration',{enabled:true});
  for(const day of [0,0,1,2,3,4,5]){
    const {id}=await trip(day,6);
    await call('countTrip',{id});
    assert.equal(d.samples.length,Math.min(day+1,5));
  }
  const {id}=await trip(37,20);
  await call('ignoreTrip',{id});
  assert.equal(d.samples.length,0);
});

test('morning advice accounts for delays already priced in and does not change a rule',async t=>{
  const now=base-240*min;
  t.mock.method(Date,'now',()=>now);
  for(const [duration,expected] of [[25,true],[33,false]]){
    const w={start:now+120*min,expires:now+120*min,mode:'transit',travel:25,early:0,preparation:0,access:0,buffer:0};
    const d={legs:[w],calibration:true,samples:[1,2,3].map(n=>({key:'transit:single:short',gap:10,at:now-86400000*n}))};
    const feed={updated:now,expires:w.start,rows:[{start:iso(-120),end:iso(-90)}]};
    const api=make((_,k)=>({data:k.startsWith('sync/')?{current:feed}:d,save(){}}),
      ()=>({route:async()=>({source:'amap',mode:w.mode,duration:duration*60,observedAt:now})}),
      ()=>({route:true}),timing.leaveBy,timing.signal);
    const response=await api.pulse(new Request('https://example.invalid',{method:'POST',headers:{'content-length':'50'},body:JSON.stringify({action:'check',owner:'a'})}),
      {WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'},x=>x,assert.fail);
    assert.equal(response.alerts[0].includes('09:25'),expected);
    assert.equal(w.buffer,0);
  }
});

// Node 24. Exercise the production handlers with synthetic vault and route providers.
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const worker=read('./worker/mobility.js');
const timing=await import('./upstream/src/lib/mobilityV7.ts');
const make=new Function('routeAllowance','openVault','createTravelServices','mapSettings','leaveBy','signal',
  worker.replace(/^import .*$/gm,'').replaceAll('export function ','function ').replaceAll('export async function ','async function ')+
  '\nreturn {pulse,configure}').bind(null,timing.routeAllowance);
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

const from={lat:31.212,lng:121.451},to={lat:31.34,lng:121.35};
async function regular(t){
  const f=feedback(t);
  await f.call('calibration',{enabled:true});
  await f.call('routeMemory',{enabled:true});
  for(const [day,gap] of [6,9,18].entries()){
    const {id}=await f.trip(day,gap);
    Object.assign(f.d.legs.at(-1),{from,to});
    await f.call('countTrip',{id});
  }
  return f;
}
test('direction, new destination, mode and weekday scope cannot borrow route history',async t=>{
  const {d,call}=await regular(t);
  const lookup=overrides=>call('routeHistory',{from,to,mode:'transit',repeat:false,...overrides});
  assert.deepEqual((await lookup({})).history,{extra:10,days:3});
  for(const args of [{from:to,to:from},{to:{...to,lat:30}},{mode:'walking'},{repeat:true}]){
    assert.equal((await lookup(args)).history,null);
  }
  assert.ok(!JSON.stringify(d.paths).includes('121.451'));
  await call('routeMemory',{enabled:false});
  assert.equal(d.paths.length,0);
  assert.equal(d.samples.length,3);
  assert.ok(!d.routeSalt);
  await call('routeMemory',{enabled:true});
  assert.equal((await lookup({})).history,null);
});
test('withdraw arrival and clear group remove matching evidence',async t=>{
  const {d,call}=await regular(t);
  await call('undo',{id:d.legs.at(-1).id});
  assert.equal(d.paths.length,2);
  await call('clearSamples',{key:'transit:single:short'});
  assert.deepEqual(d.paths,[]);
});
for(const [travel,buffer,extra] of [[25,0,10],[30,0,5],[35,0,0],[25,10,0]]){
  test('proactive review: duration '+travel+' buffer '+buffer,async t=>{
    const {d}=await regular(t);
    const now=Date.now(),start=now+70*min;
    const w={from,to,start,expires:start,travel:25,mode:'transit',early:0,buffer,preparation:0,access:0};
    d.legs=[w];
    const feed={updated:now,expires:start,rows:[]};
    const api=make((_,k)=>({data:k.startsWith('sync/')?{current:feed}:d,save(){}}),
      ()=>({route:async()=>({source:'amap',mode:w.mode,duration:travel*60,observedAt:now})}),
      ()=>({route:true}),timing.leaveBy,timing.signal);
    const check=()=>api.pulse(new Request('https://example.invalid',{method:'POST',headers:{'content-length':'50'},body:JSON.stringify({action:'check',owner:'a'})}),
      {WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'},x=>x,assert.fail);
    const first=await check();
    assert.equal(w.report.leave,start-(travel+buffer+extra)*min);
    assert.equal(w.buffer,buffer);
    assert.equal(first.alerts[0].includes('同向行程'),extra>0);
    d.checked-=2*min;
    assert.deepEqual((await check()).alerts,[]);
  });
}
test('morning compares later handoffs, surfaces only the tightest and stays quiet on retry',async t=>{
  const now=base-240*min;
  t.mock.method(Date,'now',()=>now);
  const leg=(hour,gap)=>({start:now+hour*60*min,expires:now+hour*60*min,ready:now+(hour*60-gap)*min,
    mode:'driving',travel:30,early:10,buffer:5,preparation:0,access:0});
  const d={legs:[leg(2,100),leg(6,50),leg(8,40),leg(10,100)]};
  const feed={updated:now,expires:now+12*60*min,rows:[{start:iso(-120),end:iso(-90)}]};
  const api=make((_,k)=>({data:k.startsWith('sync/')?{current:feed}:d,save(){}}),
    ()=>({route:async()=>({source:'amap',mode:'driving',duration:1800,observedAt:now})}),
    ()=>({route:true}),timing.leaveBy,timing.signal);
  const check=()=>api.pulse(new Request('https://example.invalid',{method:'POST',headers:{'content-length':'50'},body:JSON.stringify({action:'check',owner:'a'})}),
    {WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'},x=>x,assert.fail);
  const first=await check();
  assert.equal(first.alerts.length,1);
  assert.match(first.alerts[0],/16:00.*早 5 分钟.*15:15/);
  assert.doesNotMatch(first.alerts[0],/14:00|18:00/);
  d.checked-=2*min;
  assert.deepEqual((await check()).alerts,[]);
});

async function chain(t,{minimum=20,independent=false,paused=false,late=10}={}){
  t.mock.method(Date,'now',()=>base);
  const rows=[['A',-10,20],['B',40,60],['C',85,115],['D',140,180]].map(([title,a,b])=>({title,location:title,start:iso(a),end:iso(b)}));
  const hashes=rows.map(r=>createHash('sha256').update(JSON.stringify([r.title,r.start,r.location])).digest('hex'));
  const legs=rows.slice(1).map((r,i)=>({
    id:r.title,from:{...from,name:r.title},to,mode:'driving',travel:20,early:0,preparation:0,buffer:0,access:0,
    start:Date.parse(r.start),expires:Date.parse(r.start),match:hashes[i+1],previous:i===1&&independent?null:hashes[i],
    ready:Date.parse(rows[i].end),minimum:i===1?minimum:0,paused:i===0&&paused
  }));
  const d={legs},current={updated:base,expires:base+6*3600000,rows};
  const api=make((_,k)=>({data:k.startsWith('sync/')?{current}:d,save(){}}),
    ()=>({route:async({places,mode})=>({source:'amap',mode,duration:(places[0].name==='B'?20+late:20)*60,observedAt:base})}),
    ()=>({route:true}),timing.leaveBy,timing.signal);
  const check=()=>api.pulse(new Request('https://example.invalid',{method:'POST',headers:{'content-length':'50'},body:JSON.stringify({action:'check',owner:'a'})}),
    {WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'},x=>x,assert.fail);
  const first=await check();
  d.checked-=2*min;
  assert.deepEqual((await check()).alerts,[]);
  return {legs,first};
}
test('protect minimum visit and absorb delay before unaffected fourth event',async t=>{
  const {legs,first}=await chain(t);
  assert.equal(legs[1].report.ready,base+70*min);
  assert.equal(legs[1].report.arrival,base+90*min);
  assert.match(first.alerts.join(' '),/至少留 20 分钟.*晚到 5 分钟/);
  assert.equal(legs[2].report.ready,base+115*min);
});
for(const args of [{minimum:0},{independent:true},{paused:true},{late:0}]){
  test('do not manufacture downstream delay '+JSON.stringify(args),async t=>{
    const {legs}=await chain(t,args);
    assert.equal(legs[1].report.ready,base+60*min);
    assert.equal(legs[1].report.inbound,undefined);
  });
}
test('new conflict cannot propose leaving before inbound arrival',async t=>{
  const {legs}=await chain(t,{late:35});
  assert.match(legs[1].report.msg,/冲突/);
  assert.equal(legs[1].report.leave,undefined);
});

test('preview keeps public transit when feasible and recovers with a faster mode when needed',async()=>{
  const {stripTypeScriptTypes}=await import('node:module');
  const source=read('./upstream/src/agent/Connections.tsx');
  const code=source.slice(source.indexOf('function chooseRoute('),source.indexOf('function DayQueue('));
  const {chooseRoute}=await import('data:text/javascript,'+encodeURIComponent(stripTypeScriptTypes('export '+code)));
  const car={mode:'driving',travel:20,early:5,buffer:5};
  const metro={...car,mode:'transit',travel:35};
  const options=[car,metro];
  assert.equal(chooseRoute(options,base,base+45*min,true),metro);
  const usual={...metro,allowance:10};
  assert.equal(chooseRoute([car,usual],base,base+54*min,true),car);
  assert.equal(chooseRoute([car,usual],base,base+55*min,true),usual);
  assert.equal(chooseRoute(options,base,base+44*min,true),car);
  assert.equal(chooseRoute(options,base,base+60*min,false),car);
  assert.equal(chooseRoute([],base,base+30*min,true),undefined);
  assert.equal(chooseRoute([metro],base,base+30*min,true),metro);
});

function visitFixture(t,kind='moment',drive=()=>600,transit=()=>1800){
  let now=base;
  t.mock.method(Date,'now',()=>now);
  const row={source:'calendar',title:'session',location:'venue',start:iso(10),end:iso(75)};
  const feed={current:{updated:base,expires:base+120*min,rows:[row]}};
  const d={legs:[]};
  const api=make((_,k)=>({data:k.startsWith('sync/')?feed:d,save(){}}),
    ()=>({route:async({mode})=>({source:'amap',mode,observedAt:now,duration:mode==='driving'?drive():transit()})}),
    ()=>({route:true}),timing.leaveBy,timing.signal);
  const env={WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'};
  const req=body=>new Request('https://example.invalid',{method:'POST',headers:{'content-length':'80'},
    body:JSON.stringify({owner:'a',revision:d.revision||0,...body})});
  const goal={kind,opening:base+10*min,target:base+20*min,end:base+75*min};
  const leg={goal,match:JSON.stringify([row.title,row.start,row.location]),start:goal.target,
    from:{lat:31,lng:121},to:{lat:32,lng:120},travel:15,mode:'transit',early:0,access:0,buffer:0,preparation:0};
  const add=(extra={})=>api.configure(req({action:'start',...leg,...extra}),env,'a',x=>x,n=>n);
  return {row,d,feed,leg,add,save:body=>api.configure(req({id:d.legs[0]?.id,...body}),env,'a',x=>x,n=>n),check:()=>{now+=2*min;return api.pulse(req({action:'check'}),env,x=>x,assert.fail)}};
}
for(const kind of ['moment','duration'])test('respect visit intent and suppress repeats: '+kind,async t=>{
  const {add,check,d}=visitFixture(t,kind);
  assert.equal((await add()).legs[0].goal.kind,kind);
  const first=await check();
  assert.match(first.alerts[0],kind==='moment'?/12:20 关键环节/:/至少参加 55 分钟/);
  assert.match(first.alerts[0],/还能参加 43 分钟.*备选可赶上/);
  assert.equal(d.legs[0].mode,'transit');
  assert.deepEqual((await check()).alerts,[]);
});
test('changed end pauses instead of promising attendance',async t=>{
  const {add,check,row,d}=visitFixture(t);
  await add();row.end=iso(45);
  assert.match((await check()).alerts[0],/已暂停/);
  assert.equal(d.legs[0].paused,true);
  assert.deepEqual((await check()).alerts,[]);
});
test('reject out-of-window, recurring, ambiguous, stale and duplicate goals',async t=>{
  const {add,leg,feed,row}=visitFixture(t);
  assert.equal(await add({repeat:true}),400);
  assert.equal(await add({goal:{...leg.goal,end:leg.start}}),400);
  assert.equal(await add({start:leg.start+min}),400);
  feed.current.rows.push(row);assert.equal(await add(),409);feed.current.rows.pop();
  feed.current.updated-=180*min;assert.equal(await add(),409);feed.current.updated=base;
  await add();assert.equal(await add({goal:null,start:leg.goal.opening}),409);
});

test('local intent resolves a single visit constraint, never guesses a second one',()=>{
  const parse=s=>timing.parseVisitIntent(s,base+360*min,base+480*min);
  for(const [text,minutes] of [['我想赶晚上七点半的交流',450],['19:43前到',463],['只参加最后半小时',450],['至少待四十五分钟',435],['留够37分钟',443]]){
    const result=parse(text);
    assert.equal(result?.target,base+minutes*min,text);
    assert.deepEqual(Object.keys(result).sort(),['end','kind','opening','target']);
  }
  for(const s of ['七点半','我不想赶晚上七点半的交流','19:76','19:00或19:30','18:00','20:00','至少待120分钟','19:00可以吗','至少待0分钟','明晚七点'])assert.equal(parse(s),undefined,s);
  assert.equal(timing.parseVisitIntent('至少待20分钟',base,base+1440*min),undefined);
});
test('a missed estimate is unknown, a lost or reopened option is actionable once',async t=>{
  let seconds=600;
  const {add,check,d}=visitFixture(t,'moment',()=>seconds);
  await add();
  assert.match((await check()).alerts[0],/最迟 12:10/);
  seconds=NaN;
  assert.deepEqual((await check()).alerts,[]);
  seconds=1200;
  assert.match((await check()).alerts[0],/也已赶不上/);
  assert.deepEqual((await check()).alerts,[]);
  seconds=540;
  assert.match((await check()).alerts[0],/现在有可赶上的备选.*最迟 12:11/);
  assert.match((await check()).alerts[0],/也已赶不上/);
  assert.deepEqual((await check()).alerts,[]);
  assert.equal(d.legs[0].mode,'transit');
});
test('only material departure advances break deduplication',async t=>{
  let seconds=300;
  const {add,check}=visitFixture(t,'duration',()=>seconds);
  await add();await check();
  seconds=480;assert.deepEqual((await check()).alerts,[]);
  seconds=600;assert.match((await check()).alerts[0],/最迟 12:10/);
  assert.deepEqual((await check()).alerts,[]);
});
test('first verified fallback after an outage is not swallowed by the original warning',async t=>{
  let seconds=NaN;
  const {add,check}=visitFixture(t,'moment',()=>seconds);
  await add();await check();
  seconds=600;
  assert.match((await check()).alerts[0],/现在有可赶上的备选/);
  assert.deepEqual((await check()).alerts,[]);
});

test('batch confirmation checks both calendar anchors even without a custom arrival goal',async t=>{
  const {leg,add,feed,row,d}=visitFixture(t);
  const prior={...row,title:'first',start:iso(-30),end:iso(3)};
  feed.current.rows.push(prior);
  const part={...leg,start:base+10*min,goal:undefined,travel:4,ready:base+3*min,
    previous:JSON.stringify([prior.title,prior.start,prior.location])};
  const confirm=()=>add({action:'batch',legs:[part]});
  prior.end=iso(6);assert.equal(await confirm(),409);
  prior.end=iso(3);feed.current.rows.push(row);assert.equal(await confirm(),409);
  feed.current.rows.pop();row.location='changed';assert.equal(await confirm(),409);
  row.location='venue';feed.current.updated-=180*min;assert.equal(await confirm(),409);
  assert.equal(d.legs.length,0);
  feed.current.updated=base;assert.equal((await confirm()).legs.length,1);
});

const agenda=(titles=['出发','拜访','研讨'])=>titles.map((title,i)=>({
  title,opening:base+i*120*min,end:base+(i*120+60)*min,canArrive:i>0,canCarry:i<titles.length-1
}));
test('resolve mixed constraints independently of names, locations and clause order',()=>{
  const plan=timing.parseDayIntent('有余量就坐地铁，拜访至少待三十七分钟，第三场16:25前到',agenda());
  assert.equal(plan.prefer,true);
  assert.equal(plan.constraints[0].minimum,37);
  assert.equal(plan.constraints[0].goal.target,base+143*min);
  assert.equal(plan.constraints[1].goal.target,base+265*min);
  assert.deepEqual(plan,timing.parseDayIntent('杭州讨论16:25前到，优先公交，第二场至少待37分钟',agenda(['北京','上海签约','杭州讨论'])));
  const moved=timing.parseDayIntent('拜访至少待37分钟',agenda(['起点','研讨','拜访']));
  assert.equal(moved.constraints[0].index,2);
  assert.equal(moved.constraints[0].goal.target,base+263*min);
});
test('the tighter of deadline and minimum controls arrival, retain downstream duration',()=>{
  for(const [clock,target] of [['14:15',135],['14:40',140]]){
    const input='怎么快怎么走，第二场至少参加40分钟，拜访'+clock+'前到';
    const result=timing.parseDayIntent(input,agenda());
    assert.equal(result.prefer,false);
    assert.equal(result.constraints[0].goal.target,base+target*min);
    assert.equal(result.constraints[0].minimum,40);
    assert.ok(!JSON.stringify(result).includes('拜访'));
  }
});
test('never silently drop an ambiguous, conflicting or unsupported clause',()=>{
  for(const raw of ['第一场至少留10分钟','第4场至少留20分钟','时间优先，优先地铁','第二场至少待35分钟，顺便买票','第二场14:15前到，第二场14:35前到','第二场至少待70分钟','优先地铁，不去第三场','第二场不想待20分钟','第二场至少待20分钟，']){
    assert.ok(timing.parseDayIntent(raw,agenda()).error,raw);
  }
  assert.ok(timing.parseDayIntent('拜访至少待20分钟',agenda(['起点','拜访','拜访'])).error);
  const broken=agenda();broken[1].canCarry=false;
  assert.ok(timing.parseDayIntent('第二场至少留20分钟',broken).error);
  broken[1].canArrive=false;
  assert.ok(timing.parseDayIntent('第二场14:15前到',broken).error);
});

test('explicit priorities resolve by title or position and never derive from meeting names',()=>{
  const a=timing.parseDayIntent('第二场至少留15分钟，研讨必须准时，第三场16:20前到',agenda());
  assert.deepEqual(a.important,[2]);
  assert.equal(a.constraints.length,2);
  assert.deepEqual(timing.parseDayIntent('优先地铁',agenda(['起点','重要会议','签约'])).important,[]);
  assert.deepEqual(timing.parseDayIntent('第三场不能迟到，第二场很重要',agenda()).important,[1,2]);
  assert.ok(timing.parseDayIntent('研讨很重要',agenda(['起点','研讨','研讨'])).error);
});

async function handoffFixture(t){
  let now=base;
  t.mock.method(Date,'now',()=>now);
  const rows=[['A',-15,5],['B',25,45],['C',70,90]].map(([title,a,b])=>({source:'calendar',title,location:title,start:iso(a),end:iso(b)}));
  const keys=rows.map(r=>JSON.stringify([r.title,r.start,r.location]));
  const d={legs:[]},current={updated:base,expires:base+120*min,rows};
  const api=make((_,k)=>({data:k.startsWith('sync/')?{current}:d,save(){}}),
    ()=>({route:async({mode})=>({source:'amap',mode,duration:1200,observedAt:now})}),
    ()=>({route:true}),timing.leaveBy,timing.signal);
  const env={WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'};
  const req=body=>new Request('https://example.invalid',{method:'POST',headers:{'content-length':'80'},body:JSON.stringify({owner:'a',revision:d.revision||0,...body})});
  const save=body=>api.configure(req(body),env,'a',x=>x,n=>n);
  const legs=rows.slice(1).map((r,i)=>({mode:'driving',travel:20,early:0,preparation:0,access:0,buffer:0,
    from,to,start:Date.parse(r.start),match:keys[i+1],previous:keys[i],ready:Date.parse(rows[i].end),minimum:i?15:0,important:i===1}));
  const result=await save({action:'batch',legs});
  assert.equal(result.legs[1].important,true);
  const id=result.legs[0].id;
  return {d,current,mark:action=>save({action,id}),time:n=>{now=base+n*min},
    check:()=>api.pulse(req({action:'check'}),env,x=>x,assert.fail)};
}
test('arrival after the original target protects the next stay without enabling history, and undo releases it',async t=>{
  const {d,mark,time,check}=await handoffFixture(t);
  time(40);
  const saved=await mark('arrive');
  assert.equal(saved.legs[1].stayUntil,base+55*min);
  assert.equal(saved.calibration,false);
  assert.equal((await mark('foreground')).legs[0].ready,base+55*min);
  assert.equal(await mark('arrive'),400);
  const warning=await check();
  assert.match(warning.alerts[0],/重要到场.*标记到达时间 12:40.*至少留 15 分钟.*晚到 5 分钟/);
  time(42);assert.deepEqual((await check()).alerts,[]);
  await mark('undo');
  assert.equal(d.legs[1].handoff,undefined);
  assert.equal(d.legs[1].report,undefined);
  assert.equal((await mark('foreground')).legs[1].ready,base+45*min);
});
test('marked arrival cannot shorten a calendar commitment or bypass stale sources',async t=>{
  const {mark,time,current,check}=await handoffFixture(t);
  time(20);await mark('arrive');
  assert.equal((await mark('foreground')).legs[0].ready,base+45*min);
  current.updated-=180*min;
  assert.equal(await mark('foreground'),409);
  assert.match((await check()).alerts[0],/来源过期/);
});
test('prioritize a tight important handoff and avoid repeat alerts',async t=>{
  const {check,time}=await handoffFixture(t);
  const result=await check();
  assert.match(result.alerts[0],/重要到场.*仅有 5 分钟余量/);
  time(2);assert.deepEqual((await check()).alerts,[]);
});

const tracked=(id,n,extra={})=>({id,start:base+n*min,repeat:false,travel:25,early:5,buffer:5,preparation:10,mode:'transit',...extra});
test('whole trip permits a first commitment only with a verified origin',()=>{
  const events=agenda();
  assert.ok(timing.parseDayIntent('第一场至少留30分钟',events).error);
  events[0].canArrive=true;
  const request=timing.parseDayIntent('第一场至少留30分钟，第三场必须准时',events);
  assert.equal(request.constraints[0].index,0);
  assert.equal(request.constraints[0].minimum,30);
  assert.deepEqual(request.important,[2]);
});
test('one decision favors urgency, then priority, excluding completed and suspended goals',()=>{
  const later=tracked('later',90,{important:true}),early=tracked('early',48);
  const pick=(...legs)=>timing.nextDecision(legs,base)?.id;
  assert.equal(pick(later,early),'early');
  const trouble=tracked('trouble',15),critical=tracked('critical',24,{important:true});
  assert.equal(pick(trouble,critical,early),'critical');
  assert.equal(pick({...critical,paused:true},{...trouble,done:'2027-01-01'},later),'later');
  assert.equal(pick(tracked('gone',-30),tracked('future',1440)),undefined);
});
test('a stale fallback never becomes a departure recommendation',()=>{
  const report={start:base+20*min,at:base,travel:30,msg:'late',alternative:{mode:'driving',travel:15}};
  const leg=tracked('trip',20,{report});
  assert.match(timing.nextDecision([leg],base).action,/驾车/);
  assert.doesNotMatch(timing.nextDecision([leg],base+6*min).action,/驾车/);
  assert.match(timing.nextDecision([{...leg,report:{...report,travel:undefined,msg:'来源过期'}}],base+6*min).action,/核对这段行程/);
});
test('minimum stay overruns are visible before opening details',()=>{
  const decision=timing.nextDecision([tracked('transfer',30,{stayUntil:base+15*min})],base);
  assert.match(decision.action,/晚 10 分钟/);
  assert.match(decision.detail,/12:15/);
});

async function twoDays(t){
  let now=base;
  t.mock.method(Date,'now',()=>now);
  const rows=[['visit',-10,60],['hotel',120,1440],['client',1260,1320],['return',1560,1620]].map(([title,a,b])=>({title,source:title==='client'?'calendar':'gmail',location:title,start:iso(a),end:iso(b),allDay:title==='hotel'}));
  const keys=rows.map(r=>JSON.stringify([r.title,r.start,r.location]));
  const d={legs:[]},current={updated:base,expires:base+2880*min,rows};
  const api=make((_,k)=>({data:k.startsWith('sync/')?{current}:d,save(){}}),
    ()=>({route:async({mode})=>({source:'amap',mode,duration:1200,observedAt:now})}),
    ()=>({route:true}),timing.leaveBy,timing.signal);
  const env={WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'};
  const req=body=>new Request('https://example.invalid',{method:'POST',headers:{'content-length':body.action==='check'?'50':'1400'},body:JSON.stringify({owner:'a',revision:d.revision||0,...body})});
  const save=body=>api.configure(req(body),env,'a',x=>x,n=>n);
  const legs=[{start:base+600*min,ready:base+60*min,hotelIn:base+1440*min},
    {start:base+1260*min,ready:base+1140*min,hotelOut:base+1440*min},
    {start:base+1500*min,ready:base+1320*min,station:base+1560*min,important:true}].map((l,i)=>({...l,mode:'driving',travel:20,early:0,preparation:0,access:0,buffer:0,from,to,match:keys[i+1],previous:keys[i]}));
  return {rows,legs,d,submit:()=>save({action:'batch',legs}),advance:n=>{now=base+n*min;current.updated=now},
    check:()=>api.pulse(req({action:'check'}),env,x=>x,assert.fail)};
}
test('overnight: use confirmed hotel departure floor and station deadline across midnight',async t=>{
  const {submit,d,advance,check}=await twoDays(t);
  assert.equal((await submit()).legs.length,3);
  advance(1200);await check();
  assert.equal(d.legs[0].report.ready,base+1140*min);
  advance(1470);assert.match((await check()).alerts.join(' '),/13:00 到站（14:00 班次）/);
  advance(1472);assert.deepEqual((await check()).alerts,[]);
});
for(const action of ['cancel stay','change checkout','change train'])test('overnight: pause on '+action,async t=>{
  const {submit,d,advance,check,rows}=await twoDays(t);
  assert.equal((await submit()).legs.length,3);
  if(action==='cancel stay')rows.splice(1,1);
  if(action==='change checkout')rows[1].end=iso(1450);
  if(action==='change train')rows[3].start=iso(1570);
  advance(1190);assert.match((await check()).alerts.join(' '),/暂停/);
  assert.equal(d.legs[action==='change train'?1:0].paused,true);
});
test('overnight: never save an unverified hotel or forged departure margin',async t=>{
  const {submit,legs}=await twoDays(t);
  legs[0].hotelIn+=min;assert.equal(await submit(),409);
  legs[0].hotelIn-=min;legs[2].station+=min;assert.equal(await submit(),400);
});

function reviewFixture(t){
  let now=base;
  t.mock.method(Date,'now',()=>now);
  const rows=[['西岸',5,60],['张江',80,100]].map(([location,a,b])=>({source:'calendar',title:'会面',location,start:iso(a),end:iso(b)}));
  const d={},feed={current:{updated:base,expires:base+180*min,rows}};
  const api=make((_,k)=>({data:k.startsWith('sync/')?feed:d,save(){}}),assert.fail,assert.fail,timing.leaveBy,timing.signal);
  const env={WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'};
  const req=body=>new Request('https://example.invalid',body?{method:'POST',headers:{'content-length':'80'},body:JSON.stringify({owner:'a',revision:d.revision||0,...body})}:{});
  return {rows,d,feed,time:n=>{now=base+n*min},
    watch:b=>api.configure(req(b),env,'a',x=>x,n=>n),
    pulse:(action='check')=>api.pulse(req({action}),env,x=>x,assert.fail)};
}
test('first visit finds a transfer without tracking, sending, or retaining addresses',async t=>{
  const {watch,pulse,d,time}=reviewFixture(t);
  assert.equal((await watch()).cue.advice,'12:50 前离开上一场');
  assert.deepEqual((await pulse()).alerts,[]);
  assert.equal(await watch({action:'reserve',minutes:-5}),400);
  assert.equal((await watch({action:'reserve',minutes:15})).cue,null);
  await watch({action:'reserve',minutes:45});
  time(2);
  assert.match((await pulse()).alerts[0],/预留 45 分钟算，12:35/);
  assert.equal((await pulse('receipt')).due,false);
  assert.equal(d.legs.length,0);
  assert.doesNotMatch(JSON.stringify(d),/西岸|张江/);
  time(5);assert.deepEqual((await pulse()).alerts,[]);
  time(40);assert.match((await watch()).cue.advice,/已过/);
  time(61);assert.equal((await watch()).cue,null);
});
test('dismiss exact pair, recover, re-evaluate changed times and reject stale dismissal',async t=>{
  const {watch,pulse,rows,time}=reviewFixture(t);
  const {cue}=await watch({action:'reserve',minutes:30});
  assert.equal((await watch({action:'ignoreGap',id:cue.id})).cue,null);
  assert.deepEqual((await pulse()).alerts,[]);
  assert.equal((await watch({action:'restoreGaps'})).cue.id,cue.id);
  rows[1].start=iso(25);
  assert.equal(await watch({action:'ignoreGap',id:cue.id}),409);
  time(2);assert.match((await pulse()).alerts[0],/重叠.*无法兼顾/);
  rows[1].start=iso(95);assert.equal((await watch()).cue,null);
  rows[1].start=iso(80);await watch({action:'reserve',minutes:0});
  time(4);assert.deepEqual((await pulse()).alerts,[]);
});
for(const [name,change] of Object.entries({
  dismissed:({feed})=>feed.dismissed=base,stale:({feed})=>feed.current.updated=base-121*min,
  online:({rows})=>rows[0].location="腾讯会议",same:({rows})=>rows[0].location="张 江",
  order:({rows})=>rows[0].source="gmail",removed:({rows})=>rows.pop(),
  allDay:({rows})=>rows[1].allDay=true,tracked:({d})=>d.legs.push({paused:true,start:base+80*min,expires:base+90*min})
}))test('review excludes '+name,async t=>{
  const f=reviewFixture(t);await f.watch({action:'reserve',minutes:30});change(f);
  assert.equal((await f.watch()).cue,null);assert.deepEqual((await f.pulse()).alerts,[]);
});

test('delegate one recovery, update subsequent checks, restore original settings and withdraw authority',async t=>{
  const {add,save,check,d}=visitFixture(t);
  await add({buffer:1,early:1,preparation:2});
  const consent=await save({action:'autoRescue',enabled:true});
  const result=await check();
  assert.match(result.alerts[0],/驾车.*公交地铁预计晚到 12 分钟.*已按授权.*12:06 准备.*12:18 到达.*12:08 出发/);
  assert.equal(result.revision,consent.revision+1);
  const w=d.legs[0];
  assert.equal(w.mode,'driving');assert.equal(w.autoRescue,false);
  assert.equal(w.report.alternative,undefined);
  assert.equal(w.report.arrival,base+18*min);
  assert.deepEqual((await check()).alerts,[]);
  assert.equal(await save({action:'autoRescue',enabled:true}),400);
  assert.equal(await save({action:'restoreMode',revision:consent.revision}),409);
  const restored=(await save({action:'restoreMode'})).legs[0];
  assert.equal(restored.mode,'transit');assert.equal(restored.travel,15);
  assert.equal(restored.switched,undefined);assert.equal(restored.report,undefined);
  await check();assert.equal(w.mode,'transit');
});
for(const [name,adjust] of Object.entries({
  revoked:f=>f.save({action:'autoRescue',enabled:false}),
  preference:f=>{f.d.prefs['driving:single']={access:9}},
  preparation:f=>{f.d.legs[0].preparation=9},
  stale:f=>{f.feed.current.updated=base-125*min},
  changed:f=>{f.row.end=iso(30)},
  paused:f=>f.save({action:'pause'}),
  departed:f=>f.save({action:'depart'})
}))test('no autonomous change when '+name,async t=>{
  const f=visitFixture(t);await f.add();await f.save({action:'autoRescue',enabled:true});
  await adjust(f);await f.check();assert.equal(f.d.legs[0].mode,'transit');
});
for(const feasible of [true,false])test('transit must work at actual planned departure '+feasible,async t=>{
  let calls=0;
  const f=visitFixture(t,'moment',()=>1800,()=>++calls===1||feasible?600:1200);
  await f.add({mode:'driving'});await f.save({action:'autoRescue',enabled:true});
  await f.check();
  assert.equal(calls,2);assert.equal(f.d.legs[0].mode,feasible?'transit':'driving');
});
test('consent cannot be smuggled through initial route or applied to walking',async t=>{
  const f=visitFixture(t);await f.add({mode:'walking',autoRescue:true});
  assert.equal(f.d.legs[0].autoRescue,undefined);
  assert.equal(await f.save({action:'autoRescue',enabled:true}),400);
});

async function deadlineFixture(t,{three=false}={}){
  let now=base,firstTravel=25;
  t.mock.method(Date,'now',()=>now);
  const rows=[['A',-10,20],['B',40,65],['C',80,105],['D',120,140]].slice(0,three?4:3)
    .map(([title,a,b])=>({title,location:title,start:iso(a),end:iso(b),source:'calendar'}));
  const keys=rows.map(r=>JSON.stringify([r.title,r.start,r.location]));
  const current={updated:base,expires:base+180*min,rows},d={},calls=[];
  const api=make((_,k)=>({data:k.startsWith('sync/')?{current}:d,save(){}}),
    ()=>({route:async({mode,places})=>{
      calls.push(mode);
      if(mode!=='driving')throw Error('offline');
      return {source:'amap',mode,duration:(places[0].lat===31?firstTravel:20)*60,observedAt:now};
    }}),()=>({route:true}),timing.leaveBy,timing.signal);
  const env={WAYLINE_PRIVATE_SYNC:'1',WAYLINE_MAP_OWNER:'a'};
  const req=body=>new Request('https://example.invalid',body?{method:'POST',headers:{'content-length':'80'},body:JSON.stringify({owner:'a',revision:d.revision||0,...body})}:{});
  const watch=body=>api.configure(req(body),env,'a',x=>x,assert.fail);
  const point=i=>({lat:31+i*0.1,lng:121});
  const legs=rows.slice(1).map((r,i)=>({mode:'driving',travel:20,access:0,buffer:0,preparation:0,early:0,
    from:point(i),to:point(i+1),start:Date.parse(r.start),ready:Date.parse(rows[i].end),
    previous:keys[i],match:keys[i+1],minimum:i?20:0,important:i===rows.length-2}));
  await watch({action:'batch',legs});
  return {d,current,calls,watch,time:n=>{now=base+n*min},congestion:n=>{firstTravel=n},
    check:()=>api.pulse(req({action:'check'}),env,x=>x,assert.fail)};
}
for(const three of [false,true])test('protect a downstream arrival across '+(three?3:2)+' confirmed transfers in one alert',async t=>{
  const f=await deadlineFixture(t,{three});
  const starts=f.d.legs.map(w=>w.start);
  const first=await f.check();
  assert.equal(first.alerts.length,1);
  assert.match(first.alerts[0],/提前 5 分钟，12:15 前离场.*至少留 20 分钟，13:00 前走/);
  if(three)assert.match(first.alerts[0],/14:00.*13:40 前走/);
  const hint=(await f.watch()).deadline;
  assert.equal(hint.count,three?3:2);
  assert.equal(hint.id,f.d.legs[0].id);assert.equal(hint.targetId,f.d.legs.at(-1).id);
  assert.equal(hint.leave,base+15*min);assert.equal(hint.until,base+5*min);
  assert.deepEqual(starts,f.d.legs.map(w=>w.start));
  f.time(2);assert.deepEqual((await f.check()).alerts,[]);
  f.time(4);f.congestion(30);
  const slower=await f.check();assert.equal(slower.alerts.length,1);assert.match(slower.alerts[0],/12:10 前离场/);
  f.time(9);assert.equal((await f.watch()).deadline,undefined);
});
test('an updated source or a paused route retires the prior suggestion immediately',async t=>{
  const f=await deadlineFixture(t);await f.check();
  assert.ok((await f.watch()).deadline);
  f.time(2);f.current.updated+=min;assert.equal((await f.watch()).deadline,undefined);
  await f.check();assert.ok((await f.watch()).deadline);
  assert.equal((await f.watch({action:'pause',id:f.d.legs[0].id})).deadline,undefined);
});
for(const [reason,change] of Object.entries({
  paused:f=>f.d.legs[0].paused=true,
  moved:f=>f.d.legs[1].from.lat+=1,
  unlinked:f=>f.d.legs[1].previous=null,
  ambiguous:f=>f.current.rows.push(f.current.rows[1]),
  stale:f=>f.current.updated=base-121*min,
  cancelled:f=>f.current.rows.pop(),
  'no confirmed stop length':f=>f.d.legs[1].minimum=0,
  'not enough time before opening':f=>f.d.legs[1].minimum=25,
  'preparation time missed':f=>f.d.legs[0].preparation=16,
  'no route':f=>f.congestion(0),
  'ordinary destination':f=>f.d.legs[1].important=false
}))test('do not propose a multi-leg departure when '+reason,async t=>{
  const f=await deadlineFixture(t);change(f);
  await f.check();assert.equal((await f.watch()).deadline,undefined);
});
test('retain early arrival, preparation and buffer; do not suggest leaving before the first visit opens',async t=>{
  const f=await deadlineFixture(t);Object.assign(f.d.legs[0],{buffer:2,preparation:8,early:3});
  await f.check();
  const {deadline}=await f.watch();
  assert.equal(deadline.leave,base+10*min);
  assert.equal(deadline.until,base+2*min);
  assert.match(deadline.detail,/12:02 开始准备/);
  f.time(2);assert.equal((await f.watch()).deadline,undefined);
});
test('never shorten the explicit duration goal even when the next leg has a smaller minimum',async t=>{
  const f=await deadlineFixture(t);
  const first=f.d.legs[0];
  first.goal={kind:'duration',opening:first.start,target:first.start+min,end:base+65*min};
  first.start=first.goal.target;
  await f.check();assert.equal((await f.watch()).deadline,undefined);
});

test('only explicit itinerary requests are forwarded to the planner',()=>{
  assert.deepEqual(timing.tripRequest('安排今天，优先地铁，第三场必须准时'),{day:0,text:'优先地铁,第三场必须准时'});
  assert.deepEqual(timing.tripRequest('帮我规划明天的行程'),{day:1,text:''});
  assert.equal(timing.tripRequest('今天有哪些安排？'),undefined);
  assert.equal(timing.tripRequest('第三场必须准时吗？'),undefined);
  assert.equal(timing.tripRequest('第二场至少待20分钟').text,'第二场至少待20分钟');
});
test('day view retires linked advice after the preparation deadline and after departure',async t=>{
  const f=await deadlineFixture(t,{three:true});await f.check();
  const {legs,deadline}=await f.watch();
  assert.equal(timing.dayFocus(legs,base,deadline).chain,true);
  assert.ok(!timing.dayFocus(legs,deadline.until,deadline)?.chain);
  legs[0].departed='2027-01-01';
  assert.ok(!timing.dayFocus(legs,base,deadline)?.chain);
});
test('past deadline still allows an in-progress visit to be marked arrived',()=>{
  const w={start:base-1,id:'a',departed:'2027-01-01',mode:'driving'};
  assert.equal(timing.dayFocus([w],base).action,'到达了吗？');
  assert.equal(timing.dayFocus([w],base+91*min),undefined);
});
function earlyDraft(rows){
  const key=r=>JSON.stringify([r.title,r.start,r.location]);
  return {mode:'driving',travel:25,early:10,access:0,buffer:0,preparation:5,from:{lat:31,lng:121},to:{lat:31.1,lng:121},
    start:Date.parse(rows[1].start),ready:base+45*min,scheduledEnd:Date.parse(rows[0].end),previous:key(rows[0]),match:key(rows[1])};
}
test('earlier release is private to the reminder and can be restored',async t=>{
  const {watch,rows}=reviewFixture(t);
  const leg=earlyDraft(rows),receipt=await watch({action:'batch',legs:[leg]});
  assert.equal(receipt.legs[0].earlyExit,base+45*min);
  assert.equal((await watch({action:'foreground'})).legs[0].ready,base+45*min);
  assert.equal(rows[0].end,iso(60));
  const undone=await watch({action:'restoreEnd',id:receipt.legs[0].id});
  assert.equal(undone.legs[0].earlyExit,undefined);
  assert.equal((await watch({action:'foreground'})).legs[0].ready,base+60*min);
  assert.match(timing.dayFocus(undone.legs,base).action,/晚/);
});
test('a changed departure meeting invalidates an approved early exit',async t=>{
  const {watch,rows,pulse}=reviewFixture(t);
  await watch({action:'batch',legs:[earlyDraft(rows)]});
  rows[0].end=iso(70);
  assert.equal(await watch({action:'foreground'}),409);
  assert.match((await pulse()).alerts[0],/暂停/);
});
for(const [name,patch] of Object.entries({
  opening:{ready:base+5*min},moved:{scheduledEnd:base+59*min},minimum:{minimum:15},late:{ready:base+46*min},repeat:{repeat:true}
}))test('reject invalid release '+name,async t=>{
  const {watch,rows}=reviewFixture(t);
  assert.ok([400,409].includes(await watch({action:'batch',legs:[{...earlyDraft(rows),...patch}]})));
});

test('day profiles: read once without mutation, return only same-direction aggregates',async t=>{
  const {d,call}=await regular(t);
  const before=JSON.stringify(d);
  const profiles=await call('routeProfiles',{pairs:[{from,to},{from:to,to:from}]});
  assert.deepEqual(profiles,{profiles:[{transit:{days:3,extra:10},driving:null},{driving:null,transit:null}]});
  assert.equal(JSON.stringify(d),before);
  await assert.rejects(call('routeProfiles',{revision:0,pairs:[{from,to}]}),/409/);
  for(const pairs of [[],[null],Array(17).fill({from,to}),[{from,to:{lat:NaN,lng:121}}]])
    await assert.rejects(call('routeProfiles',{pairs}),/400/);
  await call('routeMemory',{enabled:false});
  await assert.rejects(call('routeProfiles',{pairs:[{from,to}]}),/400/);
});
test('one direction can be forgotten without losing other records, calibration or preferences',async t=>{
  const {d,call}=await regular(t);
  const id=d.legs.at(-1).id;
  d.paths.push({...d.paths[0],key:'another direction'});
  const saved=structuredClone(d.samples);
  const prefs=structuredClone(d.prefs);
  d.legs.at(-1).report={personal:10};
  const result=await call('forgetDirection',{id});
  assert.equal(result.legs.at(-1).history,undefined);
  assert.equal(result.legs.at(-1).report,undefined);
  assert.deepEqual(d.samples,saved);
  assert.deepEqual(d.prefs,prefs);
  assert.deepEqual(d.paths.map(s=>s.key),['another direction']);
  await assert.rejects(call('forgetDirection',{id}),/400/);
});
test('personal reserve is computed anew, never learned as a manual preference',async t=>{
  const {d,call}=await regular(t);
  const start=Date.now()+120*min;
  const leg={from,to,start,mode:'transit',travel:25,early:5,preparation:10,access:0,buffer:0,allowance:10};
  await call('learning',{enabled:true});
  await assert.rejects(call('batch',{legs:[{...leg,allowance:0}]}),/409/);
  await assert.rejects(call('batch',{legs:[{...leg,ready:start-39*min}]}),/409/);
  const view=await call('batch',{legs:[leg]});
  const row=view.legs.at(-1);
  assert.deepEqual(row.history,{extra:10,days:3});
  assert.equal(row.buffer,0);
  assert.equal(d.patterns['transit:single'].buffer,0);
  assert.equal(d.legs.at(-1).allowance,undefined);
  assert.equal(d.legs.at(-1).history,undefined);
  const focus=timing.nextDecision([row],Date.now());
  assert.match(focus.detail,/同向记录多留 10/);
  assert.equal(focus.at,start-50*min);
  const cleared=await call('forgetDirection',{id:row.id});
  assert.equal(timing.nextDecision([cleared.legs.at(-1)],Date.now()).at,start-40*min);
});
test('profile never double counts slower traffic, manual padding or live reports',()=>{
  const h={days:4,extra:15};
  assert.equal(timing.routeAllowance(h,5,5),5);
  assert.equal(timing.routeAllowance(h,10,5),0);
  assert.equal(timing.routeAllowance(h,20),0);
  assert.equal(timing.routeAllowance(h,5,-10),10);
  for(const bad of [null,{days:2,extra:10},{days:3,extra:100},{days:5,extra:-5}])
    assert.equal(timing.routeAllowance(bad,0),0);
  const start=base+100*min,leave=start-50*min;
  const leg={id:'t',mode:'transit',travel:35,start,history:h,early:0,preparation:0,buffer:0,
    report:{at:base,start,leave,personal:5,travel:45}};
  assert.equal(timing.nextDecision([leg],base).at,leave);
  assert.match(timing.nextDecision([leg],base).detail,/同向记录多留 5 分钟/);
  assert.equal(timing.nextDecision([leg],base+6*min).at,leave);
});

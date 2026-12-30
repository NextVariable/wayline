// Run from the built private Site root with node /path/to/check-wayline-v7.mjs.
// Synthetic owner, volatile encrypted storage, fake clock and map. No outbound traffic.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const worker=(await import(pathToFileURL(process.cwd()+'/dist/server/index.js'))).default;
const origin='https://wayline-r3-personal.beefylamb8.chatgpt.site',owner='qa@example.org';
const data=new Map();
const env={WAYLINE_MAP_OWNER:owner,WAYLINE_PRIVATE_SYNC:'1',AMAP_WEB_SERVICE_KEY:'a'.repeat(32),WAYLINE_VAULT_KEY:randomBytes(32).toString('hex'),BUCKET:{
 async get(k){return data.get(k)},async put(k,v,{onlyIf}){const old=data.get(k);
 if(old?onlyIf.etagMatches!==old.etag:onlyIf.etagDoesNotMatch!=='*')return null;
 const item={etag:String(Math.random()),arrayBuffer:async()=>v.buffer};data.set(k,item);return item}
}};
const min=60000,day=1440*min;
let now=Date.parse('2027-01-04T09:00:00+08:00'),travel=39;
Date.now=()=>now;
globalThis.fetch=async url=>{
 assert.equal(new URL(url).hostname,'restapi.amap.com');
 return Response.json({status:'1',route:{paths:[{distance:'15000',cost:{duration:String(travel*60)},steps:[{polyline:'121.40,31.2;121.43,31.22;121.45,31.25;121.5,31.3'}]}]}});
};
async function send(route,body,expect=200){
 const payload=body?JSON.stringify(body):undefined;
 const headers=route==='watch'?{origin,'oai-authenticated-user-email':owner,'oai-authenticated-user-id':'qa'}:{};
 const path=route==='sync'?'/api/r3/sync':'/api/v7/'+route;
 const r=await worker.fetch(new Request(origin+path,{method:body?'POST':'GET',body:payload,headers:{...headers,'Content-Type':'application/json',...(body?{'Content-Length':String(Buffer.byteLength(payload))}:{})}}),env,{});
 assert.equal(r.status,expect,route+' '+body?.action);return r.json();
}
const rule={from:{lat:31.2,lng:121.4},to:{lat:31.3,lng:121.5},start:now+70*min,mode:'driving',travel:27,early:10,preparation:10,buffer:0,access:0,repeat:false};
const state=()=>send('watch'),pulse=()=>send('pulse',{action:'check',owner});
const save=async(action,args={},expect)=>send('watch',{revision:(await state()).revision,action,...args},expect);
assert.deepEqual((await state()).legs,[]);
await save('batch',{legs:[rule,rule]},409);assert.equal((await state()).legs.length,0);
await save('learning',{enabled:true});
let a=await save('batch',{legs:[rule,{...rule,start:now+110*min}]});
assert.equal(a.legs.length,2);assert(!JSON.stringify(a).includes('121.4'));
let [first,second]=a.legs;
assert.equal((await save("foreground")).legs.length,2);assert.equal((await state()).revision,a.revision);
let check=await pulse();assert.equal(check.alerts.length,2);
assert.equal((await state()).legs[0].report?.travel,39);
assert.equal((await state()).legs[0].report.leave,now+21*min);
assert.equal(check.checked,(await send('pulse',{action:'receipt',owner})).checked);
now+=2*min;assert.deepEqual((await pulse()).alerts,[]);
await save('depart',{id:first.id});await save('pause',{id:second.id});
assert.deepEqual((await save("foreground")).legs.map(w=>[w.id,w.moving]),[[first.id,true]]);
now+=2*min;assert.equal((await pulse()).active,false);
await save('undo',{id:first.id});await save('resumeAll');
await save('arrive',{id:first.id});now+=2*min;travel=47;
assert.equal((await pulse()).alerts.length,1);assert(!(await state()).legs[0].report);
await save('pauseAll');assert(!(await send('pulse',{action:'receipt',owner})).active);
await save('resumeAll');assert.equal(Object.keys((await state()).candidates).length,0);
for(let i=0;i<2;i++){now+=day;await save('start',{...rule,start:now+90*min})}
const key='driving:single',scope={mode:'driving',repeat:false};
assert.equal((await state()).candidates[key].count,3);
assert(!(await state()).prefs[key]);
await save('confirm',scope);assert.equal((await state()).prefs[key].early,10);
await save('suspend',scope);assert((await state()).prefs[key].paused);
await save('enable',scope);assert(!(await state()).prefs[key].paused);
await save('remember',{...rule,early:20});assert.equal((await state()).prefs[key].early,20);
assert.equal((await state()).legs[0].early,10);
await save('forget',scope);assert(!(await state()).prefs[key]);assert(!(await state()).candidates[key]);
await save('learning',{enabled:false});await save('brief',{enabled:false});
assert.equal((await state()).brief,false);
now=Date.parse('2027-01-07T07:10:00+08:00');
const row={title:'test',location:'demo',start:'2027-01-07T09:10:00+08:00',end:'2027-01-07T09:40:00+08:00',source:'calendar',allDay:false};
const sync=rows=>send('sync',{action:'replace',owner,observed:now,date:'2027-01-07',calendarComplete:true,gmailComplete:true,rows});
await sync([row]);await save('start',{...rule,start:Date.parse(row.start),match:JSON.stringify([row.title,row.start,row.location])});
travel=27;assert.deepEqual((await pulse()).alerts,[]);
now+=2*min;await sync([]);assert.match((await pulse()).alerts[0],/已暂停/);assert((await state()).legs[0].paused);
now+=2*min;assert.deepEqual((await pulse()).alerts,[]);
await save('brief',{enabled:true});await sync([row]);now+=2*min;
assert.match((await pulse()).alerts[0],/今日/);now+=2*min;assert.deepEqual((await pulse()).alerts,[]);
console.log('PASS queue, atomic batch, repeat suppression, timed route, receipt, state transitions, preference lifecycle, revised event, morning opt-out');

now=Date.parse('2027-01-08T08:00:00+08:00');
await save('start',{...rule,start:now+82*min});
assert.equal((await send('pulse',{action:'receipt',owner})).due,true);
assert.match((await pulse()).alerts[0],/08:35 开始准备/);
now+=min*2;assert.deepEqual((await pulse()).alerts,[]);
console.log('PASS hourly boundary 08:00 → 08:35, with no duplicate');

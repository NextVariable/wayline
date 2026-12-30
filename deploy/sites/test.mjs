import {strict as assert} from 'node:assert';
import worker from './dist/server/index.js';
import {randomBytes} from 'node:crypto';
const storage=new Map();
const env={WAYLINE_VAULT_KEY:randomBytes(32).toString("hex"),BUCKET:{
 async get(k){return storage.get(k)},
 async put(k,v,{onlyIf}){const p=storage.get(k); if(p?onlyIf.etagMatches!==p.etag:onlyIf.etagDoesNotMatch!=='*')return null;
 const o={etag:Math.random().toString(),arrayBuffer:async()=>v.buffer};storage.set(k,o);return o}
}};
const base="https://wayline.example.com";
async function call(path,user='a',method='GET',data,origin=base) {
 const headers=user?{'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.org'}:{};
 return worker.fetch(new Request(base+path,{method,headers:{...headers,origin,'Content-Type':'application/json'},body:JSON.stringify(data)}),env,{waitUntil(){}})
}
assert.equal((await call('/api/workspace',null)).status,401);
const page=await(await call('/')).text(); assert.match(page,/wayline-build/);assert.match(page,/waylineBrowserKey/);
for(const m of page.matchAll(/(?:href|src)="(\/[^"]+)"/g))assert.equal((await call(m[1])).status,200);
const {account}=await (await call('/api/auth/me')).json();assert.equal(account.id.length,64);
const root='/api/workspace';
assert.equal((await(await call(root)).json()).version,0);
const sample={baseVersion:0,workspace:{format:'whereto-workspace',version:1,marker:'test-marker'}};
assert.equal((await call(root,'a','PUT',sample,'https://example.org')).status,403);
assert.equal((await call(root,'a','PUT',sample)).status,200);
assert.equal((await call(root,'a','PUT',sample)).status,409);
assert.equal((await(await call(root)).json()).workspace.marker,sample.workspace.marker);
assert.equal((await(await call(root,'b')).json()).workspace,null);
for(const item of storage.values())assert(!Buffer.from(await item.arrayBuffer()).includes(sample.workspace.marker));
const owner='google:'+account.id, cal='/api/calendar/google/';
for(const [path,flag] of [[cal+'status?owner='+owner,'configured'],['/api/auth/gmail/status','enabled'],['/api/ai/status','enabled']]){
 const r=await call(path);const obj=await r.json(); console.log(path.split('?')[0],r.status,obj[flag]);assert.equal(obj[flag],false);
}
assert.equal((await call('/api/route','a','POST',{})).status,503);
env.GOOGLE_CLIENT_ID='unit-test';env.GOOGLE_CLIENT_SECRET=randomBytes(32).toString('hex');
for (const [path,redirect] of [[cal+'connect?owner='+owner,cal+'callback'],['/api/auth/gmail/start','/api/auth/google/callback']]){
 const r=await call(path,'a','POST',{});const obj=await r.json();console.log(path.split('?')[0],r.status,Object.keys(obj));const url=new URL(obj.url||obj.authUrl);assert.equal(url.origin,'https://accounts.google.com');assert.equal(url.searchParams.get('redirect_uri'),base+redirect);assert(url.searchParams.get('code_challenge'));assert(r.headers.get('set-cookie')?.includes('HttpOnly'));
 assert(!url.href.includes(env.GOOGLE_CLIENT_SECRET));
}
assert.equal((await call(cal+'status?owner='+owner,'b')).status,401);
assert(!page.includes(env.WAYLINE_VAULT_KEY));
console.log('Pass: build, auth boundary, cross-origin rejection, version, encrypted writes, isolation, missing providers, OAuth initiation with test-only inputs');
for (const path of ['/workspace','/showcase','/?route=r3'])assert.match(await (await call(path)).text(),/wayline-build/);
for(const file of ["city","region"])assert.equal((await call("/art/"+file+".webp")).status,404);
const providers="/api/r3/providers";
assert.equal((await call(providers,null)).status,401);
const flags=await (await call(providers)).json();
assert.equal(flags.google,true);
assert.equal(flags.routes,false);
assert(!JSON.stringify(flags).includes(env.GOOGLE_CLIENT_SECRET));
env.AMAP_WEB_SERVICE_KEY=randomBytes(16).toString("hex");
env.VITE_AMAP_SECURITY_CODE=randomBytes(16).toString("hex");
env.VITE_AMAP_KEY=randomBytes(16).toString("hex");
const html=await (await call('/')).text();
assert(html.includes(env.VITE_AMAP_KEY));
for(const k of ['AMAP_WEB_SERVICE_KEY','VITE_AMAP_SECURITY_CODE','GOOGLE_CLIENT_SECRET'])assert(!html.includes(env[k]));
assert.equal((await (await call(providers)).json()).routes,true);
console.log('Pass: no placeholder maps, private provider status, browser key isolation');
const path='/api/r3/import';
const snapshot={owner:'a@example.org',date:'test',expires:Date.now()+60000,rows:[{title:'owner-record',secret:'never'}]};
env.WAYLINE_OWNER_IMPORT=JSON.stringify(snapshot);
assert.equal((await call(path,null)).status,401);
assert.deepEqual((await (await call(path,'b')).json()).rows,[]);
const record=await call(path);
assert.match(record.headers.get('cache-control'),/no-store/);
assert.deepEqual((await record.json()).rows,[{title:'owner-record'}]);
assert(!((await (await call('/')).text()).includes("owner-record")));
assert.equal((await call(path,'a','POST',{dismiss:true},'https://example.org')).status,403);
assert.equal((await call(path,'a','POST',{dismiss:true})).status,200);
assert.deepEqual((await (await call(path)).json()).rows,[]);
env.WAYLINE_OWNER_IMPORT=JSON.stringify({...snapshot,date:"test2",expires:Date.now()-1});
assert.deepEqual((await (await call(path)).json()).rows,[]);
console.log("Pass: owner-only import, field allowlist, dismissal, expiry");

const profileEndpoint="/api/r3/personal-map";
const makeToken=()=>randomBytes(16).toString("hex");
const profile={browser:makeToken(),security:makeToken(),route:makeToken(),style:makeToken()};
env.WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE="amap://styles/"+profile.style;
assert((await (await call('/')).text()).includes(profile.style));
for(const k of ['VITE_AMAP_KEY','VITE_AMAP_SECURITY_CODE','AMAP_WEB_SERVICE_KEY','WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE'])delete env[k];
const change=(data,user="a",site=base)=>call(profileEndpoint,user,"POST",data,site);
assert.equal((await change(profile)).status,403);
env.WAYLINE_MAP_OWNER="a@example.org";
assert.equal((await change(profile,null)).status,401);
assert.equal((await change(profile,"b")).status,403);
assert.equal((await change(profile,"a","https://example.org")).status,403);
assert.equal((await change({...profile,other:"x"})).status,400);
assert.equal((await change({...profile,security:"bad"})).status,400);
assert.equal((await change({...profile,style:profile.route})).status,400);
assert.equal((await change({...profile,style:"x".repeat(1030)})).status,413);
const savedMap=await change(profile);
assert.equal(savedMap.status,200);
assert.deepEqual(await savedMap.json(),{saved:true,style:true,route:true});
const ownerView=await (await call('/')).text();
const otherView=await (await call('/','b')).text();
assert(ownerView.includes(profile.browser)&&ownerView.includes(profile.style));
assert(!ownerView.includes(profile.security)&&!ownerView.includes(profile.route));
for(const token of Object.values(profile)){
 assert(!otherView.includes(token));
 for(const entry of storage.values())assert(!Buffer.from(await entry.arrayBuffer()).includes(token));
}
assert.equal((await (await call(providers)).json()).routes,true);
assert.equal((await (await call(providers,'b')).json()).routes,false);
assert.equal((await change({disconnect:true})).status,200);
assert(!(await (await call('/')).text()).includes(profile.browser));
assert.equal((await (await call(providers)).json()).routes,false);
console.log("Pass: owner-only native map, legacy style, isolation, encrypted storage, removal");

const sync=data=>worker.fetch(new Request(base+"/api/r3/sync",{method:"POST",headers:{"content-type":"application/json","content-length":String(Buffer.byteLength(JSON.stringify(data)))},body:JSON.stringify(data)}),env,{});
const date=new Date(Date.now()+28800000).toISOString().slice(0,10);
const row={title:"private-test-title",source:"calendar",start:date+"T12:30:00+08:00",end:date+"T14:30:00+08:00",location:"test-address",body:"do not keep"};
const data={owner:env.WAYLINE_MAP_OWNER,action:"replace",date,observed:Date.now(),calendarComplete:true,gmailComplete:true,rows:[row,row,{...row,title:"rail",source:"gmail"}]};
assert.equal((await sync(data)).status,403);
env.WAYLINE_PRIVATE_SYNC="1";
assert.equal((await call("/api/r3/sync","a","POST",data)).status,403);
assert.equal((await sync({...data,owner:"other@example.org"})).status,403);
assert.equal((await sync({...data,gmailComplete:false})).status,400);
assert.equal((await sync({...data,rows:[{...row,start:"bad"}]})).status,400);
const receipt=await (await sync(data)).json();
assert.equal(receipt.calendar,1);assert.equal(receipt.gmail,1);assert(!receipt.rows);
assert.deepEqual(await(await sync(data)).json(),receipt);
assert.deepEqual(await(await sync({owner:data.owner,action:"receipt"})).json(),receipt);
assert.equal((await sync({...data,observed:data.observed-1})).status,409);
assert.equal((await call(path,null)).status,401);
assert.deepEqual((await(await call(path,'b')).json()).rows,[]);
const read=await(await call(path)).json();
assert.equal(read.rows.length,2);assert(!read.rows[0].body);
for(const entry of storage.values())assert(!Buffer.from(await entry.arrayBuffer()).includes(row.title));
const realNow=Date.now;
try {
  Date.now=()=>receipt.expires+1;
  assert.deepEqual(await(await call(path)).json(),{expired:true,updated:data.observed,rows:[]});
  assert.deepEqual(await(await call(path,"b")).json(),{rows:[]});
} finally {Date.now=realNow}
assert.equal((await call(path,'a','POST',{dismiss:true})).status,200);
assert.deepEqual((await(await call(path)).json()).rows,[]);
console.log("Pass: gated private feed, owner check, readback, stale and duplicate writes, field minimization");
// Run both callback paths through the hosted Worker without contacting Google.
{
 const originalFetch=globalThis.fetch;
 try {
  for(const [start,statusPath,success] of [
   [cal+'connect?owner='+owner,cal+'status?owner='+owner,200],
   ['/api/auth/gmail/start','/api/auth/gmail/status',303]
  ]){
   const connected=async()=> (await (await call(statusPath)).json()).connected;
   assert.equal(await connected(),false);
   for(const email of ['b@example.org','a@example.org']){
    const startResponse=await call(start,'a','POST',{});
    const cookie=startResponse.headers.get('set-cookie').split(';')[0];
    const payload=await startResponse.json();
    const params=new URL(payload.url||payload.authUrl).searchParams;
    assert.equal(params.get('access_type'),'offline');
    const callback=new URL(params.get('redirect_uri'));
    callback.searchParams.set('state',params.get('state'));
    callback.searchParams.set('code','test-only');
    const finish=()=>worker.fetch(new Request(callback,{headers:{cookie,
     'oai-authenticated-user-id':'a','oai-authenticated-user-email':'a@example.org'}}),env,{});
    let exchanges=0;
    globalThis.fetch=async(url,options)=>{
     if(String(url)==='https://oauth2.googleapis.com/token'){
      exchanges++;
      assert.equal(options.body.get('redirect_uri'),params.get('redirect_uri'));
      assert(options.body.get('code_verifier'));
      return Response.json({scope:params.get('scope'),access_token:'fixture-access',refresh_token:'fixture-refresh',expires_in:3600});
     }
     if(String(url)==='https://openidconnect.googleapis.com/v1/userinfo')
      return Response.json({sub:'fixture',email,email_verified:true});
     if(String(url).startsWith('https://www.googleapis.com/calendar/v3/users/me/calendarList?'))
      return Response.json({items:[{id:email,primary:true,accessRole:'owner'}]});
     if(String(url).startsWith('https://www.googleapis.com/calendar/v3/calendars/'+encodeURIComponent(email)+'/events?'))
      return Response.json({items:[{id:'test-event',summary:'测试会议',start:{dateTime:new Date(Date.now()+3600000).toISOString()},end:{dateTime:new Date(Date.now()+5400000).toISOString()}}]});
     if(String(url).startsWith('https://gmail.googleapis.com/gmail/v1/users/me/messages?'))
      return Response.json({messages:[],resultSizeEstimate:0});
     throw Error('Unexpected request in isolated callback test');
    };
    const result=await finish();
    const matches=email==='a@example.org';
    assert.equal(result.status,matches?success:403);
    if(matches&&success===303)assert.equal(result.headers.get('location'),'/?gmail=connected');
    if(matches&&success===200)assert.match(await result.text(),/calendar=connected/);
    assert.equal((await finish()).status,400);
    assert.equal(exchanges,1);
    if(matches && success===200){
      // Exercise Worker Request bytes and an actual first read, not just the OAuth return.
      const select=cal+'select?owner='+owner;
      assert.equal((await call(select,'a','POST',{calendarIds:[email]})).status,200);
      const state=await (await call(statusPath)).json();
      assert.deepEqual(state.selected,[email]);
      assert.equal(state.events[0].title,'测试会议');
      assert(state.lastSync);
      assert.equal((await call(select,'a','POST',{calendarIds:['invalid']})).status,400);
      assert.equal((await call(select,'a','POST',{calendarIds:['a'.repeat(16000)]})).status,413);
      assert.equal((await (await call(statusPath)).json()).events.length,1);
    }else if(matches){
      const sync=await call('/api/auth/gmail/sync','a','POST',{});
      assert.equal(sync.status,200);
      assert((await (await call(statusPath)).json()).lastSync);
    }
    assert.equal(await connected(),matches);
   }
  }
  for(const item of storage.values())assert(!Buffer.from(await item.arrayBuffer()).includes('fixture-refresh'));
 } finally { globalThis.fetch=originalFetch; }
 console.log('Pass: simulated Calendar and Gmail callbacks, matching identity, single-use state, first sync and persisted connection');
}

await (await import('./ai-budget.test.mjs')).default({call,env});

// No shared client is installed. This is an encrypted per-owner connection.
{
 const endpoint='/api/r3/google-setup';
 const user='personal';
 const id=(await(await call('/api/auth/me',user)).json()).account.id;
 const fields={client_id:"1234567890-fixture1234.apps.googleusercontent.com",client_secret:randomBytes(26).toString("hex")};
 const post=(data,overrides={})=>worker.fetch(new Request(base+endpoint,{method:"POST",headers:{
    'oai-authenticated-user-id':user,'oai-authenticated-user-email':user+'@example.org',
    'x-wayline-profile':id,'content-type':'application/json',origin:base,...overrides},body:JSON.stringify(data)}),env,{});
 env.WAYLINE_MAP_OWNER=user+'@example.org';
 assert.equal((await post(fields)).status,409);
 delete env.GOOGLE_CLIENT_ID;
 delete env.GOOGLE_CLIENT_SECRET;
 assert.equal((await call(endpoint,null)).status,401);
 assert.equal((await call(endpoint,'b')).status,403);
 assert.equal((await post(fields,{'oai-authenticated-user-email':'b@example.org'})).status,403);
 assert.equal((await post(fields,{origin:"https://example.net"})).status,403);
 assert.equal((await post(fields,{'x-wayline-profile':'other'})).status,403);
 assert.equal((await post({...fields,key:"unexpected"})).status,400);
 assert.equal((await post({...fields,client_secret:"x".repeat(1050)})).status,413);
 assert.equal((await post({...fields,client_id:"not-a-client"})).status,400);
 const setup=await call(endpoint,user);
 assert.match(setup.headers.get("content-security-policy"),/default-src 'none'/);
 assert.match(await setup.text(),/data-saved="no"/);
 assert.deepEqual(await(await post(fields)).json(),{saved:true});
 assert.equal((await post(fields)).status,409);
 assert.equal((await(await call(providers,'b')).json()).google,false);
 assert.equal((await(await call(providers,user)).json()).google,true);
 for(const page of [endpoint,"/",providers,"/api/auth/gmail/status",cal+"status?owner=google:"+id]){
    const response=await call(page,user);
    assert.equal(response.status,200);
    assert(!(await response.text()).includes(fields.client_secret));
 }
 for(const start of [cal+"connect?owner=google:"+id,"/api/auth/gmail/start"]){
    const response=await(await call(start,user,"POST",{})).json();
    const auth=new URL(response.url||response.authUrl);
    assert.equal(auth.searchParams.get("client_id"),fields.client_id);
    assert(!auth.href.includes(fields.client_secret));
 }
 for(const entry of storage.values())assert(!Buffer.from(await entry.arrayBuffer()).includes(fields.client_secret));
 assert.deepEqual(await(await post({remove:true})).json(),{saved:false});
 assert.equal((await(await call(providers,user)).json()).google,false);
 console.log("Pass: owner Web client, field allowlist, encryption, removal, origin and identity isolation");
}

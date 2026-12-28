import {manageClient,personalClient,forgetClient,hasSharedClient,callbackURLs} from "./personal-google.js";
import {receive,readSync} from "./sync.js";
import {mapSettings,editMap,forgetMap} from "./personal-map.js";
import assets from "./assets.js";
import {openVault} from "./storage.js";
import {ai} from "./ai.js";
import {createAccountService} from "../upstream/server/accounts.mjs";
import {createGoogleCalendarService} from "../upstream/server/google-calendar.mjs";
import {createTravelServices} from "../upstream/server/travel-services.mjs";
import {createCalendarPlaceResolver} from "../upstream/server/calendar-places.mjs";
import {handleMap} from "../upstream/server/mac-map.mjs";
import {createRateLimiter} from "../upstream/server/rate-limit.mjs";
const origin='https://wayline.example.com';
const headers={'Cache-Control':'private, no-store','Referrer-Policy':'strict-origin-when-cross-origin','X-Content-Type-Options':'nosniff','X-Wayline-Revision':'r3-native-map'};
const json=(data,status=200)=>Response.json(data,{status,headers});
const fail=(status,error)=>json({error},status);
const perUser=createRateLimiter({limit:90}),shared=createRateLimiter({limit:1500});
const types={html:'text/html',js:'text/javascript',css:'text/css',svg:'image/svg+xml',json:'application/json'};
const bridge=(request,u)=>{
  const req={method:request.method,headers:Object.fromEntries(request.headers),url:u.pathname+u.search,
    async *[Symbol.asyncIterator](){if(request.body)for await (const chunk of request.body) yield chunk;}};
  const h=new Headers(headers);
  const res={headersSent:false,status:200,setHeader(k,v){
    h.delete(k);for(const part of Array.isArray(v)?v:[v])h.append(k,String(part))
  },writeHead(code,obj={}){
    this.status=code;this.headersSent=true;for(const [k,v] of Object.entries(obj))this.setHeader(k,v);
  },end(body){this.result=new Response(body??null,{headers:h,status:this.status})}};
  return {req,res};
};
async function serve(request,bindings,ctx){
  const u=new URL(request.url),route=u.pathname;
  if(route==="/api/r3/sync"&&u.origin===origin)return receive(request,bindings,json,fail);
  const subject=request.headers.get("oai-authenticated-user-id");
  const email=request.headers.get("oai-authenticated-user-email")?.trim().toLowerCase();
  if(!subject||!email)return fail(401,'请先登录 ChatGPT');
  const id=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode("wayline-sites:"+subject))),b=>b.toString(16).padStart(2,'0')).join('');
  const personal=!!bindings.WAYLINE_MAP_OWNER&&email===bindings.WAYLINE_MAP_OWNER.trim().toLowerCase();
  const env={...bindings,WAYLINE_HOSTED:'1',WAYLINE_INVITED_EMAILS:email,PUBLIC_ORIGIN:origin,GMAIL_ORDERS_ENABLED:'1',GMAIL_ORDERS_SINGLE_SAMPLE:'0'};

  if(!route.startsWith('/api/')&&!route.startsWith('/_AMapService/')){
    const path=['/','/workspace','/workspace/','/showcase','/showcase/'].includes(route)?'/index.html':route;
    if(!Object.hasOwn(assets,path))return fail(404,'页面不存在');
    let content=assets[path];
    if(path==='/index.html'){
      const map=await mapSettings(env,id,personal);
      const config=JSON.stringify({waylineSite:true,waylineBrowserKey:map.js,waylineMapStyle:map.style,waylineRoutes:!!map.route,waylineMapOwner:personal,waylineSetupOwner:personal&&!hasSharedClient(env),waylinePersonalMap:map.connected}).replaceAll('<','\\u003c');
      content=content.replace('<head>',()=>'<head><script>Object.assign(window,'+config+')</script>');
    }
    return new Response(content,{headers:{...headers,'Content-Type':types[path.split('.').pop()]+'; charset=utf-8'}});
  }
  if(u.origin!==origin)return fail(403,'请从当前站点访问');
  if(request.method!=='GET'&&(request.headers.get('origin')!==origin||!request.headers.get('content-type')?.startsWith('application/json')))return fail(403,'请从本站操作');
  if(Number(request.headers.get('content-length'))>30000000)return fail(413,'请求过大');
  const {req,res}=bridge(request,u);
  if(route.startsWith('/_AMapService/')){
    const map=await mapSettings(env,id,personal);
    if(await handleMap(req,res,route,{PUBLIC_ORIGIN:origin,VITE_AMAP_KEY:map.js,VITE_AMAP_SECURITY_CODE:map.security}))return res.result;
  }

  if(!perUser.take(id).allowed||!shared.take('site').allowed)return fail(429,'请稍后再试');
  if(route==='/api/r3/personal-map')return personal?await editMap(request,env,id,json,fail):fail(403,'只有本人可以更改地图');
  if(route==='/api/r3/import'){
    if(request.method!=='GET'&&request.method!=='POST')return fail(405,'操作不支持');
    const active=personal&&await readSync(request,env,email,id,json,fail);
    if(active)return active;
    const snapshot=JSON.parse(env.WAYLINE_OWNER_IMPORT||'null');
    if(!snapshot||snapshot.owner!==email||!(snapshot.expires>Date.now())||!Array.isArray(snapshot.rows))return json({rows:[]});
    const vault=await openVault(env,'personal-import/'+snapshot.date);
    if(vault.data.hidden||vault.data.subject&&vault.data.subject!==id)return json({rows:[]});
    if(request.method==='POST'){
      if((await request.json())?.dismiss!==true)return fail(400,'请确认操作');
      vault.data.hidden=true;
      await vault.save();
      return json({rows:[]});
    }
    if(!vault.data.subject){
      vault.data.subject=id;
      try{await vault.save()}catch(e){
        if(e?.status!==409)throw e;
        const stored=await openVault(env,'personal-import/'+snapshot.date);
        if(stored.data.hidden||stored.data.subject!==id)return json({rows:[]});
      }
    }
    return json({date:snapshot.date,expires:snapshot.expires,rows:snapshot.rows.map(({start,end,title,location,city,name,lng,lat})=>({start,end,title,location,city,name,lng,lat}))});
  }
  if(route==='/api/r3/google-setup')
    return personal?manageClient(request,env,id,json,fail):fail(403,'此入口仅限站主');
  if(personal&&!hasSharedClient(env)&&(route.startsWith('/api/calendar/google/')||
     route.startsWith('/api/auth/gmail/')||route==='/api/auth/google/callback'||route==='/api/r3/providers')){
    const client=await personalClient(env,id);
    if(client){
      env.GOOGLE_CLIENT_ID=client.client_id;
      env.GOOGLE_CLIENT_SECRET=client.client_secret;
    }
  }
  const siteAccount={id,email,name:email.split('@')[0]};
  const accountFor=async()=>siteAccount;
  const calendar=createGoogleCalendarService({env,accountFor,openVault:()=>openVault(env,id+'/calendar')});
  const account=createAccountService({env,siteAccount,openVault:()=>openVault(env,id+'/account'),onOwnerDeleted:async owner=>{await calendar.forgetOwner(owner);await forgetMap(env,id);await forgetClient(env,id)}});
  if(await account.handle(req,res))return res.result;
  if(await calendar.handle(req,res)){
    if(route==='/api/calendar/google/status'&&res.status===200&&ctx?.waitUntil)ctx.waitUntil(calendar.tick().catch(()=>{}));
    return res.result;
  }
  if(!['GET','POST'].includes(req.method))return fail(405,'操作不支持');
  const map=await mapSettings(env,id,personal);
  const mapKey=map.route;
  const services=createTravelServices({amapKey:mapKey,amapEtdKey:env.AMAP_ETD_WEB_SERVICE_KEY||env.AMAP_ETD_KEY,minRequestIntervalMs:500});
  const body=req.method==='GET'?{}:await request.json().catch(()=>null);
  if(!body||typeof body!=='object')return fail(400,'请检查输入');
  if(route.startsWith('/api/ai/')){
    if(req.method!=='POST'&&route!=='/api/ai/status')return fail(405,'请从应用操作');
    const r=await ai({env,accountFor,services,route,body,request:req,response:res,id});
    return r?json(r.payload,r.status):fail(404,'未知功能');
  }
  if(route==='/api/r3/providers' && request.method==='GET'){
    return json({map:!!map.js,style:!!map.style,routes:!!mapKey,
      google:!!(env.GOOGLE_CLIENT_ID&&env.GOOGLE_CLIENT_SECRET),model:!!env.DEEPSEEK_API_KEY,
      callbacks:callbackURLs(origin)});
  }
  if(!mapKey)return fail(503,'高德 Web 服务尚未配置');
  if(route==='/api/route')return json(await services.route(body));
  if(route==='/api/location')return json(await services.locate(body));
  if(route==='/api/calendar/places'){
    const places=createCalendarPlaceResolver({searchPlaces:q=>services.searchPlaces({...q,includeDistrict:true})});
    return json({results:await places.resolve(body.items,id)});
  }
  if(['/api/resolve','/api/suggest','/api/geocode','/api/search'].includes(route)){
    const keyword=String(body.keyword||'').trim().slice(0,100);
    if(!keyword)return fail(400,'请输入地点名称');
    const results=await services.searchPlaces({keyword,city:String(body.city||'').slice(0,50),count:8,includeDistrict:true});
    return json(route==='/api/geocode'?results[0]??null:results);
  }
  return fail(404,'功能暂不可用');
}
export default {async fetch(request,env,ctx){
  try{return await serve(request,env,ctx)}catch(e){
    console.error('Wayline request failed',e?.name,Number(e?.status)||503);
    return e?.status===409?fail(409,'数据已更新，请刷新后重试'):fail(503,'请求未完成，请核对服务连接');
  }
}};

// Owner's private Web client, isolated from shared deployment credentials.
import {openVault} from "./storage.js";
import setup from "./google-setup.html";

const profile=(env,id)=>openVault(env,id+"/personal-google");
export const hasSharedClient=env=>!!(env.GOOGLE_CLIENT_ID||env.GOOGLE_CLIENT_SECRET);
export const callbackURLs=origin=>[origin+"/api/calendar/google/callback",origin+"/api/auth/google/callback"];
export async function personalClient(env,id){
  return (await profile(env,id)).data.client;
}
export async function forgetClient(env,id){
  const record=await profile(env,id);
  if(record.data.client){delete record.data.client;await record.save()}
}
export async function manageClient(request,env,id,json,fail){
  const record=await profile(env,id);
  const shared=hasSharedClient(env);
  if(request.method==="GET"){
    const nonce=crypto.randomUUID();
    const body=setup.replaceAll("{{nonce}}",nonce)
      .replace("{{profile}}",id)
      .replace("{{saved}}",record.data.client?"yes":"no")
      .replace("{{shared}}",shared?"yes":"no");
    return new Response(body,{headers:{
      "Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store",
      "Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff",
      "Content-Security-Policy":"default-src 'none'; style-src 'nonce-"+nonce+"'; script-src 'nonce-"+nonce+"'; connect-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'",
    }});
  }
  if(request.method!=="POST")return fail(405,"操作不支持");
  if(request.headers.get("x-wayline-profile")!==id)return fail(403,"登录已变更，请重新打开此页");
  if(Number(request.headers.get("content-length"))>1024)return fail(413,"请选择正确的配置文件");
  const reader=request.body?.getReader();
  if(!reader)return fail(400,"缺少配置");
  const decoder=new TextDecoder();
  let raw="",size=0;
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>1024){await reader.cancel();return fail(413,"配置过长")}
    raw+=decoder.decode(value,{stream:true});
  }
  let data;
  try{data=JSON.parse(raw+decoder.decode())}catch{return fail(400,"无法读取配置")}
  if(!data||typeof data!=="object"||Array.isArray(data))return fail(400,"配置格式错误");
  const remove=data.remove===true&&Object.keys(data).length===1;
  if(!remove){
    if(shared)return fail(409,"站点已有共享配置，个人文件无法覆盖");
    if(record.data.client)return fail(409,"已有个人配置，请先断开两项授权并移除旧配置");
    if(Object.keys(data).length!==2||
      typeof data.client_id!=="string"||!/^\d{3,30}-[a-z0-9-]{8,100}\.apps\.googleusercontent\.com$/.test(data.client_id)||
      typeof data.client_secret!=="string"||!/^[A-Za-z0-9_-]{16,160}$/.test(data.client_secret))
      return fail(400,"需要完整的 Google 网页应用凭据");
  }
  if(!shared){
    const [calendar,account]=await Promise.all([openVault(env,id+"/calendar"),openVault(env,id+"/account")]);
    if(Object.keys(calendar.data.connections??{}).length||account.data.gmailOrders?.[id])
      return fail(409,"请先在信息来源中断开日历和 Gmail，再更换配置");
  }
  if(remove)delete record.data.client;
  else record.data.client={client_id:data.client_id,client_secret:data.client_secret};
  await record.save();
  return json({saved:!remove});
}

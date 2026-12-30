import {openVault} from "./storage.js";

// One user's map connection. Never alter deployment settings or guest accounts.
const hex=value=>typeof value==="string"&&/^[0-9a-f]{32}$/i.test(value);
const load=(env,id)=>openVault(env,id+"/personal-map");
export async function forgetMap(env,id){
  const state=await load(env,id);
  if(state.data.connection){delete state.data.connection;await state.save()}
}
export async function mapSettings(env,id,personal){
  const p=personal?(await load(env,id)).data.connection:null;
  const js=p?.browser||env.VITE_AMAP_KEY||env.AMAP_JS_KEY;
  const security=p?.security||env.VITE_AMAP_SECURITY_CODE||env.AMAP_JS_SECURITY_CODE;
  const route=p?.route||env.AMAP_WEB_SERVICE_KEY||env.AMAP_KEY;
  const reserved=[js,security,route,env.VITE_AMAP_SECURITY_CODE,env.AMAP_JS_SECURITY_CODE,env.AMAP_KEY,env.AMAP_WEB_SERVICE_KEY];
  const style=[p?.style,env.VITE_AMAP_DAY_STYLE,env.WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE]
    .map(s=>typeof s==="string"?s.trim().replace(/^amap:\/\/styles\//i,""):"")
    .find(s=>hex(s)&&!reserved.includes(s))||"";
  return {js:security&&/^[\w-]{10,100}$/.test(js||"")?js:"",security,route,style,connected:!!p};
}
export async function editMap(request,env,id,json,fail){
  if(request.method!=="POST")return fail(405,"请在个人空间设置");
  if(Number(request.headers.get("content-length"))>1024)return fail(413,"只能保存地图字段");
  const reader=request.body?.getReader();
  if(!reader)return fail(400,"缺少地图信息");
  const decoder=new TextDecoder();
  let raw="",size=0;
  while(true){
    const {value,done}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>1024){await reader.cancel();return fail(413,"只能保存地图字段")}
    raw+=decoder.decode(value,{stream:true});
  }
  let data;
  try{data=JSON.parse(raw+decoder.decode())}catch{return fail(400,"格式不正确")}
  if(!data||typeof data!=="object"||Array.isArray(data))return fail(400,"格式不正确");
  if(data.disconnect===true&&Object.keys(data).length===1){
    await forgetMap(env,id);
    return json({saved:false});
  }
  const {browser,security,route,style}=data;
  const tokens=Object.values(data);
  if(Object.keys(data).some(k=>!["browser","security","route","style"].includes(k))||
    !hex(browser)||!hex(security)||!tokens.every(hex)||new Set(tokens).size!==tokens.length)
    return fail(400,"请检查地图凭据和样式编号，不能混用。");
  const state=await load(env,id);
  state.data.connection={browser,security,route,style};
  await state.save();
  return json({saved:true,style:!!style,route:!!route});
}

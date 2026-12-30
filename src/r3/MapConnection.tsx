import {useRef,useState} from "react";
import {isMapId,parseMapFile,styleId,type PersonalMap} from "./mapConfigFields";

const profile=()=>window as Window & {waylineMapOwner?:boolean;waylinePersonalMap?:boolean;waylineBrowserKey?:string};

export function MapConnection(){
 const [pending,set]=useState<PersonalMap>();
 const [custom,style]=useState("");
 const [message,tell]=useState("");
 const [busy,wait]=useState(false);
 const read=useRef(0);
 if(!profile().waylineMapOwner)return null;
 const connected=!!profile().waylinePersonalMap;
 const reset=()=>{read.current++;set(undefined);style("");tell("")};
 const save=async(disconnect=false)=>{
   if(busy)return;
   if(disconnect&&!confirm("移除在 Wayline 保存的个人地图配置？高德控制台不受影响。"))return;
   if(!disconnect&&!pending)return;
   const chosen=styleId(custom);
   if(!disconnect&&chosen&&(!isMapId(chosen)||[pending?.browser,pending?.security,pending?.route].includes(chosen))){
     tell("请使用独立的 GeoHUB 样式 ID。");return;
   }
   wait(true);tell("");
   try{
     const r=await fetch("/api/r3/personal-map",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(disconnect?{disconnect:true}:{...pending,style:chosen||undefined})});
     if(!r.ok||(await r.json()).saved!==!disconnect)throw Error();
     reset();location.reload();
   }catch{tell("配置未能保存，请检查账号和网络。");wait(false)}
 };
 return <details className="journey-check" open={!connected&&!profile().waylineBrowserKey&&!import.meta.env.VITE_AMAP_KEY} onToggle={e=>{if(!e.currentTarget.open)reset()}}>
   <summary>{connected?"管理个人地图":"恢复个人地图"}</summary>
   <p>在 Mac 文件选择框按 ⇧⌘G，前往 ~/Desktop/wayline-rc3/，按 ⇧⌘. 可显示 .env.local。</p>
   <label className="map-choose">选择原有配置文件
    <input type="file" aria-label="选择高德配置文件" disabled={busy} onChange={async e=>{
      const file=e.target.files?.[0];e.target.value="";reset();if(!file)return;
      const request=read.current;
      if(file.size>65536){tell("请选择 64 KB 以内的配置文件。");return}
      try{
        const found=parseMapFile(await file.text());if(read.current!==request)return;
        set(found);style(found.style||"");
      }catch(err){if(read.current===request)tell(err instanceof Error?err.message:"无法读取文件。")}
    }}/>
   </label>
   <p>仅在确认后发送高德地图字段，按账号加密保存。不会上传整个文件、Google 或 DeepSeek 配置。浏览器会获得 JS Key 和样式 ID。</p>
   {pending&&<>
    <p>已识别网页地图凭据{pending.route?"、路线凭据":"，未找到路线凭据"}。仅检查了格式。</p>
    <label className="map-style">GeoHUB 样式 ID
     <input aria-label="GeoHUB 样式 ID" autoComplete="off" spellCheck={false} value={custom} placeholder="可选，32 位样式编号" onChange={e=>style(e.target.value)}/>
    </label>
    <p>{custom?"请确认是「上海晴昼」的样式编号。":"缺少样式编号时仅能加载标准底图。"}高德需要允许域名 {location.hostname}。</p>
    <button className="primary" disabled={busy} onClick={()=>save()}>{busy?"正在保存…":connected?"替换个人地图配置":"保存并加载地图"}</button>
    <button className="r-link" disabled={busy} onClick={reset}>取消</button>
   </>}
   {message&&<p role="alert">{message}</p>}
   {connected&&!pending&&<button className="r-link" disabled={busy} onClick={()=>save(true)}>断开个人地图</button>}
 </details>
}

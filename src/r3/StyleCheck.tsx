import {useState} from "react";
import {dayStyle} from "./liveMapView";

export function StyleCheck(){
  const [report,setReport]=useState("");
  const [busy,setBusy]=useState(false);
  const id=dayStyle(import.meta.env.VITE_AMAP_DAY_STYLE);
  if(id==="normal")return null;
  const check=async()=>{
    setBusy(true);
    try{
      const params=new URLSearchParams({styleid:id,output:"json"});
      const response=await fetch("/_AMapService/v4/map/styles?"+params,{cache:"no-store",signal:AbortSignal.timeout(12000)});
      if(!response.ok)throw Error();
      const result=await response.json();
      const code=String(result?.errcode??result?.infocode??"");
      const data=result?.data??result?.styles??result?.layers;
      const failed=String(result?.status)==="0"||result?.status===false||code&&!["0","10000"].includes(code);
      const size=data?new TextEncoder().encode(JSON.stringify(data)).length:0;
      const why=failed&&/^\d{1,9}$/.test(code)?" · 高德错误码 "+code:"";
      setReport(!failed&&size>256?"高德已返回日间样式数据（"+size.toLocaleString("zh-CN")+" 字节）。实际显示取决于矢量渲染。":"未确认有效的日间样式数据"+why+"。");
    }catch{setReport("样式接口未返回可识别的结果，请稍后再试。")}
    finally{setBusy(false)}
  };
  return <div><button className="r-link" disabled={busy} onClick={()=>void check()}>{busy?"正在核对样式…":"检查 GeoHUB 日间样式"}</button>
    {report&&<p role="status">{report}</p>}</div>;
}

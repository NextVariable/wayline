export function mapMode(style:string | undefined, webgl:boolean | undefined) {
  const id=style?.trim().replace(/^amap:\/\/styles\//i,"");
  if(webgl===false)return {id:"normal",label:"标准图 · 无 WebGL"};
  return id && /^[a-f0-9]{32}$/i.test(id)
    ? {id,label:"已选专属样式"}
    : {id:"normal",label:"标准图"};
}
export function readyMap(state:string){
  if(parent===window)return;
  const target=location.hostname==="wayline-preview.pages.dev" && location.pathname==="/exhibit/"
    ? "https://francis-site.pages.dev" : location.origin;
  parent.postMessage({type:"wayline-exhibit-ready",version:"R3",map:state},target);
}

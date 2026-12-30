export type PersonalMap = {browser:string;security:string;route?:string;style?:string};
const fields=[
  ["VITE_AMAP_KEY","AMAP_JS_KEY"],
  ["VITE_AMAP_SECURITY_CODE","AMAP_JS_SECURITY_CODE"],
  ["AMAP_WEB_SERVICE_KEY","AMAP_KEY"],
  ["VITE_AMAP_DAY_STYLE","WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE"],
];
export const styleId=(s:string)=>s.trim().replace(/^amap:\/\/styles\//i,"");
export const isMapId=(value:string)=>/^[a-f0-9]{32}$/i.test(value);
export function parseMapFile(text:string):PersonalMap{
  const entries=new Map<string,string>();
  for(const line of text.split(/\r?\n/)){
    const match=line.match(/^\s*(?:export\s+)?([A-Z_]+)\s*=\s*(["']?)([^\s"'#]+)\2\s*(?:#.*)?$/);
    if(!match||!fields.some(group=>group.includes(match[1])))continue;
    const [,key,,value]=match;
    if(entries.has(key)&&entries.get(key)!==value)throw Error("文件中有重复的地图配置，请先核对。");
    entries.set(key,value);
  }
  const [browser,security,route,custom]=fields.map(names=>{
    const values=[...new Set(names.map(name=>entries.get(name)).filter(Boolean))];
    if(values.length>1)throw Error("检测到多套地图配置，请使用同一套密钥和样式。");
    return values[0];
  });
  if(!browser||!security)throw Error("文件中没有完整的高德 JS Key 和安全码。");
  const style=custom?styleId(custom):undefined;
  const tokens=[browser,security,...(route?[route]:[]),...(style?[style]:[])];
  if(!tokens.every(isMapId)||new Set(tokens).size!==tokens.length)throw Error("高德配置格式不正确，或不同字段使用了相同值。");
  return {browser,security,route,style};
}

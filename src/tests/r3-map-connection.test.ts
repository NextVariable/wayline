import { expect, test } from "vitest";
import { parseMapFile } from "../r3/mapConfigFields";
import mapSource from "../r3/LiveMap.tsx?raw";

const [browser,security,route,style]=["a","b","c","d"].map(s=>s.repeat(32));
const keys=["VITE_AMAP_KEY="+browser,"VITE_AMAP_SECURITY_CODE="+security].join("\n");

test("R3 uses the SDK without sending itinerary coordinates to a nested website",()=>{
  expect(mapSource).toContain("new sdk.Map(");
  expect(mapSource).not.toMatch(/<iframe|uri\.amap\.com|window\.open/);
});
test("only explicitly supported map fields leave a local config",()=>{
  const old=[keys,"export AMAP_WEB_SERVICE_KEY='"+route+"' # local",
    'WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE="amap://styles/'+style+'"',
    'GOOGLE_CLIENT_SECRET=unused','DEEPSEEK_API_KEY=unused'].join("\r\n");
  expect(parseMapFile(old)).toEqual({browser,security,route,style});
  expect(parseMapFile(keys)).toEqual({browser,security,route:undefined,style:undefined});
});
test("map aliases must agree and private fields cannot double as the style",()=>{
  const aliases=["AMAP_JS_KEY="+browser,"AMAP_JS_SECURITY_CODE="+security,"AMAP_KEY="+route,"VITE_AMAP_DAY_STYLE="+style].join("\n");
  expect(parseMapFile(aliases)).toEqual({browser,security,route,style});
  for(const bad of ["VITE_AMAP_KEY="+security,"AMAP_JS_KEY="+route,"VITE_AMAP_DAY_STYLE="+security,"AMAP_KEY=invalid"]){
    expect(()=>parseMapFile(keys+"\n"+bad)).toThrow();
  }
  expect(()=>parseMapFile("VITE_AMAP_KEY="+browser)).toThrow();
});

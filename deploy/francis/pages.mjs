// Standalone public product. Only the synthetic R3 entry and its own edge code.
import {mkdirSync,readFileSync,writeFileSync,copyFileSync,readdirSync,rmSync} from "node:fs";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const input="dist/public-exhibit/",out="dist/wayline-pages/";
const read=p=>readFileSync(input+p,"utf8");
const write=(p,v)=>writeFileSync(out+p,v);
// The public GeoHUB theme identifier is shared by the standalone and embedded routes.
const defaults=JSON.parse(readFileSync(new URL("./public-map.json",import.meta.url),"utf8"));
assert.match(defaults.dayStyle,/^[a-f0-9]{32}$/i);
const revision=process.argv[2],style=process.env.WAYLINE_PUBLIC_STYLE_ID||defaults.dayStyle;
assert.match(revision||"",/^[0-9a-f]{40}$/);
assert.match(style,/^(normal|[a-f0-9]{32})$/i);
rmSync(out,{recursive:true,force:true});
for(const dir of ["assets","exhibit"])mkdirSync(out+dir,{recursive:true});
const html=read("r3/index.html").replace(/ onerror="[^"]*"/g,"").replace(' onclick="location.reload()"',"").replace("function recover()", "boot.querySelector('button').onclick=()=>location.reload();function recover()").replaceAll("./assets/","/assets/");
const assets=[...new Set([...html.matchAll(/assets\/r3-[\w-]+\.(?:js|css)/g)].map(x=>x[0]))];
assert.equal(assets.length,2);
for(const file of assets){
 const data=read("r3/"+file);
 assert.doesNotMatch(data,/\/api\/r3\/import|\/api\/v7\/|AMAP_JS_SECURITY_CODE|DEEPSEEK_API_KEY|AMAP_WEB_SERVICE_KEY|GOCSPX-|BEGIN PRIVATE KEY/);
 write(file,data);
}
write("index.html",html);
write("exhibit/index.html",html);
write("404.html",'<meta charset="utf-8"><a href="/">返回 Wayline</a>');
write("wayline-revision.json",JSON.stringify({revision,assets}));
copyFileSync("public/favicon.svg",out+"favicon.svg");
write("_routes.json",read("_routes.json"));
const worker=read("_worker.js").replaceAll("'francis-site.pages.dev'","'wayline-preview.pages.dev'").replace('||"normal";','||'+JSON.stringify(style)+';');
assert.ok(!worker.includes("francis-site.pages.dev")&&worker.includes("||"+JSON.stringify(style)+";"));
write("_worker.js",worker);
for (const asset of ['entrance.mp4','entrance-poster.jpg']) {
  copyFileSync(new URL('./showcase/'+asset,import.meta.url),out+asset);
}
const hash=createHash("sha256").update(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1]).digest("base64");
const csp="default-src 'none'; script-src 'self' 'unsafe-eval' 'sha256-"+hash+"' https://webapi.amap.com https://a.amap.com https://jsapi-service.amap.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https://*.amap.com https://*.is.autonavi.com; font-src 'self' data: https://webapi.amap.com https://a.amap.com; connect-src 'self' https://webapi.amap.com https://vdata.amap.com https://jsapi.amap.com https://custyle.amap.com "+[1,2,3,4,5].map(n=>"https://jsapi-data"+n+".amap.com").join(" ")+" https://*.is.autonavi.com; worker-src blob:; base-uri 'none'; form-action 'none'; object-src 'none'";
write("_headers",`/*
  Content-Security-Policy: ${csp}; frame-ancestors 'none';
  Referrer-Policy: strict-origin-when-cross-origin
  Permissions-Policy: geolocation=(), camera=(), microphone=(), payment=()
  X-Content-Type-Options: nosniff
  X-Robots-Tag: noindex
  Cache-Control: no-cache

https://wayline-preview.pages.dev/exhibit/
  ! Content-Security-Policy
  Content-Security-Policy: ${csp}; frame-ancestors https://francis-site.pages.dev;
`);
console.log(readdirSync(out));

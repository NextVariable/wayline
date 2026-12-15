import fs from 'node:fs';
import http from 'node:http';
import {randomUUID} from 'node:crypto';
import {exampleDirections} from '../server/example-directions.mjs';

const port=19031, host='127.0.0.1:'+port, origin='http://'+host;
const {VITE_AMAP_KEY:key,VITE_AMAP_SECURITY_CODE:secret,AMAP_WEB_SERVICE_KEY}=process.env;
if(!key||!secret||!AMAP_WEB_SERVICE_KEY) throw Error('请先配置高德网页地图及路线服务');
const directions=exampleDirections(AMAP_WEB_SERVICE_KEY);
const cookie='waylineCandidate='+randomUUID();
let budget=500;
http.createServer(async(req,res)=>{
  const deny=(status=403)=>{res.writeHead(status);res.end()};
  if(req.method!=='GET'||req.headers.host!==host)return deny();
  const url=new URL(req.url,origin),p=url.pathname;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','strict-origin-when-cross-origin');
  res.setHeader('X-Frame-Options','DENY');
  if(p.startsWith('/_AMapService/')||p.startsWith('/example/')){
    if(req.headers['sec-fetch-site']!=='same-origin'||!req.headers.cookie?.split('; ').includes(cookie)||--budget<0)return deny();
    try{
      if(p.startsWith('/example/')){
        const [, ,id,mode]=p.split('/');
        const value=await directions(id,mode);
        res.setHeader('Content-Type','application/json');res.end(JSON.stringify(value));return;
      }
      const sub=p.slice('/_AMapService'.length);
      if(sub==='/config'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({key}));return}
      if(!['/v4/map/styles','/v3/log/init','/v3/log/init/'].includes(sub))return deny();
      url.searchParams.set('key',key);url.searchParams.set('jscode',secret);
      const r=await fetch('https://'+(sub.includes('styles')?'webapi':'restapi')+'.amap.com'+sub+url.search,{signal:AbortSignal.timeout(9500),redirect:'error'});
      const buf=Buffer.from(await r.arrayBuffer());
      if(!r.ok||buf.includes(secret))return deny(502);
      res.setHeader('Content-Type',r.headers.get('content-type')||'application/json');res.end(buf);return;
    }catch{return deny(503)}
  }
  if(p==='/'){
    res.setHeader('Set-Cookie',cookie+'; HttpOnly; SameSite=Strict; Path=/');
    res.setHeader('Content-Type','text/html;charset=utf-8');
    const hint=url.searchParams.get("route")==="plus" ? '<link rel="preconnect" href="https://webapi.amap.com">' : '';
    return res.end(fs.readFileSync('dist/index.html','utf8').replace('<head>','<head>'+hint+'<meta name="wayline-example" content="local">'));
  }
  if(!/^\/(assets\/)?[\w-]+\.(css|js|jpg|svg|png|webp|woff2)$/.test(p)||!fs.existsSync('dist'+p))return deny(404);
  // The candidate build excludes publicDir. Match only Vite fingerprinted chunks.
  if(/^\/assets\/[a-zA-Z0-9_-]+-[a-zA-Z0-9_-]{8}\.(js|css|woff2)$/.test(p))
    res.setHeader('Cache-Control','private, max-age=86400, immutable');
  res.setHeader('Content-Type',({css:'text/css',js:'text/javascript',jpg:'image/jpeg',png:'image/png',svg:'image/svg+xml',webp:'image/webp',woff2:'font/woff2'})[p.split('.').at(-1)]);
  fs.createReadStream('dist'+p).pipe(res);
}).listen(port,'127.0.0.1',()=>console.log(origin));

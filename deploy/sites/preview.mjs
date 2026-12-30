// Local, ephemeral UI checks only. No external configuration or personal data.
import http from 'node:http';
import {randomBytes} from 'node:crypto';
import worker from './dist/server/index.js';
const option = flag => process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag)+1] : undefined;
const storage=new Map();
const env={WAYLINE_VAULT_KEY:randomBytes(32).toString("hex"),BUCKET:{
 async get(k){return storage.get(k)},
 async put(k,v,{onlyIf}){const p=storage.get(k);if(p?onlyIf.etagMatches!==p.etag:onlyIf.etagDoesNotMatch!=='*')return null;
 const o={etag:Math.random().toString(),arrayBuffer:async()=>v.buffer};storage.set(k,o);return o}
}};
const base="https://wayline.example.com";
http.createServer(async(req,res)=>{
 const headers={...req.headers,'oai-authenticated-user-id':'local-ui-check','oai-authenticated-user-email':'local-ui-check@example.org',origin:base};
 const opts={headers,method:req.method};if(req.method==='POST'||req.method==='PUT'){opts.body=req;opts.duplex='half'}
 const r=await worker.fetch(new Request(base+req.url,opts),env,{waitUntil(){}});
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
}).listen(Number(option("--port") || process.env.PORT)||5173,option("--host") || "127.0.0.1");

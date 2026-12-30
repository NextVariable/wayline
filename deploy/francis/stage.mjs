// Build an isolated public export. Never write into another checkout.
import {readFileSync as read,writeFileSync as write,copyFileSync as copy,mkdirSync} from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
execFileSync(process.execPath,['node_modules/vite/bin/vite.js','build','--mode','r3','--base','./'],{stdio:'inherit'});
const assets=[...read('dist/r3.html','utf8').matchAll(/\.\/assets\/(r3-[\w-]+\.(?:css|js))/g)].map(m=>m[1]);
assert.equal(assets.length,2);
const out='dist/public-exhibit/';
mkdirSync(out+'r3/assets',{recursive:true});
for(const ext of ['js','css']){
  const file=assets.find(f=>f.endsWith('.'+ext));
  const bytes=read('dist/assets/'+file);
  if(ext==='js'){
    for(const marker of ['wayline-exhibit-ready','/_AMapService/route/','/api/wayline/ask'])assert.ok(bytes.includes(marker));
    assert.doesNotMatch(bytes.toString(),/DEEPSEEK_API_KEY|AMAP_JS_SECURITY_CODE|AMAP_WEB_SERVICE_KEY|\/api\/r3\/import/);
  }
  write(out+'r3/assets/'+file,bytes);
}
const html=read('deploy/francis/index.html','utf8').replace(/assets\/r3-[\w-]+\.(js|css)/g,(_,ext)=>'assets/'+assets.find(x=>x.endsWith('.'+ext)));
write(out+'r3/index.html',html);
copy('deploy/francis/worker.mjs',out+'_worker.js');
copy('deploy/francis/routes.json',out+'_routes.json');

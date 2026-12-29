import {readFileSync as read,writeFileSync as write,copyFileSync as copy,existsSync,renameSync,mkdirSync} from 'node:fs';
import {resolve,basename} from 'node:path';
import assert from 'node:assert/strict';
const site=resolve(process.argv[2]), project=site+'/public/projects/wayline/',base=project+'r3/';
const original=read(project+'index.html','utf8');
const booth=read(base+'index.html','utf8');
const release=read('dist/r3.html','utf8');
const check=site+'/scripts/check-products.mjs';
let test=read(check,'utf8');
const paths=['_routes.json','_worker.js'].map(f=>site+'/public/'+f);
for(const f of paths)assert.ok(!existsSync(f),'Existing edge configuration requires review');
const assets=[...release.matchAll(/\.\/assets\/(r3-[\w-]+\.(?:css|js))/g)].map(m=>m[1]);
assert.equal(assets.length,2);
assert.ok(original.includes('entrance.mp4')&&original.includes('./r3/assets/'));
assert.ok(test.includes('.is.autonavi.com/appmaptile'));
test=test.replace(/^assert\.ok\(read\('projects\/wayline\/case.js'.*$/m,'').replace(/^assert\.ok\(.*is\.autonavi\.com\/appmaptile.*$/m,`
const waylineMain=read('projects/wayline/index.html');
for(const asset of readdirSync('dist/'+workspace+'assets')){
 assert.ok(waylineMain.includes('./r3/assets/'+asset),'Wayline assets diverged');
 if(asset.endsWith('.js')){
  const js=read(workspace+'assets/'+asset);
  for(const required of ['wayline-exhibit-ready','webapi.amap.com','amap://styles/','/_AMapService/route/','/_AMapService/config'])assert.ok(js.includes(required),required);
  assert.doesNotMatch(js,/appmaptile|leaflet-container|AMAP_JS_SECURITY_CODE|AMAP_WEB_SERVICE_KEY/);
 }
}
assert.deepEqual(JSON.parse(read('_routes.json')).include,['/_AMapService/*']);
assert.ok(read('_worker.js').includes('VITE_AMAP_DAY_STYLE'));
`);
assert.ok(test.includes('Wayline assets diverged'));
const rewrite=html=>html.replace(/assets\/r3-[\w-]+\.(js|css)/g,(_,ext)=>'assets/'+assets.find(x=>x.endsWith('.'+ext)));
assert.ok(assets.every(f=>rewrite(booth).includes(f)&&rewrite(original).includes(f)));
const backup=resolve('prior-assets');
assert.ok(!existsSync(backup));
renameSync(base+'assets',backup);
mkdirSync(base+'assets');
for(const f of assets)copy('dist/assets/'+basename(f),base+'assets/'+f);
write(project+'index.html',rewrite(original));
write(base+'index.html',rewrite(booth));
write(check,test);
write(paths[0],JSON.stringify({version:1,include:['/_AMapService/*'],exclude:[]}));
copy('deploy/francis/worker.mjs',paths[1]);

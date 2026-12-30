// Check only public resources. Never print map configuration or send account data.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const origin = 'https://wayline-preview.pages.dev';
const site = 'https://francis-site.pages.dev';
const fetchPublic = (url,...args) => execFileSync('curl', [
  '-fsS','--max-time','20','--retry','1',...args,url
], {encoding:'utf8',maxBuffer:8*1024*1024});
const expected = process.argv[2];
if(expected) assert.match(expected,/^[a-f0-9]{40}$/);
const manifest = origin+'/wayline-revision.json'+(expected ? '?v='+expected : '');
let {revision,assets} = JSON.parse(fetchPublic(manifest));
for(let attempt=1; expected && revision!==expected && attempt<=15; attempt++){
  console.log('Waiting for Pages revision propagation',attempt);
  await new Promise(resolve=>setTimeout(resolve,6000));
  ({revision,assets}=JSON.parse(fetchPublic(manifest+'&attempt='+attempt)));
}
assert.match(revision,/^[a-f0-9]{40}$/);
if(process.argv[2]) assert.equal(revision,process.argv[2]);
const page = fetchPublic(origin+'/');
assert.ok(page === fetchPublic(origin+'/exhibit/'),'Entry HTML differs');
assert.equal(assets.length,2);
for(const file of assets) assert.ok(page.includes('/'+file),'Asset absent from entry');
for(const [path,allowed] of [['/',"'none'"],['/exhibit/',site]]){
  const headers=fetchPublic(origin+path,'-I');
  const parents=[...headers.matchAll(/^content-security-policy:.*?frame-ancestors\s+([^;\r\n]+)/gim)].map(m=>m[1].trim());
  assert.deepEqual(parents,[allowed]);
}
const config=JSON.parse(fetchPublic(origin+'/_AMapService/config','-e',origin+'/'));
const defaults=JSON.parse(readFileSync(new URL('./public-map.json',import.meta.url)));
assert.ok(config.key && config.style===(process.env.WAYLINE_PUBLIC_STYLE_ID||defaults.dayStyle),'Check JS API and GeoHUB settings');
console.log('Public entries, framing policy and map configuration OK',revision);
const home=fetchPublic(site+'/');
const scripts=[...home.matchAll(/<script\b[^>]*\bsrc=["'](\/assets\/index-[\w.-]+\.js)["']/gi)];
assert.ok(scripts.some(([,path])=>fetchPublic(site+path).includes(origin+'/exhibit/')),'Check live portfolio embed URL or portfolio bundle layout');
console.log('Portfolio bundle references the product exhibit. Browser rendering requires a separate check.');

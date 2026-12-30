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
// Pages can serve the new manifest and the previous HTML from different edges.
// Retry the complete public snapshot without changing the URLs users open.
function readRelease(){
  const {revision,assets}=JSON.parse(fetchPublic(origin+'/wayline-revision.json'));
  assert.match(revision,/^[a-f0-9]{40}$/);
  assert.equal(assets.length,2);
  const page=fetchPublic(origin+'/');
  const exhibit=fetchPublic(origin+'/exhibit/');
  return {revision,aligned:(!expected||revision===expected) &&
    page===exhibit && assets.every(file=>page.includes('/'+file))};
}
let release=readRelease();
for(let attempt=1; !release.aligned && attempt<=15; attempt++){
  console.log('Waiting for both Pages entries and manifest to agree',attempt,release.revision);
  await new Promise(resolve=>setTimeout(resolve,6000));
  release=readRelease();
}
const {revision}=release;
if(expected)assert.equal(revision,expected);
assert.ok(release.aligned,'Product and exhibit must both reference the deployed assets');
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

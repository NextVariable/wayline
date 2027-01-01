import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {test} from 'node:test';
import assert from 'node:assert/strict';
const src=readFileSync(new URL('./upstream/src/agent/Watch.tsx',import.meta.url),'utf8');
const {departureProbe,refreshMs}=await import('data:text/javascript,'+encodeURIComponent(stripTypeScriptTypes('export '+src.slice(src.indexOf('function departureProbe'),src.indexOf('function Live({')).replace('function refreshMs','export function refreshMs'))));
function walk(samples){
 const probe=departureProbe();
 return samples.map(([sec,from,to,acc=20])=>probe(1000000+sec*1000,from,to,acc));
}
const origin=[0,30,1500],path=[[40,320,1200],[55,370,1150],[70,400,1100]];
test('confirmed progress',()=>assert.deepEqual(walk([origin,...path]),[false,false,false,true]));
test('no origin',()=>assert.ok(!walk(path).some(Boolean)));
test('wrong direction',()=>assert.ok(!walk([origin,...path.map(([s,d])=>[s,d,1800])]).some(Boolean)));
test('poor GPS',()=>assert.ok(!walk([origin,[10,20,1500,90],...path]).some(Boolean)));
test('gap',()=>assert.ok(!walk([origin,...path.map(([s,d,t])=>[s+80,d,t])]).some(Boolean)));
test('refresh cadence',()=>assert.deepEqual([90,45,10].map(n=>refreshMs(n*60000,0,false)).concat(refreshMs(9000000,0,true)),[600000,180000,60000,60000]));

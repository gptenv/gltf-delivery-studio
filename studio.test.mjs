import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect,review,compare,recommendations,pack} from './core.mjs';
import worker from './worker.mjs';
const asset={name:'triangle',gltf:{asset:{version:'2.0'},accessors:[{count:6}],meshes:[{primitives:[{attributes:{POSITION:0}}]}]}};
test('geometry and budgets',()=>{const r=inspect(asset,{triangles:1});assert.equal(r.triangles,2);assert.equal(r.issues[0].type,'triangle_budget');assert.ok(recommendations({asset,budgets:{triangles:1}}).actions[0].suggestion)});
test('compare and duplicate names',()=>{const after=structuredClone(asset);after.gltf.accessors[0].count=9;assert.equal(compare({before:asset,after}).delta.triangles,1);assert.throws(()=>review({assets:[asset,asset]}))});
test('GLB header and bounds',()=>{const doc=Buffer.from(JSON.stringify(asset.gltf));const n=Math.ceil(doc.length/4)*4,b=Buffer.alloc(20+n,32);b.writeUInt32LE(0x46546c67,0);b.writeUInt32LE(2,4);b.writeUInt32LE(b.length,8);b.writeUInt32LE(n,12);b.writeUInt32LE(0x4e4f534a,16);doc.copy(b,20);assert.equal(inspect({name:'glb',glbBase64:b.toString('base64')}).triangles,2);b.writeUInt32LE(1,8);assert.throws(()=>inspect({name:'bad',glbBase64:b.toString('base64')}))});
test('preview and payment challenge',async()=>{const input={assets:[asset]},req=p=>new Request('https://example.org'+p,{method:'POST',body:JSON.stringify(input)});assert.ok((await pack(input)).zipBase64);assert.equal((await worker.fetch(req('/v1/preview'))).status,200);const r=await worker.fetch(req('/v1/pack'));assert.equal(r.status,402);assert.equal((await r.json()).accepts[0].amount,'30000000')});

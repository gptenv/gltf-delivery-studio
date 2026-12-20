import {zipSync,strToU8} from 'fflate';
import {bytesToBase64,decodeLoafVisualShards} from './binary-formats.mjs';
import {buildVerifiedMediaCapsule} from './media-capsule.mjs';
const utf8=new TextDecoder('utf-8',{fatal:true});
const count=x=>Array.isArray(x)?x.length:0;
function decode(s){
 if(typeof s!=='string'||s.length>2800000||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(s))throw Error('Provide valid base64 GLB up to 2 MiB');
 const b=Uint8Array.from(atob(s),c=>c.charCodeAt(0));if(b.length>2097152)throw Error('GLB exceeds 2 MiB');return b;
}
function parseAsset(asset){
 if(!asset||typeof asset.name!=='string'||asset.name.length>150)throw Error('Each asset needs a name');
 let doc,bytes=0,bin;
 if(asset.glbBase64){
  const b=decode(asset.glbBase64);bytes=b.length;
  if(bytes<20)throw Error('Truncated GLB');
  const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
  if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==bytes)throw Error('Invalid GLB header');
  let off=12,parts=0;
  while(off<bytes){
   if(off+8>bytes)throw Error('Truncated GLB chunk');
   const len=v.getUint32(off,true),type=v.getUint32(off+4,true);off+=8;
   if(len%4||off+len>bytes)throw Error('Invalid GLB chunk length');
   if(parts===0&&type!==0x4e4f534a)throw Error('First GLB chunk must be JSON');
   if(type===0x4e4f534a){if(doc)throw Error('Duplicate JSON chunk');doc=JSON.parse(utf8.decode(b.subarray(off,off+len)).trim())}
   if(type===0x004e4942){if(bin)throw Error('Duplicate BIN chunk');bin=b.subarray(off,off+len)}
   off+=len;parts++;
  }
 }else if(asset.gltf&&typeof asset.gltf==='object'){
  doc=asset.gltf;bytes=strToU8(JSON.stringify(doc)).length;if(bytes>2097152)throw Error('glTF JSON exceeds 2 MiB');
 }else throw Error('Provide glbBase64 or gltf JSON');
 if(doc?.asset?.version!=='2.0')throw Error('glTF asset.version must be 2.0');
 return {doc,bytes,bin};
}
function dimension(b){
 if(!b||b.length<24)return null;
 const v=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(v.getUint32(0)===0x89504e47&&v.getUint32(12)===0x49484452)return [v.getUint32(16),v.getUint32(20)];
 if(b[0]===255&&b[1]===216){
  let i=2;
  while(i+4<=b.length){if(b[i++]!==255)break;let marker=b[i++];while(marker===255&&i<b.length)marker=b[i++];
   if(marker===0xd8||marker===0xd9)continue;
   const size=(b[i]<<8)|b[i+1];if(size<2||i+size>b.length)break;
   if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)&&size>=7)return [(b[i+5]<<8)|b[i+6],(b[i+3]<<8)|b[i+4]];
   i+=size;
  }
 }
 return null;
}
export function inspect(asset,budgets={}){
 const {doc:d,bytes,bin}=parseAsset(asset),issues=[],images=[],extensions=d.extensionsUsed||[];
 const limits={bytes:budgets.bytes??2097152,triangles:budgets.triangles??100000,textureEdge:budgets.textureEdge??2048,materials:budgets.materials??32};
 for(const [k,v] of Object.entries(limits))if(!Number.isFinite(v)||v<0)throw Error('Invalid budget '+k);
 const issue=(type,detail)=>issues.push({type,detail});
 let triangles=0,primitives=0;
 const accessors=d.accessors||[],views=d.bufferViews||[];
 for(const mesh of d.meshes||[])for(const p of mesh.primitives||[]){
  primitives++;
  const index=p.indices??p.attributes?.POSITION,a=accessors[index];
  if(!a||!Number.isInteger(a.count)||a.count<0){issue('invalid_accessor',String(index));continue}
  const n=a.count,mode=p.mode??4;
  triangles+=mode===4?Math.floor(n/3):mode===5||mode===6?Math.max(0,n-2):0;
  if(p.material!=null&&!d.materials?.[p.material])issue('invalid_material',String(p.material));
 }
 for(const [i,v] of views.entries()){
  if(!Number.isInteger(v.byteLength)||v.byteLength<0||!Number.isInteger(v.byteOffset??0)||(v.byteOffset??0)<0)issue('invalid_buffer_view',String(i));
  if(bin&&v.buffer===0&&(v.byteOffset??0)+v.byteLength>bin.length)issue('buffer_view_out_of_bounds',String(i));
 }
 for(const [i,img] of (d.images||[]).entries()){
  let b=null;const view=views[img.bufferView];
  if(bin&&view&&view.buffer===0)b=bin.subarray(view.byteOffset??0,(view.byteOffset??0)+view.byteLength);
  if(typeof img.uri==='string'&&img.uri.startsWith('data:')&&img.uri.includes(';base64,')){
   try{b=Uint8Array.from(atob(img.uri.split(',')[1]),c=>c.charCodeAt(0))}catch{issue('invalid_image_data',String(i))}
  }else if(img.uri)issue('external_resource','image '+i);
  const size=dimension(b);images.push({index:i,mimeType:img.mimeType||null,dimensions:size,embedded:!!b});
  if(size&&Math.max(...size)>limits.textureEdge)issue('texture_budget','image '+i);
 }
 for(const [i,b] of (d.buffers||[]).entries())if(b.uri&&!b.uri.startsWith('data:'))issue('external_resource','buffer '+i);
 if(bytes>limits.bytes)issue('file_budget',String(bytes));
 if(triangles>limits.triangles)issue('triangle_budget',String(triangles));
 if(count(d.materials)>limits.materials)issue('material_budget',String(count(d.materials)));
 if(extensions.includes('KHR_draco_mesh_compression')||extensions.includes('EXT_meshopt_compression'))issue('compressed_geometry','Counts are accessor estimates');
 return {name:asset.name,bytes,triangles,primitives,meshes:count(d.meshes),nodes:count(d.nodes),materials:count(d.materials),textures:count(d.textures),animations:count(d.animations),images,extensions,issues,limits};
}
export function review(input,limit=6){
 if(!Array.isArray(input?.assets)||!input.assets.length||input.assets.length>limit)throw Error('Provide 1 to '+limit+' assets');
 const names=new Set(),reports=input.assets.map(a=>{if(names.has(a.name))throw Error('Duplicate asset name');names.add(a.name);return inspect(a,input.budgets)});
 return {schema:'gltf-delivery-v1',gate:reports.some(r=>r.issues.length)?'review':'pass',reports};
}
const csv=v=>'"'+String(v??'').replace(/^[\s]*[=+@-]/,m=>"'"+m).replace(/"/g,'""')+'"';
export async function pack(input,paid=false,limit=6){
 const report=review(input,paid?limit:1);
 const rows=[['name','bytes','triangles','meshes','materials','textures','animations','issues'],...report.reports.map(r=>[r.name,r.bytes,r.triangles,r.meshes,r.materials,r.textures,r.animations,r.issues.length])];
 const zip=zipSync({'report.json':strToU8(JSON.stringify(report,null,2)),'inventory.csv':strToU8(rows.map(r=>r.map(csv).join(',')).join('\r\n'))});
 return {report,zipBase64:bytesToBase64(zip)};
}
export async function exportEvidence(input){
 const report=review(input,1);
 return buildVerifiedMediaCapsule({title:'glTF delivery review',format:input.format||'pngspeak',files:[{path:'report.json',dataBase64:bytesToBase64(strToU8(JSON.stringify(report)))}]});
}
export async function verifyCarrier(input){return decodeLoafVisualShards((input.shards||[]).map(dataBase64=>({dataBase64})),input.format)}
export function compare(input){
 const before=inspect(input.before,input.budgets),after=inspect(input.after,input.budgets);
 const delta=Object.fromEntries(['bytes','triangles','meshes','materials','textures','animations'].map(k=>[k,after[k]-before[k]]));
 return {before,after,delta,newIssueTypes:[...new Set(after.issues.map(i=>i.type))].filter(t=>!before.issues.some(i=>i.type===t))};
}
export function recommendations(input){
 const r=inspect(input.asset,input.budgets);
 const advice={file_budget:'Review embedded resources and compress geometry or textures with a supported decoder.',triangle_budget:'Review mesh decimation and level of detail.',texture_budget:'Resize large textures and evaluate KTX2 support.',material_budget:'Review material sharing and draw calls.',external_resource:'Include referenced resources in the delivery package.',compressed_geometry:'Verify decoder support and measure runtime performance.'};
 return {report:r,actions:r.issues.map(i=>({...i,suggestion:advice[i.type]||'Validate the asset with the Khronos glTF Validator.'}))};
}

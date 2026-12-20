import {pack} from '../core.mjs';
const el=id=>document.getElementById(id);let result;
el('preview').onclick=async()=>{try{
 const file=el('file').files[0];if(!file||file.size>2097152)throw Error('Choose a GLB up to 2 MiB');
 const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 result=await pack({assets:[{name:file.name,glbBase64:btoa(binary)}]});el('output').textContent=JSON.stringify(result.report,null,2);el('download').disabled=false;
}catch(e){el('output').textContent=e.message;el('download').disabled=true}};
el('download').onclick=()=>{const bytes=Uint8Array.from(atob(result.zipBase64),c=>c.charCodeAt(0));const url=URL.createObjectURL(new Blob([bytes],{type:'application/zip'}));const a=document.createElement('a');a.href=url;a.download='gltf-review.zip';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};

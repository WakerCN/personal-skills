import fs from 'node:fs';
import { pathToFileURL } from 'node:url';
import { withPage } from './runtime.mjs';

export const textWidth=(s,fs)=>Math.max(...s.split('\n').map(line=>[...line].reduce((w,c)=>w+(/[\u2e80-\u9fff\uff00-\uffef]/.test(c)?fs:fs*0.56),0)));

export function staticErrors(scene) {
  const live=(scene.elements || []).filter(e=>!e.isDeleted);
  const ids=new Map(live.map(e=>[e.id,e]));
  const errors=[];
  if (!live.length) errors.push('Empty scene');
  if (ids.size!==live.length) errors.push('Duplicate element ids');
  const texts=live.filter(e=>e.type==='text' && e.text?.trim());
  for (const e of texts) {
    if (e.fontFamily!==2) errors.push(`${e.id}: body font must be 2 (sans serif)`);
    if (e.fontSize<14) errors.push(`${e.id}: text below 14px`);
    if (e.containerId) {
      const box=ids.get(e.containerId);
      if (!box?.boundElements?.some(b=>b.id===e.id && b.type==='text')) errors.push(`${e.id}: missing reciprocal container binding`);
      else if (textWidth(e.text,e.fontSize)>box.width-12 || e.height>box.height-8) errors.push(`${e.id}: container overflow`);
    }
  }
  for (const e of live) {
    if (!['x','y','width','height'].every(k=>Number.isFinite(e[k])) || e.width<0 || e.height<0) errors.push(`${e.id}: invalid geometry`);
    if (e.type==='image' && !scene.files?.[e.fileId]?.dataURL?.startsWith('data:image/png;base64,')) errors.push(`${e.id}: missing embedded PNG`);
    for (const b of e.boundElements || []) if (b.type==='text' && ids.get(b.id)?.containerId!==e.id) errors.push(`${e.id}: dangling text binding`);
  }
  for (let i=0;i<texts.length;i++) for (let j=i+1;j<texts.length;j++) {
    const a=texts[i],b=texts[j];
    const ox=Math.min(a.x+textWidth(a.text,a.fontSize),b.x+textWidth(b.text,b.fontSize))-Math.max(a.x,b.x);
    const oy=Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
    if (ox>2 && oy>4) errors.push(`Text overlap: ${a.id}, ${b.id}`);
  }
  return errors;
}

export async function checkScene(scene, regions=[]) {
  const errors=staticErrors(scene);
  if (errors.length) return {errors};
  return withPage(async page=> {
    const report=await page.evaluate(async (scene,regions)=> {
      const restored=await window.prepare(scene);
      const live=restored.elements.filter(e=>!e.isDeleted);
      const [minX,minY]=ExcalidrawLib.getCommonBounds(live);
      const canvas=await window.canvasFor(scene,2);
      const ctx=canvas.getContext('2d');
      const failures=[],ink=[];
      // regions are scene coordinates. Convert once, using restored renderer bounds.
      const probes=regions.length?regions:live.filter(e=>e.type==='text').map(e=>({name:e.id,x:e.x,y:e.y,w:e.width,h:e.height}));
      for (const r of probes) {
        const x=Math.round((r.x-minX+24)*2), y=Math.round((r.y-minY+24)*2);
        const w=Math.round(r.w*2),h=Math.round(r.h*2);
        if (w<=0 || h<=0 || x<0 || y<0 || x+w>canvas.width+1 || y+h>canvas.height+1) {failures.push(`Out of canvas: ${r.name}`);continue;}
        const data=ctx.getImageData(x,y,Math.min(w,canvas.width-x),Math.min(h,canvas.height-y)).data;
        let count=0;for (let i=0;i<data.length;i+=4) if (data[i]<200 || data[i+1]<200 || data[i+2]<200) count++;
        const ratio=count/(data.length/4); ink.push({name:r.name,ink:ratio});
        if (ratio<0.002) failures.push(`Suspect blank: ${r.name}`);
      }
      for (const [id,file] of Object.entries(scene.files || {})) {
        const image=new Image(); image.src=file.dataURL;
        try {await image.decode();} catch {failures.push(`Cannot decode: ${id}`);continue;}
        const cv=document.createElement('canvas');cv.width=image.width;cv.height=image.height;
        const c=cv.getContext('2d');c.drawImage(image,0,0);const d=c.getImageData(0,0,cv.width,cv.height).data;
        const pad=Math.max(4,Math.round(cv.width*0.025)),radius=Math.round(cv.width*0.22)-pad;
        let total=0,opaque=0,left=cv.width,top=cv.height,right=-1,bottom=-1;
        for (let y=pad;y<cv.height-pad;y++) for (let x=pad;x<cv.width-pad;x++) {
          const cx=Math.min(Math.max(x,pad+radius),cv.width-1-pad-radius),cy=Math.min(Math.max(y,pad+radius),cv.height-1-pad-radius);
          if ((x-cx)**2+(y-cy)**2>radius**2) continue;
          total++; if (d[(y*cv.width+x)*4+3]>=128) {opaque++;left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
        }
        const margin=Math.min(left-pad,top-pad,cv.width-1-pad-right,cv.height-1-pad-bottom)/cv.width;
        if (!opaque) failures.push(`Empty icon: ${id}`);
        else if (opaque/total<0.85 && margin<0.08) failures.push(`Icon padding below 8%: ${id}`);
      }
      return {errors:failures,ink,canvas:[canvas.width,canvas.height]};
    },scene,regions);
    return report;
  });
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [input,regionsFile]=process.argv.slice(2);
  if (!input) throw new Error('Usage: node scripts/check.mjs scene.excalidraw [regions.json in scene coordinates]');
  const report=await checkScene(JSON.parse(fs.readFileSync(input,'utf8')),regionsFile?JSON.parse(fs.readFileSync(regionsFile,'utf8')):[]);
  console.log(JSON.stringify(report,null,2));
  if (report.errors.length) process.exitCode=1;
}

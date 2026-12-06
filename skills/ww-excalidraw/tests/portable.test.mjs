import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {execFileSync} from 'node:child_process';
import sharp from 'sharp';
import {roundedIcon,library,sourceFile,syncLibrary} from '../scripts/assets.mjs';
import {staticErrors,checkScene} from '../scripts/check.mjs';
import {T,S,save,reset} from '../scripts/scene.mjs';

function temp(t) {const d=fs.mkdtempSync(path.join(os.tmpdir(),'ww-draw-'));t.after(()=>fs.rmSync(d,{recursive:true,force:true}));return d;}
async function asset(dir,color='#1971c2') {
  fs.mkdirSync(path.join(dir,'originals'),{recursive:true});
  await sharp(Buffer.from(`<svg width="120" height="90"><rect x="5" y="5" width="110" height="80" fill="${color}"/></svg>`)).png().toFile(path.join(dir,'originals','shape.png'));
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify({schemaVersion:1,icons:{mark:{file:'originals/shape.png',aliases:['symbol'],kind:'glyph'}}}));
}
test('cache refreshes for source bytes and shared recipe, aliases resolve consistently',async t=> {
  const dir=temp(t),cache=path.join(dir,'cache');await asset(dir);
  const a=await roundedIcon('mark',dir,cache),alias=await roundedIcon('symbol',dir,cache);
  assert.equal(a.digest,alias.digest);assert.equal((await sharp(a.path).metadata()).width,256);
  await asset(dir,'#e03131');const b=await roundedIcon('mark',dir,cache);assert.notEqual(a.digest,b.digest);
  const m=JSON.parse(fs.readFileSync(path.join(dir,'manifest.json')));m.icons.mark.contentScale=0.65;
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(m));
  assert.notEqual(b.digest,(await roundedIcon('mark',dir,cache)).digest);
});
test('library rejects missing names, duplicate aliases and paths outside root',async t=> {
  const dir=temp(t);await asset(dir);const lib=library(dir);
  assert.throws(()=>sourceFile(lib,'missing'),/Missing asset/);
  lib.manifest.icons.mark.file='../outside.png';assert.throws(()=>sourceFile(lib,'mark'));
  lib.manifest.icons.mark.file='C:\\outside.png';assert.throws(()=>sourceFile(lib,'mark'),/portable/);
  lib.manifest.icons.other={file:'originals/shape.png',aliases:['mark']};
  fs.writeFileSync(path.join(dir,'manifest.json'),JSON.stringify(lib.manifest));assert.throws(()=>library(dir),/Duplicate/);
});
test('real renderer verifies glyph margin and offset scene coordinates',async t=> {
  const dir=temp(t);await asset(dir);const icon=await roundedIcon('mark',dir,path.join(dir,'cache'));
  reset();T('label',500,300,'共享素材 Shared',22);
  const scene=save(path.join(dir,'scene.excalidraw'));
  scene.files={f:{id:'f',mimeType:'image/png',dataURL:'data:image/png;base64,'+fs.readFileSync(icon.path).toString('base64'),created:0}};
  const good=await checkScene(scene,[{name:'label',x:500,y:300,w:140,h:24}]);
  assert.deepEqual(good.errors,[]);
  const bad=await checkScene(scene,[{name:'outside',x:-999,y:-999,w:10,h:10}]);
  assert.match(bad.errors.join(),/Out of canvas/);
});
test('missing reciprocal binding and overlapping text fail before browser',t=> {
  const dir=temp(t);reset();S('box','rectangle',10,10,200,100,'Text',{fs:20});
  const scene=save(path.join(dir,'scene.excalidraw'));scene.elements[0].boundElements=[];
  assert.match(staticErrors(scene).join(),/reciprocal/);
  T('collision',18,48,'Overlap',20);assert.match(staticErrors(save(path.join(dir,'scene.excalidraw'))).join(),/overlap/i);
});
test('git asset sync refuses dirty edits and divergent histories',t=> {
  const dir=temp(t),remote=path.join(dir,'remote.git'),a=path.join(dir,'a'),b=path.join(dir,'b');
  const git=(...args)=>execFileSync('git',args,{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  git('init','--bare',remote);git('clone',remote,a);
  for(const d of [a]) {git('-C',d,'config','user.name','Test');git('-C',d,'config','user.email','test@example.invalid');}
  fs.writeFileSync(path.join(a,'file'),'one');git('-C',a,'add','.');git('-C',a,'commit','-m','initial');git('-C',a,'push','-u','origin','HEAD');
  git('clone',remote,b);git('-C',b,'config','user.name','Test');git('-C',b,'config','user.email','test@example.invalid');
  fs.writeFileSync(path.join(b,'file'),'dirty');assert.throws(()=>syncLibrary('pull',b),/Local asset edits/);
  git('-C',b,'add','.');git('-C',b,'commit','-m','local edit');
  fs.writeFileSync(path.join(a,'file'),'remote');git('-C',a,'add','.');git('-C',a,'commit','-m','remote edit');git('-C',a,'push');
  assert.throws(()=>syncLibrary('pull',b));assert.equal(fs.readFileSync(path.join(b,'file'),'utf8'),'dirty');
});

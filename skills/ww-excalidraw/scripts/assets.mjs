import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import sharp from 'sharp';
import { config } from './runtime.mjs';

export const PROCESSOR_VERSION = 1;
export const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');

export function library(root = config().assets) {
  if (!root) throw new Error('Set WW_EXCALIDRAW_ASSETS to your local shared asset-library checkout.');
  const dir = fs.realpathSync(root);
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, 'manifest.json'), 'utf8'));
  if (manifest.schemaVersion !== 1 || !manifest.icons || Array.isArray(manifest.icons)) throw new Error('Unsupported asset manifest');
  const aliases = new Map();
  for (const [id, icon] of Object.entries(manifest.icons)) {
    for (const name of [id, ...(icon.aliases || [])]) {
      if (aliases.has(name)) throw new Error('Duplicate asset name or alias: ' + name);
      aliases.set(name, id);
    }
  }
  return {dir, manifest, aliases};
}

export function sourceFile(lib, id) {
  const key = lib.aliases.get(id);
  if (!key) throw new Error('Missing asset: ' + id + '. Register the correct original; do not substitute another product logo.');
  const entry = lib.manifest.icons[key];
  if (typeof entry.file !== 'string' || path.isAbsolute(entry.file) || /^[a-z]:|\\/i.test(entry.file)) throw new Error('Asset file must be a portable relative path');
  const source = fs.realpathSync(path.resolve(lib.dir, entry.file));
  if (!source.startsWith(lib.dir + path.sep)) throw new Error('Asset path escapes its library');
  return {key, entry, source};
}

export async function roundedIcon(id, root = config().assets, cache = config().cache) {
  const lib = library(root);
  const {key, entry, source} = sourceFile(lib, id);
  const bytes = fs.readFileSync(source);
  if (bytes.length > 20_000_000) throw new Error('Asset exceeds 20 MB');
  const kind = entry.kind || 'auto';
  const contentScale = entry.contentScale ?? 0.74;
  if (!['auto','glyph','plate'].includes(kind) || contentScale < 0.2 || contentScale > 0.78) throw new Error('Invalid kind/contentScale');
  const digest = hash(Buffer.concat([bytes, Buffer.from(JSON.stringify({kind,contentScale,processor:PROCESSOR_VERSION}))]));
  const dst = path.join(cache, 'icons', digest + '.png');
  if (fs.existsSync(dst)) return {key, path:dst, digest};
  const image = sharp(bytes, {limitInputPixels:25_000_000}).rotate().ensureAlpha();
  const {data, info} = await image.clone().raw().toBuffer({resolveWithObject:true});
  const inset = Math.max(1, Math.round(Math.min(info.width, info.height)*0.04));
  let opaque=0, count=0;
  for (let y=inset;y<info.height-inset;y++) for (let x=inset;x<info.width-inset;x++) {
    count++; if (data[(y*info.width+x)*4+3]>=128) opaque++;
  }
  const plate = kind === 'plate' || (kind === 'auto' && count>0 && opaque/count>=0.85);
  const size=256, big=1024;
  let art;
  if (plate) art = await image.resize(big,big,{fit:'cover'}).png().toBuffer();
  else {
    // Trim by alpha, preserving white/black marks as real content.
    let minX=info.width,minY=info.height,maxX=-1,maxY=-1;
    for (let y=0;y<info.height;y++) for (let x=0;x<info.width;x++) if (data[(y*info.width+x)*4+3]>=16) {
      minX=Math.min(minX,x); minY=Math.min(minY,y); maxX=Math.max(maxX,x); maxY=Math.max(maxY,y);
    }
    if (maxX<0) throw new Error('Asset is fully transparent: ' + id);
    const box=Math.round(big*contentScale);
    const mark=await image.extract({left:minX,top:minY,width:maxX-minX+1,height:maxY-minY+1})
      .resize(box,box,{fit:'inside'}).png().toBuffer();
    art=await sharp({create:{width:big,height:big,channels:4,background:'#00000000'}})
      .composite([{input:mark,gravity:'centre'}]).png().toBuffer();
  }
  const mask=Buffer.from(`<svg width="${big}" height="${big}"><rect width="${big}" height="${big}" rx="${big*0.22}" fill="white"/></svg>`);
  const masked=await sharp(art).composite([{input:mask,blend:'dest-in'}]).png().toBuffer();
  const small=await sharp(masked).resize(size,size).png().toBuffer();
  const ring=Buffer.from('<svg width="256" height="256"><rect x="1" y="1" width="254" height="254" rx="55" fill="none" stroke="#ced4da" stroke-width="2"/></svg>');
  const output=await sharp(small).composite([{input:ring}]).png().toBuffer();
  fs.mkdirSync(path.dirname(dst),{recursive:true});
  fs.writeFileSync(dst,output);
  return {key,path:dst,digest};
}

export function syncLibrary(action, root=config().assets) {
  if (!root) throw new Error('Set WW_EXCALIDRAW_ASSETS first');
  const run=args=>execFileSync('git',['-C',root,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']});
  const dirty=run(['status','--porcelain']);
  if (action==='status') return {dirty,head:run(['rev-parse','HEAD']).trim()};
  if (!['pull','push'].includes(action)) throw new Error('Use status, pull or push');
  if (dirty.trim()) throw new Error('Local asset edits exist; commit them before syncing. Nothing overwritten.');
  return action==='pull' ? run(['pull','--ff-only']) : run(['push']);
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const [action='status',id]=process.argv.slice(2);
  if (action==='prepare') console.log(await roundedIcon(id));
  else if (action==='list') console.log(JSON.stringify(library().manifest,null,2));
  else console.log(syncLibrary(action));
}

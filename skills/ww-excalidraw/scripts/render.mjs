import fs from 'node:fs';
import path from 'node:path';
import { withPage } from './runtime.mjs';
const [input, output, factor='2'] = process.argv.slice(2);
if (!input || !output) throw new Error('Usage: node scripts/render.mjs scene.excalidraw output.png [scale=2]');
const scale = Number(factor);
if (!Number.isFinite(scale) || scale <= 0 || scale > 4) throw new Error('scale must be > 0 and <= 4');
const scene = JSON.parse(fs.readFileSync(input, 'utf8'));
await withPage(async page => {
  const url = await page.evaluate(async (s, sc) => (await window.canvasFor(s, sc)).toDataURL('image/png'), scene, scale);
  const data = Buffer.from(url.split(',')[1], 'base64');
  if (data.length > 1_000_000) throw new Error('PNG exceeds 1 MB; reduce canvas content or export scale.');
  fs.mkdirSync(path.dirname(path.resolve(output)), {recursive:true});
  fs.writeFileSync(output, data);
  console.log(JSON.stringify({output, bytes:data.length, scale}));
});

import fs from 'node:fs';
import path from 'node:path';
import { build } from 'esbuild';
import { ROOT } from './runtime.mjs';

const out = path.join(ROOT, 'render/www');
fs.mkdirSync(out, {recursive:true});
await build({stdin:{contents:'export {restore, exportToBlob, exportToCanvas, getCommonBounds} from "@excalidraw/excalidraw";',
  resolveDir:ROOT}, bundle:true, format:'iife', globalName:'ExcalidrawLib', outfile:path.join(out, 'lib.js'),
  minify:true, target:'es2022', define:{'process.env.NODE_ENV':'"production"'},
  loader:{'.woff2':'file', '.woff':'file', '.ttf':'file'}, assetNames:'assets/[name]-[hash]'});
const pkg = path.join(ROOT, 'node_modules/@excalidraw/excalidraw/dist/prod');
fs.cpSync(path.join(pkg, 'fonts'), path.join(out, 'fonts'), {recursive:true});
const font = path.join(ROOT, 'node_modules/@fontsource/noto-sans-sc');
fs.cpSync(path.join(font, 'files'), path.join(out, 'noto/files'), {recursive:true});
const css = fs.readFileSync(path.join(font, '400.css'), 'utf8').replaceAll("'Noto Sans SC'", "'Helvetica'");
fs.writeFileSync(path.join(out, 'noto/400.css'), css);
fs.copyFileSync(path.join(ROOT,'render/index.html'), path.join(out,'index.html'));
const notices=path.join(out,'licenses');
fs.mkdirSync(notices,{recursive:true});
function collectLicenses(dir) {
  for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
    if (!entry.isDirectory()) continue;
    const sub=path.join(dir,entry.name);
    if (entry.name.startsWith('@')) {collectLicenses(sub);continue;}
    for (const item of fs.readdirSync(sub,{withFileTypes:true})) if (item.isFile() && /^(license|notice|copying|ofl)/i.test(item.name)) {
      const name=path.relative(path.join(ROOT,'node_modules'),sub).replaceAll(path.sep,'_')+'_'+item.name;
      fs.copyFileSync(path.join(sub,item.name),path.join(notices,name));
    }
    if (fs.existsSync(path.join(sub,'node_modules'))) collectLicenses(path.join(sub,'node_modules'));
  }
}
collectLicenses(path.join(ROOT,'node_modules'));
console.log('Built local renderer and pinned Noto Sans SC font. No runtime CDN required.');

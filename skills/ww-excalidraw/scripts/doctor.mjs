import fs from 'node:fs';
import path from 'node:path';
import { ROOT, config, browserPath } from './runtime.mjs';
const c = config();
const browser = browserPath();
if (c.assets && !fs.existsSync(path.join(c.assets, 'manifest.json'))) throw new Error('Asset library needs manifest.json');
console.log(JSON.stringify({node:process.version, platform:process.platform, browser,
  built:fs.existsSync(path.join(ROOT,'render/www/lib.js')), assets:c.assets || 'none (shape-only drawing available)',
  cache:c.cache}, null, 2));

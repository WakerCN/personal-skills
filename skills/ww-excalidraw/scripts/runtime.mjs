import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer-core';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function config() {
  const file = process.env.WW_EXCALIDRAW_CONFIG || path.join(ROOT, 'config.local.json');
  const value = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};
  const expand = p => p?.startsWith('~/') ? path.join(os.homedir(), p.slice(2)) : p;
  return {
    assets: expand(process.env.WW_EXCALIDRAW_ASSETS || value.assets),
    browser: expand(process.env.WW_EXCALIDRAW_BROWSER || value.browser),
    cache: expand(process.env.WW_EXCALIDRAW_CACHE || value.cache) || path.join(ROOT, '.cache'),
  };
}

export function browserPath(platform = process.platform, env = process.env) {
  const explicit = config().browser;
  if (explicit) {
    if (!fs.existsSync(explicit)) throw new Error('Configured browser does not exist: ' + explicit);
    return explicit;
  }
  const candidates = platform === 'darwin' ? [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ] : platform === 'win32' ? [
    ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean)
      .flatMap(base => ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe']
        .map(p => path.join(base, p))),
  ] : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/opt/microsoft/msedge/msedge'];
  const found = candidates.find(p => fs.existsSync(p));
  if (!found) throw new Error('Chrome/Edge not found. Set WW_EXCALIDRAW_BROWSER to its executable path.');
  return found;
}

export async function withPage(fn) {
  const root = path.join(ROOT, 'render/www');
  if (!fs.existsSync(path.join(root, 'lib.js'))) throw new Error('Run npm ci, then npm run build in the skill directory.');
  const mime = {'.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.woff2':'font/woff2'};
  const server = http.createServer((req, res) => {
    let file;
    try { file = path.resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname)); }
    catch { res.writeHead(400).end(); return; }
    if (!file.startsWith(root + path.sep)) { res.writeHead(403).end(); return; }
    fs.readFile(file, (error, data) => {
      if (error) { res.writeHead(404).end(); return; }
      res.writeHead(200, {'Content-Type': mime[path.extname(file)] || 'application/octet-stream'}).end(data);
    });
  });
  await new Promise((resolve, reject) => {server.once('error', reject); server.listen(0, '127.0.0.1', resolve);});
  let browser;
  try {
    browser = await puppeteer.launch({executablePath: browserPath(), headless:true,
      args:['--disable-gpu', '--font-render-hinting=none']});
    const page = await browser.newPage();
    const origin = `http://127.0.0.1:${server.address().port}`;
    await page.setRequestInterception(true);
    page.on('request', request => request.url().startsWith(origin + '/') || request.url().startsWith('data:')
      || request.url().startsWith('blob:') ? request.continue() : request.abort());
    await page.goto(origin + '/index.html', {waitUntil:'networkidle0'});
    return await fn(page);
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
}

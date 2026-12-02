#!/usr/bin/env node
'use strict';
/**
 * 从已登录语雀的 Chrome / Edge 读取 Cookie（通过 Chrome DevTools Protocol）。
 *
 * _yuque_session 是 httpOnly，页面里的 document.cookie 读不到，只能走 CDP 或浏览器扩展 API。
 * 浏览器需带远程调试端口启动，例如：
 *   "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --remote-debugging-port=9222
 *
 * 用法：
 *   node cookie-from-cdp.js [--port 9222] [--domain yuque.com]           # 输出 export 语句
 *   eval "$(node cookie-from-cdp.js --port 9222)"                          # 注入当前 shell
 *   node cookie-from-cdp.js --check                                        # 只报长度，不打印明文
 *   node cookie-from-cdp.js --json > cookie.json                           # 给 cookieFile 参数用（注意文件权限）
 *
 * 需要 Node ≥ 22（内置 WebSocket）。不落盘、不上传，输出只到 stdout。
 */

function arg(name, def) {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 && process.argv[i + 1] && !process.argv[i + 1].startsWith('--') ? process.argv[i + 1] : def;
}
const has = (name) => process.argv.includes(`--${name}`);

async function main() {
  const port = arg('port', process.env.CDP_PORT || '9222');
  const domain = arg('domain', 'yuque.com');
  if (typeof WebSocket === 'undefined') throw new Error('需要 Node ≥ 22（内置 WebSocket）');

  let ver;
  try {
    ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
  } catch {
    throw new Error(`连不上 127.0.0.1:${port}。浏览器需要带 --remote-debugging-port=${port} 启动`);
  }

  const cookies = await new Promise((resolve, reject) => {
    const ws = new WebSocket(ver.webSocketDebuggerUrl);
    const timer = setTimeout(() => { ws.close(); reject(new Error('CDP 超时')); }, 10000);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Storage.getCookies' }));
    ws.onerror = () => { clearTimeout(timer); reject(new Error('CDP WebSocket 连接失败')); };
    ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id !== 1) return;
      clearTimeout(timer);
      ws.close();
      if (msg.error) reject(new Error(msg.error.message));
      else resolve(msg.result.cookies || []);
    };
  });

  const pick = (name) => (cookies.find((c) => c.name === name && String(c.domain).endsWith(domain)) || {}).value || '';
  const session = pick('_yuque_session');
  const ctoken = pick('yuque_ctoken');
  if (!session || !ctoken) throw new Error(`浏览器里没有 ${domain} 的登录 Cookie，先在该浏览器登录语雀`);

  if (has('check')) {
    console.log(JSON.stringify({ success: true, domain, sessionLength: session.length, ctokenLength: ctoken.length }));
  } else if (has('json')) {
    console.log(JSON.stringify({ session, ctoken }));
  } else {
    const q = (s) => `'${s.replace(/'/g, `'\\''`)}'`;
    console.log(`export YUQUE_SESSION=${q(session)}\nexport YUQUE_CTOKEN=${q(ctoken)}`);
  }
}

main().catch((e) => {
  console.error(JSON.stringify({ success: false, error: e.message }));
  process.exit(1);
});

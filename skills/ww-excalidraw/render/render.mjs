// Excalidraw 离屏渲染：scene JSON -> PNG
// 用法: node render.mjs <scene.json> <out.png> [scale=2]
// 硬门禁：出图前先跑 check.mjs --static-only，非 0 直接拒绝渲染（魏威 2026-12-06 / XIA-559 定）
// 依赖: 同目录下 www/（Excalidraw bundle + 手写字体）、node_modules/puppeteer-core、本机 Chrome
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "www");
const MIME = { ".html":"text/html; charset=utf-8", ".js":"text/javascript", ".css":"text/css", ".woff2":"font/woff2", ".woff":"font/woff", ".ttf":"font/ttf", ".json":"application/json", ".png":"image/png" };

const [,, scenePath, outPath, scaleArg] = process.argv;
if (!scenePath || !outPath) { console.error("用法: node render.mjs <scene.json> <out.png> [scale]"); process.exit(2); }

// ── 硬门禁 ────────────────────────────────────────────────
// 静态自检不过就不许出图。以前 check 和 render 是两条独立命令，急着出图就跳过 check，
// 「硬门」等于建议 —— 这里把它接成 render 的前置条件，非 0 一律不写 PNG。
const gate = spawnSync(process.execPath, [path.join(HERE, "check.mjs"), scenePath, "--static-only"], {
  stdio: ["ignore", "inherit", "inherit"],
});
if (gate.status !== 0) {
  console.error("REFUSE 静态自检未通过（check.mjs --static-only 退出码 " + (gate.status ?? "null") + "），拒绝渲染。");
  console.error("       先按上面 FAIL 明细改场景脚本，再重新出图；确属刻意叠放在 scene.customData.overlapAllow 里放行。");
  process.exit(1);
}
// 这行必须把边界写出来：门禁只覆盖静态段，图标留白（XIA-443 硬门）和分区墨迹要另跑完整 check.mjs。
// 写成「静态自检通过」会让人以为自检全过，那两道门就退化成手动了。
console.log("GATE 静态段通过（图标留白 / 分区墨迹未验，需要时另跑完整 check.mjs），开始渲染");

const scale = Number(scaleArg || 2);
const sceneJson = fs.readFileSync(scenePath, "utf8");

const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split("?")[0]));
  fs.readFile(p, (e, d) => {
    if (e) { res.writeHead(404); res.end("nf"); return; }
    res.writeHead(200, { "Content-Type": MIME[path.extname(p)] || "application/octet-stream" });
    res.end(d);
  });
});
await new Promise(r => server.listen(0, "127.0.0.1", r));
const port = server.address().port;

const browser = await puppeteer.launch({
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: "new",
  args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"],
});
try {
  const page = await browser.newPage();
  page.on("pageerror", e => console.log("[pageerror]", e.message));
  await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: "networkidle0" });
  const b64 = await page.evaluate(async (json, sc) => {
    await document.fonts.ready;               // 关键：中文字体没加载完就导出会退化成方块
    return await window.renderScene(json, sc);
  }, sceneJson, scale);
  fs.writeFileSync(outPath, Buffer.from(b64, "base64"));
  const st = fs.statSync(outPath);
  console.log("WROTE", outPath, st.size, "bytes");
  if (st.size > 1_000_000) console.log("WARN 超过 1 MB，Multica 附件可能被拒（上限约 1 MB）");
} finally {
  await browser.close();
  server.close();
}

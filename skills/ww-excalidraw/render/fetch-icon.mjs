// 官方品牌图标获取：`WW-Icon/` → simple-icons → 官网 icon → 文字徽标，命中即停。
// 用法: node render/fetch-icon.mjs <stem> [--slug x] [--domain x] [--refresh] [--no-round]
// stdout: 一行 JSON {stem, tier, file|badge, slug?}；取不到时 tier=badge，退出码仍为 0。
// 产物: scripts/icons-fetched/<stem>.png (512, 透明底) + sources.json 来源台账，
//       随后自动跑 round-icons.py --src icons-fetched --out icons-rounded 出圆角缓存。
// 依赖: 同目录 node_modules/puppeteer-core + 本机 Chrome（与 render.mjs 共用，不新增依赖）。
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SKILL = path.dirname(HERE);
const WW_ICON = "/Users/starone/Desktop/图片素材/WW-Icon";
const FETCHED = path.join(SKILL, "scripts", "icons-fetched");
const ROUNDED = path.join(SKILL, "scripts", "icons-rounded");
const CACHE = path.join(FETCHED, ".cache");
const SOURCES = path.join(FETCHED, "sources.json");
const ICON_SIZE = 512;
const CONTENT_BOX = 0.76;   // 内容长边占画布 76%，四周留 ~12%（check.mjs glyph 门要求 ≥8%）
const MIN_CONTENT = 0.30;   // 每层自检：内容长边至少占画布 30%，否则降级
const MIN_SRC_EDGE = 64;    // site 层原始分辨率门：源图长边 <64px 放大必糊，拒掉换下一候选（XIA-627）
const SI_BASE = "https://cdn.jsdelivr.net/npm/simple-icons@16";
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

// ── 参数 ───────────────────────────────────────────────
const argv = process.argv.slice(2);
const stem = argv.find(a => !a.startsWith("--"));
const opt = k => { const i = argv.indexOf(`--${k}`); return i >= 0 ? argv[i + 1] : undefined; };
const refresh = argv.includes("--refresh");
const noRound = argv.includes("--no-round");
if (!stem) {
  console.error("用法: node render/fetch-icon.mjs <stem> [--slug x] [--domain x] [--refresh] [--no-round]");
  process.exit(2);
}
const log = (...a) => console.error("[fetch-icon]", ...a);

// ── 工具 ───────────────────────────────────────────────
const readJson = (p, d) => { try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return d; } };
const norm = s => String(s || "").toLowerCase().replace(/[\s._-]+/g, "");
const sha256 = buf => crypto.createHash("sha256").update(buf).digest("hex");
const fresh = (p, maxAgeMs) => fs.existsSync(p) && Date.now() - fs.statSync(p).mtimeMs < maxAgeMs;

// Node 26 的内置 fetch 默认不走 HTTPS_PROXY，大响应会被墙掉（ECONNRESET），
// 统一用 curl 拉（它自动认 http(s)_proxy），顺带拿到 content-type 和最终 URL。
let tmpSeq = 0;
function curl(url) {
  fs.mkdirSync(CACHE, { recursive: true });
  const out = path.join(CACHE, `dl-${process.pid}-${tmpSeq++}`);
  const r = spawnSync("curl", ["-sSL", "--max-time", "30", "--retry", "1", "-A", UA,
    "-o", out, "-w", "%{http_code}\t%{content_type}\t%{url_effective}", url], { encoding: "utf8", maxBuffer: 1 << 20 });
  if (r.status !== 0) throw new Error(`curl ${(r.stderr || "").trim().split("\n").pop()} ${url}`);
  const [code, ctype, effective] = (r.stdout || "").trim().split("\t");
  if (code !== "200") { fs.existsSync(out) && fs.unlinkSync(out); throw new Error(`${code} ${url}`); }
  const body = fs.readFileSync(out);
  fs.unlinkSync(out);
  return { body, ctype: (ctype || "").split(";")[0].trim(), url: effective || url };
}
async function get(url) { return curl(url).body.toString("utf8"); }

// ── 栅格化：Chrome 把任意 svg / png / ico 画到 512 透明画布 ──────────
// rsvg-convert 不支持 CSS 变量（会把 openai.svg 渲成空白），所以统一走浏览器。
async function rasterize(buf, mime) {
  const b64 = buf.toString("base64");
  let svgFix = null;
  if (mime.includes("svg")) {
    // simple-icons 的 svg 只有 viewBox 没有宽高，Chrome 会按默认 300×150 处理，先补上宽高。
    const s = buf.toString("utf8");
    const vb = s.match(/viewBox=["']([\d.\-\s]+)["']/i);
    if (vb && !/\bwidth=["']/i.test(s)) {
      const [x, y, w, h] = vb[1].trim().split(/[\s,]+/).map(Number);
      // 只补 width/height，不重复塞 viewBox（重复属性会让 XML 解析失败）
      svgFix = s.replace(/<svg/i, `<svg width="${w * 10}" height="${h * 10}"`);
    }
  }
  const dataURL = svgFix
    ? "data:image/svg+xml;base64," + Buffer.from(svgFix, "utf8").toString("base64")
    : `data:${mime};base64,` + b64;

  const browser = await puppeteer.launch({ executablePath: CHROME, headless: "new", args: ["--no-sandbox", "--disable-gpu"] });
  try {
    const page = await browser.newPage();
    const out = await page.evaluate(async (src, size, box) => {
      const img = new Image();
      img.src = src;
      try { await img.decode(); } catch (e) { return { err: "decode failed: " + e.message }; }
      // 先量源图 alpha 紧致范围，裁掉自带透明边，再等比放进内容框
      const sw = img.naturalWidth || 300, sh = img.naturalHeight || 150;
      const probe = document.createElement("canvas");
      probe.width = sw; probe.height = sh;
      const pctx = probe.getContext("2d");
      pctx.drawImage(img, 0, 0);
      let d;
      try { d = pctx.getImageData(0, 0, sw, sh).data; } catch (e) { return { err: "readback failed: " + e.message }; }
      let minX = sw, minY = sh, maxX = -1, maxY = -1;
      for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
        if (d[(y * sw + x) * 4 + 3] >= 16) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
      }
      if (maxX < 0) return { err: "source is fully transparent" };
      const cw = maxX - minX + 1, ch = maxY - minY + 1;
      const cv = document.createElement("canvas");
      cv.width = size; cv.height = size;
      const ctx = cv.getContext("2d");
      const k = Math.min(box / cw, box / ch);
      const dw = cw * k, dh = ch * k;
      ctx.drawImage(img, minX, minY, cw, ch, (size - dw) / 2, (size - dh) / 2, dw, dh);
      // 实测成品内容占比（覆盖源的透明边之后）
      return { png: cv.toDataURL("image/png"), content: Math.max(dw, dh) / size, src: [sw, sh] };
    }, dataURL, ICON_SIZE, ICON_SIZE * CONTENT_BOX);
    if (out.err) throw new Error(out.err);
    return { buf: Buffer.from(out.png.split(",")[1], "base64"), content: out.content, src: out.src, vector: mime.includes("svg") };
  } finally { await browser.close(); }
}

// 每层取到后的统一自检：栅格化成功 + 内容长边 ≥ MIN_CONTENT
async function accept(art, tier, meta) {
  if (!art) return null;
  if (!(art.content >= MIN_CONTENT)) { log(`${tier} 内容只占画布 ${(art.content * 100).toFixed(0)}%，降级`); return null; }
  return { ...meta, tier, buf: art.buf, src: art.src, vector: art.vector };
}

// ── 第 1 层：本地 WW-Icon（不发任何网络请求）────────────────
function fromLocal() {
  const dirs = [WW_ICON];
  for (const dir of dirs) {
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) {
      if (!/\.png$/i.test(f)) continue;
      if (norm(f.replace(/\.png$/i, "")) !== norm(stem)) continue;
      const buf = fs.readFileSync(path.join(dir, f));
      return { tier: "local", buf, url: path.join(dir, f), content: 1 };
    }
  }
  return null;
}

// ── 第 2 层：simple-icons ───────────────────────────────
async function simpleIconsCatalog() {
  const cache = path.join(CACHE, "simple-icons.json");
  if (!refresh && fresh(cache, 30 * 24 * 3600 * 1000)) return readJson(cache, []);
  fs.mkdirSync(CACHE, { recursive: true });
  const txt = await get(`${SI_BASE}/data/simple-icons.json`);
  fs.writeFileSync(cache, txt);
  return JSON.parse(txt);
}
function pickEntry(catalog, key) {
  const k = norm(key);
  const names = e => [e.title, e.slug, ...(e.aliases?.aka || []), ...((e.aliases?.dup || []).map(d => d.title))].map(norm);
  return catalog.find(e => norm(e.slug) === k)
    || catalog.find(e => names(e).includes(k))
    || null;
}
async function fromSimpleIcons() {
  const catalog = await simpleIconsCatalog();
  const entry = pickEntry(catalog, opt("slug") || stem);
  if (!entry) { log("simple-icons 无此品牌"); return null; }
  const svg = await get(`${SI_BASE}/icons/${entry.slug}.svg`);
  // simple-icons 是单色图，把官方 hex 填进所有 fill，得到该品牌官方色
  const filled = svg.replace(/<svg/i, `<svg fill="#${entry.hex}"`);
  const art = await rasterize(Buffer.from(filled, "utf8"), "image/svg+xml");
  return accept(art, "simple-icons", { url: `${SI_BASE}/icons/${entry.slug}.svg`, slug: entry.slug, hex: `#${entry.hex}` });
}

// ── 第 3 层：官网 favicon / apple-touch-icon ─────────────
// 三道约束（2026-12-13 / XIA-627 定，别回退成"只认本站域名"）：
//   1. **必须 HTTPS**：http 的 icon 一律不取，直接跳下一候选。
//   2. **必须由首页 `<link rel=icon|apple-touch-icon>` 声明**：信任锚是"首页自己声明了这个 URL"，
//      不是 URL 落在哪个域名上。所以 `gw.alicdn.com`、`a.slack-edge.com` 这类品牌自家 CDN
//      照收不误——它们正是官方图标真身，按域名拦掉只会退成文字徽标、丢掉真标。
//   3. **原始分辨率门**：源图长边 <64px 拒掉换下一候选，全不够才退 badge。官网上最小的
//      favicon（如 slack 的 favicon-32.png，35×34）放大到 512 是糊的，跟跨域无关，纯粹是源太小。
//      SVG 是矢量、无分辨率上限，不受这道门限制。
function linkTags(html) {
  const out = [];
  for (const m of html.matchAll(/<link\b[^>]*>/gi)) {
    const tag = m[0];
    const rel = (tag.match(/\brel\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
    const href = (tag.match(/\bhref\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
    const sizes = (tag.match(/\bsizes\s*=\s*["']([^"']+)["']/i) || [])[1] || "";
    if (!href) continue;
    const r = rel.toLowerCase().trim().split(/\s+/);
    // 声明尺寸的最大边，用来在同等候选里先试大的（声明可能是 "32x32" 或 "any"）
    const edge = Math.max(0, ...(sizes.match(/(\d+)\s*[xX]\s*(\d+)/g) || [])
      .map(s => { const [a, b] = s.split(/[xX]/).map(Number); return Math.max(a, b); }));
    out.push({ rel: rel.toLowerCase(), apple: r.includes("apple-touch-icon"), icon: r.includes("icon") || r.includes("shortcut"), href, edge });
  }
  return out;
}
function toAbs(href, base) { try { return new URL(href, base).toString(); } catch { return null; } }
async function fromSite() {
  const domain = opt("domain");
  if (!domain) { log("未给 --domain，跳过官网层"); return null; }
  // 强制 HTTPS：http:// 的首页与 icon 都不取（约束见上方第 3 层注释）
  const bare = domain.replace(/^https?:\/\//i, "");
  const home = `https://${bare.replace(/\/+$/, "")}/`;
  let html = "";
  let finalUrl = home;
  try {
    const res = curl(home);
    finalUrl = res.url;
    html = res.body.toString("utf8");
  } catch (e) { log("首页取不到:", e.message); return null; }

  const links = linkTags(html);
  // 排序：apple-touch-icon 优先（通常是 180px 的官方 mark），其次任意 rel=icon；
  // 同组内按声明的 sizes 从大到小，先试大图少走一轮降级。
  const byEdge = (a, b) => b.edge - a.edge;
  const ordered = [...links.filter(l => l.apple).sort(byEdge), ...links.filter(l => l.icon && !l.apple).sort(byEdge)];
  if (!ordered.length) { log("首页没有声明 icon，跳过官网层"); return null; }
  const tried = [];
  for (const l of ordered.slice(0, 4)) {
    const url = toAbs(l.href, finalUrl);
    if (!url || tried.includes(url)) continue;
    if (!url.startsWith("https://")) { log(`非 https，跳过 ${url}`); continue; }
    tried.push(url);
    try {
      const res = curl(url);
      const ct = res.ctype;
      const buf = res.body;
      const mime = /svg/.test(ct) ? "image/svg+xml"
        : /icon|ico/.test(ct) || /\.ico(\?|$)/i.test(url) ? "image/x-icon"
        : /jpe?g/.test(ct) || /\.jpe?g(\?|$)/i.test(url) ? "image/jpeg"
        : /webp/.test(ct) ? "image/webp" : "image/png";
      const art = await rasterize(buf, mime);
      // 原始分辨率门（位图才判；svg 是矢量没有上限）
      const edge = art.vector ? Infinity : Math.max(...art.src);
      if (edge < MIN_SRC_EDGE) {
        log(`源图 ${art.src.join("x")} 长边 <${MIN_SRC_EDGE}px，放大必糊，试下一候选：${url}`);
        continue;
      }
      const ok = await accept(art, "site", { url, domain: new URL(finalUrl).host });
      if (ok) return ok;
    } catch (e) { log("icon 栅格化失败:", e.message); }
  }
  log("官网层没有合格候选，退文字徽标");
  return null;
}

// ── 主流程 ─────────────────────────────────────────────
fs.mkdirSync(FETCHED, { recursive: true });
const outFile = path.join(FETCHED, `${stem}.png`);
const sources = readJson(SOURCES, {});
let hit = null;
const t0 = Date.now();

// 缓存是否可信：台账里必须有源尺寸（老版本没有这道记录，抓进来的可能就是 32px 糊图）；
// 有尺寸的长边还得 ≥ MIN_SRC_EDGE。不可信就当过期重取，否则每次「缓存命中」把糊图复活。
function staleCache(entry) {
  if (!entry) return true;
  if (entry.tier === "local") return false;
  if (!entry.srcSize) return true;
  if (entry.srcSize === "vector") return false;
  const m = /^(\d+)x(\d+)$/.exec(entry.srcSize);
  return !!m && Math.max(+m[1], +m[2]) < MIN_SRC_EDGE;
}

if (!refresh && fs.existsSync(outFile) && !staleCache(sources[stem])) {
  hit = sources[stem];
  log(`缓存命中 ${sources[stem].tier}`);
} else {
  if (sources[stem] && staleCache(sources[stem])) log(`缓存不可信（srcSize=${sources[stem].srcSize || "缺"}），重取`);
  const tiers = [
    ["local", async () => fromLocal()],
    ["simple-icons", fromSimpleIcons],
    ["site", fromSite],
  ];
  for (const [name, fn] of tiers) {
    try { hit = await fn(); } catch (e) { log(`${name} 失败:`, e.message); hit = null; }
    if (hit) break;
  }
}

const result = { stem };
if (hit) {
  if (hit.tier === "local") {
    // 第 1 层命中：直接用 WW-Icon 里的原图，不往 icons-fetched 复制
    Object.assign(result, { tier: "local", src: hit.url });
  } else if (!hit.buf) {
    // 缓存命中：hit 是 sources.json 里的台账条目，没有 buf / src。
    // 产物文件已存在且没变，不要再写文件、不要再算 sha，直接从条目里透出结果。
    Object.assign(result, { tier: hit.tier, file: hit.file, url: hit.url, slug: hit.slug, srcSize: hit.srcSize });
  } else {
    fs.writeFileSync(outFile, hit.buf);
    const srcSize = hit.vector ? "vector" : `${hit.src[0]}x${hit.src[1]}`;
    sources[stem] = {
      tier: hit.tier, url: hit.url, slug: hit.slug, hex: hit.hex,
      srcSize,
      fetchedAt: new Date().toISOString().slice(0, 19) + "Z",
      sha256: sha256(hit.buf), file: path.relative(SKILL, outFile),
    };
    fs.writeFileSync(SOURCES, JSON.stringify(sources, null, 1));
    Object.assign(result, { tier: hit.tier, file: path.relative(SKILL, outFile), url: hit.url, slug: hit.slug, srcSize });
  }
} else {
  Object.assign(result, { tier: "badge", badge: true });
  // 退徽标时必须清掉旧的抓取产物：留着的话 IMG() 会从 icons-rounded/ 捞到上一版
  // （比如 slack 那张 32px 放大的糊图）静默用上，徽标形同虚设。
  const stale = [outFile, path.join(ROUNDED, `${stem}@256.png`)];
  for (const p of stale) {
    if (fs.existsSync(p)) { fs.unlinkSync(p); log(`清掉过期产物 ${path.relative(SKILL, p)}`); }
  }
  if (sources[stem]) { delete sources[stem]; fs.writeFileSync(SOURCES, JSON.stringify(sources, null, 1)); }
}

// 圆角缓存：本地命中已在 icons-rounded，其余跑 round-icons.py --src icons-fetched --out icons-rounded
const roundedPath = path.join(ROUNDED, `${stem}@256.png`);
if (result.tier === "local") {
  result.rounded = path.relative(SKILL, roundedPath);
} else if (!noRound && fs.existsSync(outFile)) {
  const py = spawnSync("python3", [path.join(SKILL, "scripts", "round-icons.py"),
    "--src", FETCHED, "--out", ROUNDED], { encoding: "utf8" });
  if (py.status === 0) {
    result.rounded = path.relative(SKILL, roundedPath);
    log((py.stdout || "").trim());
  } else {
    result.rounded = false;
    log("round-icons 失败:", (py.stderr || py.stdout || "").trim().slice(0, 300));
  }
}
log(`${result.tier} ${Date.now() - t0}ms`);
console.log(JSON.stringify(result));

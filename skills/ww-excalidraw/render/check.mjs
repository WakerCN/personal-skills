// Excalidraw 图的结构自检（不靠肉眼看图）：
//   ① 静态：绑定文字是否可能溢出容器宽度、元素是否越出画布
//   ② 动态：把若干区域导出成 canvas，算每块区域的"墨迹比例"，判断文字/图标是否真的画出来了
// 用法:
//   node check.mjs <scene.json>                     静态检查 + 图标留白（需要浏览器）
//   node check.mjs <scene.json> <regions.json>      静态 + 图标留白 + 分区墨迹检查
//   node check.mjs <scene.json> --static-only       只跑静态段，不起浏览器（render.mjs 的门禁用这个）
// regions.json: [{"name":"title","x":60,"y":38,"w":640,"h":44}, ...]  坐标是场景坐标（1x），脚本内部 ×2
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import puppeteer from "puppeteer-core";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, "www");
const MIME = { ".html":"text/html; charset=utf-8", ".js":"text/javascript", ".css":"text/css", ".woff2":"font/woff2", ".woff":"font/woff", ".ttf":"font/ttf", ".json":"application/json", ".png":"image/png" };

const args = process.argv.slice(2);
const staticOnly = args.includes("--static-only");
const [scenePath, regionsPath] = args.filter(a => a !== "--static-only");
if (!scenePath) { console.error("用法: node check.mjs <scene.json> [regions.json] [--static-only]"); process.exit(2); }
const sceneJson = fs.readFileSync(scenePath, "utf8");
const scene = JSON.parse(sceneJson);
const regions = regionsPath ? JSON.parse(fs.readFileSync(regionsPath, "utf8")) : [];

// ── ① 静态检查 ─────────────────────────────
const HAN = /[　-〿一-鿿＀-￯]/;
const tw = (s, fs) => { let w = 0; for (const ch of s) w += HAN.test(ch) ? fs : fs * 0.56; return w; };
const byId = new Map(scene.elements.filter(e => !e.isDeleted).map(e => [e.id, e]));

const overflow = [];
for (const e of scene.elements) {
  if (e.type !== "text" || !e.containerId) continue;
  const c = byId.get(e.containerId);
  if (!c) { overflow.push({ text: e.id, why: "container 缺失" }); continue; }
  // 横向：逐行比可用宽度
  const lines = (e.text || "").split("\n");
  for (const ln of lines) {
    const w = tw(ln, e.fontSize);
    if (w > c.width - 12) overflow.push({ text: e.id, line: ln, dir: "w", need: Math.round(w), have: Math.round(c.width - 12) });
  }
  // 纵向：老版本只比宽度，容器太扁（h=30 塞 3 行）就漏了 —— XIA-559 盲区二
  const needH = lines.length * e.fontSize * 1.28;
  if (needH > c.height - 12) {
    overflow.push({ text: e.id, why: "纵向溢出", dir: "h", lines: lines.length, need: Math.round(needH), have: Math.round(c.height - 12) });
  }
}
const xs = scene.elements.filter(e => !e.isDeleted && e.type !== "text");
const maxX = Math.max(...xs.map(e => e.x + e.width));
const maxY = Math.max(...xs.map(e => e.y + e.height));
const dangling = scene.elements
  .filter(e => e.containerId && !byId.has(e.containerId))
  .map(e => e.id);
const unboundText = scene.elements
  .filter(e => e.type === "text" && !e.containerId && e.text && e.text.trim() === "")
  .map(e => e.id);

// 文字互相压字检查：容器绑定文字本来就落在它自己的形状里，只比"文字 vs 文字"
const textBoxes = scene.elements.filter(e => !e.isDeleted && e.type === "text" && e.text && e.text.trim())
  .map(e => {
    const lines = e.text.split("\n");
    const w = Math.max(...lines.map(l => tw(l, e.fontSize)));
    return { id: e.id, x: e.x, y: e.y, w, h: lines.length * e.fontSize * 1.28, bound: !!e.containerId };
  });
const overlaps = [];
for (let i = 0; i < textBoxes.length; i++) {
  for (let j = i + 1; j < textBoxes.length; j++) {
    const a = textBoxes[i], b = textBoxes[j];
    // 垂直方向留 2px 容差：行距本来就紧，差一点点不算压字
    const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
    const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) - 2;
    if (ox > 2 && oy > 2) overlaps.push({
      a: a.id, b: b.id,
      overlap: `${Math.round(ox)}x${Math.round(oy)}`,
      rects: [`${Math.round(a.x)},${Math.round(a.y)} ${Math.round(a.w)}x${Math.round(a.h)}`,
              `${Math.round(b.x)},${Math.round(b.y)} ${Math.round(b.w)}x${Math.round(b.h)}`],
    });
  }
}

// ── 元素级重叠检测（魏威 2026-12-06 / XIA-559 定）─────────────────────────
// 老版本只比"文字 vs 文字"，所以「独立文字压在图形上」「箭头横穿文字」这类中段打架查不出来
// （XIA-554 的方案 A 配图就栽在这：小标题压住书架书脊、虚线箭头横穿标题和书脊，自检全绿）。
// 现在把图形也拉进比较，按 4 类分开报：
//   TEXT_OVER_SHAPE      文字压图形（真缺陷，fail）
//   TEXT_OVER_TEXT       文字压文字（真缺陷，fail）
//   STROKE_THROUGH_TEXT  线/箭头穿过文字（真缺陷，fail；按折线实际走向判，不用包围盒，避免斜线假阳性）
//   SHAPE_OVER_SHAPE     图形压图形（多数是刻意叠放，warn，可用 customData.overlapAllow 放行）
// 关键排除项：bound text 落在自己的 container 里是 Excalidraw 的正常结构，绝不能报。
const AREA_SHAPES = new Set(["rectangle", "ellipse", "diamond", "image"]);
const TOL = 2;                 // px 容差：只擦一个边不算压，横竖都超过才算
const allowPairs = new Set(
  (scene.customData?.overlapAllow || []).map(([a, b]) => [a, b].sort().join("|"))
);
const isAllowed = (a, b) => allowPairs.has([a, b].sort().join("|"));

// 元素包围盒：line/arrow 按 points 实际范围（Excalidraw 的 x/y/width 不含负向偏移），文字按估算宽高
function elBox(e) {
  let x = e.x, y = e.y, w = e.width ?? 0, h = e.height ?? 0;
  if ((e.type === "line" || e.type === "arrow") && Array.isArray(e.points)) {
    const px = e.points.map(p => p[0]), py = e.points.map(p => p[1]);
    x = e.x + Math.min(...px); y = e.y + Math.min(...py);
    w = Math.max(...px) - Math.min(...px); h = Math.max(...py) - Math.min(...py);
  }
  if (e.type === "text") {
    const lines = (e.text || "").split("\n");
    w = Math.max(0, ...lines.map(l => tw(l, e.fontSize)));
    h = lines.length * e.fontSize * 1.28;
  }
  return { x, y, w, h, area: Math.max(1, w * h) };
}
const interArea = (a, b) => {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return { ox, oy, area: ox > 0 && oy > 0 ? ox * oy : 0 };
};
// 完全包含：内层整个落在外层里（容差 TOL）。
// 这是「卡片里放文字」「底板里放卡片」这类合法分层结构，不是压字/压图形。
// 真正的缺陷是**骑在边线上**——文字只压住图形的一条边或一段，既没整个进去也没完全分开。
const contains = (outer, inner) =>
  inner.x >= outer.x - TOL && inner.y >= outer.y - TOL &&
  inner.x + inner.w <= outer.x + outer.w + TOL &&
  inner.y + inner.h <= outer.y + outer.h + TOL;
// 线段与矩形求交（Liang–Barsky），返回是否真的穿过
function segHitsRect(x0, y0, x1, y1, r) {
  const dx = x1 - x0, dy = y1 - y0;
  let t0 = 0, t1 = 1;
  const clip = (p, q) => {
    if (p === 0) return q >= 0;
    const t = q / p;
    if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; }
    else { if (t < t0) return false; if (t < t1) t1 = t; }
    return true;
  };
  return clip(-dx, x0 - r.x) && clip(dx, r.x + r.w - x0) &&
         clip(-dy, y0 - r.y) && clip(dy, r.y + r.h - y0);
}
// 折线是否穿过矩形：逐段判，只要有一段落进去就算
function polyHitsRect(e, r) {
  const pts = (e.points || []).map(p => ({ x: e.x + p[0], y: e.y + p[1] }));
  if (pts.length < 2) return false;
  for (let i = 0; i < pts.length - 1; i++) {
    if (segHitsRect(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, r)) return true;
  }
  return false;
}

const liveEls = scene.elements.filter(e => !e.isDeleted);
const elemOverlaps = [];
for (let i = 0; i < liveEls.length; i++) {
  for (let j = i + 1; j < liveEls.length; j++) {
    const A = liveEls[i], B = liveEls[j];
    // ① bound text 在自己的容器里：正常结构，直接跳过
    if (A.type === "text" && A.containerId === B.id) continue;
    if (B.type === "text" && B.containerId === A.id) continue;
    if (isAllowed(A.id, B.id)) continue;
    // ⑤ 底板 / 分隔带这类纯背景元素：上面压文字是设计意图，声明 overlapIgnore 即可整体放行
    if (A.customData?.overlapIgnore || B.customData?.overlapIgnore) continue;

    const ta = A.type === "text", tb = B.type === "text";
    const textEl = ta ? A : tb ? B : null;
    const other = ta ? B : tb ? A : null;

    // ② 线 / 箭头穿过文字：按折线实际走向，不用包围盒
    if (textEl && (other.type === "line" || other.type === "arrow") && (textEl.text || "").trim()) {
      const tr = elBox(textEl);
      tr.x += TOL; tr.y += TOL; tr.w -= TOL * 2; tr.h -= TOL * 2;
      if (tr.w > 0 && tr.h > 0 && polyHitsRect(other, tr)) {
        elemOverlaps.push({
          kind: "STROKE_THROUGH_TEXT", ratio: null,
          a: `${A.type}:${A.id}`, b: `${B.type}:${B.id}`,
          text: (textEl.text || "").slice(0, 30),
        });
      }
      continue;
    }

    // ②b 线 / 箭头穿过实心图形（书脊、卡片、图标）：XIA-559 盲区一
    //     老版本只判「线穿文字」，横穿书脊的箭头一声不吭。这里按折线实际走向判，
    //     且内缩 TOL 后仍有进入才算「穿」——箭头尖正好戳在图形边界上是正常画法。
    //     整条线都在图形里 = 画在底板上的分隔线/书架构件，合法分层，跳过（同 contains 语义）。
    const strokeEl = (A.type === "line" || A.type === "arrow") ? A : (B.type === "line" || B.type === "arrow") ? B : null;
    const shapeEl = strokeEl === A ? B : strokeEl === B ? A : null;
    if (strokeEl && shapeEl && AREA_SHAPES.has(shapeEl.type)) {
      const shapeBox = elBox(shapeEl);
      const sr = { ...shapeBox };
      sr.x += TOL; sr.y += TOL; sr.w -= TOL * 2; sr.h -= TOL * 2;
      if (sr.w > 0 && sr.h > 0 && polyHitsRect(strokeEl, sr) && !contains(shapeBox, elBox(strokeEl))) {
        elemOverlaps.push({
          kind: "STROKE_THROUGH_SHAPE", ratio: null,
          a: `${A.type}:${A.id}`, b: `${B.type}:${B.id}`,
          shapeRect: `${Math.round(sr.x)},${Math.round(sr.y)} ${Math.round(sr.w)}x${Math.round(sr.h)}`,
        });
      }
    }

    // ③ 文字压图形 / 文字压文字：横竖两个方向都超过容差才算真压上（擦一个边不算）
    //    文字整个落在图形里 = 卡片上的说明文字，合法分层，跳过
    if (textEl && (textEl.text || "").trim()) {
      const tr = elBox(textEl), ob = elBox(other);
      const ia = interArea(tr, ob);
      const ratio = ia.area / tr.area;
      if (ia.ox > TOL && ia.oy > TOL && !contains(ob, tr)) {
        elemOverlaps.push({
          kind: AREA_SHAPES.has(other.type) ? "TEXT_OVER_SHAPE" : (tb ? "TEXT_OVER_TEXT" : "TEXT_OVER_STROKE"),
          ratio: +ratio.toFixed(3), area: Math.round(ia.area),
          a: `${A.type}:${A.id}`, b: `${B.type}:${B.id}`,
          text: (textEl.text || "").slice(0, 30),
          textRect: `${Math.round(tr.x)},${Math.round(tr.y)} ${Math.round(tr.w)}x${Math.round(tr.h)}`,
          otherRect: `${Math.round(ob.x)},${Math.round(ob.y)} ${Math.round(ob.w)}x${Math.round(ob.h)}`,
        });
      }
      continue;
    }

    // ④ 图形压图形：只有两块实心图形才算，线压图形不报；容器里套子卡片是正常分层，跳过
    if (AREA_SHAPES.has(A.type) && AREA_SHAPES.has(B.type)) {
      const ba = elBox(A), bb = elBox(B);
      const ia = interArea(ba, bb);
      const ratio = ia.area / Math.min(ba.area, bb.area);
      if (ia.area > 0 && ratio >= 0.5 && !contains(ba, bb) && !contains(bb, ba)) {
        elemOverlaps.push({
          kind: "SHAPE_OVER_SHAPE", ratio: +ratio.toFixed(3), area: Math.round(ia.area),
          a: `${A.type}:${A.id}`, b: `${B.type}:${B.id}`,
        });
      }
    }
  }
}
const OVERLAP_FAIL = new Set(["TEXT_OVER_SHAPE", "TEXT_OVER_TEXT", "STROKE_THROUGH_TEXT", "TEXT_OVER_STROKE", "STROKE_THROUGH_SHAPE"]);
const overlapFails = elemOverlaps.filter(o => OVERLAP_FAIL.has(o.kind));
// 绑定文字"纵向"塞不下是硬缺陷：Excalidraw 会按容器高度截断/溢出到框外，跟压字一样必须拦。
// 横向超宽只是自动换行，视觉上还能看，保持 WARN。
const vOverflow = overflow.filter(o => o.dir === "h");

console.log("STATIC overflow:", JSON.stringify(overflow));
console.log("STATIC text_overlap:", JSON.stringify(overlaps));
console.log("STATIC element_overlap:", JSON.stringify(elemOverlaps));
console.log("STATIC content_bbox:", Math.round(maxX), "x", Math.round(maxY));
console.log("STATIC dangling_container:", JSON.stringify(dangling));
console.log("STATIC empty_text:", JSON.stringify(unboundText));

// 字体守卫（魏威 2026-11-24 定）：1=Virgil 手写体、5=Excalifont 也是手写风，正文一律用 2=Helvetica。
// 中文会 fallback 到小赖体（同为手写风），小字号 + 中英混排时笔画发虚。只在刻意装饰时才允许 1/5。
const HAND_FONTS = new Set([1, 5]);
const handText = scene.elements
  .filter(e => !e.isDeleted && e.type === "text" && HAND_FONTS.has(e.fontFamily))
  .map(e => ({ id: e.id, fontFamily: e.fontFamily, text: (e.text || "").slice(0, 40) }));
console.log("STATIC handwritten_font:", JSON.stringify(handText));
if (handText.length) {
  console.error(`FAIL 检测到 ${handText.length} 处手写体（fontFamily 1/5），正文一律改用 2=Helvetica。`);
  console.error("     把画图脚本里的 fontFamily 改成 2，或 T()/S() 统一取 const FONT = 2；");
  console.error("     只有刻意装饰的少量文字才允许 1/5，且不要放进正文。");
  console.error("     命中明细：" + JSON.stringify(handText, null, 1));
  process.exit(1);
}
if (overlapFails.length) {
  console.error(`FAIL 检测到 ${overlapFails.length} 处元素重叠（文字压图形 / 文字压文字 / 线穿文字 / 线穿图形）：`);
  console.error("     文字要么压在自己的容器里（此刻只有 bound text 合法），要么独立摆放；");
  console.error("     独立文字要放到图形外的空白带，别骑在图形边上；箭头改道，别横穿文字或书脊；");
  console.error("     确实要刻意叠放的（如并册视觉），在 scene.customData.overlapAllow 里写 [idA, idB] 放行。");
  console.error("     命中明细：" + JSON.stringify(overlapFails, null, 1));
  process.exit(1);
}
if (vOverflow.length) {
  console.error(`FAIL 检测到 ${vOverflow.length} 处绑定文字纵向溢出容器（Excalidraw 会截断或溢出到框外）：`);
  console.error("     把容器加高到能装下 行数 × 字号 × 1.28，或减行 / 降字号。");
  console.error("     命中明细：" + JSON.stringify(vOverflow, null, 1));
  process.exit(1);
}
// ── 对齐 / 步骤徽章检查（魏威 2026-12-21 定）──────────────────────────────
// 1) 步骤序号禁止用 ①②③…⑩ 带圈数字（丑），一律自绘 STEP 徽章（实心圆角色块 + 白色普通数字）
const CIRCLED = /[①-⑳]/;
const circled = scene.elements
  .filter(e => !e.isDeleted && e.type === "text" && CIRCLED.test(e.text || ""))
  .map(e => ({ id: e.id, text: (e.text || "").replace(/\n/g, " ").slice(0, 40) }));
console.log("STATIC circled_number:", JSON.stringify(circled));

// 2) 对齐声明（scene.customData）：
//    alignRows = [[idA, idB, ...]]  同组元素垂直中心 y 对齐（logo / STEP 徽章 / 标题首行文字）
//    alignCols = [[idA, idB, ...]]  同组元素水平中心 x 对齐（同列卡片 / 框）
//    某组可写 { ids: [...], tol: 2 } 自定义容差，默认 2px。
//    不声明就不查；STEP 徽章（customData.role === "step"）必须至少出现在一个 alignRows 组里。
const tolDefault = 2;
const rows = scene.customData?.alignRows || [];
const cols = scene.customData?.alignCols || [];
const alignIssues = [];
const alignedIds = new Set();
const checkGroup = (group, axis, kind) => {
  const ids = Array.isArray(group) ? group : group.ids;
  const tol = Array.isArray(group) ? tolDefault : (group.tol ?? tolDefault);
  const boxes = ids.map(id => { const e = byId.get(id); return e ? { id, box: elBox(e) } : { id, missing: true }; });
  const missing = boxes.filter(b => b.missing).map(b => b.id);
  if (missing.length) { alignIssues.push({ kind, axis, why: "元素不存在", missing }); return; }
  ids.forEach(id => alignedIds.add(id));
  const val = b => axis === "y" ? b.y + b.h / 2 : b.x + b.w / 2;
  const vals = boxes.map(b => val(b.box));
  const spread = Math.max(...vals) - Math.min(...vals);
  if (spread > tol) alignIssues.push({
    kind, axis, spread: +spread.toFixed(1), tol,
    items: boxes.map(b => `${b.id}:${val(b.box).toFixed(1)}`),
  });
};
rows.forEach(g => checkGroup(g, "y", "row"));
cols.forEach(g => checkGroup(g, "x", "col"));
const steps = scene.elements.filter(e => !e.isDeleted && e.customData?.role === "step").map(e => e.id);
const unalignedSteps = steps.filter(id => !alignedIds.has(id));
if (unalignedSteps.length) alignIssues.push({ kind: "step", why: "STEP 徽章没有声明进任何 alignRows 组", ids: unalignedSteps });
console.log("STATIC alignment:", JSON.stringify(alignIssues));

// ── 卡片内留白门禁（魏威 2026-12-24 定，XIA-477 第 27 轮）──────────────────────
// 病根：卡片宽写死 716，文字只到 570，文字右缘到图标之间空出 200~470px 的空白带。
// 只对挂了 customData.role === "card" 的矩形检查（日历图那些纯色格不挂，不受影响）。
//   CARD_HOLE ：卡内有图标时，文字右缘 → 图标左缘的空隙 > 48px FAIL
//   CARD_SLACK：卡内内容到卡片四边的 slack 超过 32px FAIL（左 / 右 / 上 / 下）
const CARD_HOLE_MAX = 48, CARD_SLACK_MAX = 32;
const cardIssues = [];
for (const card of liveEls) {
  if (card.type !== "rectangle" || card.customData?.role !== "card") continue;
  const cb = elBox(card);
  const inner = liveEls.filter(e => e !== card && e.id !== "t_" + card.id && contains(cb, elBox(e)));
  const texts = inner.filter(e => e.type === "text").map(e => elBox(e));
  const images = inner.filter(e => e.type === "image").map(e => elBox(e));
  if (!texts.length) { cardIssues.push({ id: card.id, why: "卡内没有任何文字" }); continue; }
  const tL = Math.min(...texts.map(b => b.x)), tR = Math.max(...texts.map(b => b.x + b.w));
  const tT = Math.min(...texts.map(b => b.y)), tB = Math.max(...texts.map(b => b.y + b.h));
  const allL = Math.min(tL, ...images.map(b => b.x)), allR = Math.max(tR, ...images.map(b => b.x + b.w));
  const allT = Math.min(tT, ...images.map(b => b.y)), allB = Math.max(tB, ...images.map(b => b.y + b.h));
  if (images.length) {
    const iconL = Math.min(...images.map(b => b.x));
    const hole = iconL - tR;
    if (hole > CARD_HOLE_MAX) cardIssues.push({ id: card.id, kind: "CARD_HOLE", hole: Math.round(hole), max: CARD_HOLE_MAX });
  }
  const slack = {
    left: Math.round(allL - cb.x), right: Math.round(cb.x + cb.w - allR),
    top: Math.round(allT - cb.y), bottom: Math.round(cb.y + cb.h - allB),
  };
  for (const [side, v] of Object.entries(slack)) {
    if (v > CARD_SLACK_MAX) cardIssues.push({ id: card.id, kind: "CARD_SLACK", side, slack: v, max: CARD_SLACK_MAX });
  }
}
console.log("STATIC card_whitespace:", JSON.stringify(cardIssues));
// ── 卡片右侧图标列对齐门禁（魏威 2026-12-24 第 29 轮定）──────────────────────
// 病根：卡片宽按文字实测逐行自适应（ragged right），图标贴在每张卡自己的右内边距上，
// 于是 icon 的 x 逐行飘开（r58：524 / 676 / 508 / 703），视觉上不整齐。
// 口径：卡片右侧图标必须收进同一竖列——同图所有 role=card 卡片内 image 的水平中心 x 极差 > 2px FAIL。
// 修复：卡片等宽到全图最长文字（或给图标留固定右列），图标 x = CARD_X + cardW - CARD_PAD_R - ICON_S。
const CARD_ICON_COL_TOL = 2;
const iconColIssues = [];
{ const ic = [];
  for (const card of liveEls) {
    if (card.type !== "rectangle" || card.customData?.role !== "card") continue;
    const cb = elBox(card);
    for (const e of liveEls) {
      if (e.type !== "image" || e === card) continue;
      if (contains(cb, elBox(e))) { const b = elBox(e); ic.push(`${card.id}:${e.id}:${(b.x + b.w / 2).toFixed(1)}`); }
    }
  }
  if (ic.length > 1) {
    const xs = ic.map(s => +s.split(":").pop());
    const spread = Math.max(...xs) - Math.min(...xs);
    if (spread > CARD_ICON_COL_TOL) iconColIssues.push({ kind: "CARD_ICON_COL", spread: +spread.toFixed(1), tol: CARD_ICON_COL_TOL, items: ic });
  }
}
console.log("STATIC card_icon_col:", JSON.stringify(iconColIssues));


if (circled.length) {
  console.error(`FAIL 检测到 ${circled.length} 处带圈数字（①②③…⑩）：图上禁用，步骤序号改用自绘 STEP 徽章（实心圆角色块 + 白色普通数字）。`);
  console.error("     命中明细：" + JSON.stringify(circled, null, 1));
  process.exit(1);
}
if (alignIssues.length) {
  console.error(`FAIL 检测到 ${alignIssues.length} 处对齐问题（魏威 2026-12-21：图上不允许有没对齐的地方）：`);
  console.error("     同一行的 logo / 步骤徽章 / 标题首行文字垂直中心 y 必须一致（alignRows）；");
  console.error("     同列卡片 / 框的水平中心 x 必须一致（alignCols）；STEP 徽章必须写进某个 alignRows 组。");
  console.error("     坐标先算再摆：文字 y = cy - 字号*1.28/2，STEP 徽章 y = cy - 边长/2，图标 y = cy - size/2。");
  console.error("     命中明细：" + JSON.stringify(alignIssues, null, 1));
  process.exit(1);
}

if (cardIssues.length) {
  console.error(`FAIL 检测到 ${cardIssues.length} 处卡片内留白过大（卡片宽写死、文字没撑满）：`);
  console.error("     卡片宽按最长一行文字实测自适应：CARD_W = ceil(CARD_PAD_L + maxTextW + TEXT_GAP + ICON_S + CARD_PAD_R)；");
  console.error("     图标贴文字右侧 20px，不要用固定 CARD_W 把图标推到最右边；文字也不要写超长。");
  console.error("     命中明细：" + JSON.stringify(cardIssues, null, 1));
  process.exit(1);
}
if (iconColIssues.length) {
  console.error("FAIL 卡片右侧图标没有收进同一竖列（魏威 2026-12-24 第 29 轮：右侧 icon 要垂直对齐）：");
  console.error("     卡片改成等宽：cardW 取全图最长文字实测值（ceil(CARD_PAD_L + maxTextW + TEXT_GAP + ICON_S + CARD_PAD_R)），");
  console.error("     图标 x = CARD_X + cardW - CARD_PAD_R - ICON_S，所以所有行 icon 共用一条 x 列；");
  console.error("     同时把每行文案写到接近等长（差 <= 48px），否则 CARD_HOLE 会拦。");
  console.error("     命中明细：" + JSON.stringify(iconColIssues, null, 1));
  process.exit(1);
}
const shapeWarns = elemOverlaps.filter(o => o.kind === "SHAPE_OVER_SHAPE");
if (shapeWarns.length) console.log(`WARN ${shapeWarns.length} 处图形互压（多数是刻意叠放；不想要就在 overlapAllow 里列出来或改布局）`);
if (overflow.length) console.log("WARN 有绑定文字横向超出容器宽度，Excalidraw 会截断或溢出");
if (overlaps.length) console.log("WARN 有文字互相压字，检查是不是容器居中文字叠了独立文字");

// --static-only：静态段跑完就收工，不起浏览器。
// render.mjs 出图前用这个模式当硬门禁（浏览器段留给独立的 check 跑）。
if (staticOnly) process.exit(0);

// ── ② 图标留白 + 分区墨迹检查（都要浏览器）────────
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

  // ── 图标留白守卫（魏威 2026-11-25 / XIA-443 定）──
  // 贴边根因：round-icons.py 早先用 ImageOps.fit 把 logo 铺满整块画布，glyph 类（deepseek
  // 这种只有中间一个标记的）被放大到四边贴死，圆角一裁还切掉笔画出头，看着局促。
  // 现在：glyph 类内容缩到画布 74%（四周留 ~13%），plate 类满幅色板保持铺满。
  // 这里对场景里每个嵌入图片实测 alpha 边距，glyph 类不足 MIN_MARGIN 直接 fail。
  const MIN_MARGIN = 0.08;
  const skipIcons = new Set(scene.customData?.iconPaddingSkip || []);
  const iconReport = await page.evaluate(async (files, skip, minMargin) => {
    const out = [];
    for (const [fileId, f] of Object.entries(files || {})) {
      const img = new Image();
      img.src = f.dataURL;
      try { await img.decode(); } catch { out.push({ fileId, error: "decode failed" }); continue; }
      const w = img.naturalWidth, h = img.naturalHeight;
      const cv = document.createElement("canvas");
      cv.width = w; cv.height = h;
      const ctx = cv.getContext("2d");
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, w, h).data;
      const at = (x, y) => data[(y * w + x) * 4 + 3];
      // 剥掉贴边外描边：描边正好画在圆角边界上，所以只统计「内缩 pad 的圆角矩形」内部，
      // 单纯内缩矩形不够——圆角拐弯处的描边会斜插到内缩矩形的角里，量出来留白只剩 2%。
      const pad = Math.max(4, Math.round(w * 0.025));
      const R = Math.max(1, Math.round(w * 0.22));
      const inside = (x, y) => {
        const x0 = pad, y0 = pad, x1 = w - 1 - pad, y1 = h - 1 - pad;
        if (x < x0 || x > x1 || y < y0 || y > y1) return false;
        const r = Math.max(0, R - pad);
        if (!r) return true;
        const cx = Math.min(Math.max(x, x0 + r), x1 - r);
        const cy = Math.min(Math.max(y, y0 + r), y1 - r);
        return (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
      };
      let minX = w, minY = h, maxX = -1, maxY = -1, opaque = 0, total = 0;
      for (let y = pad; y < h - pad; y++) {
        for (let x = pad; x < w - pad; x++) {
          if (!inside(x, y)) continue;
          total++;
          if (at(x, y) >= 128) { opaque++; if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
        }
      }
      const coverage = total ? opaque / total : 0;
      const kind = coverage >= 0.85 ? "plate" : "glyph";
      // plate 类满幅色板本来就该铺到边，不参与留白判定，避免「色板看着像内容贴边」的误报
      // 空图（maxX < 0，整张全透明）曾经算出 margin=1 被放行，等于「没画出来也算合格」，
      // 这里单独判空：空图直接 bad，让 check.mjs 退出 1（XIA-627）。
      const empty = maxX < 0;
      const margin = empty ? 1 : Math.min(minX - pad, minY - pad, w - 1 - pad - maxX, h - 1 - pad - maxY) / w;
      out.push({
        fileId, size: `${w}x${h}`, kind, coverage: Number(coverage.toFixed(3)),
        margin: Number(Math.max(0, margin).toFixed(3)),
        empty: empty || undefined,
        skipped: skip.includes(fileId),
        bad: empty || (kind === "glyph" && margin < minMargin && !skip.includes(fileId)),
      });
    }
    return out;
  }, scene.files || {}, [...skipIcons], MIN_MARGIN);
  const badIcons = iconReport.filter(r => r.bad || r.error);
  console.log("STATIC icon_padding:", JSON.stringify(iconReport));
  if (badIcons.length) {
    console.error(`FAIL ${badIcons.length} 张图标不合格（空图，或 glyph 类四周留白 <${Math.round(MIN_MARGIN * 100)}%）：`);
    console.error("     空图说明图片本身没画出来（全透明），换源重新取图标；");
    console.error("     留白不足跑 python3 scripts/round-icons.py --force 重生成圆角缓存，glyph 类会自动缩到画布 74% 居中；");
    console.error("     场景里 IMG() 要读 icons-rounded/ 的缓存，别直接读 WW-Icon 原图（IMG_RAW 例外，需显式跳过）；");
    console.error("     命中明细：" + JSON.stringify(badIcons, null, 1));
    await browser.close();
    server.close();
    process.exit(1);
  }

  if (!regions.length) { await browser.close(); server.close(); process.exit(0); }
  const res = await page.evaluate(async (json, regs) => {
    await document.fonts.ready;
    return await window.analyze(json, regs);
  }, sceneJson, regions);
  console.log("CANVAS", res.canvas.join("x"));
  for (const r of res.regions) {
    // ink = 该区域内非白像素占比。空白区 ≈ 0；只有文字 ≈ 0.02~0.15；填充块或图片更高
    const flag = r.ink < 0 ? "OUT_OF_CANVAS" : r.ink < 0.002 ? "SUSPECT_BLANK" : "ok";
    console.log(`${flag.padEnd(14)} ${r.name.padEnd(20)} ink=${r.ink}  px=${r.px.join("x")}`);
  }
} finally {
  await browser.close();
  server.close();
}

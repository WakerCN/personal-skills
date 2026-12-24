// Excalidraw 场景生成骨架 · 竖版时间线（窄版）—— 2026-12-23 魏威定（XIA-477 第 13 轮）
// 适用：事件按时间推进的图（时间线、进展回顾、多方接力）。
// 禁止横排大长条（1600 宽底板 + 一排并排卡片），那版被反馈「太丑了、宽度太大了」。
// 产出 out/scene.json，配合 render/render.mjs 与 render/check.mjs 使用。
import fs from "node:fs";
import path from "node:path";

const ICONS = "/Users/starone/Desktop/图片素材/WW-Icon"; // 真实产品 logo 仓库
const ROUNDED_ICONS = "/Users/starone/.cc-switch/skills/ww-excalidraw/scripts/icons-rounded"; // 圆角缓存（绝对路径，脚本拷到任意目录都能取到）
let seed = 18600;
const els = [];
const files = {};
const now = Date.now();

const HAN = /[　-〿一-鿿＀-￯]/;
const tw = (str, fs) => { let w = 0; for (const ch of str) w += HAN.test(ch) ? fs : fs * 0.56; return w; };
const fh = (str, fs) => str.split("\n").length * fs * 1.28;
const FONT = 2; // 正文字统一 Helvetica，禁手绘体（魏威 2026-11-24 定）

function base(id, type, x, y, w, h, o = {}) {
  return Object.assign({
    id, type, x, y, width: w, height: h, angle: 0,
    strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid",
    strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100,
    groupIds: [], frameId: null, roundness: null, seed: seed++, version: 1,
    versionNonce: seed++, isDeleted: false, boundElements: null, updated: now, link: null,
  }, o);
}

function T(id, x, y, str, fs, color = "#1e1e1e", o = {}) {
  const e = base(id, "text", x, y, tw(str, fs), fh(str, fs), Object.assign({
    text: str, originalText: str, fontSize: fs, fontFamily: FONT,
    textAlign: "left", verticalAlign: "top", containerId: null,
    autoResize: true, lineHeight: 1.28, strokeColor: color,
  }, o));
  els.push(e); return e;
}

function S(id, type, x, y, w, h, label, o = {}) {
  const { fs = 20, color = "#1e1e1e", ...shapeOpts } = o;
  const tid = "t_" + id;
  const sh = base(id, type, x, y, w, h, Object.assign(
    { roundness: type === "rectangle" ? { type: 3 } : null }, shapeOpts));
  sh.boundElements = label ? [{ id: tid, type: "text" }] : null;
  els.push(sh);
  if (label) {
    const lh = fh(label, fs);
    els.push(base(tid, "text", x + 8, y + (h - lh) / 2, Math.max(20, w - 16), lh, {
      text: label, originalText: label, fontSize: fs, fontFamily: FONT,
      textAlign: "center", verticalAlign: "middle", containerId: id,
      autoResize: true, lineHeight: 1.28, strokeColor: color,
    }));
  }
  return sh;
}

function LN(id, x, y, pts, o = {}) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const e = base(id, "line", x, y, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Object.assign({
    points: pts, lastCommittedPoint: null, startBinding: null, endBinding: null,
    startArrowhead: null, endArrowhead: null,
  }, o));
  els.push(e); return e;
}

function IMG(id, x, y, size, file, name) {
  const stem = file.replace(/\.png$/i, "");
  const rounded = path.join(ROUNDED_ICONS, `${stem}@256.png`);
  const src = fs.existsSync(rounded) ? rounded : path.join(ICONS, file);
  if (!fs.existsSync(rounded)) console.warn(`[IMG] 无圆角缓存：${stem} → 先跑 round-icons.py`);
  const buf = fs.readFileSync(src);
  const fileId = "file_" + name;
  files[fileId] = { id: fileId, mimeType: "image/png",
    dataURL: "data:image/png;base64," + buf.toString("base64"), created: now, lastRetrieved: now };
  const e = base(id, "image", x, y, size, size, {
    strokeColor: "transparent", backgroundColor: "transparent", strokeWidth: 1,
    roughness: 0, roundness: null, status: "saved", fileId, scale: [1, 1],
  });
  els.push(e); return e;
}

const GREY = "#868e96", DARK = "#343a40";

// ── 版式常量（窄版，2026-12-24 迭代 32 收紧留白：左基线贴 EDGE_X，卡片宽按文字实测自适应）──
const EDGE_X = 24;                       // 标题 / 副标题 / 页脚 左基线（导出自带 24 padding）
const TIME_RIGHT = EDGE_X + 52;          // 时间标签右边缘（右对齐到这条线）
const BADGE = 36, SPINE_X = TIME_RIGHT + 10 + BADGE / 2; // 主轴 = 时间标签右侧 10 + 徽章中心
const CARD_X = SPINE_X + BADGE / 2 + 10; // 卡片左缘（= 徽章右缘 + 10）
const CARD_PAD_L = 20, TEXT_GAP = 20, ICON_S = 44, CARD_PAD_R = 14;
const CARD_H = 88, ROW_STEP = 112;

// ── 标题（左对齐，贴 EDGE_X）──
T("t_title", EDGE_X, 24, "12-23 时间线：一句话说清这轮结果", 24);
T("t_sub", EDGE_X, 64, "XIA-xxx · 需求名【MERCHANT-xxxx】", 13, GREY);

// ── 事件：按时间升序。每步一行要点 l1 + 一行补充 l2；icon 为 WW-Icon / icons-rounded 里的 stem ──
const rows = [
  { t: "13:47", bg: "#fff5f5", st: "#e03131", icon: "钉钉", l1: "谁：发生了什么", l2: "补充：结果 / 单号 / 数字" },
  { t: "14:31", bg: "#fff9db", st: "#f08c00", icon: "语雀", l1: "谁：做了什么", l2: "补充：结果 / 单号 / 数字" },
  { t: "16:07", bg: "#ebfbee", st: "#2f9e44", icon: "edge", l1: "复验 / 上线结果", l2: "补充：结果 / 单号 / 数字" },
];

const ROW_Y0 = 128;
const cyOf = (i) => ROW_Y0 + i * ROW_STEP + CARD_H / 2;
// 每行文字宽实测，卡片全图等宽（取最长一行）→ 右侧图标收进同一条 x 列（魏威 2026-12-24 第 29 轮）
const maxTextW = Math.max(...rows.map(r => Math.max(tw(r.l1, 19), tw(r.l2, 15))));
const CARD_W = Math.ceil(CARD_PAD_L + maxTextW + TEXT_GAP + ICON_S + CARD_PAD_R);
rows.forEach(r => {
  r.cardW = CARD_W;
  r.textW = Math.max(tw(r.l1, 19), tw(r.l2, 15));
});
console.log("cardW", CARD_W, "textW", rows.map(r => Math.round(r.textW)).join("/"),
  "图标列 x", CARD_X + CARD_W - CARD_PAD_R - ICON_S);

// 主轴：分段画在徽章之间，不穿徽章（整根贯穿会 STROKE_THROUGH_SHAPE FAIL）
for (let i = 0; i < rows.length - 1; i++) {
  const y1 = cyOf(i) + BADGE / 2 + 4;
  const y2 = cyOf(i + 1) - BADGE / 2 - 4;
  LN(`spine${i}`, SPINE_X, y1, [[0, 0], [0, y2 - y1]], { strokeColor: "#ced4da", strokeWidth: 4, roughness: 0 });
}

const alignRows = [];
const alignCols = [[]]; // 第 1 组：所有行右侧图标，必须同一条 x 列
rows.forEach((r, i) => {
  const y = ROW_Y0 + i * ROW_STEP;
  const cy = y + CARD_H / 2;
  // 时间标签（右对齐到 TIME_RIGHT，垂直居中）
  T(`t_time${i}`, TIME_RIGHT - tw(r.t, 17), cy - 17 * 1.28 / 2, r.t, 17, DARK);
  // STEP 徽章（实心色块 + 白色数字；customData.role=step 必须进 alignRows）
  const b = S(`badge${i}`, "rectangle", SPINE_X - BADGE / 2, cy - BADGE / 2, BADGE, BADGE, String(i + 1), {
    fs: 16, color: "#ffffff", backgroundColor: r.st, strokeColor: r.st, roundness: { type: 3 },
  });
  b.customData = { role: "step" };
  // 卡片（挂 role:card，check.mjs 会验卡内留白）
  const card = S(`card${i}`, "rectangle", CARD_X, y, r.cardW, CARD_H, "", { backgroundColor: r.bg, strokeColor: r.st, strokeWidth: 2 });
  card.customData = { role: "card" };
  // 卡内左对齐文字（独立文字，完全落在卡片内）
  T(`t_l1_${i}`, CARD_X + CARD_PAD_L, y + 15, r.l1, 19, "#212529");
  T(`t_l2_${i}`, CARD_X + CARD_PAD_L, y + 50, r.l2, 15, "#495057");
  // 图标（卡内右侧，紧贴文字右侧 TEXT_GAP，垂直居中）
  IMG(`i_${i}`, CARD_X + r.cardW - CARD_PAD_R - ICON_S, cy - ICON_S / 2, ICON_S, r.icon + ".png", r.icon);
  alignRows.push([`badge${i}`, `t_time${i}`, `i_${i}`]);
  alignCols[0].push(`i_${i}`);
});

// ── 页脚 ──
T("t_foot", EDGE_X, ROW_Y0 + rows.length * ROW_STEP + 4, "分支 @ 提交 · 构建号 · 日期", 13, GREY);

fs.mkdirSync("out", { recursive: true });
fs.writeFileSync("out/scene.json", JSON.stringify({
  type: "excalidraw", version: 2, source: "ww-excalidraw",
  elements: els, files,
  appState: { viewBackgroundColor: "#ffffff", gridSize: null },
  customData: { alignRows, alignCols },
}, null, 1));

const RW = Math.max(...rows.map(r => CARD_X + r.cardW - EDGE_X), 600);
fs.writeFileSync("out/regions.json", JSON.stringify([
  { name: "title", x: EDGE_X, y: 18, w: RW, h: 70 },
  ...rows.map((r, i) => ({ name: `row${i}`, x: EDGE_X, y: ROW_Y0 + i * ROW_STEP, w: RW, h: CARD_H })),
  { name: "foot", x: EDGE_X, y: ROW_Y0 + rows.length * ROW_STEP, w: RW, h: 30 },
], null, 1));

console.log("elements:", els.length, "files:", Object.keys(files).length);

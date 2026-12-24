// Excalidraw 场景生成骨架 —— 复制这个文件改内容，别从零写 JSON。
// 产出 out/scene.json，配合 render/render.mjs 与 render/check.mjs 使用。
import fs from "node:fs";
import path from "node:path";

const ICONS = "/Users/starone/Desktop/图片素材/WW-Icon"; // 真实产品 logo 仓库
const ROUNDED_ICONS = path.join(path.dirname(new URL(import.meta.url).pathname), "icons-rounded"); // 圆角缓存
let seed = 1000;
const els = [];
const files = {};
const now = Date.now();

const HAN = /[　-〿一-鿿＀-￯]/;
const tw = (str, fs) => { let w = 0; for (const ch of str) w += HAN.test(ch) ? fs : fs * 0.56; return w; };
const fh = (str, fs) => str.split("\n").length * fs * 1.28;

// 字体（魏威 2026-11-24 定）：正文字统一用 Helvetica（=2），不要手绘风 Virgil（=1）。
// 手写体在小字号和 CJK 混排下笔画发虚，读起来吃力。只有刻意的装饰性标语才用 FONT_HAND。
const FONT = 2;      // Helvetica / 系统无衬线，正文字体
const FONT_HAND = 1; // Virgil 手绘体，仅装饰

function base(id, type, x, y, w, h, o = {}) {
  return Object.assign({
    id, type, x, y, width: w, height: h, angle: 0,
    strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid",
    strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100,
    groupIds: [], frameId: null, roundness: null, seed: seed++, version: 1,
    versionNonce: seed++, isDeleted: false, boundElements: null, updated: now, link: null,
  }, o);
}

// 独立文字：x 是左边缘
function T(id, x, y, str, fs, color = "#1e1e1e", o = {}) {
  const e = base(id, "text", x, y, tw(str, fs), fh(str, fs), Object.assign({
    text: str, originalText: str, fontSize: fs, fontFamily: FONT,
    textAlign: "left", verticalAlign: "top", containerId: null,
    autoResize: true, lineHeight: 1.28, strokeColor: color,
  }, o));
  els.push(e); return e;
}

// 右对齐文字：传右边缘坐标，自动按估算宽度左移（用于「右侧结论 / 梯队标注」这类贴右边的内容）
const TR = (id, rightX, y, str, fs, color = "#1e1e1e") => T(id, rightX - tw(str, fs), y, str, fs, color);
// 居中文字：传中心 x，自动按估算宽度左移（用于卡片里 icon 下方的居中阶段名等）
const TC = (id, cx, y, str, fs, color = "#1e1e1e") => T(id, cx - tw(str, fs) / 2, y, str, fs, color);

// 形状 + 容器绑定文字（绝不要用 label 属性）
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

function AR(id, x, y, pts, o = {}) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const e = base(id, "arrow", x, y, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Object.assign({
    points: pts, lastCommittedPoint: null, startBinding: null, endBinding: null,
    startArrowhead: null, endArrowhead: "arrow",
  }, o));
  els.push(e); return e;
}

function LN(id, x, y, pts, o = {}) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const e = base(id, "line", x, y, Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys), Object.assign({
    points: pts, lastCommittedPoint: null, startBinding: null, endBinding: null,
    startArrowhead: null, endArrowhead: null,
  }, o));
  els.push(e); return e;
}

// 嵌入真实 logo（语义素材的重点在这）
// 一律走圆角化缓存：Excalidraw image 元素没有 roundness，圆角只能在 PNG 侧做。
// 缓存由 scripts/round-icons.py 生成；WW-Icon 新增 logo 后先跑一次：
//   python3 ~/.cc-switch/skills/ww-excalidraw/scripts/round-icons.py
const ICON_SIZE = 256;
function IMG(id, x, y, size, file, name) {
  const stem = file.replace(/\.png$/i, "");
  const rounded = path.join(ROUNDED_ICONS, `${stem}@${ICON_SIZE}.png`);
  const src = fs.existsSync(rounded) ? rounded : path.join(ICONS, file); // 没缓存就退回原图并告警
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
// 原始方角版，只在刻意做「改前 / 改后」对照时用
function IMG_RAW(id, x, y, size, file, name) {
  const buf = fs.readFileSync(path.join(ICONS, file));
  const fileId = "file_" + name;
  files[fileId] = { id: fileId, mimeType: "image/png",
    dataURL: "data:image/png;base64," + buf.toString("base64"), created: now, lastRetrieved: now };
  const e = base(id, "image", x, y, size, size, {
    strokeColor: "transparent", backgroundColor: "transparent", strokeWidth: 1,
    roughness: 0, roundness: null, status: "saved", fileId, scale: [1, 1],
  });
  els.push(e); return e;
}

// 文字徽标：官方图标取不到时的兜底（魏威 2026-12-13 / XIA-627 定）。
// 虚线圆角框 + 品牌名居中。这里只放文字，不画任何手绘形象——
// 用 Excalidraw 自带的图形凑一个「像 GitHub 的猫」属于冒充官方 logo，明确禁止。
function BADGE(id, x, y, size, name, o = {}) {
  const color = o.color || "#868e96";
  const tid = "t_" + id;
  const sh = base(id, "rectangle", x, y, size, size, {
    strokeColor: color, backgroundColor: "transparent", strokeStyle: "dashed",
    strokeWidth: 2, roughness: 0, roundness: { type: 3 },
  });
  sh.boundElements = [{ id: tid, type: "text" }];
  els.push(sh);
  const fs = Math.max(10, Math.min(18, (size * 0.82) / Math.max(1, tw(name, 1))));
  const lh = fh(name, fs);
  els.push(base(tid, "text", x + 4, y + (size - lh) / 2, size - 8, lh, {
    text: name, originalText: name, fontSize: fs, fontFamily: FONT,
    textAlign: "center", verticalAlign: "middle", containerId: id,
    autoResize: true, lineHeight: 1.28, strokeColor: color,
  }));
  return sh;
}

// 文字胶囊：没有官方图标的平台 / 工具用（魏威 2026-12-17）。
// 虚线圆角框 + 品牌名，宽按文字自适应。禁止拿同名近似图标顶替（GitHub Copilot ≠ Pilot 平台），
// 更禁止用 Excalidraw 图形拼一个「看着像」的标记冒充 logo。
function PILL(id, x, y, name, o = {}) {
  const fs = o.fs || 13, h = o.h || 30;
  const w = o.w || Math.ceil(tw(name, fs)) + 20;
  const color = o.color || "#868e96";
  const tid = "t_" + id;
  const sh = base(id, "rectangle", x, y, w, h, {
    strokeColor: color, backgroundColor: "transparent", strokeStyle: "dashed",
    strokeWidth: 2, roughness: 0, roundness: { type: 3 },
  });
  sh.boundElements = [{ id: tid, type: "text" }];
  els.push(sh);
  const lh = fh(name, fs);
  els.push(base(tid, "text", x + 4, y + (h - lh) / 2, w - 8, lh, {
    text: name, originalText: name, fontSize: fs, fontFamily: FONT,
    textAlign: "center", verticalAlign: "middle", containerId: id,
    autoResize: true, lineHeight: 1.28, strokeColor: color,
  }));
  return sh;
}

// 步骤徽章（魏威 2026-12-21 定）：图上禁用 ①②③ 带圈数字，改自绘步骤图标——
// 实心圆角方块 + 白色普通数字，居中绑定在方块里。
// 对齐：徽章与同一行的 logo / 标题首行共用中心线 cy，y = cy - 40/2。
// 用了 STEP 就把它写进 scene.customData.alignRows，check.mjs 会校验（见 SKILL.md 硬要求 7/8）。
function STEP(id, x, y, n, color) {
  return S(id, "rectangle", x, y, 40, 40, String(n), {
    fs: 20, color: "#ffffff", backgroundColor: color, strokeColor: color,
    roughness: 0, strokeWidth: 1, customData: { role: "step" },
  });
}

// 语义符号：红叉 / 绿勾
function CROSS(id, x, y, w, h, color = "#e03131") {
  LN(id + "_a", x, y, [[0, 0], [w, h]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
  LN(id + "_b", x + w, y, [[0, 0], [-w, h]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
}
function CHECK(id, x, y, w, h, color = "#2f9e44") {
  LN(id, x, y, [[0, h * 0.55], [w * 0.34, h], [w, 0]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
}

// ────────── 在这里放你的画面 ──────────
const W = 1720, H = 700;
const GREY = "#757575", DARK = "#343a40", MUTED = "#868e96";

T("t_title", 60, 38, "标题：一句话说清这轮做了什么", 34);
T("t_sub", 62, 88, "副标题：用什么比喻让人一眼看懂", 18, GREY);

// 示例：真实 logo + 红叉绿勾，而不是一排卡片
IMG("img_a", 90, 160, 72, "mirage.png", "mirage");
T("t_a", 180, 160, "Mirage", 24);
T("t_a2", 180, 196, "代理池 · 多 key 容灾", 16, GREY);

CROSS("x_bad", 92, 300, 150, 40);
AR("a1", 260, 320, [[0, 0], [60, 0]], { strokeColor: MUTED });
S("ok", "rectangle", 340, 300, 220, 44, "这样是对的", { fs: 18, backgroundColor: "#b2f2bb", strokeColor: "#2f9e44", roughness: 0 });
CHECK("ck1", 580, 310, 18, 22);

fs.mkdirSync("out", { recursive: true });
fs.writeFileSync("out/scene.json", JSON.stringify({
  type: "excalidraw", version: 2, source: "ww-excalidraw",
  elements: els, files,
  // 对齐声明（魏威 2026-12-21，硬要求 8）：check.mjs 校验同组垂直中心 y / 水平中心 x，不齐 FAIL。
  // 画了 STEP 徽章必须把 [logo, step, 标题首行] 写进某个 alignRows 组；同列卡片/框写进 alignCols。
  // 示例（按你的 id 改）：
  // customData: { alignRows: [["img_a", "st_a", "t_a"]], alignCols: [["box1", "box2"]] },
  appState: { viewBackgroundColor: "#ffffff", gridSize: null },
}, null, 1));
console.log("elements:", els.length, "files:", Object.keys(files).length, "canvas:", W, "x", H);

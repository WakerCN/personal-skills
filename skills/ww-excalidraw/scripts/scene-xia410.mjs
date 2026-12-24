import fs from "node:fs";
import path from "node:path";

const ICONS = "/Users/starone/Desktop/图片素材/WW-Icon";
let seed = 1000;
const els = [];
const files = {};
const now = Date.now();

const HAN = /[　-〿一-鿿＀-￯]/;
function tw(str, fs) { let w = 0; for (const ch of str) w += HAN.test(ch) ? fs : fs * 0.56; return w; }
function lines(str) { return str.split("\n"); }
function fh(str, fs) { return lines(str).length * fs * 1.28; }

// 字体（魏威 2026-11-24 定）：正文统一 Helvetica（=2），不用手绘风 Virgil（=1）。
// 手写体在小字号 + CJK 混排下笔画发虚，读起来吃力。
const FONT = 2;

function base(id, type, x, y, w, h, o = {}) {
  return Object.assign({
    id, type, x, y, width: w, height: h, angle: 0,
    strokeColor: "#1e1e1e", backgroundColor: "transparent", fillStyle: "solid",
    strokeWidth: 2, strokeStyle: "solid", roughness: 1, opacity: 100,
    groupIds: [], frameId: null, roundness: null, seed: seed++, version: 1,
    versionNonce: seed++, isDeleted: false, boundElements: null, updated: now, link: null,
  }, o);
}

// 独立文字（左上角为 x）
function T(id, x, y, str, fs, color = "#1e1e1e", o = {}) {
  const w = tw(str, fs), h = fh(str, fs);
  const e = base(id, "text", x, y, w, h, Object.assign({
    text: str, originalText: str, fontSize: fs, fontFamily: FONT,
    textAlign: "left", verticalAlign: "top", containerId: null, autoResize: true,
    lineHeight: 1.28, strokeColor: color,
  }, o));
  els.push(e); return e;
}

// 形状 + 绑定文字
function S(id, type, x, y, w, h, label, o = {}) {
  const { fs = 20, color = "#1e1e1e", lx, ...shapeOpts } = o;
  const tid = "t_" + id;
  const sh = base(id, type, x, y, w, h, Object.assign({
    roundness: type === "rectangle" ? { type: 3 } : null,
  }, shapeOpts));
  sh.boundElements = label ? [{ id: tid, type: "text" }] : null;
  els.push(sh);
  if (label) {
    const lw = Math.max(20, w - 16), lh = fh(label, fs);
    const te = base(tid, "text", x + 8, y + (h - lh) / 2, lw, lh, {
      text: label, originalText: label, fontSize: fs, fontFamily: FONT,
      textAlign: "center", verticalAlign: "middle", containerId: id, autoResize: true,
      lineHeight: 1.28, strokeColor: color,
    });
    els.push(te);
  }
  return sh;
}

function AR(id, x, y, pts, o = {}) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const e = base(id, "arrow", x, y, w, h, Object.assign({
    points: pts, lastCommittedPoint: null, startBinding: null, endBinding: null,
    startArrowhead: null, endArrowhead: "arrow",
  }, o));
  els.push(e); return e;
}

function LN(id, x, y, pts, o = {}) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const e = base(id, "line", x, y, w, h, Object.assign({
    points: pts, lastCommittedPoint: null, startBinding: null, endBinding: null,
    startArrowhead: null, endArrowhead: null,
  }, o));
  els.push(e); return e;
}

function IMG(id, x, y, size, file, name) {
  const buf = fs.readFileSync(path.join(ICONS, file));
  const fileId = "file_" + name;
  files[fileId] = {
    id: fileId, mimeType: "image/png", dataURL: "data:image/png;base64," + buf.toString("base64"),
    created: now, lastRetrieved: now,
  };
  const e = base(id, "image", x, y, size, size, {
    strokeColor: "transparent", backgroundColor: "transparent", strokeWidth: 1,
    roughness: 0, roundness: null, status: "saved", fileId, scale: [1, 1],
  });
  els.push(e); return e;
}

function CROSS(id, x, y, w, h, color = "#e03131") {
  LN(id + "_a", x, y, [[0, 0], [w, h]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
  LN(id + "_b", x + w, y, [[0, 0], [-w, h]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
}
function CHECK(id, x, y, w, h, color = "#2f9e44") {
  LN(id, x, y, [[0, h * 0.55], [w * 0.34, h], [w, 0]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
}

// ───────────── 画布 ─────────────
const W = 1720, H = 1070;
const GREY = "#757575", DARK = "#343a40", MUTED = "#868e96";

// 标题
T("t_title", 60, 38, "XIA-410 · cc-switch 供应商面板整理", 34, "#1e1e1e");
T("t_sub", 62, 88, "把供应商面板当成一块配电盘：左边进电，中间分流，右边三个出口各挂真实身份牌", 18, GREY);

// 分区底板
els.push(base("zone_top", "rectangle", 40, 140, W - 80, 510, {
  backgroundColor: "#f8f9fa", strokeColor: "#dee2e6", strokeWidth: 1, roughness: 0, roundness: { type: 3 },
}));
T("t_zonetop", 64, 158, "一 · 一次请求怎么走", 20, "#495057");

els.push(base("zone_bot", "rectangle", 40, 680, W - 80, 320, {
  backgroundColor: "#f8f9fa", strokeColor: "#dee2e6", strokeWidth: 1, roughness: 0, roundness: { type: 3 },
}));
T("t_zonebot", 64, 696, "二 · 这一轮动过的四处", 20, "#495057");

// ── 调用方
S("n_client", "rectangle", 90, 300, 210, 150, "Claude Code\nKiro · Codex", {
  fs: 21, backgroundColor: "#a5d8ff", strokeColor: "#1971c2",
});
T("t_client_sub", 90, 462, "本机所有 agent 的请求", 15, GREY);

// ── 本地代理
S("n_proxy", "rectangle", 400, 268, 300, 214, "cc-switch", {
  fs: 28, backgroundColor: "#d0bfff", strokeColor: "#7048e8", strokeWidth: 2,
});
T("t_proxy1", 452, 380, "本地代理  :15721", 18, "#5f3dc4");
T("t_proxy2", 430, 414, "一个入口 · 按 provider 分流", 16, "#5f3dc4");
T("t_proxy3", 462, 440, "唯一常驻，不许乱杀", 15, "#5f3dc4");

// 调用方 → 代理
AR("a_in", 300, 375, [[0, 0], [100, 0]], { strokeColor: "#1971c2", strokeWidth: 2 });

// 代理由此分出三条出口
AR("a_mirage", 700, 330, [[0, 0], [90, -8], [200, -105]], { strokeColor: "#5f3dc4" });
AR("a_cc", 700, 375, [[0, 0], [200, 0]], { strokeColor: "#5f3dc4" });
AR("a_jarvis", 700, 420, [[0, 0], [90, 8], [200, 105]], { strokeColor: "#5f3dc4" });

// ── 出口 1：Mirage
IMG("img_mirage", 918, 232, 72, "mirage.png", "mirage");
T("t_mirage", 1008, 226, "Mirage", 24, "#1e1e1e");
T("t_mirage2", 1008, 262, "代理池 · 多 key 容灾", 16, GREY);
T("t_mirage3", 1008, 288, "OpenAI 兼容端点", 16, GREY);

// ── 出口 2：Command Code
IMG("img_cc", 918, 358, 72, "command-code.png", "cc");
T("t_cc", 1008, 352, "Command Code", 24, "#1e1e1e");
T("t_cc2", 1008, 388, "额度查询 /usage", 16, GREY);
T("t_cc3", 1008, 414, "本轮只留预设那一条", 16, GREY);

// ── 出口 3：贾维斯
IMG("img_jarvis", 918, 484, 72, "jarvis.png", "jarvis");
T("t_jarvis", 1008, 478, "贾维斯（原幻视）", 24, "#1e1e1e");
T("t_jarvis2", 1008, 514, "直连 · Anthropic 原生端点", 16, GREY);
T("t_jarvis3", 1008, 540, "默认流量 → mirage-魏威", 16, "#2f9e44");

// ── 右上：读图说明（虚线框 + 自由文字）
els.push(base("note_how", "rectangle", 1330, 190, 330, 250, {
  backgroundColor: "transparent", strokeColor: "#adb5bd", strokeWidth: 1,
  strokeStyle: "dashed", roughness: 0, roundness: { type: 3 },
}));
T("t_how", 1352, 208, "怎么读这张图", 19, "#495057");
T("t_how1", 1352, 248, "蓝色 = 调用方", 16, DARK);
T("t_how2", 1352, 278, "紫色 = 本地代理（分流器）", 16, DARK);
T("t_how3", 1352, 308, "右侧 logo = 真实出口身份", 16, DARK);
T("t_how4", 1352, 338, "红叉 = 删掉，绿勾 = 保留", 16, DARK);
T("t_how5", 1352, 368, "「直连」只表示不走代理池，", 15, GREY);
T("t_how6", 1352, 392, "它仍然落在具体某条 provider 上。", 15, GREY);

// ═════════ 下半区：四处改动 ═════════
const ROW = 762;

// 1 图标补齐
T("v1_t", 90, ROW, "1 · 图标补齐", 19, "#1e1e1e");
els.push(base("v1_ph", "rectangle", 90, 806, 64, 64, {
  backgroundColor: "transparent", strokeColor: "#adb5bd", strokeWidth: 2,
  strokeStyle: "dashed", roughness: 0, roundness: { type: 3 },
}));
AR("v1_a", 162, 838, [[0, 0], [34, 0]], { strokeColor: MUTED, strokeWidth: 2 });
IMG("v1_img", 204, 802, 72, "jarvis.png", "jarvis2");
T("v1_c", 90, 890, "Mirage / Command Code / 贾维斯", 16, GREY);
T("v1_c2", 90, 916, "都换成真 logo，不再是一块灰砖", 16, GREY);

// 2 改名
T("v2_t", 480, ROW, "2 · 幻视 → 贾维斯", 19, "#1e1e1e");
T("v2_old", 480, 818, "幻视", 30, "#868e96");
LN("v2_strike", 478, 838, [[0, 0], [74, 0]], { strokeColor: "#e03131", strokeWidth: 2 });
AR("v2_a", 574, 838, [[0, 0], [46, 0]], { strokeColor: MUTED, strokeWidth: 2 });
T("v2_new", 634, 818, "贾维斯", 30, "#1e1e1e");
T("v2_c", 480, 890, "和公司「幻视网关」同名，", 16, GREY);
T("v2_c2", 480, 916, "指代容易串，统一改叫贾维斯", 16, GREY);

// 3 去重
T("v3_t", 870, ROW, "3 · 去重", 19, "#1e1e1e");
els.push(base("v3_r1", "rectangle", 870, 806, 150, 36, {
  backgroundColor: "#ffffff", strokeColor: "#adb5bd", roundness: { type: 3 }, roughness: 0,
}));
IMG("v3_i1", 878, 812, 24, "command-code.png", "cc2");
T("v3_l1", 910, 814, "preset", 16, DARK);
els.push(base("v3_r2", "rectangle", 870, 850, 150, 36, {
  backgroundColor: "#ffffff", strokeColor: "#adb5bd", roundness: { type: 3 }, roughness: 0,
}));
IMG("v3_i2", 878, 856, 24, "command-code.png", "cc3");
T("v3_l2", 910, 858, "重复一条", 16, DARK);
CROSS("v3_x", 868, 848, 154, 40);
AR("v3_a", 1032, 838, [[0, 0], [40, 0]], { strokeColor: MUTED, strokeWidth: 2 });
els.push(base("v3_r3", "rectangle", 1082, 820, 60, 36, {
  backgroundColor: "#b2f2bb", strokeColor: "#2f9e44", roundness: { type: 3 }, roughness: 0,
}));
CHECK("v3_ck", 1120, 828, 16, 20);
T("v3_c", 870, 890, "两条同款合并成一条，", 16, GREY);
T("v3_c2", 870, 916, "余量查询跟着保留项走", 16, GREY);

// 4 默认路由
T("v4_t", 1260, ROW, "4 · 直连默认供应商", 19, "#1e1e1e");
S("v4_r1", "rectangle", 1260, 804, 350, 38, "直连 provider → 旧默认", { fs: 16, backgroundColor: "#ffffff", strokeColor: "#ced4da", roughness: 0 });
AR("v4_a", 1435, 846, [[0, 0], [0, 22]], { strokeColor: MUTED, strokeWidth: 2 });
S("v4_r2", "rectangle", 1260, 874, 350, 38, "mirage-魏威 · 多 key 容灾", { fs: 16, backgroundColor: "#b2f2bb", strokeColor: "#2f9e44", roughness: 0 });
T("v4_c", 1260, 924, "改的是 settings.json 的", 15, GREY);
T("v4_c2", 1260, 946, "currentProviderClaude 指向", 15, GREY);

// 页脚
T("t_foot", 64, 1022, "图标统一归档 ~/Desktop/图片素材/WW-Icon/ —— 一个产品一张，不再重名重存", 16, MUTED);

fs.mkdirSync("out", { recursive: true });
fs.writeFileSync("out/scene.json", JSON.stringify({
  type: "excalidraw", version: 2, source: "hermes-agent",
  elements: els, files,
  appState: { viewBackgroundColor: "#ffffff", gridSize: null },
}, null, 1));
console.log("elements:", els.length, "files:", Object.keys(files).length, "canvas:", W, H);

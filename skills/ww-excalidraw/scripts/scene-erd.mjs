import fs from "node:fs";
import path from "node:path";

const ICONS = "/Users/starone/Desktop/图片素材/WW-Icon";
const ROUNDED_ICONS = "/Users/starone/.cc-switch/skills/ww-excalidraw/scripts/icons-rounded";
let seed = 4000;
const els = [];
const files = {};
const now = Date.now();

const HAN = /[　-〿一-鿿＀-￯]/;
const tw = (str, fs) => Math.max(...str.split("\n").map(line => {
  let w = 0;
  for (const ch of line) w += HAN.test(ch) ? fs : fs * 0.56;
  return w;
}));
const fh = (str, fs) => str.split("\n").length * fs * 1.28;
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
function AR(id, x, y, pts, o = {}) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const norm = pts.map(p => [p[0] - minX, p[1] - minY]);
  const e = base(id, "arrow", x + minX, y + minY, Math.max(...xs) - minX, Math.max(...ys) - minY, Object.assign({
    points: norm, lastCommittedPoint: null, startBinding: null, endBinding: null,
    startArrowhead: null, endArrowhead: "arrow",
  }, o));
  els.push(e); return e;
}
function LN(id, x, y, pts, o = {}) {
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  const minX = Math.min(...xs), minY = Math.min(...ys);
  const norm = pts.map(p => [p[0] - minX, p[1] - minY]);
  const e = base(id, "line", x + minX, y + minY, Math.max(...xs) - minX, Math.max(...ys) - minY, Object.assign({
    points: norm, lastCommittedPoint: null, startBinding: null, endBinding: null,
    startArrowhead: null, endArrowhead: null,
  }, o));
  els.push(e); return e;
}
function DOT(id, cx, cy, r, color) {
  const e = base(id, "ellipse", cx - r, cy - r, r * 2, r * 2, {
    backgroundColor: color, strokeColor: color, roughness: 0, strokeWidth: 1,
  });
  els.push(e); return e;
}
const ICON_SIZE = 256;
function IMG(id, x, y, size, file, name) {
  const stem = file.replace(/\.png$/i, "");
  const rounded = path.join(ROUNDED_ICONS, `${stem}@${ICON_SIZE}.png`);
  const src = fs.existsSync(rounded) ? rounded : path.join(ICONS, file);
  if (!fs.existsSync(rounded)) console.warn(`[IMG] 无圆角缓存：${stem}`);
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

// ── 字段前缀语义图标（自绘小图元；Excalidraw 字库不能渲染 emoji）──
const ICON_PAL = {
  pk: "#d9480f", fk: "#e8590c", status: "#2f9e44",
  time: "#1971c2", count: "#7048e8", money: "#9c36b5", type: "#495057",
};
function ICON(id, kind, x, y) {
  const col = ICON_PAL[kind] || "#5A6066";
  const o = { strokeColor: col, backgroundColor: "transparent", roughness: 0, strokeWidth: 1.6 };
  if (kind === "pk") {
    // 钥匙：圆环 + 杆 + 齿
    els.push(base(id + "_ring", "ellipse", x + 1, y + 3, 8, 8, o));
    LN(id + "_s", x + 11, y + 7, [[0, 0], [7, 0]], o);
    LN(id + "_a", x + 14, y + 7, [[0, 0], [0, 4]], o);
    LN(id + "_b", x + 17, y + 7, [[0, 0], [0, 3]], o);
  } else if (kind === "fk") {
    // 链环：两个相扣的环
    els.push(base(id + "_l", "ellipse", x, y + 3, 9, 9, o));
    els.push(base(id + "_r", "ellipse", x + 6, y + 3, 9, 9, o));
  } else if (kind === "status") {
    // 红绿灯：三颗灯
    els.push(base(id + "_box", "rectangle", x + 2, y + 1, 9, 13, Object.assign({}, o, { roundness: { type: 3 } })));
    DOT(id + "_r", x + 6.5, y + 4.5, 1.6, "#fa5252");
    DOT(id + "_y", x + 6.5, y + 7.5, 1.6, "#fab005");
    DOT(id + "_g", x + 6.5, y + 10.5, 1.6, "#40c057");
  } else if (kind === "time") {
    // 时钟：圆 + 指针
    els.push(base(id + "_c", "ellipse", x + 1, y + 1, 13, 13, o));
    LN(id + "_h1", x + 7.5, y + 4, [[0, 0], [0, 4.5]], o);
    LN(id + "_h2", x + 7.5, y + 8.5, [[0, 0], [3.5, 0]], o);
  } else if (kind === "count") {
    // 沙漏：天数 / 数量
    LN(id + "_t", x + 3, y + 2, [[0, 0], [10, 0]], o);
    LN(id + "_b", x + 3, y + 13, [[0, 0], [10, 0]], o);
    LN(id + "_l", x + 3, y + 2, [[0, 0], [5, 5.5], [0, 11]], o);
    LN(id + "_r", x + 13, y + 2, [[0, 0], [-5, 5.5], [0, 11]], o);
  } else if (kind === "money") {
    // 硬币：圆 + ¥
    els.push(base(id + "_c", "ellipse", x + 1, y + 1, 13, 13, o));
    LN(id + "_v", x + 7.5, y + 4, [[0, 0], [0, 7.5]], o);
    LN(id + "_l", x + 4.5, y + 4, [[0, 0], [3, 3.5]], o);
    LN(id + "_r", x + 10.5, y + 4, [[0, 0], [-3, 3.5]], o);
    LN(id + "_h1", x + 5, y + 8, [[0, 0], [5, 0]], o);
    LN(id + "_h2", x + 5, y + 10, [[0, 0], [5, 0]], o);
  } else if (kind === "type") {
    // 菱形：枚举 / 类型
    els.push(base(id + "_d", "diamond", x + 3, y + 2, 11, 11, o));
  }
}

// ────────── 画面：免时长扣减 4 张表的 ER 关系（v2：中文语义表名 + 字段语义图标）──────────
const W = 1820, H = 1180;
const DARK = "#343a40", GREY = "#5A6066", PKC = "#1971c2", FKC = "#e8590c";
const HEAD_H = 42, ROW_H = 24, TBL_H = 278, BODY_H = TBL_H - HEAD_H;
const K_X = 32, V_X = 212, ICON_X = 12;

const THEMES = {
  duration:   { fill: "#a5d8ff", stroke: "#1971c2" },
  deduction:  { fill: "#d0bfff", stroke: "#7048e8" },
  card:       { fill: "#b2f2bb", stroke: "#2f9e44" },
  allocation: { fill: "#ffd8a8", stroke: "#e8590c" },
};

function TABLE(id, x, y, w, title, sub, rows, theme) {
  const head = S(id + "_head", "rectangle", x, y, w, HEAD_H, title,
    { fs: 15, color: DARK, backgroundColor: theme.fill, strokeColor: theme.stroke, roughness: 0, strokeWidth: 2 });
  head.roundness = null;
  const body = base(id + "_body", "rectangle", x, y + HEAD_H, w, BODY_H, {
    backgroundColor: "#f8f9fa", strokeColor: theme.stroke, roughness: 0, strokeWidth: 1.5,
  });
  els.push(body);
  T(id + "_sub", x + 16, y + 52, sub, 13, GREY);
  const y0 = y + 77;
  rows.forEach((r, i) => {
    const yy = y0 + i * ROW_H;
    if (r.icon) ICON(id + "_i" + i, r.icon, x + ICON_X, yy);
    T(id + "_k" + i, x + K_X, yy, r.k, 13, r.kc || DARK);
    T(id + "_v" + i, x + V_X, yy, r.v, 13, GREY);
  });
}

function PANEL(id, x, y, w, h, title, lines, theme) {
  els.push(base(id + "_bg", "rectangle", x, y, w, h, {
    backgroundColor: theme.bg, strokeColor: theme.stroke, roughness: 0, strokeWidth: 1.5,
  }));
  T(id + "_title", x + 16, y + 12, title, 15, theme.titleColor || DARK);
  lines.forEach((s, i) => T(id + "_l" + i, x + 16, y + 42 + i * 22, s, 13, DARK));
}

// 头部
IMG("img_hl", 60, 26, 36, "哈啰.png", "hl");
T("t_title", 108, 20, "免时长扣减 4 张表的关系（ER / UML）", 30, DARK);
T("t_sub", 108, 64, "免时长优化【MERCHANT-7144】｜ 一行 duration → 多条扣减流水；流水指向哪张池表，由 deduction_type 决定", 16, GREY);
T("t_ka", 60, 104, "注：KA = Key Account（合伙人），表名里的 ka 是历史前缀；一级代扣卡表 t_switchpower_deduction_card_info 是通用表，不带 ka 前缀", 14, GREY);

// ── 四张表（表头：中文语义表名 + 英文原表名）──
TABLE("dur", 60, 210, 430, "免时长记录表 · t_switch_ka_duration_record",
  "一行 = 一个用户的一轮免时长", [
    { k: "id", v: "免时长记录 ID", icon: "pk", kc: PKC },
    { k: "merchant_id", v: "合伙人（商户）ID" },
    { k: "user_id", v: "用户 ID" },
    { k: "package_id", v: "用户套餐单号" },
    { k: "status", v: "0 未启用 / 1 启用 / 2 关闭" },
    { k: "surplus_days", v: "剩余天数（跑批 -1）" },
    { k: "job_process_tag", v: "最近跑批时间（幂等）" },
    { k: "start_time / end_time", v: "计时起止" },
  ], THEMES.duration);

TABLE("ded", 690, 210, 450, "扣减流水表 · t_switch_ka_deduction_record",
  "一行 = 一次扣减 / 一次返还的流水", [
    { k: "guid", v: "流水 ID", icon: "pk", kc: PKC },
    { k: "free_time_record_id", v: "→ 免时长记录表 id", icon: "fk", kc: FKC },
    { k: "deduction_type", v: "1 批次卷 / 2 分配额度" },
    { k: "deduction_id", v: "→ 对应池表 guid", icon: "fk", kc: FKC },
    { k: "consume_type", v: "1 使用扣减 / 2 已返还" },
    { k: "user_package_id", v: "= duration.package_id" },
    { k: "price", v: "批次单价" },
    { k: "merchant_id", v: "合伙人 ID" },
  ], THEMES.deduction);

TABLE("card", 1330, 130, 440, "一级批次卷表 · t_switchpower_deduction_card_info",
  "一级商户池 · 批次卷（代扣卡，type=3 时长兑换）", [
    { k: "guid", v: "批次卷 ID", icon: "pk", kc: PKC },
    { k: "type", v: "3 = 时长兑换" },
    { k: "state", v: "2 启用 / 1 禁用" },
    { k: "surplus_quantity", v: "剩余可扣天数" },
    { k: "used_quantity", v: "已扣天数" },
    { k: "disable_quantity", v: "禁用数量" },
    { k: "price", v: "单价" },
    { k: "merchant_id", v: "合伙人 ID" },
  ], THEMES.card);

TABLE("all", 1330, 610, 440, "二级分配额度表 · t_switch_ka_quota_allocation",
  "二级商户池 · 从一级批次卷分出来的分配额度", [
    { k: "guid", v: "分配 ID", icon: "pk", kc: PKC },
    { k: "deduction_id", v: "→ card_info.guid（父批次）", icon: "fk", kc: FKC },
    { k: "allocation_type", v: "3 = 时长兑换" },
    { k: "allocation_state", v: "2 启用 / 1 禁用" },
    { k: "surplus_quantity", v: "剩余可扣天数" },
    { k: "used_quantity", v: "已扣天数" },
    { k: "merchant_id", v: "被分配商户 ID" },
    { k: "allocation_merchant_id", v: "分配方商户 ID" },
  ], THEMES.allocation);

// ── 关系线 + 标注 ──
// A  duration 1 : N deduction
AR("rel_a", 490, 349, [[0, 0], [200, 0]], { strokeColor: "#1971c2", strokeWidth: 2.5 });
T("a_1", 510, 290, "1 : N", 14, DARK);
T("a_2", 510, 310, "free_time_record_id", 13, FKC);
T("a_3", 510, 328, "→ duration.id", 13, GREY);

// B  deduction N : 1 card_info（deduction_type = 1）
AR("rel_b", 1140, 310, [[0, 0], [160, 0], [160, -41], [190, -41]], { strokeColor: "#2f9e44", strokeWidth: 2.5 });
T("b_1", 1150, 236, "N : 1", 14, DARK);
T("b_2", 1150, 254, "deduction_type = 1", 13, DARK);
T("b_3", 1150, 272, "deduction_id", 13, FKC);
T("b_4", 1150, 290, "→ card_info.guid", 13, GREY);

// C  deduction N : 1 quota_allocation（deduction_type = 2）
AR("rel_c", 1140, 440, [[0, 0], [160, 0], [160, 309], [190, 309]], { strokeColor: "#e8590c", strokeWidth: 2.5 });
T("c_1", 1150, 360, "N : 1", 14, DARK);
T("c_2", 1150, 378, "deduction_type = 2", 13, DARK);
T("c_3", 1150, 396, "deduction_id", 13, FKC);
T("c_4", 1150, 414, "→ allocation.guid", 13, GREY);

// D  quota_allocation N : 1 card_info（父批次卷）
AR("rel_d", 1550, 610, [[0, 0], [0, -202]], { strokeColor: "#2f9e44", strokeWidth: 2.5 });
T("d_1", 1570, 462, "N : 1", 14, DARK);
T("d_2", 1570, 480, "deduction_id", 13, FKC);
T("d_3", 1570, 498, "→ card_info.guid", 13, GREY);
T("d_4", 1570, 516, "父批次卷", 13, GREY);

// ── 底部：三个关键动作写在哪些表 ──
PANEL("p1", 60, 928, 540, 150, "凌晨跑批 · MerchantFreeTimeOrderJob", [
  "duration：UPDATE surplus_days -1、job_process_tag = now",
  "池表：UPDATE used_quantity +1、surplus_quantity -1",
  "流水：INSERT consume_type = 1（deduction_type 决定扣哪张池表）",
  "顺序：先扣一级批次卷，不够再扣二级分配额度",
], { bg: "#fff9db", stroke: "#f08c00", titleColor: "#e8590c" });

PANEL("p2", 640, 928, 560, 150, "关闭补回 · 不足 24 小时", [
  "流水：UPDATE consume_type 1 → 2",
  "池表：surplus_quantity 或 disable_quantity +1、used_quantity -1",
  "duration：UPDATE surplus_days +1",
], { bg: "#ebfbee", stroke: "#2f9e44", titleColor: "#2b8a3e" });

PANEL("p3", 1240, 928, 530, 150, "已扣天数核算 · countUseDayByRecord", [
  "select count(*) from t_switch_ka_deduction_record",
  "where consume_type = 1 and is_delete = false",
  "  and merchant_id = ? and free_time_record_id = ?",
], { bg: "#e7f5ff", stroke: "#1971c2", titleColor: "#1864ab" });

T("t_foot", 60, 1088, "另：t_ka_free_user_batch_rel（用户 ↔ 批次关联）记录 duration 与批次券 / 分配额度的分配关系，供分配模式扣减用，不在上面 4 张表的主线上。", 14, GREY);

// ── 图例：字段前语义图标 ──
T("lg_title", 60, 1118, "图例", 13, DARK);
const LEG = [
  ["pk", "主键 PK"], ["fk", "外键 FK"],
];
let lx = 112;
LEG.forEach(([kind, label], i) => {
  ICON("lg" + i, kind, lx, 1119);
  T("lg_t" + i, lx + 26, 1118, label, 13, GREY);
  lx += 26 + tw(label, 13) + 46;
});
console.log("legend end x:", Math.round(lx));

// ── 宽度自检 ──
for (const e of els) {
  if (e.type !== "text") continue;
  if (e.containerId) continue;
  if (e.id.startsWith("dur_") && e.x + e.width > 60 + 430 - 2) console.warn("dur text overflow:", e.id, Math.round(e.x + e.width));
  if (e.id.startsWith("ded_") && e.x + e.width > 690 + 450 - 2) console.warn("ded text overflow:", e.id, Math.round(e.x + e.width));
  if (e.id.startsWith("card_") && e.x + e.width > 1330 + 440 - 2) console.warn("card text overflow:", e.id, Math.round(e.x + e.width));
  if (e.id.startsWith("all_") && e.x + e.width > 1330 + 440 - 2) console.warn("all text overflow:", e.id, Math.round(e.x + e.width));
  if (["a_", "b_", "c_"].some(p => e.id.startsWith(p)) && e.x + e.width > 1296) console.warn("rel label overflow:", e.id, Math.round(e.x + e.width));
  if (e.id.startsWith("d_") && e.x + e.width > 1770) console.warn("d label overflow:", e.id, Math.round(e.x + e.width));
  if (e.id.startsWith("p1_") && e.x + e.width > 60 + 540 - 8) console.warn("p1 text overflow:", e.id, Math.round(e.x + e.width));
  if (e.id.startsWith("p2_") && e.x + e.width > 640 + 560 - 8) console.warn("p2 text overflow:", e.id, Math.round(e.x + e.width));
  if (e.id.startsWith("p3_") && e.x + e.width > 1240 + 530 - 8) console.warn("p3 text overflow:", e.id, Math.round(e.x + e.width));
  if (e.id.startsWith("lg_") && e.x + e.width > 1770) console.warn("legend overflow:", e.id, Math.round(e.x + e.width));
  // k 列不能顶到 v 列
  if (/_k\d+$/.test(e.id) && e.x + e.width > e.x - K_X + V_X - 4) console.warn("k/v gap tight:", e.id, Math.round(e.x + e.width));
}

fs.mkdirSync("out", { recursive: true });
fs.writeFileSync("out/uml-v3-scene.json", JSON.stringify({
  type: "excalidraw", version: 2, source: "ww-excalidraw",
  elements: els, files,
  customData: {
    alignRows: [["dur_head", "ded_head"]],
    alignCols: [["card_head", "all_head"]],
  },
  appState: { viewBackgroundColor: "#ffffff", gridSize: null },
}, null, 1));
fs.writeFileSync("uml-v3-regions.json", JSON.stringify([
  { name: "标题", x: 55, y: 18, w: 900, h: 108 },
  { name: "表1 duration", x: 60, y: 210, w: 430, h: 278 },
  { name: "表2 deduction", x: 690, y: 210, w: 450, h: 278 },
  { name: "表3 card_info", x: 1330, y: 130, w: 440, h: 278 },
  { name: "表4 quota_allocation", x: 1330, y: 610, w: 440, h: 278 },
  { name: "关系A 标注", x: 490, y: 280, w: 200, h: 70 },
  { name: "关系B 标注", x: 1140, y: 230, w: 190, h: 82 },
  { name: "关系C 标注", x: 1140, y: 355, w: 190, h: 82 },
  { name: "关系D 标注", x: 1550, y: 455, w: 220, h: 90 },
  { name: "跑批说明", x: 60, y: 928, w: 540, h: 150 },
  { name: "补回说明", x: 640, y: 928, w: 560, h: 150 },
  { name: "核算说明", x: 1240, y: 928, w: 530, h: 150 },
  { name: "图例", x: 55, y: 1114, w: 1100, h: 30 },
], null, 1));
console.log("elements:", els.length, "files:", Object.keys(files).length, "canvas:", W, "x", H);

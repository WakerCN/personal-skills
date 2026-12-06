import fs from 'node:fs';
import path from 'node:path';
import {roundedIcon} from './assets.mjs';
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
  const e = base(id, "text", x, y, Math.max(...str.split("\n").map(s=>tw(s,fs))), fh(str, fs), Object.assign({
    text: str, originalText: str, fontSize: fs, fontFamily: FONT,
    textAlign: "left", verticalAlign: "top", containerId: null,
    autoResize: true, lineHeight: 1.28, strokeColor: color,
  }, o));
  els.push(e); return e;
}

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

function CROSS(id, x, y, w, h, color = "#e03131") {
  LN(id + "_a", x, y, [[0, 0], [w, h]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
  LN(id + "_b", x + w, y, [[0, 0], [-w, h]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
}
function CHECK(id, x, y, w, h, color = "#2f9e44") {
  LN(id, x, y, [[0, h * 0.55], [w * 0.34, h], [w, 0]], { strokeColor: color, strokeWidth: 3, roughness: 0 });
}


async function IMG(id,x,y,size,assetId) {
  const icon=await roundedIcon(assetId);
  const fileId='file_'+icon.digest;
  files[fileId]={id:fileId,mimeType:'image/png',dataURL:'data:image/png;base64,'+fs.readFileSync(icon.path).toString('base64'),created:now,lastRetrieved:now};
  const e=base(id,'image',x,y,size,size,{strokeColor:'transparent',strokeWidth:1,roughness:0,status:'saved',fileId,scale:[1,1]});
  els.push(e);return e;
}
function save(output) {
  fs.mkdirSync(path.dirname(path.resolve(output)),{recursive:true});
  const scene={type:'excalidraw',version:2,source:'ww-excalidraw',elements:els,files,appState:{viewBackgroundColor:'#ffffff',gridSize:null}};
  fs.writeFileSync(output,JSON.stringify(scene,null,1));return scene;
}
function reset() {els.length=0;for(const key of Object.keys(files)) delete files[key];seed=1000;}
export {base,T,S,AR,LN,IMG,CROSS,CHECK,save,reset,tw,fh,FONT};

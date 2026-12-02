'use strict';
/** URL 解析、参数校验、图片尺寸读取等纯函数（单测覆盖） */

const fs = require('fs');

// 匹配 https://<host>/<owner>/<book>[/<slug>]，host 任意 *.yuque.com 或自定义域名
const YUQUE_URL_RE = /^https?:\/\/([^/]+)\/([^/?#]+)\/([^/?#]+)(?:\/([^/?#]+))?/;

/**
 * @returns {{host:string, namespace:string, slug?:string}}
 */
function parseYuqueUrl(url) {
  const m = String(url || '').trim().match(YUQUE_URL_RE);
  if (!m) throw new Error(`无法解析语雀 URL：${url}（期望 https://<域名>/<用户或团队>/<知识库>[/<文档 slug>]）`);
  return { host: m[1], namespace: `${m[2]}/${m[3]}`, slug: m[4] ? decodeURIComponent(m[4]) : undefined };
}

/**
 * 从参数里定位知识库 / 文档：优先 url，其次 repo(+slug)。
 */
function locate(params, { needSlug = false } = {}) {
  let host = params.host;
  let namespace = params.repo;
  let slug = params.slug;
  if (params.url) {
    const p = parseYuqueUrl(params.url);
    host = host || p.host;
    namespace = p.namespace;
    slug = slug || p.slug;
  }
  if (!namespace || !/^[^/]+\/[^/]+$/.test(namespace)) {
    throw new Error('需要 url，或 repo（格式 "<用户或团队>/<知识库>"）');
  }
  if (needSlug && !slug) throw new Error('需要文档 slug：传文档 URL，或同时传 repo + slug');
  return { host, namespace, slug };
}

/**
 * 可见性闸门：public=1 表示互联网公开，必须同时带 confirmPublic:true。
 * @returns {number|undefined} 规范化后的 public 值；未传返回 undefined（沿用原值/知识库默认）
 */
function checkPublic(params) {
  if (params.public === undefined || params.public === null || params.public === '') return undefined;
  const v = Number(params.public);
  if (![0, 1, 2].includes(v)) throw new Error(`public 只接受 0（私密）/ 1（互联网公开）/ 2（空间内可见），收到：${params.public}`);
  if (v === 1 && params.confirmPublic !== true) {
    throw new Error('拒绝执行：public=1 会把文档公开到互联网。用户明确确认后，再加 "confirmPublic": true 重新执行。');
  }
  return v;
}

/** 删除类操作闸门 */
function checkConfirm(params, what) {
  if (params.confirm !== true) {
    throw new Error(`拒绝执行：${what} 不可撤销。向用户确认后，再加 "confirm": true 重新执行。`);
  }
}

/** 更新正文为空会清空线上文档 */
function checkBody(body, params) {
  if ((!body || !String(body).trim()) && params.allowEmpty !== true) {
    throw new Error('拒绝执行：正文为空，写入会清空线上文档。确实要清空时加 "allowEmpty": true。');
  }
}

/** 读 PNG / JPEG / GIF / WebP 文件头拿宽高，读不到返回 null */
function imageSize(file) {
  let buf;
  try { buf = fs.readFileSync(file); } catch { return null; }
  if (buf.length > 24 && buf.readUInt32BE(0) === 0x89504e47) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length > 10 && buf.toString('ascii', 0, 3) === 'GIF') {
    return { width: buf.readUInt16LE(6), height: buf.readUInt16LE(8) };
  }
  if (buf.length > 30 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
    const kind = buf.toString('ascii', 12, 16);
    if (kind === 'VP8X') return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
    if (kind === 'VP8L') {
      const b = buf.readUInt32LE(21);
      return { width: (b & 0x3fff) + 1, height: ((b >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8 ') return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (buf.length > 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let o = 2;
    while (o + 9 < buf.length) {
      if (buf[o] !== 0xff) { o++; continue; }
      const marker = buf[o + 1];
      const len = buf.readUInt16BE(o + 2);
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { width: buf.readUInt16BE(o + 7), height: buf.readUInt16BE(o + 5) };
      }
      o += 2 + len;
    }
  }
  return null;
}

/** 正文里的本地图片：![alt](path)，path 不以 http(s):// / data: 开头 */
function findLocalImages(markdown) {
  const out = [];
  const re = /!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^)\s]+))(?:\s+"[^"]*")?\s*\)/g;
  let m;
  while ((m = re.exec(markdown))) {
    const src = m[2] || m[3];
    if (!/^(https?:|data:)/i.test(src)) out.push({ alt: m[1], src, raw: m[0] });
  }
  return out;
}

module.exports = { parseYuqueUrl, locate, checkPublic, checkConfirm, checkBody, imageSize, findLocalImages };

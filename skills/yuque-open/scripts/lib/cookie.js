'use strict';
/**
 * Cookie 链路：只用于图片 / 附件上传。
 *
 * 语雀上传接口 /api/upload/attach 不接受 Token，只认浏览器登录态：
 *   _yuque_session（httpOnly）+ yuque_ctoken
 * 取值顺序：
 *   1. 环境变量 YUQUE_SESSION + YUQUE_CTOKEN
 *   2. 参数 cookieFile 指向的 JSON 文件 {"session":"...","ctoken":"..."}
 * 从浏览器取值见 scripts/cookie-from-cdp.js 和 SKILL.md「拿 Cookie」。
 */

const fs = require('fs');
const path = require('path');
const { resolveHost } = require('./http');

function getCookie(params = {}) {
  let session = (process.env.YUQUE_SESSION || '').trim();
  let ctoken = (process.env.YUQUE_CTOKEN || '').trim();
  if ((!session || !ctoken) && params.cookieFile) {
    const j = JSON.parse(fs.readFileSync(params.cookieFile, 'utf8'));
    session = session || String(j.session || j._yuque_session || '').trim();
    ctoken = ctoken || String(j.ctoken || j.yuque_ctoken || '').trim();
  }
  if (!session || !ctoken) {
    throw new Error(
      '上传图片/附件需要浏览器登录态：设置 YUQUE_SESSION（_yuque_session）和 YUQUE_CTOKEN（yuque_ctoken），' +
        '或传 cookieFile。可用 scripts/cookie-from-cdp.js 从已登录的 Chrome/Edge 读取。'
    );
  }
  return { session, ctoken };
}

const MIME = {
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
  pdf: 'application/pdf', zip: 'application/zip', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv',
  json: 'application/json', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/**
 * 上传本地文件到语雀 CDN，挂在某篇文档名下。
 * @param {object} o { host, docId, file, kind: 'image'|'attachment', referer, cookie }
 * @returns {Promise<{url:string, filekey?:string, size?:number}>}
 */
async function uploadAttach(o) {
  const host = resolveHost(o.host);
  if (!o.docId) throw new Error('上传需要目标文档的数字 docId（先创建文档或用 get-doc 取得）');
  if (!fs.existsSync(o.file)) throw new Error(`文件不存在：${o.file}`);
  const stat = fs.statSync(o.file);
  const limitMb = o.kind === 'image' ? 20 : 100;
  if (stat.size > limitMb * 1024 * 1024) throw new Error(`文件超过 ${limitMb} MB：${o.file}`);

  const cookie = o.cookie || getCookie(o);
  const name = path.basename(o.file);
  const ext = (name.split('.').pop() || '').toLowerCase();
  const form = new FormData();
  form.append('file', new Blob([fs.readFileSync(o.file)], { type: MIME[ext] || 'application/octet-stream' }), name);

  const url = new URL(`https://${host}/api/upload/attach`);
  url.searchParams.set('attachable_type', 'Doc');
  url.searchParams.set('attachable_id', String(o.docId));
  url.searchParams.set('type', o.kind === 'image' ? 'image' : 'attachment');
  url.searchParams.set('ctoken', cookie.ctoken);

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 120000);
  let resp;
  try {
    resp = await fetch(url, {
      method: 'POST',
      body: form,
      signal: ctrl.signal,
      headers: {
        Cookie: `_yuque_session=${cookie.session}; yuque_ctoken=${cookie.ctoken}`,
        // 语雀校验 Origin + Referer，缺任何一个都会 400 referer invalid
        Origin: `https://${host}`,
        Referer: o.referer || `https://${host}/`,
        'X-Requested-With': 'XMLHttpRequest',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
      },
    });
  } finally {
    clearTimeout(timer);
  }
  const text = await resp.text();
  let json;
  try { json = JSON.parse(text); } catch { json = {}; }
  if (!resp.ok) {
    const hint = resp.status === 401 || resp.status === 403 ? '｜Cookie 失效或与域名不匹配，重新从浏览器读取' : '';
    throw new Error(`上传失败：HTTP ${resp.status} ${(json.message || text).slice(0, 200)}${hint}`);
  }
  const data = json.data || {};
  if (!data.url) throw new Error(`上传响应缺少 url：${text.slice(0, 200)}`);
  return { url: data.url, filekey: data.filekey, size: data.size, name };
}

module.exports = { getCookie, uploadAttach };

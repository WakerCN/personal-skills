'use strict';
/**
 * 语雀 OpenAPI（/api/v2）请求封装。
 *
 * 只认两个环境变量：
 *   YUQUE_TOKEN  个人或团队 Token（语雀「账户设置 → Token」生成）
 *   YUQUE_HOST   默认 www.yuque.com；企业空间填自己的域名，如 xxx.yuque.com
 * 调用方传了语雀 URL 时，以 URL 里的域名为准。
 */

const DEFAULT_HOST = 'www.yuque.com';

function resolveHost(host) {
  return String(host || process.env.YUQUE_HOST || DEFAULT_HOST).replace(/^https?:\/\//, '').replace(/\/+$/, '');
}

function getToken() {
  const t = (process.env.YUQUE_TOKEN || '').trim();
  if (!t) {
    const err = new Error('缺少环境变量 YUQUE_TOKEN。到语雀「账户设置 → Token」生成后配置：export YUQUE_TOKEN=xxx');
    err.code = 'NO_TOKEN';
    throw err;
  }
  return t;
}

class YuqueError extends Error {
  constructor(status, message, body) {
    super(`HTTP ${status}: ${message}`);
    this.status = status;
    this.body = body;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * @param {string} method
 * @param {string} path  以 / 开头，相对 /api/v2
 * @param {object} [opts] { host, body, query, timeoutMs }
 */
async function api(method, path, opts = {}) {
  const host = resolveHost(opts.host);
  const url = new URL(`https://${host}/api/v2${path}`);
  for (const [k, v] of Object.entries(opts.query || {})) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
  }
  const headers = {
    'X-Auth-Token': getToken(),
    'User-Agent': 'yuque-open-skill',
    Accept: 'application/json',
  };
  let body;
  if (opts.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(opts.body);
  }

  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), opts.timeoutMs || 30000);
    let resp;
    try {
      resp = await fetch(url, { method, headers, body, signal: ctrl.signal });
    } finally {
      clearTimeout(timer);
    }
    const text = await resp.text();
    if (resp.status === 429 && attempt < 2) { await sleep(3000 * (attempt + 1)); continue; }
    let json;
    try { json = text ? JSON.parse(text) : {}; } catch { json = { raw: text.slice(0, 300) }; }
    if (!resp.ok) {
      const msg = json.message || json.raw || resp.statusText;
      throw new YuqueError(resp.status, `${method} ${url.pathname} → ${msg}`, json);
    }
    return json.data !== undefined ? json.data : json;
  }
}

/** 把 HTTP 错误翻译成排查提示 */
function explainError(err) {
  if (!(err instanceof YuqueError)) return err.message;
  const hints = {
    401: 'Token 无效或已过期，请重新生成 YUQUE_TOKEN。',
    403: 'Token 对该资源没有权限（语雀对「无权限」也可能返回 404）。确认 Token 所属账号是该知识库成员，以及 Token 勾选了对应读写权限。',
    404: '资源不存在或无权限。检查 URL / slug / 知识库路径，以及 YUQUE_HOST 是否和知识库所在域名一致。',
    429: '请求过于频繁，已自动重试 2 次仍失败，稍后再试。',
  };
  return `${err.message}${hints[err.status] ? '｜' + hints[err.status] : ''}`;
}

module.exports = { api, resolveHost, getToken, explainError, YuqueError, DEFAULT_HOST };

#!/usr/bin/env node
'use strict';
/**
 * yuque-open 统一入口：node cli.js <action> '<json 参数>'
 * 所有输出都是一行 JSON：成功 {success:true,...}，失败 {success:false,error}。
 * 支持的 action 见 ACTIONS 或运行 `node cli.js help`。
 */

const fs = require('fs');
const path = require('path');
const { inflateSync } = require('zlib');
const { api, resolveHost, explainError, YuqueError } = require('./lib/http');
const { locate, checkPublic, checkConfirm, checkBody, imageSize, findLocalImages, parseYuqueUrl } = require('./lib/util');
const { markdownToLake, summarizeLake } = require('./lib/lake');
const { getCookie, uploadAttach } = require('./lib/cookie');

const docUrlOf = (host, ns, slug) => `https://${resolveHost(host)}/${ns}/${slug}`;
const enc = (s) => encodeURIComponent(s);
const nsPath = (ns) => ns.split('/').map(enc).join('/');

async function tryGetDoc(host, ns, slug) {
  try {
    return await api('GET', `/repos/${nsPath(ns)}/docs/${enc(slug)}`, { host, query: { raw: 1 } });
  } catch (e) {
    if (e instanceof YuqueError && e.status === 404) return null;
    throw e;
  }
}

const getTocList = (host, ns) => api('GET', `/repos/${nsPath(ns)}/toc`, { host });
const putToc = (host, ns, body) => api('PUT', `/repos/${nsPath(ns)}/toc`, { host, body });

function readBody(params) {
  if (params.file) return fs.readFileSync(path.resolve(params.file), 'utf8');
  if (params.body !== undefined) return String(params.body);
  return '';
}

/** 决定上传给语雀的 body + format */
function prepareBody(raw, params, ctx) {
  if (params.format === 'lake') return { body: raw, format: 'lake' };
  if (params.beautify === false) return { body: raw, format: 'markdown' };
  return { body: markdownToLake(raw, ctx), format: 'lake' };
}

// ---------------- 表格文档 ----------------
function sheetsOf(doc) {
  if (doc.body_sheet) {
    try {
      const p = JSON.parse(doc.body_sheet);
      const list = p.data || p;
      if (Array.isArray(list)) return list.map((s, i) => ({ name: s.name || `Sheet${i}`, table: s.table || [] }));
    } catch { /* 走下面的 zlib */ }
  }
  try {
    const { sheet } = JSON.parse(doc.body || doc.body_draft || '');
    const list = JSON.parse(inflateSync(Buffer.from(sheet, 'binary')).toString('utf8'));
    return list.map((s, i) => {
      if (!s.data) return { name: s.name || `Sheet${i}`, table: s.table || [] };
      const rows = Object.keys(s.data).map(Number).sort((a, b) => a - b);
      const cols = Math.max(0, ...rows.map((r) => Math.max(-1, ...Object.keys(s.data[r]).map(Number)) + 1));
      const table = rows.map((r) => Array.from({ length: cols }, (_, c) => {
        const cell = s.data[r][c];
        return cell && cell.v != null ? String(cell.v) : '';
      }));
      return { name: s.name || `Sheet${i}`, table };
    });
  } catch {
    return [];
  }
}

function tableToMd(table) {
  const rows = (table || []).filter((r) => r && r.some((c) => String(c ?? '').trim()));
  if (!rows.length) return '(空表)';
  const n = Math.max(...rows.map((r) => r.length));
  const cell = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\n/g, ' ');
  const line = (r) => `| ${Array.from({ length: n }, (_, i) => cell(r[i])).join(' | ')} |`;
  return [line(rows[0]), `| ${Array(n).fill('---').join(' | ')} |`, ...rows.slice(1).map(line)].join('\n');
}

// ---------------- actions ----------------
const ACTIONS = {};

ACTIONS.help = async () => ({ actions: Object.keys(ACTIONS) });

ACTIONS['md2lake'] = async (p) => {
  const lake = markdownToLake(readBody(p));
  if (p.out) fs.writeFileSync(p.out, lake);
  return { summary: summarizeLake(lake), out: p.out, lake: p.out ? undefined : lake };
};

ACTIONS.whoami = async (p) => {
  const u = await api('GET', '/user', { host: p.host });
  return { id: u.id, login: u.login, name: u.name, type: u.type, host: resolveHost(p.host) };
};

ACTIONS['list-repos'] = async (p) => {
  const owner = p.owner || (await api('GET', '/user', { host: p.host })).login;
  let list;
  try {
    list = await api('GET', `/${p.group ? 'groups' : 'users'}/${enc(owner)}/repos`, { host: p.host, query: { offset: p.offset, limit: p.limit } });
  } catch (e) {
    if (!(e instanceof YuqueError && e.status === 404) || p.group) throw e;
    list = await api('GET', `/groups/${enc(owner)}/repos`, { host: p.host, query: { offset: p.offset, limit: p.limit } });
  }
  return {
    owner,
    repos: list.map((r) => ({ id: r.id, namespace: r.namespace, name: r.name, public: r.public, items: r.items_count, updatedAt: r.updated_at })),
  };
};

ACTIONS['create-repo'] = async (p) => {
  if (!p.name || !p.slug) throw new Error('需要 name 和 slug');
  const pub = checkPublic(p) ?? 0;
  const owner = p.owner || (await api('GET', '/user', { host: p.host })).login;
  const r = await api('POST', `/${p.group ? 'groups' : 'users'}/${enc(owner)}/repos`, {
    host: p.host,
    body: { name: p.name, slug: p.slug, description: p.description || '', public: pub, type: 'Book' },
  });
  const namespace = r.namespace || `${owner}/${r.slug || p.slug}`;
  return { id: r.id, namespace, name: r.name, public: r.public, url: `https://${resolveHost(p.host)}/${namespace}` };
};

ACTIONS['delete-repo'] = async (p) => {
  const { host, namespace } = locate(p);
  checkConfirm(p, `删除整个知识库 ${namespace}（含全部文档）`);
  await api('DELETE', `/repos/${nsPath(namespace)}`, { host });
  return { deleted: namespace };
};

ACTIONS['list-docs'] = async (p) => {
  const { host, namespace } = locate(p);
  const list = await api('GET', `/repos/${nsPath(namespace)}/docs`, { host, query: { offset: p.offset, limit: p.limit } });
  return {
    repo: namespace,
    docs: list.map((d) => ({ id: d.id, slug: d.slug, title: d.title, public: d.public, updatedAt: d.updated_at, url: docUrlOf(host, namespace, d.slug) })),
  };
};

ACTIONS['get-doc'] = async (p) => {
  const { host, namespace, slug } = locate(p, { needSlug: true });
  const d = await tryGetDoc(host, namespace, slug);
  if (!d) throw new YuqueError(404, `文档不存在：${namespace}/${slug}`);
  const out = {
    docId: d.id, title: d.title, slug: d.slug, format: d.format, public: d.public,
    wordCount: d.word_count, updatedAt: d.updated_at, url: docUrlOf(host, namespace, d.slug),
  };
  let body = d.body || '';
  if (d.format === 'lakesheet') {
    const sheets = sheetsOf(d);
    out.sheets = sheets.map((s) => s.name);
    let chosen = sheets.slice(0, 1);
    if (p.sheet === 'all') chosen = sheets;
    else if (p.sheet !== undefined && /^\d+$/.test(String(p.sheet))) chosen = [sheets[Number(p.sheet)]].filter(Boolean);
    else if (p.sheet) chosen = sheets.filter((s) => s.name === p.sheet);
    if (!chosen.length) throw new Error(`找不到 sheet：${p.sheet}，可选：${out.sheets.join(', ')}`);
    body = chosen.map((s) => (chosen.length > 1 ? `## ${s.name}\n\n` : '') + tableToMd(s.table)).join('\n\n');
  }
  if (p.lake) out.lake = d.body_lake || '';
  if (p.out) {
    fs.writeFileSync(p.out, p.lake ? out.lake : body);
    out.out = p.out;
    delete out.lake;
  } else {
    out.body = body;
  }
  return out;
};

ACTIONS.search = async (p) => {
  if (!p.query) throw new Error('需要 query');
  const list = await api('GET', '/search', { host: p.host, query: { q: p.query, type: p.type || 'doc', scope: p.scope, offset: p.offset } });
  return {
    results: (list || []).map((r) => ({
      title: (r.title || '').replace(/<\/?em>/g, ''),
      summary: (r.summary || '').replace(/<\/?em>/g, '').slice(0, 200),
      url: r.url ? `https://${resolveHost(p.host)}${r.url}` : undefined,
      type: r.type,
      repo: r.target && r.target.book ? r.target.book.namespace : undefined,
    })),
  };
};

ACTIONS['get-toc'] = async (p) => {
  const { host, namespace } = locate(p);
  let items = await getTocList(host, namespace);
  if (p.search) items = items.filter((n) => (n.title || '').includes(p.search));
  if (p.parentUuid) items = items.filter((n) => n.parent_uuid === p.parentUuid);
  return {
    repo: namespace,
    nodes: items.map((n) => ({
      uuid: n.uuid, title: n.title, type: n.type, slug: n.type === 'DOC' ? n.url || n.slug : undefined, docId: n.doc_id || undefined,
      parentUuid: n.parent_uuid || null, level: n.level,
    })),
  };
};

ACTIONS['update-toc'] = async (p) => {
  const { host, namespace } = locate(p);
  if (!p.action) throw new Error('需要 action：appendNode / prependNode / editNode / removeNode');
  const body = { action: p.action, action_mode: p.mode || 'child' };
  if (p.targetUuid) body.target_uuid = p.targetUuid;
  if (p.nodeUuid) body.node_uuid = p.nodeUuid;
  if (p.docIds || p.docId) body.doc_ids = [].concat(p.docIds || p.docId).map(Number);
  if (p.type) body.type = p.type;
  if (p.title) body.title = p.title;
  if (p.linkUrl) body.url = p.linkUrl;
  if (p.openWindow !== undefined) body.open_window = p.openWindow ? 1 : 0;
  if (p.visible !== undefined) body.visible = p.visible ? 1 : 0;
  if (p.action === 'removeNode') checkConfirm(p, '从目录移除节点（子节点会一起移除）');
  const items = await putToc(host, namespace, body);
  return { repo: namespace, nodes: Array.isArray(items) ? items.length : undefined };
};

async function moveNode(host, namespace, docId, targetUuid, position = 'append') {
  const items = await getTocList(host, namespace);
  const cur = items.find((n) => n.doc_id === docId);
  const target = targetUuid || null;
  if (cur && (cur.parent_uuid || null) === target) return { action: 'noop', nodeUuid: cur.uuid };
  // 语雀的坑：已挂载的文档直接 appendNode 到别处会返回成功但不生效，必须先 removeNode
  if (cur) await putToc(host, namespace, { action: 'removeNode', action_mode: 'child', node_uuid: cur.uuid });
  const body = { action: position === 'prepend' ? 'prependNode' : 'appendNode', action_mode: 'child', doc_ids: [docId], type: 'DOC' };
  if (target) body.target_uuid = target;
  await putToc(host, namespace, body);
  const after = await getTocList(host, namespace);
  const mounted = after.find((n) => n.doc_id === docId);
  const ok = !!mounted && (mounted.parent_uuid || null) === target;
  if (!ok) throw new Error(`移动后回读校验失败：文档 ${docId} 当前父节点 ${mounted ? mounted.parent_uuid : '(未挂载)'}`);
  return { action: cur ? 'moved' : 'mounted', nodeUuid: mounted.uuid, parentUuid: target };
}

ACTIONS['move-node'] = async (p) => {
  const { host, namespace } = locate(p);
  if (!p.docId) throw new Error('需要 docId');
  if (!p.targetUuid && p.root !== true) throw new Error('需要 targetUuid（目标父节点）；移到根层传 "root": true');
  return { repo: namespace, docId: Number(p.docId), ...(await moveNode(host, namespace, Number(p.docId), p.root ? null : p.targetUuid, p.position)) };
};

ACTIONS['delete-doc'] = async (p) => {
  const { host, namespace, slug } = locate(p, { needSlug: true });
  const d = await tryGetDoc(host, namespace, slug);
  if (!d) throw new YuqueError(404, `文档不存在：${namespace}/${slug}`);
  checkConfirm(p, `删除文档「${d.title}」`);
  await api('DELETE', `/repos/${nsPath(namespace)}/docs/${d.id}`, { host });
  return { deleted: { docId: d.id, title: d.title, slug: d.slug } };
};

/** 定位父节点：parentUuid 直接用；url 是文档 URL 且 parent:true 时取该文档的目录节点 */
async function resolveParent(host, namespace, p, urlSlug) {
  if (p.parentUuid) return p.parentUuid;
  if (p.parent === true) {
    if (!urlSlug) throw new Error('parent:true 需要 url 指向父文档');
    const items = await getTocList(host, namespace);
    const node = items.find((n) => n.url === urlSlug || n.slug === urlSlug);
    if (!node) throw new Error(`父文档 ${urlSlug} 不在目录里，无法作为父节点`);
    return node.uuid;
  }
  return null;
}

/**
 * 新建或更新文档，返回 {action, doc, ...}。upload 与 upload-with-images 共用。
 */
async function writeDoc(p, raw, ctx = {}) {
  const { host, namespace } = locate(p);
  const urlSlug = p.url ? parseYuqueUrl(p.url).slug : undefined;
  const pub = checkPublic(p);
  // url 指向文档且不是 parent 模式 → 视为更新这篇文档
  const slug = p.slug || (p.parent ? undefined : urlSlug);
  const { body, format } = prepareBody(raw, p, ctx);
  checkBody(body, p);

  const existing = slug ? await tryGetDoc(host, namespace, slug) : null;
  if (existing) {
    if (p.overwrite !== true) {
      throw new Error(`文档 ${namespace}/${slug} 已存在。确认要覆盖时加 "overwrite": true（会先备份原正文）`);
    }
    let backup;
    if (p.backup !== false) {
      const dir = p.backupDir || process.cwd();
      backup = path.join(dir, `${slug}.bak-${new Date().toISOString().replace(/[-:T]/g, '').slice(0, 14)}.${existing.body_lake ? 'lake.html' : 'md'}`);
      fs.writeFileSync(backup, existing.body_lake || existing.body || '');
    }
    const d = await api('PUT', `/repos/${nsPath(namespace)}/docs/${existing.id}`, {
      host,
      body: { title: p.title || existing.title, slug, body, format, public: pub ?? existing.public },
    });
    let toc;
    if (p.parentUuid || p.parent) toc = await moveNode(host, namespace, d.id, await resolveParent(host, namespace, p, urlSlug), p.position);
    return { action: 'update', host, namespace, doc: d, backup, toc, localLake: format === 'lake' ? body : null };
  }

  if (!p.title) throw new Error('新建文档需要 title');
  const createBody = { title: p.title, body, format };
  if (slug) createBody.slug = slug;
  if (pub !== undefined) createBody.public = pub;
  const d = await api('POST', `/repos/${nsPath(namespace)}/docs`, { host, body: createBody });
  const parentUuid = await resolveParent(host, namespace, p, urlSlug);
  const toc = await moveNode(host, namespace, d.id, parentUuid, p.position);
  return { action: 'create', host, namespace, doc: d, toc, localLake: format === 'lake' ? body : null };
}

/** 回读 body_lake，对比结构数量，防止「API 成功但内容被吞」 */
async function verify(res) {
  if (!res.localLake) return undefined;
  const d = await tryGetDoc(res.host, res.namespace, res.doc.slug);
  const expect = summarizeLake(res.localLake);
  const actual = summarizeLake((d && d.body_lake) || '');
  const diff = Object.keys(expect).filter((k) => expect[k] !== actual[k]);
  return { ok: diff.length === 0, expect, actual, diff };
}

function report(res, extra = {}) {
  return {
    action: res.action,
    docId: res.doc.id,
    title: res.doc.title,
    slug: res.doc.slug,
    public: res.doc.public,
    url: docUrlOf(res.host, res.namespace, res.doc.slug),
    toc: res.toc,
    backup: res.backup,
    ...extra,
  };
}

ACTIONS.upload = async (p) => {
  const raw = readBody(p);
  if (p.format !== 'lake' && findLocalImages(raw).length) {
    throw new Error('正文里有本地图片，改用 upload-with-images（会先把图片传到语雀 CDN 再写入）');
  }
  const res = await writeDoc(p, raw);
  return report(res, { verify: await verify(res) });
};

ACTIONS['upload-with-images'] = async (p) => {
  if (!p.file) throw new Error('upload-with-images 需要 file（图片相对路径按 Markdown 文件所在目录解析）');
  const mdPath = path.resolve(p.file);
  const raw = fs.readFileSync(mdPath, 'utf8');
  const locals = findLocalImages(raw);
  const cookie = locals.length ? getCookie(p) : null; // 先确认有 Cookie，避免写一半

  // 1. 先落库拿 docId（已存在则直接用），本地图片先换成占位文字
  const { host, namespace } = locate(p);
  const urlSlug = p.url ? parseYuqueUrl(p.url).slug : undefined;
  const slug = p.slug || (p.parent ? undefined : urlSlug);
  let existing = slug ? await tryGetDoc(host, namespace, slug) : null;
  let first;
  if (!existing) {
    let placeholder = raw;
    for (const img of locals) placeholder = placeholder.split(img.raw).join(`（图片上传中：${img.alt || img.src}）`);
    first = await writeDoc({ ...p, overwrite: false }, placeholder);
    existing = first.doc;
  } else if (p.overwrite !== true) {
    throw new Error(`文档 ${namespace}/${slug} 已存在。确认要覆盖时加 "overwrite": true（会先备份原正文）`);
  }
  const docUrl = docUrlOf(host, namespace, existing.slug);

  // 2. 逐张上传，单张失败不阻断
  const replaced = [];
  const failed = [];
  const ctx = { images: {} };
  let md = raw;
  for (const img of locals) {
    const file = path.resolve(path.dirname(mdPath), decodeURIComponent(img.src));
    try {
      const r = await uploadAttach({ host, docId: existing.id, file, kind: 'image', referer: docUrl, cookie });
      md = md.split(img.raw).join(`![${img.alt}](${r.url})`);
      const size = imageSize(file);
      if (size) ctx.images[r.url] = size;
      replaced.push({ src: img.src, url: r.url });
    } catch (e) {
      failed.push({ src: img.src, error: e.message });
    }
  }

  // 3. 用替换后的正文写入（首次创建的情况下这是覆盖自己刚建的文档，不再备份）
  const res = await writeDoc({ ...p, slug: existing.slug, url: undefined, repo: namespace, host, overwrite: true, backup: first ? false : p.backup, parent: false, parentUuid: undefined }, md, ctx);
  if (first) { res.action = 'create'; res.toc = first.toc; }
  return report(res, { imagesReplaced: replaced, imagesFailed: failed, verify: await verify(res) });
};

async function uploadFile(p, kind) {
  if (!p.file) throw new Error('需要 file');
  let host = p.host;
  let docId = p.docId;
  let referer;
  if (p.url) {
    const { host: h, namespace, slug } = locate(p, { needSlug: true });
    host = h;
    const d = await tryGetDoc(h, namespace, slug);
    if (!d) throw new YuqueError(404, `文档不存在：${namespace}/${slug}`);
    docId = d.id;
    referer = docUrlOf(h, namespace, d.slug);
  }
  const r = await uploadAttach({ host, docId, file: path.resolve(p.file), kind, referer, cookieFile: p.cookieFile });
  const markdown = kind === 'image' ? `![${r.name}](${r.url})` : `[${r.name}](${r.url})`;
  return { docId, url: r.url, size: r.size, markdown, imageSize: kind === 'image' ? imageSize(path.resolve(p.file)) : undefined };
}

ACTIONS['upload-image'] = (p) => uploadFile(p, 'image');
ACTIONS['upload-attachment'] = (p) => uploadFile(p, 'attachment');

// ---------------- main ----------------
async function main() {
  const [action, json] = process.argv.slice(2);
  const fn = ACTIONS[action];
  if (!fn) {
    console.log(JSON.stringify({ success: false, error: `未知 action：${action}`, actions: Object.keys(ACTIONS) }));
    process.exit(1);
  }
  let params = {};
  if (json === '-') params = JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  else if (json) params = JSON.parse(json);
  const data = await fn(params);
  console.log(JSON.stringify({ success: true, ...data }, null, 2));
}

if (require.main === module) {
  main().catch((e) => {
    console.log(JSON.stringify({ success: false, error: explainError(e) }));
    process.exit(1);
  });
}

module.exports = { ACTIONS, sheetsOf, tableToMd };

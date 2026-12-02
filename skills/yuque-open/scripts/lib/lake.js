'use strict';
/**
 * Markdown → 语雀 lake 正文。
 *
 * 为什么要自己转：用 format=markdown 上传时，语雀会丢掉高亮块、表头底色、图表渲染等富样式；
 * 而把 Markdown 原样配 format=lake 上传，换行会被吞成一整段。所以先在本地转成 lake，再以 lake 上传。
 *
 * 只输出在语雀里能稳定渲染的结构：
 *   - 标题、段落、加粗/斜体/删除线/行内代码/链接
 *   - 有序/无序列表（嵌套用 data-lake-indent）
 *   - 引用；GitHub 风格提示块 > [!NOTE] / [!TIP] / [!WARNING] / [!CAUTION] / [!IMPORTANT] → 语雀高亮块
 *   - 表格（浅蓝表头）
 *   - 代码块 → codeblock 卡片；mermaid / plantuml → diagram 卡片（会真正画成图）
 *   - 分割线 → hr 卡片（裸 <hr> 在阅读态不显示）
 *   - 远程图片 → image 卡片（裸 <img> 会被丢弃）
 * 不输出 div 盒子、<pre><code>、自定义字号——这些会被语雀拍平或降级。
 */

const ALERT_CLASS = {
  NOTE: 'info',
  TIP: 'tips',
  IMPORTANT: 'success',
  WARNING: 'warning',
  CAUTION: 'danger',
};
const ALERT_COLORS = ['tips', 'info', 'success', 'warning', 'danger', 'color1', 'color2', 'color3', 'color4', 'color5'];

const DIAGRAM_TYPE = { mermaid: 'mermaid', plantuml: 'puml', puml: 'puml', uml: 'puml' };
const CODE_MODE_ALIAS = {
  js: 'javascript', ts: 'typescript', sh: 'shell', bash: 'shell', zsh: 'shell',
  yml: 'yaml', py: 'python', md: 'markdown', text: 'plain', txt: 'plain', '': 'plain',
};
const TABLE_HEADER_BG = '#D9EAFC';

let idSeq = 0;
function genId(prefix = 'u') {
  idSeq += 1;
  return prefix + idSeq.toString(36) + Math.random().toString(36).slice(2, 7);
}

function card(type, name, value) {
  return `<card type="${type}" name="${name}" value="data:${encodeURIComponent(JSON.stringify(value))}"></card>`;
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function imageCard(src, alt, size) {
  const value = {
    src,
    originalType: 'url',
    status: 'done',
    style: 'none',
    title: alt || null,
    showTitle: false,
    rotation: 0,
    crop: [0, 0, 1, 1],
    id: genId('img'),
  };
  if (size && size.width && size.height) {
    const width = Math.min(size.width, 900);
    value.width = width;
    value.height = Math.round((size.height * width) / size.width);
    value.originWidth = size.width;
    value.originHeight = size.height;
  }
  return card('inline', 'image', value);
}

function codeCard(lang, code, title) {
  const key = (lang || '').toLowerCase();
  const value = { mode: CODE_MODE_ALIAS[key] || key || 'plain', code, heightLimit: true, id: genId('c') };
  if (title) { value.name = title; value.title = title; }
  return card('inline', 'codeblock', value);
}

function diagramCard(type, code) {
  const value = { type, code, id: genId('d') };
  if (type === 'puml') { value.url = null; value.margin = { top: true, bottom: true }; }
  return card('block', 'diagram', value);
}

function hrCard() {
  return card('block', 'hr', { id: genId('hr') });
}

/**
 * 行内 Markdown → lake HTML。
 * @param {string} text
 * @param {object} ctx  { images: { [url]: {width,height} } } 可选，用来给图片卡片补尺寸
 */
function inline(text, ctx = {}) {
  const slots = [];
  const keep = (html) => `\u0000${slots.push(html) - 1}\u0000`;

  let s = String(text);
  // 行内代码优先占位，里面的 * _ [ 都不再解析
  s = s.replace(/(`+)([\s\S]*?[^`])\1(?!`)/g, (_, __, code) => keep(`<code>${escapeHtml(code.trim())}</code>`));
  // 图片
  s = s.replace(/!\[([^\]]*)\]\(\s*(?:<([^>]+)>|([^)\s]+))(?:\s+"[^"]*")?\s*\)/g, (_, alt, a, b) =>
    keep(imageCard(a || b, alt, (ctx.images || {})[a || b])));
  // 链接（文字部分继续解析粗体等）
  s = s.replace(/\[([^\]]+)\]\(\s*(?:<([^>]+)>|([^)\s]+))(?:\s+"[^"]*")?\s*\)/g, (_, label, a, b) =>
    keep(`<a href="${escapeHtml(a || b)}" target="_blank">${inline(label, ctx)}</a>`));
  // 裸链接 <https://...>
  s = s.replace(/<(https?:\/\/[^>\s]+)>/g, (_, href) => keep(`<a href="${escapeHtml(href)}" target="_blank">${escapeHtml(href)}</a>`));

  s = escapeHtml(s);
  s = s.replace(/\*\*(?=\S)([\s\S]*?\S)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/(^|[^\w])__(?=\S)([\s\S]*?\S)__(?!\w)/g, '$1<strong>$2</strong>');
  s = s.replace(/~~(?=\S)([\s\S]*?\S)~~/g, '<del>$1</del>');
  s = s.replace(/(^|[^\w*])\*(?=[^\s*])([^*]*?[^\s*])\*(?![\w*])/g, '$1<em>$2</em>');
  s = s.replace(/(^|[^\w])_(?=[^\s_])([^_]*?[^\s_])_(?!\w)/g, '$1<em>$2</em>');
  // 行尾两个空格或反斜杠 = 硬换行
  s = s.replace(/( {2,}|\\)\n/g, '<br />');

  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => slots[Number(i)]);
}

const CJK = /[\u3000-\u303f\u3400-\u9fff\uff00-\uffef]/;
function joinSoftLines(lines) {
  let out = '';
  for (const raw of lines) {
    const line = raw.replace(/^\s+/, '');
    if (!out) { out = line; continue; }
    if (/( {2,}|\\)$/.test(out)) { out += '\n' + line; continue; }
    const a = out.trimEnd().slice(-1);
    const b = line.charAt(0);
    out = out.trimEnd() + (CJK.test(a) && CJK.test(b) ? '' : ' ') + line;
  }
  return out;
}

const RE = {
  fence: /^(\s*)(`{3,}|~{3,})\s*([\w+#.-]*)\s*(.*)$/,
  heading: /^(#{1,6})\s+(.*?)\s*#*\s*$/,
  hr: /^\s{0,3}([-*_])(\s*\1){2,}\s*$/,
  list: /^(\s*)([-*+]|\d+[.)])\s+(.*)$/,
  quote: /^\s{0,3}>\s?(.*)$/,
  tableSep: /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/,
};

function splitRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  const cells = [];
  let cur = '';
  let inCode = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '`') inCode = !inCode;
    if (ch === '\\' && s[i + 1] === '|') { cur += '|'; i++; continue; }
    if (ch === '|' && !inCode) { cells.push(cur.trim()); cur = ''; continue; }
    cur += ch;
  }
  cells.push(cur.trim());
  return cells;
}

function textWidth(s) {
  let w = 0;
  for (const ch of String(s).replace(/[*_`~]|\[|\]\([^)]*\)/g, '')) w += CJK.test(ch) ? 2 : 1;
  return w;
}

function table(header, aligns, rows, ctx) {
  const n = header.length;
  const norm = (r) => Array.from({ length: n }, (_, i) => r[i] ?? '');
  const all = [header, ...rows.map(norm)];
  const widths = Array.from({ length: n }, (_, c) => {
    const max = Math.max(...all.map((r) => textWidth(r[c] || '')));
    return Math.max(90, Math.min(400, max * 8 + 32));
  });
  const total = widths.reduce((a, b) => a + b, 0);
  const align = (c) => (aligns[c] ? ` style="text-align: ${aligns[c]}"` : '');
  const th = header
    .map((cell, c) => `<td style="background-color: ${TABLE_HEADER_BG}"><p${align(c)}><strong>${inline(cell, ctx)}</strong></p></td>`)
    .join('');
  const trs = rows
    .map((r) => `<tr>${norm(r).map((cell, c) => `<td><p${align(c)}>${inline(cell, ctx)}</p></td>`).join('')}</tr>`)
    .join('');
  return `<table class="lake-table" margin="true" style="width: ${total}px"><colgroup>${widths
    .map((w) => `<col width="${w}" />`)
    .join('')}</colgroup><tbody><tr>${th}</tr>${trs}</tbody></table>`;
}

function isBlockStart(line, next) {
  return (
    RE.fence.test(line) || RE.heading.test(line) || RE.hr.test(line) || RE.list.test(line) ||
    RE.quote.test(line) || (line.includes('|') && next !== undefined && RE.tableSep.test(next))
  );
}

function blocks(lines, ctx) {
  const out = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i++; continue; }

    // 代码块
    const fm = line.match(RE.fence);
    if (fm) {
      const fence = fm[2];
      const lang = fm[3];
      const title = fm[4].replace(/^title=["']?|["']$/g, '').trim();
      const indent = fm[1].length;
      const body = [];
      i++;
      while (i < lines.length && !new RegExp(`^\\s*${fence[0]}{${fence.length},}\\s*$`).test(lines[i])) {
        body.push(lines[i].slice(Math.min(indent, lines[i].length - lines[i].trimStart().length)));
        i++;
      }
      i++; // 跳过收尾 fence
      const code = body.join('\n');
      const dt = DIAGRAM_TYPE[lang.toLowerCase()];
      out.push(dt ? diagramCard(dt, code) : codeCard(lang, code, title));
      continue;
    }

    const hm = line.match(RE.heading);
    if (hm) {
      out.push(`<h${hm[1].length}>${inline(hm[2], ctx)}</h${hm[1].length}>`);
      i++;
      continue;
    }

    if (RE.hr.test(line)) { out.push(hrCard()); i++; continue; }

    // 表格
    if (line.includes('|') && i + 1 < lines.length && RE.tableSep.test(lines[i + 1])) {
      const header = splitRow(line);
      const aligns = splitRow(lines[i + 1]).map((c) =>
        c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : '');
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim() && lines[i].includes('|')) { rows.push(splitRow(lines[i])); i++; }
      out.push(table(header, aligns, rows, ctx));
      continue;
    }

    // 引用 / 提示块
    if (RE.quote.test(line)) {
      const inner = [];
      while (i < lines.length && lines[i].trim() && RE.quote.test(lines[i])) {
        inner.push(lines[i].match(RE.quote)[1]);
        i++;
      }
      const am = (inner[0] || '').match(/^\[!(\w+)\]\s*(.*)$/);
      const alertClass = am && (ALERT_CLASS[am[1].toUpperCase()] || (ALERT_COLORS.includes(am[1]) ? am[1] : null));
      if (alertClass) {
        const rest = am[2] ? [am[2], ...inner.slice(1)] : inner.slice(1);
        out.push(`<blockquote class="lake-alert lake-alert-${alertClass}">${blocks(rest, ctx) || '<p></p>'}</blockquote>`);
      } else {
        out.push(`<blockquote>${blocks(inner, ctx)}</blockquote>`);
      }
      continue;
    }

    // 列表：语雀 lake 的列表是扁平的，嵌套层级写在 data-lake-indent 上
    if (RE.list.test(line)) {
      const items = [];
      const baseIndent = line.match(RE.list)[1].replace(/\t/g, '    ').length;
      while (i < lines.length) {
        const m = lines[i].match(RE.list);
        if (m) {
          const ind = m[1].replace(/\t/g, '    ').length;
          items.push({ level: Math.max(0, Math.floor((ind - baseIndent) / 2)), ordered: /\d/.test(m[2]), start: parseInt(m[2], 10), text: [m[3]] });
          i++;
        } else if (lines[i].trim() && /^\s+/.test(lines[i]) && items.length) {
          items[items.length - 1].text.push(lines[i]); // 续行
          i++;
        } else {
          break;
        }
      }
      // 层级跳变时收口：level 不能比上一项多出 1 级以上
      for (let k = 1; k < items.length; k++) items[k].level = Math.min(items[k].level, items[k - 1].level + 1);
      let k = 0;
      while (k < items.length) {
        const { level, ordered, start } = items[k];
        const group = [];
        while (k < items.length && items[k].level === level && items[k].ordered === ordered) { group.push(items[k]); k++; }
        const tag = ordered ? 'ol' : 'ul';
        const attrs = [level ? ` data-lake-indent="${level}"` : '', ordered && start > 1 ? ` start="${start}"` : ''].join('');
        const lis = group
          .map((it) => {
            let t = joinSoftLines(it.text);
            const task = t.match(/^\[( |x|X)\]\s+(.*)$/);
            if (task) t = `${task[1] === ' ' ? '☐' : '☑'} ${task[2]}`;
            return `<li>${inline(t, ctx)}</li>`;
          })
          .join('');
        out.push(`<${tag}${attrs}>${lis}</${tag}>`);
      }
      continue;
    }

    // 段落
    const para = [line];
    i++;
    while (i < lines.length && lines[i].trim() && !isBlockStart(lines[i], lines[i + 1])) { para.push(lines[i]); i++; }
    out.push(`<p>${inline(joinSoftLines(para), ctx)}</p>`);
  }
  return out.join('');
}

function stripFrontmatter(md) {
  const m = md.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/);
  if (m && /^[\w-]+\s*:/m.test(m[1])) return md.slice(m[0].length);
  return md;
}

/**
 * @param {string} markdown
 * @param {object} [ctx] { images: { [src]: {width,height} } }
 * @returns {string} lake HTML
 */
function markdownToLake(markdown, ctx = {}) {
  const lines = stripFrontmatter(String(markdown).replace(/\r\n?/g, '\n')).split('\n');
  return blocks(lines, ctx);
}

/** 统计 lake 里的结构，供上传后回读对比 */
function summarizeLake(lake) {
  const count = (re) => (String(lake).match(re) || []).length;
  return {
    headings: count(/<h[1-6][\s>]/g),
    tables: count(/<table[\s>]/g),
    codeblocks: count(/name="codeblock"/g),
    diagrams: count(/name="diagram"/g),
    images: count(/name="image"/g),
    alerts: count(/class="lake-alert /g),
  };
}

module.exports = { markdownToLake, summarizeLake, inline, escapeHtml, ALERT_COLORS };

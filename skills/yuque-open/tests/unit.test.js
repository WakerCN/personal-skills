'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');

const { markdownToLake, summarizeLake, inline } = require('../scripts/lib/lake');
const { parseYuqueUrl, locate, checkPublic, checkConfirm, checkBody, imageSize, findLocalImages } = require('../scripts/lib/util');
const { sheetsOf, tableToMd } = require('../scripts/cli');

const decodeCard = (html, name) => {
  const m = html.match(new RegExp(`name="${name}" value="data:([^"]+)"`));
  return m && JSON.parse(decodeURIComponent(m[1]));
};

test('标题、段落、行内格式', () => {
  const out = markdownToLake('# 标题\n\n这是 **粗体**、*斜体*、~~删除~~、`a<b>` 和 [链接](https://example.com?a=1&b=2)');
  assert.match(out, /^<h1>标题<\/h1>/);
  assert.match(out, /<strong>粗体<\/strong>/);
  assert.match(out, /<em>斜体<\/em>/);
  assert.match(out, /<del>删除<\/del>/);
  assert.match(out, /<code>a&lt;b&gt;<\/code>/);
  assert.match(out, /<a href="https:\/\/example.com\?a=1&amp;b=2" target="_blank">链接<\/a>/);
});

test('行内代码里的星号不解析', () => {
  assert.strictEqual(inline('`**x**`'), '<code>**x**</code>');
});

test('HTML 被转义，不会注入', () => {
  const out = markdownToLake('<script>alert(1)</script>');
  assert.ok(!out.includes('<script>'));
  assert.match(out, /&lt;script&gt;/);
});

test('中文软换行直接拼接，英文加空格', () => {
  assert.strictEqual(markdownToLake('第一行\n第二行'), '<p>第一行第二行</p>');
  assert.strictEqual(markdownToLake('line one\nline two'), '<p>line one line two</p>');
});

test('代码块 → codeblock 卡片，保留原文', () => {
  const out = markdownToLake('```js\nconst a = "<x>";\n```');
  const v = decodeCard(out, 'codeblock');
  assert.strictEqual(v.mode, 'javascript');
  assert.strictEqual(v.code, 'const a = "<x>";');
  assert.ok(!out.includes('<pre'));
});

test('mermaid / plantuml → diagram 卡片', () => {
  const m = decodeCard(markdownToLake('```mermaid\nflowchart LR\n  A-->B\n```'), 'diagram');
  assert.strictEqual(m.type, 'mermaid');
  assert.strictEqual(m.code, 'flowchart LR\n  A-->B');
  const u = decodeCard(markdownToLake('```plantuml\n@startuml\n@enduml\n```'), 'diagram');
  assert.strictEqual(u.type, 'puml');
});

test('GitHub 提示块 → 语雀高亮块，普通引用保持 blockquote', () => {
  assert.match(markdownToLake('> [!TIP]\n> 小提示'), /^<blockquote class="lake-alert lake-alert-tips"><p>小提示<\/p><\/blockquote>$/);
  assert.match(markdownToLake('> [!WARNING] 注意'), /lake-alert-warning"><p>注意<\/p>/);
  assert.strictEqual(markdownToLake('> 普通引用'), '<blockquote><p>普通引用</p></blockquote>');
});

test('表格：表头底色、对齐、单元格内竖线转义', () => {
  const out = markdownToLake('| 名称 | 值 |\n|:--|--:|\n| a\\|b | `x|y` |');
  assert.match(out, /^<table class="lake-table"/);
  assert.match(out, /background-color: #D9EAFC/);
  assert.match(out, /text-align: right/);
  assert.match(out, /<p>a\|b<\/p>/);
  assert.match(out, /<code>x\|y<\/code>/);
  assert.strictEqual(summarizeLake(out).tables, 1);
});

test('列表：有序起始号、嵌套写 data-lake-indent、任务项', () => {
  const out = markdownToLake('3. 三\n4. 四\n   - 子项\n- [x] 完成');
  assert.match(out, /<ol start="3"><li>三<\/li><li>四<\/li><\/ol>/);
  assert.match(out, /<ul data-lake-indent="1"><li>子项<\/li><\/ul>/);
  assert.match(out, /<li>☑ 完成<\/li>/);
});

test('分割线 → hr 卡片；frontmatter 被剥离', () => {
  const out = markdownToLake('---\ntitle: x\n---\n正文\n\n---\n');
  assert.ok(!out.includes('title: x'));
  assert.ok(out.includes('name="hr"'));
});

test('远程图片 → image 卡片，带尺寸时按 900 宽缩放', () => {
  const out = markdownToLake('![图](https://cdn.example.com/a.png)', { images: { 'https://cdn.example.com/a.png': { width: 1800, height: 600 } } });
  const v = decodeCard(out, 'image');
  assert.strictEqual(v.src, 'https://cdn.example.com/a.png');
  assert.strictEqual(v.width, 900);
  assert.strictEqual(v.height, 300);
  assert.strictEqual(v.status, 'done');
});

test('parseYuqueUrl / locate', () => {
  assert.deepStrictEqual(parseYuqueUrl('https://www.yuque.com/u/book/my-doc?x=1'), { host: 'www.yuque.com', namespace: 'u/book', slug: 'my-doc' });
  assert.deepStrictEqual(parseYuqueUrl('https://team.yuque.com/g/b'), { host: 'team.yuque.com', namespace: 'g/b', slug: undefined });
  assert.deepStrictEqual(locate({ repo: 'u/b', slug: 's' }, { needSlug: true }), { host: undefined, namespace: 'u/b', slug: 's' });
  assert.throws(() => locate({ repo: 'bad' }), /repo/);
  assert.throws(() => locate({ repo: 'u/b' }, { needSlug: true }), /slug/);
});

test('公开到互联网必须二次确认', () => {
  assert.strictEqual(checkPublic({}), undefined);
  assert.strictEqual(checkPublic({ public: 2 }), 2);
  assert.throws(() => checkPublic({ public: 1 }), /confirmPublic/);
  assert.strictEqual(checkPublic({ public: 1, confirmPublic: true }), 1);
  assert.throws(() => checkPublic({ public: 5 }), /只接受/);
});

test('删除需 confirm，空正文需 allowEmpty', () => {
  assert.throws(() => checkConfirm({}, '删除'), /confirm/);
  checkConfirm({ confirm: true }, '删除');
  assert.throws(() => checkBody('  ', {}), /allowEmpty/);
  checkBody('', { allowEmpty: true });
});

test('findLocalImages 只挑本地路径', () => {
  const r = findLocalImages('![a](./a.png) ![b](https://x/b.png) ![c](<img/c d.png>)');
  assert.deepStrictEqual(r.map((x) => x.src), ['./a.png', 'img/c d.png']);
});

test('imageSize 读 PNG 文件头', () => {
  const f = path.join(os.tmpdir(), `yuque-open-${process.pid}.png`);
  const buf = Buffer.alloc(32);
  buf.writeUInt32BE(0x89504e47, 0);
  buf.writeUInt32BE(640, 16);
  buf.writeUInt32BE(480, 20);
  fs.writeFileSync(f, buf);
  assert.deepStrictEqual(imageSize(f), { width: 640, height: 480 });
  fs.unlinkSync(f);
});

test('表格文档：body_sheet 与 zlib 旧格式都能解析', () => {
  const a = sheetsOf({ body_sheet: JSON.stringify({ data: [{ name: 'S1', table: [['h1', 'h2'], ['1', '2']] }] }) });
  assert.strictEqual(a[0].name, 'S1');
  assert.strictEqual(tableToMd(a[0].table), '| h1 | h2 |\n| --- | --- |\n| 1 | 2 |');
  const packed = zlib.deflateSync(Buffer.from(JSON.stringify([{ name: 'Old', data: { 0: { 0: { v: 'x' }, 1: { v: 'y' } } } }]))).toString('binary');
  const b = sheetsOf({ body: JSON.stringify({ format: 'lakesheet', sheet: packed }) });
  assert.deepStrictEqual(b[0], { name: 'Old', table: [['x', 'y']] });
});

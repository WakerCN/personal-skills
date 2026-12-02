---
name: yuque-open
description: >
  语雀（yuque.com）文档操作客户端，只依赖一个语雀 API Token。支持读取文档和表格、搜索、列知识库、
  查看/调整目录、新建/更新/删除文档、移动文档，Markdown 自动转成语雀富文本（高亮块、表格、代码块、
  mermaid 图），可选用浏览器 Cookie 上传本地图片和附件。
  当用户提到「语雀」「yuque」、给出语雀链接要求查看/修改，或要求「上传到语雀」「发到语雀」「同步到语雀」
  「语雀目录」「语雀知识库」「把这篇 md 发语雀」「语雀里插图」时使用。
metadata:
  version: 1.0.0
---

# yuque-open

零依赖 Node 脚本（Node ≥ 18；从浏览器读 Cookie 需要 Node ≥ 22），直连语雀 OpenAPI `/api/v2`。

```bash
CLI="node <本 SKILL.md 所在目录>/scripts/cli.js"
$CLI <action> '<json 参数>'        # 参数也可以 '-' 从 stdin 读
```

输出永远是 JSON：`{"success":true,...}` 或 `{"success":false,"error":"..."}`。

## 配置

| 变量 | 必需 | 说明 |
|---|---|---|
| `YUQUE_TOKEN` | 是 | 语雀「账户设置 → Token」生成，勾选需要的读写权限 |
| `YUQUE_HOST` | 否 | 默认 `www.yuque.com`；企业空间填 `xxx.yuque.com`。参数里给了语雀 URL 时以 URL 的域名为准 |
| `YUQUE_SESSION` + `YUQUE_CTOKEN` | 仅上传图片/附件 | 浏览器 Cookie `_yuque_session` 和 `yuque_ctoken`，见下方「拿 Cookie」 |

没有 `YUQUE_TOKEN` 时先让用户配置，不要尝试别的认证方式。公网语雀生成 Token 可能需要会员，用户说生成不了时如实说明。

## 意图 → action

| 用户意图 | action | 关键参数 |
|---|---|---|
| 确认 Token 是谁 | `whoami` | — |
| 列知识库 | `list-repos` | `owner`（默认自己）、`group:true` 表示团队 |
| 新建知识库 | `create-repo` | `name`、`slug`、`public`（默认 0 私密） |
| 删除知识库 | `delete-repo` | `repo`、`confirm:true` ⚠️ |
| 列文档 | `list-docs` | `repo` 或 `url` |
| 读文档 | `get-doc` | `url`；`sheet`（表格：名称 / 序号 / `all`）；`lake:true` 取富文本源；`out` 写文件 |
| 搜索 | `search` | `query`、`scope`（如 `user/book`）、`type`（默认 doc） |
| 看目录 | `get-toc` | `repo`；`search` 按标题过滤；`parentUuid` 只看某层 |
| 新建 / 更新文档 | `upload` | 见下方「写文档」 |
| 正文含本地图片 | `upload-with-images` | 同 `upload`，必须用 `file` |
| 移动文档 | `move-node` | `repo`、`docId`、`targetUuid` 或 `root:true`、`position: append/prepend` |
| 目录增删改（分组、链接、重命名） | `update-toc` | `action`、`mode`、`targetUuid`、`nodeUuid`、`type`、`title` |
| 删除文档 | `delete-doc` | `url`、`confirm:true` ⚠️ |
| 上传图片 / 附件 | `upload-image` / `upload-attachment` | `file`、`url`（挂在哪篇文档名下） |
| 只看转换结果 | `md2lake` | `file` 或 `body`、`out` |

`url` 统一写成 `https://<域名>/<用户或团队>/<知识库>[/<文档 slug>]`；也可以用 `repo: "user/book"` + `slug`。

## 写文档（upload）

```bash
# 新建到知识库根层
$CLI upload '{"repo":"me/notes","title":"周报","slug":"weekly-1202","file":"./weekly.md"}'
# 新建为某篇文档的子文档
$CLI upload '{"url":"https://www.yuque.com/me/notes/parent-doc","parent":true,"title":"子文档","file":"./a.md"}'
# 放进目录分组（先 get-toc 拿分组 uuid），新的放最前
$CLI upload '{"repo":"me/notes","title":"x","file":"./x.md","parentUuid":"<uuid>","position":"prepend"}'
# 更新已有文档
$CLI upload '{"url":"https://www.yuque.com/me/notes/weekly-1202","file":"./weekly.md","overwrite":true}'
```

规则：
- **默认把 Markdown 在本地转成语雀 lake 再上传**，这样高亮块、表格、mermaid 才能保留。用户明确不要美化时传 `"beautify": false`（交给语雀自己转 Markdown）；手上已经是 lake 源（比如 `get-doc` 的 `lake:true` 结果）时传 `"format": "lake"`。不要把 Markdown 配 `format: "lake"` 上传，换行会被吞成一整段。
- `url` 指向一篇已存在的文档、又没写 `parent:true`，就是更新那篇文档。更新必须带 `overwrite:true`；会先把原正文备份到当前目录（或 `backupDir`）的 `<slug>.bak-<时间>.lake.html`。
- 不传 `public` 时：新建沿用知识库默认可见性，更新沿用原值。不要自己猜一个值填进去。
- 新建后脚本会自动挂进目录并回读校验；返回的 `verify.ok` 为 false 时，把 `diff` 告诉用户，说明哪类结构被语雀吞掉了。
- 正文里有本地图片 `![](./a.png)` 时 `upload` 会拒绝，改用 `upload-with-images`：先建文档拿 docId，再把图片逐张传到语雀 CDN，最后回写正文。单张失败不会中断，看返回的 `imagesFailed`。

支持的 Markdown 写法（会转成语雀原生样式）：

| Markdown | 语雀效果 |
|---|---|
| `> [!TIP]` / `[!NOTE]` / `[!IMPORTANT]` / `[!WARNING]` / `[!CAUTION]` | 高亮块（tips / info / success / warning / danger） |
| `> [!color1]` … `[!color5]` | 彩色高亮块 |
| 表格 | 浅蓝表头、按内容估算列宽、支持 `:--:` 对齐 |
| ```` ```lang ```` | 代码块卡片；```` ```js title=示例 ```` 显示标题 |
| ```` ```mermaid ```` / ```` ```plantuml ```` | 文本绘图卡片，阅读态直接渲染成图 |
| `---` | 分割线 |
| 嵌套列表、`- [x]` 任务项 | 缩进列表；任务项显示 ☐ / ☑ |

## 拿 Cookie（只有上传图片 / 附件需要）

语雀上传接口不接受 Token，只认浏览器登录态。`_yuque_session` 是 httpOnly，**页面里 `document.cookie` 读不到**，只能从浏览器的 Cookie 接口拿：

1. 用户已经配了 `YUQUE_SESSION` / `YUQUE_CTOKEN` → 直接用。
2. 有带远程调试端口的 Chrome / Edge（`--remote-debugging-port=9222`）且已登录语雀：
   ```bash
   node scripts/cookie-from-cdp.js --port 9222 --check     # 只看长度，确认拿得到
   eval "$(node scripts/cookie-from-cdp.js --port 9222)"   # 注入当前 shell，再调 upload-*
   ```
3. 你手上有浏览器自动化工具时，用它的 Cookie 接口读取，再通过环境变量传给脚本：Playwright `context.cookies("https://www.yuque.com")`，Chrome DevTools MCP / CDP `Storage.getCookies`，或同类工具。浏览器未登录时，打开语雀登录页让用户自己完成登录，不要代填账号密码。
4. 都不行 → 告诉用户在浏览器开发者工具 Application → Cookies 里复制这两个值，配成环境变量。

Cookie 等同登录凭据：不要打印明文、不要写进仓库或日志、不要发给第三方。用完的 `cookieFile` 提醒用户删除。

## 红线

- 删除文档 / 知识库、从目录移除节点：先向用户确认，再带 `confirm:true`。
- 公开到互联网（`public:1`）：先告诉用户「执行后任何人都能通过链接访问」，用户明确同意后再带 `confirmPublic:true`；执行后汇报链接。
- 更新时正文为空会清空线上文档，脚本会拒绝；确实要清空才带 `allowEmpty:true`。
- 改可见性、改 slug 也要带完整正文，语雀会把缺省的 body 当成空值。
- 写完以 `verify` 和回读为准，不要只看 `success`。

## 常见错误

| 报错 | 处理 |
|---|---|
| `HTTP 401` | Token 无效或过期，让用户重新生成 |
| `HTTP 403 / 404` | 语雀对「无权限」也可能回 404。核对 URL、slug，Token 账号是否是知识库成员，`YUQUE_HOST` 是否和知识库域名一致 |
| `HTTP 429` | 已自动重试 2 次，稍后再试 |
| 上传图片 `400 referer invalid` / `401` | Cookie 失效或和域名不匹配，重新从浏览器读取 |
| `move-node` 回读校验失败 | 把返回的当前父节点告诉用户，用 `get-toc` 查实际位置 |

接口细节和已知坑见 `references/api.md`。

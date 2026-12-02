## 用到的接口

Token 链路，请求头 `X-Auth-Token: <YUQUE_TOKEN>`，前缀 `https://<host>/api/v2`：

| action | 接口 |
|---|---|
| whoami | `GET /user` |
| list-repos | `GET /users/{login}/repos`，团队 `GET /groups/{login}/repos` |
| create-repo | `POST /users/{login}/repos` / `POST /groups/{login}/repos`，body `{name, slug, description, public, type:"Book"}` |
| delete-repo | `DELETE /repos/{namespace}` |
| list-docs | `GET /repos/{namespace}/docs?offset=&limit=` |
| get-doc | `GET /repos/{namespace}/docs/{slug}?raw=1`，取 `body`（Markdown）、`body_lake`、`body_sheet`、`body_html` |
| search | `GET /search?q=&type=doc&scope=&offset=` |
| get-toc | `GET /repos/{namespace}/toc` |
| update-toc / move-node | `PUT /repos/{namespace}/toc`，body `{action, action_mode, target_uuid, node_uuid, doc_ids, type, title, url}` |
| upload（新建） | `POST /repos/{namespace}/docs`，body `{title, slug, body, format, public}` |
| upload（更新） | `PUT /repos/{namespace}/docs/{id}` |
| delete-doc | `DELETE /repos/{namespace}/docs/{id}` |

Cookie 链路（Token 调用返回 403）：

| action | 接口 |
|---|---|
| upload-image / upload-attachment | `POST https://<host>/api/upload/attach?attachable_type=Doc&attachable_id={docId}&type=image|attachment&ctoken={ctoken}`，multipart 字段 `file`；请求头带 `Cookie: _yuque_session=…; yuque_ctoken=…`、`Origin`、`Referer` |

## 已知的坑

- **Markdown 配 `format: "lake"`**：语雀按 lake 原样存，换行全没了。要么本地转 lake，要么 `format: "markdown"`。
- **`format: "markdown"` 会丢样式**：高亮块、表头底色、mermaid 渲染都没有，这是本 skill 默认本地转 lake 的原因。
- **lake 里不认的写法**：`<pre><code>` 会降级成行内代码，`div` 盒子会被拍平，裸 `<img>` 和裸 `<hr>` 在阅读态不显示。代码块、图片、分割线都必须写成 `<card>`。
- **mermaid 必须是 `diagram` 卡片**：写成 `codeblock` 卡片配 `mode: mermaid` 只会显示源码。PlantUML 的 `type` 是 `puml`。
- **列表是扁平的**：嵌套用 `<ul data-lake-indent="1">`，语雀渲染成 `ne-level="1"`。
- **移动已挂载的文档**：直接 `appendNode` 到另一个父节点会返回成功但不生效，必须先 `removeNode` 再 `appendNode`（`move-node` 已封装并回读校验）。
- **`appendNode` 默认放到末尾**：按时间倒序的目录（周报、月度归档）用 `position: "prepend"`。
- **`PUT` 缺省字段按空值处理**：只改 `public` 或 `slug` 也要带完整 `body`，否则正文被清空。
- **新建文档不一定自动进目录**：脚本新建后会查目录，没有就挂载。
- **403 和 404 不可区分**：语雀对无权访问的资源也可能回 404。
- **新文档搜不到**：搜索有索引延迟，刚写入的文档稍后才能搜到。
- **上传图片的 Referer**：只带 `Origin` 也会 `400 referer invalid`，两个都要带。
- **`get-doc` 的 `body` 不含卡片**：要检查视频、图片等卡片结构，用 `lake: true` 读 `body_lake`。

## lake 卡片格式

```html
<card type="inline" name="codeblock" value="data:<encodeURIComponent(JSON)>"></card>
<card type="block" name="diagram" value="data:{type:'mermaid'|'puml', code, id}"></card>
<card type="inline" name="image" value="data:{src, width, height, originWidth, originHeight, status:'done', ...}"></card>
<card type="block" name="hr" value="data:{id}"></card>
<blockquote class="lake-alert lake-alert-tips">…</blockquote>   <!-- tips/info/success/warning/danger/color1~5 -->
```

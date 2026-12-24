# personal-skills

个人的 Claude Code / Codex 技能集。每个技能一个目录，`SKILL.md` 是入口，frontmatter 里写 `name` 和 `description`。

| 技能 | 用途 | 触发 |
|---|---|---|
| `learn-by-practice` | 围绕指定材料逐题诊断、练习与反馈 | 「learn by practice」/「learn-by-practice」 |
| `yuque-open` | 语雀文档读写、目录、Markdown 美化上传；只需 `YUQUE_TOKEN`，可选 Cookie 传图 | 「语雀」「yuque」「上传到语雀」 |
| `ww-excalidraw` | 语义化手绘解释图、PNG 与可编辑源文件（含离线渲染管线与自检门禁） | 「Excalidraw」「手绘解释图」「结尾配图」 |

## 在 Multica 里安装

```bash
multica skill import --url github.com/WakerCN/personal-skills/tree/main/skills/learn-by-practice
multica skill import --url github.com/WakerCN/personal-skills/tree/main/skills/yuque-open
multica skill import --url github.com/WakerCN/personal-skills/tree/main/skills/ww-excalidraw
```

导入后记得把技能绑定到目标 agent：

```bash
multica agent skills add <agent-id> --skill-ids <skill-id>
```

## 在 Multica 里更新

改完推送，然后刷新（保留技能 id 和绑定关系）：

```bash
multica skill refresh <skill-id>
```

## 在本机 Claude Code / Codex 里安装

```bash
npx skills add WakerCN/personal-skills --skill learn-by-practice -g
npx skills add WakerCN/personal-skills --skill yuque-open -g
npx skills add WakerCN/personal-skills --skill ww-excalidraw -g
```

`yuque-open` 需要先配置 `export YUQUE_TOKEN=<语雀 Token>`，企业空间再加 `YUQUE_HOST`，详见 `skills/yuque-open/SKILL.md`。

`ww-excalidraw` 自带离线渲染产物（`render/www/` 的 Excalidraw bundle 与中文字体），只需要 Node.js 20+、本机 Chrome/Edge，以及 `render/` 下执行一次 `npm ci` 装 `puppeteer-core`。用法与硬要求见 `skills/ww-excalidraw/SKILL.md`，渲染流程：场景脚本 → `render/check.mjs` 自检 → `render/render.mjs` 出 PNG。

## 维护约定

- 一个技能一个目录：`skills/<name>/SKILL.md`，附属文件放同目录。
- 改技能内容直接提交到 `main`；多机同时改时开分支走 PR。
- 安装目录里的改动不会回传，改动请提交到这里。

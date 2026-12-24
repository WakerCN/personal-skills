# ww-excalidraw（本机完整版）

标注「魏威」回答配图用的 Excalidraw 技能：写场景脚本 → `render/check.mjs` 结构自检 → `render/render.mjs` 出 2× PNG，交付 PNG（≤1 MB）+ `.excalidraw` 源文件。

## 目录

| 路径 | 说明 |
|---|---|
| `SKILL.md` | 硬要求、工作流、文字排版铁律、JSON 坑、自检判读（规则唯一事实源） |
| `scripts/scene-template.mjs` | 通用场景骨架（T/S/AR/LN/IMG/CROSS/CHECK/STEP 等 helper） |
| `scripts/scene-timeline.mjs` | 竖版窄时间线骨架（EDGE_X=24，卡片等宽到全图最长文字，右侧图标收进同一竖列） |
| `scripts/scene-xia410.mjs` | 旧版示例场景脚本 |
| `scripts/round-icons.py` | 把 `WW-Icon` / `icons-fetched` 原图加工成圆角 + 外描边 + glyph 留白缓存 `icons-rounded/` |
| `scripts/icons-rounded/` | 已加工好的 256px 圆角图标缓存（`IMG()` 默认读这里） |
| `scripts/icons-fetched/` | `render/fetch-icon.mjs` 抓到的外部品牌图标与 `sources.json` 台账 |
| `render/check.mjs` | 结构自检：文字溢出/压字/重叠/手写体/带圈数字/对齐/图标留白/卡片留白（CARD_HOLE、CARD_SLACK）/卡片右侧图标列对齐（CARD_ICON_COL）/分区墨迹 |
| `render/render.mjs` | 离线渲染（内置 `check.mjs --static-only` 硬门禁，不过拒绝出图） |
| `render/fetch-icon.mjs` | 外部品牌图标四层兜底：WW-Icon → simple-icons → 官网 favicon → 文字徽标 |
| `render/www/` | 打包好的 Excalidraw 0.18 bundle（`lib.js`）、中文字体缓存（`fonts/`）与 `index.html` |
| `examples/` | 完整样例：`xia-410-cc-switch`（通用卡片图）、`xia-477-timeline`（竖版时间线） |

## 依赖与路径

- 本机渲染需要 Node.js 20+、本机 Chrome（`/Applications/Google Chrome.app/Contents/MacOS/Google Chrome`）以及 `render/` 下的 `puppeteer-core`：
  ```bash
  cd render && npm ci
  ```
- `WW-Icon` 原图目录默认 `/Users/starone/Desktop/图片素材/WW-Icon`（`round-icons.py`、`fetch-icon.mjs`、`scene-*.mjs` 里的常量）。
  换机器时改这几个脚本顶部的路径常量，或只依赖已提交的 `scripts/icons-rounded/` 缓存。
- 用法见 `SKILL.md`。

---
name: ww-excalidraw
description: >
  给魏威的回答末尾配 Excalidraw 手绘图（.excalidraw 源文件 + PNG 渲染件），
  要求画面里有具体形象的语义素材——真实产品 logo、红叉绿勾、删除线、虚线占位→实物这类
  图形化表达，而不是一排排同色卡片。适合"说明这轮做了什么""把 issue 里的概念画给人看"。
  **回答结尾默认就画一张**，不需要用户点名——只要有改动、交付，或要讲清概念 / 流程 / 结构关系，
  直接按本 skill 出图；只有纯措辞修正、单步事实查询、讨论中间回合这三类不画（判据见 ww-core『回答默认配 Excalidraw 图』）。
  用户说"画个 Excalidraw""结尾补个图""用图说明一下""把这个概念画出来"时同样触发。
  内置离线渲染管线（Excalidraw bundle + 中文字体 + headless Chrome → PNG），
  render 自带硬门禁（出图前先跑 check，不过就拒绝渲染），
  以及不用肉眼看图的结构自检（文字溢出检测含纵向 + 元素重叠四类 + 分区墨迹比例 + 图标四周留白）。
---

# ww-excalidraw · 回答末尾的 Excalidraw 配图

## 硬要求（魏威 2026-11-22 定）

1. **默认就画（判据见 ww-core『回答默认配 Excalidraw 图』，2026-12-14 / XIA-630 改回默认）** —— 回答结尾默认补一张 Excalidraw，说明这轮做了什么，或讲解 issue 里的概念。只有纯措辞修正、单步事实查询、讨论中间回合这三类不画；不画也不必写理由。
2. **不许是卡片的堆叠** —— 画面必须有具体、形象、语义化的素材：
   - 真实产品 logo（`~/Desktop/图片素材/WW-Icon/` 里已有 mirage / command-code / jarvis / kiro / 语雀 / 微信 等）
   - 图形化判定：红叉 = 删掉、绿勾 = 保留、删除线 = 废弃改名、虚线空框 → 箭头 → 真实图标 = 补齐
   - 具象比喻：配电盘、水管、闸门、排队窗口
   - 同色圆角矩形排成一行一行，是最差解，不要交这个
   - **指定 logo 映射**（魏威 2026-11-30 / XIA-488 定）：商家微信小程序（`AppPowerMerchantWXSS`）一律 `IMG("小哈商家端微信")`（源图 `ww-icon/小哈商家端微信.png`），**禁用** `小哈商户小程序`
   - **外部品牌图标默认自己去取，不要等魏威点名**（魏威 2026-12-13 / XIA-627 定）：画任何外部产品（GitHub / OpenAI / 钉钉 / Figma / Slack 这类）之前，先跑一次
     `node render/fetch-icon.mjs <stem> [--slug x] [--domain x]`
     四层兜底、命中即停：`WW-Icon/` → simple-icons（`cdn.jsdelivr.net/npm/simple-icons@16`）→ 官网 favicon / apple-touch-icon → 文字徽标。stdout 一行 JSON `{stem, tier, file|badge, srcSize}`，取不到时 `tier=badge`、退出码仍为 0，**不要因为取不到就停下问人**。
     取到的图落在 `scripts/icons-fetched/`（**绝不写进 `WW-Icon/`**，那是魏威手工维护的目录），来源记在 `scripts/icons-fetched/sources.json`（`tier/url/slug/hex/srcSize/fetchedAt/sha256`），随后自动跑 `round-icons.py --src icons-fetched --out icons-rounded` 出圆角缓存。
     官网层三道约束：必须 HTTPS；必须由首页 `<link rel=icon|apple-touch-icon>` 声明（信任锚是声明，不是域名，`gw.alicdn.com`、`a.slack-edge.com` 这类品牌自家 CDN 照收）；**源图长边 <64px 直接拒**、降下一候选，全不够才退 badge——32px 的 favicon 放大到 512 必糊。台账无 `srcSize` 的历史条目按不可信重取；退 badge 时会清掉旧的 `icons-fetched/<stem>.png` 与 `icons-rounded/<stem>@256.png`，避免 `IMG()` 捞到上一版糊图。
     **允许不完美**：品牌对、版本或官方色旧一点都可以接受。**不允许**用 Excalidraw 自带图形拼一个「看着像」的标记冒充官方 logo（这正是 XIA-602 报的原缺陷）。
     取不到就画文字徽标：`BADGE(id, x, y, size, "品牌名")`（虚线圆角框 + 品牌名，`fontFamily 2`），回复里写一句「X 未取到官方图标，用文字徽标」。
     **内部系统也去抓，不是只从 `WW-Icon/` 取**（魏威 2026-12-28 / XIA-727 定，取代 XIA-627「禁止联网抓」例外）：Metis、Atlas、小哈系列、SET、风险平台这类公司内部系统，`WW-Icon/` 里没有时**要去该平台的内网页面找真 logo**，不是直接画文字胶囊。链路：`WW-Icon/` →（缺失时）打开该平台内网页面取 favicon 或页头 logo → `PILL`/`BADGE`。
     - 只允许公司内网域名（`*.hellobike.cn` / `*.hellobike.com`），禁止把内部系统的抓取请求发到外网；simple-icons 这类公网库对内部系统必然查不到，直接跳过该层。
     - 内部平台多为 SPA：`<link rel="icon">` 常是 Vite 脚手架的 `vite.svg` 默认图标（长边够但是假 logo），**不可采信**；真实 logo 是 JS 渲染的页头图（`img[alt="logo"]` / 页头首个 `<img>`），要开浏览器读 DOM 才拿得到（用 `ego-browser`）。别只跑 `fetch-icon.mjs` 的静态 `<link>` 解析就当抓过了。
     - 取到的图落 `scripts/icons-fetched/` 并在 `sources.json` 记来源（`tier: "site"` + 真实 url）；随后跑 `round-icons.py --src icons-fetched --out icons-rounded`。
     - 真取不到（页面需登录、logo 是纯文字、图 <64px）才退回 `PILL()`/`BADGE()`，并在回复里说明抓过哪个页面、为什么没拿到。
     魏威想换图时，把正确的图丢进 `WW-Icon/`，第 1 层自动命中覆盖，不用改脚本。
   - **阶段 / 关卡类卡片：顶部一个「阶段语义 icon」大号居中，文字在下面居中（两行式）**（魏威 2026-12-17 第④轮定）：
     - 卡片顶部放一个**代表这个阶段整体含义**的 icon（如需求评审 = 文档 + 绿勾、方案评审 = 架构框图、AI 单元测试 = 烧瓶 + 绿勾、提测 CR = 放大镜 + `</>`、接口深度测试 = 对插接口 + 往返箭头），**icon 要比文字大**（64px 对 20px 字），**icon 在上、阶段名文字在下且水平居中**；下面再排 skill 名 / 执行者 / 纯文字说明
     - 这类概念性阶段 icon 可以用 Excalidraw 基础形状手绘（`RECT`/`ELL`/`LINE`/`CHECK`），它表达的是「这个阶段在干什么」，**不是**品牌 logo；「禁止手绘冒充**品牌 logo**」那条禁令只管 logo，两者别混
     - **工具 / 平台 / 梯队名单用纯文字**，不要在每个梯队行里再堆一排小 logo（魏威第④轮：小图标太多反而乱）；只有画到具体工具/系统本身、或整张图的核心比喻对象时才用真实 logo（如闸门上的 Metis）
     - 确实需要展示平台 logo 时（非梯队名单场景）：真实 logo 一律挂在对得上名字的位置；先按链路取图（`WW-Icon/` → `fetch-icon.mjs` → 内部系统开浏览器读内网页面 DOM → `BADGE`/`PILL`），**内部系统也照此自己抓，不要因为是内部系统就直接画 `PILL()`**；确实没有官方图标的平台才用 `PILL()` 虚线文字胶囊，不要拿同名近似图标顶替（举例：GitHub Copilot 的图标 ≠ 通知里的「Pilot 平台」）
     - 取图链路照旧：`WW-Icon/` → `fetch-icon.mjs`（simple-icons → 官网 favicon → 徽标）→ 内部系统缺图时开浏览器读内网页面取 logo → `BADGE`/`PILL`
   - **logo 一律带圆角 + 外描边**（魏威 2026-11-23 定）：Excalidraw 的 image 元素没有 roundness 属性，方角贴图在白底上边界发飘，所以圆角必须在 PNG 侧做掉。画图脚本的 `IMG()` 默认读 `scripts/icons-rounded/{stem}@256.png`（`round-icons.py` 产出：等比裁切 → alpha 圆角蒙版 → 4x 超采样 → 叠一层 `#ced4da` 2px 外描边）。`WW-Icon/` 新增 logo 后先跑一次 `python3 scripts/round-icons.py`（增量，源图没变自动跳过），再画。只有要刻意展示「改前方角样子」时才用原始目录。
   - **logo 四周必须留白**（魏威 2026-11-25 定 / XIA-443）：只做圆角不够——glyph 类（deepseek / figma / 钉钉 这种透明底字形）被 `ImageOps.fit` 铺满画布后，标记贴住四边，圆角一裁还切掉笔画出头，看着局促不规整。`round-icons.py` 现在按类分别处理：**plate**（满幅色板，如 claude / omp / 语雀 / 微信 / multica）保持满幅；**glyph** 先 alpha 紧致裁切，再等比缩到画布 **74%**（`GLYPH_BOX`）居中放到透明画布，四周留 ~13%。分类靠「内缩 4% 中心区不透明覆盖率 ≥0.85」，不依赖文件名清单。
     **这是硬门，不是建议**：`render/check.mjs` 会实测场景里每张嵌入 PNG 的 alpha 边距，glyph 类 <8% 直接 `exit 1`（`STATIC icon_padding` 一行给出每张图的 `kind / coverage / margin`）。刻意要展示改前贴边样子的 `IMG_RAW` 场景，在 scene 里显式声明 `customData.iconPaddingSkip: ["file_xxx"]` 放行。
3. **文字一律用无衬线体，禁止手绘风**（魏威 2026-11-24 定）：Excalidraw 的 `fontFamily` 取值为
   `1`=Virgil（手写体）、`2`=Helvetica（无衬线）、`3`=Cascadia（等宽）、`5`=Excalifont。
   **正文一律用 `2`**；中文会 fallback 到「小赖体」，同样是手写风，小字号 + 中英混排时笔画发虚、远看糊成一团。
   模板里已抽成 `const FONT = 2;`，`T()` / `S()` 直接引用它，不要在场景脚本里写死数字。
   只有刻意的装饰性标语才用 `FONT_HAND`（=1）。
4. **要快** —— 不要为了画图反复调参、反复看图。
5. **卡片里别把标题居中又叠独立文字** —— 见下方「文字排版三条铁律」。
6. **文字不许压图形**（魏威 2026-12-06 / XIA-559 定）：
   - 独立文字只能摆在图形外的空白带，不许骑在矩形 / 圆角块 / 书脊 / 图标边上，哪怕只压住一条边
   - 线 / 箭头不许横穿文字，也不许从文字块中间穿过去；要连就先绕开文字再拐
   - **线 / 箭头同样不许穿实心图形**（书脊、卡片、图标）：横穿三根书脊的箭头照样是缺陷，判定按折线实际走向，
     不靠包围盒（`STROKE_THROUGH_SHAPE`）
   - **绑定文字放不进容器也算缺陷**：横向超宽只是换行（warn），**纵向塞不下**（行数 × 字号 × 1.28 > 容器高 − 12）
     会被 Excalidraw 截断或溢出框外，直接 fail。别用「把容器做扁」省纵向空间
   - **合法的只有一种**：`containerId` 绑定文字落在**它自己的容器**里——这是 Excalidraw 的正常结构
   - **整个落在图形里也不算压**：独立文字（或子卡片）完整包在某块矩形 / 底板里，是卡片分层，判定会自动放行；
     只要不是**骑在边线上**（一部分进、一部分出）就不报。`SHAPE_OVER_SHAPE` 同样只报"部分重叠"，
     容器套子卡片这种包含关系不报。线整条都在底板里（画在底板上的分隔线、书架构件）同理放行
   - `render/check.mjs` 的 `STATIC element_overlap` 会按 `TEXT_OVER_SHAPE` / `TEXT_OVER_TEXT` /
     `STROKE_THROUGH_TEXT` / `STROKE_THROUGH_SHAPE` 四类**直接 `exit 1`**；只有 `SHAPE_OVER_SHAPE`（图形互压）是 warn
   - 刻意要叠的（如「并册」视觉里两块色块重叠、底板上画标题）在 scene 里写
     `customData.overlapAllow: [["sp3","sp4"]]` 放行，或在元素上写 `customData.overlapIgnore: true` 整体放行；
     **不要为了过检去删元素或放宽判定阈值**——删掉 sp4 那根书脊，「两本并成一册」就少了一本，图是错的

7. **步骤序号禁用带圈数字，改用自绘 STEP 徽章**（魏威 2026-12-21 定）：
   - 图上**禁止**用 ①②③…⑩ 这类带圈数字字符做步骤序号（「特别丑」，魏威 2026-12-21 第②轮批评）
   - 改成自绘的步骤图标：`STEP(id, x, y, n, color)` = 实心圆角色块（40×40）+ 白色普通数字，容器绑定居中，带 `customData.role = "step"`
   - 颜色可按步骤语义取（如蓝 `#1971c2` 输入、红 `#e03131` 异常、橙 `#f08c00` 循环）
   - 步骤徽章与对应 logo / 标题首行在同一行，必须对齐（见下条）
8. **对齐是硬要求，图上不允许有没对齐的地方**（魏威 2026-12-21 定）：
   - **同一行的 logo / STEP 徽章 / 标题首行文字垂直中心 y 必须一致**（三者共用一条中心线 `CY`）：
     `图标 y = CY - size/2`、`STEP y = CY - 边长/2`、`文字 y = CY - fs*1.28/2`；副行文字 `y = 首行 y + fs*1.28`
   - **同列卡片 / 框水平中心 x 一致**（左边缘相同或宽度相同，二者居其一）
   - **语义符号（红叉 / 绿勾）与旁边文字同中心 y**，不能差几个像素
   - **坐标先算再摆**：在脚本里先定义 `CY / TY / SY / IY / BY` 等基准常量，再代入各元素，不靠肉眼估
   - 对齐在 `scene.customData` 里**显式声明**，`check.mjs` 会校验，不齐直接 `FAIL`：
     ```js
     customData: {
       alignRows: [["img_ds", "st_a", "t_a"], ["x_no_a", "t_no"]], // 同组垂直中心 y 一致
       alignCols: [["b_in", "b_cr"]],                               // 同组水平中心 x 一致
     }
     ```
     容差默认 2px；某组可写 `{ ids: [...], tol: 2 }`；STEP 徽章（`role: "step"`）必须出现在某个 `alignRows` 组里，否则 FAIL
   - 上一轮（2026-12-21）踩的坑：徽章 y=136（中心 156）配 logo y=140（中心 168），差 12px；红叉/绿勾与文字差 4px。**check.mjs 当时只查压字不查对齐，盲区已补上**
9. **时间线类图一律竖版窄图，不要横排大长条**（魏威 2026-12-23 定，XIA-477 第 13 轮）：
   - 事件按时间推进的图（时间线、进展回顾、多方接力）**禁止**画成一排横向卡片 / 横排大底板——
     2026-12-23 第一版时间线是横向 1600 宽底板 + 5 个并排小框，2× 出图 3208×1433，魏威反馈
     「时间线的图明显画的太丑了…宽度太大了」，在聊天里左右滑、根本看不清
   - 固定版式：**左侧时间标签 → 竖主轴（分段画在 STEP 徽章之间，别穿徽章）→ STEP 徽章 → 窄卡片**，
     卡片内左对齐一行要点 + 一行补充，图标放卡内右侧垂直居中。画布宽 ~820、2× PNG 约 1624px 宽
   - 尺寸常量（照 `scripts/scene-timeline.mjs`；**2026-12-24 迭代 32 收紧留白，迭代 33 右侧图标垂直对齐**）：左基线 `EDGE_X=24`（= 导出自带 padding，
     标题 / 页脚都贴这条线）、`TIME_RIGHT=EDGE_X+52`（=76）、`BADGE=36`、
     `SPINE_X=TIME_RIGHT+10+BADGE/2`（=104）、`CARD_X=SPINE_X+BADGE/2+10`（=132）；卡片宽 `cardW`
     **全图统一等宽**，取全图所有行最长一行文字的实测值 `cardW = ceil(CARD_PAD_L + maxTextW + TEXT_GAP + ICON_S + CARD_PAD_R)`
     （`CARD_PAD_L=20, TEXT_GAP=20, ICON_S=44, CARD_PAD_R=14`），所以每行图标 `x = CARD_X + cardW - CARD_PAD_R - ICON_S`
     全部落在同一条 x 列；`CARD_H=88, ROW_STEP=112`；卡片文字 `CARD_X+20`，首行 y+15 fs=19、
     补充行 y+50 fs=15；图标垂直居中、贴文字右侧 `TEXT_GAP`，卡片挂 `customData:{role:"card"}`；
     各行文案写到接近等长（最长与最短差 ≤48px），短行拉开就是用词补足，不是留空洞
   - 主轴用 `LN` 分段（`cyOf(i)+BADGE/2+4` → `cyOf(i+1)-BADGE/2-4`，颜色 `#ced4da` strokeWidth 4），
     整根贯穿会触发 `STROKE_THROUGH_SHAPE`（穿徽章）直接 FAIL
   - 徽章沿用 `STEP` 语义（`customData.role="step"`，尺寸 36、数字 fs=16），每个徽章与同行时间标签、图标写进
     `alignRows`：`[badge_i, t_time_i, i_i]`；同行所有图标写进 `alignCols` 一组，声明图标同列
   - 文案：每步**一行要点 + 一行补充**，要点是「谁 / 发生了什么」，补充是「结果 / 单号 / 数字」；不写长句

10. **留白收紧 + 右侧图标垂直对齐**（魏威 2026-12-24 定，XIA-477 第 27 轮留白 / 第 29 轮对齐）：
   - 2026-12-24 的竖版卡片图（`out53`）被反馈「左边留白太多，右侧卡片中间也有过多留白」。病根有两个：
     ① 标题 / 副标题起在 x=56、主轴起在 x=140、卡片起在 x=168，左边缘凭空多出 100px 的 gutter；
     ② 卡片宽写死 716，文字最长只到 ~570，文字右缘到图标之间空出 200~470px 的空白带。
   - **左基线贴齐**：`EDGE_X = 24`（导出自带 `exportPadding: 24`，再往外加只会让左边发空）。标题 / 副标题 /
     STEP 徽章 / 页脚都从 `EDGE_X` 起；看板式布局里徽章 `x = EDGE_X`、`SPINE_X = EDGE_X + BADGE/2`、
     `CARD_X = EDGE_X + BADGE + 12`（徽章右缘到卡片左缘 12px）。
   - **右侧图标必须收进同一竖列**（第 29 轮，魏威：「gitlab，multica 这种右侧的 icon，我希望能够对齐，这样更加整齐一点，垂直方向上」）：
     卡片改**全图等宽**——`cardW` 取全图所有行里最长一行文字的实测值
     `cardW = Math.ceil(CARD_PAD_L + maxTextW + TEXT_GAP + ICON_S + CARD_PAD_R)`
     （`CARD_PAD_L = 20`，文字到图标 `TEXT_GAP = 20`，图标 `ICON_S = 44`，右内边距 `CARD_PAD_R = 14`），
     于是每行图标 `x = CARD_X + cardW - CARD_PAD_R - ICON_S` **全部落在同一条 x 列**；
     卡片 `customData: { role: "card" }`，图标也写进 `alignCols` 同一组。
     **不是写死一个 650~760 的常数**：`cardW` 仍由最长文字实测出来（长文字撑宽、短文字靠文案等长补上），
     只是不再逐行各算各的宽（ragged right 会让图标逐行飘开：第 28 轮 r58 图标 x = 524 / 676 / 508 / 703）。
   - **各行文案写到接近等长**：最长行与最短行的 `textW` 差 ≤ 48px（短行用词补足信息，不是留空洞）；
     差太多时短行会出现 CARD_HOLE 或卡片中部空白带，回去改文案。
   - **不要为了塞满去拉长文案**：文字仍写短句；卡片跟着最长文字收。
   - 篇末 / 页脚文案也不要超过卡片右缘太多；标题过长宁可拆短，别让整图右边被标题撑宽。
   - **check.mjs 硬门禁**（`--static-only` 段，挂了 `customData: { role: "card" }` 的矩形才参与）：
     - `CARD_HOLE`：「文字右缘 → 右侧最近元素（图标）左缘」的空隙 `> 48px` 直接 FAIL；
     - `CARD_SLACK`：卡内内容到卡片四边的 slack 超过 `32px` FAIL；
     - `CARD_ICON_COL`（第 29 轮新增）：同图所有 `role: "card"` 卡片内 image 的水平中心 x 极差 `> 2px` FAIL。
   - 迭代 32 实测（7141 进度图 r57）：旧版 `CARD_X=168, CARD_W=716` 文字最长 ~450 → 新版 `EDGE_X=24, CARD_X=72`，
     整图从 1752×1677 收到 1346×1173，文字右缘到图标从 ~280px 收到 20px；
     迭代 33（r59）：等宽 `cardW` 取全图最长文字实测，四行文案写到 426/417/406/420，图标同列 x=699，
     卡宽 521，四行文字右缘到图标 21~41px 都在 CARD_HOLE 48px 内。

11. **数据库表图（ER / UML）固定格式**（魏威 2026-12-29 定，XIA-657；同日魏威纠正图标适用范围）：
   - **表头写「中文语义表名 · 英文原表名」**，如 `免时长记录表 · t_switch_ka_duration_record`；中文名让人一眼看懂，英文原名保留用于对源码
   - **语义图标只给数据库层概念**：PK 主键（钥匙）、FK 外键（链环）；以后若能拿到建表 DDL，索引 / 唯一约束等数据库约束也按这个规则加。**不是每个字段都加图标**——时间、数量 / 天数、金额、状态、枚举类型这类业务语义字段**不加**
   - 图标加 **20×20 圆角底色**（**纯底色、不要描边**——2026-12-30 魏威：背景不用带边框，线框多了页面乱；PK `#fff3bf` 底 + `#d9480f` 线条，FK `#ffe8cc` 底 + `#e8590c` 线条），比裸线条醒目；图标方块从 `x+10` 起，字段文字从 `x+42` 起 → 与图标背景右缘留 12px padding，描述列 `V_X = 222`（与最长字段名留 ≥16px）
   - **图底部保留图例**，把每种图标的含义和颜色列出来
   - 字段文字 `x+42` 起、`fs=13`
   - `.excalidraw` 源文件随 PNG 一并附上；完整范例 `scripts/scene-erd.mjs`（2026-12-29 / XIA-657 免时长 4 表图，160 个元素，仅 PK / FK 图标，带圆角底）

## 交付形态（关键）

| 形态 | 在 Multica 里长什么样 | 用法 |
|---|---|---|
| `.excalidraw` 文件当附件 | 一个下载卡片，点开才能看 | 只作为**可编辑源文件**附上 |
| PNG 当附件 | 直接显示成图片 | **主交付物**，必须 ≤1 MB |
| 正文 fenced `mermaid` / `html` | 原地渲染 | 不能用（画不出手绘语义素材） |

所以标准做法是：**渲染成 PNG 附上去（主），同时把 `.excalidraw` 一起附上（可编辑源）**。

## 工作流

```bash
D=~/.cc-switch/skills/ww-excalidraw
# 1. 写场景脚本（复制 scripts/scene-template.mjs，照抄里面的 tw/fh/base/T/TC/TR/S/AR/LN/IMG/BADGE/PILL/CROSS/CHECK/STEP helper；
#    时间线类图直接复制 scripts/scene-timeline.mjs，竖版窄图骨架，见硬要求 9）
# 2. 生成 scene JSON
node my-scene.mjs                       # 产出 out/scene.json
# 3. 结构自检（不用看图）
node $D/render/check.mjs out/scene.json regions.json
# 4. 渲染 PNG（内置门禁：先自动跑 check.mjs --static-only，不过就拒绝出图）
node $D/render/render.mjs out/scene.json out/diagram.png 2
```

**render.mjs 自带硬门禁**（魏威 2026-12-06 / XIA-559 定）：出图前它自己调 `check.mjs --static-only`，
退出码非 0 就打印 `REFUSE ...` 并 `exit 1`，**一个字节都不写**。所以「跳过 check 直接 render」这条路已经不存在了。

- 门禁只跑静态段（文字溢出含纵向 / 四类元素重叠 / 手写体 / 容器悬空 / 空文字），**不起浏览器**。
  它打的那行是 `GATE 静态段通过（图标留白 / 分区墨迹未验，需要时另跑完整 check.mjs），开始渲染`——
  别把它读成「自检全过」
- 图标留白（XIA-443 那道硬门）和分区墨迹仍然只由完整 `check.mjs` 覆盖，出图前想一并验就跑一次不带 flag 的完整 check
- 看到 `REFUSE` 时按上面 FAIL 明细改场景脚本，不要去找绕过门禁的开关

`regions.json` 就是若干 `{"name","x","y","w","h"}` 区段（场景坐标 1x）。判读规则：

- `SUSPECT_BLANK`（ink < 0.002）→ 那块八成是空白，回去看绑定是否正确
- `OUT_OF_CANVAS` → 坐标算错了
- `STATIC text_overlap` 非空 → 有文字互相压字，看 `rects` 两块的坐标，把 y 拉开或改成顶部起排
- `STATIC element_overlap` 非空 → 看 `kind`：
  - `TEXT_OVER_SHAPE`：独立文字压图形，`textRect` / `otherRect` 给出两块坐标，把文字挪到图形外或缩短图形
  - `TEXT_OVER_TEXT`：两段独立文字互压
  - `STROKE_THROUGH_TEXT`：线 / 箭头穿过文字（按折线实际走向判，不受斜线包围盒影响），改道绕开
  - `STROKE_THROUGH_SHAPE`：线 / 箭头穿过实心图形，`shapeRect` 给出被穿的那块范围，同样改道绕开
  - `SHAPE_OVER_SHAPE`：图形互压，只是 warn；刻意叠放就在 `customData.overlapAllow` 里列这对 id
  - 五类 fail 会直接 `exit 1`（四类重叠 + 纵向溢出）；`containerId` 绑定文字落在自己容器里已自动排除，不用管；
    文字/子卡片**完整包在**图形或底板里也自动排除，只有「骑在边线上」才会报
- 纯文字区 ink 落在 0.02~0.15 属正常；填充块 / 图片 0.2~0.9 正常
- 静态检查报 `overflow` → 有文字比容器宽，Excalidraw 会截断或溢出，加宽容器或拆行；
  `dir: "h"` 的行是**纵向溢出**（行数装不下容器高度），直接 fail，加高容器或减行
- `STATIC icon_padding` 每张图标给一行 `kind / coverage / margin`：`kind=glyph` 且 `margin<0.08` 会直接 `exit 1`，
  说明那张 logo 还是贴边的旧缓存 → 跑 `python3 $D/scripts/round-icons.py --force` 后重新 `IMG()` 取图

**这个模型（DeepSeek 系）看不了图，一律靠 check.mjs 验，不要 Read PNG。**

## 文字排版三条铁律（2026-11-22 踩过一次真实压字）

1. **卡片里只放一个居中标题时**，别再往同一块垂直空间里叠按固定 y 摆的独立文字。
   容器绑定文字是整块垂直居中的，`h=214` 的卡片里 `fs=28` 的标题会落在 y≈357，
   下面一行从 y=380 起看着没事，实际行高 36 已经把上面吃掉 13px —— 肉眼是"文字有点重叠"。
2. **要么全部用容器绑定（一个形状一段文字）**，要么**全部用独立文字 + 自己算居中**：
   ```js
   const cx = (x, w, s, fs) => x + (w - tw(s, fs)) / 2;
   T("t_name", cx(400, 300, "cc-switch", 30), 292, "cc-switch", 30, "#5f3dc4"); // 顶部起排
   ```
   这种写法下所有行都从顶部往下按 `y` 递加，互不干涉。
3. **写之前先算一遍**：`fh(s, fs)` 拿到行高，前后两行 `y` 差必须 ≥ 前一行的 `fh`。
   `check.mjs` 的 `STATIC text_overlap` 会把压字直接报出来（`overlap: "135x6"` = 横向重 135px、纵向重 6px），
   不用靠看图发现。
4. **图形和文字也要先算一遍**（2026-12-06 补）：独立文字的 `y + fh` 不能落进任何矩形的 `y..y+h`，
   且文字的 `x + tw` 不能跨进矩形的 `x..x+w`；「书脊」「柱状块」这类高度不一的一排，按**最高的那根**算顶边。
   `STATIC element_overlap` 会把这类压字按 `TEXT_OVER_SHAPE` 报出来并直接失败。
   线 / 箭头同理：要连两个元素，走两者之间的空白带，别从标题行或一排书脊中间穿过去。

## JSON pitfalls（踩过的坑，逐条别犯）

1. `"label": {"text": "..."}` **无效**，会被静默忽略 → 空白形状。必须用容器绑定：
   形状 `boundElements: [{id, type:"text"}]`，文字 `containerId` + `originalText` + `autoResize:true`。
2. 绑定文字元素必须**紧跟**在容器后面（数组顺序 = z 序）。
3. 独立文字 `x` 是**左边缘**，不是中心；`textAlign` 对独立文字不生效。
4. `points` 是相对元素 `x/y` 的偏移；`startBinding.fixedPoint` 用 `top=[0.5,0] bottom=[0.5,1] left=[0,0.5] right=[1,0.5]`。
5. 中文字宽估算：汉字按 `fontSize`，ASCII 按 `fontSize*0.56`；行高 `fontSize*1.28`。
   估算偏小会溢出，宁可留 20px 余量。
6. 字号：正文 ≥16，标题 ≥20，14 只能给次要注解。
7. 不用 emoji（Excalidraw 字库渲染不出来）。
8. 白底上的文字色最浅到 `#757575`。

## 对齐检查怎么看（check.mjs）

- `STATIC circled_number` 非空 → 图里出现 ①②③…⑩，改 `STEP()` 自绘徽章
- `STATIC alignment` 非空 → 看 `kind`：
  - `row`：同组元素垂直中心 y spread 超容差，`items` 给出每个 id 的中心 y，按 `cy - 高/2` / `cy - fs*1.28/2` 重算
  - `col`：同组元素水平中心 x 不齐
  - `step`：有 `customData.role === "step"` 的 STEP 徽章没写进 `alignRows`
- 这三类都直接 `exit 1`（`--static-only` 门禁同样拦，render 会 `REFUSE`）
- `STATIC card_whitespace` 非空 → 卡内留白超限：`CARD_HOLE`（文字右缘到图标 > 48px）或 `CARD_SLACK`（内容贴不到卡边 < 32px slack）
- `STATIC card_icon_col` 非空 → 同图 `role:"card"` 卡片内图标水平中心 x 极差 > 2px，没收进同一竖列：卡片改等宽（`cardW` 取全图最长文字实测），并把各行文案拉到等长

## 建议画布

- 宽 1600~1800、高按内容 700~1100；2× 导出后 PNG 一般在 300 KB ~ 1 MB。
- 主色：`#a5d8ff` 蓝（调用方/输入）、`#d0bfff` 紫（处理/代理）、`#b2f2bb` 绿（结果/保留）、
  `#ffc9c9` 红（错误/删除）、`#fff3bf` 黄（注解）、灰底 `#f8f9fa`（分区底板）。

## 渲染管线说明

`render/www/` 里是打包好的 `@excalidraw/excalidraw@0.18.0` IIFE bundle（`lib.js`，14 MB）
和 `fonts/`（13 MB，含小赖体等 CJK 手写字体 211 个 woff2 子集 + Virgil / Excalifont）。
`render/www/index.html` 暴露三个函数：

- `window.renderScene(sceneJson, scale)` → PNG base64
- `window.analyze(sceneJson, regions)` → 分区墨迹比例
- 调 `lib.restore()` **必须传场景对象** `{elements, appState, files}`，传裸数组会报
  `(e18||[]).reduce is not a function`
- 导出时**不要**传 `maxWidthOrHeight`，否则 `getDimensions` 被忽略、只能出 1×
- 导出前必须 `await document.fonts.ready`，否则中文退化成方块

`examples/xia-410-cc-switch.excalidraw` 是一张完整的样例（74 个元素 / 6 个真实 logo）；
`examples/xia-477-timeline.excalidraw` 是竖版时间线的完整样例（5 步，配 PNG 同目录）。

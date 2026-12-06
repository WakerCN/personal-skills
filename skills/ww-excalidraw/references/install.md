# macOS / Windows 独立运行时安装

> AI 辅助整理；生成人：魏威；模型：GPT-6（会话声明）；2026-12-06 11:01:57 +08:00。

## 依赖和首次安装

需要 Node.js 20+（建议 22）、npm，以及本机 Chrome 或 Edge。首次安装需要网络下载依赖，
`npm ci` 固定版本，`npm run build` 构建离线渲染器和字体。之后生成与渲染不依赖 CDN。
不需要 Python、Pillow、cc-switch 或另一套 Multica 数据库。
字体资产自托管参考 [Excalidraw 官方安装文档](https://github.com/excalidraw/excalidraw/blob/v0.18.0/dev-docs/docs/%40excalidraw/excalidraw/installation.mdx)。

安装本 Skill 后，进入**实际落盘的 Skill 目录**执行：

```sh
npm ci
npm run build
npm run doctor
node examples/migration.mjs
node scripts/check.mjs out/migration.excalidraw
node scripts/render.mjs out/migration.excalidraw out/migration.png 2
```

这些 Node/npm 命令在 PowerShell、终端或 cmd 中均可用。依赖生成目录不要从 Mac 拷到 Windows；
Windows 自己运行 npm ci，以获得对应系统的图片处理二进制。不要在禁止执行本地工具的纯托管运行时声称能渲染，
必须由有 Node、浏览器和文件访问能力的执行端运行。

自动探测 macOS 的 Chrome/Edge、Windows 的 Program Files/LocalAppData 和常见 Linux 路径。
其他安装位置设置 `WW_EXCALIDRAW_BROWSER` 为浏览器可执行文件路径；素材路径设置 `WW_EXCALIDRAW_ASSETS`。
也可复制下面内容到本机 Skill 根目录的 `config.local.json`（已被 Git 忽略），填自己的实际路径：

```json
{
  "assets": "D:/my-assets",
  "browser": "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "cache": "D:/my-drawing-cache"
}
```

macOS 用自己的绝对路径；JSON 的 Windows 路径建议用 `/`，避免反斜杠转义。
环境变量优先于本机配置；`WW_EXCALIDRAW_CONFIG` 可指定配置文件位置。缓存默认放 Skill 的 `.cache/`。

## 两套 Multica 分别安装

两套平台分别从同一个 GitHub Skill 目录导入并绑定目标 Agent，按**各自平台当前 CLI 帮助**确认语法，
不要把一套平台的 skill ID 或 agent ID 拿到另一套复用。仓库根 README 有本平台安装入口示例。
平台导入只是注册 Skill，不等于已在执行端安装 npm 依赖和浏览器。
每套平台的执行端都需要独立运行首次安装、配置自己的素材路径和 Git 凭据，再验证附件展示。

## 持续触发

默认由 Skill description 按需触发。如果明确要每条回答配图，把以下片段合入目标 Agent 的常驻指令：

> 每次回复末尾用 ww-excalidraw 生成一张贴合本轮含义的图，交付 PNG 和可编辑源文件。
> 使用其风格和自检流程；不要用重复卡片代替具象表达。首次使用读取 Skill，
> 若执行端缺依赖或附件渠道，明确报告缺项，不声称已生成或已交付。

Claude Code 在用户/项目规范入口引用；Codex 等运行时放入各自常驻规范；Multica 放目标 Agent 指令。
只合入这个片段，不复制原机全部 CLAUDE.md、公共规范、自动记忆或聊天历史。
使用 cc-switch 的本机继续按已有 profile 机制维护入口，先备份，再试用，验证后切换；不手工破坏旧软链。

## 验收与回退

先验证示例可渲染，再配置个人素材库，替换一张同名图片，确认另一端拉取后缓存更新。
`references/ci-example.yml` 提供 macOS/Windows/Linux 的 GitHub Actions 模板；需要有 workflow 权限的维护者
将其放入仓库 `.github/workflows/` 后才会生效，本包不自动启用。最终仍需 Windows 上实际 Multica 的新会话验证工具调用、
中文观感、素材权限和 PNG/源文件附件。两个部署的接入验收不能由 Mac 单机结果代替。

同模型、相同题目在全新会话中分别比较原 Skill 与完整包，检查语义贴合与风格，而非要求像素一致。
升级固定到已验收的提交；回退 Skill 到上一提交并重装构建。素材库单独回退相应提交，
不会自动改写旧场景已嵌入的图片。保留现有本机 Skill，确认新包再替换入口。

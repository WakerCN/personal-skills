---
name: ww-excalidraw
description: >
  用 Excalidraw 绘制贴合语义的解释图、改动对照与回答配图，输出可编辑源文件和 PNG。
  使用真实素材、具象比喻、勾叉与箭头，避免卡片堆叠；支持跨电脑共享素材库与统一图片处理。
  当用户提到 Excalidraw、手绘解释图、结尾配图或共享配图素材时使用此技能。
  适合说明删除、保留、替换、校验、迁移等具体变化；新机器需要复用同类风格时也可用来接入。
  图片素材按稳定名称读取，缓存随原图与参数变化更新，渲染支持 macOS、Windows 和 Linux。
  不用于照片生成、一般照片编辑、统计绘图或视频制作；这些任务使用对应工具。
---

# ww-excalidraw

先用一句话确定图要表达的结论，再选择能表达动作的具体形象。风格见
[references/style.md](references/style.md)，构图与正反例见
[references/semantic-composition.md](references/semantic-composition.md)。
这些规则已显式收录，不依赖原作者的 Claude 记忆、聊天历史或公司环境。

## 工作流

1. 定位本 Skill 根目录。首次使用按 [references/install.md](references/install.md) 安装 Node 依赖并构建本地渲染器。
2. 从 `examples/replacement.mjs`、`examples/gate.mjs`、`examples/migration.mjs` 中选接近的构图。
   将场景脚本写到任务输出目录，用**实际 Skill 路径**导入 `scripts/scene.mjs`，不要照抄示例的相对导入路径。
3. 需要产品素材时，按 [references/assets.md](references/assets.md) 读取素材库中的稳定 ID。
   `await IMG(id, x, y, size, assetId)` 自动处理、缓存并嵌入图片。缺失正确 logo 时指出缺项；
   非品牌概念可用钥匙、书本、管道等几何形象表达。
4. `save(outputPath)` 写入 `.excalidraw`，运行 `node <skill>/scripts/check.mjs <scene>`。
   非零退出必须修复；区域墨迹只排查空白，不证明语义、字体观感或布局美感。
5. 运行 `node <skill>/scripts/render.mjs <scene> <output.png> 2`。
   交付 PNG（≤1 MB）和 `.excalidraw` 源文件，按目标平台附件能力上传。
   有视觉输入能力时可检查最终图一次；没有时报告结构检查的限制，不假装看过图。

## 关键约定

- 正文用 `fontFamily: 2`；浏览器渲染时以固定版本 Noto Sans SC 提供中文无衬线字形。
  图形保持手绘线条，文字保持清晰。源文件在其他编辑器打开时字体可能由该编辑器替代。
- `T()` 写独立文字；`S()` 创建形状和双向绑定文字，二者不要在同一位置叠加。
  `LN/AR/CROSS/CHECK` 画线、箭头、叉、勾。参数见示例和 `scripts/scene.mjs`。
- 场景生成与渲染分别执行；一次进程生成多张图时先 `reset()`，避免元素混入下一张。
- 白底、正文 ≥16px、标题 ≥20px。调试渲染异常时读
  [references/pitfalls.md](references/pitfalls.md)。
- 只有用户或常驻规范明确要求“每次回复配图”时才每轮执行；默认按任务需要触发。
  运行时接入片段见安装说明，不自动覆盖用户全局规范。
- 素材同步与 Skill 更新独立。默认只读本地缓存，不自动上传、提交、推送或下载原图。
  共享库只同步原图与配置；公司内部素材应留在公司批准的环境，私有 GitHub 不改变这一点。

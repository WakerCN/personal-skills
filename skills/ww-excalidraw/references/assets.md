# 共享素材库

> AI 辅助整理；生成人：魏威；模型：GPT-6（会话声明）；2026-12-06 11:01:57 +08:00。

## 共享什么

Skill 管处理算法；素材库管原图、稳定名称、别名和少量特殊参数；本地缓存可随时重建。
缓存键包含原图 SHA-256、kind、contentScale 和算法版本。替换同名原图也会生成新缓存。
使用者更新一次 manifest，所有电脑下次生成时执行同一规则，无需重复说明图片处理方式。

把素材库放在独立私有 Git 仓库，或已有网盘的同步目录。两者都以本地目录提供给 Skill：
配置 `WW_EXCALIDRAW_ASSETS` 为库根目录；机器路径、凭据不写入共享 manifest。
Skill 不调用云端图片 URL，先同步再本地读取，这样支持鉴权、离线绘图与版本回退。

目录约定：

```text
asset-library/
  manifest.json
  originals/
    my-mark.png
```

从空目录开始可执行 `node <skill>/scripts/init-assets.mjs <新目录>`，生成一张自制几何标记和 manifest。
它拒绝覆盖已有目录，不创建远端仓库、不读取桌面图片。先用该库完成两机流程，再添加有授权的个人图片。

最小 manifest（路径相对库根目录，文件名大小写保持一致）：

```json
{
  "schemaVersion": 1,
  "icons": {
    "my-mark": {
      "file": "originals/my-mark.png",
      "aliases": ["我的标记"],
      "kind": "glyph",
      "contentScale": 0.74,
      "source": "本人创作",
      "license": "本人授权使用"
    }
  }
}
```

`kind` 可为 auto/glyph/plate。auto 按中心区不透明覆盖率分类；透明字形用 glyph，
满幅底板用 plate。glyph 的 contentScale 默认 0.74，范围 0.2–0.78，以保留最小留白。
别名必须唯一，不能把多个不同产品映射到同一含混名称。其他造型需求应改原图，避免每机单独加工。

## 两台电脑怎么协作

每台电脑各自 clone **同一个**素材仓库，再设置自己的目录路径。第一次远端授权用该电脑的 Git 凭据，
不要把 Token 放进 URL、manifest 或 Skill。官方 Multica 与自建 Multica 可以各自运行此流程；
素材库不会同步平台任务、Agent 身份、会话或记忆，也不跨越各自的权限控制。

画图前按需执行 `node <skill>/scripts/assets.mjs pull`，仅允许 clean 工作区快进拉取。
修改原图/manifest 后，人工审阅并正常 Git add/commit，然后显式执行 `assets.mjs push`。
它不代替提交、不 force push、不自动合并二进制冲突。未提交修改和历史分叉都会停止同步。
同一图片两端都改时，人工选定保留版本或改名保留两份，再更新 manifest。

`assets.mjs status` 查看版本及未提交修改；`list` 查看素材映射；`prepare <assetId>` 单独验证处理结果。
没有网络时用最近拉取的版本，并说明素材可能不是最新。网盘同步由网盘客户端负责，
Skill 只读本地落盘文件；保留冲突副本，检查 manifest 后再生成，避免边同步边写入。

## 公开与内部素材

公开 Skill 仓库不打包私人或公司素材。私有 GitHub 只适用于允许外传的个人素材；
公司图片和业务信息需使用公司批准的存储及运行环境。公司内部 Multica 的访问权限不会自动带到官方 Multica。
本库无需创建公开图床，不自动上传桌面素材，创建仓库和首次推送应有明确目标授权。

素材当前量级为小图标时，普通 Git 便于审阅与回退。素材库长期包含大量大图片时再评估 LFS/对象存储，
不要将所有本机素材无差别入库。新增图标登记来源与授权说明，保留明确的可外传范围。

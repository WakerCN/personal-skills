# personal-skills

个人的 Claude Code / Codex 技能集。每个技能一个目录，`SKILL.md` 是入口，frontmatter 里写 `name` 和 `description`。

| 技能 | 用途 | 触发 |
|---|---|---|
| `learn-by-practice` | 围绕指定材料逐题诊断、练习与反馈 | 「learn by practice」/「learn-by-practice」 |

## 在 Multica 里安装

```bash
multica skill import --url github.com/WakerCN/personal-skills/tree/main/skills/learn-by-practice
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
```

## 维护约定

- 一个技能一个目录：`skills/<name>/SKILL.md`，附属文件放同目录。
- 改技能内容直接提交到 `main`；多机同时改时开分支走 PR。
- 安装目录里的改动不会回传，改动请提交到这里。

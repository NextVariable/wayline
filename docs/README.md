# Wayline 文档

[仓库首页](../README.md) · [产品需求](PRD.md) · [开发路线](ROADMAP.md) · [历史档案](archive/README.md)

## R3 个人工作台

使用 [codex/wayline-r3-live](https://github.com/NextVariable/wayline/tree/codex/wayline-r3-live) 继续当前任务。按实际环境选择 [Sites](../deploy/sites/README.md)、[Mac](r3-local.md) 或 [独立 Node 服务](r3-hosted.md)。[静态 R3](r3-candidate.md)和[公开原型](public-preview.md)仅用于对照。

## 产品与开发

| 想回答的问题 | 依据 |
| --- | --- |
| 用户要解决什么问题 | [PRD](PRD.md) 记录产品约定、[两日出行](PRD.md#用户旅程)和[验收场景](PRD.md#验收场景) |
| 主线能做什么 | [主线功能](../PRODUCT.md) · [工作台定位](design/positioning.md) |
| 怎么设计和评审 | [界面与交互](../DESIGN.md) · [城市图层](design/city-layers.md) |
| 下一步先验证什么 | [开发路线](ROADMAP.md) |
| 在哪里改、如何运行 | [架构与代码入口](ARCHITECTURE.md) · [开发与配置](development.md) |
| 怎么提交和回查 | [协作约定](../AGENTS.md) · [贡献指南](../CONTRIBUTING.md) · [变更记录](../CHANGELOG.md) · [安全报告](../SECURITY.md) |

## 版本与分支

| 用途 | 入口 | 使用方式 |
| --- | --- | --- |
| R3 个人工作台 | [当前分支入口](../README.md) | 用真实来源验收，保留发布前评审 |
| 主线维护 | [main](https://github.com/NextVariable/wayline/tree/main) | 从这里新建任务分支。日常工作台为 `/`，单独的桌面展示为 `/showcase` |
| 公开演示 | [release/wayline-preview](https://github.com/NextVariable/wayline/tree/release/wayline-preview) | [预览说明](https://github.com/NextVariable/wayline/blob/08c7f42098a69354d28fee7a4176acc92691ff14/docs/public-preview.md)记录合成行程和演示范围。线上版本另查部署记录 |
| 界面对照 | [codex/wayline-v6](https://github.com/NextVariable/wayline/tree/codex/wayline-v6) | [固定快照](https://github.com/NextVariable/wayline/tree/06e62da1a40be32228eadbd235feed8b75341d84)保留 V6 和更早的探索。评审以主线 PRD 为准 |

### GitHub 整理记录

2026 年 12 月 28 日整理前共有 23 条远端分支。下表按当时的用途归类。11 条历史分支已在 R3 中保留，见[快照与恢复方法](archive/README.md#按旧分支名查找)。

| 数量 | 用途 | 处理方式 |
| --- | --- | --- |
| 2 | R3、main | 产品改动集中在 [#17](https://github.com/NextVariable/wayline/pull/17)，主线单独维护 |
| 2 | 公开演示、V6 | 仅作演示或视觉对照 |
| 11 | 已包含在 R3 的早期开发和交接工作 | [按原分支查找](archive/README.md#按旧分支名查找)，无需逐条合并 |
| 3 | 体验修复、路线计时、空间入场 | 两条已有等价补丁，路线计时保留差异对照 |
| 5 | 自动依赖更新 | 当次有 4 个开放 PR，见 [#3](https://github.com/NextVariable/wayline/pull/3)、[#4](https://github.com/NextVariable/wayline/pull/4)、[#12](https://github.com/NextVariable/wayline/pull/12)、[#13](https://github.com/NextVariable/wayline/pull/13)。Vitest 分支没有开放 PR |

### 历史分支怎么处理

V2、V3、V5、V6 和旧演示的提交已包含在 R3 中。保留[历史快照](archive/README.md#按旧分支名查找)，不从旧版说明启动当前产品。`codex/experience-correction`、`codex/showcase-motion-r3` 已有等价补丁。展示动效按 [主线 #16](https://github.com/NextVariable/wayline/pull/16) 追溯。`codex/route-time-accuracy` 的核心改动已在 [895d3ca](https://github.com/NextVariable/wayline/commit/895d3ca) 整合，原提交仍有差异，保留核对。依赖更新单独评审。

### 单独查看 V6

V6 快照自带的旧说明包含切到 V2 的命令。请在主线仓库根目录执行以下命令，在独立目录打开 V6，避免切走手头的工作。

```bash
git fetch origin codex/wayline-v6
git worktree add --detach ../wayline-v6-review 06e62da1a40be32228eadbd235feed8b75341d84
cd ../wayline-v6-review
npm ci
npm run build
npm start
```

本地完整工作台与 A+ 样例使用不同入口。A+ 另需该快照的本机地图配置，见[历史档案](archive/README.md#界面版本)。勿提交本机密钥或个人行程。

## 历史档案

[版本目录](archive/README.md)可按界面版本、旧分支名或验收阶段查找。[主线验收记录](archive/product-integration.md#当前验收状态)只覆盖当时测试的范围。历史报告引用的部分 JSON 也由现有脚本读写，保留在原有目录。

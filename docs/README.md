# Wayline 文档

[仓库首页](../README.md) · [产品需求](PRD.md) · [开发路线](ROADMAP.md) · [历史档案](archive/README.md)

[产品定位](design/positioning.md) · [产品哲学](../PRODUCT_PHILOSOPHY.md) · [演变历史](HISTORY.md) · [需求迭代档案](archive/iteration-v0.7.md)

## 产品与开发

| 想回答的问题 | 依据 |
| --- | --- |
| 用户要解决什么问题 | [PRD](PRD.md) 记录产品约定、[通勤与两日出行](PRD.md#用户旅程)和[验收场景](PRD.md#验收场景) |
| 主线能做什么 | [主线功能](../PRODUCT.md) · [产品定位](design/positioning.md) |
| 怎么设计和评审 | [界面与交互](../DESIGN.md) · [城市图层](design/city-layers.md) |
| 下一步先验证什么 | [开发路线](ROADMAP.md) |
| 在哪里改、如何运行 | [架构与代码入口](ARCHITECTURE.md) · [开发与配置](development.md) |
| 怎么提交和回查 | [协作约定](../AGENTS.md) · [贡献指南](../CONTRIBUTING.md) · [变更记录](../CHANGELOG.md) · [安全报告](../SECURITY.md) |

## 版本与分支

| 用途 | 入口 | 使用方式 |
| --- | --- | --- |
| 正式开发 | [main](https://github.com/NextVariable/wayline/tree/main) | 从这里新建任务分支。日常工作台为 `/`，单独的桌面展示为 `/showcase` |
| 公开演示 | [main](../deploy/francis/README.md) | [历史快照与回滚](archive/unification.md) |
| 历史原型 | [release/wayline-preview](https://github.com/NextVariable/wayline/tree/release/wayline-preview) | [预览说明](https://github.com/NextVariable/wayline/blob/08c7f42098a69354d28fee7a4176acc92691ff14/docs/public-preview.md)记录合成行程和演示范围。线上版本另查部署记录 |
| 界面对照 | [codex/wayline-v6](https://github.com/NextVariable/wayline/tree/codex/wayline-v6) | [固定快照](https://github.com/NextVariable/wayline/tree/06e62da1a40be32228eadbd235feed8b75341d84)保留 V6 和更早的探索。评审以主线 PRD 为准 |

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

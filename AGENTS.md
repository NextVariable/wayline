# 在 Wayline 中协作

**R3 任务**　继续使用 `codex/wayline-r3-live`。先读 [R3 入口](README.md)和 [Sites 配置](deploy/sites/README.md)。私有站修改须另跑 `npm run test:sites`。记录测试过的提交、部署版本与实际授权状态。除非用户明确要求，不将 R3 合入主线，不把演示数据、第三方网页或插图当成个人地图。

## 接手任务

- 先看 `git status --short --branch`、当前提交与目标分支。保留其他人尚未提交的工作。新任务通常从最新 `main` 创建短期分支，已有任务继续使用原分支。
- [PRD](docs/PRD.md) 说明产品目标，[PRODUCT.md](PRODUCT.md) 记录主线现状，[DESIGN.md](DESIGN.md) 说明交互要求。按任务查[架构](docs/ARCHITECTURE.md)、[开发路线](docs/ROADMAP.md)和[贡献指南](CONTRIBUTING.md)。
- `codex/wayline-v6` 用作界面对照，`release/wayline-preview` 用于演示。复用旧实现时按[快照](docs/archive/README.md)核对差异。旧版 README 中的分支切换指令只适用于当时的环境。

## 修改与验证

- 让一次提交聚焦一个目的。需求改动写回原文档，功能进入主线再更新现状。阶段报告放在 `docs/archive/` 并在索引中登记。
- 让用户决定选路、行程调整和长期记忆。核对临时预览、正式采用与长期保存的区别。来源缺失或失效时保留不确定性。
- 公开复现使用合成样本。保护账号隔离，保持 Google 日历和邮件只读。不要提交密钥、私人邮件、个人行程或未脱敏截图。
- 文档修改检查相对链接、锚点和 `git diff --check`。代码改动运行 `npm run lint`、`npm test` 和 `npm run build`。涉及交互时说明实际走过的场景、设备和失败恢复情况。

## 交付

写明基线、改动、验证和剩余限制。区分本地提交、远端分支、已合并和已部署四种状态。按用户授权范围执行合并、清理远端分支与部署。收起分支前核对最终提交、未结申请、可恢复路径和是否有人继续使用。

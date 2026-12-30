# 贡献指南

R3 任务从 [R3 分支](https://github.com/NextVariable/wayline/tree/codex/wayline-r3-live) 继续。涉及私有站时先跑 `npm run test:sites`，记录实际使用的入口和服务状态。以下为常规主线流程。

下一阶段的产品约定见[产品需求](docs/PRD.md)。涉及用户流程时，请在变更说明中注明对应的[验收场景](docs/PRD.md#验收场景)和验证结果。现有功能见[主线说明](PRODUCT.md)，复用历史实现前先看[版本关系](docs/README.md#版本与分支)。

在[技术架构](docs/ARCHITECTURE.md)查找涉及的模块。维护文档时保留 [PRD](docs/PRD.md) 的固定路径，历史材料按[档案目录](docs/archive/README.md)归类。

在 GitHub Issue 描述问题或使用场景。缺陷报告应包含平台、提交版本、复现步骤、预期和实际结果。用虚构的地点、行程、日历和足迹复现，截图和日志请先脱敏。

1. 按[开发与配置](docs/development.md)建立本地环境，从 GitHub 默认分支创建主题分支。
2. 让一个 PR 聚焦一个问题。修改日历、账号或备份时，验证现有数据可读、不同账号彼此隔离，以及失败后的重试或恢复。
3. 运行 `npm run lint`、`npm test` 和 `npm run build`。
4. 提交 PR 时注明实际验证范围。UI 变更可附上脱敏截图，外部服务变更请注明真实实测或模拟覆盖。

新的自动化用例应能用样本数据运行。涉及第三方代码、图标或数据时，注明来源和许可。安全问题请按[安全报告流程](SECURITY.md)处理。

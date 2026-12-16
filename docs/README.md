# Wayline 文档

[返回仓库](../README.md) · [产品需求](PRD.md) · [现有功能](../PRODUCT.md) · [开发与配置](development.md) · [历史档案](#历史档案)

## 产品与开发

| 任务 | 先读哪份 |
| --- | --- |
| 确定下一阶段做什么、怎样验收 | [PRD](PRD.md) 是产品决策入口。看[用户旅程](PRD.md#用户旅程)、[选择边界](PRD.md#每一程由用户选择)与[验收场景](PRD.md#验收场景) |
| 了解默认分支能做什么 | [现有产品说明](../PRODUCT.md) · [现有界面约束](../DESIGN.md) · [工作台定位](design/positioning.md) |
| 运行、配置或贡献 | [开发与配置](development.md) · [贡献指南](../CONTRIBUTING.md) · [安全报告](../SECURITY.md) · [第三方声明](../THIRD_PARTY_NOTICES.md) |
| 查找证据和已知限制 | [PR #11 验收记录](product-integration.md#当前验收状态) · [交通耗时核对](route-timing-verification.md) · [城市图层核对](design/city-layers.md) |
| 回看过去的决定 | [更新记录](../CHANGELOG.md) · [历史档案](#历史档案) |

需求变更在 [PRD](PRD.md) 原路径更新，旧版从 Git 历史查阅。功能进入默认分支后再同步产品说明和界面约束。验收记录保留当时的日期、版本与测试范围。

## 版本与分支

下面以 2026 年 12 月 16 日核对的提交为准。链接指向固定快照，分支后续继续开发不会改变这些对照点。PRD 版本表示需求修订，RC.5 是主线应用版本，V5、V6 是界面候选名称。

| 用途 | 分支与核对点 | 关系 |
| --- | --- | --- |
| 默认工作台 | `main` · [751db29](https://github.com/NextVariable/wayline/commit/751db296ac9bbd2f2ea1b670b8f97d8fe7b07226) | [#11](https://github.com/NextVariable/wayline/pull/11) 已合入。日常入口为 `/`，独立展示为 `/showcase` |
| 界面候选 | `codex/wayline-v6` · [06e62da](https://github.com/NextVariable/wayline/tree/06e62da1a40be32228eadbd235feed8b75341d84) | 从上述主线快照向后 48 个提交，含 V5。[查看累计差异](https://github.com/NextVariable/wayline/compare/751db296ac9bbd2f2ea1b670b8f97d8fe7b07226...06e62da1a40be32228eadbd235feed8b75341d84)。候选需按新需求逐项评审 |
| 旧版对照 | `codex/wayline-v5` · [3eb732f](https://github.com/NextVariable/wayline/tree/3eb732fed1e9552980971b08e004ac82d1cbf20e) | 相对 V6 少最后两个提交。更早的 [V4.3 对照](https://github.com/NextVariable/wayline/tree/dc9e12086320f6504a308b70e0f0dcd7bd3fc3ad) 位于 `feat/wayline-v3-frontend` |
| 演示历史 | `release/wayline-preview` · [08c7f42](https://github.com/NextVariable/wayline/tree/08c7f42098a69354d28fee7a4176acc92691ff14) | 用于查找[预览说明](https://github.com/NextVariable/wayline/blob/08c7f42098a69354d28fee7a4176acc92691ff14/docs/public-preview.md)。线上实际版本须另行核对 |

### 其余分支怎样处理

- **已进入主线**　`codex/spatial-showcase-handoff`、`trae/v1.0-rc.4-experience-intelligence`、`codex/v1.0-rc.2`、`feat/ai-native-mvp` 均在上述主线的祖先链中。[旧草稿 #9](https://github.com/NextVariable/wayline/pull/9) 指向 RC.2，提交已随 #11 收录，无需再次合入。
- **已进入候选**　`codex/ui-ux-v2`、`codex/today-fluid-workspace`、`codex/time-aware-routes`、`feat/uiux-v2` 及表中的旧版和演示快照均可从 V6 追溯。早期 [A+ 助手探索](https://github.com/NextVariable/wayline/blob/06e62da1a40be32228eadbd235feed8b75341d84/docs/ai-capability-roadmap.md) 只记录当时的试验。
- **需按补丁核对**　`codex/experience-correction` 的改动在主线有等价补丁。`codex/route-time-accuracy` 与主线存在差异，查阅[原始比对记录](product-integration.md)后再判断是否有遗漏。不要按分支名重复合入。
- **依赖升级**　`dependabot/*` 按各自的[依赖更新申请](https://github.com/NextVariable/wayline/pulls?q=is%3Apr+is%3Aopen+author%3Aapp%2Fdependabot)独立审查，框架大版本变更与产品迭代分开验证。

## 历史档案

保留原文件地址，便于从旧提交和问题链接回查。下表中的结论只适用于相应阶段。

| 阶段 | 记录 |
| --- | --- |
| 早期定位 | [定位取舍原稿](design/positioning-2026-11-12.md) · [V0.2 日程地图](v0.2-review.md) · [V0.3 第一阶段](v0.3-stage1-review.md) · [第二阶段](v0.3-stage2-review.md) |
| 订单与接驳 | [V1.0 RC](v1.0-rc.md) · [RC.2](v1.0-rc2.md) · [RC.3](v1.0-rc3.md) · [RC.4](v1.0-rc4.md) |
| 助手与验收 | [M4 智能录入](M4-AI.md) · [M5 范围与决策](m5-scope-and-decisions.md) · [M5 首次验收](M5-final-acceptance.md) · [RC.5 复核](M5-rc5-closure.md) |
| 测试与交接 | [内测准备](rc5-private-beta.md) · [发布条件](release-readiness.md) · [主线整合与验收](product-integration.md) |

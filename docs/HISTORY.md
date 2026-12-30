# 从去处 WhereTo 到 Wayline

早期设计记录按北京时间整理，描述当时的构想与进度。代码节点链接到固定快照。早期名称的准确切换日、首次提交日与公开发布日分别记录，不用后者倒推项目起点。

## 2026 年产品时间线

| 时间 | 当时在解决什么 | 留下的产品决策与依据 |
| --- | --- | --- |
| 4 月 28 日 | 城市里有哪些值得保存和查找的地方？ | 早期设计记录暂名「去处 WhereTo」，提出个人收藏、城市资源图层、AI 出行规划。是目前可追溯的构想日期 |
| 5 月初 | 空地图如何在首次使用时就有用？ | 5 月 3 日的设计记录已接近最小原型。城市资源分商务商圈、交通枢纽、学习进修、娱乐游玩、特色饮食。系统地点与个人收藏分开管理 |
| 6 月 28 日 | 怎么把地点变成短途路线？ | [想去 WhatTo 原型](https://github.com/NextVariable/wayline-archive/blob/4563f01e6b2f1922e9f475ce0af0e7f462ae07ac/README.md)记录文本导入和模拟 AI 路线建议。同日[迁移高德](https://github.com/NextVariable/wayline-archive/commit/8d61d60c5530defb4bde0c4497269c40758865a8)。WhereTo 到 WhatTo 的更名日期待考 |
| 10 月 24–28 日 | 怎样同时表示收藏、到访与计划？ | 归档仓库探索足迹、地图工作区和多端交互。10 月 28 日[改名 Wayline 沿途](https://github.com/NextVariable/wayline-archive/commit/13de6b4ce1c4b876c74ab7bf2ed5cd218adfd869) |
| 11 月上旬 | 能否一次生成整趟出差？ | 尝试将交通、住宿、寄存与时间推算整合进计划。代替用户取舍、解释过长、固定假设产生虚假精度，促成下一次收缩 |
| 11 月 12 日 | 用户已经有日历，为何还要重做一份计划？ | [原始决策](archive/positioning-2026-11-12.md)聚焦行程可视化，以确定的会议和订单为起点，保留自主选择 |
| 11 月 14 日 | 如何把工作流交给其他人使用？ | [现仓首个公开版本](https://github.com/NextVariable/wayline/commit/dd8117508fbd53c7e11ff3ce79b47550fd8473d3)整合日历地图、分段通勤、跨城归组、票据住宿和独立工作区 |
| 11 月下旬至 12 月初 | 今天下一段怎么走？ | [工作台集成记录](archive/product-integration.md)将日程、录入与当前行动组织到一起。手机优先展示下一站，保留缺地点的会议 |
| 12 月 16 日 | 如何看懂整趟并保留选择权？ | [PRD v0.5](https://github.com/NextVariable/wayline/blob/f33efa4bc3099da21349364b4bb495394c1c2435/docs/PRD.md)明确一张动态地图、路线预览、时间弹性、主动提醒和记忆边界 |
| 12 月 26 日 | 如何展示地图工作台？ | [展示入口调整](https://github.com/NextVariable/wayline/commit/f33efa4bc3099da21349364b4bb495394c1c2435)改善滚动进入地图的体验，属于展示层变化 |
| 12 月 30 日 | 用户没有打开地图时，谁来关注下一程？ | [PRD v0.6](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/docs/PRD.md)把持续跟踪提到首轮验收，覆盖工作日通勤、跨城出发和异常恢复。属于产品方向，尚需实施验证 |
| 12 月 30 日 · 第二轮评审 | 怎样证明没打开应用时也获得了帮助？ | [PRD v0.7](PRD.md)按出行全过程重排，明确跟踪范围、行动截止时间与通知停止条件。新增 W21–W26，见[迭代档案](archive/iteration-v0.7.md) |

## 界面实验与需求版本

[界面快照](archive/README.md)按交互实验编号。V2 处理跨城标签，V3 引入空间回放，V4.1 比较通勤并恢复镜头，V4.2 联动全天，V4.3 汇集工作台，V5 适配多日与紧凑屏，V6 候选聚焦转场、镜头与日期归组。候选界面不代表主线发布。PRD v0.5、v0.6、v0.7 是需求修订号，和这些编号独立。

## 保留与改变

从城市指南保留地点与图层，从商务地图保留全程关系与用户选路，从决策助手保留来源和时间余量。新阶段让系统承担持续核对、提醒和停止提醒的工作。早期整趟代办暴露的问题仍然约束今天的自动化范围。

[旧版完整仓库](https://github.com/NextVariable/wayline/tree/f33efa4bc3099da21349364b4bb495394c1c2435) · [旧定位](https://github.com/NextVariable/wayline/blob/f33efa4bc3099da21349364b4bb495394c1c2435/docs/design/positioning.md) · [旧路线](https://github.com/NextVariable/wayline/blob/f33efa4bc3099da21349364b4bb495394c1c2435/docs/ROADMAP.md) · [主线现状](../PRODUCT.md)

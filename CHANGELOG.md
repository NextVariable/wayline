# 更新记录

## 2026-12-30 · 个人出行智能体第二轮评审

[PRD v0.7](docs/PRD.md) 用日常通勤和跨城拜访串起授权、跟踪、判断、通知与停止。新增 W21–W26。[迭代档案](docs/archive/iteration-v0.7.md)保留修改前的需求、历程与评审依据。仅文档变更。

## 2026-12-30 · 产品方向与需求修订

[PRD v0.6](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/docs/PRD.md) 增加日常通勤、主动跟踪与失效恢复验收。[产品定位](docs/design/positioning.md) · [产品哲学](PRODUCT_PHILOSOPHY.md) · [演变历史](docs/HISTORY.md)。保留 [v0.5](https://github.com/NextVariable/wayline/blob/f33efa4bc3099da21349364b4bb495394c1c2435/docs/PRD.md) 和旧版快照。本次仅更新文档。

## 2026-12-16 · 仓库与文档

- 统一[产品需求](docs/PRD.md)、[主线功能](PRODUCT.md)和[界面评审](DESIGN.md)的入口，补充[技术架构](docs/ARCHITECTURE.md)、[开发路线](docs/ROADMAP.md)及[协作约定](AGENTS.md)。
- 将阶段报告归入[历史档案](docs/archive/README.md)，按固定提交记录历次版本，并保留[整理前的文档目录](https://github.com/NextVariable/wayline/tree/fbd24afadbf3e191ef1a51cd76466f9be5999283/docs)。
- [旧草稿 #9](https://github.com/NextVariable/wayline/pull/9) 的改动已由 #11 收录，关闭重复草稿。此次整理没有改变应用行为。

## 工作台候选版本 · 2026-12-02

- 手机优先显示当前安排与导航，线上或缺地点会议保留时间顺序。
- 计划路线与实际导航起点分开，枢纽预留待确认时暂停给出出发建议。
- 未归组的订单可在行程或历史中查看，多趟候选行程可手动选择。


## 未发布 · 产品主线整合

- Google Calendar 与 Gmail 均为核心只读来源。真实 12306 改签订单已核对；其他订单样本与关联状态见[当时的验收记录](docs/archive/product-integration.md)。
- 今天支持在时间线上导航、补全地点及查看建议出发时间。历史月份筛选包含跨月出差覆盖的月份。

## 较早的开发记录

- 搜索、路线、资源等匿名接口增加按来源地址的限流，抓取外部网页的接口另有更严的限额，超出返回 429。
- 被限流拒绝的请求不再占用整站额度，单个来源狂发请求不会让其他用户被拒。来源表写满时淘汰最旧的记录，不再挡住新来源。
- 日历地点自动上图，按段查看通勤路线、耗时和时间冲突。
- 行程入口统一展示跨城日程、已订交通与住宿及待安排事项。
- 支持 Google 登录、日历只读同步和可选的 Gmail 订单读取。
- 登录状态下可恢复备份到独立本机空间，再返回原账号。常驻城市与出差拆合设置纳入备份。
- 地图增加独立地点图层，整理 45 城商务区和客运枢纽，移动端地图链接按目的地选择服务。
- 整理仓库首页、开发配置和文档索引。
- 移除不再接入的旧规划抽屉及其专用组件和测试。日历地点接口在服务端自行识别线上会议链接。

当时的验证范围见[发布验收](docs/archive/release-readiness.md)。更早的改动可查 Git 历史。

# Wayline 开发路线

[产品需求](PRD.md) · [验收场景](PRD.md#验收场景) · [主线现状](../PRODUCT.md) · [架构](ARCHITECTURE.md)

## 下一次评审

先用同一组测试日程验证两条路径。用户打开地图可以比较路线，关闭应用后，已授权的服务仍能识别需要改变行动的风险。后者是待验证目标。

| 阶段 | 交付与退出条件 | 验收 |
| --- | --- | --- |
| 先跑通一程 | 仅连接日历，核对起点、到场时间、建议出发与备选，取消预览不改变选择 | W01–W08、W15、W26 |
| 主动跟踪 | 比较稳定通勤与延误通勤，在锁屏、断网恢复、改期、取消和撤权后核对实际提醒与停止行为 | W09–W11、W16–W19、W21–W24 |
| 多段联动 | 延长会议，检查下游衔接与返程，未受影响的路线保持 | W20、W25 |
| 个人经验 | 确认偏好范围、单次覆盖、删除与回顾脱敏 | W12、W14 |

全程执行 W13 账号隔离。先用合成事件回放，再用授权测试账号与真机验证通知到达、误报、漏报及耗电。未验证的平台只声明已支持的前台能力。外部交易与代发消息不进入本轮。

## 怎样判断旧实现能否复用

| 旧实现 | 可以先复验 | 需要重新设计或核对 |
| --- | --- | --- |
| [V6 地图与路线](https://github.com/NextVariable/wayline/blob/06e62da1a40be32228eadbd235feed8b75341d84/src/lib/spatialMap.ts) | 断线处理、图层复用、标签避让 | 用普通日历地点验证，排除样例专用数据的影响 |
| [V6 衔接计算](https://github.com/NextVariable/wayline/blob/06e62da1a40be32228eadbd235feed8b75341d84/src/experience/connection.ts) | 缓冲不足与真正迟到的区分 | 全程推演、固定班次、个人预留只计算一次 |
| [A+ 选择状态](https://github.com/NextVariable/wayline/blob/06e62da1a40be32228eadbd235feed8b75341d84/src/experience/useRouteSelection.tsx) | 切换时保留原路线、取消等待和失败重试 | 旧版会以首条路线初始化。新版要有未选择状态，预览不代表用户采用 |
| [V6 订单识别](https://github.com/NextVariable/wayline/blob/06e62da1a40be32228eadbd235feed8b75341d84/server/gmail-rail-orders.mjs) | 多人共用订单、改签与退款的识别 | 同号多票、旧通知晚到、缺少依据时的处理 |

按单项能力提交差异和验证结果。公开演示、旧界面、依赖升级和部署分开审查。可从[版本目录](archive/README.md)找回历史代码。

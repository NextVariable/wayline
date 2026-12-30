# Wayline 迭代档案 · v0.6 到 v0.7

2026 年 12 月 30 日 · 需求评审记录。以下旧版链接绑定提交，保留当时的目录和相对链接。主线继续迭代时，这些原文不随之变化。

| 归档对象 | 固定版本 |
| --- | --- |
| v0.5 工作台需求 | [12 月 16 日原文](https://github.com/NextVariable/wayline/blob/f33efa4bc3099da21349364b4bb495394c1c2435/docs/PRD.md) |
| v0.6 个人出行智能体 | [PRD 原文](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/docs/PRD.md) · [开发路线](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/docs/ROADMAP.md) |
| 本次重构前的产品演变史 | [从 WhereTo 到 Wayline](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/docs/HISTORY.md) |
| 产品依据 | [定位](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/docs/design/positioning.md) · [产品哲学](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/PRODUCT_PHILOSOPHY.md) |
| 历次界面 | [V2 至 V6 固定快照](README.md#界面版本) |

## 为什么再修一版

v0.5 解决如何在地图上做选择。v0.6 增加全天决策、跟踪和异常恢复，但首次成功仍停在打开地图。只靠地图验收，无法发现锁屏未送达、过期提醒或取消后仍被催促的问题。

| 评审问题 | v0.7 决策 | 验证 |
| --- | --- | --- |
| 用户不打开应用，还能得到帮助吗？ | 分开验收首次看懂和首次及时收到建议 | W16、W18、W21 |
| 订阅通知等于允许跟踪一切吗？ | 跟踪范围、系统权限与摘要分开，单次例外优先 | W19、W22、W23 |
| 何时需要打断用户？ | 变化要影响行动，重复事件合并，旧入口只看最新状态 | W15、W24、W25 |
| 信息不足时怎么办？ | 保留未知，区分未连接、无安排和同步失败 | W09、W11、W26 |

保留 W01–W20 的原始场景与编号。新增 W21–W26 是验收要求，未代表真机测试通过。后续记录需区分设计决定、代码合入与设备实测。

[当前 PRD](../PRD.md) · [持续更新的历程](../HISTORY.md)

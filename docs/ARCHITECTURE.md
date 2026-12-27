# Wayline 技术架构

R3 私有站从 [Worker](../deploy/sites/worker/index.js) 进入，使用站点身份与加密存储。[个人工作台](../src/r3/PersonalLive.tsx) 加载[高德 JS 地图](../src/r3/LiveMap.tsx)。[构建适配](../deploy/sites/sites.patch)只在独立副本中应用。下文为主线架构。

[文档中心](README.md) · [本地配置](development.md) · [主线功能](../PRODUCT.md) · [开发路线](ROADMAP.md)

本文描述 `main` 的完整工作台。浏览器负责界面和交互，Node 同源服务负责账号、外部来源和供应商请求。主线的产品目标见 [PRD](PRD.md)，V6 样例能力单独查阅[历史档案](archive/README.md)。

## 从一次出行追踪数据

以两场会面之间的转场为例。前一步的时间、地点或订单发生变化时，下游判断也必须更新。

| 环节 | 主要职责 | 从哪里读代码 |
| --- | --- | --- |
| 身份与工作区 | 识别当前账号、区分游客和演示空间 | [客户端入口](../src/App.tsx) · [账号服务](../server/accounts.mjs) · [演示保护](../server/demo-guard.mjs) |
| 读取来源 | 区分授权状态、同步结果、邮件订单和日历事件 | [Google 接入](../server/google-calendar.mjs) · [授权存储](../server/calendar-vault.mjs) · [订单解析](../server/gmail-rail-orders.mjs) · [日历同步](../src/lib/googleCalendarSync.ts) |
| 解析地点与归组 | 查找地点、关联已确认的订单、划分一趟出行 | [地点解析](../server/calendar-places.mjs) · [地点状态](../src/lib/calendarPlaces.ts) · [订单](../src/lib/businessOrders.ts) · [行程](../src/lib/businessTrips.ts) |
| 查询一程 | 生成相邻地点与出发条件，按方式查询时间和路径 | [当日地点](../src/lib/todayMap.ts) · [逐段查询](../src/lib/useTodayLegs.ts) · [交通服务](../server/travel-services.mjs) |
| 判断衔接 | 分开计算在途、额外接驳和个人预留，识别证据缺口 | [时间计算](../src/lib/smartRoutes.ts) · [可行性](../src/lib/tripFeasibility.ts) · [历史时间口径](archive/route-timing-verification.md) |
| 呈现与交互 | 在时间线和地图之间传递日期、选段和当前视野 | [时间线](../src/components/TodayPanel.tsx) · [交通选项](../src/components/RouteLeg.tsx) · [地图](../src/components/MapView.tsx) |

## 三个容易混淆的边界

**会面计划和用户位置。** 上一场会面的地址可用于计划转场。判断从现在的位置能否赶上需要有效定位。位置失效时保留时间、起点和证据，不将会场地址当成实时位置。

**比较和保存。** 当前 [App.tsx](../src/App.tsx) 的 `chooseTodayMode` 按账号及地点对记录交通方式。实现 PRD 的 W04–W05 时，临时比较、本段采用、长期偏好需要分开验证。不要在浏览方案时写入长期偏好。

**本机回答和外部服务。** [客户端上下文](../src/lib/aiContext.ts)、[服务端上下文](../server/ai/context.mjs)、[问答入口](../server/ai/routes.mjs) 与 [提案确认](../server/ai/proposals.mjs) 各自处理不同环节。按实际请求检查发送的数据和所属账号。样例回答只能证明样例路径，外部模型调用与真实数据授权分别验证。

## 修改后优先检查

| 改动位置 | 首先复验 | 现有样本 |
| --- | --- | --- |
| 账号、日历和订单 | 账号切换、同步失败、重复通知、改签和取消 | [账号](../src/tests/accountsServer.test.ts) · [日历](../src/tests/googleCalendarSync.test.ts) · [订单](../src/tests/gmailRailOrders.test.ts) |
| 地点与时间 | 同名场馆、交通结果过期、缓冲不足与真实迟到 | [地点](../src/tests/calendarPlaceEvaluation.test.ts) · [时间](../src/tests/smartRoutes.test.ts) · [可行性](../src/tests/tripFeasibility.test.ts) |
| 工作台和演示 | 恢复视野、来源切换、个人与演示数据隔离 | [工作台](../src/tests/tripWorkspace.test.ts) · [演示](../src/tests/demoWorkspace.test.ts) |

运行命令和配置见[开发说明](development.md)。真实账号、真机和外部路线按实际测试范围记录，使用合成数据公开复现步骤。

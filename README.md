# Wayline

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![CI](https://github.com/NextVariable/wayline/actions/workflows/ci.yml/badge.svg)](https://github.com/NextVariable/wayline/actions/workflows/ci.yml)

**把行程可视化。**

Wayline 为经常出差的人把日历、地图和已订交通住宿放在一起。打开就能看见今天去哪、两场会之间怎么走、时间够不够。跨城日程可以归成一趟出差，已确认的订单和未安排的部分一目了然。

**R3 受邀版**　[同一网址、独立 Google 账号和共享服务的运行说明](docs/r3-hosted.md)。此分支提供部署代码，以下公开演示链接仍使用示例行程。

## 开发中的公开原型

[在线体验 Wayline](https://wayline-preview.pages.dev/)。公网目前仍运行上一版上海至苏州三日案例。V2 候选统一使用 2026 年 12 月 5–6 日苏州往返上海案例，含参考车次、公开地点及合成订单。演示支持本地模拟录入与确认。当前视觉、信息架构及交互仍在迭代，见[公开发布说明](docs/public-preview.md)。

## 完整工作台

- **出发前**连接 Google Calendar 和 Gmail。会议和已订交通、住宿可按出差归组，缺少的地点或订单标为待核对。
- **当天**查看下一站、逐段通勤和时间余量，在时间线上补全地点或进入高德导航。
- **结束后**按月份和城市回看计划及已关联订单。

当前产品是面向中国大陆的 **AI-native Business Travel Workspace**。高德提供地图和路线，DeepSeek 解析主动录入的安排。Google 来源均只读，订单解析和私人行程问答在本地处理。当前范围以 [PRODUCT.md](PRODUCT.md) 为准。

## 当前版本与证据

稳定基线为 main 上的 RC.5（751db29，[PR #11](https://github.com/NextVariable/wayline/pull/11)）。V2 体验改进统一在 feat/uiux-v2 开发；该分支包含 bd51c45 的信息架构及 36da384 的 Today 地图工作台。视觉候选等待产品负责人实际体验。真实账号验证覆盖 Calendar 同步、Gmail 铁路订单和双来源状态保留。已用隔离的真实历史日程回放修复跨日显示、航站楼识别及香港通勤提示。手机浏览器尺寸、其他订单状态和失败路径的验证边界见[当前验收状态](docs/product-integration.md#当前验收状态)。

## 本地运行

准备 **Node.js 22.13+** 和 npm。

```bash
git clone https://github.com/NextVariable/wayline.git
cd wayline
git switch feat/uiux-v2
npm ci
npm run build
npm start
```

打开 [http://127.0.0.1:8787](http://127.0.0.1:8787/)。游客空间可用于体验基础界面和导入功能。独立桌面展示入口为 [`/showcase`](http://127.0.0.1:8787/showcase)，不影响日常工作台。实时地图、道路及 Google 集成需要相应配置。

配置从 [`.env.example`](.env.example) 复制到 `.env.local`。Google 本机回调路径为 `/api/auth/google/callback` 和 `/api/calendar/google/callback`。开发模式、凭证边界和可选供应服务见[开发与配置](docs/development.md)。

## 仓库结构

| 目录 | 内容 |
| --- | --- |
| [`src/`](src/) | React 网页、地图界面、产品逻辑与自动测试 |
| [`server/`](server/) | Node 同源服务、账号与同步、地图及交通供应接入 |
| [`shared/`](shared/) | 跨客户端和服务端共用的解析规则 |
| [`public/`](public/) · [`tests/fixtures/`](tests/fixtures/) | 静态资源与隔离验收样本 |
| [`docs/`](docs/README.md) | 当前设计、运行说明与验收记录 |

修改后运行 `npm test` 和 `npm run build`。

参见[更新记录](CHANGELOG.md)、[安全报告](SECURITY.md)和[行为准则](CODE_OF_CONDUCT.md)。

## 许可证

本项目采用 [MIT 许可证](LICENSE)。第三方代码与数据的来源及许可见[第三方声明](THIRD_PARTY_NOTICES.md)。

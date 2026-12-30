# Wayline

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![CI](https://github.com/NextVariable/wayline/actions/workflows/ci.yml/badge.svg)](https://github.com/NextVariable/wayline/actions/workflows/ci.yml)

**Wayline · 个人商务出行智能体（Personal Mobility Agent）**

[产品定位](docs/design/positioning.md) · [产品哲学](PRODUCT_PHILOSOPHY.md) · [演变历史](docs/HISTORY.md)

**Wayline 是面向日常通勤和短途商务差旅的 Personal Agent。** 它从你已经安排好的工作出发，把日历里的会面、邮箱里的车票和酒店订单放到同一张地图上，帮你判断今天怎么走、每段需要多久、上一场还能多留几分钟。

你照常安排工作。Wayline 在有安排的早晨汇总行程，定时复查你确认的路线。需要提前走时，告诉你发生了什么、现在怎么做。是否改行程，由你决定。

[观看出行演示](https://wayline-preview.pages.dev/entrance.mp4) · [试用公开示例](https://wayline-preview.pages.dev/) · [打开私人工作台](https://wayline-r3-personal.beefylamb8.chatgpt.site/)

公开演示使用模拟行程，可查看地图、比较路线和试算时间。私人 V7 经授权后可同步主日历和同账号的交通、住宿订单，在你确认后分段跟踪通勤和跨城转场。可为工作日和单次出行分别记住准备、早到、缓冲和接驳时间。采用固定起点定时核对，变化可能延迟。[查看验收范围](docs/V7-COVERAGE.md)

[产品介绍](PRODUCT.md) · [产品需求](docs/PRD.md) · [本地运行](#本地运行) · [开发路线](docs/ROADMAP.md) · [文档中心](docs/README.md) · [找回旧版](docs/archive/README.md)

## 从哪里开始

**日常开发从 `main` 开始。** 完整工作台、私有站和公开体验有不同的发布边界。

| 目标 | 代码来源 | 验收方法 |
| --- | --- | --- |
| V7 私人行程和出行提醒 | [hosting/v7](hosting/v7/README.md) · 私有站增量 | 所有者登录，核对地图、同步与后台回执。禁止公开真实日程 |
| [Cloudflare 公开体验](https://wayline-preview.pages.dev/) | [main 公开构建](deploy/francis/README.md) | 仅合成行程。对比 [线上版本](https://wayline-preview.pages.dev/wayline-revision.json) 与产品提交，分别检查高德底图、样式和路线 |
| 展位 | [产品嵌入入口](https://wayline-preview.pages.dev/exhibit/) | 官网从此入口加载，同步时核对实际 iframe 和线上版本 |

[历史分支与固定快照](docs/archive/unification.md) 仅供回查。Pages 直接上传仍可能显示旧分支名，以版本文件和线上资源为准。公开版仅在产品仓开发，严禁将私有部署包上传到 Pages。

| 我要做什么 | 打开这里 |
| --- | --- |
| 了解今天能用什么 | [主线功能](PRODUCT.md) · [开发与配置](docs/development.md) |
| 设计下一版 | [产品需求与用户旅程](docs/PRD.md) · [界面与交互](DESIGN.md) · [验收场景](docs/PRD.md#验收场景) |
| 参与开发 | [技术架构](docs/ARCHITECTURE.md) · [开发路线](docs/ROADMAP.md) · [协作约定](AGENTS.md) |
| 对照过去的画面 | [V6 候选](docs/README.md#版本与分支) · [V2 至 V5 历史版本](docs/archive/README.md#界面版本) · [历史演示代码](https://github.com/NextVariable/wayline/tree/08c7f42098a69354d28fee7a4176acc92691ff14) |

[合并前快照与回滚](docs/archive/unification.md) · [自动部署记录](https://github.com/NextVariable/wayline/actions/workflows/wayline-pages.yml)

## 现有工作台

- **出发前**　通过 Google Calendar 和 Gmail 分别只读同步日程与订单，把跨城活动归成一趟出差，核对缺少的地点和订单。
- **当天**　在时间线上看下一站、逐段通勤与时间余量，必要时补全地点或进入高德导航。
- **结束后**　按月份和城市回看计划与已关联订单。实际到访需另行确认。

国内地图与路线主要由高德提供。订单解析与私人行程查询使用本地逻辑。可选的 DeepSeek 智能录入处理用户主动提交的文本。连接来源与模型的配置见[开发与配置](docs/development.md)。

## 本地运行

使用 Node.js 22.13 或以上版本及 npm。下列命令运行默认分支。

```bash
git clone https://github.com/NextVariable/wayline.git
cd wayline
npm ci
npm run build
npm start
```

打开 [日常工作台](http://127.0.0.1:8787/)。游客空间可体验基础界面和导入功能。[独立桌面展示](http://127.0.0.1:8787/showcase) 使用合成数据。

启用地图、路线或 Google 同步前，参照 [`.env.example`](.env.example) 创建 `.env.local`。浏览器地图配置修改后重新构建。本机 Google 回调为 `/api/auth/google/callback` 和 `/api/calendar/google/callback`。详见[本地开发与凭证说明](docs/development.md)。

## 参与开发

[贡献指南](CONTRIBUTING.md) · [更新记录](CHANGELOG.md) · [安全报告](SECURITY.md) · [行为准则](CODE_OF_CONDUCT.md)

| 目录 | 内容 |
| --- | --- |
| [`src/`](src/) | React 工作台、地图、行程逻辑与自动测试 |
| [`server/`](server/) | Node 同源服务、账号与同步、地图与交通服务接入 |
| [`shared/`](shared/) | 客户端和服务端共用的解析规则 |
| [`public/`](public/) · [`tests/fixtures/`](tests/fixtures/) | 静态资源与隔离验收样本 |
| [`docs/`](docs/README.md) | 产品需求、开发说明、版本关系与历史验收 |

本项目采用 [MIT 许可证](LICENSE)。第三方代码与数据的来源及许可见[第三方声明](THIRD_PARTY_NOTICES.md)。

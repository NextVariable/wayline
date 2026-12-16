# Wayline

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE) [![CI](https://github.com/NextVariable/wayline/actions/workflows/ci.yml/badge.svg)](https://github.com/NextVariable/wayline/actions/workflows/ci.yml)

**在一张地图上看懂整趟出差。**

Wayline 把日历里的会面、邮件里的车票与住宿放在一起。在中国大陆跨城参会或连续拜访客户时，打开就能查看下一站、比较转场时间，判断什么时候该出发。

[产品需求](docs/PRD.md) · [现有功能](PRODUCT.md) · [本地运行](#本地运行) · [版本与分支](docs/README.md#版本与分支) · [全部文档](docs/README.md)

## 从哪里开始

| 想了解什么 | 入口 |
| --- | --- |
| 下一阶段要解决什么问题 | [产品需求与用户旅程](docs/PRD.md) · [14 个验收场景](docs/PRD.md#验收场景) |
| 下载仓库能运行什么 | 默认分支 `main` 包含 [PR #11](https://github.com/NextVariable/wayline/pull/11) 的工作台。[现有功能](PRODUCT.md) · [验证范围](docs/product-integration.md#当前验收状态) |
| 之前的界面迭代在哪里 | [V6 候选快照](https://github.com/NextVariable/wayline/tree/06e62da1a40be32228eadbd235feed8b75341d84) 包含 V5 及更早的界面探索，独立于主线。查看[版本关系](docs/README.md#版本与分支) |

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

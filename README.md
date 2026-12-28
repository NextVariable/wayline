# Wayline · R3

**在一张地图上看懂整趟出差。** 把已确定的会议、车次与住宿放回时间线。出门前核对缺项，转场时比较路线，结束后按计划回看。助手说明依据，选路和改期由你决定。

**当前产品开发与评审只看 [R3 分支](https://github.com/NextVariable/wayline/tree/codex/wayline-r3-live) 和 [草稿 PR #17](https://github.com/NextVariable/wayline/pull/17)。** [main](https://github.com/NextVariable/wayline/tree/main) 仍是仓库默认分支，尚未合入 R3。查看真实行程请使用本人私有站。

[待解决问题](docs/ROADMAP.md#当前未结问题) · [线上版本对照](deploy/sites/README.md#核对正在运行的版本) · [分支与历史](docs/README.md#版本与分支)

[产品需求](docs/PRD.md) · [体验与设计](DESIGN.md) · [验收场景](docs/PRD.md#验收场景) · [文档目录](docs/README.md)

## 选对入口

| 目标 | 从这里开始 | 如何确认 |
| --- | --- | --- |
| 使用自己的行程 | [ChatGPT Sites 私有站](deploy/sites/README.md) | 用获准的账号打开已有私有链接，在「信息来源」核对最近同步。网址和个人数据不写入仓库 |
| 在 Mac 运行 R3 | [本机启动](docs/r3-local.md) | 启动器打开本机 Chrome，读取本机配置和账号资料 |
| 在独立服务器部署 | [Node 受邀版](docs/r3-hosted.md) | 使用独立数据目录与邀请名单，按部署域名登记 Google 回调 |
| 研究旧版界面 | [对照与历史](docs/README.md#版本与分支) | V6、静态 R3 和 Cloudflare 公开演示使用各自的资料与构建方式 |

## 私人行程如何更新

[站主定时更新](deploy/sites/README.md#仅本人使用的定时更新)和 [Google 账号直连](deploy/sites/README.md#逐项验收)是两条独立路径。前者按要求保持暂停。后者支持站主在私有站[恢复原 Google 配置](deploy/sites/README.md#google-直连验收)，日历与 Gmail 分开授权。保存配置后还要核对真实同步时间。检查线上版本时请看[部署对照](deploy/sites/README.md#核对正在运行的版本)和 [R3 评审单](https://github.com/NextVariable/wayline/pull/17)。

## 从源码开始

使用 Node.js 22.13 或以上版本及 npm。新建工作副本时直接指定目标分支。

```sh
git clone --branch codex/wayline-r3-live https://github.com/NextVariable/wayline.git wayline-r3
cd wayline-r3
npm ci
```

**Mac 本机**　运行 `npm run build:mac`，再运行 `node scripts/mac-local.mjs`。本机服务停止后，浏览器的本机地址也会失效。远程使用需部署到私有站或受邀服务器。

**私有站验证**　运行 `npm run test:sites`。它在临时目录应用部署补丁、构建工作台和 Worker，验证账号隔离与接口，不发布站点。仅需检查供应商字段时运行 `npm run check:r3 -- /path/to/.env.local`，详见[配置与验收](deploy/sites/README.md#逐项验收)。

**Google 授权**　同一 OAuth 网页客户端需登记当前环境的两个完整回调地址。Gmail 和登录使用 `/api/auth/google/callback`，Calendar 使用 `/api/calendar/google/callback`。本机地址和线上域名分别登记。

## 在哪里改

| 任务 | 代码 |
| --- | --- |
| 真实行程、地图和交互 | [个人工作台](src/r3/PersonalLive.tsx) · [地图](src/r3/LiveMap.tsx) · [日程归组](src/r3/personalAgenda.ts) |
| 高德及路线 | [地图连接](src/r3/MapConnection.tsx) · [地图代理](server/mac-map.mjs) · [交通服务](server/travel-services.mjs) |
| 日历、邮件与助手 | [Calendar](server/google-calendar.mjs) · [账号与 Gmail](server/accounts.mjs) · [AI](server/ai/) |
| 运行环境 | [Sites](deploy/sites/) · [Node](server/hosted.mjs) · [Mac](scripts/mac-local.mjs) |

提交前查看[协作约定](AGENTS.md)和[贡献指南](CONTRIBUTING.md)。仓库采用 [MIT 许可](LICENSE)，第三方服务另见[说明](THIRD_PARTY_NOTICES.md)。

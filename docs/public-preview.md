# Wayline 公开交互原型

[打开公开原型](https://wayline-preview.pages.dev/)。版本用于展示和体验，产品视觉、信息架构及交互尚未通过最终验收。

## 架构与能力

| | 公开原型 | 完整工作台 |
| --- | --- | --- |
| 客户端 | React/Vite 静态产物，挂载独立演示工作区 | React/Vite，连接同源 Node.js 服务 |
| 行程与订单 | 固定的上海日程与苏州两日出差。去程、住宿、返程和改签均为合成记录 | Google Calendar 与 Gmail 只读接入，支持 ICS 和手动录入。确定性规则处理去重、改签和归组 |
| 地图与时间 | Leaflet 加载 OpenStreetMap 底图。虚线和耗时为样例。可比较交通方式、查看门到门估算、缓冲及出发建议 | 高德地点、地图、通勤和导航。实时查询、未来参考和历史回放有各自的时间边界 |
| 智能录入 | 本地模拟解析，用户确认后保存在当前浏览器。可在设置中重置 | DeepSeek 处理用户主动输入，私人日程和订单沿用服务端隔离。本地业务逻辑负责通勤计算与风险判断 |
| 账户 | 无需登录。无 API、Functions 或 Node 服务 | 账号、同步与持久化由 Node.js 服务处理 |

示例显示的车次、酒店、时间与路线均用于说明产品行为。公开原型的个人修改只留在浏览器。地图瓦片按需加载，依赖 OpenStreetMap 公共服务。[瓦片使用政策](https://operations.osmfoundation.org/policies/tiles/)

高德仅用于完整工作台。公开域未绑定高德 Key，公开预览消耗高德额度为零。将来启用高德前，需通过控制台核对该应用实际许可和配额，确认生产域名白名单，将安全密钥保留在服务端代理并设置限额。当前没有拿本地测试 Key 的配额推定公开许可。[使用协议](https://lbs.amap.com/pages/terms/) · [域名校验](https://lbs.amap.com/news/initialization_amap) · [服务配额](https://lbs.amap.com/upgrade) · [JS API 安全配置](https://lbs.amap.com/api/javascript-api-v2/guide/abc/jscode)

## 发布与回退

稳定基线保留在 `main`，日常开发在 `feat/uiux-v2`。Cloudflare Pages 项目 `wayline-preview` 采用直接上传，生产分支为 `release/wayline-preview`。GitHub CI 在预览分支检查普通构建、公开构建及服务回归，Cloudflare 发布单独执行。

1. 将本次决定公开的变更带入 `release/wayline-preview`，提交并推送。检查 GitHub CI。
2. 从该提交运行 `npm ci`、`npm run lint`、`npm test` 及 `npm run build:public`。公开构建隔离环境变量和默认静态目录，并校验发布文件。
3. 使用已有 Cloudflare Pages 写入授权，仅上传 `dist-public/`。从仓库外运行命令可确保 Wrangler 只上传目标目录。把路径和 SHA 替换为已审阅提交的实际值。

   ```sh
   npx wrangler pages deploy /absolute/path/to/wayline/dist-public \
     --project-name wayline-preview --branch release/wayline-preview \
     --commit-hash VERIFIED_GIT_SHA
   ```

4. 通过公网核对静态页面、地图、演示旅程和 API 返回。部署包应包含 `404.html` 和 `_headers`，不包含 Functions、Worker、原始凭证或工作区数据。公开页面禁止向 API 发起连接。
5. 回退时在 Pages 项目的 Deployments 选择上一条已验证的生产部署，或从对应 Git 提交重新构建并直接上传。保留 Git 历史。[直接上传与回退](https://developers.cloudflare.com/pages/get-started/direct-upload/)

公开站点使用免费 Pages 静态请求和默认域名，无 Worker、付费模型或高德 API 费用。OSM 瓦片是尽力服务，发布额度受 [Pages 限制](https://developers.cloudflare.com/pages/platform/limits/) 约束。[Cloudflare 静态请求计费](https://developers.cloudflare.com/pages/functions/pricing/)

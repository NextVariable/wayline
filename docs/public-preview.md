# Wayline 公开交互原型

**公开演示档案**　下文描述当时的样例环境。真实账号、地图和同步只在对应的 [R3 环境](../README.md)验收。

[打开公开原型](https://wayline-preview.pages.dev/)。版本用于展示和体验，产品视觉、信息架构及交互尚未通过最终验收。

当前公网为发布分支的三日案例。开发候选的两日案例等待产品负责人审美验收与发布授权。

## 架构与能力

| | 公开原型 | 完整工作台 |
| --- | --- | --- |
| 客户端 | React/Vite 静态产物，挂载独立演示工作区 | React/Vite，连接同源 Node.js 服务 |
| 行程与订单 | 公网为上海至苏州三日示例。候选为 12/5–12/6 苏州往返上海，含 G7209、G7376 参考车次、已核对的公开地点以及合成会议、住宿和改签 | Google Calendar 与 Gmail 只读接入，支持 ICS 和手动录入。确定性规则处理去重、改签和归组 |
| 地图与时间 | 高德 JS API 2.0 使用原有地图组件和同源安全代理。虚线和耗时为样例。可比较交通方式、查看门到门估算、缓冲及出发建议 | 高德地点、地图、通勤和导航。实时查询、未来参考和历史回放有各自的时间边界 |
| 智能录入 | 本地模拟解析，用户确认后保存在当前浏览器。可在设置中重置 | DeepSeek 处理用户主动输入，私人日程和订单沿用服务端隔离。本地业务逻辑负责通勤计算与风险判断 |
| 账户 | 无需登录。Pages 只接受地图配置和严格受限的样式请求 | 账号、同步与持久化由 Node.js 服务处理 |

V2 候选按北京时间 12/5–12/6 回放。西岸至张江的 28→40 分钟是模拟拥堵。其它演示路线为估算，真实高德底图仍负责地图显示。两次聚餐以相邻活动的公开地点为锚点。公开原型的个人修改只留在浏览器。地图不可用时，行程和时间线继续可读。

启用高德前，通过控制台核对应用实际许可、配额和超额停止规则，确认生产域名白名单，并在代理中启用审核后的硬性额度。公开版只使用 JS API 的 Key，安全密钥留在服务端。[使用协议](https://lbs.amap.com/pages/terms/) · [域名校验](https://lbs.amap.com/news/initialization_amap) · [服务配额](https://lbs.amap.com/upgrade) · [JS API 安全配置](https://lbs.amap.com/api/javascript-api-v2/guide/abc/jscode)

## 发布与回退

当时的开发分支为 `feat/uiux-v2`。Cloudflare Pages 项目 `wayline-preview` 采用直接上传，生产分支为 `release/wayline-preview`。GitHub CI 在预览分支检查普通构建、公开构建及服务回归，Cloudflare 发布单独执行。

1. 将本次决定公开的变更带入 `release/wayline-preview`，提交并推送。检查 GitHub CI。
2. 从该提交运行 `npm ci`、`npm run lint`、`npm test` 及 `npm run build:public`。公开构建隔离环境变量和默认静态目录，并校验发布文件。
3. 按[高德发布配置](../deploy/cloudflare-preview/README.md)装配仅供地图使用的 Worker，再上传经审核的 `dist-public/`。把路径和 SHA 替换为已审阅提交的实际值。

   ```sh
   npx wrangler pages deploy /absolute/path/to/wayline/dist-public \
     --project-name wayline-preview --branch release/wayline-preview \
     --commit-hash VERIFIED_GIT_SHA
   ```

4. 通过公网核对静态页面、地图、演示旅程和 API 返回。首页及展位 HTML 的 `meta[name="wayline-revision"]` 标记构建时的 Git SHA。发布只使用已提交且工作区干净的构建。部署包应包含 `404.html` 和 `_headers`，只包含地图用 Worker、校验通过的静态文件和访问策略。Google、Gmail、路线查询和模型均没有公网接口。
5. 回退时在 Pages 项目的 Deployments 选择上一条已验证的生产部署，或从对应 Git 提交重新构建并直接上传。保留 Git 历史。[直接上传与回退](https://developers.cloudflare.com/pages/get-started/direct-upload/)

静态请求适用 Pages 免费策略。高德及代理请求须分别落在已核实的免费额度内，发布额度受 [Pages 限制](https://developers.cloudflare.com/pages/platform/limits/) 约束。[Cloudflare 静态请求计费](https://developers.cloudflare.com/pages/functions/pricing/)

# 高德公网预览部署

公开构建使用原有高德 JS API 2.0。浏览器从同源配置接口读取专用于 JS API 的公开 Key，`serviceHost` 指向同源 `/_AMapService`。安全密钥保存在 Pages Secret，Web 服务 Key 不参与发布。

先在高德控制台确认目标主机的 JS API 域名白名单、公开作品用途许可、实际剩余额度和超额停止规则。公网底图直接读取高德栅格瓦片，镜头、点位和图层交互沿用高德 JS API 2.0。深色模式在栅格底图上着色，正式工作台继续使用高德矢量样式。主页面保留严格脚本策略和禁止嵌入的规则。仅 `/exhibit/` 可由配置中的同环境官网嵌入。Pages 代理硬限制透传的地图样式请求，供应商直连用量由高德侧控制和监控。

发布项目需要配置 `AMAP_PUBLIC_HOSTNAME`、`AMAP_JS_KEY`、`AMAP_JS_SECURITY_CODE` 和不高于批准额度的 `AMAP_STYLE_DAILY_LIMIT`。使用 D1 绑定 `AMAP_QUOTA`，执行同目录 `quota.sql`。在本地启动或预发布验证前保持生产配置分离。凭据通过 Cloudflare 控制台安全录入。配置缺失时代理停用。

运行 `npm run build:public` 后，将 `amap-edge.mjs` 作为 `dist-public/_worker.js` 随审核通过的产物上传。在同一目录加入 `_routes.json`，内容为 `{"version":1,"include":["/_AMapService/*"],"exclude":[]}`，确保静态文件请求绕开 Worker。仅当地图、配置接口、额度与隔离实测通过后更新生产域名。正式预览只开放地图配置和受限样式请求，普通 REST、路线、登录与模型请求均无公网后端。

[高德 JS API 安全代理](https://lbs.amap.com/api/javascript-api-v2/guide/abc/jscode) · [Pages Worker 高级模式](https://developers.cloudflare.com/pages/functions/advanced-mode/) · [Pages Functions 免费额度](https://developers.cloudflare.com/pages/functions/pricing/)

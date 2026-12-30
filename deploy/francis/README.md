# 公开行程体验

`codex/wayline-geohub-exhibit` 负责公开行程。R3 个人站、V7 开发版和公开体验各自发布。个人站的真实日历、账号及提醒不能复制到公开站。

修改 src/r3 的地图、问答、布局以及 deploy/francis 的服务逻辑后，执行 npm ci、npm run lint、npm test、npm run build、node deploy/francis/test-edge.mjs、node deploy/francis/stage.mjs。后者只生成 dist/public-exhibit，不写官网。官网按审核过的发布记录导入 r3、路由和 Worker，保留 Cloudflare 加密变量。Worker 服务端配置每日 40 次、单次 400 token 上限。更新视频时仅提供公开样例。

历史来源为官网 1f10744 的浏览器产物和对应的公开构建源码。保留已发布的高德主地图、失败回退、问答和小屏布局。

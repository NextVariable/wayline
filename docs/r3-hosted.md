# R3 受邀版

上线后，所有人访问同一个 HTTPS 网址的根路径。每名受邀者用自己的 Google 账号登录。高德地图、路线和 DeepSeek 由站点统一提供，用户无需安装或填写密钥。只读日历和 Gmail 订单分开授权，拒绝其中一项不会关闭另一项。新设备仍需登录，有效的账号授权可以复用。撤销授权、凭据失效或 Google 要求重新验证时需重新连接。

## 部署前

1. 准备一个独立域名和一个能运行 Node 的单实例服务，数据目录持久挂载。反向代理将整个域名转发给同一服务，包括 /api/ 和 /_AMapService/，保留原始 Host、Origin 和 Cookie。仅缓存带哈希的 /assets/，禁止缓存 HTML、授权回调和个人数据。关闭授权回调查询参数的访问日志。只上传 dist-hosted 静态文件无法运行账号、同步和密钥代理。
2. 按 [运行配置](../deploy/hosted.env.example) 在服务端注入变量。PUBLIC_ORIGIN 使用实际 HTTPS 域名，不带末尾斜线。WAYLINE_INVITED_EMAILS 填本人和受邀者的完整 Google 邮箱，逗号分隔。修改后重启服务，移除的邮箱将不能继续使用原会话。移除邀请不会主动删除该账号已存数据。
3. 给 Google 网页 OAuth 客户端登记以下两个完整地址，替换示例域名。启用 Calendar 和 Gmail API。若 Google 项目处于测试状态，也把受邀者添加为测试用户。登录和 Gmail 授权共用第一个回调。
   - https://trips.example.org/api/auth/google/callback
   - https://trips.example.org/api/calendar/google/callback
4. 给高德 JS Key 设置正式域名限制。登录后浏览器会收到该 JS Key。高德安全码、Web 服务 Key、Google 客户端密钥和 DeepSeek 密钥只在服务端使用。不要把它们传给前端构建或写入 Git。GeoHUB 日间样式可选。
5. 复制现有的 AI_DAILY_BUDGET_USD 和 AI_DAILY_CALL_LIMIT，确认沿用已批准额度后设置 AI_BUDGET_ACKNOWLEDGED=1。缺少额度会阻止启动。全站共用每日金额和任务次数，按上海日期计。若有自定义模型、价格和限速，沿用原配置。保留高德控制台限额。多实例、另一个 Mac 服务或新建数据卷不会共用当前用量账本，切换时停掉旧服务并核对当日剩余额度。

## 运行方式

在仓库根目录选择一种。容器只对本机的 HTTPS 反向代理开放端口。持久卷保存账号、授权、工作区、缓存和用量，限制访问并加密备份。生产密钥文件放在仓库外。

```sh
docker build -f deploy/Dockerfile.hosted -t wayline-r3 .
docker run -d --name wayline-r3 --env-file /etc/wayline/hosted.env \
  -v wayline-private:/data -p 127.0.0.1:8787:8787 wayline-r3
```

直接运行需要 Node 22.13 或更新版本，配置使用进程变量或本机忽略提交的 .env.hosted。WAYLINE_DATA_DIR 设为服务用户可写的独立绝对路径，放在网站目录之外。线上服务不读取开发机 .env.local，不会自动迁移 Mac 上的授权或行程。

```sh
npm ci
npm run providers:install
npm run build:hosted
npm run test:hosted
npm run start:hosted
```

## 上线验收

自动检查使用临时数据目录和替代接口，不调用付费服务。/healthz 只反映进程存活。发布链接前还要核验以下真实流程。

- 未登录时只能进入登录流程，未受邀邮箱无法使用付费接口。检查桌面与手机。
- 两个受邀账号分别登录，核对各自日历、邮件订单和工作区互不可见。在第二台设备登录同一账号，核对同步和旧版本写入冲突提示。
- 两个账号分别加载高德底图和真实路线，向助手提开放问题并检查模型回答来源及共享用量。行程计算可由规则完成，不能用它来证明模型已接通。
- 重启后确认账号、授权和用量仍在。静态公开演示与受邀版分别维护。

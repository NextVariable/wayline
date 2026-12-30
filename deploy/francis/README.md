# 公开行程体验

`main` 负责公开行程。R3 个人站、V7 开发版和公开体验各自发布。个人站的真实日历、账号及提醒不能复制到公开站。

修改 src/r3 的地图、问答、布局以及 deploy/francis 的服务逻辑后，执行 npm ci、npm run lint、npm test、npm run build、node deploy/francis/test-edge.mjs、node deploy/francis/stage.mjs。后者只生成 dist/public-exhibit，不写官网。官网只使用独立产品的 /exhibit/，不再导入产物。Worker 服务端配置每日 40 次、单次 400 token 上限。更新视频时仅提供公开样例。

历史来源为官网 1f10744 的浏览器产物和对应的公开构建源码。保留已发布的高德主地图、失败回退、问答和小屏布局。

## 独立产品发布

公开版从本分支发布到 Cloudflare Pages 项目 wayline-preview。不要把旧 release/wayline-preview 或个人站构建覆盖到生产。直接上传项目的 Source 栏可能显示历史分支名，核对 /wayline-revision.json 中的完整提交和静态文件名。

完成前述验证后运行 `node deploy/francis/pages.mjs "$(git rev-parse HEAD)"`。如需 GeoHub，请使用产品的 VITE_AMAP_DAY_STYLE 或构建时传入公开样式 ID WAYLINE_PUBLIC_STYLE_ID。只上传 dist/wayline-pages 的内容，保留 _worker.js、_headers 和 _routes.json。根路径独立打开，/exhibit/ 仅允许 francis-site.pages.dev 嵌入。保留上个 Pages 部署以供回滚。

生产环境要分别检查 JS API、路线和问答。AMAP_PUBLIC_HOSTNAME 为 wayline-preview.pages.dev。AMAP_JS_KEY 和 AMAP_JS_SECURITY_CODE 用于底图，AMAP_QUOTA 绑定现有 D1，保留 AMAP_STYLE_DAILY_LIMIT。路线优先使用 AMAP_WEB_SERVICE_KEY，缺少时仅允许高德 JS SDK 查询示例中的固定区间，问答需要 DEEPSEEK_API_KEY 和 WAYLINE_USAGE。加密值只在产品服务端配置。缺少路线或模型时保留带来源的参考时间及本机问答。严禁转发到官网借用凭据。

上线后用真实浏览器核实 .amap-container、标记和缩放，单独验证样式与路线。出现“高德基础图”时检查前面的失败阶段并重试，不能据此验收 GeoHub。公开版仅展示合成案例。官网直接嵌入 /exhibit/。旧导入流程已停用。

公开示例中的高德 JS API 2.0 使用动态模块加载。独立构建为此允许脚本字符串求值，仍限制脚本域、入口脚本哈希、嵌入来源与联网范围。这份策略仅用于无登录、无私人数据的公开版，禁止复用到个人站。SDK 路线请求只转发指定的驾车与公交路径，检查示例起终点和配额。未拿到有效结果时不得把参考值标为实时结果。

## 自动部署

main 的公开构建输入更新时，.github/workflows/wayline-pages.yml 运行测试、构建并发布到 wayline-preview，再比对生产版本及文件内容。私有站增量不进入公开构建。文档单独改动不发布。手动触发也只接受 main。

仓库 Actions 需要 CLOUDFLARE_ACCOUNT_ID 和 CLOUDFLARE_API_TOKEN（限定对应账号的 Pages 编辑权限）。高德与模型密钥仅放在产品的 Pages 环境。日间样式优先使用 Pages 的 VITE_AMAP_DAY_STYLE，兼容 WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE 和 WAYLINE_PUBLIC_STYLE_ID。核验以高德样式服务响应和支持 WebGL 的实机为准。

## 日间配色验收

独立页和 /exhibit/ 使用同一份 Worker 配置。public-map.json 只记录旧展位使用的公开 GeoHUB 配色编号，项目内称为「上海晴昼」。不在此处保存 JS Key、服务密钥或安全码。运行时变量优先于构建变量，未配置时使用仓库默认编号。

分别检查版本、样式编号、样式接口和设备渲染。对照同一天、视野、主题及相同容器尺寸。缺少 WebGL 时显示高德标准图。完整验收还需实际在支持 WebGL 的 Chrome 中切换深浅色、检查日间样式请求并对照两处地图。

## 发布后检查

运行 `node deploy/francis/verify-live.mjs` 检查公开入口、嵌入权限、日间样式配置及官网线上脚本中的展位地址。可追加预期的完整发布提交。仅修改文档时，线上版本可早于 main。若有意覆盖默认样式，同步设置 Actions 变量 WAYLINE_PUBLIC_STYLE_ID。官网构建入口改名时需复查检测规则。此项检查不访问私人账户，也不代替 Chrome 实机渲染验收。

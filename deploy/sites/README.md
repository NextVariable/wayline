# R3 · ChatGPT Sites 私有站

[返回仓库](../../README.md) · [字段模板](.env.example) · [Mac 本机](../../docs/r3-local.md) · [独立 Node 服务](../../docs/r3-hosted.md)

只更新原私有站，保留项目标识、本人访问范围、存储绑定和加密密钥。GitHub 存代码，Sites 保存运行配置。Git 提交、站点发布、用户授权和首次同步分别验收。

## 从仓库复现

先安装 Node.js 22.13+ 和 Python 3.9+（刷新脚本仅使用标准库）。在仓库根目录完成 `npm ci` 后运行 `npm run test:sites`。命令在临时目录从 Git 所跟踪的路径读取工作区文件，应用 [适配补丁](sites.patch)，构建真实工作台和 Worker，并执行[隔离测试](test.mjs)和[刷新脚本测试](../../tests/hosted/sites-refresh.py)。本地验证使用保留的示例域名、随机测试凭据和临时存储，不连接外部账号。

部署时，在原 Sites 检出目录保留 `.openai/hosting.json` 与 `BUCKET`，使用已核实的 R3 提交生成干净的 `upstream/`。复制本目录的适配文件，在 `upstream/` 应用一次 `git apply ../sites.patch` 并执行 `npm ci`。将 `worker/index.js`、`test.mjs`、`preview.mjs` 和 `refresh.py` 中的示例来源替换为同一私有站 HTTPS 来源，末尾不加斜线。只在私有部署副本中替换。站点根目录执行 `npm run build` 和 `node test.mjs`，确认仅打包 `dist/`。预览程序只用于本机测试，不能作为身份服务部署。

### 核对正在运行的版本

从 Sites 当前成功部署的记录读取版本号和源码提交，按对应的 GitHub 提交应用补丁后比较文件。两个仓库的提交号各自独立。不要仅依据站点内旧 README 的起始版本判断前端新旧。

| 已核对的私有版本 | 对应 R3 应用代码 | 说明 |
| --- | --- | --- |
| v15 · `d5d3b89` | [`0d8146d`](https://github.com/NextVariable/wayline/commit/0d8146d1ea4b02ed23116de077125d8789558a0e) | 当前私有部署。修复选择日历时的请求解析错误。隔离测试验证首次读取和重开后状态。 |
| v14 · `3e36280` | [`75ff0f0`](https://github.com/NextVariable/wayline/commit/75ff0f058bccd46d59636932b7f09a8459430501) | 支持站主恢复 Google 配置，修复授权返回、账号切换、邮箱刷新、地图状态和助手预算。 |
| v13 · `7bfe1f3` | [`0a53e36`](https://github.com/NextVariable/wayline/commit/0a53e3635464ddaeba1dbd2938264f61f81e60ef) | 更新延迟时提示核对原日历，过期时隐藏旧安排，读取失败后自动重试。 |
| v12 · `b959f7a` | [`d101770`](https://github.com/NextVariable/wayline/commit/d101770fe1f55bec4f00a601fcbc4147f917bacb) | 已对齐刷新脚本、检查命令、测试和说明。工作台与 Worker 合并产物和 v11 逐字节一致。 |
| v11 · `28c8894` | [`107cd8f`](https://github.com/NextVariable/wayline/commit/107cd8f00ace208d1705922fa6208108c7f8639d) | 界面、地图、助手及服务端实现已核对。该历史版本未包含全部检查命令。定时刷新脚本使用本站来源。 |

## 配置边界

- 在 Sites 私有运行设置中按[模板](.env.example)配置。保留原 `WAYLINE_VAULT_KEY`，更换会使旧数据无法读取。不要复制其他项目的值。
- 本机可用 `npm run check:r3 -- /path/to/.env.local` 核对一份原始文件。不加路径只检查当前进程。检查只列字段状态，不上传、不改写、不验证凭据有效性。
- `WAYLINE_MAP_OWNER` 为指定账号开启「恢复个人地图」和独立的 Google 客户端管理入口。个人选择配置文件并确认后，地图字段按账号加密保存。浏览器只收到地图 JS Key 和样式 ID。私有账号配置与站点共享配置分别核对。
- 可选的 `WAYLINE_OWNER_IMPORT` 仅用于本人授权的限时导入。按邮箱和站点身份隔离，到期停止读取。正式同步后核对来源，下一次部署清理已过期的导入。个人记录永不提交到 Git。

## 仅本人使用的定时更新

目前按站主要求暂停，保持关闭。只有在 Sites 平台已强制仅站主可访问、站主授权读取两项来源并核实主日历和邮箱都属于该账号后，才可设置 `WAYLINE_PRIVATE_SYNC=1` 和 `WAYLINE_MAP_OWNER`。放开站点访问范围前先停任务、关开关并重新部署。该入口依赖 Sites 私人访问控制，不得在公开或自行托管的服务上启用。

- 使用站点服务身份向 `/api/r3/sync` 提交完整的北京时间七天窗口，核对两项来源后以 `replace` 写入，用 `receipt` 回读更新时间和数量。任务不使用访客身份，不能通过此入口读取行程明细。缺少任一来源时保留旧快照。
- 只保存最小行程字段和已确认的坐标。任务写入加密存储，站主重新登录后由 `/api/r3/import` 读取，24 小时未更新就停止展示。隐藏只持续到下一次刷新。仓库保留[任务说明](PRIVATE_SYNC.md)和[刷新脚本](refresh.py)的通用副本。部署到同一私有站根目录，更新前保留站主已核实的来源限制和账号选择。禁止把服务凭证、正文或私人数据放入计划或代码。
- 工作台分别显示最近一次更新与 Google 直连状态。定时更新不授予 Google OAuth 权限，不能据此宣称已完成访客授权或实时推送。GeoHUB 接口检查与当前浏览器的矢量渲染结果也要分别核实。

调度由站点外已获授权的任务执行。重新部署不自动创建任务。恢复时先查现有任务，避免重复，再按任务说明写入并回读。断开前先停任务。客户端凭据、站点标识、调度实例及私人快照都不进 Git。

## 逐项验收

| 能力 | 需要的配置 | 通过条件 |
| --- | --- | --- |
| 高德 JS 地图 | `VITE_AMAP_KEY`、`VITE_AMAP_SECURITY_CODE`，控制台允许本站域名 | 在工作台内缩放、点选地点，看到自有标记。加载失败保留行程，禁止自动嵌入第三方网页 |
| GeoHUB | `VITE_AMAP_DAY_STYLE`，旧字段 `WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE` 仍可用 | 切换日间，核对「上海晴昼」样式编号、样式请求和同视野显示。底图加载事件单独不足以证明样式生效 |
| 路线 | 独立的 `AMAP_WEB_SERVICE_KEY`，兼容旧名 `AMAP_KEY` | 选择两处已确认地点，分别查驾车与公交，核对分段路径与时间 |
| Google Calendar | `GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET` | 登录后独立授权只读日历，选择日历，核对新同步事件和时间 |
| Gmail | 与日历共用 OAuth 客户端，独立授权 | 核对同步时间和支持的订单。没有订单时不把空结果当作连接失败 |
| DeepSeek | `DEEPSEEK_API_KEY`、`AI_DAILY_CALL_LIMIT`、`AI_DAILY_BUDGET_USD`、`AI_BUDGET_ACKNOWLEDGED` | 按原批准额度验证一次模型响应及用量。没有原额度时保持停用，不用本地回答代替 |

### Google 直连验收

1. 站点身份仍由 ChatGPT 提供。先确认站点登录邮箱与 Google 主日历、Gmail 账号一致。不同邮箱会被拒绝，即使已经在浏览器登录 Google。
2. 在同一个 Google Cloud 项目确认已启用 Calendar API 和 Gmail API。使用 Web 应用客户端，测试阶段将受邀账号加入测试用户。按下方地址核对重定向 URI。
3. 仅站主使用时，若服务端未设共享凭据，在「信息来源」选择「管理个人 Google 配置」，或直接访问本站 `/api/r3/google-setup`。选择 Web 客户端 JSON 或含两项配置的原 `.env.local`。浏览器本地解析，确认后只发送 Google 客户端 ID 和密钥，按站主身份加密保存。保存后会打开信息来源，无需重新部署。更换前先断开两项授权并移除旧配置。共享配置优先，个人配置不向其他用户提供。其他用户需要站点统一配置客户端并重新部署，再分别授权。不要把下载的凭据、授权码、令牌或回调查询参数贴到仓库、聊天或截图。
4. 分别授权日历和邮箱。选中目标日历，核对一条真实事件的时间、地点，再核对订单同步时间。重新打开后检查连接是否保留。用另一受邀账号验证数据隔离后再开放。
5. 桌面与手机尺寸已用隔离数据验证配置文件识别、授权入口、取消后的返回和配置移除。模拟 Google 授权成功后，核对日历选择、首次读取、Gmail 空结果以及重新打开后的同步状态。
6. `npm run test:sites` 模拟 Google 返回，覆盖两个回调、邮箱不一致、重复回调、日历选择、首次同步和再次读取连接状态。它无法验证 Google 控制台设置、线上 Cookie 传递或真实数据同步。

在 Google 的同一网页客户端登记以下两个完整地址。把域名换成实际站点域名，保留路径，不添加末尾斜线。

- `https://wayline.example.com/api/calendar/google/callback`
- `https://wayline.example.com/api/auth/google/callback`

已登录的 `/api/r3/providers` 只反映配置线索。分别查看日历、Gmail 和 AI 的状态及真实结果后，才能判断服务是否可用。修改共享环境变量后需重新部署对应私有版本，并核对其他账号无法访问个人数据。

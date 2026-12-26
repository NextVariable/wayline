# Wayline R3 · 个人行程

Mac 版通过本机服务打开 Google Chrome。个人入口为 `http://127.0.0.1:8787/?route=r3`，旧入口 `?route=personal` 也会进入同一视图。静态预览无法登录，不承载个人数据。

## 开始使用

使用已构建的 Mac 包时，解压并双击「打开 Wayline.command」。需要 Google Chrome 和 Node.js 22.13 或更新版本。保持终端运行，按 Control + C 停止。不要同时开启使用同一份资料的其他 Wayline 服务。

从仓库构建时，在当前候选分支运行以下命令。最后一行可追加原项目的绝对路径。

```sh
npm ci
npm run build:mac
node scripts/mac-local.mjs
```

启动器优先检查桌面的 wayline-rc3。随后只在常见项目目录中查找名称匹配 Wayline 的项目。存在多份候选时可手动选择。配置从原项目的 .env 和 .env.local 读取，后者优先。不会从其他项目拼接密钥或将配置写回 Git。

账号与日历默认分别位于 .wayline-private/accounts 和 .wayline-private。每处均需要配套的 calendar.key 和 calendar.enc。启动器会检查文件能否正常解密。找不到完整资料时，可选择取消，或在独立目录中重新登录 Google。后者无法恢复未同步的安排。旧资料解密失败时会停止。正常使用会按原应用逻辑写入本机行程、缓存、授权状态和用量记录。

## 核对连接

1. 选择原来的 Google 账号。点击设置，分别检查 Calendar 和 Gmail。日历需选中要同步的日历。Gmail 只处理支持的铁路、航班和住宿订单，活动邀请以日历为准。
2. 选中有地点的安排。从上一站或当前位置查驾车与公共交通。路线来自高德服务，未确认的地点和冲突不会自动串联。第一次使用定位可能需要允许 Chrome 读取位置。
3. 在「问 Wayline」中发送问题后检查返回。只有配置、原有预算和开关都允许时才会调用 DeepSeek。未配置时不以本地回复代替模型。会发送必要的行程摘要，不附带邮件正文。查询可能消耗原有供应商额度。

浏览器高德 JS Key 用于加载地图。服务端转发受限样式请求，Web 服务密钥、JS 安全码、Google 密钥与模型密钥不会打入客户端。使用自定义日间样式时读取 VITE_AMAP_DAY_STYLE 或 WAYLINE_PUBLIC_BUILD_GEOHUB_DAY_STYLE。未配置时使用高德内置样式。

不要将 .env、.wayline-private、账号备份或个人行程提交到仓库。

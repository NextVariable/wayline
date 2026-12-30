# 2026-12-31 主线合并

| 合并前内容 | 保留分支 |
| --- | --- |
| 主线、V7、产品档案 | archive/pre-unify-75ef4a4b |
| R3 工作台、公开示例及高德修复 | archive/pre-unify-63059c86 |

main 保留两个父提交。原 R3、V6、release/wayline-preview 均在公开分支历史中。V7 监控分支已进入原 main。历史动效与早期实验仅作对照，依赖升级单独评审。原始文件可从快照按路径读取，不重置共享分支。

公开版回滚优先用 wayline-preview 的上一个成功部署，随后在 main 修正源代码并核对 wayline-revision.json。个人站独立回滚，禁止将其构建上传到 Pages。官网只接入合成行程。

## 分支核对记录

以 `715679e` 为基线。开发和发布均从 `main` 开始。下表保留原分支末端，回看旧版时使用固定链接。依赖升级通过单独 PR 验证。

| 历史分支 | 固定提交 | 主线处理 |
| --- | --- | --- |
| `codex/experience-correction` | [897cc0d](https://github.com/NextVariable/wayline/tree/897cc0d85188654add0670f1e357b9719069caf2) | 等效补丁 52ae3b3 |
| `codex/route-time-accuracy` | [292a9d2](https://github.com/NextVariable/wayline/tree/292a9d20e41fade69533643328a9e90e9abf6b27) | 整合进 895d3ca |
| `codex/showcase-motion-r3` | [25a68ed](https://github.com/NextVariable/wayline/tree/25a68ed07b8a1303fcb55a5a9566443a8f6d7d68) | [PR 16](https://github.com/NextVariable/wayline/pull/16) 已合并 |
| `codex/v1.0-rc.v7-mobility` | [8fe9638](https://github.com/NextVariable/wayline/tree/8fe96381cd5d2de720a9f273276312a5ea0793a3) | 已在主线历史中 |
| `codex/v7-personal-watch` | [7e9b45d](https://github.com/NextVariable/wayline/tree/7e9b45dc6356c1014de2f07f6457b1e718802188) | 已在主线历史中 |
| `codex/wayline-geohub-exhibit` | [63059c8](https://github.com/NextVariable/wayline/tree/63059c8693e0a4245df49fe4c09b0c0113925975) | 已在主线历史中 |
| `codex/wayline-r3-live` | [2b3e651](https://github.com/NextVariable/wayline/tree/2b3e6517028be4e5e52822baa706ee25a3e3dffe) | 已在主线历史中 |
| `codex/wayline-v6` | [e8bafd9](https://github.com/NextVariable/wayline/tree/e8bafd9b8c632272601ac3a994881518f94fa19e) | 已在主线历史中 |
| `release/wayline-preview` | [08c7f42](https://github.com/NextVariable/wayline/tree/08c7f42098a69354d28fee7a4176acc92691ff14) | 已在主线历史中 |

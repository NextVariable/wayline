# 2026-12-31 主线合并

| 合并前内容 | 保留分支 |
| --- | --- |
| 主线、V7、产品档案 | archive/pre-unify-75ef4a4b |
| R3 工作台、公开示例及高德修复 | archive/pre-unify-63059c86 |

main 保留两个父提交。原 R3、V6、release/wayline-preview 均在公开分支历史中。V7 监控分支已进入原 main。历史动效与早期实验仅作对照，依赖升级单独评审。原始文件可从快照按路径读取，不重置共享分支。

公开版回滚优先用 wayline-preview 的上一个成功部署，随后在 main 修正源代码并核对 wayline-revision.json。个人站独立回滚，禁止将其构建上传到 Pages。官网只接入合成行程。

# Wayline 历史档案

[仓库首页](../../README.md) · [当前需求](../PRD.md) · [主线与演示](../README.md#版本与分支) · [旧分支对照](#按旧分支名查找) · [历次验收](#历次验收)

[产品演变时间线](../HISTORY.md) · [PRD v0.5](https://github.com/NextVariable/wayline/blob/f33efa4bc3099da21349364b4bb495394c1c2435/docs/PRD.md) · [工作台定位](https://github.com/NextVariable/wayline/blob/f33efa4bc3099da21349364b4bb495394c1c2435/docs/design/positioning.md) · [旧版文档目录](https://github.com/NextVariable/wayline/blob/f33efa4bc3099da21349364b4bb495394c1c2435/docs/README.md)

[v0.6 → v0.7 迭代档案](iteration-v0.7.md) · [v0.6 原文](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/docs/PRD.md) · [重构前的产品历程](https://github.com/NextVariable/wayline/blob/4f7932d1dc846412d4cf0256261d4ea3c290d4a4/docs/HISTORY.md)

## 界面版本

点击提交编号查看当时的完整目录，或下载该版源码。旧版内的运行说明、产品判断和验收结论仅适用于对应时期。

| 版本 | 适合对照的内容 | 固定快照 |
| --- | --- | --- |
| V6 | 转场、地图焦点与日期归组 | [06e62da](https://github.com/NextVariable/wayline/tree/06e62da1a40be32228eadbd235feed8b75341d84) · [下载源码](https://github.com/NextVariable/wayline/archive/06e62da1a40be32228eadbd235feed8b75341d84.zip) |
| V5 | 多日行程与紧凑屏适配 | [3eb732f](https://github.com/NextVariable/wayline/tree/3eb732fed1e9552980971b08e004ac82d1cbf20e) · [下载源码](https://github.com/NextVariable/wayline/archive/3eb732fed1e9552980971b08e004ac82d1cbf20e.zip) |
| V4.3 | V5 前的完整工作台对照 | [dc9e120](https://github.com/NextVariable/wayline/tree/dc9e12086320f6504a308b70e0f0dcd7bd3fc3ad) · [下载源码](https://github.com/NextVariable/wayline/archive/dc9e12086320f6504a308b70e0f0dcd7bd3fc3ad.zip) |
| V4.2 | A+ 全天联动、路线复用 | [b073b80](https://github.com/NextVariable/wayline/tree/b073b8067a35f77a18cd706b28607cb49c06b43d) · [下载源码](https://github.com/NextVariable/wayline/archive/b073b8067a35f77a18cd706b28607cb49c06b43d.zip) |
| V4.1 | A+ 通勤比较和镜头恢复 | [0984a94](https://github.com/NextVariable/wayline/tree/0984a944d95c64b3771a94f6bef9382f062aaf7e) · [下载源码](https://github.com/NextVariable/wayline/archive/0984a944d95c64b3771a94f6bef9382f062aaf7e.zip) |
| V3 | 空间地图、行程回放与通勤交互 | [6a08efa](https://github.com/NextVariable/wayline/tree/6a08efa26eecb00c81035f7f63eddfbd928ea733) · [下载源码](https://github.com/NextVariable/wayline/archive/6a08efa26eecb00c81035f7f63eddfbd928ea733.zip) |
| V2 | 跨城行程与移动端地点标签 | [aba93bc](https://github.com/NextVariable/wayline/tree/aba93bc59d4e7b9ebefba5235c692681679c81de) · [下载源码](https://github.com/NextVariable/wayline/archive/aba93bc59d4e7b9ebefba5235c692681679c81de.zip) |

V6 完整工作台可按[独立目录步骤](../README.md#单独查看-v6)查看。若要复现 A+，在该副本中按快照配置本机 `.env.local`，执行 `npm run candidate`，使用启动时给出的地址并加 `?route=plus`。该路径使用样例地点与行程，详见[当时的助手说明](https://github.com/NextVariable/wayline/blob/06e62da1a40be32228eadbd235feed8b75341d84/docs/ai-capability-roadmap.md)。

## 按旧分支名查找

下表固定在 2026 年 12 月 16 日整理前。每个链接使用完整提交编号，读取快照无需保留同名分支。原来的 [文档目录](https://github.com/NextVariable/wayline/tree/fbd24afadbf3e191ef1a51cd76466f9be5999283/docs) 也可按原路径查看。

| 原分支名 | 用途 | 历史保存在 | 整理前快照 |
| --- | --- | --- | --- |
| `codex/v1.0-rc.2` | RC.2 验收起点 | 主线 | [7aa35b4](https://github.com/NextVariable/wayline/tree/7aa35b433c70a42af590fb95913137b6a2e6176f) |
| `trae/v1.0-rc.4-experience-intelligence` | RC.4 历史草稿 #9 | 主线 | [591724e](https://github.com/NextVariable/wayline/tree/591724e63b55ebcd2d7d0e67ae62e4996c9a2317) |
| `feat/ai-native-mvp` | 早期助手与主线验收 | 主线 | [0a8a8ab](https://github.com/NextVariable/wayline/tree/0a8a8ab4be41c3ab6ea9134782520328109f89ce) |
| `codex/spatial-showcase-handoff` | 工作台整合 #11 | 主线 | [6c05872](https://github.com/NextVariable/wayline/tree/6c05872fe4874db9ec35c77ddebd4545a565d373) |
| `docs/wayline-product` | 产品需求与仓库导览 #14 | 主线 | [8c64739](https://github.com/NextVariable/wayline/tree/8c64739db0234315afa82c70e30af83af881bd16) |
| `codex/ui-ux-v2` | V2 工作台结构 | V6 | [ca8babf](https://github.com/NextVariable/wayline/tree/ca8babfb740f6e3bde9f95995d1baf1a24213089) |
| `codex/today-fluid-workspace` | 手机时间线与地图避让 | V6 | [36da384](https://github.com/NextVariable/wayline/tree/36da38488a9f6d64e5b2fe1a577297a591b2738e) |
| `codex/time-aware-routes` | 路线时间与出发提醒 | V6 | [47d9501](https://github.com/NextVariable/wayline/tree/47d9501504f09a5eb2af737966794eae6368a60e) |
| `feat/uiux-v2` | V2 交互复核 | V6 | [aba93bc](https://github.com/NextVariable/wayline/tree/aba93bc59d4e7b9ebefba5235c692681679c81de) |
| `feat/wayline-v3-frontend` | V3 至 V4.3 | V6 | [dc9e120](https://github.com/NextVariable/wayline/tree/dc9e12086320f6504a308b70e0f0dcd7bd3fc3ad) |
| `codex/wayline-v5` | V5 工作台 | V6 | [3eb732f](https://github.com/NextVariable/wayline/tree/3eb732fed1e9552980971b08e004ac82d1cbf20e) |

[旧草稿 #9](https://github.com/NextVariable/wayline/pull/9) 的提交已随 [#11](https://github.com/NextVariable/wayline/pull/11) 进入主线。文档分支的快照固定在 [#14](https://github.com/NextVariable/wayline/pull/14) 完成时。PRD 版本号只表示需求修订，独立于界面版本号。

### 恢复一个版本

例如在完整克隆中恢复 V5。执行后会多出一个独立目录，当前工作区保持不动。

```bash
git fetch origin main codex/wayline-v6
git worktree add -b review/v5 ../wayline-v5 3eb732fed1e9552980971b08e004ac82d1cbf20e
```

恢复其他版本时，替换末尾的提交编号、目录和新分支名。只需查看时，直接打开上表的快照即可。

## 历次验收

| 主题 | 记录 |
| --- | --- |
| 早期定位与日历 | [2026 年 11 月定位](positioning-2026-11-12.md) · [V0.2](v0.2-review.md) · [V0.3 第一阶段](v0.3-stage1-review.md) · [第二阶段](v0.3-stage2-review.md) |
| 订单与出行 | [RC.1](v1.0-rc.md) · [RC.2](v1.0-rc2.md) · [RC.3](v1.0-rc3.md) · [RC.4](v1.0-rc4.md) |
| 助手与范围 | [M4 助手](M4-AI.md) · [M5 范围与决策](m5-scope-and-decisions.md) · [首次验收](M5-final-acceptance.md) · [RC.5 复核](M5-rc5-closure.md) |
| 验证与交接 | [交通耗时核对](route-timing-verification.md) · [内测准备](rc5-private-beta.md) · [发布条件](release-readiness.md) · [主线整合](product-integration.md) |

## 单独保留的工作

[体验修复](https://github.com/NextVariable/wayline/commit/897cc0d85188654add0670f1e357b9719069caf2) 的补丁在主线已有等价实现。[路线计时修复](https://github.com/NextVariable/wayline/commit/292a9d20e41fade69533643328a9e90e9abf6b27) 与主线仍有差异，见[逐项比对](product-integration.md)。两条旧修复线都保留。依赖更新在[专用列表](https://github.com/NextVariable/wayline/pulls?q=is%3Apr+is%3Aopen+label%3Adependencies)单独评审。

[2026-12-31 主线合并与回滚](unification.md)

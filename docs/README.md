# Gold Of Olympus 试玩工程

独立 Vue 3、TypeScript、Vite、PixiJS 与 Spine 3.8 H5 试玩。当前工程为 `subGame/croco/game-goldOfOlympus-client`，当前分支 `main`。

当前以麻将 2 的 Vue 入口、运行网关和功能目录为结构参考。玩法和演出使用本款已有源码与原包。详见 [框架迁移与复验](mahjong2-framework.md)。

## 启动与构建

Node 要求 `^20.19.0 || >=22.12.0`，使用 `pnpm-lock.yaml`。

```powershell
pnpm install --frozen-lockfile
pnpm dev
pnpm typecheck
pnpm test
pnpm build
pnpm preview
```

开发直达地址：<http://localhost:5186/gold-of-olympus.html>。生产包预览：<http://127.0.0.1:4186/gold-of-olympus.html?lang=zh>。只分发完整 `build/`；使用 HTTP 服务打开，不直接双击 HTML。构建采用相对 base，支持挂载子目录。

## 已实现范围

- 原始启动 Spine、真实资源加载进度、进入按钮、失败重试、原始神殿介绍/云层轮播、返回标题页。
- 原神殿背景与框架、宙斯角色 Spine、6×5 棋盘、符号、旋转停止、中奖 Spine、消除补落、倍率球与闪电。
- 任意位置 8+ 普通符号赔付；Scatter 独立派彩与原中奖动画；免费触发、15 次免费、重触发追加、累计倍率、总赢额收取。
- 三层原始免费介绍 Spine 与骨骼跟随文字、4秒自动继续/放大退出；BIG/SUPER/MEGA/EPIC 四档原动画与原位图滚数、定屏和退出；总赢原前后云层、火炬、光效与原图。
- 倍率球飞向累计栏、累计颜色按10/20/100分级，免费累计50后角色换皮肤；逐列出盘/落入、补落、Scatter期待和购买/主按钮特效。
- 投注档位、购买免费、Bonus Rush 启停及确认取消、自动旋转、累计亏损/单局赢额上限、停止、极速、声音与音乐。
- 四语言、原规则与赔付表、独立历史和回合详情、试玩说明、重置确认。
- 独立试玩余额、结果预生成、扣款与 pending 原子保存、刷新恢复、结算幂等、存储失败时阻止新局。
- 适配桌面、手机竖屏和短屏；弹窗内部滚动，保留操作可达性。

默认 10,000.00 试玩币，基础投注 2.00。所有金额以整数分存储。符号权重与概率是本地演示模型，不声称复制原厂 RNG 或理论 RTP。Scatter 本地生成不超过 6 个，避免对源表未定义的更高数量编造派彩。

## 操作与测试入口

空格开始一局；旋转中的主按钮用于加快当前表现并停止后续自动旋转，不会发起重复下注。弹窗打开时不响应开始新局的快捷键；Escape 关闭可关闭的弹窗。

语言可在菜单设置或调试面板切换，也可用 `?lang=zh|en|id|mm` 指定，支持 `my`/`my-MM`。优先级为有效 lang、兼容参数 language、本游戏偏好、浏览器语言、英语。链接只指定本次启动语言，主动切换会保存偏好并更新链接。

使用 [四语调试及演出面板](http://127.0.0.1:4186/gold-of-olympus.html?debug=1&lang=zh) 走正常入场。未结算局优先恢复。上半部分预览演出不花费试玩币，下半部分选择场景后需要点击旋转才会开启试玩回合。

兼容测试入口 `?test=scenes` 可选择随机、未中奖、中奖、倍率、免费场景；`?test=settings` 打开语言。仅测试入口接受 `speed=1..20` 加速表现，`hold=1` 暂停免费/大奖自动继续，便于刷新检查。普通入口不显示测试工具栏。场景夹具遵守本地合法棋盘与赔付，不冒充服务端响应。

静态演出检查入口 `?test=presentation&scene=intro|free|bigwin|summary&hold=1` 不下注、不写回合；`amount` 以整数分传入，大奖预览固定基础投注1.00。例如 `scene=bigwin&amount=5880` 显示58.80的SUPER WIN。`free=1` 可在免费蓝色场景上检查大奖。该入口只检查视觉，不算业务结算验收。

## 修改位置

| 范围 | 文件 |
| --- | --- |
| 页面、交互与演出 | `src/game/GoldOfOlympus.vue` |
| 玩法、预生成结果 | `src/game/rules.ts` |
| 本地会话、账本与恢复 | `src/game/runtimeGateway.ts`、`localGateway.ts`、`ledger.ts` |
| 未来结果来源扩展 | `src/game/adapter.ts` |
| 自动旋转停止条件 | `src/game/autoplay.ts` |
| 原始 Spine 加载与单场景渲染 | `src/shared/spine.ts` |
| 免费、大奖与总赢演出 | `src/awards/FeatureOverlay.vue`、`src/shared/SpineCanvas.vue` |
| 原位图金额、演出分级 | `src/awards/MoneyArt.vue`、`src/game/presentation.ts` |
| 素材路径 | `src/shared/assets.ts` |
| 音效及音乐 | `src/audio/audio.ts` |
| 四语词条与字体 | `src/locales/messages.json`、`i18n.ts`、`src/app/game.css` |
| 来源与静态资源导入 | `scripts/import-assets.py`、`docs/assets.json` |
| 逻辑回归 | `tests/logic.mjs` |

## 证据与边界

玩法和布局依据见 `source-analysis.md`、`rules-source.json`；版本状态见 `MEMORY.md`。当前启动页修复验收见 `verification-fullscreen-20261027.md`，业务演出验收见 `verification-replica.md`，首次历史记录见 `verification.md`；执行流程见 `workflow.md`。

这是可操作的本地 H5 复刻试玩。免费介绍、四档大奖、总赢等原动画现已接入并做实际浏览器检查；尚不等于逐帧、逐像素完全复刻，金币运动轨迹、细碎按钮态、部分音效时序和翻译仍有差异。原包缺少bonus_enter.mp3与Reduce_freespin.mp3，未冒充补齐。缅甸语与新增翻译尚未经过母语审校。没有真实联机、Android 包或手机性能通过结论。当前验收见 `verification-replica.md`，首版记录保留为历史。


## 2026年10月27日 审计后的优化版

按 `frontend-gap-audit-20261027.json` 的25项核对进行前端优化，逐项结果及剩余精校见 `frontend-optimization-20261027.json`，验收见 `verification-optimization-20261027.md`。自动次数现为10/25/50/75/100/500/1000，默认10；高级条件支持投注倍数和绝对金额（最多两位小数），亏损限额必须大于单次成本。自动免费总赢在尚有次数且未选择免费后停止时8秒收取。

新增原生棋盘符号/倍率球、逐格爆光/浮分、常驻云层/闪电、中央逐颗倍率公式、免费转场与+5演出。购买与菜单改回原版灰色结构，投注支持150ms长按和退出恢复；历史支持每次转动/每次连消回放；规则补齐6章。大奖采用原三套金币发射器参数和8图碎片几何，总赢接入原固定图列表微动。

仅显式测试入口 `?test=scenes&seed=1&speed=1` 接受固定正整数种子；用于可重复的合法回合和视觉回归。普通入口始终由crypto生成种子。`seed=45`的免费夹具在第一轮免费追加5次；固定种子的格子ID可合法跨回合重复，渲染不得假设全局唯一。

原账本及玩法生成代码未改；前端余额通过已播放赢额推导显示，整回合仍只幂等入账一次。原包两音效缺失、手机性能/母语审校/逐帧音画精校和原生横版等边界保持明确。源码与运行文件指纹见 `verification-version.json`。

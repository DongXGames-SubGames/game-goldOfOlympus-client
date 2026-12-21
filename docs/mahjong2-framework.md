# 奥林匹斯之金 · 麻将 2 框架迁移与试玩

2026-12-21 在本仓 `main` 的 `69b8288` 上修改，用 `game-mahjongWays2-client` 的 `52506fb` 只读核对 Vue 主入口、网关分工、回合编排、四语和调试流程。当前只使用本款源码、原包和本地试玩币。线上游戏中心对应 20111 / croco_1001。本次无在线交易、提交、推送或部署。

- [正常入口](http://127.0.0.1:4186/gold-of-olympus.html?lang=zh)
- [演出预览与四语切换](http://127.0.0.1:4186/gold-of-olympus.html?debug=1&lang=zh)

## 结构与行为

| 位置 | 作用 |
| --- | --- |
| `src/main.ts`、`src/game/GoldOfOlympus.vue` | 替换原 Game.vue 入口。负责入场、自动、回合演出和结算次序。 |
| `game/runtimeGateway.ts`、`game/localGateway.ts` | 解析启动参数，隔离本地结果适配器和试玩账本。网关提供初始化、快照、恢复、生成、配置、结算与重置。 |
| `game/adapter.ts`、`game/ledger.ts` | 保留本款预生成模型、整数分和旧存档键。仅在写盘成功后更新快照。发生存储冲突先重读并阻止旧操作，损坏存档只能经确认重置覆盖。 |
| `opening`、`reels`、`symbols`、`free-games`、`awards` | 介绍页归入启动，倍率数字归入符号，免费追加独立，大奖承载层和金额字图归入演出目录。 |
| `panels/bet`、`panels/history`、`panels/rules` | 投注草稿接受点选、滚轮、垂直拖动和键盘，确认后生效。历史按回合和消除步回看。时间跟随语言。 |
| `locales/messages.json`、`fixtures` | 四个命名字段接入统一取词。正常入场优先处理待恢复回合。演出样本走只读展示，调试面板选择的下一局在成功生成后恢复随机。兼容旧测试参数。 |

支持 Web Locks 的浏览器在演出和结算期间持有本款锁。其他环境仍核对存储内容，未验证不支持 Web Locks 的多窗口并发。刷新会从已保存的完整回合重新演出，保留同一局号与扣款，未保存逐帧进度。

## 画面对照

参考为用户提供的《全视频》游戏区域 1920 × 930。原片为越南语，试玩截图为简中，投注值与货币不同。对比页在本机 `.cache/responsive-qa/final/compare.html`。

| 原片与素材依据 | 实测 |
| --- | --- |
| 00:10 入场、`change_icon0.png` | 介绍页圆形头像没有 SCATTER 残字。两图的轮播页和火焰时刻不同。 |
| 00:30 首盘、GoldOfOlympusView 下的 Trans/Left、Right | 角色右手和脚离开盘面与底栏。获奖框和箭头使用原图。宽屏左右渐暗使用本款共用图，宽 219、中心偏移 ±1109.5，窄屏由舞台自然裁掉。 |
| 00:38 购买 | 宽屏两卡并排并隐藏主旋转钮，401 × 685 上下排列。长按购买加注后移出松手停止，关闭保留入场投注。 |
| 本地 320 × 568 四语 | 30 格和主操作位置保持稳定，菜单设置与下注金额分离。简中、英语、印尼语和缅甸语在宽窄调试面板切换、关闭和重开。 |

## 本机复测

从项目根目录按顺序执行，生产预览在独立终端保留。截图与指纹文件留在缓存目录。

```powershell
npm run typecheck
npm test
node scripts/build-fingerprint.mjs before
npm run build
node scripts/build-fingerprint.mjs after
npm run preview -- --host 127.0.0.1 --port 4186 --strictPort
```

| 条目 | 结果及证据 |
| --- | --- |
| 实载版本 | `main-CBSjxc0j.js`，`main-BiHUfxDo.css`。输出文件清单 SHA-256 为 `f3b34c11a4145d4d681e2e6714daba37846d3dd02134bf2457cd0f93e5a17bec`。浏览器核对 182 个完整响应与本地构建一致，见 `.cache/olympus-build.json` 和 `.cache/framework-qa/1797820081710/report.json`。 |
| 资源、业务 | `python scripts/verify-assets.py --archive <用户原包>` 核验 283 项，其中 172 张 PNG、27 套 Spine。逻辑 23 项通过，覆盖 1000 个种子、存储失败、幂等、旧页面冲突和异常存档。 |
| `node tests/responsive-browser.mjs all final` | 36 张截图，见 `.cache/responsive-qa/final/results.json`。冷、暖进度均约 2.05 秒，角色创建前无白遮罩。模拟 503 后可重试。普通赢额 1.40，免费回合 23.80，切屏后余额 10021.20。 |
| `node tests/framework-browser.mjs` | 检查默认隐藏、debug=0 与 debug=1、语言偏好、投注取消/确认、只读 SUPER WIN 和免费入场、刷新后先恢复再打开面板、下一局样本消耗及历史回看。恢复样本最终余额 9999.40，仅有一条历史。 |
| `node tests/session-browser.mjs` | 同一隔离上下文真实打开两个页面。加速模式自动旋转手动停止后只扣 2.40，购买扣 200.00，第二页无法接管在播回合。关闭原页后同一局号恢复，余额未二次扣减。见 `.cache/session-qa/results.json`。 |
| 既有专项 | `button-images-browser`、`header-icons-browser`、`win-caption-browser`、`free-multiplier-browser` 均通过。离线停止和倍率图可见，1.40 的赢额保留到下局结果，免费倍率先累计到 ×24 再应用，0.80 变为 19.20。日志在 `.cache/responsive-qa/final/`。 |

覆盖 Windows 桌面 Chrome 及手机视口模拟。未做手机真机、整套帧率和长时间压力验收、全部语种逐项母语审校或逐帧音画一致性验收。原包缺失的两段音效沿用既有记录。真实钱包、在线结果和服务器概率不在本地试玩范围内。

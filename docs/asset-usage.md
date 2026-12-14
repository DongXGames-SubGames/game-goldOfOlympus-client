# Gold Of Olympus 当前素材使用情况

2026年10月26日更新。运行包选取187个原包文件，合计23,828,848字节，包含20组Spine，另含缅甸语字体和许可证。原ZIP保持不动；每个来源和运行文件的SHA256记录于assets.json。原始动画数据未改，导入时仅移除作者工具路径元数据并压缩JSON。

| 分类 | 当前接入 |
| --- | --- |
| 场景与图片 | 普通/免费背景、神殿框架、总赢前后景、Logo、符号、倍率球、按钮与中奖边框 |
| 启动 | zs_loading；jieshao_b神殿入场、云层及挂点跟随的Logo和火炬；两页玩法说明 |
| 角色与倍率HUD | zs_zhousi金/青皮肤、show1–4；zs_eff_duobei循环及换色 |
| 符号与消除 | high1–4/low中奖、Scatter中奖、zs_xiaochu消除、zs_shandian闪电；静态图回退 |
| 免费介绍 | zs_game1_jieshao三个独立实例：板面、边框、闪电；文字跟随zi_guadian骨骼 |
| 四档大奖 | zs_win的in1–4/loop1–4/dingping1–4/out1–4；numWin.fnt/PNG对应位图金额 |
| 总赢 | zs_total前后云层、四个hw_totalwin火炬、zs_eff_totalbj光效、totalwin原图及金币碎片 |
| 控件 | zs_eff_buy购买循环、hw_eff_anniu主按钮；zs_anniu原文件已保留，未作为另一个叠加层强行播放 |
| 声音 | 普通/免费背景音乐，入场、点击、落停、中奖、消除、倍率、Scatter、免费介绍环境声，大奖音乐/结束、总赢环境/滚数/结束 |
| 字体 | 原Rubik/Vestovia与numWin位图；Noto Sans Myanmar及许可证 |

## 来源与验证边界

- main/sounds里的music_bigwin.mp3、music_bigwin2.mp3、bigwin_end.mp3已加入，原先仅筛选sounds根目录会遗漏这些文件。
- 免费介绍环境声严格使用原配置introduction_environment.mp3；缺失的bonus_enter.mp3与Reduce_freespin.mp3没有被其他声音冒充替换。
- 不宣称187个文件都在同一场景播放，亦不宣称全部原包素材已使用。部分音效、图片、zs_anniu仍是保留资源。
- 金币/宝石使用原PNG并采用本地CSS运动；球飞行、逐列落入和文字排版为Vue表现，轨迹与每帧速度尚未证明完全一致。
- pc资源、完整发布站脚本和研究视频不进入运行包。源码来自用户提供的发布版资料；没有原厂服务器概率/算法。
- 187个来源/运行哈希、PNG解码和20组Spine图集页链接均通过检查；实际浏览器接入范围见verification-replica.md。未把文件可解码当成所有动画已逐帧验证。

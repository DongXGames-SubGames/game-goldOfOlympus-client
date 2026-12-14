"""Local, seekable function index for the second user recording; source is read only."""
from pathlib import Path
import json, hashlib, html

root=Path(__file__).resolve().parents[1]
source=Path(r'C:\Users\fdsgh\Desktop\游戏产考2.mp4')
out=root/'work/review-20261029/reference'
out.mkdir(parents=True,exist_ok=True)
segments=[
 (0,6,'介绍页退出、普通盘面建立','jieshao_b / zs_zhousi / bg_base / frame0','startpage_enter / Maintheme'),
 (6,18,'手动转动、连续中奖与补落','high1–4 / low / zs_xiaochu','reel_fall_single / symbols_win / symbol_eliminate'),
 (18,24,'购买面板打开与关闭','BuyBonusView / icon_scatter / 灰色卡片','General button click'),
 (24,36,'普通待机、顶部提示','logo / panel_frame0','Maintheme'),
 (36,44,'自动旋转设置、极速切换','NewControllerView / spin_base','Turbo on button'),
 (44,63,'极速普通转动、消除与落入','low / high / zs_xiaochu','reel_fall_all / symbol_eliminate'),
 (63,70,'菜单与500次自动设置','new_ic_list / new_ic_sound / new_ic_music','General button click'),
 (70,166,'自动旋转、次数递减、多段连消','spin_auto / zs_xiaochu / numWin','symbols_win / number_scroll'),
 (166,180,'普通倍率球与最终乘算','smallbaoshi / zs_zhousi / numBet','multiple_fly / multiple_change / multiple_win'),
 (180,191,'Scatter触发、15次免费介绍与转场','scatter / zs_game1_jieshao','symbol_winning_scatter_base / introduction_environment'),
 (191,233,'第一轮免费、倍率累计与余次归零','bg_game1 / frame1 / zs_eff_duobei','music_bonus / multiple_change'),
 (233,240,'总赢11.90与返回普通场景','zs_total / hw_totalwin / bg_totalwin / numWin','totalwin_enter / totalwin_counter_end'),
 (240,254,'自动恢复、再触发免费','scatter / spin_auto','reel_fall_all / symbol_winning_scatter_base'),
 (254,261,'第二次免费介绍与蓝色场景进入','zs_game1_jieshao / bg_game1','introduction_environment / music_bonus'),
 (261,320,'第二轮免费、多次连消、累计倍率','smallbaoshi / zs_eff_duobei / low','multiple_fly / symbols_win'),
 (320,326,'总赢19.30及返回普通','zs_total / numWin','totalwin_enter / totalwin_counter_end'),
 (326,366.43,'恢复自动、普通连续转动至录屏结束','spin_auto / low / high','Maintheme / reel_fall_all'),
]
data={'source':str(source),'sha256':hashlib.file_digest(source.open('rb'),'sha256').hexdigest(),'duration':366.43,'width':466,'height':806,'note':'时间为功能观察窗口，非每一动作的精确帧边界；音效是原源码事件映射，不表示已逐声源听辨。','segments':[dict(start=a,end=b,title=c,images=d,sounds=e) for a,b,c,d,e in segments]}
(root/'docs/second-video-index-20261029.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
cards=''.join(f'<button onclick="seek({a},{b})"><b>{a:06.2f}–{b:06.2f}s {html.escape(c)}</b><small>图像 / 动画：{html.escape(d)}<br>源码音效事件：{html.escape(e)}</small></button>' for a,b,c,d,e in segments)
page='''<!doctype html><meta charset="utf-8"><title>Gold Of Olympus 第二视频功能拆解</title><style>body{margin:0;background:#16131d;color:#f3e9d5;font:16px system-ui}main{display:grid;grid-template-columns:minmax(300px,466px) 1fr;gap:24px;padding:24px;max-width:1300px;margin:auto}video{width:100%;max-height:90vh;position:sticky;top:20px}button{display:block;text-align:left;width:100%;padding:18px;margin:10px 0;color:inherit;background:#292432;border:1px solid #685036;border-radius:9px;cursor:pointer}small{display:block;color:#c5bbc9;line-height:1.6;margin-top:8px}p{line-height:1.6}a{color:#efc375}@media(max-width:760px){main{display:block}video{position:static;height:65vh}}</style><main><video id="video" controls src="SOURCE"></video><section><h1>第二视频 · 功能拆解</h1><p>源片 6:06.43，466×806。点击条目跳转并播放该功能窗口，窗口结束自动暂停。源视频保持不动。图像和音效名称来自原资源与代码；声音尚未逐声源精校。</p><p>本片未包含完整启动加载、大奖四档、免费追加、购买确认及高级自动条件；不能由此证明这些分支已还原。越南语、赛事横幅与平台入口不属于当前四语独立试玩范围。</p>CARDS</section></main><script>let end=Infinity;const v=document.querySelector('video');function seek(a,b){end=b;v.currentTime=a;v.play()}v.addEventListener('timeupdate',()=>{if(v.currentTime>=end){v.pause();end=Infinity}})</script>'''.replace('SOURCE',source.as_uri()).replace('CARDS',cards)
(out/'index.html').write_text(page,encoding='utf-8')
print(out/'index.html')

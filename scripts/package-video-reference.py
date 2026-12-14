"""Build the reviewed video/asset reference package, leaving game code alone."""
from __future__ import annotations
import concurrent.futures, csv, hashlib, html, json, re, shutil, struct, subprocess, sys, time, zipfile
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'work/python-deps'))
import imageio_ffmpeg
FF=imageio_ffmpeg.get_ffmpeg_exe()
VIDEO=Path(r'D:\Game\Gold Of Olympus.mp4')
ZIP=Path(r'D:\Game\136_Gold_Of_Olympus_资源包.zip')
OUT=ROOT/'work/full-video-review/package'
END=1212.07896
CROP=[602,66,450,988]
CATEGORIES={'startup':'01_启动与进入','spin':'02_普通转动','win':'03_中奖与倍率','free':'04_免费游戏','controls':'05_按钮与菜单'}

def digest(path):
    h=hashlib.sha256()
    with Path(path).open('rb') as f:
        for block in iter(lambda:f.read(1024*1024),b''):h.update(block)
    return h.hexdigest()

def tc(value):
    value=int(value)
    return f'{value//3600:02d}:{value//60%60:02d}:{value%60:02d}'

clips=[]
def add(start,end,category,title,groups,role='timeline',note=''):
    prefix='T' if role=='timeline' else 'F'
    number=sum(c['role']==role for c in clips)+1
    identity=f'{prefix}{number:03d}'
    filename=f'{identity}_{int(start):04d}-{int(end):04d}_{title}.mp4'
    clips.append({'id':identity,'start':start,'end':end,'category':category,'title':title,'groups':groups,'role':role,'note':note,'file':f'视频/{CATEGORIES[category]}/{filename}'})

def normal_chunks(start,end,series):
    number=0
    while start<end:
        number+=1;stop=min(end,start+60)
        add(start,stop,'spin',f'普通自动循环_{series}_{number:02d}',['base','spin','ordinary_win','multipliers'],note='含重复转动、落停和局部中奖；精选区另有短功能片段。')
        start=stop

# A contiguous partition of the full recording; transitions have one-second
# review granularity and keep context, rather than claiming frame-exact edits.
add(0,8,'startup','启动Logo与开始按钮',['launch'])
add(8,15,'startup','神殿入场与介绍轮播',['launch','intro'])
add(15,20,'controls','普通主界面待机',['base','controls'])
add(20,25,'controls','BonusRush购买页与激活确认',['buy','controls'])
add(25,29,'controls','BonusRush激活后的待机',['base','buy','controls'])
add(29,32,'controls','购买免费游戏的价格与确认',['buy','controls'])
add(32,35,'free','购买触发盘面与Scatter派彩',['base','spin','free_intro'])
add(35,43,'free','第1轮免费介绍与场景切换',['free_intro'])
add(43,74,'free','第1轮免费中奖补落与倍率收集',['free_loop','ordinary_win','multipliers'])
add(74,80,'win','SUPER_WIN滚数与金币',['bigwin'])
add(80,98,'free','第1轮免费后续旋转与连消',['free_loop','ordinary_win','multipliers'])
add(98,103,'win','BIG_WIN展示与回到免费',['bigwin'])
add(103,115,'free','第1轮免费末轮与零次显示',['free_loop','ordinary_win'])
add(115,121,'free','总赢105点50与收取',['total'])
add(121,129,'controls','平台侧栏展开与收起',['base','controls'],note='属于原录屏平台壳，不等同于子游戏必须实现的功能。')
add(129,134,'controls','菜单与声音音乐开关入口',['menu','controls'])
add(134,149,'controls','赔付表与规则滚动',['rules'])
add(149,159,'controls','历史记录列表与滚动',['history'])
add(159,164,'controls','菜单与历史再次打开',['menu','history','controls'])
add(164,168,'controls','规则再次进入与关闭',['rules','controls'])
add(168,173,'controls','自动旋转设置初次打开',['controls','auto'])
add(173,178,'controls','投注增减与极速开关',['controls','bet'])
add(178,182,'controls','自动次数选择与启动',['auto','controls'],note='183秒画面已显示499，说明本次启动为500次自动；面板有中间选择过程。')
normal_chunks(182,272,'第一组')
add(272,274,'free','自然触发免费_第2轮',['free_intro','spin'])
add(274,283,'free','第2轮免费介绍与展开',['free_intro'])
add(283,333,'free','第2轮免费倍率累积',['free_loop','ordinary_win','multipliers'])
add(333,339,'win','第2轮SUPER_WIN滚数',['bigwin'])
add(339,376,'free','第2轮免费后段与末轮',['free_loop','ordinary_win','multipliers'])
add(376,384,'free','总赢456点05与自动续转',['total','auto'])
normal_chunks(384,716,'第二组')
add(716,720,'free','连消后自然触发免费_第3轮',['ordinary_win','free_intro'])
add(720,729,'free','第3轮免费介绍与切换',['free_intro'])
add(729,806,'free','第3轮完整免费旋转过程',['free_loop','ordinary_win','multipliers'])
add(806,814,'free','总赢237点65与收取',['total'])
add(814,823,'spin','免费结束后的普通自动循环',['base','spin','ordinary_win'])
add(823,825,'free','第4轮免费触发派奖',['free_intro','ordinary_win'])
add(825,834,'free','第4轮免费介绍',['free_intro'])
add(834,863,'free','第4轮免费连消和多倍率球',['free_loop','ordinary_win','multipliers'])
add(863,869,'win','第4轮SUPER_WIN展示',['bigwin'])
add(869,900,'free','第4轮免费后段与末轮',['free_loop','ordinary_win','multipliers'])
add(900,908,'free','总赢246点05与退出',['total'])
normal_chunks(908,1069,'第三组')
add(1069,1071,'free','第5轮多Scatter触发',['free_intro','ordinary_win'])
add(1071,1080,'free','第5轮免费介绍与场景展开',['free_intro'])
add(1080,1114,'free','第5轮免费前段与倍率',['free_loop','ordinary_win','multipliers'])
add(1114,1154,'free','第5轮免费后段与末轮',['free_loop','ordinary_win','multipliers'])
add(1154,1162,'free','总赢209点30与收取',['total'])
add(1162,1167,'free','普通续转并再次触发_第6轮',['base','spin','free_intro'])
add(1167,1176,'free','第6轮免费介绍与转场',['free_intro'])
add(1176,1187,'free','第6轮免费前段',['free_loop','ordinary_win','multipliers'])
add(1187,1195,'win','第6轮BIG_WIN展示',['bigwin'])
add(1195,END,'free','第6轮免费继续_录屏中断',['free_loop','ordinary_win','multipliers'],note='源录屏结束时仍余10次免费；此片段没有免费退出或最终结算。')

for start,end,cat,title,groups,note in [
 (182,192,'spin','普通起转_空盘_逐列落停',['base','spin'],'来自普通自动循环，包含多次起停，不声称只有一局。'),
 (193,201,'win','普通符号中奖_消除_补落',['ordinary_win'],'高亮、原地派彩、消除与新符号补充。'),
 (238,252,'win','普通倍率球与连消样本',['ordinary_win','multipliers'],'需按原声与逐帧复核各节点，未替原厂计算作结论。'),
 (428,436,'spin','普通模式角色闪电与落停',['spin','multipliers'],'角色动作和蓝色落停光效。'),
 (642,652,'win','普通多组中奖与派彩累加',['ordinary_win'],'同时或连续多组符号获奖。'),
 (1042,1054,'win','普通紫色倍率球与收集',['multipliers','ordinary_win'],'可见紫色×25球，保留前后局供对照。'),
 (43,57,'win','免费首颗绿球_累计从零到5',['free_loop','ordinary_win','multipliers'],'首颗×5收集。'),
 (58,66,'win','免费已有倍率但无新球',['free_loop','ordinary_win','multipliers'],'已有×5，1.60只入账1.60。'),
 (65,81,'win','新球叠加旧倍率并进入SUPER_WIN',['free_loop','ordinary_win','multipliers','bigwin'],'8.40×(5+2)=58.80。'),
 (94,105,'win','BIG_WIN入场滚数退出',['bigwin','free_loop'],'保留大奖前后的免费状态。'),
 (268,284,'free','自然触发免费完整链路',['base','spin','free_intro'],'普通落停、Scatter派奖、15次介绍、免费开始。'),
 (299,317,'win','免费倍率从4到9再到11',['free_loop','ordinary_win','multipliers'],'展示多个倍率阶段与连续赢额变化。'),
 (340,353,'win','免费已有倍率叠加新球',['free_loop','multipliers'],'已有累计、新球与本局倍乘。'),
 (845,852,'win','免费绿球出现与角色动作',['free_loop','multipliers'],'绿色×2与角色闪电。'),
 (853,870,'win','多颗绿球收集和SUPER_WIN',['free_loop','ordinary_win','multipliers','bigwin'],'同局多个球与累计变化。'),
 (104,123,'free','免费最后一局_总赢滚数_返回',['free_loop','total'],'最后次数0不等于已停止结算。'),
 (20,28,'controls','BonusRush激活操作',['buy','controls'],'价格和确认、取消入口及激活后的投注变化。'),
 (29,36,'controls','100倍购买免费操作',['buy','controls','free_intro'],'购买确认到触发与转场开始。'),
 (129,134,'controls','菜单_音效_音乐入口',['menu','controls'],'可以查看控件状态；不能仅据图标色彩断言所有声音已开或关。'),
 (134,150,'controls','规则和赔付表浏览',['rules'],'原视频为越南语。'),
 (148,160,'controls','历史列表浏览与关闭',['history','controls'],'历史列表，不冒充已打开每笔回放详情。'),
 (168,174,'controls','自动旋转设置打开关闭',['auto','controls'],'高级按钮可见，不声称高级面板已展开。'),
 (172,179,'controls','投注增减与极速切换',['bet','controls'],'底部投注从1变为3.5、极速按钮状态变化。'),
 (178,188,'controls','500次自动启动与首轮',['auto','spin','controls'],'183秒计数499。'),
 (376,388,'controls','免费收取后自动继续',['total','auto','spin'],'总赢456.05返回普通后，计数460继续。'),
 (1162,1182,'free','结束上一轮后再次触发免费',['total','spin','free_intro'],'上一轮退出、普通一局与下一轮免费。'),
 (1184,1198,'win','末段BIG_WIN完整展示',['bigwin','free_loop'],'大奖前后片段；后续整轮免费在录屏结束前未完成。'),
]:add(start,end,cat,title,groups,'focus',note)

timeline=[c for c in clips if c['role']=='timeline']
assert timeline[0]['start']==0 and abs(timeline[-1]['end']-END)<0.0001
assert all(a['end']==b['start'] for a,b in zip(timeline,timeline[1:]))

GROUPS={
 'launch':{'label':'启动Logo和开始页','images':['logo.png','loading_start.png','loading.png','loadingBg.png','loadingFrame.png'],'spines':['zs_loading'],'audio':['loadingPage_trans','startPage_enter','startPage_loop','startPage_trans']},
 'intro':{'label':'启动介绍和云层','images':['logo.png','new_next_arrow.png','new_next.png'],'spines':['jieshao','jieshao_b'],'audio':['startPage_arrow','startPage_trans']},
 'base':{'label':'普通场景和符号','images':['bg_base.png','frame0.png','logo.png','logo_game.png','icon_high1.png','icon_high2.png','icon_high3.png','icon_high4.png','icon_a.png','icon_k.png','icon_q.png','icon_j.png','icon_10.png','icon_scatter.png'],'spines':['zs_zhousi'],'audio':['bgmList']},
 'spin':{'label':'转动和落停','images':['spin_base.png','spin_icon.png','spin_stop.png','spin_auto.png'],'spines':['hw_eff_anniu','zs_anniu'],'audio':['reel_fall','reel_fall_all'],'extra_audio':['click_spin.mp3']},
 'ordinary_win':{'label':'符号中奖和消除','images':['panel_bg0.png','panel_frame0.png','num_bg.png','numWin.png'],'spines':['high1_beizi','high2_jiezhi','high3_shalou','high4_huangguan','low','zs_xiaochu','zs_baoguang'],'audio':['symbol_win','symbol_disappear','win_small','win_middle','win_big','winNumber_scroll']},
 'multipliers':{'label':'倍率球和宙斯动作','images':['bet_bg_1.png','bet_bg_2.png','bet_bg_3.png','bet_bg_4.png','icon_multiple.png','change_icon0.png'],'spines':['smallbaoshi','redbaoshi','zs_shandian','zs_eff_duobei','zs_zhousi'],'audio':['multiple_appear','multiple_fly','multiple_change','multiple_win','god_1','god_2','role_laugh','role_weapon']},
 'free_intro':{'label':'Scatter触发和免费介绍','images':['icon_scatter.png','bg_game1.png','frame1.png','spin_free.png'],'spines':['scatter','zs_freespine','zs_game1_jieshao','zs_eff_sandianzhuanchang'],'audio':['symbol_scatter_appear','symbol_scatter_trigger','symbol_scatter_addTimes','bonusGame_intro_enter','bonusGame_intro_loop','bonusGame_intro_trans']},
 'free_loop':{'label':'免费背景和计数','images':['bg_game1.png','frame1.png','panel_bg1.png','panel_frame1.png','spin_free.png'],'spines':['zs_zhousi','zs_effect_saoguang'],'audio':['bgmList','free_spins_left']},
 'bigwin':{'label':'大奖和金币','images':['big0.png','big1.png','big2.png','mega0.png','mega1.png','mega2.png','super0.png','super1.png','super2.png','epic0.png','epic1.png','epic2.png','bigwin_gold0.png','bigwin_gold1.png','bigwin_gold2.png','bigwin_gold3.png','bigwin_gold4.png'],'spines':['zs_win','zs_eff_totalbj','hw_totalwin'],'audio':['bigWin_loop','bigWin_loop2','bigWin_end','winNumber_scroll']},
 'total':{'label':'免费总赢和收取','images':['bg_totalwin.png','fg_totalwin.png','totalwin.png','numWin.png'],'spines':['zs_total','zs_freespine','hw_totalwin'],'audio':['totalWin_enter','totalWin_loop','totalWin_counter','totalWin_counter_end']},
 'controls':{'label':'公共按钮和底栏','images':['spin_base.png','spin_icon.png','spin_stop.png','new_bottom.png','new_home_bg.png','new_home_bg_top.png','new_ic_list_normal.png','new_ic_list_hover.png','new_ic_list_pre.png','new_ic_sound.png','new_ic_on.png','new_ic_off.png','new_ic_music.png'],'spines':[],'audio':[],'extra_audio':['General button click.mp3','click_arrow.mp3','Turbo on button.mp3','Turbo off button.mp3']},
 'buy':{'label':'购买与激活','images':['icon_scatter.png','new_btn_buybonus.png','new_btn_buybonus_high.png'],'spines':['zs_eff_buy'],'audio':[],'extra_audio':['Select bonus to buy.mp3'],'layouts':['BuyBonusView.json']},
 'menu':{'label':'音效音乐与菜单','images':['new_ic_list_normal.png','new_ic_sound.png','new_ic_music.png','new_ic_on.png','new_ic_off.png'],'spines':[],'audio':[],'extra_audio':['General button click.mp3'],'layouts':['NewControllerView.json']},
 'history':{'label':'历史记录','images':['new_ic_history.png','new_ic_replay_normal.png','new_ic_replay_pre.png','new_ic_goback.png'],'spines':[],'audio':[],'extra_audio':['General button click.mp3'],'layouts':['HistoryView.json']},
 'rules':{'label':'赔付表与规则','images':['icon_high1.png','icon_high2.png','icon_high3.png','icon_high4.png','icon_a.png','icon_k.png','icon_q.png','icon_j.png','icon_10.png','icon_scatter.png','icon_multiple.png','icon_wrong.png','new_ic_paytable.png'],'spines':[],'audio':[],'extra_audio':['General button click.mp3'],'layouts':['PayTableView.json']},
 'auto':{'label':'自动次数与启动','images':['spin_auto.png','spin_base.png','new_auto_mobile.png','new_ic_AUTO_normal.png','new_ic_AUTO_hover.png','new_ic_AUTO_pre.png'],'spines':['hw_eff_anniu'],'audio':[],'extra_audio':['General button click.mp3','click_spin.mp3'],'layouts':['NewControllerView.json']},
 'bet':{'label':'投注和极速','images':['new_ic_add_normal.png','new_ic_add_hover.png','new_ic_add_pre.png','new_ic_subtract_normal.png','new_ic_subtract_hover.png','new_ic_subtract_pre.png','new_ic_speed on_normal.png','new_ic_speed off_normal.png','superturbo_turbo_on.png','superturbo_super_on.png'],'spines':[],'audio':[],'extra_audio':['Bet Buttons.mp3','Turbo on button.mp3','Turbo off button.mp3'],'layouts':['NewControllerView.json']},
}

def run(command):
    result=subprocess.run(command,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
    if result.returncode:raise RuntimeError(result.stderr.decode('utf-8',errors='replace')[-2500:])
    return result

def mp4_info(path):
    result={'tracks':[]}
    with Path(path).open('rb') as f:
        def boxes(start,end):
            pos=start
            while pos+8<=end:
                f.seek(pos);size,kind=struct.unpack('>I4s',f.read(8));head=8
                if size==1:size=struct.unpack('>Q',f.read(8))[0];head=16
                if size==0:size=end-pos
                if size<head or pos+size>end:break
                yield kind.decode('latin1'),pos+head,pos+size
                pos+=size
        def walk(start,end,track=None):
            for kind,s,e in boxes(start,end):
                if kind=='trak':child={};result['tracks'].append(child);walk(s,e,child)
                elif kind in ('moov','mdia','minf','stbl'):walk(s,e,track)
                elif kind in ('mvhd','mdhd'):
                    f.seek(s);d=f.read(min(e-s,40));v=d[0];offset=20 if v==1 else 12
                    ts=struct.unpack('>I',d[offset:offset+4])[0];duration=struct.unpack('>Q' if v==1 else '>I',d[offset+4:offset+(12 if v==1 else 8)])[0]
                    (result if kind=='mvhd' else track)['duration']=duration/ts
                elif kind=='tkhd' and track is not None:
                    f.seek(e-8);w,h=struct.unpack('>II',f.read(8));track.update(width=w/65536,height=h/65536)
                elif kind=='stsd' and track is not None:
                    f.seek(s);track['codec']=f.read(min(e-s,100))[12:16].decode('latin1')
        walk(0,Path(path).stat().st_size)
    return result

def prepare_assets():
    library=OUT/'资源';library.mkdir(parents=True,exist_ok=True)
    with zipfile.ZipFile(ZIP) as source_zip:
        code=source_zip.read('code/modules/44125_ChessValue_changeViewFirstClose.js').decode('utf-8-sig')
    section=code.split('this.gameSoundsConfig = {',1)[1].split('}, this.gmChess',1)[0]
    matches=list(re.finditer(r'^        (\w+):',section,re.M));events={}
    for i,m in enumerate(matches):
        text=section[m.end():matches[i+1].start() if i+1<len(matches) else len(section)]
        events[m[1]]={'paths':re.findall(r'src:\s*"([^"]+)"',text),'loop_declared':bool(re.search(r'loop:\s*!0',text)),'evidence':'code/modules/44125_ChessValue_changeViewFirstClose.js / gameSoundsConfig.'+m[1]}
    assets=[];missing=[]
    with zipfile.ZipFile(ZIP) as z:
        names=set(z.namelist())
        source_names=[n for n in names if not n.endswith('/') and (
            n.startswith('sprites/') and n.endswith('.png') or
            n.startswith('resources/goldOfOlympus/') and ('/mobile/' in n or n.endswith(('.mp3','.fnt')) or '/particles/' in n or n.endswith(('numBet.png','numWin.png'))) or
            n.startswith('spine/goldOfOlympus/game/mobile/') and n.endswith(('.json','.atlas','.png')) and not n.endswith('.original.atlas') or
            n.startswith('animation-data/common/game/views/') and n.endswith('.json') or
            n.startswith('animation-data/goldOfOlympus/') and n.endswith('.json') and '/langs/' not in n)]
        for name in sorted(source_names):
            data=z.read(name);p=library/name;p.parent.mkdir(parents=True,exist_ok=True);p.write_bytes(data)
            kind='audio' if name.endswith('.mp3') else 'image' if name.endswith('.png') else 'spine' if name.startswith('spine/') else 'layout' if '/views/' in name else 'data'
            row={'id':name,'file':'资源/'+name,'kind':kind,'name':Path(name).name,'sha256':hashlib.sha256(data).hexdigest(),'groups':[],'events':[],'evidence':'资源包原文件，未改写内容'}
            if kind=='image':
                im=Image.open(p);row['size']=list(im.size)
                if name.startswith('spine/'):row['subkind']='spine-atlas-page'
            if kind=='spine' and name.endswith('.json'):
                parsed=json.loads(data);row['animations']=list(parsed.get('animations',{}));row['spine_version']=parsed.get('skeleton',{}).get('spine');row['preview']='资源/'+str(Path(name).with_suffix('.png')).replace('\\','/')
            for group,definition in GROUPS.items():
                match=kind=='image' and row['name'] in definition.get('images',[])
                match=match or name.startswith('spine/') and Path(name).parent.name in definition.get('spines',[])
                match=match or kind=='layout' and row['name'] in definition.get('layouts',[])
                if kind=='audio':
                    match=row['name'] in definition.get('extra_audio',[])
                    for event in definition.get('audio',[]):
                        for wire in events.get(event,{}).get('paths',[]):
                            if event=='bgmList':
                                expected=events[event]['paths'][1 if group=='free_loop' else 0]
                                if wire!=expected:continue
                            if 'resources/'+wire.removeprefix('assets/')==name:
                                match=True;row['events'].append(f'{event}[{1 if group=="free_loop" else 0}]' if event=='bgmList' else event)
                if match:row['groups'].append(group)
            if not row['groups'] and name.startswith('sprites/common/'):
                row['groups']=['controls'];row['evidence']='公共UI素材，依据原包路径/名称归类；未逐状态确认视频中的使用'
                if 'pc' in row['name'].lower():row['evidence']='公共控件桌面变体；当前竖版录屏未确认使用'
            if name.endswith(('mask.png','trans_.png')) and not row['groups']:
                row['groups']=['spin'];row['evidence']='遮罩/过渡辅助图，布局或文件名线索，不等同于可见画面'
            if '/particles/money/' in name:
                row['groups']=['bigwin','total'];row['evidence']='money粒子目录中的金币贴图/粒子定义；具体哪层出现在片段中需逐帧确认'
            if row['name'] in ('numBet.png','numBet.fnt'):row['groups']=['bet']
            if row['name']=='numWin.fnt':row['groups']=['ordinary_win','bigwin','total']
            layout_groups={'BigWinView.json':['bigwin'],'ChangeView.json':['free_intro'],'EndView.json':['total'],'GoldOfOlympusView.json':['base','free_loop'],'LoadingView.json':['launch'],'ConfirmBoxView.json':['buy','controls']}
            if kind=='layout' and row['name'] in layout_groups:row['groups']=layout_groups[row['name']]
            row['events']=sorted(set(row['events']))
            assets.append(row)
        for event,definition in events.items():
            for wire in definition['paths']:
                name='resources/'+wire.removeprefix('assets/')
                if name not in names:missing.append({'event':event,'path':wire,'status':'源码引用，资源包内未找到','evidence':definition['evidence']})
        # A separate UI sounds table declares this missing free-counter cue.
        if 'resources/goldOfOlympus/sounds/Reduce_freespin.mp3' not in names:
            missing.append({'event':'free_spins_left','path':'assets/goldOfOlympus/sounds/Reduce_freespin.mp3','status':'源码引用，资源包内未找到','evidence':'module 44125 / free_spins_left'})
        (OUT/'原包缺失引用.json').write_bytes(z.read('missing-report.json'))
    (OUT/'音效事件映射.json').write_text(json.dumps(events,ensure_ascii=False,indent=2),encoding='utf-8')
    (OUT/'缺失音效.json').write_text(json.dumps(missing,ensure_ascii=False,indent=2),encoding='utf-8')
    return assets,events,missing

def export_clip(clip):
    p=OUT/clip['file'];p.parent.mkdir(parents=True,exist_ok=True)
    duration=clip['end']-clip['start']
    run([FF,'-hide_banner','-loglevel','error','-ss',str(clip['start']),'-i',str(VIDEO),'-t',f'{duration:.6f}','-map','0:v:0','-map','0:a:0','-vf','crop=450:988:602:66','-c:v','libx264','-preset','veryfast','-crf','20','-threads','2','-c:a','aac','-b:a','192k','-movflags','+faststart','-y',str(p)])
    audio=OUT/'录屏原声'/f'{clip["id"]}.m4a';audio.parent.mkdir(exist_ok=True)
    run([FF,'-hide_banner','-loglevel','error','-i',str(p),'-vn','-c:a','copy','-y',str(audio)])
    clip['recorded_audio']='录屏原声/'+audio.name
    shotdir=OUT/'关键帧'/clip['id'];shotdir.mkdir(parents=True,exist_ok=True)
    clip['frames']=[]
    for name,fraction in [('开始',0.08),('过程',0.5),('结束',0.9)]:
        offset=duration*fraction
        target=shotdir/f'{name}.jpg'
        run([FF,'-hide_banner','-loglevel','error','-ss',str(offset),'-i',str(p),'-frames:v','1','-q:v','2','-y',str(target)])
        clip['frames'].append({'file':target.relative_to(OUT).as_posix(),'source_sample_seconds':round(clip['start']+offset,3),'label':name})
    clip['poster']=clip['frames'][1]['file']
    info=mp4_info(p)
    assert any(t.get('codec')=='avc1' and t.get('width')==450 and t.get('height')==988 for t in info['tracks']),clip['id']
    assert any(t.get('codec')=='mp4a' for t in info['tracks']),clip['id']
    assert abs(info['duration']-duration)<0.12,(clip['id'],duration,info['duration'])
    clip['media']=info;clip['bytes']=p.stat().st_size;clip['sha256']=digest(p)
    return clip

def write_csv(path,rows,fields):
    with path.open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields);w.writeheader();w.writerows(rows)

def build_html(data):
    payload=json.dumps(data,ensure_ascii=False).replace('</','<\\/')
    page=r'''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Gold Of Olympus 功能拆解</title>
<style>*{box-sizing:border-box}body{margin:0;background:#f4f3ef;color:#242a31;font:15px/1.65 system-ui,"Microsoft YaHei",sans-serif}header{padding:32px max(24px,calc((100vw - 1460px)/2));background:#192f32;color:#f7f6ef}h1{font-size:30px;margin:0 0 8px}header p{margin:6px 0;color:#d0dfd9}.numbers{display:flex;gap:28px;margin-top:20px}.numbers strong{font-size:27px;margin-right:7px;color:#efd497}main{max-width:1510px;margin:auto;padding:24px}.filters{display:flex;gap:9px;flex-wrap:wrap;padding:16px 0;position:sticky;top:0;background:#f4f3eff5;z-index:2}button{font:inherit;cursor:pointer;border:1px solid #ccc9be;padding:8px 15px;border-radius:7px;background:white;color:#263e3b}button.active{background:#263e3b;color:white;border-color:#263e3b}input{font:inherit;padding:9px 14px;border:1px solid #bbbdb6;border-radius:7px;min-width:250px;flex:1}a{color:#25695e}a:focus-visible,button:focus-visible,input:focus-visible{outline:3px solid #d89b35;outline-offset:3px}.notice{padding:16px 20px;border-left:4px solid #bd8a36;background:#fff8e8;margin-bottom:22px}.layout{display:grid;grid-template-columns:minmax(430px,1fr) minmax(380px,.85fr);gap:25px;align-items:start}.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.card{background:white;border:1px solid #dddcd4;border-radius:10px;overflow:hidden;cursor:pointer}.card:hover{border-color:#597d6d}.poster{height:205px;background:#15232a;display:flex;align-items:center;justify-content:center;position:relative}.poster img{height:100%;width:auto;max-width:100%;object-fit:contain}.poster b{position:absolute;left:10px;top:10px;border-radius:4px;background:#112320cf;color:white;font-size:12px;padding:3px 7px}.card article{padding:14px}.card h3{font-size:16px;line-height:1.45;margin:0 0 7px}.meta{font-size:12px;color:#6b716d}.tags{color:#526b5b;font-size:12px;margin-top:7px}.detail{position:sticky;top:91px;background:white;border:1px solid #d8dbd1;border-radius:10px;padding:23px;max-height:calc(100vh - 115px);overflow:auto}.detail h2{font-size:22px;margin:0 0 12px}.detail video{width:100%;max-height:440px;background:#111;display:block;margin:14px 0;border-radius:7px}.detail p{font-size:14px}.detail audio{width:100%;height:38px}.frames{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.frames img{width:100%}.frames small{display:block;font-size:11px}.asset-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.asset{border:1px solid #e2e1d8;border-radius:6px;padding:8px;min-width:0}.asset img{width:100%;height:82px;object-fit:contain;background:linear-gradient(45deg,#ecebe6 25%,transparent 25%,transparent 75%,#ecebe6 75%),linear-gradient(45deg,#ecebe6 25%,#f8f8f5 25%,#f8f8f5 75%,#ecebe6 75%);background-size:14px 14px;background-position:0 0,7px 7px}.asset a{display:block;font-size:11px;overflow-wrap:anywhere}.audio-row{border-top:1px solid #e3e4df;padding:12px 0}.audio-row code{font-size:12px;overflow-wrap:anywhere}.audio-row small{color:#6c716c}.empty{padding:40px;background:white}.group-title{font-weight:600;color:#244b42;margin-top:20px}.files{padding:18px;background:white;border-radius:8px;margin-top:24px}.files a{margin-right:18px}.mode-tag{display:inline-block;font-size:11px;padding:2px 7px;background:#e7eee6;border-radius:4px}.spine-row{border-top:1px solid #ddd;padding:10px 0;word-break:break-word}.spine-row code{font-size:12px}.small{font-size:12px;color:#6d716b}.count{padding-bottom:16px;color:#586660}details{margin:12px 0}summary{cursor:pointer;font-weight:600}.missing{padding:16px;background:#fff5e1;font-size:13px}.preview-label{font-size:12px;color:#66756d}@media(max-width:1000px){.layout{grid-template-columns:1fr}.detail{position:static;max-height:none}.grid{grid-template-columns:repeat(2,minmax(0,1fr))}.numbers{gap:12px;flex-wrap:wrap}.filters{position:static}.poster{height:170px}}@media(max-width:520px){main{padding:14px}.grid{grid-template-columns:1fr}.asset-grid{grid-template-columns:repeat(2,minmax(0,1fr))}header{padding:24px}h1{font-size:25px}}</style>
<header><h1>Gold Of Olympus 功能拆解</h1><p>按启动、普通转动、中奖倍率、免费游戏和按钮菜单整理录屏、图片、Spine与音效。</p><p>原片 20:12.079 · 游戏区 450 × 988 · 保留录屏混音与可追溯时间码</p><div class="numbers" id="numbers"></div></header><main>
<div class="notice"><strong>使用说明：</strong>先选功能，再选片段。右侧可播放视频、单独听录屏原声，并查看图片和原包音效。音效映射来自发布源码，未做逐声源听辨；原声是混音，不等于独立音轨。最后一轮免费在剩余10次时录屏结束。</div>
<div class="filters"><button data-mode="focus">功能精选</button><button data-mode="timeline" class="active">连续时间线</button><button data-mode="all">全部片段</button><input id="search" placeholder="搜索功能、时间或片段编号"></div><div class="filters" id="categories"></div><div class="count" id="count"></div>
<div class="layout"><div class="grid" id="cards"></div><aside class="detail" id="detail"><h2>选择片段开始查看</h2><p>完整时间线首尾连续覆盖原片；功能精选允许重叠，便于单项调试。</p></aside></div>
<div class="files"><b>表格与核查文件</b><p><a href="片段索引.csv">片段索引 CSV</a><a href="素材对应表.csv">素材对应表 CSV</a><a href="音效对应表.csv">音效对应表 CSV</a><a href="缺失与覆盖说明.html">缺失与覆盖说明</a><a href="核查记录.json">核查记录</a><a href="全部数据.json">完整 JSON</a></p><p class="small">目录可整体移动，内部链接均为相对路径。直接打开本HTML即可；如浏览器限制本地媒体，请使用本地HTTP服务。</p></div></main>
<script>const D=__DATA__;let mode='timeline',cat='all';const $=s=>document.querySelector(s);const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const url=s=>s.split('/').map(encodeURIComponent).join('/');const time=s=>{s=Math.floor(s);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')};
$('#numbers').innerHTML=`<span><strong>${D.clips.length}</strong>视频片段</span><span><strong>${D.clips.filter(c=>c.role==='focus').length}</strong>功能精选</span><span><strong>${D.assets.filter(a=>a.kind==='audio').length}</strong>原包音效</span><span><strong>${D.assets.filter(a=>a.kind==='image').length}</strong>原包图片</span>`;
$('#categories').innerHTML='<button data-cat="all" class="active">全部功能</button>'+Object.entries(D.categories).map(([k,v])=>`<button data-cat="${k}">${v.slice(3)}</button>`).join('');
document.querySelectorAll('[data-mode]').forEach(b=>b.onclick=()=>{mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.classList.toggle('active',x===b));render()});document.querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{cat=b.dataset.cat;document.querySelectorAll('[data-cat]').forEach(x=>x.classList.toggle('active',x===b));render()});$('#search').oninput=render;
function render(){let q=$('#search').value.trim().toLowerCase();const items=D.clips.filter(c=>(mode==='all'||c.role===mode)&&(cat==='all'||c.category===cat)&&(!q||`${c.id} ${c.title} ${c.note} ${time(c.start)} ${time(c.end)}`.toLowerCase().includes(q)));$('#count').textContent=`当前 ${items.length} 段 · 连续时间线 ${D.clips.filter(c=>c.role==='timeline').length} 段覆盖00:00–20:12；精选片段与时间线可能重叠。`;$('#cards').innerHTML=items.map(c=>`<div class="card" tabindex="0" role="button" data-id="${c.id}" aria-label="${esc(c.title)}"><div class="poster"><img loading="lazy" src="${url(c.poster)}" alt="${esc(c.title)}"><b>${c.id} · ${time(c.start)}–${time(c.end)}</b></div><article><h3>${esc(c.title)}</h3><div class="meta">${D.categories[c.category].slice(3)} · ${(c.end-c.start).toFixed(1)}秒 · ${c.role==='focus'?'功能精选':'连续时间线'}</div><div class="tags">${c.groups.map(g=>D.groups[g].label).join(' / ')}</div></article></div>`).join('')||'<div class="empty">没有匹配片段。</div>';document.querySelectorAll('.card').forEach(card=>{card.onclick=()=>select(card.dataset.id);card.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(card.dataset.id)}}})}
function select(id,scroll=true){const c=D.clips.find(c=>c.id===id);if(!c)return;const assets=D.assets.filter(a=>a.groups.some(g=>c.groups.includes(g)));const images=assets.filter(a=>a.kind==='image');const audios=assets.filter(a=>a.kind==='audio');const spines=assets.filter(a=>a.kind==='spine'&&a.animations);const missing=D.missing.filter(m=>c.groups.some(g=>D.groups[g].audio.includes(m.event)));
$('#detail').innerHTML=`<span class="mode-tag">${c.id} · ${D.categories[c.category].slice(3)}</span><h2>${esc(c.title)}</h2><p>原片 ${time(c.start)}–${time(c.end)}，${(c.end-c.start).toFixed(3)}秒。${esc(c.note)}</p><video controls playsinline preload="metadata" poster="${url(c.poster)}" src="${url(c.file)}"></video><p><a href="${url(c.file)}" target="_blank">打开片段文件</a></p><div class="preview-label">本片段录屏原声（含背景音乐和效果混音）</div><audio controls preload="none" src="${url(c.recorded_audio)}"></audio><details><summary>开始、过程与结束关键帧</summary><div class="frames">${c.frames.map(f=>`<a href="${url(f.file)}" target="_blank"><img src="${url(f.file)}" alt="${esc(f.label)}"><small>${f.label} · 原片约${time(f.source_sample_seconds)}</small></a>`).join('')}</div></details><p class="small">以下为该功能相关资源。对应依据为原包索引与源码事件，不表示每个资源都在这一片段中实际出现。</p><details open><summary>对应图片 ${images.length}</summary><div class="asset-grid">${images.map(a=>`<div class="asset"><a href="${url(a.file)}" target="_blank"><img loading="lazy" src="${url(a.file)}" alt="${esc(a.name)}">${esc(a.name)}</a></div>`).join('')}</div></details><details><summary>Spine ${spines.length} 组与动画名</summary>${spines.map(a=>`<div class="spine-row"><a href="${url(a.file)}">${esc(a.name)}</a><code>${esc(a.animations.join(' / '))}</code><p class="small">配套 atlas / PNG 在同目录；图集不是单张动画成片。</p></div>`).join('')}</details><details open><summary>对应原包音效 ${audios.length}</summary>${audios.map(a=>`<div class="audio-row"><code>${esc(a.name)}</code><audio controls preload="none" src="${url(a.file)}"></audio><small>${esc(a.events.length?a.events.join(' / '):'公共按钮或文件名线索，具体调用见对应表')}</small></div>`).join('')}</details>${missing.length?`<div class="missing"><b>此功能缺失引用</b>${missing.map(m=>`<p>${esc(m.event)} → ${esc(m.path)}</p>`).join('')}</div>`:''}`;$('#detail').querySelectorAll('audio,video').forEach(el=>el.onplay=()=>{$('#detail').querySelectorAll('audio,video').forEach(other=>{if(other!==el)other.pause()})});if(scroll&&innerWidth<1000)$('#detail').scrollIntoView({behavior:'smooth'});}
render();select(D.clips.find(c=>c.role==='timeline').id,false);</script></html>'''
    (OUT/'index.html').write_text(page.replace('__DATA__',payload),encoding='utf-8')

def main():
    OUT.mkdir(parents=True,exist_ok=True)
    source_hash=digest(VIDEO);zip_hash=digest(ZIP)
    assets,events,missing=prepare_assets()
    print(f'Assets ready: {len(assets)} files; clips planned: {len(clips)}',flush=True)
    if '--metadata-only' in sys.argv:
        existing=json.loads((OUT/'全部数据.json').read_text(encoding='utf-8'))
        by_id={c['id']:c for c in existing['clips']}
        for clip in clips:
            old=by_id[clip['id']]
            assert all(clip[k]==old[k] for k in ('start','end','file'))
            for key in ('recorded_audio','frames','poster','media','bytes','sha256'):clip[key]=old[key]
    else:
        with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
            future_map={pool.submit(export_clip,c):c for c in clips}
            for n,future in enumerate(concurrent.futures.as_completed(future_map),1):
                c=future.result()
                if n%5==0 or n==len(clips):print(f'Clips complete {n}/{len(clips)}; last {c["id"]}',flush=True)
    assert source_hash==digest(VIDEO),'Source recording changed during export'
    assert zip_hash==digest(ZIP),'Resource package changed during export'
    data={'source':str(VIDEO),'source_sha256':source_hash,'archive':str(ZIP),'archive_sha256':zip_hash,'crop':CROP,'duration':END,'categories':CATEGORIES,'groups':GROUPS,'clips':clips,'assets':assets,'audio_events':events,'missing':missing,'review_scope':'Whole recording reviewed using five-second overview frames, one-second transition sampling, and prior detailed first-150-second evidence. Not continuous audio listening or frame-exact annotation.'}
    (OUT/'全部数据.json').write_text(json.dumps(data,ensure_ascii=False,indent=2),encoding='utf-8')
    (ROOT/'work/full-video-review/export-plan.json').write_text(json.dumps(clips,ensure_ascii=False,indent=2),encoding='utf-8')
    write_csv(OUT/'片段索引.csv',[{'编号':c['id'],'类型':'精选' if c['role']=='focus' else '时间线','功能':CATEGORIES[c['category']][3:],'名称':c['title'],'原起点':tc(c['start']),'原终点':tc(c['end']),'起秒':c['start'],'止秒':c['end'],'视频':c['file'],'录屏原声':c['recorded_audio'],'说明':c['note']} for c in clips],['编号','类型','功能','名称','原起点','原终点','起秒','止秒','视频','录屏原声','说明'])
    write_csv(OUT/'素材对应表.csv',[{'资源':a['file'],'类型':a['kind'],'功能组':' | '.join(GROUPS[g]['label'] for g in a['groups']),'匹配片段':' | '.join(c['id'] for c in clips if set(c['groups'])&set(a['groups'])),'动画名':' | '.join(a.get('animations',[])),'SHA256':a['sha256'],'依据':a['evidence']} for a in assets],['资源','类型','功能组','匹配片段','动画名','SHA256','依据'])
    write_csv(OUT/'音效对应表.csv',[{'音效':a['file'],'事件':' | '.join(a['events']),'功能组':' | '.join(GROUPS[g]['label'] for g in a['groups']),'对应依据':'发布源码事件映射' if a['events'] else '公共控件/文件名线索，需按实际播放确认','视频逐声确认':'未作独立声源听辨','SHA256':a['sha256']} for a in assets if a['kind']=='audio'],['音效','事件','功能组','对应依据','视频逐声确认','SHA256'])
    contacts=OUT/'全片总览';contacts.mkdir(exist_ok=True)
    for p in (ROOT/'work/full-video-review/contacts').glob('*.jpg'):shutil.copy2(p,contacts/p.name)
    report={'date':'2026-10-26','source_sha256':source_hash,'source_unchanged':True,'resource_zip_unchanged':True,'timeline_clips':len(timeline),'focus_clips':sum(c['role']=='focus' for c in clips),'timeline_contiguous':True,'timeline_duration':sum(c['end']-c['start'] for c in timeline),'clips_with_video_audio':len(clips),'crop':CROP,'resource_files':len(assets),'images':sum(a['kind']=='image' for a in assets),'original_audio_files':sum(a['kind']=='audio' for a in assets),'spine_sets':sum('animations' in a for a in assets),'missing_audio_references':missing,'notes':['All generated clips checked for H264/AAC tracks, 450x988 dimensions and duration tolerance <0.12s.','Keyframes are target sample timestamps with one-frame tolerance.','Source movie duration 1212.07896s; video track ends about0.439s before audio. Last clip retains the source tail.']}
    (OUT/'核查记录.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
    build_html(data)
    print(json.dumps(report,ensure_ascii=False),flush=True)

if __name__=='__main__':main()

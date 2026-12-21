"""Import only the original assets used by this standalone demo.

The supplied ZIP stays untouched. --prune removes only ZIP-derived entries from
this script's own public/game target; it does not remove unrelated local files.
"""
import argparse
import hashlib
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser()
parser.add_argument('--archive', default=r'D:\Game\136_Gold_Of_Olympus_资源包.zip')
parser.add_argument('--prune', action='store_true')
args = parser.parse_args()
target_root = (ROOT / 'public' / 'game').resolve()
target_root.mkdir(parents=True, exist_ok=True)
spines = {'zs_loading','zs_zhousi','zs_xiaochu','zs_shandian','high4_huangguan','high3_shalou','high2_jiezhi','high1_beizi','low','scatter',
          'zs_game1_jieshao','zs_win','zs_total','hw_totalwin','zs_eff_totalbj','zs_eff_duobei','zs_anniu','hw_eff_anniu','zs_eff_buy','jieshao_b',
          'jieshao','redbaoshi','smallbaoshi','zs_baoguang','zs_eff_sandianzhuanchang','zs_effect_saoguang','zs_freespine'}


def keep(name):
    if name in {'resources/shared/loading.webp', 'sprites/common/images/trans_.png'}:
        return True
    if name.startswith('sprites/common/images/new_') and name.endswith('.png'):
        return True
    if name.startswith('resources/goldOfOlympus/main/particles/money/') and name.endswith('.png'):
        return True
    if name.startswith('sprites/goldOfOlympus/main/images/') and name.endswith('.png'):
        return True
    if name.startswith('resources/goldOfOlympus/game/bg/mobile/') and name.endswith('.png'):
        return True
    if name.startswith('resources/goldOfOlympus/sounds/') and name.endswith('.mp3'):
        return True
    if name.startswith('resources/goldOfOlympus/main/sounds/') and name.endswith('.mp3'):
        return True
    if name.startswith('animation-data/goldOfOlympus/main/particles/money/') and name.endswith('.json'):
        return True
    if name in {f'resources/goldOfOlympus/main/fonts/{font}.{ext}' for font in ['numWin','numBet'] for ext in ['fnt','png']}:
        return True
    if name in {'resources/goldOfOlympus/main/bg/mobile/loading_start.png', 'resources/goldOfOlympus/main/fonts/VESTOVIA.TTF', 'resources/common/main/fonts/Rubik Regular.ttf'}:
        return True
    parts = name.split('/')
    return len(parts) == 6 and '/'.join(parts[:4]) == 'spine/goldOfOlympus/game/mobile' and parts[4] in spines and Path(name).suffix.lower() in {'.json','.atlas','.png'} and not name.endswith('.original.atlas')


records=[]
with zipfile.ZipFile(args.archive) as z:
    expected={f'spine/goldOfOlympus/game/mobile/{name}/{name}.json' for name in spines}
    selected={name for name in z.namelist() if keep(name)}
    if not expected.issubset(selected):
        raise ValueError(f'Required skeletons omitted: {expected-selected}')
    for entry in z.infolist():
        if entry.is_dir():
            continue
        name = entry.filename
        destination = (target_root / name).resolve()
        if not destination.is_relative_to(target_root):
            raise ValueError('Unsafe archive entry')
        if not keep(name):
            if args.prune and destination.is_file():
                destination.unlink()
            continue
        source = z.read(entry)
        data = source
        transform = None
        if name.startswith('spine/') and name.endswith('.json'):
            parsed = json.loads(source)
            for key in ['images','audio']:
                parsed.get('skeleton',{}).pop(key,None)
            data = json.dumps(parsed,ensure_ascii=False,separators=(',',':')).encode('utf-8')
            transform = 'Remove authoring-only skeleton.images/audio; compact JSON. Animation data unchanged.'
        destination.parent.mkdir(parents=True,exist_ok=True)
        destination.write_bytes(data)
        records.append({'runtime':'game/'+name,'source_archive_entry':name,'source_sha256':hashlib.sha256(source).hexdigest(),'runtime_sha256':hashlib.sha256(data).hexdigest(),'bytes':len(data),'transform':transform})
    check = json.loads(z.read('code/code-checks.json'))
    summary = check['summary']
    module_checks = {'modules': summary['modules'], 'equivalent': summary['equivalentModules'], 'errors': check['errors']}
    records.sort(key=lambda item: item['runtime'].casefold())

# Remove only empty descendants left by ZIP pruning.
for directory in sorted(target_root.rglob('*'),key=lambda p:len(p.parts),reverse=True):
    if directory.is_dir() and not any(directory.iterdir()):
        directory.rmdir()
docs = ROOT/'docs'
docs.mkdir(exist_ok=True)
(docs/'assets.json').write_text(json.dumps({'game':'Gold Of Olympus','source_archive':'136_Gold_Of_Olympus_资源包.zip','source_url':'https://croco-static-stg.gametest6.com/136/','scope':'Original assets provided by the user. Selected game resources and the shared opening are packaged. Published module AST check is an archive report, not a new runtime test.','reported_module_check':module_checks,'files':records},ensure_ascii=False,indent=2),encoding='utf-8',newline='\n')
actual_spines=[r for r in records if r['runtime'].startswith('game/spine/') and r['runtime'].endswith('.json')]
assert len(actual_spines)==len(spines)
print(json.dumps({'files':len(records),'bytes':sum(r['bytes'] for r in records),'spines':len(actual_spines)},ensure_ascii=False))

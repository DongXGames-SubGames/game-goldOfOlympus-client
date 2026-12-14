"""Validate the packaged reference media, source hashes, and local links."""
from pathlib import Path
import concurrent.futures, hashlib, importlib.util, json, subprocess
from PIL import Image

ROOT=Path(__file__).resolve().parents[1]
spec=importlib.util.spec_from_file_location('packager',ROOT/'scripts/package-video-reference.py')
module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
OUT=module.OUT
data=json.loads((OUT/'全部数据.json').read_text(encoding='utf-8'))
timeline=[c for c in data['clips'] if c['role']=='timeline']
assert timeline[0]['start']==0 and timeline[-1]['end']==data['duration']
assert all(a['end']==b['start'] for a,b in zip(timeline,timeline[1:]))
assert module.digest(data['source'])==data['source_sha256']
assert module.digest(data['archive'])==data['archive_sha256']

for asset in data['assets']:
    p=OUT/asset['file']
    assert module.digest(p)==asset['sha256'],p
    assert all(g in data['groups'] for g in asset['groups'])
    if asset['kind']=='image':
        with Image.open(p) as image:image.load()
    if asset['kind']=='audio':
        result=subprocess.run([module.FF,'-hide_banner','-loglevel','error','-xerror','-i',str(p),'-f','null','-'],capture_output=True)
        assert result.returncode==0 and not result.stderr,(p,result.stderr)
    if asset['kind']=='spine' and p.suffix=='.atlas':
        import re
        for page in re.findall(r'^([^\r\n]+\.png)\r?$',p.read_text(encoding='utf-8-sig'),re.M):assert (p.parent/page).is_file(),(p,page)

def verify_clip(c):
    p=OUT/c['file']
    assert module.digest(p)==c['sha256'],p
    assert all((OUT/f['file']).is_file() for f in c['frames'])
    for f in c['frames']:
        with Image.open(OUT/f['file']) as image:assert image.size==(450,988);image.load()
    audio=module.mp4_info(OUT/c['recorded_audio'])
    assert any(t.get('codec')=='mp4a' for t in audio['tracks'])
    result=subprocess.run([module.FF,'-hide_banner','-loglevel','error','-threads','2','-i',str(p),'-map','0:v:0','-map','0:a:0','-f','null','-'],capture_output=True)
    assert result.returncode==0,(c['id'],result.stderr.decode('utf-8',errors='replace'))
    return c['id']

with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
    finished=list(pool.map(verify_clip,data['clips']))

version=json.loads((ROOT/'docs/verification-version.json').read_text(encoding='utf-8'))
unchanged=all(module.digest(ROOT/p)==h for p,h in version['source_sha256'].items())
assert unchanged,'Runtime game source changed unexpectedly'
report=json.loads((OUT/'核查记录.json').read_text(encoding='utf-8'))
report['all_original_mp3_full_decode_passed']=sum(a['kind']=='audio' for a in data['assets'])
report.update({'all_clips_full_decode_passed':len(finished),'keyframes_decoded':sum(len(c['frames']) for c in data['clips']),'all_asset_hashes_passed':len(data['assets']),'all_image_files_decoded':sum(a['kind']=='image' for a in data['assets']),'all_clip_audio_tracks_checked':len(finished),'all_mapped_resource_links_exist':True,'game_runtime_source_unchanged':unchanged})
(OUT/'核查记录.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
print(json.dumps({'full_decode_passed':len(finished),'keyframes':report['keyframes_decoded'],'asset_hashes':len(data['assets']),'game_source_unchanged':unchanged},ensure_ascii=False))

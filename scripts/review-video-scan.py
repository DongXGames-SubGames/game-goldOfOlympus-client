"""Prepare traceable review frames without modifying the source recording."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
import argparse, json, subprocess, sys

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'work/python-deps'))
import imageio_ffmpeg
parser=argparse.ArgumentParser()
parser.add_argument('--contacts-only',action='store_true')
args=parser.parse_args()
out=ROOT/'work/full-video-review'
frames=out/'frames';frames.mkdir(parents=True,exist_ok=True)
if not args.contacts_only:
    subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(),'-hide_banner','-loglevel','error','-i',r'D:\Game\Gold Of Olympus.mp4','-an','-vf','crop=450:988:602:66,fps=1,scale=180:-2','-q:v','3','-y',str(frames/'frame_%05d.jpg')],check=True)
contacts=out/'contacts';contacts.mkdir(exist_ok=True)
font=ImageFont.truetype('C:/Windows/Fonts/arial.ttf',17)
paths=sorted(frames.glob('frame_*.jpg'))
items=[(i,p) for i,p in enumerate(paths) if i%5==0]
for page in range((len(items)+23)//24):
    group=items[page*24:page*24+24]
    sheet=Image.new('RGB',(1080,4*420),'#161a22');draw=ImageDraw.Draw(sheet)
    for n,(second,p) in enumerate(group):
        x=(n%6)*180;y=(n//6)*420
        image=Image.open(p);sheet.paste(image,(x,y+24))
        draw.text((x+5,y+3),f'{second//60:02d}:{second%60:02d}  ({second}s)',fill='white',font=font)
    sheet.save(contacts/f'overview_{page+1:02d}.jpg',quality=88)
(out/'scan.json').write_text(json.dumps({'source':r'D:\Game\Gold Of Olympus.mp4','crop':[602,66,450,988],'scan_interval_seconds':1,'frame_count':len(paths),'overview_interval_seconds':5,'overview_pages':(len(items)+23)//24,'note':'Samples are review aids, not a claim of continuous audiovisual listening or frame-exact boundaries.'},indent=2),encoding='utf-8')
print(json.dumps({'frames':len(paths),'contact_pages':(len(items)+23)//24}))

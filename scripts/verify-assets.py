"""Verify the packaged original bytes, atlas pages and image decodes."""
import argparse
import hashlib
import json
import re
import zipfile
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
manifest = json.loads((root/'docs/assets.json').read_text(encoding='utf8'))
errors = []
images = spines = 0
parser = argparse.ArgumentParser()
parser.add_argument('--archive', default=r'D:\Game\136_Gold_Of_Olympus_资源包.zip')
with zipfile.ZipFile(parser.parse_args().archive) as archive:
    for item in manifest['files']:
        file = root/'public'/item['runtime']
        if not file.is_file():
            errors.append(f'Missing {file}')
            continue
        if hashlib.sha256(file.read_bytes()).hexdigest() != item['runtime_sha256']:
            errors.append(f'Runtime hash {file}')
        if hashlib.sha256(archive.read(item['source_archive_entry'])).hexdigest() != item['source_sha256']:
            errors.append(f'Original hash {file}')
        if file.suffix == '.png':
            with Image.open(file) as image:
                image.verify()
            images += 1
        if file.suffix == '.atlas':
            for page in re.findall(r'^([^\r\n]+\.png)\r?$', file.read_text(encoding='utf8'), re.M):
                if not (file.parent/page).is_file():
                    errors.append(f'Atlas page {page}')
        if '/spine/' in file.as_posix() and file.suffix == '.json':
            data = json.loads(file.read_text(encoding='utf8'))
            if not data.get('animations') or not file.with_suffix('.atlas').is_file():
                errors.append(f'Spine incomplete {file}')
            spines += 1
result = {'files':len(manifest['files']),'png_decoded':images,'spine_sets':spines,'errors':errors}
report=root/'.cache/asset-verification.json'
report.parent.mkdir(exist_ok=True)
report.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf8')
print(json.dumps(result,ensure_ascii=False))
raise SystemExit(bool(errors))

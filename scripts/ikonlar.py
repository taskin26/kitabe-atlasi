# Uygulama ikonlarını ve açılış ekranını üretir: python3 scripts/ikonlar.py
import os, glob, io, cairosvg
from PIL import Image
KOK = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RENK = '#0f4c81'
ON = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108">
<path d="M33 82V46a21 21 0 0 1 42 0v36z" fill="#fff"/>
<rect x="28" y="80" width="52" height="7" rx="2" fill="#fff"/>
<g stroke="#0f4c81" stroke-width="3.2" stroke-linecap="round"><path d="M44 50h20M41 59h26M41 68h26"/></g>
<path d="M72 24c-5.5 0-10 4.3-10 9.7C62 41 72 50 72 50s10-9 10-16.3C82 28.3 77.5 24 72 24z" fill="#c8402a" stroke="#fff" stroke-width="2.4"/><circle cx="72" cy="33.5" r="3.4" fill="#fff"/></svg>'''
ic = ON.split('>', 1)[1].replace('</svg>', '')
TAM = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><rect width="108" height="108" fill="{RENK}"/>{ic}</svg>'
YUV = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 108 108"><circle cx="54" cy="54" r="54" fill="{RENK}"/>{ic}</svg>'
png = lambda svg, w: Image.open(io.BytesIO(cairosvg.svg2png(bytestring=svg.encode(), output_width=w, output_height=w)))
res = os.path.join(KOK, 'android', 'app', 'src', 'main', 'res')
for yol in glob.glob(res + '/**/*.png', recursive=True):
    ad, boy = os.path.basename(yol), Image.open(yol).size
    if ad == 'ic_launcher_foreground.png': im = png(ON, boy[0])
    elif ad == 'ic_launcher_round.png': im = png(YUV, boy[0])
    elif ad == 'ic_launcher.png':
        k = int(boy[0] * 108 / 72); im = png(TAM, k).crop(((k - boy[0]) // 2,) * 2 + ((k + boy[0]) // 2,) * 2)
    elif ad == 'splash.png':
        im = Image.new('RGB', boy, RENK); s = int(min(boy) * 0.45)
        lg = png(ON.replace('viewBox="0 0 108 108"', 'viewBox="22 22 64 64"'), s); im.paste(lg, ((boy[0] - s) // 2, (boy[1] - s) // 2), lg)
    else: continue
    im.save(yol)
open(os.path.join(res, 'values', 'ic_launcher_background.xml'), 'w').write(f'<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">{RENK.upper()}</color>\n</resources>\n')
png(YUV, 192).save(os.path.join(KOK, 'public', 'favicon.png'))
print('tamam')

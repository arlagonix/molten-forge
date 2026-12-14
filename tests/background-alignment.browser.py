"""Exercise actual wallpaper geometry for both axes, using production CSS.

Run: python tests/background-alignment.browser.py (Playwright + Chromium, Pillow, ffmpeg).
"""
import base64
from io import BytesIO
from pathlib import Path
import subprocess
import tempfile
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

css = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
colors = [(255, 0, 0), (0, 255, 0), (0, 0, 255)]

def data_url(data, mime):
    return f'data:{mime};base64,' + base64.b64encode(data).decode('ascii')

with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 800, 'height': 400}, device_scale_factor=1)
    page.set_content('<!doctype html><html data-theme="dark"><body style="margin:0"><main class="app-shell is-connected background-enabled" style="width:800px;height:400px;--mf-wallpaper-overlay-opacity:1"></main></body></html>')
    page.add_style_tag(content=css)
    checks = 0
    for orientation, w, h in [('portrait', 100, 300), ('landscape', 600, 100)]:
        source = Image.new('RGB', (w, h))
        draw = ImageDraw.Draw(source)
        for i, color in enumerate(colors):
            if orientation == 'portrait':
                draw.rectangle((0, i*h//3, w-1, (i+1)*h//3-1), fill=color)
            else:
                draw.rectangle((i*w//3, 0, (i+1)*w//3-1, h-1), fill=color)
        png = Path(tmp)/'source.png'; source.save(png)
        gif = BytesIO(); source.save(gif, format='GIF')
        video = Path(tmp)/'video.webm'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-loop', '1', '-i', str(png), '-t', '0.5', '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuv420p', str(video)], check=True)
        urls = {'static': data_url(png.read_bytes(), 'image/png'), 'gif': data_url(gif.getvalue(), 'image/gif'), 'video': data_url(video.read_bytes(), 'video/webm'), 'fallback': data_url(png.read_bytes(), 'image/png')}
        for kind, url in urls.items():
            page.evaluate('''([kind,url]) => {
                const shell = document.querySelector('main');
                shell.classList.toggle('has-animated-wallpaper', kind !== 'static');
                shell.style.setProperty('--app-background-image', `url("${url}")`);
                shell.replaceChildren();
                if (kind !== 'static') {
                    const layer = document.createElement('div'); layer.className = 'animated-wallpaper'; shell.append(layer);
                    if (kind === 'fallback') layer.style.backgroundImage = `url("${url}")`;
                    else if (kind === 'gif') { const img = new Image(); img.src = url; layer.append(img); }
                    else { const video = document.createElement('video'); video.muted = true; video.src = url; layer.append(video); }
                }
            }''', [kind,url])
            if kind == 'gif': page.locator('img').evaluate('(img) => img.decode()')
            if kind == 'video': page.wait_for_function('document.querySelector("video").readyState >= 2')
            for fit, size in [('contain','contain'), ('cover','cover'), ('fill','100% 100%')]:
                for index, (horizontal, vertical) in enumerate([('left','top'), ('center','center'), ('right','bottom')]):
                    page.evaluate('''([fit,size,position]) => {
                        const s = document.querySelector('main');
                        s.style.setProperty('--mf-wallpaper-object-fit', fit);
                        s.style.setProperty('--mf-wallpaper-background-size', size);
                        s.style.setProperty('--mf-wallpaper-position', position);
                    }''', [fit, size, f'{horizontal} {vertical}'])
                    image = Image.open(BytesIO(page.screenshot())).convert('RGB')
                    def matches(x,y,color):
                        pixel = image.getpixel((x,y))
                        return max(abs(a-b) for a,b in zip(pixel,color)) < 15
                    if fit == 'cover':
                        assert matches(400,200,colors[index]), (orientation,kind,fit,index,image.getpixel((400,200)))
                    elif fit == 'fill':
                        assert matches(400,200,colors[1]), (orientation,kind,fit,index)
                    else:
                        points = [(66,200),(400,200),(733,200)] if orientation == 'portrait' else [(400,66),(400,200),(400,333)]
                        assert matches(*points[index],colors[1]), (orientation,kind,fit,index)
                        for other, point in enumerate(points):
                            if other != index: assert not matches(*point,colors[1]), (orientation,kind,fit,index,other)
                    checks += 1
            print(orientation, kind, 'all fit/alignment geometry passed')
    print(f'{checks} pixel checks passed')
    browser.close()

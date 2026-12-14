"""Production CSS regression for static and animated wallpaper sizing.

Run: python tests/background-sizing.browser.py (Playwright + Chromium).
Uses a portrait image to verify actual fit, crop and stretch geometry.
"""
from io import BytesIO
from pathlib import Path
from urllib.parse import quote
from PIL import Image
from playwright.sync_api import sync_playwright

css = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
portrait = 'data:image/svg+xml,' + quote('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="200"><path fill="#f00" d="M0 0H100V100H0Z"/><path fill="#00f" d="M0 100H100V200H0Z"/></svg>')

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 800, 'height': 400}, device_scale_factor=1)
    page.set_content('''<!doctype html><html data-theme="dark"><body style="margin:0"><main class="app-shell is-connected background-enabled" style="width:800px;height:400px;--mf-wallpaper-overlay-opacity:1"></main></body></html>''')
    page.add_style_tag(content=css)
    for kind in ('static', 'gif', 'video-fallback'):
        page.evaluate('''([kind,url]) => {
          const shell = document.querySelector('main');
          shell.classList.toggle('has-animated-wallpaper', kind !== 'static');
          shell.style.setProperty('--app-background-image', `url("${url}")`);
          shell.replaceChildren();
          if (kind !== 'static') {
            const layer = document.createElement('div'); layer.className = 'animated-wallpaper';
            shell.append(layer);
            if (kind === 'gif') { const img = new Image(); img.src = url; layer.append(img); }
            else { layer.style.backgroundImage = `url("${url}")`; const video = document.createElement('video'); layer.append(video); }
          }
        }''', [kind, portrait])
        if kind == 'gif':
            page.locator('.animated-wallpaper img').evaluate('(img) => img.decode()')
        for fit, size in [('contain', 'contain'), ('cover', 'cover'), ('fill', '100% 100%')]:
            page.evaluate('''([fit,size]) => {
              const shell = document.querySelector('main');
              shell.style.setProperty('--mf-wallpaper-object-fit', fit);
              shell.style.setProperty('--mf-wallpaper-background-size', size);
            }''', [fit, size])
            actual = page.evaluate('''(kind) => {
              const shell = document.querySelector('main');
              if (kind === 'static') return getComputedStyle(shell, '::after').backgroundSize;
              if (kind === 'gif') return getComputedStyle(shell.querySelector('img')).objectFit;
              return [getComputedStyle(shell.querySelector('.animated-wallpaper')).backgroundSize, getComputedStyle(shell.querySelector('video')).objectFit];
            }''', kind)
            expected = size if kind == 'static' else fit if kind == 'gif' else [size, fit]
            assert actual == expected, (kind, fit, actual, expected)
            image = Image.open(BytesIO(page.screenshot())).convert('RGB')
            assert image.getpixel((400, 100)) == (255, 0, 0), (kind, fit, 'top')
            assert image.getpixel((400, 300)) == (0, 0, 255), (kind, fit, 'bottom')
            edge = image.getpixel((50, 100))
            assert (edge != (255, 0, 0)) == (fit == 'contain'), (kind, fit, edge)
            print(kind, fit, 'passed')
    browser.close()

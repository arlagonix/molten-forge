"""Exercise the opt-in glass mode against real production CSS in Chromium."""
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
HTML = '''<!doctype html><html data-theme="dark"><body>
<main class="app-shell is-connected background-enabled" style="--session-sidebar-width:200px; --settings-sidebar-width:200px; --app-background-image:repeating-linear-gradient(90deg, black 0px 8px, white 8px 16px); --mf-wallpaper-overlay-opacity:.25; --mf-surface-blur:0px">
<div class="workspace"><aside class="session-sidebar"><div class="sidebar-titlebar">Molten Forge</div></aside>
<section class="chat-pane"><header class="chat-header">Chat</header><div class="transcript-frame live-transcript-frame"><div class="transcript"><div class="transcript-content"><div class="transcript-turn-agent">
<div class="runtime-group activity-row-list"><div class="runtime-activity-row"><article class="tool">Bash</article></div><div class="runtime-activity-row"><article class="thinking">Thinking</article></div></div>
<article class="thinking">Thinking only</article><article class="tool">Tool only</article>
<div class="compact-tool-details"><div class="compact-activity-block"><div class="compact-activity-row"><article class="tool">Compact</article></div></div><div class="compact-activity-block"><div class="compact-activity-row"><article class="thinking">Compact thinking</article></div></div></div>
<div class="semi-compact-latest-activity"><article class="thinking">Live thinking</article><article class="tool">Live tool</article></div>
<div class="markdown-body"><div class="markdown-table-scroll"><table><thead><tr><th>Title</th></tr></thead><tbody><tr><td>Cell</td></tr></tbody></table></div></div>
</div></div></div></div><div class="composer-dock"><div class="composer-wrap"><div class="composer-surface-slot"><div class="composer"><textarea placeholder="Compose"></textarea><div class="composer-actions">Actions</div></div></div></div></div></section></div>
<div class="settings-workspace" hidden><aside class="settings-sidebar"><div class="settings-sidebar-titlebar">Molten Forge</div></aside><section class="settings-main"><header class="settings-main-titlebar">General</header><div class="settings-page-scroll"><div class="settings-page-content"><div class="settings-panel" style="height:180px">Settings</div></div></div></section></div>
</main><style>[hidden]{display:none!important}.app-shell{width:100vw;height:100vh}.transcript-content{width:calc(100% - 48px)} </style></body></html>'''
CHAT = ['.session-sidebar', '.chat-header', '.composer', '.runtime-group', '.transcript-turn-agent > .thinking', '.transcript-turn-agent > .tool', '.compact-activity-block', '.semi-compact-latest-activity > .thinking', '.semi-compact-latest-activity > .tool', '.markdown-table-scroll']
SETTINGS = ['.settings-sidebar', '.settings-main-titlebar', '.settings-panel']
NESTED = ['.compact-tool-details', '.composer-dock', '.composer-wrap', '.composer-surface-slot', '.runtime-activity-row > .tool', '.runtime-activity-row > .thinking', '.compact-activity-row > .tool', '.settings-sidebar-titlebar', '.chat-pane', '.settings-main']

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 950, 'height': 850}, device_scale_factor=1)
    page.set_content(HTML)
    page.add_style_tag(content=CSS)
    def blur(value):
        page.evaluate('''value => { const shell=document.querySelector('.app-shell'); shell.classList.toggle('surface-blur-enabled',value>0); shell.style.setProperty('--mf-surface-blur',`${value}px`); }''', value)
    def filters(selectors):
        return page.evaluate('selectors => Object.fromEntries(selectors.map(s=>[s,getComputedStyle(document.querySelector(s)).backdropFilter]))', selectors)
    def pixels():
        page.wait_for_timeout(180)
        return Image.open(BytesIO(page.screenshot())).convert('RGB')
    def contrast(image, y, x):
        # Alternating eight-pixel bands: compare local brightness across two bands.
        vals = [sum(image.getpixel((i, y))) for i in range(x, x+32)]
        return max(vals)-min(vals)
    def settings(active):
        page.evaluate('''active => { document.querySelector('.settings-workspace').hidden=!active; document.querySelector('.workspace').classList.toggle('settings-covered',active); }''', active)
    def wallpaper(enabled):
        page.evaluate('''enabled=>{const el=document.querySelector('.app-shell');el.classList.toggle('background-enabled',enabled);el.classList.toggle('background-disabled',!enabled)}''',enabled)
    for theme in ('dark','light'):
        page.evaluate('theme=>document.documentElement.dataset.theme=theme',theme)
        blur(0)
        assert all(v=='none' for v in filters(CHAT+SETTINGS+NESTED).values())
        before = pixels()
        original_geometry = page.locator('.composer').bounding_box()
        blur(1)
        assert all(v=='blur(1px)' for v in filters(CHAT).values()), filters(CHAT)
        low = pixels()
        blur(17)
        assert all(v=='blur(17px)' for v in filters(CHAT+SETTINGS).values()), filters(CHAT+SETTINGS)
        assert all(v=='none' for v in filters(NESTED).values()), filters(NESTED)
        high = pixels()
        assert page.locator('.composer').bounding_box()==original_geometry
        assert page.locator('.transcript-frame').evaluate('el=>getComputedStyle(el).maskImage') == 'none'
        assert page.locator('.transcript-frame').evaluate('el=>getComputedStyle(el,"::after").content') == 'none'
        assert page.locator('.compact-tool-details').evaluate('el=>getComputedStyle(el).backgroundColor') == 'rgba(0, 0, 0, 0)'
        # The wallpaper at the transcript edge and dock must be continuous,
        # outside the composer. Sample a vertical line in the stripe fixture.
        frame = page.locator('.transcript-frame').bounding_box()
        x = int(frame['x'] + 12)
        y = int(frame['y'] + frame['height'])
        assert all(high.getpixel((x, sample)) == high.getpixel((x, y-30)) for sample in range(y-19,y+12)), (theme,'unexpected shadow above composer')
        # The gap between smart-grouped cards must show the unfiltered wallpaper.
        cards = page.locator('.compact-activity-block')
        first, second = cards.nth(0).bounding_box(), cards.nth(1).bounding_box()
        gap_y = int((first['y']+first['height']+second['y'])/2)
        gap_x = int(first['x'] + first['width']*.65)
        assert contrast(high,gap_y,gap_x) > 8, (theme,'compact card gap blurred')
        samples = [('sidebar',40,260),('header',530,14),('composer',450,original_geometry['y']+20)]
        for selector in CHAT[3:]:
            for index, element in enumerate(page.locator(selector).all()):
                rect = element.bounding_box()
                samples.append((f'{selector}[{index}]', int(rect['x']+rect['width']*.65), int(rect['y']+rect['height']*(.75 if selector=='.markdown-table-scroll' else .5))))
        for name,x,y in samples:
            a,b=contrast(low,int(y),x),contrast(high,int(y),x)
            print(theme,name,'1px/17px stripe contrast',a,b)
            assert a>8 and b<a/2, (theme,name,a,b)
        wallpaper(False)
        hidden = pixels()
        wallpaper(True)
        assert high.getpixel((70,260)) != hidden.getpixel((70,260)), (theme,'wallpaper not visible')
        settings(True)
        assert all(v=='blur(17px)' for v in filters(SETTINGS).values())
        settings_high = pixels()
        blur(1)
        settings_low = pixels()
        rect=page.locator('.settings-panel').bounding_box()
        for name,x,y in [('settings-sidebar',40,260),('settings-header',530,14),('settings-panel',int(rect['x']+rect['width']*.65),int(rect['y']+rect['height']*.5))]:
            a,b=contrast(settings_low,y,x),contrast(settings_high,y,x)
            print(theme,name,'1px/17px stripe contrast',a,b)
            assert a>8 and b<a/2, (theme,name,a,b)
        settings(False)
        blur(0)
        assert page.locator('.transcript-frame').evaluate('el=>getComputedStyle(el).maskImage').startswith('linear-gradient')
        assert ImageChops.difference(before,pixels()).getbbox() is None, (theme,'0px failed to restore exact original rendering')
        # Animated wallpapers use the same DOM layer; toggling blur must only
        # change stacking/opacity, not duplicate the static fallback or media.
        page.evaluate("""() => { const shell=document.querySelector('.app-shell');
          const media=document.createElement('div'); media.className='animated-wallpaper';
          media.style.backgroundImage=shell.style.getPropertyValue('--app-background-image');
          shell.prepend(media); shell.classList.add('has-animated-wallpaper');
          window.testWallpaperNode=media; }""")
        assert page.locator('.animated-wallpaper').evaluate('el=>getComputedStyle(el).zIndex') == '5000'
        blur(1)
        animated_low=pixels()
        blur(17)
        assert page.locator('.animated-wallpaper').evaluate('el=>getComputedStyle(el).zIndex') == '0'
        assert page.locator('.app-shell').evaluate('el=>getComputedStyle(el,"::after").content') == 'none'
        assert page.locator('.animated-wallpaper').evaluate('el=>el===window.testWallpaperNode')
        animated_high=pixels()
        assert contrast(animated_low,260,40)>8 and contrast(animated_high,260,40)<contrast(animated_low,260,40)/2
        page.evaluate("""() => { document.querySelector('.animated-wallpaper').remove();
          document.querySelector('.app-shell').classList.remove('has-animated-wallpaper'); }""")
        blur(0)
        print(theme,'live blur, wallpaper toggle, animated layer, off-state and composer geometry passed')
    browser.close()
print('PASS: optional global surface blur')

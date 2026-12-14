"""Window-control hover and drag-region geometry against production CSS.

Uses Chromium with a DOM fixture; native WebView2 hit testing is not exercised.
"""
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
CONTROLS = '''<div class="window-controls" aria-label="Window controls">
<button type="button" class="window-control-button" aria-label="Minimize">−</button>
<button type="button" class="window-control-button" aria-label="Maximize or restore">□</button>
<button type="button" class="window-control-button close" aria-label="Close">×</button>
</div>'''
WORKSPACE = '''<div class="workspace sidebar-visible"><aside class="session-sidebar"><div class="sidebar-titlebar" data-tauri-drag-region>Molten Forge</div></aside><section class="chat-pane"><header class="chat-header" data-tauri-drag-region><div class="chat-heading">Chat</div></header></section></div>'''
SETTINGS = '''<div class="settings-workspace"><aside class="settings-sidebar"><div class="settings-sidebar-titlebar" data-tauri-drag-region>Molten Forge</div></aside><section class="settings-main"><header class="settings-main-titlebar" data-tauri-drag-region>General</header></section></div>'''

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 820, 'height': 520}, reduced_motion='reduce')
    failures = []
    cases = 0
    for theme in ('dark', 'light'):
        for mode in ('chat', 'settings', 'loading'):
            for blur in (0, 15) if mode != 'loading' else (0,):
                if mode == 'loading':
                    html = f'<div class="app-loading-screen">{CONTROLS}<div class="app-loading-titlebar" data-tauri-drag-region></div></div>'
                else:
                    workspace = WORKSPACE if mode == 'chat' else SETTINGS
                    html = f'<main class="app-shell is-connected background-enabled {"surface-blur-enabled" if blur else ""}" style="--session-sidebar-width:200px;--mf-surface-blur:{blur}px;--mf-wallpaper-overlay-opacity:.2;--app-background-image:linear-gradient(45deg, #555, #aaa)">{CONTROLS}{workspace}</main>'
                page.set_content('<!doctype html><html><body>' + html + '</body></html>')
                page.add_style_tag(content=CSS)
                page.evaluate('(theme)=>document.documentElement.dataset.theme=theme', theme)
                case = f'{theme}/{mode}/blur={blur}'
                cluster = page.locator('.window-controls').bounding_box()
                for drag in page.locator('[data-tauri-drag-region]').all():
                    box = drag.bounding_box()
                    if box and box['width'] and box['height'] and box['y'] < cluster['y']+cluster['height'] and box['y']+box['height'] > cluster['y'] and box['x'] < cluster['x']+cluster['width'] and box['x']+box['width'] > cluster['x']:
                        failures.append(f'{case}: draggable header overlaps window controls: {box}, {cluster}')
                for btn in page.locator('.window-control-button').all():
                    name = btn.get_attribute('aria-label')
                    page.mouse.move(400, 400)
                    page.wait_for_timeout(150)
                    before = btn.evaluate('e=>getComputedStyle(e).backgroundColor')
                    btn.hover(timeout=1500)
                    page.wait_for_timeout(150)
                    after = btn.evaluate('e=>getComputedStyle(e).backgroundColor')
                    if before == after:
                        failures.append(f'{case}/{name}: hover background unchanged ({after})')
                    if name == 'Close' and after != 'rgb(196, 43, 28)':
                        failures.append(f'{case}/{name}: expected red hover, got {after}')
                    if btn.bounding_box()['width'] != 32 or btn.bounding_box()['height'] != 32:
                        failures.append(f'{case}/{name}: button geometry changed')
                    cases += 1
    browser.close()
    assert not failures, '\n'.join(failures)
print(f'Window control checks passed: {cases} button cases in chat, settings and startup.')

"""Standalone CSS/DOM fixture for bounded native message images, JSON output and update notice."""
from pathlib import Path
from playwright.sync_api import sync_playwright
CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
PIXEL = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+kvv0AAAAASUVORK5CYII='
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    checks = 0
    for theme in ('light','dark'):
        for width in (320,640,1100):
            page.set_viewport_size({'width': width,'height':700})
            page.set_content(f'''<html data-theme="{theme}"><body><div style="width:{width-24}px"><div class="pi-startup-welcome"><div class="pi-startup-logo">pi v1.6.0</div><section class="pi-startup-update"><div class="pi-startup-update-title">Update available</div><div>Pi 1.7.0 is available. Run <code>pi update</code>.</div><div>Changelog: <a href="https://pi.dev/changelog">pi.dev/changelog</a></div></section></div><div class="transcript-turn-agent"><article class="tool extension-activity"><button class="activity-header tool-header">Extension · test</button><div class="tool-details"><div class="tool-detail-section"><div class="extension-content" id="bubble"><div class="tool-text-viewer" data-language="json"><pre class="chat-code-viewer chat-code-viewer-test-fallback chat-code-pre-wrap tool-text-code-viewer">{{"content": "{'LongOutput' * 2000}"}}</pre></div><div class="attachment-chip attachment-image-chip extension-inline-image"><button class="attachment-image-open"><img src="{PIXEL}" alt="Extension image"></button></div></div></div></div></article></div></div></body></html>''')
            page.add_style_tag(content=CSS)
            before=page.locator('#bubble').bounding_box()
            assert page.locator('[data-language=json]').count()==1
            assert page.locator('details').count()==0
            assert page.locator('#bubble').evaluate('(x)=>x.scrollHeight>x.clientHeight')
            assert page.locator('#bubble').evaluate('(x)=>x.scrollWidth<=x.clientWidth+1')
            assert page.locator('#bubble').bounding_box()['height'] <= 309
            assert page.locator('.extension-inline-image').bounding_box()['height']==65
            assert page.locator('.pi-startup-update').evaluate('(x)=>x.scrollWidth<=x.clientWidth+1')
            assert abs(page.locator('#bubble').bounding_box()['height']-before['height'])<1
            checks+=7
    browser.close()
    print(f'{checks} standalone image/JSON/startup geometry checks passed')

"""Regression: one composer dock anchors arrow and mask in both themes.
Run from repository root: python tests/composer-dock.browser.py
Uses the shipping CSS and a minimal DOM (no React dependency required).
"""
from playwright.sync_api import sync_playwright
from pathlib import Path
css=(Path(__file__).resolve().parents[1] / 'src/styles.css').read_text()
html='''<!doctype html><html data-theme="dark"><head><style>'''+css+'''</style><style>
body{margin:0}.chat-pane{height:680px;width:1000px;margin:0 auto}.composer{height:105px;margin:0 auto}.composer-wrap{box-sizing:border-box}.composer-queue{display:none}.transcript-content{height:1600px}.chat-header{height:41px}
</style></head><body><section class="chat-pane"><header class="chat-header">Header</header><div class="transcript-frame"><section class="transcript"><div class="transcript-content"></div></section></div><div class="composer-dock"><footer class="composer-wrap"><div class="composer-queue">Queue</div><div class="composer-surface-slot"><div class="scroll-to-bottom-anchor"><button class="scroll-to-bottom-button">↓</button></div><div class="composer"></div></div></footer></div></section></body></html>'''
with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1280,'height':800})
    page.set_content(html)
    def metrics():
        return page.evaluate('''() => {const r = s => document.querySelector(s).getBoundingClientRect();const dock=r('.composer-dock'),footer=r('.composer-wrap'),arrow=r('.scroll-to-bottom-button'),pane=r('.chat-pane'),frame=r('.transcript-frame'),scroll=r('.transcript');return {dock:[dock.top,dock.bottom,dock.height],footer:[footer.top,footer.bottom,footer.height],arrow:[arrow.top,arrow.bottom],paneBottom:pane.bottom,gap:r('.composer').top-arrow.bottom,footerBottomGap:pane.bottom-footer.bottom,frame:[frame.top,frame.bottom,frame.height],scroll:[scroll.top,scroll.bottom,scroll.height],mask:getComputedStyle(document.querySelector('.transcript-frame')).maskImage,scrollHeight:document.querySelector('.transcript').scrollHeight}}''')
    states=[]
    for change in ['initial', 'grow-composer','add-queue','theme-change','transcript-remount','short-viewport']:
        if change=='grow-composer': page.evaluate("document.querySelector('.composer').style.height='190px'")
        if change=='add-queue': page.evaluate("const el=document.querySelector('.composer-queue');el.innerHTML='<b>Queue</b><div>message</div>';el.style.display='flex'")
        if change=='theme-change': page.evaluate("document.documentElement.dataset.theme='light'")
        if change=='transcript-remount': page.evaluate("const frame=document.querySelector('.transcript-frame');frame.replaceWith(frame.cloneNode(true))")
        if change=='short-viewport': page.evaluate("document.querySelector('.chat-pane').style.height='400px'")
        page.wait_for_timeout(70)
        m=metrics();states.append((change,m))
        assert abs(m['gap']-16)<1.1, (change,m)
        assert abs(m['footerBottomGap'])<1.1, (change,m)
        assert abs(m['scroll'][2]-m['frame'][2])<2, (change,m)
        assert m['scrollHeight']>m['scroll'][2], (change,m)
        assert abs(m['frame'][1]-m['dock'][0])<1.1, (change,m)
        assert abs(m['scroll'][1]-m['dock'][0])<1.1, (change,m)
        assert 'linear-gradient' in m['mask'],(change,m)
    print('Composer dock + clipped transcript browser geometry checks: 6/6 passed')
    for label,m in states: print(label, 'arrow gap:', m['gap'], 'bottom gap:', m['footerBottomGap'], 'footer:', m['footer'][2], 'frame:', m['frame'][2])
    browser.close()

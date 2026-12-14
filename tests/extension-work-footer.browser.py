"""Check the work-footer and extension boundary with production CSS.
Standalone DOM fixture, not a running React/Pi session.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    checks = 0
    for theme in ('light', 'dark'):
        for width in (320, 640, 1100):
            for expanded in (False, True):
                page.set_viewport_size({'width': width, 'height': 800})
                details = '<div class="completed-work-reveal is-manually-expanded"><div class="completed-work-reveal-inner"><div class="completed-work-details"><div>Used 2 Bash</div><article class="message assistant">Earlier prose</article></div></div></div>' if expanded else ''
                page.set_content(f'''<html data-theme="{theme}"><body><div class="transcript-turn"><div class="transcript-turn-agent" style="width:{width-24}px"><div class="completed-work-disclosure" id="work"><div class="completed-work-header" id="header"><button class="compact-tool-summary completed-work-summary" id="summary">Worked for 23s</button><div class="work-inline-metadata" id="footer"><div class="message-metadata" id="stats"><span>test-model</span><span>29 tok/s</span><time>13:24</time><span>23s</span></div></div></div>{details}</div><article class="tool extension-activity" id="event"><button class="activity-header tool-header">Extension · background terminal result</button></article><article class="tool extension-activity" id="event2"><button class="activity-header tool-header">Extension · Second extension message</button></article><article class="message assistant" id="next">Next response</article></div></div></body></html>''')
                page.add_style_tag(content=CSS)
                page.mouse.move(width-1,799)
                def geometry():
                    return page.evaluate('''() => {const r=id=>document.getElementById(id).getBoundingClientRect();return {opacity:getComputedStyle(document.getElementById('stats')).opacity,height:r('stats').height,headerHeight:r('header').height,summaryHeight:r('summary').height,workBottom:r('work').bottom,eventTop:r('event').top,eventBottom:r('event').bottom,event2Top:r('event2').top,event2Bottom:r('event2').bottom,nextTop:r('next').top}}''')
                before=geometry()
                assert before['opacity']=='0', before
                assert before['height']>=19, before
                assert abs(before['headerHeight']-before['summaryHeight'])<1, before
                assert abs(before['eventTop']-before['workBottom']-8)<1, before
                assert abs(before['event2Top']-before['eventBottom']-8)<1, before
                assert abs(before['nextTop']-before['event2Bottom']-8)<1, before
                page.locator('#summary').hover()
                after=geometry()
                assert after['opacity']=='1', after
                assert abs(after['eventTop']-before['eventTop'])<1, after
                assert abs(after['nextTop']-before['nextTop'])<1, after
                page.mouse.move(width-1,799)
                page.locator('#summary').focus()
                assert geometry()['opacity']=='1'
                checks+=10
    browser.close()
    print(f'{checks} extension work footer layout/hover checks passed')

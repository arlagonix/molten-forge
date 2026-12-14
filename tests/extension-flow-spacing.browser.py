"""Exercise grouped activity rows and measured turn padding with production CSS."""
from pathlib import Path
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    checks = 0
    for theme in ('light', 'dark'):
        for width in (320, 640, 1100):
            for virtual_prefix in (0, 240):
                page.set_viewport_size({'width': width, 'height': 800})
                page.set_content(f'''<html data-theme="{theme}"><body><div class="virtual-transcript-list" style="width:{width-24}px">
                <div class="virtual-transcript-row" style="margin-top:{virtual_prefix}px"><div class="transcript-turn"><div class="transcript-turn-agent" id="previous"><div class="completed-work-disclosure"><button class="compact-tool-summary completed-work-summary">Worked for 23s</button></div></div></div></div>
                <div class="virtual-transcript-row" id="idle-row" style="padding-top:8px"><div class="transcript-turn"><div class="transcript-turn-agent"><article class="tool extension-activity" id="idle"><button class="activity-header tool-header">Extension · Terminal completed</button></article></div></div></div>
                <div class="virtual-transcript-row" id="run-row" style="padding-top:8px"><div class="transcript-turn"><div class="transcript-turn-agent" id="run"><div class="runtime-group activity-row-list"><div class="runtime-activity-row" id="tool-row"><article class="tool"><button class="activity-header tool-header">Bash · Run tests</button></article></div><div class="runtime-activity-row" id="event-row"><article class="tool extension-activity"><button class="activity-header tool-header">Extension · Background result</button></article></div></div></div></div></div>
                <div class="virtual-transcript-row" style="padding-top:32px"><div class="transcript-turn" id="prompt"><article class="message user"><div class="user-bubble">Next prompt</div></article></div></div>
                </div></body></html>''')
                page.add_style_tag(content=CSS)
                rects = page.evaluate('''() => {const r=id=>document.getElementById(id).getBoundingClientRect(); return {idleGap:r('idle').top-r('previous').bottom,runGap:r('run').top-r('idle').bottom,userGap:r('prompt').top-r('run').bottom,groupGap:r('event-row').top-r('tool-row').bottom,toolHeight:r('tool-row').height,eventHeight:r('event-row').height,idleHeight:r('idle-row').height-r('idle').height}}''')
                assert abs(rects['idleGap']-8)<1, rects
                assert abs(rects['runGap']-8)<1, rects
                assert abs(rects['userGap']-32)<1, rects
                assert abs(rects['groupGap'])<1, rects
                # Subsequent rows share a separator, at most 1px difference.
                assert abs(rects['toolHeight']-rects['eventHeight'])<=1.1, rects
                assert abs(rects['idleHeight']-8)<1, rects
                checks+=6
    browser.close()
    print(f'{checks} extension flow geometry assertions passed')

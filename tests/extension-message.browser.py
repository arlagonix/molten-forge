"""Standalone DOM fixture using the production activity-row CSS (not React)."""
from pathlib import Path
from html import escape
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    checks = 0
    for theme in ('light', 'dark'):
        for width in (320, 640, 1100):
            for long in (False, True):
                page.set_viewport_size({'width': width, 'height': 700})
                text = escape(('LongOutputWithoutSpaces' * 500) if long else 'Background command completed.')
                page.set_content(f'''<html data-theme="{theme}"><body><div class="transcript-turn"><div class="transcript-turn-agent" style="width:{width-24}px"><article class="tool" id="normal"><button class="activity-header tool-header"><svg width="14" height="14"></svg><span class="activity-title">Bash</span><span class="activity-separator">·</span><span class="tool-preview">Run tests</span></button></article><article class="tool extension-activity" id="event"><button class="activity-header tool-header" aria-expanded="false" id="header"><svg width="14" height="14"></svg><span class="activity-title">Extension</span><span class="activity-separator">·</span><span class="thinking-preview">{text}</span></button><div class="tool-details" id="body" hidden><div class="tool-detail-section"><div class="tool-detail-label">Output</div><div class="extension-content" id="content"><div class="tool-text-viewer" data-language="json"><pre class="chat-code-viewer chat-code-viewer-test-fallback chat-code-pre-wrap tool-text-code-viewer">{{"content":"{text}"}}</pre></div></div></div></div></article><article class="message assistant" id="next">Next response</article></div></div></body></html>''')
                page.add_style_tag(content=CSS+'\n[hidden] {display:none !important;}')
                page.evaluate('''() => {const h=document.querySelector('#header'),b=document.querySelector('#body'); h.onclick=()=>{b.hidden=!b.hidden;h.setAttribute('aria-expanded',String(!b.hidden))}}''')
                def geometry():
                    return page.evaluate('''() => {const q=s=>document.querySelector(s),r=s=>q(s).getBoundingClientRect(),c=s=>getComputedStyle(q(s));return {height:r('#event').height,normalHeight:r('#normal').height,headerHeight:r('#header').height,nextTop:r('#next').top,normalGap:r('#event').top-r('#normal').bottom,nextGap:r('#next').top-r('#event').bottom,overflow:q('#event').scrollWidth-q('#event').clientWidth,messageActions:q('#event').querySelectorAll('.message-meta-action,.message-metadata').length,contentHeight:r('#content').height,contentScroll:q('#content').scrollHeight,contentClient:q('#content').clientHeight,previewSize:c('#event .thinking-preview').fontSize,outputSize:c('#content .tool-text-viewer pre').fontSize}}''')
                before=geometry()
                assert abs(before['height']-before['normalHeight'])<1, before
                assert before['messageActions']==0, before
                assert before['previewSize']=='14px', before
                assert abs(before['normalGap']-8)<1 and abs(before['nextGap']-8)<1, before
                assert before['overflow']<=1, before
                page.locator('#header').click()
                after=geometry()
                assert after['height']>before['height'], after
                assert after['messageActions']==0, after
                assert after['outputSize']=='14px', after
                assert after['contentHeight']<=309, after
                assert after['overflow']<=1, after
                if long:
                    assert page.locator('#content').evaluate('(x)=>[x,...x.querySelectorAll(".tool-text-viewer")].some(y=>y.scrollHeight>y.clientHeight)'), after
                    checks+=1
                page.locator('#header').click()
                assert abs(geometry()['nextTop']-before['nextTop'])<1
                checks+=9
    browser.close()
    print(f'{checks} extension row geometry/disclosure checks passed')

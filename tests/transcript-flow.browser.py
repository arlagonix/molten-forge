"""Regression: a mounted turn grows before the virtualizer remeasures it.
Run with Python Playwright and Chromium. Exercises production row CSS;
this deliberately holds the virtual offsets stale, not a full React mount.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / 'src/styles.css').read_text(encoding='utf-8')

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 900, 'height': 600})
    checks = 0
    for theme in ('light', 'dark'):
        page.set_content(f'''<!doctype html><html data-theme="{theme}"><body>
        <div id="viewport" style="height:400px;overflow-y:auto;overflow-anchor:none">
        <div class="virtual-transcript-list">
          <div id="assistant" class="virtual-transcript-row" style="margin-top:300px"><div id="body" style="height:80px">Answer</div></div>
          <div id="user" class="virtual-transcript-row" style="margin-top:32px"><div style="height:60px">Next prompt</div></div>
          <div class="virtual-transcript-spacer" style="height:200px"></div>
        </div></div></body></html>''')
        page.add_style_tag(content=CSS)
        for height in (80, 160, 500, 40, 100):
            page.locator('#body').evaluate('(el,h) => el.style.height = h+"px"', height)
            rects = page.evaluate('''() => {
                const a = document.querySelector('#assistant').getBoundingClientRect();
                const b = document.querySelector('#user').getBoundingClientRect();
                const list = document.querySelector('.virtual-transcript-list').getBoundingClientRect();
                return {gap:b.top-a.bottom, before:a.top-list.top, after:list.bottom-b.bottom};
            }''')
            assert abs(rects['gap']-32) < 1, (theme, height, rects)
            assert abs(rects['before']-300) < 1, (theme, height, rects)
            assert abs(rects['after']-200) < 1, (theme, height, rects)
            checks += 3
    browser.close()
    print(f'{checks} transcript geometry assertions passed')

# The nested Markdown virtualizer previously absolutely positioned blocks
# inside an estimated-height parent. Deliberately grow a mounted block without
# changing the omitted-prefix/suffix estimates or any JS row measurements.
with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 900, 'height': 600})
    nested_checks = 0
    for theme in ('light', 'dark'):
        page.set_content(f'''<!doctype html><html data-theme="{theme}"><body>
        <div class="virtual-transcript-list">
          <div class="virtual-transcript-row" id="first-turn">
            <div class="transcript-turn"><div class="transcript-turn-agent">
              <article class="message assistant"><div class="markdown-body">
                <div class="virtual-markdown" id="doc">
                  <div class="virtual-markdown-spacer" style="height:150px"></div>
                  <div class="virtual-markdown-block" id="first-block"><div id="editor" style="height:80px">Late editor content</div></div>
                  <div class="virtual-markdown-block" id="second-block"><div style="height:65px">Following paragraph</div></div>
                  <div class="virtual-markdown-spacer" style="height:120px"></div>
                </div>
              </div><div id="footer" style="height:22px">Metadata</div></article>
            </div></div>
          </div>
          <div class="virtual-transcript-row" id="next-turn" style="margin-top:32px"><div class="message user"><div class="user-bubble">Next prompt</div></div></div>
        </div></body></html>''')
        page.add_style_tag(content=CSS)
        for height in (80, 640, 240, 12, 800, 80):
            page.locator('#editor').evaluate('(el,h) => el.style.height = h+"px"', height)
            geometry = page.evaluate('''() => {
                const r = id => document.getElementById(id).getBoundingClientRect();
                return {prefix:r('first-block').top-r('doc').top,
                  innerGap:r('second-block').top-r('first-block').bottom,
                  suffix:r('doc').bottom-r('second-block').bottom,
                  footerGap:r('footer').top-r('doc').bottom,
                  turnGap:r('next-turn').top-r('first-turn').bottom};
            }''')
            assert abs(geometry['prefix']-150)<1, geometry
            assert abs(geometry['innerGap'])<1, geometry
            assert abs(geometry['suffix']-120)<1, geometry
            assert geometry['footerGap']>=-0.5, geometry
            assert abs(geometry['turnGap']-32)<1, geometry
            nested_checks += 5
    browser.close()
    print(f'{nested_checks} nested Markdown geometry assertions passed')

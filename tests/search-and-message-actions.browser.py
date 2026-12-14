"""Real-browser CSS regression checks for search layering and message hover.
Run: python tests/search-and-message-actions.browser.py (Playwright + Chromium).
Uses production styles, not a running React/Tauri instance.
"""
import os
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / 'src/styles.css').read_text(encoding='utf-8')
HTML = '''<!doctype html><html><body>
<div class="transcript-frame" style="width:700px;height:480px;margin:20px;">
  <div class="conversation-search" role="search"><div class="conversation-search-controls"><input aria-label="Find in conversation"><button>Close</button></div></div>
  <section class="transcript"><div class="transcript-content" style="max-width:100%;width:100%;margin:0;padding:0;">
    <div class="chat-code-block" style="margin:0;height:180px"><div class="chat-code-header">Sticky toolbar</div></div>
    <div class="transcript-turn-agent" id="normal"><article class="message assistant"><div>Normal response</div><div class="message-metadata">Model <button>Regenerate</button></div></article></div>
    <div class="transcript-turn-agent" id="interrupted"><article class="message assistant interrupted-assistant"><div>Partial response</div><div class="message-metadata">Interrupted · model</div></article></div>
    <div class="transcript-turn-agent" id="textless"><button>Worked for 10s</button><article class="message assistant interrupted-assistant"><div class="message-metadata">Interrupted · model</div></article></div>
    <div class="transcript-turn-agent" id="runtime"><button>Worked for 20s</button><div class="message assistant metadata-only-assistant"><div class="message-metadata">Model · 20s</div></div></div>
    <div style="height:600px">More content</div>
  </div></section>
</div></body></html>'''

with sync_playwright() as playwright:
    browser = playwright.chromium.launch(executable_path=os.environ.get('CHROMIUM_EXECUTABLE') or shutil.which('chromium') or shutil.which('chrome'), headless=True, args=['--no-sandbox'])
    page = browser.new_page(viewport={"width": 1000, "height": 740})
    for theme in ('dark', 'light'):
        page.set_content(HTML)
        page.add_style_tag(content=CSS)
        page.evaluate('(theme) => { document.documentElement.dataset.theme = theme; }', theme)
        # Test an overlapping point in both the search input and sticky toolbar.
        page.evaluate("document.querySelector('.transcript').scrollTop = 25")
        overlap = page.evaluate('''() => {
          const a = document.querySelector('.conversation-search input').getBoundingClientRect();
          const b = document.querySelector('.chat-code-header').getBoundingClientRect();
          const x = (Math.max(a.left,b.left) + Math.min(a.right,b.right))/2;
          const y = (Math.max(a.top,b.top) + Math.min(a.bottom,b.bottom))/2;
          return { overlaps: Math.max(a.left,b.left)<Math.min(a.right,b.right) && Math.max(a.top,b.top)<Math.min(a.bottom,b.bottom), searchOnTop: !!document.elementFromPoint(x,y)?.closest('.conversation-search') };
        }''')
        assert overlap['overlaps'] and overlap['searchOnTop'], (theme, overlap)
        page.evaluate("document.querySelector('.conversation-search').remove(); document.querySelector('.transcript').scrollTop = 0")
        for turn in ('normal', 'interrupted', 'textless', 'runtime'):
            page.mouse.move(900, 650)
            metadata = page.locator(f'#{turn} .message-metadata')
            page.locator(f'#{turn}').scroll_into_view_if_needed()
            before = metadata.bounding_box()
            assert metadata.evaluate('(el) => getComputedStyle(el).opacity') == '0', (theme, turn, 'idle')
            page.locator(f'#{turn}').hover()
            assert metadata.evaluate('(el) => getComputedStyle(el).opacity') == '1', (theme, turn, 'hover')
            after = metadata.bounding_box()
            assert abs(before['height'] - after['height']) < .1 and abs(before['width'] - after['width']) < .1, (theme, turn, 'layout shift')
        print(theme, 'search layering and metadata hover: PASS')
    browser.close()

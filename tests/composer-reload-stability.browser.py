"""Document-remount regression for the real-size composer, not a fixed-height fake.

Run from the project: python tests/composer-reload-stability.browser.py
Requires Playwright/Chromium. No Tauri RPC or npm packages are required.
"""
from pathlib import Path
import base64
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / 'src/styles.css').read_text(encoding='utf-8')
FONT = (ROOT / 'public/fonts/Miracode.ttf').read_bytes()
HTML = '''<!doctype html><html data-theme="dark" data-app-font="miracode"><head>
<meta name="viewport" content="width=device-width,initial-scale=1" />
<link rel="stylesheet" href="/styles.css"></head><body>
<main class="app-shell is-connected background-enabled">
  <div class="workspace sidebar-hidden"><section class="chat-pane" style="--chat-width:900px">
    <header class="chat-header">Molten Forge</header>
    <div class="transcript-frame"><section class="transcript"><div class="transcript-content" style="height:1500px">Messages</div></section></div>
    <div class="composer-dock"><footer class="composer-wrap">
      <div id="optional-slot"></div>
      <div class="composer-surface-slot">
        <div class="scroll-to-bottom-anchor"><button class="scroll-to-bottom-button">↓</button></div>
        <form class="composer">
          <textarea rows="1" placeholder="Message Pi or type /command…"></textarea>
          <div class="composer-actions">
            <div class="composer-left-actions">
              <div class="attachment-menu-root"><button class="attachment-add-button">+</button></div>
              <div class="composer-queue-mode"><button class="composer-delivery-trigger">Steer ⌄</button></div>
              <div class="model-switcher"><button class="composer-model model-switcher-trigger">qwen3.6-35b-a3b-ud-iq3_xxs ⌄</button></div>
            </div>
            <div class="composer-right-actions"><span class="context-control" style="height:18px"></span><button class="primary send-button">↑</button></div>
          </div>
        </form>
      </div>
    </footer></div>
  </section></div>
</main></body></html>'''

MEASURE = '''() => {
 const r = name => document.querySelector(name).getBoundingClientRect();
 const pane=r('.chat-pane'), composer=r('.composer'), arrow=r('.scroll-to-bottom-button');
 const frame=r('.transcript-frame'), slot=r('.composer-surface-slot');
 const textarea=r('.composer textarea'), actions=r('.composer-actions');
 return {top:composer.top, bottom:composer.bottom, width:composer.width, height:composer.height,
   gap:pane.bottom-composer.bottom, arrowGap:composer.top-arrow.bottom,
   frameGap:slot.top-frame.bottom, textareaHeight:textarea.height, actionHeight:actions.height,
   windowHeight:innerHeight, paneBottom:pane.bottom};
}'''

def equal(name, a, b, keys=('top','bottom','height','gap','arrowGap','frameGap')):
    for k in keys:
        assert abs(a[k]-b[k]) < .6, f'{name} changed {k}: {a[k]} -> {b[k]}'

with sync_playwright() as p:
    browser=p.chromium.launch(headless=True,executable_path='/usr/bin/chromium',args=['--no-sandbox'])
    context=browser.new_context(viewport={'width':1180,'height':800},device_scale_factor=1.25)
    page=context.new_page()
    # Full document remounts reproduce CSS reinitialization without a server.
    font_face = '@font-face{font-family:Miracode;src:url(data:font/ttf;base64,' + base64.b64encode(FONT).decode('ascii') + ')}'
    page_html = HTML.replace('<link rel="stylesheet" href="/styles.css">', '<style>' + font_face + CSS + '</style>')
    page.set_content(page_html)
    page.evaluate('document.fonts.ready')
    baseline=page.evaluate(MEASURE)
    assert baseline['textareaHeight']==42,baseline
    assert baseline['actionHeight']==45,baseline
    assert abs(baseline['arrowGap']-16)<.6, baseline
    assert abs(baseline['gap']-15)<1.1, baseline
    for iteration in range(3):
        page.set_content(page_html)
        page.evaluate('document.fonts.ready')
        current=page.evaluate(MEASURE)
        equal(f'reload {iteration+1}',baseline,current)

    # The Pi queue and optional extension status often arrive *after* a reload.
    # The composer and its arrow must remain tied to the same physical surface.
    page.evaluate('''() => {document.querySelector('#optional-slot').outerHTML = `<div id="optional-slot">
      <div class="extension-status" style="height:48px"><span>Extension ready</span></div>
      <section class="composer-queue"><div class="composer-queue-header">Queued (2)</div>
      <div class="composer-queue-items"><div class="composer-queue-item">message</div>
      <div class="composer-queue-item">message 2</div></div></section></div>`}''')
    page.wait_for_timeout(80)
    hydrated=page.evaluate(MEASURE)
    equal('async accessory hydration',baseline,hydrated, ('bottom','height','gap','arrowGap'))

    page.evaluate("document.documentElement.dataset.appFont='mono'")
    equal('font preference change',hydrated,page.evaluate(MEASURE),('bottom','height','gap','arrowGap'))
    page.evaluate("document.documentElement.dataset.appFont='miracode'")
    page.evaluate('document.fonts.ready')
    equal('font preference restored',hydrated,page.evaluate(MEASURE),('bottom','height','gap','arrowGap'))

    page.evaluate("document.documentElement.dataset.theme='light'")
    page.wait_for_timeout(80)
    equal('theme switch',hydrated,page.evaluate(MEASURE),('bottom','height','gap','arrowGap'))

    # Draft grows upward, but its bottom stays attached to the same viewport Y.
    page.evaluate('''() => { const e=document.querySelector('textarea');e.value='line\\n'.repeat(5);
      e.style.height='auto';e.style.height=e.scrollHeight+'px'; }''')
    expanded=page.evaluate(MEASURE)
    assert expanded['height'] > baseline['height'] + 70,(baseline,expanded)
    equal('draft growth',baseline,expanded,('bottom','gap','arrowGap'))
    page.evaluate('''() => { const e=document.querySelector('textarea');e.value='';
      e.style.height='auto';e.style.height=e.scrollHeight+'px'; }''')
    equal('draft collapsed to idle',baseline,page.evaluate(MEASURE),('top','bottom','height','gap','arrowGap'))

    # Reloading after removing optional UI must also restore exact positioning.
    page.evaluate("document.querySelector('#optional-slot').replaceChildren()")
    page.set_content(page_html)
    page.evaluate('document.fonts.ready')
    equal('clean reload after hydration',baseline,page.evaluate(MEASURE))
    browser.close()
    print('Composer real-geometry reload stability: PASS (3 full-document remounts, hydration, theme, draft expansion)')

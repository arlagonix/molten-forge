"""Browser geometry fixture for the extension prompt occupying the composer slot.

Uses the production stylesheet; does not run React or the Pi/Tauri runtime.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
OPTIONS = ''.join(f'<button type="button" aria-pressed="{str(i == 2).lower()}"><span class="extension-option-label">{i}. Option {i}</span><span class="extension-option-description">' + 'Detailed option description. ' * 8 + '</span>' + ('<span class="extension-option-selected" aria-hidden="true">✓</span>' if i == 2 else '') + '</button>' for i in range(1, 6))

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    for theme in ['dark', 'light']:
        for width, height in [(1180, 800), (820, 520)]:
            page = browser.new_page(viewport={'width': width, 'height': height})
            page.set_content(f'''<!doctype html><html data-theme="{theme}"><head><style>{CSS}</style></head><body><main class="app-shell is-connected background-disabled"><div class="workspace sidebar-hidden"><section class="chat-pane" style="height:calc(100vh - 48px);--chat-width:900px"><div class="transcript-frame"></div><div class="composer-dock"><footer class="composer-wrap"><div class="composer-surface-slot"><section class="extension-prompt-panel"><div class="extension-prompt-heading">Waiting for your response</div><div class="extension-prompt-body"><div class="extension-prompt-title">Choose an option</div><div class="extension-prompt-options">{OPTIONS}</div></div><div class="extension-prompt-actions"><button class="extension-prompt-stop">Stop</button><button>Cancel</button><button class="primary">Submit</button></div></section><form class="composer" hidden><textarea>Preserved draft</textarea><div class="composer-actions">Composer controls</div></form></div></footer></div></section></div></main></body></html>''')
            assert page.locator('.composer').is_hidden()
            data = page.evaluate('''() => {const panel=document.querySelector('.extension-prompt-panel'),body=document.querySelector('.extension-prompt-body'),actions=document.querySelector('.extension-prompt-actions'); const rect=e=>e.getBoundingClientRect().toJSON(); return {panel:rect(panel),actions:rect(actions),body:rect(body),scrollable:body.scrollHeight>body.clientHeight,descriptionBelow:document.querySelector('.extension-option-description').getBoundingClientRect().top >= document.querySelector('.extension-option-label').getBoundingClientRect().bottom};}''')
            assert data['descriptionBelow'] and data['body']['height']>0, data
            assert data['actions']['bottom']<=data['panel']['bottom']+1 and data['panel']['bottom']<=height+1, data
            assert data['panel']['left']>=0 and data['panel']['right']<=width+1, data
            assert page.get_by_role('button', name='Submit').is_visible()
            selection = page.evaluate('''() => {const selected=document.querySelector('[aria-pressed=true]'), ordinary=document.querySelector('[aria-pressed=false]'), marker=selected.querySelector('.extension-option-selected'); return {distinct:getComputedStyle(selected).backgroundColor!==getComputedStyle(ordinary).backgroundColor,markerVisible:marker.getBoundingClientRect().width>0, fits:marker.getBoundingClientRect().right<selected.getBoundingClientRect().right};}''')
            assert all(selection.values()), selection
            if height==520:
                assert data['scrollable'], data
            page.locator('.extension-prompt-options').evaluate('el => {el.outerHTML = \'<form id="extension-answer-request"><textarea aria-label="Your answer" rows="3"></textarea></form>\'}')
            field=page.get_by_role('textbox',name='Your answer')
            field.fill('First line')
            field.press('End')
            field.press('Enter')
            field.press_sequentially('Second line')
            assert field.input_value()=='First line\nSecond line'
            page.locator('.extension-prompt-panel').evaluate('el=>el.remove()')
            page.locator('.composer').evaluate('el=>el.hidden=false')
            assert page.locator('.composer').is_visible()
            assert page.locator('.composer textarea').input_value()=='Preserved draft'
            print(f'{theme} {width}x{height}: descriptions, hidden composer, visible actions, newline, draft restoration OK')
            page.close()
    browser.close()

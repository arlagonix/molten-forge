"""Typography and Settings layout fixture using production CSS (no native WebView zoom)."""
from pathlib import Path
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
ROWS = ''.join(f'<div class="settings-control-row settings-wallpaper-overlay-row settings-letter-spacing-row"><span class="settings-row-icon">T</span><span class="settings-row-copy"><strong>{label}</strong><small>{help_text}</small></span><input class="settings-wallpaper-overlay-slider" type="range" aria-label="{label}"><output class="settings-wallpaper-overlay-value">{value}</output></div>' for label, help_text, value in [('Font size','Chat text and composer size. Each font remembers its own value.','15 px'),('Letter spacing','Adjust character spacing for the selected font.','-0.5 px'),('UI size','Scale the entire interface, including icons, controls and chat.','100%')])
HTML = f'''<!doctype html><html><head><style>{CSS}</style></head><body><div id="root"><div class="message assistant"><div class="markdown-body"><p id="chat">Assistant text</p></div></div><div class="message user"><div class="user-bubble" id="user">User text</div></div><div class="thinking-content"><div class="markdown-body" id="thinking">Thinking</div></div><div class="composer-surface-slot"><form class="composer"><textarea id="composer" rows="1">Draft</textarea></form></div><div class="settings-workspace" style="height:100vh;--settings-sidebar-width:260px;--chat-width:900px"><aside class="settings-sidebar"></aside><section class="settings-main"><div class="settings-page-scroll"><div class="settings-page-content"><section class="settings-section"><div class="settings-panel">{ROWS}</div></section></div></div></section></div></div></body></html>'''

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    count = 0
    for theme in ['dark','light']:
        for width in [1180,820,683]:
            page = browser.new_page(viewport={'width':width,'height':800})
            page.set_content(HTML)
            page.evaluate('(theme) => document.documentElement.dataset.theme=theme',theme)
            def metrics():
                return page.evaluate('''() => {const get=id=>getComputedStyle(document.getElementById(id)); const root=getComputedStyle(document.documentElement); return {font:root.fontFamily,tracking:root.letterSpacing,chat:get('chat').fontSize,user:get('user').fontSize,composer:get('composer').fontSize,thinking:get('thinking').fontSize,line:get('chat').lineHeight,composerHeight:document.getElementById('composer').clientHeight}}''')
            m=metrics(); assert m['font'].startswith('"JetBrains Mono"') and m['chat']=='15px' and m['tracking']=='-0.5px', m
            compact=m['thinking']
            for font,size,spacing in [('sans',16,'0px'),('mono',15,'-0.5px'),('miracode',16,'0px'),('system',16,'0px')]:
                page.evaluate('(font)=>document.documentElement.dataset.appFont=font',font)
                m=metrics(); assert all(m[k]==f'{size}px' for k in ['chat','user','composer']), m
                assert (m['tracking']==spacing or (spacing=='0px' and m['tracking']=='normal')) and m['thinking']==compact, m
            for size in [12,15,16,20]:
                page.evaluate('(size)=>document.documentElement.style.setProperty("--app-chat-font-size",`${size}px`)',size)
                m=metrics(); assert all(m[k]==f'{size}px' for k in ['chat','user','composer']),m
                assert abs(float(m['line'][:-2])-size*1.6)<0.1 and m['thinking']==compact,m
                assert m['composerHeight'] >= size*1.6+15,m
            data=page.evaluate('''() => [...document.querySelectorAll('.settings-letter-spacing-row')].map(row=>{const r=row.getBoundingClientRect(),s=row.querySelector('input').getBoundingClientRect(),o=row.querySelector('output').getBoundingClientRect();return {r:r.toJSON(),s:s.toJSON(),o:o.toJSON()}})''')
            for row in data:
                assert row['s']['width']>20 and row['o']['right']<=row['r']['right']+1 and row['s']['right']<=row['o']['left']+1,row
            print(f'{theme} {width}px: defaults, per-font CSS, size range, compact text, Settings rows OK')
            count += 1
            page.close()
    print(f'{count} browser fixtures passed (native zoom not exercised)')
    browser.close()

"""Verify computed styles and isolation of the optional ChatGPT preset in Chromium.
Run with python tests/chatgpt-theme.browser.py (Playwright + Chromium required).
The fixture uses production class names/CSS, not a running Tauri app.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
HTML = '''<!doctype html><html data-theme="light" data-theme-variant="default" data-app-font="mono" style="--app-letter-spacing:-.5px"><body>
<main class="app-shell is-connected background-disabled" style="--session-sidebar-width:260px">
<div class="workspace sidebar-visible">
<aside class="session-sidebar"><div class="sidebar-titlebar"><div class="sidebar-brand"><strong>Molten Forge</strong></div></div><nav class="session-list"><button class="session-row active">Current session</button></nav></aside>
<section class="chat-pane"><header class="chat-header"><div class="chat-heading"><strong>Current session</strong></div></header>
<div class="transcript-frame"><div class="transcript"><div class="transcript-content">
<div class="message user"><div class="user-bubble">Inspect the project</div></div>
<div class="message assistant"><div class="markdown-body"><p>I will inspect the current configuration.</p></div></div>
<div class="compact-activity-block"><div class="compact-activity-row"><div class="tool done"><button class="tool-header activity-header">Read · Inspecting project configuration</button></div></div></div>
</div></div></div>
<div class="composer-dock"><div class="composer-wrap"><div class="composer-surface-slot"><form class="composer"><textarea>Continue inspecting the project</textarea><div class="composer-actions"><div class="composer-right-actions"><button class="primary send-button">↑</button></div></div></form></div></div></div>
</section></div></main></body></html>'''

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1200, 'height': 780})
    page.set_content(HTML)
    page.add_style_tag(content=CSS)
    def read(theme, variant):
        page.evaluate('''([theme, variant]) => {document.documentElement.dataset.theme=theme;document.documentElement.dataset.themeVariant=variant}''', [theme, variant])
        page.wait_for_timeout(180)  # Wait for existing button color transitions.
        return page.evaluate('''() => Object.fromEntries(['body','.chat-pane','.session-sidebar','.session-row','.user-bubble','.composer','.send-button','.compact-activity-block'].map(selector => {
          const c=getComputedStyle(document.querySelector(selector));return [selector,{bg:c.backgroundColor,radius:c.borderTopLeftRadius,font:c.fontFamily,spacing:c.letterSpacing,color:c.color,shadow:c.boxShadow}];
        }))''')
    original_light=read('light','default')
    original_dark=read('dark','default')
    chat=read('light','chatgpt')
    assert chat['.chat-pane']['bg']=='rgb(253, 253, 253)', chat
    assert chat['.user-bubble']['bg']=='rgb(231, 243, 255)', chat
    assert chat['.composer']['bg']=='rgb(255, 255, 255)', chat
    assert chat['.send-button']['bg']=='rgb(40, 100, 196)', chat
    assert chat['.session-row']['bg']=='rgb(237, 237, 237)', chat
    for selector in original_light:
        for prop in ['radius', 'font', 'spacing', 'shadow']:
            assert chat[selector][prop]==original_light[selector][prop], (selector, prop, chat[selector], original_light[selector])
    chat_dark=read('dark','chatgpt')
    for selector, color in {'.chat-pane':'rgb(33, 33, 33)', '.session-sidebar':'rgb(24, 24, 24)', '.composer':'rgb(48, 48, 48)', '.user-bubble':'rgb(48, 48, 48)', '.send-button':'rgb(255, 255, 255)'}.items():
        assert chat_dark[selector]['bg']==color, (selector,chat_dark[selector])
    assert chat_dark['.send-button']['color']=='rgb(13, 13, 13)', chat_dark
    for selector in original_dark:
        for prop in ['radius', 'font', 'spacing', 'shadow']:
            assert chat_dark[selector][prop]==original_dark[selector][prop], (selector, prop, chat_dark[selector], original_dark[selector])
    read('light','chatgpt')
    # The lifted header has no own border: the pane's upper edge is the
    # single horizontal divider. Check both the chat and Settings workspace.
    def divider(selector, header):
        return page.evaluate("""([selector,header]) => {
          const pane=document.querySelector(selector), title=document.querySelector(header);
          const c=getComputedStyle(pane), h=getComputedStyle(title);
          return {width:c.borderTopWidth,style:c.borderTopStyle,color:c.borderTopColor,
            headerWidth:h.borderBottomWidth, gap:pane.getBoundingClientRect().top-title.getBoundingClientRect().bottom};
        }""", [selector,header])
    chat_divider=divider('.chat-pane','.chat-header')
    assert chat_divider=={'width':'1px','style':'solid','color':'rgb(217, 217, 217)','headerWidth':'0px','gap':0},chat_divider
    page.locator('.app-shell').evaluate("""e => {e.insertAdjacentHTML('beforeend','<div class="settings-workspace"><aside class="settings-sidebar"></aside><section class="settings-main"><header class="settings-main-titlebar">General</header></section></div>')}""")
    settings_divider=divider('.settings-main','.settings-main-titlebar')
    assert settings_divider==chat_divider,settings_divider
    page.locator('.settings-workspace').evaluate('e=>e.remove()')
    # Theme switching must never override a selected face or tracking.
    for font, face in [('mono','JetBrains Mono'),('sans','IBM Plex Sans'),('miracode','Miracode'),('system','system-ui')]:
        page.evaluate('''font => {document.documentElement.dataset.appFont=font;document.documentElement.style.setProperty('--app-letter-spacing','.3px');}''', font)
        for theme, variant in [('light','chatgpt'),('dark','chatgpt'),('dark','default'),('light','default')]:
            computed=read(theme,variant)
            assert face in computed['body']['font'] and computed['body']['spacing']=='0.3px', computed
    page.evaluate('''() => {document.documentElement.dataset.appFont='mono';document.documentElement.style.setProperty('--app-letter-spacing','-.5px');}''')
    assert read('dark','default')==original_dark
    assert read('light','default')==original_light
    # Wallpaper overlays and glass use the same CSS path for all palettes.
    def effects(theme, variant, visible, opacity, blur):
        return page.evaluate('''([theme,variant,visible,opacity,blur]) => {
          const root=document.documentElement; root.dataset.theme=theme;root.dataset.themeVariant=variant;
          const shell=document.querySelector('.app-shell');
          shell.classList.toggle('background-enabled',visible);shell.classList.toggle('background-disabled',!visible);
          shell.classList.toggle('surface-blur-enabled',blur>0);
          shell.style.setProperty('--mf-wallpaper-overlay-opacity',opacity);
          shell.style.setProperty('--mf-surface-blur',blur+'px');
          shell.style.setProperty('--app-background-image','linear-gradient(red,blue)');
          const wallpaper=getComputedStyle(shell,'::after');
          return {wallpaper:wallpaper.content,opacity:wallpaper.opacity,image:wallpaper.backgroundImage,
            surfaces:Object.fromEntries(['.chat-pane','.session-sidebar','.chat-header','.composer','.compact-activity-block'].map(sel=>{
              const c=getComputedStyle(document.querySelector(sel));return [sel,{background:c.backgroundColor,filter:c.backdropFilter,border:c.borderTopColor,width:c.borderTopWidth}];}))};
        }''', [theme,variant,visible,opacity,blur])
    for theme, variant in [('light','default'),('light','chatgpt'),('dark','default'),('dark','chatgpt')]:
        off=effects(theme,variant,False,.2,0); assert off['wallpaper']=='none',off
        for opacity in [0,.1,.25]:
            on=effects(theme,variant,True,opacity,0)
            assert float(on['opacity'])==opacity and on['image']!='none',on
        glass=effects(theme,variant,True,.1,15)
        assert float(glass['opacity'])==.2,glass
        for sel in ['.session-sidebar','.chat-header','.composer','.compact-activity-block']:
            assert glass['surfaces'][sel]['filter']=='blur(15px)',glass
            assert 'rgba(' in glass['surfaces'][sel]['background'] or ' / ' in glass['surfaces'][sel]['background'],glass
        assert 'rgba(' in glass['surfaces']['.chat-pane']['background'] or ' / ' in glass['surfaces']['.chat-pane']['background'],glass
        if variant=='chatgpt':
            for state in [off,on,glass]:
                assert state['surfaces']['.chat-pane']['width']=='1px' and state['surfaces']['.chat-pane']['border']==('rgb(217, 217, 217)' if theme=='light' else 'rgb(65, 65, 65)'),state
    browser.close()
print('PASS: ChatGPT palette, shared geometry, independent fonts/tracking, wallpaper/blur and reversible switching')

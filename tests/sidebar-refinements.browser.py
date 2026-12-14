"""Production CSS layout checks; does not launch React or the Pi runtime."""
import shutil
from pathlib import Path
from playwright.sync_api import sync_playwright

css = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
html = '''<html><body><div style="width:290px; margin:20px"><div class="project-session-heading current has-incognito" id="project">
<button class="project-session-activate" disabled><span class="project-session-name">A long project title</span></button>
<button class="project-session-explorer icon-button tiny">F</button><button class="project-session-incognito icon-button tiny">I</button><button class="project-session-new icon-button tiny">+</button><span class="project-session-current-indicator"></span></div>
<div class="project-session-pagination"><button class="project-session-show-more">Show 5 more (18)</button><span class="project-session-less-actions"><button class="icon-button tiny">↑</button><button class="project-session-show-more">Show less</button></span></div></div>
<div class="session-actions-popup" style="top:140px;left:20px"><button>Rename</button><button>Open folder</button><button>Delete</button></div>
<div class="chat-heading" style="width:300px;margin:20px"><strong class="session-header-name"><button type="button">A particularly long conversation title without any truncation elsewhere</button></strong></div></body></html>'''
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1024, 'height': 700})
    for theme in ('dark', 'light'):
        page.set_content(html)
        page.add_style_tag(content=css)
        page.evaluate('(t) => document.documentElement.dataset.theme=t', theme)
        page.mouse.move(900,600)
        page.wait_for_timeout(180)
        buttons = [page.locator('.project-session-'+cls) for cls in ('explorer','incognito','new')]
        status = page.locator('.project-session-current-indicator')
        assert status.evaluate('(e)=>getComputedStyle(e).visibility') == 'visible'
        for b in buttons: assert b.evaluate('(e)=>getComputedStyle(e).opacity') == '0'
        page.locator('#project').hover()
        page.wait_for_timeout(180)
        assert status.evaluate('(e)=>getComputedStyle(e).visibility') == 'hidden'
        for b in buttons: assert b.evaluate('(e)=>getComputedStyle(e).opacity') == '1'
        bounds = [b.bounding_box() for b in buttons]
        assert bounds[0]['x'] < bounds[1]['x'] < bounds[2]['x']
        for left,right in zip(bounds,bounds[1:]): assert left['x']+left['width'] <= right['x']+1, bounds
        assert page.locator('.session-actions-popup button').nth(1).evaluate('(e)=>getComputedStyle(e).whiteSpace') == 'nowrap'
        assert page.locator('.session-header-name button').evaluate('(e)=>getComputedStyle(e).textOverflow') == 'ellipsis'
        # Simulate the DOM states rendered by SessionSidebarRow before, during
        # and after opening a saved conversation, keeping the pointer stationary.
        page.set_content("""<div style="width:290px;margin:20px"><div class="session-row-host">
          <button class="session-row project-session-row"><span class="session-title">Destination conversation</span><span class="session-date">25 Nov</span></button>
          <button class="session-row-menu-trigger icon-button tiny" aria-label="Actions">...</button>
        </div></div>""")
        page.add_style_tag(content=css)
        page.evaluate('(t) => document.documentElement.dataset.theme=t', theme)
        page.locator('.session-title').hover()
        trigger = page.locator('.session-row-menu-trigger')
        date = page.locator('.session-date')
        def shown(element):
            return element.evaluate("e => getComputedStyle(e).visibility === 'visible' && Number(getComputedStyle(e).opacity) > 0")
        assert shown(trigger) and not shown(date)
        page.evaluate("""() => {
          document.querySelector('.session-date').outerHTML = '<svg class="session-working-spinner" width="14" height="14" aria-label="Loading conversation"></svg>';
          document.querySelector('.session-row-menu-trigger').disabled = true;
        }""")
        spinner = page.locator('.session-working-spinner')
        assert shown(spinner) and not shown(trigger) and date.count() == 0
        page.evaluate("""() => {
          document.querySelector('.session-working-spinner').outerHTML = '<span class="session-date">25 Nov</span>';
          document.querySelector('.session-row-menu-trigger').disabled = false;
        }""")
        assert shown(trigger) and not shown(date) and spinner.count() == 0
        page.mouse.move(900, 600)
        assert shown(date) and not shown(trigger)
    browser.close()
print('Sidebar and title CSS checks passed in both themes.')

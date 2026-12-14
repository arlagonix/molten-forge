"""Check Skills pane alignment and actionable button contrast with production CSS."""
from pathlib import Path
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
HTML = '''<!doctype html><html data-theme="dark"><body>
<div class="pi-skills-workspace" style="width:100%;height:100%;--settings-sidebar-width:260px">
  <aside class="pi-skills-list-pane">
    <div class="pi-skills-search-header"><div class="pi-skills-search-box"><input placeholder="Search skills"><button aria-label="Clear search">×</button></div></div>
    <div class="pi-skills-list-scroll"><button class="pi-skills-list-item active">Skill one</button></div>
    <footer class="pi-skills-list-footer"><button aria-label="Open global skills folder">□</button><button aria-label="Reload skills">↻</button></footer>
  </aside>
  <div class="pi-skill-detail-pane"><header class="pi-skill-detail-header"><h2>Example skill</h2></header>
    <div class="pi-skill-detail-scroll"><div class="pi-skill-detail-fields">
      <div class="pi-skill-field"><span class="pi-skill-field-label">Description</span><div class="pi-skill-description">Some description.</div><button class="pi-skill-text-button pi-skill-description-toggle">Show more</button></div>
      <div class="pi-skill-field"><span class="pi-skill-field-label">Location</span><div class="pi-skill-location-row"><div class="pi-skill-readonly-field pi-skill-location">Example/SKILL.md</div><button class="pi-skill-icon-button" aria-label="Open skill folder">□</button></div></div>
      <div class="pi-skill-field"><div class="pi-skill-preview-title"><span class="pi-skill-field-label">SKILL.md</span><button class="pi-skill-text-button">View skill</button></div><div class="pi-skill-editor-frame">Example content</div></div>
      <div class="pi-skill-field"><span class="pi-skill-field-label">Folder structure</span><pre class="pi-skill-folder-tree">example/\n└── SKILL.md</pre></div>
    </div></div>
  </div>
</div></body></html>'''

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox', '--disable-features=OverlayScrollbar'])
    page = browser.new_page(viewport={'width': 1150, 'height': 540})
    page.set_content(HTML)
    page.add_style_tag(content=CSS)
    cases = 0
    for theme in ('dark', 'light'):
        page.evaluate('theme=>document.documentElement.dataset.theme=theme', theme)
        for width in (1150, 710):
            page.set_viewport_size({'width': width, 'height': 540})
            for overflow in (False, True):
                page.locator('.pi-skill-editor-frame').evaluate('(el, overflow) => { el.style.height=overflow?"900px":"1px"; el.style.minHeight="0"; }', overflow)
                lefts = page.evaluate('''() => {
                  const heading = document.querySelector('.pi-skill-detail-header h2');
                  const label = document.querySelector('.pi-skill-field-label');
                  return [heading.getBoundingClientRect().left+parseFloat(getComputedStyle(heading).paddingLeft),label.getBoundingClientRect().left];
                }''')
                assert abs(lefts[0]-lefts[1]) < 1, (theme, width, overflow, lefts)
                cases += 1
        page.set_viewport_size({'width': 1150, 'height': 1000})
        page.locator('.pi-skill-editor-frame').evaluate('el=>{el.style.height="1px";el.style.minHeight="0"}')
        for selector in ('.pi-skills-list-footer button:first-child', '.pi-skills-list-footer button:last-child', '.pi-skills-search-box button', '.pi-skill-icon-button', '.pi-skill-description-toggle', '.pi-skill-preview-title button'):
            target = page.locator(selector)
            page.mouse.move(0, 0)
            page.wait_for_timeout(180)
            idle = target.evaluate('el=>getComputedStyle(el).backgroundColor')
            bounds = target.bounding_box()
            target.hover()
            page.wait_for_timeout(180)
            hovered = target.evaluate('el=>getComputedStyle(el).backgroundColor')
            assert idle != hovered, (theme, selector, idle, hovered)
            assert target.bounding_box() == bounds, (theme, selector, 'hover moved button')
            page.mouse.move(0, 0)
            # Keyboard focus should visibly distinguish the control, without changing its geometry.
            page.keyboard.press('Tab')
            target.focus()
            assert target.evaluate('el=>getComputedStyle(el).outlineStyle') != 'none', (theme, selector, 'missing focus ring')
            cases += 1
    browser.close()
    print(f'{cases} Skills layout/hover checks passed')

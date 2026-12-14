"""Keep dark user bubbles unchanged and light bubbles pale and readable.

The palette change intentionally excludes wallpaper pane tints and blur.
"""
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
css = (ROOT / 'src/styles.css').read_text(encoding='utf-8')
html = '''<!doctype html><html data-theme="dark"><body>
<div class="user-bubble">Existing user message</div>
<div class="tool">Tool content</div>
</body></html>'''

with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True, executable_path='/usr/bin/chromium', args=['--no-sandbox'])
    page = browser.new_page()
    page.set_content(html)
    page.add_style_tag(content=css)
    for theme in ('dark', 'light'):
        page.evaluate('(theme) => document.documentElement.dataset.theme = theme', theme)
        values = page.evaluate('''() => {
          const bubble = getComputedStyle(document.querySelector('.user-bubble'));
          const tool = getComputedStyle(document.querySelector('.tool'));
          const canvas = document.createElement('canvas');
          canvas.width = canvas.height = 1;
          const ctx = canvas.getContext('2d');
          const luminance = (color, base) => {
            ctx.clearRect(0, 0, 1, 1);
            ctx.fillStyle = base;
            ctx.fillRect(0, 0, 1, 1);
            ctx.fillStyle = color;
            ctx.fillRect(0, 0, 1, 1);
            const [r, g, b] = [...ctx.getImageData(0, 0, 1, 1).data].slice(0, 3).map(x => {
              x /= 255;
              return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
            });
            return .2126 * r + .7152 * g + .0722 * b;
          };
          return {bubble: bubble.backgroundColor, text: bubble.color, tool: tool.backgroundColor,
            backgroundLuminance: luminance(bubble.backgroundColor, '#ffffff'),
            foregroundLuminance: luminance(bubble.color, '#ffffff'),
            blur: bubble.backdropFilter || bubble.webkitBackdropFilter || 'none'};
        }''')
        assert values['blur'] == 'none', f'User message backdrop blur in {theme}: {values}'
        assert values['bubble'] != values['tool'], f'User bubble wrongly shares generic card/tool fill in {theme}: {values}'
        if values['bubble'].startswith('rgba('):
            alpha = float(values['bubble'].split(',')[-1].strip(' )'))
        else:
            assert values['bubble'].startswith('oklch(') and '/' in values['bubble'], (
                f'Original user message alpha lost in {theme}: {values}'
            )
            alpha = float(values['bubble'].rsplit('/', 1)[-1].strip(' )'))
        expected = .64 if theme == 'dark' else .90
        assert abs(alpha - expected) < .005, f'{theme} original user message opacity lost: {values}'
        if theme == 'dark':
            assert values['bubble'].startswith('rgba(52, 55, 59,'), f'Dark user message gray hue changed: {values}'
            assert values['text'] == 'rgb(226, 227, 228)', f'Dark user message text changed: {values}'
        else:
            assert values['backgroundLuminance'] > .5, f'Light bubble must be pale: {values}'
            assert (values['backgroundLuminance'] + .05) / (values['foregroundLuminance'] + .05) >= 4.5, f'Light bubble contrast too low: {values}'
        print(f'{theme}: background {values["bubble"]}, text {values["text"]}, blur none')
    browser.close()
print('PASS: dark palette preserved and light bubble readable')

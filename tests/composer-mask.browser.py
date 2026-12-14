"""Pixel regression: edge fade stays in the clipped transcript, never under composer.

Run: python tests/composer-mask.browser.py
Requires Playwright + Chromium + Pillow. Uses the production CSS.
"""
from io import BytesIO
from pathlib import Path
from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

CSS = (Path(__file__).resolve().parents[1] / "src/styles.css").read_text(encoding="utf-8")
HTML = """<!doctype html><html data-theme="dark"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>
<main class="app-shell is-connected background-enabled" style="--mf-wallpaper-overlay-opacity:.10">
 <div class="workspace sidebar-hidden"><section class="chat-pane" style="--chat-width:760px">
  <header class="chat-header">Molten Forge</header>
  <div class="transcript-frame"><div class="transcript"><div class="transcript-content">
    <div style="height:500px">Previously read conversation content</div>
    <div id="last" style="margin-left:0;color:white;font:700 20px monospace;white-space:nowrap">THIS TRANSCRIPT FADES OUT BEFORE THE COMPOSER</div>
  </div></div></div>
  <div class="composer-dock"><footer class="composer-wrap"><form class="composer" style="height:105px"><textarea>Message Pi</textarea><div class="composer-actions">Send</div></form></footer></div>
 </section></div>
</main></body></html>"""


def crop_image(page, rect):
    img = Image.open(BytesIO(page.screenshot())).convert("RGB")
    return img.crop(tuple(int(rect[k]) for k in ("left", "top", "right", "bottom")))


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(headless=True, executable_path="/usr/bin/chromium", args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1200, "height": 640}, device_scale_factor=1)
    page.set_content(HTML)
    page.add_style_tag(content=CSS)
    info = page.evaluate("""() => {
      const frame = document.querySelector('.transcript-frame');
      const transcript = document.querySelector('.transcript');
      const composer = document.querySelector('.composer-wrap');
      const text = document.querySelector('#last');
      // Put the message across the bottom 20px edge fade, as during scrolling.
      transcript.scrollTop += text.getBoundingClientRect().top - frame.getBoundingClientRect().bottom + 11;
      return {mask: getComputedStyle(frame).maskImage,
        text: text.getBoundingClientRect().toJSON(),
        frame: frame.getBoundingClientRect().toJSON(),
        composer: composer.getBoundingClientRect().toJSON()};
    }""")
    assert abs(info["frame"]["bottom"] - info["composer"]["top"]) <= 1, info
    assert "linear-gradient" in info["mask"], info
    assert info["frame"]["bottom"] - 20 <= info["text"]["top"] < info["frame"]["bottom"], info
    rect = {"left": info["text"]["left"], "right": info["text"]["left"] + 470,
            "top": info["frame"]["bottom"] - 20, "bottom": info["frame"]["bottom"]}
    masked = crop_image(page, rect)
    page.evaluate("""() => { const t=document.querySelector('.transcript-frame');
       t.style.webkitMaskImage='none'; t.style.maskImage='none'; }""")
    unmasked = crop_image(page, rect)
    differing = sum(1 for px in ImageChops.difference(masked, unmasked).get_flattened_data() if max(px) > 15)
    assert differing > 40, f"20px edge fade had no visible effect ({differing} differing pixels)"

    # Even if WebView2 stops painting the mask, the transcript must not exist
    # beneath the dock. Change its background and compare that dock region.
    dock_rect = {"left": info["frame"]["left"] + 30,
                 "right": info["frame"]["left"] + 120,
                 "top": info["composer"]["top"] + 10,
                 "bottom": info["composer"]["top"] + 24}
    page.evaluate("document.querySelector('.transcript-content').style.background = 'red'")
    red = crop_image(page, dock_rect)
    page.evaluate("document.querySelector('.transcript-content').style.background = 'blue'")
    blue = crop_image(page, dock_rect)
    assert ImageChops.difference(red, blue).getbbox() is None, "Transcript leaked below the dock when the mask disappeared"
    # Repeat after a live theme switch, without rebuilding the dock DOM.
    page.evaluate("""() => {
      document.documentElement.dataset.theme = 'light';
      const frame = document.querySelector('.transcript-frame');
      frame.style.webkitMaskImage = '';
      frame.style.maskImage = '';
      document.querySelector('.transcript-content').style.background = '';
      document.querySelector('#last').style.color = '#000';
    }""")
    light_masked = crop_image(page, rect)
    page.evaluate("document.querySelector('.transcript-frame').style.maskImage = 'none'")
    light_unmasked = crop_image(page, rect)
    light_differing = sum(1 for px in ImageChops.difference(light_masked, light_unmasked).get_flattened_data() if max(px) > 15)
    assert light_differing > 40, f"Edge fade disappeared after theme switch ({light_differing} differing pixels)"
    print(f"Composer edge fade/no-underlap regression: PASS (dark {differing}, light {light_differing} faded pixels)")
    browser.close()

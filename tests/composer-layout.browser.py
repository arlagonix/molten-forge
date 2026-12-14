"""Optional real-browser regression checks for the floating composer layout.

Run: python tests/composer-layout.browser.py
Requires Python Playwright, Chromium and the project's TypeScript compiler.
Uses the production stylesheet and compiled production clearance helpers; no
React or Tauri runtime is replaced or mocked in the release build.
"""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "src/styles.css").read_text(encoding="utf-8")
HTML = '''<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body>
<section class="chat-pane" style="position:relative;height:var(--pane-height);width:100%;overflow:hidden">
  <div class="transcript-frame">
    <section class="transcript"><div class="transcript-content" style="margin:0 auto"><div style="height:1450px">Earlier messages</div>
      <article id="last" style="height:48px">Last assistant message — must be readable</article>
    </div></section>
  </div>
  <div class="composer-dock">
  <footer class="composer-wrap">
    <div class="extension-status" style="height:120px">Extension status</div>
    <div class="extension-widgets above-editor"><div class="extension-widget" style="height:170px">Large widget</div></div>
    <div class="composer-queue"><div class="composer-queue-header"><span>Queued messages</span></div>
      <div class="composer-queue-items">''' + '<div class="composer-queue-item">Queued item</div>' * 8 + '''</div></div>
    <div class="composer-surface-slot"><div class="scroll-to-bottom-anchor"><button class="scroll-to-bottom-button">↓</button></div>
    <form class="composer"><div class="composer-attachments" style="height:85px">Attachment previews</div>
      <textarea rows="1">''' + ('Text\n' * 40) + '''</textarea>
      <div class="composer-actions"><div class="composer-left-actions">Add</div>
        <div class="composer-right-actions">Model selector • Send</div></div>
    </form></div>
    <div class="extension-widgets below-editor"><div class="extension-widget" style="height:180px">Bottom widget</div></div>
  </footer></div>
</section></body></html>'''


def production_helpers():
    with tempfile.TemporaryDirectory() as temp:
        type_roots = Path(temp) / "types"
        type_roots.mkdir()
        subprocess.run(
            ["tsc", "--target", "ES2022", "--module", "ES2022", "--skipLibCheck",
             "--typeRoots", str(type_roots), "--outDir", temp, "src/core/message-queue.ts"],
            cwd=ROOT, check=True, capture_output=True, text=True,
        )
        return (Path(temp) / "message-queue.js").read_text(encoding="utf-8")


def assert_geometry(page, pane_height, *, has_extras=True, width=1200):
    page.set_viewport_size({"width": width, "height": pane_height + 60})
    result = page.evaluate('''([height, extras]) => {
      const pane = document.querySelector('.chat-pane');
      pane.style.setProperty('--pane-height', height + 'px');
      if (!extras) {
        for (const selector of ['.extension-status', '.extension-widgets', '.composer-queue', '.composer-attachments']) {
          for (const element of document.querySelectorAll(selector)) element.remove();
        }
      }
      const textarea = document.querySelector('.composer textarea');
      const computed = getComputedStyle(textarea);
      textarea.style.height = 'auto';
      const limit = window.composerLayoutHelpers.textareaHeightLimit(
        pane.clientHeight, parseFloat(computed.lineHeight) || 24,
        parseFloat(computed.paddingTop) || 0, parseFloat(computed.paddingBottom) || 0,
      );
      textarea.style.height = Math.min(textarea.scrollHeight, limit) + 'px';
      const wrap = document.querySelector('.composer-wrap');
      const transcript = document.querySelector('.transcript');
      transcript.scrollTop = transcript.scrollHeight;
      const last = document.getElementById('last');
      return {
        visibleChat: wrap.getBoundingClientRect().top - transcript.getBoundingClientRect().top,
        lastBottom: last.getBoundingClientRect().bottom,
        composerTop: wrap.getBoundingClientRect().top,
        surfaceTop: wrap.querySelector('.extension-status, .extension-widgets, .composer-queue, .composer')?.getBoundingClientRect().top,
        frameBottom: document.querySelector('.transcript-frame').getBoundingClientRect().bottom,
        transcriptBottom: transcript.getBoundingClientRect().bottom,
        maskImage: getComputedStyle(document.querySelector('.transcript-frame')).maskImage,
        textareaHeight: textarea.getBoundingClientRect().height,
        textareaMax: getComputedStyle(textarea).maxHeight,
        textareaOverflow: getComputedStyle(textarea).overflowY,
        textareaScrollable: textarea.scrollHeight > textarea.clientHeight,
        arrowGap: document.querySelector('.composer').getBoundingClientRect().top - document.querySelector('.scroll-to-bottom-button').getBoundingClientRect().bottom,
        queueHeight: document.querySelector('.composer-queue')?.getBoundingClientRect().height,
        queueScrollable: (() => { const items = document.querySelector('.composer-queue-items'); return items && items.scrollHeight > items.clientHeight; })(),
        widgetsScrollable: [...document.querySelectorAll('.extension-widgets')].some(el => el.scrollHeight > el.clientHeight),
      };
    }''', [pane_height, has_extras])
    print(f"{width}×{pane_height}px, extras={has_extras}: {result}")
    assert result["visibleChat"] >= min(160, pane_height * .33) - 3, "Composer obscures the chat viewport"
    assert abs(result["arrowGap"] - 16) <= 1.1, "Scroll-to-bottom arrow detached from composer dock"
    assert abs(result["transcriptBottom"] - result["composerTop"]) < 2, "Transcript overlaps the composer dock"
    assert abs(result["frameBottom"] - result["composerTop"]) < 2, "Mask frame detached from composer dock"
    assert result["lastBottom"] <= result["composerTop"] - 47, "Last message lacks clearance above the edge fade"
    assert abs(result["surfaceTop"] - result["composerTop"]) < 1.1, "Invisible gap between fade horizon and first composer surface"
    assert result["maskImage"].startswith("linear-gradient("), "Transcript edge fade not applied"
    assert "--composer-fade-inset" not in result["maskImage"], "Edge fade must not require a measured offset"
    assert result["textareaMax"] == "none", "CSS overrides JS textarea height limit"
    assert result["textareaOverflow"] == "auto", "Flex-shrunk textarea cannot scroll internally"
    assert result["textareaHeight"] >= 42, "Composer textarea became unusably short"
    if has_extras:
        assert result["queueHeight"] >= 50, "Queued messages collapsed out of view"
        assert result["queueScrollable"] and result["widgetsScrollable"], "Supplementary panels lack internal scroll"


def main():
    source = production_helpers()
    browser_path = os.environ.get("CHROMIUM_EXECUTABLE") or shutil.which("chromium") or shutil.which("chrome")
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=browser_path, headless=True, args=["--no-sandbox"])
        page = browser.new_page()
        for theme in ("dark", "light"):
            for has_extras in (False, True):
                page.set_content(HTML)
                page.evaluate("theme => document.documentElement.dataset.theme = theme", theme)
                page.add_style_tag(content=CSS)
                page.evaluate('''async (code) => {
                  const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
                  try { window.composerLayoutHelpers = await import(url); }
                  finally { URL.revokeObjectURL(url); }
                }''', source)
                # Resize the same mounted DOM (no reload) to catch stale geometry.
                for width, height in ((1200, 800), (1200, 520), (820, 360), (1200, 800)):
                    assert_geometry(page, height, has_extras=has_extras, width=width)
        # An idle draft should initially have one line but still grow with input.
        textarea_sizes = page.evaluate('''() => {
          const textarea = document.querySelector('.composer textarea');
          textarea.value = '';
          textarea.style.height = 'auto';
          textarea.style.height = textarea.scrollHeight + 'px';
          const compact = textarea.getBoundingClientRect().height;
          textarea.value = 'one\\ntwo\\nthree';
          textarea.style.height = 'auto';
          textarea.style.height = textarea.scrollHeight + 'px';
          return { compact, expanded: textarea.getBoundingClientRect().height };
        }''')
        assert textarea_sizes["compact"] < 60, f"Composer is not a single row: {textarea_sizes}"
        assert textarea_sizes["expanded"] > textarea_sizes["compact"], "Composer did not grow for multiline input"
        # Empty/history states retain the original appearance (no fading of welcome/loading).
        page.evaluate("document.querySelector('.transcript-frame').classList.add('transcript-frame-empty')")
        assert page.evaluate("getComputedStyle(document.querySelector('.transcript-frame')).maskImage") == "none"
        page.evaluate("document.querySelector('.transcript-frame').classList.replace('transcript-frame-empty', 'transcript-frame-history-loading')")
        assert page.evaluate("getComputedStyle(document.querySelector('.transcript-frame')).maskImage") == "none"
        browser.close()
    print("Chromium composer geometry: PASS")


if __name__ == "__main__":
    main()

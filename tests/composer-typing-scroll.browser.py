"""Production CSS + core scroll helper: composer typing must not dislodge the reader.

Run: python tests/composer-typing-scroll.browser.py
Optional tooling: Python Playwright, Chromium, TypeScript compiler.
"""
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
CSS = (ROOT / "src/styles.css").read_text(encoding="utf-8")
HTML = '''<!doctype html><html data-theme="dark"><head><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;height:100vh;overflow:hidden"><div class="app-shell is-connected">
<div class="workspace sidebar-hidden"><section class="chat-pane" style="--chat-width:900px">
<header class="chat-header"></header>
<div class="transcript-frame"><section class="transcript">
<div class="transcript-content"><div style="height:2800px">Earlier conversation</div>
<div id="last" style="height:55px">Last message</div></div></section></div>
<div class="composer-dock"><footer class="composer-wrap"><div class="composer-surface-slot">
<form class="composer"><textarea rows="1" placeholder="Message Pi or type /command…"></textarea>
<textarea class="composer-measure" rows="1" readonly tabindex="-1" aria-hidden="true" inert></textarea>
<div class="composer-actions"><div class="composer-left-actions">Steer</div><div class="composer-right-actions">Send</div></div>
</form></div></footer></div></section></div></div></body></html>'''


def compile_scroll_helper():
    with tempfile.TemporaryDirectory() as tmp:
        type_roots = Path(tmp) / "types"
        type_roots.mkdir()
        subprocess.run([
            "tsc", "--target", "ES2022", "--module", "ES2022", "--skipLibCheck",
            "--typeRoots", str(type_roots), "--outDir", tmp, "src/core/chat-autoscroll.ts", "src/core/message-queue.ts",
        ], check=True, cwd=ROOT, capture_output=True, text=True)
        return [(Path(tmp) / name).read_text(encoding="utf-8") for name in ("chat-autoscroll.js", "message-queue.js")]


def check_case(page, theme, width, compiled_helper, blur=False):
    page.set_viewport_size({"width": width, "height": 720})
    page.set_content(HTML)
    page.evaluate('''async codes => {
      const modules = [];
      for (const code of codes) {
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        try { modules.push(await import(url)); }
        finally { URL.revokeObjectURL(url); }
      }
      window.composerTypingHelpers = Object.assign({}, ...modules);
    }''', compiled_helper)
    page.add_style_tag(content=CSS)
    page.evaluate("theme => document.documentElement.dataset.theme = theme", theme)
    page.evaluate("""blur => {
      document.documentElement.dataset.appFont = 'mono';
      const shell = document.querySelector('.app-shell');
      shell.classList.toggle('surface-blur-enabled', blur);
      shell.style.setProperty('--mf-surface-blur', blur ? '10px' : '0px');
    }""", blur)
    page.evaluate('''() => {
        const textarea = document.querySelector('textarea');
        const measure = document.querySelector('.composer-measure');
        const transcript = document.querySelector('.transcript');
        window.metrics = () => ({
            top: transcript.scrollTop,
            bottomGap: transcript.scrollHeight - transcript.scrollTop - transcript.clientHeight,
            viewportHeight: transcript.clientHeight,
            textareaHeight: textarea.clientHeight,
        });
        window.resizeDraft = value => {
            textarea.value = value;
            window.resizeCalls = 0;
            window.composerTypingHelpers.resizeComposerTextarea(textarea, resize => {
                window.resizeCalls++;
                const target = window.composerTypingHelpers.targetAfterComposerResize(
                    () => ({scrollTop: transcript.scrollTop, scrollHeight: transcript.scrollHeight, clientHeight: transcript.clientHeight}),
                    resize
                );
                if (target !== null) transcript.scrollTop = target;
            }, measure);
        };
        window.editorMutations = 0;
        const observer = new MutationObserver(records => {
            window.editorMutations += records.length;
        });
        observer.observe(textarea.parentElement, {childList: true});
        textarea.addEventListener("input", () => window.resizeDraft(textarea.value));
    }''')
    page.evaluate("document.querySelector('.transcript').scrollTop = document.querySelector('.transcript').scrollHeight")
    initial = page.evaluate('metrics()')
    assert initial['bottomGap'] <= 1, (theme, width, initial)
    page.evaluate("window.resizeDraft('short')")
    short = page.evaluate('metrics()')
    assert short['bottomGap'] <= 1, (theme, width, short)

    # Input wraps to many lines; previously this produced an upward visual jump.
    page.evaluate("window.resizeDraft('long draft '.repeat(160))")
    expanded = page.evaluate('metrics()')
    assert expanded['textareaHeight'] > short['textareaHeight'] + 30, (theme, width, short, expanded)
    assert expanded['viewportHeight'] < short['viewportHeight'] - 30, (theme, width, short, expanded)
    assert expanded['bottomGap'] <= 1, (theme, width, expanded)

    # Real input events, including deletion, must not call the scroll
    # controller or move the transcript when the editor's height is stable.
    # Cover explicit newlines, soft wraps, and the capped editor.
    editor = page.locator('.composer textarea:not(.composer-measure)')
    for draft in ('first line\nsecond line', 'first\nsecond\nthird', 'long draft ' * 160):
        page.evaluate("draft => window.resizeDraft(draft)", draft)
        stable = page.evaluate('metrics()')
        editor.focus()
        page.evaluate('window.editorMutations = 0')
        editor.press('Control+End')
        for key in ('a', 'b', 'c', 'Backspace', 'Backspace', 'Backspace'):
            editor.press(key)
            assert page.evaluate('window.resizeCalls') == 0, (theme, width, key)
            assert page.evaluate('metrics()') == stable, (theme, width, stable, page.evaluate('metrics()'))
        assert page.evaluate("document.activeElement === document.querySelector('.composer textarea')")
        assert editor.input_value() == draft
        assert page.evaluate('window.editorMutations') == 0, 'Typing must not insert or remove measurement elements'

    # Editing in the middle must not move the caret or blur the editor.
    page.evaluate("window.resizeDraft('alpha omega')")
    editor.focus()
    editor.evaluate("el => el.setSelectionRange(6, 6)")
    page.evaluate('window.editorMutations = 0')
    editor.press('x')
    assert editor.input_value() == 'alpha xomega'
    assert editor.evaluate('el => el.selectionStart === 7 && el.selectionEnd === 7 && document.activeElement === el')
    assert page.evaluate('window.editorMutations') == 0
    assert page.locator('.composer-measure').evaluate('el => getComputedStyle(el).visibility === "hidden" && el.inert')

    # Find a genuinely soft-wrapped two-line draft and type without adding
    # another line. No explicit newlines are needed to reproduce the bug.
    page.evaluate("""() => {
      let draft = 'word ';
      window.resizeDraft(draft);
      const oneLine = metrics().textareaHeight;
      while (metrics().textareaHeight <= oneLine && draft.length < 4000) {
        draft += 'word ';
        window.resizeDraft(draft);
      }
      window.resizeDraft(draft + 'word ');
    }""")
    wrapped = page.evaluate('metrics()')
    assert wrapped['textareaHeight'] > short['textareaHeight']
    editor.press('Control+End')
    for key in ('a', 'b', 'Backspace', 'Backspace'):
        editor.press(key)
        assert page.evaluate('window.resizeCalls') == 0
        assert page.evaluate('metrics()') == wrapped

    # Clearing the draft allows the browser to clamp naturally, no upward write.
    page.evaluate("window.resizeDraft('')")
    contracted = page.evaluate('metrics()')
    assert contracted['bottomGap'] <= 1, (theme, width, contracted)

    # Reader owns a point in the middle: writing must not teleport to the bottom.
    page.evaluate("document.querySelector('.transcript').scrollTop -= 300")
    reader = page.evaluate('metrics()')
    page.evaluate("window.resizeDraft('new content '.repeat(160))")
    after_reader = page.evaluate('metrics()')
    assert abs(after_reader['top'] - reader['top']) <= 1, (theme, width, reader, after_reader)
    assert after_reader['bottomGap'] >= 250, (theme, width, after_reader)
    print(f"PASS theme={theme} width={width} blur={blur}: bottom retained through growth, reader anchor preserved")


def main():
    code = compile_scroll_helper()
    browser_path = os.environ.get("CHROMIUM_EXECUTABLE") or shutil.which("chromium") or shutil.which("chrome")
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=browser_path, headless=True, args=["--no-sandbox"])
        page = browser.new_page()
        for theme in ("dark", "light"):
            for width in (840, 1200):
                for blur in (False, True):
                    check_case(page, theme, width, code, blur)
        browser.close()


if __name__ == "__main__":
    main()

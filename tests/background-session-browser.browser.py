"""Production CSS reader overlay check (not a running React/Tauri integration)."""
from pathlib import Path
import shutil
from playwright.sync_api import sync_playwright

css = (Path(__file__).resolve().parents[1] / 'src/styles.css').read_text(encoding='utf-8')
html = '''<!doctype html><html><body><section class="chat-pane" style="width:700px;height:500px;margin:60px 20px">
<div class="transcript-frame live-transcript-frame"><section class="transcript" id="live"><div class="transcript-content"><div style="height:1500px">Live session</div></div></section></div>
<div class="composer-dock"><footer class="composer-wrap"><form class="composer"><textarea>Draft text</textarea></form></footer></div>
<section class="saved-conversation-browser" hidden style="display:none"><div class="saved-conversation-transcript"><section class="transcript" id="preview"><div class="transcript-content"><div style="height:1500px">Saved history</div></div></section></div><div class="saved-conversation-bar"><div class="saved-conversation-status">Read-only · Saved history</div><div class="saved-conversation-actions"><button id="return">Return to running chat</button><button disabled>Continue here</button></div></div></section>
</section></body></html>'''
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
    page = browser.new_page(viewport={'width': 1000, 'height': 700})
    for theme in ('dark', 'light'):
        page.set_content(html)
        page.add_style_tag(content=css)
        page.evaluate('(theme)=>document.documentElement.dataset.theme=theme',theme)
        page.evaluate('document.querySelector("#live").scrollTop=400')
        before = page.locator('#live').evaluate('(e)=>[e.clientHeight,e.clientWidth,e.scrollTop]')
        assert before[2] == 400, before
        page.evaluate('''() => { const pane=document.querySelector('.chat-pane');pane.classList.add('is-browsing-conversation');pane.querySelector('.live-transcript-frame').inert=true;pane.querySelector('.composer-dock').inert=true;const preview=pane.querySelector('.saved-conversation-browser');preview.hidden=false;preview.style.display='';document.querySelector('#preview').scrollTop=250; }''')
        assert page.locator('#live').evaluate('(e)=>[e.clientHeight,e.clientWidth,e.scrollTop]') == before
        assert page.locator('.live-transcript-frame').evaluate('(e)=>getComputedStyle(e).visibility') == 'hidden'
        assert page.locator('#preview').evaluate('(e)=>e.scrollTop') == 250
        assert page.locator('#return').evaluate('(e)=>{const r=e.getBoundingClientRect();return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)===e;}')
        page.evaluate('''() => {const pane=document.querySelector('.chat-pane');pane.classList.remove('is-browsing-conversation');pane.querySelector('.saved-conversation-browser').style.display='none';pane.querySelector('.live-transcript-frame').inert=false;pane.querySelector('.composer-dock').inert=false;}''')
        assert page.locator('#live').evaluate('(e)=>[e.clientHeight,e.clientWidth,e.scrollTop]') == before
        assert page.locator('textarea').input_value() == 'Draft text'
        print(theme, 'independent reader layout and preserved live scroll: PASS')
    browser.close()

# Execute the production shared viewport controller against real Chromium
# scroll geometry. The fixture supplies DOM-backed virtualizer callbacks;
# this is not a mounted React/Tauri integration test.
import subprocess
import tempfile

root = Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as temp:
    subprocess.run(['tsc', '--strict', '--target', 'ES2022', '--module', 'commonjs',
                    '--lib', 'ES2022,DOM,DOM.Iterable', '--outDir', temp,
                    str(root / 'src/core/transcript-viewport.ts'),
                    str(root / 'src/core/reload-state.ts')], check=True)
    modules = {}
    for name in ('chat-autoscroll', 'reload-state', 'transcript-viewport'):
        modules[name] = (Path(temp) / (name + '.js')).read_text(encoding='utf-8')
    module_script = 'window.mfModules = {};\n' + '\n'.join(
        f'{{ const exports = {{}}; const require = name => window.mfModules[name.replace(/^.\\//, "")];\n{code}\nwindow.mfModules["{name}"] = exports; }}'
        for name, code in modules.items())
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=shutil.which('chromium'), args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1000, 'height': 700})
        for theme in ('dark', 'light'):
            page.set_content(html)
            page.add_style_tag(content=css)
            page.add_script_tag(content=module_script)
            page.evaluate('''theme => {
                document.documentElement.dataset.theme = theme;
                const preview = document.querySelector('.saved-conversation-browser');
                preview.hidden = false; preview.style.display = '';
                const host = document.querySelector('.saved-conversation-transcript');
                const arrow = document.createElement('div'); arrow.className = 'scroll-to-bottom-anchor';
                arrow.innerHTML = '<button class="scroll-to-bottom-button" aria-label="Scroll to bottom">↓</button>';
                host.append(arrow);
            }''', theme)
            result = page.evaluate('''async () => {
                const {captureTranscriptViewportAnchor, restoreTranscriptViewport} = mfModules['transcript-viewport'];
                const {persistSessionViewport, readSessionViewport} = mfModules['reload-state'];
                const {shouldShowScrollToBottomButton, chatDistanceFromBottom} = mfModules['chat-autoscroll'];
                const scroller = document.querySelector('#preview');
                const content = scroller.querySelector('.transcript-content');
                const arrow = document.querySelector('.saved-conversation-transcript > .scroll-to-bottom-anchor');
                const map = new Map();
                const storage = { getItem: k => map.get(k) ?? null, setItem: (k,v) => map.set(k,v), removeItem: k => map.delete(k) };
                function render(extra = 0) {
                    content.innerHTML = Array.from({length: 300}, (_, i) => `<article data-message-id="history-assistant-${i}" style="height:${60 + i % 7 * 4 + (i < 130 ? extra : 0)}px"><p style="margin:0">Message ${i}</p></article>`).join('');
                }
                function restore(snapshot, afterStart) {
                    const rows = [...content.children];
                    return new Promise(resolve => {
                        const cleanup = restoreTranscriptViewport({scrollElement: scroller, restoreViewport: snapshot,
                            turnIndex: rows.findIndex(r => r.dataset.messageId === snapshot.anchor?.messageId), turnCount: rows.length,
                            scrollToIndex: (i, options) => rows[i].scrollIntoView({block: options.align}),
                            scrollToOffset: offset => { scroller.scrollTop = offset; }, onRestoreScroll: () => resolve()});
                        afterStart?.(cleanup);
                    });
                }
                render(); scroller.scrollTop = 10400;
                const anchor = captureTranscriptViewportAnchor(scroller);
                persistSessionViewport(storage, {cwd:'project', session:'a', scrollTop:scroller.scrollTop, atBottom:false, anchor});
                persistSessionViewport(storage, {cwd:'project', session:'b', scrollTop:0, atBottom:true});
                render(20); scroller.scrollTop = 0;
                await restore(readSessionViewport(storage, 'project','a'));
                const restored = captureTranscriptViewportAnchor(scroller);
                const anchorOk = restored.messageId === anchor.messageId && Math.abs(restored.viewportOffset - anchor.viewportOffset) < 1.5;
                const visibleAway = shouldShowScrollToBottomButton(chatDistanceFromBottom(scroller));
                const ar = arrow.querySelector('button').getBoundingClientRect(), host = arrow.parentElement.getBoundingClientRect();
                const arrowOk = Math.abs(host.bottom - ar.bottom - 16) < 1 && document.elementFromPoint(ar.x + ar.width/2, ar.y + ar.height/2) === arrow.querySelector('button');
                await restore(readSessionViewport(storage, 'project','b'), () => requestAnimationFrame(() => content.lastElementChild.style.height='260px'));
                const bottomOk = chatDistanceFromBottom(scroller) <= 2 && !shouldShowScrollToBottomButton(chatDistanceFromBottom(scroller));
                await restore({...readSessionViewport(storage, 'project','a'), anchor: {...anchor,messageId:'missing'}, scrollTop:8500});
                const fallbackOk = Math.abs(scroller.scrollTop - 8500) < 1;
                await restore(readSessionViewport(storage, 'project','b'), () => {
                    scroller.dispatchEvent(new WheelEvent('wheel', {deltaY:-500})); scroller.scrollTop = 600;
                });
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
                const cancelOk = Math.abs(scroller.scrollTop - 600) < 1;
                return {anchorOk, visibleAway, arrowOk, bottomOk, fallbackOk, cancelOk};
            }''')
            assert all(result.values()), (theme, result)
            print(theme, '300-message viewport restore, arrow geometry, bottom landing, legacy fallback and cancellation: PASS')
        browser.close()

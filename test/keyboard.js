// 小鍵盤（右鍵按兩次）: one row of tabs, pins + recent, brackets around words, where it opens. Run: node test/harness.mjs test/keyboard.js   (SHOTS=/tmp/x keeps screenshots)
const shots = process.env.SHOTS, shot = async (p, name) => {if (shots) await p.screenshot({path: shots + '/kb-' + name + '.png'});};
await page.setViewportSize({width: 1280, height: 1000});
const K = '#note-floating-keyboard', LONG = '行：Ca2+ 進入細胞後和 calmodulin 結合，活化 MLCK，平滑肌就會跟著收縮。';
let made = 0;
const edit = async (html, p = page) => {const id = 'kb-' + ++made; await p.evaluate(([id, html]) => {if (document.getElementById('noteModal').classList.contains('active')) closeModal(); notesData.unshift({id, title: '標題', text: html, categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); openEditModal(id);}, [id, html]); await p.waitForTimeout(700); return id;};
const lines = (n, text = LONG) => Array.from({length: n}, (_, i) => '<div>第 ' + (i + 1) + ' ' + text + '</div>').join('');
const spot = (n, dx = 200) => page.evaluate(([n, dx]) => {const r = document.querySelectorAll('#modal-text > div')[n].getBoundingClientRect(); return {x: Math.round(r.left + dx), y: Math.round(r.top + r.height / 2)};}, [n, dx]);
const twice = async at => {await page.mouse.click(at.x, at.y); await page.mouse.click(at.x, at.y, {button: 'right'}); await page.waitForTimeout(80); await page.mouse.click(at.x, at.y, {button: 'right'}); await page.waitForTimeout(150);};
const box = () => page.evaluate(() => {const p = document.getElementById('note-floating-keyboard'), r = p.getBoundingClientRect(); return {left: r.left, top: r.top, right: r.right, bottom: r.bottom, height: r.height, open: !p.hidden, up: p.classList.contains('nk-up')};});
const group = name => page.click(K + ' [data-nk-group="' + name + '"]');
const press = text => page.click(K + ' [data-nk-text="' + text + '"]');
const text = n => page.evaluate(n => document.querySelectorAll('#modal-text > div')[n].textContent.replace(/\u200B/g, ''), n);
const select = (n, from, to, m = n) => page.evaluate(([n, from, to, m]) => {const first = i => document.createTreeWalker(document.querySelectorAll('#modal-text > div')[i], NodeFilter.SHOW_TEXT).nextNode(), r = document.createRange(); document.getElementById('modal-text').focus(); r.setStart(first(n), from); r.setEnd(first(m), to); const s = getSelection(); s.removeAllRanges(); s.addRange(r); return s.toString();}, [n, from, to, m]);
const pinned = (p = page) => p.$$eval('#nk-pins [data-nk-pin]', b => b.map(x => x.dataset.nkText).join(' '));
const recent = (p = page) => p.$$eval('#nk-symbol-grid .nk-symbol-grid:not(#nk-pins) [data-nk-text]', b => b.map(x => x.dataset.nkText).join(' '));

/* ---- tabs and symbols ---- */
await edit(lines(30)); await twice(await spot(4));
const tabs = await page.evaluate(() => {const b = [...document.querySelectorAll('#note-floating-keyboard .nk-tabs button')], tops = b.map(x => Math.round(x.getBoundingClientRect().top)); return {names: b.map(x => x.textContent).join('|'), row: new Set(tops).size === 1, cut: b.filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent)};});
check(tabs.names === '我的|上下標|箭頭★|希臘|化學|數學|標點|單位|A|ㄅ' && tabs.row && !tabs.cut.length, 'all tabs in one row: ' + JSON.stringify(tabs));
const seen = {}, heights = {};
for (const name of ['script', 'common', 'greek', 'physchem', 'math', 'punctuation', 'unit']) {await group(name); for (const t of await page.$$eval('#nk-symbol-grid [data-nk-text]', b => b.map(x => x.dataset.nkText))) (seen[t] ??= []).push(name); await page.waitForTimeout(40);
    heights[name] = await page.evaluate(() => {const b = document.querySelector('#note-floating-keyboard .nk-body'); return {h: document.getElementById('note-floating-keyboard').offsetHeight, scroll: b.scrollHeight > b.clientHeight + 1, cut: [...document.querySelectorAll('#nk-symbol-grid [data-nk-text]')].filter(k => k.scrollWidth > k.clientWidth + 1).map(k => k.dataset.nkText).join(' ')};}); await shot(page, name);}
const twiceThere = Object.entries(seen).filter(([, g]) => g.length > 1).map(([t]) => t).join('');
check(twiceThere === 'Δ', 'every symbol has one place (Δ: Greek and maths): ' + (twiceThere || 'none'));
const before = [...'→←↑↓↔⇒⇔↗↘↳★☆✓✗☑☐●○■□▲△▼▽◆◇※±×÷≠≈≤≥∞℃αβγδ', ...'⇌Δ‡°—═≡⌬₀₁₂₃₄₅₆₇₈₉⁺⁻', 'hν', '²⁺', '³⁺', '²⁻', '³⁻', 'δ⁺', 'δ⁻', 'e⁻', 'H⁺', 'OH⁻', 'H₃O⁺', 'Na⁺', 'K⁺', 'Ca²⁺', 'Mg²⁺', 'Cl⁻', 'HCO₃⁻', 'NH₄⁺', 'SO₄²⁻', 'PO₄³⁻', 'CO₂', 'O₂', 'H₂O', '(s)', '(l)', '(g)', '(aq)', '(R)', '(S)', 'pKₐ', 'Kₐ', 'Kₘ', 'Vₘₐₓ', 'Cₘₐₓ', 'Tₘₐₓ', 't½', 'kₑ', 'ED₅₀', 'LD₅₀', 'IC₅₀', 'EC₅₀', 'Å', 'μ', 'λ', 'ν', 'Ω', 'Hz', 'nm', 'Da', 'mOsm', 'ppm', '¹⁴C', '³H', '¹³¹I', '⁹⁹ᵐTc', ...'+−=∓∝√∑∏∫∂∇∈∉∪∩⊂⊃∴∵⁰¹²³⁴⁵⁶⁷⁸⁹₊₋', ...'，。、；：！？「」『』（）【】《》〈〉…·～％‰℉®©™', 'μg', 'mg', 'g', 'mL', 'L', 'mmHg', 'mEq', 'mol/L'];
const lost = before.filter(t => !seen[t]); check(!lost.length, 'no symbol of before is missing: ' + lost.join(' '));
check(Object.values(heights).every(h => !h.scroll && !h.cut), 'no scrolling, no key cut off', JSON.stringify(heights));
await page.click(K + ' [data-nk-mode="english"]'); const english = await page.isVisible('#nk-english'); await page.click(K + ' [data-nk-mode="english"]'); const back = await page.isVisible('#nk-symbols'); await page.click(K + ' [data-nk-mode="zhuyin"]'); const zhuyin = await page.isVisible('#nk-zhuyin'); await group('math');
check(english && back && zhuyin && await page.isVisible('#nk-symbols') && await page.isHidden('#nk-zhuyin'), 'A and ㄅ open the English and the 注音 keyboard; again, or a tab, goes back');
await page.keyboard.press('Escape');

/* ---- brackets around the selected words ---- */
await edit('<div>甲 抑制酵素 乙</div><div>單字 word 後面</div><div><b>粗體字</b>接著</div><div>這行</div><div>下一行</div><div>式 <span data-note-math="inline" contenteditable="false">E=mc^2</span> 完</div><div>Ca2+</div>');
await page.click('#modal-text > div >> nth=4'); await page.click('#note-keyboard-toggle'); await group('punctuation');
await select(0, 2, 6); await press('「'); check(await text(0) === '甲 「抑制酵素」 乙', '「 with words selected puts 「」 around them: ' + await text(0));
await press('…'); check(await text(0) === '甲 「抑制酵素」… 乙', 'the next key comes behind the bracket, the words stay: ' + await text(0));
await page.keyboard.press('Control+z'); await page.keyboard.press('Control+z'); await page.waitForTimeout(150); check(await text(0) === '甲 抑制酵素 乙', 'Ctrl+Z takes both brackets away in one step: ' + await text(0));
await select(1, 3, 8); await press('）'); check(await text(1) === '單字 （word） 後面', 'the space after a word stays outside; the closing key does the same: ' + await text(1));
await select(2, 0, 3); await press('【'); check(await text(2) === '【粗體字】接著', 'bold words: ' + await page.evaluate(() => document.querySelectorAll('#modal-text > div')[2].innerHTML));
await select(3, 0, 0, 4); await press('《'); check(await text(3) === '《這行》' && await text(4) === '下一行', 'a selection up to the start of the next line keeps the bracket on its own line: ' + await text(3) + ' / ' + await text(4));
await page.evaluate(() => {const d = document.querySelectorAll('#modal-text > div')[5], r = document.createRange(); document.getElementById('modal-text').focus(); r.setStartBefore(d.querySelector('[data-note-math]')); r.setEndAfter(d.querySelector('[data-note-math]')); getSelection().removeAllRanges(); getSelection().addRange(r);}); await press('（');
check(await page.evaluate(() => {const m = document.querySelectorAll('#modal-text > div')[5].querySelector('[data-note-math]'); return /（$/.test(m.previousSibling.data) && /^）/.test(m.nextSibling.data);}), 'a formula counts as a word');
await page.evaluate(() => {const r = document.createRange(), n = document.querySelectorAll('#modal-text > div')[3].firstChild; r.setStart(n, 0); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r);}); await press('「'); check((await text(3)).startsWith('「《'), 'nothing selected: one bracket, as before');
await group('script'); await select(6, 2, 4); await press('²⁺'); check(await text(6) === 'Ca²⁺', 'any other key replaces the selected words (2+ → ²⁺): ' + await text(6));
await page.evaluate(() => {const t = document.getElementById('note-title-input'); t.focus(); t.setSelectionRange(0, 2);}); await group('punctuation'); await press('『'); check(await page.inputValue('#note-title-input') === '『標題』', 'also in the title');
await page.keyboard.press('Escape');

/* ---- the whole way with the mouse only: selected words, right-click, right-click, 「 ---- */
for (const way of ['second right-click', 'the ⌨ button']) {
    await edit('<div>甲 抑制酵素 乙</div>' + lines(8)); await select(0, 2, 6); const at = await page.evaluate(() => {const r = getSelection().getRangeAt(0).getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2};});
    await page.mouse.click(at.x, at.y, {button: 'right'}); await page.waitForTimeout(100); if (way === 'the ⌨ button') await page.click('#quick-menu [data-quick="keyboard"]'); else await page.mouse.click(at.x, at.y, {button: 'right'}); await page.waitForTimeout(150);
    const b = await box(); await group('punctuation'); await press('「'); check(await text(0) === '甲 「抑制酵素」 乙' && (b.top > at.y + 8 || b.bottom < at.y - 8 || b.left > at.x + 20),   // (below, above or right of the words)
         'selected words → right-click → ' + way + ' → 「: ' + await text(0)); await page.keyboard.press('Escape');
}

/* ---- where it opens ---- */
const covered = () => page.evaluate(() => {const k = document.getElementById('note-floating-keyboard').getBoundingClientRect(); return [...document.querySelectorAll('#modal-text > div')].map((d, i) => {const r = document.createRange(); r.selectNodeContents(d); const q = r.getBoundingClientRect(); return q.bottom > k.top + 1 && q.top < k.bottom - 1 && q.right > k.left && q.left < k.right ? i : -1;}).filter(i => i >= 0);});
await edit(lines(30)); const places = [];
for (const n of [0, 4, 14, 24]) {
    const at = await spot(n); await twice(at); const b = await box(), hidden = await covered(), away = Math.hypot(Math.max(b.left - at.x, 0, at.x - b.right), Math.max(b.top - at.y, 0, at.y - b.bottom)); await shot(page, 'at-' + n);
    await group('physchem'); await page.waitForTimeout(80); const tall = await box(), tallHidden = await covered(), stay = b.up ? Math.abs(tall.bottom - b.bottom) : Math.abs(tall.top - b.top);
    places.push({n, up: b.up, away: Math.round(away), hides: hidden.length, line: hidden.includes(n), tallLine: tallHidden.includes(n), stay: Math.round(stay), inside: b.top >= 0 && b.bottom <= 1000 && tall.top >= 0 && tall.bottom <= 1000}); await page.keyboard.press('Escape');
}
check(places.every(p => p.away < 60 && !p.line && !p.tallLine && p.inside && p.stay < 2), 'opens beside the mouse at every height, never on the line; a taller page does not move the tabs', JSON.stringify(places));
{const at = await spot(4); await twice(at); const b = await box(); await page.mouse.move(b.right - 40, b.top + 34); await page.mouse.move(b.left + 150, b.top + 47); await page.mouse.down(); await page.mouse.move(b.left + 420, b.top + 300, {steps: 6}); await page.mouse.up(); await page.waitForTimeout(100); const moved = await box(); await page.keyboard.press('Escape');
    const low = await spot(20); await twice(low); const next = await box(); check(moved.left - b.left > 200 && Math.abs((next.up ? next.bottom : next.top) - low.y) < 60, 'it can be dragged; the next time it is beside the mouse again', JSON.stringify([b.left, moved.left, next.top, next.bottom, low.y])); await page.keyboard.press('Escape');}
await edit(lines(30, '短行')); {const at = await spot(10, 60); await twice(at); const hides = await covered(); await shot(page, 'short'); check(!hides.length, 'short lines: it opens in the free space beside them, nothing is hidden', JSON.stringify([hides, await box()])); await page.keyboard.press('Escape');}
await edit(lines(12)); {const at = await spot(6); await page.mouse.click(at.x, at.y); await page.click('#note-keyboard-toggle'); await page.waitForTimeout(120); check(!(await covered()).includes(6) && (await box()).open, 'the ⌨ button in the toolbar: beside the line with the caret'); await page.click('#note-keyboard-toggle'); check(!(await box()).open, 'the same button closes it');}

/* ---- 我的: recent, pins, own words ---- */
const file = name => {const f = [...drive.files.values()].find(x => x.name === name && !x.trashed); return f ? JSON.parse(f.content) : null;};
await twice(await spot(3)); check(/常用的釘在這裡/.test(await page.textContent('#nk-pins')) || await pinned() === '', 'nothing is pinned at first');
for (const [g, t] of [['common', '※'], ['math', '≠'], ['script', '³⁺'], ['common', '→']]) {await group(g); await press(t);}
await page.keyboard.press('Escape'); await twice(await spot(3)); check((await recent()).startsWith('→ ³⁺ ≠ ※'), 'opens with 我的; recently used symbols, the newest first: ' + await recent());
await page.click(K + ' [data-nk-action="pin-recent"]'); const all = await pinned(); check(all.startsWith('→ ³⁺ ≠ ※') && await recent() === '', 'one button pins all recent ones: ' + all);
await page.click(K + ' [data-nk-action="arrange"]'); for (const t of all.split(' ').slice(4)) await press(t); await press('※'); await group('unit'); await press('℃'); await group('mine'); await shot(page, 'arrange'); check(await pinned() === '→ ³⁺ ≠ ℃', '整理: a click takes a pin away, a click on another page pins: ' + await pinned());
const typedBefore = await text(3);
{const from = await page.locator(K + ' #nk-pins [data-nk-text="℃"]').boundingBox(), to = await page.locator(K + ' #nk-pins [data-nk-text="→"]').boundingBox(), panel = await box(); await page.mouse.move(from.x + 10, from.y + 10); await page.mouse.down(); await page.mouse.move(to.x + 5, to.y + 10, {steps: 8}); await page.mouse.up(); await page.waitForTimeout(100); const now = await box(); check(await pinned() === '℃ → ³⁺ ≠' && Math.abs(now.left - panel.left) < 2, 'a pin is dragged to another place, the panel stays: ' + await pinned());}
await page.click(K + ' [data-nk-action="arrange"]'); check(await text(3) === typedBefore, 'nothing was typed while arranging');
await page.click(K + ' [data-nk-action="add"]'); await page.fill('#nk-custom-value', '（機轉不明）'); await page.keyboard.press('Enter'); await page.fill('#nk-custom-value', '首渡效應'); await page.click('#nk-custom-save'); await page.click(K + ' .nk-add [data-nk-action="add"]'); await shot(page, 'mine');
check(await pinned() === '℃ → ³⁺ ≠ （機轉不明） 首渡效應' && await page.evaluate(() => [...document.querySelectorAll('#nk-pins [data-nk-pin]')].every(k => k.scrollWidth <= k.clientWidth + 1)), 'own words are pinned and can be read: ' + await pinned());
await press('首渡效應'); await press('≠'); check((await text(3)).includes('首渡效應≠'), 'they are typed with one click'); await page.keyboard.press('Escape'); await twice(await spot(3)); check(await pinned() === '℃ → ³⁺ ≠ （機轉不明） 首渡效應' && !/≠/.test(await recent()), 'using a pin moves nothing, and it does not go to 最近');
check(await page.evaluate(() => {const k = document.querySelector('#nk-pins [data-nk-text="³⁺"]'); return k.querySelector('.nk-base')?.textContent === 'x' && !/x/.test(k.dataset.nkText);}), '³⁺ is shown with a pale x, typed without it');
await page.waitForTimeout(2200); check(file('nd-keyboard-pins.json')?.order.join(' ') === '℃ → ³⁺ ≠ （機轉不明） 首渡效應', 'saved in Drive: ' + JSON.stringify(file('nd-keyboard-pins.json')?.order));
await page.keyboard.press('Escape'); await page.evaluate(() => closeModal());

/* ---- another device, which still has 自訂 symbols of the old version ---- */
const other = await open('keyboard-phone'); const P = other.page; await signInAndWait(P);
const oldKey = await P.evaluate(() => Object.keys(localStorage).find(k => k.startsWith('pharmacy-note-keyboard-v1-')) || (() => {let h = 2166136261; for (const c of String(noteDriveBoot.workspace || noteDriveBoot.appUrl || 'pharmacy-notes')) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return 'pharmacy-note-keyboard-v1-' + (h >>> 0).toString(36);})());
await P.evaluate(key => {localStorage.removeItem('nd-keyboard-pins'); localStorage.setItem(key, JSON.stringify({v: 1, layout: 2, custom: [{id: 'a', text: '⇌Test', label: '測試'}, {id: 'b', text: '→', label: ''}], recent: ['β'], width: 420}));}, oldKey);
await P.reload(); await signInAndWait(P); await P.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000}); await P.waitForTimeout(5500);
await P.setViewportSize({width: 390, height: 780}); await edit(lines(30), P); await P.click('#modal-text > div >> nth=20'); await P.click('#note-keyboard-toggle', {timeout: 3000}).catch(async () => {await P.click('#editor-more-tools'); await P.click('#note-keyboard-toggle');}); await P.waitForTimeout(400); await shot(P, 'phone');
check(await pinned(P) === '℃ → ³⁺ ≠ （機轉不明） 首渡效應 ⇌Test', 'the other device has the same pins in the same order; its own 自訂 symbols are kept: ' + await pinned(P));
const phone = await P.evaluate(() => {const k = document.getElementById('note-floating-keyboard').getBoundingClientRect(), t = document.querySelector('.editor-toolbar').getBoundingClientRect(), c = getSelection().getRangeAt(0).getClientRects()[0], b = [...document.querySelectorAll('#note-floating-keyboard .nk-tabs button')].map(x => Math.round(x.getBoundingClientRect().top)); return {inside: k.left >= 0 && k.right <= 390 && k.top >= 0, above: k.bottom <= t.top + 1, caret: c ? c.bottom <= k.top + 1 : 'none', row: new Set(b).size === 1, bottom: Math.round(k.bottom)};});
check(phone.inside && phone.above && phone.caret === true && phone.row, 'phone: on top of the toolbar, the caret stays in sight', JSON.stringify(phone));
await P.click(K + ' [data-nk-group="physchem"]'); await P.waitForTimeout(150); await shot(P, 'phone-physchem'); check(Math.abs(await P.evaluate(() => document.getElementById('note-floating-keyboard').getBoundingClientRect().bottom) - phone.bottom) < 2, 'phone: the tabs stay where they are when the page is taller');
check(await P.evaluate(() => getSelection().getRangeAt(0).getClientRects()[0].bottom <= document.getElementById('note-floating-keyboard').getBoundingClientRect().top + 1), 'phone: the caret stays in sight with the taller page too');
await P.click(K + ' [data-nk-group="mine"]'); await P.click(K + ' [data-nk-action="arrange"]'); await P.click(K + ' [data-nk-text="≠"]'); await P.click(K + ' [data-nk-action="arrange"]'); await P.waitForTimeout(2500); await other.context.close();
await page.evaluate(() => localStorage.setItem('kb-wait', '1')); await page.reload(); await signInAndWait(page); await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000}); await page.waitForTimeout(5000);
await edit(lines(20)); await twice(await spot(3)); check(await pinned() === '℃ → ³⁺ （機轉不明） 首渡效應 ⇌Test', 'what was taken away or added there is the same here: ' + await pinned());
/* ---- narrow keyboard ---- */
await page.locator('#nk-resize-handle').focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(150);
const narrow = await page.evaluate(() => {const p = document.getElementById('note-floating-keyboard'), b = [...p.querySelectorAll('.nk-tabs button')]; return {w: p.offsetWidth, row: new Set(b.map(x => Math.round(x.getBoundingClientRect().top))).size === 1, cut: b.filter(x => x.scrollWidth > x.clientWidth + 1).map(x => x.textContent)};}); await group('greek'); await shot(page, 'narrow');
check(narrow.w <= 301 && narrow.row && !narrow.cut.length, 'as narrow as it goes: the tabs are still one row', JSON.stringify(narrow));
await page.keyboard.press('Escape'); check(await page.evaluate(() => !/nk-/.test(serializeEditorContent())), 'nothing of the keyboard gets into the note');

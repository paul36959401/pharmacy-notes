// Ctrl+Z / Ctrl+Y: the caret stays where the change was, the page does not scroll, nothing else is redrawn. Run: node test/harness.mjs test/undo-caret.js
await page.setViewportSize({width: 1280, height: 900});
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
const key = async (...names) => {for (const name of names) await page.keyboard.press(name); await page.waitForTimeout(60);};
const pause = () => page.waitForTimeout(1350);   // long enough for a step of its own
let made = 0;
const start = async html => {
    const id = 'uc-' + ++made;
    await page.evaluate(([id, html]) => {if (document.getElementById('noteModal').classList.contains('active')) closeModal(); notesData.unshift({id, title: 't', text: html, categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); openEditModal(id);}, [id, html]);
    await page.waitForTimeout(500);
};
/* Where the caret is: the text of its line with | (or [ ]) in it, its height on the screen, and how far the editor is scrolled. */
const where = () => page.evaluate(() => {
    const e = document.getElementById('modal-text'), s = getSelection(); if (!s.rangeCount || !e.contains(s.anchorNode)) return {line: 'NOT IN THE NOTE'};
    const r = s.getRangeAt(0), inner = n => (n.nodeType === 1 ? n : n.parentElement).closest('td, th, li, #modal-text > *') || e;
    let box = inner(r.startContainer), from = box;
    if (box === e) {const kids = [...e.childNodes]; from = r.startContainer === e ? kids[Math.min(r.startOffset, kids.length - 1)] : r.startContainer; if (from?.nodeType !== 1) from = null;}
    const before = document.createRange(); before.setStart(box, 0); before.setEnd(r.startContainer, r.startOffset);
    const after = document.createRange(); after.setStart(r.endContainer, r.endOffset); after.setEnd(box.contains(r.endContainer) ? box : e, (box.contains(r.endContainer) ? box : e).childNodes.length);
    const text = range => {const d = document.createElement('div'); d.append(range.cloneContents()); d.querySelectorAll('br').forEach(b => b.replaceWith('\n')); return d.textContent.replace(/[\u200B\uFEFF]/g, '');};
    const a = text(before).split('\n').pop(), b = text(after).split('\n')[0];
    let rect = r.getClientRects()[0]; if (!rect) {const n = r.startContainer.nodeType === 1 ? r.startContainer.childNodes[r.startOffset] || r.startContainer : r.startContainer.parentElement; rect = n.getBoundingClientRect?.() || {top: 0};}
    const view = e.getBoundingClientRect();
    return {line: r.collapsed ? a + '|' + b : a + '[' + s.toString() + ']' + b, y: Math.round(rect.top), scroll: Math.round(e.scrollTop), seen: rect.top >= view.top - 2 && rect.top < view.bottom - 5};
});
/* A click between the letters: caret in front of `at` characters of the line with this text. */
const click = async (text, at = null) => {
    const spot = await page.evaluate(([text, at]) => {
        const e = document.getElementById('modal-text'), walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT); let n; while ((n = walk.nextNode()) && !n.data.includes(text));
        const i = n.data.indexOf(text) + (at ?? text.length), r = document.createRange(); r.setStart(n, i); r.collapse(true);
        const box = e.getBoundingClientRect(); let b = r.getBoundingClientRect(); if (b.top < box.top + 40 || b.bottom > box.bottom - 40) {e.scrollTop += b.top - box.top - box.height / 2; b = r.getBoundingClientRect();}
        return {x: b.left, y: b.top + b.height / 2};
    }, [text, at]);
    await page.waitForTimeout(700); await page.mouse.click(spot.x, spot.y); await page.waitForTimeout(80);
};
const same = (a, b) => a.line === b.line && Math.abs(a.y - b.y) <= 2 && Math.abs(a.scroll - b.scroll) <= 2;
const show = (...list) => list.map(x => JSON.stringify(x)).join(' → ');
const LINES = (n, from = 1) => Array.from({length: n}, (_, i) => '<div>第' + (i + from) + '行 藥物的作用機轉與副作用</div>').join('');

/* ---- 1. the usual case: written here, then written somewhere else, then Ctrl+Z ---- */
await start(LINES(80));
await click('第5行', 3); await page.keyboard.type('甲'); await pause();
await click('第60行 藥物', 6); const b60 = await where(); await page.keyboard.type('乙乙'); await pause(); const a60 = await where();
await key('Control+z'); let now = await where(); check(same(now, b60), 'Ctrl+Z: the caret stays at the line that was just written in, nothing scrolls', show(b60, now));
await key('Control+y'); now = await where(); check(same(now, a60), 'Ctrl+Y: behind the words that come back', show(a60, now));
await key('Control+z', 'Control+z'); now = await where(); check(now.line === '第5行| 藥物的作用機轉與副作用' && now.seen, 'the next Ctrl+Z goes to the change before it, and shows it', show(now));
await key('Control+y'); now = await where(); check(now.line === '第5行甲| 藥物的作用機轉與副作用' && now.seen, 'and Ctrl+Y back again', show(now));

/* ---- 2. the very first change after opening ---- */
await start(LINES(80)); await click('第50行 藥物', 6); const b50 = await where(); await page.keyboard.type('新'); await pause(); await key('Control+z'); now = await where();
check(same(now, b50), 'the first change after opening a note', show(b50, now));
await start(LINES(80)); await click('第50行 藥物', 6); await page.keyboard.type('新'); await key('Control+z'); now = await where(); check(same(now, b50), 'at once, without a pause', show(b50, now));

/* ---- 3. the beginning of a line, an empty line, a line of its own ---- */
await start(LINES(40) + '<div><br></div><div><br></div>' + LINES(40, 41));
await click('第30行', 0); await key('Home'); let was = await where(); await page.keyboard.type('★'); await pause(); await key('Control+z'); now = await where(); check(same(now, was) && was.line.startsWith('|第30行'), 'beginning of a line: not at the end of the line above', show(was, now));
await click('第40行'); await key('End', 'ArrowDown', 'ArrowDown'); await page.evaluate(() => {document.getElementById('modal-text').scrollTop += 200;}); await page.waitForTimeout(60); was = await where(); await page.keyboard.type('空行寫字'); await pause(); await key('Control+z'); now = await where(); check(same(now, was) && was.line === '|', 'an empty line: stays in the empty line', show(was, now));
await click('第20行 藥物'); await key('End'); was = await where(); await key('Enter'); await page.keyboard.type('新的一行'); await pause(); await key('Control+z'); now = await where();
const halfway = now; if (now.line === '|') {await key('Control+z'); now = await where();} check(same(now, was), 'Enter and a new line: back at the end of the line', show(was, halfway, now));
await key('Control+y'); if ((await where()).line === '|') await key('Control+y'); now = await where(); check(now.line === '新的一行|', 'Ctrl+Y: at the end of the new line', show(now));

/* ---- 4. deleting, pasting over a selection ---- */
await start(LINES(60)); await click('第45行 藥物', 7); was = await where(); await key('Backspace', 'Backspace', 'Backspace'); await pause(); await key('Control+z'); now = await where(); check(same(now, was), 'Backspace: back behind the letters', show(was, now));
await page.evaluate(() => navigator.clipboard.writeText('貼上的字')); await click('第45行 藥物', 5); for (let i = 0; i < 4; i++) await page.keyboard.press('Shift+ArrowRight'); await page.waitForTimeout(60); was = await where();
await key('Control+v'); await page.waitForTimeout(150); const pasted = await where(); await pause(); await key('Control+z'); now = await where(); check(same(now, was) && /\[.{4}\]/.test(was.line), 'pasted over selected words: the words are back and still selected', show(was, pasted, now));
await key('Control+y'); now = await where(); check(same(now, pasted), 'Ctrl+Y: behind the pasted words', show(pasted, now));

/* ---- 5. bold, colour, toolbar buttons ---- */
const pick = async (text, from, count) => {await click(text, from); for (let i = 0; i < count; i++) await page.keyboard.press('Shift+ArrowRight'); await page.waitForTimeout(80); return where();};
await start(LINES(60)); await click('第3行'); await page.keyboard.type('前'); await pause();
was = await pick('第50行 藥物', 5, 4); await key('Control+b'); await pause(); await key('Control+z'); now = await where(); check(same(now, was), 'Ctrl+B: the words stay selected', show(was, now));
was = await pick('第48行 藥物', 5, 4); await page.click('#noteModal button[aria-label="底線"]'); await pause(); await page.click('#editor-undo'); await page.waitForTimeout(80); now = await where(); check(same(now, was), 'underline and ↶ in the toolbar', show(was, now));
was = await pick('第46行 藥物', 5, 4); await page.keyboard.press('Alt+KeyF'); await pause(); const coloured = await page.evaluate(() => /color/.test(document.getElementById('modal-text').innerHTML)); await key('Control+z'); now = await where(); check(coloured && same(now, was), 'Alt+F: the words stay selected', show(was, now));

/* ---- 6. lines without boxes (<br>), arrow lists, tables ---- */
await start(Array.from({length: 60}, (_, i) => '第' + (i + 1) + '行 只有換行').join('<br>')); await click('第4行'); await page.keyboard.type('前'); await pause();
await click('第44行', 0); await key('Home'); was = await where(); await page.keyboard.type('後'); await pause(); await key('Control+z'); now = await where(); check(same(now, was), 'lines separated only by <br>', show(was, now));
await start(LINES(30) + '<ul class="note-arrow-list">' + Array.from({length: 20}, (_, i) => '<li>箭頭' + (i + 1) + '項<ul class="note-arrow-list"><li>裡面' + (i + 1) + '項</li></ul></li>').join('') + '</ul>' + LINES(30, 31));
await click('裡面9項'); was = await where(); await page.keyboard.type('加字'); await pause(); await key('Control+z'); now = await where(); check(same(now, was), 'in an arrow list', show(was, now));
await click('裡面12項'); was = await where(); await key('Tab'); await pause(); await key('Control+z'); now = await where(); check(now.line === was.line && Math.abs(now.scroll - was.scroll) <= 2, 'Tab in an arrow list', show(was, now));
const T = '<div class="note-table-block" data-note-table="1"><div class="note-table-scroll"><table><tbody>' + Array.from({length: 6}, (_, r) => '<tr>' + Array.from({length: 3}, (_, c) => '<td>格' + r + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></div>';
await start(LINES(40) + T + LINES(40, 41)); await click('第2行'); await page.keyboard.type('前'); await pause(); await click('格31'); was = await where(); await page.keyboard.type('加字'); await pause(); await key('Control+z'); now = await where(); check(same(now, was) && was.line === '格31|', 'in a cell of a table', show(was, now));
await page.keyboard.type('再打'); await page.waitForTimeout(80); check((await where()).line === '格31再打|', 'and writing goes on right there', show(await where()));

/* ---- 7. pictures and formulas: no jump while they load, and those that did not change are not drawn again ---- */
const picture = await page.evaluate(() => {const c = document.createElement('canvas'); c.width = 600; c.height = 400; const x = c.getContext('2d'); x.fillStyle = '#7aa'; x.fillRect(0, 0, 600, 400); return c.toDataURL();});
const MATH = '<div>公式 <span data-note-math="inline" contenteditable="false">\\frac{a}{b}</span> 後面</div><div><span data-note-math="block" contenteditable="false">\\int_0^1 x^2 dx</span></div>';
await start(LINES(10) + ('<div><img src="' + picture + '"></div>' + MATH + LINES(6, 11)).repeat(4) + '<div>最後面的一行字</div>'); await page.waitForTimeout(1500);
await click('第2行'); await page.keyboard.type('前'); await pause(); await click('最後面的一行', 3); was = await where();
await page.evaluate(() => {window.keptNodes = [...document.querySelectorAll('#modal-text img, #modal-text [data-note-math]')];});
await page.keyboard.type('中間'); await pause();
await page.evaluate(() => {window.jumps = []; const e = document.getElementById('modal-text'); let last = e.scrollTop + '/' + e.scrollHeight; const look = () => {if (!window.jumps) return; const n = e.scrollTop + '/' + e.scrollHeight; if (n !== last) {jumps.push(n); last = n;} requestAnimationFrame(look);}; look();});
await key('Control+z'); await page.waitForTimeout(500); now = await where();
const quiet = await page.evaluate(() => {const j = jumps; window.jumps = null; return {jumps: j, kept: keptNodes.filter(n => n.isConnected).length, of: keptNodes.length};});
check(same(now, was), 'below pictures and formulas: the caret and the page stay', show(was, now));
check(!quiet.jumps.length && quiet.kept === quiet.of && quiet.of === 12, 'the page does not move for a moment either; pictures and formulas are left alone', JSON.stringify(quiet));
await page.evaluate(() => {document.querySelectorAll('#modal-text img')[2].scrollIntoView({block: 'center'});}); await page.waitForTimeout(200);

/* ---- 8. scrolled away from the change: Ctrl+Z shows it ---- */
await start(LINES(120)); await click('第10行 藥物'); await page.keyboard.type('看不到'); await pause(); await page.evaluate(() => {document.getElementById('modal-text').scrollTop = 3000;}); await page.waitForTimeout(100); await key('Control+z'); now = await where(); check(now.seen && now.line === '第10行 藥物|的作用機轉與副作用', 'scrolled away: the change comes into view', show(now));

/* ---- 9. 注音: no step in the middle of a word that is still being put together ---- */
const cdp = await page.context().newCDPSession(page);
const zhuyin = async (parts, word, wait = 0) => {for (const text of parts) {await cdp.send('Input.imeSetComposition', {text, selectionStart: text.length, selectionEnd: text.length}); await page.waitForTimeout(wait);} await cdp.send('Input.insertText', {text: word}); await page.waitForTimeout(80);};
await start(LINES(60)); await click('第5行'); await page.keyboard.type('前'); await pause(); await click('第45行 藥物'); was = await where();
await zhuyin(['ㄧ', 'ㄧㄠ', 'ㄧㄠˋ'], '藥', 1500); await pause(); await key('Control+z'); now = await where(); check(same(now, was), 'slow 注音: one Ctrl+Z takes the word away, no half-written ㄧㄠˋ', show(was, now));
await key('Control+y'); now = await where(); check(now.line === '第45行 藥物藥|的作用機轉與副作用', 'Ctrl+Y: the word is back', show(now));
await click('第30行 藥物'); await cdp.send('Input.imeSetComposition', {text: 'ㄕ', selectionStart: 1, selectionEnd: 1}); await page.waitForTimeout(1500); await page.click('#editor-undo'); await page.waitForTimeout(200);
await page.keyboard.type('還能打字'); await pause(); check((await where()).line === '第30行 藥物還能打字|的作用機轉與副作用', '↶ in the middle of a word: writing still works', show(await where())); await key('Control+z'); check((await where()).line === '第30行 藥物|的作用機轉與副作用', 'and so does the next Ctrl+Z', show(await where()));

/* ---- 10. 摺疊區: open ones stay open, a closed one opens when the change is in it ---- */
const FOLD = (n, inside) => '<details><summary>題目' + n + '</summary><div>' + inside + '</div></details>';
await start(LINES(20) + FOLD(1, '<div>答案一</div><div>說明一</div>') + LINES(20, 21) + FOLD(2, '<div>答案二</div>') + LINES(20, 41)); await page.evaluate(() => document.querySelectorAll('#modal-text .note-fold').forEach(f => f.classList.add('note-fold-open'))); await page.waitForTimeout(100);
const folds = () => page.evaluate(() => [...document.querySelectorAll('#modal-text .note-fold')].map(f => +f.classList.contains('note-fold-open')).join(''));
await click('答案一'); was = await where(); await page.keyboard.type('加字'); await pause(); await click('題目2'); const title = await where(); await page.keyboard.type('改'); await pause();
await key('Control+z'); now = await where(); check(same(now, title) && await folds() === '11', 'title of a 摺疊區: caret stays, both stay open', show(title, now) + await folds());
await page.evaluate(() => document.querySelector('#modal-text .note-fold').classList.remove('note-fold-open')); await page.waitForTimeout(80); await key('Control+z'); now = await where(); check(now.line === was.line && now.seen && await folds() === '11', 'the change is inside a closed one: it opens', show(was, now) + await folds());

/* ---- 11. a picture changed far away from the caret: the page stays at the picture ---- */
await start(LINES(20) + '<div>圖前<img src="' + picture + '">圖後</div>' + LINES(40, 21)); await page.waitForTimeout(600); await click('第1行'); await page.keyboard.type('前'); await pause();
await page.evaluate(() => {document.querySelector('#modal-text img').scrollIntoView({block: 'center'});}); await page.waitForTimeout(150);
const size = () => page.evaluate(() => {const i = document.querySelector('#modal-text img'); return i ? [...i.classList].filter(c => c !== 'image-selected').sort().join(' ') + ' ' + i.style.cssText + ' ' + Math.round(i.getBoundingClientRect().width) : '';});
{const box = await page.locator('#modal-text img').boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(250); const before = await size(), at = (await where()).scroll;
    const tool = page.locator('#object-tools button[aria-label*="縮小"], #object-tools button[data-tool-label*="縮小"]').first(); await tool.click(); await page.waitForTimeout(1300); const smaller = await size(); await page.evaluate(() => {window.keptPicture = document.querySelector('#modal-text img');}); await key('Control+z'); await page.waitForTimeout(200);
    const after = await size(), then = (await where()).scroll, kept = await page.evaluate(() => keptPicture.isConnected);
    check(smaller !== before && after === before && Math.abs(then - at) <= 2 && kept, 'picture made smaller and back: the page does not move, the picture is not loaded again', JSON.stringify({before, smaller, after, at, then, kept}));}

{const list = [], odd = []; for (let n = 0; n < 5; n++) {
    const other = await page.evaluate(n => {const c = document.createElement('canvas'); c.width = 900 + n; c.height = 700; const x = c.getContext('2d'); for (let i = 0; i < 4000; i++) {x.fillStyle = 'hsl(' + (i * 37 + n * 50) % 360 + ',60%,60%)'; x.fillRect(i * 71 % 900, i * 53 % 700, 40, 30);} return c.toDataURL();}, n);
    await start(LINES(4) + '<div>圖前<img src="' + other + '">圖後</div><div><img src="' + picture + '"></div>' + LINES(40, 5)); await page.waitForTimeout(500); await click('第16行 藥物'); await page.keyboard.type('字'); await pause(); const at = await where();
    await page.evaluate(() => {noteEditorHistory.step(); document.querySelectorAll('#modal-text img').forEach(i => i.remove()); noteEditorHistory.step();}); await page.waitForTimeout(300);
    list.push(await page.evaluate(async () => {const e = document.getElementById('modal-text'), h = []; noteEditorHistory.undo(); for (const end = performance.now() + 500; performance.now() < end; await new Promise(requestAnimationFrame)) if (h[h.length - 1] !== e.scrollHeight) h.push(e.scrollHeight); return h;}));
    now = await where(); if (list[n].length !== 1 || !now.seen || now.line !== at.line) odd.push([at, now]);
} check(!odd.length, 'deleted pictures come back in their full size at once: the text does not slide away', JSON.stringify(list) + JSON.stringify(odd));}
check(!/noteEditorDimensions|data-note-editor/.test(await page.evaluate(async () => {closeModal(); await new Promise(r => setTimeout(r, 400)); return notesData.find(n => String(n.id).startsWith('uc-')).text;})), 'and what is saved has no trace of that');

/* ---- 12. anything at random, back to the beginning and forward again: exactly the same text, and the caret where it was ---- */
let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n;
const bare = () => page.evaluate(() => {   // what is saved: without what is only for the screen; the order of attributes does not matter
    const c = document.getElementById('modal-text').cloneNode(true); c.querySelectorAll('.inline-image-controls,.note-table-controls,[data-selection-bookmark]').forEach(n => n.remove()); noteInstantEditor.clean(c);
    c.querySelectorAll('*').forEach(n => {
        n.classList.remove('note-fold-open', 'table-active-cell', 'table-cell-selected', 'table-cell-anchor', 'image-selected'); if (!n.classList.length) n.removeAttribute('class'); if (n.tagName === 'IMG') n.removeAttribute('src');
        const all = [...n.attributes].map(x => [x.name, x.value]).sort((x, y) => x[0] < y[0] ? -1 : 1); all.forEach(([k]) => n.removeAttribute(k)); all.forEach(([k, v]) => n.setAttribute(k, v));
    });
    return c.innerHTML.replace(/[\u200B\uFEFF]/g, '');
});
const spotNow = async () => {const w = await where(); return {line: w.line, scroll: w.scroll, seen: w.seen};};
const wrong = []; let steps = 0;
for (let round = 0; round < 5; round++) {
    await start(LINES(12) + '<ul class="note-arrow-list"><li>箭頭一<ul class="note-arrow-list"><li>箭頭二</li><li>箭頭三</li></ul></li><li>箭頭四</li></ul>' + LINES(8, 13) + T + '<div>表格下<b>粗體字</b>和<span style="color:#e02424">紅字</span></div>' + FOLD(1, '<div>答案一</div><div>說明一</div>') + '<div>公式 <span data-note-math="inline" contenteditable="false">\\frac{a}{b}</span> 後面</div><div><img src="' + picture + '"></div>' + LINES(12, 21));
    await page.evaluate(() => {document.querySelectorAll('#modal-text .note-fold').forEach(f => f.classList.add('note-fold-open')); noteEditorHistory.step();});
    const trail = [{html: await bare(), before: null, after: null}];
    for (let i = 0; i < 24; i++) {
        await page.evaluate(n => {   // the caret (or a few letters) somewhere
            const e = document.getElementById('modal-text'), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, {acceptNode: t => t.parentElement.closest('[data-note-math], .inline-image-controls') || !t.data.replace(/[\s\u200B]/g, '') ? 2 : 1}), list = []; while (w.nextNode()) list.push(w.currentNode);
            const t = list[n % list.length], at = n % (t.length + 1), to = n % 3 ? at : Math.min(t.length, at + 3), cell = t.parentElement.closest('td'); (cell || e).focus({preventScroll: true}); getSelection().setBaseAndExtent(t, at, t, to); rememberEditorSelection();   // (as after a real click)
           
            const b = getSelection().getRangeAt(0).getBoundingClientRect(), v = e.getBoundingClientRect(); if (b.top < v.top + 30 || b.bottom > v.bottom - 60) e.scrollTop += b.top - v.top - v.height / 2;
        }, rnd(99991)); await page.waitForTimeout(40);
        const before = await spotNow(), what = rnd(9), picked = /\[.+\]/.test(before.line);
        if (what < 3) await page.keyboard.type('隨機' + i); else if (what === 3) await page.keyboard.press('Enter'); else if (what === 4) await page.keyboard.press('Backspace'); else if (what === 5) await page.keyboard.press('Delete');
        else if (what === 6) await page.keyboard.press(picked ? 'Control+b' : 'Tab'); else if (what === 7) await page.keyboard.press(picked ? 'Alt+KeyF' : 'Enter'); else {await page.evaluate(() => navigator.clipboard.writeText('貼上\n兩行')); await page.keyboard.press('Control+v');}
        await page.waitForTimeout(120); const count = await page.evaluate(() => {noteEditorHistory.step(); return noteEditorHistory.state().index;}); const html = await bare();
        if (count === trail.length) {trail[trail.length - 1].before = before; trail.push({html, after: await spotNow(), what}); steps++;} else if (count !== trail.length - 1) wrong.push(['steps', what, count, trail.length]);
    }
    for (let i = trail.length - 2; i >= 0; i--) {await page.keyboard.press('Control+z'); await page.waitForTimeout(30); const html = await bare(), at = await spotNow(); if (html !== trail[i].html) wrong.push(['undo text', i, trail[i + 1].what]); if (at.line !== trail[i].before.line || !at.seen) wrong.push(['undo caret', trail[i + 1].what, trail[i].before, at]);}
    for (let i = 1; i < trail.length; i++) {await page.keyboard.press('Control+y'); await page.waitForTimeout(30); const html = await bare(), at = await spotNow(); if (html !== trail[i].html) wrong.push(['redo text', i, trail[i].what]); if (at.line !== trail[i].after.line || !at.seen) wrong.push(['redo caret', trail[i].what, trail[i].after, at]);}
}
check(!wrong.length && steps > 80, steps + ' random steps, all the way back and forward: same text, caret where it was', wrong.length + ' ' + JSON.stringify(wrong.slice(0, 6)));

await page.evaluate(() => {closeModal(); notesData = notesData.filter(n => !String(n.id).startsWith('uc-')); filterNotes();}); await page.waitForTimeout(500);

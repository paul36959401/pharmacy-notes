// v65: 「編輯完停在原位」, the top row, 分類總覽, one green. Run: node test/harness.mjs test/edit-place.js   (SHOTS=/tmp/x keeps screenshots)
await page.setViewportSize({width: 1280, height: 1000});
const wait = ms => page.waitForTimeout(ms), J = x => JSON.stringify(x), SHOTS = process.env.SHOTS, shot = async n => {if (SHOTS) await page.screenshot({path: SHOTS + '/' + n + '.png'});};
const LONG = '<div><b>開頭</b></div>' + Array.from({length: 260}, (_, i) => i % 40 === 17 ? '<ul><li>清單 ' + i + '</li><li>第二項 ' + i + '</li></ul>' : i === 130 ? '<table><tbody><tr><td>格子一</td><td>格子二</td></tr></tbody></table>' : '<div>第 ' + i + ' 行：<b>Carbamazepine</b> 的重點，副作用與交互作用 ' + i + '</div>').join('') + '<details><summary>答案</summary>' + Array.from({length: 60}, (_, i) => '<div>摺疊裡的第 ' + i + ' 行</div>').join('') + '</details><div>最後一行</div>';
await page.addInitScript(() => {try {sessionStorage.removeItem('nd-page-size-next');} catch (_) {}});
const cats = Array.from({length: 69}, (_, i) => ({id: 'k' + i, name: ['抗生素', '心血管用藥', '內分泌', '中樞神經系統藥物', '免疫檢查點抑制劑與很長的名稱'][i % 5] + i, abbr: ['抗生', '心血', '內分', '中樞', '檢查點藥'][i % 5] + i, color: '#3b82f6'}));
await page.setInputFiles('#drive-file', {name: 'more.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({notes: [{id: 'ep-long', title: '很長的筆記', text: LONG, categoryIds: ['k1', 'k3'], createdAt: '2025-01-01T00:00:00Z'}, {id: 'ep-short', title: '短的', text: '<div>一行</div><div>兩行</div>', categoryIds: ['k1'], createdAt: '2025-01-01T00:00:00Z'}, {id: '__NOTE_CATEGORIES_V1__', _type: 'system-categories', records: cats}]}))});
await page.waitForFunction(() => notesData.some(n => n.id === 'ep-short') && !notePersistence.hasUnsavedChanges(), null, {timeout: 60000}); await wait(1500); await page.reload(); await signInAndWait(page); await wait(2000);
const show = id => page.evaluate(id => noteBrowse.goTo(notesData.findIndex(n => n.id === id)), id);
/* Where a line with these words stands on the screen, in the editor or in the note. */
const lineAt = (root, words) => page.evaluate(([root, words]) => {const walk = document.createTreeWalker(document.querySelector(root), NodeFilter.SHOW_TEXT); while (walk.nextNode()) {const i = walk.currentNode.data.indexOf(words); if (i < 0) continue; const r = document.createRange(); r.setStart(walk.currentNode, i); r.setEnd(walk.currentNode, i + words.length); return Math.round(r.getBoundingClientRect().top);} return null;}, [root, words]);
const caretTo = (words, end = true) => page.evaluate(([words, end]) => {const root = document.getElementById('modal-text'), walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); while (walk.nextNode()) {const i = walk.currentNode.data.indexOf(words); if (i < 0) continue; const r = document.createRange(); r.setStart(walk.currentNode, end ? i + words.length : i); r.collapse(true); root.focus({preventScroll: true}); const s = getSelection(); s.removeAllRanges(); s.addRange(r); const b = r.getBoundingClientRect(), e = root.getBoundingClientRect(); if (b.top < e.top + 40 || b.bottom > e.bottom - 40) root.scrollTop += b.top - (e.top + e.height * .6); rememberEditorSelection(); return true;} return false;}, [words, end]);
const free = () => page.evaluate(() => [Math.round(document.querySelector('.top-bar').getBoundingClientRect().bottom), Math.round(document.getElementById('note-reader-dock').getBoundingClientRect().top)]);

for (const [w, h] of [[1280, 1000], [960, 900], [402, 780]]) {
    await page.setViewportSize({width: w, height: h}); await show('ep-short'); await wait(200); await show('ep-long'); await wait(500);
    await page.evaluate(() => {scrollTo(0, 0); openEditModal('ep-long');}); await wait(700);
    await caretTo('交互作用 200'); await page.keyboard.type(' 新加的字'); await wait(200); const inEditor = await lineAt('#modal-text', '新加的字');
    // Is the page ever drawn somewhere else in between? (no jump)
    await page.evaluate(() => {window.__seen = []; const f = () => {if (!document.getElementById('noteModal').classList.contains('active')) window.__seen.push(Math.round(scrollY)); if (window.__seen.length < 40) requestAnimationFrame(f);}; requestAnimationFrame(f);});
    await page.click('#noteModal .btn-save:visible'); await wait(900);
    const after = await lineAt('.note-text', '新加的字'), [top, bottom] = await free(); const seen = await page.evaluate(() => window.__seen);
    check(after !== null && after > top && after < bottom - 10, w + ': 完成 → the line just written is on the screen', J({inEditor, after, top, bottom}));
    check(Math.abs(after - inEditor) < 60, w + ': at about the same height', J({inEditor, after}));
    check(Math.max(...seen) - Math.min(...seen) < 30, w + ': the page is never drawn somewhere else first', J([...new Set(seen)]));
    await wait(700); check(await lineAt('.note-text', '新加的字') === after, w + ': and stays there', J([after, await lineAt('.note-text', '新加的字')]));
    if (w === 1280) await shot('done');
    // Written there, then scrolled away in the editor: what he saw last.
    await page.evaluate(() => openEditModal('ep-long')); await wait(600); await caretTo('交互作用 60'); await page.keyboard.type('甲'); await page.evaluate(() => {document.getElementById('modal-text').scrollTop += 2600;}); await wait(200);
    const top1 = await page.evaluate(() => {const box = document.getElementById('modal-text').getBoundingClientRect(), r = document.caretRangeFromPoint(box.left + box.width / 2, box.top + 60); return /第 \d+ 行/.exec(r.startContainer.parentElement.closest('div,li').textContent)[0];});
    await page.click('#noteModal .btn-save:visible'); await wait(900); const y = await lineAt('.note-text', top1), f = await free(); check(y !== null && y > f[0] - 5 && y < f[1], w + ': scrolled on in the editor → the lines he saw last', J({top1, y, f}));
    // Esc saves as well: the same.
    await page.evaluate(() => openEditModal('ep-long')); await wait(600); await caretTo('交互作用 150'); await page.keyboard.type('乙'); await wait(150); await page.keyboard.press('Escape'); await wait(900);
    const esc = await lineAt('.note-text', '交互作用 150'), g = await free(); check(await page.evaluate(() => !document.getElementById('noteModal').classList.contains('active')) && esc > g[0] && esc < g[1], w + ': closed with Esc: the same', J({esc, g}));
    await page.waitForFunction(() => !notePersistence.hasUnsavedChanges(), null, {timeout: 30000});
}
await page.setViewportSize({width: 1280, height: 1000}); await wait(200);
/* inside a 摺疊區 that is closed when reading; the last line; a list; a table cell */
await page.evaluate(() => {openEditModal('ep-long');}); await wait(600); await page.evaluate(() => {const f = document.querySelector('#modal-text .note-fold'); if (f && !f.hasAttribute('data-open')) noteFolds.reveal?.(f.querySelector('.note-fold-body')?.firstChild || f);}); await wait(200);
await caretTo('摺疊裡的第 40 行'); await page.keyboard.type('丙'); await wait(150); await page.click('#noteModal .btn-save:visible'); await wait(900);
let y1 = await lineAt('.note-text', '摺疊裡的第 40 行'), f1 = await free(); check(y1 > f1[0] && y1 < f1[1], 'written inside a 摺疊區: it is open and the line is there', J({y1, f1}));
for (const words of ['第二項 97', '格子二', '開頭']) {
    await page.evaluate(() => openEditModal('ep-long')); await wait(600); await caretTo(words); await page.keyboard.type('x'); await wait(150); await page.click('#noteModal .btn-save:visible'); await wait(900);
    y1 = await lineAt('.note-text', words); f1 = await free(); check(y1 !== null && y1 >= f1[0] && y1 < f1[1], '「' + words + '」: on the screen', J({y1, f1}));
}
/* an empty new line at the end of a paragraph */
await page.evaluate(() => openEditModal('ep-long')); await wait(600); await caretTo('交互作用 180'); await page.keyboard.press('Enter'); await wait(150); await page.click('#noteModal .btn-save:visible'); await wait(900); y1 = await lineAt('.note-text', '交互作用 180'); f1 = await free(); check(y1 > f1[0] && y1 < f1[1], 'ended on an empty line: still there', J({y1, f1}));
/* the wheel right after closing wins */
await page.evaluate(() => openEditModal('ep-long')); await wait(600); await caretTo('交互作用 100'); await page.keyboard.type('丁'); await page.click('#noteModal .btn-save:visible'); await wait(40); await page.mouse.move(640, 500); await page.mouse.wheel(0, 900); await wait(700); const s1 = await page.evaluate(() => scrollY); await wait(500); check(await page.evaluate(() => scrollY) === s1, 'scrolling right after closing is not undone', '');
/* a short note, as before */
await show('ep-short'); await wait(300); await page.evaluate(() => openEditModal('ep-short')); await wait(500); await caretTo('兩行'); await page.keyboard.type('。'); await page.click('#noteModal .btn-save:visible'); await wait(900); const box = await page.evaluate(() => {const r = document.querySelector('.note-item').getBoundingClientRect(); return [r.top, r.bottom].map(Math.round);}); f1 = await free(); check(box[0] >= f1[0] && box[1] <= f1[1], 'a short note is shown as a whole', J({box, f1}));

/* ---- 8. one row ---- */
const boxes = () => page.evaluate(() => Object.fromEntries(Object.entries({book: '#drive-book', search: '.search-container', tools: '#note-toolbar', manual: '#drive-manual', gear: '#drive-tools > summary'}).map(([k, q]) => {const r = document.querySelector(q).getBoundingClientRect(); return [k, r.width ? [r.left, r.top, r.right, r.bottom].map(Math.round) : null];})));
await show('ep-long'); await wait(200);
for (const [w, h] of [[1280, 1000], [960, 900], [900, 900], [860, 900], [700, 900], [402, 780], [360, 700]]) {
    await page.setViewportSize({width: w, height: h}); await page.evaluate(() => scrollTo(0, 0)); await wait(300); const b = await boxes(), list = Object.entries(b).filter(([, r]) => r);
    const clash = list.flatMap(([k, a], i) => list.slice(i + 1).filter(([, c]) => a[0] < c[2] - 1 && c[0] < a[2] - 1 && a[1] < c[3] - 1 && c[1] < a[3] - 1).map(([n]) => k + '/' + n));
    check(!clash.length && await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), w + ': nothing lies on anything, no sideways scrolling', J({clash, b}));
    if (w >= 880) check(new Set(list.map(([, r]) => r[1])).size === 1 && b.gear[2] - b.book[0] <= 900, w + ': one row', J(b));
    if (w < 651) check(b.book[1] === b.search[1] && b.gear[1] === b.search[1], w + ': 科目, 搜尋, 設定 in one row', J(b));
    await page.evaluate(() => scrollTo(0, 1500)); await wait(300); const s = await boxes(); if (w >= 880) check(s.book[1] === s.search[1] && s.book[1] < 20, w + ': scrolled: still one row at the top', J(s));
}
await page.setViewportSize({width: 1280, height: 1000}); await page.evaluate(() => scrollTo(0, 0)); await wait(200);
check(/^v\d+/.test((await page.textContent('#drive-manual')).trim()), 'the version stays visible', await page.textContent('#drive-manual')); await page.click('#drive-manual'); await wait(400); check(await page.evaluate(() => document.getElementById('manualModal').classList.contains('active')), 'the book opens 使用說明書', ''); await page.keyboard.press('Escape'); await wait(300);
await page.click('#drive-tools > summary'); await wait(200); check(await page.isVisible('#drive-backups') && await page.isVisible('#drive-full-backup') && await page.isVisible('#site-reading-zoom'), 'the gear opens the settings', ''); await shot('settings');
await page.keyboard.press('Escape'); check(!await page.evaluate(() => document.getElementById('drive-tools').open), 'Esc closes them', ''); await page.click('#drive-tools > summary'); await page.mouse.click(300, 800); check(!await page.evaluate(() => document.getElementById('drive-tools').open), 'a click beside them too', '');
await page.setViewportSize({width: 402, height: 780}); await wait(300); await page.click('#drive-tools > summary'); await wait(200); check(await page.isVisible('#drive-panel-manual'), 'phone: 使用說明書 is in the settings', ''); await shot('settings-phone'); await page.keyboard.press('Escape'); await page.setViewportSize({width: 1280, height: 1000}); await wait(200);

for (const [w, h] of [[1280, 1000], [402, 780]]) {
    await page.setViewportSize({width: w, height: h}); await page.evaluate(() => {document.getElementById('site-offline').hidden = false; scrollTo(0, 0);}); await wait(300); const b = await boxes(), banner = await page.evaluate(() => {const r = document.getElementById('site-offline').getBoundingClientRect(); return [r.top, r.bottom].map(Math.round);});
    check(banner[0] === 0 && b.book[1] > banner[1] && b.book[1] === b.search[1], w + ': 「離線中」 stands above the row, the row stays in line', J({banner, b})); await page.evaluate(() => scrollTo(0, 900)); await wait(300); const s = await boxes(); check(s.book[1] === s.search[1] && (w < 651 || s.book[1] < 20), w + ': … and scrolled', J(s)); await page.evaluate(() => {document.getElementById('site-offline').hidden = true; scrollTo(0, 0);});
}
await page.setViewportSize({width: 1280, height: 1000}); await wait(200);

/* ---- 9. 分類總覽 ---- */
for (const [w, h] of [[1280, 1000], [960, 900], [402, 780]]) {
    await page.setViewportSize({width: w, height: h}); await wait(200); await page.evaluate(() => openCategoryOverviewModal()); await wait(500); await shot('tags-' + w);
    const g = await page.evaluate(() => {const cards = [...document.querySelectorAll('.category-overview-card')], grid = document.getElementById('category-overview-grid'), box = document.querySelector('#categoryOverviewModal .modal-content'); return {n: cards.length, rows: new Set(cards.map(c => Math.round(c.getBoundingClientRect().top))).size, h: Math.max(...cards.map(c => c.offsetHeight)), text: cards[1].textContent, cut: cards.filter(c => c.scrollWidth > c.clientWidth + 1).length, scroll: box.scrollHeight - box.clientHeight + grid.scrollHeight - grid.clientHeight, hint: /點擊/.test(grid.textContent), upright: [...grid.querySelectorAll('.category-card-name, .category-card-abbr')].filter(e => e.offsetHeight > 24).length};});
    check(g.n === 70 && g.h <= 36 && !g.hint && !g.cut && !g.upright, w + ': 70 tags, one line each, no repeated hint', J(g)); if (w === 1280) check(g.scroll <= 60, 'all of them without scrolling (big window)', J(g));
    const size = () => page.evaluate(() => {const r = document.querySelector('#categoryOverviewModal .modal-content').getBoundingClientRect(); return [r.width, r.height].map(Math.round).join('x');}); const before = await size(); await page.fill('#category-overview-search', '內分'); await wait(200); check(await size() === before && await page.locator('.category-overview-card:visible').count() === 14, w + ': searching keeps the window as it is', J([before, await size(), await page.locator('.category-overview-card:visible').count()]));
    await page.fill('#category-overview-search', ''); await page.locator('.category-overview-card', {hasText: '心血管用藥1'}).first().click(); await wait(400); check(await page.evaluate(() => activeCategoryFilterId) === 'k1' && !await page.evaluate(() => document.getElementById('categoryOverviewModal').classList.contains('active')), w + ': a click shows its notes', ''); await page.evaluate(() => showAllNotes?.()).catch(() => {}); await page.evaluate(() => {if (activeCategoryFilterId) applyCategoryFilter(null);}).catch(() => {}); await wait(200);
}
await page.setViewportSize({width: 1280, height: 1000}); await page.evaluate(() => openCategoryOverviewModal()); await wait(400); await page.click('#category-manager-more > summary'); await wait(300); check(await page.locator('.category-manager-row:visible').count() === 70, '改名或刪除 is one click away', ''); await page.evaluate(() => closeCategoryOverviewModal());

/* ---- 10. one green: no blue or violet button in any window ---- */
const odd = await page.evaluate(async () => {
    const hue = c => {const m = /rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?/.exec(c); if (!m || m[4] === '0') return null; const [r, g, b] = m.slice(1, 4).map(v => v / 255), max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min; if (d < .06 || d / (1 - Math.abs(max + min - 1) || 1) < .28) return null; return Math.round((max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60);};
    const found = new Set(), blue = h => h !== null && h > 195 && h < 320;
    for (const box of [document.querySelector('.top-bar'), document.querySelector('.drive-workspace'), document.getElementById('note-reader-dock'), ...document.querySelectorAll('.modal-overlay')]) {
        const was = box.style.cssText; if (box.classList.contains('modal-overlay')) box.style.cssText += ';display:flex!important;opacity:1;visibility:visible';
        for (const el of box.querySelectorAll('button, summary, h3, .btn-save')) {if (el.closest('.image-viewer-close, #editor-palette, #modal-text, .category-overview-grid, .category-assign-list, [data-palette], .note-keyboard')) continue; const s = getComputedStyle(el); if (!el.offsetWidth) continue; for (const p of ['backgroundColor', 'color', 'borderTopColor']) if (p !== 'borderTopColor' || parseFloat(s.borderTopWidth)) if (blue(hue(s[p]))) found.add((box.id || box.className) + ' ' + (el.id || el.className || el.textContent.trim().slice(0, 12)) + ' ' + p + ' ' + s[p]);}
        box.style.cssText = was;
    }
    return [...found];
});
check(!odd.length, 'no blue or violet buttons or titles', J(odd));

// 右鍵小工具列、查結構（沒有 AI）、打開摺疊區時的捲動. Run: node test/harness.mjs test/quick-menu.js   (SHOTS=/tmp/x keeps screenshots)
const shots = process.env.SHOTS, shot = async name => {if (shots) await page.screenshot({path: shots + '/' + name + '.png'});};
const cors = {'access-control-allow-origin': '*', 'content-type': 'application/json'};
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
await page.setViewportSize({width: 1000, height: 900});
const LINES = '<p>Omeprazole 是 PPI，抑制 H+/K+ ATPase。</p>' + Array.from({length: 14}, (_, i) => '<p>第 ' + (i + 1) + ' 行：弱鹼性藥物在胃壁細胞的分泌小管累積後活化，形成雙硫鍵。</p>').join('');
let made = 0;
const edit = async (html = LINES) => {
    const id = 'qm-' + ++made;
    await page.evaluate(([id, html]) => {if (document.getElementById('noteModal').classList.contains('active')) closeModal(); notesData.unshift({id, title: '', text: html, categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); openEditModal(id);}, [id, html]);
    await page.waitForTimeout(600); return id;
};
const select = (line, from, to, endLine = line) => page.evaluate(([line, from, to, endLine]) => {
    const ps = document.querySelectorAll('#modal-text p'), text = p => {const w = document.createTreeWalker(p, NodeFilter.SHOW_TEXT); return w.nextNode();}, r = document.createRange(); document.getElementById('modal-text').focus();
    ps[line].scrollIntoView({block: 'nearest'}); r.setStart(text(ps[line]), from); r.setEnd(text(ps[endLine]), to); const s = getSelection(); s.removeAllRanges(); s.addRange(r); const b = r.getClientRects()[0]; return {x: b.left + b.width / 2, y: b.top + b.height / 2, right: b.right};}, [line, from, to, endLine]);
const right = async at => {await page.waitForTimeout(60); await page.mouse.click(at.x, at.y, {button: 'right'}); await page.waitForTimeout(120);};
const press = async sel => {await page.click('#quick-menu ' + sel); await page.waitForTimeout(80);};
const q = name => '[data-quick="' + name + '"]';
const line = n => page.evaluate(n => document.querySelectorAll('#modal-text p')[n].innerHTML, n);
const chosen = () => page.evaluate(() => getSelection().toString());
const open = () => page.evaluate(() => noteQuickMenu.isOpen());
const keyboard = () => page.evaluate(() => {const k = document.getElementById('note-floating-keyboard'); return !!k && !k.hidden;});
const free = () => page.evaluate(() => {const m = document.getElementById('quick-menu').getBoundingClientRect(); return [...getSelection().getRangeAt(0).getClientRects()].every(r => r.bottom <= m.top || r.top >= m.bottom || r.right <= m.left || r.left >= m.right) && m.top >= 0 && m.left >= 0 && m.right <= innerWidth && m.bottom <= innerHeight;});

/* ---- placing ---- */
await edit();
const placed = [];
for (const [a, from, to, b] of [[0, 0, 10, 0], [4, 6, 12, 4], [14, 7, 12, 14], [14, 30, 34, 14], [2, 0, 9, 7], [0, 0, 4, 14]]) {
    const at = await select(a, from, to, b); await right(at);
    placed.push({ok: await open() && ((b - a > 10) || await free()), chosen: (await chosen()).length > 0}); await shot('place-' + a + '-' + b);
    await page.keyboard.press('Escape');
}
check(placed.every(p => p.ok && p.chosen), 'the bar never lies on the selected words and stays inside the window', JSON.stringify(placed));
const size = await (async () => {await right(await select(4, 6, 12)); return page.evaluate(() => {const r = document.getElementById('quick-menu').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)];});})();
check(size[0] <= 310 && size[1] <= 84, 'the bar is small: ' + size.join(' × '));
await page.keyboard.press('Escape');
check(!await open() && await page.evaluate(() => document.getElementById('noteModal').classList.contains('active')), 'Esc closes the bar only, not the editor');

/* ---- bold, underline, size, colours: several in a row on the same words ---- */
let at = await select(4, 6, 12), word = await chosen();
await right(at); await press(q('bold')); await press(q('underline')); await press(q('bigger'));
let html = await line(4);
check(/<b>/.test(html) && /<u>/.test(html) && /size="4"/.test(html) && await open() && await chosen() === word, 'bold + underline + larger, bar still open, words still selected: ' + html);
check(await page.evaluate(() => document.querySelector('[data-quick="bold"]').classList.contains('on')), 'the bold button shows that it is on');
await press(q('smaller')); await press(q('bold')); await press(q('underline')); html = await line(4);
check(html === '第 4 行：弱鹼性藥物在胃壁細胞的分泌小管累積後活化，形成雙硫鍵。', 'the same buttons take it off again, exactly the normal text: ' + html);
await press('[data-colour="#2563eb"]'); await press('[data-colour="#bbf7d0"]'); html = await line(4);
check(/#2563eb/i.test(html) && /187, 247, 208/.test(html), 'one click = text colour, one click = highlighter: ' + html); await shot('colours');
await press(q('clear:textColor')); await press(q('clear:bgColor')); html = await line(4);
check(!/2563eb|187, 247, 208/i.test(html) && html.replace(/<[^>]+>/g, '') === '第 4 行：弱鹼性藥物在胃壁細胞的分泌小管累積後活化，形成雙硫鍵。', 'the crossed-out dots take the colours off: ' + html);
await press(q('last:textColor')); html = await line(4);
check(/#2563eb/i.test(html), 'the A button uses the last colour again: ' + html);
await press(q('last:textColor')); check(!/#2563eb/i.test(await line(4)), 'and once more takes it off');
await press(q('more:textColor')); await shot('more');
check(await page.$$eval('#quick-menu .quick-extra .quick-swatch', b => b.length) >= 5 && await free(), '▾ shows the other colours, still not on the words');
await press('[data-colour="#8b5e34"]'); check(/#8b5e34/i.test(await line(4)), 'a colour from ▾ is used');
await press(q('undo')); check(!/#8b5e34/i.test(await line(4)), 'the undo button takes one step back'); await press(q('redo')); check(/#8b5e34/i.test(await line(4)), 'the redo button');
await page.keyboard.press('Escape'); await page.keyboard.press('Control+z'); await page.waitForTimeout(100);
check(!/#8b5e34/i.test(await line(4)), 'Ctrl+Z works as well');
check(await page.evaluate(() => !editorColorMemory.textColor.includes('#2563eb')), 'fixed colours do not join the saved colours');

// 自選顏色: the browser's colour window (its choice is imitated here)
at = await select(7, 6, 12); await right(at); await press(q('more:bgColor')); await press(q('custom:bgColor'));
await page.evaluate(() => {const i = document.getElementById('bgColor'); i.value = '#ffe4b5'; i.dispatchEvent(new Event('input', {bubbles: true})); i.dispatchEvent(new Event('change', {bubbles: true}));}); await page.waitForTimeout(150);
check(/255, 228, 181/.test(await line(7)) && await page.evaluate(() => editorColorMemory.bgColor.includes('#ffe4b5')), 'a colour of one\'s own: used at once and saved: ' + await line(7)); await page.keyboard.press('Escape'); await page.keyboard.press('Escape');
if (!await page.evaluate(() => document.getElementById('noteModal').classList.contains('active'))) await edit();

/* ---- beside the selection ---- */
at = await select(6, 6, 12); await right({x: at.right + 6, y: at.y});
check(await chosen() === word && await open(), 'a right-click a few pixels beside the words still means these words'); await page.keyboard.press('Escape');

/* ---- arrow, indent, list, 摺疊區 without a selection ---- */
const spot = async n => {const b = await page.locator('#modal-text p, #modal-text li').nth(n).boundingBox(); return {x: b.x + 150, y: b.y + b.height / 2};};
await page.evaluate(() => getSelection().removeAllRanges());
await right(await spot(3));
check(await open() && await page.evaluate(() => document.querySelector('[data-colour="#2563eb"]').disabled && !document.querySelector('[data-quick="arrow"]').disabled), 'without selected words: the bar opens too, the colours are off');
await press(q('arrow'));
let arrows = await page.evaluate(() => {const c = getArrowNoteContext(); return {arrow: !!c?.arrow, text: c?.item?.textContent.slice(0, 5), on: document.querySelector('[data-quick="arrow"]').classList.contains('on')};});
check(arrows.arrow && arrows.text === '第 3 行' && arrows.on, 'arrow note on the clicked line', JSON.stringify(arrows));
await page.keyboard.press('Escape');
await page.evaluate(() => {document.getElementById('modal-text').innerHTML = '<ul data-arrow-notes="1" style="list-style-type:\'↳ \'"><li>甲</li><li>乙</li></ul><p>最後</p>'; prepareArrowNoteLists();});
{const b = await page.locator('#modal-text li').nth(1).boundingBox(); await right({x: b.x + 8, y: b.y + b.height / 2});}
await press(q('in')); const deeper = await page.evaluate(() => !!document.querySelector('#modal-text ul ul')); await press(q('out')); const back = await page.evaluate(() => !document.querySelector('#modal-text ul ul'));
check(deeper && back, 'arrow one level in, one level out'); await page.keyboard.press('Escape');
await edit(); at = await select(3, 0, 8, 5); await right(at); await press(q('fold'));
let fold = await page.evaluate(() => {const f = document.querySelector('#modal-text .note-fold'); return f && {lines: f.querySelectorAll('.note-fold-body p').length, caret: f.querySelector('.note-fold-title').contains(getSelection().anchorNode), bar: noteQuickMenu.isOpen()};});
check(fold && fold.lines === 3 && fold.caret && !fold.bar, '摺疊區 from the bar takes the selected lines, caret in the title', JSON.stringify(fold));

/* ---- symbol keyboard ---- */
await edit(); await page.evaluate(() => getSelection().removeAllRanges());
at = await spot(6); await right(at); const first = [await open(), await keyboard()]; await right(at); const second = [await open(), await keyboard()]; await right(at); const third = [await open(), await keyboard()];
check(JSON.stringify([first, second, third]) === '[[true,false],[false,true],[false,false]]', 'right-click = bar, again = symbol keyboard, again = closed', JSON.stringify([first, second, third]));
await right(at); await press(q('keyboard')); check(await keyboard() && !await open(), 'the ⌨ button opens the keyboard');
at = await select(2, 6, 12); await right(at); check(await open() && await keyboard(), 'keyboard open: right-click on selected words still gives the bar');
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(100); check(!await keyboard(), 'Esc closes the keyboard');
at = await select(2, 6, 12); await right({x: at.x, y: (await spot(12)).y}); check(await open() && (await chosen()) === '', 'right-click far from the selection: the caret goes there'); await page.keyboard.press('Escape');
const shift = await page.evaluate(() => {const e = new MouseEvent('contextmenu', {bubbles: true, cancelable: true, shiftKey: true}); document.querySelector('#modal-text p').dispatchEvent(e); return e.defaultPrevented;});
check(!shift && !await open(), 'Shift + right-click stays the browser\'s own menu');

/* ---- cut, copy, paste ---- */
at = await select(5, 6, 12); await right(at); await press(q('cut')); check(!(await line(5)).includes(word) && !await open(), 'cut');
await right(await spot(8)); await press(q('paste')); await page.waitForTimeout(400); check((await line(8)).replace(/<[^>]+>/g, '').includes(word), 'paste at the clicked place: ' + await line(8));
at = await select(0, 0, 10); await right(at); await press(q('copy')); check(await page.evaluate(() => navigator.clipboard.readText()) === 'Omeprazole', 'copy');
await page.evaluate(async () => {const c = document.createElement('canvas'); c.width = 40; c.height = 30; c.getContext('2d').fillRect(0, 0, 40, 30); const b = await new Promise(r => c.toBlob(r)); await navigator.clipboard.write([new ClipboardItem({'image/png': b})]);});
await right(await spot(10)); await press(q('paste')); await page.waitForTimeout(700); check(await page.$$eval('#modal-text img[data-inline-image]', i => i.length) === 1, 'a copied picture is pasted too');
await right(await spot(2)); await page.keyboard.type('x'); check(!await open(), 'typing closes the bar');
await right(await select(2, 6, 12)); await page.mouse.wheel(0, 60); await page.waitForTimeout(100); check(!await open(), 'the wheel closes the bar');
check(await page.evaluate(() => {const before = serializeEditorContent(); return !/quick-/.test(before);}), 'nothing of the bar gets into the note');

/* ---- selected table cells ---- */
await edit('<p>表</p><p>後</p>'); await select(1, 0, 1);
await page.evaluate(() => {rememberEditorSelection(); insertTableAtEditorRange(createNoteTableElement(2, 2, false)); prepareNoteTablesInEditor(); [...document.querySelectorAll('#modal-text td')].forEach((c, i) => {c.textContent = '甲乙丙丁'[i];});}); await page.waitForTimeout(200);
{const cells = page.locator('#modal-text td'), a = await cells.nth(0).boundingBox(), b = await cells.nth(3).boundingBox();
    await page.evaluate(() => handleNoteTableAction(document.querySelector('#modal-text .note-table-block'), 'select-mode'));
    await page.mouse.move(a.x + 12, a.y + 12); await page.mouse.down(); await page.mouse.move(b.x + 20, b.y + 14, {steps: 6}); await page.mouse.up(); await page.waitForTimeout(150);
    const picked = await page.evaluate(() => getBulkFormatTableCells().length); await right({x: b.x + 20, y: b.y + 14});
    if (picked) {await press('[data-colour="#16a34a"]'); check(await page.$$eval('#modal-text td', t => t.filter(c => /16a34a/i.test(c.innerHTML)).length) === picked, 'all ' + picked + ' selected table cells get the colour'); await page.keyboard.press('Escape');}
    else check(false, 'table cells could not be selected');}

/* ---- pictures and tables (v56): the bar beside them, and what the right button gives ---- */
const TABLE = '<div class="note-table-block" data-note-table="1"><div class="note-table-scroll"><table><tbody><tr><th>藥</th><th>機轉</th></tr><tr><td>甲</td><td>乙</td></tr></tbody></table></div></div>';
const picture = await page.evaluate(() => {const c = document.createElement('canvas'); c.width = 400; c.height = 220; c.getContext('2d').fillRect(0, 0, 400, 220); return '<img class="inline-note-image image-size-md image-align-inline" data-inline-image="1" src="' + c.toDataURL() + '" alt="">';});
const bar = () => page.evaluate(() => {
    const b = document.getElementById('object-tools'), r = b.getBoundingClientRect(), editor = document.getElementById('modal-text'), hit = [];
    const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let n; (n = walker.nextNode());) {if (!n.data.replace(/\u200B/g, '').trim()) continue; range.selectNodeContents(n); for (const q of range.getClientRects()) if (q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom) hit.push(n.data.slice(0, 12));}
    for (const o of editor.querySelectorAll('img, table')) {const q = o.getBoundingClientRect(); if (q.right > r.left && q.left < r.right && q.bottom > r.top && q.top < r.bottom) hit.push(o.tagName);}
    return {open: !b.hidden, kind: b.className, hit, top: Math.round(r.top), box: [Math.round(r.left), Math.round(r.right)], size: [r.width, r.height].map(Math.round)};});
const names = () => page.$$eval('#quick-menu [data-quick]', b => b.map(x => x.dataset.quick).join(' '));
await edit('<p>前一行的字</p><p>' + picture + '</p><p>後一行的字</p>' + TABLE + '<p>最後</p>' + LINES); await page.waitForTimeout(300);
for (const width of [700, 1000, 1280, 1900]) {
    await page.setViewportSize({width, height: 900}); await page.waitForTimeout(250);
    await page.click('#modal-text img'); await page.waitForTimeout(120); const a = await bar(); if (width === 1000) await shot('picture-bar');
    await page.click('#modal-text td'); await page.waitForTimeout(120); const b = await bar(); if (width === 1000) await shot('table-bar');
    check(a.open && a.kind === 'object-picture' && !a.hit.length && b.open && b.kind === 'object-table' && !b.hit.length && a.box[0] >= 0 && b.box[0] >= 0, width + ' px: the picture bar and the table bar lie on no text, picture or table', JSON.stringify({a, b}));
}
await page.setViewportSize({width: 1000, height: 900}); await page.waitForTimeout(250);
await page.click('#modal-text p'); await page.waitForTimeout(120); check(!(await bar()).open, 'a click in the text closes the bar');
{await page.click('#modal-text td'); await page.waitForTimeout(120); const before = await bar(); await page.evaluate(() => {document.getElementById('modal-text').scrollTop = 60;}); await page.waitForTimeout(120); const after = await bar();
    check(before.top - after.top > 30, 'it follows when the text scrolls', JSON.stringify([before.top, after.top])); await page.evaluate(() => {document.getElementById('modal-text').scrollTop = 0;});}
const rowsCols = () => page.evaluate(() => {const t = document.querySelector('#modal-text table'); return t && [t.rows.length, t.rows[0].cells.length].join('×');});
await page.click('#modal-text td'); await page.waitForTimeout(100); await page.click('#object-tools [data-table-action="row-below"]'); await page.click('#object-tools [data-table-action="col-right"]'); check(await rowsCols() === '3×3', 'the bar beside the table adds a row and a column: ' + await rowsCols());
await page.click('#editor-undo'); await page.waitForTimeout(150); check(await rowsCols() === '3×2', '↶ takes one step back: ' + await rowsCols()); await page.click('#editor-undo'); await page.waitForTimeout(150); check(await rowsCols() === '2×2', 'and one more: ' + await rowsCols());

await page.click('#modal-text td', {button: 'right'}); await page.waitForTimeout(150); let given = await names(); await shot('right-table');
check(/table:row-above/.test(given) && /table:merge-cells/.test(given) && /table:delete-table/.test(given) && /paste/.test(given) && !/last:textColor/.test(given), 'right-click in a table: table tools: ' + given);
check((await page.evaluate(() => document.getElementById('quick-menu').getBoundingClientRect().height)) <= 60, 'only two rows');
await press(q('table:col-left')); check(await rowsCols() === '2×3' && await open(), 'a column from the right-click bar, which stays open'); await press(q('undo')); check(await rowsCols() === '2×2', 'undo in the same bar'); await page.keyboard.press('Escape');
await page.evaluate(() => {const c = document.querySelector('#modal-text td').firstChild, r = document.createRange(); document.querySelector('#modal-text td').focus(); r.selectNodeContents(c); const s = getSelection(); s.removeAllRanges(); s.addRange(r); rememberEditorSelection();});
{const b = await page.evaluate(() => {const r = getSelection().getRangeAt(0).getBoundingClientRect(); return {x: r.left + r.width / 2, y: r.top + r.height / 2};}); await right(b); given = await names(); check(/last:textColor/.test(given) && !/table:/.test(given), 'words selected in a cell: the normal bar'); await page.keyboard.press('Escape');}
{const a = await page.locator('#modal-text th').nth(0).boundingBox(), b = await page.locator('#modal-text td').nth(0).boundingBox(); await page.mouse.click(a.x + 9, a.y + 9); await page.keyboard.down('Shift'); await page.mouse.click(b.x + 9, b.y + 9); await page.keyboard.up('Shift'); await page.waitForTimeout(100);
    await right({x: b.x + 14, y: b.y + 14}); given = await names(); await shot('right-cells'); check(/table:merge-cells/.test(given) && /last:textColor/.test(given), 'several cells selected: table tools and colours'); await press(q('table:merge-cells'));
    check(await page.evaluate(() => document.querySelector('#modal-text th').rowSpan === 2 && /藥/.test(document.querySelector('#modal-text th').textContent) && /甲/.test(document.querySelector('#modal-text th').textContent)), 'merge from the right-click bar keeps both texts'); await page.keyboard.press('Escape');}

const pictureClass = () => page.evaluate(() => document.querySelector('#modal-text img')?.className.match(/image-size-\w+/)?.[0]);
await page.click('#modal-text img', {button: 'right'}); await page.waitForTimeout(150); given = await names(); await shot('right-picture');
check(/^picture:edit picture:larger picture:smaller cut copy/.test(given) && /picture:delete$/.test(given) && !/last:/.test(given), 'right-click on a picture: picture tools: ' + given);
await press(q('picture:larger')); check(await pictureClass() === 'image-size-lg' && await open(), 'larger, bar still open: ' + await pictureClass()); await press(q('picture:smaller')); await press(q('picture:smaller')); check(await pictureClass() === 'image-size-sm', 'smaller twice: ' + await pictureClass());
await press(q('cut')); check(!await page.$('#modal-text img') && !await open(), 'cut takes the picture out');
{const b = await page.evaluate(() => {const p = [...document.querySelectorAll('#modal-text p')].find(x => x.textContent === '最後'), r = document.createRange(); r.selectNodeContents(p); const q = r.getBoundingClientRect(); return {x: q.right + 20, y: q.top + q.height / 2};}); await right(b); await press(q('paste')); await page.waitForTimeout(600);
    check(await page.evaluate(() => {const i = document.querySelector('#modal-text img'); return !!i && /最後/.test(i.closest('p, div')?.textContent || i.parentElement.textContent) && i.matches('[data-inline-image="1"]');}), 'and paste puts it at another place');}
await page.click('#modal-text img', {button: 'right'}); await page.waitForTimeout(150); await press(q('picture:delete')); check(!await page.$('#modal-text img') && !await open(), 'delete');
await page.keyboard.press('Control+z'); await page.waitForTimeout(150); check(!!await page.$('#modal-text img'), 'Ctrl+Z brings it back');
await page.click('#modal-text img', {button: 'right'}); await page.waitForTimeout(150); await press(q('picture:edit')); await page.waitForTimeout(700); check(await page.evaluate(() => noteImageEditor.isOpen() && document.getElementById('object-tools').hidden), '編輯／標記 opens the picture studio, the bar is gone');
await page.keyboard.press('Escape'); await page.waitForTimeout(300); if (await page.evaluate(() => noteImageEditor.isOpen())) await page.evaluate(() => noteImageEditor.close()); await page.waitForTimeout(500);
check(await page.evaluate(() => !/object-|quick-|note-table-controls|controls-open/.test(serializeEditorContent())), 'nothing of the bars gets into the note');
check(await page.evaluate(() => {const row = [...document.querySelectorAll('.toolbar-row-main > button')].map(b => b.dataset.toolLabel); return row.indexOf('減少一層') >= 0 && row.indexOf('增加一層') === row.indexOf('減少一層') + 1;}), '減少一層 then 增加一層, as in the right-click bar');
await page.evaluate(() => {if (document.getElementById('noteModal').classList.contains('active')) closeModal();}); await page.waitForTimeout(300);

/* ---- 紀錄與還原: one window ---- */
await edit('<p>第一版</p>'); await page.click('#modal-text p'); await page.keyboard.press('End'); await page.keyboard.type('加字'); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
await page.click('#fab-history'); await page.waitForTimeout(200); const boxOf = () => page.evaluate(() => {const r = document.querySelector('.records-content').getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join();}), box0 = await boxOf();
await page.click('#history-list [data-args*="version"]'); await page.waitForTimeout(150); await shot('records');
check(await page.evaluate(() => noteRecords.tab() === 'version' && document.querySelectorAll('[data-recovery-entry]').length === 1 && /第一版/.test(document.querySelector('[data-recovery-preview]').textContent)), 'from 編輯紀錄 straight to the versions of that note');
await page.click('[data-recovery-restore]'); await page.waitForFunction(() => /已還原/.test(document.querySelector('[data-recovery-message]').textContent), null, {timeout: 5000}); check(await page.evaluate(id => notePlainText(notesData.find(n => n.id === id).text).trim() === '第一版', 'qm-' + made), 'the version is back');
const sizes = []; for (const tab of ['history', 'trash', 'backup', 'version']) {await page.click('[data-records-tab="' + tab + '"]'); await page.waitForTimeout(250); sizes.push(await boxOf());} check(sizes.every(b => b === box0), 'the window keeps its size on every tab', sizes.join(' | '));
await page.keyboard.press('Escape'); check(await page.isHidden('#recordsModal.active'), 'Esc closes it');
await page.evaluate(id => deleteNote(id), 'qm-' + made); await page.waitForTimeout(400); await page.click('#fab-history'); await page.click('#history-list [data-args*="trash"]'); await page.waitForTimeout(150); await page.click('[data-recovery-restore]'); await page.waitForTimeout(500);
check(await page.evaluate(id => notesData.some(n => n.id === id), 'qm-' + made), 'a deleted note comes back from the trash tab'); await page.keyboard.press('Escape');
await page.evaluate(() => {notesData = notesData.filter(n => !/^qm-/.test(n.id)); filterNotes();});

/* ---- 查結構: no AI ---- */
const asked = [];
await page.context().route(/pubchem\.ncbi\.nlm\.nih\.gov|wikidata\.org|googleapis\.com\/v1beta/, route => {
    const url = decodeURIComponent(route.request().url()); asked.push(url); const reply = body => route.fulfill({status: 200, headers: cors, body: JSON.stringify(body)});
    if (url.includes('/PNG')) return route.fulfill({status: 200, headers: {...cors, 'content-type': 'image/png'}, body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')});
    if (/name\/omeprazole\//i.test(url) || /cid\/4594\//.test(url)) return reply({PropertyTable: {Properties: [{CID: 4594, Title: 'Omeprazole', MolecularFormula: 'C17H19N3O3S'}]}});
    if (url.includes('autocomplete')) return reply({dictionary_terms: {compound: ['omeprazole', 'Omeprazole sulfone']}});
    if (url.includes('list=search')) return reply({query: {search: /奧美拉唑/.test(url) ? [{title: 'Q1'}, {title: 'Q2'}] : /毛地黃/.test(url) ? [{title: 'Q2'}] : []}});
    if (url.includes('wbgetentities')) return reply({entities: {Q1: {labels: {en: {value: 'omeprazole'}, 'zh-tw': {value: '奧美拉唑'}}}, Q2: {labels: {en: {value: 'digitoxin'}, zh: {value: '洋地黃毒苷'}}}}});
    if (url.includes('wbgetclaims')) return reply({claims: {P662: [{rank: 'normal', mainsnak: {datavalue: {value: '4594'}}}]}});
    return route.fulfill({status: 404, headers: cors, body: '{}'});
});
const result = async () => {await page.waitForFunction(() => !document.querySelector('#structure-result .structure-wait') && document.getElementById('structure-result')?.textContent, null, {timeout: 8000}); return page.evaluate(() => ({caption: document.querySelector('#structure-result figcaption')?.textContent || '', near: [...document.querySelectorAll('[data-near]')].map(b => b.textContent), text: document.getElementById('structure-result').textContent}));};
const look = async name => {await page.fill('#structure-name', name); await page.press('#structure-name', 'Enter'); return result();};
await page.evaluate(() => {notesData.unshift({id: 'qm-read', title: '', text: '<p><b>Omeprazole</b> 是弱鹼性的前驅藥。</p>' + Array.from({length: 30}, (_, i) => '<p>第 ' + i + ' 段：這是一段很長的文字，用來確認複製的時候不會被切掉。</p>').join(''), categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); window.scrollTo(0, 0);}); await page.waitForTimeout(300);
const choose = sel => page.evaluate(sel => {const el = document.querySelector('#text-qm-read ' + sel) || document.getElementById('text-qm-read'), r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); const b = [...r.getClientRects()].find(b => b.width > 5); return {x: b.left + 20, y: b.top + b.height / 2};}, sel);
at = await choose('b'); await right(at); await shot('reading');
check(await page.$$eval('#quick-menu button', b => b.map(x => x.textContent.trim()).join('|')) === '查結構|複製' && await free(), 'reading: a small bar with 查結構 and 複製, not on the words');
await right(at); check(!await open(), 'reading: right-click again leaves the browser\'s own menu');
await right(at); await press(q('structure')); let found = await result(); await shot('structure');
check(/Omeprazole/.test(found.caption) && /CID 4594/.test(found.caption), '查結構 shows the structure at once: ' + found.caption);
await page.click('[data-structure="stick"]'); await page.waitForFunction(() => /已貼到筆記/.test(document.querySelector('[data-structure="stick"]').textContent), null, {timeout: 10000});
check(!!await page.$('#text-qm-read .ai-sticky-star'), '貼成便條紙 puts the star on the paragraph');
check(/Omeprazole/.test((await look('奧美拉唑')).caption), 'a Chinese name is found through Wikidata');
found = await look('毛地黃'); check(!found.caption && found.near.join() === 'digitoxin', 'no exact match: similar names are offered, nothing is guessed: ' + JSON.stringify(found.near));
found = await look('omeprazol'); check(!found.caption && found.near[0] === 'omeprazole', 'a typing mistake: ' + JSON.stringify(found.near));
await page.click('[data-near="omeprazole"]'); check(/CID 4594/.test((await result()).caption), 'clicking the name looks it up');
check(/Omeprazole/.test((await look('Omeprazole（奧美拉唑）的機轉')).caption), 'a name inside other words is found');
check(/查不到/.test((await look('質子幫浦抑制劑')).text), 'a drug class: says that there is no single structure');
check(!asked.some(u => /googleapis\.com\/v1beta/.test(u)) && !asked.some(u => /弱鹼性/.test(u)), 'no AI is asked; only the chosen words are sent');
await page.click('[data-structure="close"]');
at = await choose('none'); await right(at); await press(q('copy')); const copied = await page.evaluate(() => navigator.clipboard.readText());
check(copied.length > 900 && copied.includes('第 29 段'), 'copy takes the whole selection (' + copied.length + ' characters)');
check(await page.evaluate(() => !/問 ?AI|Gemini/.test(document.body.innerText) && !document.querySelector('#ai-panel, .ai-dock-button')), 'no 問 AI left on the page');

/* ---- old AI settings are cleaned up ---- */
drive.add({name: 'nd-ai-settings.json', mimeType: 'application/json', content: '{"key":"old"}', parents: [[...drive.files.values()].find(f => f.name === '藥學筆記雲端工作台').id]});
await page.evaluate(() => {localStorage.setItem('nd-ai-key', 'old'); localStorage.setItem('nd-ai-limit', '1500'); return notePersistence.flush();}); await page.waitForTimeout(1500);
await page.reload(); await signInAndWait(page);
await page.waitForFunction(() => localStorage.getItem('nd-ai-key') === null, null, {timeout: 40000}).catch(() => {});
check(await page.evaluate(() => localStorage.getItem('nd-ai-key') === null && localStorage.getItem('nd-ai-limit') === null) && [...drive.files.values()].filter(f => f.name === 'nd-ai-settings.json').every(f => f.trashed), 'the old AI key is removed from the browser and its file goes to the Drive trash');

/* ---- a fold at the end of the page ---- */
for (const [w, h] of [[390, 780], [1000, 900]]) {
    await page.setViewportSize({width: w, height: h});
    await page.evaluate(() => {notesData = notesData.filter(n => !/^qm/.test(n.id)); document.getElementById('search-input').value = ''; const body = n => Array.from({length: n}, (_, i) => '<div>選項 ' + i + '：說明說明說明說明</div>').join('');
        notesData.unshift({id: 'qm-fold' + innerWidth, title: '', text: '<p>題目</p><details><summary>原題｜短</summary><div>' + body(8) + '</div></details><details><summary>原題｜長</summary><div>' + body(70) + '</div></details>', categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); notesData = notesData.slice(0, 1).concat(notesData.slice(1)); filterNotes();});
    await page.waitForTimeout(500);
    // only this note on the page, so its fold is at the very end
    await page.evaluate(() => {document.querySelectorAll('#note-list .note-item').forEach(i => {if (!/^qm-fold/.test(i.dataset.id)) i.style.display = 'none';}); document.querySelectorAll('#note-list summary')[1].closest('details').style.display = 'none'; const spacer = document.createElement('div'); spacer.style.height = '700px'; spacer.id = 'spacer'; document.querySelector('#note-list .note-text').prepend(spacer);});
    const summary = page.locator('#note-list summary').first(), seen = () => page.evaluate(() => {const d = document.querySelector('#note-list details').getBoundingClientRect(), last = document.querySelector('#note-list details > div > div:last-child').getBoundingClientRect(); return {top: Math.round(d.top), last: Math.round(last.bottom), room: innerHeight - noteBrowse.bottomInset(), y: Math.round(scrollY)};});
    await page.evaluate(() => window.scrollTo(0, 1e6)); await page.waitForTimeout(200);
    await summary.click(); await page.waitForTimeout(1600); const one = await seen();
    await summary.click(); await page.waitForTimeout(500); await page.evaluate(() => window.scrollTo(0, 1e6)); await page.waitForTimeout(300);
    await summary.click(); await page.waitForTimeout(1600); const two = await seen(); await shot('fold-' + w);
    check(one.last <= one.room + 12 && two.last <= two.room + 12 && two.top > 0, w + ' px: opening a fold at the end of the page brings its whole text into view, every time', JSON.stringify({one, two}));
    await page.evaluate(() => {document.querySelectorAll('#note-list details')[1].style.display = '';}); await page.evaluate(() => window.scrollTo(0, 1e6)); await page.waitForTimeout(200);
    await page.locator('#note-list summary').nth(1).click(); await page.waitForTimeout(1600);
    const long = await page.evaluate(() => ({top: Math.round(document.querySelectorAll('#note-list summary')[1].getBoundingClientRect().top), inset: Math.round(savedNoteStickyTopInset())}));
    check(long.top >= -2 && long.top <= long.inset + 60, w + ' px: a fold taller than the screen starts at the top', JSON.stringify(long));
    // already visible: nothing moves
    await page.evaluate(() => {document.getElementById('spacer').style.height = '10px'; document.querySelectorAll('#note-list details').forEach(d => {d.open = false;}); window.scrollTo(0, 0);}); await page.waitForTimeout(300);
    await summary.click(); await page.waitForTimeout(1000); {const s = await seen(); check(s.y === 0 || s.last - 2 > s.room - 30, w + ' px: nothing moves when it can all be seen', JSON.stringify(s));}
}
/* ---- the same while editing ---- */
await edit('<p>題</p>' + Array.from({length: 30}, (_, i) => '<p>行 ' + i + '</p>').join('') + '<details><summary>看答案</summary><div>' + Array.from({length: 8}, (_, i) => '<div>答 ' + i + '</div>').join('') + '</div></details>');
await page.evaluate(() => {const e = document.getElementById('modal-text'); e.scrollTop = 1e6;}); await page.waitForTimeout(200);
{const t = await page.locator('#modal-text .note-fold-title').boundingBox(); await page.mouse.click(t.x + 6, t.y + t.height / 2); await page.waitForTimeout(1200);
    const s = await page.evaluate(() => {const f = document.querySelector('#modal-text .note-fold'), e = document.getElementById('modal-text').getBoundingClientRect(); return {open: f.classList.contains('open') || f.className, last: f.getBoundingClientRect().bottom, bottom: e.bottom};});
    check(s.last <= s.bottom + 2, 'editing: an opened fold moves into view too', JSON.stringify(s));}

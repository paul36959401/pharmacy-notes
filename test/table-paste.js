// Where pasted content goes when there is a table: into it only when the caret (or a selection of cells) is there. Run: node test/harness.mjs test/table-paste.js
await page.setViewportSize({width: 1280, height: 1000});
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
const T = '<div class="note-table-block" data-note-table="1"><div class="note-table-scroll"><table><tbody><tr><th>比較</th><th>甲法</th><th>乙法</th></tr><tr><td>適用</td><td>一室</td><td>二室</td></tr><tr><td>常數</td><td>僅需 k</td><td>需 k₁₀</td></tr></tbody></table></div></div>';
const OLD = '比較 甲法 乙法 適用 一室 二室 常數 僅需 k 需 k₁₀';
const put = (html, text) => page.evaluate(async ([html, text]) => {const items = {'text/plain': new Blob([text], {type: 'text/plain'})}; if (html) items['text/html'] = new Blob([html], {type: 'text/html'}); await navigator.clipboard.write([new ClipboardItem(items)]);}, [html, text]);
const KINDS = {
    'plain text': ['', '一般文字', /^一般文字$/], 'text with tabs': ['', '甲\t乙\n丙\t丁', /^甲 乙 丙 丁$/], 'web text': ['<p>網頁文字</p>', '網頁文字', /^網頁文字$/],
    'a table': ['<table><tr><td>A1</td><td>B1</td></tr><tr><td>A2</td><td>B2</td></tr></table>', 'A1\tB1\nA2\tB2', /^A1 B1 A2 B2$/],
    'text and a table': ['<p>前言</p><table><tr><td>A1</td><td>B1</td></tr></table><p>結尾</p>', '前言\nA1\tB1\n結尾', /^前言 A1 B1 結尾$/]};
let made = 0;
const start = async (tail = '<div><br></div>') => {const id = 'tp-' + ++made; await page.evaluate(([id, html]) => {if (document.getElementById('noteModal').classList.contains('active')) closeModal(); notesData.unshift({id, title: 't', text: html, categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); openEditModal(id);}, [id, '<div>前面</div>' + T + tail]); await page.waitForTimeout(450);};
const cells = page.locator('#modal-text table >> nth=0 >> td');
const below = async (button = 'left') => {const at = await page.evaluate(() => {const r = [...document.querySelectorAll('#modal-text > div')].pop().getBoundingClientRect(); return {x: r.left + 40, y: r.top + r.height / 2};}); await page.mouse.click(at.x, at.y, {button}); await page.waitForTimeout(80);};
const pick = async (from, to) => {const a = await cells.nth(from).boundingBox(), b = await cells.nth(to).boundingBox(); await page.mouse.click(a.x + 8, a.y + 8); await page.keyboard.down('Shift'); await page.mouse.click(b.x + 8, b.y + 8); await page.keyboard.up('Shift'); await page.waitForTimeout(60);};
const state = () => page.evaluate(() => {const e = document.getElementById('modal-text'), t = e.querySelector('table'), flat = x => x.replace(/[\s\u200B]+/g, ' ').trim(), nodes = [...e.childNodes]; return {table: flat(t.innerText), after: flat(nodes.slice(nodes.findIndex(n => n.contains(t)) + 1).map(n => n.innerText || n.data || '').join(' ')), frame: e.querySelectorAll('.table-active-cell, .table-cell-selected').length};});

/* ---- the caret is below the table: everything goes there, the table stays as it is ---- */
for (const [how, leave] of [
    ['click below', async () => {await cells.nth(5).click(); await below();}],
    ['arrow keys', async () => {await cells.nth(5).click(); await page.keyboard.press('End'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(80);}],
    ['cells were selected, then arrow keys', async () => {await pick(4, 5); await page.keyboard.press('End'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.waitForTimeout(80);}],
    ['cells were selected, then a click below', async () => {await pick(3, 5); await below();}]
]) {
    const wrong = [];
    for (const [name, [html, text, want]] of Object.entries(KINDS)) {await start(); await put(html, text); await leave(); const before = await state(); await page.keyboard.press('Control+v'); await page.waitForTimeout(200); const s = await state(); if (before.frame || s.table !== OLD || !want.test(s.after)) wrong.push([name, before.frame, s]);}
    check(!wrong.length, how + ': all kinds of content are pasted below, the table is untouched and its blue frame is gone', JSON.stringify(wrong));
}
await start(); await put(...KINDS['a table']); await cells.nth(5).click(); await below('right'); await page.click('#quick-menu [data-quick="paste"]'); await page.waitForTimeout(500);
{const s = await state(); check(s.table === OLD && KINDS['a table'][2].test(s.after), '貼上 in the right-click bar: also below', JSON.stringify(s));}
await page.keyboard.press('Control+z'); await page.waitForTimeout(150); {const s = await state(); check(s.table === OLD && s.after === '', 'Ctrl+Z takes it out again', JSON.stringify(s));}

/* ---- the caret is in a cell, or cells are selected: into the table, as before ---- */
await start(); await put(...KINDS['a table']); await cells.nth(1).click(); await page.keyboard.press('Control+v'); await page.waitForTimeout(200); {const s = await state(); check(s.table === '比較 甲法 乙法 適用 A1 B1 常數 A2 B2' && !s.after, 'caret in a cell: a table fills the cells from there', JSON.stringify(s));}
await start(); await put(...KINDS['plain text']); await cells.nth(1).click(); await page.keyboard.press('End'); await page.keyboard.press('Control+v'); await page.waitForTimeout(200); {const s = await state(); check(/一室一般文字/.test(s.table), 'caret in a cell: text goes into the cell', JSON.stringify(s));}
await start(); await put(...KINDS['plain text']); await pick(1, 2); await page.keyboard.press('Control+v'); await page.waitForTimeout(200); {const s = await state(); check(s.table === '比較 甲法 乙法 適用 一般文字 一般文字 常數 僅需 k 需 k₁₀', 'several cells selected: into each of them', JSON.stringify(s));}

/* ---- colours and bold after leaving the table; cells selected while the caret stays in the text ---- */
await start('<div>下面的字</div>'); await pick(1, 2); await below(); await page.keyboard.press('Home'); await page.keyboard.press('Shift+End'); await page.waitForTimeout(50); await page.keyboard.press('Control+b'); await page.waitForTimeout(150);
check(await page.evaluate(() => {const e = document.getElementById('modal-text'), heavy = x => parseInt(getComputedStyle(x).fontWeight) >= 600, last = [...e.querySelectorAll(':scope > div')].pop(), text = document.createTreeWalker(last, NodeFilter.SHOW_TEXT).nextNode().parentElement; return heavy(text) && ![...e.querySelectorAll('td')].slice(1, 3).some(c => heavy(document.createTreeWalker(c, NodeFilter.SHOW_TEXT).nextNode().parentElement));}), 'Ctrl+B after leaving the table: the selected words, not the cells of before');
await start('<div>下面的字</div>'); await below(); await cells.nth(1).click({button: 'right'}); await page.waitForTimeout(100); await page.click('#quick-menu [data-quick="table:select-mode"]'); await below(); {const a = await cells.nth(1).boundingBox(), b = await cells.nth(2).boundingBox(); await page.mouse.move(a.x + 9, a.y + 9); await page.mouse.down(); await page.mouse.move(b.x + 9, b.y + 9, {steps: 4}); await page.mouse.up(); await page.waitForTimeout(80);}
await page.click('#noteModal [data-palette-tap="textColor"]'); await page.waitForTimeout(250); check(await page.evaluate(() => getSelectedTableCells().length === 2 && [...document.querySelectorAll('#modal-text td')].slice(1, 3).every(c => /color/.test(c.outerHTML))), 'cells selected with the mouse while the caret stays in the text: coloured, and still selected');

/* ---- the caret is in a cell, but there are words around the pasted table (v68): nothing is lost, no cell is overwritten ---- */
for (const [name, html, text, want] of [
    ['words before and after', ...KINDS['text and a table'].slice(0, 2), /^前言 A1 B1 結尾$/],
    ['two tables', '<table><tr><td>A1</td><td>B1</td></tr></table><table><tr><td>A2</td><td>B2</td></tr></table>', 'A1\tB1\nA2\tB2', /^A1 B1 A2 B2$/],
    ['a formula in front', '<p><span data-note-math="inline">x^2</span></p><table><tr><td>A1</td><td>B1</td></tr></table>', 'x', /A1 B1/]]) {
    await start('<div>後面</div>'); await put(html, text); await cells.nth(1).click(); await page.keyboard.press('Control+v'); await page.waitForTimeout(250);
    const s = await state(); check(s.table === OLD && want.test(s.after.replace(/ ?後面$/, '')) && /後面$/.test(s.after), 'caret in a cell, ' + name + ': all of it below the table, the cells stay', JSON.stringify(s));
    await page.keyboard.press('Control+z'); await page.waitForTimeout(150); const u = await state(); check(u.table === OLD && u.after === '後面', '… and one Ctrl+Z takes it out', JSON.stringify(u));
}
await start(); await put(...KINDS['text and a table']); await pick(1, 2); await page.keyboard.press('Control+v'); await page.waitForTimeout(250); {const s = await state(); check(s.table === OLD && /^前言 A1 B1 結尾$/.test(s.after), 'several cells selected: below, too', JSON.stringify(s));}
await start(); await put('<table><caption>表一 標題</caption><tr><td>A1</td><td>B1</td></tr></table>', '表一 標題\nA1\tB1'); await below(); await page.keyboard.press('Control+v'); await page.waitForTimeout(250); {const s = await state(); check(/^表一 標題 A1 B1$/.test(s.after), 'the title of a pasted table is kept', JSON.stringify(s));}
// What Excel and Google Sheets put around their table is no text.
await start(); await put('<html><head><style>td{color:red}</style></head><body><!--StartFragment--><google-sheets-html-origin><style>td{x:1}</style><table><colgroup><col></colgroup><tbody><tr><td>A1</td><td>B1</td></tr></tbody></table></google-sheets-html-origin><!--EndFragment--></body></html>', 'A1\tB1'); await cells.nth(1).click(); await page.keyboard.press('Control+v'); await page.waitForTimeout(250); {const s = await state(); check(s.table === '比較 甲法 乙法 適用 A1 B1 常數 僅需 k 需 k₁₀' && !s.after, 'cells copied from Excel or Sheets still fill the cells', JSON.stringify(s));}

// 摺疊區 (src/app/32-note-folds.js). Run: node test/harness.mjs test/folds.js
const gray = 'margin:4px 0 6px 22px;padding:8px 16px;background-color:#f8fafc';
// Folds as Claude writes them into notes: text with <br>, one inside the other.
const OLD = '<div>重點</div><details style="margin:4px 0"><summary style="color:#475569">原題｜102-1 第 62 題</summary><div style="' + gray + '">最常使用的分室模式為何？<br>(A) 哺乳動物模式<br>(B) 鏈狀模式<details><summary style="color:#0f766e">看答案</summary><div>(A)</div></details></div></details>' +
    '<details>\n<summary>原題｜104-1 第 57 題</summary>\n<p>題目二</p>\n</details><div>最後一行</div>';
let turn = 0, id = '';
const set = async html => {   // a new note each time, so an earlier save can not get in the way
    if (await page.locator('#noteModal.active').count()) {await page.keyboard.press('Escape'); await page.waitForTimeout(100);}
    id = 'fold-' + (++turn);
    await page.evaluate(([html, id]) => {notesData = [...notesData, {id, title: '', text: html, categoryIds: [], createdAt: new Date().toISOString()}]; filterNotes(); autoSave(); noteBrowse.reveal(id);}, [html, id]);
    await page.waitForTimeout(100); await page.evaluate(id => openEditModal(id), id); await page.waitForSelector('#noteModal.active'); await page.waitForTimeout(120);
};
const saved = () => page.evaluate(() => serializeEditorContent({prepare: false}));
/* Caret in front of / behind the n-th place where `text` stands. */
const caret = (text, end = false) => page.evaluate(([text, end]) => {
    const w = document.createTreeWalker(document.getElementById('modal-text'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode()) && !n.data.includes(text)) { /* next */ }
    document.getElementById('modal-text').focus(); const at = n.data.indexOf(text) + (end ? text.length : 0); getSelection().collapse(n, at);
}, [text, end]);
const where = () => page.evaluate(() => {const s = getSelection(), n = s.anchorNode; const e = n.nodeType === 3 ? n.parentElement : n; return {title: !!e.closest('.note-fold-title'), body: !!e.closest('.note-fold-body'), text: (n.data ?? n.textContent).slice(0, 12), at: s.anchorOffset};});
const open = n => page.evaluate(n => noteFolds.setOpen(document.querySelectorAll('#modal-text .note-fold')[n], true), n);
const key = async (...keys) => {for (const k of keys) await page.keyboard.press(k);};
const plain = html => html.replace(/ style="[^"]*"/g, '');

await set(OLD);
check(await saved() === await page.evaluate(h => sanitizeNoteHtml(h), OLD), 'untouched folds are saved exactly as they were');
check(!(await page.evaluate(() => document.querySelector('#modal-text details'))) && await page.locator('#modal-text .note-fold').count() === 3, 'in the editor they are boxes you can type in');
check(await page.isHidden('#modal-text .note-fold-body >> nth=0'), 'folded at first');

/* the triangle; the title is text */
const title = page.locator('#modal-text .note-fold-title').first(), box = await title.boundingBox();
await page.mouse.click(box.x + 8, box.y + 12); check(await page.isVisible('#modal-text .note-fold-body >> nth=0'), 'click on the triangle opens');
await page.mouse.click(box.x + 8, box.y + 12); check(await page.isHidden('#modal-text .note-fold-body >> nth=0'), 'and folds again');
await page.mouse.click(box.x + 60, box.y + 12); check((await where()).title && await page.isHidden('#modal-text .note-fold-body >> nth=0'), 'click on the title only puts the caret there');
await caret('第 62 題', true); await page.keyboard.type(' 很 重要'); check((await saved()).includes('第 62 題 很 重要</summary>'), 'typing in the title, spaces too', await saved());

/* Backspace never takes a fold away */
await set(OLD); await caret('最後一行'); await key('Backspace', 'Backspace', 'Backspace');
let s = await saved(); check((s.match(/<details/g) || []).length === 3 && s.includes('最後一行') && s.includes('原題｜104-1') && (await where()).title, 'Backspace below a fold: nothing is removed at first, the caret goes to its title', s);
await set(OLD); await caret('原題｜102-1'); await key('Backspace'); s = await saved();
check(s === await page.evaluate(h => sanitizeNoteHtml(h), OLD) && (await where()).text.startsWith('重點') && (await where()).at === 2, 'Backspace at the start of the title: to the end of the line above', JSON.stringify(await where()));
await set(OLD); await open(0); await caret('最常使用'); await key('Backspace'); check(await saved() === await page.evaluate(h => sanitizeNoteHtml(h), OLD) && (await where()).title, 'Backspace at the start of the inside: to the title');
await set(OLD); await caret('重點', true); await key('Delete', 'Delete'); check(await saved() === await page.evaluate(h => sanitizeNoteHtml(h), OLD), 'Delete in front of a fold does nothing');
await set(OLD); await caret('第 62 題', true); await key('Delete'); await page.keyboard.type('。'); check((await saved()).includes('第 62 題。</summary>'), 'Delete at the end of the title does not pull the inside in');
await set('<div>上</div><div><br></div><details><summary>標題</summary><div>裡面</div></details><div><br></div><div>下</div>');
await caret('標題'); await key('Backspace'); await caret('下'); await key('ArrowUp', 'Backspace'); check(await saved() === '<div>上</div><details><summary>標題</summary><div>裡面</div></details><div>下</div>', 'empty lines around a fold can be removed', await saved());

/* Enter */
await set(OLD); await open(0); await caret('(A) 哺乳動物模式', true); await key('Enter'); await page.keyboard.type('新的一行'); s = await saved();
check((s.match(/background-color/g) || []).length === 1 && /哺乳動物模式<\/div><div>新的一行<\/div><div>\(B\) 鏈狀模式/.test(s), 'Enter inside a gray box makes a line, not a second box', s);
await key('Enter', 'Enter'); await page.keyboard.type('再一行'); s = await saved(); check(/新的一行<\/div><div><br><\/div><div>再一行/.test(s), 'an empty line in the middle is allowed', s);
await set('<details><summary>標題</summary><div>裡面</div></details>'); await open(0); await caret('裡面', true); await key('Enter', 'Enter'); await page.keyboard.type('外面'); s = await saved();
check(s === '<details><summary>標題</summary><div>裡面</div></details><div>外面</div>', 'Enter twice at the end leaves the fold', s);
await set('<details><summary>標題</summary><div>裡面</div></details>'); await caret('標題', true); await key('Enter'); await page.keyboard.type('下一行'); check(await saved() === '<details><summary>標題</summary><div>裡面</div></details><div>下一行</div>', 'Enter in a folded title: a line below', await saved());
await set('<details><summary>標題</summary><div>裡面</div></details>'); await open(0); await caret('標題', true); await key('Enter'); await page.keyboard.type('A'); check(await saved() === '<details><summary>標題</summary><div>A裡面</div></details>', 'Enter in an open title: goes inside', await saved());
await set('<details><summary>標題</summary><div>裡面</div></details>'); await caret('標題'); await key('Enter', 'ArrowUp'); await page.keyboard.type('上面'); check(await saved() === '<div>上面</div><details><summary>標題</summary><div>裡面</div></details>', 'Enter at the start of the title: a line above', await saved());
await set('<details><summary>標題</summary><div>裡面</div></details>'); check(await saved() === '<details><summary>標題</summary><div>裡面</div></details>', 'the spare line below a last fold is not saved');

/* selections across the edges */
await set('<div>前面</div><details><summary>標題</summary><div>一二三</div><div>四五六</div></details><div>後面</div>'); await open(0);
await page.locator('#modal-text .note-fold-title').click({clickCount: 3, position: {x: 40, y: 10}}); await page.keyboard.type('新'); s = await saved(); check(s === '<div>前面</div><details><summary>新</summary><div>一二三</div><div>四五六</div></details><div>後面</div>', 'three clicks on the title + typing replaces only the title', s);
await page.evaluate(() => {const t = [...document.querySelectorAll('#modal-text div')].filter(d => !d.children.length), r = document.createRange(); r.setStart(t.find(d => d.textContent === '前面').firstChild, 1); r.setEnd(t.find(d => d.textContent === '一二三').firstChild, 1); getSelection().removeAllRanges(); getSelection().addRange(r);});
await key('Backspace'); s = await saved(); check(s === '<div>前</div><details><summary></summary><div>二三</div><div>四五六</div></details><div>後面</div>', 'deleting across the edge keeps the fold in shape', s);
await key('Control+z'); check((await saved()).includes('<summary>新</summary><div>一二三'), 'Ctrl+Z brings it back');
await key('Control+a', 'Delete'); await page.keyboard.type('全新'); check(/^(<div>)?全新(<\/div>)?$/.test(await saved()), 'select all + Delete empties the note', await saved());

/* a new fold, 拆開, 刪除 */
await set('<div>第一行</div><div>第二行</div><div>第三行</div>');
await page.evaluate(() => {const d = document.querySelectorAll('#modal-text > div'), r = document.createRange(); r.setStart(d[0].firstChild, 1); r.setEnd(d[1].firstChild, 2); getSelection().removeAllRanges(); getSelection().addRange(r); rememberEditorSelection();});
await page.click('button[data-on-click="insertNoteFold"]'); await page.keyboard.type('我的標題'); s = plain(await saved());
check(s === '<details><summary>我的標題</summary><div><div>第一行</div><div>第二行</div></div></details><div>第三行</div>', 'toolbar: selected lines go into a new fold, caret in the title', s);
check(await page.isVisible('#fold-tools'), '拆開／刪除 appear while the caret is in the fold'); await page.click('#fold-tools [data-fold-action="open"]');
check(plain(await saved()) === '<div>我的標題</div><div>第一行</div><div>第二行</div><div>第三行</div>', '拆開 keeps every line', await saved());
await caret('第三行', true); await key('Enter'); await page.click('button[data-on-click="insertNoteFold"]'); await page.keyboard.type('空的'); await key('Enter'); await page.keyboard.type('內容'); s = plain(await saved());
check(s.endsWith('<div>第三行</div><details><summary>空的</summary><div><div>內容</div></div></details>'), 'toolbar: an empty fold on an empty line', s);
await page.click('#fold-tools [data-fold-action="delete"]'); check(!(await saved()).includes('<details'), '刪除 removes the whole fold', await saved()); await key('Control+z'); check((await saved()).includes('空的'), '刪除 can be undone');

/* copy and paste of a whole fold inside the editor */
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
await set('<div>上</div>' + OLD.slice(OLD.indexOf('<details'), OLD.indexOf('<details>\n')) + '<div>下</div><div>貼這裡</div>'); await open(0); await open(1);
await page.evaluate(() => {const d = document.querySelectorAll('#modal-text > div'), r = document.createRange(); r.setStart(d[0].firstChild, 0); r.setEnd(d[2].firstChild, 1); getSelection().removeAllRanges(); getSelection().addRange(r);});
await key('Control+c'); await caret('貼這裡', true); await key('Enter', 'Control+v'); await page.waitForTimeout(200); s = await saved();
check((s.match(/<details/g) || []).length === 4 && (s.match(/看答案<\/(span><\/)?summary>/g) || []).length === 2 && (s.match(/background-color: ?rgb\(248, 250, 252\)|background-color: ?#f8fafc/g) || []).length === 2, 'copy + paste of a fold keeps its shape', s);

await set(OLD); const bar = await page.evaluate(() => {const r = document.querySelector('.toolbar-row-main'), tops = [...r.children].filter(c => c.offsetWidth).map(c => c.offsetTop + c.offsetHeight / 2); return Math.max(...tops) - Math.min(...tops);}); check(bar < 8, 'the toolbar is still one row', String(bar));

/* pasting, opening where clicked, the list, merging, search */
await set('<div>x</div><details><summary>標題</summary><div>裡面</div></details>'); await caret('標題', true);
await page.evaluate(() => {const d = new DataTransfer(); d.setData('text/plain', '甲\n乙'); getSelection().anchorNode.parentElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true}));}); check((await saved()).includes('<summary>標題甲 乙</summary>'), 'pasting into the title stays one line', await saved());
await caret('x', true); await page.evaluate(() => {const d = new DataTransfer(); d.setData('text/html', '<details open><summary>貼的</summary><p>內文</p></details>'); d.setData('text/plain', '貼的\n內文'); getSelection().anchorNode.parentElement.dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true}));});
check((await saved()).split('<details').length === 3 && !(await page.evaluate(() => document.querySelector('#modal-text details'))), 'a pasted fold is a fold', await saved());
await set(OLD); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
const card = page.locator('.note-item[data-id="' + id + '"] .note-text');
await card.locator('summary').first().click(); check(await card.locator('details').first().evaluate(d => d.open), 'reading: one press shows everything'); await card.locator('summary').first().dblclick(); await page.waitForTimeout(250); check(!(await page.locator('#noteModal.active').count()) && await card.locator('details').first().evaluate(d => d.open), 'pressing the title twice quickly only folds and unfolds'); const spot = await card.evaluate(root => {const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode()) && !n.data.includes('鏈狀模式')) { /* next */ } const r = document.createRange(); r.setStart(n, n.data.indexOf('狀')); r.setEnd(n, n.data.indexOf('狀') + 1); const b = r.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];}); await page.mouse.dblclick(...spot); await page.waitForSelector('#noteModal.active'); await page.waitForTimeout(200);
check(await page.isVisible('#modal-text .note-fold-body >> nth=0') && (await where()).body && (await where()).text.includes('鏈狀'), 'double click inside an open fold: the editor opens it at that word', JSON.stringify(await where()));
await page.keyboard.press('Escape'); await page.waitForTimeout(300); await page.fill('#search-input', '看答案'); await page.waitForTimeout(500); await page.keyboard.press('F3'); await page.waitForTimeout(700);
check(await page.evaluate(() => {const m = [...document.querySelectorAll('.note-item mark.note-current-search-hit')]; return m.length > 0 && m.every(x => x.getClientRects().length > 0);}), 'search opens the fold that holds the word'); await page.fill('#search-input', ''); await page.waitForTimeout(300);
const joined = await page.evaluate(() => noteMerge.html('<details><summary>T</summary><div>1</div><div>2</div></details>', '<details><summary>T</summary><div>1a</div><div>2</div></details>', '<details><summary>T</summary><div>1</div><div>2b</div></details>'));
check(joined.clash === 0 && joined.html === '<details><summary>T</summary><div>1a</div><div>2b</div></details>', 'two devices typing in the same fold: both lines are kept', JSON.stringify(joined));

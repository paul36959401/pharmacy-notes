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
check(s === '<div>第</div><details><summary>我的標題</summary><div><div>一行</div><div>第二</div></div></details><div>行</div><div>第三行</div>', 'toolbar: exactly the selected words go into a new fold (v62), caret in the title', s);
await set('<div>第一行</div><div>第二行</div><div>第三行</div>'); await page.evaluate(() => {const d = document.querySelectorAll('#modal-text > div'), r = document.createRange(); r.setStart(d[0].firstChild, 0); r.setEnd(d[2].firstChild, 0); getSelection().removeAllRanges(); getSelection().addRange(r); rememberEditorSelection();});
await page.click('button[data-on-click="insertNoteFold"]'); await page.keyboard.type('我的標題'); s = plain(await saved());
check(s === '<details><summary>我的標題</summary><div><div>第一行</div><div>第二行</div></div></details><div>第三行</div>', 'whole lines, the end at the start of the next line: that line stays outside', s);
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

/* ---------- in lists (v62): the fold stays at the line it was made for and takes only what is selected ---------- */
const A = 'class="note-arrow-list"';
const LIST = `<div>上面</div><ul ${A}><li>這句話的意思是：<mark>原本口服會被代謝掉九成。</mark><br>一步步拆解這個機制<ul ${A}><li><b>正常情況</b><br>口服藥吸收後<br><br>這就是首渡效應。</li><li>第二點</li></ul></li><li>別的項目</li></ul><div>最後一段</div>`;
const bare = async () => (await saved()).replace(/ (style|class|contenteditable)="[^"]*"/g, '').replace(/<\/?span>/g, '');
const pick = (a, ai, b, bi) => page.evaluate(([a, ai, b, bi]) => {const find = t => {const w = document.createTreeWalker(document.getElementById('modal-text'), NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode()) && !n.data.includes(t)) { /* next */ } return n;}, x = find(a), y = find(b), r = document.createRange(); document.getElementById('modal-text').focus(); r.setStart(x, x.data.indexOf(a) + ai); r.setEnd(y, y.data.indexOf(b) + bi); getSelection().removeAllRanges(); getSelection().addRange(r); rememberEditorSelection();}, [a, ai, b, bi]);
const button = () => page.click('button[data-on-click="insertNoteFold"]');
const F = inner => '<details><summary>標</summary><div>' + inner + '</div></details>';
const HEAD = '<div>上面</div><ul><li>', MARK = '<mark>原本口服會被代謝掉九成。</mark>', NEST = '<ul><li><b>正常情況</b><br>口服藥吸收後<br><br>這就是首渡效應。</li><li>第二點</li></ul>', TAIL = '</li><li>別的項目</li></ul><div>最後一段</div>';
for (const [name, from, want] of [
    ['caret in an item: right below that line', ['這句話', 3], HEAD + '這句話的意思是：' + MARK + '<br>' + F('<div><br></div>') + '一步步拆解這個機制' + NEST + TAIL],
    ['caret in the second line of the item', ['拆解', 1], HEAD + '這句話的意思是：' + MARK + '<br>一步步拆解這個機制<br>' + F('<div><br></div>') + NEST + TAIL],
    ['only the highlighted words', ['原本口服', 0, '九成。', 3], HEAD + '這句話的意思是：<br>' + F('<div>' + MARK + '</div>') + '一步步拆解這個機制' + NEST + TAIL],
    ['words in the middle of a line', ['意思', 0, '意思', 2], HEAD + '這句話的<br>' + F('<div>意思</div>') + '是：' + MARK + '<br>一步步拆解這個機制' + NEST + TAIL],
    ['two lines of an item', ['這句話', 0, '這個機制', 4], HEAD + F('<div>這句話的意思是：' + MARK + '</div><div>一步步拆解這個機制</div>') + NEST + TAIL],
    ['a line and the list below it', ['一步步', 0, '第二點', 3], HEAD + '這句話的意思是：' + MARK + '<br>' + F('<div>一步步拆解這個機制</div>' + NEST) + TAIL],
    ['part of an inner item and the next one', ['這就是', 0, '第二點', 3], HEAD + '這句話的意思是：' + MARK + '<br>一步步拆解這個機制<ul><li><b>正常情況</b><br>口服藥吸收後<br><br></li></ul>' + F('<ul><li>這就是首渡效應。</li><li>第二點</li></ul>') + TAIL],
    ['one inner item', ['第二點', 0, '第二點', 3], HEAD + '這句話的意思是：' + MARK + '<br>一步步拆解這個機制<ul><li><b>正常情況</b><br>口服藥吸收後<br><br>這就是首渡效應。</li><li>' + F('<div>第二點</div>') + '</li></ul>' + TAIL],
    ['from an item to the text below the list', ['別的', 0, '最後一段', 2], HEAD + '這句話的意思是：' + MARK + '<br>一步步拆解這個機制' + NEST + '</li></ul>' + F('<ul><li>別的項目</li></ul><div>最後</div>') + '<div>一段</div>']
]) {
    await set(LIST); const before = await bare(); if (from.length > 2) await pick(...from); else await caret(from[0]), await page.evaluate(n => {const s = getSelection(); s.collapse(s.anchorNode, s.anchorOffset + n); rememberEditorSelection();}, from[1]);
    await button(); const made = await where(); await page.keyboard.type('標'); s = await bare(); check(s === want && made.title, 'list, ' + name, s);
    await page.waitForTimeout(60); await key('Control+z', 'Control+z', 'Control+z'); if (await bare() !== before) check(false, 'list, ' + name + ': Ctrl+Z gives back the list', await bare());
    if (from.length === 2) {await set(LIST); await caret(from[0]); await button(); await page.click('#fold-tools [data-fold-action="delete"]'); s = await bare(); check(s.replace(/<br>(?=<ul>)/g, '') === before, 'list, ' + name + ': 刪除 leaves the item as it was', s);}
}
await set('<ul ' + A + '><li>一</li><li><br></li></ul>'); await page.evaluate(() => {getSelection().collapse(document.querySelectorAll('#modal-text li')[1], 0); rememberEditorSelection();}); await button(); await page.keyboard.type('標'); check(await bare() === '<ul><li>一</li><li>' + F('<div><br></div>') + '</li></ul>', 'an empty item: the fold is its content', await bare());
await key('Enter'); await page.keyboard.type('內容'); await key('Enter', 'Enter'); await page.keyboard.type('下一項'); check(await bare() === '<ul><li>一</li><li>' + F('<div>內容</div>') + '</li><li>下一項</li></ul>', 'Enter twice at the end of the fold: the next item', await bare());
await key('Enter', 'Enter'); await page.keyboard.type('外面'); check(/<li>下一項<\/li><\/ul><div>外面<\/div>$/.test(await bare()), 'and out of the list as always', await bare());
await set('<ol><li>甲甲</li><li>乙乙</li><li>丙丙</li><li>丁丁</li></ol>'); await pick('乙乙', 0, '丙丙', 2); await button(); await page.keyboard.type('標'); check(await bare() === '<ol><li>甲甲</li></ol>' + F('<ol start="2"><li>乙乙</li><li>丙丙</li></ol>') + '<ol start="4"><li>丁丁</li></ol>', 'numbered items keep their numbers', await bare());
await set('<div><div style="' + gray + '">一<br>二<br>三</div></div>'); await pick('二', 0, '二', 1); await button(); await page.keyboard.type('標'); s = await saved(); check((s.match(/f8fafc/g) || []).length + (s.match(/248, 250, 252/g) || []).length === 2 && /一<br><details/.test(s) && /<\/details>三/.test(s), 'a line in a gray box: the box is not cut in two', s);

/* keys next to a fold that stands in an item */
const ITEM = '<ul ' + A + '><li>前面<details><summary>標</summary><div>裡面</div></details>後面</li><li>別項</li></ul>';
await set(ITEM); const same = await bare(); await caret('後面'); await key('Backspace'); check(await bare() === same && (await where()).title, 'Backspace below the fold: only the caret moves', await bare());
await set(ITEM); await caret('前面', true); await key('Delete'); check(await bare() === same, 'Delete in front of it does nothing', await bare());
await set(ITEM); await caret('標'); await key('Backspace'); await page.keyboard.type('X'); check(await bare() === same.replace('前面', '前面X'), 'Backspace at the start of its title: to the line above', await bare());

await set(ITEM.replace('後面', '')); await open(0); await caret('裡面', true); await key('Enter'); await page.keyboard.type('二'); await key('Enter', 'Enter'); await page.keyboard.type('新項'); check(await bare() === '<ul><li>前面<details><summary>標</summary><div>裡面</div><div>二</div></details></li><li>新項</li><li>別項</li></ul>', 'Enter in it makes a line; on the empty last line: the next item', await bare());
await set(ITEM.replace('裡面', '<b>裡面</b>')); await open(0); await caret('裡面', true); await key('Enter'); await page.keyboard.type('粗'); await caret('裡面'); await key('ArrowRight', 'Enter'); check((await bare()).includes('<div><b>裡</b></div><div><b>面</b></div><div><b>粗</b></div>'), 'bold goes on in the next line; Enter in the middle splits the line', await bare());
/* arrows and other lists inside such a fold: the outer list stays as it is */
const tool = name => page.click('#noteModal ' + name), arrow = '#arrow-note-add', wrap = inner => '<ul><li>前面' + F(inner) + '後面</li><li>別項</li></ul>';
await set(ITEM.replace('<div>裡面</div>', '<div>裡一</div><div>裡二</div><div>裡三</div>')); await open(0); await pick('裡一', 0, '裡二', 2); await tool(arrow); const want1 = '<ul><li>前面<details><summary>標</summary><ul><li>裡一</li><li>裡二</li></ul><div>裡三</div></details>後面</li><li>別項</li></ul>'; check(await bare() === want1, 'arrow: the selected lines in the fold', await bare());
await caret('裡二', true); await key('Tab'); check(/<li>裡一<\/li><ul><li>裡二<\/li><\/ul><\/ul>|<li>裡一<ul><li>裡二<\/li><\/ul><\/li>/.test(await bare()), 'Tab: one level more', await bare()); await key('Shift+Tab'); check(await bare() === want1, 'Shift+Tab: back', await bare());
await key('Enter'); await page.keyboard.type('裡新'); check((await bare()).includes('<li>裡二</li><li>裡新</li></ul><div>裡三'), 'Enter: a new item in the fold', await bare());
await key('Enter', 'Enter'); await page.keyboard.type('字'); s = await bare(); check(/<li>裡新<\/li><\/ul><div>字<\/div><div>裡三/.test(s) && s.endsWith('後面</li><li>別項</li></ul>'), 'Enter on the empty item: an ordinary line in the fold', s);
await caret('裡一', true); await tool(arrow); s = await bare(); check(/<summary>標<\/summary><div>裡一<\/div><ul><li>裡二/.test(s) && s.endsWith('後面</li><li>別項</li></ul>'), 'arrow again: an ordinary line, the outer list is whole', s);
await caret('裡三', true); await page.evaluate(() => rememberEditorSelection()); await tool('[data-on-mousedown="toggleUnorderedList"], #noteModal [data-on-click="toggleUnorderedList"]'); s = await bare(); check(/<ul><li>裡三<\/li><\/ul><\/details>後面<\/li><li>別項/.test(s), '項目符號 in the fold', s);

/* list tools on an item that holds a fold which is folded away: its inside must not get lost (it did, up to v61) */
const HOLDS = '<ul ' + A + '><li>零</li><li>前面<details><summary>標</summary><div>裡面</div></details>後面<ul ' + A + '><li>內一</li></ul></li><li>別項</li></ul>', FOLDED = '<details><summary>標</summary><div>裡面</div></details>';
await set(HOLDS); const holds = await bare(); await caret('前面'); await tool(arrow); check(await bare() === '<ul><li>零</li></ul><div>前面</div>' + FOLDED + '<div>後面</div><ul><li>內一</li></ul><ul><li>別項</li></ul>', 'arrow off', await bare());
await key('Control+z'); check(await bare() === holds, 'and back with one Ctrl+Z', await bare());
await set(HOLDS); await caret('前面'); await key('Tab'); check(await bare() === '<ul><li>零<ul><li>前面' + FOLDED + '後面<ul><li>內一</li></ul></li></ul></li><li>別項</li></ul>', 'Tab', await bare()); await key('Shift+Tab'); check(await bare() === holds, 'Shift+Tab', await bare());
await set(HOLDS); await caret('內一'); await key('Shift+Tab'); check(await bare() === '<ul><li>零</li><li>前面' + FOLDED + '後面</li><li>內一</li><li>別項</li></ul>', 'an inner item one level up', await bare());
await set(HOLDS); await caret('前面'); await key('Backspace'); check((await bare()).startsWith('<ul><li>零</li></ul><div>前面</div>' + FOLDED), 'Backspace at the start of the item', await bare());
await set(HOLDS); await pick('零', 0, '別項', 1); await tool(arrow); check(await bare() === '<div>零</div><div>前面</div>' + FOLDED + '<div>後面</div><div>內一</div><div>別項</div>', 'arrow off for several items', await bare());
await set(HOLDS); await caret('前面'); await page.dispatchEvent('#noteModal button[data-args*="insertOrderedList"]', 'mousedown'); check(await bare() === holds.replace('<ul>', '<ol>').replace(/<\/ul>$/, '</ol>'), 'numbers instead of arrows', await bare()); await tool(arrow); check(await bare() === holds, 'and arrows again', await bare());

/* any keys in any order: nothing gets lost, nothing breaks out of its shape */
let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) % 2147483648) % n; let bad = '';
for (let round = 0; round < 6 && !bad; round++) {
    await set(LIST); await caret(['這句話', '口服藥', '第二點', '別的'][rnd(4)]); await button(); await page.keyboard.type('標題'); let typed = 0, gone = 0; const start = await page.evaluate(() => document.getElementById('modal-text').textContent.replace(/[\s\u200b]/g, '').length);
    for (let i = 0; i < 260 && !bad; i++) {
        const k = rnd(22);
        if (k < 7) {await page.keyboard.type(String.fromCharCode(97 + rnd(26))); typed++;} else if (k === 7) await key('Enter'); else if (k === 8) await key('Backspace'), gone++; else if (k === 9) await key('Tab'); else if (k === 10) await key('Shift+Tab'); else if (k === 11) await key('Delete'), gone++;
        else if (k === 12) await key('Alt+a'); else if (k === 13 && rnd(3) === 0) await button(); else if (k === 14) await page.evaluate(n => {const f = document.querySelectorAll('#modal-text .note-fold'); if (f.length) noteFolds.setOpen(f[n % f.length], !f[n % f.length].classList.contains('note-fold-open'));}, rnd(9)); else if (k === 15) await key(...[['Shift+ArrowDown', 'Tab', 'ArrowRight'], ['Shift+ArrowUp', 'Alt+a', 'ArrowLeft'], ['Shift+ArrowDown', 'Shift+Tab', 'ArrowRight']][rnd(3)]); else await key(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Home', 'End'][rnd(6)]);
        const state = await page.evaluate(() => {const e = document.getElementById('modal-text'); return {orphan: [...e.querySelectorAll('li')].filter(l => !/^(UL|OL)$/.test(l.parentElement.tagName) && !/^(UL|OL)$/.test(l.parentElement.parentElement.tagName)).length, direct: [...e.querySelectorAll('ul,ol')].filter(u => [...u.children].some(c => !/^(LI|UL|OL)$/.test(c.tagName) && !(c.tagName === 'SPAN' && [...c.children].every(l => l.tagName === 'LI')))).length, shape: [...e.querySelectorAll('.note-fold')].filter(f => f.children.length !== 2 || !f.children[0].matches('.note-fold-title') || !f.children[1].matches('.note-fold-body')).length, loose: [...e.querySelectorAll('.note-fold-title,.note-fold-body')].filter(p => !p.parentElement.matches('.note-fold')).length, inside: e.contains(getSelection().anchorNode)};});
        if (state.orphan || state.direct || state.shape || state.loose || !state.inside) bad = 'round ' + round + ' step ' + i + ' key ' + k + ' ' + JSON.stringify(state) + ' ' + (await bare()).slice(0, 900);
    }
    const left = await page.evaluate(() => document.getElementById('modal-text').textContent.replace(/[\s\u200b]/g, '').length); if (!bad && left < start + typed - gone) bad = 'round ' + round + ': ' + (start + typed - gone - left) + ' characters lost: ' + (await bare()).slice(0, 900);
}
check(!bad, '260 random keys, six times, around folds in a list', bad);

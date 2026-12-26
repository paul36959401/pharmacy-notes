// The two toolbars, 「↩ 回 87」, 還沒分類, the move window (v60). Run: node test/harness.mjs test/toolbars.js
const at = () => page.evaluate(() => noteBrowse.state().page + 1), back = () => page.evaluate(() => {const b = document.getElementById('dock-return'); return b.hidden ? '' : b.textContent;});
const rest = ms => page.waitForTimeout(ms), go = async n => {await page.fill('#note-page-input', String(n)); await page.keyboard.press('Enter'); await rest(250); await page.evaluate(() => document.activeElement?.blur());};
const boxes = () => page.evaluate(() => JSON.stringify([...document.querySelectorAll('#note-reader-dock > :not(#dock-return) :is(button, input, select), #note-reader-dock')].filter(e => e.offsetWidth).map(e => {const r = e.getBoundingClientRect(); return [e.id || e.dataset.readerQuick, Math.round(r.left), Math.round(r.top), Math.round(r.width)];})));
const dock = () => page.evaluate(() => {const r = document.getElementById('note-reader-dock').getBoundingClientRect(); return {w: Math.round(r.width), h: Math.round(r.height), left: r.left, right: r.right};});
const side = () => page.evaluate(() => {for (const type of ['mousedown', 'mouseup']) window.dispatchEvent(new MouseEvent(type, {button: 3, buttons: type === 'mousedown' ? 8 : 0, bubbles: true, cancelable: true}));});
const off = () => page.evaluate(() => {const b = document.getElementById('note-toolbar'); return [...b.querySelectorAll('button')].map(x => [x.id, getComputedStyle(x).color, getComputedStyle(x).backgroundColor]);});
await page.selectOption('#note-page-size', '1'); await rest(300); const total = await page.evaluate(() => notesData.length);

/* ---------- looks ---------- */
await page.setViewportSize({width: 1120, height: 800}); await go(3); await rest(300);
const top = await off();
check(top.map(t => t[0]).join() === 'fab-add,btn-category-overview,btn-filter-star,btn-random-draw,btn-cover-answers,fab-preview-toggle,fab-sort-move,fab-history,sync-status', 'top row: new | find | look and tidy up | cloud', top.map(t => t[0]).join());
check(new Set(top.slice(0, 7).map(t => t[1])).size === 1, 'top row: one colour while nothing is switched on', JSON.stringify(top.map(t => t[1])));
await page.click('#btn-filter-star'); await rest(300); const star = (await off()).find(t => t[0] === 'btn-filter-star')[1]; await page.click('#btn-filter-star'); await rest(300);
check(star !== top[2][1], 'top row: the star gets its colour when it is on');
const d1 = await dock(), icon = await page.evaluate(() => document.querySelector('#note-reader-dock .dock-icon').offsetWidth);
check(d1.h <= 40 && d1.w <= 640 && icon === 34, 'bottom row: bigger buttons, but not higher or wider than before v60 (40 high, 632 wide)', JSON.stringify([d1, icon]));
await page.setViewportSize({width: 960, height: 800}); await page.fill('#search-input', '筆記'); await page.keyboard.press('Enter'); await rest(500); const d2 = await dock();
check(d2.h <= 40 && d2.left >= 0 && d2.right <= 960, 'half of the 27-inch screen, while searching: still one row', JSON.stringify(d2));
await page.fill('#search-input', ''); await page.keyboard.press('Enter'); await rest(400); await page.setViewportSize({width: 1120, height: 800}); await rest(300);

/* ---------- 則／頁 inside the page total ---------- */
const label = () => page.evaluate(() => [document.getElementById('note-page-total').textContent, document.querySelector('.note-reader-size').dataset.toolDetail]);
check((await label()).join('|') === '／' + total + ' 頁|現在一頁 1 則；點一下可以改', '則/頁: the page total is the menu', (await label()).join('|'));
const hit = await page.evaluate(() => {const r = document.getElementById('note-page-total').getBoundingClientRect(); return document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2).id;});
check(hit === 'note-page-size', '則/頁: a click on 「／157 頁」 opens the menu', hit);
await page.selectOption('#note-page-size', '-1'); const l1 = (await label())[0]; await page.selectOption('#note-page-size', '0'); const l2 = (await label())[0]; await page.selectOption('#note-page-size', '1'); await rest(300);
check(l1 === '捲動載入' && l2 === '全部顯示' && await back() === '', '則/頁: says so when there are no pages', l1 + l2);

/* ---------- ↩ ---------- */
await page.reload(); await signInAndWait(page); await page.selectOption('#note-page-size', '1'); await rest(500); await go(1); await page.reload(); await signInAndWait(page); await page.selectOption('#note-page-size', '1'); await rest(500);
check(await at() === 1 && await back() === '', 'nothing to go back to after opening');
for (let i = 0; i < 6; i++) {await page.keyboard.press('d'); await rest(60);} await rest(300);
check(await at() === 7 && await back() === '', 'turning pages one by one is not a jump', String(await at()) + await back());
const before = await boxes(); await page.click('#note-page-last'); await rest(400);
check(await at() === total && await back() === '回7', 'last page → 回 7', await back());
check(await boxes() === before, 'no other button moves when it appears');
await page.click('#note-page-first'); await rest(300); check(await back() === '回7', 'on to the first page right away: still 回 7', await back());
await page.click('#dock-return'); await rest(400); check(await at() === 7 && await back() === '', 'one click: back at 7, the button is gone', [await at(), await back()].join());
check(await boxes() === before, '… and again nothing moved');
await page.click('#note-page-last'); await rest(4300); await go(2); check(await back() === '回' + total, 'stayed at the last page for a while: that place counts too', await back());
await side(); await rest(400); const first = await at(), left = await back(); await rest(450); await side(); await rest(400);
check(first === total && left === '回7' && await at() === 7 && await back() === '', 'side button of the mouse: one place after the other', [first, left, await at()].join());
await page.click('#note-page-last'); await rest(300); await go(7); check(await back() === '', 'went back by hand: the button goes away', await back());
await page.keyboard.down('d'); await page.waitForFunction(() => noteBrowse.state().page >= 13); await page.keyboard.up('d'); await rest(400); check(await back() === '回7', 'D held down over many pages counts as a jump', await back());
await page.click('#dock-return'); await rest(400);
await page.fill('#search-input', 'Omeprazole'); await page.keyboard.press('Enter'); await rest(500); const inSearch = await back(); await page.click('[data-search-clear]'); await rest(500); const cleared = [await at(), await back()].join();
check(inSearch === '回7' && cleared === '1,回7', 'search: his place is kept, also after clearing it', inSearch + ' ' + cleared);
await page.fill('#search-input', 'Omeprazole'); await page.keyboard.press('Enter'); await rest(500); await page.click('#dock-return'); await rest(500);
check(await at() === 7 && await page.inputValue('#search-input') === '', 'clicked while searching: the search is over, back at 7', String(await at()));
await page.evaluate(() => locateNote('n2')); await rest(700); check(await back() === '回7', 'opened from 備忘錄 / 紀錄: 回 7', await back());
await page.click('#dock-return'); await rest(400);
await page.evaluate(() => openAddModal()); await page.click('#modal-text'); await page.keyboard.type('新的一則'); await page.evaluate(() => saveNote()); await rest(1500);
check(await at() !== 7 && await back() === '回7', 'a new note saved with the side button (the list goes to it): 回 7', [await at(), await back()].join());
const id7 = await page.evaluate(() => String(notesData[6].id)); await page.evaluate(id => deleteNote(id), id7); await rest(600); check(await back() === '', 'that note was deleted: no button', await back());
await page.selectOption('#note-page-size', '5'); await rest(400); await go(1); await rest(4300); await page.click('#note-page-last'); await rest(400); const five = await back(); await page.click('#dock-return'); await rest(500);
check(five === '回1' && await at() === 1, 'five notes per page: page numbers of that list', five); await page.selectOption('#note-page-size', '1'); await rest(400);

/* ---------- 還沒分類 ---------- */
const open = await page.evaluate(() => notesData.filter(n => !(n.categoryIds || []).length).length);
await page.evaluate(() => {createCategoryDefinition?.('心血管', '#ff0000', true, '心血管');}).catch(() => {}); await page.click('#btn-category-overview'); await rest(400);
check(await page.textContent('#category-none') === '還沒分類（' + open + ' 則）', '分類總覽 counts the notes without a tag', await page.textContent('#category-none'));
await page.click('#category-none'); await rest(500);
const list = await page.evaluate(() => ({n: noteBrowse.state().total, bar: document.querySelector('.active-category-filter-name').textContent.trim(), ids: getNormallyFilteredNotes().every(n => !getNoteCategoryIds(n).length)}));
check(list.n === open && list.ids && /目前只顯示：\s*還沒分類/.test(list.bar), 'shows only those', JSON.stringify(list));
const one = await page.evaluate(() => noteBrowse.currentId()); await page.evaluate(id => {const n = notesData.find(x => String(x.id) === id); openNoteCategoryModal(n.id); toggleAssignCategory(categoryDefinitions[0].id); saveCategoryAssignment();}, one); await rest(500);
check(await page.evaluate(() => noteBrowse.state().total) === open - 1 && await page.evaluate(() => noteBrowse.currentId()) !== one, 'tagged: the next one is shown');
check(await page.evaluate(() => getRandomCandidates('category').length) === open - 1, 'random draw can use this list');
await page.evaluate(() => {for (const n of notesData) if (!getNoteCategoryIds(n).length) n.categoryIds = [categoryDefinitions[0].id]; const n = notesData[5]; n.categoryIds = []; filterNotes(); openNoteCategoryModal(n.id); toggleAssignCategory(categoryDefinitions[0].id); saveCategoryAssignment();}); await rest(300);
check(/都分類好了/.test(await page.textContent('#preview-mode-toast')), 'the last one done: says so');
check(!(await page.evaluate(() => JSON.stringify(notesData).includes('__none'))), '「還沒分類」 is never written into a note');
await page.click('.btn-clear-category'); await rest(400); await page.click('#btn-category-overview'); await rest(300); check(await page.isDisabled('#category-none'), 'nothing left: the button is off'); await page.keyboard.press('Escape'); await rest(200);
if (await page.locator('#categoryOverviewModal.active').count()) await page.evaluate(() => closeCategoryOverviewModal());

/* ---------- move window ---------- */
await go(4); await page.click('#fab-sort-move'); await rest(300);
check(await page.inputValue('#move-target') === '4' && await page.inputValue('#swap-idx-1') === '4' && /現在看的這一則/.test(await page.textContent('#total-notes-hint')), 'move window: the number of this note is filled in', await page.inputValue('#move-target'));
const id4 = await page.evaluate(() => noteBrowse.currentId()), had = await back(); await page.click('#moveModal [data-args*="top"]'); await rest(500);
check(await page.evaluate(() => String(notesData[0].id)) === id4 && await back() === had, 'moved to the top; that is not a jump', [await back(), had].join());

/* ---------- iPhone 18 Pro ---------- */
const context = await page.context().browser().newContext({viewport: {width: 402, height: 780}, hasTouch: true, isMobile: true, deviceScaleFactor: 2}); await drive.install(context); const phone = await context.newPage(); phone.on('dialog', d => d.accept());
await page.evaluate(() => notePersistence.flush()); await rest(3000);
await phone.goto('http://localhost:8766/pharmacy-notes/?book=pharmacology'); await signInAndWait(phone); await phone.waitForTimeout(1200); await phone.evaluate(() => noteBrowse.goTo(9)); await phone.waitForTimeout(4300); await phone.locator('#note-page-first').tap(); await phone.waitForTimeout(500);
const p = await phone.evaluate(() => {const r = q => document.querySelector(q).getBoundingClientRect(), b = r('#dock-return'), l = r('#note-page-last'), d = r('#note-reader-dock'); return {text: document.getElementById('dock-return').textContent, gap: Math.round(b.left - l.right), inside: b.right <= d.right && b.top >= d.top && b.bottom <= d.bottom, h: Math.round(d.height)};});
check(/10/.test(p.text) && p.gap >= 4 && p.inside && p.h < 110, 'iPhone: ↩ is in the free end of the page row, not on the note', JSON.stringify(p));
await phone.locator('#dock-return').tap(); await phone.waitForTimeout(500); check(await phone.evaluate(() => noteBrowse.state().page) === 9, 'iPhone: one tap goes back'); await context.close();

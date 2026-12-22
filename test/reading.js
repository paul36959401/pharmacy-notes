// One note per page on every opening, the original font, the bottom bar on an iPhone (v53, v55). Run: node test/harness.mjs test/reading.js
const browser = page.context().browser(), SHOTS = '/tmp/shots';
const fresh = async (options = {}) => {const context = await browser.newContext({viewport: {width: 1100, height: 900}, serviceWorkers: 'block', ...options}); await drive.install(context); return context;};
const openSite = async (context, book = 'pharmacology') => {const p = await context.newPage(); p.on('dialog', d => d.accept()); await p.goto('http://localhost:8766/pharmacy-notes/?book=' + book); await signInAndWait(p); await p.waitForFunction(() => document.querySelector('#note-list .note-item'), null, {timeout: 30000}); return p;};
const state = p => p.evaluate(() => ({...noteBrowse.state(), shown: [...document.querySelectorAll('#note-list > .note-item')].map(n => n.dataset.id), value: document.getElementById('note-page-size').value}));
await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(1500);

/* one note per page */
const pc = await fresh(), a = await openSite(pc), s0 = await state(a);
check(s0.size === 1 && s0.shown.length === 1 && s0.value === '1', 'a new device opens with one note per page', JSON.stringify(s0));
await a.selectOption('#note-page-size', '5'); await a.waitForTimeout(400); await a.evaluate(() => noteBrowse.step(1)); await a.waitForTimeout(500);
const s1 = await state(a); await a.reload(); await signInAndWait(a); await a.waitForTimeout(1200); const s2 = await state(a);
check(s1.size === 5 && s1.shown.length === 5 && s2.size === 1 && s2.shown.length === 1 && s2.shown[0] === s1.shown[0], 'changed to 5, opened again: one note, and still at the note he was reading', JSON.stringify([s1, s2]));
await a.selectOption('#note-page-size', '3'); await a.waitForTimeout(400); await a.evaluate(() => {const s = document.getElementById('drive-book'); s.value = 'herbal'; s.dispatchEvent(new Event('change'));});
await a.waitForURL(/book=herbal/); await signInAndWait(a); const s3 = await state(a); await a.reload(); await signInAndWait(a); const s4 = await state(a);
check(s3.size === 3 && s4.size === 1, 'another subject in the same visit keeps his number; opened again: one', JSON.stringify([s3.size, s4.size]));
await a.close();

/* font: the one from before v53 */
const b = await openSite(pc);
const font = await b.evaluate(() => {const t = getComputedStyle(document.querySelector('#note-list .note-text')); return [t.fontFamily, t.fontWeight, [...document.fonts].some(f => /NotesTC/.test(f.family))];});
check(/^"Helvetica Neue", Helvetica, Arial, "PingFang TC", 微軟正黑體|^"Helvetica Neue", Helvetica, Arial, "PingFang TC", "微軟正黑體"/.test(font[0]) && font[1] === '400' && !font[2], 'notes use the original system font again', JSON.stringify(font));
await b.close();

/* iPhone */
const phone = await fresh({viewport: {width: 402, height: 780}, hasTouch: true, isMobile: true, deviceScaleFactor: 2}), d = await openSite(phone); await d.waitForTimeout(900);
const dock = () => d.evaluate(() => {const r = q => document.querySelector(q).getBoundingClientRect(), all = r('#note-reader-dock'), p = r('#note-page-dock'), q = r('#note-quick-actions'); return {gap: innerHeight - all.bottom, pages: [Math.round(p.top), Math.round(p.bottom)], icons: [Math.round(q.top), Math.round(q.bottom)], fits: all.left >= 0 && all.right <= innerWidth, fromBottom: Math.round(innerHeight - p.bottom), height: Math.round(all.height)};});
const k = await dock(); await d.screenshot({path: SHOTS + '/phone-dock.png'});
check(k.gap >= 30 && k.pages[1] <= k.icons[0] && k.fromBottom >= 70 && k.fits && k.height < 110, 'iPhone: page buttons on top, at least 70 points above the bottom edge', JSON.stringify(k));
// reading with the finger still hides the bar, turning a page never does
const cd = await phone.newCDPSession(d), swipe = async (from, to) => {const touch = (type, y) => cd.send('Input.dispatchTouchEvent', {type, touchPoints: type === 'touchEnd' ? [] : [{x: 200, y}]}); await touch('touchStart', from); for (let i = 1; i <= 12; i++) {await touch('touchMove', from + (to - from) * i / 12); await d.waitForTimeout(16);} await touch('touchEnd');}; await d.evaluate(() => {scrollTo(0, 0); document.getElementById('note-list').style.minHeight = '3000px';}); await d.waitForTimeout(200);
await swipe(600, 150); await d.waitForTimeout(200); const hidden = await d.evaluate(() => document.body.classList.contains('note-dock-tucked'));
await swipe(300, 420); await d.waitForTimeout(400); const back = !(await d.evaluate(() => document.body.classList.contains('note-dock-tucked')));
check(hidden && back, 'iPhone: the bar slides away while the finger scrolls down and comes back on the way up', JSON.stringify([hidden, back])); await d.evaluate(() => {document.getElementById('note-list').style.minHeight = '';});
const n0 = (await state(d)).page; for (let i = 0; i < 3; i++) await d.locator('#note-page-next').tap(); await d.waitForTimeout(500);
check((await state(d)).page === n0 + 3 && await d.evaluate(() => visualViewport.scale === 1), 'iPhone: three quick taps = three pages, the screen does not zoom', String((await state(d)).page));
await d.locator('#note-page-last').tap(); await d.waitForTimeout(400); const last = await state(d); await d.locator('#note-page-first').tap(); await d.waitForTimeout(400);
check(last.page === last.count - 1 && (await state(d)).page === 0, 'iPhone: last page and first page');
const clear = await d.evaluate(() => {scrollTo(0, 1e6); return new Promise(r => setTimeout(() => {const n = [...document.querySelectorAll('#note-list > .note-item')].at(-1).getBoundingClientRect(), k = document.getElementById('note-reader-dock').getBoundingClientRect(); r(k.top - n.bottom);}, 500));});
check(clear >= 4, 'iPhone: the end of a note is not covered by the bar', String(clear));
await phone.close(); await pc.close();

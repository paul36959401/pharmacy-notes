// End-to-end test of the 題目暫存區: the bookmark「存到筆記」on a (pretend) Google AI page → ask.html → the window in the
// notes app → a note; the 小幫手 extension's saving; the paste form. Run: node test/ask-e2e.mjs [name to filter screenshots]
import {readFile} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {createRequire} from 'node:module';
import {createMockDrive} from './mock-drive.mjs';
const require = createRequire(import.meta.url);
const {chromium} = require('/opt/npm-tools/node_modules/playwright');
const sharp = require('/opt/npm-tools/node_modules/sharp');
const SITE = new URL('..', import.meta.url).pathname, ORIGIN = 'https://paul36959401.github.io', BASE = ORIGIN + '/pharmacy-notes/';
const SHOTS = process.env.SHOTS || '';
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.zip': 'application/zip'};
const results = [];
const check = (name, ok, detail = '') => {results.push(!!ok); console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : ' — ' + detail));};

const drive = createMockDrive(), FOLDER = 'application/vnd.google-apps.folder';
const root = drive.add({name: '藥學筆記雲端工作台', mimeType: FOLDER});
const inboxFiles = () => [...drive.files.values()].filter(f => /^ask-(?!img-).*\.json$/.test(f.name) && !f.trashed);
const json = f => JSON.parse(f.content.toString('utf8'));
const photo = async (w, h, label) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="#fff"/><text x="30" y="80" font-size="40">${label}</text></svg>`)).jpeg({quality: 90}).toBuffer();
const picture = 'data:image/jpeg;base64,' + (await photo(900, 420, '96-1 fibric acid')).toString('base64');
const googlePage = (await readFile(join(SITE, 'test/google-ai-page.html'), 'utf8')).replace('@@PICTURE@@', picture);
const noise = async (w, h) => {const raw = Buffer.alloc(w * h * 3); for (let i = 0; i < raw.length; i++) raw[i] = (Math.random() * 256) | 0; return sharp(raw, {raw: {width: w, height: h, channels: 3}}).png().toBuffer();};

const browser = await chromium.launch();
const problems = [];
async function device(label, options = {}) {
    const context = await browser.newContext({viewport: {width: 1100, height: 900}, serviceWorkers: 'block', ...options});
    await drive.install(context);
    await context.route(ORIGIN + '/**', async route => {
        let path = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/pharmacy-notes\//, '/'); if (path.endsWith('/')) path += 'index.html';
        try {
            let body = await readFile(join(SITE, normalize(path)));
            if (path === '/js/config.js') body = Buffer.from(body.toString().replace(/clientId: '[^']*'/, "clientId: 'test-client.apps.googleusercontent.com'"));
            await route.fulfill({status: 200, headers: {'content-type': types[extname(path)] || 'application/octet-stream', 'access-control-allow-origin': '*'}, body});
        } catch (_) {await route.fulfill({status: 404, body: 'not found'});}
    });
    // The same security headers as the real page.
    await context.route('https://www.google.com/**', route => route.fulfill({status: 200, headers: {'content-type': 'text/html; charset=utf-8', 'cross-origin-opener-policy': 'same-origin-allow-popups',
        'content-security-policy': "object-src 'none';base-uri 'self';script-src 'nonce-abc' 'strict-dynamic' 'report-sample' 'unsafe-eval' 'unsafe-inline' https: http:"},
        body: /udm=50/.test(route.request().url()) ? googlePage : '<!doctype html><title>x - Google 搜尋</title><div role="main"><div id="rso">一般的搜尋結果，有很多很多很多很多很多很多很多很多很多很多很多很多很多字</div></div>'}));
    const page = await context.newPage();
    context.on('page', p => {p.on('pageerror', e => problems.push(label + ': ' + e.message)); p.on('dialog', d => d.accept());});
    page.on('pageerror', e => problems.push(label + ': ' + e.message)); page.on('dialog', d => d.accept());
    return {context, page};
}
async function signIn(page) {
    await page.waitForFunction(() => window.noteDriveStartupComplete === true || !document.getElementById('site-gate-button').hidden, null, {timeout: 60000});
    if (await page.isVisible('#site-gate-button')) await page.click('#site-gate-button');
    await page.waitForFunction(() => window.noteDriveStartupComplete === true, null, {timeout: 60000});
}
const shot = async (page, name) => {if (SHOTS) await page.screenshot({path: SHOTS + '/' + name + '.png'});};
const AI = 'https://www.google.com/search?udm=50&q=x&mtid=1';
/* What tapping the bookmark does. */
const tapBookmark = async (page, code) => {await page.evaluate(js => {(0, eval)(decodeURI(js.replace(/^javascript:/, '')));}, code); await page.waitForSelector('#nd-ask-card');};

try {
    /* 1. phone (Chrome on an iPhone): not signed in yet */
    const phone = await device('phone', {viewport: {width: 402, height: 874}, hasTouch: true, isMobile: true, deviceScaleFactor: 2});
    await phone.page.goto(BASE + 'ask.html?setup=1');
    const code = await phone.page.evaluate(() => NoteAskBox.bookmark());
    check('bookmark: plain ASCII without spaces, loads the reader from the site', /^javascript:[\x21-\x7e]+$/.test(code) && code.includes(BASE + 'extension/ask.js'), code);
    check('ask.html: iPhone steps are open when asked for', await phone.page.locator('#ask-setup[open]').count() === 1);
    await shot(phone.page, 'phone-setup');
    await phone.page.goto('https://www.google.com/search?q=x'); await tapBookmark(phone.page, code);
    await phone.page.waitForFunction(() => /不是 Google/.test(document.querySelector('#nd-ask-card')?.shadowRoot.textContent || ''));
    check('bookmark on an ordinary results page: says so, saves nothing', !(await phone.page.evaluate(() => document.querySelector('#nd-ask-card').shadowRoot.querySelector('.g'))));
    await phone.page.goto(AI); await tapBookmark(phone.page, code);
    await phone.page.waitForFunction(() => document.querySelector('#nd-ask-card')?.shadowRoot.querySelector('.g'), null, {timeout: 20000});
    const cardText = await phone.page.evaluate(() => document.querySelector('#nd-ask-card').shadowRoot.querySelector('.m').textContent);
    check('bookmark: card shows what was read', /請回答這題並逐選項解析/.test(cardText) && /2 個問答、1 張圖片/.test(cardText), cardText);
    await shot(phone.page, 'phone-google');
    const [saver] = await Promise.all([phone.context.waitForEvent('page'), phone.page.locator('#nd-ask-card .g').click()]);
    await saver.waitForFunction(() => document.getElementById('ask-result')?.dataset.state === 'wait', null, {timeout: 20000});
    check('ask.html without sign-in: kept on this device, one button to sign in', /已經存在這台裝置/.test(await saver.textContent('#ask-result-text')) && await saver.locator('#ask-line-list li').count() === 1 && inboxFiles().length === 0);
    await shot(saver, 'phone-wait');
    await phone.page.waitForFunction(() => /已存到筆記網站/.test(document.querySelector('#nd-ask-card')?.shadowRoot.textContent || ''));
    check('Google page: told that it was saved', true);
    await saver.reload();
    await saver.waitForFunction(() => document.querySelectorAll('#ask-line-list li').length === 1);
    check('still there after the page was reloaded', true);
    await saver.getByText('登入並上傳').click();
    await saver.waitForFunction(() => document.getElementById('ask-result')?.dataset.state === 'ok', null, {timeout: 20000});
    check('after sign-in: one file in Drive, nothing left waiting', inboxFiles().length === 1 && await saver.isHidden('#ask-line'));
    await shot(saver, 'phone-saved');
    const saved = json(inboxFiles()[0]), [t1, t2] = saved.turns;
    check('question, picture and answer of the first turn', t1.q === '請回答這題並逐選項解析，再用表格比較 gemfibrozil 和 fenofibrate。' && t1.images.length === 1 && t1.images[0].src === picture && t1.images[0].w === 900);
    check('answer: headings, lists, table; no buttons, hidden text, links or page foot', /<h4>逐選項解析<\/h4><ol><li>/.test(t1.a) && /<table><tbody><tr><th>項目<\/th>/.test(t1.a) && /CrCl &lt; 30/.test(t1.a) && !/匯出|看不到|藏起來|頁尾|可能有誤|href|class=|style=|編輯/.test(t1.a), t1.a);
    check('second turn: question, inline and big formula, suggested questions', t2.q === '第二題：請列出 k 的公式' && t2.a.includes('<span data-note-math="inline">k</span>') && t2.a.includes('<span data-note-math="block">k=\\frac{CL}{V_{d}} =0.125\\text{ hr}^{-1}</span>') && /<ul><li>半衰期怎麼算？<\/li><li>分布體積是什麼？<\/li><\/ul>/.test(t2.a), t2.a);

    // a browser that cuts the link between the two tabs: the question travels in the address
    await phone.page.goto(AI); await phone.page.evaluate(() => {const open = window.open.bind(window); window.open = url => open(url, '_blank', 'noopener') || {postMessage() {}};});
    await tapBookmark(phone.page, code); await phone.page.waitForFunction(() => /讀好了/.test(document.querySelector('#nd-ask-card')?.shadowRoot.textContent || ''), null, {timeout: 20000});
    const [cut] = await Promise.all([phone.context.waitForEvent('page'), phone.page.locator('#nd-ask-card .g').click()]);
    await cut.waitForFunction(() => /沒有收到題目/.test(document.getElementById('ask-result-text')?.textContent || '')); await cut.close();
    await phone.page.waitForFunction(() => /換個方式存/.test(document.querySelector('#nd-ask-card')?.shadowRoot.textContent || ''), null, {timeout: 15000});
    await phone.page.locator('#nd-ask-card .g').click(); await phone.page.waitForURL(/ask\.html/); await phone.page.getByText('存進暫存區').first().waitFor();
    check('no link between the tabs: arrives through the address, asks before saving', /請回答這題/.test(await phone.page.textContent('#ask-result-text')) && !/data=/.test(phone.page.url()));
    await phone.page.locator('#ask-result').getByText('存進暫存區').click();
    await phone.page.waitForFunction(() => document.getElementById('ask-result')?.dataset.state === 'ok', null, {timeout: 20000});
    check('the same question again: recognised, still one file', inboxFiles().length === 1 && /已經存過/.test(await phone.page.textContent('#ask-result-text')));

    // a browser that does not open the new tab at all: the same second way
    await phone.page.goto(AI); await phone.page.evaluate(() => {window.open = () => null;}); await tapBookmark(phone.page, code);
    await phone.page.waitForFunction(() => /讀好了/.test(document.querySelector('#nd-ask-card')?.shadowRoot.textContent || ''), null, {timeout: 20000}); await phone.page.locator('#nd-ask-card .g').click();
    await phone.page.waitForFunction(() => /換個方式存/.test(document.querySelector('#nd-ask-card')?.shadowRoot.textContent || '')); await phone.page.locator('#nd-ask-card .g').click();
    await phone.page.waitForURL(/ask\.html/); await phone.page.locator('#ask-result').getByText('存進暫存區').waitFor();
    check('new tab blocked: also arrives through the address', /請回答這題/.test(await phone.page.textContent('#ask-result-text')));

    /* 2. the same conversation on the computer through the extension's code: recognised */
    const pc = await device('pc');
    await pc.page.goto(BASE + 'ask.html');
    const viaExtension = await pc.page.evaluate(async ({html, payload}) => {
        const {saveAsk, askKey} = await import('./extension/save.js'), auth = {get: async () => 't', invalidate: async () => {}};
        const first = await saveAsk(payload, {auth}), sameKey = await askKey(payload.turns[0]) === await NoteAskBox.keyOf(payload.turns[0]);
        const more = {...payload, turns: [...payload.turns, {q: '第三題', images: [], a: '<p>答</p>'}]};
        const second = await saveAsk(more, {auth}), third = await saveAsk(more, {auth});
        const other = await saveAsk({...payload, turns: [{q: '另一題', images: [{src: html, w: 10, h: 10}], a: '<p>x</p>'}]}, {auth, cache: {}});
        return {first, second, third, other, sameKey};
    }, {html: 'data:image/png;base64,' + (await noise(700, 500)).toString('base64'), payload: {url: AI, turns: saved.turns.map(t => ({q: t.q, a: t.a, images: t.images}))}});
    check('extension: same key as the phone, same conversation is not saved twice', viaExtension.sameKey && viaExtension.first.state === 'same' && inboxFiles().length === 2, JSON.stringify(viaExtension));
    check('extension: more questions later → the same item grows; again → nothing', viaExtension.second.state === 'updated' && viaExtension.second.id === viaExtension.first.id && viaExtension.third.state === 'same' && json(drive.files.get(viaExtension.first.id)).turns.length === 3);
    const big = json(drive.files.get(viaExtension.other.id)).turns[0].images[0];
    check('extension: a big picture keeps its original as a separate file', big.file && drive.files.get(big.file)?.mimeType === 'image/png' && big.src.startsWith('data:image/jpeg'), JSON.stringify(big).slice(0, 100));

    /* 3. the window in the notes app */
    const page = pc.page;
    await page.goto(BASE + '?inbox=1'); await signIn(page);
    await page.waitForSelector('#askModal.active .ask-title', {timeout: 20000});
    check('?inbox=1 opens the window; the address is clean again', !/inbox/.test(page.url()));
    await page.waitForFunction(() => document.querySelectorAll('#ask-list .ask-item:not(.ask-loading)').length === 2);
    check('badge on the bottom bar', await page.textContent('#dock-ask .dock-ask-count') === '2');
    const box = await page.locator('#askModal .ask-content').boundingBox();
    const card = page.locator('.ask-item', {hasText: '另一題'}), first = page.locator('.ask-item', {hasText: '請回答這題'});
    await first.locator('.ask-head').click(); await page.waitForTimeout(500);
    await shot(page, 'pc-open');
    check('opening a question does not change the window size', JSON.stringify(await page.locator('#askModal .ask-content').boundingBox()) === JSON.stringify(box));
    check('formulas are drawn, answer is labelled', await page.evaluate(() => [...document.querySelectorAll('#ask-list [data-note-math]')].some(n => n.shadowRoot?.querySelector('.katex') || n.querySelector('.katex'))) && await first.locator('.ask-answer-label').count() === 3);
    await first.locator('[data-ask-turn="2"]').uncheck();
    await first.locator('[data-ask="new"]').click(); await page.waitForSelector('#noteModal.active');
    const draft = await page.innerHTML('#modal-text');
    check('new note: ticked questions with the picture, each answer folded up below its question', /請回答這題/.test(draft) && /第二題/.test(draft) && !/第三題/.test(draft) && /data-inline-image/.test(draft)
        && await page.locator('#modal-text .note-fold').count() === 2 && await page.locator('#modal-text .note-fold .note-table-block').count() === 1 && !(await page.locator('#modal-text .note-fold-body').first().isVisible()) && await page.textContent('#modal-text .note-fold-title >> nth=0') === 'AI 回答（待確認）', draft.replace(/data:[^"]+/g, 'DATA'));
    await shot(page, 'pc-note'); await page.locator('#modal-text .note-fold-title').first().click({position: {x: 8, y: 12}}); await page.waitForTimeout(200); await shot(page, 'pc-note-open'); await page.locator('#modal-text .note-fold-title').first().click({position: {x: 8, y: 12}});
    await page.locator('#modal-text > div').first().click();
    await page.keyboard.type('我的重點：');
    await page.click('#noteModal .btn-save');
    await page.waitForFunction(() => document.querySelector('#askModal.active .ask-done-toggle'), null, {timeout: 20000});
    check('after saving: marked as done, back to the list', drive.files.get(viaExtension.first.id).appProperties.ndDone === '3' && await page.textContent('#dock-ask .dock-ask-count') === '1');
    const note = await page.evaluate(() => notesData.find(n => /我的重點/.test(n.text)));
    check('saved as folds (<details>) with the table inside', (note.text.match(/<details/g) || []).length === 2 && /<details[^>]*><summary[^>]*>AI 回答（待確認）<\/summary>[\s\S]*note-table-block[\s\S]*<\/details>/.test(note.text) && !/note-fold/.test(note.text), note.text.replace(/data:[^"]+/g, 'DATA').slice(0, 900));
    // into an existing note
    await card.locator('.ask-head').click();
    check('action row: one line, one coloured button', await card.evaluate(n => {const row = n.querySelector('.ask-actions'), tops = [...row.children].filter(c => c.offsetWidth).map(c => c.offsetTop + c.offsetHeight / 2); return Math.max(...tops) - Math.min(...tops) < 4 && row.querySelectorAll('.ask-main').length === 1;}));
    await card.locator('[data-ask="menu"]').click(); await shot(page, 'pc-menu'); await page.keyboard.press('Escape');
    check('Esc closes only the ⋯ menu', !(await page.locator('.ask-menu').count()) && await page.locator('#askModal.active').count() === 1);
    await card.locator('[data-ask="append"]').click(); await page.fill('#ask-find', '我的重點'); await page.waitForSelector('#ask-found button');
    await shot(page, 'pc-find');
    await page.click('#ask-found button'); await page.waitForSelector('#noteModal.active'); await page.waitForTimeout(300);
    const joined = await page.innerHTML('#modal-text');
    check('add to an existing note: old text stays on top, question + answer below', joined.indexOf('我的重點') < joined.indexOf('另一題') && /待確認/.test(joined), joined.replace(/data:[^"]+/g, 'DATA').slice(0, 500));
    check('the original big picture is used, not the small copy', await page.evaluate(() => [...document.querySelectorAll('#modal-text img')].at(-1).src.startsWith('data:image/png')));
    await page.click('#noteModal .btn-save'); await page.waitForFunction(() => !document.querySelector('#noteModal.active'));
    await page.waitForTimeout(2500);
    check('last one done: the note is shown, no badge', await page.isHidden('#dock-ask .dock-ask-count') && !(await page.locator('#askModal.active').count()));
    const folded = page.locator('.note-item[data-id="' + note.id + '"] .note-text details').first();
    await folded.locator('summary').first().click(); check('reading: one press shows the answer, one more hides it', await folded.locator('table').isVisible()); await shot(page, 'pc-reading');
    await folded.locator('summary').first().click(); check('… hidden again', !(await folded.locator('table').isVisible()));

    /* 4. paste form, delete, put back */
    await page.click('#dock-ask'); await page.click('#ask-add'); await page.fill('.ask-q-input', '自己貼的題目 aspirin');
    await page.locator('#ask-paste-view input[type=file]').setInputFiles({name: 'a.jpg', mimeType: 'image/jpeg', buffer: await photo(400, 200, 'mine')});
    await page.evaluate(() => {const target = document.querySelector('.ask-a-input'), data = new DataTransfer(); target.focus();
        data.setData('text/html', '<meta charset="utf-8"><div style="color:#fff;background:#202124"><h3>重點</h3><p style="font-size:30px"><span style="font-weight:700">抑制</span> COX<script>window.bad=1</' + 'script></p></div>'); data.setData('text/plain', '重點\n抑制 COX');
        target.dispatchEvent(new ClipboardEvent('paste', {clipboardData: data, bubbles: true, cancelable: true}));});
    await shot(page, 'pc-paste');
    await page.click('#ask-paste-view [data-form="save"]');
    await page.waitForFunction(() => [...document.querySelectorAll('#ask-list .ask-title')].some(n => /自己貼的題目/.test(n.textContent)) && !document.querySelector('[data-ask-waiting]'), null, {timeout: 20000});
    const pasted = json(inboxFiles().find(f => /自己貼的題目/.test(f.content.toString())));
    check('paste form: text, picture and a clean answer (no colours from the dark page)', pasted.turns[0].images.length === 1 && /<h4>重點<\/h4>/.test(pasted.turns[0].a) && /<b>抑制<\/b> COX/.test(pasted.turns[0].a) && !/style|script|font/.test(pasted.turns[0].a), pasted.turns[0].a);
    await page.click('[data-ask="show-done"]'); await page.waitForSelector('.ask-done .ask-item:not(.ask-loading) .ask-title');
    const done = page.locator('.ask-done .ask-item').first(); await done.locator('.ask-head').click(); await page.locator('.ask-done .ask-open [data-ask="menu"]').click(); await page.click('.ask-menu [data-ask="undone"]');
    await page.waitForFunction(() => document.querySelector('#dock-ask .dock-ask-count')?.textContent === '2');
    check('已整理 → 放回暫存區', true);
    const before = inboxFiles().length; await page.locator('.ask-item', {hasText: '自己貼的題目'}).locator('.ask-head').click(); await page.locator('.ask-open [data-ask="menu"]').click(); await page.click('.ask-menu [data-ask="delete"]');
    await page.waitForFunction(() => document.querySelector('#dock-ask .dock-ask-count')?.textContent === '1');
    check('delete: the file goes to the Drive bin', inboxFiles().length === before - 1);
    await page.keyboard.press('Escape'); check('Esc closes the window', !(await page.locator('#askModal.active').count()));

    /* 5. another subject; phone layout of the window */
    await page.click('#dock-ask'); const other = page.locator('#ask-list > ul .ask-item').first(); await other.locator('.ask-head').click();
    await page.locator('.ask-open [data-ask-book]').selectOption('herbal'); await page.locator('.ask-open [data-ask="menu"]').click(); await page.click('.ask-menu [data-ask="question"]');
    await page.waitForURL(/book=herbal/, {timeout: 20000}); await signIn(page); await page.waitForSelector('#noteModal.active', {timeout: 20000});
    check('another subject: opens it and goes on there; 只放題目 brings no answer', (await page.textContent('#modal-text')).length > 3 && !(await page.locator('#modal-text .note-fold').count()));
    await page.click('#noteModal .btn-save'); await page.waitForTimeout(1500);
    /* the emergency copy must not fill the settings storage (then no choice and no sign-in could be remembered) */
    await page.evaluate(() => {notesData[0] = {...notesData[0], text: notesData[0].text + '<div>tail</div>'}; autoSave(); window.dispatchEvent(new Event('pagehide'));}); await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(800);
    check('no copy of the notes is left in localStorage once the database has them', await page.evaluate(() => !Object.keys(localStorage).some(k => /:draft$/.test(k))), await page.evaluate(() => Object.keys(localStorage).join()));

    /* old copies of text pages in the browser */
    for (let i = 0; i < 4; i++) {await page.evaluate(i => {notesData[0] = {...notesData[0], text: notesData[0].text + '<div>' + i + '</div>'}; autoSave();}, i); await page.waitForTimeout(400); await page.evaluate(() => notePersistence.flush());}
    const copies = await page.evaluate(async () => {const before = notesData[0].text, removed = await noteDriveCloud.tidyCache(), again = await noteDriveCloud.tidyCache(); return {removed, again, same: before === notesData[0].text};});
    check('old copies left by earlier saves are removed, notes untouched', copies.removed >= 3 && copies.again === 0 && copies.same, JSON.stringify(copies));

    const small = await phone.context.newPage(); await small.goto(BASE + '?book=pharmacology'); await signIn(small); await small.waitForTimeout(4000);
    for (const width of [402, 375, 360]) {
        await small.setViewportSize({width, height: 800}); await small.waitForTimeout(350);
        const rows = () => small.evaluate(() => {const d = document.getElementById('note-reader-dock'), rows = []; for (const n of d.children) if (!n.hidden && n.offsetWidth && n.id !== 'note-reader-message' && !rows.some(t => Math.abs(t - n.offsetTop) < 12)) rows.push(n.offsetTop); return [rows.length, d.scrollWidth - d.clientWidth];});
        const plain = await rows(); await small.evaluate(() => {document.getElementById('search-input').value = '重點'; filterNotes();}); await small.waitForTimeout(500); const searching = await rows();
        await small.evaluate(() => {document.getElementById('search-input').value = ''; filterNotes();});
        check('phone ' + width + ': bottom bar stays two rows, also while searching', plain[0] <= 2 && searching[0] <= 2 && plain[1] <= 0 && searching[1] <= 0, JSON.stringify([plain, searching]));
    }
    await small.setViewportSize({width: 402, height: 874}); await small.waitForTimeout(300);
    await small.locator('#dock-ask').tap(); await small.waitForSelector('#askModal.active'); await small.locator('[data-ask="show-done"]').tap(); await small.waitForSelector('.ask-done .ask-item:not(.ask-loading)');
    await small.locator('.ask-done .ask-head').first().tap(); await small.waitForTimeout(500);
    await shot(small, 'phone-window');
    check('phone: the window fills the screen, nothing sticks out sideways', await small.evaluate(() => {const c = document.querySelector('.ask-content').getBoundingClientRect(), l = document.getElementById('ask-list'); return Math.round(c.width) === innerWidth && Math.round(c.height) === innerHeight && l.scrollWidth <= l.clientWidth + 1;}));
    for (const width of [402, 375, 360]) {
        await small.setViewportSize({width, height: 874}); await small.waitForTimeout(150);
        check('phone ' + width + ': action row stays on one line', await small.evaluate(() => {const row = document.querySelector('.ask-open .ask-actions'), tops = [...row.children].filter(c => c.offsetWidth).map(c => c.offsetTop + c.offsetHeight / 2); return Math.max(...tops) - Math.min(...tops) < 4 && row.scrollWidth <= row.clientWidth;}));
    }
    await small.setViewportSize({width: 402, height: 874}); await small.locator('.ask-open [data-ask="menu"]').tap(); await shot(small, 'phone-menu');
    check('phone: the ⋯ menu is inside the screen', await small.evaluate(() => {const r = document.querySelector('.ask-menu').getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;}));
    await small.touchscreen.tap(60, 60); check('tap outside closes the menu', !(await small.locator('.ask-menu').count()));
    await small.locator('#ask-helper').tap(); await shot(small, 'phone-help');
} catch (error) {check('test ran to the end', false, String(error.stack || error).slice(0, 900));}
if (problems.length) {check('no script errors', false, problems.join(' | '));} else check('no script errors', true);
await browser.close();
console.log(results.filter(Boolean).length + ' PASS, ' + results.filter(r => !r).length + ' FAIL');
process.exit(results.every(Boolean) ? 0 : 1);

// 保持登入 (v59): the real tools/image-proxy.gs, the notes page, signin.html, ask.html and shopping.html on several devices.
// Run: node test/keep-login.mjs   (SHOTS=/tmp/x keeps screenshots; OLD_SCRIPT=/path tries an older script file)
import {readFile} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {createRequire} from 'node:module';
import {gunzipSync} from 'node:zlib';
import {createMockDrive} from './mock-drive.mjs';
import {createNoteScript, NOTE_SCRIPT} from './note-script-mock.mjs';
const {chromium} = createRequire(import.meta.url)('/opt/npm-tools/node_modules/playwright');
const SITE = new URL('..', import.meta.url).pathname, ORIGIN = 'https://paul36959401.github.io', BASE = ORIGIN + '/pharmacy-notes/', SHOTS = process.env.SHOTS || '';
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.gs': 'text/plain; charset=utf-8', '.webmanifest': 'application/manifest+json'};
const check = (name, ok, detail = '') => {console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok || !detail ? '' : ' — ' + detail)); if (!ok) process.exitCode = 1;};
const drive = createMockDrive(), FOLDER = 'application/vnd.google-apps.folder', script = await createNoteScript();
const root = drive.add({name: '藥學筆記雲端工作台', mimeType: FOLDER});
const box = drive.add({name: '題目暫存區', mimeType: FOLDER, parents: [root.id]});
const askFile = (id, turns, marks) => drive.add({name: 'ask-' + id + '.json', mimeType: 'application/json', parents: [box.id], appProperties: marks,
    content: Buffer.from(JSON.stringify({v: 1, id, from: 'google-ai', url: '', title: '題目 ' + id, savedAt: Date.now(), turns: Array.from({length: turns}, (_, i) => ({q: id + ' 第 ' + i + ' 題', a: '<p>答</p>', images: []}))}))});

const browser = await chromium.launch(), problems = [];
async function device(label, options = {}) {
    const context = await browser.newContext({viewport: {width: 1100, height: 900}, serviceWorkers: 'block', ...options});
    await drive.install(context); await script.install(context);
    await context.route(ORIGIN + '/**', async route => {
        let path = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/pharmacy-notes\//, '/'); if (path.endsWith('/')) path += 'index.html';
        try {
            let body = await readFile(join(SITE, normalize(path)));
            if (path === '/js/config.js') body = Buffer.from(body.toString().replace(/imageProxyUrl: '[^']*'/, "imageProxyUrl: '" + NOTE_SCRIPT + "'"));
            await route.fulfill({status: 200, headers: {'content-type': types[extname(path)] || 'application/octet-stream'}, body});
        } catch (_) {await route.fulfill({status: 404, body: 'not found'});}
    });
    context.on('page', p => {p.on('pageerror', e => problems.push(label + ': ' + e.message)); p.on('dialog', d => d.accept());});
    return {context, page: await context.newPage()};
}
const started = page => page.waitForFunction(() => window.noteDriveStartupComplete === true, null, {timeout: 60000});
async function signIn(page) {
    await page.waitForFunction(() => window.noteDriveStartupComplete === true || !document.getElementById('site-gate-button').hidden, null, {timeout: 60000});
    if (await page.isVisible('#site-gate-button')) await page.click('#site-gate-button');
    await started(page);
}
const windows = page => page.evaluate(() => window.__tokenRequests || 0);   // how often a Google window was asked for
const local = (page, key) => page.evaluate(k => localStorage.getItem(k), key);
const expire = page => page.evaluate(() => {const t = JSON.parse(localStorage.getItem('nd-token-v1') || 'null'); if (t) localStorage.setItem('nd-token-v1', JSON.stringify({...t, expiresAt: Date.now() - 1000}));});
const synced = page => page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 60000});
const addNote = async (page, text) => {await page.evaluate(() => openAddModal()); await page.click('#modal-text'); await page.keyboard.type(text); await page.keyboard.press('Escape'); await page.waitForTimeout(2600); await synced(page);};
const inCloud = text => [...drive.files.values()].some(f => f.name.startsWith('nd-catalog-') && (f.mimeType === 'application/gzip' ? gunzipSync(f.content) : f.content).toString().includes(text));
const shot = async (page, name) => {if (SHOTS) await page.screenshot({path: SHOTS + '/' + name + '.png'});};
const keepText = page => page.textContent('#keep-text');

try {
    /* ---------- the script by itself ---------- */
    script.state.drive = false; check('script: checkSetup says what is missing (permission)', /還沒有允許/.test(script.checkSetup()));
    script.state.drive = true; script.state.api = false; check('script: checkSetup says what is missing (Drive API)', /Google Drive API/.test(script.checkSetup()));
    script.state.api = true; check('script: checkSetup ✅', /✅/.test(script.checkSetup()));
    const key = 'k'.repeat(43), owner = 'tok-' + 'x'.repeat(30);
    check('script: nobody else can register a device', script.post({action: 'pair', token: 'stranger-' + 'x'.repeat(30), device: key}).code === 'PROXY_AUTH' && script.post({action: 'pair', token: 'otherapp-' + 'x'.repeat(30), device: key}).code === 'PROXY_AUTH'
        && script.post({action: 'pair', device: key}).code === 'PROXY_AUTH' && script.post({action: 'pair', token: 'script-' + 'x'.repeat(30), device: key}).code === 'PROXY_AUTH' && script.props.size === 0);
    check('script: an unknown, short or missing key gets no token', ['z'.repeat(43), 'k', '', undefined, null, {}].every(k => script.post({action: 'token', device: k}).code === 'DEVICE_UNKNOWN') && script.post({action: 'forget', device: 'z'.repeat(43), others: true}).code === 'DEVICE_UNKNOWN');
    check('script: owner registers, gets a token; only the fingerprint of the key is kept', script.post({action: 'pair', token: owner, device: key, name: 'x'}).success && /^script-/.test(script.post({action: 'token', device: key}).token) && ![...script.props].flat().some(v => v.includes(key)));
    const entry = [...script.props.keys()][0]; script.props.set(entry, JSON.stringify({name: 'x', at: 1, seen: Date.now() - 366 * 86400000}));
    check('script: not used for a year = signed out', script.post({action: 'token', device: key}).code === 'DEVICE_UNKNOWN' && script.props.size === 0);
    for (let i = 0; i < 23; i++) script.post({action: 'pair', token: owner, device: String(i).padStart(43, 'd')});
    check('script: at most 20 devices', script.props.size === 20); script.props.clear();
    check('script: pictures still work with the normal sign-in, not without', script.post({url: 'https://example.com/a.png', token: owner}).mime === 'image/png' && script.post({url: 'https://example.com/a.png'}).code === 'PROXY_AUTH');

    /* ---------- before the script is updated: everything as before ---------- */
    const newer = await readFile(new URL('../tools/image-proxy.gs', import.meta.url), 'utf8');
    script.replace(process.env.OLD_SCRIPT ? await readFile(process.env.OLD_SCRIPT, 'utf8') : newer.replace("switch (body.action || 'image')", "switch ('image')"));
    const pc = await device('pc'); let page = pc.page;
    await page.goto(BASE + '?book=pharmacology'); await signIn(page); await addNote(page, '第一則 warfarin');
    check('old script: recognised', await page.evaluate(() => noteKeepLogin.check()) === 'old');
    await page.evaluate(() => noteKeepLogin.offer(() => {window.__offered = true;}));
    check('old script: no question on the notes page, looked at again tomorrow', !(await page.evaluate(() => window.__offered)) && /"at"/.test(await local(page, 'nd-keep-asked')));
    const setup = await pc.context.newPage(); await setup.goto(BASE + 'signin.html');
    await setup.waitForFunction(() => /還沒設定/.test(document.getElementById('keep-text').textContent));
    check('signin.html: opens the steps', await setup.locator('#keep-setup[open]').count() === 1); await setup.setViewportSize({width: 900, height: 1200}); await shot(setup, 'setup');
    await pc.context.grantPermissions(['clipboard-read', 'clipboard-write'], {origin: ORIGIN}); await setup.click('#keep-copy'); await setup.waitForFunction(() => /已複製/.test(document.getElementById('keep-copied').textContent));
    check('signin.html: the button copies the whole script', (await setup.evaluate(() => navigator.clipboard.readText())).replace(/\r\n/g, '\n') === newer);

    /* ---------- marks from before v59, only visible to the site's own sign-in ---------- */
    const done = askFile('old-done', 2, {ndKind: 'ask', ndKey: 'k1', ndTurns: '2', ndSum: 's1', ndDone: '2'}), open = askFile('old-open', 1, {ndKind: 'ask', ndKey: 'k2', ndTurns: '1', ndSum: 's2'});
    const photoDone = drive.add({name: 'photo-abcdefgh1-01.jpg', mimeType: 'image/jpeg', parents: [box.id], appProperties: {ndDone: '1'}, content: Buffer.from('x')});
    const backups = [...drive.files.values()].find(f => f.name === '每週備份') || drive.add({name: '每週備份', mimeType: FOLDER, parents: [root.id]});
    drive.add({name: 'backup-pharmacology-2026-12-01-aaaaaaaa.json', mimeType: 'application/json', parents: [backups.id], appProperties: {ndKind: 'manual', ndCount: '77', ndCreatedAt: '2026-12-01T00:00:00Z'}, content: Buffer.from('{}')});

    /* ---------- the script is updated ---------- */
    script.replace(newer); script.state.drive = false;
    await setup.click('#keep-again'); await setup.waitForFunction(() => /還沒有允許/.test(document.getElementById('keep-text').textContent));
    check('signin.html: updated but not allowed yet: says so', true);
    script.state.drive = true;
    // A token that Drive does not accept must not cost the sign-in that works.
    drive.refused.add('*script');
    const refusedStart = await page.evaluate(() => noteKeepLogin.start().then(() => 'ok', e => e.code));
    check('a token that does not open the folder: nothing changes on this device', refusedStart === 'KEEP_TEST' && !(await local(page, 'nd-keep-v1')) && await page.evaluate(() => noteAuth.hasValidToken()));
    await page.waitForTimeout(300); check('… and the device is not left registered', script.props.size === 0); drive.refused.clear();

    await page.evaluate(() => localStorage.removeItem('nd-keep-asked')); await page.reload(); await started(page);
    await page.waitForSelector('#note-cloud-news:not([hidden])', {timeout: 40000});
    check('notes page: asks once', /一直保持登入/.test(await page.textContent('#note-cloud-news .cloud-news-text'))); await shot(page, 'question');
    const before = await windows(page);
    await page.click('#note-cloud-news .cloud-news-main'); await page.waitForFunction(() => /不用再登入/.test(document.querySelector('#note-cloud-news .cloud-news-text').textContent), null, {timeout: 20000});
    check('one click, no Google window', await windows(page) === before && !!(await local(page, 'nd-keep-v1')) && script.props.size === 1);
    const secret = JSON.parse(await local(page, 'nd-keep-v1')).key;
    check('the key is on this device only', secret.length === 43 && ![...script.props].flat().some(v => v.includes(secret)) && ![...drive.files.values()].some(f => f.content.toString().includes(secret)));
    drive.used.length = 0; await page.waitForTimeout(7000);
    check('Drive is used with the new token from now on', drive.used.length > 0 && drive.used.every(t => t.startsWith('script-')), drive.used.slice(0, 3).join());

    /* ---------- later: the token has run out ---------- */
    {
        await expire(page); await page.reload(); await started(page);
        check('reopened with an expired token: notes at once, no sign-in page', await page.isHidden('#site-gate') && /warfarin/.test(await page.textContent('#note-list')));
        await addNote(page, '第二則 heparin');
        check('reopened: saved to Drive without a Google window', await windows(page) === 0 && inCloud('heparin') && await page.locator('#auth-reconnect').count() === 0);
    }
    const list = await page.evaluate(() => noteDriveServer.ask.list()), by = id => list.find(f => f.fileId === id);
    check('marks from before are still there', by(done.id).done === 2 && by(done.id).turns === 2 && by(open.id).done === 0 && by(photoDone.id).done === 1, JSON.stringify(list));
    const saved = (await page.evaluate(() => noteDriveServer.call({book: 'pharmacology', action: 'backups'})));
    check('weekly backups keep their numbers', JSON.stringify(saved).includes('77'), JSON.stringify(saved).slice(0, 300));
    // The 小幫手 1.1.1 still writes marks this device cannot see.
    const helper = askFile('from-helper', 1, {ndKind: 'ask', ndKey: 'k3', ndSum: 'h1', ndTurns: '1'});
    await page.evaluate(id => noteDriveServer.ask.list().then(() => noteDriveServer.ask.mark([id], 1)), helper.id);
    const longer = askFile('tmp', 3, {}); helper.content = longer.content; drive.files.delete(longer.id); helper.appProperties.ndTurns = '3';
    const grown = (await page.evaluate(() => noteDriveServer.ask.list())).find(f => f.fileId === helper.id);
    check('小幫手 adds questions to a finished item: it is open again', grown.turns === 3 && grown.done === 1, JSON.stringify(grown));
    check('… its own mark is left alone', helper.appProperties.ndSum === 'h1');

    // In the middle of a visit
    drive.refused.add('script-token-of-the-owner-0'); script.state.tokens = 1;
    await addNote(page, '第三則 digoxin');
    check('token refused in the middle: a new one is fetched, the note is saved', await windows(page) === 0 && inCloud('digoxin') && drive.used.at(-1) === 'script-token-of-the-owner-1');
    script.state.life = 95; await expire(page); await page.reload(); await started(page); await synced(page);
    const asked = script.calls.filter(c => c.action === 'token').length; script.state.tokens = 2; await page.waitForTimeout(48000);
    check('renewed in time while the page is open', script.calls.filter(c => c.action === 'token').length > asked && await windows(page) === 0 && await page.locator('#auth-reconnect').count() === 0, String(script.calls.filter(c => c.action === 'token').length - asked));
    check('… and not all the time', script.calls.filter(c => c.action === 'token').length - asked <= 4); script.state.life = 3599;

    // Pictures from other sites go through the script with the device's key
    const shown = await page.evaluate(() => noteDriveServer.call({book: 'pharmacology', action: 'externalImage', url: 'https://example.com/a.png'}));
    const last = script.calls.at(-1); check('pictures from other sites: with the key of the device', shown.success && last.device === secret && !last.token && last.url === 'https://example.com/a.png', JSON.stringify([shown, last]).slice(0, 300));

    /* ---------- the script does not answer ---------- */
    script.state.down = true; await expire(page); await page.reload(); await started(page);
    check('script down: the notes on this device are shown', /digoxin/.test(await page.textContent('#note-list')) || /heparin/.test(await page.textContent('#note-list')) || /warfarin/.test(await page.textContent('#note-list')));
    await page.waitForSelector('#auth-reconnect', {timeout: 30000}); await shot(page, 'reconnect');
    check('script down: a button for the usual way', /自動登入暫時沒有成功/.test(await page.textContent('#auth-reconnect')));
    await page.click('#auth-reconnect button'); await page.waitForFunction(() => !document.getElementById('auth-reconnect')); await synced(page);
    check('script down: the usual way works, the device stays registered', await windows(page) === 1 && !!(await local(page, 'nd-keep-v1')));
    script.state.down = false; await expire(page); await page.reload(); await started(page); await synced(page);
    check('script back: quiet again', await windows(page) === 0);

    /* ---------- the other pages of the site ---------- */
    await expire(page); const ask = await pc.context.newPage(); await ask.goto(BASE + 'ask.html');
    await ask.fill('.ask-q-input', '保持登入測試題'); await ask.locator('.ask-form .ask-main').click();
    await ask.waitForFunction(() => document.getElementById('ask-result').dataset.state === 'ok', null, {timeout: 20000});
    check('ask.html: a question goes up without signing in', await windows(ask) === 0 && [...drive.files.values()].some(f => f.name.startsWith('ask-') && f.content.toString().includes('保持登入測試題')));
    await expire(page); const shop = await pc.context.newPage(); await shop.goto(BASE + 'shopping.html');
    await shop.waitForFunction(() => window.noteShopping?.state.loadedFromCloud, null, {timeout: 30000});
    check('shopping.html: opens without signing in', await windows(shop) === 0); await ask.close(); await shop.close();

    /* ---------- a second device; signing out ---------- */
    const phone = await device('phone', {viewport: {width: 390, height: 800}, hasTouch: true, isMobile: true});
    await phone.page.goto(BASE + 'signin.html'); await phone.page.waitForFunction(() => /先登入一次/.test(document.getElementById('keep-text').textContent));
    await phone.page.click('#keep-actions button'); await phone.page.waitForFunction(() => /準備好了/.test(document.getElementById('keep-text').textContent)); await shot(phone.page, 'phone-ready');
    await phone.page.click('#keep-actions button'); await phone.page.waitForFunction(() => /✅/.test(document.getElementById('keep-text').textContent), null, {timeout: 20000}); await shot(phone.page, 'phone-on');
    check('phone: set up from signin.html', script.props.size === 2);
    await phone.page.goto(BASE + '?book=pharmacology'); await started(phone.page); await synced(phone.page);
    check('phone: opens the notes with the script\'s token', await windows(phone.page) === 0 && /digoxin|heparin|warfarin/.test(await phone.page.textContent('#note-list')));
    await setup.reload(); await setup.waitForFunction(() => /✅/.test(document.getElementById('keep-text').textContent));
    await setup.getByText('登出其他裝置', {exact: true}).click(); await setup.waitForFunction(() => /已登出其他 1 台/.test(document.getElementById('keep-text').textContent));
    await expire(phone.page); await phone.page.reload(); await phone.page.waitForFunction(() => !localStorage.getItem('nd-keep-v1'), null, {timeout: 20000});
    await phone.page.waitForFunction(() => window.__tokenRequests === 1);   // (the pretend Google window signs in at once)
    check('signed out from the computer: the phone has to use the Google window again', script.props.size === 1);
    await phone.page.waitForTimeout(500);
    await expire(phone.page); await phone.page.reload(); await phone.page.waitForSelector('#site-gate-button', {state: 'visible'});
    check('… and gets the normal sign-in page', true);
    await setup.getByText('登出這台裝置', {exact: true}).click(); await setup.waitForFunction(() => /先登入一次/.test(document.getElementById('keep-text').textContent));
    check('this device signed out: no key, no token, nothing registered', !(await local(setup, 'nd-keep-v1')) && !(await local(setup, 'nd-token-v1')) && script.props.size === 0);
    await page.goto(BASE + '?book=pharmacology'); await page.waitForSelector('#site-gate-button', {state: 'visible'});
    await signIn(page); await synced(page); check('signing in the usual way still works', await windows(page) === 1);
    await page.waitForTimeout(16000); check('a device that was signed out on purpose is not asked again', await page.locator('#note-cloud-news:not([hidden])').count() === 0);
} catch (error) {console.error('TEST ERROR', error); process.exitCode = 1;}
finally {console.log('problems:', problems); if (problems.length) process.exitCode = 1; await browser.close();}

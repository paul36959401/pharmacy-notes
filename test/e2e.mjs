// End-to-end test against an in-memory Drive. Run: node test/e2e.mjs
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {createRequire} from 'node:module';
import {createMockDrive} from './mock-drive.mjs';
const require = createRequire(import.meta.url);
const {chromium} = require('/opt/npm-tools/node_modules/playwright');
const sharp = require('/opt/npm-tools/node_modules/sharp');

const SITE = new URL('..', import.meta.url).pathname;
const BASE = 'http://localhost:8765/pharmacy-notes/';
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.gz': 'application/gzip', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png'};
const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, BASE).pathname).replace(/^\/pharmacy-notes\//, '/');
    if (path.endsWith('/')) path += 'index.html';
    try {
        let body = await readFile(join(SITE, normalize(path)));
        if (path === '/js/config.js') body = Buffer.from(body.toString().replace(/clientId: '[^']*'/, "clientId: 'test-client.apps.googleusercontent.com'").replace(/imageProxyUrl: '[^']*'/, "imageProxyUrl: 'https://script.google.com/macros/s/TEST/exec'"));
        res.writeHead(200, {'content-type': types[extname(path)] || 'application/octet-stream'}); res.end(body);
    } catch (_) {res.writeHead(404); res.end('not found');}
}).listen(8765);

const drive = createMockDrive();
const root = drive.add({name: '藥學筆記雲端工作台', mimeType: 'application/vnd.google-apps.folder'});

async function png(w, h, color, label) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="100%" height="100%" fill="${color}"/><text x="20" y="${h / 2}" font-size="40" fill="#fff">${label}</text></svg>`;
    return 'data:image/png;base64,' + (await sharp(Buffer.from(svg)).png().toBuffer()).toString('base64');
}
async function noisePng(w, h) {
    const raw = Buffer.alloc(w * h * 3); for (let i = 0; i < raw.length; i++) raw[i] = (Math.random() * 256) | 0;
    return 'data:image/png;base64,' + (await sharp(raw, {raw: {width: w, height: h, channels: 3}}).png({compressionLevel: 0}).toBuffer()).toString('base64');
}
const inlineImg = await png(400, 250, '#dc2626', 'inline');
const gallery1 = await png(500, 300, '#2563eb', 'gallery-1');
const gallery2 = await png(300, 300, '#16a34a', 'gallery-2');
const big = await noisePng(1500, 1400);
console.log('big image MB', (big.length * 3 / 4 / 1e6).toFixed(1));
const backup = {notes: [
    {id: 'n1', title: '', text: '<p><b>Omeprazole</b>：弱鹼性的 <mark>Prodrug</mark></p><p><img src="' + inlineImg + '"></p>', categoryIds: ['c1'], starred: true, createdAt: '2025-01-01T00:00:00Z'},
    {id: 'n2', title: '舊格式圖片區', text: '<p>這則筆記的圖片在獨立圖片區</p>', images: [gallery1, gallery2], categoryIds: [], createdAt: '2025-01-02T00:00:00Z'},
    {id: 'n4', title: '連結圖片', text: '<p>阿摩的圖</p><p><img src="https://img.yamol.tw/file/test.jpg#s-591,250"></p>', categoryIds: [], createdAt: '2025-01-04T00:00:00Z'},
    {id: 'n3', title: '大圖', text: '<p>超過 5 MB 的圖</p><p><img src="' + big + '"></p>', categoryIds: [], createdAt: '2025-01-03T00:00:00Z'},
    ...Array.from({length: 12}, (_, i) => ({id: 'm' + i, title: '', text: '<p>筆記 ' + i + '</p>', categoryIds: [], createdAt: '2025-02-01T00:00:00Z'})),
    {id: '__NOTE_CATEGORIES__', _type: 'system-categories', records: [{id: 'c1', name: '胃藥', abbr: '胃藥', color: '#f59e0b'}]}
]};
const backupPath = '/tmp/nd-backup.json';
await (await import('node:fs/promises')).writeFile(backupPath, JSON.stringify(backup));

const browser = await chromium.launch();
const problems = [];
async function open(label, {fresh = true, serviceWorkers = 'block'} = {}) {
    const context = await browser.newContext({viewport: {width: 1100, height: 900}, serviceWorkers});
    await drive.install(context);
    const page = await context.newPage();
    page.on('console', m => {if (m.type() === 'error') problems.push(label + ' console: ' + m.text());});
    page.on('pageerror', e => problems.push(label + ' pageerror: ' + e.message));
    page.on('dialog', d => d.accept());
    await page.goto(BASE + '?book=pharmacology');
    return {context, page};
}
async function signInAndWait(page) {
    await page.waitForFunction(() => window.noteDriveStartupComplete === true || !document.getElementById('site-gate-button').hidden, null, {timeout: 60000});
    if (await page.isVisible('#site-gate-button')) await page.click('#site-gate-button');
    await page.waitForFunction(() => window.noteDriveStartupComplete === true, null, {timeout: 60000});
}
const headFiles = () => [...drive.files.values()].filter(f => /^pharmacology-[0-9a-f-]{36}\.json$/.test(f.name));
const check = (cond, message) => {console.log((cond ? 'PASS ' : 'FAIL ') + message); if (!cond) process.exitCode = 1;};

try {
    // 1. First visit: read-only by default.
    let {context, page} = await open('visit1');
    await page.evaluate(() => localStorage.setItem('nd-allow-write', '0'));
    await page.reload();
    await signInAndWait(page);
    check(await page.isVisible('#site-readonly'), 'read-only banner shown on first visit');
    const writesBefore = drive.stats.writes;
    await page.waitForTimeout(1500);
    check(drive.stats.writes === writesBefore, 'read-only mode wrote nothing to Drive');

    // 2. Enable editing (reloads), then import the backup JSON.
    await page.evaluate(() => localStorage.setItem('nd-allow-write', '1'));
    await page.reload();
    await signInAndWait(page);
    check(!(await page.isVisible('#site-readonly')), 'banner hidden after enabling edits');
    await page.setInputFiles('#drive-file', backupPath);
    await page.waitForFunction(() => /JSON 已同步/.test(document.getElementById('drive-message')?.textContent || ''), null, {timeout: 120000});
    console.log('import message:', await page.textContent('#drive-message'));
    await page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 120000}).catch(() => {});
    await page.waitForTimeout(2000);
    const heads = headFiles();
    check(heads.length >= 1, 'a version (head) file was written: ' + heads.length);
    const head = JSON.parse(heads.at(-1).content.toString());
    check(head.count === 19, 'head counts 19 records (16 notes + categories + edit history + draw log): ' + head.count);
    const pointer = [...drive.files.values()].find(f => f.name === 'nd-pointer-pharmacology.json');
    check(pointer && JSON.parse(pointer.content).revision === head.revision, 'pointer file points at newest version');
    const assets = [...drive.files.values()].filter(f => f.name.startsWith('nd-asset-'));
    const previews = [...drive.files.values()].filter(f => f.name.startsWith('nd-preview-'));
    check(assets.length >= 4 && previews.length >= 4, 'images stored as asset + preview files: ' + assets.length + '/' + previews.length);
    check(assets.some(f => f.content.length > 5 * 1024 * 1024), 'large image (>5 MB) uploaded via resumable upload');
    check(assets.every(f => drive.sha(f.content) === f.name.slice(9)), 'every stored image matches its SHA-256 name');
    console.log('drive request kinds:', drive.stats.byKind);

    // 2b. Convert old gallery images into the note text.
    await page.click('#drive-tools summary');
    await page.waitForSelector('#drive-gallery-convert', {state: 'visible', timeout: 3000}).catch(() => {});
    check(await page.isVisible('#drive-gallery-convert'), 'gallery convert button shows: ' + await page.textContent('#drive-gallery-convert'));
    const totalsBefore = await page.evaluate(() => noteGalleryConverter.totals());
    await page.click('#drive-gallery-convert');
    await page.waitForFunction(() => /轉換完成|不符|尚未|請先/.test(document.getElementById('drive-message')?.textContent || ''), null, {timeout: 120000});
    console.log('convert message:', await page.textContent('#drive-message'));
    const totalsAfter = await page.evaluate(() => noteGalleryConverter.totals());
    check(totalsAfter.gallery === 0 && totalsAfter.all === totalsBefore.all, 'gallery converted, image total unchanged: ' + JSON.stringify([totalsBefore, totalsAfter]));
    const n2 = await page.evaluate(() => {const n = notesData.find(x => x.id === 'n2'); return {images: n.images, text: n.text};});
    check((n2.text.match(/<img\b/g) || []).length === 2 && !n2.images?.length, 'note n2 now has its 2 images inside the text');
    await page.waitForTimeout(3000);
    await context.close();

    // 3. Another "device" (fresh storage): everything must render from Drive.
    ({context, page} = await open('visit2'));
    await signInAndWait(page);
    await page.waitForTimeout(1500);
    const listText = await page.textContent('body');
    check(/Omeprazole/.test(listText) && /舊格式圖片區/.test(listText), 'notes text renders on a fresh device');
    // Show all notes on one page and scroll so lazy images load.
    for (let y = 0; y < 6000; y += 500) {await page.mouse.wheel(0, 500); await page.waitForTimeout(150);}
    await page.waitForTimeout(3000);
    const images = await page.$$eval('img', list => list.filter(i => i.closest('.note-item')).map(i => ({w: i.naturalWidth, src: i.src.slice(0, 30), complete: i.complete})));
    console.log('note images:', images);
    check(images.filter(i => i.w > 0).length >= 3, 'note images load on a fresh device (' + images.filter(i => i.w > 0).length + ')');
    await page.screenshot({path: '/tmp/nd-visit2.png', fullPage: false});
    await context.close();

    // 3b. Drag an image in from Google Images (full image via proxy; thumbnail fallback).
    ({context, page} = await open('drag'));
    const proxied = [];
    const fullPng = Buffer.from((await png(640, 480, '#9333ea', 'full')).split(',')[1], 'base64');
    await context.route('https://script.google.com/macros/s/TEST/exec', async route => {
        const body = JSON.parse(route.request().postData() || '{}'); proxied.push(body); await new Promise(r => setTimeout(r, 1500));
        if (!body.token) return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({success: false, error: 'no token'})});
        if (body.url.includes('blocked')) return route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({success: false, code: 'EXTERNAL_IMAGE_HTTP', error: '來源網站限制', retryable: false})});
        route.fulfill({status: 200, contentType: 'application/json', headers: {'access-control-allow-origin': '*'}, body: JSON.stringify({success: true, mime: 'image/png', bytes: fullPng.length, key: drive.sha(fullPng), data: fullPng.toString('base64')})});
    });
    await context.route('https://example.com/**', route => route.abort());
    await signInAndWait(page);
    console.log('step: signed in');
    console.log('step: edit enabled');
    await page.waitForFunction(() => notesData.some(n => n.id === 'm1') && noteDriveCloud.state().loaded, null, {timeout: 60000});
    const thumb = await png(120, 90, '#f97316', 't');
    async function dragInto(html, uri) {
        console.log('step: open editor');
        await page.evaluate(() => openEditModal('m1'));
        await page.waitForFunction(() => document.getElementById('noteModal').classList.contains('active') && editingNoteId === 'm1');
        await page.evaluate(([html, uri]) => {
            const editor = document.getElementById('modal-text'), dt = new DataTransfer();
            dt.setData('text/html', html); dt.setData('text/uri-list', uri);
            const rect = editor.getBoundingClientRect(), opts = {bubbles: true, cancelable: true, dataTransfer: dt, clientX: rect.left + 10, clientY: rect.bottom - 5};
            editor.dispatchEvent(new DragEvent('dragenter', opts)); editor.dispatchEvent(new DragEvent('dragover', opts)); editor.dispatchEvent(new DragEvent('drop', opts));
        }, [html, uri]);
        await page.waitForTimeout(2500);
        const srcs = await page.$$eval('#modal-text img', l => l.map(i => i.getAttribute('src').slice(0, 40)));
        await page.evaluate(() => saveNote()); await page.waitForTimeout(500);
        return srcs;
    }
    let srcs = await dragInto('<a href="/imgres?imgurl=https%3A%2F%2Fexample.com%2Ffull.png&imgrefurl=https%3A%2F%2Fexample.com%2F"><img src="' + thumb + '"></a>', 'https://www.google.com/imgres?imgurl=https%3A%2F%2Fexample.com%2Ffull.png');
    console.log('drag srcs', srcs, 'proxy calls', proxied.map(p => p.url));
    check(proxied.some(p => p.url === 'https://example.com/full.png' && p.token), 'Google Images drag asks the proxy for the full-size image with the sign-in token');
    check(srcs.some(s => s.startsWith('data:image/png')), 'dragged Google image is stored inside the note');
    srcs = await dragInto('<a href="/imgres?imgurl=https%3A%2F%2Fexample.com%2Fblocked.png"><img src="' + thumb + '"></a>', '');
    check(srcs.filter(s => s.startsWith('data:image/png')).length >= 1 && proxied.some(p => p.url.includes('blocked')), 'when the full image is blocked, the thumbnail is used instead');
    srcs = await dragInto('<img src="https://i.yamol.tw/question/abc.png">', 'https://i.yamol.tw/question/abc.png');
    check(proxied.some(p => p.url === 'https://i.yamol.tw/question/abc.png'), 'Yamol image drag goes through the proxy');
    // Linked (hot-linked) images are downloaded and stored with the note.
    check(await page.evaluate(() => noteLinkedImages.count()) === 1, 'linked image tool finds the 1 linked image');
    await page.click('#drive-tools summary');
    await page.click('#drive-linked-images');
    await page.waitForFunction(() => /完成：|不符|請先/.test(document.getElementById('drive-message')?.textContent || ''), null, {timeout: 60000});
    console.log('linked message:', await page.textContent('#drive-message'));
    const n4 = await page.evaluate(() => notesData.find(n => n.id === 'n4').text);
    check(!/https:\/\/img\.yamol/.test(n4) && /<img/.test(n4) && await page.evaluate(() => noteLinkedImages.count()) === 0, 'linked Yamol image now stored inside the note');
    await page.waitForTimeout(2500);
    await context.close();

    // 4. Old-site compatibility: no pointer file, version found by search.
    drive.files.delete(pointer.id);
    ({context, page} = await open('visit3'));
    await signInAndWait(page);
    await page.waitForTimeout(1500);
    check(/Omeprazole/.test(await page.textContent('body')), 'loads by searching head files when no pointer exists (old-site data)');
    await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
    check(await page.evaluate(() => !/img\.yamol/.test(notesData.find(n => n.id === 'n4')?.text || 'img.yamol')), 'stored linked image survives reload from Drive');
    // Buttons wired through data-on-* (no inline JavaScript).
    check(await page.evaluate(() => document.querySelectorAll('[onclick],[onmousedown],[oninput],[onchange],[onkeydown]').length) === 0, 'no inline JavaScript handlers left in the page');
    await page.click('#fab-history');
    check(await page.evaluate(() => document.getElementById('historyModal').classList.contains('active')), 'toolbar button opens the history window');
    await page.click('#historyModal [data-on-click="closeHistoryModal"]');
    check(await page.evaluate(() => !document.getElementById('historyModal').classList.contains('active')), 'close button closes it');
    await page.evaluate(() => openEditModal('m3'));
    await page.waitForFunction(() => document.getElementById('noteModal').classList.contains('active'));
    await page.click('#modal-text');
    await page.keyboard.press('Control+A');
    await page.click('[data-on-mousedown="applyEditorCommand"][data-args*="bold"]');
    await page.waitForTimeout(200);
    check(await page.evaluate(() => /<(b|strong)\b/.test(document.getElementById('modal-text').innerHTML)), 'editor bold button still works');
    await page.evaluate(() => saveNote()); await page.waitForTimeout(500);
    const starBefore = await page.evaluate(() => !!notesData.find(n => n.id === 'm2').starred);
    await page.click('#note-m2 [data-on-click="toggleStar"]').catch(async () => page.evaluate(() => document.querySelector('[data-on-click="toggleStar"][data-args*="m2"]')?.click()));
    await page.waitForTimeout(300);
    check(await page.evaluate(() => !!notesData.find(n => n.id === 'm2').starred) !== starBefore, 'star button toggles the star');
    // Image studio: 連續繪製 keeps the box tool after drawing.
    await page.evaluate(() => openEditModal('n1'));
    await page.waitForFunction(() => document.getElementById('noteModal').classList.contains('active'));
    await page.waitForTimeout(800);
    await page.evaluate(() => {const img = document.querySelector('#modal-text img'); const wrapper = img.closest('[data-inline-image-wrapper],.inline-image-wrapper') || img; noteImageEditor.open({image: wrapper});});
    await page.waitForFunction(() => noteImageEditor.isOpen() && !document.querySelector('#noteImageEditModal [data-studio-tool="rect"]').disabled, null, {timeout: 20000});
    await page.waitForTimeout(800);
    await page.click('#noteImageEditModal [data-studio-tool="rect"]');
    const box = await page.locator('#studio-viewport').boundingBox();
    const drag = async (x1, y1, x2, y2) => {await page.mouse.move(box.x + x1, box.y + y1); await page.mouse.down(); await page.mouse.move(box.x + x2, box.y + y2, {steps: 6}); await page.mouse.up(); await page.waitForTimeout(250);};
    await drag(box.width * .30, box.height * .30, box.width * .45, box.height * .45);
    await drag(box.width * .55, box.height * .55, box.width * .70, box.height * .70);
    const studio = await page.evaluate(() => ({rectPressed: document.querySelector('#noteImageEditModal [data-studio-tool="rect"]').getAttribute('aria-pressed'), rects: (noteImageEditor.exportDraft?.()?.doc?.objects || []).filter(o => o.type === 'rect').length, shapes: document.querySelectorAll('#noteImageEditModal [data-studio-object]').length}));
    console.log('studio', studio);
    check(studio.rectPressed === 'true' && (studio.rects >= 2 || studio.shapes >= 2), 'box tool stays selected after drawing; two boxes drawn in a row');
    await page.keyboard.press('Escape');
    check(await page.evaluate(() => document.querySelector('#noteImageEditModal [data-studio-tool="select"]').getAttribute('aria-pressed')) === 'true', 'Esc returns to the select tool');
    {
        // No separate 移動 tool; drag the empty part of the photo to move the view; Ctrl+drag box-selects.
        const noHand = await page.evaluate(() => !document.querySelector('#noteImageEditModal [data-studio-tool="hand"]'));
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
        for (let i = 0; i < 6; i++) {await page.mouse.wheel(0, -240); await page.waitForTimeout(60);}
        await page.waitForTimeout(400);
        const scroll = () => page.evaluate(() => {const v = document.getElementById('studio-viewport'); return [v.scrollLeft, v.scrollTop];});
        const count = () => page.evaluate(() => (noteImageEditor.exportDraft?.()?.doc?.objects || []).length);
        const s0 = await scroll(), c0 = await count();
        await drag(box.width * .9, box.height * .15, box.width * .6, box.height * .05);
        const s1 = await scroll(), c1 = await count();
        check(noHand && (s1[0] !== s0[0] || s1[1] !== s0[1]) && c1 === c0, 'no 移動 button; dragging the empty photo moves the view (zoomed by the wheel) and draws nothing: ' + JSON.stringify({s0, s1, c0, c1}));
        // Shapes share one button: ▾ menu, and A / L / E keys update it.
        const main = () => page.evaluate(() => {const b = document.querySelector('#noteImageEditModal [data-studio-shape-main]'); return b.dataset.studioTool + ':' + b.getAttribute('aria-pressed');});
        const m0 = await main();
        await page.click('#noteImageEditModal [data-studio-shape-more]');
        await page.click('#noteImageEditModal [data-studio-shape="ellipse"]');
        const m1 = await main();
        const rectAlone = await page.evaluate(() => !!document.querySelector('#noteImageEditModal .studio-tools > [data-studio-tool="rect"]'));
        check(m0.startsWith('arrow') && m1 === 'ellipse:true' && rectAlone, 'line/arrow/ellipse share one button (▾ menu); 方框 stays separate: ' + [m0, m1].join(' → '));
        // W / S move up / down the tool column; the old letter keys do nothing now.
        const pressed = () => page.evaluate(() => document.querySelector('#noteImageEditModal .studio-tools [data-studio-tool][aria-pressed="true"]')?.dataset.studioTool);
        const seq = [];
        await page.keyboard.press('s'); seq.push(await pressed());
        await page.keyboard.press('w'); seq.push(await pressed());
        await page.keyboard.press('w'); seq.push(await pressed());
        await page.keyboard.press('v'); seq.push(await pressed());
        for (let i = 0; i < 3; i++) await page.keyboard.press('w');
        seq.push(await pressed());
        await page.keyboard.press('w'); seq.push(await pressed());
        check(seq.join(',') === 'highlight,ellipse,rect,rect,pen,select', 'W/S step through the tools (橡皮擦 after 畫筆), V no longer switches: ' + seq.join(','));
        await page.keyboard.press('s');
    }
    await page.evaluate(() => noteImageEditor.close(true));
    await page.waitForTimeout(500);
    await page.evaluate(() => closeModal()); await page.waitForTimeout(300);
    check(await page.evaluate(() => !noteImageEditor.isOpen() && !document.querySelector('.modal-overlay.active')), 'studio and editor closed');
    // 抽取記錄: draw, mark, review, sync to another device.
    await page.click('#btn-random-draw');
    await page.fill('#random-draw-count', '3');
    await page.selectOption('#random-draw-scope', 'all');
    await page.click('#randomDrawModal .btn-save');
    await page.waitForTimeout(500);
    const bars = await page.$$eval('.note-item .draw-mark', l => l.map(b => b.dataset.drawMark));
    check(bars.length === 3, '3 drawn notes each show 熟／不熟 buttons');
    await page.click(`.draw-mark[data-draw-mark="${bars[0]}"] button[data-mark="unknown"]`);
    await page.click(`.draw-mark[data-draw-mark="${bars[1]}"] button[data-mark="known"]`);
    check(await page.getAttribute(`.draw-mark[data-draw-mark="${bars[0]}"] button[data-mark="unknown"]`, 'aria-pressed') === 'true', '不熟 button shows as pressed');
    await page.click('#active-random-filter-bar [data-on-click="openDrawLogModal"]');
    await page.waitForTimeout(300);
    const logText = await page.textContent('#draw-log-list');
    check(/今天/.test(logText) && /抽 3 則/.test(logText) && /熟 1・不熟 1/.test(logText), 'log window lists today\'s draw with marks');
    {
        const stats = await page.evaluate(() => noteDrawLog.todayStats());
        const shown = await page.$$eval('#draw-log-stats b', b => b.map(x => x.textContent));
        check(shown.length === 4 && stats.draws >= 1 && stats.drawn >= 3 && shown[2] === String(stats.draws) && shown[3] === '1／1' && stats.added + stats.edited >= 1, 'today stats shown in 抽取記錄: ' + JSON.stringify({stats, shown}));
        await page.screenshot({path: '/tmp/stats.png'});
    }
    await page.click('#drawLogModal [data-draw-filter="unknown"]');
    check((await page.$$('#draw-log-list li')).length === 1, '只看不熟 shows only the 不熟 note');
    await page.click('#draw-log-today-unknown');
    await page.waitForTimeout(400);
    check((await page.$$('#note-list .note-item')).length === 1 && /正在看：今天不熟的筆記/.test(await page.textContent('#active-random-summary')), '顯示今天不熟的 shows that note on the main screen');
    await page.evaluate(() => clearRandomDraw());
    await page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 60000}).catch(() => {});
    await page.waitForTimeout(1500);
    {
        const other = await open('device2');
        await signInAndWait(other.page);
        await other.page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        const synced = await other.page.evaluate(() => ({sessions: drawLog.length, unknown: noteDrawLog.todayUnknownIds().length, marks: drawLog.at(-1)?.items.map(i => i.mark)}));
        check(synced.sessions >= 1 && synced.unknown === 1 && synced.marks.filter(Boolean).length === 2, 'draw log and marks sync to another device: ' + JSON.stringify(synced));
        await other.context.close();
    }
    // Text pages already on this device are not downloaded again (open, and save confirmation).
    {
        const before = drive.stats.catalogDownloads || 0, headsBefore = headFiles().length;
        await page.evaluate(() => {const n = notesData.find(x => x.id === 'n1'); n.text += '<p>快取測試</p>'; autoSave(100);});
        await page.waitForFunction(n => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 60000}).catch(() => {});
        await page.waitForTimeout(1500);
        await page.reload();
        await signInAndWait(page);
        await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        check(headFiles().length > headsBefore && (drive.stats.catalogDownloads || 0) === before, 'save + reopen downloads no text pages already on this device: ' + ((drive.stats.catalogDownloads || 0) - before));
    }
    // Backups: weekly automatic backup, list, restore (with a safety backup first).
    {
        const folder = () => [...drive.files.values()].find(f => f.name === '每週備份');
        const backupsNow = () => [...drive.files.values()].filter(f => f.name.startsWith('backup-pharmacology-') && !f.trashed);
        await page.evaluate(() => {localStorage.removeItem('nd-weekly-check-pharmacology'); window.NOTE_BACKUP_DELAY = 0;});
        await page.evaluate(() => noteDriveServer.call({action: 'weeklyBackup', book: 'pharmacology'}));
        const weeklyCount = backupsNow().length;
        check(folder() && weeklyCount >= 1, 'weekly backup exists in 每週備份: ' + weeklyCount);
        await page.evaluate(() => noteDriveServer.call({action: 'weeklyBackup', book: 'pharmacology'}));
        check(backupsNow().length === weeklyCount, 'weekly backup does not repeat within a week');
        const marker = await page.evaluate(() => notesData.find(x => x.id === 'n1').text);
        await page.evaluate(() => {const n = notesData.find(x => x.id === 'n1'); n.text += '<p>還原後應消失</p>'; autoSave(100);});
        await page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 60000}).catch(() => {});
        await page.waitForTimeout(1500);
        if (!await page.isVisible('#drive-backups')) await page.click('#drive-tools summary');
        await page.waitForSelector('#drive-backups', {state: 'visible'});
        await page.click('#drive-backups');
        await page.waitForSelector('#backup-list .backup-row button');
        await page.waitForTimeout(800); await page.screenshot({path: '/tmp/backup-modal.png'});
        await page.click('#backup-list .backup-row button');   // confirm() is accepted automatically
        await page.waitForEvent('load', {timeout: 60000});
        await signInAndWait(page);
        await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        const after = await page.evaluate(() => notesData.find(x => x.id === 'n1').text);
        check(after === marker && backupsNow().length === weeklyCount + 1 && backupsNow().some(f => f.appProperties?.ndKind === 'before-restore'), 'restore brings back the backup and keeps a 還原前 backup: ' + backupsNow().length);
    }
    // Tidy old versions: keep the newest 200 + one per month, the rest to Drive trash.
    {
        const bucketFolder = [...drive.files.values()].find(f => f.mimeType === 'application/vnd.google-apps.folder' && /^[0-9a-f]{2}$/.test(f.name));
        const sample = headFiles()[0];
        for (let i = 0; i < 230; i++) {
            const f = drive.add({name: 'pharmacology-' + crypto.randomUUID() + '.json', mimeType: 'application/json', parents: [bucketFolder.id], content: sample.content});
            f.createdTime = f.modifiedTime = new Date(Date.parse('2025-01-01T00:00:00Z') + i * 86400000).toISOString();   // ~8 months, all older than the mock clock
        }
        const live = () => headFiles().filter(f => !f.trashed).length, total = live();
        if (!await page.isVisible('#drive-tidy')) await page.click('#drive-tools summary');
        await page.waitForSelector('#drive-tidy', {state: 'visible'});
        await page.click('#drive-tidy');
        await page.waitForFunction(() => /整理完成|不需要整理|未完成/.test(document.getElementById('drive-message')?.textContent || ''), null, {timeout: 60000});
        const message = await page.textContent('#drive-message');
        const current = JSON.parse([...drive.files.values()].find(f => f.name === 'nd-pointer-pharmacology.json').content).headId;
        check(/整理完成/.test(message) && live() < total && live() >= 200 && !drive.files.get(current).trashed, 'tidy keeps 200+monthly, keeps the current one: ' + total + ' -> ' + live() + ' (' + message + ')');
        await page.reload(); await signInAndWait(page);
        await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        check(await page.evaluate(() => notesData.some(x => x.id === 'n1')), 'notes still open normally after tidying');
    }
    // Home-screen app: manifest + icons, and opening without internet shows the notes kept on the device.
    {
        const pwa = await open('pwa', {serviceWorkers: 'allow'});
        await signInAndWait(pwa.page);
        await pwa.page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        const manifest = await pwa.page.evaluate(async () => {const link = document.querySelector('link[rel=manifest]'); const m = await (await fetch(link.href)).json(); const icons = await Promise.all(m.icons.map(async i => (await fetch(new URL(i.src, link.href))).ok)); return {name: m.name, display: m.display, icons: icons.every(Boolean) && icons.length};});
        check(manifest.name === '藥學筆記雲端' && manifest.display === 'standalone' && manifest.icons === 3, 'manifest and icons for 加入主畫面: ' + JSON.stringify(manifest));
        await pwa.page.waitForFunction(() => navigator.serviceWorker.controller, null, {timeout: 20000}).catch(() => {});
        await pwa.page.waitForTimeout(2500);
        const notesOnline = await pwa.page.$$eval('#note-list .note-item', l => l.length);
        await pwa.context.setOffline(true);
        await pwa.page.reload();
        await pwa.page.waitForFunction(() => window.noteDriveStartupComplete === true, null, {timeout: 30000}).catch(() => {});
        await pwa.page.waitForTimeout(1500);
        const offline = await pwa.page.evaluate(() => ({banner: !document.getElementById('site-offline').hidden, gate: !document.getElementById('site-gate').hidden, notes: document.querySelectorAll('#note-list .note-item').length}));
        check(offline.banner && !offline.gate && offline.notes === notesOnline && notesOnline > 0, 'opens offline from this device, without sign-in: ' + JSON.stringify({...offline, notesOnline}));
        await pwa.context.close();
    }
    // 問 AI: right-click menu, Gemini answer, remembered answers, PubChem structure, sticky notes.
    {
        const geminiBodies = [];
        const cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*'};
        await context.route('https://generativelanguage.googleapis.com/**', async route => {
            const r = route.request();
            if (r.method() === 'OPTIONS') return route.fulfill({status: 204, headers: cors});
            if (r.headers()['x-goog-api-key'] !== 'test-gemini-key') return route.fulfill({status: 400, headers: {...cors, 'content-type': 'application/json'}, body: JSON.stringify({error: {message: 'API key not valid. Please pass a valid API key.'}})});
            if (r.method() === 'GET') return route.fulfill({status: 200, headers: {...cors, 'content-type': 'application/json'}, body: JSON.stringify({models: [{name: 'models/gemini-3.5-flash-lite', supportedGenerationMethods: ['generateContent']}]})});
            const body = r.postData(); geminiBodies.push(body);
            if (r.url().includes(':generateContent')) return route.fulfill({status: 200, headers: {...cors, 'content-type': 'application/json'}, body: JSON.stringify({candidates: [{content: {parts: [{text: '{"name":"Omeprazole","single":true}'}]}}]})});
            const chunk = text => 'data: ' + JSON.stringify({candidates: [{content: {parts: [{text}]}}]}) + '\r\n\r\n';
            return route.fulfill({status: 200, headers: {...cors, 'content-type': 'text/event-stream'}, body: chunk('## 分類\n- **PPI**（質子幫浦抑制劑）\n') + chunk('## 機轉\n- 不可逆抑制 H+/K+ ATPase\n\n| 項目 | 內容 |\n|---|---|\n| 前驅藥 | 是 |\n')});
        });
        await context.route('https://pubchem.ncbi.nlm.nih.gov/**', async route => {
            const url = route.request().url();
            if (url.includes('/PNG')) return route.fulfill({status: 200, headers: {...cors, 'content-type': 'image/png'}, body: Buffer.from(inlineImg.split(',')[1], 'base64')});
            if (/name\/Omeprazole\//i.test(url)) return route.fulfill({status: 200, headers: {...cors, 'content-type': 'application/json'}, body: JSON.stringify({PropertyTable: {Properties: [{CID: 4594, Title: 'Omeprazole', MolecularFormula: 'C17H19N3O3S'}]}})});
            return route.fulfill({status: 404, headers: cors, body: 'not found'});
        });
        await page.reload(); await signInAndWait(page);
        await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        if (!await page.$('#text-n1')) {await page.fill('#search-input', 'Omeprazole'); await page.waitForTimeout(800);}
        const before = await page.evaluate(() => notesData.find(x => x.id === 'n1').text);
        // Right-click without a selection: no AI menu (the browser's own menu).
        await page.click('#text-n1', {button: 'right', position: {x: 3, y: 3}});
        check(!await page.$('.ai-menu'), 'right-click without selecting text shows no AI menu');
        await page.evaluate(() => {const b = document.querySelector('#text-n1 b'); const r = document.createRange(); r.selectNodeContents(b); getSelection().removeAllRanges(); getSelection().addRange(r);});
        const box = await (await page.$('#text-n1 b')).boundingBox();
        await page.mouse.click(box.x + 5, box.y + 5, {button: 'right'});
        await page.waitForSelector('.ai-menu', {timeout: 3000});
        await page.screenshot({path: '/tmp/ai-menu.png'});
        check(await page.$$eval('.ai-menu button', b => b.map(x => x.textContent).join('|')).then(s => /問 AI/.test(s) && /結構圖/.test(s)), 'select text + right-click shows the 問 AI menu');
        await page.click('[data-ai-menu="ask"]');
        await page.waitForSelector('#ai-panel:not([hidden]) #ai-key', {timeout: 10000});
        check(await page.textContent('#ai-topic') === 'Omeprazole', 'AI window opens with the selected words as the topic');
        await page.fill('#ai-key', 'test-gemini-key');
        await page.click('#ai-save');
        await page.waitForFunction(() => /已儲存/.test(document.getElementById('ai-settings-msg')?.textContent || ''), null, {timeout: 10000});
        const settingsFile = [...drive.files.values()].find(f => f.name === 'nd-ai-settings.json');
        check(settingsFile && JSON.parse(settingsFile.content).key === 'test-gemini-key', 'Gemini key is saved in the owner\'s Drive (not in the site code)');
        await page.click('[data-ai-quick="0"]');
        await page.waitForSelector('.ai-bot [data-ai-answer="stick"]', {timeout: 15000});
        const answerHtml = await page.$eval('.ai-bot:last-child .ai-body', el => el.innerHTML);
        check(/<h4>分類<\/h4>/.test(answerHtml) && /<table>/.test(answerHtml) && /<b>PPI<\/b>/.test(answerHtml), 'streamed answer is shown with headings, lists and a table');
        check(geminiBodies.length === 1 && /Omeprazole/.test(geminiBodies[0]) && !/Prodrug|弱鹼性/.test(geminiBodies[0]), 'only the selected words go to Gemini, not the note');
        await page.screenshot({path: '/tmp/ai-panel.png'});
        await page.click('.ai-bot:last-child [data-ai-answer="stick"]');
        await page.waitForFunction(() => /已貼到筆記/.test(document.querySelector('.ai-bot:last-child [data-ai-answer="stick"]')?.textContent || ''), null, {timeout: 15000});
        const stickyFile = () => JSON.parse([...drive.files.values()].find(f => f.name === 'nd-ai-notes-pharmacology.json').content);
        const after = await page.evaluate(() => notesData.find(x => x.id === 'n1').text);
        const star = await page.evaluate(() => {const s = document.querySelector('#text-n1 .ai-sticky-star'); return s ? s.parentElement.tagName : null;});
        check(stickyFile().items.length === 1 && stickyFile().items[0].quote === 'Omeprazole' && after === before && star === 'P', 'sticky note saved separately; star on the paragraph; note text unchanged (' + star + ')');
        // Stars can be dragged (saved with the sticky); a plain click still opens it; the popover can be moved; 星星歸位 resets.
        {
            await page.evaluate(() => noteAi.close());
            await page.$eval('#text-n1 .ai-sticky-star', el => el.scrollIntoView({block: 'center'})); await page.waitForTimeout(200);
            await page.waitForSelector('#text-n1 .ai-sticky-star', {state: 'visible'}); await page.waitForTimeout(300);
            const s = await page.locator('#text-n1 .ai-sticky-star').boundingBox();
            await page.mouse.move(s.x + 10, s.y + 10); await page.mouse.down();
            await page.mouse.move(s.x - 40, s.y + 30, {steps: 6}); await page.mouse.move(s.x - 120, s.y + 60, {steps: 6});
            await page.mouse.up();
            await page.waitForTimeout(800);
            const moved = await page.evaluate(() => ({translate: document.querySelector('#text-n1 .ai-sticky-star').style.translate, pop: !!document.querySelector('.ai-pop')}));
            const saved = stickyFile().items[0].pos;
            check(/^-\d+px \d+px$/.test(moved.translate) && !moved.pop && saved && saved.x < -100 && saved.y > 40, 'dragging a star moves it, does not open it, and saves the place: ' + JSON.stringify({moved, saved}));
            await page.reload(); await signInAndWait(page);
            await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
            if (!await page.$('#text-n1')) {await page.fill('#search-input', 'Omeprazole'); await page.waitForTimeout(800);}
            await page.waitForSelector('#text-n1 .ai-sticky-star', {timeout: 20000});
            const kept = await page.$eval('#text-n1 .ai-sticky-star', el => el.style.translate);
            await page.$eval('#text-n1 .ai-sticky-star', el => el.scrollIntoView({block: 'center'})); await page.waitForTimeout(200);
            await page.click('#text-n1 .ai-sticky-star');
            await page.waitForSelector('.ai-pop header');
            const h = await (await page.$('.ai-pop header b')).boundingBox(), before = await (await page.$('.ai-pop')).boundingBox();
            await page.mouse.move(h.x + 5, h.y + 5); await page.mouse.down(); await page.mouse.move(h.x + 5 - 150, h.y + 5 + 80, {steps: 5}); await page.mouse.up();
            const after = await (await page.$('.ai-pop')).boundingBox();
            await page.click('.ai-pop [data-pop="home"]');
            await page.waitForTimeout(800);
            const home = await page.$eval('#text-n1 .ai-sticky-star', el => el.style.translate);
            check(kept === moved.translate && Math.round(before.x - after.x) === 150 && Math.round(after.y - before.y) === 80 && home === '' && stickyFile().items[0].pos === null,
                'moved star stays after reopening; popover drags by its title; 星星歸位 resets: ' + JSON.stringify({kept, dx: before.x - after.x, home}));
            await page.evaluate(() => noteAi.open({text: 'Omeprazole', noteId: 'n1', quote: 'Omeprazole', prefix: '', suffix: ''}));
        }
        // Same question again: remembered, no new request.
        await page.click('[data-ai-quick="0"]');
        await page.waitForSelector('.ai-bot:last-child .ai-note', {timeout: 5000});
        check(geminiBodies.length === 1, 'asking the same question again shows the remembered answer (no new request)');
        // Structure from PubChem.
        await page.click('#ai-panel [data-ai="structure"]');
        await page.waitForSelector('.ai-structure img', {timeout: 10000});
        await page.waitForTimeout(300); await page.screenshot({path: '/tmp/ai-structure.png'});
        await page.click('#ai-panel [data-ai="close"]');
        await page.screenshot({path: '/tmp/ai-star.png'});
        await page.click('#text-n1 .ai-sticky-star'); await page.waitForSelector('.ai-pop'); await page.screenshot({path: '/tmp/ai-pop.png'}); await page.keyboard.press('Escape');
        const img = await page.$eval('.ai-structure img', i => i.src);
        check(/pubchem\.ncbi\.nlm\.nih\.gov\/rest\/pug\/compound\/cid\/4594\/PNG/.test(img) && /PubChem（CID 4594）/.test(await page.textContent('.ai-structure figcaption')), 'structure image comes from PubChem: ' + img);
        await page.evaluate(() => noteAi.close());
        // Text changed → the star moves to the note's top-right corner; it can be deleted.
        await page.evaluate(() => {const n = notesData.find(x => x.id === 'n1'); n.text = n.text.replace('Omeprazole', 'Esomeprazole 改寫'); filterNotes();});
        await page.waitForTimeout(300);
        check(!!await page.$('.note-item[data-id="n1"] .ai-sticky-star.ai-sticky-loose'), 'when the text changes, the sticky moves to the note corner');
        await page.click('.note-item[data-id="n1"] .ai-sticky-star');
        await page.waitForSelector('.ai-pop [data-pop="delete"]');
        check(await page.evaluate(() => !document.getElementById('noteModal').classList.contains('active')), 'clicking the star opens the sticky note, not the editor');
        await page.click('.ai-pop [data-pop="delete"]');
        await page.waitForFunction(() => !document.querySelector('.note-item[data-id="n1"] .ai-sticky-star'), null, {timeout: 15000});
        check(stickyFile().items[0].deleted === true, 'a sticky note can be deleted');
        await page.evaluate(n1 => {notesData.find(x => x.id === 'n1').text = n1; filterNotes();}, before);
        await page.fill('#search-input', ''); await page.evaluate(() => filterNotes()); await page.waitForTimeout(500);
        await page.setViewportSize({width: 390, height: 800}); await page.evaluate(() => {noteAi.open({text: 'Omeprazole', noteId: 'n1', quote: 'Omeprazole', prefix: '', suffix: ''}); noteAi.ask('「Omeprazole」：請條列說明分類、作用機轉、主要用途、重要副作用與交互作用，以及國考常考點。', 'quick');});
        await page.waitForTimeout(800); await page.screenshot({path: '/tmp/ai-phone.png'}); await page.evaluate(() => noteAi.close()); await page.setViewportSize({width: 1100, height: 900});
    }
    // 使用說明書: version in the header, features/shortcuts, Q&A, update history, search.
    {
        const label = await page.textContent('#drive-manual');
        check(/^v\d+・使用說明書$/.test(label), 'header shows the version and 使用說明書: ' + label);
        await page.click('#drive-manual');
        await page.waitForSelector('#manual-body .manual-table');
        const features = await page.$$eval('#manual-body .manual-table tr', r => r.length);
        await page.fill('#manual-search', '回到選取');
        await page.waitForTimeout(100);
        const found = await page.$eval('#manual-body', b => b.textContent);
        await page.screenshot({path: '/tmp/manual.png'});
        await page.click('[data-manual-tab="changelog"]');
        await page.fill('#manual-search', '');
        const current = await page.$eval('#manual-body', b => b.querySelector('.manual-release h4 span')?.textContent);
        await page.click('[data-manual-tab="faq"]');
        const faq = await page.$$eval('#manual-body details', d => d.length);
        check(features > 40 && /W／S/.test(found) && current === '目前版本' && faq >= 10, 'manual lists features, finds 「回到選取」, marks the current version, has Q&A: ' + JSON.stringify({features, current, faq}));
        await page.click('#manualModal .btn-cancel');
    }
    // 閱讀字體／行距: only the reading view changes, never the notes.
    {
        const textBefore = await page.evaluate(() => JSON.stringify(notesData));
        if (!await page.isVisible('#site-reading-zoom')) await page.click('#drive-tools summary');
        await page.selectOption('#site-reading-zoom', '1.3');
        await page.selectOption('#site-reading-line', 'wide');
        const look = await page.evaluate(() => {const t = document.querySelector('#note-list .note-text'); const s = getComputedStyle(t); return {zoom: s.zoom, line: s.lineHeight, font: s.fontSize, editorZoom: getComputedStyle(document.getElementById('modal-text')).zoom};});
        await page.reload(); await signInAndWait(page);
        const kept = await page.evaluate(() => ({zoom: document.documentElement.dataset.readingZoom, line: document.documentElement.dataset.readingLine, select: document.getElementById('site-reading-zoom').value}));
        check(look.zoom === '1.3' && parseFloat(look.line) > parseFloat(look.font) * 1.9 && look.editorZoom === '1' && kept.zoom === '1.3' && kept.line === 'wide' && kept.select === '1.3'
            && await page.evaluate(() => JSON.stringify(notesData)) === textBefore, 'reading size/line spacing change only the reading view and are remembered: ' + JSON.stringify({look, kept}));
        await page.evaluate(() => {localStorage.removeItem('nd-reading-zoom'); localStorage.removeItem('nd-reading-line'); noteAppearance.initialize();});
        await page.reload(); await signInAndWait(page);
        await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
    }
    // Phones: swipe left/right to change page.
    {
        const phone = await browser.newContext({viewport: {width: 390, height: 800}, hasTouch: true, isMobile: true, serviceWorkers: 'block'});
        await drive.install(phone);
        const p = await phone.newPage();
        p.on('dialog', d => d.accept());
        await p.goto(BASE + '?book=pharmacology');
        await signInAndWait(p);
        await p.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        const swipe = (x1, x2, y = 400, ms = 150) => p.evaluate(({x1, x2, y, ms}) => new Promise(resolve => {
            const list = document.getElementById('note-list'), target = list.querySelector('.note-text') || list;
            const touch = x => new Touch({identifier: 1, target, clientX: x, clientY: y});
            list.dispatchEvent(new TouchEvent('touchstart', {touches: [touch(x1)], changedTouches: [touch(x1)], bubbles: true}));
            setTimeout(() => {list.dispatchEvent(new TouchEvent('touchend', {touches: [], changedTouches: [touch(x2)], bubbles: true})); setTimeout(resolve, 300);}, ms);
        }), {x1, x2, y, ms});
        const page0 = await p.evaluate(() => noteBrowse.state().page);
        await swipe(320, 80);
        const page1 = await p.evaluate(() => noteBrowse.state().page);
        await swipe(80, 320);
        const page2 = await p.evaluate(() => noteBrowse.state().page);
        await swipe(320, 260);              // too short: not a page swipe
        await swipe(320, 80, 400, 1200);    // too slow (a drag, not a swipe)
        const page3 = await p.evaluate(() => noteBrowse.state().page);
        check(page1 === page0 + 1 && page2 === page0 && page3 === page0, 'phone swipe changes page; short or slow drags do not: ' + [page0, page1, page2, page3].join('→'));
        await phone.close();
    }
    // Comforts: 完成 button, Esc / outside click, Ctrl+S, foldable shortcut list, remembered draw settings, plain sync text.
    {
        await page.evaluate(() => openEditModal('n1'));
        await page.waitForSelector('#noteModal.active #modal-text');
        const buttons = await page.$$eval('#noteModal .modal-actions button', b => b.map(x => x.textContent.trim()));
        const hintsHidden = await page.isHidden('#note-shortcut-hints');
        await page.click('#note-hints-toggle');
        const hintsShown = await page.isVisible('#note-shortcut-hints');
        await page.click('#note-hints-toggle');
        check(buttons.join('|') === '完成' && hintsHidden && hintsShown && await page.isHidden('#note-shortcut-hints'), 'editor: one 完成 button; shortcut list folded by default and can be opened: ' + buttons.join('|'));
        await page.click('#modal-text');
        await page.keyboard.press('End');
        await page.keyboard.type('Esc測試');
        let dialogSeen = false; page.once('dialog', () => {dialogSeen = true;});
        await page.keyboard.press('Control+s');
        await page.waitForTimeout(300);
        check(!dialogSeen && await page.isVisible('#noteModal.active'), 'Ctrl+S saves without closing the editor');
        await page.keyboard.press('Escape');
        await page.waitForTimeout(400);
        const closed = await page.evaluate(() => !document.getElementById('noteModal').classList.contains('active') && notesData.find(x => x.id === 'n1').text.includes('Esc測試'));
        check(closed, 'Esc closes the editor and the text is kept');
        // Outside click leaves the editor open.
        await page.evaluate(() => openEditModal('n1'));
        await page.waitForSelector('#noteModal.active #modal-text');
        await page.mouse.click(5, 5);
        await page.waitForTimeout(300);
        check(await page.isVisible('#noteModal.active'), 'clicking outside does not close the editor');
        await page.keyboard.press('Escape'); await page.waitForTimeout(300);
        await page.evaluate(() => {const n = notesData.find(x => x.id === 'n1'); n.text = n.text.replace('Esc測試', ''); autoSave(100);});
        // Small windows: Esc and outside click close them; a click inside does not.
        await page.evaluate(() => openHistoryModal());
        await page.keyboard.press('Escape'); await page.waitForTimeout(200);
        const escClosed = await page.isHidden('#historyModal.active');
        await page.click('#drive-manual'); await page.waitForSelector('#manualModal.active');
        await page.click('#manual-search');
        const insideKept = await page.isVisible('#manualModal.active');
        await page.mouse.click(8, 450); await page.waitForTimeout(200);
        check(escClosed && insideKept && await page.isHidden('#manualModal.active'), 'small windows close with Esc or an outside click, not an inside click');
        // Random draw remembers the last settings across visits.
        await page.evaluate(() => {openRandomDrawModal(); document.getElementById('random-draw-count').value = 3; document.getElementById('random-draw-scope').value = 'all'; performRandomDraw(); clearRandomDraw();});
        await page.reload(); await signInAndWait(page);
        await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        const remembered = await page.evaluate(() => {openRandomDrawModal(); const r = [document.getElementById('random-draw-count').value, document.getElementById('random-draw-scope').value]; closeRandomDrawModal(); return r;});
        check(remembered.join() === '3,all', 'random draw remembers the last count and range: ' + remembered);
        // Plain-language sync panel.
        await page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 60000}).catch(() => {});
        await page.click('#sync-status');
        const sync = await page.evaluate(() => ({msg: document.getElementById('sync-detail-message').textContent, h: document.getElementById('sync-detail-headline').textContent, retry: document.getElementById('sync-retry').hidden, details: !document.querySelector('#sync-details details').open}));
        await page.screenshot({path: '/tmp/sync-plain.png'});
        await page.keyboard.press('Escape');
        check(sync.h === '✓ 全部已存到雲端' && sync.retry && sync.details, 'sync panel says it plainly: ' + JSON.stringify(sync));
        // Picture-text line hides when everything is done.
        await page.waitForTimeout(500);
        check(await page.isHidden('#note-image-search-status'), 'picture-text status line is hidden once all pictures are done: ' + await page.textContent('#note-image-search-status').catch(() => ''));
    }
    // Category tags: horizontal, no colour, up to 8 characters on 2 lines; overview colours follow a rainbow with no repeats.
    {
        const info = await page.evaluate(() => {
            for (const n of ['要背的', '血清素', '抗凝血劑與溶栓劑']) if (!categoryDefinitions.some(c => c.name === n)) createCategoryDefinition(n, '#ef4444', false, n);
            const id = document.querySelector('#note-list .note-item[data-id]').dataset.id; window.__tagNote = [id, [...notesData.find(x => String(x.id) === id).categoryIds || []]];
            notesData.find(x => String(x.id) === id).categoryIds = categoryDefinitions.map(c => c.id); filterNotes();
            const chips = [...document.querySelectorAll('.note-item[data-id="' + id + '"] .note-category-chip')];
            const long = chips.find(c => c.textContent.trim() === '抗凝血劑與溶栓劑');
            const one = chips.find(c => c.textContent.trim() === '要背的');
            const colors = categoryDefinitions.map(c => categoryDisplayColor(c));
            return {texts: chips.map(c => c.textContent.trim()), longH: long?.getBoundingClientRect().height, oneH: one?.getBoundingClientRect().height,
                widths: [...new Set(chips.map(c => Math.round(c.getBoundingClientRect().width)))], bg: getComputedStyle(one).backgroundColor, inline: chips.some(c => c.getAttribute('style')),
                colors, unique: new Set(colors).size === colors.length, limit: normalizeCategoryAbbr('一二三四五六七八九十', 'x')};
        });
        check(info.texts.includes('抗凝血劑與溶栓劑') && info.longH > info.oneH * 1.6 && info.widths.length === 1 && !info.inline && /255, 255, 255/.test(info.bg)
            && info.unique && info.limit === '一二三四五六七八', 'tags: same width, 8 characters on two lines, no colour; rainbow colours never repeat: ' + JSON.stringify(info));
        await page.evaluate(() => {const [id, ids] = window.__tagNote; notesData.find(x => String(x.id) === id).categoryIds = ids; filterNotes();});
    }
    // Saved colours: purple restored, 16 per kind, nothing pushed out, shared through Drive.
    {
        await page.waitForTimeout(3500);
        const r = await page.evaluate(() => {
            const before = [...editorColorMemory.textColor];
            for (let i = 0; i < 20; i++) rememberEditorColor('textColor', '#1' + String(i).padStart(2, '0') + '0a0');
            rememberEditorColor('textColor', before[0]);
            return {purple: before.includes('#a242f0'), before, after: [...editorColorMemory.textColor], last: editorColorMemory.last.textColor};
        });
        await page.waitForTimeout(2500);
        const file = [...drive.files.values()].find(f => f.name === 'nd-editor-colors.json');
        const synced = file ? JSON.parse(file.content).textColor : null;
        check(r.purple && r.after.length === 16 && r.before.every((c, i) => r.after[i] === c) && r.last === r.before[0] && JSON.stringify(synced) === JSON.stringify(r.after),
            'saved colours: #a242f0 back, 16 kept in place (new ones never push old ones out), shared via Drive: ' + JSON.stringify({before: r.before, n: r.after.length, synced: !!synced}));
        await page.evaluate(before => {editorColorMemory.textColor = before; saveEditorColorMemory();}, r.before);
    }
    // Alt+F 色盤：第一排彩虹七色、第二排固定五色、第三排自己的常用色；Alt+H：第一排固定七色、第二排常用色；選固定色不會加進常用色。
    {
        await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(1500);
        await page.evaluate(() => {notesData.unshift({id: 'rainbow-a', title: '', text: '<p><b>彩虹測試</b> 其他字</p>', categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); openEditModal('rainbow-a');});
        await page.waitForTimeout(600);
        const saved = await page.evaluate(() => [...editorColorMemory.textColor]);
        const select = () => page.evaluate(() => {const ed = document.getElementById('modal-text'); ed.focus(); const r = document.createRange(); r.selectNodeContents(ed.querySelector('b')); const s = getSelection(); s.removeAllRanges(); s.addRange(r); rememberEditorSelection();});
        await select();
        await page.keyboard.down('Alt'); await page.keyboard.down('KeyF'); await page.waitForTimeout(350);
        const rows = await page.evaluate(() => [...document.querySelectorAll('#editor-color-cycle-hint .color-cycle-row')].map(r => [...r.children].map(s => s.title)));
        await page.keyboard.up('KeyF');
        for (let i = 0; i < 30; i++) {if (await page.evaluate(() => document.getElementById('editor-color-cycle-hint').dataset.color) === '#8b5e34') break; await page.keyboard.press('KeyF'); await page.waitForTimeout(60);}
        await page.keyboard.up('Alt'); await page.waitForTimeout(300);
        const after = await page.evaluate(() => ({saved: [...editorColorMemory.textColor], last: editorColorMemory.last.textColor, html: document.querySelector('#modal-text b').innerHTML}));
        check(rows.length === 3 && rows[0].join('') === '紅橙黃綠藍靛紫' && rows[1].join('') === '玫瑰青綠天藍咖啡灰藍' && rows[2].length === saved.length && /8b5e34|139, 94, 52/.test(after.html) && JSON.stringify(after.saved) === JSON.stringify(saved) && after.last === '#8b5e34',
            'Alt+F palette: row 1 = 紅橙黃綠藍靛紫, row 2 = 玫瑰青綠天藍咖啡灰藍, row 3 = own saved colours; picking 咖啡 colours the text, keeps the saved colours as they were: ' + JSON.stringify({rows, after}));
        await select();
        const savedBg = await page.evaluate(() => [...editorColorMemory.bgColor]);
        await page.keyboard.down('Alt'); await page.keyboard.down('KeyH'); await page.waitForTimeout(350);
        const bgRows = await page.evaluate(() => [...document.querySelectorAll('#editor-color-cycle-hint .color-cycle-row')].map(r => [...r.children].map(s => s.title)));
        await page.keyboard.up('KeyH');
        for (let i = 0; i < 30; i++) {if (await page.evaluate(() => document.getElementById('editor-color-cycle-hint').dataset.color) === '#bbf7d0') break; await page.keyboard.press('KeyH'); await page.waitForTimeout(60);}
        await page.keyboard.up('Alt'); await page.waitForTimeout(300);
        const bgAfter = await page.evaluate(() => ({saved: [...editorColorMemory.bgColor], last: editorColorMemory.last.bgColor, html: document.querySelector('#modal-text b').outerHTML + document.querySelector('#modal-text p').innerHTML}));
        check(bgRows.length === 2 && bgRows[0].join('') === '粉紅橙黃綠藍靛紫' && bgRows[1].length === savedBg.length && /bbf7d0|187, 247, 208/.test(bgAfter.html) && JSON.stringify(bgAfter.saved) === JSON.stringify(savedBg) && bgAfter.last === '#bbf7d0',
            'Alt+H palette: row 1 = 7 pale highlighter colours, row 2 = own saved ones; picking 綠 highlights, saved colours unchanged: ' + JSON.stringify({bgRows, bgAfter}));
        // Palette open + key held down: keeps changing colour by itself, stops when the key is let go; a tap moves one.
        await select();
        const current = () => page.evaluate(() => [...document.querySelectorAll('#editor-color-cycle-hint .color-cycle-swatch')].findIndex(s => s.classList.contains('current')));
        await page.keyboard.down('Alt'); await page.keyboard.down('KeyF'); await page.waitForTimeout(250);
        const opened = await current(); await page.waitForTimeout(1500); const held = await current();
        await page.keyboard.up('KeyF'); await page.waitForTimeout(700); const letGo = await current();
        await page.keyboard.press('KeyF'); await page.waitForTimeout(150); const tapped = await current();
        const count = await page.evaluate(() => document.querySelectorAll('#editor-color-cycle-hint .color-cycle-swatch').length);
        await page.keyboard.up('Alt'); await page.waitForTimeout(300);
        check((held - opened + count) % count >= 3 && letGo === held && tapped === (letGo + 1) % count, 'holding F with the palette open keeps changing colour, stops when let go, a tap moves one: ' + JSON.stringify({opened, held, letGo, tapped, count}));
        await page.evaluate(() => {closeModal(); notesData = notesData.filter(n => n.id !== 'rainbow-a'); editorColorMemory.last = {...editorColorMemory.last, textColor: editorColorMemory.textColor[0], bgColor: editorColorMemory.bgColor[0]}; document.getElementById('textColor').value = editorColorMemory.textColor[0]; document.getElementById('bgColor').value = editorColorMemory.bgColor[0]; saveEditorColorMemory(false); autoSave(100); filterNotes();});
        await page.waitForTimeout(400);
    }
    // 復原／重做 in the note editor: an accidental Ctrl+V over a selection can be undone and redone.
    {
        const original = await page.evaluate(() => notesData.find(x => x.id === 'n1').text);
        await page.evaluate(() => openEditModal('n1'));
        await page.waitForSelector('#noteModal.active #modal-text');
        await page.waitForTimeout(600);
        const disabledAtStart = await page.$eval('#editor-undo', b => b.disabled);
        await page.click('#modal-text'); await page.keyboard.press('Control+End'); await page.keyboard.type('ABC');
        await page.waitForTimeout(1500);
        await page.evaluate(() => {const b = document.querySelector('#modal-text b'); const r = document.createRange(); r.selectNodeContents(b); getSelection().removeAllRanges(); getSelection().addRange(r);});
        await page.evaluate(() => {const dt = new DataTransfer(); dt.setData('text/plain', 'PASTED'); document.querySelector('#modal-text b').dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));});
        await page.waitForTimeout(200);
        const text = () => page.$eval('#modal-text', el => el.textContent);
        const pasted = await text();
        await page.click('#editor-undo'); await page.waitForTimeout(200);
        const undone = await text();
        await page.click('#editor-redo'); await page.waitForTimeout(200);
        const redone = await text();
        await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
        const keyUndo = await text();
        await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
        const beforeTyping = await text();
        await page.keyboard.press('Control+y'); await page.waitForTimeout(200);
        const keyRedo = await text();
        check(disabledAtStart && pasted.includes('PASTED') && !pasted.includes('Omeprazole') && undone.includes('Omeprazole') && !undone.includes('PASTED') && undone.includes('ABC')
            && redone.includes('PASTED') && keyUndo.includes('Omeprazole') && !beforeTyping.includes('ABC') && keyRedo.includes('ABC') && !keyRedo.includes('PASTED'),
            'undo / redo buttons and Ctrl+Z / Ctrl+Y bring back text overwritten by a paste: ' + JSON.stringify({disabledAtStart, pasted: pasted.slice(0, 30), undone: undone.slice(0, 30), beforeTyping: beforeTyping.slice(-20), keyRedo: keyRedo.slice(-20)}));
        await page.keyboard.press('Escape'); await page.waitForTimeout(600);
        const saved = await page.evaluate(() => notesData.find(x => x.id === 'n1').text);
        check(saved.includes('Omeprazole') && !saved.includes('PASTED'), 'the undone content is what gets saved');
        await page.evaluate(t => {notesData.find(x => x.id === 'n1').text = t; autoSave(100);}, original);
    }
    // Floating keyboard: 最近 is the second tab, and recently used symbols are shared between devices.
    {
        const original = await page.evaluate(() => notesData.find(x => x.id === 'n1').text);
        await page.evaluate(() => openEditModal('n1'));
        await page.waitForSelector('#noteModal.active #modal-text');
        await page.click('#modal-text'); await page.keyboard.press('Control+End');
        await page.click('#note-keyboard-toggle');
        await page.waitForSelector('#nk-groups button');
        const tabs = await page.$$eval('#nk-groups button', b => b.map(x => x.textContent.trim()));
        const modes = await page.$$eval('#note-floating-keyboard [data-nk-mode]', b => b.map(x => x.textContent.trim()));
        // 自訂 inside the symbols page: add one and type it; no 退格／空白 rows there.
        await page.click('#nk-groups [data-nk-group="custom"]');
        await page.fill('#nk-custom-value', '⇌Test'); await page.click('#nk-custom-save');
        const customView = await page.evaluate(() => ({form: !document.getElementById('nk-custom').hidden, grid: document.getElementById('nk-symbol-grid').hidden, keys: [...document.querySelectorAll('#nk-custom-grid button')].map(b => b.textContent), edit: !!document.querySelector('#nk-symbols [data-nk-action="space"], #nk-symbols .nk-edit-row')}));
        await page.click('#modal-text'); await page.keyboard.press('Control+End');
        await page.click('#nk-custom-grid button:has-text("⇌Test")');
        const typed = await page.$eval('#modal-text', el => el.textContent.includes('⇌Test'));
        await page.click('#nk-groups [data-nk-group="physchem"]');
        const phys = await page.$$eval('#nk-symbol-grid [data-nk-text]', b => b.map(x => x.dataset.nkText));
        await page.screenshot({path: '/tmp/keyboard-phys.png'});
        check(customView.form && customView.grid && customView.keys.includes('⇌Test') && !customView.edit && typed && phys.includes('⇌') && phys.includes('H₃O⁺') && phys.includes('t½') && phys.length > 60,
            '自訂 lives in the symbols page (no 退格／空白); 物理／化學 symbols available: ' + JSON.stringify({customView, typed, phys: phys.length}));
        await page.evaluate(() => {/* remove the test symbol */});
        await page.click('#nk-groups [data-nk-group="math"]');
        const fits = await page.evaluate(() => {const g = document.getElementById('nk-symbol-grid'), p = document.getElementById('note-floating-keyboard'), b = p.querySelector('.nk-body'); return {grid: g.scrollHeight <= g.clientHeight + 1, body: b.scrollHeight <= b.clientHeight + 1, edit: !!document.querySelector('#nk-symbols .nk-edit-row, #nk-symbols [data-nk-action="space"]'), n: g.children.length};});
        await page.screenshot({path: '/tmp/keyboard.png'});
        check(fits.grid && fits.body && !fits.edit && fits.n > 50, 'symbols all visible without scrolling; no 退格／空白 rows in the symbols view: ' + JSON.stringify(fits));
        await page.click('#nk-groups [data-nk-group="common"]');
        await page.click('#nk-symbol-grid [data-nk-text="※"]');
        await page.click('#nk-symbol-grid [data-nk-text="★"]');
        await page.waitForTimeout(2500);
        const file = () => {const f = [...drive.files.values()].find(x => x.name === 'nd-keyboard-recent.json'); return f ? JSON.parse(f.content).items.map(i => i.text) : null;};
        const shared = file();
        await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(400);
        await page.evaluate(t => {notesData.find(x => x.id === 'n1').text = t; autoSave(100);}, original);
        // Another device sees the same 最近 list.
        const other = await open('keyboard-other');
        await signInAndWait(other.page);
        await other.page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        await other.page.waitForTimeout(4500);
        await other.page.evaluate(() => openEditModal('n1'));
        await other.page.waitForSelector('#noteModal.active #modal-text');
        await other.page.click('#modal-text');
        await other.page.click('#note-keyboard-toggle');
        await other.page.click('#nk-groups [data-nk-group="recent"]');
        const otherRecent = await other.page.$$eval('#nk-symbol-grid [data-nk-text]', b => b.map(x => x.dataset.nkText).slice(0, 2));
        await other.context.close();
        check(tabs.join('|') === '最近|自訂|常用|希臘字母|物理／化學|數學／上下標|標點／單位' && modes.join('|') === '符號|英文／數字|注音' && shared?.slice(0, 2).join('') === '★※' && otherRecent.join('') === '★※',
            'tabs 最近→自訂→常用→希臘字母→物理／化學→數學→標點; 自訂 is no longer a top tab; recent symbols are shared between devices: ' + JSON.stringify({tabs, modes, shared, otherRecent}));
    }
    // Pictures added on a phone whose browser could not make a preview still show on the computer
    // (the computer makes the preview and saves it); Safari-style browsers now get JPEG previews.
    {
        const phoneImg = await png(360, 220, '#2563eb', 'phone');
        const safariImg = await png(300, 200, '#16a34a', 'safari');
        const phone = await browser.newContext({viewport: {width: 390, height: 800}, serviceWorkers: 'block'});
        await phone.addInitScript(() => {
            const original = HTMLCanvasElement.prototype.toBlob;
            HTMLCanvasElement.prototype.toBlob = function (callback, type, quality) {
                if (window.__noPreview) return callback(null);
                return original.call(this, callback, type === 'image/webp' ? 'image/png' : type, quality);   // like Safari: no WebP
            };
        });
        await drive.install(phone);
        const pp = await phone.newPage(); pp.on('dialog', d => d.accept());
        await pp.goto(BASE + '?book=pharmacology'); await signInAndWait(pp);
        await pp.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        const addNote = (id, img) => pp.evaluate(([id, img]) => {window.__noPreview = id === 'phone-a'; notesData.unshift({id, title: '', text: '<p>手機圖片</p><p><img src="' + img + '"></p>', categoryIds: [], createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()}); autoSave(100);}, [id, img]);
        const synced = page_ => page_.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success' && !notePersistence.hasUnsavedChanges(), null, {timeout: 60000}).catch(() => {});
        await addNote('phone-a', phoneImg); await pp.waitForTimeout(800); await synced(pp);
        await addNote('phone-b', safariImg); await pp.waitForTimeout(800); await synced(pp);
        const ids = await pp.evaluate(() => Object.fromEntries(['phone-a', 'phone-b'].map(id => [id, (notesData.find(n => n.id === id).text.match(/note-local-asset:([a-zA-Z0-9-]+)/) || [])[1]])));
        const phoneDesc = await pp.evaluate(ids => noteDriveCloud.snapshotAssetDescriptors(Object.values(ids)), ids);
        await phone.close();
        await page.reload(); await signInAndWait(page);
        await page.waitForFunction(() => noteDriveCloud.state().loaded, null, {timeout: 60000});
        await page.fill('#search-input', '手機圖片'); await page.waitForTimeout(800);
        const shown = await page.waitForFunction(() => {const img = document.querySelector('.note-item[data-id="phone-a"] img'); return img && /^data:image\//.test(img.getAttribute('src') || '') && !img.classList.contains('cloud-image-error') && img.naturalWidth > 0;}, null, {timeout: 30000}).then(() => true).catch(() => false);
        await page.waitForTimeout(6000);
        const repaired = await page.evaluate(id => !!noteDriveCloud.snapshotAssetDescriptors([id])[id]?.preview, ids['phone-a']);
        await page.fill('#search-input', ''); await page.evaluate(() => filterNotes());
        check(!phoneDesc[ids['phone-a']]?.preview && shown && repaired, 'picture saved without a preview still shows on the computer, and its preview is saved for next time: ' + JSON.stringify({shown, repaired}));
        check(phoneDesc[ids['phone-b']]?.preview?.mime === 'image/jpeg', 'browsers without WebP (iPhone) now make JPEG previews: ' + JSON.stringify(phoneDesc[ids['phone-b']]?.preview?.mime));
        await page.evaluate(() => {notesData = notesData.filter(n => !String(n.id).startsWith('phone-')); autoSave(100);});
    }
    // Sign-in renewal: with < 10 minutes left, the next button click renews it.
    {
        const other = await open('renew');
        await signInAndWait(other.page);
        await other.page.evaluate(() => localStorage.setItem('nd-token-v1', JSON.stringify({token: 'tok-old', expiresAt: Date.now() + 5 * 60000})));
        await other.page.reload();
        await signInAndWait(other.page);
        const before = await other.page.evaluate(() => window.__tokenRequests || 0);
        await other.page.click('#drive-tools summary');
        await other.page.waitForTimeout(400);
        const after = await other.page.evaluate(() => ({n: window.__tokenRequests || 0, left: JSON.parse(localStorage.getItem('nd-token-v1')).expiresAt - Date.now()}));
        check(after.n === before + 1 && after.left > 50 * 60000, 'sign-in renews on a click when under 10 minutes remain: ' + JSON.stringify({before, ...after}));
        await other.context.close();
    }
    // 公式: KaTeX loads only when a formula exists; formulas render in a shadow root, only LaTeX is saved.
    {
        const loadedBefore = await page.evaluate(() => typeof katex !== 'undefined' || !!document.querySelector('script[src*="katex"]'));
        await page.evaluate(() => {
            notesData.unshift(
                {id: 'math-a', title: '公式', text: '<p>EOQ：<span data-note-math="block" contenteditable="false">Q = \\sqrt{\\frac{2AD}{C_s}}</span>溶解 <span data-note-math="inline" contenteditable="false">\\ce{H2O}</span> 完</p>', categoryIds: [], createdAt: '2026-12-01T00:00:00Z'},
                {id: 'math-b', title: '', text: '<p>寫成文字：$$k = \\frac{0.693}{t_{1/2}}$$ 結束</p>', categoryIds: [], createdAt: '2026-12-01T00:00:01Z'});
            filterNotes();
        });
        const rendered = await page.waitForFunction(() => {
            const hosts = document.querySelectorAll('.note-item[data-id="math-a"] [data-note-math]');
            return hosts.length === 2 && hosts[0].shadowRoot?.querySelector('.katex-display .mfrac') && hosts[0].shadowRoot.querySelector('.sqrt') && hosts[1].shadowRoot?.querySelector('.katex') ? true : null;
        }, null, {timeout: 15000}).then(() => true).catch(() => false);
        check(!loadedBefore && rendered, 'formula tool loads only when a note has a formula, and fractions / roots / \\ce render: ' + JSON.stringify({loadedBefore, rendered}));
        const shownB = await page.evaluate(() => {const host = document.querySelector('.note-item[data-id="math-b"] [data-note-math]'); return {host: host?.textContent, stored: notesData.find(n => n.id === 'math-b').text};});
        check(shownB.host === 'k = \\frac{0.693}{t_{1/2}}' && /\$\$/.test(shownB.stored), '$$…$$ written as text shows as a formula without changing the saved note');
        const safe = await page.evaluate(() => [
            sanitizeNoteHtml('<span data-note-math="inline" contenteditable="false"><b onclick="x()">x</b>^2</span>'),
            sanitizeNoteHtml('<span data-note-math="evil" contenteditable="false">y</span>'),
            sanitizeNoteHtml('<div data-note-math="block">z</div>')]);
        check(safe[0] === '<span data-note-math="inline" contenteditable="false">x^2</span>' && !/data-note-math|contenteditable/.test(safe[1]) && !/data-note-math/.test(safe[2]),
            'the cleaner keeps formulas as plain LaTeX only: ' + JSON.stringify(safe));
        const lineHeight = await page.evaluate(() => {const host = document.querySelector('.note-item[data-id="math-a"] [data-note-math="block"]'); const r = host.getBoundingClientRect(); return {w: Math.round(r.width), h: Math.round(r.height)};});
        check(lineHeight.h > 30 && lineHeight.h < 140, 'a block formula takes its own line at a normal height: ' + JSON.stringify(lineHeight));
        await page.fill('#search-input', 'EOQ'); await page.evaluate(() => filterNotes()); await page.waitForTimeout(500);
        const searched = await page.evaluate(() => {const item = document.querySelector('.note-item[data-id="math-a"]'); return {mark: !!item?.querySelector('mark, .search-highlight, [class*="highlight"]'), host: !!item?.querySelector('[data-note-math]')?.shadowRoot?.querySelector('.katex')};});
        await page.fill('#search-input', ''); await page.evaluate(() => filterNotes()); await page.waitForTimeout(300);
        check(searched.host, 'search highlighting leaves formulas intact: ' + JSON.stringify(searched));

        // Editor: old $$…$$ becomes a formula; paste from Claude (KaTeX HTML) and Markdown; typing; the ∑ dialog; undo.
        await page.evaluate(() => openEditModal('math-b'));
        await page.waitForSelector('#noteModal.active #modal-text');
        await page.waitForTimeout(600);
        const inEditor = await page.evaluate(() => {const h = document.querySelector('#modal-text [data-note-math]'); return {tex: h?.textContent, mode: h?.getAttribute('data-note-math'), editable: h?.getAttribute('contenteditable'), drawn: !!h?.shadowRoot?.querySelector('.katex')};});
        check(inEditor.tex === 'k = \\frac{0.693}{t_{1/2}}' && inEditor.mode === 'block' && inEditor.editable === 'false' && inEditor.drawn, 'opening the note turns $$…$$ into a formula in the editor: ' + JSON.stringify(inEditor));
        await page.evaluate(() => {
            const editor = document.getElementById('modal-text'), r = document.createRange(); r.selectNodeContents(editor); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r);
            const html = '<p>從 Claude 複製：</p><span class="katex-display"><span class="katex">' + katex.renderToString('C_{ss} = \\dfrac{F \\times D}{CL \\times \\tau}', {output: 'htmlAndMathml'}).replace(/^<span class="katex">|<\/span>$/g, '') + '</span></span><p>行內 ' + katex.renderToString('t_{1/2}', {output: 'htmlAndMathml'}) + ' 完</p>';
            const dt = new DataTransfer(); dt.setData('text/html', html); dt.setData('text/plain', 'garbled');
            editor.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));
        });
        await page.waitForTimeout(300);
        const pasted = await page.evaluate(() => [...document.querySelectorAll('#modal-text [data-note-math]')].map(h => h.getAttribute('data-note-math') + ':' + h.textContent));
        check(pasted.includes('block:C_{ss} = \\dfrac{F \\times D}{CL \\times \\tau}') && pasted.includes('inline:t_{1/2}') && !await page.evaluate(() => !!document.querySelector('#modal-text .katex')), 'pasting a formula copied from Claude keeps it as a real formula: ' + JSON.stringify(pasted));
        await page.evaluate(() => {
            const editor = document.getElementById('modal-text'), r = document.createRange(); r.selectNodeContents(editor); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r);
            const dt = new DataTransfer(); dt.setData('text/plain', '速率 $$v = \\frac{V_{max}[S]}{K_m + [S]}$$ 與 $C_0$，價錢 $5 和 $10');
            editor.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true}));
        });
        await page.waitForTimeout(300);
        const plain = await page.evaluate(() => ({hosts: [...document.querySelectorAll('#modal-text [data-note-math]')].map(h => h.textContent), text: document.getElementById('modal-text').textContent}));
        check(plain.hosts.includes('v = \\frac{V_{max}[S]}{K_m + [S]}') && plain.hosts.includes('C_0') && /價錢 \$5 和 \$10/.test(plain.text), 'pasting Markdown with $$…$$ / $…$ makes formulas, money stays text: ' + JSON.stringify(plain.hosts));
        await page.waitForTimeout(1200);
        const countBeforeTyping = await page.$$eval('#modal-text [data-note-math]', l => l.length);
        await page.evaluate(() => {const editor = document.getElementById('modal-text'), r = document.createRange(); r.selectNodeContents(editor); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r);});
        await page.keyboard.type(' 打字 $$\\frac{1}{2}$$ 後面');
        await page.waitForTimeout(300);
        const typed = await page.evaluate(() => ({hosts: [...document.querySelectorAll('#modal-text [data-note-math]')].map(h => h.textContent), tail: document.getElementById('modal-text').textContent.slice(-3)}));
        await page.waitForTimeout(1200); await page.keyboard.press('Control+z'); await page.waitForTimeout(200); await page.keyboard.press('Control+z'); await page.waitForTimeout(200);
        typed.undo = await page.evaluate(() => document.getElementById('modal-text').textContent.slice(-20).replace(/^.*?(?=\$\$)/, ''));
        await page.keyboard.press('Control+y'); await page.waitForTimeout(200); await page.keyboard.press('Control+y'); await page.waitForTimeout(300);
        typed.redo = await page.evaluate(() => document.getElementById('modal-text').textContent.slice(-3) + [...document.querySelectorAll('#modal-text [data-note-math]')].length);
        check(typed.redo === ' 後面' + typed.hosts.length && typed.hosts.length === countBeforeTyping + 1 && typed.hosts.includes('\\frac{1}{2}') && typed.tail === ' 後面' && typed.undo === '$$\\frac{1}{2}$$', 'typing $$…$$ turns it into a formula and keeps typing after it: ' + JSON.stringify(typed));
        await page.waitForTimeout(1200);
        await page.click('#editor-math');
        await page.waitForSelector('#mathModal.active');
        await page.click('.math-snippets button:has-text("分數")');
        await page.keyboard.type('a');
        const previewDrawn = await page.waitForFunction(() => document.querySelector('#math-preview .katex .mfrac'), null, {timeout: 5000}).then(() => true).catch(() => false);
        const inputValue = await page.$eval('#math-input', el => el.value);
        await page.keyboard.press('Control+Enter');
        await page.waitForTimeout(300);
        const dialogHosts = await page.$$eval('#modal-text [data-note-math]', l => l.map(h => h.textContent));
        check(previewDrawn && inputValue === '\\frac{a}{}' && dialogHosts.includes('\\frac{a}{}') && !await page.$('#mathModal.active'), '∑ 公式 dialog: snippet buttons, live preview, Ctrl+Enter inserts: ' + JSON.stringify({previewDrawn, inputValue}));
        await page.evaluate(() => {const hosts = document.querySelectorAll('#modal-text [data-note-math]'); hosts[hosts.length - 1].dispatchEvent(new MouseEvent('dblclick', {bubbles: true, cancelable: true}));});
        await page.waitForSelector('#mathModal.active');
        const editing = await page.evaluate(() => ({value: document.getElementById('math-input').value, button: document.getElementById('math-insert').textContent, del: !document.getElementById('math-delete').hidden}));
        await page.fill('#math-input', '\\frac{a}{b}');
        await page.click('#math-insert'); await page.waitForTimeout(300);
        const updated = await page.$$eval('#modal-text [data-note-math]', l => l.map(h => h.textContent));
        check(editing.value === '\\frac{a}{}' && editing.button === '更新公式' && editing.del && updated.includes('\\frac{a}{b}') && !updated.includes('\\frac{a}{}'), 'double-clicking a formula opens it for changes: ' + JSON.stringify(editing));
        await page.waitForTimeout(1200);
        await page.click('#editor-undo'); await page.waitForTimeout(300);
        const undone = await page.evaluate(() => [...document.querySelectorAll('#modal-text [data-note-math]')].map(h => h.textContent + (h.shadowRoot?.querySelector('.katex') ? '✓' : '✗')));
        await page.click('#editor-redo'); await page.waitForTimeout(400);
        const redone = await page.evaluate(() => [...document.querySelectorAll('#modal-text [data-note-math]')].map(h => h.textContent + (h.shadowRoot?.querySelector('.katex') ? '✓' : '✗')));
        check(undone.includes('\\frac{a}{}✓') && redone.includes('\\frac{a}{b}✓'), 'undo / redo bring formulas back already drawn: ' + JSON.stringify({undone: undone.slice(-1), redone: redone.slice(-1)}));
        await page.keyboard.press('Escape'); await page.waitForTimeout(800);
        const saved = await page.evaluate(() => notesData.find(n => n.id === 'math-b').text);
        check(/<span data-note-math="block" contenteditable="false">k = \\frac\{0\.693\}\{t_\{1\/2\}\}<\/span>/.test(saved) && /C_\{ss\}/.test(saved) && !/katex|<math|class="m/.test(saved) && saved.split('data-note-math').length - 1 === 7,
            'the saved note holds only the LaTeX of every formula (no drawing code): ' + saved.length + ' chars ' + saved.slice(0, 300));
        const listDrawn = await page.waitForFunction(() => {const hosts = document.querySelectorAll('.note-item[data-id="math-b"] [data-note-math]'); return hosts.length === 7 && [...hosts].every(h => h.shadowRoot?.querySelector('.katex')) ? true : null;}, null, {timeout: 8000}).then(() => true).catch(() => false);
        check(listDrawn, 'after closing, the note list shows all formulas drawn');
        await page.evaluate(() => {notesData = notesData.filter(n => !String(n.id).startsWith('math-')); autoSave(100); filterNotes();});
    }
    // 搜尋跨粗體：「<b>防</b>風」 counts as 防風 and 上一處／下一處／F3 stop there; line breaks and paragraphs never join words.
    {
        await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(1500);   // let the previous test's save finish first
        await page.evaluate(() => {
            notesData.unshift({id: 'find-a', title: '解表藥', text: '<p>第一行：<b>防</b>風 是一味藥，<span style="color:#dc2626">防</span><u>風</u>也是</p><p>斷行：防<br>風，跨段落：防</p><p>風 不算；<b>荊芥防</b>風 也算</p>', categoryIds: [], createdAt: '2026-12-02T00:00:00Z'});
            filterNotes();
        });
        const before = await page.evaluate(() => document.querySelector('.note-item[data-id="find-a"] .note-text')?.innerHTML);
        await page.fill('#search-input', '防風'); await page.evaluate(() => filterNotes()); await page.waitForTimeout(600);
        const marks = await page.evaluate(() => {const item = document.querySelector('.note-item[data-id="find-a"]'); return {hits: item.querySelectorAll('mark[data-search-hit]').length, parts: item.querySelectorAll('mark[data-search-part]').length, excerpt: !!item.querySelector('.note-search-excerpt'), bold: item.querySelector('.note-text b mark[data-search-hit]')?.textContent};});
        check(marks.hits === 3 && marks.parts === 3 && !marks.excerpt && marks.bold === '防', 'search finds a word that is half bold / coloured (「防」bold +「風」plain), not across line breaks or paragraphs: ' + JSON.stringify(marks));
        await page.keyboard.press('F3'); await page.waitForTimeout(900);
        const first = await page.evaluate(() => [...document.querySelectorAll('.note-current-search-hit')].map(m => m.textContent).join('|') + '@' + document.querySelector('.note-current-search-hit')?.closest('.note-item')?.dataset.id);
        await page.keyboard.press('F3'); await page.waitForTimeout(900);
        const second = await page.evaluate(() => [...document.querySelectorAll('.note-current-search-hit')].map(m => m.closest('u,span,b')?.localName + ':' + m.textContent).join('|'));
        await page.keyboard.press('F3'); await page.waitForTimeout(900);
        const third = await page.evaluate(() => [...document.querySelectorAll('.note-current-search-hit')].map(m => m.textContent).join('|') + ' ' + document.querySelector('[data-search-count]').textContent);
        await page.keyboard.press('Shift+F3'); await page.waitForTimeout(900);
        const back = await page.evaluate(() => [...document.querySelectorAll('.note-current-search-hit')].map(m => m.textContent).join('|'));
        check(first === '防|風@find-a' && second === 'span:防|u:風' && third.startsWith('防|風 ') && /第 3 處/.test(third) && back === '防|風', 'F3 / Shift+F3 jump to each 防風, the whole word lights up: ' + JSON.stringify({first, second, third, back}));
        const flashing = await page.evaluate(() => {const m = document.querySelector('.note-current-search-hit'); return m ? getComputedStyle(m).animationName : '';});
        await page.waitForTimeout(2200);
        const settled = await page.evaluate(() => {const m = document.querySelector('.note-item[data-id="find-a"] mark[data-search-hit]'), s = getComputedStyle(m); return {lit: document.querySelectorAll('.note-current-search-hit').length, outline: s.outlineStyle, background: s.backgroundColor, shadow: s.boxShadow};});
        check(flashing === 'note-search-flash' && settled.lit === 0 && settled.outline === 'none' && settled.background === 'rgba(0, 0, 0, 0)' && settled.shadow === 'none', 'the word flashes once when you jump, then no box stays: ' + JSON.stringify({flashing, settled}));
        await page.fill('#search-input', ''); await page.evaluate(() => filterNotes()); await page.waitForTimeout(400);
        const after = await page.evaluate(() => document.querySelector('.note-item[data-id="find-a"] .note-text')?.innerHTML);
        check(after === before, 'clearing the search leaves the note exactly as it was');
        await page.evaluate(() => {notesData = notesData.filter(n => n.id !== 'find-a'); autoSave(100); filterNotes();});
    }
    // 底部工具列合成一排；備忘錄（綠色勾勾 + 打字框，存在 Drive 的 nd-memo.json，所有科目共用）。
    {
        await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(1500);
        const firstId = await page.evaluate(() => {document.getElementById('search-input').value = ''; filterNotes(); window.scrollTo(0, 0); return String(getNormallyFilteredNotes()[0].id);});
        await page.setViewportSize({width: 960, height: 900});
        await page.fill('#search-input', '筆記'); await page.evaluate(() => handleSearchInput()); await page.waitForTimeout(500);
        await page.keyboard.press('F3'); await page.waitForTimeout(900);
        const bar = await page.evaluate(() => {const dock = document.getElementById('note-reader-dock'), parts = ['note-dock-book-group', 'note-quick-actions', 'note-search-navigation', 'note-page-dock'].map(id => document.getElementById(id));
            const tops = parts.filter(p => !p.hidden).map(p => p.offsetTop).sort((a, b) => a - b); return {rows: tops.filter((t, i) => !i || t - tops[i - 1] > 4).length, visible: parts.every(p => !p.hidden && p.parentElement === dock), width: Math.round(dock.getBoundingClientRect().width), first: !!document.getElementById('note-page-first'), book: document.getElementById('note-dock-book').value, books: document.getElementById('note-dock-book').options.length};});
        check(bar.visible && bar.rows === 1 && bar.width < 900 && bar.first && bar.book === 'pharmacology' && bar.books >= 6, 'half a 27-inch screen: subject menu, quick icons, search stops and pages in ONE row, first/last page kept: ' + JSON.stringify(bar));
        await page.setViewportSize({width: 390, height: 800});
        await page.evaluate(() => window.scrollBy(0, -40)); await page.waitForTimeout(500);
        const phone = await page.evaluate(() => {const tops = [...document.getElementById('note-reader-dock').children].filter(p => !p.hidden && p.id !== 'note-reader-message').map(p => p.offsetTop).sort((a, b) => a - b); return tops.filter((t, i) => !i || t - tops[i - 1] > 4).length;});
        check(phone === 2, 'phone: the bar is at most two rows while searching (' + phone + ')');
        await page.setViewportSize({width: 1100, height: 900});
        await page.fill('#search-input', ''); await page.evaluate(() => filterNotes()); await page.waitForTimeout(400);
        const noteBefore = await page.evaluate(id => JSON.stringify(notesData.find(n => String(n.id) === id)), firstId);
        await page.click('.note-memo-button[data-note-memo="' + firstId + '"]'); await page.waitForTimeout(300);
        const ticked = await page.evaluate(id => ({pressed: document.querySelector('.note-memo-button[data-note-memo="' + id + '"]').getAttribute('aria-pressed'), dot: !document.querySelector('#dock-memo .dock-memo-dot').hidden, note: JSON.stringify(notesData.find(n => String(n.id) === id))}), firstId);
        check(ticked.pressed === 'true' && ticked.dot && ticked.note === noteBefore, 'the check under the star turns green, the 備忘錄 icon gets a dot, the note itself is unchanged');
        await page.evaluate(() => document.activeElement?.blur());
        await page.keyboard.press('m'); await page.waitForTimeout(400);
        const list = await page.evaluate(() => ({open: document.getElementById('memoModal').classList.contains('active'), items: [...document.querySelectorAll('.memo-item')].map(li => li.textContent.trim()), day: document.querySelector('.memo-day h4')?.textContent}));
        check(list.open && list.items.length === 1 && /藥理藥化/.test(list.items[0]) && list.day === '今天', 'M opens 備忘錄: the ticked note is listed under 今天 with its subject: ' + JSON.stringify(list));
        await page.fill('#memo-text', '明天看 PPI'); await page.waitForTimeout(2600);
        const cloud = await page.evaluate(async () => await noteDriveServer.rootJsonRead('nd-memo.json'));
        check(cloud?.text === '明天看 PPI' && cloud?.notes?.['pharmacology:' + firstId]?.on === true, 'the tick and the typed text are saved in Drive (nd-memo.json): ' + JSON.stringify(cloud).slice(0, 200));
        await page.focus('#memo-text'); await page.keyboard.type('m'); await page.waitForTimeout(200);
        const stillOpen = await page.evaluate(() => document.getElementById('memoModal').classList.contains('active'));
        await page.keyboard.press('Escape'); await page.waitForTimeout(300);
        check(stillOpen && !(await page.evaluate(() => document.getElementById('memoModal').classList.contains('active'))), 'typing m in the box keeps it open; Esc closes it');
        // Another device ticked a note of another subject and typed newer text: both arrive.
        await page.evaluate(async () => {await noteMemo.flush(); await noteDriveServer.rootJsonUpdate('nd-memo.json', cur => ({...cur, notes: {...cur.notes, 'herbal:h1': {on: true, at: Date.now(), label: '銀杏：活血'}}, text: '手機打的', textAt: Date.now() + 1000}));});
        await page.evaluate(() => noteMemo.pull(true)); await page.evaluate(() => noteMemo.open()); await page.waitForTimeout(400);
        const merged = await page.evaluate(id => ({items: [...document.querySelectorAll('.memo-item')].map(li => li.textContent.trim()), text: document.getElementById('memo-text').value, mine: noteMemo.checked(id)}), firstId);
        check(merged.items.length === 2 && merged.items.some(t => /生藥/.test(t) && /銀杏/.test(t)) && merged.text === '手機打的' && merged.mine, 'changes made on another device merge in (both ticks kept, newer text wins): ' + JSON.stringify(merged));
        await page.click('.memo-open:has-text("藥理藥化")'); await page.waitForTimeout(900);
        check(!(await page.evaluate(() => document.getElementById('memoModal').classList.contains('active'))) && await page.evaluate(id => !!document.querySelector('#note-list .note-item[data-id="' + id + '"].history-flash'), firstId), 'clicking a listed note closes 備忘錄 and shows that note');
        await page.evaluate(() => {openRandomDrawModal(); document.getElementById('random-draw-scope').value = 'memo'; document.getElementById('random-draw-count').value = 5; performRandomDraw();}); await page.waitForTimeout(400);
        const drawn = await page.evaluate(() => [...document.querySelectorAll('#note-list .note-item')].map(n => n.dataset.id));
        check(drawn.length === 1 && drawn[0] === firstId, 'random draw 範圍「備忘錄裡打勾的筆記」draws only ticked notes of this subject: ' + JSON.stringify(drawn));
        await page.evaluate(() => {clearRandomDraw(); openRandomDrawModal(); document.getElementById('random-draw-scope').value = 'filtered'; closeRandomDrawModal(); localStorage.removeItem('nd-random-draw');});
        await page.evaluate(() => noteMemo.open()); await page.waitForTimeout(300);
        await page.click('.memo-item:has-text("藥理藥化") .memo-remove'); await page.waitForTimeout(300);
        check(await page.evaluate(id => !noteMemo.checked(id) && document.querySelector('.note-memo-button[data-note-memo="' + id + '"]')?.getAttribute('aria-pressed') === 'false', firstId), '✕ takes a note out of 備忘錄 and empties its check');
        await page.evaluate(() => noteMemo.close()); await page.evaluate(() => noteMemo.flush());
    }
    // 搜尋時複製筆記：搜尋的字不能在貼上後變成黃色螢光筆（真正的螢光筆、粗體要留著）。
    {
        await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
        await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(1500);
        await page.evaluate(() => {notesData.unshift({id: 'copy-a', title: '', text: '<p><b>Rifampin</b>：抑制 DNA dependent <mark>RNA Polymerase</mark>，阻止細菌合成</p>', categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}, {id: 'copy-b', title: '', text: '<p>貼到這裡：</p>', categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes();});
        await page.fill('#search-input', 'Rifampin'); await page.evaluate(() => handleSearchInput()); await page.waitForTimeout(800);
        await page.evaluate(() => {const p = document.querySelector('.note-item[data-id="copy-a"] .note-text p'); const r = document.createRange(); r.selectNodeContents(p); const s = getSelection(); s.removeAllRanges(); s.addRange(r);});
        await page.keyboard.press('Control+c'); await page.waitForTimeout(300);
        const copied = await page.evaluate(async () => {const out = {}; for (const item of await navigator.clipboard.read()) for (const type of item.types) out[type] = await (await item.getType(type)).text(); return out;});
        await page.fill('#search-input', ''); await page.evaluate(() => filterNotes()); await page.waitForTimeout(300);
        await page.evaluate(() => openEditModal('copy-b')); await page.waitForTimeout(700);
        await page.evaluate(() => {const ed = document.getElementById('modal-text'); ed.focus(); const r = document.createRange(); r.selectNodeContents(ed); r.collapse(false); const s = getSelection(); s.removeAllRanges(); s.addRange(r);});
        await page.keyboard.press('Control+v'); await page.waitForTimeout(500);
        const pasted = await page.evaluate(() => document.getElementById('modal-text').innerHTML);
        check(!/data-search/.test(copied['text/html']) && !/<mark[^>]*>[^<]*Rifampin/.test(pasted) && /<b[^>]*>Rifampin<\/b>/.test(pasted) && /<mark[^>]*>\s*RNA Polymerase<\/mark>/.test(pasted),
            'copying a note while searching: the searched word pastes as plain text; bold and real highlights stay: ' + pasted);
        const old = await page.evaluate(() => {const ed = document.getElementById('modal-text'); const dt = new DataTransfer(); dt.setData('text/html', '<mark data-search-hit="1" style="background: transparent;">搜尋字</mark><mark style="background: rgb(254, 240, 138);">螢光筆</mark>'); dt.setData('text/plain', '搜尋字螢光筆'); ed.dispatchEvent(new ClipboardEvent('paste', {clipboardData: dt, bubbles: true, cancelable: true})); return ed.innerHTML;});
        check(!/<mark[^>]*>搜尋字/.test(old) && /<mark[^>]*>螢光筆<\/mark>/.test(old), 'pasting something copied before this fix: the search word is plain, the real highlight stays');
        await page.evaluate(() => {closeModal(); notesData = notesData.filter(n => !String(n.id).startsWith('copy-')); autoSave(100); filterNotes();});
        await page.waitForTimeout(400);
    }
    // 滑鼠快捷鍵：按住右鍵＋滾輪翻頁（搜尋時跳下一處）；編輯時在選取的字上按左鍵＝文字色、中鍵＝螢光筆（再按一次取消）；編輯畫面外按中鍵＝備忘錄。
    {
        await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(1500);
        await page.setViewportSize({width: 1280, height: 860});
        await page.evaluate(() => {document.getElementById('search-input').value = ''; filterNotes(); document.getElementById('note-page-size').value = '5'; document.getElementById('note-page-size').dispatchEvent(new Event('change'));});
        await page.waitForTimeout(600);
        const pageNo = () => page.evaluate(() => noteBrowse.state().page);
        await page.mouse.move(640, 450);
        const p0 = await pageNo();
        await page.mouse.down({button: 'right'}); await page.mouse.wheel(0, 120); await page.waitForTimeout(300);
        const p1 = await pageNo(); await page.mouse.wheel(0, -120); await page.waitForTimeout(300); const p2 = await pageNo();
        await page.mouse.up({button: 'right'});
        const blocked = await page.evaluate(() => {const e = new MouseEvent('contextmenu', {bubbles: true, cancelable: true}); document.getElementById('note-list').dispatchEvent(e); return e.defaultPrevented;});
        await page.mouse.down({button: 'right'}); await page.mouse.up({button: 'right'});
        const plain = await page.evaluate(() => {const e = new MouseEvent('contextmenu', {bubbles: true, cancelable: true}); document.getElementById('note-list').dispatchEvent(e); return e.defaultPrevented;});
        await page.mouse.wheel(0, 300); await page.waitForTimeout(300); const p3 = await pageNo();
        check(p1 === p0 + 1 && p2 === p0 && blocked && !plain && p3 === p0, 'right button + wheel turns pages (down = next, up = previous); only then is the right-click menu skipped; plain wheel just scrolls: ' + JSON.stringify({p0, p1, p2, blocked, plain, p3}));
        await page.evaluate(() => window.scrollTo(0, 0));
        await page.mouse.click(640, 450, {button: 'middle'}); await page.waitForTimeout(300); const memoOpen = await page.evaluate(() => noteMemo.isOpen());
        await page.mouse.click(30, 450, {button: 'middle'}); await page.waitForTimeout(300); const memoClosed = await page.evaluate(() => !noteMemo.isOpen());
        check(memoOpen && memoClosed, 'middle click outside the editor opens 備忘錄; again closes it');
        await page.evaluate(() => {notesData.unshift({id: 'mouse-a', title: '', text: '<p>Rifampin 抑制 RNA 合成</p>', categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); openEditModal('mouse-a');});
        await page.waitForTimeout(700);
        const used = await page.evaluate(() => ({text: document.getElementById('textColor').value, bg: getComputedStyle(Object.assign(document.body.appendChild(document.createElement('i')), {style: 'color:' + document.getElementById('bgColor').value})).color}));
        await page.evaluate(() => document.body.lastElementChild.remove());
        const selectWord = () => page.evaluate(() => {const ed = document.getElementById('modal-text'); ed.focus(); const t = ed.querySelector('p').firstChild; const r = document.createRange(); r.setStart(t, 0); r.setEnd(t, 8); const s = getSelection(); s.removeAllRanges(); s.addRange(r); rememberEditorSelection(); const b = r.getBoundingClientRect(); return {x: b.left + b.width / 2, y: b.top + b.height / 2};});
        const html = () => page.evaluate(() => document.querySelector('#modal-text p').innerHTML);
        let at = await selectWord();
        await page.mouse.click(at.x, at.y); await page.waitForTimeout(300); const t1 = await html();
        await page.mouse.click(at.x, at.y); await page.waitForTimeout(300); const t2 = await html();
        check(t1.includes(used.text) && !t2.includes(used.text), 'editor: left click on the selected words = last text colour; again = off: ' + JSON.stringify({t1, t2}));
        at = await selectWord();
        await page.mouse.click(at.x, at.y, {button: 'middle'}); await page.waitForTimeout(300); const h1 = await html();
        await page.mouse.click(at.x, at.y, {button: 'middle'}); await page.waitForTimeout(300); const h2 = await html();
        check(h1.includes(used.bg) && !h2.includes(used.bg) && await page.evaluate(() => !noteMemo.isOpen()), 'editor: middle click on the selected words = last highlighter colour; again = off: ' + JSON.stringify({h1, h2}));
        await page.evaluate(() => {closeModal(); notesData = notesData.filter(n => n.id !== 'mouse-a'); autoSave(100); filterNotes();});
        await page.setViewportSize({width: 1100, height: 900}); await page.waitForTimeout(400);
    }
    // 右鍵選單「清除文字色／清除螢光筆」（舊的 <mark> 也清得掉，只清選到的那段）；編輯時在選取的字上按住右鍵＋滾輪＝換顏色。
    {
        await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(1500);
        await page.setViewportSize({width: 1280, height: 860});
        await page.evaluate(() => {notesData.unshift({id: 'clear-a', title: '', text: '<p><mark>舊黃色</mark>和<span style="background-color: rgb(187, 247, 208);">綠底</span><font color="#e02424">紅字</font><b>粗體</b></p>', categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); openEditModal('clear-a');});
        await page.waitForTimeout(700);
        const html = () => page.evaluate(() => document.querySelector('#modal-text p').innerHTML);
        const select = (from, to) => page.evaluate(([from, to]) => {const ed = document.getElementById('modal-text'); ed.focus(); const p = ed.querySelector('p'); const r = document.createRange();
            if (from === null) r.selectNodeContents(p); else {const t = p.querySelector('mark').firstChild; r.setStart(t, from); r.setEnd(t, to);}
            const s = getSelection(); s.removeAllRanges(); s.addRange(r); rememberEditorSelection(); const b = r.getClientRects()[0]; return {x: b.left + Math.min(10, b.width / 2), y: b.top + b.height / 2};}, [from, to]);
        const menu = async (at, label) => {await page.mouse.click(at.x, at.y, {button: 'right'}); await page.waitForTimeout(200); const items = await page.evaluate(() => [...document.querySelectorAll('.ai-menu [data-ai-menu]')].map(b => b.textContent)); await page.click('.ai-menu button:has-text("' + label + '")'); await page.waitForTimeout(300); return items;};
        const items = await menu(await select(1, 2), '清除螢光筆');
        const part = await html();
        check(items.includes('清除文字色') && items.includes('清除螢光筆') && /<span style="background-color: rgb\(254, 240, 138\);">舊<\/span>黃<span style="background-color: rgb\(254, 240, 138\);">色<\/span>/.test(part), 'right-click menu in the editor: 清除螢光筆 on part of an old <mark> clears only that part (the rest stays pale yellow): ' + part);
        await page.keyboard.press('Control+z'); await page.waitForTimeout(400);
        check(/<mark>舊黃色<\/mark>/.test(await html()), 'Ctrl+Z undoes 清除螢光筆');
        await menu(await select(null), '清除螢光筆');
        const noBg = await page.evaluate(() => [...document.querySelectorAll('#modal-text p *')].every(e => ['rgba(0, 0, 0, 0)', 'transparent'].includes(getComputedStyle(e).backgroundColor)));
        await menu(await select(null), '清除文字色');
        const plain = await html();
        check(noBg && plain === '舊黃色和綠底紅字<b>粗體</b>', '清除螢光筆 / 清除文字色 on the whole line take every colour off; bold stays: ' + plain);
        // right button held on the selected words + wheel = palette
        await page.evaluate(() => {document.querySelector('#modal-text p').innerHTML = 'Rifampin 抑制 RNA 合成';});
        const saved = await page.evaluate(() => [...editorColorMemory.textColor]);
        const at = await page.evaluate(() => {const ed = document.getElementById('modal-text'); ed.focus(); const t = ed.querySelector('p').firstChild; const r = document.createRange(); r.setStart(t, 0); r.setEnd(t, 8); const s = getSelection(); s.removeAllRanges(); s.addRange(r); rememberEditorSelection(); const b = r.getBoundingClientRect(); return {x: b.left + b.width / 2, y: b.top + b.height / 2};});
        await page.mouse.move(at.x, at.y); await page.mouse.down({button: 'right'});
        await page.evaluate(() => document.querySelector('.ai-menu')?.remove());   // this test browser opens the menu on press; Windows only after letting go
        await page.mouse.wheel(0, 120); await page.waitForTimeout(250);
        const hint = await page.evaluate(() => {const h = document.getElementById('editor-color-cycle-hint'); return {shown: !h.hidden, label: h.querySelector('strong').textContent, color: h.dataset.color};});
        await page.mouse.up({button: 'right'}); await page.waitForTimeout(300);
        const blocked = await page.evaluate(() => {const e = new MouseEvent('contextmenu', {bubbles: true, cancelable: true}); document.getElementById('modal-text').dispatchEvent(e); return e.defaultPrevented;});
        const done = await page.evaluate(() => ({html: document.querySelector('#modal-text p').innerHTML, hidden: document.getElementById('editor-color-cycle-hint').hidden, saved: [...editorColorMemory.textColor]}));
        check(hint.shown && hint.label === '文字色' && done.hidden && done.html.includes(hint.color) && JSON.stringify(done.saved) === JSON.stringify(saved) && blocked,
            'editor: right button held on the selected words + wheel changes their colour through the palette; let go = done, no right-click menu: ' + JSON.stringify({hint, done, blocked}));
        await page.evaluate(() => {closeModal(); notesData = notesData.filter(n => n.id !== 'clear-a'); editorColorMemory.last = {...editorColorMemory.last, textColor: editorColorMemory.textColor[0]}; document.getElementById('textColor').value = editorColorMemory.textColor[0]; saveEditorColorMemory(false); autoSave(100); filterNotes();});
        await page.setViewportSize({width: 1100, height: 900}); await page.waitForTimeout(400);
    }
    // 分類視窗的搜尋（分類總覽、筆記的設定分類）。
    {
        await page.evaluate(() => {for (const [n, a] of [['測試抗生素', '抗菌'], ['測試心血管用藥', '心血管'], ['測試 PPI 抑制劑', 'PPI']]) createCategoryDefinition(n, '#14b8a6', false, a); updateCategoryUi();});
        await page.evaluate(() => openCategoryOverviewModal()); await page.waitForTimeout(400);
        const boxOf = id => page.evaluate(id => {const r = document.querySelector('#' + id + ' .modal-content').getBoundingClientRect(); return Math.round(r.top) + '/' + Math.round(r.height);}, id);
        const sizes = [await boxOf('categoryOverviewModal')];
        for (const q of ['抗', 'zzzz', '']) {await page.fill('#category-overview-search', q); await page.waitForTimeout(150); sizes.push(await boxOf('categoryOverviewModal'));}
        await page.evaluate(() => closeCategoryOverviewModal()); await page.waitForTimeout(300);
        await page.evaluate(() => openNoteCategoryModal(getNormallyFilteredNotes()[0].id)); await page.waitForTimeout(400);
        const assignSizes = [await boxOf('categoryAssignModal')];
        for (const q of ['心', 'zzzz', '']) {await page.fill('#category-assign-search', q); await page.waitForTimeout(150); assignSizes.push(await boxOf('categoryAssignModal'));}
        await page.evaluate(() => closeCategoryAssignModal()); await page.waitForTimeout(300);
        check(new Set(sizes).size === 1 && new Set(assignSizes).size === 1, 'tag windows keep the same size and place while searching (no jumping): ' + JSON.stringify({sizes, assignSizes}));
        await page.evaluate(() => openCategoryOverviewModal()); await page.waitForTimeout(300);
        await page.fill('#category-overview-search', 'ｐｐｉ'); await page.waitForTimeout(200);
        const cards = await page.evaluate(() => [...document.querySelectorAll('#category-overview-grid [data-category-id]')].filter(e => !e.hidden).map(e => e.querySelector('.category-card-name').textContent));
        await page.fill('#category-overview-search', '沒有這種'); await page.waitForTimeout(200);
        const none = await page.evaluate(() => !document.getElementById('category-overview-search-empty').hidden && ![...document.querySelectorAll('#category-overview-grid [data-category-id]')].some(e => !e.hidden));
        check(cards.join() === '測試 PPI 抑制劑' && none, '分類總覽 search: finds tags by name or tag text (full-width ｐｐｉ = PPI); says when nothing matches: ' + JSON.stringify(cards));
        await page.evaluate(() => closeCategoryOverviewModal());
        await page.evaluate(() => openNoteCategoryModal(getNormallyFilteredNotes()[0].id)); await page.waitForTimeout(300);
        const start = await page.evaluate(() => document.activeElement?.id);
        await page.keyboard.type('心血管'); await page.keyboard.press('Enter'); await page.waitForTimeout(200);
        const picked = await page.evaluate(() => categoryAssignPendingIds.map(id => getCategoryById(id)?.name));
        check(start === 'category-assign-search' && picked.includes('測試心血管用藥'), '設定分類 under a note: starts in the search box, Enter picks the only match: ' + JSON.stringify({start, picked}));
        await page.evaluate(() => {closeCategoryAssignModal(); categoryDefinitions = categoryDefinitions.filter(c => !c.name.startsWith('測試')); updateCategoryUi(); autoSave(100); filterNotes();});
        await page.waitForTimeout(300);
    }
    // v43: Tab 不會把游標帶出筆記（頁面不跳）；Alt+E／Alt+Q 調層級；一般項目清單也能 Tab；滑鼠經過表格不會跳出工具列、表格不移動；圖片工作室橡皮擦。
    {
        const target = await page.evaluate(() => notesData.find(n => n.id === 'm3')?.id || notesData.filter(n => !/<img/.test(n.text || ''))[0].id);
        await page.evaluate(id => openEditModal(id), target);
        await page.waitForFunction(() => document.getElementById('noteModal').classList.contains('active'));
        await page.waitForTimeout(600);
        const original = await page.evaluate(() => document.getElementById('modal-text').innerHTML);
        await page.evaluate(() => {
            const ed = document.getElementById('modal-text');
            ed.innerHTML = Array.from({length: 40}, (_, i) => '<div>第 ' + i + ' 行文字</div>').join('') + '<ul><li>項目一</li><li>項目二</li></ul>';
            const t = createNoteTableElement(3, 3, true); ed.children[20].after(t); prepareNoteTablesInEditor();
            const d = ed.children[30]; d.scrollIntoView({block: 'center'});
            const r = document.createRange(); r.setStart(d.firstChild, 2); r.collapse(true); getSelection().removeAllRanges(); getSelection().addRange(r); ed.focus();
        });
        await page.waitForTimeout(300);
        const view = () => page.evaluate(() => ({active: document.activeElement?.id, top: Math.round(document.querySelector('#noteModal .modal-content').scrollTop)}));
        const v0 = await view(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); await page.waitForTimeout(200); const v1 = await view();
        check(v0.active === 'modal-text' && v1.active === 'modal-text' && Math.abs(v1.top - v0.top) < 3, 'Tab／Shift+Tab in plain text keep the cursor in the note (page does not jump): ' + JSON.stringify([v0, v1]));
        const depth = () => page.evaluate(() => {let n = getSelection().anchorNode; n = n.nodeType === 1 ? n : n.parentElement; let d = 0; while (n && n.id !== 'modal-text') {if (/^(UL|OL)$/.test(n.tagName)) d++; n = n.parentElement;} return d;});
        await page.keyboard.press('Alt+KeyA'); const a0 = await depth();
        await page.keyboard.press('Alt+KeyE'); const a1 = await depth();
        await page.keyboard.press('Alt+KeyQ'); const a2 = await depth();
        const arrow = await page.evaluate(() => !!getSelection().anchorNode?.parentElement?.closest('ul.note-arrow-list'));
        check(arrow && a0 === 1 && a1 === 2 && a2 === 1, 'Alt+A makes an arrow line; Alt+E／Alt+Q change its level without letting go of Alt: ' + [a0, a1, a2]);
        await page.evaluate(() => {const li = [...document.querySelectorAll('#modal-text ul:not(.note-arrow-list) li')].find(l => l.textContent === '項目二'); const r = document.createRange(); r.selectNodeContents(li); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r);});
        const l0 = await depth(); await page.keyboard.press('Tab'); const l1 = await depth(); await page.keyboard.press('Shift+Tab'); const l2 = await depth();
        check(l0 === 1 && l1 === 2 && l2 === 1 && (await view()).active === 'modal-text', 'Tab／Shift+Tab change the level of a normal bullet list too: ' + [l0, l1, l2]);
        await page.evaluate(() => document.querySelector('#modal-text .note-table-block').scrollIntoView({block: 'center'}));
        await page.mouse.move(5, 5); await page.waitForTimeout(300);
        const tablePos = () => page.evaluate(() => {const b = document.querySelector('#modal-text .note-table-block'); return {top: Math.round(b.querySelector('table').getBoundingClientRect().top), open: getComputedStyle(b.querySelector('.note-table-controls')).visibility === 'visible'};});
        const t0 = await tablePos();
        const mid = await page.evaluate(() => {const r = document.querySelector('#modal-text .note-table-block td').getBoundingClientRect(); return {x: r.left + 8, y: r.top + r.height / 2};});
        await page.mouse.move(mid.x, mid.y, {steps: 4}); await page.waitForTimeout(400); const t1 = await tablePos();
        await page.mouse.click(mid.x, mid.y); await page.waitForTimeout(400); const t2 = await tablePos();
        await page.mouse.click(mid.x, mid.y - 200 > 80 ? mid.y - 200 : mid.y + 260); await page.waitForTimeout(400); const t3 = await tablePos();
        check(!t0.open && !t1.open && t2.open && !t3.open && t1.top === t0.top && t2.top === t0.top && t3.top === t0.top, 'table tools: not on mouse-over, open on click floating above, close on click outside; the table never moves: ' + JSON.stringify([t0, t1, t2, t3]));
        await page.evaluate(html => {document.getElementById('modal-text').innerHTML = html;}, original);
        await page.keyboard.press('Escape'); await page.waitForTimeout(600);
        // 橡皮擦
        await page.evaluate(() => openEditModal('n1'));
        await page.waitForFunction(() => document.getElementById('noteModal').classList.contains('active'));
        await page.waitForTimeout(800);
        await page.evaluate(() => {const img = document.querySelector('#modal-text img'); const wrapper = img.closest('[data-inline-image-wrapper],.inline-image-wrapper') || img; noteImageEditor.open({image: wrapper});});
        await page.waitForFunction(() => noteImageEditor.isOpen() && !document.querySelector('#noteImageEditModal [data-studio-tool="pen"]').disabled, null, {timeout: 20000});
        await page.waitForTimeout(800);
        const art = await page.locator('#studio-artboard').boundingBox();
        const stroke = async (x1, y1, x2, y2, steps) => {await page.mouse.move(art.x + x1, art.y + y1); await page.mouse.down(); await page.mouse.move(art.x + x2, art.y + y2, {steps}); await page.mouse.up(); await page.waitForTimeout(250);};
        const objects = () => page.evaluate(() => (noteImageEditor.exportDraft?.()?.doc?.objects || []).filter(o => o.type !== 'image').map(o => o.type));
        await page.click('#noteImageEditModal [data-studio-tool="pen"]'); await stroke(art.width * .2, art.height * .5, art.width * .8, art.height * .5, 20);
        await page.click('#noteImageEditModal [data-studio-tool="rect"]'); await stroke(art.width * .25, art.height * .15, art.width * .4, art.height * .3, 6);
        const e0 = await objects();
        await page.click('#noteImageEditModal [data-studio-tool="eraser"]');
        await stroke(art.width * .5, art.height * .1, art.width * .5, art.height * .9, 8);
        const e1 = await objects();
        await stroke(art.width * .2, art.height * .15, art.width * .45, art.height * .3, 8);   // over the box: stays
        const e2 = await objects();
        await page.keyboard.press('Control+z'); await page.waitForTimeout(200); const e3 = await objects();
        const count = (list, type) => list.filter(t => t === type).length;
        check(count(e0, 'pen') === 1 && count(e1, 'pen') === 2 && count(e1, 'rect') === 1 && count(e2, 'rect') === 1 && count(e3, 'pen') === 1, '橡皮擦 cuts a pen stroke in two, leaves boxes alone, Ctrl+Z puts it back: ' + JSON.stringify([e0, e1, e2, e3]));
        await page.click('#noteImageEditModal [data-studio-action="cancel"]'); await page.waitForTimeout(300);
        if (await page.isVisible('#noteImageEditModal [data-studio-action="discard"]')) await page.click('#noteImageEditModal [data-studio-action="discard"]');
        await page.waitForTimeout(400);
        await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    }
    // 捲動載入: 20 notes first, more while scrolling.
    await page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 60000}).catch(() => {});
    await page.waitForTimeout(1000);
    await page.evaluate(() => {for (let i = 0; i < 50; i++) notesData.push({id: 'x' + i, title: '', text: '<p>捲動測試 ' + i + '</p>', categoryIds: [], createdAt: '2025-03-01T00:00:00Z'}); filterNotes();});
    await page.selectOption('#note-page-size', '-1');
    await page.waitForTimeout(800);
    const first = await page.$$eval('#note-list .note-item', l => l.length);
    for (let y = 0; y < 30; y++) {await page.mouse.wheel(0, 1200); await page.waitForTimeout(120);}
    await page.waitForTimeout(800);
    const later = await page.$$eval('#note-list .note-item', l => l.length);
    check(first === 20 && later === 66, '捲動載入 shows 20 first, then all 66 while scrolling (' + first + ' -> ' + later + ')');
    // v43 quick start: a device that opened the site before shows its notes before Drive answers.
    {
        await page.evaluate(() => notePersistence.flush()).catch(() => {});
        await page.waitForTimeout(1500);
        let hold = true;
        const slow = async route => {if (hold) await new Promise(r => setTimeout(r, 4000)); await route.fallback();};
        await page.context().route('https://www.googleapis.com/**', slow);
        const t0 = Date.now();
        await page.reload();
        await page.waitForSelector('#note-list .note-item', {timeout: 15000});
        const shownAfter = Date.now() - t0;
        hold = false;
        await page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 60000}).catch(() => {});
        const synced = await page.evaluate(() => document.getElementById('sync-status')?.dataset.syncState);
        await page.context().unroute('https://www.googleapis.com/**', slow);
        check(shownAfter < 3500 && synced === 'success', 'quick start: notes kept on this device show before Drive answers (' + shownAfter + ' ms), then sync completes: ' + synced);
    }
    // v45: several devices at the same time. Nothing typed on any of them may disappear.
    {
        const {gunzipSync} = await import('node:zlib');
        const pointer = () => [...drive.files.values()].find(f => f.name === 'nd-pointer-pharmacology.json');
        const cloudNotes = () => JSON.parse(pointer().content.toString()).head.pages.flatMap(p => {const f = drive.files.get(p.fileId); return JSON.parse((p.mime === 'application/gzip' ? gunzipSync(f.content) : f.content).toString()).records;});
        const inCloud = text => cloudNotes().some(n => !n._type && JSON.stringify(n).includes(text));
        const isSynced = p => p.waitForFunction(() => /同步完成/.test(document.getElementById('status-text')?.textContent || ''), null, {timeout: 60000}).then(() => true, () => false);
        const settle = async p => {await p.waitForTimeout(900); return isSynced(p);};
        const add = (p, title, html) => p.evaluate(async ([title, html]) => {openAddModal(); await new Promise(r => setTimeout(r, 250)); document.getElementById('note-title-input').value = title; document.getElementById('modal-text').innerHTML = html; document.getElementById('noteModal').dispatchEvent(new Event('input', {bubbles: true})); await new Promise(r => setTimeout(r, 300)); closeModal();}, [title, html]);
        const pill = p => p.evaluate(() => {const el = document.getElementById('note-cloud-news'); return el && !el.hidden ? el.querySelector('.cloud-news-text').textContent + '|' + el.querySelector('.cloud-news-action').textContent : '';});
        const waitPill = (p, text, ms = 40000) => p.waitForFunction(t => {const el = document.getElementById('note-cloud-news'); return el && !el.hidden && el.textContent.includes(t);}, text, {timeout: ms}).then(() => true, () => false);
        // How two edits of one note are joined.
        const joined = await page.evaluate(() => {
            const b = '<div>一</div><div>二</div><ul><li>甲</li><li>乙</li></ul>', run = (a, c, base = b) => {const r = noteMerge.html(base, a, c); return r.html + '#' + r.clash;};
            return {
                differentLines: run(b.replace('一', '一A'), b.replace('二', '二B')),
                insideList: run(b.replace('甲', '甲A'), b.replace('乙', '乙B')),
                bothAppend: run(b + '<div>A尾</div>', b + '<div>B尾</div>'),
                editAndAppend: run(b.replace('乙', '乙A'), b + '<div>B尾</div>'),
                removeAndEdit: run(b.replace('<div>一</div>', ''), b.replace('二', '二B')),
                moreLines: run(b.replace('一', '一A'), b.replace('<div>二</div>', '<div>二B</div><div>新的一行</div>')),
                rewritten: run(b.replace('二', '甲乙丙'), b.replace('二', '完全不同')),
                sameLine: run(b.replace('一', '一A'), b.replace('一', '一B')),
                fields: noteMerge.notes({title: 'x', categoryIds: ['c1'], starred: false, text: ''}, {title: 'x', categoryIds: ['c1', 'c2'], starred: true, text: ''}, {title: 'y', categoryIds: ['c3'], starred: false, text: ''}).note
            };
        });
        check(joined.differentLines === '<div>一A</div><div>二B</div><ul><li>甲</li><li>乙</li></ul>#0' && joined.insideList === '<div>一</div><div>二</div><ul><li>甲A</li><li>乙B</li></ul>#0'
            && joined.bothAppend.endsWith('<div>B尾</div><div>A尾</div>#0') && joined.editAndAppend === '<div>一</div><div>二</div><ul><li>甲</li><li>乙A</li></ul><div>B尾</div>#0'
            && joined.removeAndEdit === '<div>二B</div><ul><li>甲</li><li>乙</li></ul>#0' && joined.moreLines.startsWith('<div>一A</div><div>二B</div><div>新的一行</div><ul>')
            && /甲乙丙/.test(joined.rewritten) && /完全不同/.test(joined.rewritten) && joined.sameLine.startsWith('<div>一A</div>') && joined.sameLine.endsWith('#1')
            && joined.fields.title === 'y' && joined.fields.starred === true && joined.fields.categoryIds.join() === 'c2,c3', 'noteMerge joins two edits of one note line by line: ' + JSON.stringify(joined));

        await page.evaluate(() => {clearRandomDraw(false); document.getElementById('search-input').value = ''; filterNotes();});
        await settle(page);
        await add(page, '多人測試', '<div>開頭</div><div>電腦：</div><div>手機：</div><div>結尾</div>'); await settle(page);
        const other = await open('v45-other'), B = other.page;
        await B.evaluate(() => localStorage.setItem('nd-allow-write', '1')); await B.reload(); await signInAndWait(B); await settle(B);

        // 1. The other device adds a note (with a picture): a small hint here, the screen changes only after a click.
        const before = await page.evaluate(() => ({n: notesData.length, y: scrollY, page: noteBrowse.state().page}));
        await add(B, '另一台新增的', '<p>來自另一台</p><p><img src="' + gallery2 + '"></p>'); await settle(B);
        const hinted = await waitPill(page, '有 1 則新筆記'), quiet = await page.evaluate(() => ({n: notesData.length, y: scrollY, page: noteBrowse.state().page}));
        await page.click('#note-cloud-news .cloud-news-main'); const said = await waitPill(page, '已加入 1 則新筆記');
        const after = await page.evaluate(() => notesData.filter(n => n.title === '另一台新增的').length);
        await page.click('#note-cloud-news .cloud-news-main'); await page.waitForTimeout(900);
        const shown = await page.evaluate(() => {const n = notesData.find(n => n.title === '另一台新增的'); return !!document.querySelector('.note-item[data-id="' + n.id + '"]');});
        check(hinted && JSON.stringify(quiet) === JSON.stringify(before) && said && after === 1 && shown && await pill(page) === '', 'a note added on another device: hint 「有 1 則新筆記」, nothing moves until it is clicked, then 「去看」 shows it: ' + JSON.stringify({hinted, before, quiet, said, after, shown}));

        // 2. The same note, open in the editor here while the other device adds to another line of it.
        const id = await page.evaluate(() => notesData.find(n => n.title === '多人測試').id);
        const type = async (p, line, text) => {await p.evaluate(line => {const d = [...document.querySelectorAll('#modal-text div')].find(d => d.textContent.startsWith(line)); document.getElementById('modal-text').focus(); const r = document.createRange(); r.selectNodeContents(d); r.collapse(false); getSelection().removeAllRanges(); getSelection().addRange(r);}, line); await p.keyboard.type(text);};
        await page.evaluate(id => openEditModal(id), id); await page.waitForTimeout(500);
        await type(page, '電腦', 'desk1 '); await page.waitForTimeout(3500);
        await B.evaluate(() => {const b = document.querySelector('#note-cloud-news:not([hidden]) .cloud-news-main'); b?.click();}); await B.waitForTimeout(1500);
        await B.evaluate(id => openEditModal(id), id); await B.waitForTimeout(500);
        await type(B, '手機', 'phone1 '); await B.waitForTimeout(400); await B.evaluate(() => closeModal()); await settle(B);
        await type(page, '電腦', 'desk2 '); await page.waitForTimeout(6000);
        await type(page, '電腦', 'desk3 '); const caret = await page.evaluate(() => getSelection().anchorNode?.textContent.includes('desk3') && document.activeElement?.id === 'modal-text');
        await page.waitForTimeout(500); await page.evaluate(() => closeModal()); await settle(page); await page.waitForTimeout(2500);
        const together = cloudNotes().find(n => n.id === id).text.replace(/<[^>]+>/g, '|').replace(/&nbsp;/g, ' ');
        check(/desk1 desk2 desk3/.test(together) && /phone1/.test(together) && caret && cloudNotes().filter(n => n.title === '多人測試').length === 1, 'one note edited on two devices at once (open in the editor here): both lines are kept in the one note: ' + together);

        // 3. The very same line changed on both: ours stays, the other whole note is kept under 筆記版本 and said so.
        await B.evaluate(() => {document.querySelector('#note-cloud-news:not([hidden]) .cloud-news-main')?.click();}); await B.waitForTimeout(2500);
        const edit = (p, from, to) => p.evaluate(async ([id, from, to]) => {await openEditModal(id); await new Promise(r => setTimeout(r, 250)); const d = [...document.querySelectorAll('#modal-text div')].find(d => d.textContent === from); d.textContent = to; document.getElementById('noteModal').dispatchEvent(new Event('input', {bubbles: true})); await new Promise(r => setTimeout(r, 300)); closeModal();}, [id, from, to]);
        await Promise.all([edit(page, '結尾', '結尾改成甲'), edit(B, '結尾', '結尾改成乙')]); await settle(page); await settle(B); await page.waitForTimeout(3000); await settle(page); await settle(B);
        const all = cloudNotes(), line = all.find(n => n.id === id).text, keptOther = all.filter(n => n.record?.source === 'sync-conflict').map(n => n.record.snapshot.text).join();
        check(/結尾改成[甲乙]/.test(line) && ['甲', '乙'].every(x => (line + keptOther).includes('結尾改成' + x)), 'the same line changed on both devices: one stays, the other is kept under 筆記版本: ' + (/甲/.test(line) ? '甲 in the note' : '乙 in the note') + ', versions kept ' + keptOther.length);

        // 4. A slow upload on one device while the other saves completely (this used to overwrite the finished save).
        let hold = true;
        const slowPost = async route => {if (hold && route.request().method() === 'POST') await new Promise(r => setTimeout(r, 4000)); await route.fallback();};
        await other.context.route('https://www.googleapis.com/upload/**', slowPost);
        await add(B, '慢的那台', '<p>slow-device-note</p>'); await page.waitForTimeout(1500);
        await add(page, '快的這台', '<p>fast-device-note</p>'); const fastSynced = await settle(page);
        await B.waitForTimeout(3000); await isSynced(B); hold = false; await B.waitForTimeout(2500); await isSynced(B); await isSynced(page);
        check(fastSynced && inCloud('slow-device-note') && inCloud('fast-device-note'), 'slow upload on one device, complete save on the other: both notes are kept');
        await other.context.unroute('https://www.googleapis.com/upload/**', slowPost);

        // 5. The narrowest case: the pointer is moved by somebody who had not seen our finished save. Our device notices and merges back.
        const old = pointer().content;
        await B.evaluate(() => {document.querySelector('#note-cloud-news:not([hidden]) .cloud-news-main')?.click();}); await settle(B);
        await add(page, '被跳過的', '<p>skipped-save</p><p><img src="' + gallery1 + '"></p>'); await settle(page);
        // (This device's own requests wait meanwhile, otherwise it repairs things before the other one has saved.)
        let release; const released = new Promise(r => {release = r;}), park = async route => {await released; await route.fallback();};
        await page.context().route('https://www.googleapis.com/**', park);
        const mine = pointer().content; pointer().content = old;                          // the cloud as the other device still knows it
        await B.evaluate(() => {document.dispatchEvent(new Event('visibilitychange'));});
        await add(B, '搶先的', '<p>went-on-top</p>');
        for (let i = 0; i < 400 && pointer().content.equals(old); i++) await B.waitForTimeout(25);   // look at the very first save: repairs follow within seconds
        const lineageB = JSON.parse(pointer().content.toString()).head.lineage, skipped = !lineageB.includes(JSON.parse(mine.toString()).revision);
        release(); await page.waitForTimeout(3000); await page.evaluate(() => window.dispatchEvent(new Event('focus')));
        for (let i = 0; i < 40 && !(inCloud('skipped-save') && inCloud('went-on-top')); i++) await page.waitForTimeout(500);
        check(skipped && inCloud('skipped-save') && inCloud('went-on-top'), 'a finished save that another device skipped comes back by itself (with its picture): ' + JSON.stringify({skipped, mine: inCloud('skipped-save'), other: inCloud('went-on-top')}));
        await page.context().unroute('https://www.googleapis.com/**', park);
        // … also when the skipped device is already closed: the one that saved on top finds and merges it.
        await settle(B); await settle(page); await page.waitForTimeout(3000);
        const guest = await open('v45-guest'); await guest.page.evaluate(() => localStorage.setItem('nd-allow-write', '1')); await guest.page.reload(); await signInAndWait(guest.page); await settle(guest.page);
        const base = pointer().content; await add(guest.page, '關掉的裝置', '<p>guest-note</p><p><img src="' + inlineImg + '"></p>'); await settle(guest.page); await guest.context.close();
        pointer().content = base;
        await add(page, '接著存的', '<p>saved-on-top</p>'); await settle(page);
        const lost = !inCloud('guest-note'); for (let i = 0; i < 60 && !inCloud('guest-note'); i++) await page.waitForTimeout(500);
        await settle(page);
        const picture = await page.evaluate(async () => {const n = notesData.find(n => n.title === '關掉的裝置'); const ref = (n?.text.match(/note-local-asset:([\w-]+)/) || [])[1]; return !!n && (!ref || /^data:image/.test(await noteDriveCloud.ensurePreview(ref)));});
        check(lost && inCloud('guest-note') && inCloud('saved-on-top') && picture, 'a save skipped on a device that is already closed is found and merged by the other one: ' + JSON.stringify({lost, back: inCloud('guest-note'), picture}));

        // 6. Few round trips: one request to know the cloud is unchanged; a save needs only a handful.
        await settle(page); await page.waitForTimeout(7000);
        const calls = []; const watch = request => {if (/googleapis\.com/.test(request.url()) && request.method() !== 'OPTIONS') calls.push(request.method() + ' ' + decodeURIComponent(request.url()).slice(26, 110));};
        page.on('request', watch); await page.reload(); await page.waitForSelector('.note-item'); await isSynced(page); const opening = calls.length; await page.waitForTimeout(5000);
        calls.length = 0; await page.evaluate(() => {const n = notesData.find(n => n.title === '接著存的'); n.text += '<p>次數</p>'; autoSave(100);}); await page.waitForTimeout(400); await isSynced(page); const saving = calls.filter(c => !/orderBy|nd-(memo|ai|editor|keyboard)/.test(c)).length;
        page.off('request', watch);
        check(opening <= 4 && saving <= 12, 'opening needs ' + opening + ' Drive requests before 同步完成, a save ' + saving);

        // 7. A text page that disappeared from Drive is sent again by the daily check.
        const gone = JSON.parse(pointer().content.toString()).head.pages[0]; drive.files.get(gone.fileId).trashed = true;
        const missing = await page.evaluate(async () => {const n = await noteDriveCloud.missingPages(); const x = notesData.find(n => n.title === '接著存的'); x.text += '<p>補回</p>'; autoSave(100); return n;}); await settle(page);
        check(missing === 1 && JSON.parse(pointer().content.toString()).head.pages.every(p => !drive.files.get(p.fileId).trashed), 'daily check: a page missing from Drive is stored again');
        await other.context.close();
    }
    // v46: another device's note is announced within seconds, by name; the sync panel shows both counts.
    {
        await page.waitForTimeout(1500);
        const other = await open('v46-phone'), B = other.page;
        await B.evaluate(() => localStorage.setItem('nd-allow-write', '1')); await B.reload(); await signInAndWait(B);
        const isSynced = p => p.waitForFunction(() => /同步完成/.test(document.getElementById('status-text')?.textContent || ''), null, {timeout: 60000}).then(() => true, () => false);
        await isSynced(B); await isSynced(page); await page.evaluate(() => document.querySelector('#note-cloud-news:not([hidden]) .cloud-news-main')?.click()); await page.waitForTimeout(2500);
        const add = (p, title) => p.evaluate(async title => {openAddModal(); await new Promise(r => setTimeout(r, 250)); document.getElementById('note-title-input').value = title; document.getElementById('modal-text').innerHTML = '<p>' + title + '</p>'; document.getElementById('noteModal').dispatchEvent(new Event('input', {bubbles: true})); await new Promise(r => setTimeout(r, 300)); closeModal();}, title);
        const seen = async (title, ms) => {const t = Date.now(); const ok = await page.waitForFunction(t => {const el = document.getElementById('note-cloud-news'); return el && !el.hidden && el.textContent.includes(t);}, title, {timeout: ms}).then(() => true, () => false); return ok ? Date.now() - t : 0;};
        const panel = () => page.evaluate(() => {notePersistence.refreshStatus(); return {text: document.getElementById('sync-detail-plain').textContent, button: !document.getElementById('sync-news').hidden, notes: notesData.length};});
        await add(B, '手機新增一'); const first = await seen('「手機新增一」', 20000), before = await panel();
        await page.evaluate(() => document.querySelector('.cloud-news-close').click());        // × : quiet about this note …
        await B.evaluate(async () => {await openEditModal(notesData.find(n => n.title === '手機新增一').id); await new Promise(r => setTimeout(r, 250)); document.getElementById('modal-text').insertAdjacentHTML('beforeend', '<p>再補一行</p>'); document.getElementById('noteModal').dispatchEvent(new Event('input', {bubbles: true})); await new Promise(r => setTimeout(r, 300)); closeModal();});
        await isSynced(B); const again = await seen('手機新增一', 12000);
        await page.evaluate(() => document.getElementById('sync-news').click()); await page.waitForTimeout(2500); await isSynced(page); const after = await panel();
        check(first > 0 && first < 12000 && before.text.includes('這台 ' + before.notes + ' 則・雲端 ' + (before.notes + 1) + ' 則') && before.button && !again && after.notes === before.notes + 1 && !after.button
            && after.text.includes('這台 ' + after.notes + ' 則・雲端 ' + after.notes + ' 則') && await page.evaluate(() => /再補一行/.test(notesData.find(n => n.title === '手機新增一').text)),
            'a note from another device is announced by name after ' + first + ' ms; × keeps quiet about it; the sync panel shows both counts and updates: ' + JSON.stringify({before, after}));
        const calls = []; const watch = r => {if (/googleapis\.com/.test(r.url()) && r.method() !== 'OPTIONS') calls.push(decodeURIComponent(r.url()));};
        await page.waitForTimeout(8000); page.on('request', watch); await page.waitForTimeout(12000); page.off('request', watch);
        const small = calls.filter(u => /fields=trashed,sha256Checksum,appProperties$/.test(u)).length;   // (the once-a-day page check may fall into these seconds too)
        check(small >= 1 && small <= 6 && calls.filter(u => /alt=media/.test(u)).length <= 1, 'while nothing changes, only a tiny checksum request every few seconds: ' + small + ' in 12 s');
        // A slow device that keeps losing the race raises its hand (ndTurn): the others let it save first …
        const pointer = () => [...drive.files.values()].find(f => f.name === 'nd-pointer-pharmacology.json');
        const hand = v => {const p = pointer(); p.appProperties = {...p.appProperties}; if (v) p.appProperties.ndTurn = v; else delete p.appProperties.ndTurn;};
        const inCloud = () => {const head = JSON.parse(pointer().content.toString()).head; return head.count;};
        const status = () => page.evaluate(() => document.getElementById('status-text').textContent);
        const n0 = inCloud(); hand('slowone1.aaaaaa'); await add(page, '讓路一'); await page.waitForTimeout(6000);
        await page.evaluate(() => noteDriveCloud.askTurn()); const kept = pointer().appProperties.ndTurn === 'slowone1.aaaaaa';   // (never replaces a hand that is up)
        const held = inCloud() === n0, said = await status(); hand(''); const t1 = Date.now(); await page.waitForFunction(() => /同步完成/.test(document.getElementById('status-text').textContent), null, {timeout: 30000}); const went = Date.now() - t1;
        // … but not forever: a hand of a device that was closed is taken down after 40 s and the note is saved.
        hand('closed01.bbbbbb'); const t2 = Date.now(); await add(page, '讓路二'); await page.waitForTimeout(4000); await page.waitForFunction(() => /同步完成/.test(document.getElementById('status-text').textContent), null, {timeout: 60000}); const max = Date.now() - t2; await page.waitForTimeout(1500);
        check(held && kept && /等另一台裝置先存/.test(said) && went < 8000 && max > 30000 && max < 55000 && inCloud() === n0 + 2 && !pointer().appProperties.ndTurn,
            'a slower device may save first; an abandoned request is dropped: ' + JSON.stringify({held, kept, said, went, max, left: pointer().appProperties.ndTurn || ''}));
        await other.context.close();
    }
    // v47: editor window like the reading page, open at the clicked words, palette, tables (paste, merge, widths), phone layout.
    {
        await page.setViewportSize({width: 1280, height: 900});
        const long = Array.from({length: 60}, (_, i) => '<div>第' + (i + 1) + '行：<b>Warfarin</b> 抑制 <font color="#e02424">VKORC1</font> → 維生素 K 不能還原 → 凝血因子 II、VII、IX、X 不能活化；代謝由 CYP2C9 負責，R-form 由 CYP3A4、1A2</div>').join('');
        const make = (p, title, html) => p.evaluate(async ([title, html]) => {openAddModal(); await new Promise(r => setTimeout(r, 250)); document.getElementById('note-title-input').value = title; document.getElementById('modal-text').innerHTML = html; document.getElementById('noteModal').dispatchEvent(new Event('input', {bubbles: true})); await new Promise(r => setTimeout(r, 300)); closeModal(); await new Promise(r => setTimeout(r, 400)); const n = notesData.find(n => n.title === title); locateNote(n.id); return n.id;}, [title, html]);
        const id = await make(page, '長筆記47', long); await page.waitForTimeout(2000);
        const lineAt = (p, word, skip) => p.evaluate(([word, skip]) => {const w = document.createTreeWalker(document.getElementById('note-list'), NodeFilter.SHOW_TEXT); let n; while (n = w.nextNode()) if (n.data.startsWith(word)) {n.parentElement.scrollIntoView({block: 'center'}); const r = document.createRange(); r.setStart(n, skip); r.setEnd(n, skip + 1); const b = r.getBoundingClientRect(); return [b.x + 1, b.y + b.height / 2];}}, [word, skip]);
        const caret = p => p.evaluate(() => {const s = getSelection(), b = s.getRangeAt(0).getClientRects()[0]; return {text: s.anchorNode.textContent.slice(0, 5), offset: s.anchorOffset, y: b && Math.round(b.top + b.height / 2)};});
        const width = sel => page.evaluate(sel => {const t = [...document.querySelectorAll(sel)].find(t => /第1行/.test(t.textContent)), d = t.querySelector('div'); return [Math.round(d.getBoundingClientRect().width), Math.round(d.getBoundingClientRect().height)];}, sel);
        const reading = await width('#note-list .note-text'), spot = await lineAt(page, '第45行', 2); await page.waitForTimeout(250);
        await page.mouse.dblclick(...spot); await page.waitForTimeout(900); const at = await caret(page), editing = await width('#modal-text');
        const bar = () => page.evaluate(() => {const b = document.querySelector('.editor-toolbar').getBoundingClientRect(); return Math.round(b.top) + '/' + Math.round(b.height);}), before = await bar();
        await page.evaluate(() => {document.getElementById('modal-text').scrollTop = 99999;}); await page.waitForTimeout(200); const later = await bar();
        check(at.text === '第45行：' && at.offset === 2 && Math.abs(at.y - spot[1]) < 14, 'a double click opens the editor at the clicked words, at the same height: ' + JSON.stringify({clicked: Math.round(spot[1]), at}));
        check(Math.abs(reading[0] - editing[0]) <= 1 && reading[1] === editing[1] && before === later && Number(before.split('/')[1]) < 60, 'the editor wraps lines like the reading page; the toolbar is one row and stays put: ' + JSON.stringify({reading, editing, before, later}));
        // Palette with the mouse; Esc closes only the palette.
        await page.evaluate(() => {const n = document.querySelector('#modal-text div').firstChild, r = document.createRange(); r.setStart(n, 0); r.setEnd(n, 3); document.getElementById('modal-text').focus(); getSelection().removeAllRanges(); getSelection().addRange(r);});
        await page.click('[data-palette-open=textColor]'); await page.click('.editor-palette-swatch[data-colour="#2563eb"]'); const blue = await page.evaluate(() => document.querySelector('#modal-text div').innerHTML.slice(0, 40)); await page.keyboard.press('Escape');
        const after = await page.evaluate(() => [document.getElementById('editor-palette').hidden, document.getElementById('noteModal').classList.contains('active')]);
        check(/^<font color="#2563eb">第1行/.test(blue) && after[0] && after[1], 'colour palette for the mouse: a fixed colour is applied, Esc closes only the palette: ' + blue);

        /* ---------- tables ---------- */
        const reset = () => page.evaluate(() => {const e = document.getElementById('modal-text'); e.innerHTML = '<div>前面</div><div><br></div>'; e.focus(); getSelection().selectAllChildren(e.lastChild); getSelection().collapseToEnd(); rememberEditorSelection();});
        const paste = async (html, text) => {await reset(); await page.evaluate(([h, t]) => {const d = new DataTransfer(); d.setData('text/html', h); d.setData('text/plain', t); document.getElementById('modal-text').dispatchEvent(new ClipboardEvent('paste', {clipboardData: d, bubbles: true, cancelable: true}));}, [html, text]); await page.waitForTimeout(300); return page.evaluate(() => {const c = document.getElementById('modal-text').cloneNode(true), tools = c.querySelectorAll('.note-table-block .note-table-controls').length; c.querySelectorAll('.note-table-controls').forEach(e => e.remove()); return {tools, tables: c.querySelectorAll('table').length, order: c.innerText, html: c.innerHTML};});};
        const excel = await paste('<table border=0 style="border-collapse:collapse;width:200pt"><tr height=20><td width=64 style="width:48pt;font-size:12pt;font-family:新細明體;color:black">藥</td><td style="color:red;font-weight:700">途徑</td></tr><tr><td>A</td><td style="background:yellow">CYP2C9</td></tr></table>', '藥\t途徑\r\nA\tCYP2C9\r\n');
        const one = await paste('<table><tr><td style="font-size:12pt">單格</td></tr></table>', '單格');
        const answer = await paste('<p>以下是<strong>比較</strong>：</p><table><thead><tr><th>藥</th><th>途徑</th></tr></thead><tbody><tr><td>A</td><td>2C9</td></tr></tbody></table><p>結論</p>', 'x');
        check(excel.tools === 1 && !/font-family|48pt/.test(excel.html) && /color: red/.test(excel.html) && /background-color: yellow/.test(excel.html) && one.tables === 0 && /單格/.test(one.order)
            && answer.tools === 1 && /<th>藥<\/th>/.test(answer.html.replace(/ contenteditable="true"/g, '')) && answer.html.indexOf('比較') < answer.html.indexOf('<table') && answer.html.indexOf('結論') > answer.html.indexOf('</table'),
            'a table pasted from Excel or an AI answer is a table of this site; one Excel cell is just text: ' + JSON.stringify([excel.tools, one.tables, answer.tools]));
        const grid = () => page.evaluate(() => {const g = tableGrid(document.querySelector('#modal-text table')); return g.at.every(l => l.length === g.cols && Array.from(l).every(Boolean)) ? g.at.map(l => l.map(c => c.innerText.trim().replace(/\s+/g, '+') || '_').join(' ')).join(' / ') : 'BROKEN';});
        await reset(); await page.evaluate(() => {openTableCreateModal(); createTableFromModal();}); await page.waitForTimeout(300); await page.evaluate(() => document.querySelectorAll('#modal-text td').forEach((c, i) => {c.textContent = 'c' + i;}));
        const box = text => page.evaluate(t => {const b = [...document.querySelectorAll('#modal-text :is(td, th)')].find(c => c.textContent === t).getBoundingClientRect(); return {x: b.x + b.width / 2, y: b.y + b.height / 2, right: b.right, w: b.width};}, text);
        let a = await box('c0'); await page.mouse.click(a.x, a.y); await page.waitForTimeout(250); await page.click('[data-table-action=merge-cells]'); a = await box('c0'); const z = await box('c5');
        await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(z.x, z.y, {steps: 5}); await page.mouse.up(); await page.click('[data-table-action=merge-cells]'); await page.waitForTimeout(200); const merged = await grid();
        await page.keyboard.press('Control+z'); await page.waitForTimeout(250); const undone = await grid(); await page.keyboard.press('Control+y'); await page.waitForTimeout(250);
        const act = (text, action) => page.evaluate(([text, action]) => {const t = document.querySelector('#modal-text table'), c = [...t.querySelectorAll('td,th')].find(c => c.innerText.startsWith(text)); clearTableCellSelection(); setTableActiveCell(c); c.focus(); handleNoteTableAction(t.closest('[data-note-table]'), action);}, [text, action]);
        await act('c6', 'row-above'); await act('c2', 'col-left'); const grown = await grid(); await act('c0', 'split-cell'); const split = await grid();
        check(/c0\+c1\+c4\+c5 c0\+c1\+c4\+c5 c2 c3 \/ c0\+c1\+c4\+c5 c0\+c1\+c4\+c5 c6 c7$/.test(merged) && /c0 c1 c2 c3 \/ c4 c5 c6 c7$/.test(undone) && grown !== 'BROKEN' && split !== 'BROKEN' && /c0\+c1\+c4\+c5 _ _ c2/.test(split),
            'merge cells (all text kept), undo, add rows and columns around merged cells, split: ' + JSON.stringify({merged, grown, split}));
        const c2 = await box('c2'); await page.mouse.move(c2.right, c2.y); await page.waitForTimeout(80); await page.mouse.down(); await page.mouse.move(c2.right - 50, c2.y, {steps: 5}); await page.mouse.up(); await page.waitForTimeout(200); const slim = (await box('c2')).w;
        await page.evaluate(() => {document.getElementById('note-title-input').value = '欄寬47'; document.getElementById('noteModal').dispatchEvent(new Event('input', {bubbles: true})); closeModal();}); await page.waitForTimeout(900);
        const saved = await page.evaluate(() => {const n = notesData.find(n => n.title === '欄寬47'); locateNote(n.id); return {html: n.text, cols: (n.text.match(/<col style/g) || []).length};}); await page.waitForTimeout(1900);
        const shown = await page.evaluate(() => {const c = [...document.querySelectorAll('#note-list td')].find(c => c.textContent === 'c2'); return c.getBoundingClientRect().width / c.closest('table').offsetWidth;});
        check(c2.w - slim > 40 && saved.cols === 5 && !/controls-|table-active|contenteditable="true"/.test(saved.html) && Math.abs(shown - slim / 745) < .02, 'dragging a column border is saved and shown the same when reading: ' + JSON.stringify({from: Math.round(c2.w), to: Math.round(slim), shown: Math.round(shown * 745), cols: saved.cols}));

        /* ---------- phone ---------- */
        const phoneId = await make(page, '手機47', long); await page.waitForTimeout(3000);
        await page.waitForFunction(() => /同步完成/.test(document.getElementById('status-text')?.textContent || ''), null, {timeout: 60000}).catch(() => {});
        const phone = await page.context().browser().newContext({viewport: {width: 390, height: 760}, hasTouch: true, isMobile: true, serviceWorkers: 'block'}); await drive.install(phone); const P = await phone.newPage(); P.on('dialog', d => d.accept());
        await P.goto(page.url()); await P.evaluate(() => localStorage.setItem('nd-allow-write', '1')); await P.reload(); await signInAndWait(P); await P.waitForFunction(() => notesData.some(n => n.title === '手機47'), null, {timeout: 60000}); await P.waitForTimeout(1500);
        await P.evaluate(id => locateNote(id), phoneId); await P.waitForTimeout(2000);
        const touch = await phone.newCDPSession(P), finger = async (from, to) => {await touch.send('Input.dispatchTouchEvent', {type: 'touchStart', touchPoints: [{x: 200, y: from}]}); for (let i = 1; i <= 10; i++) {await touch.send('Input.dispatchTouchEvent', {type: 'touchMove', touchPoints: [{x: 200, y: from + (to - from) * i / 10}]}); await P.waitForTimeout(20);} await touch.send('Input.dispatchTouchEvent', {type: 'touchEnd', touchPoints: []}); await P.waitForTimeout(600);};
        const tucked = () => P.evaluate(() => document.body.classList.contains('note-top-tucked')), quiet = await tucked(); await finger(560, 260); const down = await tucked(); await finger(260, 420); const up = await tucked();
        const look = await P.evaluate(() => ({text: Math.round(document.querySelector('#note-list .note-text').getBoundingClientRect().width), page: document.documentElement.scrollWidth, table: [...document.querySelectorAll('#note-list .note-table-scroll')].every(s => s.scrollWidth <= s.clientWidth + 260)}));
        check(!quiet && down && !up && look.text >= 335 && look.page <= 390 && look.table, 'phone: notes use the full width; the top bar slides away with the finger and comes back: ' + JSON.stringify({quiet, down, up, ...look}));
        const tap = await lineAt(P, '第30行', 2); await P.waitForTimeout(400); await P.touchscreen.tap(...tap); await P.waitForTimeout(80); await P.touchscreen.tap(...tap); await P.waitForTimeout(900); const there = await caret(P);
        await P.setViewportSize({width: 390, height: 430}); await P.waitForTimeout(600);   // (the on-screen keyboard)
        const small = await P.evaluate(() => {const r = s => document.querySelector(s).getBoundingClientRect(), b = r('.editor-toolbar'), t = r('#modal-text'), c = getSelection().getRangeAt(0).getClientRects()[0]; return {buttons: [...document.querySelectorAll('.toolbar-row-main > *')].filter(e => e.offsetWidth).length, bottom: Math.round(b.bottom), text: Math.round(t.height), caret: c.top >= t.top - 1 && c.bottom <= t.bottom + 1, done: document.querySelector('#noteModal .btn-save').getBoundingClientRect().top < 60};});
        await P.tap('#editor-more-tools'); await P.waitForTimeout(200); const more = await P.evaluate(() => [...document.querySelectorAll('.toolbar-row-main > *')].filter(e => e.offsetWidth).length);
        check(there.text === '第30行：' && small.buttons === 8 && small.bottom === 430 && small.text > 250 && small.caret && small.done && more >= 20, 'phone: two taps open the editor at those words; the toolbar stays right above the keyboard: ' + JSON.stringify({there, small, more}));
        await phone.close(); await page.setViewportSize({width: 1100, height: 900});
        // Two devices: one changes the column widths, the other adds a column → still one table with everything.
        const joined = await page.evaluate(() => {const T = (rows, cols = '') => '<div class="note-table-block" data-note-table="1"><div class="note-table-scroll"><table>' + cols + '<tbody>' + rows.map(r => '<tr>' + r.map(c => '<td>' + c + '</td>').join('') + '</tr>').join('') + '</tbody></table></div></div>';
            const b = [['藥', '點'], ['A', 'x']], r = noteMerge.html(T(b), T([['藥', '點'], ['A改', 'x']], '<colgroup class="note-cols"><col style="width: 30%;"><col style="width: 70%;"></colgroup>'), T([['藥', '點', '加'], ['A', 'x', '甲']])), d = document.createElement('div'); d.innerHTML = r.html; return {clash: r.clash, tables: d.querySelectorAll('table').length, text: d.textContent, cols: d.querySelectorAll('col').length};});
        check(joined.tables === 1 && joined.text === '藥點加A改x甲' && !joined.clash && !joined.cols, 'one device sets column widths, another adds a column: one table with both: ' + JSON.stringify(joined));
    }
    await context.close();
} catch (error) {
    console.error('TEST ERROR', error); process.exitCode = 1;
} finally {
    console.log('problems:', problems.length ? problems : 'none');
    await browser.close(); server.close();
}

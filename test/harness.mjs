// Quick runner for one test snippet (faster than the whole e2e): node test/harness.mjs /tmp/snippet.js
// The snippet is the body of an async function that gets `page`, `check`, `drive`, `open(label)` (another device) and `signInAndWait(page)` (already signed in, backup imported).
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
const BASE = 'http://localhost:8766/pharmacy-notes/';
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.gz': 'application/gzip', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png'};
const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, BASE).pathname).replace(/^\/pharmacy-notes\//, '/');
    if (path.endsWith('/')) path += 'index.html';
    try {
        let body = await readFile(join(SITE, normalize(path)));
        if (path === '/js/config.js') body = Buffer.from(body.toString().replace(/clientId: '[^']*'/, "clientId: 'test-client.apps.googleusercontent.com'").replace(/imageProxyUrl: '[^']*'/, "imageProxyUrl: 'https://script.google.com/macros/s/TEST/exec'"));
        res.writeHead(200, {'content-type': types[extname(path)] || 'application/octet-stream'}); res.end(body);
    } catch (_) {res.writeHead(404); res.end('not found');}
}).listen(8766);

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
    await context.addInitScript(() => {try {sessionStorage.setItem('nd-page-size-next', JSON.stringify({size: 5, at: Date.now()}));} catch (_) {}});   // the site opens with 1 note per page; these tests look at 5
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
const check = (cond, message, detail = '') => {console.log((cond ? 'PASS ' : 'FAIL ') + message + (cond || !detail ? '' : ' — ' + detail)); if (!cond) process.exitCode = 1;};

try {
    let {context, page} = await open('m');
    await page.evaluate(() => localStorage.setItem('nd-allow-write', '1'));
    await page.reload(); await signInAndWait(page);
    await page.setInputFiles('#drive-file', backupPath);
    await page.waitForFunction(() => /JSON 已同步/.test(document.getElementById('drive-message')?.textContent || ''), null, {timeout: 120000});
    await page.waitForTimeout(1500);
    const script = (await import('node:fs/promises')).readFile(process.argv[2], 'utf8');
    await (new Function('page', 'check', 'drive', 'open', 'signInAndWait', 'return (async () => {' + await script + '})()'))(page, check, drive, open, signInAndWait);
    await context.close();
} catch (error) {console.error('TEST ERROR', error); process.exitCode = 1;}
finally {console.log('problems:', problems.filter(p => !/ERR_UNKNOWN_URL_SCHEME|ERR_TUNNEL|ERR_FAILED/.test(p))); await browser.close(); server.close();}

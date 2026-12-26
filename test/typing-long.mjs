// Typing in a LONG note, like his 生物藥劑 153 (12/2026): 60 000 characters, 410 摺疊區, 82 pictures, two <div>s of 20 000 characters each.
// typing-profile.mjs uses a note of 80 lines and did not show how it stuttered there. Run: node test/typing-long.mjs
//   IME=1 = 注音 (as he types) · SECS=20 · PORT=8790 · SITE=/another/copy/ (compare two versions in turns, the machine's speed changes)
// Aim: no long tasks at all (each one is a moment in which no key gets through); 注音 median is 10–15 ms above a short note's, that is
// Chrome itself (it counts through the whole text on every 注音 key; content-visibility would avoid it but Ctrl+A Ctrl+X then loses text: never use it in the editor).
import {createServer} from 'node:http';
import {readFile, writeFile} from 'node:fs/promises';
import {extname, join, normalize} from 'node:path';
import {createRequire} from 'node:module';
const SITE = process.env.SITE || new URL('..', import.meta.url).pathname, PORT = +(process.env.PORT || 8790), BASE = `http://localhost:${PORT}/pharmacy-notes/`;
const {createMockDrive} = await import(join(SITE, 'test/mock-drive.mjs')), require = createRequire(import.meta.url);
const {chromium} = require('/opt/npm-tools/node_modules/playwright'), sharp = require('/opt/npm-tools/node_modules/sharp');
const types = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.gz': 'application/gzip', '.json': 'application/json'};
const server = createServer(async (req, res) => {
    let path = decodeURIComponent(new URL(req.url, BASE).pathname).replace(/^\/pharmacy-notes\//, '/'); if (path.endsWith('/')) path += 'index.html';
    try {let body = await readFile(join(SITE, normalize(path))); if (path === '/js/config.js') body = Buffer.from(body.toString().replace(/clientId: '[^']*'/, "clientId: 'test'")); res.writeHead(200, {'content-type': types[extname(path)] || 'application/octet-stream'}); res.end(body);} catch (_) {res.writeHead(404); res.end();}
}).listen(PORT);

/* ---------- the note ---------- */
const pictures = []; for (let i = 0; i < 82; i++) pictures.push('data:image/png;base64,' + (await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="700" height="400"><rect width="100%" height="100%" fill="hsl(${i * 37},60%,60%)"/><text x="20" y="200" font-size="60" fill="#fff">img ${i}</text></svg>`)).png().toBuffer()).toString('base64'));
const T = (k, n) => ('藥物經肝臟代謝後清除率與血流量、游離分率及內在清除率有關，這是第' + k + '段的說明文字；當萃取率高時清除率接近肝血流量，反之則受蛋白結合影響。').repeat(4).slice(0, n);
const picture = () => pictures.length ? `<div><img src="${pictures.shift()}"></div>` : '';
const fold = k => `<details><summary>原題｜1${k % 14}-${1 + k % 2} 第 ${k} 題</summary><div>${T(k, 120)}</div><div>(A) ${T(k + 1, 12)}</div><div>(B) ${T(k + 2, 12)}</div><div>(C) ${T(k + 3, 12)}</div><div>(D) ${T(k + 4, 12)}</div>${k % 4 ? '' : picture()}<details><summary>看答案</summary><div>答案 (C)</div><div><b>${T(k, 8)}</b>${T(k, 30)}</div></details></details>`;
let k = 0; const part = n => {let html = '', length = 0; while (length < n) {k++; let b = k % 9 === 0 ? `<ul><li>${T(k, 40)}<ul><li>${T(k, 30)}</li><li>${T(k + 1, 30)}</li></ul></li><li>${T(k, 40)}</li></ul>` : k % 2 ? `<div><b>${T(k, 10)}</b>${T(k, 60)}<span style="color:#dc2626">${T(k, 20)}</span></div><div><br></div>` : fold(k); if (k % 11 === 0) b += picture(); html += b; length += b.replace(/<[^>]+>/g, '').length;} return html;};
const table = () => `<div class="note-table-block"><table class="note-table" data-note-table="1"><tbody>${Array.from({length: 6}, (_, r) => '<tr>' + Array.from({length: 3}, (_, c) => `<td>${T(r * c, 22)}</td>`).join('') + '</tr>').join('')}</tbody></table></div>`;
const text = Array.from({length: 60}, (_, j) => (j % 10 ? '' : `<h2>第 ${j / 10 + 1} 章　${T(j, 12)}</h2>`) + (j % 9 === 4 ? table() : '') + part(250) + (j === 30 ? `<div>${part(21500)}</div>` : j === 45 ? `<div>${part(19500)}</div>` : '')).join('');
const others = Array.from({length: 160}, (_, i) => ({id: 'f' + i, title: '', text: Array.from({length: i % 20 ? 30 : 400}, (_, j) => `<p>筆記 ${i} 第 ${j} 行：<b>藥物</b> 的作用機轉與副作用，<span style="color:#2563eb">藍字重點</span>。</p>`).join(''), categoryIds: [], createdAt: '2025-01-02T00:00:00Z'}));
const file = `/tmp/typing-long-${PORT}.json`; await writeFile(file, JSON.stringify({notes: [{id: 'big', title: '', text, categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}, ...others]}));

const drive = createMockDrive(); drive.add({name: '藥學筆記雲端工作台', mimeType: 'application/vnd.google-apps.folder'});
const browser = await chromium.launch(), context = await browser.newContext({viewport: {width: 1200, height: 1000}}); await drive.install(context);
const page = await context.newPage(); page.on('dialog', d => d.accept()); page.on('pageerror', e => console.log('PAGE ERROR', e.message));
await page.goto(BASE + '?book=pharmacology'); await page.click('#site-gate-button');
await page.waitForFunction(() => window.noteDriveStartupComplete === true && noteDriveCloud.state().loaded, null, {timeout: 60000});
await page.setInputFiles('#drive-file', file); await page.waitForFunction(() => /JSON 已同步/.test(document.getElementById('drive-message')?.textContent || ''), null, {timeout: 240000}); await page.waitForTimeout(4000);
const cdp = await context.newCDPSession(page);
await page.evaluate(() => openEditModal('big')); await page.waitForTimeout(4000);
await page.evaluate(() => {
    const lines = [...document.querySelectorAll('#modal-text div')].filter(d => !d.closest('.note-fold,table') && !d.querySelector('div,ul,img') && d.textContent.length > 20), line = lines[lines.length >> 1];
    line.scrollIntoView({block: 'center'}); document.getElementById('modal-text').focus(); const node = document.createTreeWalker(line, 4).nextNode(); getSelection().collapse(node, node.length);
    window.__long = []; new PerformanceObserver(list => list.getEntries().forEach(e => window.__long.push(Math.round(e.duration)))).observe({entryTypes: ['longtask']});
});

/* ---------- typing, with a pause of 1.6 s now and then (that is when it saves) ---------- */
const lag = [], end = Date.now() + 1000 * (process.env.SECS || 20), frame = () => page.evaluate(() => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)))); let n = 0;
const words = [['ㄧ', 'ㄧㄠ', 'ㄧㄠˋ', '藥'], ['ㄨ', 'ㄨˋ', '物'], ['ㄗ', 'ㄗㄨ', 'ㄗㄨㄛ', 'ㄗㄨㄛˋ', '作'], ['ㄩ', 'ㄩㄥ', 'ㄩㄥˋ', '用']];
const press = async key => {const t = Date.now(); await key(); await frame(); lag.push(Date.now() - t); await page.waitForTimeout(80);};
while (Date.now() < end) {
    if (process.env.IME) {const word = words[n % 4]; for (const [i, t] of word.entries()) await press(() => i < word.length - 1 ? cdp.send('Input.imeSetComposition', {text: t, selectionStart: t.length, selectionEnd: t.length}) : cdp.send('Input.insertText', {text: t}));}
    else await press(() => n % 60 === 59 ? page.keyboard.press('Enter') : n % 25 === 24 ? page.keyboard.press('Backspace') : page.keyboard.type('abcdefghij'[n % 10]));
    if (++n % 15 === 0) await page.waitForTimeout(1600);
}
lag.sort((a, b) => a - b); const at = p => lag[Math.min(lag.length - 1, Math.floor(lag.length * p))], long = await page.evaluate(() => window.__long);
console.log(`${process.env.IME ? '注音' : 'letters'}: ${lag.length} keys, echo ms: median ${at(.5)} p95 ${at(.95)} max ${at(1)}; long tasks: ${long.length} ${JSON.stringify(long)}`);
await browser.close(); server.close();

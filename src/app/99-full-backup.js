/* 下載五科完整備份 (v65): one ZIP file with every subject, every note, every picture. Made in this browser, nothing is written to Drive.
 *
 *   先看我.txt                 what this is, how to restore
 *   藥理藥化.html …            the notes, readable without this site and without the internet
 *   img/<checksum>.jpg …       the pictures exactly as they are in Drive (each one only once)
 *   data/<book>.json           everything the site needs to put the subject back (also trash, versions, history, tags)
 *   style/…                    how the readable pages look
 *
 * Restoring: 設定 → 匯入完整備份, choose the ZIP; the subject that is open takes its own part out of it. Notes that are still there and
 * the same stay untouched, others are added (importDriveData, same rules as the old JSON backups).
 */
const noteFullBackup = (() => {
    'use strict';
    const FORMAT = 'pharmacy-notes-full-backup', LAST = 'nd-full-backup-at', PARALLEL = 14;   // small files: the waiting is what takes the time
    const $ = id => document.getElementById(id), enc = new TextEncoder(), TOKEN = /note-local-asset:([a-zA-Z0-9-]+)/g;
    const SYSTEM = new Set([HISTORY_SYSTEM_ID, CATEGORY_SYSTEM_ID, DRAW_LOG_SYSTEM_ID]);
    const isNote = record => record && !SYSTEM.has(record.id) && !isRecoveryCarrier(record) && !String(record._type || '').startsWith('system-');
    const day = (date = new Date()) => new Date(date.getTime() + 8 * 3600000).toISOString().slice(0, 10);
    const stopped = () => Object.assign(new Error('已停止，沒有下載備份。'), {code: 'CANCELLED'});

    /* ---------- ZIP: writing ---------- */
    let crcTable = null;
    function crc32(bytes) {
        if (!crcTable) {crcTable = new Uint32Array(256); for (let n = 0; n < 256; n++) {let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ c >>> 1 : c >>> 1; crcTable[n] = c >>> 0;}}
        let c = 0xffffffff; for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ c >>> 8;
        return (c ^ 0xffffffff) >>> 0;
    }
    function zipWriter() {
        const parts = [], entries = [], now = new Date(); let offset = 0;
        const time = now.getHours() << 11 | now.getMinutes() << 5 | now.getSeconds() >> 1, date = now.getFullYear() - 1980 << 9 | now.getMonth() + 1 << 5 | now.getDate();
        function header(entry, central) {
            const name = enc.encode(entry.name), view = new DataView(new ArrayBuffer(central ? 46 : 30)); let at = 0;
            const u16 = v => {view.setUint16(at, v, true); at += 2;}, u32 = v => {view.setUint32(at, v, true); at += 4;};
            u32(central ? 0x02014b50 : 0x04034b50); if (central) u16(20); u16(20); u16(0x0800); u16(entry.method); u16(time); u16(date); u32(entry.crc); u32(entry.packed); u32(entry.size); u16(name.length); u16(0);
            if (central) {u16(0); u16(0); u16(0); u32(0); u32(entry.offset);}
            return [new Uint8Array(view.buffer), name];
        }
        /* Pictures are compressed already: stored as they are. Text is packed. */
        async function add(name, data, pack = false) {
            const blob = data instanceof Blob ? data : new Blob([data]), crc = crc32(new Uint8Array(await blob.arrayBuffer()));
            const body = pack && typeof CompressionStream !== 'undefined' ? await new Response(blob.stream().pipeThrough(new CompressionStream('deflate-raw'))).blob() : blob;
            const entry = {name, method: body === blob ? 0 : 8, crc, size: blob.size, packed: body.size, offset}, head = header(entry, false);
            parts.push(...head, body); offset += head[0].length + head[1].length + body.size; entries.push(entry);
            if (offset > 4e9 || entries.length > 65000) throw new Error('備份超過 4 GB，沒有辦法做成一個檔案。');
        }
        function finish() {
            const start = offset; for (const entry of entries) {const head = header(entry, true); parts.push(...head); offset += head[0].length + head[1].length;}
            const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, offset - start, true); end.setUint32(16, start, true);
            parts.push(new Uint8Array(end.buffer)); return new Blob(parts, {type: 'application/zip'});
        }
        return {add, finish};
    }
    /* ---------- ZIP: reading (only the parts that are asked for) ---------- */
    const isZip = async file => {const b = new Uint8Array(await file.slice(0, 4).arrayBuffer()); return b[0] === 0x50 && b[1] === 0x4b && b[2] === 3 && b[3] === 4;};
    async function zipReader(file) {
        const broken = () => new Error('這個備份檔不完整（可能沒有下載完），沒有匯入任何東西。');
        const tail = new Uint8Array(await file.slice(Math.max(0, file.size - 66000)).arrayBuffer()), view = new DataView(tail.buffer); let at = tail.length - 22;
        while (at >= 0 && view.getUint32(at, true) !== 0x06054b50) at--;
        if (at < 0) throw broken();
        const size = view.getUint32(at + 12, true), start = view.getUint32(at + 16, true), list = new DataView(await file.slice(start, start + size).arrayBuffer()), files = new Map(), dec = new TextDecoder();
        for (let i = 0; i + 46 <= list.byteLength;) {
            if (list.getUint32(i, true) !== 0x02014b50) throw broken();
            const names = list.getUint16(i + 28, true), more = list.getUint16(i + 30, true) + list.getUint16(i + 32, true);
            files.set(dec.decode(new Uint8Array(list.buffer, i + 46, names)), {method: list.getUint16(i + 10, true), packed: list.getUint32(i + 20, true), offset: list.getUint32(i + 42, true)}); i += 46 + names + more;
        }
        async function get(name) {
            const entry = files.get(name); if (!entry) return null;
            const head = new DataView(await file.slice(entry.offset, entry.offset + 30).arrayBuffer()); if (head.byteLength < 30 || head.getUint32(0, true) !== 0x04034b50) throw broken();
            const from = entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true), body = file.slice(from, from + entry.packed);
            return entry.method === 8 ? new Response(body.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob() : body;
        }
        return {get, names: [...files.keys()]};
    }

    /* ---------- one subject ---------- */
    async function readBook(book) {
        const answer = await noteDriveServer.call({action: 'read', book: book.id, skipPreviews: true}); if (!answer.success) throw new Error(answer.error);
        const pages = new Array(answer.head.pages.length); for (const item of answer.pages) pages[item.index] = await noteDriveCloud.readPage(item);
        if (pages.includes(undefined) || [...pages.keys()].some(i => !pages[i])) throw new Error('「' + book.title + '」的文字沒有讀完整。');
        const records = pages.flatMap(p => p.records), index = Object.assign({}, ...pages.map(p => p.assets)), pictures = {};
        if (records.length !== (answer.head.count || 0)) throw new Error('「' + book.title + '」的筆記數量不對。');
        for (const [, id] of JSON.stringify(records).matchAll(TOKEN)) {if (!index[id]) throw new Error('「' + book.title + '」有圖片找不到檔案。'); const {preview, ...d} = index[id]; pictures[id] = d;}
        return {book, revision: answer.head.revision, records, pictures};
    }
    const EXT = {'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/svg+xml': 'svg', 'image/avif': 'avif', 'image/bmp': 'bmp', 'image/heic': 'heic', 'application/json': 'json', 'text/plain': 'txt'};
    const nameOf = file => 'img/' + file.key.slice(0, 32) + '.' + (EXT[file.mime] || 'bin');
    async function parallel(items, fn, limit) {let i = 0; await Promise.all(Array.from({length: Math.min(limit, items.length)}, async () => {while (i < items.length) await fn(items[i++]);}));}

    /* ---------- the readable page of a subject ---------- */
    const PAGE_CSS = `body{max-width:900px;margin:0 auto;padding:20px 16px 80px;background:#f4f6f5}h1{margin:8px 0;font-size:24px;color:#1f5c45}.lead{color:#64748b;font-size:14px}
.toc{margin:14px 0 22px;padding:10px 16px;border:1px solid #d5e3db;border-radius:12px;background:#fff}.toc summary{cursor:pointer;color:#1f5c45;font-weight:600}.toc a{display:block;padding:3px 0;color:#2c6741;text-decoration:none}
.one{margin:0 0 16px;padding:16px 20px;border:1px solid #dce8e1;border-radius:14px;background:#fff;content-visibility:auto;contain-intrinsic-size:auto 600px}.one h2{margin:0 0 8px;padding-bottom:8px;border-bottom:1px solid #eef3f0;font-size:19px;color:#1e2a5a}.one h2 span{margin-right:8px;color:#2c6741}
.tags{margin:0 0 8px;color:#5b7a69;font-size:13px}.one img{max-width:100%;height:auto}.one table{border-collapse:collapse;max-width:100%}.one td,.one th{padding:6px 9px;border:1px solid #d6e0ea;vertical-align:top}`;
    async function pageOf(data, view, math) {
        const {book, records} = data, notes = records.filter(isNote), names = new Map((records.find(r => r.id === CATEGORY_SYSTEM_ID)?.records || []).map(c => [c.id, c.name])), out = [], list = [];
        for (const [i, note] of notes.entries()) {
            const box = document.createElement('template'); box.innerHTML = sanitizeNoteHtml(note.text || '');
            for (const img of box.content.querySelectorAll('img')) {
                const id = /^note-local-asset:(.+)$/.exec(img.getAttribute('src') || '')?.[1]; if (id) img.setAttribute('src', view(id));
                for (const a of [...img.attributes]) if (/^data-/.test(a.name)) img.removeAttribute(a.name);
                img.setAttribute('loading', 'lazy');
            }
            for (const host of box.content.querySelectorAll('[data-note-math]')) {
                const block = host.getAttribute('data-note-math') === 'block';
                try {if (math) host.innerHTML = window.katex.renderToString(host.textContent, {displayMode: block, throwOnError: false, strict: 'ignore', trust: false, output: 'mathml', maxExpand: 500});} catch (_) {}
            }
            const title = (note.title || '').trim(), label = title || notePlainText(note.text || '').slice(0, 40) || '（只有圖片）', tags = (note.categoryIds || []).map(id => names.get(id)).filter(Boolean);
            const loose = [...(Array.isArray(note.images) ? note.images : []), note.image].filter(Boolean).map(src => {const id = /^note-local-asset:(.+)$/.exec(src)?.[1]; return '<p><img loading="lazy" src="' + escapeAttribute(id ? view(id) : src) + '"></p>';}).join('');
            list.push('<a href="#n' + (i + 1) + '">' + (i + 1) + '. ' + escapeHtml(label) + '</a>');
            out.push('<article class="one" id="n' + (i + 1) + '"><h2><span>' + (i + 1) + '.' + (note.starred || note.isStarred ? ' ★' : '') + '</span>' + escapeHtml(title) + '</h2>' + (tags.length ? '<p class="tags">分類：' + escapeHtml(tags.join('、')) + '</p>' : '') + '<div class="note-text">' + box.innerHTML + loose + '</div></article>');
            if (i % 20 === 19) await new Promise(r => setTimeout(r, 0));
        }
        return '<!DOCTYPE html>\n<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="script-src \'none\'; object-src \'none\'"><title>' + escapeHtml(book.title) + '（備份 ' + day() + '）</title><link rel="stylesheet" href="style/app.css"><link rel="stylesheet" href="style/theme.css"><style>' + PAGE_CSS + '</style></head><body><h1>' + escapeHtml(book.title) + '</h1><p class="lead">' + day() + ' 的備份，' + notes.length + ' 則。這個檔案只能看；要放回網站，請匯入整個 ZIP。</p><details class="toc"><summary>全部標題</summary>' + list.join('') + '</details>\n' + out.join('\n') + '</body></html>';
    }

    /* ---------- making the file ---------- */
    async function build({books = noteDriveBoot.books, signal, progress = () => {}, accept = () => false} = {}) {
        const check = () => {if (signal?.aborted) throw stopped();}, zip = zipWriter(), all = [], files = new Map(), got = new Map(), missing = new Map();   // got: what was read (the ZIP holds it anyway), so nothing is read twice
        for (const book of books) {check(); progress('正在讀取文字：' + book.title + '…'); all.push(await readBook(book));}
        const attempt = async (fn, label) => {
            for (let i = 0; ; i++) {check(); try {return await fn();} catch (error) {check(); if (i >= 2 || error.code === 'CHECKSUM') {throw Object.assign(error, {label});} await new Promise(r => setTimeout(r, 1500 * (i + 1)));}}
        };
        const wanted = new Map(); for (const {pictures} of all) for (const d of Object.values(pictures)) wanted.set(d.file.key, d);
        const total = [...wanted.values()].reduce((n, d) => n + d.file.bytes, 0), mb = n => (n / 1e6).toFixed(n < 1e7 ? 1 : 0); let done = 0, bytes = 0, lost = 0;
        /* One file from Drive into the ZIP (each only once); marked pictures name the pictures they are made of. */
        async function store(file) {
            if (!files.has(file.key)) files.set(file.key, (async () => {
                const blob = await attempt(() => noteDriveCloud.plainFile(file)); check(); got.set(file.key, blob); await zip.add(nameOf(file), blob, !/^image\/(?!svg|bmp)/.test(file.mime)); return blob.size;
            })());
            return files.get(file.key);
        }
        async function sources(d) {
            if (d.kind !== 'svg-template' && d.kind !== 'json-source') return;
            const body = JSON.parse(await got.get(d.file.key).text());
            for (const inner of d.kind === 'svg-template' ? body.sources : [body.source.noteDriveSource]) {await store(inner.file); await sources(inner);}
        }
        // One at a time into the ZIP: the writer keeps the order and the positions.
        let queue = Promise.resolve(); const add = zip.add; zip.add = (...args) => {const job = queue.then(() => add(...args)); queue = job.catch(() => {}); return job;};
        await parallel([...wanted.values()], async d => {
            check();
            try {await store(d.file); await sources(d); bytes += d.file.bytes;}
            catch (error) {if (error.code === 'CANCELLED') throw error; missing.set(d.file.key, error); if (++lost > 8 || navigator.onLine === false) throw new Error('網路不穩，圖片沒有讀完整。請再按一次（已經讀過的要重新讀）。');}
            done++; if (done % 5 === 0 || done === wanted.size) progress('正在讀取圖片：' + done + '／' + wanted.size + '（' + mb(bytes) + '／' + mb(total) + ' MB）');
        }, PARALLEL);
        const gone = all.flatMap(({book, records, pictures}) => records.filter(isNote).map((note, i) => ({book, note, i, n: [...JSON.stringify(note).matchAll(TOKEN)].filter(([, id]) => missing.has(pictures[id].file.key)).length})).filter(x => x.n));
        const goneText = gone.map(x => x.book.title + ' 第 ' + (x.i + 1) + ' 則' + (x.note.title ? '「' + x.note.title + '」' : '') + '：' + x.n + ' 張');
        if (missing.size && !await accept(missing.size, goneText)) throw new Error('有 ' + missing.size + ' 張圖片讀不到，沒有下載缺圖的備份。');
        check(); progress('正在整理成一個檔案…');
        let math = false; if (all.some(({records}) => JSON.stringify(records).includes('data-note-math'))) try {await noteMath.load(); math = !!window.katex;} catch (_) {}
        for (const data of all) {
            check(); progress('正在整理成一個檔案：' + data.book.title + '…'); const shown = {};   // marked pictures: drawn together into one file that any program can open
            for (const [id, d] of Object.entries(data.pictures)) {
                shown[id] = nameOf(d.file); if (d.kind === 'data-url' || missing.has(d.file.key)) continue;
                const value = await noteDriveCloud.decodeFrom(d, async file => got.get(file.key) || noteDriveCloud.plainFile(file)).catch(() => ''); if (!/^data:image\//.test(value)) continue;
                const name = 'img/' + d.valueHash.slice(0, 32) + '.svg'; if (!files.has(name)) {files.set(name, 1); await zip.add(name, await (await fetch(value)).blob(), true);} shown[id] = name; check();
            }
            await zip.add(data.book.title.replace(/[\\/:*?"<>|]/g, '_') + '.html', await pageOf(data, id => shown[id] || '', math), true);
            await zip.add('data/' + data.book.id + '.json', JSON.stringify({format: FORMAT, schema: 1, book: data.book.id, title: data.book.title, revision: data.revision, exportedAt: new Date().toISOString(), pictures: data.pictures, records: data.records}), true);
        }
        for (const css of ['app.css', 'theme.css']) {const answer = await fetch('css/' + css + '?v=' + encodeURIComponent(window.NOTE_SITE_CONFIG.release)).catch(() => null); if (answer?.ok) await zip.add('style/' + css, await answer.blob(), true);}
        const counts = all.map(({book, records}) => book.title + '：' + records.filter(isNote).length + ' 則');
        await zip.add('先看我.txt', '\ufeff' + ['藥學筆記雲端 完整備份　' + new Date().toLocaleString('zh-TW'), '', ...counts, '圖片：' + (wanted.size - missing.size) + ' 張', '',
            '【想看筆記】先把整個 ZIP「解壓縮全部」，再點兩下想看的科目（例如 藥理藥化.html）。不用網路，也不用登入。',
            '【想放回網站】在筆記網站切到那一科 → 右上角齒輪（設定）→「匯入完整備份」→ 選這個 ZIP（不用先解壓縮）。', '　現在還在、內容一樣的筆記不會變；不見的會補回來；內容不同的會另外多一則副本。五科要各做一次。', '【沒有包含】購物紀錄、題目暫存區、備忘錄。',
            ...(goneText.length ? ['', '【讀不到的圖片】', ...goneText] : [])].join('\r\n'), true);
        check(); return {blob: zip.finish(), notes: all.reduce((n, x) => n + x.records.filter(isNote).length, 0), pictures: wanted.size - missing.size, missing: missing.size};
    }

    /* ---------- putting a subject back ---------- */
    async function read(file, bookId, signal) {
        const zip = await zipReader(file), part = await zip.get('data/' + bookId + '.json'), title = noteDriveBoot.books.find(b => b.id === bookId)?.title || '';
        if (!part) throw new Error('這個 ZIP 裡沒有「' + title + '」的備份。');
        const data = JSON.parse(await part.text()); if (data?.format !== FORMAT || data.schema !== 1 || data.book !== bookId || !Array.isArray(data.records)) throw new Error('備份檔的格式不對，沒有匯入任何東西。');
        const get = async d => {const blob = await zip.get(nameOf(d)); if (!blob) throw new Error('備份裡缺了一張圖片'); const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', await blob.arrayBuffer())); if ([...bytes].map(v => v.toString(16).padStart(2, '0')).join('') !== d.key) throw new Error('備份裡有一張圖片壞掉了'); return new Blob([blob], {type: d.mime});};
        const values = new Map(), entries = Object.entries(data.pictures);
        await parallel(entries, async ([id, d]) => {
            noteDriveCheckSignal(signal);
            values.set(id, await noteDriveCloud.decodeFrom(d, get).catch(async error => {try {return await noteDriveCloud.ensureAsset(id);} catch (_) {throw new Error(error.message + '，沒有匯入任何東西。');}}));
        }, 4);
        const plain = value => {const id = typeof value === 'string' && /^note-local-asset:(.+)$/.exec(value)?.[1]; return id ? values.get(id) : value;};
        const fill = record => {
            if (isRecoveryCarrier(record)) return {...record, record: {...record.record, ...(record.record.snapshot ? {snapshot: fill(record.record.snapshot)} : {})}};
            const n = {...record}; if (n.text) n.text = n.text.replace(TOKEN, (_, id) => escapeAttribute(values.get(id)));
            if (Array.isArray(n.images)) n.images = n.images.map(plain); if (n.image) n.image = plain(n.image);
            if (n.galleryImageEdits) n.galleryImageEdits = Object.fromEntries(Object.entries(n.galleryImageEdits).map(([k, v]) => [k, typeof v === 'string' ? JSON.parse(plain(v)) : v]));
            return n;
        };
        return {notes: data.records.map(fill), exportedAt: data.exportedAt};
    }

    /* ---------- the button (設定, and 紀錄與還原 → 每週備份) ---------- */
    let running = null;
    const say = text => {const el = $('drive-full-backup-text'); if (el) {el.textContent = text; el.hidden = !text;} const other = $('full-backup-status'); if (other) other.textContent = text;};
    const buttons = text => {for (const id of ['drive-full-backup', 'backup-full']) if ($(id)) $(id).textContent = text;};
    const lastText = () => {let at = ''; try {at = localStorage.getItem(LAST) || '';} catch (_) {} return at ? '上次在這台下載完整備份：' + new Date(at).toLocaleDateString('zh-TW') : '';};
    async function run() {
        if (running) {running.abort(); return;}
        const control = running = new AbortController(); buttons('停止下載備份');
        try {
            say('正在確認筆記都存好了…'); await notePersistence.flush();
            if (notePersistence.hasUnsavedChanges()) throw new Error('還有修改沒存到雲端，等雲朵變綠再按一次。');
            const result = await build({signal: control.signal, progress: text => say(text + '　可以繼續看筆記，不要關掉這一頁。'),
                accept: (n, list) => confirm('有 ' + n + ' 張圖片讀不到：\n\n' + list.slice(0, 8).join('\n') + (list.length > 8 ? '\n…' : '') + '\n\n要先下載其他的嗎？（按「取消」就不下載）')});
            const url = URL.createObjectURL(result.blob), a = document.createElement('a'); a.href = url; a.download = '藥學筆記完整備份-' + day() + '.zip'; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 120000);
            try {localStorage.setItem(LAST, new Date().toISOString());} catch (_) {}
            const text = '完整備份好了：' + result.notes + ' 則、' + result.pictures + ' 張圖片，' + (result.blob.size / 1e6).toFixed(0) + ' MB，在「下載」資料夾。' + (result.missing ? '（缺 ' + result.missing + ' 張，寫在「先看我.txt」）' : '');
            say(text); showPreviewModeToast(text);
        } catch (error) {say(error.code === 'CANCELLED' ? error.message : '備份沒有完成：' + error.message);}
        finally {running = null; buttons('下載五科完整備份');}
    }
    function start() {$('drive-full-backup')?.addEventListener('click', () => void run()); say(lastText());}
    return {start, run, build, read, isZip};
})();
function noteFullBackupRun() {void noteFullBackup.run();}
noteFullBackup.start();

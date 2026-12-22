/* 題目暫存區 — the part shared by ask.html (quick save, also before signing in) and the notes app
 * (src/app/99-ask-inbox.js): cleaning answers, the waiting line on this device, sending it to Drive, the paste form.
 * An item = {v, id, from: 'google-ai' | 'paste', url, title, savedAt, turns: [{q, images: [{src, w, h, file?}], a}]}
 *   q = the question (plain text), a = the AI's answer (clean HTML), src = the picture itself or a smaller copy of it,
 *   file = Drive id of the original when src is the smaller copy.
 * Pictures dropped in from the iPhone's photo album have no such file: the window builds the same shape from the pictures
 * themselves (photoItem in 99-ask-inbox.js, from: 'photos').
 */
window.NoteAskBox = (() => {
    'use strict';
    const SMALL = 400000;   // pictures up to this size stay inside the item as they are
    const uid = () => Date.now().toString(36) + '-' + (crypto.randomUUID?.() || Math.random().toString(36).slice(2, 12)).slice(0, 8);

    /* ---------- this device (IndexedDB nd-ask) ---------- */
    const store = (() => {
        let job = null;
        const open = () => job ||= new Promise((resolve, reject) => {
            const request = indexedDB.open('nd-ask', 1);
            request.onupgradeneeded = () => ['outbox', 'items', 'draft'].forEach(name => request.result.createObjectStore(name));
            request.onsuccess = () => {request.result.onversionchange = () => {request.result.close(); job = null;}; resolve(request.result);};
            request.onerror = request.onblocked = () => {job = null; reject(new Error('這台裝置不能暫存資料（無痕模式？）。'));};
        });
        const run = async (name, mode, fn) => {
            const db = await open();
            return new Promise((resolve, reject) => {
                const tx = db.transaction(name, mode), request = fn(tx.objectStore(name));
                tx.oncomplete = () => resolve(request?.result); tx.onerror = tx.onabort = () => reject(tx.error || new Error('這台裝置的空間不夠，沒有存起來。'));
            });
        };
        return {
            get: (name, key) => run(name, 'readonly', s => s.get(key)),
            all: name => run(name, 'readonly', s => s.getAll()),
            keys: name => run(name, 'readonly', s => s.getAllKeys()),
            put: (name, key, value) => run(name, 'readwrite', s => s.put(value, key)),
            remove: (name, key) => run(name, 'readwrite', s => s.delete(key))
        };
    })();

    /* ---------- answers: only plain structure is kept, no colours, sizes or links from the other page ---------- */
    const RENAME = {strong: 'b', em: 'i', strike: 's', del: 's', h1: 'h4', h2: 'h4', h3: 'h4', h5: 'h4', h6: 'h4', center: 'div', section: 'div', article: 'div', main: 'div', dd: 'div', dt: 'div', figure: 'div', figcaption: 'div'};
    const KEEP = new Set('p div br hr h4 ul ol li table tbody tr th td b i u s sub sup code pre blockquote'.split(' '));
    const DROP = 'script,style,svg,template,noscript,iframe,object,embed,form,input,textarea,select,button,[role="button"],[aria-hidden="true"],[hidden],img,picture,video,audio,canvas,link,meta,title';
    function clean(html) {
        const doc = new DOMParser().parseFromString(String(html || '').replace(/<!--(?:Start|End)Fragment-->/g, ''), 'text/html');
        const root = doc.body;
        root.querySelectorAll('[data-note-math]').forEach(host => {
            const span = doc.createElement('span'); span.setAttribute('data-note-math', host.getAttribute('data-note-math') === 'block' ? 'block' : 'inline');
            span.textContent = host.textContent; host.replaceWith(span);
        });
        root.querySelectorAll(DROP).forEach(n => n.remove());
        for (const el of [...root.querySelectorAll('*')]) {
            if (el.hasAttribute('data-note-math')) continue;
            if (/^(none)$/.test(el.style?.display || '')) {el.remove(); continue;}
            const tag = RENAME[el.localName] || el.localName;
            if (!KEEP.has(tag) || el.namespaceURI !== 'http://www.w3.org/1999/xhtml') {
                // Bold and italic given as a style keep their meaning.
                const bold = /^(bold|[6-9]00)$/.test(el.style?.fontWeight || ''), italic = el.style?.fontStyle === 'italic';
                if ((bold || italic) && el.textContent.trim() && !el.querySelector('div,p,ul,ol,table')) {const made = doc.createElement(bold ? 'b' : 'i'); made.append(...el.childNodes); el.replaceWith(made);}
                else el.replaceWith(...el.childNodes);
                continue;
            }
            const made = tag === el.localName ? el : doc.createElement(tag);
            const span = Number(el.getAttribute('colspan')), rows = Number(el.getAttribute('rowspan')), start = Number(el.getAttribute('start'));
            if (made !== el) {made.append(...el.childNodes); el.replaceWith(made);}
            for (const a of [...made.attributes]) made.removeAttribute(a.name);
            if (/^t[hd]$/.test(tag)) {if (span > 1 && span < 100) made.setAttribute('colspan', span); if (rows > 1 && rows < 1000) made.setAttribute('rowspan', rows);}
            if (tag === 'ol' && start > 1) made.setAttribute('start', start);
        }
        root.querySelectorAll('p,div,h4,li,b,i').forEach(el => {if (!el.childNodes.length) el.remove();});
        return root.innerHTML.trim();
    }
    const escape = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const plainAnswer = text => String(text || '').replace(/\r\n?/g, '\n').trim().split('\n').map(line => line.trim() ? '<p>' + escape(line) + '</p>' : '').join('');
    const textOf = html => {const doc = new DOMParser().parseFromString(String(html || '').replace(/<(\/p|\/li|\/h4|\/td|\/th|\/div|br)>/g, '<$1> '), 'text/html'); return doc.body.textContent.replace(/\s+/g, ' ').trim();};

    /* The same conversation has the same key on the computer and on the phone (extension/save.js has the same function). */
    async function keyOf(turn) {
        const plain = value => String(value || '').replace(/<[^>]*>/g, '').replace(/&[a-z#0-9]+;/gi, '').replace(/\s+/g, '');
        const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(plain(turn.q).slice(0, 400) + '|' + plain(turn.a).slice(0, 160))));
        return [...bytes].map(b => b.toString(16).padStart(2, '0')).join('').slice(0, 40);
    }

    /* ---------- pictures ---------- */
    const dataUrl = blob => new Promise((resolve, reject) => {const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(new Error('圖片讀取失敗')); r.readAsDataURL(blob);});
    async function picture(blob) {
        const url = URL.createObjectURL(blob);
        try {
            const image = new Image();
            await new Promise((resolve, reject) => {image.onload = resolve; image.onerror = () => reject(new Error('這張圖片打不開。')); image.src = url;});
            const w = image.naturalWidth, h = image.naturalHeight;
            if (blob.size <= SMALL) return {src: await dataUrl(blob), w, h};
            const scale = Math.min(1, 1100 / w, 2600 / h), canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(w * scale)); canvas.height = Math.max(1, Math.round(h * scale));
            const ctx = canvas.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
            const src = canvas.toDataURL('image/jpeg', 0.8); canvas.width = canvas.height = 1;
            return {src, w, h, blob};
        } finally {URL.revokeObjectURL(url);}
    }

    /* iPhone photos are HEIC; only Apple's browsers can show that. → the same blob, or a full-size JPEG of it. */
    async function isHeic(blob) {
        if (/^image\/hei[cf]/i.test(blob.type)) return true;
        const head = new TextDecoder('latin1').decode(await blob.slice(0, 12).arrayBuffer());
        return /^....ftyp(hei[cxms]|hev[cxms]|mif1|msf1)$/s.test(head);
    }
    async function drawnHere(blob) {
        const url = URL.createObjectURL(blob);
        try {
            const image = new Image(); image.src = url; await image.decode();
            const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
            const ctx = canvas.getContext('2d'); if (!ctx) return null;
            ctx.drawImage(image, 0, 0);
            const made = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', .95)); canvas.width = canvas.height = 1;
            return made?.type === 'image/jpeg' && made.size > 2000 ? made : null;
        } catch (_) {return null;} finally {URL.revokeObjectURL(url);}
    }
    let heicWorker = null, heicJobs = new Map(), heicNumber = 0;
    function decodedByLibrary(blob) {
        if (!heicWorker) {
            heicWorker = new Worker(new URL('js/heic-worker.js?v=' + encodeURIComponent(window.NOTE_SITE_CONFIG?.release || ''), document.baseURI));
            const stop = message => {const jobs = heicJobs; heicJobs = new Map(); heicWorker?.terminate(); heicWorker = null; for (const job of jobs.values()) job.reject(new Error(message));};
            heicWorker.onerror = () => stop('圖片轉換程式讀取失敗，請檢查網路後再試一次。');
            heicWorker.onmessage = ({data}) => {const job = heicJobs.get(data.id); heicJobs.delete(data.id); if (data.error) job?.reject(new Error(data.error)); else job?.resolve(data.blob);};
        }
        return blob.arrayBuffer().then(buffer => new Promise((resolve, reject) => {const id = ++heicNumber; heicJobs.set(id, {resolve, reject}); heicWorker.postMessage({id, buffer}, [buffer]);}));
    }
    const showable = async blob => await isHeic(blob) ? await drawnHere(blob) || await decodedByLibrary(blob) : blob;

    /* ---------- the waiting line: kept on this device until Drive has it ---------- */
    /* turns: [{q, pictures: [blob or {src, w, h}], a}] */
    async function add({from = 'paste', url = '', rough = false, turns}) {
        const id = uid(), out = [], pictures = [];
        for (const [t, turn] of turns.entries()) {
            const images = [];
            for (const p of turn.pictures || []) {
                let made = null;
                if (p instanceof Blob) made = await picture(p);
                else if (/^data:image\//.test(p.src || '')) made = p.src.length <= SMALL * 1.37 ? {src: p.src, w: p.w || 0, h: p.h || 0} : await picture(await (await fetch(p.src)).blob());
                else if (/^https:/.test(p.src || '')) made = {src: p.src, w: p.w || 0, h: p.h || 0};
                if (!made) continue;
                if (made.blob) {pictures.push({turn: t, index: images.length, blob: made.blob}); delete made.blob;}
                images.push(made);
            }
            out.push({q: String(turn.q || '').trim().slice(0, 20000), images, a: clean(turn.a).slice(0, 300000)});
        }
        const kept = out.filter(t => t.q || t.a || t.images.length);
        if (!kept.length) throw new Error('請先放一張圖片，或打一點字。');
        if (kept.length !== out.length) for (const p of pictures) p.turn = kept.indexOf(out[p.turn]);
        const first = kept[0], title = (first.q || textOf(first.a) || '（只有圖片的題目）').replace(/\s+/g, ' ').slice(0, 200);
        const item = {v: 1, id, from, url: /^https:/.test(url) ? String(url).slice(0, 2000) : '', title, savedAt: Date.now(), ...(rough ? {rough: true} : {}), turns: kept};
        const entry = {id, key: from === 'google-ai' ? await keyOf(first) : id, item, pictures, at: Date.now()};
        // The same question sent twice before it was uploaded: the newest replaces the earlier one.
        for (const old of await store.all('outbox')) if (old.key === entry.key) await store.remove('outbox', old.id);
        await store.put('outbox', id, entry);
        return entry;
    }
    const waiting = async () => (await store.all('outbox').catch(() => [])).sort((a, b) => b.at - a.at);
    const canSend = () => navigator.onLine !== false && noteAuth.hasToken();
    let sending = null;
    /* → {sent, same, left, error}. Never opens a Google window by itself: without a valid sign-in it just waits. */
    function send() {
        if (sending) return sending;
        const work = async () => {
            const result = {sent: 0, same: 0, left: 0, error: ''};
            for (const entry of (await waiting()).reverse()) {
                if (!canSend()) {result.left++; continue;}
                try {
                    const r = await noteDriveServer.ask.save(structuredClone(entry.item), entry.pictures, {key: entry.key});
                    if (r.state === 'same') result.same++; else result.sent++;
                    await store.remove('outbox', entry.id);
                } catch (error) {result.left++; result.error = error.message;}
            }
            return result;
        };
        // Two open pages must not send the same item twice.
        sending = (navigator.locks ? navigator.locks.request('nd-ask-outbox', work) : work()).finally(() => {sending = null;});
        return sending;
    }

    /* ---------- the form: question, pictures, answer ---------- */
    function form(host, {cleanHtml = clean, onSaved = () => {}, onCancel = null} = {}) {
        let pictures = [], busy = false, draftTimer = 0;
        host.innerHTML = '<div class="ask-form">' +
            '<label class="ask-label" for="ask-form-q">題目</label>' +
            '<textarea id="ask-form-q" class="ask-q-input" rows="3" placeholder="貼上題目的文字，或直接貼截圖"></textarea>' +
            '<div class="ask-form-pictures"></div>' +
            '<div class="ask-form-row"><label class="ask-pick"><input type="file" accept="image/*" multiple>＋ 選圖片／截圖</label></div>' +
            '<div class="ask-label" id="ask-form-a-label">AI 的回答（可以不填）</div>' +
            '<div class="ask-a-input ask-answer" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="ask-form-a-label" data-placeholder="在 Google AI 那邊按「複製」，再貼到這裡"></div>' +
            '<p class="ask-form-error" role="alert" hidden></p>' +
            '<div class="ask-form-actions">' + (onCancel ? '<button type="button" class="ask-button" data-form="cancel">取消</button>' : '') + '<button type="button" class="ask-button ask-main" data-form="save">存進暫存區</button></div></div>';
        const q = host.querySelector('.ask-q-input'), a = host.querySelector('.ask-a-input'), grid = host.querySelector('.ask-form-pictures'), error = host.querySelector('.ask-form-error');
        const say = text => {error.textContent = text; error.hidden = !text;};
        function draw() {
            grid.replaceChildren(...pictures.map((blob, i) => {
                const box = document.createElement('div'), image = document.createElement('img'), x = document.createElement('button');
                box.className = 'ask-form-picture'; image.alt = '題目圖片 ' + (i + 1); image.src = URL.createObjectURL(blob); image.onload = () => URL.revokeObjectURL(image.src);
                x.type = 'button'; x.textContent = '×'; x.setAttribute('aria-label', '拿掉這張圖片'); x.onclick = () => {pictures.splice(i, 1); draw(); keepDraft();};
                box.append(image, x); return box;
            }));
        }
        // Going back to the Google app can make the phone reload this page: what was filled in is kept.
        function keepDraft() {
            clearTimeout(draftTimer);
            draftTimer = setTimeout(() => {
                const value = {q: q.value, a: a.innerHTML, pictures};
                (value.q || a.textContent.trim() || pictures.length ? store.put('draft', 'form', value) : store.remove('draft', 'form')).catch(() => {});
            }, 300);
        }
        function addPictures(files) {const found = [...files].filter(f => f.type.startsWith('image/')); if (found.length) {pictures = pictures.concat(found).slice(0, 6); draw(); keepDraft(); say('');}}
        host.querySelector('input[type="file"]').addEventListener('change', event => {addPictures(event.target.files); event.target.value = '';});
        host.addEventListener('paste', event => {
            const files = [...(event.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
            const html = event.clipboardData?.getData('text/html') || '', text = event.clipboardData?.getData('text/plain') || '';
            if (files.length && !text.trim()) {event.preventDefault(); event.stopPropagation(); addPictures(files); return;}
            if (!a.contains(event.target)) return;
            event.preventDefault(); event.stopPropagation();
            const tidy = html ? cleanHtml(html) : '';
            document.execCommand('insertHTML', false, tidy && textOf(tidy) ? tidy : plainAnswer(text));
        });
        host.addEventListener('dragover', event => {if ([...(event.dataTransfer?.types || [])].includes('Files')) event.preventDefault();});
        host.addEventListener('drop', event => {if (event.dataTransfer?.files.length) {event.preventDefault(); event.stopPropagation(); addPictures(event.dataTransfer.files);}});
        host.addEventListener('input', () => {say(''); keepDraft();});
        host.addEventListener('click', async event => {
            const action = event.target.closest('[data-form]')?.dataset.form;
            if (action === 'cancel') onCancel?.();
            if (action !== 'save' || busy) return;
            busy = true; event.target.disabled = true; say('');
            try {
                const entry = await add({turns: [{q: q.value, pictures, a: a.textContent.trim() || a.querySelector('[data-note-math]') ? a.innerHTML : ''}]});
                clearTimeout(draftTimer); q.value = ''; a.innerHTML = ''; pictures = []; draw(); await store.remove('draft', 'form').catch(() => {});
                await onSaved(entry);
            } catch (problem) {say(problem.message);}
            finally {busy = false; event.target.disabled = false;}
        });
        store.get('draft', 'form').then(value => {
            if (!value || q.value || a.textContent.trim() || pictures.length) return;
            q.value = value.q || ''; a.innerHTML = clean(value.a || ''); pictures = (value.pictures || []).filter(p => p instanceof Blob); draw();
        }).catch(() => {});
        return {focus: () => q.focus()};
    }

    /* The bookmark「存到筆記」(Chrome on the iPhone and on the computer): runs the reader (extension/ask.js) on the Google page.
       It loads the reader from this site each time, so the bookmark never has to be made again. Plain ASCII, no spaces. */
    const bookmark = () => 'javascript:(()=>{fetch("' + new URL('extension/ask.js', document.baseURI).href + '?"+Date.now()).then(r=>r.text()).then(t=>{(0,eval)(t);__ndAskGrab.run()}).catch(e=>alert(e))})()';
    return {store, clean, keyOf, textOf, picture, showable, add, waiting, send, canSend, form, bookmark, plainAnswer};
})();

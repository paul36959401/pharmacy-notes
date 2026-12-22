/* Source: 99-ask-inbox.js */
/* 題目暫存區: questions that were asked to Google's AI (question, picture, answer), waiting to be turned into notes.
 * They arrive from the bookmark「存到筆記」(through ask.html), from the 小幫手 extension or from the paste form here.
 * Pictures alone come from the iPhone's photo album (捷徑「丟進暫存區」→ tools/photo-inbox.gs → the Drive folder); pictures
 * that were shared together are one question (`file.photos`).
 * One Drive file per item (js/drive-server.js → ask), so devices never overwrite each other; shared code in js/ask-box.js.
 * 放成摺疊筆記／加到現有的筆記 fill the normal editor: question and pictures as they are, the AI's answer inside a 摺疊區
 * 「AI 回答（待確認）」, so it stays apart from the owner's own words. He looks, adds what he wants and saves. */
const noteAskInbox = (() => {
    'use strict';
    const box = window.NoteAskBox, LIST = 'nd-ask-list', NEXT = 'nd-ask-next', MARKS = 'nd-ask-marks';
    const $ = id => document.getElementById(id);
    const currentBook = () => String(noteDriveBoot?.book || '');
    const isDone = file => file.done >= file.turns;
    const readJson = (key, empty) => {try {return JSON.parse(localStorage.getItem(key) || 'null') ?? empty;} catch (_) {return empty;}};
    const writeJson = (key, value) => {try {localStorage.setItem(key, JSON.stringify(value));} catch (_) {}};
    let files = readJson(LIST, []), waiting = [], loadedAt = 0, pulling = null, opened = '', view = 'list', picking = '', showDone = false, form = null, pending = null, problem = '';
    const items = new Map();   // fileId → item (its text and pictures)
    /* done-marks that Drive does not have yet: kept in memory, and on this device in case the page is closed first */
    const marks = readJson(MARKS, {});

    /* ---------- the list ---------- */
    /* Only pictures: the item is put together here (small copies are kept on this device, the originals stay in Drive). */
    async function photoItem(file) {
        const images = [];
        for (const id of file.photos) {
            const blob = await noteDriveServer.ask.picture(id);
            try {const p = await box.picture(await box.showable(blob)); images.push({src: p.src, w: p.w, h: p.h, ...(p.blob ? {file: id} : {})});}
            catch (error) {if (/讀取失敗/.test(error.message)) throw error; images.push({src: unreadable(), w: 480, h: 160, file: id, broken: true});}
        }
        return {v: 1, id: file.id, from: 'photos', url: '', title: images.length + ' 張圖片', savedAt: file.createdAt, turns: [{q: '', images, a: ''}]};
    }
    function unreadable() {
        const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'); canvas.width = 480; canvas.height = 160;
        ctx.fillStyle = '#f1f5f3'; ctx.fillRect(0, 0, 480, 160); ctx.fillStyle = '#71827a'; ctx.font = '24px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('這張圖片打不開', 240, 88);
        return canvas.toDataURL('image/png');
    }
    async function load(file) {
        const known = items.get(file.fileId);
        if (known && known.sum === file.sum && known.turns.length === file.turns) return known;
        let item = await box.store.get('items', file.fileId).catch(() => null);
        if (!item || item.sum !== file.sum || item.turns.length !== file.turns) {
            item = file.photos ? await photoItem(file) : await noteDriveServer.ask.read(file.fileId);
            if (!Array.isArray(item?.turns)) throw new Error('這一題的內容讀不出來。');
            item.sum = file.sum;
            void box.store.put('items', file.fileId, item).catch(() => {});
        }
        items.set(file.fileId, item);
        return item;
    }
    /* What is in Drive now. Without a valid sign-in nothing is asked (no Google window by itself). */
    function pull({force = false, gap = 60000} = {}) {
        if (pulling) return pulling;
        if (!box.canSend() || !force && Date.now() - loadedAt < gap) {void readWaiting(); return Promise.resolve();}
        pulling = (async () => {
            try {
                if ((await box.waiting()).length) await box.send();
                await sendMarks();
                const next = await noteDriveServer.ask.list();
                next.sort((a, b) => b.createdAt - a.createdAt).forEach(f => {if (f.fileId in marks) f.done = marks[f.fileId];});
                const changed = JSON.stringify(next) !== JSON.stringify(files) || !loadedAt;
                files = next; loadedAt = Date.now(); problem = ''; writeJson(LIST, files);
                const keep = new Set(files.map(f => f.fileId));
                for (const key of await box.store.keys('items').catch(() => [])) if (!keep.has(key)) {items.delete(key); void box.store.remove('items', key).catch(() => {});}
                await readWaiting(changed);
                if (isOpen()) await fill();
            } catch (error) {problem = error.message; if (isOpen()) status();}
            finally {pulling = null;}
        })();
        return pulling;
    }
    async function readWaiting(changed = false) {
        const next = await box.waiting(), differs = next.map(e => e.id).join() !== waiting.map(e => e.id).join();
        waiting = next;
        if (differs || changed) {paintDot(); if (isOpen()) render();}
    }
    /* Load what the open window shows (newest first, a few at a time). */
    async function fill() {
        const list = files.filter(f => items.get(f.fileId)?.sum !== f.sum && (!isDone(f) || showDone));
        let n = 0, failed = 0;
        await Promise.all(Array.from({length: 4}, async () => {
            while (n < list.length && isOpen()) {const file = list[n++]; try {await load(file); paintItem(file.fileId);} catch (_) {failed++;}}
        }));
        if (failed && isOpen()) {problem = '有 ' + failed + ' 題還讀不到，請稍後再打開。'; status();}
    }
    function paintDot() {
        const dot = $('dock-ask')?.querySelector('.dock-ask-count'); if (!dot) return;
        const n = files.filter(f => !isDone(f)).length + waiting.length;
        dot.textContent = n > 99 ? '99+' : String(n); dot.hidden = !n;
        $('dock-ask').setAttribute('aria-label', '題目暫存區' + (n ? '，' + n + ' 題' : ''));
    }

    /* ---------- the window ---------- */
    const isOpen = () => !!$('askModal')?.classList.contains('active');
    const dayOf = ms => {const d = new Date(ms), now = new Date(), same = (a, b) => a.toDateString() === b.toDateString();
        return same(d, now) ? '今天' : same(d, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)) ? '昨天' : (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate();};
    const picturesOf = item => item.turns.flatMap(t => t.images || []);
    const answered = item => item.turns.some(t => t.a);
    function headHtml(item, meta) {
        const first = picturesOf(item)[0];
        return (first ? '<img class="ask-thumb" src="' + escapeAttribute(noteSafeContent.url(first.src, true)) + '" alt="" loading="lazy">' : '<span class="ask-thumb ask-thumb-text" aria-hidden="true">題</span>') +
            '<span class="ask-head-text"><span class="ask-title">' + escapeHtml(item.title || '（沒有文字的題目）') + '</span><span class="ask-meta">' + escapeHtml(meta) + '</span></span>' +
            '<svg class="ask-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    }
    const timeOf = ms => new Date(ms).toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit', hour12: false});
    const metaOf = (item, extra = '') => item.from === 'photos' ? dayOf(item.savedAt) + ' ' + timeOf(item.savedAt) + '・從相簿丟進來' : [dayOf(item.savedAt || Date.now()), item.turns.length > 1 ? item.turns.length + ' 個問答' : '', answered(item) ? '' : '還沒有回答', extra].filter(Boolean).join('・');
    function bodyHtml(file, item) {
        const many = item.turns.length > 1, books = noteDriveBoot?.books || [];
        let html = item.rough ? '<p class="ask-rough">這一題存的時候，Google 頁面的樣子和平常不一樣，所以先存下整頁的文字。請對照原本的頁面看有沒有少；告訴 Claude，可以把讀取方式修好。</p>' : '';
        item.turns.forEach((turn, i) => {
            html += '<section class="ask-turn">' + (many ? '<label class="ask-turn-pick"><input type="checkbox" data-ask-turn="' + i + '"' + (i >= file.done || isDone(file) ? ' checked' : '') + '> 第 ' + (i + 1) + ' 個問答' + (i < file.done && !isDone(file) ? '（之前整理過）' : '') + '</label>' : '') +
                (turn.q && (many || turn.q.length > 60 || turn.q.includes('\n')) ? '<div class="ask-question">' + escapeHtml(turn.q) + '</div>' : '') +
                (turn.images?.length ? '<div class="ask-pictures">' + turn.images.map((p, n) => '<button type="button" data-ask-picture="' + i + ',' + n + '" aria-label="看大圖"><img src="' + escapeAttribute(noteSafeContent.url(p.src, true)) + '" alt="題目圖片" loading="lazy"></button>').join('') + '</div>' : '') +
                (turn.a ? '<div class="ask-answer-label">AI 回答，待確認</div><div class="ask-answer">' + sanitizeNoteHtml(box.clean(turn.a)) + '</div>' : '') + '</section>';
        });
        html += '<div class="ask-actions">';
        if (picking === file.fileId) html += '<div class="ask-picker"><label class="ask-label" for="ask-find">加到哪一則筆記？</label><input type="search" id="ask-find" placeholder="輸入筆記裡的字" autocomplete="off"><div class="ask-found" id="ask-found"></div>' +
            '<div class="ask-buttons"><button type="button" class="ask-button" data-ask="pick-cancel">取消</button></div></div>';
        // One quiet row: a single coloured button; everything that is not needed each time is behind ⋯ (openMenu).
        else html += '<button type="button" class="ask-button ask-main" data-ask="new">' + (answered(item) ? '放成摺疊筆記' : '變成新筆記') + '</button><button type="button" class="ask-plain" data-ask="append">加到<span class="ask-long">現有的</span>筆記</button><span class="ask-space"></span>' +
            '<select class="ask-book" data-ask-book aria-label="放到哪個科目">' + books.map(b => '<option value="' + escapeAttribute(b.id) + '"' + (b.id === currentBook() ? ' selected' : '') + '>' + escapeHtml(b.title) + '</option>').join('') + '</select>' +
            '<button type="button" class="ask-plain ask-dots" data-ask="menu" aria-label="更多" aria-haspopup="true" aria-expanded="false"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg></button>';
        return html + '</div>';
    }
    function itemHtml(file) {
        const item = items.get(file.fileId), open = opened === file.fileId;
        if (!item) return '<li class="ask-item ask-loading" data-ask-id="' + escapeAttribute(file.fileId) + '"><div class="ask-head"><span class="ask-thumb" aria-hidden="true"></span><span class="ask-head-text"><span class="ask-title">讀取中…</span></span></div></li>';
        return '<li class="ask-item' + (open ? ' ask-open' : '') + '" data-ask-id="' + escapeAttribute(file.fileId) + '"><button type="button" class="ask-head" data-ask="toggle" aria-expanded="' + open + '">' +
            headHtml(item, metaOf(item, file.done && !isDone(file) ? '有新的問答' : '')) + '</button>' + (open ? '<div class="ask-body">' + bodyHtml(file, item) + '</div>' : '') + '</li>';
    }
    const waitingHtml = entry => '<li class="ask-item" data-ask-waiting="' + escapeAttribute(entry.id) + '"><div class="ask-head">' + headHtml(entry.item, '還在這台裝置，上傳後就能整理') .replace(/<svg[\s\S]*$/, '') +
        '<button type="button" class="ask-button ask-danger" data-ask="drop">刪除</button></div></li>';
    function render() {
        const list = $('ask-list'); if (!list || view !== 'list') return;
        closeMenu();
        const top = list.scrollTop, fresh = files.filter(f => !isDone(f)), done = files.filter(isDone);
        list.innerHTML = (fresh.length || waiting.length ? '<ul>' + waiting.map(waitingHtml).join('') + fresh.map(itemHtml).join('') + '</ul>' : emptyHtml()) +
            (done.length ? '<div class="ask-done"><button type="button" class="ask-done-toggle" data-ask="show-done" aria-expanded="' + showDone + '">已整理（' + done.length + '）</button>' +
                (showDone ? '<button type="button" class="ask-done-clear" data-ask="clear-done">全部刪除</button><ul>' + done.map(itemHtml).join('') + '</ul>' : '') + '</div>' : '');
        list.scrollTop = top;
        if (picking) startPicker();
        status();
    }
    const emptyHtml = () => !loadedAt && !files.length && box.canSend() ? '<p class="ask-empty">讀取中…</p>' : '<div class="ask-empty"><p><b>還沒有題目。</b></p><p>先在 Google「AI 模式」問，回答出來後從那一頁存過來：</p><ul><li><b>iPhone</b>：點網址列 → 打「存到」→ 點「存到筆記」。</li><li><b>電腦</b>：點書籤列的「存到筆記」，或按 🛍 小幫手。</li></ul><p>只有圖片：在 iPhone 的相簿選圖片 → 分享 → 「丟進暫存區」。</p><p>第一次使用，請按右下角的「怎麼設定」。</p></div>';
    function paintItem(fileId) {
        const node = $('ask-list')?.querySelector('[data-ask-id="' + CSS.escape(fileId) + '"]'), file = files.find(f => f.fileId === fileId);
        if (!node || !file) return;
        const made = document.createElement('template'); made.innerHTML = itemHtml(file); node.replaceWith(made.content);
        if (picking === fileId) startPicker();
    }
    function status() {
        const line = $('ask-status'); if (!line) return;
        const n = files.filter(f => !isDone(f)).length + waiting.length;
        line.textContent = problem ? problem : !box.canSend() ? (navigator.onLine === false ? '沒有網路，先顯示這台裝置記得的。' : 'Google 連線已過期，重新連線後會更新。') : n ? n + ' 題還沒整理' : '';
        $('ask-reconnect').hidden = navigator.onLine === false || noteAuth.hasToken();
        const installed = document.documentElement.dataset.ndShopHelper || '';
        $('ask-helper').textContent = installed && latestHelper && installed !== latestHelper ? '小幫手有新版，要更新' : '怎麼設定';
        $('ask-helper').classList.toggle('ask-helper-old', !!(installed && latestHelper && installed !== latestHelper));
    }
    let latestHelper = '';
    async function checkHelper() {
        if (latestHelper || !document.documentElement.dataset.ndShopHelper) return;
        try {latestHelper = (await (await fetch('extension/manifest.json?v=' + encodeURIComponent(noteDriveBoot.release))).json()).version || ''; status();} catch (_) {}
    }
    function setView(name) {
        view = name;
        $('ask-list').hidden = name !== 'list'; $('ask-paste-view').hidden = name !== 'paste'; $('ask-help').hidden = name !== 'help';
        $('ask-add').hidden = name !== 'list'; $('ask-back').hidden = name === 'list';
        if (name === 'list') render();
        if (name === 'paste') {
            form ||= box.form($('ask-paste-view'), {
                // Formulas in the pasted answer are kept (KaTeX, MathML), the same way as when pasting into a note.
                cleanHtml: html => {const math = noteMath.preparePaste(html); return math ? noteMath.finishPaste(box.clean(math.html), math.found) : box.clean(html);},
                onSaved: async () => {setView('list'); $('ask-list').scrollTop = 0; await readWaiting(true); await pull({force: true});}});
            if (matchMedia('(pointer: fine)').matches) form.focus();
        }
    }
    function open({id = '', step = ''} = {}) {
        const modal = $('askModal'); if (!modal) return;
        if (!isOpen()) {
            opened = id; picking = step === 'append' ? id : ''; setView('list');
            modal.classList.add('active');
            setTimeout(() => $('ask-title')?.focus({preventScroll: true}), 30);
            void checkHelper();
        }
        void fill(); void pull({force: true});
    }
    function close() {
        if (!isOpen()) return;
        closeMenu(); $('askModal').classList.remove('active'); picking = '';
        if (document.activeElement?.closest?.('#askModal')) document.activeElement.blur();
    }

    /* ---------- into a note ---------- */
    const escapeLines = text => String(text || '').split('\n').map(line => '<div>' + (line.trim() ? escapeHtml(line) : '<br>') + '</div>').join('');
    /* Answer → the way the editor writes text: one line per block, bold line for a heading. */
    function answerLines(html) {
        const root = document.createElement('div'); root.innerHTML = box.clean(html);
        root.querySelectorAll('h4').forEach(h => {const line = document.createElement('div'), bold = document.createElement('b'); bold.append(...h.childNodes); line.append(bold); h.replaceWith(...(h.previousElementSibling ? [Object.assign(document.createElement('div'), {innerHTML: '<br>'})] : []), line);});
        root.querySelectorAll('p').forEach(p => {const line = document.createElement('div'); line.append(...p.childNodes); p.replaceWith(line);});
        return root.innerHTML;
    }
    /* Original pictures (the item itself holds a smaller copy of the big ones). */
    async function originals(turns) {
        const out = [];
        for (const turn of turns) {
            const list = [];
            for (const p of turn.images || []) {
                if (p.broken) {showPreviewModeToast('有一張圖片打不開，沒有放進筆記。'); continue;}
                if (!p.file) {list.push(p.src); continue;}
                try {const blob = await box.showable(await noteDriveServer.ask.picture(p.file)); list.push(await readImageFile(new File([blob], 'picture', {type: /^image\//.test(blob.type) ? blob.type : 'image/jpeg'})));} catch (_) {list.push(p.src);}
            }
            out.push(list);
        }
        return out;
    }
    function putIntoEditor(turns, pictures, answers) {
        const editor = $('modal-text'), empty = !editor.textContent.trim() && !editor.querySelector('img,table');
        const parts = [];
        turns.forEach((turn, i) => {
            if (i) parts.push('<div><br></div>');
            if (turn.q) parts.push(escapeLines(turn.q));
            pictures[i].forEach((_, n) => parts.push('<div data-ask-slot="' + i + ',' + n + '"></div>'));
            if (answers && turn.a) parts.push(noteFolds.html('AI 回答（待確認）', answerLines(turn.a)));
        });
        noteEditorHistory.step();
        const tables = notePastedTables.prepare(parts.join('')), holder = document.createElement('div');
        holder.innerHTML = tables ? tables.html : parts.join('');
        const slots = new DOMParser().parseFromString(parts.join(''), 'text/html').querySelectorAll('[data-ask-slot]').length;
        [...holder.querySelectorAll('[data-ask-slot]')].slice(0, slots).forEach(slot => {
            const [i, n] = slot.dataset.askSlot.split(',').map(Number); slot.removeAttribute('data-ask-slot'); slot.append(createInlineImageElement(pictures[i][n]));
        });
        if (empty) editor.replaceChildren(); else holder.prepend(Object.assign(document.createElement('div'), {innerHTML: '<br>'}));
        const first = empty ? holder.firstElementChild : holder.children[1], nodes = [...holder.childNodes];
        editor.append(...nodes);
        if (tables) notePastedTables.finish(editor, tables.blocks);
        prepareInlineImagesInEditor(); prepareNoteTablesInEditor();
        editor.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertFromPaste'}));
        noteEditorHistory.step();
        // Caret: end of the question, so he can write his own words right there.
        if (first?.isConnected) {
            const caret = document.createRange(); caret.selectNodeContents(first); caret.collapse(!empty);
            const selection = getSelection(); selection.removeAllRanges(); selection.addRange(caret); rememberEditorSelection();
            requestAnimationFrame(() => {if (!empty) first.scrollIntoView({block: 'start'}); else editor.scrollTop = 0;});
        }
    }
    async function toNote(file, {noteId = '', turnNumbers = null, answers = true} = {}) {
        const item = await load(file), numbers = (turnNumbers || item.turns.map((_, i) => i)).filter(i => item.turns[i]), turns = numbers.map(i => item.turns[i]);
        if (!turns.length) {showPreviewModeToast('請先勾選要放進筆記的問答。'); return;}
        const pictures = await originals(turns);
        close();
        if (noteId) await openEditModal(noteId); else openAddModal();
        if (!$('noteModal').classList.contains('active') || noteId && String(editingNoteId) !== String(noteId)) return;   // editing is not possible right now (a message was shown)
        putIntoEditor(turns, pictures, answers);
        pending = {file, book: currentBook()};
    }
    /* The editor was closed: the note is saved, so the question moves to 已整理. */
    async function editorClosed(event) {
        const job = pending; pending = null;
        if (!job || job.book !== currentBook()) return;
        const note = resolveLinkedNote(event.detail?.id); if (!note) return;
        await mark(job.file, job.file.turns);
        showPreviewModeToast('已存成筆記，題目移到「已整理」。');
        // More questions waiting: back to the list to go on; otherwise show the note.
        if (document.querySelector('.modal-overlay.active')) return;
        if (files.some(f => !isDone(f)) || waiting.length) {opened = ''; open();} else locateNote(note.id);
    }
    /* Marks made without a connection wait on this device. */
    async function mark(file, done) {
        const known = files.find(f => f.fileId === file.fileId); if (known) known.done = done;
        marks[file.fileId] = done; writeJson(LIST, files); writeJson(MARKS, marks);
        paintDot(); if (isOpen()) render();
        await sendMarks();
    }
    async function sendMarks() {
        if (!box.canSend()) return;
        for (const [fileId, done] of Object.entries(marks)) {
            try {await noteDriveServer.ask.mark(files.find(f => f.fileId === fileId)?.photos || fileId, done);} catch (error) {if (error.message && !/404/.test(error.message)) continue;}
            if (marks[fileId] === done) {delete marks[fileId]; writeJson(MARKS, marks);}
        }
    }
    async function remove(list, question) {
        if (!confirm(question)) return;
        try {
            for (const file of list) {
                const item = await load(file).catch(() => null);
                await noteDriveServer.ask.trash(file.photos || [file.fileId, ...(item ? picturesOf(item).map(p => p.file).filter(Boolean) : [])]);
                files = files.filter(f => f.fileId !== file.fileId); items.delete(file.fileId); void box.store.remove('items', file.fileId).catch(() => {});
            }
            if (!files.some(f => f.fileId === opened)) opened = '';
        } catch (error) {problem = '沒有刪除成功：' + error.message;}
        writeJson(LIST, files); paintDot(); render();
    }
    /* Another subject: open it first, then go on there. */
    function goToBook(book, next) {
        const select = $('drive-book'); if (!select || select.disabled) return;
        try {sessionStorage.setItem(NEXT, JSON.stringify({...next, book, at: Date.now()}));} catch (_) {}
        close(); select.value = book; select.dispatchEvent(new Event('change'));
        setTimeout(() => {if (select.value !== book && !select.disabled) showPreviewModeToast('這個科目還有內容在同步，等同步完成再切換。');}, 3000);
    }

    /* ---------- 加到現有的筆記: find the note ---------- */
    const COMMON = new Set('about after also answer before below correct does drug drugs each effect following from have hour incorrect into most none only other that their them then there these they this true false what when where which with would your'.split(' '));
    function suggestions(item) {
        const text = item.turns.map(t => t.q + ' ' + box.textOf(t.a).slice(0, 600)).join(' ').toLowerCase();
        const words = [...new Set(text.match(/[a-z][a-z-]{3,}/g) || [])].filter(w => !COMMON.has(w)).slice(0, 40), scores = new Map();
        for (const word of words) {
            const hits = notesData.filter(n => !n._type && searchableNoteText(n).includes(word));
            if (!hits.length || hits.length > Math.max(20, notesData.length * .1)) continue;
            for (const note of hits) scores.set(note, (scores.get(note) || 0) + 1 / Math.sqrt(hits.length) + (item.turns[0].q.toLowerCase().includes(word) ? .5 : 0));
        }
        return [...scores].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([note]) => note);
    }
    function foundHtml(notes, heading) {
        return (heading ? '<p class="ask-found-title">' + heading + '</p>' : '') + notes.map(note => {
            const plain = notePlainText(note.text || '').replace(/\s+/g, ' ').trim();
            return '<button type="button" data-ask-note="' + escapeAttribute(note.id) + '"><b>' + escapeHtml((note.title || plain).slice(0, 60) || '（只有圖片的筆記）') + '</b><span>' + escapeHtml((note.title ? plain : plain.slice(60)).slice(0, 90)) + '</span></button>';
        }).join('');
    }
    function startPicker() {
        const input = $('ask-find'), out = $('ask-found'), item = items.get(picking); if (!input || !item) return;
        const draw = () => {
            const query = normalizeSearchText(input.value);
            if (!query) {const list = suggestions(item); out.innerHTML = list.length ? foundHtml(list, '可能相關的筆記') : '<p class="ask-found-title">輸入筆記裡的字來找。</p>'; return;}
            const list = notesData.filter(n => !n._type && searchableNoteText(n).includes(query)).slice(0, 30);
            out.innerHTML = list.length ? foundHtml(list, '') : '<p class="ask-found-title">這個科目找不到「' + escapeHtml(input.value.trim()) + '」。</p>';
        };
        let timer = 0;
        input.addEventListener('input', () => {clearTimeout(timer); timer = setTimeout(draw, 120);});
        draw();
        if (matchMedia('(pointer: fine)').matches) input.focus({preventScroll: true});
        out.scrollIntoView({block: 'nearest'});
    }

    /* ---------- ⋯: what is used less often ---------- */
    let menu = null;
    function closeMenu(focus = false) {
        if (!menu) return;
        const {box: panel, button} = menu; menu = null; panel.remove();
        button.setAttribute('aria-expanded', 'false'); if (focus && button.isConnected) button.focus({preventScroll: true});
    }
    function openMenu(file, node, button) {
        if (menu) {const same = menu.button === button; closeMenu(); if (same) return;}
        const item = items.get(file.fileId), panel = document.createElement('div'), done = isDone(file);
        panel.className = 'ask-menu'; panel.setAttribute('role', 'menu'); panel.setAttribute('aria-label', '更多');
        panel.innerHTML = (answered(item) ? '<button type="button" role="menuitem" data-ask="question">只放題目，不帶 AI 回答</button>' : '') +
            (done ? '<button type="button" role="menuitem" data-ask="undone">放回暫存區</button>' : '<button type="button" role="menuitem" data-ask="done">不做筆記，移到已整理</button>') +
            (item.url ? '<a role="menuitem" href="' + escapeAttribute(noteSafeContent.url(item.url)) + '" target="_blank" rel="noopener noreferrer">打開原本的 Google 頁面</a>' : '') +
            '<button type="button" role="menuitem" class="ask-menu-danger" data-ask="delete">刪除</button>';
        $('askModal').append(panel);
        const r = button.getBoundingClientRect(), h = panel.offsetHeight, w = panel.offsetWidth;
        panel.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
        panel.style.top = Math.max(8, r.top - h - 6 >= 8 ? r.top - h - 6 : Math.min(r.bottom + 6, innerHeight - h - 8)) + 'px';
        button.setAttribute('aria-expanded', 'true'); menu = {box: panel, button};
        panel.addEventListener('click', event => {
            const action = event.target.closest('[data-ask]')?.dataset.ask;
            if (event.target.closest('a')) {closeMenu(); return;}
            if (action) {closeMenu(); void act(file, action, node).catch(report);}
        });
        if (matchMedia('(pointer: fine)').matches) panel.querySelector('button').focus({preventScroll: true});
    }
    const report = error => {problem = error.message; status(); showPreviewModeToast(error.message);};
    /* Ticked questions (null = there is only one) and the subject chosen in an open card. */
    const ticked = node => {const boxes = [...node.querySelectorAll('[data-ask-turn]')]; return boxes.length ? boxes.filter(b => b.checked).map(b => Number(b.dataset.askTurn)) : null;};
    async function makeNote(file, node, step) {
        const turns = ticked(node), book = node.querySelector('[data-ask-book]')?.value || currentBook();
        if (turns && !turns.length) {showPreviewModeToast('請先勾選要放進筆記的問答。'); return;}
        if (book !== currentBook()) {goToBook(book, {id: file.fileId, step, turns}); return;}
        if (step === 'append') {pickedTurns = turns; picking = file.fileId; paintItem(file.fileId); return;}
        await toNote(file, {turnNumbers: turns, answers: step !== 'question'});
    }
    async function act(file, action, node) {
        if (action === 'question') await makeNote(file, node, 'question');
        if (action === 'done') {opened = ''; await mark(file, file.turns);}
        if (action === 'undone') await mark(file, 0);
        if (action === 'delete') await remove([file], '要刪除這一題嗎？\n（30 天內可以在 Google 雲端硬碟的垃圾桶找回來）');
    }

    /* ---------- clicks ---------- */
    async function onClick(event) {
        const node = event.target.closest('[data-ask-id]'), file = node && files.find(f => f.fileId === node.dataset.askId), action = event.target.closest('[data-ask]')?.dataset.ask;
        const picture = event.target.closest('[data-ask-picture]'), target = event.target.closest('[data-ask-note]');
        if (action === 'show-done') {showDone = !showDone; render(); void fill(); return;}
        if (action === 'clear-done') {const done = files.filter(isDone); await remove(done, '要刪除「已整理」裡的 ' + done.length + ' 題嗎？\n（已經存成的筆記不會受影響；30 天內可以在 Google 雲端硬碟的垃圾桶找回來）'); return;}
        if (action === 'drop') {
            const id = event.target.closest('[data-ask-waiting]').dataset.askWaiting;
            if (confirm('這一題還沒上傳，刪除後找不回來。要刪除嗎？')) {await box.store.remove('outbox', id); await readWaiting(true);}
            return;
        }
        if (!file) return;
        if (action === 'toggle') {
            const before = opened; opened = before === file.fileId ? '' : file.fileId; picking = '';
            if (before && before !== opened) paintItem(before);
            paintItem(file.fileId);
            // The card that was pressed stays in view (the one above it may just have folded away).
            if (opened) $('ask-list').querySelector('.ask-open')?.scrollIntoView({block: 'nearest'});
            return;
        }
        if (picture) {
            const [i, n] = picture.dataset.askPicture.split(',').map(Number), p = items.get(file.fileId)?.turns[i]?.images[n]; if (!p) return;
            openImageViewer(p.file ? async () => {try {return URL.createObjectURL(await box.showable(await noteDriveServer.ask.picture(p.file)));} catch (_) {return p.src;}} : p.src); return;
        }
        if (action === 'menu') {openMenu(file, node, event.target.closest('[data-ask]')); return;}
        if (target) {await toNote(file, {noteId: target.dataset.askNote, turnNumbers: pickedTurns}); return;}
        if (action === 'new' || action === 'append') {await makeNote(file, node, action); return;}
        if (action === 'pick-cancel') {picking = ''; paintItem(file.fileId); return;}
    }
    let pickedTurns = null;
    function start() {
        const modal = $('askModal'); if (!modal || !box) return;
        $('ask-list').addEventListener('click', event => void onClick(event).catch(report));
        $('ask-list').addEventListener('scroll', () => closeMenu(), {passive: true});
        window.addEventListener('resize', () => closeMenu());
        document.addEventListener('pointerdown', event => {if (menu && !menu.box.contains(event.target) && !menu.button.contains(event.target)) closeMenu();}, true);
        $('ask-add').addEventListener('click', () => setView('paste'));
        $('ask-back').addEventListener('click', () => setView('list'));
        $('ask-helper').addEventListener('click', () => setView('help'));
        $('ask-bookmark').href = box.bookmark();
        $('ask-bookmark').addEventListener('click', event => {event.preventDefault(); showPreviewModeToast('請用滑鼠按住這顆按鈕，拖到瀏覽器上面的書籤列。');});
        try {new BroadcastChannel('nd-ask').onmessage = () => void pull({force: true});} catch (_) {}
        $('ask-reconnect').addEventListener('click', () => noteAuth.request('').then(() => pull({force: true}), () => {}));
        document.addEventListener('keydown', event => {if (event.key === 'Escape' && isOpen() && !event.isComposing && !$('imageViewer')?.classList.contains('active')) {event.preventDefault(); if (menu) closeMenu(true); else if (view !== 'list') setView('list'); else close();}});
        window.addEventListener('note-editor-closed', event => void editorClosed(event));
        window.addEventListener('nd-ask-saved', () => void pull({force: true}));
        window.addEventListener('focus', () => void pull());
        document.addEventListener('visibilitychange', () => {if (!document.hidden) void pull();});
        window.addEventListener('online', () => void pull({force: true}));
        paintDot();
        let next = null;
        try {next = JSON.parse(sessionStorage.getItem(NEXT) || 'null'); sessionStorage.removeItem(NEXT);} catch (_) {}
        const ready = async () => {
            if (next && next.book && (next.book !== currentBook() || Date.now() - next.at > 120000)) next = null;
            if (!next) {setTimeout(() => void pull({force: true}), 3000); return;}
            if (!next.id) {open(); return;}
            const file = files.find(f => f.fileId === next.id); if (!file) {open(); return;}
            if (next.step === 'new' || next.step === 'question') {await toNote(file, {turnNumbers: next.turns, answers: next.step === 'new'}); void pull({force: true}); return;}
            await load(file); pickedTurns = next.turns; open({id: next.id, step: 'append'});
        };
        const wait = setInterval(() => {if (!window.noteDriveStartupComplete || !document.querySelector('#note-list .note-item') && !noteDriveCloud?.state?.().loaded) return; clearInterval(wait); void ready();}, 200);
    }
    return {start, open, close, isOpen, paintDot, pull};
})();
function openAskModal() {noteAskInbox.open();}
function closeAskModal() {noteAskInbox.close();}
noteAskInbox.start();

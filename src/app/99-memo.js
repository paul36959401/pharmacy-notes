/* Source: 99-memo.js */
/* 備忘錄: notes ticked with the green check (from any subject) plus a free text box.
 * Saved in one small file in the Drive root (nd-memo.json), shared by all subjects and devices, with a
 * copy on this device so the checks show at once and it also works offline. Ticking never changes the
 * note itself (no new version, nothing in 編輯紀錄). Ticks stay until removed by hand.
 * Merging two devices: for each note the newer tick / untick wins; for the text, the newer text wins. */
const noteMemo = (() => {
    'use strict';
    const FILE = 'nd-memo.json', STORE = 'nd-memo', REVEAL = 'nd-memo-reveal';
    const KEEP_UNTICKED = 90 * 86400000;   // remembered for merging only
    const $ = id => document.getElementById(id);
    const currentBook = () => String(noteDriveBoot?.book || '');
    const keyOf = (book, id) => book + ':' + id;
    const parseKey = key => {const i = key.indexOf(':'); return {book: key.slice(0, i), id: key.slice(i + 1)};};
    const typing = node => !!(node?.isContentEditable || node?.closest?.('input,textarea,select,[role="textbox"],[role="combobox"]'));
    const CHECK_PATH = '<path d="M3 12l3-3 4 4 8-8 3 3-11 11Z"/>';
    let data = clean(readLocal()), pulledAt = 0, pushTimer = 0, pulling = null, saving = false, status = 'saved';

    function clean(raw) {
        const out = {notes: {}, text: '', textAt: 0};
        if (!raw || typeof raw !== 'object') return out;
        if (raw.notes && typeof raw.notes === 'object') {
            for (const [key, value] of Object.entries(raw.notes)) {
                const at = Number(value?.at) || 0;
                if (!at || !key.includes(':')) continue;
                out.notes[key] = {on: !!value.on, at, label: String(value.label || '').slice(0, 80)};
            }
        }
        if (typeof raw.text === 'string') out.text = raw.text.slice(0, 20000);
        out.textAt = Number(raw.textAt) || 0;
        return out;
    }
    // b wins ties, so this device's copy is kept when nothing is newer.
    function merge(a, b) {
        a = clean(a); b = clean(b);
        const notes = {...a.notes};
        for (const [key, value] of Object.entries(b.notes)) if (!notes[key] || value.at >= notes[key].at) notes[key] = value;
        const limit = Date.now() - KEEP_UNTICKED;
        for (const [key, value] of Object.entries(notes)) if (!value.on && value.at < limit) delete notes[key];
        const text = b.textAt >= a.textAt ? b : a;
        return {notes, text: text.text, textAt: text.textAt};
    }
    const canon = value => {const c = clean(value); return JSON.stringify({notes: Object.entries(c.notes).sort(([x], [y]) => x < y ? -1 : x > y ? 1 : 0), text: c.text, textAt: c.textAt});};
    function readLocal() {try {return JSON.parse(localStorage.getItem(STORE) || 'null');} catch (_) {return null;}}
    function storeLocal() {try {localStorage.setItem(STORE, JSON.stringify(data));} catch (_) {}}

    function checked(id, book = currentBook()) {return !!data.notes[keyOf(book, String(id))]?.on;}
    function hasContent() {return !!data.text.trim() || Object.values(data.notes).some(v => v.on);}
    function labelFor(note) {
        return note.title || notePlainText(note.text || '').replace(/\s+/g, ' ').trim().slice(0, 60) || '（沒有文字的筆記）';
    }
    function buttonHtml(id) {
        const on = checked(id), label = on ? '從備忘錄移除' : '放進備忘錄';
        return '<button type="button" class="note-memo-button" data-note-memo="' + escapeAttribute(id) + '" aria-pressed="' + on + '" aria-label="' + label + '" title="' + label + '" data-on-click="toggleNoteMemo" data-args="[' + inlineJsArgument(id) + ']">' +
            '<svg viewBox="0 0 24 24" fill="' + (on ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true" focusable="false">' + CHECK_PATH + '</svg></button>';
    }
    function paintButton(button) {
        const on = checked(button.dataset.noteMemo), label = on ? '從備忘錄移除' : '放進備忘錄';
        if (button.getAttribute('aria-pressed') === String(on)) return;
        button.setAttribute('aria-pressed', String(on));
        button.setAttribute('aria-label', label); button.title = label;
        button.querySelector('svg')?.setAttribute('fill', on ? 'currentColor' : 'none');
    }
    function paintAll() {document.querySelectorAll('#note-list .note-memo-button').forEach(paintButton);}
    function paintDot() {
        const button = $('dock-memo'), dot = button?.querySelector('.dock-memo-dot');
        if (!dot) return;
        dot.hidden = !hasContent();
        button.dataset.toolDetail = (hasContent() ? '裡面有東西 · ' : '') + 'M';
    }
    function setStatus(next) {
        status = next;
        const node = $('memo-status');
        if (node) node.textContent = {saved: '已存到雲端', saving: '儲存中…', local: '先存在這台裝置，連上網路後會上傳'}[status] || '';
    }

    /* ---------- cloud ---------- */
    function push(delay = 1200) {
        clearTimeout(pushTimer); setStatus('saving');
        pushTimer = setTimeout(() => {pushTimer = 0; void save();}, delay);
    }
    async function save() {
        if (saving) {push(600); return;}
        saving = true;
        try {
            const result = await noteDriveServer.rootJsonUpdate(FILE, current => ({...merge(current, data), updatedAt: new Date().toISOString()}));
            pulledAt = Date.now();
            apply(merge(result, data));
            if (!pushTimer) setStatus('saved');
        } catch (_) {if (!pushTimer) setStatus('local');}
        finally {saving = false;}
    }
    function flush() {if (pushTimer) {clearTimeout(pushTimer); pushTimer = 0; return save();} return Promise.resolve();}
    function pull(force = false, gap = 20000) {
        if (pulling) return pulling;
        if (!force && Date.now() - pulledAt < gap) return Promise.resolve();
        pulling = (async () => {
            try {
                const remote = await noteDriveServer.rootJsonRead(FILE);
                pulledAt = Date.now();
                const merged = merge(remote, data);
                apply(merged);
                // This device has ticks or text the cloud doesn't have yet (e.g. made offline).
                if (canon(merged) !== canon(remote)) push(300);
                else if (!pushTimer && !saving) setStatus('saved');
            } catch (_) {if (!pushTimer && !saving) setStatus('local');}
            finally {pulling = null;}
        })();
        return pulling;
    }
    function apply(next) {
        if (canon(next) === canon(data)) return;
        data = clean(next); storeLocal();
        paintAll(); paintDot();
        if (isOpen()) {
            renderList();
            const box = $('memo-text');
            if (document.activeElement !== box && box.value !== data.text) box.value = data.text;
        }
    }

    /* ---------- ticking ---------- */
    function toggle(id) {
        const note = resolveLinkedNote(id);
        if (!note) return;
        const on = !checked(note.id);
        data.notes[keyOf(currentBook(), String(note.id))] = {on, at: Date.now(), label: labelFor(note)};
        storeLocal();
        document.querySelectorAll('.note-memo-button[data-note-memo="' + CSS.escape(String(note.id)) + '"]').forEach(paintButton);
        paintDot();
        if (isOpen()) renderList();
        push();
    }
    function untick(keys) {
        const now = Date.now();
        for (const key of keys) if (data.notes[key]?.on) data.notes[key] = {...data.notes[key], on: false, at: now};
        storeLocal(); paintAll(); paintDot(); renderList(); push();
    }

    /* ---------- the window ---------- */
    const isOpen = () => !!$('memoModal')?.classList.contains('active');
    const dayKey = ms => {const d = new Date(ms); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();};
    function dayTitle(ms) {
        const d = new Date(ms), now = new Date(), yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        if (dayKey(ms) === dayKey(now.getTime())) return '今天';
        if (dayKey(ms) === dayKey(yesterday.getTime())) return '昨天';
        return (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate() + '（週' + '日一二三四五六'[d.getDay()] + '）';
    }
    function entries() {
        return Object.entries(data.notes).filter(([, v]) => v.on)
            .map(([key, v]) => ({key, ...parseKey(key), at: v.at, label: v.label}))
            .sort((a, b) => b.at - a.at);
    }
    function renderList() {
        const list = $('memo-list');
        if (!list) return;
        const items = entries();
        if (!items.length) {
            list.innerHTML = '<p class="memo-empty">還沒有打勾的筆記。按筆記左上角星號下面的勾勾，就會放進這裡。</p>';
            return;
        }
        const titles = new Map((noteDriveBoot?.books || []).map(b => [b.id, b.title])), here = currentBook();
        const days = new Map();
        for (const item of items) {const day = dayKey(item.at); if (!days.has(day)) days.set(day, []); days.get(day).push(item);}
        let html = '';
        for (const [day, group] of days) {
            html += '<section class="memo-day"><div class="memo-day-head"><h4>' + escapeHtml(dayTitle(group[0].at)) + '</h4>' +
                '<button type="button" data-memo-clear-day="' + escapeAttribute(day) + '">清除這一天</button></div><ul>';
            for (const item of group) {
                let label = item.label || '（沒有文字的筆記）', gone = false;
                if (item.book === here) {
                    const note = resolveLinkedNote(item.id);
                    if (note) label = labelFor(note); else if (notesData.length) {label = '（這則筆記已刪除）'; gone = true;}
                }
                html += '<li class="memo-item' + (gone ? ' memo-gone' : '') + '"><button type="button" class="memo-open" data-memo-open="' + escapeAttribute(item.key) + '"' + (gone ? ' disabled' : '') + '>' +
                    '<span class="memo-book">' + escapeHtml(titles.get(item.book) || item.book) + '</span><span class="memo-label">' + escapeHtml(label) + '</span></button>' +
                    '<button type="button" class="memo-remove" data-memo-remove="' + escapeAttribute(item.key) + '" aria-label="從備忘錄移除" title="從備忘錄移除">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg></button></li>';
            }
            html += '</ul></section>';
        }
        list.innerHTML = html;
    }
    function open() {
        const modal = $('memoModal');
        if (!modal || isOpen()) return;
        renderList();
        $('memo-text').value = data.text;
        setStatus(pushTimer || saving ? 'saving' : status);
        modal.classList.add('active');
        // No focus in the text box: on a phone that would pop up the keyboard just to look at the list.
        setTimeout(() => $('memo-title')?.focus({preventScroll: true}), 30);
        void pull(false, 15000);
    }
    function close() {
        if (!isOpen()) return;
        $('memoModal').classList.remove('active');
        if (document.activeElement?.closest?.('#memoModal')) document.activeElement.blur();
        void flush();
    }
    async function openEntry(key) {
        const item = parseKey(key);
        if (item.book === currentBook()) {
            const note = resolveLinkedNote(item.id);
            if (!note) return;
            close(); locateNote(note.id);
            return;
        }
        // Another subject: open it and show the note there.
        const select = $('drive-book');
        if (!select || select.disabled || ![...select.options].some(o => o.value === item.book)) return;
        try {sessionStorage.setItem(REVEAL, JSON.stringify({book: item.book, id: item.id, at: Date.now()}));} catch (_) {}
        await flush();
        close();
        select.value = item.book;
        select.dispatchEvent(new Event('change'));
        setTimeout(() => {if (select.value !== item.book && !select.disabled) showPreviewModeToast('這個科目還有內容在同步，等同步完成再切換。');}, 3000);
    }
    function revealPending() {
        let wanted = null;
        try {wanted = JSON.parse(sessionStorage.getItem(REVEAL) || 'null');} catch (_) {}
        if (!wanted || wanted.book !== currentBook() || Date.now() - wanted.at > 120000) return;
        const started = Date.now();
        const tick = () => {
            const note = window.noteDriveStartupComplete && document.querySelector('#note-list .note-item') ? resolveLinkedNote(wanted.id) : null;
            if (note) {try {sessionStorage.removeItem(REVEAL);} catch (_) {} locateNote(note.id); return;}
            if (Date.now() - started < 30000) setTimeout(tick, 300); else try {sessionStorage.removeItem(REVEAL);} catch (_) {}
        };
        tick();
    }

    function start() {
        const modal = $('memoModal');
        if (!modal) return;
        $('memo-list').addEventListener('click', event => {
            const opener = event.target.closest('[data-memo-open]'), remover = event.target.closest('[data-memo-remove]'), day = event.target.closest('[data-memo-clear-day]');
            if (opener) void openEntry(opener.dataset.memoOpen);
            else if (remover) untick([remover.dataset.memoRemove]);
            else if (day) {
                const keys = entries().filter(item => dayKey(item.at) === day.dataset.memoClearDay).map(item => item.key);
                const title = day.closest('.memo-day')?.querySelector('h4')?.textContent || '這一天';
                if (keys.length && confirm('要把「' + title + '」的 ' + keys.length + ' 則筆記從備忘錄移除嗎？\n（只是拿掉勾勾，筆記本身不會刪除）')) untick(keys);
            }
        });
        $('memo-text').addEventListener('input', event => {
            data.text = event.target.value.slice(0, 20000); data.textAt = Date.now();
            storeLocal(); paintDot(); push(1500);
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && isOpen() && !event.isComposing) {event.preventDefault(); close(); return;}
            if (event.key?.toLowerCase() !== 'm' || event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.keyCode === 229 || event.repeat) return;
            if (typing(event.target) || typing(document.activeElement)) return;
            if (isOpen()) {event.preventDefault(); close(); return;}
            if (!window.noteDriveStartupComplete || document.querySelector('.modal-overlay.active') || $('imageViewer')?.classList.contains('active') || document.querySelector('.container')?.inert) return;
            event.preventDefault(); open();
        });
        // Coming back to this window (e.g. from the exam site next to it): pick up changes from other devices.
        window.addEventListener('focus', () => void pull(false, 60000));
        document.addEventListener('visibilitychange', () => {if (document.hidden) void flush(); else void pull(false, 60000);});
        window.addEventListener('pagehide', () => void flush());
        const first = () => setTimeout(() => void pull(true), 2500);
        if (window.noteDriveStartupComplete) first();
        else window.addEventListener('note-drive-state', function once(event) {if (event.detail?.loaded) {removeEventListener('note-drive-state', once); first();}});
        revealPending();
    }
    return {start, open, close, toggle, checked, buttonHtml, paintDot, pull, flush, merge, isOpen};
})();
function toggleNoteMemo(id) {noteMemo.toggle(id);}
function openMemoModal() {noteMemo.open();}
function closeMemoModal() {noteMemo.close();}
noteMemo.start();

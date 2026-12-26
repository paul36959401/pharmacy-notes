/* Long notes (v64). The owner has notes of 20 000–70 000 characters, 30–60 screens high. Three things for them:
 *  - 記住看到哪裡: turning to another note and back, ↩, or opening the site again goes on where he was reading (one note per page).
 *    Kept on this device only (localStorage nd-reading-<book>, 30 notes at most): the way to the paragraph under the search bar
 *    plus its first letters, so it is found again after the note was changed. Only notes higher than 1.5 windows.
 *  - 目錄: a small button outside the bottom bar (left; ↩ 回 87 stands on the right), so no other button moves. The list is read from the
 *    note as it is on the screen: real headings, bold lines in larger letters, 摺疊區 titles, bold lines of their own.
 *  - Turning the page: what lies far below is laid out right after the first picture is on the screen (`later`), not before.
 * All of this is about the screen: nothing here ever changes a note. */
const noteLong = (() => {
    'use strict';
    const BLOCK = 'div,p,li,ul,ol,h1,h2,h3,h4,h5,h6,summary,details,table,blockquote,pre';
    const KEY = 'nd-reading-' + noteDriveBoot.book, MAX = 30, KEEP_MS = 60 * 86400000, REMIND_MS = 10 * 60000;
    const $ = id => document.getElementById(id);
    const textOf = id => id && document.querySelector('#note-list > .note-item[data-id="' + CSS.escape(id) + '"] .note-text');
    const barBottom = () => Math.max(0, document.querySelector('.top-bar')?.getBoundingClientRect().bottom || 0);
    const open = () => !!document.querySelector('.modal-overlay.active');
    const searching = () => !!$('search-input').value.trim();
    const start = node => node.textContent.slice(0, 160).replace(/\s+/g, '').slice(0, 24);

    /* ---------- the place in a note ---------- */
    let places = null, shownId = '', shownAt = 0, acted = false, moved = false, timer = 0, resuming = true;
    function read() {
        if (!places) {try {places = JSON.parse(localStorage.getItem(KEY) || '{}') || {};} catch (_) {places = {};}}
        return places;
    }
    function keep(id, place) {
        const all = read(); if (place) all[id] = place; else if (all[id]) delete all[id]; else return;
        const list = Object.entries(all).filter(([, p]) => Date.now() - p.at < KEEP_MS).sort((a, b) => b[1].at - a[1].at).slice(0, MAX);
        places = Object.fromEntries(list);
        try {localStorage.setItem(KEY, JSON.stringify(places));} catch (_) {}
    }
    const known = id => {const p = id && read()[id]; return p && Date.now() - p.at < KEEP_MS && Array.isArray(p.way) ? p : null;};
    /* The paragraph right under the search bar. null = at (or near) the beginning. */
    function look(text) {
        const box = text.getBoundingClientRect(), y = barBottom() + 2;
        if (box.height < innerHeight * 1.5 || y - box.top < innerHeight * .4) return null;
        const way = []; let node = text;
        for (;;) {
            let next = null, at = -1;
            for (let i = 0; i < node.children.length; i++) {
                const kid = node.children[i]; if (!kid.matches(BLOCK)) continue;
                const r = kid.getBoundingClientRect(); if (!r.height) continue;
                if (r.top > y) break; next = kid; at = i;
            }
            if (!next) break;
            way.push(at); node = next; if (node.localName === 'table') break;
        }
        if (!way.length) return {way, start: '', y: Math.round(y - box.top), h: Math.round(box.height), at: Date.now()};
        const r = node.getBoundingClientRect();
        return {way, start: start(node), y: Math.round(y - r.top), h: Math.round(r.height), at: Date.now()};
    }
    function find(text, place) {
        let node = text; for (const i of place.way) {const next = node.children[i]; if (!next) break; node = next;}
        if (node === text || start(node) === place.start) return node;
        // The note was changed in the meantime: the same words, nearest to where they were.
        const all = [...text.querySelectorAll(BLOCK)], was = all.indexOf(node), same = place.start.length > 3 ? all.map((el, i) => [el, i]).filter(([el]) => start(el) === place.start) : [];
        // (Of boxes in boxes with the same words the innermost counts.)
        return same.sort((a, b) => Math.abs(a[1] - was) - Math.abs(b[1] - was) || b[1] - a[1])[0]?.[0] || node;
    }
    function note() {   // write down where he is now
        clearTimeout(timer); timer = 0;
        if (!moved || !acted || searching() || open() || noteBrowse.isFlipping() || noteBrowse.single() !== shownId) return;
        const text = textOf(shownId); if (!text) return;
        moved = false; keep(shownId, look(text));
    }
    /* Before another note is shown (the old one is still on the screen). resume = go on where he was in the next one. */
    function leave(resume = false) {if (timer || moved) note(); resuming = resume; noteCloudNews.untell();}
    /* Called instead of going to the beginning; false = there is nothing to go on with. */
    function resume() {
        const id = noteBrowse.single(), place = known(id), text = place && !searching() && !randomDrawState.active && textOf(id);
        if (!text) return false;
        const node = noteAnswers.standIn(find(text, place));
        for (let fold = node.closest('details'); fold && text.contains(fold); fold = fold.parentElement.closest('details')) fold.open = true;
        const go = () => {
            const r = node.getBoundingClientRect(), off = place.h > 0 && r.height ? place.y * Math.min(1, r.height / place.h) : place.y;
            const top = Math.max(0, scrollY + r.top + off - barBottom() - 2); if (Math.abs(top - scrollY) > 2) window.scrollTo({top, behavior: 'instant'});
        };
        go(); if (scrollY < innerHeight * .3) return false;
        // Formulas and pictures above may still change their height: put it right once, unless he has moved already.
        setTimeout(() => {if (!acted && node.isConnected && shownId === id && !open()) go();}, 350);
        if (Date.now() - place.at > REMIND_MS) noteCloudNews.tell('接著上次看到的地方', '從頭看', () => {acted = moved = true; noteBrowse.toStart(); note();}, {seconds: 7});
        return true;
    }

    /* ---------- what lies far below comes a moment later ---------- */
    let waiting = [], idle = 0;
    const soon = fn => typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, {timeout: 250}) : setTimeout(fn, 30);
    const cancel = id => typeof cancelIdleCallback === 'function' ? cancelIdleCallback(id) : clearTimeout(id);
    const show = part => {part.classList.remove('note-later'); part.style.removeProperty('contain-intrinsic-block-size'); if (!part.classList.length) part.removeAttribute('class'); if (!part.style.length) part.removeAttribute('style');};
    /* All at once: before a jump, printing, the end of the note. */
    function finish() {cancel(idle); idle = 0; const all = waiting; waiting = []; for (const [part] of all) if (part.isConnected) show(part);}
    /* Before the note is put on the page. */
    function prepare(item, id) {
        const text = item.querySelector('.note-text'); if (!text || text.textContent.length < 6000 || searching() || !noteBrowse.single()) return;
        const parts = [], small = innerWidth <= 650, letters = small ? 20 : 42;
        (function split(box) {
            for (const el of box.children) {
                if (!el.matches(BLOCK) || el.hasAttribute('data-answer-tucked')) continue;
                if (el.matches('div,ul,ol,li,details[open]') && !el.matches('.note-table-block') && el.textContent.length > 900) split(el);
                else if (!el.parentElement.matches('details') || el.localName !== 'summary') parts.push(el);
            }
        })(text);
        if (parts.length < 40 || text.querySelector('.image-align-left, .image-align-right')) return;   // (text beside a picture runs on over several paragraphs)
        // Everything down to the place where he goes on reading, and three windows after it, is there at once.
        let from = 0; const place = resuming && known(id);
        if (place) {const node = find(text, place); from = Math.max(0, parts.findIndex(p => p === node || p.contains(node) || node.contains(p)));}
        let room = innerHeight * 3;
        for (let i = from; i < parts.length; i++) {
            const part = parts[i], height = Math.ceil((part.textContent.length || 1) / letters) * 28 + part.querySelectorAll('img').length * 260 + part.querySelectorAll('tr').length * 14;
            if (room > 0) {room -= height; continue;}
            part.classList.add('note-later'); part.style.containIntrinsicBlockSize = height + 'px'; waiting.push([part, height]);
        }
    }
    function goOn() {
        idle = 0; if (noteBrowse.isFlipping()) {idle = soon(goOn); return;}
        let height = 0; while (waiting.length && height < 6000) {const [part, h] = waiting.shift(); if (part.isConnected) {show(part); height += h;}}
        if (waiting.length) idle = soon(goOn); else outline();
    }

    /* ---------- 目錄 ---------- */
    let heads = [], button = null, panel = null, frame = 0;
    const LINE = 'div,p,li,h1,h2,h3,h4,h5,h6,summary', LIMIT = 46;
    /* The first line of a block: its words, and the elements that carry them. */
    function firstLine(el) {
        let words = ''; const carriers = [];
        const take = node => {
            for (const kid of node.childNodes) {
                if (kid.nodeType === 3) {if (kid.data.trim()) {words += kid.data; carriers.push([kid.parentElement, kid.data.trim().length]);} else if (words) words += ' '; if (words.length > LIMIT + 30) return false; continue;}
                if (kid.nodeType !== 1 || kid.matches('button,.inline-image-controls,script,style')) continue;
                if (kid.localName === 'br' || kid.matches(BLOCK) || kid.localName === 'img') {if (words.trim()) return false; if (kid.matches(BLOCK)) return false; continue;}
                if (kid.matches('[data-note-math]')) {words += ' … '; continue;}
                if (take(kid) === false) return false;
            }
            return true;
        };
        take(el); return {words: words.replace(/\s+/g, ' ').trim(), carriers};
    }
    function collect(text) {
        const lines = [], weight = new Map();
        for (const el of text.querySelectorAll(LINE)) {
            if (el.closest('table, [data-note-math], [data-answer-tucked]')) continue;
            const fold = el.closest('details:not([open])'); if (fold && !(el.localName === 'summary' && el.parentElement === fold && !fold.parentElement.closest('details:not([open])'))) continue;
            const {words, carriers} = firstLine(el); if (!words) continue;
            const styles = carriers.map(([node]) => getComputedStyle(node)), sizes = styles.map(s => Math.round(parseFloat(s.fontSize) * 2) / 2), size = Math.min(...sizes);
            weight.set(size, (weight.get(size) || 0) + words.length);
            if (words.length > LIMIT) continue;
            lines.push({el, words, size, bold: styles.every(s => Number(s.fontWeight) >= 600), tag: el.localName});
        }
        const normal = [...weight].sort((a, b) => b[1] - a[1])[0]?.[0] || 17;
        let found = lines.map(line => {
            const large = line.size >= normal * 1.08, mark = /^(?:第?[一二三四五六七八九十百]+[、章節.．]|[【《〔■◆])/.test(line.words);
            const kind = /^h[1-6]$/.test(line.tag) ? 'h' : line.tag === 'summary' ? 'fold' : large && (line.bold || line.size >= normal * 1.35) ? 'large' : line.bold && (line.tag !== 'li' || mark) ? 'bold' : '';
            return {...line, kind};
        }).filter(line => line.kind && !/[。；;，,]$/.test(line.words) && !/^[(（][A-Ea-e][)）]/.test(line.words) && /[\p{L}\p{N}]/u.test(line.words));
        // Larger letters = higher up. Sizes that differ by less than a point are the same level.
        const steps = []; for (const size of [...new Set(found.filter(line => line.kind !== 'fold').map(line => line.size))].sort((a, b) => b - a)) if (!steps.length || steps.at(-1) - size >= 1) steps.push(size);
        const level = line => line.kind === 'fold' ? 0 : steps.findIndex(size => line.size > size - 1);
        found = found.map(line => {let deep = 0; for (let f = line.el.parentElement.closest('details'); f && text.contains(f); f = f.parentElement.closest('details')) deep++; if (line.kind === 'fold') deep--; return {...line, level: level(line), deep};});
        for (let top = steps.length; found.length > 120 && top > 0; top--) found = found.filter(line => line.level < top || line.kind === 'fold');   // very many: only the main ones
        const used = [...new Set(found.map(line => line.level))].sort((a, b) => a - b);
        return found.map(line => ({el: line.el, words: line.words.replace(/[：:]$/, ''), level: Math.min(3, used.indexOf(line.level) + line.deep)}));
    }
    /* Is there something to list for the note on the screen? */
    function outline() {
        const text = textOf(noteBrowse.single()), high = text && text.getBoundingClientRect().height > innerHeight * 1.5;
        heads = high ? collect(text) : [];
        if (heads.length < 3) heads = [];
        if (!button) return;
        if (button.hidden === !!heads.length) {button.hidden = !heads.length; noteSearchNavigation.layoutDock();}
        if (!heads.length) close(); else if (panel && !panel.hidden) draw();
    }
    const current = () => {const y = barBottom() + 24; let at = -1; heads.forEach((head, i) => {const r = head.el.getBoundingClientRect(); if (r.height && r.top <= y) at = i;}); return at;};
    function paint() {
        frame = 0; if (!panel || panel.hidden) return;
        const at = current(); panel.querySelectorAll('button[data-head]').forEach((row, i) => {
            if (i === at) {if (row.getAttribute('aria-current') !== 'true') {row.setAttribute('aria-current', 'true'); row.scrollIntoView({block: 'nearest'});}} else row.removeAttribute('aria-current');
        });
    }
    function draw() {
        const list = panel.querySelector('.note-outline-list'), top = list.scrollTop;
        list.replaceChildren(...heads.map((head, i) => {const row = document.createElement('button'); row.type = 'button'; row.dataset.head = i; row.dataset.level = head.level; row.textContent = head.words; return row;}));
        list.scrollTop = top; paint();
    }
    function place() {
        const phone = innerWidth <= 650, dock = $('note-reader-dock').getBoundingClientRect(), at = button.getBoundingClientRect();
        panel.style.bottom = Math.round(innerHeight - Math.min(dock.top, at.top) + 8) + 'px';
        // Computer: in the empty space left of the text when that is wide enough (half of his 27-inch screen is), else above the button.
        const text = textOf(noteBrowse.single())?.getBoundingClientRect().left || 0, beside = !phone && text >= 250, width = beside ? Math.min(320, text - 20) : 320;
        panel.style.width = phone ? '' : Math.round(width) + 'px';
        panel.style.left = phone ? '' : Math.round(beside ? text - 12 - width : Math.max(8, Math.min(at.left, innerWidth - 328))) + 'px';
        panel.style.maxHeight = Math.round(Math.min(phone ? innerHeight * .55 : 620, Math.min(dock.top, at.top) - barBottom() - 20)) + 'px';
    }
    function toggle() {if (panel && !panel.hidden) return close(); finish(); outline(); if (!heads.length) return; panel.hidden = false; button.setAttribute('aria-expanded', 'true'); draw(); place(); paint();}
    function close() {if (!panel || panel.hidden) return; const inside = panel.contains(document.activeElement); panel.hidden = true; button.setAttribute('aria-expanded', 'false'); if (inside) button.focus({preventScroll: true});}
    function jump(i) {
        const head = heads[i]; if (!head?.el.isConnected) return outline();
        for (let fold = head.el.parentElement.closest('.note-text details'); fold; fold = fold.parentElement.closest('.note-text details')) if (!fold.querySelector(':scope > summary')?.contains(head.el)) fold.open = true;
        noteAppearance.showTopBar(); savedNoteFocusSession++; acted = moved = true;
        window.scrollTo({top: Math.max(0, scrollY + head.el.getBoundingClientRect().top - (document.querySelector('.top-bar')?.offsetHeight || 0) - 14), behavior: 'instant'});
        head.el.classList.remove('note-outline-hit'); void head.el.offsetWidth; head.el.classList.add('note-outline-hit');
        setTimeout(() => {head.el.classList.remove('note-outline-hit'); if (!head.el.classList.length) head.el.removeAttribute('class');}, 1500);
        // The list stays open while there is room beside the text, so he can go from one part to the next.
        const text = textOf(noteBrowse.single()); if (innerWidth <= 650 || text && panel.getBoundingClientRect().right > text.getBoundingClientRect().left + 4) close(); else paint();
    }
    function buildButton(icon) {
        button = document.createElement('button'); button.id = 'dock-outline'; button.type = 'button'; button.hidden = true;
        button.setAttribute('aria-label', '目錄'); button.setAttribute('aria-expanded', 'false'); button.dataset.toolLabel = '目錄'; button.dataset.toolDetail = '這則筆記的標題，點一下就跳過去';
        button.innerHTML = icon('<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01" stroke-width="2.6"/>') + '<span class="dock-outline-word">目錄</span>';
        button.addEventListener('click', toggle);
        panel = document.createElement('div'); panel.id = 'note-outline'; panel.hidden = true; panel.setAttribute('role', 'navigation'); panel.setAttribute('aria-label', '這則筆記的目錄');
        panel.innerHTML = '<div class="note-outline-list"></div>';
        panel.addEventListener('click', event => {const row = event.target.closest('button[data-head]'); if (row) jump(Number(row.dataset.head));});
        document.body.append(panel);
        document.addEventListener('pointerdown', event => {if (!panel.hidden && !panel.contains(event.target) && !button.contains(event.target)) close();}, true);
        window.addEventListener('keydown', event => {if (event.key === 'Escape' && !panel.hidden && !open()) {event.preventDefault(); event.stopImmediatePropagation(); close();}}, true);
        window.addEventListener('resize', () => {if (!panel.hidden) place();}, {passive: true});
        return button;
    }

    /* ---------- every time the list was drawn ---------- */
    function shown() {
        const id = noteBrowse.single();
        if (id !== shownId) {shownId = id; shownAt = performance.now(); acted = moved = false; close();}
        cancel(idle); waiting = waiting.filter(([part]) => part.isConnected); idle = soon(waiting.length ? goOn : () => {idle = 0; if (noteBrowse.isFlipping()) {idle = soon(goOn); return;} outline();});
        if (resuming && first && id) {first = false; requestAnimationFrame(resume);}   // the site was just opened
        resuming = false;
    }
    let first = true;

    try {history.scrollRestoration = 'manual';} catch (_) {}   // the notes come after the page: the browser would only guess
    const act = event => {if (event.isTrusted !== false) acted = true;};
    for (const type of ['wheel', 'touchmove', 'keydown', 'pointerdown']) window.addEventListener(type, act, {passive: true, capture: true});
    window.addEventListener('scroll', () => {
        if (panel && !panel.hidden && !frame) frame = requestAnimationFrame(paint);
        if (!shownId || performance.now() - shownAt < 250) return;
        moved = true; clearTimeout(timer); timer = setTimeout(note, 300);
    }, {passive: true});
    window.addEventListener('pagehide', note); document.addEventListener('visibilitychange', () => {if (document.hidden) note();});
    window.addEventListener('beforeprint', finish);
    window.addEventListener('keydown', event => {if (event.key === 'End' || event.key === 'F3') finish();}, true);
    return {leave, resume, prepare, shown, finish, buildButton, outline};
})();

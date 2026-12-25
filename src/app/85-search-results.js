/* Source: 85-search-results.js */
/* 搜尋結果清單 (v70): with one note per page the owner had to leaf through every found note (代謝: 107). 「找到 19 則筆記 ▾」 in the bottom bar opens a list:
 * number, title (or the first line), how often, and up to two lines with the word. A line goes exactly there, the title to the beginning of the note.
 * It opens only when asked for. What it shows is made note by note while the list is open, so searching itself is as fast as before. */
const noteSearchResults = (() => {
    'use strict';
    const FIRST = 14, SLICE_MS = 8;
    let button = null, panel = null, list = null, term = '', notes = [], current = '', drawn = {term: '', notes: []}, made = 0, job = 0;
    const isOpen = () => !!panel && !panel.hidden;
    const same = (a, b) => a.length === b.length && a.every((note, i) => note === b[i]);
    const cancel = () => {if (job) cancelAnimationFrame(job); job = 0;};

    function row(note) {
        const found = noteSearchNavigation.places(note, term), box = document.createElement('div'); box.className = 'search-result'; box.dataset.id = String(note.id);
        const head = document.createElement('button'); head.type = 'button'; head.className = 'search-result-head'; head.dataset.go = '';
        head.innerHTML = '<b>' + (notesData.indexOf(note) + 1) + '</b><span' + (found.named ? '' : ' class="search-result-first"') + '>' + found.title + '</span>' + (found.count > 1 ? '<small>' + found.count + (found.more ? '+' : '') + ' 處</small>' : '');
        box.append(head, ...found.lines.map(line => {
            const button = document.createElement('button'); button.type = 'button'; button.className = 'search-result-line'; button.dataset.go = line.hit ?? '';
            button.innerHTML = (line.picture ? '<i class="fas fa-image" role="img" aria-label="圖片裡的字"></i>' : '') + '<span>' + line.html + '</span>'; return button;
        }));
        return box;
    }
    /* The first ones at once (at least as far as the note on the screen), the others in small pieces between two pictures of the screen. */
    function draw() {
        cancel(); drawn = {term, notes}; made = 0; list.replaceChildren(); list.scrollTop = 0;
        const at = notes.findIndex(note => String(note.id) === current), start = Math.min(notes.length, Math.max(FIRST, at + 8)), part = document.createDocumentFragment();
        while (made < start) part.append(row(notes[made++])); list.append(part);
        const goOn = () => {
            job = 0; const until = performance.now() + SLICE_MS, more = document.createDocumentFragment();
            while (made < notes.length && performance.now() < until) more.append(row(notes[made++]));
            list.append(more); if (made < notes.length) job = requestAnimationFrame(goOn);
        };
        if (made < notes.length) job = requestAnimationFrame(goOn);
    }
    function paint(reveal = false) {
        for (const box of list.children) {const on = box.dataset.id === current; if (on !== (box.getAttribute('aria-current') === 'true')) {if (on) box.setAttribute('aria-current', 'true'); else box.removeAttribute('aria-current');} if (on && reveal) box.scrollIntoView({block: 'nearest'});}
    }
    /* Computer: in the empty space left of the note when that is wide enough, else above the button. Phone: the lower half of the screen. */
    let beside = false;
    function place() {
        const phone = innerWidth <= 650, dock = document.getElementById('note-reader-dock').getBoundingClientRect(), at = button.getBoundingClientRect(), card = document.querySelector('#note-list .note-item')?.getBoundingClientRect().left || 0;
        beside = !phone && card >= 350; const width = beside ? Math.min(430, card - 24) : 430, top = Math.max(0, document.querySelector('.top-bar')?.getBoundingClientRect().bottom || 0);
        panel.style.width = phone ? '' : width + 'px'; panel.style.left = phone ? '' : Math.round(beside ? card - 12 - width : Math.max(8, Math.min(at.left - 40, innerWidth - width - 8))) + 'px';
        panel.style.bottom = Math.round(innerHeight - dock.top + 8) + 'px'; panel.style.maxHeight = Math.round(Math.min(phone ? innerHeight * .6 : 640, dock.top - top - 20)) + 'px';
    }
    /* Called by the search bar whenever something changed. */
    function refresh(nextTerm, nextNotes, id) {
        term = nextTerm; notes = nextNotes; current = id || noteBrowse.single(); if (!isOpen()) return;
        if (!term || !notes.length) return close(); if (drawn.term !== term || !same(drawn.notes, notes)) draw(); paint(true);
    }
    function open() {
        if (!term || !notes.length || document.querySelector('.modal-overlay.active')) return;
        current = noteBrowse.single() || current; panel.hidden = false; button.setAttribute('aria-expanded', 'true');
        place(); if (drawn.term !== term || !same(drawn.notes, notes)) draw(); paint(true);
    }
    function close() {if (!isOpen()) return; const inside = panel.contains(document.activeElement); panel.hidden = true; cancel(); if (made < drawn.notes.length) drawn = {term: '', notes: []}; button.setAttribute('aria-expanded', 'false'); if (inside) button.focus({preventScroll: true});}
    function toggle() {if (isOpen()) close(); else open();}
    function initialize(from) {
        button = from; panel = document.createElement('div'); panel.id = 'search-results'; panel.hidden = true; panel.setAttribute('role', 'navigation'); panel.setAttribute('aria-label', '搜尋結果');
        list = document.createElement('div'); list.className = 'search-results-list'; panel.append(list); document.body.append(panel);
        list.addEventListener('click', event => {
            const press = event.target.closest('button[data-go]'), id = press?.closest('.search-result')?.dataset.id; if (!id) return;
            const go = press.dataset.go; if (!noteSearchNavigation.goTo(id, go === '' ? null : go === 'picture' ? go : Number(go))) return;
            current = id; if (beside) paint(); else close();   // it stays only where it hides nothing
        });
        document.addEventListener('pointerdown', event => {if (isOpen() && !panel.contains(event.target) && !event.target.closest?.('#note-search-navigation')) close();}, true);
        window.addEventListener('keydown', event => {if (event.key === 'Escape' && isOpen() && !document.querySelector('.modal-overlay.active')) {event.preventDefault(); event.stopImmediatePropagation(); close();}}, true);
        window.addEventListener('resize', () => {if (isOpen()) place();}, {passive: true});
    }
    return {initialize, refresh, toggle, open, close, isOpen};
})();

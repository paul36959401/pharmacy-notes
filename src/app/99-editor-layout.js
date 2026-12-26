/* Source: 99-editor-layout.js */
/* The editor window (v47).
 *  - Computer: as wide as the reading card, text wraps at the same places as when reading; one toolbar row that
 *    stays put while the text scrolls; the window starts at the same height every time, so the buttons never move.
 *  - Phone (up to 650 px): the whole screen above the on-screen keyboard; the toolbar sits right on top of the
 *    keyboard with the 8 buttons used most, ⋯ opens the others.
 *  - ⋯ on the computer (v56): a small list under the button with the tools that are rarely used (斜體、數字編號、連結筆記、
 *    公式) and the way to the shortcuts, which are explained in one place only: 使用說明書 (assets/manual.json).
 *  - Colour palette for mouse and finger (the ▾ next to 文字色／螢光筆; on phones it opens with the button itself):
 *    the same fixed colours as Alt+F / Alt+H, then the owner's saved colours.
 * noteOpenAt: a double click on a note opens the editor at the very words that were clicked; closing the editor of a long note
 * leaves the page at the line that was being written. */
const noteEditorLayout = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const phone = window.matchMedia('(max-width: 650px)');
    const LABEL = {textColor: '文字色', bgColor: '螢光筆'}, MEMORY = {textColor: 'text-color-memory', bgColor: 'bg-color-memory'};
    let modal, editor, palette, openFor = '', fitFrame = 0;
    const isOpen = () => modal.classList.contains('active');

    /* ---------- width: same line breaks as the reading page ---------- */
    function matchReading() {
        checkTall();
        if (phone.matches) return;
        // (the width differs a little between notes: number 9. is narrower than 10.)
        const own = editingNoteId != null && findRenderedNoteElement(editingNoteId)?.querySelector('.note-text');
        const text = own?.offsetWidth ? own : [...document.querySelectorAll('#note-list .note-text')].find(el => el.offsetWidth);
        if (text) modal.style.setProperty('--note-text-width', Math.round(text.getBoundingClientRect().width * 10) / 10 + 'px');
        modal.style.setProperty('--editor-scrollbar', Math.max(0, editor.offsetWidth - editor.clientWidth - 3) + 'px');
    }

    /* A long note: the window keeps its full height by itself. (While it is sized by its text, the browser measures the
       whole text again after every key, about 6 ms for a long note.) Looks the same, only the sizing differs. */
    let tallTimer = 0;
    function checkTall() {
        const tall = !phone.matches && editor.scrollHeight > editor.clientHeight + 1;
        if (tall !== modal.classList.contains('tall-note')) modal.classList.toggle('tall-note', tall);
    }
    const checkTallSoon = () => {clearTimeout(tallTimer); tallTimer = setTimeout(() => {if (isOpen()) checkTall();}, 250);};

    /* ---------- phone: fit the part of the screen that the keyboard leaves free ---------- */
    function caretRect() {
        const selection = getSelection(); if (!selection?.rangeCount || !editor.contains(selection.focusNode)) return null;
        const range = document.createRange(); range.setStart(selection.focusNode, selection.focusOffset);
        const rect = range.getClientRects()[0] || (selection.focusNode.nodeType === 1 ? selection.focusNode.childNodes[selection.focusOffset] || selection.focusNode : selection.focusNode.parentElement)?.getBoundingClientRect?.();
        return rect && (rect.height || rect.top) ? rect : null;
    }
    function keepCaretVisible() {
        if (document.activeElement !== editor && !editor.contains(document.activeElement)) return;
        const rect = caretRect(); if (!rect) return;
        const box = editor.getBoundingClientRect(), below = rect.bottom + 10 - box.bottom, above = box.top + 6 - rect.top;
        if (below > 0) editor.scrollTop += below; else if (above > 0) editor.scrollTop -= above;
    }
    function fit() {
        const view = window.visualViewport;
        if (!phone.matches || !isOpen() || !view || view.scale > 1.02) return;
        const height = Math.round(view.height), top = Math.round(view.offsetTop), before = modal.style.getPropertyValue('--editor-height');
        modal.style.setProperty('--editor-height', height + 'px');
        modal.style.setProperty('--editor-top', top + 'px');
        modal.classList.toggle('keyboard-up', innerHeight - height > 120 || screen.height - height > 330);
        if (before !== height + 'px') {placePalette(); requestAnimationFrame(keepCaretVisible);}
    }
    const fitSoon = () => {cancelAnimationFrame(fitFrame); fitFrame = requestAnimationFrame(fit);};
    // Phone: the other buttons stay open until ⋯ is tapped again (remembered). Computer: a small list that closes by itself.
    function setMore(open) {
        modal.classList.toggle('more-tools', open);
        try {localStorage.setItem('nd-editor-more', open ? '1' : '0');} catch (_) {}
        requestAnimationFrame(keepCaretVisible); placePalette(); markMore();
    }
    function setList(open) {if (modal.classList.contains('more-list') !== open) {modal.classList.toggle('more-list', open); markMore();}}
    const markMore = () => $('editor-more-tools').setAttribute('aria-expanded', String(modal.classList.contains(phone.matches ? 'more-tools' : 'more-list')));
    function setupMore() {
        const button = $('editor-more-tools'), list = $('editor-more-list');
        for (const el of [button, list]) el.addEventListener('mousedown', event => event.preventDefault());   // the caret stays where it is
        button.addEventListener('click', () => {if (phone.matches) setMore(!modal.classList.contains('more-tools')); else {hidePalette(); setList(!modal.classList.contains('more-list'));}});
        list.addEventListener('click', event => {if (event.target.closest('button')) setList(false);});
        $('editor-help').addEventListener('click', () => {rememberEditorSelection(); void noteManual.open('features', {section: '編輯快捷鍵'});});
        window.addEventListener('pointerdown', event => {if (!event.target.closest?.('.editor-more')) setList(false);}, true);
        window.addEventListener('keydown', event => {
            if (!modal.classList.contains('more-list')) return;
            if (event.key === 'Escape') {event.preventDefault(); event.stopImmediatePropagation();}
            setList(false);
        }, true);
        try {if (localStorage.getItem('nd-editor-more') === '1') setMore(true);} catch (_) {}
        phone.addEventListener?.('change', () => {setList(false); markMore();});
        markMore();
    }

    /* ---------- palette ---------- */
    function anchor() {return modal.querySelector('[data-palette-open="' + openFor + '"]')?.closest('.color-control');}
    function placePalette() {
        if (!openFor) return;
        const box = anchor()?.getBoundingClientRect(); if (!box) return;
        const view = window.visualViewport, top = view?.offsetTop || 0, bottom = top + (view?.height || innerHeight), width = palette.offsetWidth, height = palette.offsetHeight;
        palette.style.left = Math.max(8, Math.min(box.left, innerWidth - width - 8)) + 'px';
        palette.style.top = Math.max(top + 6, phone.matches || box.bottom + 6 + height > bottom - 6 ? box.top - height - 8 : box.bottom + 6) + 'px';
    }
    function drawPalette() {
        const now = $(openFor).value.toLowerCase(), fixed = palette.querySelector('.editor-palette-fixed');
        palette.querySelector('strong').textContent = LABEL[openFor];
        fixed.replaceChildren(...editorFixedColorRows(openFor).map(colours => {
            const row = document.createElement('div');
            row.append(...colours.map(colour => {
                const swatch = document.createElement('button'), name = editorFixedColorName(openFor, colour) || colour;
                swatch.type = 'button'; swatch.className = 'editor-palette-swatch' + (colour === now ? ' active' : ''); swatch.dataset.colour = colour;
                swatch.style.backgroundColor = colour; swatch.title = name; swatch.setAttribute('aria-label', LABEL[openFor] + ' ' + name);
                return swatch;
            }));
            return row;
        }));
        for (const id in MEMORY) $(MEMORY[id]).hidden = id !== openFor;
    }
    function showPalette(pickerId) {
        rememberEditorSelection();
        openFor = pickerId; drawPalette(); palette.hidden = false; placePalette();
        if (phone.matches) {
            // The selected words stay in sight above the palette.
            modal.style.setProperty('--editor-room', palette.offsetHeight + 'px');
            const selection = getSelection(), rect = selection?.rangeCount && editor.contains(selection.anchorNode) ? selection.getRangeAt(0).getBoundingClientRect() : null;
            if (rect?.height) {const over = Math.min(rect.bottom + 12 - palette.getBoundingClientRect().top, rect.top - editor.getBoundingClientRect().top - 6); if (over > 0) editor.scrollTop += over;}
        }
        for (const button of modal.querySelectorAll('[data-palette-open]')) button.setAttribute('aria-expanded', String(button.dataset.paletteOpen === pickerId));
    }
    function hidePalette() {
        if (!openFor) return;
        openFor = ''; palette.hidden = true; endEditorColorMemoryManagement(); modal.style.removeProperty('--editor-room');
        for (const button of modal.querySelectorAll('[data-palette-open]')) button.setAttribute('aria-expanded', 'false');
    }
    function setupPalette() {
        palette.addEventListener('mousedown', event => event.preventDefault());   // the selected text stays selected
        palette.addEventListener('click', event => {
            const swatch = event.target.closest('.editor-palette-swatch');
            if (swatch) applyRememberedEditorColor(openFor, swatch.dataset.colour);
            if (event.target.closest('#editor-palette-custom')) {const input = $(openFor); try {input.showPicker();} catch (_) {input.click();} return;}
            if (openFor) {drawPalette(); placePalette();}
        });
        for (const id in LABEL) $(id).addEventListener('change', () => {
            // A colour picked in the system's colour window is used right away when it was opened from here.
            if (openFor !== id) return;
            toggleFormatColor(id === 'textColor' ? 'foreColor' : 'backColor', id, {forceApply: true}); drawPalette();
        });
        modal.addEventListener('mousedown', event => {if (event.target.closest('[data-palette-open]')) event.preventDefault();});
        modal.addEventListener('click', event => {
            const open = event.target.closest('[data-palette-open]')?.dataset.paletteOpen, tap = phone.matches && event.target.closest('[data-palette-tap]')?.dataset.paletteTap;
            if (open) {if (openFor === open) hidePalette(); else showPalette(open);} else if (tap) showPalette(tap);
        });
        window.addEventListener('pointerdown', event => {
            if (openFor && !palette.contains(event.target) && !event.target.closest?.('.color-control')) hidePalette();
        }, true);
        window.addEventListener('keydown', event => {
            if (!openFor) return;
            if (event.key === 'Escape' && !Object.values(editorColorMemoryManagement).some(Boolean)) {event.preventDefault(); event.stopImmediatePropagation(); hidePalette();}
            else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) hidePalette();
        }, true);
        window.addEventListener('resize', () => {if (openFor) placePalette();}, {passive: true});
    }

    function start() {
        modal = $('noteModal'); editor = $('modal-text'); palette = $('editor-palette');
        if (!modal || !editor || !palette) return;
        bindNoteToolbarTooltip(modal.querySelector('.editor-toolbar'));
        setupPalette();
        editor.addEventListener('input', checkTallSoon); editor.addEventListener('load', checkTallSoon, true);
        setupMore();
        window.visualViewport?.addEventListener('resize', fitSoon); window.visualViewport?.addEventListener('scroll', fitSoon);
        window.addEventListener('resize', () => {if (isOpen()) {matchReading(); fitSoon();}}, {passive: true});
        // Only when the window opens or closes: this code changes other classes of the same element itself.
        let wasOpen = isOpen();
        new MutationObserver(() => {
            const open = isOpen(); if (open === wasOpen) return;
            wasOpen = open; if (open) {matchReading(); fit();} else {hidePalette(); setList(false);}
        }).observe(modal, {attributes: true, attributeFilter: ['class']});
    }
    return {start, matchReading, fit, hidePalette, isPhone: () => phone.matches};
})();

const noteOpenAt = (() => {
    'use strict';
    // Parts that are only on one of the two sides (buttons, stars, search excerpts).
    const SKIP = '.note-table-controls,.inline-image-controls,.inline-drop-marker,.note-search-excerpt,.ai-sticky-star,button,[data-selection-bookmark]';
    const bare = text => text.replace(/[\s\u200B\uFEFF]/g, '');
    function textNodes(root) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: node => node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT}), list = [];
        for (let node; (node = walker.nextNode());) list.push(node);
        return list;
    }
    /* A place in the text → {before, near, after, lineEnd, y}: how many characters stand in front of it (without spaces) and the words around it. */
    function measure(root, at, y) {
        let before = '', after = '';
        for (const node of textNodes(root)) {
            if (node === at.startContainer) {before += bare(node.data.slice(0, at.startOffset)); after += bare(node.data.slice(at.startOffset));}
            else if (at.comparePoint(node, 0) < 0) before += bare(node.data); else if (after.length < 60) after += bare(node.data);
        }
        const lineEnd = at.startContainer.nodeType === 3 && !bare(at.startContainer.data.slice(at.startOffset));
        return {before: before.length, near: before.slice(-12), after: after.slice(0, 24), lineEnd, y};
    }
    /* Where in the note's text is this point? null = nowhere; {title: true} = in the title. */
    function find(item, x, y, target) {
        if (target?.closest?.('.note-title-display')) return {title: true, y};
        const text = item.querySelector('.note-text'), at = caretRangeFromPoint(x, y);
        return text && at && text.contains(at.startContainer) ? measure(text, at, y) : null;
    }
    /* The same place on the other side → [text node, offset]. */
    function locate(root, spot) {
        const nodes = textNodes(root), full = nodes.map(node => bare(node.data)).join('');
        // Normally the same number of characters stands before it; otherwise the nearest place with the same words.
        let index = Math.min(spot.before, full.length);
        const fits = i => full.startsWith(spot.after, i) && full.slice(0, i).endsWith(spot.near);
        if (!fits(index)) {
            const words = spot.near + spot.after; let best = -1;
            for (let i = full.indexOf(words); words && i >= 0; i = full.indexOf(words, i + 1)) {const here = i + spot.near.length; if (best < 0 || Math.abs(here - spot.before) < Math.abs(best - spot.before)) best = here;}
            if (best >= 0) index = best;
        }
        let left = index, last = null;
        for (const node of nodes) {
            const size = bare(node.data).length; if (!size) continue;
            last = node;
            if (left < size || left === size && spot.lineEnd) {
                let offset = 0; while (left > 0) if (bare(node.data[offset++])) left--;
                return [node, offset];
            }
            left -= size;
        }
        return last && [last, last.data.length];
    }
    const lineOf = range => {
        const line = [...range.getClientRects()].find(r => r.height); if (line) return line;
        const node = range.startContainer, near = node.nodeType === 1 ? node.childNodes[range.startOffset] || node.childNodes[range.startOffset - 1] || node : node.parentElement;
        const box = (near.nodeType === 1 ? near : near.parentElement).getBoundingClientRect(); return {top: box.top, bottom: Math.min(box.bottom, box.top + 27), height: Math.min(box.height, 27)};
    };
    /* The other way round (v65; the owner: 「編輯完停在我剛剛編輯結束的位置」): the line with the caret, or, when he scrolled away from it, the
       first line he sees. Asked right before the editor closes. */
    function where() {
        const editor = document.getElementById('modal-text'), box = editor.getBoundingClientRect(), selection = getSelection(); if (!box.height) return null;
        let at = null, line = null;
        if (selection?.rangeCount && editor.contains(selection.focusNode)) {
            at = document.createRange(); at.setStart(selection.focusNode, selection.focusOffset); line = lineOf(at);
            if (line.bottom < box.top + 8 || line.top > box.bottom - 8) at = null;
        }
        const style = getComputedStyle(editor), x = box.left + parseFloat(style.paddingLeft) + 60;
        for (let y = box.top + 16; !at && y < box.bottom - 8; y += 20) {
            const hit = caretRangeFromPoint(x, y); if (!hit || hit.startContainer.nodeType !== 3 || !editor.contains(hit.startContainer) || !bare(hit.startContainer.data)) continue;
            at = hit; line = lineOf(hit);
        }
        return at && measure(editor, at, line.top + line.height / 2);
    }
    /* After the editor was closed: that line stands at the same height again. Only for notes higher than the window; false = not done. */
    function show(id, spot) {
        if (!spot || !noteBrowse.reveal(id)) return false;
        const item = findRenderedNoteElement(id), text = item?.querySelector('.note-text'); if (!text) return false;
        noteLong.finish(); noteAppearance.showTopBar();
        const top = savedNoteStickyTopInset(), bottom = innerHeight - noteBrowse.bottomInset(); if (item.getBoundingClientRect().height < bottom - top) return false;
        const found = locate(text, spot); if (!found) return false;
        noteAnswers.reveal(found[0]);
        for (let fold = found[0].parentElement.closest('details'); fold && text.contains(fold); fold = fold.parentElement.closest('details')) if (!fold.querySelector(':scope > summary')?.contains(found[0])) fold.open = true;
        const range = document.createRange(), session = ++savedNoteFocusSession; range.setStart(...found); range.collapse(true);
        const settle = (first = false) => {   // (first: the editor's window is still there, it is taken away right after this)
            if (session !== savedNoteFocusSession || !range.startContainer.isConnected || !first && document.querySelector('.modal-overlay.active')) return;
            const line = lineOf(range), wanted = Math.max(top + 4, Math.min(spot.y - line.height / 2, bottom - line.height - 30)), delta = line.top - wanted;
            if (Math.abs(delta) > 1) window.scrollTo({top: Math.max(0, scrollY + delta), behavior: 'instant'});
        };
        // At once, before anything is painted; pictures and formulas above may still take their size: put right twice, unless he scrolls.
        settle(true); setTimeout(settle, 120); setTimeout(settle, 450);
        return true;
    }
    function place(spot) {
        const editor = document.getElementById('modal-text');
        if (spot.title) {const title = document.getElementById('note-title-input'); title.focus({preventScroll: true}); title.setSelectionRange(title.value.length, title.value.length); return;}
        const found = locate(editor, spot); if (!found) return;
        noteFolds.reveal(found[0]);
        const range = document.createRange(); range.setStart(...found); range.collapse(true);
        const cell = found[0].parentElement.closest('[data-note-table] :is(th, td)'); if (cell) cell.focus({preventScroll: true});
        const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
        // The line appears at the height where it was clicked. Pictures above may still take their size: correct twice.
        const settle = () => {
            if (stopped || !range.startContainer.isConnected) return;
            const line = range.getClientRects()[0] || range.startContainer.parentElement.getBoundingClientRect(), box = editor.getBoundingClientRect();
            const wanted = Math.max(box.top + 24, Math.min(spot.y - line.height / 2, box.bottom - line.height - 40));
            editor.scrollTop += line.top - wanted;
        };
        let stopped = false; const stop = () => {stopped = true;};
        for (const type of ['wheel', 'keydown', 'pointerdown', 'touchstart']) editor.addEventListener(type, stop, {once: true, passive: true});
        settle(); setTimeout(settle, 120); setTimeout(settle, 450); setTimeout(stop, 500);
    }
    return {find, place, where, show};
})();
noteEditorLayout.start();

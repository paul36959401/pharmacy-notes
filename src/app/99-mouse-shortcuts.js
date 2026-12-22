/* Source: 99-mouse-shortcuts.js */
/* 滑鼠快捷鍵 — the owner likes to use the site with the mouse in one hand.
 * - Reading: hold the right button and turn the wheel = previous / next page (while searching:
 *   previous / next hit, like F3). Only then is the right-click menu skipped; a plain right-click
 *   still opens it (查結構／複製, 99-context-menu.js).
 * - Note editor, text selected: left click on the selection = text colour, middle click on it =
 *   highlighter (both the colour used last). The same click again takes that colour off.
 *   Right button held on the selection + wheel = change the colour through the same palette as
 *   Alt+F (or Alt+H, when the last mouse action on that selection was the highlighter); let go = done.
 *   A plain right-click there opens the small tool bar (99-context-menu.js).
 * - Outside the editor: middle click = open / close 備忘錄 (a link keeps its own middle click).
 * Side buttons stay as they were (front = 新增／儲存, back = 返回一步). */
const noteMouseShortcuts = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const WHEEL_STEP = 50, WHEEL_GAP_MS = 120, CLICK_SLOP = 4;
    let lastPointer = 'mouse', right = null, left = null, middle = null, middleDoneAt = 0, lastColour = null;
    const sameRange = (a, b) => !!a && !!b && a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0;

    const editorOpen = () => !!$('noteModal')?.classList.contains('active');
    // Windows other than 備忘錄 (and the big picture viewer) that sit over the notes.
    const otherWindowOpen = () => [...document.querySelectorAll('.modal-overlay.active')].some(o => o.id !== 'memoModal') || !!$('imageViewer')?.classList.contains('active');
    const skipTarget = node => !!node?.closest?.('img, [data-inline-image], [data-note-math], .inline-image-controls, .note-table-controls, button, input, select, textarea');
    const plainButton = event => !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;

    // The selected text in the editor, if (x, y) is on it.
    function selectionAt(x, y) {
        const selection = getSelection(), editor = $('modal-text');
        if (!selection?.rangeCount || selection.isCollapsed || !editor) return null;
        const range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) return null;
        for (const r of range.getClientRects()) if (r.width && x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1) return range;
        return null;
    }
    function colourSelection(range, command, pickerId) {
        const selection = getSelection();
        selection.removeAllRanges(); selection.addRange(range);
        rememberEditorSelection();
        // remember:false — the colour in use is already the last one; nothing is added to the saved colours.
        try {noteEditorHistory.step();} catch (_) {}
        toggleFormatColor(command, pickerId, {remember: false});
        try {noteEditorHistory.step();} catch (_) {}
        const now = getSelection();
        lastColour = now?.rangeCount ? {pickerId, range: now.getRangeAt(0).cloneRange()} : null;
    }
    /* Editor: right button held on the selection + wheel → palette. */
    function editorWheel(direction) {
        let chord = editorColorChord;
        if (!chord?.mouse) {
            const selection = getSelection();
            selection.removeAllRanges(); selection.addRange(right.range);
            try {noteEditorHistory.step();} catch (_) {}
            chord = startMouseColorChord(right.pickerId);
            openEditorColorPalette(chord, direction);
        } else cycleEditorChordColor(chord, direction);
    }
    function endEditorWheel() {
        if (!editorColorChord?.mouse) return;
        finishEditorColorChord();
        try {noteEditorHistory.step();} catch (_) {}
        const now = getSelection();
        if (right?.pickerId && now?.rangeCount) lastColour = {pickerId: right.pickerId, range: now.getRangeAt(0).cloneRange()};
    }

    /* ---------- right button + wheel ---------- */
    function step(direction) {
        const navigation = $('note-search-navigation');
        if (navigation && !navigation.hidden && $('search-input').value.trim()) {void noteSearchNavigation.move(direction); return;}
        const state = noteBrowse.state();
        if (state.size && state.count > 1) {
            if (!noteBrowse.step(direction)) showPreviewModeToast(direction > 0 ? '已經是最後一頁' : '已經是第一頁');
            return;
        }
        window.scrollBy({top: direction * innerHeight * 0.85, behavior: 'smooth'});
    }
    function onWheel(event) {
        // Some browsers report no buttons on wheel events: then trust our own record (cleared on mouseup,
        // on any mouse move without the right button, and when the window loses focus).
        if (!right || right.up || (event.buttons && !(event.buttons & 2))) return;
        if (right.range) {   // editor palette
            if (!editorOpen()) return;
            event.preventDefault(); event.stopPropagation();
            right.wheeled = true;
            right.total += event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1);
            const now = performance.now();
            if (Math.abs(right.total) < WHEEL_STEP || now - right.last < WHEEL_GAP_MS) return;
            const direction = right.total > 0 ? 1 : -1;
            right.total = 0; right.last = now;
            editorWheel(direction);
            return;
        }
        if (editorOpen() || otherWindowOpen() || noteMemo.isOpen() || document.querySelector('.container')?.inert) return;
        event.preventDefault(); event.stopPropagation();
        right.wheeled = true;
        right.total += event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1);
        const now = performance.now();
        if (Math.abs(right.total) < WHEEL_STEP || now - right.last < WHEEL_GAP_MS) return;
        const direction = right.total > 0 ? 1 : -1;
        right.total = 0; right.last = now;
        step(direction);
    }

    function start() {
        window.addEventListener('pointerdown', event => {lastPointer = event.pointerType || 'mouse';}, true);
        window.addEventListener('mousedown', event => {
            if (event.button === 2) {
                right = {wheeled: false, up: false, total: 0, last: 0};
                // On the selected words in the editor: the wheel changes their colour.
                if (editorOpen() && lastPointer === 'mouse' && $('modal-text').contains(event.target) && !skipTarget(event.target)) {
                    const range = selectionAt(event.clientX, event.clientY);
                    if (range) {
                        right.range = range.cloneRange();
                        right.pickerId = sameRange(lastColour?.range, range) ? lastColour.pickerId : 'textColor';
                    }
                }
                return;
            }
            if (event.button === 0) {
                left = null;
                if (lastPointer !== 'mouse' || event.detail !== 1 || !plainButton(event) || !editorOpen() || skipTarget(event.target) || !$('modal-text').contains(event.target)) return;
                const range = selectionAt(event.clientX, event.clientY);
                if (range) left = {range: range.cloneRange(), x: event.clientX, y: event.clientY, at: performance.now()};
                return;
            }
            if (event.button !== 1) return;
            middle = null;
            if (lastPointer !== 'mouse' || !plainButton(event)) return;
            if (editorOpen()) {
                if (!$('modal-text').contains(event.target) || skipTarget(event.target)) return;
                const range = selectionAt(event.clientX, event.clientY);
                if (range) {event.preventDefault(); middle = {kind: 'highlight', range: range.cloneRange()};}
                return;
            }
            if (event.target.closest?.('a[href]') || otherWindowOpen() || !window.noteDriveStartupComplete) return;
            event.preventDefault();   // no auto-scroll circle
            middle = {kind: 'memo'};
        }, true);
        window.addEventListener('mouseup', event => {
            if (event.button === 2 && right) {right.up = true; if (right.range) endEditorWheel();}
            if (event.button !== 1 || !middle) return;
            // Act when the wheel button is let go (and stop the browser's own middle-button action,
            // e.g. pasting on some systems).
            const pending = middle; middle = null; middleDoneAt = performance.now();
            event.preventDefault();
            if (pending.kind === 'highlight') {if (editorOpen()) colourSelection(pending.range, 'backColor', 'bgColor');}
            else if (noteMemo.isOpen()) noteMemo.close();
            else if (!otherWindowOpen()) noteMemo.open();
        }, true);
        window.addEventListener('wheel', onWheel, {capture: true, passive: false});
        // Windows sends the right-click menu event after the button is let go; other systems when it goes down.
        window.addEventListener('contextmenu', event => {
            if (!right) return;
            if (right.wheeled) {event.preventDefault(); event.stopImmediatePropagation();}
            if (right.up) right = null;
        }, true);
        window.addEventListener('mousemove', event => {
            if (left && Math.hypot(event.clientX - left.x, event.clientY - left.y) > CLICK_SLOP) left = null;
            if (right && !right.up && !(event.buttons & 2)) {right.up = true; if (right.range) endEditorWheel();}
        }, {capture: true, passive: true});
        window.addEventListener('dragstart', () => {left = null;}, true);
        window.addEventListener('click', event => {
            const pending = left; left = null;
            if (!pending || event.button !== 0 || event.detail !== 1 || performance.now() - pending.at > 700 || !editorOpen()) return;
            colourSelection(pending.range, 'foreColor', 'textColor');
        }, true);
        window.addEventListener('auxclick', event => {if (event.button === 1 && performance.now() - middleDoneAt < 600) event.preventDefault();}, true);
        window.addEventListener('blur', () => {if (right?.range) endEditorWheel(); right = left = middle = null;});
    }
    return {start};
})();
noteMouseShortcuts.start();

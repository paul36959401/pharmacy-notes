/* Source: 99-context-menu.js */
/* 右鍵小工具列 (v52, by what was clicked since v56): everything for editing with one hand on the mouse.
 *  - Right-click in the text of the note editor: a small bar with icons — bold, underline, size, arrow notes, 摺疊區,
 *    text colour and highlighter (the fixed colours; ▾ = all the others), cut / copy / paste. It never lies on the
 *    selected words: above them, or below them when that is nearer. It stays open, so several things can be done to the
 *    same words; a click or a key elsewhere closes it.
 *  - On a picture: 編輯／標記, larger, smaller, cut, copy, delete. In a table without selected words: rows, columns, merge …
 *    With several cells selected: the table tools on top of the normal bar. (Tools and names: 33-object-tools.js)
 *  - Right-click again while it is open = the symbol keyboard (95-note-keyboard.js), and once more closes that.
 *  - Reading: right-click on selected words = 查結構 / 複製. Right-click again = the browser's own menu.
 *  - Shift + right-click is always the browser's own menu. Touch screens keep their own menu.
 * The buttons are only shortcuts: they call the same functions as the toolbar. */
const noteQuickMenu = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const GAP = 9, NEAR = 10;                       // px: distance to the words; a click this close to the selection still means the selection
    const COLOURS = {textColor: {command: 'foreColor', icon: 'font', label: '文字色', clear: '清除文字色'}, bgColor: {command: 'backColor', icon: 'highlighter', label: '螢光筆', clear: '清除螢光筆'}};
    const icon = name => '<i class="fas fa-' + name + '" aria-hidden="true"></i>';
    const button = (action, label, inner, extra = '') => '<button type="button" data-quick="' + action + '" title="' + label + '" aria-label="' + label + '"' + extra + '>' + inner + '</button>';
    let menu = null, kind = '', target = 'words', object = null, context = null, pressed = null, more = '', edge = null, actedAt = 0, lastPointer = 'mouse', waiting = '';

    const editor = () => $('modal-text');
    const editing = () => !!$('noteModal')?.classList.contains('active');
    const keyboardOpen = () => {const panel = $('note-floating-keyboard'); return !!panel && !panel.hidden;};
    const editorRange = () => {const s = getSelection(); return s?.rangeCount && editor().contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0) : null;};
    const boxes = range => [...range.getClientRects()].filter(r => r.height > 1 && r.width > 0.5);
    const near = (range, x, y) => boxes(range).some(r => x >= r.left - NEAR && x <= r.right + NEAR && y >= r.top - NEAR && y <= r.bottom + NEAR);
    const hasTarget = () => {const range = editorRange(); return getBulkFormatTableCells().length > 0 || !!range && !range.collapsed;};

    /* What the bar is for: 'picture', 'cells' (several table cells), 'table' (caret in a table) or 'words'. */
    function find(node) {
        const picture = node?.closest?.('img[data-inline-image="1"]'), table = node?.closest?.('[data-note-table="1"]');
        if (picture) return ['picture', picture];
        if (table && getSelectedTableCells().length > 1) return ['cells', table];
        const range = editorRange();
        return table && (!range || range.collapsed) ? ['table', table] : ['words', null];
    }

    /* ---------- where the bar goes: never on the words ---------- */
    function wordsBox(x, y) {
        if (target === 'picture') return {top: y - 6, bottom: y + 6};   // on the picture itself, not on the lines around it
        const cells = kind === 'edit' ? getBulkFormatTableCells() : [], range = kind === 'edit' ? editorRange() : getSelection()?.getRangeAt(0);
        const rects = cells.length ? cells.map(cell => cell.getBoundingClientRect()) : range && !range.collapsed ? boxes(range) : [];
        if (!rects.length) {
            // Only a caret: keep its line free.
            const caret = range && boxes(range)[0] || range?.getClientRects()[0], here = caret && Math.abs((caret.top + caret.bottom) / 2 - y) < 30 ? caret : {top: y - 13, bottom: y + 13};
            return {top: Math.min(here.top, y - 8), bottom: Math.max(here.bottom, y + 8)};
        }
        const area = kind === 'edit' ? editor().getBoundingClientRect() : {top: 0, bottom: innerHeight};
        return {top: Math.max(area.top, Math.min(...rects.map(r => r.top))), bottom: Math.min(area.bottom, Math.max(...rects.map(r => r.bottom)))};
    }
    function place(x, y) {
        const w = menu.offsetWidth, h = menu.offsetHeight, words = wordsBox(x, y), low = 6, high = innerHeight - 6;
        const above = words.top - GAP - h >= (target === 'picture' ? Math.max(low, object.getBoundingClientRect().top - 4) : low), below = words.bottom + GAP + h <= high;
        // Above (what comes next stays readable), unless below is clearly nearer to the pointer.
        const up = above && (!below || (y - words.top) <= (words.bottom - y) + 60);
        edge = up ? {bottom: words.top - GAP} : below ? {top: words.bottom + GAP} : {top: Math.min(y + 26, high - h)};   // (a selection taller than the window)
        menu.style.left = Math.round(Math.max(6, Math.min(x - w * .4, innerWidth - w - 6))) + 'px';
        settle();
    }
    // The bar grows (▾) away from the words.
    function settle() {
        menu.classList.toggle('quick-up', edge.bottom != null);   // the other colours come on top there, so the buttons stay where they are
        const h = menu.offsetHeight, top = edge.bottom != null ? edge.bottom - h : edge.top;
        menu.style.top = Math.round(Math.max(6, Math.min(top, innerHeight - h - 6))) + 'px';
    }

    /* ---------- the bar ---------- */
    function swatch(id, colour) {
        const name = editorFixedColorName(id, colour) || colour;
        return '<button type="button" class="quick-swatch' + (colour === $(id).value.toLowerCase() ? ' active' : '') + '" data-swatch="' + id + '" data-colour="' + colour + '" style="background-color:' + colour + '" title="' + COLOURS[id].label + '：' + escapeAttribute(name) + '" aria-label="' + COLOURS[id].label + ' ' + escapeAttribute(name) + '"></button>';
    }
    function colourRow(id) {
        const {icon: name, label, clear} = COLOURS[id], first = EDITOR_FIXED_COLORS[id].map(([colour]) => colour), now = $(id).value.toLowerCase();
        return '<span class="quick-group" data-needs="words">' + button('last:' + id, label + '：上次的顏色（再按一次取消）', '<span class="quick-last" style="--colour:' + escapeAttribute(now) + '">' + icon(name) + '</span>') +
            first.map(colour => swatch(id, colour)).join('') + '<button type="button" class="quick-swatch quick-none" data-quick="clear:' + id + '" title="' + clear + '" aria-label="' + clear + '"></button>' +
            button('more:' + id, label + '：其他顏色', icon('caret-down'), ' class="quick-more" aria-expanded="' + (more === id) + '"') + '</span>';
    }
    function moreRow() {
        if (!more) return '';
        const {rows} = editorColorPalette(more, ''), rest = rows.slice(1).flat().filter(Boolean);
        return '<div class="quick-row quick-extra" data-needs="words">' + rest.map(colour => swatch(more, colour)).join('') + button('custom:' + more, '自選顏色', icon('plus')) + '</div>';
    }
    const split = '<span class="quick-split"></span>';
    const undoButtons = () => button('undo', '復原上一步（Ctrl+Z）', icon('rotate-left')) + button('redo', '重做下一步（Ctrl+Y）', icon('rotate-right'));
    // The same tools as in the bar beside a picture or table; `only` / `not` = which of them.
    function objectTools(type, {only = null, not = [], names = []} = {}) {
        const html = noteObjectTools.TOOLS[type].filter(tool => !tool || (!only || only.includes(tool[0])) && !not.includes(tool[0])).map(tool => !tool ? split
            : button(type + ':' + tool[0], tool[1] + (tool[3] ? '（' + tool[3] + '）' : ''), icon(tool[2]) + (names.includes(tool[0]) ? '<span>' + tool[1] + '</span>' : ''), ' class="' + (/^delete(-table)?$/.test(tool[0]) ? 'quick-danger' : names.includes(tool[0]) ? 'quick-named' : '') + '"')).join('');
        return html.replaceAll(split + split, split).replace(new RegExp('^' + split + '|' + split + '$', 'g'), '');
    }
    const levels = () => button('out', '減少一層（Shift+Tab 或 Alt+Q）', icon('outdent')) + button('in', '增加一層（Tab 或 Alt+E）', icon('indent'));
    const arrow = () => button('arrow', '箭頭筆記：新增或取消（Alt+A）', '<b class="quick-arrow">↳</b>');
    const keyboardButton = () => button('keyboard', '符號鍵盤（在空白處再按一次右鍵也可以）', icon('keyboard'));
    function objectRows() {
        if (target === 'picture') return '<div class="quick-row">' + objectTools('picture', {not: ['delete'], names: ['edit']}) + split + button('cut', '剪下圖片（再到別的地方貼上）', icon('scissors')) + button('copy', '複製圖片', icon('copy')) + split + undoButtons() + split + objectTools('picture', {only: ['delete']}) + '</div>';
        if (target === 'cells') return '<div class="quick-row">' + objectTools('table', {not: ['select-mode']}) + '</div>';
        if (target !== 'table') return '';
        const later = ['select-mode', 'merge-cells', 'split-cell', 'toggle-header'];
        return '<div class="quick-row">' + undoButtons() + split + objectTools('table', {not: later}) + '</div>' +
            '<div class="quick-row">' + objectTools('table', {only: later}) + split + button('paste', '貼上', icon('paste')) + button('list', '項目符號', icon('list-ul')) + arrow() + levels() + split + keyboardButton() + '</div>';
    }
    function draw() {
        if (kind === 'edit' && (target === 'picture' || target === 'table')) {menu.innerHTML = objectRows(); refresh(); return;}
        menu.innerHTML = kind === 'read'
            ? '<div class="quick-row">' + button('structure', '查結構圖（PubChem）', icon('hexagon') + '<span>查結構</span>') + button('copy', '複製', icon('copy') + '<span>複製</span>') + '</div>'
            : objectRows() + '<div class="quick-row">' + undoButtons() + split +
                button('bold', '粗體', icon('bold')) + button('underline', '底線', icon('underline')) +
                button('bigger', '字放大', icon('font') + '<sup>+</sup>') + button('smaller', '字縮小', icon('font') + '<sup>−</sup>') + split +
                arrow() + levels() + split +
                button('fold', '摺疊區：把選取的行收進去；沒選字就新增一個', icon('fold')) + keyboardButton() + '</div>' +
              '<div class="quick-row">' + colourRow('textColor') + split + button('cut', '剪下', icon('scissors')) + button('copy', '複製', icon('copy')) + button('paste', '貼上', icon('paste')) + '</div>' +
              '<div class="quick-row">' + colourRow('bgColor') + split + button('list', '項目符號', icon('list-ul')) + button('plain', '清除格式', icon('eraser')) + button('structure', '查結構圖（PubChem）', icon('hexagon')) + '</div>' + moreRow();
        refresh();
    }
    function refresh() {
        if (!menu || kind !== 'edit') return;
        const words = hasTarget(), line = getArrowNoteContext(), of = action => menu.querySelector('[data-quick="' + action + '"]');
        const set = (action, on) => {const b = of(action); if (b) {b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));}};
        const disable = (action, off) => {const b = of(action); if (b) b.disabled = off;};
        set('bold', document.queryCommandState('bold')); set('underline', document.queryCommandState('underline')); set('arrow', !!line?.arrow);
        if (of('table:select-mode')) set('table:select-mode', !!object?.classList.contains('cell-selection-mode'));
        for (const action of ['in', 'out']) disable(action, !line?.item);
        for (const action of ['cut', 'copy', 'plain', 'structure']) disable(action, !words);
        for (const b of menu.querySelectorAll('[data-needs="words"] button')) if (!/^more:/.test(b.dataset.quick || '')) b.disabled = !words;
        disable('undo', $('editor-undo').disabled); disable('redo', $('editor-redo').disabled);
    }
    function close() {menu?.remove(); menu = null; kind = ''; more = ''; context = null; target = 'words'; object = null;}
    function open(nextKind, x, y, what = ['words', null]) {
        close();
        kind = nextKind; [target, object] = what;
        menu = document.createElement('div');
        menu.id = 'quick-menu'; menu.className = 'quick-' + kind; menu.setAttribute('role', 'toolbar'); menu.setAttribute('aria-label', kind === 'edit' ? '編輯工具' : '選取的文字');
        menu.addEventListener('mousedown', event => event.preventDefault());   // the words stay selected
        menu.addEventListener('pointerdown', drag);
        menu.addEventListener('click', onClick);
        document.body.append(menu);
        draw(); place(x, y);
    }
    // Between the buttons it can be dragged out of the way.
    function drag(event) {
        if (event.button !== 0 || event.target.closest('button')) return;
        const r = menu.getBoundingClientRect(), dx = event.clientX - r.left, dy = event.clientY - r.top;
        const move = e => {
            if (!menu) return up();
            edge = {top: e.clientY - dy}; menu.style.left = Math.max(6, Math.min(e.clientX - dx, innerWidth - r.width - 6)) + 'px'; settle();
        };
        const up = () => {removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);};
        addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    }

    /* ---------- what the buttons do ---------- */
    const step = () => {try {noteEditorHistory.step();} catch (_) {}};
    function change(work) {
        rememberEditorSelection(); step();
        actedAt = performance.now();
        const restoreScroll = editorColorScrollSnapshot();   // (putting the selection back must not move the text)
        work(); restoreScroll(); step();
        if (!menu) return;
        // (a larger picture is a new element, a deleted table is gone)
        if (target === 'picture') object = selectedInlineImage;
        if (target !== 'words' && !object?.isConnected) {close(); return;}
        if (target === 'cells' && getSelectedTableCells().length < 2) target = 'table';
        if (more || target !== 'words' || menu.querySelector('.quick-last')) draw(); settle();
    }
    function clearColour(id) {
        const cells = getBulkFormatTableCells(), {command} = COLOURS[id];
        if (cells.length) applyCommandToTableCells(cells, command === 'foreColor' ? 'foreColor' : 'hiliteColor', command === 'foreColor' ? getComputedStyle(editor()).color || '#333333' : 'transparent');
        else clearEditorSelectionColor(command);
    }
    async function paste() {
        rememberEditorSelection();
        const data = new DataTransfer();
        try {
            if (navigator.clipboard.read) {
                for (const item of await navigator.clipboard.read()) for (const type of item.types) {
                    const blob = await item.getType(type);
                    if (type.startsWith('image/')) data.items.add(new File([blob], 'image.' + type.slice(6), {type})); else data.setData(type, await blob.text());
                }
            } else data.setData('text/plain', await navigator.clipboard.readText());
        } catch (_) {showPreviewModeToast('瀏覽器沒有開放讀取剪貼簿，請改按 Ctrl+V 貼上'); return;}
        if (!editing()) return;
        // A copied text with a picture of itself (Excel, Word) is pasted as text, as with Ctrl+V.
        if (data.getData('text/html') || data.getData('text/plain')) for (let i = data.items.length - 1; i >= 0; i--) if (data.items[i].kind === 'file') data.items.remove(i);
        if (!data.items.length) {showPreviewModeToast('剪貼簿是空的'); return;}
        restoreEditorSelection();
        const at = getSelection().anchorNode, target = (at?.nodeType === 1 ? at : at?.parentElement) || editor();
        (editor().contains(target) ? target : editor()).dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: data}));
    }
    function onClick(event) {
        const colour = event.target.closest('[data-swatch]'), action = event.target.closest('[data-quick]')?.dataset.quick || '';
        if (colour) {change(() => applyRememberedEditorColor(colour.dataset.swatch, colour.dataset.colour)); return;}
        if (!action) return;
        const [name, id] = action.split(':');
        if (name === 'last') change(() => toggleFormatColor(COLOURS[id].command, id));
        else if (name === 'clear') change(() => clearColour(id));
        else if (name === 'more') {more = more === id ? '' : id; draw(); settle();}
        else if (name === 'custom') {
            // The browser's own colour window; the chosen colour is used right away.
            const input = $(id); rememberEditorSelection(); waiting = id;
            try {input.showPicker();} catch (_) {input.click();}
        } else if (name === 'undo' || name === 'redo') {actedAt = performance.now(); $('editor-' + name).click(); refresh();}
        else if (name === 'picture') {
            const picture = object;
            if (id === 'edit') {close(); handleInlineImageAction(picture, id);} else change(() => handleInlineImageAction(picture, id));
        } else if (name === 'table') {
            const table = object;
            if (id === 'select-mode' || id === 'merge-cells' && getSelectedTableCells().length < 2) {close(); handleNoteTableAction(table, id);}   // (now the cells are chosen with the mouse)
            else change(() => handleNoteTableAction(table, id));
        } else if (name === 'bold' || name === 'underline') change(() => applyEditorCommand(name));
        else if (name === 'bigger' || name === 'smaller') change(() => changeFontSize(name === 'bigger' ? 1 : -1));
        else if (name === 'arrow') change(addArrowNoteLine);
        else if (name === 'in' || name === 'out') change(() => changeArrowNoteIndent(name === 'in' ? 1 : -1));
        else if (name === 'list') change(toggleUnorderedList);
        else if (name === 'plain') change(clearFormatting);
        else if (name === 'fold') {close(); rememberEditorSelection(); insertNoteFold();}
        else if (name === 'keyboard') {close(); if (!keyboardOpen()) $('note-keyboard-toggle')?.click();}
        else if (name === 'cut' || name === 'copy') {if (kind === 'edit' && name === 'cut') change(() => document.execCommand('cut')); else document.execCommand('copy'); close();}
        else if (name === 'paste') {close(); void paste();}
        else if (name === 'structure') {const ctx = context || noteStructure.contextOf(getSelection().getRangeAt(0)); close(); noteStructure.open(ctx);}
    }

    /* ---------- right button ---------- */
    function onContextMenu(event) {
        const wasOpen = menu ? kind : '', inBar = !!menu?.contains(event.target);
        const touch = (event.pointerType || lastPointer) === 'touch', before = pressed; pressed = null;
        if (event.shiftKey) {close(); return;}
        if (wasOpen) {
            close();
            if (wasOpen === 'read') {if (inBar) event.preventDefault(); return;}      // the browser's own menu
            if (inBar) {event.preventDefault(); event.stopPropagation(); if (!keyboardOpen()) $('note-keyboard-toggle')?.click();}
            return;                                                                   // 95-note-keyboard.js opens the keyboard here
        }
        if (event.target.closest?.('#structure-panel, #note-floating-keyboard, input, textarea, select')) return;
        if (editing() && editor().contains(event.target)) {
            if (touch) {if (hasTarget()) event.stopPropagation(); return;}
            // Browsers drop the selection when the click is a little beside it: put it back.
            const kept = before?.range, range = editorRange();
            if (kept && !kept.collapsed && editor().contains(kept.commonAncestorContainer) && near(kept, event.clientX, event.clientY) && (!range || range.collapsed)) {
                const selection = getSelection(); selection.removeAllRanges(); selection.addRange(kept);
            }
            const picture = event.target.closest('img[data-inline-image="1"]');
            if (picture) selectInlineImage(picture);
            if (keyboardOpen() && !hasTarget()) return;                               // a click on an empty spot closes the keyboard
            event.preventDefault(); event.stopPropagation();
            rememberEditorSelection();
            open('edit', event.clientX, event.clientY, find(event.target));
            return;
        }
        if (editing() && $('noteModal').contains(event.target)) return;               // beside the text: the symbol keyboard, as before
        const selection = getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount) return;
        const range = selection.getRangeAt(0);
        if (!range.intersectsNode(event.target) && !event.target.contains?.(range.commonAncestorContainer)) return;
        const ctx = noteStructure.contextOf(range);
        if (!ctx) return;
        event.preventDefault(); event.stopPropagation();
        open('read', event.clientX, event.clientY); context = ctx;
    }

    function start() {
        document.addEventListener('contextmenu', onContextMenu, true);
        window.addEventListener('pointerdown', event => {
            lastPointer = event.pointerType || 'mouse';
            if (waiting) setTimeout(() => {waiting = '';}, 400);                       // the colour window was closed without a colour
            if (event.button === 2) {pressed = {range: editing() ? editorRange()?.cloneRange() : null}; return;}
            if (menu && !menu.contains(event.target)) close();
        }, true);
        window.addEventListener('keydown', event => {
            if (!menu || /^(Control|Shift|Alt|Meta)/.test(event.key)) return;
            if (event.key === 'Escape') {event.preventDefault(); event.stopImmediatePropagation();}
            else if (menu.contains(event.target)) return;
            close();
        }, true);
        window.addEventListener('wheel', event => {if (menu && !menu.contains(event.target)) close();}, {capture: true, passive: true});
        window.addEventListener('scroll', () => {if (menu && performance.now() - actedAt > 300) close();}, {capture: true, passive: true});
        window.addEventListener('resize', close, {passive: true});
        window.addEventListener('blur', () => {if (!waiting) close();});
        for (const id in COLOURS) $(id)?.addEventListener('change', () => {
            if (waiting !== id) return;
            waiting = '';
            if (editing()) change(() => toggleFormatColor(COLOURS[id].command, id, {forceApply: true}));
        });
        // The editor closed (Esc, side button): the bar goes with it.
        const modal = $('noteModal');
        if (modal) new MutationObserver(() => {if (menu && kind === 'edit' && !editing()) close();}).observe(modal, {attributes: true, attributeFilter: ['class']});
    }
    return {start, close, isOpen: () => !!menu, state: () => ({kind, target, more})};
})();
noteQuickMenu.start();

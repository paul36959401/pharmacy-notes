/* Source: 99-editor-history.js */
/* 編輯筆記的「復原／重做」（↶ ↷ 按鈕、Ctrl+Z、Ctrl+Y／Ctrl+Shift+Z）。
 *  - 每次停手約 0.8 秒記一步；貼上、剪下、拖放、按格式快捷鍵（Ctrl／Alt+…）、按工具列按鈕之前
 *    也會先記一步，所以「不小心 Ctrl+V 蓋掉選取的字」按一次復原就回來。
 *  - 記的是編輯區的複本（DOM clone）：圖片資料不會被複製一份，記憶體與速度負擔很小；
 *    打字時只會設一個旗標，真正的複製在停手後才做。
 *  - 復原後會照常自動儲存。關掉再打開同一則筆記（同一次開啟網站內），還能接著復原。
 *  - 游標（v63）：每一步都記兩個位置。`out`＝這一步的內容「被改掉之前」游標在哪裡（復原時回到這裡），
 *    `sel`＝改完之後游標在哪裡（重做時回到這裡）。位置記的是「第幾個節點」，不是第幾個字，
 *    所以空白行、行首也回得去。
 *  - 復原時只換掉不一樣的部分（`patch`）：其他的字、圖片、公式、表格原封不動，畫面不捲動、不閃。
 */
const noteEditorHistory = (() => {
    'use strict';
    const LIMIT = 120, IDLE_MS = 800;
    const TRANSIENT_NODES = '.inline-image-controls,.inline-drop-marker,.inline-annotation-overlay,.annotation-badge,.note-table-controls,.table-drop-marker,[data-selection-bookmark]';
    const TRANSIENT_CLASSES = ['image-selected', 'inline-image-dragging', 'controls-open', 'controls-below', 'note-table-dragging', 'cell-selection-mode', 'table-cell-selected', 'table-cell-anchor', 'table-active-cell', 'note-fold-open', 'note-editor-image-loading', 'note-editor-image-error'];
    const byNote = new Map();       // note id → {states, index}
    let editor = null, history = null, noteKey = null, dirty = false, timer = 0, observer = null, restoring = false;
    let before = null;              // the caret just before the change that comes next
    let composing = false, owed = false;   // 注音 being put together: no step in the middle of a word

    /* ---------- snapshots ---------- */
    const sizes = new WeakMap();    // picture in a step → its size, so that it takes its full room at once when it comes back
    function snapshot() {
        const copy = editor.cloneNode(true), pictures = copy.querySelectorAll('img');
        if (pictures.length) editor.querySelectorAll('img').forEach((img, i) => {if (img.naturalWidth && !img.classList.contains('note-editor-image-loading')) sizes.set(pictures[i], [img.naturalWidth, img.naturalHeight]);});
        copy.querySelectorAll(TRANSIENT_NODES).forEach(node => node.remove());
        copy.querySelectorAll('.' + TRANSIENT_CLASSES.join(',.')).forEach(el => {el.classList.remove(...TRANSIENT_CLASSES); if (!el.classList.length) el.removeAttribute('class');});
        copy.querySelectorAll('img[data-note-editor-preview]').forEach(img => {img.removeAttribute('srcset'); img.removeAttribute('data-note-editor-preview'); img.removeAttribute('title');});
        copy.querySelectorAll('img[data-note-editor-dimensions]').forEach(img => {img.removeAttribute('width'); img.removeAttribute('height'); img.removeAttribute('data-note-editor-dimensions');});
        return {node: copy, sel: caret()};
    }
    /* The caret as a way through the note: child number, child number, …, offset. Helpers that are not part of a step are not counted. */
    const isHelper = node => node.nodeType === 1 && node.matches(TRANSIENT_NODES);
    const kids = node => [...node.childNodes].filter(kid => !isHelper(kid));
    const placeIn = (parent, node) => {let n = 0; for (let kid = parent.firstChild; kid && kid !== node; kid = kid.nextSibling) if (!isHelper(kid)) n++; return n;};
    function wayTo(node, offset) {
        const helper = (node.nodeType === 1 ? node : node.parentElement)?.closest(TRANSIENT_NODES);
        if (helper && editor.contains(helper)) {node = helper.parentNode; offset = [...node.childNodes].indexOf(helper);}
        const way = [node.nodeType === 1 ? placeIn(node, node.childNodes[offset] || null) : offset];
        for (; node !== editor; node = node.parentNode) way.unshift(placeIn(node.parentNode, node));
        return way;
    }
    function placeAt(way) {
        let node = editor;
        for (const n of way.slice(0, -1)) {const next = kids(node)[n]; if (!next) return [node, node.childNodes.length]; node = next;}
        const last = way[way.length - 1];
        if (node.nodeType !== 1) return [node, Math.min(last, node.length)];
        const kid = kids(node)[last]; return [node, kid ? [...node.childNodes].indexOf(kid) : node.childNodes.length];
    }
    function caret() {
        const selection = getSelection();
        if (!selection?.rangeCount || !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return null;
        const range = selection.getRangeAt(0);
        return {start: wayTo(range.startContainer, range.startOffset), end: range.collapsed ? null : wayTo(range.endContainer, range.endOffset),
            back: !range.collapsed && selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset};
    }
    // A Range moves along when the editor's own helpers add or replace something around it.
    function rangeOf(sel) {
        try {const range = document.createRange(); range.setStart(...placeAt(sel.start)); if (sel.end) range.setEnd(...placeAt(sel.end)); return range;} catch (_) {return null;}
    }
    /* Called before anything that may change the note (keys, mouse, paste, tools). */
    function remember() {if (history && !dirty && !restoring) before = caret() || before;}

    /* ---------- putting a step back ---------- */
    const spot = (node, start, end = start) => {const range = document.createRange(); range.setStart(node, start); range.setEnd(node, end); return range;};
    const around = node => {const range = document.createRange(); range.selectNode(node); return range;};
    function matchAttributes(el, old, want) {
        for (const name of new Set([...old.getAttributeNames(), ...want.getAttributeNames()])) {
            const value = want.getAttribute(name); if (old.getAttribute(name) === value) continue;
            if (name === 'class') {const now = [...el.classList].filter(c => TRANSIENT_CLASSES.includes(c)), all = [...want.classList, ...now]; if (all.length) el.setAttribute('class', now.length ? all.join(' ') : value); else el.removeAttribute('class');}
            else if (value === null) el.removeAttribute(name); else el.setAttribute(name, value);
        }
    }
    function fresh(want) {
        const node = want.cloneNode(true), list = root => root.nodeType !== 1 ? [] : root.tagName === 'IMG' ? [root] : [...root.querySelectorAll('img')], from = list(want);
        list(node).forEach((img, i) => {const size = sizes.get(from[i]); if (size && !img.hasAttribute('width') && !img.hasAttribute('height')) {[img.width, img.height] = size; img.dataset.noteEditorDimensions = '1';}});   // (never saved: noteInstantEditor.clean)
        return node;
    }
    const canStay = (old, want) => old.nodeType === 1 && want.nodeType === 1 && old.tagName === want.tagName && !old.matches('[data-note-math]')
        && !(old.tagName === 'IMG' && old.getAttribute('src') !== want.getAttribute('src'));
    /* parent = in the editor, from = a clean copy of it, to = how it has to be. `touched` gets the places that were changed. */
    function patch(parent, from, to, touched) {
        const mine = kids(parent), old = [...from.childNodes], want = [...to.childNodes];
        if (mine.length !== old.length) throw new Error('out of step');
        let head = 0, tail = 0;
        while (head < old.length && head < want.length && old[head].isEqualNode(want[head])) head++;
        while (tail < old.length - head && tail < want.length - head && old[old.length - 1 - tail].isEqualNode(want[want.length - 1 - tail])) tail++;
        const gone = old.length - head - tail, come = want.length - head - tail;
        if (gone === come) {
            for (let i = head; i < head + gone; i++) {
                const node = mine[i], a = old[i], b = want[i];
                if (a.isEqualNode(b)) continue;
                if (a.nodeType === 3 && b.nodeType === 3) {
                    const x = a.data, y = b.data, most = Math.min(x.length, y.length); let start = 0, end = 0;
                    while (start < most && x[start] === y[start]) start++;
                    while (end < most - start && x[x.length - 1 - end] === y[y.length - 1 - end]) end++;
                    node.replaceData(start, x.length - start - end, y.slice(start, y.length - end)); touched.push(spot(node, start, y.length - end));
                } else if (canStay(a, b)) {
                    const count = touched.length; matchAttributes(node, a, b); patch(node, a, b, touched);
                    if (touched.length === count) touched.push(around(node));
                } else {const now = fresh(b); node.replaceWith(now); touched.push(around(now));}
            }
            return;
        }
        // More or fewer parts than before: those that are in both (and the same picture) stay, the others come and go.
        const samePicture = (a, b) => a.nodeName === 'IMG' && canStay(a, b), search = gone * come < 40000;
        let j = head; const drop = end => {if (j === end) return; const next = mine[end - 1].nextSibling; for (; j < end; j++) mine[j].remove(); touched.push(spot(parent, next ? [...parent.childNodes].indexOf(next) : parent.childNodes.length));};
        for (let i = head; i < head + come; i++) {
            let k = search ? j : head + gone; while (k < head + gone && !old[k].isEqualNode(want[i]) && !samePicture(old[k], want[i])) k++;
            if (k < head + gone) {
                drop(k); if (!old[k].isEqualNode(want[i])) {matchAttributes(mine[k], old[k], want[i]); touched.push(around(mine[k]));}
                j = k + 1;
            } else {const now = fresh(want[i]); parent.insertBefore(now, mine[j] || null); touched.push(around(now));}
        }
        drop(head + gone);
    }
    /* Where this is on the screen. */
    function boxOf(range) {
        const lines = [...range.getClientRects()].filter(r => r.height);
        if (lines.length) return {top: Math.min(...lines.map(r => r.top)), bottom: Math.max(...lines.map(r => r.bottom))};
        const node = range.startContainer; if (node.nodeType !== 1) return node.parentElement.getBoundingClientRect();
        const behind = node.childNodes[range.startOffset], front = node.childNodes[range.startOffset - 1], el = [behind, front].find(n => n?.nodeType === 1);
        if (el) {const r = el.getBoundingClientRect(); if (r.height || r.top) return el === behind ? {top: r.top, bottom: Math.min(r.bottom, r.top + 24)} : {top: Math.max(r.top, r.bottom - 24), bottom: r.bottom};}
        return node === editor ? null : node.getBoundingClientRect();
    }
    /* The page stays where it is. Only when the change cannot be seen, it is brought into view. */
    function show(range, touched) {
        const view = editor.getBoundingClientRect(), top = view.top + 6, bottom = view.bottom - 6, seen = box => box.bottom > top && box.top < bottom;
        const places = touched.map(boxOf).filter(Boolean), here = range && boxOf(range);
        const near = here && (!places.length || places.some(box => here.bottom > box.top - 40 && here.top < box.bottom + 40));
        const box = near ? here : places.some(seen) ? null : places[0]; if (!box) return;
        const height = Math.min(box.bottom - box.top, bottom - top);
        if (box.top >= top && box.top + height <= bottom) return;
        const over = box.top < top ? box.top - top : box.top + height - bottom;
        editor.scrollTop += Math.abs(over) > view.height / 3 ? box.top + height / 2 - (top + bottom) / 2 : over + Math.sign(over) * 14;   // far away: into the middle
    }

    /* ---------- steps ---------- */
    function checkpoint() {
        clearTimeout(timer); timer = 0;
        if (!history || restoring) return;
        if (!dirty) return remember();
        if (composing) {owed = true; return;}
        dirty = false;
        const state = snapshot(), now = history.states[history.index], from = before; before = null;
        if (state.node.isEqualNode(now.node)) {now.sel = state.sel; return refresh();}
        now.out = from;
        history.states.length = history.index + 1;           // a new change drops the redo branch
        history.states.push(state);
        if (history.states.length > LIMIT) history.states.shift();
        history.index = history.states.length - 1;
        refresh();
    }
    function restore(state, sel) {
        restoring = true; before = null;
        try {
            clearInlineImageSelection?.(); clearTableCellSelection?.();
            const folds = noteFolds.state(), kept = new Set(editor.querySelectorAll('.note-fold'));   // which 摺疊區 are open is not part of a step
            const scroll = editor.scrollTop, touched = [];
            try {patch(editor, snapshot().node, state.node, touched);} catch (_) {}
            if (!snapshot().node.isEqualNode(state.node)) {touched.length = 0; editor.replaceChildren(...fresh(state.node).childNodes);}   // never anything but exactly that step
            const range = sel && rangeOf(sel) || touched.length && touched[touched.length - 1].cloneRange() || null;
            if (range && !sel) range.collapse(false);
            prepareInlineImagesInEditor(); prepareNoteTablesInEditor(); prepareArrowNoteLists();
            if (typeof noteInstantEditor !== 'undefined') noteInstantEditor.prepare();
            noteFolds.restoreState(folds, kept);
            if (range) {
                const host = getEditorFocusHostFromRange(range), selection = getSelection();
                if (document.activeElement !== host) host.focus({preventScroll: true});
                const ends = [range.startContainer, range.startOffset, range.endContainer, range.endOffset];
                if (sel?.back) selection.setBaseAndExtent(ends[2], ends[3], ends[0], ends[1]); else selection.setBaseAndExtent(...ends);
            } else editor.focus({preventScroll: true});
            const at = getSelection(); if (at?.rangeCount) noteFolds.reveal(at.anchorNode);
            if (touched.length) noteFolds.reveal(touched[touched.length - 1].startContainer);
            if (editor.scrollTop !== scroll) editor.scrollTop = scroll;
            show(range, touched);
            rememberEditorSelection?.();
            observer.takeRecords();
            editor.dispatchEvent(new Event('input', {bubbles: true}));   // autosave as usual
            observer.takeRecords();
        } finally {restoring = false; dirty = false;}
        refresh();
    }
    function undo() {
        if (!history) return;
        finishWord(); checkpoint();
        if (history.index <= 0) return flash('已經是最早的內容');
        history.index--; const state = history.states[history.index]; restore(state, state.out);
    }
    function redo() {
        if (!history) return;
        finishWord(); checkpoint();
        if (history.index >= history.states.length - 1) return flash('沒有可以重做的步驟');
        history.index++; const state = history.states[history.index]; restore(state, state.sel);
    }
    function flash(text) {showPreviewModeToast?.(text);}
    function refresh() {
        const undoButton = document.getElementById('editor-undo'), redoButton = document.getElementById('editor-redo');
        if (undoButton) undoButton.disabled = !history || (history.index <= 0 && !dirty);
        if (redoButton) redoButton.disabled = !history || dirty || history.index >= history.states.length - 1;
    }

    /* ---------- when the editor opens ---------- */
    function begin() {
        clearTimeout(timer); dirty = false; before = null; composing = owed = false;
        noteKey = editingNoteId == null ? null : String(editingNoteId);
        const first = snapshot(), kept = noteKey && byNote.get(noteKey);
        // Same note reopened in this visit, unchanged since: keep its steps.
        if (kept && kept.states[kept.index]?.node.isEqualNode(first.node)) history = kept;
        else {history = {states: [first], index: 0}; if (noteKey) byNote.set(noteKey, history);}
        observer.takeRecords();
        refresh();
    }
    function end() {composing = false; checkpoint();}

    function onMutation(records) {
        if (restoring || !history) return;
        const relevant = records.some(r => {
            const target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
            if (target?.closest?.(TRANSIENT_NODES)) return false;
            if (r.type === 'attributes') {
                if (r.attributeName === 'srcset' || r.attributeName === 'title' || r.attributeName === 'data-note-editor-preview') return false;
                if (r.attributeName === 'class') {
                    const strip = v => (v || '').split(/\s+/).filter(c => c && !TRANSIENT_CLASSES.includes(c)).sort().join(' ');
                    return strip(r.oldValue) !== strip(r.target.getAttribute('class'));
                }
            }
            if (r.type === 'childList') return [...r.addedNodes, ...r.removedNodes].some(n => !(n.nodeType === 1 && n.matches?.(TRANSIENT_NODES)));
            return true;
        });
        if (!relevant) return;
        dirty = true; refresh();
        later();
    }
    function later() {
        clearTimeout(timer); timer = 0;
        if (!composing) timer = setTimeout(() => (window.requestIdleCallback || setTimeout)(checkpoint, {timeout: 400}), IDLE_MS);
    }
    function finishWord() {if (composing) {document.activeElement?.blur(); composing = owed = false;}}   // ↶ pressed in the middle of a word: it is taken as it stands

    function start() {
        editor = document.getElementById('modal-text');
        const modal = document.getElementById('noteModal');
        if (!editor || !modal) return;
        observer = new MutationObserver(onMutation);
        observer.observe(editor, {subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true});
        new MutationObserver(() => {
            const open = modal.classList.contains('active');
            if (open && !history) setTimeout(begin, 0);
            else if (!open && history) {end(); history = null;}
        }).observe(modal, {attributes: true, attributeFilter: ['class']});
        // Where the caret is before anything happens (first of all listeners: some of them change the note themselves).
        for (const type of ['keydown', 'beforeinput', 'compositionstart', 'pointerdown', 'paste', 'cut', 'drop']) window.addEventListener(type, () => {if (history && !dirty) remember();}, {capture: true, passive: true});
        editor.addEventListener('compositionstart', () => {composing = true;});
        editor.addEventListener('compositionend', () => {
            composing = false; if (!history) return;
            const records = observer.takeRecords(); if (records.length) onMutation(records); else if (dirty) later();
            if (owed) {owed = false; checkpoint();}
        });
        // Keys: our undo / redo; a step is recorded before shortcuts that change a lot at once.
        document.addEventListener('keydown', event => {
            if (!history || event.isComposing || !modal.classList.contains('active') || noteImageEditor.isOpen()) return;
            const inEditor = editor.contains(event.target) || event.target === editor;
            const mod = event.ctrlKey || event.metaKey, code = event.code;
            if (inEditor && mod && !event.altKey && code === 'KeyZ') {event.preventDefault(); event.stopImmediatePropagation(); event.shiftKey ? redo() : undo(); return;}
            if (inEditor && mod && !event.altKey && code === 'KeyY') {event.preventDefault(); event.stopImmediatePropagation(); redo(); return;}
            if (!inEditor) return;
            if (event.keyCode !== 229) composing = false;
            const collapsed = getSelection()?.isCollapsed !== false;
            if ((mod || event.altKey) && !/^(Control|Meta|Alt|Shift)/.test(event.key)) checkpoint();
            else if (/^(Enter|Tab|Arrow.+|Home|End|Page.+)$/.test(event.key) || (!collapsed && (event.key === 'Backspace' || event.key === 'Delete' || event.key.length === 1))) checkpoint();
        }, true);
        editor.addEventListener('beforeinput', event => {
            if (event.inputType === 'historyUndo') {event.preventDefault(); undo();}
            else if (event.inputType === 'historyRedo') {event.preventDefault(); redo();}
        });
        for (const type of ['paste', 'cut', 'drop']) window.addEventListener(type, event => {if (history && editor.contains(event.target)) checkpoint();}, true);
        modal.addEventListener('pointerdown', event => {if (history && !event.target.closest('#editor-undo, #editor-redo')) checkpoint();}, true);
        for (const [id, fn] of [['editor-undo', undo], ['editor-redo', redo]]) {
            const button = document.getElementById(id);
            button?.addEventListener('mousedown', event => event.preventDefault());   // keep the caret in the note
            button?.addEventListener('click', fn);
        }
        refresh();
    }
    // Close the current step now (used by actions that should be one undo step, such as inserting a formula).
    function step() {if (!history) return; const records = observer?.takeRecords(); if (records?.length) onMutation(records); checkpoint();}
    return {start, undo, redo, checkpoint, step, state: () => history && {steps: history.states.length, index: history.index, dirty}};
})();
noteEditorHistory.start();

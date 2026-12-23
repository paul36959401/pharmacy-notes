/* 任意文字的上標／下標 (v61), used by the two big keys on the 上下標 page of the 小鍵盤 (95-note-keyboard.js).
 *  - With words selected: they become <sup> / <sub> (real text: search, copy and other devices see the plain letters). The caret
 *    then stands BEHIND them, so the next key does not replace the words; the same key again takes it back.
 *  - Nothing selected: what is typed next is raised / lowered until the key is pressed again, or a new line begins.
 *  - Browsers go on writing small behind a <sup> / <sub> for ever ("C<sub>ss</sub>" + " = 1" → all lowered). Not here: text typed
 *    behind one is normal, unless the key is switched on (`writing`). Zero-width spaces hold the caret; saving removes them. */
const noteScripts = (() => {
    'use strict';
    const TAGS = {superscript: 'SUP', subscript: 'SUB'}, ZERO = '\u200B', bare = text => text.replace(/[\u200B\uFEFF]/g, '');
    let writing = null;    // the element that is being written in
    let last = null;       // {command, range}: words changed a moment ago, for "again = back to normal"
    let own = false;
    const root = () => document.getElementById('modal-text');
    const around = node => {const el = (node?.nodeType === 1 ? node : node?.parentElement)?.closest?.('sup, sub'); return el && root().contains(el) ? el : null;};
    const solid = el => !!el.querySelector('img, br, [data-note-math]');
    function caret() {
        const selection = getSelection(); if (!selection?.rangeCount || !selection.isCollapsed) return null;
        const range = selection.getRangeAt(0); return root().contains(range.startContainer) ? range : null;
    }
    function put(node, offset) {
        const range = document.createRange(); range.setStart(node, offset); range.collapse(true);
        const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    }
    function atEnd(range, el) {
        const rest = document.createRange(); rest.setStart(range.startContainer, range.startOffset); rest.setEnd(el, el.childNodes.length);
        const part = rest.cloneContents(); return !bare(part.textContent) && !part.querySelector('img, br, [data-note-math]');
    }
    /* The caret goes behind the element, into text of its own. */
    function leave(el) {
        if (writing === el) writing = null;
        if (!bare(el.textContent) && !solid(el)) {const place = document.createTextNode(ZERO); el.replaceWith(place); put(place, 1); return;}
        let next = el.nextSibling;
        if (next?.nodeType !== 3) {next = document.createTextNode(ZERO); el.after(next);}
        else if (!next.data.startsWith(ZERO)) next.insertData(0, ZERO);
        put(next, 1);
    }
    /* Just before something is typed or pasted: behind a finished <sup> / <sub> it is normal text. */
    function beforeText(newLine = false) {
        const range = caret(), el = range && around(range.startContainer);
        if (el && atEnd(range, el) && (newLine || writing !== el)) leave(el);
    }
    function isOn(command) {
        const selection = getSelection(); if (!selection?.rangeCount || !root().contains(selection.anchorNode)) return false;
        if (!selection.isCollapsed) return document.queryCommandState(command);
        const el = around(selection.anchorNode); return el?.tagName === TAGS[command] && (writing === el || !atEnd(selection.getRangeAt(0), el));
    }
    const select = range => {const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);};

    /* ends(range) → {first, last}: the selected words without the spaces around them (from the keyboard). */
    function toggle(command, ends) {
        const selection = getSelection(); if (!selection?.rangeCount) return;
        own = true;
        try {
            let range = selection.getRangeAt(0);
            // The same key again, nothing done in between: back to normal, and the words are selected for the other key.
            if (range.collapsed && last?.command === command && last.at === place(range) && last.range.startContainer.isConnected) {
                select(last.range); last = null; document.execCommand(command); return;
            }
            last = null;
            const words = range.collapsed ? null : ends(range);
            if (words) {
                range = document.createRange(); range.setStart(...words.first); range.setEnd(...words.last); select(range);
                const on = document.queryCommandState(command); document.execCommand(command);
                if (on) return;   // switched off: the words stay selected
                range = getSelection().getRangeAt(0).cloneRange();
                const el = around(range.endContainer) || around(range.endContainer.childNodes?.[range.endOffset - 1]);
                if (el) {leave(el); last = {command, range, at: place(getSelection().getRangeAt(0))};}
                return;
            }
            if (!range.collapsed) {range.collapse(false); select(range);}
            const el = around(range.startContainer);
            if (el && !atEnd(range, el)) {   // in the middle of one: the whole piece changes
                const whole = document.createRange(); whole.selectNodeContents(el); select(whole); document.execCommand(command);
                const now = getSelection(); if (now.rangeCount) now.collapseToEnd(); return;
            }
            if (el && el.tagName === TAGS[command]) {if (writing === el) leave(el); else writing = el; return;}
            if (el) leave(el);
            start(TAGS[command]);
        } finally {own = false;}
    }
    const place = range => range.startContainer.nodeType === 3 ? range.startContainer.data.slice(0, range.startOffset) + '|' + [...range.startContainer.parentNode.childNodes].indexOf(range.startContainer) : String(range.startOffset);

    /* A new empty one at the caret: what is typed goes into it (never one inside another). */
    function start(tag) {
        const here = caret(), el = here && around(here.startContainer);
        if (el && el.tagName === tag) {writing = el; return;}
        if (el) leave(el);
        const fresh = document.createElement(tag), text = document.createTextNode(ZERO); fresh.append(text);
        getSelection().getRangeAt(0).insertNode(fresh); writing = fresh; put(text, 1);
    }
    /* Backspace: the invisible holders must not cost an extra press, and the last letter must not leave the next one small. */
    function dropHolders() {
        for (let range; (range = caret());) {
            const node = range.startContainer, at = range.startOffset;
            if (node.nodeType === 3 && at) {if (node.data[at - 1] !== ZERO) return; node.deleteData(at - 1, 1); continue;}
            const before = node.nodeType === 3 ? node.previousSibling : node.childNodes[at - 1];
            if (before?.nodeType === 3) put(before, before.data.length);
            else if (before && /^SU[PB]$/.test(before.tagName)) put(before, before.childNodes.length);
            else return;
        }
    }
    let resume = '';   // 上標／下標 was on, nothing typed yet: it stays on after the letter before it is deleted
    function backspace(event) {
        let range = caret(), el = range && around(range.startContainer); if (!range) return;
        if (el && !bare(el.textContent) && !solid(el)) {if (writing === el) resume = el.tagName; leave(el);}
        dropHolders();
        range = caret(); el = around(range.startContainer);
        if (!el || solid(el) || !atEnd(range, el) || [...bare(el.textContent)].length > 1) return;
        event.preventDefault(); event.stopPropagation();
        const holder = document.createTextNode(ZERO);
        if (writing === el) el.replaceChildren(holder); else el.replaceWith(holder);
        put(holder, 1);
        root().dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'deleteContentBackward'}));
    }
    document.addEventListener('keydown', event => {
        if (!root().contains(event.target) || event.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
        resume = '';
        if (event.key === 'Backspace') backspace(event);
        else if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') arrow(event.key === 'ArrowRight');
        else if (event.key === 'Enter') beforeText(true);
        else if (event.key.length === 1 || event.keyCode === 229) beforeText();
    }, true);
    root().addEventListener('beforeinput', event => {if (/^insert(Text|ReplacementText|FromPaste|FromDrop)/.test(event.inputType) && !event.isComposing) beforeText();}, true);
    window.addEventListener('paste', event => {if (root().contains(event.target)) beforeText();}, true);
    /* The arrow keys must not stop at a holder. (Taken away here and not while typing: Chrome then ignores the next Enter.) */
    function arrow(right) {
        const range = caret(), node = range?.startContainer, at = range?.startOffset; if (!node) return;
        if (!right) {if (node.nodeType === 3 && at && node.data[at - 1] === ZERO && bare(node.data)) node.deleteData(at - 1, 1); return;}
        const el = around(node), next = el && atEnd(range, el) ? el.nextSibling : node;
        const from = next === node ? at : 0; if (next?.nodeType === 3 && next.data[from] === ZERO && bare(next.data)) next.deleteData(from, 1);
    }
    root().addEventListener('input', event => {
        if (event.isComposing || !resume) return;
        const tag = resume; resume = ''; if (caret()) start(tag);
    });
    /* 注音 and other input methods: on Windows the key comes first (keydown 229, above). Where it does not (iPhone), the words
       are written into the finished piece and are moved behind it as soon as they are chosen. */
    let composing = null;
    root().addEventListener('compositionstart', () => {
        const range = caret(), el = range && around(range.startContainer);
        composing = el && writing !== el && atEnd(range, el) ? {el, length: el.textContent.length} : null;
    }, true);
    root().addEventListener('compositionend', () => {
        const job = composing; composing = null; if (!job) return;
        setTimeout(() => {
            const range = caret(), {el, length} = job, node = range?.startContainer, extra = el.isConnected ? el.textContent.slice(length) : '';
            if (!extra || node?.nodeType !== 3 || !el.contains(node) || range.startOffset !== node.data.length || !node.data.endsWith(extra)) return;
            node.deleteData(node.data.length - extra.length, extra.length); put(node, node.data.length); leave(el);
            const behind = getSelection().getRangeAt(0).startContainer; behind.insertData(1, extra); put(behind, 1 + extra.length);
            root().dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertText', data: extra}));
        }, 0);
    }, true);
    document.addEventListener('selectionchange', () => {
        if (own || !writing) return;
        const range = caret();
        if (writing.isConnected) {
            if (range && writing.contains(range.startContainer)) return;
            if (!range && document.activeElement?.closest?.('#note-floating-keyboard')) return;
            // Left without typing anything: nothing stays behind.
            if (!bare(writing.textContent) && !solid(writing)) writing.remove();
        }
        writing = null;
    });
    /* For saving: an element nothing was typed in (its holder is gone by then). */
    const clean = box => box.querySelectorAll('sup, sub').forEach(el => {if (!el.textContent && !solid(el)) el.remove();});
    return {toggle, isOn, clean};
})();

/* Source: 32-note-folds.js */
/* 摺疊區 (<details><summary>title</summary>…</details>): press the title to show or hide what is inside.
 * Saved notes keep the plain <details>. While a note is being edited each one is turned into ordinary boxes
 *   <div class="note-fold"><div class="note-fold-title">…</div><div class="note-fold-body">…</div></div>
 * because browsers do not let you type in a <summary> properly (a click or a space folds it, Backspace next to it
 * removes the whole thing). serializeEditorContent() turns them back (toSaved); a fold that was not touched comes
 * out exactly as it went in.
 *   noteFolds.toEditor(root) / toSaved(root)     both directions
 *   noteFolds.html(titleHtml, bodyHtml)          a new one, as it is saved
 * Rules for the keys (onBeforeInput): no single Backspace / Delete ever removes or joins a fold, the caret just moves on.
 * Open or folded is only a matter of the view: never saved, no undo step (class note-fold-open is "transient"). */
const noteFolds = (() => {
    'use strict';
    const FOLD = '.note-fold', TITLE = '.note-fold-title', BODY = '.note-fold-body', OPEN = 'note-fold-open';
    const LINES = new Set('DIV P LI H1 H2 H3 H4 H5 H6 BLOCKQUOTE PRE UL OL TABLE DETAILS HR'.split(' '));
    const INLINE = new Set('SPAN FONT B STRONG I EM U S STRIKE SUB SUP A MARK CODE'.split(' '));
    const ATOMIC = 'img,table,hr,[data-note-math],[data-note-table],' + FOLD;
    const editor = () => document.getElementById('modal-text');
    const up = (node, selector) => (node?.nodeType === 1 ? node : node?.parentElement)?.closest(selector) || null;
    const titleOf = fold => [...fold.children].find(n => n.matches(TITLE)), bodyOf = fold => [...fold.children].find(n => n.matches(BODY));
    const isOpen = fold => fold.classList.contains(OPEN);
    const newLine = () => {const line = document.createElement('div'); line.append(document.createElement('br')); return line;};

    /* ---------- saved form ↔ editing form ---------- */
    function copyAttributes(from, to) {for (const a of from.attributes) if (a.name !== 'open') to.setAttribute(a.name, a.value);}
    function toEditor(root) {
        for (const details of [...root.querySelectorAll('details')]) {
            const fold = document.createElement('div'), title = document.createElement('div'), body = document.createElement('div');
            copyAttributes(details, fold); fold.classList.add('note-fold'); if (details.open) fold.classList.add(OPEN);
            title.className = 'note-fold-title'; body.className = 'note-fold-body';
            const summary = [...details.children].find(n => n.localName === 'summary');
            if (summary) {
                title.removeAttribute('class'); copyAttributes(summary, title); title.classList.add('note-fold-title');
                // Line breaks of the source text in front of the title are put back when saving.
                let lead = ''; while (details.firstChild !== summary && details.firstChild?.nodeType === 3 && !details.firstChild.data.trim()) {lead += details.firstChild.data; details.firstChild.remove();}
                if (lead) title.setAttribute('data-fold-lead', lead);
                title.append(...summary.childNodes); summary.remove();
            }
            body.append(...details.childNodes); fold.append(title, body); details.replaceWith(fold);
        }
    }
    function dropClass(node, ...names) {node.classList.remove(...names); if (!node.classList.length) node.removeAttribute('class');}
    function toSaved(root) {
        root.querySelectorAll('[data-fold-exit]').forEach(line => {
            line.removeAttribute('data-fold-exit');
            if (!line.nextSibling && line.parentNode === root && !line.textContent.replace(/[\u200b\ufeff]/g, '').trim() && !line.querySelector(ATOMIC) && line.previousElementSibling?.matches(FOLD)) line.remove();
        });
        for (const fold of [...root.querySelectorAll(FOLD)]) {
            const title = titleOf(fold), body = bodyOf(fold), details = document.createElement('details'), summary = document.createElement('summary');
            dropClass(fold, 'note-fold', OPEN); copyAttributes(fold, details);
            if (title) {
                const lead = title.getAttribute('data-fold-lead'); title.removeAttribute('data-fold-lead'); title.removeAttribute('data-fold-empty');
                if (lead) details.append(lead);
                dropClass(title, 'note-fold-title'); copyAttributes(title, summary);
                if (title.lastChild?.nodeName === 'BR') title.lastChild.remove();
                summary.append(...title.childNodes);
            }
            details.append(summary); if (body) details.append(...body.childNodes);
            fold.replaceWith(details);
        }
    }
    const BOX = 'margin:4px 0 6px 22px;padding:8px 16px;border-radius:8px;background-color:#f8fafc';
    const html = (title, body) => '<details style="margin:4px 0"><summary style="color:#475569">' + title + '</summary><div style="' + BOX + '">' + (body || '<div><br></div>') + '</div></details>';

    /* ---------- looking around the caret ---------- */
    const visible = text => /[^\u200b\ufeff\s]|\u00a0/.test(text);
    function nothing(node) {
        if (node.nodeType === 3) return !visible(node.data);
        if (node.nodeType !== 1) return true;
        return node.matches('[data-selection-bookmark]') || INLINE.has(node.tagName) && !node.matches(ATOMIC) && [...node.childNodes].every(nothing);
    }
    const isLine = node => node.nodeType === 1 && LINES.has(node.tagName);
    /* The first thing before (dir -1) or after (dir 1) the caret inside `box`; null = the caret is at that edge of the box.
       The <br> that only keeps an empty line open does not count. */
    function beside(range, box, dir) {
        const next = node => dir < 0 ? node.previousSibling : node.nextSibling;
        let node = range.startContainer, spare = dir > 0;
        const look = start => {for (let s = start; s; s = next(s)) {if (spare && s.nodeName === 'BR') {spare = false; continue;} if (!nothing(s)) return s;} return null;};
        if (node.nodeType === 3) {if (visible(dir < 0 ? node.data.slice(0, range.startOffset) : node.data.slice(range.startOffset))) return node;}
        else {
            const found = look(dir < 0 ? node.childNodes[range.startOffset - 1] : node.childNodes[range.startOffset]); if (found) return found;
        }
        while (node && node !== box) {
            if (isLine(node)) spare = false;
            const found = look(next(node)); if (found) return found;
            node = node.parentNode;
        }
        return null;
    }
    /* The fold that is the very last (dir -1) or first (dir 1) thing in `node`. */
    function foldAtEdge(node, dir) {
        while (node?.nodeType === 1 && !node.matches(FOLD)) {
            if (node.matches(ATOMIC)) return null;
            node = [...node.childNodes].filter(n => !nothing(n)).at(dir < 0 ? -1 : 0);
        }
        return node?.nodeType === 1 ? node : null;
    }
    function lineOf(node, box) {
        for (let n = node.nodeType === 1 ? node : node.parentElement; n && n !== box; n = n.parentElement) if (isLine(n) || /^T[DH]$/.test(n.tagName)) return n;
        return null;
    }
    const isEmpty = line => !line.textContent.replace(/[\u200b\ufeff]/g, '').trim() && !line.querySelector(ATOMIC);

    /* ---------- caret ---------- */
    function setCaret(node, offset) {
        const range = document.createRange(); range.setStart(node, offset); range.collapse(true);
        const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range); rememberEditorSelection();
    }
    /* First / last place to type in a box (a folded part counts as its title). */
    function caretIn(box, atEnd) {
        let node = box;
        for (;;) {
            if (node.nodeType === 3) return setCaret(node, atEnd ? node.data.length : 0);
            if (node.nodeType === 1 && node.matches(FOLD)) {node = atEnd && isOpen(node) && bodyOf(node) || titleOf(node) || node; if (node.matches(FOLD)) break; continue;}
            if (node !== box && (node.nodeName === 'BR' || node.matches?.(ATOMIC))) return setCaret(node.parentNode, [...node.parentNode.childNodes].indexOf(node) + (atEnd && node.nodeName !== 'BR' ? 1 : 0));
            const kids = [...node.childNodes].filter(n => n.nodeType === 3 ? n.data : n.nodeType === 1);
            // Line breaks of the source text between two lines are no place to type.
            const kid = kids.filter(n => n.nodeType !== 3 || visible(n.data) || !kids.some(isLine)).at(atEnd ? -1 : 0);
            if (!kid) break;
            node = kid;
        }
        setCaret(node, 0);
    }
    function show(where) {(where.nodeType === 1 ? where : where.parentElement)?.scrollIntoView({block: 'nearest'});}
    function moveTo(box, atEnd) {
        if (box.nodeName === 'BR') setCaret(box.parentNode, [...box.parentNode.childNodes].indexOf(box)); else caretIn(box, atEnd);
        const at = getSelection().anchorNode; if (at) show(at);}

    /* ---------- open / folded ---------- */
    function setOpen(fold, open) {
        if (isOpen(fold) === open) return;
        const selection = getSelection(), inside = selection.rangeCount && bodyOf(fold)?.contains(selection.anchorNode);
        fold.classList.toggle(OPEN, open);
        if (!open && inside) caretIn(titleOf(fold), true);
        if (open) noteMath.refit(fold);
        placeTools();
    }
    /* A fold just opened by hand: what came out of it moves into view (at the end of the page it used to stay below the
       screen). If everything fits: just far enough. Taller than the screen: its title goes to the top. Never moves when
       it can all be seen already, and never against the finger. */
    function follow(fold, room, scroller) {
        const move = () => {
            if (!fold.isConnected) return;
            const box = fold.getBoundingClientRect(), {top, bottom} = room(), by = Math.min(box.bottom + 10 - bottom, box.top - top);
            if (by > 4) scroller.scrollBy({top: by, behavior: 'smooth'});
        };
        // A moment later, so that a second press right after the first still lands on the title.
        const timers = [setTimeout(move, 220), setTimeout(() => {stop(); move();}, 950)];   // again: pictures and formulas inside may have grown meanwhile
        const keys = ['touchstart', 'wheel', 'pointerdown', 'keydown'], stop = () => {timers.forEach(clearTimeout); for (const type of keys) window.removeEventListener(type, stop, true);};
        for (const type of keys) window.addEventListener(type, stop, {capture: true, passive: true});
    }
    const readingRoom = () => ({top: savedNoteStickyTopInset(), bottom: innerHeight - noteBrowse.bottomInset()});
    const editorRoom = () => {const box = editor().getBoundingClientRect(); return {top: box.top + 6, bottom: box.bottom - 6};};
    function onReadingClick(event) {
        const details = event.target.closest?.('#note-list .note-text summary')?.parentElement;
        if (details?.localName !== 'details' || details.open) return;   // (still folded now: it opens after this click)
        setTimeout(() => {if (details.open) follow(details, readingRoom, window);}, 0);
    }
    /* Make the place where this node is visible. */
    function reveal(node) {
        for (let fold = up(node, FOLD); fold; fold = fold.parentElement?.closest(FOLD)) if (bodyOf(fold)?.contains(node)) setOpen(fold, true);
    }
    const names = root => {const seen = new Map(); return [...root.querySelectorAll(FOLD)].map(fold => {const text = (titleOf(fold)?.textContent || '').trim(), n = seen.get(text) || 0; seen.set(text, n + 1); return [text + '#' + n, fold];});};
    const state = () => names(editor()).filter(([, fold]) => isOpen(fold)).map(([name]) => name);
    function restoreState(open, kept = null) {const wanted = new Set(open); names(editor()).forEach(([name, fold]) => {if (!kept?.has(fold)) fold.classList.toggle(OPEN, wanted.has(name));});}   // kept = folds that were never away
    /* Opening a note to edit it: what was unfolded while reading stays unfolded. */
    function matchReading(id) {
        const shown = findRenderedNoteElement(id)?.querySelectorAll('.note-text details'), mine = editor().querySelectorAll(FOLD);
        if (shown?.length === mine.length) shown.forEach((details, i) => mine[i].classList.toggle(OPEN, details.open));
    }

    /* Reading: which folds are open on the screen, and the same again after the note was drawn anew (v68: a few seconds after a picture was edited the
       finished save redraws the note, and what he had unfolded was closed again). By title and turn, so an edited note works, too. */
    const readerFolds = item => {const seen = new Map(); return [...item.querySelectorAll('.note-text details')].map(fold => {const name = fold.querySelector(':scope > summary')?.textContent.trim() || '', turn = seen.get(name) || 0; seen.set(name, turn + 1); return [name + '\n' + turn, fold];});};
    function readingState() {
        const open = new Map();
        for (const fold of document.querySelectorAll('#note-list .note-text details[open]')) {const item = fold.closest('.note-item[data-id]'); if (item && !open.has(item.dataset.id)) open.set(item.dataset.id, new Set(readerFolds(item).filter(([, f]) => f.open).map(([name]) => name)));}
        return open;
    }
    function reopen(state) {for (const [id, names] of state) {const item = findRenderedNoteElement(id); if (item) for (const [name, fold] of readerFolds(item)) if (names.has(name) && !fold.open) fold.open = true;}}

    /* ---------- keeping the shape (after pasting, deleting across the edge, list buttons …) ---------- */
    function prepare() {
        const root = editor(); if (!root) return;
        toEditor(root); repair();
    }
    function repair() {
        const root = editor(); if (!root.querySelector(FOLD + ',' + TITLE + ',' + BODY)) {root.querySelector('[data-fold-exit]')?.removeAttribute('data-fold-exit'); return;}
        const selection = getSelection(), range = selection.rangeCount ? selection.getRangeAt(0) : null, at = range && root.contains(range.startContainer) ? [range.startContainer, range.startOffset, range.collapsed] : null;
        let changed = false; const did = () => {changed = true;};
        for (const part of root.querySelectorAll(TITLE + ',' + BODY)) if (!part.parentElement.matches(FOLD)) {
            if (part.matches(TITLE)) {part.removeAttribute('data-fold-lead'); part.removeAttribute('data-fold-empty'); dropClass(part, 'note-fold-title');} else part.replaceWith(...part.childNodes);
            did();
        }
        for (const fold of [...root.querySelectorAll(FOLD)]) {
            let title = titleOf(fold), body = bodyOf(fold);
            if (!title && !body) {fold.replaceWith(...fold.childNodes); did(); continue;}
            if (!title) {title = document.createElement('div'); title.className = 'note-fold-title'; fold.prepend(title); did();}
            if (!body) {body = document.createElement('div'); body.className = 'note-fold-body'; title.after(body); fold.classList.add(OPEN); did();}
            let late = false;
            for (const kid of [...fold.childNodes]) {
                if (kid === title) {late = true; continue;}
                if (kid === body) continue;
                if (kid.nodeType === 1 && kid.matches(TITLE)) {dropClass(kid, 'note-fold-title'); body.prepend(kid);}
                else if (kid.nodeType === 1 && kid.matches(BODY)) body.append(...kid.childNodes), kid.remove();
                else if (!late) fold.before(kid); else if (nothing(kid)) kid.remove(); else body.append(kid);
                did();
            }
            for (let inner; (inner = [...title.querySelectorAll('div,p,li,ul,ol,h1,h2,h3,h4,h5,h6,blockquote,pre')][0]);) {inner.replaceWith(...inner.childNodes); did();}   // a title is one line
            const breaks = [...title.querySelectorAll('br')], empty = !visible(title.textContent) && !title.querySelector(ATOMIC);
            if (!empty && breaks.length) {breaks.forEach(b => b.replaceWith(' ')); did();}
            else if (empty && breaks.length !== 1) {breaks.forEach(b => b.remove()); title.append(document.createElement('br')); did();}
            if (title.hasAttribute('data-fold-empty') !== empty) title.toggleAttribute('data-fold-empty', empty);
            if (!body.firstChild) {body.append(newLine()); did();}
        }
        // There is always a line to go on below a fold that is the last thing in the note.
        const last = [...root.childNodes].filter(n => n.nodeType === 1 || visible(n.data || '')).at(-1);
        if (last?.nodeType === 1 && last.matches(FOLD)) {const line = newLine(); line.setAttribute('data-fold-exit', ''); root.append(line); did();}
        if (changed && at && at[2] && at[0].isConnected) setCaret(at[0], Math.min(at[1], at[0].nodeType === 3 ? at[0].data.length : at[0].childNodes.length));
    }

    /* ---------- keys ---------- */
    const caretRange = () => {const s = getSelection(); return s.rangeCount && editor().contains(s.anchorNode) ? s.getRangeAt(0) : null;};
    const region = node => up(node, TITLE + ',' + BODY);
    /* A gray box whose text only has <br> between the lines: Enter would cut the whole box in two. Give every line its own <div>. */
    function splitLines(box) {
        const keep = caretRange(), at = keep && [keep.startContainer, keep.startOffset], here = at && at[0] === box ? box.childNodes[at[1]] : null;
        let line = null;
        for (const node of [...box.childNodes]) {
            if (isLine(node)) {line = null; continue;}
            if (!line) {if (node.nodeType === 3 && !visible(node.data)) continue; line = document.createElement('div'); node.before(line);}
            line.append(node);
            if (node.nodeName === 'BR') {if (line.childNodes.length > 1 && node !== here) node.remove(); line = null;}
        }
        if (at) {if (here) setCaret(here.parentNode, [...here.parentNode.childNodes].indexOf(here)); else if (at[0] !== box && at[0].isConnected) setCaret(at[0], at[1]); else caretIn(box, true);}
    }
    function lineAfter(node) {
        const next = node.nextElementSibling;
        let line = next && isLine(next) && !next.matches(FOLD + ',ul,ol,table') && isEmpty(next) ? next : null;
        if (!line) {line = newLine(); node.after(line);}
        return line;
    }
    /* Where to go on below a fold. At the end of a list item: the next item. */
    function below(fold) {
        const item = fold.parentElement; if (item.tagName !== 'LI' || real(fold.nextSibling, 1)) return lineAfter(fold);
        const next = document.createElement('li'); next.append(document.createElement('br')); item.after(next); return next;
    }
    function backspace(range, area) {
        if (area?.matches(TITLE)) {
            if (beside(range, area, -1)) return false;
            const fold = area.parentElement, body = bodyOf(fold);
            if (!visible(area.textContent) && !area.querySelector(ATOMIC) && isEmpty(body)) {dissolve(fold); return true;}   // nothing in it: gone
            const line = fold.previousElementSibling;
            if (line && isLine(line) && !line.matches(FOLD) && isEmpty(line)) line.remove();
            else {const before = beside({startContainer: fold, startOffset: 0}, editor(), -1); if (before) moveTo(before, true);}
            return true;
        }
        const previous = beside(range, area || editor(), -1), line = lineOf(range.startContainer, area || editor());
        if (line?.tagName === 'LI' && !beside(range, line, -1)) return unlist(line);   // first Backspace: leaves the list, as always (false = the browser does it)
        if (!previous) {
            if (!area) return false;
            const title = titleOf(area.parentElement);
            if (line && isEmpty(line) && beside(range, area, 1)) line.remove();       // an empty first line goes away
            moveTo(title, true); return true;
        }
        const fold = previous.nodeType === 1 ? foldAtEdge(previous, -1) : null; if (!fold) return false;
        if (line && isEmpty(line) && !line.hasAttribute('data-fold-exit')) line.remove();
        moveTo(fold, true); repair(); return true;
    }
    function forwardDelete(range, area) {
        const next = beside(range, area || editor(), 1);
        if (!next) return !!area;                                                   // end of the title or of the inside: nothing to pull in
        const fold = next.nodeType === 1 ? foldAtEdge(next, 1) : null; if (!fold) return false;
        const line = lineOf(range.startContainer, area || editor());
        if (line && isEmpty(line)) {line.remove(); moveTo(titleOf(fold), false);}
        return true;
    }
    function enter(range, area, type) {
        if (!area || type === 'insertLineBreak' && area.matches(BODY)) return false;
        const fold = area.parentElement;
        if (area.matches(TITLE)) {
            if (!beside(range, area, -1) && visible(area.textContent)) {fold.before(newLine()); show(area);}   // at the very start: a new line above
            else if (isOpen(fold)) moveTo(bodyOf(fold), false);
            else moveTo(below(fold), false);
            return true;
        }
        const line = lineOf(range.startContainer, area);
        if (/^(LI|T[DH])$/.test(line?.tagName || '')) return false;
        if (line && isEmpty(line) && !beside(range, area, 1) && beside(range, area, -1)) {    // Enter on the empty last line: out of the fold
            line.remove(); moveTo(below(fold), false); return true;
        }
        if (itemFold(area.firstChild || area)) {newLineAt(range, line, area); return true;}
        const box = line || area, parts = [...box.childNodes], lines = parts.some((n, i) => n.nodeName === 'BR' && parts.slice(i + 1).some(m => !nothing(m)));
        if (box === area || lines || /background|padding|border/.test(box.getAttribute('style') || '')) {
            splitLines(box); document.execCommand('insertParagraph'); return true;
        }
        return false;
    }
    /* Enter in a fold that stands in a list item: the browser would cut the item itself in two. Bold, colours … go on in the new line. */
    function newLineAt(range, line, area) {
        if (!line) {splitLines(area); range = caretRange(); line = lineOf(range.startContainer, area);}
        else if ([...line.children].some(isLine) || BOXED.test(line.getAttribute('style') || '')) {splitLines(line); range = caretRange(); line = lineOf(range.startContainer, area);}
        if (!line) return;
        const at = {startContainer: range.startContainer, startOffset: range.startOffset}, before = beside(at, line, -1), after = beside(at, line, 1);
        if (before && after) {const ref = cutAt(at.startContainer, at.startOffset, line.parentNode); moveTo(ref, false); return;}
        let inner = document.createElement('br');
        for (let n = at.startContainer.nodeType === 1 ? at.startContainer : at.startContainer.parentElement; n && n !== line; n = n.parentElement) if (INLINE.has(n.tagName) && !/^(A|SUB|SUP|CODE)$/.test(n.tagName) && !n.matches(ATOMIC)) {const copy = n.cloneNode(false); copy.append(inner); inner = copy;}
        const next = line.cloneNode(false); next.removeAttribute('id'); next.append(inner);
        if (before || !after) {line.after(next); moveTo(next, false);} else line.before(next);
    }
    /* A selection that begins and ends in different parts: delete the text, keep the parts. */
    function deleteAcross(range) {
        const start = region(range.startContainer), end = region(range.endContainer); if (start === end) return false;
        if (!beside(range, editor(), -1) && !beside({startContainer: range.endContainer, startOffset: range.endOffset}, editor(), 1)) {   // everything is selected
            const line = newLine(); editor().replaceChildren(line); caretIn(line, false); return true;
        }
        // Three clicks select a line up to the very beginning of the next one: that next line stays out of it.
        const box = end || editor(), line = lineOf(range.endContainer, box) || box;
        if (start && !beside({startContainer: range.endContainer, startOffset: range.endOffset}, line, -1)) range.setEnd(start, start.childNodes.length);
        range.deleteContents();
        range.collapse(true); setCaret(range.startContainer, range.startOffset); repair();
        return true;
    }
    /* Browsers sometimes report the caret inside a part that is folded away, or between title and inside: it stands
       at the end of the title then. */
    function settle(range) {
        let fold = null;
        for (let f = up(range.startContainer, FOLD); f; f = f.parentElement.closest(FOLD)) if (range.startContainer === f || !isOpen(f) && !titleOf(f)?.contains(range.startContainer)) fold = f;
        if (!fold || !titleOf(fold)) return range;
        caretIn(titleOf(fold), range.startContainer !== fold || range.startOffset > 0); return caretRange();
    }
    function onBeforeInput(event) {
        const root = editor();
        if (!root || !root.contains(event.target) || event.isComposing || !event.cancelable || event.defaultPrevented || !root.querySelector(FOLD)) return;
        let range = caretRange(); const type = event.inputType || ''; if (!range) return;
        if (range.collapsed) range = settle(range);
        if (up(range.startContainer, 'td,th')) return;
        const back = /^delete(Content|Word|SoftLine|HardLine)Backward$/.test(type), forward = /^delete(Content|Word|SoftLine|HardLine)Forward$/.test(type), enters = type === 'insertParagraph' || type === 'insertLineBreak';
        let done = false;
        if (!range.collapsed) {
            if ((back || forward || enters || type === 'insertText' || type === 'deleteByCut') && (done = deleteAcross(range))) {
                if (type === 'insertText' && event.data) document.execCommand('insertText', false, event.data);
                if (enters && !enter(caretRange(), region(caretRange().startContainer), type)) document.execCommand(type);
            } else if (type === 'insertParagraph' && itemFold(range.startContainer)) {
                document.execCommand('delete'); done = true;
                if (!enter(caretRange(), region(caretRange().startContainer), type)) document.execCommand(type);
            }
        } else {
            const area = region(range.startContainer);
            if (back) done = backspace(range, area); else if (forward) done = forwardDelete(range, area); else if (enters) done = enter(range, area, type);
        }
        if (!done) return;
        event.preventDefault(); event.stopPropagation();
        root.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: type}));
    }
    /* Pasting into the title: one line of text; a picture goes inside. */
    function onPaste(event) {
        const range = editor()?.contains(event.target) ? caretRange() : null, title = range && up(range.startContainer, TITLE); if (!title) return;
        const data = event.clipboardData; if (!data) return;
        if ([...data.items].some(i => i.type.startsWith('image/')) && !data.getData('text/plain').trim()) {setOpen(title.parentElement, true); moveTo(bodyOf(title.parentElement), false); return;}
        event.preventDefault(); event.stopPropagation();
        if (!range.collapsed && deleteAcross(range)) { /* the caret is at the start now */ }
        document.execCommand('insertText', false, data.getData('text/plain').replace(/\s*[\r\n]+\s*/g, ' ').trim());
    }

    /* ---------- the triangle, and 拆開 / 刪除 at the end of the title ---------- */
    const onMarker = event => {
        const title = up(event.target, TITLE); if (!title || !editor().contains(title)) return null;
        const left = title.getBoundingClientRect().left, wide = matchMedia('(pointer: coarse)').matches ? 40 : 24;
        return event.clientX < left + wide ? title.parentElement : null;
    };
    let tools = null, current = null;
    function placeTools() {
        if (!tools) return;
        const range = caretRange(), fold = document.getElementById('noteModal').classList.contains('active') && range ? up(range.startContainer, FOLD) : null, title = fold && titleOf(fold);
        current = fold;
        const r = title?.getBoundingClientRect(), box = editor().getBoundingClientRect(), seen = r && r.top > box.top - 4 && r.top + 20 < box.bottom;
        tools.hidden = !seen; if (!seen) return;
        tools.style.top = r.top + (Math.min(r.height, 32) - tools.offsetHeight) / 2 + 'px'; tools.style.left = Math.min(r.right, box.right - 14) - tools.offsetWidth + 'px';
    }
    /* Take the frame away, keep every line. */
    function dissolve(fold) {
        const title = titleOf(fold), body = bodyOf(fold), lines = [];
        if (title && (visible(title.textContent) || title.querySelector(ATOMIC))) {const line = document.createElement('div'); line.append(...title.childNodes); lines.push(line);}
        const only = [...(body?.childNodes || [])].filter(n => !nothing(n));
        const box = only.length === 1 && only[0].nodeType === 1 && only[0].tagName === 'DIV' && /background|padding/.test(only[0].getAttribute('style') || '') ? only[0] : body;
        if (box && !isEmpty(box)) {splitLines(box); lines.push(...box.childNodes);}
        if (!lines.length) lines.push(newLine());
        fold.replaceWith(...lines); caretIn(lines.find(n => n.nodeType === 1) || lines[0], true); repair();
    }
    function act(action) {
        const fold = current; if (!fold?.isConnected) return;
        noteEditorHistory.step();
        if (action === 'open') dissolve(fold);
        else {
            const item = fold.parentElement.tagName === 'LI' ? fold.parentElement : null, before = item && real(fold.previousSibling, -1), after = item && real(fold.nextSibling, 1), line = item ? null : lineAfter(fold);
            fold.remove();
            if (before) moveTo(before, true); else if (after) moveTo(after, false); else {if (item) item.append(document.createElement('br')); caretIn(line || item, false);}
            repair(); showPreviewModeToast('摺疊區刪掉了，按 Ctrl+Z 可以復原。');
        }
        editor().dispatchEvent(new InputEvent('input', {bubbles: true})); noteEditorHistory.step(); placeTools();
    }
    /* ---------- cutting the text at a place (new fold, lists inside a fold) ---------- */
    const SOLID = ATOMIC + ',[data-inline-image]', BOXED = /background|padding|border/;
    const real = (node, dir) => {while (node && nothing(node)) node = dir < 0 ? node.previousSibling : node.nextSibling; return node || null;};
    /* The box a fold can stand in: a list item, a gray box, the inside of a fold (area) or the note itself. A line of text
       (<div>…</div>), a list and bold / coloured words are cut in two instead. */
    function hostOf(node, area) {
        for (let n = node.nodeType === 1 ? node : node.parentElement; n && n !== area; n = n.parentElement) {
            if (n.tagName === 'LI') return n;
            if (/^(DIV|BLOCKQUOTE)$/.test(n.tagName) && !n.matches(FOLD + ',' + TITLE) && ([...n.children].some(isLine) || BOXED.test(n.getAttribute('style') || ''))) return n;
        }
        return area;
    }
    /* Cut everything between `parent` and `host` in front of `ref` (null = at the end of parent); gives the first node behind
       the cut in host. Nothing is cut where one side would stay empty. afterText: the <br> that ends the line goes in front. */
    function splitUp(parent, ref, host, afterText = false) {
        let item = null;
        for (;;) {
            if (afterText) {const next = real(ref, 1); if (next?.nodeName === 'BR') {ref = next.nextSibling; afterText = false;}}
            if (parent === host) return ref;
            const before = real(ref ? ref.previousSibling : parent.lastChild, -1), after = real(ref, 1), box = parent;
            if (isLine(box)) afterText = false;
            if (!after) ref = box.nextSibling;
            else if (!before) ref = box;
            else {
                const rest = box.cloneNode(false); rest.removeAttribute('id'); rest.removeAttribute('value');
                while (ref) {const next = ref.nextSibling; rest.append(ref); ref = next;}
                box.after(rest); ref = rest;
                if (box.tagName === 'OL') rest.start = box.start + [...box.children].filter(n => n.tagName === 'LI').length - (item && rest.firstElementChild === item ? 1 : 0);   // the numbers go on
                item = box.tagName === 'LI' ? rest : null;
            }
            parent = box.parentNode;
        }
    }
    const cutAt = (node, offset, host, afterText) => node.nodeType !== 3 ? splitUp(node, node.childNodes[offset] || null, host, afterText)
        : splitUp(node.parentNode, offset <= 0 ? node : offset >= node.data.length ? node.nextSibling : node.splitText(offset), host, afterText);
    /* What is really selected: from the first to the last visible character (or picture, table, fold: always as a whole). */
    function selected(range, area) {
        let first = null, last = null;
        (function walk(parent) {
            for (const node of parent.childNodes) {
                if (!range.intersectsNode(node)) continue;
                if (node.nodeType === 3) {
                    const from = node === range.startContainer ? range.startOffset : 0, to = node === range.endContainer ? range.endOffset : node.data.length;
                    if (visible(node.data.slice(from, to))) {first ||= [node, from]; last = [node, to];}
                } else if (node.nodeType === 1 && node.matches(SOLID)) {const at = [...parent.childNodes].indexOf(node); first ||= [parent, at]; last = [parent, at + 1];}
                else if (node.nodeType === 1) walk(node);
            }
        })(area);
        if (!first) return null;
        const part = document.createRange(); part.setStart(...first); part.setEnd(...last); return {first, last, inside: part.commonAncestorContainer};
    }
    /* The end of the line with the caret: {parent, ref} = right behind it, br = the line break there, empty = nothing stands behind the caret. */
    function lineEnd(range, host) {
        let parent = range.startContainer, ref, empty = true;
        if (parent.nodeType === 3) {empty = !visible(parent.data.slice(range.startOffset)); ref = parent.nextSibling; parent = parent.parentNode;} else ref = parent.childNodes[range.startOffset] || null;
        for (;;) {
            for (; ref; ref = ref.nextSibling) {
                const br = ref.nodeName === 'BR' ? ref : ref.nodeType === 1 && !isLine(ref) && !ref.matches(SOLID) ? ref.querySelector('br') : null;
                if (br) return {parent: br.parentNode, ref: br.nextSibling, br, empty: empty && br === ref};
                if (isLine(ref)) return {parent, ref, empty};
                if (!nothing(ref)) empty = false;
            }
            if (parent === host || isLine(parent)) return {parent, ref: null, empty};
            ref = parent.nextSibling; parent = parent.parentNode;
        }
    }
    /* Toolbar: put exactly what is selected into a new fold, or start an empty one below the line with the caret.
       It stays where the text is: in a list item it becomes a part of that item. The caret waits in the title. */
    function insert() {
        restoreEditorSelection();
        const root = editor(); let range = caretRange();
        if (!range) {root.focus(); caretIn(root, true); range = caretRange();}
        if (up(range.startContainer, 'td,th')) {showPreviewModeToast('表格裡面不能放摺疊區，請把游標移到表格外面。'); return;}
        noteEditorHistory.step();
        const area = up(range.commonAncestorContainer, BODY) || root, made = document.createElement('template'); made.innerHTML = html('', ''); toEditor(made.content);
        const fold = made.content.firstElementChild, inside = bodyOf(fold).firstElementChild; fold.classList.add(OPEN);
        const title = up(range.startContainer, TITLE), part = range.collapsed || title?.contains(range.endContainer) ? null : selected(range, area);
        if (title && !part) up(title, FOLD).after(fold);
        else if (part) {
            const host = hostOf(part.inside, area), end = cutAt(...part.last, host, true), first = cutAt(...part.first, host);
            host.insertBefore(fold, first); inside.replaceChildren();
            for (let node = first; node && node !== end;) {const next = node.nextSibling; inside.append(node); node = next;}
            splitLines(inside);
        } else {
            const host = hostOf(range.startContainer, area), line = lineOf(range.startContainer, area);
            if (line && line !== host && line.parentNode === host && isEmpty(line)) line.replaceWith(fold);
            else {
                const {parent, ref, br, empty} = lineEnd(range, host), before = beside(range, host, -1);
                if (empty && br && parent === host && (!before || before.nodeName === 'BR' || isLine(before))) br.replaceWith(fold);   // an empty line in a list item: the fold takes its place
                else host.insertBefore(fold, splitUp(parent, ref, host));
            }
        }
        // The words in front of it keep their own line, also when the fold is taken away again.
        const before = real(fold.previousSibling, -1);
        if (before && !isLine(before) && before.nodeName !== 'BR') fold.before(document.createElement('br'));
        else if (before && isLine(before) && before.lastChild?.nodeName === 'BR' && !isEmpty(before)) before.lastChild.remove();
        repair(); caretIn(titleOf(fold), true); show(fold); placeTools();
        root.dispatchEvent(new InputEvent('input', {bubbles: true})); noteEditorHistory.step();
    }

    /* ---------- lists inside a fold that itself stands in a list item ----------
       The browser takes every line in there for a part of the outer item: its list commands would take the outer list apart. */
    const itemFold = node => {const fold = up(node, FOLD); return fold && bodyOf(fold)?.contains(node) && fold.parentElement.closest('li') ? fold : null;};
    /* The selected lines become items of a list (arrow: with ↳). */
    function makeList(tag, arrow) {
        const range = caretRange(), fold = range && itemFold(range.startContainer); if (!fold || up(range.startContainer, 'li') && fold.contains(up(range.startContainer, 'li'))) return false;
        noteEditorHistory.step();
        const body = bodyOf(fold); let box = hostOf(range.commonAncestorContainer, body); if (box === body && !lineOf(range.startContainer, body)) splitLines(body); else if (!lineOf(range.startContainer, box)) splitLines(box);
        const now = caretRange(), at = [now.startContainer, now.startOffset, now.endContainer, now.endOffset];
        const lines = [...box.children].filter(n => isLine(n) && !n.matches(FOLD + ',ul,ol,table,hr') && now.intersectsNode(n)); if (!lines.length) return true;
        let list = lines[0].previousElementSibling; if (!(list?.tagName === tag && list.classList.contains('note-arrow-list') === arrow)) {list = document.createElement(tag); lines[0].before(list);}
        if (arrow) markArrowNoteList(list);
        for (const line of lines) {const item = document.createElement('li'); item.append(...line.childNodes); if (!item.firstChild) item.append(document.createElement('br')); at.forEach((n, i) => {if (n === line) at[i] = item;}); list.append(item); line.remove();}
        const next = document.createRange(); next.setStart(at[0], at[1]); next.setEnd(at[2], at[3]); getSelection().removeAllRanges(); getSelection().addRange(next); rememberEditorSelection(); noteEditorHistory.step();
        return true;
    }
    /* ---------- items of a list that has a fold in it, and items inside such a fold ----------
       The browser moves such items paragraph by paragraph: it leaves out what is folded away and takes the outer list apart.
       So arrow off / one level more or less is done here; every other list still goes to the browser. */
    const isList = node => /^(UL|OL)$/.test(node?.tagName || '');
    function topList(item) {
        const edge = up(item, FOLD); let top = null;
        for (let n = item?.parentElement; n && n !== edge && n !== editor(); n = n.parentElement) if (isList(n)) top = n;
        return top && (itemFold(item) || top.querySelector(FOLD)) ? top : null;
    }
    /* The items whose own text is touched by the selection. */
    function items(first) {
        const range = caretRange(), top = topList(first); if (!top) return null;
        if (!range || range.collapsed) return [first];
        const own = item => {const part = document.createRange(), list = [...item.childNodes].find(isList); part.setStart(item, 0); if (list) part.setEndBefore(list); else part.setEnd(item, item.childNodes.length); return part.compareBoundaryPoints(Range.END_TO_START, range) < 0 && part.compareBoundaryPoints(Range.START_TO_END, range) > 0;};
        const found = [...top.querySelectorAll('li')].filter(item => up(item, FOLD) === up(first, FOLD) && own(item)); return found.length ? found : [first];
    }
    function keepSelection(work) {
        const range = caretRange(), at = range && [[range.startContainer, range.startOffset], [range.endContainer, range.endOffset]];
        noteEditorHistory.step(); const moved = work() || new Map();
        if (at) {
            const next = document.createRange(), [a, b] = at.map(([node, offset]) => moved.has(node) ? [moved.get(node), 0] : [node, offset]);
            if (a[0].isConnected && b[0].isConnected) {next.setStart(a[0], Math.min(a[1], a[0].nodeType === 3 ? a[0].data.length : a[0].childNodes.length)); next.setEnd(b[0], Math.min(b[1], b[0].nodeType === 3 ? b[0].data.length : b[0].childNodes.length)); getSelection().removeAllRanges(); getSelection().addRange(next); rememberEditorSelection();}
        }
        noteEditorHistory.step(); return true;
    }
    /* Items become ordinary lines again; the lists below them stay lists. */
    function unlist(item) {
        const list = item && items(item); if (!list) return false;
        return keepSelection(() => {
            const moved = new Map();
            for (const one of list) {
                let top = null; const edge = up(one, FOLD); for (let n = one.parentElement; n && n !== edge && n !== editor(); n = n.parentElement) if (isList(n)) top = n;
                if (!top) continue;
                const parent = one.parentNode; splitUp(parent, one.nextSibling, top.parentNode); const piece = splitUp(parent, one, top.parentNode);
                let line = null, first = null;
                for (const node of [...one.childNodes]) {
                    if (isLine(node)) {piece.before(node); line = null; first ||= node;}
                    else if (line || !nothing(node)) {if (!line) {line = document.createElement('div'); piece.before(line); first ||= line;} line.append(node);}
                }
                if (!first) {first = newLine(); piece.before(first);}
                moved.set(one, first); piece.remove();
            }
            return moved;
        });
    }
    /* One level more (1) or less (-1). */
    function shift(item, direction) {
        const list = item && items(item); if (!list) return false;
        if (direction < 0 && list.some(one => {const outer = one.parentElement.parentElement?.closest('ul,ol'), edge = up(one, FOLD); return !outer || edge && !edge.contains(outer) || !editor().contains(outer);})) return unlist(item);
        return keepSelection(() => {
            const chosen = list.filter(one => !list.some(other => other !== one && other.contains(one)));   // what stands below a chosen item comes along
            for (const one of chosen) {
                const parent = one.parentNode;
                if (direction > 0) {
                    const before = one.previousElementSibling; let inner = isList(before) ? before : [...(before?.children || [])].filter(isList).at(-1);
                    if (!inner || real(inner.nextSibling, 1)) {
                        inner = parent.cloneNode(false); inner.removeAttribute('start');
                        if (before?.tagName === 'LI') before.append(inner); else {const holder = document.createElement('li'); holder.append(inner); one.before(holder);}
                    }
                    inner.append(one);
                } else {
                    const outer = parent.parentElement.closest('ul,ol');
                    splitUp(parent, one.nextSibling, outer); const piece = splitUp(parent, one, outer);
                    if (piece !== one) {piece.before(one); piece.remove();}
                }
            }
        });
    }
    /* ● ↔ 1. in such a list */
    function retag(item, tag) {
        const top = item && topList(item), list = item?.parentElement; if (!top || !isList(list) || list.tagName === tag) return false;
        return keepSelection(() => {const made = document.createElement(tag); made.append(...list.childNodes); list.replaceWith(made);});
    }

    function start() {
        const root = editor(), modal = document.getElementById('noteModal'); if (!root || !modal) return;
        document.addEventListener('beforeinput', onBeforeInput, true);
        document.addEventListener('paste', onPaste, true);
        root.addEventListener('input', event => {
            if (!event.isComposing) {repair(); if (current) placeTools(); return;}
            const title = up(getSelection()?.anchorNode, TITLE);   // while choosing characters only the grey hint goes away
            if (title) title.toggleAttribute('data-fold-empty', !visible(title.textContent));
        });
        root.addEventListener('compositionend', () => setTimeout(repair, 0));
        root.addEventListener('mousedown', event => {if (event.button === 0 && onMarker(event)) event.preventDefault();});
        root.addEventListener('click', event => {const fold = event.button === 0 && onMarker(event); if (fold) {event.preventDefault(); setOpen(fold, !isOpen(fold)); if (isOpen(fold)) follow(fold, editorRoom, root);}});
        document.addEventListener('click', onReadingClick);
        tools = document.createElement('div'); tools.id = 'fold-tools'; tools.hidden = true;
        tools.innerHTML = '<button type="button" data-fold-action="open">拆開</button><button type="button" data-fold-action="delete">刪除</button>';
        tools.addEventListener('mousedown', event => event.preventDefault());   // the caret stays where it is
        tools.addEventListener('click', event => {const action = event.target.closest('[data-fold-action]')?.dataset.foldAction; if (action) act(action);});
        modal.append(tools);
        document.addEventListener('selectionchange', () => {if (current || root.querySelector(FOLD)) placeTools();});
        root.addEventListener('scroll', () => {if (current) placeTools();}, {passive: true});
        window.addEventListener('resize', () => {if (current) placeTools();});
        new MutationObserver(() => {if (!modal.classList.contains('active') && !tools.hidden) {tools.hidden = true; current = null;}}).observe(modal, {attributes: true, attributeFilter: ['class']});
    }
    return {start, toEditor, toSaved, html, prepare, repair, reveal, state, restoreState, matchReading, readingState, reopen, insert, setOpen, itemFold, makeList, unlist, shift, retag};
})();
function insertNoteFold() {noteFolds.insert();}
noteFolds.start();

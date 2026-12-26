/* Source: 35-note-pieces.js */
/* The text of the open note, piece by piece (v74). He writes in notes of 50 000–70 000 characters with hundreds of 摺疊區. The draft is
 * kept after every short pause in typing (0.18 s), and each time the WHOLE note was copied, cleaned and read again: 40–80 ms in which
 * no key gets through. Now every part of the note (a line, a list, a table, a 摺疊區) keeps its cleaned text, and only the parts that
 * were touched since are cleaned again. A very large <div> (some notes are one or two of them) is not one part, its children are.
 *
 * serializeEditorContent() stays the one that counts: opening, closing, 完成, leaving the page and everything else use it. This is only
 * for the two timers that run while he types. Both do the same steps (cleanEditorCopy + sanitizeNoteHtml). Once per opening the two are
 * compared; if they ever differ for a note (`trusted`), the timers use the exact way for that note, too. */
const notePieces = (() => {
    'use strict';
    const PLAIN = new Set('style class align dir lang title'.split(' ')), MANY = 5, LARGE = 30;
    const END = {raw: '</div>', safe: '</div>'};
    let kept = new WeakMap();      // node → {raw, safe} (one part) or {raw, safe, box: true} (only the opening tag, the children are parts)
    let editor = null, observer = null, session = 0, trusted = false, warm = false, touched = false;

    /* ---------- what was changed ---------- */
    function forget(node) {kept.delete(node); for (let kid = node.firstChild; kid; kid = kid.nextSibling) forget(kid);}
    function note(records) {
        if (records.length) touched = true;
        for (const record of records) {
            for (let node = record.target; node && node !== editor; node = node.parentNode) kept.delete(node);
            // What was taken out may be changed and put back while nobody looks.
            for (const node of record.removedNodes) forget(node);
        }
    }

    /* ---------- one part ---------- */
    function isBox(node) {
        return node.localName === 'div' && node.childNodes.length > MANY && !node.classList.length && node.getAttributeNames().every(name => PLAIN.has(name))
            && node.getElementsByTagName('*').length > LARGE;
    }
    function clean(copy, images) {
        const holder = document.createElement('div'); holder.append(copy);
        cleanEditorCopy(holder, {packAssets: true, images}); return holder.innerHTML;
    }
    function make(node) {
        if (node.nodeType === 3 && !/[&<>\u00a0\u200b\r\0]/.test(node.data)) return {raw: node.data, safe: node.data};
        if (node.nodeType === 1 && isBox(node)) {
            const raw = clean(node.cloneNode(false), []), safe = noteSafeContent.piece(raw);
            if (raw.endsWith('</div>') && safe.endsWith('</div>')) return {raw: raw.slice(0, -6), safe: safe.slice(0, -6), box: true};
        }
        const images = node.nodeType !== 1 ? [] : node.localName === 'img' ? [node] : [...node.querySelectorAll('img')];
        const raw = clean(node.cloneNode(true), images); return {raw, safe: noteSafeContent.piece(raw)};
    }
    /* The empty line below a last 摺疊區 is only there to be typed in (noteFolds.toSaved): depends on what stands around it, so it is looked at every time. */
    const isExit = node => node.nodeType === 1 && node.hasAttribute('data-fold-exit');
    function exitLine(line) {
        const spare = line.parentNode === editor && !line.nextSibling && !line.textContent.replace(/[\u200b\ufeff]/g, '').trim()
            && !line.querySelector('img,table,hr,[data-note-math],[data-note-table],.note-fold') && line.previousElementSibling?.matches('.note-fold');
        return spare ? {raw: '', safe: ''} : make(line);
    }
    /* until: stop at that time (performance.now()); → false when it was not finished. */
    function collect(parent, out, until = Infinity) {
        for (let node = parent.firstChild; node; node = node.nextSibling) {
            let part = isExit(node) ? exitLine(node) : kept.get(node);
            if (!part) {if (performance.now() > until) return false; part = make(node); kept.set(node, part);}
            out.push(part);
            if (part.box) {if (!collect(node, out, until)) return false; out.push(END);}
        }
        return true;
    }

    /* ---------- the whole text ---------- */
    function join(parts) {
        // Same as raw.trim() before cleaning: spaces and line breaks at both ends do not count.
        let from = 0, to = parts.length, first = '', last = '';
        for (; from < to; from++) {const raw = parts[from].raw.trimStart(); if (raw) {first = raw === parts[from].raw ? parts[from].safe : noteSafeContent.piece(from === to - 1 ? raw.trimEnd() : raw); break;}}
        for (; to > from + 1; to--) {const raw = parts[to - 1].raw.trimEnd(); if (raw) {last = raw === parts[to - 1].raw ? parts[to - 1].safe : noteSafeContent.piece(raw); break;}}
        if (from >= to) return '';
        if (from === to - 1) return parts[from].raw === parts[from].raw.trim() ? parts[from].safe : noteSafeContent.piece(parts[from].raw.trim());
        let text = first; for (let i = from + 1; i < to - 1; i++) text += parts[i].safe;
        return text + last;
    }
    function text() {note(observer.takeRecords()); const parts = []; collect(editor, parts); return join(parts);}

    /* ---------- when the editor opens ---------- */
    const idle = fn => typeof requestIdleCallback === 'function' ? requestIdleCallback(fn, {timeout: 1500}) : setTimeout(() => fn(), 60);
    /* exact = the note as serializeEditorContent() gave it a moment ago (null = not known). The parts are made in small steps while nothing else happens. */
    function open(exact = null) {
        if (!editor) start();
        const mine = ++session; kept = new WeakMap(); trusted = warm = false; observer.takeRecords(); touched = false;
        const step = deadline => {
            if (mine !== session) return;
            note(observer.takeRecords());
            const parts = [], done = collect(editor, parts, performance.now() + Math.max(4, Math.min(12, deadline?.timeRemaining?.() || 0)));
            if (!done) return void idle(step);
            if (!touched && exact != null) check(join(parts) === exact); else {warm = true; if (!noteTypingActive()) quick();}   // (already typing: compared with the next draft)
        };
        idle(step);
    }
    function check(same) {warm = false; trusted = same; if (!same) console.warn('筆記分段整理的結果和完整整理不同，這則改用完整整理。');}
    function close() {session++; trusted = warm = false; kept = new WeakMap(); observer?.takeRecords();}
    function start() {
        editor = document.getElementById('modal-text'); if (!editor) return;
        observer = new MutationObserver(note);
        observer.observe(editor, {subtree: true, childList: true, characterData: true, attributes: true});
    }
    /* For the timers while typing. */
    function quick() {
        if (trusted) return text();
        const exact = serializeEditorContent({prepare: false, packAssets: true});
        if (warm) check(text() === exact);
        return exact;
    }
    return {open, close, quick, text, isTrusted: () => trusted};
})();

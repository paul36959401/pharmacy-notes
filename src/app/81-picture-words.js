/* Source: 81-picture-words.js */
/* 圖片上自己打的字 (v68): the words he typed onto pictures (圖片編輯 → 文字) are found by the search.
 * Until now only the text recognition of the finished picture (80-ocr-search.js) could find them, and it misread about one in six. The exact words
 * stand in the picture's editing data, one small file per picture in Drive. They are read once, quietly, and kept together in one list per
 * subject: `nd-picture-words-<book>.json` in the Drive root folder plus a copy on this device, so opening the site costs nothing.
 * Derived data only: notes and pictures are never touched, and the list can be deleted (it is made again).
 * A name in the list is the checksum of the editing data: a picture that is edited again gets a new entry, so two devices can never disagree. */
const notePictureWords = (() => {
    'use strict';
    const FILE = 'nd-picture-words-' + noteDriveBoot.book + '.json', LOCAL = 'words', MAX = 6000;
    const cache = createNoteReadCache('note-picture-words-' + (noteDriveBoot.workspace || noteDriveBoot.appUrl) + '-' + noteDriveBoot.book);
    const short = key => key.slice(0, 24), clean = text => String(text || '').replace(/\s+/g, ' ').trim();
    let words = new Map(), version = 0, started = false, loaded = false, asked = false, busy = false, timer = 0, unsaved = new Map(), savedAt = 0, failedUntil = 0;
    const known = new WeakMap(), skip = new Set();

    /* The editing data → all words on the picture. v4: doc.objects, older pictures: doc.marks. */
    function wordsOf(data) {
        const doc = data?.doc; if (!doc || typeof doc !== 'object') return '';
        return clean((Array.isArray(doc.objects) ? doc.objects : Array.isArray(doc.marks) ? doc.marks : []).filter(o => o?.text && o.visible !== false).map(o => o.text).join(' ')).slice(0, 4000);
    }
    const editFile = id => {const d = window.noteDriveCloud?.assetDescriptor(id); return d?.file?.key && (d.kind === 'text' || d.kind === 'json-source') ? d.file : null;};
    const filesOf = note => notePersistence.pictureEditIds(note).map(editFile).filter(Boolean);
    function text(note) {
        if (!words.size) return '';
        const kept = known.get(note); if (kept?.version === version) return kept.text;
        const value = [...new Set(filesOf(note).map(file => words.get(short(file.key))).filter(Boolean))].join(' ');
        known.set(note, {version, text: value}); return value;
    }
    function ofImage(image) {
        const id = /^note-local-asset:(.+)$/.exec(image.getAttribute('data-note-image-edit') || '')?.[1], file = id && editFile(id);
        return file ? words.get(short(file.key)) || '' : '';
    }
    function add(entries) {
        let fresh = 0; for (const [key, value] of entries) if (!words.has(key)) {words.set(key, clean(value)); if (value) fresh++;}
        if (fresh) {version++; noteImageSearch.refreshResults();}
        return fresh;
    }
    const list = value => value && typeof value === 'object' && value.words && typeof value.words === 'object' ? Object.entries(value.words).filter(([key, text]) => /^[0-9a-f]{24}$/.test(key) && typeof text === 'string') : [];
    const keepHere = () => cache.put([[LOCAL, {words: Object.fromEntries(words)}]]);

    function missing() {
        const found = new Map();
        for (const note of notesData) for (const file of filesOf(note)) {const key = short(file.key); if (!words.has(key) && !skip.has(key)) found.set(key, file);}
        return [...found];
    }
    const mayWork = () => !document.hidden && navigator.onLine !== false && !document.querySelector('.modal-overlay.active') && !window.noteDriveCloud?.isBusy() && Date.now() >= failedUntil;
    const schedule = delay => {clearTimeout(timer); timer = setTimeout(() => void work(), delay);};
    async function save() {
        if (!unsaved.size || noteDriveServer.isReadOnly()) return;
        const mine = unsaved; unsaved = new Map();
        try {
            const all = await noteDriveServer.rootJsonUpdate(FILE, current => {const next = {...Object.fromEntries(list(current)), ...Object.fromEntries(mine)}, keys = Object.keys(next); for (const key of keys.slice(0, Math.max(0, keys.length - MAX))) delete next[key]; return {v: 1, words: next};});
            savedAt = Date.now(); add(list(all));
        } catch (_) {for (const [key, value] of mine) unsaved.set(key, value); failedUntil = Date.now() + 120000;}
    }
    /* One picture after the other, only while nothing else is going on. */
    async function work() {
        if (busy) return; if (!mayWork()) {schedule(4000); return;}
        busy = true; let next = 0;
        try {
            if (!loaded) {loaded = true; add(list(await cache.get(LOCAL)));}
            let left = missing();
            if (left.length && !asked) {asked = true; add(list(await noteDriveServer.rootJsonRead(FILE))); await keepHere(); left = missing();}
            for (const [key, file] of left) {
                if (!mayWork()) {next = 3000; break;}
                try {const value = wordsOf(JSON.parse(await (await noteDriveCloud.plainFile(file)).text())); unsaved.set(key, value); add([[key, value]]);}
                catch (_) {skip.add(key);}   // not readable now: tried again on the next visit
                if (unsaved.size % 40 === 0) await keepHere();
                if (unsaved.size >= 150) await save();
            }
            if (left.length) await keepHere();
            // A single new picture waits a little for company; the long first run is saved at once.
            if (!next && unsaved.size) {const due = savedAt + 90000 - Date.now(); if (unsaved.size > 10 || due <= 0) await save(); if (unsaved.size) next = Math.max(5000, due);}
        } catch (_) {next = 60000;} finally {busy = false; if (next) schedule(next);}
    }
    function start() {
        if (started) return; started = true;
        // What this device knows is there at once; the rest long after the notes stand on the screen.
        void cache.get(LOCAL).then(value => {loaded = true; add(list(value));});
        window.addEventListener('note-drive-state', () => {if (missing().length || unsaved.size) schedule(6000);});
        document.addEventListener('visibilitychange', () => {if (!document.hidden) schedule(3000);});
        schedule(9000);
    }
    return {start, text, ofImage, wordsOf, state: () => ({known: words.size, missing: missing().length, unsaved: unsaved.size, busy})};
})();

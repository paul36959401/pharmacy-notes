
/* Source: 97-note-font.js */
/* The font of the notes (css/notes-font.css) comes in about 100 small files, one per group of characters. The browser only
 * fetches what is on screen, which would show other letters for a moment whenever a note needs a new group. So once the site
 * has settled the rest is read quietly, a few at a time (4 MB, the first time from the internet, later from this device), and
 * the groups the first screen needed are remembered: the head of index.html asks for them right away next time. */
const noteFont = (() => {
    'use strict';
    const FIRST = 'nd-font-first', pause = ms => new Promise(resolve => setTimeout(resolve, ms));
    const faces = () => [...(document.fonts || [])].map((face, n) => ({face, n})).filter(f => /^["']?NotesTC["']?$/.test(f.face.family));
    const idle = () => new Promise(resolve => window.requestIdleCallback ? requestIdleCallback(resolve, {timeout: 3000}) : setTimeout(resolve, 50));
    async function readAhead() {
        await document.fonts.ready;
        const all = faces(), first = all.filter(f => f.face.status === 'loaded').map(f => f.n).slice(0, 45);
        try {if (first.length) localStorage.setItem(FIRST, first.join());} catch (_) {}
        if (navigator.connection?.saveData || navigator.onLine === false) return;
        // The files with the highest numbers hold the most used characters.
        const rest = all.filter(f => f.face.status === 'unloaded').reverse();
        while (rest.length) {
            await idle(); await noteTypingIdle();
            if (document.hidden) {await pause(2000); continue;}
            await Promise.all(rest.splice(0, 3).map(f => f.face.load().catch(() => {})));
            await pause(120);
        }
    }
    function start() {
        if (!document.fonts) return;
        const wait = setInterval(() => {if (!window.noteDriveStartupComplete) return; clearInterval(wait); setTimeout(() => void readAhead(), 5000);}, 500);
    }
    return {start};
})();
noteFont.start();

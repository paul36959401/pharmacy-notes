/* The same note changed on two devices: join both edits, paragraph by paragraph.
 *   noteMerge.html(base, mine, theirs)   -> {html, clash}
 *   noteMerge.notes(base, mine, theirs)  -> {note, clash}
 * `base` is the text both devices started from. Lines added, changed or removed by only one side are taken
 * from that side; lines both added stay (theirs first). Only when both changed the very same line is there a
 * clash: `mine` stays there and the caller keeps the other whole note under 筆記版本.
 * Works on packed notes (pictures are note-local-asset: ids), so pictures are never decoded here. */
const noteMerge = (() => {
    'use strict';
    const INSIDE = new Set(['DIV', 'UL', 'OL', 'LI', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH', 'BLOCKQUOTE', 'DETAILS']);
    const LIMIT = 4000000;
    const TABLE_PART = new Set(['TABLE', 'THEAD', 'TBODY', 'TFOOT']);   // the same table, however much was added to it
    const same = (a, b) => a.length === b.length && a.every((x, i) => x.key === b[i].key);
    const holder = document.createElement('template');
    function blocks(parent) {
        return [...parent.childNodes].map(node => {
            holder.innerHTML = ''; holder.content.append(node.cloneNode(true));
            return {node, key: holder.innerHTML};
        });
    }
    const parse = html => {const t = document.createElement('template'); t.innerHTML = html || ''; return blocks(t.content);};
    /* For every base line: where the same line is in the other list (longest common run), or -1. */
    function match(base, other) {
        const n = base.length, m = other.length, at = new Array(n).fill(-1);
        let s = 0, e = 0;
        while (s < n && s < m && base[s].key === other[s].key) {at[s] = s; s++;}
        while (e < n - s && e < m - s && base[n - 1 - e].key === other[m - 1 - e].key) {at[n - 1 - e] = m - 1 - e; e++;}
        const rows = n - s - e, cols = m - s - e;
        if (!rows || !cols) return at;
        if (rows * cols > LIMIT) throw new Error('too long to compare');
        const table = Array.from({length: rows + 1}, () => new Uint32Array(cols + 1));
        for (let i = rows - 1; i >= 0; i--) for (let j = cols - 1; j >= 0; j--)
            table[i][j] = base[s + i].key === other[s + j].key ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
        for (let i = 0, j = 0; i < rows && j < cols;) {
            if (base[s + i].key === other[s + j].key) {at[s + i] = s + j; i++; j++;}
            else if (table[i + 1][j] >= table[i][j + 1]) i++; else j++;
        }
        return at;
    }
    /* How alike two lines are, 0…1 (typing in a line keeps its beginning or its end). */
    const words = node => node.nodeType === 1 ? node.textContent || '' : node.nodeValue || '';
    function alike(x, y) {
        if (x.key === y.key) return 1;
        if (x.node.nodeName !== y.node.nodeName) return 0;
        const a = words(x.node), b = words(y.node), most = Math.max(a.length, b.length);
        if (!a.length || !b.length) return 0;
        if (a === b) return .9;   // same words, other colours or formatting
        const least = Math.min(a.length, b.length); let head = 0, tail = 0;
        while (head < least && a[head] === b[head]) head++;
        while (tail < least - head && a[a.length - 1 - tail] === b[b.length - 1 - tail]) tail++;
        return Math.max((head + tail) / most, INSIDE.has(x.node.nodeName) && (x.node.children.length > 1 || TABLE_PART.has(x.node.nodeName) || x.node.nodeName === 'DIV' && x.node.querySelector('table') && y.node.querySelector('table')) ? .35 : 0) * .9;
    }
    /* What one side did to these lines: `line[i]` = its version of base line i (null = removed),
       `added[i]` = its new lines before base line i. */
    function changes(base, list) {
        const n = base.length, m = list.length;
        if (n * m > 60000) throw new Error('too long to compare');
        const score = Array.from({length: n + 1}, () => new Float64Array(m + 1)), near = base.map(x => list.map(y => {const v = alike(x, y); return v >= .3 ? v : 0;}));
        for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
            score[i][j] = Math.max(score[i + 1][j], score[i][j + 1], near[i][j] ? near[i][j] + score[i + 1][j + 1] : 0);
        const line = new Array(n).fill(null), added = Array.from({length: n + 1}, () => []);
        let i = 0, j = 0;
        while (i < n && j < m) {
            if (near[i][j] && score[i][j] === near[i][j] + score[i + 1][j + 1]) {line[i] = list[j]; i++; j++;}
            else if (score[i][j] === score[i + 1][j]) i++; else added[i].push(list[j++]);
        }
        while (j < m) added[n].push(list[j++]);
        return {line, added};
    }
    const shell = node => {const copy = node.cloneNode(false); holder.innerHTML = ''; holder.content.append(copy); return holder.innerHTML;};
    /* A joined table must still be a full grid (one side may have merged cells the other one typed in), and it has one
       set of column widths, for as many columns as there are. */
    const even = table => {const g = tableGrid(table); return g.at.every(line => line.length === g.cols && Array.from(line).every(Boolean));};
    function tableFits(table, mine, theirs) {
        const widths = node => [...node.children].filter(x => x.matches('colgroup.note-cols')), own = widths(mine)[0]?.outerHTML;
        const all = widths(table), keep = all.find(x => x.outerHTML === own) || all[0];
        for (const x of all) if (x !== keep) x.remove();
        if (even(mine) && even(theirs) && !even(table)) return false;
        if (keep && keep.children.length !== tableGrid(table).cols) keep.remove();
        return true;
    }
    /* One line, changed or removed on either side. A line one side removed and the other changed stays. */
    function oneLine(base, mine, theirs, state) {
        const kept = mine?.key === base.key, untouched = theirs?.key === base.key;
        if (kept) return theirs ? [theirs] : [];
        if (untouched) return mine ? [mine] : [];
        if (!mine || !theirs || mine.key === theirs.key) return [mine || theirs].filter(Boolean);
        const [b, a, c] = [base.node, mine.node, theirs.node];
        if (b.nodeType === 1 && INSIDE.has(b.tagName) && shell(b) === shell(a) && shell(b) === shell(c)) {
            const box = b.cloneNode(false);
            for (const part of join(blocks(b), blocks(a), blocks(c), state)) box.append(part.node.cloneNode(true));
            if (b.tagName === 'TABLE' && !tableFits(box, a, c)) {state.clash++; return [mine];}
            holder.innerHTML = ''; holder.content.append(box.cloneNode(true));
            return [{node: box, key: holder.innerHTML}];
        }
        state.clash++;
        return [mine];
    }
    function resolve(base, mine, theirs, state) {
        if (same(mine, theirs) || same(theirs, base)) return mine;
        if (same(mine, base)) return theirs;
        const a = changes(base, mine), c = changes(base, theirs), out = [];
        for (let i = 0; i <= base.length; i++) {
            out.push(...c.added[i], ...a.added[i].filter(x => !c.added[i].some(y => y.key === x.key)));
            if (i < base.length) out.push(...oneLine(base[i], a.line[i], c.line[i], state));
        }
        return out;
    }
    function join(base, mine, theirs, state) {
        const inMine = match(base, mine), inTheirs = match(base, theirs), out = [];
        let i = 0, a = 0, c = 0;
        for (;;) {
            let j = i; while (j < base.length && !(inMine[j] >= 0 && inTheirs[j] >= 0)) j++;
            const end = j === base.length, aEnd = end ? mine.length : inMine[j], cEnd = end ? theirs.length : inTheirs[j];
            out.push(...resolve(base.slice(i, j), mine.slice(a, aEnd), theirs.slice(c, cEnd), state));
            if (end) return out;
            out.push(base[j]); i = j + 1; a = aEnd + 1; c = cEnd + 1;
        }
    }
    function html(base, mine, theirs) {
        if (mine === theirs || theirs === base) return {html: mine || '', clash: 0};
        if (mine === base) return {html: theirs || '', clash: 0};
        const state = {clash: 0};
        try {
            const box = document.createElement('template');
            for (const part of join(parse(base), parse(mine), parse(theirs), state)) box.content.append(part.node.cloneNode(true));
            return {html: box.innerHTML, clash: state.clash};
        } catch (_) {return {html: mine || '', clash: 1};}
    }
    const eq = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    function notes(base, mine, theirs) {
        const note = {...mine}; let clash = 0;
        for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
            const [b, a, c] = [base?.[key], mine[key], theirs[key]];
            if (eq(a, c) || eq(c, b)) continue;
            if (key === 'updatedAt') {note[key] = [a, c].filter(Boolean).sort().at(-1); continue;}
            if (key === 'text') {const joined = html(b, a, c); note.text = joined.html; clash += joined.clash; continue;}
            if (eq(a, b)) {if (c === undefined) delete note[key]; else note[key] = structuredClone(c); continue;}
            if (key === 'categoryIds' || key === 'images') {
                // Lists: what either side added stays, what either side removed goes.
                const before = b || [], left = (a || []).filter(x => !before.includes(x) || (c || []).includes(x));
                note[key] = [...left, ...(c || []).filter(x => !before.includes(x) && !left.includes(x))]; continue;
            }
            if (key === 'galleryImageEdits') {note[key] = {...c, ...a}; continue;}
            if (key === 'starred') continue;
            clash++;   // e.g. both gave the note a different title
        }
        return {note, clash};
    }
    return {html, notes};
})();

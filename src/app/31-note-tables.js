/* Source: 31-note-tables.js */
/* Tables in the note editor: everything that has to know the real grid (cells can be merged).
 *   tableGrid(table)            rows × columns with the cell that covers each place
 *   rows / columns              insert and delete, merged cells grow or shrink with them
 *   mergeTableCells / split     合併／拆開
 *   noteTableWidths             drag a column border (mouse); double-click it = automatic widths again
 *   notePastedTables            a table pasted from Excel, a web page or an AI answer becomes a table of this site
 * Column widths are saved as <colgroup class="note-cols"><col style="width: 25%">… (always % of the table, so the
 * same note fits the editor, the reading page and the phone). Merged cells use plain colspan / rowspan. */
function tableGrid(table) {
    const rows = [...table.rows], at = rows.map(() => []), pos = new Map();
    rows.forEach((row, r) => {
        let c = 0;
        for (const cell of row.cells) {
            while (at[r][c]) c++;
            const tall = Math.max(1, Math.min(cell.rowSpan || 1, rows.length - r)), wide = Math.max(1, cell.colSpan || 1);
            pos.set(cell, {row: r, col: c, rows: tall, cols: wide});
            for (let i = 0; i < tall; i++) for (let j = 0; j < wide; j++) at[r + i][c + j] = cell;
            c += wide;
        }
    });
    return {at, pos, rows: rows.length, cols: Math.max(0, ...at.map(line => line.length))};
}
function tableCellCoordinates(cell) {
    const place = cell && tableGrid(cell.closest('table')).pos.get(cell);
    return place ? {row: place.row, col: place.col} : cell ? {row: -1, col: -1} : null;
}
function setTableCellSpan(cell, rows, cols) {
    if (rows > 1) cell.setAttribute('rowspan', rows); else cell.removeAttribute('rowspan');
    if (cols > 1) cell.setAttribute('colspan', cols); else cell.removeAttribute('colspan');
}
// Put `cell` into row r so that it stands at column c of the grid.
function placeTableCell(table, grid, r, c, cell) {
    const row = table.rows[r];
    row.insertBefore(cell, [...row.cells].find(other => other !== cell && (grid.pos.get(other)?.col ?? -1) >= c) || null);
}
const tableHasHeader = table => !!table.rows[0]?.cells.length && [...table.rows[0].cells].every(cell => cell.tagName === 'TH');

function insertTableRow(wrapper, index) {
    const table = wrapper.querySelector('table'), grid = tableGrid(table), header = index === 0 && tableHasHeader(table);
    const row = table.insertRow(index), grown = new Set();
    for (let c = 0; c < Math.max(1, grid.cols); c++) {
        const across = index > 0 && index < grid.rows ? grid.at[index - 1][c] : null;
        if (across && across === grid.at[index][c]) {
            if (!grown.has(across)) {grown.add(across); setTableCellSpan(across, grid.pos.get(across).rows + 1, grid.pos.get(across).cols);}
            continue;
        }
        row.appendChild(createEditableCell(header ? 'th' : 'td'));
    }
    return row;
}
function insertTableColumn(wrapper, index) {
    const table = wrapper.querySelector('table'), grid = tableGrid(table), header = tableHasHeader(table), grown = new Set();
    for (let r = 0; r < grid.rows; r++) {
        const across = index > 0 && index < grid.cols ? grid.at[r][index - 1] : null;
        if (across && across === grid.at[r][index]) {
            if (!grown.has(across)) {grown.add(across); setTableCellSpan(across, grid.pos.get(across).rows, grid.pos.get(across).cols + 1);}
            continue;
        }
        placeTableCell(table, grid, r, index, createEditableCell(header && r === 0 ? 'th' : 'td'));
    }
    noteTableWidths.columnAdded(table, index);
}
function deleteTableRow(table, r) {
    const grid = tableGrid(table);
    for (const cell of new Set(grid.at[r].filter(Boolean))) {
        const place = grid.pos.get(cell);
        if (place.rows < 2) continue;
        setTableCellSpan(cell, place.rows - 1, place.cols);
        if (place.row === r) placeTableCell(table, grid, r + 1, place.col, cell);   // the merged cell goes on in the next row
    }
    table.deleteRow(r);
}
function deleteTableColumn(table, c) {
    const grid = tableGrid(table);
    for (const cell of new Set(grid.at.map(line => line[c]).filter(Boolean))) {
        const place = grid.pos.get(cell);
        if (place.cols > 1) setTableCellSpan(cell, place.rows, place.cols - 1); else cell.remove();
    }
    noteTableWidths.columnRemoved(table, c);
}
/* After merging: a row or column that has no cell of its own any more is taken out. */
function compactTable(table) {
    for (let r = table.rows.length - 1; r > 0; r--) {
        if (table.rows[r].cells.length) continue;
        const grid = tableGrid(table);
        for (const cell of new Set(grid.at[r].filter(Boolean))) {const p = grid.pos.get(cell); setTableCellSpan(cell, p.rows - 1, p.cols);}
        table.rows[r].remove();
    }
    let grid = tableGrid(table);
    for (let c = grid.cols - 1; c > 0; c--) {
        if (!grid.at.every(line => line[c] && line[c] === line[c - 1])) continue;
        for (const cell of new Set(grid.at.map(line => line[c]))) {const p = grid.pos.get(cell); setTableCellSpan(cell, p.rows, p.cols - 1);}
        noteTableWidths.columnRemoved(table, c, true);
        grid = tableGrid(table);
    }
}
const tableCellIsEmpty = cell => !cell.textContent.replace(/[\s\u200B]/g, '') && !cell.querySelector('img,[data-note-math],hr,table');
function mergeTableCells(cells) {
    const table = cells[0].closest('table'), bounds = tableSelectionBounds(cells), first = tableGrid(table).at[bounds.minRow][bounds.minCol];
    // All the text stays: the pieces go under each other in the merged cell.
    const parts = cells.filter(cell => !tableCellIsEmpty(cell)).map(cell => cell.innerHTML.replace(/(?:<br\s*\/?>\s*)+$/i, ''));
    first.innerHTML = parts.join('<br>') || '<br>';
    cells.forEach(cell => {if (cell !== first) cell.remove();});
    setTableCellSpan(first, bounds.maxRow - bounds.minRow + 1, bounds.maxCol - bounds.minCol + 1);
    compactTable(table);
    return first;
}
function splitTableCell(cell) {
    const table = cell.closest('table'), grid = tableGrid(table), place = grid.pos.get(cell);
    setTableCellSpan(cell, 1, 1);
    for (let i = 0; i < place.rows; i++) {
        const row = table.rows[place.row + i];
        const next = [...row.cells].find(other => other !== cell && grid.pos.get(other).col >= place.col + place.cols) || null;
        for (let j = i ? 0 : 1; j < place.cols; j++) row.insertBefore(createEditableCell(cell.tagName.toLowerCase()), next);
    }
}

/* ---------- column widths ---------- */
const noteTableWidths = (() => {
    'use strict';
    const EDGE = 5, MIN = 34;
    let drag = null, last = null, hoverFrame = 0;
    const group = table => table.querySelector(':scope > colgroup.note-cols');
    const read = table => [...(group(table)?.children || [])].map(col => parseFloat(col.style.width) || 0);
    function write(table, list) {
        const total = list.reduce((sum, w) => sum + w, 0) || 1;
        let cols = group(table);
        if (!cols) {cols = document.createElement('colgroup'); cols.className = 'note-cols'; table.prepend(cols);}
        while (cols.children.length > list.length) cols.lastChild.remove();
        while (cols.children.length < list.length) cols.append(document.createElement('col'));
        list.forEach((w, i) => {const text = Math.round(w / total * 1000) / 10 + '%'; if (cols.children[i].style.width !== text) cols.children[i].style.width = text;});
    }
    const clear = table => group(table)?.remove();
    // Column widths that no longer fit the table (e.g. after joining two devices' edits) would leave an empty strip.
    function check(table) {
        const groups = table.querySelectorAll(':scope > colgroup.note-cols');
        for (let i = 1; i < groups.length; i++) groups[i].remove();
        if (groups[0] && groups[0].children.length !== tableGrid(table).cols) groups[0].remove();
    }
    function columnAdded(table, index) {
        const list = read(table); if (!list.length) return;
        const share = 100 / (list.length + 1), rest = list.map(w => w * (100 - share) / 100);
        rest.splice(index, 0, share); write(table, rest);
    }
    function columnRemoved(table, index, joined = false) {
        const list = read(table); if (!list.length) return;
        const [gone] = list.splice(index, 1); if (joined) list[index - 1] += gone;
        write(table, list);
    }
    // Pixel widths as they are on the screen now.
    function measure(table) {
        const grid = tableGrid(table), box = table.getBoundingClientRect(), edges = new Array(grid.cols + 1).fill(null);
        edges[0] = box.left; edges[grid.cols] = box.right;
        for (const [cell, p] of grid.pos) {const r = cell.getBoundingClientRect(); edges[p.col] ??= r.left; edges[p.col + p.cols] ??= r.right;}
        for (let i = 1; i < grid.cols; i++) if (edges[i] === null) {let j = i; while (edges[j] === null) j++; edges[i] = edges[i - 1] + (edges[j] - edges[i - 1]) / (j - i + 1);}
        return edges.slice(1).map((x, i) => x - edges[i]);
    }
    // The border between two columns under the mouse, if any: {table, border} (border = number of columns on its left).
    function edgeAt(event) {
        const cell = event.target.closest?.('#modal-text [data-note-table] :is(th, td)');
        if (!cell || cell.closest('.cell-selection-mode')) return null;
        const box = cell.getBoundingClientRect(), right = box.right - event.clientX <= EDGE, left = event.clientX - box.left <= EDGE;
        if (!right && !left) return null;
        const table = cell.closest('table'), grid = tableGrid(table), p = grid.pos.get(cell), border = right ? p.col + p.cols : p.col;
        return border > 0 && border < grid.cols ? {table, border} : null;
    }
    const cursor = on => document.documentElement.classList.toggle('note-col-edge', on);
    function down(event) {
        if (event.button !== 0 || event.pointerType === 'touch' || event.shiftKey) return;
        const edge = edgeAt(event); if (!edge) {last = null; return;}
        event.preventDefault(); event.stopPropagation();
        const again = last && last.table === edge.table && last.border === edge.border && performance.now() - last.at < 420;
        last = {...edge, at: performance.now()};
        noteEditorHistory.step();
        if (again) {last = null; clear(edge.table); noteEditorHistory.step(); return;}
        drag = {...edge, id: event.pointerId, x: event.clientX, start: measure(edge.table), moved: false};
        cursor(true);
    }
    function move(event) {
        if (!drag) {
            if (event.buttons || event.pointerType === 'touch') return;
            cancelAnimationFrame(hoverFrame); hoverFrame = requestAnimationFrame(() => cursor(!!edgeAt(event)));
            return;
        }
        if (event.pointerId !== drag.id) return;
        event.preventDefault();
        if (!drag.moved && Math.abs(event.clientX - drag.x) < 3) return;
        drag.moved = true; last = null;
        const list = [...drag.start], i = drag.border, pair = list[i - 1] + list[i], least = Math.min(MIN, pair / 2);
        list[i - 1] = Math.max(least, Math.min(pair - least, list[i - 1] + event.clientX - drag.x)); list[i] = pair - list[i - 1];
        write(drag.table, list);
    }
    function up() {
        if (!drag) return;
        const {moved} = drag; drag = null; cursor(false);
        if (moved) noteEditorHistory.step();
    }
    function start() {
        window.addEventListener('pointerdown', down, true);
        window.addEventListener('mousedown', event => {if (drag) {event.preventDefault(); event.stopPropagation();}}, true);
        document.getElementById('modal-text').addEventListener('pointermove', move);
        window.addEventListener('pointermove', event => {if (drag) move(event); else if (document.documentElement.classList.contains('note-col-edge') && !event.target.closest?.('#modal-text table')) cursor(false);}, true);
        for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, up, true);
        // A press on a border is not a click into the cell.
        window.addEventListener('click', event => {if (last && performance.now() - last.at < 600 && event.target.closest?.('#modal-text table')) {event.preventDefault(); event.stopPropagation();}}, true);
    }
    return {start, check, columnAdded, columnRemoved, read, write, clear};
})();

/* ---------- pasted tables ---------- */
const notePastedTables = (() => {
    'use strict';
    const MAX_ROWS = 300, MAX_COLS = 30, KEEP = ['font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'vertical-align'];
    let paint = null;
    // → [r, g, b] 0…255, or null when there is no (visible) colour.
    function rgb(value) {
        if (!value || /^(inherit|initial|unset|currentcolor|transparent|windowtext|auto)$/i.test(value.trim())) return null;
        paint ||= document.createElement('canvas').getContext('2d');
        paint.fillStyle = '#010203'; paint.fillStyle = value;
        const text = paint.fillStyle; if (text === '#010203') return null;
        if (text[0] === '#') return [1, 3, 5].map(i => parseInt(text.slice(i, i + 2), 16));
        const part = text.match(/[\d.]+/g).map(Number); return part[3] < .15 ? null : part.slice(0, 3);
    }
    const light = c => (c[0] * .299 + c[1] * .587 + c[2] * .114) / 255;
    // Only real colours are kept: black / grey text and white or dark backgrounds belong to the other page's look.
    const textColour = value => {const c = rgb(value); return c && light(c) < .72 && Math.max(...c) - Math.min(...c) > 40 ? value : '';};
    const backColour = value => {const c = rgb(value); return c && light(c) > .6 && Math.min(...c) < 236 ? value : '';};
    function tidyStyle(element) {
        const s = element.style, keep = {};
        for (const name of KEEP) {const v = s.getPropertyValue(name); if (v) keep[name] = v;}
        if (/^(normal|400)$/.test(keep['font-weight'] || '')) delete keep['font-weight'];
        if (keep['font-style'] === 'normal') delete keep['font-style'];
        if (/^none/.test(keep['text-decoration'] || '')) delete keep['text-decoration'];
        if (/^none/.test(keep['text-decoration-line'] || '')) delete keep['text-decoration-line'];
        if (!/^(sub|super)$/.test(keep['vertical-align'] || '')) delete keep['vertical-align'];
        const colour = textColour(s.color), back = backColour(s.backgroundColor);
        element.removeAttribute('style');
        for (const name in keep) s.setProperty(name, keep[name]);
        if (colour) s.color = colour;
        if (back) s.backgroundColor = back;
        if (!s.length) element.removeAttribute('style');
    }
    function cellHtml(source) {
        const box = document.createElement('div'); box.innerHTML = source.innerHTML;
        for (const node of [...box.querySelectorAll('*')]) {
            if (node.matches('img') || node.closest('[data-note-math],[data-inline-image]')) continue;
            const tag = node.localName;
            for (const name of ['class', 'width', 'height', 'align', 'valign', 'size', 'face', 'dir', 'lang', 'id']) if (!(name === 'class' && /note-/.test(node.className))) node.removeAttribute(name);
            if (node.hasAttribute('color') && !textColour(node.getAttribute('color'))) node.removeAttribute('color');
            tidyStyle(node);
            if (/^h[1-6]$/.test(tag)) {const bold = document.createElement('b'); bold.append(...node.childNodes); const line = document.createElement('div'); line.append(bold); node.replaceWith(line);}
            else if (tag === 'p') {const line = document.createElement('div'); line.append(...node.childNodes); if (node.getAttribute('style')) line.setAttribute('style', node.getAttribute('style')); node.replaceWith(line);}
            else if (/^(span|font)$/.test(tag) && !node.attributes.length) node.replaceWith(...node.childNodes);
        }
        while (box.children.length === 1 && box.childNodes.length === 1 && box.firstChild.localName === 'div' && !box.firstChild.attributes.length) box.replaceChildren(...box.firstChild.childNodes);
        while (box.lastChild && (box.lastChild.nodeName === 'BR' || box.lastChild.nodeType === 3 && !box.lastChild.data.replace(/[\s\u00a0]/g, ''))) box.lastChild.remove();
        while (box.firstChild?.nodeType === 3 && !box.firstChild.data.trim()) box.firstChild.remove();
        return box.innerHTML.trim();
    }
    // One pasted <table> → the site's table block; null = leave it as it is (page layout, nested, far too big).
    function block(table) {
        if (table.closest('[data-note-table]') || table.querySelector('table')) return null;
        const grid = tableGrid(table);
        if (!grid.rows || !grid.cols || grid.rows > MAX_ROWS || grid.cols > MAX_COLS) return null;
        const bold = cell => {const text = cell.textContent.trim(); return !text || /^(bold|[6-9]00)$/.test(cell.style.fontWeight) || [...cell.querySelectorAll('b,strong,[style*="bold"],[style*="700"]')].some(b => b.textContent.trim() === text);};
        const firstRow = [...table.rows[0].cells];
        const header = firstRow.length > 0 && (firstRow.every(c => c.tagName === 'TH') || table.rows[0].parentElement.tagName === 'THEAD'
            || grid.rows > 1 && firstRow.some(c => c.textContent.trim()) && firstRow.every(bold) && ![...table.rows].slice(1).every(row => [...row.cells].every(bold)));
        const wrapper = document.createElement('div'); wrapper.className = 'note-table-block'; wrapper.dataset.noteTable = '1'; wrapper.contentEditable = 'false';
        const scroll = document.createElement('div'); scroll.className = 'note-table-scroll';
        const made = document.createElement('table'), body = document.createElement('tbody'); made.append(body); scroll.append(made); wrapper.append(scroll);
        [...table.rows].forEach((row, r) => {
            const line = document.createElement('tr'); body.append(line);
            for (const cell of row.cells) {
                const p = grid.pos.get(cell), next = createEditableCell(header && r === 0 || cell.tagName === 'TH' && r > 0 ? 'th' : 'td', cellHtml(cell), true);
                setTableCellSpan(next, p.rows, p.cols);
                const align = cell.style.textAlign || cell.getAttribute('align') || '', back = backColour(cell.style.backgroundColor || cell.getAttribute('bgcolor')), colour = textColour(cell.style.color);
                if (/^center$/i.test(align)) next.style.textAlign = 'center';
                if (back && !(header && r === 0)) next.style.backgroundColor = back;
                if (colour) next.style.color = colour;
                if (/^(bold|[6-9]00)$/.test(cell.style.fontWeight) && next.tagName === 'TD' && next.textContent.trim()) next.innerHTML = '<b>' + next.innerHTML + '</b>';
                line.append(next);
            }
        });
        compactTable(made);
        return wrapper;
    }
    /* html (already cleaned) → {html, blocks}: each table and 摺疊區 is replaced by a marker line that `finish` swaps for the
       real block after the paste, because the browser's own paste would add styles inside the cells. */
    const MARK = n => '\u2060nd-table-' + n + '\u2060';
    function prepare(html) {
        if (!/<table|<details|note-fold/i.test(html || '')) return null;
        const box = document.createElement('template'); box.innerHTML = html;
        const blocks = [];
        // A 摺疊區 goes in as a whole too (the browser's own paste would pull its title into the line and lose the rest).
        noteFolds.toEditor(box.content);
        for (const fold of [...box.content.querySelectorAll('.note-fold')]) {
            if (fold.parentElement?.closest('.note-fold')) continue;
            for (const table of [...fold.querySelectorAll('table')]) {const made = table.closest('[data-note-table]') ? null : block(table); if (made) table.replaceWith(made);}
            const line = document.createElement('div'); line.textContent = MARK(blocks.length); blocks.push(fold); fold.replaceWith(line);
        }
        for (const table of [...box.content.querySelectorAll('table')]) {
            if (table.closest('[data-note-table]')) continue;
            // A single copied Excel cell is just its text.
            if (table.rows.length === 1 && table.rows[0].cells.length === 1 && !table.querySelector('table')) {
                const text = document.createElement('span'); text.innerHTML = cellHtml(table.rows[0].cells[0]); table.replaceWith(...text.childNodes); blocks.touched = true; continue;
            }
            const made = block(table); if (!made) continue;
            // The title some pages put on a table (<caption>) stays, as a line above it.
            if (table.caption?.textContent.trim()) {const title = document.createElement('div'); title.innerHTML = cellHtml(table.caption); table.before(title);}
            const line = document.createElement('div'); line.textContent = MARK(blocks.length); blocks.push(made); table.replaceWith(line);
        }
        if (!blocks.length && !blocks.touched) return null;
        const only = blocks.length === 1 && blocks[0].matches('[data-note-table]') && box.content.textContent.trim() === MARK(0) && !box.content.querySelector('img');
        return {html: box.innerHTML, blocks, only};
    }
    function finish(editor, blocks) {
        blocks.forEach((made, n) => {
            const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT); let node;
            while ((node = walker.nextNode()) && !node.data.includes(MARK(n))) { /* next */ }
            if (!node) {editor.append(made); return;}
            node.data = node.data.replace(MARK(n), '');
            // The marker line itself, up to the first place that holds something else.
            let host = node;
            while (host.parentElement && host.parentElement !== editor && !host.parentElement.matches('td,th,li') && !host.parentElement.textContent.trim() && !host.parentElement.querySelector('img,[data-note-table],[data-note-math]')) host = host.parentElement;
            if (!host.textContent.trim()) host.replaceWith(made); else host.after(made);
            const after = made.nextSibling; if (made.matches('.note-fold')) return;
            if (!after || after.nodeType === 1 && after.matches('[data-note-table]')) {const space = document.createElement('div'); space.innerHTML = '<br>'; made.after(space);}
        });
        const last = blocks.at(-1)?.nextSibling; if (!last) return;
        const caret = document.createRange(); caret.selectNodeContents(last); caret.collapse(true);
        const selection = getSelection(); selection.removeAllRanges(); selection.addRange(caret);
    }
    /* Tables pasted before this version have no tools: click into one and a small button offers to make it a real one. */
    let offer = null;
    const hideOffer = () => {offer?.remove(); offer = null;};
    function onClick(event) {
        hideOffer();
        const table = event.target.closest?.('#modal-text table'); if (!table || table.closest('[data-note-table]')) return;
        const made = block(table); if (!made) return;
        offer = document.createElement('button'); offer.type = 'button'; offer.id = 'note-table-offer'; offer.textContent = '變成可編輯的表格';
        offer.title = '加上框線和表格工具，文字都會保留';
        offer.addEventListener('mousedown', e => e.preventDefault());
        offer.addEventListener('click', () => {
            const now = table.isConnected && block(table); hideOffer(); if (!now) return;
            noteEditorHistory.step(); table.replaceWith(now); prepareNoteTablesInEditor(); noteEditorHistory.step();
            now.querySelector('th,td')?.focus();
        });
        document.getElementById('noteModal').append(offer);
        const box = table.getBoundingClientRect(), area = document.getElementById('modal-text').getBoundingClientRect();
        offer.style.left = Math.max(area.left + 8, Math.min(box.right, area.right - 20) - offer.offsetWidth) + 'px';
        offer.style.top = Math.max(area.top + 4, box.top - offer.offsetHeight - 6) + 'px';
    }
    function start() {
        const editor = document.getElementById('modal-text');
        editor.addEventListener('click', onClick);
        editor.addEventListener('scroll', hideOffer, {passive: true}); editor.addEventListener('input', hideOffer);
        document.addEventListener('pointerdown', event => {if (offer && event.target !== offer) hideOffer();}, true);
    }
    return {prepare, finish, block, start};
})();

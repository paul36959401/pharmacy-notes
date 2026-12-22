/* Source: 33-object-tools.js */
/* 圖片和表格的小工具列（v56）: one white bar for both, never on the words.
 *  - Computer: upright in the empty margin left of the text, beside the picture or table that is being used. It follows
 *    while the text scrolls. The text column keeps this margin at every window width.
 *  - Phone: a row of its own on top of the toolbar (the text area gets a little lower; the lines do not move).
 *  - The same tools are in the right-click bar (99-context-menu.js), so both lists live here.
 * The buttons call handleInlineImageAction / handleNoteTableAction (30-rich-editor.js). */
const noteObjectTools = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    // [action, name, icon, more about it]; null = a gap
    const TOOLS = {
        picture: [
            ['edit', '編輯／標記', 'pen', '畫記、旋轉、裁切'],
            ['larger', '放大圖片', 'expand', ''],
            ['smaller', '縮小圖片', 'shrink', ''],
            null,
            ['delete', '刪除圖片', 'trash', 'Backspace 或 Delete 也可以']
        ],
        table: [
            ['row-above', '上面加一列', 'row-above', ''],
            ['row-below', '下面加一列', 'row-below', ''],
            ['delete-row', '刪除這一列', 'row-delete', ''],
            null,
            ['col-left', '左邊加一欄', 'col-left', ''],
            ['col-right', '右邊加一欄', 'col-right', ''],
            ['delete-col', '刪除這一欄', 'col-delete', ''],
            null,
            ['select-mode', '選取好幾格', 'border-all', '按住滑鼠拖過要選的格子；也可以按 Shift 再點。選好可以上色、合併、複製、按 Delete 清空'],
            ['merge-cells', '合併格子', 'merge', '字都會保留'],
            ['split-cell', '拆開格子', 'split', '把合併過的格子拆開'],
            ['toggle-header', '標題列', 'table-header', '第一列要不要當標題'],
            null,
            ['delete-table', '刪除整張表格', 'trash', '']
        ]
    };
    const ATTRIBUTE = {picture: 'data-inline-action', table: 'data-table-action'};
    const phone = window.matchMedia('(max-width: 650px)');
    let bar = null, modal, editor, kind = '', object = null, frame = 0, margin = null;

    const icon = name => '<i class="fas fa-' + name + '" aria-hidden="true"></i>';
    const buttons = type => TOOLS[type].map(tool => tool
        ? '<button type="button" tabindex="-1" ' + ATTRIBUTE[type] + '="' + tool[0] + '" data-tool-label="' + tool[1] + '" data-tool-detail="' + tool[3] + '" aria-label="' + tool[1] + '">' + icon(tool[2]) + '</button>'
        : '<span class="object-split"></span>').join('');

    /* ---------- which picture or table is being used ---------- */
    function current() {
        if (!modal.classList.contains('active') || noteImageEditor.isOpen()) return null;
        if (selectedInlineImage?.isConnected) return ['picture', selectedInlineImage];
        const focus = document.activeElement, anchor = getSelection()?.anchorNode;
        if (!editor.contains(focus)) return kind === 'table' && object.isConnected && object.contains(anchor) ? ['table', object] : null;
        const node = focus !== editor ? focus : anchor?.nodeType === 1 ? anchor : anchor?.parentElement;
        const table = node?.closest?.('[data-note-table="1"]');
        return table && editor.contains(table) ? ['table', table] : null;
    }
    function update() {
        frame = 0;
        if (!bar) return;
        const next = current();
        if (!next) {if (!bar.hidden) {bar.hidden = true; kind = ''; object = null;} return;}
        const changed = next[0] !== kind || next[1] !== object || bar.hidden;
        if (next[0] !== kind) {
            bar.innerHTML = (next[0] === 'table' ? '<button type="button" tabindex="-1" class="table-drag-handle" draggable="true" data-tool-label="搬動表格" data-tool-detail="抓住這裡，把整張表格拖到別的地方" aria-label="搬動表格">' + icon('grip-vertical') + '</button>' : '') + buttons(next[0]);
            bar.className = 'object-' + next[0]; bar.setAttribute('aria-label', next[0] === 'picture' ? '圖片工具' : '表格工具');
        }
        [kind, object] = next;
        if (kind === 'table') {
            const on = object.classList.contains('cell-selection-mode'), button = bar.querySelector('[data-table-action="select-mode"]');
            if (button.classList.contains('active') !== on) {button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on));}
        }
        if (changed) {bar.hidden = false; margin = null; if (phone.matches) reveal();}
        place();
    }
    const soon = () => {if (!frame && (!bar?.hidden || selectedInlineImage || document.activeElement !== editor || getSelection()?.anchorNode?.parentElement?.closest?.('[data-note-table="1"]'))) frame = requestAnimationFrame(update);};

    /* ---------- where: beside the text, never on it ---------- */
    function place() {
        if (!bar || bar.hidden || !object?.isConnected || phone.matches) return;
        const area = editor.getBoundingClientRect(), box = object.getBoundingClientRect();
        margin ??= parseFloat(getComputedStyle(editor).paddingLeft) || 0;
        const height = bar.offsetHeight, low = area.top + 4, high = Math.max(low, area.bottom - height - 4);
        bar.style.left = Math.round(Math.max(4, area.left + margin - bar.offsetWidth - 7)) + 'px';
        bar.style.top = Math.round(Math.max(low, Math.min(box.top, high))) + 'px';
        bar.style.visibility = box.bottom < area.top + 10 || box.top > area.bottom - 10 ? 'hidden' : '';
    }
    // Phone: the row takes some height from the text area; what was tapped stays in sight.
    function reveal() {
        const top = editor.getBoundingClientRect(), box = object.getBoundingClientRect(), over = Math.min(box.bottom, box.top + 70) - top.bottom + 6;
        if (over > 0) editor.scrollTop += over;
    }

    function start() {
        modal = $('noteModal'); editor = $('modal-text');
        if (bar || !modal || !editor) return;
        bar = document.createElement('div');
        bar.id = 'object-tools'; bar.hidden = true; bar.setAttribute('role', 'toolbar');
        editor.after(bar);
        bar.addEventListener('mousedown', event => {if (!event.target.closest('.table-drag-handle')) event.preventDefault();});   // the caret stays where it is
        bar.addEventListener('click', event => {
            const picture = event.target.closest('[data-inline-action]')?.dataset.inlineAction, table = event.target.closest('[data-table-action]')?.dataset.tableAction;
            if (picture && selectedInlineImage) handleInlineImageAction(selectedInlineImage, picture);
            else if (table && object?.isConnected) handleNoteTableAction(object, table);
            soon();
        });
        bar.addEventListener('dragstart', event => {
            if (!event.target.closest?.('.table-drag-handle') || kind !== 'table') return;
            draggedNoteTable = object;
            object.classList.add('note-table-dragging');
            event.dataTransfer.effectAllowed = 'move';
            event.dataTransfer.setData('text/plain', 'note-table');
        });
        bar.addEventListener('dragend', () => {
            document.querySelectorAll('#modal-text .note-table-dragging').forEach(table => table.classList.remove('note-table-dragging'));
            draggedNoteTable = null;
            removeTableDropMarker(); soon();
        });
        bindNoteToolbarTooltip(bar, undefined, {beside: true});
        document.addEventListener('selectionchange', soon);
        editor.addEventListener('focusin', soon); editor.addEventListener('focusout', soon);
        editor.addEventListener('input', soon); editor.addEventListener('load', soon, true);
        document.addEventListener('scroll', () => {if (!bar.hidden) place();}, {capture: true, passive: true});
        window.addEventListener('resize', () => {margin = null; if (!bar.hidden) place();}, {passive: true});
        // Closed (Esc, 完成): the bar goes too.
        new MutationObserver(() => {if (!bar.hidden && !modal.classList.contains('active')) update();}).observe(modal, {attributes: true, attributeFilter: ['class']});
    }
    return {start, update, soon, place, TOOLS, state: () => ({kind, object})};
})();

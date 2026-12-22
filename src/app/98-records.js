/* Source: 98-records.js */
/* 紀錄與還原 (v56): one window for everything that brings earlier content back. It used to be three windows.
 *  編輯紀錄 (10-notes-and-filters.js) · 垃圾桶 and 筆記版本 (86-recovery.js) · 每週備份 (99-backups.js)
 * From an entry in 編輯紀錄 there is a direct way to the versions of that note, or to the trash when it was deleted. */
const noteRecords = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const PANEL = {history: 'records-history', trash: 'records-recovery', version: 'records-recovery', backup: 'records-backup'};
    const ABOUT = {
        history: '哪一天改了哪幾則筆記（保留 90 天）。',
        trash: '刪掉的筆記保留 30 天，選一則按「還原」就回來。',
        version: '每則筆記修改前的樣子，每則最多留 10 份。還原前會先把現在的內容也留一份。',
        backup: '整個科目每週自動備份一次，保留最近 8 份。還原會讓整個科目回到那一天；還原前會先備份現在的內容，所以還可以再回來。'
    };
    let current = '', opener = null;
    const isOpen = () => $('recordsModal').classList.contains('active');
    function show(tab, noteId = null) {
        current = PANEL[tab] ? tab : 'history';
        for (const button of document.querySelectorAll('[data-records-tab]')) button.setAttribute('aria-selected', String(button.dataset.recordsTab === current));
        for (const id of new Set(Object.values(PANEL))) $(id).hidden = id !== PANEL[current];
        $('records-about').textContent = ABOUT[current];
        if (current === 'history') renderHistory(); else if (current === 'backup') noteBackups.show(); else noteRecovery.show(current, noteId);
    }
    function open(tab = 'history', noteId = null) {
        if (!isOpen()) {opener = document.activeElement; $('recordsModal').classList.add('active');}
        show(tab, noteId);
    }
    function close() {
        if (noteRecovery.isBusy()) return;   // (a note is being put back)
        $('recordsModal').classList.remove('active'); current = '';
        opener?.focus?.({preventScroll: true}); opener = null;
    }
    function start() {for (const button of document.querySelectorAll('[data-records-tab]')) button.addEventListener('click', () => show(button.dataset.recordsTab));}
    return {start, open, close, tab: () => isOpen() ? current : ''};
})();
function openRecords(tab, noteId) {noteRecords.open(tab, noteId);}
function closeRecords() {noteRecords.close();}
noteRecords.start();

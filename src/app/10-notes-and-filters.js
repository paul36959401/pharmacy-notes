/* Source: 10-notes-and-filters.js */
    function setSyncStatus(status, message = '') {
        const dot = document.getElementById('status-dot'), label = document.getElementById('status-text');
        dot.className = 'status-dot dot-' + (status === 'success' ? 'success' : status === 'error' ? 'error' : 'syncing');
        label.textContent = message || (status === 'success' ? '同步完成' : status === 'error' ? '同步失敗' : '同步中…');
        label.style.color = status === 'success' ? '#10b981' : status === 'error' ? '#ef4444' : '#555';
        const control = document.getElementById('sync-status');
        control.dataset.syncState = status;
        control.setAttribute('aria-label', '雲端同步：' + label.textContent);
    }

    // Deep equality without turning both notes into text (much faster for thousands of notes).
    function noteSameValue(a, b) {
        if (a === b) return true;
        if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
        const ak = Object.keys(a), bk = Object.keys(b);
        if (ak.length !== bk.length) return false;
        for (let i = 0; i < ak.length; i++) if (ak[i] !== bk[i] || !noteSameValue(a[ak[i]], b[bk[i]])) return false;
        return true;
    }
    function normalizeLoadedData(data) {
        const previousNotes = new Map(notesData.map(note => [String(note.id), note]));
        let rawNotes = [];
        if (Array.isArray(data)) rawNotes = data;
        else if (data && Array.isArray(data.notes)) rawNotes = data.notes;

        noteRecovery.load(rawNotes.filter(isRecoveryCarrier));
        const historyCarrier = rawNotes.find(item => item && (item.id === HISTORY_SYSTEM_ID || item._type === 'system-history'));
        const categoryCarrier = rawNotes.find(item => item && (item.id === CATEGORY_SYSTEM_ID || item._type === 'system-categories'));
        const drawLogCarrier = rawNotes.find(item => item && item.id === DRAW_LOG_SYSTEM_ID);
        drawLog = noteDrawLog.normalize(drawLogCarrier?.records);
        editHistory = Array.isArray(historyCarrier?.records) ? historyCarrier.records : (Array.isArray(data?.editHistory) ? data.editHistory : []);
        const rawCategoryDefinitions = Array.isArray(categoryCarrier?.records)
            ? categoryCarrier.records
            : (Array.isArray(data?.categories) ? data.categories : []);
        categoryDefinitions = rawCategoryDefinitions
            .filter(item => item && item.id && item.name)
            .map(item => {
                const name = String(item.name).trim().slice(0, 30);
                return {
                    id: String(item.id),
                    name,
                    abbr: normalizeCategoryAbbr(item.abbr ?? item.shortLabel ?? item.shortName ?? '', name),
                    color: normalizeCategoryColor(item.color)
                };
            });

        notesData = rawNotes
            .filter(item => item && !isRecoveryCarrier(item) && item.id !== HISTORY_SYSTEM_ID && item._type !== 'system-history' && item.id !== CATEGORY_SYSTEM_ID && item._type !== 'system-categories' && item.id !== DRAW_LOG_SYSTEM_ID)
            .map(note => noteSafeContent.note(note));
        notesData.forEach(note => {
            note.title = cleanNoteTitle(note.title || '');

            if (Object.prototype.hasOwnProperty.call(note, 'imageAnnotations')) {
                delete note.imageAnnotations;
                removedLegacyDrawingData = true;
            }

            const cleanedText = sanitizeNoteHtml(stripLegacyImageDrawingMarkup(note.text || ''));
            if (cleanedText !== (note.text || '')) {
                note.text = cleanedText;
                removedLegacyDrawingData = true;
            }
        });

        // 相容未來或舊版可能使用的 categories 欄位；分類名稱也會自動建立成正式分類。
        notesData.forEach(note => {
            const rawIds = Array.isArray(note.categoryIds) ? note.categoryIds : (Array.isArray(note.categories) ? note.categories : []);
            note.categoryIds = rawIds.map(value => {
                const raw = String(value);
                const byId = categoryDefinitions.find(category => category.id === raw);
                if (byId) return byId.id;
                const byName = categoryDefinitions.find(category => category.name === raw);
                if (byName) return byName.id;
                if (!raw.trim()) return null;
                const created = createCategoryDefinition(raw.trim(), nextCategoryColor(), false);
                return created?.id || null;
            }).filter((id, index, arr) => id && arr.indexOf(id) === index);
            delete note.categories;
        });
        // Keep the same object for notes whose content did not change, so the save
        // step can reuse its earlier work instead of re-processing every note.
        notesData = notesData.map(note => {
            const previous = previousNotes.get(String(note.id));
            return previous && previous !== note && (noteSameValue(previous, note) || JSON.stringify(previous) === JSON.stringify(note)) ? previous : note;
        });
        pruneHistory();
    }

    window.noteDriveStart = async function () {
        for (const initialize of [setupCategorySearch, initializeNoteToolbar, initializeEditorColorMemory, initializeEditorColorShortcuts, initializeDismissibleNotePanels, initializePreviewMode, setupUpperSideMouseAddShortcut, setupLowerSideMouseBackShortcut, setupNoteListInteractions, setupImageImport, setupInlineImageEditor, setupNoteTableEditor, setupPreviewSorting]) {
            try { initialize(); } catch (error) { console.error('編輯功能初始化未完成：', error.name); }
        }
        noteBrowse.initialize();
        noteSearchNavigation.initialize();
        noteRecovery.initialize();
        initializeDriveWorkspace();
        noteInstantEditor.initialize();
        noteFloatingKeyboard.initialize();
        noteGalleryConverter.initialize();
        noteLinkedImages.initialize();
        noteAppearance.initialize();
        noteDrawLog.refreshEntry();
        noteImageSearch.start(); notePictureWords.start();
        await notePersistence.start();
    };

    let autoSaveTimer = null;
    let autoSaveInFlight = false;
    let autoSaveQueued = false;

    function buildSavePayload() {
        pruneHistory();

        return [
            ...notesData,
            ...noteRecovery.carriers(),
            {
                id: HISTORY_SYSTEM_ID,
                _type: 'system-history',
                records: editHistory
            },
            {
                id: CATEGORY_SYSTEM_ID,
                _type: 'system-categories',
                records: categoryDefinitions
            },
            {
                id: DRAW_LOG_SYSTEM_ID,
                _type: 'system-draw-log',
                records: noteDrawLog.prune(drawLog)
            }
        ];
    }

    function autoSave(delay = null) { notePersistence.queueSave(delay); }
    function flushAutoSave() { return notePersistence.flush(); }

    function readPreviewModePreference() {
        try {
            return localStorage.getItem(PREVIEW_MODE_STORAGE_KEY) === '1';
        } catch (error) {
            return false;
        }
    }

    function savePreviewModePreference() {
        try {
            localStorage.setItem(
                PREVIEW_MODE_STORAGE_KEY,
                isPreviewMode ? '1' : '0'
            );
        } catch (error) {}
    }

    function showPreviewModeToast(message, ms = 1200) {
        const toast = document.getElementById('preview-mode-toast');
        if (!toast) return;

        toast.textContent = message;
        toast.classList.add('active');

        if (previewToastTimer) clearTimeout(previewToastTimer);
        previewToastTimer = setTimeout(() => {
            toast.classList.remove('active');
        }, ms);
    }

    function resetEditingFiltersForPreview() {
        clearRandomDraw(false);

        if (isStarFilterActive) {
            isStarFilterActive = false;
            const button = document.getElementById('btn-filter-star');
            if (button) {
                button.classList.remove('active');
                renderStarFilterControl();
            }
        }

        /* 不清除 activeCategoryFilterId：
           預覽模式必須保留並允許分類標籤篩選。 */
        updateCategoryUi();
    }

    function updatePreviewModeUi(options = {}) {
        const showToast = !!options.showToast;

        document.body.classList.toggle('preview-mode', isPreviewMode);

        const previewButton =
            document.getElementById('fab-preview-toggle');
        const previewIcon =
            document.getElementById('fab-preview-icon');

        previewButton?.classList.toggle(
            'preview-active',
            isPreviewMode
        );
        previewButton?.setAttribute(
            'aria-pressed',
            String(isPreviewMode)
        );

        if (previewIcon) previewIcon.innerHTML = noteToolbarIcon(isPreviewMode ? 'edit' : 'eye');
        const previewLabel = isPreviewMode ? '返回編輯模式' : '預覽模式';
        if (previewButton) {
            previewButton.dataset.toolLabel = previewLabel;
            previewButton.setAttribute('aria-label', previewLabel);
        }
        for (const id of ['fab-history', 'btn-category-overview', 'fab-sort-move', 'fab-add', 'btn-filter-star', 'btn-random-draw']) {
            const button = document.getElementById(id);
            if (button) button.disabled = isPreviewMode;
        }

        if (showToast) {
            showPreviewModeToast(
                isPreviewMode
                    ? '已進入預覽模式：可搜尋及點分類標籤篩選'
                    : '已返回編輯模式'
            );
        }
    }

    function initializePreviewMode() {
        isPreviewMode = readPreviewModePreference();

        if (isPreviewMode) {
            resetEditingFiltersForPreview();
        }

        updatePreviewModeUi();
    }


    function capturePreviewViewportAnchor() {
        const viewportX = Math.max(
            10,
            Math.min(window.innerWidth - 10, window.innerWidth * 0.5)
        );
        const viewportY = Math.max(
            10,
            Math.min(window.innerHeight - 10, window.innerHeight * 0.45)
        );

        const anchorNote = document
            .elementsFromPoint(viewportX, viewportY)
            .map(element => element.closest?.('.note-item[data-id]'))
            .find(Boolean);

        return {
            noteId: anchorNote?.dataset?.id || null,
            noteTop: anchorNote?.getBoundingClientRect().top ?? null,
            scrollX: window.scrollX,
            scrollY: window.scrollY
        };
    }

    function restorePreviewViewportAnchor(anchor) {
        if (!anchor) return;
        if (anchor.noteId) noteBrowse.reveal(anchor.noteId);

        const restore = () => {
            if (anchor.noteId && Number.isFinite(anchor.noteTop)) {
                const note = document.querySelector(
                    `.note-item[data-id="${CSS.escape(anchor.noteId)}"]`
                );

                if (note) {
                    const newTop = note.getBoundingClientRect().top;
                    window.scrollBy({
                        left: 0,
                        top: newTop - anchor.noteTop,
                        behavior: 'auto'
                    });
                    return;
                }
            }

            window.scrollTo({
                left: anchor.scrollX,
                top: anchor.scrollY,
                behavior: 'auto'
            });
        };

        /* body class、上方工具列與筆記重新渲染都完成後再復原位置。 */
        requestAnimationFrame(() => {
            requestAnimationFrame(restore);
        });
    }

    function togglePreviewMode() {
        const viewportAnchor = capturePreviewViewportAnchor();

        isPreviewMode = !isPreviewMode;

        if (isPreviewMode) {
            resetEditingFiltersForPreview();
            closeMoveModal();
        }

        savePreviewModePreference();
        updatePreviewModeUi({ showToast: true });
        filterNotes();
        restorePreviewViewportAnchor(viewportAnchor);
    }

    function previewModeBlocksEditing() {
        if (!isPreviewMode) return false;

        showPreviewModeToast(
            '目前是預覽模式，請先按上方預覽圖示返回編輯'
        );
        return true;
    }

    const ADD_NOTE_MOUSE_BUTTON = 4;
    let lastUpperSideMouseAddAt = 0;

    function upperSideMouseButtonPressed(event) {
        return (
            event.button === ADD_NOTE_MOUSE_BUTTON ||
            (event.buttons & 16) === 16
        );
    }

    function handleUpperSideMouseAddShortcut(event) {
        if (!upperSideMouseButtonPressed(event)) return;

        /* 阻止瀏覽器把側邊上鍵當成上一頁／下一頁。 */
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') {
            event.stopImmediatePropagation();
        }

        const now = Date.now();

        /* mousedown、mouseup、auxclick 可能連續觸發，只執行一次。 */
        if (now - lastUpperSideMouseAddAt < 450) return;
        lastUpperSideMouseAddAt = now;

        if (event.type !== 'mousedown') return;

        const noteModal = document.getElementById('noteModal');
        const noteModalActive =
            noteModal?.classList.contains('active');

        const activeOverlays = Array.from(
            document.querySelectorAll('.modal-overlay.active')
        );

        /* 編輯／新增筆記時，側邊上鍵直接等同「儲存筆記」。
           圖片編輯打開時＝「完成」；若上面另有表格或其他子視窗，則先不誤觸儲存。 */
        if (noteImageEditor.isOpen()) {void noteImageEditor.apply(); return;}
        if (
            noteModalActive &&
            activeOverlays.length === 1 &&
            activeOverlays[0] === noteModal
        ) {
            saveNote();
            return;
        }

        /* 其他視窗開啟時，不執行新增或儲存。 */
        if (activeOverlays.length > 0) return;

        if (isPreviewMode) {
            showPreviewModeToast(
                '預覽模式不會新增筆記，請先返回編輯模式'
            );
            return;
        }

        openAddModal();
    }

    function setupUpperSideMouseAddShortcut() {
        if (setupUpperSideMouseAddShortcut.done) return;
        setupUpperSideMouseAddShortcut.done = true;

        ['mousedown', 'mouseup', 'auxclick'].forEach(type => {
            window.addEventListener(
                type,
                handleUpperSideMouseAddShortcut,
                true
            );
        });
    }


    const BACK_MOUSE_BUTTON = 3;
    let lastLowerSideMouseBackAt = 0;

    function lowerSideMouseButtonPressed(event) {
        return (
            event.button === BACK_MOUSE_BUTTON ||
            (event.buttons & 8) === 8
        );
    }

    function closeActiveOverlayForMouseBack() {
        const actions = [
            ['noteImageEditModal', () => noteImageEditor.close()],
            ['noteLinkModal', () => closeNoteLinkModal()],
            ['tableCreateModal', () => closeTableCreateModal()],
            ['randomDrawModal', () => closeRandomDrawModal()],
            ['categoryAssignModal', () => closeCategoryAssignModal()],
            ['categoryOverviewModal', () => closeCategoryOverviewModal()],
            ['imageViewer', () => closeImageViewer()],
            ['recordsModal', () => closeRecords()],
            ['moveModal', () => closeMoveModal()],
            ['noteModal', () => closeModal()]
        ];

        for (const [id, closeAction] of actions) {
            const element = document.getElementById(id);
            if (element?.classList.contains('active')) {
                closeAction();
                return true;
            }
        }

        return false;
    }

    function returnOneStepInNoteWebsite() {
        /* 第一優先：退出目前正在編輯或開啟的視窗。 */
        if (closeActiveOverlayForMouseBack()) return;

        /* 分類篩選先解除；在預覽模式中仍留在預覽模式。 */
        if (activeCategoryFilterId) {
            clearCategoryFilter();
            showPreviewModeToast('已取消分類篩選，顯示全部筆記');
            window.scrollTo({ top: 0, behavior: 'smooth' });
            return;
        }

        /* 若目前是星號篩選，也回到全部筆記。 */
        if (isStarFilterActive) {
            isStarFilterActive = false;
            const button = document.getElementById('btn-filter-star');
            if (button) {
                button.classList.remove('active');
                renderStarFilterControl();
            }
            filterNotes();
            showPreviewModeToast('已取消星號篩選');
            return;
        }

        /* 有搜尋內容時，先清除搜尋。 */
        const searchInput = document.getElementById('search-input');
        if (searchInput?.value) {
            searchInput.value = '';
            filterNotes();
            showPreviewModeToast('已清除搜尋，顯示全部筆記');
            return;
        }

        /* 剛才跳頁（最後一頁、搜尋、備忘錄…）的話，回到跳之前那一頁。 */
        if (noteReturn.back()) return;

        /* 預覽模式沒有其他上一層時，返回完整編輯模式。 */
        if (isPreviewMode) {
            togglePreviewMode();
            return;
        }

        showPreviewModeToast('目前沒有可返回的上一步');
    }

    function handleLowerSideMouseBackShortcut(event) {
        if (!lowerSideMouseButtonPressed(event)) return;

        /* 阻止瀏覽器把側邊下鍵當成上一頁，避免離開筆記網站。 */
        event.preventDefault();
        event.stopPropagation();
        if (typeof event.stopImmediatePropagation === 'function') {
            event.stopImmediatePropagation();
        }

        if (event.type !== 'mousedown') return;

        const now = Date.now();
        if (now - lastLowerSideMouseBackAt < 420) return;
        lastLowerSideMouseBackAt = now;

        returnOneStepInNoteWebsite();
    }

    function setupLowerSideMouseBackShortcut() {
        if (setupLowerSideMouseBackShortcut.done) return;
        setupLowerSideMouseBackShortcut.done = true;

        ['mousedown', 'mouseup', 'auxclick'].forEach(type => {
            window.addEventListener(
                type,
                handleLowerSideMouseBackShortcut,
                true
            );
        });
    }


    function localDateKey(value = new Date()) {
        const d = value instanceof Date ? value : new Date(value);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    }

    function stripHtml(html = '') { return notePlainText(html); }

    function notePreview(note) {
        const title = cleanNoteTitle(note?.title || '');
        const text = stripHtml(note?.text || '');
        if (title && text) return `${title}｜${text}`.slice(0,160);
        if (title) return title.slice(0,160);
        if (text) return text.slice(0,160);
        const galleryCount = Array.isArray(note?.images) ? note.images.length : (note?.image ? 1 : 0);
        const temp = document.createElement('div');
        temp.innerHTML = note?.text || '';
        const inlineCount = temp.querySelectorAll('[data-inline-image="1"], .inline-note-image').length;
        const total = galleryCount + inlineCount;
        return total ? `純圖片筆記（共 ${total} 張；行內 ${inlineCount} 張）` : '空白筆記';
    }

    function pruneHistory() {
        const cutoff = Date.now() - HISTORY_RETENTION_DAYS * 24 * 60 * 60 * 1000;
        editHistory = editHistory
            .filter(record => record && record.timestamp && new Date(record.timestamp).getTime() >= cutoff)
            .slice(-HISTORY_MAX_RECORDS);
    }

    function addHistoryRecord(action, note, detail = '') {
        editHistory.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            timestamp: new Date().toISOString(),
            action,
            noteId: note?.id || '',
            preview: notePreview(note),
            detail
        });
        pruneHistory();
        updateHistoryBadge();
    }

    function getHistoryForDate(dateKey) {
        return editHistory.filter(record => localDateKey(record.timestamp) === dateKey);
    }

    function updateHistoryBadge() {
        const badge = document.getElementById('today-history-count');
        if (!badge) return;
        const todayRecords = getHistoryForDate(localDateKey());
        const uniqueNoteIds = new Set(todayRecords.map(r => r.noteId).filter(Boolean));
        badge.textContent = uniqueNoteIds.size;
        badge.title = `今天共有 ${todayRecords.length} 次內容異動，涉及 ${uniqueNoteIds.size} 則筆記`;
    }

    function escapeHtml(value = '') {
        return String(value).replace(/[&<>'"]/g, char => ({
            '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;'
        })[char]);
    }

    function escapeAttribute(value = '') {
        return escapeHtml(value);
    }


    const CATEGORY_PALETTE = ['#ef4444','#f97316','#eab308','#22c55e','#14b8a6','#06b6d4','#3b82f6','#6366f1','#8b5cf6','#d946ef','#ec4899','#64748b'];

    function normalizeCategoryColor(color) {
        const value = String(color || '').trim();
        return /^#[0-9a-f]{6}$/i.test(value) ? value.toLowerCase() : '#8b5cf6';
    }

    function nextCategoryColor() {
        return CATEGORY_PALETTE[categoryDefinitions.length % CATEGORY_PALETTE.length];
    }

    /* 分類顏色：照分類的排列順序自動配成一條彩虹（紅→橘→黃→綠→青→藍→紫→桃紅），
       不會繞回紅色，所以每個分類都不同色。只用來顯示，不改存檔裡的資料。 */
    function categoryDisplayColor(category) {
        const n = Math.max(1, categoryDefinitions.length);
        const i = Math.max(0, categoryDefinitions.findIndex(item => item.id === category?.id));
        return hslHex(i * 330 / n, 0.62, 0.48);
    }
    function hslHex(h, s, l) {
        const k = n => (n + h / 30) % 12, a = s * Math.min(l, 1 - l);
        const f = n => Math.round(255 * (l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1)))).toString(16).padStart(2, '0');
        return '#' + f(0) + f(8) + f(4);
    }

    /* The same rainbow, pale (v65; he wants light colours, no filled blocks): background, border and text of a tag in the windows. */
    function categoryTint(category) {
        const n = Math.max(1, categoryDefinitions.length), hue = Math.max(0, categoryDefinitions.findIndex(item => item.id === category?.id)) * 330 / n;
        return `--tag-back:${hslHex(hue, .6, .95)};--tag-line:${hslHex(hue, .42, .8)};--tag-ink:${hslHex(hue, .5, .27)}`;
    }

    function categoryGraphemes(value) {
        const clean = String(value || '').trim();
        if (!clean) return [];

        try {
            if (typeof Intl !== 'undefined' && Intl.Segmenter) {
                const segmenter = new Intl.Segmenter(
                    'zh-TW',
                    { granularity: 'grapheme' }
                );
                return Array.from(
                    segmenter.segment(clean),
                    item => item.segment
                );
            }
        } catch (error) {}

        return Array.from(clean);
    }

    function takeCategoryGraphemes(value, limit = 4) {
        return categoryGraphemes(value)
            .slice(0, Math.max(1, limit))
            .join('');
    }

    const CATEGORY_LABEL_MAX = 8;   // 筆記左側的分類標籤最多 8 個字（超過 4 個字自動換第二行）
    function normalizeCategoryAbbr(value, fallbackName = '') {
        const custom = takeCategoryGraphemes(value, CATEGORY_LABEL_MAX);
        const fallback = takeCategoryGraphemes(fallbackName, 4);

        /* 舊版只有一個字的簡寫，會自動升級成分類名稱前四個字。
           若使用者輸入兩至四個字，則保留自訂內容。 */
        if (categoryGraphemes(custom).length >= 2) return custom;
        return fallback || custom || '分類';
    }

    function categoryDisplayAbbr(category) {
        return takeCategoryGraphemes(
            category?.abbr || category?.name || '分類',
            CATEGORY_LABEL_MAX
        ) || '分類';
    }

    function categoryVerticalLabelHtml(category) {
        return categoryGraphemes(categoryDisplayAbbr(category))
            .map(character => (
                `<span class="note-category-character">${
                    escapeHtml(character)
                }</span>`
            ))
            .join('');
    }

    function categoryTextColor() {
        /* 分類標籤統一使用白色文字，避免同一組標籤黑白混雜。 */
        return '#ffffff';
    }

    function getCategoryById(id) {
        return categoryDefinitions.find(category => category.id === id) || null;
    }

    /* 「還沒分類」 is used like a tag for filtering, but it is not one: it is never stored on a note. */
    const NO_CATEGORY = '__none';
    const activeCategory = () => activeCategoryFilterId === NO_CATEGORY ? {id: NO_CATEGORY, name: '還沒分類', color: '#94a3b8'} : getCategoryById(activeCategoryFilterId);
    const noteInCategory = (note, id) => id === NO_CATEGORY ? !getNoteCategoryIds(note).length : getNoteCategoryIds(note).includes(id);
    function showNotesWithoutCategory() {applyCategoryFilter(NO_CATEGORY);}

    function getNoteCategoryIds(note) {
        return Array.isArray(note?.categoryIds) ? note.categoryIds.filter(id => getCategoryById(id)) : [];
    }

    function createCategoryDefinition(name, color, refresh = true, abbreviation = '') {
        const cleanName = String(name || '').trim().replace(/\s+/g, ' ').slice(0, 30);
        if (!cleanName) return null;
        const duplicate = categoryDefinitions.find(category => category.name.toLowerCase() === cleanName.toLowerCase());
        if (duplicate) return duplicate;
        const category = {
            id: `cat-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            name: cleanName,
            abbr: normalizeCategoryAbbr(abbreviation, cleanName),
            color: normalizeCategoryColor(color || nextCategoryColor())
        };
        categoryDefinitions.push(category);
        if (refresh) {
            updateCategoryUi();
            renderCategoryOverview();
            renderNoteCategoryPicker();
            renderCategoryAssignList();
        }
        return category;
    }

    function updateCategoryUi() {
        const badge = document.getElementById('category-count-badge');

        if (badge) badge.textContent = categoryDefinitions.length;

        const active = activeCategory();
        if (activeCategoryFilterId && !active) activeCategoryFilterId = null;
        const bar = document.getElementById('active-category-filter-bar');
        const button = document.getElementById('btn-category-overview');
        if (active) {
            bar?.classList.remove('hidden');
            const name = document.getElementById('active-category-name');
            const dot = document.getElementById('active-category-dot');
            if (name) name.textContent = active.name;
            document.getElementById('active-category-label').textContent = active.id === NO_CATEGORY ? '目前只顯示：' : '目前只顯示分類：';
            if (dot) dot.style.background = active.color;
            button?.classList.add('active');
        } else {
            bar?.classList.add('hidden');
            button?.classList.remove('active');
        }
    }

    function categoryChipHtml(category, extraClass = '', attrs = '') {
        return `<button type="button" class="category-choice ${extraClass}" style="${categoryTint(category)}" ${attrs}>${escapeHtml(category.name)}</button>`;
    }

    function openCategoryOverviewModal() {
        const search = document.getElementById('category-overview-search');
        if (search) search.value = '';
        renderCategoryOverview();
        document.getElementById('category-manager-more').open = false;
        lockCategoryWindowSize('categoryOverviewModal', ['category-overview-grid', 'category-manager-list']);
        document.getElementById('categoryOverviewModal').classList.add('active');
        // Type to search right away with a mouse; on a phone, no keyboard pops up by itself.
        if (search && matchMedia('(pointer: fine)').matches) requestAnimationFrame(() => search.focus({preventScroll: true}));
    }

    /* 分類視窗的搜尋：分類總覽（上面工具列）和筆記的「設定分類」都有；比對名稱和標籤文字，
       全形／半形、大小寫都一樣。重新畫清單後會再套用一次。 */
    function applyCategorySearch(kind) {
        const input = document.getElementById(kind === 'assign' ? 'category-assign-search' : 'category-overview-search');
        if (!input) return [];
        const query = normalizeSearchText(input.value);
        const roots = kind === 'assign' ? ['category-assign-list'] : ['category-overview-grid', 'category-manager-list'];
        const shown = [];
        for (const id of roots) {
            document.getElementById(id)?.querySelectorAll('[data-category-id]').forEach(element => {
                const category = getCategoryById(element.dataset.categoryId);
                const hit = !query || !category || element.classList.contains('editing') || normalizeSearchText(category.name + ' ' + (category.abbr || '')).includes(query);
                element.hidden = !hit;
                if (hit && category && id !== 'category-manager-list') shown.push(category.id);
            });
        }
        const empty = document.getElementById(kind === 'assign' ? 'category-assign-search-empty' : 'category-overview-search-empty');
        if (empty) {empty.hidden = !query || shown.length > 0 || !categoryDefinitions.length; empty.querySelector('b').textContent = input.value.trim();}
        return shown;
    }
    function setupCategorySearch() {
        for (const input of document.querySelectorAll('[data-category-search]')) {
            const kind = input.dataset.categorySearch;
            input.addEventListener('input', () => applyCategorySearch(kind));
            input.addEventListener('keydown', event => {
                if (event.isComposing || event.keyCode === 229) return;
                // Esc: first clears the search, then (next Esc) closes the window as before.
                if (event.key === 'Escape' && input.value) {event.preventDefault(); event.stopPropagation(); input.value = ''; applyCategorySearch(kind); return;}
                if (event.key !== 'Enter') return;
                event.preventDefault();
                const shown = applyCategorySearch(kind);
                if (shown.length !== 1) return;
                if (kind === 'assign') {toggleAssignCategory(shown[0]); input.select();}
                else applyCategoryFilter(shown[0]);
            });
        }
        // The list for renaming is folded away; opened, it keeps its size while searching like the rest of the window.
        document.getElementById('category-manager-more').addEventListener('toggle', () => {
            if (document.getElementById('categoryOverviewModal').classList.contains('active')) lockCategoryWindowSize('categoryOverviewModal', ['category-overview-grid', 'category-manager-list']);
        });
        document.getElementById('category-assign-search-create')?.addEventListener('click', () => {
            const name = document.getElementById('category-assign-new-name');
            name.value = document.getElementById('category-assign-search').value.trim();
            name.focus();
        });
    }

    function closeCategoryOverviewModal() {
        document.getElementById('categoryOverviewModal').classList.remove('active');
        lockCategoryWindowSize('categoryOverviewModal', ['category-overview-grid', 'category-manager-list'], false);
    }

    /* While searching, the window keeps the size it opened with (it may still grow, never shrinks), so it does
       not jump around: matching tags just leave empty space below them. */
    function lockCategoryWindowSize(modalId, listIds, lock = true) {
        const box = document.querySelector('#' + modalId + ' .modal-content');
        const parts = [box, ...listIds.map(id => document.getElementById(id))].filter(Boolean);
        for (const part of parts) part.style.minHeight = '';
        if (!lock) return;
        // Layout size (the opening zoom animation does not count); min-height on a content-box element excludes its padding and border.
        const heights = parts.map(part => {
            const style = getComputedStyle(part);
            const extra = style.boxSizing === 'border-box' ? 0 : ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((sum, key) => sum + (parseFloat(style[key]) || 0), 0);
            return part.offsetHeight - extra;
        });
        parts.forEach((part, i) => {part.style.minHeight = Math.max(0, Math.floor(heights[i])) + 'px';});
    }

    function renderCategoryOverview() {
        const grid = document.getElementById('category-overview-grid');
        const manager = document.getElementById('category-manager-list');
        if (!grid || !manager) return;
        const none = document.getElementById('category-none'), left = notesData.filter(note => noteInCategory(note, NO_CATEGORY)).length;
        none.textContent = '還沒分類（' + left + ' 則）'; none.disabled = !left;
        if (!categoryDefinitions.length) {
            grid.innerHTML = '<div class="category-empty-hint">目前還沒有分類。請在下方先建立「抗體藥」、「心血管用藥」或「要再複習」等分類。</div>';
        } else {
            const counts = new Map(); for (const note of notesData) for (const id of getNoteCategoryIds(note)) counts.set(id, (counts.get(id) || 0) + 1);
            grid.innerHTML = categoryDefinitions.map(category => {
                const count = counts.get(category.id) || 0, short = categoryDisplayAbbr(category);
                // One line: name (and the short text of the tag when that is something else) and how many notes. A click shows them.
                return `<button type="button" class="category-overview-card ${activeCategoryFilterId === category.id ? 'active' : ''}" style="${categoryTint(category)}" title="${escapeAttribute(category.name)}（${count} 則）" data-category-id="${escapeAttribute(category.id)}" data-on-click="applyCategoryFilter" data-args="[${inlineJsArgument(category.id)}]"><span class="category-card-text"><span class="category-card-name">${escapeHtml(category.name)}</span>${category.name.startsWith(short) ? '' : `<span class="category-card-abbr">${escapeHtml(short)}</span>`}</span><span class="category-card-count">${count}</span></button>`;
            }).join('');
        }
        manager.innerHTML = categoryDefinitions.length ? categoryDefinitions.map(category => `
            <div class="category-manager-row" data-category-id="${escapeAttribute(category.id)}">
                <input class="category-abbr-input" type="text" id="category-abbr-${escapeAttribute(category.id)}" value="${escapeAttribute(category.abbr)}" maxlength="8" title="筆記左側顯示的標籤，最多八個字（超過四個字會換行）">
                <input type="text" id="category-name-${escapeAttribute(category.id)}" value="${escapeAttribute(category.name)}" maxlength="30" title="完整分類名稱">
                <button type="button" class="btn-category-save" data-on-click="updateCategoryDefinition" data-args="[${inlineJsArgument(category.id)}]">儲存</button>
                <button type="button" class="btn-category-delete" data-on-click="deleteCategoryDefinition" data-args="[${inlineJsArgument(category.id)}]">刪除</button>
            </div>`).join('') : '<div class="category-empty-hint">建立後可在這裡改名、改標籤文字或刪除。顏色會照順序自動配成彩虹。</div>';
        applyCategorySearch('overview');
    }

    function createCategoryFromManager() {
        const abbrInput = document.getElementById('category-manager-new-abbr');
        const nameInput = document.getElementById('category-manager-new-name');
        const colorInput = document.getElementById('category-manager-new-color');
        const category = createCategoryDefinition(nameInput.value, colorInput.value, true, abbrInput?.value);
        if (!category) return alert('請輸入分類名稱。');
        if (abbrInput) abbrInput.value = '';
        nameInput.value = '';
        colorInput.value = nextCategoryColor();
        autoSave();
    }

    function updateCategoryDefinition(id) {
        const category = getCategoryById(id);
        if (!category) return;
        const abbrInput = document.getElementById(`category-abbr-${id}`);
        const nameInput = document.getElementById(`category-name-${id}`);
        const colorInput = document.getElementById(`category-color-${id}`);
        const cleanName = String(nameInput?.value || '').trim().replace(/\s+/g, ' ').slice(0, 30);
        if (!cleanName) return alert('分類名稱不能是空白。');
        const duplicate = categoryDefinitions.find(item => item.id !== id && item.name.toLowerCase() === cleanName.toLowerCase());
        if (duplicate) return alert('已經有相同名稱的分類。');
        category.name = cleanName;
        category.abbr = normalizeCategoryAbbr(abbrInput?.value, cleanName);
        if (colorInput) category.color = normalizeCategoryColor(colorInput.value);
        updateCategoryUi();
        renderCategoryOverview();
        renderNoteCategoryPicker();
        renderCategoryAssignList();
        filterNotes();
        autoSave();
    }

    function deleteCategoryDefinition(id) {
        const category = getCategoryById(id);
        if (!category) return;
        const affected = notesData.filter(note => getNoteCategoryIds(note).includes(id));
        if (!confirm(`確定要刪除分類「${category.name}」嗎？\n這會從 ${affected.length} 則筆記移除該分類，但不會刪除筆記。`)) return;
        affected.forEach(note => {
            noteRecovery.beforeEdit(note);
            note.categoryIds = getNoteCategoryIds(note).filter(categoryId => categoryId !== id);
            note.updatedAt = new Date().toISOString();
            addHistoryRecord('編輯', note, `移除已刪除的分類「${category.name}」`);
        });
        categoryDefinitions = categoryDefinitions.filter(item => item.id !== id);
        pendingCategoryIds = pendingCategoryIds.filter(categoryId => categoryId !== id);
        categoryAssignPendingIds = categoryAssignPendingIds.filter(categoryId => categoryId !== id);
        if (activeCategoryFilterId === id) activeCategoryFilterId = null;
        updateCategoryUi();
        renderCategoryOverview();
        renderNoteCategoryPicker();
        renderCategoryAssignList();
        filterNotes();
        autoSave();
    }

    function applyCategoryFilter(id) {
        if (id !== NO_CATEGORY && !getCategoryById(id)) return;
        clearRandomDraw(false);
        // 點分類時直接顯示該分類的全部筆記，避免先前搜尋字或星號篩選把結果又縮小。
        document.getElementById('search-input').value = '';
        if (isStarFilterActive) {
            isStarFilterActive = false;
            const starButton = document.getElementById('btn-filter-star');
            starButton.classList.remove('active');
            renderStarFilterControl();
        }
        activeCategoryFilterId = id;
        closeCategoryOverviewModal();
        updateCategoryUi();
        filterNotes();
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    function clearCategoryFilter() {
        clearRandomDraw(false);
        activeCategoryFilterId = null;
        updateCategoryUi();
        filterNotes();
    }

    function renderNoteCategoryPicker() {
        const picker = document.getElementById('note-category-picker');
        if (!picker) return;
        if (!categoryDefinitions.length) {
            picker.innerHTML = '<div class="category-empty-hint">尚未建立分類；可在下方直接輸入名稱建立。</div>';
            return;
        }
        picker.innerHTML = categoryDefinitions.map(category => categoryChipHtml(
            category,
            pendingCategoryIds.includes(category.id) ? 'selected' : '',
            `data-on-click="togglePendingCategory" data-args="[${inlineJsArgument(category.id)}]" title="點擊勾選／取消"`
        )).join('');
    }

    function togglePendingCategory(id) {
        if (pendingCategoryIds.includes(id)) pendingCategoryIds = pendingCategoryIds.filter(categoryId => categoryId !== id);
        else pendingCategoryIds.push(id);
        renderNoteCategoryPicker();
    }

    function createCategoryFromNoteEditor() {
        const abbrInput = document.getElementById('note-category-new-abbr');
        const nameInput = document.getElementById('note-category-new-name');
        const colorInput = document.getElementById('note-category-new-color');
        const category = createCategoryDefinition(nameInput.value, colorInput.value, true, abbrInput?.value);
        if (!category) return alert('請輸入分類名稱。');
        if (!pendingCategoryIds.includes(category.id)) pendingCategoryIds.push(category.id);
        if (abbrInput) abbrInput.value = '';
        nameInput.value = '';
        colorInput.value = nextCategoryColor();
        renderNoteCategoryPicker();
        autoSave();
    }

    function openNoteCategoryModal(noteId) {
        if (previewModeBlocksEditing()) return;
        const note = resolveLinkedNote(noteId);
        if (!note) return;

        categoryAssignTargetNoteId = note.id;
        categoryAssignPendingIds = [...getNoteCategoryIds(note)];
        categoryAssignEditingId = null;

        const abbrInput = document.getElementById('category-assign-new-abbr');
        const nameInput = document.getElementById('category-assign-new-name');
        const colorInput = document.getElementById('category-assign-new-color');

        if (abbrInput) abbrInput.value = '';
        if (nameInput) nameInput.value = '';
        if (colorInput) colorInput.value = nextCategoryColor();

        const search = document.getElementById('category-assign-search');
        if (search) search.value = '';
        renderCategoryAssignList();
        lockCategoryWindowSize('categoryAssignModal', ['category-assign-list']);
        document.getElementById('categoryAssignModal').classList.add('active');

        // Start in the search box: find an existing tag first (Enter picks it when only one is left).
        requestAnimationFrame(() => (search || nameInput)?.focus());
    }

    function closeCategoryAssignModal() {
        document.getElementById('categoryAssignModal').classList.remove('active');
        lockCategoryWindowSize('categoryAssignModal', ['category-assign-list'], false);
        categoryAssignTargetNoteId = null;
        categoryAssignPendingIds = [];
        categoryAssignEditingId = null;
    }

    function renderCategoryAssignList() {
        const list = document.getElementById('category-assign-list');
        if (!list) return;

        if (!categoryDefinitions.length) {
            list.innerHTML = '<div class="category-empty-hint">還沒有分類，可在下方直接建立。</div>';
            applyCategorySearch('assign');
            return;
        }

        list.innerHTML = categoryDefinitions.map(category => {
            const categoryId = escapeAttribute(category.id);

            if (categoryAssignEditingId === category.id) {
                return `<div class="category-assign-row editing" data-category-id="${categoryId}">
                    <input class="category-abbr-input" type="text" id="assign-category-abbr-${categoryId}" value="${escapeAttribute(category.abbr)}" maxlength="8" title="筆記左側顯示的標籤，最多八個字（超過四個字會換行）" data-on-keydown="handleAssignCategoryEditKeydown" data-args="[&quot;$event&quot;,${inlineJsArgument(category.id)}]">
                    <input type="text" id="assign-category-name-${categoryId}" value="${escapeAttribute(category.name)}" maxlength="30" title="完整分類名稱" data-on-keydown="handleAssignCategoryEditKeydown" data-args="[&quot;$event&quot;,${inlineJsArgument(category.id)}]">
                    <div class="category-assign-edit-actions">
                        <button type="button" class="category-assign-edit-save" data-on-click="saveCategoryEditFromAssignModal" data-args="[${inlineJsArgument(category.id)}]">儲存</button>
                        <button type="button" class="category-assign-edit-cancel" data-on-click="cancelCategoryEditFromAssignModal">取消</button>
                        <button type="button" class="category-assign-edit-delete" data-on-click="deleteCategoryFromAssignModal" data-args="[${inlineJsArgument(category.id)}]">刪除</button>
                    </div>
                </div>`;
            }

            const selected = categoryAssignPendingIds.includes(category.id);
            return `<div class="category-assign-row ${selected ? 'selected' : ''}" data-category-id="${categoryId}">
                ${categoryChipHtml(
                    category,
                    selected ? 'selected' : '',
                    `data-on-click="toggleAssignCategory" data-args="[${inlineJsArgument(category.id)}]" title="點擊勾選／取消"`
                )}
                <div class="category-assign-row-actions">
                    <button type="button" class="category-assign-icon-button" data-on-click="beginCategoryEditFromAssignModal" data-args="[${inlineJsArgument(category.id)}]" title="編輯分類" aria-label="編輯分類"><i class="fas fa-pen"></i></button>
                    <button type="button" class="category-assign-icon-button delete" data-on-click="deleteCategoryFromAssignModal" data-args="[${inlineJsArgument(category.id)}]" title="刪除分類" aria-label="刪除分類"><i class="fas fa-trash"></i></button>
                </div>
            </div>`;
        }).join('');
        applyCategorySearch('assign');
    }


    function beginCategoryEditFromAssignModal(id) {
        if (!getCategoryById(id)) return;
        categoryAssignEditingId = id;
        renderCategoryAssignList();

        requestAnimationFrame(() => {
            const input = document.getElementById(`assign-category-name-${id}`);
            input?.focus();
            input?.select();
        });
    }

    function cancelCategoryEditFromAssignModal() {
        categoryAssignEditingId = null;
        renderCategoryAssignList();
    }

    function handleAssignCategoryEditKeydown(event, id) {
        if (event.key === 'Enter') {
            event.preventDefault();
            saveCategoryEditFromAssignModal(id);
        } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelCategoryEditFromAssignModal();
        }
    }

    function saveCategoryEditFromAssignModal(id) {
        const category = getCategoryById(id);
        if (!category) return;

        const abbrInput = document.getElementById(`assign-category-abbr-${id}`);
        const nameInput = document.getElementById(`assign-category-name-${id}`);
        const colorInput = document.getElementById(`assign-category-color-${id}`);

        const cleanName = String(nameInput?.value || '')
            .trim()
            .replace(/\s+/g, ' ')
            .slice(0, 30);

        if (!cleanName) {
            alert('分類名稱不能是空白。');
            nameInput?.focus();
            return;
        }

        const duplicate = categoryDefinitions.find(item =>
            item.id !== id &&
            item.name.toLowerCase() === cleanName.toLowerCase()
        );

        if (duplicate) {
            alert('已經有相同名稱的分類。');
            nameInput?.focus();
            return;
        }

        category.name = cleanName;
        category.abbr = normalizeCategoryAbbr(
            abbrInput?.value,
            cleanName
        );
        if (colorInput) category.color = normalizeCategoryColor(colorInput.value);

        categoryAssignEditingId = null;

        updateCategoryUi();
        renderCategoryOverview();
        renderNoteCategoryPicker();
        renderCategoryAssignList();
        filterNotes();
        autoSave();
    }

    function deleteCategoryFromAssignModal(id) {
        categoryAssignEditingId = null;
        deleteCategoryDefinition(id);
    }

    function toggleAssignCategory(id) {
        if (categoryAssignPendingIds.includes(id)) categoryAssignPendingIds = categoryAssignPendingIds.filter(categoryId => categoryId !== id);
        else categoryAssignPendingIds.push(id);
        renderCategoryAssignList();
    }

    function handleCategoryAssignQuickCreateKeydown(event) {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        saveCategoryAssignment();
    }

    function createCategoryFromAssignModal(options = {}) {
        const {
            silentIfEmpty = false,
            clearInputs = true
        } = options;

        const abbrInput = document.getElementById('category-assign-new-abbr');
        const nameInput = document.getElementById('category-assign-new-name');
        const colorInput = document.getElementById('category-assign-new-color');

        const nameValue = String(nameInput?.value || '').trim();
        const abbrValue = String(abbrInput?.value || '').trim();

        if (!nameValue) {
            if (abbrValue && !silentIfEmpty) {
                alert('請輸入完整分類名稱。');
                nameInput?.focus();
            }
            return null;
        }

        const category = createCategoryDefinition(
            nameValue,
            colorInput?.value,
            true,
            abbrValue
        );

        if (!category) {
            if (!silentIfEmpty) {
                alert('請輸入分類名稱。');
                nameInput?.focus();
            }
            return null;
        }

        if (!categoryAssignPendingIds.includes(category.id)) {
            categoryAssignPendingIds.push(category.id);
        }

        if (clearInputs) {
            if (abbrInput) abbrInput.value = '';
            if (nameInput) nameInput.value = '';
            if (colorInput) colorInput.value = nextCategoryColor();
        }

        renderCategoryAssignList();
        autoSave();
        return category;
    }

    function saveCategoryAssignment() {
        const note = notesData.find(
            item => item.id === categoryAssignTargetNoteId
        );

        if (!note) {
            closeCategoryAssignModal();
            return;
        }

        const abbrInput = document.getElementById('category-assign-new-abbr');
        const nameInput = document.getElementById('category-assign-new-name');
        const hasDraftName = !!String(nameInput?.value || '').trim();
        const hasDraftAbbr = !!String(abbrInput?.value || '').trim();

        /* 快速新增欄只要有輸入名稱，就先建立並自動勾選，
           接著立刻套用到目前筆記，不需要再點兩次。 */
        if (hasDraftName) {
            const created = createCategoryFromAssignModal({
                silentIfEmpty: false,
                clearInputs: true
            });
            if (!created) return;
        } else if (hasDraftAbbr) {
            alert('請輸入完整分類名稱。');
            nameInput?.focus();
            return;
        }

        const oldIds = getNoteCategoryIds(note);
        const newIds = categoryAssignPendingIds.filter(
            id => getCategoryById(id)
        );

        if (JSON.stringify(oldIds) !== JSON.stringify(newIds)) {
            noteRecovery.beforeEdit(note);
            note.categoryIds = [...newIds];
            note.updatedAt = new Date().toISOString();

            const names = newIds
                .map(id => getCategoryById(id)?.name)
                .filter(Boolean);

            addHistoryRecord(
                '編輯',
                note,
                `分類改為：${names.length ? names.join('、') : '未分類'}`
            );
            autoSave();
        }

        closeCategoryAssignModal();
        filterNotes();
        if (activeCategoryFilterId === NO_CATEGORY && !notesData.some(n => noteInCategory(n, NO_CATEGORY))) showPreviewModeToast('全部的筆記都分類好了');
    }

    function setHistoryDateToday() {
        document.getElementById('history-date').value = localDateKey();
        renderHistory();
    }

    function renderHistory() {
        const input = document.getElementById('history-date');
        if (!input.value) input.value = localDateKey();
        const dateKey = input.value;
        const records = getHistoryForDate(dateKey).slice().reverse();
        const list = document.getElementById('history-list');
        const summary = document.getElementById('history-summary');
        const uniqueNoteIds = new Set(records.map(r => r.noteId).filter(Boolean));
        summary.textContent = records.length ? `改了 ${uniqueNoteIds.size} 則筆記，共 ${records.length} 次` : '';

        if (records.length === 0) {
            list.innerHTML = '<div class="history-empty"><i class="far fa-calendar-check" style="font-size:2rem; margin-bottom:8px;"></i><br>這一天沒有新增、編輯或刪除紀錄。</div>';
            return;
        }

        list.innerHTML = records.map(record => {
            const noteIndex = notesData.findIndex(n => n.id === record.noteId);
            const stillExists = noteIndex !== -1;
            const actionClass = record.action === '新增' ? 'add' : record.action === '刪除' ? 'delete' : 'edit';
            const timeText = new Date(record.timestamp).toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            return `
                <div class="history-item ${actionClass}">
                    <div class="history-head">
                        <span class="history-action">${escapeHtml(record.action)}${stillExists ? `｜目前第 ${noteIndex + 1} 則` : ''}</span>
                        <span class="history-time">${escapeHtml(timeText)}</span>
                    </div>
                    <div class="history-preview">${escapeHtml(record.preview || '（無文字預覽）')}</div>
                    ${record.detail ? `<div class="history-detail">變更：${escapeHtml(record.detail)}</div>` : ''}
                    ${stillExists ? `<div class="history-buttons"><button type="button" data-on-click="locateHistoryNote" data-args="[${inlineJsArgument(record.noteId)}]">看這則筆記</button>${noteRecovery.count('version', record.noteId) ? `<button type="button" data-on-click="openRecords" data-args="[&quot;version&quot;,${inlineJsArgument(record.noteId)}]">以前的版本（${noteRecovery.count('version', record.noteId)}）</button>` : ''}</div>` : `${record.action === '刪除' ? '' : '<div class="history-detail">這則筆記已經刪掉了</div>'}${noteRecovery.count('trash', record.noteId) ? `<div class="history-buttons"><button type="button" data-on-click="openRecords" data-args="[&quot;trash&quot;,${inlineJsArgument(record.noteId)}]">到垃圾桶還原</button></div>` : ''}`}
                </div>`;
        }).join('');
    }

    function locateHistoryNote(id) {
        closeRecords();
        locateNote(id);
    }

    /* Show one note in the list: clear search / star / category filters, go to its page, scroll to it and flash it. */
    function locateNote(id) {
        clearRandomDraw(false);
        noteBrowse.requestReveal(id);
        document.getElementById('search-input').value = '';
        if (isStarFilterActive) {
            isStarFilterActive = false;
            const btn = document.getElementById('btn-filter-star');
            btn.classList.remove('active');
            renderStarFilterControl();
        }
        activeCategoryFilterId = null;
        updateCategoryUi();
        renderNotes();
        requestAnimationFrame(() => {
            const item = document.querySelector(`.note-item[data-id="${CSS.escape(id)}"]`);
            if (!item) return;
            // Always the beginning of the note, right under the search bar (v64: the middle of a long note is of no use).
            noteBrowse.scrollToNote(item);
            item.classList.remove('history-flash');
            void item.offsetWidth;
            item.classList.add('history-flash');
        });
    }

    // `image`: the picture in a note that was clicked, for 上一張／下一張 and 標記.
    function openImageViewer(src, context = {}) {
        return noteImageViewer.open(src, context);
    }

    function closeImageViewer() {
        noteImageViewer.close();
    }

    window.toggleStar = function(id) {
        if (previewModeBlocksEditing()) return;
        const note = resolveLinkedNote(id);
        if (note) { noteRecovery.beforeEdit(note); note.starred = !note.starred; filterNotes(); autoSave(); }
    };

    function toggleStarFilter() {
        clearRandomDraw(false);
        isStarFilterActive = !isStarFilterActive;
        renderStarFilterControl();
        filterNotes();
    }

    const noteSearchCache = new WeakMap();
    let searchRenderTimer = null;

    function searchableNoteText(note) {
        const categoryNames = getNoteCategoryIds(note)
            .map(id => getCategoryById(id)?.name || '')
            .join(' ');

        const imageText=noteImageSearch.text(note);
        const signature = [
            imageText,
            note.title || '',
            note.text || '',
            categoryNames
        ].join('\u0001');

        const cached = noteSearchCache.get(note);
        if (cached?.signature === signature) return cached.value;

        const value = normalizeSearchText(`${imageText} ${note.title || ''} ${
            notePlainText(note.text || '')
        } ${categoryNames}`);

        noteSearchCache.set(note, { signature, value });
        return value;
    }

    function getNormallyFilteredNotes() {
        const query = normalizeSearchText(document.getElementById('search-input').value);

        return notesData.filter(note => {
            return (
                (!query || searchableNoteText(note).includes(query)) &&
                (!isStarFilterActive || note.starred) &&
                (
                    !activeCategoryFilterId ||
                    noteInCategory(note, activeCategoryFilterId)
                )
            );
        });
    }

    function filterNotes(options = {}) {
        options = noteSearchViewport.filterOptions(options);
        if (randomDrawState.active) {
            renderNotes(
                randomDrawState.selectedIds
                    .map(id => notesData.find(note => note.id === id))
                    .filter(Boolean), options
            );
            updateRandomFilterBar();
            return;
        }

        renderNotes(getNormallyFilteredNotes(), options);
        updateRandomFilterBar();
    }

    function handleSearchInput(event) {
        if (event?.isComposing) return;
        savedNoteFocusSession++;
        clearRandomDraw(false);

        if (searchRenderTimer) {
            clearTimeout(searchRenderTimer);
        }

        searchRenderTimer = setTimeout(filterNotes, 90);
    }
    function getRandomCandidates(scope='filtered'){if(scope==='all')return [...notesData];if(scope==='starred')return notesData.filter(n=>n.starred);if(scope==='memo')return notesData.filter(n=>noteMemo.checked(n.id));if(scope==='category')return activeCategoryFilterId?notesData.filter(n=>noteInCategory(n,activeCategoryFilterId)):[];return getNormallyFilteredNotes()}
    function savedRandomDraw(){try{return JSON.parse(localStorage.getItem('nd-random-draw')||'{}')}catch(_){return {}}}
    function openRandomDrawModal(){const s=document.getElementById('random-draw-scope'),saved=savedRandomDraw();s.value=activeCategoryFilterId?'category':(saved.scope||(randomDrawState.scope!=='review'&&randomDrawState.scope)||'filtered');if(s.value==='category'&&!activeCategoryFilterId)s.value='filtered';document.getElementById('random-draw-count').value=saved.count||randomDrawState.count||1;if(s.value==='review'||![...s.options].some(o=>o.value===s.value))s.value='filtered';updateRandomCandidateHint();noteDrawLog.refreshEntry();document.getElementById('randomDrawModal').classList.add('active')}
    function closeRandomDrawModal(){document.getElementById('randomDrawModal').classList.remove('active')}
    function updateRandomCandidateHint(){const scope=document.getElementById('random-draw-scope')?.value||'filtered',c=getRandomCandidates(scope),count=Math.max(1,Math.min(50,Number(document.getElementById('random-draw-count')?.value)||1)),cat=activeCategory(),label={filtered:'目前篩選結果',all:'全部筆記',starred:'星號筆記',memo:'備忘錄裡打勾的筆記（這個科目）',category:cat?`分類「${cat.name}」`:'目前分類（尚未選取分類）'}[scope];document.getElementById('random-candidate-hint').textContent=`${label}共有 ${c.length} 則；本次最多會抽出 ${Math.min(count,c.length)} 則。`}
    function shuffledCopy(items){const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
    function performRandomDraw(reuse=false){const scope=reuse?randomDrawState.scope:(document.getElementById('random-draw-scope')?.value||'filtered'),count=reuse?randomDrawState.count:Math.max(1,Math.min(50,Number(document.getElementById('random-draw-count')?.value)||1)),c=getRandomCandidates(scope);if(!c.length)return alert(scope==='category'&&!activeCategoryFilterId?'請先在分類總覽選擇一個分類。':scope==='memo'?'這個科目還沒有打勾放進備忘錄的筆記。':'目前範圍內沒有可以抽取的筆記。');const selected=shuffledCopy(c).slice(0,Math.min(count,c.length));if(!reuse&&scope!=='review')try{localStorage.setItem('nd-random-draw',JSON.stringify({scope,count}))}catch(_){}randomDrawState={active:true,selectedIds:selected.map(n=>n.id),count,scope,sessionId:noteDrawLog.record(selected,scope)};closeRandomDrawModal();renderNotes(selected);updateRandomFilterBar();window.scrollTo({top:0,behavior:'smooth'})}
    function repeatRandomDraw(){randomDrawState.active&&randomDrawState.scope!=='review'?performRandomDraw(true):openRandomDrawModal()}
    function clearRandomDraw(refresh=true){randomDrawState.active=false;randomDrawState.selectedIds=[];updateRandomFilterBar();if(refresh)filterNotes()}
    function updateRandomFilterBar(){const bar=document.getElementById('active-random-filter-bar');if(!bar)return;bar.classList.toggle('hidden',!randomDrawState.active);if(!randomDrawState.active)return;const count=randomDrawState.selectedIds.filter(id=>notesData.some(n=>n.id===id)).length,cat=activeCategory(),label={filtered:'目前篩選結果',all:'全部筆記',starred:'星號筆記',memo:'備忘錄的筆記',category:cat?`分類「${cat.name}」`:'分類筆記'}[randomDrawState.scope]||'筆記';document.getElementById('active-random-summary').textContent=randomDrawState.scope==='review'?`正在看：${randomDrawState.reviewLabel||'抽取記錄'}（${count} 則）`:`已從${label}隨機抽出 ${count} 則完整筆記`}

    function executeSwap() {
        if (previewModeBlocksEditing()) return;
        const idx1 = parseInt(document.getElementById('swap-idx-1').value) - 1;
        const idx2 = parseInt(document.getElementById('swap-idx-2').value) - 1;
        if (isNaN(idx1) || isNaN(idx2)) return alert("請輸入完整的編號數字！");
        if (idx1 < 0 || idx1 >= notesData.length || idx2 < 0 || idx2 >= notesData.length) return alert(`編號超出範圍！目前共有 ${notesData.length} 則筆記。`);
        if (idx1 === idx2) return;
        const temp = notesData[idx1]; notesData[idx1] = notesData[idx2]; notesData[idx2] = temp;
        document.getElementById('swap-idx-1').value = ''; document.getElementById('swap-idx-2').value = '';
        filterNotes(); autoSave();
    }

    function openMoveModal() {
        if (previewModeBlocksEditing()) return;
        // The number of the note he is looking at is filled in already.
        const now = notesData.findIndex(note => String(note.id) === noteBrowse.currentId());
        for (const id of ['move-target', 'swap-idx-1']) document.getElementById(id).value = now < 0 ? '' : now + 1;
        document.getElementById('swap-idx-2').value = '';
        document.getElementById('total-notes-hint').innerText = (now < 0 ? '' : '現在看的這一則') + `（共 ${notesData.length} 則）`;
        document.getElementById('moveModal').classList.add('active');
    }
    function closeMoveModal() { document.getElementById('moveModal').classList.remove('active'); }

    function executeAdvancedMove(actionType) {
        if (previewModeBlocksEditing()) return;
        const targetIdx = parseInt(document.getElementById('move-target').value) - 1;
        if (isNaN(targetIdx) || targetIdx < 0 || targetIdx >= notesData.length) return alert(`請輸入正確的目標筆記編號 (1 ~ ${notesData.length})`);
        
        let newIdx; const itemToMove = notesData[targetIdx];
        if (actionType === 'top') newIdx = 0;
        else if (actionType === 'bottom') newIdx = notesData.length - 1;
        else {
            const step = parseInt(document.getElementById('move-step').value);
            if (isNaN(step) || step <= 0) return alert("請輸入要移動的正確格數 X (必須大於 0)！");
            if (actionType === 'up') newIdx = Math.max(0, targetIdx - step);
            else if (actionType === 'down') newIdx = Math.min(notesData.length - 1, targetIdx + step);
        }
        if (targetIdx === newIdx) { closeMoveModal(); return; }
        
        notesData.splice(targetIdx, 1); notesData.splice(newIdx, 0, itemToMove);
        document.getElementById('move-target').value = ''; closeMoveModal(); filterNotes(); autoSave();
    }



/* Built from src/app by tools/build.mjs. Edit the files in src/app, not this file. */
/* Source: 00-editor-core.js */
const SCRIPT_URL = '';  // 舊 Apps Script 網址已不再使用（保留名稱供舊程式參照）。

    const NOTE_TOOLBAR_PATHS = {
        history: '<path d="M3 11a9 9 0 1 1 2.5 7"/><path d="M3 4v7h7"/><path d="M12 7v5l3 2"/>',
        category: '<path d="M3 3h7l10.4 10.4a2 2 0 0 1 0 2.8l-4.2 4.2a2 2 0 0 1-2.8 0L3 11V3Z"/><circle cx="7" cy="7" r="1"/>',
        eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
        edit: '<path d="m16 3 5 5-11 11-6 1 1-6L16 3Z"/><path d="m13 6 5 5M3 22h18"/>',
        move: '<path d="M12 3v18M7 8l5-5 5 5M7 16l5 5 5-5"/>',
        add: '<path d="M12 5v14M5 12h14"/>',
        star: '<path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2-4.5-4.4 6.3-.9L12 3Z"/>',
        random: '<path d="M3 6h2c5 0 9 12 14 12h2M3 18h2c1.8 0 3.4-1.5 5-3.6M14 9.6c1.7-2.1 3.2-3.6 5-3.6h2"/><path d="m18 3 3 3-3 3M18 15l3 3-3 3"/>',
        cloud: '<path d="M6 18a4.5 4.5 0 0 1-.8-8.9 7 7 0 0 1 13.6 0A4.5 4.5 0 0 1 18 18H6Z"/>',
        search: '<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>'
    };
    function noteToolbarIcon(name, filled = false) {
        return `<svg viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${NOTE_TOOLBAR_PATHS[name] || ''}</svg>`;
    }
    function renderStarFilterControl() {
        const button = document.getElementById('btn-filter-star');
        if (!button) return;
        button.classList.toggle('active', isStarFilterActive);
        button.setAttribute('aria-pressed', String(isStarFilterActive));
        button.dataset.toolLabel = isStarFilterActive ? '顯示全部筆記' : '顯示星號';
        button.setAttribute('aria-label', button.dataset.toolLabel);
        button.innerHTML = noteToolbarIcon('star', isStarFilterActive);
    }
    function positionToolbarSyncDetails() {
        const panel = document.getElementById('sync-details'), button = document.getElementById('sync-status');
        if (!panel || panel.hidden || !button) return;
        const rect = button.getBoundingClientRect();
        panel.style.left = Math.max(8, Math.min(rect.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 8)) + 'px';
        panel.style.top = Math.max(8, Math.min(rect.bottom + 10, innerHeight - panel.offsetHeight - 8)) + 'px';
    }
    /* Hover / focus name tags for icon buttons (top toolbar and the bottom bar). The name comes from
       data-tool-label (or aria-label); detailFor(button) may add a second line. Above the button when
       there is no room below it. */
    function bindNoteToolbarTooltip(root, detailFor = () => '', {beside = false} = {}) {
        const tooltip = document.getElementById('note-toolbar-tooltip');
        let target = null;
        function hide() {
            target?.removeAttribute('aria-describedby');
            target = null; tooltip.hidden = true;
        }
        function show(button) {
            if (!button || !root.contains(button)) return;
            if (target !== button) target?.removeAttribute('aria-describedby');
            target = button;
            tooltip.querySelector('strong').textContent = button.dataset.toolLabel || button.getAttribute('aria-label') || '';
            tooltip.querySelector('small').textContent = detailFor(button) || button.dataset.toolDetail || '';
            tooltip.hidden = false;
            button.setAttribute('aria-describedby', tooltip.id);
            const rect = button.getBoundingClientRect();
            tooltip.style.left = Math.max(8, Math.min(rect.left + rect.width / 2 - tooltip.offsetWidth / 2, innerWidth - tooltip.offsetWidth - 8)) + 'px';
            let top = rect.bottom + 9;
            if (top + tooltip.offsetHeight > innerHeight - 8) top = rect.top - tooltip.offsetHeight - 9;
            // An upright bar: next to the button, or it would lie on the buttons below.
            if (beside && root.offsetHeight > root.offsetWidth) {
                tooltip.style.left = Math.min(rect.right + 9, innerWidth - tooltip.offsetWidth - 8) + 'px';
                top = Math.min(rect.top + rect.height / 2 - tooltip.offsetHeight / 2, innerHeight - tooltip.offsetHeight - 8);
            }
            tooltip.style.top = Math.max(8, top) + 'px';
        }
        const named = node => node?.closest?.('[data-tool-label]');
        root.addEventListener('pointerover', event => {
            if (event.pointerType === 'touch') return;
            show(named(event.target));
        });
        root.addEventListener('pointerout', event => { if (target && !target.contains(event.relatedTarget)) hide(); });
        root.addEventListener('focusin', event => show(named(event.target)));
        root.addEventListener('focusout', hide);
        root.addEventListener('click', hide);
        new MutationObserver(() => { if (target) { if (target.isConnected && !target.closest('[hidden]')) show(target); else hide(); } }).observe(root, {subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['data-tool-label','aria-pressed','disabled','data-sync-state','hidden']});
        document.addEventListener('keydown', event => { if (event.key === 'Escape') hide(); });
        window.addEventListener('scroll', hide, {passive:true});
        window.addEventListener('resize', hide, {passive:true});
        return {show, hide};
    }
    function initializeNoteToolbar() {
        const root = document.getElementById('note-toolbar');
        if (!root || root.dataset.initialized) return;
        root.dataset.initialized = '1';
        renderStarFilterControl();
        bindNoteToolbarTooltip(root, button => {
            if (button.disabled) return '請先返回編輯模式';
            if (button.id === 'fab-history') return '今天編輯了 ' + (document.getElementById('today-history-count')?.textContent || '0') + ' 則筆記\n垃圾桶、舊版本、每週備份也在這裡';
            if (button.id === 'btn-category-overview') return '共 ' + (document.getElementById('category-count-badge')?.textContent || '0') + ' 個分類';
            if (button.id === 'fab-add') return '滑鼠側鍵上：新增；編輯筆記時儲存';
            if (button.id === 'sync-status') return (document.getElementById('status-text')?.textContent || '正在連接雲端') + '\n點擊查看同步詳情';
            return '';
        });
        document.addEventListener('pointerdown', event => {
            const panel = document.getElementById('sync-details');
            if (panel && !panel.hidden && !panel.contains(event.target) && !document.getElementById('sync-status').contains(event.target)) panel.hidden = true;
        }, true);
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') { const panel = document.getElementById('sync-details'); if (panel) panel.hidden = true; }
        });
        window.addEventListener('scroll', positionToolbarSyncDetails, {passive:true});
        window.addEventListener('resize', positionToolbarSyncDetails, {passive:true});
    }


    let notesData = [];
    let currentPastedImages = [];
    let currentGalleryImageEdits = {};
    let editingNoteId = null; 
    let isStarFilterActive = false;
    let editHistory = [];
    let categoryDefinitions = [];
    let activeCategoryFilterId = null;
    let pendingCategoryIds = [];
    let categoryAssignTargetNoteId = null;
    let categoryAssignPendingIds = [];
    let categoryAssignEditingId = null;
    let savedEditorRange = null;
    let savedEditorSelectionBackward = false;
    let savedEditorFocusHost = null;
    let draggedInlineImage = null;
    let inlineDropMarker = null;
    let inlineDropRange = null;
    let inlineImagePointer = null;
    let inlineImageScrollFrame = null;
    let suppressInlineImageClickUntil = 0;
    let previewSortable = null;
    let suppressGalleryImageClickUntil = 0;
    let isPreviewMode = false;
    let previewToastTimer = null;

    let draggedNoteTable = null;
    let tableDropMarker = null;
    let tableSelectionState = {
        wrapper: null,
        anchorCell: null,
        focusCell: null,
        cells: [],
        dragging: false,
        caretInside: false   // the caret is (or was until this moment) in this table; cells can also be selected while it stays in the text
    };

    let pendingNoteLinkRange = null;
    let selectedNoteLinkTargetId = null;
    let selectedNoteLinkOriginalText = '';

    let randomDrawState = { active:false, selectedIds:[], count:1, scope:'filtered' };

    const HISTORY_SYSTEM_ID = '__EDIT_HISTORY_V1__';
    const DRAW_LOG_SYSTEM_ID = '__NOTE_DRAW_LOG_V1__';   // 抽取記錄 (random draw log)
    let drawLog = [];
    const CATEGORY_SYSTEM_ID = '__NOTE_CATEGORIES_V1__';
    const PREVIEW_MODE_STORAGE_KEY = 'pharmacy-note-preview-mode-v1';
    const HISTORY_RETENTION_DAYS = 90;
    const HISTORY_MAX_RECORDS = 3000;



    let removedLegacyDrawingData = false;

    function stripLegacyImageDrawingMarkup(html = '') {
        const source = String(html || '');

        if (
            !source.includes('data-image-annotation') &&
            !source.includes('inline-annotation-overlay') &&
            !source.includes('annotation-badge')
        ) {
            return source;
        }

        const template = document.createElement('template');
        template.innerHTML = source;

        template.content
            .querySelectorAll(
                '.inline-annotation-overlay, .annotation-badge'
            )
            .forEach(element => element.remove());

        template.content
            .querySelectorAll('[data-image-annotation]')
            .forEach(element => {
                element.removeAttribute('data-image-annotation');
            });

        return template.innerHTML;
    }


    function normalizeLegacyImageSource(value) {
        if (!value) return '';

        if (typeof value === 'string') {
            const source = value.trim();
            return (
                source.startsWith('data:image/') ||
                source.startsWith('blob:') || source.startsWith('note-local-asset:') ||
                /^https?:\/\//i.test(source)
            ) ? source : '';
        }

        if (typeof value === 'object') {
            const candidates = [
                value.src,
                value.url,
                value.image,
                value.imageUrl,
                value.dataUrl,
                value.data,
                value.base64
            ];

            for (const candidate of candidates) {
                const normalized = normalizeLegacyImageSource(candidate);
                if (normalized) return normalized;
            }
        }

        return '';
    }

    function collectLegacyGalleryImages(note) {
        if (!note || typeof note !== 'object') return [];

        const result = [];
        const seen = new Set();

        const append = value => {
            if (Array.isArray(value)) {
                value.forEach(append);
                return;
            }

            const source = normalizeLegacyImageSource(value);
            if (!source || seen.has(source)) return;

            seen.add(source);
            result.push(source);
        };

        append(note.images);
        append(note.image);

        /* 相容更早期可能使用過的欄位名稱。 */
        append(note.galleryImages);
        append(note.pastedImages);
        append(note.uploadedImages);
        append(note.imageUrls);

        return result;
    }

    function getInlineImageLayoutClasses(element) {
        const classes = new Set([
            ...Array.from(element?.classList || []),
            ...Array.from(
                element?.querySelector?.('img')?.classList || []
            )
        ]);

        const size =
            [
                'image-size-xs',
                'image-size-sm',
                'image-size-md',
                'image-size-lg',
                'image-size-full'
            ].find(className => classes.has(className)) ||
            'image-size-md';

        const align =
            [
                'image-align-left',
                'image-align-inline',
                'image-align-center',
                'image-align-right'
            ].find(className => classes.has(className)) ||
            'image-align-inline';

        return `${size} ${align}`;
    }

    function replaceLegacyImageElement(element, sourceElement = element) {
        if (!element?.isConnected) return null;

        // 修復舊拖曳可能造成的圖片互相包覆；每張原圖都要保留。
        const allImages = sourceElement?.matches?.('img')
            ? [sourceElement]
            : Array.from(sourceElement?.querySelectorAll?.('img:not(.inline-annotation-overlay)') || []);
        if (allImages.length > 1) {
            const fragment = document.createDocumentFragment();
            let firstWrapper = null;
            for (const original of allImages) {
                const source = normalizeLegacyImageSource(original.currentSrc || original.getAttribute('src') || original.dataset.src);
                if (!source) continue;
                const layout = original.closest('.inline-note-image, [data-inline-image="1"], .note-image-frame, .annotated-image-stack') || element;
                const wrapper = createInlineImageElement(source, getInlineImageLayoutClasses(layout));
                if (layout.style?.cssText) wrapper.style.cssText = layout.style.cssText;
                const image = inlineImageNode(wrapper);
                if (original.style?.cssText) image.style.cssText = original.style.cssText;
                if (original.alt) image.alt = original.alt;
                if (original.hasAttribute('data-note-image-edit')) image.setAttribute('data-note-image-edit', original.getAttribute('data-note-image-edit'));
                fragment.appendChild(wrapper);
                firstWrapper ||= wrapper;
            }
            if (firstWrapper) element.replaceWith(fragment);
            return firstWrapper;
        }

        const image =
            sourceElement?.matches?.('img')
                ? sourceElement
                : sourceElement?.querySelector?.(
                    'img:not(.inline-annotation-overlay)'
                );

        const source = normalizeLegacyImageSource(
            image?.currentSrc ||
            image?.getAttribute?.('src') ||
            image?.dataset?.src
        );

        if (!source) return null;

        const wrapper = createInlineImageElement(
            source,
            getInlineImageLayoutClasses(element)
        );

        if (element.style?.cssText) {
            wrapper.style.cssText = element.style.cssText;
        }

        const newImage = inlineImageNode(wrapper);
        if (newImage && image?.style?.cssText) {
            newImage.style.cssText = image.style.cssText;
        }

        if (image?.alt) newImage.alt = image.alt;
        if (image?.hasAttribute('data-note-image-edit')) newImage.setAttribute('data-note-image-edit', image.getAttribute('data-note-image-edit'));
        element.replaceWith(wrapper);
        return wrapper;
    }

    function deriveTitleFromHtml(html='') { const temp=document.createElement('div'); temp.innerHTML=html; const lines=(temp.innerText||temp.textContent||'').split(/\r?\n/).map(x=>x.replace(/\s+/g,' ').trim()).filter(Boolean); return (lines[0]||'').slice(0,100); }
    function cleanNoteTitle(value='') { return String(value||'').replace(/\s+/g,' ').trim().slice(0,100); }
    function changeFontSize(step) {
        const bulkCells = getBulkFormatTableCells();

        if (bulkCells.length) {
            const currentSize = getFirstSelectedCellFontSize(bulkCells);
            const newSize = Math.max(1, Math.min(7, currentSize + step));
            applyCommandToTableCells(bulkCells, 'fontSize', String(newSize));
            return;
        }

        restoreEditorSelection();

        let currentSize = parseInt(document.queryCommandValue('fontSize'), 10);
        if (!Number.isFinite(currentSize) || currentSize < 1 || currentSize > 7) currentSize = 3;

        const newSize = Math.max(1, Math.min(7, currentSize + step));
        document.execCommand('fontSize', false, String(newSize));
        if (newSize === 3) dropNormalFontSize();
        rememberEditorSelection();
    }
    /* Size 3 is the browser's 16 px, a little smaller than the notes' own text: larger + smaller must give back exactly
       the normal text, so the size is taken off instead (unless it sits inside other text with a size of its own). */
    function dropNormalFontSize() {
        const editor = document.getElementById('modal-text'), selection = getSelection();
        if (!selection?.rangeCount || !editor.contains(selection.getRangeAt(0).commonAncestorContainer)) return;
        const range = selection.getRangeAt(0), plain = [...editor.querySelectorAll('font[size="3"]')].filter(font => range.intersectsNode(font) && !font.parentElement.closest('font[size], [style*="font-size"]'));
        if (!plain.length || range.collapsed) return;
        const bookmark = createEditorSelectionBookmark(editor, range);
        for (const font of plain) {
            font.removeAttribute('size'); if (!font.getAttribute('style')) font.removeAttribute('style');
            if (!font.attributes.length) font.replaceWith(...font.childNodes);
        }
        if (bookmark) removeEditorSelectionBookmark(bookmark, true);
    }

    function toggleUnorderedList() {
        applyEditorCommand('insertUnorderedList');
    }

    // --- 階層箭頭筆記 ---
    // 使用瀏覽器原生清單編輯，保留文字格式、選取範圍與復原／重做。
    function getArrowNoteContext() {
        const editor = document.getElementById('modal-text');
        const selection = window.getSelection();
        if (!selection?.rangeCount) return null;
        const range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) return null;
        const host = getEditorFocusHostFromRange(range);
        let element = range.startContainer.nodeType === Node.ELEMENT_NODE
            ? range.startContainer : range.startContainer.parentElement;
        // 點在空白項目、選取整段清單時，Range 可能位於 ul／外層 div。
        // 從該邊界找出真正的文字行，避免把同一箭頭判成一般段落。
        if (!element?.closest('li') && range.startContainer.nodeType === Node.ELEMENT_NODE) {
            let boundary = range.startContainer.childNodes[range.startOffset];
            while (boundary?.nodeType === Node.ELEMENT_NODE &&
                /^(DIV|UL|OL|LI)$/.test(boundary.tagName)) {
                if (boundary.tagName === 'LI') { element = boundary; break; }
                boundary = boundary.firstChild;
            }
        }
        const item = element?.closest('li');
        const list = item?.parentElement;
        const arrow = list?.closest('ul.note-arrow-list');
        return {
            editor, range, host, element,
            item: item && host.contains(item) ? item : null,
            list: list && host.contains(list) ? list : null,
            arrow: arrow && host.contains(arrow) ? arrow : null
        };
    }

    function markArrowNoteList(list) {
        if (list?.tagName !== 'UL') return;
        list.classList.add('note-arrow-list');
        // 行內樣式讓貼上、原生縮排及另存 HTML 時也能保留箭頭符號。
        list.style.listStyleType = '"↳  "';
    }

    function prepareArrowNoteLists() {
        const editor = document.getElementById('modal-text');
        editor.querySelectorAll('ul.note-arrow-list').forEach(list => {
            markArrowNoteList(list);
            list.querySelectorAll('ul').forEach(nested => {
                // 表格裡的清單是另一個編輯範圍，不連帶改動。
                if (nested.closest('td, th') === list.closest('td, th')) {
                    markArrowNoteList(nested);
                }
            });
        });
        tidyArrowNoteBranches();
        updateArrowNoteTools();
    }

    function arrowNoteOwnContent(item) {
        // 直接讀取節點，不為每次輸入複製整張圖片的資料。
        function hasContent(node) {
            for (const child of node.childNodes) {
                if (child.nodeType === Node.TEXT_NODE && child.data.replace(/[\s\u200B\uFEFF]/g, '')) return true;
                if (child.nodeType !== Node.ELEMENT_NODE) continue;
                if (child.matches('ul, ol, [data-selection-bookmark], .inline-image-controls')) continue;
                if (child.matches('img, table, hr, video, audio, [data-inline-image="1"]') || hasContent(child)) return true;
            }
            return false;
        }
        return hasContent(item);
    }

    function tidyArrowNoteBranches(scope = null) {
        const editor=document.getElementById('modal-text'),items=new Set();
        if(scope&&editor.contains(scope)){
            let node=scope.nodeType===Node.ELEMENT_NODE?scope:scope.parentElement;
            let item=node?.closest('li');
            if(!item&&node?.matches('ul,ol'))for(const child of node.children)if(child.matches('li'))items.add(child);
            while(item&&editor.contains(item)){items.add(item);if(item.previousElementSibling?.matches('li'))items.add(item.previousElementSibling);if(item.nextElementSibling?.matches('li'))items.add(item.nextElementSibling);item=item.parentElement?.closest('li');}
        }else editor.querySelectorAll('ul.note-arrow-list li').forEach(item=>items.add(item));
        items.forEach(item => {
            if(!item.closest('ul.note-arrow-list'))return;
            const childList = Array.from(item.children).some(child => /^(UL|OL)$/.test(child.tagName));
            const branch=childList&&!arrowNoteOwnContent(item);
            if(item.classList.contains('note-arrow-branch')!==branch)item.classList.toggle('note-arrow-branch',branch);
        });
    }

    function arrowNoteCaretAtStart(context) {
        if (!context.item || !context.range.collapsed) return false;
        const before = document.createRange();
        before.selectNodeContents(context.item);
        before.setEnd(context.range.startContainer, context.range.startOffset);
        const content = document.createElement('div');
        content.append(before.cloneContents());
        return !content.textContent.replace(/[\u200B\uFEFF]/g, '') &&
            !content.querySelector('br, img, table, hr, [data-inline-image="1"]');
    }

    let arrowNoteEditInProgress = false;

    function cancelArrowNoteLine() {
        let context = getArrowNoteContext();
        if (!context?.arrow) return false;
        arrowNoteEditInProgress = true;
        try {
            // 一次取消到一般段落；子清單與其他行的內容都交由原生復原紀錄保留。
            // 只執行一次 outdent 會讓內層項目變成外層箭頭，看起來像刪了又新增。
            const limit = context.host.querySelectorAll('ul, ol').length + 1;
            for (let step = 0; step < limit && context?.arrow; step++) {
                const before = context.host.innerHTML;
                document.execCommand('outdent', false, null);
                context = getArrowNoteContext();
                if (!context || context.host.innerHTML === before) break;
            }
            // 取消後固定成獨立段落，下一個 Enter 不會重新進入旁邊的清單。
            if (context && !context.list) {
                document.execCommand('formatBlock', false, 'div');
            }
        } finally {
            arrowNoteEditInProgress = false;
        }
        tidyArrowNoteBranches();
        rememberEditorSelection();
        updateArrowNoteTools();
        return true;
    }

    function handleArrowNoteBeforeInput(event) {
        if (event.defaultPrevented || event.isComposing || arrowNoteEditInProgress ||
            getSelectedTableCells().length > 1) return;
        const context = getArrowNoteContext();
        if (!context?.arrow || !context.item || !context.range.collapsed) return;
        const empty = !arrowNoteOwnContent(context.item);
        const type = event.inputType;
        if ((type === 'deleteContentBackward' && (empty || arrowNoteCaretAtStart(context))) ||
            (type === 'deleteContentForward' && empty)) {
            event.preventDefault();
            cancelArrowNoteLine();
        } else if (type === 'insertParagraph' && empty) {
            event.preventDefault();
            // 空白箭頭 Enter：內層退一層，最外層回到一般文字。
            const parentList = context.list.parentElement?.closest('ul, ol');
            if (parentList && context.host.contains(parentList)) {
                rememberEditorSelection();
                changeArrowNoteIndent(-1);
            } else {
                cancelArrowNoteLine();
            }
        }
    }

    function arrowNoteBlockHasContent(context) {
        let block = context.item || context.element;
        while (block && block !== context.host &&
            !/^(DIV|P|LI|H[1-6]|BLOCKQUOTE|PRE)$/.test(block.tagName)) {
            block = block.parentElement;
        }
        return arrowNoteOwnContent(block || context.host);
    }

    function convertSelectionToArrowNotes() {
        let context = getArrowNoteContext();
        if (!context) return;
        const previousLists = new Set(context.host.querySelectorAll('ul'));
        // 已有一般項目清單時直接換符號，不觸發原生「取消清單」。
        if (!document.queryCommandState('insertUnorderedList')) {
            document.execCommand('insertUnorderedList', false, null);
        }
        context = getArrowNoteContext();
        if (!context) return;
        const newLists = Array.from(context.host.querySelectorAll('ul'))
            .filter(list => !previousLists.has(list));
        newLists.forEach(markArrowNoteList);
        // 空白編輯器建立清單後，Chromium 有時仍把游標留在外層 div。
        // 明確放進新項目，才能立即按 Tab，並顯示正確的箭頭狀態。
        if (context.range.collapsed && !context.item && newLists.length) {
            const item = newLists[0].querySelector('li');
            if (item) {
                const caret = document.createRange();
                caret.selectNodeContents(item);
                caret.collapse(true);
                const selection = window.getSelection();
                selection.removeAllRanges();
                selection.addRange(caret);
                context = getArrowNoteContext();
            }
        }
        markArrowNoteList(context.list);
        if (!context.range.collapsed) {
            context.host.querySelectorAll('ul').forEach(list => {
                if (context.range.intersectsNode(list) &&
                    list.closest('td, th') === context.element.closest('td, th')) {
                    markArrowNoteList(list);
                }
            });
        }
        prepareArrowNoteLists();
        rememberEditorSelection();
    }

    function addArrowNoteLine() {
        const bulkCells = getBulkFormatTableCells();
        if (bulkCells.length) {
            bulkCells.forEach(cell => {
                selectCellContents(cell);
                convertSelectionToArrowNotes();
            });
            return;
        }
        restoreEditorSelection();
        const context = getArrowNoteContext();
        if (!context) return;

        if (context.arrow) {
            cancelArrowNoteLine();
            return;
        }

        // 直接轉換游標所在行／選取範圍，保留原生清單的內容與復原紀錄。
        // Enter 與 Tab／Shift+Tab 仍由原有處理器負責，不在此自動換行或縮排。
        convertSelectionToArrowNotes();
    }

    function changeArrowNoteIndent(direction) {
        restoreEditorSelection();
        const before = getArrowNoteContext();
        if (!before?.item) return false;
        document.execCommand(direction > 0 ? 'indent' : 'outdent', false, null);
        // 一般項目清單只調層級；箭頭清單的新層也要是箭頭。
        if (before.arrow) {
            markArrowNoteList(getArrowNoteContext()?.list);
            prepareArrowNoteLists();
        }
        rememberEditorSelection();
        return true;
    }

    function updateArrowNoteTools() {
        const context = getArrowNoteContext();
        const active = Boolean(context?.arrow);
        const button = document.getElementById('arrow-note-add');
        if (button && button.getAttribute('aria-pressed') !== String(active)) {
            button.classList.toggle('active', active);
            button.setAttribute('aria-pressed', String(active));
        }
        ['arrow-note-indent', 'arrow-note-outdent'].forEach(id => {
            const control = document.getElementById(id);
            if (control && control.disabled === active) control.disabled = !active;
        });
    }

    function handleArrowNoteKeydown(event) {
        // 中文選字的 Enter／Tab 必須交還輸入法。
        if (event.isComposing || event.keyCode === 229) return false;
        const code = event.code || event.key;
        if (event.altKey && !event.ctrlKey && !event.metaKey &&
            !event.shiftKey && (code === 'KeyA' || code === 'a')) {
            event.preventDefault();
            event.stopPropagation();
            rememberEditorSelection();
            addArrowNoteLine();
            return true;
        }
        // Alt+E／Alt+Q：增加／減少一層。按住 Alt 再按 Tab 會被 Windows 拿去切換視窗（Alt+Tab），
        // 網頁攔不住，所以按完 Alt+A 不用放開 Alt 就能直接調層級。
        if (event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey &&
            (code === 'KeyE' || code === 'KeyQ')) {
            event.preventDefault();
            event.stopPropagation();
            if (getArrowNoteContext()?.item) {
                rememberEditorSelection();
                changeArrowNoteIndent(code === 'KeyE' ? 1 : -1);
            }
            return true;
        }
        if (code === 'Tab' && !event.altKey && !event.ctrlKey && !event.metaKey) {
            const context = getArrowNoteContext();
            // 箭頭和一般項目清單都用 Tab／Shift+Tab 調整層級（表格裡的一般文字仍由表格換格）。
            if (context?.arrow || (context?.item && context.item.closest('td, th') === context.element?.closest('td, th'))) {
                event.preventDefault();
                event.stopPropagation();
                rememberEditorSelection();
                changeArrowNoteIndent(event.shiftKey ? -1 : 1);
                return true;
            }
        }
        return false;
    }

    document.addEventListener('selectionchange', updateArrowNoteTools);
    document.getElementById('modal-text').addEventListener('beforeinput', handleArrowNoteBeforeInput);
    document.getElementById('modal-text').addEventListener('input', event => {
        // 一般輸入只更新附近的分支；復原、貼上及其他結構操作仍檢查全部分支。
        const selection=window.getSelection(),local=/^(insertText|insertCompositionText|deleteContentBackward|deleteContentForward)$/.test(event.inputType);
        tidyArrowNoteBranches(local&&selection?.rangeCount?selection.getRangeAt(0).startContainer:null);
        updateArrowNoteTools();
    });


    let editorSelectionRevision = 0;
    let applyingTableCellColor = false;
    const editorColorMemoryManagement = {textColor: false, bgColor: false};
    const EDITOR_COLOR_MEMORY_KEY = 'pharmacy-note-editor-color-memory-v1';
    const EDITOR_COLOR_MEMORY_LIMIT = 16;
    // Saved colours keep their place (a new colour is added at the end and never pushes an
    // old one out); the colour in use is remembered separately in `last`.
    let editorColorMemory = {
        textColor: ['#ef4444'],
        bgColor: ['#fef08a'],
        last: {},
        updatedAt: ''
    };

    function normalizeHexColorValue(value, fallback) {
        const color = String(value || '').trim().toLowerCase();
        return /^#[0-9a-f]{6}$/.test(color) ? color : fallback;
    }

    function loadEditorColorMemory() {
        try {
            const stored = JSON.parse(localStorage.getItem(EDITOR_COLOR_MEMORY_KEY) || '{}');
            ['textColor', 'bgColor'].forEach(pickerId => {
                const fallback = pickerId === 'textColor' ? '#ef4444' : '#fef08a';
                const colors = Array.isArray(stored[pickerId]) ? stored[pickerId] : [];
                const normalized = colors
                    .map(color => normalizeHexColorValue(color, ''))
                    .filter(Boolean)
                    .filter((color, index, arr) => arr.indexOf(color) === index)
                    .slice(0, EDITOR_COLOR_MEMORY_LIMIT);
                editorColorMemory[pickerId] = Array.isArray(stored?.[pickerId]) ? normalized : [fallback];
            });
            // Before this version the first colour was the one in use.
            editorColorMemory.last = stored.last && typeof stored.last === 'object' ? stored.last
                : {textColor: editorColorMemory.textColor[0], bgColor: editorColorMemory.bgColor[0]};
            editorColorMemory.updatedAt = String(stored.updatedAt || '');
        } catch (error) {
            editorColorMemory = {
                textColor: ['#ef4444'],
                bgColor: ['#fef08a'],
                last: {},
                updatedAt: ''
            };
        }
        // One-time: bring back the purple that was pushed out of the old 6-colour list.
        try {
            if (!localStorage.getItem('nd-color-restore-a242f0')) {
                if (!editorColorMemory.textColor.includes('#a242f0')) editorColorMemory.textColor.push('#a242f0');
                editorColorMemory.updatedAt = new Date().toISOString();
                localStorage.setItem('nd-color-restore-a242f0', '1');
                saveEditorColorMemory(false);
            }
        } catch (error) {}
    }

    function saveEditorColorMemory(listChanged = true) {
        if (listChanged) editorColorMemory.updatedAt = new Date().toISOString();
        try {
            localStorage.setItem(EDITOR_COLOR_MEMORY_KEY, JSON.stringify(editorColorMemory));
        } catch (error) {
            // 瀏覽器禁止 localStorage 時，仍可在本次開啟期間使用。
        }
        if (listChanged) window.noteColorSync?.schedule();
    }

    function updateEditorColorIcon(pickerId) {
        const picker = document.getElementById(pickerId);
        const icon = document.getElementById(pickerId === 'textColor' ? 'text-color-icon' : 'bg-color-icon');
        if (picker && icon) icon.parentElement.style.setProperty('--colour', picker.value);   // the bar under the icon
    }

    function rememberEditorColor(pickerId, rawColor) {
        const fallback = pickerId === 'textColor' ? '#ef4444' : '#fef08a';
        const color = normalizeHexColorValue(rawColor, fallback);
        const existing = Array.isArray(editorColorMemory[pickerId]) ? editorColorMemory[pickerId] : [];

        let listChanged = false;
        // The fixed palette colours (rainbow + Alt+F's five extra) are always there; they never join the saved colours.
        if (!existing.includes(color) && !editorFixedColorName(pickerId, color)) {
            if (existing.length < EDITOR_COLOR_MEMORY_LIMIT) {
                editorColorMemory[pickerId] = [...existing, color];
                listChanged = true;
            } else {
                showPreviewModeToast('常用色已滿 ' + EDITOR_COLOR_MEMORY_LIMIT + ' 個，這個顏色沒有存；可按「管理」刪掉一個再存');
            }
        }
        editorColorMemory.last = {...(editorColorMemory.last || {}), [pickerId]: color};
        saveEditorColorMemory(listChanged);
        renderEditorColorMemory(pickerId);
        return color;
    }

    function endEditorColorMemoryManagement() {
        for (const pickerId of ['textColor', 'bgColor']) {
            if (!editorColorMemoryManagement[pickerId]) continue;
            editorColorMemoryManagement[pickerId] = false;
            renderEditorColorMemory(pickerId);
        }
    }

    /* 常用色同步：存一份在自己的 Google 雲端硬碟（nd-editor-colors.json），電腦和手機共用。
       每台裝置第一次同步時，把這台的顏色和雲端的合併；之後以比較新的那份為準。 */
    window.noteColorSync = (() => {
        const FILE = 'nd-editor-colors.json';
        let timer = 0, ready = false;
        const merge = (a, b) => [...new Set([...(a || []), ...(b || [])])].slice(0, EDITOR_COLOR_MEMORY_LIMIT);
        function apply(remote) {
            for (const id of ['textColor', 'bgColor']) {
                if (Array.isArray(remote[id])) editorColorMemory[id] = remote[id].map(c => normalizeHexColorValue(c, '')).filter(Boolean).slice(0, EDITOR_COLOR_MEMORY_LIMIT);
                renderEditorColorMemory(id);
            }
            editorColorMemory.updatedAt = String(remote.updatedAt || '');
            saveEditorColorMemory(false);
        }
        async function start() {
            try {
                const remote = await noteDriveServer.rootJsonRead(FILE);
                const firstSync = !localStorage.getItem('nd-editor-colors-synced');
                if (remote && (Array.isArray(remote.textColor) || Array.isArray(remote.bgColor))) {
                    if (firstSync) {
                        const merged = {textColor: merge(remote.textColor, editorColorMemory.textColor), bgColor: merge(remote.bgColor, editorColorMemory.bgColor)};
                        const changed = merged.textColor.length !== (remote.textColor || []).length || merged.bgColor.length !== (remote.bgColor || []).length;
                        apply({...merged, updatedAt: changed ? new Date().toISOString() : remote.updatedAt});
                        if (changed) await write();
                    } else if (String(remote.updatedAt || '') > String(editorColorMemory.updatedAt || '')) apply(remote);
                    else if (String(remote.updatedAt || '') < String(editorColorMemory.updatedAt || '')) await write();
                } else await write();
                localStorage.setItem('nd-editor-colors-synced', '1');
                ready = true;
            } catch (error) {}
        }
        async function write() {
            const value = {textColor: editorColorMemory.textColor, bgColor: editorColorMemory.bgColor, updatedAt: editorColorMemory.updatedAt || new Date().toISOString()};
            await noteDriveServer.rootJsonUpdate(FILE, () => value);
        }
        function schedule() {
            if (!ready) return;
            clearTimeout(timer);
            timer = setTimeout(() => {void write().catch(() => {});}, 1500);
        }
        return {start, schedule};
    })();

    function removeRememberedEditorColor(pickerId, color) {
        // 只修改色票偏好，不對筆記或目前選取範圍執行上色命令。
        finishEditorColorChord();
        const colors = (editorColorMemory[pickerId] || []).filter(item => item !== color);
        editorColorMemory[pickerId] = colors;
        const picker = document.getElementById(pickerId);
        if (picker.value.toLowerCase() === color && colors.length) {
            picker.value = colors[0];
            editorColorMemory.last = {...(editorColorMemory.last || {}), [pickerId]: colors[0]};
            updateEditorColorIcon(pickerId);
        }
        saveEditorColorMemory();
        renderEditorColorMemory(pickerId);
    }

    function renderEditorColorMemory(pickerId) {
        const containerId = pickerId === 'textColor' ? 'text-color-memory' : 'bg-color-memory';
        const container = document.getElementById(containerId);
        const picker = document.getElementById(pickerId);
        if (!container || !picker) return;

        const editing = editorColorMemoryManagement[pickerId];
        const colors = editorColorMemory[pickerId] || [];
        const label = pickerId === 'textColor' ? '文字' : '螢光筆';
        container.replaceChildren();
        container.classList.toggle('color-memory-removing', editing);
        container.setAttribute('role', 'group');
        container.setAttribute('aria-label', label + '記憶色票' + (editing ? '，點色票刪除' : ''));

        colors.forEach((color, index) => {
            const swatch = document.createElement('button');
            swatch.type = 'button';
            swatch.dataset.color = color;
            swatch.className = 'color-memory-swatch' + (color === picker.value.toLowerCase() ? ' active' : '');
            swatch.style.backgroundColor = color;
            swatch.title = editing ? `刪除記憶顏色 ${color}` : `${color}｜按一下直接套用；長按 ${pickerId === 'textColor' ? 'Alt+F' : 'Alt+H'} 開色盤，按住 Alt 再點同一鍵換色`;
            swatch.setAttribute('aria-label', (editing ? '刪除記憶顏色 ' : '套用顏色 ') + color);
            swatch.addEventListener('mousedown', event => event.preventDefault());
            swatch.addEventListener('click', () => {
                if (!editorColorMemoryManagement[pickerId]) {
                    applyRememberedEditorColor(pickerId, color);
                    return;
                }
                const restoreFocus = document.activeElement === swatch;
                removeRememberedEditorColor(pickerId, color);
                if (restoreFocus) {
                    const next = container.querySelectorAll('.color-memory-swatch')[Math.min(index, colors.length - 2)]
                        || container.querySelector('.color-memory-manage');
                    next?.focus({preventScroll: true});
                }
            });
            container.appendChild(swatch);
        });

        if (!colors.length) {
            const empty = document.createElement('span');
            empty.className = 'color-memory-empty';
            empty.textContent = '無記憶色';
            container.appendChild(empty);
        }
        const manage = document.createElement('button');
        manage.type = 'button';
        manage.className = 'color-memory-manage';
        manage.textContent = editing ? '完成' : '管理';
        manage.disabled = !colors.length && !editing;
        manage.title = editing ? '結束刪除色票（Esc）' : '管理記憶色：點開後可刪除不常用的顏色';
        manage.setAttribute('aria-label', (editing ? '完成管理' : '管理') + label + '記憶色');
        manage.setAttribute('aria-pressed', String(editing));
        manage.addEventListener('mousedown', event => event.preventDefault());
        manage.addEventListener('click', () => {
            const restoreFocus = document.activeElement === manage;
            finishEditorColorChord();
            endEditorColorMemoryManagement();
            editorColorMemoryManagement[pickerId] = !editing;
            renderEditorColorMemory(pickerId);
            if (restoreFocus) container.querySelector('.color-memory-manage').focus({preventScroll: true});
        });
        container.appendChild(manage);
    }

    function initializeEditorColorMemoryManagement() {
        document.addEventListener('pointerdown', event => {
            for (const pickerId of ['textColor', 'bgColor']) {
                const row = document.getElementById(pickerId === 'textColor' ? 'text-color-memory' : 'bg-color-memory');
                if (!editorColorMemoryManagement[pickerId] || row.contains(event.target)) continue;
                editorColorMemoryManagement[pickerId] = false;
                renderEditorColorMemory(pickerId);
            }
        }, true);
        document.addEventListener('keydown', event => {
            if (event.code !== 'Escape' || !Object.values(editorColorMemoryManagement).some(Boolean)) return;
            event.preventDefault();
            event.stopPropagation();
            endEditorColorMemoryManagement();
        }, true);
        document.getElementById('modal-text').addEventListener('focusin', endEditorColorMemoryManagement);
    }


    function applyRememberedEditorColor(pickerId, color) {
        const picker = document.getElementById(pickerId);
        if (!picker) return;

        picker.value = normalizeHexColorValue(color, picker.value);
        updateEditorColorIcon(pickerId);
        rememberEditorColor(pickerId, picker.value);
        toggleFormatColor(pickerId === 'textColor' ? 'foreColor' : 'backColor', pickerId);
    }

    function handleEditorColorPickerInput(pickerId) {
        updateEditorColorIcon(pickerId);
        renderEditorColorMemory(pickerId);
    }

    function handleEditorColorPickerChange(pickerId) {
        const picker = document.getElementById(pickerId);
        if (!picker) return;
        rememberEditorColor(pickerId, picker.value);
        updateEditorColorIcon(pickerId);
    }

    function initializeEditorColorMemory() {
        loadEditorColorMemory();
        initializeEditorColorMemoryManagement();

        ['textColor', 'bgColor'].forEach(pickerId => {
            const picker = document.getElementById(pickerId);
            if (!picker) return;

            const lastColor = editorColorMemory.last?.[pickerId] || editorColorMemory[pickerId]?.[0];
            if (lastColor) picker.value = lastColor;

            picker.addEventListener('input', () => handleEditorColorPickerInput(pickerId));
            picker.addEventListener('change', () => handleEditorColorPickerChange(pickerId));

            updateEditorColorIcon(pickerId);
            renderEditorColorMemory(pickerId);
        });
    }

    function normalizeCssColor(color) {
        const probe = document.createElement('span');
        probe.style.color = color;
        probe.style.position = 'fixed';
        probe.style.opacity = '0';
        document.body.appendChild(probe);
        const normalized = getComputedStyle(probe).color;
        probe.remove();
        return normalized;
    }


    function getEditorFocusHostFromRange(range) {
        const editor = document.getElementById('modal-text');
        if (!range) return editor;

        const node = range.commonAncestorContainer;
        const element = node?.nodeType === Node.ELEMENT_NODE
            ? node
            : node?.parentElement;

        const nestedHost = element?.closest?.(
            '#modal-text th[contenteditable="true"], ' +
            '#modal-text td[contenteditable="true"], ' +
            '#modal-text [data-table-caption="1"][contenteditable="true"], ' +
            '#modal-text [contenteditable="true"]'
        );

        return nestedHost || editor;
    }

    function focusEditorHostForRange(range) {
        const editor = document.getElementById('modal-text');
        let host = savedEditorFocusHost;

        if (
            !host ||
            !host.isConnected ||
            !editor.contains(host)
        ) {
            host = getEditorFocusHostFromRange(range);
        }

        try {
            host.focus({ preventScroll: true });
        } catch (error) {
            host.focus();
        }

        savedEditorFocusHost = host;
        return host;
    }

    function rememberEditorSelection() {
        const editor = document.getElementById('modal-text');
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;

        const range = sel.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) return;

        savedEditorRange = range.cloneRange();
        savedEditorSelectionBackward = !range.collapsed && sel.anchorNode === range.endContainer && sel.anchorOffset === range.endOffset;
        savedEditorFocusHost = getEditorFocusHostFromRange(range);
    }

    function restoreEditorSelection() {
        const editor = document.getElementById('modal-text');
        const sel = window.getSelection();

        let range = savedEditorRange;
        if (
            !range ||
            !editor.contains(range.commonAncestorContainer)
        ) {
            range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false);
            savedEditorFocusHost = editor;
        }

        focusEditorHostForRange(range);
        sel.removeAllRanges();
        sel.addRange(range.cloneRange());
        if (savedEditorSelectionBackward && !range.collapsed && sel.setBaseAndExtent) sel.setBaseAndExtent(range.endContainer, range.endOffset, range.startContainer, range.startOffset);
    }

    function selectedTextNodes(range) {
        const editor = document.getElementById('modal-text');
        const root = range.commonAncestorContainer.nodeType === Node.TEXT_NODE
            ? range.commonAncestorContainer.parentNode
            : range.commonAncestorContainer;
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
            acceptNode(node) {
                if (!editor.contains(node) || !(node.nodeValue || '').trim()) return NodeFilter.FILTER_REJECT;
                // Range.intersectsNode 會把「剛好碰到邊界、但實際選到 0 個字」也算進來；先排除這兩種情況。
                if (node === range.startContainer && range.startOffset >= node.nodeValue.length) return NodeFilter.FILTER_REJECT;
                if (node === range.endContainer && range.endOffset <= 0) return NodeFilter.FILTER_REJECT;
                try { return range.intersectsNode(node) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT; }
                catch { return NodeFilter.FILTER_REJECT; }
            }
        });
        const nodes = [];
        while (walker.nextNode()) nodes.push(walker.currentNode);
        if (range.commonAncestorContainer.nodeType === Node.TEXT_NODE && (range.commonAncestorContainer.nodeValue || '').trim()) {
            return [range.commonAncestorContainer];
        }
        return nodes;
    }

    function effectiveBackgroundColor(element, editor) {
        let node = element;
        while (node && node !== editor) {
            const value = getComputedStyle(node).backgroundColor;
            if (value && value !== 'transparent' && value !== 'rgba(0, 0, 0, 0)') return value;
            node = node.parentElement;
        }
        return 'rgba(0, 0, 0, 0)';
    }

    function selectionHasColor(range, command, targetColor) {
        if (range.collapsed) return false;
        const editor = document.getElementById('modal-text');
        const nodes = selectedTextNodes(range);
        if (!nodes.length) return false;
        const normalizedTarget = normalizeCssColor(targetColor);
        return nodes.every(node => {
            const parent = node.parentElement || editor;
            const actual = command === 'foreColor'
                ? getComputedStyle(parent).color
                : effectiveBackgroundColor(parent, editor);
            return actual === normalizedTarget;
        });
    }

    function unwrapElement(element) {
        const parent = element.parentNode;
        if (!parent) return;
        while (element.firstChild) parent.insertBefore(element.firstChild, element);
        element.remove();
    }

    function removeSpecificFormatFromSelection(kind) {
        const editor = document.getElementById('modal-text');
        const sel = window.getSelection();
        if (!sel || !sel.rangeCount) return;
        const range = sel.getRangeAt(0);
        if (range.collapsed || !editor.contains(range.commonAncestorContainer)) return;

        const fragment = range.extractContents();
        const all = Array.from(fragment.querySelectorAll('*'));
        all.forEach(el => {
            if (el.matches('[data-inline-image="1"], .inline-image-controls') || el.closest('[data-inline-image="1"]')) return;
            if (kind === 'color') {
                el.style.removeProperty('color');
                if (el.tagName === 'FONT') el.removeAttribute('color');
            } else {
                el.style.removeProperty('background');
                el.style.removeProperty('background-color');
            }
            if (el.getAttribute('style') === '') el.removeAttribute('style');
        });
        if (kind === 'color') {
            Array.from(fragment.querySelectorAll('font:not([style]):not([class])')).forEach(unwrapElement);
        } else {
            Array.from(fragment.querySelectorAll('mark:not([style]):not([class])')).forEach(unwrapElement);
        }

        const insertedNodes = Array.from(fragment.childNodes);
        range.insertNode(fragment);
        const newRange = document.createRange();
        if (insertedNodes.length) {
            newRange.setStartBefore(insertedNodes[0]);
            newRange.setEndAfter(insertedNodes[insertedNodes.length - 1]);
        } else {
            newRange.setStart(range.startContainer, range.startOffset);
            newRange.collapse(true);
        }
        sel.removeAllRanges();
        sel.addRange(newRange);
        savedEditorRange = newRange.cloneRange();
    }


    // 只記錄選取位置，不向文件插入隱藏節點，讓瀏覽器原生復原保持完整。
    function editorSelectionUnits(editor) {
        const walker=document.createTreeWalker(editor,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT,{
            acceptNode(node) {
                if(node.nodeType===Node.ELEMENT_NODE) {
                    if(node.matches('.inline-image-controls,.note-table-controls,.inline-drop-marker,.table-drop-marker,[data-selection-bookmark]'))return NodeFilter.FILTER_REJECT;
                    return node.matches('img,br,hr')?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
                }
                return node.nodeValue.length?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;
            }
        });
        const units=[];while(walker.nextNode()){const node=walker.currentNode;units.push({node,length:node.nodeType===Node.TEXT_NODE?node.nodeValue.length:1});}return units;
    }
    function editorBoundaryOffset(editor,units,container,offset) {
        const point=document.createRange();point.setStart(container,offset);point.collapse(true);
        let total=0;
        for(const unit of units) {
            if(unit.node===container&&container.nodeType===Node.TEXT_NODE)return total+offset;
            const text=unit.node.nodeType===Node.TEXT_NODE,parent=unit.node.parentNode;
            const endNode=text?unit.node:parent,endOffset=text?unit.length:Array.prototype.indexOf.call(parent.childNodes,unit.node)+1;
            if(point.comparePoint(endNode,endOffset)<=0)total+=unit.length;else return total;
        }
        return total;
    }
    function editorBoundaryAt(editor,units,offset,isEnd) {
        let count=0;
        for(let i=0;i<units.length;i++) {
            const {node,length}=units[i],next=count+length;
            if(offset<next || (isEnd&&offset===next) || i===units.length-1) {
                const part=Math.max(0,Math.min(length,offset-count));
                if(node.nodeType===Node.TEXT_NODE)return {node,offset:part};
                return {node:node.parentNode,offset:Array.prototype.indexOf.call(node.parentNode.childNodes,node)+(part>0?1:0)};
            }
            count=next;
        }
        return {node:editor,offset:0};
    }
    function createEditorSelectionBookmark(editor,sourceRange=null) {
        const selection=window.getSelection(),range=sourceRange|| (selection?.rangeCount?selection.getRangeAt(0):null);
        if(!range||range.collapsed||!editor.contains(range.commonAncestorContainer))return null;
        const units=editorSelectionUnits(editor);
        return {
            editor,
            start:editorBoundaryOffset(editor,units,range.startContainer,range.startOffset),
            end:editorBoundaryOffset(editor,units,range.endContainer,range.endOffset),
            backward:selection.anchorNode===range.endContainer&&selection.anchorOffset===range.endOffset,
            focusHost:getEditorFocusHostFromRange(range),
            noteId:editingNoteId
        };
    }
    function removeEditorSelectionBookmark(bookmark,restoreSelection=true) {
        if(!bookmark||!restoreSelection)return false;
        const revision=++editorSelectionRevision;
        function restore() {
            const {editor}=bookmark,units=editorSelectionUnits(editor);
            const start=editorBoundaryAt(editor,units,bookmark.start,false),end=editorBoundaryAt(editor,units,bookmark.end,true);
            const range=document.createRange();range.setStart(start.node,start.offset);range.setEnd(end.node,end.offset);
            savedEditorFocusHost=bookmark.focusHost?.isConnected&&editor.contains(bookmark.focusHost)?bookmark.focusHost:getEditorFocusHostFromRange(range);
            focusEditorHostForRange(range);
            const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);
            if(bookmark.backward&&selection.setBaseAndExtent)selection.setBaseAndExtent(end.node,end.offset,start.node,start.offset);
            savedEditorRange=range.cloneRange();savedEditorSelectionBackward=bookmark.backward;
        }
        restore();
        requestAnimationFrame(()=>{
            if(revision===editorSelectionRevision&&document.getElementById('noteModal')?.classList.contains('active')&&editingNoteId===bookmark.noteId)restore();
        });
        return true;
    }


    function selectionTextOffsets(editor, range) {
        const before = range.cloneRange();
        before.selectNodeContents(editor);
        before.setEnd(range.startContainer, range.startOffset);
        const start = before.toString().length;
        return { start, end: start + range.toString().length };
    }

    function restoreSelectionByTextOffsets(editor, start, end) {
        const walker = document.createTreeWalker(editor, NodeFilter.SHOW_TEXT);
        let node;
        let count = 0;
        let startNode = null, startOffset = 0, endNode = null, endOffset = 0;
        while ((node = walker.nextNode())) {
            if (node.parentElement?.closest('.inline-image-controls')) continue;
            const next = count + node.nodeValue.length;
            if (!startNode && start >= count && start <= next) {
                startNode = node;
                startOffset = start - count;
            }
            if (!endNode && end >= count && end <= next) {
                endNode = node;
                endOffset = end - count;
                break;
            }
            count = next;
        }
        if (!startNode) return false;
        if (!endNode) { endNode = startNode; endOffset = startOffset; }
        const range = document.createRange();
        range.setStart(startNode, Math.min(startOffset, startNode.nodeValue.length));
        range.setEnd(endNode, Math.min(endOffset, endNode.nodeValue.length));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        savedEditorRange = range.cloneRange();
        return true;
    }

    function cleanupEmptyFormattingElements(editor) {
        editor.querySelectorAll('span, font, mark, b, strong, i, em, u, s, strike').forEach(el => {
            if (el.closest('[data-inline-image="1"]')) return;
            const hasMeaningfulContent = (el.textContent || '').replace(/\u200B/g, '').length > 0 || el.querySelector('img, br');
            if (!hasMeaningfulContent) el.remove();
        });
    }

    function toggleFormatColor(command, pickerId, {forceApply = false, remember = true} = {}) {
        const editor = document.getElementById('modal-text');
        const pickerColor = document.getElementById(pickerId).value;
        const color = remember ? rememberEditorColor(pickerId, pickerColor) : normalizeHexColorValue(pickerColor, pickerId === 'textColor' ? '#ef4444' : '#fef08a');
        updateEditorColorIcon(pickerId);

        const bulkCells = getBulkFormatTableCells();
        const supportsHighlight = document.queryCommandSupported('hiliteColor');

        if (bulkCells.length) {
            const allSameColor = !forceApply && bulkCells.every(cell => {
                const range = document.createRange();
                range.selectNodeContents(cell);
                return selectionHasColor(range, command, color);
            });

            const priorColorOperation = applyingTableCellColor;
            applyingTableCellColor = true;
            try {
                bulkCells.forEach(cell => {
                    selectCellContents(cell);
    
                    if (allSameColor) {
                        if (command === 'foreColor') {
                            document.execCommand(
                                'foreColor',
                                false,
                                getComputedStyle(editor).color || '#333333'
                            );
                        } else {
                            document.execCommand(
                                supportsHighlight ? 'hiliteColor' : 'backColor',
                                false,
                                'transparent'
                            );
                        }
                    } else {
                        document.execCommand(
                            command === 'backColor' && supportsHighlight
                                ? 'hiliteColor'
                                : command,
                            false,
                            color
                        );
                    }
                });
            } finally {
                applyingTableCellColor = priorColorOperation;
            }

            tableSelectionState.cells.forEach(cell =>
                cell.classList.add('table-cell-selected')
            );
            tableSelectionState.anchorCell?.classList.add('table-cell-anchor');
            tableSelectionState.focusCell?.classList.add('table-active-cell');
            return;
        }

        restoreEditorSelection();

        const selection = window.getSelection();
        if (!selection?.rangeCount) return;

        const range = selection.getRangeAt(0);
        if (
            range.collapsed ||
            !editor.contains(range.commonAncestorContainer)
        ) {
            return;
        }

        // 記錄文字與圖片的選取位置，不插入會破壞原生復原的隱藏節點。
        const isSameColor = !forceApply && selectionHasColor(range, command, color);
        const bookmark = createEditorSelectionBookmark(editor, range);
        if (!bookmark) return;

        try {
            if (isSameColor) {
                if (command === 'foreColor') {
                    document.execCommand(
                        'foreColor',
                        false,
                        getComputedStyle(editor).color || '#333333'
                    );
                } else {
                    document.execCommand(
                        supportsHighlight ? 'hiliteColor' : 'backColor',
                        false,
                        'transparent'
                    );
                }
            } else {
                document.execCommand(
                    command === 'backColor' && supportsHighlight
                        ? 'hiliteColor'
                        : command,
                    false,
                    color
                );
            }
        } finally {
            // 依文字與圖片的邏輯位置還原原本選取範圍。
            removeEditorSelectionBookmark(bookmark, true);
            rememberEditorSelection();
        }
    }

    /* 清除選取文字的文字色或螢光筆（不管是什麼顏色都拿掉；粗體、底線等不動）。右鍵選單的「清除文字色／清除螢光筆」。
       <mark> 的黃色來自 CSS（舊筆記、以前誤貼的），先換成同色的 span，瀏覽器才能只拿掉選到的那一段。
       整個動作是復原（Ctrl+Z）的一步。 */
    function clearEditorSelectionColor(command) {
        const editor = document.getElementById('modal-text');
        const current = getSelection();
        if (current?.rangeCount && !current.isCollapsed && editor.contains(current.getRangeAt(0).commonAncestorContainer)) rememberEditorSelection();
        restoreEditorSelection();
        const selection = getSelection();
        if (!selection?.rangeCount) return false;
        const range = selection.getRangeAt(0);
        if (range.collapsed || !editor.contains(range.commonAncestorContainer)) return false;
        try {noteEditorHistory.step();} catch (_) {}
        if (command === 'backColor') {
            const marks = [...editor.querySelectorAll('mark')].filter(mark => range.intersectsNode(mark));
            if (marks.length) {
                const bookmark = createEditorSelectionBookmark(editor, range);
                for (const mark of marks) {
                    const span = document.createElement('span');
                    // Same colour as the reading view shows a <mark> (#note-list mark), unless it had its own.
                    span.style.backgroundColor = mark.style.backgroundColor || '#fef08a';
                    span.append(...mark.childNodes);
                    mark.replaceWith(span);
                }
                removeEditorSelectionBookmark(bookmark, true);
            }
        }
        const after = getSelection().getRangeAt(0), bookmark = createEditorSelectionBookmark(editor, after);
        if (!bookmark) return false;
        try {
            if (command === 'foreColor') document.execCommand('foreColor', false, getComputedStyle(editor).color || '#333333');
            else document.execCommand(document.queryCommandSupported('hiliteColor') ? 'hiliteColor' : 'backColor', false, 'transparent');
        } finally {
            removeEditorSelectionBookmark(bookmark, true);
            rememberEditorSelection();
        }
        try {noteEditorHistory.step();} catch (_) {}
        return true;
    }

    // Tap to toggle; hold to open a palette, then tap the same key while keeping Alt down.
    let editorColorChord=null,editorColorAltUsed=false;
    const EDITOR_COLOR_HOLD_MS=100;
    /* Alt+F／Alt+H 色盤的第一排：固定七色（不算常用色，不會被管理刪掉，也不佔 16 個的名額）。
       第二排是自己存的常用色。文字用看得清楚的深色彩虹；螢光筆用淡色（字還看得清楚），
       黃色刻意和原本預設的 #fef08a 不同，原本的常用色才會完整留在第二排。 */
    const EDITOR_FIXED_COLORS={
        textColor:[['#e02424','紅'],['#ea580c','橙'],['#ca8a04','黃'],['#16a34a','綠'],['#2563eb','藍'],['#4338ca','靛'],['#9333ea','紫']],
        bgColor:[['#fecdd3','粉紅'],['#fed7aa','橙'],['#fff59d','黃'],['#bbf7d0','綠'],['#bae6fd','藍'],['#c7d2fe','靛'],['#e9d5ff','紫']]
    };
    /* Alt+F 色盤的第二排（彩虹色下面、自己的常用色上面）：另外五個適合筆記的固定文字色，
       和彩虹色一樣不算常用色、不會被刪掉。白底上都清楚好讀（對比約 4.6～5.6 : 1）。 */
    const EDITOR_EXTRA_COLORS={
        textColor:[['#db2777','玫瑰'],['#0f766e','青綠'],['#0279b8','天藍'],['#8b5e34','咖啡'],['#64748b','灰藍']]
    };
    const editorFixedColorRows=pickerId=>[EDITOR_FIXED_COLORS[pickerId]||[],EDITOR_EXTRA_COLORS[pickerId]||[]].filter(row=>row.length).map(row=>row.map(([value])=>value));
    // 色盤開著時一直按住 F／H：停一下後自動往下換色，放開就停。
    const EDITOR_COLOR_REPEAT_DELAY_MS=500,EDITOR_COLOR_REPEAT_MS=200;
    function editorColorPalette(pickerId,color){
        const remembered=[...new Set((editorColorMemory[pickerId]||[]).map(value=>normalizeHexColorValue(value,'')).filter(Boolean))];
        const fixedRows=editorFixedColorRows(pickerId),fixed=fixedRows.flat(),mine=remembered.filter(value=>!fixed.includes(value));
        const rows=fixed.length||mine.length?[...fixedRows,mine]:[[color]];
        return {rows,palette:rows.flat(),remembered};
    }
    /* 滑鼠版色盤：編輯時在選取的字上按住右鍵＋滾輪（99-mouse-shortcuts.js）。和 Alt+F／Alt+H 同一個色盤，
       第一格滾輪就換到下一個顏色；放開右鍵時 finishEditorColorChord() 收尾。 */
    function startMouseColorChord(pickerId){
        finishEditorColorChord();rememberEditorSelection();
        const color=normalizeHexColorValue(document.getElementById(pickerId).value,pickerId==='textColor'?'#ef4444':'#fef08a');
        const {palette,rows,remembered}=editorColorPalette(pickerId,color);
        return editorColorChord={code:pickerId==='textColor'?'KeyF':'KeyH',pickerId,command:pickerId==='textColor'?'foreColor':'backColor',palette,rows,remembered,
            index:palette.indexOf(color),used:false,keyDown:false,phase:'pending',noteId:editingNoteId,timer:0,repeat:0,mouse:true};
    }
    const editorFixedColorName=(pickerId,color)=>[...(EDITOR_FIXED_COLORS[pickerId]||[]),...(EDITOR_EXTRA_COLORS[pickerId]||[])].find(([value])=>value===color)?.[1]||'';
    function hasEditorColorTarget(){
        if(getBulkFormatTableCells().length)return true;
        const selection=getSelection(),editor=document.getElementById('modal-text');
        return !!(selection?.rangeCount&&!selection.isCollapsed&&editor.contains(selection.getRangeAt(0).commonAncestorContainer));
    }
    function editorColorScrollSnapshot(){
        const positions=[],editor=document.getElementById('modal-text');
        let node=getEditorFocusHostFromRange(savedEditorRange)||editor;
        while(node){if(node.scrollHeight>node.clientHeight||node.scrollWidth>node.clientWidth)positions.push([node,node.scrollLeft,node.scrollTop]);node=node.parentElement;}
        return()=>positions.forEach(([element,x,y])=>{element.scrollLeft=x;element.scrollTop=y;});
    }
    function validEditorColorChord(chord){
        const editor=document.getElementById('modal-text');
        return chord&&editingNoteId===chord.noteId&&!document.hidden&&!noteImageEditor.isOpen()
            &&document.getElementById('noteModal').classList.contains('active')
            &&(document.activeElement===editor||editor.contains(document.activeElement));
    }
    function applyEditorChordColor(chord,forceApply){
        if(!validEditorColorChord(chord))return false;
        const target=hasEditorColorTarget(),restoreScroll=editorColorScrollSnapshot();
        toggleFormatColor(chord.command,chord.pickerId,{forceApply,remember:false});
        chord.used=chord.used||target;renderEditorColorMemory(chord.pickerId);restoreScroll();return true;
    }
    function finishEditorColorChord(options={}){
        const chord=editorColorChord;editorColorChord=null;
        if(chord){clearTimeout(chord.timer);clearTimeout(chord.repeat);}
        const hint=document.getElementById('editor-color-cycle-hint');if(hint)hint.hidden=true;
        if(!chord)return;
        if(options.applyTap&&chord.phase==='pending')applyEditorChordColor(chord,false);
        const color=document.getElementById(chord.pickerId).value;
        // Deleting a remembered color must not silently recreate it via a pending shortcut.
        if(chord.used&&chord.remembered.includes(color))rememberEditorColor(chord.pickerId,color);
        // A rainbow colour is used again by the next Alt+F tap (also after reopening), without joining the saved colours.
        else if(chord.used&&editorFixedColorName(chord.pickerId,color)){editorColorMemory.last={...(editorColorMemory.last||{}),[chord.pickerId]:color};saveEditorColorMemory(false);renderEditorColorMemory(chord.pickerId);}
    }
    function showEditorColorCycleHint(chord){
        const hint=document.getElementById('editor-color-cycle-hint');if(!hint)return;
        const key=chord.code==='KeyF'?'F':'H',label=chord.pickerId==='textColor'?'文字色':'螢光筆';
        hint.querySelector('strong').textContent=label;
        hint.querySelector('.color-cycle-arrows').textContent=chord.mouse?'滾輪換色・放開右鍵':'Alt + '+key+' 換色';
        const swatches=hint.querySelector('.color-cycle-swatches');swatches.replaceChildren();
        // One row per group: the fixed rainbow colours, (Alt+F) the five extra fixed colours, then the saved colours.
        let index=0;
        for(const group of chord.rows.filter(row=>row.length)){
            const line=document.createElement('span');line.className='color-cycle-row';
            for(const color of group){const swatch=document.createElement('span');swatch.style.backgroundColor=color;swatch.className='color-cycle-swatch'+(index===chord.index?' current':'');swatch.title=editorFixedColorName(chord.pickerId,color)||color;line.appendChild(swatch);index++;}
            swatches.appendChild(line);
        }
        const current=chord.palette[chord.index],name=editorFixedColorName(chord.pickerId,current);
        hint.dataset.color=current;
        hint.setAttribute('aria-label',label+' '+(name?name+'（'+current+'）':current)+'，第 '+(chord.index+1)+'／'+chord.palette.length+' 色；'+(chord.mouse?'滾滾輪換色，放開右鍵完成':'按住 Alt 再按 '+key+' 換色，放開 Alt 完成'));
        hint.hidden=false;
        const selection=getSelection(),rect=selection?.rangeCount?selection.getRangeAt(0).getBoundingClientRect():document.getElementById('modal-text').getBoundingClientRect();
        hint.style.left=Math.max(8,Math.min(rect.left,innerWidth-hint.offsetWidth-8))+'px';
        let top=rect.bottom+9;if(top+hint.offsetHeight>innerHeight-8)top=rect.top-hint.offsetHeight-9;
        hint.style.top=Math.max(8,Math.min(top,innerHeight-hint.offsetHeight-8))+'px';
    }
    function openEditorColorPalette(chord,step=0){
        if(editorColorChord!==chord||!validEditorColorChord(chord)){finishEditorColorChord();return;}
        clearTimeout(chord.timer);chord.phase='palette';
        const n=chord.palette.length;
        chord.index=chord.index<0?(step<0?n-1:0):(chord.index+step+n)%n;
        document.getElementById(chord.pickerId).value=chord.palette[chord.index];
        applyEditorChordColor(chord,true);showEditorColorCycleHint(chord);
        if(chord.keyDown)startEditorColorRepeat(chord);
    }
    function startEditorColorRepeat(chord){
        clearTimeout(chord.repeat);
        const tick=()=>{
            if(editorColorChord!==chord||!chord.keyDown||chord.phase!=='palette')return;
            if(!validEditorColorChord(chord)){finishEditorColorChord();return;}
            cycleEditorChordColor(chord,1);
            chord.repeat=setTimeout(tick,EDITOR_COLOR_REPEAT_MS);
        };
        chord.repeat=setTimeout(tick,EDITOR_COLOR_REPEAT_DELAY_MS);
    }
    function cycleEditorChordColor(chord,step=1){
        if(chord.phase==='pending'){openEditorColorPalette(chord,step);return;}
        chord.index=(chord.index+step+chord.palette.length)%chord.palette.length;
        document.getElementById(chord.pickerId).value=chord.palette[chord.index];
        applyEditorChordColor(chord,true);showEditorColorCycleHint(chord);
    }
    function handleEditorColorShortcut(event){
        const code=event.code||'',chord=editorColorChord;
        if(!event.altKey||event.ctrlKey||event.metaKey||event.isComposing||event.keyCode===229||event.getModifierState?.('AltGraph')){
            if(chord)finishEditorColorChord();return false;
        }
        if(code==='KeyF'||code==='KeyH'){
            event.preventDefault();event.stopPropagation();editorColorAltUsed=true;
            if(event.repeat)return true;
            if(chord?.code===code){chord.keyDown=true;if(chord.phase==='palette'){cycleEditorChordColor(chord);startEditorColorRepeat(chord);}return true;}
            finishEditorColorChord();rememberEditorSelection();
            const pickerId=code==='KeyF'?'textColor':'bgColor',color=normalizeHexColorValue(document.getElementById(pickerId).value,pickerId==='textColor'?'#ef4444':'#fef08a');
            const {palette,rows,remembered}=editorColorPalette(pickerId,color);
            const next=editorColorChord={code,pickerId,command:code==='KeyF'?'foreColor':'backColor',palette,rows,remembered,index:palette.indexOf(color),used:false,keyDown:true,phase:'pending',noteId:editingNoteId,timer:0,repeat:0};
            next.timer=setTimeout(()=>{if(editorColorChord===next&&next.keyDown)openEditorColorPalette(next);},EDITOR_COLOR_HOLD_MS);
            return true;
        }
        // Keep the previous arrow-key gesture available as an optional way to cycle.
        if(chord&&(code==='ArrowLeft'||code==='ArrowRight')){
            event.preventDefault();event.stopPropagation();cycleEditorChordColor(chord,code==='ArrowRight'?1:-1);return true;
        }
        if(chord&&!['AltLeft','AltRight','ShiftLeft','ShiftRight'].includes(code))finishEditorColorChord();
        return false;
    }
    function initializeEditorColorShortcuts(){
        if(document.getElementById('editor-color-cycle-hint'))return;
        document.body.insertAdjacentHTML('beforeend','<div id="editor-color-cycle-hint" role="status" aria-live="polite" hidden><strong></strong><span class="color-cycle-swatches" aria-hidden="true"></span><span class="color-cycle-arrows" aria-hidden="true"></span></div>');
        window.addEventListener('keyup',event=>{
            const chord=editorColorChord,altRelease=event.code==='AltLeft'||event.code==='AltRight';
            if(altRelease&&editorColorAltUsed){event.preventDefault();editorColorAltUsed=false;}
            if(!chord)return;
            if(altRelease||!event.altKey){finishEditorColorChord({applyTap:chord.phase==='pending'});return;}
            if(event.code===chord.code){event.preventDefault();chord.keyDown=false;clearTimeout(chord.repeat);if(chord.phase==='pending')finishEditorColorChord({applyTap:true});}
        },true);
        const interrupt=()=>{editorColorAltUsed=false;finishEditorColorChord();};
        window.addEventListener('blur',interrupt);window.addEventListener('pagehide',interrupt);
        document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt();});
        document.addEventListener('pointerdown',()=>{editorSelectionRevision++;finishEditorColorChord();},true);
        const editor=document.getElementById('modal-text');
        editor.addEventListener('input',()=>{editorSelectionRevision++;});
        editor.addEventListener('compositionstart',interrupt);
        editor.addEventListener('focusout',event=>{if(!editor.contains(event.relatedTarget))finishEditorColorChord();});
    }


    function initializeDismissibleNotePanels() {
        const panels=[['categoryOverviewModal',closeCategoryOverviewModal,'btn-category-overview'],['moveModal',closeMoveModal,'fab-sort-move'],['randomDrawModal',closeRandomDrawModal,'btn-random-draw'],['memoModal',closeMemoModal,'dock-memo'],['askModal',closeAskModal,'dock-ask']];
        panels.forEach(([id,close,triggerId])=>{
            const overlay=document.getElementById(id);let startedOnBackdrop=false,endedOnBackdrop=false;
            overlay.addEventListener('pointerdown',event=>{startedOnBackdrop=event.target===overlay&&event.button===0;});
            overlay.addEventListener('pointerup',event=>{endedOnBackdrop=event.target===overlay;});
            overlay.addEventListener('pointercancel',()=>{startedOnBackdrop=endedOnBackdrop=false;});
            overlay.addEventListener('click',event=>{
                const shouldClose=startedOnBackdrop&&endedOnBackdrop&&event.target===overlay;startedOnBackdrop=endedOnBackdrop=false;
                if(shouldClose){close();document.getElementById(triggerId)?.focus({preventScroll:true});}
            });
        });
    }


    function clearFormatting() {
        const bulkCells = getBulkFormatTableCells();

        if (bulkCells.length) {
            applyCommandToTableCells(bulkCells, 'removeFormat');
            return;
        }

        restoreEditorSelection();

        const editor = document.getElementById('modal-text');
        const selection = window.getSelection();

        if (!selection?.rangeCount) return;

        const range = selection.getRangeAt(0);
        if (
            range.collapsed ||
            !editor.contains(range.commonAncestorContainer)
        ) {
            return;
        }

        const bookmark = createEditorSelectionBookmark(editor, range);
        if (!bookmark) return;

        try {
            document.execCommand('removeFormat', false, null);
        } finally {
            removeEditorSelectionBookmark(bookmark, true);
            rememberEditorSelection();
        }
    }

    // --- 編輯器快捷鍵監聽 ---
    // 使用 e.code 判斷實體鍵位，不受中文輸入法或鍵盤配置影響。
    document.getElementById('modal-text').addEventListener('keydown', function(e) {
        const code = e.code || '';
        const key = String(e.key || '').toLowerCase();

        if (e.isComposing || e.keyCode === 229) return;
        editorSelectionRevision++;
        if (handleEditorColorShortcut(e)) return;
        if (handleInlineImageKeydown(e)) return;
        if (handleArrowNoteKeydown(e)) return;

        if ((code === 'Delete' || code === 'Backspace') &&
            getSelectedTableCells().length > 1) {
            e.preventDefault();
            clearSelectedTableCellContents();
            return;
        }

        if (code === 'Tab') {
            const selectionNode = window.getSelection()?.anchorNode;
            const selectionElement = selectionNode?.nodeType === Node.ELEMENT_NODE ? selectionNode : selectionNode?.parentElement;
            const tableCell = (selectionElement || e.target).closest?.('[data-note-table="1"] th, [data-note-table="1"] td');
            if (tableCell && handleTableCellTab(e, tableCell)) return;
            // 一般文字按 Tab 不做事：以前會把游標移到筆記外面的按鈕，整頁跟著跳。
            e.preventDefault();
            return;
        }

        // 左手單手快捷鍵
        if (e.altKey && !e.ctrlKey && !e.metaKey) {
            if (code === 'KeyC') {
                e.preventDefault();
                e.stopPropagation();
                clearFormatting();
                return;
            }
            if (code === 'KeyW') {
                e.preventDefault();
                e.stopPropagation();
                changeFontSize(1);
                return;
            }
            if (code === 'KeyS') {
                e.preventDefault();
                e.stopPropagation();
                changeFontSize(-1);
                return;
            }
            if (code === 'KeyV') {
                e.preventDefault();
                e.stopPropagation();
                toggleUnorderedList();
                return;
            }
        }

        if (e.ctrlKey && !e.metaKey) {
            if (code === 'KeyB') {
                e.preventDefault();
                applyEditorCommand('bold');
                return;
            }
            if (code === 'KeyI') {
                e.preventDefault();
                applyEditorCommand('italic');
                return;
            }
            if (code === 'KeyU') {
                e.preventDefault();
                applyEditorCommand('underline');
                return;
            }
            if (code === 'Backslash' || key === '\\') {
                e.preventDefault();
                clearFormatting();
                return;
            }

        }
    });

    ['keyup', 'mouseup', 'input', 'focus'].forEach(type => {
        document.getElementById('modal-text').addEventListener(type, rememberEditorSelection);
    });


/* Source: 05-content-safety.js */
/* Typing pause: heavy background work (cloud read-back, re-processing notes) waits until
   the writer has not typed for a moment, so keystrokes are never held up. Saving to this
   device still happens immediately; only the cloud confirmation is delayed. */
let noteLastTypingAt = 0;
document.addEventListener('keydown', event => {if (event.target?.closest?.('#noteModal')) noteLastTypingAt = performance.now();}, true);
document.addEventListener('input', event => {if (event.target?.closest?.('#noteModal')) noteLastTypingAt = performance.now();}, true);
function noteTypingActive(quiet = 1200) {
    return !!document.getElementById('noteModal')?.classList.contains('active') && performance.now() - noteLastTypingAt < quiet;
}
function noteTypingIdle(quiet = 1200, maxWait = 15000) {
    const start = performance.now();
    const typing = () => document.getElementById('noteModal')?.classList.contains('active') && performance.now() - noteLastTypingAt < quiet;
    if (!typing()) return Promise.resolve();
    return new Promise(resolve => {
        const check = () => (!typing() || performance.now() - start > maxWait) ? resolve() : setTimeout(check, 150);
        setTimeout(check, 150);
    });
}

/* Waits until an <img> has loaded. Used instead of noteImageReady(image), which can hang
   forever for off-screen images in some browsers (seen in the Claude desktop browser). */
function noteImageReady(image, ms = 20000) {
    if (image.complete && image.naturalWidth) return Promise.resolve();
    return new Promise((resolve, reject) => {
        const clear = () => {clearTimeout(timer); image.removeEventListener('load', done); image.removeEventListener('error', fail);};
        const done = () => {clear(); resolve();};
        const fail = () => {clear(); reject(new Error('圖片無法讀取'));};
        const timer = setTimeout(() => {clear(); image.naturalWidth ? resolve() : reject(new Error('圖片讀取逾時'));}, ms);
        image.addEventListener('load', done); image.addEventListener('error', fail);
    });
}
/* Shared boundary for note HTML, pasted content and imported image URLs. */
const NOTE_RECOVERY_ID = '__NOTE_RECOVERY_V1__';
const noteSafeContent = (() => {
    const tags = new Set('a b strong i em u s strike sub sup font p div span br hr h1 h2 h3 h4 h5 h6 ol ul li table thead tbody tfoot tr th td colgroup col caption blockquote pre code mark details summary img'.split(' '));
    const discard = new Set('script style iframe object embed link meta base template svg math form input button select textarea audio video source canvas'.split(' '));
    const attributes = new Set('class title dir lang align color face size width height colspan rowspan span start reversed type scope valign border cellpadding cellspacing alt loading decoding role aria-label'.split(' '));
    const dataAttributes = new Set('data-inline-image data-note-image-edit data-note-table data-note-link data-note-arrow-list data-note-arrow-item data-arrow-note data-arrow-list data-arrow-item'.split(' '));
    const mathModes = new Set(['inline', 'block']);   // 公式：<span data-note-math> 裡面放 LaTeX 原始碼（純文字）
    const styles = new Set('color background-color font font-family font-size font-weight font-style text-decoration text-decoration-line text-decoration-color text-align text-indent line-height letter-spacing word-spacing white-space overflow-wrap word-break vertical-align width height min-width min-height max-width max-height margin margin-top margin-right margin-bottom margin-left padding padding-top padding-right padding-bottom padding-left border border-top border-right border-bottom border-left border-width border-style border-color border-collapse border-spacing border-radius table-layout list-style-type list-style-position display float clear object-fit'.split(' '));
    const cache = new Map();let cacheSize=0;
    function url(value, image = false) {
        const source = String(value || '').trim();
        if (!source || /[\u0000-\u0020\u007f]/.test(source.slice(0, 32))) return '';
        if (image && /^note-local-asset:[a-zA-Z0-9-]+$/.test(source)) return source;
        if (image && /^data:image\/(?:png|jpe?g|gif|webp|bmp|avif|x-icon|svg\+xml)[;,]/i.test(source)) return source;
        if (!image && source.startsWith('#')) return source;
        try {
            const parsed = new URL(source);
            if (['http:', 'https:'].includes(parsed.protocol) || !image && ['mailto:', 'tel:'].includes(parsed.protocol)) return source;
            if (image && parsed.protocol === 'blob:' && parsed.origin === location.origin) return source;
        } catch (_) { /* Relative and executable URLs are not note assets. */ }
        return '';
    }
    function html(value = '') {
        const source = String(value || '');
        if (cache.has(source)) {const result=cache.get(source);cache.delete(source);cache.set(source,result);return result;}
        const template = document.createElement('template');
        template.innerHTML = source;
        for (const element of [...template.content.querySelectorAll('*')]) {
            const tag = element.localName.toLowerCase();
            if (element.namespaceURI !== 'http://www.w3.org/1999/xhtml' || discard.has(tag)) { element.remove(); continue; }
            if (!tags.has(tag)) { element.replaceWith(...element.childNodes); continue; }
            for (const attribute of [...element.attributes]) {
                const name = attribute.name.toLowerCase();
                if (name === 'style') {
                    for (const property of [...element.style]) {
                        const text = element.style.getPropertyValue(property);
                        if (!styles.has(property) || /url\s*\(|expression\s*\(|var\s*\(|[\\@]/i.test(text)) element.style.removeProperty(property);
                        else element.style.setProperty(property, text, '');
                    }
                    if (!element.style.length) element.removeAttribute('style');
                } else if (name === 'href' && tag === 'a' || name === 'src' && tag === 'img') {
                    const safe = url(attribute.value, tag === 'img');
                    if (safe) element.setAttribute(name, safe); else element.removeAttribute(name);
                } else if (name === 'contenteditable' && attribute.value === 'false' && (element.hasAttribute('data-inline-image') || element.hasAttribute('data-note-table') || element.hasAttribute('data-note-math'))) {
                    // Atomic editor blocks retain their browser selection behavior.
                } else if (name === 'data-note-math' && tag === 'span' && mathModes.has(attribute.value)) {
                    // A formula keeps only its LaTeX source as text (rendered separately, never saved).
                } else if (!(attributes.has(name) || dataAttributes.has(name))) {
                    element.removeAttribute(attribute.name);
                }
            }
            if (element.hasAttribute('data-note-math') && element.children.length) element.textContent = element.textContent;   // formulas hold plain text only
            if (tag === 'a') {
                element.setAttribute('rel', 'noopener noreferrer');
                if (/^https?:/i.test(element.getAttribute('href')||'')) element.setAttribute('target','_blank');
            }
        }
        const result = template.innerHTML;
        if(source.length<2*1024*1024){cache.set(source,result);cacheSize+=source.length+result.length;while(cache.size>8000||cacheSize>48*1024*1024){const key=cache.keys().next().value;cacheSize-=key.length+cache.get(key).length;cache.delete(key);}}
        return result;
    }
    function note(record) {
        const next = {...record, text: html(record.text)};
        for (const name of ['images', 'galleryImages', 'pastedImages', 'uploadedImages', 'imageUrls']) {
            if (Array.isArray(next[name])) next[name] = next[name].map(value => url(value, true)).filter(Boolean);
        }
        if (next.image) next.image = url(next.image, true);
        return next;
    }
    return {html, url, note};
})();

function sanitizeNoteHtml(value) { return noteSafeContent.html(value); }
function inlineJsArgument(value) { return escapeAttribute(JSON.stringify(String(value))); }

function normalizeSearchText(value = '') {
    return String(value).normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim();
}

function notePlainText(html = '') {
    const template = document.createElement('template');
    template.innerHTML = html;
    template.content.querySelectorAll('script,style,template').forEach(node => node.remove());
    template.content.querySelectorAll('br,hr').forEach(node => node.replaceWith(' '));
    template.content.querySelectorAll('p,div,li,tr,td,th,blockquote,h1,h2,h3,h4,h5,h6').forEach(node => node.append(' '));
    return (template.content.textContent || '').replace(/\s+/g, ' ').trim();
}

/* Source: 06-clipboard-content.js */
/* Clipboard HTML is a selection plus source-page layout, not a saved note.
   Use the clipboard's selected text for spacing and HTML for inline formatting. */
const noteClipboardContent=(()=>{
    const inlineTags=new Set('a b strong i em u s strike sub sup font mark code'.split(' '));
    const textStyles='color background-color font-family font-size font-weight font-style font-variant text-decoration text-decoration-line text-decoration-color vertical-align'.split(' ');
    const blockTags=new Set('p div h1 h2 h3 h4 h5 h6 blockquote li td th caption section article header footer'.split(' '));
    const structures='details,.note-fold,table,ol,ul,img,pre,hr,[data-note-table],[data-inline-image],[data-note-math]';
    const hiddenSelector='[hidden],[aria-hidden="true"],[data-selection-bookmark],.inline-image-controls,.inline-drop-marker,.inline-annotation-overlay,.annotation-badge,.note-table-controls,.table-drop-marker';
    const asciiSpace=/[\t\n\r\f ]+/g;
    function selectedHtml(raw){
        const doc=new DOMParser().parseFromString(String(raw||''),'text/html'),walker=doc.createTreeWalker(doc,NodeFilter.SHOW_COMMENT);let start=null,end=null,node;
        while(node=walker.nextNode()){if(/^\s*StartFragment\s*$/i.test(node.data))start=node;else if(start&&/^\s*EndFragment\s*$/i.test(node.data)){end=node;break;}}
        let root=doc.body;
        if(start&&end&&(start.compareDocumentPosition(end)&Node.DOCUMENT_POSITION_FOLLOWING)){
            const range=doc.createRange();range.setStartAfter(start);range.setEndBefore(end);let fragment=range.cloneContents(),parent=range.commonAncestorContainer;
            if(parent.nodeType!==Node.ELEMENT_NODE)parent=parent.parentElement;
            const cell=start.parentElement?.closest('td,th'),singleCell=cell&&end.parentElement?.closest('td,th')===cell;
            while(parent&&parent!==doc.body&&parent!==doc.documentElement){const wrapper=singleCell&&parent===cell?doc.createElement('span'):parent.cloneNode(false);if(singleCell&&parent===cell)for(const a of parent.attributes)wrapper.setAttribute(a.name,a.value);wrapper.append(fragment);fragment=wrapper;if(singleCell&&parent===cell)break;parent=parent.parentElement;}
            root=doc.createElement('div');root.append(fragment);
        }
        root.querySelectorAll(hiddenSelector).forEach(n=>n.remove());
        for(const element of root.querySelectorAll('[style]'))if(element.style.display==='none'||element.style.visibility==='hidden')element.remove();
        // A word marked by the site's search is not a highlight: keep only its text. (Also any <mark> whose
        // background was made see-through, which is how the search mark looks when copied.)
        root.querySelectorAll('.note-search-excerpt').forEach(n=>n.remove());
        for(const mark of root.querySelectorAll('mark'))if(mark.matches('[data-search-hit],[data-search-part],[data-search-group]')||/^(transparent|rgba\(0, 0, 0, 0\))$/.test(mark.style.backgroundColor))mark.replaceWith(...mark.childNodes);
        return root.innerHTML;
    }
    function formatChain(text,root){
        const chain=[];
        for(let parent=text.parentElement;parent&&parent!==root;parent=parent.parentElement){
            const tag=parent.localName,semantic=inlineTags.has(tag),copy=document.createElement(semantic?tag:'span');
            if(semantic)for(const a of parent.attributes)if(a.name!=='style'&&a.name!=='class')copy.setAttribute(a.name,a.value);
            if(parent.classList.contains('note-internal-link'))copy.className='note-internal-link';
            for(const name of ['dir','lang'])if(parent.hasAttribute(name))copy.setAttribute(name,parent.getAttribute(name));
            if(/^h[1-6]$/.test(tag)){copy.style.fontWeight='bold';copy.style.fontSize=[2,1.5,1.17,1,.83,.67][Number(tag[1])-1]+'em';}
            for(const key of textStyles){const v=parent.style.getPropertyValue(key);if(v)copy.style.setProperty(key,v);}
            if(semantic||copy.attributes.length)chain.unshift(copy);
        }
        return chain;
    }
    function addText(root,value){const lines=value.split('\n');for(let i=0;i<lines.length;i++){if(i)root.append(document.createElement('br'));if(lines[i])root.append(document.createTextNode(lines[i]));}}
    function selectedTextMarkup(root,plain){
        if(root.querySelector(structures)||root.textContent.replace(/\s/g,'')!==plain.replace(/\s/g,''))return null;
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT),nodes=[];let node;
        while(node=walker.nextNode())if(/\S/.test(node.data))nodes.push(node);
        if(!nodes.length){const output=document.createElement('div');addText(output,plain);return output.innerHTML;}
        const positions=[];for(let i=0;i<plain.length;i++)if(/\S/.test(plain[i]))positions.push(i);
        const runs=[];let used=0,cursor=0;
        for(const source of nodes){
            used+=source.data.replace(/\s/g,'').length;const end=positions[used-1]+1,chain=formatChain(source,root),key=chain.map(n=>n.outerHTML).join('|'),value=plain.slice(cursor,end);cursor=end;
            if(runs.at(-1)?.key===key)runs.at(-1).value+=value;else runs.push({key,chain,value});
        }
        runs.at(-1).value+=plain.slice(cursor);
        const output=document.createElement('div');
        for(const run of runs){let target=output;for(const prototype of run.chain){const next=prototype.cloneNode(false);target.append(next);target=next;}addText(target,run.value);}
        return output.innerHTML;
    }
    function compactStructures(root,plain=null){
        const preformatted=new WeakSet();
        for(const node of root.querySelectorAll('*'))if(['pre','code'].includes(node.localName)||/^pre/.test(node.style.whiteSpace))preformatted.add(node);
        // A rectangular TSV selection identifies actual spaces inside table cells.
        const tables=root.querySelectorAll('table');
        if(typeof plain==='string'&&tables.length===1){
            const rows=[...tables[0].rows],lines=plain.split('\n');if(lines.at(-1)===''&&lines.length===rows.length+1)lines.pop();const cells=lines.map(line=>line.split('\t'));
            if(rows.length===cells.length&&rows.every((row,i)=>row.cells.length===cells[i].length&&[...row.cells].every(c=>c.colSpan===1&&c.rowSpan===1)))for(let i=0;i<rows.length;i++)for(let j=0;j<rows[i].cells.length;j++){const cell=rows[i].cells[j],exact=selectedTextMarkup(cell,cells[i][j]);if(exact!==null){cell.innerHTML=exact;preformatted.add(cell);}}
        }
        const keepSpace=node=>{if(node.parentElement?.closest('[data-note-math]'))return true;for(let p=node.parentElement;p&&p!==root;p=p.parentElement)if(preformatted.has(p))return true;return false;};
        const atomic=node=>!!node.closest('img,table,[data-inline-image],[data-note-table],[data-note-math]');
        for(const node of root.querySelectorAll('*')){
            if(atomic(node))continue;
            for(const key of [...node.style]){if(key==='white-space'&&preformatted.has(node))continue;if(/^(?:margin|padding)(?:-|$)/.test(key)&&node.style.backgroundColor&&node.closest('details,.note-fold'))continue;if(/^(?:margin|padding)(?:-|$)/.test(key)||['width','height','min-width','min-height','max-width','max-height','text-indent','letter-spacing','word-spacing','line-height','white-space','float','clear'].includes(key))node.style.removeProperty(key);}
            if(node.localName==='p'){node.style.marginTop='0';node.style.marginBottom='0';}
        }
        const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let node;
        while(node=walker.nextNode())if(!keepSpace(node))node.data=node.data.replace(asciiSpace,' ');
        for(const block of [root,...root.querySelectorAll([...blockTags].join(','))]){
            const leaves=[],walker=document.createTreeWalker(block,NodeFilter.SHOW_TEXT);let n;
            while(n=walker.nextNode())if(!keepSpace(n))leaves.push(n);
            if(leaves.length){leaves[0].data=leaves[0].data.replace(/^[\t\r\n\f ]+/,'');leaves.at(-1).data=leaves.at(-1).data.replace(/[\t\r\n\f ]+$/,'');}
        }
        const comments=[],commentWalker=document.createTreeWalker(root,NodeFilter.SHOW_COMMENT);while(node=commentWalker.nextNode())comments.push(node);comments.forEach(n=>n.remove());
        return root.innerHTML;
    }
    function html(value,plain=null){
        const root=document.createElement('div');root.innerHTML=sanitizeNoteHtml(selectedHtml(value));
        if(typeof plain==='string'){plain=plain.replace(/\r\n?/g,'\n');const exact=selectedTextMarkup(root,plain);if(exact!==null)return exact;}
        return compactStructures(root,plain);
    }
    function text(value){const root=document.createElement('div');addText(root,String(value||'').replace(/\r\n?/g,'\n'));return root.innerHTML;}
    return {html,text};
})();

/* Source: 07-actions.js */
/* Buttons in the HTML name the function they run instead of carrying inline JavaScript:
 *   <button data-on-click="deleteNote" data-args='["123"]' data-stop>
 * Each element gets its own listener (not one shared page listener), so stopPropagation
 * and preventDefault behave exactly as the old inline onclick="..." did.
 *   data-on-<click|mousedown|input|change|keydown>  function name(s), space separated
 *   data-args   JSON array; "$event" is replaced by the event
 *   data-stop   event.stopPropagation()   data-prevent   event.preventDefault()
 *   data-key    only for this key (keydown) */
const noteActions = (() => {
    'use strict';
    const EVENTS = ['click', 'mousedown', 'input', 'change', 'keydown'];
    const bound = new WeakMap(), cache = new Map();
    const resolve = name => {
        if (!cache.has(name)) {
            // Function() runs in global scope, so it also finds top-level const/let objects.
            let fn = null, owner = null;
            try {
                const path = name.split('.');
                owner = path.length > 1 ? Function('return ' + path.slice(0, -1).join('.'))() : null;
                fn = path.length > 1 ? owner?.[path.at(-1)] : Function('return typeof ' + name + "==='function'?" + name + ':null')();
            } catch (_) {fn = null;}
            cache.set(name, fn ? {fn, owner} : null);
        }
        return cache.get(name);
    };
    function run(element, type, event) {
        const names = element.getAttribute('data-on-' + type);
        if (!names) return;
        const key = element.dataset.key;
        if (key && event.key !== key) return;
        if (element.hasAttribute('data-prevent')) event.preventDefault();
        if (element.hasAttribute('data-stop')) event.stopPropagation();
        let args = [];
        if (element.dataset.args) {
            try {args = JSON.parse(element.dataset.args).map(a => a === '$event' ? event : a);}
            catch (_) {console.error('動作參數格式不正確：', element.dataset.args); return;}
        }
        for (const name of names.trim().split(/\s+/)) {
            const target = resolve(name);
            if (!target) {console.error('找不到動作：', name); continue;}
            target.fn.apply(target.owner, args);
        }
    }
    function bind(element) {
        let done = bound.get(element);
        for (const type of EVENTS) {
            if (!element.hasAttribute('data-on-' + type) || done?.has(type)) continue;
            element.addEventListener(type, event => run(element, type, event));
            if (!done) {done = new Set(); bound.set(element, done);}
            done.add(type);
        }
    }
    const selector = EVENTS.map(type => '[data-on-' + type + ']').join(',');
    function scan(root) {
        if (root.nodeType !== 1) return;
        if (root.matches(selector)) bind(root);
        root.querySelectorAll(selector).forEach(bind);
    }
    scan(document.body);
    new MutationObserver(records => {
        for (const record of records) {
            if (record.type === 'attributes') bind(record.target);
            else record.addedNodes.forEach(scan);
        }
    }).observe(document.body, {childList: true, subtree: true, attributes: true, attributeFilter: EVENTS.map(type => 'data-on-' + type)});
    return {scan};
})();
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
        noteImageSearch.start();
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

    function showPreviewModeToast(message) {
        const toast = document.getElementById('preview-mode-toast');
        if (!toast) return;

        toast.textContent = message;
        toast.classList.add('active');

        if (previewToastTimer) clearTimeout(previewToastTimer);
        previewToastTimer = setTimeout(() => {
            toast.classList.remove('active');
        }, 1200);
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
           若上面另有表格、圖片或其他子視窗，則先不誤觸儲存。 */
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
        return `<button type="button" class="category-choice ${extraClass}" style="background:${escapeAttribute(categoryDisplayColor(category))};color:${categoryTextColor()}" ${attrs}>${escapeHtml(category.name)}</button>`;
    }

    function openCategoryOverviewModal() {
        const search = document.getElementById('category-overview-search');
        if (search) search.value = '';
        renderCategoryOverview();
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
            grid.innerHTML = categoryDefinitions.map(category => {
                const count = notesData.filter(note => getNoteCategoryIds(note).includes(category.id)).length;
                return `<button type="button" class="category-overview-card ${activeCategoryFilterId === category.id ? 'active' : ''}" data-category-id="${escapeAttribute(category.id)}" data-on-click="applyCategoryFilter" data-args="[${inlineJsArgument(category.id)}]">
                    <div class="category-card-color" style="background:${escapeAttribute(categoryDisplayColor(category))}"></div>
                    <div class="category-card-main">
                        <span class="category-card-abbr" style="background:${escapeAttribute(categoryDisplayColor(category))};color:${categoryTextColor()}">${escapeHtml(categoryDisplayAbbr(category))}</span>
                        <div>
                            <div class="category-card-name">${escapeHtml(category.name)}</div>
                            <div class="category-card-count">${count} 則筆記｜點擊直接篩選</div>
                        </div>
                    </div>
                </button>`;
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
            item.scrollIntoView({ behavior: 'smooth', block: 'center' });
            item.classList.remove('history-flash');
            void item.offsetWidth;
            item.classList.add('history-flash');
        });
    }

    function openImageViewer(src) {
        return noteImageViewer.open(src);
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


/* Source: 20-note-renderer.js */
    function optimizeRenderedImages(root) {
        root.querySelectorAll('img').forEach(image => {
            image.loading = 'lazy';
            image.decoding = 'async';
            image.draggable = false;
            if (!image.hasAttribute('alt')) image.alt = '筆記圖片';
        });
    }

    function setupNoteListInteractions() {
        const list = document.getElementById('note-list');
        if (!list || list.dataset.interactionsBound === '1') return;

        list.dataset.interactionsBound = '1';

        list.addEventListener('click', async event => {
            const internalLink = internalNoteLinkFromElement(event.target);

            if (internalLink) {
                event.preventDefault();
                event.stopPropagation();
                jumpToLinkedNote(internalLink.noteId);
                return;
            }

            const galleryFrame =
                event.target.closest('.note-image-frame[data-view-src]');

            if (galleryFrame) {
                event.preventDefault();
                event.stopPropagation();
                openImageViewer(()=>notePersistence.renderedImageSource(galleryFrame));
                return;
            }

            const inlineImage =
                event.target.closest('.note-text img.inline-note-image, .note-text .inline-note-image img, .note-text img[data-cloud-asset]');

            if (inlineImage) {
                event.preventDefault();
                event.stopPropagation();
                openImageViewer(()=>notePersistence.renderedImageSource(inlineImage));
            }
        });

        // Double click (or two quick taps) on a note = edit it, right at the words that were clicked.
        const editAt = (target, x, y) => {
            if (isPreviewMode) return false;

            if (
                target.closest(
                    '.inline-note-image, .note-image-frame, img, ' +
                    '.note-category-chip, .note-category-add, ' +
                    '.star-icon, .note-star-button, .note-memo-button, .btn-delete, .note-internal-link, ' +
                    'a, button'
                )
            ) {
                return false;
            }

            const noteItem = target.closest('.note-item[data-id]');
            if (!noteItem || target.closest('.note-text summary')) return false;   // title of a 摺疊區: opening and closing it quickly is not a double click
            openEditModal(noteItem.dataset.id, noteOpenAt.find(noteItem, x, y, target));
            return true;
        };
        list.addEventListener('mousedown', event => {if (event.detail > 1 && event.target.closest('.note-text summary')) event.preventDefault();});   // no word gets selected
        let tap = null, tappedAt = 0;   // phones: not every browser reports a double tap as a double click
        list.addEventListener('dblclick', event => {
            if (performance.now() - tappedAt < 900) {event.preventDefault(); event.stopPropagation(); return;}
            if (!editAt(event.target, event.clientX, event.clientY)) return;
            event.preventDefault();
            event.stopPropagation();
        });
        list.addEventListener('touchstart', event => {
            const t = event.touches[0];
            if (event.touches.length !== 1) {tap = null; return;}
            tap = {x: t.clientX, y: t.clientY, at: performance.now(), before: tap?.done && performance.now() - tap.at < 420 && Math.hypot(t.clientX - tap.x, t.clientY - tap.y) < 28};
        }, {passive: true});
        list.addEventListener('touchend', event => {
            const t = event.changedTouches[0], now = performance.now();
            if (!tap || event.touches.length || now - tap.at > 260 || Math.hypot(t.clientX - tap.x, t.clientY - tap.y) > 12) {tap = null; return;}
            if (tap.before) {
                tap = null; tappedAt = now;
                if (editAt(event.target, t.clientX, t.clientY)) {event.preventDefault(); getSelection()?.removeAllRanges();} else tappedAt = 0;
                return;
            }
            tap.done = true; tap.at = now;
        }, {passive: false});
        list.addEventListener('touchcancel', () => {tap = null;}, {passive: true});

        list.addEventListener(
            'error',
            event => {
                const image = event.target;
                if (!(image instanceof HTMLImageElement) || image.dataset.cloudAsset) return;

                const holder = image.closest(
                    '.note-image-frame, .inline-note-image'
                );
                holder?.classList.add('image-load-error');
                image.style.display = 'none';
            },
            true
        );
    }

    function renderNotes(dataToRender = notesData, options = {}) {
        dataToRender = noteBrowse.select(dataToRender);
        const list = document.getElementById('note-list');
        list.dataset.readerStablePage = dataToRender.length <= 20 ? '1' : '0';
        const update = noteSearchViewport.begin(list, dataToRender, options);
        if (update.unchanged) { notePersistence.prepareRenderedImages(list); noteImageSearch.markImages(list); noteSearchNavigation.decorate(list,{preserveViewport:options.background}); return; }
        if (!update.background) notePersistence.resetRenderedImages();
        const noteIndexMap = new Map(
            notesData.map((note, index) => [note.id, index])
        );

        dataToRender.forEach(note => {
            const absoluteIndex = noteIndexMap.get(note.id) ?? 0;
            if (noteSearchViewport.reuse(update, note)) return;
            const item = document.createElement('li');

            item.className = 'note-item';
            item.dataset.id = note.id;
            item.id = `note-${note.id}`;

            const imageSources =
                Array.isArray(note.images) && note.images.length
                    ? note.images
                    : (note.image ? [note.image] : []);

            const imagesHtml = imageSources.length
                ? `<div class="note-images-container">${
                    imageSources.map((source, index) => `
                        <div
                            class="note-image-frame"
                            data-view-src="${escapeAttribute(source)}"
                            title="點一下放大"
                        >
                            <img
                                src="${escapeAttribute(source)}"
                                loading="lazy"
                                decoding="async"
                                alt="筆記圖片 ${index + 1}"
                            >
                        </div>
                    `).join('')
                }</div>`
                : '';

            const starClass =
                note.starred ? 'fa-solid star-active' : 'fa-regular';

            const noteCategories = getNoteCategoryIds(note)
                .map(id => getCategoryById(id))
                .filter(Boolean);

            const categoryRailHtml = noteCategories
                .map(category => `
                    <button
                        type="button"
                        class="note-category-chip"
                        title="${escapeAttribute(category.name)}｜點擊只顯示此分類"
                        aria-label="${escapeAttribute(category.name)}"
                        data-on-click="applyCategoryFilter" data-args="[${inlineJsArgument(category.id)}]" data-stop
                    >${escapeHtml(categoryDisplayAbbr(category))}</button>
                `)
                .join('');

            item.innerHTML = `
                <div class="note-number-container">
                    <div class="note-star-number-row">
                        <button type="button" class="note-star-button" data-note-star="${escapeAttribute(note.id)}" aria-label="${note.starred?'取消最愛':'加入最愛'}" aria-pressed="${!!note.starred}" data-on-click="toggleStar" data-args="[${inlineJsArgument(note.id)}]">
                            <svg viewBox="0 0 24 24" fill="${note.starred?'currentColor':'none'}" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m12 3 2.8 5.7 6.3.9-4.5 4.4 1.1 6.2-5.7-3-5.7 3 1.1-6.2-4.5-4.4 6.3-.9L12 3Z"/></svg>
                        </button>
                        <div class="note-number">${absoluteIndex + 1}.</div>
                    </div>
                    ${noteMemo.buttonHtml(note.id)}
                    <div class="note-category-stack">${categoryRailHtml}</div>
                    <button
                        type="button"
                        class="note-category-add"
                        data-on-click="openNoteCategoryModal" data-args="[${inlineJsArgument(note.id)}]" data-stop
                        title="${noteCategories.length ? '修改分類' : '新增分類'}"
                        aria-label="${noteCategories.length ? '修改分類' : '新增分類'}"
                    >
                        <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M3 3h7l10 10-7 7L3 10Z"/><circle cx="7" cy="7" r="1"/></svg>
                    </button>
                </div>

                <div class="note-content-area">
                    ${
                        note.title
                            ? `<div class="note-title-display">${escapeHtml(note.title)}</div>`
                            : ''
                    }
                    ${
                        note.text
                            ? `<div class="note-text" id="text-${escapeAttribute(note.id)}">${sanitizeNoteHtml(note.text)}</div>`
                            : `<div class="note-text" id="text-${escapeAttribute(note.id)}" style="display:none;"></div>`
                    }
                    ${imagesHtml}
                    ${randomDrawState.active && randomDrawState.selectedIds.some(id => String(id) === String(note.id)) ? noteDrawLog.markBarHtml(note.id) : ''}
                </div>

                <div class="note-actions">
                    <button
                        class="btn-delete"
                        data-on-click="deleteNote" data-args="[${inlineJsArgument(note.id)}]" data-stop
                        title="移到垃圾桶（30 天內可還原）"
                        aria-label="將這則筆記移到垃圾桶"
                    >
                        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 6h16M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7"/></svg>
                    </button>
                </div>
            `;

            notePersistence.prepareRenderedImages(item);
            noteSearchViewport.add(update, note, item);
        });

        noteSearchViewport.commit(update);
        optimizeRenderedImages(list);
        notePersistence.prepareRenderedImages(list);
        noteImageSearch.markImages(list);
        // 文字裡寫成 $$…$$ 的公式在畫面上直接排版（只影響顯示，不改存檔）；要在搜尋標示之前做。
        if (typeof noteMath !== 'undefined') list.querySelectorAll('.note-text').forEach(text => noteMath.convertDelimiters(text));
        noteSearchNavigation.decorate(list,{preserveViewport:options.background});
        window.noteStickiesDecorate?.(list);
    }

    function openGalleryImageViewer(index) {
        if (Date.now() < suppressGalleryImageClickUntil) return;
        const source = currentPastedImages[index];
        if (source) openImageViewer(source);
    }

    function renderPreviewGrid() {
        const grid = document.getElementById('preview-grid');
        const manager = document.getElementById(
            'legacy-gallery-manager'
        );
        const count = document.getElementById(
            'legacy-gallery-count'
        );

        if (!grid) return;

        if (count) count.textContent = currentPastedImages.length;

        if (manager) {
            manager.classList.toggle(
                'hidden',
                currentPastedImages.length === 0
            );
        }

        const fragment = document.createDocumentFragment();

        currentPastedImages.forEach((imageSource, index) => {
            const item = document.createElement('div');

            item.className = 'preview-item';
            item.dataset.index = String(index);
            item.innerHTML = `
                <button
                    type="button"
                    class="preview-drag-handle"
                    title="拖曳排序"
                >
                    <i class="fas fa-grip-vertical"></i>
                </button>

                <div
                    class="preview-image-box"
                    data-on-click="openGalleryImageViewer" data-args="[${index}]"
                    title="點一下放大；按住圖片可拖曳排序"
                >
                    <img
                        src="${escapeAttribute(imageSource)}"
                        loading="lazy"
                        decoding="async"
                        draggable="false"
                        alt="待儲存圖片 ${index + 1}"
                    >
                </div>

                <div class="preview-order">
                    第 ${index + 1} 張｜按住圖片拖曳排序
                </div>

                <div class="preview-actions">
                    <button type="button" class="btn-preview-edit" data-on-click="noteImageEditor.open" data-args="[{&quot;gallery&quot;:${index}}]">編輯／標記</button>
                    <button
                        type="button"
                        class="btn-preview-insert"
                        data-on-click="moveGalleryImageInline" data-args="[${index}]"
                    >
                        <i class="fas fa-arrow-up"></i> 移入文字
                    </button>

                    <button
                        type="button"
                        class="btn-preview-remove"
                        data-on-click="removeSingleImage" data-args="[${index}]"
                    >
                        <i class="fas fa-trash"></i> 移除
                    </button>
                </div>
            `;

            fragment.appendChild(item);
        });

        grid.replaceChildren(fragment);
        noteInstantEditor.prepareGallery();
    }

    window.removeSingleImage = function(index) {
        currentPastedImages.splice(index, 1);
        renderPreviewGrid();
    };

    window.moveGalleryImageInline = function(index) {
        const source = currentPastedImages[index];
        if (!source) return;

        currentPastedImages.splice(index, 1);
        renderPreviewGrid();
        const insertionRange = savedEditorRange?.cloneRange();
        if (insertionRange) insertionRange.collapse(false);
        insertInlineImage(source, insertionRange, currentGalleryImageEdits[noteImageEditor.galleryKey(source)]);
    };

    let noteOpenRequest = 0;
    function openAddModal() {
        noteOpenRequest++;
        editorSelectionRevision++;
        finishEditorColorChord();
        endEditorColorMemoryManagement();
        clearInlineImageSelection();
        if (previewModeBlocksEditing()) return;
        clearTableCellSelection();
        savedEditorFocusHost = null;
        editingNoteId = null;
        document.getElementById('note-title-input').value = '';
        document.getElementById('modal-text').innerHTML = ''; currentPastedImages = [];
        currentGalleryImageEdits = {};
        pendingCategoryIds = [];
        savedEditorRange = null;
        renderNoteCategoryPicker();
        renderPreviewGrid(); document.getElementById('noteModal').classList.add('active');
        prepareInlineImagesInEditor();
        prepareNoteTablesInEditor();
        document.getElementById('modal-text').focus();
        rememberEditorSelection();
        prepareArrowNoteLists();
        notePersistence.begin();
    }


/* Source: 30-rich-editor.js */
    // `spot` (from noteOpenAt.find) = the words that were double-clicked: the editor opens right there.
    async function openEditModal(id, spot = null) {
        if (previewModeBlocksEditing()) return;
        const openRequest=++noteOpenRequest;
        let expanded;
        try {
            let settled=false;
            for(let attempt=0;attempt<3;attempt++){
                if(openRequest!==noteOpenRequest||isPreviewMode)return;
                const source=resolveLinkedNote(id);if(!source)return;
                expanded=await notePersistence.prepareNoteForEditing(source);
                if(resolveLinkedNote(id)===source){settled=true;break;}
            }
            if(!settled){showPreviewModeToast('這篇筆記剛收到雲端更新，請重新開啟以編輯最新內容。');return;}
        } catch (error) {showPreviewModeToast('這篇筆記的圖片尚未完整讀取，請稍後重試；原內容仍保留。');return;}
        if(openRequest!==noteOpenRequest||isPreviewMode)return;
        editorSelectionRevision++;
        finishEditorColorChord();
        endEditorColorMemoryManagement();
        clearInlineImageSelection();
        if (previewModeBlocksEditing()) return;
        clearTableCellSelection();
        savedEditorFocusHost = null;
        if(!resolveLinkedNote(id))return;
        const note = expanded;
        editingNoteId = note.id;
        document.getElementById('note-title-input').value = note.title || '';
        document.getElementById('modal-text').innerHTML = sanitizeNoteHtml(note.text); 
        noteMath.convertDelimiters(document.getElementById('modal-text'));   // 舊筆記裡的 $$…$$ 變成公式
        currentPastedImages = collectLegacyGalleryImages(note);
        currentGalleryImageEdits = { ...(note.galleryImageEdits || {}) };
        // 編輯視窗雖然不顯示分類欄，但仍保留原本分類，
        // 儲存文字或圖片時不會把既有分類清掉。
        pendingCategoryIds = [...getNoteCategoryIds(note)];
        savedEditorRange = null;
        renderNoteCategoryPicker();
        renderPreviewGrid(); document.getElementById('noteModal').classList.add('active');
        prepareInlineImagesInEditor();
        prepareNoteTablesInEditor(); noteFolds.matchReading(note.id);
        document.getElementById('modal-text').scrollTop = 0;
        document.getElementById('modal-text').focus({preventScroll: true});
        prepareArrowNoteLists();
        noteEditorLayout.matchReading(); noteEditorLayout.fit();
        if (spot) noteOpenAt.place(spot);
        rememberEditorSelection();
        notePersistence.begin();
    }

    function closeModal() {
        noteOpenRequest++;
        editorSelectionRevision++;
        finishEditorColorChord();
        endEditorColorMemoryManagement();
        if (noteImageEditor.isOpen()) { noteImageEditor.close(); return; }
        notePersistence.closing();
        clearInlineImageSelection();
        resetInlineImageDrag();

        const noteModal = document.getElementById('noteModal');
        const activeElement = document.activeElement;

        if (
            activeElement &&
            noteModal?.contains(activeElement) &&
            typeof activeElement.blur === 'function'
        ) {
            activeElement.blur();
        }

        noteModal.classList.remove('active');
    }

    function readImageFile(file) {
        return new Promise((resolve, reject) => {
            if (!file || !file.type.startsWith('image/')) return reject(new Error('不是圖片檔案'));
            const reader = new FileReader();
            reader.onload = event => resolve(event.target.result);
            reader.onerror = () => reject(reader.error || new Error('圖片讀取失敗'));
            reader.readAsDataURL(file); // 保留原圖，不另外轉成 JPEG 或壓縮
        });
    }

    async function addImageFile(file) {
        try {
            currentPastedImages.push(await readImageFile(file));
            renderPreviewGrid();
        } catch (error) { console.warn(error); }
    }

    function addRemoteImageSource(src) {
        if (!src) return false;
        const cleanSrc = src.trim();
        const isUsable = cleanSrc.startsWith('data:image/') || /^https?:\/\//i.test(cleanSrc);
        if (!isUsable || currentPastedImages.includes(cleanSrc)) return false;
        currentPastedImages.push(cleanSrc);
        renderPreviewGrid();
        return true;
    }

    /* Google Images wraps results in links such as /imgres?imgurl=<full image>; prefer the full image
       and keep the thumbnail as a fallback. */
    function fullImageFromLink(href) {
        try {
            const u = new URL(href, 'https://www.google.com/');
            const full = u.searchParams.get('imgurl') || u.searchParams.get('mediaurl');
            return full && /^https?:\/\//i.test(full) ? full : '';
        } catch (_) {return '';}
    }
    function extractImageSources(dataTransfer) {
        const sources = [];
        const html = dataTransfer.getData('text/html');
        const uri = dataTransfer.getData('text/uri-list');
        const uriFull = (uri || '').split(/\r?\n/).map(fullImageFromLink).find(Boolean) || '';
        if (html) {
            const doc = new DOMParser().parseFromString(html, 'text/html');
            doc.querySelectorAll('img').forEach(img => {
                let src=img.getAttribute('data-original')||img.getAttribute('data-src')||img.getAttribute('src');if(!src)return;
                if(src.startsWith('//'))src='https:'+src;
                const full=fullImageFromLink(img.closest('a')?.getAttribute('href')||'')||(doc.images.length===1?uriFull:'');
                if(full&&full!==src){noteExternalImages.setFallback(full,src);sources.push(full);}else sources.push(src);
            });
        }
        if(sources.length)return [...new Set(sources)];
        if (uri) sources.push(...uri.split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => fullImageFromLink(line) || line));
        const plain = dataTransfer.getData('text/plain');
        if (plain && (/^data:image\//i.test(plain.trim()) || /^https?:\/\//i.test(plain.trim()))) sources.push(plain.trim());
        return [...new Set(sources)];
    }

    async function importToGallery(dataTransfer) {
        let imported = false;const request=noteOpenRequest;
        const files = Array.from(dataTransfer.files || []).filter(file => file.type.startsWith('image/'));
        for (const file of files) {
            try {
                currentPastedImages.push(await readImageFile(file));
                imported = true;
            } catch (error) { console.warn(error); }
        }
        if (!files.length) {
            for(const src of extractImageSources(dataTransfer)){
                const clean = src.trim();
                if ((clean.startsWith('data:image/') || /^https?:\/\//i.test(clean)) && !currentPastedImages.includes(clean)) {
                    const original=await noteExternalImages.prepareInsert(clean);if(request!==noteOpenRequest)return imported;
                    if(!currentPastedImages.includes(original)){currentPastedImages.push(original);imported=true;}
                }
            }
        }
        if (imported) renderPreviewGrid();
        return imported;
    }


    function createEditableCell(tagName, content = '', contentIsHtml = false) {
        const cell = document.createElement(tagName);
        cell.contentEditable = 'true';
        cell.innerHTML = content
            ? (contentIsHtml ? content : escapeHtml(content))
            : '<br>';
        return cell;
    }

    function createNoteTableElement(rows, cols, useHeader = true) {
        const wrapper = document.createElement('div');
        wrapper.className = 'note-table-block';
        wrapper.dataset.noteTable = '1';
        wrapper.contentEditable = 'false';

        const scroll = document.createElement('div');
        scroll.className = 'note-table-scroll';

        const table = document.createElement('table');
        const tbody = document.createElement('tbody');

        for (let rowIndex = 0; rowIndex < rows; rowIndex++) {
            const row = document.createElement('tr');
            const isHeader = useHeader && rowIndex === 0;

            for (let colIndex = 0; colIndex < cols; colIndex++) {
                const label = isHeader ? `欄位 ${colIndex + 1}` : '';
                row.appendChild(createEditableCell(isHeader ? 'th' : 'td', label));
            }

            tbody.appendChild(row);
        }

        table.appendChild(tbody);
        scroll.appendChild(table);
        wrapper.appendChild(scroll);
        bindNoteTableElement(wrapper);
        return wrapper;
    }

    function openTableCreateModal() {
        rememberEditorSelection();
        document.getElementById('tableCreateModal').classList.add('active');
        document.getElementById('table-create-rows').focus();
        document.getElementById('table-create-rows').select();
    }

    function closeTableCreateModal() {
        document.getElementById('tableCreateModal').classList.remove('active');
    }

    function createTableFromModal() {
        const rows = Math.max(1, Math.min(50, Number(document.getElementById('table-create-rows').value) || 3));
        const cols = Math.max(1, Math.min(20, Number(document.getElementById('table-create-cols').value) || 4));
        const useHeader = document.getElementById('table-create-header').checked;
        const tableBlock = createNoteTableElement(rows, cols, useHeader);

        insertTableAtEditorRange(tableBlock, savedEditorRange);
        closeTableCreateModal();

        requestAnimationFrame(() => {
            const firstCell = tableBlock.querySelector('th, td');
            setTableActiveCell(firstCell);
            firstCell?.focus();
        });
    }

    function insertTableAtEditorRange(tableBlock, range = savedEditorRange) {
        const editor = document.getElementById('modal-text');
        let targetRange = range && editor.contains(range.commonAncestorContainer)
            ? range.cloneRange()
            : null;

        if (!targetRange) {
            targetRange = document.createRange();
            targetRange.selectNodeContents(editor);
            targetRange.collapse(false);
        }

        targetRange.collapse(false);
        // On an empty line the table takes that line (no blank line left above it).
        let line = targetRange.startContainer;
        while (line && line !== editor && line.parentElement !== editor) line = line.parentElement;
        const emptyLine = line && line !== editor && line.nodeType === 1 && /^(DIV|P)$/.test(line.tagName) && !line.textContent.replace(/[\s\u200B]/g, '') && !line.querySelector('img,[data-note-table],[data-note-math],hr,ul,ol');
        if (emptyLine) line.replaceWith(tableBlock); else targetRange.insertNode(tableBlock);

        const spacer = document.createElement('div');
        spacer.innerHTML = '<br>';
        tableBlock.after(spacer);

        const caret = document.createRange();
        caret.selectNodeContents(spacer);
        caret.collapse(true);

        const selection = window.getSelection();
        editor.focus();
        selection.removeAllRanges();
        selection.addRange(caret);
        savedEditorRange = caret.cloneRange();
    }

    function prepareNoteTablesInEditor() {
        const editor = document.getElementById('modal-text');
        noteFolds.prepare();   // 摺疊區 first: tables inside them are moved along

        editor.querySelectorAll('[data-note-table="1"]').forEach(wrapper => {
            wrapper.classList.add('note-table-block');
            wrapper.classList.remove('controls-open', 'controls-below');   // (v55 and older)
            wrapper.contentEditable = 'false';

            // The tools are in one shared bar now (33-object-tools.js).
            wrapper.querySelectorAll('.note-table-controls').forEach(old => old.remove());

            // 舊版本曾加入表格小標題；新版進入編輯時會自動移除。
            wrapper.querySelectorAll('[data-table-caption="1"], .note-table-caption')
                .forEach(caption => caption.remove());

            const table = wrapper.querySelector('table');
            if (table) noteTableWidths.check(table);

            wrapper.querySelectorAll('th, td').forEach(cell => {
                cell.contentEditable = 'true';
                if (!cell.innerHTML.trim()) cell.innerHTML = '<br>';
            });

            bindNoteTableElement(wrapper);
        });
    }

    function clearTableCellSelection(keepActive = false) {
        const wrapper = tableSelectionState.wrapper;

        if (wrapper) {
            wrapper.querySelectorAll('.table-cell-selected, .table-cell-anchor')
                .forEach(cell => cell.classList.remove('table-cell-selected', 'table-cell-anchor'));

            if (!keepActive) {
                wrapper.querySelectorAll('.table-active-cell')
                    .forEach(cell => cell.classList.remove('table-active-cell'));
            }
        }

        tableSelectionState.wrapper = null;
        tableSelectionState.anchorCell = null;
        tableSelectionState.focusCell = null;
        tableSelectionState.cells = [];
        tableSelectionState.dragging = false;
        tableSelectionState.caretInside = false;
    }

    function setTableActiveCell(cell) {
        if (!cell) return;
        const wrapper = cell.closest('[data-note-table="1"]');
        if (!wrapper) return;

        wrapper.querySelectorAll('.table-active-cell')
            .forEach(item => item.classList.remove('table-active-cell'));

        cell.classList.add('table-active-cell');
        tableSelectionState.wrapper = wrapper;
        tableSelectionState.focusCell = cell;

        if (!tableSelectionState.anchorCell || !wrapper.contains(tableSelectionState.anchorCell)) {
            tableSelectionState.anchorCell = cell;
        }
    }

    function selectTableCellRange(wrapper, anchorCell, focusCell) {
        if (!wrapper || !anchorCell || !focusCell) return;

        clearTableCellSelection(false);

        const table = wrapper.querySelector('table'), grid = tableGrid(table);
        const from = grid.pos.get(anchorCell), to = grid.pos.get(focusCell);
        if (!from || !to) return;
        // The rectangle grows until no merged cell sticks out of it.
        const box = {top: Math.min(from.row, to.row), bottom: Math.max(from.row + from.rows, to.row + to.rows), left: Math.min(from.col, to.col), right: Math.max(from.col + from.cols, to.col + to.cols)};
        const cells = [];
        for (let grown = true; grown;) {
            grown = false; cells.length = 0;
            for (const [cell, p] of grid.pos) {
                if (p.row >= box.bottom || p.row + p.rows <= box.top || p.col >= box.right || p.col + p.cols <= box.left) continue;
                cells.push(cell);
                if (p.row < box.top || p.col < box.left || p.row + p.rows > box.bottom || p.col + p.cols > box.right) {
                    box.top = Math.min(box.top, p.row); box.left = Math.min(box.left, p.col); box.bottom = Math.max(box.bottom, p.row + p.rows); box.right = Math.max(box.right, p.col + p.cols);
                    grown = true;
                }
            }
        }
        cells.forEach(cell => cell.classList.add('table-cell-selected'));

        anchorCell.classList.add('table-cell-anchor');
        focusCell.classList.add('table-active-cell');

        tableSelectionState.wrapper = wrapper;
        tableSelectionState.anchorCell = anchorCell;
        tableSelectionState.focusCell = focusCell;
        tableSelectionState.cells = cells;
        tableSelectionState.caretInside = wrapper.contains(getSelection()?.anchorNode || null);
    }

    function getSelectedTableCells() {
        return tableSelectionState.cells.filter(cell => cell?.isConnected);
    }

    function getBulkFormatTableCells() {
        const cells = getSelectedTableCells();
        if (cells.length > 1) return cells;

        const wrapper = tableSelectionState.wrapper;
        if (cells.length === 1 && wrapper?.classList.contains('cell-selection-mode')) {
            return cells;
        }

        return [];
    }

    function getTableReferenceCell(wrapper) {
        if (!wrapper) return null;

        const focused = document.activeElement?.closest?.('th, td');
        if (focused && wrapper.contains(focused)) return focused;

        if (tableSelectionState.wrapper === wrapper && tableSelectionState.focusCell?.isConnected) {
            return tableSelectionState.focusCell;
        }

        return wrapper.querySelector('.table-active-cell, .table-cell-selected, th, td');
    }

    function selectCellContents(cell) {
        if (!cell) return null;

        try {
            cell.focus({ preventScroll: true });
        } catch (error) {
            cell.focus();
        }

        const range = document.createRange();
        range.selectNodeContents(cell);

        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);

        savedEditorRange = range.cloneRange();
        savedEditorFocusHost = cell;
        return range;
    }

    function applyCommandToTableCells(cells, command, value = null) {
        if (!cells.length) return false;

        cells.forEach(cell => {
            selectCellContents(cell);
            document.execCommand(command, false, value);
        });

        tableSelectionState.cells.forEach(cell => cell.classList.add('table-cell-selected'));
        tableSelectionState.anchorCell?.classList.add('table-cell-anchor');
        tableSelectionState.focusCell?.classList.add('table-active-cell');
        return true;
    }

    function applyEditorCommand(command, value = null) {
        const bulkCells = getBulkFormatTableCells();

        if (bulkCells.length) {
            applyCommandToTableCells(bulkCells, command, value);
            return;
        }

        restoreEditorSelection();
        document.execCommand(command, false, value);
        rememberEditorSelection();
    }

    function getFirstSelectedCellFontSize(cells) {
        if (!cells.length) return 3;
        selectCellContents(cells[0]);
        const size = parseInt(document.queryCommandValue('fontSize'), 10);
        return Number.isFinite(size) && size >= 1 && size <= 7 ? size : 3;
    }

    function handleNoteTableAction(wrapper, action) {
        const table = wrapper.querySelector('table');
        if (!table?.rows.length) return;

        if (action === 'select-mode') {
            const enabled = wrapper.classList.toggle('cell-selection-mode');

            if (enabled) {
                const reference = getTableReferenceCell(wrapper) || table.rows[0].cells[0];
                selectTableCellRange(wrapper, reference, reference);
            } else {
                clearTableCellSelection(true);
                const reference = getTableReferenceCell(wrapper) || table.rows[0].cells[0];
                setTableActiveCell(reference);
            }
            noteObjectTools.soon();
            return;
        }

        const reference = getTableReferenceCell(wrapper) || table.rows[0].cells[0];
        const place = tableGrid(table).pos.get(reference);
        const rowIndex = place.row, colIndex = place.col;
        const go = (row, col) => {
            const grid = tableGrid(table), target = grid.at[Math.min(row, grid.rows - 1)]?.[Math.min(col, grid.cols - 1)] || table.querySelector('th, td');
            clearTableCellSelection(); setTableActiveCell(target); target?.focus();
        };

        if (action === 'row-above') {insertTableRow(wrapper, rowIndex); go(rowIndex, colIndex);}
        if (action === 'row-below') {const at = rowIndex + place.rows; insertTableRow(wrapper, at); go(at, colIndex);}
        if (action === 'delete-row') {
            if (table.rows.length <= 1) return alert('表格至少需要保留一列。');
            deleteTableRow(table, rowIndex); go(rowIndex, colIndex);
        }
        if (action === 'col-left') {insertTableColumn(wrapper, colIndex); go(rowIndex, colIndex);}
        if (action === 'col-right') {const at = colIndex + place.cols; insertTableColumn(wrapper, at); go(rowIndex, at);}
        if (action === 'delete-col') {
            if (tableGrid(table).cols <= 1) return alert('表格至少需要保留一欄。');
            deleteTableColumn(table, colIndex); go(rowIndex, colIndex);
        }

        if (action === 'merge-cells') {
            const selected = getSelectedTableCells();
            if (selected.length < 2) {
                if (!wrapper.classList.contains('cell-selection-mode')) handleNoteTableAction(wrapper, 'select-mode');
                showPreviewModeToast(matchMedia('(pointer: coarse)').matches ? '點第一格，再點最後一格，然後再按一次「合併」' : '按住滑鼠拖過要合併的格子，然後再按一次「合併」');
                return;
            }
            const merged = mergeTableCells(selected);
            if (wrapper.classList.contains('cell-selection-mode')) handleNoteTableAction(wrapper, 'select-mode');
            clearTableCellSelection(); setTableActiveCell(merged); merged.focus();
        }

        if (action === 'split-cell') {
            if (place.rows * place.cols < 2) {showPreviewModeToast('這一格沒有合併過；先點要拆開的那一格'); return;}
            splitTableCell(reference); go(rowIndex, colIndex);
        }

        if (action === 'toggle-header') {
            const firstRow = table.rows[0];
            const currentlyHeader = Array.from(firstRow.cells).every(cell => cell.tagName === 'TH');

            Array.from(firstRow.cells).forEach(oldCell => {
                const replacement = document.createElement(currentlyHeader ? 'td' : 'th');
                for (const attribute of oldCell.attributes) if (attribute.name !== 'class') replacement.setAttribute(attribute.name, attribute.value);
                replacement.contentEditable = 'true';
                replacement.innerHTML = oldCell.innerHTML || '<br>';
                oldCell.replaceWith(replacement);
            });

            clearTableCellSelection();
            setTableActiveCell(tableGrid(table).at[0][Math.min(colIndex, tableGrid(table).cols - 1)]);
        }

        if (action === 'delete-table') {
            if (confirm('確定要刪除整張表格嗎？')) {
                clearTableCellSelection();
                wrapper.remove();
            }
        }

        rememberEditorSelection();
    }

    function handleTableCellTab(event, cell) {
        const table = cell.closest('table');
        const cells = Array.from(table.querySelectorAll('th, td'));
        const currentIndex = cells.indexOf(cell);
        if (currentIndex === -1) return false;

        event.preventDefault();

        let targetIndex = event.shiftKey ? currentIndex - 1 : currentIndex + 1;

        if (!event.shiftKey && targetIndex >= cells.length) {
            const wrapper = table.closest('[data-note-table="1"]');
            const newRow = insertTableRow(wrapper, table.rows.length);
            const target = newRow.cells[0];
            setTableActiveCell(target);
            target.focus();
            return true;
        }

        if (targetIndex >= 0 && targetIndex < cells.length) {
            const target = cells[targetIndex];
            clearTableCellSelection();
            setTableActiveCell(target);
            target.focus();
        }

        return true;
    }

    function removeTableDropMarker() {
        tableDropMarker?.remove();
        tableDropMarker = null;
    }

    function placeTableDropMarker(range) {
        removeTableDropMarker();
        const editor = document.getElementById('modal-text');
        if (!range || !editor.contains(range.commonAncestorContainer)) return;

        tableDropMarker = document.createElement('div');
        tableDropMarker.className = 'table-drop-marker';
        tableDropMarker.contentEditable = 'false';
        range.insertNode(tableDropMarker);
    }

    function tableSelectionBounds(cells) {
        if (!cells.length) return null;

        const grid = tableGrid(cells[0].closest('table')), places = cells.map(cell => grid.pos.get(cell)).filter(Boolean);
        if (!places.length) return null;
        return {
            minRow: Math.min(...places.map(p => p.row)),
            maxRow: Math.max(...places.map(p => p.row + p.rows - 1)),
            minCol: Math.min(...places.map(p => p.col)),
            maxCol: Math.max(...places.map(p => p.col + p.cols - 1))
        };
    }

    function selectedTableMatrix(cells) {
        const table = cells[0]?.closest('[data-note-table="1"]')?.querySelector('table');
        const bounds = tableSelectionBounds(cells);
        if (!table || !bounds) return [];

        const grid = tableGrid(table), matrix = [];
        for (let r = bounds.minRow; r <= bounds.maxRow; r++) {
            const line = [];
            for (let c = bounds.minCol; c <= bounds.maxCol; c++) {
                // A merged cell counts once, at its first place; the places it covers stay empty.
                const cell = grid.at[r][c], p = cell && grid.pos.get(cell), own = p && p.row === r && p.col === c;
                line.push(own ? {text: cell.innerText || '', html: cell.innerHTML || '', rows: p.rows, cols: p.cols} : {text: '', html: '', covered: !!cell});
            }
            matrix.push(line);
        }
        return matrix;
    }

    function selectedMatrixAsTsv(matrix) {
        return matrix
            .map(row => row.map(cell => String(cell.text || '').replace(/\t/g, ' ')).join('\t'))
            .join('\n');
    }

    function selectedMatrixAsHtml(matrix) {
        return `<table>${matrix.map(row =>
            `<tr>${row.filter(cell => !cell.covered).map(cell => `<td${cell.rows > 1 ? ` rowspan="${cell.rows}"` : ''}${cell.cols > 1 ? ` colspan="${cell.cols}"` : ''}>${cell.html || ''}</td>`).join('')}</tr>`
        ).join('')}</table>`;
    }

    function clearSelectedTableCellContents() {
        const cells = getSelectedTableCells();
        if (!cells.length) return false;

        cells.forEach(cell => {
            cell.innerHTML = '<br>';
        });
        return true;
    }

    function sanitizePastedCellHtml(rawHtml,plainText=null) { return noteClipboardContent.html(rawHtml,plainText); }

    function clipboardHtmlTableMatrix(html,plainText=null) {
        if (!html) return null;
        const documentFragment = new DOMParser().parseFromString(sanitizePastedCellHtml(html,plainText), 'text/html');
        const table = documentFragment.querySelector('table');
        if (!table) return null;
        const plainRows=typeof plainText==='string'?plainText.replace(/\r\n?/g,'\n').split('\n').map(line=>line.split('\t')):[];if(plainRows.length===table.rows.length+1&&plainRows.at(-1).length===1&&plainRows.at(-1)[0]==='')plainRows.pop();
        const hasCellText=table.rows.length===plainRows.length&&[...table.rows].every((row,i)=>row.cells.length===plainRows[i].length&&[...row.cells].every((c,j)=>c.colSpan===1&&c.rowSpan===1&&c.textContent.replace(/\s/g,'')===plainRows[i][j].replace(/\s/g,'')));

        const grid = tableGrid(table);
        const rows = grid.at.map((line,i) => Array.from({length:grid.cols},(_,j) => {
            const cell=line[j],p=cell&&grid.pos.get(cell);
            if(!cell||p.row!==i||p.col!==j)return {text:'',html:''};   // covered by a merged cell
            return {
                text: hasCellText?plainRows[i][j]:cell.innerText || cell.textContent || '',
                html: sanitizePastedCellHtml(cell.innerHTML,hasCellText?plainRows[i][j]:null)
            };
        })).filter(row => row.length);

        return rows.length ? rows : null;
    }

    function clipboardTextTableMatrix(plainText) {
        const textValue = String(plainText || '').replace(/\r/g, '');
        if (!textValue.trim()) return null;

        if (textValue.includes('\t')) {
            return textValue.split('\n').map(line =>
                line.split('\t').map(value => ({
                    text: value,
                    html: escapeHtml(value).replace(/\n/g, '<br>')
                }))
            );
        }

        const lines = textValue.split('\n').map(line => line.trim()).filter(Boolean);
        const looksLikeMarkdownTable = lines.length >= 2 &&
            lines.filter(line => line.includes('|')).length >= 2;

        if (!looksLikeMarkdownTable) return null;

        const parsed = lines.map(line => {
            const clean = line.replace(/^\|/, '').replace(/\|$/, '');
            return clean.split('|').map(value => value.trim());
        });

        const withoutSeparator = parsed.filter(row =>
            !row.every(value => /^:?-{3,}:?$/.test(value))
        );

        if (!withoutSeparator.length) return null;

        return withoutSeparator.map(row =>
            row.map(value => ({
                text: value,
                html: escapeHtml(value)
            }))
        );
    }

    function extractClipboardTableMatrix(clipboardData) {
        const html = clipboardData.getData('text/html');
        const htmlMatrix = clipboardHtmlTableMatrix(html,clipboardData.getData('text/plain'));
        if (htmlMatrix) return { matrix: htmlMatrix, structured: true };

        const plainText = clipboardData.getData('text/plain');
        const textMatrix = clipboardTextTableMatrix(plainText);
        if (textMatrix) return { matrix: textMatrix, structured: true };

        return {
            matrix: [[{
                text: plainText,
                html: escapeHtml(plainText).replace(/\n/g, '<br>')
            }]],
            structured: false
        };
    }

    function ensureTableSizeForPaste(wrapper, requiredRows, requiredCols) {
        const table = wrapper.querySelector('table');

        while (table.rows.length < requiredRows) {
            insertTableRow(wrapper, table.rows.length);
        }

        for (let cols = tableGrid(table).cols; cols < requiredCols; cols++) insertTableColumn(wrapper, cols);
    }

    function pasteMatrixIntoTable(startCell, matrix) {
        if (!startCell || !matrix?.length) return;

        const wrapper = startCell.closest('[data-note-table="1"]');
        const table = wrapper.querySelector('table');
        const start = tableCellCoordinates(startCell);
        const rowCount = matrix.length;
        const colCount = Math.max(...matrix.map(row => row.length));
        const selected = getSelectedTableCells();

        if (rowCount === 1 && colCount === 1 && selected.length > 1) {
            selected.forEach(cell => {
                cell.innerHTML = matrix[0][0].html || '<br>';
            });
            return;
        }

        ensureTableSizeForPaste(
            wrapper,
            start.row + rowCount,
            start.col + colCount
        );

        const grid = tableGrid(table), done = new Set();
        matrix.forEach((row, rowOffset) => {
            row.forEach((value, colOffset) => {
                const target = grid.at[start.row + rowOffset]?.[start.col + colOffset];
                if (!target || done.has(target)) return;   // one place of a merged cell takes the text
                done.add(target);
                target.innerHTML = value.html || escapeHtml(value.text || '') || '<br>';
            });
        });

        const focus = grid.at[start.row + rowCount - 1]?.[start.col + colCount - 1];

        selectTableCellRange(wrapper, startCell, focus || startCell);
    }

    // (Not marked with an attribute: 復原 puts back a copy of the table, which would then look bound without being it.)
    const boundNoteTables = new WeakSet();
    function bindNoteTableElement(wrapper) {
        if (!wrapper || boundNoteTables.has(wrapper)) return;
        boundNoteTables.add(wrapper);
        wrapper.contentEditable = 'false';

        let touched = false;
        wrapper.addEventListener('pointerdown', event => {touched = event.pointerType === 'touch';}, true);
        wrapper.addEventListener('mousedown', event => {
            const cell = event.target.closest('th, td');
            if (!cell || !wrapper.contains(cell)) return;
            // Right-click on cells that are selected: they stay selected (右鍵小工具列 works on all of them).
            if (event.button === 2 && getSelectedTableCells().includes(cell) && getBulkFormatTableCells().length) {event.preventDefault(); return;}

            const selectionMode = wrapper.classList.contains('cell-selection-mode');

            if (selectionMode || event.shiftKey) {
                event.preventDefault();

                const anchor = event.shiftKey &&
                    tableSelectionState.wrapper === wrapper &&
                    tableSelectionState.anchorCell?.isConnected
                    ? tableSelectionState.anchorCell
                    : touched && tableSelectionState.wrapper === wrapper && tableSelectionState.anchorCell?.isConnected && getSelectedTableCells().length === 1
                        ? tableSelectionState.anchorCell   // 手指：點第一格，再點最後一格
                        : cell;

                tableSelectionState.dragging = true;
                selectTableCellRange(wrapper, anchor, cell);
                tableSelectionState.dragging = true;
                return;
            }

            clearTableCellSelection();
            setTableActiveCell(cell);
        });

        wrapper.addEventListener('mouseover', event => {
            if (!tableSelectionState.dragging || tableSelectionState.wrapper !== wrapper) return;
            if (!(event.buttons & 1)) {tableSelectionState.dragging=false;return;}

            const cell = event.target.closest('th, td');
            if (!cell || !wrapper.contains(cell)) return;

            selectTableCellRange(
                wrapper,
                tableSelectionState.anchorCell || cell,
                cell
            );
            tableSelectionState.dragging = true;
        });

        wrapper.addEventListener('focusin', event => {
            const cell = event.target.closest('th, td');
            if (!cell) return;

            if (!applyingTableCellColor && !wrapper.classList.contains('cell-selection-mode')) {
                clearTableCellSelection();
            }
            setTableActiveCell(cell);
            tableSelectionState.caretInside = true;
        });
    }

    function setupNoteTableEditor() {
        if (setupNoteTableEditor.done) return;
        setupNoteTableEditor.done = true;
        noteTableWidths.start(); notePastedTables.start();
        noteObjectTools.start();
        const editor = document.getElementById('modal-text');

        const stopTableSelection=()=>{tableSelectionState.dragging=false;};
        document.addEventListener('mouseup',stopTableSelection);
        document.addEventListener('pointercancel',stopTableSelection);
        window.addEventListener('blur',stopTableSelection);
        document.addEventListener('visibilitychange',()=>{if(document.hidden)stopTableSelection();});

        // The caret leaves the table → its blue frame and its selected cells go too; otherwise paste, bold, colours … would
        // still work on those cells. Not on every selectionchange outside: cells can be selected with the mouse while the
        // caret stays in the text, and the buttons put that caret back.
        editor.addEventListener('pointerdown', event => {
            if (tableSelectionState.wrapper && !tableSelectionState.wrapper.contains(event.target)) clearTableCellSelection();
        }, true);
        document.addEventListener('selectionchange', () => {
            const wrapper = tableSelectionState.wrapper;
            if (!wrapper) return;
            const node = getSelection()?.anchorNode;
            if (!node || !editor.contains(node)) return;
            if (wrapper.contains(node)) tableSelectionState.caretInside = true;
            else if (tableSelectionState.caretInside && !tableSelectionState.dragging) clearTableCellSelection();
        });

        editor.addEventListener('copy', event => {
            const cells = getSelectedTableCells();
            if (cells.length <= 1) return;

            const matrix = selectedTableMatrix(cells);
            event.preventDefault();
            event.clipboardData.setData('text/plain', selectedMatrixAsTsv(matrix));
            event.clipboardData.setData('text/html', selectedMatrixAsHtml(matrix));
        });

        editor.addEventListener('dragover', event => {
            if (!draggedNoteTable) return;
            event.preventDefault();
            event.stopPropagation();

            const range = caretRangeFromPoint(event.clientX, event.clientY);
            if (range && !range.commonAncestorContainer.parentElement?.closest?.('[data-note-table="1"]')) {
                placeTableDropMarker(range);
            }
        });

        editor.addEventListener('drop', event => {
            if (!draggedNoteTable) return;
            event.preventDefault();
            event.stopPropagation();

            let dropRange = document.createRange();

            if (tableDropMarker?.parentNode) {
                dropRange.setStartBefore(tableDropMarker);
                dropRange.collapse(true);
            } else {
                dropRange = caretRangeFromPoint(event.clientX, event.clientY) || dropRange;
            }

            removeTableDropMarker();
            dropRange.insertNode(draggedNoteTable);
            draggedNoteTable.classList.remove('note-table-dragging');

            const spacer = document.createElement('div');
            spacer.innerHTML = '<br>';
            draggedNoteTable.after(spacer);

            const caret = document.createRange();
            caret.selectNodeContents(spacer);
            caret.collapse(true);

            const selection = window.getSelection();
            selection.removeAllRanges();
            selection.addRange(caret);
            savedEditorRange = caret.cloneRange();
            draggedNoteTable = null;
        });

        editor.addEventListener('click', event => {
            const link = internalNoteLinkFromElement(event.target);
            if (!link) return;
            event.preventDefault();
            if (event.ctrlKey || event.metaKey) {
                event.stopPropagation();
                jumpToLinkedNote(link.noteId, {closeEditor: true});
            }
        });
    }


    function noteLinkDisplayTitle(note) {
        const index = notesData.findIndex(item => item.id === note.id);
        const title = cleanNoteTitle(note.title || '');
        if (title) return title;

        const preview = stripHtml(note.text || '').replace(/\s+/g, ' ').trim();
        return preview.slice(0, 55) || `第 ${index + 1} 則筆記`;
    }

    function openNoteLinkModal() {
        rememberEditorSelection();

        const editor = document.getElementById('modal-text');
        const selection = window.getSelection();
        pendingNoteLinkRange = savedEditorRange && editor.contains(savedEditorRange.commonAncestorContainer)
            ? savedEditorRange.cloneRange()
            : null;

        selectedNoteLinkOriginalText = '';
        if (selection?.rangeCount) {
            const range = selection.getRangeAt(0);
            if (editor.contains(range.commonAncestorContainer)) {
                selectedNoteLinkOriginalText = selection.toString().trim();
            }
        }

        selectedNoteLinkTargetId = null;
        document.getElementById('note-link-label').value = selectedNoteLinkOriginalText;
        document.getElementById('note-link-search').value = '';
        document.getElementById('note-link-selected').textContent = '尚未選擇目標筆記';
        renderNoteLinkCandidates();
        document.getElementById('noteLinkModal').classList.add('active');

        requestAnimationFrame(() => document.getElementById('note-link-search').focus());
    }

    function closeNoteLinkModal() {
        document.getElementById('noteLinkModal').classList.remove('active');
        selectedNoteLinkTargetId = null;
    }

    // 舊筆記可能使用數字 ID；HTML data-* 讀回時一律是字串。
    // 比對時相容兩者，實際儲存仍沿用原本 ID，連結不依畫面順序綁定。
    function resolveLinkedNote(noteId) {
        if (noteId === null || noteId === undefined || noteId === '') return null;
        return notesData.find(note => note.id === noteId)
            || notesData.find(note => note.id !== null && note.id !== undefined && String(note.id) === String(noteId))
            || null;
    }

    function internalNoteLinkFromElement(element) {
        const link = element?.closest?.('[data-note-link], a[href^="#note-"]');
        if (!link) return null;
        let noteId = link.getAttribute('data-note-link');
        if (noteId === null || noteId === '') {
            const href = link.getAttribute('href') || '';
            if (!href.startsWith('#note-')) return null;
            noteId = href.slice(6);
            try { noteId = decodeURIComponent(noteId); } catch (_) { /* 相容舊版未編碼的連結。 */ }
        }
        return {element: link, noteId};
    }

    function renderNoteLinkCandidates() {
        const query = document.getElementById('note-link-search').value.normalize('NFKC').trim().toLowerCase();
        const list = document.getElementById('note-link-list');
        const numberMatch = query.match(/^(?:#\s*|第\s*)?([0-9]+)\s*(?:[.、]|(?:則|篇)(?:筆記)?)?$/);
        const number = numberMatch && Number.isSafeInteger(Number(numberMatch[1])) && Number(numberMatch[1]) > 0
            ? Number(numberMatch[1]) : null;
        const matches = notesData
            .map((note, index) => ({note, index}))
            .filter(({note, index}) => !query || index + 1 === number
                || `${note.title || ''} ${stripHtml(note.text || '')}`.normalize('NFKC').toLowerCase().includes(query));

        // 精確編號永遠排最前面，再保留原本的數字關鍵字搜尋。
        // 即使有超過 120 則內文包含同個數字，也不會把指定編號截掉。
        if (number !== null) matches.sort((a, b) => Number(b.index + 1 === number) - Number(a.index + 1 === number));

        list.replaceChildren();
        if (!matches.length) {
            const empty = document.createElement('div');
            empty.className = 'note-link-empty';
            empty.textContent = '找不到符合的筆記。';
            list.appendChild(empty);
            return;
        }

        const fragment = document.createDocumentFragment();
        matches.slice(0, 120).forEach(({note, index}) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'note-link-item' + (selectedNoteLinkTargetId === note.id ? ' selected' : '');
            button.dataset.noteLinkTarget = String(note.id);
            const title = noteLinkDisplayTitle(note);
            const snippet = stripHtml(note.text || '').replace(/\s+/g, ' ').trim().slice(0, 100);
            button.innerHTML = `<span class="note-link-index">#${index + 1}</span><span><span class="note-link-title">${escapeHtml(title)}</span>${snippet ? `<span class="note-link-snippet">${escapeHtml(snippet)}</span>` : ''}</span>`;
            button.addEventListener('click', () => selectNoteLinkTarget(note.id));
            fragment.appendChild(button);
        });
        list.appendChild(fragment);
    }


    function selectNoteLinkTarget(noteId) {
        const note = resolveLinkedNote(noteId);
        if (!note) return;

        selectedNoteLinkTargetId = note.id;
        const title = noteLinkDisplayTitle(note);
        const index = notesData.indexOf(note);

        document.getElementById('note-link-selected').textContent = `已選擇：第 ${index + 1} 則｜${title}`;

        const labelInput = document.getElementById('note-link-label');
        if (!labelInput.value.trim()) labelInput.value = `連結到：${title}`;

        renderNoteLinkCandidates();
    }

    function insertSelectedNoteLink() {
        const targetNote = resolveLinkedNote(selectedNoteLinkTargetId);
        if (!targetNote) return alert('請先選擇要連結的目標筆記。');

        const editor = document.getElementById('modal-text');
        const labelInput = document.getElementById('note-link-label');
        const label = labelInput.value.trim() || `連結到：${noteLinkDisplayTitle(targetNote)}`;

        let range = pendingNoteLinkRange && editor.contains(pendingNoteLinkRange.commonAncestorContainer)
            ? pendingNoteLinkRange.cloneRange()
            : null;

        if (!range) {
            range = document.createRange();
            range.selectNodeContents(editor);
            range.collapse(false);
        }

        range.deleteContents();

        const anchor = document.createElement('a');
        anchor.href = `#note-${encodeURIComponent(String(targetNote.id))}`;
        anchor.className = 'note-internal-link';
        anchor.dataset.noteLink = targetNote.id;
        anchor.title = `跳到：${noteLinkDisplayTitle(targetNote)}（編輯中可按住 Ctrl／⌘ 點擊）`;
        anchor.textContent = label;

        range.insertNode(anchor);

        const spacer = document.createTextNode('\u00A0');
        anchor.after(spacer);

        const caret = document.createRange();
        caret.setStartAfter(spacer);
        caret.collapse(true);

        const selection = window.getSelection();
        editor.focus();
        selection.removeAllRanges();
        selection.addRange(caret);
        savedEditorRange = caret.cloneRange();

        closeNoteLinkModal();
    }

    function resetFiltersForNoteJump() {
        clearTimeout(searchRenderTimer);
        searchRenderTimer = null;
        clearRandomDraw(false);
        document.getElementById('search-input').value = '';
        isStarFilterActive = false;
        renderStarFilterControl();
        activeCategoryFilterId = null;
        updateCategoryUi();
    }

    function jumpToLinkedNote(noteId, {closeEditor = false} = {}) {
        const note = resolveLinkedNote(noteId);
        if (!note) return alert('這個連結指向的筆記可能已經被刪除。');

        if (closeEditor && document.getElementById('noteModal').classList.contains('active')) closeModal();
        resetFiltersForNoteJump();
        noteBrowse.requestReveal(note.id);
        renderNotes();
        // 與儲存後定位共用工具列避讓與圖片載入校正，避免長筆記跳偏。
        focusSavedNoteAfterSave(note.id);
    }


    // 圖片是一個可選取的內容單位；工具列（33-object-tools.js）不放進可編輯內容。
    let selectedInlineImage = null;
    let inlineImageEditInProgress = false;
    let inlineImageInsertSequence = 0;

    function inlineImageNode(element) {
        return element?.matches?.('img') ? element : element?.querySelector('img');
    }

    function createInlineImageElement(src, classes = 'image-size-md image-align-inline') {
        // 使用原生 img 作為文字中的一個單位，不再包住不可編輯的容器。
        const image = document.createElement('img');
        image.className = `inline-note-image ${classes}`;
        image.dataset.inlineImage = '1';
        image.src = src;
        image.alt = '行內筆記圖片';
        image.loading = 'lazy';
        image.decoding = 'async';
        bindInlineImageElement(image);
        return image;
    }

    function bindInlineImageElement(image) {
        if (!image) return;
        image.dataset.inlineImage = '1';
        image.removeAttribute('contenteditable');
        image.draggable = false;
    }

    function setInlineImageRange(range) {
        savedEditorFocusHost = getEditorFocusHostFromRange(range);
        focusEditorHostForRange(range);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        rememberEditorSelection();
    }

    function ensureInlineImageCaretStops(wrapper) {
        // 零寬文字只作為游標落點，儲存時移除；不佔版面、不產生空白行。
        for (const before of [true, false]) {
            const sibling = before ? wrapper.previousSibling : wrapper.nextSibling;
            if (sibling?.nodeType === Node.TEXT_NODE && sibling.data.length) continue;
            const stop = document.createTextNode('\u200B');
            if (before) wrapper.before(stop); else wrapper.after(stop);
        }
    }

    function imageSelectedByRange() {
        const editor = document.getElementById('modal-text');
        const selection = window.getSelection();
        if (!selection?.rangeCount) return null;
        const range = selection.getRangeAt(0);
        if (range.collapsed || range.startContainer !== range.endContainer ||
            range.endOffset !== range.startOffset + 1 ||
            !editor.contains(range.startContainer)) return null;
        const node = range.startContainer.childNodes[range.startOffset];
        return node?.matches?.('[data-inline-image="1"]') ? node : null;
    }

    function clearInlineImageSelection() {
        selectedInlineImage?.classList.remove('image-selected');
        selectedInlineImage = null;
        noteObjectTools.soon();
    }

    function syncInlineImageSelection() {
        if (noteImageEditor.isOpen()) { clearInlineImageSelection(); return; }
        const wrapper = imageSelectedByRange();
        if (!wrapper || !document.getElementById('noteModal').classList.contains('active')) {
            clearInlineImageSelection();
            return;
        }
        if (selectedInlineImage !== wrapper) clearInlineImageSelection();
        selectedInlineImage = wrapper;
        if (!wrapper.classList.contains('image-selected')) wrapper.classList.add('image-selected');
        noteObjectTools.soon();
    }

    function selectInlineImage(wrapper) {
        if (!wrapper?.isConnected) return;
        clearTableCellSelection();
        const range = document.createRange();
        range.selectNode(wrapper);
        setInlineImageRange(range);
        syncInlineImageSelection();
    }

    function placeCaretBesideInlineImage(wrapper, before = false) {
        if (!wrapper?.isConnected) return;
        clearInlineImageSelection();
        ensureInlineImageCaretStops(wrapper);
        const sibling = before ? wrapper.previousSibling : wrapper.nextSibling;
        const range = document.createRange();
        if (sibling?.nodeType === Node.TEXT_NODE) {
            range.setStart(sibling, before ? sibling.length : /^\u200B/.test(sibling.data) ? 1 : 0);
        } else if (before) range.setStartBefore(wrapper);
        else range.setStartAfter(wrapper);
        range.collapse(true);
        setInlineImageRange(range);
    }

    function cleanInlineImageHtml(wrapper) {
        const clone = wrapper.cloneNode(true);
        clone.querySelectorAll('.inline-image-controls').forEach(element => element.remove());
        clone.classList.remove('image-selected', 'controls-open', 'inline-image-dragging');
        clone.removeAttribute('data-editor-bound');
        clone.removeAttribute('data-image-insert-token');
        return clone.outerHTML;
    }

    function deleteInlineImage(wrapper) {
        if (!wrapper?.isConnected) return false;
        const range = document.createRange();
        range.selectNode(wrapper);
        clearInlineImageSelection();
        setInlineImageRange(range);
        inlineImageEditInProgress = true;
        try {
            // 明確選取整張圖再刪除，沿用原生復原紀錄，不會誤刪相鄰文字。
            if (!document.execCommand('delete', false, null)) {
                range.deleteContents();
                range.collapse(true);
                setInlineImageRange(range);
            }
        } finally { inlineImageEditInProgress = false; }
        rememberEditorSelection();
        return true;
    }

    function adjacentInlineImage(range, backward) {
        if (!range?.collapsed) return null;
        const editor = document.getElementById('modal-text');
        if (!editor.contains(range.startContainer)) return null;
        const isEmpty = text => !text.replace(/[\u200B\uFEFF]/g, '');
        const isBoundary = node => node === editor || node?.nodeType === 1 &&
            /^(DIV|P|LI|UL|OL|TD|TH|BLOCKQUOTE|PRE|H[1-6])$/.test(node.tagName);
        let node = range.startContainer;
        let offset = range.startOffset;
        if (node.nodeType === Node.TEXT_NODE) {
            if (!isEmpty(backward ? node.data.slice(0, offset) : node.data.slice(offset))) return null;
        } else {
            const child = node.childNodes[backward ? offset - 1 : offset];
            if (child) return inspect(child);
        }
        return beside(node);
        function beside(current) {
            while (current && !isBoundary(current)) {
                const sibling = backward ? current.previousSibling : current.nextSibling;
                if (sibling) return inspect(sibling);
                current = current.parentNode;
            }
            return null;
        }
        function inspect(current) {
            if (current.nodeType === Node.TEXT_NODE) return isEmpty(current.data) ? beside(current) : null;
            if (current.matches?.('[data-inline-image="1"]')) return current;
            if (current.nodeType !== 1) return beside(current);
            if (isBoundary(current) || current.tagName === 'BR' || current.contentEditable === 'false') return null;
            const child = backward ? current.lastChild : current.firstChild;
            return child ? inspect(child) : beside(current);
        }
    }

    function handleInlineImageKeydown(event) {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229 ||
            getSelectedTableCells().length > 1) return false;
        const wrapper = imageSelectedByRange();
        if (wrapper) {
            if (event.key === 'Backspace' || event.key === 'Delete') {
                event.preventDefault(); deleteInlineImage(wrapper); return true;
            }
            if (!event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
                ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Escape'].includes(event.key)) {
                event.preventDefault();
                placeCaretBesideInlineImage(wrapper, ['ArrowLeft', 'ArrowUp', 'Home'].includes(event.key));
                return true;
            }
            if (event.key === 'Enter' && !event.ctrlKey && !event.metaKey && !event.altKey) {
                event.preventDefault();
                placeCaretBesideInlineImage(wrapper);
                document.execCommand(event.shiftKey ? 'insertLineBreak' : 'insertParagraph', false, null);
                rememberEditorSelection();
                return true;
            }
            if (!event.ctrlKey && !event.metaKey && !event.altKey && event.key.length === 1) {
                placeCaretBesideInlineImage(wrapper);
            }
        }
        if (!wrapper && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey &&
            (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
            const selection = window.getSelection();
            const adjacent = selection?.rangeCount && adjacentInlineImage(selection.getRangeAt(0), event.key === 'ArrowLeft');
            if (adjacent) { event.preventDefault(); selectInlineImage(adjacent); return true; }
        }
        return false;
    }

    function handleInlineImageBeforeInput(event) {
        if (event.defaultPrevented || event.isComposing || inlineImageEditInProgress ||
            getSelectedTableCells().length > 1) return;
        const selected = imageSelectedByRange();
        if (selected && ['insertParagraph', 'insertLineBreak', 'insertText'].includes(event.inputType)) {
            if (event.inputType === 'insertText' && event.data == null) return;
            event.preventDefault();
            placeCaretBesideInlineImage(selected);
            document.execCommand(event.inputType, false, event.data);
            rememberEditorSelection();
            return;
        }
        if (!['deleteContentBackward', 'deleteContentForward'].includes(event.inputType)) return;
        const selection = window.getSelection();
        if (!selection?.rangeCount) return;
        const wrapper = imageSelectedByRange() || adjacentInlineImage(selection.getRangeAt(0), event.inputType === 'deleteContentBackward');
        if (wrapper) { event.preventDefault(); deleteInlineImage(wrapper); }
    }

    function insertImageHtmlWithHistory(html, range) {
        const editor = document.getElementById('modal-text');
        const template = document.createElement('template');
        template.innerHTML = html;
        const image = template.content.querySelector('[data-inline-image="1"]');
        const token = 'image-' + (++inlineImageInsertSequence);
        image.dataset.imageInsertToken = token;
        // 與圖片一起插入文字落點，讓段首／段尾也維持同一段落，並一起支援復原。
        image.before(document.createTextNode('\u200B'));
        image.after(document.createTextNode('\u200B'));
        clearInlineImageSelection();
        // 在段落邊界使用文字節點上的游標，避免 Chromium 把圖片插到段落外。
        if (range.collapsed && range.startContainer.nodeType === Node.ELEMENT_NODE) {
            const container = range.startContainer;
            const before = container.childNodes[range.startOffset - 1];
            const after = container.childNodes[range.startOffset];
            if (before?.nodeType === Node.TEXT_NODE) range.setStart(before, before.length);
            else if (after?.nodeType === Node.TEXT_NODE) range.setStart(after, 0);
            range.collapse(true);
        }
        setInlineImageRange(range);
        inlineImageEditInProgress = true;
        try {
            if (!document.execCommand('insertHTML', false, template.innerHTML)) {
                range.deleteContents();
                range.insertNode(template.content);
            }
        } finally { inlineImageEditInProgress = false; }
        const inserted = editor.querySelector('[data-image-insert-token="' + token + '"]');
        if (!inserted) throw new Error('圖片未能插入目前位置');
        inserted.removeAttribute('data-image-insert-token');
        bindInlineImageElement(inserted);
        ensureInlineImageCaretStops(inserted);
        placeCaretBesideInlineImage(inserted);
        return inserted;
    }

    function handleInlineImageAction(wrapper, action) {
        if (!wrapper?.isConnected) return;
        if (action === 'edit') { noteImageEditor.open({image:wrapper}); return; }
        if (action === 'delete') { deleteInlineImage(wrapper); return; }
        if (action !== 'smaller' && action !== 'larger') return;
        const clone = wrapper.cloneNode(true);
        const sizes = ['image-size-xs', 'image-size-sm', 'image-size-md', 'image-size-lg', 'image-size-full'];
        let index = sizes.findIndex(size => clone.classList.contains(size));
        if (index < 0) index = 2;
        index = action === 'smaller' ? Math.max(0, index - 1) : Math.min(sizes.length - 1, index + 1);
        clone.classList.remove(...sizes);
        clone.classList.add(sizes[index]);
        clone.style.removeProperty('width');
        inlineImageNode(clone)?.style.removeProperty('width');
        const range = document.createRange();
        range.selectNode(wrapper);
        selectInlineImage(insertImageHtmlWithHistory(cleanInlineImageHtml(clone), range));
    }

    function insertInlineImage(src, range = savedEditorRange, imageEdit = null) {
        const editor = document.getElementById('modal-text');
        let target = range && editor.contains(range.commonAncestorContainer) ? range.cloneRange() : null;
        if (!target) { target = document.createRange(); target.selectNodeContents(editor); target.collapse(false); }
        const anchor = target.startContainer.nodeType === 1 ? target.startContainer : target.startContainer.parentElement;
        const existingImage = anchor?.closest('[data-inline-image="1"]');
        if (existingImage) { target.setStartAfter(existingImage); target.collapse(true); }
        // 空白行的 <br> 是瀏覽器占位符，不能把它留在圖片之前。
        const block = anchor?.closest('li, p, div, td, th');
        if (target.collapsed && block && editor.contains(block) &&
            !block.textContent.replace(/[\s\u200B\uFEFF]/g, '') &&
            !block.querySelector('img, table, ul, ol, hr, video, audio') &&
            block.querySelectorAll('br').length <= 1) target.selectNodeContents(block);
        const wrapper = createInlineImageElement(src);
        if (imageEdit) wrapper.setAttribute('data-note-image-edit', JSON.stringify(imageEdit));
        return insertImageHtmlWithHistory(cleanInlineImageHtml(wrapper), target);
    }

    function setupInlineImageSelection() {
        const editor = document.getElementById('modal-text');
        // 委派事件：清單縮排、復原、貼上產生的新圖片也能立即操作。
        editor.addEventListener('pointerdown', event => {
            const image = event.target.closest?.('img[data-inline-image="1"]');
            if (!image || event.button !== 0 || event.shiftKey || event.ctrlKey || event.metaKey || event.isPrimary === false) return;
            event.preventDefault();
            event.stopPropagation();
            resetInlineImageDrag();
            inlineImagePointer = { image, id: event.pointerId, startX: event.clientX, startY: event.clientY, x: event.clientX, y: event.clientY, active: false };
            image.setPointerCapture?.(event.pointerId);
        }, true);
        editor.addEventListener('click', event => {
            const image = event.target.closest?.('img[data-inline-image="1"]');
            if (!image || event.button !== 0 || event.shiftKey || draggedInlineImage) return;
            event.preventDefault();
            event.stopPropagation();
            if (Date.now() >= suppressInlineImageClickUntil) selectInlineImage(image);
        }, true);
        editor.addEventListener('dragstart', event => {
            if (event.target.closest?.('img[data-inline-image="1"]')) event.preventDefault();
        }, true);
        document.addEventListener('selectionchange', syncInlineImageSelection);
        document.addEventListener('pointermove', updateInlineImagePointer, { passive: false });
        document.addEventListener('pointerup', finishInlineImagePointer);
        document.addEventListener('lostpointercapture', event => {
            if (event.pointerId === inlineImagePointer?.id) resetInlineImageDrag();
        });
        document.addEventListener('visibilitychange', () => {if (document.hidden) resetInlineImageDrag();});
        document.addEventListener('pointercancel', event => {
            if (event.pointerId === inlineImagePointer?.id) resetInlineImageDrag();
        });
        editor.addEventListener('beforeinput', handleInlineImageBeforeInput, true);
        editor.addEventListener('compositionstart', () => {
            const wrapper = imageSelectedByRange();
            if (wrapper) placeCaretBesideInlineImage(wrapper);
        });
        editor.addEventListener('input', event => {
            if (['historyUndo', 'historyRedo', 'insertFromPaste'].includes(event.inputType)) {
                prepareInlineImagesInEditor();
                syncInlineImageSelection();
            }
        });

    }

    function prepareInlineImagesInEditor() {
        const editor = document.getElementById('modal-text');
        if (!editor) return;

        /* 先移除舊版非破壞性標記留下的純顯示圖層。 */
        editor.querySelectorAll(
            '.inline-annotation-overlay, .annotation-badge'
        ).forEach(element => element.remove());

        /*
         * 舊版可能留下：
         * 1. inline-note-image 但沒有 data-inline-image
         * 2. wrapper 裡又包了一層 wrapper
         * 3. note-image-frame / annotated-image-stack
         *
         * 全部重建成目前可拖曳、縮放、對齊、刪除的標準格式。
         */
        const legacyWrappers = Array.from(
            editor.querySelectorAll(
                '.inline-note-image, [data-inline-image="1"]'
            )
        ).filter(wrapper => {
            const parentWrapper = wrapper.parentElement?.closest?.(
                '.inline-note-image, [data-inline-image="1"]'
            );
            return !parentWrapper;
        });

        legacyWrappers.forEach(wrapper => {
            // 原生圖片保持原節點；舊容器只在首次開啟時轉換。
            if (wrapper.matches('img')) {
                wrapper.dataset.inlineImage = '1';
                return;
            }
            replaceLegacyImageElement(wrapper, wrapper);
        });

        /* 舊展示用外框中的圖片改成可編輯行內圖片。 */
        editor.querySelectorAll(
            '.note-image-frame, .annotated-image-stack'
        ).forEach(container => {
            replaceLegacyImageElement(container, container);
        });

        /* 最後處理任何仍未包裝的裸圖片。 */
        editor.querySelectorAll('img').forEach(image => {
            if (image.closest('[data-inline-image="1"]')) return;

            replaceLegacyImageElement(image, image);
        });

        /* 某些更舊版本會多包 note-images-container，解除外框。 */
        editor.querySelectorAll('.note-images-container').forEach(container => {
            const parent = container.parentNode;
            if (!parent) return;

            while (container.firstChild) {
                parent.insertBefore(container.firstChild, container);
            }
            container.remove();
        });

        editor.querySelectorAll('[data-inline-image="1"]').forEach(wrapper => {
            wrapper.classList.add('inline-note-image');
            wrapper.removeAttribute('data-image-annotation');

            if (
                ![...wrapper.classList].some(
                    className => className.startsWith('image-size-')
                )
            ) {
                wrapper.classList.add('image-size-md');
            }

            if (
                ![...wrapper.classList].some(
                    className => className.startsWith('image-align-')
                )
            ) {
                wrapper.classList.add('image-align-inline');
            }

            const image = inlineImageNode(wrapper);
            if (!image) {
                wrapper.remove();
                return;
            }

            image.loading = 'lazy';
            image.decoding = 'async';
            image.draggable = false;

            wrapper.querySelectorAll('.inline-image-controls').forEach(control => control.remove());
            wrapper.classList.remove('controls-open', 'image-selected');
            wrapper.style.removeProperty('float');
            ensureInlineImageCaretStops(wrapper);

            bindInlineImageElement(wrapper);
        });
        // 修正舊版在純圖片箭頭列留下的單一換行占位符。
        editor.querySelectorAll('ul.note-arrow-list li').forEach(item => {
            if (item.querySelector('ul, ol') || item.textContent.replace(/[\s\u200B\uFEFF]/g, '') || !item.querySelector('img')) return;
            const breaks = item.querySelectorAll('br');
            if (breaks.length !== 1) return;
            const before = document.createRange();
            before.selectNodeContents(item);
            before.setEndBefore(breaks[0]);
            if (!before.cloneContents().querySelector('img')) breaks[0].remove();
        });
        noteInstantEditor.prepare();
    }

    function chooseInlineImage() {
        rememberEditorSelection();
        document.getElementById('inline-image-file-input').click();
    }

    function caretRangeFromPoint(x, y) {
        if (document.caretRangeFromPoint) return document.caretRangeFromPoint(x, y);
        if (document.caretPositionFromPoint) {
            const pos = document.caretPositionFromPoint(x, y);
            if (!pos) return null;
            const range = document.createRange();
            range.setStart(pos.offsetNode, pos.offset);
            range.collapse(true);
            return range;
        }
        return null;
    }

    function removeInlineDropMarker() {
        if (inlineDropMarker) inlineDropMarker.remove();
        inlineDropMarker = null;
        inlineDropRange = null;
    }

    function resetInlineImageDrag() {
        const pointer = inlineImagePointer;
        inlineImagePointer = null;
        try {if (pointer?.image.hasPointerCapture?.(pointer.id)) pointer.image.releasePointerCapture(pointer.id);} catch (_) {}
        if (inlineImageScrollFrame) cancelAnimationFrame(inlineImageScrollFrame);
        inlineImageScrollFrame = null;
        draggedInlineImage?.classList.remove('inline-image-dragging');
        draggedInlineImage = null;
        document.body.classList.remove('inline-image-drag-active');
        removeInlineDropMarker();
    }

    function updateInlineImagePointer(event) {
        const pointer = inlineImagePointer;
        if (!pointer || event.pointerId !== pointer.id) return;
        if (event.pointerType === 'mouse' && !(event.buttons & 1)) {resetInlineImageDrag();return;}
        pointer.x = event.clientX; pointer.y = event.clientY;
        if (!pointer.active && Math.hypot(pointer.x - pointer.startX, pointer.y - pointer.startY) < 6) return;
        event.preventDefault();
        if (!pointer.active) {
            pointer.active = true;
            clearInlineImageSelection();
            draggedInlineImage = pointer.image;
            pointer.image.classList.add('inline-image-dragging');
            document.body.classList.add('inline-image-drag-active');
            inlineImageScrollFrame = requestAnimationFrame(scrollInlineImagePointer);
        }
        const destination = resolveInlineImageDrop(pointer.x, pointer.y);
        if (destination) placeInlineDropMarker(destination.range, destination.bounds);
        else removeInlineDropMarker();
    }

    function scrollInlineImagePointer() {
        const pointer = inlineImagePointer;
        if (!pointer?.active) return;
        let host = document.getElementById('modal-text');
        while (host && (host.scrollHeight <= host.clientHeight + 1 || !/(auto|scroll)/.test(getComputedStyle(host).overflowY))) host = host.parentElement;
        if (host) {
            const rect = host.getBoundingClientRect();
            const top = Math.max(0, rect.top), bottom = Math.min(innerHeight, rect.bottom);
            if (pointer.x >= rect.left && pointer.x <= rect.right && pointer.y >= top - 24 && pointer.y <= bottom + 24) {
                const amount = pointer.y < top + 32 ? -12 : pointer.y > bottom - 32 ? 12 : 0;
                if (amount) {
                    host.scrollTop += amount;
                    const destination = resolveInlineImageDrop(pointer.x, pointer.y);
                    if (destination) placeInlineDropMarker(destination.range, destination.bounds);
                    else removeInlineDropMarker();
                }
            }
        }
        inlineImageScrollFrame = requestAnimationFrame(scrollInlineImagePointer);
    }

    function finishInlineImagePointer(event) {
        const pointer = inlineImagePointer;
        if (!pointer || pointer.id !== event.pointerId) return;
        try {
            if (pointer.active) {
                const destination = resolveInlineImageDrop(event.clientX, event.clientY);
                if (destination) moveInlineImageToRange(pointer.image, destination.range);
            } else {
                selectInlineImage(pointer.image);
            }
            suppressInlineImageClickUntil = Date.now() + 250;
        } finally {
            resetInlineImageDrag();
        }
    }

    function validInlineImageDropRange(range, source = draggedInlineImage) {
        const editor = document.getElementById('modal-text');
        if (!range || !range.collapsed || !editor.contains(range.startContainer)) return false;
        const node = range.startContainer;
        const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
        if (source?.contains(node) || element?.closest('[data-inline-image="1"], .inline-image-controls, .note-table-controls')) return false;
        return element === editor || Boolean(element?.isContentEditable);
    }

    function resolveInlineImageDrop(x, y) {
        const editor = document.getElementById('modal-text');
        const target = document.elementFromPoint(x, y);
        if (!target || !editor.contains(target)) return null;
        let image = target.closest('[data-inline-image="1"]');
        let range = null;
        if (!image) {
            range = caretRangeFromPoint(x, y);
            const anchor = range?.startContainer;
            image = (anchor?.nodeType === Node.ELEMENT_NODE ? anchor : anchor?.parentElement)?.closest?.('[data-inline-image="1"]');
        }
        if (image) {
            if (image === draggedInlineImage || draggedInlineImage?.contains(image)) return null;
            const rect = image.getBoundingClientRect();
            const block = getComputedStyle(image).display === 'block';
            const before = block ? y < rect.top + rect.height / 2
                : y < rect.top + rect.height / 4 ? true
                : y > rect.bottom - rect.height / 4 ? false
                : x < rect.left + rect.width / 2;
            range = document.createRange();
            if (before) range.setStartBefore(image); else range.setStartAfter(image);
            range.collapse(true);
            if (!validInlineImageDropRange(range)) return null;
            return {
                range,
                bounds: block
                    ? { left: rect.left, top: (before ? rect.top : rect.bottom) - 2, width: rect.width, height: 3 }
                    : { left: (before ? rect.left : rect.right) - 2, top: rect.top, width: 3, height: rect.height }
            };
        }
        if (!range) return null;
        range.collapse(true);
        if (!validInlineImageDropRange(range)) return null;
        const caretRect = range.getBoundingClientRect();
        return { range, bounds: {
            left: caretRect.height ? caretRect.left : x,
            top: caretRect.height ? caretRect.top : y - 12,
            width: 3, height: Math.max(24, caretRect.height)
        } };
    }

    function placeInlineDropMarker(range, bounds) {
        if (!validInlineImageDropRange(range)) { removeInlineDropMarker(); return; }
        inlineDropRange = range.cloneRange();
        if (!inlineDropMarker) {
            inlineDropMarker = document.createElement('div');
            inlineDropMarker.className = 'inline-drop-marker';
            inlineDropMarker.setAttribute('aria-hidden', 'true');
            // 指示線放在編輯器外，不在 dragover 期間改動文字、圖片或游標。
            document.body.appendChild(inlineDropMarker);
        }
        Object.assign(inlineDropMarker.style, {
            left: bounds.left + 'px', top: bounds.top + 'px',
            width: Math.max(3, bounds.width) + 'px', height: Math.max(3, bounds.height) + 'px'
        });
    }

    function moveInlineImageToRange(wrapper, range) {
        const editor = document.getElementById('modal-text');
        if (!wrapper?.isConnected || !editor.contains(wrapper) || !validInlineImageDropRange(range, wrapper)) return false;
        const destination = range.cloneRange();
        destination.insertNode(wrapper);
        const caret = document.createRange();
        caret.setStartAfter(wrapper);
        caret.collapse(true);
        clearTableCellSelection();
        savedEditorFocusHost = getEditorFocusHostFromRange(caret);
        focusEditorHostForRange(caret);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(caret);
        rememberEditorSelection();
        editor.dispatchEvent(new Event('input', { bubbles: true }));
        return true;
    }

    function hasIncomingInlineImage(dataTransfer) {
        if (!dataTransfer) return false;
        return Array.from(dataTransfer.items || []).some(item => item.type.startsWith('image/')) ||
            Array.from(dataTransfer.files || []).some(file => file.type.startsWith('image/')) ||
            extractImageSources(dataTransfer).length > 0;
    }

    async function insertDataTransferInline(dataTransfer, range) {
        const request=noteOpenRequest;
        const files = Array.from(dataTransfer.files || []).filter(file => file.type.startsWith('image/'));
        let inserted = false;
        let workingRange = range?.cloneRange();
        for (const file of files) {
            try {
                const wrapper = insertInlineImage(await readImageFile(file), workingRange);
                workingRange = document.createRange();
                workingRange.setStartAfter(wrapper);
                workingRange.collapse(true);
                inserted = true;
            } catch (error) { console.warn(error); }
        }
        if (!files.length) {
            for (const src of extractImageSources(dataTransfer)) {
                const clean = src.trim();
                if (!clean.startsWith('data:image/') && !/^https?:\/\//i.test(clean)) continue;
                const original=await noteExternalImages.prepareInsert(clean);if(request!==noteOpenRequest||!document.getElementById('noteModal').classList.contains('active'))return inserted;
                const wrapper = insertInlineImage(original, workingRange);
                workingRange = document.createRange();
                workingRange.setStartAfter(wrapper);
                workingRange.collapse(true);
                inserted = true;
            }
        }
        return inserted;
    }

    function setupPreviewSorting() {
        if (previewSortable) return;

        const grid = document.getElementById('preview-grid');
        if (!grid || typeof Sortable === 'undefined') return;

        previewSortable = new Sortable(grid, {
            animation: 150,
            handle: '.preview-drag-handle, .preview-image-box',
            forceFallback: true,
            fallbackOnBody: true,
            fallbackTolerance: 5,
            ghostClass: 'preview-ghost',
            onStart() { suppressGalleryImageClickUntil = Date.now() + 1000; },
            onEnd(event) {
                suppressGalleryImageClickUntil = Date.now() + 400;
                if (event.oldIndex === event.newIndex || event.oldIndex == null || event.newIndex == null) return;
                const [moved] = currentPastedImages.splice(
                    event.oldIndex,
                    1
                );
                currentPastedImages.splice(event.newIndex, 0, moved);
                renderPreviewGrid();
            }
        });
    }

    function setupInlineImageEditor() {
        if (setupInlineImageEditor.done) return;
        setupInlineImageEditor.done = true;
        setupInlineImageSelection();
        const editor = document.getElementById('modal-text');
        const inlineInput = document.getElementById('inline-image-file-input');

        inlineInput.addEventListener('change', async event => {
            let range = savedEditorRange?.cloneRange();
            for (const file of Array.from(event.target.files || [])) {
                try {
                    const wrapper = insertInlineImage(await readImageFile(file), range);
                    range = document.createRange();
                    range.setStartAfter(wrapper);
                    range.collapse(true);
                } catch (error) { console.warn(error); }
            }
            event.target.value = '';
        });

        editor.addEventListener('dragover', event => {
            if (draggedNoteTable || (!draggedInlineImage && !hasIncomingInlineImage(event.dataTransfer))) return;
            event.preventDefault();
            event.stopPropagation();
            const destination = resolveInlineImageDrop(event.clientX, event.clientY);
            if (destination) {
                if (event.dataTransfer) event.dataTransfer.dropEffect = draggedInlineImage ? 'move' : 'copy';
                placeInlineDropMarker(destination.range, destination.bounds);
            } else {
                if (event.dataTransfer) event.dataTransfer.dropEffect = 'none';
                removeInlineDropMarker();
            }
        });

        editor.addEventListener('drop', async event => {
            if (draggedNoteTable) return;
            const source = draggedInlineImage;
            if (!source && !hasIncomingInlineImage(event.dataTransfer)) return;
            event.preventDefault();
            event.stopPropagation();
            try {
                // 最終落點重新判定，禁止使用上一張圖片殘留的位置或放進自己內部。
                const destination = resolveInlineImageDrop(event.clientX, event.clientY);
                if (!destination) return;
                if (source) moveInlineImageToRange(source, destination.range);
                else await insertDataTransferInline(event.dataTransfer, destination.range);
            } catch (error) {
                console.warn('圖片移動未完成：', error);
            } finally {
                resetInlineImageDrag();
            }
        });
        editor.addEventListener('dragleave', event => {
            if (!event.relatedTarget || !editor.contains(event.relatedTarget)) removeInlineDropMarker();
        });
        document.addEventListener('dragend', resetInlineImageDrag);
        document.addEventListener('drop', event => {
            if (draggedInlineImage) event.preventDefault();
            resetInlineImageDrag();
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && (draggedInlineImage || inlineImagePointer)) resetInlineImageDrag();
        });
        window.addEventListener('blur', resetInlineImageDrag);
    }

    function setupImageImport() {
        if (setupImageImport.done) return;
        setupImageImport.done = true;
        const pasteArea = document.getElementById('paste-container');
        const fileInput = document.getElementById('image-file-input');

        // 下方圖集介面已移除；圖片統一插入文字游標位置。
        if (!pasteArea || !fileInput) return;

        fileInput.addEventListener('change', async event => {
            for (const file of Array.from(event.target.files || [])) await addImageFile(file);
            event.target.value = '';
        });

        ['dragenter', 'dragover'].forEach(type => pasteArea.addEventListener(type, event => {
            event.preventDefault();
            event.stopPropagation();
            pasteArea.classList.add('dragover');
        }));
        ['dragleave', 'drop'].forEach(type => pasteArea.addEventListener(type, event => {
            event.preventDefault();
            event.stopPropagation();
            pasteArea.classList.remove('dragover');
        }));
        pasteArea.addEventListener('drop', event => importToGallery(event.dataTransfer));
    }

    window.addEventListener('paste', async function(e) {
        if (!document.getElementById('noteModal').classList.contains('active')) return;

        const clipboardData = e.clipboardData || window.clipboardData;
        const editor = document.getElementById('modal-text');
        if (!editor.contains(e.target) || !clipboardData) return;
        rememberEditorSelection();
        // Into the table only when the caret is in it, or while several cells are selected. (Until v57 the cell used last
        // was enough: a table pasted below went into that cell and over the text there.)
        const targetCell = e.target.closest?.(
            '[data-note-table="1"] th, [data-note-table="1"] td'
        ) || (
            getBulkFormatTableCells().length && tableSelectionState.focusCell?.isConnected
                ? tableSelectionState.focusCell
                : null
        );

        if (targetCell) {
            const extracted = extractClipboardTableMatrix(clipboardData);
            const selectedCells = getSelectedTableCells();

            if (extracted.structured || selectedCells.length > 1) {
                e.preventDefault();

                const startCell = selectedCells.length
                    ? selectedCells
                        .slice()
                        .sort((a, b) => {
                            const pa = tableCellCoordinates(a);
                            const pb = tableCellCoordinates(b);
                            return pa.row - pb.row || pa.col - pb.col;
                        })[0]
                    : targetCell;

                pasteMatrixIntoTable(startCell, extracted.matrix);
                return;
            }
        }

        const imageItems = Array.from(clipboardData.items || [])
            .filter(item => item.type.startsWith('image/'));

        const targetIsEditor = editor.contains(e.target) ||
            (
                savedEditorRange &&
                editor.contains(savedEditorRange.commonAncestorContainer)
            );

        if (imageItems.length > 0) {
            e.preventDefault();
            let range = savedEditorRange?.cloneRange();

            for (const item of imageItems) {
                try {
                    const wrapper = insertInlineImage(
                        await readImageFile(item.getAsFile()),
                        range
                    );
                    range = document.createRange();
                    range.setStartAfter(wrapper);
                    range.collapse(true);
                } catch (error) {
                    console.warn(error);
                }
            }
            return;
        }

        if (targetIsEditor) {
            e.preventDefault();

            const html = clipboardData.getData('text/html');
            // 公式（Claude、網頁上的 KaTeX／MathML，或 $$…$$）貼上後保留成可排版的公式。
            const mathHtml = html ? noteMath.preparePaste(html) : null;
            const mathText = !html ? noteMath.preparePlain(clipboardData.getData('text/plain')) : null;
            // 表格（Excel、網頁、AI 的回答）貼上後就是這個網站的表格：有框線，也能用表格工具。
            const clean = !html ? '' : mathHtml ? noteMath.finishPaste(sanitizePastedCellHtml(mathHtml.html, null), mathHtml.found) : sanitizePastedCellHtml(html,clipboardData.getData('text/plain'));
            const tables = html ? notePastedTables.prepare(clean) : null;
            if (tables?.only) {
                const range = savedEditorRange?.cloneRange();
                if (range && !range.collapsed) {range.deleteContents(); savedEditorRange = range;}
                insertTableAtEditorRange(tables.blocks[0], savedEditorRange);
                prepareNoteTablesInEditor();
            } else if (tables) {
                document.execCommand('insertHTML', false, tables.html);
                notePastedTables.finish(editor, tables.blocks);
                prepareNoteTablesInEditor();
            } else if (mathHtml) {
                document.execCommand('insertHTML', false, clean);
            } else if (mathText) {
                document.execCommand('insertHTML', false, noteMath.finishPaste(noteClipboardContent.text(mathText.text), mathText.found));
            } else if (html) {
                document.execCommand('insertHTML', false, clean);
            } else {
                document.execCommand(
                    'insertHTML',
                    false,
                    noteClipboardContent.text(clipboardData.getData('text/plain'))
                );
            }

            noteFolds.prepare();   // a copied 摺疊區
            prepareInlineImagesInEditor();
            rememberEditorSelection();
        }
    });


    function serializeEditorContent({prepare = true, packAssets = false} = {}) {
        const editor = document.getElementById('modal-text');
        if (prepare) prepareArrowNoteLists();
        const clone = editor.cloneNode(true);
        noteInstantEditor.clean(clone);
        if (packAssets) notePersistence.packImages(clone, editor);
        clone.querySelectorAll(
            '.inline-image-controls, .inline-drop-marker, ' +
            '.inline-annotation-overlay, .annotation-badge, ' +
            '.note-table-controls, .table-drop-marker, ' +
            '[data-selection-bookmark]'
        ).forEach(element => element.remove());

        clone.querySelectorAll('[data-image-annotation]').forEach(element => {
            element.removeAttribute('data-image-annotation');
        });
        clone.querySelectorAll('[data-inline-image="1"]').forEach(wrapper => {
            wrapper.removeAttribute('draggable');
            wrapper.removeAttribute('data-editor-bound');
            wrapper.classList.remove('inline-image-dragging', 'controls-open', 'image-selected');
            wrapper.removeAttribute('data-image-insert-token');
            wrapper.removeAttribute('contenteditable');
        });
        clone.querySelectorAll('[data-note-table="1"]').forEach(wrapper => {
            wrapper.removeAttribute('draggable');
            wrapper.removeAttribute('data-table-bound');
            wrapper.classList.remove(
                'controls-open',
                'controls-below',
                'note-table-dragging',
                'cell-selection-mode'
            );
            wrapper.setAttribute('contenteditable', 'false');

            wrapper.querySelectorAll(
                '.table-cell-selected, .table-cell-anchor, .table-active-cell'
            ).forEach(cell => cell.classList.remove(
                'table-cell-selected',
                'table-cell-anchor',
                'table-active-cell'
            ));

            wrapper.querySelectorAll('[data-table-caption="1"], .note-table-caption')
                .forEach(caption => caption.remove());

            wrapper.querySelectorAll('table, tbody, tr, th, td').forEach(element => {
                element.removeAttribute('contenteditable');
                for (const name of ['class', 'style']) if (element.getAttribute(name) === '') element.removeAttribute(name);
            });
        });
        // 清掉為了讓游標可停在圖片後方而加入的零寬字元。
        const textNodes = document.createTreeWalker(clone, NodeFilter.SHOW_TEXT);
        while (textNodes.nextNode()) {const node=textNodes.currentNode;if(node.data.includes('\u200B'))node.data=node.data.replace(/\u200B/g, '');}
        Array.from(clone.querySelectorAll('span, font')).reverse().forEach(element => {
            if (!element.textContent && !element.children.length) element.remove();
        });
        noteScripts.clean(clone);
        noteFolds.toSaved(clone);
        return sanitizeNoteHtml(clone.innerHTML.trim());
    }


    let savedNoteFocusSession = 0;

    function findRenderedNoteElement(noteId) {
        if (!noteId) return null;
        return document.querySelector(
            `.note-item[data-id="${CSS.escape(String(noteId))}"]`
        );
    }

    function savedNoteStickyTopInset() {
        const topBar = document.querySelector('.top-bar');
        if (!topBar) return 12;

        const style = getComputedStyle(topBar);
        const rect = topBar.getBoundingClientRect();

        if (
            (style.position === 'sticky' || style.position === 'fixed') &&
            rect.bottom > 0 &&
            rect.top < window.innerHeight
        ) {
            return Math.max(12, rect.bottom + 10);
        }

        return 12;
    }

    function centerSavedNoteImmediately(noteId) {
        const item = findRenderedNoteElement(noteId);
        if (!item) return null;

        const rect = item.getBoundingClientRect();
        const viewportHeight =
            window.innerHeight ||
            document.documentElement.clientHeight ||
            800;

        const topInset = savedNoteStickyTopInset();
        const bottomInset = noteBrowse.bottomInset();
        const availableHeight = Math.max(
            80,
            viewportHeight - topInset - bottomInset
        );

        /* 筆記比可視範圍高時，對齊到置頂工具列下方；
           一般筆記則置中於剩餘的閱讀區域。 */
        const desiredTop =
            rect.height >= availableHeight
                ? topInset
                : topInset + (availableHeight - rect.height) / 2;

        const rawTarget =
            window.scrollY + rect.top - desiredTop;

        const documentHeight = Math.max(
            document.documentElement.scrollHeight,
            document.body.scrollHeight
        );
        const maxScroll = Math.max(
            0,
            documentHeight - viewportHeight
        );

        window.scrollTo({
            left: window.scrollX,
            top: Math.max(0, Math.min(rawTarget, maxScroll)),
            behavior: 'auto'
        });

        return item;
    }

    function flashSavedNote(item) {
        if (!item) return;

        item.classList.remove('history-flash');
        void item.offsetWidth;
        item.classList.add('history-flash');

        setTimeout(() => {
            item.classList.remove('history-flash');
        }, 1900);
    }

    function clearFiltersToRevealSavedNote() {
        clearRandomDraw(false);

        const searchInput = document.getElementById('search-input');
        if (searchInput) searchInput.value = '';

        if (isStarFilterActive) {
            isStarFilterActive = false;
            const starButton = document.getElementById('btn-filter-star');

            if (starButton) {
                starButton.classList.remove('active');
                renderStarFilterControl();
            }
        }

        activeCategoryFilterId = null;
        updateCategoryUi();
        filterNotes();
    }

    function stabilizeSavedNotePosition(noteId, sessionId) {
        const list = document.getElementById('note-list');
        let item = centerSavedNoteImmediately(noteId);
        if (!item) return;

        flashSavedNote(item);

        const retryDelays = [60, 140, 260, 430, 700, 1050, 1450];
        const timers = [];
        let resizeObserver = null;
        let stopped = false;

        const correctPosition = () => {
            if (
                stopped ||
                sessionId !== savedNoteFocusSession
            ) {
                return;
            }

            item = centerSavedNoteImmediately(noteId) || item;
        };

        retryDelays.forEach(delay => {
            timers.push(setTimeout(correctPosition, delay));
        });

        /* renderNotes 會重新建立所有圖片節點。從頁面最上方跳到
           很後面的新筆記時，圖片解碼會持續改變整張清單高度。
           監聽清單與目標筆記尺寸，在版面變動時重新校正。 */
        if (typeof ResizeObserver !== 'undefined') {
            resizeObserver = new ResizeObserver(() => {
                requestAnimationFrame(correctPosition);
            });

            if (list) resizeObserver.observe(list);
            resizeObserver.observe(item);
        }

        const stop = () => {
            if (stopped) return;
            stopped = true;
            timers.forEach(timer => clearTimeout(timer));
            resizeObserver?.disconnect();
        };

        /* 使用者主動滾動後不再拉回，避免妨礙手動閱讀。 */
        const stopOnUserScroll = () => stop();
        window.addEventListener('wheel', stopOnUserScroll, {
            once: true,
            passive: true
        });
        window.addEventListener('touchstart', stopOnUserScroll, {
            once: true,
            passive: true
        });

        setTimeout(() => {
            stop();
            window.removeEventListener('wheel', stopOnUserScroll);
            window.removeEventListener('touchstart', stopOnUserScroll);
        }, 1750);
    }

    function focusSavedNoteAfterSave(noteId) {
        if (!noteId) return;

        const sessionId = ++savedNoteFocusSession;

        const beginPositioning = () => {
            if (sessionId !== savedNoteFocusSession) return;

            noteBrowse.reveal(noteId);
            if (!findRenderedNoteElement(noteId)) {
                /* 若目前搜尋／分類／星號／隨機模式把它藏起來，
                   自動回到全部筆記，再重新等待清單完成繪製。 */
                clearFiltersToRevealSavedNote();
                noteBrowse.reveal(noteId);

                requestAnimationFrame(() => {
                    requestAnimationFrame(() => {
                        stabilizeSavedNotePosition(noteId, sessionId);
                    });
                });
                return;
            }

            stabilizeSavedNotePosition(noteId, sessionId);
        };

        /* 等編輯視窗關閉、瀏覽器焦點釋放，以及筆記清單重繪。 */
        requestAnimationFrame(() => {
            requestAnimationFrame(beginPositioning);
        });
    }

    function saveNote() { notePersistence.saveCurrent(); }

    function deleteNote(id) {
        if (previewModeBlocksEditing()) return;
        const note = resolveLinkedNote(id);
        if (note && confirm("要將這則筆記移到垃圾桶嗎？30 天內可還原。")) {
            noteRecovery.trash(note);
            addHistoryRecord('刪除', note, '已移到垃圾桶，可在 30 天內還原');
            notesData = notesData.filter(n => n.id !== note.id);
            filterNotes();
            autoSave();
        }
    }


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
    function restoreState(open) {const wanted = new Set(open); names(editor()).forEach(([name, fold]) => fold.classList.toggle(OPEN, wanted.has(name)));}
    /* Opening a note to edit it: what was unfolded while reading stays unfolded. */
    function matchReading(id) {
        const shown = findRenderedNoteElement(id)?.querySelectorAll('.note-text details'), mine = editor().querySelectorAll(FOLD);
        if (shown?.length === mine.length) shown.forEach((details, i) => mine[i].classList.toggle(OPEN, details.open));
    }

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
        if (line?.tagName === 'LI') return false;                                   // first Backspace: leaves the list, as always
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
            else {const line = lineAfter(fold); moveTo(line, false);}
            return true;
        }
        const line = lineOf(range.startContainer, area);
        if (/^(LI|T[DH])$/.test(line?.tagName || '')) return false;
        if (line && isEmpty(line) && !beside(range, area, 1) && beside(range, area, -1)) {    // Enter on the empty last line: out of the fold
            line.remove(); moveTo(lineAfter(fold), false); return true;
        }
        const box = line || area, parts = [...box.childNodes], lines = parts.some((n, i) => n.nodeName === 'BR' && parts.slice(i + 1).some(m => !nothing(m)));
        if (box === area || lines || /background|padding|border/.test(box.getAttribute('style') || '')) {
            splitLines(box); document.execCommand('insertParagraph'); return true;
        }
        return false;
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
        else {const line = lineAfter(fold); fold.remove(); caretIn(line, false); repair(); showPreviewModeToast('摺疊區刪掉了，按 Ctrl+Z 可以復原。');}
        editor().dispatchEvent(new InputEvent('input', {bubbles: true})); noteEditorHistory.step(); placeTools();
    }
    /* Toolbar: put the selected lines into a new fold, or start an empty one. The caret waits in the title. */
    function insert() {
        restoreEditorSelection();
        const root = editor(); let range = caretRange();
        if (!range) {root.focus(); caretIn(root, true); range = caretRange();}
        if (up(range.startContainer, 'td,th')) {showPreviewModeToast('表格裡面不能放摺疊區，請把游標移到表格外面。'); return;}
        noteEditorHistory.step();
        const area = up(range.commonAncestorContainer, BODY) || root, made = document.createElement('template'); made.innerHTML = html('', ''); toEditor(made.content);
        const fold = made.content.firstElementChild, inside = bodyOf(fold).firstElementChild; fold.classList.add(OPEN);
        // The box that holds the lines: the inside of a fold can have one gray box around them.
        let box = area; while (box.children.length === 1 && box.firstElementChild.tagName === 'DIV' && [...box.firstElementChild.children].some(isLine) && box.firstElementChild.contains(range.commonAncestorContainer) && box.firstElementChild !== range.commonAncestorContainer) box = box.firstElementChild;
        const childOf = node => {if (node === box) return null; while (node && node.parentNode !== box) node = node.parentNode; return node;};
        let first = childOf(range.startContainer) || box.childNodes[range.startOffset] || box.lastChild, last = range.collapsed ? first : childOf(range.endContainer) || box.childNodes[range.endOffset - 1] || first;
        if (!range.collapsed && last !== first && !beside({startContainer: range.endContainer, startOffset: range.endOffset}, isLine(last) ? last : box, -1)) last = last.previousSibling || last;
        if (up(range.startContainer, TITLE)) {const outer = up(range.startContainer, FOLD); outer.after(fold);}
        else if (range.collapsed) {
            const line = first && isLine(first) ? first : null;
            if (!first) box.append(fold); else if (line && isEmpty(line) && !line.matches(FOLD)) line.replaceWith(fold); else first.after(fold);
        } else {
            first.before(fold); inside.replaceChildren();
            for (let node = fold.nextSibling, next; node; node = next) {next = node.nextSibling; inside.append(node); if (node === last) break;}
            splitLines(inside);
        }
        repair(); caretIn(titleOf(fold), true); show(fold); placeTools();
        root.dispatchEvent(new InputEvent('input', {bubbles: true})); noteEditorHistory.step();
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
    return {start, toEditor, toSaved, html, prepare, repair, reveal, state, restoreState, matchReading, insert, setOpen};
})();
function insertNoteFold() {noteFolds.insert();}
noteFolds.start();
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
/* Source: 40-cache.js */
    function createNoteReadCache(space) {
        let db = null, opening = null, writable = true;
        async function open() {
            if (opening) return opening;
            opening = new Promise(resolve => {
                let storage;try{storage=globalThis.indexedDB;}catch(_){return resolve(null);}
                if (!storage) return resolve(null);
                let done = false, request;
                const finish = value => {if(done){value?.close();return;}done=true;clearTimeout(timer);db=value;resolve(value);};
                const timer=setTimeout(()=>finish(null),1200);
                try {
                    request=storage.open(space+'-cloud-read-cache-v1',1);
                    request.onupgradeneeded=()=>request.result.createObjectStore('entries');
                    request.onsuccess=()=>{request.result.onversionchange=()=>{request.result.close();db=null;};finish(request.result);};
                    request.onerror=request.onblocked=()=>finish(null);
                } catch (_) {finish(null);}
            });
            return opening;
        }
        async function get(key) {
            await open();if(!db)return undefined;
            return new Promise(resolve=>{try{const request=db.transaction('entries').objectStore('entries').get(key);request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve(undefined);}catch(_){resolve(undefined);}});
        }
        async function put(entries) {
            await open();if(!db||!writable)return false;
            return new Promise(resolve=>{try{const tx=db.transaction('entries','readwrite'),store=tx.objectStore('entries');for(const [key,value]of entries)store.put(value,key);tx.oncomplete=()=>resolve(true);tx.onerror=tx.onabort=()=>{writable=false;resolve(false);};}catch(_){writable=false;resolve(false);}});
        }
        async function remove(key) {
            await open();if(!db)return;
            return new Promise(resolve=>{try{const tx=db.transaction('entries','readwrite');tx.objectStore('entries').delete(key);tx.oncomplete=tx.onerror=tx.onabort=()=>resolve();}catch(_){resolve();}});
        }
        async function keys() {
            await open();if(!db)return [];
            return new Promise(resolve=>{try{const request=db.transaction('entries').objectStore('entries').getAllKeys();request.onsuccess=()=>resolve(request.result);request.onerror=()=>resolve([]);}catch(_){resolve([]);}});
        }
        async function removeAll(list) {
            await open();if(!db||!list.length)return;
            return new Promise(resolve=>{try{const tx=db.transaction('entries','readwrite'),store=tx.objectStore('entries');for(const key of list)store.delete(key);tx.oncomplete=tx.onerror=tx.onabort=()=>resolve();}catch(_){resolve();}});
        }
        return {get,put,remove,keys,removeAll};
    }

    // 圖片及每則筆記各自以內容雜湊保存；大型物件再切成小段。
function createNotePreviewCache(cache,{maxBytes=48*1024*1024,pinned=()=>[]}={}){
    const key='preview-index-v1',prefix='preview-v1:';let entries=new Map(),ready=null,writing=Promise.resolve();
    async function initialize(){
        if(!ready)ready=(async()=>{const saved=await cache.get(key);if(Array.isArray(saved))for(const item of saved){if(item&&/^[a-f0-9]{64}$/.test(item.key)&&Number.isSafeInteger(item.bytes)&&item.bytes>0&&item.bytes<=500000)entries.set(item.key,item);}})();
        return ready;
    }
    function serial(fn){const job=writing.then(fn,fn);writing=job.catch(()=>{});return job;}
    async function put(items){
        await initialize();return serial(async()=>{
            const before=new Map(entries),now=Date.now(),writes=[];
            for(const item of items){entries.set(item.file.key,{key:item.file.key,bytes:item.file.bytes,used:now});writes.push([prefix+item.file.key,item.blob]);}
            let size=[...entries.values()].reduce((n,item)=>n+item.bytes,0);const keep=new Set(pinned()),removed=[];
            for(const item of [...entries.values()].sort((a,b)=>a.used-b.used)){
                if(size<=maxBytes)break;if(keep.has(item.key))continue;
                entries.delete(item.key);size-=item.bytes;removed.push(item.key);
            }
            if(!await cache.put([...writes,[key,[...entries.values()]]])){entries=before;return false;}
            for(const id of removed)await cache.remove(prefix+id);
            return true;
        });
    }
    async function get(file){
        await initialize();const blob=await cache.get(prefix+file.key)||await cache.get('binary:'+file.key);
        const item=entries.get(file.key);if(item)item.used=Date.now();return blob;
    }
    async function remove(id){await initialize();return serial(async()=>{entries.delete(id);await cache.remove(prefix+id);await cache.remove('binary:'+id);await cache.put([[key,[...entries.values()]]]);});}
    return {initialize,get,put,remove,has:id=>entries.has(id),size:()=>[...entries.values()].reduce((n,item)=>n+item.bytes,0)};
}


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
/* Source: 50-drive-transport.js */
/* Private Drive transport. Preview data never enters the editable original asset store. */
const noteDriveBoot = window.NOTE_CLOUD_BOOTSTRAP;
const noteDriveError = (message, code='DRIVE', retryable=true) => Object.assign(new Error(message),{code,retryable});
let noteDriveActive=0,noteDriveBackground=0;
const noteDriveQueue=[];
function noteDriveAbortError(){return noteDriveError('已停止舊雲端搬移，已完成的進度會保留。','CANCELLED',false);}
function noteDriveCheckSignal(signal){if(signal?.aborted)throw noteDriveAbortError();}
function noteDrivePump(){while(noteDriveActive<4&&noteDriveQueue.length){noteDriveQueue.sort((a,b)=>a.priority-b.priority);const index=noteDriveQueue.findIndex(job=>job.priority<10||noteDriveBackground<1&&noteDriveActive<3);if(index<0)break;const [job]=noteDriveQueue.splice(index,1);noteDriveActive++;if(job.priority>=10)noteDriveBackground++;job.start();}}
async function noteDriveRpc(action,body={},book=noteDriveBoot.book,signal,priority=0){
    noteDriveCheckSignal(signal);
    await new Promise((resolve,reject)=>{
        const cancel=()=>{const i=noteDriveQueue.indexOf(job);if(i>=0){noteDriveQueue.splice(i,1);reject(noteDriveAbortError());}};
        const job={priority,start:()=>{signal?.removeEventListener('abort',cancel);resolve();}};
        signal?.addEventListener('abort',cancel,{once:true});noteDriveQueue.push(job);noteDrivePump();
    });
    try{return await new Promise((resolve,reject)=>{
        let settled=false;
        const cancel=()=>finish(reject,noteDriveAbortError());
        const finish=(fn,value)=>{if(settled)return;settled=true;clearTimeout(timer);signal?.removeEventListener('abort',cancel);fn(value);};
        const timer=setTimeout(()=>finish(reject,noteDriveError('Google 雲端回覆逾時，本機草稿仍保留。','TIMEOUT')),120000);
        signal?.addEventListener('abort',cancel,{once:true});if(signal?.aborted){cancel();return;}
        // The old Apps Script server is replaced by direct Google Drive calls from this browser.
        noteDriveServer.call({...body,action,book}).then(value=>{
            if(!value||value.success!==true)return finish(reject,noteDriveError(value?.error||'雲端未確認操作。',value?.code,value?.retryable!==false));
            finish(resolve,value);
        },e=>finish(reject,noteDriveError(String(e?.message||e).slice(0,350),'RPC')));
    });}finally{noteDriveActive--;if(priority>=10)noteDriveBackground--;noteDrivePump();}
}

function createNoteDriveCloud(options){
    const {getAsset,loadAsset=async()=>undefined,installAsset,progress=()=>{}}=options;
    const prefix='note-local-asset:',enc=new TextEncoder(),dec=new TextDecoder('utf-8',{fatal:true});
    const cache=createNoteReadCache(options.space+'-drive-v2'),assets=new Map(),confirmed=new Set(),jobs=new Map(),previewJobs=new Map();
    const binaries=new Map(),previewValues=new Map(),encoded=new Map(),legacyReaders=new Map(),scopedLegacyReaders=new WeakMap(),restoredLegacy=new Set();
    let head={revision:null,pages:[],preload:[]},records=[],initialized=null,loaded=false,expected=null,transferred=0;
    const previewDisk=createNotePreviewCache(cache,{pinned:()=>head.preload.map(d=>d.key)});
    let mutations=Promise.resolve();
    function serialize(fn){const job=mutations.then(fn,fn);mutations=job.catch(()=>{});return job;}
    let previewTimer=null,previewDue=0,previewQueue=[],activePreviewBatches=0;
    function rememberPreview(key,value){previewValues.delete(key);previewValues.set(key,value);while(previewValues.size>40)previewValues.delete(previewValues.keys().next().value);return value;}
    const ids=value=>[...new Set((JSON.stringify(value).match(/note-local-asset:[a-zA-Z0-9-]+/g)||[]).map(s=>s.slice(prefix.length)))];
    const storedPages=new Set(),recordBytes=new WeakMap(),recordIds=new WeakMap(),decodedPages=new Map();let stateIds={records:null,list:[]},pageMemo=[];
    // Picture ids per note, worked out once per note object (saved notes are never changed in place).
    const idsOfRecords=list=>{const out=new Set();for(const record of list){let found=recordIds.get(record);if(!found){found=ids(record);recordIds.set(record,found);}for(const id of found)out.add(id);}return [...out];};
    const currentIds=()=>{if(stateIds.records!==records)stateIds={records,list:idsOfRecords(records)};return stateIds.list;};
    const sizeOf=record=>{let n=recordBytes.get(record);if(n===undefined){n=enc.encode(JSON.stringify(record)).length;recordBytes.set(record,n);}return n;};
    const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(s);};
    const un64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
    // Same text → same checksum: big pictures are not re-encoded and re-hashed on every save.
    const valueHashes=new Map();let valueHashChars=0;
    async function checksumOf(value){
        const known=valueHashes.get(value);if(known){valueHashes.delete(value);valueHashes.set(value,known);return known;}
        const result=await hash(enc.encode(value));
        if(value.length<=32*1024*1024){valueHashes.set(value,result);valueHashChars+=value.length;while(valueHashes.size>96||valueHashChars>96*1024*1024){const key=valueHashes.keys().next().value;valueHashChars-=key.length;valueHashes.delete(key);}}
        return result;
    }
    async function hash(bytes){if(!crypto?.subtle)throw noteDriveError('瀏覽器不支援安全校驗，請更新瀏覽器。','CRYPTO',false);return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');}
    async function parallel(items,fn,limit=3){let i=0,failed=null;const out=new Array(items.length);await Promise.all(Array.from({length:Math.min(limit,items.length)},async()=>{while(!failed&&i<items.length){const n=i++;try{out[n]=await fn(items[n],n);}catch(e){failed=e;}}}));if(failed)throw failed;return out;}
    async function initializeCache(){
        if(initialized)return initialized;
        initialized=(async()=>{const saved=await cache.get('snapshot');let data=null;
            if(typeof saved?.json==='string'){if(await hash(enc.encode(saved.json))===saved.hash){try{data=JSON.parse(saved.json);}catch(_){}}}
            else if(saved?.data&&await hash(enc.encode(JSON.stringify(saved.data)))===saved.hash)data=saved.data;
            if(data){head=data.head;records=data.records;for(const[id,d]of Object.entries(data.assets))assets.set(id,d);}
        await previewDisk.initialize();} )();return initialized;
    }
    /* The quick-start copy of the whole subject is written once the writer pauses (it turns every
       note into text, which held up typing when it ran right after each save). */
    let snapshotTimer=null;
    function saveSnapshot(){
        clearTimeout(snapshotTimer);
        snapshotTimer=setTimeout(async()=>{
            snapshotTimer=null;await noteTypingIdle();
            await new Promise(resolve=>typeof requestIdleCallback==='function'?requestIdleCallback(resolve,{timeout:3000}):setTimeout(resolve,50));
            if(snapshotTimer)return;   // a newer save is already waiting
            try{
                // Built a slice at a time so typing is never held up; stored as one text.
                const list=records,parts=[];
                for(let i=0;i<list.length;i+=150){const part=JSON.stringify(list.slice(i,i+150)).slice(1,-1);if(part)parts.push(part);await new Promise(resolve=>setTimeout(resolve,0));if(list!==records||snapshotTimer)return;}
                const json='{"head":'+JSON.stringify(head)+',"records":['+parts.join(',')+'],"assets":'+JSON.stringify(Object.fromEntries(assets))+'}';
                await cache.put([['snapshot',{json,hash:await hash(enc.encode(json))}]]);
            }catch(_){}
        },1500);
        return Promise.resolve();
    }
    async function checkedBlob(d,data){const bytes=typeof data==='string'?un64(data):new Uint8Array(await data.arrayBuffer());if(bytes.length!==d.bytes||await hash(bytes)!==d.key)throw noteDriveError('雲端檔案校驗失敗，未取代原內容。','CHECKSUM',false);return new Blob([bytes],{type:d.mime});}
    async function download(d,priority=0){
        if(binaries.has(d.key))return binaries.get(d.key);
        const saved=await cache.get('binary:'+d.key);
        if(saved instanceof Blob){try{const blob=await checkedBlob(d,saved);binaries.set(d.key,blob);return blob;}catch(_){await cache.remove('binary:'+d.key);}}
        const blob=await checkedBlob(d,await noteDriveServer.downloadBlob(d));await cache.put([['binary:'+d.key,blob]]);binaries.set(d.key,blob);
        // Bound in-memory raw binary cache; persistent cache remains available.
        while(binaries.size>8||[...binaries.values()].reduce((n,b)=>n+b.size,0)>32*1024*1024)binaries.delete(binaries.keys().next().value);
        return blob;
    }
    async function upload(blob,role,signal){
        noteDriveCheckSignal(signal);
        const key=await hash(await blob.arrayBuffer()),mime=blob.type||'application/octet-stream';
        noteDriveCheckSignal(signal);
        let result;
        try{result={file:await noteDriveServer.uploadBlob(blob,role,(done,total)=>{progress({phase:'保存新增原圖',completed:done,total,bytes:transferred+done});})};}
        catch(e){throw noteDriveError(e.message,e.code,e.retryable!==false);}
        transferred+=blob.size;
        noteDriveCheckSignal(signal);
        if(!result.file||result.file.key!==key||result.file.bytes!==blob.size)throw noteDriveError('原檔儲存確認不完整。','CHECKSUM',false);
        await cache.put([['binary:'+key,blob]]);return result.file;
    }
    async function makePreview(value){
        if(!/^data:image\//i.test(value))return null;
        const image=new Image();image.src=value;
        try{
            await noteImageReady(image);
            if(!image.naturalWidth||!image.naturalHeight)return null;
            let scale=Math.min(1,1280/image.naturalWidth,4096/image.naturalHeight,Math.sqrt(3000000/(image.naturalWidth*image.naturalHeight)));
            const canvas=document.createElement('canvas');let blob=null;
            // WebP where the browser can make it; otherwise (iPhone / Safari) JPEG. Shrink until it fits.
            for(let attempt=0;attempt<5;attempt++){
                canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));
                const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,canvas.width,canvas.height);
                blob=await new Promise(r=>canvas.toBlob(r,'image/webp',.86));
                if(!blob||blob.type!=='image/webp'){
                    ctx.globalCompositeOperation='destination-over';ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.globalCompositeOperation='source-over';
                    blob=await new Promise(r=>canvas.toBlob(r,'image/jpeg',.85));
                }
                if(blob&&blob.size<=490000)break;
                scale*=.72;
            }
            if(!blob||blob.size>500000)throw new Error('preview');
            const dimensions={width:image.naturalWidth,height:image.naturalHeight};canvas.width=canvas.height=1;
            return {blob,...dimensions};
        }catch(_){return null;}
    }
    /* Pictures saved without a preview (older iPhone uploads): make the preview here from the
       original, show it at once, and save it to the cloud so every device has it next time. */
    const repairs=new Map(),pendingRepairs=new Map();let repairTimer=0;
    function repairPreview(id,priority=0){
        if(repairs.has(id))return repairs.get(id);
        const job=(async()=>{
            const value=await ensureAsset(id,undefined,priority);
            const preview=await makePreview(value);
            if(!preview)throw noteDriveError('這張圖片無法產生預覽，點擊可讀取原圖。','NO_PREVIEW',false);
            const src='data:'+preview.blob.type+';base64,'+b64(new Uint8Array(await preview.blob.arrayBuffer()));
            void (async()=>{
                if(noteDriveServer.isReadOnly?.())return;
                const file=await upload(preview.blob,'preview');rememberPreview(file.key,src);
                pendingRepairs.set(id,{file,width:preview.width,height:preview.height});
                clearTimeout(repairTimer);repairTimer=setTimeout(()=>void saveRepairs().catch(()=>{}),4000);
            })().catch(()=>{});
            return src;
        })();
        repairs.set(id,job);job.catch(()=>repairs.delete(id));return job;
    }
    async function saveRepairs(){
        if(!loaded||!pendingRepairs.size)return;
        await serialize(async()=>{
            const changes=[];
            for(const[id,p]of pendingRepairs){const d=assets.get(id);if(d&&!d.preview&&d.kind!=='legacy')changes.push([id,{...d,preview:p.file,width:p.width,height:p.height}]);}
            pendingRepairs.clear();if(!changes.length)return;
            const previous=new Map(changes.map(([id])=>[id,assets.get(id)]));changes.forEach(([id,d])=>assets.set(id,d));
            try{await writeNow(records);}catch(e){previous.forEach((d,id)=>assets.set(id,d));throw e;}
            for(const[,d]of changes){encoded.set(d.valueHash,d);await cache.put([['encoded:'+d.valueHash,d]]);}
        });
    }
    async function encode(value,withPreview=true,depth=0,signal){
        noteDriveCheckSignal(signal);
        const valueHash=await checksumOf(value),cached=encoded.get(valueHash);
        if(cached&&(!withPreview||cached.preview||!/^data:image\//.test(value)))return cached;
        const saved=await cache.get('encoded:'+valueHash);
        if(saved&&(!withPreview||saved.preview||!/^data:image\//.test(value))){encoded.set(valueHash,saved);return saved;}
        if(depth>6)throw noteDriveError('圖片巢狀封裝過深。','IMAGE_FORMAT',false);
        let descriptor,blob;
        // Existing editor SVGs contain unchanged canonical base64 source images.
        // Keep literal slices so reconstruction is byte-for-byte identical.
        const embedded=/^data:image\/svg\+xml[;,]/i.test(value)&&!/^data:[^,]*;base64,/.test(value)?[...value.matchAll(/data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+/gi)]:[];
        if(embedded.length){
            const parts=[],sources=[];let offset=0;
            for(const match of embedded){parts.push(value.slice(offset,match.index));sources.push(await encode(match[0],false,depth+1,signal));offset=match.index+match[0].length;}
            parts.push(value.slice(offset));blob=new Blob([JSON.stringify({parts,sources})],{type:'application/json'});descriptor={kind:'svg-template',valueHash};
        }else if(/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(value)){
            const comma=value.indexOf(','),header=value.slice(0,comma+1),bytes=un64(value.slice(comma+1));
            if(b64(bytes)!==value.slice(comma+1))throw noteDriveError('圖片 base64 格式不正確。','IMAGE_FORMAT',false);
            blob=new Blob([bytes],{type:header.slice(5,header.indexOf(';'))});descriptor={kind:'data-url',valueHash,header};
        }else{
            let data;try{data=JSON.parse(value);}catch(_){}
            if(data&&typeof data.source==='string'&&/^data:image\//.test(data.source)&&JSON.stringify(data)===value){
                const source=await encode(data.source,false,depth+1,signal);delete data.source;
                // Retain property order exactly, including the source slot.
                const original=JSON.parse(value);original.source={noteDriveSource:source};blob=new Blob([JSON.stringify(original)],{type:'application/json'});descriptor={kind:'json-source',valueHash};
            }else{blob=new Blob([enc.encode(value)],{type:'text/plain'});descriptor={kind:'text',valueHash};}
        }
        descriptor.file=await upload(blob,'asset',signal);
        if(withPreview){const preview=await makePreview(value);noteDriveCheckSignal(signal);if(preview){descriptor.preview=await upload(preview.blob,'preview',signal);descriptor.width=preview.width;descriptor.height=preview.height;rememberPreview(descriptor.preview.key,'data:'+preview.blob.type+';base64,'+b64(new Uint8Array(await preview.blob.arrayBuffer())));}}
        encoded.set(valueHash,descriptor);await cache.put([['encoded:'+valueHash,descriptor]]);return descriptor;
    }
    async function decode(d,depth=0,priority=0){
        if(depth>6)throw noteDriveError('圖片封裝不正確。','IMAGE_FORMAT',false);
        const blob=await download(d.file,priority);let value;
        if(d.kind==='data-url')value=d.header+b64(new Uint8Array(await blob.arrayBuffer()));
        else if(d.kind==='svg-template'){const template=JSON.parse(await blob.text());value=template.parts[0];for(let i=0;i<template.sources.length;i++)value+=await decode(template.sources[i],depth+1,priority)+template.parts[i+1];}
        else if(d.kind==='json-source'){const body=JSON.parse(await blob.text());body.source=await decode(body.source.noteDriveSource,depth+1,priority);value=JSON.stringify(body);}
        else if(d.kind==='text')value=dec.decode(await blob.arrayBuffer());
        else throw noteDriveError('未知的原圖封裝。','IMAGE_FORMAT',false);
        if(await checksumOf(value)!==d.valueHash)throw noteDriveError('圖片重建校驗失敗，原筆記仍保留。','CHECKSUM',false);return value;
    }
    function legacyReader(){throw noteDriveError('舊版雲端已全部搬移完成，新版網站不再讀取舊雲端；可改用完整 JSON 備份補圖。','LEGACY_REMOVED',false);}
    async function ensureAsset(id,signal,priority=0){
        noteDriveCheckSignal(signal);
        if(jobs.has(id))return jobs.get(id);
        const job=(async()=>{
            await initializeCache();const d=assets.get(id);let value=getAsset(id)??await loadAsset(id);
            if(typeof value==='string'&&(!d||await checksumOf(value)===d.valueHash))return value;
            if(!d)throw noteDriveError('找不到完整原圖，已保留草稿。','LOCAL_ASSET',false);
            if(d.kind==='legacy'){
                const reader=legacyReader(d.sourceBook,signal);reader.adoptAssets({[id]:d.source});value=await reader.ensureAsset(id);
            }else value=await decode(d,0,priority);
            noteDriveCheckSignal(signal);
            installAsset(id,value);return value;
        })();jobs.set(id,job);try{return await job;}finally{jobs.delete(id);}
    }
    async function ensureAssetIds(list){await parallel([...new Set(list)],id=>ensureAsset(id));}
    async function receivePreviews(list){
        const checked=[];
        for(const item of list||[]){if(!item.data)continue;try{const blob=await checkedBlob(item.file,item.data);checked.push({file:item.file,blob});rememberPreview(item.file.key,'data:'+blob.type+';base64,'+item.data);}catch(_){/* A display preview cannot invalidate readable note text. */}}
        if(checked.length)await previewDisk.put(checked);
    }
    function schedulePreviews(delay=12){const due=Date.now()+delay;if(!previewTimer||due<previewDue){clearTimeout(previewTimer);previewDue=due;previewTimer=setTimeout(pumpPreviews,delay);}}
    function pumpPreviews(){
        previewTimer=null;
        while(activePreviewBatches<2&&previewQueue.length){
            previewQueue.sort((a,b)=>a.priority-b.priority);const background=previewQueue[0].priority>=10;
            if(background&&(activePreviewBatches||options.isBusy?.()||document.hidden)){schedulePreviews(500);break;}
            const items=[];let bytes=0;
            while(previewQueue.length&&items.length<12){const item=previewQueue[0];if((item.priority>=10)!==background||items.length&&bytes+item.file.bytes>1200000)break;previewQueue.shift();items.push(item);bytes+=item.file.bytes;item.started=true;}
            activePreviewBatches++;
            void(async()=>{
                try{const result=await noteDriveRpc('previews',{files:items.map(x=>x.file)},noteDriveBoot.book,undefined,background?10:1);await receivePreviews(result.files);for(const item of items){const value=previewValues.get(item.file.key);value?item.resolve(value):item.reject(noteDriveError('預覽暫時無法載入，點擊可讀取原圖。'));}}
                catch(e){items.forEach(item=>item.reject(e));}
                finally{activePreviewBatches--;if(previewQueue.length)schedulePreviews();}
            })();
        }
    }
    async function ensurePreview(id,{priority=0}={}){
        const d=assets.get(id);
        if(!d)return getAsset(id)??ensureAsset(id);
        if(!d.preview&&d.kind==='legacy')throw noteDriveError('舊原圖尚未搬移完成，點擊可先讀取原圖。','NO_PREVIEW',false);
        if(!d.preview)return repairPreview(id,priority);
        const p=d.preview;if(previewValues.has(p.key))return previewValues.get(p.key);
        if(previewJobs.has(p.key)){const existing=previewJobs.get(p.key);existing.priority=Math.min(existing.priority,priority);schedulePreviews();return existing.promise;}
        const entry={file:p,priority,started:false,promise:null};
        entry.promise=(async()=>{const cached=await previewDisk.get(p);if(cached instanceof Blob){try{const blob=await checkedBlob(p,cached);const src='data:'+blob.type+';base64,'+b64(new Uint8Array(await blob.arrayBuffer()));rememberPreview(p.key,src);if(!previewDisk.has(p.key))await previewDisk.put([{file:p,blob}]);return src;}catch(_){await previewDisk.remove(p.key);}}
            return new Promise((resolve,reject)=>{Object.assign(entry,{resolve,reject});previewQueue.push(entry);schedulePreviews();});})();
        previewJobs.set(p.key,entry);try{return await entry.promise;}finally{previewJobs.delete(p.key);}
    }
    async function prefetchPreviews(list){
        await previewDisk.initialize();const wanted=[...new Set(list)].filter(id=>assets.get(id)?.preview&&!previewValues.has(assets.get(id).preview.key)&&!previewDisk.has(assets.get(id).preview.key));
        const bytes=wanted.reduce((n,id)=>n+assets.get(id).preview.bytes,0);
        await Promise.allSettled(wanted.map(id=>ensurePreview(id,{priority:10})));return {bytes,images:wanted.length};
    }
    async function decodePage(item){
        const blob=await checkedBlob(item.file,item.data);let raw=blob;
        // Same checksum as a page already read in this visit: same notes, no need to unpack it again.
        const known=decodedPages.get(item.file.key);if(known&&known.records.length===item.file.count)return known;
        if(item.file.mime==='application/gzip'){if(typeof DecompressionStream==='undefined')throw noteDriveError('請更新瀏覽器以讀取壓縮文字。','CODEC',false);raw=await new Response(blob.stream().pipeThrough(new DecompressionStream('gzip'))).blob();}
        const page=JSON.parse(await raw.text());if(page.schema!==1||!Array.isArray(page.records)||!page.assets||page.records.length!==item.file.count)throw noteDriveError('筆記文字頁不完整。','CATALOG',false);
        if(!storedPages.has(item.file.key)){await cache.put([['page:'+item.file.key,{page,file:item.file,pageHash:await hash(enc.encode(JSON.stringify(page)))}]]);storedPages.add(item.file.key);}
        decodedPages.set(item.file.key,page);while(decodedPages.size>400)decodedPages.delete(decodedPages.keys().next().value);
        return page;
    }
    /* The notes and picture index of one version, checked, from the pages the backend returned. */
    async function contentOf(newHead,given){
        const pages=new Array(newHead.pages.length);
        for(const item of given||[])pages[item.index]=await decodePage(item);
        const missing=[];for(let i=0;i<pages.length;i++){if(pages[i])continue;const saved=await cache.get('page:'+newHead.pages[i].key);if(saved&&saved.file.proof===newHead.pages[i].proof&&await hash(enc.encode(JSON.stringify(saved.page)))===saved.pageHash)pages[i]=saved.page;else missing.push(i);}
        const groups=[];for(let i=0;i<missing.length;i+=8)groups.push(missing.slice(i,i+8));
        await parallel(groups,async indices=>{const response=await noteDriveRpc('pages',{revision:newHead.revision,indices});for(const item of response.pages)pages[item.index]=await decodePage(item);});
        const found=pages.flatMap(p=>p.records),index=Object.assign({},...pages.map(p=>p.assets));
        if(found.length!==newHead.count||new Set(found.map(n=>String(n.id))).size!==found.length||idsOfRecords(found).some(id=>!index[id]))throw noteDriveError('筆記索引不完整或有重複識別碼，未取代本機內容。','CATALOG',false);
        return {records:found,assets:index};
    }
    const lineage=h=>[...new Set([h?.previous,...(Array.isArray(h?.lineage)?h.lineage:[])].filter(Boolean))];
    const headInfo=()=>({revision:head.revision,lineage:lineage(head)});
    let replacedAssets=new Map(),absorbed=[];
    /* verify: 'saved' = read back right after a save (must be exactly the version just written).
       Otherwise: has the cloud a newer version than this device? If not, nothing is downloaded. */
    async function read({verify=false}={}){
        await initializeCache();
        const knownPreviews=(head.preload||[]).filter(d=>d?.key&&previewDisk.has(d.key)).map(d=>d.key);
        const result=await noteDriveRpc('read',{knownRevision:verify?null:head.revision,skipPreviews:loaded,verify,knownPreviews});
        const wanted=verify==='saved'?expected:null;expected=null;
        if(wanted&&result.head.revision!==wanted)throw noteDriveError('另一個裝置已修改雲端，正在合併。','CONFLICT');
        if(result.format!=='pharmacy-notes-drive-v2')throw noteDriveError('雲端版本不相容。','FORMAT',false);
        if(!result.unchanged){
            await receivePreviews(result.previews);
            const next=await contentOf(result.head,result.pages);
            replacedAssets=new Map(assets);
            head=result.head;records=next.records;assets.clear();for(const[id,d]of Object.entries(next.assets))assets.set(id,d);await saveSnapshot();
        }
        loaded=true;window.dispatchEvent(new CustomEvent('note-drive-state',{detail:state()}));return {packed:structuredClone(records),unchanged:!!result.unchanged,revision:head.revision};
    }
    /* ---------- several devices saving at the same time ---------- */
    /* How the cloud version just read relates to the version this device last had confirmed (`mine`).
       'skipped' = mine is not among the versions it was built on: another device saved at the same moment
       and its save went on top of the one before mine. `ancestor` = the last version both have in common. */
    function relate(mine,other=headInfo()){
        if(!mine?.revision||!other.revision||mine.revision===other.revision||other.lineage.includes(mine.revision))return {kind:'same'};
        const ancestor=(mine.lineage||[]).find(r=>r===other.revision||other.lineage.includes(r));
        return ancestor?{kind:'skipped',ancestor}:{kind:'same'};
    }
    async function peek(mine){
        const cloud=await noteDriveRpc('peek',{},noteDriveBoot.book,undefined,5);
        return {revision:cloud.revision,changed:!!cloud.revision&&cloud.revision!==head.revision,skipped:relate(mine,cloud).kind==='skipped',release:cloud.release||''};
    }
    /* Slow devices ask the others to hold their next save for a moment (see drive-server.js "Taking turns"). */
    const askTurn=()=>noteDriveRpc('askTurn'),endTurn=()=>noteDriveRpc('endTurn',{},noteDriveBoot.book,undefined,5);
    const othersTurn=async()=>(await noteDriveRpc('peek')).othersTurn>0;
    /* What the cloud has now, without changing anything on this device. */
    async function previewRemote(){
        const result=await noteDriveRpc('read',{knownRevision:head.revision,skipPreviews:true},noteDriveBoot.book,undefined,5);
        if(result.unchanged||!result.head?.revision)return null;
        return {revision:result.head.revision,...await contentOf(result.head,result.pages)};
    }
    /* An older or skipped version: {records, assets, lineage}, or null when its file is gone. */
    async function contentAt(revision,fileId=null){
        const result=await noteDriveRpc('version',{revision,fileId});if(!result.head)return null;
        const pages=[];for(const item of result.pages)pages.push(await decodePage(item));
        return {records:structuredClone(pages.flatMap(p=>p.records)),assets:Object.assign({},...pages.map(p=>p.assets)),lineage:lineage(result.head)};
    }
    const strays=async()=>(await noteDriveRpc('strays',{},noteDriveBoot.book,undefined,10)).strays;
    /* Picture entries of notes that were merged back in (the version just read may not list them). */
    function keepAssets(list,extra={}){for(const id of list){if(assets.has(id))continue;const d=extra[id]||replacedAssets.get(id);if(d)assets.set(id,d);}}
    function absorb(revision){if(revision&&!absorbed.includes(revision))absorbed.push(revision);}
    /* Daily check: pages Drive no longer has are forgotten here, so the next save sends them again. */
    async function missingPages(){
        const result=await noteDriveRpc('checkPages',{},noteDriveBoot.book,undefined,10);
        if(result.revision!==head.revision||!result.missing.length)return 0;
        const gone=new Set(result.missing);head={...head,pages:head.pages.filter(p=>!gone.has(p.key))};pageMemo=[];return gone.size;
    }
    /* Every save leaves a new copy of the changed text pages in this browser. Copies that the current version does not
       use any more are thrown away: only copies of what is in Drive (a page or picture that is needed again is simply
       downloaded again), never notes, drafts or anything that still has to be sent (those live in 60-persistence.js). */
    async function tidyCache(){
        return serialize(async()=>{
            if(!loaded||!head.revision)return 0;
            const hashes=value=>new Set(JSON.stringify(value??null).match(/[a-f0-9]{64}/g)||[]),pages=hashes(head.pages),pictures=hashes([head.preload,[...assets.values()]]);
            const old=(await cache.keys()).filter(k=>{const m=/^(page|binary):([a-f0-9]{64})$/.exec(k);return m&&!(m[1]==='page'?pages:pictures).has(m[2]);});
            await cache.removeAll(old);
            const gone=[...new Set(old.map(k=>k.slice(k.indexOf(':')+1)))].filter(key=>!pages.has(key)&&!pictures.has(key));
            for(const key of gone){storedPages.delete(key);decodedPages.delete(key);}
            await noteDriveServer.forgetPages(gone);
            return old.length;
        });
    }
    async function pageBlob(page){let blob=new Blob([JSON.stringify(page)],{type:'application/json'});if(blob.size>7*1024*1024)throw noteDriveError('單篇筆記文字超過 7 MB，請拆成數篇；圖片另存，不計入這個大小。','PAGE_TOO_LARGE',false);if(typeof CompressionStream!=='undefined'&&blob.size>4096){const zipped=await new Response(blob.stream().pipeThrough(new CompressionStream('gzip'))).blob();if(zipped.size<blob.size*.95)blob=new Blob([zipped],{type:'application/gzip'});}return blob;}
    function write(nextRecords,options){return serialize(()=>writeNow(nextRecords,options));}
    async function writeNow(nextRecords,{ignoreTurn=false}={}){
        if(!loaded)throw noteDriveError('請先完整讀取文字再儲存。','NOT_READY');
        const nextAssets={},list=idsOfRecords(nextRecords);transferred=0;
        await parallel(list,async id=>{
            const d=assets.get(id),value=getAsset(id);
            const matches=d&&(typeof value!=='string'||await checksumOf(value)===d.valueHash);
            if(matches&&!(d.kind==='legacy'&&restoredLegacy.has(id)&&typeof value==='string')){nextAssets[id]=d;return;}
            const original=value??await loadAsset(id);if(typeof original!=='string')throw noteDriveError('這張原圖尚未準備完成，草稿仍保留。','LOCAL_ASSET',false);
            nextAssets[id]=await encode(original);
        },2);
        // Fixed note-count pages avoid repartitioning the whole catalog on each keystroke.
        const groups=[];let group=[],size=0;
        for(const record of nextRecords){const length=sizeOf(record);if(group.length&&(group.length>=120||size+length>700000)){groups.push(group);group=[];size=0;}group.push(record);size+=length;}if(group.length)groups.push(group);
        // A page whose notes and pictures are the very same objects as last time is unchanged:
        // reuse it instead of turning it into text, compressing and checksumming it again.
        const memos=[];
        const pages=await parallel(groups,async (group,index)=>{
            const pageIds=idsOfRecords(group),assetRefs=pageIds.map(id=>nextAssets[id]);
            const memo=pageMemo.find(m=>m.refs.length===group.length&&m.assetRefs.length===assetRefs.length&&m.refs.every((r,i)=>r===group[i])&&m.assetRefs.every((d,i)=>d===assetRefs[i]));
            const reused=memo&&head.pages.find(p=>p.key===memo.key);
            if(reused){memos[index]=memo;return {file:reused};}
            const page={schema:1,records:group,assets:Object.fromEntries(pageIds.map(id=>[id,nextAssets[id]]))};
            const blob=await pageBlob(page),key=await hash(await blob.arrayBuffer()),previous=head.pages.find(p=>p.key===key);
            memos[index]={refs:[...group],assetRefs,key};
            if(previous)return {file:previous};
            if(blob.size<=260000)return {inline:{key,bytes:blob.size,mime:blob.type,data:b64(new Uint8Array(await blob.arrayBuffer()))}};
            return {file:await upload(blob,'catalog')};
        });
        const preload=[];for(const id of list){const p=nextAssets[id].preview;if(p&&!preload.some(d=>d.key===p.key))preload.push(p);if(preload.length===4)break;}
        progress({phase:'保存筆記文字',completed:0,total:1,bytes:transferred});
        const taken=[...absorbed],result=await noteDriveRpc('commit',{baseRevision:head.revision,pages,preload,absorbed:taken,ignoreTurn});pageMemo=memos.filter(Boolean);absorbed=absorbed.filter(r=>!taken.includes(r));
        head=result.head;records=structuredClone(nextRecords);assets.clear();for(const[id,d]of Object.entries(nextAssets)){assets.set(id,d);if(d.kind!=='legacy')restoredLegacy.delete(id);}expected=head.revision;
        await saveSnapshot();progress({phase:'已確認雲端版本',completed:1,total:1,bytes:transferred});window.dispatchEvent(new CustomEvent('note-drive-state',{detail:state()}));return result;
    }
    function state(){const list=currentIds(),remaining=list.filter(id=>assets.get(id)?.kind==='legacy').length;return {loaded,records:records.length,images:list.length,remaining,revision:head.revision};}
    async function importLegacy(signal){
        if(!loaded||records.length)throw noteDriveError('只可將舊雲端匯入空白科目，避免覆蓋現有筆記。','IMPORT',false);
        const reader=legacyReader(noteDriveBoot.book,signal),result=await reader.read();noteDriveCheckSignal(signal);
        if(result.packed){for(const[id,source]of Object.entries(reader.exportAssetDescriptors()))assets.set(id,{kind:'legacy',valueHash:source.key,sourceBook:noteDriveBoot.book,source});return {packed:result.packed};}
        return result;
    }
    async function matchBackupAssets(entries,signal){
        const byHash=new Map(),fingerprints={},aliases={},recovered=new Set();
        for(const[id,d]of assets){fingerprints[id]=d.valueHash;if(!byHash.has(d.valueHash))byHash.set(d.valueHash,[]);byHash.get(d.valueHash).push(id);}
        for(const[id,value]of entries){
            noteDriveCheckSignal(signal);const key=await checksumOf(value);fingerprints[id]=key;
            const matches=byHash.get(key)||[];
            for(const target of matches)if(assets.get(target)?.kind==='legacy'){installAsset(target,value);restoredLegacy.add(target);recovered.add(target);}
            if(matches.length)aliases[id]=matches[0];
        }
        return {aliases,fingerprints,recovered:recovered.size};
    }
    async function migrateOriginals(onProgress=()=>{},shouldStop=()=>false,signal){
        if(!loaded)throw noteDriveError('請先載入科目。');
        const pending=ids(records).filter(id=>assets.get(id)?.kind==='legacy'),failures=[];let done=0;
        for(let i=0;i<pending.length;i+=4){
            if(shouldStop())break;noteDriveCheckSignal(signal);
            const group=pending.slice(i,i+4),changes=[];let fatal=null;
            await parallel(group,async id=>{
                if(fatal)return;
                try{const value=await ensureAsset(id,signal);changes.push([id,await encode(value,true,0,signal)]);}
                catch(e){if(['LEGACY_PART_MISSING','PART','CHECKSUM'].includes(e.code))failures.push({id,message:e.message});else fatal=e;}
            },2);
            noteDriveCheckSignal(signal);
            if(changes.length)await serialize(async()=>{
                noteDriveCheckSignal(signal);
                const previous=new Map(changes.map(([id])=>[id,assets.get(id)]));changes.forEach(([id,d])=>assets.set(id,d));
                try{await writeNow(records);}catch(e){previous.forEach((d,id)=>assets.set(id,d));throw e;}
            });
            done+=changes.length;onProgress(done,pending.length,failures.length);window.dispatchEvent(new CustomEvent('note-drive-state',{detail:state()}));
            if(fatal)throw fatal;
        }
        return {...state(),failed:failures.length,failures};
    }
    const api={read,relate,peek,askTurn,endTurn,othersTurn,previewRemote,contentAt,strays,keepAssets,absorb,missingPages,tidyCache,headInfo,write,initializeCache,ensureAsset,ensureAssetIds,ensurePreview,prefetchPreviews,
        snapshotAssetDescriptors:list=>Object.fromEntries(list.filter(id=>assets.has(id)).map(id=>[id,assets.get(id)])),
        restoreAssetDescriptors:descriptors=>{for(const[id,d]of Object.entries(descriptors||{}))if(!assets.has(id))assets.set(id,d);},
        peekPreview:id=>previewValues.get(assets.get(id)?.preview?.key),previewBytes:id=>assets.get(id)?.preview?.bytes||0,
        primeRecords:()=>{},rememberRemoteIds:list=>list.forEach(id=>confirmed.add(id)),hasRemoteAsset:id=>assets.has(id)||confirmed.has(id),isSupported:()=>true,needsMigration:()=>false,
        legacyWrite:()=>{throw noteDriveError('此工作台只使用 Drive 新版儲存。','FORMAT',false);},state,importLegacy,migrateOriginals,matchBackupAssets,
        canReleaseAsset:id=>assets.has(id)&&assets.get(id).kind!=='legacy'&&!jobs.size,
        dimensions:id=>({width:assets.get(id)?.width,height:assets.get(id)?.height}),
        assetDescriptor:id=>assets.get(id),isBusy:()=>!!options.isBusy?.()};
    window.noteDriveCloud=api;return api;
}
function createNoteChunkCloud(options){return createNoteDriveCloud(options);}


/* Source: 60-persistence.js */
    // 草稿、離線快取與雲端佇列分開保存；讀取失敗時絕不以空陣列覆蓋雲端。
    const notePersistence = (() => {
        const $ = id => document.getElementById(id);
        const tokenPrefix = 'note-local-asset:';
        let hash = 2166136261;
        for (const c of (noteDriveBoot.workspace||noteDriveBoot.appUrl||SCRIPT_URL)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
        const scope = 'pharmacy-notes-drive-v2-' + noteDriveBoot.book + '-' + (hash >>> 0).toString(36);
        const tailKey = scope + ':draft';
        const assets = new Map(), byValue = new Map(), pendingAssets = new Map(), htmlCache = new WeakMap(), imageCache = new WeakMap(), packedNoteCache=new WeakMap();
        let db = null, dbError = '', localError = '', cloudError = '', loading = true, ready = false, dirty = false, running = false;
        let workspace = [], base = [], draft = null, stamp = 0, durableStamp = 0, seq = 0, ackSeq = 0, savingLocal = false;
        let captureTimer = null, checkpointTimer = null, syncTimer = null, retryTimer = null, retryCount = 0, firstDirtyAt = 0;
        let editSession = null, restoring = false, ending = false, lastCloudAt = '', lastLocalAt = '', tailSafe = false;
        let firstCaptureAt = 0, firstCheckpointAt = 0, tailStamp = -1, tailTimer = null;
        let initialized = false, lastStatus = '', lastDetailTimes = '', viewError = '', editorPending = false, capturePending = false;
        let cloudStage = '', uploadBytes = 0, originalUploadBytes = 0;
        const comparisonCache = new WeakMap();
        let chunkProgress = null;
        let cloudVerified = false, lastContentAt = '', upgradePending = false;
        let syncFinished = Promise.resolve();
        // The cloud version that `base` is the content of: {revision, lineage}.
        let baseHead = null, lastSyncAt = 0, openedSyncMs = 0, lastSaveMs = 0;
        const chunkCloud = createNoteChunkCloud({endpoint: SCRIPT_URL, space: scope,
            getAsset: id => assets.get(id),
            loadAsset: async id => {if(!db)return undefined;const value=await request(db.transaction('assets').objectStore('assets').get(id));if(typeof value==='string'){assets.set(id,value);byValue.set(value,id);}return value;},
            installAsset: (id,value) => { if (assets.get(id)!==value) {assets.set(id,value);pendingAssets.set(id,value);} byValue.set(value,id);void persist(); },
            progress: value => {chunkProgress=value;cloudStage=value.phase;uploadBytes=value.bytes;status();},
            isBusy:()=>running||dirty||editorPending
        });
        const uid = () => crypto.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
        const request = req => new Promise((resolve,reject) => { req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error); });
        const transaction = tx => new Promise((resolve,reject) => { tx.oncomplete=resolve; tx.onerror=tx.onabort=()=>reject(tx.error || new Error('本機寫入未完成')); });
        const stampNow = () => stamp = Math.max(Date.now(), stamp + 1);
        const nextTask = () => new Promise(resolve => setTimeout(resolve, 0));   // lets a waiting keystroke through
        async function sliced(items,fn){let start=performance.now();for(const item of items){fn(item);if(performance.now()-start>12){await nextTask();start=performance.now();}}}
        function asset(value) {
            if (!value) return value;
            let id=byValue.get(value);
            if (!id) { id=uid(); byValue.set(value,id); assets.set(id,value); pendingAssets.set(id,value); }
            return tokenPrefix+id;
        }
        function resolveAsset(value) {
            if (typeof value !== 'string' || !value.startsWith(tokenPrefix)) return value;
            const found=assets.get(value.slice(tokenPrefix.length));
            if (found == null && chunkCloud.hasRemoteAsset(value.slice(tokenPrefix.length))) return value;
            if (found == null) throw new Error('部分圖片草稿尚未完整寫入，已保留可用的備份');
            return found;
        }
        function packImages(clone, original = null) {
            const originals=original?.querySelectorAll('img');
            clone.querySelectorAll('img').forEach((img,index)=>{
                const real=originals?.[index] || img;
                let cache=imageCache.get(real); if (!cache) { cache={}; imageCache.set(real,cache); }
                for (const name of ['src','data-note-image-edit']) {
                    const value=real.getAttribute(name);
                    if (!value || value.startsWith(tokenPrefix) || (name==='src' && !value.startsWith('data:'))) continue;
                    if (cache[name]?.value !== value) cache[name]={value,token:asset(value)};
                    img.setAttribute(name,cache[name].token);
                }
            });
        }
        function unpackHtml(html) {
            if (!html?.includes(tokenPrefix)) return html || '';
            // token 僅由本程式寫入屬性值；替換時保留 HTML 屬性跳脫。
            return html.replace(/note-local-asset:([a-zA-Z0-9-]+)/g,(_,id)=>{
                const value=assets.get(id); if(value==null && chunkCloud.hasRemoteAsset(id))return tokenPrefix+id;
                if (value==null) throw new Error('部分圖片草稿尚未完整寫入');
                return escapeAttribute(value);
            });
        }
        function sameShape(a,b){
            if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
            const ak=Object.keys(a),bk=Object.keys(b);if(ak.length!==bk.length)return false;for(let i=0;i<ak.length;i++)if(ak[i]!==bk[i]||!sameShape(a[ak[i]],b[bk[i]]))return false;return true;
        }
        const packedTextCache=new Map();let packedTextSize=0;
        function rememberPackedText(source,text){
            if(source.length>2*1024*1024)return;
            packedTextCache.set(source,text);packedTextSize+=source.length+text.length;
            while(packedTextCache.size>8000||packedTextSize>48*1024*1024){const key=packedTextCache.keys().next().value;packedTextSize-=key.length+packedTextCache.get(key).length;packedTextCache.delete(key);}
        }
        function copyShape(value){if(!value||typeof value!=='object')return value;return Array.isArray(value)?value.map(copyShape):Object.fromEntries(Object.entries(value).map(([key,v])=>[key,copyShape(v)]));}
        function packNote(note) {
            if (isRecoveryCarrier(note)) return JSON.parse(JSON.stringify({...note,record:{...note.record,...(note.record.snapshot?{snapshot:packNote(note.record.snapshot)}:{})}}));
            const prior=packedNoteCache.get(note);if(prior&&sameShape(note,prior.source))return copyShape(prior.packed);
            const packed={...note};
            if (note.text) {
                let cached=htmlCache.get(note);
                if (!cached || cached.source!==note.text) {
                    // Same text → same packed text. Notes read back from the cloud are new objects each
                    // time, so look the text up by its content instead of parsing every note again.
                    let text=packedTextCache.get(note.text);
                    if(text===undefined){
                        const before=assets.size;
                        const t=document.createElement('template');t.innerHTML=sanitizeNoteHtml(note.text);packImages(t.content);text=t.innerHTML;
                        if(assets.size===before)rememberPackedText(note.text,text);
                    }else{packedTextCache.delete(note.text);packedTextCache.set(note.text,text);}
                    cached={source:note.text,text};htmlCache.set(note,cached);
                }
                packed.text=cached.text;
            }
            if (Array.isArray(note.images)) packed.images=note.images.map(src=>typeof src==='string'&&src.startsWith('data:')?asset(src):src);
            if (note.image?.startsWith?.('data:')) packed.image=asset(note.image);
            if (note.galleryImageEdits) packed.galleryImageEdits=Object.fromEntries(Object.entries(note.galleryImageEdits).map(([k,v])=>[k,typeof v==='string'&&v.startsWith(tokenPrefix)?v:asset(JSON.stringify(v))]));
            const result=JSON.parse(JSON.stringify(packed));packedNoteCache.set(note,{source:copyShape(note),packed:copyShape(result)});return result;
        }
        function unpackNote(note) {
            if (isRecoveryCarrier(note)) return {...note,record:{...note.record,...(note.record.snapshot?{snapshot:unpackNote(note.record.snapshot)}:{})}};
            const n={...note}; if (n.text) n.text=unpackHtml(n.text);
            if (Array.isArray(n.images)) n.images=n.images.map(resolveAsset);
            if (n.image) n.image=resolveAsset(n.image);
            if (n.galleryImageEdits) n.galleryImageEdits=Object.fromEntries(Object.entries(n.galleryImageEdits).map(([k,v])=>[k,typeof v==='string'?(resolveAsset(v).startsWith(tokenPrefix)?v:JSON.parse(resolveAsset(v))):v]));
            return n;
        }
        const packPayload = () => buildSavePayload().map(packNote);
        const unpackPayload = payload => payload.map(unpackNote);
        const same = (a,b) => a===b || sameShape(a,b) || JSON.stringify(a)===JSON.stringify(b);
        const stable = value => JSON.stringify(value, (_,v) => v && typeof v==='object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
        function comparable(note) {
            if (!note) return '';
            if (comparisonCache.has(note)) return comparisonCache.get(note);
            const n=unpackNote(note);
            if (n.text?.includes('<img')) {
                const t=document.createElement('template');t.innerHTML=n.text;
                for(const img of t.content.querySelectorAll('img')) {
                    const metadata=JSON.parse(img.getAttribute('data-note-image-edit'));
                    const identity=noteImageEditor.imageIdentity(img.getAttribute('src'),metadata);
                    img.setAttribute('src',identity?.key || noteImageEditor.sourceKey(img.getAttribute('src')||''));
                    if(identity&&!identity.plain)img.setAttribute('data-note-image-edit',stable({doc:identity.doc}));
                    else if(identity?.plain)img.removeAttribute('data-note-image-edit');
                }
                n.text=t.innerHTML;
            }
            if(n.galleryImageEdits||['images','galleryImages','pastedImages','uploadedImages','imageUrls'].some(name=>n[name]?.length)||n.image) {
                const edits={...n.galleryImageEdits};
                for(const name of ['images','galleryImages','pastedImages','uploadedImages','imageUrls','image']) {
                    const sources=name==='image'?[n.image]:n[name];if(!Array.isArray(sources))continue;
                    const values=sources.map(src=>{if(!src)return src;const key=noteImageEditor.galleryKey(src),metadata=edits[key],identity=noteImageEditor.imageIdentity(src,metadata);if(identity)delete edits[key];return 'note-comparable:'+stable({source:identity?.key||noteImageEditor.sourceKey(src),doc:identity&&!identity.plain?identity.doc:null});});
                    n[name]=name==='image'?values[0]:values;
                }
                n.galleryImageEdits=edits;
            }
            const result=stable(packNote(n));comparisonCache.set(note,result);return result;
        }
        function sameNote(a,b) {
            if(same(a,b))return true;
            try{return comparable(a)===comparable(b);}catch(_){return false;}
        }
        function matchesStoredNote(expected,actual) {
            if(!actual)return false;
            if(expected===actual||sameShape(expected,actual)||JSON.stringify(expected)===JSON.stringify(actual))return true;
            return Object.keys(expected).every(key=>stable(expected[key])===stable(actual[key]));
        }
        /* 「這台 812 則・雲端 812 則」: lets the owner see at a glance that nothing is missing. */
        const waitingNews=()=>remoteNews?remoteNews.added.length+remoteNews.changed.size:0;
        function countLine(at){
            const time=Math.max(Date.parse(lastCloudAt)||0,lastCheckOk),lines=[];
            if(cloudCount!=null)lines.push('這台 '+notesData.length+' 則・雲端 '+cloudCount+' 則');
            const waiting=waitingNews();if(waiting)lines.push('雲端有 '+waiting+' 則新的或改過的，按「更新畫面」就會出現');
            if(time)lines.push('最後確認：'+at(time));
            return lines.join('\n');
        }
        function status() {
            const protectedLocal=(tailSafe || durableStamp>=stamp)&&!capturePending;
            const imageDraft=typeof noteImageEditor!=='undefined'&&noteImageEditor.isOpen();
            const matched=cloudVerified&&ready&&seq===ackSeq&&!dirty&&!running&&!editorPending&&!capturePending&&!imageDraft;
            let text,kind;
            if (loading) { text=workspace.length?'已載入本機備份 · 背景檢查雲端':'正在讀取雲端…';kind='syncing'; }
            else if (viewError) {text='雲端已連線 · 畫面更新異常';kind='error';}
            else if (localError) {text='本機備份未完成';kind='error';}
            else if (cloudError) {text=stamp>0?(protectedLocal?'已存本機 · 雲端待重試':'雲端待重試 · 本機儲存中'):'雲端讀取失敗 · 待重試';kind='error';}
            else if (imageDraft) {text='圖片編輯中 · 尚未套用到雲端';kind='syncing';}
            else if (dirty || running || editorPending || capturePending) {const phase=cloudStage==='合併另一邊的修改'?'合併另一邊的修改…':cloudStage==='等另一台裝置先存'?'等另一台裝置先存…':cloudStage==='整理圖片資料'?'整理圖片…':cloudStage==='上傳筆記'?'上傳雲端中…':cloudStage==='確認雲端已保存內容'?'確認雲端內容…':'同步中…';text=protectedLocal?'已存本機 · '+phase:'正在儲存…';kind='syncing';}
            else if (matched) {text='雲端同步完成 · 已確認內容一致';kind='success';}
            else {text='已存本機 · 等待雲端內容確認';kind='syncing';}
            const key=kind+text;
            if (lastStatus!==key) {setSyncStatus(kind,text);lastStatus=key;}
            const hint=$('note-autosave-hint');
            if (hint) {
                const msg=imageDraft?'圖片編輯草稿會保留；套用圖片後自動同步。':`${protectedLocal?'本機草稿已儲存':'正在保存草稿…'}${cloudError?' · 雲端連線後會自動重試':dirty||running?' · 等待雲端同步':' · 編輯會自動儲存，關閉不會捨棄修改'}`;
                if (hint.textContent!==msg) hint.textContent=msg;
            }
            const headline=$('sync-detail-headline'),plain=$('sync-detail-plain');
            if (headline) {
                const at=t=>t?new Date(t).toLocaleTimeString('zh-TW',{hour:'numeric',minute:'2-digit',second:'2-digit'}):'';
                const [h,p]=loading?['正在讀取雲端…','先顯示這台裝置上的筆記，雲端讀完會自動更新。']
                    :kind==='error'&&/合併/.test(String(cloudError))?['⟳ 正在合併其他裝置的修改…','內容已經存在這台裝置，合併完成後會自動存到雲端。']
                    :kind==='error'?['⚠ 雲端暫時存不進去',(protectedLocal?'內容已經安全存在這台裝置，':'')+'網路恢復後會自動重試，也可以按「立即重試」。']
                    :imageDraft?['圖片編輯中','按圖片工作室的「套用」後，就會自動存到雲端。']
                    :matched?['✓ 全部已存到雲端',countLine(at)]
                    :['⟳ 正在存到雲端…',protectedLocal?'已經先存在這台裝置，不會遺失。':'正在保存，請稍候。'];
                if (headline.textContent!==h) headline.textContent=h;
                if (plain.textContent!==p) plain.textContent=p;
                headline.dataset.kind=kind;
                const retry=$('sync-retry'); if (retry) retry.hidden=matched||loading;
                const show=$('sync-news'); if (show) show.hidden=!matched||!waitingNews();
            }
            const detail=$('sync-detail-message');
            const detailText=viewError || localError || cloudError || (imageDraft?'圖片修改目前是本機草稿，套用到筆記後才會上傳雲端。':cloudStage?cloudStage+'…':loading?'正在檢查筆記文字更新，圖片會按需要讀取。':matched?'已重新讀取雲端內容並確認與目前筆記一致。':'目前內容尚未確認全部存到雲端；本機草稿會保留。');
            if (detail && detail.textContent!==detailText) detail.textContent=detailText;
            const size=$('sync-detail-size');
            const sizeText=chunkProgress?`本次新增傳輸 ${(uploadBytes/1000000).toFixed(2)} MB；${chunkProgress.phase}。原圖與畫記另外保存，不隨整本筆記重送。`:'Google Drive 私人儲存：文字與預覽優先，編輯或放大時才讀取原圖。';
            if(size && size.textContent!==sizeText)size.textContent=sizeText;
            const times=$('sync-detail-times');
            const timesKey=JSON.stringify([openedSyncMs,lastSaveMs,matched,imageDraft,lastContentAt,lastCloudAt,lastLocalAt]);
            if (times && timesKey!==lastDetailTimes) {lastDetailTimes=timesKey;times.textContent=`${openedSyncMs?'這次開網頁：'+(openedSyncMs/1000).toFixed(1)+' 秒同步完成\n':''}${lastSaveMs?'上次存檔：'+(lastSaveMs/1000).toFixed(1)+' 秒確認存進雲端\n':''}內容狀態：${matched?'已確認與雲端一致':imageDraft?'圖片草稿尚未套用':'尚待確認／同步'}\n最近內容修改：${lastContentAt?new Date(lastContentAt).toLocaleString('zh-TW'):'本次尚無內容修改'}\n雲端讀回確認：${lastCloudAt?new Date(lastCloudAt).toLocaleString('zh-TW'):'尚未確認'}\n本機快取寫入：${lastLocalAt?new Date(lastLocalAt).toLocaleTimeString('zh-TW'):'尚未完成'}（快取時間不代表有新的未同步內容）`;}

        }
        function installUi() {
            if ($('sync-details')) return;
            $('sync-status').tabIndex=0;
            document.body.insertAdjacentHTML('beforeend','<div id="sync-details" hidden><strong id="sync-detail-headline" class="sync-headline">自動儲存狀態</strong><p id="sync-detail-plain" class="sync-plain"></p><details class="sync-more"><summary>詳細資訊</summary><p id="sync-detail-message"></p><p id="sync-detail-size"></p><small id="sync-detail-times"></small></details><div class="sync-detail-actions"><button type="button" id="sync-news" hidden>更新畫面</button><button type="button" id="sync-retry">立即重試</button><button type="button" id="sync-backup">下載完整備份</button><button type="button" id="sync-text-backup">下載純文字備份</button><button type="button" id="sync-detail-close">關閉</button></div></div>');
            const toggle=()=>{$('sync-details').hidden=!$('sync-details').hidden;status();positionToolbarSyncDetails();};
            $('sync-status').addEventListener('click',toggle);$('sync-status').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}});
            $('sync-detail-close').onclick=()=>$('sync-details').hidden=true;
            $('sync-retry').onclick=()=>{capture();checkpoint();clearTimeout(retryTimer);retryCount=0;void synchronize(true);};
            $('sync-news').onclick=()=>void showCloudVersion();
            $('sync-backup').onclick=downloadBackup;
            $('sync-text-backup').onclick=downloadTextBackup;
        }
        let imageObserver=null,noteObserver=null,activeImageLoads=0,imageGeneration=0,scanTimer=null,warmTimer=null,warmingActive=false;
        let lookahead=Math.max(2400,innerHeight*3),scrollDirection=1,lastScrollY=scrollY,lastScrollTime=performance.now(),warmCursor=0,warmBytes=0,warmCount=0;
        let observerMargin='',warmIds=[];
        const queuedImages=new Map(),imageLoads=new WeakMap(),preparedImages=new Set(),preparedNotes=new Set(),nearNotes=new Set(),loadedImages=new Set();
        const imageSlots=new WeakMap(),recentImageSizes=new Map();
        const imageId=image=>image.dataset.cloudAsset||image.dataset.cloudOriginal;
        const validImageSize=size=>size&&Number.isFinite(size.width)&&Number.isFinite(size.height)&&size.width>0&&size.height>0;
        function readerImageSize(image,id){
            const cloud=chunkCloud.dimensions(id);
            if(validImageSize(cloud))return cloud;
            const remembered=recentImageSizes.get(id);if(remembered)return remembered;
            const attrs={width:Number(image.getAttribute('width')),height:Number(image.getAttribute('height'))};
            return validImageSize(attrs)?attrs:null;
        }
        function imageSlotChanged(image,size){
            const current=imageSlots.get(image);
            return validImageSize(size)&&(current?.width!==size.width||current?.height!==size.height);
        }
        function reserveImageSlot(image,size){
            imageSlots.set(image,size);image.dataset.readerImageSized='1';
            image.style.setProperty('--reader-image-width',size.width+'px');
            image.style.aspectRatio=size.width+'/'+size.height;
            if(!image.hasAttribute('width'))image.setAttribute('width',size.width);
            if(!image.hasAttribute('height'))image.setAttribute('height',size.height);
        }
        function readerLineAt(list){
            const bounds=list.getBoundingClientRect(),dock=document.getElementById('note-reader-dock')||document.getElementById('note-page-dock');
            const headerBottom=Math.max(0,document.querySelector('.top-bar')?.getBoundingClientRect().bottom||0);
            // Leave a newly opened page at its start until the reader scrolls into it.
            if(bounds.top>=headerBottom-1)return null;
            const top=headerBottom;
            const bottom=Math.min(innerHeight,bounds.bottom,dock&&!dock.hidden?dock.getBoundingClientRect().top:innerHeight);
            if(bottom-top<8||bounds.right<=bounds.left)return null;
            const middle=(bounds.left+bounds.right)/2;
            let fallback=null;
            for(const part of [.4,.23,.57,.08,.74,.9,.98]){
                const y=top+(bottom-top)*part,hit=document.elementFromPoint(middle,y);
                const content=hit?.closest('.note-content-area');if(!content||!list.contains(content))continue;
                const block=hit.closest('img,.note-title-display,p,li,td,th,blockquote,pre')||content;
                if(!fallback&&content.contains(block))fallback={node:block,box:block,top:block.getBoundingClientRect().top};
                if(!hit.closest('.note-text,.note-title-display')||hit.closest('img'))continue;
                const rect=content.getBoundingClientRect();
                for(const offset of [.09,.48,.83]){
                    const range=caretRangeFromPoint(rect.left+rect.width*offset,y),node=range?.startContainer;
                    if(node?.nodeType!==3||!node.data.trim()||!content.contains(node))continue;
                    const start=Math.min(range.startOffset,node.length-1);
                    range.setStart(node,start);range.setEnd(node,start+1);
                    const line=range.getBoundingClientRect();
                    if(line.height>0&&line.top<bottom&&line.bottom>top&&y>=line.top-6&&y<=line.bottom+6)return {node,box:range,top:line.top};
                }
            }
            return fallback;
        }
        function changeReaderImageLayout(images,apply){
            // Snapshot the live line only for mutations that can move visible content.
            // No saved scroll position survives a load, user scroll, or page turn.
            const list=scrollY>0&&!document.hidden&&!noteBrowse.isFlipping()&&!document.querySelector('.modal-overlay.active, .container[inert]')&&document.getElementById('note-list');
            const anchor=list&&images.some(image=>list.contains(image)&&image.getBoundingClientRect().top<innerHeight)?readerLineAt(list):null;
            apply();
            if(!anchor?.node.isConnected||!list.contains(anchor.node))return;
            // Measuring after layout also accounts for any native scroll anchoring already applied.
            const delta=anchor.box.getBoundingClientRect().top-anchor.top;
            if(Number.isFinite(delta)&&Math.abs(delta)>.5)window.scrollBy({top:delta,left:0,behavior:'instant'});
        }
        function resetRenderedImages(){
            imageGeneration++;imageObserver?.disconnect();noteObserver?.disconnect();imageObserver=noteObserver=null;observerMargin='';
            clearTimeout(scanTimer);clearTimeout(warmTimer);scanTimer=warmTimer=null;
            queuedImages.clear();preparedImages.clear();preparedNotes.clear();nearNotes.clear();loadedImages.clear();warmIds=[];warmCursor=warmBytes=warmCount=0;
        }
        function imageDistance(image){
            const rect=image.getBoundingClientRect();return rect.bottom<0?-rect.bottom:rect.top>innerHeight?rect.top-innerHeight:0;
        }
        function queueImage(image){
            if(!image.isConnected||!image.dataset.cloudAsset||imageLoads.has(image)||image.classList.contains('cloud-image-error'))return;
            const distance=imageDistance(image);queuedImages.set(image,distance);
        }
        function pumpImages(){
            if(noteBrowse.isFlipping())return;
            if(document.body.dataset.noteView==='home')return;
            if(!queuedImages.size)return;
            const sorted=[...queuedImages].filter(([image])=>image.isConnected).sort((a,b)=>a[1]-b[1]);
            queuedImages.clear();for(const pair of sorted)queuedImages.set(...pair);
            while(activeImageLoads<16&&queuedImages.size){
                const [image,distance]=queuedImages.entries().next().value;queuedImages.delete(image);
                if(!image.isConnected||!image.dataset.cloudAsset)continue;
                activeImageLoads++;
                hydrateRenderedImage(image,distance<innerHeight?0:2).catch(()=>{}).finally(()=>{activeImageLoads--;pumpImages();});
            }
        }
        function observeImages(){
            if(typeof IntersectionObserver==='undefined')return;
            const back=Math.max(1200,Math.round(lookahead*.45)),margin=scrollDirection>0?`${back}px 0px ${Math.round(lookahead)}px 0px`:`${Math.round(lookahead)}px 0px ${back}px 0px`;
            if(margin===observerMargin&&imageObserver)return;observerMargin=margin;
            imageObserver?.disconnect();noteObserver?.disconnect();
            imageObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting)queueImage(entry.target);else queuedImages.delete(entry.target);}pumpImages();},{rootMargin:margin});
            noteObserver=new IntersectionObserver(entries=>{
                for(const entry of entries){const note=entry.target;if(entry.isIntersecting){nearNotes.add(note);for(const image of [...note.querySelectorAll('img[data-cloud-asset]')].slice(0,8))queueImage(image);}else nearNotes.delete(note);}
                pumpImages();
            },{rootMargin:margin});
            for(const image of preparedImages)if(image.isConnected&&image.dataset.cloudAsset)imageObserver.observe(image);
            for(const note of preparedNotes)if(note.isConnected)noteObserver.observe(note);
        }
        function trimRenderedImages(){
            const distance=Math.max(6000,innerHeight*8);
            for(const image of loadedImages){
                if(!image.isConnected){loadedImages.delete(image);continue;}
                const note=image.closest('.note-item'),rect=(note||image).getBoundingClientRect();
                const far=rect.bottom < -distance||rect.top>innerHeight+distance;
                if(!far&&!(loadedImages.size>64&&imageDistance(image)>innerHeight*3))continue;
                const id=imageId(image);if(!id||!imageSlots.has(image))continue;
                image.dataset.cloudAsset=id;image.removeAttribute('src');image.classList.add('cloud-image-pending');
                const frame=image.closest('.note-image-frame');if(frame)frame.dataset.viewSrc=tokenPrefix+id;
                loadedImages.delete(image);imageObserver?.observe(image);
            }
        }
        function scheduleImageScan(){
            if(document.body.dataset.noteView==='home')return;
            if(scanTimer)return;scanTimer=setTimeout(()=>{
                scanTimer=null;observeImages();
                for(const note of nearNotes)for(const image of note.querySelectorAll('img[data-cloud-asset]')){
                    const rect=image.getBoundingClientRect();if(rect.top<innerHeight+lookahead&&rect.bottom>-lookahead)queueImage(image);
                }
                pumpImages();trimRenderedImages();
            },90);
        }
        function scheduleWarm(delay=1200){clearTimeout(warmTimer);warmTimer=setTimeout(warmPreviews,delay);}
        async function warmPreviews(){
            if(noteBrowse.isFlipping())return;
            warmTimer=null;if(warmingActive){scheduleWarm(400);return;}
            if(document.hidden||navigator.connection?.saveData||document.body.dataset.noteView==='home')return;
            if(running||dirty||editorPending){scheduleWarm(900);return;}
            const budget=(navigator.deviceMemory&&navigator.deviceMemory<=4?12:24)*1024*1024;
            if(warmBytes>=budget||warmCount>=240||warmCursor>=warmIds.length)return;
            const generation=imageGeneration,batch=warmIds.slice(warmCursor,warmCursor+12);warmCursor+=batch.length;warmingActive=true;
            try{const result=await chunkCloud.prefetchPreviews(batch);warmBytes+=result.bytes;warmCount+=result.images;}finally{warmingActive=false;if(generation===imageGeneration&&warmCursor<warmIds.length)scheduleWarm(120);else if(generation!==imageGeneration)scheduleWarm(1200);}
        }
        window.addEventListener('scroll',()=>{
            const now=performance.now(),delta=scrollY-lastScrollY,elapsed=Math.max(16,now-lastScrollTime);
            if(Math.abs(delta)>4)scrollDirection=delta>0?1:-1;
            const target=Math.max(innerHeight*3,2400,Math.min(8000,Math.abs(delta)/elapsed*1800+innerHeight*2));
            if(Math.abs(target-lookahead)>700)lookahead=target;
            lastScrollY=scrollY;lastScrollTime=now;scheduleImageScan();
        },{passive:true});
        window.addEventListener('resize',()=>{lookahead=Math.max(2400,innerHeight*3);scheduleImageScan();},{passive:true});
        document.addEventListener('visibilitychange',()=>{if(!document.hidden){scheduleImageScan();scheduleWarm(500);}});
        function prepareRenderedImages(root){
            if(root.id==='note-list'){
                for(const image of preparedImages)if(!image.isConnected){imageObserver?.unobserve(image);preparedImages.delete(image);queuedImages.delete(image);loadedImages.delete(image);}
                for(const note of preparedNotes)if(!note.isConnected){noteObserver?.unobserve(note);preparedNotes.delete(note);nearNotes.delete(note);}
            }
            const sizing=[],connected=[];
            root.querySelectorAll('img').forEach(image=>{
                const source=image.getAttribute('src')||'';
                if(!source.startsWith(tokenPrefix)&&!image.dataset.cloudAsset&&!image.dataset.cloudOriginal)return;
                if(source.startsWith(tokenPrefix)){image.dataset.cloudAsset=source.slice(tokenPrefix.length);image.removeAttribute('src');}
                preparedImages.add(image);const id=imageId(image),size=readerImageSize(image,id);
                if(imageSlotChanged(image,size))sizing.push([image,size]);
                if(image.dataset.cloudAsset&&!image.classList.contains('cloud-image-pending')){image.classList.add('cloud-image-pending');image.title='圖片會提前載入；點一下可讀取原圖';}
                if(image.isConnected)connected.push([image,id]);
            });
            if(sizing.length){
                const apply=()=>{for(const [image,size] of sizing)reserveImageSlot(image,size);};
                if(root.isConnected)changeReaderImageLayout(sizing.map(([image])=>image),apply);else apply();
            }
            if(!root.isConnected)return;
            for(const [image,id] of connected){
                const note=image.closest('.note-item');if(note)preparedNotes.add(note);
                if(chunkCloud.peekPreview(id)){const rect=(note||image).getBoundingClientRect();if(rect.top<innerHeight+lookahead&&rect.bottom>-lookahead)queueImage(image);}
            }
            observeImages();pumpImages();
            if(typeof IntersectionObserver==='undefined')for(const image of preparedImages)if(imageDistance(image)<lookahead)queueImage(image);
            const visibleIds=[...preparedImages].map(imageId),adjacentIds=noteBrowse.adjacentImageIds();
            warmIds=[...new Set([...visibleIds.slice(0,12),...adjacentIds,...visibleIds.slice(12)].filter(id=>chunkCloud.previewBytes(id)))];
            scheduleWarm();scheduleImageScan();
        }
        async function hydrateRenderedImage(image,priority=0){
            if(!image)return '';
            if(imageLoads.has(image))return imageLoads.get(image);
            const id=image.dataset.cloudAsset;if(!id)return image.getAttribute('src')||'';
            const generation=imageGeneration;
            const job=(async()=>{
                image.classList.remove('cloud-image-error');
                try{
                    const source=await chunkCloud.ensurePreview(id,{priority});
                    const decoded=new Image();decoded.src=source;await noteImageReady(decoded);
                    if(image.isConnected&&generation===imageGeneration&&imageId(image)===id){
                        const size=readerImageSize(image,id)||{width:decoded.naturalWidth,height:decoded.naturalHeight};
                        const changed=imageSlotChanged(image,size);
                        const apply=()=>{
                            if(changed)reserveImageSlot(image,size);
                            image.dataset.cloudOriginal=id;image.loading='eager';image.src=source;
                            image.classList.remove('cloud-image-pending','cloud-image-error');delete image.dataset.cloudAsset;
                            image.title='點一下讀取原圖並放大';imageObserver?.unobserve(image);loadedImages.add(image);
                            const frame=image.closest('.note-image-frame');if(frame)frame.dataset.viewSrc=source;
                        };
                        if(changed||!imageSlots.has(image))changeReaderImageLayout([image],apply);else apply();
                        if(validImageSize(size)){
                            recentImageSizes.delete(id);recentImageSizes.set(id,size);
                            if(recentImageSizes.size>512)recentImageSizes.delete(recentImageSizes.keys().next().value);
                        }
                    }
                    return source;
                }catch(e){if(image.isConnected&&generation===imageGeneration){image.classList.add('cloud-image-error');image.title='預覽暫時無法讀取；點一下可重試原圖，文字與同步仍可使用。';imageObserver?.unobserve(image);}throw e;}
            })();imageLoads.set(image,job);try{return await job;}finally{imageLoads.delete(image);}
        }
        async function renderedImageSource(element) {
            const image=element.matches('img')?element:element.querySelector('img');
            try{const id=image?.dataset.cloudOriginal||image?.dataset.cloudAsset;return id?await chunkCloud.ensureAsset(id):await hydrateRenderedImage(image);}catch(e){showPreviewModeToast('這張圖片尚未載入，請稍後再點一次重試。');return '';}
        }
        async function prepareNoteForEditing(note) {
            // Changed on another device and not shown here yet: update first, so the editor opens with the newest text.
            const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
            if(checkingCloud&&Date.now()-lastCheckOk>60000)await Promise.race([checkingCloud,pause(900)]);
            if(remoteNews?.changed.has(note.id)&&!running){await Promise.race([synchronize(true),pause(2500)]);note=notesData.find(n=>n.id===note.id)||note;}
            return packNote(note);
        }
        async function resolveEditorValue(value){return typeof value==='string'&&value.startsWith(tokenPrefix)?chunkCloud.ensureAsset(value.slice(tokenPrefix.length)):value;}
        const searchIdMemo=new WeakMap();
        function noteTokenIds(note){
            const memo=searchIdMemo.get(note);
            if(memo&&memo.text===note.text&&memo.images===note.images&&memo.image===note.image&&memo.edits===note.galleryImageEdits)return memo.ids;
            const ids=tokenIds(packNote(note));searchIdMemo.set(note,{text:note.text,images:note.images,image:note.image,edits:note.galleryImageEdits,ids});return ids;
        }
        function imageSearchIds(note){return noteTokenIds(note).filter(id=>{const d=chunkCloud.assetDescriptor(id);return d&&(d.preview||d.kind==='data-url'&&/^image\//.test(d.file?.mime||''));});}

        async function openDatabase() {
            const req=indexedDB.open(scope,1);
            req.onupgradeneeded=()=>{req.result.createObjectStore('state');req.result.createObjectStore('assets');};
            db=await request(req);db.onversionchange=()=>db.close();
        }
        function tokenIds(value) {
            const ids=new Set();
            function visit(item){
                if(typeof item==='string'){for(const match of item.matchAll(/note-local-asset:([a-zA-Z0-9-]+)/g))ids.add(match[1]);}
                else if(Array.isArray(item))item.forEach(visit);
                else if(item&&typeof item==='object')for(const[key,child]of Object.entries(item)){visit(key);visit(child);}
            }
            visit(value);return [...ids];
        }
        function writeTail() {
            clearTimeout(tailTimer);tailTimer=null;
            if (tailSafe && tailStamp===stamp) return;
            // The copy in this browser's database already has this exact version: the extra
            // synchronous copy (the whole subject as text) is not needed and only made typing stutter.
            if (db && !dbError && durableStamp>=stamp) return;
            tailSafe=false;
            try {
                const missing=tokenIds([workspace,base,draft]).filter(id=>pendingAssets.has(id));
                let length=0;const embedded={};
                for (const id of missing) {length+=assets.get(id).length;if(length>750000) break;embedded[id]=assets.get(id);}
                const complete=missing.every(id=>id in embedded);
                if(!complete)return; // 等 IndexedDB 寫完大圖後，才發布指向該圖片的新草稿版本。
                localStorage.setItem(tailKey,JSON.stringify({stamp,draft,workspace,base,baseHead,dirty,lastCloudAt,lastContentAt,verificationVersion:upgradePending?2:3,assets:complete?embedded:{}}));
                tailSafe=complete;tailStamp=stamp;tailLeft=true;
            } catch (_) { /* IndexedDB 可容納大圖；同步寫入失敗時由離開頁面保護補上。 */ }
        }
        /* That synchronous copy is the whole subject as text (often several MB) in the browser's small settings storage
           (about 5 MB for the whole site). Left behind, it fills it up, and then no choice can be remembered any more and the
           Google sign-in is lost on every reload. So it goes as soon as this browser's database has the same or a newer version. */
        let tailLeft=true;
        const tailStampOf=text=>Number(/^\{"stamp":(\d+)/.exec(text||'')?.[1]||0);
        function dropTail(){
            if(!tailLeft||pendingAssets.size)return;
            try{const text=localStorage.getItem(tailKey);if(text&&tailStampOf(text)>durableStamp)return;if(text)localStorage.removeItem(tailKey);tailLeft=false;}catch(_){}
        }
        /* The other subjects' copies: only when their own database really has that version. */
        async function dropOtherTails(){
            for(const key of Object.keys(localStorage)){
                if(key===tailKey||!/^pharmacy-notes-drive-v2-.+:draft$/.test(key))continue;
                try{
                    const text=localStorage.getItem(key),name=key.slice(0,-6),value=JSON.parse(text);
                    if(Object.keys(value.assets||{}).length||indexedDB.databases&&!(await indexedDB.databases()).some(d=>d.name===name))continue;
                    const req=indexedDB.open(name,1);req.onupgradeneeded=()=>req.transaction.abort();
                    const other=await request(req);
                    try{
                        const store=other.transaction('state').objectStore('state'),[full,typed]=await Promise.all([request(store.get('current')),request(store.get('current-draft'))]);
                        if(full&&Math.max(full.stamp||0,typed?.stamp||0)>=(value.stamp||0)&&localStorage.getItem(key)===text)localStorage.removeItem(key);
                    }finally{other.close();}
                }catch(_){/* kept */}
            }
        }
        // While typing only the open note's draft changes. Writing the whole subject (every note) to
        // this device on each pause made typing stutter in big subjects, so then only the draft is
        // written ('current-draft'); the whole state is written again as soon as any note changes.
        let lastFullWrite=null,fullPersistWanted=false,forceFullPersist=false;
        function scheduleFullPersist(){
            if(fullPersistWanted)return;fullPersistWanted=true;
            const run=()=>{if(savingLocal){setTimeout(run,100);return;}void persist();};
            void noteTypingIdle(1200,8000).then(()=>{fullPersistWanted=false;forceFullPersist=true;run();});
        }
        async function persist() {
            if (savingLocal || !db) {if(!db&&dbError){localError=dbError;status();}return;}
            savingLocal=true;
            const savedStamp=stamp, pending=[...pendingAssets], saved={workspace,base,baseHead,draft,dirty,stamp,lastCloudAt,lastContentAt,verificationVersion:upgradePending?2:3};
            const core=[workspace,base,baseHead,dirty,lastCloudAt,lastContentAt,saved.verificationVersion];
            let draftOnly=!!lastFullWrite&&core.every((value,i)=>value===lastFullWrite[i]);
            // Typing in the open note: its draft is enough to restore the text right now; the whole
            // subject is written as soon as the typing pauses.
            if(!draftOnly&&!forceFullPersist&&lastFullWrite&&draft&&editSession&&noteTypingActive()){draftOnly=true;scheduleFullPersist();}
            try {
                const tx=db.transaction(['state','assets'],'readwrite'),done=transaction(tx);
                for(const [id,value] of pending)tx.objectStore('assets').put(value,id);
                if(draftOnly)tx.objectStore('state').put({draft,stamp:savedStamp},'current-draft');
                else tx.objectStore('state').put(saved,'current');
                await done;
                if(!draftOnly){lastFullWrite=core;forceFullPersist=false;}
                for(const [id,value]of pending)if(pendingAssets.get(id)===value)pendingAssets.delete(id);
                durableStamp=Math.max(durableStamp,savedStamp);lastLocalAt=new Date().toISOString();localError='';dropTail();
                // IndexedDB is already durable; the synchronous fallback waits for a pause in typing.
            } catch(e) {lastFullWrite=null;writeTail();localError='瀏覽器的本機空間不足或無法寫入，請用「下載備份」保留內容。';}
            finally {savingLocal=false;if(!editSession&&!running&&!pendingAssets.size){for(const[id,value]of assets){if(value.length>100000&&chunkCloud.canReleaseAsset(id)){assets.delete(id);if(byValue.get(value)===id)byValue.delete(value);}}}status();if(savedStamp!==stamp)setTimeout(()=>void persist(),100);}
        }
        function touch() {
            stampNow();tailSafe=false;clearTimeout(tailTimer);
            if(!db)writeTail();else tailTimer=setTimeout(writeTail,1500);
            void persist();status();
        }
        function capture() {
            clearTimeout(captureTimer);captureTimer=null;firstCaptureAt=0;
            if (restoring || !editSession || !$('noteModal').classList.contains('active')) return;
            const imageDraft=noteImageEditor.exportDraft?.();capturePending=false;
            const next={id:editingNoteId||editSession.id,isNew:editSession.isNew,title:$('note-title-input').value,text:serializeEditorContent({prepare:false,packAssets:true}),images:currentPastedImages.map(src=>src.startsWith('data:')?asset(src):src),galleryImageEdits:Object.fromEntries(Object.entries(noteImageEditor.galleryData()).map(([k,v])=>[k,typeof v==='string'&&v.startsWith(tokenPrefix)?v:asset(JSON.stringify(v))])),categoryIds:[...pendingCategoryIds],createdAt:editSession.createdAt,original:editSession.original?packNote(editSession.original):null,seen:editSession.seen||null,imageEditor:packImageDraft(imageDraft)};
            if(sameShape(next,draft)){status();return;}draft=next;
            touch();
        }
        function packImageDraft(value){if(!value)return null;return {...value,source:value.source.startsWith(tokenPrefix)?value.source:asset(value.source),...(value.images?{images:Object.fromEntries(Object.entries(value.images).map(([id,source])=>[id,source.startsWith(tokenPrefix)?source:asset(source)]))}:{})};}
        function unpackImageDraft(value){if(!value)return null;return {...value,source:resolveAsset(value.source),...(value.images?{images:Object.fromEntries(Object.entries(value.images).map(([id,source])=>[id,resolveAsset(source)]))}:{})};}
        function changed() {
            if (!initialized || restoring || !editSession) return;
            editorPending=true;capturePending=true;clearTimeout(tailTimer);tailTimer=null;status();
            const now=Date.now();if(!firstCaptureAt)firstCaptureAt=now;if(!firstCheckpointAt)firstCheckpointAt=now;
            clearTimeout(captureTimer);captureTimer=setTimeout(capture,Math.max(0,Math.min(180,1000-(now-firstCaptureAt))));
            clearTimeout(checkpointTimer);checkpointTimer=setTimeout(checkpoint,Math.max(0,Math.min(1200,8000-(now-firstCheckpointAt))));
        }
        function begin() {
            if (restoring) return;
            clearTimeout(captureTimer);clearTimeout(checkpointTimer);
            const original=editingNoteId?notesData.find(n=>n.id===editingNoteId):null;
            editSession={id:editingNoteId||('note-'+uid()),isNew:!original,createdAt:original?.createdAt||new Date().toISOString(),original:original?{...original}:null,historyRecorded:false};
            capture();
            if(original&&draft){editSession.seen={note:contentFields(packNote(original)),shown:contentFields({...draft,title:cleanNoteTitle(draft.title)})};draft.seen=editSession.seen;}
        }
        function checkpoint() {
            clearTimeout(checkpointTimer);checkpointTimer=null;firstCheckpointAt=0;
            if (!editSession || restoring || !$('noteModal').classList.contains('active') || noteImageEditor.isOpen()) return;
            saveCurrent({automatic:true,close:false});
        }
        const contentFields=n=>({title:n.title||'',text:n.text||'',images:n.images||[],galleryImageEdits:n.galleryImageEdits||{},categoryIds:n.categoryIds||[]});
        /* The open note was changed on another device and merged in while the editor still shows this device's
           text. Join both instead of writing the editor's text over the other device's lines. */
        function joinOutsideChange(existing,next){
            const seen=editSession.seen;if(!existing||!seen)return null;
            const stored=contentFields(packNote(existing));if(sameShape(stored,seen.note))return null;
            const joined=noteMerge.notes(seen.shown,contentFields(packNote(next)),stored);
            if(joined.clash){noteRecovery.keepOther(existing);noteCloudNews.clash(1);}
            return joined.note;
        }
        function saveCurrent({automatic=false,close=true}={}) {
            if (noteImageEditor.isOpen()) return;
            if (!editSession) begin();
            capture();if(!draft)return;
            const text=unpackHtml(draft.text),title=cleanNoteTitle(draft.title),existing=notesData.find(n=>n.id===draft.id);
            const empty=!title&&!$('modal-text').textContent.trim()&&!currentPastedImages.length&&(!text||text==='<br>'||text==='<div><br></div>');
            if (empty&&!existing) {editorPending=false;status();if(!automatic)alert('請至少輸入文字或附上一張圖片！');return;}
            const now=new Date().toISOString();
            const next={...(existing||{}),id:draft.id,title,text:empty?'':text,images:[...currentPastedImages],galleryImageEdits:noteImageEditor.galleryData(),categoryIds:pendingCategoryIds.filter(id=>getCategoryById(id)),starred:existing?.starred||false,createdAt:existing?.createdAt||editSession.createdAt};
            for(const name of ['image','imageAnnotations','galleryImages','pastedImages','uploadedImages','imageUrls'])delete next[name];
            // Capture already sanitized this exact DOM; reuse its packed HTML for the checkpoint.
            htmlCache.set(next,{source:next.text,text:draft.text});
            const shown=contentFields(packNote(next)),joined=joinOutsideChange(existing,next);
            let packedText=draft.text;
            if(joined){
                Object.assign(next,unpackNote(joined));packedText=joined.text;
                htmlCache.set(next,{source:next.text,text:packedText});
            }
            const comparison=n=>[n?.title||'',n?.text||'',n?.images||[],n?.galleryImageEdits||{},n?.categoryIds||[]];
            let updated=false;
            if(!existing||(!sameShape(comparison(existing),comparison(next))&&!sameNote(packNote(existing),packNote(next)))){
                if(existing)noteRecovery.beforeEdit(existing,editSession);
                next.updatedAt=now;const index=notesData.findIndex(n=>n.id===next.id);if(index<0)notesData.push(next);else notesData[index]=next;
                // 同一份 DOM 的緊湊 HTML 可重用，避免每次鍵入重新解析大圖。
                htmlCache.set(next,{source:next.text,text:packedText});updated=true;
            }
            editingNoteId=next.id;draft.id=next.id;
            editSession.seen={note:contentFields(packNote(notesData.find(n=>n.id===next.id)||next)),shown};draft.seen=editSession.seen;
            editorPending=false;
            if (!automatic) recordHistory();
            if(updated||!automatic)queueSave(automatic?null:100);
            status();
            if(close){const id=next.id;finishSession();ending=true;closeModal();ending=false;filterNotes();focusSavedNoteAfterSave(id);}
        }
        function recordHistory() {
            if(!editSession||editSession.historyRecorded)return;
            const current=notesData.find(n=>n.id===(editingNoteId||editSession.id));
            if(current&&(!editSession.original||!sameNote(packNote(current),packNote(editSession.original)))) {
                addHistoryRecord(editSession.isNew?'新增':'編輯',current,'自動儲存筆記');editSession.historyRecorded=true;
            }
        }
        function finishSession() {
            const closedId=draft?.id||editingNoteId||editSession?.id;
            // After everything around the closing editor is done (題目暫存區 waits for this).
            if(closedId)setTimeout(()=>window.dispatchEvent(new CustomEvent('note-editor-closed',{detail:{id:closedId}})),0);
            clearTimeout(captureTimer);clearTimeout(checkpointTimer);firstCaptureAt=firstCheckpointAt=0;draft=null;editSession=null;editorPending=capturePending=false;touch();
        }
        function closing() {
            if(ending||restoring||!editSession)return;
            saveCurrent({automatic:true,close:false});recordHistory();queueSave(100);finishSession();filterNotes();
        }
        function queueSave(delay=null) {
            if(restoring)return;
            const next=packPayload();
            if(sameShape(next,workspace)){
                if(dirty&&delay!=null){clearTimeout(syncTimer);syncTimer=setTimeout(()=>void synchronize(),delay);}
                return;
            }
            // Unchanged notes keep their objects, so the save only re-processes the notes that changed.
            const previous=new Map(workspace.map(n=>[n?.id,n]));
            workspace=next.map(n=>{const old=previous.get(n?.id);return old&&sameShape(n,old)?old:n;});seq++;dirty=true;cloudVerified=false;lastContentAt=new Date().toISOString();if(!firstDirtyAt)firstDirtyAt=Date.now();touch();
            const quiet=delay??500,max=8000;
            // The first save after a pause goes out quickly; while the same note is still being written, at most one every 6 seconds.
            const spacing=delay==null&&editSession?Math.max(0,lastSyncAt+6000-Date.now()):0;
            clearTimeout(syncTimer);syncTimer=setTimeout(()=>void synchronize(),Math.max(spacing,0,Math.min(quiet,max-(Date.now()-firstDirtyAt))));
        }
        const YIELD_MS=40000,SLOW_TRY_MS=6000;let yieldingSince=0,turnAsked=false;   // letting a slower device save first
        async function fetchBackend(method='GET',payload=null,packed=null,verify=false) {
            if (method==='GET') {
                return (await chunkCloud.read({verify})).packed;
            }
            if(chunkCloud.isSupported()) return chunkCloud.write(packed || payload.map(packNote),{ignoreTurn:!!yieldingSince&&Date.now()-yieldingSince>=YIELD_MS});
            return chunkCloud.legacyWrite(payload);
        }
        function merge(local,old,remote) {
            const oldMap=new Map(old.map(n=>[n.id,n])),localMap=new Map(local.map(n=>[n.id,n])),result=new Map(remote.map(n=>[n.id,n]));
            // A save timestamp alone is not a competing edit. Keep strict readback
            // verification unchanged; this comparison is only for merging notes.
            const sameContent=(a,b)=>sameNote(a,b)||!!(a&&b&&sameNote({...a,updatedAt:undefined},{...b,updatedAt:undefined}));
            const cloudCategories=remote.find(n=>n.id===CATEGORY_SYSTEM_ID)?.records||[];
            let conflicts=0;
            function preserveCloudVersion(note) {
                const existing=[...result.values(),...localMap.values()].some(carrier=>isRecoveryCarrier(carrier)&&!carrier.record.removedAt&&carrier.record.kind==='version'&&carrier.record.noteId===note.id&&sameContent(carrier.record.snapshot,note));
                if(existing)return;
                const versionId=uid(),now=new Date().toISOString(),id=NOTE_RECOVERY_ID+':'+versionId;
                result.set(id,{id,_type:'system-recovery',record:{id:versionId,noteId:note.id,kind:'version',source:'sync-conflict',capturedAt:now,updatedAt:now,reason:'同步差異：另一份雲端修改；原筆記保留本機內容',snapshot:structuredClone(note),index:remote.indexOf(note),categories:structuredClone(cloudCategories.filter(category=>(note.categoryIds||[]).includes(category.id)))}});
                conflicts++;
            }
            for(const [id,n]of localMap){
                if(sameContent(n,oldMap.get(id)))continue;
                const cloud=result.get(id),baseline=oldMap.get(id);
                if(isRecoveryCarrier(n)) {
                    const localTime=Date.parse(n.record.updatedAt||n.record.capturedAt)||0,remoteTime=Date.parse(cloud?.record?.updatedAt||cloud?.record?.capturedAt)||0;
                    if(!cloud||localTime>=remoteTime)result.set(id,n);continue;
                }
                if(id===CATEGORY_SYSTEM_ID){
                    const prior=new Map((baseline?.records||[]).map(item=>[item.id,item])),localItems=new Map((n.records||[]).map(item=>[item.id,item])),items=new Map((cloud?.records||[]).map(item=>[item.id,item]));
                    for(const[key,item]of localItems)if(!same(item,prior.get(key)))items.set(key,item);
                    for(const[key,item]of prior)if(!localItems.has(key)&&same(items.get(key),item))items.delete(key);
                    result.set(id,{...n,records:[...items.values()]});continue;
                }
                if(id===DRAW_LOG_SYSTEM_ID){
                    // 抽取記錄: one entry per draw; keep both devices' draws, newer edit of the same draw wins.
                    const items=new Map((cloud?.records||[]).map(x=>[x.id,x]));
                    for(const x of n.records||[]){const c=items.get(x.id);if(!c||(Date.parse(x.updatedAt)||0)>=(Date.parse(c.updatedAt)||0))items.set(x.id,x);}
                    result.set(id,{...n,records:[...items.values()]});continue;
                }
                if(id===HISTORY_SYSTEM_ID){
                    const items=new Map((cloud?.records||[]).map(x=>[x.id,x]));for(const x of n.records||[])items.set(x.id,x);result.set(id,{...n,records:[...items.values()]});continue;
                }
                if(cloud&&!sameContent(cloud,baseline)&&!sameContent(cloud,n)){
                    // Both sides changed this note: keep the lines of both (45-note-merge.js).
                    const joined=noteMerge.notes(baseline||{},n,cloud);
                    if(joined.clash||!baseline)preserveCloudVersion(cloud);
                    result.set(id,joined.note);continue;
                }
                // Keep the note's identity, links and open editor attached to the
                // same note. The alternative belongs in versions, not the list.
                result.set(id,n);
            }
            for(const[id,n]of oldMap)if(!localMap.has(id)&&sameContent(result.get(id),n))result.delete(id);
            if(conflicts)noteCloudNews.clash(conflicts);
            return [...result.values()];
        }
        function refreshUi() {
            try{updateCategoryUi();filterNotes({background:true});updateHistoryBadge();updatePreviewModeUi();viewError='';}
            catch(e){viewError='雲端資料已讀取，但畫面更新未完成。內容仍保留，可先下載備份再重整。';console.error('筆記畫面更新失敗：',e.name);}
        }
        async function protectUpgradeSnapshot() {
            if(!upgradePending)return null;
            const descriptors=chunkCloud.snapshotAssetDescriptors(tokenIds(workspace));
            const saved={workspace:structuredClone(workspace),base:structuredClone(base),draft:draft?structuredClone(draft):null,descriptors,createdAt:new Date().toISOString()};
            // Keep the complete previous local state before a fresh read can replace it.
            if(db){const prior=await request(db.transaction('state').objectStore('state').get('before-reader-sync-v3'));if(prior)return prior;const tx=db.transaction('state','readwrite'),done=transaction(tx);tx.objectStore('state').put(saved,'before-reader-sync-v3');await done;}
            else {const prior=localStorage.getItem(scope+':before-reader-sync-v3');if(prior)return JSON.parse(prior);localStorage.setItem(scope+':before-reader-sync-v3',JSON.stringify(saved));}
            return saved;
        }
        function preserveUpgradeDifferences(saved,remote,merged) {
            if(!saved)return merged;
            chunkCloud.restoreAssetDescriptors(saved.descriptors);
            const remoteMap=new Map(remote.map(note=>[note.id,note])),mergedMap=new Map(merged.map(note=>[note.id,note]));
            const categories=saved.workspace.find(note=>note.id===CATEGORY_SYSTEM_ID)?.records||[];
            let recovered=0;
            for(const note of saved.workspace){
                if(isRecoveryCarrier(note)){
                    const current=mergedMap.get(note.id);
                    if(!current||(Date.parse(note.record.updatedAt||note.record.capturedAt)||0)>(Date.parse(current.record.updatedAt||current.record.capturedAt)||0))mergedMap.set(note.id,note);
                    continue;
                }
                if(note.id===HISTORY_SYSTEM_ID||note.id===CATEGORY_SYSTEM_ID||note.id===DRAW_LOG_SYSTEM_ID||sameNote(note,remoteMap.get(note.id)))continue;
                const id=uid(),now=new Date().toISOString();
                mergedMap.set(NOTE_RECOVERY_ID+':'+id,{id:NOTE_RECOVERY_ID+':'+id,_type:'system-recovery',record:{id,noteId:note.id,kind:'version',capturedAt:now,updatedAt:now,reason:'升級前本機內容與雲端不同，已保留供還原',snapshot:note,index:saved.workspace.indexOf(note),categories:categories.filter(category=>(note.categoryIds||[]).includes(category.id))}});
                recovered++;
            }
            upgradePending=false;
            if(recovered)showPreviewModeToast('已保留 '+recovered+' 份更新前本機差異，可從「紀錄與還原 → 筆記版本」還原。');
            return [...mergedMap.values()];
        }
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
        /* Bring in what the cloud has. Three versions meet here: this device (`workspace`), the version both
           sides started from (`base`) and the cloud. */
        async function pull(){
            cloudStage='讀取雲端筆記';status();
            const upgrade=await protectUpgradeSnapshot();
            const first=loading,result=await chunkCloud.read(),remote=result.packed;
            if(result.unchanged&&!dirty&&!upgrade&&baseHead?.revision===result.revision&&same(workspace,base)){
                // The cloud still has exactly what this device shows: nothing to load or redraw.
                ready=true;loading=false;cloudVerified=true;ackSeq=seq;lastCloudAt=new Date().toISOString();cloudCount=countNotes(base);return;
            }
            // Was the last save of this device skipped by a save made at the same moment elsewhere?
            // Then merge from the version both have in common, so nothing of either is lost.
            const link=chunkCloud.relate(baseHead),skipped=link.kind==='skipped'?baseHead.revision:null;
            const common=skipped?await chunkCloud.contentAt(link.ancestor).catch(e=>{if(e.retryable===false)return null;throw e;}):null;
            await noteTypingIdle();checkpoint();
            const local=workspace;let old=base,hadLocal=dirty;
            if(skipped){
                hadLocal=true;
                if(common){normalizeLoadedData(common.records);old=packPayload();}
                else {const there=new Set(remote.map(n=>n.id));old=local.filter(n=>there.has(n.id));}   // that version is gone: at least keep the notes the cloud lacks
            }
            normalizeLoadedData(remote);const remotePacked=packPayload();
            const merged=preserveUpgradeDifferences(upgrade,remotePacked,hadLocal?merge(local,old,remotePacked):remotePacked);
            if(hadLocal)chunkCloud.keepAssets(tokenIds(merged),common?.assets);
            const news=first?null:compareWithCloud(result.revision,remotePacked);
            normalizeLoadedData(merged);workspace=packPayload();base=remotePacked;baseHead=chunkCloud.headInfo();ready=true;dirty=chunkCloud.needsMigration()||!same(workspace,base);loading=false;
            if(skipped)chunkCloud.absorb(skipped);
            cloudVerified=!dirty;if(cloudVerified){ackSeq=seq;lastCloudAt=new Date().toISOString();}
            refreshUi();touch();
            remoteNews=null;cloudCount=countNotes(base);noteCloudNews.applied(news);
            if(news&&(news.added.length||news.changed.size))otherActiveAt=Date.now();
        }
        async function push(){
            const started=performance.now();lastSyncAt=Date.now();
            const sent=workspace,sentSeq=seq,previous=base,payload=unpackPayload(sent);
            cloudStage='整理圖片資料';status();originalUploadBytes=chunkCloud.isSupported()?0:new Blob([JSON.stringify(payload)]).size;
            // 舊後端沒有分段能力時，先停止大包重送，不能把新協定物件寫入舊資料檔。
            if(!chunkCloud.isSupported() && originalUploadBytes>4*1048576) await chunkCloud.legacyWrite(payload);
            const compacted=chunkCloud.isSupported() ? {notes:payload} : await noteImageEditor.compactPayload(payload,{compressAll:false});
            cloudStage='上傳筆記';status();
            await noteTypingIdle();   // packing the notes for upload waits for a pause in typing
            await fetchBackend('POST',compacted.notes,chunkCloud.isSupported()?sent:null);
            // 成功回覆後重新讀回；不能只因 HTTP 200 就清掉尚未寫入的圖片草稿。
            cloudStage='確認雲端已保存內容';status();
            const confirmed=await fetchBackend('GET',null,null,'saved'),list=Array.isArray(confirmed)?confirmed:confirmed.notes;
            const savedHead=chunkCloud.headInfo();
            await noteTypingIdle();await nextTask();
            // Checked a slice at a time, so a keystroke typed meanwhile is never held up.
            const confirmedMap=new Map(),submitted=[];
            await sliced(list,n=>confirmedMap.set(n.id,packNote(n)));
            await sliced(compacted.notes,n=>submitted.push(packNote(n)));
            let mismatch=submitted.length!==confirmedMap.size;
            if(!mismatch)await sliced(submitted,n=>{if(!mismatch&&!matchesStoredNote(n,confirmedMap.get(n.id)))mismatch=true;});
            const sentIds=new Set(sent.map(n=>n.id));
            if(mismatch||previous.some(n=>!sentIds.has(n.id)&&confirmedMap.has(n.id)))throw new Error('雲端回覆成功，但重新讀取的內容尚未完整包含這次修改。本機草稿仍保留，沒有標示為同步完成。');
            const sentMap=new Map(sent.map(n=>[n.id,n]));
            // 讀回已確認的較小圖片格式，避免往後每次打字都重新編碼全部舊圖片。
            // 正在輸入的新版本與筆記 DOM 保持原狀，既有游標、拖曳與復原不受影響。
            // A note that reads back exactly as sent keeps its object, so later saves can reuse
            // the work already done for it (only changed notes are processed again).
            const settled=n=>{const c=confirmedMap.get(n.id);return c&&!same(n,c)?c:n;};
            workspace=workspace.map(n=>same(n,sentMap.get(n.id))?settled(n):n);
            base=sent.map(settled);baseHead=savedHead;ackSeq=sentSeq;dirty=seq!==sentSeq;lastCloudAt=new Date().toISOString();firstDirtyAt=dirty?Date.now():0;
            cloudVerified=!dirty;cloudCount=countNotes(base);lastSaveMs=performance.now()-started;
            await nextTask();normalizeLoadedData(workspace);await nextTask();refreshUi();touch();
            yieldingSince=0;if(turnAsked){turnAsked=false;void chunkCloud.endTurn().catch(()=>{});}
            scheduleStrayCheck();
        }
        async function synchronize(forceRead=false) {
            if(running)return syncFinished;
            clearTimeout(syncTimer);clearTimeout(retryTimer);syncTimer=retryTimer=null;
            let finishSync;syncFinished=new Promise(resolve=>{finishSync=resolve;});
            running=true;status();
            try{
                let tryingSince=Date.now();
                for(let conflicts=0;;conflicts++){
                    try{
                        if(!ready||forceRead||(dirty&&remoteNews))await pull();
                        if(dirty)await push();
                        break;
                    }catch(e){
                        if(e.code==='TURN'){
                            // A slower device asked to go first. Everything is safe on this device meanwhile.
                            if(!yieldingSince)yieldingSince=Date.now();
                            cloudStage='等另一台裝置先存';status();
                            do await wait(1200+Math.random()*600);while(Date.now()-yieldingSince<YIELD_MS&&await chunkCloud.othersTurn());
                            if(turnAsked)await chunkCloud.askTurn().catch(()=>{});else tryingSince=Date.now();   // next in line
                            ready=false;conflicts--;continue;
                        }
                        // Another device saved first: read its version, merge and save again right away.
                        if(e.code!=='CONFLICT'||conflicts>=15)throw e;
                        if(Date.now()-tryingSince>SLOW_TRY_MS){turnAsked=true;await chunkCloud.askTurn().catch(()=>{});}
                        ready=false;cloudVerified=false;cloudStage='合併另一邊的修改';status();
                        await wait(120+Math.random()*350*Math.min(5,conflicts+1));
                    }
                }
                cloudError='';retryCount=0;if(!openedSyncMs)openedSyncMs=performance.now();
            }catch(e){loading=false;cloudVerified=false;cloudError=(cloudStage?cloudStage+'失敗：':'')+e.message;ready=false;if(e.retryable!==false){const delay=e.code==='CONFLICT'?4000:Math.min(120000,5000*2**Math.min(retryCount++,5));retryTimer=setTimeout(()=>void synchronize(),delay);}}
            finally{running=false;cloudStage='';status();if(dirty&&!cloudError){clearTimeout(syncTimer);syncTimer=setTimeout(()=>void synchronize(),Math.max(1500,editSession?lastSyncAt+6000-Date.now():0));}finishSync();}
        }

        /* ---------- other devices ---------- */
        /* While the page is visible, one very small request every 6 seconds (every 3 while another device is
           saving, and at once on coming back to the tab) asks which version the cloud has. A newer one is only announced (61-cloud-news.js); the screen
           changes when the owner clicks, or when this device saves and has to merge anyway. */
        const CHECK_MS=6000,CHECK_FAST_MS=3000,CHECK_IDLE_MS=30000,IDLE_AFTER=10*60000,FAST_FOR=5*60000,NEWS_EVERY=8000;
        let otherActiveAt=0,newsAt=0,cloudCount=null;
        let remoteNews=null,checkingCloud=null,lastCheckAt=0,lastCheckOk=0,lastActivityAt=Date.now(),strayTimer=null;
        const releaseNumber=text=>Number((/v(\d+)$/.exec(text||'')||[])[1]||0);
        const signedIn=()=>navigator.onLine!==false&&noteAuth.hasToken();   // never opens a Google window by itself
        const isSystemNote=n=>n.id===CATEGORY_SYSTEM_ID||n.id===HISTORY_SYSTEM_ID||n.id===DRAW_LOG_SYSTEM_ID||isRecoveryCarrier(n);
        const countNotes=list=>list.reduce((n,note)=>n+(isSystemNote(note)?0:1),0);
        const nameOf=n=>({id:n.id,title:n.title||notePlainText(n.text||'').trim().slice(0,30)||'圖片筆記'});
        function compareWithCloud(revision,list){
            const mine=new Map(base.map(n=>[n.id,n])),added=[],changed=new Set(),updated=[],there=new Set();
            for(const n of list){
                there.add(n.id);if(isSystemNote(n))continue;
                const old=mine.get(n.id);if(!old)added.push(n);else if(!sameNote(old,n)){changed.add(n.id);updated.push(n);}
            }
            const removed=base.filter(n=>!there.has(n.id)&&!isSystemNote(n)).length;
            return {revision,added:added.map(nameOf),changed,updated:updated.map(nameOf),removed};
        }
        function checkCloud(){
            if(checkingCloud)return checkingCloud;
            if(running||!ready||cloudError||document.hidden||!signedIn()||Date.now()-lastCheckAt<2500)return null;
            lastCheckAt=Date.now();
            checkingCloud=(async()=>{
                const cloud=await chunkCloud.peek(baseHead);lastCheckOk=Date.now();
                // Another device already runs a newer release: this tab should be reloaded too (after saving).
                if(releaseNumber(cloud.release)>releaseNumber(noteDriveBoot.release))noteCloudNews.outdated(async()=>{await flush();location.reload();});
                if(running||!ready)return;
                if(cloud.skipped){await synchronize(true);return;}   // merge my skipped save back in at once
                if(!cloud.changed){remoteNews=null;noteCloudNews.hide();cloudCount=countNotes(base);status();return;}
                if(remoteNews?.revision===cloud.revision){status();return;}
                otherActiveAt=Date.now();
                // Already announced and the other device keeps writing: look at its text again only now and then.
                if(remoteNews&&noteCloudNews.isShown()&&Date.now()-newsAt<NEWS_EVERY)return;
                const remote=await chunkCloud.previewRemote();
                if(running||!ready||!remote)return;
                await noteTypingIdle();if(running||!ready)return;
                remoteNews=compareWithCloud(remote.revision,remote.records);newsAt=Date.now();cloudCount=countNotes(remote.records);
                noteCloudNews.show(remoteNews,showCloudVersion);status();
            })().catch(()=>{}).finally(()=>{checkingCloud=null;});
            return checkingCloud;
        }
        async function showCloudVersion(){while(running)await syncFinished;if(remoteNews)await synchronize(true);return !cloudError;}
        function watchOtherDevices(){
            for(const type of ['pointerdown','keydown','wheel','touchstart'])window.addEventListener(type,()=>{lastActivityAt=Date.now();},{passive:true,capture:true});
            document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkCloud();});
            window.addEventListener('focus',()=>void checkCloud());
            setInterval(()=>{
                const now=Date.now(),every=now-otherActiveAt<FAST_FOR?CHECK_FAST_MS:now-lastActivityAt>IDLE_AFTER?CHECK_IDLE_MS:CHECK_MS;
                if(now-lastCheckAt>=every-300)void checkCloud();
            },1000);
            scheduleStrayCheck(12000);setTimeout(()=>void dailyPageCheck(),45000);
            setTimeout(()=>void tidyThisDevice(),40000);
            // Ask the browser not to throw this site's data away when space runs low (Chrome and Safari decide without asking).
            if(!/firefox/i.test(navigator.userAgent))navigator.storage?.persist?.().catch(()=>{});
        }
        /* A few seconds after saving: did another device save at the very same moment, so that one of the two
           versions was skipped? Merge it back in. */
        function scheduleStrayCheck(delay=6000){
            if(strayTimer)return;
            strayTimer=setTimeout(async()=>{
                strayTimer=null;
                if(running||!ready||dirty||!signedIn()){scheduleStrayCheck(signedIn()?4000:60000);return;}
                try{await mergeStrays();}catch(_){/* asked again after the next save */}
            },delay);
        }
        async function mergeStrays(){
            for(const stray of await chunkCloud.strays()){
                const mine=chunkCloud.headInfo(),known=[mine.revision,...mine.lineage];if(known.includes(stray.revision))continue;
                const theirs=await chunkCloud.contentAt(stray.revision,stray.id);if(!theirs)continue;
                const start=stray.lineage.find(r=>known.includes(r)),common=start?await chunkCloud.contentAt(start):null;
                while(running)await syncFinished;
                await noteTypingIdle();checkpoint();
                if(running||!ready){scheduleStrayCheck();return;}
                const local=workspace,here=new Set(local.map(n=>n.id));
                normalizeLoadedData(common?common.records:theirs.records.filter(n=>here.has(n.id)));const old=packPayload();
                normalizeLoadedData(theirs.records);const other=packPayload();
                const merged=merge(local,old,other);chunkCloud.keepAssets(tokenIds(merged),{...common?.assets,...theirs.assets});
                normalizeLoadedData(merged);const next=packPayload();chunkCloud.absorb(stray.revision);
                if(next.length===local.length&&same([...next].sort(byId),[...local].sort(byId))){normalizeLoadedData(local);continue;}   // nothing was missing
                workspace=next;seq++;dirty=true;cloudVerified=false;touch();refreshUi();
                noteCloudNews.say('已把另一台裝置同時存的筆記合併進來');
                await synchronize();
            }
        }
        const byId=(a,b)=>String(a.id)<String(b.id)?-1:1;
        /* Once a day, in the background: are all text pages still in Drive? Missing ones are sent again. */
        async function dailyPageCheck(){
            const key=scope+':pages-checked';let last=0;try{last=Number(localStorage.getItem(key))||0;}catch(_){}
            if(Date.now()-last<86400000)return;
            if(running||dirty||!ready||!signedIn()||document.hidden){setTimeout(()=>void dailyPageCheck(),60000);return;}
            try{
                const missing=await chunkCloud.missingPages();
                if(missing&&!running){seq++;dirty=true;cloudVerified=false;status();await synchronize();}
                if(!cloudError)localStorage.setItem(key,String(Date.now()));
            }catch(_){}
        }
        /* Old copies that earlier saves left in this browser (see tidyCache), when nothing else is going on. */
        async function tidyThisDevice(){
            if(running||dirty||!ready||!cloudVerified||editSession||noteTypingActive(5000)){setTimeout(()=>void tidyThisDevice(),30000);return;}
            try{await chunkCloud.tidyCache();}catch(_){}
            setTimeout(()=>void tidyThisDevice(),20*60000);
        }
        async function flush(){
            capture();checkpoint();
            // An in-flight request may contain an older snapshot. Wait for it, then
            // persist the changes captured by this explicit save before returning.
            while(running)await syncFinished;
            if(dirty||!ready||!cloudVerified||cloudError)await synchronize();
        }
        async function restoreForm(savedDraft) {
            if(!savedDraft)return;
            savedDraft=noteSafeContent.note(savedDraft);
            if(savedDraft.original)savedDraft.original=noteSafeContent.note(savedDraft.original);
            await chunkCloud.ensureAssetIds(tokenIds(savedDraft));
            restoring=true;
            try{
                const original=savedDraft.original?unpackNote(savedDraft.original):null;
                if(!notesData.some(n=>n.id===savedDraft.id)&&original)notesData.push(original);
                if(notesData.some(n=>n.id===savedDraft.id))await openEditModal(savedDraft.id);else openAddModal();
                editingNoteId=notesData.some(n=>n.id===savedDraft.id)?savedDraft.id:null;
                $('note-title-input').value=savedDraft.title||'';$('modal-text').innerHTML=sanitizeNoteHtml(unpackHtml(savedDraft.text));
                currentPastedImages=(savedDraft.images||[]).map(resolveAsset);currentGalleryImageEdits=Object.fromEntries(Object.entries(savedDraft.galleryImageEdits||{}).map(([k,v])=>[k,typeof v==='string'?JSON.parse(resolveAsset(v)):structuredClone(v)]));pendingCategoryIds=savedDraft.categoryIds||[];
                renderPreviewGrid();prepareInlineImagesInEditor();prepareNoteTablesInEditor();prepareArrowNoteLists();
                editSession={id:savedDraft.id,isNew:savedDraft.isNew,createdAt:savedDraft.createdAt||new Date().toISOString(),original,historyRecorded:false,seen:savedDraft.seen||null};draft=savedDraft;
                const range=document.createRange();range.selectNodeContents($('modal-text'));range.collapse(false);setInlineImageRange(range);
                if(savedDraft.imageEditor){const recovered=unpackImageDraft(savedDraft.imageEditor);const target=recovered.gallery!=null?{gallery:recovered.gallery}:{image:$('modal-text').querySelectorAll('img[data-inline-image="1"]')[recovered.imageIndex]};if(target.image||target.gallery!=null)await noteImageEditor.open(target,recovered);}
                showPreviewModeToast('已還原上次尚未關閉的筆記草稿。');
            }finally{restoring=false;changed();}
        }
        async function start() {
            installUi();initialized=true;
            await chunkCloud.initializeCache();
            let record=null,tail=null;
            try{tail=JSON.parse(localStorage.getItem(tailKey)||'null');}catch(_){}
            try{
                await openDatabase();const store=db.transaction('state').objectStore('state');
                const [full,typed]=await Promise.all([request(store.get('current')),request(store.get('current-draft'))]);
                record=full&&typed&&typed.stamp>(full.stamp||0)?{...full,draft:typed.draft,stamp:typed.stamp}:full;
            }
            catch(e){dbError='瀏覽器無法使用大型圖片草稿空間；文字仍會嘗試保留，建議先下載備份。';}
            try{
                for(const[id,value]of Object.entries(tail?.assets||{})){assets.set(id,value);byValue.set(value,id);pendingAssets.set(id,value);}
                const restoreSource=tail&&tail.stamp>(record?.stamp||0)?tail:record;
                chunkCloud.rememberRemoteIds(tokenIds(restoreSource?.base||[]));
                chunkCloud.primeRecords(restoreSource?.base||[]);
                const draftIds=new Set(tokenIds([record?.draft,tail?.draft]));
                const ids=tokenIds([record,tail]).filter(id=>draftIds.has(id)||!chunkCloud.hasRemoteAsset(id));
                if(ids.length&&db){const tx=db.transaction('assets'),store=tx.objectStore('assets');await Promise.all(ids.map(async id=>{if(assets.has(id))return;const value=await request(store.get(id));if(value!=null){assets.set(id,value);byValue.set(value,id);}}));}
                const latest=tail&&tail.stamp>(record?.stamp||0)?tail:record;
                if(latest){workspace=latest.workspace||[];base=latest.base||[];baseHead=latest.baseHead||null;upgradePending=latest.verificationVersion!==3&&workspace.length>0;dirty=!!latest.dirty;lastCloudAt=latest.lastCloudAt||'';lastContentAt=latest.lastContentAt||'';stamp=latest.stamp||0;durableStamp=record?.stamp||0;normalizeLoadedData(workspace);refreshUi();if(latest.draft)await restoreForm(latest.draft);}
            }catch(e){localError='部分本機備份無法完整讀取，請在同步狀態中下載備份，並檢查瀏覽器儲存空間。';}
            const noteModal=$('noteModal');
            noteModal.addEventListener('input',changed,true);noteModal.addEventListener('change',changed,true);
            // Selection, drag markers and preview decorations are not saved content.
            const transientClasses=new Set('image-selected inline-image-dragging controls-open controls-below note-table-dragging cell-selection-mode table-cell-selected table-cell-anchor table-active-cell note-fold-open note-editor-image-loading note-editor-image-error'.split(' '));
            const contentClasses=value=>(value||'').split(/\s+/).filter(name=>name&&!transientClasses.has(name)).sort().join(' ');
            const transientNode=node=>node.nodeType===Node.TEXT_NODE?!node.data.replace(/\u200B/g,''):node.nodeType===Node.ELEMENT_NODE&&node.matches('.inline-image-controls,.inline-drop-marker,.inline-annotation-overlay,.annotation-badge,.note-table-controls,.table-drop-marker,[data-selection-bookmark]');
            new MutationObserver(records=>{
                const relevant=records.some(record=>{
                    if(record.target.parentElement?.closest('.inline-image-controls,.note-table-controls,[data-selection-bookmark]'))return false;
                    if(record.type==='attributes'&&record.attributeName==='class')return contentClasses(record.oldValue)!==contentClasses(record.target.getAttribute('class'));
                    if(record.type==='childList')return [...record.addedNodes,...record.removedNodes].some(node=>!transientNode(node));
                    return true;
                });
                if(relevant)changed();
            }).observe($('modal-text'),{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['src','data-note-image-edit','style','class','colspan','rowspan']});
            new MutationObserver(changed).observe($('preview-grid'),{childList:true});
            window.addEventListener('online',()=>{cloudError='';void synchronize(true);});
            window.addEventListener('offline',()=>{cloudError='目前已離線，本機內容會保留；連線後自動重試。';status();});
            document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){capture();checkpoint();writeTail();void persist();}});
            window.addEventListener('pagehide',()=>{capture();writeTail();void persist();});
            window.addEventListener('beforeunload',event=>{capture();writeTail();if((editSession||dirty)&&!tailSafe&&durableStamp<stamp){event.preventDefault();event.returnValue='';}});
            if(!dbError&&!localError){dropTail();setTimeout(()=>void dropOtherTails(),15000);}
            void synchronize();status();watchOtherDevices();
        }
        function downloadTextBackup() {
            capture();checkpoint();
            const payload={format:'pharmacy-notes-text-backup-v1',textOnly:true,book:noteDriveBoot.book,exportedAt:new Date().toISOString(),notes:notesData.map(note=>({id:note.id,title:note.title||'',text:notePlainText(note.text),categoryIds:getNoteCategoryIds(note),starred:!!note.starred})),draft:draft?{title:draft.title||'',text:notePlainText(draft.text)}:null};
            const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download=document.title+'-純文字備份-'+localDateKey()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        }
        async function downloadBackup() {
            const button=$('sync-backup');if(button.disabled)return;button.disabled=true;button.textContent='準備完整備份…';
            try{
                capture();const savedNotes=packPayload(),savedDraft=draft?structuredClone(draft):null;
                await chunkCloud.ensureAssetIds(tokenIds([savedNotes,savedDraft]));
                const payload={notes:unpackPayload(savedNotes),draft:savedDraft?{...savedDraft,text:unpackHtml(savedDraft.text),images:savedDraft.images.map(resolveAsset),galleryImageEdits:Object.fromEntries(Object.entries(savedDraft.galleryImageEdits||{}).map(([k,v])=>[k,JSON.parse(resolveAsset(v))])),original:savedDraft.original?unpackNote(savedDraft.original):null,imageEditor:unpackImageDraft(savedDraft.imageEditor)}:null,exportedAt:new Date().toISOString()};
                const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=document.title+'-備份-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
            }catch(error){alert('完整備份需要讀取尚未下載的圖片；目前未能全部讀取，沒有輸出缺圖備份。請連線後重試。');}
            finally{button.disabled=false;button.textContent='下載完整備份';}
        }
        async function waitForCloud(signal){
            noteDriveCheckSignal(signal);capture();checkpoint();
            while(running){noteDriveCheckSignal(signal);await new Promise(r=>setTimeout(r,80));}
            noteDriveCheckSignal(signal);if(dirty)await synchronize();noteDriveCheckSignal(signal);
            if(dirty||cloudError)throw new Error(cloudError||'目前仍有待同步修改，請先重試同步。');
        }
        async function importDriveData(data,{merge=false,legacy=false,signal}={}){
            noteDriveCheckSignal(signal);
            if(!ready||running)throw new Error('請先完成雲端連線，再匯入備份。');
            if(!merge&&(notesData.length||editHistory.length||categoryDefinitions.length))throw new Error('舊雲端搬移只可匯入空白科目；已有資料請改用 JSON 補入。');
            const packed=legacy&&Array.isArray(data?.packed),raw=packed?data.packed:(data?.notes||data),importedDraft=data?.draft;
            const validList=Array.isArray(raw)&&!raw.some(n=>!n||!['string','number'].includes(typeof n.id)||!String(n.id)||String(n.id).length>250)&&new Set(raw.map(n=>String(n.id))).size===raw.length;
            if(!validList)throw new Error('備份缺少有效的筆記清單，沒有寫入雲端。');
            if(!packed&&tokenIds([raw,importedDraft]).length)throw new Error('這份備份含有尚未下載的圖片參照；請回舊網站下載「完整備份」。');
            if(importedDraft&&(!['string','number'].includes(typeof importedDraft.id)||typeof importedDraft.text!=='string'))throw new Error('備份的未完成草稿格式不正確，沒有寫入雲端。');
            if(noteImageEditor.isOpen())throw new Error('請先套用或關閉目前的圖片編輯，再匯入備份。');
            if(data?.textOnly)throw new Error('這是純文字備份，適合閱讀與另存文字；請使用完整備份 JSON 還原圖片、格式與版本。');
            const before=packPayload();let incoming,draftCopy=null,draftId=null,draftTargetId=null;
            try{
                normalizeLoadedData(packed?unpackPayload(raw):Array.isArray(data)?raw:{...data,notes:raw});
                if(importedDraft){
                    const backup={...importedDraft,title:(importedDraft.title||'未命名筆記')+'（匯入的未完成草稿）',createdAt:importedDraft.createdAt||data?.exportedAt,categoryIds:importedDraft.categoryIds||[]};
                    delete backup.original;delete backup.isNew;delete backup.imageEditor;
                    draftCopy=packNote(backup);
                }
                incoming=packPayload();
            }finally{normalizeLoadedData(before);}
            const candidates=tokenIds([incoming,draftCopy]).map(id=>[id,assets.get(id)]).filter(([,value])=>typeof value==='string');
            const matched=await chunkCloud.matchBackupAssets(candidates,signal);noteDriveCheckSignal(signal);
            const rewrite=value=>JSON.parse(JSON.stringify(value).replace(/note-local-asset:([a-zA-Z0-9-]+)/g,(all,id)=>matched.aliases[id]?tokenPrefix+matched.aliases[id]:all));
            incoming=rewrite(incoming);if(draftCopy)draftCopy=rewrite(draftCopy);
            const canonical=note=>{
                const value=JSON.parse(JSON.stringify(note).replace(/note-local-asset:([a-zA-Z0-9-]+)/g,(all,id)=>matched.fingerprints[id]?'note-sha256:'+matched.fingerprints[id]:all));
                delete value.updatedAt;return stable(value);
            };
            const digest=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(n=>n.toString(16).padStart(2,'0')).join('');
            if(draftCopy){draftId='imported-draft-'+(await digest(canonical(draftCopy))).slice(0,24);draftCopy.id=draftId;draftTargetId=draftId;incoming.splice(Math.max(0,incoming.length-2),0,draftCopy);}
            const result={added:0,unchanged:0,copies:0,recovered:matched.recovered};
            let next=incoming;
            if(merge){
                next=structuredClone(before);
                const categoryCarrier=list=>list.find(n=>n.id===CATEGORY_SYSTEM_ID),historyCarrier=list=>list.find(n=>n.id===HISTORY_SYSTEM_ID);
                const currentCategories=categoryCarrier(next),importedCategories=categoryCarrier(incoming),categoryMap=new Map((currentCategories?.records||[]).map(n=>[n.id,n])),categoryAliases=new Map();
                for(const item of importedCategories?.records||[]){
                    const current=categoryMap.get(item.id);
                    if(!current)categoryMap.set(item.id,item);
                    else if(current.name!==item.name){
                        const existing=[...categoryMap.values()].find(n=>n.name===item.name);
                        const id=existing?.id||'json-category-'+(await digest(stable(item))).slice(0,20);categoryAliases.set(item.id,id);if(!existing)categoryMap.set(id,{...item,id});
                    }
                }
                if(currentCategories)currentCategories.records=[...categoryMap.values()];
                const history=historyCarrier(next),historyMap=new Map((history?.records||[]).map(n=>[n.id,n]));
                for(const item of historyCarrier(incoming)?.records||[])if(!historyMap.has(item.id))historyMap.set(item.id,item);
                if(history)history.records=[...historyMap.values()];
                const byId=new Map(next.map(n=>[JSON.stringify(n.id),n]));
                for(const original of incoming){
                    if(original.id===CATEGORY_SYSTEM_ID||original.id===HISTORY_SYSTEM_ID||original.id===DRAW_LOG_SYSTEM_ID)continue;
                    if(isRecoveryCarrier(original)){
                        const existing=next.find(n=>n.id===original.id);
                        if(!existing)next.push(original);
                        else if((Date.parse(original.record.updatedAt||original.record.capturedAt)||0)>(Date.parse(existing.record.updatedAt||existing.record.capturedAt)||0))next[next.indexOf(existing)]=original;
                        continue;
                    }
                    const note={...original,categoryIds:(original.categoryIds||[]).map(id=>categoryAliases.get(id)||id)},key=JSON.stringify(note.id),current=byId.get(key);
                    if(!current){next.push(note);byId.set(key,note);result.added++;continue;}
                    if(canonical(note)===canonical(current)){result.unchanged++;continue;}
                    const copyId='json-copy-'+(await digest(canonical(note))).slice(0,24);
                    if(note.id===draftId)draftTargetId=copyId;
                    if(byId.has(JSON.stringify(copyId))){result.unchanged++;continue;}
                    const copy={...note,id:copyId,title:(note.title||'未命名筆記')+'（JSON 備份副本）'};next.push(copy);byId.set(JSON.stringify(copyId),copy);result.copies++;
                }
            }else result.added=incoming.filter(n=>n.id!==CATEGORY_SYSTEM_ID&&n.id!==HISTORY_SYSTEM_ID&&n.id!==DRAW_LOG_SYSTEM_ID&&!isRecoveryCarrier(n)).length;
            noteDriveCheckSignal(signal);
            normalizeLoadedData(next);workspace=packPayload();seq++;dirty=true;touch();refreshUi();await synchronize();
            if(cloudError||dirty)throw new Error(cloudError||'匯入資料尚未完全同步，本機草稿已保留。');
            if(importedDraft?.imageEditor){
                // Preserve unfinished annotations separately from the saved note.
                const copy={...importedDraft,id:draftTargetId,isNew:false,original:null};await restoreForm(copy);capture();await persist();
                showPreviewModeToast('筆記已匯入，另保留未完成的圖片編輯草稿；請套用後儲存。');
            }
            return {...result,remaining:chunkCloud.state().remaining};
        }

        return {refreshStatus:status,snapshot:note=>structuredClone(packNote(note)),restoreSnapshot:async note=>{await chunkCloud.ensureAssetIds(tokenIds(note));return noteSafeContent.note(unpackNote(structuredClone(note)));},hasOpenEditor:()=>!!editSession,resolveEditorValue,imageSearchIds,waitForCloud,importDriveData,hasUnsavedChanges:()=>dirty||editorPending||noteImageEditor.isOpen(),hasPendingCloud:()=>!cloudVerified||!ready||dirty||running||editorPending||capturePending||noteImageEditor.isOpen()||!!cloudError,refreshCloudImages:()=>refreshUi(),start,begin,changed,capture,closing,saveCurrent,queueSave,flush,packImages,resetRenderedImages,prepareRenderedImages,renderedImageSource,prepareNoteForEditing};
    })();



/* A small note above the bottom bar when another device (or Claude) changed the notes:
 *   「有 2 則新筆記」 — nothing on the screen changes until it is clicked.
 * The checking and merging is done in 60-persistence.js. */
const noteCloudNews = (() => {
    'use strict';
    let box = null, timer = 0, onClick = null, onClose = null, dismissed = new Set(), current = new Set(), kind = '';
    function element() {
        if (box) return box;
        box = document.createElement('div');
        box.id = 'note-cloud-news'; box.hidden = true; box.setAttribute('role', 'status');
        box.innerHTML = '<button type="button" class="cloud-news-main"><span class="cloud-news-text"></span><span class="cloud-news-action"></span></button><button type="button" class="cloud-news-close" aria-label="關閉提示">×</button>';
        box.querySelector('.cloud-news-main').addEventListener('click', () => onClick?.());
        box.querySelector('.cloud-news-close').addEventListener('click', () => {if (onClose) onClose(); else dismissed = current; hide();});
        document.body.append(box);
        return box;
    }
    function display(text, action = '', click = null, {title = '', seconds = 0, type = '', close = null} = {}) {
        const el = element();
        clearTimeout(timer); onClick = click; onClose = close; kind = type;
        el.querySelector('.cloud-news-text').textContent = text;
        el.querySelector('.cloud-news-action').textContent = action;
        const main = el.querySelector('.cloud-news-main'); main.disabled = !click; main.title = title;
        el.dataset.type = type; el.hidden = false;
        if (seconds) timer = setTimeout(hide, seconds * 1000);
    }
    function hide() {clearTimeout(timer); onClick = onClose = null; kind = ''; if (box) box.hidden = true;}
    const short = title => title.length > 12 ? title.slice(0, 12) + '…' : title;
    const names = news => [...news.added, ...news.updated].map(n => n.title).slice(0, 10).join('\n');
    function wording(news) {
        const parts = [], list = [...news.added, ...news.updated];
        // Only one note: say which one.
        if (list.length === 1) return news.added.length ? '有 1 則新筆記「' + short(list[0].title) + '」' : '有 1 則筆記有更新「' + short(list[0].title) + '」';
        if (news.added.length) parts.push(news.added.length + ' 則新筆記');
        if (news.changed.size) parts.push(news.changed.size + ' 則筆記有更新');
        if (!parts.length && news.removed) parts.push(news.removed + ' 則筆記在另一邊刪除了');
        return parts.length ? '有 ' + parts.join('、') : '';
    }
    /* news = {revision, added: [{id, title}], changed: Set, removed}; update() resolves to true when done. */
    function show(news, update) {
        const text = wording(news);
        if (!text) {if (kind === 'news') hide(); return;}
        current = new Set([...news.added.map(n => 'new ' + n.id), ...news.changed]);
        // Closed with ×: stay quiet until another note is new or changed.
        if (kind === 'outdated' || (dismissed.size && [...current].every(id => dismissed.has(id)))) return;
        display(text, '更新', async () => {
            display('更新中…', '', null, {type: 'busy'});
            if (!await update()) display('暫時更新不了，稍後會自動再試', '', null, {seconds: 6});
            else if (kind === 'busy') hide();
        }, {title: names(news), type: 'news'});
    }
    /* The other device's notes are on the screen now (after a click, or because this device saved and merged). */
    function applied(news) {
        dismissed = new Set();
        if (kind === 'clash' || kind === 'outdated') return;
        const first = news?.added[0] || news?.updated[0];
        if (first) {
            const text = [news.added.length ? '已加入 ' + news.added.length + ' 則新筆記' : '', news.updated.length ? '已更新 ' + news.updated.length + ' 則筆記' : ''].filter(Boolean).join('、');
            display(text, '去看', () => {hide(); locateNote(first.id);}, {title: names(news), seconds: 10, type: 'done'});
        } else if (kind === 'busy' || kind === 'news') hide();
    }
    function clash(count) {
        display('有 ' + count + ' 則兩邊改到同一段，另一份已保留', '查看', () => {hide(); noteRecords.open('version');}, {seconds: 20, type: 'clash'});
    }
    /* This tab runs an older release than the one another device saved with. */
    let toldOutdated = false;
    function outdated(reload) {
        if (toldOutdated) return; toldOutdated = true;
        display('網站有新版本，請重新整理', '重新整理', () => {display('正在存檔，馬上重新整理…', '', null, {type: 'outdated'}); void reload();}, {type: 'outdated'});
    }
    const say = text => display(text, '', null, {seconds: 8, type: 'done'});
    const isShown = () => kind === 'news' && !!box && !box.hidden;
    /* 保持登入 (js/keep-login.js): one question, only while nothing else is shown and no window is open. */
    function askToStay(start, never) {
        if ((box && !box.hidden) || document.querySelector('.modal-overlay.active')) {setTimeout(() => askToStay(start, never), 5000); return;}
        const question = () => display('要讓這台裝置一直保持登入嗎？公用電腦請按 ×', '保持登入', async () => {
            display('設定中…', '', null, {type: 'busy-keep'});
            try {await start(); display('好了，這台裝置以後不用再登入 Google', '', null, {seconds: 8, type: 'keep'});}
            catch (error) {display('還沒設定成功：' + error.message, '再試一次', question, {type: 'keep'});}
        }, {type: 'keep', close: never});
        question();
    }
    return {show, applied, clash, say, outdated, isShown, askToStay, hide: () => {if (kind === 'news') hide();}};
})();
/* Source: 70-workspace-and-pagination.js */
function initializeDriveWorkspace(){
    const boot=noteDriveBoot,select=document.getElementById('drive-book');
    for(const book of boot.books){const option=document.createElement('option');option.value=book.id;option.textContent=book.title;select.append(option);}
    // 購物紀錄 lives in the same site (shopping.html), so it is in the same menu.
    {const option=document.createElement('option');option.value='__shopping';option.textContent='🛍 購物紀錄';select.append(option);}
    select.value=boot.book;document.title=boot.title+'｜藥學筆記雲端工作台';
    // The bottom bar has the same menu, so you can change subject without scrolling back up.
    const dockBook=document.getElementById('note-dock-book');
    if(dockBook){
        for(const option of select.options)dockBook.append(new Option(option.textContent,option.value));
        const mirror=()=>{dockBook.value=select.value;dockBook.disabled=select.disabled;};mirror();
        let requested=null;
        new MutationObserver(()=>{
            const wanted=requested;mirror();
            // Switching was refused (unsynced changes): say so here, the message at the top is out of sight.
            if(wanted&&!select.disabled&&select.value!==wanted){requested=null;showPreviewModeToast('這個科目還有內容在同步，等同步完成再切換。');}
        }).observe(select,{attributes:true,attributeFilter:['disabled']});
        dockBook.addEventListener('change',()=>{requested=dockBook.value;select.value=dockBook.value;select.dispatchEvent(new Event('change'));});
    }
    const message=document.getElementById('drive-message'),migrate=document.getElementById('drive-migrate'),convert=document.getElementById('drive-convert'),importButton=document.getElementById('drive-import'),cancel=document.getElementById('drive-cancel');
    let active=null,resultText='';
    function update(){
        const state=window.noteDriveCloud?.state();if(!state)return;
        migrate.disabled=!!active||!state.loaded||state.records>0;
        importButton.disabled=!state.loaded||active?.kind==='json';
        importButton.textContent=active?.kind==='legacy'?'停止並改用 JSON 備份':state.records?'匯入 JSON 補圖／補筆記':'匯入完整備份 JSON';
        convert.hidden=!state.remaining;convert.disabled=!!active;
        cancel.hidden=!active||active.kind!=='legacy';select.disabled=!!active;
        if(!active)message.textContent=resultText||(!state.loaded?'正在連線到私人 Google Drive…':state.remaining?`文字已可閱讀。還有 ${state.remaining} 個舊圖片／畫記待搬移；也可直接匯入完整 JSON 補圖。`:state.records?'此科目已使用新版儲存。JSON 可補入新筆記；內容不同會保留備份副本。':'此科目是空白的。可從舊雲端搬移，或匯入舊網站下載的完整 JSON 備份。');
    }
    function stopLegacy(){
        if(active?.kind!=='legacy')return;
        active.controller.abort();cancel.disabled=true;
        message.textContent='正在停止舊搬移；已送出的保存會完成，之後可改用 JSON。';
    }
    function work(fn,kind='legacy'){
        if(active)return active.promise;
        const task={kind,controller:new AbortController(),promise:null};active=task;resultText='';cancel.disabled=false;
        const container=document.querySelector('.container');container.inert=true;update();
        task.promise=(async()=>{
            try{await notePersistence.waitForCloud(task.controller.signal);await fn(task.controller.signal);}
            catch(e){resultText=e.code==='CANCELLED'?'已停止舊雲端搬移；已保存的筆記與圖片會保留，可直接匯入 JSON 補圖。':e.message+' 已完成的內容會保留，可重試或改用完整 JSON 備份。';}
            finally{if(active===task){active=null;container.inert=false;cancel.disabled=false;update();}}
        })();return task.promise;
    }
    async function migrateImages(signal){
        noteDriveCheckSignal(signal);message.textContent='正在將舊原圖與畫記轉存為 Drive 檔案；可隨時停止並改用 JSON…';
        const result=await noteDriveCloud.migrateOriginals((done,total,failed)=>message.textContent=`已搬移 ${done}／${total} 個原圖／畫記${failed?`；${failed} 個讀取失敗，其他項目繼續保存`:''}。`,()=>signal.aborted,signal);
        noteDriveCheckSignal(signal);notePersistence.refreshCloudImages();
        resultText=result.failed?`已保留成功搬移的圖片；${result.failed} 個原圖／畫記讀取失敗。可直接匯入完整 JSON 補圖，或按「繼續搬移原圖」重試。${result.failures[0]?.message||''}`:result.remaining?`進度已保存，還有 ${result.remaining} 個原圖／畫記待搬移。`:'搬移完成。文字、原圖與畫記已保存至新版 Google Drive。';
    }
    migrate.onclick=()=>work(async signal=>{
        message.textContent='正在讀取舊雲端文字索引；可停止並改用 JSON 備份…';
        const snapshot=await noteDriveCloud.importLegacy(signal);noteDriveCheckSignal(signal);
        await notePersistence.importDriveData(snapshot,{legacy:true,signal});
        await migrateImages(signal);
    });
    convert.onclick=()=>work(migrateImages);
    cancel.onclick=stopLegacy;
    const input=document.getElementById('drive-file');
    importButton.onclick=()=>{stopLegacy();input.click();};
    input.onchange=async()=>{
        const file=input.files[0];input.value='';if(!file)return;
        while(active){if(active.kind==='json')return;stopLegacy();await active.promise;}
        void work(async signal=>{
            message.textContent='正在讀取完整 JSON，補入筆記與圖片；現有內容會保留…';let data;
            try{data=JSON.parse(await file.text());}catch(_){throw new Error('備份不是有效的 JSON。');}
            const result=await notePersistence.importDriveData(data,{merge:true,signal});
            resultText=`JSON 已同步：新增 ${result.added} 則、相同 ${result.unchanged} 則、差異保留副本 ${result.copies} 則，補回 ${result.recovered} 個原圖／畫記。`+(result.remaining?` 仍有 ${result.remaining} 個舊圖片參照未補齊；請使用含這些原圖的完整備份。`:' 目前沒有待搬移的舊圖片。');
        },'json');
    };
    select.onchange=async()=>{
        const next=select.value;select.disabled=true;document.getElementById('drive-open-book').hidden=true;
        await notePersistence.flush();
        if(notePersistence.hasPendingCloud()){message.textContent='這個科目仍有待同步內容，請先完成同步再切換。';select.value=boot.book;select.disabled=false;return;}
        // A normal web page can switch subjects directly (no Apps Script frame any more).
        noteBrowse.keepSizeForNextSubject();
        location.href=next==='__shopping'?new URL('shopping.html',boot.appUrl).href:boot.appUrl+'?book='+encodeURIComponent(next);
    };
    document.getElementById('drive-quota').onclick=async()=>{
        const button=document.getElementById('drive-quota');button.disabled=true;
        document.getElementById('drive-quota-text').textContent='正在讀取 Google 儲存空間…';
        try{const result=await noteDriveRpc('quota'),q=result.storageQuota||{},gb=n=>(Number(n)/1e9).toFixed(2)+' GB';document.getElementById('drive-quota-text').textContent='Google 儲存空間已使用 '+gb(q.usage||0)+(q.limit?'／'+gb(q.limit):'（帳號未回報容量上限）');}
        catch(e){document.getElementById('drive-quota-text').textContent=e.message;}
        finally{button.disabled=false;}
    };
    window.addEventListener('note-drive-state',update);update();
}

/* Pagination only changes the rendered slice. Every record stays in notesData and cloud storage. */
const noteBrowse=(()=>{
    const allowed=new Set([-1,0,1,3,5,10,20]);   // -1 = 捲動載入 (load more while scrolling)
    const STEP=20;let infinite=false,loaded=STEP,loadObserver=null;
    let size=1,page=0,items=[],lastContext=null,pendingId=null,restored=false,initialized=false,saved={},storageKey='',printState=null,hold=null,scrollFrame=0,composing=false,scrollHold=null;
    const consumedClicks=new WeakMap(),KEPT_SIZE='nd-page-size-next';
    function keepSizeForNextSubject(){try{sessionStorage.setItem(KEPT_SIZE,JSON.stringify({size:infinite?-1:size,at:Date.now()}));}catch(_){}}
    const el=id=>document.getElementById(id);
    const normalContext=()=>JSON.stringify(['',false,null,null]);
    function context(){return JSON.stringify([el('search-input').value.trim().toLowerCase(),!!isStarFilterActive,activeCategoryFilterId||null,randomDrawState.active?randomDrawState.selectedIds:null]);}
    const pageCount=()=>size?Math.max(1,Math.ceil(items.length/size)):1;
    const message=text=>{el('note-reader-message').textContent=text;el('note-reader-message').hidden=!text;};
    function remember(){
        saved={...saved,size:infinite?-1:size};
        if(lastContext===normalContext()&&items.length)saved={size:infinite?-1:size,page,anchorId:String(items[size?page*size:0]?.id??'')};
        try{localStorage.setItem(storageKey,JSON.stringify(saved));}catch(_){}
    }
    function update(){
        const count=pageCount(),start=items.length?(size?page*size+1:1):0,end=size?Math.min(items.length,(page+1)*size):infinite?Math.min(items.length,loaded):items.length;
        const filtered=lastContext!==null&&lastContext!==normalContext();
        const summary=lastContext===null?'正在讀取…':(filtered?'篩選 ':'')+start+'–'+end+'／'+items.length+' 則';
        el('note-page-summary').textContent=summary;el('note-page-summary').setAttribute('aria-live',hold?'off':'polite');
        // 則/頁 sits inside the page total (v60): 「／157 頁 ▾」, a click opens the menu.
        const sizeMenu=el('note-page-size').closest('label');sizeMenu.dataset.toolDetail=(size?'現在一頁 '+size+' 則':infinite?'現在是捲動載入':'現在全部顯示')+'；點一下可以改';
        el('note-page-size').value=String(infinite?-1:size);const total=size?'／'+count+' 頁':infinite?'捲動載入':'全部顯示';
        if(el('note-page-total').textContent!==total)el('note-page-total').innerHTML=size?'／'+count+'<span> 頁</span>':total;
        const more=el('note-load-more');if(more){more.hidden=!infinite||end>=items.length;more.textContent='往下捲載入更多（已顯示 '+end+'／'+items.length+' 則）';}
        if(document.activeElement!==el('note-page-input'))el('note-page-input').value=String(page+1);
        el('note-page-input').disabled=!size||count<=1;
        el('note-page-first').disabled=el('note-page-prev').disabled=el('note-side-prev').disabled=page===0;
        el('note-page-last').disabled=el('note-page-next').disabled=el('note-side-next').disabled=page>=count-1;
        el('note-page-dock').hidden=!items.length;
        el('note-side-prev').hidden=el('note-side-next').hidden=!size||count<=1;
        document.body.classList.toggle('note-paging-docked',!el('note-page-dock').hidden);
        noteReturn.paint();
        if(typeof noteSearchNavigation!=='undefined')noteSearchNavigation.layoutDock();
    }
    function select(list){
        if(printState)return list;
        const nextContext=context();
        if(lastContext!==null&&lastContext!==nextContext){page=0;loaded=STEP;message('');}
        lastContext=nextContext;items=list;
        if(!restored&&list.length){
            if(lastContext===normalContext()){
                const index=list.findIndex(note=>String(note.id)===saved.anchorId);
                page=size&&index>=0?Math.floor(index/size):(Number.isSafeInteger(saved.page)?saved.page:0);
            }
            restored=true;
        }
        if(pendingId!==null){const index=list.findIndex(note=>String(note.id)===pendingId);if(index>=0){page=size?Math.floor(index/size):0;if(infinite)loaded=Math.max(loaded,index+5);}pendingId=null;}
        page=Math.max(0,Math.min(page,pageCount()-1));
        if(restored)noteReturn.shown({normal:lastContext===normalContext(),id:list.length?String(list[size?page*size:0].id):null,page,size});
        update();
        return size?list.slice(page*size,(page+1)*size):infinite?list.slice(0,loaded):list;
    }
    function scrollToStart(){
        noteAppearance.showTopBar();
        cancelAnimationFrame(scrollFrame);scrollFrame=requestAnimationFrame(()=>{
            scrollFrame=0;
            const list=el('note-list'),inset=(document.querySelector('.top-bar')?.offsetHeight||0)+12;
            window.scrollTo({top:Math.max(0,scrollY+list.getBoundingClientRect().top-inset),behavior:'auto'});
            notePersistence.prepareRenderedImages(list);
        });
    }
    function go(index){
        if(document.querySelector('.container').inert||!size)return false;
        if(context()!==lastContext)filterNotes();
        const next=Math.max(0,Math.min(Number(index)||0,pageCount()-1));
        if(next===page)return false;
        savedNoteFocusSession++;page=next;message('');window.scrollTo(0,0);filterNotes();if(!hold)remember();scrollToStart();return true;
    }
    function typingTarget(node){return !!(node?.isContentEditable||node?.closest?.('input,textarea,select,[role="textbox"],[role="combobox"]'));}
    function readingAllowed(event,kind='page'){
        return (kind==='scroll'||!!size&&pageCount()>1)&&!printState&&!composing&&!document.hidden&&!document.querySelector('.container').inert
            &&!document.querySelector('.modal-overlay.active')&&!typingTarget(document.activeElement)&&!typingTarget(event?.target)
            &&!event?.isComposing&&event?.keyCode!==229&&!event?.altKey&&!event?.ctrlKey&&!event?.metaKey;
    }
    function stopHold(){
        if(!hold)return;const previous=hold;hold=null;clearTimeout(previous.timer);
        noteReturn.flipped(previous.from,page);
        if(previous.button){delete previous.button.dataset.holding;consumedClicks.set(previous.button,performance.now()+500);}
        remember();update();
        if(!document.hidden&&!printState&&!document.querySelector('.container').inert)notePersistence.prepareRenderedImages(el('note-list'));
    }
    function startHold(direction,source){
        stopScroll();stopHold();if(!readingAllowed())return;
        const session=hold={...source,direction,started:performance.now(),timer:0,from:noteReturn.here()};
        if(session.button)session.button.dataset.holding='true';
        if(!go(page+direction)){stopHold();return;}
        function repeat(){
            if(hold!==session)return;
            if(!readingAllowed()||!go(page+direction)){stopHold();return;}
            if(page===0||page===pageCount()-1){stopHold();return;}
            session.timer=setTimeout(repeat,performance.now()-session.started>1100?45:90);
        }
        if(page===0||page===pageCount()-1){stopHold();return;}
        session.timer=setTimeout(repeat,270);
    }
    function stopScroll(){if(!scrollHold)return;const previous=scrollHold;scrollHold=null;cancelAnimationFrame(previous.frame);}
    function startScroll(direction,source){
        stopHold();if(!readingAllowed(null,'scroll')){stopScroll();return;}
        savedNoteFocusSession++;
        const now=performance.now(),limit=Math.max(0,document.scrollingElement.scrollHeight-innerHeight);
        // Repeated taps share their destination and velocity instead of restarting an animation.
        if(scrollHold&&!scrollHold.down&&!scrollHold.continuous){
            Object.assign(scrollHold,source,{direction,down:true,started:now,target:Math.max(0,Math.min(limit,scrollHold.target+direction*120))});
            return;
        }
        stopScroll();
        const position=scrollY,target=Math.max(0,Math.min(limit,position+direction*120));if(target===position)return;
        const session=scrollHold={...source,direction,down:true,continuous:false,started:now,last:now,frame:0,position,target,velocity:0,applied:position};
        function tick(now){
            if(scrollHold!==session)return;
            if(!readingAllowed(null,'scroll')){stopScroll();return;}
            const dt=Math.max(0,Math.min(40,now-session.last));session.last=now;
            const shift=scrollY-session.applied;
            if(Math.abs(shift)>1){session.position+=shift;session.target+=shift;}
            const max=Math.max(0,document.scrollingElement.scrollHeight-innerHeight);
            session.target=Math.max(0,Math.min(max,session.target));
            if(session.down&&now-session.started>=120)session.continuous=true;
            if(session.continuous){
                // Carry the tap's velocity into the held motion, without a stationary gap.
                const speed=session.direction*1.8,decay=Math.exp(-dt/60);
                session.position+=speed*dt+(session.velocity-speed)*60*(1-decay);
                session.velocity=speed+(session.velocity-speed)*decay;
            }else{
                // Critically damped motion reaches each 120px target without overshoot.
                const spring=.032,offset=session.position-session.target,c=session.velocity+spring*offset,decay=Math.exp(-spring*dt);
                session.position=session.target+(offset+c*dt)*decay;
                session.velocity=(session.velocity-spring*c*dt)*decay;
            }
            session.position=Math.max(0,Math.min(max,session.position));
            window.scrollTo({top:session.position,behavior:'instant'});session.applied=scrollY;
            if((session.direction<0&&session.position<=0)||(session.direction>0&&session.position>=max)){stopScroll();return;}
            if(!session.down&&!session.continuous&&Math.abs(session.position-session.target)<.25&&Math.abs(session.velocity)<.01){
                window.scrollTo({top:session.target,behavior:'instant'});stopScroll();return;
            }
            session.frame=requestAnimationFrame(tick);
        }
        session.frame=requestAnimationFrame(tick);
    }
    function releaseScroll(code){
        if(scrollHold?.code!==code)return;
        scrollHold.down=false;
        // A quick tap finishes its small eased step; a held scroll stops on release.
        if(scrollHold.continuous)stopScroll();
    }
    function stopReadingMotion(){stopScroll();stopHold();}
    function bindHold(button){
        const direction=Number(button.dataset.notePageHold);
        button.addEventListener('pointerdown',event=>{
            if(event.button!==0||event.isPrimary===false||button.disabled)return;
            event.preventDefault();button.focus({preventScroll:true});
            consumedClicks.set(button,performance.now()+60000);
            startHold(direction,{source:'pointer',id:event.pointerId,button});
            if(hold?.button===button)try{button.setPointerCapture(event.pointerId);}catch(_){}
        });
        button.addEventListener('click',event=>{
            if(event.detail>0&&performance.now()<(consumedClicks.get(button)||0)){event.preventDefault();return;}
            stopHold();if(readingAllowed())go(page+direction);
        });
        button.addEventListener('contextmenu',event=>event.preventDefault());
        button.addEventListener('lostpointercapture',()=>{if(hold?.button===button)stopHold();});
    }
    function requestReveal(id){pendingId=String(id);}
    /* The note he is looking at: the only one of the page, or the one in the middle of the screen. */
    function currentId(){
        if(size===1&&items.length)return String(items[page]?.id??'');
        const seen=capturePreviewViewportAnchor().noteId||document.querySelector('#note-list > .note-item')?.dataset.id;
        return String(seen??'');
    }
    function reveal(id){
        const index=items.findIndex(note=>String(note.id)===String(id));if(index<0)return false;
        if(infinite&&index>=loaded){loaded=index+5;renderNotes(items);return true;}
        const next=size?Math.floor(index/size):0;if(next!==page){page=next;renderNotes(items);remember();}
        return true;
    }
    /* 捲動載入: a marker under the list; when it comes near the screen, show 20 more notes. */
    function setupLoadMore(){
        const list=el('note-list');if(!list||el('note-load-more'))return;
        const more=document.createElement('div');more.id='note-load-more';more.className='note-load-more';more.hidden=true;more.setAttribute('role','status');
        list.after(more);
        const grow=()=>{if(!infinite||loaded>=items.length||document.querySelector('.container').inert)return;loaded+=STEP;filterNotes({background:true});
            requestAnimationFrame(()=>{if(!more.hidden&&more.getBoundingClientRect().top<innerHeight+800)grow();});};
        more.addEventListener('click',grow);
        if(typeof IntersectionObserver==='function'){loadObserver=new IntersectionObserver(entries=>{if(entries.some(e=>e.isIntersecting))grow();},{rootMargin:'0px 0px 800px 0px'});loadObserver.observe(more);}
    }
    function integer(value){const text=String(value).normalize('NFKC').trim(),n=Number(text);return /^[0-9]+$/.test(text)&&Number.isSafeInteger(n)&&n>0?n:null;}
    function initialize(){
        if(initialized)return;initialized=true;
        let hash=2166136261;for(const c of (noteDriveBoot.workspace||noteDriveBoot.appUrl||SCRIPT_URL))hash=Math.imul(hash^c.charCodeAt(0),16777619);
        storageKey='pharmacy-note-reading-v1-'+noteDriveBoot.book+'-'+(hash>>>0).toString(36);
        // Every opening starts with one note per page, on every device (the owner's choice); another number lasts until the
        // site is opened again, also over a change of subject. `saved` still remembers which note was open.
        try{saved=JSON.parse(localStorage.getItem(storageKey)||'{}')||{};}catch(_){saved={};}
        try{
            const kept=JSON.parse(sessionStorage.getItem(KEPT_SIZE)||'null');sessionStorage.removeItem(KEPT_SIZE);
            if(kept&&allowed.has(kept.size)&&Date.now()-kept.at<60000){infinite=kept.size===-1;size=infinite?0:kept.size;}
        }catch(_){}
        if(saved.size!==size&&Number.isSafeInteger(saved.page))saved.page=size?Math.floor(saved.page*Math.max(0,Number(saved.size)||0)/size):0;
        setupLoadMore();
        const search=el('search-input');search.enterKeyHint='search';
        search.addEventListener('keydown',event=>{
            if(event.key!=='Enter'||event.repeat||event.isComposing||composing||(event.keyCode||event.which)===229||event.altKey||event.ctrlKey||event.metaKey)return;
            event.preventDefault();event.stopPropagation();
            clearTimeout(searchRenderTimer);searchRenderTimer=null;savedNoteFocusSession++;
            filterNotes({background:true});
            search.blur();document.body.focus({preventScroll:true});
        });
        el('note-page-size').value=String(size);
        el('note-page-size').addEventListener('change',()=>{
            stopReadingMotion();
            const anchor=items[size?page*size:0]?.id,value=Number(el('note-page-size').value);if(!allowed.has(value))return;
            infinite=value===-1;size=infinite?0:value;page=0;loaded=STEP;if(anchor!=null)requestReveal(anchor);savedNoteFocusSession++;filterNotes();remember();
            if(anchor!=null)focusSavedNoteAfterSave(anchor);else scrollToStart();
        });
        el('note-page-first').onclick=()=>{stopReadingMotion();go(0);};el('note-page-last').onclick=()=>{stopReadingMotion();go(pageCount()-1);};
        document.querySelectorAll('[data-note-page-hold]').forEach(bindHold);
        window.addEventListener('keydown',event=>{
            const key=event.key?.toLowerCase();
            if(event.altKey||event.ctrlKey||event.metaKey)stopScroll();
            if(!['a','d','w','s'].includes(key)){if(['ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' ','Escape'].includes(event.key))stopScroll();return;}
            const scrolling=key==='w'||key==='s';
            if(!readingAllowed(event,scrolling?'scroll':'page')){stopReadingMotion();return;}
            event.preventDefault();event.stopPropagation();if(event.repeat)return;
            if(scrolling)startScroll(key==='w'?-1:1,{code:event.code||key});
            else startHold(key==='a'?-1:1,{source:'keyboard',code:event.code||key});
        },true);
        window.addEventListener('keyup',event=>{const code=event.code||event.key?.toLowerCase();if(hold?.source==='keyboard'&&code===hold.code)stopHold();releaseScroll(code);},true);
        document.addEventListener('pointerup',event=>{if(hold?.source==='pointer'&&hold.id===event.pointerId)stopHold();},true);
        document.addEventListener('pointercancel',stopReadingMotion,true);
        document.addEventListener('pointermove',event=>{
            if(hold?.source!=='pointer'||hold.id!==event.pointerId)return;const r=hold.button.getBoundingClientRect(),pad=18;
            if(event.clientX<r.left-pad||event.clientX>r.right+pad||event.clientY<r.top-pad||event.clientY>r.bottom+pad)stopHold();
        },{passive:true});
        document.addEventListener('pointerdown',event=>{stopScroll();if(!event.target.closest?.('[data-note-page-hold]'))stopHold();},true);
        document.addEventListener('focusin',event=>{if(typingTarget(event.target))stopReadingMotion();});
        document.addEventListener('compositionstart',()=>{composing=true;stopReadingMotion();},true);
        document.addEventListener('compositionend',()=>{composing=false;},true);
        window.addEventListener('blur',stopReadingMotion);window.addEventListener('pagehide',stopReadingMotion);
        window.addEventListener('wheel',stopScroll,{passive:true});window.addEventListener('touchstart',stopScroll,{passive:true});
        document.addEventListener('visibilitychange',()=>{if(document.hidden)stopReadingMotion();});
        function goToInputPage(){
            const n=integer(el('note-page-input').value);
            if(!n||n>pageCount()){update();message('請輸入 1 到 '+pageCount()+' 之間的頁碼。');return;}
            go(n-1);update();
        }
        el('note-page-input').addEventListener('change',goToInputPage);
        el('note-page-jump').addEventListener('submit',event=>{event.preventDefault();el('note-page-input').blur();goToInputPage();});
        window.addEventListener('beforeprint',()=>{
            stopReadingMotion();if(printState)return;printState={page,x:scrollX,y:scrollY};filterNotes();
        });
        window.addEventListener('afterprint',()=>{
            if(!printState)return;const previous=printState;printState=null;page=previous.page;filterNotes();
            requestAnimationFrame(()=>scrollTo(previous.x,previous.y));
        });
        // The Apps Script page lives in an iframe. Give the reading surface keyboard focus on startup.
        if(!document.body.hasAttribute('tabindex'))document.body.tabIndex=-1;
        if(document.activeElement===document.body)document.body.focus({preventScroll:true});
        update();
    }
    function adjacentImageIds(){
        if(!size||!items.length)return[];
        const nearby=[...items.slice((page+1)*size,(page+2)*size),...items.slice(Math.max(0,(page-1)*size),page*size)];
        const ids=new Set();for(const note of nearby){
            // Packed HTML can also contain annotation ids; only ids with preview descriptors are fetched.
            for(const match of JSON.stringify(note).matchAll(/note-local-asset:([a-zA-Z0-9-]+)/g)){ids.add(match[1]);if(ids.size>=48)return[...ids];}
        }
        return[...ids];
    }
    return {initialize,keepSizeForNextSubject,select,requestReveal,reveal,adjacentImageIds,step:delta=>go(page+delta),isFlipping:()=>!!hold,goTo:index=>go(index),currentId,bottomInset:()=>{const dock=el('note-reader-dock')||el('note-page-dock');return dock&&!dock.hidden?dock.offsetHeight+16+(parseFloat(getComputedStyle(dock).bottom)||8):18;},state:()=>({size,page,count:pageCount(),total:items.length})};
})();

/* Background search updates keep existing rows, decoded images and the reader's viewport. */
const noteSearchViewport=(()=>{
    const signatures=new WeakMap();let renderedContext=null;
    const context=()=>JSON.stringify([document.getElementById('search-input').value.trim().toLowerCase(),!!isStarFilterActive,activeCategoryFilterId||null,randomDrawState.active?randomDrawState.selectedIds:null]);
    function signature(note,index){
        const images=Array.isArray(note.images)&&note.images.length?note.images:note.image?[note.image]:[];
        return JSON.stringify([index,note.title||'',note.text||'',images,!!note.starred,getNoteCategoryIds(note).map(id=>getCategoryById(id)||null)]);
    }
    function filterOptions(options={}){
        // A newly typed query or explicit filter change still follows the normal first-page behavior.
        if(!options.background||renderedContext!==context())return {background:false};
        const anchor=noteBrowse.isFlipping()||document.querySelector('.modal-overlay.active')?null:capturePreviewViewportAnchor();
        if(anchor?.noteId)noteBrowse.requestReveal(anchor.noteId);
        return {background:true,anchor};
    }
    function begin(list,notes,options){
        const indices=new Map(notesData.map((note,index)=>[String(note.id),index]));
        const rows=notes.map(note=>({id:String(note.id),signature:signature(note,indices.get(String(note.id))??0)}));
        const current=[...list.children],byId=new Map(current.map(node=>[node.dataset.id,node]));
        const unchanged=!!options.background&&current.length===rows.length&&rows.every((row,index)=>current[index].dataset.id===row.id&&signatures.get(current[index])===row.signature);
        const update={list,rows:new Map(rows.map(row=>[row.id,row])),byId,nodes:[],background:!!options.background,anchor:options.anchor,unchanged};
        renderedContext=context();return update;
    }
    function reuse(update,note){
        if(!update.background)return null;
        const id=String(note.id),node=update.byId.get(id);
        if(node&&signatures.get(node)===update.rows.get(id)?.signature){update.nodes.push(node);return node;}
        return null;
    }
    function add(update,note,node){signatures.set(node,update.rows.get(String(note.id)).signature);update.nodes.push(node);}
    function commit(update){
        const {list,nodes,anchor}=update;
        if(!update.background){const fragment=document.createDocumentFragment();for(const node of nodes)fragment.appendChild(node);list.replaceChildren(fragment);return;}
        // Never detach unchanged rows into a fragment: that discards cached layout and image state.
        const wanted=new Set(nodes);
        for(const node of [...list.children])if(!wanted.has(node))node.remove();
        let cursor=list.firstElementChild;
        for(const node of nodes){if(node===cursor)cursor=cursor.nextElementSibling;else list.insertBefore(node,cursor);}
        if(!anchor)return;
        const node=nodes.find(node=>node.dataset.id===anchor.noteId);
        if(node&&Number.isFinite(anchor.noteTop)){
            const delta=node.getBoundingClientRect().top-anchor.noteTop;
            if(Math.abs(delta)>.5)window.scrollTo({left:anchor.scrollX,top:window.scrollY+delta,behavior:'instant'});
        }else if(Math.abs(window.scrollY-anchor.scrollY)>.5){
            window.scrollTo({left:anchor.scrollX,top:anchor.scrollY,behavior:'instant'});
        }
        // Position correction is synchronous. No delayed timer can pull the reader back after scrolling.
    }
    // Manual reading cancels a saved-note positioning request even before its first animation frame.
    window.addEventListener('wheel',()=>{savedNoteFocusSession++;},{passive:true});
    window.addEventListener('touchstart',()=>{savedNoteFocusSession++;},{passive:true});
    return {filterOptions,begin,reuse,add,commit};
})();

/* Canonical asset references stay in src/metadata; srcset is a disposable display preview. */
const noteInstantEditor=(()=>{
    const prefix='note-local-asset:',pending=new WeakMap();let initialized=false;
    const placeholder='data:image/svg+xml;base64,'+btoa('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="#edf2ef"/></svg>');
    const isToken=value=>typeof value==='string'&&value.startsWith(prefix);
    function clean(clone){
        for(const image of clone.querySelectorAll('img[data-note-editor-dimensions]')){image.removeAttribute('width');image.removeAttribute('height');image.removeAttribute('data-note-editor-dimensions');}
        for(const image of clone.querySelectorAll('img[data-note-editor-preview]')){
            image.removeAttribute('srcset');image.removeAttribute('data-note-editor-preview');
            image.classList.remove('note-editor-image-loading','note-editor-image-error');
            image.removeAttribute('title');
        }
    }
    function decorate(image){
        const source=image.getAttribute('src')||'';if(!isToken(source))return;
        const id=source.slice(prefix.length);if(pending.get(image)===id)return;pending.set(image,id);
        const d=window.noteDriveCloud?.dimensions(id)||{};
        if(d.width&&d.height&&!image.hasAttribute('width')&&!image.hasAttribute('height')){image.width=d.width;image.height=d.height;image.dataset.noteEditorDimensions='1';}
        image.dataset.noteEditorPreview=id;image.srcset=(window.noteDriveCloud?.peekPreview(id)||placeholder)+' 1x';
        image.classList.add('note-editor-image-loading');image.title='圖片預覽在背景載入，現在可以編輯文字。';
        const job=window.noteDriveCloud?.hasRemoteAsset(id)?window.noteDriveCloud.ensurePreview(id):notePersistence.resolveEditorValue(source);
        Promise.resolve(job).then(value=>{
            if(!image.isConnected||image.getAttribute('src')!==source)return;
            image.srcset=value+' 1x';image.classList.remove('note-editor-image-loading','note-editor-image-error');image.title='放大或畫記時讀取這張原圖。';
        }).catch(()=>{if(image.isConnected&&image.getAttribute('src')===source){image.classList.remove('note-editor-image-loading');image.classList.add('note-editor-image-error');image.title='預覽暫時無法讀取；原圖與畫記保留，可稍後開啟這張圖片重試。';pending.delete(image);}});
    }
    function prepare(){document.getElementById('modal-text')?.querySelectorAll('img').forEach(decorate);}
    function prepareGallery(){document.getElementById('preview-grid')?.querySelectorAll('img').forEach(decorate);}
    async function resolveGallery(index){
        const source=currentPastedImages[index],request=noteOpenRequest;
        if(!source)return false;
        const full=await notePersistence.resolveEditorValue(source),key=noteImageEditor.galleryKey(full),metadata=currentGalleryImageEdits[key];
        const resolved=isToken(metadata)?JSON.parse(await notePersistence.resolveEditorValue(metadata)):metadata;
        if(request!==noteOpenRequest||currentPastedImages[index]!==source||!document.getElementById('noteModal').classList.contains('active'))return false;
        currentPastedImages[index]=full;if(resolved)currentGalleryImageEdits[key]=resolved;
        renderPreviewGrid();return true;
    }
    function initialize(){
        if(initialized)return;initialized=true;
        const editor=document.getElementById('modal-text');new MutationObserver(records=>{
            for(const record of records)for(const node of record.addedNodes){
                if(node.nodeType!==Node.ELEMENT_NODE)continue;
                if(node.matches('img'))decorate(node);node.querySelectorAll('img').forEach(decorate);
            }
        }).observe(editor,{childList:true,subtree:true});
        const originalGalleryData=noteImageEditor.galleryData;
        noteImageEditor.galleryData=()=>currentPastedImages.some(isToken)?{...currentGalleryImageEdits}:originalGalleryData();
        const originalOpen=noteImageEditor.open;
        noteImageEditor.open=async(target,recoveredDraft=null)=>{
            const request=noteOpenRequest;
            try{
                if(target.image){
                    const image=inlineImageNode(target.image),source=image?.getAttribute('src')||'',metadata=image?.getAttribute('data-note-image-edit');
                    const [full,edit]=await Promise.all([notePersistence.resolveEditorValue(source),isToken(metadata)?notePersistence.resolveEditorValue(metadata):metadata]);
                    if(request!==noteOpenRequest||!image?.isConnected||image.getAttribute('src')!==source||!document.getElementById('noteModal').classList.contains('active'))return;
                    image.src=full;image.removeAttribute('srcset');image.removeAttribute('data-note-editor-preview');image.classList.remove('note-editor-image-loading','note-editor-image-error');
                    if(edit)image.setAttribute('data-note-image-edit',edit);target={...target,image};
                }else if(target.gallery!=null&&!await resolveGallery(target.gallery))return;
                if(request===noteOpenRequest)return originalOpen(target,recoveredDraft);
            }catch(_){showPreviewModeToast('這張原圖尚未讀取完成；文字仍可編輯，原圖與畫記保留。');}
        };
        const originalMove=window.moveGalleryImageInline;
        window.moveGalleryImageInline=async index=>{try{if(await resolveGallery(index))originalMove(index);}catch(_){showPreviewModeToast('這張圖片尚未讀取完成，請稍後再移入文字；原圖仍保留。');}};
    }
    return {initialize,prepare,prepareGallery,clean};
})();


/* 「↩ 回 87」 (v60): after a jump (第一頁／最後一頁, a typed page number, search, 分類, 備忘錄, a link, a new note, a long hold on
 * the page buttons) one click goes back to the page he was reading. The small button stands OUTSIDE the bottom bar and is
 * absolutely positioned, so no other button ever moves. The lower side button of the mouse does the same (10-notes-and-filters.js).
 * Only places in the whole list are remembered (a note id, not a number), only in this tab, newest first. */
const noteReturn=(()=>{
    'use strict';
    const MAX=10,STAY=4000,FAR=5,KEEP_MS=30*60000,KEEP_TURNS=30;
    let now=null,since=0,landed=false,places=[],turns=0;
    const pageOf=id=>{const index=notesData.findIndex(note=>String(note.id)===id);return index<0?-1:now?.size?Math.floor(index/now.size):index;};
    function remember(place){
        // Looked at for a moment only, on the way (last page → first page): the place before that still counts.
        if(landed&&Date.now()-since<STAY&&places.length)return;
        places=[...places.filter(p=>p.id!==place.id),{id:place.id,at:Date.now()}].slice(-MAX);turns=0;
    }
    /* Called by the page list for everything it is about to show. */
    function shown(next){
        const previous=now;now=next;
        if(!next.normal){if(previous?.normal&&previous.id)remember(previous);if(previous?.normal){since=Date.now();landed=true;}return;}
        if(!previous||!previous.normal){since=Date.now();landed=true;arrived();return;}
        if(!next.id||!next.size||next.size!==previous.size||next.page===previous.page||next.id===previous.id)return;
        const was=pageOf(previous.id);
        if(was<0||Math.abs(next.page-previous.page)<=1||Math.abs(next.page-was)<=1){since=Date.now();landed=false;if(++turns>KEEP_TURNS)places=[];}
        else {remember(previous);since=Date.now();landed=true;}
        arrived();
    }
    function arrived(){if(places.length&&pageOf(places.at(-1).id)===now.page)places.pop();}
    /* A page button or A／D held down for a while is a jump too. */
    function flipped(from,page){
        if(!from?.normal||!from.id||!now?.normal||Math.abs(page-from.page)<FAR)return;
        landed=false;remember(from);arrived();
    }
    const last=()=>{
        while(places.length&&(Date.now()-places.at(-1).at>KEEP_MS||pageOf(places.at(-1).id)<0))places.pop();
        return places.at(-1)||null;
    };
    function back(){
        const place=last();if(!place||document.querySelector('.container').inert)return false;
        places.pop();
        const kept=places;places=[];   // going back is not a jump itself
        if(now?.normal&&now.size)noteBrowse.goTo(pageOf(place.id));
        else {resetFiltersForNoteJump();noteBrowse.requestReveal(place.id);filterNotes();if(now?.size===1)window.scrollTo(0,0);else locateNote(place.id);}
        places=kept;landed=false;since=Date.now();arrived();paint();noteSearchNavigation.layoutDock();
        return true;
    }
    function paint(){
        const button=document.getElementById('dock-return');if(!button)return;
        const place=last(),page=place?pageOf(place.id):-1;
        button.hidden=!place;
        if(!place)return;
        const note=resolveLinkedNote(place.id),title=note?(cleanNoteTitle(note.title||'')||notePlainText(note.text||'').replace(/\s+/g,' ').trim()).slice(0,24):'';
        const number=String(page+1);
        if(button.querySelector('b').textContent!==number)button.querySelector('b').textContent=number;
        button.setAttribute('aria-label','回到剛才的第 '+number+' 頁');button.dataset.toolLabel='回到剛才的第 '+number+' 頁';
        button.dataset.toolDetail=(title?title+'\n':'')+'滑鼠側鍵（後面那顆）也可以';
    }
    return {shown,flipped,back,paint,here:()=>now&&{...now}};
})();
/* Source: 80-ocr-search.js */
/* OCR is derived, resumable and low priority. It never enters a note revision. */
const noteImageSearch=(()=>{
    const engine='drive-ocr-auto-v2',holdCodes=['OCR_QUOTA','OCR_REQUEST','OCR_PERMISSION'];
    const entries=new Map(),assets=new Map(),noteCache=new WeakMap(),checked=new Set(),localRead=new Set(),failed=new Map(),holds=new Map();let assetVersion=0;
    const scope='note-ocr-v1-'+(noteDriveBoot.workspace||noteDriveBoot.appUrl)+'-'+noteDriveBoot.book;
    const cache=createNoteReadCache(scope);let started=false,paused=false,timer=null,busy=false,indexReady=false,indexError='',noticeTimer=null,refreshTimer=null,renderCache=null,force=false,holdUntil=0,idleUntil=0;
    const activeEditor=()=>!!document.querySelector('.modal-overlay.active');
    const canWork=()=>!paused&&Date.now()>=idleUntil&&(force||Date.now()>=holdUntil)&&!document.hidden&&navigator.onLine!==false&&!activeEditor()&&!window.noteDriveCloud?.isBusy();
    function refreshHold(){holdUntil=Math.max(0,...[...holds].filter(([key])=>assets.has(key)).map(([,until])=>until));}
    function schedule(delay=1500){clearTimeout(timer);timer=setTimeout(()=>void pump(),delay);}
    function publish(){
        renderStatus();clearTimeout(noticeTimer);
        function refreshResults(){
            if(Date.now()<idleUntil||noteBrowse.isFlipping()){noticeTimer=setTimeout(refreshResults,350);return;}
            if(document.getElementById('search-input').value.trim()&&!activeEditor())filterNotes({background:true});
        }
        noticeTimer=setTimeout(refreshResults,180);
    }
    function setEntry(key,entry){
        if(!entry.complete&&entry.engine!==engine&&['OCR_SERVICE','OCR_REQUEST','OCR_PERMISSION'].includes(entry.code)){
            entry={...entry,engine};for(const name of ['error','code','retryAfter','diagnostic'])delete entry[name];
        }
        if(!entry.complete&&holdCodes.includes(entry.code))holds.set(key,entry.retryAfter||0);else holds.delete(key);
        refreshHold();entries.set(key,entry);return entry;
    }
    async function remember(key,entry){entry=setEntry(key,entry);await cache.put([['entry:'+key,entry]]);publish();}
    function errorDetails(){
        const entry=[...assets.keys()].map(key=>entries.get(key)).find(entry=>entry?.error),d=entry?.diagnostic;
        return ['圖片文字辨識錯誤','網站版本：'+(noteDriveBoot.release||'未知'),entry?.error||indexError||[...failed.values()].find(value=>value.message)?.message||'',d?'階段：'+d.stage+'\nHTTP：'+d.status+'\n原因：'+(d.reasons||[]).join(', ')+'\n欄位：'+((d.fields||[]).join(', ')||'Google 未指定'):'', '筆記與原圖儲存不受辨識失敗影響；可按「重試辨識」接續。'].filter(Boolean).join('\n\n');
    }
    function keysFor(note){
        const saved=noteCache.get(note);if(saved?.version===assetVersion)return saved.keys;
        const keys=[...new Set(notePersistence.imageSearchIds(note).map(id=>window.noteDriveCloud.assetDescriptor(id)?.file?.key).filter(Boolean))];
        noteCache.set(note,{version:assetVersion,keys});return keys;
    }
    function refresh(){
        if(!started)return;
        assets.clear();assetVersion++;
        for(const note of notesData){
            const keys=[];for(const id of notePersistence.imageSearchIds(note)){
                const d=window.noteDriveCloud.assetDescriptor(id);if(!d?.file)continue;
                const key=d.file.key;if(!assets.has(key))assets.set(key,{id,descriptor:d});keys.push(key);
            }
            noteCache.set(note,{version:assetVersion,keys:[...new Set(keys)]});
        }
        refreshHold();publish();schedule(1500);
    }
    let statusSeenWork=false,statusQuiet=false,statusHideTimer=0;
    function renderStatus(){
        const root=document.getElementById('note-image-search-status');if(!root)return;
        const list=[...assets.keys()],done=list.filter(key=>entries.get(key)?.complete).length;
        // Show the line only while pictures are still being read; when everything is done, it
        // says so for a few seconds and then hides (nothing shown if all was already done).
        if(done<list.length&&!indexReady&&!statusSeenWork)statusQuiet=true;   // still reading saved results: nothing to report yet
        else if(done<list.length){statusSeenWork=true;clearTimeout(statusHideTimer);statusHideTimer=0;statusQuiet=false;}
        else if(!statusSeenWork)statusQuiet=true;
        else if(!statusHideTimer&&!statusQuiet)statusHideTimer=setTimeout(()=>{statusQuiet=true;statusHideTimer=0;renderStatus();},4000);
        root.hidden=!assets.size||statusQuiet;
        const errored=list.map(key=>entries.get(key)?.error||failed.get(key)?.message).find(Boolean)||indexError,httpError=list.map(key=>entries.get(key)?.diagnostic?.status).find(Boolean);
        const text=done===list.length?'圖片文字已可搜尋：'+done+' 張':paused?'圖片文字辨識已暫停：'+done+'／'+list.length+' 張':errored?(httpError?'圖片文字辨識遇到 '+httpError+'：':'圖片文字辨識稍後接續：')+done+'／'+list.length+' 張':'正在背景建立圖片文字索引：'+done+'／'+list.length+' 張；現在可搜尋已完成的圖片。';
        root.querySelector('span').textContent=text;root.title=errored||'只辨識新圖片，結果會保存在 Drive；原圖、畫記與筆記不會被改寫。';
        const pause=root.querySelector('[data-ocr-pause]');pause.hidden=done===list.length;pause.textContent=paused?'繼續辨識':'暫停';
        root.querySelector('[data-ocr-retry]').hidden=!errored;
        root.querySelector('[data-ocr-details]').hidden=!errored;
    }
    async function loadIndex(){
        let keys=[...assets.keys()].filter(key=>!checked.has(key));if(!keys.length){indexReady=true;return;}
        const localKeys=keys.filter(key=>!localRead.has(key));
        for(let i=0;i<localKeys.length;i+=64){const group=localKeys.slice(i,i+64),values=await Promise.all(group.map(key=>cache.get('entry:'+key)));group.forEach((key,n)=>{localRead.add(key);if(values[n])setEntry(key,values[n]);});}
        publish();
        if(document.hidden||navigator.onLine===false)return;
        // A picture whose text is already complete on this device never changes: only ask Drive about the rest.
        for(const key of keys)if(entries.get(key)?.complete)checked.add(key);
        keys=keys.filter(key=>!checked.has(key));
        for(let i=0;i<keys.length;i+=2000){
            const group=keys.slice(i,i+2000),result=await noteDriveRpc('ocrIndex',{keys:group},noteDriveBoot.book,undefined,20);
            const saved=Object.entries(result.entries||{}).map(([key,entry])=>[key,setEntry(key,entry)]);if(saved.length)await cache.put(saved.map(([key,entry])=>['entry:'+key,entry]));publish();
            group.forEach(key=>checked.add(key));
        }
        indexReady=true;indexError='';
    }
    async function tile(item,entry){
        const d=item.descriptor;
        if(d.kind==='data-url'&&['image/jpeg','image/png','image/gif','image/bmp'].includes(d.file.mime)&&d.file.bytes<=2000000)return {index:0,total:1};
        if(renderCache?.key!==d.file.key){
            const source=await window.noteDriveCloud.ensureAsset(item.id,undefined,20),image=new Image();image.src=source;await noteImageReady(image);
            const cols=Math.max(1,Math.ceil((image.naturalWidth-64)/1936)),rows=Math.max(1,Math.ceil((image.naturalHeight-64)/1936));
            if(cols*rows>64)throw new Error('這張圖片過長，暫時無法建立完整文字索引；原圖仍可閱讀與編輯。');
            if(renderCache)renderCache.image.src='';renderCache={key:d.file.key,image,cols,rows};
        }
        const {image,cols,rows}=renderCache,total=cols*rows;
        const index=Array.from({length:total},(_,i)=>i).find(i=>!Object.prototype.hasOwnProperty.call(entry?.parts||{},String(i)));
        if(index==null)return null;
        const x=index%cols*1936,y=Math.floor(index/cols)*1936,w=Math.min(2000,image.naturalWidth-x),h=Math.min(2000,image.naturalHeight-y);
        const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;const context=canvas.getContext('2d');context.fillStyle='#fff';context.fillRect(0,0,w,h);context.drawImage(image,x,y,w,h,0,0,w,h);
        let blob;for(const quality of [.92,.82,.68]){blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',quality));if(blob&&blob.size<=2000000)break;}
        canvas.width=canvas.height=1;if(!blob||blob.size>2000000)throw new Error('這張圖片的辨識分區過大，稍後可重試。');
        const bytes=new Uint8Array(await blob.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768));
        return {index,total,mime:'image/jpeg',data:btoa(binary)};
    }
    async function pump(){
        timer=null;if(busy)return;busy=true;
        try{
            if(!indexReady||[...assets.keys()].some(key=>!checked.has(key)))await loadIndex();
            if(!canWork())return;
            const key=[...assets.keys()].find(key=>!entries.get(key)?.complete&&(force||Math.max(entries.get(key)?.retryAfter||0,failed.get(key)?.until||0)<=Date.now()));
            if(!key)return;
            const item=assets.get(key),entry=entries.get(key),part=await tile(item,entry);
            if(!part||!canWork())return;
            const result=await noteDriveRpc('ocrRecognize',{file:item.descriptor.file,part,force},noteDriveBoot.book,undefined,20);force=false;
            if(result.entry)await remember(key,result.entry);
            if(result.pending)failed.set(key,{until:result.retryAfter||Date.now()+30000,message:'另一個視窗正在辨識，完成後會接續。'});else failed.delete(key);
        }catch(error){
            indexError=String(error.message||error);
            const key=renderCache?.key;if(key)failed.set(key,{until:Date.now()+60000,message:indexError});
        }finally{busy=false;if(renderCache&&(!canWork()||entries.get(renderCache.key)?.complete)){renderCache.image.src='';renderCache=null;}renderStatus();if([...assets.keys()].some(key=>!entries.get(key)?.complete))schedule(indexError||holdUntil>Date.now()?30000:1800);}
    }
    function start(){
        if(started)return;started=true;try{paused=localStorage.getItem(scope+':paused')==='1';}catch(_){}
        const status=document.createElement('div');status.id='note-image-search-status';status.hidden=true;
        status.innerHTML='<span role="status" aria-live="polite"></span><button type="button" data-ocr-pause>暫停</button><button type="button" data-ocr-details hidden>錯誤內容</button><button type="button" data-ocr-retry hidden>重試辨識</button>';
        document.querySelector('.top-bar').after(status);
        status.querySelector('[data-ocr-pause]').onclick=()=>{paused=!paused;try{localStorage.setItem(scope+':paused',paused?'1':'0');}catch(_){}renderStatus();if(!paused)schedule(100);};
        status.querySelector('[data-ocr-retry]').onclick=()=>{indexError='';failed.clear();holds.clear();force=true;holdUntil=0;paused=false;try{localStorage.setItem(scope+':paused','0');}catch(_){}schedule(100);};
        status.querySelector('[data-ocr-details]').onclick=()=>alert(errorDetails());
        window.addEventListener('note-drive-state',()=>{clearTimeout(refreshTimer);refreshTimer=setTimeout(refresh,350);});
        document.addEventListener('visibilitychange',()=>{if(!document.hidden)schedule(300);});window.addEventListener('online',()=>schedule(300));
        window.addEventListener('scroll',()=>{idleUntil=Date.now()+1500;},{passive:true});
        refresh();
    }
    function markImages(root){
        const query=normalizeSearchText(document.getElementById('search-input').value);
        for(const image of root.querySelectorAll('img')){
            const src=image.getAttribute('src')||'',id=image.dataset.cloudOriginal||image.dataset.cloudAsset||(src.startsWith('note-local-asset:')?src.slice(17):'');
            const key=window.noteDriveCloud?.assetDescriptor(id)?.file?.key,value=entries.get(key)?.text,text=typeof value==='string'?normalizeSearchText(value):'';
            image.classList.toggle('note-image-text-match',!!query&&text.includes(query));
        }
    }
    return {start,refresh,markImages,text:note=>keysFor(note).map(key=>entries.get(key)?.text||'').join(' '),state:()=>({total:assets.size,completed:[...assets.keys()].filter(key=>entries.get(key)?.complete).length,busy,paused})};
})();


/* Source: 85-search-navigation.js */
/* Search decorations affect reader DOM only; canonical note HTML is unchanged. */
const noteSearchNavigation = (() => {
    let initialized = false, cursor = null, lastQuery = '', busy = false, layoutFrame = 0;
    // The word you jump to flashes once (1.8 s, see css: note-search-flash) and then looks like normal text again.
    const FLASH_MS = 1800; let flashStart = 0, flashTimer = 0;
    function flash(nodes) {
        clearTimeout(flashTimer);
        document.querySelectorAll('.note-current-search-hit').forEach(node => {node.classList.remove('note-current-search-hit'); node.style.animationDelay = '';});
        flashStart = performance.now();
        nodes.forEach(node => node.classList.add('note-current-search-hit'));
        flashTimer = setTimeout(() => {flashStart = 0; document.querySelectorAll('.note-current-search-hit').forEach(node => {node.classList.remove('note-current-search-hit'); node.style.animationDelay = '';});}, FLASH_MS + 100);
    }
    function layoutDock() {
        cancelAnimationFrame(layoutFrame);
        layoutFrame=requestAnimationFrame(()=>{
            const dock=document.getElementById('note-reader-dock');if(!dock)return;
            const pages=document.getElementById('note-page-dock'),panel=document.getElementById('note-search-navigation');
            // The subject menu and the quick buttons stay while searching, even when nothing was found
            // (that is exactly when you want to look in another subject).
            const show=!pages.hidden||!panel.hidden||notesData.length>0;
            for(const id of ['note-dock-book-group','note-quick-actions'])document.getElementById(id).hidden=!show;
            dock.classList.toggle('dock-searching',!panel.hidden);
            dock.hidden=[...dock.children].every(node=>node.hidden||node.id==='dock-return');
            document.body.classList.toggle('note-reader-docked',!dock.hidden);
            let lineTop=null;
            for(const node of dock.children){
                if(node.hidden||node.id==='note-reader-message'||node.id==='dock-return')continue;
                const top=node.offsetTop;
                node.toggleAttribute('data-line-start',lineTop===null||Math.abs(top-lineTop)>4);
                lineTop=top;
            }
            const height=dock.hidden?0:Math.ceil(dock.getBoundingClientRect().height);
            document.documentElement.style.setProperty('--note-reader-dock-height',height+'px');
            // 「↩ 回 87」 stands to the right of the bar; without room there it stands above the bar's right end.
            const back=document.getElementById('dock-return');
            let above=false;
            if(back&&!back.hidden){
                const bar=dock.getBoundingClientRect(),last=document.getElementById('note-page-last').getBoundingClientRect();
                above=innerWidth>650?bar.right+back.offsetWidth+14>document.documentElement.clientWidth:last.right+back.offsetWidth+10>bar.right;   // phone: the free end of the page row
                back.classList.toggle('dock-return-above',above);
            }
            document.body.classList.toggle('note-return-above',above);
        });
    }
    const query = () => normalizeSearchText(document.getElementById('search-input').value);
    const candidates = () => randomDrawState.active
        ? randomDrawState.selectedIds.map(resolveLinkedNote).filter(Boolean)
        : getNormallyFilteredNotes();
    function normalizedMap(text) {
        let normalized = ''; const starts = [], ends = [];
        const fallback = function*(){let index=0;for(const segment of text){yield {segment,index};index+=segment.length;}};
        const chunks = typeof Intl.Segmenter === 'function'
            ? new Intl.Segmenter(undefined, {granularity:'grapheme'}).segment(text)
            : fallback();
        for (const chunk of chunks) for (const character of chunk.segment.normalize('NFKC').toLowerCase()) {
            const value = /\s/.test(character) ? ' ' : character;
            if (value === ' ' && normalized.endsWith(' ')) { if (ends.length) ends[ends.length-1] = chunk.index + chunk.segment.length; continue; }
            for (let i = 0; i < value.length; i++) { starts.push(chunk.index); ends.push(chunk.index + chunk.segment.length); }
            normalized += value;
        }
        return {text:normalized, starts, ends};
    }
    function ranges(text, term, limit = 150) {
        if (!term || !normalizeSearchText(text).includes(term)) return [];
        const map = normalizedMap(text), result = [];
        for (let from = 0; term && result.length < limit;) {
            const index = map.text.indexOf(term, from); if (index < 0) break;
            result.push([map.starts[index], map.ends[index + term.length - 1]]); from = index + term.length;
        }
        return result;
    }
    function markedText(text, term) {
        const found = ranges(text, term, 20); let output = '', start = 0;
        for (const [a,b] of found) { output += escapeHtml(text.slice(start,a)) + '<mark>' + escapeHtml(text.slice(a,b)) + '</mark>'; start = b; }
        return output + escapeHtml(text.slice(start));
    }
    function excerpt(text, term) {
        const compact = String(text || '').replace(/\s+/g, ' ').trim(), first = ranges(compact, term, 1)[0];
        if (!first) return '';
        const start = Math.max(0, first[0]-40), end = Math.min(compact.length, first[1]+90);
        return (start ? '…' : '') + markedText(compact.slice(start,end), term) + (end < compact.length ? '…' : '');
    }
    // Text that reads as one line, even when part of it is bold / coloured / underlined (「<b>防</b>風」),
    // so a search word can be found across those formatting changes. Paragraphs, line breaks, tables,
    // pictures and formulas end a run, so words are never joined across them.
    const INLINE = new Set('a abbr b big cite code del dfn em font i ins kbd mark q s samp small span strike strong sub sup time u var'.split(' '));
    const SKIP = 'script,style,button,textarea,template,[data-note-math]';
    const ATOMIC = '[data-inline-image],[data-note-table],[data-note-math]';
    function textRuns(root) {
        const runs = []; let run = [];
        const flush = () => {if (run.length) runs.push(run); run = [];};
        const visit = node => {
            for (let child = node.firstChild; child; child = child.nextSibling) {
                if (child.nodeType === 3) {if (child.data) run.push(child); continue;}
                if (child.nodeType !== 1) continue;
                if (child.matches(SKIP)) {flush(); continue;}
                const breaks = !INLINE.has(child.localName) || child.matches(ATOMIC);
                if (breaks) flush();
                visit(child);
                if (breaks) flush();
            }
        };
        visit(root); flush();
        return runs;
    }
    // Wrap the found words of one run in <mark>s. A word split over several pieces gets one mark per
    // piece: the first is the stop for 上一處／下一處／F3 (data-search-hit), the rest follow it (data-search-part).
    function markRun(run, found, firstGroup) {
        let base = 0;
        for (const node of run) {
            const start = base, end = base + node.data.length; base = end;
            const pieces = [];
            found.forEach(([a, b], k) => {
                const from = Math.max(a, start), to = Math.min(b, end);
                if (from < to) pieces.push([from - start, to - start, firstGroup + k, a >= start]);
            });
            if (!pieces.length) continue;
            const fragment = document.createDocumentFragment(), data = node.data; let offset = 0;
            for (const [a, b, group, first] of pieces) {
                fragment.append(data.slice(offset, a));
                const mark = document.createElement('mark');
                if (first) mark.dataset.searchHit = '1'; else mark.dataset.searchPart = '1';
                mark.dataset.searchGroup = String(group); mark.textContent = data.slice(a, b);
                fragment.append(mark); offset = b;
            }
            fragment.append(data.slice(offset)); node.replaceWith(fragment);
        }
    }
    function decorate(root, options = {}) {
        if (!root) return;
        const hit=options.preserveViewport&&!noteBrowse.isFlipping()&&!document.querySelector('.modal-overlay.active')?document.elementFromPoint(innerWidth*.5,innerHeight*.45):null;
        const anchor=hit?.closest('.note-text,.note-images-container,.note-title-display');
        const anchorTop=anchor&&root.contains(anchor)?anchor.getBoundingClientRect().top:null;
        const term = query();
        root.querySelectorAll('mark[data-search-hit],mark[data-search-part]').forEach(mark => mark.replaceWith(...mark.childNodes));
        root.querySelectorAll('.note-search-excerpt').forEach(node => node.remove());
        if (!term) { update(); return; }
        for (const item of root.querySelectorAll('.note-item')) {
            const note = resolveLinkedNote(item.dataset.id); if (!note) continue;
            let count = 0;
            for (const content of item.querySelectorAll('.note-title-display,.note-text')) {
                content.normalize();
                for (const run of textRuns(content)) {
                    if (count >= 150) break;
                    const text = run.length === 1 ? run[0].data : run.map(node => node.data).join('');
                    const found = ranges(text, term, 150-count); if (!found.length) continue;
                    markRun(run, found, count); count += found.length;
                }
            }
            // The list is sometimes redrawn right after a jump (scrolling, loading more notes): let the flash finish.
            const elapsed = flashStart ? performance.now() - flashStart : Infinity;
            if (elapsed < FLASH_MS && cursor && term === lastQuery && cursor.id === String(item.dataset.id))
                item.querySelectorAll('mark[data-search-group="'+cursor.hit+'"]').forEach(mark => {mark.style.animationDelay = -Math.round(elapsed) + 'ms'; mark.classList.add('note-current-search-hit');});
            const ocr = noteImageSearch.text(note), ocrSnippet = excerpt(ocr, term);
            const textSnippet = !count ? excerpt(notePlainText(note.text), term) : '';
            if (ocrSnippet || textSnippet) {
                const summary = document.createElement('div'); summary.className = 'note-search-excerpt';
                summary.innerHTML = (textSnippet ? '<div>內文命中：' + textSnippet + '</div>' : '') + (ocrSnippet ? '<div>圖片文字命中：' + ocrSnippet + '</div>' : '');
                summary.querySelectorAll('mark').forEach(mark => mark.dataset.searchHit='1');
                item.querySelector('.note-content-area').prepend(summary);
            }
            if (!count && !ocrSnippet && !textSnippet) {
                const summary = document.createElement('div'); summary.className = 'note-search-excerpt';
                summary.textContent = '分類命中：' + getNoteCategoryIds(note).map(id=>getCategoryById(id)?.name||'').join('、');
                item.querySelector('.note-content-area').prepend(summary);
            }
        }
        update();
        if(anchor?.isConnected&&Number.isFinite(anchorTop)){
            const delta=anchor.getBoundingClientRect().top-anchorTop;
            if(Math.abs(delta)>.5)window.scrollBy({top:delta,left:0,behavior:'instant'});
        }
    }
    function update() {
        const panel = document.getElementById('note-search-navigation'); if (!panel) return;
        const term = query(), list = candidates(); panel.hidden = !term;
        if (term !== lastQuery) { cursor = null; lastQuery = term; }
        const index = cursor ? list.findIndex(note=>String(note.id)===cursor.id) : -1;
        const long = !list.length ? '找不到符合的筆記' : index < 0 ? '找到 '+list.length+' 則筆記' : '第 '+(index+1)+'／'+list.length+' 則・第 '+(cursor.hit+1)+' 處';
        const short = !list.length ? '0 則' : index < 0 ? list.length+' 則' : (index+1)+'／'+list.length;
        const count = panel.querySelector('[data-search-count]');
        count.querySelector('.dock-long').textContent = long; count.querySelector('.dock-short').textContent = short;
        count.dataset.toolLabel = long;
        panel.querySelectorAll('[data-search-step]').forEach(button=>button.disabled=!list.length||busy);
        layoutDock();
    }
    async function move(direction) {
        if (busy || !query() || document.querySelector('.container')?.inert || document.querySelector('.modal-overlay.active')) return;
        const list = candidates(); if (!list.length) return;
        busy = true;
        try {
            let index = cursor ? list.findIndex(note=>String(note.id)===cursor.id) : -1;
            let hit = cursor?.hit ?? -1;
            let current = index >= 0 ? findRenderedNoteElement(list[index].id) : null;
            // Manual page changes should continue within the newly displayed page.
            if (!current && (cursor || noteBrowse.state().page>0)) {
                const visible=[...document.querySelectorAll('#note-list > .note-item')];
                current=direction>0?visible[0]:visible[visible.length-1];
                if(current)index=list.findIndex(note=>String(note.id)===current.dataset.id);
            }
            const marks = current ? [...current.querySelectorAll('mark[data-search-hit]')] : [];
            if(current&&(!cursor||cursor.id!==current.dataset.id))hit=direction>0?-1:marks.length;
            if (index >= 0 && hit + direction >= 0 && hit + direction < marks.length) hit += direction;
            else { index = index < 0 ? direction > 0 ? 0 : list.length-1 : (index+direction+list.length)%list.length; hit = direction > 0 ? 0 : -1; }
            noteBrowse.requestReveal(list[index].id); filterNotes();
            const item = findRenderedNoteElement(list[index].id), targets = item ? [...item.querySelectorAll('mark[data-search-hit]')] : [];
            if (hit < 0) hit = Math.max(0, targets.length-1);
            cursor = {id:String(list[index].id),hit};
            const target = targets[hit] || item;
            // Inside a 摺疊區: open it (and the ones around it) so the word can be seen.
            for (let fold = target?.parentElement?.closest('.note-text details'); fold; fold = fold.parentElement.closest('.note-text details')) if (!fold.querySelector(':scope > summary')?.contains(target)) fold.open = true;
            const group = target?.dataset?.searchGroup;
            if (target) flash(group != null && item ? [...item.querySelectorAll('mark[data-search-group="'+group+'"]')] : [target]);
            if (target) { target.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}); }
        } finally { busy = false; update(); }
    }
    /* Copying from the note list while searching: the searched words must not turn into highlights wherever
       the text is pasted. Only when the selection touches a search mark (or a search summary line);
       any other copy is left to the browser as before. */
    const INLINE_WRAPPERS=new Set('b strong i em u s strike sub sup font span a mark code small big'.split(' '));
    function copyWithoutSearchMarks(event) {
        const selection=getSelection();
        if(!selection?.rangeCount||selection.isCollapsed||!event.clipboardData)return;
        const range=selection.getRangeAt(0),list=document.getElementById('note-list');
        if(!list||!list.contains(range.commonAncestorContainer))return;
        const marks=[...list.querySelectorAll('mark[data-search-hit],mark[data-search-part],.note-search-excerpt')];
        if(!marks.some(node=>range.intersectsNode(node)))return;
        const box=document.createElement('div');let content=range.cloneContents();
        // Keep the formatting around a selection that sits inside one bold / coloured run (as the browser would).
        for(let node=range.commonAncestorContainer.nodeType===Node.ELEMENT_NODE?range.commonAncestorContainer:range.commonAncestorContainer.parentElement;
            node&&!node.matches('.note-text,.note-content-area,.note-item,#note-list');node=node.parentElement){
            if(!INLINE_WRAPPERS.has(node.localName)||node.matches('mark[data-search-hit],mark[data-search-part]'))continue;
            const wrapper=node.cloneNode(false);wrapper.append(content);content=document.createDocumentFragment();content.append(wrapper);
        }
        box.append(content);
        box.querySelectorAll('.note-search-excerpt').forEach(node=>node.remove());
        box.querySelectorAll('mark[data-search-hit],mark[data-search-part]').forEach(mark=>mark.replaceWith(...mark.childNodes));
        // Plain text as shown on screen, without the search summary lines.
        document.documentElement.classList.add('note-copying');
        const plain=selection.toString();
        document.documentElement.classList.remove('note-copying');
        event.preventDefault();
        event.clipboardData.setData('text/html',box.innerHTML);
        event.clipboardData.setData('text/plain',plain);
    }
    function clear() { document.getElementById('search-input').value='';cursor=null;filterNotes();document.getElementById('search-input').focus(); }
    function initialize() {
        if (initialized) return; initialized=true;
        const icon=paths=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+paths+'</svg>';
        const iconButton=(attrs,label,paths,detail='')=>'<button type="button" class="dock-icon" '+attrs+' aria-label="'+label+'" data-tool-label="'+label+'"'+(detail?' data-tool-detail="'+detail+'"':'')+'>'+icon(paths)+'</button>';
        const panel = document.createElement('div'); panel.id='note-search-navigation';panel.hidden=true;panel.className='dock-group';
        panel.setAttribute('role','group');panel.setAttribute('aria-label','搜尋結果定位');
        panel.innerHTML='<span data-search-count role="status" aria-live="polite"><span class="dock-long"></span><span class="dock-short" aria-hidden="true"></span></span>'
            +iconButton('data-search-step="-1"','上一處','<path d="m6 15 6-6 6 6"/>','Shift+F3')
            +iconButton('data-search-step="1"','下一處','<path d="m6 9 6 6 6-6"/>','F3')
            +iconButton('data-search-clear','清除搜尋','<path d="M6 6l12 12M18 6 6 18"/>');
        const pagination=document.getElementById('note-page-dock'),dock=document.createElement('div');
        dock.id='note-reader-dock';dock.hidden=true;
        // 科目選單 (filled in and wired by initializeDriveWorkspace, the same as the one at the top).
        const book=document.createElement('div');book.id='note-dock-book-group';book.className='dock-group';book.hidden=true;
        book.innerHTML='<select id="note-dock-book" aria-label="切換科目" data-tool-label="切換科目"></select>';
        const quick=document.createElement('div');quick.id='note-quick-actions';quick.className='dock-group';quick.hidden=true;quick.setAttribute('role','group');quick.setAttribute('aria-label','閱讀快捷操作');
        quick.innerHTML=iconButton('data-reader-quick="search"','搜尋','<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>')
            +iconButton('data-reader-quick="add"','新增筆記','<path d="M12 5v14M5 12h14"/>')
            +iconButton('data-reader-quick="categories"','分類總覽','<path d="M3 3h7l10.4 10.4a2 2 0 0 1 0 2.8l-4.2 4.2a2 2 0 0 1-2.8 0L3 11V3Z"/><circle cx="7" cy="7" r="1"/>')
            +iconButton('data-reader-quick="memo" id="dock-memo"','備忘錄','<rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 2.5h6v3H9z"/><path d="m8.5 12 2.3 2.3 4.7-4.7"/><path d="M8.5 17.5h7"/>','M')
            +iconButton('data-reader-quick="ask" id="dock-ask"','題目暫存區','<path d="M4 13.5 6.4 5h11.2L20 13.5V19H4Z"/><path d="M4 13.5h4.6l1.2 2.5h4.4l1.2-2.5H20"/><path d="M12 4v6m-2.5-2.3L12 10.2l2.5-2.5"/>','從 Google AI 存來的題目')
            +iconButton('data-reader-quick="top"','回到頂端','<path d="M5 4h14"/><path d="M12 20V8"/><path d="m7 13 5-5 5 5"/>')
            +iconButton('data-reader-quick="bottom"','到這一頁底部','<path d="M5 20h14"/><path d="M12 4v12"/><path d="m7 11 5 5 5-5"/>');
        quick.querySelector('#dock-memo').insertAdjacentHTML('beforeend','<span class="dock-memo-dot" hidden></span>');
        quick.addEventListener('click',event=>{const name=event.target.closest('[data-reader-quick]')?.dataset.readerQuick;if(name==='search'){const input=document.getElementById('search-input');input.focus({preventScroll:true});input.select();}else if(name==='add')openAddModal();else if(name==='categories')openCategoryOverviewModal();else if(name==='memo')noteMemo.open();else if(name==='ask')noteAskInbox.open();else if(name==='top'||name==='bottom')window.scrollTo({top:name==='top'?0:(document.scrollingElement||document.documentElement).scrollHeight,behavior:'instant'});});
        // Page buttons: their names move from the browser's title tag to the same name tag as the other icons.
        pagination.querySelectorAll(':scope > button[title]').forEach(button=>{const [name,detail]=button.title.split('（');button.dataset.toolLabel=name;if(detail)button.dataset.toolDetail=detail.replace(/）$/,'').replace('；',' · ');button.removeAttribute('title');button.classList.add('dock-icon');});
        quick.querySelector('#dock-ask').insertAdjacentHTML('beforeend','<span class="dock-ask-count" hidden></span>');
        noteMemo.paintDot();noteAskInbox.paintDot();
        const message=document.getElementById('note-reader-message');
        const back=document.createElement('button');back.id='dock-return';back.type='button';back.hidden=true;
        back.innerHTML=icon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')+'<span class="dock-return-word">回</span><b></b>';
        back.addEventListener('click',()=>noteReturn.back());
        pagination.before(dock);dock.append(book,quick,panel,pagination,back);if(message)dock.append(message);
        if(typeof bindNoteToolbarTooltip==='function')bindNoteToolbarTooltip(dock);
        if(typeof ResizeObserver==='function')new ResizeObserver(layoutDock).observe(dock);
        window.addEventListener('resize',layoutDock,{passive:true});layoutDock();
        panel.addEventListener('click',event=>{const step=event.target.closest('[data-search-step]');if(step)void move(Number(step.dataset.searchStep));if(event.target.closest('[data-search-clear]'))clear();});
        document.getElementById('search-input').addEventListener('compositionend',()=>handleSearchInput());
        document.addEventListener('copy',copyWithoutSearchMarks);
        window.addEventListener('keydown',event=>{if(event.key==='F3'&&!document.querySelector('.modal-overlay.active')&&query()){event.preventDefault();void move(event.shiftKey?-1:1);}});
    }
    return {initialize,decorate,update,move,excerpt,layoutDock};
})();

/* Source: 86-recovery.js */
/* 垃圾桶 and 筆記版本: two tabs of the window 紀錄與還原 (98-records.js).
 * Recovery entries are independent catalog records, so large libraries stay pageable. */
function isRecoveryCarrier(value) { return value?._type === 'system-recovery' && String(value.id || '').startsWith(NOTE_RECOVERY_ID + ':'); }

const noteRecovery = (() => {
    const day = 86400000, trashDays = 30, tombstoneDays = 90, maxVersions = 200, perNote = 10, keepOtherDays = 60, maxOther = 100;
    let entries = [], initialized = false, selected = null, tab = 'trash', only = null, busy = false, panel = null;
    const uid = () => crypto.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    const time = entry => Date.parse(entry.updatedAt || entry.capturedAt) || 0;
    const copy = value => JSON.parse(JSON.stringify(value));
    function trim() {
        const now = Date.now(), byNote = new Map(); let total = 0, others = 0;
        entries.sort((a,b)=>time(b)-time(a));
        for (const entry of entries) {
            if (entry.removedAt) continue;
            // The other device's text of a note both changed: not pushed out by ordinary versions.
            if (entry.source === 'sync-conflict' && now-Date.parse(entry.capturedAt)<keepOtherDays*day && others<maxOther) {others++;continue;}
            const count = byNote.get(String(entry.noteId)) || 0;
            const expired = entry.kind === 'trash' ? now-Date.parse(entry.capturedAt)>trashDays*day : count>=perNote || total>=maxVersions;
            if (expired) { entry.removedAt=new Date(now).toISOString();entry.updatedAt=entry.removedAt;delete entry.snapshot;delete entry.categories; }
            else if (entry.kind==='version') {byNote.set(String(entry.noteId),count+1);total++;}
        }
        entries=entries.filter(entry=>!entry.removedAt || now-Date.parse(entry.removedAt)<tombstoneDays*day);
    }
    function load(carriers) {
        const found = new Map();
        for (const carrier of carriers || []) {
            const entry=carrier?.record;
            if (!entry || typeof entry.id!=='string' || !/^[a-zA-Z0-9-]{1,100}$/.test(entry.id) || !['trash','version'].includes(entry.kind) || !Number.isFinite(Date.parse(entry.capturedAt))) continue;
            if (!entry.removedAt && (!entry.snapshot || !['string','number'].includes(typeof entry.snapshot.id))) continue;
            const value=copy(entry);if(value.snapshot)value.snapshot=noteSafeContent.note(value.snapshot);
            const old=found.get(value.id);if(!old||time(value)>time(old))found.set(value.id,value);
        }
        entries=[...found.values()];trim();updateBadge();
    }
    function carriers() {trim();return entries.map(record=>({id:NOTE_RECOVERY_ID+':'+record.id,_type:'system-recovery',record:copy(record)}));}
    function capture(note, kind, reason) {
        const snapshot=notePersistence.snapshot(note);
        const latest=entries.find(entry=>!entry.removedAt&&entry.kind===kind&&entry.noteId===note.id);
        if (kind==='version'&&latest&&JSON.stringify(latest.snapshot)===JSON.stringify(snapshot)) return latest;
        const now=new Date().toISOString(),entry={id:uid(),noteId:note.id,kind,capturedAt:now,updatedAt:now,reason,snapshot,index:notesData.indexOf(note),categories:getNoteCategoryIds(note).map(getCategoryById).filter(Boolean).map(copy)};
        entries.unshift(entry);trim();updateBadge();return entry;
    }
    function beforeEdit(note, session) {
        if (!note) return;
        if (!session || !session.versionRecorded || Date.now()-(session.lastVersionAt||0)>=300000) {
            capture(note,'version','編輯前的內容');
            if(session){session.versionRecorded=true;session.lastVersionAt=Date.now();}
        }
    }
    /* Both devices changed the same line of this note: keep the other device's whole note too. */
    function keepOther(note) {const entry=capture(note,'version','兩邊改到同一段：這是另一份，原筆記保留這台裝置的內容');entry.source='sync-conflict';return entry;}
    function trash(note) {return capture(note,'trash','刪除前的完整內容');}
    const count = (kind, noteId = null) => entries.filter(entry => entry.kind === kind && !entry.removedAt && (noteId == null || String(entry.noteId) === String(noteId))).length;
    function updateBadge() {
        const badge = document.getElementById('records-trash-count'), number = count('trash');
        if (badge) badge.textContent = number ? '（' + number + '）' : '';
    }
    /* noteId: only the entries of this note (from 編輯紀錄). */
    function show(nextTab, noteId = null) {
        tab = nextTab; only = noteId; selected = null;
        panel.querySelector('[data-recovery-filter]').value = ''; panel.querySelector('[data-recovery-message]').textContent = '';
        render();
    }
    function render() {
        updateBadge();
        const dialog=panel;if(!dialog||noteRecords.tab()!==tab)return;
        const term=normalizeSearchText(dialog.querySelector('[data-recovery-filter]').value);
        const chip=dialog.querySelector('[data-recovery-only]'),own=only==null?null:entries.find(entry=>!entry.removedAt&&entry.kind===tab&&String(entry.noteId)===String(only));
        chip.hidden=only==null;if(only!=null)chip.textContent='只看「'+((own?.snapshot?.title||notePlainText(own?.snapshot?.text||'').trim()).slice(0,16)||'這則筆記')+'」 ✕';
        const visible=entries.filter(entry=>!entry.removedAt&&entry.kind===tab&&(only==null||String(entry.noteId)===String(only))&&(!term||normalizeSearchText((entry.snapshot?.title||'')+' '+notePlainText(entry.snapshot?.text||'')).includes(term)));
        const list=dialog.querySelector('[data-recovery-list]');list.replaceChildren();
        for(const entry of visible){
            const button=document.createElement('button');button.type='button';button.className='note-recovery-entry';button.dataset.recoveryEntry=entry.id;
            button.setAttribute('aria-pressed',String(selected===entry.id));
            const title=document.createElement('strong');title.textContent=entry.snapshot?.title||notePlainText(entry.snapshot?.text||'').slice(0,50)||'圖片筆記';
            const detail=document.createElement('small');detail.textContent=new Date(entry.capturedAt).toLocaleString('zh-TW')+' · '+entry.reason;
            button.append(title,detail);list.append(button);
        }
        if(!visible.length)list.textContent=tab==='trash'?'垃圾桶沒有符合的筆記。':'沒有符合的版本。新版本會在內容修改時開始保留。';
        if(!visible.some(entry=>entry.id===selected))selected=visible[0]?.id||null;
        list.querySelectorAll('[data-recovery-entry]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.recoveryEntry===selected)));
        const entry=entries.find(item=>item.id===selected&&!item.removedAt),preview=dialog.querySelector('[data-recovery-preview]');preview.replaceChildren();
        dialog.querySelector('[data-recovery-restore]').disabled=!entry||busy;
        dialog.querySelector('[data-recovery-remove]').disabled=!entry||busy;
        if(entry){
            const title=document.createElement('h3');title.textContent=entry.snapshot.title||'未命名筆記';preview.append(title);
            const content=document.createElement('div');content.className='note-recovery-text';content.innerHTML=sanitizeNoteHtml(entry.snapshot.text);
            content.querySelectorAll('img').forEach(image=>{const label=document.createElement('span');label.className='note-recovery-image-label';label.textContent='〔圖片會隨筆記還原〕';image.replaceWith(label);});
            preview.append(content);
            const gallery=entry.snapshot.images?.length||(entry.snapshot.image?1:0);
            if(gallery){const label=document.createElement('p');label.textContent='另有 '+gallery+' 張圖片會一併還原。';preview.append(label);}
        }
    }
    async function restore(id=selected) {
        const entry=entries.find(item=>item.id===id&&!item.removedAt);if(!entry||busy)return false;
        if(previewModeBlocksEditing())return false;
        if(notePersistence.hasOpenEditor()){alert('請先儲存並關閉目前編輯的筆記，再進行還原。');return false;}
        busy=true;render();
        const status=panel.querySelector('[data-recovery-message]');if(status)status.textContent='正在準備完整內容與圖片…';
        try{
            const restored=await notePersistence.restoreSnapshot(entry.snapshot);
            for(const category of entry.categories||[])if(!getCategoryById(category.id))categoryDefinitions.push({id:String(category.id),name:String(category.name).slice(0,30),abbr:normalizeCategoryAbbr(category.abbr,category.name),color:normalizeCategoryColor(category.color)});
            const current=resolveLinkedNote(entry.noteId);
            if(entry.kind==='version'&&current){capture(current,'version','還原其他版本前的內容');restored.id=current.id;notesData[notesData.indexOf(current)]=restored;}
            else {if(current)restored.id='restored-'+uid();notesData.splice(Math.max(0,Math.min(notesData.length,entry.index??notesData.length)),0,restored);}
            restored.updatedAt=new Date().toISOString();
            if(entry.kind==='trash'){entry.removedAt=new Date().toISOString();entry.updatedAt=entry.removedAt;delete entry.snapshot;delete entry.categories;}
            addHistoryRecord('還原',restored,entry.kind==='trash'?'從垃圾桶還原':'還原筆記版本');
            autoSave(100);updateCategoryUi();noteBrowse.requestReveal(restored.id);filterNotes();
            if(status)status.textContent='已還原到筆記，正在自動同步。';showPreviewModeToast('已還原筆記，修改會自動同步。');return true;
        }catch(error){if(status)status.textContent='還原未完成：'+error.message;return false;}
        finally{busy=false;render();}
    }
    function remove() {
        const entry=entries.find(item=>item.id===selected&&!item.removedAt);if(!entry||busy)return;
        if(previewModeBlocksEditing())return;
        if(!confirm('確定移除此'+(entry.kind==='trash'?'垃圾桶項目':'版本')+'？這不會刪除目前的筆記。'))return;
        entry.removedAt=new Date().toISOString();entry.updatedAt=entry.removedAt;delete entry.snapshot;delete entry.categories;autoSave(100);render();
    }
    function initialize() {
        if(initialized)return;initialized=true;
        panel=document.getElementById('records-recovery');
        panel.addEventListener('click',event=>{const target=event.target.closest('button');if(!target)return;if(target.hasAttribute('data-recovery-only')){only=null;render();}if(target.dataset.recoveryEntry){selected=target.dataset.recoveryEntry;render();}if(target.hasAttribute('data-recovery-restore'))void restore();if(target.hasAttribute('data-recovery-remove'))remove();});
        panel.querySelector('[data-recovery-filter]').addEventListener('input',render);
        updateBadge();
    }
    return {initialize,load,carriers,beforeEdit,keepOther,trash,show,count,restore,render,isBusy:()=>busy,entries:()=>copy(entries)};
})();

/* Source: 87-draw-log.js */
/* 抽取記錄 — every random draw is remembered (time, range, which notes), and each drawn
 * note can be marked 熟 / 不熟. Stored with the notes in Google Drive, so it is the same
 * on phone and computer. Kept for 180 days. Marks never change how notes are drawn. */
const noteDrawLog = (() => {
    'use strict';
    const KEEP_DAYS = 180, KEEP_SESSIONS = 1500;
    const SCOPE_LABEL = {filtered: '目前篩選結果', all: '全部筆記', starred: '星號筆記', memo: '備忘錄筆記', category: '分類筆記', review: '複習'};
    let filter = 'all';
    const uid = () => crypto.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);

    const dayKey = iso => {const d = new Date(iso); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');};
    const today = () => dayKey(new Date().toISOString());
    const noteById = id => notesData.find(n => String(n.id) === String(id));
    const noteLabel = note => note ? (note.title || notePlainText(note.text || '').slice(0, 40) || '（沒有文字的筆記）') : '（這則筆記已刪除）';

    function normalize(records) {
        if (!Array.isArray(records)) return [];
        return records.filter(s => s && typeof s.id === 'string' && !Number.isNaN(Date.parse(s.at)) && Array.isArray(s.items))
            .map(s => ({id: s.id, at: s.at, scope: String(s.scope || ''), categoryName: s.categoryName ? String(s.categoryName).slice(0, 40) : undefined,
                updatedAt: s.updatedAt || s.at,
                items: s.items.filter(i => i && i.noteId != null).map(i => ({noteId: String(i.noteId), mark: i.mark === 'known' || i.mark === 'unknown' ? i.mark : null, markedAt: i.markedAt || null}))}));
    }
    function prune(list) {
        const limit = Date.now() - KEEP_DAYS * 86400000;
        return list.filter(s => Date.parse(s.at) >= limit).sort((a, b) => a.at.localeCompare(b.at)).slice(-KEEP_SESSIONS);
    }
    function record(selected, scope) {
        const now = new Date().toISOString(), id = 'draw-' + uid();
        const cat = scope === 'category' ? activeCategory() : null;
        drawLog.push({id, at: now, updatedAt: now, scope, ...(cat ? {categoryName: cat.name} : {}), items: selected.map(n => ({noteId: String(n.id), mark: null, markedAt: null}))});
        drawLog = prune(drawLog);
        autoSave();
        refreshEntry();
        return id;
    }
    /* Which draw does a mark belong to: the draw on screen, otherwise the latest one with this note. */
    function sessionFor(noteId) {
        const current = drawLog.find(s => s.id === randomDrawState.sessionId && s.items.some(i => i.noteId === String(noteId)));
        return current || [...drawLog].reverse().find(s => s.items.some(i => i.noteId === String(noteId)));
    }
    function markOf(noteId) {return sessionFor(noteId)?.items.find(i => i.noteId === String(noteId))?.mark || null;}
    function mark(noteId, value) {
        const session = sessionFor(noteId);
        if (!session) return;
        const item = session.items.find(i => i.noteId === String(noteId));
        const now = new Date().toISOString();
        item.mark = item.mark === value ? null : value;   // pressing the same button again clears it
        item.markedAt = item.mark ? now : null;
        session.updatedAt = now;
        autoSave();
        document.querySelectorAll('[data-draw-mark="' + CSS.escape(String(noteId)) + '"]').forEach(bar => paintBar(bar, item.mark));
        if (document.getElementById('drawLogModal')?.classList.contains('active')) render();
        refreshEntry();
    }
    function paintBar(bar, value) {
        bar.dataset.mark = value || '';
        bar.querySelectorAll('button[data-mark]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mark === value)));
    }
    function markBarHtml(noteId) {
        const value = markOf(noteId), id = escapeAttribute(String(noteId));
        return `<div class="draw-mark" data-draw-mark="${id}" data-mark="${value || ''}"><span>這則熟嗎？</span>` +
            `<button type="button" data-mark="known" aria-pressed="${value === 'known'}" data-on-click="markDrawnNote" data-args="[${inlineJsArgument(noteId)},&quot;known&quot;]" data-stop>熟</button>` +
            `<button type="button" data-mark="unknown" aria-pressed="${value === 'unknown'}" data-on-click="markDrawnNote" data-args="[${inlineJsArgument(noteId)},&quot;unknown&quot;]" data-stop>不熟</button></div>`;
    }
    function todayUnknownIds() {
        const ids = [];
        for (const s of drawLog) if (dayKey(s.at) === today()) for (const i of s.items) if (i.mark === 'unknown' && !ids.includes(i.noteId) && noteById(i.noteId)) ids.push(i.noteId);
        return ids.filter(id => markOf(id) === 'unknown');
    }
    function show(ids, label, sessionId = null) {
        const list = ids.filter(id => noteById(id));
        if (!list.length) {showPreviewModeToast('這裡沒有可以顯示的筆記（可能已刪除）。'); return;}
        closeDrawLogModal();
        randomDrawState = {active: true, selectedIds: list.map(id => noteById(id).id), count: randomDrawState.count || 1, scope: 'review', reviewLabel: label, sessionId};
        renderNotes(list.map(noteById));
        updateRandomFilterBar();
        window.scrollTo({top: 0, behavior: 'smooth'});
    }
    function dayTitle(key) {
        const d = new Date(key + 'T00:00:00'), t = new Date(today() + 'T00:00:00'), diff = Math.round((t - d) / 86400000);
        const week = '日一二三四五六'[d.getDay()];
        return (diff === 0 ? '今天' : diff === 1 ? '昨天' : (d.getMonth() + 1) + '月' + d.getDate() + '日') + '（週' + week + '）';
    }
    /* 今日讀書小統計: from the edit history and today's draws (both already synced). */
    function todayStats() {
        const today = localDateKey(), added = new Set(), edited = new Set();
        for (const r of getHistoryForDate(today)) {
            if (r.action === '新增') added.add(String(r.noteId));
            else if (r.action === '編輯') edited.add(String(r.noteId));
        }
        added.forEach(id => edited.delete(id));
        const sessions = drawLog.filter(s => localDateKey(s.at) === today), drawn = new Set(), known = new Set(), unknown = new Set();
        for (const s of sessions) for (const i of s.items) {
            drawn.add(i.noteId);
            if (i.mark === 'known') {known.add(i.noteId); unknown.delete(i.noteId);}
            if (i.mark === 'unknown') {unknown.add(i.noteId); known.delete(i.noteId);}
        }
        return {added: added.size, edited: edited.size, draws: sessions.length, drawn: drawn.size, known: known.size, unknown: unknown.size};
    }
    function renderStats() {
        const box = document.getElementById('draw-log-stats');
        if (!box) return;
        const s = todayStats();
        box.innerHTML = [['新增筆記', s.added, '則'], ['修改筆記', s.edited, '則'], ['抽筆記', s.draws, '次・' + s.drawn + ' 則'], ['熟／不熟', s.known + '／' + s.unknown, '則']]
            .map(([label, value, unit]) => '<div><b>' + escapeHtml(String(value)) + '</b><span>' + label + '（' + unit + '）</span></div>').join('');
        box.setAttribute('aria-label', '今日讀書小統計：新增 ' + s.added + ' 則、修改 ' + s.edited + ' 則、抽 ' + s.draws + ' 次共 ' + s.drawn + ' 則、熟 ' + s.known + ' 則、不熟 ' + s.unknown + ' 則');
    }
    function render() {
        const box = document.getElementById('draw-log-list');
        if (!box) return;
        renderStats();
        document.querySelectorAll('#drawLogModal [data-draw-filter]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.drawFilter === filter)));
        const unknownToday = todayUnknownIds();
        const todayBtn = document.getElementById('draw-log-today-unknown');
        todayBtn.disabled = !unknownToday.length;
        todayBtn.textContent = unknownToday.length ? '顯示今天不熟的 ' + unknownToday.length + ' 則' : '今天沒有標記不熟的筆記';
        const sessions = [...drawLog].reverse().filter(s => filter === 'all' || s.items.some(i => i.mark === 'unknown'));
        if (!sessions.length) {box.innerHTML = '<p class="draw-log-empty">' + (filter === 'all' ? '還沒有抽取記錄。抽一次筆記後就會出現在這裡。' : '沒有標記為「不熟」的筆記。') + '</p>'; return;}
        let html = '', lastDay = '';
        for (const s of sessions) {
            const key = dayKey(s.at);
            if (key !== lastDay) {html += '<h4 class="draw-log-day">' + escapeHtml(dayTitle(key)) + '</h4>'; lastDay = key;}
            const time = new Date(s.at).toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit', hour12: false});
            const scope = s.scope === 'category' && s.categoryName ? '分類「' + s.categoryName + '」' : (SCOPE_LABEL[s.scope] || '筆記');
            const items = s.items.filter(i => filter === 'all' || i.mark === 'unknown');
            const known = s.items.filter(i => i.mark === 'known').length, unknown = s.items.filter(i => i.mark === 'unknown').length;
            html += '<section class="draw-log-session"><div class="draw-log-head"><b>' + escapeHtml(time) + '</b><span>從' + escapeHtml(scope) + '抽 ' + s.items.length + ' 則' +
                (known || unknown ? '・熟 ' + known + '・不熟 ' + unknown : '') + '</span>' +
                '<button type="button" data-on-click="showDrawSession" data-args="[' + inlineJsArgument(s.id) + ']">再看這次</button></div><ul>';
            for (const i of items) {
                const note = noteById(i.noteId);
                const badge = i.mark === 'known' ? '<em class="is-known">熟</em>' : i.mark === 'unknown' ? '<em class="is-unknown">不熟</em>' : '<em>未標記</em>';
                html += '<li>' + badge + (note ? '<button type="button" class="draw-log-note" data-on-click="locateDrawLogNote" data-args="[' + inlineJsArgument(i.noteId) + ']">' + escapeHtml(noteLabel(note)) + '</button>' : '<span class="draw-log-gone">' + noteLabel(null) + '</span>') + '</li>';
            }
            html += '</ul></section>';
        }
        box.innerHTML = html;
    }
    /* Small summary on the 隨機抽筆記 window's entry button. */
    function refreshEntry() {
        const button = document.getElementById('btn-open-draw-log');
        if (!button) return;
        const todays = drawLog.filter(s => dayKey(s.at) === today());
        const unknown = todayUnknownIds().length;
        button.textContent = '抽取記錄' + (todays.length ? '（今天 ' + todays.length + ' 次' + (unknown ? '、' + unknown + ' 則不熟' : '') + '）' : '');
    }
    function open() {filter = 'all'; render(); document.getElementById('drawLogModal').classList.add('active');}
    return {normalize, prune, record, mark, markBarHtml, markOf, open, render, refreshEntry, todayUnknownIds, todayStats, show, setFilter: value => {filter = value === 'unknown' ? 'unknown' : 'all'; render();},
        session: id => drawLog.find(s => s.id === id)};
})();

function openDrawLogModal() {closeRandomDrawModal(); noteDrawLog.open();}
function closeDrawLogModal() {document.getElementById('drawLogModal')?.classList.remove('active');}
function markDrawnNote(noteId, value) {noteDrawLog.mark(noteId, value);}
function setDrawLogFilter(value) {noteDrawLog.setFilter(value);}
function showTodayUnknownNotes() {noteDrawLog.show(noteDrawLog.todayUnknownIds(), '今天不熟的筆記');}
function showDrawSession(id) {
    const s = noteDrawLog.session(id);
    if (s) noteDrawLog.show(s.items.map(i => i.noteId), new Date(s.at).toLocaleString('zh-TW', {month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false}) + ' 抽到的筆記', s.id);
}
function locateDrawLogNote(id) {closeDrawLogModal(); locateHistoryNote(id);}
/* Source: 88-image-preferences.js */
/* Image annotation preferences are independent of note text colors and note/image data. */
const noteImagePalette=Object.freeze(['#ef4444','#facc15','#22c55e','#2563eb','#8b5cf6','#111827','#ffffff']);
function createNoteImageColorMemory(options={}){
    const defaults=noteImagePalette;
    const color=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value.trim())?value.trim().toLowerCase():null;
    const unique=values=>[...new Set((Array.isArray(values)?values:[]).map(color).filter(Boolean))];
    const boot=typeof noteDriveBoot==='undefined'?{}:noteDriveBoot;
    let hash=2166136261;for(const c of String(boot.workspace||boot.appUrl||'pharmacy-notes'))hash=Math.imul(hash^c.charCodeAt(0),16777619);
    const key=options.key||'pharmacy-note-image-colors-v1-'+(hash>>>0).toString(36);
    let storage,failed=false,editing=false,view=null,viewColor=defaults[0],viewReady=false,viewSignature='',paletteSignature='';
    const empty=()=>({v:1,colors:[],last:defaults[0],removed:[]});
    let state=empty();
    try{storage=Object.prototype.hasOwnProperty.call(options,'storage')?options.storage:window.localStorage;if(!storage)failed=true;}catch(_){failed=true;}
    function read(){
        if(failed)return;
        let raw;try{raw=storage.getItem(key);}catch(_){failed=true;return;}
        if(!raw){state=empty();return;}
        try{
            const value=JSON.parse(raw);if(value?.v!==1)return;
            const removed=unique(value.removed).filter(c=>!defaults.includes(c));
            state={v:1,colors:unique(value.colors).filter(c=>!defaults.includes(c)&&!removed.includes(c)),last:color(value.last)||defaults[0],removed};
            if(removed.includes(state.last))state.last=defaults[0];
        }catch(_){/* A malformed optional preference must never block image editing. */}
    }
    function mutate(change){
        read();const before=JSON.stringify(state);change();
        if(before!==JSON.stringify(state))try{if(!storage)throw Error('No color storage');storage.setItem(key,JSON.stringify(state));failed=false;}catch(_){failed=true;}
        render(viewColor,viewReady);
    }
    function add(value,explicit=false){
        const c=color(value);if(!c)return;
        if(explicit)state.removed=state.removed.filter(old=>old!==c);
        if(!defaults.includes(c)&&!state.removed.includes(c)&&!state.colors.includes(c))state.colors.push(c);
    }
    function remember(value,previous=[]){
        const c=color(value);if(!c)return;
        mutate(()=>{for(const old of previous)add(old);add(c,true);state.last=c;});
    }
    function adopt(values){mutate(()=>{for(const c of values||[])add(c);});}
    function forget(value){
        const c=color(value);if(!c||defaults.includes(c))return;
        mutate(()=>{state.colors=state.colors.filter(old=>old!==c);if(!state.removed.includes(c))state.removed.push(c);if(state.last===c)state.last=defaults[0];});
    }
    function render(active=state.last,ready=false){
        viewColor=color(active)||defaults[0];viewReady=!!ready;if(!view)return;
        const signature=JSON.stringify([state.colors,editing,viewColor,viewReady,failed]);if(signature===viewSignature)return;viewSignature=signature;
        view.root.hidden=!state.colors.length&&!editing&&!failed;
        view.manage.hidden=!state.colors.length&&!editing;view.manage.disabled=!viewReady;
        view.manage.textContent=editing?'完成':'刪色';view.manage.setAttribute('aria-pressed',String(editing));
        view.status.textContent=failed?'此瀏覽器目前無法保存色票，本次開啟仍可使用。':editing?'點色票移除記憶；圖片上的標記會保留。':'';
        const colorsKey=JSON.stringify(state.colors);
        if(colorsKey!==paletteSignature){
            const fragment=document.createDocumentFragment();
            for(const c of state.colors){
                const button=document.createElement('button');button.type='button';button.className='nie-swatch nie-memory-swatch';
                button.dataset.nieMemoryColor=c;button.style.setProperty('--swatch',c);fragment.appendChild(button);
            }
            view.swatches.replaceChildren(fragment);paletteSignature=colorsKey;
        }
        // A selected-mark/color/readiness update must not replace a button under the pointer or keyboard focus.
        for(const button of view.swatches.children){
            const c=button.dataset.nieMemoryColor;button.disabled=!viewReady;
            button.setAttribute('aria-label',(editing?'刪除記憶色 ':'使用記憶色 ')+c);button.setAttribute('aria-pressed',String(!editing&&c===viewColor));
            button.title=(editing?'刪除色票 ':'使用顏色 ')+c;if(editing)button.dataset.removing='true';else delete button.dataset.removing;
        }
    }
    function mount(root,choose){
        if(!root||view)return;
        view={root,choose,swatches:root.querySelector('[data-nie-memory-swatches]'),manage:root.querySelector('[data-nie-memory-manage]'),status:root.querySelector('[data-nie-memory-status]')};
        root.addEventListener('click',event=>{
            const button=event.target.closest('button');if(!button||button.disabled||!root.contains(button))return;
            event.preventDefault();event.stopPropagation();
            if(button.hasAttribute('data-nie-memory-manage')){editing=!editing;render(viewColor,viewReady);return;}
            const c=color(button.dataset.nieMemoryColor);if(!c)return;
            if(editing)forget(c);else choose(c);
        });
        render(viewColor,viewReady);
    }
    function begin(){read();editing=false;render(state.last,false);return state.last;}
    read();
    if(typeof window!=='undefined')window.addEventListener('storage',event=>{if(event.key===key&&!failed){read();render(viewColor,viewReady);}});
    return {begin,remember,adopt,forget,mount,render,snapshot:()=>JSON.parse(JSON.stringify({...state,failed,key}))};
}


/* Source: 89-external-images.js */
/* Images dragged or pasted as web links (Yamol, Google Images, any site) are downloaded and
   stored with the note. Sites that allow it are read directly by the browser; the rest go
   through the owner's image proxy, because a browser may show another site's image but not
   read its bytes. */
const noteExternalImages=(()=>{
    const pending=new Map(),cache=new Map();
    function normalize(value){
        const u=new URL(String(value).trim(),location.href);
        if(!['http:','https:','blob:','data:'].includes(u.protocol)||u.username||u.password)throw Error('圖片網址無效');
        if(u.protocol==='http:'&&isYamol(u.hostname))u.protocol='https:';
        if(/^https?:$/.test(u.protocol))u.hash='';return u.href;
    }
    const isYamol=host=>host==='yamol.tw'||host.endsWith('.yamol.tw');
    function supported(value){try{return /^https?:$/.test(new URL(normalize(value)).protocol);}catch(_){return false;}}
    const fallbacks=new Map();
    function setFallback(url,fallback){if(url&&fallback&&url!==fallback)fallbacks.set(url,fallback);while(fallbacks.size>50)fallbacks.delete(fallbacks.keys().next().value);}
    function abort(signal){if(signal?.aborted)throw Error('已停止圖片載入');}
    function read(blob){return new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('圖片讀取失敗'));r.readAsDataURL(blob);});}
    async function direct(url){
        if(isYamol(new URL(url).hostname))return null;          // Yamol never allows direct reads
        try{
            const response=await fetch(url,{credentials:'omit',referrerPolicy:'no-referrer'});
            if(!response.ok)return null;
            const blob=await response.blob();
            return blob.type.startsWith('image/')&&blob.size<=16*1024*1024?read(blob):null;
        }catch(_){return null;}
    }
    async function fetchImage(url){
        const quick=await direct(url);if(quick)return quick;
        const result=await noteDriveRpc('externalImage',{url},noteDriveBoot.book,undefined,0);
        if(!result.data||!/^image\//.test(result.mime)||!Number.isSafeInteger(result.bytes)||result.bytes>16*1024*1024)throw Error('外部圖片回覆不完整');
        const bytes=Uint8Array.from(atob(result.data),c=>c.charCodeAt(0)),hash=[...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(v=>v.toString(16).padStart(2,'0')).join('');
        if(bytes.length!==result.bytes||hash!==result.key)throw Error('外部圖片校驗失敗，請重試');
        return 'data:'+result.mime+';base64,'+result.data;
    }
    async function resolve(value,{signal}={}){
        abort(signal);const url=normalize(value);if(url.startsWith('data:image/'))return url;
        if(cache.has(url)){const source=cache.get(url);cache.delete(url);cache.set(url,source);return source;}
        if(!pending.has(url))pending.set(url,fetchImage(url).then(source=>{
            cache.set(url,source);while(cache.size>8||[...cache.values()].reduce((sum,v)=>sum+v.length,0)>32*1024*1024)cache.delete(cache.keys().next().value);return source;
        }).finally(()=>pending.delete(url)));
        const result=await pending.get(url);abort(signal);return result;
    }
    async function prepareInsert(source){
        if(!supported(source))return source;
        try{return await resolve(source);}
        catch(error){
            const fallback=fallbacks.get(source);   // e.g. the Google Images thumbnail when the full-size page blocks downloads
            if(fallback){try{return fallback.startsWith('data:image/')?fallback:await resolve(fallback);}catch(_){}}
            showPreviewModeToast('圖片連結已保留，原圖匯入未完成：'+error.message+'。可稍後按「編輯／標記」重試。');return source;
        }
    }
    return {resolve,supported,prepareInsert,normalize,setFallback};
})();

/* Source: 90-image-storage.js */
/* Compatibility and lossless storage for images created before Studio v4.
 * UI and event handlers live only in noteImageStudio. */
const noteImageStorage = (() => {
        const ATTR = 'data-note-image-edit', MAX_PIXELS = 12000000, MAX_EDGE = 4096;
        const IDENTITY = [1, 0, 0, 1, 0, 0];
        const matrixOf = mark => mark.matrix || IDENTITY;
        const copy = value => JSON.parse(JSON.stringify(value));
        const bounded = (n, low, high) => Math.max(low, Math.min(high, Number(n) || 0));
        const galleryKey = source => {
            let hash = 2166136261;
            for (let i = 0; i < source.length; i++) hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
            return source.length + '-' + (hash >>> 0).toString(36);
        };
        const galleryData = () => Object.fromEntries(currentPastedImages.map(src => [galleryKey(src), currentGalleryImageEdits[galleryKey(src)]]).filter(([, value]) => value));
        const blankDoc = (w, h) => ({ crop: { x: 0, y: 0, w, h }, rotation: 0, flip: false, marks: [] });
        const compactCache = new Map(), sourceCache = new Map(), losslessCache = new Map();
        function sourceKey(source) {
            let a = 2166136261, b = 2246822507;
            for (let i = 0; i < source.length; i++) { const c = source.charCodeAt(i); a = Math.imul(a ^ c, 16777619); b = Math.imul(b ^ c, 3266489909); }
            return 'note-image-source:' + source.length + ':' + (a >>> 0).toString(36) + ':' + (b >>> 0).toString(36);
        }
        function cacheSource(src, source) {
            if (src.length > 16000000) return;
            sourceCache.set(src, source);
            while (sourceCache.size > 4 || [...sourceCache.keys()].reduce((n, key) => n + key.length, 0) > 16000000) sourceCache.delete(sourceCache.keys().next().value);
        }
        function embeddedSource(src) {
            if (sourceCache.has(src)) return sourceCache.get(src);
            if (!/^data:image\/svg\+xml[;,]/i.test(src)) throw new Error('圖片的原圖封裝格式不正確');
            const comma = src.indexOf(','), header = src.slice(0, comma);
            const xml = /;base64/i.test(header) ? new TextDecoder().decode(Uint8Array.from(atob(src.slice(comma + 1)), c => c.charCodeAt(0))) : decodeURIComponent(src.slice(comma + 1));
            const root = new DOMParser().parseFromString(xml, 'image/svg+xml');
            const source = root.querySelector('image[id="note-image-source"]')?.getAttribute('href');
            if (root.querySelector('parsererror') || !/^data:image\//i.test(source || '')) throw new Error('圖片中的原圖資料不完整');
            cacheSource(src, source);
            return source;
        }
        function imageIdentity(src, metadata) {
            if (![1, 2, 3].includes(metadata?.v) || !metadata.doc) return null;
            const source = metadata.v === 3 ? embeddedSource(src) : metadata.source;
            if (!/^data:image\//i.test(source || '')) return null;
            const doc = copy(metadata.doc);
            doc.marks = (doc.marks || []).map(mark => ({ ...mark, matrix: mark.matrix || [...IDENTITY] }));
            const storedKey = sourceKey(source);
            const key = metadata.v === 3 && metadata.storedKey === storedKey && /^note-image-source:\d+:[a-z0-9]+:[a-z0-9]+$/.test(metadata.sourceKey || '') ? metadata.sourceKey : storedKey;
            const plain = metadata.plain === true && !doc.marks.length && !doc.rotation && !doc.flip && doc.crop?.x === 0 && doc.crop?.y === 0 && doc.crop.w === metadata.w && doc.crop.h === metadata.h;
            return { source, doc, key, plain };
        }
        function readBlob(blob) { return new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(r.result); r.onerror = () => reject(new Error('圖片讀取失敗')); r.readAsDataURL(blob); }); }
        async function loadSource(src, signal) {
            if (!/^data:image\//i.test(src)) {
                src = await noteExternalImages.resolve(src,{signal});
            }
            const image = new Image(); image.decoding = 'async'; image.src = src;
            await noteImageReady(image);
            if (!image.naturalWidth || !image.naturalHeight) throw new Error('圖片尺寸無效');
            const probe = document.createElement('canvas'); probe.width = probe.height = 1;
            probe.getContext('2d').drawImage(image, 0, 0, 1, 1); probe.toDataURL();
            return { image, src };
        }
        function validateDoc(value, w, h) {
            if (!value || !Array.isArray(value.marks) || value.marks.length > 1000) throw new Error('標記資料格式無效');
            const d = blankDoc(w, h), c = value.crop || d.crop;
            d.crop = { x: bounded(c.x, 0, w - 1), y: bounded(c.y, 0, h - 1), w: 1, h: 1 };
            d.crop.w = bounded(c.w, 1, w - d.crop.x); d.crop.h = bounded(c.h, 1, h - d.crop.y);
            d.rotation = bounded(Math.round(value.rotation), 0, 3); d.flip = !!value.flip;
            d.marks = value.marks.map(m => {
                if (!['pen', 'arrow', 'rect', 'highlight', 'text'].includes(m.type) || !Array.isArray(m.points) || !m.points.length || m.points.length > 20000) throw new Error('標記資料格式無效');
                const matrix = m.matrix || IDENTITY;
                if (!Array.isArray(matrix) || matrix.length !== 6 || !matrix.every(n => Number.isFinite(n) && Math.abs(n) < 1e7) || Math.abs(matrix[0]*matrix[3]-matrix[1]*matrix[2]) < 1e-8) throw new Error('標記變形資料無效');
                return { type: m.type, points: m.points.map(p => ({ x: bounded(p.x, 0, w), y: bounded(p.y, 0, h) })), color: /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : '#ef4444', width: bounded(m.width, 1, 200), font: bounded(m.font, 8, 500), text: String(m.text || '').slice(0, 2000), matrix: [...matrix] };
            });
            return d;
        }
        function sceneGeometry(s, full = false) {
            const c = full ? { x: 0, y: 0, w: s.w, h: s.h } : s.doc.crop;
            const r = s.doc.rotation, w = r % 2 ? c.h : c.w, h = r % 2 ? c.w : c.h;
            let m = [[1, 0, 0, 1, -c.x, -c.y], [0, 1, -1, 0, c.h + c.y, -c.x], [-1, 0, 0, -1, c.w + c.x, c.h + c.y], [0, -1, 1, 0, -c.y, c.w + c.x]][r];
            if (s.doc.flip) m = [-m[0], m[1], -m[2], m[3], w - m[4], m[5]];
            return { w, h, m };
        }
        function pointsBox(points) { const xs = points.map(p => p.x), ys = points.map(p => p.y); const x = Math.min(...xs), y = Math.min(...ys); return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }; }
        function drawMark(ctx, m) {
            const p = m.points[0], q = m.points[m.points.length - 1];
            ctx.save(); ctx.transform(...matrixOf(m)); ctx.strokeStyle = ctx.fillStyle = m.color; ctx.lineWidth = m.width; ctx.lineJoin = ctx.lineCap = 'round';
            if (m.type === 'text') { ctx.font = `600 ${m.font}px system-ui, sans-serif`; ctx.textBaseline = 'top'; m.text.split('\n').forEach((line, i) => ctx.fillText(line, p.x, p.y + i * m.font * 1.25)); }
            else if (m.type === 'rect' || m.type === 'highlight') { const b = pointsBox(m.points); if (m.type === 'highlight') { ctx.globalAlpha = .28; ctx.fillRect(b.x, b.y, b.w, b.h); } else ctx.strokeRect(b.x, b.y, b.w, b.h); }
            else {
                ctx.beginPath(); ctx.moveTo(p.x, p.y); m.points.slice(1).forEach(t => ctx.lineTo(t.x, t.y));
                if (m.points.length === 1) { ctx.lineTo(p.x + .01, p.y); } ctx.stroke();
                if (m.type === 'arrow') {
                    const angle = Math.atan2(q.y - p.y, q.x - p.x), length = Math.min(Math.hypot(q.x - p.x, q.y - p.y) * .45, Math.max(m.width * 4, 12));
                    ctx.beginPath(); ctx.moveTo(q.x, q.y); ctx.lineTo(q.x - length * Math.cos(angle - .48), q.y - length * Math.sin(angle - .48)); ctx.lineTo(q.x - length * Math.cos(angle + .48), q.y - length * Math.sin(angle + .48)); ctx.closePath(); ctx.fill();
                }
            }
            ctx.restore();
        }
        function drawScene(canvas, g, scale, preview = false, scene = null, original = true) {
            canvas.width = Math.max(1, Math.round(g.w * scale)); canvas.height = Math.max(1, Math.round(g.h * scale));
            const ctx = canvas.getContext('2d'), sx = canvas.width / g.w, sy = canvas.height / g.h, m = g.m;
            ctx.setTransform(sx * m[0], sy * m[1], sx * m[2], sy * m[3], sx * m[4], sy * m[5]);
            if (original) ctx.drawImage(scene.image, 0, 0);
            scene.doc.marks.forEach((mark, index) => { if (!preview || scene.textEdit?.index !== index) drawMark(ctx, mark); });
            ctx.setTransform(sx, 0, 0, sy, 0, 0); return ctx;
        }
        function encodedImageAttribute(src) {
            // 二進位 base64 本身不必再做 URL/base64 編碼，避免原圖多出三分之一。
            if (/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(src)) return src;
            return encodeURIComponent(src.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;'));
        }
        async function smallerSource(source, image) {
            if (!/^data:image\/png[;,]/i.test(source) || image.naturalWidth * image.naturalHeight > MAX_PIXELS) return source;
            if (losslessCache.has(source)) return losslessCache.get(source);
            const promise = (async () => {
                const canvas = document.createElement('canvas'); canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
                const ctx = canvas.getContext('2d', {willReadFrequently:true});
                try {
                    ctx.drawImage(image, 0, 0); const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/webp', 1));
                    if (!blob || blob.type !== 'image/webp') return source;
                    const candidate = await readBlob(blob);
                    if (candidate.length >= source.length * .97) return source;
                    const check = new Image(); check.src = candidate; await noteImageReady(check);
                    if (check.naturalWidth !== canvas.width || check.naturalHeight !== canvas.height) return source;
                    ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(check, 0, 0);
                    const verified = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
                    // 不假設瀏覽器的品質 1 一定無損；逐一核對所有 RGBA 通道才採用。
                    for (let i = 0; i < pixels.length; i++) if (pixels[i] !== verified[i]) return source;
                    return candidate;
                } catch (_) { return source; }
                finally { canvas.width = canvas.height = 1; }
            })();
            losslessCache.set(source, promise);
            while (losslessCache.size > 24 || [...losslessCache.keys()].reduce((n,key)=>n+key.length,0)>24000000) losslessCache.delete(losslessCache.keys().next().value);
            return promise;
        }
        async function packageImage(scene, {plain = false, source = null} = {}) {
            const g = sceneGeometry(scene), scale = Math.min(1, MAX_EDGE / Math.max(g.w, g.h), Math.sqrt(MAX_PIXELS / (g.w * g.h)));
            const stored = source || await smallerSource(scene.original, scene.image);
            const width = Math.max(1, Math.round(g.w * scale)), height = Math.max(1, Math.round(g.h * scale));
            let marks = '';
            if (scene.doc.marks.length) {
                const overlay = document.createElement('canvas'); drawScene(overlay, g, scale, false, scene, false);
                const blob = await new Promise((resolve, reject) => overlay.toBlob(b => b ? resolve(b) : reject(new Error('無法產生標記圖層')), 'image/png'));
                marks = await readBlob(blob); overlay.width = overlay.height = 1;
            }
            const xml = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${g.w} ${g.h}" overflow="hidden"><g transform="matrix(${g.m.join(' ')})"><image id="note-image-source" width="${scene.w}" height="${scene.h}" href="NOTE_SOURCE_DATA"/></g>${marks?`<image width="${g.w}" height="${g.h}" href="NOTE_MARKS_DATA"/>`:''}</svg>`;
            const src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(xml).replace('NOTE_SOURCE_DATA', encodedImageAttribute(stored)).replace('NOTE_MARKS_DATA', encodedImageAttribute(marks));
            // 套用前確認瀏覽器真的能顯示，失敗時保留原筆記與編輯視窗。
            const check = new Image(); check.src = src; await noteImageReady(check);
            cacheSource(src, stored);
            return { src, metadata: { v: 3, sourceKey: scene.originalKey || sourceKey(scene.original), storedKey: sourceKey(stored), w:scene.w, h:scene.h, ...(plain?{plain:true}:{}), doc: copy(scene.doc) } };
        }
        async function compactImage(src, metadata) {
            if (![1, 2].includes(metadata?.v)) return { src, metadata };
            const key = JSON.stringify(metadata), cached = compactCache.get(src);
            if (cached?.key === key) return cached.promise;
            const promise = (async () => {
                const identity = imageIdentity(src, metadata);
                if (!identity) throw new Error('舊圖片的原圖或標記資料不完整；已保留本機內容');
                const loaded = await loadSource(identity.source);
                const w = loaded.image.naturalWidth, h = loaded.image.naturalHeight;
                const doc = validateDoc(identity.doc, w, h);
                return packageImage({ original: loaded.src, originalKey: identity.key, image: loaded.image, w, h, doc });
            })();
            compactCache.set(src, { key, promise });
            while (compactCache.size > 4) compactCache.delete(compactCache.keys().next().value);
            try { return await promise; } catch (error) { compactCache.delete(src); throw error; }
        }
        async function compactPlainImage(src) {
            if (!/^data:image\/png[;,]/i.test(src || '')) return null;
            const cached = compactCache.get(src); if (cached?.key === 'plain') return cached.promise;
            const promise = (async () => {
                const loaded = await loadSource(src), source = await smallerSource(loaded.src, loaded.image);
                if (source === loaded.src) return null;
                const w = loaded.image.naturalWidth, h = loaded.image.naturalHeight;
                return packageImage({ original:loaded.src, image:loaded.image, w,h,doc:blankDoc(w,h) }, {plain:true,source});
            })();
            compactCache.set(src,{key:'plain',promise});while(compactCache.size>24)compactCache.delete(compactCache.keys().next().value);
            try{return await promise;}catch(_){compactCache.delete(src);return null;}
        }
        async function compactPayload(payload, {compressAll = false} = {}) {
            let converted = 0;
            const notes = [];
            for (const note of payload) {
                let next = note;
                if (note.text?.includes(ATTR) || (compressAll && note.text?.includes('<img'))) {
                    const template = document.createElement('template'); template.innerHTML = note.text;
                    let changed = false;
                    for (const img of template.content.querySelectorAll('img')) {
                        let metadata; try { metadata = JSON.parse(img.getAttribute(ATTR)); } catch (_) { throw new Error('圖片標記資料無法讀取；已停止上傳以保留原圖'); }
                        const result = [1,2].includes(metadata?.v) ? await compactImage(img.getAttribute('src'), metadata) : compressAll && !metadata ? await compactPlainImage(img.getAttribute('src')) : null;
                        if (!result) continue;
                        img.setAttribute('src', result.src); img.setAttribute(ATTR, JSON.stringify(result.metadata)); changed = true; converted++;
                    }
                    if (changed) next = { ...next, text: template.innerHTML };
                }
                if (note.galleryImageEdits || compressAll) {
                    const edits = { ...note.galleryImageEdits };let galleryChanged = false;
                    for (const name of ['images', 'galleryImages', 'pastedImages', 'uploadedImages', 'imageUrls', 'image']) {
                        const sources = name === 'image' ? [note.image] : note[name]; if (!Array.isArray(sources)) continue;
                        let changed = false; const values = [];
                        for (const src of sources) {
                            const metadata = edits[galleryKey(src || '')];
                            const result = [1,2].includes(metadata?.v) ? await compactImage(src, metadata) : compressAll && !metadata ? await compactPlainImage(src) : null;
                            if (!result) { values.push(src); continue; }
                            values.push(result.src); edits[galleryKey(result.src)] = result.metadata; changed = galleryChanged = true; converted++;
                        }
                        if (changed) next = { ...next, [name]: name === 'image' ? values[0] : values };
                    }
                    if (galleryChanged) {
                        const keys = new Set(['images', 'galleryImages', 'pastedImages', 'uploadedImages', 'imageUrls'].flatMap(name => next[name] || []).concat(next.image || []).map(galleryKey));
                        next.galleryImageEdits = Object.fromEntries(Object.entries(edits).filter(([key]) => keys.has(key)));
                    }
                }
                notes.push(next);
            }
            return { notes, converted };
        }
        return {galleryKey, galleryData, imageIdentity, sourceKey, compactPayload};
})();


/* Source: 91-image-studio-model.js */
/* Editable image documents: immutable source assets plus ordered vector objects. */
const noteStudioModel = (() => {
    const I=[1,0,0,1,0,0], TYPES=new Set(['image','pen','arrow','line','rect','ellipse','highlight','text','badge','callout']);
    const fonts={sans:'Arial, "PingFang TC", "Microsoft JhengHei", sans-serif',serif:'Georgia, "Noto Serif TC", serif',mono:'Consolas, monospace'};
    const copy=value=>JSON.parse(JSON.stringify(value));
    const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    const n=(value,fallback=0)=>Number.isFinite(Number(value))?Number(value):fallback;
    const clamp=(v,a,b)=>Math.max(a,Math.min(b,n(v,a)));
    const color=(v,fallback='#2563eb')=>/^#[a-f0-9]{6}$/i.test(v||'')?v:fallback;
    const xml=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
    const mul=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
    const translate=(x,y)=>[1,0,0,1,x,y];
    const transform=(p,m)=>({x:m[0]*p.x+m[2]*p.y+m[4],y:m[1]*p.x+m[3]*p.y+m[5]});
    function inverse(p,m){const d=m[0]*m[3]-m[1]*m[2],x=p.x-m[4],y=p.y-m[5];return {x:(m[3]*x-m[2]*y)/d,y:(-m[1]*x+m[0]*y)/d};}
    const around=(matrix,p)=>mul(translate(p.x,p.y),mul(matrix,translate(-p.x,-p.y)));
    const rotate=degrees=>{const a=degrees*Math.PI/180;return [Math.cos(a),Math.sin(a),-Math.sin(a),Math.cos(a),0,0];};
    const corners=b=>[{x:b.x||0,y:b.y||0},{x:(b.x||0)+b.w,y:b.y||0},{x:(b.x||0)+b.w,y:(b.y||0)+b.h},{x:b.x||0,y:(b.y||0)+b.h}];
    function box(points){const xs=points.map(p=>p.x),ys=points.map(p=>p.y),x=Math.min(...xs),y=Math.min(...ys);return {x,y,w:Math.max(...xs)-x,h:Math.max(...ys)-y};}
    const objectCorners=o=>corners({w:o.w,h:o.h}).map(p=>transform(p,o.matrix));
    const bounds=o=>box(objectCorners(o));
    const weight=o=>Math.round(clamp(o.weight??(o.bold?700:400),100,900)/100)*100;
    const font=o=>`${o.italic?'italic ':''}${weight(o)} ${o.font}px ${fonts[o.family]||fonts.sans}`;
    const context=document.createElement('canvas').getContext('2d');
    function textLines(o){
        if(o.type==='text')return String(o.text||'').split('\n');
        context.font=font(o);const width=Math.max(1,o.w-12),lines=[];
        for(const paragraph of String(o.text||'').split('\n')){
            let line='';const words=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'word'}).segment(paragraph)].map(v=>v.segment):[...paragraph];
            for(const word of words){
                if(line&&context.measureText(line+word).width>width){lines.push(line);line='';}
                if(context.measureText(word).width<=width){line+=word;continue;}
                for(const char of word){if(line&&context.measureText(line+char).width>width){lines.push(line);line='';}line+=char;}
            }
            lines.push(line);
        }
        return lines;
    }
    function textSize(o){context.font=font(o);return {w:Math.max(24,...textLines(o).map(line=>context.measureText(line).width))+12,h:Math.max(o.font*1.2+12,textLines(o).length*o.font*o.lineHeight+12)};}
    function fitText(o){
        if(o.type==='text'){const size=textSize(o);o.w=o.manualSize?Math.max(o.w,size.w):size.w;o.h=o.manualSize?Math.max(o.h,size.h):size.h;}
        else if(o.type==='callout')o.h=Math.max(o.font*1.2+12,textLines(o).length*o.font*o.lineHeight+30);
        return o;
    }
    function object(type,x,y,w=160,h=100,style={}){
        return {id:uid(),type,name:'',matrix:translate(x,y),w:Math.max(1,w),h:Math.max(1,h),visible:true,locked:false,opacity:type==='highlight'?.28:1,color:'#2563eb',fill:type==='highlight'?'#facc15':null,stroke:3,dash:'solid',font:24,family:'sans',bold:false,italic:false,align:'left',lineHeight:1.4,text:'',...(type==='text'?{textLayout:'manual-lines',manualSize:false}:{}),...style};
    }
    function blank(w,h){return {schema:4,bounds:{x:0,y:0,w,h},crop:{x:0,y:0,w,h},angle:0,flipX:false,flipY:false,background:null,assets:{original:{w,h}},objects:[object('image',0,0,w,h,{id:'background-original',name:'原圖',assetId:'original',locked:true,crop:{x:0,y:0,w,h},brightness:100,contrast:100,saturation:100})]};}
    function geometry(doc,full=false){
        const c=full?doc.bounds:doc.crop,a=rotate(doc.angle),rotated=box(corners(c).map(p=>transform(p,a)));
        let m=mul(translate(-rotated.x,-rotated.y),a);
        if(doc.flipX)m=mul([-1,0,0,1,rotated.w,0],m);
        if(doc.flipY)m=mul([1,0,0,-1,0,rotated.h],m);
        return {w:rotated.w,h:rotated.h,m};
    }
    function validate(value,w,h){
        if(value?.schema!==4||!Array.isArray(value.objects)||value.objects.length>1000)throw Error('圖片文件格式不完整');
        const d=copy(value),validId=id=>typeof id==='string'&&/^[a-zA-Z0-9-]{1,100}$/.test(id);
        const rect=(v,base)=>({x:clamp(v?.x??base.x,-100000,100000),y:clamp(v?.y??base.y,-100000,100000),w:clamp(v?.w??base.w,1,50000),h:clamp(v?.h??base.h,1,50000)});
        d.bounds=rect(d.bounds,{x:0,y:0,w,h});d.crop=rect(d.crop,d.bounds);
        d.crop.x=clamp(d.crop.x,d.bounds.x,d.bounds.x+d.bounds.w-1);d.crop.y=clamp(d.crop.y,d.bounds.y,d.bounds.y+d.bounds.h-1);
        d.crop.w=Math.min(d.crop.w,d.bounds.x+d.bounds.w-d.crop.x);d.crop.h=Math.min(d.crop.h,d.bounds.y+d.bounds.h-d.crop.y);
        d.angle=clamp(d.angle,-36000,36000);d.flipX=!!d.flipX;d.flipY=!!d.flipY;d.background=color(d.background,null);
        if(!d.assets||Array.isArray(d.assets)||Object.keys(d.assets).length>32)throw Error('圖片素材數量超過限制');
        const assets={};for(const[id,asset]of Object.entries(d.assets)){if(!validId(id))throw Error('圖片素材識別碼無效');assets[id]={w:clamp(asset.w,1,50000),h:clamp(asset.h,1,50000),...(asset.key?{key:String(asset.key).slice(0,120)}:{})};}d.assets=assets;
        const ids=new Set();
        d.objects=d.objects.map(raw=>{
            if(!validId(raw.id)||ids.has(raw.id)||!TYPES.has(raw.type))throw Error('圖片物件識別碼或類型無效');ids.add(raw.id);
            if(!Array.isArray(raw.matrix)||raw.matrix.length!==6||!raw.matrix.every(v=>Number.isFinite(v)&&Math.abs(v)<1e7)||Math.abs(raw.matrix[0]*raw.matrix[3]-raw.matrix[1]*raw.matrix[2])<1e-8)throw Error('圖片物件變形資料無效');
            const o=object(raw.type,0,0,clamp(raw.w,1,50000),clamp(raw.h,1,50000));
            Object.assign(o,{id:raw.id,matrix:[...raw.matrix],name:String(raw.name||'').slice(0,80),visible:raw.visible!==false,locked:!!raw.locked,opacity:clamp(raw.opacity??1,0,1),color:color(raw.color),fill:color(raw.fill,null),stroke:clamp(raw.stroke??3,.1,200),dash:['solid','dashed','dotted'].includes(raw.dash)?raw.dash:'solid',font:clamp(raw.font??24,8,500),family:fonts[raw.family]?raw.family:'sans',bold:!!raw.bold,italic:!!raw.italic,align:['left','center','right'].includes(raw.align)?raw.align:'left',lineHeight:clamp(raw.lineHeight??1.4,.8,3),text:String(raw.text||'').slice(0,4000)});
            if(o.type==='text'){o.weight=weight(raw);o.bold=o.weight>=600;o.manualSize=!!raw.manualSize;if(raw.textLayout!=='manual-lines')fitText(o);}
            if(validId(raw.groupId))o.groupId=raw.groupId;
            if(o.type==='image'){
                if(!assets[raw.assetId])throw Error('圖片物件缺少原始素材');o.assetId=raw.assetId;const a=assets[o.assetId];o.crop=rect(raw.crop,{x:0,y:0,w:a.w,h:a.h});
                o.crop.x=clamp(o.crop.x,0,a.w-1);o.crop.y=clamp(o.crop.y,0,a.h-1);o.crop.w=Math.min(o.crop.w,a.w-o.crop.x);o.crop.h=Math.min(o.crop.h,a.h-o.crop.y);
                for(const key of ['brightness','contrast','saturation'])o[key]=clamp(raw[key]??100,0,200);
            }
            if(['pen','line','arrow'].includes(o.type)){
                if(!Array.isArray(raw.points)||!raw.points.length||raw.points.length>20000)throw Error('筆畫資料無效');
                o.points=raw.points.map(p=>({x:clamp(p.x,-100000,100000),y:clamp(p.y,-100000,100000)}));
            }
            return o;
        });return d;
    }
    function migrate(old,w,h){
        if(old?.schema===4)return validate(old,w,h);
        const d=blank(w,h);if(!old)return d;
        d.crop={...d.crop,...old.crop};d.angle=(old.rotation||0)*90;d.flipX=!!old.flip;
        for(const mark of old.marks||[]){
            const b=box(mark.points),isText=mark.type==='text',o=object(mark.type,b.x,b.y,Math.max(b.w,1),Math.max(b.h,1),{color:mark.color,stroke:mark.width||3,font:mark.font||24,text:mark.text||'',bold:true,opacity:mark.type==='highlight'?.28:1,fill:mark.type==='highlight'?mark.color:null});
            o.matrix=mul(mark.matrix||I,translate(b.x,b.y));
            if(['pen','arrow','line'].includes(o.type))o.points=mark.points.map(p=>({x:p.x-b.x,y:p.y-b.y}));
            if(isText){context.font=font(o);o.w=Math.max(30,...o.text.split('\n').map(line=>context.measureText(line).width))+12;o.lineHeight=1.25;fitText(o);o.matrix=mul(o.matrix,translate(-6,-6));}
            d.objects.push(o);
        }
        return validate(d,w,h);
    }
    function cropImage(o,a){return o.crop||{x:0,y:0,w:a.w,h:a.h};}
    function objectMarkup(o,d){
        const stroke=`stroke="${o.color}" stroke-width="${o.stroke}" stroke-linecap="round" stroke-linejoin="round"${o.dash!=='solid'?` stroke-dasharray="${o.dash==='dotted'?o.stroke+' '+o.stroke*2:o.stroke*4+' '+o.stroke*2}"`:''}`;
        const fill=o.fill||'none';
        if(o.type==='image'){
            const a=d.assets[o.assetId],c=cropImage(o,a),sx=o.w/c.w,sy=o.h/c.h,B=o.brightness/100,C=o.contrast/100,S=o.saturation/100,slope=B*C,intercept=.5*(1-C);
            return `<defs><clipPath id="clip-${o.id}"><rect width="${o.w}" height="${o.h}"/></clipPath><filter id="filter-${o.id}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB"><feComponentTransfer>${['R','G','B'].map(channel=>`<feFunc${channel} type="linear" slope="${slope}" intercept="${intercept}"/>`).join('')}</feComponentTransfer><feColorMatrix type="saturate" values="${S}"/></filter></defs><g clip-path="url(#clip-${o.id})"><use href="#asset-${o.assetId}" transform="matrix(${sx} 0 0 ${sy} ${-c.x*sx} ${-c.y*sy})" filter="url(#filter-${o.id})"/></g>`;
        }
        if(o.type==='rect'||o.type==='highlight')return `<rect width="${o.w}" height="${o.h}" fill="${o.type==='highlight'?o.fill||o.color:fill}" ${o.type==='highlight'?'':stroke}/>`;
        if(o.type==='ellipse')return `<ellipse cx="${o.w/2}" cy="${o.h/2}" rx="${o.w/2}" ry="${o.h/2}" fill="${fill}" ${stroke}/>`;
        if(['pen','arrow','line'].includes(o.type)){
            const points=o.points||[{x:0,y:0},{x:o.w,y:o.h}],last=points.at(-1),prior=points.length>1?points.at(-2):{x:last.x-1,y:last.y},angle=Math.atan2(last.y-prior.y,last.x-prior.x),length=Math.max(o.stroke*4,12);
            if(points.length===1)return `<circle cx="${last.x}" cy="${last.y}" r="${o.stroke/2}" fill="${o.color}"/>`;
            return `<polyline points="${points.map(p=>p.x+','+p.y).join(' ')}" fill="none" ${stroke}/>`+(o.type==='arrow'?`<polygon points="${last.x},${last.y} ${last.x-length*Math.cos(angle-.48)},${last.y-length*Math.sin(angle-.48)} ${last.x-length*Math.cos(angle+.48)},${last.y-length*Math.sin(angle+.48)}" fill="${o.color}"/>`:'');
        }
        if(o.type==='badge')return `<ellipse cx="${o.w/2}" cy="${o.h/2}" rx="${o.w/2}" ry="${o.h/2}" fill="${o.fill||o.color}"/><text x="${o.w/2}" y="${o.h/2}" dominant-baseline="central" text-anchor="middle" font-family="${xml(fonts[o.family])}" font-size="${o.font}" font-weight="700" fill="${o.fill?o.color:'#ffffff'}">${xml(o.text)}</text>`;
        let background='';if(o.type==='callout')background=`<path d="M0 0H${o.w}V${o.h-18}H${o.w*.4}L${o.w*.25} ${o.h}V${o.h-18}H0Z" fill="${o.fill||'#ffffff'}" ${stroke}/>`;
        else if(o.fill)background=`<rect width="${o.w}" height="${o.h}" rx="3" fill="${o.fill}"/>`;
        const x=o.align==='center'?o.w/2:o.align==='right'?o.w-6:6,anchor={left:'start',center:'middle',right:'end'}[o.align];
        return background+`<text fill="${o.color}" font-family="${xml(fonts[o.family])}" font-size="${o.font}" font-weight="${weight(o)}" font-style="${o.italic?'italic':'normal'}" text-anchor="${anchor}" xml:space="preserve">${textLines(o).map((line,index)=>`<tspan x="${x}" y="${6+o.font*.85+index*o.font*o.lineHeight}">${xml(line)}</tspan>`).join('')}</text>`;
    }
    function assetMarkup(doc,sources){return Object.entries(doc.assets).map(([id,a])=>{
        const source=sources[id];if(!/^data:image\//i.test(source||''))throw Error('部分原圖尚未準備好');
        return `<image id="asset-${id}" data-note-studio-asset="${id}" width="${a.w}" height="${a.h}" href="${xml(source)}"/>`;
    }).join('');}
    function svg(doc,sources,scale=1){
        const g=geometry(doc),body=doc.objects.filter(o=>o.visible).map(o=>`<g transform="matrix(${o.matrix.join(' ')})" opacity="${o.opacity}">${objectMarkup(o,doc)}</g>`).join('');
        return `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.max(1,Math.round(g.w*scale))}" height="${Math.max(1,Math.round(g.h*scale))}" viewBox="0 0 ${g.w} ${g.h}" overflow="hidden"><defs>${assetMarkup(doc,sources)}<clipPath id="studio-output-crop"><rect x="${doc.crop.x}" y="${doc.crop.y}" width="${doc.crop.w}" height="${doc.crop.h}"/></clipPath></defs><g transform="matrix(${g.m.join(' ')})" clip-path="url(#studio-output-crop)">${doc.background?`<rect x="${doc.crop.x}" y="${doc.crop.y}" width="${doc.crop.w}" height="${doc.crop.h}" fill="${doc.background}"/>`:''}${body}</g></svg>`;
    }
    function dataUrl(doc,sources,scale=1){
        const placeholders={};let serial=0;
        const safe=Object.fromEntries(Object.entries(sources).map(([id,src])=>{const token='NOTE_STUDIO_BINARY_'+serial++;placeholders[token]=src;return [id,token];}));
        // Build first using real validated sources, then leave canonical base64 slices unescaped.
        let raw=svg(doc,sources,scale);
        for(const[id,src]of Object.entries(sources))raw=raw.split(xml(src)).join(safe[id]);
        let encoded=encodeURIComponent(raw);
        for(const[token,src]of Object.entries(placeholders)){
            const attr=/^data:image\/[a-z0-9.+-]+;base64,[a-z0-9+/=]+$/i.test(src)?src:encodeURIComponent(xml(src));
            encoded=encoded.split(token).join(attr);
        }
        return 'data:image/svg+xml;charset=utf-8,'+encoded;
    }
    const sourceCache=new Map();
    function embedded(src){
        if(sourceCache.has(src))return sourceCache.get(src);
        if(!/^data:image\/svg\+xml[;,]/i.test(src))throw Error('圖片的可編輯原始資料無效');
        const comma=src.indexOf(','),xmlSource=/;base64/i.test(src.slice(0,comma))?new TextDecoder().decode(Uint8Array.from(atob(src.slice(comma+1)),c=>c.charCodeAt(0))):decodeURIComponent(src.slice(comma+1));
        const root=new DOMParser().parseFromString(xmlSource,'image/svg+xml');if(root.querySelector('parsererror'))throw Error('圖片的可編輯原始資料無效');
        const sources={};for(const image of root.querySelectorAll('image[data-note-studio-asset]')){const id=image.getAttribute('data-note-studio-asset'),value=image.getAttribute('href');if(!/^[a-zA-Z0-9-]{1,100}$/.test(id)||!/^data:image\//i.test(value||''))throw Error('圖片素材內容無效');sources[id]=value;}
        if(!sources.original)throw Error('圖片缺少原圖');sourceCache.set(src,sources);while(sourceCache.size>3)sourceCache.delete(sourceCache.keys().next().value);return sources;
    }
    return {I,TYPES,fonts,copy,uid,n,clamp,color,xml,mul,translate,transform,inverse,around,rotate,corners,box,objectCorners,bounds,weight,font,textLines,textSize,fitText,object,blank,geometry,validate,migrate,objectMarkup,assetMarkup,svg,dataUrl,embedded};
})();

/* Source: 91-studio-ui.js */
/* Presentation catalog: no document or persistence state here. */
const noteStudioUI = (() => {
    const tools = [['select','↖','選取','V'],['pen','✎','畫筆','P'],['eraser','⌫','橡皮擦','X'],['text','T','文字','T'],['arrow','↗','箭頭','A'],['rect','□','方框','R'],['highlight','▰','螢光筆','H'],['line','╱','直線','L'],['ellipse','○','圓形','E'],['crop','⌗','裁切','C']];
    /* 直線、箭頭、圓形合成一個按鈕：顯示上次用的形狀，▾ 可以換。方框維持獨立。 */
    const SHAPES = ['arrow','line','ellipse'];
    const shapeInfo = tool => tools.find(t => t[0] === tool);
    function currentShape(){try{const v=localStorage.getItem('nd-studio-shape');return SHAPES.includes(v)?v:'arrow';}catch(_){return 'arrow';}}
    function toolButton([tool,icon,label],extra=''){return `<button type="button" data-studio-tool="${tool}" title="${label}（W／S 上下切換工具）"${extra}><b aria-hidden="true">${icon}</b><span>${label}</span></button>`;}
    function toolButtons(){
        const shape=shapeInfo(currentShape());
        const group=`<div class="studio-shape-group">${toolButton(shape,' data-studio-shape-main')}<button type="button" class="studio-shape-more" data-studio-shape-more aria-haspopup="menu" aria-expanded="false" title="換成箭頭、直線或圓形">▾</button>`+
            `<div class="studio-shape-menu" role="menu" hidden>${SHAPES.map(s=>{const [,icon,label]=shapeInfo(s);return `<button type="button" role="menuitem" data-studio-shape="${s}"><b aria-hidden="true">${icon}</b>${label}</button>`;}).join('')}</div></div>`;
        return tools.filter(t=>!SHAPES.includes(t[0])).map(t=>toolButton(t)+(t[0]==='rect'?group:'')).join('');
    }
    function markup(){
    const NS="http://www.w3.org/2000/svg";
    return `<section class="studio-dialog" role="dialog" aria-modal="true" aria-labelledby="studio-title">
          <header class="studio-header"><div><h2 id="studio-title">圖片工作室</h2><p>W／S 上下換工具 · 滾輪縮放 · 拖曳空白處移動畫面 · 套用後仍可編輯</p></div><div class="studio-header-actions"><button type="button" data-studio-action="fullscreen" aria-pressed="false">全螢幕</button><button type="button" data-studio-action="cancel" data-nie-action="cancel">取消</button><button type="button" class="studio-primary" data-studio-action="apply" data-nie-action="apply">套用到筆記</button></div></header>
          <div id="studio-discard" class="studio-notice" hidden><span>尚有未套用的修改，草稿會保留。</span><button type="button" data-studio-action="continue">繼續編輯</button><button type="button" data-studio-action="discard">放棄這次修改</button></div>
          <div class="studio-commandbar"><button type="button" data-studio-action="undo" title="Ctrl／⌘+Z">↶ 復原</button><button type="button" data-studio-action="redo" title="Ctrl／⌘+Shift+Z">↷ 重做</button><span class="studio-divider"></span><button type="button" data-studio-action="duplicate" title="Ctrl／⌘+D">複製物件</button><button type="button" data-studio-action="next-object" title="逐一選取，重疊的物件也能選到">切換物件</button><button type="button" data-studio-action="multi" aria-pressed="false">多選</button><button type="button" data-studio-action="delete">刪除</button><label class="studio-snap"><input type="checkbox" id="studio-snap" checked>對齊吸附</label><button type="button" data-studio-action="inspector" aria-pressed="false">進階調整</button></div>
          <div class="studio-stylebar" aria-label="常用畫筆設定"><span class="studio-style-label">顏色</span><div class="studio-palette" role="group" aria-label="常用顏色">${noteImagePalette.map(color=>`<button type="button" class="nie-swatch" data-studio-color="${color}" style="--swatch:${color}" aria-label="使用顏色 ${color}" title="${color}" aria-pressed="false"></button>`).join('')}</div><label>自訂<input id="studio-color" type="color" value="#2563eb"></label><label id="studio-stroke-label">筆粗<input id="studio-stroke" type="number" min="1" max="100" value="3"></label><label id="studio-dash-label">線條<select id="studio-dash"><option value="solid">實線</option><option value="dashed">虛線</option><option value="dotted">點線</option></select></label><div id="studio-color-memory" class="studio-color-memory"><div data-nie-memory-swatches></div><button type="button" data-nie-memory-manage>刪色</button><small data-nie-memory-status></small></div></div><div id="studio-textbar" class="studio-textbar" aria-label="文字設定"><button type="button" data-studio-action="edit-text" id="studio-edit-text">編輯文字</button><label>字級<input id="studio-text-size" type="number" min="8" max="500" step="1" list="studio-text-sizes" aria-label="文字字級"><datalist id="studio-text-sizes">${[12,16,18,20,24,28,32,36,48,60,72,96].map(size=>`<option value="${size}">`).join('')}</datalist><button type="button" data-studio-action="font-down" aria-label="字級減小">−</button><button type="button" data-studio-action="font-up" aria-label="字級加大">＋</button></label><label>字重<select id="studio-text-weight" aria-label="文字粗細">${[[100,'極細'],[200,'特細'],[300,'細體'],[400,'一般'],[500,'中等'],[600,'半粗'],[700,'粗體'],[800,'特粗'],[900,'最粗']].map(([weight,label])=>`<option value="${weight}">${label}</option>`).join('')}</select></label><label><input id="studio-bold" type="checkbox">粗體</label><label><input id="studio-italic" type="checkbox">斜體</label><label>字型<select id="studio-family"><option value="sans">黑體／無襯線</option><option value="serif">襯線字</option><option value="mono">等寬字</option></select></label><small>Enter 換行</small></div>
          <div class="studio-workspace"><nav class="studio-tools" aria-label="圖片工具">${toolButtons()}<button type="button" class="studio-continuous" data-studio-continuous aria-pressed="${(()=>{try{return localStorage.getItem('nd-studio-continuous')!=='0';}catch(_){return true;}})()}" title="連續繪製：畫完方框、圓形、箭頭、直線後留在同一個工具（Esc 回到選取）"><b aria-hidden="true">⟳</b><span>連續</span></button></nav>
          <div id="studio-viewport" tabindex="0" aria-label="圖片畫布，滾輪縮放；長按後拖移"><div class="studio-space"><div id="studio-surface"><svg id="studio-artboard" xmlns="${NS}" tabindex="0" aria-label="可編輯圖片"><defs id="studio-assets"></defs><g id="studio-scene"></g><g id="studio-guides"></g><g id="studio-selection"></g></svg><textarea id="studio-text-editor" hidden wrap="off" maxlength="4000" spellcheck="false" aria-label="編輯物件文字"></textarea></div></div></div>
          <aside id="studio-inspector" class="studio-inspector" aria-label="進階調整"><section><button type="button" class="studio-inspector-close" data-studio-action="inspector" aria-label="關閉進階調整">×</button><h3 id="studio-property-title">畫布設定</h3><p id="studio-selection-help" class="studio-muted">選取物件後調整屬性</p>
          <div id="studio-object-properties" hidden><label>名稱<input id="studio-name" type="text" maxlength="80"></label><div class="studio-property-grid">${[['x','X'],['y','Y'],['w','寬度'],['h','高度'],['angle','角度']].map(([key,label])=>`<label>${label}<input id="studio-${key}" type="number" step="1"></label>`).join('')}<label>透明度<input id="studio-opacity" type="number" min="0" max="100" value="100"></label></div>
          <div id="studio-vector-properties"><div class="studio-property-grid"><label>填色<input id="studio-fill" type="color" value="#ffffff"></label><label><input id="studio-no-fill" type="checkbox" checked>無填色</label></div></div>
          <div id="studio-text-properties" hidden><div class="studio-property-grid"><label>行距<input id="studio-line-height" type="number" min="0.8" max="3" step="0.1"></label></div><label>對齊<select id="studio-text-align"><option value="left">靠左</option><option value="center">置中</option><option value="right">靠右</option></select></label></div>
          <div id="studio-image-properties" hidden><h4>圖片調整</h4>${[['brightness','亮度'],['contrast','對比'],['saturation','飽和度']].map(([key,label])=>`<label>${label}<input id="studio-${key}" type="range" min="0" max="200" value="100"><output id="studio-${key}-value">100</output></label>`).join('')}<div class="studio-button-grid"><button type="button" data-studio-action="image-crop">裁切這張圖片</button><button type="button" data-studio-action="image-reset">還原圖片調整</button></div></div>
          <h4>排列與對齊</h4><div class="studio-button-grid"><button type="button" data-studio-action="group">群組</button><button type="button" data-studio-action="ungroup">解散群組</button></div><div class="studio-button-grid">${[['flip-x','水平翻轉'],['flip-y','垂直翻轉'],['front','置頂'],['back','置底'],['align-left','靠左'],['align-center','水平置中'],['align-right','靠右'],['align-top','靠上'],['align-middle','垂直置中'],['align-bottom','靠下'],['distribute-x','水平等距'],['distribute-y','垂直等距']].map(([action,label])=>`<button type="button" data-studio-action="${action}">${label}</button>`).join('')}</div></div>
          <div id="studio-canvas-properties"><div class="studio-property-grid"><label>背景<input id="studio-background" type="color" value="#ffffff"></label><label><input id="studio-transparent" type="checkbox" checked>透明背景</label><label>畫布角度<input id="studio-canvas-angle" type="number" step="1" value="0"></label><label>裁切比例<select id="studio-crop-ratio"><option value="0">自由</option><option value="1">1:1</option><option value="1.3333333333">4:3</option><option value="1.7777777778">16:9</option><option value="0.75">3:4</option><option value="0.5625">9:16</option></select></label></div><div class="studio-button-grid"><button type="button" data-studio-action="canvas-left">左轉 90°</button><button type="button" data-studio-action="canvas-right">右轉 90°</button><button type="button" data-studio-action="canvas-flip-x">整張水平翻轉</button><button type="button" data-studio-action="canvas-flip-y">整張垂直翻轉</button><button type="button" data-studio-action="uncrop">取消畫布裁切</button><button type="button" data-studio-action="finish-crop">完成裁切</button></div><h4>四周留白（像素）</h4><div class="studio-property-grid">${[['left','左'],['top','上'],['right','右'],['bottom','下']].map(([key,label])=>`<label>${label}<input type="number" id="studio-padding-${key}" min="0" max="10000" value="0"></label>`).join('')}</div><button type="button" data-studio-action="padding">更新留白</button><button type="button" data-studio-action="reset">還原整張原圖</button></div>
          <div class="studio-legacy-actions"><button type="button" data-studio-action="unlock-all">解鎖舊物件</button><button type="button" data-studio-action="show-all">顯示隱藏物件</button></div></section></aside></div>
          <div id="studio-image-crop-panel" class="studio-crop-panel" hidden><h3>裁切圖片</h3><p>在原圖上拖曳選取要顯示的範圍，原圖會保留。</p><canvas id="studio-crop-preview" width="500" height="340" tabindex="0" aria-label="圖片裁切預覽"></canvas><div><label>比例<select id="studio-image-ratio"><option value="0">自由</option><option value="1">1:1</option><option value="1.3333333333">4:3</option><option value="1.7777777778">16:9</option><option value="0.75">3:4</option><option value="0.5625">9:16</option></select></label><button type="button" data-studio-action="crop-reset">顯示完整原圖</button><button type="button" data-studio-action="crop-cancel">取消</button><button type="button" class="studio-primary" data-studio-action="crop-apply">套用裁切</button></div></div>
          <footer class="studio-footer"><span id="studio-status" role="status" aria-live="polite">正在讀取圖片…</span><div class="studio-zoom"><button type="button" data-studio-action="zoom-out" aria-label="縮小">−</button><span id="studio-zoom-value">100%</span><button type="button" data-studio-action="zoom-in" aria-label="放大">＋</button><button type="button" data-studio-action="fit">符合視窗</button><select id="studio-export-scale" aria-label="匯出倍率"><option value="1">1×</option><option value="2">2×</option></select><button type="button" data-studio-action="png">PNG</button><button type="button" data-studio-action="jpg">JPG</button></div></footer></section>`;
    }
    return {tools, markup, SHAPES, shapeInfo};
})();

/* Source: 92-image-studio.js */
/* Note image studio. Original assets are retained separately from editable objects. */
const noteImageStudio = (() => {
    const M=noteStudioModel,NS='http://www.w3.org/2000/svg',ATTR='data-note-image-edit';
    const names={eraser:'橡皮擦',image:'圖片',pen:'畫筆',arrow:'箭頭',line:'直線',rect:'方框',ellipse:'圓形',highlight:'螢光標記',text:'文字',badge:'編號',callout:'說明框'};
    const colorMemory=createNoteImageColorMemory();
    let session=null,sequence=0,frame=0,clipboard=null,space=false;
    const el=id=>document.getElementById(id),isOpen=()=>!!session;
    const snapshot=()=>JSON.stringify(session.doc);
    const selected=()=>session?.doc?session.doc.objects.filter(o=>session.selected.includes(o.id)):[];
    const editable=()=>selected().filter(o=>!o.locked&&o.visible);
    function units(items){const groups=new Map();for(const o of items){const key=o.groupId||o.id;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(o);}return [...groups.values()].map(objects=>({objects,bounds:M.box(objects.flatMap(M.objectCorners))}));}
    function toolStyle(type){const d={...session.defaults};if(!['text','callout','badge'].includes(type))delete d.weight;return {...d,opacity:type==='highlight'?d.opacity*.28:d.opacity,fill:type==='highlight'?d.fill||d.color:type==='callout'?d.fill||'#ffffff':d.fill};}
    const inputTarget=node=>!!node?.closest?.('input,textarea,select,[contenteditable="true"]');
    const readBlob=blob=>new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(Error('圖片讀取失敗'));r.readAsDataURL(blob);});
    function message(text){if(el('studio-status'))el('studio-status').textContent=text;}
    function setSelection(ids,{individual=false}={}){
        if(!session)return;const wanted=new Set(ids),groups=new Set(session.doc.objects.filter(o=>wanted.has(o.id)&&o.groupId).map(o=>o.groupId));
        const next=session.doc.objects.filter(o=>o.visible&&(wanted.has(o.id)||!individual&&groups.has(o.groupId))).map(o=>o.id);
        if(next.length===session.selected.length&&next.every((id,i)=>id===session.selected[i]))return;
        session.selected=next;update();schedule();
    }
    function commit(before){
        if(!session)return;
        if(snapshot()!==before){session.undo.push(before);if(session.undo.length>80)session.undo.shift();session.redo=[];notePersistence.changed();}
        update();schedule();
    }
    function change(fn){if(!session?.ready||session.busy)return;finishText();cancelGesture();const before=snapshot();fn();commit(before);}
    function init(){
        if(el('noteImageEditModal'))return;
        const root=document.createElement('div');root.id='noteImageEditModal';root.className='modal-overlay';root.hidden=true;
        root.innerHTML=noteStudioUI.markup();
        document.body.append(root);
        root.addEventListener('pointerdown',event=>{if(!event.target.closest('.studio-shape-group'))toggleShapeMenu(false);},true);
        root.addEventListener('click',event=>{const button=event.target.closest('button');if(!button||button.disabled)return;if(button.dataset.studioColor)setStyle({color:button.dataset.studioColor});if(button.dataset.studioAction)void action(button.dataset.studioAction);if(button.dataset.studioShapeMore!==undefined){toggleShapeMenu();return;}if(button.dataset.studioShape){toggleShapeMenu(false);setTool(button.dataset.studioShape);return;}if(button.dataset.studioTool)setTool(button.dataset.studioTool);});
        root.addEventListener('change',propertyChange);
        root.addEventListener('input',event=>{if(['studio-brightness','studio-contrast','studio-saturation'].includes(event.target.id))el(event.target.id+'-value').textContent=event.target.value;if(['studio-text-size'].includes(event.target.id)&&event.target.value!=='')propertyChange(event);});
        root.addEventListener('pointerdown',event=>{if(session?.textEdit&&event.target!==el('studio-text-editor')){if(event.target.closest('[data-studio-action="edit-text"]')){event.preventDefault();return;}finishText();}},true);
        root.addEventListener('focusout',event=>{if(['studio-text-size','studio-w','studio-h'].includes(event.target.id)&&selected().some(o=>o.type==='text'))requestAnimationFrame(()=>{if(session)update();});});
        const eraserCursor=document.createElement('div');eraserCursor.id='studio-eraser-cursor';eraserCursor.hidden=true;eraserCursor.setAttribute('aria-hidden','true');root.append(eraserCursor);
        el('studio-viewport').addEventListener('pointermove',moveEraserCursor);el('studio-viewport').addEventListener('pointerleave',moveEraserCursor);
        const viewport=el('studio-viewport');viewport.addEventListener('pointerdown',pointerDown);viewport.addEventListener('pointermove',pointerMove);viewport.addEventListener('pointerup',pointerUp);viewport.addEventListener('pointercancel',event=>{cancelGesture();session?.pointers.delete(event.pointerId);if(session?.pointers.size<2)session.pinch=null;});
        viewport.addEventListener('lostpointercapture',event=>{if(session?.gesture?.id===event.pointerId||session?.pendingPress?.event.pointerId===event.pointerId){cancelGesture();session?.pointers.delete(event.pointerId);}});
        viewport.addEventListener('dblclick',event=>{if(!session?.ready||session.busy||inputTarget(event.target))return;const hit=document.elementFromPoint(event.clientX,event.clientY);if(hit?.closest('[data-studio-handle]'))return;const item=hit?.closest('[data-studio-object]')||event.target.closest('[data-studio-object]'),o=session.doc.objects.find(o=>o.id===item?.dataset.studioObject);if(o&&!o.locked&&['text','callout','badge'].includes(o.type))beginText(o.id);else if(o?.type==='image'){setSelection([o.id],{individual:true});void openImageCrop();}});
        viewport.addEventListener('wheel',wheelZoom,{passive:false});
        viewport.addEventListener('dragover',event=>{if(event.dataTransfer?.types.includes('Files'))event.preventDefault();});
        viewport.addEventListener('drop',event=>{if(event.dataTransfer?.files.length){event.preventDefault();message('請先將圖片加入筆記，再開啟編輯。');}});
        const text=el('studio-text-editor');text.addEventListener('input',()=>{const o=session?.doc.objects.find(o=>o.id===session.textEdit?.id);if(o){o.text=text.value;M.fitText(o);positionText();schedule();notePersistence.changed();}});text.addEventListener('compositionstart',()=>{if(session?.textEdit)session.textEdit.composing=true;});text.addEventListener('compositionend',()=>{if(session?.textEdit)session.textEdit.composing=false;});text.addEventListener('blur',()=>finishText());
        const crop=el('studio-crop-preview');crop.addEventListener('pointerdown',cropPointer);crop.addEventListener('pointermove',cropPointer);crop.addEventListener('pointerup',cropPointer);crop.addEventListener('pointercancel',event=>{if(session?.imageCrop)session.imageCrop.drag=null;});
        colorMemory.mount(el('studio-color-memory'),color=>setStyle({color}));
        new ResizeObserver(scheduleViewportResize).observe(viewport);
    }
    async function loadSource(src,signal){
        src=await notePersistence.resolveEditorValue(src);
        if(!/^data:image\//i.test(src||'')){
            if(!/^https?:|^blob:/i.test(src||''))throw Error('圖片網址無效');
            src=await noteExternalImages.resolve(src,{signal});
        }
        const image=new Image();image.decoding='async';image.src=src;await noteImageReady(image);if(signal?.aborted)throw Error('已停止圖片載入');
        if(!image.naturalWidth||!image.naturalHeight)throw Error('圖片尺寸無效');
        const canvas=document.createElement('canvas');canvas.width=canvas.height=1;canvas.getContext('2d').drawImage(image,0,0,1,1);canvas.toDataURL();return {src,image};
    }
    function identity(src,metadata){
        if(metadata?.v!==4)return noteImageStorage.imageIdentity(src,metadata);
        const sources=M.embedded(src),doc=M.validate(metadata.doc,metadata.w,metadata.h);
        for(const[id,a]of Object.entries(doc.assets))if(!sources[id]||a.key!==noteImageStorage.sourceKey(sources[id]))throw Error('圖片素材校驗不符，原圖與標記均已保留');
        const storedKey=noteImageStorage.sourceKey(sources.original);
        return {source:sources.original,sources,doc,key:metadata.storedKey===storedKey&&/^note-image-source:\d+:[a-z0-9]+:[a-z0-9]+$/.test(metadata.sourceKey||'')?metadata.sourceKey:storedKey,plain:false};
    }
    async function open(target,recovered=null){
        if(session||!el('noteModal')?.classList.contains('active'))return;
        const source=target.image?.getAttribute('src')||currentPastedImages[target.gallery];if(!source)return;
        init();resetInlineImageDrag();clearInlineImageSelection();window.getSelection()?.removeAllRanges();
        const root=el('noteImageEditModal'),note=el('noteModal');
        const s=session={id:++sequence,target,source,ready:false,busy:false,doc:null,sources:{},loaded:new Map(),selected:[],tool:'select',undo:[],redo:[],zoom:1,fit:true,resizeFrame:0,gesture:null,pointers:new Map(),abort:new AbortController(),inert:note.inert,overflow:document.body.style.overflow,color:colorMemory.begin(),stroke:3,font:24,dragGuides:[],nodes:new Map(),assetSignature:'',textEdit:null,imageCrop:null};
        s.defaults={color:s.color,stroke:s.stroke,font:s.font,fill:null,opacity:1,dash:'solid',family:'sans',bold:true,weight:600,italic:false,lineHeight:1.4,align:'left'};
        note.inert=true;document.body.style.overflow='hidden';root.hidden=false;root.classList.add('active');root.classList.remove('studio-inspector-open','studio-cropping');for(const node of root.querySelectorAll('.studio-workspace,.studio-commandbar,.studio-stylebar,.studio-textbar,.studio-footer'))node.inert=false;el('studio-discard').hidden=true;el('studio-image-crop-panel').hidden=true;
        el('studio-scene').replaceChildren();el('studio-assets').replaceChildren();el('studio-selection').replaceChildren();el('studio-guides').replaceChildren();message('正在讀取原圖與標記…');notePersistence.refreshStatus();update();root.querySelector('[data-studio-action="cancel"]').focus();
        const timer=setTimeout(()=>s.abort.abort(),20000);
        try{
            let metadata=null;try{metadata=target.image?JSON.parse(target.image.getAttribute(ATTR)||'null'):currentGalleryImageEdits[noteImageStorage.galleryKey(source)];}catch(_){throw Error('圖片編輯資料無法讀取，未修改原圖片');}
            const rawTextDoc=recovered?.studioVersion===4?recovered.doc:metadata?.v===4?metadata.doc:null;s.needsTextMigration=!!recovered?.textLayoutUpgrade||!!rawTextDoc?.objects?.some(o=>o.type==='text'&&o.textLayout!=='manual-lines');
            const originalIdentity=recovered?null:identity(source,metadata);
            const initialSource=recovered?.source||originalIdentity?.source||source;
            const loaded=await loadSource(initialSource,s.abort.signal);if(session!==s)return;
            s.original=loaded.src;s.originalKey=recovered?.sourceKey||originalIdentity?.key||noteImageStorage.sourceKey(loaded.src);s.w=loaded.image.naturalWidth;s.h=loaded.image.naturalHeight;
            s.sources=recovered?.studioVersion===4?{...recovered.images,original:loaded.src}:originalIdentity?.sources?{...originalIdentity.sources}: {original:loaded.src};
            s.doc=M.migrate(recovered?.doc||originalIdentity?.doc,s.w,s.h);
            for(const[id,asset]of Object.entries(s.doc.assets)){
                const data=id==='original'?loaded:await loadSource(s.sources[id],s.abort.signal);if(session!==s)return;
                s.sources[id]=data.src;s.loaded.set(id,data.image);asset.key=noteImageStorage.sourceKey(data.src);
            }
            s.initial=recovered?.initial?JSON.stringify(M.migrate(recovered.initial,s.w,s.h)):JSON.stringify(s.doc);
            // Older drafts carry no asset keys; canonicalize their initial original reference too.
            if(recovered?.initial){const initial=JSON.parse(s.initial);for(const[id,a]of Object.entries(initial.assets))if(s.sources[id])a.key=noteImageStorage.sourceKey(s.sources[id]);s.initial=JSON.stringify(initial);}
            s.ready=true;s.font=Math.round(M.clamp(Math.max(s.w,s.h)/24,18,64));s.stroke=Math.round(M.clamp(Math.max(s.w,s.h)/200,2,12));colorMemory.adopt(s.doc.objects.map(o=>o.color));
            Object.assign(s.defaults,{font:s.font,stroke:s.stroke});
            fit();update();schedule();message('選取物件調整；長按後拖動畫布；滾輪縮放。');
        }catch(error){if(session===s){message('圖片開啟未完成：'+error.message+'。原內容未更動。');update();}}
        finally{clearTimeout(timer);}
    }
    function close(force=false){
        if(!session)return;finishText();const s=session;
        if(!force&&s.ready&&(s.gesture||snapshot()!==s.initial)){el('studio-discard').hidden=false;el('studio-discard').querySelector('button').focus();return;}
        cancelGesture();clearWheel();s.abort.abort();cancelAnimationFrame(s.resizeFrame);s.resizeFrame=0;cancelAnimationFrame(frame);frame=0;session=null;space=false;
        el('noteImageEditModal').hidden=true;el('noteImageEditModal').classList.remove('active');el('studio-text-editor').hidden=true;
        el('noteModal').inert=s.inert;document.body.style.overflow=s.overflow;el('studio-scene').replaceChildren();el('studio-assets').replaceChildren();s.loaded.clear();notePersistence.changed();
        if(s.target.image?.isConnected)selectInlineImage(s.target.image);else el('modal-text').focus({preventScroll:true});
    }
    function frameFor(items=selected()){
        if(!items.length)return null;if(items.length===1)return M.objectCorners(items[0]);return M.corners(M.box(items.flatMap(M.objectCorners)));
    }
    function selectedBox(){const f=frameFor();return f?M.box(f):null;}
    function sceneGeometry(full=session?.tool==='crop'){return M.geometry(session.doc,full);}
    function render(){
        if(frame)cancelAnimationFrame(frame);frame=0;const s=session;if(!s?.ready)return;const d=s.doc,g=sceneGeometry(),scene=el('studio-scene');
        renderViewport(g);
        const assetSignature=Object.keys(d.assets).join('|');if(assetSignature!==s.assetSignature){el('studio-assets').innerHTML=M.assetMarkup(d,s.sources);s.assetSignature=assetSignature;}
        let clip=el('studio-canvas-clip');if(!clip){clip=document.createElementNS(NS,'clipPath');clip.id='studio-canvas-clip';clip.append(document.createElementNS(NS,'rect'));el('studio-assets').append(clip);}const c=s.tool==='crop'?d.bounds:d.crop;for(const[key,value]of Object.entries({x:c.x,y:c.y,width:c.w,height:c.h}))clip.firstElementChild.setAttribute(key,value);scene.setAttribute('clip-path','url(#studio-canvas-clip)');
        let bg=scene.querySelector('[data-studio-background]');if(!bg){bg=document.createElementNS(NS,'rect');bg.dataset.studioBackground='1';scene.prepend(bg);}for(const[key,value]of Object.entries({x:d.bounds.x,y:d.bounds.y,width:d.bounds.w,height:d.bounds.h,fill:d.background||'transparent'}))bg.setAttribute(key,value);
        const wanted=new Set(d.objects.map(o=>o.id));for(const[id,node]of s.nodes)if(!wanted.has(id)){node.remove();s.nodes.delete(id);}
        let previous=bg;
        for(const o of d.objects){
            let node=s.nodes.get(o.id);if(!node){node=document.createElementNS(NS,'g');node.dataset.studioObject=o.id;s.nodes.set(o.id,node);}
            const content={...o,matrix:null,visible:null,locked:null,name:null};const signature=JSON.stringify(content);
            if(node._signature!==signature){node.innerHTML=`<rect width="${o.w}" height="${o.h}" fill="transparent" pointer-events="all"/>`+M.objectMarkup(o,d);node._signature=signature;}
            node.setAttribute('transform',`matrix(${o.matrix.join(' ')})`);node.setAttribute('opacity',o.opacity);node.setAttribute('visibility',o.visible&&s.textEdit?.id!==o.id?'visible':'hidden');node.style.cursor=o.locked?'default':s.tool==='select'?'move':'inherit';
            if(previous.nextElementSibling!==node)previous.after(node);previous=node;
        }
        renderSelection(g);positionText();
    }
    function renderSelection(g){
        const s=session,overlay=el('studio-selection'),guides=el('studio-guides');let markup='';overlay.dataset.selectedIds=JSON.stringify(s.selected);
        if(s.tool==='crop'){
            const c=M.corners(s.doc.crop).map(p=>M.transform(p,g.m));markup=`<path d="M0 0H${g.w}V${g.h}H0Z M${c.map(p=>p.x+' '+p.y).join('L')}Z" fill="#0f172a77" fill-rule="evenodd"/><polygon points="${c.map(p=>p.x+','+p.y)}" fill="none" stroke="#ffffff" stroke-width="${2/s.zoom}"/>`;
        }else if(s.gesture?.mode==='marquee'){
            const b=M.box([s.gesture.startDisplay,s.gesture.currentDisplay||s.gesture.startDisplay]);markup=`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#2563eb18" stroke="#2563eb" stroke-width="${1.5/s.zoom}"/>`;
        }else if(s.tool==='select'){
            const f=frameFor()?.map(p=>M.transform(p,g.m));if(f){
                const movable=editable().length===selected().length;
                markup=`<polygon points="${f.map(p=>p.x+','+p.y)}" fill="none" stroke="${movable?'#7c3aed':'#64748b'}" stroke-width="${1.5/s.zoom}"/>`;
                if(movable){
                    const handles=[];for(let i=0;i<4;i++){handles.push({p:f[i],corner:i});handles.push({p:{x:(f[i].x+f[(i+1)%4].x)/2,y:(f[i].y+f[(i+1)%4].y)/2},edge:i});}
                    const size=10/s.zoom;markup+=handles.map(h=>`<rect data-studio-handle="resize" ${h.corner!=null?'data-corner="'+h.corner+'"':'data-edge="'+h.edge+'"'} x="${h.p.x-size/2}" y="${h.p.y-size/2}" width="${size}" height="${size}" rx="${2/s.zoom}" fill="#fff" stroke="#7c3aed" stroke-width="${1.5/s.zoom}"/>`).join('');
                    const top={x:(f[0].x+f[1].x)/2,y:(f[0].y+f[1].y)/2},center={x:(f[0].x+f[2].x)/2,y:(f[0].y+f[2].y)/2},length=Math.hypot(top.x-center.x,top.y-center.y)||1,turn={x:top.x+(top.x-center.x)/length*28/s.zoom,y:top.y+(top.y-center.y)/length*28/s.zoom};
                    markup+=`<path d="M${top.x} ${top.y}L${turn.x} ${turn.y}" stroke="#7c3aed" stroke-width="${1/s.zoom}"/><circle data-studio-handle="rotate" cx="${turn.x}" cy="${turn.y}" r="${8/s.zoom}" fill="#fff" stroke="#7c3aed" stroke-width="${1.5/s.zoom}"/>`;
                }
            }
        }
        if(overlay._markup!==markup){overlay.innerHTML=markup;overlay._markup=markup;}
        const guideMarkup=s.dragGuides.map(line=>`<line x1="${line[0]}" y1="${line[1]}" x2="${line[2]}" y2="${line[3]}" stroke="#db2777" stroke-dasharray="${4/s.zoom} ${3/s.zoom}" stroke-width="${1/s.zoom}"/>`).join('');
        if(guides._markup!==guideMarkup){guides.innerHTML=guideMarkup;guides._markup=guideMarkup;}
    }
    function schedule(){if(!frame)frame=requestAnimationFrame(render);}
    function scheduleViewportResize(){
        const s=session;if(!s?.ready||s.resizeFrame)return;
        // ResizeObserver only schedules work; writing layout inside its callback
        // can make scrollbar changes trigger another resize in the same frame.
        s.resizeFrame=requestAnimationFrame(()=>{
            s.resizeFrame=0;if(session!==s||!s.ready)return;
            if(s.fit)fit();else schedule();
        });
    }
    // View changes do not serialize every stroke or rebuild any object markup.
    function renderViewport(g=sceneGeometry()){
        const s=session,svg=el('studio-artboard'),surface=el('studio-surface');
        svg.setAttribute('viewBox',`0 0 ${g.w} ${g.h}`);
        svg.style.width=surface.style.width=g.w*s.zoom+'px';
        svg.style.height=surface.style.height=g.h*s.zoom+'px';
        el('studio-scene').setAttribute('transform',`matrix(${g.m.join(' ')})`);
    }
    function fit(){
        if(!session?.ready)return;
        const g=sceneGeometry(),v=el('studio-viewport');if(!v.clientWidth||!v.clientHeight)return;
        // Use the actual space around the image. The previous 64px allowance
        // was smaller than its 48px + 48px padding, so scrollbars oscillated.
        const space=getComputedStyle(v.querySelector('.studio-space'));
        const inset=(a,b)=>(parseFloat(space[a])||0)+(parseFloat(space[b])||0);
        const width=Math.max(1,v.clientWidth-inset('paddingLeft','paddingRight')-2),height=Math.max(1,v.clientHeight-inset('paddingTop','paddingBottom')-2);
        session.zoom=Math.max(.01,Math.min(width/g.w,height/g.h,1));session.fit=true;render();update();
    }
    function zoomAt(factor,x,y){
        const s=session;if(!s?.ready)return;const v=el('studio-viewport'),vr=v.getBoundingClientRect(),r=el('studio-artboard').getBoundingClientRect();x=x??vr.left+vr.width/2;y=y??vr.top+vr.height/2;
        const p={x:(x-r.left)/s.zoom,y:(y-r.top)/s.zoom};s.zoom=M.clamp(s.zoom*factor,.02,8);s.fit=false;renderViewport();const next=el('studio-artboard').getBoundingClientRect();v.scrollLeft+=next.left+p.x*s.zoom-x;v.scrollTop+=next.top+p.y*s.zoom-y;
        renderSelection(sceneGeometry());positionText();el('studio-zoom-value').textContent=Math.round(s.zoom*100)+'%';
    }
    function clearWheel(){const s=session;if(!s)return;cancelAnimationFrame(s.wheelFrame);s.wheelFrame=0;s.wheel=null;}
    function flushWheel(){const s=session,zoom=s?.wheel;clearWheel();if(zoom)zoomAt(Math.exp(zoom.delta),zoom.x,zoom.y);}
    function wheelZoom(event){
        const s=session;if(!s?.ready||s.busy||s.imageCrop||inputTarget(event.target))return;
        event.preventDefault();clearPendingPress();if(s.gesture||s.pinch)return;
        const unit=event.deltaMode===1?16:event.deltaMode===2?el('studio-viewport').clientHeight:1;
        const delta=M.clamp(-event.deltaY*unit*.0018,-.55,.55);
        s.wheel={delta:M.clamp((s.wheel?.delta||0)+delta,-2,2),x:event.clientX,y:event.clientY};
        if(!s.wheelFrame)s.wheelFrame=requestAnimationFrame(flushWheel);
    }
    function positionText(){
        const s=session;if(!s?.textEdit)return;const o=s.doc.objects.find(o=>o.id===s.textEdit.id);if(!o)return;
        const input=el('studio-text-editor'),matrix=M.mul(sceneGeometry().m,o.matrix);
        Object.assign(input.style,{width:o.w+'px',height:o.h+'px',font:M.font(o),lineHeight:o.lineHeight,textAlign:o.align,color:o.color,backgroundColor:o.fill||'#ffffffdd',transform:`matrix(${matrix.map((v,i)=>i<4?v*s.zoom:v*s.zoom).join(',')})`});
    }
    function value(id,next){const node=el(id);if(node&&document.activeElement!==node)node.value=next;}
    function update(){
        const s=session;if(!s)return;const ready=s.ready&&!s.busy,items=selected(),o=items.length===1?items[0]:null,locked=items.some(o=>o.locked),style=o||s.defaults;
        el('noteImageEditModal').querySelectorAll('button').forEach(button=>button.disabled=!ready&&!['cancel','discard','continue','fullscreen','inspector'].includes(button.dataset.studioAction));
        el('studio-inspector').querySelectorAll('input,select').forEach(node=>node.disabled=!ready||locked&&!!node.closest('#studio-object-properties'));
        for(const action of ['duplicate','group','ungroup','delete','front','back','up','down','align-left','align-center','align-right','align-top','align-middle','align-bottom','distribute-x','distribute-y','flip-x','flip-y','image-crop','image-reset','edit-text']){
            const min=action==='group'?2:action.startsWith('distribute')?3:1;
            el('noteImageEditModal').querySelectorAll('[data-studio-action="'+action+'"]').forEach(button=>button.disabled=!ready||(action.startsWith('distribute')?units(items).length:items.length)<min||locked||action==='ungroup'&&!items.some(o=>o.groupId));
        }
        el('noteImageEditModal').querySelector('[data-studio-action="undo"]').disabled=!ready||!s.undo.length;el('noteImageEditModal').querySelector('[data-studio-action="redo"]').disabled=!ready||!s.redo.length;
        el('noteImageEditModal').querySelectorAll('[data-studio-tool]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.studioTool===s.tool)));
        el('studio-zoom-value').textContent=Math.round(s.zoom*100)+'%';
        const drawing=!['select','hand','crop'].includes(s.tool);el('studio-object-properties').hidden=!items.length&&!drawing;
        const textContext=items.length?items.every(o=>['text','callout','badge'].includes(o.type)):s.tool==='text';
        el('studio-textbar').hidden=false;el('studio-textbar').querySelectorAll('input,select,[data-studio-action^="font-"]').forEach(node=>node.disabled=!ready||locked||!textContext);el('studio-edit-text').textContent=s.textEdit?'完成輸入':'編輯文字';el('studio-edit-text').disabled=!ready||locked||!o||!textContext;el('studio-textbar').querySelector('small').textContent=textContext?'只在 Enter 換行':'選取文字以調整';
        el('studio-stroke-label').hidden=false;el('studio-dash-label').hidden=false;el('studio-stroke').disabled=!ready||locked||textContext;el('studio-dash').disabled=!ready||locked||textContext;
        el('studio-property-title').textContent=items.length>1?'已選 '+items.length+' 個物件':o?(o.name||names[o.type]):drawing?'工具樣式':'畫布設定';
        el('studio-selection-help').textContent=locked?'已鎖定；在進階調整按「解鎖舊物件」。':items.length>1?'可群組、對齊或一起調整透明度。':o?.type==='text'?'雙擊或按 Enter 編輯；邊緣把手調框大小，角落調整字級。':drawing?'這些設定會用於接下來建立的物件。':'拖曳選取，Shift 加選；Alt 可單獨選取群組內物件。';
        el('studio-name').closest('label').hidden=!o;el('studio-x').closest('.studio-property-grid').hidden=!items.length;
        el('studio-canvas-properties').hidden=!!items.length&&s.tool!=='crop';el('studio-vector-properties').hidden=o?.type==='image'||items.length>1&&items.every(o=>o.type==='image');
        el('studio-text-properties').hidden=!(o&&['text','callout','badge'].includes(o.type)||!items.length&&['text','callout','badge'].includes(s.tool));
        el('studio-image-properties').hidden=o?.type!=='image';
        const b=selectedBox();if(b){value('studio-x',Math.round(o?o.matrix[4]:b.x));value('studio-y',Math.round(o?o.matrix[5]:b.y));value('studio-w',Math.round(o?o.w*Math.hypot(o.matrix[0],o.matrix[1]):b.w));value('studio-h',Math.round(o?o.h*Math.hypot(o.matrix[2],o.matrix[3]):b.h));value('studio-angle',o?Math.round(Math.atan2(o.matrix[1],o.matrix[0])*180/Math.PI):0);}
        value('studio-name',o?.name||'');value('studio-opacity',Math.round(style.opacity*100));value('studio-color',style.color);value('studio-stroke',style.stroke);value('studio-fill',style.fill||'#ffffff');el('studio-no-fill').checked=!style.fill;
        value('studio-dash',style.dash);value('studio-text-size',style.font);value('studio-text-weight',String(M.weight(style)));value('studio-family',style.family);value('studio-line-height',style.lineHeight);value('studio-text-align',style.align);el('studio-bold').checked=M.weight(style)>=600;el('studio-italic').checked=!!style.italic;
        for(const key of ['brightness','contrast','saturation']){value('studio-'+key,o?.[key]??100);el('studio-'+key+'-value').textContent=o?.[key]??100;}
        if(s.ready){value('studio-canvas-angle',s.doc.angle);value('studio-background',s.doc.background||'#ffffff');el('studio-transparent').checked=!s.doc.background;
            value('studio-padding-left',Math.max(0,-s.doc.bounds.x));value('studio-padding-top',Math.max(0,-s.doc.bounds.y));value('studio-padding-right',Math.max(0,s.doc.bounds.x+s.doc.bounds.w-s.w));value('studio-padding-bottom',Math.max(0,s.doc.bounds.y+s.doc.bounds.h-s.h));}
        colorMemory.render(style.color,ready);
        for(const button of el('noteImageEditModal').querySelectorAll('[data-studio-color]')){button.disabled=!ready||locked;button.setAttribute('aria-pressed',String(button.dataset.studioColor===style.color));}
        for(const node of el('noteImageEditModal').querySelectorAll('.studio-stylebar input,.studio-stylebar select'))node.disabled=!ready||locked||textContext&&['studio-stroke','studio-dash'].includes(node.id);
        el('noteImageEditModal').querySelector('[data-studio-action="multi"]').setAttribute('aria-pressed',String(!!s.multi));
        for(const [name,key,test] of [['unlock-all','locked',true],['show-all','visible',false]]){const button=el('noteImageEditModal').querySelector('[data-studio-action="'+name+'"]');if(button)button.hidden=!s.doc?.objects.some(o=>o[key]===test);}
        el('studio-artboard').style.cursor=space||s.tool==='hand'?'grab':s.tool==='select'?'default':'crosshair';
    }
    /* 連續繪製 (continuous drawing) setting, remembered on this device; on by default. */
    function studioContinuous(){try{return localStorage.getItem('nd-studio-continuous')!=='0';}catch(_){return true;}}
    function setStudioContinuous(on){try{localStorage.setItem('nd-studio-continuous',on?'1':'0');}catch(_){}const b=document.querySelector('[data-studio-continuous]');if(b)b.setAttribute('aria-pressed',String(on));}
    document.addEventListener('click',event=>{const b=event.target.closest?.('[data-studio-continuous]');if(!b)return;setStudioContinuous(!studioContinuous());message(studioContinuous()?'連續繪製：開啟。畫完方框等形狀會留在同一個工具，按 Esc 或 V 回到選取。':'連續繪製：關閉。畫完一個形狀就回到選取。');});
    /* 直線／箭頭／圓形共用一個按鈕：選了哪個，按鈕就換成哪個（下次也記得）。 */
    function toggleShapeMenu(open){
        const menu=el('noteImageEditModal').querySelector('.studio-shape-menu'),more=el('noteImageEditModal').querySelector('[data-studio-shape-more]');if(!menu)return;
        const show=open??menu.hidden;menu.hidden=!show;more?.setAttribute('aria-expanded',String(show));
        if(show){   // fixed position, so the scrolling tool column cannot cut the menu off
            const r=menu.parentElement.getBoundingClientRect(),w=menu.offsetWidth,h=menu.offsetHeight;
            const side=r.right+6+w<=innerWidth;
            menu.style.left=(side?r.right+6:Math.max(6,Math.min(r.left,innerWidth-w-6)))+'px';
            menu.style.top=(side?Math.min(r.top,innerHeight-h-6):Math.min(r.bottom+4,innerHeight-h-6))+'px';
        }
    }
    function showShape(tool){
        if(!noteStudioUI.SHAPES.includes(tool))return;
        const main=el('noteImageEditModal').querySelector('[data-studio-shape-main]');if(!main)return;
        const [,icon,label]=noteStudioUI.shapeInfo(tool);
        main.dataset.studioTool=tool;main.title=label+'（W／S 上下切換工具）';main.querySelector('b').textContent=icon;main.querySelector('span').textContent=label;
        try{localStorage.setItem('nd-studio-shape',tool);}catch(_){}
    }
    function stepTool(delta){
        const s=session;if(!s?.ready||s.busy)return;
        const buttons=[...el('noteImageEditModal').querySelectorAll('.studio-tools [data-studio-tool]')].filter(b=>!b.disabled&&b.getClientRects().length);
        if(!buttons.length)return;
        const at=buttons.findIndex(b=>b.dataset.studioTool===s.tool);
        const next=buttons[((at<0?0:at+delta)%buttons.length+buttons.length)%buttons.length];
        setTool(next.dataset.studioTool);
        next.scrollIntoView({block:'nearest',inline:'nearest'});
    }
    function setTool(tool){if(!session?.ready||session.busy)return;if(tool!=='eraser'&&el('studio-eraser-cursor'))el('studio-eraser-cursor').hidden=true;el('studio-viewport')?.classList.toggle('studio-erasing',tool==='eraser');showShape(tool);finishText();cancelGesture();session.tool=tool;session.selected=[];update();if(tool==='crop')fit();else schedule();message(({select:'拖曳空白處移動畫面；拖曳標記可移動它；Ctrl+拖曳框選；Shift 多選，Alt 選群組內物件。',hand:'拖曳移動畫布；滾輪縮放。',crop:'拖曳選取裁切範圍，設定比例後按「完成裁切」。',text:'點畫布新增文字，雙擊已有文字編輯。',eraser:'拖曳擦掉畫筆的筆跡（只擦畫筆，圖片和其他標記不會被擦到）；滾輪放大可以擦得更細。'})[tool]||'在畫布上拖曳新增'+(names[tool]||'標記')+'；W／S 換工具，Esc 回到選取。');}
    function setStyle(values){
        const s=session;if(!s?.ready||s.busy)return;const items=editable();
        if(Object.hasOwn(values,'bold'))values={...values,weight:values.bold?700:400};if(Object.hasOwn(values,'weight'))values={...values,bold:values.weight>=600};
        if(values.color){s.color=values.color;colorMemory.remember(values.color,selected().map(o=>o.color));}if(values.stroke)s.stroke=values.stroke;if(values.font)s.font=values.font;
        for(const[key,value]of Object.entries(values))if(Object.hasOwn(s.defaults,key))s.defaults[key]=value;
        if(items.length)change(()=>{for(const o of editable()){Object.assign(o,values);M.fitText(o);}});else update();
    }
    function propertyChange(event){
        const s=session;if(!s?.ready||s.busy)return;const id=event.target.id,v=event.target.value,items=selected(),o=items.length===1?items[0]:null;
        if(id==='studio-image-ratio'){if(id==='studio-image-ratio')resetCropRatio();return;}
        if(id==='studio-snap')return;
        if(id==='studio-background'||id==='studio-transparent'){change(()=>s.doc.background=el('studio-transparent').checked?null:el('studio-background').value);return;}
        if(id==='studio-canvas-angle'){change(()=>s.doc.angle=M.clamp(v,-36000,36000));fit();return;}
        if(id==='studio-crop-ratio'){if(s.tool==='crop')change(()=>s.doc.crop=ratioRect(s.doc.crop,Number(v),s.doc.bounds));return;}
        if(items.some(o=>o.locked))return;
        if(id==='studio-text-size'){setStyle({font:M.clamp(v,8,500)});return;}
        if(id==='studio-text-weight'){setStyle({weight:M.clamp(v,100,900)});return;}
        const mapping={'studio-color':['color',M.color(v)],'studio-stroke':['stroke',M.clamp(v,.1,200)],'studio-fill':['fill',M.color(v)],'studio-no-fill':['fill',event.target.checked?null:el('studio-fill').value],'studio-opacity':['opacity',M.clamp(v,0,100)/100],'studio-name':['name',v.slice(0,80)],'studio-dash':['dash',v],'studio-family':['family',v],'studio-line-height':['lineHeight',M.clamp(v,.8,3)],'studio-text-align':['align',v],'studio-bold':['bold',event.target.checked],'studio-italic':['italic',event.target.checked]};
        if(mapping[id]){const[key,value]=mapping[id];setStyle({[key]:value});return;}
        for(const key of ['brightness','contrast','saturation'])if(id==='studio-'+key){setStyle({[key]:M.clamp(v,0,200)});return;}
        if(id==='studio-angle'&&o){change(()=>{const current=Math.atan2(o.matrix[1],o.matrix[0])*180/Math.PI,center=M.transform({x:o.w/2,y:o.h/2},o.matrix);o.matrix=M.mul(M.around(M.rotate(M.clamp(v,-36000,36000)-current),center),o.matrix);});return;}
        if(['studio-x','studio-y','studio-w','studio-h'].includes(id)&&items.length){
            change(()=>{const b=selectedBox();if(id==='studio-x'||id==='studio-y'){const key=id.endsWith('x')?'x':'y',current=o?o.matrix[key==='x'?4:5]:b[key],delta=M.clamp(v,-100000,100000)-current;applyTransform(M.translate(key==='x'?delta:0,key==='y'?delta:0));}
                else if(o){const x=id==='studio-w',scale=Math.hypot(...(x?o.matrix.slice(0,2):o.matrix.slice(2,4))),size=(x?o.w:o.h)*scale,factor=M.clamp(v,1,50000)/size;if(o.type==='text'){o[x?'w':'h']=M.clamp(v,1,50000)/scale;o.manualSize=true;M.fitText(o);}else o.matrix=M.mul(o.matrix,[x?factor:1,0,0,x?1:factor,0,0]);}
                else {const x=id==='studio-w',factor=M.clamp(v,1,50000)/(x?b.w:b.h);applyTransform(M.around([x?factor:1,0,0,x?1:factor,0,0],{x:b.x,y:b.y}));}});return;
        }
    }
    function applyTransform(matrix,originals=null){const items=editable();for(const o of items){const original=originals?.find(item=>item.id===o.id)||o;o.matrix=M.mul(matrix,original.matrix);}}
    function beginText(id,before=null){
        const s=session;if(!s?.ready||s.busy)return;finishText();cancelGesture();const o=s.doc.objects.find(o=>o.id===id);if(!o||o.locked||!['text','badge','callout'].includes(o.type))return;
        s.tool='select';setSelection([id],{individual:true});s.textEdit={id,before:before||snapshot(),composing:false};const input=el('studio-text-editor');input.value=o.text;input.maxLength=o.type==='badge'?12:4000;input.hidden=false;update();positionText();render();input.focus({preventScroll:true});input.select();message('直接編輯文字；Enter 換行，按「完成輸入」或 Ctrl／⌘ + Enter 完成。');
    }
    function finishText(cancel=false){
        const s=session,e=s?.textEdit;if(!e)return;s.textEdit=null;const o=s.doc.objects.find(o=>o.id===e.id);
        if(cancel)s.doc=JSON.parse(e.before);else if(o){o.text=el('studio-text-editor').value.replace(/\r/g,'').slice(0,o.type==='badge'?12:4000);if(!o.text.trim()){s.doc.objects=s.doc.objects.filter(item=>item.id!==o.id);s.selected=[];}else M.fitText(o);}
        el('studio-text-editor').hidden=true;if(cancel){update();schedule();}else commit(e.before);
    }
    function duplicate(objects=editable(),offset=18){
        const s=session,newIds=[],groups=new Map();
        if(objects.length+s.doc.objects.length>1000){message('這張圖片已達 1000 個物件，請先整理標記。');return;}
        for(const item of objects){const o=M.copy(item);o.id=M.uid();o.locked=false;o.matrix=M.mul(M.translate(offset,offset),o.matrix);if(o.groupId){if(!groups.has(o.groupId))groups.set(o.groupId,M.uid());o.groupId=groups.get(o.groupId);}s.doc.objects.push(o);newIds.push(o.id);}s.selected=newIds;
    }
    function arrange(name){
        const s=session,items=editable();if(!items.length||items.length!==selected().length)return;
        if(['front','back','up','down'].includes(name)){
            change(()=>{const chosen=new Set(items.map(o=>o.id)),all=s.doc.objects;
                if(name==='front'||name==='back'){const rest=all.filter(o=>!chosen.has(o.id));s.doc.objects=name==='front'?[...rest,...items]:[...items,...rest];}
                else if(name==='up'){for(let i=all.length-2;i>=0;i--)if(chosen.has(all[i].id)&&!chosen.has(all[i+1].id))[all[i],all[i+1]]=[all[i+1],all[i]];}
                else for(let i=1;i<all.length;i++)if(chosen.has(all[i].id)&&!chosen.has(all[i-1].id))[all[i],all[i-1]]=[all[i-1],all[i]];
            });return;
        }
        const parts=units(items),union=parts.length>1?M.box(items.flatMap(M.objectCorners)):s.doc.crop;
        if(name.startsWith('align-'))change(()=>{for(const part of parts){const b=part.bounds;let dx=0,dy=0;if(name==='align-left')dx=union.x-b.x;if(name==='align-center')dx=union.x+union.w/2-b.x-b.w/2;if(name==='align-right')dx=union.x+union.w-b.x-b.w;if(name==='align-top')dy=union.y-b.y;if(name==='align-middle')dy=union.y+union.h/2-b.y-b.h/2;if(name==='align-bottom')dy=union.y+union.h-b.y-b.h;for(const o of part.objects)o.matrix=M.mul(M.translate(dx,dy),o.matrix);}});
        if(name.startsWith('distribute')&&parts.length>=3)change(()=>{const x=name==='distribute-x',key=x?'x':'y',size=x?'w':'h',sorted=[...parts].sort((a,b)=>a.bounds[key]-b.bounds[key]),gap=(union[size]-sorted.reduce((n,part)=>n+part.bounds[size],0))/(sorted.length-1);let position=union[key];for(const part of sorted){const b=part.bounds,delta=position-b[key];for(const o of part.objects)o.matrix=M.mul(M.translate(x?delta:0,x?0:delta),o.matrix);position+=b[size]+gap;}});
    }
    async function action(name){
        const s=session;if(!s)return;
        if(name==='cancel')return close();if(name==='discard')return close(true);if(name==='continue'){el('studio-discard').hidden=true;return el('studio-artboard').focus();}
        if(name==='fullscreen'){const root=el('noteImageEditModal'),on=root.classList.toggle('studio-fullscreen');root.querySelector('[data-studio-action="fullscreen"]').setAttribute('aria-pressed',String(on));if(s.ready)fit();return;}
        if(name==='inspector'){const on=el('noteImageEditModal').classList.toggle('studio-inspector-open');el('noteImageEditModal').querySelector('.studio-commandbar [data-studio-action="inspector"]').setAttribute('aria-pressed',String(on));if(!on)el('noteImageEditModal').querySelector('.studio-commandbar [data-studio-action="inspector"]').focus({preventScroll:true});if(s.ready&&s.fit)scheduleViewportResize();return;}
        if(name==='multi'){s.multi=!s.multi;update();message(s.multi?'多選已開啟：逐一點選物件即可加選／取消。':'多選已關閉。');return;}
        if(name==='edit-text'){if(s.textEdit){finishText();el('studio-artboard').focus({preventScroll:true});}else beginText(selected()[0]?.id);return;}
        if(!s.ready||s.busy)return;finishText();if(!name.startsWith('crop-'))cancelGesture();
        if(name==='next-object'){const objects=s.doc.objects.filter(o=>o.visible);if(objects.length){s.tool='select';const index=objects.findIndex(o=>o.id===s.selected.at(-1)),o=objects[(index+1)%objects.length];setSelection([o.id],{individual:true});message('已選取：'+(o.name||names[o.type])+(o.locked?'（已鎖定）':''));}return;}
        if(name==='apply')return apply();if(name==='png'||name==='jpg')return exportImage(name);
        if(name==='font-up'||name==='font-down')return setStyle({font:M.clamp((selected()[0]||s.defaults).font+(name==='font-up'?2:-2),8,500)});
        if(name==='fit'){clearWheel();return fit();}if(name==='zoom-in'||name==='zoom-out')return zoomAt(name==='zoom-in'?1.25:.8);
        
        if(name==='image-crop')return openImageCrop();if(name==='crop-cancel'){closeImageCrop();return;}
        if(name==='crop-reset'){if(s.imageCrop){const a=s.doc.assets[s.imageCrop.assetId];s.imageCrop.rect={x:0,y:0,w:a.w,h:a.h};drawImageCrop();}return;}
        if(name==='crop-apply'){if(s.imageCrop){const crop=s.imageCrop,o=s.doc.objects.find(o=>o.id===crop.id);closeImageCrop();change(()=>{o.crop={...crop.rect};o.h=o.w*o.crop.h/o.crop.w;});}return;}
        if(name==='undo'||name==='redo'){
            const from=name==='undo'?s.undo:s.redo,to=name==='undo'?s.redo:s.undo;if(from.length){to.push(snapshot());s.doc=JSON.parse(from.pop());s.selected=[];s.assetSignature='';notePersistence.changed();update();if(s.fit)fit();else schedule();}return;
        }
        if(name==='unlock-all')return change(()=>s.doc.objects.forEach(o=>o.locked=false));
        if(name==='show-all')return change(()=>s.doc.objects.forEach(o=>o.visible=true));
        if(name==='duplicate')return change(()=>duplicate());
        if(name==='delete')return change(()=>{const ids=new Set(editable().map(o=>o.id));s.doc.objects=s.doc.objects.filter(o=>!ids.has(o.id));s.selected=[];});
        if(name==='group'&&editable().length>1)return change(()=>{const id=M.uid();for(const o of editable())o.groupId=id;});
        if(name==='ungroup')return change(()=>editable().forEach(o=>delete o.groupId));
        if(name==='flip-x'||name==='flip-y')return change(()=>editable().forEach(o=>o.matrix=M.mul(o.matrix,name==='flip-x'?[-1,0,0,1,o.w,0]:[1,0,0,-1,0,o.h])));
        if(name==='image-reset')return change(()=>editable().filter(o=>o.type==='image').forEach(o=>{const a=s.doc.assets[o.assetId];Object.assign(o,{brightness:100,contrast:100,saturation:100,opacity:1,crop:{x:0,y:0,w:a.w,h:a.h}});o.h=o.w*a.h/a.w;}));
        if(name==='reset'){if(!confirm('要還原整張原圖嗎？這次操作可用復原返回。'))return;change(()=>{s.doc=M.blank(s.w,s.h);s.doc.assets.original.key=noteImageStorage.sourceKey(s.original);s.selected=[];s.assetSignature='';});fit();return;}
        if(['canvas-left','canvas-right','canvas-flip-x','canvas-flip-y','uncrop','padding'].includes(name)){
            change(()=>{if(name==='canvas-left')s.doc.angle-=90;if(name==='canvas-right')s.doc.angle+=90;if(name==='canvas-flip-x')s.doc.flipX=!s.doc.flipX;if(name==='canvas-flip-y')s.doc.flipY=!s.doc.flipY;
                if(name==='uncrop')s.doc.crop={...s.doc.bounds};if(name==='padding'){const p=Object.fromEntries(['left','right','top','bottom'].map(key=>[key,M.clamp(el('studio-padding-'+key).value,0,10000)]));s.doc.bounds={x:-p.left,y:-p.top,w:s.w+p.left+p.right,h:s.h+p.top+p.bottom};s.doc.crop={...s.doc.bounds};}});fit();return;
        }
        if(name==='finish-crop'){setTool('select');fit();return;}
        arrange(name);
    }
    function eventPoint(event){const r=el('studio-artboard').getBoundingClientRect(),g=sceneGeometry(),display={x:(event.clientX-r.left)/session.zoom,y:(event.clientY-r.top)/session.zoom};return {display,world:M.inverse(display,g.m)};}
    function overlaps(a,b){for(const poly of [a,b])for(let i=0;i<poly.length;i++){const p=poly[i],q=poly[(i+1)%poly.length],axis={x:q.y-p.y,y:p.x-q.x},ap=a.map(p=>p.x*axis.x+p.y*axis.y),bp=b.map(p=>p.x*axis.x+p.y*axis.y);if(Math.max(...ap)<Math.min(...bp)||Math.max(...bp)<Math.min(...ap))return false;}return true;}
    function clearPendingPress(){
        const s=session,pending=s?.pendingPress;if(!pending)return;
        clearTimeout(pending.timer);s.pendingPress=null;
        const viewport=el('studio-viewport');if(viewport.hasPointerCapture(pending.event.pointerId))viewport.releasePointerCapture(pending.event.pointerId);
    }
    function pointerDown(event){
        const s=session;if(!s?.ready||s.busy||s.imageCrop||inputTarget(event.target)||![0,1].includes(event.button))return;
        flushWheel();clearPendingPress();
        // Touch keeps immediate drawing/pinch. Mouse starts drawing as soon as it moves;
        // holding still switches to pan without creating an annotation or undo entry.
        if(event.pointerType!=='mouse'||event.button===1||space||s.tool==='hand'||event.target.closest('[data-studio-handle]'))return beginPointer(event);
        event.preventDefault();finishText();el('studio-artboard').focus({preventScroll:true});
        const pending=s.pendingPress={event,timer:0};el('studio-viewport').setPointerCapture(event.pointerId);
        pending.timer=setTimeout(()=>{
            if(session!==s||s.pendingPress!==pending)return;s.pendingPress=null;
            const viewport=el('studio-viewport');s.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
            s.gesture={id:event.pointerId,mode:'pan',startClient:{x:event.clientX,y:event.clientY},scroll:{x:viewport.scrollLeft,y:viewport.scrollTop}};
            viewport.classList.add('is-panning');message('拖曳移動畫布；放開後繼續使用原工具。');
        },420);
    }
    function beginPointer(event){
        const s=session;if(!s?.ready||s.busy||s.imageCrop||event.target===el('studio-text-editor')||![0,1].includes(event.button))return;
        event.preventDefault();el('studio-artboard').focus({preventScroll:true});finishText();s.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
        const viewport=el('studio-viewport');
        if(event.pointerType==='touch'&&s.pointers.size===2){cancelGesture();const values=[...s.pointers.values()];s.pinch={distance:Math.hypot(values[1].x-values[0].x,values[1].y-values[0].y),center:{x:(values[0].x+values[1].x)/2,y:(values[0].y+values[1].y)/2}};for(const id of s.pointers.keys())viewport.setPointerCapture(id);return;}
        if(s.pointers.size>1)return;
        const point=eventPoint(event),before=snapshot(),g={id:event.pointerId,before,start:point.world,startDisplay:point.display,startClient:{x:event.clientX,y:event.clientY},previous:[...s.selected],originals:[],frame:null};
        const handle=event.target.closest('[data-studio-handle]');
        if(space||s.tool==='hand'||event.button===1){g.mode='pan';g.scroll={x:viewport.scrollLeft,y:viewport.scrollTop};}
        else if(handle&&editable().length===selected().length){g.mode=handle.dataset.studioHandle;g.corner=handle.hasAttribute('data-corner')?Number(handle.dataset.corner):null;g.edge=handle.hasAttribute('data-edge')?Number(handle.dataset.edge):null;g.frame=frameFor();g.originals=M.copy(editable());g.center={x:(g.frame[0].x+g.frame[2].x)/2,y:(g.frame[0].y+g.frame[2].y)/2};g.angle=Math.atan2(point.world.y-g.center.y,point.world.x-g.center.x);}
        else if(s.tool==='select'){
            const id=event.target.closest('[data-studio-object]')?.dataset.studioObject,o=s.doc.objects.find(o=>o.id===id);
            if(o&&!o.locked){
                if(!s.selected.includes(id)||event.shiftKey||event.altKey||s.multi)setSelection(event.shiftKey||s.multi?s.selected.includes(id)?s.selected.filter(key=>key!==id):[...s.selected,id]:[id],{individual:event.altKey});
                if(event.altKey&&editable().length){duplicate();update();}
                if(!editable().length||editable().length!==selected().length)return;
                g.mode='move';g.originals=M.copy(editable());g.frame=frameFor();g.box=M.box(g.originals.flatMap(M.objectCorners));g.snapTargets=[s.doc.crop,...s.doc.objects.filter(o=>o.visible&&!s.selected.includes(o.id)).map(M.bounds)];
            }else if(event.ctrlKey||event.metaKey||event.shiftKey){g.mode='marquee';g.clickId=o?.id||null;g.additive=event.shiftKey;if(!event.shiftKey)setSelection(o?[o.id]:[]);}
            // 按住左鍵拖曳照片的空白處（或鎖定的底圖）＝移動畫面；框選改成 Ctrl+拖曳。只點一下照樣選取／取消選取。
            else{setSelection(o?[o.id]:[]);g.mode='pan';g.clickId=o?.id||null;g.scroll={x:viewport.scrollLeft,y:viewport.scrollTop};}
        }else if(s.tool==='eraser'){g.mode='erase';g.last=point.world;eraseAt(point.world);}
        else if(s.tool==='crop'){g.mode='crop';}
        else if(s.tool==='text'){
            const hit=event.target.closest('[data-studio-object]'),existing=s.doc.objects.find(o=>o.id===hit?.dataset.studioObject);if(existing?.type==='text'&&!existing.locked){beginText(existing.id);return;}
            if(s.doc.objects.length>=1000){message('這張圖片已達 1000 個物件，請先整理標記。');return;}
            const o=M.fitText(M.object('text',point.world.x,point.world.y,220,80,{...toolStyle('text'),text:'輸入文字'}));
            s.doc.objects.push(o);s.tool='select';setSelection([o.id]);beginText(o.id,before);return;
        }else{
            if(s.doc.objects.length>=1000){message('這張圖片已達 1000 個物件，請先整理標記。');return;}
            const o=M.object(s.tool,point.world.x,point.world.y,1,1,toolStyle(s.tool));if(['pen','line','arrow'].includes(o.type))o.points=[{x:0,y:0}];s.doc.objects.push(o);s.selected=[o.id];g.mode='draw';g.objectId=o.id;
        }
        s.gesture=g;viewport.setPointerCapture(event.pointerId);schedule();
    }
    function snappedDelta(g,dx,dy,event){
        const s=session;s.dragGuides=[];if(!el('studio-snap').checked||event.ctrlKey||event.metaKey)return {dx,dy};
        const moving={x:g.box.x+dx,y:g.box.y+dy,w:g.box.w,h:g.box.h},targets=g.snapTargets,threshold=6/s.zoom;
        const find=(key,size)=>{let best=null;for(const target of targets)for(const a of [moving[key],moving[key]+moving[size]/2,moving[key]+moving[size]])for(const b of [target[key],target[key]+target[size]/2,target[key]+target[size]]){const offset=b-a;if(Math.abs(offset)<=threshold&&(!best||Math.abs(offset)<Math.abs(best.offset)))best={offset,position:b};}return best;};
        const x=find('x','w'),y=find('y','h'),c=s.doc.crop,m=sceneGeometry().m;
        if(x){dx+=x.offset;const a=M.transform({x:x.position,y:c.y},m),b=M.transform({x:x.position,y:c.y+c.h},m);s.dragGuides.push([a.x,a.y,b.x,b.y]);}
        if(y){dy+=y.offset;const a=M.transform({x:c.x,y:y.position},m),b=M.transform({x:c.x+c.w,y:y.position},m);s.dragGuides.push([a.x,a.y,b.x,b.y]);}
        return {dx,dy};
    }
    function resizeGesture(g,p,event){
        const single=g.originals.length===1,o=g.originals[0],b=single?{x:0,y:0,w:o.w,h:o.h}:M.box(g.frame),start=single?M.inverse(g.start,o.matrix):g.start,current=single?M.inverse(p,o.matrix):p;
        const signs=g.corner!=null?[[-1,-1],[1,-1],[1,1],[-1,1]][g.corner]:[[0,-1],[1,0],[0,1],[-1,0]][g.edge];
        let sx=signs[0]?M.clamp((b.w+signs[0]*(current.x-start.x))/b.w,.02,30):1,sy=signs[1]?M.clamp((b.h+signs[1]*(current.y-start.y))/b.h,.02,30):1;
        if(g.corner!=null&&(event.shiftKey||!single||['image','text','badge','callout'].includes(o.type))){const ratio=Math.abs(sx-1)>Math.abs(sy-1)?sx:sy;sx=sy=ratio;}
        const anchor={x:signs[0]<0?b.x+b.w:b.x,y:signs[1]<0?b.y+b.h:b.y},scale=M.around([sx,0,0,sy,0,0],anchor);
        if(single&&o.type==='text'){
            const next=session.doc.objects.find(item=>item.id===o.id);next.w=o.w*sx;next.h=o.h*sy;next.font=g.corner!=null?M.clamp(o.font*sx,8,500):o.font;next.manualSize=g.corner!=null?!!o.manualSize:true;M.fitText(next);
            next.matrix=M.mul(o.matrix,M.translate(signs[0]<0?o.w-next.w:0,signs[1]<0?o.h-next.h:0));return;
        }
        if(single)session.doc.objects.find(item=>item.id===o.id).matrix=M.mul(o.matrix,scale);else applyTransform(scale,g.originals);
    }
    function pointerMove(event){
        const s=session;if(!s?.ready)return;
        const pending=s.pendingPress;if(pending&&pending.event.pointerId===event.pointerId){
            if(event.buttons===0){clearPendingPress();return;}
            if(Math.hypot(event.clientX-pending.event.clientX,event.clientY-pending.event.clientY)<4)return;
            clearTimeout(pending.timer);s.pendingPress=null;beginPointer(pending.event);
        }
        if(s.gesture&&event.pointerType==='mouse'&&event.buttons===0&&event.type==='pointermove'){cancelGesture();s.pointers.clear();return;}
        if(s.pointers.has(event.pointerId))s.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
        if(s.pinch&&s.pointers.size>=2){const points=[...s.pointers.values()],distance=Math.hypot(points[1].x-points[0].x,points[1].y-points[0].y),center={x:(points[0].x+points[1].x)/2,y:(points[0].y+points[1].y)/2};zoomAt(distance/(s.pinch.distance||1),center.x,center.y);el('studio-viewport').scrollLeft-=center.x-s.pinch.center.x;el('studio-viewport').scrollTop-=center.y-s.pinch.center.y;s.pinch={distance,center};return;}
        const g=s.gesture;if(!g||g.id!==event.pointerId)return;event.preventDefault();const {world:p,display}=eventPoint(event);
        if(g.mode==='pan'){el('studio-viewport').scrollLeft=g.scroll.x-(event.clientX-g.startClient.x);el('studio-viewport').scrollTop=g.scroll.y-(event.clientY-g.startClient.y);return;}
        if(g.mode==='move'){const delta=snappedDelta(g,p.x-g.start.x,p.y-g.start.y,event);applyTransform(M.translate(delta.dx,delta.dy),g.originals);}
        else if(g.mode==='resize')resizeGesture(g,p,event);
        else if(g.mode==='rotate'){let delta=Math.atan2(p.y-g.center.y,p.x-g.center.x)-g.angle;if(event.shiftKey)delta=Math.round(delta/(Math.PI/12))*Math.PI/12;applyTransform(M.around(M.rotate(delta*180/Math.PI),g.center),g.originals);}
        else if(g.mode==='marquee'){
            g.currentDisplay=display;const selection=M.corners(M.box([g.startDisplay,display])),matrix=sceneGeometry().m,found=s.doc.objects.filter(o=>!o.locked&&o.visible&&overlaps(selection,M.objectCorners(o).map(p=>M.transform(p,matrix)))).map(o=>o.id);setSelection(g.additive?[...g.previous,...found]:found);
        }else if(g.mode==='erase'){
            // Fill the gap between two mouse positions so a fast stroke still erases a continuous path.
            const radius=eraserRadius(),distance=Math.hypot(p.x-g.last.x,p.y-g.last.y),steps=Math.max(1,Math.ceil(distance/(radius*.5)));
            for(let i=1;i<=steps;i++)eraseAt({x:g.last.x+(p.x-g.last.x)*i/steps,y:g.last.y+(p.y-g.last.y)*i/steps});
            g.last=p;
        }
        else if(g.mode==='crop'){const b=M.box([g.start,p]),bounds=s.doc.bounds;s.doc.crop=ratioRect({x:M.clamp(b.x,bounds.x,bounds.x+bounds.w-1),y:M.clamp(b.y,bounds.y,bounds.y+bounds.h-1),w:Math.max(1,b.w),h:Math.max(1,b.h)},Number(el('studio-crop-ratio').value),bounds);}
        else if(g.mode==='draw'){
            const o=s.doc.objects.find(o=>o.id===g.objectId);if(!o)return;
            if(o.type==='pen'){const point={x:p.x-g.start.x,y:p.y-g.start.y},last=o.points.at(-1);if(o.points.length<20000&&Math.hypot(point.x-last.x,point.y-last.y)*s.zoom>1.2)o.points.push(point);}
            else{let q=p;if(event.shiftKey&&['rect','ellipse','highlight'].includes(o.type)){const length=Math.max(Math.abs(p.x-g.start.x),Math.abs(p.y-g.start.y));q={x:g.start.x+Math.sign(p.x-g.start.x)*length,y:g.start.y+Math.sign(p.y-g.start.y)*length};}if(['line','arrow'].includes(o.type)&&event.shiftKey){const angle=Math.round(Math.atan2(p.y-g.start.y,p.x-g.start.x)/(Math.PI/4))*Math.PI/4,length=Math.hypot(p.x-g.start.x,p.y-g.start.y);q={x:g.start.x+length*Math.cos(angle),y:g.start.y+length*Math.sin(angle)};}
                const b=M.box([g.start,q]);o.w=Math.max(1,b.w);o.h=Math.max(1,b.h);o.matrix=M.translate(b.x,b.y);if(['line','arrow'].includes(o.type))o.points=[{x:g.start.x-b.x,y:g.start.y-b.y},{x:q.x-b.x,y:q.y-b.y}];}
        }
        schedule();
    }
    function pointerUp(event){
        const s=session;if(!s)return;const pending=s.pendingPress;
        if(pending?.event.pointerId===event.pointerId){clearTimeout(pending.timer);s.pendingPress=null;beginPointer(pending.event);}
        s.pointers.delete(event.pointerId);if(s.pinch){if(s.pointers.size<2)s.pinch=null;return;}
        const g=s.gesture;if(!g||g.id!==event.pointerId)return;pointerMove(event);s.gesture=null;s.dragGuides=[];const viewport=el('studio-viewport');if(viewport.hasPointerCapture(event.pointerId))viewport.releasePointerCapture(event.pointerId);
        if(g.mode==='pan'){viewport.classList.remove('is-panning');update();return;}
        if(g.mode==='marquee'&&Math.hypot(event.clientX-g.startClient.x,event.clientY-g.startClient.y)<3)setSelection(g.clickId?[g.clickId]:g.additive?g.previous:[]);
        if(g.mode==='draw'){
            const o=s.doc.objects.find(o=>o.id===g.objectId);
            if(o?.type==='pen'){const b=M.box(o.points);o.points=o.points.map(p=>({x:p.x-b.x,y:p.y-b.y}));o.matrix=M.mul(o.matrix,M.translate(b.x,b.y));o.w=Math.max(1,b.w);o.h=Math.max(1,b.h);}
            else if(Math.hypot(event.clientX-g.startClient.x,event.clientY-g.startClient.y)<3){s.doc=JSON.parse(g.before);s.selected=[];}
            // 連續繪製: stay on the shape tool so several boxes can be drawn in a row.
            if(!['pen','highlight'].includes(s.tool)&&!studioContinuous())s.tool='select';
        }
        commit(g.before);
    }
    /* 橡皮擦：只擦畫筆（pen）的筆跡。擦到中間的筆畫會分成兩段，各自仍可選取、移動、復原。 */
    const ERASER_SIZE=24;   // 螢幕上的直徑（像素）；放大圖片就能擦得更細
    function eraserRadius(){return ERASER_SIZE/2/(session?.zoom||1);}
    function eraseAt(world){
        const s=session,radius=eraserRadius();let changed=false;
        for(let index=s.doc.objects.length-1;index>=0;index--){
            const o=s.doc.objects[index];
            if(o.type!=='pen'||!o.visible||o.locked||!Array.isArray(o.points))continue;
            const m=o.matrix,scale=Math.sqrt(Math.abs(m[0]*m[3]-m[1]*m[2]))||1,r=radius/scale+(o.stroke||1)/2,q=M.inverse(world,m);
            if(q.x<-r||q.y<-r||q.x>o.w+r||q.y>o.h+r)continue;
            const inside=p=>Math.hypot(p.x-q.x,p.y-q.y)<r,step=Math.max(r/4,.25),points=[];
            // Segments that pass through the eraser are cut into short pieces, so only the touched part goes.
            o.points.forEach((p,i)=>{
                if(i){
                    const a=o.points[i-1],dx=p.x-a.x,dy=p.y-a.y,len=Math.hypot(dx,dy),t=len?M.clamp(((q.x-a.x)*dx+(q.y-a.y)*dy)/(len*len),0,1):0;
                    if(len>step&&Math.hypot(a.x+dx*t-q.x,a.y+dy*t-q.y)<r){const pieces=Math.ceil(len/step);for(let k=1;k<pieces;k++)points.push({x:a.x+dx*k/pieces,y:a.y+dy*k/pieces});}
                }
                points.push(p);
            });
            if(!points.some(inside))continue;
            const runs=[];let run=[];
            for(const p of points){if(inside(p)){if(run.length)runs.push(run);run=[];}else run.push(p);}
            if(run.length)runs.push(run);
            const kept=runs.filter(r=>r.length>1);
            if(kept.length>1&&s.doc.objects.length+kept.length-1>1000){message('這張圖片已達 1000 個物件，請先整理標記再擦。');continue;}
            const pieces=kept.map((run,i)=>{
                const piece=i?{...M.copy(o),id:M.uid()}:o,b=M.box(run);
                piece.points=run.map(p=>({x:p.x-b.x,y:p.y-b.y}));piece.matrix=M.mul(m,M.translate(b.x,b.y));piece.w=Math.max(1,b.w);piece.h=Math.max(1,b.h);
                return piece;
            });
            s.doc.objects.splice(index,1,...pieces);
            if(!pieces.length)s.selected=s.selected.filter(id=>id!==o.id);
            changed=true;
        }
        if(changed)schedule();
    }
    function moveEraserCursor(event){
        const cursor=el('studio-eraser-cursor');if(!cursor)return;
        const show=!!session?.ready&&session.tool==='eraser'&&event.type!=='pointerleave';
        cursor.hidden=!show;if(!show)return;
        cursor.style.width=cursor.style.height=ERASER_SIZE+'px';
        cursor.style.transform=`translate(${event.clientX-ERASER_SIZE/2}px,${event.clientY-ERASER_SIZE/2}px)`;
    }
    function cancelGesture(){clearPendingPress();const s=session,g=s?.gesture;if(!g)return;s.gesture=null;if(g.mode!=='pan'){s.doc=JSON.parse(g.before);s.selected=g.previous;}s.dragGuides=[];const viewport=el('studio-viewport');viewport.classList.remove('is-panning');if(viewport.hasPointerCapture(g.id))viewport.releasePointerCapture(g.id);update();schedule();}
    function ratioRect(rect,ratio,bounds){
        let {x,y,w,h}=rect;w=Math.max(1,w);h=Math.max(1,h);x=M.clamp(x,bounds.x,bounds.x+bounds.w-1);y=M.clamp(y,bounds.y,bounds.y+bounds.h-1);
        if(ratio>0){if(w/h>ratio)w=h*ratio;else h=w/ratio;}const scale=Math.min(1,(bounds.x+bounds.w-x)/w,(bounds.y+bounds.h-y)/h);return {x,y,w:Math.max(1,w*scale),h:Math.max(1,h*scale)};
    }
    function copyObjects(event,cut=false){
        const s=session;if(!s?.ready||inputTarget(event.target)||!selected().length)return;
        const objects=M.copy(selected()),assetIds=new Set(objects.filter(o=>o.type==='image').map(o=>o.assetId)),assets=Object.fromEntries([...assetIds].map(id=>[id,{...s.doc.assets[id],source:s.sources[id]}]));clipboard={objects,assets};
        event.preventDefault();event.stopImmediatePropagation();const json=JSON.stringify(clipboard);if(json.length<32000000)event.clipboardData?.setData('application/x-pharmacy-studio',json);event.clipboardData?.setData('text/plain',objects.map(o=>o.text||names[o.type]).join('\n'));
        if(cut)change(()=>{const ids=new Set(editable().map(o=>o.id));s.doc.objects=s.doc.objects.filter(o=>!ids.has(o.id));s.selected=[];});message('已複製 '+objects.length+' 個物件。');
    }
    async function pasteObjects(event){
        const s=session;if(!s?.ready||s.busy||inputTarget(event.target))return;event.preventDefault();event.stopImmediatePropagation();
        try{
            const data=event.clipboardData,raw=data?.getData('application/x-pharmacy-studio');
            if(raw){if(raw.length>32000000)throw Error('貼上的物件資料過大');const value=JSON.parse(raw);await pasteDocument(value);return;}
            const files=[...(data?.files||[])].filter(file=>file.type.startsWith('image/'));if(files.length){message('請先將圖片加入筆記，再開啟編輯。');return;}
            const text=data?.getData('text/plain');if(text){const c=s.doc.crop;change(()=>{if(s.doc.objects.length>=1000){message('這張圖片已達 1000 個物件，請先整理標記。');return;}const o=M.fitText(M.object('text',c.x+c.w*.2,c.y+c.h*.2,Math.min(300,c.w),80,{...toolStyle('text'),text:text.slice(0,4000)}));s.doc.objects.push(o);s.selected=[o.id];});}
            else if(clipboard)await pasteDocument(clipboard);
        }catch(error){message('貼上未完成：'+error.message);}
    }
    async function pasteDocument(value){
        const s=session;if(!s||!Array.isArray(value?.objects)||value.objects.length+s.doc.objects.length>1000)throw Error('物件資料無效或數量過多');
        if(Object.keys(value.assets||{}).length>32)throw Error('貼上的原始圖片過多');
        s.busy=true;update();
        try{
        const imports={},aliases={};for(const[id,a]of Object.entries(value.assets||{})){
            const loaded=await loadSource(a.source,s.abort.signal);if(session!==s)return;const key=noteImageStorage.sourceKey(loaded.src),same=Object.entries(s.doc.assets).find(([,asset])=>asset.key===key);
            const nextId=same?.[0]||M.uid();aliases[id]=nextId;if(!same)imports[nextId]={loaded,key};
        }
        if(Object.keys(s.doc.assets).length+Object.keys(imports).length>32)throw Error('每張畫布最多可使用 32 張原始圖片');
        if([...Object.values(s.sources),...Object.values(imports).map(v=>v.loaded.src)].reduce((sum,src)=>sum+src.length,0)>64*1024*1024)throw Error('這張畫布的原圖資料已較大，請分成另一張圖片編輯');
        const test=M.copy(s.doc);for(const[id,{loaded,key}]of Object.entries(imports))test.assets[id]={w:loaded.image.naturalWidth,h:loaded.image.naturalHeight,key};
        const groups=new Map();let next=value.objects.map(item=>{const o=M.copy(item);o.id=M.uid();o.locked=false;if(o.assetId)o.assetId=aliases[o.assetId]||o.assetId;o.matrix=M.mul(M.translate(18,18),o.matrix);if(o.groupId){if(!groups.has(o.groupId))groups.set(o.groupId,M.uid());o.groupId=groups.get(o.groupId);}return o;});test.objects.push(...next);next=M.validate(test,s.w,s.h).objects.slice(s.doc.objects.length);
        if(session!==s)return;s.busy=false;
        change(()=>{for(const[id,{loaded,key}]of Object.entries(imports)){s.sources[id]=loaded.src;s.loaded.set(id,loaded.image);s.doc.assets[id]={w:loaded.image.naturalWidth,h:loaded.image.naturalHeight,key};}s.doc.objects.push(...next);s.selected=next.map(o=>o.id);s.assetSignature='';});
        }finally{if(session===s){s.busy=false;update();}}
    }
    window.addEventListener('copy',event=>copyObjects(event),true);window.addEventListener('cut',event=>copyObjects(event,true),true);window.addEventListener('paste',event=>{if(session)void pasteObjects(event);},true);
    window.addEventListener('keydown',event=>{
        const s=session;if(!s)return;event.stopImmediatePropagation();if(event.isComposing||s.textEdit?.composing)return;
        if(event.key==='Tab'){
            const items=[...(s.imageCrop?el('studio-image-crop-panel'):el('noteImageEditModal')).querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(node=>node.getClientRects().length&&!node.closest('[inert]')),first=items[0],last=items.at(-1);
            if(event.shiftKey&&(document.activeElement===first||!el('noteImageEditModal').contains(document.activeElement))){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}return;
        }
        if(event.target===el('studio-text-editor')){if(event.key==='Escape'){event.preventDefault();finishText(true);}else if((event.ctrlKey||event.metaKey)&&event.key==='Enter'){event.preventDefault();finishText();el('studio-artboard').focus();}return;}
        if(event.key==='Escape'){event.preventDefault();if(s.imageCrop)closeImageCrop();else if(s.gesture)cancelGesture();else if(['arrow','rect','line','ellipse','pen','eraser','highlight','text'].includes(s.tool))setTool('select');else if(s.selected.length)setSelection([]);else close();return;}
        if(s.imageCrop){if(event.key==='Enter'&&!inputTarget(event.target)){event.preventDefault();void action('crop-apply');}return;}
        if(inputTarget(event.target))return;const key=event.key.toLowerCase(),mod=event.ctrlKey||event.metaKey;
        if(mod&&(key==='c'||key==='v'||key==='x'))return;
        if(mod&&key==='z'){event.preventDefault();void action(event.shiftKey?'redo':'undo');}else if(mod&&key==='y'){event.preventDefault();void action('redo');}
        else if(mod&&key==='d'){event.preventDefault();void action('duplicate');}else if(mod&&key==='g'){event.preventDefault();void action(event.shiftKey?'ungroup':'group');}
        else if(mod&&key==='a'){event.preventDefault();s.tool='select';setSelection(s.doc.objects.filter(o=>o.visible&&!o.locked).map(o=>o.id));}
        else if(mod&&event.key==='Enter'){event.preventDefault();void action('apply');}
        else if(event.key==='Enter'&&selected().length===1&&['text','callout','badge'].includes(selected()[0].type)){event.preventDefault();beginText(selected()[0].id);}
        else if(event.code==='Space'){event.preventDefault();space=true;update();}
        else if(event.key==='Delete'||event.key==='Backspace'){event.preventDefault();void action('delete');}
        else if(event.key.startsWith('Arrow')){event.preventDefault();const step=event.shiftKey?10:1;change(()=>applyTransform(M.translate(event.key==='ArrowRight'?step:event.key==='ArrowLeft'?-step:0,event.key==='ArrowDown'?step:event.key==='ArrowUp'?-step:0)));}
        // W／S：在左側工具列往上／往下換工具（取代原本 V、P、T… 各自的快捷鍵）。
        else if(!mod&&!event.altKey&&(event.code==='KeyW'||event.code==='KeyS')){event.preventDefault();stepTool(event.code==='KeyW'?-1:1);}
    },true);
    window.addEventListener('keyup',event=>{if(session&&event.code==='Space'){event.preventDefault();space=false;update();}},true);
    function releaseInteraction(){if(session){space=false;cancelGesture();clearWheel();session.pointers.clear();session.pinch=null;}}
    window.addEventListener('blur',releaseInteraction);
    document.addEventListener('visibilitychange',()=>{if(document.hidden)releaseInteraction();});
    async function openImageCrop(){
        const s=session,o=selected()[0];if(!s?.ready||!o||o.type!=='image'||o.locked)return;
        const image=s.loaded.get(o.assetId);if(!image)return;finishText();s.imageCrop={id:o.id,assetId:o.assetId,rect:{...o.crop},image,drag:null};el('studio-image-ratio').value='0';el('studio-image-crop-panel').hidden=false;el('noteImageEditModal').classList.add('studio-cropping');for(const node of el('noteImageEditModal').querySelectorAll('.studio-workspace,.studio-commandbar,.studio-stylebar,.studio-textbar,.studio-footer'))node.inert=true;drawImageCrop();el('studio-crop-preview').focus();
    }
    function closeImageCrop(){if(session)session.imageCrop=null;el('studio-image-crop-panel').hidden=true;el('noteImageEditModal').classList.remove('studio-cropping');for(const node of el('noteImageEditModal').querySelectorAll('.studio-workspace,.studio-commandbar,.studio-stylebar,.studio-textbar,.studio-footer'))node.inert=false;el('studio-artboard').focus({preventScroll:true});}
    function drawImageCrop(){
        const s=session,c=s?.imageCrop;if(!c)return;const canvas=el('studio-crop-preview'),ctx=canvas.getContext('2d'),a=s.doc.assets[c.assetId],scale=Math.min((canvas.width-24)/a.w,(canvas.height-24)/a.h),x=(canvas.width-a.w*scale)/2,y=(canvas.height-a.h*scale)/2;
        c.view={scale,x,y};ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#e2e8f0';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(c.image,x,y,a.w*scale,a.h*scale);
        const r={x:x+c.rect.x*scale,y:y+c.rect.y*scale,w:c.rect.w*scale,h:c.rect.h*scale};ctx.fillStyle='#0f172a99';ctx.fillRect(x,y,a.w*scale,r.y-y);ctx.fillRect(x,r.y+r.h,a.w*scale,y+a.h*scale-r.y-r.h);ctx.fillRect(x,r.y,r.x-x,r.h);ctx.fillRect(r.x+r.w,r.y,x+a.w*scale-r.x-r.w,r.h);ctx.strokeStyle='#ffffff';ctx.lineWidth=2;ctx.strokeRect(r.x,r.y,r.w,r.h);ctx.fillStyle='#ffffff';for(const p of M.corners(r))ctx.fillRect(p.x-4,p.y-4,8,8);
    }
    function resetCropRatio(){const s=session,c=s?.imageCrop;if(!c)return;const a=s.doc.assets[c.assetId],center={x:c.rect.x+c.rect.w/2,y:c.rect.y+c.rect.h/2};c.rect=ratioRect(c.rect,Number(el('studio-image-ratio').value),{x:0,y:0,w:a.w,h:a.h});c.rect.x=M.clamp(center.x-c.rect.w/2,0,a.w-c.rect.w);c.rect.y=M.clamp(center.y-c.rect.h/2,0,a.h-c.rect.h);drawImageCrop();}
    function cropPointer(event){
        const c=session?.imageCrop;if(!c)return;const canvas=el('studio-crop-preview'),r=canvas.getBoundingClientRect(),a=session.doc.assets[c.assetId],p={x:M.clamp(((event.clientX-r.left)/r.width*canvas.width-c.view.x)/c.view.scale,0,a.w),y:M.clamp(((event.clientY-r.top)/r.height*canvas.height-c.view.y)/c.view.scale,0,a.h)};
        if(event.type==='pointerdown'){event.preventDefault();canvas.setPointerCapture(event.pointerId);c.drag={id:event.pointerId,start:p};}
        else if(c.drag?.id===event.pointerId){event.preventDefault();const b=M.box([c.drag.start,p]);c.rect=ratioRect(b,Number(el('studio-image-ratio').value),{x:0,y:0,w:a.w,h:a.h});if(event.type==='pointerup'){c.drag=null;canvas.releasePointerCapture(event.pointerId);}drawImageCrop();}
    }
    function packagedDoc(){
        const d=M.copy(session.doc),used=new Set(['original',...d.objects.filter(o=>o.type==='image').map(o=>o.assetId)]);d.assets=Object.fromEntries(Object.entries(d.assets).filter(([id])=>used.has(id)));return M.validate(d,session.w,session.h);
    }
    async function packageImage(){
        const s=session,d=packagedDoc(),g=M.geometry(d),scale=Math.min(1,4096/Math.max(g.w,g.h),Math.sqrt(12000000/(g.w*g.h))),src=M.dataUrl(d,s.sources,scale);
        const image=new Image();image.src=src;await noteImageReady(image);if(session!==s)throw Error('圖片編輯已取消');
        return {src,metadata:{v:4,sourceKey:s.originalKey,storedKey:noteImageStorage.sourceKey(s.original),w:s.w,h:s.h,doc:d}};
    }
    async function apply(){
        const s=session;if(!s?.ready||s.busy)return;finishText();cancelGesture();if(snapshot()===s.initial&&!s.needsTextMigration&&!/^https?:/i.test(s.source)){close(true);return;}s.busy=true;update();message('正在校驗並產生可再次編輯的圖片…');
        try{
            const {src,metadata}=await packageImage();if(session!==s)return;
            if(s.target.image){
                const image=s.target.image;if(!image.isConnected||!el('modal-text').contains(image))throw Error('原圖片位置已變更，請取消後重新開啟');
                const clone=image.cloneNode(true);clone.src=src;clone.setAttribute(ATTR,JSON.stringify(metadata));for(const key of ['height','srcset','sizes'])clone.removeAttribute(key);clone.style.removeProperty('height');clone.style.removeProperty('aspect-ratio');
                const range=document.createRange();range.selectNode(image);el('noteModal').inert=s.inert;s.target.image=insertImageHtmlWithHistory(cleanInlineImageHtml(clone),range);
            }else{
                if(currentPastedImages[s.target.gallery]!==s.source)throw Error('原圖片順序已變更，請重新開啟');const key=noteImageStorage.galleryKey(src);currentPastedImages[s.target.gallery]=src;currentGalleryImageEdits[key]=metadata;renderPreviewGrid();
            }
            close(true);
        }catch(error){if(session===s){el('noteModal').inert=true;s.busy=false;update();message('套用未完成：'+error.message+'。原筆記與編輯草稿仍保留。');}}
    }
    async function exportImage(type){
        const s=session;if(!s?.ready||s.busy)return;finishText();s.busy=true;update();
        try{
            const d=packagedDoc(),g=M.geometry(d),requested=Number(el('studio-export-scale').value)||1,scale=Math.min(requested,4096/Math.max(g.w,g.h),Math.sqrt(12000000/(g.w*g.h))),image=new Image();image.src=M.dataUrl(d,s.sources,scale);await noteImageReady(image);if(session!==s)return;
            const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(g.w*scale));canvas.height=Math.max(1,Math.round(g.h*scale));const ctx=canvas.getContext('2d');if(type==='jpg'){ctx.fillStyle='#ffffff';ctx.fillRect(0,0,canvas.width,canvas.height);}ctx.drawImage(image,0,0,canvas.width,canvas.height);
            const blob=await new Promise((resolve,reject)=>canvas.toBlob(blob=>blob?resolve(blob):reject(Error('無法產生輸出檔案')),type==='jpg'?'image/jpeg':'image/png',.95));if(session!==s)return;
            const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='筆記圖片-'+Date.now()+'.'+type;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);message(`已匯出 ${canvas.width} × ${canvas.height} ${type.toUpperCase()}；原圖與標記仍保留。`);canvas.width=canvas.height=1;
        }catch(error){if(session===s)message('匯出未完成：'+error.message);}
        finally{if(session===s){s.busy=false;update();}}
    }
    function exportDraft(){
        const s=session;if(!s?.ready)return null;const initial=JSON.parse(s.initial),used=new Set([...Object.keys(s.doc.assets),...Object.keys(initial.assets)]);
        return {studioVersion:4,source:s.original,sourceKey:s.originalKey,doc:M.copy(s.doc),initial,textLayoutUpgrade:!!s.needsTextMigration,images:Object.fromEntries([...used].filter(id=>id!=='original'&&s.sources[id]).map(id=>[id,s.sources[id]])),imageIndex:s.target.image?[...el('modal-text').querySelectorAll('img[data-inline-image="1"]')].indexOf(s.target.image):null,gallery:s.target.gallery??null};
    }
    return {open,close,isOpen,identity,exportDraft};
})();

const noteImageEditor={
    open:noteImageStudio.open,close:noteImageStudio.close,isOpen:noteImageStudio.isOpen,
    galleryKey:noteImageStorage.galleryKey,galleryData:noteImageStorage.galleryData,
    imageIdentity:noteImageStudio.identity,sourceKey:noteImageStorage.sourceKey,
    compactPayload:noteImageStorage.compactPayload,exportDraft:noteImageStudio.exportDraft
};

/* Source: 93-interface-shortcuts.js */
/* Shared note dialog shortcuts and lazy optional assets. */
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        if (document.getElementById('noteLinkModal').classList.contains('active')) closeNoteLinkModal();
        else if (document.getElementById('tableCreateModal').classList.contains('active')) closeTableCreateModal();
        else if (document.getElementById('randomDrawModal').classList.contains('active')) closeRandomDrawModal();
        else if (document.getElementById('categoryAssignModal').classList.contains('active')) closeCategoryAssignModal();
        else if (document.getElementById('categoryOverviewModal').classList.contains('active')) closeCategoryOverviewModal();
        else if (document.getElementById('imageViewer').classList.contains('active')) closeImageViewer();
    });


/* Optional editor assets */
(function () {
    var sort = false;  // icons are local now (css/icons.css); only the optional sorter loads later
    document.addEventListener('pointerdown', function () {
        if (!sort && document.getElementById('noteModal').classList.contains('active')) { sort = true; var script = document.createElement('script'); script.async = true; script.src = 'https://cdn.jsdelivr.net/npm/sortablejs@1.15.7/Sortable.min.js'; script.onload = function () { setupPreviewSorting(); }; document.head.appendChild(script); }
    }, {capture:true});
}());

/* Source: 94-image-viewer.js */
/* One cancellable viewing session owns loading, zooming and pointer capture. */
const noteImageViewer=(()=>{
    let initialized=false,sequence=0,frame=0,active=null,lastSource='',lastSize=null;
    const el=id=>document.getElementById(id),clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
    function init(){
        if(initialized)return;initialized=true;const root=el('imageViewer'),viewport=el('image-viewer-viewport');
        root.addEventListener('click',event=>{
            if(event.target.closest('[data-viewer-action="close"]'))return close();
            if(!active||active.ignoreBackdropClick)return;
            const background=event.target===root||event.target===viewport||event.target.classList.contains('image-viewer-content');
            if(background){const r=el('image-viewer-img').getBoundingClientRect(),overImage=active.ready&&event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom;if(!overImage)close();}
        });
        root.addEventListener('wheel',event=>{if(!active)return;event.preventDefault();if(active.ready){const delta=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?active.view.h:1);zoomBy(Math.exp(-clamp(delta,-300,300)*.0025),event.clientX,event.clientY);}},{passive:false});
        viewport.addEventListener('dragstart',event=>event.preventDefault());viewport.addEventListener('pointerdown',pointerDown);viewport.addEventListener('pointermove',pointerMove);viewport.addEventListener('pointerup',pointerEnd);viewport.addEventListener('pointercancel',pointerEnd);viewport.addEventListener('lostpointercapture',pointerEnd);
        window.addEventListener('blur',releasePointers);window.addEventListener('pagehide',close);document.addEventListener('visibilitychange',()=>{if(document.hidden)releasePointers();});
        window.addEventListener('keydown',event=>{
            if(!active)return;if(event.key==='Escape'){event.preventDefault();event.stopImmediatePropagation();close();return;}
            if(event.key==='Tab'){const nodes=[...root.querySelectorAll('button:not(:disabled),[tabindex="0"]')].filter(n=>n.getClientRects().length),first=nodes[0],last=nodes.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}return;}
            if(event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return;
            if(['+','=','-','0','f','F','ArrowLeft','ArrowRight','ArrowUp','ArrowDown',' '].includes(event.key)){event.preventDefault();event.stopImmediatePropagation();if(!active.ready)return;
                if(event.key==='+'||event.key==='=')zoomBy(1.25);else if(event.key==='-')zoomBy(.8);else if(event.key==='0')zoomTo(1);else if(event.key.toLowerCase()==='f')fit();else if(event.key.startsWith('Arrow')){active.x+=event.key==='ArrowLeft'?60:event.key==='ArrowRight'?-60:0;active.y+=event.key==='ArrowUp'?60:event.key==='ArrowDown'?-60:0;bound();schedule();}}
        },true);
        new ResizeObserver(()=>{if(!active?.ready)return;measure();if(active.fitted)fit();else{bound();schedule();}}).observe(viewport);
    }
    function measure(){if(active){const r=el('image-viewer-viewport').getBoundingClientRect();active.view={x:r.left,y:r.top,w:r.width,h:r.height};}}
    function bound(){const s=active;if(!s?.ready)return;const w=s.w*s.scale,h=s.h*s.scale,v=s.view;s.x=w<=v.w?(v.w-w)/2:clamp(s.x,v.w-w-24,24);s.y=h<=v.h?(v.h-h)/2:clamp(s.y,v.h-h-24,24);}
    function paint(){frame=0;const s=active;if(!s?.ready)return;el('image-viewer-img').style.transform=`translate(${s.x}px,${s.y}px) scale(${s.scale})`;el('image-viewer-viewport').classList.toggle('viewer-can-pan',s.w*s.scale>s.view.w||s.h*s.scale>s.view.h);}
    function schedule(){if(!frame)frame=requestAnimationFrame(paint);}
    function fit(){const s=active;if(!s?.ready)return;measure();s.scale=Math.min(1,(s.view.w-40)/s.w,(s.view.h-40)/s.h);s.scale=Math.max(.001,s.scale);s.fitted=true;s.x=(s.view.w-s.w*s.scale)/2;s.y=(s.view.h-s.h*s.scale)/2;s.fitScale=s.scale;bound();schedule();}
    function zoomTo(next,clientX,clientY){const s=active;if(!s?.ready)return;const v=s.view,x=Number.isFinite(clientX)?clamp(clientX-v.x,0,v.w):v.w/2,y=Number.isFinite(clientY)?clamp(clientY-v.y,0,v.h):v.h/2,scale=clamp(next,Math.min(.05,s.fitScale/4),8),ratio=scale/s.scale;s.x=x-(x-s.x)*ratio;s.y=y-(y-s.y)*ratio;s.scale=scale;s.fitted=false;bound();schedule();}
    function zoomBy(factor,x,y){if(active?.ready)zoomTo(active.scale*factor,x,y);}
    function releasePointers(){const s=active;if(!s)return;const viewport=el('image-viewer-viewport'),ids=[...s.pointers.keys()];s.pointers.clear();s.drag=null;s.pinch=null;viewport.classList.remove('viewer-dragging');for(const id of ids)try{if(viewport.hasPointerCapture(id))viewport.releasePointerCapture(id);}catch(_){} }
    function pointerDown(event){const s=active;if(!s?.ready||event.button!==0)return;event.preventDefault();const v=el('image-viewer-viewport');v.focus({preventScroll:true});if(!s.pointers.size)s.ignoreBackdropClick=false;s.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});try{v.setPointerCapture(event.pointerId);}catch(_){}
        if(s.pointers.size===2){s.ignoreBackdropClick=true;const p=[...s.pointers.values()];s.pinch={distance:Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y),x:(p[0].x+p[1].x)/2,y:(p[0].y+p[1].y)/2};s.drag=null;}else if(s.pointers.size===1){s.drag={id:event.pointerId,x:event.clientX,y:event.clientY,tx:s.x,ty:s.y};v.classList.add('viewer-dragging');}}
    function pointerMove(event){const s=active;if(!s?.ready||!s.pointers.has(event.pointerId))return;if(event.pointerType==='mouse'&&!(event.buttons&1)){releasePointers();return;}event.preventDefault();s.pointers.set(event.pointerId,{x:event.clientX,y:event.clientY});
        if(s.pinch&&s.pointers.size>=2){const p=[...s.pointers.values()],distance=Math.hypot(p[1].x-p[0].x,p[1].y-p[0].y),x=(p[0].x+p[1].x)/2,y=(p[0].y+p[1].y)/2;zoomBy(distance/(s.pinch.distance||1),x,y);s.x+=x-s.pinch.x;s.y+=y-s.pinch.y;s.pinch={distance,x,y};bound();schedule();}
        else if(s.drag?.id===event.pointerId){if(Math.hypot(event.clientX-s.drag.x,event.clientY-s.drag.y)>6)s.ignoreBackdropClick=true;s.x=s.drag.tx+event.clientX-s.drag.x;s.y=s.drag.ty+event.clientY-s.drag.y;s.fitted=false;bound();schedule();}}
    function pointerEnd(event){const s=active;if(!s?.pointers.has(event.pointerId))return;releasePointers();}
    function message(value){el('image-viewer-message').textContent=value;el('image-viewer-message').hidden=!value;}
    async function open(source){
        init();const root=el('imageViewer'),image=el('image-viewer-img'),previous=active?.focus||document.activeElement;close(false);
        const s=active={id:++sequence,ready:false,w:0,h:0,scale:1,x:0,y:0,fitted:true,view:null,pointers:new Map(),drag:null,pinch:null,ignoreBackdropClick:false,abort:new AbortController(),focus:previous};
        root.hidden=false;root.classList.add('active');root.setAttribute('aria-busy','true');image.hidden=true;message('正在讀取原圖…');root.querySelector('[data-viewer-action="close"]').focus({preventScroll:true});
        const editorRequest=noteOpenRequest,fromEditor=el('noteModal').classList.contains('active');let timer,abort;
        try{
            const cancelled=new Promise((_,reject)=>{abort=()=>reject(Error('已取消圖片載入'));s.abort.signal.addEventListener('abort',abort,{once:true});}),timeout=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('原圖讀取逾時，請關閉後重試')),30000);});
            const full=await Promise.race([(async()=>notePersistence.resolveEditorValue(typeof source==='function'?await source():source))(),cancelled,timeout]);
            if(active!==s)return;if(fromEditor&&(editorRequest!==noteOpenRequest||!el('noteModal').classList.contains('active'))){close();return;}if(!full)throw Error('這張原圖目前無法讀取，請稍後重試');
            let size=lastSource===full&&image.complete&&image.naturalWidth?lastSize:null;
            if(!size){const decoded=new Image();decoded.decoding='async';decoded.src=full;await Promise.race([noteImageReady(decoded),cancelled,timeout]);size={w:decoded.naturalWidth,h:decoded.naturalHeight};}
            if(active!==s)return;if(fromEditor&&(editorRequest!==noteOpenRequest||!el('noteModal').classList.contains('active'))){close();return;}if(!size?.w||!size?.h)throw Error('圖片尺寸無效');if(lastSource!==full)image.src=full;lastSource=full;lastSize=size;s.w=size.w;s.h=size.h;s.ready=true;image.style.width=s.w+'px';image.style.height=s.h+'px';image.hidden=false;message('');root.removeAttribute('aria-busy');fit();
        }catch(error){if(active===s){root.removeAttribute('aria-busy');message(error.message+'；筆記與原圖仍保留。');}}
        finally{clearTimeout(timer);if(abort)s.abort.signal.removeEventListener('abort',abort);}
    }
    function close(restoreFocus=true){const s=active;releasePointers();active=null;sequence++;cancelAnimationFrame(frame);frame=0;s?.abort.abort();const root=el('imageViewer');if(root){root.classList.remove('active');root.hidden=true;root.removeAttribute('aria-busy');}if(restoreFocus&&s?.focus?.isConnected&&!root?.contains(s.focus))s.focus.focus?.({preventScroll:true});}
    return {open,close};
})();

/* Source: 95-note-keyboard.js */
/* Floating mouse keyboard (right-click twice in the note editor). It owns no note content.
 *  - v57: one row of tabs. 我的 = the pinned symbols (fixed places, own words too) and below them the recently used ones;
 *    it is what every opening starts with. 英文／數字 and 注音 are the two small keys at the end of the row.
 *  - Every symbol has one place only (Δ is the exception: Greek alphabet and 數學).
 *  - It opens beside the mouse, on the side where it hides the least, and never on the line that is being written.
 *  - A bracket key puts the brackets around selected words; every other key replaces them, like typing (the owner
 *    replaces 2+ with ²⁺ that way: keep the ready-made keys).
 *  - v61: two big keys on the 上下標 page raise or lower ANY words (he needs it for formulas): 34-note-scripts.js.
 * Zhuyin data derived from McBopomofo (https://github.com/openvanilla/McBopomofo).
 * MIT License, Copyright (c) 2011-2026 Mengjuei Hsieh et al.
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const noteFloatingKeyboard=(()=>{
    const $=id=>document.getElementById(id),modes=['symbols','english','zhuyin'];
    const defaultWidth=420,minWidth=300,maxWidth=760,candidateCount=6,commands={};
    // part = [name, symbols]; columns = that many per line (wide = unless the keyboard is made narrow); cell = narrowest key in px.
    const symbolGroups={
        script:{name:'上下標',columns:10,parts:[['上標',[...'⁰¹²³⁴⁵⁶⁷⁸⁹']],['下標',[...'₀₁₂₃₄₅₆₇₈₉']],['正負、電荷',['⁺','⁻','²⁺','³⁺','²⁻','³⁻','₊','₋']]]},
        common:{name:'箭頭★',title:'箭頭、星號、打勾、圖形',parts:[['箭頭',['→','←','↑','↓','↔','⇒','⇔','↗','↘','↳']],['圖形',['★','☆','※','✓','✗','☑','☐','●','○','■','□','▲','△','▼','▽','◆','◇']]]},
        greek:{name:'希臘',title:'希臘字母',columns:13,wide:true,parts:[['小寫',[...'αβγδεζηθικλμνξοπρστυφχψω','ς']],['大寫',[...'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ']]]},
        physchem:{name:'化學',title:'反應、離子、藥動常數',cell:43,parts:[
            ['反應、鍵、狀態',['⇌','hν','‡','═','≡','⌬','δ⁺','δ⁻','e⁻','(s)','(l)','(g)','(aq)','(R)','(S)']],
            ['離子、分子',['H⁺','OH⁻','H₃O⁺','Na⁺','K⁺','Ca²⁺','Mg²⁺','Cl⁻','HCO₃⁻','NH₄⁺','SO₄²⁻','PO₄³⁻','CO₂','O₂','H₂O','¹⁴C','³H','¹³¹I','⁹⁹ᵐTc']],
            ['藥動、常數',['pKₐ','Kₐ','Kₘ','Vₘₐₓ','Cₘₐₓ','Tₘₐₓ','t½','kₑ','ED₅₀','LD₅₀','IC₅₀','EC₅₀']]]},
        math:{name:'數學',parts:[['運算',['+','−','×','÷','=','≠','≈','≤','≥','±','∓','∞','∝','√','∑','∏','∫','∂','Δ','∇']],['集合、邏輯',['∈','∉','∪','∩','⊂','⊃','∴','∵']]]},
        punctuation:{name:'標點',columns:12,wide:true,parts:[['括號（選了字再按，會包住那些字）',['「','」','『','』','（','）','【','】','《','》','〈','〉']],['標點',['，','。','、','；','：','！','？','…','—','·','～','®','©','™']]]},
        unit:{name:'單位',cell:44,parts:[['',['％','‰','°','℃','℉','μg','mg','g','mL','L','mmHg','mEq','mol/L','mOsm','ppm','Å','nm','Da','Hz']]]}
    };
    // Typing one of a pair with words selected puts both around them.
    const PAIRS=new Map(['「」','『』','（）','【】','《》','〈〉','()','[]'].flatMap(pair=>[[pair[0],pair],[pair[1],pair]]));
    const SCRIPT=/^[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉₊₋]+$/;
    const symbolLabels={'⇌':'可逆反應／平衡','↑':'上升、氣體生成','↓':'下降、沉澱','hν':'光照','‡':'過渡態','°':'度／標準狀態','═':'雙鍵','≡':'參鍵','⌬':'苯環',
        'δ⁺':'部分正電','δ⁻':'部分負電','e⁻':'電子','(s)':'固體','(l)':'液體','(g)':'氣體','(aq)':'水溶液','(R)':'R 構型','(S)':'S 構型',
        'pKₐ':'pKa','Kₐ':'酸解離常數','Kₘ':'Michaelis 常數','Vₘₐₓ':'最大反應速率','Cₘₐₓ':'最高血中濃度','Tₘₐₓ':'達最高濃度時間','t½':'半衰期','kₑ':'排除速率常數',
        'ED₅₀':'半數有效劑量','LD₅₀':'半數致死劑量','IC₅₀':'半數抑制濃度','EC₅₀':'半數有效濃度','Å':'埃（10⁻¹⁰ m）','mOsm':'毫滲透莫耳','⁹⁹ᵐTc':'鎝-99m'};
    const greekNames=['alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','kappa','lambda','mu','nu','xi','omicron','pi','rho','sigma','tau','upsilon','phi','chi','psi','omega'];
    const greekLabels=Object.fromEntries([... 'αβγδεζηθικλμνξοπρστυφχψω'].flatMap((c,i)=>[[c,greekNames[i]],[c.toUpperCase(),greekNames[i]+' 大寫']]));
    const englishRows=['1234567890-=','qwertyuiop[]','asdfghjkl;\'','zxcvbnm,./'];
    const shifted={'1':'!','2':'@','3':'#','4':'$','5':'%','6':'^','7':'&','8':'*','9':'(','0':')','-':'_','=':'+','[':'{',']':'}',';':':',"'":'"',',':'<','.':'>','/':'?','`':'~','\\':'|'};
    const phoneticRows=[['ㄅ','ㄉ','ˇ','ˋ','ㄓ','ˊ','˙','ㄚ','ㄞ','ㄢ','ㄦ'],['ㄆ','ㄊ','ㄍ','ㄐ','ㄔ','ㄗ','ㄧ','ㄛ','ㄟ','ㄣ'],['ㄇ','ㄋ','ㄎ','ㄑ','ㄕ','ㄘ','ㄨ','ㄜ','ㄠ','ㄤ'],['ㄈ','ㄌ','ㄏ','ㄒ','ㄖ','ㄙ','ㄩ','ㄝ','ㄡ','ㄥ']];
    const phoneticHints=['1234567890-','qwertyuiop','asdfghjkl;','zxcvbnm,./'];
    const phoneticGroups=['ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ','ㄧㄨㄩ','ㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ','ˉˊˇˋ˙'];
    let panel,modal,editor,title,trigger,initialized=false,shown=false,mode='symbols',group='mine',shift=false,englishShift=null,lastSymbolKey='';
    let target=null,epoch=-1,ownEdit=false,physicalComposing=false,drag=null,sizing=null,panelWidth=defaultWidth,resizeFrame=0,statusTimer=0;
    let preferences={v:1,layout:2,custom:[],recent:[],width:defaultWidth},storageKey='',cancelNextClick=false;
    let arranging=false,adding=false,pinDrag=null,waitingRender=false,edge={left:16,top:16},pointer=null;   // edge: the side of the panel that stays where it is when the page gets taller
    let phonetic=['','','',''],candidatePage=0,candidates=[],dictionary=null,dictionaryJob=null;
    const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    function safeText(value,limit=64){return typeof value==='string'?[...value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().normalize('NFC')].slice(0,limit).join(''):'';}
    function cleanPreferences(value){
        const seen=new Set(),custom=[];
        for(const item of Array.isArray(value?.custom)?value.custom.slice(0,200):[]){
            const text=safeText(item?.text);if(!text||seen.has(text))continue;seen.add(text);
            custom.push({id:/^[a-zA-Z0-9-]{1,100}$/.test(item.id||'')?item.id:uid(),text,label:safeText(item.label,30)});
        }
        const width=Number.isFinite(value?.width)?Math.max(minWidth,Math.min(value.width,maxWidth)):defaultWidth;
        return {v:1,layout:2,custom,recent:[...new Set((Array.isArray(value?.recent)?value.recent:[]).map(x=>safeText(x)).filter(Boolean))].slice(0,16),width:value?.layout===2?width:Math.min(defaultWidth,width)};
    }
    function readPreferences(){try{const raw=JSON.parse(localStorage.getItem(storageKey)||'null');if(raw?.v===1)preferences=cleanPreferences(raw);}catch(_){}}
    // (preferences.custom = the 自訂 symbols of v56 and older; they are copied into the pins once and left alone here)
    function savePreferences(){try{localStorage.setItem(storageKey,JSON.stringify(preferences));}catch(_){}}
    function message(text){if(!panel)return;clearTimeout(statusTimer);$('nk-status').textContent=text;statusTimer=setTimeout(()=>{if(panel)$('nk-status').textContent='';},4500);}
    function available(){return modal?.classList.contains('active')&&!modal.inert&&!isPreviewMode&&!document.querySelector('.modal-overlay.active:not(#noteModal),dialog[open],#imageViewer.active');}
    function resetTarget(){target=null;epoch=noteOpenRequest;phonetic=['','','',''];candidatePage=0;candidates=[];physicalComposing=false;}
    function captureTarget(){
        if(!modal?.classList.contains('active')||ownEdit)return;
        if(epoch!==noteOpenRequest)resetTarget();
        if(document.activeElement===title){target={kind:'title',start:title.selectionStart??title.value.length,end:title.selectionEnd??title.value.length,direction:title.selectionDirection};}
        else{
            const selection=window.getSelection();if(!selection?.rangeCount)return;
            const range=selection.getRangeAt(0);if(!editor.contains(range.commonAncestorContainer))return;
            target={kind:'body',range:range.cloneRange(),backward:!range.collapsed&&selection.anchorNode===range.endContainer&&selection.anchorOffset===range.endOffset};
        }
    }
    function restoreTarget(){
        if(!available()||epoch!==noteOpenRequest){hide();return null;}
        if(physicalComposing){message('請先完成目前輸入法的選字。');return null;}
        if(!target){message('請先點一下筆記中的插入位置。');return null;}
        if(target.kind==='title'){
            title.focus({preventScroll:true});title.setSelectionRange(Math.min(target.start,title.value.length),Math.min(target.end,title.value.length),target.direction||'none');return title;
        }
        if(!target.range.startContainer.isConnected||!target.range.endContainer.isConnected||!editor.contains(target.range.commonAncestorContainer)){
            target=null;message('文字位置已變動，請點一下要繼續輸入的位置。');return null;
        }
        savedEditorRange=target.range.cloneRange();savedEditorSelectionBackward=target.backward;savedEditorFocusHost=getEditorFocusHostFromRange(savedEditorRange);restoreEditorSelection();return savedEditorFocusHost||editor;
    }
    function notifyInput(host,type,data=null){host.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:type,data}));}
    function beforeInput(host,type,data=null){return host.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,cancelable:true,inputType:type,data}));}
    function typeText(text){
        const host=restoreTarget();if(!host)return false;
        ownEdit=true;let done=false;
        try{
            if(host===title){
                const room=title.maxLength-(title.value.length-(title.selectionEnd-title.selectionStart));let limited='';
                for(const char of text){if(limited.length+char.length>room)break;limited+=char;}
                if(limited!==text)message('標題最多 100 個字元。');text=limited;if(!text)return false;
            }
            if(!beforeInput(host,'insertText',text)){done=true;return true;}
            done=document.execCommand('insertText',false,text);
            if(!done){
                if(host===title)title.setRangeText(text,title.selectionStart,title.selectionEnd,'end');
                else{const r=window.getSelection().getRangeAt(0),node=document.createTextNode(text);r.deleteContents();r.insertNode(node);r.setStartAfter(node);r.collapse(true);window.getSelection().removeAllRanges();window.getSelection().addRange(r);}
                notifyInput(host,'insertText',text);done=true;
            }
            return done;
        }finally{ownEdit=false;captureTarget();} // Native/fallback input already reaches note autosave.
    }
    function keyCommand(action){
        if(mode==='zhuyin'&&phonetic.some(Boolean)){
            if(action==='backspace'){for(let i=3;i>=0;i--)if(phonetic[i]){phonetic[i]='';break;}candidatePage=0;renderPhonetic();return;}
            if(action==='space'&&!phonetic[3]){phonetic[3]='ˉ';candidatePage=0;renderPhonetic();return;}
            if(action==='enter'||action==='space'){const first=candidates[candidatePage*candidateCount];if(first)chooseCandidate(first);else message('目前沒有候選字，請調整注音或聲調。');return;}
        }
        if(action==='space'){typeText(' ');return;}
        const host=restoreTarget();if(!host)return;ownEdit=true;
        try{
            const keys={enter:'Enter',backspace:'Backspace',delete:'Delete',left:'ArrowLeft',right:'ArrowRight'};
            if(keys[action]&&!host.dispatchEvent(new KeyboardEvent('keydown',{key:keys[action],code:keys[action],bubbles:true,cancelable:true})))return;
            if(action==='left'||action==='right'){
                if(host===title){
                    let pos=action==='left'?title.selectionStart:title.selectionEnd;
                    if(title.selectionStart===title.selectionEnd){let chunks=[];if(typeof Intl.Segmenter==='function')chunks=[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(title.value)].map(x=>x.index);else{let offset=0;for(const c of title.value){chunks.push(offset);offset+=c.length;}}const points=[...new Set([0,...chunks,title.value.length])];pos=action==='left'?(points.filter(x=>x<pos).at(-1)??0):(points.find(x=>x>pos)??title.value.length);}
                    title.setSelectionRange(pos,pos);
                }else window.getSelection()?.modify?.('move',action==='left'?'backward':'forward','character');
                return;
            }
            if(action==='enter'&&host===title){message('標題是單行；請點正文後再換行。');return;}
            const types={enter:'insertParagraph',backspace:'deleteContentBackward',delete:'deleteContentForward',undo:'historyUndo',redo:'historyRedo'};
            if(types[action]&&beforeInput(host,types[action]))document.execCommand(({enter:'insertParagraph',backspace:'delete',delete:'forwardDelete',undo:'undo',redo:'redo'})[action],false,null);
        }finally{ownEdit=false;captureTarget();}
    }
    function button(text,attributes={},label=''){
        const node=document.createElement('button');node.type='button';node.textContent=text;
        for(const [key,value] of Object.entries(attributes))node.dataset[key]=value;
        if(label){node.title=label;node.setAttribute('aria-label',label);}return node;
    }
    /* What is selected, from the first to the last real character: [node, offset] at both ends. Formulas and pictures count
       as one character. Spaces at the ends stay outside (a double click on Windows also selects the space after a word). */
    function selectedEnds(range){
        const root=range.commonAncestorContainer,walker=document.createTreeWalker(root.nodeType===3?root.parentNode:root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,{acceptNode:node=>{
            if(node.nodeType===3)return NodeFilter.FILTER_ACCEPT;
            return node.matches('img,[data-note-math]')?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
        }});
        let first=null,last=null,atom=null;
        for(let node;(node=walker.nextNode());){
            if(atom?.contains(node))continue;
            if(!range.intersectsNode(node))continue;
            if(node.nodeType===1){atom=node;const index=[...node.parentNode.childNodes].indexOf(node);first??=[node.parentNode,index];last=[node.parentNode,index+1];continue;}
            const from=node===range.startContainer?range.startOffset:0,to=node===range.endContainer?range.endOffset:node.data.length,text=node.data.slice(from,to),bare=text.replace(/[\s\u200B]+$/,'');
            if(!bare.trim())continue;
            first??=[node,from+text.search(/[^\s\u200B]/)];last=[node,from+bare.length];
        }
        return first&&{first,last};
    }
    /* 「」 around the selected words; the caret goes behind them, so the next key does not replace the words.
       Returns null when nothing is selected (then the key types one bracket, as before). */
    function wrapSelection([open,close]){
        if(getSelectedTableCells().length>1)return null;
        const host=restoreTarget();if(!host)return false;
        if(host===title){
            const from=title.selectionStart,to=title.selectionEnd;if(from===to)return null;
            if(title.value.length+2>title.maxLength){message('標題最多 100 個字元。');return false;}
            title.setRangeText(close,to,to);title.setRangeText(open,from,from);title.setSelectionRange(to+2,to+2);notifyInput(title,'insertText',open+close);captureTarget();return true;
        }
        const range=getSelection().getRangeAt(0),ends=range.collapsed?null:selectedEnds(range);if(!ends)return null;
        ownEdit=true;noteEditorHistory.step();
        try{
            const put=([node,offset],text)=>{
                if(node.nodeType===3){node.insertData(offset,text);return [node,offset+text.length];}
                const added=document.createTextNode(text);node.insertBefore(added,node.childNodes[offset]||null);return [added,text.length];
            };
            const after=put(ends.last,close);put(ends.first,open);
            if(after[0]===ends.first[0]&&after[0].nodeType===3)after[1]+=open.length;
            const caret=document.createRange();caret.setStart(...after);caret.collapse(true);const selection=getSelection();selection.removeAllRanges();selection.addRange(caret);
            notifyInput(host,'insertText',open+close);
        }finally{ownEdit=false;noteEditorHistory.step();captureTarget();}
        return true;
    }
    /* 上標／下標 for any words (v61). */
    function applyScript(command){
        const cells=getBulkFormatTableCells();
        if(!cells.length){const host=restoreTarget();if(!host)return;if(host===title){message('標題不能改上下標，請用下面現成的 ² ₂。');return;}}
        ownEdit=true;noteEditorHistory.step();const scroll=editor.scrollTop;
        try{if(cells.length)applyCommandToTableCells(cells,command);else noteScripts.toggle(command,selectedEnds);editor.scrollTop=scroll;rememberEditorSelection();}
        finally{ownEdit=false;noteEditorHistory.step();captureTarget();paintScripts();}
    }
    function paintScripts(){for(const key of panel?.querySelectorAll('[data-nk-script]')||[])key.setAttribute('aria-pressed',String(target?.kind==='body'&&noteScripts.isOn(key.dataset.nkScript)));}
    function scriptKeys(){
        return [['superscript','上標','sup'],['subscript','下標','sub']].map(([command,name,tag])=>{
            const key=button('',{nkScript:command},name+'：選好字再按，那些字變成'+name+'；沒有選字，接下來打的字都是'+name+'，再按一次結束');
            key.innerHTML='<span class="nk-script-sample">x<'+tag+'>字</'+tag+'></span>'+name;key.disabled=arranging;return key;
        });
    }
    /* Symbols whose fonts are wider on this computer: first without the pale x, then smaller, never 「x…」. */
    function fitScriptKeys(){
        for(const key of panel.querySelectorAll('.nk-script')){
            const tight=()=>key.scrollWidth>key.clientWidth;key.style.fontSize='';
            if(tight()&&[...key.dataset.nkText].length>1)key.querySelector('.nk-base')?.remove();
            for(let size=parseFloat(getComputedStyle(key).fontSize)-1;tight()&&size>=10;size--)key.style.fontSize=size+'px';
        }
    }
    function typeKey(text){const wrapped=PAIRS.has(text)?wrapSelection(PAIRS.get(text)):null;return wrapped===null?typeText(text):wrapped;}
    // Pinned symbols have their own fixed place: they do not push others out of 最近.
    function insertSymbol(text){if(typeKey(text)&&!pins.has(text)){preferences.recent=[text,...preferences.recent.filter(x=>x!==text)].slice(0,16);savePreferences();recentSync.used(text);}}
    // A list that changed (from another device) is drawn at once, but never under the mouse.
    function redrawMine(){
        if(!panel||mode!=='symbols'||group!=='mine')return;
        if(shown&&(panel.matches(':hover')||pinDrag)){waitingRender=true;return;}
        waitingRender=false;renderSymbols();
    }

    /* 釘選: the owner's own fixed row (symbols and own words), shared by all devices (Drive root file nd-keyboard-pins.json).
       Every entry has the time it was pinned or removed (off), the newer one wins; the order is kept as one list, the newer
       order wins and entries it does not know come behind it. So nothing pinned on one device is lost on another. */
    const pins=(()=>{
        const FILE='nd-keyboard-pins.json',KEY='nd-keyboard-pins',LIMIT=200,FORGET=180*86400000;
        let state={items:[],order:[],orderAt:0},timer=0,fetchedAt=0,job=null;
        function clean(value){
            const best=new Map();
            for(const item of Array.isArray(value?.items)?value.items.slice(0,1000):[]){
                const text=safeText(item?.text),at=Number(item?.at)||0;if(!text||best.has(text)&&best.get(text).at>=at)continue;
                best.set(text,{text,at,...(safeText(item.label,30)?{label:safeText(item.label,30)}:{}),...(item.off?{off:true}:{})});
            }
            return {items:[...best.values()],order:[...new Set((Array.isArray(value?.order)?value.order:[]).map(x=>safeText(x)).filter(Boolean))].slice(0,LIMIT),orderAt:Number(value?.orderAt)||0};
        }
        function merge(a,b){
            const newer=a.orderAt>=b.orderAt?a:b,all=clean({items:[...a.items,...b.items],order:newer.order,orderAt:newer.orderAt});
            all.items=all.items.filter(item=>!item.off||Date.now()-item.at<FORGET);return all;
        }
        const list=()=>{const place=new Map(state.order.map((text,i)=>[text,i]));return state.items.filter(item=>!item.off).sort((a,b)=>(place.get(a.text)??1e6)-(place.get(b.text)??1e6)||a.at-b.at);};
        const has=text=>state.items.some(item=>item.text===text&&!item.off);
        const same=(a,b)=>JSON.stringify([a.order,a.orderAt,[...a.items].sort((x,y)=>x.text<y.text?-1:1)])===JSON.stringify([b.order,b.orderAt,[...b.items].sort((x,y)=>x.text<y.text?-1:1)]);
        function keep(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch(_){}}
        function take(next){if(same(state,next))return;const before=JSON.stringify(list());state=next;keep();if(JSON.stringify(list())!==before)redrawMine();}
        function load(){
            let raw=null;try{raw=JSON.parse(localStorage.getItem(KEY)||'null');}catch(_){}
            // The first time: the 自訂 symbols of this device become pins, older than anything pinned since.
            state=raw?clean(raw):clean({items:preferences.custom.map((item,i)=>({...item,at:i+1}))});keep();
        }
        function push(){
            clearTimeout(timer);
            timer=setTimeout(()=>{void noteDriveServer.rootJsonUpdate(FILE,current=>({v:1,...merge(state,clean(current))})).then(value=>{fetchedAt=Date.now();take(merge(state,clean(value)));}).catch(()=>{});},1200);
        }
        async function pull(){
            if(job)return job;
            job=(async()=>{try{const remote=clean(await noteDriveServer.rootJsonRead(FILE));fetchedAt=Date.now();take(merge(state,remote));if(!same(state,remote)&&state.items.length)push();}catch(_){}finally{job=null;}})();
            return job;
        }
        function change(work){const order=list().map(item=>item.text),now=Date.now(),next=work(order,now);if(!next)return false;state=clean({...state,order:next,orderAt:now});keep();push();return true;}
        const set=(text,at,extra={})=>{state.items=[...state.items.filter(item=>item.text!==text),{text,at,...extra}];};
        return {
            load,list,has,pull,
            add(texts){return change((order,now)=>{const added=texts.filter(text=>text&&!order.includes(text)).slice(0,LIMIT-order.length);if(!added.length)return null;for(const text of added)set(text,now);return [...order,...added];});},
            remove(text){return change((order,now)=>{set(text,now,{off:true});return order.filter(x=>x!==text);});},
            move(text,to){return change(order=>{const from=order.indexOf(text);if(from<0||from===to)return null;order.splice(from,1);order.splice(to,0,text);return order;});},
            refresh(){if(Date.now()-fetchedAt>60000)void pull();}
        };
    })();
    /* 「最近」用過的符號：存一份在自己的 Google 雲端硬碟（nd-keyboard-recent.json），手機和電腦都一樣。
       每個符號記下最後使用的時間，合併時照時間排，取最新的 16 個，所以兩台裝置交替用也不會亂。 */
    const recentSync=(()=>{
        const FILE='nd-keyboard-recent.json',KEY='nd-keyboard-recent-at',LIMIT=16;let timer=0,fetchedAt=0,job=null;
        const readTimes=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(_){return {};}};
        const writeTimes=times=>{try{localStorage.setItem(KEY,JSON.stringify(times));}catch(_){}};
        function localItems(){
            const times=readTimes(),n=preferences.recent.length;
            // Symbols used before this version have no time: keep their order, older than anything timed.
            return preferences.recent.map((text,i)=>({text,at:Number(times[text])||(n-i)}));
        }
        function merge(...lists){
            const best=new Map();
            for(const item of lists.flat()){const text=safeText(item?.text),at=Number(item?.at)||0;if(text&&(!best.has(text)||best.get(text)<at))best.set(text,at);}
            return [...best].map(([text,at])=>({text,at})).sort((a,b)=>b.at-a.at).slice(0,LIMIT);
        }
        function apply(items){
            const list=items.map(item=>item.text);
            if(JSON.stringify(list)!==JSON.stringify(preferences.recent)){preferences.recent=list;savePreferences();redrawMine();}
            writeTimes(Object.fromEntries(items.map(item=>[item.text,item.at])));
        }
        async function pull(){
            if(job)return job;
            job=(async()=>{
                try{
                    const remote=await noteDriveServer.rootJsonRead(FILE);fetchedAt=Date.now();
                    const merged=merge(Array.isArray(remote?.items)?remote.items:[],localItems());
                    apply(merged);
                    if(JSON.stringify(merged)!==JSON.stringify(merge(remote?.items||[])))push();
                }catch(_){}finally{job=null;}
            })();
            return job;
        }
        function push(){
            clearTimeout(timer);
            timer=setTimeout(()=>{void noteDriveServer.rootJsonUpdate(FILE,current=>({items:merge(Array.isArray(current?.items)?current.items:[],localItems()),updatedAt:new Date().toISOString()})).then(value=>{fetchedAt=Date.now();if(value?.items)apply(value.items);}).catch(()=>{});},1500);
        }
        function used(text){const times=readTimes();times[text]=Date.now();writeTimes(times);push();}
        // When the keyboard opens, pick up symbols used on another device (at most once a minute).
        function refresh(){if(Date.now()-fetchedAt>60000)void pull();}
        return {pull,used,refresh};
    })();
    function symbolKey(text,label='',cell=35){
        const small=SCRIPT.test(text),name=label||greekLabels[text]||symbolLabels[text]||(small?(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/.test(text)?'上標':'下標'):'');
        const key=button(text,{nkText:text},name?text+' '+name:'輸入 '+text),length=[...text].length;
        // ³ and ₃ look alike on a key of their own: a pale x shows the height.
        if(small){const base=document.createElement('span');base.className='nk-base';base.textContent='x';key.prepend(base);key.classList.add('nk-script');}
        else if(length>2){
            key.classList.add('nk-long');
            // Own words: as many places as they need (about; the rest is cut off with …).
            const width=[...text].reduce((sum,c)=>sum+(/[\u2E80-\uFFEF]/.test(c)?12.5:/[\u2070-\u209F²³¹ᵐ]/.test(c)?5.5:/[mMwW]/.test(c)?10:7.4),6);if(width>cell)key.style.gridColumn='span '+Math.min(6,Math.ceil((width+3)/(cell+3)));
        }
        if(arranging)key.setAttribute('aria-pressed',String(pins.has(text)));
        return key;
    }
    function part(name,keys,{columns=0,wide=false,cell=0,tools=[],pinned=false}={}){
        const nodes=[];
        if(name||tools.length){const head=document.createElement('div');head.className='nk-part';const label=document.createElement('span');label.textContent=name;head.append(label,...tools);nodes.push(head);}
        const grid=document.createElement('div');grid.className='nk-symbol-grid';if(columns&&!(wide&&panel.classList.contains('nk-compact')))grid.style.gridTemplateColumns='repeat('+columns+',minmax(0,1fr))';if(cell)grid.style.setProperty('--nk-cell',cell+'px');
        if(pinned)grid.id='nk-pins';grid.append(...keys);nodes.push(grid);return nodes;
    }
    const tool=(text,action,label='')=>button(text,{nkAction:action},label);
    function renderMine(box){
        const pinned=pins.list(),recent=preferences.recent.filter(text=>!pins.has(text));
        const tools=[tool('＋ 自己打','add','加一個自己打的符號或短句')];if(!arranging)tools.push(tool('整理','arrange','選要釘的符號、拿掉、換位置'));
        box.append(...part('釘選',pinned.map(item=>{const key=symbolKey(item.text,item.label);key.dataset.nkPin='';return key;}),{tools,pinned:true}));
        if(!pinned.length){
            const hint=document.createElement('p');hint.className='nk-hint';hint.textContent='常用的釘在這裡，位置固定不變，電腦和手機共用。';
            if(recent.length)hint.append(tool('把最近用過的都釘上','pin-recent'));
            $('nk-pins').append(hint);
        }
        if(adding){
            const form=document.createElement('div');form.className='nk-add';form.innerHTML='<input id="nk-custom-value" type="text" maxlength="128" placeholder="打字或貼上，最多 64 個字" autocomplete="off" aria-label="自己打的符號或短句">';form.append(tool('加入','save-custom'),tool('關閉','add'));form.lastChild.previousSibling.id='nk-custom-save';
            $('nk-pins').after(form);
        }
        if(recent.length)box.append(...part('最近',recent.map(text=>symbolKey(text))));
    }
    function renderSymbols(){
        panel.querySelectorAll('[data-nk-group]').forEach(node=>node.setAttribute('aria-pressed',String(mode==='symbols'&&node.dataset.nkGroup===group)));
        if(mode!=='symbols')return;
        const renderKey=JSON.stringify([group,panel.classList.contains('nk-compact'),arranging,adding,arranging||group==='mine'?pins.list():0,group==='mine'?preferences.recent:0]);if(lastSymbolKey===renderKey)return;lastSymbolKey=renderKey;
        const box=$('nk-symbol-grid');box.replaceChildren();
        if(arranging){
            const banner=document.createElement('div');banner.className='nk-banner';const text=document.createElement('span');text.textContent=group==='mine'?'點一下＝釘上或拿掉；拖曳釘選的可以換位置':'點一下＝釘到「我的」，再點一下拿掉';banner.append(text,tool('完成','arrange'));box.append(banner);
        }
        if(group==='mine')renderMine(box);
        else{
            if(group==='script')box.append(...part('任意文字（選好字再按；沒選字＝接下來打的字）',scriptKeys(),{columns:2}));
            for(const [name,values] of symbolGroups[group].parts)box.append(...part(name,values.map(text=>symbolKey(text,'',symbolGroups[group].cell)),symbolGroups[group]));
        }
        paintScripts();if(!panel.hidden)fitScriptKeys();
    }
    function renderEnglish(){
        if(englishShift===shift)return;englishShift=shift;
        const grid=$('nk-english-grid');
        if(grid.children.length){
            grid.querySelectorAll('[data-nk-base]').forEach(key=>{const base=key.dataset.nkBase,value=shift?(shifted[base]||base.toUpperCase()):base;key.textContent=value;key.dataset.nkLetter=value;key.title='輸入 '+value;key.setAttribute('aria-label',key.title);});
            grid.querySelector('[data-nk-action="shift"]').setAttribute('aria-pressed',String(shift));return;
        }
        const letter=base=>{const value=shift?(shifted[base]||base.toUpperCase()):base;return button(value,{nkLetter:value,nkBase:base},'輸入 '+value);};
        for(const raw of englishRows){const row=document.createElement('div');row.className='nk-key-row nk-letter-row';for(const c of raw)row.append(letter(c));grid.append(row);}
        const shiftKey=button('⇧',{nkAction:'shift'},'大寫／Shift');shiftKey.className='nk-command';shiftKey.setAttribute('aria-pressed',String(shift));
        grid.lastChild.prepend(shiftKey);grid.lastChild.append(letter('\\'));
        const row=document.createElement('div');row.className='nk-key-row nk-space-row';row.append(letter('`'));grid.append(row);
    }
    function mountCommands(){
        // Move one set of command keys into the active layout; no duplicate handlers.
        const mount=(row,names)=>names.forEach(name=>{if(commands[name].parentNode!==row)row.append(commands[name]);});
        if(mode==='english'||mode==='zhuyin'){
            const grid=$(mode==='english'?'nk-english-grid':'nk-phonetic-grid'),rows=grid.querySelectorAll('.nk-letter-row');
            ['backspace','delete','enter'].forEach((name,i)=>mount(rows[i],[name]));
            mount(grid.querySelector('.nk-space-row'),['undo','redo','space','left','right']);
        }   // 符號：不放退格、空白等按鍵（幾乎用不到），讓符號一次全部顯示。
    }
    async function loadDictionary(){
        if(dictionary)return dictionary;if(dictionaryJob)return dictionaryJob;
        dictionaryJob=(async()=>{
            // Dictionary is a separate static file, downloaded only when Zhuyin mode is first used.
            const response=await fetch(new URL('assets/zhuyin-dict.json.gz',document.baseURI));if(!response.ok)throw Error('注音字典下載失敗（'+response.status+'）');const bytes=new Uint8Array(await response.arrayBuffer());
            const text=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
            dictionary=JSON.parse(text);return dictionary;
        })().catch(error=>{dictionaryJob=null;throw error;});return dictionaryJob;
    }
    function readingKey(){const base=phonetic.slice(0,3).join('');return phonetic[3]?base+(phonetic[3]==='ˉ'?'':phonetic[3]):'*'+base;}
    function renderPhonetic(){
        $('nk-composition').textContent=phonetic.join('')||'點注音，再點候選字';
        const base=phonetic.slice(0,3).join('');candidates=dictionary&&base?[...(dictionary[readingKey()]||'')]:[];
        const pages=Math.max(1,Math.ceil(candidates.length/candidateCount));candidatePage=Math.min(candidatePage,pages-1);
        $('nk-candidate-page').textContent=(candidatePage+1)+' / '+pages;
        $('nk-candidate-prev').disabled=candidatePage===0;$('nk-candidate-next').disabled=candidatePage>=pages-1;
        const grid=$('nk-candidates');grid.replaceChildren();
        for(const text of candidates.slice(candidatePage*candidateCount,(candidatePage+1)*candidateCount))grid.append(button(text,{nkCandidate:text},'選字 '+text));
        const hint=!dictionary?'正在準備離線字庫…':!base?'點注音，再點候選字':!candidates.length?'沒有符合的字，請調整注音或聲調。':!phonetic[3]?'尚未指定聲調，顯示各聲調的候選字。':'點候選字輸入，或按換行選這頁第一個字。';
        $('nk-composition').title=hint;grid.setAttribute('aria-label',hint);
    }
    function chooseCandidate(text){if(typeText(text)){phonetic=['','','',''];candidatePage=0;renderPhonetic();}}
    function render(){
        if(!panel)return;
        panel.querySelectorAll('[data-nk-mode]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.nkMode===mode)));
        for(const name of modes)$('nk-'+name).hidden=name!==mode;
        applySize();renderSymbols();if(mode==='english')renderEnglish();if(mode==='zhuyin')renderPhonetic();
        mountCommands();scheduleClamp();
    }
    function setMode(next){if(!modes.includes(next))return;mode=next;render();if(shown&&!panel.hidden&&noteEditorLayout.isPhone())placeOnPhone();if(mode==='zhuyin'&&!dictionary)void loadDictionary().then(()=>{if(mode==='zhuyin')renderPhonetic();}).catch(()=>{message('字庫未能載入，請再點注音重試。');});}
    function viewportBounds(){
        const v=window.visualViewport,area={x:v?.offsetLeft||0,y:v?.offsetTop||0,w:v?.width||innerWidth,h:v?.height||innerHeight};
        // Phone: the toolbar at the bottom (with the button that closes this keyboard) must stay free.
        if(noteEditorLayout.isPhone()&&modal?.classList.contains('active')){const top=modal.querySelector('.editor-toolbar').getBoundingClientRect().top;if(top>area.y+150)area.h=Math.min(area.h,top-area.y);}
        return area;
    }
    function applySize(width=panelWidth){
        panelWidth=Math.max(minWidth,Math.min(Number.isFinite(width)?width:defaultWidth,maxWidth));
        const visibleWidth=Math.max(160,Math.min(panelWidth,viewportBounds().w-16));
        panel.style.width=Math.round(visibleWidth)+'px';panel.classList.toggle('nk-compact',visibleWidth<400);
        panel.style.setProperty('--nk-tab-font',Math.max(10,Math.min(13,visibleWidth*.0305)).toFixed(1)+'px');
        panel.style.setProperty('--nk-key-height',Math.round(Math.max(25,Math.min(48,visibleWidth*.075)))+'px');
        panel.style.setProperty('--nk-key-font',Math.round(Math.max(13,Math.min(23,visibleWidth*.037)))+'px');
        panel.style.setProperty('--nk-phonetic-font',Math.round(Math.max(15,Math.min(25,visibleWidth*.04)))+'px');
        if(!panel.hidden)fitScriptKeys();
    }
    // `edge` stays, also when another page is taller; inside the window in any case.
    function reposition(){
        if(!panel||panel.hidden)return;const v=viewportBounds(),w=panel.offsetWidth,h=panel.offsetHeight,y=edge.bottom!=null?edge.bottom-h:edge.top;
        panel.style.left=Math.round(Math.max(v.x+8,Math.min(edge.left,v.x+v.w-w-8)))+'px';panel.style.top=Math.round(Math.max(v.y+6,Math.min(y,v.y+v.h-h-6)))+'px';
    }
    /* The line that is being written: {top, bottom, left, right}, never covered. */
    function writingLine(){
        if(target?.kind==='title')return title.getBoundingClientRect();
        const range=target?.range,area=editor.getBoundingClientRect();if(!range)return null;
        const boxes=[...range.getClientRects()].filter(box=>box.height>1),node=range.startContainer.nodeType===1?range.startContainer.childNodes[range.startOffset]||range.startContainer:range.startContainer.parentElement;
        const box=boxes.length?{top:Math.min(...boxes.map(b=>b.top)),bottom:Math.max(...boxes.map(b=>b.bottom)),left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right))}:node===editor?null:node?.getBoundingClientRect?.();
        if(!box||box.bottom<area.top||box.top>area.bottom)return null;
        return {top:Math.max(area.top,box.top),bottom:Math.min(area.bottom,box.bottom,Math.max(area.top,box.top)+240),left:box.left,right:box.right};
    }
    // Every line of text and every picture that can be seen: {top, bottom, left, right}.
    function visibleLines(){
        const area=editor.getBoundingClientRect(),lines=[],range=document.createRange(),walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,{acceptNode:node=>{
            if(node.nodeType===3)return node.data.trim()?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;
            if(node.tagName==='IMG')return NodeFilter.FILTER_ACCEPT;
            if(node.parentNode!==editor)return NodeFilter.FILTER_SKIP;
            const box=node.getBoundingClientRect();return box.bottom<area.top||box.top>area.bottom?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP;
        }});
        const add=box=>{
            if(box.bottom<=area.top||box.top>=area.bottom||box.width<1)return;
            const old=lines.find(line=>Math.abs(line.top-box.top)<7&&line.bottom-line.top<60);
            if(old&&box.height<60){old.left=Math.min(old.left,box.left);old.right=Math.max(old.right,box.right);old.bottom=Math.max(old.bottom,box.bottom);}
            else lines.push({top:box.top,bottom:box.bottom,left:box.left,right:box.right});
        };
        for(let node;(node=walker.nextNode());){if(node.nodeType===1)add(node.getBoundingClientRect());else{range.selectNodeContents(node);for(const box of range.getClientRects())add(box);}}
        return lines;
    }
    /* Beside the mouse, where it hides the least: a hidden line weighs as much as 30 px of way for the mouse. */
    function placeBesideMouse(){
        const v=viewportBounds(),w=panel.offsetWidth,h=panel.offsetHeight,line=writingLine(),lines=visibleLines(),near=pointer&&line&&pointer.y>line.top-130&&pointer.y<line.bottom+130;
        const mouse=near?pointer:line?{x:Math.min(line.left+40,line.right),y:(line.top+line.bottom)/2}:pointer||{x:v.x+v.w/2,y:v.y+v.h/2};
        const own=line||{top:mouse.y-13,bottom:mouse.y+13},row=lines.filter(l=>l.bottom>own.top+3&&l.top<own.bottom-3),rowRight=Math.max(own.right??mouse.x,...row.map(l=>l.right)),content=modal.querySelector('.modal-content').getBoundingClientRect();
        const lefts=[mouse.x+14,mouse.x-w*.4,mouse.x-w-14,rowRight+18,content.right-w-10,v.x+v.w-w-8],spots=[];
        const levels=[{top:own.bottom+8},{bottom:own.top-8},{top:own.top-40},{top:own.bottom-h+20}];
        levels.forEach((level,i)=>{for(const wanted of lefts){
            const left=Math.max(v.x+8,Math.min(wanted,v.x+v.w-w-8)),y=level.bottom!=null?level.bottom-h:level.top,top=Math.max(v.y+6,Math.min(y,v.y+v.h-h-6));
            const box={left,top,right:left+w,bottom:top+h},over=l=>l.right>box.left&&l.left<box.right&&l.bottom>box.top+1&&l.top<box.bottom-1;
            if(box.bottom>own.top-3&&box.top<own.bottom+3&&(i<2||left<rowRight+10))continue;   // on the line itself
            const hidden=lines.filter(over).reduce((sum,l)=>sum+Math.max(1,(Math.min(l.bottom,box.bottom)-Math.max(l.top,box.top))/40),0);
            const way=Math.hypot(Math.max(box.left-mouse.x,0,mouse.x-box.right),Math.max(box.top-mouse.y,0,mouse.y-box.bottom));
            const room=(level.bottom!=null?level.bottom-v.y:v.y+v.h-top)<Math.max(h,375)+8?200:0;   // the tallest page (化學) would not fit there
            spots.push({score:hidden*30+way+room+(i===1?12:0),edge:level.bottom!=null?{left,bottom:top+h}:{left,top}});
        }});
        const best=spots.sort((a,b)=>a.score-b.score)[0];
        setEdge(best?best.edge:{left:v.x+v.w-w-8,top:own.bottom+8});
    }
    // Above the line it grows upwards; the tabs are then at the bottom, so they stay under the mouse.
    function setEdge(next){edge=next;panel.classList.toggle('nk-up',edge.bottom!=null);reposition();}
    // Phone: on top of the toolbar; the line being written is scrolled into the part that stays free.
    function placeOnPhone(){
        const v=viewportBounds();setEdge({left:v.x+(v.w-panel.offsetWidth)/2,bottom:v.y+v.h-6});
        modal.style.setProperty('--editor-room',panel.offsetHeight+'px');
        const line=writingLine(),over=line?line.bottom+10-panel.getBoundingClientRect().top:0;if(over>0)editor.scrollTop+=over;
    }
    function scheduleClamp(){if(!resizeFrame)resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;if(!shown||panel.hidden)return;if(sizing){applySize(sizing.nextWidth);renderSymbols();}if(noteEditorLayout.isPhone()&&!drag?.active){const v=viewportBounds();if(edge.bottom!=null)edge={left:edge.left,bottom:v.y+v.h-6};}reposition();});}
    function stopDrag(event){
        if(!drag||event?.pointerId!=null&&event.pointerId!==drag.id)return;
        const state=drag;drag=null;panel.classList.remove('nk-dragging');cancelNextClick=state.active||event?.type!=='pointerup';
        if(state.handle.hasPointerCapture(state.id))state.handle.releasePointerCapture(state.id);
    }
    function stopSizing(){
        if(!sizing)return;const state=sizing;sizing=null;applySize(state.nextWidth);reposition();panel.classList.remove('nk-resizing');
        const handle=$('nk-resize-handle');if(handle.hasPointerCapture(state.id))handle.releasePointerCapture(state.id);
        preferences.width=panelWidth;savePreferences();
    }
    function show(event){
        if(!available())return;if(epoch!==noteOpenRequest)resetTarget();captureTarget();
        if(!target){const range=savedEditorRange?.cloneRange()||document.createRange();if(!editor.contains(range.commonAncestorContainer)){range.selectNodeContents(editor);range.collapse(false);}target={kind:'body',range,backward:false};}
        recentSync.refresh();pins.refresh();
        if(event?.clientX!=null)pointer={x:event.clientX,y:event.clientY};
        const wasShown=shown;shown=true;panel.hidden=false;trigger.setAttribute('aria-expanded','true');
        if(wasShown){render();return;}
        // Every opening starts with 我的, in the same shape, beside the mouse.
        mode='symbols';group=pins.list().length||preferences.recent.length?'mine':'common';arranging=adding=waitingRender=false;lastSymbolKey='';$('nk-status').textContent='';
        render();if(noteEditorLayout.isPhone())placeOnPhone();else placeBesideMouse();
    }
    function hide(){if(!panel)return;stopDrag();stopSizing();pinDrag=null;shown=false;panel.hidden=true;trigger.setAttribute('aria-expanded','false');cancelAnimationFrame(resizeFrame);resizeFrame=0;phonetic=['','','',''];candidatePage=0;if(noteEditorLayout.isPhone())modal.style.removeProperty('--editor-room');}
    function modalChanged(){
        if(!modal.classList.contains('active')||epoch!==noteOpenRequest){hide();resetTarget();return;}
        if(modal.inert){stopDrag();stopSizing();}panel.hidden=!shown||modal.inert;if(shown&&!panel.hidden)scheduleClamp();
    }
    function saveCustom(){
        const input=$('nk-custom-value'),raw=input.value;
        if([...safeText(raw,129)].length>64){message('最多 64 個字，請縮短一點。');return;}
        const text=safeText(raw);
        if(!text){message('請先打字或貼上。');input.focus();return;}
        if(pins.has(text)){message('這個已經釘選了。');return;}
        if(!pins.add([text])){message('最多釘 200 個，請先拿掉不用的。');return;}
        renderSymbols();$('nk-custom-value').focus();message('已釘選「'+text.slice(0,12)+'」。');
    }
    function togglePin(text){if(pins.has(text))pins.remove(text);else if(!pins.add([text]))message('最多釘 200 個，請先拿掉不用的。');renderSymbols();}
    function click(event){
        const node=event.target.closest('button');if(!node||!panel.contains(node))return;
        if(node.dataset.nkMode)return setMode(mode===node.dataset.nkMode?'symbols':node.dataset.nkMode);   // (again = back to the symbols)
        if(node.dataset.nkGroup){group=node.dataset.nkGroup;setMode('symbols');return;}
        if(node.dataset.nkScript)return applyScript(node.dataset.nkScript);
        if(node.dataset.nkText)return arranging?togglePin(node.dataset.nkText):insertSymbol(node.dataset.nkText);
        if(node.dataset.nkLetter)return typeKey(node.dataset.nkLetter);
        if(node.dataset.nkCandidate)return chooseCandidate(node.dataset.nkCandidate);
        if(node.dataset.nkPhonetic){const c=node.dataset.nkPhonetic,index=phoneticGroups.findIndex(g=>g.includes(c));if(index>=0)phonetic[index]=c;candidatePage=0;renderPhonetic();return;}
        const action=node.dataset.nkAction;
        if(action==='shift'){shift=!shift;renderEnglish();return;}
        if(action==='clear-phonetic'){phonetic=['','','',''];candidatePage=0;renderPhonetic();return;}
        if(action==='literal-phonetic'){if(phonetic.some(Boolean)&&typeText(phonetic.join(''))){phonetic=['','','',''];renderPhonetic();}return;}
        if(action==='candidate-prev'||action==='candidate-next'){candidatePage+=action==='candidate-next'?1:-1;renderPhonetic();return;}
        if(action==='save-custom'){saveCustom();return;}
        if(action==='add'){adding=!adding;group='mine';renderSymbols();if(adding)$('nk-custom-value').focus();return;}
        if(action==='arrange'){arranging=!arranging;adding=false;renderSymbols();return;}
        if(action==='pin-recent'){pins.add(preferences.recent);renderSymbols();return;}
        if(['backspace','delete','space','enter','left','right','undo','redo'].includes(action))keyCommand(action);
    }
    function initialize(){
        if(initialized)return;initialized=true;modal=$('noteModal');editor=$('modal-text');title=$('note-title-input');
        let hash=2166136261;for(const c of String(noteDriveBoot.workspace||noteDriveBoot.appUrl||'pharmacy-notes'))hash=Math.imul(hash^c.charCodeAt(0),16777619);storageKey='pharmacy-note-keyboard-v1-'+(hash>>>0).toString(36);readPreferences();pins.load();panelWidth=preferences.width;
        panel=document.createElement('section');panel.id='note-floating-keyboard';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','浮動文字鍵盤');
        panel.setAttribute('aria-description','右鍵關閉；按住左鍵拖曳移動；右下角縮放。');
        panel.innerHTML=`<div class="nk-content"><nav class="nk-tabs" aria-label="符號分類"><span id="nk-groups"></span><button type="button" data-nk-mode="english" title="英文／數字鍵盤（再按一次回到符號）" aria-label="英文／數字鍵盤">A</button><button type="button" data-nk-mode="zhuyin" title="注音鍵盤（再按一次回到符號）" aria-label="注音鍵盤">ㄅ</button></nav>
          <div class="nk-body"><section id="nk-symbols"><div id="nk-symbol-grid"></div></section>
          <section id="nk-english" hidden><div id="nk-english-grid"></div></section>
          <section id="nk-zhuyin" hidden><div class="nk-composition-row"><output id="nk-composition" aria-label="注音組字"></output><button type="button" data-nk-action="clear-phonetic">清除</button><button type="button" data-nk-action="literal-phonetic" title="直接輸入注音符號">注音原字</button><span class="nk-candidate-controls"><button type="button" id="nk-candidate-prev" data-nk-action="candidate-prev" aria-label="上一頁候選字" title="上一頁候選字">‹</button><span id="nk-candidate-page"></span><button type="button" id="nk-candidate-next" data-nk-action="candidate-next" aria-label="下一頁候選字" title="下一頁候選字">›</button></span></div><div id="nk-candidates" class="nk-candidates" role="group"></div><div id="nk-phonetic-grid"></div></section>
</div>
          <div id="nk-status" role="status" aria-live="polite"></div><button type="button" id="nk-resize-handle" aria-label="調整鍵盤大小" title="拖曳縮放鍵盤；雙擊還原大小；方向鍵也可調整"></button></div>`;
        // A sibling avoids sending custom-symbol form input through note autosave.
        // Its stacking order stays below the later image/table/link dialogs.
        modal.after(panel);
        $('nk-groups').append(button('我的',{nkGroup:'mine'},'釘選的和最近用過的'));
        for(const [key,value]of Object.entries(symbolGroups))$('nk-groups').append(button(value.name,{nkGroup:key},value.title||value.name));
        window.addEventListener('pointerdown',event=>{pointer={x:event.clientX,y:event.clientY};},true);
        panel.addEventListener('pointerleave',()=>{if(waitingRender)redrawMine();});
        for(const [name,text,label] of [['backspace','⌫','退格'],['delete','Del','刪除下一字'],['space','空白','空白'],['enter','↵','換行／注音選字'],['left','←','游標往左'],['right','→','游標往右'],['undo','↶','復原'],['redo','↷','重做']]){commands[name]=button(text,{nkAction:name},label);commands[name].className='nk-command';}
        phoneticRows.forEach((values,i)=>{const row=document.createElement('div');row.className='nk-key-row nk-letter-row';values.forEach((c,j)=>{const key=button(c,{nkPhonetic:c},'注音 '+c);const hint=document.createElement('small');hint.textContent=phoneticHints[i][j];key.append(hint);row.append(key);});$('nk-phonetic-grid').append(row);});
        const tone=button('一聲',{nkPhonetic:'ˉ'},'注音一聲（ˉ）');tone.className='nk-command';$('nk-phonetic-grid').lastChild.prepend(tone);
        const spaceRow=document.createElement('div');spaceRow.className='nk-key-row nk-space-row';$('nk-phonetic-grid').append(spaceRow);
        trigger=button('',{toolLabel:'注音／符號鍵盤',toolDetail:'也可以在編輯區按兩次右鍵'},'開啟／關閉浮動鍵盤（也可按兩次右鍵）');trigger.innerHTML='<i class="fas fa-keyboard" aria-hidden="true"></i>';trigger.removeAttribute('title');trigger.id='note-keyboard-toggle';trigger.setAttribute('aria-controls',panel.id);trigger.setAttribute('aria-expanded','false');modal.querySelector('.editor-more').before(trigger);
        trigger.addEventListener('pointerdown',event=>{if(event.button===0){captureTarget();event.preventDefault();}});trigger.addEventListener('click',()=>{if(shown&&!panel.hidden)hide();else show();});
        const toggleContext=event=>{if(event.shiftKey||!available()||panel.contains(event.target)&&event.target.closest('input,textarea,select'))return;event.preventDefault();if(shown&&!panel.hidden){captureTarget();hide();restoreTarget();}else show(event);};
        modal.addEventListener('contextmenu',toggleContext);panel.addEventListener('contextmenu',toggleContext);
        modal.addEventListener('pointerdown',event=>{if(event.button===2)captureTarget();},true);
        for(const type of ['select','input','keyup','pointerup','focus'])title.addEventListener(type,()=>{if(shown)captureTarget();});
        document.addEventListener('selectionchange',()=>{if(shown&&!drag&&!sizing&&!panel.contains(document.activeElement)){captureTarget();if(!ownEdit)paintScripts();}});
        modal.addEventListener('compositionstart',()=>physicalComposing=true,true);modal.addEventListener('compositionend',()=>{physicalComposing=false;captureTarget();},true);
        panel.addEventListener('pointerdown',event=>{
            if(event.button!==0||event.isPrimary===false||event.target.closest('input,textarea,select,#nk-resize-handle'))return;
            event.preventDefault();stopDrag();cancelNextClick=false;
            // 整理: a pinned key is moved to another place instead of the whole panel.
            const pin=arranging&&event.target.closest('[data-nk-pin]');if(pin){pinDrag={id:event.pointerId,x:event.clientX,y:event.clientY,node:pin,active:false};return;}
            const handle=event.target.closest('button')||panel;drag={id:event.pointerId,x:event.clientX,y:event.clientY,handle,active:false};handle.setPointerCapture(event.pointerId);
        });
        panel.addEventListener('click',event=>{if(cancelNextClick&&event.detail!==0){cancelNextClick=false;event.preventDefault();event.stopImmediatePropagation();}},true);panel.addEventListener('click',click);
        panel.addEventListener('keydown',event=>{if(event.target.id==='nk-custom-value'&&event.key==='Enter'&&!event.isComposing){event.preventDefault();saveCustom();}});
        const stopPinDrag=event=>{
            if(!pinDrag||event.pointerId!==pinDrag.id)return;const state=pinDrag;pinDrag=null;state.node.classList.remove('nk-moving');
            if(!state.active)return;cancelNextClick=event.type==='pointerup'&&panel.contains(event.target);pins.move(state.node.dataset.nkText,[...$('nk-pins').children].indexOf(state.node));renderSymbols();
        };
        for(const type of ['pointerup','pointercancel'])document.addEventListener(type,stopPinDrag);
        document.addEventListener('pointermove',event=>{
            if(pinDrag?.id===event.pointerId){
                if(!pinDrag.active){if(Math.hypot(event.clientX-pinDrag.x,event.clientY-pinDrag.y)<6)return;pinDrag.active=true;pinDrag.node.classList.add('nk-moving');}
                const over=document.elementFromPoint(event.clientX,event.clientY)?.closest?.('#nk-pins [data-nk-pin]');
                if(over&&over!==pinDrag.node){const keys=[...over.parentNode.children];if(keys.indexOf(over)>keys.indexOf(pinDrag.node))over.after(pinDrag.node);else over.before(pinDrag.node);}
                return;
            }
            if(drag?.id!==event.pointerId)return;if(!event.buttons){stopDrag(event);return;}
            const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
            if(!drag.active){if(Math.hypot(dx,dy)<6)return;const r=panel.getBoundingClientRect();drag.active=true;drag.left=r.left;drag.top=r.top;panel.classList.add('nk-dragging');}
            edge=edge.bottom!=null?{left:drag.left+dx,bottom:drag.top+dy+panel.offsetHeight}:{left:drag.left+dx,top:drag.top+dy};scheduleClamp();
        });
        for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,stopDrag);
        const sizeHandle=$('nk-resize-handle');
        sizeHandle.addEventListener('pointerdown',event=>{
            if(event.button!==0)return;event.preventDefault();stopDrag();cancelNextClick=false;
            const r=panel.getBoundingClientRect();sizing={id:event.pointerId,x:event.clientX,y:event.clientY,width:r.width,height:r.height,nextWidth:r.width};
            sizeHandle.setPointerCapture(event.pointerId);panel.classList.add('nk-resizing');
        });
        sizeHandle.addEventListener('pointermove',event=>{if(sizing?.id!==event.pointerId)return;const s=sizing,dx=event.clientX-s.x,dy=(event.clientY-s.y)*(edge.bottom!=null?-1:1);s.nextWidth=s.width*(1+(dx*s.width+dy*s.height)/(s.width*s.width+s.height*s.height));scheduleClamp();});
        for(const type of ['pointerup','pointercancel','lostpointercapture'])sizeHandle.addEventListener(type,stopSizing);
        sizeHandle.addEventListener('dblclick',()=>{stopSizing();applySize(defaultWidth);reposition();preferences.width=panelWidth;savePreferences();});
        sizeHandle.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(event.key))return;event.preventDefault();event.stopPropagation();applySize(event.key==='Home'?defaultWidth:panelWidth+(['ArrowLeft','ArrowUp'].includes(event.key)?-20:20));reposition();preferences.width=panelWidth;savePreferences();});
        window.addEventListener('blur',()=>{stopDrag();stopSizing();});
        const viewportChanged=()=>{applySize();scheduleClamp();};window.addEventListener('resize',viewportChanged);window.visualViewport?.addEventListener('resize',viewportChanged);
        new ResizeObserver(scheduleClamp).observe(panel);new MutationObserver(modalChanged).observe(modal,{attributes:true,attributeFilter:['class','inert']});
        document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing&&shown&&!panel.hidden&&available()){event.preventDefault();event.stopPropagation();hide();restoreTarget();}},true);
        const firstPull=()=>setTimeout(()=>{void recentSync.pull();void pins.pull();},3000);
        if(window.noteDriveStartupComplete)firstPull();else window.addEventListener('note-drive-state',function once(event){if(event.detail?.loaded){removeEventListener('note-drive-state',once);firstPull();}});
        window.addEventListener('storage',event=>{if(event.key===storageKey){readPreferences();if(!sizing){applySize(preferences.width);scheduleClamp();}redrawMine();}if(event.key==='nd-keyboard-pins'){pins.load();redrawMine();}});
        render();
    }
    return {initialize};
})();
/* Source: 96-gallery-converter.js */
/* One-time conversion: move images from the old separate image area (gallery) into
 * the note text, at the end of each note — exactly what pressing「移入文字」on every
 * image does, using that same code path. Image totals are counted before and after;
 * if they differ the run stops and nothing more is changed. */
const noteGalleryConverter = (() => {
    'use strict';
    let running = false;
    const inlineCount = html => (String(html || '').match(/<img\b/gi) || []).length;
    const waitFor = async (test, ms = 30000) => {
        const end = Date.now() + ms;
        while (!test()) {if (Date.now() > end) throw new Error('等待逾時'); await new Promise(r => setTimeout(r, 60));}
    };
    function pending() {return notesData.filter(note => collectLegacyGalleryImages(note).length);}
    function totals() {
        let gallery = 0, inline = 0;
        for (const note of notesData) {gallery += collectLegacyGalleryImages(note).length; inline += inlineCount(note.text);}
        return {gallery, inline, all: gallery + inline};
    }
    async function convertNote(note) {
        const modal = document.getElementById('noteModal');
        await openEditModal(note.id);
        await waitFor(() => modal.classList.contains('active') && editingNoteId === note.id);
        const expected = collectLegacyGalleryImages(note).length;
        await waitFor(() => currentPastedImages.length === expected, 10000);
        while (currentPastedImages.length) {
            const before = currentPastedImages.length;
            savedEditorRange = null;            // insert at the end of the note text
            await window.moveGalleryImageInline(0);
            if (currentPastedImages.length >= before) throw new Error('「' + (note.title || notePlainText(note.text).slice(0, 20)) + '」的圖片尚未讀取完成，請稍後再試。');
        }
        saveNote();
        await waitFor(() => !modal.classList.contains('active'));
    }
    async function run(onProgress = () => {}) {
        if (running) return;
        if (noteDriveServer.isReadOnly()) throw new Error('目前是唯讀檢查模式，請先開啟編輯。');
        if (previewModeBlocksEditing()) throw new Error('請先關閉「預覽模式」再轉換。');
        running = true;
        try {
            await notePersistence.flush();
            const list = pending(), before = totals();
            let done = 0;
            for (const note of list) {
                const expectedAfter = inlineCount(note.text) + collectLegacyGalleryImages(note).length;
                await convertNote(note);
                const saved = notesData.find(n => n.id === note.id);
                if (!saved || collectLegacyGalleryImages(saved).length || inlineCount(saved.text) !== expectedAfter)
                    throw new Error('轉換「' + (note.title || notePlainText(note.text).slice(0, 20)) + '」後圖片數不符，已停止；這則筆記可從「紀錄與還原 → 筆記版本」還原。');
                onProgress(++done, list.length);
            }
            await notePersistence.flush();
            const after = totals();
            if (after.gallery !== 0 || after.all !== before.all) throw new Error('圖片總數不符（轉換前 ' + before.all + '、轉換後 ' + after.all + '），請從「紀錄與還原 → 筆記版本」還原並回報。');
            return {notes: list.length, images: before.gallery, total: after.all};
        } finally {running = false;}
    }
    function initialize() {
        const button = document.getElementById('drive-gallery-convert'), message = document.getElementById('drive-message');
        if (!button) return;
        const refresh = () => {
            if (!document.getElementById('drive-tools')?.open) return;
            const count = pending().length;
            button.hidden = !count;
            button.textContent = '把舊圖片區移進文字（' + count + ' 則）';
            button.disabled = running || noteDriveServer.isReadOnly();
            button.title = noteDriveServer.isReadOnly() ? '唯讀檢查模式下不能轉換' : '';
        };
        window.addEventListener('note-drive-state', refresh);
        document.getElementById('drive-tools')?.addEventListener('toggle', refresh);
        button.onclick = async () => {
            const list = pending(), images = list.reduce((n, note) => n + collectLegacyGalleryImages(note).length, 0);
            if (!confirm('要把 ' + list.length + ' 則筆記、共 ' + images + ' 張舊圖片區的圖片，移到各自筆記文字的最後面嗎？\n\n效果和在編輯畫面逐張按「移入文字」一樣，畫記也會保留。轉換前後會核對圖片總數。')) return;
            button.disabled = true;
            try {
                const result = await run((done, total) => {message.textContent = '正在轉換舊圖片區：' + done + '／' + total + ' 則…';});
                message.textContent = '轉換完成：' + result.notes + ' 則筆記、' + result.images + ' 張圖片已移進文字；全部圖片共 ' + result.total + ' 張，數量一致。';
            } catch (error) {
                message.textContent = error.message;
            } finally {refresh();}
        };
        refresh();
    }
    return {initialize, run, pending, totals};
})();
/* Source: 97-linked-images.js */
/* Some older notes show pictures straight from another website (for example
 * <img src="https://img.yamol.tw/...">). They disappear if that site removes them.
 * This tool downloads each one (directly, or through the owner's image proxy) and
 * stores it with the note, using the normal editor and save path. Images that cannot
 * be downloaded keep their link and are listed. */
const noteLinkedImages = (() => {
    'use strict';
    let running = false;
    const isLinked = src => /^https?:\/\//i.test(String(src || '').trim());
    const imagesIn = html => [...new DOMParser().parseFromString(String(html || ''), 'text/html').querySelectorAll('img')].map(i => i.getAttribute('src') || '');
    const linkedIn = html => imagesIn(html).filter(isLinked);
    const waitFor = async (test, ms = 30000) => {
        const end = Date.now() + ms;
        while (!test()) {if (Date.now() > end) throw new Error('等待逾時'); await new Promise(r => setTimeout(r, 60));}
    };
    const label = note => '「' + (note.title || notePlainText(note.text).slice(0, 20) || '未命名') + '」';
    function pending() {return notesData.filter(note => linkedIn(note.text).length);}
    // Cheap text scan (no HTML parsing): this runs whenever the save status changes.
    const LINKED = /<img\b[^>]*?\ssrc\s*=\s*["']\s*https?:\/\//gi;
    function count() {return notesData.reduce((n, note) => n + (String(note.text || '').match(LINKED) || []).length, 0);}

    /* The editor treats a downloaded copy as "the same image" as its web link (so it
       never stores duplicates), which means swapping it in the editor is not saved.
       So the note's HTML is updated directly and saved through the normal autosave. */
    async function storeNote(note, failures) {
        const urls = [...new Set(linkedIn(note.text))], ready = new Map();
        for (const url of urls) {
            try {
                const data = await noteExternalImages.resolve(url);
                if (!/^data:image\//.test(data)) throw new Error('不是圖片');
                ready.set(url, data);
            } catch (error) {failures.push({note: label(note), url, message: error.message});}
        }
        if (!ready.size) return 0;
        const current = notesData.find(n => n.id === note.id);
        if (!current) return 0;
        const template = document.createElement('template');
        template.innerHTML = current.text;
        let changed = 0;
        for (const image of template.content.querySelectorAll('img')) {
            const data = ready.get(image.getAttribute('src'));
            if (!data) continue;
            image.setAttribute('src', data); image.removeAttribute('srcset'); changed++;
        }
        if (!changed) return 0;
        const before = imagesIn(current.text).length, linkedBefore = linkedIn(current.text).length;
        const next = {...current, text: template.innerHTML, updatedAt: new Date().toISOString()};
        if (imagesIn(next.text).length !== before) throw new Error(label(note) + '處理後圖片數不符，已停止。');
        notesData[notesData.indexOf(current)] = next;
        return linkedBefore - linkedIn(next.text).length;
    }
    async function run(onProgress = () => {}) {
        if (running) return;
        if (noteDriveServer.isReadOnly()) throw new Error('目前是唯讀檢查模式，請先開啟編輯。');
        if (previewModeBlocksEditing()) throw new Error('請先關閉「預覽模式」再執行。');
        running = true;
        try {
            await notePersistence.flush();
            const list = pending(), total = count(), failures = [];
            let stored = 0, done = 0;
            if (document.getElementById('noteModal').classList.contains('active')) throw new Error('請先關閉正在編輯的筆記。');
            for (const note of list) {
                stored += await storeNote(note, failures);
                onProgress(++done, list.length, stored, total);
                if (done % 10 === 0) {autoSave(100); await notePersistence.flush();}
            }
            autoSave(100);
            await notePersistence.flush();
            filterNotes();
            return {notes: list.length, total, stored, failures};
        } finally {running = false;}
    }
    function initialize() {
        const button = document.getElementById('drive-linked-images'), message = document.getElementById('drive-message');
        if (!button) return;
        const refresh = () => {
            if (!document.getElementById('drive-tools')?.open) return;   // only needed while the panel is open
            const n = count();
            button.hidden = !n;
            button.textContent = '把連結圖片存進雲端（' + n + ' 張）';
            button.disabled = running || noteDriveServer.isReadOnly();
            button.title = noteDriveServer.isReadOnly() ? '唯讀檢查模式下不能執行' : '';
        };
        window.addEventListener('note-drive-state', refresh);
        document.getElementById('drive-tools')?.addEventListener('toggle', refresh);
        button.onclick = async () => {
            const n = count();
            if (!confirm('有 ' + n + ' 張圖片目前只是連到其他網站（例如阿摩）。\n要把它們下載並存進你的 Google Drive 嗎？\n\n存好後，就算原網站刪掉圖片，筆記裡的圖也還在。下載不到的圖會保留原連結並列出來。')) return;
            button.disabled = true;
            try {
                const result = await run((done, total, stored) => {message.textContent = '正在儲存連結圖片：' + done + '／' + total + ' 則筆記，已存 ' + stored + ' 張…';});
                message.textContent = '完成：' + result.stored + '／' + result.total + ' 張連結圖片已存進雲端。' +
                    (result.failures.length ? ' 有 ' + result.failures.length + ' 張下載不到，保留原連結：' + result.failures.slice(0, 5).map(f => f.note + '（' + f.message + '）').join('、') + (result.failures.length > 5 ? '…' : '') : '');
                window.noteLinkedImageFailures = result.failures;
            } catch (error) {
                message.textContent = error.message;
            } finally {refresh();}
        };
        refresh();
    }
    return {initialize, run, pending, count};
})();
/* Source: 98-appearance.js */
/* Appearance: light / dark / follow the device, and the phone bottom bar that tucks
 * away while reading. The chosen theme is applied before the page draws (index.html). */
const noteAppearance = (() => {
    'use strict';
    const KEY = 'nd-theme';
    const media = window.matchMedia?.('(prefers-color-scheme: dark)');
    const read = () => {try {return localStorage.getItem(KEY) || 'light';} catch (_) {return 'light';}};   // default: same look as before
    function apply(choice = read()) {
        const dark = choice === 'dark' || (choice === 'system' && media?.matches);
        document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    }
    function setupSetting() {
        const tools = document.getElementById('drive-tools');
        if (!tools || document.getElementById('site-theme')) return;
        const row = document.createElement('label');
        row.className = 'site-appearance';
        row.innerHTML = '外觀 <select id="site-theme"><option value="light">淺色</option><option value="dark">深色</option><option value="system">跟隨裝置</option></select>';
        tools.querySelector('.drive-actions')?.before(row);
        const select = row.querySelector('select');
        select.value = read();
        select.onchange = () => {try {localStorage.setItem(KEY, select.value);} catch (_) {} apply(select.value);};
    }
    /* Reading size and line spacing: only how notes look in the list, never the notes
       themselves. The whole note is scaled, so pictures and text keep their proportions. */
    const READING = {zoom: ['nd-reading-zoom', '1'], line: ['nd-reading-line', 'normal']};
    const readSetting = name => {try {return localStorage.getItem(READING[name][0]) || READING[name][1];} catch (_) {return READING[name][1];}};
    function applyReading() {
        const root = document.documentElement, zoom = readSetting('zoom'), line = readSetting('line');
        if (zoom === '1') delete root.dataset.readingZoom; else {root.dataset.readingZoom = zoom; root.style.setProperty('--reading-zoom', zoom);}
        if (line === 'normal') delete root.dataset.readingLine; else root.dataset.readingLine = line;
    }
    function setupReading() {
        const tools = document.getElementById('drive-tools');
        if (!tools || document.getElementById('site-reading-zoom')) return;
        const row = document.createElement('div');
        row.className = 'site-appearance site-reading';
        row.innerHTML = '<label>閱讀字體 <select id="site-reading-zoom"><option value="0.9">小</option><option value="1">標準</option><option value="1.15">大</option><option value="1.3">特大</option><option value="1.5">超大</option></select></label>' +
            '<label>行距 <select id="site-reading-line"><option value="normal">標準</option><option value="wide">寬</option><option value="wider">更寬</option></select></label>' +
            '<span class="site-reading-hint">只改變閱讀時的大小，不會改到筆記內容</span>';
        (document.querySelector('.site-appearance') || tools.querySelector('.drive-actions'))?.after(row);
        for (const name of ['zoom', 'line']) {
            const select = row.querySelector('#site-reading-' + name);
            select.value = readSetting(name);
            select.onchange = () => {try {localStorage.setItem(READING[name][0], select.value);} catch (_) {} applyReading();};
        }
    }
    /* Only a finger that moves over the note hides the bar. Turning a page also scrolls (to the start of the note), and
       then the page buttons must stay where they are, ready for the next tap. */
    function setupDock() {
        let lastY = window.scrollY, ticking = false, movedAt = -1e6;
        const moved = event => {if (!event.target?.closest?.('#note-reader-dock')) movedAt = performance.now();};
        for (const type of ['touchmove', 'wheel']) window.addEventListener(type, moved, {passive: true, capture: true});
        window.addEventListener('pointerdown', event => {if (event.target?.closest?.('#note-reader-dock')) movedAt = -1e6;}, {passive: true, capture: true});
        window.addEventListener('scroll', () => {
            if (ticking) return; ticking = true;
            requestAnimationFrame(() => {
                ticking = false;
                const y = window.scrollY, phone = window.innerWidth <= 650, byHand = performance.now() - movedAt < 1600;
                if (byHand) movedAt = Math.max(movedAt, performance.now() - 1200);   // the glide after the finger is lifted
                const nearBottom = window.innerHeight + y >= document.documentElement.scrollHeight - 80;
                if (!phone || y < 120 || nearBottom || !byHand) document.body.classList.remove('note-dock-tucked');
                else if (y > lastY + 6) document.body.classList.add('note-dock-tucked');
                else if (y < lastY - 6) document.body.classList.remove('note-dock-tucked');
                lastY = y;
            });
        }, {passive: true});
    }
    /* Phone: the search box and toolbar at the top slide away while the finger scrolls down and come back on the
       way up. Only for finger scrolling: jumps to a note measure the free space and must not see it change. */
    function setupTopBar() {
        let lastY = window.scrollY, turn = window.scrollY, touchedAt = 0;
        const show = () => document.body.classList.remove('note-top-tucked');
        const touch = () => {touchedAt = performance.now();};
        for (const type of ['touchstart', 'touchmove', 'touchend']) window.addEventListener(type, touch, {passive: true, capture: true});
        window.addEventListener('scroll', () => {
            const y = window.scrollY, down = y > lastY;
            if (innerWidth > 650 || y < 90) {show(); lastY = turn = y; return;}
            if (performance.now() - touchedAt > 1600) {lastY = turn = y; return;}
            touchedAt = Math.max(touchedAt, performance.now() - 1200);   // the glide after the finger is lifted
            if (down ? turn > lastY : turn < lastY) turn = lastY;        // changed direction here
            if (down && y - turn > 28) document.body.classList.add('note-top-tucked');
            else if (!down && turn - y > 18) show();
            lastY = y;
        }, {passive: true});
        document.getElementById('search-input')?.addEventListener('focus', show);
    }
    const showTopBar = () => document.body.classList.remove('note-top-tucked');
    function initialize() {
        apply();
        media?.addEventListener?.('change', () => apply());
        setupSetting();
        applyReading();
        setupReading();
        setupDock();
        setupTopBar();
    }
    return {initialize, apply, showTopBar};
})();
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
/* Source: 99-ask-inbox.js */
/* 題目暫存區: questions that were asked to Google's AI (question, picture, answer), waiting to be turned into notes.
 * They arrive from the bookmark「存到筆記」(through ask.html), from the 小幫手 extension or from the paste form here.
 * Pictures alone come from the iPhone's photo album (捷徑「丟進暫存區」→ tools/photo-inbox.gs → the Drive folder); pictures
 * that were shared together are one question (`file.photos`).
 * One Drive file per item (js/drive-server.js → ask), so devices never overwrite each other; shared code in js/ask-box.js.
 * 放成摺疊筆記／加到現有的筆記 fill the normal editor: question and pictures as they are, the AI's answer inside a 摺疊區
 * 「AI 回答（待確認）」, so it stays apart from the owner's own words. He looks, adds what he wants and saves. */
const noteAskInbox = (() => {
    'use strict';
    const box = window.NoteAskBox, LIST = 'nd-ask-list', NEXT = 'nd-ask-next', MARKS = 'nd-ask-marks';
    const $ = id => document.getElementById(id);
    const currentBook = () => String(noteDriveBoot?.book || '');
    const isDone = file => file.done >= file.turns;
    const readJson = (key, empty) => {try {return JSON.parse(localStorage.getItem(key) || 'null') ?? empty;} catch (_) {return empty;}};
    const writeJson = (key, value) => {try {localStorage.setItem(key, JSON.stringify(value));} catch (_) {}};
    let files = readJson(LIST, []), waiting = [], loadedAt = 0, pulling = null, opened = '', view = 'list', picking = '', showDone = false, form = null, pending = null, problem = '';
    const items = new Map();   // fileId → item (its text and pictures)
    /* done-marks that Drive does not have yet: kept in memory, and on this device in case the page is closed first */
    const marks = readJson(MARKS, {});

    /* ---------- the list ---------- */
    /* Only pictures: the item is put together here (small copies are kept on this device, the originals stay in Drive). */
    async function photoItem(file) {
        const images = [];
        for (const id of file.photos) {
            const blob = await noteDriveServer.ask.picture(id);
            try {const p = await box.picture(await box.showable(blob)); images.push({src: p.src, w: p.w, h: p.h, ...(p.blob ? {file: id} : {})});}
            catch (error) {if (/讀取失敗/.test(error.message)) throw error; images.push({src: unreadable(), w: 480, h: 160, file: id, broken: true});}
        }
        return {v: 1, id: file.id, from: 'photos', url: '', title: images.length + ' 張圖片', savedAt: file.createdAt, turns: [{q: '', images, a: ''}]};
    }
    function unreadable() {
        const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d'); canvas.width = 480; canvas.height = 160;
        ctx.fillStyle = '#f1f5f3'; ctx.fillRect(0, 0, 480, 160); ctx.fillStyle = '#71827a'; ctx.font = '24px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('這張圖片打不開', 240, 88);
        return canvas.toDataURL('image/png');
    }
    async function load(file) {
        const known = items.get(file.fileId);
        if (known && known.sum === file.sum && known.turns.length === file.turns) return known;
        let item = await box.store.get('items', file.fileId).catch(() => null);
        if (!item || item.sum !== file.sum || item.turns.length !== file.turns) {
            item = file.photos ? await photoItem(file) : await noteDriveServer.ask.read(file.fileId);
            if (!Array.isArray(item?.turns)) throw new Error('這一題的內容讀不出來。');
            item.sum = file.sum;
            void box.store.put('items', file.fileId, item).catch(() => {});
        }
        items.set(file.fileId, item);
        return item;
    }
    /* What is in Drive now. Without a valid sign-in nothing is asked (no Google window by itself). */
    function pull({force = false, gap = 60000} = {}) {
        if (pulling) return pulling;
        if (!box.canSend() || !force && Date.now() - loadedAt < gap) {void readWaiting(); return Promise.resolve();}
        pulling = (async () => {
            try {
                if ((await box.waiting()).length) await box.send();
                await sendMarks();
                const next = await noteDriveServer.ask.list();
                next.sort((a, b) => b.createdAt - a.createdAt).forEach(f => {if (f.fileId in marks) f.done = marks[f.fileId];});
                const changed = JSON.stringify(next) !== JSON.stringify(files) || !loadedAt;
                files = next; loadedAt = Date.now(); problem = ''; writeJson(LIST, files);
                const keep = new Set(files.map(f => f.fileId));
                for (const key of await box.store.keys('items').catch(() => [])) if (!keep.has(key)) {items.delete(key); void box.store.remove('items', key).catch(() => {});}
                await readWaiting(changed);
                if (isOpen()) await fill();
            } catch (error) {problem = error.message; if (isOpen()) status();}
            finally {pulling = null;}
        })();
        return pulling;
    }
    async function readWaiting(changed = false) {
        const next = await box.waiting(), differs = next.map(e => e.id).join() !== waiting.map(e => e.id).join();
        waiting = next;
        if (differs || changed) {paintDot(); if (isOpen()) render();}
    }
    /* Load what the open window shows (newest first, a few at a time). */
    async function fill() {
        const list = files.filter(f => items.get(f.fileId)?.sum !== f.sum && (!isDone(f) || showDone));
        let n = 0, failed = 0;
        await Promise.all(Array.from({length: 4}, async () => {
            while (n < list.length && isOpen()) {const file = list[n++]; try {await load(file); paintItem(file.fileId);} catch (_) {failed++;}}
        }));
        if (failed && isOpen()) {problem = '有 ' + failed + ' 題還讀不到，請稍後再打開。'; status();}
    }
    function paintDot() {
        const dot = $('dock-ask')?.querySelector('.dock-ask-count'); if (!dot) return;
        const n = files.filter(f => !isDone(f)).length + waiting.length;
        dot.textContent = n > 99 ? '99+' : String(n); dot.hidden = !n;
        $('dock-ask').setAttribute('aria-label', '題目暫存區' + (n ? '，' + n + ' 題' : ''));
    }

    /* ---------- the window ---------- */
    const isOpen = () => !!$('askModal')?.classList.contains('active');
    const dayOf = ms => {const d = new Date(ms), now = new Date(), same = (a, b) => a.toDateString() === b.toDateString();
        return same(d, now) ? '今天' : same(d, new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)) ? '昨天' : (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate();};
    const picturesOf = item => item.turns.flatMap(t => t.images || []);
    const answered = item => item.turns.some(t => t.a);
    function headHtml(item, meta) {
        const first = picturesOf(item)[0];
        return (first ? '<img class="ask-thumb" src="' + escapeAttribute(noteSafeContent.url(first.src, true)) + '" alt="" loading="lazy">' : '<span class="ask-thumb ask-thumb-text" aria-hidden="true">題</span>') +
            '<span class="ask-head-text"><span class="ask-title">' + escapeHtml(item.title || '（沒有文字的題目）') + '</span><span class="ask-meta">' + escapeHtml(meta) + '</span></span>' +
            '<svg class="ask-arrow" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>';
    }
    const timeOf = ms => new Date(ms).toLocaleTimeString('zh-TW', {hour: '2-digit', minute: '2-digit', hour12: false});
    const metaOf = (item, extra = '') => item.from === 'photos' ? dayOf(item.savedAt) + ' ' + timeOf(item.savedAt) + '・從相簿丟進來' : [dayOf(item.savedAt || Date.now()), item.turns.length > 1 ? item.turns.length + ' 個問答' : '', answered(item) ? '' : '還沒有回答', extra].filter(Boolean).join('・');
    function bodyHtml(file, item) {
        const many = item.turns.length > 1, books = noteDriveBoot?.books || [];
        let html = item.rough ? '<p class="ask-rough">這一題存的時候，Google 頁面的樣子和平常不一樣，所以先存下整頁的文字。請對照原本的頁面看有沒有少；告訴 Claude，可以把讀取方式修好。</p>' : '';
        item.turns.forEach((turn, i) => {
            html += '<section class="ask-turn">' + (many ? '<label class="ask-turn-pick"><input type="checkbox" data-ask-turn="' + i + '"' + (i >= file.done || isDone(file) ? ' checked' : '') + '> 第 ' + (i + 1) + ' 個問答' + (i < file.done && !isDone(file) ? '（之前整理過）' : '') + '</label>' : '') +
                (turn.q && (many || turn.q.length > 60 || turn.q.includes('\n')) ? '<div class="ask-question">' + escapeHtml(turn.q) + '</div>' : '') +
                (turn.images?.length ? '<div class="ask-pictures">' + turn.images.map((p, n) => '<button type="button" data-ask-picture="' + i + ',' + n + '" aria-label="看大圖"><img src="' + escapeAttribute(noteSafeContent.url(p.src, true)) + '" alt="題目圖片" loading="lazy"></button>').join('') + '</div>' : '') +
                (turn.a ? '<div class="ask-answer-label">AI 回答，待確認</div><div class="ask-answer">' + sanitizeNoteHtml(box.clean(turn.a)) + '</div>' : '') + '</section>';
        });
        html += '<div class="ask-actions">';
        if (picking === file.fileId) html += '<div class="ask-picker"><label class="ask-label" for="ask-find">加到哪一則筆記？</label><input type="search" id="ask-find" placeholder="輸入筆記裡的字" autocomplete="off"><div class="ask-found" id="ask-found"></div>' +
            '<div class="ask-buttons"><button type="button" class="ask-button" data-ask="pick-cancel">取消</button></div></div>';
        // One quiet row: a single coloured button; everything that is not needed each time is behind ⋯ (openMenu).
        else html += '<button type="button" class="ask-button ask-main" data-ask="new">' + (answered(item) ? '放成摺疊筆記' : '變成新筆記') + '</button><button type="button" class="ask-plain" data-ask="append">加到<span class="ask-long">現有的</span>筆記</button><span class="ask-space"></span>' +
            '<select class="ask-book" data-ask-book aria-label="放到哪個科目">' + books.map(b => '<option value="' + escapeAttribute(b.id) + '"' + (b.id === currentBook() ? ' selected' : '') + '>' + escapeHtml(b.title) + '</option>').join('') + '</select>' +
            '<button type="button" class="ask-plain ask-dots" data-ask="menu" aria-label="更多" aria-haspopup="true" aria-expanded="false"><svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5.5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="18.5" cy="12" r="1.7"/></svg></button>';
        return html + '</div>';
    }
    function itemHtml(file) {
        const item = items.get(file.fileId), open = opened === file.fileId;
        if (!item) return '<li class="ask-item ask-loading" data-ask-id="' + escapeAttribute(file.fileId) + '"><div class="ask-head"><span class="ask-thumb" aria-hidden="true"></span><span class="ask-head-text"><span class="ask-title">讀取中…</span></span></div></li>';
        return '<li class="ask-item' + (open ? ' ask-open' : '') + '" data-ask-id="' + escapeAttribute(file.fileId) + '"><button type="button" class="ask-head" data-ask="toggle" aria-expanded="' + open + '">' +
            headHtml(item, metaOf(item, file.done && !isDone(file) ? '有新的問答' : '')) + '</button>' + (open ? '<div class="ask-body">' + bodyHtml(file, item) + '</div>' : '') + '</li>';
    }
    const waitingHtml = entry => '<li class="ask-item" data-ask-waiting="' + escapeAttribute(entry.id) + '"><div class="ask-head">' + headHtml(entry.item, '還在這台裝置，上傳後就能整理') .replace(/<svg[\s\S]*$/, '') +
        '<button type="button" class="ask-button ask-danger" data-ask="drop">刪除</button></div></li>';
    function render() {
        const list = $('ask-list'); if (!list || view !== 'list') return;
        closeMenu();
        const top = list.scrollTop, fresh = files.filter(f => !isDone(f)), done = files.filter(isDone);
        list.innerHTML = (fresh.length || waiting.length ? '<ul>' + waiting.map(waitingHtml).join('') + fresh.map(itemHtml).join('') + '</ul>' : emptyHtml()) +
            (done.length ? '<div class="ask-done"><button type="button" class="ask-done-toggle" data-ask="show-done" aria-expanded="' + showDone + '">已整理（' + done.length + '）</button>' +
                (showDone ? '<button type="button" class="ask-done-clear" data-ask="clear-done">全部刪除</button><ul>' + done.map(itemHtml).join('') + '</ul>' : '') + '</div>' : '');
        list.scrollTop = top;
        if (picking) startPicker();
        status();
    }
    const emptyHtml = () => !loadedAt && !files.length && box.canSend() ? '<p class="ask-empty">讀取中…</p>' : '<div class="ask-empty"><p><b>還沒有題目。</b></p><p>先在 Google「AI 模式」問，回答出來後從那一頁存過來：</p><ul><li><b>iPhone</b>：點網址列 → 打「存到」→ 點「存到筆記」。</li><li><b>電腦</b>：點書籤列的「存到筆記」，或按 🛍 小幫手。</li></ul><p>只有圖片：在 iPhone 的相簿選圖片 → 分享 → 「丟進暫存區」。</p><p>第一次使用，請按右下角的「怎麼設定」。</p></div>';
    function paintItem(fileId) {
        const node = $('ask-list')?.querySelector('[data-ask-id="' + CSS.escape(fileId) + '"]'), file = files.find(f => f.fileId === fileId);
        if (!node || !file) return;
        const made = document.createElement('template'); made.innerHTML = itemHtml(file); node.replaceWith(made.content);
        if (picking === fileId) startPicker();
    }
    function status() {
        const line = $('ask-status'); if (!line) return;
        const n = files.filter(f => !isDone(f)).length + waiting.length;
        line.textContent = problem ? problem : !box.canSend() ? (navigator.onLine === false ? '沒有網路，先顯示這台裝置記得的。' : 'Google 連線已過期，重新連線後會更新。') : n ? n + ' 題還沒整理' : '';
        $('ask-reconnect').hidden = navigator.onLine === false || noteAuth.hasToken();
        const installed = document.documentElement.dataset.ndShopHelper || '';
        $('ask-helper').textContent = installed && latestHelper && installed !== latestHelper ? '小幫手有新版，要更新' : '怎麼設定';
        $('ask-helper').classList.toggle('ask-helper-old', !!(installed && latestHelper && installed !== latestHelper));
    }
    let latestHelper = '';
    async function checkHelper() {
        if (latestHelper || !document.documentElement.dataset.ndShopHelper) return;
        try {latestHelper = (await (await fetch('extension/manifest.json?v=' + encodeURIComponent(noteDriveBoot.release))).json()).version || ''; status();} catch (_) {}
    }
    function setView(name) {
        view = name;
        $('ask-list').hidden = name !== 'list'; $('ask-paste-view').hidden = name !== 'paste'; $('ask-help').hidden = name !== 'help';
        $('ask-add').hidden = name !== 'list'; $('ask-back').hidden = name === 'list';
        if (name === 'list') render();
        if (name === 'paste') {
            form ||= box.form($('ask-paste-view'), {
                // Formulas in the pasted answer are kept (KaTeX, MathML), the same way as when pasting into a note.
                cleanHtml: html => {const math = noteMath.preparePaste(html); return math ? noteMath.finishPaste(box.clean(math.html), math.found) : box.clean(html);},
                onSaved: async () => {setView('list'); $('ask-list').scrollTop = 0; await readWaiting(true); await pull({force: true});}});
            if (matchMedia('(pointer: fine)').matches) form.focus();
        }
    }
    function open({id = '', step = ''} = {}) {
        const modal = $('askModal'); if (!modal) return;
        if (!isOpen()) {
            opened = id; picking = step === 'append' ? id : ''; setView('list');
            modal.classList.add('active');
            setTimeout(() => $('ask-title')?.focus({preventScroll: true}), 30);
            void checkHelper();
        }
        void fill(); void pull({force: true});
    }
    function close() {
        if (!isOpen()) return;
        closeMenu(); $('askModal').classList.remove('active'); picking = '';
        if (document.activeElement?.closest?.('#askModal')) document.activeElement.blur();
    }

    /* ---------- into a note ---------- */
    const escapeLines = text => String(text || '').split('\n').map(line => '<div>' + (line.trim() ? escapeHtml(line) : '<br>') + '</div>').join('');
    /* Answer → the way the editor writes text: one line per block, bold line for a heading. */
    function answerLines(html) {
        const root = document.createElement('div'); root.innerHTML = box.clean(html);
        root.querySelectorAll('h4').forEach(h => {const line = document.createElement('div'), bold = document.createElement('b'); bold.append(...h.childNodes); line.append(bold); h.replaceWith(...(h.previousElementSibling ? [Object.assign(document.createElement('div'), {innerHTML: '<br>'})] : []), line);});
        root.querySelectorAll('p').forEach(p => {const line = document.createElement('div'); line.append(...p.childNodes); p.replaceWith(line);});
        return root.innerHTML;
    }
    /* Original pictures (the item itself holds a smaller copy of the big ones). */
    async function originals(turns) {
        const out = [];
        for (const turn of turns) {
            const list = [];
            for (const p of turn.images || []) {
                if (p.broken) {showPreviewModeToast('有一張圖片打不開，沒有放進筆記。'); continue;}
                if (!p.file) {list.push(p.src); continue;}
                try {const blob = await box.showable(await noteDriveServer.ask.picture(p.file)); list.push(await readImageFile(new File([blob], 'picture', {type: /^image\//.test(blob.type) ? blob.type : 'image/jpeg'})));} catch (_) {list.push(p.src);}
            }
            out.push(list);
        }
        return out;
    }
    function putIntoEditor(turns, pictures, answers) {
        const editor = $('modal-text'), empty = !editor.textContent.trim() && !editor.querySelector('img,table');
        const parts = [];
        turns.forEach((turn, i) => {
            if (i) parts.push('<div><br></div>');
            if (turn.q) parts.push(escapeLines(turn.q));
            pictures[i].forEach((_, n) => parts.push('<div data-ask-slot="' + i + ',' + n + '"></div>'));
            if (answers && turn.a) parts.push(noteFolds.html('AI 回答（待確認）', answerLines(turn.a)));
        });
        noteEditorHistory.step();
        const tables = notePastedTables.prepare(parts.join('')), holder = document.createElement('div');
        holder.innerHTML = tables ? tables.html : parts.join('');
        const slots = new DOMParser().parseFromString(parts.join(''), 'text/html').querySelectorAll('[data-ask-slot]').length;
        [...holder.querySelectorAll('[data-ask-slot]')].slice(0, slots).forEach(slot => {
            const [i, n] = slot.dataset.askSlot.split(',').map(Number); slot.removeAttribute('data-ask-slot'); slot.append(createInlineImageElement(pictures[i][n]));
        });
        if (empty) editor.replaceChildren(); else holder.prepend(Object.assign(document.createElement('div'), {innerHTML: '<br>'}));
        const first = empty ? holder.firstElementChild : holder.children[1], nodes = [...holder.childNodes];
        editor.append(...nodes);
        if (tables) notePastedTables.finish(editor, tables.blocks);
        prepareInlineImagesInEditor(); prepareNoteTablesInEditor();
        editor.dispatchEvent(new InputEvent('input', {bubbles: true, inputType: 'insertFromPaste'}));
        noteEditorHistory.step();
        // Caret: end of the question, so he can write his own words right there.
        if (first?.isConnected) {
            const caret = document.createRange(); caret.selectNodeContents(first); caret.collapse(!empty);
            const selection = getSelection(); selection.removeAllRanges(); selection.addRange(caret); rememberEditorSelection();
            requestAnimationFrame(() => {if (!empty) first.scrollIntoView({block: 'start'}); else editor.scrollTop = 0;});
        }
    }
    async function toNote(file, {noteId = '', turnNumbers = null, answers = true} = {}) {
        const item = await load(file), numbers = (turnNumbers || item.turns.map((_, i) => i)).filter(i => item.turns[i]), turns = numbers.map(i => item.turns[i]);
        if (!turns.length) {showPreviewModeToast('請先勾選要放進筆記的問答。'); return;}
        const pictures = await originals(turns);
        close();
        if (noteId) await openEditModal(noteId); else openAddModal();
        if (!$('noteModal').classList.contains('active') || noteId && String(editingNoteId) !== String(noteId)) return;   // editing is not possible right now (a message was shown)
        putIntoEditor(turns, pictures, answers);
        pending = {file, book: currentBook()};
    }
    /* The editor was closed: the note is saved, so the question moves to 已整理. */
    async function editorClosed(event) {
        const job = pending; pending = null;
        if (!job || job.book !== currentBook()) return;
        const note = resolveLinkedNote(event.detail?.id); if (!note) return;
        await mark(job.file, job.file.turns);
        showPreviewModeToast('已存成筆記，題目移到「已整理」。');
        // More questions waiting: back to the list to go on; otherwise show the note.
        if (document.querySelector('.modal-overlay.active')) return;
        if (files.some(f => !isDone(f)) || waiting.length) {opened = ''; open();} else locateNote(note.id);
    }
    /* Marks made without a connection wait on this device. */
    async function mark(file, done) {
        const known = files.find(f => f.fileId === file.fileId); if (known) known.done = done;
        marks[file.fileId] = done; writeJson(LIST, files); writeJson(MARKS, marks);
        paintDot(); if (isOpen()) render();
        await sendMarks();
    }
    async function sendMarks() {
        if (!box.canSend()) return;
        for (const [fileId, done] of Object.entries(marks)) {
            try {await noteDriveServer.ask.mark(files.find(f => f.fileId === fileId)?.photos || fileId, done);} catch (error) {if (error.message && !/404/.test(error.message)) continue;}
            if (marks[fileId] === done) {delete marks[fileId]; writeJson(MARKS, marks);}
        }
    }
    async function remove(list, question) {
        if (!confirm(question)) return;
        try {
            for (const file of list) {
                const item = await load(file).catch(() => null);
                await noteDriveServer.ask.trash(file.photos || [file.fileId, ...(item ? picturesOf(item).map(p => p.file).filter(Boolean) : [])]);
                files = files.filter(f => f.fileId !== file.fileId); items.delete(file.fileId); void box.store.remove('items', file.fileId).catch(() => {});
            }
            if (!files.some(f => f.fileId === opened)) opened = '';
        } catch (error) {problem = '沒有刪除成功：' + error.message;}
        writeJson(LIST, files); paintDot(); render();
    }
    /* Another subject: open it first, then go on there. */
    function goToBook(book, next) {
        const select = $('drive-book'); if (!select || select.disabled) return;
        try {sessionStorage.setItem(NEXT, JSON.stringify({...next, book, at: Date.now()}));} catch (_) {}
        close(); select.value = book; select.dispatchEvent(new Event('change'));
        setTimeout(() => {if (select.value !== book && !select.disabled) showPreviewModeToast('這個科目還有內容在同步，等同步完成再切換。');}, 3000);
    }

    /* ---------- 加到現有的筆記: find the note ---------- */
    const COMMON = new Set('about after also answer before below correct does drug drugs each effect following from have hour incorrect into most none only other that their them then there these they this true false what when where which with would your'.split(' '));
    function suggestions(item) {
        const text = item.turns.map(t => t.q + ' ' + box.textOf(t.a).slice(0, 600)).join(' ').toLowerCase();
        const words = [...new Set(text.match(/[a-z][a-z-]{3,}/g) || [])].filter(w => !COMMON.has(w)).slice(0, 40), scores = new Map();
        for (const word of words) {
            const hits = notesData.filter(n => !n._type && searchableNoteText(n).includes(word));
            if (!hits.length || hits.length > Math.max(20, notesData.length * .1)) continue;
            for (const note of hits) scores.set(note, (scores.get(note) || 0) + 1 / Math.sqrt(hits.length) + (item.turns[0].q.toLowerCase().includes(word) ? .5 : 0));
        }
        return [...scores].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([note]) => note);
    }
    function foundHtml(notes, heading) {
        return (heading ? '<p class="ask-found-title">' + heading + '</p>' : '') + notes.map(note => {
            const plain = notePlainText(note.text || '').replace(/\s+/g, ' ').trim();
            return '<button type="button" data-ask-note="' + escapeAttribute(note.id) + '"><b>' + escapeHtml((note.title || plain).slice(0, 60) || '（只有圖片的筆記）') + '</b><span>' + escapeHtml((note.title ? plain : plain.slice(60)).slice(0, 90)) + '</span></button>';
        }).join('');
    }
    function startPicker() {
        const input = $('ask-find'), out = $('ask-found'), item = items.get(picking); if (!input || !item) return;
        const draw = () => {
            const query = normalizeSearchText(input.value);
            if (!query) {const list = suggestions(item); out.innerHTML = list.length ? foundHtml(list, '可能相關的筆記') : '<p class="ask-found-title">輸入筆記裡的字來找。</p>'; return;}
            const list = notesData.filter(n => !n._type && searchableNoteText(n).includes(query)).slice(0, 30);
            out.innerHTML = list.length ? foundHtml(list, '') : '<p class="ask-found-title">這個科目找不到「' + escapeHtml(input.value.trim()) + '」。</p>';
        };
        let timer = 0;
        input.addEventListener('input', () => {clearTimeout(timer); timer = setTimeout(draw, 120);});
        draw();
        if (matchMedia('(pointer: fine)').matches) input.focus({preventScroll: true});
        out.scrollIntoView({block: 'nearest'});
    }

    /* ---------- ⋯: what is used less often ---------- */
    let menu = null;
    function closeMenu(focus = false) {
        if (!menu) return;
        const {box: panel, button} = menu; menu = null; panel.remove();
        button.setAttribute('aria-expanded', 'false'); if (focus && button.isConnected) button.focus({preventScroll: true});
    }
    function openMenu(file, node, button) {
        if (menu) {const same = menu.button === button; closeMenu(); if (same) return;}
        const item = items.get(file.fileId), panel = document.createElement('div'), done = isDone(file);
        panel.className = 'ask-menu'; panel.setAttribute('role', 'menu'); panel.setAttribute('aria-label', '更多');
        panel.innerHTML = (answered(item) ? '<button type="button" role="menuitem" data-ask="question">只放題目，不帶 AI 回答</button>' : '') +
            (done ? '<button type="button" role="menuitem" data-ask="undone">放回暫存區</button>' : '<button type="button" role="menuitem" data-ask="done">不做筆記，移到已整理</button>') +
            (item.url ? '<a role="menuitem" href="' + escapeAttribute(noteSafeContent.url(item.url)) + '" target="_blank" rel="noopener noreferrer">打開原本的 Google 頁面</a>' : '') +
            '<button type="button" role="menuitem" class="ask-menu-danger" data-ask="delete">刪除</button>';
        $('askModal').append(panel);
        const r = button.getBoundingClientRect(), h = panel.offsetHeight, w = panel.offsetWidth;
        panel.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
        panel.style.top = Math.max(8, r.top - h - 6 >= 8 ? r.top - h - 6 : Math.min(r.bottom + 6, innerHeight - h - 8)) + 'px';
        button.setAttribute('aria-expanded', 'true'); menu = {box: panel, button};
        panel.addEventListener('click', event => {
            const action = event.target.closest('[data-ask]')?.dataset.ask;
            if (event.target.closest('a')) {closeMenu(); return;}
            if (action) {closeMenu(); void act(file, action, node).catch(report);}
        });
        if (matchMedia('(pointer: fine)').matches) panel.querySelector('button').focus({preventScroll: true});
    }
    const report = error => {problem = error.message; status(); showPreviewModeToast(error.message);};
    /* Ticked questions (null = there is only one) and the subject chosen in an open card. */
    const ticked = node => {const boxes = [...node.querySelectorAll('[data-ask-turn]')]; return boxes.length ? boxes.filter(b => b.checked).map(b => Number(b.dataset.askTurn)) : null;};
    async function makeNote(file, node, step) {
        const turns = ticked(node), book = node.querySelector('[data-ask-book]')?.value || currentBook();
        if (turns && !turns.length) {showPreviewModeToast('請先勾選要放進筆記的問答。'); return;}
        if (book !== currentBook()) {goToBook(book, {id: file.fileId, step, turns}); return;}
        if (step === 'append') {pickedTurns = turns; picking = file.fileId; paintItem(file.fileId); return;}
        await toNote(file, {turnNumbers: turns, answers: step !== 'question'});
    }
    async function act(file, action, node) {
        if (action === 'question') await makeNote(file, node, 'question');
        if (action === 'done') {opened = ''; await mark(file, file.turns);}
        if (action === 'undone') await mark(file, 0);
        if (action === 'delete') await remove([file], '要刪除這一題嗎？\n（30 天內可以在 Google 雲端硬碟的垃圾桶找回來）');
    }

    /* ---------- clicks ---------- */
    async function onClick(event) {
        const node = event.target.closest('[data-ask-id]'), file = node && files.find(f => f.fileId === node.dataset.askId), action = event.target.closest('[data-ask]')?.dataset.ask;
        const picture = event.target.closest('[data-ask-picture]'), target = event.target.closest('[data-ask-note]');
        if (action === 'show-done') {showDone = !showDone; render(); void fill(); return;}
        if (action === 'clear-done') {const done = files.filter(isDone); await remove(done, '要刪除「已整理」裡的 ' + done.length + ' 題嗎？\n（已經存成的筆記不會受影響；30 天內可以在 Google 雲端硬碟的垃圾桶找回來）'); return;}
        if (action === 'drop') {
            const id = event.target.closest('[data-ask-waiting]').dataset.askWaiting;
            if (confirm('這一題還沒上傳，刪除後找不回來。要刪除嗎？')) {await box.store.remove('outbox', id); await readWaiting(true);}
            return;
        }
        if (!file) return;
        if (action === 'toggle') {
            const before = opened; opened = before === file.fileId ? '' : file.fileId; picking = '';
            if (before && before !== opened) paintItem(before);
            paintItem(file.fileId);
            // The card that was pressed stays in view (the one above it may just have folded away).
            if (opened) $('ask-list').querySelector('.ask-open')?.scrollIntoView({block: 'nearest'});
            return;
        }
        if (picture) {
            const [i, n] = picture.dataset.askPicture.split(',').map(Number), p = items.get(file.fileId)?.turns[i]?.images[n]; if (!p) return;
            openImageViewer(p.file ? async () => {try {return URL.createObjectURL(await box.showable(await noteDriveServer.ask.picture(p.file)));} catch (_) {return p.src;}} : p.src); return;
        }
        if (action === 'menu') {openMenu(file, node, event.target.closest('[data-ask]')); return;}
        if (target) {await toNote(file, {noteId: target.dataset.askNote, turnNumbers: pickedTurns}); return;}
        if (action === 'new' || action === 'append') {await makeNote(file, node, action); return;}
        if (action === 'pick-cancel') {picking = ''; paintItem(file.fileId); return;}
    }
    let pickedTurns = null;
    function start() {
        const modal = $('askModal'); if (!modal || !box) return;
        $('ask-list').addEventListener('click', event => void onClick(event).catch(report));
        $('ask-list').addEventListener('scroll', () => closeMenu(), {passive: true});
        window.addEventListener('resize', () => closeMenu());
        document.addEventListener('pointerdown', event => {if (menu && !menu.box.contains(event.target) && !menu.button.contains(event.target)) closeMenu();}, true);
        $('ask-add').addEventListener('click', () => setView('paste'));
        $('ask-back').addEventListener('click', () => setView('list'));
        $('ask-helper').addEventListener('click', () => setView('help'));
        $('ask-bookmark').href = box.bookmark();
        $('ask-bookmark').addEventListener('click', event => {event.preventDefault(); showPreviewModeToast('請用滑鼠按住這顆按鈕，拖到瀏覽器上面的書籤列。');});
        try {new BroadcastChannel('nd-ask').onmessage = () => void pull({force: true});} catch (_) {}
        $('ask-reconnect').addEventListener('click', () => noteAuth.request('').then(() => pull({force: true}), () => {}));
        document.addEventListener('keydown', event => {if (event.key === 'Escape' && isOpen() && !event.isComposing && !$('imageViewer')?.classList.contains('active')) {event.preventDefault(); if (menu) closeMenu(true); else if (view !== 'list') setView('list'); else close();}});
        window.addEventListener('note-editor-closed', event => void editorClosed(event));
        window.addEventListener('nd-ask-saved', () => void pull({force: true}));
        window.addEventListener('focus', () => void pull());
        document.addEventListener('visibilitychange', () => {if (!document.hidden) void pull();});
        window.addEventListener('online', () => void pull({force: true}));
        paintDot();
        let next = null;
        try {next = JSON.parse(sessionStorage.getItem(NEXT) || 'null'); sessionStorage.removeItem(NEXT);} catch (_) {}
        const ready = async () => {
            if (next && next.book && (next.book !== currentBook() || Date.now() - next.at > 120000)) next = null;
            if (!next) {setTimeout(() => void pull({force: true}), 3000); return;}
            if (!next.id) {open(); return;}
            const file = files.find(f => f.fileId === next.id); if (!file) {open(); return;}
            if (next.step === 'new' || next.step === 'question') {await toNote(file, {turnNumbers: next.turns, answers: next.step === 'new'}); void pull({force: true}); return;}
            await load(file); pickedTurns = next.turns; open({id: next.id, step: 'append'});
        };
        const wait = setInterval(() => {if (!window.noteDriveStartupComplete || !document.querySelector('#note-list .note-item') && !noteDriveCloud?.state?.().loaded) return; clearInterval(wait); void ready();}, 200);
    }
    return {start, open, close, isOpen, paintDot, pull};
})();
function openAskModal() {noteAskInbox.open();}
function closeAskModal() {noteAskInbox.close();}
noteAskInbox.start();
/* Source: 99-backups.js */
/* Weekly backups (a tab of 紀錄與還原, 98-records.js), restore, and tidying old version files.
 * - Once a week (checked when the site opens) the current version of this subject is
 *   copied to Drive folder 每週備份. The newest 8 are kept.
 * - Restore makes the chosen backup the current version again. The current content is
 *   backed up first, so a restore can itself be undone.
 * - 整理舊版本 moves old version files (one is written per save) to Drive trash,
 *   keeping the newest 200 and one per month. Notes and images are not touched.
 */
const noteBackups = (() => {
    'use strict';
    const KIND = {weekly: '每週自動', manual: '手動', 'before-restore': '還原前'};
    const $ = id => document.getElementById(id);
    const say = text => {const el = $('backup-status'); if (el) el.textContent = text;};
    const when = iso => new Date(iso).toLocaleString('zh-TW', {year: 'numeric', month: 'numeric', day: 'numeric', weekday: 'short', hour: '2-digit', minute: '2-digit'});
    let busy = false;

    async function render() {
        const list = $('backup-list');
        list.innerHTML = '<p class="backup-empty">正在讀取備份清單…</p>';
        try {
            const {backups} = await noteDriveRpc('backups');
            if (!backups.length) {list.innerHTML = '<p class="backup-empty">還沒有備份。按「立即備份」建立第一份；之後每週會自動備份。</p>'; return;}
            list.innerHTML = backups.map(b => '<div class="backup-row"><div><b>' + escapeHtml(when(b.createdTime)) + '</b><span>' +
                escapeHtml((KIND[b.kind] || b.kind) + (b.count ? '・' + b.count + ' 筆資料' : '')) + '</span></div>' +
                '<button type="button" data-on-click="noteRestoreBackup" data-args="' + escapeHtml(JSON.stringify([b.id, when(b.createdTime)])) + '">還原這份</button></div>').join('');
        } catch (error) {list.innerHTML = '<p class="backup-empty">' + escapeHtml(error.message) + '</p>';}
    }
    function show() {if (!busy) say(''); void render();}

    async function backupNow() {
        if (busy) return; busy = true; $('backup-now').disabled = true; say('正在備份…');
        try {await notePersistence.flush(); await noteDriveRpc('backupNow'); say('已備份。'); await render();}
        catch (error) {say('備份失敗：' + error.message);}
        finally {busy = false; $('backup-now').disabled = false;}
    }
    async function restore(fileId, label) {
        if (busy) return;
        if (!confirm('要把這個科目還原成「' + label + '」的內容嗎？\n\n之後新增或修改的筆記會回到那時候的樣子。\n還原前會先自動備份目前的內容，所以之後也可以再還原回來。')) return;
        busy = true; say('正在保存目前內容並備份…');
        try {
            await notePersistence.flush();
            if (notePersistence.hasUnsavedChanges()) throw new Error('目前還有尚未存到雲端的修改，請等右上角顯示已同步後再試。');
            await noteDriveServer.call({action: 'backupNow', book: noteDriveBoot.book, kind: 'before-restore'});
            say('正在還原…');
            const result = await noteDriveRpc('restoreBackup', {fileId});
            if (!result.success) throw new Error(result.error || '還原未完成。');
            say('已還原，正在重新載入…');
            setTimeout(() => location.reload(), 300);
        } catch (error) {say('還原失敗：' + error.message); busy = false;}
    }

    async function tidy() {
        const message = $('drive-message'), button = $('drive-tidy');
        if (busy) return; busy = true; button.disabled = true;
        try {
            message.textContent = '正在清點舊版本檔案…';
            const plan = await noteDriveServer.call({action: 'versionPlan', book: noteDriveBoot.book});
            if (!plan.success) throw new Error(plan.error);
            if (!plan.trash) {message.textContent = '舊版本檔案共 ' + plan.total + ' 個，都在保留範圍內，不需要整理。'; return;}
            if (!confirm('這個科目每次存檔都會留下一個小的「版本檔」，目前共有 ' + plan.total + ' 個。\n\n會保留 ' + plan.keep + ' 個（最新 200 個＋每個月最後一個），其餘 ' + plan.trash +
                ' 個移到 Google 雲端硬碟的垃圾桶（30 天內都能救回）。\n\n筆記內容、圖片和每週備份都不會受影響。要開始嗎？')) {message.textContent = '已取消整理。'; return;}
            const result = await noteDriveServer.call({action: 'cleanupVersions', book: noteDriveBoot.book,
                onProgress: (done, total) => {message.textContent = '正在整理舊版本：' + done + ' / ' + total;}});
            if (!result.success) throw new Error(result.error);
            message.textContent = '整理完成：保留 ' + result.kept + ' 個，' + result.trashed + ' 個已移到雲端硬碟垃圾桶。';
        } catch (error) {message.textContent = '整理未完成：' + error.message + '（可以再按一次繼續）';}
        finally {busy = false; button.disabled = false;}
    }

    /* Weekly check: at most twice a day, after the subject has loaded and the writer is idle. */
    let checked = false;
    async function weekly() {
        if (checked) return; checked = true;
        const key = 'nd-weekly-check-' + noteDriveBoot.book;
        if (Date.now() - Number(localStorage.getItem(key) || 0) < 12 * 3600000) return;
        await new Promise(r => setTimeout(r, window.NOTE_BACKUP_DELAY ?? 20000));
        await noteTypingIdle(3000, 120000);
        try {
            const result = await noteDriveServer.call({action: 'weeklyBackup', book: noteDriveBoot.book});
            if (result.success && !result.readOnly) localStorage.setItem(key, String(Date.now()));
        } catch (_) {}
    }
    function start() {
        $('drive-backups')?.addEventListener('click', () => noteRecords.open('backup'));
        $('drive-tidy')?.addEventListener('click', () => void tidy());
        window.addEventListener('note-drive-state', event => {if (event.detail?.loaded) void weekly();});
    }
    return {start, show, backupNow, restore, tidy};
})();
function noteBackupNow() {void noteBackups.backupNow();}
function noteRestoreBackup(fileId, label) {void noteBackups.restore(fileId, label);}
noteBackups.start();
/* Source: 99-context-menu.js */
/* 右鍵小工具列 (v52, by what was clicked since v56): everything for editing with one hand on the mouse.
 *  - Right-click in the text of the note editor: a small bar with icons — bold, underline, size, arrow notes, 摺疊區,
 *    text colour and highlighter (the fixed colours; ▾ = all the others), cut / copy / paste. It never lies on the
 *    selected words: above them, or below them when that is nearer. It stays open, so several things can be done to the
 *    same words; a click or a key elsewhere closes it.
 *  - On a picture: 編輯／標記, larger, smaller, cut, copy, delete. In a table without selected words: rows, columns, merge …
 *    With several cells selected: the table tools on top of the normal bar. (Tools and names: 33-object-tools.js)
 *  - Right-click again while it is open = the symbol keyboard (95-note-keyboard.js), and once more closes that.
 *  - Reading: right-click on selected words = 查結構 / 複製. Right-click again = the browser's own menu.
 *  - Shift + right-click is always the browser's own menu. Touch screens keep their own menu.
 * The buttons are only shortcuts: they call the same functions as the toolbar. */
const noteQuickMenu = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const GAP = 9, NEAR = 10;                       // px: distance to the words; a click this close to the selection still means the selection
    const COLOURS = {textColor: {command: 'foreColor', icon: 'font', label: '文字色', clear: '清除文字色'}, bgColor: {command: 'backColor', icon: 'highlighter', label: '螢光筆', clear: '清除螢光筆'}};
    const icon = name => '<i class="fas fa-' + name + '" aria-hidden="true"></i>';
    const button = (action, label, inner, extra = '') => '<button type="button" data-quick="' + action + '" title="' + label + '" aria-label="' + label + '"' + extra + '>' + inner + '</button>';
    let menu = null, kind = '', target = 'words', object = null, context = null, pressed = null, more = '', edge = null, actedAt = 0, lastPointer = 'mouse', waiting = '';

    const editor = () => $('modal-text');
    const editing = () => !!$('noteModal')?.classList.contains('active');
    const keyboardOpen = () => {const panel = $('note-floating-keyboard'); return !!panel && !panel.hidden;};
    const editorRange = () => {const s = getSelection(); return s?.rangeCount && editor().contains(s.getRangeAt(0).commonAncestorContainer) ? s.getRangeAt(0) : null;};
    const boxes = range => [...range.getClientRects()].filter(r => r.height > 1 && r.width > 0.5);
    const near = (range, x, y) => boxes(range).some(r => x >= r.left - NEAR && x <= r.right + NEAR && y >= r.top - NEAR && y <= r.bottom + NEAR);
    const hasTarget = () => {const range = editorRange(); return getBulkFormatTableCells().length > 0 || !!range && !range.collapsed;};

    /* What the bar is for: 'picture', 'cells' (several table cells), 'table' (caret in a table) or 'words'. */
    function find(node) {
        const picture = node?.closest?.('img[data-inline-image="1"]'), table = node?.closest?.('[data-note-table="1"]');
        if (picture) return ['picture', picture];
        if (table && getSelectedTableCells().length > 1) return ['cells', table];
        const range = editorRange();
        return table && (!range || range.collapsed) ? ['table', table] : ['words', null];
    }

    /* ---------- where the bar goes: never on the words ---------- */
    function wordsBox(x, y) {
        if (target === 'picture') return {top: y - 6, bottom: y + 6};   // on the picture itself, not on the lines around it
        const cells = kind === 'edit' ? getBulkFormatTableCells() : [], range = kind === 'edit' ? editorRange() : getSelection()?.getRangeAt(0);
        const rects = cells.length ? cells.map(cell => cell.getBoundingClientRect()) : range && !range.collapsed ? boxes(range) : [];
        if (!rects.length) {
            // Only a caret: keep its line free.
            const caret = range && boxes(range)[0] || range?.getClientRects()[0], here = caret && Math.abs((caret.top + caret.bottom) / 2 - y) < 30 ? caret : {top: y - 13, bottom: y + 13};
            return {top: Math.min(here.top, y - 8), bottom: Math.max(here.bottom, y + 8)};
        }
        const area = kind === 'edit' ? editor().getBoundingClientRect() : {top: 0, bottom: innerHeight};
        return {top: Math.max(area.top, Math.min(...rects.map(r => r.top))), bottom: Math.min(area.bottom, Math.max(...rects.map(r => r.bottom)))};
    }
    function place(x, y) {
        const w = menu.offsetWidth, h = menu.offsetHeight, words = wordsBox(x, y), low = 6, high = innerHeight - 6;
        const above = words.top - GAP - h >= (target === 'picture' ? Math.max(low, object.getBoundingClientRect().top - 4) : low), below = words.bottom + GAP + h <= high;
        // Above (what comes next stays readable), unless below is clearly nearer to the pointer.
        const up = above && (!below || (y - words.top) <= (words.bottom - y) + 60);
        edge = up ? {bottom: words.top - GAP} : below ? {top: words.bottom + GAP} : {top: Math.min(y + 26, high - h)};   // (a selection taller than the window)
        menu.style.left = Math.round(Math.max(6, Math.min(x - w * .4, innerWidth - w - 6))) + 'px';
        settle();
    }
    // The bar grows (▾) away from the words.
    function settle() {
        menu.classList.toggle('quick-up', edge.bottom != null);   // the other colours come on top there, so the buttons stay where they are
        const h = menu.offsetHeight, top = edge.bottom != null ? edge.bottom - h : edge.top;
        menu.style.top = Math.round(Math.max(6, Math.min(top, innerHeight - h - 6))) + 'px';
    }

    /* ---------- the bar ---------- */
    function swatch(id, colour) {
        const name = editorFixedColorName(id, colour) || colour;
        return '<button type="button" class="quick-swatch' + (colour === $(id).value.toLowerCase() ? ' active' : '') + '" data-swatch="' + id + '" data-colour="' + colour + '" style="background-color:' + colour + '" title="' + COLOURS[id].label + '：' + escapeAttribute(name) + '" aria-label="' + COLOURS[id].label + ' ' + escapeAttribute(name) + '"></button>';
    }
    function colourRow(id) {
        const {icon: name, label, clear} = COLOURS[id], first = EDITOR_FIXED_COLORS[id].map(([colour]) => colour), now = $(id).value.toLowerCase();
        return '<span class="quick-group" data-needs="words">' + button('last:' + id, label + '：上次的顏色（再按一次取消）', '<span class="quick-last" style="--colour:' + escapeAttribute(now) + '">' + icon(name) + '</span>') +
            first.map(colour => swatch(id, colour)).join('') + '<button type="button" class="quick-swatch quick-none" data-quick="clear:' + id + '" title="' + clear + '" aria-label="' + clear + '"></button>' +
            button('more:' + id, label + '：其他顏色', icon('caret-down'), ' class="quick-more" aria-expanded="' + (more === id) + '"') + '</span>';
    }
    function moreRow() {
        if (!more) return '';
        const {rows} = editorColorPalette(more, ''), rest = rows.slice(1).flat().filter(Boolean);
        return '<div class="quick-row quick-extra" data-needs="words">' + rest.map(colour => swatch(more, colour)).join('') + button('custom:' + more, '自選顏色', icon('plus')) + '</div>';
    }
    const split = '<span class="quick-split"></span>';
    const undoButtons = () => button('undo', '復原上一步（Ctrl+Z）', icon('rotate-left')) + button('redo', '重做下一步（Ctrl+Y）', icon('rotate-right'));
    // The same tools as in the bar beside a picture or table; `only` / `not` = which of them.
    function objectTools(type, {only = null, not = [], names = []} = {}) {
        const html = noteObjectTools.TOOLS[type].filter(tool => !tool || (!only || only.includes(tool[0])) && !not.includes(tool[0])).map(tool => !tool ? split
            : button(type + ':' + tool[0], tool[1] + (tool[3] ? '（' + tool[3] + '）' : ''), icon(tool[2]) + (names.includes(tool[0]) ? '<span>' + tool[1] + '</span>' : ''), ' class="' + (/^delete(-table)?$/.test(tool[0]) ? 'quick-danger' : names.includes(tool[0]) ? 'quick-named' : '') + '"')).join('');
        return html.replaceAll(split + split, split).replace(new RegExp('^' + split + '|' + split + '$', 'g'), '');
    }
    const levels = () => button('out', '減少一層（Shift+Tab 或 Alt+Q）', icon('outdent')) + button('in', '增加一層（Tab 或 Alt+E）', icon('indent'));
    const arrow = () => button('arrow', '箭頭筆記：新增或取消（Alt+A）', '<b class="quick-arrow">↳</b>');
    const keyboardButton = () => button('keyboard', '符號鍵盤（在空白處再按一次右鍵也可以）', icon('keyboard'));
    function objectRows() {
        if (target === 'picture') return '<div class="quick-row">' + objectTools('picture', {not: ['delete'], names: ['edit']}) + split + button('cut', '剪下圖片（再到別的地方貼上）', icon('scissors')) + button('copy', '複製圖片', icon('copy')) + split + undoButtons() + split + objectTools('picture', {only: ['delete']}) + '</div>';
        if (target === 'cells') return '<div class="quick-row">' + objectTools('table', {not: ['select-mode']}) + '</div>';
        if (target !== 'table') return '';
        const later = ['select-mode', 'merge-cells', 'split-cell', 'toggle-header'];
        return '<div class="quick-row">' + undoButtons() + split + objectTools('table', {not: later}) + '</div>' +
            '<div class="quick-row">' + objectTools('table', {only: later}) + split + button('paste', '貼上', icon('paste')) + button('list', '項目符號', icon('list-ul')) + arrow() + levels() + split + keyboardButton() + '</div>';
    }
    function draw() {
        if (kind === 'edit' && (target === 'picture' || target === 'table')) {menu.innerHTML = objectRows(); refresh(); return;}
        menu.innerHTML = kind === 'read'
            ? '<div class="quick-row">' + button('structure', '查結構圖（PubChem）', icon('hexagon') + '<span>查結構</span>') + button('copy', '複製', icon('copy') + '<span>複製</span>') + '</div>'
            : objectRows() + '<div class="quick-row">' + undoButtons() + split +
                button('bold', '粗體', icon('bold')) + button('underline', '底線', icon('underline')) +
                button('bigger', '字放大', icon('font') + '<sup>+</sup>') + button('smaller', '字縮小', icon('font') + '<sup>−</sup>') + split +
                arrow() + levels() + split +
                button('fold', '摺疊區：把選取的行收進去；沒選字就新增一個', icon('fold')) + keyboardButton() + '</div>' +
              '<div class="quick-row">' + colourRow('textColor') + split + button('cut', '剪下', icon('scissors')) + button('copy', '複製', icon('copy')) + button('paste', '貼上', icon('paste')) + '</div>' +
              '<div class="quick-row">' + colourRow('bgColor') + split + button('list', '項目符號', icon('list-ul')) + button('plain', '清除格式', icon('eraser')) + button('structure', '查結構圖（PubChem）', icon('hexagon')) + '</div>' + moreRow();
        refresh();
    }
    function refresh() {
        if (!menu || kind !== 'edit') return;
        const words = hasTarget(), line = getArrowNoteContext(), of = action => menu.querySelector('[data-quick="' + action + '"]');
        const set = (action, on) => {const b = of(action); if (b) {b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));}};
        const disable = (action, off) => {const b = of(action); if (b) b.disabled = off;};
        set('bold', document.queryCommandState('bold')); set('underline', document.queryCommandState('underline')); set('arrow', !!line?.arrow);
        if (of('table:select-mode')) set('table:select-mode', !!object?.classList.contains('cell-selection-mode'));
        for (const action of ['in', 'out']) disable(action, !line?.item);
        for (const action of ['cut', 'copy', 'plain', 'structure']) disable(action, !words);
        for (const b of menu.querySelectorAll('[data-needs="words"] button')) if (!/^more:/.test(b.dataset.quick || '')) b.disabled = !words;
        disable('undo', $('editor-undo').disabled); disable('redo', $('editor-redo').disabled);
    }
    function close() {menu?.remove(); menu = null; kind = ''; more = ''; context = null; target = 'words'; object = null;}
    function open(nextKind, x, y, what = ['words', null]) {
        close();
        kind = nextKind; [target, object] = what;
        menu = document.createElement('div');
        menu.id = 'quick-menu'; menu.className = 'quick-' + kind; menu.setAttribute('role', 'toolbar'); menu.setAttribute('aria-label', kind === 'edit' ? '編輯工具' : '選取的文字');
        menu.addEventListener('mousedown', event => event.preventDefault());   // the words stay selected
        menu.addEventListener('pointerdown', drag);
        menu.addEventListener('click', onClick);
        document.body.append(menu);
        draw(); place(x, y);
    }
    // Between the buttons it can be dragged out of the way.
    function drag(event) {
        if (event.button !== 0 || event.target.closest('button')) return;
        const r = menu.getBoundingClientRect(), dx = event.clientX - r.left, dy = event.clientY - r.top;
        const move = e => {
            if (!menu) return up();
            edge = {top: e.clientY - dy}; menu.style.left = Math.max(6, Math.min(e.clientX - dx, innerWidth - r.width - 6)) + 'px'; settle();
        };
        const up = () => {removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up);};
        addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up);
    }

    /* ---------- what the buttons do ---------- */
    const step = () => {try {noteEditorHistory.step();} catch (_) {}};
    function change(work) {
        rememberEditorSelection(); step();
        actedAt = performance.now();
        const restoreScroll = editorColorScrollSnapshot();   // (putting the selection back must not move the text)
        work(); restoreScroll(); step();
        if (!menu) return;
        // (a larger picture is a new element, a deleted table is gone)
        if (target === 'picture') object = selectedInlineImage;
        if (target !== 'words' && !object?.isConnected) {close(); return;}
        if (target === 'cells' && getSelectedTableCells().length < 2) target = 'table';
        if (more || target !== 'words' || menu.querySelector('.quick-last')) draw(); settle();
    }
    function clearColour(id) {
        const cells = getBulkFormatTableCells(), {command} = COLOURS[id];
        if (cells.length) applyCommandToTableCells(cells, command === 'foreColor' ? 'foreColor' : 'hiliteColor', command === 'foreColor' ? getComputedStyle(editor()).color || '#333333' : 'transparent');
        else clearEditorSelectionColor(command);
    }
    async function paste() {
        rememberEditorSelection();
        const data = new DataTransfer();
        try {
            if (navigator.clipboard.read) {
                for (const item of await navigator.clipboard.read()) for (const type of item.types) {
                    const blob = await item.getType(type);
                    if (type.startsWith('image/')) data.items.add(new File([blob], 'image.' + type.slice(6), {type})); else data.setData(type, await blob.text());
                }
            } else data.setData('text/plain', await navigator.clipboard.readText());
        } catch (_) {showPreviewModeToast('瀏覽器沒有開放讀取剪貼簿，請改按 Ctrl+V 貼上'); return;}
        if (!editing()) return;
        // A copied text with a picture of itself (Excel, Word) is pasted as text, as with Ctrl+V.
        if (data.getData('text/html') || data.getData('text/plain')) for (let i = data.items.length - 1; i >= 0; i--) if (data.items[i].kind === 'file') data.items.remove(i);
        if (!data.items.length) {showPreviewModeToast('剪貼簿是空的'); return;}
        restoreEditorSelection();
        const at = getSelection().anchorNode, target = (at?.nodeType === 1 ? at : at?.parentElement) || editor();
        (editor().contains(target) ? target : editor()).dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: data}));
    }
    function onClick(event) {
        const colour = event.target.closest('[data-swatch]'), action = event.target.closest('[data-quick]')?.dataset.quick || '';
        if (colour) {change(() => applyRememberedEditorColor(colour.dataset.swatch, colour.dataset.colour)); return;}
        if (!action) return;
        const [name, id] = action.split(':');
        if (name === 'last') change(() => toggleFormatColor(COLOURS[id].command, id));
        else if (name === 'clear') change(() => clearColour(id));
        else if (name === 'more') {more = more === id ? '' : id; draw(); settle();}
        else if (name === 'custom') {
            // The browser's own colour window; the chosen colour is used right away.
            const input = $(id); rememberEditorSelection(); waiting = id;
            try {input.showPicker();} catch (_) {input.click();}
        } else if (name === 'undo' || name === 'redo') {actedAt = performance.now(); $('editor-' + name).click(); refresh();}
        else if (name === 'picture') {
            const picture = object;
            if (id === 'edit') {close(); handleInlineImageAction(picture, id);} else change(() => handleInlineImageAction(picture, id));
        } else if (name === 'table') {
            const table = object;
            if (id === 'select-mode' || id === 'merge-cells' && getSelectedTableCells().length < 2) {close(); handleNoteTableAction(table, id);}   // (now the cells are chosen with the mouse)
            else change(() => handleNoteTableAction(table, id));
        } else if (name === 'bold' || name === 'underline') change(() => applyEditorCommand(name));
        else if (name === 'bigger' || name === 'smaller') change(() => changeFontSize(name === 'bigger' ? 1 : -1));
        else if (name === 'arrow') change(addArrowNoteLine);
        else if (name === 'in' || name === 'out') change(() => changeArrowNoteIndent(name === 'in' ? 1 : -1));
        else if (name === 'list') change(toggleUnorderedList);
        else if (name === 'plain') change(clearFormatting);
        else if (name === 'fold') {close(); rememberEditorSelection(); insertNoteFold();}
        else if (name === 'keyboard') {close(); if (!keyboardOpen()) $('note-keyboard-toggle')?.click();}
        else if (name === 'cut' || name === 'copy') {if (kind === 'edit' && name === 'cut') change(() => document.execCommand('cut')); else document.execCommand('copy'); close();}
        else if (name === 'paste') {close(); void paste();}
        else if (name === 'structure') {const ctx = context || noteStructure.contextOf(getSelection().getRangeAt(0)); close(); noteStructure.open(ctx);}
    }

    /* ---------- right button ---------- */
    function onContextMenu(event) {
        const wasOpen = menu ? kind : '', inBar = !!menu?.contains(event.target);
        const touch = (event.pointerType || lastPointer) === 'touch', before = pressed; pressed = null;
        if (event.shiftKey) {close(); return;}
        if (wasOpen) {
            close();
            if (wasOpen === 'read') {if (inBar) event.preventDefault(); return;}      // the browser's own menu
            if (inBar) {event.preventDefault(); event.stopPropagation(); if (!keyboardOpen()) $('note-keyboard-toggle')?.click();}
            return;                                                                   // 95-note-keyboard.js opens the keyboard here
        }
        if (event.target.closest?.('#structure-panel, #note-floating-keyboard, input, textarea, select')) return;
        if (editing() && editor().contains(event.target)) {
            if (touch) {if (hasTarget()) event.stopPropagation(); return;}
            // Browsers drop the selection when the click is a little beside it: put it back.
            const kept = before?.range, range = editorRange();
            if (kept && !kept.collapsed && editor().contains(kept.commonAncestorContainer) && near(kept, event.clientX, event.clientY) && (!range || range.collapsed)) {
                const selection = getSelection(); selection.removeAllRanges(); selection.addRange(kept);
            }
            const picture = event.target.closest('img[data-inline-image="1"]');
            if (picture) selectInlineImage(picture);
            if (keyboardOpen() && !hasTarget()) return;                               // a click on an empty spot closes the keyboard
            event.preventDefault(); event.stopPropagation();
            rememberEditorSelection();
            open('edit', event.clientX, event.clientY, find(event.target));
            return;
        }
        if (editing() && $('noteModal').contains(event.target)) return;               // beside the text: the symbol keyboard, as before
        const selection = getSelection();
        if (!selection || selection.isCollapsed || !selection.rangeCount) return;
        const range = selection.getRangeAt(0);
        if (!range.intersectsNode(event.target) && !event.target.contains?.(range.commonAncestorContainer)) return;
        const ctx = noteStructure.contextOf(range);
        if (!ctx) return;
        event.preventDefault(); event.stopPropagation();
        open('read', event.clientX, event.clientY); context = ctx;
    }

    function start() {
        document.addEventListener('contextmenu', onContextMenu, true);
        window.addEventListener('pointerdown', event => {
            lastPointer = event.pointerType || 'mouse';
            if (waiting) setTimeout(() => {waiting = '';}, 400);                       // the colour window was closed without a colour
            if (event.button === 2) {pressed = {range: editing() ? editorRange()?.cloneRange() : null}; return;}
            if (menu && !menu.contains(event.target)) close();
        }, true);
        window.addEventListener('keydown', event => {
            if (!menu || /^(Control|Shift|Alt|Meta)/.test(event.key)) return;
            if (event.key === 'Escape') {event.preventDefault(); event.stopImmediatePropagation();}
            else if (menu.contains(event.target)) return;
            close();
        }, true);
        window.addEventListener('wheel', event => {if (menu && !menu.contains(event.target)) close();}, {capture: true, passive: true});
        window.addEventListener('scroll', () => {if (menu && performance.now() - actedAt > 300) close();}, {capture: true, passive: true});
        window.addEventListener('resize', close, {passive: true});
        window.addEventListener('blur', () => {if (!waiting) close();});
        for (const id in COLOURS) $(id)?.addEventListener('change', () => {
            if (waiting !== id) return;
            waiting = '';
            if (editing()) change(() => toggleFormatColor(COLOURS[id].command, id, {forceApply: true}));
        });
        // The editor closed (Esc, side button): the bar goes with it.
        const modal = $('noteModal');
        if (modal) new MutationObserver(() => {if (menu && kind === 'edit' && !editing()) close();}).observe(modal, {attributes: true, attributeFilter: ['class']});
    }
    return {start, close, isOpen: () => !!menu, state: () => ({kind, target, more})};
})();
noteQuickMenu.start();
/* Source: 99-editor-history.js */
/* 編輯筆記的「復原／重做」（↶ ↷ 按鈕、Ctrl+Z、Ctrl+Y／Ctrl+Shift+Z）。
 *  - 每次停手約 0.8 秒記一步；貼上、剪下、拖放、按格式快捷鍵（Ctrl／Alt+…）、按工具列按鈕之前
 *    也會先記一步，所以「不小心 Ctrl+V 蓋掉選取的字」按一次復原就回來。
 *  - 記的是編輯區的複本（DOM clone）：圖片資料不會被複製一份，記憶體與速度負擔很小；
 *    打字時只會設一個旗標，真正的複製在停手後才做。
 *  - 復原後會照常自動儲存。關掉再打開同一則筆記（同一次開啟網站內），還能接著復原。
 */
const noteEditorHistory = (() => {
    'use strict';
    const LIMIT = 120, IDLE_MS = 800;
    const TRANSIENT_NODES = '.inline-image-controls,.inline-drop-marker,.inline-annotation-overlay,.annotation-badge,.note-table-controls,.table-drop-marker,[data-selection-bookmark]';
    const TRANSIENT_CLASSES = ['image-selected', 'inline-image-dragging', 'controls-open', 'controls-below', 'note-table-dragging', 'cell-selection-mode', 'table-cell-selected', 'table-cell-anchor', 'table-active-cell', 'note-fold-open', 'note-editor-image-loading', 'note-editor-image-error'];
    const byNote = new Map();       // note id → {states, index}
    let editor = null, history = null, noteKey = null, dirty = false, timer = 0, observer = null, restoring = false;

    /* ---------- snapshots ---------- */
    function snapshot() {
        const copy = editor.cloneNode(true);
        copy.querySelectorAll(TRANSIENT_NODES).forEach(node => node.remove());
        copy.querySelectorAll('.' + TRANSIENT_CLASSES.join(',.')).forEach(el => {el.classList.remove(...TRANSIENT_CLASSES); if (!el.classList.length) el.removeAttribute('class');});
        copy.querySelectorAll('img[data-note-editor-preview]').forEach(img => {img.removeAttribute('srcset'); img.removeAttribute('data-note-editor-preview'); img.removeAttribute('title');});
        copy.querySelectorAll('img[data-note-editor-dimensions]').forEach(img => {img.removeAttribute('width'); img.removeAttribute('height'); img.removeAttribute('data-note-editor-dimensions');});
        return {node: copy, sel: caret()};
    }
    // Caret as character offsets in the note text (transient controls skipped).
    function textNodes(root) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: node => node.parentElement?.closest(TRANSIENT_NODES) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
        const list = []; for (let n; (n = walker.nextNode());) list.push(n); return list;
    }
    function caret() {
        const selection = getSelection();
        if (!selection?.rangeCount || !editor.contains(selection.anchorNode)) return null;
        const range = selection.getRangeAt(0), nodes = textNodes(editor);
        const offsetOf = (container, offset) => {
            const point = document.createRange(); point.setStart(container, offset);
            let total = 0;
            for (const node of nodes) {
                if (node === container) return total + offset;
                if (point.comparePoint(node, 0) > 0) return total;   // this text starts after the caret
                total += node.data.length;
            }
            return total;
        };
        return {start: offsetOf(range.startContainer, range.startOffset), end: offsetOf(range.endContainer, range.endOffset)};
    }
    function placeCaret(sel) {
        if (!sel) return;
        const nodes = textNodes(editor), find = target => {
            let total = 0;
            for (const node of nodes) {if (target <= total + node.data.length) return [node, target - total]; total += node.data.length;}
            const last = nodes[nodes.length - 1]; return last ? [last, last.data.length] : [editor, editor.childNodes.length];
        };
        try {
            const range = document.createRange(), [a, ao] = find(sel.start), [b, bo] = find(sel.end);
            range.setStart(a, ao); range.setEnd(b, bo);
            const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
            (a.parentElement || editor).scrollIntoView?.({block: 'nearest'});
        } catch (_) {}
    }

    /* ---------- steps ---------- */
    function checkpoint() {
        clearTimeout(timer); timer = 0;
        if (!history || !dirty || restoring) return;
        dirty = false;
        const state = snapshot();
        if (state.node.isEqualNode(history.states[history.index].node)) {history.states[history.index].sel = state.sel; return refresh();}
        history.states.length = history.index + 1;           // a new change drops the redo branch
        history.states.push(state);
        if (history.states.length > LIMIT) history.states.shift();
        history.index = history.states.length - 1;
        refresh();
    }
    function restore(state) {
        restoring = true;
        try {
            clearInlineImageSelection?.(); clearTableCellSelection?.();
            const folds = noteFolds.state();   // which 摺疊區 are open is not part of a step
            editor.replaceChildren(...state.node.cloneNode(true).childNodes);
            prepareInlineImagesInEditor(); prepareNoteTablesInEditor(); prepareArrowNoteLists();
            if (typeof noteInstantEditor !== 'undefined') noteInstantEditor.prepare();
            noteFolds.restoreState(folds);
            editor.focus({preventScroll: true});
            placeCaret(state.sel);
            const at = getSelection(); if (at?.rangeCount) noteFolds.reveal(at.anchorNode);
            rememberEditorSelection?.();
            observer.takeRecords();
            editor.dispatchEvent(new Event('input', {bubbles: true}));   // autosave as usual
            observer.takeRecords();
        } finally {restoring = false; dirty = false;}
        refresh();
    }
    function undo() {
        if (!history) return;
        checkpoint();
        if (history.index <= 0) return flash('已經是最早的內容');
        history.index--; restore(history.states[history.index]);
    }
    function redo() {
        if (!history) return;
        checkpoint();
        if (history.index >= history.states.length - 1) return flash('沒有可以重做的步驟');
        history.index++; restore(history.states[history.index]);
    }
    function flash(text) {showPreviewModeToast?.(text);}
    function refresh() {
        const undoButton = document.getElementById('editor-undo'), redoButton = document.getElementById('editor-redo');
        if (undoButton) undoButton.disabled = !history || (history.index <= 0 && !dirty);
        if (redoButton) redoButton.disabled = !history || dirty || history.index >= history.states.length - 1;
    }

    /* ---------- when the editor opens ---------- */
    function begin() {
        clearTimeout(timer); dirty = false;
        noteKey = editingNoteId == null ? null : String(editingNoteId);
        const first = snapshot(), kept = noteKey && byNote.get(noteKey);
        // Same note reopened in this visit, unchanged since: keep its steps.
        if (kept && kept.states[kept.index]?.node.isEqualNode(first.node)) history = kept;
        else {history = {states: [first], index: 0}; if (noteKey) byNote.set(noteKey, history);}
        observer.takeRecords();
        refresh();
    }
    function end() {checkpoint();}

    function onMutation(records) {
        if (restoring || !history) return;
        const relevant = records.some(r => {
            const target = r.target.nodeType === 1 ? r.target : r.target.parentElement;
            if (target?.closest?.(TRANSIENT_NODES)) return false;
            if (r.type === 'attributes') {
                if (r.attributeName === 'srcset' || r.attributeName === 'title' || r.attributeName === 'data-note-editor-preview') return false;
                if (r.attributeName === 'class') {
                    const strip = v => (v || '').split(/\s+/).filter(c => c && !TRANSIENT_CLASSES.includes(c)).sort().join(' ');
                    return strip(r.oldValue) !== strip(r.target.getAttribute('class'));
                }
            }
            if (r.type === 'childList') return [...r.addedNodes, ...r.removedNodes].some(n => !(n.nodeType === 1 && n.matches?.(TRANSIENT_NODES)));
            return true;
        });
        if (!relevant) return;
        dirty = true; refresh();
        clearTimeout(timer);
        timer = setTimeout(() => (window.requestIdleCallback || setTimeout)(checkpoint, {timeout: 400}), IDLE_MS);
    }

    function start() {
        editor = document.getElementById('modal-text');
        const modal = document.getElementById('noteModal');
        if (!editor || !modal) return;
        observer = new MutationObserver(onMutation);
        observer.observe(editor, {subtree: true, childList: true, characterData: true, attributes: true, attributeOldValue: true});
        new MutationObserver(() => {
            const open = modal.classList.contains('active');
            if (open && !history) setTimeout(begin, 0);
            else if (!open && history) {end(); history = null;}
        }).observe(modal, {attributes: true, attributeFilter: ['class']});
        // Keys: our undo / redo; a step is recorded before shortcuts that change a lot at once.
        document.addEventListener('keydown', event => {
            if (!history || event.isComposing || !modal.classList.contains('active') || noteImageEditor.isOpen()) return;
            const inEditor = editor.contains(event.target) || event.target === editor;
            const mod = event.ctrlKey || event.metaKey, code = event.code;
            if (inEditor && mod && !event.altKey && code === 'KeyZ') {event.preventDefault(); event.stopImmediatePropagation(); event.shiftKey ? redo() : undo(); return;}
            if (inEditor && mod && !event.altKey && code === 'KeyY') {event.preventDefault(); event.stopImmediatePropagation(); redo(); return;}
            if (!inEditor) return;
            const collapsed = getSelection()?.isCollapsed !== false;
            if ((mod || event.altKey) && !/^(Control|Meta|Alt|Shift)/.test(event.key)) checkpoint();
            else if (event.key === 'Enter' || event.key === 'Tab' || (!collapsed && (event.key === 'Backspace' || event.key === 'Delete' || event.key.length === 1))) checkpoint();
        }, true);
        editor.addEventListener('beforeinput', event => {
            if (event.inputType === 'historyUndo') {event.preventDefault(); undo();}
            else if (event.inputType === 'historyRedo') {event.preventDefault(); redo();}
        });
        for (const type of ['paste', 'cut', 'drop']) window.addEventListener(type, event => {if (history && editor.contains(event.target)) checkpoint();}, true);
        modal.addEventListener('pointerdown', event => {if (history && !event.target.closest('#editor-undo, #editor-redo')) checkpoint();}, true);
        for (const [id, fn] of [['editor-undo', undo], ['editor-redo', redo]]) {
            const button = document.getElementById(id);
            button?.addEventListener('mousedown', event => event.preventDefault());   // keep the caret in the note
            button?.addEventListener('click', fn);
        }
        refresh();
    }
    // Close the current step now (used by actions that should be one undo step, such as inserting a formula).
    function step() {if (!history) return; const records = observer?.takeRecords(); if (records?.length) onMutation(records); checkpoint();}
    return {start, undo, redo, checkpoint, step, state: () => history && {steps: history.states.length, index: history.index, dirty}};
})();
noteEditorHistory.start();
/* Source: 99-editor-layout.js */
/* The editor window (v47).
 *  - Computer: as wide as the reading card, text wraps at the same places as when reading; one toolbar row that
 *    stays put while the text scrolls; the window starts at the same height every time, so the buttons never move.
 *  - Phone (up to 650 px): the whole screen above the on-screen keyboard; the toolbar sits right on top of the
 *    keyboard with the 8 buttons used most, ⋯ opens the others.
 *  - ⋯ on the computer (v56): a small list under the button with the tools that are rarely used (斜體、數字編號、連結筆記、
 *    公式) and the way to the shortcuts, which are explained in one place only: 使用說明書 (assets/manual.json).
 *  - Colour palette for mouse and finger (the ▾ next to 文字色／螢光筆; on phones it opens with the button itself):
 *    the same fixed colours as Alt+F / Alt+H, then the owner's saved colours.
 * noteOpenAt: a double click on a note opens the editor at the very words that were clicked. */
const noteEditorLayout = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const phone = window.matchMedia('(max-width: 650px)');
    const LABEL = {textColor: '文字色', bgColor: '螢光筆'}, MEMORY = {textColor: 'text-color-memory', bgColor: 'bg-color-memory'};
    let modal, editor, palette, openFor = '', fitFrame = 0;
    const isOpen = () => modal.classList.contains('active');

    /* ---------- width: same line breaks as the reading page ---------- */
    function matchReading() {
        checkTall();
        if (phone.matches) return;
        // (the width differs a little between notes: number 9. is narrower than 10.)
        const own = editingNoteId != null && findRenderedNoteElement(editingNoteId)?.querySelector('.note-text');
        const text = own?.offsetWidth ? own : [...document.querySelectorAll('#note-list .note-text')].find(el => el.offsetWidth);
        if (text) modal.style.setProperty('--note-text-width', Math.round(text.getBoundingClientRect().width * 10) / 10 + 'px');
        modal.style.setProperty('--editor-scrollbar', Math.max(0, editor.offsetWidth - editor.clientWidth - 3) + 'px');
    }

    /* A long note: the window keeps its full height by itself. (While it is sized by its text, the browser measures the
       whole text again after every key, about 6 ms for a long note.) Looks the same, only the sizing differs. */
    let tallTimer = 0;
    function checkTall() {
        const tall = !phone.matches && editor.scrollHeight > editor.clientHeight + 1;
        if (tall !== modal.classList.contains('tall-note')) modal.classList.toggle('tall-note', tall);
    }
    const checkTallSoon = () => {clearTimeout(tallTimer); tallTimer = setTimeout(() => {if (isOpen()) checkTall();}, 250);};

    /* ---------- phone: fit the part of the screen that the keyboard leaves free ---------- */
    function caretRect() {
        const selection = getSelection(); if (!selection?.rangeCount || !editor.contains(selection.focusNode)) return null;
        const range = document.createRange(); range.setStart(selection.focusNode, selection.focusOffset);
        const rect = range.getClientRects()[0] || (selection.focusNode.nodeType === 1 ? selection.focusNode.childNodes[selection.focusOffset] || selection.focusNode : selection.focusNode.parentElement)?.getBoundingClientRect?.();
        return rect && (rect.height || rect.top) ? rect : null;
    }
    function keepCaretVisible() {
        if (document.activeElement !== editor && !editor.contains(document.activeElement)) return;
        const rect = caretRect(); if (!rect) return;
        const box = editor.getBoundingClientRect(), below = rect.bottom + 10 - box.bottom, above = box.top + 6 - rect.top;
        if (below > 0) editor.scrollTop += below; else if (above > 0) editor.scrollTop -= above;
    }
    function fit() {
        const view = window.visualViewport;
        if (!phone.matches || !isOpen() || !view || view.scale > 1.02) return;
        const height = Math.round(view.height), top = Math.round(view.offsetTop), before = modal.style.getPropertyValue('--editor-height');
        modal.style.setProperty('--editor-height', height + 'px');
        modal.style.setProperty('--editor-top', top + 'px');
        modal.classList.toggle('keyboard-up', innerHeight - height > 120 || screen.height - height > 330);
        if (before !== height + 'px') {placePalette(); requestAnimationFrame(keepCaretVisible);}
    }
    const fitSoon = () => {cancelAnimationFrame(fitFrame); fitFrame = requestAnimationFrame(fit);};
    // Phone: the other buttons stay open until ⋯ is tapped again (remembered). Computer: a small list that closes by itself.
    function setMore(open) {
        modal.classList.toggle('more-tools', open);
        try {localStorage.setItem('nd-editor-more', open ? '1' : '0');} catch (_) {}
        requestAnimationFrame(keepCaretVisible); placePalette(); markMore();
    }
    function setList(open) {if (modal.classList.contains('more-list') !== open) {modal.classList.toggle('more-list', open); markMore();}}
    const markMore = () => $('editor-more-tools').setAttribute('aria-expanded', String(modal.classList.contains(phone.matches ? 'more-tools' : 'more-list')));
    function setupMore() {
        const button = $('editor-more-tools'), list = $('editor-more-list');
        for (const el of [button, list]) el.addEventListener('mousedown', event => event.preventDefault());   // the caret stays where it is
        button.addEventListener('click', () => {if (phone.matches) setMore(!modal.classList.contains('more-tools')); else {hidePalette(); setList(!modal.classList.contains('more-list'));}});
        list.addEventListener('click', event => {if (event.target.closest('button')) setList(false);});
        $('editor-help').addEventListener('click', () => {rememberEditorSelection(); void noteManual.open('features', {section: '編輯快捷鍵'});});
        window.addEventListener('pointerdown', event => {if (!event.target.closest?.('.editor-more')) setList(false);}, true);
        window.addEventListener('keydown', event => {
            if (!modal.classList.contains('more-list')) return;
            if (event.key === 'Escape') {event.preventDefault(); event.stopImmediatePropagation();}
            setList(false);
        }, true);
        try {if (localStorage.getItem('nd-editor-more') === '1') setMore(true);} catch (_) {}
        phone.addEventListener?.('change', () => {setList(false); markMore();});
        markMore();
    }

    /* ---------- palette ---------- */
    function anchor() {return modal.querySelector('[data-palette-open="' + openFor + '"]')?.closest('.color-control');}
    function placePalette() {
        if (!openFor) return;
        const box = anchor()?.getBoundingClientRect(); if (!box) return;
        const view = window.visualViewport, top = view?.offsetTop || 0, bottom = top + (view?.height || innerHeight), width = palette.offsetWidth, height = palette.offsetHeight;
        palette.style.left = Math.max(8, Math.min(box.left, innerWidth - width - 8)) + 'px';
        palette.style.top = Math.max(top + 6, phone.matches || box.bottom + 6 + height > bottom - 6 ? box.top - height - 8 : box.bottom + 6) + 'px';
    }
    function drawPalette() {
        const now = $(openFor).value.toLowerCase(), fixed = palette.querySelector('.editor-palette-fixed');
        palette.querySelector('strong').textContent = LABEL[openFor];
        fixed.replaceChildren(...editorFixedColorRows(openFor).map(colours => {
            const row = document.createElement('div');
            row.append(...colours.map(colour => {
                const swatch = document.createElement('button'), name = editorFixedColorName(openFor, colour) || colour;
                swatch.type = 'button'; swatch.className = 'editor-palette-swatch' + (colour === now ? ' active' : ''); swatch.dataset.colour = colour;
                swatch.style.backgroundColor = colour; swatch.title = name; swatch.setAttribute('aria-label', LABEL[openFor] + ' ' + name);
                return swatch;
            }));
            return row;
        }));
        for (const id in MEMORY) $(MEMORY[id]).hidden = id !== openFor;
    }
    function showPalette(pickerId) {
        rememberEditorSelection();
        openFor = pickerId; drawPalette(); palette.hidden = false; placePalette();
        if (phone.matches) {
            // The selected words stay in sight above the palette.
            modal.style.setProperty('--editor-room', palette.offsetHeight + 'px');
            const selection = getSelection(), rect = selection?.rangeCount && editor.contains(selection.anchorNode) ? selection.getRangeAt(0).getBoundingClientRect() : null;
            if (rect?.height) {const over = Math.min(rect.bottom + 12 - palette.getBoundingClientRect().top, rect.top - editor.getBoundingClientRect().top - 6); if (over > 0) editor.scrollTop += over;}
        }
        for (const button of modal.querySelectorAll('[data-palette-open]')) button.setAttribute('aria-expanded', String(button.dataset.paletteOpen === pickerId));
    }
    function hidePalette() {
        if (!openFor) return;
        openFor = ''; palette.hidden = true; endEditorColorMemoryManagement(); modal.style.removeProperty('--editor-room');
        for (const button of modal.querySelectorAll('[data-palette-open]')) button.setAttribute('aria-expanded', 'false');
    }
    function setupPalette() {
        palette.addEventListener('mousedown', event => event.preventDefault());   // the selected text stays selected
        palette.addEventListener('click', event => {
            const swatch = event.target.closest('.editor-palette-swatch');
            if (swatch) applyRememberedEditorColor(openFor, swatch.dataset.colour);
            if (event.target.closest('#editor-palette-custom')) {const input = $(openFor); try {input.showPicker();} catch (_) {input.click();} return;}
            if (openFor) {drawPalette(); placePalette();}
        });
        for (const id in LABEL) $(id).addEventListener('change', () => {
            // A colour picked in the system's colour window is used right away when it was opened from here.
            if (openFor !== id) return;
            toggleFormatColor(id === 'textColor' ? 'foreColor' : 'backColor', id, {forceApply: true}); drawPalette();
        });
        modal.addEventListener('mousedown', event => {if (event.target.closest('[data-palette-open]')) event.preventDefault();});
        modal.addEventListener('click', event => {
            const open = event.target.closest('[data-palette-open]')?.dataset.paletteOpen, tap = phone.matches && event.target.closest('[data-palette-tap]')?.dataset.paletteTap;
            if (open) {if (openFor === open) hidePalette(); else showPalette(open);} else if (tap) showPalette(tap);
        });
        window.addEventListener('pointerdown', event => {
            if (openFor && !palette.contains(event.target) && !event.target.closest?.('.color-control')) hidePalette();
        }, true);
        window.addEventListener('keydown', event => {
            if (!openFor) return;
            if (event.key === 'Escape' && !Object.values(editorColorMemoryManagement).some(Boolean)) {event.preventDefault(); event.stopImmediatePropagation(); hidePalette();}
            else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) hidePalette();
        }, true);
        window.addEventListener('resize', () => {if (openFor) placePalette();}, {passive: true});
    }

    function start() {
        modal = $('noteModal'); editor = $('modal-text'); palette = $('editor-palette');
        if (!modal || !editor || !palette) return;
        bindNoteToolbarTooltip(modal.querySelector('.editor-toolbar'));
        setupPalette();
        editor.addEventListener('input', checkTallSoon); editor.addEventListener('load', checkTallSoon, true);
        setupMore();
        window.visualViewport?.addEventListener('resize', fitSoon); window.visualViewport?.addEventListener('scroll', fitSoon);
        window.addEventListener('resize', () => {if (isOpen()) {matchReading(); fitSoon();}}, {passive: true});
        // Only when the window opens or closes: this code changes other classes of the same element itself.
        let wasOpen = isOpen();
        new MutationObserver(() => {
            const open = isOpen(); if (open === wasOpen) return;
            wasOpen = open; if (open) {matchReading(); fit();} else {hidePalette(); setList(false);}
        }).observe(modal, {attributes: true, attributeFilter: ['class']});
    }
    return {start, matchReading, fit, hidePalette, isPhone: () => phone.matches};
})();

const noteOpenAt = (() => {
    'use strict';
    // Parts that are only on one of the two sides (buttons, stars, search excerpts).
    const SKIP = '.note-table-controls,.inline-image-controls,.inline-drop-marker,.note-search-excerpt,.ai-sticky-star,button,[data-selection-bookmark]';
    const bare = text => text.replace(/[\s\u200B\uFEFF]/g, '');
    function textNodes(root) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: node => node.parentElement?.closest(SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT}), list = [];
        for (let node; (node = walker.nextNode());) list.push(node);
        return list;
    }
    /* Where in the note's text is this point? → {before, after, y} (text without spaces) or {title: true}. */
    function find(item, x, y, target) {
        if (target?.closest?.('.note-title-display')) return {title: true, y};
        const text = item.querySelector('.note-text'), at = caretRangeFromPoint(x, y);
        if (!text || !at || !text.contains(at.startContainer)) return null;
        let before = '', after = '';
        for (const node of textNodes(text)) {
            if (node === at.startContainer) {before += bare(node.data.slice(0, at.startOffset)); after += bare(node.data.slice(at.startOffset));}
            else if (at.comparePoint(node, 0) < 0) before += bare(node.data); else if (after.length < 60) after += bare(node.data);
        }
        const lineEnd = at.startContainer.nodeType === 3 && !bare(at.startContainer.data.slice(at.startOffset));
        return {before: before.length, near: before.slice(-12), after: after.slice(0, 24), lineEnd, y};
    }
    function place(spot) {
        const editor = document.getElementById('modal-text');
        if (spot.title) {const title = document.getElementById('note-title-input'); title.focus({preventScroll: true}); title.setSelectionRange(title.value.length, title.value.length); return;}
        const nodes = textNodes(editor), full = nodes.map(node => bare(node.data)).join('');
        // Normally the same number of characters stands before it; otherwise the nearest place with the same words.
        let index = Math.min(spot.before, full.length);
        const fits = i => full.startsWith(spot.after, i) && full.slice(0, i).endsWith(spot.near);
        if (!fits(index)) {
            const words = spot.near + spot.after; let best = -1;
            for (let i = full.indexOf(words); words && i >= 0; i = full.indexOf(words, i + 1)) {const here = i + spot.near.length; if (best < 0 || Math.abs(here - spot.before) < Math.abs(best - spot.before)) best = here;}
            if (best >= 0) index = best;
        }
        let left = index, found = null, last = null;
        for (const node of nodes) {
            const size = bare(node.data).length; if (!size) continue;
            last = node;
            if (left < size || left === size && spot.lineEnd) {
                let offset = 0; while (left > 0) if (bare(node.data[offset++])) left--;
                found = [node, offset]; break;
            }
            left -= size;
        }
        if (!found && last) found = [last, last.data.length];
        if (!found) return;
        noteFolds.reveal(found[0]);
        const range = document.createRange(); range.setStart(...found); range.collapse(true);
        const cell = found[0].parentElement.closest('[data-note-table] :is(th, td)'); if (cell) cell.focus({preventScroll: true});
        const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
        // The line appears at the height where it was clicked. Pictures above may still take their size: correct twice.
        const settle = () => {
            if (stopped || !range.startContainer.isConnected) return;
            const line = range.getClientRects()[0] || range.startContainer.parentElement.getBoundingClientRect(), box = editor.getBoundingClientRect();
            const wanted = Math.max(box.top + 24, Math.min(spot.y - line.height / 2, box.bottom - line.height - 40));
            editor.scrollTop += line.top - wanted;
        };
        let stopped = false; const stop = () => {stopped = true;};
        for (const type of ['wheel', 'keydown', 'pointerdown', 'touchstart']) editor.addEventListener(type, stop, {once: true, passive: true});
        settle(); setTimeout(settle, 120); setTimeout(settle, 450); setTimeout(stop, 500);
    }
    return {find, place};
})();
noteEditorLayout.start();
/* Source: 99-manual.js */
/* 使用說明書: the version in the header, plus features & shortcuts, Q&A and the update
 * history from assets/manual.json (loaded only when opened, so start-up is unaffected).
 * Every release adds its "what's new" lines to that file (tools/release.sh checks). */
const noteManual = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const release = String(window.NOTE_SITE_CONFIG?.release || '');
    const number = (/pages-(v\d+)/.exec(release) || [])[1] || '';
    const date = release.slice(0, 10);
    let data = null, tab = 'features', back = null;

    async function load() {
        if (data) return data;
        const response = await fetch('assets/manual.json?v=' + encodeURIComponent(release));
        if (!response.ok) throw new Error('說明書讀取失敗（' + response.status + '）。');
        return data = await response.json();
    }
    const hit = (query, ...texts) => !query || texts.some(t => String(t).toLowerCase().includes(query));
    function render() {
        const body = $('manual-body'), query = $('manual-search').value.trim().toLowerCase();
        if (!data) {body.innerHTML = '<p class="manual-empty">正在讀取…</p>'; return;}
        let html = '';
        if (tab === 'features') {
            for (const section of data.sections) {
                const rows = section.rows.filter(([what, how]) => hit(query, section.title, what, how));
                if (!rows.length) continue;
                html += '<h4>' + escapeHtml(section.title) + '</h4><table class="manual-table"><tbody>' +
                    rows.map(([what, how]) => '<tr><th>' + escapeHtml(what) + '</th><td>' + keys(how) + '</td></tr>').join('') + '</tbody></table>';
            }
        } else if (tab === 'faq') {
            html = data.faq.filter(item => hit(query, item.q, item.a))
                .map(item => '<details class="manual-faq"' + (query ? ' open' : '') + '><summary>' + escapeHtml(item.q) + '</summary><p>' + escapeHtml(item.a) + '</p></details>').join('');
        } else {
            html = data.changelog.filter(entry => hit(query, entry.version, entry.date, ...entry.items))
                .map(entry => '<section class="manual-release"><h4>' + escapeHtml(entry.version) + '<small>' + escapeHtml(entry.date) + '</small>' +
                    (entry.version === number ? '<span>目前版本</span>' : '') + '</h4><ul>' + entry.items.map(item => '<li>' + escapeHtml(item) + '</li>').join('') + '</ul></section>').join('');
        }
        body.innerHTML = html || '<p class="manual-empty">找不到「' + escapeHtml(query) + '」。</p>';
    }
    /* Show key names like Alt+F, Ctrl+Z, F3, Esc as small keycaps. */
    function keys(text) {
        return escapeHtml(text).replace(/(?<![\w])((?:(?:Ctrl|Alt|Shift)\+)*(?:Ctrl|Alt|Shift|Esc|Enter|Tab|Delete|Backspace|F3|[A-Z0](?![a-z])|[+−\-\\←→]))(?![\w])/g, '<kbd>$1</kbd>');
    }
    function setTab(next) {
        tab = next;
        document.querySelectorAll('[data-manual-tab]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.manualTab === tab)));
        render();
    }
    /* section: the heading to start at (the note editor's 快捷鍵和滑鼠用法 opens 編輯快捷鍵). */
    async function open(startTab = 'features', {section = ''} = {}) {
        const from = document.activeElement;
        back = from && from !== document.body ? from : null;
        if (section) $('manual-search').value = '';
        $('manualModal').classList.add('active');
        $('manual-version').textContent = number ? number + '（' + date + '）' : '';
        setTab(startTab);
        try {await load(); render();} catch (error) {$('manual-body').innerHTML = '<p class="manual-empty">' + escapeHtml(error.message) + '</p>';}
        const body = $('manual-body'), heading = section && [...body.querySelectorAll('h4')].find(h => h.textContent === section);
        body.scrollTop = 0;
        if (heading) body.scrollTop = heading.getBoundingClientRect().top - body.getBoundingClientRect().top;
        setTimeout(() => $('manual-search').focus({preventScroll: true}), 30);
    }
    function close() {
        $('manualModal').classList.remove('active');
        // Opened while writing: back to the same place in the note.
        if (back?.closest?.('#modal-text') && document.getElementById('noteModal').classList.contains('active')) {back.focus({preventScroll: true}); restoreEditorSelection();}
        back = null;
    }
    function start() {
        const button = $('drive-manual');
        if (button && number) button.textContent = number + '・使用說明書';
        button?.addEventListener('click', () => void open());
        document.querySelectorAll('[data-manual-tab]').forEach(b => b.addEventListener('click', () => setTab(b.dataset.manualTab)));
        $('manual-search')?.addEventListener('input', render);
        $('manualModal')?.addEventListener('keydown', event => {if (event.key === 'Escape') {event.preventDefault(); close();}});
    }
    return {start, open, close, version: number};
})();
function closeManualModal() {noteManual.close();}
noteManual.start();
/* Source: 99-math.js */
/* 公式（LaTeX）：筆記裡的公式存成 <span data-note-math="inline|block" contenteditable="false">LaTeX 原始碼</span>。
 *  - 顯示：用 KaTeX 排版，畫在這個 span 的 shadow DOM 裡；存檔、搜尋、複製用的都還是原始碼，
 *    所以排版結果永遠不會被存進筆記，也不會弄亂內容。沒有公式的筆記完全不會載入 KaTeX（不影響速度）。
 *  - 輸入：工具列「∑ 公式」；在編輯區打 $$…$$、\[…\]、\(…\)；或直接貼上 Claude／網頁上的公式。
 *  - 雙擊編輯區裡的公式可以修改。
 */
const noteMath = (() => {
    'use strict';
    const SELECTOR = '[data-note-math]';
    const BASE = 'assets/katex/';
    const DELIMITERS = /\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)/g;
    const SHADOW_CSS = '.katex-display{margin:.3em 0}.katex .katex-mathml{display:none}';
    let loadJob = null, sheet = null, cssText = '';
    const historyStep = () => {try {noteEditorHistory.step();} catch (_) {}};   // each formula change is its own undo step
    const rendered = new WeakMap();

    /* ---------- loading KaTeX only when a formula is on screen ---------- */
    const script = src => new Promise((resolve, reject) => {const s = document.createElement('script'); s.src = src; s.async = true; s.onload = resolve; s.onerror = () => reject(new Error('公式工具載入失敗')); document.head.append(s);});
    function load() {
        return loadJob ||= (async () => {
            const v = '?v=' + encodeURIComponent(window.NOTE_SITE_CONFIG?.release || '');
            const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = BASE + 'katex.min.css' + v; document.head.append(link);   // fonts
            const [css] = await Promise.all([fetch(BASE + 'katex.min.css' + v).then(r => r.ok ? r.text() : ''), script(BASE + 'katex.min.js' + v)]);
            await script(BASE + 'mhchem.min.js' + v).catch(() => {});                       // \ce{…} chemistry
            cssText = css.replace(/@font-face\{[^}]*\}/g, '') + SHADOW_CSS;
            try {if (document.adoptedStyleSheets && CSSStyleSheet.prototype.replaceSync) {sheet = new CSSStyleSheet(); sheet.replaceSync(cssText);}} catch (_) {sheet = null;}
        })().catch(error => {loadJob = null; throw error;});
    }
    const drawn = new Map();                                                // the same formula drawn again (list refresh) costs nothing
    function toHtml(tex, block) {
        const key = (block ? 'B' : 'I') + tex;
        let html = drawn.get(key);
        if (html === undefined) {
            html = window.katex.renderToString(tex, {displayMode: block, throwOnError: false, strict: 'ignore', trust: false, output: 'html', maxExpand: 500});
            if (drawn.size > 400) drawn.delete(drawn.keys().next().value);
        } else drawn.delete(key);
        drawn.set(key, html);
        return html;
    }
    function renderHost(host) {
        const tex = host.textContent, block = host.getAttribute('data-note-math') === 'block', key = (block ? 'B' : 'I') + tex;
        if (rendered.get(host) === key && host.shadowRoot) return;
        let root = host.shadowRoot;
        try {root ||= host.attachShadow({mode: 'open'});} catch (_) {return;}
        const html = toHtml(tex, block);
        if (sheet) {root.adoptedStyleSheets = [sheet]; root.innerHTML = html;}
        else root.innerHTML = '<style>' + cssText + '</style>' + html;
        rendered.set(host, key);
        return block;
    }
    // A wide formula on its own line (phones) is shrunk a little to fit, down to 70 %; beyond that it scrolls sideways.
    function fit(hosts) {
        const sizes = hosts.filter(h => h.isConnected && h.shadowRoot).map(h => [h, h.clientWidth, h.scrollWidth]);   // read all first…
        for (const [host, width, wide] of sizes) {                                                                     // …then change
            const katex = host.shadowRoot.querySelector('.katex'), now = parseFloat(katex?.style.fontSize) / 1.21 || 1;
            if (katex && width && wide > width + 1 && now > .7) katex.style.fontSize = (1.21 * Math.max(.7, now * width / wide)).toFixed(3) + 'em';
        }
    }
    const refit = root => fit([...root.querySelectorAll('[data-note-math="block"]')]);   // after something hidden was opened
    let queue = new Set(), scheduled = false;
    function render(root = document) {
        const hosts = root.matches?.(SELECTOR) ? [root] : [...(root.querySelectorAll?.(SELECTOR) || [])];
        if (!hosts.length) return Promise.resolve();
        hosts.forEach(h => queue.add(h));
        if (scheduled) return loadJob || Promise.resolve();
        scheduled = true;
        return load().then(() => new Promise(resolve => {
            const step = () => {
                const start = performance.now(), blocks = [];
                for (const host of queue) {
                    queue.delete(host);
                    if (host.isConnected && renderHost(host)) blocks.push(host);
                    if (performance.now() - start > 12) break;                // keep each slice short
                }
                if (blocks.length) fit(blocks);
                if (queue.size) requestAnimationFrame(step); else {scheduled = false; resolve();}
            };
            step();
        })).catch(() => {scheduled = false; queue.clear();});
    }

    /* ---------- creating formulas ---------- */
    const clean = tex => String(tex || '').replace(/ /g, ' ').trim();
    function makeHost(tex, block) {
        const host = document.createElement('span');
        host.setAttribute('data-note-math', block ? 'block' : 'inline');
        host.setAttribute('contenteditable', 'false');
        host.textContent = clean(tex);
        return host;
    }
    const hostHtml = (tex, block) => makeHost(tex, block).outerHTML;
    // Put the caret right after a formula. After a formula on its own line with nothing behind it,
    // the browser has no place for the caret, so a line break gives it one.
    function caretAfter(host) {
        const range = document.createRange();
        let next = host.nextSibling;
        while (next && next.nodeType === 3 && !next.data) next = next.nextSibling;
        if (host.getAttribute('data-note-math') === 'block' && (!next || (next.nodeType === 1 && next.localName !== 'br' && getComputedStyle(next).display !== 'inline'))) {
            const br = document.createElement('br'); host.after(br); range.setStartBefore(br);
        } else range.setStartAfter(host);
        range.collapse(true);
        const selection = getSelection(); selection.removeAllRanges(); selection.addRange(range);
    }
    // Text → text + formulas (for $$…$$, \[…\], \(…\)); returns null when there is nothing to change.
    function splitText(text) {
        DELIMITERS.lastIndex = 0;
        if (!DELIMITERS.test(text)) return null;
        DELIMITERS.lastIndex = 0;
        const parts = []; let last = 0, m;
        while ((m = DELIMITERS.exec(text))) {
            const tex = m[1] ?? m[2] ?? m[3];
            if (!clean(tex)) continue;
            if (m.index > last) parts.push(text.slice(last, m.index));
            parts.push(makeHost(tex, m[3] == null));                        // \( … \) is inline; $$ and \[ are their own line
            last = m.index + m[0].length;
        }
        if (!parts.some(p => typeof p !== 'string')) return null;
        if (last < text.length) parts.push(text.slice(last));
        return parts;
    }
    // Turn written delimiters in a part of the page into formulas (skips code and existing formulas).
    function convertDelimiters(root) {
        if (!root || !/\$\$|\\\[|\\\(/.test(root.textContent || '')) return 0;
        const nodes = [], walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {acceptNode: n => n.parentElement?.closest(SELECTOR + ',code,pre,textarea,script,style') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT});
        for (let n; (n = walker.nextNode());) if (/\$\$|\\\[|\\\(/.test(n.data)) nodes.push(n);
        const hosts = [];
        for (const node of nodes) {
            const parts = splitText(node.data);
            if (!parts) continue;
            node.replaceWith(...parts); hosts.push(...parts.filter(p => typeof p !== 'string'));
        }
        return hosts.length ? hosts : 0;
    }

    /* ---------- paste: formulas copied from Claude or web pages ---------- */
    const TOKEN = i => '⁣NDMATH' + i + '⁣';
    function texOf(element) {
        const annotation = element.querySelector('annotation[encoding="application/x-tex"], annotation[encoding="TeX"]');
        return clean(annotation?.textContent || element.getAttribute?.('alttext') || element.querySelector?.('math')?.getAttribute('alttext') || '');
    }
    // Replace math in pasted HTML with placeholders; after the normal clean-up they become formulas.
    function preparePaste(html) {
        if (!/katex|<math|\$\$|\\\[|\\\(/i.test(html)) return null;
        const doc = new DOMParser().parseFromString(html, 'text/html'), found = [];
        const take = (element, block) => {const tex = texOf(element); if (!tex) return false; element.replaceWith(doc.createTextNode(TOKEN(found.length))); found.push({tex, block}); return true;};
        for (const el of [...doc.querySelectorAll('.katex-display')]) take(el, true);
        for (const el of [...doc.querySelectorAll('.katex')]) if (el.isConnected) take(el, false);
        for (const el of [...doc.querySelectorAll('math')]) if (el.isConnected) take(el, el.getAttribute('display') === 'block');
        // Written delimiters inside the pasted text.
        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT), texts = [];
        for (let n; (n = walker.nextNode());) if (/\$\$|\\\[|\\\(/.test(n.data) && !n.parentElement?.closest('code,pre')) texts.push(n);
        for (const node of texts) node.data = node.data.replace(DELIMITERS, (all, a, b, c) => {const tex = a ?? b ?? c; if (!clean(tex)) return all; found.push({tex, block: c == null}); return TOKEN(found.length - 1);});
        if (!found.length) return null;
        return {html: doc.body.innerHTML, found};
    }
    function finishPaste(html, found) {
        return html.replace(/⁣NDMATH(\d+)⁣/g, (all, i) => found[i] ? hostHtml(found[i].tex, found[i].block) : '');
    }
    // Plain text (for example Markdown copied from Claude): $$…$$, \[…\], \(…\), and $…$ that is clearly math.
    function preparePlain(text) {
        const found = [];
        let out = String(text || '').replace(DELIMITERS, (all, a, b, c) => {const tex = a ?? b ?? c; if (!clean(tex)) return all; found.push({tex, block: c == null}); return TOKEN(found.length - 1);});
        out = out.replace(/(^|[^\\$\w])\$(?!\s)([^$\n]{1,160}?)\$(?![\w$])/g, (all, before, tex) => {
            if (/\s$/.test(tex) || (!/[\\^_{}]/.test(tex) && !/^[A-Za-z]$/.test(tex))) return all;    // "$5 and $10" stays text
            found.push({tex, block: false}); return before + TOKEN(found.length - 1);
        });
        return found.length ? {text: out, found} : null;
    }

    /* ---------- typing $$…$$ (or \[…\], \(…\)) turns into a formula ---------- */
    function afterTyping(event) {
        // A whole block of text inserted at once (keyboard tools, dictation…) with $$…$$ inside.
        if (event.inputType === 'insertText' && (event.data || '').length > 2 && /\$\$|\\\[|\\\(/.test(event.data)) {
            const hosts = convertDelimiters(event.currentTarget);
            if (hosts) {caretAfter(hosts.at(-1)); return;}
        }
        if (event.inputType !== 'insertText' || !/[$\])]$/.test(event.data || '')) return;
        const selection = getSelection();
        if (!selection?.isCollapsed || !selection.rangeCount) return;
        const node = selection.anchorNode, offset = selection.anchorOffset;
        if (node?.nodeType !== 3 || node.parentElement?.closest(SELECTOR + ',code,pre')) return;
        const before = node.data.slice(Math.max(0, offset - 600), offset);
        const m = /(\$\$([^$]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\))$/.exec(before);
        if (!m || !clean(m[2] ?? m[3] ?? m[4])) return;
        historyStep();                                                   // Ctrl+Z after this gives back the typed $$…$$
        const start = offset - m[1].length, host = makeHost(m[2] ?? m[3] ?? m[4], m[4] == null);
        const range = document.createRange(); range.setStart(node, start); range.setEnd(node, offset);
        range.deleteContents(); range.insertNode(host);
        caretAfter(host);
        historyStep();
        void render(host);
    }

    /* ---------- ∑ 公式 dialog ---------- */
    let target = null, savedRange = null;
    const $ = id => document.getElementById(id);
    function preview() {
        const box = $('math-preview'), tex = clean($('math-input').value);
        if (!tex) {box.textContent = '在上面輸入公式，這裡會即時顯示。'; box.classList.add('math-preview-empty'); return;}
        box.classList.remove('math-preview-empty');
        load().then(() => {box.innerHTML = toHtml(tex, $('math-block').checked);}).catch(error => {box.textContent = error.message;});
    }
    function openDialog(host = null) {
        const editor = $('modal-text'), selection = getSelection();
        target = host;
        savedRange = !host && selection?.rangeCount && editor.contains(selection.anchorNode) ? selection.getRangeAt(0).cloneRange() : (!host && typeof savedEditorRange !== 'undefined' && savedEditorRange ? savedEditorRange.cloneRange() : null);
        const selectedText = savedRange && !savedRange.collapsed ? savedRange.toString() : '';
        $('math-input').value = host ? host.textContent : selectedText;
        $('math-block').checked = host ? host.getAttribute('data-note-math') === 'block' : false;
        $('math-insert').textContent = host ? '更新公式' : '插入公式';
        $('math-delete').hidden = !host;
        $('mathModal').classList.add('active');
        preview();
        setTimeout(() => $('math-input').focus(), 30);
    }
    function closeDialog() {$('mathModal').classList.remove('active'); target = null;}
    function commit() {
        const tex = clean($('math-input').value), block = $('math-block').checked, editor = $('modal-text');
        if (!tex) {$('math-input').focus(); return;}
        historyStep();
        if (target?.isConnected) {
            target.textContent = tex; target.setAttribute('data-note-math', block ? 'block' : 'inline');
            void render(target);
        } else {
            const host = makeHost(tex, block);
            let range = savedRange && editor.contains(savedRange.commonAncestorContainer) ? savedRange : null;
            if (!range) {range = document.createRange(); range.selectNodeContents(editor); range.collapse(false);}
            range.deleteContents(); range.insertNode(host);
            caretAfter(host);
            void render(host);
        }
        editor.dispatchEvent(new Event('input', {bubbles: true}));
        historyStep();
        closeDialog();
        editor.focus({preventScroll: true});
    }
    function removeTarget() {
        if (target?.isConnected) {historyStep(); target.remove(); $('modal-text').dispatchEvent(new Event('input', {bubbles: true})); historyStep();}
        closeDialog();
    }

    function start() {
        // Render formulas wherever they appear (note list, editor, AI pop-ups…).
        const pending = new Set(); let frame = 0;
        new MutationObserver(records => {
            for (const r of records) for (const node of r.addedNodes) {
                if (node.nodeType !== 1) continue;
                if (node.matches(SELECTOR)) pending.add(node); else if (node.firstElementChild && node.querySelector(SELECTOR)) node.querySelectorAll(SELECTOR).forEach(h => pending.add(h));
            }
            if (pending.size && !frame) frame = requestAnimationFrame(() => {frame = 0; const list = [...pending]; pending.clear(); list.forEach(h => queue.add(h)); void render(list[0]);});
        }).observe(document.body, {childList: true, subtree: true});
        if (document.querySelector(SELECTOR)) void render(document);
        // Formula fonts arrive a moment after the first drawing and make formulas wider: check the fit again.
        document.fonts?.addEventListener?.('loadingdone', () => {if (loadJob) requestAnimationFrame(() => fit([...document.querySelectorAll('[data-note-math="block"]')]));});
        document.addEventListener('toggle', event => {if (event.target.open && event.target.matches?.('.note-text details')) refit(event.target);}, true);
        const editor = $('modal-text');
        editor?.addEventListener('input', afterTyping);
        editor?.addEventListener('dblclick', event => {const host = event.target.closest?.(SELECTOR); if (host) {event.preventDefault(); openDialog(host);}});
        // Phones and tablets: one tap on a formula opens it (there is no double-click there).
        let tap = null;
        editor?.addEventListener('pointerdown', event => {const host = event.pointerType === 'touch' ? event.target.closest?.(SELECTOR) : null; tap = host ? {host, x: event.clientX, y: event.clientY} : null;});
        editor?.addEventListener('pointerup', event => {
            const start = tap; tap = null;
            if (start && event.target.closest?.(SELECTOR) === start.host && Math.hypot(event.clientX - start.x, event.clientY - start.y) < 10) {event.preventDefault(); openDialog(start.host);}
        });
        $('editor-math')?.addEventListener('mousedown', event => event.preventDefault());
        $('editor-math')?.addEventListener('click', () => openDialog());
        $('math-input')?.addEventListener('input', preview);
        $('math-block')?.addEventListener('change', preview);
        $('math-input')?.addEventListener('keydown', event => {if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {event.preventDefault(); commit();}});
        $('math-insert')?.addEventListener('click', commit);
        $('math-delete')?.addEventListener('click', removeTarget);
        document.querySelectorAll('[data-math-snippet]').forEach(button => button.addEventListener('click', () => {
            const input = $('math-input'), snippet = button.dataset.mathSnippet, at = input.selectionStart ?? input.value.length, end = input.selectionEnd ?? at;
            input.value = input.value.slice(0, at) + snippet + input.value.slice(end);
            const caret = at + (snippet.indexOf('{}') >= 0 ? snippet.indexOf('{}') + 1 : snippet.length);
            input.focus(); input.setSelectionRange(caret, caret); preview();
        }));
    }
    return {start, render, refit, load, convertDelimiters, preparePaste, finishPaste, preparePlain, makeHost, openDialog, closeDialog};
})();
function closeMathModal() {noteMath.closeDialog();}
noteMath.start();
/* Source: 99-memo.js */
/* 備忘錄: notes ticked with the green check (from any subject) plus a free text box.
 * Saved in one small file in the Drive root (nd-memo.json), shared by all subjects and devices, with a
 * copy on this device so the checks show at once and it also works offline. Ticking never changes the
 * note itself (no new version, nothing in 編輯紀錄). Ticks stay until removed by hand.
 * Merging two devices: for each note the newer tick / untick wins; for the text, the newer text wins. */
const noteMemo = (() => {
    'use strict';
    const FILE = 'nd-memo.json', STORE = 'nd-memo', REVEAL = 'nd-memo-reveal';
    const KEEP_UNTICKED = 90 * 86400000;   // remembered for merging only
    const $ = id => document.getElementById(id);
    const currentBook = () => String(noteDriveBoot?.book || '');
    const keyOf = (book, id) => book + ':' + id;
    const parseKey = key => {const i = key.indexOf(':'); return {book: key.slice(0, i), id: key.slice(i + 1)};};
    const typing = node => !!(node?.isContentEditable || node?.closest?.('input,textarea,select,[role="textbox"],[role="combobox"]'));
    const CHECK_PATH = '<path d="M3 12l3-3 4 4 8-8 3 3-11 11Z"/>';
    let data = clean(readLocal()), pulledAt = 0, pushTimer = 0, pulling = null, saving = false, status = 'saved';

    function clean(raw) {
        const out = {notes: {}, text: '', textAt: 0};
        if (!raw || typeof raw !== 'object') return out;
        if (raw.notes && typeof raw.notes === 'object') {
            for (const [key, value] of Object.entries(raw.notes)) {
                const at = Number(value?.at) || 0;
                if (!at || !key.includes(':')) continue;
                out.notes[key] = {on: !!value.on, at, label: String(value.label || '').slice(0, 80)};
            }
        }
        if (typeof raw.text === 'string') out.text = raw.text.slice(0, 20000);
        out.textAt = Number(raw.textAt) || 0;
        return out;
    }
    // b wins ties, so this device's copy is kept when nothing is newer.
    function merge(a, b) {
        a = clean(a); b = clean(b);
        const notes = {...a.notes};
        for (const [key, value] of Object.entries(b.notes)) if (!notes[key] || value.at >= notes[key].at) notes[key] = value;
        const limit = Date.now() - KEEP_UNTICKED;
        for (const [key, value] of Object.entries(notes)) if (!value.on && value.at < limit) delete notes[key];
        const text = b.textAt >= a.textAt ? b : a;
        return {notes, text: text.text, textAt: text.textAt};
    }
    const canon = value => {const c = clean(value); return JSON.stringify({notes: Object.entries(c.notes).sort(([x], [y]) => x < y ? -1 : x > y ? 1 : 0), text: c.text, textAt: c.textAt});};
    function readLocal() {try {return JSON.parse(localStorage.getItem(STORE) || 'null');} catch (_) {return null;}}
    function storeLocal() {try {localStorage.setItem(STORE, JSON.stringify(data));} catch (_) {}}

    function checked(id, book = currentBook()) {return !!data.notes[keyOf(book, String(id))]?.on;}
    function hasContent() {return !!data.text.trim() || Object.values(data.notes).some(v => v.on);}
    function labelFor(note) {
        return note.title || notePlainText(note.text || '').replace(/\s+/g, ' ').trim().slice(0, 60) || '（沒有文字的筆記）';
    }
    function buttonHtml(id) {
        const on = checked(id), label = on ? '從備忘錄移除' : '放進備忘錄';
        return '<button type="button" class="note-memo-button" data-note-memo="' + escapeAttribute(id) + '" aria-pressed="' + on + '" aria-label="' + label + '" title="' + label + '" data-on-click="toggleNoteMemo" data-args="[' + inlineJsArgument(id) + ']">' +
            '<svg viewBox="0 0 24 24" fill="' + (on ? 'currentColor' : 'none') + '" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true" focusable="false">' + CHECK_PATH + '</svg></button>';
    }
    function paintButton(button) {
        const on = checked(button.dataset.noteMemo), label = on ? '從備忘錄移除' : '放進備忘錄';
        if (button.getAttribute('aria-pressed') === String(on)) return;
        button.setAttribute('aria-pressed', String(on));
        button.setAttribute('aria-label', label); button.title = label;
        button.querySelector('svg')?.setAttribute('fill', on ? 'currentColor' : 'none');
    }
    function paintAll() {document.querySelectorAll('#note-list .note-memo-button').forEach(paintButton);}
    function paintDot() {
        const button = $('dock-memo'), dot = button?.querySelector('.dock-memo-dot');
        if (!dot) return;
        dot.hidden = !hasContent();
        button.dataset.toolDetail = (hasContent() ? '裡面有東西 · ' : '') + 'M';
    }
    function setStatus(next) {
        status = next;
        const node = $('memo-status');
        if (node) node.textContent = {saved: '已存到雲端', saving: '儲存中…', local: '先存在這台裝置，連上網路後會上傳'}[status] || '';
    }

    /* ---------- cloud ---------- */
    function push(delay = 1200) {
        clearTimeout(pushTimer); setStatus('saving');
        pushTimer = setTimeout(() => {pushTimer = 0; void save();}, delay);
    }
    async function save() {
        if (saving) {push(600); return;}
        saving = true;
        try {
            const result = await noteDriveServer.rootJsonUpdate(FILE, current => ({...merge(current, data), updatedAt: new Date().toISOString()}));
            pulledAt = Date.now();
            apply(merge(result, data));
            if (!pushTimer) setStatus('saved');
        } catch (_) {if (!pushTimer) setStatus('local');}
        finally {saving = false;}
    }
    function flush() {if (pushTimer) {clearTimeout(pushTimer); pushTimer = 0; return save();} return Promise.resolve();}
    function pull(force = false, gap = 20000) {
        if (pulling) return pulling;
        if (!force && Date.now() - pulledAt < gap) return Promise.resolve();
        pulling = (async () => {
            try {
                const remote = await noteDriveServer.rootJsonRead(FILE);
                pulledAt = Date.now();
                const merged = merge(remote, data);
                apply(merged);
                // This device has ticks or text the cloud doesn't have yet (e.g. made offline).
                if (canon(merged) !== canon(remote)) push(300);
                else if (!pushTimer && !saving) setStatus('saved');
            } catch (_) {if (!pushTimer && !saving) setStatus('local');}
            finally {pulling = null;}
        })();
        return pulling;
    }
    function apply(next) {
        if (canon(next) === canon(data)) return;
        data = clean(next); storeLocal();
        paintAll(); paintDot();
        if (isOpen()) {
            renderList();
            const box = $('memo-text');
            if (document.activeElement !== box && box.value !== data.text) box.value = data.text;
        }
    }

    /* ---------- ticking ---------- */
    function toggle(id) {
        const note = resolveLinkedNote(id);
        if (!note) return;
        const on = !checked(note.id);
        data.notes[keyOf(currentBook(), String(note.id))] = {on, at: Date.now(), label: labelFor(note)};
        storeLocal();
        document.querySelectorAll('.note-memo-button[data-note-memo="' + CSS.escape(String(note.id)) + '"]').forEach(paintButton);
        paintDot();
        if (isOpen()) renderList();
        push();
    }
    function untick(keys) {
        const now = Date.now();
        for (const key of keys) if (data.notes[key]?.on) data.notes[key] = {...data.notes[key], on: false, at: now};
        storeLocal(); paintAll(); paintDot(); renderList(); push();
    }

    /* ---------- the window ---------- */
    const isOpen = () => !!$('memoModal')?.classList.contains('active');
    const dayKey = ms => {const d = new Date(ms); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();};
    function dayTitle(ms) {
        const d = new Date(ms), now = new Date(), yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
        if (dayKey(ms) === dayKey(now.getTime())) return '今天';
        if (dayKey(ms) === dayKey(yesterday.getTime())) return '昨天';
        return (d.getFullYear() !== now.getFullYear() ? d.getFullYear() + '/' : '') + (d.getMonth() + 1) + '/' + d.getDate() + '（週' + '日一二三四五六'[d.getDay()] + '）';
    }
    function entries() {
        return Object.entries(data.notes).filter(([, v]) => v.on)
            .map(([key, v]) => ({key, ...parseKey(key), at: v.at, label: v.label}))
            .sort((a, b) => b.at - a.at);
    }
    function renderList() {
        const list = $('memo-list');
        if (!list) return;
        const items = entries();
        if (!items.length) {
            list.innerHTML = '<p class="memo-empty">還沒有打勾的筆記。按筆記左上角星號下面的勾勾，就會放進這裡。</p>';
            return;
        }
        const titles = new Map((noteDriveBoot?.books || []).map(b => [b.id, b.title])), here = currentBook();
        const days = new Map();
        for (const item of items) {const day = dayKey(item.at); if (!days.has(day)) days.set(day, []); days.get(day).push(item);}
        let html = '';
        for (const [day, group] of days) {
            html += '<section class="memo-day"><div class="memo-day-head"><h4>' + escapeHtml(dayTitle(group[0].at)) + '</h4>' +
                '<button type="button" data-memo-clear-day="' + escapeAttribute(day) + '">清除這一天</button></div><ul>';
            for (const item of group) {
                let label = item.label || '（沒有文字的筆記）', gone = false;
                if (item.book === here) {
                    const note = resolveLinkedNote(item.id);
                    if (note) label = labelFor(note); else if (notesData.length) {label = '（這則筆記已刪除）'; gone = true;}
                }
                html += '<li class="memo-item' + (gone ? ' memo-gone' : '') + '"><button type="button" class="memo-open" data-memo-open="' + escapeAttribute(item.key) + '"' + (gone ? ' disabled' : '') + '>' +
                    '<span class="memo-book">' + escapeHtml(titles.get(item.book) || item.book) + '</span><span class="memo-label">' + escapeHtml(label) + '</span></button>' +
                    '<button type="button" class="memo-remove" data-memo-remove="' + escapeAttribute(item.key) + '" aria-label="從備忘錄移除" title="從備忘錄移除">' +
                    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6 6 18"/></svg></button></li>';
            }
            html += '</ul></section>';
        }
        list.innerHTML = html;
    }
    function open() {
        const modal = $('memoModal');
        if (!modal || isOpen()) return;
        renderList();
        $('memo-text').value = data.text;
        setStatus(pushTimer || saving ? 'saving' : status);
        modal.classList.add('active');
        // No focus in the text box: on a phone that would pop up the keyboard just to look at the list.
        setTimeout(() => $('memo-title')?.focus({preventScroll: true}), 30);
        void pull(false, 15000);
    }
    function close() {
        if (!isOpen()) return;
        $('memoModal').classList.remove('active');
        if (document.activeElement?.closest?.('#memoModal')) document.activeElement.blur();
        void flush();
    }
    async function openEntry(key) {
        const item = parseKey(key);
        if (item.book === currentBook()) {
            const note = resolveLinkedNote(item.id);
            if (!note) return;
            close(); locateNote(note.id);
            return;
        }
        // Another subject: open it and show the note there.
        const select = $('drive-book');
        if (!select || select.disabled || ![...select.options].some(o => o.value === item.book)) return;
        try {sessionStorage.setItem(REVEAL, JSON.stringify({book: item.book, id: item.id, at: Date.now()}));} catch (_) {}
        await flush();
        close();
        select.value = item.book;
        select.dispatchEvent(new Event('change'));
        setTimeout(() => {if (select.value !== item.book && !select.disabled) showPreviewModeToast('這個科目還有內容在同步，等同步完成再切換。');}, 3000);
    }
    function revealPending() {
        let wanted = null;
        try {wanted = JSON.parse(sessionStorage.getItem(REVEAL) || 'null');} catch (_) {}
        if (!wanted || wanted.book !== currentBook() || Date.now() - wanted.at > 120000) return;
        const started = Date.now();
        const tick = () => {
            const note = window.noteDriveStartupComplete && document.querySelector('#note-list .note-item') ? resolveLinkedNote(wanted.id) : null;
            if (note) {try {sessionStorage.removeItem(REVEAL);} catch (_) {} locateNote(note.id); return;}
            if (Date.now() - started < 30000) setTimeout(tick, 300); else try {sessionStorage.removeItem(REVEAL);} catch (_) {}
        };
        tick();
    }

    function start() {
        const modal = $('memoModal');
        if (!modal) return;
        $('memo-list').addEventListener('click', event => {
            const opener = event.target.closest('[data-memo-open]'), remover = event.target.closest('[data-memo-remove]'), day = event.target.closest('[data-memo-clear-day]');
            if (opener) void openEntry(opener.dataset.memoOpen);
            else if (remover) untick([remover.dataset.memoRemove]);
            else if (day) {
                const keys = entries().filter(item => dayKey(item.at) === day.dataset.memoClearDay).map(item => item.key);
                const title = day.closest('.memo-day')?.querySelector('h4')?.textContent || '這一天';
                if (keys.length && confirm('要把「' + title + '」的 ' + keys.length + ' 則筆記從備忘錄移除嗎？\n（只是拿掉勾勾，筆記本身不會刪除）')) untick(keys);
            }
        });
        $('memo-text').addEventListener('input', event => {
            data.text = event.target.value.slice(0, 20000); data.textAt = Date.now();
            storeLocal(); paintDot(); push(1500);
        });
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && isOpen() && !event.isComposing) {event.preventDefault(); close(); return;}
            if (event.key?.toLowerCase() !== 'm' || event.altKey || event.ctrlKey || event.metaKey || event.isComposing || event.keyCode === 229 || event.repeat) return;
            if (typing(event.target) || typing(document.activeElement)) return;
            if (isOpen()) {event.preventDefault(); close(); return;}
            if (!window.noteDriveStartupComplete || document.querySelector('.modal-overlay.active') || $('imageViewer')?.classList.contains('active') || document.querySelector('.container')?.inert) return;
            event.preventDefault(); open();
        });
        // Coming back to this window (e.g. from the exam site next to it): pick up changes from other devices.
        window.addEventListener('focus', () => void pull(false, 60000));
        document.addEventListener('visibilitychange', () => {if (document.hidden) void flush(); else void pull(false, 60000);});
        window.addEventListener('pagehide', () => void flush());
        const first = () => setTimeout(() => void pull(true), 2500);
        if (window.noteDriveStartupComplete) first();
        else window.addEventListener('note-drive-state', function once(event) {if (event.detail?.loaded) {removeEventListener('note-drive-state', once); first();}});
        revealPending();
    }
    return {start, open, close, toggle, checked, buttonHtml, paintDot, pull, flush, merge, isOpen};
})();
function toggleNoteMemo(id) {noteMemo.toggle(id);}
function openMemoModal() {noteMemo.open();}
function closeMemoModal() {noteMemo.close();}
noteMemo.start();
/* Source: 99-mouse-shortcuts.js */
/* 滑鼠快捷鍵 — the owner likes to use the site with the mouse in one hand.
 * - Reading: hold the right button and turn the wheel = previous / next page (while searching:
 *   previous / next hit, like F3). Only then is the right-click menu skipped; a plain right-click
 *   still opens it (查結構／複製, 99-context-menu.js).
 * - Note editor, text selected: left click on the selection = text colour, middle click on it =
 *   highlighter (both the colour used last). The same click again takes that colour off.
 *   Right button held on the selection + wheel = change the colour through the same palette as
 *   Alt+F (or Alt+H, when the last mouse action on that selection was the highlighter); let go = done.
 *   A plain right-click there opens the small tool bar (99-context-menu.js).
 * - Outside the editor: middle click = open / close 備忘錄 (a link keeps its own middle click).
 * Side buttons stay as they were (front = 新增／儲存, back = 返回一步). */
const noteMouseShortcuts = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const WHEEL_STEP = 50, WHEEL_GAP_MS = 120, CLICK_SLOP = 4;
    let lastPointer = 'mouse', right = null, left = null, middle = null, middleDoneAt = 0, lastColour = null;
    const sameRange = (a, b) => !!a && !!b && a.compareBoundaryPoints(Range.START_TO_START, b) === 0 && a.compareBoundaryPoints(Range.END_TO_END, b) === 0;

    const editorOpen = () => !!$('noteModal')?.classList.contains('active');
    // Windows other than 備忘錄 (and the big picture viewer) that sit over the notes.
    const otherWindowOpen = () => [...document.querySelectorAll('.modal-overlay.active')].some(o => o.id !== 'memoModal') || !!$('imageViewer')?.classList.contains('active');
    const skipTarget = node => !!node?.closest?.('img, [data-inline-image], [data-note-math], .inline-image-controls, .note-table-controls, button, input, select, textarea');
    const plainButton = event => !event.shiftKey && !event.ctrlKey && !event.altKey && !event.metaKey;

    // The selected text in the editor, if (x, y) is on it.
    function selectionAt(x, y) {
        const selection = getSelection(), editor = $('modal-text');
        if (!selection?.rangeCount || selection.isCollapsed || !editor) return null;
        const range = selection.getRangeAt(0);
        if (!editor.contains(range.commonAncestorContainer)) return null;
        for (const r of range.getClientRects()) if (r.width && x >= r.left - 1 && x <= r.right + 1 && y >= r.top - 1 && y <= r.bottom + 1) return range;
        return null;
    }
    function colourSelection(range, command, pickerId) {
        const selection = getSelection();
        selection.removeAllRanges(); selection.addRange(range);
        rememberEditorSelection();
        // remember:false — the colour in use is already the last one; nothing is added to the saved colours.
        try {noteEditorHistory.step();} catch (_) {}
        toggleFormatColor(command, pickerId, {remember: false});
        try {noteEditorHistory.step();} catch (_) {}
        const now = getSelection();
        lastColour = now?.rangeCount ? {pickerId, range: now.getRangeAt(0).cloneRange()} : null;
    }
    /* Editor: right button held on the selection + wheel → palette. */
    function editorWheel(direction) {
        let chord = editorColorChord;
        if (!chord?.mouse) {
            const selection = getSelection();
            selection.removeAllRanges(); selection.addRange(right.range);
            try {noteEditorHistory.step();} catch (_) {}
            chord = startMouseColorChord(right.pickerId);
            openEditorColorPalette(chord, direction);
        } else cycleEditorChordColor(chord, direction);
    }
    function endEditorWheel() {
        if (!editorColorChord?.mouse) return;
        finishEditorColorChord();
        try {noteEditorHistory.step();} catch (_) {}
        const now = getSelection();
        if (right?.pickerId && now?.rangeCount) lastColour = {pickerId: right.pickerId, range: now.getRangeAt(0).cloneRange()};
    }

    /* ---------- right button + wheel ---------- */
    function step(direction) {
        const navigation = $('note-search-navigation');
        if (navigation && !navigation.hidden && $('search-input').value.trim()) {void noteSearchNavigation.move(direction); return;}
        const state = noteBrowse.state();
        if (state.size && state.count > 1) {
            if (!noteBrowse.step(direction)) showPreviewModeToast(direction > 0 ? '已經是最後一頁' : '已經是第一頁');
            return;
        }
        window.scrollBy({top: direction * innerHeight * 0.85, behavior: 'smooth'});
    }
    function onWheel(event) {
        // Some browsers report no buttons on wheel events: then trust our own record (cleared on mouseup,
        // on any mouse move without the right button, and when the window loses focus).
        if (!right || right.up || (event.buttons && !(event.buttons & 2))) return;
        if (right.range) {   // editor palette
            if (!editorOpen()) return;
            event.preventDefault(); event.stopPropagation();
            right.wheeled = true;
            right.total += event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1);
            const now = performance.now();
            if (Math.abs(right.total) < WHEEL_STEP || now - right.last < WHEEL_GAP_MS) return;
            const direction = right.total > 0 ? 1 : -1;
            right.total = 0; right.last = now;
            editorWheel(direction);
            return;
        }
        if (editorOpen() || otherWindowOpen() || noteMemo.isOpen() || document.querySelector('.container')?.inert) return;
        event.preventDefault(); event.stopPropagation();
        right.wheeled = true;
        right.total += event.deltaY * (event.deltaMode === 1 ? 33 : event.deltaMode === 2 ? innerHeight : 1);
        const now = performance.now();
        if (Math.abs(right.total) < WHEEL_STEP || now - right.last < WHEEL_GAP_MS) return;
        const direction = right.total > 0 ? 1 : -1;
        right.total = 0; right.last = now;
        step(direction);
    }

    function start() {
        window.addEventListener('pointerdown', event => {lastPointer = event.pointerType || 'mouse';}, true);
        window.addEventListener('mousedown', event => {
            if (event.button === 2) {
                right = {wheeled: false, up: false, total: 0, last: 0};
                // On the selected words in the editor: the wheel changes their colour.
                if (editorOpen() && lastPointer === 'mouse' && $('modal-text').contains(event.target) && !skipTarget(event.target)) {
                    const range = selectionAt(event.clientX, event.clientY);
                    if (range) {
                        right.range = range.cloneRange();
                        right.pickerId = sameRange(lastColour?.range, range) ? lastColour.pickerId : 'textColor';
                    }
                }
                return;
            }
            if (event.button === 0) {
                left = null;
                if (lastPointer !== 'mouse' || event.detail !== 1 || !plainButton(event) || !editorOpen() || skipTarget(event.target) || !$('modal-text').contains(event.target)) return;
                const range = selectionAt(event.clientX, event.clientY);
                if (range) left = {range: range.cloneRange(), x: event.clientX, y: event.clientY, at: performance.now()};
                return;
            }
            if (event.button !== 1) return;
            middle = null;
            if (lastPointer !== 'mouse' || !plainButton(event)) return;
            if (editorOpen()) {
                if (!$('modal-text').contains(event.target) || skipTarget(event.target)) return;
                const range = selectionAt(event.clientX, event.clientY);
                if (range) {event.preventDefault(); middle = {kind: 'highlight', range: range.cloneRange()};}
                return;
            }
            if (event.target.closest?.('a[href]') || otherWindowOpen() || !window.noteDriveStartupComplete) return;
            event.preventDefault();   // no auto-scroll circle
            middle = {kind: 'memo'};
        }, true);
        window.addEventListener('mouseup', event => {
            if (event.button === 2 && right) {right.up = true; if (right.range) endEditorWheel();}
            if (event.button !== 1 || !middle) return;
            // Act when the wheel button is let go (and stop the browser's own middle-button action,
            // e.g. pasting on some systems).
            const pending = middle; middle = null; middleDoneAt = performance.now();
            event.preventDefault();
            if (pending.kind === 'highlight') {if (editorOpen()) colourSelection(pending.range, 'backColor', 'bgColor');}
            else if (noteMemo.isOpen()) noteMemo.close();
            else if (!otherWindowOpen()) noteMemo.open();
        }, true);
        window.addEventListener('wheel', onWheel, {capture: true, passive: false});
        // Windows sends the right-click menu event after the button is let go; other systems when it goes down.
        window.addEventListener('contextmenu', event => {
            if (!right) return;
            if (right.wheeled) {event.preventDefault(); event.stopImmediatePropagation();}
            if (right.up) right = null;
        }, true);
        window.addEventListener('mousemove', event => {
            if (left && Math.hypot(event.clientX - left.x, event.clientY - left.y) > CLICK_SLOP) left = null;
            if (right && !right.up && !(event.buttons & 2)) {right.up = true; if (right.range) endEditorWheel();}
        }, {capture: true, passive: true});
        window.addEventListener('dragstart', () => {left = null;}, true);
        window.addEventListener('click', event => {
            const pending = left; left = null;
            if (!pending || event.button !== 0 || event.detail !== 1 || performance.now() - pending.at > 700 || !editorOpen()) return;
            colourSelection(pending.range, 'foreColor', 'textColor');
        }, true);
        window.addEventListener('auxclick', event => {if (event.button === 1 && performance.now() - middleDoneAt < 600) event.preventDefault();}, true);
        window.addEventListener('blur', () => {if (right?.range) endEditorWheel(); right = left = middle = null;});
    }
    return {start};
})();
noteMouseShortcuts.start();
/* Source: 99-polish.js */
/* Small comforts:
 *  - Esc closes the top window; clicking / tapping outside a small window closes it too.
 *    The note editor only closes with Esc or 完成 (never by an outside click), and Esc
 *    first closes anything open inside it (keyboard, colour palette, picture selection).
 *  - Ctrl+S saves to the cloud right away (instead of the browser's "save page").
 */
const notePolish = (() => {
    'use strict';
    const NO_OUTSIDE_CLOSE = new Set(['noteModal', 'noteImageEditModal', 'imageViewer']);
    const OWN_KEYS = new Set(['noteImageEditModal', 'imageViewer']);   // these handle Esc themselves
    function openWindows() {
        return [...document.querySelectorAll('.modal-overlay.active')]
            .filter(el => !el.hidden && getComputedStyle(el).display !== 'none');
    }
    function topWindow() {
        let best = null, bestZ = -Infinity;
        for (const el of openWindows()) {
            const z = Number(getComputedStyle(el).zIndex) || 0;
            if (z >= bestZ) {best = el; bestZ = z;}
        }
        return best;
    }
    function closeWindow(el) {
        if (el.id === 'noteModal') {closeModal(); return;}
        const button = el.querySelector('[data-on-click^="close"]') || el.querySelector('.btn-cancel');
        if (button) button.click(); else el.classList.remove('active');
    }
    function onKey(event) {
        if (event.isComposing) return;
        const editing = document.getElementById('noteModal')?.classList.contains('active');
        if ((event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey && event.code === 'KeyS') {
            event.preventDefault();
            if (editing && !noteImageEditor.isOpen()) notePersistence.saveCurrent({automatic: true, close: false});
            void notePersistence.flush?.();
            showPreviewModeToast('已存檔，正在同步到雲端');
            return;
        }
        if (event.key !== 'Escape' || event.defaultPrevented) return;
        if (!document.getElementById('sync-details')?.hidden) return;              // the sync panel closes itself
        if (document.querySelector('#structure-panel:not([hidden])')?.contains(document.activeElement)) return;
        const top = topWindow();
        if (!top || OWN_KEYS.has(top.id)) return;
        if (top.id === 'noteModal' && noteImageEditor.isOpen()) return;
        event.preventDefault();
        closeWindow(top);
    }
    function outsideClose() {
        let pressed = null;
        document.addEventListener('pointerdown', event => {
            const el = event.target;
            pressed = event.button === 0 && el instanceof Element && el.matches('.modal-overlay.active') ? {el, x: event.clientX, y: event.clientY} : null;
        }, true);
        document.addEventListener('pointerup', event => {
            const start = pressed; pressed = null;
            if (!start || event.target !== start.el || NO_OUTSIDE_CLOSE.has(start.el.id) || start.el.id === 'categoryOverviewModal' || start.el.id === 'moveModal' || start.el.id === 'randomDrawModal') return;
            if (Math.hypot(event.clientX - start.x, event.clientY - start.y) > 12) return;   // a drag, not a tap
            if (start.el !== topWindow()) return;
            closeWindow(start.el);
        }, true);
    }
    function start() {
        document.addEventListener('keydown', onKey);
        outsideClose();
        try {localStorage.removeItem('nd-editor-hints');} catch (_) {}   // (the folded shortcut list of v55 and older)
        // Saved editor colours: share them between computer and phone once the notes are open.
        const syncColors = () => setTimeout(() => void window.noteColorSync?.start(), 2500);
        if (window.noteDriveStartupComplete) syncColors();
        else window.addEventListener('note-drive-state', function once(event) {if (event.detail?.loaded) {removeEventListener('note-drive-state', once); syncColors();}});
    }
    return {start, topWindow};
})();
notePolish.start();
/* Source: 99-structure.js */
/* 查結構圖 (PubChem) and 便條紙.
 *  - 查結構: the structure of the selected drug name, from the right-click menu (99-context-menu.js) or, on phones, the
 *    editor's ⋯ tools. No AI: English names go to PubChem (U.S. National Institutes of Health); Chinese names are
 *    looked up in Wikidata, which knows their PubChem number. Only the selected words are sent. When nothing fits exactly,
 *    similar names are offered as buttons; a structure is never guessed.
 *  - 便條紙 (sticky notes): structures, and the answers kept from 問 AI (v19–v51; the owner had 問 AI removed in v52, he asks
 *    Google's own AI now, see 99-ask-inbox.js). They never change the note's own content: they are stored in a separate
 *    Drive file (nd-ai-notes-<subject>.json) and shown as a small star at the top-right of the paragraph they belong to. If
 *    that text is later changed, the star moves to the note's top-right corner.
 */
const noteStructure = (() => {
    'use strict';
    const $ = id => document.getElementById(id);
    const PUBCHEM = 'https://pubchem.ncbi.nlm.nih.gov/rest/', WIKIDATA = 'https://www.wikidata.org/w/api.php?format=json&origin=*&';
    const book = () => noteDriveBoot.book;
    const notesFile = () => 'nd-ai-notes-' + book() + '.json';
    const norm = s => String(s || '').replace(/\s+/g, ' ').trim();

    let stickies = new Map(), stickiesLoaded = false, stickiesAt = 0;
    let context = null;          // {text, noteId, quote, prefix, suffix}
    let panel = null, pop = null, search = 0;

    /* ---------- looking a name up ---------- */
    async function json(url, source) {
        let response;
        try {response = await fetch(url);} catch (_) {throw new Error(navigator.onLine === false ? '目前沒有網路，連上網路後再查。' : '連不到 ' + source + ' 資料庫，請稍後再試。');}
        if (response.status === 404 || response.status === 400) return null;
        if (!response.ok) throw new Error(source + ' 資料庫暫時無法使用（' + response.status + '）。');
        return response.json();
    }
    async function compound(path) {
        const p = (await json(PUBCHEM + 'pug/compound/' + path + '/property/Title,MolecularFormula/JSON', 'PubChem'))?.PropertyTable?.Properties?.[0];
        return p ? {cid: p.CID, title: p.Title || '', formula: p.MolecularFormula || '', image: PUBCHEM + 'pug/compound/cid/' + p.CID + '/PNG?image_size=500x500'} : null;
    }
    const byName = name => compound('name/' + encodeURIComponent(name));
    /* The names inside the selected words: English ones (the longest first; also without a salt or a word that follows),
       Chinese ones without brackets. */
    function names(text) {
        const plain = norm(text).slice(0, 160), unique = list => [...new Set(list.map(norm).filter(Boolean))];
        const parts = (plain.match(/[A-Za-z0-9(\[α-ω][A-Za-z0-9 ,'’()\[\]\-+.α-ω]*/g) || []).map(s => s.replace(/^[\s,.\-+)\]]+|[\s,.\-+(\[]+$/g, '')).filter(s => /[A-Za-z]{3}/.test(s)).sort((a, b) => b.length - a.length);
        const words = parts.flatMap(s => s.split(/\s+/)).map(s => s.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, '')).filter(s => /[A-Za-z]{4}/.test(s));
        const chinese = (plain.match(/[\p{Script=Han}\d,\-]*\p{Script=Han}[\p{Script=Han}\d,\-]*/gu) || []).filter(s => s.length > 1).sort((a, b) => b.length - a.length);
        return {english: unique([...(/^[\x20-\x7e]{2,}$/.test(plain) ? [plain] : []), ...parts, ...words]).slice(0, 4), chinese: unique(chinese).slice(0, 2)};
    }
    async function byChinese(name) {
        const hits = (await json(WIKIDATA + 'action=query&list=search&srlimit=6&srsearch=' + encodeURIComponent(name + ' haswbstatement:P662'), 'Wikidata'))?.query?.search || [];
        if (!hits.length) return {};
        const ids = hits.map(hit => hit.title), known = (await json(WIKIDATA + 'action=wbgetentities&props=labels|aliases&languages=en|zh|zh-hant|zh-hans|zh-tw|zh-hk|zh-cn&ids=' + ids.join('|'), 'Wikidata'))?.entities || {};
        const same = s => norm(s).toLowerCase().replace(/[\s\-]/g, ''), wanted = same(name);
        const exact = ids.find(id => Object.entries({...known[id]?.labels}).some(([, l]) => same(l.value) === wanted) || Object.values({...known[id]?.aliases}).flat().some(a => same(a.value) === wanted));
        const near = ids.map(id => known[id]?.labels?.en?.value).filter(Boolean);
        if (!exact) return {near};
        const claims = (await json(WIKIDATA + 'action=wbgetclaims&property=P662&props=&entity=' + exact, 'Wikidata'))?.claims?.P662 || [];
        const best = claims.find(c => c.rank === 'preferred') || claims.find(c => c.rank !== 'deprecated'), cid = String(best?.mainsnak?.datavalue?.value || '');
        return {found: /^\d+$/.test(cid) ? await compound('cid/' + cid) : null, near};
    }
    async function find(text) {
        const {english, chinese} = names(text), near = [];
        for (const name of english) {const found = await byName(name); if (found) return {found};}
        for (const name of chinese) {const result = await byChinese(name); if (result.found) return result; near.push(...(result.near || []));}
        if (!near.length && english.length) near.push(...((await json(PUBCHEM + 'autocomplete/compound/' + encodeURIComponent(english[0]) + '/json?limit=6', 'PubChem').catch(() => null))?.dictionary_terms?.compound || []));
        return {near: [...new Set(near)].slice(0, 6)};
    }
    async function imageData(url) {
        try {
            const blob = await (await fetch(url)).blob();
            return await new Promise(resolve => {const reader = new FileReader(); reader.onload = () => resolve(reader.result); reader.onerror = () => resolve(url); reader.readAsDataURL(blob);});
        } catch (_) {return url;}
    }

    /* ---------- the window ---------- */
    function build() {
        if (panel) return panel;
        panel = document.createElement('section');
        panel.id = 'structure-panel'; panel.className = 'structure-panel'; panel.hidden = true;
        panel.setAttribute('role', 'dialog'); panel.setAttribute('aria-label', '查結構圖');
        panel.innerHTML = `
            <header><b><i class="fas fa-hexagon" aria-hidden="true"></i> 查結構圖</b><button type="button" data-structure="close" aria-label="關閉">✕</button></header>
            <form><input id="structure-name" type="text" autocomplete="off" spellcheck="false" maxlength="160" placeholder="藥名（英文或中文）" aria-label="藥名"><button type="submit">查</button></form>
            <div id="structure-result" aria-live="polite"></div>`;
        document.body.append(panel);
        panel.addEventListener('click', event => {
            const action = event.target.closest('[data-structure]')?.dataset.structure, near = event.target.closest('[data-near]')?.dataset.near;
            if (action === 'close') close();
            else if (action === 'stick') void stick(event.target.closest('button'));
            else if (near) {$('structure-name').value = near; void look();}
        });
        panel.querySelector('form').addEventListener('submit', event => {event.preventDefault(); void look();});
        panel.addEventListener('keydown', event => {if (event.key === 'Escape' && !event.isComposing) {event.preventDefault(); event.stopPropagation(); close();}});
        // Drag by the title bar (computer).
        panel.querySelector('header').addEventListener('pointerdown', event => {
            if (event.button !== 0 || event.target.closest('button') || matchMedia('(max-width: 700px)').matches) return;
            const r = panel.getBoundingClientRect(), dx = event.clientX - r.left, dy = event.clientY - r.top;
            const move = e => {panel.style.left = Math.max(0, Math.min(innerWidth - 120, e.clientX - dx)) + 'px'; panel.style.top = Math.max(0, Math.min(innerHeight - 60, e.clientY - dy)) + 'px'; panel.style.right = 'auto';};
            const up = () => {removeEventListener('pointermove', move); removeEventListener('pointerup', up);};
            addEventListener('pointermove', move); addEventListener('pointerup', up);
        });
        return panel;
    }
    function open(ctx) {
        build();
        context = ctx?.text ? ctx : null;
        $('structure-name').value = context?.text || ''; $('structure-result').innerHTML = '';
        panel.hidden = false;
        if (context) void look();
        else setTimeout(() => $('structure-name').focus({preventScroll: true}), 30);
    }
    function close() {search++; if (panel) panel.hidden = true;}
    const isOpen = () => !!panel && !panel.hidden;
    async function look() {
        const text = norm($('structure-name').value), box = $('structure-result'), mine = ++search;
        if (!text) return;
        delete box.dataset.structure;
        box.innerHTML = '<p class="structure-wait">查詢中…</p>';
        try {
            const {found, near} = await find(text);
            if (mine !== search) return;
            if (found) {
                box.innerHTML = structureHtml(found) + (context?.noteId ? '<button type="button" data-structure="stick">貼成便條紙</button>' : '');
                box.dataset.structure = JSON.stringify(found);
            } else box.innerHTML = '<p>查不到「' + escapeHtml(text.slice(0, 60)) + '」。' + (near.length ? '是不是這個？' : '請改用英文學名再查一次（藥物類別、受體沒有單一的結構圖）。') + '</p>' +
                (near.length ? '<div class="structure-near">' + near.map(name => '<button type="button" data-near="' + escapeAttribute(name) + '">' + escapeHtml(name) + '</button>').join('') + '</div>' : '');
        } catch (error) {if (mine === search) box.innerHTML = '<p class="structure-error">' + escapeHtml(error.message) + '</p>';}
    }
    async function stick(button) {
        const value = $('structure-result').dataset.structure; if (!value || button.disabled) return;
        button.disabled = true; button.textContent = '正在貼上…';
        try {await addSticky({question: '', model: 'PubChem', structure: JSON.parse(value)}); button.textContent = '✓ 已貼到筆記';}
        catch (error) {button.disabled = false; button.textContent = '貼成便條紙'; $('structure-result').insertAdjacentHTML('beforeend', '<p class="structure-error">' + escapeHtml(error.message) + '</p>');}
    }
    function structureHtml(s) {
        return '<figure class="ai-structure"><img src="' + escapeAttribute(s.image) + '" alt="' + escapeAttribute(s.title) + ' 的結構" loading="lazy">' +
            '<figcaption><b>' + escapeHtml(s.title) + '</b>' + (s.formula ? '　' + escapeHtml(s.formula) : '') +
            '<br><a href="https://pubchem.ncbi.nlm.nih.gov/compound/' + encodeURIComponent(s.cid) + '" target="_blank" rel="noopener">來源：PubChem（CID ' + escapeHtml(String(s.cid)) + '）</a></figcaption></figure>';
    }

    /* ---------- the text of old AI answers: small, safe Markdown → HTML ---------- */
    function inline(text) {
        return escapeHtml(text)
            .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
            .replace(/`([^`]+)`/g, '<code>$1</code>')
            .replace(/(^|[^*])\*([^*\s][^*]*?)\*(?!\*)/g, '$1<i>$2</i>');
    }
    function markdown(source) {
        const lines = String(source || '').replace(/\r/g, '').split('\n'), out = [];
        let list = null;
        const closeList = () => {if (list) {out.push('</' + list + '>'); list = null;}};
        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            if (/^\s*\|.*\|\s*$/.test(line) && /^\s*\|[\s:|-]+\|\s*$/.test(lines[i + 1] || '')) {
                closeList();
                const cells = row => row.trim().replace(/^\||\|$/g, '').split('|').map(c => inline(c.trim()));
                out.push('<table><thead><tr>' + cells(line).map(c => '<th>' + c + '</th>').join('') + '</tr></thead><tbody>');
                i += 2;
                for (; i < lines.length && /^\s*\|.*\|\s*$/.test(lines[i]); i++) out.push('<tr>' + cells(lines[i]).map(c => '<td>' + c + '</td>').join('') + '</tr>');
                i--; out.push('</tbody></table>'); continue;
            }
            let m;
            if ((m = /^\s*#{1,6}\s+(.*)$/.exec(line))) {closeList(); out.push('<h4>' + inline(m[1]) + '</h4>'); continue;}
            if ((m = /^(\s*)[-*•]\s+(.*)$/.exec(line)) || (m = /^(\s*)\d+[.)]\s+(.*)$/.exec(line))) {
                const type = /^\s*\d/.test(line) ? 'ol' : 'ul';
                if (list !== type) {closeList(); out.push('<' + type + '>'); list = type;}
                out.push('<li' + (m[1].length >= 2 ? ' class="ai-sub"' : '') + '>' + inline(m[2]) + '</li>'); continue;
            }
            closeList();
            if (line.trim()) out.push('<p>' + inline(line) + '</p>');
        }
        closeList();
        return out.join('');
    }

    /* ---------- sticky notes (Drive file, separate from the notes) ---------- */
    function mergeStickies(current, changes) {
        const map = new Map((current?.items || []).map(item => [item.id, item]));
        for (const item of changes) {const old = map.get(item.id); if (!old || (Date.parse(item.updatedAt) || 0) >= (Date.parse(old.updatedAt) || 0)) map.set(item.id, item);}
        const cutoff = Date.now() - 90 * 86400000;   // forget deletions after 90 days
        return {schema: 1, book: book(), items: [...map.values()].filter(item => !item.deleted || Date.parse(item.updatedAt) > cutoff)};
    }
    async function loadStickies() {
        try {
            const value = await noteDriveServer.rootJsonRead(notesFile());
            stickies = new Map((value?.items || []).filter(item => !item.deleted).map(item => [item.id, item]));
            stickiesLoaded = true; stickiesAt = Date.now();
            decorate(document.getElementById('note-list'));
        } catch (_) {}
    }
    async function writeStickies(changes) {
        const result = await noteDriveServer.rootJsonUpdate(notesFile(), current => mergeStickies(current, changes));
        stickies = new Map(result.items.filter(item => !item.deleted).map(item => [item.id, item]));
        stickiesLoaded = true; stickiesAt = Date.now();
        decorate(document.getElementById('note-list'));
    }
    async function addSticky(entry) {
        if (!context?.noteId) throw new Error('請先在筆記裡選字再查，才能貼成這則筆記的便條紙。');
        const now = new Date().toISOString();
        const item = {id: crypto.randomUUID(), noteId: String(context.noteId), quote: context.quote, prefix: context.prefix, suffix: context.suffix,
            question: entry.question || '', answer: entry.answer || '', model: entry.model || '', createdAt: now, updatedAt: now};
        if (entry.structure) item.structure = {...entry.structure, image: await imageData(entry.structure.image)};
        await writeStickies([item]);
        return item;
    }
    async function removeSticky(id) {
        const item = stickies.get(id); if (!item) return;
        await writeStickies([{...item, deleted: true, answer: '', html: undefined, structure: undefined, updatedAt: new Date().toISOString()}]);
    }

    /* Where a sticky belongs: the paragraph that contains its words (matched with a little
       text before and after); null when the words are no longer in the note. */
    function locate(root, item) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let text = '', map = [], space = true;
        for (let node; (node = walker.nextNode());) {
            for (const ch of node.data) {
                if (/\s/.test(ch)) {if (!space) {text += ' '; map.push(node); space = true;}}
                else {text += ch; map.push(node); space = false;}
            }
        }
        const quote = norm(item.quote);
        if (!quote) return null;
        let best = -1, bestScore = -1;
        for (let at = text.indexOf(quote); at >= 0; at = text.indexOf(quote, at + 1)) {
            let score = 0;
            const before = text.slice(Math.max(0, at - 40), at), after = text.slice(at + quote.length, at + quote.length + 40);
            for (let n = Math.min(norm(item.prefix).length, before.length); n > 0; n--) if (before.endsWith(norm(item.prefix).slice(-n))) {score += n; break;}
            for (let n = Math.min(norm(item.suffix).length, after.length); n > 0; n--) if (after.startsWith(norm(item.suffix).slice(0, n))) {score += n; break;}
            if (score > bestScore) {bestScore = score; best = at;}
        }
        if (best < 0) return null;
        const block = map[best].parentElement?.closest('p,li,h1,h2,h3,h4,h5,h6,td,th,blockquote,pre,div');
        return block && root.contains(block) && block !== root ? block : root;
    }
    function decorate(list) {
        if (!list || !stickiesLoaded) return;
        list.querySelectorAll('.ai-sticky-star').forEach(star => star.remove());
        list.querySelectorAll('.ai-sticky-anchor').forEach(el => el.classList.remove('ai-sticky-anchor'));
        if (!stickies.size) return;
        const byNote = new Map();
        for (const item of stickies.values()) {if (!byNote.has(item.noteId)) byNote.set(item.noteId, []); byNote.get(item.noteId).push(item);}
        for (const card of list.querySelectorAll('.note-item[data-id]')) {
            const items = byNote.get(String(card.dataset.id));
            if (!items) continue;
            const root = card.querySelector('.note-text'), groups = new Map();
            for (const item of items) {
                const place = root && root.style.display !== 'none' ? locate(root, item) : null;
                const target = place || card.querySelector('.note-content-area');
                if (!target) continue;
                if (!groups.has(target)) groups.set(target, {ids: [], loose: !place});
                groups.get(target).ids.push(item.id);
            }
            for (const [target, group] of groups) {
                target.classList.add('ai-sticky-anchor');
                const star = document.createElement('button');
                star.type = 'button';
                star.className = 'ai-sticky-star' + (group.loose ? ' ai-sticky-loose' : '');
                star.dataset.stickies = group.ids.join(',');
                star.title = group.loose ? '便條紙（原本的文字已修改，移到這裡）' : '便條紙';
                star.setAttribute('aria-label', '便條紙 ' + group.ids.length + ' 張');
                star.contentEditable = 'false';
                if (group.ids.length > 1) star.dataset.count = String(group.ids.length);
                const pos = group.ids.map(id => stickies.get(id)?.pos).find(p => p && Number.isFinite(p.x) && Number.isFinite(p.y));
                if (pos) {star.style.translate = pos.x + 'px ' + pos.y + 'px'; star.dataset.moved = '1';}
                target.append(star);
            }
        }
    }

    /* ---------- the selected words and where they are ---------- */
    function contextOf(range) {
        const text = norm(range.toString()).slice(0, 300);
        if (!text) return null;
        const node = range.startContainer, el = node.nodeType === 1 ? node : node.parentElement;
        const card = el?.closest('.note-item[data-id]'), editor = el?.closest('#modal-text');
        const root = card ? card.querySelector('.note-text') : editor;
        const noteId = card ? card.dataset.id : editor ? editingNoteId : null;
        let prefix = '', suffix = '';
        if (root && root.contains(range.startContainer)) {
            try {
                const before = document.createRange(); before.selectNodeContents(root); before.setEnd(range.startContainer, range.startOffset);
                const after = document.createRange(); after.selectNodeContents(root); after.setStart(range.endContainer, range.endOffset);
                prefix = norm(before.toString()).slice(-40); suffix = norm(after.toString()).slice(0, 40);
            } catch (_) {}
        }
        return {text, noteId: noteId == null ? null : String(noteId), quote: text, prefix, suffix};
    }

    /* ---------- moving a star (press and drag) ----------
       A click still opens the sticky note; only a press that moves more than a few pixels
       is a drag. The new place is saved with the sticky note (synced like the rest). */
    function dragStar(event) {
        const first = event.target.closest?.('.ai-sticky-star');
        if (!first || event.button !== 0) return;
        event.preventDefault();                                      // no text selection while dragging
        // The list can be redrawn by a background sync during a drag: keep following the
        // star with the same sticky notes instead of the old (removed) element.
        const ids = first.dataset.stickies;
        let star = first;
        const current = () => star.isConnected ? star : (star = document.querySelector('.ai-sticky-star[data-stickies="' + CSS.escape(ids) + '"]') || star);
        const card = first.closest('.note-item') || document.body;
        const scale = (first.getBoundingClientRect().width / first.offsetWidth) || 1;   // reading size zooms the note
        const [bx, by] = (first.style.translate || '0px 0px').split(/\s+/).map(v => parseFloat(v) || 0);
        const start = {x: event.clientX, y: event.clientY, rect: first.getBoundingClientRect(), box: card.getBoundingClientRect()};
        let moved = false, nx = bx, ny = by;
        const move = e => {
            let dx = e.clientX - start.x, dy = e.clientY - start.y;
            if (!moved && Math.hypot(dx, dy) < 5) return;
            moved = true; closePop();
            dx = Math.max(start.box.left + 2 - start.rect.left, Math.min(start.box.right - 2 - start.rect.right, dx));   // stay on the note
            dy = Math.max(start.box.top + 2 - start.rect.top, Math.min(start.box.bottom - 2 - start.rect.bottom, dy));
            nx = Math.round(bx + dx / scale); ny = Math.round(by + dy / scale);
            const el = current(); el.classList.add('dragging'); el.style.translate = nx + 'px ' + ny + 'px';
        };
        const up = () => {
            removeEventListener('pointermove', move, true); removeEventListener('pointerup', up, true); removeEventListener('pointercancel', up, true);
            const el = current(); el.classList.remove('dragging');
            if (!moved) return;
            el.dataset.dragged = '1'; el.dataset.moved = '1';
            setTimeout(() => {delete el.dataset.dragged;}, 400);
            void savePos(el, {x: nx, y: ny});
        };
        addEventListener('pointermove', move, true); addEventListener('pointerup', up, true); addEventListener('pointercancel', up, true);
    }
    async function savePos(star, pos) {
        const now = new Date().toISOString();
        const changes = star.dataset.stickies.split(',').map(id => stickies.get(id)).filter(Boolean).map(item => ({...item, pos, updatedAt: now}));
        changes.forEach(item => stickies.set(item.id, item));
        try {await writeStickies(changes);} catch (_) {}   // offline / read-only: the star stays here for now
    }
    function dragPop(event) {
        if (event.button !== 0 || event.target.closest('button')) return;
        event.preventDefault();
        const r = pop.getBoundingClientRect(), dx = event.clientX - r.left, dy = event.clientY - r.top;
        const move = e => {
            pop.style.left = Math.max(0, Math.min(innerWidth - 80, e.clientX - dx)) + 'px';
            pop.style.top = Math.max(0, Math.min(innerHeight - 40, e.clientY - dy)) + 'px';
        };
        const up = () => {removeEventListener('pointermove', move); removeEventListener('pointerup', up);};
        addEventListener('pointermove', move); addEventListener('pointerup', up);
    }

    /* ---------- sticky-note popover ---------- */
    function closePop() {pop?.remove(); pop = null;}
    function openPop(star) {
        closePop();
        const items = star.dataset.stickies.split(',').map(id => stickies.get(id)).filter(Boolean);
        if (!items.length) return;
        pop = document.createElement('div');
        pop.className = 'ai-pop'; pop.setAttribute('role', 'dialog'); pop.setAttribute('aria-label', '便條紙');
        pop.innerHTML = '<header title="按住這裡可以拖曳移動"><b>✦ ' + (items.some(item => item.answer || item.html) ? 'AI 便條紙' : '便條紙') + '</b><span>' + (star.dataset.moved ? '<button type="button" data-pop="home" title="把星星移回段落右上角">星星歸位</button>' : '') +
            '<button type="button" data-pop="close" aria-label="關閉">✕</button></span></header>' +
            (star.classList.contains('ai-sticky-loose') && items.some(item => item.quote) ? '<p class="ai-note">原本貼的文字已修改或刪除，所以移到筆記右上角。</p>' : '') +
            items.map(item => '<article data-sticky="' + escapeAttribute(item.id) + '">' + (item.quote ? '<p class="ai-quote">「' + escapeHtml(item.quote) + '」</p>' : '') +
                (item.question ? '<p class="ai-q">' + escapeHtml(item.question) + '</p>' : '') +
                (item.structure ? structureHtml(item.structure) : '') + (item.answer ? '<div class="ai-body">' + markdown(item.answer) + '</div>' : '') +
                (item.html ? '<div class="ai-body ask-answer">' + sanitizeNoteHtml(NoteAskBox.clean(item.html)) + '</div>' : '') +
                '<footer><span>' + escapeHtml(new Date(item.createdAt).toLocaleDateString('zh-TW')) + (item.model ? '・' + escapeHtml(item.model) : '') + '</span>' +
                '<button type="button" data-pop="delete">刪除這張</button></footer></article>').join('');
        document.body.append(pop);
        const r = star.getBoundingClientRect(), w = Math.min(460, innerWidth - 16);
        pop.style.width = w + 'px';
        pop.style.left = Math.max(8, Math.min(r.right - w, innerWidth - w - 8)) + 'px';
        const below = r.bottom + 6, room = innerHeight - below - 8;
        pop.style.top = (room > 260 ? below : Math.max(8, r.top - 6 - Math.min(pop.offsetHeight, innerHeight * .7))) + 'px';
        pop.querySelector('header').addEventListener('pointerdown', dragPop);
        pop.addEventListener('click', async event => {
            const action = event.target.closest('[data-pop]')?.dataset.pop;
            if (action === 'close') closePop();
            if (action === 'home') {star.style.translate = ''; delete star.dataset.moved; closePop(); void savePos(star, null);}
            if (action === 'delete') {
                const card = event.target.closest('[data-sticky]');
                if (!confirm('要刪除這張便條紙嗎？（你的筆記內容不會受影響）')) return;
                event.target.disabled = true; event.target.textContent = '正在刪除…';
                try {await removeSticky(card.dataset.sticky); card.remove(); if (!pop.querySelector('[data-sticky]')) closePop();}
                catch (error) {event.target.disabled = false; event.target.textContent = '刪除這張'; alert('刪除失敗：' + error.message);}
            }
        });
    }

    /* ---------- start ---------- */
    /* 問 AI is gone (v52): its key and settings go too. The settings file moves to the Drive trash (30 days). */
    async function forgetAi() {
        try {
            if (localStorage.getItem('nd-ai-key') !== null) await noteDriveServer.rootJsonTrash('nd-ai-settings.json');
            for (const name of ['nd-ai-key', 'nd-ai-limit', 'nd-ai-models', 'nd-ai-usage']) localStorage.removeItem(name);
        } catch (_) {}   // offline / read-only: next time
    }
    function start() {
        document.addEventListener('pointerdown', event => {if (pop && !pop.contains(event.target) && !event.target.closest('.ai-sticky-star')) closePop();}, true);
        document.addEventListener('keydown', event => {if (event.key === 'Escape' && pop) {event.preventDefault(); closePop();}});
        document.addEventListener('click', event => {
            const star = event.target.closest('.ai-sticky-star');
            if (star) {event.preventDefault(); event.stopPropagation(); if (!star.dataset.dragged) openPop(star);}
        }, true);
        document.addEventListener('pointerdown', dragStar, true);
        // Phones (no right button): the editor's ⋯ tools.
        const tool = $('editor-structure');
        tool?.addEventListener('mousedown', event => {event.preventDefault(); rememberEditorSelection();});
        tool?.addEventListener('click', () => open(savedEditorRange && !savedEditorRange.collapsed && $('modal-text').contains(savedEditorRange.commonAncestorContainer) ? contextOf(savedEditorRange) : null));
        window.noteStickiesDecorate = list => decorate(list);
        const later = () => setTimeout(() => void noteTypingIdle(2000, 60000).then(loadStickies).then(forgetAi), 1500);
        if (window.noteDriveStartupComplete) later(); else window.addEventListener('note-drive-state', function once(event) {if (event.detail?.loaded) {removeEventListener('note-drive-state', once); later();}});
        document.addEventListener('visibilitychange', () => {if (!document.hidden && stickiesLoaded && Date.now() - stickiesAt > 5 * 60000) void loadStickies();});
    }
    return {start, open, close, isOpen, contextOf, find, decorate, loadStickies, locate, state: () => ({stickies: [...stickies.values()]})};
})();
noteStructure.start();
/* Source: 99-swipe.js */
/* Phones: swipe the note list left / right to change page (like A / D on a keyboard).
 * Only a quick, mostly sideways swipe counts, so scrolling, long-press text selection,
 * and sideways scrolling inside wide tables or pictures keep working as before. */
const noteSwipe = (() => {
    'use strict';
    let start = null, toastTimer = 0;
    const blocked = target => target.closest?.('input, textarea, select, [contenteditable="true"], .structure-panel, .ai-pop, .note-category-stack, button, a');
    function scrollsSideways(node, list) {
        for (let el = node instanceof Element ? node : node?.parentElement; el && el !== list; el = el.parentElement) {
            if (el.scrollWidth > el.clientWidth + 2 && /(auto|scroll)/.test(getComputedStyle(el).overflowX)) return true;
        }
        return false;
    }
    function toast(text) {
        let el = document.querySelector('.note-swipe-toast');
        if (!el) {el = document.createElement('div'); el.className = 'note-swipe-toast'; el.setAttribute('role', 'status'); document.body.append(el);}
        el.textContent = text; el.style.opacity = '1';
        clearTimeout(toastTimer); toastTimer = setTimeout(() => {el.style.opacity = '0';}, 900);
    }
    function start_(event) {
        const list = event.currentTarget;
        start = null;
        if (event.touches.length !== 1 || document.querySelector('.modal-overlay.active') || blocked(event.target) || scrollsSideways(event.target, list)) return;
        const t = event.touches[0];
        start = {x: t.clientX, y: t.clientY, at: performance.now()};
    }
    function end(event) {
        if (!start) return;
        const t = event.changedTouches[0], dx = t.clientX - start.x, dy = t.clientY - start.y, dt = performance.now() - start.at;
        start = null;
        const selection = getSelection();
        if (dt > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 2 || (selection && !selection.isCollapsed)) return;
        const before = noteBrowse.state();
        if (!before.size || before.count <= 1) return;
        if (noteBrowse.step(dx < 0 ? 1 : -1)) {const now = noteBrowse.state(); toast('第 ' + (now.page + 1) + '／' + now.count + ' 頁');}
        else toast(dx < 0 ? '已經是最後一頁' : '已經是第一頁');
    }
    function initialize() {
        const list = document.getElementById('note-list');
        if (!list || list.dataset.swipe) return;
        list.dataset.swipe = '1';
        list.addEventListener('touchstart', start_, {passive: true});
        list.addEventListener('touchend', end, {passive: true});
        list.addEventListener('touchcancel', () => {start = null;}, {passive: true});
    }
    return {initialize};
})();
noteSwipe.initialize();

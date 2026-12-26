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
            dock.hidden=[...dock.children].every(node=>node.hidden||node.id==='dock-return'||node.id==='dock-outline');
            document.body.classList.toggle('note-reader-docked',!dock.hidden);
            let lineTop=null;
            for(const node of dock.children){
                if(node.hidden||node.id==='note-reader-message'||node.id==='dock-return'||node.id==='dock-outline')continue;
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
            // 目錄 stands to the left of the bar; without room there only its icon, or above the bar's left end.
            const outline=document.getElementById('dock-outline');
            if(outline&&!outline.hidden&&innerWidth>650){
                const room=dock.getBoundingClientRect().left-14;
                outline.classList.toggle('dock-outline-small',room<84);outline.classList.toggle('dock-outline-above',room<40);
            }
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
                if (child.matches('.note-answer-pill')) continue;   // 遮答案: not a part of the text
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
        const long = !list.length ? '找不到符合的筆記' : index < 0 ? '找到 '+list.length+' 則筆記' : '第 '+(index+1)+'／'+list.length+' 則'+(cursor.hit>=0?'・第 '+(cursor.hit+1)+' 處':'');
        const short = !list.length ? '0 則' : index < 0 ? list.length+' 則' : (index+1)+'／'+list.length;
        const count = panel.querySelector('[data-search-count]');
        count.querySelector('.dock-long').textContent = long; count.querySelector('.dock-short').textContent = short;
        count.dataset.toolLabel = long; count.dataset.toolDetail = list.length ? '點一下，列出全部找到的筆記' : ''; count.disabled = !list.length;
        noteSearchResults.refresh(term, list, cursor ? cursor.id : '');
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
            noteLong.finish();
            const target = targets[hit] || item;
            openAround(target);
            const group = target?.dataset?.searchGroup;
            if (target) flash(group != null && item ? [...item.querySelectorAll('mark[data-search-group="'+group+'"]')] : [target]);
            if (target) { target.scrollIntoView({block:'center',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'}); }
        } finally { busy = false; update(); }
    }
    // Inside a 摺疊區 (or under a covered answer): open it (and the ones around it) so the word can be seen.
    function openAround(target) {noteAnswers.reveal(target); for (let fold = target?.parentElement?.closest('.note-text details'); fold; fold = fold.parentElement.closest('.note-text details')) if (!fold.querySelector(':scope > summary')?.contains(target)) fold.open = true;}
    /* From the list of results (85-search-results.js), at once and without a ride through the note: `hit` = the number of the word in the note,
       'picture' = the first picture with the word on it, null = the beginning of the note. */
    function goTo(id, hit = null) {
        id = String(id);
        if (busy || !query() || document.querySelector('.modal-overlay.active') || !candidates().some(note => String(note.id) === id)) return false;
        busy = true;
        try {
            noteBrowse.requestReveal(id); filterNotes(); noteLong.finish(); noteAppearance.showTopBar(); savedNoteFocusSession++;
            const item = findRenderedNoteElement(id); if (!item) return false;
            const all = [...item.querySelectorAll('mark[data-search-hit]')], picture = hit === 'picture' ? item.querySelector('.note-image-text-match') : null;
            const mark = picture ? null : hit === 'picture' ? all[0] : hit != null && all.find(node => node.dataset.searchGroup === String(hit));
            cursor = {id, hit: mark ? all.indexOf(mark) : picture ? 0 : -1};
            const target = picture || mark;
            if (!target) {noteBrowse.scrollToNote(item); return true;}
            openAround(target); flash(mark && mark.dataset.searchGroup != null ? [...item.querySelectorAll('mark[data-search-group="' + mark.dataset.searchGroup + '"]')] : [target]);
            target.scrollIntoView({block: 'center', behavior: 'instant'});
            return true;
        } finally {busy = false; update();}
    }
    /* Where the word stands in a note, for the list of results. Numbered exactly like the marks of `decorate`. */
    function places(note, term, show = 2) {
        const box = document.createElement('template'); box.innerHTML = note.text || '';
        if (/\$\$|\\\(|\\\[/.test(note.text || '')) noteMath.convertDelimiters(box.content);
        const title = note.title || '', runs = textRuns(box.content).map(run => run.length === 1 ? run[0].data : run.map(node => node.data).join('')), lines = [];
        const tidy = text => text.replace(/[\s\u200B\uFEFF]+/g, ' '), rest = from => {let text = ''; for (let i = from; i < runs.length && text.length < 46; i++) text = (text + ' ' + tidy(runs[i])).trim(); return text;};
        const inTitle = ranges(title, term, 150).length; let count = inTitle;
        runs.forEach((text, i) => {
            if (count >= 150) return;
            const found = ranges(text, term, 150 - count); if (!found.length) return;
            if (lines.length < show) {
                // From the beginning of the sentence when it is near.
                const [a, b] = found[0], near = Math.max(0, a - 40), stop = Math.max(...['。', '；', '！', '？', ';'].map(sign => text.slice(near, a).lastIndexOf(sign))), start = stop >= 0 ? near + stop + 1 : Math.max(0, a - 22), end = Math.min(text.length, b + 64), after = end - start < 26 ? rest(i + 1) : '';
                lines.push({hit: count, html: (start && stop < 0 ? '…' : '') + markedText(tidy(text.slice(start, end)).trim(), term) + (end < text.length ? '…' : after ? '　' + escapeHtml(after.slice(0, 46)) + (after.length > 46 ? '…' : '') : '')});
            }
            count += found.length;
        });
        const first = tidy(runs.find(text => tidy(text).trim()) || '').trim(), picture = excerpt(noteImageSearch.text(note), term);
        if (picture && lines.length < show) lines.push({hit: 'picture', html: picture, picture: true});
        if (!count && !picture) {
            const text = excerpt(notePlainText(note.text), term), tags = getNoteCategoryIds(note).map(id => getCategoryById(id)?.name || '').filter(name => normalizeSearchText(name).includes(term));
            if (text) lines.push({hit: null, html: text}); else if (tags.length) lines.push({hit: null, html: '分類：' + tags.map(name => markedText(name, term)).join('、')});
        }
        return {title: title ? markedText(title, term) : escapeHtml(first.slice(0, 40) + (first.length > 40 ? '…' : '')) || '（只有圖片）', named: !!title, count, more: count >= 150, lines};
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
        panel.innerHTML='<button type="button" data-search-count aria-live="polite" aria-expanded="false"><span class="dock-long"></span><span class="dock-short" aria-hidden="true"></span>'+icon('<path d="m7 10 5 5 5-5"/>')+'</button>'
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
        quick.addEventListener('click',event=>{const name=event.target.closest('[data-reader-quick]')?.dataset.readerQuick;noteLong.finish();if(name==='search'){const input=document.getElementById('search-input');input.focus({preventScroll:true});input.select();}else if(name==='add')openAddModal();else if(name==='categories')openCategoryOverviewModal();else if(name==='memo')noteMemo.open();else if(name==='ask')noteAskInbox.open();else if(name==='top'||name==='bottom')window.scrollTo({top:name==='top'?0:(document.scrollingElement||document.documentElement).scrollHeight,behavior:'instant'});});
        // Page buttons: their names move from the browser's title tag to the same name tag as the other icons.
        pagination.querySelectorAll(':scope > button[title]').forEach(button=>{const [name,detail]=button.title.split('（');button.dataset.toolLabel=name;if(detail)button.dataset.toolDetail=detail.replace(/）$/,'').replace('；',' · ');button.removeAttribute('title');button.classList.add('dock-icon');});
        quick.querySelector('#dock-ask').insertAdjacentHTML('beforeend','<span class="dock-ask-count" hidden></span>');
        noteMemo.paintDot();noteAskInbox.paintDot();
        const message=document.getElementById('note-reader-message');
        const back=document.createElement('button');back.id='dock-return';back.type='button';back.hidden=true;
        back.innerHTML=icon('<path d="M9 14 4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>')+'<span class="dock-return-word">回</span><b></b>';
        back.addEventListener('click',()=>noteReturn.back());
        pagination.before(dock);dock.append(book,quick,panel,pagination,back,noteLong.buildButton(icon));if(message)dock.append(message);
        if(typeof bindNoteToolbarTooltip==='function')bindNoteToolbarTooltip(dock);
        if(typeof ResizeObserver==='function')new ResizeObserver(layoutDock).observe(dock);
        window.addEventListener('resize',layoutDock,{passive:true});layoutDock();
        panel.addEventListener('click',event=>{const step=event.target.closest('[data-search-step]');if(step)void move(Number(step.dataset.searchStep));if(event.target.closest('[data-search-clear]'))clear();if(event.target.closest('[data-search-count]'))noteSearchResults.toggle();});
        noteSearchResults.initialize(panel.querySelector('[data-search-count]'));
        document.getElementById('search-input').addEventListener('compositionend',()=>handleSearchInput());
        document.addEventListener('copy',copyWithoutSearchMarks);
        window.addEventListener('keydown',event=>{if(event.key==='F3'&&!document.querySelector('.modal-overlay.active')&&query()){event.preventDefault();void move(event.shiftKey?-1:1);}});
    }
    return {initialize,decorate,update,move,goTo,places,excerpt,layoutDock};
})();


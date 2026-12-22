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

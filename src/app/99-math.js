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

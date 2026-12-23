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
        const math = element.localName === 'math' ? element : element.querySelector?.('math');
        return clean(annotation?.textContent || math?.getAttribute('alttext') || (math ? texFromMathml(math) : ''));
    }
    /* Google「AI 模式」: a formula is <div data-xpm-copy-root> with an invisible picture that holds the LaTeX (data-xpm-latex),
       the same formula as MathML and as drawn letters (SVG). Google writes \\(…\\) into the clipboard only in some cases;
       otherwise all of these parts arrive as they are, and nothing of them would be left after the clean-up. */
    const PIECE = '[data-xpm-latex]';
    function googleTex(element) {
        const own = element.getAttribute('data-xpm-latex');
        if (clean(own)) return clean(own);
        const parts = [...element.querySelectorAll(PIECE)].filter(n => !n.parentElement.closest(PIECE)).map(n => n.getAttribute('data-xpm-latex'));
        return clean(parts.join(' ').replace(/\\hphantom\{\}\s*/g, '')) || texOf(element) || texFromDrawing(element);
    }
    const plainLetters = text => text.replace(/[\u{1D400}-\u{1D7FF}\u210E]/gu, c => c.normalize('NFKC'));      // 𝐶 → C
    /* Only the drawn letters are left: fine for letters with raised / lowered ones, but not for a fraction or a root. */
    function texFromDrawing(element) {
        const svg = element.querySelector('svg'); if (!svg || svg.querySelector('line, path, rect, use')) return '';
        const letters = [...svg.querySelectorAll('text')].map(n => ({text: plainLetters(n.textContent), size: parseFloat(n.style.fontSize) || 1, y: parseFloat(/translate\([^,)]*,\s*([-\d.]+)/.exec(n.getAttribute('transform') || '')?.[1]) || 0}));
        const base = Math.max(...letters.map(l => l.size)); let tex = '', level = '';
        for (const l of letters) {
            const now = l.size > base * .9 ? '' : l.y > 0 ? '_' : '^';
            if (!now && Math.abs(l.y) > .05) return '';
            if (now !== level) {if (level) tex += '}'; if (now) tex += now + '{'; level = now;}
            tex += escapeTex(l.text);
        }
        return tex + (level ? '}' : '');
    }

    /* ---------- MathML without its LaTeX → LaTeX ---------- */
    const FUNCTIONS = new Set('arccos arcsin arctan arg cos cosh cot coth csc deg det dim exp gcd hom inf ker lg lim liminf limsup ln log max min Pr sec sin sinh sup tan tanh'.split(' '));
    const SIGNS = {'−': '-', '⋅': '\\cdot ', '·': '\\cdot ', '×': '\\times ', '÷': '\\div ', '±': '\\pm ', '∓': '\\mp ', '≤': '\\le ', '≥': '\\ge ', '≠': '\\ne ', '≈': '\\approx ', '≡': '\\equiv ', '∝': '\\propto ', '∼': '\\sim ', '→': '\\rightarrow ', '⟶': '\\longrightarrow ', '←': '\\leftarrow ', '↔': '\\leftrightarrow ', '⇌': '\\rightleftharpoons ', '⇒': '\\Rightarrow ', '↑': '\\uparrow ', '↓': '\\downarrow ', '∞': '\\infty ', '∑': '\\sum ', '∏': '\\prod ', '∫': '\\int ', '∂': '\\partial ', '∇': '\\nabla ', '…': '\\dots ', '⋯': '\\cdots ', '∘': '\\circ ', '′': '\\prime ', '″': '\\prime\\prime ',
        '\u2061': '', '\u2062': '', '\u2063': '', '\u2064': '', '\u200b': '', '\u2060': '', '\u00a0': '\\ '};
    const GREEK = 'α alpha β beta γ gamma δ delta ε varepsilon ϵ epsilon ζ zeta η eta θ theta ι iota κ kappa λ lambda μ mu µ mu ν nu ξ xi π pi ρ rho σ sigma ς varsigma τ tau υ upsilon φ varphi ϕ phi χ chi ψ psi ω omega Γ Gamma Δ Delta Θ Theta Λ Lambda Ξ Xi Π Pi Σ Sigma Φ Phi Ψ Psi Ω Omega'.split(' ');
    for (let i = 0; i < GREEK.length; i += 2) SIGNS[GREEK[i]] = '\\' + GREEK[i + 1] + ' ';
    const ACCENTS = {'\u0304': 'bar', '¯': 'bar', '‾': 'bar', '\u0305': 'bar', 'ˉ': 'bar', '^': 'hat', 'ˆ': 'hat', '\u0302': 'hat', '~': 'tilde', '˜': 'tilde', '\u0303': 'tilde', '˙': 'dot', '\u0307': 'dot', '¨': 'ddot', '\u0308': 'ddot', '→': 'vec', '⃗': 'vec', '⏞': 'overbrace', '⏟': 'underbrace', '_': 'underline', '\u0332': 'underline'};
    const escapeTex = text => [...text].map(c => SIGNS[c] ?? (c === '\\' ? '\\backslash ' : /[{}%#&_$]/.test(c) ? '\\' + c : c === '^' ? '\\hat{}' : c === '~' ? '\\sim ' : c)).join('');
    const words = text => '\\text{' + text.replace(/[\\{}%#&_$^~]/g, c => /[\\^~]/.test(c) ? '' : '\\' + c) + '}';
    function texFromMathml(node) {
        if (node.nodeType === 3) return escapeTex(plainLetters(node.data.trim()));
        if (node.nodeType !== 1) return '';
        const name = node.localName, kids = [...node.children].filter(n => /^(m|semantics$|none$)/.test(n.localName)), all = list => list.map(texFromMathml).join('');
        const text = plainLetters(node.textContent.replace(/\s+/g, ' ').trim()), arg = n => '{' + (n ? texFromMathml(n).trim() : '') + '}';
        const base = n => {const tex = n ? texFromMathml(n).trim() : ''; return /^([A-Za-z0-9)\]]|\\[A-Za-z]+|\\(text|mathrm|bar|hat|vec|dot|tilde)\{[^{}]*\})$/.test(tex) ? tex : '{' + tex + '}';};
        const limits = n => /^\s*(\\(sum|prod|int|lim|max|min|sup|inf|limsup|liminf|det|gcd|Pr))\s*$/.test(texFromMathml(n));
        switch (name) {
            case 'mi': case 'mo':
                if ([...text].length > 1 && /^[A-Za-z]/.test(text)) return FUNCTIONS.has(text) ? '\\' + text + ' ' : name === 'mo' ? '\\operatorname{' + escapeTex(text) + '}' : '\\mathrm{' + escapeTex(text) + '}';
                return name === 'mi' && node.getAttribute('mathvariant') === 'normal' && /^[A-Za-z]$/.test(text) ? '\\mathrm{' + text + '}' : escapeTex(text);
            case 'mn': return escapeTex(text);
            case 'mtext': case 'ms': {const raw = node.textContent.replace(/[ \t\r\n]+/g, ' ').replace(/[\u200b\u2060]/g, ''); return raw.trim() ? words(raw.replace(/\u00a0/g, ' ')) : raw ? '\\ ' : '';}
            case 'mspace': {const width = parseFloat(node.getAttribute('width')) || 0; return width >= 1.8 ? '\\qquad ' : width >= .9 ? '\\quad ' : width > .1 ? '\\ ' : '';}
            case 'mfrac': return /^0/.test(node.getAttribute('linethickness') || '') ? '\\genfrac{}{}{0pt}{}' + arg(kids[0]) + arg(kids[1]) : '\\frac' + arg(kids[0]) + arg(kids[1]);
            case 'msqrt': return '\\sqrt{' + all(kids).trim() + '}';
            case 'mroot': return '\\sqrt[' + texFromMathml(kids[1]).trim() + ']' + arg(kids[0]);
            case 'msub': return base(kids[0]) + '_' + arg(kids[1]);
            case 'msup': return base(kids[0]) + '^' + arg(kids[1]);
            case 'msubsup': return base(kids[0]) + '_' + arg(kids[1]) + '^' + arg(kids[2]);
            case 'munder': case 'mover': {
                const sign = ACCENTS[(kids[1]?.textContent || '').trim()], over = name === 'mover';
                if (sign) return '\\' + (sign === 'bar' && !over ? 'underline' : sign === 'bar' && (kids[0]?.textContent || '').trim().length > 1 ? 'overline' : sign) + arg(kids[0]);
                return limits(kids[0]) ? texFromMathml(kids[0]).trim() + (over ? '^' : '_') + arg(kids[1]) : '\\' + (over ? 'overset' : 'underset') + arg(kids[1]) + arg(kids[0]);
            }
            case 'munderover': return limits(kids[0]) ? texFromMathml(kids[0]).trim() + '_' + arg(kids[1]) + '^' + arg(kids[2]) : '\\overset' + arg(kids[2]) + '{\\underset' + arg(kids[1]) + arg(kids[0]) + '}';
            case 'mmultiscripts': {
                const split = kids.findIndex(n => n.localName === 'mprescripts'), after = kids.slice(1, split < 0 ? undefined : split), before = split < 0 ? [] : kids.slice(split + 1);
                const pairs = list => {let tex = ''; for (let i = 0; i < list.length; i += 2) {const [low, high] = [list[i], list[i + 1]].map(n => n && n.localName !== 'none' ? texFromMathml(n).trim() : ''); tex += (low ? '_{' + low + '}' : '') + (high ? '^{' + high + '}' : '');} return tex;};
                return (before.length ? '{}' + pairs(before) : '') + base(kids[0]) + pairs(after);
            }
            case 'mtable': {
                const rows = kids.map(row => [...row.children].filter(n => n.localName === 'mtd').map(n => texFromMathml(n).trim()).join(' & ')), kind = /right\s+left/.test(node.getAttribute('columnalign') || '') ? 'aligned' : 'matrix';
                return '\\begin{' + kind + '}' + rows.join(' \\\\ ') + '\\end{' + kind + '}';
            }
            case 'mfenced': {const cut = (node.getAttribute('separators') ?? ',').trim()[0] || ''; return escapeTex(node.getAttribute('open') ?? '(') + kids.map(texFromMathml).join(cut) + escapeTex(node.getAttribute('close') ?? ')');}
            case 'menclose': {const how = node.getAttribute('notation') || ''; return /strike/.test(how) ? '\\cancel{' + all(kids) + '}' : /box/.test(how) ? '\\boxed{' + all(kids) + '}' : all(kids);}
            case 'mphantom': return '\\phantom{' + all(kids) + '}';
            case 'semantics': return kids[0] ? texFromMathml(kids[0]) : '';
            default: return all(kids);
        }
    }
    // Replace math in pasted HTML with placeholders; after the normal clean-up they become formulas.
    function preparePaste(html) {
        if (!/katex|<math|data-xpm-|data-note-math|\$\$|\\\[|\\\(/i.test(html)) return null;
        const doc = new DOMParser().parseFromString(html, 'text/html'), found = []; let lost = 0;
        const take = (element, block, tex = texOf(element)) => {if (!tex) return false; element.replaceWith(doc.createTextNode(TOKEN(found.length))); found.push({tex, block}); return true;};
        if (doc.querySelector(PIECE + ',[data-xpm-copy-root],[data-xpm-math-type]')) {
            doc.querySelectorAll('[data-xpm-last-chunk]').forEach(n => n.replaceWith(...n.childNodes));
            // Whole formulas; then pieces of one (the selection began or ended inside it): neighbours are one formula again.
            for (const el of [...doc.querySelectorAll('[data-xpm-copy-root]')]) if (el.isConnected && !take(el, false, googleTex(el))) {if (el.querySelector('svg')) lost++; el.remove();}
            for (const el of [...doc.querySelectorAll('[data-xpm-math-type],' + PIECE)]) {
                if (!el.isConnected) continue;
                const tex = googleTex(el), before = el.previousSibling; if (!tex) {if (el.querySelector('svg')) lost++; el.remove(); continue;}
                for (let n = el.nextSibling; n?.nodeType === 1 && !n.matches(PIECE + ',[data-xpm-math-type]') && (n.localName === 'svg' || n.querySelector('math')); n = el.nextSibling) n.remove();   // the same formula once more
                if (before?.nodeType === 3 && before.data === TOKEN(found.length - 1) && found.at(-1).piece) {found.at(-1).tex += ' ' + tex; el.remove();}
                else {take(el, false, tex); found.at(-1).piece = true;}
            }
            const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
            for (let n; (n = walker.nextNode());) if (n.data.includes('\u2060')) n.data = n.data.replace(/\u2060/g, '');
        }
        for (const el of [...doc.querySelectorAll(SELECTOR)]) take(el, el.getAttribute('data-note-math') === 'block', clean(el.textContent));   // copied from another note
        for (const el of [...doc.querySelectorAll('.katex-display')]) take(el, true);
        for (const el of [...doc.querySelectorAll('.katex')]) if (el.isConnected) take(el, false);
        for (const el of [...doc.querySelectorAll('math')]) if (el.isConnected) take(el, el.getAttribute('display') === 'block');
        // Written delimiters inside the pasted text.
        const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT), texts = [];
        for (let n; (n = walker.nextNode());) if (/\$\$|\\\[|\\\(/.test(n.data) && !n.parentElement?.closest('code,pre')) texts.push(n);
        for (const node of texts) node.data = node.data.replace(DELIMITERS, (all, a, b, c) => {const tex = a ?? b ?? c; if (!clean(tex)) return all; found.push({tex, block: c == null}); return TOKEN(found.length - 1);});
        if (lost) showPreviewModeToast('有 ' + lost + ' 個公式沒有複製完整。請連公式前後的字一起選，再複製一次。');
        if (!found.length && !lost) return null;
        return {html: doc.body.innerHTML, found};
    }
    function finishPaste(html, found) {
        return html.replace(/⁣NDMATH(\d+)⁣/g, (all, i) => found[i] ? hostHtml(found[i].tex, found[i].block) : '');
    }
    /* The same for something that is already in the note. The browser's own paste (insertHTML) must never see a finished formula:
       in a line that already has text it threw away the formula and all words behind it, up to the end of the paragraph.
       So the placeholders are pasted as plain words and become formulas afterwards. */
    function placeFormulas(root, found) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [], mark = /⁣NDMATH(\d+)⁣/; let last = null;
        for (let n; (n = walker.nextNode());) if (mark.test(n.data)) nodes.push(n);
        for (let node of nodes) for (let m; (m = mark.exec(node.data));) {
            const word = node.splitText(m.index), rest = word.splitText(m[0].length), one = found[m[1]];   // (the caret moves along with its text)
            if (one) word.before(last = makeHost(one.tex, one.block));
            word.remove(); if (!node.data) node.remove();
            node = rest; if (!rest.data) {rest.remove(); break;}
        }
        const selection = getSelection();
        if (last && selection.isCollapsed && selection.anchorNode === last.parentNode && last.parentNode.childNodes[selection.anchorOffset - 1] === last) caretAfter(last);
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
    return {start, render, refit, load, convertDelimiters, preparePaste, texFromMathml, finishPaste, placeFormulas, preparePlain, makeHost, openDialog, closeDialog};
})();
function closeMathModal() {noteMath.closeDialog();}
noteMath.start();

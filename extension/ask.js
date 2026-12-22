/* Reads a Google「AI 模式」conversation: every question (with the picture that was sent) and the AI's answer
 * as clean HTML, for the 題目暫存區 of the notes site. Used in two places:
 *  - computer: the 小幫手 extension (background.js runs this file, save.js saves the result);
 *  - iPhone (Chrome), or a computer without the extension: the bookmark「存到筆記」(js/ask-box.js, bookmark()) loads this
 *    file from the site and calls run(), which shows a button on the Google page; it opens ask.html and hands the
 *    question over.
 * Google changes its page now and then: when the usual parts are not found, the whole text of the page is taken
 * instead, so something is always saved.
 */
(function () {
    'use strict';
    var SITE = 'https://paul36959401.github.io', RECEIVER = SITE + '/pharmacy-notes/ask.html';
    var ANSWER = '[data-subtree="aimc"]', TURN_ROOT = '[data-xid="aim-mars-turn-root"]';
    var FOOT = /^(複製文字|複製|分享|良好的回應|回應良好|不佳的回應|回應不佳|copy( text)?|share|good response|bad response)$/i;
    var clean = function (s) {return String(s == null ? '' : s).replace(/[\u200b\u2060\ufeff]/g, '').replace(/\s+/g, ' ').trim();};
    var googleHost = /(^|\.)google\.[a-z.]{2,7}$/.test(location.hostname);

    /* 'ai' = an AI conversation, 'search' = an ordinary Google results page, '' = something else */
    function kind() {
        if (!googleHost) return '';
        var p = new URLSearchParams(location.search);
        if (document.querySelector(TURN_ROOT + ',' + ANSWER) && (p.get('udm') === '50' || !p.get('udm') && !document.querySelector('#rso')) || p.get('udm') === '50' || /^\/ai(\/|$)/.test(location.pathname)) return 'ai';
        return location.pathname === '/search' ? 'search' : '';
    }

    /* ---------- live page → clean HTML (p, h4, ul, ol, table, b, i, sub, sup, code, formulas) ---------- */
    var INLINE_TAG = {B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', SUB: 'sub', SUP: 'sup', CODE: 'code', DEL: 's', S: 's'};
    var BLOCK = /^(P|H4|UL|OL|TABLE|PRE|DIV|HR|BLOCKQUOTE)$/;
    function hidden(el, style) {
        if (el.getAttribute('aria-hidden') === 'true' || el.hidden || style.display === 'none' || style.visibility === 'hidden') return true;
        // Text for screen readers only: one pixel big, or cut away.
        return style.position === 'absolute' && (parseFloat(style.width) <= 1 || parseFloat(style.height) <= 1 || /inset\(50%|rect\(0(px)?,? 0/.test(style.clipPath + style.clip));
    }
    function latexOf(el) {
        var own = el.getAttribute('data-xpm-latex');
        if (own) return own;
        return [].map.call(el.querySelectorAll('[data-xpm-latex]'), function (n) {return n.getAttribute('data-xpm-latex');}).join(' ').trim();
    }
    function convert(from, to, stop) {
        for (var node = from.firstChild; node; node = node.nextSibling) {
            if (stop.done) return;
            if (node.nodeType === 3) {to.appendChild(document.createTextNode(node.data.replace(/[\u200b\u2060\ufeff]/g, '').replace(/[ \t\r\n\f]+/g, ' '))); continue;}
            if (node.nodeType !== 1) continue;
            if (node === stop.at) {stop.done = true; return;}
            var tag = node.tagName.toUpperCase();
            if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|SVG|BUTTON|INPUT|TEXTAREA|SELECT|IFRAME|VIDEO|AUDIO|CANVAS|LINK|META|OBJECT)$/.test(tag) || node.getAttribute('role') === 'button') continue;
            var style = getComputedStyle(node);
            if (node.hasAttribute('data-xpm-copy-root')) {
                var latex = latexOf(node);
                if (latex) {
                    var math = document.createElement('span');
                    math.setAttribute('data-note-math', /flex|block/.test(style.display) && !/^inline-block$/.test(style.display) && alone(node) ? 'block' : 'inline');
                    math.textContent = latex; to.appendChild(math);
                }
                continue;
            }
            if (hidden(node, style)) continue;
            if (tag === 'BR') {to.appendChild(document.createElement('br')); continue;}
            if (tag === 'HR') {to.appendChild(document.createElement('hr')); continue;}
            if (tag === 'IMG') continue;
            if (tag === 'PRE') {var pre = document.createElement('pre'); pre.textContent = node.innerText; to.appendChild(pre); continue;}
            if (tag === 'TABLE') {to.appendChild(table(node, stop)); continue;}
            if (tag === 'UL' || tag === 'OL') {
                var list = document.createElement(tag.toLowerCase());
                if (tag === 'OL' && node.start > 1) list.start = node.start;
                [].forEach.call(node.children, function (li) {
                    if (hidden(li, getComputedStyle(li))) return;
                    var item = document.createElement('li'); convert(li, item, stop); tidy(item, true);
                    if (item.textContent.trim() || item.querySelector('[data-note-math]')) list.appendChild(item);
                });
                if (list.children.length) to.appendChild(list);
                continue;
            }
            if (node.getAttribute('role') === 'link' && tag !== 'A') {   // a follow-up question the AI suggests
                var more = document.createElement('ul'), one = document.createElement('li');
                more.setAttribute('data-more', '1'); convert(node, one, stop); flat(one); more.appendChild(one); if (clean(one.textContent)) to.appendChild(more);
                continue;
            }
            if (/^H[1-6]$/.test(tag) || node.getAttribute('role') === 'heading') {
                var head = document.createElement('h4'); convert(node, head, stop); flat(head);
                if (head.textContent.trim()) to.appendChild(head);
                continue;
            }
            var inlineTag = INLINE_TAG[tag];
            if (inlineTag) {var wrap = document.createElement(inlineTag); convert(node, wrap, stop); if (wrap.childNodes.length) to.appendChild(wrap); continue;}
            if (tag === 'BLOCKQUOTE') {var quote = document.createElement('blockquote'); convert(node, quote, stop); tidy(quote, true); to.appendChild(quote); continue;}
            if (/^(contents|inline|inline-block|inline-flex|inline-grid|ruby)$/.test(style.display)) {convert(node, to, stop); continue;}
            var box = document.createElement('div'); convert(node, box, stop); to.appendChild(box);
        }
    }
    /* A formula with nothing else on its line is shown big, in the middle. */
    function alone(node) {
        var line = node.parentElement;
        while (line && /^(contents|inline)/.test(getComputedStyle(line).display)) line = line.parentElement;
        return !line || clean(line.textContent) === clean(node.textContent);
    }
    function table(from, stop) {
        var out = document.createElement('table'), body = document.createElement('tbody'); out.appendChild(body);
        [].forEach.call(from.rows, function (row) {
            var line = document.createElement('tr');
            [].forEach.call(row.cells, function (cell) {
                var made = document.createElement(cell.tagName === 'TH' ? 'th' : 'td');
                if (cell.colSpan > 1) made.colSpan = cell.colSpan;
                if (cell.rowSpan > 1) made.rowSpan = cell.rowSpan;
                convert(cell, made, stop); tidy(made, true); line.appendChild(made);
            });
            if (line.children.length) body.appendChild(line);
        });
        return out;
    }
    /* Headings hold one line of text. */
    function flat(el) {[].slice.call(el.querySelectorAll('div,p,h4')).forEach(function (n) {n.replaceWith.apply(n, [].slice.call(n.childNodes));}); trim(el);}
    function blank(node) {return node.nodeType === 3 ? !node.data.trim() : node.nodeName === 'BR';}
    function trim(el) {
        while (el.firstChild && blank(el.firstChild)) el.firstChild.remove();
        while (el.lastChild && blank(el.lastChild)) el.lastChild.remove();
    }
    /* Boxes inside boxes → one row of paragraphs, headings, lists and tables. single: a lone paragraph loses its <p>. */
    function tidy(el, single) {
        var out = document.createDocumentFragment(), line = null;
        function end() {if (line) {trim(line); if (line.textContent.trim() || line.querySelector('[data-note-math]')) out.appendChild(line); line = null;}}
        (function walk(parent) {
            [].slice.call(parent.childNodes).forEach(function (n) {
                if (n.nodeType === 1 && n.tagName === 'DIV') {end(); walk(n); end(); return;}
                if (n.nodeType === 1 && (BLOCK.test(n.tagName) || n.getAttribute('data-note-math') === 'block')) {
                    end();
                    if (n.tagName === 'SPAN') {var p = document.createElement('p'); p.appendChild(n); out.appendChild(p);} else out.appendChild(n);
                    return;
                }
                // <b> around whole paragraphs: keep the bold on each piece.
                if (n.nodeType === 1 && n.querySelector && n.querySelector('div,p,ul,ol,table')) {end(); walk(n); end(); return;}
                if (!line) {if (blank(n)) return; line = document.createElement('p');}
                line.appendChild(n);
            });
        })(el);
        end();
        el.replaceChildren(out);
        if (single && el.children.length === 1 && el.firstChild.tagName === 'P') el.replaceChildren.apply(el, [].slice.call(el.firstChild.childNodes));
    }

    /* ---------- one question + answer ---------- */
    function footerOf(col) {
        var foot = col.querySelector('[data-xid="Gd7Hsc"]');
        if (foot) return foot;
        var button = [].find.call(col.querySelectorAll('button,[role="button"]'), function (b) {return FOOT.test(clean(b.getAttribute('aria-label') || b.textContent));});
        if (!button) return null;
        // Go up as long as the part around the buttons holds no answer text of its own.
        for (foot = button; foot.parentElement && foot.parentElement !== col; foot = foot.parentElement) {
            if (foot.parentElement.querySelector('[role="heading"],ul,ol,table') || clean(foot.parentElement.textContent).length > 160) break;
        }
        return foot;
    }
    function answerHtml(answer) {
        var col = answer.querySelector('[data-container-id="main-col"]') || answer, out = document.createElement('div');
        convert(col, out, {at: footerOf(col), done: false});
        // The line under a table with its「匯出到試算表」button.
        tidy(out, false);
        [].slice.call(out.querySelectorAll('p')).forEach(function (p) {if (/^(匯出到試算表|export to sheets)$/i.test(clean(p.textContent))) p.remove();});
        // Suggested questions one after the other: one list.
        [].slice.call(out.querySelectorAll('ul[data-more]')).forEach(function (list) {
            var before = list.previousElementSibling;
            if (before && before.hasAttribute('data-more')) {before.append.apply(before, [].slice.call(list.children)); list.remove();}
        });
        [].forEach.call(out.querySelectorAll('ul[data-more]'), function (list) {list.removeAttribute('data-more');});
        return out.innerHTML;
    }
    function questionText(part, answer) {
        var inside = function (n) {return !answer.contains(n);};
        var bubble = [].filter.call(part.querySelectorAll('span.VndcI'), inside).map(function (n) {return (n.innerText || n.textContent || '').trim();}).filter(Boolean);
        if (bubble.length) return bubble.join('\n').replace(/\n{3,}/g, '\n\n');
        var heads = [].filter.call(part.querySelectorAll('h2,h3,[role="heading"]'), inside);
        for (var i = 0; i < heads.length; i++) {
            var m = /[「“"]([\s\S]{2,})[」”"]/.exec(heads[i].textContent.replace(/^[^「“"]*(?:張圖片|images?)[」”"]/, ''));
            if (m) return m[1].trim();
        }
        // Unknown layout: the text of the question part, without buttons and times.
        var copy = [].filter.call(part.children, function (n) {return !n.contains(answer);}).map(function (n) {return n.innerText || '';}).join('\n');
        return copy.split('\n').map(clean).filter(function (l) {return l && !/^(上午|下午)?\s*\d{1,2}:\d{2}(\s*[AP]M)?$/i.test(l);}).join('\n').slice(0, 6000);
    }
    function pictures(part, answer) {
        var seen = {}, list = [];
        [].forEach.call(part.querySelectorAll('img'), function (img) {
            var src = img.currentSrc || img.src || '';
            if (answer.contains(img) || !/^(data:image\/|blob:|https:)/.test(src) || seen[src]) return;
            var w = img.naturalWidth, h = img.naturalHeight;
            if (w < 60 || h < 40) return;   // icons
            seen[src] = 1; list.push({img: img, src: src, w: w, h: h});
        });
        return list.slice(0, 6);
    }
    /* Pictures that only this tab (blob:) or only Google's own page can read become data. */
    async function pictureData(p) {
        if (/^data:/.test(p.src)) return {src: p.src, w: p.w, h: p.h};
        try {
            var response = await fetch(p.src, {credentials: /^https:/.test(p.src) && new URL(p.src).origin === location.origin ? 'include' : 'omit'});
            var blob = await response.blob();
            if (!response.ok || !/^image\//.test(blob.type)) throw new Error('image');
            var data = await new Promise(function (ok, no) {var r = new FileReader(); r.onload = function () {ok(r.result);}; r.onerror = no; r.readAsDataURL(blob);});
            return {src: data, w: p.w, h: p.h};
        } catch (e) {return /^https:/.test(p.src) ? {src: p.src, w: p.w, h: p.h} : null;}
    }
    async function collect() {
        var root = document.querySelector(TURN_ROOT) || document.querySelector('[role="main"]') || document.body;
        if (!root.querySelector(ANSWER) && root.querySelector('[data-container-id="main-col"]')) ANSWER = '[data-container-id="main-col"]';
        var answers = [].filter.call(root.querySelectorAll(ANSWER), function (a) {return !a.parentElement.closest(ANSWER);});
        var turns = [], q = clean(new URLSearchParams(location.search).get('q')), rough = false;
        for (var i = 0; i < answers.length; i++) {
            var answer = answers[i], part = answer;
            // The turn = the biggest part around this answer that holds no other answer.
            while (part.parentElement && part !== root && part.parentElement !== document.body && root.contains(part.parentElement) && part.parentElement.querySelectorAll(ANSWER).length === 1 && (answers.length > 1 || part.parentElement !== root)) part = part.parentElement;
            var question = questionText(part, answer), html = answerHtml(answer);
            if (!question && i === 0) question = q;
            var images = (await Promise.all(pictures(part, answer).map(pictureData))).filter(Boolean);
            if (question || images.length || html) turns.push({q: question, images: images, a: html});
        }
        if (!turns.some(function (t) {return t.a;})) {
            // Google changed its page: take the text as it stands.
            var main = document.querySelector('[role="main"]') || root, box = document.createElement('div');
            convert(main, box, {at: null, done: false}); tidy(box, false);
            if (kind() === 'ai' && clean(box.textContent).length > 40) {turns = [{q: q, images: [], a: box.innerHTML}]; rough = true;}
            else turns = [];
        }
        var frame = !turns.length && [].some.call(document.querySelectorAll('iframe'), function (f) {return /veil\.goog/.test(f.src);});
        return {kind: kind(), v: 1, from: 'google-ai', url: location.href.slice(0, 2000), turns: turns, rough: rough, temporary: frame,
            size: turns.reduce(function (n, t) {return n + t.a.length;}, 0)};
    }
    /* Still being written? The text keeps growing: wait for it (18 seconds at most). */
    async function settled() {
        var found = await collect();
        for (var i = 0, last = -1; i < 20 && found.turns.length && last !== found.size; i++) {
            last = found.size;
            await new Promise(function (r) {setTimeout(r, 900);});
            found = await collect();
        }
        return found;
    }

    /* ---------- the bookmark「存到筆記」: a card on the Google page ---------- */
    function card(text, action, run) {
        var old = document.getElementById('nd-ask-card'); if (old) old.remove();
        var host = document.createElement('div'); host.id = 'nd-ask-card'; host.style.all = 'initial';
        host.style.position = 'fixed'; host.style.left = '12px'; host.style.right = '12px'; host.style.top = '12px'; host.style.zIndex = '2147483647';
        var root = host.attachShadow({mode: 'open'}), css = '*{box-sizing:border-box;font-family:-apple-system,"PingFang TC","Microsoft JhengHei",sans-serif}' +
            '.c{max-width:520px;margin:0 auto;padding:14px 16px;border-radius:16px;border:1px solid #a7e3c9;background:#fff;color:#1f2d25;box-shadow:0 12px 36px rgba(0,0,0,.3);font-size:16px;line-height:1.5}' +
            '.m{white-space:pre-line;word-break:break-word;padding-right:28px}.g{all:unset;display:block;width:100%;margin-top:12px;padding:13px 0;border-radius:12px;background:#0f766e;color:#fff;text-align:center;font-size:17px;font-weight:700;cursor:pointer}' +
            '.x{all:unset;position:absolute;top:8px;right:12px;padding:6px 8px;font-size:22px;line-height:1;color:#64748b;cursor:pointer}.w{position:relative}';
        try {var sheet = new CSSStyleSheet(); sheet.replaceSync(css); root.adoptedStyleSheets = [sheet];} catch (e) {var style = document.createElement('style'); style.textContent = css; root.appendChild(style);}
        var box = document.createElement('div'), msg = document.createElement('div'), x = document.createElement('button');
        box.className = 'c w'; msg.className = 'm'; msg.textContent = text; x.className = 'x'; x.textContent = '×'; x.setAttribute('aria-label', '關閉');
        x.addEventListener('click', function () {host.remove();});
        box.appendChild(msg); box.appendChild(x);
        if (action) {var go = document.createElement('button'); go.className = 'g'; go.textContent = action; go.addEventListener('click', run); box.appendChild(go);}
        root.appendChild(box); document.documentElement.appendChild(host);
    }
    /* The page that saves opens in a new tab (only a tap may do that) and asks for the question when it is ready. */
    function handOver(found) {
        var win = window.open(RECEIVER + '#google', '_blank');
        var inAddress = async function () {location.href = RECEIVER + '#data=' + await packed(found);};
        if (!win) {card('瀏覽器沒有讓新分頁打開，請按這裡換個方式存。', '存到筆記', inAddress); return;}
        // No answer from the new tab (a browser that cuts the link between tabs): offer to carry the question in the address.
        var late = setTimeout(function () {
            card('新分頁沒有接上，請按這裡換個方式存。', '存到筆記', inAddress);
        }, 6000);
        window.addEventListener('message', function listen(event) {
            if (event.origin !== SITE || event.source !== win) return;
            clearTimeout(late);
            if (event.data === 'nd-ask-ready') win.postMessage({type: 'nd-ask', payload: found}, SITE);
            if (event.data === 'nd-ask-done') {window.removeEventListener('message', listen); card('已存到筆記網站的暫存區 ✓'); setTimeout(function () {var c = document.getElementById('nd-ask-card'); if (c) c.remove();}, 5000);}
        });
    }
    async function packed(found) {
        var light = JSON.parse(JSON.stringify(found)), chars = '';
        for (var t = 0; t < light.turns.length; t++) for (var i = 0; i < light.turns[t].images.length; i++) {
            var p = light.turns[t].images[i];
            if (p.src.length < 200000) continue;
            try {   // an address cannot be endlessly long: big pictures become a bit smaller
                var image = new Image(); image.src = p.src; await image.decode();
                var scale = Math.min(1, 1000 / image.naturalWidth), canvas = document.createElement('canvas');
                canvas.width = Math.round(image.naturalWidth * scale); canvas.height = Math.round(image.naturalHeight * scale);
                canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height); p.src = canvas.toDataURL('image/jpeg', 0.72);
            } catch (e) {}
        }
        var bytes = new Uint8Array(await new Response(new Blob([JSON.stringify(light)]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
        for (var n = 0; n < bytes.length; n += 32768) chars += String.fromCharCode.apply(null, bytes.subarray(n, n + 32768));
        return btoa(chars).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    }
    async function run() {
        if (kind() !== 'ai') {card('這一頁不是 Google「AI 模式」的對話。\n請打開那一題，再點一次「存到筆記」。'); return 'other';}
        card('正在讀這一題…');
        var found = await settled();
        if (!found.turns.length) {card(found.temporary ? '這是「臨時對話」，讀不到內容。請用一般的對話問。' : '這一頁還沒有題目和回答。請等 AI 回答完，再點一次「存到筆記」。'); return 'empty';}
        var first = found.turns[0].q || '（只有圖片的題目）', pictures = found.turns.reduce(function (n, t) {return n + t.images.length;}, 0);
        card('讀好了：「' + first.replace(/\s+/g, ' ').slice(0, 60) + (first.length > 60 ? '…' : '') + '」' + (found.turns.length > 1 ? '\n' + found.turns.length + ' 個問答' : '') + (pictures ? (found.turns.length > 1 ? '、' : '\n') + pictures + ' 張圖片' : ''),
            '存到筆記', function () {handOver(found);});
        return 'ok';
    }
    globalThis.__ndAskGrab = {kind: kind, collect: collect, settled: settled, run: run};
})();

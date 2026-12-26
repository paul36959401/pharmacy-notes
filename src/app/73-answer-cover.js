/* Source: 73-answer-cover.js */
/* 遮答案 (v71; the owner: 「一鍵把全是題目的筆記，答案都暫時碼掉」). One button in the top row. In notes that are made of exam questions the letter of the
 * answer turns into a mosaic, everything written under a question (his explanations give the answer away as well) is put away until the mosaic is
 * clicked, and colours, underlines, bold and highlighter on the options are not shown, because the right one is usually marked.
 *  - Only the screen: nothing here changes a note. The marks are data attributes that `noteSafeContent` does not know, so they cannot get into a note either.
 *  - Which notes: `isQuestions()`. Measured in his notes (12/2026): notes of questions 0.52–1.0 of the text are questions, from the beginning on; lecture notes with questions in between
 *    0.28 at most. Those stay as they are: what stands under a question there is the lecture.
 *  - 暫時: sessionStorage, so it lasts for reloading and changing the subject, and is off again when the site is opened the next time. */
const noteAnswers = (() => {
    'use strict';
    const KEY = 'nd-answers-covered', HIDE = 'data-answer-tucked', PLAIN = 'data-answer-plain', WRAP = 'data-answer-wrap';
    const BLOCK = new Set('div p li ul ol h1 h2 h3 h4 h5 h6 summary blockquote pre'.split(' '));
    const covered = new WeakMap(), opened = new Map();   // note on the screen → its questions; note id → beginnings of the questions he has opened
    let on = false, pressedAt = -1e9;
    const $ = id => document.getElementById(id);

    /* ---------- the note as lines of text, and where every piece of it stands ---------- */
    function flow(root) {
        const at = new Map(), folds = []; let s = '';
        const line = () => {if (s && !s.endsWith('\n')) s += '\n';};
        const put = (node, sign) => {const from = s.length; s += sign; at.set(node, [from, s.length]);};
        (function visit(box) {
            for (const node of box.childNodes) {
                if (node.nodeType === 3) {put(node, node.data.replace(/[\s\u200B\uFEFF]/g, ' ')); continue;}
                if (node.nodeType !== 1 || node.matches('button,script,style,.ai-sticky-star,.note-search-excerpt')) continue;
                const tag = node.localName, math = node.getAttribute('data-note-math');
                if (tag === 'br' || tag === 'hr') put(node, '\n');
                else if (tag === 'img' || node.hasAttribute('data-inline-image') || math && math !== 'block') put(node, '\uFFFC');
                else if (tag === 'table' || tag === 'details' || node.hasAttribute('data-note-table') || math) {line(); put(node, '\uFFFC'); s += '\n'; if (tag === 'details') folds.push(node);}
                else {const block = BLOCK.has(tag); if (block) line(); const from = s.length; visit(node); at.set(node, [from, s.length]); if (block) line();}
            }
        })(root);
        return {s, at, folds};
    }

    /* ---------- questions: (A) (B) (C) … in order, with something asked in front of them ---------- */
    const OPTION = /[(（[［]\s*([A-Fa-fＡ-Ｆ])\s*[)）\]］]|(^|\n)\s*([A-F])\s*[.、．:：](?=\s*\S)/g;
    const LETTERS = '\\s*[A-Fa-fＡ-Ｆ](?:\\s*[,、，/＆&和及或]?\\s*[A-Fa-fＡ-Ｆ])*\\s*(?![A-Za-z])', IN_BRACKETS = '[(（\\[]' + LETTERS + '[)）\\]]';
    const ARROW = '(?:→|⟶|➜|➔|=\\s*>|＝＞|[-－–—]{1,2}\\s*>|⇒|[-－–—]+)', WORD = '(?:官方|參考|正確|標準|公布)?\\s*(?:答案|解答|正解|答|Ans(?:wer)?)\\s*(?:應為|應該是|為|是|選)?\\s*[:：.]?';
    const ANSWER = new RegExp('(?:' + ARROW + '\\s*)?' + WORD + '\\s*(?:' + IN_BRACKETS + '|' + LETTERS + ')|' + ARROW + '\\s*' + IN_BRACKETS, 'i');   // 「→ 答案 (D)」「答案是A」「→ (B)」
    const NAMED = new RegExp('(?:' + ARROW + '\\s*)?(?:官方|參考|正確|標準|公布)?\\s*(?:答案|解答|正解)');   // 「答案：一律給分」
    const ELSEWHERE = new RegExp('(?:答案|解答|正解)\\s*(?:應為|應該是|為|是)?\\s*[:：]?\\s*(' + IN_BRACKETS + ')', 'g');
    const START = /^\s*(?:第\s*\d+\s*題|\d{1,3}\s*[.、．)）]|\d{1,3}\s+\S|[〔【[]\s*[^〕】\]\n]{0,24}\d{2,4}|[(（]\s*\d{2,4}\s*[-－–]?\s*\d?[^)）\n]{0,14}[)）])/;
    const ASKS = /[?？]|下列|何者|何種|何項|[哪那]一|哪些|者為|為何|[:：]\s*$/;
    const ASKED = /[?？]|下列|何者|何種|何項|[哪那]一|哪些|者為|為何/;   // (「逐項看：(A) 對 (B) 錯」 asks nothing)
    const LABEL = /^\s*(?:[(（〔【[][^)）〕】\]\n]{0,30}[)）〕】\]]|\d{1,3}\s*[.、．]?)\s*$/;   // 「(110-2)」 on a line of its own
    const HEADING = /^.{0,60}[(（]\s*(?:共\s*)?\d+\s*題\s*[)）]\s*[:：]?\s*$/;   // 「Fibrates（21 題）」
    function stemOf(s, first, floor) {
        let from = Math.max(floor, s.lastIndexOf('\n', first - 1) + 1); const own = s.slice(from, first);
        if (START.test(own) && own.trim().length > 7) return from;
        let asked = ASKS.test(own) ? from : -1;
        for (let steps = 0, blank = 0; from > floor && steps < 6; steps++) {   // the lines above
            const above = Math.max(floor, s.lastIndexOf('\n', from - 2) + 1), text = s.slice(above, from - 1);
            if (!text.trim()) {if (asked >= 0 || ++blank > 1) break; from = above; continue;}
            if (HEADING.test(text) || asked >= 0 && !LABEL.test(text) && !START.test(text)) break;
            from = above; if (asked >= 0 || ASKS.test(text) || START.test(text)) asked = above;
            if (START.test(text) && !LABEL.test(text)) break;
        }
        return asked;
    }
    function questionsOf(s) {
        const marks = [...s.matchAll(OPTION)].map(m => ({at: m.index + m[0].search(/\S/), end: m.index + m[0].length, letter: (m[1] || m[3]).normalize('NFKC').toUpperCase()}));
        let found = [], floor = 0;
        for (let i = 0; i < marks.length; i++) {
            if (marks[i].letter !== 'A' || marks[i].at < floor) continue;
            const run = [marks[i]];
            for (let j = i + 1; j < marks.length && run.length < 6; j++) {
                const between = s.slice(run.at(-1).end, marks[j].at);
                if (marks[j].letter !== String.fromCharCode(65 + run.length) || between.length > 700 || run.length > 3 && (/\n[^\n]*\n/.test(between) || NAMED.test(between) || new RegExp(ARROW + '\\s*$').test(between))) break;
                run.push(marks[j]);
            }
            if (run.length < 3) continue;
            const from = stemOf(s, run[0].at, floor), last = run.at(-1); if (from < 0) continue;
            const endOf = place => {const end = s.indexOf('\n', place); return end < 0 ? s.length : end;};
            let end = endOf(last.end); if (!s.slice(last.end, end).trim()) end = endOf(end + 1);   // (「(D)」 and its words on two lines)
            // The answer: behind the last option, or at the beginning of one of the next lines.
            const tail = s.slice(last.end, end), here = tail.match(ANSWER) || tail.match(NAMED); let answer = null, close = end;
            if (here) {close = last.end + here.index; answer = [close, close + here[0].length];}
            for (let start = end + 1, lines = 0; !answer && start < s.length && lines < 3;) {
                const stop = endOf(start), text = s.slice(start, stop); if (text.trim()) {lines++; const m = text.match(ANSWER) || text.match(NAMED); if (m && s.slice(start, start + m.index).trim().length < (lines === 1 ? 14 : 3)) answer = [start + m.index, start + m.index + m[0].length];}
                start = stop + 1;
            }
            found.push({from, first: run[0].at, close, answer, after: answer ? Math.max(answer[1], close) : end, tagged: START.test(s.slice(from, run[0].at)), numbered: /^\s*(?:第\s*)?\d{1,3}\s*(?:題|[.、．)）]|\s[^\s(（])/.test(s.slice(from, run[0].at)), asks: ASKED.test(s.slice(from, run[0].at))}); floor = found.at(-1).after;
        }
        found = found.filter(q => q.answer || q.asks || q.tagged && q.numbered);   // (「(108-2)」 and four true sentences (A)–(D): his summary, nobody is asked anything)
        // Explanations that go through the options one by one look like a question. Where nearly all questions have a written answer, one without answer and number is none.
        if (found.length > 3 && found.filter(q => q.answer).length > found.length * .8) found = found.filter(q => q.answer || q.tagged);
        return found;
    }
    const size = text => text.replace(/\s/g, '').length;
    function isQuestions(title, s, list) {
        if (!list.length) return false;
        const all = size(s), asked = list.reduce((sum, q) => sum + size(s.slice(q.from, q.close)), 0), part = asked / all;
        const lead = size(s.slice(0, list[0].from));   // (a summary with a few questions at its end is a summary)
        return part >= .45 && lead <= all * .25 || /題庫|題目|考古題|考題|試題|練習題/.test(title) && list.length > 2 && part >= .1
            || !title && list.length === 1 && lead <= 40 && all - asked <= 500;   // one question and what he wrote about it
    }

    /* ---------- covering ---------- */
    /* What has to go out of sight in [a, b): whole elements where possible, otherwise pieces of text in a <span>. */
    function pick(root, at, a, b, take) {
        for (const node of [...root.childNodes]) {
            const place = at.get(node); if (!place) continue; const [from, to] = place;
            if (from >= a && to <= b && (from < to || from > a && to < b)) {
                if (node.nodeType === 1) take(node); else if (node.data) take(wrap(node));
            } else if (to <= a || from >= b) continue;
            else if (node.nodeType === 1) pick(node, at, a, b, take);
            else {   // (from the end of the note to its beginning, so the numbers of the first piece stay right)
                if (to > b) node.splitText(b - from);
                const piece = a > from ? node.splitText(a - from) : node; at.set(node, [from, a > from ? a : b]); take(wrap(piece));
            }
        }
    }
    function wrap(text) {const span = document.createElement('span'); span.setAttribute(WRAP, ''); text.replaceWith(span); span.append(text); return span;}
    function pillAt(root, at, place) {
        const pill = document.createElement('button'); pill.type = 'button'; pill.className = 'note-answer-pill';
        // Right behind the last letter in front of `place`.
        let spot = null; for (const [node, [from, to]] of at) if (from < place && to >= place && (node.nodeType === 3 || !node.childNodes.length) && root.contains(node)) spot = [node, place - from];
        if (!spot) root.append(pill); else {const [node, offset] = spot; if (node.nodeType === 3 && offset < node.data.length) {node.splitText(offset); at.set(node, [at.get(node)[0], place]);} node.after(pill);}
        return pill;
    }
    const MARKED = 'b,strong,u,ins,mark,font', STYLED = /color|background|font-weight|text-decoration|border/;
    function coverPart(root, {s, at, folds}, list, out) {
        // Marks on the options.
        const marked = []; let k = 0;
        for (const [node, [from, to]] of [...at].sort((x, y) => x[1][0] - y[1][0])) {
            if (node.nodeType !== 1 || !(node.matches(MARKED) || STYLED.test(node.getAttribute('style') || '')) || node.matches('[data-note-math],[data-inline-image],img,table,details,[data-note-table]')) continue;
            while (k < list.length && list[k].close <= from) k++;
            const q = list[k]; if (q && to > q.first && !(from <= q.first && to >= q.first + s.slice(q.first, q.close).trimEnd().length)) marked.push([q, node]);
        }
        /* 「結構如下圖…→ 答案 (B)」 and the picture behind it, or options that are pictures: those pictures belong to the question and stay. */
        const pictures = new Set(); for (const [node, [from]] of at) if (node.nodeType === 1 && node.matches('img,[data-inline-image]')) pictures.add(from);
        const behindFigure = q => {
            const asked = s.slice(q.from, q.close), bare = s.slice(q.first, q.close).replace(/[(（[［]\s*[A-Fa-fＡ-Ｆ]\s*[)）\]］]|\s/g, '').length < 4; if (/\uFFFC/.test(asked) || !bare && !/圖/.test(asked)) return q.after;
            let place = q.after; for (let i = q.after; i < s.length && (s[i] === ' ' || s[i] === '\n' || pictures.has(i)); i++) if (pictures.has(i)) place = i + 1;
            return place;
        };
        const plan = list.map((q, i) => {
            // Everything up to the next question or the next heading, without the empty lines in front of it.
            let stop = i + 1 < list.length ? list[i + 1].from : s.length;
            for (let line = s.indexOf('\n', q.after) + 1; line > 0 && line < stop;) {const end = s.indexOf('\n', line); if (HEADING.test(s.slice(line, end < 0 ? stop : Math.min(end, stop)))) {stop = line; break;} if (end < 0) break; line = end + 1;}
            const text = s.slice(q.after, stop), more = q.after + text.trimEnd().length, only = !q.answer && folds.some(f => at.get(f)?.[0] >= q.after && at.get(f)[0] < more) && !text.replace(/[\s\uFFFC]/g, '');
            const letters = q.answer && (q.answer[0] + Math.max(0, s.slice(...q.answer).search(new RegExp(IN_BRACKETS + '\\s*$|' + LETTERS + '$', 'i'))));
            const start = behindFigure(q);
            return {q, start, more: only || more <= start ? 0 : more, letters, stop};   // (`only`: the answer is in a 摺疊區 already)
        });
        // Letters of answers mentioned elsewhere (「第 162 題的官方答案 (B) 可能有誤」).
        const loose = [], open = [[0, list[0]?.from ?? 0], ...plan.map((p, i) => [p.stop, list[i + 1]?.from ?? s.length])];
        for (const [a, b] of open) for (const m of s.slice(a, b).matchAll(ELSEWHERE)) {const end = a + m.index + m[0].length; loose.push({q: {from: end - m[1].length, loose: true}, letters: end - m[1].length, end});}
        // Options with his remark behind them: 「(A) Physostigmine => AChEi，治療青光眼」.
        for (const p of plan) p.remarks = [...s.slice(p.q.first, p.q.close).matchAll(/[=＝]\s*[>＞][^\n]*?(?=\n|[(（]\s*[B-F]\s*[)）]|$)/g)].map(m => [p.q.first + m.index, p.q.first + m.index + m[0].trimEnd().length]);
        for (const p of [...plan, ...loose].sort((x, y) => y.q.from - x.q.from)) {
            const {q} = p, tuck = [], plain = marked.filter(([of]) => of === q).map(([, node]) => node), take = node => tuck.push(node);
            if (p.more) pick(root, at, p.start, p.more, take);
            const extra = tuck.length > 0;
            if (q.answer || q.loose) pick(root, at, p.letters, q.loose ? p.end : q.after, take);
            const spot = q.answer || q.loose ? p.letters : q.first + s.slice(q.first, q.close).trimEnd().length, hidden = tuck.length || plain.length || p.remarks?.length;
            if (!hidden) continue;
            const pill = pillAt(root, at, spot);
            for (const [a, b] of (p.remarks || []).reverse()) pick(root, at, a, b, take);
            out.push({pill, tuck, plain, extra, name: size(s.slice(q.from, q.first ?? q.from + 1)) ? s.slice(q.from, q.first ?? q.from + 1).replace(/\s/g, '').slice(0, 80) + (q.loose ? out.length : '') : String(out.length)});
        }
    }
    /* A note that is about to be shown (or stands on the screen already). */
    function cover(item) {
        if (!on || covered.has(item)) return false;
        const text = item.querySelector('.note-text'); if (!text || !/[A-Fa-fＡ-Ｆ]\s*[)）\]］.、．:：]/.test(text.textContent)) return false;
        const whole = flow(text), list = questionsOf(whole.s); if (!isQuestions(item.querySelector('.note-title-display')?.textContent.trim() || '', whole.s, list)) return false;
        const out = [];
        (function part(root, here, questions) {for (const fold of here.folds) {const inside = flow(fold); part(fold, inside, questionsOf(inside.s));} coverPart(root, here, questions, out);})(text, whole, list);
        if (!out.length) return false;
        covered.set(item, out); const seen = opened.get(item.dataset.id); for (const q of out) {q.pill.dataset.more = q.extra ? '＋詳解' : ''; set(q, !!seen?.has(q.name));}
        return true;
    }
    function set(q, open) {
        q.open = open; for (const node of q.tuck) node.toggleAttribute(HIDE, !open); for (const node of q.plain) node.toggleAttribute(PLAIN, !open);
        q.pill.setAttribute('aria-expanded', String(open)); q.pill.setAttribute('aria-label', open ? '再遮起來' : '看答案'); q.pill.title = open ? '再遮起來' : q.extra ? '看答案和詳解' : '看答案';
    }
    function uncover(item) {
        const list = covered.get(item); if (!list) return; covered.delete(item);
        const touched = new Set();
        for (const q of list) {
            set(q, true); touched.add(q.pill.parentNode); q.pill.remove();
            for (const node of q.tuck) if (node.hasAttribute(WRAP)) {touched.add(node.parentNode); node.replaceWith(...node.childNodes);}
        }
        for (const node of touched) if (node?.isConnected) node.normalize();
    }

    /* ---------- one question ---------- */
    const find = node => {const item = node?.closest?.('.note-item[data-id]'), list = item && covered.get(item); return list ? [item, list] : [];};
    function turn(item, q, open) {
        set(q, open); const id = item.dataset.id, names = opened.get(id) || new Set(); if (open) names.add(q.name); else names.delete(q.name); opened.set(id, names); noteLong.outline();
    }
    /* Something put away has to be seen (a search hit, the line he has just edited): its question is opened. */
    function reveal(node) {
        const el = node?.nodeType === 3 ? node.parentElement : node; let away;
        while ((away = el?.closest?.('[' + HIDE + ']'))) {const [item, list] = find(away), q = list?.find(q => q.tuck.includes(away)); if (!q) {away.removeAttribute(HIDE); continue;} turn(item, q, true);}
    }
    /* What stands in its place while it is put away. */
    function standIn(node) {
        const away = node?.closest?.('[' + HIDE + ']'); if (!away) return node;
        const [, list] = find(away); return list?.find(q => q.tuck.includes(away))?.pill.parentElement || node;
    }

    /* ---------- the button ---------- */
    /* The words he is looking at stay where they are although everything between them comes or goes. */
    function steady(change) {
        noteLong.finish();
        const list = $('note-list'), text = [...list.querySelectorAll('.note-text')].map(el => el.getBoundingClientRect()).find(r => r.bottom > 0 && r.height), top = Math.max(0, document.querySelector('.top-bar')?.getBoundingClientRect().bottom || 0), seen = [];
        const box = at => {const range = document.createRange(), n = at.startContainer; range.setStart(n, Math.min(at.startOffset, n.data.length - 1)); range.setEnd(n, Math.min(at.startOffset, n.data.length - 1) + 1); return [...range.getClientRects()].find(r => r.height);};
        for (let y = top + 10; text && y < innerHeight - noteBrowse.bottomInset(); y += 18) {
            const at = caretRangeFromPoint(text.left + 60, y), node = at?.startContainer; if (node?.nodeType !== 3 || !node.data.trim() || !list.contains(node)) continue;
            const r = box(at); if (r) seen.push([at, r.top, node.parentElement]);
        }
        change();
        const eye = top + (innerHeight - top) * .3;   // (about where one reads)
        for (const [at, was] of [...seen].sort((a, b) => Math.abs(a[1] - eye) - Math.abs(b[1] - eye))) {
            if (at.startContainer.nodeType !== 3 || !at.startContainer.isConnected || !at.startContainer.data.length) continue;
            const now = box(at); if (!now) continue; if (Math.abs(now.top - was) > 1) window.scrollBy({top: now.top - was, behavior: 'instant'}); return;
        }
        // Only an explanation was on the screen: its question takes its place.
        const place = seen[0] && standIn(seen[0][2]); if (place && place !== seen[0][2]) window.scrollBy({top: place.getBoundingClientRect().bottom - top - 160, behavior: 'instant'});
    }
    const items = () => [...document.querySelectorAll('#note-list > .note-item')];
    function paint() {
        const button = $('btn-cover-answers'); if (!button) return;
        button.classList.toggle('active', on); button.setAttribute('aria-pressed', String(on));
        const label = on ? '打開全部答案' : '遮答案'; button.dataset.toolLabel = label; button.setAttribute('aria-label', label);
    }
    function toggle() {
        on = !on; opened.clear(); try {if (on) sessionStorage.setItem(KEY, '1'); else sessionStorage.removeItem(KEY);} catch (_) {}
        savedNoteFocusSession++; paint(); steady(() => items().forEach(on ? cover : uncover)); noteLong.outline();
        const here = items().some(item => covered.has(item));
        showPreviewModeToast(!on ? '答案都打開了' : here ? '答案遮住了，點馬賽克看那一題' : '遮答案已打開（這一則不是整則都是題目，沒有遮）', on ? 3200 : 1200);
    }
    function start() {
        try {on = sessionStorage.getItem(KEY) === '1';} catch (_) {}
        paint(); const list = $('note-list');
        list.addEventListener('mousedown', event => {if (event.target.closest('.note-answer-pill') || event.detail > 1 && justPressed()) event.preventDefault();});   // keys go on turning pages; a quick second click selects nothing
        list.addEventListener('click', event => {
            const pill = event.target.closest('.note-answer-pill'); if (!pill) return; event.preventDefault(); event.stopPropagation();
            if (justPressed()) return;   // a double click opens, it does not open and close
            const [item, all] = find(pill), q = all?.find(q => q.pill === pill); if (!q) return; pressedAt = performance.now(); turn(item, q, !q.open);
        }, true);
    }
    const justPressed = () => performance.now() - pressedAt < 450;
    return {start, toggle, cover, reveal, standIn, justPressed, isOn: () => on, read: (title, root) => {const {s} = flow(root), list = questionsOf(s); return {s, list, yes: isQuestions(title, s, list)};}};
})();

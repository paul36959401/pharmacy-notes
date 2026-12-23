// Formulas copied from Google「AI 模式」and other pages (src/app/99-math.js). Run: node test/harness.mjs test/formula-paste.js
// The HTML is what Google's page really put into the clipboard on 2026-12-23 (styles shortened).
await page.setViewportSize({width: 1280, height: 1000});
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);
const S = 'font-family: Arial, sans-serif, &quot;Noto Color Emoji&quot;; font-size: 16.1px; font-weight: 400; margin: 0px; text-decoration: none; border-bottom: 0px rgb(232, 234, 242);';
const GIF = 'data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw==';
const letters = list => list.map(([t, size, x, y]) => '<text fill="#E6E8F0" style="font-family: STIXTwoMath-Regular; font-size: ' + size + 'px" transform="translate(' + x + ',' + y + ')">' + t + '</text>').join('');
const svg = (inner, extra = '') => '<svg xmlns="http://www.w3.org/2000/svg" aria-hidden="true" direction="ltr" width="1.2364em" height="0.8877em" viewBox="0 -0.67 1.2364 0.8877" style="vertical-align: -0.2177em; overflow: visible; user-select: none;">' + inner + extra + '</svg>';
const picture = tex => '<img aria-hidden="true" data-xpm-latex="' + tex.replace(/&/g, '&amp;').replace(/"/g, '&quot;') + '" draggable="false" role="presentation" src="' + GIF + '" style="' + S + ' width: 43.9px; height: 22px;">';
const mathml = (inner, spoken) => '<div style="' + S + ' user-select: none;"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics>' + inner + '<annotation encoding="text/plain">' + spoken + '</annotation></semantics></math></div>';
const whole = (tex, ml, spoken, drawn) => '<div data-xpm-copy-root="" data-xpm-math-type="block" style="' + S + ' display: inline-block; position: relative;">' + picture(tex) + mathml(ml, spoken) + svg(drawn) + '</div>';
const CSS_ML = '<msub><mi>C</mi><mrow><mi>s</mi><mi>s</mi></mrow></msub>', CSS_DRAWN = letters([['𝐶', 1, 0, 0], ['𝑠', .7, .656, .21], ['𝑠', .7, .9262, .21]]);
const CSS = whole('C_{ss}', CSS_ML, 'cap C 下標 s s 下標結尾', CSS_DRAWN);
const HCO = whole('\\text{HCO}_{3}^{-}', '<msubsup><mtext>HCO</mtext><mn>3</mn><mo>−</mo></msubsup>', 'HCO 下標 3 raised to the exponent 負 end-exponent', letters([['H', 1, 0, 0], ['C', 1, .777, 0], ['O', 1, 1.447, 0], ['−', .7, 2.185, -.38], ['3', .7, 2.185, .2208]]));
const ALPHA = whole('\\alpha ', '<mi>α</mi>', 'alpha', letters([['𝛼', 1, 0, 0]]));
const BIG = whole('C_{ss}=\\frac{R}{CL}=\\frac{R}{k\\cdot V_{d}}', '<mrow>' + CSS_ML + '<mo>=</mo><mfrac><mi>R</mi><mrow><mi>C</mi><mi>L</mi></mrow></mfrac><mo>=</mo><mfrac><mi>R</mi><mrow><mi>k</mi><mo>⋅</mo><msub><mi>V</mi><mi>d</mi></msub></mrow></mfrac></mrow>', 'cap C 下標 s s', CSS_DRAWN + '<line x1="0" x2="1"></line>');
const chunk = (tex, drawn) => '<div data-xpm-math-type="inline" style="' + S + '">' + picture(tex) + svg(drawn) + '</div>';
const LONG = '<span data-xpm-copy-root="" data-xpm-math-type="inline" data-xpm-latex="C(t) = A e^{-\\alpha t} + B e^{-\\beta t}" style="' + S + '">' + chunk('C', letters([['𝐶', 1, 0, 0]])) + chunk('(', letters([['(', 1, 0, 0]])) + chunk('t', letters([['𝑡', 1, 0, 0]])) + chunk(') ', letters([[')', 1, 0, 0]])) + chunk('\\hphantom{}= A e^{-\\alpha t} ', '') + '<span data-xpm-last-chunk="" style="' + S + '">' + chunk('\\hphantom{}+ B e^{-\\beta t}', '') + '</span></span>';
const J = '\u2060';

let n = 0;
const start = async (text = '<div>前後</div>', at = 1) => {const id = 'fp-' + ++n; await page.evaluate(([id, text]) => {if (document.getElementById('noteModal').classList.contains('active')) closeModal(); notesData.unshift({id, title: 't', text, categoryIds: [], createdAt: '2025-01-01T00:00:00Z'}); filterNotes(); openEditModal(id);}, [id, text]); await page.waitForTimeout(300);
    await page.evaluate(at => {const w = document.createTreeWalker(document.getElementById('modal-text'), NodeFilter.SHOW_TEXT), t = w.nextNode(); document.getElementById('modal-text').focus(); if (t) getSelection().collapse(t, Math.min(at, t.data.length)); else getSelection().collapse(document.querySelector('#modal-text div') || document.getElementById('modal-text'), 0);}, at);};
const paste = async (html, plain = '') => {await page.evaluate(([html, plain]) => {const d = new DataTransfer(); if (html) d.setData('text/html', html); d.setData('text/plain', plain); const t = getSelection().anchorNode; (t.nodeType === 1 ? t : t.parentElement).dispatchEvent(new ClipboardEvent('paste', {bubbles: true, cancelable: true, clipboardData: d}));}, [html, plain]); await page.waitForTimeout(250);};
// What is in the note now: formulas as ⟨LaTeX⟩, lines as |
const now = () => page.evaluate(() => {const box = document.createElement('div'); box.innerHTML = serializeEditorContent({prepare: false}); box.querySelectorAll('[data-note-math]').forEach(h => h.replaceWith('⟨' + h.textContent + '⟩')); box.querySelectorAll('br').forEach(b => b.replaceWith('|')); box.querySelectorAll('div,li,p,tr').forEach(b => b.append('|')); return box.textContent.replace(/\|+/g, '|').replace(/^\||\|$/g, '').replace(/[ \u200b]+/g, ' ');});
const errors = () => page.evaluate(() => [...document.querySelectorAll('#modal-text [data-note-math]')].filter(h => !h.shadowRoot || h.shadowRoot.querySelector('.katex-error')).map(h => h.textContent));
const expect = async (name, html, plain, want) => {await start(); await paste(html, plain); await page.waitForTimeout(150); const got = await now(), bad = await errors(); check(got === want && !bad.length, name, JSON.stringify({got, want, bad}));};

/* ---- only the formula was selected: nothing at all arrived before v62 ---- */
await expect('only a formula', CSS + J, 'Csscap C 下標 s s 下標結尾\n𝐶𝑠𝑠\n' + J, '前⟨C_{ss}⟩後');
await expect('only a symbol', ALPHA + J, 'αalpha\n𝛼\n' + J, '前⟨\\alpha⟩後');
await expect('only an ion', HCO + J, 'HCO3−…', '前⟨\\text{HCO}_{3}^{-}⟩後');
await expect('only a big formula', BIG, '…', '前⟨C_{ss}=\\frac{R}{CL}=\\frac{R}{k\\cdot V_{d}}⟩後');
await expect('a long formula in pieces', LONG + J, '…', '前⟨C(t) = A e^{-\\alpha t} + B e^{-\\beta t}⟩後');
await expect('the inside of a formula', CSS.replace(/^<div[^>]*>/, '').replace(/<\/div>$/, ''), '…', '前⟨C_{ss}⟩後');
await expect('some pieces of a long formula: one formula', chunk('C', '') + chunk('(', '') + chunk('t', '') + chunk(')', ''), '…', '前⟨C ( t )⟩後');
await expect('only the drawn letters are left', '<span><div data-xpm-copy-root="">' + svg(CSS_DRAWN) + '</div>' + J + '</span>', '𝐶𝑠𝑠', '前⟨C_{ss}⟩後');
await start(); await paste('<span>約<div data-xpm-copy-root="">' + svg(letters([['𝑅', .7, 0, -.5], ['𝐶', .7, 0, .5]]), '<line></line>') + '</div>倍</span>', '…');
check(await now() === '前約倍後' && /沒有複製完整/.test(await page.textContent('#preview-mode-toast')), 'a fraction of which only drawn letters are left: no wrong text, and the site says so', await now());

/* ---- text with formulas that Google left as they are ---- */
await expect('words and formulas together, not prepared by Google', '<div style="' + S + '"><span>假設腸胃道吸收率 </span><span>' + CSS + J + '</span><span>，通過肝臟後能存活下來的比例只有：</span><br><span>' + BIG + '</span></div><div><span>這就是</span>' + ALPHA + '。</div>', '…',
    '前假設腸胃道吸收率 ⟨C_{ss}⟩，通過肝臟後能存活下來的比例只有：|⟨C_{ss}=\\frac{R}{CL}=\\frac{R}{k\\cdot V_{d}}⟩|這就是⟨\\alpha⟩。後');
/* ---- the way it always worked ---- */
await expect('\\(…\\) from Google', '<div style="' + S + '"><strong style="' + S + '">濃度（\\(C_{ss}\\)）取決於</strong>：<br>\\(\\={C}_{ss}=\\frac{D}{CL\\cdot \\tau }\\)</div>', '濃度（\\(C_{ss}\\)）取決於…', '前濃度（⟨C_{ss}⟩）取決於：|⟨\\={C}_{ss}=\\frac{D}{CL\\cdot \\tau }⟩後');
await expect('KaTeX (Claude)', '<p>清除率 <span class="katex"><span class="katex-mathml"><math xmlns="http://www.w3.org/1998/Math/MathML"><semantics><mrow><mi>C</mi><mi>L</mi></mrow><annotation encoding="application/x-tex">CL</annotation></semantics></math></span><span class="katex-html" aria-hidden="true">CL</span></span></p>', '清除率 CL', '前清除率 ⟨CL⟩後');
await expect('plain text with \\(…\\)', '', '輸注速率 \\(R\\)。', '前輸注速率 ⟨R⟩。後');
await expect('ordinary text is not touched', '<p>一般文字 <b>粗體</b></p>', '一般文字 粗體', '前一般文字 粗體後');

/* ---- into a line that already has words: nothing behind the first formula may get lost (it did, up to v61) ---- */
const LINE = '<p>濃度（\\(C_{ss}\\)）取決於 \\(R\\) 和清除率。</p>', WANT = '濃度（⟨C_{ss}⟩）取決於 ⟨R⟩ 和清除率。';
for (const [name, text, at, want] of [['in the middle of a line', '<div>前後</div>', 1, '前' + WANT + '後'], ['at the end of a line', '<div>前後</div>', 2, '前後' + WANT], ['at the start of a line', '<div>前後</div>', 0, WANT + '前後'], ['on an empty line', '<div><br></div>', 0, WANT],
    ['in an arrow item', '<ul class="note-arrow-list"><li>前後</li></ul>', 1, '前' + WANT + '後'], ['in bold words', '<div><b>前後</b></div>', 1, '前' + WANT + '後']]) {
    await start(text, at); await paste(LINE, '…'); const got = await now(); await page.keyboard.type('X'); await page.waitForTimeout(80); const typed = await now();
    check(got === want && typed === want.replace(WANT, WANT + 'X'), 'text with formulas ' + name + ', typing goes on behind it', JSON.stringify([got, typed]));
}
await start('<div>前後</div>', 1); await paste('', '濃度（\\(C_{ss}\\)）取決於 \\(R\\) 和清除率。'); check(await now() === '前' + WANT + '後', 'the same as plain text', await now());
await start('<div>前後</div>', 1); await page.waitForTimeout(900); await paste(LINE, '…'); await page.waitForTimeout(1000); await page.keyboard.press('Control+z'); await page.waitForTimeout(150); const undone = await now(); await page.keyboard.press('Control+y'); await page.waitForTimeout(150); check(undone === '前後' && await now() === '前' + WANT + '後', 'one Ctrl+Z takes it out, Ctrl+Y puts it back', JSON.stringify([undone, await now()]));
await start('<div>甲 <span data-note-math="inline">CL</span> 乙</div><div>前後</div>', 0); await page.evaluate(() => {const d = document.querySelectorAll('#modal-text > div'), r = document.createRange(); r.selectNodeContents(d[0]); getSelection().removeAllRanges(); getSelection().addRange(r);}); await page.keyboard.press('Control+c'); await page.evaluate(() => {const d = document.querySelectorAll('#modal-text > div'); getSelection().collapse(d[1].firstChild, 1);}); await page.keyboard.press('Control+v'); await page.waitForTimeout(250);
check((await now()).endsWith('|前甲 ⟨CL⟩ 乙後'), 'a formula copied inside the site', await now());

/* ---- into the cells of a table ---- */
const T = '<div class="note-table-block" data-note-table="1"><div class="note-table-scroll"><table><tbody><tr><th>甲</th><th>乙</th></tr><tr><td>一</td><td>二</td></tr><tr><td>三</td><td>四</td></tr></tbody></table></div></div><div><br></div>';
const cells = () => page.evaluate(() => [...document.querySelectorAll('#modal-text td')].map(c => {const d = c.cloneNode(true); d.querySelectorAll('[data-note-math]').forEach(h => h.replaceWith('⟨' + h.textContent + '⟩')); return d.textContent.trim();}));
const TABLE = '<table><tbody><tr><td>碳酸氫根</td><td>\\(\\text{HCO}_{3}^{-}\\)</td></tr><tr><td>' + CSS + '</td><td>⟶</td></tr></tbody></table>';
await start(T); await page.locator('#modal-text td').first().click(); await paste(TABLE, '碳酸氫根\t\\(\\text{HCO}_{3}^{-}\\)\n…\t⟶'); check(JSON.stringify(await cells()) === JSON.stringify(['碳酸氫根', '⟨\\text{HCO}_{3}^{-}⟩', '⟨C_{ss}⟩', '⟶']), 'a table with formulas into the cells of a table', JSON.stringify(await cells()));
await start(T); await page.locator('#modal-text td').first().click(); await paste('', '鈣\t\\(\\text{Ca}^{2+}\\)'); check(JSON.stringify(await cells()) === JSON.stringify(['鈣', '⟨\\text{Ca}^{2+}⟩', '三', '四']), 'text with tabs and formulas into the cells', JSON.stringify(await cells()));
await start(T); await page.locator('#modal-text td').first().click(); await page.keyboard.press('End'); await paste(CSS + J, '…'); check((await cells())[0] === '一⟨C_{ss}⟩', 'a formula into the text of a cell', JSON.stringify(await cells()));

/* ---- real Ctrl+C / Ctrl+V, without any help from the page (the formula cannot be selected there: user-select) ---- */
const other = await page.context().newPage(); await other.goto('http://localhost:8766/pharmacy-notes/signin.html');
await other.evaluate(html => {document.body.innerHTML = '<div id="a">前文（' + html + '）後文</div>'; document.querySelectorAll('svg,[data-xpm-copy-root] > div').forEach(e => {e.style.userSelect = 'none';});}, CSS + J);
await other.evaluate(() => {const r = document.createRange(); r.selectNodeContents(document.getElementById('a')); getSelection().removeAllRanges(); getSelection().addRange(r);}); await other.keyboard.press('Control+c'); await other.close();
await start(); await page.keyboard.press('Control+v'); await page.waitForTimeout(300); check(await now() === '前前文（⟨C_{ss}⟩）後文後', 'copied by the browser itself: the invisible picture is enough', await now());

/* ---- MathML without LaTeX: must look exactly like Google's own LaTeX ---- */
const REAL = [['CL', '<mrow><mi>C</mi><mi>L</mi></mrow>'], ['t_{1/2}', '<msub><mi>t</mi><mrow><mn>1</mn><mo>/</mo><mn>2</mn></mrow></msub>'], ['\\bar{C}_{ss}=\\frac{D}{CL\\cdot \\tau }', '<mrow><msub><mover accent="true"><mi>C</mi><mo>\u0304</mo></mover><mrow><mi>s</mi><mi>s</mi></mrow></msub><mo>=</mo><mfrac><mi>D</mi><mrow><mi>C</mi><mi>L</mi><mo>⋅</mo><mi>τ</mi></mrow></mfrac></mrow>'],
    ['C_{ss,\\max }=\\frac{D/V_{d}}{1-e^{-k\\tau }},\\qquad C_{ss,\\min }=\\frac{(D/V_{d})e^{-k\\tau }}{1-e^{-k\\tau }}', '<mrow><msub><mi>C</mi><mrow><mi>s</mi><mi>s</mi><mo>,</mo><mi movablelimits="true">max</mi></mrow></msub><mo>=</mo><mfrac><mrow><mi>D</mi><mo>/</mo><msub><mi>V</mi><mi>d</mi></msub></mrow><mrow><mn>1</mn><mo>−</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>k</mi><mi>τ</mi></mrow></msup></mrow></mfrac><mo>,</mo><mspace width="2em"></mspace><msub><mi>C</mi><mrow><mi>s</mi><mi>s</mi><mo>,</mo><mi movablelimits="true">min</mi></mrow></msub><mo>=</mo><mfrac><mrow><mo>(</mo><mi>D</mi><mo>/</mo><msub><mi>V</mi><mi>d</mi></msub><mo>)</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>k</mi><mi>τ</mi></mrow></msup></mrow><mrow><mn>1</mn><mo>−</mo><msup><mi>e</mi><mrow><mo>−</mo><mi>k</mi><mi>τ</mi></mrow></msup></mrow></mfrac></mrow>'],
    ['t_{1/2}=\\frac{\\ln 2}{k}\\approx \\frac{0.693}{k}', '<mrow><msub><mi>t</mi><mrow><mn>1</mn><mo>/</mo><mn>2</mn></mrow></msub><mo>=</mo><mfrac><mrow><mi>ln</mi><mn>2</mn></mrow><mi>k</mi></mfrac><mo>≈</mo><mfrac><mn>0.693</mn><mi>k</mi></mfrac></mrow>'], ['\\text{HCO}_{3}^{-}', '<msubsup><mtext>HCO</mtext><mn>3</mn><mo>−</mo></msubsup>'], ['\\text{Ca}^{2+}', '<msup><mtext>Ca</mtext><mrow><mn>2</mn><mo>+</mo></mrow></msup>'], ['\\beta ', '<mi>β</mi>'],
    ['\\sqrt{x^{2}+1}', '<msqrt><msup><mi>x</mi><mn>2</mn></msup><mo>+</mo><mn>1</mn></msqrt>'], ['\\sqrt[3]{x}', '<mroot><mi>x</mi><mn>3</mn></mroot>'], ['\\sum _{i=1}^{n}x_{i}', '<mrow><munderover><mo>∑</mo><mrow><mi>i</mi><mo>=</mo><mn>1</mn></mrow><mi>n</mi></munderover><msub><mi>x</mi><mi>i</mi></msub></mrow>'], ['\\text{A}\\rightleftharpoons \\text{B}', '<mrow><mtext>A</mtext><mo>⇌</mo><mtext>B</mtext></mrow>'], ['95\\%', '<mrow><mn>95</mn><mo>%</mo></mrow>'], ['\\left.\\right.x\\le 5', null],
    ['{}^{14}C', '<mmultiscripts><mi>C</mi><mprescripts></mprescripts><none></none><mn>14</mn></mmultiscripts>'], ['\\begin{matrix}a & b \\\\ c & d\\end{matrix}', '<mtable><mtr><mtd><mi>a</mi></mtd><mtd><mi>b</mi></mtd></mtr><mtr><mtd><mi>c</mi></mtd><mtd><mi>d</mi></mtd></mtr></mtable>']].filter(r => r[1]);
const wrong = await page.evaluate(async list => {await noteMath.load(); const draw = tex => katex.renderToString(tex, {displayMode: true, strict: 'ignore', output: 'html', throwOnError: true}); const bad = [];
    for (const [tex, inner] of list) {const math = new DOMParser().parseFromString('<math><semantics>' + inner + '<annotation encoding="text/plain">x</annotation></semantics></math>', 'text/html').querySelector('math'), made = noteMath.texFromMathml(math); try {if (draw(made) !== draw(tex)) bad.push([tex, made]);} catch (e) {bad.push([tex, made, e.message]);}} return bad;}, REAL);
check(!wrong.length, 'MathML alone gives the same formula (' + REAL.length + ' of them)', JSON.stringify(wrong, null, 1));
await expect('MathML from another page', '<p>面積 <math><mi>π</mi><msup><mi>r</mi><mn>2</mn></msup></math></p>', '面積', '前面積 ⟨\\pi r^{2}⟩後');

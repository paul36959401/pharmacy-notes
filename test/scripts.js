// 任意文字的上標／下標 in the 小鍵盤 (v61). Run: node test/harness.mjs test/scripts.js   (SHOTS=/tmp/x keeps screenshots)
const shots = process.env.SHOTS, shot = async name => {if (shots) await page.screenshot({path: shots + '/sc-' + name + '.png'});};
await page.setViewportSize({width: 1200, height: 900});
const K = '#note-floating-keyboard', SUP = K + ' [data-nk-script="superscript"]', SUB = K + ' [data-nk-script="subscript"]'; let made = 0;
const edit = async html => {await page.evaluate(([id, html]) => {if (document.getElementById('noteModal').classList.contains('active')) closeModal(); notesData.unshift({id, title: '標題', text: html, categoryIds: [], createdAt: new Date().toISOString()}); filterNotes(); openEditModal(id);}, ['sc-' + ++made, html]); await page.waitForTimeout(250);};
const keys = async () => {if (await page.isHidden(K)) await page.click('#note-keyboard-toggle'); await page.click(K + ' [data-nk-group="script"]');};
// characters from..to of the note's text (zero-width ones not counted)
const select = (from, to = from) => page.evaluate(([from, to]) => {const e = document.getElementById('modal-text'), w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), r = document.createRange(); e.focus(); let n, t = 0, a = null, b = null; while ((n = w.nextNode())) for (let i = 0; i <= n.data.length; i++) {if (t === from && !a && (i < n.data.length || from === to || !w.nextNode() || (w.previousNode(), false))) a = [n, i]; if (t === to) {b ??= [n, i];} if (i < n.data.length && n.data[i] !== '\u200B') t++;} r.setStart(...a); r.setEnd(...b); const s = getSelection(); s.removeAllRanges(); s.addRange(r);}, [from, to]).then(() => page.waitForTimeout(60));
const html = () => page.evaluate(() => document.getElementById('modal-text').innerHTML.replace(/\u200B/g, '')), on = s => page.getAttribute(s, 'aria-pressed').then(v => v === 'true');
const saved = () => page.evaluate(() => cleanEditorHtml ? cleanEditorHtml() : '').catch(() => '');
const type = t => page.keyboard.type(t), is = async (want, name) => {const got = await html(); check(got === want, name, got);};

/* ---------- selected words ---------- */
await edit('<div>Css=R0/CL</div>'); await keys(); await shot('page');
check((await page.$$eval(K + ' [data-nk-script]', b => b.map(x => x.textContent))).join() === 'x字上標,x字下標' && await page.locator(K + ' [data-nk-text="²⁺"]').count() === 1 && await page.locator(K + ' [data-nk-text="⁰"]').count() === 1, 'two keys for any text, all ready-made ones are still there');
await select(1, 3); await page.click(SUB); await is('<div>C<sub>ss</sub>=R0/CL</div>', 'selected words → 下標');
await type('X'); await is('<div>C<sub>ss</sub>X=R0/CL</div>', 'the next letter does not replace them and is normal'); await page.keyboard.press('Backspace');
await is('<div>C<sub>ss</sub>=R0/CL</div>', 'Backspace takes that letter');
await select(5, 6); await page.click(SUB); await page.click(SUB); await is('<div>C<sub>ss</sub>=R0/CL</div>', 'the same key again = back to normal');
check(await page.evaluate(() => getSelection().toString()) === '0', '… and the words are selected again'); await page.click(SUP); await is('<div>C<sub>ss</sub>=R<sup>0</sup>/CL</div>', '… so the other key can be used');
await select(5, 6); await page.click(SUB); await is('<div>C<sub>ss</sub>=R<sub>0</sub>/CL</div>', '上標 → 下標 directly');
await page.keyboard.press('Control+z'); await is('<div>C<sub>ss</sub>=R<sup>0</sup>/CL</div>', 'Ctrl+Z: one step');
await edit('<div>ke 藥物清除率 t</div>'); await keys(); await select(3, 9); await page.click(SUP); await is('<div>ke <sup>藥物清除率</sup> t</div>', 'Chinese words; the space after them stays normal');
await edit('<div>A<b>b<span style="color: red;">c</span></b>d</div><div>next</div>'); await keys(); await select(1, 4); await page.click(SUB); check(/^<div>A<sub><b>b<span style="color: ?red;">c<\/span><\/b>d<\/sub><\/div><div>next<\/div>$/.test(await html()), 'bold and colour stay', await html());

/* ---------- end of a line: the old trouble ---------- */
await edit('<div>Css</div>'); await keys(); await select(1, 3); await page.click(SUB); await type(' = R0'); await is('<div>C<sub>ss</sub> = R0</div>', 'at the end of a line: goes on in normal size');
await edit('<div>x<sup>2</sup></div>'); await select(2); await type('+1'); await is('<div>x<sup>2</sup>+1</div>', 'also behind one from before (keyboard closed)');
await edit('<div>x<sup>2</sup></div>'); await select(2); await page.keyboard.press('Enter'); await type('y'); await is('<div>x<sup>2</sup></div><div>y</div>', 'Enter: the new line is normal');
await edit('<div>10<sup>12</sup></div>'); await select(3); await type('5'); await is('<div>10<sup>152</sup></div>', 'inside one: what is typed belongs to it');
const cdp = await page.context().newCDPSession(page), compose = async key => {
    if (key) await cdp.send('Input.dispatchKeyEvent', {type: 'rawKeyDown', windowsVirtualKeyCode: 229, key: 'Process', code: 'KeyC'});
    await cdp.send('Input.imeSetComposition', {text: 'ㄏㄠ', selectionStart: 2, selectionEnd: 2}); await page.waitForTimeout(40); await cdp.send('Input.imeSetComposition', {text: 'ㄏㄠˇ', selectionStart: 3, selectionEnd: 3}); await cdp.send('Input.insertText', {text: '好'}); await page.waitForTimeout(80);};
await edit('<div>x<sup>2</sup></div>'); await select(2); await compose(true); await compose(true); await is('<div>x<sup>2</sup>好好</div>', '注音 behind one (Windows): normal size');
await edit('<div>x<sup>2</sup>y</div>'); await select(2); await compose(false); await compose(false); await is('<div>x<sup>2</sup>好好y</div>', '注音 behind one (iPhone, no key event first): normal size');
await edit('<div>x<sup>2</sup></div>'); await select(2); await cdp.send('Input.insertText', {text: '。'}); await page.waitForTimeout(50); await is('<div>x<sup>2</sup>。</div>', 'text that comes without a key (suggestions, dictation): normal size');
await edit('<div>x</div>'); await keys(); await select(1); await page.click(SUP); await compose(true); await page.click(SUP); await compose(true); await is('<div>x<sup>好</sup>好</div>', '注音 while 上標 is on: raised; switched off: normal');

/* ---------- nothing selected: write raised / lowered ---------- */
await edit('<div>V</div>'); await keys(); await select(1); await page.click(SUB); check(await on(SUB) && !(await on(SUP)), 'the key shows that it is on'); await type('max'); await page.click(SUB); check(!(await on(SUB)), 'off'); await type(' = 5'); await is('<div>V<sub>max</sub> = 5</div>', 'V, 下標, max, 下標, = 5');
await edit('<div>SO</div>'); await keys(); await select(2); await page.click(SUB); await type('4'); await page.click(SUP); await type('2-'); await page.click(SUP); await type(' 離子'); await is('<div>SO<sub>4</sub><sup>2-</sup> 離子</div>', 'SO 下標 4 上標 2- 上標');
await edit('<div>e</div>'); await keys(); await select(1); await page.click(SUP); await page.click(K + ' [data-nk-group="math"]'); await page.click(K + ' [data-nk-text="−"]'); await page.click(K + ' [data-nk-mode="english"]'); await page.click(K + ' [data-nk-letter="k"]'); await page.click(K + ' [data-nk-letter="t"]'); await keys(); check(await on(SUP), 'symbols and letters of the 小鍵盤 are raised too, the key is still on'); await page.click(SUP); await type(')'); await is('<div>e<sup>−kt</sup>)</div>', 'e 上標 −kt');
await edit('<div>a</div>'); await keys(); await select(1); await page.click(SUP); await type('n'); await page.keyboard.press('Enter'); await type('b'); await is('<div>a<sup>n</sup></div><div>b</div>', 'a new line ends it'); await page.waitForTimeout(60); check(!(await on(SUP)), '… and the key is off');
await edit('<div>a</div>'); await keys(); await select(1); await page.click(SUP); await type('n'); await page.keyboard.press('Backspace'); await type('m'); await is('<div>a<sup>m</sup></div>', 'wrong letter, Backspace, right letter: still raised');
await edit('<div>ab</div>'); await keys(); await select(1); await page.click(SUP); await page.click(SUP); await type('z'); await is('<div>azb</div>', 'on and off without typing leaves nothing');
await edit('<div>ab</div>'); await keys(); await select(1); await page.click(SUP); await select(2); await page.waitForTimeout(60); check(!/<sup>/.test(await page.evaluate(() => document.getElementById('modal-text').innerHTML)), 'clicked somewhere else: nothing left behind');
await edit('<div>x<sup>2</sup>y</div>'); await select(2); await page.keyboard.press('Backspace'); await type('3'); await is('<div>x3y</div>', 'the last raised letter deleted: what is typed next is normal');
await edit('<div>x2+y</div>'); await keys(); await select(1, 2); await page.click(SUP); await page.keyboard.press('Backspace'); await is('<div>x+y</div>', 'one Backspace right behind it deletes the raised letter');
await edit('<div>C<sub>ss</sub></div>'); await keys(); await select(2); check(await on(SUB), 'caret inside one: the key shows it'); await page.click(SUB); await is('<div>Css</div>', '… and takes the whole piece back');
await edit('<div>C<sub>s</sub></div>'); await keys(); await select(2); await page.click(SUB); await type('s'); await page.click(SUB); await type('x'); await is('<div>C<sub>ss</sub>x</div>', 'behind one, 下標: goes on lowered in the same piece');

await edit('<div>C<sub>ss</sub>x</div>'); await keys(); await select(3); await type('=5'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft'); await type('i'); await is('<div>C<sub>sis</sub>=5x</div>', 'arrow keys need no extra press at the edge');
await edit('<div>C<sub>ss</sub></div>'); await keys(); await select(3); await type('=5'); await select(2); for (let i = 0; i < 2; i++) await page.keyboard.press('ArrowRight'); await type('i'); await is('<div>C<sub>ss</sub>=i5</div>', '… also to the right');
/* random keys: no letter is ever lost, doubled or moved, and each has the height that was asked for */
let seed = 7; const rnd = n => (seed = seed * 48271 % 2147483647) % n; const wrong = []; let presses = 0;
for (let run = 0; run < 12; run++) {
    await edit('<div>起</div>'); await keys(); await select(1); let state = '', model = [['起', '']];   // [letter, sup | sub | '']
    for (let i = 0; i < 90; i++, presses++) {
        const k = rnd(20);
        if (k < 3) {const s = k === 0 ? 'sup' : 'sub'; await page.click(s === 'sup' ? SUP : SUB); state = state === s ? '' : s;}
        else if (k < 5 && model.length > 1 && model.at(-1)[0] !== '\n') {await page.keyboard.press('Backspace'); model.pop();}
        else if (k === 5) {await page.keyboard.press('Enter'); model.push(['\n', '']); state = '';}
        else if (k === 6) {await page.click(K + ' [data-nk-text="⁺"]'); model.push(['⁺', state]);}
        else {const c = 'abcdefghij0123456789+=/'[rnd(23)]; await type(c); model.push([c, state]);}
    }
    const got = await page.evaluate(() => {const out = []; [...document.getElementById('modal-text').children].forEach((line, i) => {if (i) out.push(['\n', '']); const w = document.createTreeWalker(line, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) for (const c of n.data) if (c !== '\u200B') out.push([c, (up => (up?.parentElement.closest('sup, sub') ? 'NESTED ' : '') + (up?.localName || ''))(n.parentElement.closest('sup, sub'))]);}); return out;});
    if (JSON.stringify(got) !== JSON.stringify(model)) wrong.push([run, got.map(x => x.join(':')).join(' '), model.map(x => x.join(':')).join(' ')]);
}
check(!wrong.length, presses + ' random keys: every letter is there, at the right height', JSON.stringify(wrong[0]));

/* ---------- the rest of the editor ---------- */
await edit('<div>甲</div><div class="note-table-block"><table><tbody><tr><td>a1</td><td>b1</td></tr><tr><td>c1</td><td>d1</td></tr></tbody></table></div><div>乙</div>'); await keys();
await page.evaluate(() => {const w = document.querySelector('#modal-text .note-table-block'), c = w.querySelectorAll('td'); setTableActiveCell(c[0]); selectTableCellRange(w, c[0], c[1]);}); await page.click(SUB);
const cells = await page.$$eval('#modal-text td', t => t.map(x => x.innerHTML.replace(/\u200B/g, ''))); check(cells.join('|') === '<sub>a1</sub>|<sub>b1</sub>|c1|d1', 'several table cells', cells.join('|'));
await edit('<div>10<sup>3</sup> 倍</div>'); await select(0, 5); await page.evaluate(() => {rememberEditorSelection(); clearFormatting();}); await is('<div>103 倍</div>', '清除格式 takes it off');
await edit('<div>Css 穩定</div><div>後面</div>'); await keys(); await select(1, 3); await page.click(SUB); await type('！'); const id = 'sc-' + made; await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(900);
const text = await page.evaluate(id => notesData.find(n => n.id === id).text, id); check(text.replace(/<br>/g, '') === '<div>C<sub>ss</sub>！ 穩定</div><div>後面</div>' && !/\u200B/.test(text), 'saved without anything invisible', text);
await page.fill('#search-input', 'Css'); await page.keyboard.press('Enter'); await page.waitForTimeout(500); check(await page.evaluate(id => !!document.querySelector('.note-item[data-id="' + id + '"]'), id), 'searching for Css finds it'); await page.fill('#search-input', ''); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
const tall = await page.evaluate(() => {const box = document.createElement('div'); box.className = 'note-text'; box.style.width = '600px'; box.innerHTML = '<div>一般的一行</div><div>C<sub>ss</sub> = e<sup>−kt</sup> 一行</div>'; document.querySelector('#note-list').append(box); const h = [...box.children].map(x => x.getBoundingClientRect().height); box.remove(); return h;});
check(Math.abs(tall[0] - tall[1]) < 1.1, 'a line with 上下標 is as high as the others', tall.join());
await edit('<div>a</div>'); await keys(); await page.click('#note-title-input'); await page.click(SUP); check(await page.inputValue('#note-title-input') === '標題' && /標題不能改上下標/.test(await page.textContent('#nk-status')), 'title: says that it only takes the ready-made ones');
await page.context().grantPermissions(['clipboard-read', 'clipboard-write']); await edit('<div>C<sub>ss</sub> x</div><div>z</div>'); await select(0, 4); await page.keyboard.press('Control+c'); await select(6); await page.keyboard.press('Control+v'); await page.waitForTimeout(400); check((await html()).split('</sub>').length === 3, 'copy and paste keep it', await html());

/* ---------- keys that were cut off on his computer (wider fonts): 「x…」 ---------- */
await edit('<div>a</div>'); await page.addStyleTag({content: K + ' .nk-script {letter-spacing: 7px;}'}); await keys(); await shot('wide');
const wide = await page.$$eval(K + ' .nk-script', k => k.map(x => ({t: x.dataset.nkText, cut: x.scrollWidth > x.clientWidth, base: !!x.querySelector('.nk-base'), px: parseFloat(getComputedStyle(x).fontSize)})));
check(wide.every(k => !k.cut), 'wide fonts: no key ends in …', JSON.stringify(wide.filter(k => k.cut)));

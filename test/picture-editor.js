// 圖片編輯 (v68: one row, right-click bar, line, crop, remembered sizes), 看大圖 (標記, 上一張／下一張) and words on pictures in the search. Run: node test/harness.mjs test/picture-editor.js
const SHOTS = process.env.SHOTS, shot = async name => {if (SHOTS) await page.screenshot({path: SHOTS + '/' + name + '.png'});};
await page.setViewportSize({width: 1000, height: 900});
const picture = (w, h, text, back = '#ffffff') => page.evaluate(([w, h, text, back]) => {const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = back; x.fillRect(0, 0, w, h); x.fillStyle = '#123'; x.font = Math.round(h / 12) + 'px sans-serif'; x.fillText(text, w * .06, h * .2); return c.toDataURL('image/png');}, [w, h, text, back]);
const A = await picture(900, 560, 'one'), B = await picture(1800, 1120, 'two', '#eef4ff'), C = await picture(300, 200, 'three', '#fff7e0'), D = await picture(500, 300, 'hidden', '#ffeeee');
const img = src => '<img class="inline-note-image image-size-md" data-inline-image="1" src="' + src + '">', filler = n => Array.from({length: n}, (_, i) => '<div>第 ' + (i + 1) + ' 行，一些文字讓筆記變長</div>').join('');
await page.evaluate(async ([html]) => {await notePersistence.flush(); await new Promise(r => setTimeout(r, 1500)); notesData.unshift({id: 'pic', title: '圖片筆記', text: html, categoryIds: [], createdAt: '2025-01-01T00:00:00Z', updatedAt: '2025-01-01T00:00:00Z'}); filterNotes(); autoSave(50); noteBrowse.reveal?.('pic');},
    [filler(40) + '<div>' + img(A) + '</div>' + filler(12) + '<div>' + img(B) + '</div><div>' + img(C) + '</div><details><summary>看答案</summary><div>' + img(D) + '</div></details>' + filler(30)]);
await page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success' && /note-local-asset/.test(notesData.find(n => n.id === 'pic').text), null, {timeout: 60000}).catch(() => {});
await page.waitForTimeout(800);
const M = '#noteImageEditModal ', tool = name => page.click(M + '.studio-tools [data-studio-tool="' + name + '"]');
const colour = value => page.click(M + '.studio-colours [data-studio-color="' + value + '"]');
const pressed = () => page.evaluate(() => document.querySelector('.studio-tools [aria-pressed="true"]')?.dataset.studioTool || '');
const marks = () => page.evaluate(() => (noteImageEditor.exportDraft()?.doc.objects || []).filter(o => o.type !== 'image').map(o => ({type: o.type, color: o.color, fill: o.fill, stroke: o.stroke, font: o.font, text: o.text, points: o.points, w: Math.round(o.w), h: Math.round(o.h)})));
const crop = () => page.evaluate(() => {const c = noteImageEditor.exportDraft().doc.crop; return [c.x, c.y, c.w, c.h].map(Math.round);});
const art = () => page.locator('#studio-artboard').boundingBox();
const drag = async (x1, y1, x2, y2, {wobble = 0, key = ''} = {}) => {const a = await art(), at = (x, y) => [a.x + x * a.width, a.y + y * a.height]; await page.mouse.move(...at(x1, y1)); if (key) await page.keyboard.down(key); await page.mouse.down(); for (let i = 1; i <= 10; i++) {const [x, y] = at(x1 + (x2 - x1) * i / 10, y1 + (y2 - y1) * i / 10); await page.mouse.move(x, y + (i < 10 ? Math.sin(i) * wobble : 0));} await page.mouse.up(); if (key) await page.keyboard.up(key); await page.waitForTimeout(60);};
const ready = () => page.waitForFunction(() => noteImageEditor.isOpen() && !document.querySelector('.studio-tools [data-studio-tool="rect"]').disabled, null, {timeout: 20000}).then(() => page.waitForTimeout(250));
const editNote = async () => {await page.evaluate(() => openEditModal('pic')); await page.waitForFunction(() => document.getElementById('noteModal').classList.contains('active')); await page.waitForTimeout(400);};
const studio = async n => {await page.evaluate(n => {void noteImageEditor.open({image: document.querySelectorAll('#modal-text img')[n]});}, n); await ready();};
const leave = async () => {await page.evaluate(() => noteImageEditor.close(true)); await page.waitForTimeout(150);};

/* ---------- the row ---------- */
await editNote(); await studio(0);
for (const width of [928, 960, 1000, 1280, 1920]) {
    await page.setViewportSize({width, height: 900}); await page.waitForTimeout(120);
    const row = await page.evaluate(() => {const bar = document.querySelector('.studio-bar'), box = bar.getBoundingClientRect(), all = [...bar.querySelectorAll('button,input')].filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect()), v = document.getElementById('studio-viewport').getBoundingClientRect(), d = document.querySelector('.studio-dialog').getBoundingClientRect(); return {height: Math.round(box.height), inside: all.every(r => r.left >= box.left && r.right <= box.right + .5 && r.top >= box.top && r.bottom <= box.bottom), picture: Math.round(v.height / d.height * 100), count: all.length, done: Math.round(box.right - document.querySelector('.studio-bar .studio-primary').getBoundingClientRect().right), apart: all.every((r, i) => !i || r.left >= all[i - 1].right - 1), wide: document.querySelector('.studio-bar .studio-primary').offsetWidth};});
    check(row.height <= 48 && row.inside && row.picture >= 93 && row.apart && row.done <= 12 && row.wide >= 55, width + ' wide: one row on top, the picture gets the rest', JSON.stringify(row));
}
await page.setViewportSize({width: 1000, height: 900}); await page.waitForTimeout(150);
check(await page.evaluate(() => [...document.querySelectorAll('.studio-bar button')].every(b => b.dataset.toolLabel || b.dataset.studioColor || b.textContent.trim())), 'every button in the row has a name');
await page.hover(M + '.studio-tools [data-studio-tool="line"]'); await page.waitForTimeout(150);
check(await page.evaluate(() => {const t = document.getElementById('note-toolbar-tooltip'), r = t.getBoundingClientRect(); return !t.hidden && /直線/.test(t.textContent) && Number(getComputedStyle(t).zIndex) > 9000 && r.width > 0;}), 'the name of a tool shows above the window');

/* ---------- line ---------- */
await tool('line'); await drag(.2, .5, .5, .51, {wobble: 4}); let m = await marks();
check(m.length === 1 && m[0].type === 'line' && m[0].points[0].y === m[0].points[1].y && m[0].h === 1, '直線: nearly level is made level', JSON.stringify(m));
await drag(.2, .6, .5, .61, {key: 'Control'}); m = await marks(); check(m[1].points[0].y !== m[1].points[1].y, '… not with Ctrl', JSON.stringify(m[1]));
await drag(.2, .65, .5, .85); m = await marks(); check(m[2].points[1].y - m[2].points[0].y > 80, 'a slanting line stays slanting', JSON.stringify(m[2]));
check(await pressed() === 'line', 'the tool stays for the next line');

/* ---------- colours ---------- */
await tool('rect'); await drag(.05, .05, .2, .15); await colour('#2563eb'); await drag(.3, .05, .45, .15); m = await marks();
check(m[3].color === '#ef4444' && m[4].color === '#2563eb', 'choosing the next colour does not change the box drawn before', JSON.stringify(m.slice(3)));
await tool('highlight'); await drag(.55, .05, .8, .15); m = await marks(); check(m[5].fill === '#facc15' && m[5].color === '#facc15', '螢光筆 has its own colour: yellow at first, not the blue of the box', JSON.stringify(m[5]));
await colour('#22c55e'); await drag(.55, .2, .8, .3); await tool('rect'); await drag(.05, .2, .2, .3); m = await marks();
check(m[6].fill === '#22c55e' && m[7].color === '#2563eb', '… and keeps it apart from the others', JSON.stringify(m.slice(6)));
await tool('select'); {const a = await art(); await page.mouse.click(a.x + a.width * .7, a.y + a.height * .1);} await colour('#8b5cf6'); await page.waitForTimeout(80); m = await marks(); check(m[5].fill === '#8b5cf6' && await page.evaluate(() => /#8b5cf6/.test(document.querySelector('#studio-scene').innerHTML)), 'a finished highlight can be recoloured', JSON.stringify(m[5]));

/* ---------- right click ---------- */
await page.keyboard.press('Escape'); await tool('pen');
const rightClick = async (x, y) => {const a = await art(); await page.mouse.click(a.x + a.width * x, a.y + a.height * y, {button: 'right'}); await page.waitForTimeout(80);};
const menu = () => page.evaluate(() => {const n = document.getElementById('studio-menu'), r = n.getBoundingClientRect(); return n.hidden ? null : {left: r.left, top: r.top, right: r.right, bottom: r.bottom, height: Math.round(r.height), width: Math.round(r.width)};});
await rightClick(.5, .5); let bar = await menu(); check(bar && bar.height <= 80 && bar.width <= 300, 'right click: the small bar beside the mouse', JSON.stringify(bar)); await shot('menu');
await page.click('#studio-menu [data-studio-tool="line"]'); await page.click('#studio-menu [data-studio-color="#22c55e"]'); check(await pressed() === 'line' && await menu(), 'tool and colour are chosen in it, it stays open for both');
{const before = (await marks()).length; await drag(.1, .92, .3, .92); m = await marks(); check(!await menu() && m.length === before + 1 && m.at(-1).type === 'line' && m.at(-1).color === '#22c55e', 'the next drag closes it and draws at once', JSON.stringify(m.at(-1)));}
await rightClick(.125, .05); bar = await menu(); {const a = await art(), box = {left: a.x + a.width * .05, right: a.x + a.width * .2, top: a.y + a.height * .05, bottom: a.y + a.height * .15}; check(bar && (bar.top >= box.bottom || bar.bottom <= box.top || bar.left >= box.right || bar.right <= box.left), 'on a mark: it stands beside the mark, not on it', JSON.stringify([bar, box]));}
await page.click('#studio-menu [data-studio-color="#111827"]'); m = await marks(); check(m[3].color === '#111827', '… and works on that mark', JSON.stringify(m[3]));
{const n = m.length; await page.click('#studio-menu [data-studio-action="delete"]'); m = await marks(); check(m.length === n - 1 && !await menu() && await pressed() === 'line', '… 刪除, too; the tool stays the same');}
await rightClick(.5, .5); await rightClick(.52, .52); check(!await menu(), 'a second right click closes it');
check(await page.evaluate(() => {const send = shift => {const e = new MouseEvent('contextmenu', {bubbles: true, cancelable: true, shiftKey: shift, button: 2, clientX: 500, clientY: 400}); document.getElementById('studio-viewport').dispatchEvent(e); return e.defaultPrevented;}; const a = send(true), b = send(false); return !a && b;}), 'Shift+right click = the menu of the browser');
await page.keyboard.press('Escape'); check(!await menu() && await pressed() === 'line', 'Esc closes only the bar first');

/* ---------- text and sizes ---------- */
await tool('text'); {const a = await art(); await page.mouse.click(a.x + a.width * .55, a.y + a.height * .6); await page.waitForTimeout(100); await page.keyboard.type('自己打的藥名 Zyxomab'); await page.mouse.click(a.x + a.width * .9, a.y + a.height * .95);} await page.waitForTimeout(80);
m = await marks(); const typed = m.find(o => o.type === 'text'), size0 = typed.font; check(typed.text === '自己打的藥名 Zyxomab' && await pressed() === 'select', 'text typed onto the picture');
{const a = await art(); await page.mouse.click(a.x + a.width * .58, a.y + a.height * .62); await page.waitForTimeout(80);} check(await page.isVisible('#studio-text-size') && !await page.isVisible('#studio-stroke'), 'a text is selected: ＋ − change the letters');
for (let i = 0; i < 3; i++) await page.click(M + '.studio-bar [data-studio-action="size-up"]'); m = await marks(); const bigger = m.find(o => o.type === 'text').font; check(bigger > size0, '＋ makes them larger', size0 + ' → ' + bigger);
await tool('rect'); for (let i = 0; i < 4; i++) await page.click(M + '.studio-bar [data-studio-action="size-up"]'); const thick = await page.evaluate(() => Number(document.getElementById('studio-stroke').value));
await shot('editor');

/* ---------- 側鍵 = 完成 ---------- */
await page.evaluate(() => {for (const type of ['mousedown', 'mouseup', 'auxclick']) document.getElementById('studio-viewport').dispatchEvent(new MouseEvent(type, {button: 4, bubbles: true, cancelable: true}));});
await page.waitForFunction(() => !noteImageEditor.isOpen(), null, {timeout: 8000}).catch(() => {});
check(await page.evaluate(() => !noteImageEditor.isOpen() && document.getElementById('noteModal').classList.contains('active') && !!document.querySelector('#modal-text img[data-note-image-edit]')), 'the front side button = 完成, back in the note');
await studio(1);   // twice as large a picture
{const now = await page.evaluate(() => [Number(document.getElementById('studio-stroke').value), 0]); await tool('text'); now[1] = await page.evaluate(() => Number(document.getElementById('studio-text-size').value)); check(Math.abs(now[0] - thick * 2) <= 1 && Math.abs(now[1] - bigger * 2) <= 2, 'the next picture (twice as large): sizes are remembered, in proportion', JSON.stringify([thick, bigger, now]));}
await tool('highlight'); check(await page.evaluate(() => document.querySelector('.studio-colours [data-studio-color="#8b5cf6"]').getAttribute('aria-pressed')) === 'true', '… and so is the colour of 螢光筆');
await leave(); await studio(2); check(await page.evaluate(() => {const r = document.getElementById('studio-artboard').getBoundingClientRect(); return r.width > 700;}), 'a small picture is shown larger', JSON.stringify(await art()));

/* ---------- crop ---------- */
await tool('crop'); check(await page.isVisible('#studio-crop-bar') && (await page.locator('#studio-selection [data-side]').count()) === 8, '裁切: a frame with handles, 完成裁切 in sight');
const side = async (name, dx, dy) => {const r = await page.locator('#studio-selection [data-side="' + name + '"]').boundingBox(), x = r.x + r.width / 2, y = r.y + r.height / 2, a = await art(); await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx * a.width / 2, y + dy * a.height / 2); await page.mouse.move(x + dx * a.width, y + dy * a.height); await page.mouse.up(); await page.waitForTimeout(60);};
await side('e', -.2, 0); await side('s', 0, -.25); let c = await crop(); check(Math.abs(c[2] - 240) < 4 && Math.abs(c[3] - 150) < 4 && c[0] === 0 && c[1] === 0, 'the sides can be pulled', JSON.stringify(c)); await shot('crop');
await side('nw', .1, .1); c = await crop(); check(Math.abs(c[0] - 30) < 4 && Math.abs(c[1] - 20) < 4 && Math.abs(c[0] + c[2] - 240) < 4, 'and the corners', JSON.stringify(c));
{const before = c; await drag(.4, .4, .5, .5); c = await crop(); check(Math.abs(c[0] - before[0] - 30) < 4 && Math.abs(c[2] - before[2]) < 2, 'inside: the frame moves', JSON.stringify([before, c]));}
await page.selectOption('#studio-crop-ratio', '1'); await page.waitForTimeout(80); await side('se', -.1, -.05); c = await crop(); check(Math.abs(c[2] - c[3]) < 2, 'a fixed shape stays while pulling', JSON.stringify(c));
{const a = await art(); await page.mouse.click(a.x + a.width * .97, a.y + a.height * .97); await page.waitForTimeout(60); const d = await crop(); check(JSON.stringify(d) === JSON.stringify(c), 'a mere click does not make a tiny frame', JSON.stringify([c, d]));}
await page.keyboard.press('Escape'); await page.waitForTimeout(80); check(JSON.stringify(await crop()) === '[0,0,300,200]' && await pressed() === 'select' && !await page.isVisible('#studio-discard') && await page.evaluate(() => !document.getElementById('studio-selection').innerHTML), 'Esc: only the crop is given up, nothing is asked');
await tool('crop'); await side('e', -.2, 0); await side('s', 0, -.2); await page.keyboard.press('Enter'); await page.waitForTimeout(100); c = await crop(); check(Math.abs(c[2] - 240) < 4 && await pressed() === 'select' && !await page.isVisible('#studio-crop-bar'), 'Enter = 完成裁切', JSON.stringify(c));
await page.keyboard.press('Control+z'); await page.waitForTimeout(80); check(JSON.stringify(await crop()) === '[0,0,300,200]' && await page.evaluate(() => document.querySelector('.studio-bar [data-studio-action="undo"]').disabled), 'Ctrl+Z takes the whole crop back in one step');
await tool('crop'); await side('w', .3, 0); await tool('rect'); c = await crop(); check(Math.abs(c[0] - 90) < 4, 'another tool: the frame counts', JSON.stringify(c)); await drag(.2, .2, .6, .6);
await page.keyboard.press('Escape'); await page.keyboard.press('Escape'); await page.waitForTimeout(80); check(await page.isVisible('#studio-discard'), 'leaving with changes asks'); await page.keyboard.press('Escape'); check(!await page.isVisible('#studio-discard') && await page.evaluate(() => noteImageEditor.isOpen()), 'Esc there = go on');
await page.click(M + '.studio-bar [data-studio-action="cancel"]'); await page.click('#studio-discard [data-studio-action="discard"]'); await page.waitForTimeout(150); check(await page.evaluate(() => !noteImageEditor.isOpen()), '放棄修改 closes');

/* ---------- ⋯ and 進階調整 ---------- */
await studio(1); await page.click('[data-studio-pop="studio-more"]'); await page.click('#studio-more [data-studio-tool="arrow"]'); await drag(.2, .3, .5, .5); m = await marks(); check(m.at(-1).type === 'arrow' && !await page.isVisible('#studio-more'), '⋯ → 箭頭', JSON.stringify(m.at(-1)));
await page.click('[data-studio-pop="studio-more"]'); await page.click('#studio-more [data-studio-action="canvas-right"]'); await page.waitForTimeout(80); check(await page.evaluate(() => noteImageEditor.exportDraft().doc.angle) === 90, '⋯ → 右轉 90°');
await page.click('[data-studio-pop="studio-more"]'); await page.click('#studio-more [data-studio-action="inspector"]'); check(await page.isVisible('#studio-inspector'), '⋯ → 進階調整'); await page.click('.studio-inspector-close'); check(!await page.isVisible('#studio-inspector'), '× closes it');
await page.click('#studio-bar-colours'); await page.fill('#studio-color', '#aa5500'); await page.dispatchEvent('#studio-color', 'change'); await tool('rect'); await drag(.3, .3, .6, .6); m = await marks(); check(m.at(-1).color === '#aa5500', '▾ → own colour', JSON.stringify(m.at(-1)));
check(await page.evaluate(() => {document.documentElement.dataset.theme = 'dark'; const f = getComputedStyle(document.querySelector('.studio-colours .nie-swatch')).filter; document.documentElement.dataset.theme = 'light'; return /invert/.test(f);}), 'dark mode: the colour buttons show the real colours');
await leave();

/* ---------- phone ---------- */
await studio(0); await page.setViewportSize({width: 390, height: 760}); await page.waitForTimeout(300); await shot('phone');
{const p = await page.evaluate(() => {const r = s => document.querySelector(s).getBoundingClientRect(), v = r('#studio-viewport'), t = r('.studio-tools'), c = r('.studio-colours'), all = [...document.querySelectorAll('.studio-bar button')].filter(b => b.getClientRects().length).map(b => b.getBoundingClientRect()); return {view: v.height, tools: t.top >= c.bottom - 1 && c.top >= v.bottom - 1, low: innerHeight - Math.max(...all.map(b => b.bottom)), inside: all.every(b => b.left >= 0 && b.right <= innerWidth), size: Math.min(...[...document.querySelectorAll('.studio-tools button')].map(b => b.getBoundingClientRect().width))};}); check(p.view >= 580 && p.tools && p.low >= 24 && p.inside && p.size >= 40, 'phone: the picture gets 3/4 of the screen; big buttons below, off the bottom edge', JSON.stringify(p));}
await tool('crop'); await page.waitForTimeout(100); await shot('phone-crop'); check(await page.evaluate(() => {const r = document.getElementById('studio-crop-bar').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.height < 60;}), 'phone: 完成裁切 fits in one line'); await leave();
await page.setViewportSize({width: 1000, height: 900}); await page.evaluate(() => closeModal()); await page.waitForTimeout(400);

/* ---------- 看大圖 ---------- */
const reading = n => page.locator('#note-list [data-id="pic"] .note-text img').nth(n), viewer = () => page.evaluate(() => ({open: !document.getElementById('imageViewer').hidden, count: document.getElementById('image-viewer-count').textContent, mark: !!document.querySelector('.image-viewer-mark').getClientRects().length, w: document.getElementById('image-viewer-img').naturalWidth, shown: !document.getElementById('image-viewer-img').hidden}));
const look = async n => {await reading(n).scrollIntoViewIfNeeded(); await page.waitForTimeout(250); await reading(n).click(); await page.waitForFunction(() => !document.getElementById('image-viewer-img').hidden, null, {timeout: 15000}); await page.waitForTimeout(150);};
await page.evaluate(() => noteBrowse.reveal('pic')); await page.waitForTimeout(400);
await look(1); let v = await viewer(); check(v.open && v.count === '2／3' && v.mark && v.w === 1800 && await page.evaluate(() => {const r = [...document.querySelectorAll('#imageViewer button')].map(b => b.getBoundingClientRect()); return r.every((a, i) => r.every((b, k) => i === k || a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top));}), '看大圖: 2 of 3 (the one in the closed 摺疊區 is not shown)', JSON.stringify(v)); await shot('viewer');
await page.keyboard.press('d'); await page.waitForTimeout(500); v = await viewer(); check(v.count === '3／3' && v.w === 300, 'D = the next picture', JSON.stringify(v));
await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(500); v = await viewer(); check(v.count === '2／3' && v.w === 1800, '← = the one before', JSON.stringify(v));
await page.click('.image-viewer-previous'); await page.waitForTimeout(500); check((await viewer()).count === '1／3', 'the button, too');
for (let i = 0; i < 4; i++) await page.keyboard.press('+'); await page.waitForTimeout(100); await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300); check((await viewer()).count === '1／3', 'zoomed in: the arrows still move the picture');
await page.keyboard.press('Escape'); await page.waitForTimeout(100); check(!(await viewer()).open, 'Esc closes');

/* ---------- 標記 from 看大圖 ---------- */
const noteNow = () => page.evaluate(() => {const n = notesData.find(n => n.id === 'pic'); return {updated: n.updatedAt, edits: (n.text.match(/data-note-image-edit/g) || []).length, images: (n.text.match(/<img/g) || []).length, words: notePlainText(n.text).length};});
await page.evaluate(() => {document.querySelector('#note-list [data-id="pic"] details').open = true;}); const n0 = await noteNow();
await reading(1).scrollIntoViewIfNeeded(); await page.waitForTimeout(400); const where = () => reading(1).evaluate(i => Math.round(i.getBoundingClientRect().top)); const top0 = await where();
await page.evaluate(() => {window.__seen = 0; const m = document.getElementById('noteModal'), t = () => {if (m.classList.contains('active') && Number(getComputedStyle(m).opacity) > 0) window.__seen++; window.__raf = requestAnimationFrame(t);}; t();});
await look(1); await page.click('.image-viewer-mark'); await ready(); check(!(await viewer()).open, '標記: straight to 圖片編輯');
await tool('line'); await drag(.2, .4, .6, .4); await page.keyboard.press('Control+Enter'); await page.waitForFunction(() => !noteImageEditor.isOpen(), null, {timeout: 8000}); await page.waitForTimeout(700);
let n1 = await noteNow(), after = await page.evaluate(() => {cancelAnimationFrame(window.__raf); return {seen: window.__seen, editor: document.getElementById('noteModal').classList.contains('active'), hide: document.documentElement.classList.contains('note-quick-mark'), fold: document.querySelector('#note-list [data-id="pic"] details').open};});
check(!after.seen && !after.editor && !after.hide, 'the note\'s editor is never seen, and closed afterwards', JSON.stringify(after));
check(n1.edits === n0.edits + 1 && n1.images === n0.images && n1.words === n0.words && n1.updated !== n0.updated, 'the mark is saved in the note, the rest is the same', JSON.stringify([n0, n1]));
check(Math.abs(await where() - top0) <= 2 && after.fold, 'the picture stands where it stood, the open 摺疊區 is open', JSON.stringify([top0, await where()]));
await look(1); await page.click('.image-viewer-mark'); await ready(); await page.click(M + '.studio-bar [data-studio-action="cancel"]'); await page.waitForTimeout(600); check((await noteNow()).updated === n1.updated && Math.abs(await where() - top0) <= 2 && !await page.evaluate(() => document.querySelector('.modal-overlay.active')), '取消: nothing changes, back at the same place');
// A picture that comes from the cloud (with a preview in the editor), looked at in 圖片編輯 and left again: not one letter of the note changes (v69).
await page.evaluate(async () => {await notePersistence.flush();}); await page.reload(); await signInAndWait(page); await page.waitForTimeout(1500); await page.evaluate(() => noteBrowse.reveal('pic')); await page.waitForTimeout(600);
{const text = () => page.evaluate(() => {const n = notesData.find(n => n.id === 'pic'); return n.updatedAt + notePersistence.snapshot(n).text;}), a = await text();
    for (const n of [0, 1, 2]) {await look(n); await page.click('.image-viewer-mark'); await ready(); await page.waitForTimeout(700); await page.click(M + '.studio-bar [data-studio-action="cancel"]'); await page.waitForTimeout(700);}
    const b = await text(); check(a === b && !/title=/.test(b), 'pictures from the cloud, looked at and left: the note is exactly as before', b.length - a.length);
    await page.evaluate(() => {const n = notesData.find(n => n.id === 'pic'); n.text = n.text.replace('<img ', '<img title="放大或畫記時讀取這張原圖。" ');}); await editNote(); await page.evaluate(() => closeModal()); await page.waitForTimeout(500); check(!/title=/.test(await text()), 'the hint that got into older notes goes when the note is edited');}
await page.evaluate(() => togglePreviewMode()); await page.waitForTimeout(300); await look(0); check(!(await viewer()).mark && (await viewer()).open, '預覽模式: looking only, no 標記'); await page.keyboard.press('Escape'); await page.evaluate(() => togglePreviewMode()); await page.waitForTimeout(300);

/* ---------- the words on the pictures ---------- */
await page.waitForFunction(() => document.getElementById('sync-status')?.dataset.syncState === 'success', null, {timeout: 60000}).catch(() => {});
await page.waitForFunction(() => {const s = notePictureWords.state(); return !s.missing && !s.unsaved && s.known;}, null, {timeout: 120000}).catch(() => {});
const words = () => page.evaluate(() => ({state: notePictureWords.state(), text: notePictureWords.text(notesData.find(n => n.id === 'pic'))})), w0 = await words(); check(/Zyxomab/.test(w0.text), 'the words typed on a picture are known', JSON.stringify(w0));
await page.fill('#search-input', 'zyxomab'); await page.press('#search-input', 'Enter'); await page.waitForTimeout(700);
check(await page.evaluate(() => document.querySelectorAll('#note-list .note-item').length === 1 && !!document.querySelector('#note-list [data-id="pic"]') && !!document.querySelector('#note-list .note-image-text-match') && /圖片文字命中/.test(document.querySelector('#note-list').textContent)), 'the search finds the note and marks the picture'); await shot('search');
await page.fill('#search-input', ''); await page.evaluate(() => filterNotes());
const lists = [...drive.files.values()].filter(f => /^nd-picture-words-pharmacology\.json$/.test(f.name)); check(lists.length === 1, 'one small list in Drive', JSON.stringify(lists.map(f => f.name)));
{   // another device: reads the list, not the pictures' data
    const other = await open('p'); await signInAndWait(other.page); let single = 0; other.page.on('request', r => {if (/alt=media/.test(r.url())) single++;});
    await other.page.waitForFunction(() => notePictureWords.state().known > 0 && !notePictureWords.state().missing, null, {timeout: 60000}).catch(() => {});
    check(await other.page.evaluate(() => /Zyxomab/.test(notePictureWords.text(notesData.find(n => n.id === 'pic')))), 'another device knows them, too', JSON.stringify(await other.page.evaluate(() => notePictureWords.state()))); await other.context.close();
}

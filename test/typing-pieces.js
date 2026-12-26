// The draft of a long note is put together from parts (35-note-pieces.js, v74). It has to be letter for letter what serializeEditorContent() gives.
// Run: node test/harness.mjs test/typing-pieces.js
const T = (k, n) => ('藥物經肝臟代謝後清除率與血流量、游離分率及內在清除率有關，這是第' + k + '段；萃取率高時清除率接近肝血流量。').repeat(4).slice(0, n);
const fold = k => `<details><summary>原題｜1${k % 14}-1 第 ${k} 題</summary><div>${T(k, 80)}</div><div>(A) 甲 &amp; 乙 &lt; 丙</div><details><summary>看答案</summary><div>答案 (C)</div><div><b>${T(k, 8)}</b>&nbsp;${T(k, 30)}</div></details></details>`;
const block = k => k % 9 === 0 ? `<ul><li>${T(k, 30)}<ul><li>${T(k, 20)}</li></ul></li><li>${T(k + 1, 20)}</li></ul>` : k % 7 === 0 ? `<table><tbody><tr><td>${T(k, 9)}</td><td>${T(k, 5)}</td></tr><tr><td>x<sup>2</sup></td><td>3</td></tr></tbody></table>`
    : k % 5 === 0 ? `<div><b>${T(k, 10)}</b><span style="color:#dc2626">${T(k, 12)}</span><br></div>` : k % 2 ? `<div>${T(k, 60)}</div>\n<div><br></div>` : fold(k);
const many = (from, n) => Array.from({length: n}, (_, i) => block(from + i)).join('');
const png = await page.evaluate(() => {const c = document.createElement('canvas'); c.width = 60; c.height = 40; c.getContext('2d').fillRect(0, 0, 60, 40); return c.toDataURL();});
const long = `\n <h2>第一章</h2>${many(1, 60)}<div>${many(100, 120)}<div><img src="${png}"></div></div>開頭沒有框的字 <b>粗</b>${many(300, 40)}<div style="text-align:left">${many(400, 60)}<div>${many(500, 40)}</div></div>${fold(999)}`;
await page.evaluate(text => {notesData.push({id: 'long', title: '', text: sanitizeNoteHtml(text), categoryIds: [], createdAt: '2025-03-01T00:00:00Z'}, {id: 'quiet', title: '', text: '<div>別的筆記</div>', categoryIds: [], createdAt: '2025-03-01T00:00:00Z'}); filterNotes(); autoSave(100);}, long);
await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(1500);

const same = () => page.evaluate(() => {
    const a = notePieces.text(), b = serializeEditorContent({prepare: false, packAssets: true}); if (a === b) return '';
    let i = 0; while (a[i] === b[i]) i++; return i + ' parts …' + a.slice(Math.max(0, i - 40), i + 60) + '… exact …' + b.slice(Math.max(0, i - 40), i + 60);
});
const caret = (selector, index, offset) => page.evaluate(([selector, index, offset]) => {
    const all = [...document.querySelectorAll('#modal-text ' + selector)].filter(el => el.getClientRects().length), el = all[index % all.length]; const w = document.createTreeWalker(el, 4), texts = []; while (w.nextNode()) if (w.currentNode.data.trim()) texts.push(w.currentNode);
    const node = texts[index % (texts.length || 1)] || el; el.scrollIntoView({block: 'center'}); (el.closest('td') || document.getElementById('modal-text')).focus({preventScroll: true}); getSelection().collapse(node, Math.min(offset, node.nodeType === 3 ? node.length : 0)); return node.nodeType;
}, [selector, index, offset]);

await page.evaluate(() => openEditModal('long')); await page.waitForTimeout(400);
await page.waitForFunction(() => notePieces.isTrusted(), null, {timeout: 15000}).catch(() => {});
check(await page.evaluate(() => notePieces.isTrusted()), 'after opening, the parts and the exact way agree');
check(!(await same()), 'the same text right after opening', await same());
const speed = await page.evaluate(() => {
    const time = fn => {const t = performance.now(); for (let i = 0; i < 5; i++) fn(); return (performance.now() - t) / 5;}, line = [...document.querySelectorAll('#modal-text div')].filter(d => !d.children.length && d.textContent.length > 20)[40];
    const parts = time(() => {line.firstChild.data += 'x'; notePieces.text();}), exact = time(() => {line.firstChild.data += 'x'; serializeEditorContent({prepare: false, packAssets: true});}); return {parts, exact};
});
check(speed.parts * 4 < speed.exact, 'at least four times faster after one letter', JSON.stringify(speed)); console.log('  ', JSON.stringify(speed));

/* ---------- every kind of change ---------- */
const cdp = await page.context().newCDPSession(page);
const steps = {
    'typing in a line': async () => {await caret('div:not([class])', 12, 5); await page.keyboard.type('abc <b> & "x"');},
    '注音': async () => {await caret('div:not([class])', 30, 3); for (const t of ['ㄧ', 'ㄧㄠ', 'ㄧㄠˋ']) await cdp.send('Input.imeSetComposition', {text: t, selectionStart: t.length, selectionEnd: t.length});},
    '注音 chosen': async () => {await cdp.send('Input.insertText', {text: '藥'});},
    'Enter': async () => {await caret('div:not([class])', 44, 6); await page.keyboard.press('Enter'); await page.keyboard.type('新的一行');},
    'Backspace at the beginning of a line': async () => {await caret('div:not([class])', 45, 0); await page.keyboard.press('Home'); await page.keyboard.press('Backspace');},
    'title of a fold': async () => {await caret('.note-fold-title', 7, 2); await page.keyboard.type('標題');},
    'open a fold and type in it': async () => {await page.evaluate(() => {const f = document.querySelectorAll('#modal-text .note-fold')[4]; noteFolds.setOpen(f, true);}); await caret('.note-fold-open .note-fold-body div', 0, 3); await page.keyboard.type('裡面');},
    'list: new item, one level more': async () => {await caret('li', 6, 4); await page.keyboard.press('End'); await page.keyboard.press('Enter'); await page.keyboard.type('項目'); await page.keyboard.press('Tab');},
    'table cell': async () => {await caret('td', 5, 1); await page.keyboard.type('格子');},
    'colour over several lines': async () => page.evaluate(() => {const d = [...document.querySelectorAll('#modal-text > div:not([class])')].filter(x => x.getClientRects().length && x.textContent); getSelection().setBaseAndExtent(d[2], 0, d[4], d[4].childNodes.length); document.execCommand('styleWithCSS', false, true); document.execCommand('foreColor', false, '#2563eb'); document.execCommand('bold');}),
    'delete over several parts': async () => page.evaluate(() => {const d = [...document.querySelectorAll('#modal-text > div:not([class])')].filter(x => x.getClientRects().length && x.textContent); getSelection().setBaseAndExtent(d[6], 0, d[8], d[8].childNodes.length); document.execCommand('delete');}),
    'undo': async () => page.evaluate(() => noteEditorHistory.undo()), 'undo again': async () => page.evaluate(() => {noteEditorHistory.undo(); noteEditorHistory.undo();}), 'redo': async () => page.evaluate(() => noteEditorHistory.redo()),
    'new fold': async () => {await caret('div:not([class])', 60, 2); await page.evaluate(() => noteFolds.insert()); await page.keyboard.type('新摺疊');},
    'superscript': async () => {await caret('div:not([class])', 70, 4); await page.evaluate(() => noteScripts.toggle('superscript', r => null)); await page.keyboard.type('2+');},
    'paste': async () => {await caret('div:not([class])', 80, 4); await page.evaluate(() => {const t = new DataTransfer(); t.setData('text/html', '<p>貼上 <b>粗</b></p><table><tr><td>1</td><td>2</td></tr></table><script>1<\/script>'); t.setData('text/plain', '貼上'); document.getElementById('modal-text').dispatchEvent(new ClipboardEvent('paste', {clipboardData: t, bubbles: true, cancelable: true}));}); await page.waitForTimeout(200);},
    'taken out, changed while away, put back': async () => page.evaluate(async () => {const e = document.getElementById('modal-text'), n = e.children[5], next = n.nextSibling; notePieces.text(); n.remove(); await new Promise(r => setTimeout(r, 20)); n.append('改過'); await new Promise(r => setTimeout(r, 20)); e.insertBefore(n, next);}),
    'everything into one box': async () => page.evaluate(() => {const e = document.getElementById('modal-text'), box = document.createElement('div'); box.append(...e.childNodes); e.append(box);}),
    'and out again': async () => page.evaluate(() => {const box = document.getElementById('modal-text').firstElementChild; box.replaceWith(...box.childNodes);}),
    'spaces at both ends': async () => page.evaluate(() => {const e = document.getElementById('modal-text'); e.prepend('  \n ', ' 前面 '); e.append(' 後面 ', '\n  ');}),
    'last line below a fold': async () => page.evaluate(() => {const e = document.getElementById('modal-text'); while (e.lastChild && !e.lastChild.matches?.('.note-fold')) e.lastChild.remove(); noteFolds.repair();}),
    'nearly empty': async () => page.evaluate(() => {const e = document.getElementById('modal-text'); window.__all = [...e.childNodes]; e.replaceChildren('  只有字 ');}),
    'empty': async () => page.evaluate(() => {document.getElementById('modal-text').replaceChildren();}),
    'all back': async () => page.evaluate(() => {document.getElementById('modal-text').replaceChildren(...window.__all);})
};
for (const [name, run] of Object.entries(steps)) {await run(); const difference = await same(); check(!difference, 'same text: ' + name, difference);}

/* ---------- random edits ---------- */
let seed = 7; const rnd = n => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) % n; let wrong = '', done = 0;
await page.evaluate(() => {for (const f of [...document.querySelectorAll('#modal-text .note-fold')].slice(0, 30)) f.classList.add('note-fold-open');});
for (let i = 0; i < 260 && !wrong; i++) {
    if (i % 6 === 0) await caret(['div:not([class])', 'li', '.note-fold-title', '.note-fold-body div', 'td'][rnd(5)], rnd(400), rnd(12));
    const what = ['type', 'type', 'type', 'Enter', 'Backspace', 'Delete', 'Tab', 'shift', 'cut', 'undo', 'redo', 'bold', 'ArrowDown'][rnd(13)];
    if (what === 'type') await page.keyboard.type(['中', 'a', ' ', '&', '<'][rnd(5)]);
    else if (what === 'shift') {for (let k = 0; k < 1 + rnd(6); k++) await page.keyboard.press(rnd(2) ? 'Shift+ArrowDown' : 'Shift+ArrowRight');}
    else if (what === 'cut') await page.evaluate(() => {if (!getSelection().isCollapsed) document.execCommand('delete');});
    else if (what === 'undo' || what === 'redo') await page.evaluate(w => noteEditorHistory[w](), what);
    else if (what === 'bold') await page.keyboard.press('Control+b'); else await page.keyboard.press(what);
    done++; if (i % 3 === 0) {const difference = await same(); if (difference) wrong = i + ' ' + what + ': ' + difference;}
}
check(!wrong, 'same text after ' + done + ' random edits', wrong);
check(await page.evaluate(() => notePieces.isTrusted()), 'the quick way was in use all the time');

/* ---------- saving ---------- */
await caret('div:not([class])', 20, 2); await page.keyboard.type('自動儲存的字'); await page.waitForTimeout(1700);
check(await page.evaluate(() => notesData.find(n => n.id === 'long').text.includes('自動儲存的字')), 'saved by itself while typing');
await page.waitForFunction(() => /雲端同步完成/.test(document.getElementById('sync-status')?.textContent + document.getElementById('sync-status')?.title + document.getElementById('sync-status')?.getAttribute('aria-label')) || !notePersistence.hasPendingCloud(), null, {timeout: 30000}).catch(() => {});
check(await page.evaluate(() => !notePersistence.hasPendingCloud()), 'and confirmed in the cloud while the editor stays open');
await caret('div:not([class])', 20, 2); await page.keyboard.type('最後的字');
const before = await page.evaluate(() => serializeEditorContent({prepare: false, packAssets: true}));   // closed at once, no timer ran
await page.evaluate(() => saveNote()); await page.waitForTimeout(500);
check(await page.evaluate(() => notesData.find(n => n.id === 'long').text.includes('最後的字')), 'the last letters are saved when the editor closes at once');
check(await page.evaluate(text => {const n = notesData.find(n => n.id === 'long'), strip = t => t.replace(/<img\b[^>]*>/g, ''); return strip(n.text) === strip(text);}, before), 'the saved note is exactly the edited one');
check(await page.evaluate(() => {noteBrowse.reveal('long'); return !!document.querySelector('#note-list .note-item[data-id="long"]')?.textContent.includes('最後的字');}), 'the page behind shows it after closing');
await page.evaluate(() => notePersistence.flush());
check(await page.evaluate(() => !notePieces.isTrusted()), 'nothing is kept after closing');

/* ---------- nothing changed = nothing saved ---------- */
const stamp = await page.evaluate(() => notesData.find(n => n.id === 'long').updatedAt);
await page.evaluate(() => openEditModal('long')); await page.waitForTimeout(2600); await page.evaluate(() => saveNote()); await page.waitForTimeout(400);
check(stamp === await page.evaluate(() => notesData.find(n => n.id === 'long').updatedAt), 'opened and closed without a change: not saved again');

/* ---------- another device writes in the same note while the editor is open here ---------- */
// Until v74 its line was joined once and taken out again by the next save (or by 完成) of this device.
const other = await open('other'); await signInAndWait(other.page); await other.page.waitForTimeout(1500);
const has = (p, words) => p.evaluate(words => words.map(t => notesData.find(n => n.id === 'long').text.includes(t)), words);
const phone = (what, word) => other.page.evaluate(async ([what, word]) => {
    await notePersistence.flush(); const i = notesData.findIndex(n => n.id === 'long'), box = document.createElement('div'); box.innerHTML = notesData[i].text;
    if (what === 'add') {const line = document.createElement('div'); line.textContent = word; box.children[Math.floor(box.children.length / 3)].after(line);} else [...box.querySelectorAll('div')].find(d => d.textContent === word).remove();
    notesData[i] = {...notesData[i], text: box.innerHTML, updatedAt: new Date().toISOString()}; autoSave(100); await notePersistence.flush();
}, [what, word]);
const settle = async () => {await page.waitForTimeout(2600); await page.waitForFunction(() => !notePersistence.hasPendingCloud(), null, {timeout: 30000}).catch(() => {});};
await page.evaluate(() => openEditModal('long')); await page.waitForTimeout(1500);
const type = async text => {await caret('div:not([class])', 60, 2); await page.keyboard.type(text);};
await type('電腦一'); await phone('add', '手機加的第一行'); await page.waitForTimeout(4000);
await type('電腦二'); await settle();
check((await has(page, ['電腦一', '手機加的第一行', '電腦二'])).every(Boolean), 'both devices in the same long note: joined by the first save');
await type('電腦三'); await settle(); await page.evaluate(() => {document.querySelectorAll('#modal-text > div')[9].append('電腦四');}); await settle();
check((await has(page, ['電腦一', '手機加的第一行', '電腦二', '電腦三', '電腦四'])).every(Boolean), 'the line of the other device stays through further saves');
await phone('add', '手機加的第二行'); await page.waitForTimeout(4000); await type('電腦五'); await settle();
await phone('remove', '手機加的第一行'); await page.waitForTimeout(4000); await type('電腦六'); await settle();
await page.evaluate(() => saveNote()); await page.evaluate(() => notePersistence.flush()); await page.waitForTimeout(3000);
const words = ['電腦一', '電腦二', '電腦三', '電腦四', '電腦五', '電腦六', '手機加的第二行', '手機加的第一行'], all = [true, true, true, true, true, true, true, false];
check(String(await has(page, words)) === String(all), 'several rounds, then 完成: every line is there, and what the phone deleted is gone', String(await has(page, words)));
await other.context.close(); const third = await open('third'); await signInAndWait(third.page); await third.page.waitForTimeout(1500);
check(String(await has(third.page, words)) === String(all), 'a device that opens the site now sees exactly that', String(await has(third.page, words)));
await third.context.close();

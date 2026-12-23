/* ask.html — the quick way into the 題目暫存區. Opened by the button on the Google page (bookmark「存到筆記」), which
 * hands the question over with postMessage; also has the paste form. Everything is first kept on this device, so it also
 * works before signing in; it goes to Drive as soon as there is a valid Google sign-in. */
(() => {
    'use strict';
    const $ = id => document.getElementById(id), box = NoteAskBox, config = window.NOTE_SITE_CONFIG;
    const params = new URLSearchParams(location.search);
    const fromGoogle = !!window.opener && location.hash === '#google';
    const googlePage = origin => /^https:\/\/www\.google\.[a-z.]{2,7}$/.test(origin);
    let driveReady = null;
    if (!noteAuth.keepKey()) noteAuth.loadLibrary().catch(() => {});   // so that the sign-in window can open straight from a tap
    noteDriveServer.setReadOnly(localStorage.getItem('nd-allow-write') === '0');

    function drive() {
        return driveReady ||= noteDriveServer.initialize({books: config.books, ...(localStorage.getItem('nd-root') ? {deferred: true} : {})}).catch(error => {driveReady = null; throw error;});
    }
    function button(text, run, main = false) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ask-button' + (main ? ' ask-main' : ''); b.textContent = text; b.onclick = run; return b;
    }
    function show(text, state = '', actions = []) {
        const card = $('ask-result'); card.hidden = false; card.dataset.state = state;
        $('ask-result-text').textContent = text; $('ask-result-actions').replaceChildren(...actions);
    }
    const back = () => fromGoogle ? [button('回到 Google', () => {window.close(); setTimeout(() => history.back(), 300);})] : [];
    async function line() {
        const entries = await box.waiting();
        $('ask-line').hidden = !entries.length;
        $('ask-line-title').textContent = '還在這台裝置、還沒傳到雲端的（' + entries.length + '）';
        $('ask-line-list').replaceChildren(...entries.map(e => {const li = document.createElement('li'); li.textContent = e.item.title.slice(0, 80); return li;}));
        return entries.length;
    }
    /* Send what is waiting. title = the item that was just added (for the message). */
    async function send(title = '') {
        const name = title ? '「' + title.slice(0, 50) + (title.length > 50 ? '…' : '') + '」\n' : '';
        if (!await line()) return;
        if (!box.canSend()) {
            if (navigator.onLine === false) {show(name + '已經存在這台裝置 ✓ 現在沒有網路，連上網路後再打開這裡就會上傳。', 'wait', back()); return;}
            show(name + '已經存在這台裝置 ✓\n登入 Google 之後就會傳到雲端，電腦才看得到。', 'wait', [button('登入並上傳', signIn, true), ...back()]);
            return;
        }
        show(name + '正在傳到雲端…', 'busy');
        try {await drive();} catch (error) {show(name + '已經存在這台裝置，但還沒傳到雲端：' + error.message, 'wait', [button('再試一次', () => void send(title), true)]); return;}
        const r = await box.send(); await line();
        if (r.left) show(name + '已經存在這台裝置，但還沒傳到雲端' + (r.error ? '：' + r.error : '。'), 'wait', [button('再試一次', () => void send(title), true), ...back()]);
        else {
            if (r.sent) try {new BroadcastChannel('nd-ask').postMessage('saved');} catch (_) {}   // an open notes page shows it at once
            show(name + (r.sent ? '已存到暫存區 ✓ 電腦上也看得到了。' : '這一題之前已經存過了，沒有重複存。'), 'ok', back());
        }
    }
    async function signIn(event) {
        const b = event.target; b.disabled = true;
        try {await noteAuth.request(localStorage.getItem('nd-login-hint') ? '' : 'consent'); await send();}
        catch (error) {show('還沒登入成功：' + error.message + '\n題目還在這台裝置，不會不見。', 'wait', [button('再試一次', signIn, true), ...back()]);}
        finally {b.disabled = false;}
    }

    /* ---------- from the Google page ---------- */
    const keep = payload => box.add({from: 'google-ai', url: String(payload.url || ''), rough: !!payload.rough,
        turns: (Array.isArray(payload.turns) ? payload.turns : []).slice(0, 60).map(t => ({q: String(t?.q || ''), a: String(t?.a || ''), pictures: Array.isArray(t?.images) ? t.images.slice(0, 6) : []}))});
    /* The question came inside the address (see handOver in extension/ask.js). Any page could make such a link, so ask first. */
    async function unpack(data) {
        history.replaceState(null, '', location.pathname); document.body.dataset.fromGoogle = '1';
        try {
            const bytes = Uint8Array.from(atob(data.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
            const payload = JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text());
            const first = String(payload.turns?.[0]?.q || '（只有圖片的題目）').replace(/\s+/g, ' ');
            show('收到這一題：\n「' + first.slice(0, 80) + (first.length > 80 ? '…' : '') + '」', 'wait', [button('存進暫存區', async event => {
                event.target.disabled = true;
                try {await send((await keep(payload)).item.title);} catch (error) {show('沒有存成功：' + error.message, 'wait');}
            }, true)]);
        } catch (_) {show('這一題沒有完整收到。請回到 Google 那一頁再試一次。', 'wait');}
    }
    function receive() {
        document.body.dataset.receiving = '1';
        show('正在接收題目…', 'busy');
        const call = () => {try {window.opener.postMessage('nd-ask-ready', '*');} catch (_) {}};
        let done = false;
        const timer = setInterval(call, 400), limit = setTimeout(() => {if (done) return; clearInterval(timer); document.body.removeAttribute('data-receiving'); show('沒有收到題目。請回到 Google 那一頁再按一次。', 'wait', back());}, 15000);
        window.addEventListener('message', async event => {
            if (done || event.source !== window.opener || !googlePage(event.origin) || event.data?.type !== 'nd-ask') return;
            done = true; clearInterval(timer); clearTimeout(limit); document.body.removeAttribute('data-receiving');
            history.replaceState(null, '', location.pathname);   // reloading this page must not wait for the question again
            const origin = event.origin;
            try {
                const entry = await keep(event.data.payload || {});
                window.opener.postMessage('nd-ask-done', origin);
                await send(entry.item.title);
            } catch (error) {show('沒有存成功：' + error.message, 'wait', back());}
        });
        call();
    }

    $('ask-copy').onclick = async () => {
        const code = box.bookmark();
        try {await navigator.clipboard.writeText(code); $('ask-copied').textContent = ' 已複製 ✓';}
        catch (_) {prompt('請把下面的字全部複製：', code);}
    };
    /* 小程式 for the iPhone's photo album: read as soon as the steps are opened, so that one tap copies it. */
    let photoCode = null;
    const readPhotoCode = () => photoCode ||= fetch('tools/photo-inbox.gs?v=' + encodeURIComponent(config.release)).then(r => {if (!r.ok) throw new Error('HTTP ' + r.status); return r.text();}).catch(error => {photoCode = null; throw error;});
    $('photo-setup').addEventListener('toggle', () => {if ($('photo-setup').open) readPhotoCode().catch(() => {});});
    $('photo-copy').onclick = async () => {
        let code = '';
        try {code = await readPhotoCode();} catch (_) {$('photo-copied').textContent = ' 讀取失敗，請檢查網路後再按一次'; return;}
        try {await navigator.clipboard.writeText(code); $('photo-copied').textContent = ' 已複製 ✓';}
        catch (_) {prompt('請把下面的字全部複製：', code);}
    };
    if (params.has('setup')) {const steps = $(params.get('setup') === 'photos' ? 'photo-setup' : 'ask-setup'); steps.open = true; $('ask-paste').before(steps);}   // the steps first
    box.form($('ask-form-host'), {onSaved: entry => send(entry.item.title).then(() => $('ask-result').scrollIntoView({block: 'start', behavior: 'smooth'}))});
    window.addEventListener('online', () => void send());
    if (location.hash.startsWith('#data=')) {void unpack(location.hash.slice(6)); void line();}
    else if (location.hash === '#google' && !window.opener) {document.body.dataset.fromGoogle = '1'; show('沒有收到題目。請回到 Google 那一頁，按畫面上的「存到筆記」。', 'wait'); void line();}
    else if (fromGoogle) {document.body.dataset.fromGoogle = '1'; receive(); void line();} else void send();
})();

/* signin.html — 保持登入: what this device does now, the setup steps, signing devices out. */
(() => {
    'use strict';
    const $ = id => document.getElementById(id), config = window.NOTE_SITE_CONFIG;
    let driveReady = null;
    noteDriveServer.setReadOnly(localStorage.getItem('nd-allow-write') === '0');
    if (!noteKeepLogin.isOn()) noteAuth.loadLibrary().catch(() => {});   // so that the sign-in window can open straight from a click
    const drive = () => driveReady ||= noteDriveServer.initialize({books: config.books, ...(localStorage.getItem('nd-root') ? {deferred: true} : {})}).catch(error => {driveReady = null; throw error;});

    function button(text, run, main = false) {
        const b = document.createElement('button'); b.type = 'button'; b.className = 'ask-button' + (main ? ' ask-main' : ''); b.textContent = text;
        b.onclick = async () => {
            $('keep-actions').querySelectorAll('button').forEach(x => {x.disabled = true;});
            try {await run();} catch (error) {show('沒有成功：' + error.message, 'wait', [button('再試一次', run, true)]);}
        };
        return b;
    }
    function show(text, state = '', actions = []) {
        $('keep-card').dataset.state = state; $('keep-text').textContent = text; $('keep-actions').replaceChildren(...actions);
    }
    async function look() {
        if (noteKeepLogin.isOn()) {
            $('keep-setup').open = false;
            show('✅ 這台裝置會一直保持登入。', 'ok', [button('登出其他裝置', others), button('登出這台裝置', leave)]);
            return;
        }
        if (navigator.onLine === false) {show('現在沒有網路，連上網路後再打開這一頁。', 'wait'); return;}
        if (!noteAuth.hasValidToken()) {show('先登入一次 Google，再檢查能不能保持登入。', 'wait', [button('用 Google 登入', signIn, true)]); return;}
        show('正在檢查你的小程式…', 'busy');
        const state = await noteKeepLogin.check();
        if (state === 'ready') show('小程式準備好了。按下面的按鈕，這台裝置以後就不用再登入。', 'wait', [button('讓這台裝置保持登入', stay, true)]);
        else {
            $('keep-setup').open = true;
            show(state === 'permission' ? '小程式已經換成新版，但還沒有允許使用 Google 雲端硬碟。請做下面的第 4、5、6 步。' : '還沒設定。請照下面的步驟做一次，以後就不用再做。', 'wait');
        }
    }
    async function signIn() {await noteAuth.request(localStorage.getItem('nd-login-hint') ? '' : 'consent'); await look();}
    async function stay() {
        show('設定中…', 'busy');
        await drive(); await noteKeepLogin.start(); await look();
    }
    async function leave() {
        if (!confirm('這台裝置下次打開筆記時，要重新登入 Google。確定登出嗎？')) {await look(); return;}
        await noteKeepLogin.stop(); await look();
    }
    async function others() {
        if (!confirm('其他裝置都要重新登入 Google，這台不受影響。確定嗎？')) {await look(); return;}
        const n = await noteKeepLogin.stop({others: true}); await look();
        $('keep-text').textContent = n ? '✅ 已登出其他 ' + n + ' 台裝置（最慢一小時內生效）。這台保持登入。' : '✅ 沒有其他保持登入的裝置。';
    }
    const check = () => look().catch(error => show('檢查失敗：' + error.message, 'wait', [button('再試一次', look, true)]));
    $('keep-again').onclick = () => {$('keep-card').scrollIntoView({block: 'center', behavior: 'smooth'}); void check();};

    let code = null;
    const readCode = () => code ||= fetch('tools/image-proxy.gs?v=' + encodeURIComponent(config.release)).then(r => {if (!r.ok) throw new Error('HTTP ' + r.status); return r.text();}).catch(error => {code = null; throw error;});
    $('keep-setup').addEventListener('toggle', () => {if ($('keep-setup').open) readCode().catch(() => {});});
    $('keep-copy').onclick = async () => {
        let text = '';
        try {text = await readCode();} catch (_) {$('keep-copied').textContent = ' 讀取失敗，請檢查網路後再按一次'; return;}
        try {await navigator.clipboard.writeText(text); $('keep-copied').textContent = ' 已複製 ✓';}
        catch (_) {prompt('請把下面的字全部複製：', text);}
    };
    void check();
})();

/* Google sign-in. Two ways to get an access token (it lives about 1 hour either way, kept in localStorage):
 *  1. 保持登入 (v59): this device has a key (localStorage nd-keep-v1); the owner's own Apps Script (tools/image-proxy.gs,
 *     action "token") hands out a new token for it. No window, no click. Set up on signin.html / js/keep-login.js.
 *  2. Google Identity Services (token model): the first sign-in on a device, and whenever way 1 does not work. In the last
 *     10 minutes the next button click renews it; if the browser blocks the pop-up, a banner asks for one click.
 */
const noteAuth = (() => {
    'use strict';
    const SCOPE = 'https://www.googleapis.com/auth/drive';
    const KEY = 'nd-token-v1', KEEP = 'nd-keep-v1';
    let client = null, token = null, expiresAt = 0, waiting = null, ready = null;

    function readSaved() {
        try {
            const saved = JSON.parse(localStorage.getItem(KEY) || sessionStorage.getItem(KEY) || 'null');
            if (saved && saved.expiresAt > Date.now() + 60000) {token = saved.token; expiresAt = saved.expiresAt; return true;}
        } catch (_) {}
        return false;
    }
    readSaved();
    const valid = () => !!token && Date.now() < expiresAt;

    /* ---------- 保持登入 ---------- */
    const keepKey = () => {try {return JSON.parse(localStorage.getItem(KEEP) || 'null')?.key || '';} catch (_) {return '';}};
    const pause = ms => new Promise(r => setTimeout(r, ms));
    /* One request to the owner's Apps Script (the same address as the picture proxy). */
    async function script(packet) {
        const url = window.NOTE_SITE_CONFIG?.imageProxyUrl;
        if (!url) throw Object.assign(new Error('還沒有設定小程式的網址。'), {code: 'NO_SCRIPT'});
        const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 30000);
        let value;
        try {
            const response = await fetch(url, {method: 'POST', credentials: 'omit', redirect: 'follow', signal: stop.signal,
                headers: {'Content-Type': 'text/plain;charset=utf-8'}, body: JSON.stringify(packet)});
            value = await response.json();
        } catch (_) {throw Object.assign(new Error('連不到你的小程式。'), {code: 'SCRIPT_NETWORK'});}
        finally {clearTimeout(timer);}
        if (!value?.success) throw Object.assign(new Error(value?.error || '小程式沒有回覆。'), {code: value?.code || 'SCRIPT'});
        return value;
    }
    let renewing = null, renewedAt = 0;
    function renewQuietly() {
        return renewing ||= (async () => {
            const key = keepKey(); if (!key) throw Object.assign(new Error('這台裝置沒有保持登入。'), {code: 'DEVICE_UNKNOWN'});
            renewedAt = Date.now();
            try {
                const answer = await script({action: 'token', device: key});
                if (keepKey() !== key) throw Object.assign(new Error('這台裝置已經登出。'), {code: 'DEVICE_UNKNOWN'});   // signed out meanwhile
                accept(answer.token, answer.expiresIn, 60);
            } catch (error) {
                // Signed out from another device, or not used for a year: back to the normal sign-in.
                if (error.code === 'DEVICE_UNKNOWN' && keepKey() === key) {try {localStorage.removeItem(KEEP);} catch (_) {} invalidate();}
                throw error;
            }
        })().finally(() => {renewing = null;});
    }
    /* Keep the token fresh while the page is looked at, so nothing ever has to wait for it. */
    function renewInTime() {
        if (!keepKey() || document.hidden || navigator.onLine === false || expiresAt - Date.now() > 6 * 60000 || Date.now() - renewedAt < 60000) return;
        if (!valid() && readSaved()) return;   // another tab was faster
        renewQuietly().catch(() => {});
    }
    setInterval(renewInTime, 30000);
    document.addEventListener('visibilitychange', renewInTime);
    window.addEventListener('online', renewInTime);
    window.addEventListener('storage', event => {   // what another tab of this site did
        if (event.key === KEY && event.newValue && readSaved()) settle();
        if (event.key === KEEP && !event.newValue) {token = null; expiresAt = 0;}
    });

    function loadLibrary() {
        if (ready) return ready;
        ready = new Promise((resolve, reject) => {
            if (window.google?.accounts?.oauth2) return resolve();
            const script = document.createElement('script');
            script.src = 'https://accounts.google.com/gsi/client';
            script.async = true;
            script.onload = () => resolve();
            script.onerror = () => {ready = null; reject(new Error('無法載入 Google 登入元件，請檢查網路或關閉擋廣告外掛後重新整理。'));};
            document.head.append(script);
        });
        return ready;
    }
    function accept(value, seconds, margin) {
        token = value;
        expiresAt = Date.now() + Math.max(30, Number(seconds || 3600) - margin) * 1000;
        const saved = JSON.stringify({token, expiresAt});
        try {localStorage.setItem(KEY, saved);} catch (_) {try {sessionStorage.setItem(KEY, saved);} catch (_) {}}   // storage full: at least for this tab
        settle();
    }
    function settle() {banner(false); const done = waiting; waiting = null; done?.resolve(token);}
    function banner(show) {
        let el = document.getElementById('auth-reconnect');
        if (!show) {el?.remove(); return;}
        if (el) return;
        el = document.createElement('div');
        el.id = 'auth-reconnect';
        el.setAttribute('role', 'alert');
        el.innerHTML = '<span></span><button type="button">重新連線</button>';
        el.querySelector('span').textContent = keepKey() ? '自動登入暫時沒有成功，會自己再試；也可以先手動連線。' : 'Google 連線已過期（安全起見每小時會到期一次）。';
        el.querySelector('button').onclick = () => request('').catch(() => {});
        document.body.append(el);
        loadLibrary().catch(() => {});   // so that the window can open straight from the click
    }
    /* Must run from a click for the very first sign-in, otherwise pop-ups are blocked. */
    async function request(prompt = '') {
        await loadLibrary();
        const config = window.NOTE_SITE_CONFIG;
        if (!client) client = google.accounts.oauth2.initTokenClient({client_id: config.clientId, scope: SCOPE, callback: () => {}});
        return new Promise((resolve, reject) => {
            client.callback = response => {
                if (response.error) {reject(new Error('Google 登入未完成：' + (response.error_description || response.error))); return;}
                if (!google.accounts.oauth2.hasGrantedAllScopes(response, SCOPE)) {
                    reject(new Error('需要勾選「查看、編輯、建立及刪除你的所有 Google 雲端硬碟檔案」，網站才讀得到你原本的筆記。請再登入一次並勾選。'));
                    return;
                }
                accept(response.access_token, response.expires_in, 120);
                resolve(token);
            };
            client.error_callback = error => {
                if (error?.type === 'popup_failed_to_open' || error?.type === 'popup_closed') banner(true);
                reject(new Error(error?.type === 'popup_closed' ? '登入視窗已關閉。' : '瀏覽器擋住了 Google 登入視窗，請允許彈出式視窗。'));
            };
            const hint = localStorage.getItem('nd-login-hint') || '';
            client.requestAccessToken({prompt, ...(hint ? {login_hint: hint} : {})});
        });
    }
    async function getToken() {
        if (valid()) return token;
        token = null;
        if (readSaved()) return token;   // another tab renewed it
        if (!waiting) {
            let resolve, reject;
            const promise = new Promise((a, b) => {resolve = a; reject = b;});
            waiting = {promise, resolve, reject};
            void obtain(waiting);
        }
        return waiting.promise;
    }
    async function obtain(job) {
        for (let n = 0; keepKey() && waiting === job; n++) {
            try {await renewQuietly(); return;} catch (_) {}
            if (keepKey() && n >= 2) banner(true);   // the usual way stays possible; meanwhile it goes on trying by itself
            if (keepKey()) await pause(Math.min(60000, 1500 * 3 ** n));
        }
        if (waiting === job) request('').catch(() => banner(true));
    }
    /* Renew before the hour runs out. Browsers only allow the Google window during a click,
       so when less than 10 minutes are left (or it already ran out), the next click on a
       button renews it. Clicks inside the note text are skipped so typing is never interrupted; so are the setup steps
       (data-no-renew): they need no sign-in, and a window that opens takes the focus away, so copying would fail. Buttons that
       sign in themselves are skipped as well (until v58 they asked for two windows at once). */
    let lastRenew = 0;
    document.addEventListener('click', event => {
        if (keepKey() || !window.google?.accounts?.oauth2) return;
        const target = event.target instanceof Element ? event.target : null;
        if (!target || target.closest('[contenteditable="true"], input, textarea, select, #auth-reconnect, #ask-reconnect, #site-gate, #ask-result, #keep-card, [data-no-renew]')) return;
        if (!target.closest('button, a, summary, label, [role="button"], [data-on-click]')) return;
        const left = expiresAt - Date.now();
        if (left > 10 * 60000 || Date.now() - lastRenew < 60000) return;
        lastRenew = Date.now();
        request('').catch(() => {if (!token || Date.now() >= expiresAt) banner(true);});
    }, true);
    function invalidate() {token = null; expiresAt = 0; try {localStorage.removeItem(KEY); sessionStorage.removeItem(KEY);} catch (_) {}}
    /* This device stops being signed in. The token is only forgotten, never revoked at Google: a token from the script belongs
       to the script's own permission, and revoking it would sign out every device. */
    function setKeep(key) {
        try {if (key) localStorage.setItem(KEEP, JSON.stringify({key, at: Date.now()})); else localStorage.removeItem(KEEP);} catch (_) {}
        if (keepKey() !== (key || '')) throw new Error('這台裝置的瀏覽器存不了設定（無痕模式？）。');
    }
    // hasToken = Drive can be used without opening a Google window.
    return {request, getToken, invalidate, script, setKeep, keepKey, accept, hasToken: () => valid() || !!keepKey(), hasValidToken: valid, loadLibrary};
})();

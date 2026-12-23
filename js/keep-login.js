/* 保持登入 (v59): makes this device stay signed in to Google. Used by the notes page (one question, once per device) and by
 * signin.html (setup steps, sign out). The renewing itself is in auth.js, the other side in tools/image-proxy.gs.
 * Order matters: the new way is tried out completely before this device changes to it, so a script that is not set up
 * right never costs a sign-in that works. */
const noteKeepLogin = (() => {
    'use strict';
    const LATER = 'nd-keep-asked', DAY = 24 * 3600 * 1000;
    const fail = (message, code) => Object.assign(new Error(message), {code});
    const isOn = () => !!noteAuth.keepKey();
    const deviceName = () => {
        const ua = navigator.userAgent, has = re => re.test(ua);
        return (has(/iPhone/) ? 'iPhone' : has(/iPad/) ? 'iPad' : has(/Android/) ? 'Android' : has(/Windows/) ? 'Windows' : has(/Mac/) ? 'Mac' : '裝置') + '・' +
            (has(/Edg/) ? 'Edge' : has(/CriOS|Chrome/) ? 'Chrome' : has(/Firefox|FxiOS/) ? 'Firefox' : 'Safari');
    };
    /* 'on' | 'ready' (press the button) | 'old' (the script has to be updated) | 'permission' (script updated, Drive not allowed yet) */
    async function check() {
        if (isOn()) return 'on';
        try {
            const answer = await noteAuth.script({action: 'status', token: await noteAuth.getToken()});
            return answer.keep ? answer.state === 'READY' ? 'ready' : 'permission' : 'old';
        } catch (error) {
            // The script from before v59 takes every request for a picture address.
            if (/^EXTERNAL_IMAGE/.test(error.code)) return 'old';
            if (error.code === 'PROXY_AUTH') noteAuth.invalidate();   // sign in again first
            throw error;
        }
    }
    const newKey = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    async function start() {
        if (isOn()) return;
        const own = await noteAuth.getToken(), key = newKey();
        await noteDriveServer.shareMarks();
        await noteAuth.script({action: 'pair', token: own, device: key, name: deviceName()});
        const answer = await noteAuth.script({action: 'token', device: key});
        // Does the new token really open the notes folder, from this browser?
        const test = await fetch('https://www.googleapis.com/drive/v3/files/' + encodeURIComponent(localStorage.getItem('nd-root')) + '?fields=id,trashed', {headers: {Authorization: 'Bearer ' + answer.token}}).catch(() => null);
        if (!test?.ok) {
            void noteAuth.script({action: 'forget', device: key}).catch(() => {});
            throw fail('小程式給的登入憑證打不開筆記資料夾' + (test ? '（' + test.status + '）' : '') + '，所以先維持原本的登入方式。', 'KEEP_TEST');
        }
        noteAuth.setKeep(key);
        noteAuth.accept(answer.token, answer.expiresIn, 60);
    }
    /* Sign this device out (or all the others). Works at once here; another device notices within the hour. */
    async function stop({others = false} = {}) {
        const key = noteAuth.keepKey(); if (!key) return 0;
        if (others) return (await noteAuth.script({action: 'forget', device: key, others: true})).count;
        noteAuth.setKeep(''); noteAuth.invalidate();
        try {localStorage.setItem(LATER, JSON.stringify({no: true}));} catch (_) {}   // do not ask again on a device that was signed out on purpose
        await noteAuth.script({action: 'forget', device: key}).catch(() => {});   // the key is gone from here either way
        return 1;
    }
    /* On the notes page: ask once whether this device should stay signed in. Nothing is shown while the script is not ready. */
    async function offer(ask) {
        let asked = {}; try {asked = JSON.parse(localStorage.getItem(LATER) || '{}');} catch (_) {}
        if (isOn() || asked.no || Date.now() - (asked.at || 0) < DAY || navigator.onLine === false || !noteAuth.hasValidToken()) return;
        const remember = value => {try {localStorage.setItem(LATER, JSON.stringify(value));} catch (_) {}};
        const state = await check().catch(() => '');
        if (!state) return;
        if (state !== 'ready') {remember({at: Date.now()}); return;}   // looked at again tomorrow
        ask(start, () => remember({no: true}));
    }
    return {isOn, check, start, stop, offer};
})();

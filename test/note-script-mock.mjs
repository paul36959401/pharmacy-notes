// Runs the real tools/image-proxy.gs with imitations of the Apps Script services, next to the pretend Drive (mock-drive.mjs).
import {readFile} from 'node:fs/promises';
import {createContext, runInContext} from 'node:vm';
import {createHash} from 'node:crypto';

export const NOTE_SCRIPT = 'https://script.google.com/macros/s/TEST/exec';
export async function createNoteScript({source = new URL('../tools/image-proxy.gs', import.meta.url)} = {}) {
    const props = new Map(), cache = new Map(), log = [], calls = [];
    const state = {drive: true, api: true, life: 3599, down: false, source: null, tokens: 0};
    const signed = buffer => [...buffer].map(v => v > 127 ? v - 256 : v);   // signed bytes, as there
    const answer = (code, value) => ({getResponseCode: () => code, getContentText: () => JSON.stringify(value), getAllHeaders: () => ({})});
    const image = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
    function load(text) {
        const context = createContext({
            console: {log: t => log.push(t)},
            Utilities: {
                DigestAlgorithm: {SHA_256: 'sha256'}, computeDigest: (a, v) => signed(createHash('sha256').update(typeof v === 'string' ? v : Buffer.from(v.map(x => (x + 256) % 256))).digest()),
                base64EncodeWebSafe: b => Buffer.from(b.map(x => (x + 256) % 256)).toString('base64url'), base64Encode: b => Buffer.from(b.map(x => (x + 256) % 256)).toString('base64')
            },
            CacheService: {getScriptCache: () => ({get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v)})},
            PropertiesService: {getScriptProperties: () => ({getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v), deleteProperty: k => props.delete(k), getProperties: () => Object.fromEntries(props)})},
            ScriptApp: {getOAuthToken: () => 'script-token-of-the-owner-' + state.tokens},
            Session: {getEffectiveUser: () => ({getEmail: () => 'Student@example.com'})},
            ContentService: {MimeType: {JSON: 'json'}, createTextOutput: text => ({text, setMimeType() {return this;}})},
            UrlFetchApp: {fetch: (url, options = {}) => {
                const info = /tokeninfo\?access_token=(.+)$/.exec(url), token = info ? decodeURIComponent(info[1]) : (options.headers?.Authorization || '').replace('Bearer ', '');
                if (info) {
                    if (token.startsWith('tok-')) return answer(200, {aud: context.NOTE_SITE_CLIENT_ID, expires_in: '3000', scope: 'https://www.googleapis.com/auth/drive'});
                    if (token.startsWith('stranger-')) return answer(200, {aud: context.NOTE_SITE_CLIENT_ID, expires_in: '3000', scope: 'https://www.googleapis.com/auth/drive'});
                    if (token.startsWith('otherapp-')) return answer(200, {aud: 'another-app', expires_in: '3000', scope: 'https://www.googleapis.com/auth/drive'});
                    if (token.startsWith('script-')) return answer(200, {aud: 'the-script-itself', expires_in: String(state.life), scope: 'https://www.googleapis.com/auth/script.external_request' + (state.drive ? ' https://www.googleapis.com/auth/drive' : '')});
                    return answer(400, {error: 'invalid_token'});
                }
                if (/drive\/v3\/about/.test(url)) return token.startsWith('script-') && !state.api ? answer(403, {error: 'accessNotConfigured'}) : answer(200, {user: {emailAddress: token.startsWith('stranger-') ? 'someone@else.com' : 'student@example.com'}});
                return {getResponseCode: () => 200, getAllHeaders: () => ({'Content-Type': 'image/png'}), getBlob: () => ({getBytes: () => signed(image)})};
            }}
        });
        runInContext(text, context);
        return context;
    }
    let context = load(await readFile(source, 'utf8'));
    const post = body => JSON.parse(context.doPost({postData: {contents: JSON.stringify(body)}}).text);
    async function install(browserContext) {
        await browserContext.route(NOTE_SCRIPT, route => {
            const body = JSON.parse(route.request().postData() || '{}'); calls.push(body);
            const headers = {'access-control-allow-origin': '*'};
            // Without permission, Apps Script answers with a web page.
            if (state.down) return route.fulfill({status: 200, contentType: 'text/html', headers, body: '<!doctype html><title>Error</title>'});
            return route.fulfill({status: 200, contentType: 'application/json', headers, body: JSON.stringify(post(body))});
        });
    }
    return {props, log, calls, state, post, install, checkSetup: () => {context.checkSetup(); return log.at(-1);}, replace: text => {context = load(text);}};
}

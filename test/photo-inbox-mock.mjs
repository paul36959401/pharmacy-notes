// Runs the real tools/photo-inbox.gs with imitations of the Apps Script services, on top of the pretend Drive (mock-drive.mjs).
import {readFile} from 'node:fs/promises';
import {createContext, runInContext} from 'node:vm';
import {randomUUID} from 'node:crypto';

export async function createPhotoInbox(drive) {
    const FOLDER = 'application/vnd.google-apps.folder', all = () => [...drive.files.values()], cache = new Map(), props = new Map();
    const each = list => {let i = 0; return {hasNext: () => i < list.length, next: () => list[i++]};};
    const folder = f => ({
        getId: () => f.id, isTrashed: () => f.trashed,
        getFolders: () => each(all().filter(x => x.mimeType === FOLDER && x.parents.includes(f.id)).map(folder)),
        getFoldersByName: name => each(all().filter(x => x.mimeType === FOLDER && x.name === name && x.parents.includes(f.id)).map(folder)),
        createFolder: name => folder(drive.add({name, mimeType: FOLDER, parents: [f.id]})),
        createFile: blob => drive.add({name: blob.name, mimeType: blob.type, parents: [f.id], content: Buffer.from(blob.bytes.map(v => (v + 256) % 256))})
    });
    const context = createContext({
        DriveApp: {getFolderById: id => {const f = drive.files.get(id); if (!f) throw new Error('not found'); return folder(f);}, getFoldersByName: name => each(all().filter(x => x.mimeType === FOLDER && x.name === name).map(folder))},
        Utilities: {
            base64Decode: text => {if (!/^[A-Za-z0-9+/]*={0,2}$/.test(text)) throw new Error('Could not decode string.'); return [...Buffer.from(text, 'base64')].map(v => v > 127 ? v - 256 : v);},   // signed bytes, as there
            newBlob: (bytes, type, name) => ({bytes, type, name}), getUuid: () => randomUUID(), formatDate: () => '2026-12-22'
        },
        CacheService: {getScriptCache: () => ({get: k => cache.get(k) ?? null, put: (k, v) => cache.set(k, v)})},
        PropertiesService: {getScriptProperties: () => ({getProperty: k => props.get(k) ?? null, setProperty: (k, v) => props.set(k, v)})},
        LockService: {getScriptLock: () => ({waitLock() {}, releaseLock() {}})},
        ContentService: {createTextOutput: text => ({text})},
        HtmlService: {createHtmlOutput: html => ({text: html.replace(/<[^>]*>/g, ''), setTitle() {return this;}})}
    });
    runInContext(await readFile(new URL('../tools/photo-inbox.gs', import.meta.url), 'utf8'), context);
    const raw = contents => context.doPost({postData: {contents}, parameter: {}}).text;
    return {get: () => context.doGet().text, raw, post: body => raw(JSON.stringify(body)), props};
}

/* iPhone photos (HEIC) → JPEG, for browsers that cannot show HEIC (Edge, Chrome). Loaded only when such a photo turns up
 * (js/ask-box.js → showable). libheif (assets/heif, LGPL-3.0) decodes; full size, quality 0.95, colours kept (Display P3). */
'use strict';
importScripts('../assets/heif/libheif.js');
let library = null;
async function load() {
    const response = await fetch(new URL('../assets/heif/libheif.wasm', self.location.href));
    if (!response.ok) throw new Error('圖片轉換程式讀取失敗（HTTP ' + response.status + '）。');
    const made = libheif({wasmBinary: new Uint8Array(await response.arrayBuffer())});
    return await (made.ready || made);
}
/* The colour profile inside the file is named "Display P3" (as ASCII or UTF-16), or colour is given as number 12 (nclx). */
function wideColour(bytes) {
    const head = bytes.subarray(0, 200000);
    for (let i = 0; i < head.length - 10; i++) if (head[i] === 110 && head[i + 1] === 99 && head[i + 2] === 108 && head[i + 3] === 120) {if (head[i + 4] === 0 && head[i + 5] === 12) return true;}
    else if (head[i] === 80 && (head[i + 1] === 51 || head[i + 1] === 0 && head[i + 2] === 51)) {
        const text = new TextDecoder('latin1').decode(head.subarray(Math.max(0, i - 16), i + 3)).replace(/\0/g, '');
        if (/Display P3$/.test(text)) return true;
    }
    return false;
}
async function convert(buffer) {
    library = await (library ||= load().catch(error => {library = null; throw error;}));
    const bytes = new Uint8Array(buffer), images = new library.HeifDecoder().decode(bytes);
    const image = images.find(i => i.is_primary()) || images[0];
    if (!image) throw new Error('這張圖片打不開。');
    try {
        const width = image.get_width(), height = image.get_height(), colorSpace = wideColour(bytes) ? 'display-p3' : 'srgb';
        const pixels = new ImageData(width, height, {colorSpace});
        await new Promise((resolve, reject) => image.display(pixels, done => done ? resolve() : reject(new Error('這張圖片打不開。'))));
        const canvas = new OffscreenCanvas(width, height), ctx = canvas.getContext('2d', {alpha: false, colorSpace});
        ctx.putImageData(pixels, 0, 0);
        return await canvas.convertToBlob({type: 'image/jpeg', quality: .95});
    } finally {images.forEach(i => i.free?.());}
}
self.onmessage = async ({data}) => {
    try {self.postMessage({id: data.id, blob: await convert(data.buffer)});}
    catch (error) {self.postMessage({id: data.id, error: error?.message || '這張圖片打不開。'});}
};

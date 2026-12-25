// Joins src/app/*.js (in name order) into js/app.js, and packs the 藥學筆記小幫手 browser
// extension (extension/ → assets/shopping-helper.zip; files at the top, so Windows' 解壓縮全部
// makes a folder named after the downloaded file, 藥學筆記小幫手).
// Run: node tools/build.mjs
import {readdirSync, readFileSync, writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const dir = new URL('../src/app/', import.meta.url);
const files = readdirSync(dir).filter(f => f.endsWith('.js')).sort();
const out = '/* Built from src/app by tools/build.mjs. Edit the files in src/app, not this file. */\n' +
    files.map(f => readFileSync(new URL(f, dir), 'utf8')).join('');
writeFileSync(new URL('../js/app.js', import.meta.url), out);
console.log('js/app.js', files.length, 'modules', out.length, 'bytes');

// 網頁防護 (v65): each page says which programs it may run, so code that got in some other way (e.g. inside pasted text) is refused by the
// browser and cannot reach the key of 「保持登入」. Allowed: the site's own files, Google's sign-in, and the small script in the page's head
// (by its checksum, worked out here). Pictures and downloads may come from anywhere: notes contain pictures from many websites (note-local-asset: = the name of a picture that is not loaded yet).
const GOOGLE = 'https://accounts.google.com';
for (const name of ['index', 'ask', 'signin', 'shopping']) {
    const file = new URL('../' + name + '.html', import.meta.url), old = readFileSync(file, 'utf8');
    const inline = [...old.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => "'sha256-" + createHash('sha256').update(m[1]).digest('base64') + "'");
    const policy = ["default-src 'self'", ['script-src', "'self'", GOOGLE, ...inline].join(' '), `style-src 'self' 'unsafe-inline' ${GOOGLE}`, 'img-src * data: blob: note-local-asset:', 'media-src * data: blob:', "font-src 'self' data:",
        "connect-src 'self' https: data: blob:", `frame-src ${GOOGLE}`, "worker-src 'self' blob:", "object-src 'none'", "base-uri 'self'", "form-action 'self'"].join('; ');
    const tag = `<meta http-equiv="Content-Security-Policy" content="${policy}">`;
    const next = /<meta http-equiv="Content-Security-Policy"[^>]*>/.test(old) ? old.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/, () => tag) : old.replace('<meta charset="UTF-8">', () => '<meta charset="UTF-8">\n' + tag);
    if (next !== old) writeFileSync(file, next);
}

// Same files → same zip (fixed dates), so a release only changes it when the extension changed.
const root = new URL('..', import.meta.url).pathname;
execFileSync('python3', ['-I', '-c', `
import os, zipfile, json, sys
root = sys.argv[1]
src = os.path.join(root, 'extension')
json.load(open(os.path.join(src, 'manifest.json'), encoding='utf-8'))
dest = os.path.join(root, 'assets', 'shopping-helper.zip')
with zipfile.ZipFile(dest, 'w', zipfile.ZIP_DEFLATED) as z:
    for base, dirs, names in sorted(os.walk(src)):
        dirs.sort()
        for name in sorted(names):
            path = os.path.join(base, name)
            info = zipfile.ZipInfo(os.path.relpath(path, src).replace(os.sep, '/'), (2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, open(path, 'rb').read())
print('assets/shopping-helper.zip', os.path.getsize(dest), 'bytes')
`, root], {stdio: 'inherit'});

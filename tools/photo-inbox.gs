/* 從 iPhone 相簿把圖片直接丟進筆記網站的「題目暫存區」
 *
 * 用途：iPhone 的捷徑「丟進暫存區」把圖片送到這裡，這個小程式存進你的 Google 雲端硬碟
 * （藥學筆記雲端工作台／題目暫存區）。不用打開筆記網站，也不用先登入筆記網站。
 *
 * 安全：
 *  - 只會「把圖片放進那個資料夾」。不會讀、不會改、也不會刪你的筆記或其他檔案。
 *  - 部署後的網址就是鑰匙：請不要貼到公開的地方。外流的話，在「部署 → 管理部署作業」封存它，再部署一次新的。
 *  - 不是圖片的東西不收；一張最大 30 MB；一天最多 300 張。
 *
 * 部署：部署 → 新增部署作業 → 網頁應用程式；執行身分「我」；誰可以存取「所有人」。
 */
var WORKSPACE_NAME = '藥學筆記雲端工作台', INBOX_NAME = '題目暫存區';
var MAX_BYTES = 30 * 1024 * 1024, MAX_PER_DAY = 300;

/* 打開網址時看到的字：確認小程式可以用。
   HtmlService on purpose: a ContentService answer moves the browser to script.googleusercontent.com/macros/echo…, and that
   address, copied from the address bar, does not take pictures (it happened to the owner). */
function doGet() {
  var text;
  try {
    inbox_();
    text = '✅ 小程式可以用了。\n\n捷徑裡要貼的是「部署」視窗裡的網址：開頭是 https://script.google.com/macros/s/，結尾是 /exec。\n這個網址就像鑰匙，請不要給別人。';
  } catch (err) {text = '❌ ' + message_(err);}
  var safe = text.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return HtmlService.createHtmlOutput('<p style="font:18px/1.7 sans-serif;white-space:pre-line">' + safe + '</p>').setTitle('丟進暫存區');
}

/* 捷徑每一張圖片送一次：n = 第幾張、image = 圖片（Base64）。回覆的字會顯示在 iPhone 的通知。 */
function doPost(e) {
  var text;
  try {
    var sent = read_(e);
    text = '第 ' + sent.n + ' 張放好了 ✓';
    save_(sent);
  } catch (err) {text = '❌ ' + (sent ? '第 ' + sent.n + ' 張沒有存成功：' : '沒有存成功：') + message_(err);}
  return ContentService.createTextOutput(text);
}

/* The names of the two fields do not matter (typed by hand on a phone): the long text is the picture, the short number is n. */
function read_(e) {
  var values = [], body = {};
  try {body = JSON.parse((e && e.postData && e.postData.contents) || '{}');} catch (err) {}
  [body, (e && e.parameter) || {}].forEach(function (from) {
    Object.keys(from || {}).forEach(function (k) {if (from[k] !== null && typeof from[k] !== 'object') values.push(String(from[k]));});
  });
  var image = '', n = 0;
  values.forEach(function (v) {
    if (v.length > 60 && v.length > image.length) image = v;
    else if (/^\s*\d{1,3}\s*$/.test(v)) n = Number(v);
  });
  return {n: Math.max(1, n), numbered: n > 0, image: image};
}

function save_(sent) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var group = group_(sent);
    if (!sent.image) throw new Error('沒有收到圖片。請檢查捷徑裡「取得 URL 內容」的 image 那一格，是不是選了「Base64 已編碼」。');
    if (sent.image.length > MAX_BYTES * 1.4) throw new Error('這張圖片超過 30 MB。');
    var bytes;
    try {bytes = Utilities.base64Decode(sent.image.replace(/^data:[^,]*,/, '').replace(/\s+/g, ''));}
    catch (err) {throw new Error('收到的不是圖片。請檢查 image 那一格是不是選了「Base64 已編碼」。');}
    if (bytes.length > MAX_BYTES) throw new Error('這張圖片超過 30 MB。');
    var type = type_(bytes);
    if (!type) throw new Error('收到的不是圖片（影片不能放）。');
    var folder = inbox_();
    countToday_();
    var number = ('0' + sent.n).slice(sent.n > 99 ? -3 : -2);
    folder.createFile(Utilities.newBlob(bytes, type[0], 'photo-' + group + '-' + number + '.' + type[1]));
  } finally {lock.releaseLock();}
}

/* Pictures shared together belong together: number 1 starts a new group, the next numbers join it. */
function group_(sent) {
  var cache = CacheService.getScriptCache(), group = sent.numbered && sent.n > 1 ? cache.get('group') : null;
  if (!group) group = new Date().getTime().toString(36) + Utilities.getUuid().replace(/-/g, '').slice(0, 6);
  cache.put('group', group, 900);
  return group;
}

/* What the file really is (first bytes), not what it is called. */
function type_(bytes) {
  var b = bytes.slice(0, 16).map(function (v) {return (v + 256) % 256;}), text = String.fromCharCode.apply(null, b);
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return ['image/jpeg', 'jpg'];
  if (b[0] === 137 && text.slice(1, 4) === 'PNG') return ['image/png', 'png'];
  if (/^GIF8[79]a/.test(text)) return ['image/gif', 'gif'];
  if (text.slice(0, 4) === 'RIFF' && text.slice(8, 12) === 'WEBP') return ['image/webp', 'webp'];
  if (text.slice(4, 8) === 'ftyp' && /^(hei[cxms]|hev[cxms]|mif1|msf1)$/.test(text.slice(8, 12))) return ['image/heic', 'heic'];
  if (text.slice(4, 8) === 'ftyp' && /^avi[fs]$/.test(text.slice(8, 12))) return ['image/avif', 'avif'];
  return null;
}

/* The folder the notes site reads. The same choice as the site when there are several workspaces: the one in use. */
function inbox_() {
  var props = PropertiesService.getScriptProperties(), saved = props.getProperty('inbox');
  if (saved) {
    try {var known = DriveApp.getFolderById(saved); if (!known.isTrashed()) return known;} catch (err) {}
  }
  var found = DriveApp.getFoldersByName(WORKSPACE_NAME), best = null, most = -1;
  while (found.hasNext()) {
    var folder = found.next(); if (folder.isTrashed()) continue;
    var inside = folder.getFolders(), count = 0;
    while (inside.hasNext() && count < 300) {inside.next(); count++;}
    if (count > most) {most = count; best = folder;}
  }
  if (!best) throw new Error('找不到「' + WORKSPACE_NAME + '」資料夾。請確認小程式是用存放筆記的那個 Google 帳號做的。');
  var boxes = best.getFoldersByName(INBOX_NAME), box = null;
  while (boxes.hasNext() && !box) {var one = boxes.next(); if (!one.isTrashed()) box = one;}
  if (!box) box = best.createFolder(INBOX_NAME);
  props.setProperty('inbox', box.getId());
  return box;
}

function countToday_() {
  var props = PropertiesService.getScriptProperties(), day = Utilities.formatDate(new Date(), 'Asia/Taipei', 'yyyy-MM-dd');
  var parts = String(props.getProperty('count') || '').split(' '), count = parts[0] === day ? Number(parts[1]) || 0 : 0;
  if (count >= MAX_PER_DAY) throw new Error('今天已經放了 ' + MAX_PER_DAY + ' 張，明天再放。');
  props.setProperty('count', day + ' ' + (count + 1));
}

function message_(err) {return String((err && err.message) || err).slice(0, 300);}

/* 筆記網站的小程式（給 GitHub Pages 版筆記網站用）
 *
 * 做兩件事：
 *  1. 抓圖片：把「從阿摩、Google 圖片或其他網站拖進筆記的圖片」下載下來，交給筆記網站存進你的 Google Drive。
 *     （瀏覽器不能直接讀別的網站的圖片內容，所以需要它幫忙。）
 *  2. 保持登入：你按過「保持登入」的裝置，每小時自動向這裡換一次新的登入憑證，不用再跳 Google 視窗。
 *
 * 第一次設定／更新：貼上全部的程式 → 儲存 → 按上面的「執行」（跑 checkSetup）→ 允許 → 下面出現 ✅
 *   → 部署 → 管理部署作業 → 鉛筆 → 版本選「新版本」→ 部署。（網址不會變）
 *
 * 安全：
 *  - 只替「這個小程式的擁有者本人」服務。裝置第一次要保持登入時，必須先在筆記網站用你的 Google 帳號登入，
 *    這裡會向 Google 確認是你本人、而且是筆記網站發出的，才記住那台裝置。
 *  - 每台裝置有自己的鑰匙（隨機、猜不到），這裡只存鑰匙的指紋，不存鑰匙本身。
 *  - 一年沒用的裝置會自動忘記；筆記網站的「保持登入」那一頁可以登出這台或其他全部裝置。
 *  - 想全部停掉：Google 帳戶 → 安全性 → 第三方應用程式與服務，移除這個小程式的存取權。
 *  - 抓圖片只回傳真正的圖片（檢查檔案開頭），最大 16 MB。
 *
 * 部署：網頁應用程式；執行身分「我」；誰可以存取「所有人」。
 */
/* 按「執行」就是跑這個：允許權限，並檢查「保持登入」能不能用。 */
function checkSetup() {
  var state = ready_();
  if (state === 'READY') console.log('✅ 可以了！接著按右上角「部署」→「管理部署作業」→ 鉛筆 → 版本選「新版本」→「部署」。');
  else if (state === 'DRIVE_API') console.log('❌ 還差一步：左邊「服務」旁邊的 ＋ → 選「Google Drive API」→「新增」，再按一次「執行」。');
  else console.log('❌ 還沒有允許使用 Google 雲端硬碟。請再按一次「執行」，視窗跳出來時按「允許」。（' + state + '）');
}

var NOTE_SITE_CLIENT_ID = '763409300868-6vuidharbkm839vkag59kft4h1a02c6m.apps.googleusercontent.com';
var DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
var DEVICE_PREFIX = 'device-', DEVICE_DAYS = 365, MAX_DEVICES = 20;

function doPost(e) {
  var out;
  try {
    var body = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    switch (body.action || 'image') {
      case 'image':
        if (body.device) device_(body.device); else checkCaller_(body.token);
        out = fetchImage_(body.url); break;
      case 'status': checkCaller_(body.token); out = {success: true, keep: 1, state: ready_()}; break;
      case 'pair': checkCaller_(body.token); out = pair_(body.device, body.name); break;
      case 'token': out = token_(body.device); break;
      case 'forget': out = forget_(body.device, body.others === true); break;
      default: throw fail_('不支援的動作。', 'ACTION', false);
    }
  } catch (err) {
    out = {success: false, code: err.code || 'EXTERNAL_IMAGE', error: String(err.message || err).slice(0, 300), retryable: err.retryable !== false};
  }
  return ContentService.createTextOutput(JSON.stringify(out)).setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return ContentService.createTextOutput(JSON.stringify({success: true, service: 'note-image-proxy', keep: 1})).setMimeType(ContentService.MimeType.JSON);
}

/* Never called. Apps Script reads the code to find out which permission it has to ask for: this line = Google Drive. */
function drivePermission_() {DriveApp.createFile('', '');}

/* ---------- 保持登入 ---------- */
function tokenInfo_(token) {
  var info = UrlFetchApp.fetch('https://oauth2.googleapis.com/tokeninfo?access_token=' + encodeURIComponent(token), {muteHttpExceptions: true});
  return info.getResponseCode() === 200 ? JSON.parse(info.getContentText()) : null;
}

/* Can this script's own permission really be used for the notes? */
function ready_() {
  var token = ScriptApp.getOAuthToken(), info = tokenInfo_(token);
  if (!info || String(info.scope || '').split(' ').indexOf(DRIVE_SCOPE) < 0) return 'DRIVE_SCOPE';
  var about = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {headers: {Authorization: 'Bearer ' + token}, muteHttpExceptions: true});
  return about.getResponseCode() === 200 ? 'READY' : 'DRIVE_API';
}

function print_(key) {
  if (typeof key !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(key)) throw fail_('這台裝置還沒有設定保持登入。', 'DEVICE_UNKNOWN', false);
  return DEVICE_PREFIX + Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, key).map(function (v) {var h = ((v + 256) % 256).toString(16); return h.length < 2 ? '0' + h : h;}).join('');
}

/* The device this key belongs to; an unknown or forgotten key stops here. */
function device_(key) {
  var props = PropertiesService.getScriptProperties(), name = print_(key), saved = props.getProperty(name);
  if (!saved) throw fail_('這台裝置還沒有設定保持登入，或已經登出。', 'DEVICE_UNKNOWN', false);
  var device = JSON.parse(saved), now = Date.now();
  if (now - device.seen > DEVICE_DAYS * 86400000) {props.deleteProperty(name); throw fail_('這台裝置太久沒有使用，已經登出。', 'DEVICE_UNKNOWN', false);}
  if (now - device.seen > 86400000) {device.seen = now; props.setProperty(name, JSON.stringify(device));}
  return name;
}

function pair_(key, label) {
  var state = ready_();
  if (state !== 'READY') throw fail_('小程式還沒有允許使用 Google 雲端硬碟。', state, false);
  var props = PropertiesService.getScriptProperties(), name = print_(key), now = Date.now(), all = props.getProperties();
  var others = Object.keys(all).filter(function (k) {return k.indexOf(DEVICE_PREFIX) === 0;})
    .map(function (k) {return {k: k, seen: Number(JSON.parse(all[k]).seen) || 0};}).sort(function (a, b) {return a.seen - b.seen;});
  while (others.length >= MAX_DEVICES) props.deleteProperty(others.shift().k);
  props.setProperty(name, JSON.stringify({name: String(label || '').slice(0, 60), at: now, seen: now}));
  return {success: true};
}

function token_(key) {
  device_(key);
  var token = ScriptApp.getOAuthToken(), info = tokenInfo_(token);
  if (!info || String(info.scope || '').split(' ').indexOf(DRIVE_SCOPE) < 0) throw fail_('小程式還沒有允許使用 Google 雲端硬碟。', 'DRIVE_SCOPE', false);
  return {success: true, token: token, expiresIn: Number(info.expires_in) || 0};
}

function forget_(key, others) {
  var props = PropertiesService.getScriptProperties(), mine = device_(key), count = 0;
  Object.keys(props.getProperties()).forEach(function (k) {
    if (k.indexOf(DEVICE_PREFIX) === 0 && (others ? k !== mine : k === mine)) {props.deleteProperty(k); count++;}
  });
  return {success: true, count: count};
}

/* Only the owner, signed in on the notes website. */
function checkCaller_(token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 4096) throw fail_('缺少登入憑證，請重新整理筆記網站。', 'PROXY_AUTH', false);
  var cache = CacheService.getScriptCache();
  var key = 'ok-' + Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, token));
  if (cache.get(key)) return;
  var data = tokenInfo_(token);
  if (!data) throw fail_('登入憑證已過期，請在筆記網站重新連線。', 'PROXY_AUTH', false);
  if (data.aud !== NOTE_SITE_CLIENT_ID && data.azp !== NOTE_SITE_CLIENT_ID) throw fail_('登入憑證不是筆記網站發出的。', 'PROXY_AUTH', false);
  var about = UrlFetchApp.fetch('https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)', {headers: {Authorization: 'Bearer ' + token}, muteHttpExceptions: true});
  if (about.getResponseCode() !== 200) throw fail_('無法確認登入身分。', 'PROXY_AUTH', false);
  var email = String(JSON.parse(about.getContentText()).user.emailAddress || '').toLowerCase();
  if (!email || email !== String(Session.getEffectiveUser().getEmail()).toLowerCase()) throw fail_('這個小程式只供擁有者本人使用。', 'PROXY_AUTH', false);
  cache.put(key, '1', Math.max(60, Math.min(1800, Number(data.expires_in || 0) - 60)));
}

function imageUrl_(value) {
  var match = String(value || '').trim().match(/^https?:\/\/([a-z0-9.-]+)(?::(\d{2,5}))?([/?][^\s#]*)?(?:#[^\s]*)?$/i);
  if (!match || String(value).length > 10000) throw fail_('圖片網址格式不正確。', 'EXTERNAL_IMAGE_URL', false);
  var host = match[1].toLowerCase();
  if (host === 'localhost' || /^[\d.]+$/.test(host) || host.indexOf('.') < 0) throw fail_('這個圖片網址不能使用。', 'EXTERNAL_IMAGE_URL', false);
  var port = match[2] && match[2] !== '80' && match[2] !== '443' ? ':' + match[2] : '';
  var scheme = /^http:/i.test(value) && !/(^|\.)yamol\.tw$/.test(host) ? 'http://' : 'https://';
  return scheme + host + port + (match[3] ? (match[3][0] === '?' ? '/' : '') + match[3] : '/');
}

function fetchImage_(value) {
  var url = imageUrl_(value);
  for (var attempt = 0; attempt < 5; attempt++) {
    var host = url.match(/^https?:\/\/([^/:]+)/)[1];
    var referer = /(^|\.)yamol\.tw$/.test(host) ? 'https://yamol.tw/' : url.match(/^https?:\/\/[^/]+/)[0] + '/';
    var response = UrlFetchApp.fetch(url, {method: 'get', muteHttpExceptions: true, followRedirects: false,
      headers: {Accept: 'image/avif,image/webp,image/*;q=0.9,*/*;q=0.5', Referer: referer}});
    var status = response.getResponseCode(), headers = response.getAllHeaders();
    var header = function (name) {
      var k = Object.keys(headers).filter(function (x) {return x.toLowerCase() === name;})[0];
      return String(k ? headers[k] : '');
    };
    if ([301, 302, 303, 307, 308].indexOf(status) >= 0) {
      var next = header('location');
      if (!next) throw fail_('圖片重新導向缺少網址。');
      if (next.indexOf('//') === 0) next = 'https:' + next;
      else if (!/^https?:\/\//i.test(next)) {
        var origin = url.match(/^https?:\/\/[^/]+/)[0];
        next = next[0] === '/' ? origin + next : next[0] === '?' ? url.split('?')[0] + next : url.split('?')[0].replace(/[^/]*$/, '') + next;
      }
      url = imageUrl_(next);
      continue;
    }
    if (status !== 200) throw fail_(status === 401 || status === 403 ? '來源網站限制這張圖片的讀取；圖片連結與筆記仍保留。' : '來源圖片暫時無法讀取（HTTP ' + status + '）。', 'EXTERNAL_IMAGE_HTTP', status >= 500 || status === 429);
    var max = 16 * 1024 * 1024;
    if (Number(header('content-length')) > max) throw fail_('單張外部圖片超過 16 MB。', 'EXTERNAL_IMAGE_SIZE', false);
    var bytes = response.getBlob().getBytes();
    if (!bytes.length || bytes.length > max) throw fail_('外部圖片為空或超過 16 MB。', 'EXTERNAL_IMAGE_SIZE', false);
    var b = bytes.slice(0, 256).map(function (v) {return (v + 256) % 256;}), prefix = String.fromCharCode.apply(null, b);
    var mime = header('content-type').split(';')[0].trim().toLowerCase();
    if (b[0] === 137 && prefix.slice(1, 4) === 'PNG') mime = 'image/png';
    else if (b[0] === 255 && b[1] === 216 && b[2] === 255) mime = 'image/jpeg';
    else if (/^GIF8[79]a/.test(prefix)) mime = 'image/gif';
    else if (prefix.slice(0, 4) === 'RIFF' && prefix.slice(8, 12) === 'WEBP') mime = 'image/webp';
    else if (prefix.indexOf('BM') === 0) mime = 'image/bmp';
    else if (/<svg[\s>]/i.test(prefix) && !/<html[\s>]/i.test(prefix)) mime = 'image/svg+xml';
    else if (['image/avif', 'image/heic', 'image/heif'].indexOf(mime) < 0 || prefix.slice(4, 8) !== 'ftyp') throw fail_('來源連結回覆的不是圖片，可能是登入或錯誤頁面。', 'EXTERNAL_IMAGE_TYPE', false);
    var digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, bytes).map(function (v) {var h = ((v + 256) % 256).toString(16); return h.length < 2 ? '0' + h : h;}).join('');
    return {success: true, mime: mime, bytes: bytes.length, key: digest, data: Utilities.base64Encode(bytes)};
  }
  throw fail_('圖片重新導向次數過多。');
}

function fail_(message, code, retryable) {
  var e = new Error(message);
  e.code = code || 'EXTERNAL_IMAGE';
  e.retryable = retryable !== false;
  return e;
}

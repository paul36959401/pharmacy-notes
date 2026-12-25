/* A small note above the bottom bar when another device (or Claude) changed the notes:
 *   「有 2 則新筆記」 — nothing on the screen changes until it is clicked.
 * The checking and merging is done in 60-persistence.js. */
const noteCloudNews = (() => {
    'use strict';
    let box = null, timer = 0, onClick = null, onClose = null, dismissed = new Set(), current = new Set(), kind = '';
    function element() {
        if (box) return box;
        box = document.createElement('div');
        box.id = 'note-cloud-news'; box.hidden = true; box.setAttribute('role', 'status');
        box.innerHTML = '<button type="button" class="cloud-news-main"><span class="cloud-news-text"></span><span class="cloud-news-action"></span></button><button type="button" class="cloud-news-close" aria-label="關閉提示">×</button>';
        box.querySelector('.cloud-news-main').addEventListener('click', () => onClick?.());
        box.querySelector('.cloud-news-close').addEventListener('click', () => {if (onClose) onClose(); else dismissed = current; hide();});
        document.body.append(box);
        return box;
    }
    function display(text, action = '', click = null, {title = '', seconds = 0, type = '', close = null} = {}) {
        const el = element();
        clearTimeout(timer); onClick = click; onClose = close; kind = type;
        el.querySelector('.cloud-news-text').textContent = text;
        el.querySelector('.cloud-news-action').textContent = action;
        const main = el.querySelector('.cloud-news-main'); main.disabled = !click; main.title = title;
        el.dataset.type = type; el.hidden = false;
        if (seconds) timer = setTimeout(hide, seconds * 1000);
    }
    function hide() {clearTimeout(timer); onClick = onClose = null; kind = ''; if (box) box.hidden = true;}
    const short = title => title.length > 12 ? title.slice(0, 12) + '…' : title;
    const names = news => [...news.added, ...news.updated].map(n => n.title).slice(0, 10).join('\n');
    function wording(news) {
        const parts = [], list = [...news.added, ...news.updated];
        // Only one note: say which one.
        if (list.length === 1) return news.added.length ? '有 1 則新筆記「' + short(list[0].title) + '」' : '有 1 則筆記有更新「' + short(list[0].title) + '」';
        if (news.added.length) parts.push(news.added.length + ' 則新筆記');
        if (news.changed.size) parts.push(news.changed.size + ' 則筆記有更新');
        if (!parts.length && news.removed) parts.push(news.removed + ' 則筆記在另一邊刪除了');
        return parts.length ? '有 ' + parts.join('、') : '';
    }
    /* news = {revision, added: [{id, title}], changed: Set, removed}; update() resolves to true when done. */
    function show(news, update) {
        const text = wording(news);
        if (!text) {if (kind === 'news') hide(); return;}
        current = new Set([...news.added.map(n => 'new ' + n.id), ...news.changed]);
        // Closed with ×: stay quiet until another note is new or changed.
        if (kind === 'outdated' || (dismissed.size && [...current].every(id => dismissed.has(id)))) return;
        display(text, '更新', async () => {
            display('更新中…', '', null, {type: 'busy'});
            if (!await update()) display('暫時更新不了，稍後會自動再試', '', null, {seconds: 6});
            else if (kind === 'busy') hide();
        }, {title: names(news), type: 'news'});
    }
    /* The other device's notes are on the screen now (after a click, or because this device saved and merged). */
    function applied(news) {
        dismissed = new Set();
        if (kind === 'clash' || kind === 'outdated') return;
        const first = news?.added[0] || news?.updated[0];
        if (first) {
            const text = [news.added.length ? '已加入 ' + news.added.length + ' 則新筆記' : '', news.updated.length ? '已更新 ' + news.updated.length + ' 則筆記' : ''].filter(Boolean).join('、');
            display(text, '去看', () => {hide(); locateNote(first.id);}, {title: names(news), seconds: 10, type: 'done'});
        } else if (kind === 'busy' || kind === 'news') hide();
    }
    function clash(count) {
        display('有 ' + count + ' 則兩邊改到同一段，另一份已保留', '查看', () => {hide(); noteRecords.open('version');}, {seconds: 20, type: 'clash'});
    }
    /* This tab runs an older release than the one another device saved with. */
    let toldOutdated = false;
    function outdated(reload) {
        if (toldOutdated) return; toldOutdated = true;
        display('網站有新版本，請重新整理', '重新整理', () => {display('正在存檔，馬上重新整理…', '', null, {type: 'outdated'}); void reload();}, {type: 'outdated'});
    }
    const say = text => display(text, '', null, {seconds: 8, type: 'done'});
    const isShown = () => kind === 'news' && !!box && !box.hidden;
    /* 保持登入 (js/keep-login.js): one question, only while nothing else is shown and no window is open. */
    function askToStay(start, never) {
        if ((box && !box.hidden) || document.querySelector('.modal-overlay.active')) {setTimeout(() => askToStay(start, never), 5000); return;}
        const question = () => display('要讓這台裝置一直保持登入嗎？公用電腦請按 ×', '保持登入', async () => {
            display('設定中…', '', null, {type: 'busy-keep'});
            try {await start(); display('好了，這台裝置以後不用再登入 Google', '', null, {seconds: 8, type: 'keep'});}
            catch (error) {display('還沒設定成功：' + error.message, '再試一次', question, {type: 'keep'});}
        }, {type: 'keep', close: never});
        question();
    }
    /* 「接著上次看到的地方・從頭看」 (72-long-notes.js): never over something else that is shown; gone with the page. */
    function tell(text, action, click, options = {}) {if (!box || box.hidden || kind === 'place') display(text, action, () => {hide(); click();}, {...options, type: 'place'});}
    const untell = () => {if (kind === 'place') hide();};
    return {show, applied, clash, say, outdated, isShown, askToStay, tell, untell, hide: () => {if (kind === 'news') hide();}};
})();

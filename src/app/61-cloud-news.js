/* A small note above the bottom bar when another device (or Claude) changed the notes:
 *   「有 2 則新筆記」 — nothing on the screen changes until it is clicked.
 * The checking and merging is done in 60-persistence.js. */
const noteCloudNews = (() => {
    'use strict';
    let box = null, timer = 0, onClick = null, dismissed = null, kind = '';
    function element() {
        if (box) return box;
        box = document.createElement('div');
        box.id = 'note-cloud-news'; box.hidden = true; box.setAttribute('role', 'status');
        box.innerHTML = '<button type="button" class="cloud-news-main"><span class="cloud-news-text"></span><span class="cloud-news-action"></span></button><button type="button" class="cloud-news-close" aria-label="關閉提示">×</button>';
        box.querySelector('.cloud-news-main').addEventListener('click', () => onClick?.());
        box.querySelector('.cloud-news-close').addEventListener('click', () => {dismissed = box.dataset.revision || null; hide();});
        document.body.append(box);
        return box;
    }
    function display(text, action = '', click = null, {title = '', revision = '', seconds = 0, type = ''} = {}) {
        const el = element();
        clearTimeout(timer); onClick = click; kind = type;
        el.querySelector('.cloud-news-text').textContent = text;
        el.querySelector('.cloud-news-action').textContent = action;
        const main = el.querySelector('.cloud-news-main'); main.disabled = !click; main.title = title;
        el.dataset.revision = revision; el.dataset.type = type; el.hidden = false;
        if (seconds) timer = setTimeout(hide, seconds * 1000);
    }
    function hide() {clearTimeout(timer); onClick = null; kind = ''; if (box) box.hidden = true;}
    function wording(news) {
        const parts = [];
        if (news.added.length) parts.push(news.added.length + ' 則新筆記');
        if (news.changed.size) parts.push(news.changed.size + ' 則筆記有更新');
        if (!parts.length && news.removed) parts.push(news.removed + ' 則筆記在另一邊刪除了');
        return parts.length ? '有 ' + parts.join('、') : '';
    }
    /* news = {revision, added: [{id, title}], changed: Set, removed}; update() resolves to true when done. */
    function show(news, update) {
        const text = wording(news);
        if (!text) {if (kind === 'news') hide(); return;}
        if (dismissed === news.revision || kind === 'outdated') return;
        display(text, '更新', async () => {
            display('更新中…', '', null, {type: 'busy'});
            if (!await update()) display('暫時更新不了，稍後會自動再試', '', null, {seconds: 6});
            else if (kind === 'busy') hide();
        }, {title: news.added.map(n => n.title).slice(0, 8).join('\n'), revision: news.revision, type: 'news'});
    }
    /* The other device's notes are on the screen now (after a click, or because this device saved and merged). */
    function applied(news) {
        if (kind === 'clash' || kind === 'outdated') return;
        if (news?.added.length) {
            const first = news.added[0];
            display('已加入 ' + news.added.length + ' 則新筆記', '去看', () => {hide(); locateNote(first.id);}, {title: news.added.map(n => n.title).slice(0, 8).join('\n'), seconds: 10, type: 'done'});
        } else if (kind === 'busy' || kind === 'news') hide();
    }
    function clash(count) {
        display('有 ' + count + ' 則兩邊改到同一段，另一份已保留', '查看', () => {hide(); noteRecovery.open('version');}, {seconds: 20, type: 'clash'});
    }
    /* This tab runs an older release than the one another device saved with. */
    let toldOutdated = false;
    function outdated(reload) {
        if (toldOutdated) return; toldOutdated = true;
        display('網站有新版本，請重新整理', '重新整理', () => {display('正在存檔，馬上重新整理…', '', null, {type: 'outdated'}); void reload();}, {type: 'outdated'});
    }
    const say = text => display(text, '', null, {seconds: 8, type: 'done'});
    return {show, applied, clash, say, outdated, hide: () => {if (kind === 'news') hide();}};
})();

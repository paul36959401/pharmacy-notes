/* Source: 91-studio-ui.js */
/* 圖片編輯的畫面 (v68): what stands where. No document or saved state here.
 *  - One row on top. What he uses stands there (counted in his own 530 marked pictures: pen, text, box, highlighter, line, crop, colours,
 *    sizes); everything he never used is behind ⋯ and in 進階調整, nothing was removed.
 *  - Phone: that row is split up by the grid (theme.css): undo / size / done on top, colours and tools under the picture.
 *  - Right click on the picture = `#studio-menu`, the same tools and colours next to the mouse. */
const noteStudioUI = (() => {
    // [tool, icon, name, more about it]
    const tools = [
        ['select', 'pointer', '選取', '點標記＝選取，拖曳＝搬動；拖曳空白的地方＝移動畫面；Ctrl+拖曳＝一次框選好幾個'],
        ['line', 'line', '直線', '畫底線用這個：差不多水平就會自動拉平（按住 Ctrl 畫就不會）'],
        ['pen', 'pen', '畫筆', '自由畫'],
        ['rect', 'square', '方框', ''],
        ['highlight', 'highlighter', '螢光筆', '拖出一塊淡淡的顏色；顏色和其他工具分開記'],
        ['text', 'font', '文字', '點一下就可以打字；點在打好的字上＝修改'],
        ['eraser', 'eraser', '橡皮擦', '只擦畫筆畫的；用滾輪放大，可以擦得更細'],
        ['crop', 'crop', '裁切', '拉邊或角調整，也可以直接拖出要留下的範圍']
    ];
    const rare = [['arrow', 'arrow-up-right', '箭頭', ''], ['ellipse', 'circle', '圓形', '']];
    const icon = name => `<i class="fas fa-${name}" aria-hidden="true"></i>`;
    const named = (label, detail = '') => `aria-label="${label}" data-tool-label="${label}" data-tool-detail="${detail}"`;
    const toolButton = ([tool, image, label, detail]) => `<button type="button" data-studio-tool="${tool}" ${named(label, detail)}>${icon(image)}</button>`;
    const act = (name, label, inner, detail = '', extra = '') => `<button type="button" data-studio-action="${name}" ${named(label, detail)}${extra}>${inner}</button>`;
    const FIRST = noteImagePalette.slice(0, 6), REST = noteImagePalette.slice(6);
    const swatch = colour => `<button type="button" class="nie-swatch" data-studio-color="${colour}" style="--swatch:${colour}" aria-label="顏色 ${colour}" aria-pressed="false"></button>`;
    const more = id => `<button type="button" class="studio-colour-more-button" data-studio-pop="studio-colours" ${named('其他顏色', '白色、自己用過的顏色、自選顏色')} aria-expanded="false" id="${id}">${icon('caret-down')}</button>`;
    const row = (label, name, extra = '') => `<button type="button" data-studio-action="${name}"${extra}>${label}</button>`;
    const RATIOS = [['0', '自由'], ['1', '1:1'], ['1.3333333333', '4:3'], ['1.7777777778', '16:9'], ['0.75', '3:4'], ['0.5625', '9:16']].map(([value, label]) => `<option value="${value}">${label}</option>`).join('');

    function markup() {
        const NS = 'http://www.w3.org/2000/svg';
        return `<section class="studio-dialog" role="dialog" aria-modal="true" aria-label="圖片編輯">
          <div class="studio-bar">
            <div class="studio-group studio-history">${act('undo', '復原', icon('rotate-left'), 'Ctrl+Z')}${act('redo', '重做', icon('rotate-right'), 'Ctrl+Y')}</div>
            <div class="studio-group studio-tools" role="toolbar" aria-label="圖片工具">${tools.map(toolButton).join('')}</div>
            <div class="studio-group studio-colours" role="group" aria-label="顏色">${FIRST.map(swatch).join('')}${more('studio-bar-colours')}</div>
            <div class="studio-group studio-size">${act('size-down', '細一點／小一點', '−')}<label id="studio-stroke-label"><span>粗細</span><input id="studio-stroke" type="number" min="1" max="200" aria-label="線的粗細"></label><label id="studio-font-label" hidden><span>字級</span><input id="studio-text-size" type="number" min="8" max="500" step="1" aria-label="文字大小"></label>${act('size-up', '粗一點／大一點', '＋')}${act('delete', '刪除選到的標記', icon('trash'), 'Delete', ' class="studio-danger"')}</div>
            <div class="studio-group studio-end"><button type="button" data-studio-pop="studio-more" ${named('更多', '箭頭、圓形、旋轉、存成圖片…')} aria-expanded="false">${icon('ellipsis')}</button><button type="button" class="studio-word" data-studio-action="cancel">取消</button><button type="button" class="studio-word studio-primary" data-studio-action="apply" ${named('完成', '放回筆記，以後還可以再改（Ctrl+Enter，或滑鼠側鍵前面那顆）')}>完成</button></div>
          </div>
          <div class="studio-workspace">
            <div id="studio-viewport" tabindex="0" aria-label="圖片，滾輪縮放"><div class="studio-space"><div id="studio-surface"><svg id="studio-artboard" xmlns="${NS}" tabindex="0" aria-label="可編輯圖片"><defs id="studio-assets"></defs><g id="studio-scene"></g><g id="studio-guides"></g><g id="studio-selection"></g></svg><textarea id="studio-text-editor" hidden wrap="off" maxlength="4000" spellcheck="false" aria-label="編輯物件文字"></textarea></div></div></div>
            <div id="studio-crop-bar" class="studio-float" hidden><span>拉邊或角調整</span><label>比例<select id="studio-crop-ratio">${RATIOS}</select></label>${row('整張', 'uncrop')}${row('取消', 'cancel-crop')}${row('完成裁切', 'finish-crop', ' class="studio-primary"')}</div>
            <div id="studio-discard" class="studio-float studio-notice" hidden><span>剛剛改的還沒放回筆記。</span>${row('繼續編輯', 'continue')}${row('放棄修改', 'discard')}</div>
            <div id="studio-status" class="studio-float" role="status" aria-live="polite" hidden></div>
            <aside id="studio-inspector" class="studio-inspector" aria-label="進階調整">${inspector()}</aside>
          </div>
          <div id="studio-more" class="studio-pop" hidden>
            <div class="studio-pop-grid">${rare.map(([tool, image, label]) => `<button type="button" data-studio-tool="${tool}">${icon(image)}${label}</button>`).join('')}
              ${row('左轉 90°', 'canvas-left')}${row('右轉 90°', 'canvas-right')}
              ${row('複製標記', 'duplicate')}${row('修改文字', 'edit-text')}
              ${row('多選', 'multi', ' aria-pressed="false"')}${row('換下一個標記', 'next-object')}
              ${row('存成 PNG', 'png')}${row('存成 JPG', 'jpg')}
              ${row('全螢幕', 'fullscreen', ' aria-pressed="false"')}${row('進階調整', 'inspector', ' aria-pressed="false"')}</div>
            <label class="studio-check"><input type="checkbox" id="studio-continuous">畫完留在同一個工具</label>
            <label class="studio-check"><input type="checkbox" id="studio-snap" checked>搬動時對齊其他標記</label>
            <div class="studio-zoom"><span>大小</span>${act('zoom-out', '縮小', '−')}<output id="studio-zoom-value">100%</output>${act('zoom-in', '放大', '＋')}${row('整張看', 'fit')}</div>
          </div>
          <div id="studio-colours" class="studio-pop" hidden><div class="studio-colour-row">${REST.map(swatch).join('')}<label class="studio-own-colour">＋ 自選<input id="studio-color" type="color" value="#ef4444"></label></div><div id="studio-color-memory" class="studio-color-memory"><div data-nie-memory-swatches></div><button type="button" data-nie-memory-manage>刪色</button><small data-nie-memory-status></small></div></div>
          <div id="studio-menu" class="studio-pop studio-menu" role="toolbar" aria-label="右鍵工具" hidden><div>${tools.map(toolButton).join('')}</div><div>${FIRST.map(swatch).join('')}${more('studio-menu-colours')}<span class="studio-split"></span>${act('size-down', '細一點／小一點', '−')}${act('size-up', '粗一點／大一點', '＋')}${act('edit-text', '修改文字', icon('keyboard'))}${act('delete', '刪除這個標記', icon('trash'), 'Delete', ' class="studio-danger"')}</div></div>
          <div id="studio-image-crop-panel" class="studio-crop-panel" hidden><h3>裁切圖片</h3><p>在原圖上拖曳選取要顯示的範圍，原圖會保留。</p><canvas id="studio-crop-preview" width="500" height="340" tabindex="0" aria-label="圖片裁切預覽"></canvas><div><label>比例<select id="studio-image-ratio">${RATIOS}</select></label>${row('顯示完整原圖', 'crop-reset')}${row('取消', 'crop-cancel')}${row('套用裁切', 'crop-apply', ' class="studio-primary"')}</div></div>
        </section>`;
    }
    /* 進階調整: numbers and settings for one mark or for the whole picture. */
    function inspector() {
        const number = (key, label) => `<label>${label}<input id="studio-${key}" type="number" step="1"></label>`;
        const weights = [[100, '極細'], [200, '特細'], [300, '細體'], [400, '一般'], [500, '中等'], [600, '半粗'], [700, '粗體'], [800, '特粗'], [900, '最粗']].map(([weight, label]) => `<option value="${weight}">${label}</option>`).join('');
        return `<section><button type="button" class="studio-inspector-close" data-studio-action="inspector" aria-label="關閉進階調整">×</button><h3 id="studio-property-title">整張圖片</h3><p id="studio-selection-help" class="studio-muted">選取標記後調整</p>
          <div id="studio-object-properties" hidden><label>名稱<input id="studio-name" type="text" maxlength="80"></label><div class="studio-property-grid">${[['x', 'X'], ['y', 'Y'], ['w', '寬度'], ['h', '高度'], ['angle', '角度']].map(([key, label]) => number(key, label)).join('')}<label>透明度<input id="studio-opacity" type="number" min="0" max="100" value="100"></label></div>
          <div id="studio-vector-properties"><div class="studio-property-grid"><label id="studio-dash-label">線條<select id="studio-dash"><option value="solid">實線</option><option value="dashed">虛線</option><option value="dotted">點線</option></select></label><label>填色<input id="studio-fill" type="color" value="#ffffff"></label><label><input id="studio-no-fill" type="checkbox" checked>無填色</label></div></div>
          <div id="studio-text-properties" hidden><h4>文字</h4><div class="studio-property-grid"><label>粗細<select id="studio-text-weight" aria-label="文字粗細">${weights}</select></label><label>字型<select id="studio-family"><option value="sans">黑體／無襯線</option><option value="serif">襯線字</option><option value="mono">等寬字</option></select></label><label><input id="studio-bold" type="checkbox">粗體</label><label><input id="studio-italic" type="checkbox">斜體</label><label>行距<input id="studio-line-height" type="number" min="0.8" max="3" step="0.1"></label><label>對齊<select id="studio-text-align"><option value="left">靠左</option><option value="center">置中</option><option value="right">靠右</option></select></label></div></div>
          <div id="studio-image-properties" hidden><h4>圖片調整</h4>${[['brightness', '亮度'], ['contrast', '對比'], ['saturation', '飽和度']].map(([key, label]) => `<label>${label}<input id="studio-${key}" type="range" min="0" max="200" value="100"><output id="studio-${key}-value">100</output></label>`).join('')}<div class="studio-button-grid">${row('裁切這張圖片', 'image-crop')}${row('還原圖片調整', 'image-reset')}</div></div>
          <h4>排列與對齊</h4><div class="studio-button-grid">${[['group', '群組'], ['ungroup', '解散群組'], ['flip-x', '水平翻轉'], ['flip-y', '垂直翻轉'], ['front', '置頂'], ['back', '置底'], ['align-left', '靠左'], ['align-center', '水平置中'], ['align-right', '靠右'], ['align-top', '靠上'], ['align-middle', '垂直置中'], ['align-bottom', '靠下'], ['distribute-x', '水平等距'], ['distribute-y', '垂直等距']].map(([name, label]) => row(label, name)).join('')}</div></div>
          <div id="studio-canvas-properties"><div class="studio-property-grid"><label>背景<input id="studio-background" type="color" value="#ffffff"></label><label><input id="studio-transparent" type="checkbox" checked>透明背景</label><label>角度<input id="studio-canvas-angle" type="number" step="1" value="0"></label></div><div class="studio-button-grid">${row('整張水平翻轉', 'canvas-flip-x')}${row('整張垂直翻轉', 'canvas-flip-y')}</div><h4>四周留白（像素）</h4><div class="studio-property-grid">${[['left', '左'], ['top', '上'], ['right', '右'], ['bottom', '下']].map(([key, label]) => `<label>${label}<input type="number" id="studio-padding-${key}" min="0" max="10000" value="0"></label>`).join('')}</div><div class="studio-button-grid">${row('更新留白', 'padding')}${row('還原整張原圖', 'reset')}</div><label>存成圖片的大小<select id="studio-export-scale" aria-label="匯出倍率"><option value="1">1×</option><option value="2">2×</option></select></label></div>
          <div class="studio-legacy-actions">${row('解鎖舊標記', 'unlock-all')}${row('顯示隱藏的標記', 'show-all')}</div></section>`;
    }
    /* A small window next to something: under it, otherwise above, beside, or as far as it fits. */
    function place(node, box, gap = 8) {
        const w = node.offsetWidth, h = node.offsetHeight, W = innerWidth, H = innerHeight, inside = (v, max) => Math.max(6, Math.min(v, max - 6));
        const middle = inside(box.left + box.width / 2 - w / 2, W - w), beside = inside(box.top + box.height / 2 - h / 2, H - h);
        const spots = [[middle, box.bottom + gap], [middle, box.top - gap - h], [box.right + gap, beside], [box.left - gap - w, beside]];
        const [left, top] = spots.find(([x, y]) => x >= 6 && y >= 6 && x + w <= W - 6 && y + h <= H - 6) || [inside(box.left + 14, W - w), inside(box.bottom - h - 14, H - h)];
        node.style.left = Math.round(left) + 'px'; node.style.top = Math.round(top) + 'px';
    }
    return {tools, markup, place};
})();

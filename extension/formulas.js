/* Google「AI 模式」: copying formulas (runs on Google's search pages, together with formulas.css).
 *  - One click on a formula selects it; it can also be the first or last thing of a longer selection.
 *  - Ctrl+C with only a formula selected: Google would copy its drawing and a text for screen readers
 *    （「cap C 下標 s s 下標結尾」）; here it becomes \(LaTeX\), which the notes site shows as a formula.
 *    With words around it Google itself does the same, so that is left alone.
 * Nothing on the page is read or sent; it only acts on Ctrl+C. */
(function () {
    'use strict';
    var ROOT = '[data-xpm-copy-root]', PIECE = '[data-xpm-latex]';
    var element = function (node) {return node && (node.nodeType === 1 ? node : node.parentElement);};
    function latexOf(root) {
        var own = root.getAttribute('data-xpm-latex');
        if (own && own.trim()) return own.trim();
        return [].filter.call(root.querySelectorAll(PIECE), function (n) {return !n.parentElement.closest(PIECE);})
            .map(function (n) {return n.getAttribute('data-xpm-latex');}).join(' ').replace(/\\hphantom\{\}\s*/g, '').trim();
    }
    /* The selected formulas, when nothing else is selected; otherwise an empty list. */
    function onlyFormulas(selection) {
        if (!selection || !selection.rangeCount || selection.isCollapsed) return [];
        var range = selection.getRangeAt(0), one = element(range.commonAncestorContainer); if (!one) return [];
        if (one.closest(ROOT)) return [one.closest(ROOT)];
        var roots = [].filter.call(one.querySelectorAll(ROOT), function (n) {return range.intersectsNode(n);});
        if (!roots.length) return [];
        var walker = document.createTreeWalker(one, NodeFilter.SHOW_TEXT);
        for (var n; (n = walker.nextNode());) {
            if (!range.intersectsNode(n) || n.parentElement.closest(ROOT + ',script,style')) continue;
            var from = n === range.startContainer ? range.startOffset : 0, to = n === range.endContainer ? range.endOffset : n.data.length;
            if (/[^\s\u200b\u2060\ufeff]/.test(n.data.slice(from, to))) return [];
        }
        return roots;
    }
    window.addEventListener('copy', function (event) {
        if (!event.clipboardData) return;
        var list = onlyFormulas(getSelection()).map(latexOf).filter(Boolean); if (!list.length) return;
        var text = list.map(function (tex) {return '\\(' + tex + '\\)';}).join(' '), box = document.createElement('span');
        box.textContent = text;
        event.clipboardData.setData('text/plain', text); event.clipboardData.setData('text/html', box.outerHTML);
        event.preventDefault(); event.stopImmediatePropagation();
    }, true);
    /* A selection that begins on a formula: the browser would drag the formula away like a picture. */
    window.addEventListener('dragstart', function (event) {
        var at = element(event.target); if (!at) return;
        var selection = getSelection(), range = selection.rangeCount ? selection.getRangeAt(0) : null;
        if (!at.closest(ROOT) && !(range && element(range.startContainer) && element(range.startContainer).closest(ROOT))) return;
        event.preventDefault(); event.stopImmediatePropagation();
    }, true);
})();

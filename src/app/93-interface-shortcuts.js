/* Source: 93-interface-shortcuts.js */
/* Shared note dialog shortcuts and lazy optional assets. */
    document.addEventListener('keydown', event => {
        if (event.key !== 'Escape') return;
        if (document.getElementById('noteLinkModal').classList.contains('active')) closeNoteLinkModal();
        else if (document.getElementById('tableCreateModal').classList.contains('active')) closeTableCreateModal();
        else if (document.getElementById('randomDrawModal').classList.contains('active')) closeRandomDrawModal();
        else if (document.getElementById('categoryAssignModal').classList.contains('active')) closeCategoryAssignModal();
        else if (document.getElementById('categoryOverviewModal').classList.contains('active')) closeCategoryOverviewModal();
        else if (document.getElementById('imageViewer').classList.contains('active')) closeImageViewer();
    });


/* Optional editor assets */
(function () {
    var sort = false;  // icons are local now (css/icons.css); only the optional sorter loads later
    document.addEventListener('pointerdown', function () {
        if (!sort && document.getElementById('noteModal').classList.contains('active')) { sort = true; var script = document.createElement('script'); script.async = true; script.src = 'assets/sortable/Sortable.min.js?v=' + encodeURIComponent(window.NOTE_SITE_CONFIG?.release || '');   // (MIT; the site's own copy since v65)
            script.onload = function () { setupPreviewSorting(); }; document.head.appendChild(script); }
    }, {capture:true});
}());


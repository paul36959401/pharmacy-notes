/* 「↩ 回 87」 (v60): after a jump (第一頁／最後一頁, a typed page number, search, 分類, 備忘錄, a link, a new note, a long hold on
 * the page buttons) one click goes back to the page he was reading. The small button stands OUTSIDE the bottom bar and is
 * absolutely positioned, so no other button ever moves. The lower side button of the mouse does the same (10-notes-and-filters.js).
 * Only places in the whole list are remembered (a note id, not a number), only in this tab, newest first. */
const noteReturn=(()=>{
    'use strict';
    const MAX=10,STAY=4000,FAR=5,KEEP_MS=30*60000,KEEP_TURNS=30;
    let now=null,since=0,landed=false,places=[],turns=0;
    const pageOf=id=>{const index=notesData.findIndex(note=>String(note.id)===id);return index<0?-1:now?.size?Math.floor(index/now.size):index;};
    function remember(place){
        // Looked at for a moment only, on the way (last page → first page): the place before that still counts.
        if(landed&&Date.now()-since<STAY&&places.length)return;
        places=[...places.filter(p=>p.id!==place.id),{id:place.id,at:Date.now()}].slice(-MAX);turns=0;
    }
    /* Called by the page list for everything it is about to show. */
    function shown(next){
        const previous=now;now=next;
        if(!next.normal){if(previous?.normal&&previous.id)remember(previous);if(previous?.normal){since=Date.now();landed=true;}return;}
        if(!previous||!previous.normal){since=Date.now();landed=true;arrived();return;}
        if(!next.id||!next.size||next.size!==previous.size||next.page===previous.page||next.id===previous.id)return;
        const was=pageOf(previous.id);
        if(was<0||Math.abs(next.page-previous.page)<=1||Math.abs(next.page-was)<=1){since=Date.now();landed=false;if(++turns>KEEP_TURNS)places=[];}
        else {remember(previous);since=Date.now();landed=true;}
        arrived();
    }
    function arrived(){if(places.length&&pageOf(places.at(-1).id)===now.page)places.pop();}
    /* A page button or A／D held down for a while is a jump too. */
    function flipped(from,page){
        if(!from?.normal||!from.id||!now?.normal||Math.abs(page-from.page)<FAR)return;
        landed=false;remember(from);arrived();
    }
    const last=()=>{
        while(places.length&&(Date.now()-places.at(-1).at>KEEP_MS||pageOf(places.at(-1).id)<0))places.pop();
        return places.at(-1)||null;
    };
    function back(){
        const place=last();if(!place||document.querySelector('.container').inert)return false;
        places.pop();
        const kept=places;places=[];   // going back is not a jump itself
        if(now?.normal&&now.size)noteBrowse.goTo(pageOf(place.id));
        else {noteLong.leave(true);resetFiltersForNoteJump();noteBrowse.requestReveal(place.id);filterNotes();if(now?.size===1)noteBrowse.toStart(true);else locateNote(place.id);}
        places=kept;landed=false;since=Date.now();arrived();paint();noteSearchNavigation.layoutDock();
        return true;
    }
    function paint(){
        const button=document.getElementById('dock-return');if(!button)return;
        const place=last(),page=place?pageOf(place.id):-1;
        button.hidden=!place;
        if(!place)return;
        const note=resolveLinkedNote(place.id),title=note?(cleanNoteTitle(note.title||'')||notePlainText(note.text||'').replace(/\s+/g,' ').trim()).slice(0,24):'';
        const number=String(page+1);
        if(button.querySelector('b').textContent!==number)button.querySelector('b').textContent=number;
        button.setAttribute('aria-label','回到剛才的第 '+number+' 頁');button.dataset.toolLabel='回到剛才的第 '+number+' 頁';
        button.dataset.toolDetail=(title?title+'\n':'')+'滑鼠側鍵（後面那顆）也可以';
    }
    return {shown,flipped,back,paint,here:()=>now&&{...now}};
})();

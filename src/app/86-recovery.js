/* Source: 86-recovery.js */
/* 垃圾桶 and 筆記版本: two tabs of the window 紀錄與還原 (98-records.js).
 * Recovery entries are independent catalog records, so large libraries stay pageable. */
function isRecoveryCarrier(value) { return value?._type === 'system-recovery' && String(value.id || '').startsWith(NOTE_RECOVERY_ID + ':'); }

const noteRecovery = (() => {
    const day = 86400000, trashDays = 30, tombstoneDays = 90, maxVersions = 200, perNote = 10, keepOtherDays = 60, maxOther = 100;
    let entries = [], initialized = false, selected = null, tab = 'trash', only = null, busy = false, panel = null;
    const uid = () => crypto.randomUUID?.() || Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    const time = entry => Date.parse(entry.updatedAt || entry.capturedAt) || 0;
    const copy = value => JSON.parse(JSON.stringify(value));
    function trim() {
        const now = Date.now(), byNote = new Map(); let total = 0, others = 0;
        entries.sort((a,b)=>time(b)-time(a));
        for (const entry of entries) {
            if (entry.removedAt) continue;
            // The other device's text of a note both changed: not pushed out by ordinary versions.
            if (entry.source === 'sync-conflict' && now-Date.parse(entry.capturedAt)<keepOtherDays*day && others<maxOther) {others++;continue;}
            const count = byNote.get(String(entry.noteId)) || 0;
            const expired = entry.kind === 'trash' ? now-Date.parse(entry.capturedAt)>trashDays*day : count>=perNote || total>=maxVersions;
            if (expired) { entry.removedAt=new Date(now).toISOString();entry.updatedAt=entry.removedAt;delete entry.snapshot;delete entry.categories; }
            else if (entry.kind==='version') {byNote.set(String(entry.noteId),count+1);total++;}
        }
        entries=entries.filter(entry=>!entry.removedAt || now-Date.parse(entry.removedAt)<tombstoneDays*day);
    }
    function load(carriers) {
        const found = new Map();
        for (const carrier of carriers || []) {
            const entry=carrier?.record;
            if (!entry || typeof entry.id!=='string' || !/^[a-zA-Z0-9-]{1,100}$/.test(entry.id) || !['trash','version'].includes(entry.kind) || !Number.isFinite(Date.parse(entry.capturedAt))) continue;
            if (!entry.removedAt && (!entry.snapshot || !['string','number'].includes(typeof entry.snapshot.id))) continue;
            const value=copy(entry);if(value.snapshot)value.snapshot=noteSafeContent.note(value.snapshot);
            const old=found.get(value.id);if(!old||time(value)>time(old))found.set(value.id,value);
        }
        entries=[...found.values()];trim();updateBadge();
    }
    function carriers() {trim();return entries.map(record=>({id:NOTE_RECOVERY_ID+':'+record.id,_type:'system-recovery',record:copy(record)}));}
    function capture(note, kind, reason) {
        const snapshot=notePersistence.snapshot(note);
        const latest=entries.find(entry=>!entry.removedAt&&entry.kind===kind&&entry.noteId===note.id);
        if (kind==='version'&&latest&&JSON.stringify(latest.snapshot)===JSON.stringify(snapshot)) return latest;
        const now=new Date().toISOString(),entry={id:uid(),noteId:note.id,kind,capturedAt:now,updatedAt:now,reason,snapshot,index:notesData.indexOf(note),categories:getNoteCategoryIds(note).map(getCategoryById).filter(Boolean).map(copy)};
        entries.unshift(entry);trim();updateBadge();return entry;
    }
    function beforeEdit(note, session) {
        if (!note) return;
        if (!session || !session.versionRecorded || Date.now()-(session.lastVersionAt||0)>=300000) {
            capture(note,'version','編輯前的內容');
            if(session){session.versionRecorded=true;session.lastVersionAt=Date.now();}
        }
    }
    /* Both devices changed the same line of this note: keep the other device's whole note too. */
    function keepOther(note) {const entry=capture(note,'version','兩邊改到同一段：這是另一份，原筆記保留這台裝置的內容');entry.source='sync-conflict';return entry;}
    function trash(note) {return capture(note,'trash','刪除前的完整內容');}
    const count = (kind, noteId = null) => entries.filter(entry => entry.kind === kind && !entry.removedAt && (noteId == null || String(entry.noteId) === String(noteId))).length;
    function updateBadge() {
        const badge = document.getElementById('records-trash-count'), number = count('trash');
        if (badge) badge.textContent = number ? '（' + number + '）' : '';
    }
    /* noteId: only the entries of this note (from 編輯紀錄). */
    function show(nextTab, noteId = null) {
        tab = nextTab; only = noteId; selected = null;
        panel.querySelector('[data-recovery-filter]').value = ''; panel.querySelector('[data-recovery-message]').textContent = '';
        render();
    }
    function render() {
        updateBadge();
        const dialog=panel;if(!dialog||noteRecords.tab()!==tab)return;
        const term=normalizeSearchText(dialog.querySelector('[data-recovery-filter]').value);
        const chip=dialog.querySelector('[data-recovery-only]'),own=only==null?null:entries.find(entry=>!entry.removedAt&&entry.kind===tab&&String(entry.noteId)===String(only));
        chip.hidden=only==null;if(only!=null)chip.textContent='只看「'+((own?.snapshot?.title||notePlainText(own?.snapshot?.text||'').trim()).slice(0,16)||'這則筆記')+'」 ✕';
        const visible=entries.filter(entry=>!entry.removedAt&&entry.kind===tab&&(only==null||String(entry.noteId)===String(only))&&(!term||normalizeSearchText((entry.snapshot?.title||'')+' '+notePlainText(entry.snapshot?.text||'')).includes(term)));
        const list=dialog.querySelector('[data-recovery-list]');list.replaceChildren();
        for(const entry of visible){
            const button=document.createElement('button');button.type='button';button.className='note-recovery-entry';button.dataset.recoveryEntry=entry.id;
            button.setAttribute('aria-pressed',String(selected===entry.id));
            const title=document.createElement('strong');title.textContent=entry.snapshot?.title||notePlainText(entry.snapshot?.text||'').slice(0,50)||'圖片筆記';
            const detail=document.createElement('small');detail.textContent=new Date(entry.capturedAt).toLocaleString('zh-TW')+' · '+entry.reason;
            button.append(title,detail);list.append(button);
        }
        if(!visible.length)list.textContent=tab==='trash'?'垃圾桶沒有符合的筆記。':'沒有符合的版本。新版本會在內容修改時開始保留。';
        if(!visible.some(entry=>entry.id===selected))selected=visible[0]?.id||null;
        list.querySelectorAll('[data-recovery-entry]').forEach(button=>button.setAttribute('aria-pressed',String(button.dataset.recoveryEntry===selected)));
        const entry=entries.find(item=>item.id===selected&&!item.removedAt),preview=dialog.querySelector('[data-recovery-preview]');preview.replaceChildren();
        dialog.querySelector('[data-recovery-restore]').disabled=!entry||busy;
        dialog.querySelector('[data-recovery-remove]').disabled=!entry||busy;
        if(entry){
            const title=document.createElement('h3');title.textContent=entry.snapshot.title||'未命名筆記';preview.append(title);
            const content=document.createElement('div');content.className='note-recovery-text';content.innerHTML=sanitizeNoteHtml(entry.snapshot.text);
            content.querySelectorAll('img').forEach(image=>{const label=document.createElement('span');label.className='note-recovery-image-label';label.textContent='〔圖片會隨筆記還原〕';image.replaceWith(label);});
            preview.append(content);
            const gallery=entry.snapshot.images?.length||(entry.snapshot.image?1:0);
            if(gallery){const label=document.createElement('p');label.textContent='另有 '+gallery+' 張圖片會一併還原。';preview.append(label);}
        }
    }
    async function restore(id=selected) {
        const entry=entries.find(item=>item.id===id&&!item.removedAt);if(!entry||busy)return false;
        if(previewModeBlocksEditing())return false;
        if(notePersistence.hasOpenEditor()){alert('請先儲存並關閉目前編輯的筆記，再進行還原。');return false;}
        busy=true;render();
        const status=panel.querySelector('[data-recovery-message]');if(status)status.textContent='正在準備完整內容與圖片…';
        try{
            const restored=await notePersistence.restoreSnapshot(entry.snapshot);
            for(const category of entry.categories||[])if(!getCategoryById(category.id))categoryDefinitions.push({id:String(category.id),name:String(category.name).slice(0,30),abbr:normalizeCategoryAbbr(category.abbr,category.name),color:normalizeCategoryColor(category.color)});
            const current=resolveLinkedNote(entry.noteId);
            if(entry.kind==='version'&&current){capture(current,'version','還原其他版本前的內容');restored.id=current.id;notesData[notesData.indexOf(current)]=restored;}
            else {if(current)restored.id='restored-'+uid();notesData.splice(Math.max(0,Math.min(notesData.length,entry.index??notesData.length)),0,restored);}
            restored.updatedAt=new Date().toISOString();
            if(entry.kind==='trash'){entry.removedAt=new Date().toISOString();entry.updatedAt=entry.removedAt;delete entry.snapshot;delete entry.categories;}
            addHistoryRecord('還原',restored,entry.kind==='trash'?'從垃圾桶還原':'還原筆記版本');
            autoSave(100);updateCategoryUi();noteBrowse.requestReveal(restored.id);filterNotes();
            if(status)status.textContent='已還原到筆記，正在自動同步。';showPreviewModeToast('已還原筆記，修改會自動同步。');return true;
        }catch(error){if(status)status.textContent='還原未完成：'+error.message;return false;}
        finally{busy=false;render();}
    }
    function remove() {
        const entry=entries.find(item=>item.id===selected&&!item.removedAt);if(!entry||busy)return;
        if(previewModeBlocksEditing())return;
        if(!confirm('確定移除此'+(entry.kind==='trash'?'垃圾桶項目':'版本')+'？這不會刪除目前的筆記。'))return;
        entry.removedAt=new Date().toISOString();entry.updatedAt=entry.removedAt;delete entry.snapshot;delete entry.categories;autoSave(100);render();
    }
    function initialize() {
        if(initialized)return;initialized=true;
        panel=document.getElementById('records-recovery');
        panel.addEventListener('click',event=>{const target=event.target.closest('button');if(!target)return;if(target.hasAttribute('data-recovery-only')){only=null;render();}if(target.dataset.recoveryEntry){selected=target.dataset.recoveryEntry;render();}if(target.hasAttribute('data-recovery-restore'))void restore();if(target.hasAttribute('data-recovery-remove'))remove();});
        panel.querySelector('[data-recovery-filter]').addEventListener('input',render);
        updateBadge();
    }
    return {initialize,load,carriers,beforeEdit,keepOther,trash,show,count,restore,render,isBusy:()=>busy,entries:()=>copy(entries)};
})();


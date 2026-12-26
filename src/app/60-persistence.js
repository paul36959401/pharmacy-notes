/* Source: 60-persistence.js */
    // 草稿、離線快取與雲端佇列分開保存；讀取失敗時絕不以空陣列覆蓋雲端。
    const notePersistence = (() => {
        const $ = id => document.getElementById(id);
        const tokenPrefix = 'note-local-asset:';
        let hash = 2166136261;
        for (const c of (noteDriveBoot.workspace||noteDriveBoot.appUrl||SCRIPT_URL)) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619);
        const scope = 'pharmacy-notes-drive-v2-' + noteDriveBoot.book + '-' + (hash >>> 0).toString(36);
        const tailKey = scope + ':draft';
        const assets = new Map(), byValue = new Map(), pendingAssets = new Map(), htmlCache = new WeakMap(), imageCache = new WeakMap(), packedNoteCache=new WeakMap();
        let db = null, dbError = '', localError = '', cloudError = '', loading = true, ready = false, dirty = false, running = false;
        let workspace = [], base = [], draft = null, stamp = 0, durableStamp = 0, seq = 0, ackSeq = 0, savingLocal = false;
        let captureTimer = null, checkpointTimer = null, syncTimer = null, retryTimer = null, retryCount = 0, firstDirtyAt = 0;
        let editSession = null, restoring = false, ending = false, lastCloudAt = '', lastLocalAt = '', tailSafe = false;
        let firstCaptureAt = 0, firstCheckpointAt = 0, tailStamp = -1, tailTimer = null;
        let initialized = false, lastStatus = '', lastDetailTimes = '', viewError = '', editorPending = false, capturePending = false;
        let cloudStage = '', uploadBytes = 0, originalUploadBytes = 0;
        const comparisonCache = new WeakMap();
        let chunkProgress = null;
        let cloudVerified = false, lastContentAt = '', upgradePending = false;
        let syncFinished = Promise.resolve();
        // The cloud version that `base` is the content of: {revision, lineage}.
        let baseHead = null, lastSyncAt = 0, openedSyncMs = 0, lastSaveMs = 0;
        const chunkCloud = createNoteChunkCloud({endpoint: SCRIPT_URL, space: scope,
            getAsset: id => assets.get(id),
            loadAsset: async id => {if(!db)return undefined;const value=await request(db.transaction('assets').objectStore('assets').get(id));if(typeof value==='string'){assets.set(id,value);byValue.set(value,id);}return value;},
            installAsset: (id,value) => { if (assets.get(id)!==value) {assets.set(id,value);pendingAssets.set(id,value);} byValue.set(value,id);void persist(); },
            progress: value => {chunkProgress=value;cloudStage=value.phase;uploadBytes=value.bytes;status();},
            isBusy:()=>running||dirty||editorPending
        });
        const uid = () => crypto.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
        const request = req => new Promise((resolve,reject) => { req.onsuccess=()=>resolve(req.result); req.onerror=()=>reject(req.error); });
        const transaction = tx => new Promise((resolve,reject) => { tx.oncomplete=resolve; tx.onerror=tx.onabort=()=>reject(tx.error || new Error('本機寫入未完成')); });
        const stampNow = () => stamp = Math.max(Date.now(), stamp + 1);
        const nextTask = () => new Promise(resolve => setTimeout(resolve, 0));   // lets a waiting keystroke through
        async function sliced(items,fn){let start=performance.now();for(const item of items){fn(item);if(performance.now()-start>12){await nextTask();start=performance.now();}}}
        function asset(value) {
            if (!value) return value;
            let id=byValue.get(value);
            if (!id) { id=uid(); byValue.set(value,id); assets.set(id,value); pendingAssets.set(id,value); }
            return tokenPrefix+id;
        }
        function resolveAsset(value) {
            if (typeof value !== 'string' || !value.startsWith(tokenPrefix)) return value;
            const found=assets.get(value.slice(tokenPrefix.length));
            if (found == null && chunkCloud.hasRemoteAsset(value.slice(tokenPrefix.length))) return value;
            if (found == null) throw new Error('部分圖片草稿尚未完整寫入，已保留可用的備份');
            return found;
        }
        function packImages(clone, original = null) {
            const originals=original?.querySelectorAll?original.querySelectorAll('img'):original;   // an element, or its pictures
            clone.querySelectorAll('img').forEach((img,index)=>{
                const real=originals?.[index] || img;
                let cache=imageCache.get(real); if (!cache) { cache={}; imageCache.set(real,cache); }
                for (const name of ['src','data-note-image-edit']) {
                    const value=real.getAttribute(name);
                    if (!value || value.startsWith(tokenPrefix) || (name==='src' && !value.startsWith('data:'))) continue;
                    if (cache[name]?.value !== value) cache[name]={value,token:asset(value)};
                    img.setAttribute(name,cache[name].token);
                }
            });
        }
        function unpackHtml(html) {
            if (!html?.includes(tokenPrefix)) return html || '';
            // token 僅由本程式寫入屬性值；替換時保留 HTML 屬性跳脫。
            return html.replace(/note-local-asset:([a-zA-Z0-9-]+)/g,(_,id)=>{
                const value=assets.get(id); if(value==null && chunkCloud.hasRemoteAsset(id))return tokenPrefix+id;
                if (value==null) throw new Error('部分圖片草稿尚未完整寫入');
                return escapeAttribute(value);
            });
        }
        function sameShape(a,b){
            if(a===b)return true;if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
            const ak=Object.keys(a),bk=Object.keys(b);if(ak.length!==bk.length)return false;for(let i=0;i<ak.length;i++)if(ak[i]!==bk[i]||!sameShape(a[ak[i]],b[bk[i]]))return false;return true;
        }
        const packedTextCache=new Map();let packedTextSize=0;
        function rememberPackedText(source,text){
            if(source.length>2*1024*1024)return;
            if(packedTextCache.has(source)){packedTextSize-=source.length+packedTextCache.get(source).length;packedTextCache.delete(source);}
            packedTextCache.set(source,text);packedTextSize+=source.length+text.length;
            while(packedTextCache.size>8000||packedTextSize>48*1024*1024){const key=packedTextCache.keys().next().value;packedTextSize-=key.length+packedTextCache.get(key).length;packedTextCache.delete(key);}
        }
        function copyShape(value){if(!value||typeof value!=='object')return value;return Array.isArray(value)?value.map(copyShape):Object.fromEntries(Object.entries(value).map(([key,v])=>[key,copyShape(v)]));}
        function packNote(note) {
            if (isRecoveryCarrier(note)) return JSON.parse(JSON.stringify({...note,record:{...note.record,...(note.record.snapshot?{snapshot:packNote(note.record.snapshot)}:{})}}));
            const prior=packedNoteCache.get(note);if(prior&&sameShape(note,prior.source))return copyShape(prior.packed);
            const packed={...note};
            if (note.text) {
                let cached=htmlCache.get(note);
                if (!cached || cached.source!==note.text) {
                    // Same text → same packed text. Notes read back from the cloud are new objects each
                    // time, so look the text up by its content instead of parsing every note again.
                    let text=packedTextCache.get(note.text);
                    if(text===undefined){
                        const before=assets.size;
                        const t=document.createElement('template');t.innerHTML=sanitizeNoteHtml(note.text);packImages(t.content);text=t.innerHTML;
                        if(assets.size===before)rememberPackedText(note.text,text);
                    }else{packedTextCache.delete(note.text);packedTextCache.set(note.text,text);}
                    cached={source:note.text,text};htmlCache.set(note,cached);
                }
                packed.text=cached.text;
            }
            if (Array.isArray(note.images)) packed.images=note.images.map(src=>typeof src==='string'&&src.startsWith('data:')?asset(src):src);
            if (note.image?.startsWith?.('data:')) packed.image=asset(note.image);
            if (note.galleryImageEdits) packed.galleryImageEdits=Object.fromEntries(Object.entries(note.galleryImageEdits).map(([k,v])=>[k,typeof v==='string'&&v.startsWith(tokenPrefix)?v:asset(JSON.stringify(v))]));
            const result=JSON.parse(JSON.stringify(packed));packedNoteCache.set(note,{source:copyShape(note),packed:copyShape(result)});return result;
        }
        function unpackNote(note) {
            if (isRecoveryCarrier(note)) return {...note,record:{...note.record,...(note.record.snapshot?{snapshot:unpackNote(note.record.snapshot)}:{})}};
            const n={...note}; if (n.text) n.text=unpackHtml(n.text);
            if (Array.isArray(n.images)) n.images=n.images.map(resolveAsset);
            if (n.image) n.image=resolveAsset(n.image);
            if (n.galleryImageEdits) n.galleryImageEdits=Object.fromEntries(Object.entries(n.galleryImageEdits).map(([k,v])=>[k,typeof v==='string'?(resolveAsset(v).startsWith(tokenPrefix)?v:JSON.parse(resolveAsset(v))):v]));
            return n;
        }
        const packPayload = () => buildSavePayload().map(packNote);
        const unpackPayload = payload => payload.map(unpackNote);
        const same = (a,b) => a===b || sameShape(a,b) || JSON.stringify(a)===JSON.stringify(b);
        const stable = value => JSON.stringify(value, (_,v) => v && typeof v==='object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])) : v);
        function comparable(note) {
            if (!note) return '';
            if (comparisonCache.has(note)) return comparisonCache.get(note);
            const n=unpackNote(note);
            if (n.text?.includes('<img')) {
                const t=document.createElement('template');t.innerHTML=n.text;
                for(const img of t.content.querySelectorAll('img')) {
                    const metadata=JSON.parse(img.getAttribute('data-note-image-edit'));
                    const identity=noteImageEditor.imageIdentity(img.getAttribute('src'),metadata);
                    img.setAttribute('src',identity?.key || noteImageEditor.sourceKey(img.getAttribute('src')||''));
                    if(identity&&!identity.plain)img.setAttribute('data-note-image-edit',stable({doc:identity.doc}));
                    else if(identity?.plain)img.removeAttribute('data-note-image-edit');
                }
                n.text=t.innerHTML;
            }
            if(n.galleryImageEdits||['images','galleryImages','pastedImages','uploadedImages','imageUrls'].some(name=>n[name]?.length)||n.image) {
                const edits={...n.galleryImageEdits};
                for(const name of ['images','galleryImages','pastedImages','uploadedImages','imageUrls','image']) {
                    const sources=name==='image'?[n.image]:n[name];if(!Array.isArray(sources))continue;
                    const values=sources.map(src=>{if(!src)return src;const key=noteImageEditor.galleryKey(src),metadata=edits[key],identity=noteImageEditor.imageIdentity(src,metadata);if(identity)delete edits[key];return 'note-comparable:'+stable({source:identity?.key||noteImageEditor.sourceKey(src),doc:identity&&!identity.plain?identity.doc:null});});
                    n[name]=name==='image'?values[0]:values;
                }
                n.galleryImageEdits=edits;
            }
            const result=stable(packNote(n));comparisonCache.set(note,result);return result;
        }
        function sameNote(a,b) {
            if(same(a,b))return true;
            try{return comparable(a)===comparable(b);}catch(_){return false;}
        }
        function matchesStoredNote(expected,actual) {
            if(!actual)return false;
            if(expected===actual||sameShape(expected,actual)||JSON.stringify(expected)===JSON.stringify(actual))return true;
            return Object.keys(expected).every(key=>stable(expected[key])===stable(actual[key]));
        }
        /* 「這台 812 則・雲端 812 則」: lets the owner see at a glance that nothing is missing. */
        const waitingNews=()=>remoteNews?remoteNews.added.length+remoteNews.changed.size:0;
        function countLine(at){
            const time=Math.max(Date.parse(lastCloudAt)||0,lastCheckOk),lines=[];
            if(cloudCount!=null)lines.push('這台 '+notesData.length+' 則・雲端 '+cloudCount+' 則');
            const waiting=waitingNews();if(waiting)lines.push('雲端有 '+waiting+' 則新的或改過的，按「更新畫面」就會出現');
            if(time)lines.push('最後確認：'+at(time));
            return lines.join('\n');
        }
        function status() {
            const protectedLocal=(tailSafe || durableStamp>=stamp)&&!capturePending;
            const imageDraft=typeof noteImageEditor!=='undefined'&&noteImageEditor.isOpen();
            const matched=cloudVerified&&ready&&seq===ackSeq&&!dirty&&!running&&!editorPending&&!capturePending&&!imageDraft;
            let text,kind;
            if (loading) { text=workspace.length?'已載入本機備份 · 背景檢查雲端':'正在讀取雲端…';kind='syncing'; }
            else if (viewError) {text='雲端已連線 · 畫面更新異常';kind='error';}
            else if (localError) {text='本機備份未完成';kind='error';}
            else if (cloudError) {text=stamp>0?(protectedLocal?'已存本機 · 雲端待重試':'雲端待重試 · 本機儲存中'):'雲端讀取失敗 · 待重試';kind='error';}
            else if (imageDraft) {text='圖片編輯中 · 尚未套用到雲端';kind='syncing';}
            else if (dirty || running || editorPending || capturePending) {const phase=cloudStage==='合併另一邊的修改'?'合併另一邊的修改…':cloudStage==='等另一台裝置先存'?'等另一台裝置先存…':cloudStage==='整理圖片資料'?'整理圖片…':cloudStage==='上傳筆記'?'上傳雲端中…':cloudStage==='確認雲端已保存內容'?'確認雲端內容…':'同步中…';text=protectedLocal?'已存本機 · '+phase:'正在儲存…';kind='syncing';}
            else if (matched) {text='雲端同步完成 · 已確認內容一致';kind='success';}
            else {text='已存本機 · 等待雲端內容確認';kind='syncing';}
            const key=kind+text;
            if (lastStatus!==key) {setSyncStatus(kind,text);lastStatus=key;}
            const hint=$('note-autosave-hint');
            if (hint) {
                const msg=imageDraft?'圖片編輯草稿會保留；套用圖片後自動同步。':`${protectedLocal?'本機草稿已儲存':'正在保存草稿…'}${cloudError?' · 雲端連線後會自動重試':dirty||running?' · 等待雲端同步':' · 編輯會自動儲存，關閉不會捨棄修改'}`;
                if (hint.textContent!==msg) hint.textContent=msg;
            }
            const headline=$('sync-detail-headline'),plain=$('sync-detail-plain');
            if (headline) {
                const at=t=>t?new Date(t).toLocaleTimeString('zh-TW',{hour:'numeric',minute:'2-digit',second:'2-digit'}):'';
                const [h,p]=loading?['正在讀取雲端…','先顯示這台裝置上的筆記，雲端讀完會自動更新。']
                    :kind==='error'&&/合併/.test(String(cloudError))?['⟳ 正在合併其他裝置的修改…','內容已經存在這台裝置，合併完成後會自動存到雲端。']
                    :kind==='error'?['⚠ 雲端暫時存不進去',(protectedLocal?'內容已經安全存在這台裝置，':'')+'網路恢復後會自動重試，也可以按「立即重試」。']
                    :imageDraft?['圖片編輯中','按圖片編輯的「完成」後，就會自動存到雲端。']
                    :matched?['✓ 全部已存到雲端',countLine(at)]
                    :['⟳ 正在存到雲端…',protectedLocal?'已經先存在這台裝置，不會遺失。':'正在保存，請稍候。'];
                if (headline.textContent!==h) headline.textContent=h;
                if (plain.textContent!==p) plain.textContent=p;
                headline.dataset.kind=kind;
                const retry=$('sync-retry'); if (retry) retry.hidden=matched||loading;
                const show=$('sync-news'); if (show) show.hidden=!matched||!waitingNews();
            }
            const detail=$('sync-detail-message');
            const detailText=viewError || localError || cloudError || (imageDraft?'圖片修改目前是本機草稿，套用到筆記後才會上傳雲端。':cloudStage?cloudStage+'…':loading?'正在檢查筆記文字更新，圖片會按需要讀取。':matched?'已重新讀取雲端內容並確認與目前筆記一致。':'目前內容尚未確認全部存到雲端；本機草稿會保留。');
            if (detail && detail.textContent!==detailText) detail.textContent=detailText;
            const size=$('sync-detail-size');
            const sizeText=chunkProgress?`本次新增傳輸 ${(uploadBytes/1000000).toFixed(2)} MB；${chunkProgress.phase}。原圖與畫記另外保存，不隨整本筆記重送。`:'Google Drive 私人儲存：文字與預覽優先，編輯或放大時才讀取原圖。';
            if(size && size.textContent!==sizeText)size.textContent=sizeText;
            const times=$('sync-detail-times');
            const timesKey=JSON.stringify([openedSyncMs,lastSaveMs,matched,imageDraft,lastContentAt,lastCloudAt,lastLocalAt]);
            if (times && timesKey!==lastDetailTimes) {lastDetailTimes=timesKey;times.textContent=`${openedSyncMs?'這次開網頁：'+(openedSyncMs/1000).toFixed(1)+' 秒同步完成\n':''}${lastSaveMs?'上次存檔：'+(lastSaveMs/1000).toFixed(1)+' 秒確認存進雲端\n':''}內容狀態：${matched?'已確認與雲端一致':imageDraft?'圖片草稿尚未套用':'尚待確認／同步'}\n最近內容修改：${lastContentAt?new Date(lastContentAt).toLocaleString('zh-TW'):'本次尚無內容修改'}\n雲端讀回確認：${lastCloudAt?new Date(lastCloudAt).toLocaleString('zh-TW'):'尚未確認'}\n本機快取寫入：${lastLocalAt?new Date(lastLocalAt).toLocaleTimeString('zh-TW'):'尚未完成'}（快取時間不代表有新的未同步內容）`;}

        }
        function installUi() {
            if ($('sync-details')) return;
            $('sync-status').tabIndex=0;
            document.body.insertAdjacentHTML('beforeend','<div id="sync-details" hidden><strong id="sync-detail-headline" class="sync-headline">自動儲存狀態</strong><p id="sync-detail-plain" class="sync-plain"></p><details class="sync-more"><summary>詳細資訊</summary><p id="sync-detail-message"></p><p id="sync-detail-size"></p><small id="sync-detail-times"></small></details><div class="sync-detail-actions"><button type="button" id="sync-news" hidden>更新畫面</button><button type="button" id="sync-retry">立即重試</button><button type="button" id="sync-backup">下載完整備份</button><button type="button" id="sync-text-backup">下載純文字備份</button><button type="button" id="sync-detail-close">關閉</button></div></div>');
            const toggle=()=>{$('sync-details').hidden=!$('sync-details').hidden;status();positionToolbarSyncDetails();};
            $('sync-status').addEventListener('click',toggle);$('sync-status').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle();}});
            $('sync-detail-close').onclick=()=>$('sync-details').hidden=true;
            $('sync-retry').onclick=()=>{capture();checkpoint();clearTimeout(retryTimer);retryCount=0;void synchronize(true);};
            $('sync-news').onclick=()=>void showCloudVersion();
            $('sync-backup').onclick=downloadBackup;
            $('sync-text-backup').onclick=downloadTextBackup;
        }
        let imageObserver=null,noteObserver=null,activeImageLoads=0,imageGeneration=0,scanTimer=null,warmTimer=null,warmingActive=false;
        let lookahead=Math.max(2400,innerHeight*3),scrollDirection=1,lastScrollY=scrollY,lastScrollTime=performance.now(),warmCursor=0,warmBytes=0,warmCount=0;
        let observerMargin='',warmIds=[];
        const queuedImages=new Map(),imageLoads=new WeakMap(),preparedImages=new Set(),preparedNotes=new Set(),nearNotes=new Set(),loadedImages=new Set();
        const imageSlots=new WeakMap(),recentImageSizes=new Map();
        const imageId=image=>image.dataset.cloudAsset||image.dataset.cloudOriginal;
        const validImageSize=size=>size&&Number.isFinite(size.width)&&Number.isFinite(size.height)&&size.width>0&&size.height>0;
        function readerImageSize(image,id){
            const cloud=chunkCloud.dimensions(id);
            if(validImageSize(cloud))return cloud;
            const remembered=recentImageSizes.get(id);if(remembered)return remembered;
            const attrs={width:Number(image.getAttribute('width')),height:Number(image.getAttribute('height'))};
            return validImageSize(attrs)?attrs:null;
        }
        function imageSlotChanged(image,size){
            const current=imageSlots.get(image);
            return validImageSize(size)&&(current?.width!==size.width||current?.height!==size.height);
        }
        function reserveImageSlot(image,size){
            imageSlots.set(image,size);image.dataset.readerImageSized='1';
            image.style.setProperty('--reader-image-width',size.width+'px');
            image.style.aspectRatio=size.width+'/'+size.height;
            if(!image.hasAttribute('width'))image.setAttribute('width',size.width);
            if(!image.hasAttribute('height'))image.setAttribute('height',size.height);
        }
        function readerLineAt(list){
            const bounds=list.getBoundingClientRect(),dock=document.getElementById('note-reader-dock')||document.getElementById('note-page-dock');
            const headerBottom=Math.max(0,document.querySelector('.top-bar')?.getBoundingClientRect().bottom||0);
            // Leave a newly opened page at its start until the reader scrolls into it.
            if(bounds.top>=headerBottom-1)return null;
            const top=headerBottom;
            const bottom=Math.min(innerHeight,bounds.bottom,dock&&!dock.hidden?dock.getBoundingClientRect().top:innerHeight);
            if(bottom-top<8||bounds.right<=bounds.left)return null;
            const middle=(bounds.left+bounds.right)/2;
            let fallback=null;
            for(const part of [.4,.23,.57,.08,.74,.9,.98]){
                const y=top+(bottom-top)*part,hit=document.elementFromPoint(middle,y);
                const content=hit?.closest('.note-content-area');if(!content||!list.contains(content))continue;
                const block=hit.closest('img,.note-title-display,p,li,td,th,blockquote,pre')||content;
                if(!fallback&&content.contains(block))fallback={node:block,box:block,top:block.getBoundingClientRect().top};
                if(!hit.closest('.note-text,.note-title-display')||hit.closest('img'))continue;
                const rect=content.getBoundingClientRect();
                for(const offset of [.09,.48,.83]){
                    const range=caretRangeFromPoint(rect.left+rect.width*offset,y),node=range?.startContainer;
                    if(node?.nodeType!==3||!node.data.trim()||!content.contains(node))continue;
                    const start=Math.min(range.startOffset,node.length-1);
                    range.setStart(node,start);range.setEnd(node,start+1);
                    const line=range.getBoundingClientRect();
                    if(line.height>0&&line.top<bottom&&line.bottom>top&&y>=line.top-6&&y<=line.bottom+6)return {node,box:range,top:line.top};
                }
            }
            return fallback;
        }
        function changeReaderImageLayout(images,apply){
            // Snapshot the live line only for mutations that can move visible content.
            // No saved scroll position survives a load, user scroll, or page turn.
            const list=scrollY>0&&!document.hidden&&!noteBrowse.isFlipping()&&!document.querySelector('.modal-overlay.active, .container[inert]')&&document.getElementById('note-list');
            const anchor=list&&images.some(image=>list.contains(image)&&image.getBoundingClientRect().top<innerHeight)?readerLineAt(list):null;
            apply();
            if(!anchor?.node.isConnected||!list.contains(anchor.node))return;
            // Measuring after layout also accounts for any native scroll anchoring already applied.
            const delta=anchor.box.getBoundingClientRect().top-anchor.top;
            if(Number.isFinite(delta)&&Math.abs(delta)>.5)window.scrollBy({top:delta,left:0,behavior:'instant'});
        }
        function resetRenderedImages(){
            imageGeneration++;imageObserver?.disconnect();noteObserver?.disconnect();imageObserver=noteObserver=null;observerMargin='';
            clearTimeout(scanTimer);clearTimeout(warmTimer);scanTimer=warmTimer=null;
            queuedImages.clear();preparedImages.clear();preparedNotes.clear();nearNotes.clear();loadedImages.clear();warmIds=[];warmCursor=warmBytes=warmCount=0;
        }
        function imageDistance(image){
            const rect=image.getBoundingClientRect();return rect.bottom<0?-rect.bottom:rect.top>innerHeight?rect.top-innerHeight:0;
        }
        function queueImage(image){
            if(!image.isConnected||!image.dataset.cloudAsset||imageLoads.has(image)||image.classList.contains('cloud-image-error'))return;
            const distance=imageDistance(image);queuedImages.set(image,distance);
        }
        function pumpImages(){
            if(noteBrowse.isFlipping())return;
            if(document.body.dataset.noteView==='home')return;
            if(!queuedImages.size)return;
            const sorted=[...queuedImages].filter(([image])=>image.isConnected).sort((a,b)=>a[1]-b[1]);
            queuedImages.clear();for(const pair of sorted)queuedImages.set(...pair);
            while(activeImageLoads<16&&queuedImages.size){
                const [image,distance]=queuedImages.entries().next().value;queuedImages.delete(image);
                if(!image.isConnected||!image.dataset.cloudAsset)continue;
                activeImageLoads++;
                hydrateRenderedImage(image,distance<innerHeight?0:2).catch(()=>{}).finally(()=>{activeImageLoads--;pumpImages();});
            }
        }
        function observeImages(){
            if(typeof IntersectionObserver==='undefined')return;
            const back=Math.max(1200,Math.round(lookahead*.45)),margin=scrollDirection>0?`${back}px 0px ${Math.round(lookahead)}px 0px`:`${Math.round(lookahead)}px 0px ${back}px 0px`;
            if(margin===observerMargin&&imageObserver)return;observerMargin=margin;
            imageObserver?.disconnect();noteObserver?.disconnect();
            imageObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.isIntersecting)queueImage(entry.target);else queuedImages.delete(entry.target);}pumpImages();},{rootMargin:margin});
            noteObserver=new IntersectionObserver(entries=>{
                for(const entry of entries){const note=entry.target;if(entry.isIntersecting){nearNotes.add(note);for(const image of [...note.querySelectorAll('img[data-cloud-asset]')].slice(0,8))queueImage(image);}else nearNotes.delete(note);}
                pumpImages();
            },{rootMargin:margin});
            for(const image of preparedImages)if(image.isConnected&&image.dataset.cloudAsset)imageObserver.observe(image);
            for(const note of preparedNotes)if(note.isConnected)noteObserver.observe(note);
        }
        function trimRenderedImages(){
            const distance=Math.max(6000,innerHeight*8);
            for(const image of loadedImages){
                if(!image.isConnected){loadedImages.delete(image);continue;}
                const note=image.closest('.note-item'),rect=(note||image).getBoundingClientRect();
                const far=rect.bottom < -distance||rect.top>innerHeight+distance;
                if(!far&&!(loadedImages.size>64&&imageDistance(image)>innerHeight*3))continue;
                const id=imageId(image);if(!id||!imageSlots.has(image))continue;
                image.dataset.cloudAsset=id;image.removeAttribute('src');image.classList.add('cloud-image-pending');
                const frame=image.closest('.note-image-frame');if(frame)frame.dataset.viewSrc=tokenPrefix+id;
                loadedImages.delete(image);imageObserver?.observe(image);
            }
        }
        function scheduleImageScan(){
            if(document.body.dataset.noteView==='home')return;
            if(scanTimer)return;scanTimer=setTimeout(()=>{
                scanTimer=null;observeImages();
                for(const note of nearNotes)for(const image of note.querySelectorAll('img[data-cloud-asset]')){
                    const rect=image.getBoundingClientRect();if(rect.top<innerHeight+lookahead&&rect.bottom>-lookahead)queueImage(image);
                }
                pumpImages();trimRenderedImages();
            },90);
        }
        function scheduleWarm(delay=1200){clearTimeout(warmTimer);warmTimer=setTimeout(warmPreviews,delay);}
        async function warmPreviews(){
            if(noteBrowse.isFlipping())return;
            warmTimer=null;if(warmingActive){scheduleWarm(400);return;}
            if(document.hidden||navigator.connection?.saveData||document.body.dataset.noteView==='home')return;
            if(running||dirty||editorPending){scheduleWarm(900);return;}
            const budget=(navigator.deviceMemory&&navigator.deviceMemory<=4?12:24)*1024*1024;
            if(warmBytes>=budget||warmCount>=240||warmCursor>=warmIds.length)return;
            const generation=imageGeneration,batch=warmIds.slice(warmCursor,warmCursor+12);warmCursor+=batch.length;warmingActive=true;
            try{const result=await chunkCloud.prefetchPreviews(batch);warmBytes+=result.bytes;warmCount+=result.images;}finally{warmingActive=false;if(generation===imageGeneration&&warmCursor<warmIds.length)scheduleWarm(120);else if(generation!==imageGeneration)scheduleWarm(1200);}
        }
        window.addEventListener('scroll',()=>{
            const now=performance.now(),delta=scrollY-lastScrollY,elapsed=Math.max(16,now-lastScrollTime);
            if(Math.abs(delta)>4)scrollDirection=delta>0?1:-1;
            const target=Math.max(innerHeight*3,2400,Math.min(8000,Math.abs(delta)/elapsed*1800+innerHeight*2));
            if(Math.abs(target-lookahead)>700)lookahead=target;
            lastScrollY=scrollY;lastScrollTime=now;scheduleImageScan();
        },{passive:true});
        window.addEventListener('resize',()=>{lookahead=Math.max(2400,innerHeight*3);scheduleImageScan();},{passive:true});
        document.addEventListener('visibilitychange',()=>{if(!document.hidden){scheduleImageScan();scheduleWarm(500);}});
        function prepareRenderedImages(root){
            if(root.id==='note-list'){
                for(const image of preparedImages)if(!image.isConnected){imageObserver?.unobserve(image);preparedImages.delete(image);queuedImages.delete(image);loadedImages.delete(image);}
                for(const note of preparedNotes)if(!note.isConnected){noteObserver?.unobserve(note);preparedNotes.delete(note);nearNotes.delete(note);}
            }
            const sizing=[],connected=[];
            root.querySelectorAll('img').forEach(image=>{
                const source=image.getAttribute('src')||'';
                if(!source.startsWith(tokenPrefix)&&!image.dataset.cloudAsset&&!image.dataset.cloudOriginal)return;
                if(source.startsWith(tokenPrefix)){image.dataset.cloudAsset=source.slice(tokenPrefix.length);image.removeAttribute('src');}
                preparedImages.add(image);const id=imageId(image),size=readerImageSize(image,id);
                if(imageSlotChanged(image,size))sizing.push([image,size]);
                if(image.dataset.cloudAsset&&!image.classList.contains('cloud-image-pending')){image.classList.add('cloud-image-pending');image.title='圖片會提前載入；點一下可讀取原圖';}
                if(image.isConnected)connected.push([image,id]);
            });
            if(sizing.length){
                const apply=()=>{for(const [image,size] of sizing)reserveImageSlot(image,size);};
                if(root.isConnected)changeReaderImageLayout(sizing.map(([image])=>image),apply);else apply();
            }
            if(!root.isConnected)return;
            for(const [image,id] of connected){
                const note=image.closest('.note-item');if(note)preparedNotes.add(note);
                if(chunkCloud.peekPreview(id)){const rect=(note||image).getBoundingClientRect();if(rect.top<innerHeight+lookahead&&rect.bottom>-lookahead)queueImage(image);}
            }
            observeImages();pumpImages();
            if(typeof IntersectionObserver==='undefined')for(const image of preparedImages)if(imageDistance(image)<lookahead)queueImage(image);
            const visibleIds=[...preparedImages].map(imageId),adjacentIds=noteBrowse.adjacentImageIds();
            warmIds=[...new Set([...visibleIds.slice(0,12),...adjacentIds,...visibleIds.slice(12)].filter(id=>chunkCloud.previewBytes(id)))];
            scheduleWarm();scheduleImageScan();
        }
        async function hydrateRenderedImage(image,priority=0){
            if(!image)return '';
            if(imageLoads.has(image))return imageLoads.get(image);
            const id=image.dataset.cloudAsset;if(!id)return image.getAttribute('src')||'';
            const generation=imageGeneration;
            const job=(async()=>{
                image.classList.remove('cloud-image-error');
                try{
                    const source=await chunkCloud.ensurePreview(id,{priority});
                    const decoded=new Image();decoded.src=source;await noteImageReady(decoded);
                    if(image.isConnected&&generation===imageGeneration&&imageId(image)===id){
                        const size=readerImageSize(image,id)||{width:decoded.naturalWidth,height:decoded.naturalHeight};
                        const changed=imageSlotChanged(image,size);
                        const apply=()=>{
                            if(changed)reserveImageSlot(image,size);
                            image.dataset.cloudOriginal=id;image.loading='eager';image.src=source;
                            image.classList.remove('cloud-image-pending','cloud-image-error');delete image.dataset.cloudAsset;
                            image.title='點一下讀取原圖並放大';imageObserver?.unobserve(image);loadedImages.add(image);
                            const frame=image.closest('.note-image-frame');if(frame)frame.dataset.viewSrc=source;
                        };
                        if(changed||!imageSlots.has(image))changeReaderImageLayout([image],apply);else apply();
                        if(validImageSize(size)){
                            recentImageSizes.delete(id);recentImageSizes.set(id,size);
                            if(recentImageSizes.size>512)recentImageSizes.delete(recentImageSizes.keys().next().value);
                        }
                    }
                    return source;
                }catch(e){if(image.isConnected&&generation===imageGeneration){image.classList.add('cloud-image-error');image.title='預覽暫時無法讀取；點一下可重試原圖，文字與同步仍可使用。';imageObserver?.unobserve(image);}throw e;}
            })();imageLoads.set(image,job);try{return await job;}finally{imageLoads.delete(image);}
        }
        async function renderedImageSource(element) {
            const image=element.matches('img')?element:element.querySelector('img');
            try{const id=image?.dataset.cloudOriginal||image?.dataset.cloudAsset;return id?await chunkCloud.ensureAsset(id):await hydrateRenderedImage(image);}catch(e){showPreviewModeToast('這張圖片尚未載入，請稍後再點一次重試。');return '';}
        }
        async function prepareNoteForEditing(note) {
            // Changed on another device and not shown here yet: update first, so the editor opens with the newest text.
            const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
            if(checkingCloud&&Date.now()-lastCheckOk>60000)await Promise.race([checkingCloud,pause(900)]);
            if(remoteNews?.changed.has(note.id)&&!running){await Promise.race([synchronize(true),pause(2500)]);note=notesData.find(n=>n.id===note.id)||note;}
            return packNote(note);
        }
        async function resolveEditorValue(value){return typeof value==='string'&&value.startsWith(tokenPrefix)?chunkCloud.ensureAsset(value.slice(tokenPrefix.length)):value;}
        const searchIdMemo=new WeakMap();
        function noteTokenIds(note){
            const memo=searchIdMemo.get(note);
            if(memo&&memo.text===note.text&&memo.images===note.images&&memo.image===note.image&&memo.edits===note.galleryImageEdits)return memo.ids;
            const ids=tokenIds(packNote(note));searchIdMemo.set(note,{text:note.text,images:note.images,image:note.image,edits:note.galleryImageEdits,ids});return ids;
        }
        function imageSearchIds(note){return noteTokenIds(note).filter(id=>{const d=chunkCloud.assetDescriptor(id);return d&&(d.preview||d.kind==='data-url'&&/^image\//.test(d.file?.mime||''));});}

        /* The editing data of the pictures in a note (圖片編輯), for the search (81-picture-words.js). */
        function pictureEditIds(note){return noteTokenIds(note).filter(id=>{const kind=chunkCloud.assetDescriptor(id)?.kind;return kind==='text'||kind==='json-source';});}

        async function openDatabase() {
            const req=indexedDB.open(scope,1);
            req.onupgradeneeded=()=>{req.result.createObjectStore('state');req.result.createObjectStore('assets');};
            db=await request(req);db.onversionchange=()=>db.close();
        }
        function tokenIds(value) {
            const ids=new Set();
            function visit(item){
                if(typeof item==='string'){for(const match of item.matchAll(/note-local-asset:([a-zA-Z0-9-]+)/g))ids.add(match[1]);}
                else if(Array.isArray(item))item.forEach(visit);
                else if(item&&typeof item==='object')for(const[key,child]of Object.entries(item)){visit(key);visit(child);}
            }
            visit(value);return [...ids];
        }
        function writeTail() {
            clearTimeout(tailTimer);tailTimer=null;
            if (tailSafe && tailStamp===stamp) return;
            // The copy in this browser's database already has this exact version: the extra
            // synchronous copy (the whole subject as text) is not needed and only made typing stutter.
            if (db && !dbError && durableStamp>=stamp) return;
            tailSafe=false;
            try {
                const missing=tokenIds([workspace,base,draft]).filter(id=>pendingAssets.has(id));
                let length=0;const embedded={};
                for (const id of missing) {length+=assets.get(id).length;if(length>750000) break;embedded[id]=assets.get(id);}
                const complete=missing.every(id=>id in embedded);
                if(!complete)return; // 等 IndexedDB 寫完大圖後，才發布指向該圖片的新草稿版本。
                localStorage.setItem(tailKey,JSON.stringify({stamp,draft,workspace,base,baseHead,dirty,lastCloudAt,lastContentAt,verificationVersion:upgradePending?2:3,assets:complete?embedded:{}}));
                tailSafe=complete;tailStamp=stamp;tailLeft=true;
            } catch (_) { /* IndexedDB 可容納大圖；同步寫入失敗時由離開頁面保護補上。 */ }
        }
        /* That synchronous copy is the whole subject as text (often several MB) in the browser's small settings storage
           (about 5 MB for the whole site). Left behind, it fills it up, and then no choice can be remembered any more and the
           Google sign-in is lost on every reload. So it goes as soon as this browser's database has the same or a newer version. */
        let tailLeft=true;
        const tailStampOf=text=>Number(/^\{"stamp":(\d+)/.exec(text||'')?.[1]||0);
        function dropTail(){
            if(!tailLeft||pendingAssets.size)return;
            try{const text=localStorage.getItem(tailKey);if(text&&tailStampOf(text)>durableStamp)return;if(text)localStorage.removeItem(tailKey);tailLeft=false;}catch(_){}
        }
        /* The other subjects' copies: only when their own database really has that version. */
        async function dropOtherTails(){
            for(const key of Object.keys(localStorage)){
                if(key===tailKey||!/^pharmacy-notes-drive-v2-.+:draft$/.test(key))continue;
                try{
                    const text=localStorage.getItem(key),name=key.slice(0,-6),value=JSON.parse(text);
                    if(Object.keys(value.assets||{}).length||indexedDB.databases&&!(await indexedDB.databases()).some(d=>d.name===name))continue;
                    const req=indexedDB.open(name,1);req.onupgradeneeded=()=>req.transaction.abort();
                    const other=await request(req);
                    try{
                        const store=other.transaction('state').objectStore('state'),[full,typed]=await Promise.all([request(store.get('current')),request(store.get('current-draft'))]);
                        if(full&&Math.max(full.stamp||0,typed?.stamp||0)>=(value.stamp||0)&&localStorage.getItem(key)===text)localStorage.removeItem(key);
                    }finally{other.close();}
                }catch(_){/* kept */}
            }
        }
        // While typing only the open note's draft changes. Writing the whole subject (every note) to
        // this device on each pause made typing stutter in big subjects, so then only the draft is
        // written ('current-draft'); the whole state is written again as soon as any note changes.
        let lastFullWrite=null,fullPersistWanted=false,forceFullPersist=false;
        function scheduleFullPersist(){
            if(fullPersistWanted)return;fullPersistWanted=true;
            const run=()=>{if(savingLocal){setTimeout(run,100);return;}void persist();};
            void noteTypingIdle(1200,8000).then(()=>{fullPersistWanted=false;forceFullPersist=true;run();});
        }
        async function persist() {
            if (savingLocal || !db) {if(!db&&dbError){localError=dbError;status();}return;}
            savingLocal=true;
            const savedStamp=stamp, pending=[...pendingAssets], saved={workspace,base,baseHead,draft,dirty,stamp,lastCloudAt,lastContentAt,verificationVersion:upgradePending?2:3};
            const core=[workspace,base,baseHead,dirty,lastCloudAt,lastContentAt,saved.verificationVersion];
            let draftOnly=!!lastFullWrite&&core.every((value,i)=>value===lastFullWrite[i]);
            // Typing in the open note: its draft is enough to restore the text right now; the whole
            // subject is written as soon as the typing pauses.
            if(!draftOnly&&!forceFullPersist&&lastFullWrite&&draft&&editSession&&noteTypingActive()){draftOnly=true;scheduleFullPersist();}
            try {
                const tx=db.transaction(['state','assets'],'readwrite'),done=transaction(tx);
                for(const [id,value] of pending)tx.objectStore('assets').put(value,id);
                if(draftOnly)tx.objectStore('state').put({draft,stamp:savedStamp},'current-draft');
                else tx.objectStore('state').put(saved,'current');
                await done;
                if(!draftOnly){lastFullWrite=core;forceFullPersist=false;}
                for(const [id,value]of pending)if(pendingAssets.get(id)===value)pendingAssets.delete(id);
                durableStamp=Math.max(durableStamp,savedStamp);lastLocalAt=new Date().toISOString();localError='';dropTail();
                // IndexedDB is already durable; the synchronous fallback waits for a pause in typing.
            } catch(e) {lastFullWrite=null;writeTail();localError='瀏覽器的本機空間不足或無法寫入，請用「下載備份」保留內容。';}
            finally {savingLocal=false;if(!editSession&&!running&&!pendingAssets.size){for(const[id,value]of assets){if(value.length>100000&&chunkCloud.canReleaseAsset(id)){assets.delete(id);if(byValue.get(value)===id)byValue.delete(value);}}}status();if(savedStamp!==stamp)setTimeout(()=>void persist(),100);}
        }
        function touch() {
            stampNow();tailSafe=false;clearTimeout(tailTimer);
            if(!db)writeTail();else tailTimer=setTimeout(writeTail,1500);
            void persist();status();
        }
        /* quick = one of the timers while typing: only the parts of the note that were changed are cleaned again (35-note-pieces.js). */
        function capture(quick=false) {
            clearTimeout(captureTimer);captureTimer=null;firstCaptureAt=0;
            if (restoring || !editSession || !$('noteModal').classList.contains('active')) return;
            const imageDraft=noteImageEditor.exportDraft?.();capturePending=false;
            const next={id:editingNoteId||editSession.id,isNew:editSession.isNew,title:$('note-title-input').value,text:quick?notePieces.quick():serializeEditorContent({prepare:false,packAssets:true}),images:currentPastedImages.map(src=>src.startsWith('data:')?asset(src):src),galleryImageEdits:Object.fromEntries(Object.entries(noteImageEditor.galleryData()).map(([k,v])=>[k,typeof v==='string'&&v.startsWith(tokenPrefix)?v:asset(JSON.stringify(v))])),categoryIds:[...pendingCategoryIds],createdAt:editSession.createdAt,original:editSession.original?packNote(editSession.original):null,seen:editSession.seen||null,imageEditor:packImageDraft(imageDraft)};
            if(sameShape(next,draft)){status();return;}draft=next;
            touch();
        }
        function packImageDraft(value){if(!value)return null;return {...value,source:value.source.startsWith(tokenPrefix)?value.source:asset(value.source),...(value.images?{images:Object.fromEntries(Object.entries(value.images).map(([id,source])=>[id,source.startsWith(tokenPrefix)?source:asset(source)]))}:{})};}
        function unpackImageDraft(value){if(!value)return null;return {...value,source:resolveAsset(value.source),...(value.images?{images:Object.fromEntries(Object.entries(value.images).map(([id,source])=>[id,resolveAsset(source)]))}:{})};}
        function changed() {
            if (!initialized || restoring || !editSession) return;
            editorPending=true;capturePending=true;clearTimeout(tailTimer);tailTimer=null;status();
            const now=Date.now();if(!firstCaptureAt)firstCaptureAt=now;if(!firstCheckpointAt)firstCheckpointAt=now;
            clearTimeout(captureTimer);captureTimer=setTimeout(()=>capture(true),Math.max(0,Math.min(180,1000-(now-firstCaptureAt))));
            clearTimeout(checkpointTimer);checkpointTimer=setTimeout(()=>checkpoint(true),Math.max(0,Math.min(1200,8000-(now-firstCheckpointAt))));
        }
        function begin() {
            if (restoring) return;
            clearTimeout(captureTimer);clearTimeout(checkpointTimer);
            const original=editingNoteId?notesData.find(n=>n.id===editingNoteId):null;
            editSession={id:editingNoteId||('note-'+uid()),isNew:!original,createdAt:original?.createdAt||new Date().toISOString(),original:original?{...original}:null,historyRecorded:false};
            capture();
            if(original&&draft){editSession.seen={note:contentFields(packNote(original)),shown:contentFields({...draft,title:cleanNoteTitle(draft.title)})};draft.seen=editSession.seen;}
            if(draft)notePieces.open(draft.text);
        }
        function checkpoint(quick=false) {
            clearTimeout(checkpointTimer);checkpointTimer=null;firstCheckpointAt=0;
            if (!editSession || restoring || !$('noteModal').classList.contains('active') || noteImageEditor.isOpen()) return;
            saveCurrent({automatic:true,close:false,quick});
        }
        const contentFields=n=>({title:n.title||'',text:n.text||'',images:n.images||[],galleryImageEdits:n.galleryImageEdits||{},categoryIds:n.categoryIds||[]});
        /* The open note was changed on another device and merged in while the editor still shows this device's
           text. Join both instead of writing the editor's text over the other device's lines.
           seen = {note: the stored note at the last save, shown: the editor's text then, apart: the stored note has lines of another
           device that the editor does not show}. While they are apart EVERY save has to join: before v74 only the first one did,
           and the next save (or 完成) took the other device's lines out again. */
        function joinOutsideChange(existing,next){
            const seen=editSession.seen;if(!existing||!seen)return null;
            const stored=contentFields(packNote(existing));if(!seen.apart&&sameShape(stored,seen.note))return null;
            const joined=noteMerge.notes(seen.shown,contentFields(packNote(next)),stored);
            if(joined.clash){noteRecovery.keepOther(existing);noteCloudNews.clash(1);}
            return joined.note;
        }
        /* Other words, formatting or title: certainly a change. (sameNote() looks at the pictures of both versions one by one, about 60 ms
           for a long note, and is only needed when nothing but the pictures' data looks different.) */
        const withoutPictures=text=>(text||'').replace(/<img\b[^>]*>/g,'<img>');
        const plainlyDifferent=(a,b)=>(a.title||'')!==(b.title||'')||withoutPictures(a.text)!==withoutPictures(b.text);
        function saveCurrent({automatic=false,close=true,quick=false}={}) {
            if (noteImageEditor.isOpen()) return;
            if (!editSession) begin();
            capture(quick);if(!draft)return;
            const text=unpackHtml(draft.text),title=cleanNoteTitle(draft.title),existing=notesData.find(n=>n.id===draft.id);
            const empty=!title&&!$('modal-text').textContent.trim()&&!currentPastedImages.length&&(!text||text==='<br>'||text==='<div><br></div>');
            if (empty&&!existing) {editorPending=false;status();if(!automatic)alert('請至少輸入文字或附上一張圖片！');return;}
            const now=new Date().toISOString();
            const next={...(existing||{}),id:draft.id,title,text:empty?'':text,images:[...currentPastedImages],galleryImageEdits:noteImageEditor.galleryData(),categoryIds:pendingCategoryIds.filter(id=>getCategoryById(id)),starred:existing?.starred||false,createdAt:existing?.createdAt||editSession.createdAt};
            for(const name of ['image','imageAnnotations','galleryImages','pastedImages','uploadedImages','imageUrls'])delete next[name];
            // Capture already sanitized this exact DOM; reuse its packed HTML for the checkpoint.
            htmlCache.set(next,{source:next.text,text:draft.text});
            const shown=contentFields(packNote(next)),joined=joinOutsideChange(existing,next);
            let packedText=draft.text;
            if(joined){
                Object.assign(next,unpackNote(joined));packedText=joined.text;
                htmlCache.set(next,{source:next.text,text:packedText});
            }
            const comparison=n=>[n?.title||'',n?.text||'',n?.images||[],n?.galleryImageEdits||{},n?.categoryIds||[]];
            let updated=false;
            const changedNote=()=>{const a=packNote(existing),b=packNote(next);return plainlyDifferent(a,b)||!sameNote(a,b);};
            if(!existing||(!sameShape(comparison(existing),comparison(next))&&changedNote())){
                if(existing)noteRecovery.beforeEdit(existing,editSession);
                next.updatedAt=now;const index=notesData.findIndex(n=>n.id===next.id);if(index<0)notesData.push(next);else notesData[index]=next;
                // 同一份 DOM 的緊湊 HTML 可重用，避免每次鍵入重新解析大圖。
                htmlCache.set(next,{source:next.text,text:packedText});updated=true;
                rememberPackedText(next.text,packedText);if(next.text!==packedText)rememberPackedText(packedText,packedText);   // (read back after the save: not parsed again)
            }
            editingNoteId=next.id;draft.id=next.id;
            const kept=contentFields(packNote(notesData.find(n=>n.id===next.id)||next));
            editSession.seen={note:kept,shown,...(joined&&!sameShape(kept,shown)?{apart:true}:{})};draft.seen=editSession.seen;
            editorPending=false;
            if (!automatic) recordHistory();
            if(updated||!automatic)queueSave(automatic?null:100);
            status();
            if(close){const id=next.id,spot=noteOpenAt.where();finishSession();ending=true;closeModal();ending=false;filterNotes();focusSavedNoteAfterSave(id,spot);}
        }
        function recordHistory() {
            if(!editSession||editSession.historyRecorded)return;
            const current=notesData.find(n=>n.id===(editingNoteId||editSession.id));
            if(current&&(!editSession.original||!sameNote(packNote(current),packNote(editSession.original)))) {
                addHistoryRecord(editSession.isNew?'新增':'編輯',current,'自動儲存筆記');editSession.historyRecorded=true;
            }
        }
        function finishSession() {
            const closedId=draft?.id||editingNoteId||editSession?.id;
            // After everything around the closing editor is done (題目暫存區 waits for this).
            if(closedId)setTimeout(()=>window.dispatchEvent(new CustomEvent('note-editor-closed',{detail:{id:closedId}})),0);
            clearTimeout(captureTimer);clearTimeout(checkpointTimer);firstCaptureAt=firstCheckpointAt=0;draft=null;editSession=null;editorPending=capturePending=false;notePieces.close();touch();
            if(listBehind){listBehind=false;setTimeout(()=>{if(!editSession)refreshUi();},0);}
        }
        /* The note was only opened behind the curtain (標記 in 看大圖) and nothing was done: close it without saving. */
        function leaveUnchanged(){if(editSession&&!noteImageEditor.isOpen())finishSession();}
        function closing() {
            if(ending||restoring||!editSession)return;
            const spot=noteOpenAt.where();saveCurrent({automatic:true,close:false});const id=editingNoteId||draft?.id;recordHistory();queueSave(100);finishSession();filterNotes();
            if(id!=null)noteOpenAt.show(id,spot);   // (the window itself closes right after this)
        }
        function queueSave(delay=null) {
            if(restoring)return;
            const next=packPayload();
            if(sameShape(next,workspace)){
                if(dirty&&delay!=null){clearTimeout(syncTimer);syncTimer=setTimeout(()=>void synchronize(),delay);}
                return;
            }
            // Unchanged notes keep their objects, so the save only re-processes the notes that changed.
            const previous=new Map(workspace.map(n=>[n?.id,n]));
            workspace=next.map(n=>{const old=previous.get(n?.id);return old&&sameShape(n,old)?old:n;});seq++;dirty=true;cloudVerified=false;lastContentAt=new Date().toISOString();if(!firstDirtyAt)firstDirtyAt=Date.now();touch();
            const quiet=delay??500,max=8000;
            // The first save after a pause goes out quickly; while the same note is still being written, at most one every 6 seconds.
            const spacing=delay==null&&editSession?Math.max(0,lastSyncAt+6000-Date.now()):0;
            clearTimeout(syncTimer);syncTimer=setTimeout(()=>void synchronize(),Math.max(spacing,0,Math.min(quiet,max-(Date.now()-firstDirtyAt))));
        }
        const YIELD_MS=40000,SLOW_TRY_MS=6000;let yieldingSince=0,turnAsked=false;   // letting a slower device save first
        async function fetchBackend(method='GET',payload=null,packed=null,verify=false) {
            if (method==='GET') {
                return (await chunkCloud.read({verify})).packed;
            }
            if(chunkCloud.isSupported()) return chunkCloud.write(packed || payload.map(packNote),{ignoreTurn:!!yieldingSince&&Date.now()-yieldingSince>=YIELD_MS});
            return chunkCloud.legacyWrite(payload);
        }
        function merge(local,old,remote) {
            const oldMap=new Map(old.map(n=>[n.id,n])),localMap=new Map(local.map(n=>[n.id,n])),result=new Map(remote.map(n=>[n.id,n]));
            // A save timestamp alone is not a competing edit. Keep strict readback
            // verification unchanged; this comparison is only for merging notes.
            const sameContent=(a,b)=>sameNote(a,b)||!!(a&&b&&sameNote({...a,updatedAt:undefined},{...b,updatedAt:undefined}));
            const cloudCategories=remote.find(n=>n.id===CATEGORY_SYSTEM_ID)?.records||[];
            let conflicts=0;
            function preserveCloudVersion(note) {
                const existing=[...result.values(),...localMap.values()].some(carrier=>isRecoveryCarrier(carrier)&&!carrier.record.removedAt&&carrier.record.kind==='version'&&carrier.record.noteId===note.id&&sameContent(carrier.record.snapshot,note));
                if(existing)return;
                const versionId=uid(),now=new Date().toISOString(),id=NOTE_RECOVERY_ID+':'+versionId;
                result.set(id,{id,_type:'system-recovery',record:{id:versionId,noteId:note.id,kind:'version',source:'sync-conflict',capturedAt:now,updatedAt:now,reason:'同步差異：另一份雲端修改；原筆記保留本機內容',snapshot:structuredClone(note),index:remote.indexOf(note),categories:structuredClone(cloudCategories.filter(category=>(note.categoryIds||[]).includes(category.id)))}});
                conflicts++;
            }
            for(const [id,n]of localMap){
                if(sameContent(n,oldMap.get(id)))continue;
                const cloud=result.get(id),baseline=oldMap.get(id);
                if(isRecoveryCarrier(n)) {
                    const localTime=Date.parse(n.record.updatedAt||n.record.capturedAt)||0,remoteTime=Date.parse(cloud?.record?.updatedAt||cloud?.record?.capturedAt)||0;
                    if(!cloud||localTime>=remoteTime)result.set(id,n);continue;
                }
                if(id===CATEGORY_SYSTEM_ID){
                    const prior=new Map((baseline?.records||[]).map(item=>[item.id,item])),localItems=new Map((n.records||[]).map(item=>[item.id,item])),items=new Map((cloud?.records||[]).map(item=>[item.id,item]));
                    for(const[key,item]of localItems)if(!same(item,prior.get(key)))items.set(key,item);
                    for(const[key,item]of prior)if(!localItems.has(key)&&same(items.get(key),item))items.delete(key);
                    result.set(id,{...n,records:[...items.values()]});continue;
                }
                if(id===DRAW_LOG_SYSTEM_ID){
                    // 抽取記錄: one entry per draw; keep both devices' draws, newer edit of the same draw wins.
                    const items=new Map((cloud?.records||[]).map(x=>[x.id,x]));
                    for(const x of n.records||[]){const c=items.get(x.id);if(!c||(Date.parse(x.updatedAt)||0)>=(Date.parse(c.updatedAt)||0))items.set(x.id,x);}
                    result.set(id,{...n,records:[...items.values()]});continue;
                }
                if(id===HISTORY_SYSTEM_ID){
                    const items=new Map((cloud?.records||[]).map(x=>[x.id,x]));for(const x of n.records||[])items.set(x.id,x);result.set(id,{...n,records:[...items.values()]});continue;
                }
                if(cloud&&!sameContent(cloud,baseline)&&!sameContent(cloud,n)){
                    // Both sides changed this note: keep the lines of both (45-note-merge.js).
                    const joined=noteMerge.notes(baseline||{},n,cloud);
                    if(joined.clash||!baseline)preserveCloudVersion(cloud);
                    result.set(id,joined.note);continue;
                }
                // Keep the note's identity, links and open editor attached to the
                // same note. The alternative belongs in versions, not the list.
                result.set(id,n);
            }
            for(const[id,n]of oldMap)if(!localMap.has(id)&&sameContent(result.get(id),n))result.delete(id);
            if(conflicts)noteCloudNews.clash(conflicts);
            return [...result.values()];
        }
        function refreshUi() {
            try{const folds=noteFolds.readingState();updateCategoryUi();filterNotes({background:true});noteFolds.reopen(folds);updateHistoryBadge();updatePreviewModeUi();viewError='';}
            catch(e){viewError='雲端資料已讀取，但畫面更新未完成。內容仍保留，可先下載備份再重整。';console.error('筆記畫面更新失敗：',e.name);}
        }
        /* After a save of this device. While the editor is open, the page behind it cannot be seen, and drawing a long note there again
           after every save held the keys up for 0.1–0.2 s. It is drawn when the editor closes (filterNotes / finishSession). */
        let listBehind=false;
        function refreshAfterSave() {
            if(!editSession||!$('noteModal').classList.contains('active')||noteImageEditor.isOpen()){refreshUi();return;}
            listBehind=true;viewError='';updateHistoryBadge();
        }
        async function protectUpgradeSnapshot() {
            if(!upgradePending)return null;
            const descriptors=chunkCloud.snapshotAssetDescriptors(tokenIds(workspace));
            const saved={workspace:structuredClone(workspace),base:structuredClone(base),draft:draft?structuredClone(draft):null,descriptors,createdAt:new Date().toISOString()};
            // Keep the complete previous local state before a fresh read can replace it.
            if(db){const prior=await request(db.transaction('state').objectStore('state').get('before-reader-sync-v3'));if(prior)return prior;const tx=db.transaction('state','readwrite'),done=transaction(tx);tx.objectStore('state').put(saved,'before-reader-sync-v3');await done;}
            else {const prior=localStorage.getItem(scope+':before-reader-sync-v3');if(prior)return JSON.parse(prior);localStorage.setItem(scope+':before-reader-sync-v3',JSON.stringify(saved));}
            return saved;
        }
        function preserveUpgradeDifferences(saved,remote,merged) {
            if(!saved)return merged;
            chunkCloud.restoreAssetDescriptors(saved.descriptors);
            const remoteMap=new Map(remote.map(note=>[note.id,note])),mergedMap=new Map(merged.map(note=>[note.id,note]));
            const categories=saved.workspace.find(note=>note.id===CATEGORY_SYSTEM_ID)?.records||[];
            let recovered=0;
            for(const note of saved.workspace){
                if(isRecoveryCarrier(note)){
                    const current=mergedMap.get(note.id);
                    if(!current||(Date.parse(note.record.updatedAt||note.record.capturedAt)||0)>(Date.parse(current.record.updatedAt||current.record.capturedAt)||0))mergedMap.set(note.id,note);
                    continue;
                }
                if(note.id===HISTORY_SYSTEM_ID||note.id===CATEGORY_SYSTEM_ID||note.id===DRAW_LOG_SYSTEM_ID||sameNote(note,remoteMap.get(note.id)))continue;
                const id=uid(),now=new Date().toISOString();
                mergedMap.set(NOTE_RECOVERY_ID+':'+id,{id:NOTE_RECOVERY_ID+':'+id,_type:'system-recovery',record:{id,noteId:note.id,kind:'version',capturedAt:now,updatedAt:now,reason:'升級前本機內容與雲端不同，已保留供還原',snapshot:note,index:saved.workspace.indexOf(note),categories:categories.filter(category=>(note.categoryIds||[]).includes(category.id))}});
                recovered++;
            }
            upgradePending=false;
            if(recovered)showPreviewModeToast('已保留 '+recovered+' 份更新前本機差異，可從「紀錄與還原 → 筆記版本」還原。');
            return [...mergedMap.values()];
        }
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
        /* Bring in what the cloud has. Three versions meet here: this device (`workspace`), the version both
           sides started from (`base`) and the cloud. */
        async function pull(){
            cloudStage='讀取雲端筆記';status();
            const upgrade=await protectUpgradeSnapshot();
            const first=loading,result=await chunkCloud.read(),remote=result.packed;
            if(result.unchanged&&!dirty&&!upgrade&&baseHead?.revision===result.revision&&same(workspace,base)){
                // The cloud still has exactly what this device shows: nothing to load or redraw.
                ready=true;loading=false;cloudVerified=true;ackSeq=seq;lastCloudAt=new Date().toISOString();cloudCount=countNotes(base);return;
            }
            // Was the last save of this device skipped by a save made at the same moment elsewhere?
            // Then merge from the version both have in common, so nothing of either is lost.
            const link=chunkCloud.relate(baseHead),skipped=link.kind==='skipped'?baseHead.revision:null;
            const common=skipped?await chunkCloud.contentAt(link.ancestor).catch(e=>{if(e.retryable===false)return null;throw e;}):null;
            await noteTypingIdle();checkpoint();
            const local=workspace;let old=base,hadLocal=dirty;
            if(skipped){
                hadLocal=true;
                if(common){normalizeLoadedData(common.records);old=packPayload();}
                else {const there=new Set(remote.map(n=>n.id));old=local.filter(n=>there.has(n.id));}   // that version is gone: at least keep the notes the cloud lacks
            }
            normalizeLoadedData(remote);const remotePacked=packPayload();
            const merged=preserveUpgradeDifferences(upgrade,remotePacked,hadLocal?merge(local,old,remotePacked):remotePacked);
            if(hadLocal)chunkCloud.keepAssets(tokenIds(merged),common?.assets);
            const news=first?null:compareWithCloud(result.revision,remotePacked);
            normalizeLoadedData(merged);workspace=packPayload();base=remotePacked;baseHead=chunkCloud.headInfo();ready=true;dirty=chunkCloud.needsMigration()||!same(workspace,base);loading=false;
            if(skipped)chunkCloud.absorb(skipped);
            cloudVerified=!dirty;if(cloudVerified){ackSeq=seq;lastCloudAt=new Date().toISOString();}
            refreshUi();touch();
            remoteNews=null;cloudCount=countNotes(base);noteCloudNews.applied(news);
            if(news&&(news.added.length||news.changed.size))otherActiveAt=Date.now();
        }
        async function push(){
            const started=performance.now();lastSyncAt=Date.now();
            const sent=workspace,sentSeq=seq,previous=base,payload=unpackPayload(sent);
            cloudStage='整理圖片資料';status();originalUploadBytes=chunkCloud.isSupported()?0:new Blob([JSON.stringify(payload)]).size;
            // 舊後端沒有分段能力時，先停止大包重送，不能把新協定物件寫入舊資料檔。
            if(!chunkCloud.isSupported() && originalUploadBytes>4*1048576) await chunkCloud.legacyWrite(payload);
            const compacted=chunkCloud.isSupported() ? {notes:payload} : await noteImageEditor.compactPayload(payload,{compressAll:false});
            cloudStage='上傳筆記';status();
            await noteTypingIdle();   // packing the notes for upload waits for a pause in typing
            await fetchBackend('POST',compacted.notes,chunkCloud.isSupported()?sent:null);
            // 成功回覆後重新讀回；不能只因 HTTP 200 就清掉尚未寫入的圖片草稿。
            cloudStage='確認雲端已保存內容';status();
            const confirmed=await fetchBackend('GET',null,null,'saved'),list=Array.isArray(confirmed)?confirmed:confirmed.notes;
            const savedHead=chunkCloud.headInfo();
            await noteTypingIdle();await nextTask();
            // Checked a slice at a time, so a keystroke typed meanwhile is never held up.
            const confirmedMap=new Map(),submitted=[];
            await sliced(list,n=>confirmedMap.set(n.id,packNote(n)));
            await sliced(compacted.notes,n=>submitted.push(packNote(n)));
            let mismatch=submitted.length!==confirmedMap.size;
            if(!mismatch)await sliced(submitted,n=>{if(!mismatch&&!matchesStoredNote(n,confirmedMap.get(n.id)))mismatch=true;});
            const sentIds=new Set(sent.map(n=>n.id));
            if(mismatch||previous.some(n=>!sentIds.has(n.id)&&confirmedMap.has(n.id)))throw new Error('雲端回覆成功，但重新讀取的內容尚未完整包含這次修改。本機草稿仍保留，沒有標示為同步完成。');
            const sentMap=new Map(sent.map(n=>[n.id,n]));
            // 讀回已確認的較小圖片格式，避免往後每次打字都重新編碼全部舊圖片。
            // 正在輸入的新版本與筆記 DOM 保持原狀，既有游標、拖曳與復原不受影響。
            // A note that reads back exactly as sent keeps its object, so later saves can reuse
            // the work already done for it (only changed notes are processed again).
            const settled=n=>{const c=confirmedMap.get(n.id);return c&&!same(n,c)?c:n;};
            workspace=workspace.map(n=>same(n,sentMap.get(n.id))?settled(n):n);
            base=sent.map(settled);baseHead=savedHead;ackSeq=sentSeq;dirty=seq!==sentSeq;lastCloudAt=new Date().toISOString();firstDirtyAt=dirty?Date.now():0;
            cloudVerified=!dirty;cloudCount=countNotes(base);lastSaveMs=performance.now()-started;
            await nextTask();normalizeLoadedData(workspace);await nextTask();refreshAfterSave();touch();
            yieldingSince=0;if(turnAsked){turnAsked=false;void chunkCloud.endTurn().catch(()=>{});}
            scheduleStrayCheck();
        }
        async function synchronize(forceRead=false) {
            if(running)return syncFinished;
            clearTimeout(syncTimer);clearTimeout(retryTimer);syncTimer=retryTimer=null;
            let finishSync;syncFinished=new Promise(resolve=>{finishSync=resolve;});
            running=true;status();
            try{
                let tryingSince=Date.now();
                for(let conflicts=0;;conflicts++){
                    try{
                        if(!ready||forceRead||(dirty&&remoteNews))await pull();
                        if(dirty)await push();
                        break;
                    }catch(e){
                        if(e.code==='TURN'){
                            // A slower device asked to go first. Everything is safe on this device meanwhile.
                            if(!yieldingSince)yieldingSince=Date.now();
                            cloudStage='等另一台裝置先存';status();
                            do await wait(1200+Math.random()*600);while(Date.now()-yieldingSince<YIELD_MS&&await chunkCloud.othersTurn());
                            if(turnAsked)await chunkCloud.askTurn().catch(()=>{});else tryingSince=Date.now();   // next in line
                            ready=false;conflicts--;continue;
                        }
                        // Another device saved first: read its version, merge and save again right away.
                        if(e.code!=='CONFLICT'||conflicts>=15)throw e;
                        if(Date.now()-tryingSince>SLOW_TRY_MS){turnAsked=true;await chunkCloud.askTurn().catch(()=>{});}
                        ready=false;cloudVerified=false;cloudStage='合併另一邊的修改';status();
                        await wait(120+Math.random()*350*Math.min(5,conflicts+1));
                    }
                }
                cloudError='';retryCount=0;if(!openedSyncMs)openedSyncMs=performance.now();
            }catch(e){loading=false;cloudVerified=false;cloudError=(cloudStage?cloudStage+'失敗：':'')+e.message;ready=false;if(e.retryable!==false){const delay=e.code==='CONFLICT'?4000:Math.min(120000,5000*2**Math.min(retryCount++,5));retryTimer=setTimeout(()=>void synchronize(),delay);}}
            finally{running=false;cloudStage='';status();if(dirty&&!cloudError){clearTimeout(syncTimer);syncTimer=setTimeout(()=>void synchronize(),Math.max(1500,editSession?lastSyncAt+6000-Date.now():0));}finishSync();}
        }

        /* ---------- other devices ---------- */
        /* While the page is visible, one very small request every 6 seconds (every 3 while another device is
           saving, and at once on coming back to the tab) asks which version the cloud has. A newer one is only announced (61-cloud-news.js); the screen
           changes when the owner clicks, or when this device saves and has to merge anyway. */
        const CHECK_MS=6000,CHECK_FAST_MS=3000,CHECK_IDLE_MS=30000,IDLE_AFTER=10*60000,FAST_FOR=5*60000,NEWS_EVERY=8000;
        let otherActiveAt=0,newsAt=0,cloudCount=null;
        let remoteNews=null,checkingCloud=null,lastCheckAt=0,lastCheckOk=0,lastActivityAt=Date.now(),strayTimer=null;
        const releaseNumber=text=>Number((/v(\d+)$/.exec(text||'')||[])[1]||0);
        const signedIn=()=>navigator.onLine!==false&&noteAuth.hasToken();   // never opens a Google window by itself
        const isSystemNote=n=>n.id===CATEGORY_SYSTEM_ID||n.id===HISTORY_SYSTEM_ID||n.id===DRAW_LOG_SYSTEM_ID||isRecoveryCarrier(n);
        const countNotes=list=>list.reduce((n,note)=>n+(isSystemNote(note)?0:1),0);
        const nameOf=n=>({id:n.id,title:n.title||notePlainText(n.text||'').trim().slice(0,30)||'圖片筆記'});
        function compareWithCloud(revision,list){
            const mine=new Map(base.map(n=>[n.id,n])),added=[],changed=new Set(),updated=[],there=new Set();
            for(const n of list){
                there.add(n.id);if(isSystemNote(n))continue;
                const old=mine.get(n.id);if(!old)added.push(n);else if(!sameNote(old,n)){changed.add(n.id);updated.push(n);}
            }
            const removed=base.filter(n=>!there.has(n.id)&&!isSystemNote(n)).length;
            return {revision,added:added.map(nameOf),changed,updated:updated.map(nameOf),removed};
        }
        function checkCloud(){
            if(checkingCloud)return checkingCloud;
            if(running||!ready||cloudError||document.hidden||!signedIn()||Date.now()-lastCheckAt<2500)return null;
            lastCheckAt=Date.now();
            checkingCloud=(async()=>{
                const cloud=await chunkCloud.peek(baseHead);lastCheckOk=Date.now();
                // Another device already runs a newer release: this tab should be reloaded too (after saving).
                if(releaseNumber(cloud.release)>releaseNumber(noteDriveBoot.release))noteCloudNews.outdated(async()=>{await flush();location.reload();});
                if(running||!ready)return;
                if(cloud.skipped){await synchronize(true);return;}   // merge my skipped save back in at once
                if(!cloud.changed){remoteNews=null;noteCloudNews.hide();cloudCount=countNotes(base);status();return;}
                if(remoteNews?.revision===cloud.revision){status();return;}
                otherActiveAt=Date.now();
                // Already announced and the other device keeps writing: look at its text again only now and then.
                if(remoteNews&&noteCloudNews.isShown()&&Date.now()-newsAt<NEWS_EVERY)return;
                const remote=await chunkCloud.previewRemote();
                if(running||!ready||!remote)return;
                await noteTypingIdle();if(running||!ready)return;
                remoteNews=compareWithCloud(remote.revision,remote.records);newsAt=Date.now();cloudCount=countNotes(remote.records);
                noteCloudNews.show(remoteNews,showCloudVersion);status();
            })().catch(()=>{}).finally(()=>{checkingCloud=null;});
            return checkingCloud;
        }
        async function showCloudVersion(){while(running)await syncFinished;if(remoteNews)await synchronize(true);return !cloudError;}
        function watchOtherDevices(){
            for(const type of ['pointerdown','keydown','wheel','touchstart'])window.addEventListener(type,()=>{lastActivityAt=Date.now();},{passive:true,capture:true});
            document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkCloud();});
            window.addEventListener('focus',()=>void checkCloud());
            setInterval(()=>{
                const now=Date.now(),every=now-otherActiveAt<FAST_FOR?CHECK_FAST_MS:now-lastActivityAt>IDLE_AFTER?CHECK_IDLE_MS:CHECK_MS;
                if(now-lastCheckAt>=every-300)void checkCloud();
            },1000);
            scheduleStrayCheck(12000);setTimeout(()=>void dailyPageCheck(),45000);
            setTimeout(()=>void tidyThisDevice(),40000);
            // Ask the browser not to throw this site's data away when space runs low (Chrome and Safari decide without asking).
            if(!/firefox/i.test(navigator.userAgent))navigator.storage?.persist?.().catch(()=>{});
        }
        /* A few seconds after saving: did another device save at the very same moment, so that one of the two
           versions was skipped? Merge it back in. */
        function scheduleStrayCheck(delay=6000){
            if(strayTimer)return;
            strayTimer=setTimeout(async()=>{
                strayTimer=null;
                if(running||!ready||dirty||!signedIn()){scheduleStrayCheck(signedIn()?4000:60000);return;}
                try{await mergeStrays();}catch(_){/* asked again after the next save */}
            },delay);
        }
        async function mergeStrays(){
            for(const stray of await chunkCloud.strays()){
                const mine=chunkCloud.headInfo(),known=[mine.revision,...mine.lineage];if(known.includes(stray.revision))continue;
                const theirs=await chunkCloud.contentAt(stray.revision,stray.id);if(!theirs)continue;
                const start=stray.lineage.find(r=>known.includes(r)),common=start?await chunkCloud.contentAt(start):null;
                while(running)await syncFinished;
                await noteTypingIdle();checkpoint();
                if(running||!ready){scheduleStrayCheck();return;}
                const local=workspace,here=new Set(local.map(n=>n.id));
                normalizeLoadedData(common?common.records:theirs.records.filter(n=>here.has(n.id)));const old=packPayload();
                normalizeLoadedData(theirs.records);const other=packPayload();
                const merged=merge(local,old,other);chunkCloud.keepAssets(tokenIds(merged),{...common?.assets,...theirs.assets});
                normalizeLoadedData(merged);const next=packPayload();chunkCloud.absorb(stray.revision);
                if(next.length===local.length&&same([...next].sort(byId),[...local].sort(byId))){normalizeLoadedData(local);continue;}   // nothing was missing
                workspace=next;seq++;dirty=true;cloudVerified=false;touch();refreshUi();
                noteCloudNews.say('已把另一台裝置同時存的筆記合併進來');
                await synchronize();
            }
        }
        const byId=(a,b)=>String(a.id)<String(b.id)?-1:1;
        /* Once a day, in the background: are all text pages still in Drive? Missing ones are sent again. */
        async function dailyPageCheck(){
            const key=scope+':pages-checked';let last=0;try{last=Number(localStorage.getItem(key))||0;}catch(_){}
            if(Date.now()-last<86400000)return;
            if(running||dirty||!ready||!signedIn()||document.hidden){setTimeout(()=>void dailyPageCheck(),60000);return;}
            try{
                const missing=await chunkCloud.missingPages();
                if(missing&&!running){seq++;dirty=true;cloudVerified=false;status();await synchronize();}
                if(!cloudError)localStorage.setItem(key,String(Date.now()));
            }catch(_){}
        }
        /* Old copies that earlier saves left in this browser (see tidyCache), when nothing else is going on. */
        async function tidyThisDevice(){
            if(running||dirty||!ready||!cloudVerified||editSession||noteTypingActive(5000)){setTimeout(()=>void tidyThisDevice(),30000);return;}
            try{await chunkCloud.tidyCache();}catch(_){}
            setTimeout(()=>void tidyThisDevice(),20*60000);
        }
        async function flush(){
            capture();checkpoint();
            // An in-flight request may contain an older snapshot. Wait for it, then
            // persist the changes captured by this explicit save before returning.
            while(running)await syncFinished;
            if(dirty||!ready||!cloudVerified||cloudError)await synchronize();
        }
        async function restoreForm(savedDraft) {
            if(!savedDraft)return;
            savedDraft=noteSafeContent.note(savedDraft);
            if(savedDraft.original)savedDraft.original=noteSafeContent.note(savedDraft.original);
            await chunkCloud.ensureAssetIds(tokenIds(savedDraft));
            restoring=true;
            try{
                const original=savedDraft.original?unpackNote(savedDraft.original):null;
                if(!notesData.some(n=>n.id===savedDraft.id)&&original)notesData.push(original);
                if(notesData.some(n=>n.id===savedDraft.id))await openEditModal(savedDraft.id);else openAddModal();
                editingNoteId=notesData.some(n=>n.id===savedDraft.id)?savedDraft.id:null;
                $('note-title-input').value=savedDraft.title||'';$('modal-text').innerHTML=sanitizeNoteHtml(unpackHtml(savedDraft.text));
                currentPastedImages=(savedDraft.images||[]).map(resolveAsset);currentGalleryImageEdits=Object.fromEntries(Object.entries(savedDraft.galleryImageEdits||{}).map(([k,v])=>[k,typeof v==='string'?JSON.parse(resolveAsset(v)):structuredClone(v)]));pendingCategoryIds=savedDraft.categoryIds||[];
                renderPreviewGrid();prepareInlineImagesInEditor();prepareNoteTablesInEditor();prepareArrowNoteLists();
                editSession={id:savedDraft.id,isNew:savedDraft.isNew,createdAt:savedDraft.createdAt||new Date().toISOString(),original,historyRecorded:false,seen:savedDraft.seen||null};draft=savedDraft;
                const range=document.createRange();range.selectNodeContents($('modal-text'));range.collapse(false);setInlineImageRange(range);
                if(savedDraft.imageEditor){const recovered=unpackImageDraft(savedDraft.imageEditor);const target=recovered.gallery!=null?{gallery:recovered.gallery}:{image:$('modal-text').querySelectorAll('img[data-inline-image="1"]')[recovered.imageIndex]};if(target.image||target.gallery!=null)await noteImageEditor.open(target,recovered);}
                showPreviewModeToast('已還原上次尚未關閉的筆記草稿。');
            }finally{restoring=false;if(editSession)notePieces.open();changed();}
        }
        async function start() {
            installUi();initialized=true;
            await chunkCloud.initializeCache();
            let record=null,tail=null;
            try{tail=JSON.parse(localStorage.getItem(tailKey)||'null');}catch(_){}
            try{
                await openDatabase();const store=db.transaction('state').objectStore('state');
                const [full,typed]=await Promise.all([request(store.get('current')),request(store.get('current-draft'))]);
                record=full&&typed&&typed.stamp>(full.stamp||0)?{...full,draft:typed.draft,stamp:typed.stamp}:full;
            }
            catch(e){dbError='瀏覽器無法使用大型圖片草稿空間；文字仍會嘗試保留，建議先下載備份。';}
            try{
                for(const[id,value]of Object.entries(tail?.assets||{})){assets.set(id,value);byValue.set(value,id);pendingAssets.set(id,value);}
                const restoreSource=tail&&tail.stamp>(record?.stamp||0)?tail:record;
                chunkCloud.rememberRemoteIds(tokenIds(restoreSource?.base||[]));
                chunkCloud.primeRecords(restoreSource?.base||[]);
                const draftIds=new Set(tokenIds([record?.draft,tail?.draft]));
                const ids=tokenIds([record,tail]).filter(id=>draftIds.has(id)||!chunkCloud.hasRemoteAsset(id));
                if(ids.length&&db){const tx=db.transaction('assets'),store=tx.objectStore('assets');await Promise.all(ids.map(async id=>{if(assets.has(id))return;const value=await request(store.get(id));if(value!=null){assets.set(id,value);byValue.set(value,id);}}));}
                const latest=tail&&tail.stamp>(record?.stamp||0)?tail:record;
                if(latest){workspace=latest.workspace||[];base=latest.base||[];baseHead=latest.baseHead||null;upgradePending=latest.verificationVersion!==3&&workspace.length>0;dirty=!!latest.dirty;lastCloudAt=latest.lastCloudAt||'';lastContentAt=latest.lastContentAt||'';stamp=latest.stamp||0;durableStamp=record?.stamp||0;normalizeLoadedData(workspace);refreshUi();if(latest.draft)await restoreForm(latest.draft);}
            }catch(e){localError='部分本機備份無法完整讀取，請在同步狀態中下載備份，並檢查瀏覽器儲存空間。';}
            const noteModal=$('noteModal');
            noteModal.addEventListener('input',changed,true);noteModal.addEventListener('change',changed,true);
            // Selection, drag markers and preview decorations are not saved content.
            const transientClasses=new Set('image-selected inline-image-dragging controls-open controls-below note-table-dragging cell-selection-mode table-cell-selected table-cell-anchor table-active-cell note-fold-open note-editor-image-loading note-editor-image-error'.split(' '));
            const contentClasses=value=>(value||'').split(/\s+/).filter(name=>name&&!transientClasses.has(name)).sort().join(' ');
            const transientNode=node=>node.nodeType===Node.TEXT_NODE?!node.data.replace(/\u200B/g,''):node.nodeType===Node.ELEMENT_NODE&&node.matches('.inline-image-controls,.inline-drop-marker,.inline-annotation-overlay,.annotation-badge,.note-table-controls,.table-drop-marker,[data-selection-bookmark]');
            new MutationObserver(records=>{
                const relevant=records.some(record=>{
                    if(record.target.parentElement?.closest('.inline-image-controls,.note-table-controls,[data-selection-bookmark]'))return false;
                    if(record.type==='attributes'&&record.attributeName==='class')return contentClasses(record.oldValue)!==contentClasses(record.target.getAttribute('class'));
                    if(record.type==='childList')return [...record.addedNodes,...record.removedNodes].some(node=>!transientNode(node));
                    return true;
                });
                if(relevant)changed();
            }).observe($('modal-text'),{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true,attributeFilter:['src','data-note-image-edit','style','class','colspan','rowspan']});
            new MutationObserver(changed).observe($('preview-grid'),{childList:true});
            window.addEventListener('online',()=>{cloudError='';void synchronize(true);});
            window.addEventListener('offline',()=>{cloudError='目前已離線，本機內容會保留；連線後自動重試。';status();});
            document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){capture();checkpoint();writeTail();void persist();}});
            window.addEventListener('pagehide',()=>{capture();writeTail();void persist();});
            window.addEventListener('beforeunload',event=>{capture();writeTail();if((editSession||dirty)&&!tailSafe&&durableStamp<stamp){event.preventDefault();event.returnValue='';}});
            if(!dbError&&!localError){dropTail();setTimeout(()=>void dropOtherTails(),15000);}
            void synchronize();status();watchOtherDevices();
        }
        function downloadTextBackup() {
            capture();checkpoint();
            const payload={format:'pharmacy-notes-text-backup-v1',textOnly:true,book:noteDriveBoot.book,exportedAt:new Date().toISOString(),notes:notesData.map(note=>({id:note.id,title:note.title||'',text:notePlainText(note.text),categoryIds:getNoteCategoryIds(note),starred:!!note.starred})),draft:draft?{title:draft.title||'',text:notePlainText(draft.text)}:null};
            const url=URL.createObjectURL(new Blob([JSON.stringify(payload,null,2)],{type:'application/json'})),link=document.createElement('a');link.href=url;link.download=document.title+'-純文字備份-'+localDateKey()+'.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
        }
        async function downloadBackup() {
            const button=$('sync-backup');if(button.disabled)return;button.disabled=true;button.textContent='準備完整備份…';
            try{
                capture();const savedNotes=packPayload(),savedDraft=draft?structuredClone(draft):null;
                await chunkCloud.ensureAssetIds(tokenIds([savedNotes,savedDraft]));
                const payload={notes:unpackPayload(savedNotes),draft:savedDraft?{...savedDraft,text:unpackHtml(savedDraft.text),images:savedDraft.images.map(resolveAsset),galleryImageEdits:Object.fromEntries(Object.entries(savedDraft.galleryImageEdits||{}).map(([k,v])=>[k,JSON.parse(resolveAsset(v))])),original:savedDraft.original?unpackNote(savedDraft.original):null,imageEditor:unpackImageDraft(savedDraft.imageEditor)}:null,exportedAt:new Date().toISOString()};
                const url=URL.createObjectURL(new Blob([JSON.stringify(payload)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download=document.title+'-備份-'+new Date().toISOString().slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
            }catch(error){alert('完整備份需要讀取尚未下載的圖片；目前未能全部讀取，沒有輸出缺圖備份。請連線後重試。');}
            finally{button.disabled=false;button.textContent='下載完整備份';}
        }
        async function waitForCloud(signal){
            noteDriveCheckSignal(signal);capture();checkpoint();
            while(running){noteDriveCheckSignal(signal);await new Promise(r=>setTimeout(r,80));}
            noteDriveCheckSignal(signal);if(dirty)await synchronize();noteDriveCheckSignal(signal);
            if(dirty||cloudError)throw new Error(cloudError||'目前仍有待同步修改，請先重試同步。');
        }
        async function importDriveData(data,{merge=false,legacy=false,signal}={}){
            noteDriveCheckSignal(signal);
            if(!ready||running)throw new Error('請先完成雲端連線，再匯入備份。');
            if(!merge&&(notesData.length||editHistory.length||categoryDefinitions.length))throw new Error('舊雲端搬移只可匯入空白科目；已有資料請改用 JSON 補入。');
            const packed=legacy&&Array.isArray(data?.packed),raw=packed?data.packed:(data?.notes||data),importedDraft=data?.draft;
            const validList=Array.isArray(raw)&&!raw.some(n=>!n||!['string','number'].includes(typeof n.id)||!String(n.id)||String(n.id).length>250)&&new Set(raw.map(n=>String(n.id))).size===raw.length;
            if(!validList)throw new Error('備份缺少有效的筆記清單，沒有寫入雲端。');
            if(!packed&&tokenIds([raw,importedDraft]).length)throw new Error('這份備份含有尚未下載的圖片參照；請回舊網站下載「完整備份」。');
            if(importedDraft&&(!['string','number'].includes(typeof importedDraft.id)||typeof importedDraft.text!=='string'))throw new Error('備份的未完成草稿格式不正確，沒有寫入雲端。');
            if(noteImageEditor.isOpen())throw new Error('請先套用或關閉目前的圖片編輯，再匯入備份。');
            if(data?.textOnly)throw new Error('這是純文字備份，適合閱讀與另存文字；請使用完整備份 JSON 還原圖片、格式與版本。');
            const before=packPayload();let incoming,draftCopy=null,draftId=null,draftTargetId=null;
            try{
                normalizeLoadedData(packed?unpackPayload(raw):Array.isArray(data)?raw:{...data,notes:raw});
                if(importedDraft){
                    const backup={...importedDraft,title:(importedDraft.title||'未命名筆記')+'（匯入的未完成草稿）',createdAt:importedDraft.createdAt||data?.exportedAt,categoryIds:importedDraft.categoryIds||[]};
                    delete backup.original;delete backup.isNew;delete backup.imageEditor;
                    draftCopy=packNote(backup);
                }
                incoming=packPayload();
            }finally{normalizeLoadedData(before);}
            const candidates=tokenIds([incoming,draftCopy]).map(id=>[id,assets.get(id)]).filter(([,value])=>typeof value==='string');
            const matched=await chunkCloud.matchBackupAssets(candidates,signal);noteDriveCheckSignal(signal);
            const rewrite=value=>JSON.parse(JSON.stringify(value).replace(/note-local-asset:([a-zA-Z0-9-]+)/g,(all,id)=>matched.aliases[id]?tokenPrefix+matched.aliases[id]:all));
            incoming=rewrite(incoming);if(draftCopy)draftCopy=rewrite(draftCopy);
            const canonical=note=>{
                const value=JSON.parse(JSON.stringify(note).replace(/note-local-asset:([a-zA-Z0-9-]+)/g,(all,id)=>matched.fingerprints[id]?'note-sha256:'+matched.fingerprints[id]:all));
                delete value.updatedAt;return stable(value);
            };
            const digest=async value=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value)))].map(n=>n.toString(16).padStart(2,'0')).join('');
            if(draftCopy){draftId='imported-draft-'+(await digest(canonical(draftCopy))).slice(0,24);draftCopy.id=draftId;draftTargetId=draftId;incoming.splice(Math.max(0,incoming.length-2),0,draftCopy);}
            const result={added:0,unchanged:0,copies:0,recovered:matched.recovered};
            let next=incoming;
            if(merge){
                next=structuredClone(before);
                const categoryCarrier=list=>list.find(n=>n.id===CATEGORY_SYSTEM_ID),historyCarrier=list=>list.find(n=>n.id===HISTORY_SYSTEM_ID);
                const currentCategories=categoryCarrier(next),importedCategories=categoryCarrier(incoming),categoryMap=new Map((currentCategories?.records||[]).map(n=>[n.id,n])),categoryAliases=new Map();
                for(const item of importedCategories?.records||[]){
                    const current=categoryMap.get(item.id);
                    if(!current)categoryMap.set(item.id,item);
                    else if(current.name!==item.name){
                        const existing=[...categoryMap.values()].find(n=>n.name===item.name);
                        const id=existing?.id||'json-category-'+(await digest(stable(item))).slice(0,20);categoryAliases.set(item.id,id);if(!existing)categoryMap.set(id,{...item,id});
                    }
                }
                if(currentCategories)currentCategories.records=[...categoryMap.values()];
                const history=historyCarrier(next),historyMap=new Map((history?.records||[]).map(n=>[n.id,n]));
                for(const item of historyCarrier(incoming)?.records||[])if(!historyMap.has(item.id))historyMap.set(item.id,item);
                if(history)history.records=[...historyMap.values()];
                const byId=new Map(next.map(n=>[JSON.stringify(n.id),n]));
                for(const original of incoming){
                    if(original.id===CATEGORY_SYSTEM_ID||original.id===HISTORY_SYSTEM_ID||original.id===DRAW_LOG_SYSTEM_ID)continue;
                    if(isRecoveryCarrier(original)){
                        const existing=next.find(n=>n.id===original.id);
                        if(!existing)next.push(original);
                        else if((Date.parse(original.record.updatedAt||original.record.capturedAt)||0)>(Date.parse(existing.record.updatedAt||existing.record.capturedAt)||0))next[next.indexOf(existing)]=original;
                        continue;
                    }
                    const note={...original,categoryIds:(original.categoryIds||[]).map(id=>categoryAliases.get(id)||id)},key=JSON.stringify(note.id),current=byId.get(key);
                    if(!current){next.push(note);byId.set(key,note);result.added++;continue;}
                    if(canonical(note)===canonical(current)){result.unchanged++;continue;}
                    const copyId='json-copy-'+(await digest(canonical(note))).slice(0,24);
                    if(note.id===draftId)draftTargetId=copyId;
                    if(byId.has(JSON.stringify(copyId))){result.unchanged++;continue;}
                    const copy={...note,id:copyId,title:(note.title||'未命名筆記')+'（JSON 備份副本）'};next.push(copy);byId.set(JSON.stringify(copyId),copy);result.copies++;
                }
            }else result.added=incoming.filter(n=>n.id!==CATEGORY_SYSTEM_ID&&n.id!==HISTORY_SYSTEM_ID&&n.id!==DRAW_LOG_SYSTEM_ID&&!isRecoveryCarrier(n)).length;
            noteDriveCheckSignal(signal);
            normalizeLoadedData(next);workspace=packPayload();seq++;dirty=true;touch();refreshUi();await synchronize();
            if(cloudError||dirty)throw new Error(cloudError||'匯入資料尚未完全同步，本機草稿已保留。');
            if(importedDraft?.imageEditor){
                // Preserve unfinished annotations separately from the saved note.
                const copy={...importedDraft,id:draftTargetId,isNew:false,original:null};await restoreForm(copy);capture();await persist();
                showPreviewModeToast('筆記已匯入，另保留未完成的圖片編輯草稿；請套用後儲存。');
            }
            return {...result,remaining:chunkCloud.state().remaining};
        }

        return {refreshStatus:status,snapshot:note=>structuredClone(packNote(note)),restoreSnapshot:async note=>{await chunkCloud.ensureAssetIds(tokenIds(note));return noteSafeContent.note(unpackNote(structuredClone(note)));},hasOpenEditor:()=>!!editSession,resolveEditorValue,imageSearchIds,pictureEditIds,leaveUnchanged,waitForCloud,importDriveData,hasUnsavedChanges:()=>dirty||editorPending||noteImageEditor.isOpen(),hasPendingCloud:()=>!cloudVerified||!ready||dirty||running||editorPending||capturePending||noteImageEditor.isOpen()||!!cloudError,refreshCloudImages:()=>refreshUi(),start,begin,changed,capture,closing,saveCurrent,queueSave,flush,packImages,resetRenderedImages,prepareRenderedImages,renderedImageSource,prepareNoteForEditing};
    })();




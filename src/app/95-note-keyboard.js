/* Source: 95-note-keyboard.js */
/* Floating mouse keyboard (right-click twice in the note editor). It owns no note content.
 *  - v57: one row of tabs. 我的 = the pinned symbols (fixed places, own words too) and below them the recently used ones;
 *    it is what every opening starts with. 英文／數字 and 注音 are the two small keys at the end of the row.
 *  - Every symbol has one place only (Δ is the exception: Greek alphabet and 數學).
 *  - It opens beside the mouse, on the side where it hides the least, and never on the line that is being written.
 *  - A bracket key puts the brackets around selected words; every other key replaces them, like typing (the owner
 *    replaces 2+ with ²⁺ that way: keep the ready-made keys).
 *  - v61: two big keys on the 上下標 page raise or lower ANY words (he needs it for formulas): 34-note-scripts.js.
 * Zhuyin data derived from McBopomofo (https://github.com/openvanilla/McBopomofo).
 * MIT License, Copyright (c) 2011-2026 Mengjuei Hsieh et al.
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 * THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
 * IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
 * FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
 * AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
 * LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
 * OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
 * SOFTWARE.
 */
const noteFloatingKeyboard=(()=>{
    const $=id=>document.getElementById(id),modes=['symbols','english','zhuyin'];
    const defaultWidth=420,minWidth=300,maxWidth=760,candidateCount=6,commands={};
    // part = [name, symbols]; columns = that many per line (wide = unless the keyboard is made narrow); cell = narrowest key in px.
    const symbolGroups={
        script:{name:'上下標',columns:10,parts:[['上標',[...'⁰¹²³⁴⁵⁶⁷⁸⁹']],['下標',[...'₀₁₂₃₄₅₆₇₈₉']],['正負、電荷',['⁺','⁻','²⁺','³⁺','²⁻','³⁻','₊','₋']]]},
        common:{name:'箭頭★',title:'箭頭、星號、打勾、圖形',parts:[['箭頭',['→','←','↑','↓','↔','⇒','⇔','↗','↘','↳']],['圖形',['★','☆','※','✓','✗','☑','☐','●','○','■','□','▲','△','▼','▽','◆','◇']]]},
        greek:{name:'希臘',title:'希臘字母',columns:13,wide:true,parts:[['小寫',[...'αβγδεζηθικλμνξοπρστυφχψω','ς']],['大寫',[...'ΑΒΓΔΕΖΗΘΙΚΛΜΝΞΟΠΡΣΤΥΦΧΨΩ']]]},
        physchem:{name:'化學',title:'反應、離子、藥動常數',cell:43,parts:[
            ['反應、鍵、狀態',['⇌','hν','‡','═','≡','⌬','δ⁺','δ⁻','e⁻','(s)','(l)','(g)','(aq)','(R)','(S)']],
            ['離子、分子',['H⁺','OH⁻','H₃O⁺','Na⁺','K⁺','Ca²⁺','Mg²⁺','Cl⁻','HCO₃⁻','NH₄⁺','SO₄²⁻','PO₄³⁻','CO₂','O₂','H₂O','¹⁴C','³H','¹³¹I','⁹⁹ᵐTc']],
            ['藥動、常數',['pKₐ','Kₐ','Kₘ','Vₘₐₓ','Cₘₐₓ','Tₘₐₓ','t½','kₑ','ED₅₀','LD₅₀','IC₅₀','EC₅₀']]]},
        math:{name:'數學',parts:[['運算',['+','−','×','÷','=','≠','≈','≤','≥','±','∓','∞','∝','√','∑','∏','∫','∂','Δ','∇']],['集合、邏輯',['∈','∉','∪','∩','⊂','⊃','∴','∵']]]},
        punctuation:{name:'標點',columns:12,wide:true,parts:[['括號（選了字再按，會包住那些字）',['「','」','『','』','（','）','【','】','《','》','〈','〉']],['標點',['，','。','、','；','：','！','？','…','—','·','～','®','©','™']]]},
        unit:{name:'單位',cell:44,parts:[['',['％','‰','°','℃','℉','μg','mg','g','mL','L','mmHg','mEq','mol/L','mOsm','ppm','Å','nm','Da','Hz']]]}
    };
    // Typing one of a pair with words selected puts both around them.
    const PAIRS=new Map(['「」','『』','（）','【】','《》','〈〉','()','[]'].flatMap(pair=>[[pair[0],pair],[pair[1],pair]]));
    const SCRIPT=/^[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻₀₁₂₃₄₅₆₇₈₉₊₋]+$/;
    const symbolLabels={'⇌':'可逆反應／平衡','↑':'上升、氣體生成','↓':'下降、沉澱','hν':'光照','‡':'過渡態','°':'度／標準狀態','═':'雙鍵','≡':'參鍵','⌬':'苯環',
        'δ⁺':'部分正電','δ⁻':'部分負電','e⁻':'電子','(s)':'固體','(l)':'液體','(g)':'氣體','(aq)':'水溶液','(R)':'R 構型','(S)':'S 構型',
        'pKₐ':'pKa','Kₐ':'酸解離常數','Kₘ':'Michaelis 常數','Vₘₐₓ':'最大反應速率','Cₘₐₓ':'最高血中濃度','Tₘₐₓ':'達最高濃度時間','t½':'半衰期','kₑ':'排除速率常數',
        'ED₅₀':'半數有效劑量','LD₅₀':'半數致死劑量','IC₅₀':'半數抑制濃度','EC₅₀':'半數有效濃度','Å':'埃（10⁻¹⁰ m）','mOsm':'毫滲透莫耳','⁹⁹ᵐTc':'鎝-99m'};
    const greekNames=['alpha','beta','gamma','delta','epsilon','zeta','eta','theta','iota','kappa','lambda','mu','nu','xi','omicron','pi','rho','sigma','tau','upsilon','phi','chi','psi','omega'];
    const greekLabels=Object.fromEntries([... 'αβγδεζηθικλμνξοπρστυφχψω'].flatMap((c,i)=>[[c,greekNames[i]],[c.toUpperCase(),greekNames[i]+' 大寫']]));
    const englishRows=['1234567890-=','qwertyuiop[]','asdfghjkl;\'','zxcvbnm,./'];
    const shifted={'1':'!','2':'@','3':'#','4':'$','5':'%','6':'^','7':'&','8':'*','9':'(','0':')','-':'_','=':'+','[':'{',']':'}',';':':',"'":'"',',':'<','.':'>','/':'?','`':'~','\\':'|'};
    const phoneticRows=[['ㄅ','ㄉ','ˇ','ˋ','ㄓ','ˊ','˙','ㄚ','ㄞ','ㄢ','ㄦ'],['ㄆ','ㄊ','ㄍ','ㄐ','ㄔ','ㄗ','ㄧ','ㄛ','ㄟ','ㄣ'],['ㄇ','ㄋ','ㄎ','ㄑ','ㄕ','ㄘ','ㄨ','ㄜ','ㄠ','ㄤ'],['ㄈ','ㄌ','ㄏ','ㄒ','ㄖ','ㄙ','ㄩ','ㄝ','ㄡ','ㄥ']];
    const phoneticHints=['1234567890-','qwertyuiop','asdfghjkl;','zxcvbnm,./'];
    const phoneticGroups=['ㄅㄆㄇㄈㄉㄊㄋㄌㄍㄎㄏㄐㄑㄒㄓㄔㄕㄖㄗㄘㄙ','ㄧㄨㄩ','ㄚㄛㄜㄝㄞㄟㄠㄡㄢㄣㄤㄥㄦ','ˉˊˇˋ˙'];
    let panel,modal,editor,title,trigger,initialized=false,shown=false,mode='symbols',group='mine',shift=false,englishShift=null,lastSymbolKey='';
    let target=null,epoch=-1,ownEdit=false,physicalComposing=false,drag=null,sizing=null,panelWidth=defaultWidth,resizeFrame=0,statusTimer=0;
    let preferences={v:1,layout:2,custom:[],recent:[],width:defaultWidth},storageKey='',cancelNextClick=false;
    let arranging=false,adding=false,pinDrag=null,waitingRender=false,edge={left:16,top:16},pointer=null;   // edge: the side of the panel that stays where it is when the page gets taller
    let phonetic=['','','',''],candidatePage=0,candidates=[],dictionary=null,dictionaryJob=null;
    const uid=()=>crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
    function safeText(value,limit=64){return typeof value==='string'?[...value.replace(/[\u0000-\u001f\u007f]/g,' ').trim().normalize('NFC')].slice(0,limit).join(''):'';}
    function cleanPreferences(value){
        const seen=new Set(),custom=[];
        for(const item of Array.isArray(value?.custom)?value.custom.slice(0,200):[]){
            const text=safeText(item?.text);if(!text||seen.has(text))continue;seen.add(text);
            custom.push({id:/^[a-zA-Z0-9-]{1,100}$/.test(item.id||'')?item.id:uid(),text,label:safeText(item.label,30)});
        }
        const width=Number.isFinite(value?.width)?Math.max(minWidth,Math.min(value.width,maxWidth)):defaultWidth;
        return {v:1,layout:2,custom,recent:[...new Set((Array.isArray(value?.recent)?value.recent:[]).map(x=>safeText(x)).filter(Boolean))].slice(0,16),width:value?.layout===2?width:Math.min(defaultWidth,width)};
    }
    function readPreferences(){try{const raw=JSON.parse(localStorage.getItem(storageKey)||'null');if(raw?.v===1)preferences=cleanPreferences(raw);}catch(_){}}
    // (preferences.custom = the 自訂 symbols of v56 and older; they are copied into the pins once and left alone here)
    function savePreferences(){try{localStorage.setItem(storageKey,JSON.stringify(preferences));}catch(_){}}
    function message(text){if(!panel)return;clearTimeout(statusTimer);$('nk-status').textContent=text;statusTimer=setTimeout(()=>{if(panel)$('nk-status').textContent='';},4500);}
    function available(){return modal?.classList.contains('active')&&!modal.inert&&!isPreviewMode&&!document.querySelector('.modal-overlay.active:not(#noteModal),dialog[open],#imageViewer.active');}
    function resetTarget(){target=null;epoch=noteOpenRequest;phonetic=['','','',''];candidatePage=0;candidates=[];physicalComposing=false;}
    function captureTarget(){
        if(!modal?.classList.contains('active')||ownEdit)return;
        if(epoch!==noteOpenRequest)resetTarget();
        if(document.activeElement===title){target={kind:'title',start:title.selectionStart??title.value.length,end:title.selectionEnd??title.value.length,direction:title.selectionDirection};}
        else{
            const selection=window.getSelection();if(!selection?.rangeCount)return;
            const range=selection.getRangeAt(0);if(!editor.contains(range.commonAncestorContainer))return;
            target={kind:'body',range:range.cloneRange(),backward:!range.collapsed&&selection.anchorNode===range.endContainer&&selection.anchorOffset===range.endOffset};
        }
    }
    function restoreTarget(){
        if(!available()||epoch!==noteOpenRequest){hide();return null;}
        if(physicalComposing){message('請先完成目前輸入法的選字。');return null;}
        if(!target){message('請先點一下筆記中的插入位置。');return null;}
        if(target.kind==='title'){
            title.focus({preventScroll:true});title.setSelectionRange(Math.min(target.start,title.value.length),Math.min(target.end,title.value.length),target.direction||'none');return title;
        }
        if(!target.range.startContainer.isConnected||!target.range.endContainer.isConnected||!editor.contains(target.range.commonAncestorContainer)){
            target=null;message('文字位置已變動，請點一下要繼續輸入的位置。');return null;
        }
        savedEditorRange=target.range.cloneRange();savedEditorSelectionBackward=target.backward;savedEditorFocusHost=getEditorFocusHostFromRange(savedEditorRange);restoreEditorSelection();return savedEditorFocusHost||editor;
    }
    function notifyInput(host,type,data=null){host.dispatchEvent(new InputEvent('input',{bubbles:true,inputType:type,data}));}
    function beforeInput(host,type,data=null){return host.dispatchEvent(new InputEvent('beforeinput',{bubbles:true,cancelable:true,inputType:type,data}));}
    function typeText(text){
        const host=restoreTarget();if(!host)return false;
        ownEdit=true;let done=false;
        try{
            if(host===title){
                const room=title.maxLength-(title.value.length-(title.selectionEnd-title.selectionStart));let limited='';
                for(const char of text){if(limited.length+char.length>room)break;limited+=char;}
                if(limited!==text)message('標題最多 100 個字元。');text=limited;if(!text)return false;
            }
            if(!beforeInput(host,'insertText',text)){done=true;return true;}
            done=document.execCommand('insertText',false,text);
            if(!done){
                if(host===title)title.setRangeText(text,title.selectionStart,title.selectionEnd,'end');
                else{const r=window.getSelection().getRangeAt(0),node=document.createTextNode(text);r.deleteContents();r.insertNode(node);r.setStartAfter(node);r.collapse(true);window.getSelection().removeAllRanges();window.getSelection().addRange(r);}
                notifyInput(host,'insertText',text);done=true;
            }
            return done;
        }finally{ownEdit=false;captureTarget();} // Native/fallback input already reaches note autosave.
    }
    function keyCommand(action){
        if(mode==='zhuyin'&&phonetic.some(Boolean)){
            if(action==='backspace'){for(let i=3;i>=0;i--)if(phonetic[i]){phonetic[i]='';break;}candidatePage=0;renderPhonetic();return;}
            if(action==='space'&&!phonetic[3]){phonetic[3]='ˉ';candidatePage=0;renderPhonetic();return;}
            if(action==='enter'||action==='space'){const first=candidates[candidatePage*candidateCount];if(first)chooseCandidate(first);else message('目前沒有候選字，請調整注音或聲調。');return;}
        }
        if(action==='space'){typeText(' ');return;}
        const host=restoreTarget();if(!host)return;ownEdit=true;
        try{
            const keys={enter:'Enter',backspace:'Backspace',delete:'Delete',left:'ArrowLeft',right:'ArrowRight'};
            if(keys[action]&&!host.dispatchEvent(new KeyboardEvent('keydown',{key:keys[action],code:keys[action],bubbles:true,cancelable:true})))return;
            if(action==='left'||action==='right'){
                if(host===title){
                    let pos=action==='left'?title.selectionStart:title.selectionEnd;
                    if(title.selectionStart===title.selectionEnd){let chunks=[];if(typeof Intl.Segmenter==='function')chunks=[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(title.value)].map(x=>x.index);else{let offset=0;for(const c of title.value){chunks.push(offset);offset+=c.length;}}const points=[...new Set([0,...chunks,title.value.length])];pos=action==='left'?(points.filter(x=>x<pos).at(-1)??0):(points.find(x=>x>pos)??title.value.length);}
                    title.setSelectionRange(pos,pos);
                }else window.getSelection()?.modify?.('move',action==='left'?'backward':'forward','character');
                return;
            }
            if(action==='enter'&&host===title){message('標題是單行；請點正文後再換行。');return;}
            const types={enter:'insertParagraph',backspace:'deleteContentBackward',delete:'deleteContentForward',undo:'historyUndo',redo:'historyRedo'};
            if(types[action]&&beforeInput(host,types[action]))document.execCommand(({enter:'insertParagraph',backspace:'delete',delete:'forwardDelete',undo:'undo',redo:'redo'})[action],false,null);
        }finally{ownEdit=false;captureTarget();}
    }
    function button(text,attributes={},label=''){
        const node=document.createElement('button');node.type='button';node.textContent=text;
        for(const [key,value] of Object.entries(attributes))node.dataset[key]=value;
        if(label){node.title=label;node.setAttribute('aria-label',label);}return node;
    }
    /* What is selected, from the first to the last real character: [node, offset] at both ends. Formulas and pictures count
       as one character. Spaces at the ends stay outside (a double click on Windows also selects the space after a word). */
    function selectedEnds(range){
        const root=range.commonAncestorContainer,walker=document.createTreeWalker(root.nodeType===3?root.parentNode:root,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,{acceptNode:node=>{
            if(node.nodeType===3)return NodeFilter.FILTER_ACCEPT;
            return node.matches('img,[data-note-math]')?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_SKIP;
        }});
        let first=null,last=null,atom=null;
        for(let node;(node=walker.nextNode());){
            if(atom?.contains(node))continue;
            if(!range.intersectsNode(node))continue;
            if(node.nodeType===1){atom=node;const index=[...node.parentNode.childNodes].indexOf(node);first??=[node.parentNode,index];last=[node.parentNode,index+1];continue;}
            const from=node===range.startContainer?range.startOffset:0,to=node===range.endContainer?range.endOffset:node.data.length,text=node.data.slice(from,to),bare=text.replace(/[\s\u200B]+$/,'');
            if(!bare.trim())continue;
            first??=[node,from+text.search(/[^\s\u200B]/)];last=[node,from+bare.length];
        }
        return first&&{first,last};
    }
    /* 「」 around the selected words; the caret goes behind them, so the next key does not replace the words.
       Returns null when nothing is selected (then the key types one bracket, as before). */
    function wrapSelection([open,close]){
        if(getSelectedTableCells().length>1)return null;
        const host=restoreTarget();if(!host)return false;
        if(host===title){
            const from=title.selectionStart,to=title.selectionEnd;if(from===to)return null;
            if(title.value.length+2>title.maxLength){message('標題最多 100 個字元。');return false;}
            title.setRangeText(close,to,to);title.setRangeText(open,from,from);title.setSelectionRange(to+2,to+2);notifyInput(title,'insertText',open+close);captureTarget();return true;
        }
        const range=getSelection().getRangeAt(0),ends=range.collapsed?null:selectedEnds(range);if(!ends)return null;
        ownEdit=true;noteEditorHistory.step();
        try{
            const put=([node,offset],text)=>{
                if(node.nodeType===3){node.insertData(offset,text);return [node,offset+text.length];}
                const added=document.createTextNode(text);node.insertBefore(added,node.childNodes[offset]||null);return [added,text.length];
            };
            const after=put(ends.last,close);put(ends.first,open);
            if(after[0]===ends.first[0]&&after[0].nodeType===3)after[1]+=open.length;
            const caret=document.createRange();caret.setStart(...after);caret.collapse(true);const selection=getSelection();selection.removeAllRanges();selection.addRange(caret);
            notifyInput(host,'insertText',open+close);
        }finally{ownEdit=false;noteEditorHistory.step();captureTarget();}
        return true;
    }
    /* 上標／下標 for any words (v61). */
    function applyScript(command){
        const cells=getBulkFormatTableCells();
        if(!cells.length){const host=restoreTarget();if(!host)return;if(host===title){message('標題不能改上下標，請用下面現成的 ² ₂。');return;}}
        ownEdit=true;noteEditorHistory.step();const scroll=editor.scrollTop;
        try{if(cells.length)applyCommandToTableCells(cells,command);else noteScripts.toggle(command,selectedEnds);editor.scrollTop=scroll;rememberEditorSelection();}
        finally{ownEdit=false;noteEditorHistory.step();captureTarget();paintScripts();}
    }
    function paintScripts(){for(const key of panel?.querySelectorAll('[data-nk-script]')||[])key.setAttribute('aria-pressed',String(target?.kind==='body'&&noteScripts.isOn(key.dataset.nkScript)));}
    function scriptKeys(){
        return [['superscript','上標','sup'],['subscript','下標','sub']].map(([command,name,tag])=>{
            const key=button('',{nkScript:command},name+'：選好字再按，那些字變成'+name+'；沒有選字，接下來打的字都是'+name+'，再按一次結束');
            key.innerHTML='<span class="nk-script-sample">x<'+tag+'>字</'+tag+'></span>'+name;key.disabled=arranging;return key;
        });
    }
    /* Symbols whose fonts are wider on this computer: first without the pale x, then smaller, never 「x…」. */
    function fitScriptKeys(){
        for(const key of panel.querySelectorAll('.nk-script')){
            const tight=()=>key.scrollWidth>key.clientWidth;key.style.fontSize='';
            if(tight()&&[...key.dataset.nkText].length>1)key.querySelector('.nk-base')?.remove();
            for(let size=parseFloat(getComputedStyle(key).fontSize)-1;tight()&&size>=10;size--)key.style.fontSize=size+'px';
        }
    }
    function typeKey(text){const wrapped=PAIRS.has(text)?wrapSelection(PAIRS.get(text)):null;return wrapped===null?typeText(text):wrapped;}
    // Pinned symbols have their own fixed place: they do not push others out of 最近.
    function insertSymbol(text){if(typeKey(text)&&!pins.has(text)){preferences.recent=[text,...preferences.recent.filter(x=>x!==text)].slice(0,16);savePreferences();recentSync.used(text);}}
    // A list that changed (from another device) is drawn at once, but never under the mouse.
    function redrawMine(){
        if(!panel||mode!=='symbols'||group!=='mine')return;
        if(shown&&(panel.matches(':hover')||pinDrag)){waitingRender=true;return;}
        waitingRender=false;renderSymbols();
    }

    /* 釘選: the owner's own fixed row (symbols and own words), shared by all devices (Drive root file nd-keyboard-pins.json).
       Every entry has the time it was pinned or removed (off), the newer one wins; the order is kept as one list, the newer
       order wins and entries it does not know come behind it. So nothing pinned on one device is lost on another. */
    const pins=(()=>{
        const FILE='nd-keyboard-pins.json',KEY='nd-keyboard-pins',LIMIT=200,FORGET=180*86400000;
        let state={items:[],order:[],orderAt:0},timer=0,fetchedAt=0,job=null;
        function clean(value){
            const best=new Map();
            for(const item of Array.isArray(value?.items)?value.items.slice(0,1000):[]){
                const text=safeText(item?.text),at=Number(item?.at)||0;if(!text||best.has(text)&&best.get(text).at>=at)continue;
                best.set(text,{text,at,...(safeText(item.label,30)?{label:safeText(item.label,30)}:{}),...(item.off?{off:true}:{})});
            }
            return {items:[...best.values()],order:[...new Set((Array.isArray(value?.order)?value.order:[]).map(x=>safeText(x)).filter(Boolean))].slice(0,LIMIT),orderAt:Number(value?.orderAt)||0};
        }
        function merge(a,b){
            const newer=a.orderAt>=b.orderAt?a:b,all=clean({items:[...a.items,...b.items],order:newer.order,orderAt:newer.orderAt});
            all.items=all.items.filter(item=>!item.off||Date.now()-item.at<FORGET);return all;
        }
        const list=()=>{const place=new Map(state.order.map((text,i)=>[text,i]));return state.items.filter(item=>!item.off).sort((a,b)=>(place.get(a.text)??1e6)-(place.get(b.text)??1e6)||a.at-b.at);};
        const has=text=>state.items.some(item=>item.text===text&&!item.off);
        const same=(a,b)=>JSON.stringify([a.order,a.orderAt,[...a.items].sort((x,y)=>x.text<y.text?-1:1)])===JSON.stringify([b.order,b.orderAt,[...b.items].sort((x,y)=>x.text<y.text?-1:1)]);
        function keep(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch(_){}}
        function take(next){if(same(state,next))return;const before=JSON.stringify(list());state=next;keep();if(JSON.stringify(list())!==before)redrawMine();}
        function load(){
            let raw=null;try{raw=JSON.parse(localStorage.getItem(KEY)||'null');}catch(_){}
            // The first time: the 自訂 symbols of this device become pins, older than anything pinned since.
            state=raw?clean(raw):clean({items:preferences.custom.map((item,i)=>({...item,at:i+1}))});keep();
        }
        function push(){
            clearTimeout(timer);
            timer=setTimeout(()=>{void noteDriveServer.rootJsonUpdate(FILE,current=>({v:1,...merge(state,clean(current))})).then(value=>{fetchedAt=Date.now();take(merge(state,clean(value)));}).catch(()=>{});},1200);
        }
        async function pull(){
            if(job)return job;
            job=(async()=>{try{const remote=clean(await noteDriveServer.rootJsonRead(FILE));fetchedAt=Date.now();take(merge(state,remote));if(!same(state,remote)&&state.items.length)push();}catch(_){}finally{job=null;}})();
            return job;
        }
        function change(work){const order=list().map(item=>item.text),now=Date.now(),next=work(order,now);if(!next)return false;state=clean({...state,order:next,orderAt:now});keep();push();return true;}
        const set=(text,at,extra={})=>{state.items=[...state.items.filter(item=>item.text!==text),{text,at,...extra}];};
        return {
            load,list,has,pull,
            add(texts){return change((order,now)=>{const added=texts.filter(text=>text&&!order.includes(text)).slice(0,LIMIT-order.length);if(!added.length)return null;for(const text of added)set(text,now);return [...order,...added];});},
            remove(text){return change((order,now)=>{set(text,now,{off:true});return order.filter(x=>x!==text);});},
            move(text,to){return change(order=>{const from=order.indexOf(text);if(from<0||from===to)return null;order.splice(from,1);order.splice(to,0,text);return order;});},
            refresh(){if(Date.now()-fetchedAt>60000)void pull();}
        };
    })();
    /* 「最近」用過的符號：存一份在自己的 Google 雲端硬碟（nd-keyboard-recent.json），手機和電腦都一樣。
       每個符號記下最後使用的時間，合併時照時間排，取最新的 16 個，所以兩台裝置交替用也不會亂。 */
    const recentSync=(()=>{
        const FILE='nd-keyboard-recent.json',KEY='nd-keyboard-recent-at',LIMIT=16;let timer=0,fetchedAt=0,job=null;
        const readTimes=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')||{};}catch(_){return {};}};
        const writeTimes=times=>{try{localStorage.setItem(KEY,JSON.stringify(times));}catch(_){}};
        function localItems(){
            const times=readTimes(),n=preferences.recent.length;
            // Symbols used before this version have no time: keep their order, older than anything timed.
            return preferences.recent.map((text,i)=>({text,at:Number(times[text])||(n-i)}));
        }
        function merge(...lists){
            const best=new Map();
            for(const item of lists.flat()){const text=safeText(item?.text),at=Number(item?.at)||0;if(text&&(!best.has(text)||best.get(text)<at))best.set(text,at);}
            return [...best].map(([text,at])=>({text,at})).sort((a,b)=>b.at-a.at).slice(0,LIMIT);
        }
        function apply(items){
            const list=items.map(item=>item.text);
            if(JSON.stringify(list)!==JSON.stringify(preferences.recent)){preferences.recent=list;savePreferences();redrawMine();}
            writeTimes(Object.fromEntries(items.map(item=>[item.text,item.at])));
        }
        async function pull(){
            if(job)return job;
            job=(async()=>{
                try{
                    const remote=await noteDriveServer.rootJsonRead(FILE);fetchedAt=Date.now();
                    const merged=merge(Array.isArray(remote?.items)?remote.items:[],localItems());
                    apply(merged);
                    if(JSON.stringify(merged)!==JSON.stringify(merge(remote?.items||[])))push();
                }catch(_){}finally{job=null;}
            })();
            return job;
        }
        function push(){
            clearTimeout(timer);
            timer=setTimeout(()=>{void noteDriveServer.rootJsonUpdate(FILE,current=>({items:merge(Array.isArray(current?.items)?current.items:[],localItems()),updatedAt:new Date().toISOString()})).then(value=>{fetchedAt=Date.now();if(value?.items)apply(value.items);}).catch(()=>{});},1500);
        }
        function used(text){const times=readTimes();times[text]=Date.now();writeTimes(times);push();}
        // When the keyboard opens, pick up symbols used on another device (at most once a minute).
        function refresh(){if(Date.now()-fetchedAt>60000)void pull();}
        return {pull,used,refresh};
    })();
    function symbolKey(text,label='',cell=35){
        const small=SCRIPT.test(text),name=label||greekLabels[text]||symbolLabels[text]||(small?(/[⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻]/.test(text)?'上標':'下標'):'');
        const key=button(text,{nkText:text},name?text+' '+name:'輸入 '+text),length=[...text].length;
        // ³ and ₃ look alike on a key of their own: a pale x shows the height.
        if(small){const base=document.createElement('span');base.className='nk-base';base.textContent='x';key.prepend(base);key.classList.add('nk-script');}
        else if(length>2){
            key.classList.add('nk-long');
            // Own words: as many places as they need (about; the rest is cut off with …).
            const width=[...text].reduce((sum,c)=>sum+(/[\u2E80-\uFFEF]/.test(c)?12.5:/[\u2070-\u209F²³¹ᵐ]/.test(c)?5.5:/[mMwW]/.test(c)?10:7.4),6);if(width>cell)key.style.gridColumn='span '+Math.min(6,Math.ceil((width+3)/(cell+3)));
        }
        if(arranging)key.setAttribute('aria-pressed',String(pins.has(text)));
        return key;
    }
    function part(name,keys,{columns=0,wide=false,cell=0,tools=[],pinned=false}={}){
        const nodes=[];
        if(name||tools.length){const head=document.createElement('div');head.className='nk-part';const label=document.createElement('span');label.textContent=name;head.append(label,...tools);nodes.push(head);}
        const grid=document.createElement('div');grid.className='nk-symbol-grid';if(columns&&!(wide&&panel.classList.contains('nk-compact')))grid.style.gridTemplateColumns='repeat('+columns+',minmax(0,1fr))';if(cell)grid.style.setProperty('--nk-cell',cell+'px');
        if(pinned)grid.id='nk-pins';grid.append(...keys);nodes.push(grid);return nodes;
    }
    const tool=(text,action,label='')=>button(text,{nkAction:action},label);
    function renderMine(box){
        const pinned=pins.list(),recent=preferences.recent.filter(text=>!pins.has(text));
        const tools=[tool('＋ 自己打','add','加一個自己打的符號或短句')];if(!arranging)tools.push(tool('整理','arrange','選要釘的符號、拿掉、換位置'));
        box.append(...part('釘選',pinned.map(item=>{const key=symbolKey(item.text,item.label);key.dataset.nkPin='';return key;}),{tools,pinned:true}));
        if(!pinned.length){
            const hint=document.createElement('p');hint.className='nk-hint';hint.textContent='常用的釘在這裡，位置固定不變，電腦和手機共用。';
            if(recent.length)hint.append(tool('把最近用過的都釘上','pin-recent'));
            $('nk-pins').append(hint);
        }
        if(adding){
            const form=document.createElement('div');form.className='nk-add';form.innerHTML='<input id="nk-custom-value" type="text" maxlength="128" placeholder="打字或貼上，最多 64 個字" autocomplete="off" aria-label="自己打的符號或短句">';form.append(tool('加入','save-custom'),tool('關閉','add'));form.lastChild.previousSibling.id='nk-custom-save';
            $('nk-pins').after(form);
        }
        if(recent.length)box.append(...part('最近',recent.map(text=>symbolKey(text))));
    }
    function renderSymbols(){
        panel.querySelectorAll('[data-nk-group]').forEach(node=>node.setAttribute('aria-pressed',String(mode==='symbols'&&node.dataset.nkGroup===group)));
        if(mode!=='symbols')return;
        const renderKey=JSON.stringify([group,panel.classList.contains('nk-compact'),arranging,adding,arranging||group==='mine'?pins.list():0,group==='mine'?preferences.recent:0]);if(lastSymbolKey===renderKey)return;lastSymbolKey=renderKey;
        const box=$('nk-symbol-grid');box.replaceChildren();
        if(arranging){
            const banner=document.createElement('div');banner.className='nk-banner';const text=document.createElement('span');text.textContent=group==='mine'?'點一下＝釘上或拿掉；拖曳釘選的可以換位置':'點一下＝釘到「我的」，再點一下拿掉';banner.append(text,tool('完成','arrange'));box.append(banner);
        }
        if(group==='mine')renderMine(box);
        else{
            if(group==='script')box.append(...part('任意文字（選好字再按；沒選字＝接下來打的字）',scriptKeys(),{columns:2}));
            for(const [name,values] of symbolGroups[group].parts)box.append(...part(name,values.map(text=>symbolKey(text,'',symbolGroups[group].cell)),symbolGroups[group]));
        }
        paintScripts();if(!panel.hidden)fitScriptKeys();
    }
    function renderEnglish(){
        if(englishShift===shift)return;englishShift=shift;
        const grid=$('nk-english-grid');
        if(grid.children.length){
            grid.querySelectorAll('[data-nk-base]').forEach(key=>{const base=key.dataset.nkBase,value=shift?(shifted[base]||base.toUpperCase()):base;key.textContent=value;key.dataset.nkLetter=value;key.title='輸入 '+value;key.setAttribute('aria-label',key.title);});
            grid.querySelector('[data-nk-action="shift"]').setAttribute('aria-pressed',String(shift));return;
        }
        const letter=base=>{const value=shift?(shifted[base]||base.toUpperCase()):base;return button(value,{nkLetter:value,nkBase:base},'輸入 '+value);};
        for(const raw of englishRows){const row=document.createElement('div');row.className='nk-key-row nk-letter-row';for(const c of raw)row.append(letter(c));grid.append(row);}
        const shiftKey=button('⇧',{nkAction:'shift'},'大寫／Shift');shiftKey.className='nk-command';shiftKey.setAttribute('aria-pressed',String(shift));
        grid.lastChild.prepend(shiftKey);grid.lastChild.append(letter('\\'));
        const row=document.createElement('div');row.className='nk-key-row nk-space-row';row.append(letter('`'));grid.append(row);
    }
    function mountCommands(){
        // Move one set of command keys into the active layout; no duplicate handlers.
        const mount=(row,names)=>names.forEach(name=>{if(commands[name].parentNode!==row)row.append(commands[name]);});
        if(mode==='english'||mode==='zhuyin'){
            const grid=$(mode==='english'?'nk-english-grid':'nk-phonetic-grid'),rows=grid.querySelectorAll('.nk-letter-row');
            ['backspace','delete','enter'].forEach((name,i)=>mount(rows[i],[name]));
            mount(grid.querySelector('.nk-space-row'),['undo','redo','space','left','right']);
        }   // 符號：不放退格、空白等按鍵（幾乎用不到），讓符號一次全部顯示。
    }
    async function loadDictionary(){
        if(dictionary)return dictionary;if(dictionaryJob)return dictionaryJob;
        dictionaryJob=(async()=>{
            // Dictionary is a separate static file, downloaded only when Zhuyin mode is first used.
            const response=await fetch(new URL('assets/zhuyin-dict.json.gz',document.baseURI));if(!response.ok)throw Error('注音字典下載失敗（'+response.status+'）');const bytes=new Uint8Array(await response.arrayBuffer());
            const text=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
            dictionary=JSON.parse(text);return dictionary;
        })().catch(error=>{dictionaryJob=null;throw error;});return dictionaryJob;
    }
    function readingKey(){const base=phonetic.slice(0,3).join('');return phonetic[3]?base+(phonetic[3]==='ˉ'?'':phonetic[3]):'*'+base;}
    function renderPhonetic(){
        $('nk-composition').textContent=phonetic.join('')||'點注音，再點候選字';
        const base=phonetic.slice(0,3).join('');candidates=dictionary&&base?[...(dictionary[readingKey()]||'')]:[];
        const pages=Math.max(1,Math.ceil(candidates.length/candidateCount));candidatePage=Math.min(candidatePage,pages-1);
        $('nk-candidate-page').textContent=(candidatePage+1)+' / '+pages;
        $('nk-candidate-prev').disabled=candidatePage===0;$('nk-candidate-next').disabled=candidatePage>=pages-1;
        const grid=$('nk-candidates');grid.replaceChildren();
        for(const text of candidates.slice(candidatePage*candidateCount,(candidatePage+1)*candidateCount))grid.append(button(text,{nkCandidate:text},'選字 '+text));
        const hint=!dictionary?'正在準備離線字庫…':!base?'點注音，再點候選字':!candidates.length?'沒有符合的字，請調整注音或聲調。':!phonetic[3]?'尚未指定聲調，顯示各聲調的候選字。':'點候選字輸入，或按換行選這頁第一個字。';
        $('nk-composition').title=hint;grid.setAttribute('aria-label',hint);
    }
    function chooseCandidate(text){if(typeText(text)){phonetic=['','','',''];candidatePage=0;renderPhonetic();}}
    function render(){
        if(!panel)return;
        panel.querySelectorAll('[data-nk-mode]').forEach(node=>node.setAttribute('aria-pressed',String(node.dataset.nkMode===mode)));
        for(const name of modes)$('nk-'+name).hidden=name!==mode;
        applySize();renderSymbols();if(mode==='english')renderEnglish();if(mode==='zhuyin')renderPhonetic();
        mountCommands();scheduleClamp();
    }
    function setMode(next){if(!modes.includes(next))return;mode=next;render();if(shown&&!panel.hidden&&noteEditorLayout.isPhone())placeOnPhone();if(mode==='zhuyin'&&!dictionary)void loadDictionary().then(()=>{if(mode==='zhuyin')renderPhonetic();}).catch(()=>{message('字庫未能載入，請再點注音重試。');});}
    function viewportBounds(){
        const v=window.visualViewport,area={x:v?.offsetLeft||0,y:v?.offsetTop||0,w:v?.width||innerWidth,h:v?.height||innerHeight};
        // Phone: the toolbar at the bottom (with the button that closes this keyboard) must stay free.
        if(noteEditorLayout.isPhone()&&modal?.classList.contains('active')){const top=modal.querySelector('.editor-toolbar').getBoundingClientRect().top;if(top>area.y+150)area.h=Math.min(area.h,top-area.y);}
        return area;
    }
    function applySize(width=panelWidth){
        panelWidth=Math.max(minWidth,Math.min(Number.isFinite(width)?width:defaultWidth,maxWidth));
        const visibleWidth=Math.max(160,Math.min(panelWidth,viewportBounds().w-16));
        panel.style.width=Math.round(visibleWidth)+'px';panel.classList.toggle('nk-compact',visibleWidth<400);
        panel.style.setProperty('--nk-tab-font',Math.max(10,Math.min(13,visibleWidth*.0305)).toFixed(1)+'px');
        panel.style.setProperty('--nk-key-height',Math.round(Math.max(25,Math.min(48,visibleWidth*.075)))+'px');
        panel.style.setProperty('--nk-key-font',Math.round(Math.max(13,Math.min(23,visibleWidth*.037)))+'px');
        panel.style.setProperty('--nk-phonetic-font',Math.round(Math.max(15,Math.min(25,visibleWidth*.04)))+'px');
        if(!panel.hidden)fitScriptKeys();
    }
    // `edge` stays, also when another page is taller; inside the window in any case.
    function reposition(){
        if(!panel||panel.hidden)return;const v=viewportBounds(),w=panel.offsetWidth,h=panel.offsetHeight,y=edge.bottom!=null?edge.bottom-h:edge.top;
        panel.style.left=Math.round(Math.max(v.x+8,Math.min(edge.left,v.x+v.w-w-8)))+'px';panel.style.top=Math.round(Math.max(v.y+6,Math.min(y,v.y+v.h-h-6)))+'px';
    }
    /* The line that is being written: {top, bottom, left, right}, never covered. */
    function writingLine(){
        if(target?.kind==='title')return title.getBoundingClientRect();
        const range=target?.range,area=editor.getBoundingClientRect();if(!range)return null;
        const boxes=[...range.getClientRects()].filter(box=>box.height>1),node=range.startContainer.nodeType===1?range.startContainer.childNodes[range.startOffset]||range.startContainer:range.startContainer.parentElement;
        const box=boxes.length?{top:Math.min(...boxes.map(b=>b.top)),bottom:Math.max(...boxes.map(b=>b.bottom)),left:Math.min(...boxes.map(b=>b.left)),right:Math.max(...boxes.map(b=>b.right))}:node===editor?null:node?.getBoundingClientRect?.();
        if(!box||box.bottom<area.top||box.top>area.bottom)return null;
        return {top:Math.max(area.top,box.top),bottom:Math.min(area.bottom,box.bottom,Math.max(area.top,box.top)+240),left:box.left,right:box.right};
    }
    // Every line of text and every picture that can be seen: {top, bottom, left, right}.
    function visibleLines(){
        const area=editor.getBoundingClientRect(),lines=[],range=document.createRange(),walker=document.createTreeWalker(editor,NodeFilter.SHOW_TEXT|NodeFilter.SHOW_ELEMENT,{acceptNode:node=>{
            if(node.nodeType===3)return node.data.trim()?NodeFilter.FILTER_ACCEPT:NodeFilter.FILTER_REJECT;
            if(node.tagName==='IMG')return NodeFilter.FILTER_ACCEPT;
            if(node.parentNode!==editor)return NodeFilter.FILTER_SKIP;
            const box=node.getBoundingClientRect();return box.bottom<area.top||box.top>area.bottom?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_SKIP;
        }});
        const add=box=>{
            if(box.bottom<=area.top||box.top>=area.bottom||box.width<1)return;
            const old=lines.find(line=>Math.abs(line.top-box.top)<7&&line.bottom-line.top<60);
            if(old&&box.height<60){old.left=Math.min(old.left,box.left);old.right=Math.max(old.right,box.right);old.bottom=Math.max(old.bottom,box.bottom);}
            else lines.push({top:box.top,bottom:box.bottom,left:box.left,right:box.right});
        };
        for(let node;(node=walker.nextNode());){if(node.nodeType===1)add(node.getBoundingClientRect());else{range.selectNodeContents(node);for(const box of range.getClientRects())add(box);}}
        return lines;
    }
    /* Beside the mouse, where it hides the least: a hidden line weighs as much as 30 px of way for the mouse. */
    function placeBesideMouse(){
        const v=viewportBounds(),w=panel.offsetWidth,h=panel.offsetHeight,line=writingLine(),lines=visibleLines(),near=pointer&&line&&pointer.y>line.top-130&&pointer.y<line.bottom+130;
        const mouse=near?pointer:line?{x:Math.min(line.left+40,line.right),y:(line.top+line.bottom)/2}:pointer||{x:v.x+v.w/2,y:v.y+v.h/2};
        const own=line||{top:mouse.y-13,bottom:mouse.y+13},row=lines.filter(l=>l.bottom>own.top+3&&l.top<own.bottom-3),rowRight=Math.max(own.right??mouse.x,...row.map(l=>l.right)),content=modal.querySelector('.modal-content').getBoundingClientRect();
        const lefts=[mouse.x+14,mouse.x-w*.4,mouse.x-w-14,rowRight+18,content.right-w-10,v.x+v.w-w-8],spots=[];
        const levels=[{top:own.bottom+8},{bottom:own.top-8},{top:own.top-40},{top:own.bottom-h+20}];
        levels.forEach((level,i)=>{for(const wanted of lefts){
            const left=Math.max(v.x+8,Math.min(wanted,v.x+v.w-w-8)),y=level.bottom!=null?level.bottom-h:level.top,top=Math.max(v.y+6,Math.min(y,v.y+v.h-h-6));
            const box={left,top,right:left+w,bottom:top+h},over=l=>l.right>box.left&&l.left<box.right&&l.bottom>box.top+1&&l.top<box.bottom-1;
            if(box.bottom>own.top-3&&box.top<own.bottom+3&&(i<2||left<rowRight+10))continue;   // on the line itself
            const hidden=lines.filter(over).reduce((sum,l)=>sum+Math.max(1,(Math.min(l.bottom,box.bottom)-Math.max(l.top,box.top))/40),0);
            const way=Math.hypot(Math.max(box.left-mouse.x,0,mouse.x-box.right),Math.max(box.top-mouse.y,0,mouse.y-box.bottom));
            const room=(level.bottom!=null?level.bottom-v.y:v.y+v.h-top)<Math.max(h,375)+8?200:0;   // the tallest page (化學) would not fit there
            spots.push({score:hidden*30+way+room+(i===1?12:0),edge:level.bottom!=null?{left,bottom:top+h}:{left,top}});
        }});
        const best=spots.sort((a,b)=>a.score-b.score)[0];
        setEdge(best?best.edge:{left:v.x+v.w-w-8,top:own.bottom+8});
    }
    // Above the line it grows upwards; the tabs are then at the bottom, so they stay under the mouse.
    function setEdge(next){edge=next;panel.classList.toggle('nk-up',edge.bottom!=null);reposition();}
    // Phone: on top of the toolbar; the line being written is scrolled into the part that stays free.
    function placeOnPhone(){
        const v=viewportBounds();setEdge({left:v.x+(v.w-panel.offsetWidth)/2,bottom:v.y+v.h-6});
        modal.style.setProperty('--editor-room',panel.offsetHeight+'px');
        const line=writingLine(),over=line?line.bottom+10-panel.getBoundingClientRect().top:0;if(over>0)editor.scrollTop+=over;
    }
    function scheduleClamp(){if(!resizeFrame)resizeFrame=requestAnimationFrame(()=>{resizeFrame=0;if(!shown||panel.hidden)return;if(sizing){applySize(sizing.nextWidth);renderSymbols();}if(noteEditorLayout.isPhone()&&!drag?.active){const v=viewportBounds();if(edge.bottom!=null)edge={left:edge.left,bottom:v.y+v.h-6};}reposition();});}
    function stopDrag(event){
        if(!drag||event?.pointerId!=null&&event.pointerId!==drag.id)return;
        const state=drag;drag=null;panel.classList.remove('nk-dragging');cancelNextClick=state.active||event?.type!=='pointerup';
        if(state.handle.hasPointerCapture(state.id))state.handle.releasePointerCapture(state.id);
    }
    function stopSizing(){
        if(!sizing)return;const state=sizing;sizing=null;applySize(state.nextWidth);reposition();panel.classList.remove('nk-resizing');
        const handle=$('nk-resize-handle');if(handle.hasPointerCapture(state.id))handle.releasePointerCapture(state.id);
        preferences.width=panelWidth;savePreferences();
    }
    function show(event){
        if(!available())return;if(epoch!==noteOpenRequest)resetTarget();captureTarget();
        if(!target){const range=savedEditorRange?.cloneRange()||document.createRange();if(!editor.contains(range.commonAncestorContainer)){range.selectNodeContents(editor);range.collapse(false);}target={kind:'body',range,backward:false};}
        recentSync.refresh();pins.refresh();
        if(event?.clientX!=null)pointer={x:event.clientX,y:event.clientY};
        const wasShown=shown;shown=true;panel.hidden=false;trigger.setAttribute('aria-expanded','true');
        if(wasShown){render();return;}
        // Every opening starts with 我的, in the same shape, beside the mouse.
        mode='symbols';group=pins.list().length||preferences.recent.length?'mine':'common';arranging=adding=waitingRender=false;lastSymbolKey='';$('nk-status').textContent='';
        render();if(noteEditorLayout.isPhone())placeOnPhone();else placeBesideMouse();
    }
    function hide(){if(!panel)return;stopDrag();stopSizing();pinDrag=null;shown=false;panel.hidden=true;trigger.setAttribute('aria-expanded','false');cancelAnimationFrame(resizeFrame);resizeFrame=0;phonetic=['','','',''];candidatePage=0;if(noteEditorLayout.isPhone())modal.style.removeProperty('--editor-room');}
    function modalChanged(){
        if(!modal.classList.contains('active')||epoch!==noteOpenRequest){hide();resetTarget();return;}
        if(modal.inert){stopDrag();stopSizing();}panel.hidden=!shown||modal.inert;if(shown&&!panel.hidden)scheduleClamp();
    }
    function saveCustom(){
        const input=$('nk-custom-value'),raw=input.value;
        if([...safeText(raw,129)].length>64){message('最多 64 個字，請縮短一點。');return;}
        const text=safeText(raw);
        if(!text){message('請先打字或貼上。');input.focus();return;}
        if(pins.has(text)){message('這個已經釘選了。');return;}
        if(!pins.add([text])){message('最多釘 200 個，請先拿掉不用的。');return;}
        renderSymbols();$('nk-custom-value').focus();message('已釘選「'+text.slice(0,12)+'」。');
    }
    function togglePin(text){if(pins.has(text))pins.remove(text);else if(!pins.add([text]))message('最多釘 200 個，請先拿掉不用的。');renderSymbols();}
    function click(event){
        const node=event.target.closest('button');if(!node||!panel.contains(node))return;
        if(node.dataset.nkMode)return setMode(mode===node.dataset.nkMode?'symbols':node.dataset.nkMode);   // (again = back to the symbols)
        if(node.dataset.nkGroup){group=node.dataset.nkGroup;setMode('symbols');return;}
        if(node.dataset.nkScript)return applyScript(node.dataset.nkScript);
        if(node.dataset.nkText)return arranging?togglePin(node.dataset.nkText):insertSymbol(node.dataset.nkText);
        if(node.dataset.nkLetter)return typeKey(node.dataset.nkLetter);
        if(node.dataset.nkCandidate)return chooseCandidate(node.dataset.nkCandidate);
        if(node.dataset.nkPhonetic){const c=node.dataset.nkPhonetic,index=phoneticGroups.findIndex(g=>g.includes(c));if(index>=0)phonetic[index]=c;candidatePage=0;renderPhonetic();return;}
        const action=node.dataset.nkAction;
        if(action==='shift'){shift=!shift;renderEnglish();return;}
        if(action==='clear-phonetic'){phonetic=['','','',''];candidatePage=0;renderPhonetic();return;}
        if(action==='literal-phonetic'){if(phonetic.some(Boolean)&&typeText(phonetic.join(''))){phonetic=['','','',''];renderPhonetic();}return;}
        if(action==='candidate-prev'||action==='candidate-next'){candidatePage+=action==='candidate-next'?1:-1;renderPhonetic();return;}
        if(action==='save-custom'){saveCustom();return;}
        if(action==='add'){adding=!adding;group='mine';renderSymbols();if(adding)$('nk-custom-value').focus();return;}
        if(action==='arrange'){arranging=!arranging;adding=false;renderSymbols();return;}
        if(action==='pin-recent'){pins.add(preferences.recent);renderSymbols();return;}
        if(['backspace','delete','space','enter','left','right','undo','redo'].includes(action))keyCommand(action);
    }
    function initialize(){
        if(initialized)return;initialized=true;modal=$('noteModal');editor=$('modal-text');title=$('note-title-input');
        let hash=2166136261;for(const c of String(noteDriveBoot.workspace||noteDriveBoot.appUrl||'pharmacy-notes'))hash=Math.imul(hash^c.charCodeAt(0),16777619);storageKey='pharmacy-note-keyboard-v1-'+(hash>>>0).toString(36);readPreferences();pins.load();panelWidth=preferences.width;
        panel=document.createElement('section');panel.id='note-floating-keyboard';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','浮動文字鍵盤');
        panel.setAttribute('aria-description','右鍵關閉；按住左鍵拖曳移動；右下角縮放。');
        panel.innerHTML=`<div class="nk-content"><nav class="nk-tabs" aria-label="符號分類"><span id="nk-groups"></span><button type="button" data-nk-mode="english" title="英文／數字鍵盤（再按一次回到符號）" aria-label="英文／數字鍵盤">A</button><button type="button" data-nk-mode="zhuyin" title="注音鍵盤（再按一次回到符號）" aria-label="注音鍵盤">ㄅ</button></nav>
          <div class="nk-body"><section id="nk-symbols"><div id="nk-symbol-grid"></div></section>
          <section id="nk-english" hidden><div id="nk-english-grid"></div></section>
          <section id="nk-zhuyin" hidden><div class="nk-composition-row"><output id="nk-composition" aria-label="注音組字"></output><button type="button" data-nk-action="clear-phonetic">清除</button><button type="button" data-nk-action="literal-phonetic" title="直接輸入注音符號">注音原字</button><span class="nk-candidate-controls"><button type="button" id="nk-candidate-prev" data-nk-action="candidate-prev" aria-label="上一頁候選字" title="上一頁候選字">‹</button><span id="nk-candidate-page"></span><button type="button" id="nk-candidate-next" data-nk-action="candidate-next" aria-label="下一頁候選字" title="下一頁候選字">›</button></span></div><div id="nk-candidates" class="nk-candidates" role="group"></div><div id="nk-phonetic-grid"></div></section>
</div>
          <div id="nk-status" role="status" aria-live="polite"></div><button type="button" id="nk-resize-handle" aria-label="調整鍵盤大小" title="拖曳縮放鍵盤；雙擊還原大小；方向鍵也可調整"></button></div>`;
        // A sibling avoids sending custom-symbol form input through note autosave.
        // Its stacking order stays below the later image/table/link dialogs.
        modal.after(panel);
        $('nk-groups').append(button('我的',{nkGroup:'mine'},'釘選的和最近用過的'));
        for(const [key,value]of Object.entries(symbolGroups))$('nk-groups').append(button(value.name,{nkGroup:key},value.title||value.name));
        window.addEventListener('pointerdown',event=>{pointer={x:event.clientX,y:event.clientY};},true);
        panel.addEventListener('pointerleave',()=>{if(waitingRender)redrawMine();});
        for(const [name,text,label] of [['backspace','⌫','退格'],['delete','Del','刪除下一字'],['space','空白','空白'],['enter','↵','換行／注音選字'],['left','←','游標往左'],['right','→','游標往右'],['undo','↶','復原'],['redo','↷','重做']]){commands[name]=button(text,{nkAction:name},label);commands[name].className='nk-command';}
        phoneticRows.forEach((values,i)=>{const row=document.createElement('div');row.className='nk-key-row nk-letter-row';values.forEach((c,j)=>{const key=button(c,{nkPhonetic:c},'注音 '+c);const hint=document.createElement('small');hint.textContent=phoneticHints[i][j];key.append(hint);row.append(key);});$('nk-phonetic-grid').append(row);});
        const tone=button('一聲',{nkPhonetic:'ˉ'},'注音一聲（ˉ）');tone.className='nk-command';$('nk-phonetic-grid').lastChild.prepend(tone);
        const spaceRow=document.createElement('div');spaceRow.className='nk-key-row nk-space-row';$('nk-phonetic-grid').append(spaceRow);
        trigger=button('',{toolLabel:'注音／符號鍵盤',toolDetail:'也可以在編輯區按兩次右鍵'},'開啟／關閉浮動鍵盤（也可按兩次右鍵）');trigger.innerHTML='<i class="fas fa-keyboard" aria-hidden="true"></i>';trigger.removeAttribute('title');trigger.id='note-keyboard-toggle';trigger.setAttribute('aria-controls',panel.id);trigger.setAttribute('aria-expanded','false');modal.querySelector('.editor-more').before(trigger);
        trigger.addEventListener('pointerdown',event=>{if(event.button===0){captureTarget();event.preventDefault();}});trigger.addEventListener('click',()=>{if(shown&&!panel.hidden)hide();else show();});
        const toggleContext=event=>{if(event.shiftKey||!available()||panel.contains(event.target)&&event.target.closest('input,textarea,select'))return;event.preventDefault();if(shown&&!panel.hidden){captureTarget();hide();restoreTarget();}else show(event);};
        modal.addEventListener('contextmenu',toggleContext);panel.addEventListener('contextmenu',toggleContext);
        modal.addEventListener('pointerdown',event=>{if(event.button===2)captureTarget();},true);
        for(const type of ['select','input','keyup','pointerup','focus'])title.addEventListener(type,()=>{if(shown)captureTarget();});
        document.addEventListener('selectionchange',()=>{if(shown&&!drag&&!sizing&&!panel.contains(document.activeElement)){captureTarget();if(!ownEdit)paintScripts();}});
        modal.addEventListener('compositionstart',()=>physicalComposing=true,true);modal.addEventListener('compositionend',()=>{physicalComposing=false;captureTarget();},true);
        panel.addEventListener('pointerdown',event=>{
            if(event.button!==0||event.isPrimary===false||event.target.closest('input,textarea,select,#nk-resize-handle'))return;
            event.preventDefault();stopDrag();cancelNextClick=false;
            // 整理: a pinned key is moved to another place instead of the whole panel.
            const pin=arranging&&event.target.closest('[data-nk-pin]');if(pin){pinDrag={id:event.pointerId,x:event.clientX,y:event.clientY,node:pin,active:false};return;}
            const handle=event.target.closest('button')||panel;drag={id:event.pointerId,x:event.clientX,y:event.clientY,handle,active:false};handle.setPointerCapture(event.pointerId);
        });
        panel.addEventListener('click',event=>{if(cancelNextClick&&event.detail!==0){cancelNextClick=false;event.preventDefault();event.stopImmediatePropagation();}},true);panel.addEventListener('click',click);
        panel.addEventListener('keydown',event=>{if(event.target.id==='nk-custom-value'&&event.key==='Enter'&&!event.isComposing){event.preventDefault();saveCustom();}});
        const stopPinDrag=event=>{
            if(!pinDrag||event.pointerId!==pinDrag.id)return;const state=pinDrag;pinDrag=null;state.node.classList.remove('nk-moving');
            if(!state.active)return;cancelNextClick=event.type==='pointerup'&&panel.contains(event.target);pins.move(state.node.dataset.nkText,[...$('nk-pins').children].indexOf(state.node));renderSymbols();
        };
        for(const type of ['pointerup','pointercancel'])document.addEventListener(type,stopPinDrag);
        document.addEventListener('pointermove',event=>{
            if(pinDrag?.id===event.pointerId){
                if(!pinDrag.active){if(Math.hypot(event.clientX-pinDrag.x,event.clientY-pinDrag.y)<6)return;pinDrag.active=true;pinDrag.node.classList.add('nk-moving');}
                const over=document.elementFromPoint(event.clientX,event.clientY)?.closest?.('#nk-pins [data-nk-pin]');
                if(over&&over!==pinDrag.node){const keys=[...over.parentNode.children];if(keys.indexOf(over)>keys.indexOf(pinDrag.node))over.after(pinDrag.node);else over.before(pinDrag.node);}
                return;
            }
            if(drag?.id!==event.pointerId)return;if(!event.buttons){stopDrag(event);return;}
            const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
            if(!drag.active){if(Math.hypot(dx,dy)<6)return;const r=panel.getBoundingClientRect();drag.active=true;drag.left=r.left;drag.top=r.top;panel.classList.add('nk-dragging');}
            edge=edge.bottom!=null?{left:drag.left+dx,bottom:drag.top+dy+panel.offsetHeight}:{left:drag.left+dx,top:drag.top+dy};scheduleClamp();
        });
        for(const type of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(type,stopDrag);
        const sizeHandle=$('nk-resize-handle');
        sizeHandle.addEventListener('pointerdown',event=>{
            if(event.button!==0)return;event.preventDefault();stopDrag();cancelNextClick=false;
            const r=panel.getBoundingClientRect();sizing={id:event.pointerId,x:event.clientX,y:event.clientY,width:r.width,height:r.height,nextWidth:r.width};
            sizeHandle.setPointerCapture(event.pointerId);panel.classList.add('nk-resizing');
        });
        sizeHandle.addEventListener('pointermove',event=>{if(sizing?.id!==event.pointerId)return;const s=sizing,dx=event.clientX-s.x,dy=(event.clientY-s.y)*(edge.bottom!=null?-1:1);s.nextWidth=s.width*(1+(dx*s.width+dy*s.height)/(s.width*s.width+s.height*s.height));scheduleClamp();});
        for(const type of ['pointerup','pointercancel','lostpointercapture'])sizeHandle.addEventListener(type,stopSizing);
        sizeHandle.addEventListener('dblclick',()=>{stopSizing();applySize(defaultWidth);reposition();preferences.width=panelWidth;savePreferences();});
        sizeHandle.addEventListener('keydown',event=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home'].includes(event.key))return;event.preventDefault();event.stopPropagation();applySize(event.key==='Home'?defaultWidth:panelWidth+(['ArrowLeft','ArrowUp'].includes(event.key)?-20:20));reposition();preferences.width=panelWidth;savePreferences();});
        window.addEventListener('blur',()=>{stopDrag();stopSizing();});
        const viewportChanged=()=>{applySize();scheduleClamp();};window.addEventListener('resize',viewportChanged);window.visualViewport?.addEventListener('resize',viewportChanged);
        new ResizeObserver(scheduleClamp).observe(panel);new MutationObserver(modalChanged).observe(modal,{attributes:true,attributeFilter:['class','inert']});
        document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!event.isComposing&&shown&&!panel.hidden&&available()){event.preventDefault();event.stopPropagation();hide();restoreTarget();}},true);
        const firstPull=()=>setTimeout(()=>{void recentSync.pull();void pins.pull();},3000);
        if(window.noteDriveStartupComplete)firstPull();else window.addEventListener('note-drive-state',function once(event){if(event.detail?.loaded){removeEventListener('note-drive-state',once);firstPull();}});
        window.addEventListener('storage',event=>{if(event.key===storageKey){readPreferences();if(!sizing){applySize(preferences.width);scheduleClamp();}redrawMine();}if(event.key==='nd-keyboard-pins'){pins.load();redrawMine();}});
        render();
    }
    return {initialize};
})();

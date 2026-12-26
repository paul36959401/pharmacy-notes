# 藥學筆記雲端 — notes for whoever edits this site

- Static site on GitHub Pages (paul36959401/pharmacy-notes). Notes live in the owner's Google Drive.
- Edit `src/app/*.js`, then `node tools/build.mjs` (builds `js/app.js`). Test: `node test/e2e.mjs` (all must PASS).
  Typing smoothness: `node test/typing-profile.mjs` (key echo max should stay under ~50 ms) and, for his long notes, `node test/typing-long.mjs` (also with
  `IME=1`; must show no long tasks). One test snippet only:
  `node test/harness.mjs /tmp/snippet.js` (body of an async function with `page`, `check`; already signed in).
- Release: `tools/release.sh "message"` bumps the version (`pages-vN`), copies to the repo and pushes.
- 購物紀錄 (the owner's shopping records) is `shopping.html` + `js/shopping.js` + `css/shopping.css`, in the same
  menu as the subjects. Data: Drive file `敗家紀錄雲端備份.json` + folder `購物紀錄網站圖片` (shared format with the
  owner's old shopping HTML file; unknown fields must be kept).
- 小幫手（藥學筆記小幫手） = the browser extension in `extension/` (MV3; `grab.js` reads shop pages, `ask.js` reads Google AI
  conversations, `save.js` writes to Drive, `background.js` = button / Alt+Shift+S / retry queue). Fixed ID
  `jhlnccbeohgdnkpmbcmnenpaholabnea` (from the `key` in its manifest); its Google sign-in needs
  `https://<that id>.chromiumapp.org/` as an authorized redirect URI on the notes site's OAuth client.
  `node tools/build.mjs` packs it into `assets/shopping-helper.zip` (the download on the 購物紀錄 page). Bump `version` in
  `extension/manifest.json` when it changes, so the page tells the owner to update. Test: `node test/shopping-e2e.mjs`
  (all must PASS; also loads the real extension).
- 題目暫存區 (questions the owner asked Google's「AI 模式」on phone or computer, to be turned into notes later). He asks Google's
  own web AI, never this site: do not add "ask AI" here. Ways in: the bookmark「存到筆記」(`NoteAskBox.bookmark()`; it loads
  `extension/ask.js` from the site on every tap, so fixes there reach his phone with a normal release; he uses Chrome on an
  iPhone, where bookmarks with `javascript:` run) → card on the Google page → `ask.html` (`js/ask-page.js`, postMessage,
  works before sign-in); the 小幫手; the paste form. Shared code `js/ask-box.js`; window `src/app/99-ask-inbox.js`; styles
  `css/ask.css`; Drive part `ask` in `js/drive-server.js`.
  - Drive folder `藥學筆記雲端工作台/題目暫存區`: one `ask-<id>.json` per conversation (+ `ask-img-…` for big originals). Marks in
    appProperties: `ndKey` (same conversation = same key; `askKey` in save.js and `keyOf` in ask-box.js must stay the same),
    `ndTurns`, `ndDone` (done when ndDone >= ndTurns).
  - Pictures straight from the iPhone's photo album (v53): 捷徑「丟進暫存區」 → `tools/photo-inbox.gs` (the owner's own Apps Script web
    app; its address, `script.google.com/macros/s/…/exec`, is the key, so never put it in this public repo; garbled notification = Google's
    「無法開啟這個檔案」 page read as Big5 = wrong address in the shortcut, e.g. the googleusercontent.com one from the address bar) → files `photo-<group>-<number>.<ext>` in the same Drive
    folder. Shared together = one group = one question (owner's choice). `photoGroups` (drive-server.js) makes list entries with
    `photos: [ids]`; nothing is written until `mark` (ndDone on every picture) or delete. Any other picture put into that folder
    by hand shows up as its own question. HEIC → full-size JPEG in `showable()` (ask-box.js; `js/heic-worker.js` + `assets/heif`,
    libheif, LGPL-3.0, loaded only for such a photo). Steps: `ask.html?setup=photos`. When `photo-inbox.gs` changes, the owner has
    to paste it again and deploy a new version of the SAME deployment (管理部署作業 → 編輯 → 新版本), so the address stays.
  - Nothing goes into a note by itself: 放成摺疊筆記 fills the normal editor (question + pictures, the answer inside a 摺疊區
    「AI 回答（待確認）」, so AI text stays apart from his own); `note-editor-closed` (60-persistence.js) then marks it done. The
    便條紙 made by v48–v50 (`html` field) are still shown by `99-structure.js`.
  - The row under an open question stays quiet (the owner found the first version too busy): one line, one coloured button; new
    options go into the ⋯ menu (`openMenu`), not into the row.
  - Google changes its page: `ask.js` relies on `data-subtree="aimc"`, `data-container-id="main-col"`, `span.VndcI`,
    `data-xpm-latex`; without them it saves the whole text (`rough`). `test/google-ai-page.html` imitates the page.
    Test: `node test/ask-e2e.mjs` (all must PASS; `SHOTS=/tmp/x` keeps screenshots).
- 摺疊區 (`src/app/32-note-folds.js`): saved as plain `<details><summary>`; while editing they are `.note-fold` boxes (`toEditor` /
  `toSaved`, untouched ones round-trip exactly) because browsers cannot edit a `<summary>` properly. Keys go through one
  `beforeinput` handler: a single Backspace/Delete never removes or joins a fold. When you write notes for the owner he likes
  these for original questions and answers. `follow()`: a fold opened by hand scrolls into view 0.22 s later (reading and
  editing; later than a double press, and never when it can all be seen). Test: `node test/harness.mjs test/folds.js` (all must PASS).
  New fold (`insert()`, v62): exactly the selected characters (`selected` → `cutAt` / `splitUp`), in the nearest box that can hold it (`hostOf`: a list item, a gray box, the inside of a fold, the note). In a
  list item it is a part of that item, a `<br>` stays in front of it. Lists with a fold in them, and items inside a fold that stands in an item, never go to the browser's list commands (they leave out
  what is folded away and take the outer list apart): `unlist`, `shift`, `makeList`, `retag`, `newLineAt`; `getArrowNoteContext()` stops at the fold. The test ends with random keys.
- localStorage is small (5 MB for the whole site) and must stay nearly empty: the emergency copy of a subject (`<scope>:draft`,
  `writeTail`) is removed by `dropTail` / `dropOtherTails` once IndexedDB has it. When it was full, every setting silently failed.
- Copies in the browser: `tidyCache()` (50-drive-transport.js, called by `tidyThisDevice` in 60-persistence.js 40 s after start
  and every 20 min) removes `page:`/`binary:` copies the current version does not use. Never touch the `state`/`assets` stores there.
- Formulas in notes: write LaTeX as `$$…$$` (own line) or `\(…\)` (inline); they are stored as
  `<span data-note-math="block|inline" contenteditable="false">LaTeX</span>` and drawn by KaTeX (assets/katex, MIT),
  loaded only when a formula is on screen (src/app/99-math.js). Never write formulas as plain √[…] text.

- Bottom bar (`#note-reader-dock`, built in `src/app/85-search-navigation.js`): subject menu + quick icons + search stops
  + page buttons in one row (phone: page buttons on a row of their own, on top). `layoutDock()` marks the first group on each line
  (`data-line-start`) so the thin separators are only drawn between groups on the same line. The owner uses the site
  in half of a 27-inch screen and uses 第一頁／最後一頁 often: keep those buttons, keep it one row there.
  v60: buttons 34 px but the bar is NOT higher (40 px) or wider than before: he was afraid bigger icons would cover the notes and may want
  them back → `--dock-button: 30px; --dock-icon: 18px; --dock-pad: 4px` (theme.css, v60). 則/頁 = an invisible `<select>` over 「／157 頁 ▾」.
- 搜尋結果清單 (v70, `src/app/85-search-results.js`, `#search-results`): the count in the bottom bar (`[data-search-count]`) is the button; it never opens by itself. Rows come from `noteSearchNavigation.places()`, whose hit numbers are the
  same as `data-search-group` of `decorate` (same `textRuns`): keep both together. `goTo(id, hit)` = that mark / 'picture' / null = beginning of the note. Drawn in small pieces only while open; closes after a click unless it stands beside
  the note (wide window). Phone at 402 px: the bar must stay two rows (no arrow there). Test: `node test/harness.mjs test/search-list.js` (all must PASS).
- 「↩ 回 87」 (`src/app/71-return-point.js`, `#dock-return`, v60): places in the whole list (note ids), fed by `noteBrowse` (`shown`, `flipped`);
  a jump = more than one page at once, a filter, or a hold over 5+ pages; a place he only passed (< 4 s) does not count. It stands outside
  the bar (phone: free end of the page row; no room: above the right end), so no other button ever moves. The lower side button uses it too.
- Typing in long notes (v74, `src/app/35-note-pieces.js`; 生物藥劑 153 = 60 000 characters, 410 摺疊區, 82 pictures): nothing that runs while he types may go through the whole note.
  The two timers in 60-persistence.js (`changed()`: draft 0.18 s, automatic save 1.2 s) call `capture(true)` → `notePieces.quick()`: every part keeps its cleaned text, only changed parts are cleaned
  again. Everything else (closing, 完成, leaving the page, `flush`) uses `serializeEditorContent()`, the exact way. Both go through `cleanEditorCopy()`: a new cleaning step belongs there and may look only at
  an element and what is inside it, never at its neighbours. Parts and exact way are compared once per opening; if they differ, that note uses the exact way. `refreshAfterSave()`: the page behind the open editor
  is drawn when the editor closes, not after every save. NEVER use `content-visibility` in the editor: faster for 注音, but Chrome then loses text (Ctrl+A Ctrl+X, Backspace beside a table).
  `editSession.seen.apart` = another device's lines are in the stored note but not in the editor: every save has to join them (before v74 the second save took them out again).
  Test: `node test/harness.mjs test/typing-pieces.js` (all must PASS; random edits, two devices in one note).
- Long notes (`src/app/72-long-notes.js`, v64; he has notes of 20 000–70 000 characters, 30–60 screens): test every change with such a note.
  目錄 (`#dock-outline`, outside the bar on the left; `#note-outline`): `collect()` reads the headings from the rendered note (h1–h6, larger bold lines, lines all in
  bold that are not list items, `summary`; nothing from closed folds or tables). 記住看到哪裡: `leave()` before another note is shown, `resume()` instead of going to
  the beginning; only with one note per page, only for page buttons / ↩ / opening the site, never while running through pages, searching or in 抽筆記; localStorage
  `nd-reading-<book>` (way of child numbers + first letters, 30 notes). `.note-later` = parts far below are laid out in idle time after the first picture, then the class is
  taken off again; `finish()` before anything that needs the full height. `noteBrowse.scrollToNote()` / `locateNote()` = always the beginning of the note.
  Text sizes: `evenSizes()` (06-clipboard-content.js) makes pasted text as large as the note (words from his own notes keep theirs); old pasted sizes of 14–17 px are only SHOWN
  at the normal size (theme.css, v64). Every Drive request has a limit (`exchange()` in drive-server.js, 20 s without a sign of life), use `http()`, never a bare `fetch`.
  Test: `node test/harness.mjs test/long-notes.js` (all must PASS).
- Top row (v65): 科目 | 搜尋 | tools | 說明書 vNN | ⚙ in ONE row from 880 px on. `header.drive-workspace` has height 0 and lies over `.top-bar` (both sticky at the top); it must stay OUTSIDE
  `.container`, which is `inert` during an import while the panel still has to work. 設定 = `<details id="drive-tools">`, a panel hanging from the gear (`setupPanel` in 98-appearance.js).
  Buttons are pale green or white with green text, windows' titles `.modal-heading`; no blue or violet (the test looks at every window). Tags in windows: `categoryTint()`, pale, one line each.
- 遮答案 (v71, `src/app/73-answer-cover.js`, `#btn-cover-answers` in the top row; 「一鍵把全是題目的筆記，答案都暫時碼掉」): only the screen, never the note. `flow()` = the note as lines of text + where every node stands, `questionsOf()` =
  (A)(B)(C)… in order with a question in front, `isQuestions()` = which notes (checked with his notes 12/2026: 藥理藥化 357 = 199/199, 358 = 185/185 questions; notes that mix lecture and questions, e.g. 355 抗病毒藥, stay as they are:
  he asked for notes made of questions). Covered: the letter (mosaic `.note-answer-pill`), everything up to the next question or 「…（21 題）」 heading (`data-answer-tucked`), marks on the options (`data-answer-plain`), 「=> …」 remarks; a picture right
  behind the answer stays when the question speaks of a 圖 or the options are empty. `noteSafeContent` drops these attributes, so nothing can get into a note. Whatever jumps into a note must call `noteAnswers.reveal(node)` (search, back from the editor) or
  `standIn(node)` (places). sessionStorage `nd-answers-covered` (暫時 = until the site is closed). Test: `node test/harness.mjs test/answer-cover.js` (all must PASS).
- 下載五科完整備份 (v65, `src/app/99-full-backup.js`): ZIP written in the browser: readable `<subject>.html`, `img/<checksum>.<ext>`, `data/<book>.json` (packed records + picture descriptors). Pictures come through
  `noteDriveCloud.plainFile` (nothing extra is cached), are put back with `decodeFrom` (every checksum checked). Import = the usual `#drive-file`, which takes the open subject out of the ZIP.
- Old version files go by themselves (v65, `quietTidy` in 99-backups.js): one file after the other, never while he types or saves, once a week per subject; `versionPlan` keeps 7 days + 200 + one a month.
  Test for these and the page rules below: `node test/harness.mjs test/full-backup.js` (all must PASS; `LC_ALL=C.UTF-8`).
- 網頁防護 (v65): `tools/build.mjs` writes the Content-Security-Policy into the four pages (with the checksum of the small script in the head). So: no inline scripts or `onclick=`, no `eval` / `Function()`, no scripts from
  other sites (Sortable is in `assets/sortable`); buttons name their function with `data-on-click` (objects: `OBJECTS` in 07-actions.js).
- Top row (v60): one green; a colour only for "switched on" (star, preview) and the cloud. Groups with `.tool-gap`: 新增 | 分類 星號 抽筆記 | 預覽 移動
  紀錄 | 雲朵. 還沒分類 = `NO_CATEGORY` (`'__none'`), only a filter, never stored on a note: use `activeCategory()` / `noteInCategory()`.
  Test for all of this: `node test/harness.mjs test/toolbars.js` (all must PASS).
- 備忘錄 (`src/app/99-memo.js`): the green check under each note's star + a free text box, all subjects together, in the
  Drive root file `nd-memo.json` (copy in localStorage `nd-memo`). Per note the newer tick/untick wins, for the text the
  newer text wins. Ticks stay until removed by hand (owner's choice). Ticking never touches the note itself. Key M.

- Alt+F / Alt+H colour palettes (`00-editor-core.js`, `EDITOR_FIXED_COLORS`): row 1 = 7 fixed colours (text: rainbow
  紅橙黃綠藍靛紫; highlighter: pale 粉紅橙黃綠藍靛紫, yellow kept different from the old default #fef08a) — not saved
  colours, never removed, not counted in the 16; Alt+F only: row 2 = 5 more fixed text colours (`EDITOR_EXTRA_COLORS`:
  玫瑰 #db2777, 青綠 #0f766e, 天藍 #0279b8, 咖啡 #8b5e34, 灰藍 #64748b — same rules as row 1); last row = the owner's own
  saved colours.
  With the palette open, holding F / H keeps cycling (after 500 ms, one colour every 200 ms) until the key is let go.

- Mouse shortcuts (`src/app/99-mouse-shortcuts.js`): right button held + wheel = page (while searching: hit);
  the right-click menu is skipped only after such a wheel turn (Windows fires contextmenu after mouseup). Editor: left
  click on the selected text = text colour, middle click on it = highlighter (last colour, `toggleFormatColor(...,
  {remember:false})`, same click again = off). Outside the editor: middle click = 備忘錄 (not on links). Middle-button
  actions run on mouseup with preventDefault (no auto-scroll, no paste). Side buttons unchanged (`10-notes-and-filters.js`).
  Right button held on the selected text in the editor + wheel = mouse palette (`startMouseColorChord`, same palette as
  Alt+F, or Alt+H if the last mouse action on that selection was the highlighter); let go = `finishEditorColorChord()`.
  The crossed-out dots in 右鍵小工具列 = `clearEditorSelectionColor` (turns <mark> into pale-yellow
  spans first so only the selected part loses its highlight; one undo step).
- 右鍵小工具列 (`src/app/99-context-menu.js`, `#quick-menu`): the owner wants to edit with one hand on the mouse. Right-click
  in `#modal-text` = small icon bar (keep it small, icons only, about 297 × 80 px: he found the old text menu in the way);
  `place()` never puts it on the selected words; it stays open for several actions; ▾ grows away from the words. Second
  right-click = symbol keyboard, third = closed. By what was clicked (`find()`, v56): a picture = picture tools, a table without
  selected words = table tools (two rows), several cells = table tools on top of the normal bar, words = the normal bar. Reading: 查結構／複製 only. Every button calls the toolbar's own function
  through `change()` (selection kept, one undo step, no scrolling). Test: `node test/harness.mjs test/quick-menu.js`.
- Picture and table tools (`src/app/33-object-tools.js`, v56): one bar `#object-tools` for both, same look as the right-click bar.
  It must never lie on text (the owner's complaint about the old bars): computer = upright in the empty margin left of the text
  column; phone = a row of its own on top of the toolbar. The list of tools and their names (`TOOLS`) is also what the right-click
  bar shows. Tables have no controls of their own in the editor any more; `bindNoteTableElement` keeps a WeakSet, not an attribute
  (undo puts back copies, whose tools were dead before v56). Tests: the "pictures and tables" block of `test/quick-menu.js`.
- 圖片編輯 (v68; `92-image-studio.js` = logic, `91-studio-ui.js` = what stands where, `91-image-studio-model.js` = the document). One row on top, everything else is the picture; what stands in the row was counted in his own
  530 marked pictures (12/2025: pen 615, text 502, box 433, highlighter 299, line 7, arrow 2, circle 0; dashes, italics, fonts, fill, groups, flips, brightness: never), the rest is behind ⋯ and in 進階調整: do not
  put more into the row. Phone: the same row split up by CSS grid (`.studio-bar {display: contents}`). Right click on the picture = `#studio-menu` (`openMenu`: beside the mark, never on it; stays open; second
  right click closes). Front side button = `apply()`. Sizes are kept as a part of the picture's longer side (`nd-studio-style`), the highlighter keeps its own colour. After drawing nothing is selected, so the
  next colour does not change the last mark. 直線 becomes level within 12 screen points (Ctrl = not). 裁切: `cropBefore` … `endCrop` = one undo step; Esc = `cancelCrop`. Messages float (`#studio-status`), nothing moves the picture.
- 看大圖 (`94-image-viewer.js`, v68): ← → / A D / swipe = other pictures of the same note (not those in closed folds). 標記 = `noteQuickMark`: opens the note's editor out of sight (`html.note-quick-mark`), then 圖片編輯, then
  saves and closes the normal way and puts the picture back at the same height. Words typed on pictures (`81-picture-words.js`): read from the editing data once, list in Drive `nd-picture-words-<book>.json` (derived, can be
  deleted), used by `noteImageSearch.text`. `noteFolds.readingState()/reopen()`: open folds stay open when a finished save redraws the note. Test for all of this: `node test/harness.mjs test/picture-editor.js` (all must PASS).
- 小鍵盤 (`src/app/95-note-keyboard.js`, right-click twice; rebuilt in v57): one row of tabs, 我的 = pins (fixed places) + recent, no
  scrolling, every symbol in one place only (Δ excepted). Pins: Drive root file `nd-keyboard-pins.json` (per entry the newer
  pin/removal wins, one order list; copy in localStorage `nd-keyboard-pins`), recent: `nd-keyboard-recent.json`. The 自訂 symbols of
  v56 and older stay in `preferences.custom` and are copied into the pins once. It opens beside the mouse (`placeBesideMouse`: least
  hidden text, never the line being written); `edge` = the side that stays put, so tabs do not move when a page is taller. Brackets
  wrap selected words (`wrapSelection`), all other keys replace them: the owner turns 2+ into ²⁺ that way, keep all ready-made keys. He uses 英文 and 注音 now and then: keep them (the small A and ㄅ). Test: `node test/harness.mjs test/keyboard.js`.
- Pasting formulas (v62, `preparePaste` / `placeFormulas` in `99-math.js`): formulas become placeholder words first, the browser pastes those, then `placeFormulas`
  swaps them for the real thing. NEVER give a finished `<span data-note-math contenteditable=false>` to `insertHTML`: in a line that already has text Chrome drops it and
  everything behind it. Google「AI 模式」 (12/2026): `[data-xpm-copy-root]` = invisible picture with `data-xpm-latex` + MathML + drawn SVG letters, all `user-select: none`; its copy handler
  writes `\(…\)` only when words around the formula are selected too, otherwise all those parts arrive raw. MathML without LaTeX → `texFromMathml`. The 小幫手 (1.2.0, `extension/formulas.js` +
  `.css`, content script on Google's search pages) makes formulas selectable with one click and copies `\(LaTeX\)`. Test: `node test/harness.mjs test/formula-paste.js` (all must PASS; real clipboard contents).
- 上標／下標 for any text (`src/app/34-note-scripts.js`, v61; he asked for it for formulas): two big keys on top of the 上下標 page, `<sup>` / `<sub>`.
  Words selected = changed, caret behind them, same key again = back; nothing selected = writing mode (`writing`). Text typed behind a finished
  one is normal (browsers would go on writing small). Zero-width holders keep the caret there: never remove one in an `input` handler
  (Chrome's open typing command then swallows the next Enter), only before an arrow key / Backspace; saving strips them. `fitScriptKeys()`:
  his Windows fonts are wider than the test ones, keys showed 「x…」. Test: `node test/harness.mjs test/scripts.js` (all must PASS; has a random-key test).
- 查結構 (`src/app/99-structure.js`): PubChem by English name, Chinese names through Wikidata (`haswbstatement:P662`, exact label or
  alias only, otherwise similar names as buttons). No AI and no key: the built-in 問 AI (Gemini) was removed in v52 at the
  owner's request, do not bring it back. The same file shows the old 便條紙 (`nd-ai-notes-<book>.json`, stars on paragraphs).
- Tag (分類) windows have a search box (`applyCategorySearch` in `10-notes-and-filters.js`, re-applied after every redraw).
  The window must not change size while searching (the owner finds it flashy): `lockCategoryWindowSize` sets min-heights
  on open from the layout size (offsetHeight minus padding; not getBoundingClientRect, the opening zoom animation would
  shrink it) and clears them on close; the 找不到 line is absolutely positioned inside `.category-search`.

- 保持登入 (v59; `js/auth.js`, `js/keep-login.js`, `signin.html` + `js/signin-page.js`, the owner's Apps Script `tools/image-proxy.gs`): a
  device that was allowed once keeps a random key (localStorage `nd-keep-v1`); the script stores only its SHA-256 (script property
  `device-…`) and answers `{action: 'token'}` with its OWN access token (`ScriptApp.getOAuthToken()`), so no client secret, no refresh token
  and no publishing in the Google console. `hasToken()` = usable without a Google window (valid token OR key); `hasValidToken()` = a token now.
  - That token belongs to another app (the script's project) than the site's client id. Drive shows `appProperties` per app, so every mark
    goes through `marksOf` / `withMarks` / `setMarks` (`properties` first, `appProperties` for old readers): never read or write
    `appProperties` directly. `shareMarks()` copies old marks before a device changes over; `readMarks()` handles items of the 小幫手.
  - NEVER call Google's `revoke` with that token: it would take away the script's own permission (all devices, and picture fetching).
  - `start()` tries the new token on the notes folder first; when anything fails, the usual sign-in stays. When the script is down, the banner
    「重新連線」 offers the usual window and it goes on trying quietly.
  - `pair` / `status` need a token of the site's client id AND the owner's address. When `image-proxy.gs` changes, the owner pastes it again and
    deploys a new version of the SAME deployment (same as photo-inbox.gs). Test: `node test/keep-login.mjs` (all must PASS; runs the real .gs).

- Several devices at once (the owner's top requirement: computer, phone and Claude may edit at the same time and nothing
  typed may be lost):
  - `nd-pointer-<book>.json` in Drive holds the current version incl. its whole index (`head`); every version lists the ones
    it was built on (`lineage`). `commit` checks the pointer at the start and again right before moving it.
  - `60-persistence.js`: `pull()` = three-way merge (this device / `base` / cloud; `baseHead` = the version `base` is from),
    `push()` = save + read back. A finished save that is missing from the cloud's lineage ("skipped") is merged back from the
    common ancestor; `mergeStrays()` (6 s after a save) does the same for devices that are already closed.
  - Same note changed on both sides: `45-note-merge.js` joins line by line; same line = ours stays, the other whole note goes
    to 筆記版本 (`source: 'sync-conflict'`, kept 60 days). If the note is open in the editor, `joinOutsideChange` joins on save.
  - `checkCloud()` every 6 s while visible (3 s for 5 minutes after another device saved, 30 s after 10 idle minutes): `peek`
    asks only for the pointer's checksum. It only announces (`61-cloud-news.js`, 「有 N 則新筆記」); the owner chose that the
    screen changes only after a click. Never redraw the list by itself for remote changes.
  - The cloud icon's panel shows 「這台 N 則・雲端 N 則」 (`countLine`), the owner's check that nothing is missing.
  - Taking turns (`js/drive-server.js` "Taking turns", loop in `synchronize`): a device that loses the race to save after trying for > 6 s (so not the fast
    ones, which would keep the slow one from asking) puts
    `ndTurn` in the pointer file's appProperties (content and checksum unchanged); the others get code `TURN` and hold their
    save (「等另一台裝置先存」) until it is gone, 40 s at most; whoever waited in vain removes it. Without this a slow phone
    never got its save in while others saved every few seconds.
  - After touching any of this run the v45 and v46 blocks of `test/e2e.mjs`.

- Editor window (`src/app/99-editor-layout.js`, end of `css/theme.css`): computer = text column as wide as `.note-text` when
  reading (`--note-text-width`, same font size, so lines wrap the same), one toolbar row, only `#modal-text` scrolls, window
  starts at a fixed height. Up to 650 px = full screen sized by `visualViewport` (`--editor-top/-height`), toolbar at the
  bottom above the keyboard: `data-phone="1…8"` = always visible, the rest behind ⋯. Buttons are icons with
  `data-tool-label` / `data-tool-detail` (tooltip), no `title`. The owner chose what stays visible on the computer (v56): 復原 重做
  粗體 底線 放大 縮小 項目符號 箭頭 減少一層 增加一層 圖片 表格 摺疊區 文字色 螢光筆 清除格式 符號鍵盤; ⋯ (`#editor-more-list`) = 斜體 數字編號
  連結筆記 公式 + 快捷鍵和滑鼠用法. 減少一層 comes before 增加一層 everywhere. 文字色／螢光筆 = one control each (the bar under the icon is
  the colour; the `<input type=color>` is hidden, 自選顏色 in the palette opens it). Shortcuts are explained in ONE place: the
  sections 編輯快捷鍵 and 滑鼠快捷鍵 of `assets/manual.json` (`noteManual.open('features', {section})`); no hint lines in the editor.
  The save status (`#note-autosave-hint`) stands beside 完成. `#editor-palette` = colour palette for mouse and finger.
- 復原／重做 (`src/app/99-editor-history.js`, rebuilt in v63: the caret used to jump, often to line 1). Every step has two carets: `out` = just before
  the next change (undo goes there), `sel` = right after the change (redo). `remember()` notes the caret before every key, click, paste (window
  capture listeners, first of all), so tools only need `noteEditorHistory.step()` before and after a change. Carets are ways of child numbers, not letter counts
  (empty lines, beginnings of lines). `restore()` → `patch()` changes only what is different (pictures and formulas are not loaded again), then compares with
  the step and replaces everything if it is not exactly the same. The page scrolls only when the change is out of sight (`show()`). No step in the middle of a
  注音 word (`composing`). Test: `node test/harness.mjs test/undo-caret.js` (all must PASS; ends with random edits, all the way back and forward).
- `noteOpenAt`: `openEditModal(id, spot)`; a double click (or two taps, own detection in `20-note-renderer.js`) opens the
  editor at the clicked words, at the same height on the screen.
- Leaving the editor (v65, his wish): `noteOpenAt.where()` (caret line, or the first line he sees when he scrolled away from it) → `noteOpenAt.show(id, spot)` puts that
  line at the same height, in the same task, so nothing jumps; only for notes higher than the window, short ones are shown whole as before. Used by 完成, Esc (`closing()`) and `saveCurrent({close})`.
  Test for this, the top row, 分類總覽 and the colours: `node test/harness.mjs test/edit-place.js` (all must PASS).
- 紀錄與還原 (`#recordsModal`, `src/app/98-records.js`, v56): one window with four tabs for 編輯紀錄, 垃圾桶, 筆記版本, 每週備份 (three windows
  before). Fixed size on every tab. Open it with `noteRecords.open('history' | 'trash' | 'version' | 'backup', noteId?)`. Entries: 紀錄 in
  the top toolbar, and 每週備份 in the settings.
- The owner wants these left as they are: the category is chosen after the note is finished, outside the editor; 科目／搜尋／新增／分類
  exist at the top AND in the bottom bar (he uses whichever is nearer to the mouse).
- Font of the notes: the system font stack in `css/app.css` (body). v53 tried Noto Sans TC (500 / 800) because he found the text
  thin; he could not get used to it and asked for the old font back (v55). Do not change the font again unless he asks.
- Every opening starts with 1 note per page on every device (the owner's choice); a change lasts for that visit (`keepSizeForNextSubject`
  carries it over a change of subject). Older tests set 5 with an init script. Test for this and the phone bar:
  `node test/harness.mjs test/reading.js` (all must PASS).
- Phone bottom bar: page buttons on the TOP row and `--dock-gap` (30 px or more) under the bar, because he kept hitting the iPhone's
  home line. It hides only while a finger scrolls the note (`setupDock`), never when a page is turned.
- Phone reading (≤650 px): star / number / check / tags are one row on top of the card, text uses the full width. The top bar
  tucks away (`note-top-tucked`) only for finger scrolling, so jumps to a note never see the free space change.
- Tables (`src/app/31-note-tables.js`): always go through `tableGrid()` (cells can be merged; never use `cellIndex`). Widths =
  `<colgroup class="note-cols">` in %. Pasted HTML tables become `.note-table-block` (`notePastedTables`); the owner did NOT want
  Markdown signs (`**`, `|---|`) converted or dark backgrounds of copied text removed: leave those alone.
  `45-note-merge.js` joins tables row by row and falls back to a clash when the grid would break.
  Paste goes into a table only when the caret is in a cell or cells are selected; `tableSelectionState` is cleared as soon as the
  caret leaves the table (v58: a table pasted below used to overwrite the cell used last). Words (picture, second table) around a table do not fit into cells: all of it goes below the table (v68,
  `pasteHoldsMoreThanOneTable`; the words were lost before). Test: `node test/harness.mjs test/table-paste.js`.

## Every release (the owner asked for this)
1. Add a changelog entry for the new version at the top of `assets/manual.json` → `changelog`
   (version `vN`, date, short user-facing lines in 繁體中文 — the same "新增了…" text given to the owner).
   `tools/release.sh` refuses to release without it.
2. If a feature, shortcut or how-to changed, update `sections` (功能與快捷鍵); add new questions the
   owner asked about the site to `faq` (Q&A), simplified.
3. Upgrades must not slow the site down or lower note/image quality; measure typing smoothness after changes.

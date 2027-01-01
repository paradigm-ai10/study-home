// 網頁課（由定稿 PDF 產生）的外框與互動。所有 PDF 課共用；內容在頁面裡（tools/from_pdf.py 從 PDF 原文搬過來），這裡一個字都不加進正文，
// 只加：課程地圖位置、章節目錄、閱讀進度、接著讀、頁碼連結、複製與開 Claude、填空、步驟打勾、截圖放大、圖解互動、鍵盤示範、
// 常見問題收合、勾勾看、課後測驗、完成本課、名詞小卡。載入順序：../pixel.js → roadmap8.js → glossary.js → 這個檔。
// 2026-11-14 建立。
// ★ 一章一翻試做版（2026-11-16，Thomas 選 C「讀完才翻」＋改成一章一翻、章末 Take home message）：pdf-lesson.js 的副本。
//   章內照樣往下捲；讀到章末，Take home message 和「下一章」才出現。翻頁邏輯在 pdf-chapter-core.js。只給 draft-4-4-chapter.html 用。
/* 帳號（2026-11-28）：照順序載入登入用的 endpoint.js、account.js、account-ui.js 和 account.css，各一次；載不到就停，課程頁照常。功能沒開時它們自己什麼都不做。
   路徑寫成 '../account/'：上線時 build.py 會把它換成 '../account/'。pdf-lesson.js、pdf-flip.js、lesson-page.js 各有一份一樣的，要一起改。 */
;(() => {
  try {
    if (document.querySelector('[data-pd-acct-load]')) return
    const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = '../account/account.css?v=462cbd24'; l.dataset.pdAcctLoad = ''; document.head.append(l)
    const next = names => { if (!names.length) return; const s = document.createElement('script'); s.src = names[0]; s.dataset.pdAcctLoad = ''; s.onload = () => next(names.slice(1)); document.head.append(s) }
    next(['../account/endpoint.js?v=4968c56f', '../account/account.js?v=c4dd0973', '../account/account-ui.js?v=008dd40c'])   // 路徑要整串寫，build.py 才加得上版本號
  } catch (e) { /* 載不到登入也沒關係 */ }
})();
(() => {
  const M = window.PDFLESSON, R = window.ROADMAP, P = window.PIXEL, body = document.body
  const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)]
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
  const store = {
    get(k, d) {
      try {
        const v = JSON.parse(localStorage.getItem(k))
        // 舊資料即使是合法 JSON，也可能無法當作進度清單或填空紀錄使用。
        if (Array.isArray(d)) return Array.isArray(v) ? v : d
        if (d && typeof d === 'object') return v && typeof v === 'object' && !Array.isArray(v) ? v : d
        if (d === null) return Number.isInteger(v) ? v : null  // 單選題索引（含直接看答案的 -1）
        return typeof v === typeof d ? v : d
      } catch { return d }
    },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch {} },
    has(k) { try { return localStorage.getItem(k) !== null } catch { return false } },
    del(k) { try { localStorage.removeItem(k) } catch {} }
  }
  const CALM = +body.dataset.calm || 0   // 風格光譜試做（2026-11-17）：1＝最像我們、5＝最像文章網站（Moksa）；正式課沒有 data-calm＝0，不受影響
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || CALM >= 4   // 4、5：圖解不播動畫，直接顯示做完的樣子
  const touch = matchMedia('(hover: none)').matches   // 手機、平板：提示寫「點」，桌機寫「滑鼠移到」
  const wait = ms => new Promise(r => setTimeout(r, ms))
  const ID = M.id, SAVE = M.key || M.id, doc = $('#doc'), pages = $$('.pdfpage', doc)   // SAVE＝這一課在紀錄裡的名字（存檔名，上線/sync.py 寫進 PDFLESSON.key）：課號改了也不變。存紀錄用 SAVE，找課、顯示、網址用 ID
  const HOME_URL = '../crab/rooms/f4/index.html'
  // 回地圖：連到首頁的 #map。手機頁首和測驗下面那一列共用（2026-12-26）
  const toMap = (text, cls) => `<a class="${cls}" href="${HOME_URL}#map">${text}</a>`
  const K = n => `pd-${n}-${SAVE}-ch`   // 一章一翻的閱讀位置跟舊的捲動版分開存（位置算法不同）；完成本課 pd-done 照舊共用

  // ── 頁首與課程地圖 ──
  const crit = (move = P ? P.hop('1.6s') : '') => P ? P.pixels(10, 6, P.critter(1, 0, move), '阿糰') : ''
  $('#top').innerHTML = `<a class="pl-logo" href="${HOME_URL}"><span>${P ? P.critterIcon() : ''}</span>PARADIGM</a>
    ${M.draft ? '<span class="pl-draft">草稿</span>' : ''}
    <nav><a href="${HOME_URL}#map">學習地圖</a><a href="glossary.html">AI 名詞辭典</a>${toMap('回地圖', 'home tomap')}<a class="home" href="${HOME_URL}">回首頁</a></nav>`
  const topic = R && R.topics.find(t => t.lessons.some(l => l.id === ID))
  // 按任何一個去地圖的連結，先把這一課的主題記進 pd-map-at（地圖開的時候會讀），不管從哪裡來的，都落在有這一課的那條路（2026-12-26）
  document.addEventListener('click', e => { if (topic && e.target.closest('a[href$="#map"]')) try { sessionStorage.setItem('pd-map-at', JSON.stringify(topic.id)) } catch {} }, true)
  // 頁首跟學習地圖講同一種話（2026-12-26）：哪塊地、哪個主題、第幾課，只算已上線的，跟地圖的木牌、石台一樣多。
  // 地名在 mindmap/map-data.js，後載：先把高度留好、整行藏著，載好了（placeAt）才一起出現；載不到就寫「學習地圖」
  const onMap = topic && R.written ? topic.lessons.filter(l => R.written.includes(l.id)) : [], nth = onMap.findIndex(l => l.id === ID)
  if (topic) {
    $('#map').innerHTML = `<div class="pl-place">
        <p class="pl-at">${toMap('<span>學習地圖</span>', 'pl-land')}<b>${esc(topic.name)}</b></p>
        <p class="pl-nth"><span>${nth < 0 ? '準備中' : `第 ${nth + 1} 課，共 ${onMap.length} 課可以上`}</span>${onMap.length > 1 && nth >= 0 ? `<span class="pl-dots" aria-hidden="true">${onMap.map(l => `<i class="${l.id === ID ? 'now' : ''}" data-id="${esc(l.id)}" title="${esc(l.title)}">${l.id === ID ? `<span class="who">${crit()}</span>` : ''}</i>`).join('')}</span>` : ''}</p>
      </div>`
  }
  const placeAt = G => {
    const box = $('.pl-place'); if (!box) return
    const me = G && G.lesson(ID), land = me && window.MAP.regions.find(r => r.id === me.land), now = G ? G.now() : { pass: [], beat: [] }
    if (land) { $('.pl-land span', box).textContent = land.name; $('.pl-land', box).title = '回地圖上的這條路' }
    // 過關的課插紅旗；只在程度評估勾了「會」的插白旗
    $$('.pl-dots i', box).forEach(d => { const id = (G && G.lesson(d.dataset.id) || {}).id, won = now.beat.includes(id); d.classList.toggle('won', won); d.classList.toggle('know', !won && now.pass.includes(id)) })
    box.classList.add('on')
  }
  if (topic && CALM >= 2) {   // 2 以上：大課程地圖換成一行麵包屑
    const idx = topic.lessons.findIndex(l => l.id === ID)
    $('#map').innerHTML = `<p class="pl-crumb"><a href="${HOME_URL}#map">學習地圖</a><span>／</span>主題 ${topic.no}　${esc(topic.name)}<span>／</span>第 ${idx + 1} 課，共 ${topic.lessons.length} 課</p>`
  }

  // ── 章節：照 PDF 的 data-ch 分組；每章第一頁前面加章節開頭 ──
  const CH = (M.chapters || []).map((c, i) => ({ ...c, i, pages: pages.filter(p => p.dataset.ch === c.k) })).filter(c => c.pages.length)
  CH.forEach(c => {
    const h = document.createElement('div'); h.className = 'pl-chhead'; h.id = 'ch-' + c.k
    h.innerHTML = `<span class="no">${c.i + 1}</span><b>${esc(c.t)}</b><span>${esc(c.d)}</span>`
    c.pages[0].before(h)
  })
  const label = p => p.dataset.tl || '封面'

  // ── 做完的樣子（05 起，2026-11-15 加）：還沒有影片的課，封面下面放一張成品圖（圖與圖說都來自 PDF，from_pdf.py --result 指定）；影片上線後這裡換成影片卡 ──
  // ── 影片卡（2026-11-22）：試算表「影片連結」有網址的課（lessons/roadmap8.js 的 videos），封面下面放影片，取代做完的樣子 ──
  const vurl = R && R.videos && R.videos[M.id]
  const ytid = vurl && (vurl.match(/(?:youtu\.be\/|[?&]v=|\/shorts\/|\/embed\/)([\w-]{11})/) || [])[1]
  if (vurl && pages[0]) {
    const card = document.createElement('aside'); card.className = 'pl-result pl-video'; card.setAttribute('aria-label', '這課的影片')
    const tall = /\/shorts\/|instagram\.com|tiktok\.com/.test(vurl)
    const host = /instagram\.com/.test(vurl) ? 'Instagram' : /threads\./.test(vurl) ? 'Threads' : ytid ? 'YouTube' : '影片頁'
    card.innerHTML = `<p class="pl-result-h"><b>先看影片</b><a href="${esc(vurl)}" target="_blank" rel="noopener">在 ${host} 開啟 ↗</a></p>` +
      (ytid ? `<div class="pl-video-frame${tall ? ' tall' : ''}"><iframe src="https://www.youtube-nocookie.com/embed/${ytid}" title="這課的影片" loading="lazy" allow="encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>`
            : `<p class="pl-video-link"><a class="pl-video-btn" href="${esc(vurl)}" target="_blank" rel="noopener">▶ 到 ${host} 看這課的影片</a></p>`)
    pages[0].after(card)
  } else if (M.result && pages[0]) {
    const r = M.result, at = pages[r.page - 1], c = at && CH.find(x => x.k === at.dataset.ch)
    const card = document.createElement('aside'); card.className = 'pl-result'; card.setAttribute('aria-label', '做完的樣子')
    card.innerHTML = `<p class="pl-result-h"><b>做完的樣子</b>${c ? `<a href="#p${r.page}">${esc(c.t)}｜${esc(r.tl)} →</a>` : ''}</p><figure><img src="${esc(r.src)}" alt="${esc(r.alt)}"><figcaption>${esc(r.alt)}</figcaption></figure>`
    pages[0].after(card)
  }

  // 側邊目錄：只列五章（Thomas 11/14：預設的側邊欄太多），現在讀的那章亮起；下載、完成本課放在課的最後
  const side = $('#side')
  side.innerHTML = `<div class="pl-sidehead"><b>目錄</b><button type="button" class="pl-fold" aria-controls="side" aria-expanded="true" title="收起目錄">‹ 收起</button></div>
    <ol class="pl-chs">
      ${CH.map(c => `<li data-ch="${c.k}"><a href="#ch-${c.k}"><span class="no">${c.i + 1}</span>${esc(c.t)}</a></li>`).join('')}
    </ol>`

  // 目錄收起來／打開（記住，所有課共用）
  const opener = $('#opener')
  const setSide = (on, save = true) => {
    body.classList.toggle('pl-side-off', !on); opener.hidden = on
    opener.setAttribute('aria-expanded', on); $('.pl-fold', side).setAttribute('aria-expanded', on)
    if (save) store.set('pd-side', on ? 'open' : 'closed')
  }
  $('.pl-fold', side).onclick = () => { setSide(false); opener.focus() }
  opener.onclick = () => { setSide(true); $('.pl-fold', side).focus() }
  setSide(CALM >= 5 ? false : store.get('pd-side', 'open') !== 'closed', false)   // 5：不要側邊目錄（像文章網站）

  // ── 小螃蟹跑進度條＋索引（Thomas 11/14）：大點＝章、小點＝小節，底下寫章名；
  //    整條可以拖：抓著小螃蟹（或在條上任何地方按住）左右拉，頁面跟著捲到那裡，泡泡顯示拉到哪一節；方向鍵一節一節跳 ──
  const run = $('#run')
  const crab = (move, cls) => `<span class="${cls}">${P ? P.pixels(10, 6, P.critter(1, 0, move), '阿糰') : ''}</span>`
  const secName = p => { const c = CH.find(x => x.k === p.dataset.ch); return c ? `${c.i + 1} ${c.t}｜${label(p)}` : '開始' }
  const subPages = pages.filter(p => p.dataset.ch && !CH.some(c => c.pages[0] === p))   // 每章第一節跟章的點重疊，不另畫
  run.innerHTML = `<div class="pl-track" tabindex="0" role="slider" aria-label="這課讀到哪裡：左右拖曳或用方向鍵跳到想讀的地方" aria-valuemin="0" aria-valuemax="100"><i class="fill"></i>
      ${subPages.map(p => `<i class="tick sub" data-n="${p.dataset.n}"></i>`).join('')}
      ${CH.map(c => `<i class="tick ch" data-k="${c.k}"></i>`).join('')}
      <span class="pl-crab" title="拖著我走">${crab(P ? P.hop('1.4s') : '', 'idle')}${crab(P ? P.hop('0.26s') + P.wiggle('0.18s') : '', 'run')}</span>
      <span class="pl-bubble" hidden></span>
      <span class="pl-goal" title="終點"><i></i><b id="rpct">0%</b></span></div>
    <div class="pl-index">${CH.map(c => `<a href="#ch-${c.k}" data-k="${c.k}" title="${c.i + 1} ${esc(c.t)}"><span>${c.i + 1}</span>${esc(c.t)}</a>`).join('')}</div>`
  const track = $('.pl-track', run), ticks = $$('.tick.ch', run), subs = $$('.tick.sub', run), crabEl = $('.pl-crab', run), fillEl = $('.fill', run), bubble = $('.pl-bubble', run), idx = $$('.pl-index a', run)
  const docTop = () => doc.getBoundingClientRect().top + scrollY
  let FL = null   // 一章一翻：下面建好後填進來
  const span = () => Math.max(1, doc.getBoundingClientRect().height - innerHeight * 0.4)
  const frac = () => FL ? FL.frac() : Math.max(0, Math.min(1, (scrollY + innerHeight * 0.35 - docTop()) / span()))
  const posOf = el => FL ? FL.posOf(el) : Math.max(0, Math.min(1, (el.getBoundingClientRect().top + scrollY - docTop()) / span()))
  let pagePos = []   // 每節在條上的位置（0–1）
  const placeTicks = () => {
    pagePos = pages.map(posOf)
    CH.forEach((c, i) => { const f = posOf($('#ch-' + c.k)); ticks[i].style.left = idx[i].style.left = (f * 100) + '%'; const next = CH[i + 1] ? posOf($('#ch-' + CH[i + 1].k)) : 1; idx[i].style.maxWidth = `calc(${(next - f) * 100}% - 6px)` })
    subs.forEach(s => s.style.left = (pagePos[s.dataset.n - 1] * 100) + '%')
  }
  const pageAt = f => { let k = 0; pagePos.forEach((x, i) => { if (x <= f + 0.002) k = i }); return k }
  const goTo = (f, smooth) => FL ? FL.goTo(f) : scrollTo({ top: docTop() + f * span() - innerHeight * 0.35 + 2, behavior: smooth && !reduce ? 'smooth' : 'instant' })
  const showBubble = (f, text) => { bubble.hidden = false; bubble.textContent = text; bubble.style.left = (f * 100) + '%' }
  // 拖曳
  let dragging = false
  const fAt = e => { const r = track.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) }
  track.addEventListener('pointerdown', e => {
    if (e.button !== 0) return
    dragging = true; track.setPointerCapture(e.pointerId); run.classList.add('dragging'); e.preventDefault()
    const f = fAt(e); goTo(f); showBubble(f, secName(pages[pageAt(f)]))
  })
  track.addEventListener('pointermove', e => {
    const f = fAt(e)
    if (dragging) { goTo(f); showBubble(f, secName(pages[pageAt(f)])) }
    else if (e.pointerType === 'mouse') showBubble(f, secName(pages[pageAt(f)]))
  })
  const endDrag = () => { if (!dragging) return; dragging = false; run.classList.remove('dragging'); bubble.hidden = true; scan() }
  track.addEventListener('pointerup', endDrag); track.addEventListener('pointercancel', endDrag)
  track.addEventListener('pointerleave', () => { if (!dragging) bubble.hidden = true })
  // 鍵盤：← → 一節一節跳，Home／End 到頭尾
  track.addEventListener('keydown', e => {
    const k = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]
    let to = null
    if (k) to = Math.max(0, Math.min(pages.length - 1, cur + k)); else if (e.key === 'Home') to = 0; else if (e.key === 'End') to = pages.length - 1
    if (to === null) return
    e.preventDefault(); if (FL) FL.showEl(pages[to]); else pages[to].scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); showBubble(pagePos[to], secName(pages[to])); setTimeout(() => bubble.hidden = true, 1200)
  })
  let lastY = scrollY, stopT
  const moveCrab = () => {
    const f = frac(); crabEl.style.left = (f * 100) + '%'; fillEl.style.width = (f * 100) + '%'
    track.setAttribute('aria-valuenow', Math.round(f * 100)); track.setAttribute('aria-valuetext', secName(pages[cur]))
    if (Math.abs(scrollY - lastY) > 2) { crabEl.classList.add('running'); crabEl.classList.toggle('back', scrollY < lastY); clearTimeout(stopT); stopT = setTimeout(() => crabEl.classList.remove('running'), 260) }
    lastY = scrollY
  }
  addEventListener('resize', placeTicks); document.fonts && document.fonts.ready.then(placeTicks)
  new ResizeObserver(() => { placeTicks(); moveCrab() }).observe(doc)

  // 窄螢幕：上方一條
  const strip = $('#strip')
  strip.innerHTML = `<button type="button" aria-expanded="false"><b id="sch">開始</b><span id="stl"></span><small>目錄 ▾</small></button><div class="sheet" hidden>${side.querySelector('.pl-chs').outerHTML}</div>`
  strip.removeAttribute('aria-hidden')
  const sbtn = $('button', strip), sheet = $('.sheet', strip)
  sbtn.onclick = () => { sheet.hidden = !sheet.hidden; sbtn.setAttribute('aria-expanded', !sheet.hidden) }
  sheet.addEventListener('click', e => { if (e.target.closest('a')) { sheet.hidden = true; sbtn.setAttribute('aria-expanded', false) } })

  // ── 讀到哪：目前這頁、看過的頁（存在這台裝置）、接著讀 ──
  const seen = new Set(store.get(K('seen'), []))
  let cur = 0, passed = false   // passed：這一課過關了（paintQuizEnd 算的），終點的旗子換成地圖上的紅旗，不再寫讀了幾 %
  const paintProg = () => {
    const pct = Math.round(seen.size / pages.length * 100), goal = $('.pl-goal', run)
    $('#rpct').textContent = passed ? '過關' : pct + '%'
    goal.classList.toggle('pass', passed); goal.title = passed ? '這一課過關了' : '終點'
    ticks.forEach((t, i) => t.classList.toggle('seen', CH[i].pages.every(p => seen.has(+p.dataset.n))))
    $('.pl-goal', run).classList.toggle('won', seen.size === pages.length)
    moveCrab()
    $$('.pl-chs > li[data-ch]').forEach(li => { const c = CH.find(x => x.k === li.dataset.ch); li.classList.toggle('done', c.pages.every(p => seen.has(+p.dataset.n))); li.classList.toggle('cur', c.k === pages[cur].dataset.ch); li.querySelector('a').setAttribute('aria-current', c.k === pages[cur].dataset.ch) })
    const p = pages[cur], c = CH.find(x => x.k === p.dataset.ch)
    $('#sch').textContent = c ? `${c.i + 1} ${c.t}` : '開始'; $('#stl').textContent = c ? label(p) : ''
    idx.forEach((a, i) => { a.classList.toggle('now', c && CH[i].k === c.k); a.classList.toggle('seen', CH[i].pages.every(q => seen.has(+q.dataset.n))) })
    subs.forEach(s => s.classList.toggle('seen', seen.has(+s.dataset.n)))
  }
  const scan = () => {
    const y = innerHeight * 0.35; let hit = 0
    const on = p => !FL || FL.visible(p)
    if (FL) { const s0 = pages.find(on); hit = s0 ? pages.indexOf(s0) : 0 }
    pages.forEach((p, i) => { if (on(p) && p.getBoundingClientRect().top < y) hit = i })
    if (innerHeight + scrollY >= document.documentElement.scrollHeight - 4) { const vis = pages.filter(on); hit = pages.indexOf(vis[vis.length - 1]) }
    // 一頁的底部捲進畫面，就算看過
    pages.filter(on).forEach(p => { const r = p.getBoundingClientRect(); if (r.bottom < innerHeight * 0.95 && r.bottom > -innerHeight * 4) seen.add(+p.dataset.n) })
    { cur = hit; paintProg(); store.set(K('seen'), [...seen]); if (cur > 0) store.set(K('pos'), cur + 1) }
  }
  let ticking = false
  // 捲動時更新：不靠 requestAnimationFrame（分頁在背景或某些情況下會停），改成限速直接算，停下來再補算一次
  let lastScan = 0, tail
  addEventListener('scroll', () => { const t = performance.now(); if (t - lastScan > 40) { lastScan = t; scan() } clearTimeout(tail); tail = setTimeout(scan, 90) }, { passive: true })
  addEventListener('resize', scan)

  const last = store.get(K('pos'), 0)
  if (last > 2 && !location.hash) {
    const p = pages[last - 1], c = p && CH.find(x => x.k === p.dataset.ch)
    if (p) {
      const box = document.createElement('div'); box.className = 'pl-resume'
      box.innerHTML = `<span>上次讀到 <b>${esc(c ? c.t + '｜' : '')}${esc(label(p))}</b></span><a class="pl-btn sm" href="#p${last}">接著讀</a><button type="button" class="x" aria-label="關閉">×</button>`
      doc.prepend(box); box.querySelector('.x').onclick = () => box.remove(); box.querySelector('a').addEventListener('click', () => setTimeout(() => box.remove(), 600))
    }
  }

  // ── 封面目錄（PDF 由 layout.js 產生，這裡用同一份章節做成可以點的） ──
  const toc = $('#toc')
  if (toc) toc.insertAdjacentHTML('beforeend', CH.map(c => `<a class="toc-row" href="#ch-${c.k}"><span class="no">${c.i + 1}</span><span class="tx"><b>${esc(c.t)}</b>${esc(c.d)}</span><span class="pg">→</span></a>`).join(''))

  // ── 文字裡的「第 N 頁」變成連結；網址變成連結；@帳號連 IG ──
  const textNodes = (root, test, skip = 'A,BUTTON,SUMMARY,INPUT,TEXTAREA,KBD,.prompt') => {
    const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest(skip) ? NodeFilter.FILTER_REJECT : test.test(n.nodeValue) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP })
    while (w.nextNode()) out.push(w.currentNode); return out
  }
  const linkify = (re, make) => textNodes(doc, re).forEach(n => {
    const s = n.nodeValue, frag = document.createDocumentFragment(); let last = 0
    s.replace(new RegExp(re.source, 'g'), (m, ...g) => { const i = g[g.length - 2]; frag.append(s.slice(last, i), make(m, ...g)); last = i + m.length; return m })
    frag.append(s.slice(last)); n.replaceWith(frag)
  })
  // 「簡報第 3 頁」這種講的是讀者自己的檔案，不是這課的頁，不連（05 起，2026-11-15 加）
  linkify(/第\s*(\d+)\s*頁/, (m, n, i, str) => { if (!$('#p' + n) || /(簡報|投影片|報告|講義|檔案|PDF)\s*$/.test(str.slice(Math.max(0, i - 6), i))) return m; const a = document.createElement('a'); a.className = 'pl-ref'; a.href = '#p' + n; a.textContent = m; return a })
  linkify(/claude\.ai\/artifact\/[\w-]+/, m => { const a = document.createElement('a'); a.href = 'https://' + m; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m; return a })   // 成品圖的公開連結（4-E4 起）
  linkify(/support\.claude\.com\/[\w\-/]+/, m => { const a = document.createElement('a'); a.href = 'https://' + m; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m; return a })
  linkify(/@paradigmai_tw/, m => { const a = document.createElement('a'); a.href = 'https://www.instagram.com/paradigmai_tw/'; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m; return a })
  doc.addEventListener('click', e => { const a = e.target.closest('a[href^="#p"], a[href^="#ch-"]'); if (!a) return; const t = $(a.getAttribute('href')); if (t && FL) { e.preventDefault(); FL.showEl(t); history.replaceState(null, '', a.getAttribute('href')); return } if (t) { e.preventDefault(); t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' }); history.replaceState(null, '', a.getAttribute('href')); flash(t) } })
  const flash = el => { if (reduce) return; el.animate([{ boxShadow: '0 0 0 3mm rgba(255,200,87,.45)' }, { boxShadow: '0 0 0 3mm rgba(255,200,87,0)' }], { duration: 1200, easing: 'ease-out' }) }

  // ── 提示：複製、到 Claude 開新對話（帶入文字）、填空 ──
  const toast = (() => { const t = document.createElement('div'); t.className = 'pl-toast'; t.setAttribute('role', 'status'); body.append(t); let h; return s => { t.textContent = s; t.classList.add('on'); clearTimeout(h); h = setTimeout(() => t.classList.remove('on'), 1800) } })()
  const copy = async (text, btn) => {
    try { await navigator.clipboard.writeText(text); toast('已複製，貼到 Claude 的對話框就好') }
    catch { toast('這個瀏覽器不讓網頁複製，請手動選取文字'); return }   // 沒複製成功，按鈕不能寫「已複製」（2026-12-20）
    if (btn) { const o = btn.textContent; btn.textContent = '已複製'; btn.classList.add('ok'); setTimeout(() => { btn.textContent = o; btn.classList.remove('ok') }, 1600) }
  }
  $$('.prompt', doc).forEach((box, bi) => { if (box.classList.contains('show')) return  // 只是展示的句子（.prompt.show）不放複製和開啟鈕（2026-11-17 Thomas）
    const paras = $$('p', box)
    const blanks = paras.some(p => p.textContent.includes('＿'))
    if (blanks) {
      const saved = store.get(K('fill' + bi), {})
      let k = 0
      paras.forEach(p => {
        const t = p.textContent.trim()
        if (/^（.*）$/.test(t)) {   // 「（貼上你的要求…）」變成可以打字的框，原句當提示字
          const ta = document.createElement('textarea'); ta.className = 'pl-area'; ta.placeholder = t; ta.dataset.k = 'area'; ta.value = saved.area || ''; ta.setAttribute('aria-label', t); ta.rows = 3
          p.replaceWith(ta); return
        }
        textNodes(p, /＿{2,}/, 'INPUT').forEach(n => {
          const frag = document.createDocumentFragment(), parts = n.nodeValue.split(/(＿{2,})/)
          parts.forEach(s => { if (/^＿{2,}$/.test(s)) { const i = document.createElement('input'); i.className = 'pl-blank'; i.placeholder = s; i.dataset.k = 'b' + k; i.value = saved['b' + k] || ''; i.setAttribute('aria-label', `填空 ${k + 1}`); k++; frag.append(i) } else frag.append(s) })
          n.replaceWith(frag)
        })
      })
      box.addEventListener('input', () => { const v = {}; $$('[data-k]', box).forEach(i => v[i.dataset.k] = i.value); store.set(K('fill' + bi), v) })
    }
    const textOf = () => [...box.children].filter(el => el.matches('p, textarea')).map(el => {
      if (el.tagName === 'TEXTAREA') return el.value.trim() || el.placeholder
      return [...el.childNodes].map(n => n.nodeType === 3 ? n.nodeValue : n.tagName === 'INPUT' ? (n.value.trim() || n.placeholder) : n.textContent).join('').trim()
    }).join('\n')
    const bar = document.createElement('div'); bar.className = 'pl-pbtns'
    bar.innerHTML = `<button type="button">複製</button><a href="#" target="_blank" rel="noopener" title="在新分頁打開 Claude，把這段放進輸入框">在 Claude 開啟 ↗</a>`
    bar.querySelector('button').onclick = e => copy(textOf(), e.currentTarget)
    bar.querySelector('a').onclick = e => { e.currentTarget.href = 'https://claude.ai/new?q=' + encodeURIComponent(textOf()) }
    box.append(bar)
  })
  // 「用 handout-quiz 出題」這種一句話：點一下就複製
  $$('.way .say, .compare .after .say', doc).forEach(s => { s.classList.add('pl-copyable'); s.title = '點一下複製'; s.tabIndex = 0; s.setAttribute('role', 'button'); const go = () => copy(s.textContent.trim()); s.onclick = go; s.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go() } } })

  // ── 步驟打勾：點數字圓圈 ──
  const done = new Set(store.get(K('chk'), []))
  $$('ol.steps', doc).forEach((ol, oi) => {
    const pg = ol.closest('.pdfpage').dataset.n
    $$(':scope > li', ol).forEach((li, i) => {
      const id = `${pg}-${oi}-${i}`, b = document.createElement('button')
      b.type = 'button'; b.className = 'pl-chk'; b.setAttribute('aria-label', '標記這一步做完了')
      const paint = () => { const on = done.has(id); li.classList.toggle('pl-done', on); b.setAttribute('aria-pressed', on); b.title = on ? '已完成（再按取消）' : '做完了就點一下' }
      b.onclick = () => { done.has(id) ? done.delete(id) : done.add(id); store.set(K('chk'), [...done]); paint() }
      li.prepend(b); paint()
    })
  })
  const firstSteps = $('#p5 ol.steps')
  if (firstSteps) firstSteps.insertAdjacentHTML('beforebegin', '<p class="pl-hint">做完一步，點左邊的數字打勾（只存在這台裝置）</p>')

  // ── 截圖放大 ──
  const shots = $$('figure img, .shot img', doc)   // .shot（截圖框）05 起（2026-11-15 加）
  const lb = document.createElement('div'); lb.className = 'pl-lb'; lb.hidden = true; lb.setAttribute('role', 'dialog'); lb.setAttribute('aria-label', '截圖放大')
  lb.innerHTML = '<figure><img alt=""><figcaption></figcaption></figure><button type="button" class="x" aria-label="關閉">×</button><button type="button" class="pv" aria-label="上一張">‹</button><button type="button" class="nx" aria-label="下一張">›</button>'
  body.append(lb)
  let li = 0, back = null
  const show = i => {
    li = (i + shots.length) % shots.length; const im = shots[li], fig = im.closest('figure'), cap = fig && fig.querySelector('figcaption')
    const tag = im.closest('.shot') && $('.lbl', im.closest('.shot'))   // 截圖框上 CSS 疊的「示意畫面」標籤，放大時寫進圖說，不會不見
    $('img', lb).src = im.currentSrc || im.src; $('img', lb).alt = im.alt; $('figcaption', lb).textContent = (cap ? cap.textContent : im.alt) + (tag ? `（${tag.textContent.trim()}）` : '')
  }
  const openLb = i => { back = document.activeElement; show(i); lb.hidden = false; $('.x', lb).focus() }
  const closeLb = () => { lb.hidden = true; back && back.focus() }
  shots.forEach((im, i) => { im.tabIndex = 0; im.setAttribute('role', 'button'); im.title = '點一下放大'; im.onclick = () => openLb(i); im.onkeydown = e => { if (e.key === 'Enter') openLb(i) } })
  $('.x', lb).onclick = closeLb; $('.pv', lb).onclick = () => show(li - 1); $('.nx', lb).onclick = () => show(li + 1)
  lb.onclick = e => { if (e.target === lb) closeLb() }
  addEventListener('keydown', e => { if (lb.hidden) return; if (e.key === 'Escape') closeLb(); if (e.key === 'ArrowLeft') show(li - 1); if (e.key === 'ArrowRight') show(li + 1) })

  // 捲到才觸發（只觸發一次）
  // 不用 IntersectionObserver：內文有 CSS zoom，Chrome 的 IntersectionObserver 在 zoom 底下常常不觸發；改成捲動時自己量
  const watch = []
  const seeCheck = () => { for (let i = watch.length - 1; i >= 0; i--) { const [el, fn, ratio] = watch[i], r = el.getBoundingClientRect(), vis = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0); if (r.height && vis >= Math.min(r.height, innerHeight) * ratio) { watch.splice(i, 1); fn() } } }
  let seeT; addEventListener('scroll', () => { clearTimeout(seeT); seeT = setTimeout(seeCheck, 30) }, { passive: true }); addEventListener('resize', seeCheck)
  const onSee = (el, fn, ratio = 0.45) => { watch.push([el, fn, ratio]); setTimeout(seeCheck, 0) }
  const playBtn = (label, onDark) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pl-play-btn' + (onDark ? ' on-dark' : ''); b.textContent = label; return b }

  // ── 第 2 頁：點講義，對到做出來的測驗；食譜多一行 ──
  $$('.flow3', doc).forEach(f => {
    const [inP, outP] = $$('.papers', f), card = $('.mini-card', f)
    if (!inP || !outP) return
    const ins = $$('.paper', inP), outs = $$('.paper', outP)
    const pick = i => { [ins, outs].forEach(g => g.forEach((p, k) => p.classList.toggle('pl-on', k === i))); [inP, outP].forEach(g => g.classList.toggle('pl-dim', i >= 0)); card && card.classList.toggle('pl-on', i >= 0) }
    ins.concat(outs).forEach((p, k) => { const i = k % ins.length; p.tabIndex = 0; p.setAttribute('role', 'button'); p.onmouseenter = p.onfocus = () => pick(i); p.onmouseleave = p.onblur = () => pick(-1); p.onclick = () => pick(i) })
    const hint = document.createElement('p'); hint.className = 'pl-hint'; hint.textContent = touch ? '點一份講義：換哪份講義，都用同一份食譜做' : '把滑鼠移到講義上：換哪份講義，都用同一份食譜做'
    f.before(hint)
    if (!reduce) onSee(f, async () => { for (let i = 0; i < ins.length; i++) { pick(i); await wait(650) } pick(-1) }, 0.6)
  })
  $$('.revise', doc).forEach(r => {
    if (reduce) return
    r.classList.add('pl-pre')
    const run = async () => { r.classList.add('pl-pre'); await wait(400); r.classList.remove('pl-pre'); r.classList.add('pl-flash'); await wait(900); r.classList.remove('pl-flash') }
    onSee(r, run, 0.6)
    const b = playBtn('↻ 再加一次'); b.style.marginTop = '2mm'; b.onclick = run; $('.revise-txt', r).append(b)
  })

  // ── 第 3 頁：名字／描述／做法／附件 對照；Claude 怎麼挑食譜 ──
  $$('.anatomy', doc).forEach(a => {
    const parts = $$('.part', a), labels = $$('.labels > div', a)
    const hl = i => { a.classList.toggle('pl-hl', i >= 0); parts.forEach((p, k) => p.classList.toggle('pl-on', k === i)); labels.forEach((l, k) => l.classList.toggle('pl-on', k === i)) }
    ;[parts, labels].forEach(g => g.forEach((el, i) => { el.tabIndex = 0; el.onmouseenter = el.onfocus = () => hl(i); el.onmouseleave = el.onblur = () => hl(-1); el.onclick = () => hl(i) }))
    const hint = document.createElement('p'); hint.className = 'pl-hint'; hint.textContent = touch ? '點一段說明，食譜會標出是哪一塊' : '把滑鼠移到右邊的說明，左邊的食譜會標出是哪一塊'
    a.before(hint)
  })
  $$('.flow4', doc).forEach(f => {
    const steps = $$(':scope > div:not(.ar)', f), shelf = f.nextElementSibling && f.nextElementSibling.classList.contains('shelf') ? f.nextElementSibling : null
    if (!shelf) return
    const cards = $$('.mini-card', shelf), target = cards.findIndex(c => c.classList.contains('on'))
    let running = false
    const play = async () => {
      if (running) return; running = true; b.disabled = true
      shelf.classList.add('pl-play'); cards.forEach(c => c.classList.remove('pl-scan', 'pl-pick'))
      const on = i => steps.forEach((s, k) => s.classList.toggle('pl-on', k === i))
      on(0); await wait(900)
      on(1); for (const c of cards) { c.classList.add('pl-scan'); await wait(520); c.classList.remove('pl-scan') }
      on(2); cards[target] && cards[target].classList.add('pl-pick'); await wait(1100)
      on(3); await wait(1200)
      on(-1); running = false; b.disabled = false
    }
    const b = playBtn('▶ 看 Claude 怎麼挑食譜'); f.before(b); b.onclick = play
    if (!reduce) onSee(f, play, 0.7)
  })

  // ── 打字效果（第 4 頁的「只要打」、第 7 頁的對話框） ──
  const typeInto = async (el, text, speed = 75) => {
    const cur = el.querySelector('.cur')
    el.classList.add('pl-typing')
    const tn = document.createTextNode(''); [...el.childNodes].forEach(n => { if (n !== cur) n.remove() })
    if (cur && cur.textContent === '/') { cur.before(tn) } else el.prepend(tn)
    for (let i = 1; i <= text.length; i++) { tn.nodeValue = text.slice(0, i); await wait(speed) }
  }
  // 第 7 頁示意圖：打一句 → 右邊打開測驗
  $$('.callflow', doc).forEach(cf => {
    const input = $('.input', cf), quiz = $('.cf-quiz', cf), bar = $('.cf-prog i', cf), opts = $$('.cf-o', cf)
    if (!input) return
    const full = [...input.childNodes].filter(n => !(n.classList && n.classList.contains('cur'))).map(n => n.textContent).join('')
    opts.forEach(o => { o.tabIndex = 0; o.setAttribute('role', 'button'); o.onclick = () => opts.forEach(x => x.classList.toggle('pl-on', x === o)) })
    const run = async () => {
      if (reduce) return
      b.disabled = true; cf.classList.add('pl-pre'); opts.forEach(x => x.classList.remove('pl-on')); if (bar) bar.style.width = '0'
      await typeInto(input, full); await wait(350)
      cf.classList.remove('pl-pre'); await wait(400); if (bar) bar.style.width = '10%'
      b.disabled = false
    }
    const b = playBtn('▶ 播放示意'); cf.before(b); b.onclick = run
    if (!reduce) { cf.classList.add('pl-pre'); onSee(cf, run, 0.6) }
  })
  // 第 7 頁「/」示意圖：打 /handout → 跳出清單
  $$('.mock', doc).filter(m => $('.menu', m) && $('.input', m) && !m.closest('.callflow')).forEach(m => {
    const input = $('.input', m), cur = $('.cur', input), rest = [...input.childNodes].filter(n => n !== cur).map(n => n.textContent).join('')
    const run = async () => {
      if (reduce) return
      m.classList.add('pl-pre'); [...input.childNodes].forEach(n => { if (n !== cur) n.remove() }); cur.textContent = ''
      await wait(300); cur.textContent = '/'; await wait(450); m.classList.remove('pl-pre'); await wait(250)
      const tn = document.createTextNode(''); input.append(tn)
      for (let i = 1; i <= rest.length; i++) { tn.nodeValue = rest.slice(0, i); await wait(90) }
    }
    const b = playBtn('▶ 播放示意'); m.before(b); b.onclick = run
    if (!reduce) { m.classList.add('pl-pre'); onSee(m, run, 0.7) }
  })
  $$('.compare .after .say', doc).forEach(s => { if (reduce) return; const t = s.textContent; onSee(s, async () => { s.textContent = ''; const c = document.createElement('span'); c.className = 'cur'; c.textContent = '｜'; s.append(c); await typeInto(s, t, 90); await wait(1200); c.remove() }, 0.8) })

  // ── 第 11 頁：鍵盤真的會亮 ──
  $$('.keys', doc).forEach(k => {
    const kbds = $$('kbd', k), pg = k.closest('.pdfpage')
    const hint = document.createElement('p'); hint.className = 'pl-hint'; hint.textContent = '在你的鍵盤上按按看：A、X、空白鍵、方向鍵、1'
    k.before(hint)
    const map = key => {
      key = key.length === 1 ? key.toUpperCase() : key
      return kbds.filter((kb, i) => {
        const t = kb.textContent.trim()
        if (t === key) return true
        if (t === '空白鍵' && key === ' ') return true
        if (t === '←' && key === 'ArrowLeft') return true
        if (t === '→' && key === 'ArrowRight') return true
        const nx = kbds[i + 1], pv = kbds[i - 1]   // A–D、1–4：中間的字也算
        if (nx && kb.nextSibling && kb.nextSibling.nodeValue === '–' && key.length === 1 && key >= t && key <= nx.textContent.trim()) return true
        if (pv && kb.previousSibling && kb.previousSibling.nodeValue === '–' && key.length === 1 && key >= pv.textContent.trim() && key <= t) return true
        return false
      })
    }
    const visible = () => { const r = k.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight }
    addEventListener('keydown', e => {
      if (!visible() || !lb.hidden || e.target.closest('input, textarea, [contenteditable]') || e.metaKey || e.ctrlKey || e.altKey) return
      const hit = map(e.key); if (!hit.length) return
      if (e.key === ' ' || e.key.startsWith('Arrow')) e.preventDefault()
      hit.forEach(kb => { kb.classList.add('pl-on'); setTimeout(() => kb.classList.remove('pl-on'), 220) })
    })
  })

  // ── 常見問題、卡住時：一題一題收起來，問題看得到，點了展開 ──
  $$('.faq', doc).forEach(f => {
    const items = $$(':scope > div', f)
    items.forEach(d => {
      const det = document.createElement('details'), sum = document.createElement('summary'), ans = document.createElement('div'); ans.className = 'pl-ans'
      const q = d.querySelector('h3') || d.querySelector('b')
      sum.textContent = q.textContent; q.remove()
      ;[...d.childNodes].forEach(n => ans.append(n))
      det.append(sum, ans); d.replaceWith(det); if (CALM >= 3) det.open = true   // 3 以上：常見問題直接攤開
    })
    const tools = document.createElement('div'); tools.className = 'pl-faqtools'
    tools.innerHTML = '<button type="button">全部展開</button><button type="button">全部收起</button>'
    const [o, c] = $$('button', tools); o.onclick = () => $$('details', f).forEach(d => d.open = true); c.onclick = () => $$('details', f).forEach(d => d.open = false)
    f.before(tools)
  })

  // ── 第 13 頁：想一件你常做的事，勾勾看 ──
  // 01 的標題是「適合」；05 起標題可能是「適合交辦」這種（2026-11-15 加），提示句照標題接
  $$('.fit', doc).filter(f => /^適合/.test((($('.yes h3', f) || {}).textContent || '').trim())).forEach(f => {
    const yesT = $('.yes h3', f).textContent.trim()
    f.classList.add('pl-check')
    const yes = $$('.yes li', f), no = $$('.no li', f), lead = f.closest('.pdfpage').querySelector('.lead .em')
    const all = yes.concat(no), saved = store.get(K('fit'), [])
    const paint = () => {
      const y = yes.filter(l => l.getAttribute('aria-checked') === 'true').length, n = no.filter(l => l.getAttribute('aria-checked') === 'true').length
      $('.yes', f).classList.toggle('pl-win', y === yes.length && !n); $('.no', f).classList.toggle('pl-win', n > 0)
      lead && lead.classList.toggle('pl-win', y === yes.length && !n)
      store.set(K('fit'), all.map(l => l.getAttribute('aria-checked') === 'true'))
    }
    all.forEach((l, i) => { l.setAttribute('role', 'checkbox'); l.setAttribute('aria-checked', !!saved[i]); l.tabIndex = 0
      const t = () => { l.setAttribute('aria-checked', l.getAttribute('aria-checked') !== 'true'); paint() }
      l.onclick = t; l.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); t() } } })
    const hint = document.createElement('p'); hint.className = 'pl-hint'
    hint.textContent = yesT === '適合' ? '想一件你常做的事，把符合的勾起來：左邊四項全中、右邊都沒中，就適合做成 Skill'
      : `想一件你最近要做的事，把符合的勾起來：左邊 ${yes.length} 項全中、右邊都沒中，就${yesT}`
    f.before(hint); paint()
  })

  // ── 05 起：驗收清單 ul.tick（方框清單）可以一項一項打勾，記住（2026-11-15 加） ──
  $$('ul.tick', doc).forEach((ul, ui) => {
    const items = $$(':scope > li', ul), saved = store.get(K('tick' + ui), [])
    ul.classList.add('pl-ticks')
    const paint = () => store.set(K('tick' + ui), items.map(l => l.getAttribute('aria-checked') === 'true'))
    items.forEach((l, i) => { l.setAttribute('role', 'checkbox'); l.setAttribute('aria-checked', !!saved[i]); l.tabIndex = 0; l.title = '核對完就點一下'
      const t = () => { l.setAttribute('aria-checked', l.getAttribute('aria-checked') !== 'true'); paint() }
      l.onclick = t; l.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); t() } } })
  })
  $$('.vgrid', doc).forEach(v => { if (!$('ul.tick', v)) return; const hint = document.createElement('p'); hint.className = 'pl-hint'; hint.textContent = '收到成品後，核對完一項就點一下打勾（只存在這台裝置）'; v.before(hint) })

  // ── 02 起的區塊（2026-11-15 加，PDF 沒有這些 class 的課不受影響） ──
  // 勾選題 .check .q：點一下打勾，記住
  $$('.check', doc).forEach((c, ci) => {
    const qs = $$(':scope > .q', c), saved = store.get(K('check' + ci), [])
    c.classList.add('pl-checkable')
    const paint = () => store.set(K('check' + ci), qs.map(q => q.getAttribute('aria-checked') === 'true'))
    qs.forEach((q, i) => { q.setAttribute('role', 'checkbox'); q.setAttribute('aria-checked', !!saved[i]); q.tabIndex = 0
      const t = () => { q.setAttribute('aria-checked', q.getAttribute('aria-checked') !== 'true'); paint() }
      q.onclick = t; q.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); t() } } })
  })
  // 練習作答表 .ws：空白格可以直接打字，記住
  $$('table.ws', doc).forEach((tb, ti) => {
    const cells = $$('td', tb).filter(td => !td.textContent.trim()), saved = store.get(K('ws' + ti), [])
    cells.forEach((td, i) => { td.contentEditable = 'true'; td.classList.add('pl-cell'); td.setAttribute('aria-label', '在這裡寫'); if (saved[i]) td.textContent = saved[i]
      td.oninput = () => store.set(K('ws' + ti), cells.map(x => x.textContent)) })
    const hint = document.createElement('p'); hint.className = 'pl-hint'; hint.textContent = '空白格可以直接打字，會記在這台裝置'
    tb.before(hint)
  })
  // 參考答案 .answer：先收起來，作答完再看
  $$('.answer', doc).forEach(a => {
    a.classList.add('pl-hidden-ans')
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pl-btn sm line pl-ansbtn'; b.textContent = '看參考答案'; b.setAttribute('aria-expanded', 'false')
    b.onclick = () => { const open = !a.classList.toggle('pl-hidden-ans'); b.textContent = open ? '收起參考答案' : '看參考答案'; b.setAttribute('aria-expanded', open) }
    a.before(b)
  })
  // 原始網址、官方說明：網址字變成可以點的連結（字不變）
  $$('.sk .src, .refs li', doc).forEach(el => {
    const tn = [...el.childNodes].find(n => n.nodeType === 3 && /(github\.com|support\.claude\.com)\//.test(n.nodeValue)); if (!tn) return
    const m = tn.nodeValue.match(/((?:github\.com|support\.claude\.com)\/\S+)/); if (!m) return
    const after = tn.splitText(tn.nodeValue.indexOf(m[1])); after.splitText(m[1].length)
    const a = document.createElement('a'); a.href = 'https://' + m[1]; a.target = '_blank'; a.rel = 'noopener'; a.textContent = m[1]; after.replaceWith(a)
  })

  // ── 完成本課（pd-done，跟首頁共用） ──
  const DONE = () => store.get('pd-done', [])
  const isDone = () => DONE().includes(SAVE)
  const setDone = on => { const was = isDone(); let d = DONE().filter(x => x !== SAVE); if (on) d.push(SAVE); store.set('pd-done', d); acctDone(on); paintDone(); if (on && !was) coinToast(`完成本課，得到 ${COINS_PER_LESSON} 代幣`) }   // 帳號（2026-11-28）：寫完 pd-done 之後告訴帳號（acctDone）。
  const acctDone = on => { try { const A = window.PD_ACCOUNT; if (A && A.lessonDone) A.lessonDone(SAVE, on) } catch (e) {} }   // 帳號（2026-11-28）：取消完成一定要經過 lessonDone(ID, false)，不然下次對帳會被補回來；完成時它也會馬上對一次。
  const acctSync = () => { try { const A = window.PD_ACCOUNT; if (A && A.syncNow) A.syncNow() } catch (e) {} }   // 帳號（2026-11-28）：得到代幣後馬上跟帳號對一次（不等結果）。
  // 完成一課得 10 代幣，可以回首頁佈置書桌（代幣是首頁照 pd-done 算的，這裡只是告訴你；數字要跟 crab/rooms/f4/decor/catalog.json 的 perLesson 一樣）
  const COINS_PER_LESSON = 10, COINS_QUIZ = 5, COINS_CHAPTER = 1     // 測驗全對 perQuiz、讀完一章 perChapter（2026-11-23），同樣要跟 catalog.json 一樣
  let coinTimer = 0
  // 填好一張代幣提示：測驗全對的那張放在過關那一列裡（paintQuizEnd），其他的浮在畫面上（coinToast）
  const coinBox = (t, title, sub) => {
    const UI = window.PD_ACCOUNT_UI, guest = !!(window.PD_ACCOUNT && window.PD_ACCOUNT.status === 'guest' && UI && UI.open)   // 帳號（2026-11-28）：沒登入的訪客（功能開著）才換成請他登入；關著、還沒載好、已登入都照舊。
    if (guest) sub = '登入就能把代幣存起來佈置書桌'   // 帳號（2026-11-28）：沒登入時第二行請他登入。
    t.classList.toggle('pl-coin-guest', guest)   // 帳號（2026-11-28）：沒登入的提示加記號，手機上第二行照樣顯示（pdf-lesson.css）。
    t.innerHTML = `<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7.2"/><circle cx="8" cy="8" r="4.6"/></svg><p><b>${title}</b><span>${sub}</span></p>${guest ? '<button type="button" class="pl-coin-go">登入</button>' : `<a href="${HOME_URL}">回首頁佈置</a>`}<button type="button" aria-label="關閉">×</button>`   // 帳號（2026-11-28）：沒登入時「回首頁佈置」換成「登入」鈕。
    $('button[aria-label]', t).onclick = () => t.classList.remove('on')   // 帳號（2026-11-28）：多了登入鈕，關閉鈕改用 aria-label 找。
    if (guest) $('.pl-coin-go', t).onclick = () => { if (UI.open('登入就能把上課賺的代幣存起來佈置書桌')) t.classList.remove('on') }   // 帳號（2026-11-28）：按登入開登入框，提示收起來。
  }
  // 浮著的那張放下面會不會蓋到測驗結果、阿糰的話、下一課的卡片（2026-12-26）：會就改放上面，捲動時也看
  const coinHits = t => { const a = t.getBoundingClientRect(), y = innerHeight - 22; return $$('.pl-quizend, .tuan-say, .next, .otherlesson', doc).some(e => { const b = e.getBoundingClientRect(); return b.height > 0 && b.left < a.right && b.right > a.left && b.top < y && b.bottom > y - t.offsetHeight }) }
  addEventListener('scroll', () => { const t = $('#pl-coin.on:not(.up)'); if (t && coinHits(t)) t.classList.add('up') }, { passive: true })
  function coinToast(title, sub = '代幣可以在首頁兌換擺飾，佈置你的書桌。', ms = 9000) {
    let t = $('#pl-coin'); if (!t) { t = document.createElement('div'); t.id = 'pl-coin'; t.className = 'pl-coin'; t.setAttribute('role', 'status'); body.appendChild(t) }
    coinBox(t, title, sub); t.classList.toggle('up', coinHits(t))
    setTimeout(() => t.classList.add('on'), 30)       // 不用 requestAnimationFrame：分頁在背景時它不會跑
    clearTimeout(coinTimer); coinTimer = setTimeout(() => t.classList.remove('on'), ms)
    t.onmouseenter = () => clearTimeout(coinTimer); t.onmouseleave = () => { coinTimer = setTimeout(() => t.classList.remove('on'), 4000) }
  }
  const paintDone = () => { const on = isDone(); body.classList.toggle('pl-finished', on); $$('[data-done]').forEach(b => { b.setAttribute('aria-pressed', on); b.textContent = on ? '已完成本課（再按取消）' : '完成本課' }); paintQuizEnd(); foe && foe.paint(); window.PD_PROGRESS && placeAt(PD_PROGRESS) }   // 完成本課也會插旗，測驗下面那句話要跟著換

  // 第 15 頁：做到這三件
  const passH = $$('h1, h2', doc).find(h => /做到這.*件/.test(h.textContent))   // 01：h2＋ul；02：h1＋.three（2026-11-15 加）
  const passUl = passH && passH.nextElementSibling && passH.nextElementSibling.matches('ul, .three') ? passH.nextElementSibling : null
  if (passUl) {
    passUl.classList.add('pl-pass')
    const items = passUl.matches('ul') ? $$('li', passUl) : $$(':scope > div', passUl), saved = store.get(K('pass'), [])
    const box = document.createElement('div'); box.className = 'pl-donebox'
    box.innerHTML = '<span class="msg"></span><button type="button" class="pl-btn sm line" data-done>完成本課</button>'
    passUl.after(box)
    const paint = () => { const n = items.filter(l => l.getAttribute('aria-checked') === 'true').length; box.classList.toggle('all', n === items.length); $('.msg', box).textContent = n === items.length ? '三件都做到了，可以標記完成。' : `勾起你已經做到的（${n} / ${items.length}）`; store.set(K('pass'), items.map(l => l.getAttribute('aria-checked') === 'true')) }
    items.forEach((l, i) => { l.setAttribute('role', 'checkbox'); l.setAttribute('aria-checked', !!saved[i]); l.tabIndex = 0
      const t = () => { l.setAttribute('aria-checked', l.getAttribute('aria-checked') !== 'true'); paint(); if (items.every(x => x.getAttribute('aria-checked') === 'true') && !isDone()) setDone(true) }
      l.onclick = t; l.onkeydown = e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); t() } } })
    paint()
  }
  // 課後測驗全對（沒按「直接看答案」）：記在 pd-quiz = { 課號: 1 }，首頁照它發代幣（2026-11-23）。每個 .quiz 答完時寫 data-ok，全部都是 1 才算
  let prize = 0   // 這一次才拿到的代幣，寫在過關那一列裡
  const quizOk = (q, ok, fresh) => {
    q.dataset.ok = ok ? '1' : '0'
    if (M.draft || !$$('.quiz', doc).every(x => x.dataset.ok === '1')) return
    const z = store.get('pd-quiz', {}) || {}; if (z[SAVE]) return
    z[SAVE] = 1; store.set('pd-quiz', z); acctSync(); if (fresh) prize = COINS_QUIZ   // 寫在過關那一列（paintQuizEnd），小怪倒下才一起出現。 帳號（2026-11-28）：記下測驗全對後馬上跟帳號對一次（acctSync）。
  }
  // 一頁有好幾個 .quiz 就一題存一格，不然重整後每題都會被填成最後點的那個（2026-12-20）；只有一個的照舊鍵，以前答過的還在
  const quizKey = q => { const all = $$('.quiz', doc); return all.length > 1 ? K('quiz-' + (all.indexOf(q) + 1)) : K('quiz') }
  // 學習地圖連到「課號.html#quiz」：測驗的標題（第一題往上最近的 h1、h2；沒有就是第一題）加上 id，要在最後面照網址翻頁之前加好（2026-12-26）
  const quizzes = $$('.quiz', doc)
  let quizHead = quizzes[0]; while (quizHead && !quizHead.matches('h1, h2')) quizHead = quizHead.previousElementSibling
  quizHead = quizHead || quizzes[0]; if (quizHead) quizHead.id = 'quiz'
  // 表格放進自己的框（2026-12-26）：手機放不下時在框裡左右滑，不把整頁撐寬。滑得動的時候上面寫一句、右邊淡出去（pdf-chapter.css）
  $$('.pz-table', doc).forEach(tb => {
    const box = document.createElement('div'), slide = document.createElement('div'); box.className = 'pl-swipe'; slide.className = 'in'; tb.before(box); slide.append(tb); box.append(slide)
    const look = () => { const more = slide.scrollWidth - slide.clientWidth; box.classList.toggle('can', more > 2); box.classList.toggle('end', slide.scrollLeft > more - 4); if (more > 2) slide.tabIndex = 0; else slide.removeAttribute('tabindex') }
    slide.addEventListener('scroll', look, { passive: true }); if (window.ResizeObserver) new ResizeObserver(look).observe(slide)
  })
  // 測驗下面那一列：全部答對 → 過關了、回地圖看看；還沒 → 一句話講差在哪，有答錯或看了答案再加「再試一次」「回地圖」（2026-12-26）
  const asks = quizzes.flatMap(q => $$('ol', q))   // 一個 ol 是一題；data-got 記結果：ok 對、no 錯、peek 直接看答案
  // 選項打散（2026-12-26）：課文檔裡的答案全是 B 或 C，一路按 B 就過關。順序用課號＋第幾題算出來，每次打開、再試一次、列印都一樣
  // 作答紀錄存的還是課文檔裡的第幾個（was），以前答對的才不會變成答錯
  const rnd = s => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return () => { h = h + 0x6D2B79F5 | 0; let x = Math.imul(h ^ h >>> 15, h | 1); x ^= x + Math.imul(x ^ x >>> 7, x | 61); return ((x ^ x >>> 14) >>> 0) / 4294967296 } }
  const mix = (a, r) => { for (let i = a.length - 1; i > 0; i--) { const k = Math.floor(r() * (i + 1)); [a[i], a[k]] = [a[k], a[i]] } return a }
  const ABC = i => String.fromCharCode(65 + i), texts = el => { const w = document.createTreeWalker(el, 4), a = []; while (w.nextNode()) if (w.currentNode.nodeValue.trim()) a.push(w.currentNode); return a }
  const SALT = 's96', decks = {}   // SALT：試出來的，現在 31 題的答案 A～D 是 7／8／8／8。decks：正確答案放第幾格，像發牌，同一課發完一輪才會重複
  asks.forEach((ol, n) => {
    const q = ol.closest('.quiz'), ans = $('.ans', q), lis = [...ol.children], N = lis.length, k = $$('ol', q).indexOf(ol) + 1
    lis.forEach((l, i) => { l.was = i })
    // 選項自己寫了 A、B、C（4-E4 第 1 題，課文教的三型就叫 A、B、C，說明也寫「是 C 型」）：順序不動，只拿掉重複的字母
    const own = i => new RegExp('^\\s*' + ABC(i) + '[\\s.．、]+')
    if (lis.filter((l, i) => own(i).test(l.textContent)).length > 1) { lis.forEach((l, i) => { const x = texts(l)[0]; x.nodeValue = x.nodeValue.replace(own(i), '') }); return }
    // 答案那行的字母：「答案：B」「答案 B：」，或一張卡好幾題的「答案：1 B　2 B」。認不得就不打散
    const one = /(答案\s*[：:]?\s*)([A-Z])/, many = new RegExp('(^|\\D)(' + k + '\\s*)([A-Z])'), x = ans && texts(ans).find(x => one.test(x.nodeValue) || many.test(x.nodeValue)); if (!x) return
    const single = one.test(x.nodeValue), right = (single ? x.nodeValue.match(one)[2] : x.nodeValue.match(many)[3]).charCodeAt(0) - 65
    // 選項或說明提到別的選項（以上皆是、A 和 B、選 C 的話）：也不動
    const talks = lis.some(l => /以上|上述|前[兩二三]個|[A-D]\s*[和跟與、]\s*[A-D]/.test(l.textContent)) || single && /(^|[^A-Za-z])[A-D]([^A-Za-z]|$)/.test(ans.textContent.replace(one, ''))
    if (!lis[right] || talks) return
    if (!decks[N] || !decks[N].length) decks[N] = mix([...Array(N).keys()], rnd(SALT + ID + n))
    const at = decks[N].pop(), order = mix(lis.filter((_, i) => i !== right), rnd(ID + '#' + n)); order.splice(at, 0, lis[right]); ol.append(...order)
    x.nodeValue = single ? x.nodeValue.replace(one, (_, a) => a + ABC(at)) : x.nodeValue.replace(many, (_, a, b) => a + b + ABC(at))
  })
  const mark = (ol, i, right) => { ol.dataset.got = i === right ? 'ok' : i < 0 ? 'peek' : 'no' }
  const quizEnd = document.createElement('div'); quizEnd.className = 'pl-quizend'; quizEnd.setAttribute('role', 'status')
  if (quizzes.length) quizzes[quizzes.length - 1].after(quizEnd)
  let quizSaid = ''
  // 最後一題答完：結果那一列不在畫面裡，就捲到剛好整列看得到；本來就看得到就不動
  const showEnd = () => {
    const r = quizEnd.getBoundingClientRect(), bar = Math.max(0, ...['.pl-strip', '.pl-run'].map(s => $(s)).filter(b => b && b.offsetHeight).map(b => b.getBoundingClientRect().bottom))
    const under = r.bottom - (innerHeight - 24), room = r.top - bar - 12, by = under > 0 ? Math.min(under, room) : room < 0 ? room : 0
    if (Math.abs(by) > 1) scrollBy({ top: by, behavior: reduce ? 'instant' : 'smooth' })
  }
  const paintQuizEnd = (fresh, hold) => {   // hold：先排好位置、不現出來（最後一擊還在演）
    const n = k => asks.filter(ol => ol.dataset.got === k).length, no = n('no'), peek = n('peek'), left = asks.length - n('ok') - no - peek
    const pass = !M.draft && quizzes.every(q => q.dataset.ok === '1'), miss = no + peek > 0
    const why = [no && `錯 ${no} 題`, peek && `有 ${peek} 題看了答案`, left && left < asks.length && `還有 ${left} 題沒答`].filter(Boolean)
    const G = window.PD_PROGRESS, me = G && G.lesson(ID), had = me && G.now().beat.includes(me.id)   // 之前就過關了；程度評估自己勾「會」的不算（規則在 mindmap/progress.js，下面載入）：旗子不會因為這次答錯不見
    if (pass) rematch = false
    if (!hold) { passed = pass || !!had; paintProg() }
    const flag = pass || (had && !rematch && !why.length), spot = foe && (flag || (had && !rematch) || !left) ? '<span class="pl-spot"><i class="pl-sp st"></i></span>' : ''   // 這一列的石台：過關插旗；全部答完還沒過關，小怪站在這裡等你再來
    const html = flag ? `${spot}<div class="tx"><span>這一課過關了，地圖上插了旗。</span>${toMap('回地圖看看', 'pl-btn sm')}</div>`
      : !why.length ? '' : `${spot}<div class="tx"><span>${why.join('，')}${had ? '。這一課之前過關了，旗子還在。' : why.length > 1 ? '。全對才過關。' : '，全對才過關。'}</span>${miss ? `<div><button type="button" class="pl-btn sm">再試一次</button>${toMap('回地圖', 'pl-btn sm line')}</div>` : ''}</div>`
    if (html !== quizSaid) {
      quizSaid = html; quizEnd.dataset.s = flag ? 'pass' : miss ? 'miss' : ''; quizEnd.innerHTML = html
      if (miss && !pass) $('button', quizEnd).onclick = () => { rematch = true; quizzes.forEach(q => store.del(quizKey(q))); quizReset(); foe && foe.enter(); quizHead.tabIndex = -1; quizHead.focus({ preventScroll: true }); FL.showEl(quizHead, { quick: true }) }
    }
    if (prize && pass && !$('.pl-coin', quizEnd)) {   // 代幣寫在這一列下面，不浮在上面，才不會蓋到回地圖、阿糰的話、下一課
      const row = document.createElement('div'), c = document.createElement('div'); row.className = 'coin'; c.className = 'pl-coin in on'; row.append(c); quizEnd.append(row)
      coinBox(c, `測驗全對，得到 ${prize} 代幣`, '回首頁時，螃蟹會把代幣交給你。')
    }
    quizEnd.classList.toggle('hold', !!hold); if (hold) return
    if (pass && fresh) showEnd()
    cheer.forEach(([n, was]) => { n.nodeValue = pass ? '全部打中，漂亮。' : had && !miss ? '過關了，放心往下走。' : was })
  }
  // 測驗後面阿糰說「答錯沒關係」的那句：過關了就換一句（現在只有 1-1 有，照字找，之後別課加了也會換）
  const cheer = quizzes.length ? $$('.tuan-say .note', doc).filter(n => /答錯/.test(n.textContent) && quizzes[quizzes.length - 1].compareDocumentPosition(n) & 4).map(n => [...n.childNodes].filter(c => c.nodeType === 3 && c.nodeValue.trim()).pop()).filter(Boolean).map(c => [c, c.nodeValue]) : []

  // ── 打怪（2026-12-26）：地圖上守著這一課的那隻小怪，站在正在答的那一題。選對，一顆星飛過去打中牠、少一顆心；選錯，牠跳開、得意一下；全對才倒下，換成插旗的石台 ──
  // 每一題右上角先留好一格石台（.pl-spot），小怪在格子之間跳，走了也不會動到版面。圖走到測驗那一章才載；載不到就把格子整組收起來，測驗照常能用。
  // 樣式在 pdf-chapter.css「打怪」；圖、格數、版本都跟地圖用同一份
  const SEAL = { ok: '打中', no: '沒打中', peek: '沒出手' }
  const HEART = '<svg viewBox="0 0 20 19"><path class="a" d="M10 17.6C4 13 1.2 9.7 1.2 6 1.2 3.2 3.3 1.2 5.7 1.2 7.5 1.2 9.2 2.3 10 4 10.8 2.3 12.5 1.2 14.3 1.2 16.7 1.2 18.8 3.2 18.8 6 18.8 9.7 16 13 10 17.600Z"/><path class="b" d="M4.2 6.300C4.2 4.8 5.1 3.9 6.3 3.8"/></svg>'
  const STAR = '<svg viewBox="0 0 24 24"><path d="M12 1.8 15 8.5 22.2 9.3 16.8 14.2 18.3 21.3 12 17.7 5.7 21.3 7.2 14.2 1.8 9.3 9 8.500Z"/></svg>'
  const BOOM = '<svg viewBox="-50 -50 100 100"><path d="' + Array.from({ length: 22 }, (_, i) => { const r = i % 2 ? 25 : 46 - (i % 4) * 4, a = i / 22 * Math.PI * 2; return (i ? 'L' : 'M') + (r * Math.sin(a)).toFixed(1) + ' ' + (-r * Math.cos(a)).toFixed(1) }).join('') + 'Z"/></svg>'
  let rematch = false   // 過關以後又按「再試一次」：小怪回來再打一場，地圖上的旗子還在
  const foe = M.draft || !asks.length ? null : (() => {
    const DIR = '../crab/rooms/f4/map/', N = asks.length
    const mk = (cls, html = '') => { const x = document.createElement('span'); x.className = cls; x.innerHTML = html; return x }
    const spots = asks.map(ol => {
      const s = mk('pl-spot', '<i class="pl-sp st"></i>'), p = ol.previousElementSibling; (p && p.matches('p') ? p : ol).before(s)
      const up = s.previousElementSibling; if (up) { s.classList.add('mid'); up.classList.add('pl-gap') }   // 一張卡裡有好幾題（4-5）：第二題起，站在跟上一題中間空出來的地方
      return s
    })
    doc.classList.add('pl-foes')   // 先把位置留好，圖到了才不會推到字
    const mon = mk('pl-foe', `<span class="bd"><i class="pl-sp idle"></i><i class="pl-sp down"></i></span><span class="hp">${HEART.repeat(N)}</span>`); mon.setAttribute('aria-hidden', 'true')
    const bd = $('.bd', mon), down = $('.down', mon), hpBox = $('.hp', mon), hearts = $$('svg', hpBox)
    let asked = false, ready = false, alive = false, turn = 0, ending = null, anims = []
    const hits = () => asks.filter(ol => ol.dataset.got === 'ok').length
    const home = () => { const i = asks.findIndex(ol => !ol.dataset.got); return i >= 0 ? spots[i] : $('.pl-spot', quizEnd) }   // 牠該站哪：還沒答的第一題；都答了就到下面那一列
    const hp = n => hearts.forEach((h, i) => h.classList.toggle('off', i >= n))
    const play = (el, frames, opt) => { const a = el.animate(frames, opt); anims.push(a); return a.finished.catch(() => {}) }
    // 停下正在演的，直接當作演完
    const stop = () => { turn++; anims.splice(0).forEach(a => a.cancel()); $$('.pl-star, .pl-boom', doc).forEach(x => x.remove()); mon.classList.remove('hurt'); mon.style.opacity = ''; const f = ending; ending = null; f && f() }
    const seal = (i, hot) => {
      const g = asks[i].dataset.got, s = spots[i]; let b = $('.pl-seal', s)
      if (!g) { b && b.remove(); return } if (b && b.dataset.g === g) return
      if (!b) s.append(b = mk('pl-seal')); b.dataset.g = g; b.textContent = SEAL[g]
      if (hot) play(b, [{ opacity: 0, scale: 1.9 }, { opacity: 1, scale: .92, offset: .7 }, { opacity: 1, scale: 1 }], { duration: 260, easing: 'ease-in' })
    }
    // 照現在的作答紀錄擺好，不演。過關的（以前過的也算）沒有小怪，下面那一列是插旗的石台
    const paint = hot => {
      if (!ready) return
      stop(); alive = !passed || rematch; asks.forEach((_, i) => seal(i))
      const end = $('.pl-spot', quizEnd), at = alive && home(); if (end) end.classList.toggle('done', !alive)
      if (at) { at.append(mon); hp(N - hits()) } else mon.remove()
      if (hot && !alive && end && !reduce) play($('.st', end), [{ opacity: 0, scale: .3 }, { opacity: 1, scale: 1.14, offset: .6 }, { opacity: 1, scale: 1 }], { duration: 460, easing: 'ease-out' })
    }
    const land = () => play(bd, [{ scale: '1.16 .8' }, { scale: '.95 1.07', offset: .5 }, { scale: '1 1' }], { duration: 260, easing: 'ease-out' })
    // 登場、再試一次：從上面掉到第一題的石台上
    const enter = async () => { if (!ready || !alive || reduce) return; const t = ++turn; play(hpBox, [{ opacity: 0 }, { opacity: 0, offset: .6 }, { opacity: 1 }], { duration: 640 }); await play(mon, [{ opacity: 0, translate: '0 -70%' }, { opacity: 1, offset: .35 }, { opacity: 1, translate: '0 0' }], { duration: 380, easing: 'cubic-bezier(.5,0,.9,.6)' }); if (t === turn) land() }
    // 跳到下一個石台。內文有 CSS zoom，量到的距離要除回來
    const hop = async () => {
      const a = mon.parentNode, b = home(); if (!b || a === b) return
      const p = a.getBoundingClientRect(), q = b.getBoundingClientRect(), k = q.width / b.offsetWidth || 1, dx = (p.left - q.left) / k, dy = (p.top - q.top) / k, up = Math.max(b.offsetWidth * .7, dy < 0 ? -dy * .45 : 0), t = turn   // 往下跳得遠，要先往上多蹦一點才像跳
      const ms = Math.min(760, 420 + Math.hypot(dx, dy) * .35), path = Array.from({ length: 13 }, (_, i) => { const x = i / 12; return { translate: `${(dx * (1 - x)).toFixed(1)}px ${(dy * (1 - x) - up * 4 * x * (1 - x)).toFixed(1)}px` } })
      b.append(mon); play(hpBox, [{ opacity: 0 }, { opacity: 0, offset: .85 }, { opacity: 1 }], { duration: ms + 120 })
      await play(mon, path, { duration: ms, easing: 'cubic-bezier(.4,.1,.6,1)' }); if (t === turn) await land()
    }
    // 答了一題。end：演完才做的事（全對：倒下以後插旗、講代幣；答完還沒過關：捲到結果那一列）
    const act = async (ol, end) => {
      stop(); ending = end
      const i = asks.indexOf(ol), got = ol.dataset.got, t = turn, off = () => t !== turn
      asks.forEach((_, k) => k !== i && seal(k)); hp(N - hits() + (got === 'ok' ? 1 : 0))   // 連點很快時，上一顆星還沒飛到就被打斷，心在這裡補扣
      if (reduce) { stop(); paint(); return }   // 減少動態：不演，直接換成結果
      if (got !== 'peek' && mon.parentNode !== spots[i]) spots[i].append(mon)   // 先答了後面的題：牠直接過去那一題
      if (got === 'peek') await play(bd, [{ rotate: '0deg' }, { rotate: '-5deg' }, { rotate: '5deg' }, { rotate: '0deg' }], { duration: 300 })
      else {
        const hit = got === 'ok', here = spots[i], star = mk('pl-star', STAR), li = $(hit ? '.pl-right' : '.pl-wrong', ol).getBoundingClientRect(), b = bd.getBoundingClientRect(), k = here.getBoundingClientRect().width / here.offsetWidth || 1
        const dx = (li.left + Math.min(li.width * .45, 200) - b.left - b.width / 2) / k, dy = (li.top + li.height / 2 - b.top - b.height / 2) / k, c = here.offsetWidth
        here.append(star)
        const fly = play(star, [{ translate: `${dx}px ${dy}px`, scale: .7, rotate: '0deg' }, { translate: hit ? '0 0' : `0 ${c * .2}px`, scale: 1.1, rotate: '300deg' }], { duration: 280, easing: 'cubic-bezier(.4,0,.9,.7)', fill: 'forwards' })
        if (hit) {
          await fly; if (off()) return
          star.remove(); const boom = mk('pl-boom', BOOM); here.append(boom); mon.classList.add('hurt')
          play(boom, [{ opacity: 1, scale: .35 }, { opacity: 1, scale: 1.1, offset: .45 }, { opacity: 0, scale: 1.25 }], { duration: 420, easing: 'ease-out', fill: 'forwards' })
          const h = hearts[N - hits()]; if (h) play(h, [{ scale: 1 }, { scale: 1.7, offset: .35 }, { scale: .8, offset: .7 }, { scale: 1 }], { duration: 420 }); hp(N - hits())
          await play(bd, [{ translate: '0 0', filter: 'brightness(2.6) saturate(.4)' }, { translate: '9% -4%', rotate: '7deg', filter: 'brightness(1)', offset: .16 }, { translate: '-7% 0', rotate: '-5deg', filter: 'brightness(2.2) saturate(.5)', offset: .34 }, { translate: '5% 0', rotate: '3deg', filter: 'brightness(1)', offset: .52 }, { translate: '-3% 0', offset: .72 }, { translate: '0 0', filter: 'brightness(1)' }], { duration: 480 })
          if (off()) return
          if (hits() === N) {
            await play(down, [{ backgroundPosition: '0 0' }, { backgroundPosition: '100% 0' }], { duration: 680, easing: 'steps(8, jump-none)', fill: 'forwards' }); if (off()) return
            mon.remove(); alive = false; seal(i, true); const f = ending; ending = null; f && f(); return
          }
          mon.classList.remove('hurt')
        } else {
          play(bd, [{ translate: '0 0', scale: '1 1' }, { translate: '0 0', scale: '1.14 .82', offset: .16 }, { translate: '0 -40%', scale: '.93 1.1', rotate: '-7deg', offset: .4 }, { translate: '0 0', scale: '1.12 .86', rotate: '0deg', offset: .6 }, { translate: '0 -15%', scale: '1 1.03', rotate: '6deg', offset: .76 }, { translate: '0 0', scale: '1 1', rotate: '0deg' }], { duration: 860, easing: 'ease-in-out' })
          await fly; if (off()) return
          await play(star, [{ translate: `0 ${c * .2}px`, opacity: 1, scale: 1.1, rotate: '300deg' }, { translate: `${c * .16}px ${c * .3}px`, opacity: 0, scale: .5, rotate: '520deg' }], { duration: 300, easing: 'ease-out', fill: 'forwards' }); if (off()) return
          star.remove(); await wait(300)
        }
      }
      if (off()) return
      seal(i, true); const f = ending; ending = null; f && f(); hop()
    }
    // 走到測驗那一章、課表也載好了，才載圖
    const quit = () => { ready = alive = false; mon.remove(); doc.classList.remove('pl-foes') }
    const start = () => {
      if (asked || !window.PD_PROGRESS || !FL || !FL.visible(quizzes[0])) return
      asked = true; const kind = PD_PROGRESS.foe(ID); if (!kind) return quit()
      const s = document.createElement('script'); s.src = '../crab/rooms/f4/map/game/art.js?v=05798059'; s.onerror = quit
      s.onload = () => {
        const A = window.ART, vars = { '--p-st': 'node-on', '--p-fl': 'node-done', '--p-mi': kind + '-idle', '--p-md': kind + '-down' }
        Promise.all(Object.entries(vars).map(([k, n]) => new Promise((yes, no) => {
          const a = A && A.sprites[n], im = new Image(); if (!a) return no(); im.onload = yes; im.onerror = no
          im.src = new URL(`${DIR}img/${a.img}?v=${A.v}`, document.baseURI).href; doc.style.setProperty(k, `url("${im.src}")`); doc.style.setProperty(k + 'n', a.n)
        }))).then(() => { ready = true; doc.classList.add('pl-foes-on'); paint(); if (alive && !asks.some(ol => ol.dataset.got)) { mon.style.opacity = 0; onSee(quizzes[0], () => { mon.style.opacity = ''; enter() }, 0.2) } }, quit)
      }
      document.head.append(s)
    }
    return { start, quit, paint, act, enter, get alive() { return ready && alive } }
  })()
  // 答完一題：存好、記好了才叫這支。小怪在場就先演，全對的話等牠倒下才講過關
  const answered = (ol, fresh) => {
    const all = quizzes.every(q => q.dataset.ok === '1'), show = fresh && foe && foe.alive
    const last = fresh && !all && asks.every(o => o.dataset.got)   // 全部答完、還沒過關：小怪演完，要跳去結果那一列的時候一起捲過去
    const end = () => { paintQuizEnd(fresh); foe && (all || !show) && foe.paint(all && fresh); prize = 0 }
    if (!show) { end(); last && showEnd(); return }
    if (all) { paintQuizEnd(false, true); quizSaid = '' } else end()   // 最後一擊：過關那一列先排好位置、藏著，倒下才現出來，版面只動一次
    foe.act(ol, all ? end : last ? showEnd : null)
  }
  // 全部題目回到可以作答的樣子，不動 pd-quiz（過關了就是過關了）。不重建選項：裡面可能有名詞小卡的鈕
  const quizUndo = []
  const quizReset = () => {
    quizzes.forEach(q => { q.classList.remove('pl-answered'); delete q.dataset.ok; $$('ol', q).forEach(ol => { ol.classList.remove('pl-qdone'); delete ol.dataset.got }); $$('ol > li', q).forEach(o => { o.classList.remove('pl-right', 'pl-wrong'); if (o.getAttribute('role') === 'button') o.tabIndex = 0 }) })
    quizUndo.forEach(f => f()); paintQuizEnd(); foe && foe.paint()
  }
  // 登出，或別的分頁按了再試一次：紀錄清掉了，這一頁也要回到沒作答的樣子，下一個人才不會接著上一個人的答案過關
  addEventListener('storage', e => { if ((e.key === null || e.key.startsWith('pd-quiz-')) && !quizzes.some(q => store.has(quizKey(q)))) quizReset() })
  // 選項用鍵盤也能選：Enter、空白鍵。選項裡面有名詞小卡的鈕，焦點在那顆鈕上按的不算（以前會變成作答）
  const byKey = (e, o, go) => { if (e.target === o && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); go() } }
  // 考考你（多題，答案寫「答案：1 B　2 B　3 B」，02 起）：每題各自點選項，全部答完或按「直接看答案」才顯示答案那行
  function multiQuiz(q, ans) {
    const ols = $$(':scope > ol', q), pairs = ans ? [...ans.textContent.matchAll(/(\d+)\s*([A-Z])/g)] : []
    if (!ols.length || pairs.length !== ols.length) return
    const right = pairs.map(x => x[2].charCodeAt(0) - 65), saved = store.get(quizKey(q), [])
    const picked = Array.isArray(saved) ? saved.slice() : []
    let restoring = true
    const pick = (qi, i) => {
      const ol = ols[qi], opts = $$(':scope > li', ol); ol.classList.add('pl-qdone'); mark(ol, i, right[qi]); picked[qi] = i < 0 ? i : opts[i].was
      opts.forEach((o, k) => { o.classList.toggle('pl-right', k === right[qi]); o.classList.toggle('pl-wrong', k === i && i !== right[qi]); o.removeAttribute('tabindex') })
      store.set(quizKey(q), picked)
      if (ols.every(o => o.classList.contains('pl-qdone'))) { q.classList.add('pl-answered'); btn.remove(); quizOk(q, ols.every(o => o.dataset.got === 'ok'), !restoring) }
      answered(ol, !restoring)
    }
    ols.forEach((ol, qi) => $$(':scope > li', ol).forEach((o, i) => { o.tabIndex = 0; o.setAttribute('role', 'button')
      const go = () => { if (!ol.classList.contains('pl-qdone')) pick(qi, i) }
      o.onclick = go; o.onkeydown = e => byKey(e, o, go) }))
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pl-quizbtn'; btn.textContent = '直接看答案'
    btn.onclick = () => ols.forEach((ol, qi) => { if (!ol.classList.contains('pl-qdone')) pick(qi, -1) }); ans.before(btn)
    quizUndo.push(() => { picked.length = 0; ans.before(btn) })
    picked.forEach((v, qi) => { if (ols[qi] && Number.isInteger(v) && v >= -1 && v < $$(':scope > li', ols[qi]).length) pick(qi, v < 0 ? v : $$(':scope > li', ols[qi]).findIndex(o => o.was === v)) })
    restoring = false
  }
  // 考考你：點選項才看答案
  $$('.quiz', doc).forEach(q => {
    const opts = $$('ol > li', q), ans = $('.ans', q)
    const m = ans && ans.textContent.match(/答案\s*[：:]?\s*([A-Z])/)   // 「答案：B」「答案 B：」都認得；7-1、12-3 是後一種，以前點不動（2026-12-20）
    if (!m) { multiQuiz(q, ans); return }
    const right = m[1].charCodeAt(0) - 65
    const pick = i => {
      q.classList.add('pl-answered'); mark(opts[0].parentElement, i, right)
      opts.forEach((o, k) => { o.classList.toggle('pl-right', k === right); o.classList.toggle('pl-wrong', k === i && i !== right); o.removeAttribute('tabindex') })
      btn.remove(); store.set(quizKey(q), i < 0 ? i : opts[i].was); quizOk(q, i === right, !restoring1); answered(opts[0].parentElement, !restoring1)
    }
    opts.forEach((o, i) => { o.tabIndex = 0; o.setAttribute('role', 'button'); const go = () => { if (!q.classList.contains('pl-answered')) pick(i) }; o.onclick = go; o.onkeydown = e => byKey(e, o, go) })
    const btn = document.createElement('button'); btn.type = 'button'; btn.className = 'pl-quizbtn'; btn.textContent = '直接看答案'
    btn.onclick = () => pick(-1); ans.before(btn); quizUndo.push(() => ans.before(btn))
    let restoring1 = true; const s = store.get(quizKey(q), null); if (s !== null && s >= -1 && s < opts.length) pick(s < 0 ? s : opts.findIndex(o => o.was === s)); restoring1 = false
  })
  // ── 下一課卡（2026-12-26）：課名、上線了沒、連到哪，都照全站共用的資料（mindmap/map-data.js、progress.js），不照 PDF 上寫的；載不到就維持原樣 ──
  // 網頁上換的放在 .pl-nxw 裡；PDF 原本的課名留著，只在螢幕上收起來，列印照舊（pdf-chapter.css）
  const nx = $('.next', doc), nxBox = nx || document.createElement('div'), nxTop = document.createElement('div'), nxGo = document.createElement('div')
  if (!nx) nxBox.className = 'next pl-nxw'   // PDF 沒有這張卡的課，在測驗那一列下面補一張
  nxTop.className = 'pl-nxw'; nxGo.className = 'pl-nxw pl-nxgo'
  // 原本那張卡講的是哪一課：標題開頭的課號；沒寫就看說明裡的課號；再沒有就是同主題的下一堂必修
  const nxNo = nx && (($('.t', nx) || nx).textContent.match(/^\s*(\d+-E?\d+)/) || ($('p', nx) || nx).textContent.match(/(\d+-E?\d+)/) || [])[1]
  const nextOf = G => {
    const me = G.lesson(ID); if (!nx || !me) return null
    const said = nxNo && G.lesson(nxNo); if (said) return said
    const must = window.MAP.regions.flatMap(r => r.topics).find(t => t.id === me.topic).lessons.filter(l => !l.side), i = must.findIndex(l => l.id === me.id)
    return i >= 0 && must[i + 1] ? G.lesson(must[i + 1].id) : null
  }
  const goLink = l => `<a href="${esc(l.id)}.html" aria-label="去上課：${esc(l.title)}">去上課</a>`
  const paintNext = () => {
    const G = window.PD_PROGRESS, on = G && G.route().some(r => r.id === ID) && G.routeLeft().some(r => r.id !== ID)   // 在主線上、路還沒走完：跟地圖說同一課
    const l = G && ((!on && nextOf(G)) || G.after(ID)); if (!l) { if (!nx) nxBox.remove(); return }
    const first = l.live ? null : G.after(ID)   // 還沒上線：下面加一行現在可以先上的
    nxTop.innerHTML = `<div class="k">下一課${l.live ? '' : '・即將推出'}</div><div class="t">${esc(l.title)}</div>`
    nxGo.innerHTML = l.live ? goLink(l) : first ? `現在可以先上：<a href="${esc(first.id)}.html">${esc(first.name)}</a>` : ''
    nxBox.classList.add('pl-nx'); nxBox.classList.toggle('pl-nxelse', on && l !== nextOf(G)); nxBox.classList.toggle('pl-nxlive', l.live); nxBox.prepend(nxTop); nxBox.append(nxGo)
    if (!nx) quizEnd.after(nxBox)
  }
  // 「另一堂課」卡：from_pdf.py 產生時那一課還沒上線，才會是 div、寫「即將推出」。現在上線了就寫地圖上的課名、整張能點
  const paintOther = () => $$('div.otherlesson:not(.pl-nxlive)', doc).forEach(box => {
    const G = window.PD_PROGRESS, tag = $('.ol-tag', box), l = G && tag && G.lesson((tag.textContent.match(/\d+-E?\d+/) || [])[0]); if (!l || !l.live) return
    box.classList.add('pl-nxlive'); box.removeAttribute('aria-disabled')
    tag.insertAdjacentHTML('afterend', `<b class="pl-nxw ol-name">${esc(l.title)}</b>`); box.insertAdjacentHTML('beforeend', `<div class="pl-nxw pl-nxgo">${goLink(l)}</div>`)
  })
  // ── 先修（2026-12-27）：封面「給誰看」的下面寫這一課要先會什麼。哪幾課寫在 上線/先修.json，會了沒看 progress.js；沒有先修、資料載不到就不出現 ──
  // 課名用冒號前面那段，不用地圖上的短名：「三種用法」離開地圖就看不出在講什麼
  const needBox = document.createElement('aside'); needBox.className = 'pl-need'; needBox.setAttribute('aria-label', '先修')
  const paintNeed = () => {
    const G = window.PD_PROGRESS, at = pages[0] && ($('.who', pages[0]) || $('.tagline', pages[0]) || $('h1', pages[0])); if (!G || !at) return
    const w = G.ways(ID), one = l => { const t = esc(l.title.split('：')[0]); return `〈${l.live ? `<a href="${esc(l.id)}.html" title="${esc(l.title)}">${t}</a>` : t}〉` + (l.done ? '<i class="ok">會了</i>' : l.live ? '' : '<i>準備中</i>') }
    const row = (list, word, k) => list.length ? `<p class="${k}"><b>${word}</b><span>${list.map(one).join('、')}</span></p>` : ''
    needBox.innerHTML = row(w.need, '需要先修', 'pl-must') + row(w.hint, '建議先修', 'pl-may')
    needBox.classList.toggle('pl-lack', w.need.some(l => l.live && !l.done))   // 有現在就能去上、還沒會的「需要先修」：整塊鋪黃底
    if (!needBox.innerHTML) needBox.remove(); else if (!needBox.isConnected) at.after(needBox)
  }
  const withMap = () => { placeAt(window.PD_PROGRESS); paintNeed(); paintNext(); paintOther(); paintQuizEnd(); if (foe) { foe.start(); foe.paint() } }
  const need = (f, then) => { const s = document.createElement('script'); s.src = f; s.onload = then; s.onerror = () => { placeAt(null); foe && foe.quit() }; document.head.append(s) }   // 載不到：頁首寫「學習地圖」，小怪不出現
  need('../mindmap/map-data.js?v=3d55e5a0', () => need('../mindmap/progress.js?v=0d428136', withMap))
  addEventListener('pageshow', e => { if (e.persisted) withMap() }); addEventListener('storage', withMap)   // 從下一課按上一頁回來、別的分頁過了一課：重算一次

  // 最後一頁：完成、下載
  const lastPg = pages[pages.length - 1], cta = $('.end-cta', lastPg)
  if (cta) {
    const fin = document.createElement('div'); fin.className = 'pl-fin'
    fin.innerHTML = `<button type="button" class="pl-btn" data-done>完成本課</button><a class="pl-btn line" href="${esc(M.pdf)}" download="${esc(M.pdfName)}">下載這課 PDF</a>${M.gift ? `<a class="pl-btn line" href="${esc(M.gift)}" download="${esc(M.giftName)}">下載 ${esc(M.giftName)}</a>` : ''}<span class="note-done">已記在這台裝置，學習地圖會同步顯示。</span>`
    cta.before(fin)
  } else {   // 02 起：最後一頁沒有 .end-cta，就放在最後一頁的最後（這段重點之前）
    const fin = document.createElement('div'); fin.className = 'pl-fin'
    fin.innerHTML = `<button type="button" class="pl-btn" data-done>完成本課</button><a class="pl-btn line" href="${esc(M.pdf)}" download="${esc(M.pdfName)}">下載這課 PDF</a>${M.gift ? `<a class="pl-btn line" href="${esc(M.gift)}" download="${esc(M.giftName)}">下載 ${esc(M.giftName)}</a>` : ''}<span class="note-done">已記在這台裝置，學習地圖會同步顯示。</span>`
    const key = $('.pl-key', lastPg); key ? key.before(fin) : lastPg.append(fin)
  }
  $$('[data-done]').forEach(b => b.onclick = () => setDone(!isDone()))
  // 送的東西（zip）：「要上傳的是 zip 檔」那格放下載鈕（from_pdf.py --gift，05 起）
  // 講送的 Skill 的那一頁（有 .okno 的頁）開頭：第一個清單後面放一個大的下載鈕＋不要解壓的提醒（Thomas 2026-11-29）
  if (M.gift) $$('.okno').forEach(box => { const pg = box.closest('section.pdfpage') || box.parentElement; if (!pg || $('.pl-giftbar', pg)) return; const at = $('ul', pg) || $('.lead', pg); if (!at) return; const bar = document.createElement('div'); bar.className = 'pl-giftbar'; bar.innerHTML = `<a class="pl-btn pl-gift" href="${esc(M.gift)}" download="${esc(M.giftName)}" type="application/zip">下載 ${esc(M.giftName)}</a><span>下載下來就是 zip 檔，直接上傳，不要解壓縮。Safari 若自動解成資料夾：在資料夾上按右鍵 →「壓縮」，變回 zip 再上傳。</span>`; at.after(bar) })
  if (M.gift) $$('.okno .ok').forEach(ok => { if ($('.pl-gift', ok)) return; const a = document.createElement('a'); a.className = 'pl-btn pl-gift'; a.href = M.gift; a.download = M.giftName; a.textContent = '下載 ' + M.giftName; ok.append(a) })
  paintDone()
  addEventListener('storage', e => { if (e.key === 'pd-done' && window.PD_ACCOUNT && window.PD_ACCOUNT.status !== 'off') paintDone() })   // 帳號（2026-11-28）：登入後帳號把別台完成的課補進 pd-done，按鈕跟著改，免得按下去變成取消。

  // 進場：每頁的大區塊捲到才淡入
  if (!reduce) {
    const els = $$('.pdfpage:not(.cover) > :is(.flow3, .revise, .anatomy, .flow4, .shelf, .compare, .three, .cards, .callflow, .warnbox, .steps3, .ab, .fit, .ex, .end-cta, .next, figure, .row, .roles, .shot-row, .card3, .vgrid, .files5)', doc)
    els.forEach(el => { if (el.getBoundingClientRect().top > innerHeight) { el.classList.add('pl-reveal'); onSee(el, () => el.classList.add('pl-in'), 0.08) } })
  }

  // ── 名詞小卡：正文第一次出現的名詞加點線底線（不碰提示詞、示意圖、標題） ──
  if (window.GLOSSARY) {
    const names = []
    GLOSSARY.forEach(t => {
      const base = t.term.replace(/[（(].*?[）)]\s*$/, '').trim(), inner = (t.term.match(/[（(](.*?)[）)]\s*$/) || [])[1]
      ;[base, ...(inner && /[A-Za-z]/.test(inner) && inner.length >= 3 ? [inner] : []), ...(t.alias || [])].forEach(n => { if (n && n.length >= 2) names.push([n, t]) })
    })
    names.sort((x, y) => y[0].length - x[0].length)
    const byName = new Map(); names.forEach(([n, t]) => { if (!byName.has(n)) byName.set(n, t) })
    const src = [...byName.keys()].map(n => { const e = n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); return /[A-Za-z]/.test(n) ? `(?<![A-Za-z-])${e}(?![A-Za-z-])` : e }).join('|')
    const re = new RegExp(src, 'g'), has = new RegExp(src), used = new Set()
    textNodes(doc, has, 'A,BUTTON,SUMMARY,H1,H2,KBD,.prompt,.mock,.path,.cover,.pl-chhead,.pl-key,figure,.mini-card,.paper,.say,.part,.refs,.pl-hint,.pl-resume,.toc').forEach(n => {
      const s = n.nodeValue, frag = document.createDocumentFragment(); let lastI = 0
      s.replace(re, (m, i) => {
        const t = byName.get(m); if (!t || used.has(t.term)) return m
        used.add(t.term); frag.append(s.slice(lastI, i))
        const b = document.createElement('button'); b.type = 'button'; b.className = 'gl'; b.textContent = m; b.dataset.term = t.term; b.setAttribute('aria-haspopup', 'dialog')
        frag.append(b); lastI = i + m.length; return m
      })
      if (!lastI) return; frag.append(s.slice(lastI)); n.replaceWith(frag)
    })
    const byTerm = new Map(GLOSSARY.map(t => [t.term, t]))
    const pop = document.createElement('div'); pop.className = 'glpop'; pop.setAttribute('role', 'dialog'); pop.hidden = true; body.append(pop)
    let anchor = null
    const closePop = () => { pop.hidden = true; anchor && anchor.setAttribute('aria-expanded', 'false'); anchor = null }
    const openPop = b => {
      const t = byTerm.get(b.dataset.term)
      pop.innerHTML = `<p class="t"><b>${esc(t.term)}</b><span class="en">${esc(t.en || '')}</span></p><p>${esc(t.plain)}</p><p class="go"><a href="glossary.html#${encodeURIComponent(t.term)}">AI 名詞辭典</a></p><button type="button" class="x" aria-label="關閉">×</button>`
      pop.hidden = false; anchor = b; b.setAttribute('aria-expanded', 'true')
      const r = b.getBoundingClientRect(), w = Math.min(340, innerWidth - 24)
      pop.style.width = w + 'px'; pop.style.left = Math.max(12, Math.min(r.left, innerWidth - w - 12)) + scrollX + 'px'; pop.style.top = r.bottom + 8 + scrollY + 'px'
      $('.x', pop).onclick = closePop
    }
    $$('.gl', doc).forEach(b => b.onclick = e => { e.stopPropagation(); anchor === b ? closePop() : openPop(b) })
    document.addEventListener('click', e => { if (!pop.hidden && !pop.contains(e.target)) closePop() })
    addEventListener('keydown', e => { if (e.key === 'Escape') closePop() })
  }

  // 讀完一章（讀到章末的翻頁列）：記在 pd-chapters = { 課號: [第幾章, …] }，首頁照它發代幣（2026-11-23）
  addEventListener('pl-chapter-read', e => {
    if (M.draft) return
    const c = store.get('pd-chapters', {}) || {}, a = Array.isArray(c[SAVE]) ? c[SAVE] : []; if (a.includes(e.detail.i)) return
    a.push(e.detail.i); c[SAVE] = a; store.set('pd-chapters', c); acctSync()   // 帳號（2026-11-28）：記下讀完一章後馬上跟帳號對一次。
    coinToast(`讀完第 ${e.detail.i + 1} 章，得到 ${COINS_CHAPTER} 代幣`, '回首頁時，螃蟹會把代幣交給你。', 3200)
  })
  // ══ 一章一翻（2026-11-16 試做）══
  FL = window.PLCHAPTER.build({ doc, pages, CH, esc, $, $$, reduce, label, after: () => { placeTicks(); scan(); window.dispatchEvent(new Event('scroll')); foe && foe.start() } })
  // 目錄、索引、封面目錄的 #ch-xx／#pN 連結（在內文外面的）也交給翻頁
  document.addEventListener('click', e => { const a = e.target.closest('a[href^="#p"], a[href^="#ch-"]'); if (!a || doc.contains(a)) return; const t = $(a.getAttribute('href')); if (t) { e.preventDefault(); FL.showEl(t); history.replaceState(null, '', a.getAttribute('href')) } }, true)
  addEventListener('hashchange', () => { const t = location.hash && $(location.hash); t && FL.showEl(t) })
  const t0 = location.hash && $(location.hash)
  FL.show(t0 ? FL.idxOf(t0) : 0, { quick: true, noScroll: true })
  if (t0) {
    setTimeout(() => FL.showEl(t0, { quick: true }), 60)
    // 圖片和字型晚到會把版面往下推：還沒動過就再對準一次（2026-12-26）
    let moved = false; ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(e => addEventListener(e, () => { moved = true }, { once: true, passive: true, capture: true }))
    const again = () => { if (!moved) FL.showEl(t0, { quick: true }) }
    addEventListener('load', again); document.fonts && document.fonts.ready.then(again)
  }
  document.fonts && document.fonts.ready.then(() => { placeTicks(); scan() })
})()

/* 學習時間（2026-11-22，首頁的分享圖和之後的上線日誌會讀）：只在課程頁計時。
   頁面看得到、而且 2 分鐘內有動過（捲動、點、打字）才算；每 15 秒記一次。
   localStorage['pd-time'] = { total: 秒, days: { 'YYYY-MM-DD': 秒 }, lessons: { 存檔名: 秒 } }。這段在 pdf-chapter.js 和 pdf-lesson.js 各有一份，要一起改。 */
;(() => {
  const M = window.PDFLESSON; if (!M || !M.id || M.draft) return
  const KEY = 'pd-time', STEP = 15, IDLE = 120000
  let last = Date.now()
  // 哪幾天有來（首頁的上線日誌和連續天數會讀）：pd-visits = { 'YYYY-MM-DD': 1 }，打開課程頁就算
  try { const v = JSON.parse(localStorage.getItem('pd-visits') || '{}') || {}, d = new Date(); v[`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`] = 1; localStorage.setItem('pd-visits', JSON.stringify(v)) } catch (e) { /* private mode */ }
  ;['scroll', 'pointerdown', 'keydown', 'pointermove', 'wheel', 'touchstart'].forEach(e => addEventListener(e, () => { last = Date.now() }, { passive: true, capture: true }))
  setInterval(() => {
    if (document.hidden || Date.now() - last > IDLE) return
    try {
      const t = JSON.parse(localStorage.getItem(KEY) || '{}') || {}, d = new Date()
      const day = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      t.total = (+t.total || 0) + STEP; t.days = t.days || {}; t.days[day] = (+t.days[day] || 0) + STEP
      t.lessons = t.lessons || {}; const n = M.key || M.id; t.lessons[n] = (+t.lessons[n] || 0) + STEP
      localStorage.setItem(KEY, JSON.stringify(t))
    } catch (e) { /* private mode */ }
  }, STEP * 1000)
})()

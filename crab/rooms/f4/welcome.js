/* 歡迎選單（2026-12-21 Thomas）：還沒有起點的人一進站，背景變暗，一句話說這是什麼網站，加三個選項：
   「直接上第一堂」（最大張）、「60 秒測程度」（開程度評估）和「直接看學習地圖」。選過或關掉後這台瀏覽器不再出現（localStorage 'paradigm.f4.welcomed'）。
   已有起點（做過評估、上過課）的人不會看到。網址帶 #（#map、#words…）或 ?nowelcome 也不出現；?welcome 強制出現（檢查用）。
   放在 app.js 後面載入（要用 window.F4）。樣式在 welcome.css。 */
(() => {
  const F4 = window.F4; if (!F4) return;
  const Q = new URLSearchParams(location.search), KEY = 'paradigm.f4.welcomed';
  const store = !Q.has('fresh') || Q.has('keep');
  let seen = false; try { seen = store && !!localStorage.getItem(KEY); } catch (e) { /* private mode */ }
  const n = F4.nextStep().kind;
  if (!Q.has('welcome') && (Q.has('nowelcome') || seen || location.hash.length > 1 || document.documentElement.dataset.mapdeep || (n !== 'task' && n !== 'pick'))) return;

  const box = document.createElement('div'); box.className = 'wel'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-labelledby', 'wel-h');
  const NOTE = `<svg class="wel-art" viewBox="0 0 320 132" aria-hidden="true" fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g stroke="#3A2E5C" stroke-width="2.2">
        <path d="M34 34 l17 -1 l1 17 l-18 1 z"/><path d="M34 66 l17 -1 l1 17 l-18 1 z"/><path d="M34 98 l17 -1 l1 17 l-18 1 z"/>
        <path class="s1" pathLength="1" d="M66 43 q14 -9 26 0 t26 0 t26 0 t26 0 t24 0" opacity=".55"/>
        <path class="s2" pathLength="1" d="M66 75 q14 -9 26 0 t26 0 t26 0 t22 0" opacity=".55"/>
        <path class="s3" pathLength="1" d="M66 107 q14 -9 26 0 t26 0 t26 0 t26 0 t26 0 t16 0" opacity=".55"/>
      </g>
      <g stroke="#FF6B57" stroke-width="3.4">
        <path class="s1" pathLength="1" d="M37 42 l6 7 l14 -19"/><path class="s2" pathLength="1" d="M37 74 l6 7 l14 -19"/><path class="s3" pathLength="1" d="M37 106 l6 7 l14 -19"/>
      </g>
      <g class="pop"><circle cx="272" cy="62" r="29" stroke="#FF6B57" stroke-width="2.2" stroke-dasharray="3 5"/><circle cx="272" cy="62" r="23" stroke="#FF6B57" stroke-width="1.6"/>
        <text x="272" y="60" text-anchor="middle" font-size="19" fill="#FF6B57" stroke="none">60</text><text x="272" y="76" text-anchor="middle" font-size="10.5" letter-spacing="2" fill="#FF6B57" stroke="none">秒</text></g>
    </svg>`;
  const MAP = '<img class="wel-art wel-isles" src="map/face-s.webp?v=2c7201c0" alt="" width="624" height="456" decoding="async">';   // 海上的七塊地，src/face-shot.mjs 從新地圖拍的
  // 2026-12-25 阿ㄚ：新訪客不知道要做什麼 → 先講這是什麼網站，再給三個選擇，最大的一張是直接上第一堂
  const L1 = F4.byId['1-1'] || F4.LESSONS[0], href1 = F4.lessonHref(L1);
  const FIRST = href1 ? `<a class="wel-opt wel-first" href="${href1}" data-go="lesson"><span class="wel-body"><img class="wel-pic" src="../../../lessons/media/1-1/img/tuan_cover.svg?v=1913000d" alt="" width="300" height="200"><span class="wel-txt"><span class="wel-tag">第一次來</span><b>直接上第一堂</b><span class="d">${L1.id === '1-1' ? '註冊、鎖好帳號、派出第一個任務。免費版就能做。' : L1.title}</span><i class="wel-go">開始：${window.PD_PROGRESS.lesson(L1.id).name}</i></span></span></a>` : '';
  const BROWSE = `<button type="button" class="wel-opt wel-map" data-go="map"><span class="wel-body">${MAP}<span class="wel-txt"><span class="wel-tag">想自己逛</span><b>直接看學習地圖</b><span class="d">從新手村出發，<br>一站一站學會。</span><i class="wel-go">攤開地圖</i></span></span></button>`;
  box.innerHTML = `<div class="wel-in">
    <p class="wel-k">PARADIGM</p>
    <h2 id="wel-h"><span>不會寫程式，</span><span>也能讓 AI 幫你做事</span></h2>
    <p class="wel-sub"><span>給學生和上班族的免費中文 AI 課，</span><span>每一課都動手做一件事。</span></p>
    <div class="wel-opts${FIRST ? '' : ' is-two'}">
      ${FIRST}
      <button type="button" class="wel-opt wel-note" data-go="pick"><span class="wel-body">${NOTE}<span class="wel-txt"><span class="wel-tag">不知道從哪開始</span><b>60 秒測程度</b><span class="d">答約 9 題，<br class="wel-br">幫你排學習路線。</span><i class="wel-go">開始測</i></span></span></button>
      ${BROWSE}
    </div>
    <button type="button" class="wel-skip" data-go="">${document.documentElement.dataset.view === 'simple' ? '先看看首頁' : '先看看書桌'}</button>
  </div>`;
  F4.holdDesk('welcome');                                               // 書桌被蓋住了，先不載；選「先看看書桌」才載
  document.body.appendChild(box);
  const back = document.activeElement;
  const remember = () => { try { if (store) localStorage.setItem(KEY, String(Date.now())); } catch (e) { /* private mode */ } };
  function done(go) {
    remember();
    document.removeEventListener('keydown', key, true);
    box.classList.remove('is-on'); setTimeout(() => box.remove(), 440);
    if (go === 'pick') F4.openPick(); else if (go === 'map') (F4.onMap || F4.openMap)(); else if (back && back.focus) back.focus({ preventScroll: true });
    if (go !== 'pick') F4.freeDesk('welcome');                         // 看地圖：map-scroll.js 自己接著擋，收起地圖才載
  }
  addEventListener('pageshow', (e) => { if (e.persisted && !box.isConnected) F4.freeDesk('welcome'); });   // 去測驗又按上一頁回來
  function key(e) {
    if (e.key === 'Escape') { e.stopPropagation(); done(''); return; }
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll('button, a[href]')], first = f[0], last = f[f.length - 1];
    if (!box.contains(document.activeElement)) { e.preventDefault(); first.focus(); }
    else if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }
  box.addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (!b) return; if (b.dataset.go === 'lesson') remember(); else done(b.dataset.go); });   // 去課程頁的是一般連結，畫面留著直接換頁
  document.addEventListener('keydown', key, true);
  requestAnimationFrame(() => requestAnimationFrame(() => { box.classList.add('is-on'); box.querySelector('.wel-opt').focus({ preventScroll: true }); }));
})();

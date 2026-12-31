/* Shared by the two pages that frame the learning map (map-scroll.js on the home page, ../map.html):
   - MapChrome.progress(): what this browser has learned (home page: from F4; elsewhere: from the same storage keys)
   - MapChrome.mount(host, frame, opts): the small controls that float over the framed map: a close/back button and 已上線課程
     (opens/closes the list of lessons that have a page) at the bottom left, and a 下一步 chip. Styles: map-int.css, map-scroll.css.
     It also keeps the map up to date: progress goes in (map:progress), a flag planted in the map comes out (map:won → pd-won).
   - MapChrome.fit(el, lead, name, gap): writes lead + gap + name on one line, the name cut short when it does not fit
   - 返回鍵：在地圖裡每進一層（一條路、一張卡片或清單）就在瀏覽記錄疊一格，history.state.mapAt 記著在哪，例：['T4','+']。
     按返回退一層，重新整理留在同一條路；整張關掉要退 1 + deep 格。
   Needs ../../../roadmap8.js (LESSON_PAGES), mindmap/map-data.js and mindmap/progress.js on the page.
   2026-12-26 地圖改成遊戲式：進度多帶 won（插了旗的主題），也告訴地圖這些鈕佔掉哪裡（hud），地圖會把東西排開。 */
window.MapChrome = (() => {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LINKS = !/[?&]maplinks=0/.test(location.search);   // lesson names in the panel become links when the lesson has a page (LESSON_PAGES); ?maplinks=0 turns it off
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };
  const plain = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});

  // 主題成果的旗子 pd-won = {"L001": 插旗的時間}：記那個主題的一堂課的代號，不記主題編號，主題換了編號旗子也跟著走。瀏覽器不給存時只記在這一頁
  let wonHere = null;
  const flags = () => wonHere || plain(read('pd-won'));
  function plant(topic, on) {
    const codes = window.PD_PROGRESS.codes(topic), w = { ...flags() }, had = codes.filter((c) => w[c]), change = !on ? had : had.length ? [] : codes.slice(0, 1);
    change.forEach((c) => { if (on) w[c] = Date.now(); else delete w[c]; });
    try { localStorage.setItem('pd-won', JSON.stringify(w)); wonHere = null; } catch (e) { wonHere = w; }
    try { const A = window.PD_ACCOUNT; if (A && A.topicWon) change.forEach((c) => A.topicWon(c, on)); } catch (e) { /* 沒登入、連不上：下次對帳再送 */ }
  }

  // 哪些過關了、下一課是哪一課：mindmap/progress.js（首頁也用同一份）
  function progress() {
    const P = window.PD_PROGRESS, n = P.now(), open = P.open(), l = P.lesson(n.next), first = P.routeLeft()[0] || open[0] || {}, pages = {};
    if (LINKS) open.forEach(({ id }) => { pages[id] = new URL(window.LESSON_PAGES[id], window.MAP_PAGES_BASE || location.href).href; });
    return { done: n.pass, beat: n.beat, won: P.won(flags()), next: n.next, kind: n.kind, show: l || first, topic: (l || first).topic || 'T1', openCount: open.length, pages, route: P.route().map((x) => x.code), stops: P.stops(), mine: P.own() };   // show：那顆鈕上寫的課，還沒開始的人是他那份路線的第一課
  }

  // o: {closeLabel, onClose, acct: 這一頁右上角有浮著的帳號鈕（map.html）, on: 地圖現在開著嗎（首頁的捲軸會收起來）}
  // 一行放不下的課名切在「、」「與」「：」這種自然的地方，不用刪節號，都放不下就只寫 lead。地圖上的鈕、首頁和簡潔版的「下一步」（app.js）都用這一支
  const words = window.Intl && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null;
  function fit(el, lead, name, gap) {
    const cut = []; let i = 0; for (const w of words ? [...words.segment(name)].map((q) => q.segment) : name.split(/(?=[、，：；（(／])/)) { if (i && /^([、，：；（(／].*|與|和|及)$/.test(w)) cut.unshift(name.slice(0, i).trim()); i += w.length; }
    el.textContent = lead; const line = el.clientHeight;
    for (const s of [name, ...cut, '']) { el.textContent = s ? lead + gap + s : lead; if (el.scrollWidth <= el.clientWidth && el.clientHeight <= line) break; }
  }

  function mount(host, frame, o) {
    const bar = document.createElement('div'); bar.className = 'mc';
    bar.innerHTML = `<button type="button" class="mc-x">${esc(o.closeLabel)}</button><button type="button" class="mc-live" aria-pressed="false" hidden></button><button type="button" class="mc-prog" hidden></button>`;
    host.appendChild(bar);
    const x = bar.querySelector('.mc-x'), chip = bar.querySelector('.mc-prog'), live = bar.querySelector('.mc-live');
    const post = (m) => { try { frame.contentWindow.postMessage(m, location.origin); } catch (e) { /* not loaded yet */ } };
    let p = null, key = null, on = false, sent = '';
    // 這些鈕蓋住地圖的哪裡（地圖自己的座標：左、上、右、下）
    // 量排版的位置（offsetLeft），不量畫面上的位置：捲軸攤開時整張在移動縮放，量畫面會量錯，攤開完島就會跳一下
    const spot = (n) => { let l = 0, t = 0; for (let e = n; e && e !== host; e = e.offsetParent) { l += e.offsetLeft; t += e.offsetTop; } return [l, t]; };
    const box = (list) => { const [fl, ft] = spot(frame), q = list.filter((n) => n && n.offsetWidth > 1).map((n) => { const [l, t] = spot(n); return [l - fl, t - ft, l - fl + n.offsetWidth, t - ft + n.offsetHeight]; }); return q.length ? [0, 1, 2, 3].map((k) => (k < 2 ? Math.min : Math.max)(...q.map((r) => r[k]))) : null; };
    // 右下角那顆過一課就換字：照最長的字告訴地圖，大地圖的島才不會跟著搬
    const pen = document.createElement('canvas').getContext('2d');
    function room() {
      const q = box([chip]), b = chip.querySelector('b'); if (!q || !b || innerWidth < 768) return q; const s = getComputedStyle(chip), P = window.PD_PROGRESS, all = P.open(); pen.font = getComputedStyle(b).font;
      const w = Math.min(parseFloat(s.maxWidth) || 1e4, Math.max(...all.map((l, i) => pen.measureText(`${i ? '下一步' : '從這裡開始'}：${l.name}`).width)) + parseFloat(s.paddingLeft) + parseFloat(s.paddingRight) + 6), more = Math.max(0, w - (q[2] - q[0]));
      if (innerWidth > 1100) q[0] -= more; else q[2] = Math.min(frame.offsetWidth - 14, q[2] + more); return q.map(Math.round);
    }
    const hud = () => (frame.offsetWidth < 50 ? null : { base: box([x, live]), prog: room(), acct: o.acct ? box([document.querySelector('.pd-acct--float')]) : null });
    // 地圖打開清單或卡片時，被壓到的鈕先收起來
    let over = null; const tuck = () => [x, live, chip].forEach((n) => { const q = over && box([n]); n.classList.toggle('under', !!q && q[0] < over[2] && q[2] > over[0] && q[1] < over[3] && q[3] > over[1]); });

    // 返回鍵。pos＝地圖說它在哪；moving＝自己叫瀏覽器退的，退完再對一次
    const inMap = o.on || (() => true), stack = () => (history.state && history.state.mapAt) || [], way = (a) => (a[0] !== '+' && a[0]) || null; let pos = null, moving = false;
    const deep = () => (moving && pos ? pos : stack()).length;
    function tidy() {
      if (!pos || moving || !inMap()) return; const a = stack(), put = (how, v) => history[how]({ ...history.state, mapAt: v }, '');
      if (a.length > pos.length) { moving = true; history.go(pos.length - a.length); return; }
      if (!history.state || !history.state.mapAt || a.join() !== pos.slice(0, a.length).join()) put('replaceState', pos.slice(0, a.length)); for (let i = a.length + 1; i <= pos.length; i++) put('pushState', pos.slice(0, i));
    }
    addEventListener('popstate', () => {
      if (moving || !inMap()) { moving = false; tidy(); return; } if (!pos) return;
      const a = stack(), was = pos; if (way(a) !== way(was)) { pos = null; post({ t: 'map:to', topic: way(a) }); } else if (was.length > a.length) post({ t: 'map:shut' }); else tidy();
    });

    let kept = null, loose = false;   // kept：收起來時沿用上次量到的；loose：藏著的時候切不準，出現再切一次
    function sync() {
      on = true; p = progress();
      const { title: full, name } = p.kind === 'done' ? {} : p.show, lead = p.kind === 'lesson' ? '下一步' : '從這裡開始', tail = full ? `${lead}：${name}` : '能上的課都過了';
      chip.innerHTML = `<b>${esc(tail)}</b>`;   // 上完幾課寫在地圖左上角的路線進度，這裡不再寫一個分母不一樣的
      chip.setAttribute('aria-label', `${full ? `${lead}：${full}` : tail}。在地圖上走過去`);
      chip.title = full ? `${lead}：${full}` : ''; chip.hidden = false; if (full) { const b = chip.querySelector('b'); fit(b, lead, name, '：'); loose = !b.clientWidth; }
      live.innerHTML = `已上線課程<b>${p.openCount}</b>`; live.hidden = !p.openCount || !LINKS;
      const h = hud() || kept; kept = h; sent = JSON.stringify(h);
      post({ t: 'map:progress', done: p.done, beat: p.beat, won: p.won, next: p.next, route: p.route, stops: p.stops, mine: p.mine, pages: p.pages, hud: h, at: inMap() ? way(stack()) : null }); tidy();
    }
    const again = () => { if (on) sync(); }, moved = () => { tuck(); const h = on && hud(); if (h && (loose || JSON.stringify(h) !== sent)) sync(); };
    if (window.ResizeObserver) new ResizeObserver(moved).observe(bar);   // 按鈕一排進畫面（捲軸剛要攤開）就量好、告訴地圖
    x.addEventListener('click', () => o.onClose());
    live.addEventListener('click', () => post({ t: live.getAttribute('aria-pressed') === 'true' ? 'map:shut' : 'map:live' }));
    chip.addEventListener('click', () => post({ t: 'map:focus', topic: p ? p.topic : 'T1' }));
    addEventListener('message', (e) => {
      if (e.origin !== location.origin || e.source !== frame.contentWindow || !e.data) return;
      if (e.data.t === 'map:panel') { key = e.data.key || null; live.setAttribute('aria-pressed', String(key === 'p:live')); bar.classList.toggle('has-panel', !!key); bar.classList.toggle('in-land', !!e.data.at); over = e.data.box || null; tuck(); pos = [e.data.at, over && '+'].filter(Boolean); tidy(); }   // the button stays pressed while the list is open, also when the list is closed inside the map
      else if (e.data.t === 'map:off') live.focus({ preventScroll: true });
      else if (e.data.t === 'map:wood') { bar.classList.add('wood'); for (const k of ['off', 'on', 'ui']) bar.style.setProperty('--plank-' + k, `url(${e.data[k]})`); }   // 跟地圖裡的「課程清單」同一塊木牌
      else if (e.data.t === 'map:won') { plant(e.data.topic, !!e.data.on); sync(); }
    });
    // 課程頁（別的分頁）過了關、登入後對完帳、從課程頁按返回、回到這個分頁：重讀一次
    addEventListener('storage', (e) => { if (e.key === null || ['pd-done', 'pd-quiz', 'pd-won', 'pd-route', 'paradigm.f4'].includes(e.key)) setTimeout(again, 60); });
    addEventListener('pageshow', (e) => { if (e.persisted) setTimeout(again, 60); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) again(); });
    addEventListener('resize', () => setTimeout(moved, 60)); addEventListener('pd-account', () => setTimeout(moved, 60)); if (o.acct) [400, 1500, 4000].forEach((ms) => setTimeout(moved, ms));   // 帳號鈕晚一點才出現
    return { bar, x, sync, post, moved, next: () => chip.click(), get key() { return key; }, get deep() { return deep(); } };
  }
  return { progress, mount, fit };
})();

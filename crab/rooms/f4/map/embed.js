/* Bridge between the approved map (mindmap/r15-side) and the page that frames it. Runs inside map/embed.html.
   From the frame:  {t:'map:play'}      show the map and run its own opening growth from the start
                    {t:'map:still'}     show the map finished, no growth
                    {t:'map:progress', done:[lesson ids], next:'1-4'|null, pages:{id: absolute url}}
                    {t:'map:live'}      open the list of published lessons (the ids in pages) in the map's own panel
                    {t:'map:focus', topic:'T1'}   open that topic in the map's own panel (its own highlight)
   To the frame:    {t:'map:ready'}     drawn and listening
                    {t:'map:panel', key}   the map's panel changed ('p:live' = the published list, null = closed)
                    {t:'map:close'}     Esc pressed with no panel open
   The drawing itself is never touched: progress shows only as small notes beside lessons in the map's panel. */
(() => {
  const html = document.documentElement, svg = document.getElementById('map');
  const up = (m) => { if (parent !== window) parent.postMessage(m, location.origin); };
  let prog = { done: [], next: null, pages: {} };
  const finishAll = () => svg.querySelectorAll('*').forEach((n) => n.getAnimations().forEach((a) => a.finish()));

  function play() {
    html.classList.remove('wait');
    const T = window.__r8T; if (T && T.run) T.run();   // restarts from zero; before the map is built it starts by itself
  }
  function still() {
    html.classList.remove('wait'); finishAll();
    // the map may not have started its growth yet (fonts): keep finishing for a moment
    const iv = setInterval(finishAll, 60); setTimeout(() => clearInterval(iv), 1600);
  }

  let panelKey = null;
  addEventListener('r8:panel', (e) => { panelKey = e.detail; decorate(); up({ t: 'map:panel', key: panelKey }); });

  // progress notes in the panel's lesson lists
  function decorate() {
    const done = new Set(prog.done), inLive = panelKey === 'p:live';   // every lesson in the published list is live: no need to say it on each line
    document.querySelectorAll('#panel .body li').forEach((li) => {
      const idEl = li.querySelector(':scope > .id'); if (!idEl) return;
      const id = idEl.textContent.trim(); if (!/^\d+-/.test(id)) return;
      li.querySelectorAll('.pg').forEach((x) => x.remove());
      const note = done.has(id) ? ['done', '✓ 已完成'] : id === prog.next ? ['next', '下一步'] : prog.pages && prog.pages[id] && !inLive ? ['live', '已上線'] : null;   // 有課程頁的課標「已上線」，跟其他頁同一個說法
      if (note) { const s = document.createElement('span'); s.className = 'pg ' + note[0]; s.textContent = note[1]; if (!li.querySelector('.f')) s.style.marginLeft = 'auto'; li.appendChild(s); }
      const href = prog.pages && prog.pages[id], title = idEl.nextElementSibling;
      if (href && title && title.tagName === 'SPAN' && !title.querySelector('a.go')) {
        const a = document.createElement('a'); a.className = 'go'; a.href = href; a.target = '_top';
        while (title.firstChild && title.firstChild.nodeType === 3) a.appendChild(title.firstChild);
        title.insertBefore(a, title.firstChild);
      }
    });
  }
  // 「你在這裡」：在右側學習順序上，圈出下一課所在的主題，並在它的角色框寫「你在這裡」。還沒開始（沒有完成、沒有下一步）就不標，地圖上已有「從這裡開始」。
  let here = null;
  function markHere() {
    if (here) { here.remove(); here = null; }
    const R8 = window.R8, t = R8 && prog.topic && R8.byT[prog.topic];
    if (!t || (!prog.next && !prog.done.length)) return;
    const stop = svg.querySelector(`.stop[data-t="${t.id}"]`), band = [...svg.querySelectorAll(`[data-r="${t.role}"]`)].filter((n) => n.box).pop();   // 右側的角色框（樹上的角色節點也有 data-r，取最後畫的那個有 box 的）
    if (!stop || !stop.box || !band || !band.box) return;
    const NS = 'http://www.w3.org/2000/svg', g = document.createElementNS(NS, 'g');
    g.setAttribute('class', 'here'); g.setAttribute('aria-label', `你在這裡：主題 ${t.no} ${t.name}`);
    const c = document.createElementNS(NS, 'circle'), b = stop.box;
    Object.entries({ cx: b.x + b.w / 2, cy: b.y + b.h / 2, r: b.w / 2 + 5, fill: 'none', stroke: '#C4532C', 'stroke-width': 2.4, 'stroke-dasharray': '5 3' }).forEach(([k, v]) => c.setAttribute(k, v));
    g.appendChild(c);
    svg.appendChild(g);
    R8.hand(g, '你在這裡', band.box.x + band.box.w - 10, band.box.y + 12 + 59, { anchor: 'end', color: '#9A3F1E' });
    here = g;
  }

  const body = document.querySelector('#panel .body');
  if (body) new MutationObserver(decorate).observe(body, { childList: true });

  addEventListener('message', (e) => {
    if (e.origin !== location.origin || !e.data || typeof e.data.t !== 'string') return;
    const m = e.data;
    if (m.t === 'map:play') play();
    else if (m.t === 'map:still') still();
    else if (m.t === 'map:progress') { prog = { done: m.done || [], next: m.next || null, pages: m.pages || {}, topic: m.topic || null }; if (window.R8) R8.setLive(prog.pages); decorate(); markHere(); }
    else if (m.t === 'map:focus' && window.R8 && R8.byT[m.topic]) R8.openPanel('t', m.topic);
    else if (m.t === 'map:live' && window.R8) R8.openPanel('p', 'live');
    else if (m.t === 'map:shut' && window.R8) R8.closePanel();
  });
  // Esc: the map closes its own panel or hover card first; with nothing open, tell the frame
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !document.body.classList.contains('panel-open') && !document.querySelector('#card.show')) up({ t: 'map:close' }); }, true);
  const ready = () => up({ t: 'map:ready' });
  if (window.TREE && TREE.ready) TREE.ready(ready); else addEventListener('load', ready);
})();

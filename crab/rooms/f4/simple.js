/* f4, the plain version (simple.html): draws what app.js knows. Nothing is decided here:
   the task, the three questions, what is remembered and where each entrance goes are all app.js (window.F4),
   the same as on the 3D page. This file only paints the progress note and the map, and repaints when something changes. */
(() => {
  const F4 = window.F4; if (!F4) return;
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const stagesEl = $('#stages'), strip = $('#note-strip');
  const open = new Set();          // 攤開的是哪幾塊地
  let chosen = false;              // once you fold or unfold one yourself, the page stops deciding for you

  function render() {
    const st = F4.state, n = F4.nextStep(), known = new Set(st.known), beat = new Set(F4.beat), k = st.known.length, w = F4.weekCount();
    const nextId = n.kind === 'lesson' ? n.lesson.id : null, here = nextId ? F4.landOf(nextId) : -1, land = F4.LANDS[here];

    /* the note */
    if (n.kind !== 'lesson') $('#note-next').textContent = n.kind === 'done' ? `已開放 ${F4.TOTAL} 課都會了` : '起點：60 秒測程度';   // 「下一步：帳號註冊」由 app.js 的 fitNext 寫
    const what = $('#note-what'); what.hidden = n.kind !== 'lesson'; what.textContent = n.kind === 'lesson' ? n.lesson.title : '';
    $('#note-min').textContent = n.kind === 'done' ? '其他課陸續推出' : n.kind === 'pick' ? '約 9 題・1 分鐘' : (n.min ? `約 ${n.min} 分鐘` : land ? `在「${land.name}」` : '');
    $('#note-count').textContent = `會了 ${k} / ${F4.TOTAL} 課` + (F4.tested ? '・已測過程度' : '') + (w >= 2 ? `・本週 ${w} 項` : '');
    strip.innerHTML = F4.LANDS.map((r) => r.lessons.filter((l) => F4.byId[l.id])).filter((a) => a.length).map((a) => '<span>' + a.map((l) => `<i class="${known.has(l.id) ? 'is-known' : l.id === nextId ? 'is-next' : ''}"></i>`).join('') + '</span>').join('');

    /* 地圖：照新地圖的七塊地列（F4.LANDS）。能上的課在前，首版裡還沒有頁的寫「即將上線」，其他只寫還有幾課。跟地圖一樣不寫課號 */
    if (!chosen) { open.clear(); if (here >= 0) open.add(here); }
    stagesEl.innerHTML = F4.LANDS.map((r, i) => {
      const find = (list) => r.lessons.map((l) => list.find((x) => x.id === l.id)).filter(Boolean);
      const live = find(F4.LESSONS), soon = find(F4.FIRST).filter((l) => !F4.byId[l.id]), more = r.lessons.length - live.length - soon.length;
      const d = live.filter((l) => known.has(l.id)).length, on = open.has(i);
      return `<li class="stage${on ? ' is-open' : ''}">
        <button type="button" class="stage-h" data-i="${i}" aria-expanded="${on}" aria-controls="stage-${i}">
          <span class="name">${esc(r.name)}</span><span class="for">${r.topics.map((t) => esc(t.name)).join('、')}</span>
          <span class="num${d ? ' has' : ''}">${live.length ? `${d} / ${live.length}` : '課程準備中'}${more || soon.length ? `<small>共 ${r.lessons.length} 課</small>` : ''}</span><span class="tog">${on ? '收起' : '展開'}</span>
        </button>
        <ol class="lessons" id="stage-${i}"${on ? '' : ' hidden'}>${live.concat(soon).map((l) => {
          const href = F4.lessonHref(l); const isK = known.has(l.id), isN = l.id === nextId;
          const title = href ? `<a href="${esc(href)}">${esc(l.title)}</a>` : esc(l.title);
          return `<li class="${isK ? 'is-known' : isN ? 'is-next' : ''}"><span class="t">${title}</span><span class="m">${l.min ? `${l.min} 分鐘` : esc(l.type || '')}</span><span class="s">${beat.has(l.id) ? '✓ 過關' : isK ? '✓ 會了' : isN ? '<b>下一步</b>' : href ? '已上線' : '即將上線'}</span></li>`;
        }).join('')}${more ? `<li class="soon"><span class="t">${live.length || soon.length ? '其餘 ' : ''}${more} 課即將推出</span></li>` : ''}</ol>
      </li>`;
    }).join('');

    $('#map-sub').textContent = F4.ENTRY.map.line;

    /* the other things: say up front which ones are not built yet */
    document.querySelectorAll('#ways a[data-id]').forEach((a) => {
      const r = F4.ROUTES[a.dataset.id]; let em = a.querySelector('em');
      if (r && r.href) { if (em) em.remove(); return; }
      if (!em) { em = document.createElement('em'); em.textContent = '建置中'; a.append(em); }
    });
  }

  stagesEl.addEventListener('click', (e) => {
    const b = e.target.closest('.stage-h'); if (!b) return;
    const i = +b.dataset.i; chosen = true;
    if (open.has(i)) open.delete(i); else open.add(i);
    render();
    const again = stagesEl.querySelector(`.stage-h[data-i="${i}"]`); if (again) again.focus({ preventScroll: true });
  });

  // "show me the map" from a card or the main button: the map is on this page, so go to it and unfold where you are
  F4.onMap = () => {
    F4.close();
    const n = F4.nextStep(); if (n.kind === 'lesson') { open.add(F4.landOf(n.lesson.id)); render(); }
    const h = $('#map-h'); h.scrollIntoView({ block: 'start', behavior: 'auto' }); h.focus({ preventScroll: true });
  };
  $('#shade').addEventListener('click', () => F4.close());
  F4.on('state', render);
  render();

  /* 帳號（2026-11-28）：登入功能開著時，「學習進度」紙條最後多一行：登入了寫代幣數，訪客寫登入的好處＋「登入」鈕。
     功能關著（status 'off'）或帳號的程式沒載到，這一行根本不加。帳號程式比這支晚載入，所以聽 pd-account，也在 DOMContentLoaded 再看一次（那時 account-ui.js 也到了）。 */
  function acctLine() {
    const A = window.PD_ACCOUNT, UI = window.PD_ACCOUNT_UI, st = A && A.status, coins = st === 'in' && A.coins;
    const k = coins && A.me && A.me.team ? 'in' : '';   // 2026-12-21 Thomas：佈置書桌先只給團隊帳號（原本：coins ? 'in' : st === 'guest' && UI ? 'guest' : ''）
    let p = $('#acct-line');
    if (!k) { if (p) p.remove(); return; }
    if (!p) { p = document.createElement('p'); p.id = 'acct-line'; p.className = 'acct-line'; $('#note-count').after(p); }
    if (k === 'in') { p.dataset.k = k; p.textContent = (coins.balance === null ? '你的代幣不限量（團隊帳號）。' : `你有 ${coins.balance} 代幣。`) + '用電腦打開 3D 書桌就能佈置。'; return; }
    if (p.dataset.k === k) return;   // 已經是訪客那一行：不重畫，按鈕的焦點不會掉
    p.dataset.k = k; p.textContent = '';
    const t = document.createElement('span'); t.textContent = '登入後，上課賺的代幣可以佈置你的書桌。';
    const b = document.createElement('button'); b.type = 'button'; b.textContent = '登入';
    b.addEventListener('click', () => { if (window.PD_ACCOUNT_UI) window.PD_ACCOUNT_UI.open('登入就能把上課賺的代幣存起來佈置書桌'); });
    p.append(t, b);
  }
  addEventListener('pd-account', acctLine);
  document.addEventListener('DOMContentLoaded', acctLine);
  acctLine();
  /* 帳號（2026-11-28）這段到這裡 */
})();

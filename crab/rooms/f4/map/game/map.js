/* 遊戲式學習地圖的本體（在 map/embed.html 裡，外面包著首頁捲軸或 map.html）。
   資料：window.MAP（mindmap/map-data.js，試算表產生）、window.ART（game/art.js，src/map3d/pack.py 產生），都不要手改。
   某塊地、某個角色還沒有圖時用色塊頂著，圖補上不用改這裡。
   跟外框（map-chrome.js）的訊息
     收 map:progress {done:[過關的課號], won:[主題], next:課號, route:[課的代號], stops:[{n, land, codes, left}], mine:走的是不是自己的路線, pages:{課號:網址}, hud:{base,prog,acct}, at:主題}   hud＝外框按鈕佔掉的範圍 [左,上,右,下]；at＝重新整理前在哪條路，只有第一次會看
        map:focus {topic}＝走到那條路   map:to {topic}＝按了返回鍵，null＝回大地圖   map:here＝剛攤開，焦點放到「你在這裡」那座島   map:live＝開「已上線」清單   map:shut＝收掉清單和卡片   map:esc＝退一層   map:still、map:play＝不用做事
     送 map:ready   map:panel {key, at, box}：key 是 null＝大地圖、t:T4＝在那條路上、p:list 和 p:live＝開著清單；at＝在哪條路；box＝清單或卡片蓋住哪裡   map:off＝「已上線」清單關了，焦點還給那顆鈕   map:wood {off, on, ui}＝裁好的木牌圖，外框的鈕用同一塊（ui＝染深的，按鈕用）   map:close＝在最外層按 Esc   map:won {topic, on}
   2026-12-27 預設停在新手村。新手村有兩張場景，start2 掛在 start 底下（part），不會自己是一座島；它的課是跟別座島借的（borrow），紀錄同一份。
   2026-12-31 起每個人有一份路線（ROUTE），分成幾站（STOPS），外框給的，規則在 mindmap/progress.js；外框沒給就用預設主線 MAP.route、不分站。一站在一座島，走完搭船去下一站。每課的先修 need（需要）、hint（建議）只提醒、不鎖。
     場景裡的出口寫在 art.js 的 exits：portal＝漩渦（新手村 1↔2）、boat＝船（去別座島）。
   2026-12-31 底圖改成淡線稿：過了的課，那一塊留著上色；滑到、點到能上的課，它那一塊暫時亮（亮的就是上完會留色的地方；告示牌、灰石台、寶箱、漩渦、船都不亮，2027-01-01 定）。大地圖的島也一樣，去過的、現在這座、滑到的才上色。看「點亮」那一段。
   存在瀏覽器裡的（存不了也能用）：localStorage 的 pd-map-free＝說過「直接過去」、點別座島不用再提醒下一站在哪；pd-map-seen＝播過過關動畫的課；sessionStorage 的 pd-map-at＝從哪條路去上課，回來就回到那裡 */
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ART = window.ART || { v: '', regions: {}, sprites: {} }, REG = ((window.MAP || {}).regions || []).map((r) => ({ ...r, topics: (r.topics || []).filter((t) => (t.lessons || []).length) })).filter((r) => r.topics.length);   // 還沒有課的主題、沒有主題的地不畫
  const byId = (id) => REG.find((r) => r.id === id), lessons = (r) => r.topics.flatMap((t) => t.lessons);
  const ALL = new Map(), CODE = new Map(), TOP = new Map();   // 課的代號 → 那一課；課號 → 代號；主題 → 在哪塊地的第幾條路
  const LEND = new Map();   // 借到新手村的課 → 在新手村的哪條路
  REG.forEach((r) => r.topics.forEach((t, i) => { TOP.set(t.id, { t, r, i }); t.lessons.forEach((l) => { if (t.borrow) { LEND.set(l.code, { t, r, i }); return; } ALL.set(l.code, { l, t, r }); CODE.set(l.id, l.code); }); }));
  const ISL = REG.filter((r) => !r.part), root = (r) => (r && r.part && byId(r.part)) || r, village = (r) => !!r && root(r) === root(REG.find((x) => x.part) || {});   // ISL＝大地圖上的島；root＝這張場景屬於哪座島；village＝新手村的任何一張
  let ROUTE = ((window.MAP || {}).route || []).filter((c) => ALL.has(c)), STOPS = [], MINE = false; const routeLive = () => ROUTE.filter((c) => ALL.get(c).l.live), routeLeft = () => routeLive().filter((c) => !P.pass.has(c)), RN = (you = '你') => (MINE ? you + '的路線' : '主線');   // 畫面上的標題寫「我的路線」，螃蟹說話寫「你的路線」
  // 這一課現在該在哪裡上：路線還沒走完、那一站在新手村，就在新手村 2；其他時候在它自己的島
  const seat = (c) => { const s = STOPS.find((x) => x.codes.includes(c)); return LEND.has(c) && routeLeft().length && (STOPS.length ? s && village(byId(s.land)) : ROUTE.includes(c)) ? LEND.get(c) : (({ t, r }) => ({ t, r, i: r.topics.indexOf(t) }))(ALL.get(c)); };
  // guided＝下一課就在路線上（自己逛到路線外面的人不是）；nextStop＝下一課在的那一站；doneStop＝這座島上剛走完的那一站
  const guided = () => ROUTE.includes(P.next), nextStop = () => (guided() && STOPS.find((s) => s.codes.includes(P.next))) || null, stopsOf = (r) => STOPS.filter((s) => s.land === r.id), doneStop = (r) => stopsOf(root(r)).filter((s) => s.codes.length && s.codes.every((c) => P.pass.has(c))).pop() || null;
  // 島的木牌、船卡片上的那行小字。most＝最長會多長（量木牌用）
  const tag = (r, most) => { const q = stopsOf(r), all = q.length ? q.flatMap((s) => s.codes) : whole(r).filter((l) => l.live).map((l) => l.code), n = all.length, ok = most ? n : all.filter((c) => P.pass.has(c)).length, no = q.length ? `第 ${q.map((s) => s.n).join('、')} 站・` : ''; return !n ? no + (no ? '準備中' : '課程準備中') : no ? no + (most || (ok && ok < n) ? `上完 ${ok}／${n} 課` : ok ? '走完了' : `${n} 課`) : ok ? `會了 ${ok}／${n} 課` : `${n} 課可以上`; };
  const whole = (r) => { const m = new Map(); [r, ...REG.filter((x) => x.part === r.id)].forEach((x) => lessons(x).forEach((l) => m.set(l.code, l))); return [...m.values()]; };   // 一座島連它的分場景一共有哪些課
  const codeOf = (x) => (ALL.has(x) ? x : CODE.get(x));
  const narrow = () => innerWidth <= 760, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches, shown = () => innerWidth > 50 && !document.hidden;
  // 程式把焦點移過去時，用滑鼠或手指的人不要看到鍵盤用的外框；一按鍵盤就出現
  let keys = false; const aim = (e) => { if (!e) return; e.classList.toggle('quiet', !keys); e.focus({ preventScroll: true }); };
  addEventListener('keydown', () => { keys = true; $$('.quiet').forEach((e) => e.classList.toggle('quiet', false)); }, true); addEventListener('pointerdown', () => { keys = false; }, true);
  const nap = (ms) => new Promise((f) => setTimeout(f, ms)), wait = (ms) => nap(still() ? 0 : ms), clamp = (a, x, b) => Math.max(a, Math.min(b, x));
  const lift = () => document.documentElement.style.setProperty('--hud', Math.max(0, innerHeight - hud().base.t) + 'px');   // 卡片、提示要離底邊多高
  const post = (m) => { try { if (parent !== window) parent.postMessage(m, location.origin); } catch (e) { /* 直接用檔案開的 */ } };
  const store = (box, k, v) => { try { const s = window[box]; if (v === undefined) return JSON.parse(s.getItem(k)); if (v === null) s.removeItem(k); else s.setItem(k, JSON.stringify(v)); } catch (e) { /* 瀏覽器不給存 */ } return null; };

  const P = { pass: new Set(), beat: new Set(), won: new Set(), next: null, pages: {}, hud: null };   // 外框給的進度：pass 會了的（多包含程度評估自己勾的），beat 真的過關的；內部一律用課的代號（code），課號改了也不會掉
  let fresh = new Set(), seen = null;   // 剛過關、還沒播動畫的課；播過的課
  let cur = null, topic = 0, started = false, busy = false, playing = false, goal = null;   // 在哪塊地的哪條路；goal＝走到一半又要去的那條路（''＝回大地圖）
  let hero = null, view = null, road = null, last = null, dodge = [], patch = null; const kept = new Map();   // kept＝排好的路，同一個主題、同一種畫面只排一次； dodge、patch：螃蟹說話時要避開的東西 [方框, 每平方像素扣幾分]、不是空草地的扣分
  const isDone = (l) => P.pass.has(l.code) && !fresh.has(l.code), state = (l) => (isDone(l) ? 'done' : l.live ? 'on' : 'off'), won1 = (l) => (P.beat.has(l.code) ? 'node-done' : 'node-own');   // 紅旗只給真的打贏的，自己說會的插白旗
  // 這條路還要走的課：選修不催，除非下一課就是它、剛過的就是它，或這條路只有選修能上（規則跟 mindmap/progress.js 的 follow 一樣）
  const todo = (t) => { const must = t.lessons.some((l) => l.live && !l.side); return t.lessons.filter((l) => state(l) === 'on' && (!must || !l.side || l.code === P.next || fresh.has(l.code))); }, open = (t) => todo(t).length > 0;
  const topicNow = () => byId(cur).topics[topic];

  // ---------- 圖 ----------
  const src = (f) => new URL(`img/${f}?v=${ART.v}`, document.baseURI).href, pics = new Map(), got = new Map(), bad = new Set();
  const load = (f) => { if (!f) return Promise.resolve(null); if (!pics.has(f)) pics.set(f, new Promise((ok) => { const i = new Image(); i.onload = () => { got.set(f, i); ok(i); }; i.onerror = () => { bad.add(f); ok(null); }; i.src = src(f); })); return pics.get(f); };
  const have = (n) => { const s = ART.sprites[n]; return s && !bad.has(s.img) ? s : null; };
  const thrifty = () => !!(navigator.connection || {}).saveData, later = window.requestIdleCallback || ((f) => setTimeout(f, 300));   // 省流量模式；閒下來再做
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // 每張圖「真的有畫東西」的範圍（格子的幾分之幾，所有格疊起來）：pack.py 先算好寫在 art.js，沒有的用這裡的
  const INK = { stone: [.03, .31, .95, .95], done: [.03, .06, .95, .95], mon: [.1, .12, .9, .9], crab: [.08, .17, .9, .88], chest: [.08, .12, .92, .92], portal: [.08, .04, .92, .96], boat: [.05, .05, .95, .95], plank: [.02, .38, .97, .62], any: [.04, .04, .96, .96] };
  const ink = (n) => (ART.sprites[n] || {}).ink || INK[n === 'node-done' || n === 'node-own' ? 'done' : { node: 'stone', ches: 'chest', port: 'portal', boat: 'boat', crab: 'crab', plan: 'plank', mona: 'mon', monb: 'mon', monc: 'mon' }[n.slice(0, 4)]] || INK.any;
  const sp = (n, cls, c, extra = '') => { const s = have(n); return `<i class="sp ${cls}${s ? (s.n > 1 ? ' run' : '') : ' none'}" style="${c ? `left:${c[0].toFixed(1)}px;top:${c[1].toFixed(1)}px;width:${c[2].toFixed(1)}px;height:${c[2].toFixed(1)}px;` : ''}${s ? `--n:${s.n || 1};background-image:url('${src(s.img)}');` : ''}${extra}"></i>`; };

  // ---------- 方框：lap＝重疊多少（g＝至少要隔多遠），gap＝兩框距離 ----------
  const R = (l, t, r, b) => ({ l, t, r, b });
  const lap = (a, b, g = 0) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l) + g) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t) + g);

  const slim = (q, k) => { const x = (q.r - q.l) * k / 2, y = (q.b - q.t) * k / 2; return R(q.l + x, q.t + y, q.r - x, q.b - y); };
  // 外框的按鈕佔掉哪些地方（畫面座標）；走進一塊地就全部收起來，外框還沒說之前先當作在左下角
  const hud = () => { const g = P.hud || {}, r = (a) => (a ? R(...a) : null); return { base: cur ? R(-9, innerHeight - 8, -8, innerHeight) : r(g.base) || R(0, innerHeight - 64, Math.min(innerWidth, 330), innerHeight), prog: r(g.prog), acct: r(g.acct) }; };

  // ---------- 大地圖：第一塊放中間，其他圍在四周（手機排兩欄）。島盡量放大，島、木牌、標題、按鈕都不碰到 ----------
  const here = () => (P.next ? root(seat(P.next).r) : ISL.find((r) => r.topics.some(open)) || (P.pass.size ? ALL.get([...P.pass].pop()).r : ISL[0]) || {}).id;   // 你在這裡＝下一課在的那座島；兩種外框給的 next 一樣，看到的就一樣
  // 島的輪廓（art.js 的 rim，pack.py 算好的）：從上到下切成 BAND 排，每一排左右畫到哪。沒有就當橢圓
  const BAND = 80, rims = new Map(Object.values(ART.regions).filter((r) => r.rim).map((r) => [r.island, Array.from({ length: BAND }, (_, y) => (r.rim[y * 2 + 1] ? [r.rim[y * 2] / BAND, r.rim[y * 2 + 1] / BAND] : null))]));
  // 一座島連它的木牌和雲霧：以中心為準，每 STEP 像素一排，左右各到多遠
  const STEP = 6, NONE = 1e6;
  function shape(r, z, [sw, sh], o) {
    const L = Array(2 * o).fill(NONE), R1 = Array(2 * o).fill(-NONE), rows = rims.get((ART.regions[r.id] || {}).island), fog = !whole(r).some((l) => l.live), add = (k, a, b) => { L[k] = Math.min(L[k], a); R1[k] = Math.max(R1[k], b); };
    for (let k = 0; k < 2 * o; k++) {
      const y = (k - o + .5) * STEP, q = y / z + .5, a = q <= 0 || q >= 1 ? null : rows ? rows[Math.floor(q * BAND)] : Math.abs(q - .48) < .46 ? [.5 - .45 * Math.sqrt(1 - ((q - .48) / .46) ** 2), .5 + .45 * Math.sqrt(1 - ((q - .48) / .46) ** 2)] : null;
      if (a) add(k, (a[0] - .5) * z, (a[1] - .5) * z); if (fog && q > .39 && q < .85) add(k, (q < .75 ? -.49 : -.31) * z, (q < .75 ? .49 : .31) * z); if (y > .55 * z - sh - 3 && y < .55 * z + 3) add(k, -sw / 2, sw / 2);
    }
    const used = [...L.keys()].filter((k) => L[k] < NONE); return { L, R: R1, l: Math.min(...L), r: Math.max(...R1), t: (used[0] - o) * STEP, b: (used.at(-1) + 1 - o) * STEP };
  }
  // b 在 a 右邊、低 m 排時，兩個中心至少隔多遠才不碰到；g＝上下多留幾排
  const apart = (a, b, g) => { const n = a.L.length, wide = a.R.map((_, k) => Math.max(...a.R.slice(Math.max(0, k - g), k + g + 1))), out = new Float64Array(2 * n + 1).fill(-NONE); for (let m = -n; m <= n; m++) { let q = -NONE; for (let k = Math.max(0, m); k < Math.min(n, n + m); k++) q = Math.max(q, wide[k] - b.L[k - m]); out[m + n] = q; } return out; };
  // 從 from 開始互相推開，直到誰都不碰誰；推不開就回傳 null
  function settle(from, U, W, total, walls, gap) {
    const room = U.map((a, i) => (i ? [8 - a.l, W - 8 - a.r, 22 - a.t, total - 8 - a.b] : [Math.max(8 - a.l, W * .42), Math.min(W - 8 - a.r, W * .58), Math.max(8 - a.t, total * .36), Math.min(total - 8 - a.b, total * .6)])); if (room.some((a) => a[0] > a[1] || a[2] > a[3])) return null;   // 第一塊（新手村）留在中間
    // 上面留 22：島會上下漂、選到時會放大，旗尖不能被切掉
    const p = from.map((q) => [...q]), n = U[0].L.length, o = n / 2, N = ((U.near ||= {})[gap] ||= U.map((a) => U.map((b) => (a === b ? null : apart(a, b, Math.round(gap / STEP)))))), sep = (i, j, m, right) => (right ? N[i][j][clamp(0, n + m, 2 * n)] : N[j][i][clamp(0, n - m, 2 * n)]) + gap;
    for (let t = 0; t < 140; t++) {
      let bad = false; const pull = .05 * Math.max(0, 1 - t / 75); p[0][0] += (W / 2 - p[0][0]) * pull; p[0][1] += (total / 2 - p[0][1]) * pull;
      for (let i = 0; i < p.length; i++) for (let j = i + 1; j < p.length; j++) {
        const dx = p[j][0] - p[i][0], far = Math.abs(dx), m = Math.round((p[j][1] - p[i][1]) / STEP), right = dx >= 0, x = sep(i, j, m, right) - far; if (x <= .5) continue; bad = true;
        let v = 1; while (v * STEP < x && sep(i, j, m + v, right) > far && sep(i, j, m - v, right) > far) v++;   // 左右推比較近，還是上下推比較近
        if (v * STEP < x) { const s = (sep(i, j, m + v, right) <= far ? .5 : -.5) * v * STEP; p[i][1] -= s; p[j][1] += s; } else { const s = (right ? .5 : -.5) * x + (right ? .2 : -.2); p[i][0] -= s; p[j][0] += s; }
      }
      p.forEach((q, i) => {
        const a = U[i]; for (const e of walls) {
          if (q[0] + a.r <= e.l - gap || q[0] + a.l >= e.r + gap || q[1] + a.b <= e.t - gap || q[1] + a.t >= e.b + gap) continue;
          let l = NONE, r = -NONE, a0 = -1, a1 = -1, hit = false;   // 往右、左、下、上各要退多少，挑最近的
          for (let k = 0; k < n; k++) { if (a.L[k] >= NONE) continue; const y = q[1] + (k - o) * STEP, on = q[0] + a.L[k] < e.r + gap && q[0] + a.R[k] > e.l - gap; if (on) { if (a0 < 0) a0 = k; a1 = k; } if (y < e.b + gap && y + STEP > e.t - gap) { l = Math.min(l, a.L[k]); r = Math.max(r, a.R[k]); hit = hit || on; } }
          if (!hit) continue; bad = true; const to = [e.r + gap - q[0] - l, q[0] + r - e.l + gap, e.b + gap - q[1] - (a0 - o) * STEP, q[1] + (a1 + 1 - o) * STEP - e.t + gap], j = to.indexOf(Math.min(...to)), s = (to[j] + .2) * (j % 2 ? -1 : 1); q[j > 1 ? 1 : 0] += s;
        }
        const x = clamp(room[i][0], q[0], room[i][1]), y = clamp(room[i][2], q[1], room[i][3]); if (Math.abs(x - q[0]) + Math.abs(y - q[1]) > .5) bad = true; q[0] = x; q[1] = y;
      });
      if (!bad) return p;
    }
    return null;
  }
  // 找最大放得下的尺寸：用二分法試大小，每個大小從好幾種圍法開始推；最後把剩下的空間平均分給大家
  // 木牌佔多大，照那座島最長的字量：過了課字會變長，島的位置不能跟著變
  function boards(isle) {
    const s = isle.map((e) => e.querySelector('.sign')), now = s.map((e) => e.lastChild.textContent); s.forEach((e, i) => { e.lastChild.textContent = tag(ISL[i], true); });
    // 站號凸出木牌左邊，寬度一起算
    const out = s.map((e) => [e.offsetWidth + (e.querySelector('.num') ? 22 : 0), e.offsetHeight]); s.forEach((e, i) => { e.lastChild.textContent = now[i]; }); return out;
  }
  let laid = null, settled = false, rimmed = false;
  // 七座島的圖：預設停在新手村，用不到，等真的要看大地圖（或人在新手村閒著）才載
  const wet = () => { const s = have('sea-all'); if (s) document.documentElement.style.setProperty('--sea-img', `url('${src(s.img)}')`); };   // 海面圖：要看大地圖或開船才載
  const coast = () => (coast.p ||= Promise.all(ISL.map((r) => (ART.regions[r.id] || {}).island).filter(Boolean).map(load)).then(() => { rimmed = true; if (started && !cur && !busy) redraw(); }));
  // 島：平常是線稿，去過的、「你在這裡」的、滑到或焦點停著的上色。上色的那張（tint）疊在上面，只動 opacity
  const vivid = (r) => r.id === here() || whole(r).some((l) => l.live && P.pass.has(l.code)), hue = (e) => { const i = e.querySelector('.tint'); if (i && !i.classList.contains('in')) load(i.dataset.f).then((p) => { if (p) { i.style.backgroundImage = `url('${src(i.dataset.f)}')`; i.classList.add('in'); } }); };
  const face = (r, on) => { const a = ART.regions[r.id] || {}; return on && a.tint && !bad.has(a.tint) ? a.tint : a.island; };   // 船卡片、開船用哪一張
  const HAZE = 34, sunk = (h) => Math.min(h.base.t, h.prog ? h.prog.t : NONE) - HAZE;   // 大地圖要捲動時，底部按鈕後面墊一層海的深色，從這個高度開始
  function arrange(W, H, sign, title, h) {
    const key = JSON.stringify([W, H, sign, title, h, rims.size]); if (laid && laid.key === key) return laid; const n = ISL.length - 1, FAR = 1e4;
    for (let total = H; ; total += 60) {
      const low = total - H, walls = [R(-FAR, -FAR, title.r, title.b), R(-FAR, h.base.t + low, h.base.r, FAR), ...(h.prog ? [R(h.prog.l, h.prog.t + low, h.prog.r > W - 40 ? FAR : h.prog.r, FAR)] : []), ...(h.acct ? [R(h.acct.l, -FAR, FAR, h.acct.b)] : []), ...(low ? [R(-FAR, sunk(h) + low, FAR, FAR)] : [])];
      const from = [.5, .6, .4].flatMap((cy) => [0, .24, -.24, .48, -.48].map((a0) => ISL.map((r, i) => { const a = Math.PI * (1 + ((i - 1) * 2) / n) + a0; return i ? [W / 2 + W * .37 * Math.cos(a), total * (.5 + .3 * Math.sin(a))] : [W / 2, total * cy]; })));
      const units = (z) => { const o = Math.ceil((.66 * z) / STEP) + 2; return ISL.map((r, i) => shape(r, i ? z : z * 1.08, sign[i], o)); }, fit = (z) => { const U = units(z); for (const f of from) { const p = settle(f, U, W, total, walls, 9); if (p) return p; } return null; };
      let lo = 150, hi = Math.min(W * .36, total * .62), pos = fit(lo); if (!pos) { if (total > H + 600) return (laid = { key, z: lo, total, pos: from[0] }); continue; }
      while (hi - lo > 3) { const z = (lo + hi) / 2, p = fit(z); if (p) { lo = z; pos = p; } else hi = z; }
      const U = units(lo); for (const g of [16, 28, 44]) { const p = settle(pos, U, W, total, walls, g); if (!p) break; pos = p; } return (laid = { key, z: lo, total, pos });
    }
  }
  function world() {
    if (!REG.length) { $('#islands').innerHTML = '<p class="oops">地圖沒載好，請重新整理。</p>'; return; }
    const el = $('#world'), W = el.clientWidth, H = innerHeight, home = here(), h = hud(), n = ISL.length - 1, to = nextStop(), last = STOPS.filter((s) => s.codes.length).length; wet(); coast();
    if (STOPS.length) $('#how').textContent = !routeLeft().length ? `${RN()}走完了，想去哪座島都行。` : last > 1 ? `照 1 到 ${last} 走，一站一站學會。` : '照著路線，一課一課學會。'; trek($('#mbar'));
    $('#islands').innerHTML = ISL.map((r, i) => {
      const live = whole(r).filter((l) => l.live), ok = live.filter((l) => P.pass.has(l.code)).length, gold = r.topics.some((t) => P.won.has(t.id)), art = ART.regions[r.id] || {};
      const q = stopsOf(r), s = q.find((x) => x === to) || q.find((x) => x.codes.some((c) => !P.pass.has(c))) || q.at(-1);   // 同一座島去兩次的，牌子上掛還沒走完的那一站
      return `<button class="isle${live.length ? '' : ' soon'}${r.id === home ? ' here' : ''}${vivid(r) ? ' vivid' : ''}" type="button" data-r="${r.id}" style="--d:${-i * 1.3}s"><span class="pic${art.island ? '' : ' none'}"${art.island ? ` style="background-image:url('${src(art.island)}')"` : ''}>${art.island && art.tint ? `<i class="tint${got.has(art.tint) ? ' in' : ''}" data-f="${art.tint}"${got.has(art.tint) ? ` style="background-image:url('${src(art.tint)}')"` : ''}></i>` : ''}</span>${live.length && art.island ? '' : '<span class="fog"><i class="puff"></i><i class="puff"></i><i class="puff"></i></span>'}${ok ? `<span class="flag">${sp(live.some((l) => P.beat.has(l.code)) ? 'node-done' : 'node-own', '', null, `--sd:${-i * .4}s`)}</span>` : ''}${r.id === home ? sp('crab-idle', 'crab', null, 'left:55%;top:37%;width:33%;height:33%;--f:210ms') : ''}<span class="sign wood">${s ? `<i class="num${s.codes.length ? '' : ' off'}${s === to ? ' now' : ''}" aria-hidden="true">${s.n}</i>` : ''}${gold ? `<i class="guard">${sp('chest-on', '', null)}</i>` : ''}${esc(r.name)}<small>${tag(r)}</small></span>${r.id === home ? '<span class="vh">，你在這裡</span>' : ''}${gold ? '<span class="vh">，寶箱打開了</span>' : ''}</button>`;
    }).join('');
    $$('.isle.vivid').forEach(hue); if (!thrifty()) nap(1200).then(() => later(() => { if (!cur) $$('.isle').forEach(hue); }));
    const isle = $$('.isle'), calm = el.scrollTop === (bring.y || 0), words = document.createRange(); words.selectNodeContents($('.top')); const tt = words.getBoundingClientRect(), mb = $('#mbar').getBoundingClientRect(), how = $('#how'), said = how.textContent, long = ((how.textContent = `${RN()}走完了，想去哪座島都行。`), words.selectNodeContents(how), words.getBoundingClientRect().right); how.textContent = said;   // 標題佔多寬照最長的那句算：走完以後字變長，島不能跟著搬家
    const title = R(tt.left, 0, Math.max(tt.right, mb.right, long), Math.max(tt.bottom, mb.bottom) + el.scrollTop);
    let size, big, pos, total;
    if (W <= 640) {
      const cols = W > 560 ? 3 : 2, top = title.b + 12; size = (W * .94) / cols; big = Math.min(W * .6, 320); const row = size * 1.2 + 14;
      pos = ISL.map((r, i) => (i ? [W * (.03 + (.94 * (((i - 1) % cols) + .5)) / cols), top + big * 1.12 + size / 2 + row * Math.floor((i - 1) / cols) + ((i - 1) % cols === 1 ? size * .12 : 0)] : [W / 2, top + big / 2]));
      total = Math.max(H, top + big * 1.12 + row * Math.ceil(n / cols) + size * .1 + H - sunk(h));
    } else { const a = arrange(W, H, boards(isle), title, h); size = a.z; big = size * 1.08; pos = a.pos; total = a.total; }
    isle.forEach((e, i) => { e.style.left = pos[i][0] + 'px'; e.style.top = pos[i][1] + 'px'; e.style.width = (i ? size : big) + 'px'; });
    el.classList.toggle('early', !(settled && rimmed) && W > 640); el.classList.toggle('deep', total > H + 1); el.style.setProperty('--haze', H - sunk(h) + 'px'); $('#islands').style.height = $('#routes').style.height = total + 'px'; $('#routes').setAttribute('viewBox', `0 0 ${W} ${total}`);
    $('#routes').innerHTML = W <= 640 ? '' : legs(isle, pos, size, [title, h.base, h.prog, h.acct].filter(Boolean)); if (calm) bring(bring.id || home); if (settled && !still() && have('crab-walk')) load(have('crab-walk').img);   // 點島時馬上就要跑
  }

  // 路線：一站連到下一站的虛線，畫在島的下面。每一段試幾種彎法，挑穿過別座島、木牌、按鈕最少的；手機的島排得密，只掛站號不畫線
  function legs(isle, pos, size, more) {
    const at = new Map(ISL.map((r, i) => [r.id, i])), sign = isle.map((e, i) => { const s = e.querySelector('.sign'), z = e.offsetWidth; return R(pos[i][0] - s.offsetWidth / 2 - 8, pos[i][1] + z * .5 - s.offsetHeight * .8, pos[i][0] + s.offsetWidth / 2 + 8, pos[i][1] + z * .55 + 10); }), drawn = new Set();
    return STOPS.slice(1).map((s, k) => {
      const i = at.get(STOPS[k].land), j = at.get(s.land), id = [i, j].sort().join(); if (i == null || j == null || i === j || drawn.has(id)) return ''; drawn.add(id); const [a, b] = pos[i], [x, y] = pos[j]; let best = null;
      for (const m of [.12, -.12, .24, -.24, .36, -.36, .5, -.5]) {
        const mx = (a + x) / 2 + (y - b) * m, my = (b + y) / 2 - (x - a) * m; let c = Math.abs(m) * 3, free = 0;
        for (let q = 1; q < 40; q++) { const t = q / 40, u = 1 - t, px = u * u * a + 2 * u * t * mx + t * t * x, py = u * u * b + 2 * u * t * my + t * t * y, on = (n) => Math.hypot(px - pos[n][0], (py - pos[n][1]) * 1.1) < size * .5, hit = ISL.some((r, n) => n !== i && n !== j && (on(n) || lap(sign[n], R(px, py, px, py), 1))) || more.some((w) => lap(w, R(px, py, px, py), 1)) || px < 12 || py < 12; if (hit) c += 1; else if (!on(i) && !on(j) && !lap(sign[i], R(px, py, px, py), 1) && !lap(sign[j], R(px, py, px, py), 1)) free++; }
        c -= Math.min(free, 6) * .5; if (!best || c < best.c) best = { c, d: `M${a} ${b}Q${mx} ${my} ${x} ${y}` };
      }
      return `<path class="edge" d="${best.d}"/><path${s.codes.length ? '' : ' class="off"'} d="${best.d}"/>`;
    }).join('');
  }

  // 大地圖要捲動時：捲最少的距離，讓這座島連木牌完整露在底部按鈕上面。記住捲到哪：沒有人再捲過的話，重排以後照樣捲到那座島
  function bring(id) {
    const w = $('#world'), e = $(`[data-r="${id}"]`); if (e && w.classList.contains('deep')) { const q = [e.firstElementChild, e.querySelector('.sign')].map((n) => n.getBoundingClientRect()), low = Math.max(...q.map((b) => b.bottom)) - sunk(hud()) + 10, high = Math.min(...q.map((b) => b.top)) - 10; w.scrollTop += low > 0 ? low : Math.min(0, high); } bring.id = id; bring.y = w.scrollTop;
  }

  // ---------- 小地圖的底圖：寬螢幕用橫的、直的用直的 ----------
  const pick = (id) => { const a = ART.regions[id] || {}, up = narrow() || innerWidth / innerHeight < 1.2, g = up ? a.tall : a.wide; return g && !bad.has(g.img) ? g : blank(byId(id), up); };
  // 還沒有圖：草地色塊、一條 S 形路、木牌平均排開，先能走
  const blank = (r, up) => ({ none: true, ratio: up ? 2 / 3 : 1.5, cols: 10, rows: 10, free: Array(10).fill('o'.repeat(10)), slots: Object.fromEntries(r.topics.map((t, i) => [t.id, { at: up ? [i % 2 ? 67 : 33, 15 + 9 * Math.floor(i / 2)] : [(100 * (i + .5)) / r.topics.length, 31], road: up ? [[30, 88], [66, 80], [68, 68], [34, 62], [33, 51], [58, 45]] : [[10, 75], [24, 60], [40, 74], [56, 57], [70, 72], [86, 56]] }])) });
  // 空草地：先補掉被圍住的小洞，再做累加表，之後查一個方框只要一步
  function grid(g) {
    if (!g.sum) { g.cell = g.free.map((r) => [...r].map((c) => +(c !== '.'))); g.sum = sums(g.cell); } return g;   // sum＝能不能放東西
  }
  const sums = (a) => { const s = [new Float64Array(a[0].length + 1)]; a.forEach((row, r) => { const q = new Float64Array(row.length + 1); row.forEach((v, c) => { q[c + 1] = q[c] + s[r][c + 1] - s[r][c] + v; }); s.push(q); }); return s; };
  // 方框 q 裡有幾成不是空草地（1＝全部都不行）
  const bare = (g, q, w, h, s = g.sum) => { const c0 = Math.floor((q.l / w) * g.cols), c1 = Math.ceil((q.r / w) * g.cols), r0 = Math.floor((q.t / h) * g.rows), r1 = Math.ceil((q.b / h) * g.rows); if (c0 < 0 || r0 < 0 || c1 > g.cols || r1 > g.rows || c1 <= c0 || r1 <= r0) return 1; return 1 - (s[r1][c1] - s[r0][c1] - s[r1][c0] + s[r0][c0]) / ((c1 - c0) * (r1 - r0)); };

  // 會動的背景小塊（水車、旗、火）：art.js 每塊地的 life，疊在底圖上面、路的下面。底圖載好才載；減少動態、省流量不載；離開那塊地就拿掉
  // rows 2＝上排上色、下排線稿，兩排疊著，那一塊多濃就露出多少上色的；rows 1＝只有上色的（燈），那一塊亮了才出現；z＝屬於第幾塊
  $('#scene').insertAdjacentHTML('afterend', '<canvas id="lit" aria-hidden="true"></canvas><canvas id="glow" aria-hidden="true"></canvas><div id="life" aria-hidden="true"></div>');
  async function stir(g) {
    const box = $('#life'), f = g && g.life && g.life.length && !still() && !thrifty() ? g.img : ''; if ((box.dataset.f || '') === f) return; box.dataset.f = f; box.innerHTML = ''; if (!f) return;
    await load(f); const ok = await Promise.all(g.life.map((p) => load(p.img))); if (box.dataset.f !== f) return;
    box.innerHTML = g.life.map((p, i) => (ok[i] ? `<i class="sp run${p.rows > 1 ? ' two' : p.rows ? ' lamp' : ''}"${p.rows ? ` data-z="${p.z}"` : ''} style="left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%;--n:${p.n || 1};--sd:${-i * 370}ms;background-image:url('${src(p.img)}')${p.rows > 1 ? `;--pic:url('${src(p.img)}')` : ''}"></i>` : '')).join(''); shade();
  }

  // ---------- 點亮：底圖是線稿。過了的課那一塊一直上色（#lit），滑到、點到的那一塊暫時亮起來（#glow） ----------
  // 兩張畫布只在進場、過關、換大小、滑到的時候畫一次，其他時候只動 opacity。不讀像素，用檔案直接開也能用。art.js 沒給 lit、mask，或圖載不到，就只有線稿，照樣能玩
  const lit = $('#lit'), glow = $('#glow'), inked = { lit: 0, glow: 0 }, DEEP = .32;   // inked＝各畫了幾次（檢查腳本會數）；DEEP＝暫時亮的時候線加深多少，會動的小塊也用這個數
  const dyed = (g) => !!(g && g.lit && g.mask && !bad.has(g.lit) && !bad.has(g.mask.img)), dry = (g) => got.has(g.lit) && got.has(g.mask.img), dye = (g) => (dyed(g) ? Promise.all([load(g.lit), load(g.mask.img)]).then(() => dyed(g)) : Promise.resolve(false));   // dyed＝這張有上色圖，dry＝載好了，dye＝去載
  let dyes = new Map(), lamp = new Map(), hot = '';   // dyes＝現在上色的每一塊多濃；lamp＝暫時亮著的；hot＝滑鼠停在哪一課（課的代號）
  /* 課表會變、圖不會：圖上的路（slots）和塊（zones）是照畫圖那時候的主題編號記的。這裡把現在的主題配上去，加主題、刪主題、換編號、搬到別座島都不用重做圖。
     編號對得到＝走自己的路；對不到＝先接沒人走的路，沒有空的路就跟別人共用一條，那條路的塊大家各出一份；沒人走的路，它的塊併給最近的一塊，整座島才上得完色。
     回傳 {主題: {road: 走哪條路, at: 木牌站哪（共用的沒有，另外找空地）, zs: [[第幾格, 併進來的…], …] 照走到的順序, part: 這個主題全過了算幾成}} */
  const deals = new WeakMap();
  function deal(r, g) {
    if (deals.has(g)) return deals.get(g); const S = g.slots || {}, Z = g.zones || {}, at = (g.mask || {}).at || [], roads = Object.keys(S), idle = roads.filter((k) => !r.topics.some((t) => t.id === k)), out = {}, used = new Map(); let n = 0;
    for (const t of r.topics) { const own = S[t.id] ? t.id : idle.shift(), road = own || roads[n++ % roads.length]; if (!used.has(road)) used.set(road, { on: 0, zs: (Z[road] || []).map((z) => [z]) }); if (t.lessons.some((l) => l.live)) used.get(road).on++; out[t.id] = { road, at: own && S[own].at }; }   // on＝這條路上有幾個主題有課能上：還在準備的不分
    const all = [...used.values()].flatMap((q) => q.zs), far = (a, b) => (at[a] && at[b] ? Math.hypot((at[a][0] - at[b][0]) * g.ratio, at[a][1] - at[b][1]) : 0); for (const k of idle) for (const z of Z[k] || []) if (all.length) all.reduce((a, q) => (far(q[0], z) < far(a[0], z) ? q : a)).push(z);
    for (const q of Object.values(out)) { const { on, zs } = used.get(q.road); q.zs = zs; q.part = 1 / Math.max(1, on); } deals.set(g, out); return out;
  }
  // 一條路開放 n 課、分 K 塊：第 i 課負責 [i·K/n, (i+1)·K/n) 這一段。回傳 [[第幾格, 佔那一塊幾成, 路上的第幾塊], …]
  function plots(t, g, l) { const { zs: Z, part } = deal(TOP.get(t.id).r, g)[t.id], on = t.lessons.filter((x) => x.live), i = on.findIndex((x) => x.code === l.code), a = (i * Z.length) / on.length, b = ((i + 1) * Z.length) / on.length; return i < 0 ? [] : Z.flatMap((q, k) => { const v = Math.min(b, k + 1) - Math.max(a, k); return v > .001 ? q.map((z) => [z, v * part, k]) : []; }); }
  // 這張場景每一塊該多濃：每條路過了的課都算
  const tones = (r, g, ok) => { const m = new Map(); for (const t of r.topics) for (const l of t.lessons) if (ok(l)) for (const [z, v] of plots(t, g, l)) { const q = (m.get(z) || 0) + v; m.set(z, q > .999 ? 1 : q); } return m; };
  // 遮罩：把每一塊照濃度加起來。畫布多大：顯示的大小 × 裝置倍率（最多 1.5），不超過原圖
  const cut = (g, list) => { const { img, w, h, cols } = g.mask, c = canvas(w, h), x = c.getContext('2d'); x.globalCompositeOperation = 'lighter'; for (const [z, v] of list) { x.globalAlpha = v; x.drawImage(got.get(img), (z % cols) * w, Math.floor(z / cols) * h, w, h, 0, 0, w, h); } return c; };
  const fresco = (c, g) => { const w = Math.round(Math.min(last.w * Math.min(devicePixelRatio || 1, 1.5), got.get(g.lit).naturalWidth)), h = Math.round((w * last.h) / last.w); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; return (i, how = 'source-over', a = 1) => { x.globalCompositeOperation = how; x.globalAlpha = a; x.drawImage(i, 0, 0, w, h); }; };
  const blank0 = (c) => { c.width = c.height = 0; };   // 釋放畫布
  function rinse() { [lit, glow].forEach(blank0); $$('.was').forEach((e) => e.remove()); glow.className = ''; dyes = new Map(); lamp = new Map(); wash.key = wash.img = look.key = look.ink = ''; clearTimeout(look.t); }
  // 上色的那一層。ms＝慢慢上色；ok＝哪些課算過了
  function wash(ms = 0, ok = isDone) {
    const g = last && cur ? last.art : null, m = dyed(g) ? tones(byId(cur), g, ok) : new Map(), list = [...m].sort((a, b) => a[0] - b[0]), key = JSON.stringify([g && g.img, list, list.length && [last.w, last.h, devicePixelRatio]]);
    if (wash.key === key) return; if (wash.img !== (g && g.img)) { rinse(); wash.img = g && g.img; }
    if (list.length && !dry(g)) { dye(g).then((y) => { if (y && last && last.art === g && wash.img === g.img) wash(500); }); return; }   // 上色圖還在路上：先玩線稿，到了再淡入
    $$('.was').forEach((e) => e.remove()); wash.key = key; dyes = m; const slow = ms && !still() && list.length; let was = null;
    if (slow && lit.width) { was = canvas(lit.width, lit.height); was.className = 'was'; was.getContext('2d').drawImage(lit, 0, 0); lit.before(was); }   // 原本上色的先墊在底下，新的蓋上去才不會閃
    if (!list.length) blank0(lit); else { const put = fresco(lit, g), i = got.get(g.lit); if (list.length < new Set(Object.values(g.zones).flat()).size || list.some((q) => q[1] < 1)) { put(cut(g, list)); put(i, 'source-in'); } else put(i); inked.lit++; }
    shade(slow ? ms : 0); if (slow) lit.animate([{ opacity: 0 }, { opacity: 1 }], { duration: ms, easing: 'ease-in-out' }).finished.then(() => was && was.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300, fill: 'forwards' }).finished).catch(() => 0).then(() => was && was.remove());
  }
  // 現在該暫時亮哪幾塊：剛過關的（look.now）→ 滑鼠停的關卡 → 開著的卡片 → 鍵盤停的
  const spotOf = (e) => { const n = e && e.closest && e.closest('.node[data-l]'); return n ? n.dataset.l : ''; };
  function aimed(g) {
    const m = new Map(), add = (z, v) => m.set(z, Math.max(m.get(z) || 0, v)); for (const c of look.now || [hot || (!$('#card').hidden && spotOf(opener)) || (keys && spotOf(document.activeElement)) || '']) {
      const l = topicNow().lessons.find((x) => x.code === c), p = l ? plots(topicNow(), g, l) : [], top = p.reduce((a, q) => (q[1] > a[1] + .001 ? q : a), [-1, 0]); p.forEach((q) => add(q[0], q[2] === top[2] ? 1 : q[1]));   // 主要的那塊整塊亮，邊上沾到的照比例
    }
    return [...m].sort((a, b) => a[0] - b[0]);
  }
  function look() {
    const g = last && cur ? last.art : null, list = dyed(g) ? aimed(g) : [], key = list.length ? JSON.stringify([g.img, last.w, list]) : ''; if ((look.key || '') === key) return; look.key = key; clearTimeout(look.t);
    if (glow.classList.contains('on')) { look.off = performance.now(); lamp = new Map(); shade(200); } glow.classList.remove('on'); if (!key) return;
    const go = () => { if (look.key !== key || !last || last.art !== g) return; if (!dry(g)) { dye(g).then((y) => y && go()); return; } if (look.ink !== key) { soak(g, list); look.ink = key; } glow.classList.toggle('slow', !!look.now); glow.classList.add('on'); lamp = new Map(list); shade(look.now ? 1200 : 250); };
    look.t = setTimeout(go, look.ink === key ? 0 : Math.max(40, 210 - performance.now() + (look.off || 0)));   // 換一塊：等前一塊退掉再畫，只是滑過去的不畫
  }
  // 暫時亮的那一塊：上色圖自己乘自己，線和顏色都加深；邊緣一圈再深一點，像水彩顏料堆在邊上。用圖自己的顏色加深，白紙的地方看不到線
  function soak(g, list) {
    const put = fresco(glow, g), i = got.get(g.lit), m = cut(g, list.filter((q) => q[1] === 1)), W = glow.width >> 1, H = glow.height >> 1, pen = (c) => { const x = c.getContext('2d'); return (p, how, n = 1) => { x.globalCompositeOperation = how; for (; n--;) x.drawImage(p, 0, 0, W, H); return c; }; };
    put(i); put(i, 'multiply', DEEP); put(cut(g, list), 'destination-in');
    // 遮罩只有邊緣是半透明的。乘自己幾次再加倍，半透明的地方就變陡；陡一點的減掉更陡的，剩下中間細細一圈
    const steep = (n) => { const c = canvas(W, H), p = pen(c); p(m, 'source-over'); p(m, 'destination-in', n - 1); return p(c, 'lighter', 3); }, edge = steep(3), ring = canvas(W, H), q = pen(ring); pen(edge)(steep(5), 'destination-out'); q(i, 'source-over'); q(i, 'multiply', 2); q(edge, 'destination-in'); put(ring, 'source-over', .6); inked.glow++;
  }
  // 會動的小塊跟著那一塊換：--on＝上色那排露出多少，--deep＝暫時亮
  function shade(ms = 0) { $('#life').style.setProperty('--ms', ms + 'ms'); $$('#life [data-z]').forEach((e) => { const b = lamp.get(+e.dataset.z) || 0, a = Math.max(dyes.get(+e.dataset.z) || 0, b); e.style.setProperty('--on', a.toFixed(3)); e.style.setProperty('--deep', (b * DEEP).toFixed(3)); e.classList.toggle('on', a > .005); e.classList.toggle('full', a > .995); }); }

  // 路切成一串點，先算好每一點離起點多遠，之後查表
  function track(p) {
    const Q = [], S = [0]; for (let i = 0; i < p.length - 1; i++) { const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c; for (let k = i ? 1 : 0; k <= 30; k++) { const t = k / 30, u = 1 - t; Q.push([0, 1].map((j) => u * u * u * b[j] + 3 * u * u * t * (b[j] + (c[j] - a[j]) / 6) + 3 * u * t * t * (c[j] - (e[j] - b[j]) / 6) + t * t * t * c[j])); } }
    for (let i = 1; i < Q.length; i++) S.push(S[i - 1] + Math.hypot(Q[i][0] - Q[i - 1][0], Q[i][1] - Q[i - 1][1]));
    return { len: S.at(-1), at(d) { d = clamp(0, d, this.len); let l = 1, h = S.length - 1; while (l < h) { const m = (l + h) >> 1; if (S[m] < d) l = m + 1; else h = m; } const k = (d - S[l - 1]) / (S[l] - S[l - 1] || 1); return { x: Q[l - 1][0] + (Q[l][0] - Q[l - 1][0]) * k, y: Q[l - 1][1] + (Q[l][1] - Q[l - 1][1]) * k }; } };
  }

  // ---------- 每樣東西的格子 [左, 上, 邊長] 放哪：同一種東西的各種狀態共用一格，換圖才不會跳 ----------
  // 石台：台面的中心在圖的正中央，底座落在路上（y 往上 FACE 才是台面）。小怪和螃蟹：腳在格子高度的 FOOT，小怪踩在台面中心
  const mid = (b) => (b[0] + b[2]) / 2, FACE = .26, FOOT = .8, cellOf = {
    stone: (x, y, z) => { const c = 1.348 * z; return [x - c / 2, y - FACE * z - c / 2, c]; },
    mon: (k, x, y, z) => { const b = ink(k + '-idle'), c = Math.min((.96 * z) / (b[2] - b[0]), (1.06 * z) / (b[3] - b[1])); return [x - c / 2, y - FACE * z - FOOT * c, c]; },
    chest: (x, y, z) => { const b = ink('chest-off'), c = Math.min((1.3 * z) / (b[2] - b[0]), (1.3 * z) / (b[3] - b[1])); return [x - c * mid(b), y + .5 * z - c * b[3], c]; },
    portal: (x, y, z) => { const b = ink('portal-idle'), c = Math.min((1.75 * z) / (b[2] - b[0]), (1.95 * z) / (b[3] - b[1])); return [x - c * mid(b), y - c * b[3], c]; },   // 出口的 x、y 是底部中間
    boat: (x, y, z) => { const b = ink('boat-idle'), c = Math.min((2.5 * z) / (b[2] - b[0]), (2.3 * z) / (b[3] - b[1])); return [x - c * mid(b), y - c * b[3], c]; },
    crab: (x, y, z) => { const c = CRAB * z; return [x - c / 2, y - FOOT * c, c]; },
  }, CRAB = 1.77;
  const inkAt = (n, c, flip) => { const b = ink(n); return flip ? R(c[0] + (1 - b[2]) * c[2], c[1] + b[1] * c[2], c[0] + (1 - b[0]) * c[2], c[1] + b[3] * c[2]) : R(c[0] + b[0] * c[2], c[1] + b[1] * c[2], c[0] + b[2] * c[2], c[1] + b[3] * c[2]); };
  const label = (l) => l.short || l.title.split('：')[0] || l.id;   // 地圖上寫的課名：短名（上線/地圖設定.json），沒填就是冒號前面那段。跟 mindmap/progress.js 的 name 同一個規則，檢查腳本會對
  const goalName = (t) => (t.borrow ? '搭船去別座島' : '主題成果');
  // 路線上完幾課：每座島的上排和大地圖都有。上排寬的時候多一排小石子，一課一顆
  function trek(n) { const all = routeLive(), ok = all.filter((c) => P.pass.has(c)).length, pips = n.id === 'trek' && !narrow() && all.length <= 18; n.hidden = !all.length; if (all.length) { n.innerHTML = `<b>${RN('我')}</b>${pips ? `<span class="pips">${all.map((c) => `<i class="${P.pass.has(c) ? 'on' : c === P.next ? 'now' : ''}"></i>`).join('')}</span>` : ''}<span>${ok < all.length ? `上完 ${ok}／${all.length} 課` : `${ok} 課都上完了`}</span>`; n.setAttribute('aria-label', `${RN('我')}上完 ${ok} 課，一共 ${all.length} 課`); } }
  // 照路線走的人，路線外面的課不催（石台還在，想上就點）
  const nextIn = (t) => { const go = todo(t).filter((l) => !guided() || ROUTE.includes(l.code) || fresh.has(l.code)); return go.find((l) => fresh.has(l.code)) || go.find((l) => l.code === P.next) || go.find((l) => !l.side) || go[0] || null; };   // 剛過、動畫還沒播的先算還沒過：小怪倒下之前螃蟹不能走

  const tally = (t, most) => { const lv = t.lessons.filter((l) => l.live), n = most ? lv.length : lv.filter(isDone).length; return !lv.length ? '課程準備中' : n ? `會了 ${n}／${lv.length} 課` : `${lv.length} 課可以上`; };

  // ---------- 小地圖：路是固定的，課照數量平均排上去；必修在路上，選修在路邊 ----------
  const roomy = new Map(), aloft = new Set(), snug = new Set();   // 哪條路、哪種畫面要放大幾倍、課名要縮小；哪些矮手機的木牌要留在圖的上面（往上捲才看到），不然會站到路上、擠掉課
  function region(calm) {
    const r = byId(cur), t = r.topics[topic], art = grid(pick(cur)), up = art.ratio < 1, VW = $('#region').clientWidth, VH = innerHeight, hd = hud(), lot = deal(r, art);
    // 圖鋪滿畫面，上下可以裁掉一點（橫圖 26%、直圖 13%）；還是放不下就讓它往下捲
    const keep = up ? .87 : .74, rk = [t.id, VW, VH, art.img, settled].join(), grow = roomy.get(rk) || 1, high = VH < 600 || aloft.has(rk), h = Math.max(VH, VW / art.ratio, up ? 860 : 600) * grow, w = h * art.ratio, left = (VW - w) / 2, long = h * keep > VH + (up ? 16 : 50), clip = long ? h * keep : VH, top = (clip - h) / 2, px = ([x, y]) => [(x * w) / 100, (y * h) / 100];
    const st = $('#stage'), box = $('#region'); st.style.cssText = `width:${w}px;height:${h}px;left:${left}px;top:${top}px`; st.classList.toggle('none', !!art.none); box.style.setProperty('--page', art.paper || ''); $('#clip').style.height = clip + 'px'; box.classList.toggle('long', long);
    if (!art.none && $('#scene').dataset.f !== art.img) { $('#scene').dataset.f = art.img; $('#scene').src = src(art.img); } stir(art);
    $('#rname').textContent = r.name; hush();
    document.documentElement.style.setProperty('--barr', (hd.acct ? VW - hd.acct.l + 12 : 24) + 'px');
    view = R(8 - left, 0, VW - 8 - left, clip - top - 6); const base = R(hd.base.l - left - 4, hd.base.t + clip - VH - top - 6, hd.base.r - left + 6, clip - top + 40);   // 捲到最底時，外框按鈕蓋住的地方
    // 出口：漩渦和船固定站在底圖留好的地方，下面掛一塊木牌。路、課名、螃蟹都要讓開（bases）
    const h0 = h / grow, u = up ? clamp(.85, h0 / 844, 1.4) : h0 < 960 ? clamp(.85, h0 / 850, 1) : Math.min(1.8, h0 / 960), word = VW < 380 || snug.has(rk) ? 15 : 16, fs = clamp(word, (up ? word : 17.5) * u, up ? 24 : 31), b = (up ? 66 : 92) * u, k1 = up ? 1 : Math.max(1, u); st.style.setProperty('--u', k1); $('#names').style.fontSize = fs + 'px';
    const outs = [], leads = [], gone = art.exits || {}, twin = village(r) && REG.find((x) => x !== r && village(x)), dock = t.borrow && gone.boat && px(gone.boat);
    if (twin && gone.portal) {
      const name = twin.part ? twin.name : `回${twin.name}`; let [x, y] = px(gone.portal), box = inkAt('portal-idle', cellOf.portal(x, y, b)); pen.font = `${up ? 16 : 18 * k1}px ${FONT}`;
      const W = pen.measureText(name).width + (up ? 40 : 56 * k1), H = up ? 34 : 40 * k1; x += Math.max(0, view.l + 2 - Math.min(box.l, x - W / 2)) || Math.min(0, view.r - 2 - Math.max(box.r, x + W / 2));   // 很窄的手機：連牌子一起推回畫面裡
      const cell = cellOf.portal(x, y, b);
      box = inkAt('portal-idle', cell); const plate = R(x - W / 2, y - 2, x + W / 2, y - 2 + H); outs.push({ to: twin.id, name, x, y, cell, box, plate, z: b });
    }

    // 主題木牌：立在地標旁邊；上面那排按鈕底下不准放，往下推；互相擠到就讓開。直的螢幕要是還擠，只留現在這條的木牌，其他收進「其他主題」那顆鈕
    const plate = (n) => { pen.font = `${narrow() ? 16 : 18}px ${FONT}`; const f = up && pen.measureText(n).width > 118 && forms(n, 16).find((x) => x.lines.length === 2); return (f ? f.lines : [n]).map(esc).join('<br>'); };
    $('#marks').innerHTML = r.topics.map((q, i) => `<button class="mark wood${i === topic ? ' on' : ''}" type="button" data-t="${i}" aria-pressed="${i === topic}">${plate(q.name)}<small>${tally(q, true)}</small></button>${q.plain ? `<button class="why" type="button" data-w="${i}" aria-label="「${esc(q.name)}」在教什麼">?</button>` : ''}`).join('');
    const cap = 12 * k1, foot = (up ? 13 : 20 * k1) + 2, signs = $$('.mark').map((m, i) => { const s = lot[r.topics[i].id], W = m.offsetWidth, H = m.offsetHeight; m.style.minWidth = W + 'px'; m.lastChild.textContent = tally(r.topics[i]); return { m, i, W, H, home: s.at ? px(s.at) : null }; });   // 用最長的字量，過了幾課都一樣大
    const plan = (j, show) => {   // 第 j 條路、立哪幾塊木牌：算出木牌和拱門放哪，bad＝擠到了
      const id = r.topics[j].id, rd = track((art.slots[lot[id].road] || blank(r, up).slots[id]).road.map(px)), dots = [], roof = high ? view.t : view.t + clip - VH, all = rd.len; for (let d = 0; d <= all; d += 12) dots.push(rd.at(d));
      const plank = show.map((i) => ({ ...signs[i], at: signs[i].home && [...signs[i].home] })), fixP = (p) => { p.at = [clamp(view.l + p.W / 2, p.at[0], view.r - p.W / 2 - cap), Math.max(roof + p.H + cap, p.at[1])]; p.q = R(p.at[0] - p.W / 2, p.at[1] - p.H - cap, p.at[0] + p.W / 2 + cap / 2, p.at[1] + foot); };   // cap＝「?」凸出牌子的地方
      plank.forEach((p, i) => { if (!p.at) p.at = spare(p, plank.filter((q) => q.at), art, w, h, base, dots) || [view.l + p.W / 2 + i * 40, roof + p.H]; }); plank.forEach(fixP);
      for (let k = 0; k < 20; k++) { let hit = false; plank.forEach((a, i) => plank.slice(i + 1).forEach((c) => { if (!lap(a.q, c.q, 5)) return; hit = true; const x = Math.min(a.q.r, c.q.r) - Math.max(a.q.l, c.q.l) + 6, y = Math.min(a.q.b, c.q.b) - Math.max(a.q.t, c.q.t) + 6, j = x < y ? 0 : 1, s = Math.sign(c.at[j] - a.at[j]) || 1, d = (j ? y : x) / 2; a.at[j] -= s * d; c.at[j] += s * d; fixP(a); fixP(c); })); if (!hit) break; }
      // 路的盡頭：拱門和石像。撞到木牌就沿著路往回縮（最多三分之一），石像換到另一邊
      let marks = plank.map((p) => p.q); const gates = [], hang = (o) => { o.name = plates(o, ways(goalName(t), fs), { fs, walls: bases })[0]; o.solid = [o.stone, o.name].filter(Boolean); return o; };   // 名牌跟寶箱算同一塊，木牌會一起閃開
      if (dock && t.id === id) { const z = up ? b * .84 : b, c0 = cellOf.boat(dock[0], dock[1], z), q0 = inkAt('boat-idle', c0), x = Math.min(0, view.r - 2 - q0.r), cell = [c0[0] + x, c0[1], c0[2]], q = inkAt('boat-idle', cell); dock[2] = (q.l + q.r) / 2; gates.push(hang({ x: dock[2], y: (q.t + q.b) / 2, z: b, k: 1, len: all, cell, stone: q, c: 0, boat: true })); }   // 新手村 2 的盡頭是船，停在碼頭邊
      else for (let k = 1; k > .66; k -= .02) {
        const p = rd.at(all * k), cell = cellOf.chest(p.x, p.y, b), a = inkAt('chest-off', cell), e = inkAt('chest-on', cell), o = { x: p.x, y: p.y, z: b, k, len: all * k, cell, stone: R(Math.min(a.l, e.l), Math.min(a.t, e.t), Math.max(a.r, e.r), Math.max(a.b, e.b)) };
        hang(o); o.c = (1 - k) * 60 + bare(art, slim(o.stone, .2), w, h) * 12 + (o.name ? 0 : 20) + o.solid.reduce((a, q) => a + [...marks, ...bases].reduce((c, m) => c + (lap(q, m, 3) ? 25 : 0), 0) + (q.l < view.l || q.r > view.r || q.t < view.t || q.b > view.b ? 30 : 0), 0); gates.push(o);
      }
      const boss = gates.sort((a, c) => a.c - c.c)[0], holes = up ? outs.map((o) => o.box) : [];
      for (const p of plank) {   // 還是碰到的木牌往旁邊讓：上下左右挑移動最少、又不碰到別的
        const hit = () => [...boss.solid, ...holes, ...plank.filter((e) => e !== p).map((e) => e.q)].some((q) => lap(p.q, q, 3)), [x, y] = p.at; if (!hit()) continue;
        const to = [...boss.solid, ...holes].flatMap((q) => [[q.l - p.W / 2 - cap / 2 - 5, y], [q.r + p.W / 2 + 5, y], [x, q.t - foot - 5], [x, q.b + p.H + cap + 5]]).sort((e, f) => Math.hypot(e[0] - x, e[1] - y) - Math.hypot(f[0] - x, f[1] - y));
        if (!to.some((e) => { p.at = e; fixP(p); return !hit(); })) { p.at = [x, y]; fixP(p); }
      }
      marks = plank.map((p) => p.q); const bad = (narrow() && boss.k < .76) || marks.some((q, i) => boss.solid.some((e) => lap(q, e, 2)) || bases.some((c) => lap(q, c, 2)) || marks.slice(i + 1).some((c) => lap(q, c, 2)) || (narrow() && plank[i].home && Math.hypot(plank[i].at[0] - plank[i].home[0], plank[i].at[1] - plank[i].home[1]) > 150));
      return { rd, plank, marks, gates, bad };
    };
    const head = (more) => {   // 上面那排：手機多一顆「其他主題」、或任何螢幕塞不下時，地名和進度換到第二排；底邊量完，底下才開始放東西
      const c = document.body.classList, bar = $('.bar'); $('#others').hidden = !more; $('#home').hidden = !village(r); trek($('#trek')); c.remove('two'); c.toggle('two', narrow() || bar.scrollWidth > bar.clientWidth + 1);
      view.t = Math.max(...$$('.bar > button').map((e) => (e.hidden ? 0 : e.getBoundingClientRect().bottom)), c.contains('two') ? $('#rname').getBoundingClientRect().bottom : 0, hd.acct ? hd.acct.b : 0) + 6 - top;
    };
    // 矮手機：主題木牌被上面那排往下推，會壓到漩渦的頂；漩渦往下挪一點（最多 18）
    if (up && outs.length) head(false);
    for (const o of up ? outs : []) { const p = signs[topic], x = p && p.home && clamp(view.l + p.W / 2, p.home[0], view.r - p.W / 2 - cap), low = x == null ? 0 : Math.max((high ? view.t : view.t + clip - VH) + p.H + cap, p.home[1]) + foot + 3, d = Math.min(18, low - o.box.t); if (d > 0 && x - p.W / 2 < o.box.r && x + p.W / 2 > o.box.l && o.y > low) { o.y += d; o.cell = cellOf.portal(o.x, o.y, b); o.box = inkAt('portal-idle', o.cell); o.plate = R(o.plate.l, o.plate.t + d, o.plate.r, o.plate.b + d); } }
    const bases = [base, ...outs.flatMap((o) => [o.box, o.plate])];
    // 排版只看課表和畫面，不看進度：能上的課都當成還沒過，小怪和旗子的位置都留著。排好就記起來，過關、插旗、換下一課都不會搬家
    const lv = t.lessons.filter((l) => l.live), some = lv.length > 0, nth = new Map([...lv.filter((l) => !l.side).map((l, i) => [l.code, i + 1]), ...lv.filter((l) => l.side).map((l) => [l.code, '選'])]), first = lv.find((l) => !l.side) || lv[0], text = (o) => (o.more ? `還有 ${o.more.length} 課` : label(o.l)), key = JSON.stringify([rk, grow, word, high, hd.base, hd.acct]);
    const make = () => {
    head(false); const every = signs.map((_, i) => i), few = every.length > 1 && (up || VH < 480) && (signs.reduce((a, p) => a + p.W * p.H, 0) > VW * (hd.base.t - view.t - top) * .2 || every.some((j) => plan(j, every).bad)); if (few) head(true);
    const { rd, plank, marks, gates } = plan(topic, few ? [topic] : every); road = rd;
    // 路佔掉哪裡（每格 4px，1＝不是路）：名字和選修都不能碰到路
    const lane = (len) => { const cols = Math.ceil(w / 4), rows = Math.ceil(h / 4), k = (21 * u) / 4, a = Array.from({ length: rows }, () => new Uint8Array(cols).fill(1)); for (let d = 0; d <= len; d += 5) { const p = rd.at(d), x = p.x / 4, y = p.y / 4; for (let j = Math.max(0, Math.floor(y - k)); j < Math.min(rows, y + k); j++) for (let i = Math.max(0, Math.floor(x - k)); i < Math.min(cols, x + k); i++) if ((i + .5 - x) ** 2 + (j + .5 - y) ** 2 < k * k) a[j][i] = 0; } return { cols, rows, a, sum: sums(a) }; };
    const paper = (len, walls) => ({ fs, walls, lane: lane(len) }), inside = (q) => q.l > view.l && q.r < view.r && q.t > view.t && q.b < view.b;
    const big = b / 2, tight = (q, d) => marks.some((m) => lap(q, m, d)), boss = gates.find((o) => o.c < gates[0].c + 14 && o.name && !o.solid.some((q) => tight(q, 3))) || gates[0]; if (boss.name && tight(boss.name, 2)) boss.name = null;
    boss.hit = R(boss.x - big, boss.y - big, boss.x + big, boss.y + big); const L = (road.len = boss.len), walls = [...marks, ...bases], solid = [...walls, ...boss.solid], sheet = paper(L, solid);

    // 關卡石、小怪、旗子各佔多大；主路的還要站得下一隻螃蟹（過關以後牠可能站上來）
    const kind = new Map(lv.map((l) => [l.code, 'mon' + 'abc'[(t.borrow ? ALL.get(l.code).t.lessons.filter((x) => x.live).findIndex((x) => x.code === l.code) : lv.indexOf(l)) % 3]]));   // 借來的課守的是同一隻小怪
    const body = (o) => { const z = o.z, k = kind.get(o.l.code), e = Math.max(22, z / 2); o.cell = cellOf.stone(o.x, o.y, z); o.base = o.stone = inkAt('node-on', o.cell); o.solid = [o.base]; if (k && !o.more) { o.kind = k; o.mcell = cellOf.mon(k, o.x, o.y, z); o.solid.push(inkAt(k + '-idle', o.mcell), inkAt('node-done', o.cell)); if (!o.side) o.solid.push(Object.assign(inkAt('crab-idle', cellOf.crab(o.x, o.y, z)), { room: true })); } o.hit = R(o.x - e, o.y - e, o.x + e, o.y + e); o.hit.soft = true; return o; };
    const near = (len) => { const a = road.at(len), p = road.at(Math.min(L, len + 2)), q = road.at(Math.max(0, len - 2)), m = Math.hypot(p.x - q.x, p.y - q.y) || 1; return { x: a.x, y: a.y, nx: -(p.y - q.y) / m, ny: (p.x - q.x) / m, len }; };
    const req = t.lessons.filter((l) => !l.side), side = t.lessons.filter((l) => l.side);
    // 一樣東西＝{ o 石台, n 名字, g 螃蟹和牠的話（第一課前面一定留）}，all＝連碎石一共佔到哪。clash＝兩樣東西打架：疊在一起、名牌碰到別人的石台、兩塊名牌黏在一起、碎石踩到別的
    const dot = (q, [x, y]) => x > q.l - 9 * u && x < q.r + 9 * u && y > q.t - 7 * u && y < q.b + 7 * u, flat = (e) => [...e.o.solid, e.o.hit, e.n, e.g && e.g.box, e.g && e.g.talk].filter(Boolean);
    const wrap = (e) => { const a = flat(e); for (const [x, y] of e.o.trail || []) a.push(R(x, y, x, y)); e.all = R(Math.min(...a.map((q) => q.l)), Math.min(...a.map((q) => q.t)), Math.max(...a.map((q) => q.r)), Math.max(...a.map((q) => q.b))); return e; };
    let clear = 0; const rude = (p, q) => (p.n && (q.o.solid.some((e) => !e.room && lap(p.n, e, clear)) || (q.n && lap(p.n, q.n, 5 * u)))) || (p.g && [p.g.box, p.g.talk].some((c) => c && (lap(c, q.o.hit, 2) || (q.n && lap(c, q.n, 3)) || q.o.solid.some((e) => lap(c, e, 2))))) || (p.o.trail && p.o.trail.some((d) => flat(q).some((e) => dot(e, d))));
    const clash = (a, c) => !!lap(a.all, c.all, 34 * u) && (!!lap(a.o.hit, c.o.hit) || a.o.solid.some((e) => c.o.solid.some((f) => lap(e, f, 2))) || rude(a, c) || rude(c, a));

    // s＝主路石台多大。能上的課先挑：每一課列出「石台和名字都放得下」的位置，再挑互相不打架、最平均的一組；準備中的排進剩下的空位；排不下的收成「還有 N 課」
    const lay = (s, room, mute, deep) => {
      clear = room * u; const z = s * .7, free = (o) => o.hit.l > view.l - 4 && o.hit.r < view.r + 4 && !o.solid.some((q) => !inside(q) || walls.some((c) => lap(q, c, 2))), keep = (aim, n) => [...solid, ...(aim && aim !== boss ? [...aim.solid, aim.hit] : []), ...(n ? [n] : [])], heavy = (a) => a.map((q) => [q, 3000]), tell = (g, aim, n) => (mute ? g : { ...g, talk: talk(g.box, short, heavy(keep(aim, n))).q }), guide = (aim, n) => stand(aim, s, keep(aim, n), short, heavy(keep(aim, n)));
      const gate = wrap({ o: boss, n: boss.name, g: some ? null : tell(guide(null)) }), named = (o, more) => plates(o, ways(text(o), fs), sheet).slice(0, o.l === first ? 1 : 3).flatMap((n) => { const g = o.l === first ? guide(o, n) : null; return g && g.hit ? [] : [wrap({ ...more, o, n, g: g && tell(g, o, n), c: more.c + n.c })]; }).filter((e) => !clash(gate, e));

      // 主路：先平均分，螃蟹也佔一格（第一課前面；沒課可上就站路口）
      const can = [], any = []; for (let d = L * (req.length > 8 ? .04 : .085); d < L - (boss.boat ? 14 * u : b * .7); d += 9) { any.push(d); const o = body({ l: req[0] || t.lessons[0], z: s, ...near(d) }); if (bare(art, slim(o.stone, .3), w, h) < .13 && free(o) && !clash(gate, wrap({ o }))) can.push(d); }
      const use = can.length > 4 ? can : any, row = req.map((l) => ({ l })), i0 = some ? row.findIndex((e) => e.l === first) : 0; if (i0 >= 0) row.splice(i0, 0, {});
      const m = Math.max(0, 6 - row.length) * .2, step = Math.max(1, row.length - 1 + 2 * m), pace = s * 1.2; row.forEach((e, i) => { e.i = i; e.d = use[Math.round(((i + m) / step) * (use.length - 1))]; });
      // 選修：小一點，站在路的外側。碎石從路邊直直走過去，一路都要是草地、不能再碰到路
      const seat = [], scout = () => { for (let g = 0; g < 40; g++) { const q = near(L * (.03 + (.95 * g) / 39)); for (const dir of [1, -1]) for (let D = 24 * u; D < s * 5.2; D += 7) {
        const x = q.x + q.nx * dir * D, y = q.y + q.ny * dir * D, turf = art.cell[Math.floor((y / h) * art.rows)]; if (!turf || !turf[Math.floor((x / w) * art.cols)] || (D > 30 * u && !(sheet.lane.a[Math.floor(y / 4)] || [])[Math.floor(x / 4)])) break;
        if (D < z * .6 + 21 * u) continue; const e = inkAt('node-on', cellOf.stone(x, y, z)); if (!inside(e) || bare(art, slim(e, .3), w, h) > .1 || bare(sheet.lane, slim(e, .1), w, h) > 0 || solid.some((f) => lap(e, f, 3))) continue; seat.push({ x, y, q, D, dir, g: g / 39, crowd: way.reduce((a, p) => a + ((p.x - x) ** 2 + (p.y - y) ** 2 < (85 * u) ** 2), 0) });
      } } }; if (side.length) scout();
      const sit = (l, p) => { const o = body({ l, side: true, z, x: p.x, y: p.y, q: p.q, len: p.q.len, trail: [] }); for (let d = 25 * u, i = 0; d < p.D - z * .4; d += 12.5 * u, i++) { const k = i % 2 ? 1.6 : -1.6; o.trail.push([p.q.x + p.q.nx * p.dir * d + k * p.q.ny, p.q.y + p.q.ny * p.dir * d - k * p.q.nx]); } return free(o) && !o.trail.some((d) => solid.some((q) => dot(q, d))) ? o : null; };
      const seats = (l, all) => { const at = side.includes(l) ? (side.indexOf(l) + .5) / side.length : .6; return seat.map((p) => { let room = NONE ** 2; for (const { o } of all) room = Math.min(room, (o.x - p.x) ** 2 + .81 * (o.y - p.y) ** 2); room = Math.sqrt(room); return { p, sc: room < s * .95 ? -NONE : Math.min(room, s * 2.6) - Math.abs(p.g - at) * s * 1.6 - (p.D / s) * 8 - p.crowd }; }).filter((e) => e.sc > -NONE).sort((a, c) => c.sc - a.sc); };

      // 能上的課：一課一課加，每一步留下最好的幾組；真的放不下才少一課（第一課一定留、後面的先少）
      const jobs = row.filter((e) => e.l && e.l.live).map((e) => ({ l: e.l, i: e.i, list: () => { const go = (ds) => ds.flatMap((d) => { const o = body({ l: e.l, z: s, ...near(d) }); return free(o) ? named(o, { i: e.i, d, c: (Math.abs(d - e.d) / (L / step)) * 24 }) : []; }), by = (d) => Math.abs(d - e.d) < (L / step) * 1.6, a = go(use.filter(by)); return a.length > 2 ? a : a.concat(go(use.filter((d) => !by(d)))); } })).concat(side.filter((l) => l.live).map((l) => ({ l, i: row.length, list: () => seats(l, [gate]).slice(0, 90).flatMap(({ p }, k) => { const o = sit(l, p); return o ? named(o, { d: p.g * L, c: k * .6 }) : []; }) })));
      const wide = jobs.length > 8 ? 8 : deep ? 60 : 40; let beam = [{ c: 0, set: [gate], miss: [] }];
      for (const { l, i, list } of jobs) {
        const opts = list().sort((a, c) => a.c - c.c), next = [];
        for (const st of beam) {
          const tried = new Set(), prev = i < row.length ? st.set.filter((q) => q.i != null).at(-1) : null;
          for (const e of opts) { const tag = Math.round(e.d / s); if (tried.has(tag) || (prev && e.d < prev.d + pace) || st.set.some((q) => clash(q, e))) continue; tried.add(tag); next.push({ c: st.c + e.c + (prev ? Math.max(0, (i - prev.i) * pace - e.d + prev.d) / s * 8 : 0), set: [...st.set, e], miss: st.miss }); if (tried.size > (deep ? 24 : 7)) break; }
          next.push({ c: st.c + (l === first ? 2000 : 400 - i), set: st.set, miss: [...st.miss, l] });
        }
        next.sort((a, c) => a.c - c.c); if (deep) { const seen = new Map(); beam = next.filter((q) => { const at = q.set.at(-1), k = `${q.miss.length}|${at.d == null ? '' : Math.round(at.d / s)}`, n = (seen.get(k) || 0) + 1; seen.set(k, n); return n <= 3; }).slice(0, wide); } else beam = next.slice(0, wide);   // deep：最後一課停在同一個地方的只留三組，不然前面幾課靠得太開的排法會把名額佔滿，後面的課就沒路可走
      }
      if (mute) { const e = beam[0].set.find((q) => q.g); if (e) { e.g.talk = talk(e.g.box, short, heavy([...solid, ...beam[0].set.flatMap(flat)])).q; wrap(e); } }   // 話等課名都排好再找空地
      const { set, miss: rest } = beam[0], okay = (e) => !set.some((q) => clash(q, e)), live = rest.length;
      for (let i = 0; i < row.length; i++) {   // 準備中的主課：前後兩課中間還放得下的位置，平均排開
        const run = []; let j = i; while (j < row.length && !(row[j].l && row[j].l.live)) { if (row[j].l) run.push(row[j]); j++; } if (!run.length) continue; const on = set.filter((q) => q.i != null), a = on.filter((q) => q.i < i).at(-1), c = on.find((q) => q.i >= j), d0 = a ? a.d : use[0] - pace, d1 = c ? c.d : use.at(-1) + pace;
        const ok = use.filter((d) => d >= d0 + pace && d <= d1 - pace).map((d) => ({ d, o: body({ l: run[0].l, z: s, ...near(d) }) })).filter((q) => free(q.o) && okay((q.e = wrap({ o: q.o })))), more = Array(ok.length + 1).fill(0), after = (d) => { const k = ok.findIndex((q) => q.d >= d + pace); return k < 0 ? 0 : more[k]; }; for (let k = ok.length - 1; k >= 0; k--) more[k] = Math.max(more[k + 1], 1 + after(ok[k].d));
        let last = -NONE; const n = Math.min(run.length, more[0]), from = a ? a.d : ok.length && ok[0].d - (d1 - ok[0].d) / (n + 1), pick = (k) => ok.filter((q) => q.d >= last + pace && after(q.d) >= n - k - 1 && okay(q.e)).sort((p, q) => Math.abs(p.d - from - ((k + 1) * (d1 - from)) / (n + 1)) - Math.abs(q.d - from - ((k + 1) * (d1 - from)) / (n + 1)))[0];
        run.forEach((e, k) => { const q = k < n && pick(k); if (q) { last = q.d; set.push(wrap({ d: q.d, i: e.i, o: body({ ...q.o, l: e.l }) })); } else rest.push(e.l); }); i = j - 1;
      }
      side.filter((l) => !l.live).forEach((l) => { for (const { p } of seats(l, set)) { const o = sit(l, p), e = o && wrap({ o }); if (e && okay(e)) { set.push(e); return; } } rest.push(l); });
      if (rest.length) {   // 哪一顆變成「還有 N 課」：先挑準備中、排後面、旁邊寫得下字的
        const list = set.slice(1).filter((e) => e.o.l !== first && (live || !e.o.l.live)).sort((a, c) => !!a.o.l.live - !!c.o.l.live || c.o.len - a.o.len);
        for (const e of list) if (!list.done) { const o = body({ ...e.o, more: [e.o.l, ...rest] }), others = set.filter((q) => q !== e), n = plates(o, ways(text(o), fs), sheet).find((n) => !others.some((q) => clash(q, wrap({ o, n })))); if (n) { set[set.indexOf(e)] = { ...e, o, n }; list.done = true; } }
        if (!list.done) { if (!seat.length) scout(); const l = rest[0]; for (const { p } of seats(l, set).slice(0, 80)) { const o0 = sit(l, p), o = o0 && body({ ...o0, more: rest.slice() }), n = o && plates(o, ways(text(o), fs), sheet).find((n) => okay(wrap({ o, n }))); if (n) { set.push(wrap({ o, n })); list.done = true; break; } } }   // 路上一顆都擠不進去：站到路邊
      }
      const names = set.filter((e) => e.n).map((e) => ({ ...e.n, id: e.o === boss ? 'boss' : e.o.more ? 'more' : e.o.l.code }));
      return { s, names, rest, lost: live, spots: set.slice(1).map((e) => e.o), crab: (set.find((e) => e.g) || {}).g || guide(null), miss: live || (rest.length && !set.some((e) => e.o.more)), bad: live * 1000 + (rest.length - live) * 10 + (rest.length && !set.some((e) => e.o.more) ? 60 : 0) + names.reduce((a, n) => a + (n.id === 'boss' ? 0 : n.cut ? 2 : n.lines.length > 1 ? 1 : 0), 0) };   // 盡頭的名字先排好了，石頭縮小也不會變，不算
    };
    patch = (q) => bare(art, q, w, h); const far = [...r.topics, ...REG].filter((q) => (q.topics || [q]).some((x) => x.lessons.some((l) => l.live))).map((q) => q.name).sort((a, c) => c.length - a.length)[0] || '', short = measured(some ? ['下一課<br>在這裡。', '走這邊。'] : [`回大地圖去<br>「${soft(far)}」。`, '回大地圖。']);   // 替短的說法留位置就好；要去的地方會變，用最長的名字量
    // 擠不下就把石頭縮小一點再排，挑最不擠的；能上的課還是少了，才把螃蟹說話的位置也讓出來。超過 8 課一定會收起幾課，試一輪就好
    const way = []; for (let d = 0; d <= L; d += 12) way.push(road.at(d));
    const lo = (up ? 34 : 38) * Math.min(1, u), most = clamp((up ? 34 : 42) * u, (L / (req.length + 1)) * .61, (up ? 46 : 68) * u), sizes = [1, .9, .8, .7, .6].map((k) => Math.max(lo, most * k)).filter((v, i, a) => !i || v < a[i - 1] - .4), t0 = performance.now(); let put = null;
    const tries = lv.length > 8 ? [[4]] : [[4], [2.5, true]];
    for (const [room, mute] of tries) if (!put || put.miss) for (const s of !put ? sizes.filter((_, i) => !up || i % 2 === 0) : up && !mute ? sizes : sizes.slice(-2)) { const p = lay(s, room, mute); if (!put || p.bad < put.bad) put = p; if (!put.bad) break; }
    if (put.lost && lv.length <= 8) for (const s of sizes.slice(-3)) { const p = lay(s, 4, false, true); if (p.bad < put.bad) put = p; if (!put.lost) break; }   // 還是有能上的課擠不進去：換一種留法再找一次
    for (const o of outs) {   // 從路上最近、又不壓到關卡的地方，鋪一條碎石到漩渦
      let best = null; for (let d = 0; d <= L; d += 10) { const p = road.at(d), D = Math.hypot(p.x - o.x, p.y - o.y) + (put.spots.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < q.z * .7) ? 60 : 0); if (!best || D < best.D) best = { D, p }; }
      const { p } = best, D = Math.hypot(o.x - p.x, o.y - p.y); for (let d = 22 * u, i = 0; d < D - 8 * u; d += 12.5 * u, i++) { const k = i % 2 ? 2.4 : -2.4, x = p.x + ((o.x - p.x) * d) / D + k, y = p.y + ((o.y - p.y) * d) / D + k; if (!put.spots.some((q) => q.solid.some((e) => dot(e, [x, y]))) && !o.trailHit) leads.push([x, y]); }
    }
    return { few, rd, plank, marks, boss, req: req.length, ...put, trail: put.spots.flatMap((o) => o.trail || []).concat(leads), ms: Math.round(performance.now() - t0) };
    };
    if (!kept.has(key)) { if (kept.size > 40) kept.clear(); const p = make(); if (p.lost && up && !high && VH < 720) { aloft.add(rk); return region(calm); } if (p.lost && up && word > 15) { snug.add(rk); return region(calm); } if (p.lost && lv.length <= 8 && grow < 1.39) { roomy.set(rk, grow + .13); return region(calm); } kept.set(key, p); }   // 能上的課排不下：手機先把課名縮成窄手機用的 15px，還是不行，圖放大一點再排（石台和字不變大），不夠就往下捲
    const { few, rd, plank, marks, boss, req, s, spots, names, rest, crab, trail, ms } = kept.get(key), won = t.borrow ? !routeLeft().length : P.won.has(t.id), L = boss.len; head(few); road = rd; patch = (q) => bare(art, q, w, h);
    signs.forEach((p) => { const q = plank.find((e) => e.i === p.i); p.m.hidden = !q; const y = $(`.why[data-w="${p.i}"]`); if (y) y.hidden = !q; if (q) { p.m.style.left = q.at[0] + 'px'; p.m.style.top = q.at[1] + 'px'; if (y) { y.style.left = q.at[0] + p.W / 2 - 6 * k1 + 'px'; y.style.top = q.at[1] - p.H + 'px'; } } });
    for (const o of spots) { o.st = o.more ? 'more' : state(o.l); o.stone = inkAt(o.st === 'done' ? 'node-done' : 'node-on', o.cell); o.mon = o.st === 'on' ? inkAt(o.kind + '-idle', o.mcell) : null; }   // 小怪還是旗子

    // 路是主角：整條粉色，過了終點就不畫。還沒走的是淡粉加圓點，走過的整段填滿
    const trace = (to) => { let s = ''; for (let d = 0; d < to; d += 7) { const p = road.at(d); s += `${s ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; } return s; }, been = Math.max(0, ...spots.filter((o) => o.st === 'done' && !o.side).map((o) => o.len)), svg = $('#roads'), inks = (s, list) => list.map(([c, k]) => `<path class="${c}" d="${s}" stroke-width="${k * u}"/>`).join('');
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`); svg.innerHTML = inks(trace(L), [['lie', 34], ['rim', 28], ['way', 22], ['dot', 6.5]]) + (been ? inks(trace(been), [['been', 22]]) : ''); svg.style.setProperty('--gap', 17 * u);

    const want = nextIn(t), next = spots.find((o) => (o.more || [o.l]).includes(want)), aim = next || (some ? boss : null), far = (o) => Math.abs(o.len - aim.len) + (o.len > aim.len ? 1e4 : 0), full = [...marks, ...bases, ...names, boss.stone, ...spots.flatMap((o) => [...o.solid.filter((q) => !q.room), o.hit])];   // room＝替螃蟹留的位置，畫面上沒有東西
    dodge = [...marks, ...bases, boss.stone, ...spots.flatMap((o) => (o.st === 'off' ? [] : [...o.solid, o.hit]))].map((q) => [q, 3000]).concat(names.map((q) => [q, 0, isDone({ code: q.id })]), spots.flatMap((o) => (o.st === 'off' ? o.solid.map((q) => [q, 200, true]) : []))); const to = lead(); hero = stand(aim, s, full, measured(to.room || to.say), dodge, spots.filter((o) => o.st === 'done' && !o.side).sort((a, c) => far(a) - far(c))[0], to.ahead && measured(to.ahead)); const lost = hero.hit; if (lost) hero = { ...crab, far: true }; if (hero.on) dodge = dodge.filter(([q]) => q !== hero.on.hit); hero.topic = t.id; hero.aim = next ? 'next' : aim ? 'boss' : null;   // lost＝真的沒地方站才回路口
    const lit = !aim ? '' : aim === boss ? 'boss' : aim.more ? 'more' : aim.l.code, mine = (id) => spots.some((o) => !o.more && o.l.code === id && o.st === 'done');   // lit＝現在該去的那一塊名牌
    $('#names').innerHTML = (next ? ((q) => `<i class="halo" style="left:${q.l.toFixed(1)}px;top:${q.t.toFixed(1)}px;width:${(q.r - q.l).toFixed(1)}px;height:${(q.b - q.t).toFixed(1)}px"></i>`)(next.stone) : '') + names.map((q) => `<span class="nm${lit === q.id ? ' now' : ''}${mine(q.id) ? ' done' : ''}" data-n="${q.id}" style="left:${q.l.toFixed(1)}px;top:${q.t.toFixed(1)}px;width:${(q.r - q.l).toFixed(1)}px;height:${(q.b - q.t).toFixed(1)}px">${nth.has(q.id) ? `<b>${mine(q.id) ? '' : nth.get(q.id)}</b>` : ''}<span>${q.lines.map(esc).join('<br>')}</span></span>`).join('');
    pave(w, h, trail, u);

    const named = new Set(names.map((q) => q.id)), nodes = $('#nodes'), zi = (y) => 3 + Math.round((20 * y) / h);
    const tip = (id, x, tx, on) => { if (named.has(id)) return ''; pen.font = `16px ${FONT}`; const W = (pen.measureText(tx).width / 2 + 24) * k1; return `<span class="tip wood${on ? ' show' : ''}" style="--tx:${(clamp(view.l + W, x, view.r - W) - x).toFixed(0)}px">${esc(tx)}</span>`; };
    nodes.classList.toggle('calm', !!calm);
    nodes.innerHTML = spots.map((o, i) => { const ox = o.x - o.z / 2, oy = o.y - o.z / 2, rel = (c) => [c[0] - ox, c[1] - oy, c[2]], tx = text(o), id = o.more ? 'more' : o.l.code;
      return `<button class="node ${o.st}${o.side ? ' side' : ''}${o === next ? ' now' : ''}" type="button" ${o.more ? 'data-more="1"' : `data-l="${o.l.code}"`} style="left:${o.x}px;top:${o.y}px;--s:${o.z}px;--z:${zi(o.y)};--d:${i * .04}s" aria-label="${esc(o.more ? `${tx}，打開課程清單` : `${o.l.title}，${{ on: '可以上', off: '準備中', done: P.beat.has((o.l || {}).code) ? '已過關' : '你說會了' }[o.st]}`)}">${sp(o.st === 'more' ? 'node-off' : o.st === 'done' ? won1(o.l) : 'node-' + o.st, 'im', rel(o.cell), `--sd:${-i * .3}s`)}${o.mon ? sp(o.kind + '-idle', 'mon idle', rel(o.mcell), `--sd:${-i * .37}s`) + sp(o.kind + '-down', 'mon down', rel(o.mcell)) : ''}${tip(id, o.x, tx, o.st !== 'off')}</button>`; }).join('')
      + (() => { const rel = (c) => [c[0] - boss.x + b / 2, c[1] - boss.y + b / 2, c[2]]; return boss.boat
        ? `<button class="node boss boat${won ? ' done' : ''}" type="button" data-dock="1" style="left:${boss.x}px;top:${boss.y}px;--s:${b}px;--z:${zi(boss.stone.b)};--d:.4s" aria-label="搭船去別座島">${sp('boat-idle', 'im', rel(boss.cell), '--f:240ms')}${tip('boss', boss.x, goalName(t), true)}</button>`
        : `<button class="node boss${won ? ' done' : ''}" type="button" data-boss="1" style="left:${boss.x}px;top:${boss.y}px;--s:${b}px;--z:${zi(boss.y)};--d:.4s" aria-label="寶箱，主題成果：${esc(t.goal)}${won ? '，已打開' : ''}">${sp(won ? 'chest-on' : 'chest-off', 'im', rel(boss.cell), '--f:140ms')}${tip('boss', boss.x, goalName(t), true)}</button>`; })()
      + outs.map((o) => { const rel = (c) => [c[0] - o.x + b / 2, c[1] - o.y + b / 2, c[2]]; return `<button class="node portal" type="button" data-x="${o.to}" style="left:${o.x}px;top:${o.y}px;--s:${b}px;--z:${zi(o.y)};--d:.3s" aria-label="漩渦：${esc(o.name)}">${sp('portal-idle', 'im', rel(o.cell), '--f:90ms')}<span class="plate wood" style="width:${(o.plate.r - o.plate.l).toFixed(0)}px;height:${(o.plate.b - o.plate.t).toFixed(0)}px">${esc(o.name)}</span></button>`; }).join('')
      + `<button id="hero" type="button" data-hero="1" aria-label="帶路的螃蟹：${esc(speech()[0].replace(/<[^>]*>/g, ''))}" style="left:${hero.cell[0]}px;top:${hero.cell[1]}px;width:${hero.cell[2]}px;height:${hero.cell[2]}px;--z:${zi(hero.y) + 1}"><span class="in">${['idle', 'walk', 'cheer'].map((k) => sp('crab-' + k, k)).join('')}</span></button>`;
    pose('idle', hero.right);
    last = { w, h, left, top, clip, long, few, high, L, req, u, fs, s, ms, view, base, marks, boss, names, trail, hero: hero.box, perch: hero.on ? hero.on.l.id : '', far: !!hero.far, next: next ? label(want) : '', lost: !!lost && !!next && next.l !== first, spots, rest: rest.length, art }; wash(); look();
  }
  // 沒有指定位置的木牌：找一塊離路口最近的空草地
  function spare(p, others, art, w, h, base, dots) {
    let best = null; for (let x = view.l + p.W / 2; x <= view.r - p.W / 2; x += 14) for (let y = view.t + p.H; y < view.b - 24; y += 12) { const q = R(x - p.W / 2, y - p.H, x + p.W / 2, y + 22); if (bare(art, q, w, h) > .1 || lap(q, base, 4) || dots.some((d) => d.x > q.l - 34 && d.x < q.r + 34 && d.y > q.t - 30 && d.y < q.b + 40) || others.some((o) => { const [a, c] = o.at; return lap(q, R(a - o.W / 2, c - o.H, a + o.W / 2, c + 22), 8); })) continue; const c = Math.hypot(x - dots[0].x, y - dots[0].y); if (!best || c < best.c) best = { c, v: [x, y] }; }
    return best && best.v;
  }

  // 螃蟹站哪：排前面的先試，跟別的東西疊到、腳下不是草地或路就扣分；hit＝不能站。給了 says（牠要說的話）就連話放哪一起挑，list0＝話要避開的東西。on＝前一個過關的石台：下一課旁邊沒空位，就站遠一點的路上（far）或這個石台旁邊，改說 ahead
  function stand(aim, s, walls, says, list0, on, ahead, fine) {
    const L = road.len, list = [], z = aim ? Math.max(s, aim.z) : s, put = (len, c, dy = .18) => { len = clamp(0, len, L); const p = road.at(len); list.push({ x: p.x, y: p.y + s * dy, len, c, way: true }); };
    if (!aim) for (let i = 0; i < 40; i++) put(L * (.02 + i * .024), i * 1.5);   // 沒課可上：站在路口，被按鈕蓋到就往前走一點
    else {
      if (!aim.l) for (let i = 0; i < 36; i++) put(L * (.98 - i * .025), 20 + i * 2);   // 都過了：路上哪裡空就站哪裡
      if (aim.side) for (const k of [.2, .35, 0]) list.push({ x: aim.q.x + (aim.x - aim.q.x) * k, y: aim.q.y + (aim.y - aim.q.y) * k + s * .18, len: aim.len, c: k * 10 });
      else [1.25, 1.4, 1.15, 1.6, 1.85, 2.1].forEach((m, i) => put(aim.len - m * z, i * 2));
      [[-1.25, .3], [1.25, .3], [-.9, .9], [.9, .9], [1.3, 0], [-1.3, 0], [1.25, -.35], [-1.25, -.35]].forEach(([dx, dy], i) => list.push({ x: aim.x + dx * z, y: aim.y + dy * z, len: aim.len, c: 14 + i }));
    }
    if (fine) for (let m = 1.05; aim.len - m * z > L * .02; m += .06) for (const dy of [.18, 0, .34]) { put(aim.len - m * z, m * 8 + Math.abs(dy - .18) * 20, dy); if (m > 2.6) list.at(-1).far = true; }   // 都站不下才走這裡：一小步一小步往回找，兩個石台中間有縫就站
    if (ahead) (aim.side ? [.8, -.8, 1.5, -1.5, 2.3, -2.3, 3.2, -3.2, 4.2, -4.2] : [2.5, 3, 3.5, 4.1, 4.8]).forEach((m, i) => { const at = aim.len - m * z; if (at > L * .02 && at < L * .96) { put(at, 30 + i * 3); list.at(-1).far = true; } });   // 離下一課有點遠（選修＝岔路口前後的主路）：改說 ahead
    if (on) [[-.65, 0], [-.85, 0], [1, 0], [-1.05, 0], [-.6, .5], [.8, .5], [0, .92], [-1, .6], [1.1, .6], [-1.4, .2], [1.45, .2], [-1.15, -.35], [1.35, -.35], [-1.6, -.2], [1.75, -.2], [-1.3, -.8], [1.5, -.8]].forEach(([kx, ky], i) => list.push({ x: on.x + kx * on.z, y: on.y + ky * on.z, len: on.len, c: 40 + i, on }));
    const flag = on && R(on.x - on.z * .12, on.y - on.z * 1.1, on.x + on.z * .52, on.y - on.z * .3);   // 旗子在桿子右邊。剛插好，不能被螃蟹擋住
    for (const o of list) { o.cell = cellOf.crab(o.x, o.y, s); o.box = inkAt('crab-idle', o.cell); const a = (o.box.r - o.box.l) * (o.box.b - o.box.t); for (const b of walls) { const v = o.on && (b === on.hit || on.solid.includes(b)) ? 0 : lap(o.box, b, fine ? 0 : 1); if (v) { o.c += (v / a) * 400; if (!o.on || !b.soft) o.hit = true; } } if (flag && lap(o.box, flag)) { o.c += 200; o.hit = true; } if (o.box.l < view.l || o.box.r > view.r || o.box.b > view.b) { o.c += 200; o.hit = true; } const off = o.way ? 0 : patch({ ...o.box, t: o.box.b - (o.box.b - o.box.t) * .35 }); if (off > .25) { o.c += 200 * off; o.hit = true; } o.right = !aim || aim.x > o.x; }
    list.sort((a, b) => !!a.hit - !!b.hit || a.c - b.c); if (list[0].hit && !fine && aim && aim.l && !aim.side) return stand(aim, s, walls, says, list0, on, ahead, true);
    if (!says || list[0].hit) return list[0];
    let best = null; for (const o of list) { if (o.hit || (best && o.c >= best.c)) break; o.c += talk(o.box, ((o.on || o.far) && ahead) || says, o.on ? list0.filter(([q]) => q !== o.on.hit) : list0).c / 3000; if (!best || o.c < best.c) best = o; } return best;
  }

  const FONT = 'Huninn, "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif', SEG = window.Intl && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null, pen = document.createElement('canvas').getContext('2d');
  const segs = (t) => (SEG ? [...SEG.segment(t)].map((q) => q.segment) : t.match(/\S+\s*|\s+/g) || [t]);
  // 卡片和清單的長標題：只讓它在詞和詞之間換行，標點不會跑到行首
  const soft = (t) => (SEG ? [...SEG.segment(t)].map(({ segment: s }, i, a) => (i && !/^[\p{Pe}\p{Pf}\p{Po}]/u.test(s) && !/[\p{Ps}\p{Pi}]$/u.test(a[i - 1].segment) ? '<wbr>' : '') + esc(s)).join('') : esc(t));
  // 名字的寫法：一行、兩行、三行，只在詞和詞之間換行，每行差不多長；放不下再切在、與和及前面，切掉越多扣越多分
  function forms(text, fs) {
    const w = segs(text), wide = (t) => pen.measureText(t).width * 1.03, out = [], most = fs * 9.8, form = (lines, c) => { const ws = lines.map(wide), W = Math.max(...ws); out.push({ lines, w: W + 4, h: lines.length * fs * 1.2, c: (lines.length - 1) * 110 + (W - Math.min(...ws)) * .08 + c }); };
    const cut = (...at) => { const lines = [0, ...at].map((a, i) => w.slice(a, at[i]).join('').trim()); if (lines.some((x) => !x || /^[的、，。：）」』・]/.test(x)) || at.some((i) => /^[版表圖課法者]$/.test(w[i]))) return; form(lines, at.filter((i) => !/\s$/.test(w[i - 1])).length * 5); };
    pen.font = `${fs}px ${FONT}`; cut(); const full = wide(text);
    if (full > fs * 4.5) for (let i = 1; i < w.length; i++) cut(i); if (full > fs * 9) for (let i = 1; i < Math.min(16, w.length - 1); i++) for (let j = i + 1; j < Math.min(24, w.length); j++) cut(i, j);
    const ok = out.filter((f) => f.w <= most).sort((a, b) => a.c - b.c); if (ok.length) return [1, 2, 3].flatMap((n) => ok.filter((f) => f.lines.length === n).slice(0, 2));
    out.length = 0; const lines = ['']; for (const x of text) { if (wide(lines.at(-1) + x) > most - 4) lines.push(''); lines[lines.length - 1] += x; } form(lines.slice(0, 3), 9); return out;   // 沒有地方能換行的怪課名：硬切成三行
  }
  const memo = new Map();
  function ways(text, fs) {
    const key = `${settled}|${fs}|${text}`; if (memo.has(key)) return memo.get(key);
    const cut = []; let i = 0; for (const x of segs(text)) { if (i > 1 && /^([、，：；（(／].*|與|和|及)$/.test(x)) cut.push(text.slice(0, i).trim()); i += x.length; }
    const all = [text, ...cut].flatMap((t) => forms(t, fs).map((f) => ({ ...f, cut: t !== text, c: f.c + (t === text ? 0 : 80 + 60 * (1 - t.length / text.length)) }))).sort((a, b) => a.c - b.c); memo.set(key, all); return all;
  }
  // 名牌：固定掛在石台（寶箱、船）的正下方，每一課都一樣，眼睛順著路就讀得到；只有貼到畫面邊邊才往裡推一點。前面留一格放號碼（map.css 的 .nm）
  function plates(o, list, { fs, walls }) {
    const cx = (o.stone.l + o.stone.r) / 2, y = o.stone.b - fs * .3, out = [];
    for (const f of list) { const W = f.w + fs * (o.l && !o.more ? 2.15 : 1.3), x = clamp(view.l + 3, cx - W / 2, view.r - 3 - W), off = Math.abs(x + W / 2 - cx), q = R(x, y, x + W, y + Math.max(fs * 1.3, f.h) + fs * .42); if (q.b < view.b && off < W * .3 && !walls.some((b) => lap(q, b, 2))) out.push({ ...q, c: f.c + off * .4, cut: f.cut, lines: f.lines }); }
    return out;
  }

  // 通往選修和漩渦的碎石：trail＝每一顆的位置
  function pave(w, h, trail, u) {
    const s = have('pave-stones'), img = s && got.get(s.img), me = road, c = $('#pave'), q = Math.min(3, devicePixelRatio || 1, Math.sqrt(1.2e7 / (w * h))), g = c.getContext('2d'), z = (narrow() ? .6 : .7) * u;
    c.width = w * q; c.height = h * q; g.scale(q, q); if (s && !img) load(s.img).then((i) => { if (i && road === me) pave(w, h, trail, u); }); if (!img) return; const k = img.naturalHeight;
    trail.forEach(([x, y], i) => { g.save(); g.translate(x, y); g.scale(i % 2 ? z : -z, z); g.drawImage(img, (((i * 5 + 3) % 12) % s.n) * k, 0, k, k, -10, -10.6, 20, 20); g.restore(); });
  }

  // ---------- 螃蟹：帶路的。站在哪一關，下一課就是哪一關；過關就沿著路走到下一關 ----------
  // 新畫的走路和背面朝右，待機和歡呼朝左；還沒換新圖（只有一格）的全部朝左
  function pose(k, right) { const s = have('crab-' + k), east = s && s.n > 1 && k === 'walk'; $$('#hero .sp').forEach((e) => e.classList.toggle('now', e.classList.contains(k))); $('#hero').classList.toggle('flip', east ? !right : !!right); }
  // 說的話多大：每種說法量一次
  const measured = (text) => { const n = $('#say'); n.hidden = false; const out = [].concat(text).map((t, i) => { n.innerHTML = t; return { t, i, W: n.offsetWidth, H: n.offsetHeight }; }); n.hidden = true; return out; };
  // 話放在螃蟹的上、下、左、右，近一點遠一點都試：挑蓋到最少東西的說法和位置。說得出要去哪的優先。list＝要避開的東西（第三格 true＝準備中的灰石台、已經過關的課名：真的沒地方才蓋）
  function talk(b, says, list = dodge) {
    let best = null; const x0 = (b.l + b.r) / 2, y0 = (b.t + b.b) / 2, name = says[0].t.includes('「');
    for (const { t, i, W, H } of says) for (const [side, d] of [['', 0], ['low', 300], ['west', 500], ['east', 500]]) for (const far of [12, 24, 38, 10]) for (const k of [.5, .4, .6, .3, .7, .2, .8, .1, .9, 0, 1]) {
      const flat = !side || side === 'low', x = flat ? clamp(view.l, clamp(x0 - W + 18, x0 - W * k, x0 - 18), view.r - W) : side === 'west' ? b.l - W - far : b.r + far, y = !flat ? clamp(view.t, y0 - H * k, view.b - H) : side ? b.b + far : b.t - H - far, q = R(x, y, x + W, y + H);
      let c = Math.abs(k - .5) * 900 + d + i * 500 + Math.abs(far - 12) * 60 + (name && !t.includes('「') ? 8e5 : 0); if (best && c >= best.c) continue;
      const tail = flat ? clamp(18, x0 - x, W - 18) : clamp(16, y0 - y, H - 16), stem = flat ? R(x + tail - 9, side ? b.b : y + H, x + tail + 9, side ? y : b.t) : R(side === 'west' ? x + W : b.r, y + tail - 9, side === 'west' ? b.l : x, y + tail + 9);   // stem＝尖角到螃蟹中間那一段，也不要壓到課名
      let over = 0; for (const [w, m, soft] of list) { if (best && c >= best.c) break; const v = lap(q, w), z = w.id ? v + lap(stem, w) : 0; if (w.id) c += z && (soft ? 1e5 : 1e6) + z * 100; else { if (!soft) over += v; c += v * m; } } if (best && c >= best.c) continue; c += (y < view.t || y + H > view.b || x < view.l || x + W > view.r ? 1e9 : 0) + (over > 3 ? 1e8 : 0) + patch(q) * 4000; if (!best || c < best.c) best = { c, over, x, y, side, t, q, tail, stem };
    }
    return best;
  }
  function say(text, ms = 5200) {   // text 可以給長短幾種說法
    say.hint = false; const n = $('#say'), best = talk(hero.box, measured(text)); if ((last.mute = best.over > 3)) return;   // 會蓋到石台就不說，點螃蟹一樣會帶路
    n.hidden = false; n.className = best.side; n.innerHTML = best.t; n.style.left = best.x + 'px'; n.style.top = best.y + 'px'; n.style.setProperty('--tail', best.tail + 'px'); clearTimeout(say.t); say.t = setTimeout(hush, ms); say.end = Date.now() + ms;
    $$('.nm').forEach((m) => { const f = dodge.find(([w]) => w.id === m.dataset.n); m.classList.toggle('off', !!f && lap(best.q, f[0]) + lap(best.stem, f[0]) > 0); });   // 小手機真的沒空位時，被蓋到的課名先淡掉
  }
  function hush() { $('#say').hidden = true; $$('.nm.off').forEach((m) => m.classList.remove('off')); }
  // 要捲動時，讓螃蟹留在看得到的地方，只捲需要的距離
  const follow = (jump) => { if (!last || !last.long) return; const g = $('#region'), y = hero.y + last.top, lo = innerHeight - 170, to = jump ? y - innerHeight * .55 : y > g.scrollTop + lo ? y - lo : y < g.scrollTop + 170 ? y - 170 : null; if (to != null) g.scrollTo({ top: to, behavior: jump || still() ? 'auto' : 'smooth' }); };
  // 螃蟹說什麼、點牠去哪裡：這條路的下一課 → 這條路的主題成果 → 同一塊地還能上的路 → 還有課的那座島。away＝會離開這條路；brief＝過關那一刻寫在提示上的話
  const skip = new Set();   // 看過成果卡、先不做的主題：不再催，直接帶去下一個地方
  function lead() {
    const r = byId(cur), t = topicNow(), front = guided() ? seat(P.next) : null, back = t.borrow && front && front.r !== r && village(front.r) ? front : null;   // 走太前面：前一張還有課沒上
    if (back) return { away: true, brief: `下一課在「${back.r.name}」。`, say: [`先回${back.r.name}，<br>上「${soft(label(ALL.get(P.next).l))}」。`, `先回去上<br>「${soft(label(ALL.get(P.next).l))}」。`, '先走回漩渦。'], go: () => hop(back.r.id) };
    const l = nextIn(t), on = l && (!P.next || l.code === P.next); if (l) return { brief: `${on ? '' : '這條路的'}下一課是「${label(l)}」。`, say: on ? ['我帶路，下一課在這裡。', '我帶路，<br>下一課在這裡。', '下一課<br>在這裡。', '走這邊。'] : ['這條路從這裡接著走。', '這條路從<br>這裡接著走。', '走這邊。'], ahead: on ? [`我帶路，下一課是「${esc(label(l))}」。`, `下一課是<br>「${soft(label(l))}」。`, '下一課是<br>發亮那格。', '看發亮那格。'] : [`這條路接著走<br>「${soft(label(l))}」。`, '接著走<br>發亮那格。', '看發亮那格。'], go: () => lessonCard(l, $(`.node[data-l="${l.code}"]`) || $('[data-more]')) };
    const n = P.next && seat(P.next), some = t.lessons.some((x) => x.live), i = n && n.r === r && open(n.t) ? r.topics.indexOf(n.t) : r.topics.findIndex(open), far = n && n.r !== r && open(n.t) ? n.r : REG.find((x) => x !== r && !(x.part && !routeLeft().length) && x.topics.some(open));
    const then = after(); return some && !open(t) && !t.borrow && !P.won.has(t.id) && !skip.has(t.id) ? { room: then.say, brief: '這條路走完了，去開寶箱。', say: [`${t.lessons.some((x) => state(x) === 'on') ? '必修' : '能上的'}都過了，<br>來打開寶箱。`, '來打開<br>寶箱。', '開寶箱。'], ahead: [`${t.lessons.some((x) => state(x) === 'on') ? '必修' : '能上的'}都過了，<br>去打開寶箱。`, '去打開<br>寶箱。', '開寶箱。'], go: () => bossCard($('.node.boss')) } : then;   // room＝成果做完牠會接著說的話，站的地方要留得下
    function after() {
    const to = nextStop(), sea = to && to.land !== root(r).id ? byId(to.land) : null, past = doneStop(r), over = ROUTE.length > 0 && !routeLeft().length, twin = REG.find((x) => x !== r && village(x));   // sea＝下一站在別座島，搭船去；over＝整條路線走完了
    if (sea) {
      const a = past ? `第 ${past.n} 站走完了` : open(t) ? '這條路是支線' : '下一站在別座島', brief = `${past ? a + '，' : ''}下一站是「${sea.name}」。`;
      if (village(r) && !t.borrow && twin) return { away: true, brief, say: [`${a}，<br>走進漩渦去搭船。`, '走進漩渦，<br>去搭船。', '去搭船。'], go: () => hop(twin.id) };
      return { away: true, brief, say: [`${a}，<br>搭船去「${soft(sea.name)}」。`, `搭船去<br>「${soft(sea.name)}」。`, '搭船去<br>下一站。', '搭船走。'], go: () => dockCard($('[data-dock]') || $('#hero')) };
    }
    if (far && village(far) && village(r)) return { away: true, brief: `下一課在「${far.name}」。`, say: [`走進漩渦，<br>去「${soft(far.name)}」。`, '走進漩渦，<br>還有課。', '走進漩渦。'], go: () => hop(far.id) };
    if (t.borrow && over) return { away: true, brief: `${RN()}走完了，想去哪座島都行。`, say: [`${RN()}走完了，<br>搭船去你想去的島。`, '走完了，<br>搭船出發。', '搭船出發。'], go: () => dockCard($('[data-dock]')) };
    if (village(r) && over && twin) return { away: true, brief: `${RN()}走完了，想去哪座島都行。`, say: [`${RN()}走完了，<br>走進漩渦去搭船。`, '走進漩渦，<br>去搭船。', '去搭船。'], go: () => hop(twin.id) };
    if (i >= 0) return { away: true, brief: `下一課在「${r.topics[i].name}」。`, say: [`${some ? '這條路走完了' : '這條路的課還在做'}，<br>${some ? '' : '先'}去「${soft(r.topics[i].name)}」。`, `先去<br>「${soft(r.topics[i].name)}」。`, '換條路走。'], go: () => go(r.topics[i].id) };
    if (far) return { away: true, brief: `${over ? RN() + '走完了，還有課' : '下一課'}在「${far.name}」。`, say: [`${over ? RN() + '走完了' : lessons(r).some((x) => x.live) ? '這座島走完了' : '這座島的課還在做'}，<br>${over || lessons(r).some((x) => x.live) ? '' : '先'}回大地圖去「${esc(far.name)}」。`, `回大地圖去<br>「${esc(far.name)}」。`, '回大地圖。'], go: leave };
    return { away: true, brief: '能上的都過了。', say: ['能上的都過了，<br>有新課再來。', '有新課<br>再來。'], go: leave };
    }
  }
  const speech = () => { const q = lead(); return (hero && (hero.on || hero.far) && q.ahead) || q.say; };   // 螃蟹現在該說的：下一課旁邊沒空位、站在前一關時，直接講課名，不說「在這裡」
  function walk(a) {
    const b = hero, el = $('#hero'); if (still() || !a || a.topic !== b.topic || !shown()) return Promise.resolve();
    const n = Math.max(2, Math.ceil(Math.abs(b.len - a.len) / 10)), pts = [[a.x, a.y]]; for (let i = 1; i < n; i++) { const p = road.at(a.len + ((b.len - a.len) * i) / n); pts.push([p.x, p.y + 8]); } pts.push([b.x, b.y]);
    const sum = [0]; for (let i = 1; i < pts.length; i++) sum.push(sum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); const D = sum.at(-1), T = clamp(700, D * 9, 2600), spot = (g) => { const i = Math.max(1, sum.findIndex((q) => q >= g - .001)), m = clamp(0, (g - sum[i - 1]) / (sum[i] - sum[i - 1] || 1), 1); return [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * m, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * m]; };
    if (D < 4) return Promise.resolve();
    return new Promise((ok) => {
      const t0 = performance.now(), stop = () => { el.style.transform = ''; pose('idle', b.right); ok(); };
      (function f(now) {
        if (!el.isConnected) return ok(); const v = clamp(0, (now - t0) / T, 1), g = D * (v < .5 ? 2 * v * v : 1 - (2 - 2 * v) ** 2 / 2), [x, y] = spot(g), [x1, y1] = spot(Math.min(D, g + 22)), [x0, y0] = spot(Math.max(0, g - 22));
        el.style.transform = `translate(${x - b.x}px, ${y - b.y}px)`; pose('walk', x1 >= x0); if (v < 1) requestAnimationFrame(f); else stop();
      })(t0);
    });
  }
  // 過關的那一刻：小怪倒下 → 插旗 → 螃蟹歡呼 → 走到下一課。一開始播就記起來，離開再回來不會重播
  async function play() {
    if (playing || busy || !cur || !fresh.size || !shown() || !$('#list').hidden) return; const t = topicNow(), codes = t.lessons.map((l) => l.code).filter((c) => fresh.has(c)); if (!codes.length) return;
    playing = true; codes.forEach((c) => seen.add(c)); store('localStorage', 'pd-map-seen', [...seen]); shut(); hush(); await Promise.race([acts(), nap(2500)]);
    const old = hero, same = () => cur && topicNow() === t, find = (c) => $(`.node[data-l="${c}"]`), up = codes.map(find).filter(Boolean);
    if (up[0]) { const g = $('#region'), y = up[0].offsetTop + last.top; if (last.long && (y < g.scrollTop + 120 || y > g.scrollTop + innerHeight - 140)) { g.scrollTo({ top: y - innerHeight * .5, behavior: still() ? 'auto' : 'smooth' }); await wait(420); } }
    up.forEach((e) => e.classList.add('beaten')); wait(420).then(() => { if (!same() || !playing) return; look.now = codes; wash(1200, (l) => isDone(l) || codes.includes(l.code)); look(); }); const d = up[0] && have((up[0].querySelector('.mon') ? up[0].querySelector('.down').className.includes('run') : false) ? 'mona-down' : ''); await wait(d ? d.n * 85 + 380 : 480);
    codes.forEach((c) => fresh.delete(c)); if (!same()) { playing = false; look.now = null; return; }
    region(true); codes.map(find).filter(Boolean).forEach((e) => e.classList.add('fresh')); toast(`${codes.length > 1 ? `過關 ${codes.length} 課` : '過關'}！${lead().brief}`, 4600);
    if (!still()) { const el = $('#hero'); el.style.transform = `translate(${old.x - hero.x}px, ${old.y - hero.y}px)`; pose('cheer', old.right); await wait(1150); } look.now = null; look();
    if (same()) { follow(); await walk(old); if (same()) { $('#hero').style.transform = ''; pose('idle', hero.right); } }
    playing = false; if (play.again) { play.again = false; redraw(); } if (cur && topicNow().lessons.some((l) => fresh.has(l.code))) return play();
    if (same()) { met.add(topicNow().id); say(hero.aim === 'next' && !hero.on && !hero.far ? ['下一關走這邊。', '走這邊。'] : speech(), 4200); }
  }

  // ---------- 卡片 ----------
  let opener = null;
  const says = (list) => list.map((s) => `<span class="ln">${soft(s)}</span>`).join('');   // 卡片的話：一句一行，每句要短到一行放得下（檢查腳本會量）
  // 點到的那一課亮的是哪一塊：中心在圖上的哪裡（像素），e＝大概多大（整張圖照塊數平分）。art.js 沒給 at 就沒有
  function litAt(el) { const g = last && cur ? last.art : null, q = dyed(g) && g.mask.at && el.matches('.node[data-l]') ? aimed(g).find((z) => z[1] === 1 && deal(byId(cur), g)[topicNow().id].zs.some((k) => k[0] === z[0])) : null, p = q && g.mask.at[q[0]]; return p ? { x: (p[0] * last.w) / 100, y: (p[1] * last.h) / 100, e: Math.sqrt((last.w * last.h) / g.mask.at.length) / 2 } : null; }
  // 手機的卡片佔掉半個畫面：亮的那塊在石台上面，卡片就開在下面，反過來也是。圖跟著讓位，石台、名牌和那一塊都留在空的地方，放不下就退遠一點（圖還蓋得滿螢幕的寬，最多退到六成）；關卡片就退回去
  const give = (v) => { const s = $('#clip').style; if (v) s.setProperty('--give', v); else s.removeProperty('--give'); };
  function yields(el) {
    const c = $('#card'), b = hud().base; if (!(narrow() && cur && last && el.matches('.node'))) return give(''); const S = $('#stage').getBoundingClientRect(), k = S.width / last.w || 1, box = (n) => { const q = n.getBoundingClientRect(); return R((q.left - S.left) / k, (q.top - S.top) / k, (q.right - S.left) / k, (q.bottom - S.top) / k); };   // 換成圖上的位置：圖正讓到一半也算得對
    const o = box(el), y0 = last.top - $('#region').scrollTop, x0 = last.left, p = c.classList.contains('peek') ? null : litAt(el), up = p && p.y < (o.t + o.b) / 2; c.classList.toggle('high', p ? !up : y0 + o.b > b.t - c.offsetHeight - 24);
    if (!p) { const m = c.classList.contains('high') && !c.classList.contains('peek') ? Math.min($('#region').scrollTop - last.top, b.t - 60 - y0 - o.b) : 0; return give(m > 4 ? `translateY(${Math.round(m)}px)` : ''); }
    const n = $(`.nm[data-n="${el.dataset.l}"]`), nm = n ? box(n) : o, t = c.offsetTop, lo = up ? 20 : t + c.offsetHeight + 16, hi = up ? t - 10 : innerHeight - 10, A = Math.min(o.t - 8, Math.max(0, p.y - p.e)), B = Math.max(nm.b, up ? p.y : Math.min(last.h, p.y + p.e)), top = up ? A : o.t - 8, s = clamp(Math.min(.6, innerWidth / last.w), (hi - lo) / (B - top), 1);
    const y = up ? Math.min(hi - B * s, Math.max(lo - top * s, y0 + ((o.t + o.b) / 2) * (1 - s))) : Math.max(lo - top * s, Math.min(hi - B * s, y0 + ((o.t + o.b) / 2) * (1 - s)));   // 擠不下的時候先顧石台
    const w = last.w * s, pad = Math.min(p.e * s, innerWidth * .3); let x = (innerWidth - w) / 2; if (w > innerWidth) x = clamp(innerWidth - w, x + Math.max(0, pad - x - p.x * s) + Math.min(0, innerWidth - pad - x - p.x * s), 0); x = Math.max(10 - Math.min(o.l, nm.l) * s, Math.min(innerWidth - 10 - Math.max(o.r, nm.r) * s, x));
    give(`translate(${Math.round(x - x0)}px, ${Math.round(y - y0)}px) scale(${s.toFixed(3)})`);
  }
  function card(html, el, cls = '') {
    const c = $('#card'), b = hud().base, peek = card.peek; c.className = cls + (peek ? ' peek' : ''); clearTimeout(card.off); $$('.sel').forEach((n) => n.classList.remove('sel')); opener = el; el.classList.add('sel');
    c.innerHTML = `<button class="x" type="button" aria-label="關閉">×</button>${html}`; c.hidden = false; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
    const q = el.getBoundingClientRect(), W = c.offsetWidth, H = c.offsetHeight; let x = q.right + 14; if (x + W > innerWidth - 12) x = q.left - W - 14; if (x < 12) x = clamp(12, q.left + q.width / 2 - W / 2, innerWidth - W - 12);
    // 桌機的卡片開在石台旁邊：右邊、左邊，往上、往下掛，都擠就開在正上方，挑蓋到亮的那塊最少的
    const low = (l) => (l < b.r + 8 ? b.t - 10 : innerHeight - 16) - H, put = (l, t) => [l, Math.max(76, Math.min(low(l), t))], p = litAt(el), S = $('#stage').getBoundingClientRect(), mids = [q.top + q.height / 2 - H / 2, q.top - 10, q.bottom + 10 - H]; let at = put(x, mids[0]);
    if (p && !narrow()) { const e = p.e * .7, hide = ([l, t]) => Math.max(0, Math.min(l + W, S.left + p.x + e) - Math.max(l, S.left + p.x - e)) * Math.max(0, Math.min(t + H, S.top + p.y + e) - Math.max(t, S.top + p.y - e)); for (const z of [...[x, q.right + 14, q.left - W - 14].flatMap((l) => mids.map((t) => put(l, t))), [clamp(12, q.left + q.width / 2 - W / 2, innerWidth - W - 12), q.top - 14 - H]]) if (z[0] >= 12 && z[0] + W <= innerWidth - 12 && z[1] >= 76 && hide(z) < hide(at) - 400) at = z; }
    c.style.left = at[0] + 'px'; c.style.top = at[1] + 'px'; c.classList.remove('high'); yields(el);
    if (!peek) aim(c.querySelector('.go') || c.querySelector('.x')); report(); look();
  }
  function shut() { const c = $('#card'); if (c.hidden) return false; if (c.classList.contains('peek')) { unpeek(); return false; } c.hidden = true; give(''); if (cur && opener && opener.dataset.boss) skip.add(topicNow().id); $$('.sel').forEach((n) => n.classList.remove('sel')); if (opener && opener.isConnected) aim(opener); report(); look(); return true; }
  // 滑鼠停在關卡上就先跳出卡片（peek）：不搶焦點、不算進返回鍵；移得到卡片上，離開一下才收。點下去就釘住
  function unpeek() { const c = $('#card'); clearTimeout(card.on); clearTimeout(card.off); if (c.hidden || !c.classList.contains('peek')) return; c.hidden = true; c.className = ''; $$('.sel').forEach((n) => n.classList.remove('sel')); opener = null; look(); }
  const showOf = (e) => { const d = e.dataset; if (d.l) lessonCard(ALL.get(d.l).l, e); else if (d.boss) bossCard(e); else if (d.dock) dockCard(e); else if (d.x) portalCard(e); };
  let tap = null; addEventListener('pointerdown', (e) => { tap = [e.clientX, e.clientY]; }, true);   // 剛按完、滑鼠還沒動：底下剛好有石台也先不跳，不然會蓋住剛打開的寶箱
  addEventListener('pointerover', (e) => {
    if (tap && Math.hypot(e.clientX - tap[0], e.clientY - tap[1]) > 4) tap = null; if (e.pointerType === 'mouse' && cur) { hot = spotOf(e.target); look(); }
    if (e.pointerType !== 'mouse' || busy || playing || !cur) return; const c = $('#card'), on = !c.hidden, peek = on && c.classList.contains('peek'), n = e.target.closest('#card') ? null : e.target.closest('.node:not([data-more])'); if (on && !peek) return;
    if (e.target.closest('#card')) { clearTimeout(card.on); clearTimeout(card.off); return; }
    clearTimeout(card.on); if (n && n === opener && peek) { clearTimeout(card.off); return; }
    if (n && !tap) card.on = setTimeout(() => { if (!n.isConnected || busy || playing || !$('#list').hidden || (!$('#card').hidden && !$('#card').classList.contains('peek'))) return; hush(); card.peek = true; try { showOf(n); } finally { card.peek = false; } if (hero && !playing) { const q = +n.style.left.slice(0, -2); if (Math.abs(q - hero.x) > 4) pose('idle', q > hero.x); } }, peek ? 190 : 110);
    if (peek) { clearTimeout(card.off); card.off = setTimeout(unpeek, 260); }
  });
  $('#back').addEventListener('pointerenter', () => coast());   // 快要去看整個世界了：先載島
  document.addEventListener('pointerleave', () => { card.off = setTimeout(unpeek, 260); hot = ''; look(); });
  for (const k of ['focusin', 'focusout']) addEventListener(k, () => { if (cur) { if (keys) hot = ''; look(); } });   // 改用鍵盤了，滑鼠剛好停在哪就不算
  // 使用者自己關掉卡片。成果先不做也行，螃蟹接著說再來去哪
  function drop() { const boss = cur && !$('#card').hidden && opener && opener.dataset.boss && !P.won.has(topicNow().id); if (!shut()) return false; if (boss && !playing) say(speech()); return true; }
  const page = (l, quiz) => esc((P.pages[l.id] || new URL(`../../../../lessons/${l.id}.html`, document.baseURI).href) + (quiz ? '#quiz' : ''));
  const link = (l, cls, text, quiz, label) => `<a class="${cls}" href="${page(l, quiz)}" target="_top" data-go="${l.code}"${label ? ` aria-label="${esc(label)}"` : ''}>${text}</a>`;
  // 先修：need＝需要先修，hint＝建議先修。只提醒、不鎖；按課名就走過去看那一課
  const pre = (l, k) => (l[k] || []).map((c) => ALL.get(c)).filter(Boolean).map((q) => q.l), lack = (l) => pre(l, 'need').filter((x) => x.live && !P.pass.has(x.code));
  const before = (l) => { const row = (k, name) => { const a = pre(l, k); return a.length ? `<dt>${name}</dt>${a.map((x) => { const ok = P.pass.has(x.code); return `<dd><button class="pq${ok ? ' ok' : x.live && k === 'need' ? ' miss' : ''}" type="button" data-j="${x.code}">${esc(label(x))}<small>${ok ? '會了' : x.live ? '還沒上' : '準備中'}</small></button></dd>`; }).join('')}` : ''; }, h = row('need', '需要先修') + row('hint', '建議先修'); return h ? `<dl class="before">${h}</dl>` : l.code === ROUTE[0] ? '<p class="before">不用先修，從這裡開始。</p>' : ''; };
  function lessonCard(l, el) {
    const ok = isDone(l), own = ok && !P.beat.has(l.code), miss = ok ? [] : lack(l);
    card(`<div class="k">${l.side ? '選修' : '必修'}${!ok ? '' : own ? '・你說會了' : '・已過關'}</div><h3>${soft(l.title)}</h3><p>${says(!l.live ? ['這一課還在準備。'] : own ? ['你說這課會了，先插白旗。', '打贏小怪就換成紅旗。'] : ok ? ['這一關過了，旗子插在這裡。'] : miss.length ? ['先把前面那課上完，比較看得懂。'] : ['守在這裡的是課後測驗。', '會了就直接挑戰，全對就過關。'])}</p>${ok ? '' : before(l)}${!l.live ? '' : miss.length ? `<div class="row"><button class="go main" type="button" data-j="${miss[0].code}">先去上「${esc(label(miss[0]))}」</button>${link(l, 'go', '我會了，直接上')}</div>` : `<div class="row">${link(l, 'go main', ok && !own ? '再看一次' : '去上課')}${link(l, 'go', ok && !own ? '再挑戰' : '直接挑戰', true)}</div>`}`, el);
  }
  // 白話：主題名或成果裡的術語，一個一句（上線/地圖設定.json 的 plain）
  const terms = (t, text) => { const has = Object.entries((t.plain || {}).terms || {}).filter(([w]) => text.toLowerCase().includes(w.replace(/s$/, '').toLowerCase())); return has.length ? `<dl class="terms">${has.map(([w, s]) => `<dt>${esc(w)}</dt><dd><span class="ln">${soft(s)}</span></dd>`).join('')}</dl>` : ''; };
  function whyCard(i, el) {
    const t = byId(cur).topics[i]; card(`<div class="k">${esc(t.name)}</div><h3>${says(t.plain.say.match(/[^，]+，?/g))}</h3>${terms(t, t.name)}${i === topic ? '' : `<div class="row"><button class="go main" type="button" data-t="${i}">走這條路</button></div>`}`, el);
  }
  function bossCard(el) {
    const t = topicNow(), ok = P.won.has(t.id); card(`<div class="k">寶箱・主題成果</div><h3>${soft(t.goal)}</h3>${terms(t, t.goal)}<p>${says(ok ? ['你做出來了，寶箱打開了。'] : ['把這件事做出來，寶箱就會打開。', '課沒有全上也可以。'])}</p><div class="row">${ok ? '<button class="go" type="button" data-win="0">還沒做，先關起來</button>' : '<button class="go main" type="button" data-win="1">我做出來了</button>'}</div>`, el);
  }
  // 漩渦和碼頭
  function portalCard(el) { const r = byId(el.dataset.x), live = lessons(r).filter((l) => l.live), ok = live.filter((l) => P.pass.has(l.code)).length; card(`<div class="k">漩渦</div><h3>${esc(r.name)}</h3><p>${says(r.part ? ['出航前的基本功都在那邊。', ok ? `會了 ${ok}／${live.length} 課。` : `${live.length} 課可以上。`] : ['回到剛開始的村子。', `會了 ${ok}／${live.length} 課。`])}</p><div class="row"><button class="go main" type="button" data-hop="${r.id}">走進去</button></div>`, el); }
  // 船：這一站走完了，先說帶走什麼，主鈕是下一站；還沒走完先勸一聲；「我想自己挑」（pick）和沒有下一站的人，列出每一座島
  function dockCard(el, pick) {
    if (!el) return; const me = root(byId(cur)), to = nextStop(), sea = !pick && to && to.land !== me.id && byId(to.land), past = doneStop(me), own = `<button class="go" type="button" data-pick="1">我想自己挑</button>`;
    const tile = (r, cls = '', text = '') => { const f = face(r, cls || vivid(r)); return `<button class="go${cls}" type="button" data-sail="${r.id}"><i${f ? ` style="background-image:url('${src(f)}')"` : ''}></i><span>${text}${soft(r.name)}<small>${tag(r)}</small></span></button>`; };
    if (sea) { const names = past && (MINE || !me.take) ? past.codes.map((c) => label(ALL.get(c).l)) : []; card(`<div class="k">${past ? `第 ${past.n} 站走完了` : '搭船去下一站'}</div><h3>${past && !names.length ? soft(me.take) : past ? '你上完了這幾課' : `下一站是「${soft(sea.name)}」`}</h3>${names.length ? `<p>${says([...names.slice(0, 4), ...(names.length > 4 ? [`還有 ${names.length - 4} 課`] : [])])}</p>` : ''}<div class="fleet one">${tile(sea, ' main', '下一站：')}</div><div class="row">${own}</div>`, el); return; }
    if (!pick && to) { const n = to.codes.filter((c) => !P.pass.has(c)).length; card(`<div class="k">搭船去別座島</div><h3>這一站還差 ${n} 課</h3><p>${says(['上完再出航，比較看得懂。'])}</p><div class="row"><button class="go main" type="button" data-j="${P.next}">先上「${esc(label(ALL.get(P.next).l))}」</button>${own}</div>`, el); return; }
    card(`<div class="k">搭船去別座島</div><h3>想去哪座島？</h3><div class="fleet">${ISL.filter((r) => r !== me).map((r) => tile(r)).join('')}</div>`, el, 'wide');
  }
  // 在大地圖點了還沒輪到的島：先講下一站在哪，按過「直接過去」就不再問。下一站、新手村、上過課的那幾站直接進
  function gate(id, el) {
    const to = nextStop(), r = byId(id), q = stopsOf(r).filter((s) => s.codes.length); if (!to || to.land === id || village(r) || q.some((s) => s.codes.some((c) => P.pass.has(c))) || store('localStorage', 'pd-map-free')) return false; const next = byId(to.land), home = village(next);
    card(`<div class="k">${esc(r.name)}</div><h3>${home ? '建議先走完新手村' : `下一站是「${soft(next.name)}」`}</h3><p>${says(!whole(r).some((l) => l.live) ? ['這座島的課還在準備。'] : q.length ? [`這裡是第 ${q[0].n} 站，照順序比較看得懂。`] : [`這座島不在${RN()}上，想逛也可以。`])}</p><div class="row"><button class="go main" type="button" data-j="${P.next}">${home ? '回新手村' : `去「${esc(next.name)}」`}</button><button class="go" type="button" data-free="${r.id}">直接過去</button></div>`, el); return true;
  }
  // 走到某一課旁邊，打開它的卡片
  async function jump(c) {
    if (!ALL.has(c) || busy) return; const q = cur && topicNow().borrow && LEND.has(c) ? LEND.get(c) : seat(c); shut(); unlist(); unpeek();
    if (cur !== q.r.id) { met.add(q.t.id); await enter(q.r.id, q.i, false, cur && village(byId(cur)) && village(q.r) ? 'swirl' : ''); } else if (topic !== q.i) { topic = q.i; region(); follow(); report(); }
    const n = $(`.node[data-l="${c}"]`) || $('[data-more]'); if (cur !== q.r.id || !n || playing) return; const g = $('#region'), y = parseFloat(n.style.top) + last.top; if (last.long && (y < g.scrollTop + 120 || y > g.scrollTop + innerHeight - 160)) g.scrollTo({ top: y - innerHeight * .4, behavior: still() ? 'auto' : 'smooth' }); hush(); lessonCard(ALL.get(c).l, n);
  }
  function others(el) {
    const r = byId(cur); card(`<div class="k">${esc(r.name)}</div><h3>其他主題</h3><div class="pick">${r.topics.map((t, i) => (i === topic ? '' : `<button class="go" type="button" data-t="${i}">${soft(t.name)}${t.plain ? `<small>${soft(t.plain.say)}</small>` : ''}<small>${tally(t)}</small></button>`)).join('')}</div>`, el);
  }
  async function win(on) {
    const t = topicNow(); if (on) P.won.add(t.id); else P.won.delete(t.id); post({ t: 'map:won', topic: t.id, on }); shut(); const lid = on && !still() && have('chest-pop') && $('.node.boss[data-boss]'); if (lid) { const im = lid.querySelector('.im'); await Promise.race([Promise.all(['chest-pop', 'chest-on'].map((n) => have(n) && load(have(n).img))), nap(1500)]); im.insertAdjacentHTML('afterend', sp('chest-pop', 'im lid', ['left', 'top', 'width'].map((k) => parseFloat(im.style[k])))); lid.classList.add('open'); await wait(have('chest-pop').n * 90 + 60); if (!cur || topicNow() !== t) return; } region(true); const el = $('.node.boss'); el.classList.add('fresh'); aim(el); toast(on ? '寶箱打開了' : '寶箱關起來了');
    if (on) { const h = hero; if (!still()) pose('cheer', h.right); wait(1600).then(() => { if (hero === h && $('#hero') && !playing && $('#card').hidden) { pose('idle', h.right); say(speech(), 4200); } }); }
  }
  function toast(t, ms = 2600) { const n = $('#toast'); n.textContent = t; n.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => n.classList.remove('on'), ms); }

  // ---------- 清單：這塊地所有的課（list）、全站已經上線的課（live）。純文字，鍵盤和報讀軟體也能用 ----------
  function list(kind) {
    if (kind === 'list' && !cur) return; shut(); hush(); $('#toast').classList.remove('on'); const n = $('#list'), from = document.activeElement, regs = kind === 'live' ? REG : [byId(cur)], all = kind === 'live' ? [...ALL.values()].map((q) => q.l) : regs.flatMap(lessons), live = all.filter((l) => l.live), ok = live.filter((l) => P.pass.has(l.code)).length;
    const need = (l) => { const w = (k, n) => { const a = pre(l, k); return a.length ? `${n}：${a.map((x) => esc(label(x)) + (P.pass.has(x.code) ? '（會了）' : '')).join('、')}` : ''; }, h = [w('need', '需要先修'), w('hint', '建議先修')].filter(Boolean); return h.length ? `<small class="nd">${h.map((x) => `<span>${x}</span>`).join('')}</small>` : ''; };
    const li = (l) => { const d = P.beat.has(l.code), tag = [l.side && '選修', d ? '已過關' : P.pass.has(l.code) && '你說會了', !l.live && '準備中'].filter(Boolean).join('・'); return `<li class="${l.live ? '' : 'off'}">${l.live ? link(l, 't', soft(l.title)) : `<span class="t">${soft(l.title)}</span>`}${tag ? `<small>${tag}</small>` : ''}${l.live ? link(l, 'q', d ? '再挑戰' : '直接挑戰', true, `${d ? '再挑戰' : '直接挑戰'}：${l.title}`) : ''}${need(l)}</li>`; };
    n.innerHTML = `<button class="x" type="button" aria-label="關閉清單">×</button><h2 id="lh">${kind === 'live' ? '已上線的課' : esc(regs[0].name)}</h2><p class="sum">${live.length ? `${live.length} 課可以上${ok ? `，會了 ${ok} 課` : ''}。` : '這塊地的課還在準備。'}</p>` + regs.flatMap((r) => r.topics.filter((t) => kind !== 'live' || !t.borrow).map((t) => { const ls = kind === 'live' ? t.lessons.filter((l) => l.live) : t.lessons; return ls.length ? `<h3 data-h="${t.id}">${esc(kind === 'live' && r.topics.length > 1 ? `${r.name}：${t.name}` : t.name)}</h3><ul>${ls.map(li).join('')}</ul>` : ''; })).join('');
    n.setAttribute('aria-labelledby', 'lh'); n.dataset.kind = kind; n.hidden = false; n.scrollTop = 0; list.from = from; const h = kind === 'list' && topic && n.querySelector(`[data-h="${topicNow().id}"]`); if (h) n.scrollTop = h.offsetTop - 70; aim(n.querySelector('.x')); report();
  }
  function unlist() { const n = $('#list'); if (n.hidden) return false; n.hidden = true; const live = n.dataset.kind === 'live'; if (!live && list.from && list.from.isConnected && list.from !== document.body) aim(list.from); report(); if (live) post({ t: 'map:off' }); play(); return true; }   // 先報告清單收了，外框的鈕才會露出來接焦點

  // ---------- 切換 ----------
  let told; const report = () => { if (busy) return; const n = $('#list'), o = [n, $('#card')].find((e) => !e.hidden && !e.classList.contains('peek')), key = !n.hidden ? 'p:' + n.dataset.kind : cur ? 't:' + topicNow().id : null, box = o ? [o.offsetLeft, o.offsetTop, o.offsetLeft + o.offsetWidth, o.offsetTop + o.offsetHeight] : null, at = cur ? topicNow().id : null, s = JSON.stringify([key, at, box]); if (s !== told) { told = s; post({ t: 'map:panel', key, at, box }); } };
  const KIT = ['node-on', 'node-off', 'node-done', 'node-own', 'pave-stones', 'mona-idle', 'monb-idle', 'monc-idle', 'crab-idle'], ACT = ['crab-walk', 'crab-cheer', 'mona-down', 'monb-down', 'monc-down'];   // ACT＝過關才會動的，畫面出來以後再載，播之前會等
  // 有過關的課：上色圖跟著底圖一起載，不等它（雲合起來的時候順便等一下，散開就已經上好色）；沒有的話閒著再載
  const been = (r) => lessons(r).some((l) => l.live && P.pass.has(l.code)), prime = (id) => { const g = pick(id); if (g.none) return; load(g.img); if (been(byId(id))) dye(g); };
  const warm = (id, quick) => { const g = pick(id), r = byId(id), end = r.topics.some((t) => t.borrow), hue = been(r) && dye(g); return Promise.all([hue && !quick ? Promise.race([hue, nap(900)]) : 0, ...[g.none ? 0 : g.img, ...[...KIT, ...(village(r) ? ['portal-idle'] : []), end ? 'boat-idle' : 'chest-off', !end && r.topics.some((t) => P.won.has(t.id)) ? 'chest-on' : ''].map((n) => n && have(n) && have(n).img)].filter(Boolean).map(load)]); };
  const acts = () => (acts.p ||= Promise.all(ACT.map((n) => have(n) && load(have(n).img))));
  const best = (r) => { const f = P.next && seat(P.next); if (f && f.r === r) return f.i; const i = r.topics.findIndex((t) => t.lessons.some((l) => l.live && !l.side && !P.pass.has(l.code))), j = r.topics.findIndex((t) => t.lessons.some((l) => l.live)); return Math.max(0, i < 0 ? j : i); };
  // 進出一塊地：雲合起來 → 換畫面 → 雲散開。中間不管出什麼錯，雲一定散開、留在大地圖；換到一半又說要去別的地方，換完再去。回傳：可以繼續說話了嗎
  async function cross(quick, swap, how) {
    unpeek(); busy = true; shut(); unlist(); hot = ''; document.body.classList.add('moving'); let end = null; if (!quick) { if (how && FX[how.k] && !still()) end = await FX[how.k](how); else $('#wipe').classList.add('on'); }
    try { await swap(); } catch (e) { console.error(e); cur = hero = null; rinse(); lift(); $('#region').hidden = true; $('#world').classList.remove('gone'); toast('走不過去，先去別座島。'); try { world(); } catch (x) { /* 島留著原樣 */ } }
    $('#wipe').classList.remove('on'); if (end) await end(); document.body.classList.remove('moving'); busy = false; const g = goal; goal = null; if (g) go(g); else if (g === '' && cur) leave(); else { report(); return true; } return false;
  }
  // 轉場。每一種先把畫面蓋住，回傳「散開」的做法；蓋住的時候才換場景。只動 transform 和 opacity，點一下就快轉
  const film = (e, frames, o) => { const a = e.animate(frames, { fill: 'both', ...o }), fast = () => a.updatePlaybackRate(4); addEventListener('pointerdown', fast); return a.finished.catch(() => 0).then(() => { removeEventListener('pointerdown', fast); return a; }); };
  const FX = {
    // 漩渦：螃蟹跳進去，漩渦轉著變大蓋住畫面；到了那一頭再縮回去，螃蟹跳出來
    async swirl() {
      const box = $('#swirl'), door = $('.portal'), q = door ? door.querySelector('.sp').getBoundingClientRect() : null, x = q ? q.left + q.width / 2 : innerWidth / 2, y = q ? q.top + q.height * .52 : innerHeight / 2, h = $('#hero'), i = box.firstElementChild;
      if (h && q) { const c = h.getBoundingClientRect(), dx = x - c.left - c.width / 2, dy = y - c.top - c.height / 2; await film(h, [{ transform: 'none' }, { transform: `translate(${dx * .55}px, ${dy * .55 - 70}px) rotate(120deg) scale(.95)`, offset: .55 }, { transform: `translate(${dx}px, ${dy}px) rotate(330deg) scale(.08)`, opacity: .4 }], { duration: 620, easing: 'cubic-bezier(.4,0,.6,1)' }); }
      box.hidden = false; box.style.setProperty('--x', x + 'px'); box.style.setProperty('--y', y + 'px'); await film(i, [{ transform: 'translate(-50%,-50%) scale(.04) rotate(0deg)', opacity: 0 }, { opacity: 1, offset: .18 }, { transform: 'translate(-50%,-50%) scale(1) rotate(300deg)', opacity: 1 }], { duration: 720, easing: 'cubic-bezier(.5,0,.8,.6)' });
      return async () => {
        const d = $('.portal'), p = d ? d.querySelector('.sp').getBoundingClientRect() : null; if (p) { box.style.setProperty('--x', p.left + p.width / 2 + 'px'); box.style.setProperty('--y', p.top + p.height * .52 + 'px'); }
        const e = $('#hero'), c = e && e.getBoundingClientRect(); film($('#clip'), [{ transform: 'scale(1.09)' }, { transform: 'none' }], { duration: 760, easing: 'cubic-bezier(.2,.7,.2,1)', fill: 'backwards' });
        if (e && p) film(e, [{ transform: `translate(${p.left + p.width / 2 - c.left - c.width / 2}px, ${p.top + p.height * .5 - c.top - c.height / 2}px) rotate(-300deg) scale(.08)` }, { transform: `translate(${(p.left + p.width / 2 - c.left - c.width / 2) * .4}px, ${(p.top - c.top) * .4 - 80}px) rotate(-90deg) scale(1)`, offset: .5 }, { transform: 'none' }], { duration: 900, delay: 180, easing: 'cubic-bezier(.3,.2,.4,1)', fill: 'backwards' });
        await film(i, [{ transform: 'translate(-50%,-50%) scale(1) rotate(300deg)', opacity: 1 }, { opacity: 1, offset: .7 }, { transform: 'translate(-50%,-50%) scale(.04) rotate(640deg)', opacity: 0 }], { duration: 760, easing: 'cubic-bezier(.2,.5,.4,1)' }); box.hidden = true;
      };
    },
    // 開船：海往後退，船往前晃，要去的島從右邊靠近
    async sail({ to }) {
      wet();
      const box = $('#sail'), r = byId(to), f = face(r, true); await Promise.race([Promise.all([load(f), have('boat-sail') && load(have('boat-sail').img), have('sea-all') && load(have('sea-all').img)]), nap(1500)]);
      box.innerHTML = `<i class="sea"></i><i class="land"${f ? ` style="background-image:url('${src(f)}')"` : ''}></i>${have('boat-sail') ? sp('boat-sail', 'ship', null, '--f:110ms') : ''}<b class="wood">開往「${esc(r.name)}」</b>`; box.hidden = false; const [sea, land, ship] = ['.sea', '.land', '.ship'].map((q) => box.querySelector(q));
      await film(box, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 }); const T = 1900; film(sea, [{ transform: 'translateX(0)' }, { transform: 'translateX(-22%)' }], { duration: T + 500, easing: 'linear' });
      if (ship) film(ship, [{ transform: 'translateX(-60vw)' }, { transform: 'translateX(0)', offset: .45 }, { transform: 'translateX(14vw)' }], { duration: T, easing: 'cubic-bezier(.3,.6,.4,1)' }); await film(land, [{ transform: 'translateX(70vw) scale(.55)' }, { transform: 'translateX(0) scale(1)' }], { duration: T, easing: 'cubic-bezier(.2,.5,.3,1)' });
      return async () => { film(land, [{ transform: 'none' }, { transform: 'scale(1.5)' }], { duration: 420, easing: 'ease-in' }); await film(box, [{ opacity: 1 }, { opacity: 0 }], { duration: 420, easing: 'ease-in' }); box.hidden = true; box.innerHTML = ''; };
    },
  };
  const hop = (id) => { if (!busy) enter(id, null, false, 'swirl'); };

  // 從大地圖走進別座島：雲合起來的同時，螃蟹從牠站的島跑過去，不用多等。回大地圖會重畫，牠就站回該站的地方
  function dash(id) {
    const c = $('.isle .crab'), a = c && c.closest('.isle'), b = $(`[data-r="${id}"]`), s = have('boat-sail') || have('crab-walk'); if (!c || !b || a === b || still() || !c.animate) return;
    const p = c.getBoundingClientRect(), q = b.getBoundingClientRect(), dx = q.left + q.width * .5 - p.left - p.width * .5, dy = q.top + q.height * .56 - p.top - p.height * .5;
    const walk = s && got.has(s.img); if (walk) c.style.cssText += `;--n:${s.n || 1};--f:75ms;background-image:url('${src(s.img)}')`; c.style.transformOrigin = '50% 50%'; if (walk && s.n > 1 ? dx < 0 : dx > 0) c.style.scale = '-1 1';   // 走路的連續圖朝右，站著的朝左，跟 pose() 同一個規則
    a.style.zIndex = 6;
    c.animate([{ translate: '0 0' }, { translate: `${dx}px ${dy}px` }], { duration: 620, easing: 'cubic-bezier(.4,0,.5,1)', fill: 'forwards' });
  }
  // 主動開口：每條路第一次走進來說一次；沒課可上的路每次都說，不然滿地灰石台看不懂
  const met = new Set(), hello = () => { const t = topicNow(); if (playing || (met.has(t.id) && nextIn(t))) return; met.add(t.id); say(speech()); hint(); };
  // 還沒按過告示牌的人：等螃蟹講完下一課，牌子跳兩下，再提醒一次牌子能按。按過就不再講
  const roads = () => $$('.mark:not(.on):not([hidden])'), wave = () => roads().forEach((m) => { m.classList.add('call'); m.addEventListener('animationend', (e) => { if (e.target === m) m.classList.remove('call'); }); });
  function hint() {
    if (hint.on || !roads().length || store('localStorage', 'pd-map-signs')) return; const id = cur, t = topic; hint.on = true;
    nap(5600).then(() => { hint.on = false; if (cur !== id || topic !== t || playing || busy || !$('#say').hidden || !$('#card').hidden || !$('#list').hidden) return; wave(); say(['點告示牌，可以換條路走。', '點告示牌，<br>可以換條路走。', '點牌子<br>換條路。']); say.hint = !last.mute; });
  }
  async function enter(id, i, quick, fx) {
    const r = byId(id); if (!r || busy) return; if (!quick && !cur) dash(id); const ready = Promise.race([warm(id, quick), nap(5000)]);   // 轉場一開始就先載下一張圖
    if (!await cross(quick, async () => { await Promise.all([quick || fx ? 0 : wait(560), ready]); cur = id; lift(); topic = i == null ? best(r) : i; $('#region').hidden = false; $('#world').classList.add('gone'); region(quick || !!fx); follow(true); aim($('#back')); }, fx && { k: fx, to: id })) return; idle();
    const t = topic; await wait(900); if (cur !== id || topic !== t || !$('#card').hidden || !$('#list').hidden) return; if (topicNow().lessons.some((l) => fresh.has(l.code))) play(); else hello();
  }
  // 閒著的時候先載新手村的另一張。大地圖的島等人要去看才載（滑到「看整個世界」就先開始）。省流量模式不載
  function idle() { if (thrifty()) return; nap(1500).then(() => later(() => { if (cur && last) dye(last.art); })); if (idle.on) return; idle.on = true; nap(1200).then(acts); nap(3500).then(() => later(() => { const twin = REG.find((x) => village(x) && x.id !== cur && village(byId(cur))); if (twin) prime(twin.id); })); }
  function leave() { const id = cur && root(byId(cur)).id; if (id && !busy) return cross(false, async () => { await Promise.all([wait(560), Promise.race([Promise.all([coast(), ...ISL.filter(vivid).map((r) => load((ART.regions[r.id] || {}).tint))]), nap(4000)])]); cur = hero = null; lift(); stir(null); rinse(); $('#region').hidden = true; $('#world').classList.remove('gone'); world(); bring(id); aim($(`[data-r="${id}"]`)); }); }
  // 走到某個主題的路上（外框的「下一步」、課程頁回來）；沒有這個主題就不理
  function go(tid) {
    const f = TOP.get(tid); if (!f) return; if (!started || busy) { goal = tid; return; } if (cur !== f.r.id) { enter(f.r.id, f.i); return; }
    shut(); unlist(); topic = f.i; region(); follow(); report(); if (topicNow().lessons.some((l) => fresh.has(l.code))) play(); else { met.add(tid); say(speech()); }
  }
  // 退一層：卡片 → 清單 → 大地圖 → 關掉整張地圖
  function back() { if (drop() || unlist()) return; if (cur) leave(); else if (!busy) post({ t: 'map:close' }); }

  function redraw() {   // 重畫時卡片和焦點都留著，螃蟹說到一半的話接著說完
    if (!started || innerWidth < 50 || busy) return; const a = document.activeElement, was = ['r', 'l', 't', 'w', 'x', 'more', 'boss', 'dock', 'hero'].map((q) => a && a.dataset && a.dataset[q] != null && `[data-${q}="${a.dataset[q]}"]`).find(Boolean), left = $('#say').hidden ? 0 : say.end - Date.now(), d = opener && !$('#card').hidden ? opener.dataset : {}, k = ['l', 'w', 'x', 'r', 'boss', 'dock', 'hero'].filter((q) => d[q] != null).map((q) => `:is(.node, .why, .isle, #hero)[data-${q}="${d[q]}"]`)[0] || ''; if (cur) region(true); else world(); if (was && !a.isConnected) aim($(was)); if (cur && left > 300) say(speech(), left); report(); lift(); if (!$('#card').hidden) { const e = k && $(k); if (e) { opener = e; e.classList.add('sel'); yields(e); } else { opener = null; shut(); } }
  }
  function progress(m) {
    const list = (a) => (Array.isArray(a) ? a : []).map(codeOf).filter(Boolean), was = JSON.stringify([[...P.pass], [...P.beat], [...P.won], P.next, P.hud, ROUTE, STOPS, MINE]); const pass = new Set(list(m.done)), beat = new Set(m.beat ? list(m.beat) : pass);
    if (Array.isArray(m.route)) { ROUTE = m.route.filter((c) => ALL.has(c)); STOPS = (Array.isArray(m.stops) ? m.stops : []).filter((s) => ISL.some((r) => r.id === s.land)); MINE = !!m.mine; }
    P.next = codeOf(m.next) || null; if (P.next && (pass.has(P.next) || !ALL.get(P.next).l.live)) P.next = null; if (!P.next) P.next = ROUTE.find((c) => ALL.get(c).l.live && !pass.has(c)) || null;   // 還沒開始的人：下一課就是路線的第一課
    if (m.pages) P.pages = m.pages; if (m.hud) P.hud = m.hud; if (Array.isArray(m.won)) P.won = new Set(m.won.filter((t) => TOP.has(t)));
    // 第一次開地圖：之前過的都當作播過了。一口氣多出很多課的（換電腦登入）也不播
    if (!seen) { const s = store('localStorage', 'pd-map-seen'); seen = new Set(Array.isArray(s) ? s : beat); }
    const before = [...seen].join(); for (const c of seen) if (!beat.has(c)) seen.delete(c); const more = [...beat].filter((c) => !seen.has(c)); if (more.length > 3) more.forEach((c) => seen.add(c)); fresh = new Set(more.length > 3 ? [] : more); if ([...seen].join() !== before || !store('localStorage', 'pd-map-seen')) store('localStorage', 'pd-map-seen', [...seen]);   // 只有真的打贏的（beat）才播小怪倒下
    const had = P.beat; P.pass = pass; P.beat = beat; hear(); if (!started) { goal = goal || m.at || null; return start(P.hud); } if (JSON.stringify([[...pass], [...beat], [...P.won], P.next, P.hud, ROUTE, STOPS, MINE]) === was) return;
    if (playing) { play.again = true; return; } if (beat.size !== had.size) { shut(); store('sessionStorage', 'pd-map-at', null); } redraw(); if (cur) play();
  }

  addEventListener('click', (e) => {
    const b = e.target.closest('button,a,[data-n],#say'), out = !e.target.closest('#card'); if (!b) { hush(); if (out) drop(); return; } const d = b.dataset;
    if (d.go) { const t = cur && topicNow(); store('sessionStorage', 'pd-map-at', t && t.lessons.some((l) => l.code === d.go) ? t.id : ALL.get(d.go).t.id); return; }   // 去上課：記住從哪條路走的
    if (d.n) { const n = $(d.n === 'boss' ? '.node.boss' : d.n === 'more' ? '[data-more]' : `.node[data-l="${d.n}"]`); if (n) n.click(); return; } const spoke = !$('#say').hidden; hush(); if (b.id === 'say' && say.hint) return wave(); if (d.hero || b.id === 'say') { shut(); if (cur && !playing) { const q = lead(); if (q.away && !spoke) { say(speech()); if (!$('#say').hidden) return; } q.go(); } return; }   // 會離開這條路的：先說要去哪，再點一下才走
    if (d.j) { jump(d.j); return; } if (d.hop) { hop(d.hop); return; } if (d.pick) { dockCard(opener, true); return; } if (d.sail) { const to = nextStop(); if (!to || to.land !== d.sail) store('localStorage', 'pd-map-free', 1); shut(); enter(d.sail, null, false, 'sail'); return; } if (d.free) { store('localStorage', 'pd-map-free', 1); shut(); enter(d.free); return; }
    if (d.x) { if (e.pointerType === 'mouse' || !e.detail) { unpeek(); hop(d.x); } else portalCard(b); return; } if (d.dock) { unpeek(); dockCard(b); return; } if (b.id === 'home') { post({ t: 'map:close' }); return; } if (d.l || d.boss) unpeek();
    if (d.r) { if (!gate(d.r, b)) enter(d.r); } else if (d.t) { store('localStorage', 'pd-map-signs', 1); shut(); topic = +d.t; region(); aim($(`.mark[data-t="${d.t}"]`)); follow(); report(); play(); hello(); }
    else if (d.w) whyCard(+d.w, b); else if (d.l) lessonCard(ALL.get(d.l).l, b); else if (d.more) list('list'); else if (d.boss) bossCard(b); else if (d.win) win(d.win === '1');
    else if (b.classList.contains('x')) { if (b.closest('#list')) unlist(); else drop(); } else if (b.id === 'back') leave(); else if (b.id === 'listbtn') list('list'); else if (b.id === 'others') others(b);
  });
  addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if ($('#card').classList.contains('peek') && !$('#card').hidden) unpeek(); else back(); });   // 滑過跳出來的卡片：Esc 只收卡片
  for (const k of ['pointerover', 'focusin']) addEventListener(k, (e) => { const b = e.target.closest && e.target.closest('.isle'); if (b) { prime(b.dataset.r); hue(b); } });   // 滑過就先載那塊地的圖，島也上色
  $('#region').addEventListener('scroll', () => document.body.classList.toggle('scrolled', $('#region').scrollTop > 8), { passive: true });
  document.addEventListener('visibilitychange', () => { document.body.classList.toggle('paused', document.hidden); if (!document.hidden) play(); });
  addEventListener('pageshow', (e) => { if (e.persisted) store('sessionStorage', 'pd-map-at', null); });
  const greet = () => { if (!started || !greet.due) return; greet.due = false; if (!cur) bring(here()); aim(cur ? $('#back') : $('.isle.here')); };   // 剛攤開：焦點放到「你在這裡」那座島，還沒畫好就等畫好
  addEventListener('message', (e) => {
    if (e.source !== parent || e.origin !== location.origin || !e.data) return; const m = e.data;
    if (m.t === 'map:progress') progress(m); else if (m.t === 'map:focus' || (m.t === 'map:to' && m.topic)) go(m.t === 'map:focus' && P.next && ALL.get(P.next).t.id === m.topic ? seat(P.next).t.id : m.topic); else if (m.t === 'map:to') { if (busy || !started) goal = ''; else leave(); } else if (m.t === 'map:here') { greet.due = true; greet(); } else if (m.t === 'map:live') { if (started) list('live'); } else if (m.t === 'map:shut') { shut(); unlist(); hush(); } else if (m.t === 'map:esc') back();
  });
  // 只有高度變（手機網址列收放）就重畫、卡片留著；寬度變了才收掉卡片。收在首頁捲軸裡時寬度是 0，等攤開再畫
  let rz, wasW = 0; const sized = () => { if (innerWidth < 50) return; if (!started) { hold(); return start(); } clearTimeout(rz); rz = setTimeout(() => { if (innerWidth < 50) return; if (innerWidth !== wasW) shut(); wasW = innerWidth; redraw(); play(); }, 120); };
  addEventListener('resize', sized); if (window.ResizeObserver) new ResizeObserver(() => { if (!started) sized(); }).observe(document.documentElement);

  // ---------- 開始 ----------
  let told1 = false, ready = false, hear; const heard = new Promise((f) => (hear = f));   // 外框講過按鈕在哪了嗎；字型和木牌好了嗎；進度送到了嗎（還沒送到就開，會當成沒上過課、停錯地方）
  function start(heard) {
    told1 = told1 || !!heard; if (started || !ready || !told1 || innerWidth < 50) return; started = true; wasW = innerWidth;
    lift();
    const tid = goal || store('sessionStorage', 'pd-map-at'), left = routeLeft(), f = TOP.get(tid) || (left.length ? seat(guided() ? P.next : left[0]) : null); goal = null; store('sessionStorage', 'pd-map-at', null); if (!f) world(); greet(); if (f) enter(f.r.id, f.i, true); else report();   // 沒有指定要去哪：停在下一課那一站（第一次來就是新手村），路線走完了才先看整個世界
  }
  const css = document.documentElement.style, puff = have('cloud-puff'); if (puff) { css.setProperty('--puff', `url('${src(puff.img)}')`); css.setProperty('--pn', puff.n || 1); } document.body.classList.toggle('nocloud', !puff);
  post({ t: 'map:ready' });
  const wood = Promise.all([['off', '--plank-off'], ['on', '--plank-on'], ['post', '--post'], ['rope', '--rope'], ['ui', '--plank-ui']].map(async ([k, v]) => { const p = have('plank-' + k); if (!p || !await load(p.img)) return ''; css.setProperty(v, `url('${src(p.img)}')`); return src(p.img); })).then(([off, on, , , ui]) => { document.body.classList.toggle('noplank', !off); if (off) post({ t: 'map:wood', off, on: on || off, ui: ui || off }); });
  const font = document.fonts && document.fonts.load ? document.fonts.load('17px Huninn', '學').catch(() => 0) : Promise.resolve();
  const late = Promise.all([wood, font]).then(() => { settled = true; if (started) redraw(); }); nap(5000).then(() => { settled = rimmed = true; $('#world').classList.remove('early'); });
  Promise.race([late, nap(1500)]).then(() => { ready = true; start(); }); const hold = () => { if (!hold.on && innerWidth > 49) { hold.on = true; nap(700).then(() => Promise.race([heard, nap(3500)])).then(() => start(true)); } }; hold(); [puff].filter(Boolean).map((s) => s.img).forEach(load);
  window.GAMEMAP = { kept, REG, get ROUTE() { return ROUTE; }, get STOPS() { return STOPS; }, routeLeft, jump, enter, leave, get last() { return last; }, bare: (q) => bare(last.art, q, last.w, last.h), get at() { return { cur, topic: cur ? topicNow().id : null, busy, playing, started, fresh: [...fresh] }; }, get tint() { return { ready: !!(last && cur && dyed(last.art) && dry(last.art)), dyes: [...dyes], lamp: [...lamp], hot, inked: { ...inked }, size: [lit, glow].map((c) => [c.width, c.height]) }; }, plots: (t, l) => plots(t, last.art, l) };   // 給檢查腳本 src/map-check.mjs 看的
})();

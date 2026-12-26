/* 遊戲式學習地圖的本體（在 map/embed.html 裡，外面包著首頁捲軸或 map.html）。
   資料：window.MAP（mindmap/map-data.js，試算表產生）、window.ART（game/art.js，src/map3d/pack.py 產生），都不要手改。
   某塊地、某個角色還沒有圖時用色塊頂著，圖補上不用改這裡。
   跟外框（map-chrome.js）的訊息
     收 map:progress {done:[過關的課號], won:[主題], next:課號, pages:{課號:網址}, hud:{base,prog,acct}, at:主題}   hud＝外框按鈕佔掉的範圍 [左,上,右,下]；at＝重新整理前在哪條路，只有第一次會看
        map:focus {topic}＝走到那條路   map:to {topic}＝按了返回鍵，null＝回大地圖   map:here＝剛攤開，焦點放到「你在這裡」那座島   map:live＝開「已上線」清單   map:shut＝收掉清單和卡片   map:esc＝退一層   map:still、map:play＝不用做事
     送 map:ready   map:panel {key, at, box}：key 是 null＝大地圖、t:T4＝在那條路上、p:list 和 p:live＝開著清單；at＝在哪條路；box＝清單或卡片蓋住哪裡   map:off＝「已上線」清單關了，焦點還給那顆鈕   map:wood {off, on, ui}＝裁好的木牌圖，外框的鈕用同一塊（ui＝染深的，按鈕用）   map:close＝在最外層按 Esc   map:won {topic, on}
   存在瀏覽器裡的（存不了也能用）：localStorage 的 pd-map-seen＝播過過關動畫的課；sessionStorage 的 pd-map-at＝從哪條路去上課，回來就回到那裡 */
(() => {
  const $ = (s) => document.querySelector(s), $$ = (s) => [...document.querySelectorAll(s)];
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const ART = window.ART || { v: '', regions: {}, sprites: {} }, REG = ((window.MAP || {}).regions || []).map((r) => ({ ...r, topics: (r.topics || []).filter((t) => (t.lessons || []).length) })).filter((r) => r.topics.length);   // 還沒有課的主題、沒有主題的地不畫
  const byId = (id) => REG.find((r) => r.id === id), lessons = (r) => r.topics.flatMap((t) => t.lessons);
  const ALL = new Map(), CODE = new Map(), TOP = new Map();   // 課的代號 → 那一課；課號 → 代號；主題 → 在哪塊地的第幾條路
  REG.forEach((r) => r.topics.forEach((t, i) => { TOP.set(t.id, { t, r, i }); t.lessons.forEach((l) => { ALL.set(l.code, { l, t, r }); CODE.set(l.id, l.code); }); }));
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
  const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  // 縮成 w×h 再讀像素：在背景解碼，畫面不會頓；舊瀏覽器就直接用圖
  async function shrink(f, w, h) {
    let b = await load(f); if (!b) return null; try { b = await createImageBitmap(await (await fetch(src(f), { cache: 'force-cache' })).blob(), { resizeWidth: w, resizeHeight: h, resizeQuality: 'medium' }); } catch (e) { /* 用原圖 */ }
    const g = canvas(w, h).getContext('2d', { willReadFrequently: true }); g.drawImage(b, 0, 0, w, h); return g.getImageData(0, 0, w, h).data;
  }
  // 每張圖「真的有畫東西」的範圍（格子的幾分之幾，所有格疊起來）。載好時量一次，量不到用這裡的
  const INK = { stone: [.03, .31, .95, .95], done: [.03, .06, .95, .95], mon: [.1, .12, .9, .9], gate: [.15, .03, .87, .87], golem: [.14, .04, .86, .86], crab: [.08, .17, .9, .88], plank: [.02, .38, .97, .62], any: [.04, .04, .96, .96] };
  const ink = (n) => (have(n) && have(n).ink) || INK[n === 'node-done' || n === 'node-own' ? 'done' : { node: 'stone', gate: 'gate', gole: 'golem', crab: 'crab', plan: 'plank', mona: 'mon', monb: 'mon', monc: 'mon' }[n.slice(0, 4)]] || INK.any;
  async function measure(n) {
    const s = have(n); if (!s || s.ink) return;
    try {
      const k = s.n || 1, q = k > 1 ? 64 : 224, d = await shrink(s.img, q * k, q); if (!d) return; let l = q, t = q, r = -1, b = -1;
      for (let y = 0; y < q; y++) for (let x = 0; x < q * k; x++) if (d[(y * q * k + x) * 4 + 3] > 60) { const u = x % q; if (u < l) l = u; if (u > r) r = u; if (y < t) t = y; if (y > b) b = y; }
      if (r > l && b > t) s.ink = [l / q, t / q, (r + 1) / q, (b + 1) / q];
    } catch (e) { /* 讀不到像素就用預設值 */ }
  }
  // 按鈕的木牌：同一塊染深，跟島名、主題名的牌子一眼分得開
  const dyed = (c) => { const k = canvas(c.width, c.height), g = k.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'multiply'; g.fillStyle = '#86654A'; g.fillRect(0, 0, k.width, k.height); g.globalCompositeOperation = 'destination-in'; g.drawImage(c, 0, 0); return k; };
  // 木牌、木樁、麻繩四周是空的，先裁掉再給 CSS 用
  async function crop(n, v, dye) {
    await measure(n); const s = have(n), i = s && await load(s.img); if (!i) return false; const b = ink(n), W = i.naturalWidth, H = i.naturalHeight, c = canvas(Math.round((b[2] - b[0]) * W), Math.round((b[3] - b[1]) * H)); c.getContext('2d').drawImage(i, -b[0] * W, -b[1] * H);
    return new Promise((ok) => { try { (dye ? dyed(c) : c).toBlob((x) => { const u = x && URL.createObjectURL(x); if (u) document.documentElement.style.setProperty(v, `url(${u})`); ok(u); }); } catch (e) { ok(false); } });
  }
  const sp = (n, cls, c, extra = '') => { const s = have(n); return `<i class="sp ${cls}${s ? (s.n > 1 ? ' run' : '') : ' none'}" style="${c ? `left:${c[0].toFixed(1)}px;top:${c[1].toFixed(1)}px;width:${c[2].toFixed(1)}px;height:${c[2].toFixed(1)}px;` : ''}${s ? `--n:${s.n || 1};background-image:url('${src(s.img)}');` : ''}${extra}"></i>`; };

  // ---------- 方框：lap＝重疊多少（g＝至少要隔多遠），gap＝兩框距離 ----------
  const R = (l, t, r, b) => ({ l, t, r, b });
  const lap = (a, b, g = 0) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l) + g) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t) + g);
  const gap = (a, b) => Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));
  const slim = (q, k) => { const x = (q.r - q.l) * k / 2, y = (q.b - q.t) * k / 2; return R(q.l + x, q.t + y, q.r - x, q.b - y); };
  // 外框的按鈕佔掉哪些地方（畫面座標）；走進一塊地就全部收起來，外框還沒說之前先當作在左下角
  const hud = () => { const g = P.hud || {}, r = (a) => (a ? R(...a) : null); return { base: cur ? R(-9, innerHeight - 8, -8, innerHeight) : r(g.base) || R(0, innerHeight - 64, Math.min(innerWidth, 330), innerHeight), prog: r(g.prog), acct: r(g.acct) }; };

  // ---------- 大地圖：第一塊放中間，其他圍在四周（手機排兩欄）。島盡量放大，島、木牌、標題、按鈕都不碰到 ----------
  const here = () => (P.next ? ALL.get(P.next).r : REG.find((r) => r.topics.some(open)) || (P.pass.size ? ALL.get([...P.pass].pop()).r : REG[0]) || {}).id;   // 你在這裡＝下一課在的那座島；兩種外框給的 next 一樣，看到的就一樣
  // 島的輪廓：從上到下切成 BAND 排，每一排左右畫到哪（格子的幾分之幾）。圖還沒載到就先當橢圓
  const BAND = 80, rims = new Map();
  async function rim(f) {
    try { const d = await shrink(f, BAND, BAND); if (d) rims.set(f, Array.from({ length: BAND }, (_, y) => { let l = BAND, r = -1; for (let x = 0; x < BAND; x++) if (d[(y * BAND + x) * 4 + 3] > 30) { if (x < l) l = x; r = x; } return r < 0 ? null : [l / BAND, (r + 1) / BAND]; })); } catch (e) { /* 讀不到像素就用橢圓 */ }
  }
  // 一座島連它的木牌和雲霧：以中心為準，每 STEP 像素一排，左右各到多遠
  const STEP = 6, NONE = 1e6;
  function shape(r, z, [sw, sh], o) {
    const L = Array(2 * o).fill(NONE), R1 = Array(2 * o).fill(-NONE), rows = rims.get((ART.regions[r.id] || {}).island), fog = !lessons(r).some((l) => l.live), add = (k, a, b) => { L[k] = Math.min(L[k], a); R1[k] = Math.max(R1[k], b); };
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
    const room = U.map((a, i) => (i ? [8 - a.l, W - 8 - a.r, 8 - a.t, total - 8 - a.b] : [Math.max(8 - a.l, W * .42), Math.min(W - 8 - a.r, W * .58), Math.max(8 - a.t, total * .36), Math.min(total - 8 - a.b, total * .6)])); if (room.some((a) => a[0] > a[1] || a[2] > a[3])) return null;   // 第一塊（新手村）留在中間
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
    const s = isle.map((e) => e.querySelector('.sign')), now = s.map((e) => e.lastChild.textContent); s.forEach((e, i) => { const n = lessons(REG[i]).filter((l) => l.live).length; if (n) e.lastChild.textContent = `你在這裡・會了 ${n} 課`; });
    const out = s.map((e) => [e.offsetWidth, e.offsetHeight]); s.forEach((e, i) => { e.lastChild.textContent = now[i]; }); return out;
  }
  let laid = null, settled = false; const HAZE = 34, sunk = (h) => Math.min(h.base.t, h.prog ? h.prog.t : NONE) - HAZE;   // 大地圖要捲動時，底部按鈕後面墊一層海的深色，從這個高度開始
  function arrange(W, H, sign, title, h) {
    const key = JSON.stringify([W, H, sign, title, h, rims.size]); if (laid && laid.key === key) return laid; const n = REG.length - 1, FAR = 1e4;
    for (let total = H; ; total += 60) {
      const low = total - H, walls = [R(-FAR, -FAR, title.r, title.b), R(-FAR, h.base.t + low, h.base.r, FAR), ...(h.prog ? [R(h.prog.l, h.prog.t + low, h.prog.r > W - 40 ? FAR : h.prog.r, FAR)] : []), ...(h.acct ? [R(h.acct.l, -FAR, FAR, h.acct.b)] : []), ...(low ? [R(-FAR, sunk(h) + low, FAR, FAR)] : [])];
      const from = [.5, .6, .4].flatMap((cy) => [0, .24, -.24, .48, -.48].map((a0) => REG.map((r, i) => { const a = Math.PI * (1 + ((i - 1) * 2) / n) + a0; return i ? [W / 2 + W * .37 * Math.cos(a), total * (.5 + .3 * Math.sin(a))] : [W / 2, total * cy]; })));
      const units = (z) => { const o = Math.ceil((.66 * z) / STEP) + 2; return REG.map((r, i) => shape(r, i ? z : z * 1.08, sign[i], o)); }, fit = (z) => { const U = units(z); for (const f of from) { const p = settle(f, U, W, total, walls, 9); if (p) return p; } return null; };
      let lo = 150, hi = Math.min(W * .36, total * .62), pos = fit(lo); if (!pos) { if (total > H + 600) return (laid = { key, z: lo, total, pos: from[0] }); continue; }
      while (hi - lo > 3) { const z = (lo + hi) / 2, p = fit(z); if (p) { lo = z; pos = p; } else hi = z; }
      const U = units(lo); for (const g of [16, 28, 44]) { const p = settle(pos, U, W, total, walls, g); if (!p) break; pos = p; } return (laid = { key, z: lo, total, pos });
    }
  }
  function world() {
    if (!REG.length) { $('#islands').innerHTML = '<p class="oops">地圖沒載好，請重新整理。</p>'; return; }
    const el = $('#world'), W = el.clientWidth, H = innerHeight, home = here(), h = hud(), n = REG.length - 1;
    $('#islands').innerHTML = REG.map((r, i) => {
      const live = lessons(r).filter((l) => l.live), ok = live.filter((l) => P.pass.has(l.code)).length, gold = r.topics.some((t) => P.won.has(t.id)), art = ART.regions[r.id] || {};
      const line = !live.length ? '課程準備中' : r.id === home ? '你在這裡' + (ok ? `・會了 ${ok} 課` : '') : ok ? `會了 ${ok}／${live.length} 課` : `${live.length} 課可以上`;
      return `<button class="isle${live.length ? '' : ' soon'}${r.id === home ? ' here' : ''}" type="button" data-r="${r.id}" style="--d:${-i * 1.3}s"><span class="pic${art.island ? '' : ' none'}"${art.island ? ` style="background-image:url('${src(art.island)}')"` : ''}></span>${live.length && art.island ? '' : '<span class="fog"><i class="puff"></i><i class="puff"></i><i class="puff"></i></span>'}${ok ? `<span class="flag">${sp(live.some((l) => P.beat.has(l.code)) ? 'node-done' : 'node-own', '', null, `--sd:${-i * .4}s`)}</span>` : ''}${r.id === home ? sp('crab-idle', 'crab', null, 'left:55%;top:37%;width:33%;height:33%;--f:210ms') : ''}<span class="sign wood">${gold ? `<i class="guard">${sp('golem-done', '', null)}</i>` : ''}${esc(r.name)}<small>${line}</small></span>${gold ? '<span class="vh">，做出成果了</span>' : ''}</button>`;
    }).join('');
    const isle = $$('.isle'), calm = el.scrollTop === (bring.y || 0), words = document.createRange(); words.selectNodeContents($('.top')); const tt = words.getBoundingClientRect(), title = R(tt.left, 0, tt.right, tt.bottom + el.scrollTop);
    let size, big, pos, total;
    if (W <= 640) {
      const cols = W > 560 ? 3 : 2, top = title.b + 12; size = (W * .94) / cols; big = Math.min(W * .6, 320); const row = size * 1.2 + 14;
      pos = REG.map((r, i) => (i ? [W * (.03 + (.94 * (((i - 1) % cols) + .5)) / cols), top + big * 1.12 + size / 2 + row * Math.floor((i - 1) / cols) + ((i - 1) % cols === 1 ? size * .12 : 0)] : [W / 2, top + big / 2]));
      total = Math.max(H, top + big * 1.12 + row * Math.ceil(n / cols) + size * .1 + H - sunk(h));
    } else { const a = arrange(W, H, boards(isle), title, h); size = a.z; big = size * 1.08; pos = a.pos; total = a.total; }
    isle.forEach((e, i) => { e.style.left = pos[i][0] + 'px'; e.style.top = pos[i][1] + 'px'; e.style.width = (i ? size : big) + 'px'; });
    el.classList.toggle('early', !settled && W > 640); el.classList.toggle('deep', total > H + 1); el.style.setProperty('--haze', H - sunk(h) + 'px'); $('#islands').style.height = $('#routes').style.height = total + 'px'; $('#routes').setAttribute('viewBox', `0 0 ${W} ${total}`);
    $('#routes').innerHTML = W <= 640 ? '' : pos.slice(1).map(([x, y]) => { const [a, b] = pos[0], mx = (a + x) / 2 + (y - b) * .14, my = (b + y) / 2 - (x - a) * .14; return `<path d="M${a} ${b}Q${mx} ${my} ${x} ${y}"/>`; }).join(''); if (calm) bring(bring.id || home); if (settled && !still() && have('crab-walk')) load(have('crab-walk').img);   // 點島時馬上就要跑
  }

  // 大地圖要捲動時：捲最少的距離，讓這座島連木牌完整露在底部按鈕上面。記住捲到哪：沒有人再捲過的話，重排以後照樣捲到那座島
  function bring(id) {
    const w = $('#world'), e = $(`[data-r="${id}"]`); if (e && w.classList.contains('deep')) { const q = [e.firstElementChild, e.querySelector('.sign')].map((n) => n.getBoundingClientRect()), low = Math.max(...q.map((b) => b.bottom)) - sunk(hud()) + 10, high = Math.min(...q.map((b) => b.top)) - 10; w.scrollTop += low > 0 ? low : Math.min(0, high); } bring.id = id; bring.y = w.scrollTop;
  }

  // ---------- 小地圖的底圖：寬螢幕用橫的、直的用直的 ----------
  const pick = (id) => { const a = ART.regions[id] || {}, up = narrow() || innerWidth / innerHeight < 1.2, g = up ? a.tall : a.wide; return g && !bad.has(g.img) ? g : blank(byId(id), up); };
  // 還沒有圖：草地色塊、一條 S 形路、木牌平均排開，先能走
  const blank = (r, up) => ({ none: true, ratio: up ? 2 / 3 : 1.5, cols: 10, rows: 10, free: Array(10).fill('1'.repeat(10)), slots: Object.fromEntries(r.topics.map((t, i) => [t.id, { at: up ? [i % 2 ? 67 : 33, 15 + 9 * Math.floor(i / 2)] : [(100 * (i + .5)) / r.topics.length, 31], road: up ? [[30, 88], [66, 80], [68, 68], [34, 62], [33, 51], [58, 45]] : [[10, 75], [24, 60], [40, 74], [56, 57], [70, 72], [86, 56]] }])) });
  // 空草地：先補掉被圍住的小洞，再做累加表，之後查一個方框只要一步
  function grid(g) {
    if (g.sum) return g; const f = g.free.map((r) => [...r].map((c) => +(c === '1'))), near = (r, c) => { let n = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if ((i || j) && f[r + i] && f[r + i][c + j]) n++; return n; };
    g.cell = f.map((row, r) => row.map((v, c) => v || +(near(r, c) > 6))); g.sum = g.lit = sums(g.cell); return g;
  }
  const sums = (a) => { const s = [new Float64Array(a[0].length + 1)]; a.forEach((row, r) => { const q = new Float64Array(row.length + 1); row.forEach((v, c) => { q[c + 1] = q[c] + s[r][c + 1] - s[r][c] + v; }); s.push(q); }); return s; };
  // 課名是深色字，底圖太暗對比會不到 4.5：每一格記下夠亮的像素佔幾成，寫字的地方暗的不能超過 8%
  const lin = Float32Array.from({ length: 256 }, (_, v) => ((v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4));
  async function shade(g) {
    if (g.none || g.shaded) return false; g.shaded = true;
    try {
      const q = 8, W = g.cols * q, d = await shrink(g.img, W, g.rows * q); if (!d) return false;
      g.lit = sums(g.cell.map((row, r) => row.map((v, k) => { if (!v) return 0; let n = 0; for (let i = 0; i < q; i++) for (let j = 0; j < q; j++) { const p = ((r * q + i) * W + k * q + j) * 4; n += .2126 * lin[d[p]] + .7152 * lin[d[p + 1]] + .0722 * lin[d[p + 2]] > .265; } return n / q / q; }))); return true;
    } catch (e) { return false; }   // 讀不到像素就不挑
  }
  // 方框 q 裡有幾成不是空草地（1＝全部都不行）
  const bare = (g, q, w, h, s = g.sum) => { const c0 = Math.floor((q.l / w) * g.cols), c1 = Math.ceil((q.r / w) * g.cols), r0 = Math.floor((q.t / h) * g.rows), r1 = Math.ceil((q.b / h) * g.rows); if (c0 < 0 || r0 < 0 || c1 > g.cols || r1 > g.rows || c1 <= c0 || r1 <= r0) return 1; return 1 - (s[r1][c1] - s[r0][c1] - s[r1][c0] + s[r0][c0]) / ((c1 - c0) * (r1 - r0)); };

  // 會動的背景小塊（水車、旗、火）：art.js 每塊地的 life，疊在底圖上面、路的下面。底圖載好才載；減少動態、省流量不載；離開那塊地就拿掉
  $('#scene').insertAdjacentHTML('afterend', '<div id="life" aria-hidden="true"></div>');
  async function stir(g) {
    const box = $('#life'), f = g && g.life && g.life.length && !still() && !(navigator.connection || {}).saveData ? g.img : ''; if ((box.dataset.f || '') === f) return; box.dataset.f = f; box.innerHTML = ''; if (!f) return;
    await load(f); const ok = await Promise.all(g.life.map((p) => load(p.img))); if (box.dataset.f !== f) return;
    box.innerHTML = g.life.map((p, i) => (ok[i] ? `<i class="sp run" style="left:${p.x}%;top:${p.y}%;width:${p.w}%;height:${p.h}%;--n:${p.n || 1};--sd:${-i * 370}ms;background-image:url('${src(p.img)}')"></i>` : '')).join('');
  }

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
    gate: (x, y, z) => { const b = ink('gate-off'), c = Math.min((1.34 * z) / (b[2] - b[0]), (1.6 * z) / (b[3] - b[1])); return [x - c * mid(b), y + .75 * z - c * b[3], c]; },
    golem: (x, y, z, flip) => { const b = ink('golem-idle'), c = Math.min((1.12 * z) / (b[3] - b[1]), (1.05 * z) / (b[2] - b[0])); return [flip ? x - .21 * z - c * (1 - b[0]) : x + .21 * z - c * b[0], y + .465 * z - c * b[3], c]; },
    crab: (x, y, z) => { const c = 1.38 * z; return [x - c / 2, y - FOOT * c, c]; },
  };
  const inkAt = (n, c, flip) => { const b = ink(n); return flip ? R(c[0] + (1 - b[2]) * c[2], c[1] + b[1] * c[2], c[0] + (1 - b[0]) * c[2], c[1] + b[3] * c[2]) : R(c[0] + b[0] * c[2], c[1] + b[1] * c[2], c[0] + b[2] * c[2], c[1] + b[3] * c[2]); };
  const label = (l) => l.short || l.title.split('：')[0] || l.id;   // 地圖上寫的課名：短名（上線/地圖設定.json），沒填就是冒號前面那段。跟 mindmap/progress.js 的 name 同一個規則，檢查腳本會對
  const nextIn = (t) => { const go = todo(t); return go.find((l) => fresh.has(l.code)) || go.find((l) => l.code === P.next) || go.find((l) => !l.side) || go[0] || null; };   // 剛過、動畫還沒播的先算還沒過：小怪倒下之前螃蟹不能走

  const tally = (t, most) => { const lv = t.lessons.filter((l) => l.live), n = most ? lv.length : lv.filter(isDone).length; return !lv.length ? '課程準備中' : n ? `會了 ${n}／${lv.length} 課` : `${lv.length} 課可以上`; };

  // ---------- 小地圖：路是固定的，課照數量平均排上去；必修在路上，選修在路邊 ----------
  function region(calm) {
    const r = byId(cur), t = r.topics[topic], art = grid(pick(cur)), up = art.ratio < 1, VW = $('#region').clientWidth, VH = innerHeight, hd = hud(), slots = Object.values(art.slots);
    // 圖鋪滿畫面，上下可以裁掉一點（橫圖 26%、直圖 13%）；還是放不下就讓它往下捲
    const keep = up ? .87 : .74, h = Math.max(VH, VW / art.ratio, up ? clamp(690, VH / keep, 820) : 600), w = h * art.ratio, left = (VW - w) / 2, long = h * keep > VH + (up ? 16 : 50), clip = long ? h * keep : VH, top = (clip - h) / 2, px = ([x, y]) => [(x * w) / 100, (y * h) / 100];
    const st = $('#stage'), box = $('#region'); st.style.cssText = `width:${w}px;height:${h}px;left:${left}px;top:${top}px`; st.classList.toggle('none', !!art.none); $('#clip').style.height = clip + 'px'; box.classList.toggle('long', long);
    if (!art.none && $('#scene').dataset.f !== art.img) { $('#scene').dataset.f = art.img; $('#scene').src = src(art.img); } stir(art);
    $('#rname').textContent = r.name; hush(); shade(art).then((ok) => { if (ok && cur && !busy && pick(cur) === art) redraw(); });   // 平常走進來之前就讀好了，這裡是轉向換圖的時候
    document.documentElement.style.setProperty('--barr', (hd.acct ? VW - hd.acct.l + 12 : 24) + 'px');
    view = R(8 - left, 0, VW - 8 - left, clip - top - 6); const base = R(hd.base.l - left - 4, hd.base.t + clip - VH - top - 6, hd.base.r - left + 6, clip - top + 40);   // 捲到最底時，外框按鈕蓋住的地方
    const u = up ? clamp(.85, h / 844, 1.4) : h < 960 ? clamp(.85, h / 850, 1) : Math.min(1.8, h / 960), fs = clamp(VW < 340 ? 15 : 17, (up ? 17 : 19) * u, up ? 25 : 34), b = (up ? 66 : 92) * u, k1 = up ? 1 : Math.max(1, u); st.style.setProperty('--u', k1); $('#names').style.fontSize = fs + 'px';

    // 主題木牌：立在地標旁邊；上面那排按鈕底下不准放，往下推；互相擠到就讓開。直的螢幕要是還擠，只留現在這條的木牌，其他收進「其他主題」那顆鈕
    const plate = (n) => { pen.font = `${narrow() ? 16 : 18}px ${FONT}`; const f = up && pen.measureText(n).width > 118 && forms(n, 16).find((x) => x.lines.length === 2); return (f ? f.lines : [n]).map(esc).join('<br>'); };
    $('#marks').innerHTML = r.topics.map((q, i) => `<button class="mark wood${i === topic ? ' on' : ''}" type="button" data-t="${i}" aria-pressed="${i === topic}">${plate(q.name)}<small>${tally(q, true)}</small></button>${q.plain ? `<button class="why" type="button" data-w="${i}" aria-label="「${esc(q.name)}」在教什麼">?</button>` : ''}`).join('');
    const cap = 12 * k1, foot = (up ? 13 : 20 * k1) + 2, signs = $$('.mark').map((m, i) => { const s = art.slots[r.topics[i].id], W = m.offsetWidth, H = m.offsetHeight; m.style.minWidth = W + 'px'; m.lastChild.textContent = tally(r.topics[i]); return { m, i, W, H, home: s && s.at ? px(s.at) : null }; });   // 用最長的字量，過了幾課都一樣大
    const plan = (j, show) => {   // 第 j 條路、立哪幾塊木牌：算出木牌和拱門放哪，bad＝擠到了
      const id = r.topics[j].id, rd = track((art.slots[id] || slots[0] || blank(r, up).slots[id]).road.map(px)), dots = [], roof = VH < 480 ? view.t : view.t + clip - VH, all = rd.len; for (let d = 0; d <= all; d += 12) dots.push(rd.at(d));
      const plank = show.map((i) => ({ ...signs[i], at: signs[i].home && [...signs[i].home] })), fixP = (p) => { p.at = [clamp(view.l + p.W / 2, p.at[0], view.r - p.W / 2 - cap), Math.max(roof + p.H + cap, p.at[1])]; p.q = R(p.at[0] - p.W / 2, p.at[1] - p.H - cap, p.at[0] + p.W / 2 + cap / 2, p.at[1] + foot); };   // cap＝「?」凸出牌子的地方
      plank.forEach((p, i) => { if (!p.at) p.at = spare(p, plank.filter((q) => q.at), art, w, h, base, dots) || [view.l + p.W / 2 + i * 40, roof + p.H]; }); plank.forEach(fixP);
      for (let k = 0; k < 20; k++) { let hit = false; plank.forEach((a, i) => plank.slice(i + 1).forEach((c) => { if (!lap(a.q, c.q, 5)) return; hit = true; const x = Math.min(a.q.r, c.q.r) - Math.max(a.q.l, c.q.l) + 6, y = Math.min(a.q.b, c.q.b) - Math.max(a.q.t, c.q.t) + 6, j = x < y ? 0 : 1, s = Math.sign(c.at[j] - a.at[j]) || 1, d = (j ? y : x) / 2; a.at[j] -= s * d; c.at[j] += s * d; fixP(a); fixP(c); })); if (!hit) break; }
      // 路的盡頭：拱門和石像。撞到木牌就沿著路往回縮（最多三分之一），石像換到另一邊
      let marks = plank.map((p) => p.q); const gates = [];
      for (let k = 1; k > .66; k -= .02) for (const flip of [false, true]) {
        const p = rd.at(all * k), gc = cellOf.gate(p.x, p.y, b), mc = cellOf.golem(p.x, p.y, b, flip), o = { x: p.x, y: p.y, z: b, k, len: all * k, flip, cell: gc, mcell: mc, stone: inkAt('gate-off', gc), mon: inkAt('golem-idle', mc, flip) };
        o.solid = [o.stone, o.mon]; o.c = (1 - k) * 60 + flip * 1.5 + o.solid.reduce((a, q) => a + bare(art, slim(q, .2), w, h) * 12 + [...marks, base].reduce((c, m) => c + (lap(q, m, 3) ? 25 : 0), 0) + (q.l < view.l || q.r > view.r || q.t < view.t || q.b > view.b ? 30 : 0), 0); gates.push(o);
      }
      const boss = gates.sort((a, c) => a.c - c.c)[0];
      for (const p of plank) {   // 還是碰到的木牌往旁邊讓：上下左右挑移動最少、又不碰到別的
        const hit = () => [...boss.solid, ...plank.filter((e) => e !== p).map((e) => e.q)].some((q) => lap(p.q, q, 3)), [x, y] = p.at; if (!hit()) continue;
        const to = boss.solid.flatMap((q) => [[q.l - p.W / 2 - cap / 2 - 5, y], [q.r + p.W / 2 + 5, y], [x, q.t - foot - 5], [x, q.b + p.H + cap + 5]]).sort((e, f) => Math.hypot(e[0] - x, e[1] - y) - Math.hypot(f[0] - x, f[1] - y));
        if (!to.some((e) => { p.at = e; fixP(p); return !hit(); })) { p.at = [x, y]; fixP(p); }
      }
      marks = plank.map((p) => p.q); const bad = (narrow() && boss.k < .76) || marks.some((q, i) => boss.solid.some((e) => lap(q, e, 2)) || lap(q, base, 2) || marks.slice(i + 1).some((c) => lap(q, c, 2)) || (narrow() && plank[i].home && Math.hypot(plank[i].at[0] - plank[i].home[0], plank[i].at[1] - plank[i].home[1]) > 150));
      return { rd, plank, marks, gates, bad };
    };
    const head = (more) => {   // 上面那排：多一顆「其他主題」或地名塞不下時，手機把地名換到第二排；底邊量完，底下才開始放東西
      const c = document.body.classList, bar = $('.bar'); $('#others').hidden = !more; c.remove('two'); c.toggle('two', narrow() && (more || bar.scrollWidth > bar.clientWidth + 1));
      view.t = Math.max(...$$('.bar > button').map((e) => (e.hidden ? 0 : e.getBoundingClientRect().bottom)), c.contains('two') ? $('#rname').getBoundingClientRect().bottom : 0, hd.acct ? hd.acct.b : 0) + 6 - top;
    };
    // 排版只看課表和畫面，不看進度：能上的課都當成還沒過，小怪和旗子的位置都留著。排好就記起來，過關、插旗、換下一課都不會搬家
    const lv = t.lessons.filter((l) => l.live), some = lv.length > 0, first = lv.find((l) => !l.side) || lv[0], text = (o) => (o.more ? `還有 ${o.more.length} 課` : label(o.l)), key = JSON.stringify([t.id, VW, VH, art.img, art.lit === art.sum, settled, hd.base, hd.acct, KIT.filter((n) => have(n) && have(n).ink).length]);
    const make = () => {
    head(false); const every = signs.map((_, i) => i), few = every.length > 1 && (up || VH < 480) && (signs.reduce((a, p) => a + p.W * p.H, 0) > VW * (hd.base.t - view.t - top) * .2 || every.some((j) => plan(j, every).bad)); if (few) head(true);
    const { rd, plank, marks, gates } = plan(topic, few ? [topic] : every); road = rd;
    // 路佔掉哪裡（每格 4px，1＝不是路）：名字和選修都不能碰到路
    const lane = (len) => { const cols = Math.ceil(w / 4), rows = Math.ceil(h / 4), k = (21 * u) / 4, a = Array.from({ length: rows }, () => new Uint8Array(cols).fill(1)); for (let d = 0; d <= len; d += 5) { const p = rd.at(d), x = p.x / 4, y = p.y / 4; for (let j = Math.max(0, Math.floor(y - k)); j < Math.min(rows, y + k); j++) for (let i = Math.max(0, Math.floor(x - k)); i < Math.min(cols, x + k); i++) if ((i + .5 - x) ** 2 + (j + .5 - y) ** 2 < k * k) a[j][i] = 0; } return { cols, rows, a, sum: sums(a) }; };
    const paper = (len, walls) => ({ art, w, h, u, fs, walls, lane: lane(len), turf: new Map(), wood: new Map() }), inside = (q) => q.l > view.l && q.r < view.r && q.t > view.t && q.b < view.b;
    const best1 = (list) => list.sort((a, c) => a.c - c.c)[0], big = b / 2, draft = paper(gates[0].len, [...marks, base]); let boss = null;
    // 為了「主題成果」四個字換別的拱門位置時，要再看一次有沒有碰到木牌（木牌剛剛讓過位）
    for (const board of [false, true]) for (const o of gates) if (!boss && o.c < gates[0].c + 14 && (o === gates[0] || !o.solid.some((q) => marks.some((m) => lap(q, m, 3))))) { const n = best1(places(o, ways('主題成果', fs), draft, null, board)); if (n) { boss = o; o.name = n; } }
    boss = boss || gates[0]; boss.hit = R(boss.x - big, boss.y - big, boss.x + big, boss.y + big); const L = (road.len = boss.len), walls = [...marks, base], solid = [...walls, ...boss.solid], sheet = paper(L, boss.name ? [...solid, boss.name] : solid);

    // 關卡石、小怪、旗子各佔多大；主路的還要站得下一隻螃蟹（過關以後牠可能站上來）
    const kind = new Map(lv.map((l, i) => [l.code, 'mon' + 'abc'[i % 3]]));
    const body = (o) => { const z = o.z, k = kind.get(o.l.code), e = Math.max(22, z / 2); o.cell = cellOf.stone(o.x, o.y, z); o.base = o.stone = inkAt('node-on', o.cell); o.solid = [o.base]; if (k && !o.more) { o.kind = k; o.mcell = cellOf.mon(k, o.x, o.y, z); o.solid.push(inkAt(k + '-idle', o.mcell), inkAt('node-done', o.cell)); if (!o.side) o.solid.push(inkAt('crab-idle', cellOf.crab(o.x, o.y, z))); } o.hit = R(o.x - e, o.y - e, o.x + e, o.y + e); o.hit.soft = true; return o; };
    const near = (len) => { const a = road.at(len), p = road.at(Math.min(L, len + 2)), q = road.at(Math.max(0, len - 2)), m = Math.hypot(p.x - q.x, p.y - q.y) || 1; return { x: a.x, y: a.y, nx: -(p.y - q.y) / m, ny: (p.x - q.x) / m, len }; };
    const req = t.lessons.filter((l) => !l.side), side = t.lessons.filter((l) => l.side);
    // 一樣東西＝{ o 石台, n 名字, g 螃蟹和牠的話（第一課前面一定留）}，all＝連碎石一共佔到哪。clash＝兩樣東西打架：疊在一起、名字離別人的石台不夠遠、兩個名字黏在一起、碎石踩到別的
    const dot = (q, [x, y]) => x > q.l - 9 * u && x < q.r + 9 * u && y > q.t - 7 * u && y < q.b + 7 * u, flat = (e) => [...e.o.solid, e.o.hit, e.n, e.g && e.g.box, e.g && e.g.talk].filter(Boolean);
    const wrap = (e) => { const a = flat(e); for (const [x, y] of e.o.trail || []) a.push(R(x, y, x, y)); e.all = R(Math.min(...a.map((q) => q.l)), Math.min(...a.map((q) => q.t)), Math.max(...a.map((q) => q.r)), Math.max(...a.map((q) => q.b))); return e; };
    let clear = 0; const rude = (p, q) => (p.n && (q.o.solid.some((e) => gap(p.n, e) < p.n.d + clear) || (q.n && lap(p.n, q.n, 14 * u)))) || (p.g && [p.g.box, p.g.talk].some((c) => c && (lap(c, q.o.hit, 2) || (q.n && lap(c, q.n, 3)) || q.o.solid.some((e) => lap(c, e, 2))))) || (p.o.trail && p.o.trail.some((d) => flat(q).some((e) => dot(e, d))));
    const clash = (a, c) => !!lap(a.all, c.all, 34 * u) && (!!lap(a.o.hit, c.o.hit) || a.o.solid.some((e) => c.o.solid.some((f) => lap(e, f, 2))) || rude(a, c) || rude(c, a));

    // s＝主路石台多大。能上的課先挑：每一課列出「石台和名字都放得下」的位置，再挑互相不打架、最平均的一組；準備中的排進剩下的空位；排不下的收成「還有 N 課」
    const lay = (s, board, room, mute) => {
      clear = room * u; const z = s * .7, free = (o) => o.hit.l > view.l - 4 && o.hit.r < view.r + 4 && !o.solid.some((q) => !inside(q) || walls.some((c) => lap(q, c, 2))), still = [...solid, ...(boss.name ? [boss.name] : [])], keep = (aim, n) => [...still, ...(aim && aim !== boss ? [...aim.solid, aim.hit] : []), ...(n ? [n] : [])], heavy = (a) => a.map((q) => [q, 3000]), tell = (g, aim, n) => (mute ? g : { ...g, talk: talk(g.box, short, heavy(keep(aim, n))).q }), guide = (aim) => stand(aim, s, keep(aim), short, heavy(keep(aim)));
      const gate = wrap({ o: boss, n: boss.name, g: some ? null : tell(guide(null)) }), named = (o, more) => { const g = o.l === first ? guide(o) : null; return g && g.hit ? [] : (board ? [false, true] : [false]).flatMap((e) => places(o, ways(text(o), fs), sheet, g && g.box, e)).map((n) => wrap({ ...more, o, n, g: g && tell(g, o, n), c: more.c + n.c })).filter((e) => !clash(gate, e)); };

      // 主路：先平均分，螃蟹也佔一格（第一課前面；沒課可上就站路口）
      const can = [], any = []; for (let d = L * (req.length > 8 ? .04 : .085); d < L - b * .7; d += 9) { any.push(d); const o = body({ l: req[0] || t.lessons[0], z: s, ...near(d) }); if (bare(art, slim(o.stone, .3), w, h) < .13 && free(o) && !clash(gate, wrap({ o }))) can.push(d); }
      const use = can.length > 4 ? can : any, row = req.map((l) => ({ l })), i0 = some ? row.findIndex((e) => e.l === first) : 0; if (i0 >= 0) row.splice(i0, 0, {});
      const m = Math.max(0, 6 - row.length) * .2, step = Math.max(1, row.length - 1 + 2 * m), pace = s * 1.2; row.forEach((e, i) => { e.i = i; e.d = use[Math.round(((i + m) / step) * (use.length - 1))]; });
      // 選修：小一點，站在路的外側。碎石從路邊直直走過去，一路都要是草地、不能再碰到路
      const seat = []; if (side.length) for (let g = 0; g < 40; g++) { const q = near(L * (.03 + (.95 * g) / 39)); for (const dir of [1, -1]) for (let D = 24 * u; D < s * 5.2; D += 7) {
        const x = q.x + q.nx * dir * D, y = q.y + q.ny * dir * D, turf = art.cell[Math.floor((y / h) * art.rows)]; if (!turf || !turf[Math.floor((x / w) * art.cols)] || (D > 30 * u && !(sheet.lane.a[Math.floor(y / 4)] || [])[Math.floor(x / 4)])) break;
        if (D < z * .6 + 21 * u) continue; const e = inkAt('node-on', cellOf.stone(x, y, z)); if (!inside(e) || bare(art, slim(e, .3), w, h) > .1 || bare(sheet.lane, slim(e, .1), w, h) > 0 || solid.some((f) => lap(e, f, 3))) continue; seat.push({ x, y, q, D, dir, g: g / 39, crowd: way.reduce((a, p) => a + ((p.x - x) ** 2 + (p.y - y) ** 2 < (85 * u) ** 2), 0) });
      } }
      const sit = (l, p) => { const o = body({ l, side: true, z, x: p.x, y: p.y, q: p.q, len: p.q.len, trail: [] }); for (let d = 25 * u, i = 0; d < p.D - z * .4; d += 12.5 * u, i++) { const k = i % 2 ? 1.6 : -1.6; o.trail.push([p.q.x + p.q.nx * p.dir * d + k * p.q.ny, p.q.y + p.q.ny * p.dir * d - k * p.q.nx]); } return free(o) && !o.trail.some((d) => solid.some((q) => dot(q, d))) ? o : null; };
      const seats = (l, all) => { const at = (side.indexOf(l) + .5) / side.length; return seat.map((p) => { let room = NONE ** 2; for (const { o } of all) room = Math.min(room, (o.x - p.x) ** 2 + .81 * (o.y - p.y) ** 2); room = Math.sqrt(room); return { p, sc: room < s * .95 ? -NONE : Math.min(room, s * 2.6) - Math.abs(p.g - at) * s * 1.6 - (p.D / s) * 8 - p.crowd }; }).filter((e) => e.sc > -NONE).sort((a, c) => c.sc - a.sc); };

      // 能上的課：一課一課加，每一步留下最好的幾組；真的放不下才少一課（第一課一定留、後面的先少）
      const jobs = row.filter((e) => e.l && e.l.live).map((e) => ({ l: e.l, i: e.i, list: () => use.flatMap((d) => { const o = body({ l: e.l, z: s, ...near(d) }); return free(o) ? named(o, { i: e.i, d, c: (Math.abs(d - e.d) / (L / step)) * 24 }) : []; }) })).concat(side.filter((l) => l.live).map((l) => ({ l, i: row.length, list: () => seats(l, [gate]).slice(0, 90).flatMap(({ p }, k) => { const o = sit(l, p); return o ? named(o, { d: p.g * L, c: k * .6 }) : []; }) })));
      const wide = jobs.length > 8 ? 8 : 40; let beam = [{ c: 0, set: [gate], miss: [] }];
      for (const { l, i, list } of jobs) {
        const opts = list().sort((a, c) => a.c - c.c), next = [];
        for (const st of beam) {
          const tried = new Set(), prev = i < row.length ? st.set.filter((q) => q.i != null).at(-1) : null;
          for (const e of opts) { const tag = Math.round(e.d / s); if (tried.has(tag) || (prev && e.d < prev.d + pace) || st.set.some((q) => clash(q, e))) continue; tried.add(tag); next.push({ c: st.c + e.c + (prev ? Math.max(0, (i - prev.i) * pace - e.d + prev.d) / s * 8 : 0), set: [...st.set, e], miss: st.miss }); if (tried.size > 7) break; }
          next.push({ c: st.c + (l === first ? 2000 : 400 - i), set: st.set, miss: [...st.miss, l] });
        }
        beam = next.sort((a, c) => a.c - c.c).slice(0, wide);
      }
      if (mute) { const e = beam[0].set.find((q) => q.g); if (e) { e.g.talk = talk(e.g.box, short, heavy([...still, ...beam[0].set.flatMap(flat)])).q; wrap(e); } }   // 話等課名都排好再找空地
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
        for (const plate of [false, true]) for (const e of list) if (!list.done) { const o = body({ ...e.o, more: [e.o.l, ...rest] }), others = set.filter((q) => q !== e), n = best1(places(o, ways(text(o), fs), sheet, null, plate).filter((n) => !others.some((q) => clash(q, wrap({ o, n }))))); if (n) { set[set.indexOf(e)] = { ...e, o, n }; list.done = true; } }
      }
      const names = set.filter((e) => e.n).map((e) => ({ ...e.n, id: e.o === boss ? 'boss' : e.o.more ? 'more' : e.o.l.code }));
      return { s, names, rest, spots: set.slice(1).map((e) => e.o), crab: (set.find((e) => e.g) || {}).g || guide(null), miss: live || (rest.length && !set.some((e) => e.o.more)), bad: live * 1000 + (rest.length - live) * 10 + (rest.length && !set.some((e) => e.o.more) ? 60 : 0) + names.reduce((a, n) => a + (n.board ? 4 : n.cut ? 2 : 0), 0) };
    };
    patch = (q) => bare(art, q, w, h); const far = [...r.topics, ...REG].filter((q) => (q.topics || [q]).some((x) => x.lessons.some((l) => l.live))).map((q) => q.name).sort((a, c) => c.length - a.length)[0] || '', short = measured(some ? ['下一課<br>在這裡。', '走這邊。'] : [`回大地圖去<br>「${soft(far)}」。`, '回大地圖。']);   // 替短的說法留位置就好；要去的地方會變，用最長的名字量
    // 擠不下就把石頭縮小一點再排，挑最不擠的；能上的課還是少了，才准墊木牌，再不行才准離別人的石台近一點，最後連話的位置都讓出來。超過 8 課一定會收起幾課，試一輪就好
    const way = []; for (let d = 0; d <= L; d += 12) way.push(road.at(d));
    const lo = (up ? 34 : 38) * Math.min(1, u), most = clamp((up ? 34 : 42) * u, (L / (req.length + 1)) * .61, (up ? 46 : 68) * u), sizes = [1, .9, .8, .7, .6].map((k) => Math.max(lo, most * k)).filter((v, i, a) => !i || v < a[i - 1] - .4), t0 = performance.now(); let put = null;
    const tries = t.lessons.filter((l) => l.live).length > 8 ? [[true, 10]] : [[false, 10], [true, 10], [true, 5], [true, 5, true]];
    for (const [board, room, mute] of tries) if (!put || put.miss) for (const s of put ? sizes.slice(-2) : sizes) { const p = lay(s, board, room, mute); if (!put || p.bad < put.bad) put = p; if (!put.bad) break; }
    return { few, rd, plank, marks, boss, req: req.length, ...put, trail: put.spots.flatMap((o) => o.trail || []), ms: Math.round(performance.now() - t0) };
    };
    if (!kept.has(key)) { if (kept.size > 40) kept.clear(); kept.set(key, make()); }
    const { few, rd, plank, marks, boss, req, s, spots, names, rest, crab, trail, ms } = kept.get(key), won = P.won.has(t.id), L = boss.len; head(few); road = rd; patch = (q) => bare(art, q, w, h);
    signs.forEach((p) => { const q = plank.find((e) => e.i === p.i); p.m.hidden = !q; const y = $(`.why[data-w="${p.i}"]`); if (y) y.hidden = !q; if (q) { p.m.style.left = q.at[0] + 'px'; p.m.style.top = q.at[1] + 'px'; if (y) { y.style.left = q.at[0] + p.W / 2 - 6 * k1 + 'px'; y.style.top = q.at[1] - p.H + 'px'; } } });
    for (const o of spots) { o.st = o.more ? 'more' : state(o.l); o.stone = inkAt(o.st === 'done' ? 'node-done' : 'node-on', o.cell); o.mon = o.st === 'on' ? inkAt(o.kind + '-idle', o.mcell) : null; }   // 小怪還是旗子

    // 路：邊邊不要太整齊，過了終點就不畫
    let line = ''; for (let d = 0; d < L; d += 7) { const p = road.at(d); line += `${line ? 'L' : 'M'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`; } const svg = $('#roads'); svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.innerHTML = `<defs><filter id="rough" filterUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><feTurbulence type="fractalNoise" baseFrequency=".035" numOctaves="3" seed="4"/><feDisplacementMap in="SourceGraphic" scale="13"/></filter></defs><g filter="url(#rough)" fill="none" stroke-linecap="round" stroke-linejoin="round">${[['#5B4A16', .28, 46], ['#5A3D1B', .75, 37], ['#AE8148', 1, 33], ['#C99E5E', .8, 19]].map(([c, o, k]) => `<path d="${line}" stroke="${c}" stroke-opacity="${o}" stroke-width="${k * u}"/>`).join('')}</g>`;

    const want = nextIn(t), next = spots.find((o) => (o.more || [o.l]).includes(want)), aim = next || (some ? boss : null), far = (o) => Math.abs(o.len - aim.len) + (o.len > aim.len ? 1e4 : 0), full = [...marks, base, ...names, boss.stone, boss.mon, ...spots.flatMap((o) => [...o.solid, o.hit])];
    dodge = [...marks, base, boss.stone, boss.mon, ...spots.flatMap((o) => (o.st === 'off' ? [] : [...o.solid, o.hit]))].map((q) => [q, 3000]).concat(names.map((q) => [q, 0, isDone({ code: q.id })]), spots.flatMap((o) => (o.st === 'off' ? o.solid.map((q) => [q, 200, true]) : []))); const to = lead(); hero = stand(aim, s, full, measured(to.room || to.say), dodge, spots.filter((o) => o.st === 'done' && !o.side).sort((a, c) => far(a) - far(c))[0], to.ahead && measured(to.ahead)); const lost = hero.hit; if (lost) hero = { ...crab, far: true }; if (hero.on) dodge = dodge.filter(([q]) => q !== hero.on.hit); hero.topic = t.id; hero.aim = next ? 'next' : aim ? 'boss' : null;   // lost＝真的沒地方站才回路口
    $('#names').innerHTML = (next ? ((q) => `<i class="halo" style="left:${q.l.toFixed(1)}px;top:${q.t.toFixed(1)}px;width:${(q.r - q.l).toFixed(1)}px;height:${(q.b - q.t).toFixed(1)}px"></i>`)(next.stone) : '') + names.map((q) => `<span class="nm ${q.board ? 'wood' : q.side + (q.dim ? ' dim' : '')}" data-n="${q.id}" style="left:${q.l.toFixed(1)}px;top:${q.t.toFixed(1)}px;width:${(q.r - q.l).toFixed(1)}px">${q.lines.map(esc).join('<br>')}</span>`).join('');
    pave(w, h, trail, u);

    const named = new Set(names.map((q) => q.id)), nodes = $('#nodes'), zi = (y) => 3 + Math.round((20 * y) / h);
    const tip = (id, x, tx, on) => { if (named.has(id)) return ''; pen.font = `16px ${FONT}`; const W = (pen.measureText(tx).width / 2 + 24) * k1; return `<span class="tip wood${on ? ' show' : ''}" style="--tx:${(clamp(view.l + W, x, view.r - W) - x).toFixed(0)}px">${esc(tx)}</span>`; };
    nodes.classList.toggle('calm', !!calm);
    nodes.innerHTML = spots.map((o, i) => { const ox = o.x - o.z / 2, oy = o.y - o.z / 2, rel = (c) => [c[0] - ox, c[1] - oy, c[2]], tx = text(o), id = o.more ? 'more' : o.l.code;
      return `<button class="node ${o.st}${o.side ? ' side' : ''}" type="button" ${o.more ? 'data-more="1"' : `data-l="${o.l.code}"`} style="left:${o.x}px;top:${o.y}px;--s:${o.z}px;--z:${zi(o.y)};--d:${i * .04}s" aria-label="${esc(o.more ? `${tx}，打開課程清單` : `${o.l.title}，${{ on: '可以上', off: '準備中', done: P.beat.has((o.l || {}).code) ? '已過關' : '你說會了' }[o.st]}`)}">${sp(o.st === 'more' ? 'node-off' : o.st === 'done' ? won1(o.l) : 'node-' + o.st, 'im', rel(o.cell), `--sd:${-i * .3}s`)}${o.mon ? sp(o.kind + '-idle', 'mon idle', rel(o.mcell), `--sd:${-i * .37}s`) + sp(o.kind + '-down', 'mon down', rel(o.mcell)) : ''}${tip(id, o.x, tx, o.st !== 'off')}</button>`; }).join('')
      + (() => { const rel = (c) => [c[0] - boss.x + b / 2, c[1] - boss.y + b / 2, c[2]]; return `<button class="node boss${won ? ' done' : ''}" type="button" data-boss="1" style="left:${boss.x}px;top:${boss.y}px;--s:${b}px;--z:${zi(boss.y)};--d:.4s" aria-label="主題成果：${esc(t.goal)}${won ? '，已插旗' : ''}">${sp(won ? 'gate-on' : 'gate-off', 'im', rel(boss.cell), '--f:140ms')}${sp(won ? 'golem-done' : 'golem-idle', 'golem' + (boss.flip ? ' flip' : ''), rel(boss.mcell))}${tip('boss', boss.x, '主題成果', true)}</button>`; })()
      + `<button id="hero" type="button" data-hero="1" aria-label="帶路的螃蟹：${esc(speech()[0].replace(/<[^>]*>/g, ''))}" style="left:${hero.cell[0]}px;top:${hero.cell[1]}px;width:${hero.cell[2]}px;height:${hero.cell[2]}px;--z:${zi(hero.y) + 1}"><span class="in">${['idle', 'walk', 'back', 'cheer'].map((k) => sp('crab-' + k, k)).join('')}</span></button>`;
    pose('idle', hero.right);
    last = { w, h, left, top, clip, long, few, L, req, u, fs, s, ms, view, base, marks, boss, names, trail, hero: hero.box, perch: hero.on ? hero.on.l.id : '', far: !!hero.far, next: next ? label(want) : '', lost: !!lost && !!next && next.l !== first, spots, rest: rest.length, art };
  }
  // 沒有指定位置的木牌：找一塊離路口最近的空草地
  function spare(p, others, art, w, h, base, dots) {
    let best = null; for (let x = view.l + p.W / 2; x <= view.r - p.W / 2; x += 14) for (let y = view.t + p.H; y < view.b - 24; y += 12) { const q = R(x - p.W / 2, y - p.H, x + p.W / 2, y + 22); if (bare(art, q, w, h) > .1 || lap(q, base, 4) || dots.some((d) => d.x > q.l - 34 && d.x < q.r + 34 && d.y > q.t - 30 && d.y < q.b + 40) || others.some((o) => { const [a, c] = o.at; return lap(q, R(a - o.W / 2, c - o.H, a + o.W / 2, c + 22), 8); })) continue; const c = Math.hypot(x - dots[0].x, y - dots[0].y); if (!best || c < best.c) best = { c, v: [x, y] }; }
    return best && best.v;
  }

  // 螃蟹站哪：排前面的先試，跟別的東西疊到、腳下不是草地或路就扣分；hit＝不能站。給了 says（牠要說的話）就連話放哪一起挑，list0＝話要避開的東西。on＝前一個過關的石台：下一課旁邊沒空位，就站遠一點的路上（far）或這個石台旁邊，改說 ahead
  function stand(aim, s, walls, says, list0, on, ahead) {
    const L = road.len, list = [], z = aim ? Math.max(s, aim.z) : s, put = (len, c) => { len = clamp(0, len, L); const p = road.at(len); list.push({ x: p.x, y: p.y + s * .18, len, c, way: true }); };
    if (!aim) for (let i = 0; i < 40; i++) put(L * (.02 + i * .024), i * 1.5);   // 沒課可上：站在路口，被按鈕蓋到就往前走一點
    else {
      if (!aim.l) for (let i = 0; i < 36; i++) put(L * (.98 - i * .025), 20 + i * 2);   // 都過了：路上哪裡空就站哪裡
      if (aim.side) for (const k of [.2, .35, 0]) list.push({ x: aim.q.x + (aim.x - aim.q.x) * k, y: aim.q.y + (aim.y - aim.q.y) * k + s * .18, len: aim.len, c: k * 10 });
      else [1.25, 1.4, 1.15, 1.6, 1.85, 2.1].forEach((m, i) => put(aim.len - m * z, i * 2));
      [[-1.25, .3], [1.25, .3], [-.9, .9], [.9, .9], [1.3, 0], [-1.3, 0], [1.25, -.35], [-1.25, -.35]].forEach(([dx, dy], i) => list.push({ x: aim.x + dx * z, y: aim.y + dy * z, len: aim.len, c: 14 + i }));
    }
    if (ahead) (aim.side ? [.8, -.8, 1.5, -1.5, 2.3, -2.3, 3.2, -3.2, 4.2, -4.2] : [2.5, 3, 3.5, 4.1, 4.8]).forEach((m, i) => { const at = aim.len - m * z; if (at > L * .02 && at < L * .96) { put(at, 30 + i * 3); list.at(-1).far = true; } });   // 離下一課有點遠（選修＝岔路口前後的主路）：改說 ahead
    if (on) [[-.65, 0], [-.85, 0], [1, 0], [-1.05, 0], [-.6, .5], [.8, .5], [0, .92], [-1, .6], [1.1, .6], [-1.4, .2], [1.45, .2]].forEach(([kx, ky], i) => list.push({ x: on.x + kx * on.z, y: on.y + ky * on.z, len: on.len, c: 40 + i, on }));
    const flag = on && R(on.x - on.z * .12, on.y - on.z * 1.1, on.x + on.z * .52, on.y - on.z * .3);   // 旗子在桿子右邊。剛插好，不能被螃蟹擋住
    for (const o of list) { o.cell = cellOf.crab(o.x, o.y, s); o.box = inkAt('crab-idle', o.cell); const a = (o.box.r - o.box.l) * (o.box.b - o.box.t); for (const b of walls) { const v = o.on && (b === on.hit || on.solid.includes(b)) ? 0 : lap(o.box, b, 1); if (v) { o.c += (v / a) * 400; if (!o.on || !b.soft) o.hit = true; } } if (flag && lap(o.box, flag)) { o.c += 200; o.hit = true; } if (o.box.l < view.l || o.box.r > view.r || o.box.b > view.b) { o.c += 200; o.hit = true; } const off = o.way ? 0 : patch({ ...o.box, t: o.box.b - (o.box.b - o.box.t) * .35 }); if (off > .25) { o.c += 200 * off; o.hit = true; } o.right = !aim || aim.x > o.x; }
    list.sort((a, b) => !!a.hit - !!b.hit || a.c - b.c); if (!says || list[0].hit) return list[0];
    let best = null; for (const o of list) { if (o.hit || (best && o.c >= best.c)) break; o.c += talk(o.box, ((o.on || o.far) && ahead) || says, o.on ? list0.filter(([q]) => q !== o.on.hit) : list0).c / 3000; if (!best || o.c < best.c) best = o; } return best;
  }

  const FONT = 'Huninn, "PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif', SEG = window.Intl && Intl.Segmenter ? new Intl.Segmenter('zh-Hant', { granularity: 'word' }) : null, pen = canvas(1, 1).getContext('2d'), FLAT = .88;   // FLAT：字壓扁多少，看起來才像躺在地上（map.css 的 .nm 要一樣）
  const segs = (t) => (SEG ? [...SEG.segment(t)].map((q) => q.segment) : t.match(/\S+\s*|\s+/g) || [t]);
  // 卡片和清單的長標題：只讓它在詞和詞之間換行，標點不會跑到行首
  const soft = (t) => (SEG ? [...SEG.segment(t)].map(({ segment: s }, i, a) => (i && !/^[\p{Pe}\p{Pf}\p{Po}]/u.test(s) && !/[\p{Ps}\p{Pi}]$/u.test(a[i - 1].segment) ? '<wbr>' : '') + esc(s)).join('') : esc(t));
  // 名字的寫法：一行、兩行、三行，只在詞和詞之間換行，每行差不多長；放不下再切在、與和及前面，切掉越多扣越多分
  function forms(text, fs) {
    const w = segs(text), wide = (t) => pen.measureText(t).width * 1.03, out = [], most = fs * 9.8, form = (lines, c) => { const ws = lines.map(wide), W = Math.max(...ws); out.push({ lines, w: W + 4, h: lines.length * fs * 1.2 * FLAT + 2, c: (lines.length - 1) * 7 + (W - Math.min(...ws)) * .08 + c }); };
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
  // 名字寫在石台的下、右、左、上：每一邊各挑一個最近、最正、寫得下的位置（全部是空草地、不碰到路）。board＝墊一塊小木牌，草地以外也能放
  // 平常離遠一點，才不會貼到「下一課」的光圈；最後那個近的，放不下才用。最小的手機（u < .9）一開始就排緊一點
  // sheet＝這塊地哪裡能寫：每種大小的字在每個位置（橫 4、直 3 像素一格）能不能寫只算一次，之後查表。0＝還沒算、1＝不行、2 以上＝可以（愈大愈暗，或木牌底下愈多不是草地）
  function places(o, list, sheet, crab, board) {
    const { art, w, h, u, fs, lane, walls } = sheet, own = o.solid, box = R(Math.min(...own.map((q) => q.l)), Math.min(...own.map((q) => q.t)), Math.max(...own.map((q) => q.r)), Math.max(...own.map((q) => q.b))), cx = (o.stone.l + o.stone.r) / 2, cy = (o.stone.t + o.stone.b) / 2, out = [], nx = Math.ceil(w / 4) + 1, ny = Math.ceil(h / 3) + 1;
    const judge = (q) => { if (q.l < view.l || q.r > view.r || q.t < view.t || q.b > view.b || bare(lane, q, w, h) > 0) return 1; const e = slim(q, .04), off = bare(art, e, w, h); return (!board && off >= .02) || walls.some((b) => lap(q, b, 3)) ? 1 : 2 + Math.round(100 * (board ? off : bare(art, e, w, h, art.lit))); };
    for (const side of ['low', 'right', 'left', 'high']) {
      const flat = side === 'low' || side === 'high'; let best = null;
      for (const f of list) {
        const W = f.w + (board ? 24 : 0), H = board ? f.lines.length * fs * 1.25 + 12 : f.h, c0 = f.c + (board ? 40 : 0) + (side === 'low' ? 0 : flat ? 14 : 6), reach = flat ? W / 2 + (cx - o.stone.l) * .8 : H / 2 + (cy - o.stone.t); if (best && c0 >= best.c) break;
        const maps = board ? sheet.wood : sheet.turf; if (!maps.has(f)) maps.set(f, new Uint8Array(nx * ny)); const map = maps.get(f);
        for (const far of u < .9 ? [3, 8, 14, 21] : flat ? [9, 13, 18, 24, 3] : [13, 17, 22, 28, 5]) for (let k = 0; Math.ceil(k / 2) * 9 <= reach; k++) {
          const along = (k % 2 ? 9 : -9) * Math.ceil(k / 2), c = c0 + far * u * 1.5 + (far < 6 && u >= .9 ? 50 : 0) + Math.abs(along) * .3 + Math.max(0, Math.abs(along) - 16 * u) * .8; if (best && c >= best.c) break;
          const x = Math.round((flat ? cx - W / 2 + along : side === 'right' ? box.r + far * u : box.l - far * u - W) / 4), y = Math.round((flat ? (side === 'low' ? box.b + far * u : box.t - far * u - H) : cy - H / 2 + along) / 3); if (x < 0 || y < 0 || x >= nx || y >= ny) continue;
          const v = map[y * nx + x] ||= judge(R(x * 4, y * 3, x * 4 + W, y * 3 + H)); if (v < 2) continue; const q = R(x * 4, y * 3, x * 4 + W, y * 3 + H); if (crab && lap(q, crab, 3)) continue; const dim = (v - 2) / 100, all = c + (board ? dim * 12 : dim < .04 ? 0 : 5 + dim * 6); if (best && all >= best.c) continue;
          best = { ...q, c: all, dim: !board && dim >= .04, d: Math.max(Math.min(...own.slice(0, 2).map((b) => gap(q, b))), own[2] ? gap(q, own[2]) : 0), board, cut: f.cut, lines: f.lines, side: flat ? 'mid' : side };
        }
      }
      if (best) out.push(best);
    }
    return out;
  }

  // 鋪石板：在路的範圍裡一排一排錯開放，亂數固定、重畫時不會跳動。沒有石板圖就只畫通往選修的碎石（trail＝每一顆的位置）
  function pave(w, h, trail, u) {
    const s = have('pave-stones'), img = s && got.get(s.img), me = road, c = $('#pave'), q = Math.min(3, devicePixelRatio || 1, Math.sqrt(1.2e7 / (w * h))), g = c.getContext('2d'), big = (narrow() ? 1 : 1.18) * u, dx = 16.5 * big, dy = 9.6 * big, seat = new Map(), edge = 13.5 * u;
    c.width = w * q; c.height = h * q; g.scale(q, q); if (s && !img) load(s.img).then((i) => { if (i && road === me) pave(w, h, trail, u); });
    const k0 = img ? img.naturalHeight : 0, lay = (x, y, z, n, flip) => { g.save(); g.translate(x, y); g.scale(flip * z, z); if (img) g.drawImage(img, (n % s.n) * k0, 0, k0, k0, -10, -10.6, 20, 20); else { g.fillStyle = '#7D6638'; g.beginPath(); g.ellipse(0, 1.2, 8, 5.6, 0, 0, 7); g.fill(); g.fillStyle = '#DCC38D'; g.beginPath(); g.ellipse(0, 0, 7.6, 5, 0, 0, 7); g.fill(); } g.restore(); };
    trail.forEach(([x, y], i) => lay(x, y, .6 * big, (i * 5 + 3) % 12, i % 2 ? 1 : -1));
    if (!img) return;
    for (let d = 2; d < road.len; d += 4) { const p = road.at(d); for (let j = Math.floor((p.y - 16 * u) / dy); j <= (p.y + 16 * u) / dy; j++) for (let i = Math.floor((p.x - 20 * u) / dx); i <= (p.x + 20 * u) / dx; i++) { const x = (i + (j % 2 ? .5 : 0)) * dx, y = j * dy; if (Math.hypot(x - p.x, (y - p.y) * 1.08) < edge) seat.set(j * 1000 + i, [x, y, i, j]); } }
    for (const [x0, y0, i, j] of [...seat.values()].sort((a, b) => a[1] - b[1])) {
      let k = (Math.abs(i * 7919 + j * 104729) % 2147483646) + 1; const rnd = () => ((k = (k * 16807) % 2147483647) / 2147483647); rnd(); if (rnd() < .07) continue;
      const x = x0 + (rnd() - .5) * 3.4, y = y0 + (rnd() - .5) * 2, z = (.86 + rnd() * .26) * big, n = (rnd() * 12) | 0, flip = rnd() < .5 ? -1 : 1;
      lay(x, y, z, n, flip);
    }
  }

  // ---------- 螃蟹：帶路的。站在哪一關，下一課就是哪一關；過關就沿著路走到下一關 ----------
  // 新畫的走路和背面朝右，待機和歡呼朝左；還沒換新圖（只有一格）的全部朝左
  function pose(k, right) { const s = have('crab-' + k), east = s && s.n > 1 && (k === 'walk' || k === 'back'); $$('#hero .sp').forEach((e) => e.classList.toggle('now', e.classList.contains(k))); $('#hero').classList.toggle('flip', east ? !right : !!right); }
  // 說的話多大：每種說法量一次
  const measured = (text) => { const n = $('#say'); n.hidden = false; const out = [].concat(text).map((t, i) => { n.innerHTML = t; return { t, i, W: n.offsetWidth, H: n.offsetHeight }; }); n.hidden = true; return out; };
  // 話放在螃蟹的上、下、左、右，近一點遠一點都試：挑蓋到最少東西的說法和位置。說得出要去哪的優先。list＝要避開的東西（第三格 true＝準備中的灰石台、已經過關的課名：真的沒地方才蓋）
  function talk(b, says, list = dodge) {
    let best = null; const x0 = (b.l + b.r) / 2, y0 = (b.t + b.b) / 2, name = says[0].t.includes('「');
    for (const { t, i, W, H } of says) for (const [side, d] of [['', 0], ['low', 300], ['west', 500], ['east', 500]]) for (const far of [12, 24, 38, 10]) for (const k of [.5, .4, .6, .3, .7, .2, .8, .1, .9, 0, 1]) {
      const flat = !side || side === 'low', x = flat ? clamp(view.l, clamp(x0 - W + 18, x0 - W * k, x0 - 18), view.r - W) : side === 'west' ? b.l - W - far : b.r + far, y = !flat ? clamp(view.t, y0 - H * k, view.b - H) : side ? b.b + far : b.t - H - far, q = R(x, y, x + W, y + H);
      let c = Math.abs(k - .5) * 900 + d + i * 500 + Math.abs(far - 12) * 60 + (name && !t.includes('「') ? 8e5 : 0); if (best && c >= best.c) continue;
      const tail = flat ? clamp(18, x0 - x, W - 18) : clamp(16, y0 - y, H - 16), stem = flat ? R(x + tail - 9, side ? b.b : y + H, x + tail + 9, side ? y : b.t) : R(side === 'west' ? x + W : b.r, y + tail - 9, side === 'west' ? b.l : x, y + tail + 9);   // stem＝尖角到螃蟹中間那一段，也不要壓到課名
      let over = 0; for (const [w, m, soft] of list) { const v = lap(q, w), z = w.id ? v + lap(stem, w) : 0; if (w.id) c += z && (soft ? 1e5 : 1e6) + z * 100; else { if (!soft) over += v; c += v * m; } } c += (y < view.t || y + H > view.b || x < view.l || x + W > view.r ? 1e9 : 0) + (over > 3 ? 1e8 : 0) + patch(q) * 4000; if (!best || c < best.c) best = { c, over, x, y, side, t, q, tail, stem };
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
    const r = byId(cur), t = topicNow(), l = nextIn(t), on = l && (!P.next || l.code === P.next); if (l) return { brief: `${on ? '' : '這條路的'}下一課是「${label(l)}」。`, say: on ? ['我帶路，下一課在這裡。', '我帶路，<br>下一課在這裡。', '下一課<br>在這裡。', '走這邊。'] : ['這條路從這裡接著走。', '這條路從<br>這裡接著走。', '走這邊。'], ahead: on ? [`我帶路，下一課是「${esc(label(l))}」。`, `下一課是<br>「${soft(label(l))}」。`, '下一課是<br>發亮那格。', '看發亮那格。'] : [`這條路接著走<br>「${soft(label(l))}」。`, '接著走<br>發亮那格。', '看發亮那格。'], go: () => lessonCard(l, $(`.node[data-l="${l.code}"]`) || $('[data-more]')) };
    const n = P.next && ALL.get(P.next), some = t.lessons.some((x) => x.live), i = n && n.r === r && open(n.t) ? r.topics.indexOf(n.t) : r.topics.findIndex(open), far = n && n.r !== r && open(n.t) ? n.r : REG.find((x) => x !== r && x.topics.some(open));
    const then = after(); return some && !P.won.has(t.id) && !skip.has(t.id) ? { room: then.say, brief: '這條路走完了，去做成果。', say: [`${t.lessons.some((x) => state(x) === 'on') ? '必修' : '能上的'}都過了，<br>來把成果做出來。`, '來把成果<br>做出來。', '來插旗。'], ahead: [`${t.lessons.some((x) => state(x) === 'on') ? '必修' : '能上的'}都過了，<br>去拱門做成果。`, '去拱門<br>做成果。', '去拱門。'], go: () => bossCard($('.node.boss')) } : then;   // room＝成果做完牠會接著說的話，站的地方要留得下
    function after() {
    if (i >= 0) return { away: true, brief: `下一課在「${r.topics[i].name}」。`, say: [`${some ? '這條路走完了' : '這條路的課還在做'}，<br>${some ? '' : '先'}去「${soft(r.topics[i].name)}」。`, `先去<br>「${soft(r.topics[i].name)}」。`, '換條路走。'], go: () => go(r.topics[i].id) };
    if (far) return { away: true, brief: `下一課在「${far.name}」。`, say: [`${lessons(r).some((x) => x.live) ? '這座島走完了' : '這座島的課還在做'}，<br>${lessons(r).some((x) => x.live) ? '' : '先'}回大地圖去「${esc(far.name)}」。`, `回大地圖去<br>「${esc(far.name)}」。`, '回大地圖。'], go: leave };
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
        el.style.transform = `translate(${x - b.x}px, ${y - b.y}px)`; pose(y0 - y1 > Math.abs(x1 - x0) * 1.3 ? 'back' : 'walk', x1 >= x0); if (v < 1) requestAnimationFrame(f); else stop();
      })(t0);
    });
  }
  // 過關的那一刻：小怪倒下 → 插旗 → 螃蟹歡呼 → 走到下一課。一開始播就記起來，離開再回來不會重播
  async function play() {
    if (playing || busy || !cur || !fresh.size || !shown() || !$('#list').hidden) return; const t = topicNow(), codes = t.lessons.map((l) => l.code).filter((c) => fresh.has(c)); if (!codes.length) return;
    playing = true; codes.forEach((c) => seen.add(c)); store('localStorage', 'pd-map-seen', [...seen]); shut(); hush();
    const old = hero, same = () => cur && topicNow() === t, find = (c) => $(`.node[data-l="${c}"]`), up = codes.map(find).filter(Boolean);
    if (up[0]) { const g = $('#region'), y = up[0].offsetTop + last.top; if (last.long && (y < g.scrollTop + 120 || y > g.scrollTop + innerHeight - 140)) { g.scrollTo({ top: y - innerHeight * .5, behavior: still() ? 'auto' : 'smooth' }); await wait(420); } }
    up.forEach((e) => e.classList.add('beaten')); const d = up[0] && have((up[0].querySelector('.mon') ? up[0].querySelector('.down').className.includes('run') : false) ? 'mona-down' : ''); await wait(d ? d.n * 85 + 380 : 480);
    codes.forEach((c) => fresh.delete(c)); if (!same()) { playing = false; return; }
    region(true); codes.map(find).filter(Boolean).forEach((e) => e.classList.add('fresh')); toast(`${codes.length > 1 ? `過關 ${codes.length} 課` : '過關'}！${lead().brief}`, 4600);
    if (!still()) { const el = $('#hero'); el.style.transform = `translate(${old.x - hero.x}px, ${old.y - hero.y}px)`; pose('cheer', old.right); await wait(1150); }
    if (same()) { follow(); await walk(old); if (same()) { $('#hero').style.transform = ''; pose('idle', hero.right); } }
    playing = false; if (play.again) { play.again = false; redraw(); } if (cur && topicNow().lessons.some((l) => fresh.has(l.code))) return play();
    if (same()) { met.add(topicNow().id); say(hero.aim === 'next' && !hero.on && !hero.far ? ['下一關走這邊。', '走這邊。'] : speech(), 4200); }
  }

  // ---------- 卡片 ----------
  let opener = null;
  const says = (list) => list.map((s) => `<span class="ln">${soft(s)}</span>`).join('');   // 卡片的話：一句一行，每句要短到一行放得下（檢查腳本會量）
  function card(html, el) {
    const c = $('#card'), b = hud().base; $$('.sel').forEach((n) => n.classList.remove('sel')); opener = el; el.classList.add('sel');
    c.innerHTML = `<button class="x" type="button" aria-label="關閉">×</button>${html}`; c.hidden = false; c.style.animation = 'none'; void c.offsetWidth; c.style.animation = '';
    const q = el.getBoundingClientRect(), W = c.offsetWidth, H = c.offsetHeight; let x = q.right + 14; if (x + W > innerWidth - 12) x = q.left - W - 14; if (x < 12) x = clamp(12, q.left + q.width / 2 - W / 2, innerWidth - W - 12);
    const low = x < b.r + 8 ? b.t - 10 : innerHeight - 16; c.style.left = x + 'px'; c.style.top = Math.max(76, Math.min(low - H, q.top + q.height / 2 - H / 2)) + 'px'; c.classList.toggle('high', q.bottom > b.t - H - 24); aim(c.querySelector('.go') || c.querySelector('.x')); report();
  }
  function shut() { const c = $('#card'); if (c.hidden) return false; c.hidden = true; if (cur && opener && opener.dataset.boss) skip.add(topicNow().id); $$('.sel').forEach((n) => n.classList.remove('sel')); if (opener && opener.isConnected) aim(opener); report(); return true; }
  // 使用者自己關掉卡片。成果先不做也行，螃蟹接著說再來去哪
  function drop() { const boss = cur && !$('#card').hidden && opener && opener.dataset.boss && !P.won.has(topicNow().id); if (!shut()) return false; if (boss && !playing) say(speech()); return true; }
  const page = (l, quiz) => esc((P.pages[l.id] || new URL(`../../../../lessons/${l.id}.html`, document.baseURI).href) + (quiz ? '#quiz' : ''));
  const link = (l, cls, text, quiz, label) => `<a class="${cls}" href="${page(l, quiz)}" target="_top" data-go="${l.code}"${label ? ` aria-label="${esc(label)}"` : ''}>${text}</a>`;
  const finished = (id) => { const f = TOP.get(id), n = f ? f.t.lessons.filter((l) => l.live && !l.side) : []; return !f || P.won.has(id) || (n.length > 0 && n.every((l) => P.pass.has(l.code))); };
  function lessonCard(l, el) {
    const t = ALL.get(l.code).t, ok = isDone(l), own = ok && !P.beat.has(l.code), pre = (t.pre || []).filter((id) => !finished(id)).map((id) => `「${TOP.get(id).t.name}」`);
    card(`<div class="k">${l.side ? '選修' : '必修'}${!ok ? '' : own ? '・你說會了' : '・已過關'}</div><h3>${soft(l.title)}</h3><p>${says(!l.live ? ['這一課還在準備。'] : own ? ['你說這課會了，先插白旗。', '打贏小怪就換成紅旗。'] : ok ? ['這一關過了，旗子插在這裡。'] : ['守在這裡的是課後測驗。', '會了就直接挑戰，全對就過關。'])}</p>${pre.length ? `<p class="pre">${says(((s) => { pen.font = `16px ${FONT}`; return pen.measureText(s).width < 286 ? [s] : ['建議先走完：', ...pre]; })(`建議先走完${pre.join('、')}。`))}</p>` : ''}${l.live ? `<div class="row">${link(l, 'go main', ok && !own ? '再看一次' : '去上課')}${link(l, 'go', ok && !own ? '再挑戰' : '直接挑戰', true)}</div>` : ''}`, el);
  }
  // 白話：主題名或成果裡的術語，一個一句（上線/地圖設定.json 的 plain）
  const terms = (t, text) => { const has = Object.entries((t.plain || {}).terms || {}).filter(([w]) => text.toLowerCase().includes(w.replace(/s$/, '').toLowerCase())); return has.length ? `<dl class="terms">${has.map(([w, s]) => `<dt>${esc(w)}</dt><dd><span class="ln">${soft(s)}</span></dd>`).join('')}</dl>` : ''; };
  function whyCard(i, el) {
    const t = byId(cur).topics[i]; card(`<div class="k">${esc(t.name)}</div><h3>${says(t.plain.say.match(/[^，]+，?/g))}</h3>${terms(t, t.name)}${i === topic ? '' : `<div class="row"><button class="go main" type="button" data-t="${i}">走這條路</button></div>`}`, el);
  }
  function bossCard(el) {
    const t = topicNow(), ok = P.won.has(t.id); card(`<div class="k">主題成果</div><h3>${soft(t.goal)}</h3>${terms(t, t.goal)}<p>${says(ok ? ['你已經做出來了。'] : ['做出來了，就在這裡插旗。', '課沒有全上也可以。'])}</p><div class="row">${ok ? '<button class="go" type="button" data-win="0">還沒，收回旗子</button>' : '<button class="go main" type="button" data-win="1">我做出來了</button>'}</div>`, el);
  }
  function others(el) {
    const r = byId(cur); card(`<div class="k">${esc(r.name)}</div><h3>其他主題</h3><div class="pick">${r.topics.map((t, i) => (i === topic ? '' : `<button class="go" type="button" data-t="${i}">${soft(t.name)}${t.plain ? `<small>${soft(t.plain.say)}</small>` : ''}<small>${tally(t)}</small></button>`)).join('')}</div>`, el);
  }
  function win(on) {
    const t = topicNow(); if (on) P.won.add(t.id); else P.won.delete(t.id); post({ t: 'map:won', topic: t.id, on }); shut(); region(true); const el = $('.node.boss'); el.classList.add('fresh'); aim(el); toast(on ? '插旗成功' : '旗子收起來了');
    if (on) { const h = hero; if (!still()) pose('cheer', h.right); wait(1600).then(() => { if (hero === h && $('#hero') && !playing && $('#card').hidden) { pose('idle', h.right); say(speech(), 4200); } }); }
  }
  function toast(t, ms = 2600) { const n = $('#toast'); n.textContent = t; n.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => n.classList.remove('on'), ms); }

  // ---------- 清單：這塊地所有的課（list）、全站已經上線的課（live）。純文字，鍵盤和報讀軟體也能用 ----------
  function list(kind) {
    if (kind === 'list' && !cur) return; shut(); hush(); $('#toast').classList.remove('on'); const n = $('#list'), from = document.activeElement, regs = kind === 'live' ? REG : [byId(cur)], all = regs.flatMap(lessons), live = all.filter((l) => l.live), ok = live.filter((l) => P.pass.has(l.code)).length;
    const li = (l) => { const d = P.beat.has(l.code), tag = [l.side && '選修', d ? '已過關' : P.pass.has(l.code) && '你說會了', !l.live && '準備中'].filter(Boolean).join('・'); return `<li class="${l.live ? '' : 'off'}">${l.live ? link(l, 't', soft(l.title)) : `<span class="t">${soft(l.title)}</span>`}${tag ? `<small>${tag}</small>` : ''}${l.live ? link(l, 'q', d ? '再挑戰' : '直接挑戰', true, `${d ? '再挑戰' : '直接挑戰'}：${l.title}`) : ''}</li>`; };
    n.innerHTML = `<button class="x" type="button" aria-label="關閉清單">×</button><h2 id="lh">${kind === 'live' ? '已上線的課' : esc(regs[0].name)}</h2><p class="sum">${live.length ? `${live.length} 課可以上${ok ? `，會了 ${ok} 課` : ''}。` : '這塊地的課還在準備。'}</p>` + regs.flatMap((r) => r.topics.map((t) => { const ls = kind === 'live' ? t.lessons.filter((l) => l.live) : t.lessons; return ls.length ? `<h3 data-h="${t.id}">${esc(kind === 'live' && r.topics.length > 1 ? `${r.name}：${t.name}` : t.name)}</h3><ul>${ls.map(li).join('')}</ul>` : ''; })).join('');
    n.setAttribute('aria-labelledby', 'lh'); n.dataset.kind = kind; n.hidden = false; n.scrollTop = 0; list.from = from; const h = kind === 'list' && topic && n.querySelector(`[data-h="${topicNow().id}"]`); if (h) n.scrollTop = h.offsetTop - 70; aim(n.querySelector('.x')); report();
  }
  function unlist() { const n = $('#list'); if (n.hidden) return false; n.hidden = true; const live = n.dataset.kind === 'live'; if (!live && list.from && list.from.isConnected && list.from !== document.body) aim(list.from); report(); if (live) post({ t: 'map:off' }); play(); return true; }   // 先報告清單收了，外框的鈕才會露出來接焦點

  // ---------- 切換 ----------
  let told; const report = () => { if (busy) return; const n = $('#list'), o = [n, $('#card')].find((e) => !e.hidden), key = !n.hidden ? 'p:' + n.dataset.kind : cur ? 't:' + topicNow().id : null, box = o ? [o.offsetLeft, o.offsetTop, o.offsetLeft + o.offsetWidth, o.offsetTop + o.offsetHeight] : null, at = cur ? topicNow().id : null, s = JSON.stringify([key, at, box]); if (s !== told) { told = s; post({ t: 'map:panel', key, at, box }); } };
  const KIT = ['node-on', 'node-off', 'node-done', 'mona-idle', 'monb-idle', 'monc-idle', 'gate-off', 'gate-on', 'golem-idle', 'golem-done', 'crab-idle'], ALSO = ['node-own', 'pave-stones', 'crab-walk', 'crab-back', 'crab-cheer', 'mona-down', 'monb-down', 'monc-down'];
  const warm = async (id) => { const g = pick(id); await Promise.all([g.none ? 0 : shade(grid(g)), g.none ? 0 : load(g.img), ...KIT.map(measure), ...ALSO.map((n) => have(n) && load(have(n).img))]); };
  const best = (r) => { const f = P.next && ALL.get(P.next); if (f && f.r === r) return r.topics.indexOf(f.t); const i = r.topics.findIndex((t) => t.lessons.some((l) => l.live && !l.side && !P.pass.has(l.code))), j = r.topics.findIndex((t) => t.lessons.some((l) => l.live)); return Math.max(0, i < 0 ? j : i); };
  // 進出一塊地：雲合起來 → 換畫面 → 雲散開。中間不管出什麼錯，雲一定散開、留在大地圖；換到一半又說要去別的地方，換完再去。回傳：可以繼續說話了嗎
  async function cross(quick, swap) {
    busy = true; shut(); unlist(); if (!quick) $('#wipe').classList.add('on');
    try { await swap(); } catch (e) { console.error(e); cur = hero = null; lift(); $('#region').hidden = true; $('#world').classList.remove('gone'); toast('走不過去，先去別座島。'); try { world(); } catch (x) { /* 島留著原樣 */ } }
    $('#wipe').classList.remove('on'); busy = false; const g = goal; goal = null; if (g) go(g); else if (g === '' && cur) leave(); else { report(); return true; } return false;
  }
  // 從大地圖走進別座島：雲合起來的同時，螃蟹從牠站的島跑過去，不用多等。回大地圖會重畫，牠就站回該站的地方
  function dash(id) {
    const c = $('.isle .crab'), a = c && c.closest('.isle'), b = $(`[data-r="${id}"]`), s = have('crab-walk'); if (!c || !b || a === b || still() || !c.animate) return;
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
  async function enter(id, i, quick) {
    const r = byId(id); if (!r || busy) return; if (!quick && !cur) dash(id);
    if (!await cross(quick, async () => { await Promise.all([quick ? 0 : wait(560), Promise.race([warm(id), nap(5000)])]); cur = id; lift(); topic = i == null ? best(r) : i; $('#region').hidden = false; $('#world').classList.add('gone'); region(quick); follow(true); aim($('#back')); })) return;
    const t = topic; await wait(900); if (cur !== id || topic !== t || !$('#card').hidden || !$('#list').hidden) return; if (topicNow().lessons.some((l) => fresh.has(l.code))) play(); else hello();
  }
  function leave() { const id = cur; if (id && !busy) return cross(false, async () => { await wait(560); cur = hero = null; lift(); stir(null); $('#region').hidden = true; $('#world').classList.remove('gone'); world(); bring(id); aim($(`[data-r="${id}"]`)); }); }
  // 走到某個主題的路上（外框的「下一步」、課程頁回來）；沒有這個主題就不理
  function go(tid) {
    const f = TOP.get(tid); if (!f) return; if (!started || busy) { goal = tid; return; } if (cur !== f.r.id) { enter(f.r.id, f.i); return; }
    shut(); unlist(); topic = f.i; region(); follow(); report(); if (topicNow().lessons.some((l) => fresh.has(l.code))) play(); else { met.add(tid); say(speech()); }
  }
  // 退一層：卡片 → 清單 → 大地圖 → 關掉整張地圖
  function back() { if (drop() || unlist()) return; if (cur) leave(); else if (!busy) post({ t: 'map:close' }); }

  function redraw() {   // 重畫時卡片和焦點都留著，螃蟹說到一半的話接著說完
    if (!started || innerWidth < 50 || busy) return; const a = document.activeElement, was = ['r', 'l', 't', 'w', 'more', 'boss'].map((q) => a && a.dataset && a.dataset[q] != null && `[data-${q}="${a.dataset[q]}"]`).find(Boolean), left = $('#say').hidden ? 0 : say.end - Date.now(), d = opener && !$('#card').hidden ? opener.dataset : {}, k = d.l ? `[data-l="${d.l}"]` : d.w ? `[data-w="${d.w}"]` : d.boss ? '.node.boss' : ''; if (cur) region(true); else world(); if (was && !a.isConnected) aim($(was)); if (cur && left > 300) say(speech(), left); report(); lift(); if (!$('#card').hidden) { const e = k && $(k); if (e) { opener = e; e.classList.add('sel'); } else { opener = null; shut(); } }
  }
  function progress(m) {
    const list = (a) => (Array.isArray(a) ? a : []).map(codeOf).filter(Boolean), was = JSON.stringify([[...P.pass], [...P.beat], [...P.won], P.next, P.hud]); const pass = new Set(list(m.done)), beat = new Set(m.beat ? list(m.beat) : pass);
    P.next = codeOf(m.next) || null; if (P.next && (pass.has(P.next) || !ALL.get(P.next).l.live)) P.next = null; if (m.pages) P.pages = m.pages; if (m.hud) P.hud = m.hud; if (Array.isArray(m.won)) P.won = new Set(m.won.filter((t) => TOP.has(t)));
    // 第一次開地圖：之前過的都當作播過了。一口氣多出很多課的（換電腦登入）也不播
    if (!seen) { const s = store('localStorage', 'pd-map-seen'); seen = new Set(Array.isArray(s) ? s : beat); }
    const before = [...seen].join(); for (const c of seen) if (!beat.has(c)) seen.delete(c); const more = [...beat].filter((c) => !seen.has(c)); if (more.length > 3) more.forEach((c) => seen.add(c)); fresh = new Set(more.length > 3 ? [] : more); if ([...seen].join() !== before || !store('localStorage', 'pd-map-seen')) store('localStorage', 'pd-map-seen', [...seen]);   // 只有真的打贏的（beat）才播小怪倒下
    const had = P.beat; P.pass = pass; P.beat = beat; if (!started) { goal = goal || m.at || null; return start(P.hud); } if (JSON.stringify([[...pass], [...beat], [...P.won], P.next, P.hud]) === was) return;
    if (playing) { play.again = true; return; } if (beat.size !== had.size) { shut(); store('sessionStorage', 'pd-map-at', null); } redraw(); if (cur) play();
  }

  addEventListener('click', (e) => {
    const b = e.target.closest('button,a,[data-n],#say'), out = !e.target.closest('#card'); if (!b) { hush(); if (out) drop(); return; } const d = b.dataset;
    if (d.go) { store('sessionStorage', 'pd-map-at', ALL.get(d.go).t.id); return; }   // 去上課：記住從哪條路走的
    if (d.n) { const n = $(d.n === 'boss' ? '.node.boss' : d.n === 'more' ? '[data-more]' : `.node[data-l="${d.n}"]`); if (n) n.click(); return; } const spoke = !$('#say').hidden; hush(); if (b.id === 'say' && say.hint) return wave(); if (d.hero || b.id === 'say') { shut(); if (cur && !playing) { const q = lead(); if (q.away && !spoke) { say(speech()); if (!$('#say').hidden) return; } q.go(); } return; }   // 會離開這條路的：先說要去哪，再點一下才走
    if (d.r) enter(d.r); else if (d.t) { store('localStorage', 'pd-map-signs', 1); shut(); topic = +d.t; region(); aim($(`.mark[data-t="${d.t}"]`)); follow(); report(); play(); hello(); }
    else if (d.w) whyCard(+d.w, b); else if (d.l) lessonCard(ALL.get(d.l).l, b); else if (d.more) list('list'); else if (d.boss) bossCard(b); else if (d.win) win(d.win === '1');
    else if (b.classList.contains('x')) { if (b.closest('#list')) unlist(); else drop(); } else if (b.id === 'back') leave(); else if (b.id === 'listbtn') list('list'); else if (b.id === 'others') others(b);
  });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') back(); });
  for (const k of ['pointerover', 'focusin']) addEventListener(k, (e) => { const b = e.target.closest && e.target.closest('.isle'); if (b) { const g = pick(b.dataset.r); if (!g.none) load(g.img); } });   // 滑過就先載那塊地的圖
  $('#region').addEventListener('scroll', () => document.body.classList.toggle('scrolled', $('#region').scrollTop > 8), { passive: true });
  document.addEventListener('visibilitychange', () => { document.body.classList.toggle('paused', document.hidden); if (!document.hidden) play(); });
  addEventListener('pageshow', (e) => { if (e.persisted) store('sessionStorage', 'pd-map-at', null); });
  const greet = () => { if (!started || !greet.due) return; greet.due = false; if (!cur) bring(here()); aim(cur ? $('#back') : $('.isle.here')); };   // 剛攤開：焦點放到「你在這裡」那座島，還沒畫好就等畫好
  addEventListener('message', (e) => {
    if (e.source !== parent || e.origin !== location.origin || !e.data) return; const m = e.data;
    if (m.t === 'map:progress') progress(m); else if (m.t === 'map:focus' || (m.t === 'map:to' && m.topic)) go(m.topic); else if (m.t === 'map:to') { if (busy || !started) goal = ''; else leave(); } else if (m.t === 'map:here') { greet.due = true; greet(); } else if (m.t === 'map:live') { if (started) list('live'); } else if (m.t === 'map:shut') { shut(); unlist(); hush(); } else if (m.t === 'map:esc') back();
  });
  // 只有高度變（手機網址列收放）就重畫、卡片留著；寬度變了才收掉卡片。收在首頁捲軸裡時寬度是 0，等攤開再畫
  let rz, wasW = 0; const sized = () => { if (innerWidth < 50) return; if (!started) { hold(); return start(); } clearTimeout(rz); rz = setTimeout(() => { if (innerWidth < 50) return; if (innerWidth !== wasW) shut(); wasW = innerWidth; redraw(); play(); }, 120); };
  addEventListener('resize', sized); if (window.ResizeObserver) new ResizeObserver(() => { if (!started) sized(); }).observe(document.documentElement);

  // ---------- 開始 ----------
  let told1 = false, ready = false;   // 外框講過按鈕在哪了嗎；字型和木牌好了嗎
  function start(heard) {
    told1 = told1 || !!heard; if (started || !ready || !told1 || innerWidth < 50) return; started = true; wasW = innerWidth;
    lift();
    const tid = goal || store('sessionStorage', 'pd-map-at'), f = TOP.get(tid); goal = null; store('sessionStorage', 'pd-map-at', null); world(); greet(); if (f) enter(f.r.id, f.i, true); else report();
  }
  const css = document.documentElement.style, sea = have('sea-all'), puff = have('cloud-puff'); if (sea) css.setProperty('--sea-img', `url('${src(sea.img)}')`); if (puff) { css.setProperty('--puff', `url('${src(puff.img)}')`); css.setProperty('--pn', puff.n || 1); } document.body.classList.toggle('nocloud', !puff);
  post({ t: 'map:ready' });
  const wood = Promise.all([crop('plank-off', '--plank-off'), crop('plank-on', '--plank-on'), crop('plank-post', '--post'), crop('plank-rope', '--rope'), crop('plank-off', '--plank-ui', true)]).then(([off, on, , , ui]) => { document.body.classList.toggle('noplank', !off); if (off) post({ t: 'map:wood', off, on: on || off, ui: ui || off }); });
  const font = document.fonts && document.fonts.load ? document.fonts.load('17px Huninn', '學').catch(() => 0) : Promise.resolve();
  const isles = REG.map((r) => (ART.regions[r.id] || {}).island).filter(Boolean), late = Promise.all([wood, font, measure('crab-idle'), ...isles.map(rim)]).then(() => { settled = true; if (started) redraw(); }); nap(5000).then(() => { settled = true; $('#world').classList.remove('early'); });
  Promise.race([late, nap(1500)]).then(() => { ready = true; start(); }); const hold = () => { if (!hold.on && innerWidth > 49) { hold.on = true; nap(700).then(() => start(true)); } }; hold(); isles.concat([sea, puff].filter(Boolean).map((s) => s.img)).forEach(load);
  window.GAMEMAP = { kept, get last() { return last; }, bare: (q) => bare(last.art, q, last.w, last.h), get at() { return { cur, topic: cur ? topicNow().id : null, busy, playing, started, fresh: [...fresh] }; } };   // 給檢查腳本 src/map-check.mjs 看的
})();

/* 帳號（網頁端的邏輯，不含畫面）：window.PD_ACCOUNT
   各頁照舊直接寫 localStorage（pd-done、pd-quiz、pd-chapters、pd-awards、pd-visits、pd-time、pd-won、paradigm.f4 的 done.t1、paradigm.decor 的 paid），
   這支像照鏡子：定時把那幾份跟帳號伺服器取聯集、兩邊補齊（設計文件第 13 節）。
   只有 pd-route（這個人的學習路線，格式在 mindmap/progress.js）不是取聯集：一個人一份，at 比較新的那份整份換過去。
   最重要的一條：絕不能把頁面弄壞、絕不能把一個帳號的進度搬進另一個帳號、伺服器一時出錯也不能把畫面上的東西清掉。
   一般的 <script defer> 載入；之後才動態插進來也可以；不小心載兩次，第二次什麼都不做。 */
(function () {
  'use strict';
  if (window.PD_ACCOUNT) return;

  var OPEN_DEFAULT = true;           // 2026-11-30 正式打開：沒設過開關的瀏覽器也看得到登入（?account=off 可以在那台瀏覽器關掉）
  var TIMEOUT = 8000, EVERY = 60000, LATER = 2000, HOUR = 3600000, TODAY_EVERY = 300000;
  // 沒東西要送、只是想看別台裝置有沒有新的：離上次拿到伺服器的 state 至少這麼久才問一次
  var PULL_EVERY = 5 * 60 * 1000;
  // 一包最多這麼多；伺服器的上限是 300、400、16 KB，連續獎勵一次只處理 20 筆
  var LIM = { earned: 150, paid: 150, days: 200, streak: 20, chars: 12000, memo: 300 };
  var K = { on: 'paradigm.account.on', acct: 'paradigm.account', owner: 'paradigm.account.owner', pending: 'paradigm.account.pending',
    state: 'paradigm.account.state', base: 'paradigm.account.base' };
  var M = { done: 'pd-done', quiz: 'pd-quiz', ch: 'pd-chapters', aw: 'pd-awards', vis: 'pd-visits', time: 'pd-time', f4: 'paradigm.f4', decor: 'paradigm.decor',
    route: 'pd-route', won: 'pd-won' };   // 主題成果的旗子 {課的代號: 插旗的時間}，地圖頁寫的。記那個主題裡一堂課的代號（mindmap/progress.js 的 codes），主題換編號也不會跑掉
  var MIRROR = [M.done, M.quiz, M.ch, M.aw, M.vis, M.time, M.f4, M.decor, M.won, M.route];
  // 認得的錯誤代碼；其他的（server、5xx、不是 JSON）一律當作連不上
  var KNOWN = ['auth', 'closed', 'origin', 'team', 'key', 'bad', 'nolesson', 'noitem', 'owned', 'poor', 'slot', 'big', 'busy'];
  var NET = { ok: false, error: 'net' };
  var DAY = /^\d{4}-\d\d-\d\d$/, ID = /^[^:@\s]+$/, CODE = /^L\d{3,4}$/;   // CODE 跟伺服器 上線/api/src/earn.js 的 WON 同一個格式
  var noop = function () {};
  var now = function () { return Date.now(); };
  var pad = function (n) { return (n < 10 ? '0' : '') + n; };
  // 今天（跟各頁寫 pd-visits、pd-time 一樣用本地時間）
  function today() { var d = new Date(now()); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }

  /* ---------------------------------------------------------------- 存取 localStorage（每一下都包起來；寫不進去回 false） */
  function raw(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
  function get(k, dflt) { try { var v = JSON.parse(raw(k)); return v == null ? dflt : v; } catch (e) { return dflt; } }
  function putRaw(k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } }
  function put(k, v) { var s; try { s = JSON.stringify(v); } catch (e) { return false; } return putRaw(k, s); }
  function del(k) { try { window.localStorage.removeItem(k); return true; } catch (e) { return false; } }
  var isObj = function (v) { return !!v && typeof v === 'object' && !Array.isArray(v); };
  var obj = function (k) { var v = get(k, null); return isObj(v) ? v : null; };
  var has = Object.prototype.hasOwnProperty;

  // 改了哪幾份先記著，全部寫完才一起通知這一頁（storage 事件平常只會發給別的分頁）
  var changed = [], firing = false;
  function save(k, v) { if ((v == null ? del(k) : put(k, v)) && changed.indexOf(k) < 0) changed.push(k); }
  function notify() {
    var list = changed; changed = []; firing = true;
    list.forEach(function (k) {
      var ev;
      try { ev = new window.StorageEvent('storage', { key: k }); } catch (e) { try { ev = new window.Event('storage'); ev.key = k; } catch (e2) { ev = null; } }
      try { if (ev) window.dispatchEvent(ev); } catch (e) { /* 監聽的人自己出錯，不關我們的事 */ }
    });
    firing = false;
  }

  /* ---------------------------------------------------------------- 一份紀錄一對：讀成名字、把伺服器有的補進去 */
  function doneList() { var d = get(M.done, []); return Array.isArray(d) ? d.filter(function (x) { return typeof x === 'string'; }) : []; }
  function t1() { var f = obj(M.f4); return f && isObj(f.done) && f.done.t1 > 0 ? f.done.t1 : 0; }

  // 旗子只認格式對的 {L001: 插旗的時間}，其他的略過；沒有（舊的伺服器沒有這一欄）就是空的
  function flags(w) {
    var out = {};
    if (isObj(w)) Object.keys(w).forEach(function (t) { if (CODE.test(t) && w[t] > 0) out[t] = Math.floor(w[t]); });
    return out;
  }
  // 路線：格式對的才算（codes 空的也算：測完是新手，走預設主線）
  function routeOf(r) { return isObj(r) && Array.isArray(r.codes) && r.at > 0 ? r : null; }
  var isWon = function (n) { return n.indexOf('won:') === 0; };

  // 這台的紀錄：{earned:{名字:1}, paid:{名字:1}, days:{日期:秒}, won:{課的代號:時間}}；旗子在 earned 裡也有一筆 won:L001
  function snapshot() {
    var earned = {}, paid = {}, days = {};
    var add = function (n) { if (n.length <= 60) earned[n] = 1; };
    doneList().forEach(function (id) { if (ID.test(id)) add('lesson:' + id); });
    var q = obj(M.quiz) || {};
    Object.keys(q).forEach(function (id) { if (q[id] && ID.test(id)) add('quiz:' + id); });
    var c = obj(M.ch) || {};
    Object.keys(c).forEach(function (id) {
      if (ID.test(id) && Array.isArray(c[id])) c[id].forEach(function (i) { if (i === Math.floor(i) && i >= 0 && i < 100) add('chapter:' + id + ':' + i); });
    });
    if (t1()) add('task:t1');
    var won = flags(obj(M.won));
    Object.keys(won).forEach(function (t) { add('won:' + t); });
    Object.keys(obj(M.aw) || {}).forEach(function (k) { if (k.indexOf('streak:') === 0) add(k); });
    var d = obj(M.decor);
    (d && Array.isArray(d.paid) ? d.paid : []).forEach(function (n) { if (typeof n === 'string' && n.length <= 60) paid[n] = 1; });
    Object.keys(obj(M.vis) || {}).forEach(function (k) { if (DAY.test(k)) days[k] = 0; });
    var t = obj(M.time), td = t && isObj(t.days) ? t.days : {};
    Object.keys(td).forEach(function (k) { if (DAY.test(k)) days[k] = Math.max(days[k] || 0, Math.floor(Math.min(86400, Math.max(0, +td[k] || 0)))); });
    return { earned: earned, paid: paid, days: days, won: won };
  }

  // 每個 merge 只「加」；真的有加才寫
  function mergeDone(ids, skip) {
    var cur = doneList(), add = ids.filter(function (id) { return cur.indexOf(id) < 0 && skip.indexOf(id) < 0; });
    if (add.length) save(M.done, cur.concat(add));
  }
  function mergeQuiz(ids) {
    var q = obj(M.quiz) || {}, n = 0;
    ids.forEach(function (id) { if (!q[id]) { q[id] = 1; n++; } });
    if (n) save(M.quiz, q);
  }
  function mergeChapters(list) {
    var c = obj(M.ch) || {}, n = 0;
    list.forEach(function (x) {
      if (!Array.isArray(c[x.id])) c[x.id] = [];
      if (c[x.id].indexOf(x.i) < 0) { c[x.id].push(x.i); n++; }
    });
    if (n) save(M.ch, c);
  }
  function mergeT1(on, at) {
    if (!on || t1()) return;
    var f = obj(M.f4) || {};
    if (!isObj(f.done)) f.done = {};
    f.done.t1 = at > 0 ? at : 1;
    save(M.f4, f);
  }
  function mergeAwards(list) {
    var a = obj(M.aw) || {}, n = 0;
    // 金額照伺服器的（伺服器說 0 的不蓋掉這台的）
    list.forEach(function (e) { var v = +e.n || 0; if (!has.call(a, e.key) || (v > 0 && a[e.key] !== v)) { a[e.key] = v; n++; } });
    if (n) save(M.aw, a);
  }
  function mergeDays(days) {
    var v = obj(M.vis) || {}, nv = 0;
    Object.keys(days).forEach(function (k) { if (!v[k]) { v[k] = 1; nv++; } });
    if (nv) save(M.vis, v);
    var t = obj(M.time) || {}, td = isObj(t.days) ? t.days : {}, nt = 0, sum = 0;
    Object.keys(days).forEach(function (k) { if (days[k] > 0 && (+td[k] || 0) < days[k]) { td[k] = days[k]; nt++; } });
    Object.keys(td).forEach(function (k) { sum += +td[k] || 0; });
    var total = Math.max(+t.total || 0, sum);
    if (!nt && total === (+t.total || 0)) return;
    t.days = td; t.total = total;
    save(M.time, t);
  }
  // 旗子兩邊都有就留早的；這台剛拿掉、還沒送到的不補
  function mergeWon(won, skip) {
    var w = obj(M.won) || {}, n = 0;
    Object.keys(won).forEach(function (t) { if (skip.indexOf('won:' + t) < 0 && !(w[t] > 0 && w[t] <= won[t])) { w[t] = won[t]; n++; } });
    if (n) save(M.won, w);
  }
  function mergePaid(names) {
    var d = obj(M.decor), cur = d && Array.isArray(d.paid) ? d.paid : [];
    var add = names.filter(function (n) { return cur.indexOf(n) < 0; });
    if (!add.length) return;
    d = d || {}; d.paid = cur.concat(add);
    save(M.decor, d);
  }

  // 每一課的答題紀錄（課程頁寫的 pd-quiz-…，不送伺服器）：不清的話，下一個人開同一課會接著上一個人的答案，還會被算成過關
  function answers() {
    var out = [], i, k;
    try { for (i = 0; i < window.localStorage.length; i++) { k = window.localStorage.key(i); if (k && k.indexOf('pd-quiz-') === 0) out.push(k); } } catch (e) { /* 拿不到就算了 */ }
    return out;
  }
  // 首頁那份（paradigm.f4）裡跟人有關的：程度評估的結果、勾過的課、60 秒體驗。剩下的 visits 是這台瀏覽器來過幾次，留著
  var MINE = ['self', 'known', 'start', 'level', 'goal', 'quiz', 'done', 'log', 'last'];
  // 登出、刪除帳號、換人：上面那幾份全清（pd-time 的 lessons 留著），清完才通知。pd-map-seen：地圖記的「過關動畫播過了」
  function wipe() {
    [M.done, M.quiz, M.ch, M.aw, M.vis, M.decor, M.won, M.route, 'pd-map-seen'].concat(answers()).forEach(function (k) { if (raw(k) != null) save(k, null); });
    var t = obj(M.time);
    if (t && (has.call(t, 'days') || has.call(t, 'total'))) {
      delete t.days; delete t.total;
      var rest = Object.keys(t), empty = rest.length === 0 || (rest.length === 1 && isObj(t.lessons) && !Object.keys(t.lessons).length);
      save(M.time, empty ? null : t);
    } else if (raw(M.time) != null && !t) save(M.time, null);
    // 只剩空的 {} 也寫回去、不拿掉整份：開著的首頁讀到它，才知道手上的要歸零
    var f = obj(M.f4), mine = f ? MINE.filter(function (k) { return has.call(f, k); }) : [];
    if (mine.length) { mine.forEach(function (k) { delete f[k]; }); save(M.f4, f); }
    // 這個分頁暫存的：地圖走到哪條路、首頁兩個版本交接的進度、測驗完要帶去哪
    ['pd-map-at', M.f4 + '.carry', M.f4 + '.route'].forEach(function (k) { try { window.sessionStorage.removeItem(k); } catch (e) { /* 不給存就沒有東西要清 */ } });
    [K.base, K.pending, K.owner, K.state].forEach(del);
    notify();
  }

  /* ---------------------------------------------------------------- 上次對完時的樣子、待送的取消完成（課號）和拿掉的旗子（won:L001） */
  function base() {
    var b = obj(K.base) || {}, out = { earned: {}, paid: {}, days: isObj(b.days) ? b.days : {}, won: isObj(b.won) ? b.won : {}, route: b.route > 0 ? b.route : 0 };   // route：這台的路線跟伺服器對過的是哪一份（它的 at）
    (Array.isArray(b.earned) ? b.earned : []).forEach(function (n) { out.earned[n] = 1; });
    (Array.isArray(b.paid) ? b.paid : []).forEach(function (n) { out.paid[n] = 1; });
    // 伺服器不收的：{名字或日期: 上次送的時間}，一小時內不再送
    out.skip = isObj(b.skip) ? b.skip : {}; out.skipDays = isObj(b.skipDays) ? b.skipDays : {};
    return out;
  }
  // 改 base 裡的不收清單；最多留 300 筆（留最近送的）
  function memo(fn) {
    var b = obj(K.base);
    if (!b) return;
    var s = isObj(b.skip) ? b.skip : {}, d = isObj(b.skipDays) ? b.skipDays : {};
    fn(s, d);
    var cap = function (m) {
      var ks = Object.keys(m).sort(function (x, y) { return m[y] - m[x]; }), out = {};
      ks.slice(0, LIM.memo).forEach(function (k) { out[k] = m[k]; });
      return out;
    };
    b.skip = cap(s); b.skipDays = cap(d);
    put(K.base, b);
  }
  var fresh = function (m, k) { return has.call(m, k) && now() - m[k] < HOUR; };
  function pending() { var p = get(K.pending, []); return Array.isArray(p) ? p.filter(function (x) { return typeof x === 'string'; }) : []; }
  var nameOf = function (id) { return isWon(id) ? id : 'lesson:' + id; };
  // 取消完成、拿掉旗子送到了（或送不了）：清單和 base 都拿掉那一筆
  function forget(id) {
    put(K.pending, pending().filter(function (x) { return x !== id; }));
    var b = obj(K.base);
    if (b && Array.isArray(b.earned)) { b.earned = b.earned.filter(function (n) { return n !== nameOf(id); }); put(K.base, b); }
  }
  // 伺服器回來的 state（一定是這個人、這個 token 成功的回應）：只往瀏覽器補。
  // 「少了什麼」絕不拿來推論要刪。唯一會減的是伺服器明講的 state.undone（別台按了取消完成、拿掉旗子），
  // 而且只在這台已經對過那一筆（base 有）時；這台剛完成、還沒送的照留照送。
  // sent＝這次送出去的路線
  function apply(st, sent) {
    var prev = base();
    var list = Array.isArray(st.earned) ? st.earned.filter(function (e) { return e && typeof e.key === 'string'; }) : [];
    var lessons = [], quiz = [], ch = [], aw = [], task = false, m;
    list.forEach(function (e) {
      if ((m = /^lesson:(.+)$/.exec(e.key))) lessons.push(m[1]);
      else if ((m = /^quiz:(.+)$/.exec(e.key))) quiz.push(m[1]);
      else if ((m = /^chapter:(.+):(\d+)$/.exec(e.key))) ch.push({ id: m[1], i: +m[2] });
      else if (e.key === 'task:t1') task = true;
      else if (e.key.indexOf('streak:') === 0) aw.push(e);
    });
    var days = {};
    if (isObj(st.days)) Object.keys(st.days).forEach(function (k) { if (DAY.test(k) && typeof st.days[k] === 'number') days[k] = st.days[k]; });
    var paidNames = list.filter(function (e) { return e.paid; }).map(function (e) { return e.key; });
    var won = flags(st.won);   // 旗子不值代幣，伺服器另外放一欄；舊的伺服器沒有
    var keys = list.map(function (e) { return e.key; }).concat(Object.keys(won).map(function (t) { return 'won:' + t; })), had = doneList();
    var undone = (Array.isArray(st.undone) ? st.undone : []).filter(function (n) { return typeof n === 'string' && (n.indexOf('lesson:') === 0 || isWon(n)); });
    var away = had.filter(function (id) { return undone.indexOf('lesson:' + id) >= 0 && prev.earned['lesson:' + id]; });
    if (away.length) save(M.done, had.filter(function (id) { return away.indexOf(id) < 0; }));
    var flagged = obj(M.won) || {}, down = Object.keys(flagged).filter(function (t) { return undone.indexOf('won:' + t) >= 0 && prev.earned['won:' + t]; });
    if (down.length) { down.forEach(function (t) { delete flagged[t]; }); save(M.won, flagged); }
    mergeDone(lessons, pending()); mergeWon(won, pending()); mergeQuiz(quiz); mergeChapters(ch); mergeT1(task, st.t1); mergeAwards(aw); mergeDays(days); mergePaid(paidNames);
    // 路線：這台有還沒送過、而且比較新的就留著等下次送；其他的一律照伺服器那份
    var here = routeOf(obj(M.route)), there = routeOf(st.route), met = here && (here.at === prev.route || (sent && here.at === sent.at && has.call(st, 'route'))), agreed = met ? here.at : prev.route;
    if (there && (!here || met || there.at > here.at)) { if (!here || JSON.stringify(here) !== JSON.stringify(there)) save(M.route, there); agreed = there.at; }
    // base 就是伺服器這次回的（伺服器沒有的下次照送）；伺服器後來收下的，從不收清單拿掉
    var skip = {}, skipDays = {};
    Object.keys(prev.skip).forEach(function (k) { if (keys.indexOf(k) < 0) skip[k] = prev.skip[k]; });
    Object.keys(prev.skipDays).forEach(function (k) { if (!has.call(days, k)) skipDays[k] = prev.skipDays[k]; });
    put(K.base, { earned: keys, paid: paidNames, days: days, won: won, route: agreed, skip: skip, skipDays: skipDays });
    lastPull = now();
    meta(st);
    notify();
    emit();
  }

  /* ---------------------------------------------------------------- 跟伺服器講話：一次送一個、照順序、8 秒沒回當作斷線 */
  var cfg = window.PARADIGM_ACCOUNT || {};
  var host = '', search = '';
  try { host = window.location.hostname; search = window.location.search; } catch (e) { /* 拿不到就當一般網址 */ }
  var LOCAL = host === 'localhost' || host === '127.0.0.1';
  var Q = { get: function () { return null; } };
  try { Q = new window.URLSearchParams(search); } catch (e) { /* 舊瀏覽器 */ }
  var API = (LOCAL && Q.get('api')) || (typeof cfg.api === 'string' ? cfg.api : '');
  API = API.replace(/\/+$/, '');

  var chain = Promise.resolve();
  function call(method, path, body, tok, keep) {
    var p = chain.then(function () { return send(method, path, body, tok, keep); });
    chain = p.then(noop, noop);
    return p;
  }
  function send(method, path, body, tok, keep) {
    return new Promise(function (done) {
      var over = false, ctrl = null, timer = null;
      function end(r) { if (over) return; over = true; try { window.clearTimeout(timer); } catch (e) { /* 沒差 */ } done(r); }
      try {
        try { ctrl = new window.AbortController(); } catch (e) { ctrl = null; }
        timer = window.setTimeout(function () { try { if (ctrl) ctrl.abort(); } catch (e) { /* 沒差 */ } end(NET); }, TIMEOUT);
        var headers = {}, init;
        if (body) headers['Content-Type'] = 'application/json';
        if (tok) headers.Authorization = 'Bearer ' + tok;
        init = { method: method, headers: headers, body: body ? JSON.stringify(body) : undefined, signal: ctrl ? ctrl.signal : undefined, credentials: 'omit' };
        if (keep) init.keepalive = true;   // 頁面要關了也送得出去
        window.fetch(API + path, init)
          .then(function (res) {
            return res.json().then(function (d) { return [res, d]; }, function () { return [res, null]; });
          })
          .then(function (rd) { end(read(rd[0], rd[1])); }, function () { end(NET); });
      } catch (e) { end(NET); }
    });
  }
  function read(res, d) {
    if (res && res.status === 401) return { ok: false, error: 'auth' };
    if (d && d.ok === true) return d;
    var code = d && d.error;
    return KNOWN.indexOf(code) >= 0 ? { ok: false, error: code } : NET;
  }
  // 回應要真的帶著 state.me.id，而且是這個人的，才拿來改東西
  function stateOk(st, id) { return isObj(st) && isObj(st.me) && typeof st.me.id === 'string' && !!st.me.id && (id == null || st.me.id === id); }

  /* ---------------------------------------------------------------- 登入狀態 */
  var A = { status: 'off', me: null, coins: null, decor: null, earned: null, ready: null };
  var token = null, kept = false, owned = false, lastPull = 0, lastToday = 0;

  // 狀態、名字、代幣、擺飾真的變了才通知各頁
  var lastSig = null;
  function emit() {
    if (A.status === 'off') return;
    var sig;
    try { sig = JSON.stringify([A.status, A.me, A.coins, A.decor, A.earned]); } catch (e) { sig = String(Math.random()); }
    if (sig === lastSig) return;
    lastSig = sig;
    try { window.dispatchEvent(new window.CustomEvent('pd-account', { detail: { status: A.status } })); } catch (e) { /* 舊瀏覽器 */ }
  }
  function setIn(tok, me) { token = tok; A.status = 'in'; A.me = me; kept = put(K.acct, { token: tok, me: me }); tick(); }
  function setGuest() { token = null; A.status = 'guest'; A.me = A.coins = A.decor = A.earned = null; lastPull = lastToday = 0; waiting = null; tick(); del(K.acct); del(K.state); }
  // 只換帳號的資料（名字、代幣、擺飾），不動進度
  function meta(st) {
    A.me = st.me; A.coins = st.coins || null; A.decor = st.decor || null; A.earned = earnedOf(st.earned);
    put(K.acct, { token: token, me: st.me }); put(K.state, { coins: A.coins, decor: A.decor, earned: A.earned });
  }
  // 伺服器收下的每一筆 [{key, n, paid}]：每次給新的陣列，頁面改了也不影響這裡
  function earnedOf(list) {
    return Array.isArray(list) ? list.filter(function (e) { return e && typeof e.key === 'string'; }).map(function (e) { return { key: e.key, n: +e.n || 0, paid: !!e.paid }; }) : null;
  }
  // 這台的紀錄屬於誰：換人就先清（同步做完才 await，之後寫的才不會被清掉）
  function claim(id) {
    var o = get(K.owner, null);
    if (o != null && o !== id) wipe();
    owned = o === id || put(K.owner, id);
  }
  // 別的分頁登出或換人了：這一頁也不再代表這個人（不清東西，那邊清過了）
  function mine() {
    if (A.status !== 'in') return false;
    if (kept) { var a = get(K.acct, null); if (!a || a.token !== token) return false; }
    return !owned || get(K.owner, null) === A.me.id;
  }
  function drop() { token = null; A.status = 'guest'; A.me = A.coins = A.decor = A.earned = null; lastPull = lastToday = 0; waiting = null; tick(); emit(); }
  // 憑證過期或被拒：當作登出，但進度、owner、base、待送清單都不清
  function gone(tok) { if (token === tok) { setGuest(); emit(); } }
  function alive(tok) { return token === tok && mine(); }

  /* ---------------------------------------------------------------- 對一次：先送取消完成，再分包送多出來的，最後以回來的 state 補齊 */
  function diff(snap, b) {
    // 旗子：伺服器有了，但這台插得更早，也要送（伺服器留早的）
    var early = function (n) { return isWon(n) && snap.won[n.slice(4)] < b.won[n.slice(4)]; };
    var earned = Object.keys(snap.earned).filter(function (n) { return (!b.earned[n] || early(n)) && !fresh(b.skip, n); });
    // 伺服器沒有那一筆就標不了 paid，不送
    var paid = Object.keys(snap.paid).filter(function (n) { return !b.paid[n] && (b.earned[n] || earned.indexOf(n) >= 0); });
    var days = Object.keys(snap.days).filter(function (d) { return (!has.call(b.days, d) || snap.days[d] > b.days[d]) && !fresh(b.skipDays, d); });
    return { earned: earned, paid: paid, days: days, secs: snap.days, won: snap.won };
  }
  function pack(d) {
    var out = [], cur = null, empty = JSON.stringify({ earned: [], paid: [], days: {} }).length;
    function add(kind, key, cost, put1, streak) {
      if (!cur || cur.n[kind] >= LIM[kind] || (streak && cur.n.streak >= LIM.streak) || cur.len + cost > LIM.chars) {
        cur = { body: { earned: [], paid: [], days: {} }, n: { earned: 0, paid: 0, days: 0, streak: 0 }, len: empty }; out.push(cur);
      }
      put1(cur.body); cur.n[kind]++; cur.len += cost; if (streak) cur.n.streak++;
    }
    d.days.forEach(function (k) { add('days', k, JSON.stringify(k).length + String(d.secs[k]).length + 2, function (b) { b.days[k] = d.secs[k]; }); });
    d.earned.forEach(function (n) {
      var t = isWon(n) ? n.slice(4) : '';   // 旗子多帶插旗的時間（有旗子才有 won 這一欄）
      add('earned', n, JSON.stringify(n).length + (t ? 32 : 1), function (b) { b.earned.push(n); if (t) (b.won = b.won || {})[t] = d.won[t]; }, n.indexOf('streak:') === 0);
    });
    d.paid.forEach(function (n) { add('paid', n, JSON.stringify(n).length + 1, function (b) { b.paid.push(n); }); });
    return out.map(function (c) { return c.body; });
  }

  // 送出去、伺服器卻沒收下的，記進不收清單
  function remember(body, st) {
    var keys = {}, sd = isObj(st.days) ? st.days : {}, t = now();
    (Array.isArray(st.earned) ? st.earned : []).forEach(function (e) { if (e && typeof e.key === 'string') keys[e.key] = 1; });
    Object.keys(flags(st.won)).forEach(function (t2) { keys['won:' + t2] = 1; });
    memo(function (s, d) {
      body.earned.forEach(function (n) { if (!keys[n]) s[n] = t; });
      Object.keys(body.days).forEach(function (k) { if (!has.call(sd, k)) d[k] = t; });
    });
  }

  // o.keep：頁面要關了；o.lazy：計時器或別的分頁觸發的（只差今天的秒數就 5 分鐘一次）
  var tried = { at: 0, t: 0 };
  function run(tok, o) {
    if (!alive(tok)) { if (token === tok && A.status === 'in') drop(); return Promise.resolve({ ok: false, error: 'auth' }); }
    var snap = snapshot(), p = pending(), keep = o.keep, b = base(), day = today();
    var dels = p.filter(function (id) { return !snap.earned[nameOf(id)]; });   // 又完成了、又插回去的就不刪
    if (dels.length !== p.length) put(K.pending, dels);
    // 這台已經沒有的就不用記著不收
    if (Object.keys(b.skip).some(function (k) { return !snap.earned[k]; }) || Object.keys(b.skipDays).some(function (k) { return !has.call(snap.days, k); })) {
      memo(function (s, d) {
        Object.keys(s).forEach(function (k) { if (!snap.earned[k]) delete s[k]; });
        Object.keys(d).forEach(function (k) { if (!has.call(snap.days, k)) delete d[k]; });
      });
    }
    var d = diff(snap, b);
    // 只差今天的秒數（今天已經送過）：計時器和別的分頁觸發的，5 分鐘才送一次
    if (o.lazy && !dels.length && !d.earned.length && !d.paid.length && d.days.length === 1 && d.days[0] === day && has.call(b.days, day) &&
        now() - lastToday < TODAY_EVERY) d.days = [];
    var packs = pack(d), rt = routeOf(obj(M.route));
    if (rt && rt.at !== b.route && !(tried.at === rt.at && now() - tried.t < HOUR)) {   // 舊的伺服器不認得路線：一小時內不再送同一份
      if (!packs.length) packs.push({ earned: [], paid: [], days: {} });
      packs[0].route = rt; tried = { at: rt.at, t: now() };
    }
    // 沒東西要送：還沒拿過伺服器的 state（開頁面），或離上次拿到超過 5 分鐘，才問一次；收起、關頁面時不問
    if (!dels.length && !packs.length && (keep || (lastPull && now() - lastPull < PULL_EVERY))) return Promise.resolve({ ok: true });
    var steps = dels.map(function (id) {
      return function () { return call('DELETE', '/earned/' + encodeURIComponent(nameOf(id)), null, tok, keep).then(function (r) { return Object.assign({ id: id }, r); }); };
    }).concat(packs.map(function (body) { return function () { return call('POST', '/sync', body, tok, keep).then(function (r) { return Object.assign({ body: body }, r); }); }; }));
    if (!steps.length) steps.push(function () { return call('GET', '/me', null, tok, keep); });
    var i = 0, bad = null;
    function next() {
      if (i >= steps.length) {
        if (!bad) tick();
        return bad ? { ok: false, error: bad } : { ok: true };
      }
      return steps[i++]().then(function (r) {
        if (!alive(tok)) return { ok: false, error: 'auth' };      // 已經登出或換人了，回應不算數
        if (r.ok && !stateOk(r.state, A.me.id)) r = NET;
        if (r.ok) {
          if (r.id) forget(r.id);
          apply(r.state, r.body && r.body.route);
          if (r.body) { remember(r.body, r.state); if (has.call(r.body.days, day)) lastToday = now(); }
          return next();
        }
        if (r.error === 'auth') gone(tok);
        if (r.body && r.body.route) tried = { at: 0, t: 0 };       // 沒送到，下次再送
        if (r.error === 'auth' || r.error === 'net' || r.error === 'busy') return { ok: false, error: r.error };
        // 其他錯（例如課下架了）送再多次也一樣：刪除就拿掉，其他的跳過
        if (r.id) forget(r.id);
        bad = r.error;
        return next();
      });
    }
    return next();
  }

  // 已經排著（還沒開始）的就併進去；正在跑的跑完再多跑一次就好
  var waiting = null, running = null, want = { keep: false, eager: false };
  function syncNow(o) {
    o = o || {};
    if (A.status !== 'in') return Promise.resolve({ ok: false, error: A.status === 'off' ? 'off' : 'auth' });
    want.keep = want.keep || !!o.keep; want.eager = want.eager || !o.lazy;
    if (waiting) return waiting;
    var tok = token, p = (running || Promise.resolve()).then(noop, noop).then(function () {
      waiting = null; running = p;
      var w = want; want = { keep: false, eager: false };
      return run(tok, { keep: w.keep, lazy: !w.eager });
    }).then(function (r) { if (running === p) running = null; return r; }, function () { if (running === p) running = null; return NET; });
    waiting = p;
    return p;
  }

  /* ---------------------------------------------------------------- 什麼時候對：每 60 秒看一次本機有沒有新的（看著頁面時；只問伺服器的話 5 分鐘一次）、收起來或關掉時、別的分頁寫了 */
  var ticker = null, soon = null;
  function tick() {
    try { window.clearTimeout(ticker); } catch (e) { /* 沒差 */ }
    ticker = null;
    if (A.status !== 'in') return;
    try { ticker = window.setTimeout(function () { ticker = null; if (A.status !== 'in') return; if (visible()) syncNow({ lazy: true }); tick(); }, EVERY); } catch (e) { ticker = null; }
  }
  function visible() { try { return !window.document || window.document.visibilityState !== 'hidden'; } catch (e) { return true; } }
  function shown() { try { return !window.document || window.document.visibilityState === 'visible'; } catch (e) { return true; } }
  function listen() {
    try {
      window.addEventListener('storage', function (e) {
        if (firing || A.status !== 'in') return;
        var k = e && e.key;
        if ((k === K.acct || k === K.owner || k == null) && !mine()) { drop(); return; }
        // 只在看著這一頁時；學習時間、到訪日一直在變，交給 60 秒那次
        if (!shown() || k === M.time || k === M.vis || (k != null && MIRROR.indexOf(k) < 0)) return;
        try { window.clearTimeout(soon); } catch (e2) { /* 沒差 */ }
        soon = window.setTimeout(function () { soon = null; syncNow({ lazy: true }); }, LATER);
      });
      window.addEventListener('pagehide', function () { if (A.status === 'in') syncNow({ keep: true }); });
      if (window.document) window.document.addEventListener('visibilitychange', function () {
        if (A.status !== 'in') return;
        if (!visible()) syncNow({ keep: true });
        else if (now() - lastPull >= PULL_EVERY) syncNow({ lazy: true });   // 又看得到了：很久沒問就問一次
      });
    } catch (e) { /* 舊瀏覽器：只剩開頁面時對 */ }
  }

  /* ---------------------------------------------------------------- 登入、登出 */
  function signIn(body) {
    if (A.status === 'off') return Promise.resolve({ ok: false, error: 'off' });
    return call('POST', '/auth/google', body, null).then(function (r) {
      if (!r.ok) return { ok: false, error: r.error };
      if (typeof r.token !== 'string' || !stateOk(r.state)) return NET;
      claim(r.state.me.id);
      setIn(r.token, r.state.me);
      apply(r.state);
      memo(function (s, d) { Object.keys(s).forEach(function (k) { delete s[k]; }); Object.keys(d).forEach(function (k) { delete d[k]; }); });   // 登入後第一次全部再送一次
      return syncNow().then(function () { return { ok: true }; });
    });
  }
  // 兌換、擺放這類要伺服器說了算的：連不上就是失敗
  function action(method, path, body) {
    if (A.status !== 'in') return Promise.resolve({ ok: false, error: A.status === 'off' ? 'off' : 'auth' });
    var tok = token;
    return call(method, path, body, tok).then(function (r) {
      if (!alive(tok)) return { ok: false, error: 'auth' };
      if (r.ok && !stateOk(r.state, A.me.id)) r = NET;
      if (r.ok) { apply(r.state); return { ok: true }; }
      if (r.error === 'auth') gone(tok);
      return { ok: false, error: r.error };
    });
  }
  function leave() { wipe(); setGuest(); emit(); }
  // 這台還有幾筆伺服器沒收到：完成、代幣交過了沒、哪天有來、待送的取消完成。
  // 伺服器明講不收的（不收清單裡的）不算；只差某天多學了幾秒也不算。
  // 旗子例外：會不收只有一種可能，伺服器還沒更新到認得旗子，登出就真的不見了，所以照算
  function unsent() {
    var snap = snapshot(), b = base(), n = pending().length;
    Object.keys(snap.earned).forEach(function (k) { if (!b.earned[k] && (isWon(k) || !has.call(b.skip, k))) n++; });
    Object.keys(snap.paid).forEach(function (k) { if (!b.paid[k] && b.earned[k]) n++; });
    Object.keys(snap.days).forEach(function (k) { if (!has.call(b.days, k) && !has.call(b.skipDays, k)) n++; });
    var rt = routeOf(obj(M.route)); if (rt && rt.at !== b.route) n++;
    return n;
  }

  /* ---------------------------------------------------------------- 對外 */
  var safe = function (fn) {
    return function () {
      try { return fn.apply(null, arguments).then(null, function () { return NET; }); } catch (e) { return Promise.resolve(NET); }
    };
  };
  A.signInWith = safe(function (credential) { return signIn({ credential: credential }); });
  A._devSignIn = safe(function (name) { return LOCAL ? signIn({ dev: name }) : Promise.resolve({ ok: false, error: 'off' }); });
  // 登出前先送一次；送完還有伺服器沒收到的，就不登出、不清東西，回 unsent 和幾筆（opts.force 才照樣清掉）
  A.signOut = safe(function (opts) {
    if (A.status === 'off') return Promise.resolve({ ok: true });
    var out = function () {
      var tok = token;
      leave();
      return tok ? call('POST', '/logout', {}, tok).then(function () { return { ok: true }; }) : Promise.resolve({ ok: true });
    };
    if (A.status !== 'in' || (opts && opts.force === true)) return out();   // 馬上清，跟以前一樣
    var tok0 = token;
    return syncNow().then(function () {
      // 等的時候別的分頁換了人登入：這台現在是那個人的，什麼都不動
      var a = get(K.acct, null);
      if (kept && a && a.token !== tok0) { if (A.status === 'in' && token === tok0) drop(); return { ok: true }; }
      var n = unsent();
      return n ? { ok: false, error: 'unsent', n: n } : out();
    });
  });
  A.deleteMe = safe(function () {
    if (A.status !== 'in') return Promise.resolve({ ok: false, error: A.status === 'off' ? 'off' : 'auth' });
    var tok = token;
    return call('DELETE', '/me', null, tok).then(function (r) {
      if (token !== tok) return { ok: false, error: 'auth' };
      if (r.ok) { leave(); return { ok: true }; }
      if (r.error === 'auth') gone(tok);
      return { ok: false, error: r.error };
    });
  });
  A.syncNow = safe(function () { return syncNow(); });
  // 取消只能從這裡：從這台的紀錄拿掉（take）、記進待送清單、送 DELETE（送到才拿掉）。又有了：反悔就從清單拿掉，再對一次
  function mark(id, on, take) {
    if (A.status === 'off') return Promise.resolve({ ok: false, error: 'off' });
    var p = pending();
    if (on) { if (p.indexOf(id) >= 0) put(K.pending, p.filter(function (x) { return x !== id; })); }
    else {
      take(); notify();
      // 沒登入、這台也不屬於誰：伺服器上沒有東西要刪
      if (p.indexOf(id) < 0 && (A.status === 'in' || get(K.owner, null) != null)) put(K.pending, p.concat([id]));
    }
    return syncNow();
  }
  // 完成本課／取消完成
  A.lessonDone = safe(function (id, on) {
    id = String(id);
    return mark(id, on, function () { var d = doneList(); if (d.indexOf(id) >= 0) save(M.done, d.filter(function (x) { return x !== id; })); });
  });
  // 主題成果插旗／拿掉旗子，t 是課的代號 'L001'。拿掉一定要叫 topicWon(t, false)：只刪 pd-won 裡的 key，下次對帳會被補回來。
  // 插旗由頁面自己寫 pd-won，叫 topicWon(t, true) 只是馬上送（不叫也會在 2 秒後送）
  A.topicWon = safe(function (t, on) {
    if (!CODE.test(t)) return Promise.resolve({ ok: false, error: 'bad' });
    return mark('won:' + t, on, function () { var w = obj(M.won); if (w && has.call(w, t)) { delete w[t]; save(M.won, w); } });
  });
  // 頁面已經自己寫好紀錄了，這裡只是馬上對一次
  A.firstTaskDone = A.syncNow;
  A.redeem = safe(function (item) {
    return action('POST', '/decor/redeem', { item: item }).then(function (r) {
      // 伺服器說已經有了（例如另一個分頁剛換）：這台手上的餘額和擺飾是舊的，馬上重新拿一次
      if (r && r.error === 'owned' && A.status === 'in') { lastPull = 0; syncNow(); }
      return r;
    });
  });
  A.savePlaced = safe(function (placed, seen, keptList) {
    var body = { placed: placed, seen: seen };
    if (Array.isArray(keptList)) body.kept = keptList;
    return action('PUT', '/decor/placed', body);
  });
  A.resetDecor = safe(function () { return action('POST', '/decor/reset', {}); });
  window.PD_ACCOUNT = A;

  // 開頁面：先看開關（?account=on／off 記在這台），再看有沒有登入著
  A.ready = Promise.resolve();
  try {
    var flag = Q.get('account');
    if (flag === 'on') putRaw(K.on, '1'); else if (flag === 'off') putRaw(K.on, '0');
    var saved = flag === 'on' ? '1' : flag === 'off' ? '0' : raw(K.on);
    var open = saved === '1' || (saved !== '0' && OPEN_DEFAULT);
    if (open && API) {
      A.status = 'guest';
      listen();
      var acct = get(K.acct, null), last = get(K.state, null);
      if (acct && typeof acct.token === 'string' && acct.me && typeof acct.me.id === 'string' && acct.me.id) {
        claim(acct.me.id);
        setIn(acct.token, acct.me);
        if (isObj(last)) { A.coins = last.coins || null; A.decor = last.decor || null; A.earned = earnedOf(last.earned); }
        A.ready = syncNow().then(noop, noop);
      }
    }
    emit();
  } catch (e) { A.status = 'off'; token = null; A.me = A.coins = A.decor = A.earned = null; }
})();

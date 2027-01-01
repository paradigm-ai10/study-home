/* 學習進度的規則，全站只寫在這裡：哪些課過關了、下一課是哪一課、路線走到哪一站、每一課的先修、主題成果的旗子是哪個主題的。
   首頁、簡潔版、學習地圖、分享卡、課程頁都用這一份。只算、不寫任何紀錄。先載入 map-data.js（課表、七塊地、舊課號對照）。
     PD_PROGRESS.now()          {pass: 會了的課號（過關的＋程度評估勾的）, beat: 只算真的過關的, next: 下一課的課號或 null, kind: 'lesson'｜'pick'（還沒開始，先測程度）｜'done'（全過了）, last: 最後過的那一課, tested: 測過程度了嗎}
     PD_PROGRESS.after('4-4')   剛過了 4-4 的話，下一課是哪一課（格式同下），都過了是 null。課程頁用
     PD_PROGRESS.lesson('1-1')  那一課 {id, code, title, name: 短課名, side: 選修, live: 已上線, topic: 'T1', land: 'start', need: 需要先修的課號清單, hint: 建議先修的課號清單（沒有就是 []）}；舊課號也查得到，沒有就 null
                                新手村 2 的課是借來的（map-data.js 的 borrow），topic、land 一律寫原本的主題和地
     PD_PROGRESS.route()        這個人的路線，照順序，準備中的也在裡面（格式同 lesson）。2026-12-31 起每個人可以有自己的一份，存在 localStorage 的 pd-route：
                                {v: 1, by: 'test'｜'claude'｜'team', at: 毫秒, codes: ['L001', …]}，codes 是課的代號。誰排的都寫這一格，account/account.js 會跟著帳號走。
                                沒有這一份、codes 是空的、裡面沒有一課對得到＝走預設的主線（上線/地圖設定.json 的 route）。認不得的代號丟掉，重複的留第一個
     PD_PROGRESS.own()          走的是不是自己的路線（false＝預設主線）
     PD_PROGRESS.routeLeft()    路線上能上、還沒會的課；[0] 是最前面那一課，空的＝走完了
     PD_PROGRESS.stops()        路線分成幾站 [{n: 第幾站, land: 哪座島, codes: 這一站能上的課代號, left: 還有幾課沒會}]：能上的課照順序，同一座島連在一起的算一站，同一座島可以去兩次；
                                整座島都還沒上線的排在最後，codes 是空的。借到新手村 2 的課，路線是從新手村開始走的人才算在新手村，不然在它原本的島
     PD_PROGRESS.from('4-4')    紀錄裡的名字（存檔名）是哪一課，格式同 lesson；沒有就 null。讀 pd-done、pd-quiz、pd-chapters、pd-time.lessons、paradigm.f4 一律用它，不要用 lesson()
     PD_PROGRESS.key('4-5')     現在課號是 4-5 的那一課，紀錄裡要寫的名字。寫紀錄一律用它
                                紀錄認課、不認課號：每一課的存檔名永遠不變（上線/存檔名.json），課號改了、搬到別的主題都一樣。其他函式收的、交出去的都是現在的課號
     PD_PROGRESS.missing('6-1') 那一課「需要先修」裡還沒會的課（格式同 lesson）；準備中的也列，看 live
     PD_PROGRESS.ways('6-1')    給畫面寫先修用：{need: [{id, name, title, live, done: 會了}], hint: [同格式]}
     PD_PROGRESS.open()         能上的課，照課表順序，選修排在同主題的必修後面
     PD_PROGRESS.won()          插了旗的主題 ['T1', …]
     PD_PROGRESS.foe('1-1')     守在那一課的小怪，也是圖的名字：'mona'｜'monb'｜'monc'；還沒上線或沒有這一課是 null
   測試：node 學習站/mindmap/tools/test_progress.js */
window.PD_PROGRESS = (() => {
  const plain = (o) => (o && typeof o === 'object' && !Array.isArray(o) ? o : {});
  const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch (e) { return null; } };

  // 課表：all 照七塊地排，table 照主題編號排
  let made = null, src = null;
  function book() {
    const M = window.MAP || null, P = window.LESSON_PAGES; if (made && src === M) return made;
    const all = [], by = Object.create(null), names = Object.create(null), no = (l) => +l.topic.slice(1);
    ((M && M.regions) || []).forEach((r) => r.topics.filter((t) => !t.borrow).forEach((t) => [false, true].forEach((side) => t.lessons.filter((l) => !!l.side === side).forEach((l) => {
      // 首頁的 LESSON_PAGES 是另一個檔，瀏覽器可能還存著舊的：兩邊都有才算能上，不會指到沒有網址的課
      all.push(names[l.key || l.id] = by[l.id] = { ...l, side, live: !!l.live && (!P || !!P[l.id]), name: l.short || l.title.split('：')[0], topic: t.id, land: r.id });
    }))));
    // 先修和主線在 map-data.js 裡寫的是代號，這裡換成課號、課；對不到的丟掉
    const code = new Map(all.map((l) => [l.code, l])), pick = (a) => (a || []).map((c) => code.get(c)).filter(Boolean); all.forEach((l) => { l.need = pick(l.need).map((x) => x.id); l.hint = pick(l.hint).map((x) => x.id); });
    src = M; return (made = { all, by, names, pick, table: all.slice().sort((a, b) => no(a) - no(b)), road: pick(M && M.route), old: plain(M && M.idmap) });
  }
  // lesson 認現在的課號，from 認紀錄裡的名字：同一個 4-4，插過課以後可以是不同的兩課。兩邊都找不到才看更早以前的課號（map-data.js 的 idmap），只換一次
  const find = (kind) => (n) => { const b = book(); return b[kind][n] || b.by[b.old[n]] || null; }, lesson = find('by'), from = find('names'), key = (id) => { const l = book().by[id]; return l ? l.key || l.id : id; };
  const ids = (a) => [...new Set((Array.isArray(a) ? a : []).map((n) => (from(n) || {}).id).filter(Boolean))];

  // 這台瀏覽器的紀錄。首頁的程度評估結果放在記憶體裡，app.js 用 use() 把它換進來
  let swap = (r) => r;
  const saved = () => swap({ f4: read('paradigm.f4'), done: read('pd-done'), quiz: read('pd-quiz'), route: read('pd-route') });

  // 這個人的路線：自己的那一份，沒有就是預設主線
  const mine = (rec) => { const a = plain((rec || saved()).route).codes; return book().pick([...new Set(Array.isArray(a) ? a : [])]); }, way = (rec) => { const a = mine(rec); return a.length ? a : book().road; };

  // 測過程度＝有等級或作答紀錄。只有 start 不算：以前過了關會自動填
  const tested = (f4) => { const f = plain(f4); return f.level != null || !!f.quiz; };

  /* 接著 l 這一課：同一個主題後面的 → 同一個主題漏掉的 → 同一塊地後面的主題 → 同一塊地其他的 → 課表往後 → 往前最近的主題。
     先照這個順序找必修，能上的必修都過了才找選修（選修不是每個人都用得到，不主動帶過去） */
  function follow(l, left) {
    const { all, table } = book(), mine = all.filter((x) => x.topic === l.topic), land = all.filter((x) => x.land === l.land), i = table.indexOf(l);
    for (const ok of [(x) => !x.side && left(x), left]) {
      const near = table.slice(0, i).reverse().find(ok);
      const r = [mine, land].map((a) => a.slice(a.indexOf(l) + 1).find(ok) || a.find(ok)).find(Boolean) || table.slice(i + 1).find(ok) || table.find((x) => near && x.topic === near.topic && ok(x));
      if (r) return r;
    }
    return null;
  }

  /* 路線（2026-12-27，12-31 改成每個人一份）：最後過的 l 在路上、路還沒走完，就從它往後找，後面都會了再回頭補漏掉的。
     l 是支線（不在路上）：路上過了幾課的人回到路上最前面那一課之後接著走；路上一課都沒過的（自己逛的老手）、或路走完了，照 follow */
  const step = (l, left, road) => { let i = road.indexOf(l); if (i < 0) road.forEach((x, k) => { if (x.live && x !== l && !left(x)) i = k; }); return (i >= 0 && (road.slice(i + 1).find(left) || road.find(left))) || follow(l, left); };

  function now(rec) {
    const r = rec || saved(), road = way(r), f = plain(r.f4), done = ids(r.done), quiz = ids(Object.keys(plain(r.quiz))), test = tested(f);
    // 會了＝程度評估勾的（更舊的紀錄只有 known）、按過「完成本課」、課後測驗全對，有一個就算。還沒上線的課不算。後面兩種才叫過關（beat，紅旗）
    const live = (a) => [...new Set(a)].filter((id) => lesson(id).live), pass = live([...ids(f.self || f.known), ...done, ...quiz]), beat = live([...done, ...quiz]), got = new Set(pass), left = (l) => l.live && !got.has(l.id);
    // 最後過的：測驗全對的最後一個，如果還沒按「完成本課」就是它；按過了就看完成本課的最後一個（兩份紀錄都沒有時間，只有先後）
    const q = quiz[quiz.length - 1], last = (q && !done.includes(q) ? q : done[done.length - 1]) || null, any = road.find(left) || book().table.find((l) => !l.side && left(l)) || book().table.find(left), start = test && from(f.start);
    const kind = !any && pass.length ? 'done' : any && (test || last || pass.length) ? 'lesson' : 'pick';   // 過的課後來都下架了也有 last：接著走，不叫他重測
    return { pass, beat, next: kind !== 'lesson' ? null : (start && left(start) ? start : last ? step(lesson(last), left, road) : any).id, kind, last, tested: test };
  }

  const after = (id) => { const l = lesson(id), got = new Set(now().pass); return l && step(l, (x) => x.live && x !== l && !got.has(x.id), way()); };

  // 會了沒照 now().pass：準備中的課一律算還沒會
  const known = () => { const got = new Set(now().pass); return (l) => got.has(l.id); }, listed = (id, key) => ((lesson(id) || {})[key] || []).map(lesson);
  const routeLeft = () => { const got = known(); return way().filter((l) => l.live && !got(l)); }, missing = (id) => { const got = known(); return listed(id, 'need').filter((l) => !got(l)); };
  const ways = (id) => { const got = known(), row = (l) => ({ id: l.id, name: l.name, title: l.title, live: l.live, done: got(l) }); return { need: listed(id, 'need').map(row), hint: listed(id, 'hint').map(row) }; };

  function stops() {
    const road = way(), got = known(), part = ((window.MAP || {}).regions || []).filter((r) => r.part), home = (part[0] || {}).part, lent = new Set(part.flatMap((r) => r.topics.filter((t) => t.borrow).flatMap((t) => t.lessons.map((l) => l.code))));
    // 開頭連著的一段（新手村的課、借到新手村 2 的課）裡面真的有新手村的課，這一段才在新手村上
    let i = 0; while (i < road.length && (road[i].land === home || lent.has(road[i].code))) i++; if (!road.slice(0, i).some((l) => l.land === home)) i = 0;
    const land = new Map(road.map((l, k) => [l, k < i ? home : l.land])), out = [], add = (x) => { if (!out.length || out[out.length - 1].land !== x) out.push({ land: x, codes: [], left: 0 }); return out[out.length - 1]; };
    road.filter((l) => l.live).forEach((l) => { const s = add(land.get(l)); s.codes.push(l.code); if (!got(l)) s.left++; });
    const on = new Set(out.map((s) => s.land)); [...new Set(land.values())].filter((x) => !on.has(x)).forEach(add); return out.map((s, k) => ({ n: k + 1, ...s }));
  }

  // 小怪：同一個主題裡已上線的課照課表順序輪流。跟地圖 map/game/map.js 的 kind 同一條規則，測試會拿兩邊來比
  const foe = (id) => {
    const l = lesson(id), t = l && window.MAP.regions.flatMap((r) => r.topics).find((x) => x.id === l.topic), i = t ? t.lessons.filter((x) => x.live).findIndex((x) => x.code === l.code) : -1;
    return i < 0 ? null : 'mon' + 'abc'[i % 3];
  };

  /* 主題成果的旗子 pd-won = {課的代號: 插旗的時間}：代號在哪個主題裡，旗子就是哪個主題的，主題換編號也跟著走。
     codes(主題)：那個主題的課代號，能上的排前面；插旗記第一個，拿掉旗子要把這些全拿掉 */
  const codes = (topic) => { const a = book().all.filter((l) => l.topic === topic); return [...a.filter((l) => l.live), ...a.filter((l) => !l.live)].map((l) => l.code); };
  const won = (w) => { const f = plain(w || read('pd-won')); return [...new Set(book().all.filter((l) => f[l.code] > 0).map((l) => l.topic))]; };

  return { now, after, lesson, from, key, open: () => book().table.filter((l) => l.live), route: () => way().slice(), own: () => mine().length > 0, routeLeft, stops, missing, ways, won, foe, codes, tested, use: (fn) => { swap = fn; } };
})();

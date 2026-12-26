/* 學習進度的規則，全站只寫在這裡：哪些課過關了、下一課是哪一課、主題成果的旗子是哪個主題的。
   首頁、簡潔版、學習地圖、分享卡、課程頁都用這一份。只算、不寫任何紀錄。先載入 map-data.js（課表、七塊地、舊課號對照）。
     PD_PROGRESS.now()          {pass: 會了的課號（過關的＋程度評估勾的）, beat: 只算真的過關的, next: 下一課的課號或 null, kind: 'lesson'｜'pick'（還沒開始，先測程度）｜'done'（全過了）, last: 最後過的那一課, tested: 測過程度了嗎}
     PD_PROGRESS.after('4-4')   剛過了 4-4 的話，下一課是哪一課（格式同下），都過了是 null。課程頁用
     PD_PROGRESS.lesson('1-1')  那一課 {id, code, title, name: 短課名, side: 選修, live: 已上線, topic: 'T1', land: 'start'}；舊課號也查得到，沒有就 null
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
    const all = [], by = Object.create(null), no = (l) => +l.topic.slice(1);
    ((M && M.regions) || []).forEach((r) => r.topics.forEach((t) => [false, true].forEach((side) => t.lessons.filter((l) => !!l.side === side).forEach((l) => {
      // 首頁的 LESSON_PAGES 是另一個檔，瀏覽器可能還存著舊的：兩邊都有才算能上，不會指到沒有網址的課
      all.push(by[l.id] = { ...l, side, live: !!l.live && (!P || !!P[l.id]), name: l.short || l.title.split('：')[0], topic: t.id, land: r.id });
    }))));
    src = M; return (made = { all, by, table: all.slice().sort((a, b) => no(a) - no(b)), old: plain(M && M.idmap) });
  }
  // 舊課號照 map-data.js 的 idmap 換一次，不接著換（哪些該換由 上線/sync.py 決定），其他的就是它自己
  const lesson = (id) => { const { by, old } = book(); return by[old[id]] || by[id] || null; };
  const ids = (a) => [...new Set((Array.isArray(a) ? a : []).map((id) => (lesson(id) || {}).id).filter(Boolean))];

  // 這台瀏覽器的紀錄。首頁的程度評估結果放在記憶體裡，app.js 用 use() 把它換進來
  let from = (r) => r;
  const saved = () => from({ f4: read('paradigm.f4'), done: read('pd-done'), quiz: read('pd-quiz') });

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

  function now(rec) {
    const r = rec || saved(), f = plain(r.f4), done = ids(r.done), quiz = ids(Object.keys(plain(r.quiz))), test = tested(f);
    // 會了＝程度評估勾的（更舊的紀錄只有 known）、按過「完成本課」、課後測驗全對，有一個就算。還沒上線的課不算。後面兩種才叫過關（beat，紅旗）
    const live = (a) => [...new Set(a)].filter((id) => lesson(id).live), pass = live([...ids(f.self || f.known), ...done, ...quiz]), beat = live([...done, ...quiz]), got = new Set(pass), left = (l) => l.live && !got.has(l.id);
    // 最後過的：測驗全對的最後一個，如果還沒按「完成本課」就是它；按過了就看完成本課的最後一個（兩份紀錄都沒有時間，只有先後）
    const q = quiz[quiz.length - 1], last = (q && !done.includes(q) ? q : done[done.length - 1]) || null, any = book().table.find((l) => !l.side && left(l)) || book().table.find(left), start = test && lesson(f.start);
    const kind = !any && pass.length ? 'done' : any && (test || last || pass.length) ? 'lesson' : 'pick';   // 過的課後來都下架了也有 last：接著走，不叫他重測
    return { pass, beat, next: kind !== 'lesson' ? null : (start && left(start) ? start : last ? follow(lesson(last), left) : any).id, kind, last, tested: test };
  }

  const after = (id) => { const l = lesson(id), got = new Set(now().pass); return l && follow(l, (x) => x.live && x !== l && !got.has(x.id)); };

  // 小怪：同一個主題裡已上線的課照課表順序輪流。跟地圖 map/game/map.js 的 kind 同一條規則，測試會拿兩邊來比
  const foe = (id) => {
    const l = lesson(id), t = l && window.MAP.regions.flatMap((r) => r.topics).find((x) => x.id === l.topic), i = t ? t.lessons.filter((x) => x.live).findIndex((x) => x.code === l.code) : -1;
    return i < 0 ? null : 'mon' + 'abc'[i % 3];
  };

  /* 主題成果的旗子 pd-won = {課的代號: 插旗的時間}：代號在哪個主題裡，旗子就是哪個主題的，主題換編號也跟著走。
     codes(主題)：那個主題的課代號，能上的排前面；插旗記第一個，拿掉旗子要把這些全拿掉 */
  const codes = (topic) => { const a = book().all.filter((l) => l.topic === topic); return [...a.filter((l) => l.live), ...a.filter((l) => !l.live)].map((l) => l.code); };
  const won = (w) => { const f = plain(w || read('pd-won')); return [...new Set(book().all.filter((l) => f[l.code] > 0).map((l) => l.topic))]; };

  return { now, after, lesson, open: () => book().table.filter((l) => l.live), won, foe, codes, tested, use: (fn) => { from = fn; } };
})();

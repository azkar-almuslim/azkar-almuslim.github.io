/* تتبع التقدم اليومي والشهري لأذكار الصباح والمساء
 * وقت أذكار الصباح: من الفجر إلى الظهر — وقت أذكار المساء: من العصر إلى العشاء
 * عدّادات الصباح تبدأ من جديد عند كل فجر، وعدّادات المساء عند كل عصر،
 * وعدّادات أذكار بعد الصلاة تبدأ من جديد عند دخول وقت كل صلاة من الصلوات الخمس،
 * ونتيجة كل يوم تُحفظ في IndexedDB على جهاز المستخدم. */
(function () {
  'use strict';
  const { timesOr, dkey, parseKey, addDays, fmtT } = window.AzkarPT;
  const KINDS = {
    morning: { name: 'أذكار الصباح', short: 'الصباح', start: 'fajr', end: 'dhuhr', sN: 'الفجر', eN: 'الظهر' },
    evening: { name: 'أذكار المساء', short: 'المساء', start: 'asr', end: 'isha', sN: 'العصر', eN: 'العشاء' }
  };
  S.sess = S.sess || {};

  // الدورة الحالية = تاريخ آخر فجر (للصباح) أو آخر عصر (للمساء)
  const cycleKey = (kind, now) => now >= timesOr(now)[KINDS[kind].start] ? dkey(now) : dkey(addDays(now, -1));
  const windowOf = (kind, key) => { const t = timesOr(parseKey(key)); return [t[KINDS[kind].start], t[KINDS[kind].end]]; };
  const inWindow = (kind, now) => { const [a, b] = windowOf(kind, cycleKey(kind, now)); return now >= a && now < b; };

  // دورة أذكار بعد الصلاة = آخر صلاة دخل وقتها (قبل فجر اليوم نعتبرها عشاء الأمس)
  const SALAWAT = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const salahKey = now => {
    const t = timesOr(now);
    for (let j = SALAWAT.length - 1; j >= 0; j--) if (now >= t[SALAWAT[j]]) return dkey(now) + ':' + SALAWAT[j];
    return dkey(addDays(now, -1)) + ':isha';
  };

  function stats(kind) {
    const L = D[kind].items; let sum = 0, tot = 0, done = 0;
    L.forEach((_, i) => { const n = Math.max(1, tg(kind, i) || 1), c = S.c[kind + ':' + i] || 0; tot += n; sum += Math.min(c, n); if (c >= n) done++; });
    return { pct: tot ? sum / tot : 0, done, total: L.length };
  }

  /** بداية دورة جديدة: تصفير عدّادات الصباح/المساء (بعد حفظ نتيجة الدورة السابقة) */
  function checkSessions() {
    const now = new Date(); let changed = false;
    Object.keys(KINDS).forEach(kind => {
      const k = cycleKey(kind, now);
      if (S.sess[kind] === k) return;
      if (S.sess[kind]) flush(kind); // احفظ آخر حالة للدورة القديمة
      Object.keys(S.c).forEach(x => { if (x.startsWith(kind + ':')) delete S.c[x]; });
      S.i[kind] = 0; S.sess[kind] = k; changed = true;
    });
    // تصفير أذكار بعد الصلاة تلقائياً عند دخول وقت كل صلاة
    const sk = salahKey(now);
    if (S.sess.salah !== sk) {
      Object.keys(S.c).forEach(x => { if (x.startsWith('salah:')) delete S.c[x]; });
      S.i.salah = 0; S.sess.salah = sk; changed = true;
    }
    if (changed) save();
    return changed;
  }

  /* ---------- الكتابة في قاعدة البيانات ---------- */
  const pend = {}; let tapsPend = 0, tapT = null;
  function flush(kind) {
    const key = S.sess[kind]; if (!key) return;
    const st = stats(kind), now = new Date();
    clearTimeout(pend[kind]); delete pend[kind];
    return AzkarDB.update(key, r => {
      const p = r[kind] || {};
      p.pct = Math.max(p.pct || 0, Math.round(st.pct * 1000) / 1000); // نحتفظ بأفضل إنجاز في الدورة
      p.done = Math.max(p.done || 0, st.done); p.total = st.total;
      if (st.pct >= 1 && !p.at) { const [a, b] = windowOf(kind, key); p.at = +now; p.onTime = now >= a && now < b; }
      r[kind] = p; return r;
    }).catch(() => {});
  }
  const schedule = kind => { clearTimeout(pend[kind]); pend[kind] = setTimeout(() => flush(kind), 400); };

  window.onAzkarTap = () => {
    tapsPend++; clearTimeout(tapT);
    tapT = setTimeout(() => { const n = tapsPend; tapsPend = 0; AzkarDB.update(dkey(new Date()), r => { r.taps = (r.taps || 0) + n; return r; }).catch(() => {}); }, 800);
  };
  window.afterRender = () => {
    if (KINDS[S.cat] && S.sess[S.cat]) schedule(S.cat);
    updateChip();
  };
  window.addEventListener('pagehide', () => { Object.keys(pend).forEach(flush); });

  /* ---------- شارة التقدم في الشريط العلوي + نقطة على التبويب ---------- */
  const ring = (pct, sz, sw) => {
    const r = (sz - sw) / 2, c = 2 * Math.PI * r;
    return `<svg viewBox="0 0 ${sz} ${sz}" width="${sz}" height="${sz}" aria-hidden="true"><circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="var(--track)" stroke-width="${sw}"/>` +
      `<circle cx="${sz / 2}" cy="${sz / 2}" r="${r}" fill="none" stroke="${pct >= 1 ? 'var(--gold)' : 'var(--acc)'}" stroke-width="${sw}" stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - Math.min(1, pct))}" transform="rotate(-90 ${sz / 2} ${sz / 2})"/></svg>`;
  };
  // الأذكار "الحالية": الصباح من الفجر حتى العصر، والمساء من العصر حتى فجر اليوم التالي
  const currentKind = now => now >= timesOr(now).fajr && now < timesOr(now).asr ? 'morning' : 'evening';
  function updateChip() {
    const b = $('prgBtn'); if (!b) return;
    const now = new Date(), kind = currentKind(now), st = stats(kind);
    b.innerHTML = ring(st.pct, 26, 3.2);
    b.append(el('span', '', `${KINDS[kind].short} ${N(Math.round(st.pct * 100))}٪`));
    b.classList.toggle('due', inWindow(kind, now) && st.pct < 1);
    document.querySelectorAll('.tab').forEach(t => {
      const k = t.dataset.k;
      t.classList.toggle('due', !!KINDS[k] && inWindow(k, now) && stats(k).pct < 1);
    });
  }

  /* ---------- شاشة التقدم: اليوم + تقويم الشهر ---------- */
  const WD = ['سبت', 'أحد', 'اثنين', 'ثلاثاء', 'أربعاء', 'خميس', 'جمعة'];
  const lvl = p => !p ? 0 : p.at ? (p.onTime ? 3 : 2) : (p.pct > 0 ? 1 : 0);
  const LV = ['لم تُقرأ', 'جزئياً', 'اكتملت متأخرة', 'اكتملت في وقتها'];

  async function openProgress(mOff) {
    mOff = mOff || 0;
    for (const k in pend) await flush(k);
    const now = new Date(), nodes = [];

    // بطاقتا اليوم
    const today = el('div', 'pg-today', null);
    Object.keys(KINDS).forEach(kind => {
      const K = KINDS[kind], st = stats(kind), key = S.sess[kind] || cycleKey(kind, now), [a, b] = windowOf(kind, key);
      const card = el('button', 'pg-card' + (inWindow(kind, now) ? ' live' : ''), null, () => { S.cat = kind; save(); render(); closeList(); });
      const rg = el('div', 'pg-ring', null); rg.innerHTML = ring(st.pct, 64, 6);
      rg.append(el('b', '', N(Math.round(st.pct * 100)) + '٪'));
      const status = st.pct >= 1 ? 'اكتملت — تقبّل الله' : inWindow(kind, now) ? 'وقتها الآن' : now < a ? `تبدأ ${fmtT(a)}` : 'انتهى وقتها';
      card.append(rg, el('div', 'pg-n', K.name), el('div', 'pg-s', `${N(st.done)} من ${N(st.total)} · ${status}`),
        el('div', 'pg-w', `من ${K.sN} ${fmtT(a)} إلى ${K.eN} ${fmtT(b)}`));
      today.append(card);
    });
    nodes.push(today);

    // الشهر
    const m0 = new Date(now.getFullYear(), now.getMonth() + mOff, 1), mEnd = new Date(m0.getFullYear(), m0.getMonth() + 1, 0);
    const nav = el('div', 'pg-nav', null);
    nav.append(el('button', 'pg-arr', '›', () => openProgress(mOff - 1)),
      el('b', '', m0.toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' })),
      el('button', 'pg-arr', '‹', () => mOff < 0 && openProgress(mOff + 1)));
    if (mOff >= 0) nav.lastChild.disabled = true;
    nodes.push(nav);

    const rows = await AzkarDB.range(dkey(m0), dkey(mEnd)).catch(() => []);
    const map = {}; rows.forEach(r => { map[r.date] = r; });

    const cal = el('div', 'pg-cal', null);
    WD.forEach(w => cal.append(el('span', 'pg-wd', w)));
    const lead = (m0.getDay() + 1) % 7; // السبت أول الأسبوع
    for (let i = 0; i < lead; i++) cal.append(el('span', 'pg-blank', null));
    const detail = el('div', 'pg-detail', 'اضغط على أي يوم لعرض تفاصيله');
    const todayK = dkey(now);
    for (let d = 1; d <= mEnd.getDate(); d++) {
      const dt = new Date(m0.getFullYear(), m0.getMonth(), d), k = dkey(dt), r = map[k] || {};
      const c = el('button', 'pg-day' + (k === todayK ? ' today' : '') + (k > todayK ? ' fut' : ''), null, () => {
        cal.querySelectorAll('.sel').forEach(x => x.classList.remove('sel')); c.classList.add('sel');
        detail.textContent = '';
        detail.append(el('b', '', dt.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long' })));
        Object.keys(KINDS).forEach(kind => {
          const p = r[kind];
          detail.append(el('div', '', `${KINDS[kind].name}: ${LV[lvl(p)]}` + (p ? ` (${N(Math.round(p.pct * 100))}٪${p.at ? ' — ' + fmtT(new Date(p.at)) : ''})` : '')));
        });
        if (r.taps) detail.append(el('div', '', `الأذكار: ${N(r.taps)}`));
      });
      c.append(el('span', 'pg-dn', N(d)));
      const bars = el('span', 'pg-bars', null);
      bars.append(el('i', 'l' + lvl(r.morning), null), el('i', 'l' + lvl(r.evening), null));
      c.append(bars);
      c.title = `${KINDS.morning.short}: ${LV[lvl(r.morning)]} · ${KINDS.evening.short}: ${LV[lvl(r.evening)]}`;
      cal.append(c);
    }
    nodes.push(cal);

    const lg = el('div', 'pg-legend', null);
    [[3, 'في وقتها'], [2, 'متأخرة'], [1, 'جزئياً']].forEach(([l, t]) => { const s = el('span', '', null); s.append(el('i', 'l' + l, null), document.createTextNode(t)); lg.append(s); });
    lg.append(el('span', 'pg-hint', 'الشريط الأعلى: الصباح · الأسفل: المساء'));
    nodes.push(lg, detail);

    // إحصاءات الشهر
    const lastDay = mOff === 0 ? now.getDate() : mEnd.getDate();
    let mDone = 0, eDone = 0, taps = 0;
    rows.forEach(r => { if (r.morning && r.morning.at) mDone++; if (r.evening && r.evening.at) eDone++; taps += r.taps || 0; });
    const streak = await calcStreak(now);
    const sg = el('div', 'pg-stats', null);
    [[`${N(mDone)} / ${N(lastDay)}`, 'أيام الصباح'], [`${N(eDone)} / ${N(lastDay)}`, 'أيام المساء'], [N(streak), 'أيام متتالية'], [N(taps), 'ذكر لله هذا الشهر']]
      .forEach(([v, t]) => { const s = el('div', 'pg-stat', null); s.append(el('b', '', v), el('span', '', t)); sg.append(s); });
    nodes.push(sg, el('p', 'pg-dua', '﴿رَبَّنَا تَقَبَّلْ مِنَّا ۖ إِنَّكَ أَنتَ السَّمِيعُ الْعَلِيمُ﴾ [البقرة: ١٢٧]'));

    // نسخ احتياطي
    const io = el('div', 'pt-two', null);
    io.append(el('button', 'pt-btn', 'تصدير نسخة احتياطية', exportData), el('button', 'pt-btn', 'استيراد نسخة', importData));
    nodes.push(io, el('p', 'pt-note', 'السجل محفوظ على هذا الجهاز فقط (بدون سيرفر). صدّر نسخة احتياطية من وقت لآخر حتى لا يضيع عند مسح بيانات المتصفح.'));

    sheet('سجل الإنجاز', nodes);
  }

  // أيام متتالية اكتمل فيها الصباح والمساء معاً (اليوم يُحتسب إن اكتمل، وإلا نبدأ من الأمس)
  async function calcStreak(now) {
    const rows = await AzkarDB.range(dkey(addDays(now, -400)), dkey(now)).catch(() => []);
    const map = {}; rows.forEach(r => { map[r.date] = r; });
    const full = k => { const r = map[k]; return !!(r && r.morning && r.morning.at && r.evening && r.evening.at); };
    let d = full(dkey(now)) ? now : addDays(now, -1), n = 0;
    while (full(dkey(d))) { n++; d = addDays(d, -1); }
    return n;
  }

  async function exportData() {
    const rows = await AzkarDB.all();
    const blob = new Blob([JSON.stringify({ app: 'azkar-al-muslim', v: 1, exported: new Date().toISOString(), days: rows }, null, 1)], { type: 'application/json' });
    const name = `azkar-backup-${dkey(new Date())}.json`;
    try {
      const f = new File([blob], name, { type: 'application/json' });
      if (navigator.canShare && navigator.canShare({ files: [f] })) { await navigator.share({ files: [f], title: 'نسخة احتياطية — أذكار وسبحة' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60e3);
  }
  function importData() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/json,.json';
    inp.onchange = async () => {
      try {
        const j = JSON.parse(await inp.files[0].text());
        const n = await AzkarDB.importAll(j.days);
        showNetNotice(`تم استيراد ${N(n)} يوماً`, 'online'); openProgress(0);
      } catch (e) { showNetNotice('الملف غير صالح', 'offline'); }
    };
    inp.click();
  }

  function tick(force) { if (checkSessions() || force) render(); else updateChip(); }

  $('prgBtn').onclick = () => openProgress(0);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') tick(); else Object.keys(pend).forEach(flush); });
  setInterval(tick, 30000);
  AzkarDB.open();
  tick(true);
  // اختصارات أيقونة التطبيق (manifest shortcuts)
  if (location.hash === '#prayer') AzkarPT.openPrayer();
  else if (location.hash === '#progress') openProgress(0);

  window.AzkarProgress = { tick, openProgress, stats, checkSessions };
})();

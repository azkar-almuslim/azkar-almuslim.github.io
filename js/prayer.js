/* مواقيت الصلاة + منبه الفجر (قبل الفجر بـ ١٠ دقائق)
 * يعتمد على متغيرات السكربت الرئيسي: S, save, render, sheet, el, ic, N, $, closeList, showNetNotice, ctx */
(function () {
  'use strict';
  const PTZ = window.PrayTimes;
  const ALARM_MIN = 10;

  /* ---------- أدوات التاريخ والوقت ---------- */
  const pad = n => String(n).padStart(2, '0');
  const dkey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const fmtT = d => d.toLocaleTimeString('ar-EG', { hour: 'numeric', minute: '2-digit' });
  const fmtDur = ms => {
    const m = Math.max(0, Math.round(ms / 60e3)), h = Math.floor(m / 60), r = m % 60;
    return h ? `${N(h)}:${pad(r).replace(/\d/g, x => N(+x))}` : `${N(r)} د`;
  };

  // عداد بالساعات والدقائق والثواني: ٤:٣٢:٠٨
  const fmtClock = ms => {
    const s = Math.max(0, Math.floor(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, x = s % 60;
    const two = v => pad(v).replace(/\d/g, d => N(+d));
    return (h ? N(h) + ':' + two(m) : N(m)) + ':' + two(x);
  };

  /* ---------- الإعدادات الافتراضية: أم القرى ---------- */
  S.pt = Object.assign({ method: 'makkah', asr: 1, off: {} }, S.pt || {});
  if (!PTZ.METHODS[S.pt.method]) S.pt.method = 'makkah';
  S.pt.off = S.pt.off || {};
  S.loc = S.loc || null;
  S.alarm = Object.assign({ on: true, lastFired: '', icsUntil: '', snooze: 0 }, S.alarm || {});

  const cache = new Map();
  function times(d) {
    if (!S.loc) return null;
    const k = [dkey(d), S.pt.method, S.pt.asr, JSON.stringify(S.pt.off), S.loc.lat, S.loc.lng].join('|');
    if (!cache.has(k)) {
      if (cache.size > 120) cache.clear();
      cache.set(k, PTZ.compute(d, { lat: S.loc.lat, lng: S.loc.lng, method: S.pt.method, asr: S.pt.asr, offsets: S.pt.off }));
    }
    return cache.get(k);
  }
  // أوقات تقريبية ثابتة تُستخدم لنوافذ الأذكار فقط إلى أن يحدد المستخدم موقعه
  function timesOr(d) {
    const t = times(d);
    if (t) return t;
    const at = (h, m) => new Date(d.getFullYear(), d.getMonth(), d.getDate(), h, m);
    return { fajr: at(4, 45), sunrise: at(6, 0), dhuhr: at(12, 0), asr: at(15, 15), maghrib: at(17, 45), isha: at(19, 15) };
  }

  function nextPrayer(now) {
    const t = times(now);
    if (!t) return null;
    for (const k of PTZ.ORDER) if (k !== 'sunrise' && t[k] > now) return { k, at: t[k] };
    return { k: 'fajr', at: times(addDays(now, 1)).fajr };
  }

  /* ---------- قائمة مدن مدمجة (تعمل بدون إنترنت) ---------- */
  const CITIES = [
    ['مكة المكرمة', 21.4225, 39.8262], ['المدينة المنورة', 24.4672, 39.6111], ['الرياض', 24.7136, 46.6753],
    ['جدة', 21.5433, 39.1728], ['الدمام', 26.4207, 50.0888], ['الطائف', 21.2703, 40.4158], ['أبها', 18.2164, 42.5053],
    ['تبوك', 28.3835, 36.5662], ['حائل', 27.5114, 41.7208], ['بريدة', 26.3260, 43.9750], ['جازان', 16.8892, 42.5511],
    ['القاهرة', 30.0444, 31.2357], ['الإسكندرية', 31.2001, 29.9187], ['الجيزة', 30.0131, 31.2089], ['المنصورة', 31.0409, 31.3785],
    ['طنطا', 30.7865, 31.0004], ['أسيوط', 27.1783, 31.1859], ['الأقصر', 25.6872, 32.6396], ['أسوان', 24.0889, 32.8998],
    ['دبي', 25.2048, 55.2708], ['أبوظبي', 24.4539, 54.3773], ['الشارقة', 25.3463, 55.4209], ['الكويت', 29.3759, 47.9774],
    ['الدوحة', 25.2854, 51.5310], ['المنامة', 26.2285, 50.5860], ['مسقط', 23.5880, 58.3829], ['عمّان', 31.9454, 35.9284],
    ['القدس', 31.7683, 35.2137], ['غزة', 31.5017, 34.4668], ['بيروت', 33.8938, 35.5018], ['دمشق', 33.5138, 36.2765],
    ['بغداد', 33.3152, 44.3661], ['البصرة', 30.5085, 47.7804], ['صنعاء', 15.3694, 44.1910], ['عدن', 12.7855, 45.0187],
    ['الخرطوم', 15.5007, 32.5599], ['طرابلس', 32.8872, 13.1913], ['تونس', 36.8065, 10.1815], ['الجزائر', 36.7538, 3.0588],
    ['الرباط', 34.0209, -6.8416], ['الدار البيضاء', 33.5731, -7.5898], ['نواكشوط', 18.0735, -15.9582],
    ['إسطنبول', 41.0082, 28.9784], ['كراتشي', 24.8607, 67.0011], ['لاهور', 31.5204, 74.3587], ['جاكرتا', -6.2088, 106.8456],
    ['كوالالمبور', 3.1390, 101.6869], ['لندن', 51.5074, -0.1278], ['باريس', 48.8566, 2.3522], ['برلين', 52.5200, 13.4050],
    ['نيويورك', 40.7128, -74.0060], ['تورونتو', 43.6532, -79.3832]
  ];

  /* ---------- الشريط العلوي: الصلاة القادمة ---------- */
  function updateBar() {
    const b = $('ptNext'); if (!b) return;
    const now = new Date(), np = nextPrayer(now);
    if (!np) {
      b.innerHTML = '';
      b.append(el('span', 'pt-ic', null), el('span', 'pt-lbl', 'حدّد موقعك لعرض مواقيت الصلاة'));
      b.firstChild.innerHTML = ic(P_CLOCK);
      return;
    }
    b.innerHTML = '';
    const ico = el('span', 'pt-ic', null); ico.innerHTML = ic(np.k === 'fajr' && S.alarm.on ? P_BELL : P_CLOCK);
    const lbl = el('span', 'pt-lbl', null);
    lbl.append(el('b', '', PTZ.NAMES[np.k]), document.createTextNode(' ' + fmtT(np.at)));
    const left = el('span', 'pt-left', 'بعد ' + fmtClock(np.at - now)); left.dataset.at = +np.at;
    b.append(ico, lbl, left);
  }

  /* ---------- شاشة المواقيت والإعدادات ---------- */
  const P_CLOCK = '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>';
  const P_BELL = '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>';
  const P_PIN = '<path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.3"/>';

  function selectEl(opts, val, onch) {
    const s = document.createElement('select'); s.className = 'pt-sel';
    opts.forEach(([v, t]) => { const o = document.createElement('option'); o.value = v; o.textContent = t; if (String(v) === String(val)) o.selected = true; s.append(o); });
    s.onchange = () => onch(s.value);
    return s;
  }
  const field = (label, ctrl) => { const f = el('label', 'pt-field', null); f.append(el('span', '', label), ctrl); return f; };

  function locate(btn) {
    if (!('geolocation' in navigator)) { showNetNotice('المتصفح لا يدعم تحديد الموقع، اختر مدينتك من القائمة', 'offline'); return; }
    if (btn) { btn.disabled = true; btn.textContent = 'جارٍ تحديد الموقع…'; }
    navigator.geolocation.getCurrentPosition(p => {
      S.loc = { lat: +p.coords.latitude.toFixed(4), lng: +p.coords.longitude.toFixed(4), name: 'موقعي الحالي' };
      save(); refreshAll(); openPrayer();
      showNetNotice('تم تحديد موقعك وحفظه للعمل بدون إنترنت', 'online');
    }, () => {
      if (btn) { btn.disabled = false; btn.textContent = 'تحديد موقعي تلقائياً'; }
      showNetNotice('تعذّر تحديد الموقع، اختر مدينتك من القائمة', 'offline', 4000);
    }, { enableHighAccuracy: false, timeout: 15000, maximumAge: 864e5 });
  }

  function locationNodes() {
    const box = el('div', 'pt-loc', null);
    const gps = el('button', 'pt-btn', 'تحديد موقعي تلقائياً', () => locate(gps));
    const cur = S.loc ? CITIES.findIndex(c => c[0] === S.loc.name) : -1;
    const city = selectEl([[-1, S.loc && cur < 0 ? S.loc.name : 'أو اختر مدينة…'], ...CITIES.map((c, i) => [i, c[0]])], cur, v => {
      const c = CITIES[+v]; if (!c) return;
      S.loc = { lat: c[1], lng: c[2], name: c[0] }; save(); refreshAll(); openPrayer();
    });
    box.append(gps, city);
    return box;
  }

  function openPrayer() {
    const now = new Date(), t = times(now), np = nextPrayer(now), nodes = [];
    const dl = el('div', 'pt-date', null);
    dl.append(el('b', '', PTZ.hijriString(now)), el('span', '', now.toLocaleDateString('ar-EG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })));
    nodes.push(dl);

    if (!t) {
      nodes.push(el('p', 'pt-note', 'حدّد موقعك مرة واحدة فقط، وبعدها تُحسب المواقيت على جهازك بدون إنترنت.'));
      nodes.push(locationNodes());
    } else {
      const ln = el('div', 'pt-where', null);
      const pin = el('span', 'pt-ic', null); pin.innerHTML = ic(P_PIN);
      ln.append(pin, el('span', '', `${S.loc.name} · ${PTZ.METHODS[S.pt.method].name}`));
      nodes.push(ln);
      const tbl = el('div', 'pt-table', null);
      PTZ.ORDER.forEach(k => {
        const r = el('div', 'pt-row' + (np && np.k === k && np.at - now < 864e5 && dkey(np.at) === dkey(now) ? ' next' : '') + (k === 'sunrise' ? ' minor' : ''), null);
        const nm = el('span', 'pt-name', PTZ.NAMES[k]);
        if (k === 'fajr' && S.alarm.on) { const bi = el('span', 'pt-bell', null); bi.innerHTML = ic(P_BELL); nm.append(bi); }
        r.append(nm, el('span', 'pt-time', fmtT(t[k])));
        tbl.append(r);
      });
      nodes.push(tbl);
      if (np && dkey(np.at) !== dkey(now)) nodes.push(el('p', 'pt-note c', `الفجر غداً ${fmtT(np.at)} — بعد ${fmtDur(np.at - now)}`));
    }

    /* --- الإشعارات (تصل والتطبيق مغلق) --- */
    if (window.AzkarPush) nodes.push(...AzkarPush.nodes(openPrayer));

    /* --- منبه الفجر --- */
    nodes.push(el('div', 'pt-h', 'منبه الفجر (قبل الأذان بـ ١٠ دقائق)'));
    const tg1 = el('button', 'pt-toggle' + (S.alarm.on ? ' on' : ''), null, () => { S.alarm.on = !S.alarm.on; save(); updateBar(); openPrayer(); });
    tg1.append(el('span', '', 'تنبيه داخل التطبيق'), el('i', '', null));
    nodes.push(tg1);
    // اختيار صوت المنبه (نغمة / أذان)
    const sb = el('button', 'pt-toggle snd-pick', null, () => window.AzkarSound && AzkarSound.openPicker());
    const sl = el('b', '', '…');
    sb.append(el('span', '', 'صوت المنبه'), sl);
    window.AzkarSound && AzkarSound.label().then(t => { sl.textContent = t + ' ‹'; });
    nodes.push(sb);
    if (t) {
      nodes.push(el('button', 'pt-btn pri', 'إضافة منبه الفجر لتقويم الجهاز (٣٠ يوماً)', downloadICS));
      if (S.alarm.icsUntil) {
        const left = Math.round((parseKey(S.alarm.icsUntil) - parseKey(dkey(now))) / 864e5);
        nodes.push(el('p', 'pt-note c' + (left <= 3 ? ' warn' : ''), left >= 0
          ? `المنبه مضاف للتقويم حتى ${parseKey(S.alarm.icsUntil).toLocaleDateString('ar-EG', { day: 'numeric', month: 'long' })}${left <= 3 ? ' — جدّده الآن' : ''}`
          : 'انتهت مدة منبه التقويم — أضفه من جديد'));
      }
    }
    const row = el('div', 'pt-two', null);
    if ('Notification' in window && Notification.permission === 'default')
      row.append(el('button', 'pt-btn', 'السماح بالإشعارات', async () => { try { await Notification.requestPermission(); } catch (e) {} openPrayer(); }));
    if ('wakeLock' in navigator)
      row.append(el('button', 'pt-btn' + (wakeLock ? ' on' : ''), wakeLock ? 'إيقاف إبقاء الشاشة' : 'إبقاء الشاشة مضاءة', toggleWake));
    nodes.push(row);
    nodes.push(el('p', 'pt-note', 'على iPhone لا يسمح Safari لأي موقع بتشغيل منبه والتطبيق مغلق. لذلك أضف منبه الفجر لتقويم الجهاز: يعمل دائماً حتى والتطبيق مغلق وبدون إنترنت. ويعمل التنبيه داخل التطبيق إذا كان مفتوحاً (يمكنك إبقاء الشاشة مضاءة أثناء الشحن).'));

    /* --- الإعدادات --- */
    nodes.push(el('div', 'pt-h', 'إعدادات الحساب'));
    nodes.push(field('طريقة الحساب', selectEl(Object.keys(PTZ.METHODS).map(k => [k, PTZ.METHODS[k].name]), S.pt.method, v => { S.pt.method = v; save(); refreshAll(); openPrayer(); })));
    nodes.push(field('صلاة العصر', selectEl([[1, 'الجمهور (الشافعي والمالكي والحنبلي)'], [2, 'الحنفي']], S.pt.asr, v => { S.pt.asr = +v; save(); refreshAll(); openPrayer(); })));
    if (t) { nodes.push(el('div', 'pt-sub', 'تغيير الموقع')); nodes.push(locationNodes()); }

    const det = document.createElement('details'); det.className = 'pt-adj';
    const sm = document.createElement('summary'); sm.textContent = 'تعديل يدوي بالدقائق'; det.append(sm);
    const g = el('div', 'pt-grid', null);
    PTZ.ORDER.forEach(k => {
      const inp = document.createElement('input'); inp.type = 'number'; inp.inputMode = 'numeric'; inp.min = -60; inp.max = 60; inp.step = 1;
      inp.value = S.pt.off[k] || 0;
      inp.onchange = () => { const v = Math.max(-60, Math.min(60, parseInt(inp.value, 10) || 0)); if (v) S.pt.off[k] = v; else delete S.pt.off[k]; save(); refreshAll(); };
      g.append(field(PTZ.NAMES[k], inp));
    });
    det.append(g); nodes.push(det);

    sheet('مواقيت الصلاة', nodes);
  }

  /* ---------- ملف التقويم (.ics) لمنبه يعمل والتطبيق مغلق ---------- */
  const icsUTC = d => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  function fold(line) { // حد ٧٥ بايت للسطر حسب RFC 5545 مع احترام حروف UTF-8
    const enc = new TextEncoder(), out = []; let cur = '', n = 0;
    for (const ch of line) {
      const b = enc.encode(ch).length;
      if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ''; n = 0; }
      cur += ch; n += b;
    }
    out.push(cur);
    return out.join('\r\n ');
  }
  function buildICS(days) {
    const now = new Date(), stamp = icsUTC(now);
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Azkar Al Muslim//Fajr Alarm//AR', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:منبه الفجر'];
    let last = null, count = 0;
    for (let i = 0; i <= days && count < days; i++) {
      const d = addDays(now, i), f = times(d).fajr;
      if (f - ALARM_MIN * 60e3 <= now) continue; // فجر اليوم مضى
      last = d; count++;
      L.push('BEGIN:VEVENT', `UID:fajr-${dkey(d)}@azkar-muslim`, `DTSTAMP:${stamp}`,
        `DTSTART:${icsUTC(f)}`, `DTEND:${icsUTC(new Date(+f + 20 * 60e3))}`,
        'SUMMARY:صلاة الفجر', `DESCRIPTION:أذان الفجر ${fmtT(f)} — ${S.loc.name}`, 'TRANSP:TRANSPARENT',
        'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:صلاة الفجر بعد ١٠ دقائق', `TRIGGER:-PT${ALARM_MIN}M`, 'END:VALARM',
        'END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return { text: L.map(fold).join('\r\n') + '\r\n', until: last };
  }
  function downloadICS() {
    if (!S.loc) return;
    const { text, until } = buildICS(30);
    const blob = new Blob([text], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = 'fajr-alarm.ics'; document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60e3);
    if (until) { S.alarm.icsUntil = dkey(until); save(); }
    showNetNotice('اختر «إضافة الكل» في التقويم لتفعيل المنبه', 'online', 5000);
    setTimeout(openPrayer, 400);
  }

  /* ---------- التنبيه داخل التطبيق ---------- */
  let beepT = null, wakeLock = null;
  function beep() {
    const a = ctx(); if (!a) return;
    const t = a.currentTime;
    [[0, 660], [.32, 880], [.64, 990]].forEach(([w, f]) => {
      const o = a.createOscillator(), g = a.createGain(); o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(.0001, t + w); g.gain.exponentialRampToValueAtTime(.4, t + w + .02); g.gain.exponentialRampToValueAtTime(.0001, t + w + .3);
      o.connect(g).connect(a.destination); o.start(t + w); o.stop(t + w + .32);
    });
    buzz([200, 120, 200]);
  }
  function stopAlarm() { clearInterval(beepT); beepT = null; window.AzkarSound && AzkarSound.stop(); const o = $('alarmOv'); o && o.remove(); }
  function fireAlarm(fajr) {
    stopAlarm();
    const ov = el('div', 'alarm-ov', null); ov.id = 'alarmOv'; ov.setAttribute('role', 'alertdialog');
    const bx = el('div', 'alarm-box', null);
    const bi = el('div', 'alarm-ic', null); bi.innerHTML = ic(P_BELL);
    bx.append(bi, el('div', 'alarm-t', 'اقترب أذان الفجر'), el('div', 'alarm-s', `الفجر ${fmtT(fajr)} — بعد ${fmtDur(fajr - new Date())}`),
      el('div', 'alarm-q', '«الصلاة خير من النوم»'));
    const btns = el('div', 'alarm-btns', null);
    btns.append(
      el('button', 'pt-btn pri', 'استيقظت', () => { S.alarm.snooze = 0; save(); stopAlarm(); }),
      el('button', 'pt-btn', 'غفوة ٥ دقائق', () => { S.alarm.snooze = Date.now() + 5 * 60e3; save(); stopAlarm(); }));
    bx.append(btns); ov.append(bx); document.body.append(ov);
    buzz([200, 120, 200]);
    if (window.AzkarSound) AzkarSound.startAlarm();
    else { beep(); let n = 0; beepT = setInterval(() => { beep(); if (++n > 60) clearInterval(beepT); }, 1600); }
    notify(`أذان الفجر ${fmtT(fajr)} — بعد ${fmtDur(fajr - new Date())}`);
  }
  function notify(body) {
    try {
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      const o = { body, icon: 'icon-192.png', badge: 'icon-192.png', tag: 'fajr', renotify: true, requireInteraction: true, lang: 'ar', dir: 'rtl' };
      if (navigator.serviceWorker && navigator.serviceWorker.controller)
        navigator.serviceWorker.ready.then(r => r.showNotification('منبه الفجر', o));
      else new Notification('منبه الفجر', o);
    } catch (e) {}
  }
  function alarmTick() {
    if (!S.alarm.on || !S.loc) return;
    const now = new Date();
    if (S.alarm.snooze && now >= S.alarm.snooze) {
      S.alarm.snooze = 0; save();
      fireAlarm(times(now).fajr); return;
    }
    for (const d of [now, addDays(now, 1)]) {
      const f = times(d).fajr, key = dkey(d);
      if (now >= f - ALARM_MIN * 60e3 && now < f && S.alarm.lastFired !== key) {
        S.alarm.lastFired = key; save(); fireAlarm(f); return;
      }
    }
  }

  /* إبقاء الشاشة مضاءة (يساعد على iPhone: اترك التطبيق مفتوحاً أثناء الشحن) */
  async function toggleWake() {
    try {
      if (wakeLock) { await wakeLock.release(); wakeLock = null; }
      else { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => { if (document.visibilityState === 'visible') wakeLock = null; }); }
    } catch (e) { wakeLock = null; showNetNotice('تعذّر إبقاء الشاشة مضاءة على هذا الجهاز', 'offline'); }
    openPrayer();
  }

  function refreshAll() { cache.clear(); updateBar(); window.AzkarProgress && AzkarProgress.tick(true); window.AzkarPush && AzkarPush.sync(); }

  /* تذكير بتجديد منبه التقويم قبل انتهائه */
  function icsReminder() {
    if (!S.alarm.icsUntil) return;
    const today = dkey(new Date());
    const left = Math.round((parseKey(S.alarm.icsUntil) - parseKey(today)) / 864e5);
    if (left <= 3 && S.alarm.remindedOn !== today) {
      S.alarm.remindedOn = today; save();
      setTimeout(() => showNetNotice('منبه الفجر في التقويم ينتهي قريباً — جدّده من المواقيت', 'offline', 5000), 1500);
    }
  }

  /* ---------- التشغيل ---------- */
  $('ptNext').onclick = openPrayer;
  document.addEventListener('pointerdown', () => ctx(), { once: true, capture: true }); // فتح الصوت على iOS
  document.addEventListener('visibilitychange', async () => {
    if (document.visibilityState !== 'visible') return;
    updateBar(); alarmTick();
    if (wakeLock === null) return;
    try { if (wakeLock.released) wakeLock = await navigator.wakeLock.request('screen'); } catch (e) {}
  });
  setInterval(() => { updateBar(); alarmTick(); }, 15000);
  // تحديث العداد كل ثانية
  setInterval(() => {
    if (document.hidden) return;
    const l = document.querySelector('#ptNext .pt-left'); if (!l || !l.dataset.at) return;
    const ms = +l.dataset.at - Date.now();
    if (ms <= 0) updateBar(); else l.textContent = 'بعد ' + fmtClock(ms);
  }, 1000);
  updateBar(); alarmTick(); icsReminder();
  save();

  window.AzkarPT = { times, timesOr, dkey, parseKey, addDays, fmtT, openPrayer, buildICS };
})();

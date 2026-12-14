/* أصوات منبه الفجر: نغمات مدمجة + أذان من adhan/list.json + أذان يضيفه المستخدم من جهازه
 * المعرّف المحفوظ في S.alarm.sound:  tone:<id> | adhan:<id> | user:<id> */
(function () {
  'use strict';
  const CACHE = 'azkar-adhan-v1';
  const SHORT_SEC = 25;            // «التكبيرات فقط»: أول ٢٥ ثانية
  const MAX_UPLOAD = 15 * 1024 * 1024;

  // الافتراضي: أذان المسجد النبوي (وإن تعذّر تحميله تُستخدم النغمة الهادئة تلقائياً)
  S.alarm.sound = S.alarm.sound || 'adhan:madinah-ejaz215';
  S.alarm.len = S.alarm.len === 'short' ? 'short' : 'full';

  /* ---------- النغمات المدمجة (تُولَّد برمجياً، بدون ملفات) ---------- */
  const note = (a, t, f, dur, vol, type) => {
    const o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine'; o.frequency.value = f;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g).connect(a.destination); o.start(t); o.stop(t + dur + .05);
  };
  const TONES = {
    chime:  { name: 'نغمة هادئة', every: 1600, play: (a, t) => [[0, 660], [.32, 880], [.64, 990]].forEach(([w, f]) => note(a, t + w, f, .3, .4)) },
    bell:   { name: 'جرس', every: 2600, play: (a, t) => { [1, 2.76, 5.4].forEach((m, i) => note(a, t, 520 * m, 2.2 / (i + 1), .35 / (i + 1))); } },
    rise:   { name: 'تصاعدي لطيف', every: 2400, play: (a, t) => [523, 587, 659, 784, 880].forEach((f, i) => note(a, t + i * .22, f, .45, .18 + i * .05)) },
    digital:{ name: 'منبه رقمي', every: 1200, play: (a, t) => [0, .18, .36, .54].forEach(w => note(a, t + w, 1046, .12, .3, 'square')) },
    birds:  { name: 'زقزقة', every: 2200, play: (a, t) => {
      for (let i = 0; i < 6; i++) {
        const o = a.createOscillator(), g = a.createGain(), s = t + i * .16 + (i > 2 ? .4 : 0);
        o.frequency.setValueAtTime(2600, s); o.frequency.exponentialRampToValueAtTime(4200, s + .07);
        g.gain.setValueAtTime(.0001, s); g.gain.exponentialRampToValueAtTime(.15, s + .01); g.gain.exponentialRampToValueAtTime(.0001, s + .1);
        o.connect(g).connect(a.destination); o.start(s); o.stop(s + .12);
      }
    } }
  };

  /* ---------- قائمة الأذان (adhan/list.json) ---------- */
  let LIST = null;
  async function loadList() {
    if (LIST) return LIST;
    try {
      const r = await fetch('adhan/list.json', { cache: 'no-cache' });
      LIST = await r.json();
      try { (await caches.open(CACHE)).put('adhan/list.json', new Response(JSON.stringify(LIST), { headers: { 'Content-Type': 'application/json' } })); } catch (e) {}
    } catch (e) {
      try { const c = await caches.match('adhan/list.json'); LIST = c ? await c.json() : { groups: [] }; } catch (e2) { LIST = { groups: [] }; }
    }
    return LIST;
  }
  const findAdhan = id => { for (const g of (LIST && LIST.groups) || []) for (const it of g.items || []) if (it.id === id) return it; return null; };
  const adhanUrl = it => 'adhan/' + it.file;

  async function isCached(it) { try { return !!(await caches.match(adhanUrl(it))); } catch (e) { return false; } }
  async function cacheAdhan(it) {
    try { const c = await caches.open(CACHE); if (!(await c.match(adhanUrl(it)))) await c.add(adhanUrl(it)); return true; } catch (e) { return false; }
  }

  /* ---------- تحميل الصوت كـ AudioBuffer ---------- */
  const decoded = new Map();
  async function bufferFor(id) {
    if (decoded.has(id)) return decoded.get(id);
    const a = ctx(); if (!a) throw new Error('no audio');
    const [kind, key] = id.split(/:(.+)/);
    let ab;
    if (kind === 'adhan') {
      await loadList(); const it = findAdhan(key); if (!it) throw new Error('missing');
      const hit = await caches.match(adhanUrl(it)).catch(() => null);
      ab = await (hit || await fetch(adhanUrl(it))).arrayBuffer();
      cacheAdhan(it);
    } else if (kind === 'user') {
      const rec = await AzkarDB.soundGet(key); if (!rec) throw new Error('missing');
      ab = rec.buf.slice(0);
    } else throw new Error('not a file');
    const buf = await new Promise((ok, no) => a.decodeAudioData(ab, ok, no));
    if (decoded.size > 3) decoded.clear();
    decoded.set(id, buf);
    return buf;
  }

  /* ---------- التشغيل والإيقاف ---------- */
  let cur = null; // { stop() }
  function stop() { if (cur) { try { cur.stop(); } catch (e) {} cur = null; } }

  function playTone(id, loop) {
    const T = TONES[id] || TONES.chime, a = ctx(); if (!a) return;
    T.play(a, a.currentTime);
    let n = 0;
    const iv = loop ? setInterval(() => { T.play(a, a.currentTime); if (++n > 50) clearInterval(iv); }, T.every) : null;
    cur = { stop: () => clearInterval(iv) };
  }

  /** تشغيل الصوت. opts.loop للمنبه (تكرار النغمة)، opts.test للتجربة */
  async function play(id, opts) {
    opts = opts || {};
    stop();
    const [kind, key] = (id || 'tone:chime').split(/:(.+)/);
    if (kind === 'tone') return playTone(key, opts.loop);
    const token = {}; cur = { stop: () => { token.dead = true; } };
    let buf;
    try { buf = await bufferFor(id); }
    catch (e) { if (!token.dead) { cur = null; playTone('chime', opts.loop); if (opts.test) showNetNotice('تعذّر تشغيل هذا الصوت — تحقق من الاتصال', 'offline'); } return; }
    if (token.dead) return;
    const a = ctx(), src = a.createBufferSource(), g = a.createGain();
    src.buffer = buf; src.connect(g).connect(a.destination);
    const t = a.currentTime, short = S.alarm.len === 'short' || opts.test;
    const dur = short ? Math.min(buf.duration, opts.test ? 12 : SHORT_SEC) : buf.duration;
    g.gain.setValueAtTime(1, t);
    if (dur < buf.duration) { g.gain.setValueAtTime(1, t + dur - 1.5); g.gain.linearRampToValueAtTime(.0001, t + dur); }
    src.start(t); src.stop(t + dur + .05);
    let after = null;
    // بعد انتهاء الأذان في المنبه: تنبيه خفيف كل ٨ ثوانٍ حتى يضغط المستخدم «استيقظت»
    src.onended = () => { if (opts.loop && cur && cur.src === src) after = setInterval(() => TONES.chime.play(a, a.currentTime), 8000); };
    cur = { src, stop: () => { try { src.onended = null; src.stop(); } catch (e) {} clearInterval(after); } };
  }

  async function label(id) {
    id = id || S.alarm.sound;
    const [kind, key] = id.split(/:(.+)/);
    if (kind === 'tone') return (TONES[key] || TONES.chime).name;
    if (kind === 'adhan') { await loadList(); const it = findAdhan(key); return it ? it.name : TONES.chime.name; }
    const rec = (await AzkarDB.soundList()).find(r => r.id === key);
    return rec ? rec.name : TONES.chime.name;
  }

  /* ---------- شاشة اختيار الصوت ---------- */
  const P_PLAY = '<path d="M8 5.5v13l10.5-6.5z"/>', P_STOP = '<rect x="7" y="7" width="10" height="10" rx="1.5"/>';
  const P_DEL = '<path d="M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12"/>';
  let testing = null;

  function soundRow(id, name, sub, onDelete) {
    const on = S.alarm.sound === id;
    const row = el('div', 'snd-row' + (on ? ' on' : ''), null);
    const main = el('button', 'snd-main', null, async () => {
      S.alarm.sound = id; save(); stop(); testing = null;
      const [kind, key] = id.split(/:(.+)/);
      if (kind === 'adhan') { const it = findAdhan(key); if (it && !(await cacheAdhan(it))) showNetNotice('سيُحفظ الصوت للعمل بدون إنترنت عند توفر الاتصال', 'offline'); }
      openPicker();
    });
    const tx = el('span', 'r-main', null);
    tx.append(el('span', 'snd-n', name));
    if (sub) tx.append(el('span', 'r-sub', sub));
    main.append(el('span', 'snd-ck', on ? '✓' : ''), tx);
    const tb = el('button', 'snd-play', null, () => {
      if (testing === id) { stop(); testing = null; tb.innerHTML = ic(P_PLAY); return; }
      document.querySelectorAll('.snd-play').forEach(b => { b.innerHTML = ic(P_PLAY); });
      testing = id; tb.innerHTML = ic(P_STOP);
      play(id, { test: true });
      const [kind] = id.split(':');
      setTimeout(() => { if (testing === id) { testing = null; tb.innerHTML = ic(P_PLAY); } }, kind === 'tone' ? 2500 : 12500);
    });
    tb.innerHTML = ic(P_PLAY); tb.setAttribute('aria-label', 'تجربة ' + name);
    row.append(main, tb);
    if (onDelete) { const d = el('button', 'snd-play del', null, onDelete); d.innerHTML = ic(P_DEL); d.setAttribute('aria-label', 'حذف ' + name); row.append(d); }
    return row;
  }

  async function openPicker() {
    ctx();
    await loadList();
    const users = await AzkarDB.soundList().catch(() => []);
    const nodes = [];

    const lens = el('div', 'chips', null);
    [['full', 'الأذان كاملاً'], ['short', 'التكبيرات فقط (٢٥ ث)']].forEach(([k, t]) =>
      lens.append(el('button', 'chip' + (S.alarm.len === k ? ' on' : ''), t, () => { S.alarm.len = k; save(); openPicker(); })));
    nodes.push(lens);

    const sec = t => nodes.push(el('div', 'pt-h snd-h', t));
    for (const g of LIST.groups || []) {
      if (!g.items || !g.items.length) continue;
      sec(g.name);
      for (const it of g.items) {
        const saved = await isCached(it);
        nodes.push(soundRow('adhan:' + it.id, it.name, [it.credit, it.license, saved ? 'محفوظ بدون إنترنت' : ''].filter(Boolean).join(' · ')));
        if (it.verse) nodes.push(el('p', 'snd-verse', it.verse));
      }
    }

    sec('أذان من جهازك');
    users.forEach(u => nodes.push(soundRow('user:' + u.id, u.name, `${N(Math.round(u.size / 1024 / 102.4) / 10)} ميجا · محفوظ على جهازك`, async () => {
      if (!confirm(`حذف «${u.name}»؟`)) return;
      await AzkarDB.soundDel(u.id); decoded.delete('user:' + u.id);
      if (S.alarm.sound === 'user:' + u.id) { S.alarm.sound = 'tone:chime'; save(); }
      openPicker();
    })));
    nodes.push(el('button', 'pt-btn', '+ إضافة أذان من جهازك (MP3)', upload));
    nodes.push(el('p', 'pt-note', 'أضف أذان المؤذن الذي تحبه من ملفاتك. يُحفظ على جهازك فقط ويعمل بدون إنترنت.'));

    /* الأذان والتطبيق مغلق: يختلف حسب نظام الجهاز */
    if (!S.alarm.sound.startsWith('tone:')) {
      const ua = navigator.userAgent, ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1), android = /Android/.test(ua);
      const st = (n, t) => { const r = el('div', 'gd-step', null); r.append(el('span', 'gd-n', N(n))); const x = el('span', 'gd-t', null); x.innerHTML = t; r.append(x); return r; };
      if (!ios) {
        sec('الأذان والتطبيق مغلق (Android)');
        const g = el('div', 'gd-box on', null);
        g.append(
          st(1, 'اضغط <b>تنزيل الصوت كنغمة</b> بالأسفل، فيُحفظ في <b>التنزيلات</b>'),
          st(2, 'نزّل مواعيد الفجر للتقويم من شاشة <b>مواقيت الصلاة</b> إن لم تفعل'),
          st(3, 'في تطبيق <b>التقويم</b>: الإعدادات ← <b>الإشعارات</b> ← <b>الصوت</b> ← اختر الملف من التنزيلات'));
        nodes.push(g, el('button', 'pt-btn pri', 'تنزيل الصوت المختار كنغمة', () => downloadTone(S.alarm.sound)));
        nodes.push(el('p', 'pt-note', 'بعدها يؤذّن تنبيه الفجر حتى والتطبيق مغلق. ويمكنك أيضاً اختيار نفس الملف كنغمة منبه في تطبيق الساعة.'));
      }
      if (ios || !android) {
        sec('الأذان والتطبيق مغلق (iPhone)');
        nodes.push(el('p', 'pt-note', 'iPhone لا يسمح لأي موقع أو تطبيق ويب بتشغيل صوت والتطبيق مغلق. لذلك:'));
        const g = el('div', 'gd-box on', null);
        g.append(
          st(1, '<b>والتطبيق مفتوح:</b> يؤذّن المنبه بالصوت الذي اخترته كاملاً — اترك التطبيق مفتوحاً والشاشة على الشاحن'),
          st(2, '<b>والتطبيق مغلق:</b> يوقظك تنبيه <b>التقويم</b> بنغمة التنبيه العادية — نزّل مواعيد الفجر للتقويم من شاشة مواقيت الصلاة'));
        nodes.push(g);
        const d = el('details', 'snd-more', null);
        d.append(el('summary', null, 'تريد التنبيه بصوت الأذان؟ (يحتاج تطبيق GarageBand)'));
        const g2 = el('div', 'gd-box on', null);
        g2.append(
          st(1, 'اضغط <b>تنزيل نغمة (٣٠ ثانية)</b> بالأسفل، فتُحفظ في تطبيق <b>الملفات</b>'),
          st(2, 'افتح <b>GarageBand</b> ← مشروع جديد ← <b>مسجل الصوت</b> ← عرض المسارات ← أيقونة <b>الحلقة</b> ← <b>الملفات</b>، واسحب الملف إلى المسار'),
          st(3, 'ارجع إلى <b>أغانيّ</b>، اضغط مطولاً على المشروع ← <b>مشاركة</b> ← <b>نغمة رنين</b> ← <b>تصدير</b>'),
          st(4, '<b>الإعدادات</b> ← <b>الأصوات والحساسية</b> ← <b>تنبيهات التقويم</b> ← اختر النغمة'));
        d.append(g2, el('button', 'pt-btn', 'تنزيل نغمة (٣٠ ثانية)', () => exportRingtone(S.alarm.sound)));
        nodes.push(d);
      }
    }

    sec('نغمات');
    Object.keys(TONES).forEach(k => nodes.push(soundRow('tone:' + k, TONES[k].name, '')));

    sheet('صوت منبه الفجر', nodes);
  }

  function upload() {
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'audio/*,.mp3,.m4a,.aac,.wav';
    inp.onchange = async () => {
      const f = inp.files && inp.files[0]; if (!f) return;
      if (f.size > MAX_UPLOAD) { showNetNotice('الملف أكبر من ١٥ ميجابايت', 'offline'); return; }
      try {
        const buf = await f.arrayBuffer();
        await new Promise((ok, no) => ctx().decodeAudioData(buf.slice(0), ok, no)); // تأكد أنه صوت صالح
        const name = (prompt('اسم المؤذن:', f.name.replace(/\.[^.]+$/, '')) || '').trim() || f.name;
        const id = 'u' + Date.now().toString(36);
        await AzkarDB.soundPut({ id, name: name.slice(0, 60), buf, size: f.size, added: Date.now() });
        S.alarm.sound = 'user:' + id; save();
        showNetNotice('تمت إضافة الصوت واختياره للمنبه', 'online');
        openPicker();
      } catch (e) { showNetNotice('تعذّر قراءة الملف الصوتي', 'offline'); }
    };
    inp.click();
  }

  // أغلق التجربة عند إغلاق اللوحة
  $('sheet').addEventListener('transitionend', () => { if (!$('sheet').classList.contains('open') && testing) { stop(); testing = null; } });

  // احفظ الأذان المختار للعمل بدون إنترنت عند فتح التطبيق
  (async () => { if (S.alarm.sound.startsWith('adhan:')) { await loadList(); const it = findAdhan(S.alarm.sound.slice(6)); it && cacheAdhan(it); } })();

  /* تنزيل الصوت المختار كملف (للأندرويد): الملف الأصلي للأذانات المدمجة */
  async function downloadTone(id) {
    try {
      if (!id.startsWith('adhan:')) return exportRingtone(id);
      await loadList(); const it = findAdhan(id.slice(6)); if (!it) return;
      const blob = await (await fetch('adhan/' + it.file)).blob();
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = it.name.replace(/[﴿﴾\\/:*?"<>|]/g, '').trim() + '.mp3';
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60e3);
    } catch (e) { showNetNotice('تعذّر تنزيل الصوت — تحقق من الاتصال', 'offline'); }
  }

  /* تصدير أول ٣٠ ثانية من الأذان كملف WAV (أحادي، ٢٢٠٥٠Hz) لاستخدامه نغمة رنين */
  async function exportRingtone(id) {
    try {
      const buf = await bufferFor(id), SEC = 29.5, RATE = 22050;
      const len = Math.floor(Math.min(buf.duration, SEC) * RATE);
      const off = new OfflineAudioContext(1, len, RATE), src = off.createBufferSource(), g = off.createGain();
      src.buffer = buf; src.connect(g).connect(off.destination);
      const end = len / RATE; g.gain.setValueAtTime(1, Math.max(0, end - 1.5)); g.gain.linearRampToValueAtTime(0, end);
      src.start(0);
      const pcm = (await off.startRendering()).getChannelData(0);
      const out = new DataView(new ArrayBuffer(44 + pcm.length * 2));
      const w = (o, t) => { for (let i = 0; i < t.length; i++) out.setUint8(o + i, t.charCodeAt(i)); };
      w(0, 'RIFF'); out.setUint32(4, 36 + pcm.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
      out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 1, true); out.setUint32(24, RATE, true);
      out.setUint32(28, RATE * 2, true); out.setUint16(32, 2, true); out.setUint16(34, 16, true); w(36, 'data'); out.setUint32(40, pcm.length * 2, true);
      for (let i = 0; i < pcm.length; i++) { const v = Math.max(-1, Math.min(1, pcm[i])); out.setInt16(44 + i * 2, v < 0 ? v * 0x8000 : v * 0x7fff, true); }
      const blob = new Blob([out], { type: 'audio/wav' }), name = 'adhan-ringtone.wav';
      try {
        const f = new File([blob], name, { type: 'audio/wav' });
        if (navigator.canShare && navigator.canShare({ files: [f] }) && /iPhone|iPad|iPod/.test(navigator.userAgent)) { await navigator.share({ files: [f] }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = name; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60e3);
    } catch (e) { showNetNotice('تعذّر تجهيز نغمة الأذان — تحقق من الاتصال', 'offline'); }
  }

  window.AzkarSound = { exportRingtone, play, stop, label, openPicker, startAlarm: () => play(S.alarm.sound, { loop: true }) };
})();

/* إشعارات مواقيت الصلاة وفضل الذكر (Web Push) — تصل حتى والتطبيق مغلق
 * بدون تسجيل: يُحفظ في Supabase رمز اشتراك مجهول + المدينة التقريبية وطريقة الحساب فقط.
 * الإرسال من دالة push-tick كل دقيقة: قبل الأذان بـ ٥ دقائق، وعند الأذان، و«من فضل الذكر» من ١ إلى ٥ مرات يومياً بعد الصلوات. */
(function () {
  'use strict';
  const FN = 'https://txeqopgwittjpjwahwjz.supabase.co/functions/v1/push-subscribe';
  const KEY = 'sb_publishable_WacjivrY_2cyfC2AQJ5mQA_ebrabKQD';
  const VAPID = 'BFnDGaznVEENVcboXypadnm3Nd7G6h6HGIbGjDgsp10ClG3Co9AkvLzFdrnCJve8WZw-hONYJes1YAYdLJFA2I8';
  const P_BELL = '<path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20a2 2 0 0 0 4 0"/>';

  S.push = Object.assign({ on: false, prayer: true, fadl: true, fadlN: 5, sig: '', at: 0, asked: 0 }, S.push || {});
  // ترتيب أوقات التذكير حسب العدد المختار (بعد الصلاة بـ ٢٠ دقيقة)
  const FADL_AT = ['الفجر', 'العصر', 'العشاء', 'الظهر', 'المغرب'], ORD = ['الفجر', 'الظهر', 'العصر', 'المغرب', 'العشاء'];
  const fadlWhen = n => ORD.filter(x => FADL_AT.slice(0, n).includes(x)).join('، ');

  const supported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || ((navigator.platform === 'MacIntel' || /Macintosh/.test(navigator.userAgent)) && navigator.maxTouchPoints > 1);
  const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  const needsHome = () => isIOS && !standalone();
  const b64 = s => { const p = '='.repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(r, c => c.charCodeAt(0)); };

  async function getSub(create) {
    const reg = await navigator.serviceWorker.ready;
    let sub = await reg.pushManager.getSubscription();
    if (!sub && create) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID) });
    return sub;
  }
  const post = body => fetch(FN, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: KEY }, body: JSON.stringify(body) })
    .then(r => { if (!r.ok) throw new Error(r.status); });

  function payload(sub) {
    const j = sub.toJSON();
    return { endpoint: j.endpoint, keys: j.keys, lat: S.loc.lat, lng: S.loc.lng, method: S.pt.method, asr: S.pt.asr, off: S.pt.off,
      tz: Intl.DateTimeFormat().resolvedOptions().timeZone, prefs: { prayer: S.push.prayer, fadl: S.push.fadl, fadl_n: S.push.fadlN } };
  }

  /** إرسال الاشتراك للسيرفر إذا تغيّر شيء (الموقع، طريقة الحساب، التفضيلات) أو مرّ ٣ أيام */
  async function sync(force) {
    if (!S.push.on || !supported() || !S.loc || Notification.permission !== 'granted' || !navigator.onLine) return;
    try {
      const sub = await getSub(true), p = payload(sub), sig = JSON.stringify(p);
      if (!force && sig === S.push.sig && Date.now() - S.push.at < 3 * 864e5) return;
      await post(p); S.push.sig = sig; S.push.at = Date.now(); save();
    } catch (e) {}
  }

  /** شرح حل الإذن المرفوض: على iPhone من الإعدادات، وعلى غيره من إعدادات الموقع في المتصفح */
  const deniedHelp = () => isIOS
    ? (standalone()
      ? 'الإشعارات مقفولة للتطبيق ده. افتح «الإعدادات» في الآيفون ← «الإشعارات» ← «أذكار وسبحة المسلم» ← فعّل «السماح بالإشعارات»، وبعدين ارجع واضغط تفعيل.'
      : 'على iPhone الإشعارات بتشتغل بس من التطبيق المضاف للشاشة الرئيسية، مش من Safari. اضغط زر المشاركة ← «إضافة إلى الشاشة الرئيسية»، وافتح التطبيق من أيقونته، وفعّل الإشعارات من هناك.')
    : 'الإشعارات مرفوضة لهذا الموقع. افتح إعدادات الموقع في المتصفح (رمز القفل جنب العنوان) ← الإشعارات ← سماح، وبعدين اضغط تفعيل.';

  async function enable() {
    if (!S.loc) { showNetNotice('حدّد مدينتك أولاً من شاشة المواقيت', 'offline'); return false; }
    if (needsHome()) { showNetNotice('على iPhone: أضف التطبيق للشاشة الرئيسية أولاً ثم افتحه منها', 'offline', 5000); return false; }
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { showNetNotice(isIOS && !standalone() ? 'على iPhone: أضف التطبيق للشاشة الرئيسية وافتحه منها' : 'لم يتم السماح بالإشعارات — شوف الشرح تحت زر التفعيل', 'offline', 5000); return false; }
      const sub = await getSub(true), p = payload(sub);
      await post(p);
      S.push.on = true; S.push.sig = JSON.stringify(p); S.push.at = Date.now(); save();
      showNetNotice('تم تفعيل الإشعارات ✓', 'online');
      return true;
    } catch (e) {
      showNetNotice(navigator.onLine ? 'تعذّر تفعيل الإشعارات — حاول مرة أخرى' : 'يلزم اتصال بالإنترنت لتفعيل الإشعارات', 'offline');
      return false;
    }
  }

  async function disable() {
    S.push.on = false; S.push.sig = ''; save();
    try { const sub = await getSub(false); if (sub) { await post({ endpoint: sub.endpoint, remove: true }).catch(() => {}); await sub.unsubscribe(); } } catch (e) {}
    showNetNotice('تم إيقاف الإشعارات', 'online');
  }

  /** قسم الإشعارات داخل شاشة المواقيت */
  function nodes(reopen) {
    const out = [el('div', 'pt-h', 'الإشعارات (تصل والتطبيق مغلق)')];
    if (!supported()) { out.push(el('p', 'pt-note', 'هذا المتصفح لا يدعم الإشعارات. جرّب Chrome على أندرويد، أو أضف التطبيق للشاشة الرئيسية على iPhone.')); return out; }
    if (needsHome()) {
      out.push(el('p', 'pt-note warn', 'على iPhone تعمل الإشعارات فقط بعد إضافة التطبيق للشاشة الرئيسية (زر المشاركة ← إضافة إلى الشاشة الرئيسية) ثم فتحه من أيقونته. لو فاتح الموقع من داخل تطبيق تاني (واتساب، تليجرام…) افتحه في Safari الأول. يتطلب iOS 16.4 أو أحدث.'));
      if (window.AzkarShare) out.push(el('button', 'pt-btn pri', 'اعرض خطوات الإضافة للشاشة الرئيسية', () => AzkarShare.openShare()));
      return out;
    }
    const on = S.push.on && Notification.permission === 'granted';
    if (!on && Notification.permission === 'denied') {
      out.push(el('p', 'pt-note warn', deniedHelp()));
      out.push(el('button', 'pt-btn', 'خلّصت — جرّب تاني', async () => { if (await enable()) reopen(); else reopen(); }));
      return out;
    }
    if (!on) {
      out.push(el('button', 'pt-btn pri', 'تفعيل إشعارات الصلاة والأذكار', async () => { if (await enable()) reopen(); }));
      out.push(el('p', 'pt-note', 'ضغطة واحدة وبدون تسجيل: تنبيه قبل الأذان بـ ٥ دقائق وعند الأذان، وتذكير بفضل الذكر بآية أو حديث ٥ مرات يومياً (يمكنك تغيير العدد بعد التفعيل).'));
      return out;
    }
    const tgl = (label, k) => {
      const b = el('button', 'pt-toggle' + (S.push[k] ? ' on' : ''), null, async () => {
        S.push[k] = !S.push[k]; save();
        if (!S.push.prayer && !S.push.fadl) { await disable(); reopen(); return; }
        await sync(true); reopen();
      });
      b.append(el('span', '', label), el('i', '', null));
      return b;
    };
    out.push(tgl('مواقيت الصلاة (قبل الأذان بـ ٥ دقائق وعنده)', 'prayer'), tgl('تذكير بفضل الذكر (آية أو حديث)', 'fadl'));
    if (S.push.fadl) {
      out.push(el('div', 'pt-sub', 'عدد مرات التذكير في اليوم'));
      const ch = el('div', 'chips', null);
      [1, 2, 3, 4, 5].forEach(n => ch.append(el('button', 'chip' + (S.push.fadlN === n ? ' on' : ''), N(n), async () => {
        S.push.fadlN = n; save(); await sync(true); reopen();
      })));
      out.push(ch, el('p', 'pt-note', `يصلك التذكير بعد صلاة: ${fadlWhen(S.push.fadlN)} (بعد الأذان بـ ٢٠ دقيقة).`));
    }
    out.push(el('button', 'pt-btn', 'إيقاف كل الإشعارات', async () => { await disable(); reopen(); }));
    return out;
  }

  /* اقتراح التفعيل مرة واحدة بعد تحديد المدينة — ضغطة واحدة فقط */
  function offer() {
    if (S.push.on || S.push.asked || !S.loc || !supported() || needsHome() || Notification.permission === 'denied') return;
    S.push.asked = Date.now(); save();
    const box = el('div', 'push-offer', null);
    const icn = el('span', 'push-ic', null); icn.innerHTML = ic(P_BELL);
    const txt = el('div', 'push-tx', null);
    txt.append(el('b', '', 'إشعارات مواقيت الصلاة'), el('span', '', 'تنبيه قبل الأذان وعنده، وتذكير بفضل الذكر'));
    const yes = el('button', 'pt-btn pri', 'تفعيل', async () => { box.remove(); await enable(); });
    const no = el('button', 'push-x', '×', () => box.remove()); no.setAttribute('aria-label', 'لاحقاً');
    box.append(icn, txt, yes, no);
    document.body.append(box);
  }

  /* فتح التبويب المطلوب من رابط الإشعار (#morning / #evening / #salah / #prayer) */
  function openHash(h) {
    const k = (h || '').replace('#', '');
    if (k === 'prayer') { window.AzkarPT && AzkarPT.openPrayer(); return; }
    if (k === 'progress') { window.AzkarProgress && AzkarProgress.openProgress(0); return; }
    if (k === 'share') { window.AzkarShare && AzkarShare.openShare(); return; }
    if (k === 'feedback') { window.AzkarFeedback && AzkarFeedback.open(); return; }
    if (D[k]) { S.cat = k; save(); render(); }
  }
  window.addEventListener('hashchange', () => openHash(location.hash));
  if (navigator.serviceWorker) navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'open') openHash(e.data.hash); });
  if (location.hash && D[location.hash.slice(1)]) openHash(location.hash);

  // لو ألغى المستخدم الإذن من إعدادات الجهاز نعتبر الإشعارات متوقفة
  if (S.push.on && supported() && Notification.permission === 'denied') { S.push.on = false; save(); }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') sync(); });
  setTimeout(() => { sync(); offer(); }, 2500);

  window.AzkarPush = { nodes, sync, enable, disable };
})();

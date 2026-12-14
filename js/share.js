/* مشاركة الموقع + شرح إضافته للشاشة الرئيسية (iPhone / Android) */
(function () {
  'use strict';
  const ua = navigator.userAgent || '';
  const isIOS = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/.test(ua);
  const inApp = /FBAN|FBAV|Instagram|Line\/|WhatsApp|Snapchat|Twitter|TikTok/i.test(ua); // متصفحات داخل التطبيقات
  const standalone = () => navigator.standalone === true || matchMedia('(display-mode: standalone)').matches;
  const URL_ = location.origin + location.pathname.replace(/index\.html$/, '');
  const TITLE = 'أذكار وسبحة المسلم';
  const TEXT = 'أذكار الصباح والمساء، السبحة الإلكترونية، ومواقيت الصلاة مع منبه الفجر — يعمل بدون إنترنت';

  const P_SHARE = '<path d="M12 3v12M8 7l4-4 4 4"/><path d="M7 10H6a2 2 0 0 0-2 2v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7a2 2 0 0 0-2-2h-1"/>';
  const P_ADD = '<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8.5v7M8.5 12h7"/>';
  const P_DOTS = '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>';
  const P_VDOTS = '<circle cx="12" cy="6" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="12" cy="18" r="1.3"/>';

  async function share() {
    try {
      if (navigator.share) { await navigator.share({ title: TITLE, text: TEXT, url: URL_ }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(URL_); showNetNotice('تم نسخ رابط الموقع', 'online'); }
    catch (e) { prompt('انسخ الرابط:', URL_); }
  }

  // خطوة مرقمة مع أيقونة توضيحية تشبه زر النظام
  function step(n, html, iconPath) {
    const r = el('div', 'gd-step', null);
    r.append(el('span', 'gd-n', N(n)));
    const t = el('span', 'gd-t', null); t.innerHTML = html;
    if (iconPath) { const i = el('span', 'gd-ic', null); i.innerHTML = ic(iconPath); t.append(i); }
    r.append(t);
    return r;
  }

  function openShare() {
    const nodes = [];
    nodes.push(el('button', 'pt-btn pri', 'مشاركة الموقع مع من تحب', share));
    // أزرار مشاركة مباشرة
    const e = encodeURIComponent, row = el('div', 'gd-shr', null);
    [['واتساب', 'https://wa.me/?text=' + e(TITLE + ' — ' + TEXT + '\n' + URL_)],
     ['تيليجرام', 'https://t.me/share/url?url=' + e(URL_) + '&text=' + e(TITLE + ' — ' + TEXT)],
     ['فيسبوك', 'https://www.facebook.com/sharer/sharer.php?u=' + e(URL_)]].forEach(([n, h]) => {
      const a = el('a', 'pt-btn', n); a.href = h; a.target = '_blank'; a.rel = 'noopener'; row.append(a);
    });
    const cpy = el('button', 'pt-btn', 'نسخ الرابط', async () => {
      try { await navigator.clipboard.writeText(URL_); cpy.textContent = 'تم النسخ ✓'; setTimeout(() => cpy.textContent = 'نسخ الرابط', 2000); }
      catch (err) { prompt('انسخ الرابط:', URL_); }
    });
    row.append(cpy); nodes.push(row);
    const cp = el('button', 'pt-btn gd-link', URL_, async () => {
      try { await navigator.clipboard.writeText(URL_); showNetNotice('تم نسخ الرابط', 'online'); } catch (e) {}
    });
    cp.dir = 'ltr'; nodes.push(cp);
    nodes.push(el('p', 'pt-note c', '«الدال على الخير كفاعله»'));

    nodes.push(el('div', 'pt-h', 'أضفه لشاشتك الرئيسية كتطبيق'));
    if (standalone()) {
      nodes.push(el('p', 'pt-note c', 'التطبيق مضاف بالفعل للشاشة الرئيسية ويعمل بدون إنترنت ✓'));
    } else {
      if (inApp) nodes.push(el('p', 'pt-note warn', 'أنت تفتح الموقع من داخل تطبيق آخر (واتساب/فيسبوك…). افتحه أولاً في Safari أو Chrome من قائمة (…) ثم «فتح في المتصفح».'));
      const ios = el('div', 'gd-box' + (isIOS ? ' on' : ''), null);
      ios.append(el('b', 'gd-os', 'على iPhone / iPad'),
        step(1, 'افتح الموقع في <b>Safari</b>'),
        step(2, 'اضغط زر <b>المشاركة</b> أسفل الشاشة', P_SHARE),
        step(3, 'إن لم يظهر الزر اضغط <b>(…)</b> أولاً ثم <b>مشاركة</b>', P_DOTS),
        step(4, 'مرّر للأسفل واختر <b>إضافة إلى الشاشة الرئيسية</b>', P_ADD),
        step(5, 'فعّل <b>فتح كتطبيق ويب</b> إن ظهر، ثم اضغط <b>إضافة</b>'));
      const and = el('div', 'gd-box' + (isAndroid ? ' on' : ''), null);
      and.append(el('b', 'gd-os', 'على Android'),
        step(1, 'افتح الموقع في <b>Chrome</b>'),
        step(2, 'اضغط القائمة <b>⋮</b> أعلى الشاشة', P_VDOTS),
        step(3, 'اختر <b>تثبيت التطبيق</b> أو <b>إضافة إلى الشاشة الرئيسية</b>', P_ADD));
      // نعرض نظام المستخدم أولاً
      if (isAndroid) nodes.push(and, ios); else nodes.push(ios, and);
      nodes.push(el('p', 'pt-note', 'بعد الإضافة يفتح التطبيق بملء الشاشة بأيقونته الخاصة، ويعمل بدون إنترنت، ويحفظ سجل أذكارك ومنبه الفجر.'));
    }
    sheet('مشاركة وتثبيت', nodes);
  }

  $('shrBtn').innerHTML = ic(P_SHARE);
  $('shrBtn').onclick = openShare;

  // على iPhone لا يوجد زر تثبيت تلقائي: نُظهر زر التثبيت ليفتح الشرح مباشرة
  if (isIOS && !standalone()) {
    const b = $('pwaBtn');
    b.style.display = 'inline-grid'; b.innerHTML = ic(P_ADD); b.title = 'أضفه للشاشة الرئيسية';
    b.onclick = openShare;
    if (!S.iosHint) { S.iosHint = 1; save(); setTimeout(() => showNetNotice('أضف التطبيق لشاشتك الرئيسية من زر ⊕ بالأعلى', 'online', 5000), 2500); }
  }

  window.AzkarShare = { openShare, share };
  if (location.hash === '#share') openShare();
})();

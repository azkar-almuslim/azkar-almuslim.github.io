/* زر الإعدادات (الترس) أعلى الشاشة: كل إعدادات التطبيق في مكان واحد */
(function () {
  'use strict';
  const P_GEAR = '<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.65 1.65 0 0 0 4.68 15a1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06A1.65 1.65 0 0 0 9 4.68a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.65 1.65 0 0 0 19.4 9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>';
  const STYLES = { digital: 'الرقمية الذكية', classic: 'الزمرد الملكية', wood: 'العود والكهرمان' };

  // صف ينقل لشاشة فرعية
  const nav = (title, sub, fn) => {
    const b = el('button', 'pt-toggle snd-pick', null, fn);
    b.append(el('span', '', title), el('b', '', (sub ? sub + ' ' : '') + '‹')); return b;
  };
  // مفتاح تشغيل/إيقاف
  const toggle = (label, on, fn) => { const b = el('button', 'pt-toggle' + (on ? ' on' : ''), null, fn); b.append(el('span', '', label), el('i', '', null)); return b; };
  const isDark = () => (document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light')) === 'dark';

  function openSettings() {
    const n = [];
    // الإشعارات
    if (window.AzkarPush) n.push(...AzkarPush.nodes(openSettings));

    // مواقيت الصلاة
    n.push(el('div', 'pt-h', 'مواقيت الصلاة'));
    n.push(nav('الموقع وطريقة الحساب ومنبه الفجر', S.loc ? S.loc.name : 'لم تُحدَّد المدينة بعد', () => window.AzkarPT && AzkarPT.openPrayer()));

    // الصوت
    n.push(el('div', 'pt-h', 'الصوت'));
    n.push(toggle('صوت النقر على السبحة', S.snd !== 'off', () => { S.snd = S.snd === 'off' ? 'water' : 'off'; save(); icons(); if (S.snd !== 'off') click(); openSettings(); }));
    if (window.AzkarSound) n.push(nav('صوت منبه الفجر', null, () => AzkarSound.openPicker()));

    // المظهر
    n.push(el('div', 'pt-h', 'المظهر'));
    n.push(toggle('الوضع الليلي', isDark(), () => { $('thm').onclick(); openSettings(); }));
    n.push(nav('تصميم السبحة', STYLES[S.style], () => $('sty').onclick()));

    // السجل والبيانات
    n.push(el('div', 'pt-h', 'السجل والبيانات'));
    if (window.AzkarProgress) n.push(nav('سجل الإنجاز والنسخة الاحتياطية', 'تصدير واستيراد سجلّك', () => AzkarProgress.openProgress(0)));

    // عن التطبيق
    n.push(el('div', 'pt-h', 'التطبيق'));
    if (window.AzkarShare) n.push(nav('مشاركة التطبيق وإضافته للشاشة الرئيسية', null, () => AzkarShare.openShare()));
    if (window.AzkarFeedback) n.push(nav('اقتراح أو شكوى', null, () => AzkarFeedback.open()));

    sheet('الإعدادات', n);
  }

  // زر الترس في أعلى الشاشة، وأزرار الإعدادات القديمة (التصميم/الصوت/المظهر) صارت داخله
  const b = document.createElement('button');
  b.className = 'ic'; b.id = 'setBtn'; b.setAttribute('aria-label', 'الإعدادات'); b.title = 'الإعدادات';
  b.innerHTML = ic(P_GEAR); b.onclick = openSettings;
  document.querySelector('.header-actions').append(b);
  ['sty', 'snd', 'thm'].forEach(id => { $(id).style.display = 'none'; });

  window.AzkarSettings = { open: openSettings };
})();

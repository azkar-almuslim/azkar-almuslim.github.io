/* اقتراح أو شكوى — تُحفظ في جدول feedback على Supabase (إرسال فقط، والقراءة لصاحب التطبيق من لوحة Supabase) */
(function () {
  'use strict';
  const API = 'https://txeqopgwittjpjwahwjz.supabase.co/rest/v1/feedback';
  const KEY = 'sb_publishable_WacjivrY_2cyfC2AQJ5mQA_ebrabKQD'; // مفتاح عام مخصص للمتصفح
  const P_FB = '<path d="M5 5h14a1.5 1.5 0 0 1 1.5 1.5v8.5a1.5 1.5 0 0 1-1.5 1.5H10l-4.5 3.5V16.5H5A1.5 1.5 0 0 1 3.5 15V6.5A1.5 1.5 0 0 1 5 5z"/><path d="M8 9.5h8M8 12.5h5"/>';
  const WAIT = 60e3; // دقيقة بين كل رسالتين

  const input = (ph, type, max) => { const i = document.createElement('input'); i.className = 'fb-in'; i.placeholder = ph; i.type = type || 'text'; i.maxLength = max; return i; };

  function openFeedback() {
    let kind = 'suggestion';
    const nodes = [el('p', 'pt-note c', 'رأيك يهمنا — اكتب لنا اقتراحك أو ملاحظتك')];
    const seg = el('div', 'fb-seg', null);
    const s1 = el('button', 'on', '💡 اقتراح'), s2 = el('button', '', '⚠️ شكوى');
    s1.onclick = () => { kind = 'suggestion'; s1.className = 'on'; s2.className = ''; };
    s2.onclick = () => { kind = 'complaint'; s2.className = 'on'; s1.className = ''; };
    seg.append(s1, s2);

    const nm = input('الاسم', 'text', 80), em = input('البريد الإلكتروني', 'email', 120); em.dir = 'ltr'; em.autocomplete = 'email'; nm.autocomplete = 'name';
    const msg = document.createElement('textarea'); msg.className = 'fb-in'; msg.placeholder = 'اكتب رسالتك هنا…'; msg.maxLength = 2000;
    const trap = input('', 'text', 50); trap.className = 'fb-trap'; trap.tabIndex = -1; trap.autocomplete = 'off'; trap.setAttribute('aria-hidden', 'true'); // فخ للبرامج المزعجة
    const err = el('p', 'fb-err', '');
    const send = el('button', 'pt-btn pri', 'إرسال', async () => {
      const v = { name: nm.value.trim(), email: em.value.trim(), message: msg.value.trim() };
      const bad = !v.name ? 'اكتب اسمك' : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email) ? 'اكتب بريداً إلكترونياً صحيحاً' : v.message.length < 3 ? 'اكتب رسالتك' : '';
      if (bad) { err.textContent = bad; return; }
      if (trap.value) return done();
      if (Date.now() - (S.fbAt || 0) < WAIT) { err.textContent = 'انتظر دقيقة قبل إرسال رسالة أخرى'; return; }
      if (!navigator.onLine) { err.textContent = 'لا يوجد اتصال بالإنترنت — حاول لاحقاً'; return; }
      send.disabled = true; send.textContent = 'جارٍ الإرسال…'; err.textContent = '';
      try {
        const r = await fetch(API, { method: 'POST', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json', Prefer: 'return=minimal' }, body: JSON.stringify(Object.assign({ kind }, v)) });
        if (!r.ok) throw new Error(r.status);
        S.fbAt = Date.now(); save(); done();
      } catch (e) {
        send.disabled = false; send.textContent = 'إرسال'; err.textContent = 'تعذّر الإرسال — حاول مرة أخرى';
      }
    });
    nodes.push(seg, nm, em, msg, trap, err, send, el('p', 'fb-note', '🔒 بياناتك تُستخدم للرد عليك فقط ولا تُنشر'));
    sheet('اقتراح أو شكوى', nodes);
  }

  function done() {
    sheet('اقتراح أو شكوى', [el('div', 'fb-ok', '✓'), el('p', 'pt-note c', 'جزاك الله خيراً، وصلتنا رسالتك وسنقرؤها باهتمام.')]);
  }

  const b = document.createElement('button');
  b.className = 'ic'; b.id = 'fbBtn'; b.setAttribute('aria-label', 'اقتراح أو شكوى'); b.title = 'اقتراح أو شكوى';
  b.innerHTML = ic(P_FB); b.onclick = openFeedback;
  $('shrBtn').before(b);

  window.AzkarFeedback = { open: openFeedback };
  if (location.hash === '#feedback') openFeedback();
})();

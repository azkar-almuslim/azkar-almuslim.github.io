/* عداد «ذاكر لله نشط الآن» — Supabase Realtime Presence
   لا يُخزَّن أي شيء عن الزائر: يُعدّ فقط عدد الصفحات المفتوحة الآن. */
(function () {
  'use strict';
  const SB_URL = 'https://txeqopgwittjpjwahwjz.supabase.co';
  const SB_KEY = 'sb_publishable_WacjivrY_2cyfC2AQJ5mQA_ebrabKQD'; // مفتاح عام مخصص للمتصفح
  const LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.js';

  const box = document.createElement('div');
  box.id = 'liveNow'; box.hidden = true; box.setAttribute('aria-live', 'polite');
  const bar = document.getElementById('ptBar');
  bar.parentNode.insertBefore(box, bar);

  const show = n => {
    box.innerHTML = '<span class="live-dot"></span>' + N(n) + ' ذاكر لله نشط الآن';
    box.hidden = false;
  };

  let ch = null;
  function start() {
    if (ch || !navigator.onLine || !window.supabase) return;
    const sb = window.supabase.createClient(SB_URL, SB_KEY, { auth: { persistSession: false } });
    const me = Math.random().toString(36).slice(2);
    ch = sb.channel('azkar-online', { config: { presence: { key: me } } });
    ch.on('presence', { event: 'sync' }, () => show(Object.keys(ch.presenceState()).length))
      .subscribe(st => { if (st === 'SUBSCRIBED') ch.track({ t: 1 }); });
  }

  function load() {
    if (window.supabase) return start();
    const s = document.createElement('script');
    s.src = LIB; s.async = true; s.onload = start;
    document.head.appendChild(s);
  }

  window.addEventListener('online', load);
  window.addEventListener('offline', () => { box.hidden = true; });
  if (navigator.onLine) setTimeout(load, 1200);
})();

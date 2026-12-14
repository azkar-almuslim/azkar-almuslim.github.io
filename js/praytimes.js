/* حساب مواقيت الصلاة محلياً بالكامل (بدون إنترنت)
 * خوارزمية فلكية قياسية (موقع الشمس + زوايا الفجر والعشاء) */
(function (root) {
  'use strict';

  // طرق الحساب: fajr/isha بالدرجات، أو ishaMin بالدقائق بعد المغرب
  const METHODS = {
    makkah:  { name: 'أم القرى (مكة المكرمة)',          fajr: 18.5, ishaMin: 90, ramadanIshaMin: 120 },
    egypt:   { name: 'الهيئة المصرية العامة للمساحة',   fajr: 19.5, isha: 17.5 },
    mwl:     { name: 'رابطة العالم الإسلامي',           fajr: 18,   isha: 17 },
    karachi: { name: 'جامعة العلوم الإسلامية بكراتشي',  fajr: 18,   isha: 18 },
    dubai:   { name: 'دبي (الإمارات)',                  fajr: 18.2, isha: 18.2 },
    kuwait:  { name: 'الكويت',                          fajr: 18,   isha: 17.5 },
    qatar:   { name: 'قطر',                             fajr: 18,   ishaMin: 90 },
    isna:    { name: 'أمريكا الشمالية (ISNA)',          fajr: 15,   isha: 15 }
  };

  const ORDER = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];
  const NAMES = { fajr: 'الفجر', sunrise: 'الشروق', dhuhr: 'الظهر', asr: 'العصر', maghrib: 'المغرب', isha: 'العشاء' };

  const rad = d => d * Math.PI / 180, deg = r => r * 180 / Math.PI;
  const sin = d => Math.sin(rad(d)), cos = d => Math.cos(rad(d)), tan = d => Math.tan(rad(d));
  const asin = x => deg(Math.asin(x)), acos = x => deg(Math.acos(x)), atan2 = (y, x) => deg(Math.atan2(y, x));
  const acot = x => deg(Math.atan(1 / x));
  const fix = (a, b) => { a = a - b * Math.floor(a / b); return a < 0 ? a + b : a; };
  const fixHour = h => fix(h, 24);

  function julian(y, m, d) {
    if (m <= 2) { y -= 1; m += 12; }
    const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4);
    return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5;
  }

  function sunPosition(jd) {
    const D = jd - 2451545.0;
    const g = fix(357.529 + 0.98560028 * D, 360);
    const q = fix(280.459 + 0.98564736 * D, 360);
    const L = fix(q + 1.915 * sin(g) + 0.020 * sin(2 * g), 360);
    const e = 23.439 - 0.00000036 * D;
    const RA = atan2(cos(e) * sin(L), cos(L)) / 15;
    return { decl: asin(sin(e) * sin(L)), eqt: q / 15 - fixHour(RA) };
  }

  /** يرجع كائن فيه Date لكل وقت.  opts: {lat,lng,method,asr:1|2,offsets:{fajr:0,...}} */
  function compute(date, opts) {
    const lat = +opts.lat, lng = +opts.lng;
    const m = METHODS[opts.method] || METHODS.makkah;
    const asrFactor = opts.asr === 2 ? 2 : 1;
    const y = date.getFullYear(), mo = date.getMonth() + 1, d = date.getDate();
    const jDate = julian(y, mo, d) - lng / (15 * 24);

    const midDay = t => fixHour(12 - sunPosition(jDate + t).eqt);
    const angleTime = (angle, t, ccw) => {
      const decl = sunPosition(jDate + t).decl, noon = midDay(t);
      const T = acos((-sin(angle) - sin(decl) * sin(lat)) / (cos(decl) * cos(lat))) / 15;
      return noon + (ccw ? -T : T);
    };
    const asrTime = (factor, t) => {
      const decl = sunPosition(jDate + t).decl;
      return angleTime(-acot(factor + tan(Math.abs(lat - decl))), t);
    };

    // تقدير أولي ثم تكرار واحد للدقة
    let h = { fajr: 5, sunrise: 6, dhuhr: 12, asr: 13, maghrib: 18, isha: 18 };
    for (let k = 0; k < 2; k++) {
      const p = {}; for (const key in h) p[key] = h[key] / 24;
      h = {
        fajr: angleTime(m.fajr, p.fajr, true),
        sunrise: angleTime(0.833, p.sunrise, true),
        dhuhr: midDay(p.dhuhr),
        asr: asrTime(asrFactor, p.asr),
        maghrib: angleTime(0.833, p.maghrib),
        isha: m.isha != null ? angleTime(m.isha, p.isha) : 0
      };
    }

    // العشاء بالدقائق (أم القرى: ١٢٠ دقيقة في رمضان)
    if (m.ishaMin != null) {
      const ram = m.ramadanIshaMin && isRamadan(date);
      h.isha = h.maghrib + (ram ? m.ramadanIshaMin : m.ishaMin) / 60;
    }

    // خطوط العرض العالية: إن تعذّر حساب الفجر/العشاء نستخدم نسبة من الليل
    const night = 24 - (h.maghrib - h.sunrise);
    if (!isFinite(h.fajr) || (h.sunrise - h.fajr) > night * m.fajr / 60)
      h.fajr = h.sunrise - night * m.fajr / 60;
    if (m.isha != null && (!isFinite(h.isha) || (h.isha - h.maghrib) > night * m.isha / 60))
      h.isha = h.maghrib + night * m.isha / 60;

    // تحويل من التوقيت الشمسي المحلي إلى UTC ثم إلى Date
    const base = Date.UTC(y, mo - 1, d);
    const off = opts.offsets || {};
    const out = {};
    ORDER.forEach(k => {
      const utcH = h[k] - lng / 15;
      out[k] = new Date(Math.round((base + utcH * 3600e3 + (+off[k] || 0) * 60e3) / 60e3) * 60e3);
    });
    return out;
  }

  function hijriParts(date) {
    try {
      const f = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'numeric', year: 'numeric' });
      const o = {}; f.formatToParts(date).forEach(p => { o[p.type] = p.value; });
      return { d: parseInt(o.day, 10), m: parseInt(o.month, 10), y: parseInt(o.year, 10) };
    } catch (e) { return null; }
  }
  function isRamadan(date) { const h = hijriParts(date); return !!h && h.m === 9; }
  function hijriString(date) {
    try {
      return new Intl.DateTimeFormat('ar-SA-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(date);
    } catch (e) { return ''; }
  }

  const api = { METHODS, ORDER, NAMES, compute, isRamadan, hijriString, hijriParts };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PrayTimes = api;
})(typeof window !== 'undefined' ? window : this);

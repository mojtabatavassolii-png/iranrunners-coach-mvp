/*
 * گام (MVP)
 * موتور قوانین ساخت برنامه. همه‌ی منطق قوانین ثابت است (if/else و جدول تصمیم)،
 * بدون هیچ اتصال به API یا سرویس خارجی.
 *
 * قوانین اصلی:
 *  - سطح (۱ تا ۱۰) از روی حجم فعلی، سابقه، رکورد (VDOT دنیلز) و تجربه‌ی تمرین ساختاریافته محاسبه می‌شه.
 *  - سطح نوع و پیچیدگی تمرین رو تعیین می‌کنه؛ حجم هفته‌ی اول = حجم فعلی کاربر.
 *  - قانون ۱۰٪: از هفته‌ی دوم، حجم هر هفته حداکثر ۱۰٪ بیشتر از آخرین هفته‌ی کامل.
 *    هر هفته‌ی چهارم «هفته‌ی ریکاوری» با ۸۰٪ حجم است.
 *  - نسبت ۸۰/۲۰ (سطح ۳ به بالا): بخش پرشدت حداکثر ۲۰٪ حجم هفته.
 *  - هیچ دو روز سختی (تمپو، اینتروال، تکرار، فارتلک، لانگ‌ران، مسابقه) پشت‌سرهم نیست.
 *  - تیپر: ۱ هفته قبل از ۵ و ۱۰ کیلومتر، ۲ هفته قبل از نیمه‌ماراتن و ماراتن.
 */
(function (root) {
  'use strict';

  // همه‌ی متن‌ها از دیکشنری ترجمه (js/i18n/*.js)
  var I18N = typeof module !== 'undefined' && module.exports ? require('./i18n.js') : root.CoachI18n;
  var T = I18N.t;
  // شیئی که مقدار هر کلیدش هنگام خوندن از زبان فعلی ترجمه می‌شه
  function i18nMap(keys, prefix, sub) {
    var o = {};
    keys.forEach(function (k) {
      Object.defineProperty(o, k, { enumerable: true, get: function () { return T(prefix + '.' + k + (sub ? '.' + sub : '')); } });
    });
    return o;
  }

  // ---------- تاریخ (همه‌چیز با تاریخ محلی، بدون UTC) ----------
  // روز شروع هفته قابل تنظیمه (روز هفته‌ی JS: ۶=شنبه پیش‌فرض، ۱=دوشنبه، ۰=یکشنبه).
  // ایندکس روز داخل هفته نسبت به همین شروع حساب می‌شه؛ آخرین روز هفته = روز لانگ‌ران.
  // روزهای آزاد کاربر (profile.days) همیشه با مبنای شنبه ذخیره می‌شن (۰=شنبه ... ۶=جمعه).
  var WEEK_START = 6;
  function setWeekStart(js) { if (js >= 0 && js <= 6) WEEK_START = js; }
  function getWeekStart() { return WEEK_START; }
  function satToRel(satIdx) { return ((satIdx + 6) % 7 - WEEK_START + 7) % 7; }
  function relToSat(rel) { return ((rel + WEEK_START) % 7 + 1) % 7; }
  function weekOrder() { var o = []; for (var r = 0; r < 7; r++) o.push(relToSat(r)); return o; }
  function dayNames() { return T('days'); }

  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function parseDate(s) {
    var p = String(s).split('-').map(Number);
    return new Date(p[0], p[1] - 1, p[2]);
  }
  function addDays(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n); }
  function persianDayIndex(d) { return (d.getDay() - WEEK_START + 7) % 7; }
  function weekStart(d) { return addDays(d, -persianDayIndex(d)); }
  function daysBetween(a, b) { return Math.round((b - a) / 86400000); }

  // ---------- ابزار ----------
  function round05(x) { return Math.round(x * 2) / 2; }
  function floor05(x) { return Math.floor(x * 2 + 1e-9) / 2; }
  function clamp(x, lo, hi) { return Math.max(lo, Math.min(hi, x)); }
  function hms(h, m) { return (h * 60 + m) * 60; }

  // زمان → ثانیه. قالب‌های قابل قبول (برای کیبورد عددی موبایل که «:» نداره):
  //  «9:40»، «1:25:30»، «9.40»، «9 40»، فقط رقم: «940» / «1940» (دقیقه‌ثانیه)، «12530» / «012530» (ساعت‌دقیقه‌ثانیه)
  //  رقم‌های فارسی (۰-۹) و عربی (٠-٩) هم پذیرفته می‌شن.
  function parseTime(str) {
    if (str == null) return null;
    var s = String(str)
      .replace(/[۰-۹]/g, function (c) { return '۰۱۲۳۴۵۶۷۸۹'.indexOf(c); })
      .replace(/[٠-٩]/g, function (c) { return '٠١٢٣٤٥٦٧٨٩'.indexOf(c); })
      .trim()
      .replace(/[\s.,٫٬،'"’\/\-]+/g, ':')
      .replace(/^:+|:+$/g, '');
    var p;
    if (/^\d+$/.test(s)) {
      if (s.length < 3 || s.length > 6) return null;
      p = s.length <= 4 ? [s.slice(0, -2), s.slice(-2)] : [s.slice(0, -4), s.slice(-4, -2), s.slice(-2)];
    } else if (/^\d{1,3}(:\d{1,2}){1,2}$/.test(s)) {
      p = s.split(':');
    } else return null;
    p = p.map(Number);
    if (p[p.length - 1] >= 60 || (p.length === 3 && p[1] >= 60)) return null;
    var sec = p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p[0] * 60 + p[1];
    return sec > 0 ? sec : null;
  }
  // نمایش خوانا برای تأیید ورودی: «۹ دقیقه و ۴۰ ثانیه»
  function describeDuration(sec) {
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), x = Math.round(sec % 60);
    var parts = [];
    if (h) parts.push(T('dur.h', { n: h }));
    if (m) parts.push(T('dur.m', { n: m }));
    if (x) parts.push(T('dur.s', { n: x }));
    return parts.join(T('dur.join'));
  }
  function formatDuration(sec) {
    sec = Math.round(sec);
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    return (h ? h + ':' + pad(m) : m) + ':' + pad(s);
  }

  // ---------- VDOT (فرمول Daniels–Gilbert، مبنای جدول‌های جک دنیلز) ----------
  function vo2AtVelocity(v) { return -4.60 + 0.182258 * v + 0.000104 * v * v; } // v: متر بر دقیقه
  function velocityAtVo2(vo2) {
    var a = 0.000104, b = 0.182258, c = -4.60 - vo2;
    return (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  }
  function vdotFromRace(distKm, timeSec) {
    var t = timeSec / 60, v = distKm * 1000 / t;
    var pct = 0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t);
    return vo2AtVelocity(v) / pct;
  }
  // زمان معادل برای یک فاصله با VDOT مشخص (دوبخشی؛ VDOT با زمان کم می‌شه)
  function raceTimeFromVdot(vdot, distKm) {
    var lo = distKm * 90, hi = distKm * 1200;
    for (var i = 0; i < 60; i++) {
      var mid = (lo + hi) / 2;
      if (vdotFromRace(distKm, mid) > vdot) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  }
  function paceAtPct(vdot, pct) { return 60000 / velocityAtVo2(vdot * pct); } // ثانیه بر کیلومتر

  // ---------- فرمول Riegel (پیش‌بینی زمان مسابقه) ----------
  function riegel(t1Sec, d1Km, d2Km) {
    return t1Sec * Math.pow(d2Km / d1Km, 1.06);
  }

  // ---------- جدول ده سطح ----------
  //  km: بازه‌ی حجم هفتگی (کیلومتر)، marathon: بازه‌ی رکورد ماراتن مرجع [سریع‌ترین، کندترین] (ثانیه)
  //  tier: گروه پیچیدگی تمرین، sessions: حداکثر جلسه در هفته، longCap: سقف لانگ‌ران، wuKm: گرم/سرد کردن
  //  maxKm: سقف رشد حجم در این سطح
  // سطح ۰: تازه‌وارد کامل (هیچ‌وقت منظم ندویده) — برنامه‌ی جدا: پیاده‌روی قدرتی و دو-پیاده‌ی خیلی تدریجی
  var LEVELS = [
    { n: 0, km: [0, 0], marathon: [hms(6, 0), Infinity], tier: '0', sessions: 3, longCap: 0, wuKm: 0, maxKm: 0 },
    { n: 1, km: [0, 15], marathon: [hms(5, 30), Infinity], tier: 'A', sessions: 3, longCap: 10, wuKm: 0, maxKm: 25 },
    { n: 2, km: [15, 25], marathon: [hms(5, 0), hms(5, 30)], tier: 'A', sessions: 4, longCap: 12, wuKm: 0, maxKm: 35 },
    { n: 3, km: [25, 35], marathon: [hms(4, 30), hms(5, 0)], tier: 'B', sessions: 4, longCap: 16, wuKm: 2, maxKm: 45 },
    { n: 4, km: [35, 50], marathon: [hms(4, 0), hms(4, 30)], tier: 'B', sessions: 5, longCap: 20, wuKm: 2, maxKm: 60 },
    { n: 5, km: [50, 65], marathon: [hms(3, 40), hms(4, 0)], tier: 'C', sessions: 5, longCap: 24, wuKm: 3, maxKm: 75 },
    { n: 6, km: [65, 80], marathon: [hms(3, 20), hms(3, 40)], tier: 'C', sessions: 6, longCap: 28, wuKm: 3, maxKm: 90 },
    { n: 7, km: [80, 100], marathon: [hms(3, 0), hms(3, 20)], tier: 'D', sessions: 6, longCap: 32, wuKm: 4, maxKm: 110 },
    { n: 8, km: [100, 130], marathon: [hms(2, 40), hms(3, 0)], tier: 'D', sessions: 7, longCap: 35, wuKm: 4, maxKm: 140 },
    { n: 9, km: [130, 170], marathon: [hms(2, 20), hms(2, 40)], tier: 'E', sessions: 7, longCap: 38, wuKm: 5, maxKm: 180 },
    { n: 10, km: [170, Infinity], marathon: [0, hms(2, 20)], tier: 'E', sessions: 7, longCap: 40, wuKm: 5, maxKm: 220 }
  ];
  // اسم و توضیح هر سطح از دیکشنری
  LEVELS.forEach(function (L) {
    Object.defineProperty(L, 'name', { enumerable: true, get: function () { return T('levels.' + L.n + '.name'); } });
    Object.defineProperty(L, 'desc', { enumerable: true, get: function () { return T('levels.' + L.n + '.desc'); } });
  });

  var EXPERIENCE = {};
  ['never', 'lt3m', '3to12m', '1to3y', 'gt3y'].forEach(function (k) {
    EXPERIENCE[k] = {};
    Object.defineProperty(EXPERIENCE[k], 'label', { enumerable: true, get: function () { return T('exp.' + k); } });
  });

  var TIER_INFO = i18nMap(['0', 'A', 'B', 'C', 'D', 'E'], 'tier');

  // ---------- دونده‌ی برگشتی (سابقه‌ی منظم + وقفه) ----------
  // سابقه‌ی کل (ماه، از اسلایدر فرم) → دسته‌های قدیمی سابقه، تا بقیه‌ی موتور و پروفایل‌های قدیمی دست نخورن
  var HISTORY_STEPS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24, 36, 48, 60, 72, 84, 96, 108, 120];
  function experienceFromMonths(m) {
    m = Number(m) || 0;
    return m <= 0 ? 'never' : m < 3 ? 'lt3m' : m < 12 ? '3to12m' : m <= 36 ? '1to3y' : 'gt3y';
  }
  // پروفایل‌های قدیمی (فقط دسته‌ی سابقه): نقطه‌ی تقریبی اسلایدر
  var MONTHS_FROM_EXP = { never: 0, lt3m: 2, '3to12m': 6, '1to3y': 24, gt3y: 48 };
  // وقفه (چه مدته منظم نمی‌دوه) → روزِ میانه‌ی هر گزینه
  var GAP_KEYS = ['now', 'lt1m', '1to3m', '3to6m', '6to12m', '1to2y', 'gt2y'];
  var GAP_DAYS = { now: 0, lt1m: 14, '1to3m': 56, '3to6m': 135, '6to12m': 270, '1to2y': 540, gt2y: 900 };
  var XTRAIN_KEYS = ['none', 'some', 'often'];
  // اسلایدر وقفه (روز): الان، ۲ هفته، ۱ ماه، ۶ هفته، ۲، ۳، ۴، ۶ و ۹ ماه، ۱، ۱٫۵، ۲، ۳ و ۴ سال، ۵ سال یا بیشتر
  var GAP_STEPS = [0, 14, 30, 42, 60, 90, 120, 180, 270, 365, 545, 730, 1095, 1460, 1825];
  // پروفایل‌های نسخه‌ی ۱۱۷ (گزینه‌های ثابت وقفه) → نقطه‌ی اسلایدر
  function gapDaysOf(profile) {
    if (profile.gapDays != null && isFinite(profile.gapDays)) return Math.max(0, Number(profile.gapDays));
    return profile.gap && GAP_DAYS[profile.gap] != null ? GAP_DAYS[profile.gap] : 0;
  }
  /*
   * ضریب افت VDOT بعد از وقفه: جدول Daniels' Running Formula (به نقل از VDOT O2، سایت خود دنیلز).
   * ستون اول بدون ورزش دیگه، ستون دوم با ورزش هوازی جایگزین. ردیف‌های ۳۵ و ۴۹ روزِ ستون اول و ۳۵، ۴۲ و ۴۹ روزِ ستون دوم
   * در منبعی که در دسترس بود نبودن یا (۴۲ روز، ۰٫۹۹۴) خارج از روند بودن؛ از ردیف‌های کناری درون‌یابی می‌شن.
   * پشتوانه: Coyle و همکاران ۱۹۸۴ (VO2max در ۲۱ روز ۷٪ کم شد و بعد از ۵۶ روز حدود ۱۶٪ پایین‌تر ثابت موند).
   * بعد از ۷۰ روز جدولی نیست و داده‌ی دونده‌ها برای ماه‌ها و سال‌ها وقفه پیدا نشد: پیس از رکورد قدیمی تعیین نمی‌شه و
   * ضریب ۷۰ روز فقط «حداکثر ممکن» آمادگی امروزه.
   */
  var DETRAIN = [[5, 1, 1], [14, 0.973, 0.986], [21, 0.952, 0.976], [28, 0.931, 0.965], [42, 0.889, 0.944], [56, 0.847, 0.923], [63, 0.826, 0.913], [70, 0.805, 0.902]];
  var DETRAIN_MAX_DAYS = 70;
  // متن وقفه از روز: «۲ هفته»، «۶ ماه»، «۱٫۵ سال»، «۵ سال یا بیشتر»
  function gapText(days) {
    if (days >= 1825) return T('gapText.max');
    if (days < 30) return T('gapText.w', { n: Math.round(days / 7) });
    if (days === 42) return T('gapText.w', { n: 6 });
    if (days < 365) return T('gapText.m', { n: Math.round(days / 30) });
    return T('gapText.y', { n: Math.round(days / 365 * 2) / 2 });
  }
  function detrainFactor(days, cross) {
    var c = cross ? 2 : 1;
    if (days <= DETRAIN[0][0]) return 1;
    if (days >= DETRAIN_MAX_DAYS) return DETRAIN[DETRAIN.length - 1][c];
    for (var i = 1; i < DETRAIN.length; i++) {
      var a = DETRAIN[i - 1], b = DETRAIN[i];
      if (days <= b[0]) return a[c] + (b[c] - a[c]) * (days - a[0]) / (b[0] - a[0]);
    }
    return DETRAIN[DETRAIN.length - 1][c];
  }
  /*
   * برگشت به دویدن (وقفه‌ی یک ماه یا بیشتر از دوره‌ای که منظم می‌دوید). انتخاب‌های طراحی (منبع مستقیم برای برگشتی‌ها نیست):
   *  - امتیاز سطح نسبت به حجم فعلی: زیر ۳ ماه +۲، ۳ تا ۱۲ ماه +۱، بیشتر ۰
   *  - افزایش هفتگی: زیر ۳ ماه ۱۵٪ (Nielsen 2014: در تازه‌کارها بیش از ۳۰٪ در دو هفته با آسیب‌های مسافتی همراه بود)،
   *    ۳ تا ۱۲ ماه ۱۲٪، بیشتر ۱۰٪. تاندون به بار زیاد و زمان طولانی برای سازگاری نیاز داره؛ مداخله‌ی مؤثر بیش از ۱۲ هفته توصیه شده
   *    (Bohm 2015، Sports Med Open 1:7، فراتحلیل؛ مقایسه‌ی مستقیم با قلب در منابع نیست)، پس رکورد خوب قدیمی عجله نمیاره.
   *  - سقف حجم: درصدی از کف حجم سطح قدیمی (۸۰، ۶۰، ۵۰ و ۴۰٪ برای زیر ۳ ماه، تا ۱۲ ماه، تا ۲ سال، بیشتر)
   *  - وقفه‌ی ۳ ماه و بیشتر: ۴ هفته‌ی اول بدون جلسه‌ی سخت؛ در سطح ۱ چند پله‌ی اول دو-پیاده حذف می‌شه
   *  - پله‌ی VDOT هر ۳ هفته تا ۹۵٪ رکورد قدیمی
   */
  function returnInfo(profile) {
    if (!profile || profile.experience === 'never' || isWalk(profile)) return null;
    var days = gapDaysOf(profile);
    if (!(days > 0)) return null;
    var cross = profile.xtrain === 'some' || profile.xtrain === 'often';
    var out = { gap: profile.gap || null, days: days, cross: cross, known: days <= DETRAIN_MAX_DAYS, factor: detrainFactor(days, cross),
      bonus: days < 90 ? 2 : days <= 365 ? 1 : 0,
      rate: days < 90 ? 1.15 : days <= 365 ? 1.12 : 1.10,
      // بیش از ۵ سال: داده‌ای نیست؛ سقف محافظه‌کارانه‌تر
      frac: days < 90 ? 0.8 : days <= 365 ? 0.6 : days <= 730 ? 0.5 : days < 1825 ? 0.4 : 0.3,
      easyWeeks: days >= 90 ? 4 : 0, rwSkip: 4, capacity: 'none', walkMin: Number(profile.walkMinNow) || 0 };
    var pb = profile.pbOld;
    if (pb && pb.distanceKm >= 1 && pb.timeSec > 0) {
      out.oldVdot = vdotFromRace(pb.distanceKm, pb.timeSec);
      out.oldLevel = levelFromVdot(out.oldVdot);
      out.adjVdot = out.oldVdot * out.factor;
      out.adjLevel = levelFromVdot(out.adjVdot);
      out.adjSec = raceTimeFromVdot(out.adjVdot, pb.distanceKm);
      out.distanceKm = pb.distanceKm;
      // ظرفیت قبلی: رکورد بالاتر از سطح ۲ = پایه‌ی خوب؛ سطح ۲ یا کمتر = مسیر مبتدی عادی (بدون امتیاز وقفه و رشد سریع‌تر)
      out.capacity = out.oldLevel > 2 ? 'good' : 'weak';
      if (out.capacity === 'weak') { out.bonus = 0; out.rate = 1.1; out.rwSkip = 0; }
    }
    // پیشرفت پیس هر ۳ هفته فقط با پایه‌ی خوب و وقفه‌ی کمتر از ۵ سال
    out.fastSteps = out.capacity === 'good' && days < 1825;
    // جمله‌ی ساده‌ی کارت سطح
    out.summary = out.known && out.capacity === 'good' ? 'short' : out.capacity === 'good' ? 'good' : 'basic';
    return out;
  }

  // سابقه‌ی امروز: سابقه‌ی فرم اولیه + ماه‌هایی که از شروع استفاده از اپ گذشته
  function effectiveExperience(profile) {
    var exp = profile.experience || 'gt3y';
    if (exp === 'never') return exp;
    var m = profile.runMonths != null && isFinite(profile.runMonths) ? Number(profile.runMonths) : MONTHS_FROM_EXP[exp];
    var since = profile.createdAt || profile.startDate, d0 = since ? new Date(since) : null;
    if (d0 && !isNaN(d0)) m += Math.max(0, Math.floor(daysBetween(d0, new Date()) / 30.4));
    var e2 = experienceFromMonths(m);
    // هیچ‌وقت کمتر از چیزی که کاربر گفته
    var order = ['never', 'lt3m', '3to12m', '1to3y', 'gt3y'];
    return order.indexOf(e2) > order.indexOf(exp) ? e2 : exp;
  }
  function levelFromKm(km) {
    for (var n = 10; n >= 1; n--) if (km >= LEVELS[n].km[0]) return n;
    return 1;
  }
  function levelFromVdot(vdot) {
    // مرزها = VDOT رکوردهای ماراتن مرجع (کندترین زمان هر سطح)
    for (var n = 10; n >= 2; n--) {
      if (vdot >= vdotFromRace(42.195, LEVELS[n].marathon[1] === Infinity ? hms(5, 30) : LEVELS[n].marathon[1])) return n;
    }
    return 1;
  }

  // سقف سطح بر اساس سابقه (فقط برای سطحی که از روی حجم تخمین زده می‌شه)
  function experienceCap(exp, km) {
    if (exp === 'lt3m') return km >= 15 ? 2 : 1;
    if (exp === '3to12m') return 2;
    if (exp === '1to3y') return 6;
    return 10;
  }

  /*
   * حجم فعلی از دو عدد: حجم هفته‌ی اخیر و میانگین هفتگی ماه اخیر (۴ هفته).
   *  - میانگین وزنی = ۷۰٪ میانگین ماه + ۳۰٪ هفته‌ی اخیر (میانگین ماه پایدارتره)
   *  - افت شدید (هفته‌ی اخیر < ۶۰٪ میانگین و حداقل ۵ کیلومتر کمتر) → دلیلش پرسیده می‌شه:
   *      سفر / دلیل موقتی دیگه: فیتنس سر جاشه → سطح از میانگین ماه، شروع از ۷۵٪ میانگین، برگشت تا میانگین
   *      آسیب / بیماری: سطح از میانگین وزنی، شروع از ۵۰٪ میانگین، برگشت تدریجی تا میانگین
   *      بدون دلیل خاص (کاهش واقعی): سطح از میانگین وزنی، شروع از ۵۰٪ میانگین، سقف رشد عادی
   *  - جهش (هفته‌ی اخیر > ۱۵۰٪ میانگین): سطح و شروع از میانگین وزنی (یه هفته‌ی استثنایی برنامه رو سنگین نکنه)
   * پروفایل‌های قدیمی که فقط currentWeeklyKm دارن مثل قبل رفتار می‌کنن.
   */
  function volumeGap(last, avg) {
    if (avg - last >= 5 && last < avg * 0.6) return 'drop';
    if (last - avg >= 5 && last > avg * 1.5) return 'rise';
    return null;
  }
  function volumeInfo(profile) {
    var cw = Number(profile.currentWeeklyKm) || 0;
    if (profile.lastWeekKm == null || profile.monthAvgKm == null || profile.experience === 'never') {
      return { start: cw, level: cw, weighted: cw, ceiling: null, gap: null, reason: null, last: cw, avg: cw };
    }
    var last = Number(profile.lastWeekKm) || 0, avg = Number(profile.monthAvgKm) || 0;
    var w = floor05(0.7 * avg + 0.3 * last);
    var gap = volumeGap(last, avg);
    var out = { last: last, avg: avg, weighted: w, gap: gap, reason: null, level: w, start: w, ceiling: null };
    if (gap === 'drop') {
      var reason = profile.volumeReason || 'none';
      out.reason = reason;
      if (reason === 'travel' || reason === 'other') {
        out.level = avg; out.start = Math.max(last, floor05(avg * 0.75)); out.ceiling = avg;
      } else {
        out.start = Math.max(last, floor05(avg * 0.5));
        out.ceiling = reason === 'none' ? null : avg;
      }
    }
    return out;
  }
  function volumeNote(v) {
    if (!v.gap) return null;
    var p = { last: v.last, avg: v.avg, w: v.weighted, start: v.start };
    if (v.gap === 'rise') return T('levelNote.rise', p);
    if (v.reason === 'travel' || v.reason === 'other') { p.reason = T('volReason.' + v.reason); return T('levelNote.dropTemp', p); }
    if (v.reason === 'injury' || v.reason === 'illness') { p.reason = T('volReason.' + v.reason); return T('levelNote.dropHealth', p); }
    return T('levelNote.dropReal', p);
  }

  /*
   * تعیین سطح:
   *  ۱) سطح تقریبی از حجم فعلی، محدود به سابقه و تجربه‌ی تمرین ساختاریافته
   *  ۲) اگه رکورد وارد شده: VDOT → سطح. رکورد اولویت داره (فیتنس واقعی)
   *  ۳) اگه رکورد خیلی سریع‌تر از حجم باشه (۲+ سطح فاصله): افزایش حجم با احتیاط
   */
  function assessLevel(profile) {
    if (isWalk(profile)) return assessWalkLevel(profile);
    var vi = volumeInfo(profile);
    var km = vi.level;
    var exp = profile.experience || 'gt3y';
    // «هیچ‌وقت ندویده‌ام»: همیشه سطح ۰، بدون توجه به حجم یا رکورد
    if (exp === 'never') return { level: 0, volLevel: 0, vdot: null, pbLevel: null, cautious: false, notes: [], source: 'never', info: LEVELS[0] };
    var structured = profile.structured !== false;
    var volLevel = levelFromKm(km);
    var capped = Math.min(volLevel, experienceCap(exp, km));
    if (!structured) capped = Math.min(capped, 4);
    var notes = [];
    if (capped < volLevel) {
      notes.push(!structured && volLevel > 4 && experienceCap(exp, km) > 4
        ? T('levelNote.structuredCap', { from: volLevel, to: capped })
        : T('levelNote.expCap', { exp: EXPERIENCE[exp].label, from: volLevel, to: capped }));
    }
    var out = { level: capped, volLevel: volLevel, vdot: null, pbLevel: null, cautious: false, notes: notes, source: 'volume' };
    var ri = returnInfo(profile);
    if (ri) {
      // برگشتی: سطح از وضعیت فعلی + امتیاز وقفه، نه بالاتر از رکورد قدیمیِ تعدیل‌شده
      var lv = Math.min(volLevel + ri.bonus, Math.max(capped, experienceCap(exp, km)));
      if (!structured) lv = Math.min(lv, Math.max(capped, 4));
      if (ri.adjLevel) lv = Math.min(lv, ri.adjLevel);
      out.level = Math.max(1, lv);
      out.source = 'return';
      out.returning = ri;
      out.notes = [T(ri.oldVdot ? (ri.known ? 'levelNote.returnKnown' : 'levelNote.returnBound') : 'levelNote.returnNoPb', {
        gap: gapText(ri.days), old: ri.oldVdot ? formatDuration(Math.round(raceTimeFromVdot(ri.oldVdot, ri.distanceKm))) : '',
        adj: ri.adjSec ? formatDuration(Math.round(ri.adjSec)) : '', d: ri.distanceKm ? T('pbDistShort', { km: ri.distanceKm }) : '',
        rate: Math.round((ri.rate - 1) * 100) })];
      if (ri.easyWeeks) out.notes.push(T('levelNote.returnEasy', { n: ri.easyWeeks }));
      if (ri.capacity === 'weak') out.notes.push(T('levelNote.returnWeak'));
      out.summary = T('levelSummary.' + ri.summary);
      var vn0 = volumeNote(vi);
      if (vn0) out.notes.push(vn0);
      out.volume = vi;
      holdLevel(profile, out);
      out.info = LEVELS[out.level];
      return out;
    }
    var pb = profile.pb;
    if (pb && pb.distanceKm >= 1 && pb.timeSec > 0) {
      var vd = vdotFromRace(pb.distanceKm, pb.timeSec);
      var pbLevel = levelFromVdot(vd);
      out.vdot = vd;
      out.pbLevel = pbLevel;
      out.source = 'pb';
      out.notes = [];
      // سطح (نوع و پیچیدگی جلسه‌ها) با رکورد سریع هم از سقف سابقه بالاتر نمی‌ره؛ پیس‌ها همچنان از خود رکورد میان (ممیزی موتور، F4).
      // سابقه با گذشت زمان از شروع استفاده از اپ بیشتر حساب می‌شه، پس این سقف کم‌کم برداشته می‌شه
      var pbCap = experienceCap(effectiveExperience(profile), km);
      out.level = Math.min(pbLevel, pbCap);
      if (out.level < pbLevel) out.notes.push(T('levelNote.expCap', { exp: EXPERIENCE[effectiveExperience(profile)].label, from: pbLevel, to: out.level }));
      pbLevel = out.level;
      if (pbLevel >= volLevel + 2) {
        out.cautious = true;
        out.notes.push(T('levelNote.cautious'));
      } else if (pbLevel <= volLevel - 2) {
        out.notes.push(T('levelNote.pbLower'));
      }
    }
    var vn = volumeNote(vi);
    if (vn) out.notes.push(vn);
    out.volume = vi;
    holdLevel(profile, out);
    out.info = LEVELS[out.level];
    return out;
  }
  // «ادامه از حجم فعلی» حجم رو کم می‌کنه ولی سطح دونده رو نگه می‌داره (profile.levelHold)؛
  // سطحی که از رکورد میاد (source: pb) خودش مبناست و این حد روش اعمال نمی‌شه
  function holdLevel(profile, out) {
    var h = Number(profile.levelHold) || 0;
    if (h > out.level && out.source !== 'pb') { out.level = Math.min(10, h); out.held = true; }
  }

  // ---------- هدف مسابقه ----------
  var RACE_DISTANCES = { '5': 5, '10': 10, '21': 21.0975, '42': 42.195 };
  var RACE_LABELS = i18nMap(['5', '10', '21', '42'], 'raceLabels');
  var GOAL_TYPES = i18nMap(['none', '5', '10', '21', '42', 'ultra'], 'goalTypes');
  var TERRAIN_LABELS = i18nMap(['technical', 'trail', 'gravel', 'mixed'], 'terrain');
  var RACE_LONG_CAP = { '5': 22, '10': 25, '21': 28, '42': 40, ultra: 45 };

  // شاخص «فنی بودن مسیر» = متر صعود ÷ کیلومتر
  function ultraClass(ratio) { return ratio < 15 ? 'flat' : ratio < 35 ? 'rolling' : ratio < 60 ? 'hilly' : 'mountain'; }
  var ULTRA_CLASS_INFO = {};
  ['flat', 'rolling', 'hilly', 'mountain'].forEach(function (k) {
    ULTRA_CLASS_INFO[k] = i18nMap(['label', 'short', 'emphasis'], 'ultraClass.' + k);
  });

  // هدف کاربر؛ پروفایل‌های قدیمی (race: {has, distance, date}) هم خونده می‌شن
  function goalInfo(profile) {
    var g = profile.goal;
    if (!g && profile.race && profile.race.has && RACE_DISTANCES[profile.race.distance]) g = { type: profile.race.distance, date: profile.race.date };
    if (!g || !g.type || g.type === 'none' || !GOAL_TYPES[g.type]) return { type: 'none', category: 'general', date: null };
    var cat = g.type === '5' || g.type === '10' ? 'speed' : g.type === '21' ? 'half' : g.type === '42' ? 'marathon' : 'ultra';
    var out = { type: g.type, category: cat, date: g.date || null };
    if (g.type === 'ultra') {
      var u = g.ultra || {};
      out.km = Number(u.km) || 0;
      out.gain = Number(u.gain) || 0;
      out.loss = u.loss ? Number(u.loss) : null;
      out.terrain = u.terrain || null;
      out.altitude = u.altitude ? Number(u.altitude) : null;
      out.ratio = out.km ? out.gain / out.km : 0;
      out.cls = ultraClass(out.ratio);
      // مسیر با سرازیری خیلی بیشتر از صعود (نقطه به نقطه)
      out.netDownhill = out.loss !== null && out.loss > out.gain * 1.2;
      // ارتفاعی که دونده الان در هفته بالا می‌ره (نقطه‌ی شروع پله‌های ارتفاع) و دسترسی به تپه (short / long / treadmill)
      out.weeklyVert = u.weeklyVert != null && u.weeklyVert !== '' ? Number(u.weeklyVert) : null;
      out.hillAccess = u.hillAccess || null;
    } else {
      out.km = RACE_DISTANCES[g.type];
      // زمان هدف (اختیاری، از سطح ۳ به بالا): بخش‌های «پیس مسابقه» با این هدف تمرین می‌شن
      out.targetSec = Number(g.targetSec) > 0 ? Number(g.targetSec) : null;
    }
    return out;
  }
  function goalLabel(g) {
    if (!g || g.type === 'none') return GOAL_TYPES.none;
    if (g.type !== 'ultra') return RACE_LABELS[g.type];
    return T('goalUltra', { km: g.km, gain: g.gain });
  }

  // حداقل هفته‌های آماده‌سازی توصیه‌شده (ایندکس = سطح - ۱)
  var MIN_PREP_WEEKS = {
    '5': [8, 6, 4, 3, 2, 2, 2, 2, 2, 2],
    '10': [14, 10, 8, 6, 4, 4, 3, 2, 2, 2],
    '21': [26, 18, 14, 10, 8, 8, 6, 6, 6, 6],
    '42': [40, 30, 24, 18, 16, 16, 14, 12, 12, 12]
  };
  function minPrepWeeks(g, level) {
    var extra0 = level === 0 ? 8 : 0;
    level = Math.max(1, level);
    if (g.type !== 'ultra') return MIN_PREP_WEEKS[g.type][level - 1] + extra0;
    var w = [44, 36, 30, 24, 20, 18, 16, 14, 12, 12][level - 1] + extra0;
    if (g.km > 50) w += 4;
    if (g.km > 100) w += 8;
    if (g.ratio >= 35) w += 2;
    return w;
  }

  function isLongRace(key) { return key === '21' || key === '42' || key === 'ultra'; }
  function taperFactor(raceKey, daysToRace) {
    var long = isLongRace(raceKey);
    if (daysToRace >= 2 && daysToRace <= 7) return long ? 0.5 : 0.6;
    if (long && daysToRace >= 8 && daysToRace <= 14) return raceKey === '21' ? 0.75 : 0.7;
    return 1;
  }
  function taperWeeks(raceKey) { return isLongRace(raceKey) ? 2 : 1; }
  // ضریب حجم بعد از مسابقه؛ diff = روز تا مسابقه (منفی = بعد از مسابقه). هفته‌ی اول بعد: ریکاوری جدا.
  function returnFactor(diff) {
    if (diff > -8) return 1;
    var k = Math.floor((-diff - 8) / 7); // ۰ = هفته‌ی دوم بعد از مسابقه
    var f = 0.7 * Math.pow(1.1, k);
    return f >= 1 ? 1 : f;
  }
  // مسابقه با تاریخ مشخص (برای تیپر و روز مسابقه)؛ هدف بدون تاریخ فقط تمرکز تمرین‌ها رو تعیین می‌کنه
  function raceInfo(profile) {
    var g = goalInfo(profile);
    if (g.type === 'none' || !g.date || !(g.km > 0)) return null;
    return { key: g.type, date: parseDate(g.date), km: g.km, goal: g };
  }
  // مسابقه‌ای که روزش در دوره‌ی توقف یا مرحله‌های دو-پیاده‌ی آسیب افتاده اجرا نشده (موتور خودش روز مسابقه رو حذف می‌کنه)؛
  // پس ریکاوری و برگشت بعد از مسابقه هم براش نیست (ممیزی v174: هفته‌ی ریکاوریِ مسابقه‌ی اجرانشده و بعد پرش تا ۲۷۰٪)
  function raceSkippedByInjury(profile, race) {
    if (!race || !profile.injuries || !profile.injuries.length) return false;
    var ip = injuryPhase(profile, race.date);
    return !!ip && (ip.phase === 'off' || ip.phase === 'return');
  }
  function doneRaceInfo(profile, ws) {
    var race = raceInfo(profile);
    return race && race.date < ws && raceSkippedByInjury(profile, race) ? null : race;
  }
  function inPostRaceRamp(profile, ws) {
    var race = doneRaceInfo(profile, ws);
    if (!race || race.date >= ws) return false;
    return returnFactor(daysBetween(addDays(ws, 6), race.date)) < 1 || daysBetween(race.date, ws) < 7;
  }

  // مراحل پروتکل دو-پیاده (دقیقه دویدن / دقیقه پیاده‌روی) بر اساس تعداد گام پیشرفت
  var RUN_WALK_STAGES = [
    [1, 2], [1, 2], [1.5, 2], [1.5, 2], [2, 2], [2, 2], [3, 2], [3, 2],
    [4, 1.5], [4, 1.5], [5, 1.5], [5, 1.5], [8, 1], [8, 1], [10, 1]
  ];

  var TYPE_INFO = {
    rest: { hard: false }, easy: { hard: false }, runwalk: { hard: false }, walkrun: { hard: false }, tempo: { hard: true }, interval: { hard: true },
    reps: { hard: true }, fartlek: { hard: true }, hills: { hard: true }, long: { hard: true }, race: { hard: true },
    cancelled: { hard: false }, none: { hard: false },
    // پیاده‌روی
    walkEasy: { hard: false }, walkBrisk: { hard: false }, walkPower: { hard: true }, walkLong: { hard: true }, walkEvent: { hard: true }
  };
  Object.keys(TYPE_INFO).forEach(function (k) {
    Object.defineProperty(TYPE_INFO[k], 'label', { enumerable: true, get: function () { return T('types.' + k); } });
  });
  function isHard(type) { return !!(TYPE_INFO[type] && TYPE_INFO[type].hard); }

  // ---------- فیتنس فعلی (تطبیقی) ----------
  // VDOT همیشه از «آخرین» رکورد یا تایم‌تست میاد، نه بهترینِ قدیمی؛ فیتنس در طول زمان تغییر می‌کنه.
  // profile.pb = رکورد پایه‌ی تعیین سطح (موقع ساخت برنامه)، profile.fitnessTests = تایم‌تست‌ها و مسابقه‌های بعدی
  var FITNESS_STALE_WEEKS = 6;
  var EASY_ADJUST_MAX = 30;       // حداکثر کندتر کردن دستی پیس ایزی (ثانیه بر کیلومتر)
  var EASY_BAND = [-15, 25];      // بازه‌ی پیس ایزی نسبت به ۷۰٪ VDOT → ۴۰ ثانیه عرض

  function fitnessEntries(profile) {
    var list = (profile.fitnessTests || []).filter(function (t) { return t && t.distanceKm >= 1 && t.timeSec > 0 && t.date; });
    var pb = profile.pb;
    // رکورد پایه، مگه اینکه همون تایم‌تستی باشه که قبلاً ثبت شده (بعد از تغییر سطح بر اساس تایم‌تست)
    if (pb && pb.distanceKm && pb.timeSec && !list.some(function (t) { return t.distanceKm === pb.distanceKm && t.timeSec === pb.timeSec && t.date === pb.date; })) {
      list = list.concat([{ date: pb.date || profile.startDate, distanceKm: pb.distanceKm, timeSec: pb.timeSec, kind: 'baseline' }]);
    }
    // برگشتی با وقفه‌ی تا ۷۰ روز: رکورد قدیمی ضرب‌در ضریب افت دنیلز، به‌عنوان رکورد پایه (بیشتر از ۷۰ روز: بدون پیس تا تایم‌تست)
    var ri = returnInfo(profile);
    if (ri && ri.known && ri.adjSec && !list.some(function (t) { return t.kind === 'baseline'; })) {
      list = list.concat([{ date: profile.startDate, distanceKm: ri.distanceKm, timeSec: Math.round(ri.adjSec), kind: 'baseline', adjusted: true }]);
    }
    // مرتب بر اساس تاریخ؛ در تاریخ یکسان، تایم‌تست بعدی بر رکورد پایه مقدمه
    return list.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return (a.kind === 'baseline' ? 0 : 1) - (b.kind === 'baseline' ? 0 : 1);
    });
  }
  // تست تازه ضعیف‌تر از قبلی: توضیح و دلیل‌های احتمالی (تا ۱۴ روز بعد از تست، روی صفحه‌ی فیتنس)
  // { from, to, date, reasons: ['tired'|'gap'|'pain'], levelKept } یا null
  function weakTestContext(profile, data, today) {
    var list = fitnessEntries(profile);
    if (list.length < 2) return null;
    var last = list[list.length - 1], prev = list[list.length - 2];
    if (last.kind === 'baseline' || last.kind === 'step' || daysBetween(parseDate(last.date), today) > 14) return null;
    var a = vdotFromRace(prev.distanceKm, prev.timeSec), b = vdotFromRace(last.distanceKm, last.timeSec);
    if (!(b < a - 0.5)) return null;
    var reasons = [], cis = (data && data.checkins) || {};
    [0, -1, -2].forEach(function (o) {
      var c = cis[dateKey(addDays(parseDate(last.date), o))];
      if (c && (Number(c.fatigue) >= 3 || Number(c.sleep) <= 2) && reasons.indexOf('tired') < 0) reasons.push('tired');
      if (c && c.pain && reasons.indexOf('pain') < 0) reasons.push('pain');
    });
    var g = profile.gapCap;
    if (g && g.start && daysBetween(parseDate(g.start), parseDate(last.date)) < 42) reasons.push('gap');
    return { from: Math.round(a * 10) / 10, to: Math.round(b * 10) / 10, date: last.date, reasons: reasons, levelKept: !fitnessLevelSuggestion(profile) };
  }
  function currentFitness(profile) {
    var list = fitnessEntries(profile);
    if (!list.length) return null;
    var last = list[list.length - 1];
    return { vdot: vdotFromRace(last.distanceKm, last.timeSec), entry: last, count: list.length };
  }

  // ---------- پیس‌ها ----------
  // با رکورد/تایم‌تست: پیس‌های دنیلز از VDOT فعلی. ایزی = بازه‌ی ۴۰ ثانیه‌ای حول ۷۰٪ VDOT.
  // بدون هیچ رکوردی: پیس نداریم؛ تست حرف زدن، RPE و (اگه باشه) ضربان قلب راهنمان.
  function paceZones(profile) {
    var fit = currentFitness(profile);
    var hr = hrZones(profile);
    if (!fit) return hr ? { vdot: null, hrEasy: hr.easy, hr: hr } : null;
    var vd = fit.vdot;
    var adj = clamp(Number(profile.easyAdjustSec) || 0, 0, EASY_ADJUST_MAX);
    var E = paceAtPct(vd, 0.70) + adj;
    var I = paceAtPct(vd, 0.98);
    var M = raceTimeFromVdot(vd, 42.195) / 42.195;
    return {
      vdot: vd, fitness: fit, easyAdjustSec: adj,
      easyCenter: E,
      easy: [E + EASY_BAND[0], E + EASY_BAND[1]],
      marathon: [M - 3, M + 3],
      tempo: [paceAtPct(vd, 0.90), paceAtPct(vd, 0.86)],
      interval: [paceAtPct(vd, 1.0), paceAtPct(vd, 0.96)],
      reps: [I - 18, I - 12],
      hrEasy: hr ? hr.easy : null, hr: hr
    };
  }
  function paceText(range) {
    if (!range) return '';
    return T('pace.range', { a: formatDuration(I18N.pace(range[0])), b: formatDuration(I18N.pace(range[1])) });
  }

  // ---------- ضربان قلب (اختیاری) ----------
  // Karvonen: ضربان هدف = استراحت + درصد × (حداکثر − استراحت)؛ ایزی = ۶۰ تا ۷۵٪ ذخیره‌ی ضربان.
  // اگه حداکثر وارد نشده ولی استراحت هست: حداکثر تخمینی از سن (Tanaka: ۲۰۸ − ۰٫۷ × سن).
  // اگه فقط حداکثر هست: ۶۵ تا ۷۸٪ حداکثر ضربان (تقریب).
  function hrZones(profile) {
    var max = Number(profile.hrMax) || 0, rest = Number(profile.hrRest) || 0;
    if (!max && !rest) return null;
    var estimated = false;
    if (!max && rest && profile.age) { max = Math.round(208 - 0.7 * profile.age); estimated = true; }
    if (!max || (rest && rest >= max - 20)) return null;
    if (rest) {
      var r = max - rest;
      return { easy: [Math.round(rest + 0.60 * r), Math.round(rest + 0.75 * r)], method: 'karvonen', max: max, rest: rest, maxEstimated: estimated };
    }
    return { easy: [Math.round(max * 0.65), Math.round(max * 0.78)], method: 'max', max: max, rest: null, maxEstimated: false };
  }

  // ---------- «ایزی» واقعاً ایزیه؟ ----------
  function talkTest() { return T('talkTest'); }

  // بازخورد بعد از جلسه‌ی ایزی. pace: 'ok' (داخل بازه یا کندتر) | 'fast' (تندتر از بازه) | 'unknown'
  function easyRunFeedback(post, sessionType) {
    if (!post || !(post.rpe >= 1)) return null;
    if (sessionType !== 'walkrun' && post.rpe <= 6) return { kind: 'ok', message: T('feedback.ok') };
    if (sessionType === 'walkrun') return post.rpe <= 6 ? { kind: 'ok', message: T('zero.feedbackOk') } : { kind: 'runwalk', message: T('zero.feedbackHard') };
    if (sessionType === 'runwalk') return { kind: 'runwalk', message: T('feedback.runwalk') };
    if (post.pace === 'fast') return { kind: 'fast', message: T('feedback.fast') };
    if (post.pace === 'ok') return { kind: 'warn', message: T('easyRpeWarning') };
    return { kind: 'check', message: T('feedback.check') };
  }

  // الگو در ۱۴ روز اخیر: چند جلسه‌ی ایزی با پیس درست، ولی RPE بالای ۶
  function easyRpeTrend(postRuns, today) {
    var from = dateKey(addDays(today, -14)), n = 0;
    Object.keys(postRuns || {}).forEach(function (k) {
      var p = postRuns[k];
      if (k >= from && p && p.easy && p.rpe > 6 && p.pace === 'ok') n++;
    });
    return n;
  }

  // شرایط امروز (از چک‌این) → کدوم سمت بازه‌ی ایزی رو هدف بگیره
  function easyDayHint(checkin, prevCheckin) {
    if (!checkin) return null;
    var tired = checkin.fatigue >= 3 || checkin.sleep <= 2 || (prevCheckin && prevCheckin.sleep <= 2);
    return tired
      ? { side: 'slow', message: T('dayHint.slow') }
      : { side: 'any', message: T('dayHint.any') };
  }

  // یادآوری تایم‌تست
  // opts.all: صفحه‌ی فیتنس (کاربر خودش رفته) — «فعلاً نه» اونجا اثری نداره
  var REMINDER_SNOOZE_DAYS = 7;
  function fitnessReminder(profile, today, opts) {
    if (profile.experience === 'never' || isWalk(profile)) return null;
    if (!(opts && opts.all) && profile.fitRemSnooze && dateKey(today) < profile.fitRemSnooze) return null;
    var r = fitnessReminderBase(profile, today);
    // بعد از دو «فعلاً نه» پشت‌سرهم: تست کوتاه ۲ کیلومتری به‌جای تایم‌تست کامل
    if (r && snoozeCount(profile) >= 2) { r.short = true; r.message = T('reminder.short'); }
    return r;
  }
  function fitnessReminderBase(profile, today) {
    var fit = currentFitness(profile);
    // برگشتی بعد از وقفه‌ی طولانی: تایم‌تست اول بعد از چند هفته دویدن آسون (سطح ۱ بعد از ۸ هفته، بقیه بعد از ۴)
    var ri = returnInfo(profile);
    if (!fit && ri) {
      var wk = weekIndexFor(profile, today), need = assessLevel(profile).level <= 1 ? 8 : 4;
      return wk >= need ? { kind: 'return', message: T('reminder.return') } : null;
    }
    if (!fit) return { kind: 'none', message: T('reminder.none') };
    var weeks = Math.floor(daysBetween(parseDate(fit.entry.date), today) / 7);
    if (weeks >= FITNESS_STALE_WEEKS) return { kind: 'stale', weeks: weeks, message: T('reminder.stale', { weeks: weeks, n: weeks }) };
    return null;
  }

  // آیا فیتنس فعلی به سطح دیگه‌ای رسیده؟ (برنامه خودکار سطح عوض نمی‌کنه تا حجم پرش نکنه؛ به کاربر پیشنهاد می‌ده)
  // اختلاف عادی دو تایم‌تست ۲ تا ۳٪ (حدود ۱ تا ۱٫۵ VDOT) است؛ پایین آوردن سطح حاشیه می‌خواد. بالا رفتن با رکورد تازه بدون حاشیه و خودکاره
  var LEVEL_DOWN_MARGIN = 2, LEVEL_UP_MARGIN = 0, LEVEL_FLIP_DAYS = 60, LEVEL_FLIP_MARGIN = 2;
  // «فعلاً نه»: پیشنهاد سطح تا تایم‌تست یا مسابقه‌ی بعدی پنهان می‌شه (کلید = همون نتیجه‌ای که پیشنهاد رو ساخته)
  function fitnessKey(e) { return e ? [e.date, e.distanceKm, e.timeSec].join('|') : null; }
  // «فعلاً نه» روی یادآوری تایم‌تست: یک هفته دیده نمی‌شه
  // تعداد «فعلاً نه»های پشت‌سرهم برای همون آمادگی فعلی (با ثبت تست تازه از صفر)
  function snoozeCount(profile) {
    var fit = currentFitness(profile), fk = fit ? fitnessKey(fit.entry) : 'none';
    return profile.fitRemSnoozeN && profile.fitRemSnoozeN.k === fk ? profile.fitRemSnoozeN.n : 0;
  }
  function snoozeFitnessReminder(profile, today) {
    var fit = currentFitness(profile), fk = fit ? fitnessKey(fit.entry) : 'none';
    profile.fitRemSnoozeN = { k: fk, n: snoozeCount(profile) + 1 };
    profile.fitRemSnooze = dateKey(addDays(today, REMINDER_SNOOZE_DAYS));
    return true;
  }
  // یادآوری‌هایی که مدت زیادی بی‌جواب روی صفحه موندن خودشون جمع می‌شن (مثل «فعلاً نه»):
  // یادآوری تایم‌تست بعد از ۷ روز (یک هفته بعد برمی‌گرده)، پیشنهاد پایین آوردن سطح بعد از ۱۴ روز (با تست تازه برمی‌گرده).
  // موقع باز شدن اپ صدا زده می‌شه (app.js route)؛ true اگه پروفایل عوض شد
  var NUDGE_REM_DAYS = 7, NUDGE_LEVEL_DAYS = 14;
  function ageNudges(profile, today) {
    if (!profile || isWalk(profile)) return false;
    var k = dateKey(today), ch = false;
    if (fitnessReminder(profile, today)) {
      if (!profile.fitRemSince) { profile.fitRemSince = k; ch = true; }
      else if (daysBetween(parseDate(profile.fitRemSince), today) >= NUDGE_REM_DAYS) { snoozeFitnessReminder(profile, today); delete profile.fitRemSince; ch = true; }
    } else if (profile.fitRemSince) { delete profile.fitRemSince; ch = true; }
    var sg = fitnessLevelSuggestion(profile), sk = sg && !sg.up ? sg.from + '>' + sg.to : null;
    if (sk) {
      if (!profile.lvSugSince || profile.lvSugSince.k !== sk) { profile.lvSugSince = { k: sk, d: k }; ch = true; }
      else if (daysBetween(parseDate(profile.lvSugSince.d), today) >= NUDGE_LEVEL_DAYS) { skipLevelSuggestion(profile); delete profile.lvSugSince; ch = true; }
    } else if (profile.lvSugSince) { delete profile.lvSugSince; ch = true; }
    return ch;
  }
  function skipLevelSuggestion(profile) {
    var fit = currentFitness(profile);
    if (!fit) return false;
    profile.levelSkip = fitnessKey(fit.entry);
    return true;
  }
  function fitnessLevelSuggestion(profile) {
    var fit = currentFitness(profile);
    if (!fit || fit.entry.kind === 'baseline' || fit.entry.kind === 'step' || profile.experience === 'never') return null;
    var planLevel = assessLevel(profile).level;
    // همون سقف سابقه‌ای که سطح از رکورد داره (F4)؛ وگرنه پیشنهاد «بالا رفتن» هر بار تکرار می‌شد
    var fitLevel = Math.min(levelFromVdot(fit.vdot), experienceCap(effectiveExperience(profile), volumeInfo(profile).level));
    if (fitLevel === planLevel) return null;
    // «فعلاً نه» فقط برای پایین آوردن سطحه؛ بالا رفتن با رکورد تازه خودکاره (autoLevelUp)
    if (fitLevel < planLevel && profile.levelSkip && profile.levelSkip === fitnessKey(fit.entry)) return null;
    // پایین‌آوردن سطح: یک تایم‌تست فقط وقتی کافیه که دست‌کم ۲ VDOT زیر مرز پایین سطح فعلی باشه؛
    // وگرنه تست واقعی قبلی (تا ۱۶ هفته قبل) هم باید سطح پایین‌تری نشون بده. اختلاف عادی ۲ تا ۳٪ بین دو تست
    // (هوا، خستگی) سطح رو بالا و پایین نمی‌بره و برنامه هر بار از اول شروع نمی‌شه.
    if (fitLevel < planLevel && planLevel >= 2) {
      var low = vdotFromRace(42.195, LEVELS[planLevel].marathon[1] === Infinity ? hms(5, 30) : LEVELS[planLevel].marathon[1]);
      if (fit.vdot > low - LEVEL_DOWN_MARGIN) {
        var real = fitnessEntries(profile).filter(function (t) { return t.kind === 'test' || t.kind === 'race'; });
        var prev = real.length >= 2 && real[real.length - 1] === fit.entry ? real[real.length - 2] : null;
        var recent = prev && daysBetween(parseDate(prev.date), parseDate(fit.entry.date)) <= 16 * 7;
        if (!recent || levelFromVdot(vdotFromRace(prev.distanceKm, prev.timeSec)) >= planLevel) return null;
      }
    }
    // بالا بردن: با LEVEL_UP_MARGIN = 0، هر تست واقعی که از مرز سطح بالاتر رد بشه کافیه
    if (fitLevel > planLevel) {
      var lowUp = vdotFromRace(42.195, LEVELS[fitLevel].marathon[1] === Infinity ? hms(5, 30) : LEVELS[fitLevel].marathon[1]);
      if (fit.vdot < lowUp + LEVEL_UP_MARGIN) {
        var realU = fitnessEntries(profile).filter(function (t) { return t.kind === 'test' || t.kind === 'race'; });
        var prevU = realU.length >= 2 && realU[realU.length - 1] === fit.entry ? realU[realU.length - 2] : null;
        var recentU = prevU && daysBetween(parseDate(prevU.date), parseDate(fit.entry.date)) <= 16 * 7;
        if (!recentU || levelFromVdot(vdotFromRace(prevU.distanceKm, prevU.timeSec)) <= planLevel) return null;
      }
    }
    // تا ۶۰ روز بعد از تغییر سطح، جهت مخالف فقط با تستی که دست‌کم ۲ VDOT از مرز رد شده
    // (وگرنه سطح در نزدیکی مرز دو ماهه یک بار پایین و یک بار بالا می‌رفت و برنامه دو بار از اول شروع می‌شد)
    var lc = profile.levelChange;
    if (lc && lc.date && daysBetween(parseDate(lc.date), parseDate(fit.entry.date)) < LEVEL_FLIP_DAYS && (fitLevel > planLevel ? lc.dir === 'down' : lc.dir === 'up')) {
      var edge = fitLevel > planLevel
        ? vdotFromRace(42.195, LEVELS[planLevel + 1].marathon[1] === Infinity ? hms(5, 30) : LEVELS[planLevel + 1].marathon[1])
        : vdotFromRace(42.195, LEVELS[planLevel].marathon[1] === Infinity ? hms(5, 30) : LEVELS[planLevel].marathon[1]);
      if (Math.abs(fit.vdot - edge) < LEVEL_FLIP_MARGIN) return null;
    }
    return { from: planLevel, to: fitLevel, up: fitLevel > planLevel };
  }

  // ---------- برنامه در برابر انجام‌شده‌ها ----------
  // حجم برنامه از شماره‌ی هفته میاد؛ اگه چند هفته خیلی کمتر انجام شده، برنامه خودش پایین نمیاد.
  // اینجا انجام‌شده‌ی هفته‌های کامل گذشته با برنامه مقایسه می‌شه تا به کاربر پیشنهاد «تنظیم با حجم فعلی» داده بشه.
  var REBASE_WEEKS = 3, REBASE_SHARE = 0.6, BEHIND_SHARE = 0.5;
  function weekDone(profile, data, ws) {
    var o = { plan: 0, done: 0 };
    buildWeek(profile, ws).days.forEach(function (s) {
      if (!s.km || ['rest', 'none', 'cancelled'].indexOf(s.type) >= 0) return;
      o.plan += s.km;
      if ((data.done || {})[s.date]) { var l = doneSession((data.doneLog || {})[s.date] || s); o.done += l.km || s.km; }
    });
    // تمرین‌های آزاد (روز بدون جلسه یا دویدن دوم) هم جزو انجام‌شده‌ان
    o.free = freeInWeek(data, ws).reduce(function (x, a) { return x + (a.sport === 'walk' ? 0 : a.km || 0); }, 0);
    o.done += o.free;
    return o;
  }
  // سهم انجام‌شده در n هفته‌ی کامل قبل از هفته‌ی جاری (فقط هفته‌های بعد از شروع برنامه)
  function adherence(profile, data, today, n) {
    if (!data || isWalk(profile)) return null;
    var ws = weekStart(today), wi = weekIndexFor(profile, today), list = [];
    for (var i = 1; i <= n && wi - i >= 0; i++) list.push(weekDone(profile, data, addDays(ws, -7 * i)));
    if (list.length < n) return null;
    var plan = list.reduce(function (s, x) { return s + x.plan; }, 0), done = list.reduce(function (s, x) { return s + x.done; }, 0);
    if (plan < 8 * n) return null;   // برنامه‌ی زمانی (سطح ۰ و دو-پیاده) یا خیلی کم
    return { weeks: list, plan: plan, done: done, share: done / plan, lastDone: list[0].done, avgDone: done / n };
  }
  // =====================================================================
  // تمرین‌های ثبت‌شده بیرون از برنامه (مدل مشترک همه‌ی منبع‌ها: GPS خود اپ، دستی، و بعداً Health، Strava، Garmin)
  // data.activities = [{ id, source, sourceId, sport, date, start, sec, movingSec, km, splits, route, hr, elevGain,
  //                      kind: easy|tempo|interval|long|null, rpe: 1..10|null, plannedDate: null|روز جلسه‌ی برنامه, createdAt }]
  // تمرینی که به جلسه‌ی برنامه لینک شده (plannedDate) همون «انجام شد» اون روزه و جدا حساب نمی‌شه.
  // =====================================================================
  var ACT_SOURCES = ['gps', 'manual', 'health', 'strava', 'garmin'];
  function makeActivity(o) {
    o = o || {};
    var a = {
      id: o.id || 'a_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
      source: ACT_SOURCES.indexOf(o.source) >= 0 ? o.source : 'manual', sourceId: o.sourceId || null,
      sport: o.sport === 'walk' ? 'walk' : 'run', date: o.date, start: o.start || null,
      sec: Math.max(0, Math.round(Number(o.sec) || 0)), movingSec: o.movingSec != null ? Math.round(o.movingSec) : null,
      km: o.km > 0 ? Math.round(o.km * 100) / 100 : 0,
      kind: ['easy', 'tempo', 'interval', 'long'].indexOf(o.kind) >= 0 ? o.kind : null,
      rpe: o.rpe >= 1 && o.rpe <= 10 ? Math.round(o.rpe) : null,
      plannedDate: o.plannedDate || null, createdAt: o.createdAt || new Date().toISOString()
    };
    ['splits', 'route', 'hr', 'elevGain'].forEach(function (k) { if (o[k] != null) a[k] = o[k]; });
    return a;
  }
  // تکراری: همون منبع و همون شناسه‌ی بیرونی
  function addActivity(data, o) {
    var a = makeActivity(o);
    data.activities = data.activities || [];
    if (a.sourceId && data.activities.some(function (x) { return x.source === a.source && x.sourceId === a.sourceId; })) return null;
    data.activities.push(a);
    return a;
  }
  function freeInWeek(data, ws) {
    var a = dateKey(ws), b = dateKey(addDays(ws, 6));
    return ((data && data.activities) || []).filter(function (x) { return !x.plannedDate && x.date >= a && x.date <= b; });
  }
  function isHardActivity(a) { return !!a && (a.kind === 'tempo' || a.kind === 'interval' || (a.rpe || 0) >= 7); }
  // حجم این هفته (هفته‌ی برنامه، از شنبه): برنامه، انجام‌شده (جلسه‌های برنامه + آزاد)، مونده.
  // پیاده‌روی و سطح ۰/۱ (برنامه‌ی زمانی): با دقیقه
  function weekActual(state, anyDate) {
    var p = state.profile, ws = weekStart(anyDate), wk = buildWeek(p, ws), byMin = isWalk(p) || wk.level <= 1;
    var off = function (t) { return ['rest', 'none', 'cancelled'].indexOf(t) >= 0; };
    var o = { start: dateKey(ws), byMin: byMin, plan: 0, done: 0, free: 0 };
    wk.days.forEach(function (s) {
      if (!off(s.type)) o.plan += byMin ? (s.minutes || 0) : (s.km || 0);
      if (!(state.done || {})[s.date]) return;
      var l = doneSession((state.doneLog || {})[s.date] || s);
      if (off(l.type)) return;
      o.done += byMin ? Math.round(l.realMin || l.minutes || 0) : (l.km || 0);
    });
    freeInWeek(state, ws).forEach(function (a) { o.free += byMin ? Math.round(a.sec / 60) : (a.sport === 'walk' ? 0 : a.km || 0); });
    o.done += o.free;
    var r1 = function (x) { return byMin ? Math.round(x) : Math.round(x * 10) / 10; };
    o.plan = r1(o.plan); o.done = r1(o.done); o.free = r1(o.free);
    o.left = Math.max(0, Math.round((o.plan - o.done) * 10) / 10);
    o.over = Math.max(0, Math.round((o.done - o.plan) * 10) / 10);
    return o;
  }

  // ---------- تطبیق پیشنهادی بعد از تمرین آزاد یا دویدن بیشتر از برنامه ----------
  // هیچ تغییری بدون «قبول» کاربر اعمال نمی‌شه؛ قبول = data.planAdjust[روز] = { to: 'easy'|'trim', km }، از مسیر effectiveSession.
  // قاعده‌ها از همون موتور فعلی و دو منبع:
  //  · حجم هفته بیشتر از ۱۱۰٪ برنامه‌ی همون هفته (سقف رشد ۱۰٪ و تاریخچه‌ی برنامه؛ Nielsen و همکاران JOSPT 2014، 44(10):739–747، کوهورت اکتشافی ۸۷۴ تازه‌کار: افزایش بیش از ۳۰٪ در دو هفته با آسیب‌های وابسته به مسافت همراه بود، HR 1.59، p=0.07، معنی‌دار نبود)
  //  · یک دویدن بیش از ۱۱۰٪ بلندترین دویدن ۳۰ روز اخیر (Frandsen و همکاران BJSM 2025)
  //  · جلسه‌ی سخت فردای یک تمرین سخت (حداقل ۴۸ ساعت بین دو جلسه‌ی سخت، placeQuality)
  //  · سهم سخت هفته بیش از ۲۰٪ (قانون ۸۰/۲۰، hardBudget)
  //  · درد یا آسیب فعال: فقط قاعده‌های درد و آسیب؛ نزدیک مسابقه: جلسه‌ی سخت بعدی آسون، خود مسابقه دست نمی‌خوره
  var ADVICE_OVER = 1.1, ADVICE_SINGLE = 1.1, ADVICE_HARD = 0.2;
  function plannedOpen(state, from, to) {
    // جلسه‌های برنامه‌ی انجام‌نشده بین دو روز (با تطبیق‌های فعلی: درد، چرخه، چک‌این)
    var out = [];
    for (var d = from; d <= to; d = addDays(d, 1)) {
      var k = dateKey(d);
      if ((state.done || {})[k]) continue;
      var e = effectiveSession(state, sessionFor(state.profile, d)).session;
      if (e && e.km > 0 && ['rest', 'none', 'cancelled', 'race'].indexOf(e.type) < 0) out.push(e);
    }
    return out;
  }
  function longestRun(state, beforeKey, days, excludeId) {
    var from = dateKey(addDays(parseDate(beforeKey), -days)), m = 0;
    Object.keys(state.done || {}).forEach(function (k) {
      if (k < from || k > beforeKey || !state.done[k]) return;
      var l = doneSession((state.doneLog || {})[k]);
      if (l && l.km) m = Math.max(m, l.km);
    });
    (state.activities || []).forEach(function (a) { if (a.id !== excludeId && a.sport !== 'walk' && a.date >= from && a.date <= beforeKey) m = Math.max(m, a.km || 0); });
    return m;
  }
  // act: { id?, date, km, kind, rpe, planned: true اگه جلسه‌ی خود برنامه بوده } ؛ خروجی: فهرست پیشنهاد (حداکثر ۲)
  function adviceAfterRun(state, act, today) {
    var p = state.profile;
    if (!p || isWalk(p) || !act || !act.date) return [];
    // جلسه‌های باقی‌مونده از امروز (جلسه‌ی امروز هم، اگه هنوز انجام نشده)
    var d = parseDate(act.date), ws = weekStart(d), we = addDays(ws, 6), start = parseDate(dateKey(today));
    if (start <= d) start = act.planned ? addDays(d, 1) : d;
    // درد یا آسیب فعال: قاعده‌های خودشون مقدم‌ان؛ فقط یادآوری
    var ep = painEpisode(state.pains, state.checkins, today);
    if (ep || (p.injuries && p.injuries.length && injuryPhase(p, today))) return [{ rule: 'pain', id: 'pain-' + act.date, changes: [] }];
    var out = [], hard = isHardActivity(act);
    var race = raceInfo(p), taper = race && race.date >= d && daysBetween(d, race.date) <= taperWeeks(race.key) * 7;
    // ۱) جلسه‌ی سخت فردا (یا هر جلسه‌ی سخت بعدی تا آخر هفته، اگه دوره‌ی کاهش بار قبل از مسابقه‌ست)
    if (hard) {
      var nextHard = plannedOpen(state, start, taper ? we : addDays(d, 1)).filter(function (e) { return e.hard && e.type !== 'long'; })[0];
      if (nextHard) out.push({ rule: taper ? 'taper' : 'hardNext', id: 'h-' + act.date + '-' + nextHard.date, day: nextHard.date, dayName: nextHard.dayName,
        changes: [{ date: nextHard.date, to: 'easy', km: round05(Math.max(3, nextHard.km - (nextHard.hardKm || 0) * 0.3)) }] });
    }
    // ۲) حجم هفته بیشتر از ۱۱۰٪ برنامه → دویدن‌های آسون و لانگ‌ران بعدی همین هفته کوتاه‌تر (هر کدوم حداقل ۳ کیلومتر)
    var wa = weekActual(state, d), rest = plannedOpen(state, start, we);
    var proj = wa.done + rest.reduce(function (x, e) { return x + (e.km || 0); }, 0), cap = wa.plan * ADVICE_OVER;
    var single = !act.planned ? longestRun(state, dateKey(addDays(d, -1)), 30, act.id) : 0;
    var longJump = single > 0 && act.km > single * ADVICE_SINGLE;
    if (wa.plan > 0 && (proj > cap + 0.25 || longJump)) {
      var excess = Math.max(proj - cap, longJump ? Math.max(0, act.km - single) : 0), changes = [];
      rest.filter(function (e) { return e.type === 'easy' || e.type === 'long'; })
        .sort(function (a, b) { return (a.type === 'long') - (b.type === 'long') || b.km - a.km; })
        .forEach(function (e) {
          if (excess < 0.5) return;
          var cut = Math.min(excess, e.km - (e.type === 'long' ? Math.max(3, e.km * 0.7) : 3));
          cut = Math.floor(cut * 2) / 2;
          if (cut >= 0.5) { changes.push({ date: e.date, to: 'trim', km: round05(e.km - cut), from: e.km, type: e.type, dayName: e.dayName }); excess -= cut; }
        });
      if (changes.length) out.push({ rule: longJump && proj <= cap + 0.25 ? 'long' : 'over', id: 'o-' + act.date + '-' + Math.round(proj), over: round05(Math.max(0, wa.done - wa.plan)), changes: changes });
    }
    // ۳) سهم سخت هفته بیشتر از ۲۰٪ → جلسه‌ی کیفی بعدی آسون
    if (hard && !out.some(function (x) { return x.rule === 'hardNext' || x.rule === 'taper'; })) {
      var wk = buildWeek(p, ws), hardKm = 0, tot = 0;
      wk.days.forEach(function (s) { if ((state.done || {})[s.date] && s.km) { tot += s.km; hardKm += s.type === 'race' ? 0 : (s.hardKm || 0); } });
      freeInWeek(state, ws).forEach(function (a) { if (a.sport !== 'walk') { tot += a.km || 0; if (isHardActivity(a)) hardKm += (a.km || 0) * 0.6; } });
      var nq = plannedOpen(state, start, we).filter(function (e) { return e.hard && e.type !== 'long'; })[0];
      if (tot > 0 && hardKm / Math.max(tot, wa.plan) > ADVICE_HARD && nq)
        out.push({ rule: 'hardShare', id: 's-' + act.date + '-' + nq.date, day: nq.date, dayName: nq.dayName, changes: [{ date: nq.date, to: 'easy', km: round05(Math.max(3, nq.km)) }] });
    }
    return out.slice(0, 2);
  }
  // چند هفته‌ی کامل پشت‌سرهم بالای ۱۱۰٪ برنامه و بدون درد: پیشنهاد تایم‌تست (سطح و پیس با داده‌ی تازه)
  function overTrend(state, today) {
    var p = state.profile;
    if (!p || isWalk(p)) return null;
    var ws = weekStart(today), wi = weekIndexFor(p, today), n = 0;
    for (var i = 1; i <= 3 && wi - i >= 0; i++) { var x = weekDone(p, state, addDays(ws, -7 * i)); if (x.plan > 0 && x.done > x.plan * ADVICE_OVER) n++; }
    return n >= 3 ? { weeks: n } : null;
  }
  // پیشنهاد قبول‌شده روی یک جلسه‌ی برنامه
  function applyPlanAdjust(s, adj, zones) {
    if (!adj || !s || !s.km || ['rest', 'none', 'cancelled', 'race'].indexOf(s.type) >= 0) return null;
    var km = round05(Math.max(3, adj.km || s.km)), n;
    if (adj.to === 'trim' && s.type === 'long' && s._ctx) n = makeLong(km, s._ctx, 0, 'plain', {});
    else n = makeEasy(km, zones);
    n = dressAlt(n, s);
    n.advice = true;
    return n;
  }

  // ---------- برگشت بعد از وقفه‌ی کوتاه (۱۴ روز یا بیشتر بدون هیچ دویدنی) ----------
  // بیماری، سفر یا بی‌انگیزگی: شماره‌ی هفته‌ی برنامه جلو رفته ولی بدن نه. هفته‌ی برگشت از میانگین واقعی ۴ هفته‌ی قبل از وقفه
  // ضرب‌در ضریب‌های «دونده‌ی برگشتی» (returnInfo) شروع می‌شه: کمتر از ۹۰ روز ۸۰٪ و هفته‌ای ۱۰٪ (نه ۱۵٪: دوهفته‌ای از ۳۰٪ بیشتر می‌شد)، تا یک سال ۶۰٪ و ۱۲٪، بیشتر ۵۰٪ و ۱۰٪.
  // profile.gapCap = { last: آخرین دویدن قبل از وقفه، start: هفته‌ی برگشت، base: میانگین قبل از وقفه، days: طول وقفه }
  var BREAK_DAYS = 14, GAP_CAP_WEEKS = 12;
  function gapRamp(days) { return days < 90 ? { frac: 0.8, rate: 1.1 } : days <= 365 ? { frac: 0.6, rate: 1.12 } : { frac: 0.5, rate: 1.1 }; }
  function gapCapKm(profile, ws) {
    var g = profile.gapCap;
    if (!g || !g.start || !(g.base > 0)) return null;
    var k = Math.floor(daysBetween(parseDate(g.start), ws) / 7);
    if (k < 0 || k >= GAP_CAP_WEEKS) return null;
    var r = gapRamp(g.days), steps = 0, st = parseDate(g.start);
    // هفته‌ی سبک (deload) پله‌ی رشد حساب نمی‌شه، وگرنه هفته‌ی بعدش نسبت به خود هفته‌ی سبک خیلی می‌پرید
    for (var i = 0; i < k; i++) { var wi = weekIndexFor(profile, addDays(st, 7 * i)); if (!(wi >= 0 && progression(wi).deload)) steps++; }
    var v = g.base * r.frac * Math.pow(r.rate, steps);
    // پیاده‌رو: پایه و سقف به دقیقه‌ی هفتگی (گرد به ۵ دقیقه)؛ دونده: کیلومتر
    return isWalk(profile) ? Math.max(10, Math.round(v / 5) * 5) : Math.max(5, floor05(v));
  }
  function lastRunKey(state, uptoKey) {
    var off = ['rest', 'none', 'cancelled'], best = null, walk = isWalk(state.profile);
    Object.keys(state.done || {}).forEach(function (k) {
      if (!state.done[k] || k > uptoKey || (best && k <= best)) return;
      var l = (state.doneLog || {})[k];
      if (l && off.indexOf(l.type) >= 0) return;
      best = k;
    });
    (state.activities || []).forEach(function (a) { if ((walk || a.sport !== 'walk') && a.date <= uptoKey && (!best || a.date > best)) best = a.date; });
    return best;
  }
  function walkWeekDoneMin(profile, data, ws) {
    var m = 0;
    buildWalkWeek(profile, ws).days.forEach(function (s) {
      if (!s.minutes || ['rest', 'none', 'cancelled'].indexOf(s.type) >= 0 || !(data.done || {})[s.date]) return;
      var l = doneSession((data.doneLog || {})[s.date] || s); m += l.realMin || l.minutes || s.minutes;
    });
    freeInWeek(data, ws).forEach(function (a) { m += (a.movingSec || a.sec || 0) / 60; });
    return m;
  }
  // موقع باز شدن اپ (مثل logWeek): وقفه رو تشخیص می‌ده و gapCap رو می‌سازه یا به‌روز می‌کنه. true اگه پروفایل عوض شد
  // (دونده: کیلومتر هفتگی؛ پیاده‌رو: دقیقه‌ی هفتگی)
  function updateGapCap(state, today) {
    var p = state.profile;
    if (!p) return false;
    var tk = dateKey(today), last = lastRunKey(state, tk), cur = p.gapCap;
    if (cur && daysBetween(parseDate(cur.start), today) >= GAP_CAP_WEEKS * 7) { delete p.gapCap; return true; }
    if (!last) return false;
    var gap = daysBetween(parseDate(last), today);
    if (gap < BREAK_DAYS) return false;
    var ws = dateKey(weekStart(today));
    if (cur && cur.last === last) {
      // هنوز برنگشته: هفته‌ی برگشت جلو می‌ره و طول وقفه به‌روز می‌شه
      if (cur.start !== ws || cur.days !== gap) { cur.start = ws; cur.days = gap; return true; }
      return false;
    }
    var lw = weekStart(parseDate(last)), sum = 0, n = 0;
    for (var i = 0; i < 4; i++) {
      var w0 = addDays(lw, -7 * i);
      if (weekIndexFor(p, w0) < 0) break;
      sum += isWalk(p) ? walkWeekDoneMin(p, state, w0) : weekDone(p, state, w0).done; n++;
    }
    if (!n || !(sum > 0)) return false;
    p.gapCap = { last: last, start: ws, base: round05(sum / n), days: gap };
    return true;
  }

  // مسابقه‌ی نزدیک بعد از وقفه: مسافت مسابقه کم نمی‌شه (gapCap روی هفته‌ی مسابقه اعمال نمی‌شه)، پس به کاربر گفته می‌شه.
  // تا ۳۵ روز جلوتر، فقط وقتی برگشت از وقفه هنوز در جریانه. «long»: مسابقه بلندتر از حجم هفتگی قبل از وقفه یا نیمه‌ماراتن به بالا
  function raceAfterGap(profile, today) {
    var g = profile && profile.gapCap;
    if (!g || !g.start || isWalk(profile) || gapCapKm(profile, weekStart(today)) == null) return null;
    var tk = dateKey(today), list = [];
    var main = raceInfo(profile);
    if (main) list.push({ key: dateKey(main.date), km: main.km, name: null, main: true });
    otherRaces(profile).forEach(function (r) { if (r.kind === 'race' && r.mode === 'race') list.push({ key: r.key, km: r.km, name: r.name, main: false }); });
    var next = list.filter(function (r) { return r.key >= tk && daysBetween(today, parseDate(r.key)) <= 35; })
      .sort(function (a, b) { return a.key < b.key ? -1 : 1; })[0];
    if (!next) return null;
    var long = next.km >= 21 || next.km > g.base * 0.8;
    return { key: next.key, km: next.km, name: next.name, main: next.main, daysTo: Math.round(daysBetween(today, parseDate(next.key))),
      gapDays: g.days, base: g.base, long: long, seen: profile.gapRaceSeen === next.key + '|' + g.last };
  }
  function seenRaceAfterGap(profile, today) {
    var r = raceAfterGap(profile, today);
    if (r) profile.gapRaceSeen = r.key + '|' + profile.gapCap.last;
    return !!r;
  }

  // یادآوری ماهانه‌ی پشتیبان: داده‌ها فقط روی همین دستگاهن. وقتی ۳۰ روز از آخرین پشتیبان (یا از شروع برنامه) گذشته،
  // دست‌کم ۵ ثبت (چک‌این یا جلسه‌ی انجام‌شده) هست و کاربر در ۳۰ روز اخیر «بعداً» نزده. خروجی { days, never } یا null
  var BACKUP_REM_DAYS = 30, BACKUP_REM_MIN = 5;
  function backupDue(data, today) {
    var p = data && data.profile;
    if (!p || !p.startDate) return null;
    var tk = dateKey(today);
    if (data.backupSnooze && data.backupSnooze > tk) return null;
    var n = Object.keys(data.checkins || {}).length + Object.keys(data.done || {}).length;
    if (n < BACKUP_REM_MIN) return null;
    var ref = data.backupAt || p.startDate;
    if (ref > tk) return null;
    var days = Math.round(daysBetween(parseDate(ref), today));
    return days >= BACKUP_REM_DAYS ? { days: days, never: !data.backupAt } : null;
  }
  function snoozeBackup(data, today) { data.backupSnooze = dateKey(addDays(today, BACKUP_REM_DAYS)); }

  // کم شدن عمدی حجم این هفته نسبت به هفته‌ی قبل (برای توضیح زیر نوار حجم هفته، تا کاهش حس عقب‌گرد نده)
  // { reason: deload|taper|race|recovery|return|injury|injuryReturn|gap|days, from, to } یا null
  var DROP_PHASES = ['deload', 'taper', 'race', 'recovery', 'return', 'injury', 'injuryReturn'];
  function weekDrop(profile, today) {
    if (!profile || isWalk(profile)) return null;
    var ws = weekStart(today), pws = addDays(ws, -7);
    if (weekIndexFor(profile, pws) < 0) return null;
    var cur = buildWeek(profile, ws), prev = buildWeek(profile, pws);
    if (!(prev.totalKm > 0) || cur.totalKm > prev.totalKm * 0.9) return null;
    var key = cur.phase && cur.phase.key;
    var reason = cur.gapCap ? 'gap' : DROP_PHASES.indexOf(key) >= 0 ? key : cur.capped ? 'days' : null;
    return reason ? { reason: reason, from: prev.totalKm, to: cur.totalKm } : null;
  }

  // پیشنهاد «برنامه رو با حجم فعلیت تنظیم کنم؟»: سه هفته‌ی کامل آخر زیر ۶۰٪، بدون آسیب فعال، و «فعلاً نه» برای همین هفته زده نشده
  function rebaseSuggestion(profile, data, today) {
    if (!data || isWalk(profile) || profile.experience === 'never') return null;
    if (data.rebaseSkip === dateKey(weekStart(today))) return null;
    if (profile.injuries && profile.injuries.length && injuryPhase(profile, today)) return null;
    var ad = adherence(profile, data, today, REBASE_WEEKS);
    if (!ad || ad.share >= REBASE_SHARE) return null;
    var avg = Math.max(5, floor05(ad.avgDone)), last = floor05(ad.lastDone);
    // عدد پیشنهاد = همون حجمی که برنامه واقعاً باهاش شروع می‌کنه (اگه هفته‌ی آخر خیلی کمتر بوده، قاعده‌ی افت ناگهانی از نصف میانگین شروع می‌کنه)
    var km = Math.max(5, floor05(volumeInfo(Object.assign({}, profile, { lastWeekKm: last, monthAvgKm: avg, currentWeeklyKm: avg, volumeReason: null })).start));
    return { share: ad.share, planAvg: round05(ad.plan / REBASE_WEEKS), doneAvg: round05(ad.avgDone), avg: avg, last: last, km: km };
  }
  // اعمال: حجم واقعی (هفته‌ی آخر و میانگین) حجم فعلی پروفایل می‌شه و برنامه از امروز با قانون رشد عادی ادامه پیدا می‌کنه
  function applyRebase(profile, data, today) {
    var sg = rebaseSuggestion(profile, data, today);
    if (!sg) return null;
    var before = assessLevel(profile).level;
    profile.levelHold = Math.max(Number(profile.levelHold) || 0, before);   // سطح دونده نگه داشته می‌شه، فقط حجم کم می‌شه
    profile.lastWeekKm = sg.last;
    profile.monthAvgKm = profile.currentWeeklyKm = sg.avg;
    profile.volumeReason = null;
    profile.startDate = dateKey(today);
    return { from: before, to: assessLevel(profile).level, km: startKm(profile) };
  }

  // رکورد تازه (تایم‌تست یا مسابقه‌ی واقعی) که VDOT رو به سطح بالاتری برده: سطح خودکار بالا می‌ره، مثل پیس‌ها.
  // حجم از حجم فعلی برنامه ادامه پیدا می‌کنه (applyFitnessLevel)، پس پرش حجم نیست. پایین آوردن سطح خودکار نیست (فقط پیشنهاد).
  function autoLevelUp(profile, today) {
    var sg = fitnessLevelSuggestion(profile);
    if (!sg || !sg.up) return null;
    var fit = currentFitness(profile);
    var r = applyFitnessLevel(profile, today);
    if (!r || r.to <= r.from) return null;
    r.vdot = fit.vdot; r.entry = fit.entry;
    return r;
  }

  // قبول سطح تازه از آخرین تایم‌تست: حجم از حجم فعلی برنامه ادامه پیدا می‌کنه، برنامه از امروز.
  // دونده‌ی برگشتی: با یک تست تازه دیگه «برگشتی» نیست؛ وقفه پاک می‌شه تا سطح از رکورد تازه بیاد (رکورد قدیمی می‌مونه)
  function applyFitnessLevel(profile, today) {
    var fit = currentFitness(profile);
    if (!fit) return null;
    var before = assessLevel(profile).level;
    // تعداد روز تمرین با عوض شدن سطح خودبه‌خود زیاد نمی‌شه: همون تعداد فعلی ثابت می‌مونه و اگه سطح تازه روز بیشتری
    // پیشنهاد می‌کنه، فقط پیشنهاد داده می‌شه (daysSuggestion)
    var dcBefore = dayCount(profile, before, (profile.days || []).length);
    if (!(Number(profile.runDays) >= 1)) profile.runDays = dcBefore.total;
    var km = weeklyVolume(profile, Math.max(0, buildWeek(profile, today).weekIndex), true).km;
    // حداکثر ۱۰٪ بالاتر از بیشترین حجم برنامه‌ی این هفته و دو هفته‌ی قبل (مثلاً بعد از مسابقه، برگشت تدریجی حذف نشه)
    var recent = 0;
    for (var i = 0; i < 3; i++) { var bw = buildWeek(profile, addDays(today, -7 * i)); if (bw.weekIndex >= 0) recent = Math.max(recent, bw.totalKm || 0); }
    if (recent > 0) km = Math.min(km, Math.max(5, floor05(recent * 1.1)));
    profile.pb = { distanceKm: fit.entry.distanceKm, timeSec: fit.entry.timeSec, date: fit.entry.date };
    profile.levelHold = null;   // سطح از رکورد تازه میاد
    profile.currentWeeklyKm = profile.lastWeekKm = profile.monthAvgKm = km;
    profile.volumeReason = null;
    if (returnInfo(profile)) { profile.gap = 'now'; profile.gapDays = 0; profile.xtrain = null; profile.walkMinNow = null; }
    profile.startDate = dateKey(today);
    var after = assessLevel(profile).level, rAfter = sessionRange(after);
    if (after !== before) profile.levelChange = { date: dateKey(today), dir: after > before ? 'up' : 'down' };
    profile.daysSuggest = after > before && Number(profile.runDays) < rAfter.def ? { level: after } : null;
    return { from: before, to: after, km: km, days: daysSuggestion(profile) };
  }
  // پیشنهاد روز بیشتر بعد از بالا رفتن سطح (فقط پیشنهاد؛ با «آره» یا «فعلاً نه» برداشته می‌شه)
  function daysSuggestion(profile) {
    var sg = profile.daysSuggest;
    if (!sg || isWalk(profile)) return null;
    var lv = assessLevel(profile).level, r = sessionRange(lv), cur = dayCount(profile, lv, (profile.days || []).length).total;
    if (lv !== sg.level || cur >= r.def) return null;
    return { level: lv, from: cur, to: r.def, range: r, needDays: (profile.days || []).length < r.def };
  }
  function acceptDaysSuggestion(profile, add) {
    var sg = daysSuggestion(profile);
    profile.daysSuggest = null;
    if (!sg || !add) return null;
    profile.runDays = sg.to;
    return sg;
  }

  // ---------- اعتبار رکورد ----------
  // رکورد تازه (تایم‌تست یا مسابقه) قبل از ثبت: جهش بزرگ VDOT (بیش از ۵ واحد نسبت به رکورد واقعی ۱۲ هفته‌ی اخیر)، پرش دو سطح یا بیشتر،
  // یا دویدن ثبت‌شده با GPS گوشی در همون روز با مسافت نزدیک (GPS ممکنه مسافت رو ۲ تا ۱۰٪ کمتر یا بیشتر نشون بده؛ Gilgen-Ammann 2020، Pobiruchin 2017) → تأیید از کاربر
  var RECORD_JUMP = 5;
  function recordCheck(profile, entry, data) {
    if (!entry || !(entry.distanceKm > 0) || !(entry.timeSec > 0)) return null;
    var v = vdotFromRace(entry.distanceKm, entry.timeSec), out = { vdot: v, reasons: [] };
    var real = fitnessEntries(profile).filter(function (t) { return (t.kind === 'test' || t.kind === 'race' || t.kind === 'baseline') && t.date <= entry.date; });
    var prev = real.length ? real[real.length - 1] : null;
    if (prev && daysBetween(parseDate(prev.date), parseDate(entry.date)) <= 84) {
      var pv = vdotFromRace(prev.distanceKm, prev.timeSec);
      if (v - pv > RECORD_JUMP) { out.reasons.push('jump'); out.prev = pv; }
    }
    var lv = isWalk(profile) ? null : assessLevel(profile).level;
    if (lv != null && levelFromVdot(v) - lv >= 2) { out.reasons.push('levels'); out.from = lv; out.to = levelFromVdot(v); }
    var log = data && data.doneLog && data.doneLog[entry.date];
    if (log && log.src === 'gps' && log.actual && log.actual.km && Math.abs(log.actual.km - entry.distanceKm) <= Math.max(0.5, entry.distanceKm * 0.3)) out.reasons.push('gps');
    return out.reasons.length ? out : null;
  }

  // ---------- ضرایب احتیاط ----------
  function bmi(profile) {
    var h = profile.heightCm / 100;
    return h > 0 ? profile.weightKg / (h * h) : 0;
  }
  // احتیاط روی «سقف رشد» اعمال می‌شه، نه روی حجم هفته‌ی اول (هفته‌ی اول = حجم فعلی کاربر)
  // سقف‌های ۵۰+ و BMI ۳۰+ احتیاط خود اپ‌ان؛ منبع پژوهشی برای این عددها پیدا نشد (knowledge/CONFLICTS.md ردیف ۲۵)
  function growthLimit(profile) {
    if (profile.injury && profile.injury.trim()) return 1.1;
    if (profile.age >= 50 || bmi(profile) >= 30) return 1.2;
    return 1.3;
  }

  // ---------- انتخاب روزها ----------
  function circDist(a, b) { var d = Math.abs(a - b) % 7; return Math.min(d, 7 - d); }

  // انتخاب روزهای تمرین: لانگ‌ران جمعه (یا آخرین روز آزاد)، بعد به ترتیب ترجیح نسبت به لانگ‌ران:
  // +۲ و +۴ (یکشنبه و سه‌شنبه: جای جلسات کیفی اوایل هفته)، +۱ (شنبه: ریکاوری بعد از لانگ)، +۵، +۳، +۶
  var DAY_PREF_OFFSETS = [2, 4, 1, 5, 3, 6];
  function chooseSessionDays(avail, n) {
    avail = avail.slice().sort(function (a, b) { return a - b; });
    if (avail.length <= n) return avail;
    var longD = avail.indexOf(6) >= 0 ? 6 : avail[avail.length - 1];
    var chosen = [longD];
    DAY_PREF_OFFSETS.forEach(function (o) {
      var d = (longD + o) % 7;
      if (chosen.length < n && avail.indexOf(d) >= 0 && chosen.indexOf(d) < 0) chosen.push(d);
    });
    return chosen.sort(function (a, b) { return a - b; });
  }

  // تعداد روز تمرین هفته: کاربر (runDays) یا پیشنهاد سطح، محدود به روزهای آزاد. core: جلسه‌های اصلی (تا پیشنهاد سطح)، extra: روز سبک
  function dayCount(profile, level, availN, walk) {
    var r = sessionRange(level, walk), want = Number(profile.runDays) >= 1 ? Math.min(7, Math.round(Number(profile.runDays))) : r.def;
    var total = Math.min(availN, want), core = Math.min(total, r.def);
    return { total: total, core: core, extra: total - core, range: r, want: want, avail: availN };
  }
  // روزهای بیشتر از پیشنهاد سطح: ترجیحاً روزی که فرداش جلسه‌ی سخت نیست.
  // دویدن سبک (۸٪ حجم هفته، ۳ تا ۵ کیلومتر) فقط از سطح ۲، بدون آسیب فعال، اگه کاربر کراس رو نخواسته و دویدن‌های آسون
  // بعد از کم شدن هنوز حداقل ۳ کیلومتر بمونن؛ وگرنه کراس‌ترینینگ. easyAlloc همین‌جا کم می‌شه (حجم کل ثابت)
  function planExtraDays(profile, ws, avail, used, n, hardDays, level, easyAlloc, weeklyKm) {
    var free = avail.filter(function (d) { return used.indexOf(d) < 0; });
    var hardNext = function (d) { return hardDays.indexOf((d + 1) % 7) >= 0 ? 1 : 0; };
    var days = free.sort(function (a, b) { return hardNext(a) - hardNext(b) || a - b; }).slice(0, n);
    var inj = !!(profile.injuries && profile.injuries.length && injuryPhase(profile, addDays(ws, 3)));
    var km = weeklyKm ? clamp(round05(weeklyKm * 0.08), 3, 5) : 0, out = { days: {}, km: km, inj: inj };
    var keys = easyAlloc ? Object.keys(easyAlloc) : [];
    days.forEach(function (d) {
      var pool = keys.reduce(function (x, k) { return x + easyAlloc[k]; }, 0);
      var run = level >= 2 && profile.extraDay !== 'cross' && !inj && km && keys.length && pool - km >= 3 * keys.length;
      if (run) {
        // از بزرگ‌ترین دویدن‌های آسون، نیم‌کیلومتر به نیم‌کیلومتر
        for (var left = km; left > 0.01;) {
          var big = keys.slice().sort(function (a, b) { return easyAlloc[b] - easyAlloc[a]; })[0];
          if (easyAlloc[big] - 0.5 < 3) break;
          easyAlloc[big] -= 0.5; left -= 0.5;
        }
      }
      out.days[d] = run ? 'light' : 'cross';
    });
    return out;
  }

  // جای جلسات سخت: حداقل ۴۸ ساعت بین دو جلسه‌ی سخت (هیچ روز سختی مجاور روز سخت دیگه نیست، حلقوی: جمعه↔شنبه)،
  // و جلسات کیفی تا جای ممکن اوایل هفته تا فاصله‌ی کافی تا لانگ‌ران آخر هفته بمونه.
  // hardFixed: روزهای سخت ثابت (لانگ‌ران و در صورت وجود روز دوم پشت‌سرهم)
  function placeQuality(sessionDays, hardFixed, count) {
    hardFixed = [].concat(hardFixed);
    var hard = hardFixed.slice(), placed = [];
    sessionDays.filter(function (d) { return hardFixed.indexOf(d) < 0; })
      .sort(function (a, b) { return a - b; })
      .forEach(function (d) {
        if (placed.length >= count) return;
        if (hard.every(function (h) { return circDist(h, d) > 1; })) { hard.push(d); placed.push(d); }
      });
    return placed;
  }

  // ---------- حجم: هفته‌ی اول = حجم فعلی کاربر، بعد قانون ۱۰٪ ----------
  function progression(weekIdx) {
    var deload = weekIdx % 4 === 3;
    var steps = deload ? (weekIdx - 1) - Math.floor(weekIdx / 4) : weekIdx - Math.floor((weekIdx + 1) / 4);
    return { deload: deload, steps: steps };
  }

  function startKm(profile) { return Math.max(5, floor05(volumeInfo(profile).start)); }

  // سقف رشد: حالت عادی = حجم فعلی × ضریب احتیاط، محدود به سقف سطح.
  // حالت احتیاط (رکورد خیلی سریع‌تر از حجم): حداکثر ۳۰٪ بالاتر و نه بیشتر از کف حجم سطح. هیچ‌وقت کمتر از حجم فعلی نیست.
  function volumeCeiling(profile, a) {
    a = a || assessLevel(profile);
    var s = startKm(profile);
    var cap = a.cautious ? Math.min(s * 1.3, Math.max(s, a.info.km[0])) : Math.min(s * growthLimit(profile), a.info.maxKm);
    // افت موقت (سفر، آسیب، بیماری): اجازه‌ی برگشت تا میانگین قبلی ماه
    var vc = volumeInfo(profile).ceiling;
    if (vc) cap = Math.max(cap, Math.min(vc, a.info.maxKm || vc));
    // برگشتی با رکورد قدیمی: درصدی از کف حجم سطح قدیمی، حداکثر تا سقف دو سطح بالاتر از سطح فعلی
    var ri = a.returning;
    if (ri && ri.capacity === 'good') cap = Math.max(cap, Math.min(LEVELS[ri.oldLevel].km[0] * ri.frac, LEVELS[Math.min(10, a.level + 2)].maxKm));
    return Math.max(s, floor05(cap));
  }
  // نرخ رشد هفتگی: ۱۰٪، در حالت احتیاط ۵٪
  function growthRate(a, profile) {
    if (a.returning) {
      var r = a.returning.rate;
      // آسیب فعلی یا سن ۵۰+: مثل بقیه حداکثر ۱۰٪ (احتیاط خود اپ؛ برای سن منبع پژوهشی پیدا نشد، knowledge/CONFLICTS.md ردیف ۲۵)
      if (profile && ((profile.injury && profile.injury.trim()) || profile.age >= 50)) r = Math.min(r, 1.1);
      return r;
    }
    return a.cautious ? 1.05 : 1.1;
  }

  // گرد کردن تکراری رو به پایین تا قانون ۱۰٪ روی عدد نهایی هم برقرار باشه
  function weeklyVolume(profile, weekIdx, noDeload, a) {
    a = a || assessLevel(profile);
    var pr = progression(weekIdx);
    if (noDeload && pr.deload) pr = { deload: false, steps: pr.steps };
    var ceil = volumeCeiling(profile, a), rate = growthRate(a, profile);
    var v = startKm(profile);
    for (var i = 0; i < pr.steps; i++) v = Math.min(ceil, floor05(v * rate));
    return { km: pr.deload ? floor05(v * 0.8) : v, atCeiling: pr.steps > 0 && v >= ceil };
  }
  function weeklyVolumeKm(profile, weekIdx) { return weeklyVolume(profile, weekIdx).km; }

  // سطح ۱: زمان دویدن هر جلسه از حجم فعلی (حدود ۸ دقیقه برای هر کیلومتر) شروع می‌شه
  function runWalkMinutes(profile, weekIdx, nSessions) {
    var pr = progression(weekIdx), ri = returnInfo(profile);
    var km = volumeInfo(profile).start;
    var start = clamp(km * 8 / Math.max(1, nSessions), 8, 30);
    // برگشتی با پایه‌ی خوب: زمان دویدن از ۱۵ دقیقه و هر هفته یک پله‌ی کامل (بدون تکرار دوهفته‌ای)
    var fast = ri && ri.capacity === 'good';
    if (fast) start = Math.max(start, 15);
    var cap = profile.injury && profile.injury.trim() ? Math.min(30, Math.max(12, start * 1.5)) : 30;
    var rate = fast ? (profile.injury && profile.injury.trim() || profile.age >= 50 ? 1.1 : ri.rate) : 1.1;
    var runMin = Math.min(cap, start * Math.pow(rate, pr.steps));
    if (pr.deload) runMin *= 0.8;
    // برگشتی: چند پله‌ی اول دو-پیاده (یک دقیقه دویدن) لازم نیست
    // الان منظم راه می‌ره (۶۰+ دقیقه در هفته): یک پله جلوتر
    var walkSkip = ri && ri.walkMin >= 60 ? 2 : 0;
    var stageIdx = fast ? Math.min(RUN_WALK_STAGES.length - 1, ri.rwSkip + walkSkip + 2 * pr.steps)
      : Math.min(RUN_WALK_STAGES.length - 1, pr.steps + Math.floor((start - 8) / 3) + (ri ? ri.rwSkip + walkSkip : 0));
    // برگشتی سریع: پله‌ای که حداقل ۴ تکرارش از زمان دویدن این هفته (با ۱۵٪ رواداری) بیشتر نشه، تا رشد واقعی از سقف هفتگی جلو نزنه
    if (fast) while (stageIdx > 0 && RUN_WALK_STAGES[stageIdx][0] * 4 > runMin * 1.15) stageIdx--;
    var stage = RUN_WALK_STAGES[stageIdx];
    return { runTotal: runMin, run: stage[0], walk: stage[1] };
  }

  // ---------- منوی تمرین بر اساس هدف و گروه سطح ----------
  // هر جلسه‌ی کیفی یک «سهم» از حجم هفته برای بخش پرشدتش داره؛ جمع سهم‌های هر منو (به‌علاوه‌ی بخش تند لانگ‌ران) ≤ ۲۰٪.
  // ترتیب جلسات در منو = ترتیب در هفته (اولی زودتر).
  function Q(type, share, extra) { var o = { type: type, share: share }; for (var k in extra) o[k] = extra[k]; return o; }

  // دوره‌بندی (سطح ۷ به بالا): پایه → ساخت → اوج.
  // با مسابقه‌ی تاریخ‌دار: از روی هفته‌های باقی‌مونده؛ بدون تاریخ: چرخه‌ی ۱۲ هفته‌ای.
  function periodFor(w, ws, race) {
    if (race && race.date > ws) {
      var weeksToRace = Math.floor(daysBetween(ws, race.date) / 7);
      if (weeksToRace <= 5) return 'peak';
      if (weeksToRace <= 11) return 'build';
      return 'base';
    }
    var m = ((w % 12) + 12) % 12;
    return m < 4 ? 'base' : (m < 8 ? 'build' : 'peak');
  }
  var PERIOD_LABELS = i18nMap(['base', 'build', 'peak'], 'periods');

  // چرخه‌های هفتگی هر دسته (گروه C و دوره‌ی ساخت D/E). long: نوع لانگ‌ران و سهم بخش تندش
  var ROTATIONS = {
    // بدون هدف: چرخش بین اینتروال کوتاه، تمپو، فارتلک، تپه و آستانه تا سیستم‌های انرژی مختلف تحریک بشن
    general: [
      { q: [Q('shortInt', 0.08, { rep: 400 }), Q('tempoRun', 0.08)] },
      { q: [Q('speedFartlek', 0.07, { form: 'landmark' }), Q('thresholdInt', 0.08)] },
      { q: [Q('midInt', 0.08, { rep: 1000 }), Q('tempoRun', 0.08)] },
      { q: [Q('shortHills', 0.04), Q('longInt', 0.08, { rep: 1600 })], long: { kind: 'tempo', share: 0.04 } },
      { q: [Q('shortInt', 0.08, { rep: 800 }), Q('thresholdInt', 0.08)] },
      { q: [Q('speedFartlek', 0.07, { form: 'mona' }), Q('progressive', 0.08)] },
      { q: [Q('kenyan', 0.07, { form: '2-1' }), Q('cv', 0.07)] },
      { q: [Q('billat', 0.07), Q('thresholdInt', 0.08)] },
      { q: [Q('saltin', 0.08), Q('tempoRun', 0.08)], long: { kind: 'ff', share: 0.04 } },
      { q: [Q('shortInt', 0.08, { rep: 400 }), Q('subT', 0.09, { form: 'min', minTier: 'D', alt: Q('thresholdInt', 0.08) })] }
    ],
    // ۵ و ۱۰ کیلومتر: VO2max و سرعت
    speed: [
      { q: [Q('shortInt', 0.08, { rep: 400 }), Q('progressive', 0.07)] },
      { q: [Q('midInt', 0.08, { rep: 1000 }), Q('speedFartlek', 0.07, { form: 'mona' })] },
      { q: [Q('shortInt', 0.08, { rep: 800 }), Q('shortHills', 0.04)], long: { kind: 'tempo', share: 0.04 } },
      { q: [Q('midInt', 0.08, { rep: 1600 }), Q('speedFartlek', 0.07, { form: 'pyramid' })] },
      { q: [Q('shortInt', 0.08, { rep: 600 }), Q('speedFartlek', 0.07, { form: 'landmark' })] },
      { q: [Q('billat', 0.07), Q('cv', 0.07)] },
      { q: [Q('gerschler', 0.05), Q('kenyan', 0.07, { form: '3-1' })] },
      { q: [Q('i6030', 0.07), Q('cv', 0.07)] },
      { q: [Q('watson', 0.08, { minTier: 'D', alt: Q('saltin', 0.08) }), Q('tempoRun', 0.07)] },
      { q: [Q('midInt', 0.08, { rep: 1000 }), Q('subT', 0.08, { form: 'km', minTier: 'D', alt: Q('tempoRun', 0.07) })] }
    ],
    // نیمه‌ماراتن: آستانه + VO2max
    half: [
      { q: [Q('thresholdInt', 0.08), Q('longInt', 0.08, { rep: 1600 })] },
      { q: [Q('longInt', 0.08, { rep: 2000 }), Q('progressive', 0.09)] },
      { q: [Q('thresholdInt', 0.08), Q('speedFartlek', 0.05, { form: 'landmark' })], long: { kind: 'tempo', share: 0.05 } },
      { q: [Q('cv', 0.08), Q('kenyan', 0.07, { form: '3-1' })], long: { kind: 'ff', share: 0.04 } },
      { q: [Q('watson', 0.08, { minTier: 'D', alt: Q('saltin', 0.08) }), Q('thresholdInt', 0.08)] },
      { q: [Q('alternation', 0.08, { minTier: 'D', alt: Q('thresholdInt', 0.08) }), Q('kenyan', 0.07, { form: '2-1' })], long: { kind: 'prog', share: 0 } },
      { q: [Q('subT', 0.09, { form: 'min', minTier: 'D', alt: Q('thresholdInt', 0.08) }), Q('shortHills', 0.03)] }
    ],
    // ماراتن: آستانه و استقامت ویژه
    marathon: [
      { q: [Q('longTempo', 0.1), Q('shortHills', 0.03)] },
      { q: [Q('mpInt', 0.09), Q('progressive', 0.06)] },
      { q: [Q('longFartlek', 0.08)], long: { kind: 'mp', share: 0.09 } },
      { q: [Q('kenyan', 0.07, { form: '3-1' }), Q('tempoRun', 0.07)], long: { kind: 'ff', share: 0.05 } },
      { q: [Q('cv', 0.07), Q('shortHills', 0.03)] },
      { q: [Q('alternation', 0.09, { minTier: 'D', alt: Q('mpInt', 0.09) }), Q('shortHills', 0.03)], long: { kind: 'prog', share: 0 } },
      { q: [Q('fastProg', 0.08, { minTier: 'D', alt: Q('tempoRun', 0.07) })] },
      { q: [Q('subT', 0.09, { form: 'km', minTier: 'D', alt: Q('mpInt', 0.09) })], long: { kind: 'mp', share: 0.06 } }
    ],
    // اولترا/تریل بر اساس شاخص فنی بودن مسیر
    ultra_mountain: [
      { q: [Q('longHills', 0.07), Q('downhill', 0.03)] },
      { q: [Q('longHills', 0.07), Q('steady', 0.05)] },
      { q: [Q('longHills', 0.07), Q('downhill', 0.03)] }
    ],
    ultra_hilly: [
      { q: [Q('longHills', 0.07), Q('steady', 0.06)] },
      { q: [Q('longHills', 0.06), Q('downhill', 0.03)] },
      { q: [Q('steady', 0.07), Q('longHills', 0.06)] }
    ],
    ultra_rolling: [
      { q: [Q('steady', 0.07), Q('longHills', 0.06)] },
      { q: [Q('tempoRun', 0.07), Q('downhill', 0.03)] },
      { q: [Q('longHills', 0.06), Q('steady', 0.07)] }
    ],
    ultra_flat: [
      { q: [Q('steady', 0.08), Q('tempoRun', 0.07)] },
      { q: [Q('longTempo', 0.09), Q('longHills', 0.04)] },
      { q: [Q('longFartlek', 0.08), Q('steady', 0.06)] }
    ]
  };
  // اوج (سطح ۷+): تمرین‌های اختصاصی مسابقه
  var PEAK = {
    general: null,
    speed: [
      { q: [Q('shortInt', 0.08, { rep: 600 }), Q('midInt', 0.07, { rep: 1200 })] },
      { q: [Q('shortInt', 0.08, { rep: 400 }), Q('tempoRun', 0.07)] }
    ],
    half: [
      { q: [Q('thresholdInt', 0.08), Q('longInt', 0.08, { rep: 2000 })] },
      { q: [Q('tempoRun', 0.09, { max: 40 }), Q('longInt', 0.07, { rep: 1600 })], long: { kind: 'tempo', share: 0.04 } }
    ],
    marathon: [
      { q: [Q('mpInt', 0.09)], long: { kind: 'mp', share: 0.09 } },
      { q: [Q('fastProg', 0.08)], long: { kind: 'mp', share: 0.07 } },
      { q: [Q('longTempo', 0.1)], long: { kind: 'mp', share: 0.07 } },
      { q: [Q('alternation', 0.09)], long: { kind: 'prog', share: 0 } }
    ]
  };

  function rotationKey(goal) {
    if (goal.category === 'ultra') {
      var cls = goal.cls || 'rolling';
      // مسیر نقطه‌به‌نقطه با سرازیری غالب: حداقل به اندازه‌ی «تپه‌ای» تمرین فرود
      if (goal.netDownhill && (cls === 'flat' || cls === 'rolling')) cls = 'hilly';
      return 'ultra_' + cls;
    }
    return goal.category;
  }

  // ---------- تپه و ارتفاع در اولترا/تریل: از هفته‌ی اول، پله‌پله ----------
  // مرحله‌ی ۰ (۳ هفته‌ی اول): استراید سربالایی کوتاه و سرازیری ملایم کوتاه روی جلسه‌ی آسون؛ مرحله‌ی ۱ (تا هفته‌ی ۸): سربالایی ۲ تا ۳ دقیقه‌ای؛
  // مرحله‌ی ۲: سربالایی‌های بلند و جلسه‌ی اختصاصی ارتفاع. گروه A و B حداکثر مرحله‌ی ۱.
  // ارتفاع هفتگی: از ارتفاع فعلی دونده، هر هفته‌ی پیشرفت حداکثر ۱۰٪ بیشتر (هفته‌ی سبک ۳۵٪ کمتر)؛ چون لانگ‌ران حداکثر ۵۰٪ این سقفه،
  // ارتفاع یک جلسه هم هیچ‌وقت بیشتر از ۱۱۰٪ بیشترین جلسه‌ی چهار هفته‌ی قبل نمی‌شه (قاعده‌ی محتاطانه؛ Nielsen 2014، Frandsen 2025 برای مسافت).
  // سرازیری (بار اکسنتریک، Vernillo 2017) جدا محدود می‌شه: نصف سقف صعود در مرحله‌ی ۰ و ۱، ۸۰٪ بعدش؛ در هفته‌ی سبک و ۱۰ روز آخر قبل از مسابقه جلسه‌ی سرازیری نیست.
  var VERT_GROWTH = 1.1, VERT_DELOAD = 0.65;
  // بدون عدد از دونده: حدود ۱۰ متر برای هر کیلومتر حجم فعلی (مسیر معمولی کمی ناهموار)
  function defaultWeeklyVert(level, km0) { return Math.max(60, level * 40, round10(km0 * 10)); }
  function hillPlan(goal, W, pr, tier, race, ws, weeklyKm, level, km0) {
    var stage = W < 3 ? 0 : W < 8 ? 1 : 2;
    if (tier === 'A' || tier === 'B') stage = Math.min(stage, 1);
    var v0 = goal.weeklyVert != null && goal.weeklyVert >= 0 ? goal.weeklyVert : defaultWeeklyVert(level, km0);
    var need = Math.max(v0, weeklyKm * (goal.ratio || 0));
    var cap = Math.min(need, Math.max(v0, 60) * Math.pow(VERT_GROWTH, Math.max(0, pr.steps)));
    if (pr.deload) cap *= VERT_DELOAD;
    cap = Math.max(30, round10(cap));
    var nearRace = race && race.date >= ws && daysBetween(ws, race.date) <= 16;
    return { stage: stage, cap: cap, v0: v0, descentCap: round10(cap * (stage < 2 ? 0.5 : 0.8)), noDownhill: pr.deload || nearRace };
  }
  // ارتفاع واقعی برنامه‌ی یک هفته‌ی قبلی (حافظه‌ی کوچک بر اساس کل پروفایل؛ با هر تغییر پروفایل از نو حساب می‌شه)
  var vertMemo = { key: null, map: {} };
  // { v: ارتفاع کل هفته، s: بیشترین ارتفاع یک جلسه }
  function plannedVertInfo(profile, ws) {
    var key = JSON.stringify(profile), dk = dateKey(ws);
    if (vertMemo.key !== key) vertMemo = { key: key, map: {} };
    var m = vertMemo.map;
    if (!(dk in m)) {
      m[dk] = { v: 0, s: 0 };
      var bw = buildWeek(profile, ws);
      var o = { v: bw.vert || 0, s: bw.days.reduce(function (x, d) { return Math.max(x, d.type === 'race' ? 0 : (d.vert || 0)); }, 0) };
      if (vertMemo.key === key) m[dk] = o;
      return o;
    }
    return m[dk];
  }
  function plannedVert(profile, ws) { return plannedVertInfo(profile, ws).v; }

  // ---------- تاریخچه‌ی هفتگی برنامه (profile.planLog) ----------
  // هر بار که اپ باز می‌شه، حجم و ارتفاع برنامه‌ی همین هفته ذخیره می‌شه (هفته‌های گذشته دیگه عوض نمی‌شن).
  // موتور هفته‌های گذشته رو با پروفایل فعلی دوباره حساب می‌کنه؛ اگه کاربر هدف رو عوض کنه (مثلاً بعد از مسابقه)،
  // اون حساب دوباره با چیزی که واقعاً بهش نشون داده شده فرق داره. حد رشد از همین تاریخچه میاد.
  var PLAN_LOG_WEEKS = 26;
  function logWeek(profile, today) {
    if (!profile) return false;
    var ws = weekStart(today), bw = buildWeek(profile, today);
    // پیاده‌روی: دقیقه‌ی هفته (حد رشد walkLogLimit)
    if (isWalk(profile) ? !(bw.totalMin > 0) : !(bw.totalKm > 0 || bw.vert > 0)) return false;
    // حجم تمرین بدون خود مسابقه (اصلی و فرعی): کیلومتر مسابقه حد رشد هفته‌های بعد رو بالا نبره (ممیزی موتور، F2)
    // lg: بلندترین دویدن هفته (برای حد رشد لانگ‌ران، F3)؛ sr: هفته‌ی مسابقه‌ی فرعی (هفته‌ی سبک حساب می‌شه)
    var raceKm = bw.days.reduce(function (x, d) { return x + (d.type === 'race' ? (d.km || 0) : 0); }, 0);
    var e = isWalk(profile) ? { km: 0, min: bw.totalMin, vert: 0, sv: 0, ph: (bw.phase && bw.phase.key) || null }
      : { km: round05(Math.max(0, (bw.totalKm || 0) - raceKm)), vert: bw.vert || 0, sv: bw.days.reduce(function (x, d) { return Math.max(x, d.type === 'race' ? 0 : (d.vert || 0)); }, 0),
      lg: bw.days.reduce(function (x, d) { return Math.max(x, d.type === 'race' || d.type === 'cross' ? 0 : (d.km || 0)); }, 0),
      ph: (bw.phase && bw.phase.key) || null };
    if (!isWalk(profile) && bw.days.some(function (d) { return d.type === 'race' && d.side; })) e.sr = 1;
    var log = profile.planLog = profile.planLog || {}, k = dateKey(ws), before = JSON.stringify(log[k] || null);
    log[k] = e;
    var oldest = dateKey(addDays(ws, -7 * PLAN_LOG_WEEKS));
    Object.keys(log).forEach(function (x) { if (x < oldest) delete log[x]; });
    return JSON.stringify(e) !== before;
  }
  // حدها از تاریخچه: بیشترین ۳ هفته‌ی قبل × ۱۱۰٪، یا برگشت به بیشترین هفته‌ی عادی ۱۲ هفته‌ی اخیر (مثلاً حجم قبل از مسابقه)
  // اگه هفته‌ی قبل ثبت نشده (اپ یک هفته باز نشده، یا هفته‌ی جلوتر از امروز)، از آخرین هفته‌ی ثبت‌شده تا ۴ هفته قبل حساب می‌شه،
  // با ۱۰٪ برای هر هفته‌ی بینش (همون رشدی که برنامه اجازه می‌داد)؛ قبلاً حد کلاً برداشته می‌شد و حجم کامل برنامه یک‌باره برمی‌گشت.
  // تا ۱۲ هفته بدون ثبت (هر هفته‌ی بینش یک پله‌ی ۱۰٪)؛ بیشتر: بدون حد (برگشت بعد از وقفه‌ی بی‌تمرین رو gapCap جدا مدیریت می‌کنه).
  // (قبلاً ۴ هفته بود: کاربری که یک ماه اپ رو باز نکرده ولی کم تمرین کرده بود، یک‌باره به حجم کامل برنامه برمی‌گشت)
  var PLAN_LOG_GAP_WEEKS = 12;
  // پله‌های رشد برای هفته‌های ثبت‌نشده‌ی بین آخرین ثبت و این هفته: برای هفته‌های آینده (پیش‌نمایش برنامه) همه‌ی پله‌ها؛
  // برای هفته‌ی جاری و گذشته فقط یک پله (معلوم نیست کاربر در هفته‌هایی که اپ رو باز نکرده تمرین کرده یا نه،
  // و هفته‌ی ثبت‌نشده ممکنه هفته‌ی سبک بوده باشه)
  function logGapSteps(ws, g) {
    var cur = weekStart(parseDate(dateKey(new Date())));
    return ws > cur ? g : 1;
  }
  // حجم «عادی» اخیر از تاریخچه: بیشترین ۳ هفته‌ی تمرینی آخر (بدون هفته‌ی سبک، تیپر، مسابقه، ریکاوری، برگشت و شروع ناقص) قبل از هفته‌ی ws
  var NOT_NORMAL = ['deload', 'taper', 'race', 'recovery', 'return', 'intro', 'injury', 'injuryReturn'];
  function recentNormalKm(log, ws) {
    if (!log) return 0;
    var got = [], m = 0;
    for (var i = 1; i <= PLAN_LOG_GAP_WEEKS && got.length < 3; i++) {
      var e = log[dateKey(addDays(ws, -7 * i))];
      if (!e || NOT_NORMAL.indexOf(e.ph) >= 0 || e.sr) continue;
      got.push(e); m = Math.max(m, e.km || 0);
    }
    return m;
  }
  // حجم قبل از مسابقه برای برگشت بعد از مسابقه: مثل recentNormalKm، ولی هفته‌های برگشت از آسیب هم حسابن
  // (مسابقه وسط یا کمی بعد از رمپ آسیب: مبنا سطح واقعی رمپه، نه حجم قبل از آسیب؛ ممیزی v174)
  function preRaceKm(log, ws) {
    if (!log) return 0;
    // اگه در ۳ هفته‌ی قبل هفته‌ی برگشت از آسیب هست، فقط همین ۳ هفته (هفته‌های توقف و دو-پیاده ثبت نمی‌شن و جست‌وجوی عقب‌تر به حجم قبل از آسیب می‌رسید)
    var inj = false, m = 0;
    for (var i = 1; i <= 3; i++) {
      var e = log[dateKey(addDays(ws, -7 * i))];
      if (!e) continue;
      if (e.ph === 'injuryReturn') inj = true;
      if (['deload', 'taper', 'race', 'recovery', 'return', 'intro', 'injury'].indexOf(e.ph) < 0 && !e.sr) m = Math.max(m, e.km || 0);
    }
    return inj ? m : recentNormalKm(log, ws);
  }
  function planLogLimit(profile, ws) {
    var log = profile.planLog;
    if (!log) return null;
    // هفته‌ی شروع ناقص (intro) مبنا نیست و پله‌ی رشد هم حساب نمی‌شه (فقط هفته‌های ثبت‌نشده پله دارن)
    // اگه تنها سابقه همون هفته‌ی شروعه (مثلاً بعد از دو-پیاده که مسافت نداره)، همون مبناست
    var anyFull = false;
    for (var q = 1; q <= PLAN_LOG_GAP_WEEKS; q++) { var eq = log[dateKey(addDays(ws, -7 * q))]; if (eq && eq.ph !== 'intro') { anyFull = true; break; } }
    var g = 1, miss = 0, okR = function (e) { return e && (e.ph !== 'intro' || !anyFull); };
    while (g <= PLAN_LOG_GAP_WEEKS && !okR(log[dateKey(addDays(ws, -7 * g))])) { if (!log[dateKey(addDays(ws, -7 * g))]) miss++; g++; }
    if (g > PLAN_LOG_GAP_WEEKS) return null;
    var e3 = [], e12 = [], s4 = 0, lg4 = 0;
    for (var i = 1; i <= 12; i++) {
      var e = log[dateKey(addDays(ws, -7 * i))];
      if (!okR(e)) continue;
      if (i >= g && i < g + 3) e3.push(e);
      if (i <= 4) { s4 = Math.max(s4, e.sv || 0); lg4 = Math.max(lg4, e.lg || 0); }
      if (e.ph !== 'race' && e.ph !== 'taper') e12.push(e);
    }
    if (!e3.length) return null;
    var mx = function (arr, f) { return arr.reduce(function (x, y) { return Math.max(x, y[f] || 0); }, 0); };
    // فقط هفته‌ی شروع ناقص ثبت شده: مبنا بیشترِ همون هفته و حجم فعلی‌ای که کاربر در فرم گفته (هفته‌ی ناقص به‌تنهایی خیلی کمه)
    var baseR = mx(e3, 'km');
    // (بعد از تغییر خودکار سطح، حجم فعلی پروفایل رو خود اپ نوشته، نه کاربر؛ اون موقع فقط همون هفته‌ی شروع مبناست)
    if (!anyFull && !profile.levelChange) baseR = Math.max(baseR, Number(profile.currentWeeklyKm) || 0);
    var steps = logGapSteps(ws, miss + 1);
    // برگشت به حجم عادیِ اخیر (بیشترین ۳ هفته‌ی تمرینی آخر، recentNormalKm) فقط بعد از تیپر، مسابقه، ریکاوری یا هفته‌ی مسابقه‌ی جانبی؛
    // نه بیشترین ۱۲ هفته، که می‌تونه هفته‌ی قدیمی یا غیرمعمول باشه (ممیزی v170: ۱۳ → ۶۴٫۵ کیلومتر بعد از ریکاوری)؛
    // وگرنه حجم هر هفته حداکثر ۱۰٪ بالای بیشترین ۳ هفته‌ی قبل (قبلاً با روزهای کم حجم هفته تا ۵۰٪ بالا و پایین می‌پرید؛ ممیزی موتور، F1)
    // برگشت بعد از آسیب و بعد از مسابقه (return) خودش تدریجیه و اینجا استثنا نیست؛ وگرنه آخرین پله تا ۳۰٪ می‌پرید
    // بعد از هفته‌ی سبکِ عادی (deload) نه: سه هفته‌ی اخیر خودش دو هفته‌ی قبل از اون رو داره و برگشت به همون سطح کافیه؛
    // وگرنه بعد از برگشت تدریجی از مسابقه، هفته‌ی بعد از deload یک‌باره به حجم قبل از مسابقه می‌پرید
    var LIGHT = ['taper', 'race', 'recovery'];
    // فقط هفته‌ی بلافاصله بعد از هفته‌ی سبک (نه هر سه هفته‌ای که یکی‌شون سبک بوده؛ با هفته‌ی سبکِ هر ۴ هفته این حد عملاً برداشته می‌شد)
    var afterLight = !!(e3[0] && (LIGHT.indexOf(e3[0].ph) >= 0 || e3[0].sr));
    var km = baseR * Math.pow(1.1, steps);
    if (afterLight) km = Math.max(km, preRaceKm(log, ws) || mx(e12, 'km'));
    return { km: km, v3: mx(e3, 'vert'), v12: mx(e12, 'vert'), s4: s4, s12: mx(e12, 'sv'), gap: g - 1,
      // حد لانگ‌ران: ۱۰٪ یا ۲ کیلومتر (هر کدوم بیشتر) بالای بلندترین دویدن ۴ هفته‌ی اخیر، برای هر هفته‌ی ثبت‌نشده یک پله (F3)
      lg: lg4 > 0 ? Math.max(lg4 * Math.pow(1.1, steps), lg4 + 2 * steps) : null };
  }
  // منوی کیفی اولترا با مرحله‌ی تپه هماهنگ می‌شه
  function adaptHillSpecs(specs, hp, goal, tier) {
    return specs.map(function (q) {
      if (q.type === 'longHills') {
        if (hp.stage === 0) return Q(tier === 'B' ? 'tempoMild' : 'steady', q.share);
        if (hp.stage === 1) return Q('longHills', q.share, { repMin: 2, repMax: 3 });
      }
      if (q.type === 'downhill') {
        if (hp.stage === 0 || hp.noDownhill) return Q(tier === 'B' ? 'tempoMild' : 'steady', Math.max(q.share, 0.05));
        if (hp.stage === 1) return Q('downhill', q.share, { maxReps: 5 });
      }
      return q;
    });
  }

  // menu: { quality: [...], long: {kind, share}, strides, hills, strength, doubles, vertFactor }
  function weekWorkouts(tier, level, w, deload, goal, period) {
    goal = goal || { category: 'general', type: 'none' };
    var ultra = goal.category === 'ultra';
    var plainLong = { kind: ultra ? 'ultra' : 'plain', share: 0 };
    if (tier === 'A') return { quality: [], long: plainLong, strides: false, vertFactor: 0.3 };
    if (tier === 'B') {
      // تمپوی ملایم + اینتروال خیلی کوتاه با استراحت طولانی؛ برای تریل به‌جای اون تپه‌ی کوتاه کنترل‌شده
      if (deload) return { quality: [Q('tempoMild', 0.06)], long: plainLong, strides: true, vertFactor: 0.4 };
      var q = [Q('tempoMild', 0.07)];
      var second = ultra ? (w % 2 ? Q('hillsB', 0.04) : null)
        : goal.category === 'general' ? [Q('shortint', 0.05, { rep: 200 }), Q('hillsB', 0.04), Q('shortint', 0.05, { rep: 400 })][w % 3]
        : (level >= 4 || w % 2 === 1 ? Q('shortint', 0.05, { rep: level >= 4 && w % 2 === 1 ? 400 : 200 }) : null);
      if (second) q.push(second);
      return { quality: q, long: plainLong, strides: true, vertFactor: 0.4 };
    }
    var key = rotationKey(goal);
    var rot = ROTATIONS[key];
    // اسپرینت سربالایی کوتاه: D و E هر دو هفته یک بار، C هر سه هفته یک بار (به‌جای استراید همون روز)
    var extra = tier === 'C' ? { strides: true, hills: !ultra } : { strides: true, hills: !ultra, strength: tier === 'E' ? 2 : (ultra ? 2 : 1), doubles: tier === 'E' };
    if (ultra && tier === 'C') extra.strength = 1;
    var TIER_RANK = { 0: 0, A: 1, B: 2, C: 3, D: 4, E: 5 };
    function pack(row, vf) {
      // مدلی که برای این گروه سنگینه (minTier) جایگزین خودش رو داره (مثلاً Watson فقط D و E؛ برای C همون Saltin)
      var q = row.q.map(function (x) { return x.minTier && TIER_RANK[tier] < TIER_RANK[x.minTier] ? x.alt : x; });
      var o = { quality: q, long: row.long || plainLong, vertFactor: vf };
      if (ultra) o.long = { kind: 'ultra', share: 0 };
      for (var k in extra) o[k] = extra[k];
      return o;
    }
    if (deload) {
      var dq = ultra ? [Q(goal.cls === 'flat' ? 'steady' : 'longHills', 0.04)] : (tier === 'C' ? [Q('speedFartlek', 0.05, { form: 'oneone' })] : [Q('reps', 0.04, { rep: 200 })]);
      return pack({ q: dq }, 0.5);
    }
    if (tier === 'C') return pack(rot[w % rot.length], Math.min(1, 0.5 + w * 0.05));
    // D و E
    if (period === 'base') {
      // مدار تپه‌ی Lydiard: فقط دوره‌ی پایه و فقط چند هفته (در منابع ۳ تا ۶ هفته)، به‌جای تکرار R:
      // با مسابقه‌ی تاریخ‌دار هفته‌های ۱، ۲، ۴ و ۵ برنامه؛ بدون تاریخ هفته‌های ۱ و ۲ هر چرخه‌ی ۱۲ هفته‌ای
      var lyd = goal && goal.date ? [1, 2, 4, 5].indexOf(w) >= 0 : [1, 2].indexOf(((w % 12) + 12) % 12) >= 0;
      var bq = ultra ? [Q('longHills', 0.05), Q('steady', 0.07)] : [lyd ? Q('hillCircuit', 0.05) : Q('reps', 0.05, { rep: w % 2 ? 400 : 200 }), Q(w % 3 === 2 ? 'progressive' : 'tempoRun', 0.08)];
      return pack({ q: bq }, 0.5);
    }
    if (period === 'peak' && PEAK[key]) return pack(PEAK[key][w % PEAK[key].length], 1);
    return pack(rot[w % rot.length], period === 'peak' ? 1 : 0.75);
  }

  // ---------- سازنده‌ی جلسات ----------
  function rpeLine(t) { return T('rpe.' + t); }
  function paceNote(label, range) { return range ? ' ' + label + ': ' + paceText(range) + '.' : ''; }
  // راهنمای شدت ایزی: بازه‌ی پیس (نه یک عدد) + ضربان هدف (اگه داریم)
  function easyGuide(zones) {
    if (!zones) return '';
    var out = '';
    if (zones.easy) out += T('guideLine.pace', { p: paceText(zones.easy) });
    if (zones.hrEasy) out += T('guideLine.hr', { a: zones.hrEasy[0], b: zones.hrEasy[1] });
    return out;
  }

  // ---------- گرم کردن و سرد کردن اختصاصی هر جلسه ----------
  // دسته‌ی جلسه (easy / long / tempo / interval / hills / light / race) و گروه سطح:
  //  basic (۰ تا ۳): ساده‌تر و آماده‌سازی تدریجی‌تر؛ mid (۴ تا ۶)؛ adv (۷ تا ۱۰): فشرده‌تر با drillهای تخصصی‌تر
  var WU_LEVEL = 5;
  function wuGroup(level) { return level <= 3 ? 'basic' : level <= 6 ? 'mid' : 'adv'; }
  var WU_JOG = { basic: [15, 15], mid: [12, 15], adv: [10, 12] };     // دقیقه دویدن آروم رو به افزایش
  var WU_STRIDES = { tempo: { basic: '3', mid: '3–4', adv: '4' }, interval: { basic: '4', mid: '4–6', adv: '6' } };
  var WU_COOL = { tempo: 10, interval: 12, hills: 12 };
  function rangeText(a, b) { return a === b ? String(a) : a + '–' + b; }
  // فاصله‌ی دویدن گرم و سرد کردن (کیلومتر)، برای حساب حجم جلسه
  function wuKmFor(level, pE) {
    var g = wuGroup(level), jog = (WU_JOG[g][0] + WU_JOG[g][1]) / 2;
    return round05((jog + WU_COOL.interval) * 60 / pE);
  }
  function warmupFor(cat, level, extra) {
    var g = wuGroup(level), lines = [], cool = [], min = null;
    var jog = T('wu.jog', { min: rangeText(WU_JOG[g][0], WU_JOG[g][1]) });
    if (cat === 'easy' || cat === 'long') {
      lines.push(T(g === 'basic' ? 'wu.easyBasic' : 'wu.easyJog'));
      if (cat === 'long' && g === 'adv') lines.push(T('wu.mobility'));
      if (cat === 'long') cool.push(T('wu.coolLong'));
      min = 10;
    } else if (cat === 'tempo') {
      lines.push(jog, T('wu.drills.tempo.' + g), T('wu.strides.tempo', { n: WU_STRIDES.tempo[g] }), T('wu.whyTempo'));
      cool.push(T('wu.cool', { min: WU_COOL.tempo }));
      min = WU_JOG[g][1] + 10;
    } else if (cat === 'interval' || cat === 'hills') {
      lines.push(jog, T('wu.drills.' + cat + '.' + g), T('wu.strides.' + cat, { n: WU_STRIDES.interval[g] }));
      if (g === 'adv') lines.push(T('wu.stridesAdv'));
      lines.push(T(cat === 'hills' ? 'wu.whyHills' : 'wu.whyInterval'));
      cool.push(T('wu.cool', { min: rangeText(10, 15) }));
      min = WU_JOG[g][1] + 12;
    } else if (cat === 'light') {
      lines.push(T('wu.light'), T('wu.lightStrides'));
      if (g !== 'basic') lines.splice(1, 0, T('wu.drills.tempo.' + g));
    } else if (cat === 'race') {
      var key = extra === 'short' ? 'raceShort' : extra === 'half' ? 'raceHalf' : 'raceLong';
      lines = T('wu.' + key).slice();
      cool.push(T('wu.raceCool'));
    }
    return { warmup: { lines: lines, min: min }, cooldown: cool.length ? { lines: cool } : null };
  }
  function attachWarmup(s, cat, level, extra) {
    var w = warmupFor(cat, level == null ? WU_LEVEL : level, extra);
    s.warmup = w.warmup; s.cooldown = w.cooldown; s.wuCat = cat;
    return s;
  }
  var QUALITY_CAT = {
    shortInt: 'interval', midInt: 'interval', longInt: 'interval', shortint: 'interval', reps: 'interval', speedFartlek: 'interval',
    thresholdInt: 'tempo', tempoRun: 'tempo', longTempo: 'tempo', mpInt: 'tempo', tempoMild: 'tempo',
    shortHills: 'hills', longHills: 'hills', hillsB: 'hills', downhill: 'hills', steady: 'light', longFartlek: 'light', progressive: 'light',
    kenyan: 'interval', saltin: 'interval', watson: 'interval', gerschler: 'interval', billat: 'interval', i6030: 'interval', cv: 'tempo', alternation: 'tempo', fastProg: 'tempo', hillCircuit: 'hills', subT: 'tempo'
  };

  function makeRunWalk(rw, factor, extraNote) {
    var runTotal = rw.runTotal * factor;
    var reps = Math.max(4, Math.round(runTotal / rw.run));
    var total = 10 + reps * (rw.run + rw.walk);
    return {
      type: 'runwalk', minutes: Math.round(total), km: null, hardKm: 0,
      target: T('s.min', { n: Math.round(total) }),
      steps: [T('s.runwalk.main', { reps: reps, run: rw.run, walk: rw.walk })],
      warmup: { lines: [T('s.runwalk.warm')], min: 5 }, cooldown: { lines: [T('s.runwalk.cool')] },
      how: T('s.runwalk.how') + (extraNote ? ' ' + extraNote : ''),
      talk: talkTest(), easyEffort: true
    };
  }

  // ---------- سطح ۰: از پیاده‌روی قدرتی تا ۱۵ دقیقه دویدن پیوسته ----------
  // هر مرحله: [ثانیه دویدن، ثانیه پیاده‌روی، تعداد تکرار]. مرحله‌ی آخر = ۱۵ دقیقه دویدن پیوسته (آمادگی سطح ۱)
  var ZERO_STAGES = [[20, 150, 6], [30, 120, 8], [60, 120, 8], [90, 120, 6], [120, 90, 6], [180, 90, 5], [420, 90, 2], [900, 0, 1]];
  var ZERO_FINAL = ZERO_STAGES.length - 1;
  // بازخورد هفتگی: «راحت» = دو مرحله جلو، «مناسب» یا بی‌جواب = یک مرحله، «سخت» = تکرار همون مرحله
  var ZERO_STEP = { easy: 2, ok: 1, hard: 0 };
  function zeroStage(profile, w) {
    var st = 0, ps = planStart(profile), log = profile.zeroWeeks || {};
    for (var i = 0; i < w; i++) {
      var f = log[dateKey(addDays(ps, i * 7))];
      st = Math.min(ZERO_FINAL, st + ZERO_STEP[(f && f.feel) || 'ok']);
    }
    return st;
  }
  function secText(sec) { return sec < 60 ? T('dur.s', { n: sec }) : T('dur.m', { n: Math.round(sec / 6) / 10 }); }
  function makeWalkRun(stage) {
    var S = ZERO_STAGES[stage], run = S[0], walk = S[1], reps = S[2];
    var main = stage === ZERO_FINAL ? T('zero.continuous')
      : T(stage === 0 ? 'zero.mainPower' : 'zero.main', { reps: reps, run: secText(run), walk: secText(walk) });
    return {
      type: 'walkrun', minutes: Math.round(10 + reps * (run + walk) / 60), km: null, hardKm: 0, stage: stage,
      target: T('s.min', { n: Math.round(10 + reps * (run + walk) / 60) }),
      steps: [main], warmup: { lines: [T('zero.warm')], min: 5 }, cooldown: { lines: [T('zero.cool')] },
      how: T('zero.how'), cheer: T('zero.cheer.' + stage), easyEffort: true
    };
  }

  function makeEasy(km, zones, note) {
    km = Math.max(2, round05(km));
    return attachWarmup({
      type: 'easy', km: km, hardKm: 0, target: T('s.km', { n: km }),
      steps: [T('s.easy', { km: km })],
      how: rpeLine('easy') + easyGuide(zones) + (note ? ' ' + note : ''),
      talk: talkTest(), easyEffort: true
    }, 'easy');
  }

  // روز دوجلسه‌ای (سطح ۹-۱۰): صبح ۶۰٪، عصر ۴۰٪، هر دو آسون
  function makeDouble(s) {
    var am = round05(s.km * 0.6), pm = round05(s.km - am);
    s.double = { am: am, pm: pm };
    s.variant = T('s.double.variant');
    s.target = T('s.double.target', { am: am, pm: pm });
    s.steps = [T('s.double.am', { n: am }), T('s.double.pm', { n: pm })].concat(s.steps.slice(1));
    s.how += T('s.double.how');
    return s;
  }

  function addStrides(s) {
    s.steps.push(T('s.strides'));
    s.strides = true;
    return s;
  }
  function addHills(s) {
    s.steps.push(T('s.hillSprints'));
    s.hills = true;
    return s;
  }
  // استراید سربالایی (مرحله‌ی ۰ تپه در تریل): کوتاه و کنترل‌شده، نه اسپرینت
  function addHillStrides(s) {
    s.steps.push(T('s.hillStrides'));
    s.hills = true; s.vert = (s.vert || 0) + 40;
    return s;
  }
  // سرازیری ملایم کوتاه برای آشنا کردن عضله با بار اکسنتریک (اثر تکرار: یک دوز کم از بعدی‌ها محافظت می‌کنه)
  function addDownStrides(s) {
    s.steps.push(T('s.downStrides'));
    s.descent = (s.descent || 0) + 30;
    return s;
  }
  function addStrength(s) {
    s.steps.push(T('s.strength'));
    s.strength = true;
    return s;
  }

  function makeTempo(mainKm, wuKm, zones, mild, ctx) {
    mainKm = Math.min(mild ? 6 : 12, Math.max(1.5, floor05(mainKm)));
    var half = wuKm / 2;
    var g = ctx ? repGuide(ctx, 0, mild ? [ctx.P.tRange[1], ctx.P.tRange[1] + 10] : ctx.P.tRange) : '';
    var main = mild && mainKm >= 3
      ? [T('s.tempo.mildMain', { a: floor05(mainKm / 2), b: round05(mainKm - floor05(mainKm / 2)), g: g })]
      : [T('s.tempo.main', { km: mainKm, g: g })];
    var s = {
      type: 'tempo', km: round05(mainKm + wuKm), hardKm: mainKm, target: T('s.km', { n: round05(mainKm + wuKm) }), mild: !!mild,
      steps: main,
      how: (mild ? T('s.tempo.mildHow') : rpeLine('tempo')) + (ctx ? paceBasis(ctx) : paceNote(T('lbl.pace'), zones && zones.tempo))
    };
    s.variant = mild ? T('s.tempo.vMild') : T('s.tempo.vT');
    return s;
  }

  // کروز اینتروال دنیلز: تکرارهای ۱٫۶ کیلومتری با پیس آستانه و ۱ دقیقه استراحت
  function makeCruise(mainKm, wuKm, zones) {
    var reps = Math.min(6, Math.max(2, Math.floor(mainKm / 1.6 + 1e-9)));
    var hardKm = round05(reps * 1.6), half = wuKm / 2;
    return {
      type: 'tempo', km: round05(hardKm + wuKm + reps * 0.2), hardKm: hardKm, cruise: true, variant: T('s.cruise.variant'),
      target: T('s.km', { n: round05(hardKm + wuKm + reps * 0.2) }),
      steps: [T('s.cruise.main', { reps: reps, rk: 1.6, g: '' })],
      how: rpeLine('tempo') + paceNote(T('lbl.paceT'), zones && zones.tempo)
    };
  }

  // اینتروال. kind: short (سطح ۳-۴: کوتاه با استراحت طولانی) | struct (سطح ۵-۶) | daniels (VO2max، سطح ۷+)
  function makeInterval(mainKm, wuKm, rep, zones, kind, ctx) {
    var maxReps = { 200: 12, 400: kind === 'short' ? 8 : 16, 800: 10, 1000: 8, 1200: 6 }[rep] || 10;
    var minReps = kind === 'short' ? 4 : 3;
    var reps = Math.min(maxReps, Math.max(minReps, Math.floor(mainKm * 1000 / rep + 1e-9)));
    var hardKm = reps * rep / 1000, half = wuKm / 2;
    var rI = ctx && ctx.P.I;
    var rest = kind === 'short' ? T('s.interval.restShort') :
      kind === 'daniels' ? ((ctx && restLike(ctx, rep, rI)) || T('s.interval.restDaniels')) :
      (rep <= 400 ? T('s.interval.rest90') : (rep === 800 ? T('s.interval.rest23') : T('s.interval.rest3')));
    var total = round05(hardKm + wuKm + reps * (rep >= 800 ? 0.3 : 0.2));
    var s = {
      type: 'interval', km: total, hardKm: hardKm, rep: rep, kind: kind || 'struct', target: T('s.km', { n: total }),
      steps: [T('s.interval.main', { reps: reps, rep: rep, rest: rest, g: ctx ? repGuide(ctx, rep, rI) : '' })],
      how: (kind === 'short' ? T('s.interval.shortHow') : rpeLine('interval')) +
        (ctx ? paceBasis(ctx) : paceNote(kind === 'daniels' ? T('lbl.paceI') : T('lbl.paceReps'), zones && zones.interval))
    };
    s.variant = kind === 'short' ? T('s.interval.vShort') : (kind === 'daniels' ? T('s.interval.vI') : null);
    return s;
  }

  // تکرار سرعتی دنیلز (R): ۲۰۰/۴۰۰ متر با ریکاوری کامل
  function makeReps(mainKm, wuKm, rep, zones, ctx) {
    var reps = Math.min(rep === 200 ? 12 : 8, Math.max(6, Math.floor(mainKm * 1000 / rep + 1e-9)));
    var hardKm = reps * rep / 1000, half = wuKm / 2;
    var total = round05(hardKm * 2 + wuKm);
    return {
      type: 'reps', km: total, hardKm: hardKm, rep: rep, variant: T('s.reps.variant'), target: T('s.km', { n: total }),
      steps: [T('s.reps.main', { reps: reps, rep: rep, g: ctx ? repGuide(ctx, rep, ctx.P.R) : '' })],
      how: rpeLine('reps') + (ctx ? paceBasis(ctx) : paceNote(T('lbl.paceR'), zones && zones.reps))
    };
  }

  function makeFartlek(mainKm, wuKm, zones) {
    var reps = Math.min(12, Math.max(4, Math.floor(mainKm / 0.4 + 1e-9)));
    var hardKm = round05(reps * 0.4), half = wuKm / 2;
    var total = round05(hardKm + wuKm + reps * 0.3);
    return {
      type: 'fartlek', km: total, hardKm: hardKm, target: T('s.km', { n: total }),
      steps: [T('s.fartlek.main', { reps: reps })],
      how: T('s.fartlek.how') + paceNote(T('lbl.paceFast'), zones && zones.tempo) + T('s.fartlekVsInterval')
    };
  }

  // ---------- کتابخانه‌ی تمرین‌های شدید ----------
  // پیس‌های مرجع (ثانیه بر کیلومتر) برای تبدیل زمان↔مسافت. با تایم‌تست از VDOT فعلی، بدون اون از ماراتن مرجع سطح.
  function refVdot(profile, level) {
    var fit = currentFitness(profile);
    if (fit) return fit.vdot;
    var m = LEVELS[level].marathon;
    var slow = m[1] === Infinity ? hms(6, 15) : m[1], fast = m[0] || hms(2, 8);
    return vdotFromRace(42.195, (slow + fast) / 2);
  }
  function paceSet(profile, level) {
    var v = refVdot(profile, level);
    var race = function (d) { return raceTimeFromVdot(v, d) / d; };
    var adj = clamp(Number(profile.easyAdjustSec) || 0, 0, EASY_ADJUST_MAX);
    var P = { vdot: v, known: !!currentFitness(profile), p5: race(5), p10: race(10), pHM: race(21.0975), pM: race(42.195),
      pT: paceAtPct(v, 0.88), pE: paceAtPct(v, 0.70) + adj,
      // همون بازه‌ای که صفحه‌ی فیتنس برای آستانه نشون می‌ده
      tRange: [paceAtPct(v, 0.90), paceAtPct(v, 0.86)],
      I: [paceAtPct(v, 1.0), paceAtPct(v, 0.96)], R: [paceAtPct(v, 0.98) - 18, paceAtPct(v, 0.98) - 12],
      // بدون رکورد، از سطح ۳ به بعد پیس‌ها از VDOT مرجع سطح «تخمینی» نشون داده می‌شن
      show: !!currentFitness(profile) || level >= PACE_LEVEL };
    // زمان هدف مسابقه‌ی اصلی (دنیلز): پیس‌های تمرینی از آمادگی فعلی می‌مونن؛ فقط پیس مسابقه‌ی همون مسافت
    // به سمت هدف می‌ره و حداکثر ۲ واحد VDOT جلوتر از آمادگی فعلی (هدف خیلی دور تمرین رو بیش از حد سخت نکنه)
    var tg = goalTarget(profile, level);
    if (tg && tg.vdot > v) {
      var gv = Math.min(tg.vdot, v + 2), k = RACE_PACE_KEY[tg.key];
      P[k] = raceTimeFromVdot(gv, tg.km) / tg.km;
      P.goal = { key: tg.key, vdot: gv, capped: gv < tg.vdot };
    }
    return P;
  }
  var RACE_PACE_KEY = { '5': 'p5', '10': 'p10', '21': 'pHM', '42': 'pM' };
  function goalTarget(profile, level) {
    var g = goalInfo(profile);
    if (!g.targetSec || !RACE_PACE_KEY[g.type] || level < PACE_LEVEL) return null;
    return { key: g.type, km: g.km, sec: g.targetSec, vdot: vdotFromRace(g.km, g.targetSec) };
  }

  function r1(x) { return Math.round(x * 10) / 10; }
  function round10(x) { return Math.round(x / 10) * 10; }
  function hoursText(min) {
    min = Math.round(min / 5) * 5;
    var h = Math.floor(min / 60), m = min % 60;
    return (h ? T('dur.h', { n: h }) : '') + (h && m ? T('dur.join') : '') + (m ? T('dur.m', { n: m }) : '');
  }
  // پیس از تایم‌تست واقعی، یا بدون اون «تخمینی» از سطح؛ نه در تمرین‌های تریل (اون‌جا RPE و زمان ملاکه)
  function showPace(ctx) { return ctx && ctx.P && ctx.P.show && !ctx.rpeOnly; }
  function estTag(ctx) { return ctx.P.known ? '' : T('rg.est'); }
  function paceHint(ctx, label, a, b) {
    if (!showPace(ctx)) return '';
    var P = I18N.pace, est = estTag(ctx);
    return b ? T('paceHint.two', { label: label, a: formatDuration(P(a)), b: formatDuration(P(b)), est: est }) : T('paceHint.one', { label: label, a: formatDuration(P(a)), est: est });
  }
  // زمان هدف هر تکرار از بازه‌ی پیس (ثانیه بر کیلومتر). ۲۰۰ تا ۴۰۰ متر: زمان عدد اصلیه و پیس مرجع؛
  // ۸۰۰ متر و بیشتر: پیس اصلیه، زمان کل تکرار و زمان هر دور پیست ۴۰۰ متری کنارش
  function repSec(m, pace) { return Math.round(pace * m / 1000); }
  function secRange(a, b) {
    return b < 100 ? T('rg.secs', { a: a, b: b }) : T('rg.clock', { a: formatDuration(a), b: formatDuration(b) });
  }
  function repGuide(ctx, m, r) {
    if (!showPace(ctx)) return '';
    var P = I18N.pace, pa = formatDuration(P(r[0])), pb = formatDuration(P(r[1])), est = estTag(ctx);
    if (!m) return T('rg.pace', { pa: pa, pb: pb, est: est });
    var t = secRange(repSec(m, r[0]), repSec(m, r[1]));
    if (m <= 400) return T('rg.timeFirst', { t: t, pa: pa, pb: pb, est: est });
    var lap = m >= 800 && m <= 2000 ? T('rg.lap', { a: repSec(400, r[0]), b: repSec(400, r[1]) }) : '';
    return T('rg.paceFirst', { t: t, pa: pa, pb: pb, lap: lap, est: est });
  }
  // استراحت هم‌اندازه‌ی تکرار، به عدد (گرد به ۵ ثانیه)
  function restLike(ctx, m, r) {
    if (!showPace(ctx)) return null;
    var sec = Math.round(repSec(m, (r[0] + r[1]) / 2) / 5) * 5;
    return T('rg.restJog', { t: sec < 100 ? T('rg.sec', { n: sec }) : T('rg.min', { t: formatDuration(sec) }) });
  }
  // خط مبنای پیس در جزئیات جلسه
  function paceBasis(ctx) {
    if (!showPace(ctx)) return '';
    return ctx.P.known ? T('rg.basisTest') : T('rg.basisEst');
  }
  function band(p) { return [p - 3, p + 3]; }
  function sess(type, variant, hardKm, totalKm, steps, how, extra) {
    var km = Math.max(round05(totalKm), round05(hardKm));
    var s = { type: type, variant: variant, km: km, hardKm: r1(hardKm), target: T('s.km', { n: km }), steps: steps, how: how };
    for (var k in extra) s[k] = extra[k];
    return s;
  }

  // ۵/۱۰ کیلومتر — اینتروال کوتاه: ۴۰۰ تا ۸۰۰ متر با پیس ۵ کیلومتر، استراحت برابر یا کمی بیشتر
  function makeShortInt(main, ctx, rep) {
    rep = rep || 400;
    var reps = clamp(Math.floor(main * 1000 / rep + 1e-9), 4, { 400: 16, 600: 12, 800: 10 }[rep] || 10);
    var hard = reps * rep / 1000, jog = hard * ctx.P.p5 / ctx.P.pE * 1.1;
    return sess('interval', T('s.shortInt.variant'), hard, hard + ctx.wu + jog,
      [T('s.shortInt.main', { reps: reps, rep: rep, g: repGuide(ctx, rep, band(ctx.P.p5)), rest: restLike(ctx, rep, band(ctx.P.p5)) || T('s.shortInt.rest') })],
      rpeLine('interval') + paceBasis(ctx),
      { rep: rep, kind: 'short5k' });
  }
  // اینتروال متوسط: ۱۰۰۰ تا ۱۶۰۰ متر با پیس بین ۵ تا ۱۰ کیلومتر، استراحت ۲ تا ۳ دقیقه
  function makeMidInt(main, ctx, rep) {
    rep = rep || 1000;
    var reps = clamp(Math.floor(main * 1000 / rep + 1e-9), 3, { 1000: 8, 1200: 6, 1600: 5 }[rep] || 6);
    var hard = reps * rep / 1000;
    return sess('interval', T('s.midInt.variant'), hard, hard + ctx.wu + reps * 0.4,
      [T('s.midInt.main', { reps: reps, rep: rep, g: repGuide(ctx, rep, [ctx.P.p5, ctx.P.p10]) })],
      rpeLine('interval') + paceBasis(ctx),
      { rep: rep, kind: 'mid' });
  }
  // فارتلک: پیوسته و بدون توقف (ریکاوری = دویدن آروم). فرم‌ها:
  //  oneone (۱ دقیقه تند/۱ دقیقه آروم)، pyramid (۱-۲-۳-۴-۳-۲-۱)، mona (مونا، سطح ۶+)، landmark (آزاد بر اساس نشونه‌های محیطی، سطح ۴+)
  // مونا (Steve Moneghetti، طراحی Chris Wardlaw): ۲×۹۰، ۴×۶۰، ۴×۳۰، ۴×۱۵ ثانیه حدود پیس ۵ کیلومتر،
  // با «شناور» هم‌طول هر تکه (جاگ نسبتاً سریع، بدون توقف) = ۲۰ دقیقه بخش اصلی
  function makeSpeedFartlek(main, ctx, form) {
    var pF = (ctx.P.p5 + ctx.P.p10) / 2, hardMin, recMin, step, variant, steps;
    var level = ctx.level || WU_LEVEL;
    if (form === 'mona' && level < 6) form = 'pyramid';
    if (form === 'landmark' && level < 4) form = 'oneone';
    if (form === 'mona') {
      var hardM = 600 / ctx.P.p5;  // ۱۰ دقیقه تند
      return sess('fartlek', T('s.speedFartlek.vMona'), hardM, hardM + 600 / (ctx.P.pE * 0.93) + ctx.wu,
        T('s.speedFartlek.monaSteps').slice(),
        T('s.speedFartlek.monaHow') + paceHint(ctx, T('lbl.pace5k'), ctx.P.p5) + T('s.fartlekVsInterval'),
        { form: 'mona' });
    }
    if (form === 'landmark') {
      var n = clamp(Math.round(main * ctx.P.p10 / 60 / 0.9), 6, 10), tot = clamp(30 + (n - 6) * 3, 30, 45);
      var hardL = n * 50 / ctx.P.p10;
      return sess('fartlek', T('s.speedFartlek.vLandmark'), hardL, (tot * 60 - n * 50) / ctx.P.pE + hardL + ctx.wu,
        [T('s.speedFartlek.landmark1', { min: tot, n: n }), T('s.speedFartlek.landmark2'), T('s.speedFartlek.landmark3')],
        T('s.speedFartlek.landmarkHow') + T('s.fartlekVsInterval'),
        { form: 'landmark' });
    }
    if (form === 'pyramid') {
      var full = main * pF / 60 >= 14;
      hardMin = full ? 16 : 9; recMin = full ? 6 : 4;
      step = full ? T('s.speedFartlek.pyramid') : T('s.speedFartlek.pyramidShort');
      variant = T('s.speedFartlek.vPyramid');
    } else {
      hardMin = clamp(Math.round(main * pF / 60), 6, 15); recMin = hardMin;
      step = T('s.speedFartlek.oneone', { n: hardMin });
      variant = T('s.speedFartlek.vOneone');
    }
    var hard = hardMin * 60 / pF;
    return sess('fartlek', variant, hard, hard + recMin * 60 / ctx.P.pE + ctx.wu, [step],
      T('s.fartlek.how') + paceHint(ctx, T('lbl.paceFast'), ctx.P.p5, ctx.P.p10) + T('s.fartlekVsInterval'),
      { form: form });
  }
  // تپه‌ی کوتاه: ۸ تا ۱۲ تکرار سرعتی حدود ۱۰۰ متر، برگشت با پیاده‌روی
  function makeShortHills(main, ctx) {
    var reps = clamp(Math.round(main / 0.1), 8, 12), hard = reps * 0.1;
    return sess('hills', T('s.shortHills.variant'), hard, ctx.wu + reps * 0.2,
      [T('s.shortHills.main', { reps: reps })],
      T('s.shortHills.how'),
      { vert: reps * 8 });
  }
  // نیمه‌ماراتن — اینتروال آستانه: ۳ تا ۴ × ۸ تا ۱۰ دقیقه، استراحت ۹۰ ثانیه تا ۲ دقیقه
  function makeThresholdInt(main, ctx) {
    var mm = main * ctx.P.pT / 60, reps = mm >= 32 ? 4 : 3, repMin = clamp(Math.round(mm / reps), 8, 10);
    var hard = reps * repMin * 60 / ctx.P.pT;
    return sess('tempo', T('s.thresholdInt.variant'), hard, hard + ctx.wu + reps * 0.3,
      [T('s.thresholdInt.main', { reps: reps, min: repMin, g: repGuide(ctx, 0, ctx.P.tRange) })],
      rpeLine('tempo') + paceBasis(ctx), { thresholdInt: true });
  }
  // اینتروال بلند: ۱۶۰۰ تا ۲۰۰۰ متر با پیس بین ۱۰ کیلومتر و نیمه‌ماراتن
  function makeLongInt(main, ctx, rep) {
    rep = rep || 1600;
    var reps = clamp(Math.floor(main * 1000 / rep + 1e-9), 3, rep >= 2000 ? 5 : 6), hard = reps * rep / 1000;
    return sess('interval', T('s.longInt.variant'), hard, hard + ctx.wu + reps * 0.4,
      [T('s.longInt.main', { reps: reps, rep: rep, g: repGuide(ctx, rep, [ctx.P.p10, ctx.P.pHM]) })],
      T('s.longInt.how') + paceBasis(ctx), { rep: rep, kind: 'long' });
  }
  // تمپوی پیوسته: ۲۰ تا ۴۰ دقیقه با پیس آستانه
  function makeTempoRun(main, ctx, maxMin) {
    var min = clamp(Math.round(main * ctx.P.pT / 60), 20, maxMin || 40), hard = min * 60 / ctx.P.pT;
    return sess('tempo', T('s.tempoRun.variant'), hard, hard + ctx.wu,
      [T('s.tempoRun.main', { min: min, g: repGuide(ctx, 0, ctx.P.tRange) })],
      rpeLine('tempo') + paceBasis(ctx));
  }
  // ماراتن — تمپوی پیوسته‌ی بلند: ۳۰ تا ۵۰ دقیقه با پیس آستانه یا کمی کندتر
  function makeLongTempo(main, ctx) {
    var p = ctx.P.pT + 8, min = clamp(Math.round(main * p / 60), 30, 50), hard = min * 60 / p;
    return sess('tempo', T('s.longTempo.variant'), hard, hard + ctx.wu,
      [T('s.longTempo.main', { min: min, g: repGuide(ctx, 0, [ctx.P.tRange[0], ctx.P.tRange[1] + 10]) })],
      T('s.longTempo.how') + paceBasis(ctx));
  }
  // اینتروال پیس ماراتن: ۳ تا ۵ کیلومتر با پیس دقیق ماراتن، استراحت کوتاه
  function makeMpInt(main, ctx) {
    var repKm = main >= 13 ? 5 : (main >= 10 ? 4 : 3), reps = clamp(Math.floor(main / repKm + 1e-9), 2, 4), hard = reps * repKm;
    return sess('tempo', T('s.mpInt.variant'), hard, hard + ctx.wu + (reps - 1),
      [T('s.mpInt.main', { reps: reps, km: repKm, j: 1, g: repGuide(ctx, repKm * 1000, band(ctx.P.pM)) })],
      T('s.mpInt.how') + paceBasis(ctx));
  }
  // فارتلک درازمدت: یک ران ۶۰ تا ۹۰ دقیقه‌ای با چند بخش ۱۰ دقیقه‌ای پیس ماراتن یا کمی سریع‌تر
  function makeLongFartlek(main, ctx, weeklyKm) {
    var dur = clamp(Math.round(weeklyKm * 1.2 / 5) * 5, 60, 90);
    var n = clamp(Math.floor(main * ctx.P.pM / 600 + 1e-9), 2, Math.floor(dur / 20));
    var hard = n * 600 / ctx.P.pM, easyKm = (dur - n * 10) * 60 / ctx.P.pE;
    return sess('fartlek', T('s.longFartlek.variant'), hard, hard + easyKm,
      [T('s.longFartlek.main', { dur: dur, n: n }), T('s.longFartlek.rest')],
      T('s.longFartlek.how') + paceHint(ctx, T('lbl.paceFastParts'), ctx.P.pM - 5, ctx.P.pM + 3) + T('s.fartlekVsInterval'), { minutes: null });
  }
  // تریل — تپه‌ی بلند: ۴ تا ۸ × ۵ تا ۱۰ دقیقه سربالایی مداوم با تلاش کنترل‌شده، پایین اومدن آروم
  function makeLongHills(main, ctx, o) {
    o = o || {};
    var pUp = ctx.P.pE * 1.35, mm = main * pUp / 60;
    var repMin = clamp(Math.round(mm / 6), o.repMin || 5, o.repMax || 10), reps = clamp(Math.round(mm / repMin), 4, o.repMax ? 6 : 8);
    var hard = reps * repMin * 60 / pUp, vert = round10(reps * repMin * 10);
    return sess('hills', T('s.longHills.variant'), hard, ctx.wu + hard * 2,
      [T('s.longHills.main', { reps: reps, min: repMin }), T('s.longHills.back')],
      T('s.longHills.how', { vert: vert }) + hillAccessNote(ctx),
      { vert: vert, rpeOnly: true });
  }
  function hillAccessNote(ctx) { var a = ctx.goal && ctx.goal.hillAccess; return a === 'short' || a === 'treadmill' ? T('s.hillAccess.' + a) : ''; }
  // تمرین فرود: تکرارهای کوتاه سرازیری کنترل‌شده برای عضلات چهارسر
  function makeDownhill(main, ctx, maxReps) {
    var reps = clamp(Math.round(main / 0.3), maxReps ? 4 : 6, maxReps || 10), hard = reps * 0.3;
    return sess('hills', T('s.downhill.variant'), hard, ctx.wu + reps * 0.6,
      [T('s.downhill.main', { reps: reps }), T('s.downhill.back')],
      T('s.downhill.how') + (ctx.goal && ctx.goal.hillAccess === 'treadmill' ? T('s.hillAccess.treadmill') : ''),
      { rpeOnly: true, descent: reps * 12 });
  }
  // تریل با مسیر نسبتاً تخت — دویدن استیدی بر اساس RPE
  function makeSteady(main, ctx) {
    var pS = ctx.P.pM + 12, min = clamp(Math.round(main * pS / 60), 20, 40), hard = min * 60 / pS;
    return sess('tempo', T('s.steady.variant'), hard, hard + 30 * 60 / ctx.P.pE,
      [T('s.steady.easy15'), T('s.steady.main', { min: min }), T('s.steady.easy15')],
      T('s.steady.how'),
      { rpeOnly: true });
  }
  // پراگرسیو (افزاینده): دویدن پیوسته که هر بخش تندتر از قبلیه: ۱۵ دقیقه آسون (گرم کردن)، بعد پیس ماراتن، بعد پیس آستانه، ۱۰ دقیقه آسون.
  // بخش سخت (ماراتن + آستانه) مثل بقیه‌ی جلسه‌های کیفی سهمی از حجم هفته‌ست؛ هر بخش ۱۰ تا ۲۰ دقیقه
  function makeProgressive(main, ctx) {
    var seg = clamp(Math.round(main * (ctx.P.pM + ctx.P.pT) / 2 / 60 / 2), 10, 20);
    var hard = seg * 60 / ctx.P.pM + seg * 60 / ctx.P.pT;
    return sess('tempo', T('s.progressive.variant'), hard, hard + 25 * 60 / ctx.P.pE,
      [T('s.progressive.easy15'), T('s.progressive.mp', { min: seg, g: repGuide(ctx, 0, band(ctx.P.pM)) }),
        T('s.progressive.t', { min: seg, g: repGuide(ctx, 0, ctx.P.tRange) }), T('s.progressive.cool')],
      T('s.progressive.how') + paceBasis(ctx), { progressive: true });
  }
  // ---------- مدل‌های تازه (مرحله‌ی ۱): فارتلک کنیایی/Saltin/Watson، Gerschler، ۳۰-۳۰، ۶۰-۳۰، CV ----------
  // بخش سخت هر جلسه سهمی از حجم هفته‌ست (مثل بقیه‌ی جلسه‌های کیفی)؛ تعداد تکرار از همون سهم، با کف و سقف هر مدل
  function onOff(main, ctx, pace, on, off, lo, hi) {
    var n = clamp(Math.round(main * pace / 60 / on), lo, hi);
    var hard = n * on * 60 / pace;
    return { n: n, hard: hard, total: hard + n * off * 60 / ctx.P.pE + ctx.wu };
  }
  // فارتلک کنیایی: تکه‌های ۲ یا ۳ دقیقه‌ای تند (حدود پیس ۱۰ کیلومتر) با ۱ دقیقه آروم، بدون توقف
  function makeKenyanFartlek(main, ctx, form) {
    var on = form === '2-1' ? 2 : 3, x = onOff(main, ctx, ctx.P.p10, on, 1, on === 2 ? 6 : 5, on === 2 ? 20 : 15);
    return sess('fartlek', T('s.kenyan.variant' + on), x.hard, x.total,
      [T('s.kenyan.main', { n: x.n, on: on, g: repGuide(ctx, 0, band(ctx.P.p10)) })], T('s.kenyan.how') + paceBasis(ctx), { form: form });
  }
  // Saltin: ۳ دقیقه تند (پیس I) + ۱ دقیقه جاگ، حداکثر ۶ بار
  function makeSaltin(main, ctx) {
    var pI = (ctx.P.I[0] + ctx.P.I[1]) / 2, x = onOff(main, ctx, pI, 3, 1, 3, 6);
    return sess('fartlek', T('s.saltin.variant'), x.hard, x.total,
      [T('s.saltin.main', { n: x.n, g: repGuide(ctx, 0, ctx.P.I) })], T('s.saltin.how') + paceBasis(ctx));
  }
  // Watson: ۴ دقیقه تند (حدود پیس ۱۰ کیلومتر) + ۱ دقیقه جاگ، حداکثر ۸ بار؛ فقط گروه D و E
  function makeWatson(main, ctx) {
    var x = onOff(main, ctx, ctx.P.p10, 4, 1, 4, 8);
    return sess('fartlek', T('s.watson.variant'), x.hard, x.total,
      [T('s.watson.main', { n: x.n, g: repGuide(ctx, 0, band(ctx.P.p10)) })], T('s.watson.how') + paceBasis(ctx));
  }
  // Gerschler: سه‌تایی‌های ۳۰ ثانیه تند (پیس I)؛ ریکاوری هر سه‌تایی ۱۵ ثانیه کمتر از قبلی، از ۹۰ تا حداقل ۱۵ ثانیه
  function makeGerschler(main, ctx) {
    var pI = (ctx.P.I[0] + ctx.P.I[1]) / 2, sets = clamp(Math.round(main * pI / 60 / 1.5), 2, 6), hard = sets * 1.5 * 60 / pI;
    var recs = []; for (var i = 0; i < sets; i++) recs.push(90 - 15 * i);
    var easyMin = recs.reduce(function (x, r) { return x + 3 * r; }, 0) / 60;
    return sess('interval', T('s.gerschler.variant'), hard, hard + easyMin * 60 / ctx.P.pE + ctx.wu,
      [T('s.gerschler.main', { g: repGuide(ctx, 0, ctx.P.I) }), T('s.gerschler.sets', { sets: sets, recs: recs.join(T('listSep')) })],
      T('s.gerschler.how') + paceBasis(ctx), { kind: 'gerschler' });
  }
  // ۳۰-۳۰ (Billat) و ۶۰-۳۰: تکه‌های پیس I با بخش خیلی آروم
  function makeOnOffI(main, ctx, on, off) {
    var pI = (ctx.P.I[0] + ctx.P.I[1]) / 2, x = onOff(main, ctx, pI, on / 60, off / 60, on === 30 ? 10 : 8, on === 30 ? 30 : 20);
    var k = on === 30 ? 'billat' : 'i6030';
    return sess('interval', T('s.' + k + '.variant'), x.hard, x.total,
      [T('s.' + k + '.main', { n: x.n, g: repGuide(ctx, 0, ctx.P.I) })], T('s.' + k + '.how') + paceBasis(ctx), { kind: k });
  }
  // CV: تکرارهای ۱ کیلومتری بین پیس آستانه و ۱۰ کیلومتر، ۲۰۰ متر جاگ؛ از سطح ۷ چند ۲۰۰ متری تند در آخر
  function makeCV(main, ctx) {
    var reps = clamp(Math.floor(main + 1e-9), 4, 7), hard = reps, extra = ctx.level >= 7;
    var steps = [T('s.cv.main', { reps: reps, g: repGuide(ctx, 1000, [ctx.P.p10, (ctx.P.tRange[0] + ctx.P.tRange[1]) / 2]) })];
    if (extra) { steps.push(T('s.cv.extra', { g: repGuide(ctx, 200, ctx.P.R) })); hard += 0.8; }
    return sess('interval', T('s.cv.variant'), hard, hard + reps * 0.2 + (extra ? 0.8 : 0) + ctx.wu, steps, T('s.cv.how') + paceBasis(ctx), { kind: 'cv' });
  }
  // ---------- مدل‌های تازه (مرحله‌ی ۲): ماراتن و نیمه‌ماراتن ----------
  // تناوب Canova: تکه‌های ۱ کیلومتری کمی تندتر از پیس ماراتن و ۱ کیلومتر «شناور» (بین پیس ماراتن و ایزی)، بدون توقف
  function makeAlternation(main, ctx) {
    var n = clamp(Math.round(main), 3, 8), pM = ctx.P.pM, pE = ctx.P.pE;
    var on = [(pM + ctx.P.tRange[1]) / 2, pM], fl = [pM + (pE - pM) / 3, pM + (pE - pM) * 2 / 3];
    return sess('tempo', T('s.alternation.variant'), n, n * 2 + ctx.wu,
      [T('s.alternation.main', { n: n, g: repGuide(ctx, 1000, on), f: repGuide(ctx, 0, fl) })], T('s.alternation.how') + paceBasis(ctx), { kind: 'alternation' });
  }
  // پروگرسیو تند Canova: ۲۰ تا ۴۰ دقیقه پیوسته، از حدود ۱۰۲٪ سرعت پیس ماراتن تا حدود ۱۰۸٪ در پایان
  function makeFastProgressive(main, ctx) {
    var pM = ctx.P.pM, a = pM / 1.02, b = pM / 1.08, min = clamp(Math.round(main * (a + b) / 2 / 60), 20, 40), hard = min * 60 / ((a + b) / 2);
    return sess('tempo', T('s.fastProg.variant'), hard, hard + ctx.wu,
      [T('s.fastProg.main', { min: min, a: repGuide(ctx, 0, band(a)), b: repGuide(ctx, 0, band(b)) })], T('s.fastProg.how') + paceBasis(ctx), { kind: 'fastProg' });
  }
  // ---------- مدل‌های تازه (مرحله‌ی ۳) ----------
  // مدار تپه‌ی Lydiard: هر دور حدود ۱۵ دقیقه؛ سربالایی با بانسینگ/فنری یا دویدن تند، پایین اومدن با جاگ، بعد چند دوی سرعت کوتاه روی زمین صاف
  function makeHillCircuit(main, ctx) {
    var laps = clamp(Math.round(main / 2), 1, 3), hard = laps * 1.5;
    return sess('hills', T('s.hillCircuit.variant'), hard, ctx.wu + laps * 3,
      [T('s.hillCircuit.lap', { laps: laps }), T('s.hillCircuit.up'), T('s.hillCircuit.flat')],
      T('s.hillCircuit.how'), { vert: laps * 60, kind: 'hillCircuit' });
  }
  // زیرآستانه‌ی تک‌جلسه‌ای (برداشت ساده از روش نروژی، بدون اندازه‌گیری لاکتات): تکرارهای ۶ دقیقه‌ای یا ۱ کیلومتری کمی کندتر از آستانه، ۶۰ ثانیه جاگ
  function makeSubThreshold(main, ctx, form) {
    var lo = ctx.P.tRange[1], r = [lo, lo + 10], pace = lo + 5, n, hard, step;
    if (form === 'km') { n = clamp(Math.round(main), 6, 10); hard = n; step = T('s.subT.km', { n: n, g: repGuide(ctx, 1000, r) }); }
    else { n = clamp(Math.round(main * pace / 60 / 6), 4, 6); hard = n * 6 * 60 / pace; step = T('s.subT.min', { n: n, g: repGuide(ctx, 0, r) }); }
    return sess('tempo', T('s.subT.variant'), hard, hard + n * 60 / ctx.P.pE + ctx.wu, [step], T('s.subT.how') + paceBasis(ctx), { kind: 'subT', form: form });
  }
  // سطح ۳-۴ تریل/عمومی: تپه‌ی کوتاه کنترل‌شده
  function makeHillsB(main, ctx) {
    var reps = clamp(Math.round(main / 0.12), 6, 8), hard = reps * 0.12;
    return sess('hills', T('s.hillsB.variant'), hard, Math.max(2, ctx.wu) + reps * 0.25,
      [T('s.hillsB.main', { reps: reps }), T('s.hillsB.back')],
      T('s.hillsB.how'), { vert: reps * 6 });
  }

  function makeQuality(spec, weeklyKm, ctx) {
    var main = weeklyKm * spec.share, s;
    switch (spec.type) {
      case 'shortInt': s = makeShortInt(main, ctx, spec.rep); break;
      case 'midInt': s = makeMidInt(main, ctx, spec.rep); break;
      case 'speedFartlek': s = makeSpeedFartlek(main, ctx, spec.form); break;
      case 'shortHills': s = makeShortHills(main, ctx); break;
      case 'thresholdInt': s = makeThresholdInt(main, ctx); break;
      case 'longInt': s = makeLongInt(main, ctx, spec.rep); break;
      case 'tempoRun': s = makeTempoRun(main, ctx, spec.max); break;
      case 'progressive': s = makeProgressive(main, ctx); break;
      case 'kenyan': s = makeKenyanFartlek(main, ctx, spec.form); break;
      case 'saltin': s = makeSaltin(main, ctx); break;
      case 'watson': s = makeWatson(main, ctx); break;
      case 'gerschler': s = makeGerschler(main, ctx); break;
      case 'billat': s = makeOnOffI(main, ctx, 30, 30); break;
      case 'i6030': s = makeOnOffI(main, ctx, 60, 30); break;
      case 'cv': s = makeCV(main, ctx); break;
      case 'alternation': s = makeAlternation(main, ctx); break;
      case 'fastProg': s = makeFastProgressive(main, ctx); break;
      case 'hillCircuit': s = makeHillCircuit(main, ctx); break;
      case 'subT': s = makeSubThreshold(main, ctx, spec.form); break;
      case 'longTempo': s = makeLongTempo(main, ctx); break;
      case 'mpInt': s = makeMpInt(main, ctx); break;
      case 'longFartlek': s = makeLongFartlek(main, ctx, weeklyKm); break;
      case 'longHills': s = makeLongHills(main, ctx, spec); break;
      case 'downhill': s = makeDownhill(main, ctx, spec.maxReps); break;
      case 'steady': s = makeSteady(main, ctx); break;
      case 'hillsB': s = makeHillsB(main, ctx); break;
      case 'tempoMild': s = makeTempo(main, ctx.wu, ctx.zones, true, ctx); break;
      case 'shortint': s = makeInterval(main, ctx.wu, spec.rep, ctx.zones, 'short', ctx); break;
      case 'reps': s = makeReps(main, ctx.wu, spec.rep, ctx.zones, ctx); break;
      default: s = makeTempoRun(main, ctx);
    }
    s.spec = spec; s.specWeekly = weeklyKm;
    attachWarmup(s, QUALITY_CAT[spec.type] || 'tempo', ctx.level);
    if (s.type === 'interval' || s.type === 'reps') s.how += T('s.intervalVsFartlek');
    return s;
  }

  // لانگ‌ران. kind: plain | tempo (بخش‌های تمپو) | mp (پایان با پیس ماراتن) | ultra (زمان روی پا + ارتفاع‌گیری)
  function makeLong(km, ctx, segKm, kind, opts) {
    opts = opts || {};
    var zones = ctx.zones;
    km = round05(km);
    if (kind === 'prog') {
      // لانگ‌ران پروگرسیو ملایم (Pfitzinger): کل مسیر کم‌کم تندتر، از ایزی تا حدود ۹۰٪ سرعت پیس ماراتن در ربع آخر؛ بخش سخت نداره
      var endP = ctx.P.pM / 0.9, sp = { type: 'long', km: round05(km), hardKm: 0, target: T('s.km', { n: round05(km) }), segKm: 0, kind: 'prog',
        steps: [T('s.long.progStart', { km: round05(km * 0.5) }), T('s.long.progMid'), T('s.long.progEnd', { km: round05(km * 0.25), g: repGuide(ctx, 0, band(endP)) })],
        how: T('s.long.progHow') + easyGuide(zones), talk: talkTest(), variant: T('s.long.vProg') };
      return attachWarmup(sp, 'long', ctx.level);
    }
    if (kind === 'ultra') {
      var vert = opts.vert || 0, g = ctx.goal || {};
      var tof = km * ctx.P.pE * 1.08 / 60 + vert * 0.06;
      var steps = [(opts.b2b === 'day2' ? T('s.ultraLong.day2Prefix') : '') + T('s.ultraLong.main', { km: km, time: hoursText(tof) })];
      if (vert) steps.push(T('s.ultraLong.vert', { vert: vert }));
      if ((g.ratio || 0) >= 35) steps.push(T('s.ultraLong.hike'));
      steps.push(T('s.ultraLong.fuel'));
      var how = T('s.ultraLong.how');
      if (g.terrain === 'technical') how += T('s.ultraLong.technical');
      if (opts.b2b === 'day2') how += T('s.ultraLong.day2How');
      if (ctx.zones && ctx.zones.hrEasy) how += T('guideLine.hr', { a: ctx.zones.hrEasy[0], b: ctx.zones.hrEasy[1] });
      var su = { type: 'long', km: km, hardKm: 0, target: vert ? T('s.ultraLong.targetVert', { km: km, vert: vert }) : T('s.km', { n: km }), segKm: 0, kind: 'ultra', vert: vert,
        steps: steps, how: how, talk: talkTest(), rpeOnly: true };
      su.variant = opts.b2b ? (opts.b2b === 'day2' ? T('s.ultraLong.vDay2') : T('s.ultraLong.vDay1')) : T('s.ultraLong.vTrail');
      if (opts.b2b) su.b2b = opts.b2b;
      return attachWarmup(su, 'long', ctx.level);
    }
    segKm = segKm > 0 && kind !== 'plain' ? Math.min(floor05(segKm), floor05(km * 0.4)) : 0;
    var st, extra = '';
    if (!segKm) {
      st = [T('s.long.plain', { km: km })];
      // آب همراه فقط وقتی مدت تخمینی از ۶۰ دقیقه بیشتره (نکته، نه قدم تمرین)
      if (km * ctx.P.pE / 60 > 60) extra = T('s.long.water');
    } else if (kind === 'ff' && segKm < 2) {
      // پایان تند کمتر از ۲ کیلومتر معنی نداره؛ و بالا بردنش بخش سخت رو از بودجه‌ی ۸۰/۲۰ موتور بیشتر می‌کرد (ممیزی v173): لانگ ساده
      segKm = 0; kind = 'plain';
      st = [T('s.long.plain', { km: km })];
      if (km * ctx.P.pE / 60 > 60) extra = T('s.long.water');
    } else if (kind === 'ff') {
      // پایان تند: ۲ تا ۵ کیلومتر آخر بین پیس ماراتن و آستانه (Hansons و دیگران)
      segKm = Math.min(segKm, 5);
      st = [T('s.long.easyKm', { km: round05(km - segKm) }), T('s.long.ffEnd', { km: segKm, g: repGuide(ctx, 0, [ctx.P.tRange[0], ctx.P.pM]) })];
    } else if (kind === 'mp') {
      st = [T('s.long.easyKm', { km: round05(km - segKm) }), T('s.long.mpEnd', { km: segKm }), T('s.long.mpFuel')];
      extra = paceNote(T('lbl.paceMarathon'), zones && zones.marathon);
    } else {
      var half = floor05(segKm / 2);
      st = segKm >= 3
        ? [T('s.long.easyKm', { km: round05((km - segKm) / 2) }), T('s.long.tempoSplit', { a: half, b: round05(segKm - half), j: 1 }), T('s.long.restEasy', { km: km })]
        : [T('s.long.easyKm', { km: round05(km - segKm) }), T('s.long.lastTempo', { km: segKm })];
      extra = paceNote(T('lbl.paceTempoPart'), zones && zones.tempo);
    }
    var s = {
      type: 'long', km: km, hardKm: segKm, target: T('s.km', { n: km }), segKm: segKm, kind: segKm ? kind : 'plain',
      steps: st,
      how: rpeLine('long') + easyGuide(zones) + extra,
      talk: talkTest()
    };
    if (segKm) s.variant = kind === 'mp' ? T('s.long.vMp') : kind === 'ff' ? T('s.long.vFf') : T('s.long.vTempo');
    return attachWarmup(s, 'long', ctx.level);
  }

  function makeRest(note) {
    return {
      type: 'rest', km: null, hardKm: 0, target: '—',
      steps: [T('s.rest')],
      how: note || ''
    };
  }

  function makeRace(profile, ctx, level) {
    var race = raceInfo(profile), g = race.goal, fit = currentFitness(profile);
    if (g.type === 'ultra') {
      var how = T('s.race.ultraHow');
      if (fit) {
        // تخمین خیلی تقریبی: هر ۱۰۰ متر صعود ≈ ۱ کیلومتر مسافت معادل، به‌علاوه‌ی ضریب زمین
        var eq = g.km + g.gain / 100, tf = { technical: 1.15, trail: 1.08, gravel: 1.02, mixed: 1.08 }[g.terrain] || 1.08;
        how += T('s.race.ultraEst', { time: hoursText(riegel(fit.entry.timeSec, fit.entry.distanceKm, eq) * tf / 60), km: Math.round(eq) });
      }
      return attachWarmup({ type: 'race', km: round05(g.km), hardKm: round05(g.km), target: goalLabel(g), vert: g.gain, rpeOnly: true,
        steps: T('s.race.ultraSteps').slice(),
        how: how }, 'race', level, 'long');
    }
    var d = RACE_DISTANCES[g.type];
    var steps = T('s.race.steps').slice();
    var h = T('s.race.how');
    // Riegel تا نیمه‌ماراتن خوبه ولی ماراتن رو خوش‌بینانه پیش‌بینی می‌کنه (Vickers & Vertosick 2016، BMC Sports Sci Med Rehabil 8:26)
    if (fit) h += T('s.race.pred', { time: formatDuration(riegel(fit.entry.timeSec, fit.entry.distanceKm, d)) }) + (d >= 42 ? T('s.race.predMarathon') : '');
    if (level <= 1) h += T('s.race.runwalk');
    var rk = level <= 1 ? 'long' : (g.type === '5' || g.type === '10') ? 'short' : g.type === '21' ? 'half' : 'long';
    return attachWarmup({ type: 'race', km: round05(d), hardKm: round05(d), target: RACE_LABELS[g.type], steps: steps, how: h }, 'race', level, rk);
  }

  // ---------- مسابقه‌های فرعی ----------
  // کنار هدف اصلی، چند مسابقه‌ی دیگه (profile.races). فاز و حجم هفته‌ها فقط از هدف اصلی میاد؛
  // مسابقه‌ی فرعی فقط چند روز قبل و بعدش رو تنظیم می‌کنه: روز مسابقه، چند روز سبک قبلش، ریکاوری بعدش.
  var MAX_RACES = 10;
  function otherRaces(profile) {
    var main = raceInfo(profile), mk = main ? dateKey(main.date) : null;
    return (profile.races || []).filter(function (r) { return r && r.date && Number(r.km) > 0 && r.date !== mk; })
      .map(function (r) { return { id: r.id, name: r.name || '', km: Number(r.km), key: r.date, date: parseDate(r.date), result: r.result || null,
        kind: r.kind === 'test' ? 'test' : 'race', mode: r.mode === 'train' ? 'train' : 'race', source: r.source === 'coach' ? 'coach' : 'self' }; })
      .sort(function (a, b) { return a.key < b.key ? -1 : a.key > b.key ? 1 : 0; });
  }
  // روزهای سبک قبل و روزهای ریکاوری بعد از مسابقه‌ی فرعی، بر اساس مسافت
  function sideRaceWindow(km) {
    return { pre: km <= 10 ? 2 : km <= 21.1 ? 3 : 5, post: km <= 5 ? 1 : km <= 10 ? 2 : km <= 21.1 ? 4 : km <= 42.2 ? 7 : Math.ceil(km / 6) };
  }
  // ---------- اهداف فرعی (مسابقه یا تایم‌تست) کنار مسابقه‌ی اصلی ----------
  // مسابقه‌ی اصلی ستون برنامه‌ست؛ هدف فرعی فقط روزهای اطرافش رو تنظیم می‌کنه:
  // تیپر کوچک (pre روز، حجم cut کمتر، جلسه‌ی تیزکننده می‌مونه؛ light روز آخر آسون) و ریکاوری (post روز بدون جلسه‌ی شدید؛ rest روز اول خیلی سبک).
  // تیپر کامل حدود دو هفته با ۴۰ تا ۶۰٪ کاهش حجمه (Bosquet 2007)؛ تیپر کوچک عمداً خفیف‌تره تا آمادگی مسابقه‌ی اصلی قطع نشه (قاعده‌ی مربی‌گری).
  function miniTaper(km) {
    var w = sideRaceWindow(km);
    if (km <= 5) return { pre: 7, cut: 0.12, post: 2, light: w.pre, rest: w.post };
    if (km <= 10) return { pre: 7, cut: 0.15, post: 3, light: w.pre, rest: w.post };
    if (km <= 21.1) return { pre: 10, cut: 0.2, post: 6, light: w.pre, rest: w.post };
    if (km <= 42.2) return { pre: 14, cut: 0.28, post: 14, light: w.pre, rest: w.post };
    return { pre: 14, cut: 0.3, post: Math.max(14, Math.ceil(km / 4)), light: w.pre, rest: w.post };
  }
  // دو هفته‌ی آخر قبل از مسابقه‌ی اصلی (تیپر): مسابقه یا رکوردگیری فرعی گذاشته نمی‌شه
  var SIDE_BLOCK_DAYS = 14;
  function sideBlocked(profile, r) {
    var main = raceInfo(profile);
    if (!main) return false;
    var gap = daysBetween(r.date, main.date);
    return gap >= 0 && gap < SIDE_BLOCK_DAYS;
  }
  // لانگ‌ران‌های کلیدی برنامه‌ی اصلی (بدون اهداف فرعی): حداقل ۹۰٪ بلندترین لانگ‌ران، در ۸ هفته‌ی آخر قبل از مسابقه
  function keyLongRuns(profile, now) {
    var main = raceInfo(profile);
    if (!main || main.date <= now) return [];
    var base = Object.assign({}, profile, { races: [] }), longs = [];
    var from = weekStart(now > parseDate(profile.startDate) ? now : parseDate(profile.startDate));
    for (var ws = from; ws <= main.date; ws = addDays(ws, 7)) {
      buildWeek(base, ws).days.forEach(function (d) { if (d.type === 'long' && d.km) longs.push({ date: parseDate(d.date), km: d.km }); });
    }
    var peak = longs.reduce(function (m, x) { return Math.max(m, x.km); }, 0);
    return longs.filter(function (x) { return x.km >= peak * 0.9 && x.date > now && daysBetween(x.date, main.date) <= 56; });
  }
  // آمادگی برای مسافت یک مسابقه (هدف فرعی): حجم هفتگی و بلندترین دویدنی که برنامه تا هفته‌ی قبل از مسابقه بهش می‌رسه
  // (از ۴ هفته‌ی قبل تا هفته‌ی قبل از مسابقه، حداکثر ۲۶ هفته جلوتر) در برابر PLAN_NEEDS همون مسافت
  // (حداقل حجم اوج و لانگ‌ران برنامه‌های مبتدی دنیلز و هیگدن برای تموم کردن راحت ماراتن).
  // فقط مسافت‌های بیشتر از ۳۰ کیلومتر (تصمیم مالک محصول)، با حداقل‌های ماراتن (نزدیک‌ترین مسافت استاندارد بلندتر برای ۳۰ تا ۴۲ کیلومتر؛
  // اولترا: حداقل‌های ماراتن). خروجی null (آماده یا نامعلوم) یا { key, needKm, needLong, peakKm, peakLong }
  var EARLY_MIN_KM = 30;
  function raceReadiness(profile, km, date, today) {
    if (!profile || isWalk(profile) || !(km >= 21)) return null;
    var d = typeof date === 'string' ? parseDate(date) : date;
    if (!d || d < today) return null;
    // نیمه‌ماراتن هم (ممیزی موتور، F5): سطح‌های پایین تا روز مسابقه به لانگ‌ران ۱۸ کیلومتری نمی‌رسن
    var key = km > EARLY_MIN_KM ? '42' : '21', need = PLAN_NEEDS[key];
    var base = Object.assign({}, profile, { races: (profile.races || []).filter(function (r) { return r && r.date !== dateKey(d); }) });
    var raceWs = weekStart(d), from = addDays(weekStart(today), -28), last = addDays(raceWs, -7);
    if (last > addDays(weekStart(today), 26 * 7)) return null;   // خیلی دور: برنامه هنوز فرصت داره
    var start = parseDate(profile.startDate), peakKm = 0, peakLong = 0;
    for (var ws = from; ws <= last; ws = addDays(ws, 7)) {
      if (addDays(ws, 6) < start) continue;
      var w = buildWeek(base, ws);
      if (w.phase && w.phase.key === 'intro') { peakKm = Math.max(peakKm, w.volumeTarget || 0); }
      else peakKm = Math.max(peakKm, w.totalKm || 0);
      w.days.forEach(function (x) { if (x.type !== 'race' && x.km) peakLong = Math.max(peakLong, x.km); });
    }
    if (peakKm >= need.km && peakLong >= need.long) return null;
    // جلسه‌های دو و پیاده مسافت ندارن: برنامه هنوز دویدن پیوسته نداره (rw)
    return { key: key, km: km, needKm: need.km, needLong: need.long, peakKm: round05(peakKm), peakLong: round05(peakLong), rw: !(peakKm > 0) };
  }
  // کارت «زوده» برای مسابقه‌ی فرعی نزدیک (تا ۳۵ روز) که برنامه تا اون روز به حداقل‌های استاندارد مسافتش نمی‌رسه
  function earlyRace(profile, today) {
    if (!profile || isWalk(profile)) return null;
    var tk = dateKey(today);
    // هدف اصلی (بیشتر از ۳۰ کیلومتر) هم، کنار مسابقه‌های فرعی
    var main = raceInfo(profile), all = otherRaces(profile).filter(function (r) { return r.kind === 'race'; });
    if (main) all.push({ id: 'main', km: main.km, key: dateKey(main.date), date: main.date, name: null, main: true });
    // مسابقه‌ی اصلی از همون موقع انتخاب هدف (تا ۲۶ هفته‌ی جلوتر، حد raceReadiness)؛ فرعی‌ها ۳۵ روز آخر (ممیزی موتور، F5)
    var list = all.filter(function (r) { return r.key >= tk && (r.main || daysBetween(today, r.date) <= 35); }).sort(function (a, b) { return a.key < b.key ? -1 : 1; });
    for (var i = 0; i < list.length; i++) {
      var r = list[i], rd = raceReadiness(profile, r.km, r.date, today);
      if (rd) return Object.assign(rd, { id: r.id, raceKey: r.key, name: r.name, main: !!r.main, daysTo: Math.round(daysBetween(today, r.date)),
        seen: (profile.earlyRaceSeen || []).indexOf(r.key + '|' + r.km) >= 0 });
    }
    return null;
  }
  function seenEarlyRace(profile, today) {
    var r = earlyRace(profile, today);
    if (!r) return false;
    profile.earlyRaceSeen = (profile.earlyRaceSeen || []).concat([r.raceKey + '|' + r.km]).slice(-10);
    return true;
  }
  // بررسی یک هدف فرعی پیش از اضافه شدن: block = در دو هفته‌ی آخر (اضافه نمی‌شه)، issues = هشدار با پیشنهاد جایگزین
  // r: { id, km, date (Date یا yyyy-mm-dd), mode }
  function sideCheck(profile, r, opt) {
    opt = opt || {};
    var now = opt.now || parseDate(dateKey(new Date()));
    var d = typeof r.date === 'string' ? parseDate(r.date) : r.date, km = Number(r.km), main = raceInfo(profile);
    var out = { block: false, issues: [] }, mt = miniTaper(km);
    if (main) {
      var gap = daysBetween(d, main.date);
      if (gap >= 0 && gap < SIDE_BLOCK_DAYS) { out.block = true; out.issues.push({ code: 'taperBlock', days: gap }); }
      else if (gap > 0) {
        var min = km >= 42 ? 56 : km >= 21 && main.km >= 42 ? 28 : 0;
        if (min && gap < min) out.issues.push({ code: 'spacing', days: gap, min: min });
      } else if (-gap < 14 && main.km >= 21) out.issues.push({ code: 'afterMain', days: -gap });
    }
    if (!out.block && r.mode !== 'train') {
      var K = opt.keyLongs || keyLongRuns(profile, now);
      // ۵ و ۱۰ کیلومتر: لانگ‌ران داخل تیپر کوچک فقط کمی کوتاه می‌شه؛ تداخل فقط با روزهای خیلی سبک قبل و ریکاوری اول.
      // نیمه و بیشتر: کل تیپر کوچک و ریکاوری
      var from = addDays(d, -(km <= 10 ? mt.light : mt.pre)), to = addDays(d, km <= 10 ? mt.rest : mt.post);
      var hit = K.filter(function (k) { return k.date >= from && k.date <= to; })[0];
      if (hit) out.issues.push({ code: 'keyLong', date: dateKey(hit.date), km: hit.km });
    }
    otherRaces(profile).forEach(function (o) {
      if (o.id === r.id || !o.date) return;
      var first = o.date < d ? o : null, gapO = Math.abs(daysBetween(o.date, d));
      var need = first ? miniTaper(o.km).post + mt.light : mt.post + miniTaper(o.km).light;
      if (gapO < need) out.issues.push({ code: 'overlap', id: o.id, name: sideRaceLabel(o), days: gapO });
    });
    // آمادگی: برنامه تا روز مسابقه به حداقل‌های استاندارد این مسافت نمی‌رسه (عوض کردن تاریخ با چند هفته معمولاً حلش نمی‌کنه، پس در جست‌وجوی تاریخ جایگزین نیست)
    if (!out.block && !opt.noSuggest) {
      var rd = raceReadiness(profile, km, d, now);
      if (rd) out.issues.push(Object.assign({ code: 'early' }, rd));
    }
    out.ok = !out.issues.length;
    if (!out.ok && !opt.noSuggest && out.issues.some(function (i) { return i.code !== 'early'; })) {
      var K2 = opt.keyLongs || keyLongRuns(profile, now);
      // در دو هفته‌ی آخر: فقط تاریخ‌های زودتر (هدف فرعی معمولاً برای سنجیدن آمادگی قبل از مسابقه‌ی اصلیه)
      (out.block ? [-7, -14, -21, -28, -35, -42] : [-7, 7, -14, 14, -21, 21, -28, 28]).some(function (off) {
        var c = addDays(d, off);
        if (c <= now) return false;
        if (sideCheck(profile, Object.assign({}, r, { date: c }), { now: now, keyLongs: K2, noSuggest: true }).ok) { out.suggest = dateKey(c); return true; }
        return false;
      });
    }
    return out;
  }
  function raceDistLabel(km) {
    for (var k in RACE_DISTANCES) if (Math.abs(RACE_DISTANCES[k] - km) < 0.15) return RACE_LABELS[k];
    return T('s.km', { n: km });
  }
  function sideRaceLabel(r) { return (r.name ? r.name + T('progress.sep') : '') + raceDistLabel(r.km); }
  function makeSideRace(profile, r, level) {
    var fit = currentFitness(profile), h = T(r.mode === 'train' ? 's.race2.howTrain' : r.kind === 'test' ? 's.race2.howTest' : 's.race2.how');
    if (fit) h += T('s.race.pred', { time: formatDuration(riegel(fit.entry.timeSec, fit.entry.distanceKm, r.km)) }) + (r.km >= 42 ? T('s.race.predMarathon') : '');
    if (level <= 1) h += T('s.race.runwalk');
    var rk = level <= 1 || r.km > 21.2 ? 'long' : r.km <= 10 ? 'short' : 'half';
    return attachWarmup({ type: 'race', side: true, km: round05(r.km), hardKm: round05(r.km), target: sideRaceLabel(r), steps: T('s.race.steps').slice(), how: h }, 'race', level, rk);
  }
  function applySideRaces(profile, s, date, races, ctx, rw, level) {
    if (s.type === 'race' || s.type === 'none') return s; // روز مسابقه‌ی اصلی دست نمی‌خوره
    // هدف فرعی در دو هفته‌ی آخر قبل از مسابقه‌ی اصلی اعمال نمی‌شه (تیپر اصلی مقدمه)
    races = races.filter(function (x) { return !sideBlocked(profile, x); });
    var i, r, diff, w, mt;
    for (i = 0; i < races.length; i++) if (daysBetween(date, races[i].date) === 0) return makeSideRace(profile, races[i], level);
    if (s.type === 'rest' || s.type === 'walkrun') return s;
    for (i = 0; i < races.length; i++) {
      r = races[i]; diff = daysBetween(date, r.date); w = sideRaceWindow(r.km); mt = miniTaper(r.km);
      // «به‌عنوان تمرین»: بدون تیپر؛ فقط روز قبل و بعدش جلسه‌ی شدید نیست
      if (r.mode === 'train') {
        if (Math.abs(diff) === 1 && isHard(s.type)) return rw ? makeRunWalk(rw, 0.7, T('s.race2.trainAround', { race: sideRaceLabel(r) })) : makeEasy(Math.min(s.km || 5, 8), ctx.zones, T('s.race2.trainAround', { race: sideRaceLabel(r) }));
        continue;
      }
      // تیپر کوچک: روزهای قبل از «light» حجم کمی کمتر، جلسه‌ی کیفی با همون نوع (تیزکننده) ولی کوتاه‌تر
      if (diff > w.pre && diff <= mt.pre) {
        var tn = T('s.race2.mini', { race: sideRaceLabel(r) }), f = 1 - mt.cut;
        if (rw) return makeRunWalk(rw, f, tn);
        if (s.type === 'long') { var lg = makeLong(s.km * f, ctx, (s.segKm || 0) * f, s.kind || 'plain', { vert: s.vert ? round10(s.vert * f) : 0 }); lg.how = tn + ' ' + lg.how; return lg; }
        if (s.spec) { var q = makeQuality(s.spec, s.specWeekly * f, ctx); q.how = tn + ' ' + q.how; return q; }
        if (s.type === 'easy' && s.km) { var ez = makeEasy(s.km * f, ctx.zones, tn); if (s.strides) addStrides(ez); return ez; }
        return s;
      }
      // بعد از روزهای خیلی سبک تا آخر ریکاوری: جلسه‌ی شدید نیست، لانگ‌ران کوتاه‌تر (بعد از نیمه و بیشتر)
      if (diff < -w.post && -diff <= mt.post) {
        var rn = T('s.race2.post', { race: sideRaceLabel(r) });
        if (rw) return isHard(s.type) && s.type !== 'long' ? makeRunWalk(rw, 0.8, rn) : s;
        if (s.type === 'long' && r.km >= 21) return makeLong(s.km * 0.75, ctx, 0, s.kind === 'ultra' ? 'ultra' : 'plain', { vert: s.vert ? round10(s.vert * 0.75) : 0 });
        if (isHard(s.type) && s.type !== 'long') return makeEasy((s.km || 5) * 0.8, ctx.zones, rn);
        return s;
      }
      if (diff > 0 && diff <= w.pre) {
        var note = T('s.race2.pre', { race: sideRaceLabel(r) });
        if (diff === 1 && r.km >= 21) return makeRest(T('s.taper.dayBefore'));
        if (rw) return makeRunWalk(rw, diff === 1 ? 0.5 : 0.7, note);
        if (diff === 1) { var e = makeEasy(Math.min(s.km || 4, 4), ctx.zones, note); e.steps.push(T('s.taper.raceStrides')); return e; }
        if (isHard(s.type)) return makeEasy(Math.min((s.km || 5) * 0.7, r.km <= 10 ? 8 : 10), ctx.zones, note);
        return s;
      }
      if (diff < 0 && -diff <= w.post) {
        var pn = T('s.race2.post', { race: sideRaceLabel(r) });
        if (diff === -1 && r.km >= 21) return makeRest(pn);
        if (rw) return isHard(s.type) ? makeRunWalk(rw, 0.6, pn) : s;
        if (isHard(s.type)) return makeEasy((s.km || 5) * 0.6, ctx.zones, pn);
        return s;
      }
    }
    return s;
  }

  // ---------- آسیب تأییدشده (با نظر پزشک یا فیزیوتراپ) و بازگشت تدریجی ----------
  // profile.injuries: [{ id, area, label, start, stopUntil (پایان توقف دویدن طبق نظر متخصص), returnDate (تقریبی، اختیاری), setbacks: [تاریخ] }]
  // دوره‌ی توقف: هیچ دویدنی؛ روزهای تمرین = جایگزین کم‌فشار طبق نظر متخصص.
  // بازگشت: مرحله‌های دویدن و پیاده‌روی متناوب، یک روز در میون و حداکثر ۳ جلسه در هفته؛ هر هفته‌ی بدون درد یک مرحله جلو، هر هفته با درد
  // یک مرحله عقب (پیشرفت بر اساس معیار درد، نه زمان ثابت؛ مثل پروتکل‌های بازگشت بعد از آسیب استرسی استخوان: Warden 2014، Tenforde 2023).
  // بعد از دویدن پیوسته‌ی ۳۰ دقیقه: حجم هفتگی از ۵۰ تا ۷۰٪ حجم قبلی (بسته به طول توقف) و هر هفته حداکثر ۱۰٪ بیشتر؛ دو هفته‌ی اول بدون تمرین شدید.
  // توقف کوتاه‌تر = شروع از مرحله‌ی بالاتر (افت آمادگی بعد از ۲ تا ۴ هفته توقف قابل توجه می‌شه: Mujika & Padilla 2000).
  var RTR = [[1, 2, 8], [2, 2, 6], [3, 1.5, 5], [5, 1, 4], [8, 1, 3], [20, 0, 1], [30, 0, 1]];
  var RTR_LAST = RTR.length - 1;
  function injuryAt(profile, date) {
    var dk = dateKey(date), best = null;
    (profile.injuries || []).forEach(function (j) { if (j && j.start && j.stopUntil && j.start <= dk && (!best || j.start > best.start)) best = j; });
    return best;
  }
  function rtrStart(inj) {
    var lay = daysBetween(parseDate(inj.start), parseDate(inj.stopUntil));
    return lay <= 7 ? { p: 5, f: 0.7 } : lay <= 21 ? { p: 3, f: 0.6 } : { p: 0, f: 0.5 };
  }
  function rampWeeks(f0) { return Math.ceil(Math.log(1 / f0) / Math.log(1.1) - 1e-9); }
  // مرحله‌ی هر روز: off (توقف) | return (مرحله‌ی p از RTR) | ramp (هفته‌ی k برگشت حجم) | null
  function injuryPhase(profile, date) {
    var inj = injuryAt(profile, date);
    if (!inj) return null;
    var stop = parseDate(inj.stopUntil);
    if (date < stop) return { phase: 'off', inj: inj, until: inj.stopUntil };
    var st = rtrStart(inj), p = st.p, wk0 = weekStart(stop), W = Math.floor(daysBetween(wk0, weekStart(date)) / 7);
    var sb = (inj.setbacks || []).map(parseDate);
    for (var j = 0; j < W; j++) {
      var a = addDays(wk0, j * 7), b = addDays(a, 6);
      p = sb.some(function (d) { return d >= a && d <= b; }) ? Math.max(0, p - 1) : p + 1;
    }
    if (p <= RTR_LAST) return { phase: 'return', inj: inj, stage: p, of: RTR_LAST + 1 };
    var k = p - RTR_LAST - 1, factor = Math.min(1, st.f * Math.pow(1.1, k));
    if (factor >= 1) return null;
    return { phase: 'ramp', inj: inj, k: k, factor: factor, noQuality: k < 2 };
  }
  function makeReturnRun(p) {
    var R = RTR[p], run = R[0], walk = R[1], reps = R[2];
    return { type: 'runwalk', minutes: Math.round(10 + reps * (run + walk)), km: null, hardKm: 0, rtrStage: p,
      target: T('s.min', { n: Math.round(10 + reps * (run + walk)) }),
      steps: [walk ? T('rtr.main', { reps: reps, run: run, walk: walk }) : T('rtr.cont', { min: run })],
      warmup: { lines: [T('rtr.warm')], min: 5 }, cooldown: { lines: [T('s.runwalk.cool')] },
      how: T('rtr.how', { a: p + 1, b: RTR_LAST + 1 }), talk: talkTest(), easyEffort: true };
  }
  // تا کامل شدن بازگشت؛ و اینکه هدف اصلی هنوز واقع‌بینانه‌ست یا نه (تصمیم با خود دونده)
  function injuryImpact(profile, now) {
    var ip = injuryPhase(profile, now);
    if (!ip) return null;
    var st = rtrStart(ip.inj), kN = rampWeeks(st.f), from, left;
    if (ip.phase === 'off') { from = weekStart(parseDate(ip.until)); left = (RTR_LAST + 1 - st.p) + kN; }
    else if (ip.phase === 'return') { from = weekStart(now); left = (RTR_LAST + 1 - ip.stage) + kN; }
    else { from = weekStart(now); left = kN - ip.k; }
    var full = addDays(from, left * 7), race = raceInfo(profile), out = { phase: ip.phase, fullDate: dateKey(full), inj: ip.inj, status: null };
    if (!race || race.date < now) return out;
    var gap = daysBetween(full, race.date), taper = taperWeeks(race.key) * 7;
    out.race = dateKey(race.date); out.gapDays = gap;
    out.status = gap >= taper + 28 ? 'ok' : gap >= 0 ? 'tight' : 'unlikely';
    return out;
  }

  // ---------- ساخت هفته ----------
  // هفته‌ی اول برنامه = اولین هفته‌ی کامل (شنبه تا جمعه). اگه کاربر وسط هفته شروع کنه،
  // روزهای باقی‌مونده‌ی همون هفته «هفته‌ی شروع» (index = -1) هستن.
  function planStart(profile) {
    var s = parseDate(profile.startDate);
    return persianDayIndex(s) === 0 ? s : addDays(weekStart(s), 7);
  }
  // روزهای دویدن بازگشت: از روزهای تمرین، حداکثر ۳ روز غیرپشت‌سرهم
  function pickRtrDays(days) {
    var out = [];
    days.slice().sort(function (a, b) { return a - b; }).forEach(function (d) { if (out.length < 3 && out.every(function (x) { return Math.abs(x - d) > 1; })) out.push(d); });
    return out;
  }
  function weekIndexFor(profile, date) { return Math.floor(daysBetween(planStart(profile), weekStart(date)) / 7); }

  // سقف ارتفاع هفته: لانگ‌ران حداکثر ۵۰٪ و روز دوم پشت‌سرهم ۲۵٪؛ باقی‌مونده برای جلسه‌های تپه (اگه جا نبود: تکرار کمتر یا جلسه‌ی استیدی).
  // در هفته‌ای که لانگ‌ران پرارتفاع داره، حداکثر یک جلسه‌ی تپه‌ی دیگه. سرازیری جدا به descentCap محدود می‌شه.
  function capHills(hp, qs, qDays, weeklyKm, ctx, tier, set, longVert, b2bVert, W) {
    longVert = Math.min(longVert, round10(hp.cap * 0.5));
    b2bVert = Math.min(b2bVert, round10(hp.cap * 0.25));
    var room = hp.cap - longVert - b2bVert, down = hp.descentCap, hillCount = 0;
    var heavyLong = longVert >= hp.cap * 0.4;
    var easyQ = function (d) { qs[d] = makeQuality(Q(tier === 'B' ? 'tempoMild' : 'steady', 0.05), weeklyKm, ctx); };
    // وقتی فقط یک جلسه‌ی تپه جا داره، هفته‌ها یکی‌درمیون سربالایی و سرازیری می‌گیرن تا هر دو پیشرفت کنن
    var preferDown = W % 2 === 1 || W % 3 === 1;
    var order = qDays.slice().sort(function (x, y) { var dx = qs[x] && qs[x].descent ? 1 : 0, dy = qs[y] && qs[y].descent ? 1 : 0; return preferDown ? dy - dx : dx - dy; });
    order.forEach(function (d) {
      var q = qs[d];
      if (!q || q.type !== 'hills') return;
      if (heavyLong && hillCount >= 1) return easyQ(d);
      if (q.descent) {
        if (q.descent > down) {
          var f = down / q.descent;
          if (f < 0.4) return easyQ(d);
          qs[d] = makeQuality(Object.assign({}, q.spec, { share: q.spec.share * f, maxReps: Math.max(4, Math.floor((q.descent / 12) * f)) }), weeklyKm, ctx);
        }
        down -= qs[d].descent || 0; hillCount++;
        return;
      }
      if ((q.vert || 0) > room) {
        var g = room / q.vert;
        if (g < 0.4) return easyQ(d);
        qs[d] = makeQuality(Object.assign({}, q.spec, { share: q.spec.share * g }), weeklyKm, ctx);
        // هنوز زیاده: سربالایی‌های کوتاه‌تر (۲ تا ۳ دقیقه)، وگرنه جلسه‌ی استیدی
        if ((qs[d].vert || 0) > room && q.spec.type === 'longHills') qs[d] = makeQuality(Object.assign({}, q.spec, { share: q.spec.share * g, repMin: 2, repMax: 3 }), weeklyKm, ctx);
        if ((qs[d].vert || 0) > room) return easyQ(d);
      }
      room -= qs[d].vert || 0; hillCount++;
    });
    set(longVert, b2bVert);
  }

  function buildWeek(profile, anyDateInWeek) {
    if (isWalk(profile)) return buildWalkWeek(profile, anyDateInWeek);
    var a = assessLevel(profile);
    var L = a.info, level = a.level;
    var ws = weekStart(anyDateInWeek);
    var w = weekIndexFor(profile, ws), W = Math.max(0, w);
    var start = parseDate(profile.startDate);
    var zones = paceZones(profile);
    var goal = goalInfo(profile);
    var ultra = goal.category === 'ultra';
    var ctx = { wu: L.wuKm, zones: zones, P: paceSet(profile, level), rpeOnly: ultra, goal: goal, level: level };
    WU_LEVEL = level;
    // گرم و سرد کردن کامل (دویدن آروم + حرکات + استرایدز) برای جلسه‌های کیفی؛ فاصله از زمانش حساب می‌شه
    if (level >= 3) ctx.wu = Math.max(L.wuKm, wuKmFor(level, ctx.P.pE));
    var pr = progression(W);
    var race = doneRaceInfo(profile, ws);
    var avail = (profile.days || []).map(satToRel);
    // تعداد جلسه: انتخاب خود کاربر (runDays) یا پیشنهاد سطح؛ بیشتر از پیشنهاد = «روز سبک» (پایین‌تر)، بدون حجم بیشتر
    var dc = dayCount(profile, level, avail.length);
    var nSessions = dc.core;
    var sessionDays = chooseSessionDays(avail, nSessions);
    var longDay = sessionDays.indexOf(6) >= 0 ? 6 : sessionDays[sessionDays.length - 1];
    var days = [], weeklyKm = null, template = {}, vol = null, workouts = null, period = null, b2bDay = null, hp = null, easyAlloc = null, cappedKm = 0, exPlan = null;

    // ضریب برگشت بعد از مسابقه برای کل هفته (۰٫۷، ۰٫۷۷، ... تا ۱)
    var rfWeek = race && race.date < ws ? returnFactor(daysBetween(addDays(ws, 6), race.date)) : 1;
    var tier = L.tier;
    // بدون تجربه‌ی تمرین ساختاریافته: ۸ هفته‌ی اول تمرین‌های کیفی در حد گروه B (قبلاً ۴؛ ممیزی موتور، F4)
    if (profile.structured === false && W < 8 && 'CDE'.indexOf(tier) >= 0) tier = 'B';

    if (level === 0) {
      template._zero = zeroStage(profile, W);
      sessionDays.forEach(function (d) { template[d] = { kind: 'walkrun' }; });
    } else if (level === 1) {
      var rw = runWalkMinutes(profile, W, nSessions);
      if (rfWeek < 1) rw.runTotal *= rfWeek;
      sessionDays.forEach(function (d) { template[d] = { kind: 'runwalk' }; });
      template._rw = rw;
    } else {
      // در دوره‌ی برگشت بعد از مسابقه، خود رمپ حجم رو کم کرده؛ هفته‌ی ریکاوری دوره‌ای اعمال نمی‌شه
      var postRace = inPostRaceRamp(profile, ws);
      if (postRace) pr = { deload: false, steps: pr.steps };
      vol = weeklyVolume(profile, W, postRace, a);
      // رمپ برگشت بعد از مسابقه از حجم واقعیِ قبل از مسابقه (تاریخچه)، نه از حجم نظری برنامه که ممکنه هیچ‌وقت اجرا نشده باشه
      var preRace = rfWeek < 1 ? preRaceKm(profile.planLog, weekStart(race.date)) : 0;
      weeklyKm = rfWeek < 1 ? floor05((preRace ? Math.min(vol.km, preRace) : vol.km) * rfWeek) : vol.km;
      period = 'DE'.indexOf(tier) >= 0 ? periodFor(W, ws, race) : null;
      workouts = weekWorkouts(tier, level, W, pr.deload, goal, period);
      // اولین هفته‌ی برگشت بعد از مسابقه: فقط دویدن آسون
      if (rfWeek < 0.75) workouts = { quality: [], long: { kind: ultra ? 'ultra' : 'plain', share: 0 }, strides: false, vertFactor: 0.3 };
      // برگشت حجم بعد از آسیب: درصدی از حجم برنامه، هر هفته حداکثر ۱۰٪ بیشتر؛ دو هفته‌ی اول فقط دویدن آسون
      // برگشت بعد از وقفه‌ی ۳ ماه و بیشتر: هفته‌های اول فقط دویدن آسون و استرایدز
      if (a.returning && W < a.returning.easyWeeks) workouts = { quality: [], long: { kind: ultra ? 'ultra' : 'plain', share: 0 }, strides: true, vertFactor: 0.3 };
      var ipw = injuryPhase(profile, ws);
      if (ipw && ipw.phase === 'ramp') {
        // مبنا: حجم هفته‌ی شروع آسیب (بدون هفته‌ی سبک)، تا رشد هر هفته فقط از خود برگشت باشه و از ۱۰٪ بیشتر نشه
        var preKm = weeklyVolume(profile, Math.max(0, weekIndexFor(profile, parseDate(ipw.inj.start))), true, a).km;
        // مبنا حجم واقعیِ قبل از آسیب (تاریخچه)، نه حجم نظری برنامه که ممکنه با روزها یا سقف جلسه هیچ‌وقت اجرا نشده باشه
        // (ممیزی v171: ۱۰۱ دونده در برگشت از آسیب بیشتر از قبل از آسیب می‌دویدن، مثلاً ۵۵ کیلومتر در برابر ۳۱٫۵)
        var preReal = recentNormalKm(profile.planLog, weekStart(parseDate(ipw.inj.start)));
        if (preReal) preKm = Math.min(preKm, preReal);
        // مسابقه وسط رمپ آسیب: هر کدوم سخت‌گیرانه‌تره، رمپ آسیب یا برگشت تدریجی بعد از مسابقه (قبلاً رمپ برگشت مسابقه رو نادیده می‌گرفت)
        // مبنا: سطح واقعی خود رمپ درست قبل از مسابقه (هفته‌های رمپ آسیب هم حساب)، نه حجم قبل از آسیب
        var preRamp = rfWeek < 1 ? preRaceKm(profile.planLog, weekStart(race.date)) : 0;
        var postRaceKm = rfWeek < 1 ? (preRamp ? floor05(preRamp * rfWeek) : weeklyKm) : Infinity;
        weeklyKm = Math.max(5, Math.min(weeklyVolume(profile, W, true, a).km, floor05(preKm * ipw.factor), postRaceKm));
        // هر هفته‌ی رمپ حداکثر ۲۰٪ بالای حجم واقعی هفته‌ی قبلِ همین رمپ (ممیزی v175: وقتی جلسه‌ی کیفی در هفته‌ی سوم رمپ برمی‌گشت
        // حجم واقعی تا ۵۰٪ بالا می‌پرید، چون در دو هفته‌ی اول سقف هر جلسه حجم رو پایین‌تر از هدف نگه داشته بود). بعد از مسابقه‌ی جانبی نه (حد خودش رو داره)
        var lastRamp = (profile.planLog || {})[dateKey(addDays(ws, -7))];
        if (lastRamp && lastRamp.ph === 'injuryReturn' && lastRamp.km > 0 && !lastRamp.sr && rfWeek >= 1) weeklyKm = Math.min(weeklyKm, Math.max(5, floor05(lastRamp.km * 1.2)));
        // رمپ برگشت از آسیب خودش حجم رو کم کرده؛ هفته‌ی سبکِ دوره‌ای روش اعمال نمی‌شه (مثل برگشت بعد از مسابقه)،
        // وگرنه بعد از هر هفته‌ی سبک حجم یک‌باره تا ۴۰٪ بالا می‌پرید
        if (pr.deload) { pr = { deload: false, steps: pr.steps }; workouts = weekWorkouts(tier, level, W, false, goal, period); }
        if (ipw.noQuality) workouts = { quality: [], long: { kind: ultra ? 'ultra' : 'plain', share: 0 }, strides: ipw.k >= 1, vertFactor: 0.3 };
      }
      // تاریخچه‌ی برنامه: حجم هفته حداکثر ۱۱۰٪ بیشترین ۳ هفته‌ی ذخیره‌شده (یا برگشت به حجم عادی ۱۲ هفته‌ی اخیر)؛
      // هفته‌ی مسابقه‌ی اصلی و برگشت بعد از آسیب قانون خودشون رو دارن
      var logLim = planLogLimit(profile, ws);
      var raceWeek = race && race.date >= ws && race.date <= addDays(ws, 6);
      if (logLim && !raceWeek && !(ipw && ipw.phase === 'ramp') && weeklyKm > logLim.km + 0.5) weeklyKm = Math.max(5, floor05(logLim.km));
      // هفته‌ی سبک واقعاً سبک: حداکثر ۸۵٪ بیشترین هفته‌ی غیرسبک ۳ هفته‌ی اخیر (تاریخچه). «برگشت به بیشترین هفته‌ی ۱۲ هفته‌ی اخیر»
      // نباید هفته‌ی سبک رو از هفته‌های عادی قبلش بزرگ‌تر کنه (مثلاً بعد از تنظیم با حجم واقعی: ۵، ۵، ۵ و بعد هفته‌ی سبک ۸)
      if (logLim && pr.deload && !raceWeek && profile.planLog) {
        var refDl = 0;
        for (var ldl = 1; ldl <= 3; ldl++) { var eDl = profile.planLog[dateKey(addDays(ws, -7 * ldl))]; if (eDl && ['deload', 'race', 'taper', 'recovery'].indexOf(eDl.ph) < 0) refDl = Math.max(refDl, eDl.km || 0); }
        if (refDl > 0 && weeklyKm > refDl * 0.85 + 0.5) weeklyKm = Math.max(5, floor05(refDl * 0.85));
      }
      // برگشت بعد از وقفه‌ی ۱۴ روز یا بیشتر (gapCap، از app.js با updateGapCap): از حجم واقعی قبل از وقفه، بعد رشد هفتگی
      var gcap = gapCapKm(profile, ws);
      var gapFrom = null;
      if (gcap != null && !raceWeek && !(ipw && ipw.phase === 'ramp') && weeklyKm > gcap + 0.5) { gapFrom = weeklyKm; weeklyKm = gcap; }

      // ران‌های پشت‌سرهم (اولترا): سطح ۵+، پایه‌ی کافی (۵۰+ کیلومتر، بعد از ۴ هفته)، نه در هفته‌ی ریکاوری، دوره‌ی پایه یا نزدیک مسابقه
      var nearRace = race && race.date >= ws && daysBetween(ws, race.date) <= 20;
      if (ultra && level >= 5 && weeklyKm >= 50 && W >= 4 && !pr.deload && rfWeek === 1 && !nearRace &&
          period !== 'base' && nSessions >= 4 && longDay > 0 && avail.indexOf(longDay - 1) >= 0) {
        b2bDay = longDay - 1;
        if (sessionDays.indexOf(b2bDay) < 0) {
          // روز B2B جای یکی از روزهای آسون رو می‌گیره، نه اینکه روز تمرین بیشتر از انتخاب کاربر بشه (ممیزی موتور، F6)
          if (sessionDays.length >= nSessions) {
            var drop = sessionDays.filter(function (d) { return d !== longDay; })
              .sort(function (x, y) { return circDist(x, b2bDay) - circDist(y, b2bDay); })[0];
            sessionDays.splice(sessionDays.indexOf(drop), 1);
          }
          sessionDays.push(b2bDay);
          sessionDays.sort(function (x, y) { return x - y; });
        }
      }
      var hardFixed = b2bDay !== null ? [longDay, b2bDay] : [longDay];
      var specs = nSessions >= 3 ? workouts.quality : [];
      hp = ultra && level >= 2 ? hillPlan(goal, W, pr, tier, race, ws, weeklyKm, level, startKm(profile)) : null;
      // سقف رشد ارتفاع واقعی: حداکثر ۱۰٪ بالاتر از بیشترین ارتفاع برنامه‌ی ۳ هفته‌ی قبل (در ۴ هفته‌ی اول، ارتفاع فعلی خود دونده هم مبناست).
      // سقف اندازه‌ی جلسه‌ها (hp.cap) دست نمی‌خوره؛ اگه هفته از این حد بیشتر شد، لانگ‌ران و جلسه‌های تپه به همون نسبت کوچیک می‌شن (پایین‌تر)
      if (hp && w >= 1) {
        var pv = 0, ps = 0;
        for (var pw = 1; pw <= 4 && w - pw >= 0; pw++) {
          var pi = plannedVertInfo(profile, addDays(ws, -7 * pw));
          if (pw <= 3) pv = Math.max(pv, pi.v);
          ps = Math.max(ps, pi.s);
        }
        // هر جلسه هم حداکثر ۱۰٪ بیشتر از بزرگ‌ترین جلسه‌ی ۴ هفته‌ی قبل
        if (ps > 0) hp.slim = Math.max(60, round10(Math.max(ps, w < 4 ? hp.v0 * 0.5 : 0) * VERT_GROWTH));
        // اگه تاریخچه‌ی ذخیره‌شده هست، مبنا همونه (نه حساب دوباره‌ی هفته‌های قبل با پروفایل فعلی)
        if (logLim) { pv = logLim.v3; ps = Math.max(logLim.s4, 0); }
        var baseV = Math.max(60, w < 4 ? Math.max(hp.v0, pv) : pv);
        hp.vlim = Math.max(30, round10(baseV * VERT_GROWTH * (pr.deload ? VERT_DELOAD : 1)));
        if (logLim && !pr.deload) hp.vlim = Math.max(hp.vlim, round10(logLim.v12));
        if (logLim && ps > 0) hp.slim = Math.max(60, round10(Math.max(ps * VERT_GROWTH, logLim.s12, w < 4 ? hp.v0 * 0.5 * VERT_GROWTH : 0)));
      }
      if (hp) {
        specs = adaptHillSpecs(specs, hp, goal, tier);
        // مرحله‌ی ۰ و ۱: استراید سربالایی هر هفته؛ مرحله‌ی ۰: سرازیری ملایم کوتاه هم
        if (hp.stage < 2) { workouts.hillStrides = true; workouts.downStrides = hp.stage === 0 && !hp.noDownhill; }
      }
      var qDays = specs.length ? placeQuality(sessionDays, hardFixed, specs.length) : [];
      var longShare = nSessions <= 3 ? 0.35 : (nSessions >= 7 ? 0.25 : 0.3);
      if (ultra) longShare = b2bDay !== null ? 0.27 : Math.max(longShare, 0.33);
      var longCap = ultra ? Math.min(L.longCap * 1.2, RACE_LONG_CAP.ultra) : L.longCap;
      if (race && !ultra) longCap = Math.min(longCap, RACE_LONG_CAP[race.key]);
      var longKm = nSessions >= 2 ? round05(Math.min(longCap, weeklyKm * longShare)) : 0;
      var b2bKm = b2bDay !== null ? round05(Math.min(longKm * 0.7, weeklyKm * 0.18)) : 0;
      var longSegKm = nSessions >= 2 && workouts.long.share ? weeklyKm * workouts.long.share : 0;

      // جلسات کیفی به ترتیب منو (اولی زودتر در هفته)؛ اگه روز غیرمجاور کافی نبود، آخری‌ها حذف می‌شن
      var qSessions = {};
      qDays.forEach(function (d, i) { qSessions[d] = makeQuality(specs[i], weeklyKm, ctx); });
      // ارتفاع هدف لانگ‌ران تریل = مسافت × شاخص مسیر × ضریب دوره، محدود به سقف ارتفاع هفته
      // با برنامه‌ی تپه (سطح ۲+): ضریب دوره حذف می‌شه و پیشرفت فقط از سقف هفتگی میاد (هر هفته حداکثر ۱۰٪)، تا ارتفاع لانگ‌ران
      // با عوض شدن دوره ناگهان بالا نره؛ حجم هفته هم حداکثر ۱۰٪ رشد می‌کنه، پس ارتفاع هر جلسه هم همین‌طور
      var rUl = ultra ? (goal.ratio || 0) : 0, vf = hp ? 1 : workouts.vertFactor || 0.5;
      var longVert = ultra ? Math.min(round10(longKm * rUl * vf), round10(longKm * 80)) : 0;
      var b2bVert = ultra && b2bKm ? Math.min(round10(b2bKm * rUl * vf * 0.8), round10(b2bKm * 80)) : 0;
      if (hp) capHills(hp, qSessions, qDays, weeklyKm, ctx, tier, function (lv, bv) { longVert = lv; b2bVert = bv; }, longVert, b2bVert, W);
      var weekVertUsed = function () {
        return Object.keys(qSessions).reduce(function (x, k) { return x + ((qSessions[k] && qSessions[k].vert) || 0); }, 0) + (longVert || 0) + (b2bDay !== null ? (b2bVert || 0) : 0);
      };
      // هفته از حد رشد بیشتر شد: فقط همون اضافه کم می‌شه (هفته‌های زیر حد دست نمی‌خورن، پس برنامه کم‌کم کوچیک نمی‌شه).
      // اول لانگ‌ران و جلسه‌های تپه به یک نسبت؛ اگه جلسه‌ی تپه به‌خاطر حداقل تکرار کوچیک‌تر نشد، جلسه‌ی استیدی؛ آخر سر خود لانگ‌ران
      if (hp && hp.slim) {
        longVert = Math.min(longVert || 0, hp.slim); b2bVert = Math.min(b2bVert || 0, hp.slim);
        Object.keys(qSessions).forEach(function (k) {
          var q = qSessions[k];
          for (var si = 0; si < 3 && q && q.vert > hp.slim + 5 && q.spec; si++) q = qSessions[k] = makeQuality(Object.assign({}, q.spec, { share: q.spec.share * hp.slim / q.vert }), weeklyKm, ctx);
          if (q && q.vert > hp.slim + 5) qSessions[k] = makeQuality(Q(tier === 'B' ? 'tempoMild' : 'steady', 0.05), weeklyKm, ctx);
        });
      }
      if (hp && hp.vlim) {
        for (var vi = 0; vi < 4 && weekVertUsed() > hp.vlim + 5; vi++) {
          var vScale = hp.vlim / weekVertUsed();
          longVert = round10((longVert || 0) * vScale); b2bVert = round10((b2bVert || 0) * vScale);
          Object.keys(qSessions).forEach(function (k) {
            var q = qSessions[k];
            if (q && q.vert && q.spec) qSessions[k] = makeQuality(Object.assign({}, q.spec, { share: q.spec.share * vScale }), weeklyKm, ctx);
          });
        }
        Object.keys(qSessions).sort(function (x, y) { return ((qSessions[y] && qSessions[y].vert) || 0) - ((qSessions[x] && qSessions[x].vert) || 0); }).forEach(function (k) {
          if (weekVertUsed() > hp.vlim + 5 && qSessions[k] && qSessions[k].vert) qSessions[k] = makeQuality(Q(tier === 'B' ? 'tempoMild' : 'steady', 0.05), weeklyKm, ctx);
        });
        if (weekVertUsed() > hp.vlim + 5) longVert = Math.max(0, round10((longVert || 0) - (weekVertUsed() - hp.vlim)));
      }

      // جلسه‌ی کیفی تکراری در یک هفته (مثلاً دو «استدی» بعد از جایگزینی تپه‌ها در اولترا): دومی دویدن آسون می‌شه (ممیزی موتور، F10)
      var seenQ = {};
      qDays.slice().forEach(function (d) {
        var q = qSessions[d];
        if (!q) return;
        var qk = q.spec ? q.spec.type + '/' + (q.spec.rep || q.spec.form || '') : q.type;
        if (seenQ[qk]) { delete qSessions[d]; qDays.splice(qDays.indexOf(d), 1); } else seenQ[qk] = 1;
      });
      // سقف ۸۰/۲۰: اگه به‌خاطر حداقل تکرارها رد شد، اول بخش تند لانگ‌ران، بعد جلسات آخر منو حذف می‌شن
      var hardBudget = weeklyKm * 0.2;
      var hardSum = function () {
        return Object.keys(qSessions).reduce(function (s, k) { return s + qSessions[k].hardKm; }, 0) +
          Math.min(floor05(longSegKm), floor05(longKm * 0.4));
      };
      if (hardSum() > hardBudget + 1e-9) longSegKm = 0;
      while (hardSum() > hardBudget + 1e-9 && qDays.length) delete qSessions[qDays.pop()];
      // گروه B با یک جلسه‌ی کیفی: همیشه همون تمپوی ملایم نباشه؛ هفته‌به‌هفته با اینتروال کوتاه و تپه‌ی کوتاه بچرخه (ممیزی موتور، F11)
      if (tier === 'B' && !ultra && !pr.deload && qDays.length === 1 && qSessions[qDays[0]] && qSessions[qDays[0]].spec && qSessions[qDays[0]].spec.type === 'tempoMild') {
        var altB = [null, Q('shortint', 0.05, { rep: 200 }), Q('hillsB', 0.04)][W % 3];
        if (altB) {
          var nsB = makeQuality(altB, weeklyKm, ctx), oldB = qSessions[qDays[0]];
          if (nsB.hardKm <= hardBudget + 1e-9 && nsB.km <= oldB.km + 1) qSessions[qDays[0]] = nsB;
        }
      }
      var qSum = function () { return Object.keys(qSessions).reduce(function (s, k) { return s + qSessions[k].km; }, 0); };
      while (longKm + b2bKm + qSum() > weeklyKm + 1e-9 && qDays.length) delete qSessions[qDays.pop()];

      var qKm = qSum();
      var easyDays = sessionDays.filter(function (d) { return nSessions < 2 || (d !== longDay && d !== b2bDay && !qSessions[d]); });
      var remaining = weeklyKm - longKm - b2bKm - qKm;
      // روز آسونی نمونده (مثلاً ۳ روز: دو جلسه‌ی کیفی و لانگ‌ران) و حجم باقی‌مونده کم نیست: آخرین جلسه‌ی کیفی آسون می‌شه،
      // نه اینکه باقی‌مونده روی لانگ‌ران بره (قبلاً لانگ‌ران سطح ۵ با ۳ روز تا ۵۳ کیلومتر می‌رسید)
      if (!easyDays.length && nSessions >= 2 && remaining >= 3 && qDays.length) {
        var qd = qDays.pop(); delete qSessions[qd];
        qKm = qSum(); easyDays = [qd]; remaining = weeklyKm - longKm - b2bKm - qKm;
      }
      // هفته‌ی خیلی کم‌حجم: اگه با جلسه‌ی کیفی برای دویدن‌های آسون (هر کدوم حداقل ۳ کیلومتر) جا نمی‌مونه و بقیه روی لانگ‌ران جمع می‌شه،
      // این هفته جلسه‌ی کیفی نداره و حجم بین روزهایی که هر کدوم حداقل ۳ کیلومتر بشن پخش می‌شه
      // (قبلاً ۱۱ کیلومتر = تمپوی ۵ + لانگ ۶، بدون هیچ دویدن آسون؛ لانگ‌ران بیش از نصف هفته)
      if (qDays.length && b2bDay === null && ((nSessions >= 3 && easyDays.length && remaining / easyDays.length < 3) ||
          (nSessions === 2 && weeklyKm < 15 && longKm + remaining > weeklyKm * 0.5))) {
        var poolS = weeklyKm - b2bKm, otherS = sessionDays.filter(function (d) { return d !== b2bDay && d !== longDay; });
        var nRun = Math.min(otherS.length + 1, Math.floor(poolS / 3 + 1e-9));
        if (nRun >= 2) {
          qDays.slice().forEach(function (d) { delete qSessions[d]; }); qDays = []; qKm = 0;
          longKm = Math.max(Math.min(longKm, poolS / 2), round05(poolS / nRun));
          easyDays = otherS.slice(0, nRun - 1);
          remaining = weeklyKm - longKm - b2bKm;
        }
      }
      while (easyDays.length && remaining / easyDays.length < 3) easyDays.splice(easyDays.length - 1, 1);
      if (!easyDays.length && nSessions >= 2 && remaining > 0) { longKm = round05(Math.min(longCap, longKm + remaining)); remaining = 0; }
      // کمتر از حداقل روزهای سطح: لانگ‌ران همون سهم عادیش از هفته می‌مونه (بالا نمی‌ره) و هر دویدن آسون ازش کوتاه‌تره؛
      // بقیه‌ی حجم با این تعداد روز جا نمی‌شه و از هفته کم می‌شه
      var belowMin = nSessions >= 2 && nSessions < sessionRange(level).min;
      if (belowMin && easyDays.length && remaining / easyDays.length * LONG_OVER_EASY > longKm) {
        // جلسه‌ی تا ۵ کیلومتر هیچ‌وقت «بیش از حد بلند» نیست؛ حجم‌های خیلی کم (مثلاً بعد از تنظیم با حجم فعلی) دست نمی‌خورن
        var capB = Math.max(5, floor05(longKm / LONG_OVER_EASY));
        if (remaining > capB * easyDays.length + 0.25) { cappedKm = round05(remaining - capB * easyDays.length); remaining = capB * easyDays.length; }
      }
      // لانگ‌ران حداقل ۱۵٪ از جلسه‌ی آسون بلندتره (مگه اینکه جلسه‌ی آسون دوجلسه‌ای باشه یا سقف لانگ‌ران اجازه نده)
      if (!belowMin && easyDays.length && nSessions >= 2 && !workouts.doubles && remaining / easyDays.length * LONG_OVER_EASY > longKm) {
        var pool = longKm + remaining;
        longKm = Math.min(Math.max(longKm, longCap), Math.ceil(pool * LONG_OVER_EASY / (easyDays.length + LONG_OVER_EASY) * 2) / 2);
        remaining = pool - longKm;
      }
      // سقف هر جلسه: لانگ‌ران حداکثر سقف سطح؛ هر دویدن آسون حداکثر هم‌اندازه‌ی لانگ‌ران و ۷۵٪ سقف لانگ‌ران سطح.
      // حجمی که با این تعداد روز جا نمی‌شه از هفته کم می‌شه (capped)، نه اینکه یک جلسه بیش از حد بلند بشه.
      // (Daniels: لانگ‌ران حداکثر ۲۵ تا ۳۰٪ حجم هفته؛ جهش ناگهانی طول یک جلسه خطر آسیب رو بالا می‌بره)
      longKm = Math.min(longKm, longCap);
      // لانگ‌ران حداکثر ۱۰٪ یا ۲ کیلومتر (هر کدوم بیشتر) بالای بلندترین دویدن ۴ هفته‌ی اخیر؛ اضافه به دویدن‌های آسون می‌ره
      // و اگه جا نشه از هفته کم می‌شه (ممیزی موتور، F3: با عوض شدن منو، پایان ران‌های پشت‌سرهم یا پایان ریکاوری بعد از مسابقه ۲۰ تا ۴۰٪ می‌پرید)
      if (logLim && logLim.lg && !raceWeek && longKm > floor05(logLim.lg) + 0.25) {
        var lgCap = Math.max(3, floor05(logLim.lg));
        remaining += longKm - lgCap; longKm = lgCap;
        if (!easyDays.length && remaining > 0) { cappedKm = round05(cappedKm + remaining); remaining = 0; }
      }
      // سهم لانگ‌ران از هفته: در آماده‌سازی نیمه‌ماراتن، ماراتن و اولترا استاندارد خود مسابقه (سقف لانگ‌ران مسافت، RACE_LONG_CAP)؛
      // بقیه (بدون مسابقه، ۵ و ۱۰ کیلومتر، و بعد از مسابقه) قاعده‌ی دنیلز: حداکثر longShare (۲۵ تا ۳۰٪، با ۳ جلسه ۳۵٪).
      // با روزهای کم، لانگ‌ران فقط تا جایی بالاتر از این سهم می‌ره که هنوز ۱۵٪ از بلندترین جلسه‌ی دیگه بلندتر باشه (LONG_OVER_EASY)؛
      // اضافه‌ی بیشتر به دویدن‌های آسون می‌ره و اگه روز آسونی نیست از هفته کم می‌شه (حجم روی یک جلسه جمع نمی‌شه)
      var longPrep = race && isLongRace(race.key) && race.date >= ws;
      if (!longPrep && nSessions >= 2 && b2bDay === null && longKm > weeklyKm * longShare + 0.25) {
        var maxQ = Object.keys(qSessions).reduce(function (m, k) { return Math.max(m, qSessions[k].km || 0); }, 0);
        var nE = easyDays.length, pool2 = longKm + remaining;
        // دویدن آسون خودش سقف داره (EASY_OF_LONGCAP)؛ لانگ‌ران فقط ۱۵٪ بیشتر از دویدن آسونی لازمه که واقعاً ممکنه
        var needL = Math.max(LONG_OVER_EASY * maxQ, nE ? Math.min(LONG_OVER_EASY * pool2 / (nE + LONG_OVER_EASY), LONG_OVER_EASY * longCap * EASY_OF_LONGCAP) : 0);
        var shareKm = Math.min(longKm, Math.max(3, round05(weeklyKm * longShare), round05(needL)));
        if (shareKm < longKm) {
          remaining += longKm - shareKm; longKm = shareKm;
          if (!nE && remaining > 0) { cappedKm = round05(cappedKm + remaining); remaining = 0; }
        }
      }
      // روزهای کمتر از حداقل سطح: سهم لانگ‌ران نسبت به حجمی که واقعاً اجرا می‌شه (نه حجم برنامه‌ریزی‌شده)، با همون قاعده‌ی دنیلز؛
      // دویدن آسون حداکثر لانگ‌ران ÷ ۱٫۱۵ و لانگ‌ران حداقل ۱۵٪ بلندتر از جلسه‌ی کیفی. بقیه‌ی حجم حذف و اعلام می‌شه (capped).
      // کم شدن حجم آسیب‌زا نیست؛ وقتی روزها بیشتر بشه، حد رشد از تاریخچه‌ی برنامه (planLogLimit، ۱۰٪ در هفته) حجم رو آروم بالا می‌بره
      if (!longPrep && belowMin && b2bDay === null && nSessions >= 2) {
        for (var outer = 0; outer < 4; outer++) {
          var maxQb = Object.keys(qSessions).reduce(function (m, k) { return Math.max(m, qSessions[k].km || 0); }, 0);
          for (var it = 0; it < 8; it++) {
            var capE = Math.max(5, floor05(longKm / LONG_OVER_EASY));
            var easyTot = easyDays.length ? Math.min(remaining, capE * easyDays.length) : 0;
            var tgt = Math.max(5, round05(LONG_OVER_EASY * maxQb), round05((longKm + qKm + easyTot) * longShare));
            if (tgt >= longKm - 0.25) break;
            remaining += longKm - tgt; longKm = tgt;
          }
          var capE2 = Math.max(5, floor05(longKm / LONG_OVER_EASY));
          if (easyDays.length && remaining > capE2 * easyDays.length + 0.25) { cappedKm = round05(cappedKm + remaining - capE2 * easyDays.length); remaining = capE2 * easyDays.length; }
          else if (!easyDays.length && remaining > 0) { cappedKm = round05(cappedKm + remaining); remaining = 0; }
          // ۸۰/۲۰ نسبت به همین حجم کمتر: اول بخش تند لانگ‌ران، بعد آخرین جلسه‌ی کیفی به دویدن آسون تبدیل می‌شه
          var actualB = longKm + qKm + remaining, hardB = Object.keys(qSessions).reduce(function (x, k) { return x + qSessions[k].hardKm; }, 0);
          var segHard = Math.min(floor05(longSegKm), floor05(longKm * 0.4));
          if (hardB + segHard <= actualB * 0.2 + 1e-9) break;
          if (segHard > 0) { longSegKm = 0; if (hardB <= actualB * 0.2 + 1e-9) break; }
          if (!qDays.length) break;
          var qd2 = qDays.pop();
          remaining += qSessions[qd2].km; delete qSessions[qd2];
          easyDays.push(qd2); qKm = qSum();
        }
        // هفته‌ی سبک با روزهای کم: حجمش واقعاً کمتر از هفته‌های عادی اخیر (تاریخچه‌ی برنامه) باشه، حداکثر ۸۵٪ بیشترینشون.
        // (با روزهای کم حجم هفته به اندازه‌ی جلسه‌ی کیفی بستگی داره و هفته‌ی سبک گاهی از هفته‌ی قبلش بیشتر می‌شد)
        if (pr.deload && profile.planLog) {
          var refB = 0;
          for (var lb = 1; lb <= 3; lb++) { var eB = profile.planLog[dateKey(addDays(ws, -7 * lb))]; if (eB && eB.ph !== 'deload' && eB.ph !== 'race' && eB.ph !== 'taper') refB = Math.max(refB, eB.km || 0); }
          var capDl = refB > 0 ? round05(refB * 0.85) : 0, actDl = longKm + qKm + remaining;
          if (capDl > 0 && actDl > capDl + 0.25) {
            var cutDl = actDl - capDl, fromE = Math.min(cutDl, Math.max(0, remaining - 3 * easyDays.length));
            remaining -= fromE; cutDl -= fromE;
            if (cutDl > 0) { var nl = Math.min(longKm, Math.max(5, round05(longKm - cutDl))); cutDl -= longKm - nl; longKm = nl; }
            if (cutDl > 0.25 && qDays.length) { var qd3 = qDays.pop(); delete qSessions[qd3]; qKm = qSum(); }
            cappedKm = round05(cappedKm + (actDl - (longKm + qKm + remaining)));
          }
        }
      }
      var sesCap = Math.max(3, floor05(Math.min(longCap * EASY_OF_LONGCAP, Math.max(longKm, 3))));
      if (easyDays.length && remaining > sesCap * easyDays.length + 0.25) {
        cappedKm = round05(cappedKm + remaining - sesCap * easyDays.length);
        remaining = sesCap * easyDays.length;
      }
      // ۸۰/۲۰ دوباره با حجم نهایی (بعد از کم شدن دویدن‌های آسون و لانگ‌ران): اول بخش تند لانگ‌ران، بعد آخرین جلسه‌ی کیفی آسون می‌شه (ممیزی موتور، F8)
      for (var g8 = 0; g8 < 4; g8++) {
        var act8 = longKm + b2bKm + qKm + remaining, hq8 = Object.keys(qSessions).reduce(function (x, k) { return x + qSessions[k].hardKm; }, 0);
        var seg8 = longSegKm ? Math.min(floor05(longSegKm), floor05(longKm * 0.4)) : 0;
        if (hq8 + seg8 <= act8 * 0.2 + 1e-9) break;
        if (seg8 > 0) { longSegKm = 0; continue; }
        if (!qDays.length) break;
        var qd8 = qDays.pop(); remaining += qSessions[qd8].km; delete qSessions[qd8]; easyDays.push(qd8); qKm = qSum();
      }
      if (easyDays.length && remaining > sesCap * easyDays.length + 0.25) {
        cappedKm = round05(cappedKm + remaining - sesCap * easyDays.length);
        remaining = sesCap * easyDays.length;
      }
      easyAlloc = {};
      if (easyDays.length) {
        var units = Math.max(0, Math.round(remaining * 2));
        var each = Math.floor(units / easyDays.length);
        easyDays.forEach(function (d, i) { easyAlloc[d] = (each + (i < units - each * easyDays.length ? 1 : 0)) / 2; });
      }

      var hardDays = Object.keys(qSessions).map(Number).concat(nSessions >= 2 ? hardFixed : []);
      // روز سبک: حجمش از دویدن‌های آسون همین هفته کم می‌شه، پس حجم کل هفته عوض نمی‌شه
      if (dc.extra > 0) exPlan = planExtraDays(profile, ws, avail, sessionDays.concat(b2bDay !== null ? [b2bDay] : []), dc.extra, hardDays, level, easyAlloc, weeklyKm);
      var safeEasy = easyDays.filter(function (d) { return hardDays.indexOf((d + 1) % 7) < 0; });
      var accentDay = (workouts.strides || workouts.hills || workouts.hillStrides) ? safeEasy[0] : undefined;
      // سرازیری ملایم روی یک روز آسون دیگه؛ اگه نبود، آخر همون جلسه‌ی استراید سربالایی
      var downDay = workouts.downStrides ? (safeEasy.filter(function (d) { return d !== accentDay; })[0] !== undefined ? safeEasy.filter(function (d) { return d !== accentDay; })[0] : accentDay) : undefined;
      var strengthDays = safeEasy.slice(1).concat(easyDays.filter(function (d) { return safeEasy.indexOf(d) < 0; }))
        .slice(0, workouts.strength || 0);

      var vertBudget = hp ? Math.min(hp.cap, hp.vlim || Infinity) : Infinity;
      sessionDays.forEach(function (d) {
        if (qSessions[d]) template[d] = { session: qSessions[d] };
        else if (b2bDay !== null && d === b2bDay) template[d] = { session: makeLong(longKm, ctx, 0, 'ultra', { vert: longVert, b2b: 'day1' }) };
        else if (d === longDay && nSessions >= 2 && weeklyKm < 10 && b2bDay === null) {
          // هفته‌ی زیر ۱۰ کیلومتر: «لانگ‌ران» ۲ کیلومتری معنی نداره؛ همون دویدن آسون (ممیزی موتور، F12)
          template[d] = { session: makeEasy(longKm, zones) };
        } else if (d === longDay && nSessions >= 2) {
          template[d] = { session: b2bDay !== null
            ? makeLong(b2bKm, ctx, 0, 'ultra', { vert: b2bVert, b2b: 'day2' })
            : makeLong(longKm, ctx, longSegKm, workouts.long.kind, { vert: longVert }) };
        } else if (easyAlloc[d] !== undefined) {
          var e = makeEasy(easyAlloc[d], zones);
          if (workouts.doubles && e.km >= 14) makeDouble(e);
          // استراید سربالایی فقط اگه در بودجه‌ی ارتفاع هفته جا داره؛ وگرنه استراید روی زمین صاف
          var hillOk = workouts.hillStrides && weekVertUsed() + 40 <= vertBudget;
          var hillWeek = tier === 'C' ? W % 3 === 2 : W % 2 === 1;
          if (d === accentDay) (hillOk ? addHillStrides : workouts.hills && hillWeek && !pr.deload ? addHills : addStrides)(e);
          if (d === downDay) addDownStrides(e);
          if (strengthDays.indexOf(d) >= 0) addStrength(e);
          template[d] = { session: e };
        }
      });
    }
    // روزهای بیشتر از پیشنهاد سطح (از قبل تعیین شده در exPlan): دویدن سبک یا کراس‌ترینینگ
    if (dc.extra > 0) {
      if (!exPlan) exPlan = planExtraDays(profile, ws, avail, sessionDays, dc.extra, [], level, null, 0);
      Object.keys(exPlan.days).forEach(function (d) {
        if (exPlan.days[d] === 'light') {
          var lr = makeEasy(exPlan.km, zones, T('tdays.lightNote'));
          lr.light = true; lr.variant = T('tdays.lightVariant');
          template[d] = { session: lr };
        } else {
          var cx = makeCross(T(exPlan.inj ? 'tdays.crossInjury' : 'tdays.crossNote'), exPlan.inj);
          cx.extra = true;
          template[d] = { session: cx };
        }
      });
    }

    var side = otherRaces(profile), rtrDays = null;
    // اولین جلسه‌ی کل برنامه (هفته‌ی شروع) نه لانگ‌رانه نه تمرین شدید: یک دویدن آسون هم‌اندازه‌ی روزهای آسون
    var firstPending = dateKey(ws) === dateKey(weekStart(start)) && level >= 2;
    var easyKms = easyAlloc ? Object.keys(easyAlloc).map(function (d) { return easyAlloc[d]; }) : [];
    var firstEasyKm = easyKms.length ? Math.max.apply(null, easyKms) : (weeklyKm ? round05(weeklyKm * 0.2) : 0);
    for (var i = 0; i < 7; i++) {
      var date = addDays(ws, i);
      var s;
      if (date < start) s = { type: 'none', km: null, hardKm: 0, target: '—', steps: [], how: T('s.notStarted') };
      else if (template[i] && template[i].session) s = JSON.parse(JSON.stringify(template[i].session));
      else if (template._zero !== undefined && template[i]) s = makeWalkRun(template._zero);
      else if (template._rw && template[i]) s = makeRunWalk(template._rw, 1);
      else s = makeRest();
      if (race && s.type !== 'none') s = applyRace(profile, s, date, race, ctx, template._rw, level);
      if (side.length) s = applySideRaces(profile, s, date, side, ctx, template._rw, level);
      if (firstPending && date >= start && ['rest', 'none'].indexOf(s.type) < 0) {
        firstPending = false;
        if (s.type !== 'race' && (s.type === 'long' || isHard(s.type)) && firstEasyKm) {
          s = makeEasy(Math.min(s.km || firstEasyKm, firstEasyKm), zones, T('s.firstEasy'));
          s.firstSession = true;
        }
      }
      // آسیب: دوره‌ی توقف = بدون دویدن؛ مرحله‌های بازگشت = حداکثر ۳ جلسه‌ی دویدن و پیاده‌روی، یک روز در میون
      var ipd = profile.injuries && profile.injuries.length ? injuryPhase(profile, date) : null;
      if (ipd && s.type !== 'none') {
        if (ipd.phase === 'off' && s.type !== 'rest') {
          var cx = makeCross(T('inj.offNote', { d: ipd.until }), true);
          if (s.type === 'race') cx.steps.unshift(T('inj.raceNo'));
          s = cx;
        } else if (ipd.phase === 'return') {
          if (rtrDays === null) rtrDays = pickRtrDays(sessionDays);
          s = rtrDays.indexOf(i) >= 0 && s.type !== 'rest' ? makeReturnRun(ipd.stage) : (s.type === 'rest' ? s : makeRest(T('rtr.restNote')));
        }
      }
      s.date = dateKey(date);
      s.dayName = T('days')[(date.getDay() + 1) % 7];
      s.dayShort = T('daysShort')[(date.getDay() + 1) % 7];
      s.label = TYPE_INFO[s.type].label + (s.variant ? ' (' + s.variant + ')' : '');
      s.hard = isHard(s.type);
      // برای ساخت نسخه‌ی سبک‌تر همین جلسه در تطبیق با چک‌این (ذخیره/کپی نمی‌شه)
      Object.defineProperty(s, '_ctx', { value: ctx, enumerable: false, configurable: true, writable: true });
      days.push(s);
    }

    // هفته‌ی مسابقه‌ی فرعی: مسابقه معمولاً روی روز استراحت میاد و کل مسافتش به هفته اضافه می‌شد (تا +۵۰٪).
    // اضافه از دویدن‌های آسون همون هفته کم می‌شه (هر کدوم حداقل ۳ کیلومتر، وگرنه استراحت)، تا کل هفته از حجم برنامه بیشتر نشه
    var sideRaceDay = days.filter(function (s) { return s.type === 'race' && s.side; })[0];
    if (sideRaceDay && weeklyKm > 0) {
      var over = days.reduce(function (x, s) { return x + (s.km || 0); }, 0) - weeklyKm;
      var easyIdx = days.map(function (s, i) { return s.type === 'easy' && s.km ? i : -1; }).filter(function (i) { return i >= 0; })
        .sort(function (a, b) { return Math.abs(a - days.indexOf(sideRaceDay)) - Math.abs(b - days.indexOf(sideRaceDay)); });
      easyIdx.forEach(function (i) {
        if (over <= 0.25) return;
        var e = days[i], cut = Math.min(over, e.km);
        var nk = round05(e.km - cut);
        var keep = { date: e.date, dayName: e.dayName, dayShort: e.dayShort };
        var ns = nk >= 3 ? makeEasy(nk, zones, T('s.race2.weekEase', { race: sideRaceLabel(otherRaces(profile).filter(function (r) { return r.key === sideRaceDay.date; })[0] || { km: sideRaceDay.km }) })) : makeRest(T('s.race2.weekEase', { race: sideRaceLabel(otherRaces(profile).filter(function (r) { return r.key === sideRaceDay.date; })[0] || { km: sideRaceDay.km }) }));
        over -= e.km - (ns.km || 0);
        Object.assign(ns, keep);
        ns.label = TYPE_INFO[ns.type].label + (ns.variant ? ' (' + ns.variant + ')' : '');
        ns.hard = isHard(ns.type);
        Object.defineProperty(ns, '_ctx', { value: ctx, enumerable: false, configurable: true, writable: true });
        days[i] = ns;
      });
    }
    // دویدن آسون هیچ‌وقت بلندتر از لانگ‌ران همون هفته نیست (مثلاً اولین روز تیپر مسابقه‌ی بلند که فقط لانگ‌ران جمعه رو کوتاه می‌کرد؛ ممیزی موتور، F9)
    var longMaxW = days.reduce(function (x, s) { return s.type === 'long' ? Math.max(x, s.km || 0) : x; }, 0);
    if (longMaxW > 0) days.forEach(function (s) {
      if (s.type !== 'easy' || s.light || s.double || !(s.km > longMaxW)) return;
      s.km = longMaxW; s.target = T('s.km', { n: longMaxW }); s.steps[0] = T('s.easy', { km: longMaxW });
    });
    var totalKm = days.reduce(function (x, s) { return x + (s.km || 0); }, 0);
    var hardKm = days.reduce(function (x, s) { return x + (s.type === 'race' ? 0 : (s.hardKm || 0)); }, 0);
    var totalMin = days.reduce(function (x, s) { return x + (s.minutes || 0); }, 0);
    var vert = days.reduce(function (x, s) { return x + (s.type === 'race' ? 0 : (s.vert || 0)); }, 0);
    return {
      weekIndex: w, start: dateKey(ws), days: days, level: level, tier: tier, goal: goal,
      period: period, periodLabel: period ? PERIOD_LABELS[period] : null,
      phase: injuryWeekPhase(profile, ws) || weekPhase(profile, ws, pr, w, vol),
      volumeTarget: weeklyKm, capped: cappedKm >= 1 ? { plan: weeklyKm, km: round05(weeklyKm - cappedKm), days: nSessions } : null, b2b: b2bDay !== null, gapCap: gapFrom != null && profile.gapCap ? { plan: round05(gapFrom), km: weeklyKm, days: profile.gapCap.days } : null, vertCap: hp ? hp.cap : null, hillStage: hp ? hp.stage : null,
      zeroStage: level === 0 ? template._zero : null, zeroFinal: ZERO_FINAL,
      totalKm: round05(totalKm), totalMin: totalMin, vert: vert,
      hardPct: totalKm ? Math.round(hardKm / totalKm * 100) : 0
    };
  }

  function injuryWeekPhase(profile, ws) {
    if (!profile.injuries || !profile.injuries.length) return null;
    var ip = injuryPhase(profile, addDays(ws, 3));
    if (!ip) return null;
    return { key: ip.phase === 'off' ? 'injury' : 'injuryReturn', label: T(ip.phase === 'off' ? 'phase.injury' : 'phase.injuryReturn') };
  }
  function weekPhase(profile, ws, pr, w, vol) {
    var race = doneRaceInfo(profile, ws);
    if (w === -1 && addDays(ws, 6) >= parseDate(profile.startDate)) return { key: 'intro', label: T('phase.intro') };
    if (w < 0) return { key: 'before', label: T('phase.before') };
    if (race) {
      var we = addDays(ws, 6);
      var minDaysToRace = daysBetween(we, race.date);
      if (race.date >= ws && race.date <= we) return { key: 'race', label: T('phase.race') };
      if (race.date < ws && daysBetween(race.date, ws) < 7) return { key: 'recovery', label: T('phase.recovery') };
      if (inPostRaceRamp(profile, ws)) return { key: 'return', label: T('phase.return') };
      var taperDays = taperWeeks(race.key) * 7;
      var inTaper = Math.max(0, Math.min(7, taperDays - minDaysToRace + 1));
      if (minDaysToRace > 0 && inTaper >= 3) return { key: 'taper', label: T('phase.taper') };
    }
    if (pr.deload) return { key: 'deload', label: T('phase.deload') };
    if (w === 0) return { key: 'first', label: T('phase.first') };
    if (vol && vol.atCeiling) return { key: 'maintain', label: T('phase.maintain') };
    return { key: 'build', label: T('phase.build') };
  }

  function applyRace(profile, s, date, race, ctx, rw, level) {
    var diff = daysBetween(date, race.date); // روز تا مسابقه
    var zones = ctx.zones;
    if (diff === 0) return makeRace(profile, ctx, level);
    if (s.type === 'walkrun' && (diff > 1 || diff < -3)) return s;
    if (diff === 1) return makeRest(T('s.taper.dayBefore'));
    if (diff < 0 && diff >= -3) return makeRest(T('s.taper.recovery'));
    if (diff < -3 && diff >= -7) {
      if (s.type === 'rest') return s;
      if (rw) return makeRunWalk(rw, 0.5, T('s.taper.recoveryWeekRw'));
      return makeEasy((s.km || 4) * 0.5, zones, T('s.taper.recoveryWeek'));
    }
    // بعد از هفته‌ی اول تا آخر ریکاوری مسافت (miniTaper.post: ماراتن ۱۴ روز، نیمه ۶): بدون لانگ‌ران و جلسه‌ی شدید، مثل ریکاوری هدف فرعی.
    // لانگ‌ران آسون و نصف می‌شه (مثل روزهای ۴ تا ۷)، تا هفته‌ی ریکاوری یک دویدن بلند وسط حجم کم‌شده نداشته باشه
    if (diff < -7 && -diff <= miniTaper(race.km).post && s.type !== 'rest') {
      var rn = T('s.taper.recoveryWeek');
      if (rw) return isHard(s.type) ? makeRunWalk(rw, 0.8, rn) : s;
      if (s.type === 'long') return makeEasy((s.km || 4) * 0.5, zones, rn);
      if (isHard(s.type)) return makeEasy((s.km || 5) * 0.8, zones, rn);
      return s;
    }
    // برگشت تدریجی بعد از مسابقه در buildWeek روی حجم کل هفته اعمال می‌شه
    if (diff < 0) return s;
    var f = taperFactor(race.key, diff);
    if (f === 1 || s.type === 'rest') return s;
    var note = T('s.taper.note');
    if (rw) return makeRunWalk(rw, f, note);
    var out;
    if (s.type === 'long') {
      if (diff <= 7) return makeEasy(s.km * f, zones, note);
      out = makeLong(s.km * f, ctx, (s.segKm || 0) * f, s.kind || 'plain', { vert: s.vert ? round10(s.vert * f) : 0 });
    } else if (isHard(s.type) && diff <= 3) {
      var e = makeEasy(Math.min(6, (s.km || 5) * f), zones, note);
      e.steps.push(T('s.taper.raceStrides'));
      return e;
    } else if (s.spec) out = makeQuality(s.spec, s.specWeekly * f, ctx);
    else {
      var ez = makeEasy(s.km * f, zones, note);
      return s.double && ez.km >= 14 ? makeDouble(ez) : ez;
    }
    out.how = note + ' ' + out.how;
    return out;
  }

  function sessionFor(profile, date) {
    return buildWeek(profile, date).days[persianDayIndex(date)];
  }

  // ---------- درد: سطح، الگو، تشدید و تطبیق بار تمرین ----------
  // گام تشخیص نمی‌ده؛ فقط بار تمرین رو کم می‌کنه و در موارد جدی به متخصص ارجاع می‌ده.
  // مبنا: مدل پایش درد (Thomeé 1997؛ Silbernagel 2007): درد خفیف (حدود ۳ از ۱۰ یا کمتر) که تا صبح بعد آروم می‌شه با فعالیت
  // سبک‌تر قابل قبوله؛ درد بیشتر، درد در استراحت یا شب، ورم، لنگیدن یا نتونستن وزن انداختن = توقف دویدن و ارجاع.
  // دسته‌بندی محتاطانه‌تر از پروتکل‌های تحت نظر فیزیوتراپه، چون کاربر غیرحرفه‌ای و بدون معاینه‌ست (قاعده‌ی طراحی).
  var PAIN_AREAS = ['knee', 'shin', 'achilles', 'calf', 'foot', 'ankle', 'hip', 'thigh', 'back', 'other'];
  var PAIN_WHEN = ['during', 'after', 'rest', 'night'];
  var PAIN_FLAGS = ['swelling', 'limp', 'weight', 'worse'];   // ورم، لنگیدن، نتونستن وزن انداختن، بدتر شدن با هر قدم
  var TIER_ORDER = ['none', 'mild', 'moderate', 'severe'];
  function painTier(e) {
    if (!e) return 'none';
    var lv = Number(e.level) || 0, when = e.when || [], flags = e.flags || [];
    if (lv >= 7 || flags.length || when.indexOf('rest') >= 0 || when.indexOf('night') >= 0) return 'severe';
    if (lv >= 4) return 'moderate';
    return lv >= 1 ? 'mild' : 'none';
  }
  function tierUp(t) { return TIER_ORDER[Math.min(3, TIER_ORDER.indexOf(t) + 1)]; }
  // وضعیت درد در یک روز: آخرین ثبت درد تا اون روز، اگه بعدش «بدون درد» ثبت نشده
  // pains: { yyyy-mm-dd: { area, level, when, flags } }، checkins: چک‌این‌ها (pain: false = بدون درد؛ pain: true بدون جزئیات = ثبت قدیمی)
  function painEpisode(pains, checkins, date) {
    pains = pains || {}; checkins = checkins || {};
    var dk = dateKey(date), keys = {};
    Object.keys(pains).forEach(function (k) { keys[k] = 1; });
    Object.keys(checkins).forEach(function (k) { keys[k] = 1; });
    var list = Object.keys(keys).filter(function (k) { return k <= dk && daysBetween(parseDate(k), date) <= 28; }).sort();
    var stateOf = function (k) {
      var pe = pains[k], ci = checkins[k];
      if (pe) return painTier(pe) === 'none' ? 'free' : 'pain';
      if (ci && ci.pain === true) return 'legacy';
      if (ci && ci.pain === false) return 'free';
      return null;
    };
    var last = null, freeAfter = null;
    for (var i = list.length - 1; i >= 0; i--) {
      // «امروز دیگه درد ندارم» در همون روزِ ثبت درد: درد ثبت‌شده می‌مونه و همون روز رفع‌شده حساب می‌شه
      var pf = pains[list[i]];
      var cf = checkins[list[i]];
      if ((pf && pf.freeAt && painTier(pf) !== 'none') || (!pf && cf && cf.pain === true && cf.painFree)) { if (!freeAfter) freeAfter = list[i]; last = list[i]; break; }
      var st = stateOf(list[i]);
      if (!st) continue;
      if (st === 'free') { if (!freeAfter) freeAfter = list[i]; continue; }
      last = list[i]; break;
    }
    if (!last) return null;
    var lastEntry = pains[last] || { level: null, legacy: true, area: null, where: (checkins[last] || {}).painWhere || '' };
    var baseTier = pains[last] ? painTier(pains[last]) : 'severe';
    // بعد از ثبت «بدون درد»: اگه دوره‌ی درد متوسط یا شدید بوده، ۳ روز برگشت سبک
    if (freeAfter) {
      var since = daysBetween(parseDate(freeAfter), date);
      if (TIER_ORDER.indexOf(baseTier) >= 2 && since < 3) return { tier: 'mild', recovering: true, date: last, entry: lastEntry, base: baseTier, freeOn: freeAfter };
      return null;
    }
    // شروع این دوره (ثبت‌های درد پشت سر هم، بدون «بدون درد» بینشون)
    var startK = last, prevLevel = null, count7 = 0;
    for (var j = list.indexOf(last); j >= 0; j--) {
      var sj = stateOf(list[j]);
      if (sj === 'free') break;
      if (sj === 'pain' || sj === 'legacy') {
        startK = list[j];
        if (daysBetween(parseDate(list[j]), date) <= 6) count7++;
        if (list[j] !== last && prevLevel === null && pains[list[j]]) prevLevel = Number(pains[list[j]].level) || 0;
      }
    }
    var worse = prevLevel !== null && Number(lastEntry.level) > prevLevel;
    var persistent = count7 >= 3;
    var tier = baseTier;
    if (pains[last] && (worse || persistent)) tier = tierUp(tier);
    var days = daysBetween(parseDate(startK), date) + 1;
    return { tier: tier, base: baseTier, date: last, start: startK, days: days, entry: lastEntry, worse: worse, persistent: persistent,
      longDays: days >= 10, stale: daysBetween(parseDate(last), date) > 7, legacy: !pains[last] };
  }
  // جایگزین کم‌فشار (روز درد متوسط یا دوره‌ی توقف آسیب)
  function makeCross(note, injury) {
    return { type: 'rest', km: null, hardKm: 0, target: T(injury ? 'inj.crossTarget' : 'painPlan.crossTarget'), cross: true,
      steps: [T('painPlan.crossStep'), T('painPlan.crossStep2')], how: note || '' };
  }
  // تطبیق جلسه با وضعیت درد. خروجی { session, adaptation } مثل adaptSession
  function painAdjust(s, ep, zones) {
    if (!ep || !s) return null;
    var t = ep.tier, off = s.type === 'rest' || s.type === 'none' || s.type === 'cancelled';
    var ad = { kind: 'pain', tier: t, area: ep.entry.area || null, where: ep.entry.where || '', level: ep.entry.level, persistent: ep.persistent, worse: ep.worse,
      longDays: ep.longDays, recovering: !!ep.recovering, legacy: !!ep.legacy, stale: !!ep.stale, since: ep.start || ep.date };
    var msg = T('painPlan.msg.' + (ep.recovering ? 'recovering' : t));
    ad.message = msg;
    if (off) return { session: s, adaptation: ad };
    var n;
    if (t === 'severe') {
      n = { type: 'cancelled', km: null, hardKm: 0, target: '—', steps: [T('painPlan.severeStep'), T('painPlan.severeStep2')], how: msg };
    } else if (t === 'moderate') {
      n = makeCross(msg);
      if (s.type === 'race') n.steps.unshift(T('painPlan.raceNo'));
    } else {
      // خفیف: حجم کمتر، بدون اینتروال، تپه، تمپو و بخش تند؛ مسابقه با تصمیم خود دونده می‌مونه
      if (s.type === 'race') { ad.raceKept = true; return { session: s, adaptation: ad }; }
      if (s.type === 'runwalk' || s.type === 'walkrun') { n = JSON.parse(JSON.stringify(s)); n.how = msg + ' ' + (n.how || ''); n.steps = n.steps.concat([T('painPlan.mildRw')]); }
      else if (s.km) n = makeEasy(Math.min(s.km, Math.max(3, s.km * (isHard(s.type) ? 0.7 : 0.8))), zones, msg);   // هیچ‌وقت بیشتر از جلسه‌ی اصلی نه
      // پیاده‌روی (جلسه‌ی دقیقه‌ای): پیاده‌روی آسون و کوتاه‌تر، بدون بخش تند یا تپه
      else if (s.walk && s.minutes) {
        n = makeWalkEasyLike(s, Math.max(10, Math.round(s.minutes * (isHard(s.type) ? 0.7 : 0.8) / 5) * 5), false, true);
        n.how = msg + ' ' + (n.how || '');
      }
      else return { session: s, adaptation: ad };
    }
    return { session: withDay(n, s), adaptation: ad };
  }

  // ---------- تطبیق هوشمند با چک‌این روزانه ----------
  // درجه‌بندی‌شده (خفیف / متوسط / جدی) و آگاه از تاریخچه‌ی چند روز اخیر؛ درد همیشه = توقف کامل.
  //  خفیف: خستگی ۳ یا یک شب خواب ضعیف → کاهش کوچک حجم/تکرار، همون نوع جلسه
  //  متوسط: خستگی ۴، دو شب خواب ضعیف یا خستگی ۳ چندروزه → نسخه‌ی سبک‌تر همون جلسه، یا تمپوی ملایم اگه عوامل روی هم جمع شدن
  //  جدی: خستگی ۵، خواب خیلی بد پشت‌سرهم یا خستگی بالای چندروزه → ایزی ران کوتاه یا استراحت فعال
  // هر تصمیم با دلیل (علت → معنی → ریسک → تصمیم) و اثرش روی هفته و هدف توضیح داده می‌شه.
  function poorSleep(c) { return !!c && (c.sleep <= 2 || (c.hours > 0 && c.hours < 6)); }
  function veryPoorSleep(c) { return !!c && (c.sleep === 1 || (c.hours > 0 && c.hours < 5)); }
  // hist: چک‌این روزهای قبل، از دیروز به عقب
  function readiness(ci, hist) {
    var F = Number(ci.fatigue) || 0, i;
    var streak3 = 0, streak4 = 0, sleepStreak = poorSleep(ci) ? 1 : 0;
    for (i = 0; i < hist.length && hist[i] && hist[i].fatigue >= 3; i++) streak3++;
    for (i = 0; i < hist.length && hist[i] && hist[i].fatigue >= 4; i++) streak4++;
    if (sleepStreak) for (i = 0; i < hist.length && poorSleep(hist[i]); i++) sleepStreak++;
    var tier = null;
    if (F >= 5 || (veryPoorSleep(ci) && sleepStreak >= 2) || (F >= 4 && streak4 >= 2) || (sleepStreak >= 3 && F >= 3)) tier = 'severe';
    else if (F === 4 || sleepStreak >= 2 || (F === 3 && streak3 >= 2)) tier = 'moderate';
    else if (F === 3 || poorSleep(ci)) tier = 'mild';
    return {
      tier: tier, F: F, S: Number(ci.sleep) || 0, H: Number(ci.hours) || 0, streak3: streak3, streak4: streak4, sleepStreak: sleepStreak,
      // چند عامل هم‌زمان (خستگی بالا + خواب بد یا خستگی روزهای قبل) → واکنش یک درجه جدی‌تر
      compound: (F >= 4 && (poorSleep(ci) || streak3 >= 1)) || (sleepStreak >= 2 && F >= 3),
      rest: (F >= 5 && poorSleep(ci)) || (F >= 4 && streak4 >= 2) || sleepStreak >= 3,
      fresh: F <= 2 && !poorSleep(ci) && !ci.pain
    };
  }
  function joinList(parts) {
    if (parts.length <= 1) return parts.join('');
    return parts.slice(0, -1).join(T('adapt.comma')) + T('adapt.and') + parts[parts.length - 1];
  }
  function reasonText(r) {
    var p = [];
    if (r.F >= 3) p.push(T('adapt.r.fatigue', { n: r.F }));
    if (r.sleepStreak >= 2) p.push(T('adapt.r.sleepStreak', { n: r.sleepStreak }));
    else if (r.H > 0 && r.H < 6) p.push(T('adapt.r.hours', { n: r.H }));
    else if (r.S && r.S <= 2) p.push(T('adapt.r.sleep', { n: r.S }));
    if (r.streak4 >= 1) p.push(T('adapt.r.streak4', { n: r.streak4 }));
    else if (r.streak3 >= 1 && r.F >= 3) p.push(T('adapt.r.streak3', { n: r.streak3 }));
    return joinList(p);
  }
  // سه چک‌این آخر در ۴ روز گذشته (روز بدون چک‌این، مثلاً روز استراحت، رشته رو قطع نمی‌کنه)
  function histFor(date, checkins, prevCheckin) {
    if (!checkins || !date) return [prevCheckin || null];
    var d = parseDate(date), out = [];
    for (var i = 1; i <= 4 && out.length < 3; i++) { var c = checkins[dateKey(addDays(d, -i))]; if (c) out.push(c); }
    return out;
  }
  var INTENSE = ['interval', 'reps', 'hills', 'fartlek'];
  function withDay(n, s) {
    n.date = s.date; n.dayName = s.dayName; n.dayShort = s.dayShort;
    n.label = TYPE_INFO[n.type].label + (n.variant ? ' (' + n.variant + ')' : '');
    n.hard = isHard(n.type); n.original = s;
    return n;
  }
  // تکرار کوتاه‌تر وقتی تعداد تکرار به حداقل رسیده (مثلاً ۳ × ۱۰۰۰ → ۳ × ۸۰۰)
  var REP_DOWN = { 2000: 1600, 1600: 1200, 1200: 1000, 1000: 800, 800: 600, 600: 400 };
  function rebuild(s, factor, type, rep) {
    var ctx = s._ctx;
    if (!ctx || !s.spec) return null;
    WU_LEVEL = ctx.level;
    var spec = {};
    for (var k in s.spec) spec[k] = s.spec[k];
    if (type) { spec.type = type; delete spec.form; delete spec.rep; }
    if (rep) spec.rep = rep;
    return makeQuality(spec, s.specWeekly * factor, ctx);
  }
  // همون جلسه، سبک‌تر: اول تکرار کمتر، اگه نشد تکرار کوتاه‌تر
  function lighter(s, factor, need) {
    var a = rebuild(s, factor);
    if (a && a.hardKm < s.hardKm * need) return a;
    var rep = s.spec && (s.spec.rep || (s.spec.type === 'midInt' ? 1000 : s.spec.type === 'longInt' ? 1600 : s.spec.type === 'shortInt' ? 400 : 0));
    while (rep && REP_DOWN[rep]) {
      rep = REP_DOWN[rep];
      var b = rebuild(s, factor, null, rep);
      if (b && b.hardKm < s.hardKm * need) return b;
    }
    return null;
  }
  // نسخه‌ی تطبیق‌یافته‌ی جلسه بر اساس درجه؛ { session, act, params } یا null (بدون تغییر ساختاری)
  function adaptedVersion(s, r, zones) {
    if (WALK_TYPES.indexOf(s.type) >= 0) return walkAdapted(s, r);
    var t = s.type, label = s.label;
    var rw = t === 'runwalk' || t === 'walkrun';
    if (r.tier === 'severe') {
      if (r.rest || rw) return { session: { type: 'rest', km: null, hardKm: 0, target: T('cycle.activeRestTarget'), steps: [T('cycle.activeRestStep')], how: T('cycle.activeRestHow') }, act: 'rest' };
      var ekm = Math.max(3, Math.min(t === 'easy' ? (s.km || 5) * 0.6 : 6, (s.km || 5) * 0.5));
      return { session: makeEasy(ekm, zones), act: 'easy', params: { km: round05(Math.max(2, ekm)) } };
    }
    if (rw) return r.tier === 'moderate' ? { session: null, act: 'rwShorter' } : null;
    if (t === 'long') {
      var f = r.tier === 'moderate' ? 0.75 : 0.9;
      var ctx = s._ctx;
      if (!ctx || !s.km) return null;
      var lg = makeLong(s.km * f, ctx, (s.segKm || 0) * f * 0.5, s.kind === 'mp' ? 'plain' : (s.kind || 'plain'), { vert: s.vert ? round10(s.vert * f) : 0 });
      return { session: lg, act: 'shorterLong', params: { km: lg.km, orig: s.km } };
    }
    if (t === 'easy') {
      if (r.tier === 'mild') return null;
      var e = makeEasy((s.km || 5) * 0.8, zones);
      return { session: e, act: 'shorterEasy', params: { km: e.km, orig: s.km } };
    }
    if (s.hard && s.spec) {
      var intense = INTENSE.indexOf(t) >= 0;
      if (r.tier === 'mild') {
        var m = lighter(s, 0.8, 0.9);
        return m ? { session: m, act: 'fewer', params: { label: label }, moreRest: false } : null;
      }
      // متوسط: اگه عوامل روی هم جمع شدن، جلسه‌ی شدید → تمپوی ملایم؛ وگرنه همون جلسه با حجم کمتر و استراحت بیشتر
      if (!r.compound || !intense) {
        var l = lighter(s, 0.6, 0.75);
        if (l) return { session: l, act: 'fewer', params: { label: label }, moreRest: intense };
      }
      // تمپوی ملایم حداقل ۳ کیلومتر (دو تکه با جاگ بین‌شون)
      var mt = rebuild(s, Math.max(intense ? 0.7 : 0.55, 3 / ((s.specWeekly * s.spec.share) || 3)), 'tempoMild');
      if (mt) return { session: mt, act: 'mildTempo', params: { label: label } };
    }
    return null;
  }
  // پیدا کردن روز جبران جزئی در همون هفته: اولین ایزی ران حداقل دو روز بعد، که فرداش جلسه‌ی سخت نیست
  // استراید کوتاهه و قبل از لانگ‌ران هم مشکلی نداره؛ بقیه‌ی افزودنی‌ها نه قبل از هیچ جلسه‌ی سختی
  function makeupDay(week, idx, strides) {
    for (var j = idx + 2; j < 7; j++) {
      var s = week.days[j], next = week.days[j + 1];
      if (s.type === 'easy' && !s.double && (!next || !next.hard || (strides && next.type === 'long'))) return j;
    }
    return -1;
  }
  function isStridesMakeup(orig, adapted) {
    return lostStim(orig, adapted) >= 0.3 && INTENSE.indexOf(orig.type) >= 0;
  }
  // تحریک تمرینی وزن‌دار با شدت (تمپوی ملایم جای اینتروال رو کامل پر نمی‌کنه)
  function stimulus(s) {
    if (!s || !s.hardKm) return 0;
    var w = INTENSE.indexOf(s.type) >= 0 ? 1 : s.type === 'tempo' ? (s.spec && s.spec.type === 'tempoMild' ? 0.5 : 0.8) : s.type === 'long' ? 0.6 : 0;
    return s.hardKm * w;
  }
  function lostStim(orig, adapted) { return Math.max(0, stimulus(orig) - stimulus(adapted)); }
  function makeupWhat(orig, adapted) {
    var lostHard = lostStim(orig, adapted);
    if (lostHard >= 0.3) return INTENSE.indexOf(orig.type) >= 0 ? T('adapt.what.strides') : T('adapt.what.steady');
    var lostKm = (orig.km || 0) - (adapted && adapted.km || 0);
    var x = round05(Math.min(lostKm / 3, 3));
    return x >= 1 ? T('adapt.what.km', { n: x }) : null;
  }
  function weekImpact(profile, s, adapted, r) {
    var date = parseDate(s.date), race = raceInfo(profile);
    var toRace = race ? daysBetween(date, race.date) : null;
    var out = { kind: null, text: '' };
    var lostHard = lostStim(s, adapted), lostKm = (s.km || 0) - (adapted && adapted.km || 0);
    if (toRace !== null && toRace >= 0 && toRace <= 14) out = { kind: 'raceNear', text: T('adapt.impact.raceNear', { n: toRace }) };
    else if (lostHard < 0.3 && lostKm < 1.5) out = { kind: 'tiny', text: T('adapt.impact.tiny') };
    else {
      var week = buildWeek(profile, date), idx = persianDayIndex(date), j = makeupDay(week, idx, isStridesMakeup(s, adapted)), what = makeupWhat(s, adapted);
      if (j >= 0 && what) out = { kind: 'makeup', day: week.days[j].date, text: T('adapt.impact.makeup', { day: week.days[j].dayName, what: what }) };
      else out = { kind: 'noRoom', text: T('adapt.impact.noRoom') };
    }
    if (r.tier === 'severe' || r.streak4 >= 2 || r.sleepStreak >= 3) out.text += T('adapt.impact.persist');
    return out;
  }
  // جبران جزئی روی روز D: اگه یک جلسه‌ی قبلی همین هفته سبک شده و روز جبرانش امروزه و امروز حالت خوبه
  function makeupFor(session, ci, opts) {
    if (!opts || !opts.profile || !opts.checkins || session.type !== 'easy' || !ci) return null;
    var r = readiness(ci, histFor(session.date, opts.checkins));
    if (!r.fresh) return null;
    var d = parseDate(session.date), week = buildWeek(opts.profile, d), idx = persianDayIndex(d);
    for (var i = 0; i < idx - 1; i++) {
      var e = week.days[i], eci = opts.checkins[e.date];
      if (!eci || eci.pain || ['rest', 'none'].indexOf(e.type) >= 0) continue;
      var core = adaptCore(e, eci, histFor(e.date, opts.checkins), paceZones(opts.profile));
      if (!core || !core.changed || !opts.profile) continue;
      if (makeupDay(week, i, isStridesMakeup(e, core.session)) !== idx) continue;
      var what = makeupWhat(e, core.session);
      if (what) return { from: e.dayName, what: what, text: T('adapt.makeupBox.text', { day: e.dayName, what: what }) };
    }
    return null;
  }
  // هسته‌ی تصمیم (بدون اثر هفتگی): { session, changed, r, version }
  function adaptCore(session, checkin, hist, zones) {
    var r = readiness(checkin, hist);
    if (!r.tier || ['rest', 'none', 'race', 'cancelled'].indexOf(session.type) >= 0) return { session: session, changed: false, r: r, version: null };
    var v = adaptedVersion(session, r, zones);
    if (v && v.session) {
      var n = withDay(v.session, session);
      if (v.moreRest) n.steps = n.steps.concat([T('adapt.moreRestStep')]);
      return { session: n, changed: true, r: r, version: v };
    }
    return { session: session, changed: false, r: r, version: v };
  }
  // opts (اختیاری): { profile, checkins } برای تاریخچه، اثر هفتگی و جبران جزئی
  function adaptSession(session, checkin, prevCheckin, zones, opts) {
    if (!checkin) return { session: session, adaptation: null };
    if (checkin.pain) {
      var c = {
        type: 'cancelled', label: TYPE_INFO.cancelled.label, hard: false, km: null, hardKm: 0, target: '—',
        date: session.date, dayName: session.dayName, original: session,
        steps: [T('adapt.noTrain')], how: T('painMessage')
      };
      return { session: c, adaptation: { kind: 'pain', message: T('painMessage') } };
    }
    var hist = histFor(session.date, opts && opts.checkins, prevCheckin);
    var core = adaptCore(session, checkin, hist, zones), r = core.r;
    if (!r.tier) {
      var mk = makeupFor(session, checkin, opts);
      if (mk) {
        var ms = {};
        for (var k in session) ms[k] = session[k];
        ms.makeup = mk;
        return { session: ms, adaptation: null };
      }
      return { session: session, adaptation: null };
    }
    if (session.type === 'rest' || session.type === 'none') return { session: session, adaptation: null };
    var reasons = reasonText(r);
    var why = T('adapt.because', { reasons: reasons });
    if (session.type === 'race') {
      return { session: session, adaptation: { kind: 'caution', tier: r.tier, message: T('adapt.race', { why: reasons }) } };
    }
    var v = core.version, act = v ? v.act : WALK_TYPES.indexOf(session.type) >= 0 ? 'keepWalk' : (session.hard ? 'keepHard' : session.type === 'long' ? 'keepLong' : 'keepEasy');
    var meaning = T('adapt.mean.' + r.tier) + ((r.streak3 >= 2 || r.streak4 >= 1 || r.sleepStreak >= 2) && r.tier !== 'mild' ? T('adapt.mean.accum') : '');
    var risk = !core.changed && !v ? '' : r.tier === 'mild' ? (session.hard ? T('adapt.risk.mildHard') : '') :
      T(session.hard && session.type !== 'long' ? 'adapt.risk.hard' : session.type === 'long' ? 'adapt.risk.long' : 'adapt.risk.easy', { label: session.label });
    var p = (v && v.params) || {};
    var main = core.changed && core.session.steps && core.session.steps.length ? core.session.steps[0] : '';
    var action = T('adapt.act.' + act, { label: session.label, main: main, km: p.km, orig: p.orig }) +
      (v && v.moreRest ? T('adapt.act.fewerRest') : '') + (session.double && r.tier !== 'mild' ? T('adapt.act.dropPm') : '');
    var impact = opts && opts.profile && core.changed ? weekImpact(opts.profile, session, core.session, r) : null;
    var ad = {
      kind: core.changed ? 'downgrade' : 'note', tier: r.tier, act: act,
      why: why + ' ' + meaning + (risk ? ' ' + risk : ''), action: action,
      impact: impact ? impact.text : '', impactKind: impact ? impact.kind : null, makeupDay: impact && impact.day || null
    };
    ad.message = ad.why + ' ' + ad.action + (ad.impact ? ' ' + ad.impact : '');
    return { session: core.session, adaptation: ad };
  }
  // خلاصه‌ی هفته: جلسه‌های این هفته تا امروز (با چک‌این یا انجام‌شده) طبق برنامه / تعدیل‌شده
  function weekAdaptSummary(profile, checkins, done, date) {
    date = parseDate(dateKey(date));
    var week = buildWeek(profile, date), zones = paceZones(profile), a = 0, b = 0;
    week.days.forEach(function (s) {
      if (s.date > dateKey(date) || ['rest', 'none'].indexOf(s.type) >= 0) return;
      var ci = checkins[s.date];
      if (!ci && !(done && done[s.date])) return;
      if (ci && ci.pain) { b++; return; }
      var r = ci ? adaptSession(s, ci, null, zones, { checkins: checkins }) : null;
      if (r && r.adaptation && r.adaptation.kind === 'downgrade') b++; else a++;
    });
    var g = goalInfo(profile), race = raceInfo(profile);
    var goal = race ? T('adapt.goal.race', { race: goalLabel(g), date: I18N.date(race.date) }) : T('adapt.goal.general');
    var text = T('adapt.summary.line', { a: T('adapt.summary.n', { n: a }), b: T('adapt.summary.n', { n: b }) }) +
      T(b >= 3 ? 'adapt.summary.many' : 'adapt.summary.ok', { goal: goal });
    return { asPlanned: a, adapted: b, text: text };
  }

  // ---------- چرخه‌ی قاعدگی (اختیاری؛ فقط با رضایت و داده‌ی خود کاربر) ----------
  // فاز تخمینی هر روز از تاریخ شروع آخرین پریود، طول چرخه و طول پریود:
  //  period (روز ۱ تا P؛ روز ۱ و ۲ = heavy) → follicular → ovulation (حدود ۱۴ روز قبل از پریود بعدی، ±۲ روز)
  //  → luteal → lateLuteal (۵ روز آخر). برنامه هیچ‌وقت خودکار عوض نمی‌شه؛ فقط پیشنهاد می‌ده.
  // شروع‌های ثبت‌شده (cycle.starts) + آخرین شروع؛ مرتب و بدون تکرار
  function cycleStarts(profile) {
    var c = (profile && profile.cycle) || {}, set = {};
    (c.starts || []).concat(c.lastStart ? [c.lastStart] : []).forEach(function (k) { if (/^\d{4}-\d{2}-\d{2}$/.test(k)) set[k] = 1; });
    return Object.keys(set).sort();
  }
  // طول چرخه‌ی واقعی از شروع‌های ثبت‌شده (میانه‌ی حداکثر ۶ فاصله‌ی اخیر بین ۲۱ و ۴۵ روز؛ حداقل ۲ فاصله)، وگرنه عدد واردشده.
  // بی‌نظمی (برای پیام ملایم مشورت با پزشک، نه تشخیص): اختلاف کوتاه‌ترین و بلندترین فاصله‌ی اخیر بیشتر از ۹ روز،
  // فاصله‌ی خارج از ۲۱ تا ۴۵ روز، یا بیش از ۹۰ روز بدون شروع تازه (حدودهای رایج بالینی؛ ACOG 2015).
  // ثبت جاافتاده: فاصله‌ای (بالای ۴۵ روز، یا با تکه‌های دست‌کم ۲۱ روزه) نزدیک به ۲ یا ۳ برابر طول معمول (±۲۰٪، حداقل ۵ روز؛ اختلاف عادی ماه‌به‌ماه تا ۷ روزه) احتمالاً یعنی شروع یک دوره ثبت نشده، نه چرخه‌ی نامنظم.
  // اون فاصله به چند فاصله‌ی برابر تقسیم می‌شه و به‌جای هشدار نامنظمی، از کاربر خواسته می‌شه تاریخ رو ثبت کنه.
  function cycleStats(profile, now) {
    var c = (profile && profile.cycle) || {}, st = cycleStarts(profile), raw = [];
    for (var i = 1; i < st.length; i++) raw.push(daysBetween(parseDate(st[i - 1]), parseDate(st[i])));
    var manual = clamp(Number(c.cycleLen) || 28, 21, 45);
    var okRaw = raw.slice(-6).filter(function (g) { return g >= 21 && g <= 45; });
    // طول معمول: میانه‌ی فاصله‌های عادی اخیر (حداقل ۲ تا)، وگرنه عددی که کاربر وارد کرده
    var L0 = okRaw.length >= 2 ? median(okRaw) : manual;
    // دور دوم: تکه‌های فاصله‌های خیلی بلند (بالای ۴۵ روز) که با این طول به ۲ یا ۳ تکه‌ی عادی تقسیم می‌شن هم در میانه حساب می‌شن؛
    // وگرنه با چند ثبت جاافتاده فقط یکی دو فاصله‌ی سالم می‌مونه و طول معمول (و تشخیص ثبت جاافتاده) غلط درمیاد
    // (فقط تکه‌هایی که خودشون در بازه‌ی مجاز طول اولیه هستن؛ فاصله‌ی واقعاً نامنظم طول معمول رو جابه‌جا نمی‌کنه)
    var okAll = okRaw.slice(), tol0 = Math.max(5, L0 * 0.2);
    raw.slice(-6).forEach(function (g) {
      var n0 = Math.round(g / L0);
      if (g > 45 && n0 >= 2 && n0 <= 3 && Math.abs(g / n0 - L0) <= tol0) for (var q = 0; q < n0; q++) okAll.push(g / n0);
    });
    if (okAll.length >= 3) L0 = median(okAll);
    var tol = Math.max(5, L0 * 0.2), gaps = [], missed = [];
    raw.forEach(function (g, j) {
      var n = Math.round(g / L0);
      // نه فقط بالای ۴۵ روز: با چرخه‌ی کوتاه (مثلاً ۲۱ تا ۲۳ روز) یک ثبت جاافتاده فاصله‌ی ۴۲ تا ۴۵ روز می‌سازه؛
      // شرط: هر تکه دست‌کم ۲۱ روز (کوتاه‌ترین چرخه‌ی عادی)
      if ((g > 45 || g / n >= 21) && n >= 2 && n <= 3 && Math.abs(g / n - L0) <= tol) {
        for (var k = 0; k < n; k++) gaps.push(Math.round(g / n));
        missed.push({ from: st[j], to: st[j + 1], days: g, n: n - 1 });
      } else gaps.push(g);
    });
    var recent = gaps.slice(-6), ok = recent.filter(function (g) { return g >= 21 && g <= 45; });
    var computed = ok.length >= 2 ? Math.round(median(ok)) : null;
    var out = { starts: st, gaps: recent, length: computed || manual, computed: !!computed, manual: manual, flags: [], missed: missed.filter(function (m) { return raw.slice(-6).indexOf(m.days) >= 0; }) };
    if (out.missed.length) out.flags.push('missed');
    if (recent.length >= 3 && Math.max.apply(null, recent) - Math.min.apply(null, recent) > 9) out.flags.push('variable');
    if (recent.some(function (g) { return g < 21 || g > 45; })) out.flags.push('outOfRange');
    if (now && st.length) {
      var since = daysBetween(parseDate(st[st.length - 1]), now);
      out.since = since;
      if (since > 90) out.flags.push('absent');
      else if (since > out.length + 10) out.flags.push('late');
    }
    return out;
  }
  function median(a) { var v = a.slice().sort(function (x, y) { return x - y; }), m = Math.floor(v.length / 2); return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; }
  // شروع تازه ثبت می‌شه؛ شروعی که تا ۷ روز با یکی از قبلی‌ها فاصله داره همون دوره‌ست (جایگزین می‌شه)
  function logPeriodStart(profile, key) {
    var c = profile.cycle = profile.cycle || {};
    var st = cycleStarts(profile).filter(function (k) { return Math.abs(daysBetween(parseDate(k), parseDate(key))) > 7; });
    st.push(key); st.sort();
    c.starts = st.slice(-24);
    c.lastStart = st[st.length - 1];
    return c;
  }
  function cycleSettings(profile) {
    var c = profile && profile.cycle;
    if (!c || !c.enabled || !c.lastStart || !cycleAllowed(profile)) return null;
    var st = cycleStarts(profile), L = cycleStats(profile).length, P = clamp(Number(c.periodLen) || 5, 2, 10);
    return { start: parseDate(st[st.length - 1]), L: L, P: Math.min(P, L - 10) };
  }
  // هر چیزی درباره‌ی چرخه‌ی قاعدگی (فرم، چک‌این، برنامه، تنظیمات، آموزش، متن‌های سلامت) فقط وقتی جنسیت «زن» انتخاب شده؛
  // مرد یا «ترجیح می‌دم نگم» یا هنوز انتخاب‌نشده: هیچ بخشی، گزینه‌ای یا متنی از چرخه نمایش داده نمی‌شه
  function cycleAllowed(profile) { return !!profile && profile.sex === 'female'; }
  function cycleInfo(profile, date) {
    var c = cycleSettings(profile);
    if (!c) return null;
    var k = ((daysBetween(c.start, date) % c.L) + c.L) % c.L;  // روز چرخه از ۰
    var ov = c.L - 14;
    var phase = k < c.P ? 'period' : (k >= ov - 2 && k <= ov + 1) ? 'ovulation' : k < ov - 2 ? 'follicular' : k >= c.L - 5 ? 'lateLuteal' : 'luteal';
    return { phase: phase, day: k + 1, heavy: phase === 'period' && k < 2, length: c.L, nextStart: addDays(date, c.L - k) };
  }
  // شروع پریود بعدی (اگه امروز روز پریوده، شروع پریود فعلی هم برگردونده می‌شه)
  function nextPeriod(profile, today) {
    var info = cycleInfo(profile, today);
    if (!info) return null;
    return { date: info.phase === 'period' ? addDays(today, -(info.day - 1)) : info.nextStart, inPeriod: info.phase === 'period', day: info.day,
      next: info.nextStart, daysTo: info.phase === 'period' ? 0 : daysBetween(today, info.nextStart) };
  }
  // پیشنهاد تطبیق برای یک جلسه‌ی سخت؛ خودِ کاربر تصمیم می‌گیره (adapt / rest / keep)
  function cycleSuggestion(session, info, zones) {
    if (!info || !session || !session.hard || session.type === 'race') return null;
    if (info.phase !== 'period' && info.phase !== 'lateLuteal') return null;
    var km = session.km ? Math.max(Math.min(4, session.km), round05(session.km * (info.heavy ? 0.5 : 0.65))) : 4;
    var alt = makeEasy(km, zones || null, T(info.phase === 'period' ? 'cycle.altNote' : 'cycle.altNoteLuteal'));
    var rest = info.phase === 'period' ? { type: 'rest', km: null, hardKm: 0, target: T('cycle.activeRestTarget'), steps: [T('cycle.activeRestStep')], how: T('cycle.activeRestHow') } : null;
    return { phase: info.phase, heavy: info.heavy, day: info.day, alt: alt, rest: rest };
  }
  var CYCLE_PHASES = ['period', 'follicular', 'ovulation', 'luteal', 'lateLuteal'];

  // ---------- روزهای پریود: تنظیم خودکار برنامه طبق انتخاب کاربر ----------
  // cycle.periodMode = پیش‌فرض: 'normal' (طبق برنامه) | 'easy' (فقط سبک) | 'rest' (استراحت کامل)
  // cycle.periodOverrides = { تاریخ شروع تخمینی یک دوره: حالت }؛ فقط همون دوره، پیش‌فرض ماه‌های بعد دست نمی‌خوره.
  // تخمین شروع با «پریودم امروز شروع شد» چند روز جابه‌جا می‌شه، پس تا ۷ روز اختلاف هنوز همون دوره‌ست
  // (کوتاه‌ترین چرخه ۲۱ روزه، پس دو دوره هیچ‌وقت با هم قاطی نمی‌شن).
  var PERIOD_MODES = ['normal', 'easy', 'rest'];
  function periodOverrideFor(profile, start) {
    var ov = (profile.cycle && profile.cycle.periodOverrides) || {}, best = null, bestD = 8;
    Object.keys(ov).forEach(function (k) {
      if (PERIOD_MODES.indexOf(ov[k]) < 0) return;
      var d = Math.abs(daysBetween(parseDate(k), start));
      if (d < bestD) { best = { key: k, mode: ov[k] }; bestD = d; }
    });
    return best;
  }
  function periodEntry(profile, start, current) {
    var c = cycleSettings(profile), def = profile.cycle.periodMode, o = periodOverrideFor(profile, start);
    var known = PERIOD_MODES.indexOf(def) >= 0;
    return { start: dateKey(start), end: dateKey(addDays(start, c.P - 1)), current: !!current, def: known ? def : null,
      mode: o ? o.mode : (known ? def : null), overridden: !!o, overrideKey: o ? o.key : null };
  }
  // تنظیم یک روز مشخص؛ null = روز پریود نیست یا کاربر هنوز حالتی انتخاب نکرده (همون پیشنهاد روزانه‌ی قبلی)
  function periodPlan(profile, date) {
    var info = cycleInfo(profile, date);
    if (!info || info.phase !== 'period') return null;
    var e = periodEntry(profile, addDays(date, -(info.day - 1)), true);
    if (!e.mode) return null;
    e.info = info;
    return e;
  }
  // جلسه‌ی جایگزین یک روز پریود؛ null = بدون تغییر (حالت عادی، روز استراحت، جلسه‌ی از قبل سبک، یا مسابقه که هیچ‌وقت خودکار عوض نمی‌شه)
  function periodSession(session, plan, zones) {
    if (!plan || !session || plan.mode === 'normal') return null;
    var t = session.type;
    if (t === 'race' || t === 'rest' || t === 'none' || t === 'cancelled') return null;
    if (plan.mode === 'rest') {
      return { type: 'rest', km: null, hardKm: 0, target: T('cycle.fullRestTarget'), steps: [T('cycle.fullRestStep')], how: T('cycle.fullRestHow') };
    }
    // «فقط سبک» = هم شدت و هم حجم: همه‌ی جلسه‌های دویدن (حتی ایزی ران) به ۶۵٪ حجم، روزهای ۱ و ۲ به ۵۰٪،
    // و هیچ جلسه‌ای در روزهای پریود بیشتر از ۱۰ کیلومتر نیست (لانگ‌ران ۲۰ کیلومتری ایزی ران ۱۳ کیلومتری نمی‌شه)
    var f = plan.info.heavy ? PERIOD_EASY_HEAVY : PERIOD_EASY_FACTOR;
    if (!session.km && session.minutes) {
      // جلسه‌های زمانی (دو-پیاده): کوتاه‌تر، حداقل ۱۰ دقیقه
      var min = Math.max(10, Math.round(session.minutes * f / 5) * 5);
      if (min >= session.minutes) return null;
      var tm = JSON.parse(JSON.stringify(session));
      delete tm.original;
      tm.minutes = min; tm.target = T('s.min', { n: min });
      tm.steps = [T('cycle.periodShortSteps', { min: min })].concat(tm.steps || []);
      tm.how = (tm.how ? tm.how + ' ' : '') + T('cycle.periodEasyNote');
      tm.periodCut = { from: session.minutes, to: min, unit: 'min' };
      return tm;
    }
    if (!session.km) return null;
    var km = Math.min(PERIOD_MAX_KM, Math.max(Math.min(3, session.km), round05(session.km * f)));
    if (km >= session.km && !isHard(t)) return null;
    var e = makeEasy(Math.min(km, session.km), zones || null, T('cycle.periodEasyNote'));
    e.periodCut = { from: session.km, to: e.km, unit: 'km', intensity: isHard(t) };
    return e;
  }
  var PERIOD_EASY_FACTOR = 0.65, PERIOD_EASY_HEAVY = 0.5, PERIOD_MAX_KM = 10;
  // دوره‌های پیش رو (دوره‌ی فعلی هم اگه الان پریوده) برای تنظیم دستی در پروفایل
  function periodsAhead(profile, today, n) {
    var c = cycleSettings(profile);
    if (!c) return [];
    var info = cycleInfo(profile, today), inP = info.phase === 'period';
    var first = inP ? addDays(today, -(info.day - 1)) : info.nextStart, out = [];
    for (var i = 0; i < n; i++) out.push(periodEntry(profile, addDays(first, i * c.L), i === 0 && inP));
    return out;
  }

  // ---------- هشدارهای پروفایل ----------
  function profileWarnings(profile, today) {
    var out = [];
    var a = assessLevel(profile); // یادداشت‌های سطح (مثل پیام احتیاط) توی کارت سطح نشون داده می‌شن
    if (profile.structured === false && 'CDE'.indexOf(a.info.tier) >= 0)
      out.push(T('warn.structured'));
    var race = raceInfo(profile), goal = goalInfo(profile);
    if (race) {
      var weeks = Math.floor(daysBetween(today, race.date) / 7);
      var need = minPrepWeeks(goal, a.level);
      if (daysBetween(today, race.date) >= 0 && weeks < need) {
        out.push(T('warn.prep', { weeks: weeks, n: weeks, level: a.level, name: a.info.name, goal: goalLabel(goal), need: need }));
      }
    }
    if (goal.category === 'ultra') {
      if (a.level <= 4) out.push(T('warn.ultraEarly', { level: a.level }));
      if (goal.altitude >= 2000) out.push(T('warn.altitude', { alt: goal.altitude }));
      if (goal.netDownhill) out.push(T('warn.downhill'));
    }
    if (a.volume && a.volume.reason === 'injury') out.push(T('warn.recentInjury'));
    if (a.volume && a.volume.reason === 'illness') out.push(T('warn.recentIllness'));
    if (profile.injury && profile.injury.trim())
      out.push(T('warn.injury'));
    if (profile.age >= 50) out.push(T('warn.age50'));
    if (profile.age < 18) out.push(T('warn.under18'));
    if (bmi(profile) >= 30) out.push(T('warn.bmi'));
    if ((profile.days || []).length < 2) out.push(T('warn.oneDay'));
    if (a.level >= 9) out.push(T('warn.elite', { level: a.level }));
    return out;
  }

  var LOCATION_TIPS = i18nMap(['park', 'gym', 'treadmill', 'road'], 'location.tips');
  var LOCATION_LABELS = i18nMap(['park', 'gym', 'treadmill', 'road'], 'location.labels');

  // =====================================================================
  // آنالیز پیشرفت: همه از داده‌ی واقعی کاربر (جلسه‌های انجام‌شده، چک‌این‌ها، RPE بعد از جلسه، رکوردها)
  // =====================================================================
  // RPE پیش‌فرض هر نوع جلسه (اگه کاربر بعد از جلسه RPE ثبت نکرده باشه)
  var LOAD_RPE = { walkEvent: 5, walkEasy: 3, walkBrisk: 5, walkPower: 7, walkLong: 4.5, easy: 3.5, long: 4.5, runwalk: 3, walkrun: 2.5, tempo: 7, interval: 8, reps: 8, fartlek: 7, hills: 7, race: 9 };
  // نسبت پیس میانگین جلسه به پیس ایزی (برای تخمین مدت از کیلومتر)
  var LOAD_PACE = { tempo: 0.9, interval: 0.92, reps: 0.95, fartlek: 0.95, hills: 1.05, race: 0.85 };
  var CTL_DAYS = 42, ATL_DAYS = 7;
  function isRunType(t) { return !!t && ['rest', 'none', 'cancelled'].indexOf(t) < 0; }
  function sessionMinutes(s, pE) {
    if (!s) return 0;
    if (s.realMin) return s.realMin;   // زمان واقعی ثبت‌شده
    if (s.minutes) return s.minutes;
    return s.km ? s.km * pE * (LOAD_PACE[s.type] || 1) / 60 : 0;
  }
  // بار تمرینی جلسه = مدت (دقیقه) × RPE (روش session-RPE فاستر)
  function sessionLoad(s, rpe, pE) {
    if (!s || !isRunType(s.type)) return 0;
    var r = Number(rpe) || (s.type === 'race' && s.rpeOnly ? 7 : LOAD_RPE[s.type]) || 4;
    return sessionMinutes(s, pE) * r;
  }
  // جلسه‌ی انجام‌شده با مسافت و زمان واقعی (اگه کاربر موقع «انجام شد» وارد کرده)؛ وگرنه همون نسخه‌ی برنامه
  // log.actual = { km, sec } — هر کدوم اختیاری
  function doneSession(log) {
    if (!log || !log.actual) return log;
    var o = Object.assign({}, log), a = log.actual;
    if (a.km > 0) o.km = a.km;
    if (a.sec > 0) o.realMin = a.sec / 60;
    return o;
  }
  // پیس واقعی (ثانیه در هر کیلومتر) وقتی هم مسافت و هم زمان ثبت شده
  function actualPace(log) {
    var a = log && log.actual;
    return a && a.km > 0 && a.sec > 0 ? a.sec / a.km : null;
  }
  // ---------- روند پیس دویدن‌های آسون (پیشرفتی که بدون تایم‌تست هم دیده بشه) ----------
  // میانگین پیس دویدن‌های آسون ۴ هفته‌ی اخیر در برابر ۴ هفته‌ی ۸ تا ۱۲ هفته پیش، فقط با سختی مشابه (RPE ۵ یا کمتر، اگه ثبت شده).
  // { now, before, diff (ثانیه در کیلومتر، مثبت یعنی تندتر)، n } وقتی هر دو بازه حداقل ۳ دویدن دارن، وگرنه null
  var PACE_TREND_MIN = 3;
  function easyPaceTrend(data, today) {
    if (!data || !data.profile || isWalk(data.profile)) return null;
    var tk = dateKey(today), a0 = dateKey(addDays(today, -27)), b0 = dateKey(addDays(today, -83)), b1 = dateKey(addDays(today, -56));
    var A = [], B = [], posts = data.postRuns || {};
    function put(k, pace, rpe) {
      if (!pace || pace < 150 || pace > 1200 || (rpe && rpe > 5)) return;
      if (k >= a0 && k <= tk) A.push(pace); else if (k >= b0 && k <= b1) B.push(pace);
    }
    Object.keys(data.doneLog || {}).forEach(function (k) {
      var l = data.doneLog[k];
      if (!(data.done || {})[k] || !l || l.type !== 'easy' || !l.actual || !(l.actual.km >= 2)) return;
      put(k, actualPace(l), posts[k] && Number(posts[k].rpe));
    });
    (data.activities || []).forEach(function (x) {
      if (x.sport === 'walk' || x.kind !== 'easy' || !(x.km >= 2)) return;
      put(x.date, (x.movingSec || x.sec) / x.km, x.rpe);
    });
    if (A.length < PACE_TREND_MIN || B.length < PACE_TREND_MIN) return null;
    var now = mean(A), before = mean(B);
    return { now: Math.round(now), before: Math.round(before), diff: Math.round(before - now), n: A.length + B.length };
  }

  // ---------- صبح یا عصر؟ مقایسه‌ی دویدن‌ها بر اساس ساعت شروع ثبت‌شده ----------
  // فقط ایزی ران و لانگ‌ران (شدت مشابه، مقایسه منصفانه‌ست)؛ پیس از مسافت و زمان واقعی، سختی از RPE بعد از جلسه
  var TOD_SLOTS = [['morning', 0, 12], ['afternoon', 12, 17], ['evening', 17, 24]];
  var TOD_MIN_RUNS = 3, TOD_SAME_PACE = 5, TOD_SAME_RPE = 0.3;
  function timeOfDayStats(data) {
    var logs = data.doneLog || {}, done = data.done || {}, posts = data.postRuns || {};
    var B = TOD_SLOTS.map(function (x) { return { key: x[0], from: x[1], to: x[2], runs: 0, paceSum: 0, paceN: 0, rpeSum: 0, rpeN: 0 }; });
    Object.keys(logs).forEach(function (k) {
      var l = logs[k], a = l && l.actual;
      if (!done[k] || !a || !a.start || (l.type !== 'easy' && l.type !== 'long')) return;
      var h = Number(String(a.start).slice(0, 2));
      var b = B.filter(function (x) { return h >= x.from && h < x.to; })[0];
      if (!b) return;
      b.runs++;
      var pace = actualPace(l);
      if (pace) { b.paceSum += pace; b.paceN++; }
      var pr = posts[k];
      if (pr && pr.rpe) { b.rpeSum += Number(pr.rpe); b.rpeN++; }
    });
    B.forEach(function (b) {
      b.pace = b.paceN ? b.paceSum / b.paceN : null;
      b.rpe = b.rpeN ? b.rpeSum / b.rpeN : null;
      b.enough = b.paceN >= TOD_MIN_RUNS || b.rpeN >= TOD_MIN_RUNS;
    });
    var ok = B.filter(function (b) { return b.enough; });
    var out = { slots: B, total: B.reduce(function (x, b) { return x + b.runs; }, 0), enough: ok.length >= 2, minRuns: TOD_MIN_RUNS };
    if (!out.enough) return out;
    // بهترین بازه: پیس تندتر (اگه همه پیس دارن)، وگرنه سختی کمتر؛ تفاوت با بهترینِ بعدی
    var byPace = ok.filter(function (b) { return b.paceN >= TOD_MIN_RUNS; }).length === ok.length;
    var sorted = ok.slice().sort(function (x, y) {
      return byPace ? x.pace - y.pace || (x.rpe || 0) - (y.rpe || 0) : (x.rpe || 99) - (y.rpe || 99) || (x.pace || 9999) - (y.pace || 9999);
    });
    var best = sorted[0], next = sorted[1];
    out.best = best.key; out.next = next.key;
    out.paceDiff = best.pace != null && next.pace != null ? Math.round(next.pace - best.pace) : null;
    out.rpeDiff = best.rpe != null && next.rpe != null ? Math.round((next.rpe - best.rpe) * 10) / 10 : null;
    out.same = (out.paceDiff == null || Math.abs(out.paceDiff) < TOD_SAME_PACE) && (out.rpeDiff == null || Math.abs(out.rpeDiff) < TOD_SAME_RPE);
    return out;
  }
  // خلاصه‌ی فشرده‌ی یک جلسه برای ذخیره موقع «انجام شد» (تا تاریخچه با تغییر بعدی پروفایل عوض نشه)
  function sessionSnapshot(s) {
    if (!s) return null;
    var o = { type: s.type, km: s.km || 0 };
    if (s.minutes) o.minutes = s.minutes;
    if (s.vert) o.vert = s.vert;
    if (s.rpeOnly) o.rpeOnly = true;
    return o;
  }
  // وضعیت واقعی هر روز: برنامه، تطبیق با چک‌این و انتخاب چرخه، انجام شدن
  function dayRecords(data, from, to) {
    var p = data.profile, zones = paceZones(p), weeks = {}, out = [];
    var checkins = data.checkins || {}, done = data.done || {}, logs = data.doneLog || {}, choices = data.cycleChoices || {};
    for (var d = from; d <= to; d = addDays(d, 1)) {
      var k = dateKey(d), wk = dateKey(weekStart(d));
      if (!weeks[wk]) weeks[wk] = buildWeek(p, d);
      var base = weeks[wk].days[persianDayIndex(d)];
      var ci = checkins[k], r = adaptSession(base, ci, checkins[dateKey(addDays(d, -1))], zones, { checkins: checkins });
      var eff = r.session, adapted = !!(r.adaptation && r.adaptation.kind === 'downgrade');
      var ch = choices[k], pp = periodPlan(p, d);
      if (pp) {
        var ps = periodSession(eff, pp, zones);
        if (ps) { eff = ps; adapted = true; }
      } else if ((ch === 'adapt' || ch === 'rest') && eff.type !== 'cancelled') {
        var sug = cycleSuggestion(eff, cycleInfo(p, d), zones);
        var alt = sug && (ch === 'adapt' ? sug.alt : sug.rest);
        if (alt) { eff = alt; adapted = true; }
      }
      var isDone = !!done[k];
      out.push({ date: k, d: d, planned: base, eff: eff, adapted: adapted, pain: !!(ci && ci.pain), done: isDone,
        actual: isDone ? doneSession(logs[k] || eff) : null, checkin: ci || null });
    }
    return out;
  }
  function firstDataDate(data) {
    var p = data.profile, keys = Object.keys(data.done || {}).concat(Object.keys(data.checkins || {}));
    var first = p.startDate || dateKey(new Date());
    keys.forEach(function (k) { if (k < first) first = k; });
    return parseDate(first);
  }
  // قدم‌های یک روز: ثبت روزانه (کل روز) اولویت داره؛ وگرنه قدم ثبت‌شده‌ی جلسه
  function daySteps(data, k) {
    var d = data.steps && data.steps[k];
    if (d > 0) return d;
    var l = data.doneLog && data.doneLog[k];
    return l && l.actual && l.actual.steps > 0 && data.done && data.done[k] ? l.actual.steps : 0;
  }
  function mean(a) { return a.length ? a.reduce(function (x, y) { return x + y; }, 0) / a.length : null; }
  // range: تعداد روز آخر (۲۸، ۹۱) یا null برای «از ابتدا»
  var ANALYTICS_WARMUP_DAYS = 182;
  function analytics(data, today, rangeDays) {
    var p = data.profile;
    if (!p) return null;
    today = parseDate(dateKey(today));
    var start = firstDataDate(data);
    if (start > today) start = today;
    var from = rangeDays ? addDays(today, -(rangeDays - 1)) : start;
    if (from < start) from = start;
    var fromKey = dateKey(from), todayKey = dateKey(today);
    var level = assessLevel(p).level, P = paceSet(p, level), pE = P.pE || 390;
    // فقط ۲۶ هفته قبل از شروع بازه لازمه: اثر مقدار اولیه‌ی CTL (ثابت زمانی ۴۲ روز) بعد از ۱۸۲ روز ~۱٪ه.
    // بدون این، بعد از دو سال هر باز کردن صفحه‌ی پیشرفت همه‌ی روزها رو از اول می‌ساخت.
    var recStart = rangeDays ? addDays(from, -ANALYTICS_WARMUP_DAYS) : start;
    if (recStart < start) recStart = start;
    var recs = dayRecords(data, recStart, today);
    var postRuns = data.postRuns || {};

    // ---- بار تمرینی، CTL / ATL / TSB (میانگین نمایی؛ مقدار اولیه از حجم قبلی خود کاربر) ----
    var priorKm = Number(p.monthAvgKm) || Number(p.currentWeeklyKm) || 0, walk = isWalk(p);
    var seed = walk ? (Number(p.walkMin) || 0) * 3 / 7 : priorKm * pE / 60 * 4 / 7;
    var kC = 1 - Math.exp(-1 / CTL_DAYS), kA = 1 - Math.exp(-1 / ATL_DAYS), ctl = seed, atl = seed;
    var pmc = [];
    recs.forEach(function (r) {
      var post = postRuns[r.date];
      var load = r.actual ? sessionLoad(r.actual, post && post.rpe, pE) : 0;
      r.load = load;
      ctl += (load - ctl) * kC;
      atl += (load - atl) * kA;
      if (r.date >= fromKey) pmc.push({ date: r.date, load: Math.round(load), ctl: ctl, atl: atl, tsb: ctl - atl });
    });

    // ---- حجم و صعود هفتگی + میانگین متحرک ۴ هفته (فقط هفته‌های کامل) ----
    var weekMap = {}, weekKeys = [];
    recs.forEach(function (r) {
      var wk = dateKey(weekStart(r.d));
      if (!weekMap[wk]) { weekMap[wk] = { start: wk, km: 0, vert: 0, runs: 0, min: 0, steps: 0, stepDays: 0 }; weekKeys.push(wk); }
      if (r.actual && isRunType(r.actual.type)) {
        weekMap[wk].km += r.actual.km || 0;
        weekMap[wk].vert += r.actual.vert || 0;
        weekMap[wk].min += sessionMinutes(r.actual, pE);
        weekMap[wk].runs++;
      }
      var st = daySteps(data, r.date);
      if (st) { weekMap[wk].steps += st; weekMap[wk].stepDays++; }
    });
    var curWeek = dateKey(weekStart(today));
    var allWeeks = weekKeys.map(function (k) { var w = weekMap[k]; w.km = Math.round(w.km * 10) / 10; w.partial = k === curWeek; return w; });
    allWeeks.forEach(function (w, i) {
      var full = allWeeks.slice(Math.max(0, i - 3), i + 1).filter(function (x) { return !x.partial; });
      w.maKm = !w.partial && i >= 3 ? mean(full.map(function (x) { return x.km; })) : null;
      w.maVert = !w.partial && i >= 3 ? mean(full.map(function (x) { return x.vert; })) : null;
      w.min = Math.round(w.min);
      w.maMin = !w.partial && i >= 3 ? mean(full.map(function (x) { return x.min; })) : null;
      w.avgSteps = w.stepDays ? Math.round(w.steps / w.stepDays) : null;
    });
    var fromWeek = dateKey(weekStart(from));
    var weeks = allWeeks.filter(function (w) { return w.start >= fromWeek; });

    // ---- پیس در شدت‌های مختلف و پیش‌بینی مسابقه (از رکوردها و تایم‌تست‌ها) ----
    var entries = fitnessEntries(p).map(function (e) { return { date: e.date, distanceKm: e.distanceKm, timeSec: e.timeSec, kind: e.kind || null, vdot: vdotFromRace(e.distanceKm, e.timeSec) }; });
    var adj = clamp(Number(p.easyAdjustSec) || 0, 0, EASY_ADJUST_MAX);
    function entryAt(k) { var e = null; entries.forEach(function (x) { if (x.date <= k) e = x; }); return e; }
    function pacesOf(v) { return { e: paceAtPct(v, 0.70) + adj, t: paceAtPct(v, 0.88), i: paceAtPct(v, 0.98) }; }
    var g = goalInfo(p), D = g.category !== 'ultra' ? RACE_DISTANCES[g.type] : null;
    // نمونه‌ی هفتگی (آخر هر هفته یا امروز)
    var samples = weeks.map(function (w) {
      var end = addDays(parseDate(w.start), 6), k = end > today ? todayKey : dateKey(end);
      var e = entryAt(k);
      if (!e) return { date: k, week: w.start, vdot: null };
      var pc = pacesOf(e.vdot);
      return { date: k, week: w.start, vdot: e.vdot, e: pc.e, t: pc.t, i: pc.i, entry: e.date,
        riegel: D ? riegel(e.timeSec, e.distanceKm, D) : null, vdotTime: D ? raceTimeFromVdot(e.vdot, D) : null };
    });
    var testsInRange = entries.filter(function (e) { return e.date >= fromKey && e.date <= todayKey; });

    // ---- چک‌این‌ها ----
    var checks = recs.filter(function (r) { return r.date >= fromKey && r.checkin; }).map(function (r) {
      return { date: r.date, fatigue: Number(r.checkin.fatigue) || null, sleep: Number(r.checkin.sleep) || null, pain: !!r.checkin.pain };
    });

    // ---- پایبندی: جلسه‌های برنامه‌ریزی‌شده‌ی گذشته (امروز فقط اگه انجام یا لغو شده) ----
    var adh = { planned: 0, completed: 0, adapted: 0, pain: 0, missed: 0 };
    recs.forEach(function (r) {
      if (r.date < fromKey || r.date < (p.startDate || '') || !isRunType(r.planned && r.planned.type)) return;
      if (r.date === todayKey && !r.done && !r.pain) return;
      adh.planned++;
      if (r.pain) adh.pain++;
      else if (r.done) adh[r.adapted ? 'adapted' : 'completed']++;
      else adh.missed++;
    });

    return {
      from: fromKey, today: todayKey, start: dateKey(start), days: Math.round(daysBetween(from, today)) + 1,
      runsDone: recs.filter(function (r) { return r.date >= fromKey && r.actual && isRunType(r.actual.type); }).length,
      weeks: weeks, pmc: pmc, samples: samples, tests: testsInRange, entriesCount: entries.length,
      checkins: checks, adherence: adh,
      goal: { type: g.type, category: g.category, km: D || g.km || null, ultra: g.category === 'ultra' },
      paceKnown: entries.length > 0, walk: walk,
      // قدم روزانه (ثبت روزانه، وگرنه قدم جلسه‌ی پیاده‌روی همون روز)
      steps: recs.filter(function (r) { return r.date >= fromKey; }).map(function (r) { return { date: r.date, steps: daySteps(data, r.date) }; })
    };
  }

  // =====================================================================
  // مسیر پیاده‌روی: سطح ۱ تا ۱۰ بر اساس دقیقه‌ی هفتگی، سابقه، توان ۳۰ دقیقه پیاده‌روی پیوسته و سن.
  // سه شدت: ملایم (تست حرف زدن، RPE ۳–۴)، تند (کمی نفس‌نفس، RPE ۵–۶، حدود ۱۰۰–۱۲۰ قدم در دقیقه)،
  // اینتروال قدرتی (RPE ۷–۸، ۱۳۰+ قدم). رشد هفتگی حداکثر ۱۰٪ (۶۰ سال به بالا ۵٪)، هفته‌ی سبک هر ۴ هفته،
  // هیچ دو روز سخت (اینتروال، پیاده‌روی بلند) پشت‌سرهم، حداقل یک روز استراحت. موتور دویدن دست نمی‌خوره.
  // =====================================================================
  function isWalk(profile) { return !!profile && profile.activity === 'walk'; }
  var WALK_TYPES = ['walkEasy', 'walkBrisk', 'walkPower', 'walkLong', 'walkEvent'];
  // min: کف دقیقه‌ی هفتگی سطح، cap: سقف رشد در همین سطح، ses: جلسه در هفته، len: بازه‌ی هر جلسه،
  // brisk/power: تعداد جلسه‌ی تند/اینتروال، long: سقف پیاده‌روی بلند (۰ = ندارد)، str: جلسه‌ی قدرتی، cross: جایگزین دوچرخه/شنا
  var WALK_LEVELS = [null,
    { n: 1, min: 0, cap: 60, ses: 3, len: [5, 10], brisk: 0, power: 0, long: 0, str: 0 },
    { n: 2, min: 30, cap: 90, ses: 4, len: [10, 15], brisk: 0, power: 0, long: 0, str: 0 },
    { n: 3, min: 60, cap: 120, ses: 4, len: [15, 20], brisk: 1, segments: true, power: 0, long: 0, str: 0 },
    { n: 4, min: 90, cap: 150, ses: 5, len: [20, 30], brisk: 1, power: 0, long: 0, str: 0 },
    { n: 5, min: 120, cap: 200, ses: 5, len: [25, 40], brisk: 2, power: 0, long: 0, str: 0 },
    { n: 6, min: 150, cap: 250, ses: 5, len: [30, 45], brisk: 2, power: 0, long: 60, str: 1 },
    { n: 7, min: 200, cap: 300, ses: 5, len: [40, 50], brisk: 1, power: 1, long: 60, str: 2 },
    { n: 8, min: 250, cap: 360, ses: 6, len: [45, 60], brisk: 1, power: 1, long: 75, str: 2, cross: true },
    { n: 9, min: 300, cap: 450, ses: 6, len: [50, 65], brisk: 1, power: 2, long: 90, str: 2, cross: true, hills: true },
    { n: 10, min: 400, cap: 600, ses: 6, len: [60, 90], brisk: 1, power: 2, long: 120, str: 2, cross: true, hills: true }
  ];
  WALK_LEVELS.forEach(function (L) {
    if (!L) return;
    Object.defineProperty(L, 'name', { enumerable: true, get: function () { return T('walkLevels.' + L.n + '.name'); } });
    Object.defineProperty(L, 'desc', { enumerable: true, get: function () { return T('walkLevels.' + L.n + '.desc'); } });
  });
  var WALK_EXP_CAP = { never: 2, lt3m: 3, '3to12m': 6, gt1y: 10 };
  function walkLevelFromMin(m) {
    for (var n = 10; n >= 1; n--) if (m >= WALK_LEVELS[n].min) return n;
    return 1;
  }
  function assessWalkLevel(profile) {
    var m = Math.max(0, Number(profile.walkMin) || 0), exp = profile.walkExp || 'never';
    var vol = walkLevelFromMin(m), lv = Math.min(vol, WALK_EXP_CAP[exp] || 2), notes = [], why = [];
    if (lv < vol) why.push(T('walkNote.why.exp'));
    if (profile.walk30 === 'no' && lv > 4) { why.push(T('walkNote.why.no30')); lv = 4; }
    var older = Number(profile.age) >= 60;
    if (older && lv > 1) { why.push(T('walkNote.why.age')); lv--; }
    // یک جمله با نتیجه‌ی نهایی، نه سطح‌های میانی
    if (why.length) notes.push(T('walkNote.start', { from: vol, to: lv, why: why.join(T('walkNote.and')) }) + (older ? T('walkNote.slow') : ''));
    return { level: lv, volLevel: vol, vdot: null, pbLevel: null, cautious: older, notes: notes, source: 'walk', walk: true,
      info: WALK_LEVELS[lv], volume: { start: m, level: m, weighted: m, last: m, avg: m, gap: null } };
  }
  // دقیقه‌ی هفتگی هفته‌ی w: از حجم فعلی (حداقل ۵ دقیقه برای هر جلسه)، رشد ۱۰٪ (۶۰+ سال: ۵٪)، هفته‌ی سبک ۸۰٪
  function walkWeeklyMin(profile, w, a) {
    a = a || assessWalkLevel(profile);
    var L = a.info, n = Math.min((profile.days || []).length || 3, L.ses);
    var start = Math.max(n * L.len[0], Math.min(Number(profile.walkMin) || 0, L.cap));
    var rate = a.cautious ? 1.05 : 1.1, pr = progression(Math.max(0, w)), v = start;
    for (var i = 0; i < pr.steps; i++) v = Math.min(L.cap, Math.max(v + 5, Math.round(v * rate / 5) * 5));
    v = Math.min(L.cap, v);
    return { min: pr.deload ? Math.round(v * 0.8 / 5) * 5 : v, atCeiling: pr.steps > 0 && v >= L.cap, deload: pr.deload, start: start };
  }
  function r5(x) { return Math.max(5, Math.round(x / 5) * 5); }
  function walkIntensity(kind, profile) {
    var hr = hrZones(profile), out = T('walk.int.' + kind);
    if (hr && hr.max) {
      var pct = { easy: [0.5, 0.6], brisk: [0.64, 0.76], power: [0.77, 0.85] }[kind];
      var rest = Number(profile.hrRest) || 0, mx = hr.max;
      var b = function (f) { return Math.round(rest ? rest + f * (mx - rest) : f * mx); };
      out += T('walk.int.hr', { a: b(pct[0]), b: b(pct[1]) });
    }
    return out;
  }
  function walkSession(type, min, profile, extra) {
    var s = { type: type, minutes: min, km: null, hardKm: 0, target: T('s.min', { n: min }), steps: [], how: '', walk: true };
    for (var k in extra || {}) s[k] = extra[k];
    return s;
  }
  function makeWalkEasy(min, profile) {
    var s = walkSession('walkEasy', min, profile);
    s.steps = [T('walk.easyMain', { n: min })];
    s.how = walkIntensity('easy', profile);
    return s;
  }
  function makeWalkBrisk(min, profile, L) {
    var s = walkSession('walkBrisk', min, profile);
    if (L.segments || min < 20) {
      var reps = Math.max(2, Math.min(4, Math.floor(min / 6)));
      s.steps = [T('walk.segMain', { n: min, reps: reps })];
      s.variant = T('walk.segVariant');
    } else {
      var hard = Math.max(5, min - 15);
      s.steps = [T('walk.warm', { n: 10 }), T('walk.briskMain', { n: hard }), T('walk.cool', { n: 5 })];
      s.target = T('walk.briskTarget', { n: min, b: hard });
    }
    s.how = walkIntensity('brisk', profile);
    return s;
  }
  // اینتروال قدرتی: سطح ۷ از ۵×(۱ تند، ۲ آروم)، سطح ۸ از ۶×(۲، ۲)، سطح ۹ و ۱۰ از ۶×(۳، ۲)؛ با هفته‌ها تا ۸ تکرار و استراحت کوتاه‌تر
  function makeWalkPower(profile, L, w, hills) {
    var p = Math.min(1, Math.max(0, w) / 8);
    var base = L.n === 7 ? [5, 1, 2] : L.n === 8 ? [6, 2, 2] : [6, 3, 2];
    var reps = Math.round(base[0] + 2 * p), on = base[1], off = Math.max(1, base[2] - (p >= 0.75 ? 1 : 0));
    var min = 15 + reps * (on + off);
    var s = walkSession('walkPower', min, profile, { spec: true });
    if (hills) {
      s.variant = T('walk.hillsVariant');
      s.steps = [T('walk.warm', { n: 10 }), T('walk.hillsMain', { reps: reps, on: on }), T('walk.cool', { n: 5 })];
    } else {
      s.steps = [T('walk.warm', { n: 10 }), T('walk.powerMain', { reps: reps, on: on, off: off }), T('walk.cool', { n: 5 })];
    }
    s.target = T('walk.powerTarget', { n: min, reps: reps });
    s.how = walkIntensity('power', profile);
    return s;
  }
  function makeWalkLong(min, profile) {
    var s = walkSession('walkLong', min, profile);
    s.steps = [T('walk.longMain', { n: min })];
    s.how = walkIntensity('easy', profile) + T('walk.longHow');
    return s;
  }
  // کراس‌ترینینگ: قدرتی ۲۰–۳۰ دقیقه (ACSM: ۲ بار در هفته، روزهای غیرپشت‌سرهم)
  function addWalkStrength(s) {
    s.steps = s.steps.concat([T('walk.strengthStep')]);
    s.strength = { min: 25, moves: T('walk.strengthMoves') };
    return s;
  }
  // حد رشد پیاده‌روی از تاریخچه‌ی برنامه (مثل planLogLimit دویدن): دقیقه‌ی هفته حداکثر ۱۰٪ (۶۰+ سال ۵٪، حداقل ۵ دقیقه) بیشتر از
  // بیشترین ۳ هفته‌ی ثبت‌شده‌ی قبل (برای هر هفته‌ی ثبت‌نشده‌ی بینش یک پله)، یا برگشت به بیشترین هفته‌ی ۸ هفته‌ی اخیر.
  // بدون این حد، قبول پیشنهاد سطح بعدی (حداقل طول جلسه‌های سطح تازه) دقیقه‌ها رو یک‌باره تا ۸۰٪ بالا می‌برد
  function walkLogLimit(profile, ws, rate) {
    var log = profile.planLog;
    if (!log) return null;
    var g = 1;
    // هفته‌ی شروع ناقص (intro) مبنا نیست: فقط روزهای باقی‌مونده رو داره و حد رو بی‌جهت پایین می‌آورد
    var anyFullW = false;
    for (var q = 1; q <= PLAN_LOG_GAP_WEEKS; q++) { var eq = log[dateKey(addDays(ws, -7 * q))]; if (eq && eq.min > 0 && eq.ph !== 'intro') { anyFullW = true; break; } }
    var okE = function (e) { return e && e.min > 0 && (e.ph !== 'intro' || !anyFullW); }, miss = 0;
    while (g <= PLAN_LOG_GAP_WEEKS && !okE(log[dateKey(addDays(ws, -7 * g))])) { if (!log[dateKey(addDays(ws, -7 * g))]) miss++; g++; }
    if (g > PLAN_LOG_GAP_WEEKS) return null;
    var mx3 = 0, mx8 = 0;
    for (var i = 1; i <= 8; i++) {
      var e = log[dateKey(addDays(ws, -7 * i))];
      if (!okE(e)) continue;
      if (i >= g && i < g + 3) mx3 = Math.max(mx3, e.min);
      if (e.ph !== 'deload') mx8 = Math.max(mx8, e.min);
    }
    if (!mx3) return null;
    if (!anyFullW) mx3 = Math.max(mx3, Number(profile.walkMin) || 0);   // مثل دویدن: فقط هفته‌ی شروع ناقص ثبت شده
    var v = mx3;
    for (var k = 0, gs = logGapSteps(ws, miss + 1); k < gs; k++) v = Math.max(v + 5, v * rate);
    return Math.max(Math.floor(v / 5) * 5, mx8);
  }
  function buildWalkWeek(profile, anyDateInWeek) {
    var a = assessWalkLevel(profile), L = a.info, level = a.level;
    var ws = weekStart(anyDateInWeek), w = weekIndexFor(profile, ws), W = Math.max(0, w);
    var start = parseDate(profile.startDate);
    var avail = (profile.days || []).map(satToRel);
    // حداقل یک روز استراحت کامل در هفته
    var nS = Math.min(dayCount(profile, level, avail.length, true).total, 6);
    var sessionDays = chooseSessionDays(avail, nS);
    var vol = walkWeeklyMin(profile, W, a), total = vol.min, wg = walkGoalInfo(profile);
    // برگشت بعد از وقفه‌ی ۱۴ روز یا بیشتر (gapCap، به دقیقه)؛ هفته‌ی رویداد پیاده‌روی نه (مسافت رویداد کم نمی‌شه)
    var gcapW = gapCapKm(profile, ws), gapFromW = null;
    var evWeek = wg.kind === 'event' && wg.date && wg.date >= dateKey(ws) && wg.date <= dateKey(addDays(ws, 6));
    if (gcapW != null && !evWeek && total > gcapW) { gapFromW = total; total = gcapW; }
    var wLim = walkLogLimit(profile, ws, a.cautious ? 1.05 : 1.1), histCap = false;
    if (wLim != null && !evWeek && total > wLim + 2) { total = wLim; histCap = true; }
    // هفته‌ی سبک: حداکثر ۸۵٪ بیشترین هفته‌ی غیرسبک ۳ هفته‌ی اخیر (مثل دویدن)
    if (vol.deload && profile.planLog && !evWeek) {
      var refW = 0;
      for (var lw = 1; lw <= 3; lw++) { var eW = profile.planLog[dateKey(addDays(ws, -7 * lw))]; if (eW && eW.min > 0 && eW.ph !== 'deload') refW = Math.max(refW, eW.min); }
      // هفته‌های اخیر ثبت نشدن (اپ باز نشده): آخرین هفته‌ی غیرسبک ثبت‌شده تا ۱۲ هفته قبل
      for (lw = 4; !refW && lw <= PLAN_LOG_GAP_WEEKS; lw++) { eW = profile.planLog[dateKey(addDays(ws, -7 * lw))]; if (eW && eW.min > 0 && eW.ph !== 'deload') refW = eW.min; }
      if (refW > 0 && total > refW * 0.85 + 2) { total = Math.max(10, Math.floor(refW * 0.85 / 5) * 5); histCap = true; }
    }
    // رویداد پیاده‌روی: پیاده‌روی بلند از سطح ۴، سقفش تا ۸۰٪ مدت رویداد (حداکثر ۱۸۰ دقیقه)
    var longCap = L.long, evMin = wg.kind === 'event' ? wg.minutes : 0;
    if (evMin && L.n >= 4) longCap = Math.max(L.long || 45, Math.min(180, r5(evMin * 0.8)));
    var longDay = longCap && nS >= 4 ? (sessionDays.indexOf(6) >= 0 ? 6 : sessionDays[sessionDays.length - 1]) : null;
    var longMin = longDay !== null ? Math.min(longCap, r5(total * (evMin ? 0.35 : 0.3))) : 0;
    // هفته‌ی سبک: اینتروال‌ها تند می‌شن
    // برگشت از وقفه هم مثل هفته‌ی سبک: بدون اینتروال قدرتی
    var easeW = vol.deload || gapFromW != null || histCap;   // هفته‌ی محدودشده با تاریخچه هم: اینتروال قدرتی (اندازه‌ی ثابت) نه
    var nPower = easeW ? 0 : L.power, nBrisk = L.brisk + (easeW ? L.power : 0);
    // «پیاده‌روی سریع‌تر»: از سطح ۳ یک جلسه‌ی تند بیشتر
    if (wg.kind === 'faster' && L.n >= 3) nBrisk++;
    var specs = [];
    for (var i = 0; i < nPower; i++) specs.push('power');
    for (i = 0; i < nBrisk; i++) specs.push('brisk');
    var others = sessionDays.filter(function (d) { return d !== longDay; });
    specs = specs.slice(0, Math.max(0, others.length - 1));
    // اینتروال‌ها (سخت) روی روزهای غیرمجاور با پیاده‌روی بلند؛ تندها روی روزهای باقی‌مونده
    var hardFixed = longDay !== null ? [longDay] : [];
    var pDays = nPower ? placeQuality(sessionDays, hardFixed, specs.filter(function (x) { return x === 'power'; }).length) : [];
    var rest = others.filter(function (d) { return pDays.indexOf(d) < 0; });
    var bDays = rest.slice(0, specs.length - pDays.length);
    // جلسه‌ها به ۵ دقیقه‌ی پایین‌تر گرد می‌شن (گرد کردن به بالا با ۵ جلسه تا ۱۲ دقیقه به هفته اضافه می‌کرد و رشد ۱۰٪ رو ۱۷٪ می‌کرد)
    var each = Math.max(5, Math.floor((total - longMin) / Math.max(1, others.length) / 5) * 5);
    // هفته‌ی سبک می‌تونه زیر کف بازه‌ی جلسه بره تا واقعاً سبک باشه
    // برگشت از وقفه: کف طول جلسه‌ی سطح نباید سقف هفته رو دور بزنه
    each = Math.max(gapFromW != null || histCap ? 10 : vol.deload ? r5(L.len[0] * 0.75) : L.len[0], Math.min(L.len[1], each));
    var hardDays = pDays.concat(hardFixed);
    var template = {};
    sessionDays.forEach(function (d) {
      var sx;
      if (d === longDay) sx = makeWalkLong(Math.max(vol.deload ? r5(longMin * 0.8) : longMin, each), profile);
      else if (pDays.indexOf(d) >= 0) sx = makeWalkPower(profile, L, W, L.hills && W % 2 === 1);
      else if (bDays.indexOf(d) >= 0) sx = makeWalkBrisk(each, profile, L);
      else sx = makeWalkEasy(each, profile);
      template[d] = sx;
    });
    // هفته‌ی محدودشده (وقفه یا تاریخچه): حداقل طول جلسه‌ها و پیاده‌روی بلند نباید هفته رو از حد بالاتر ببرن؛ بلندترین جلسه‌ها کوتاه می‌شن (تا ۱۰ دقیقه)
    var sumT = function () { return sessionDays.reduce(function (x, d) { return x + (template[d].minutes || 0); }, 0); };
    // جلسه‌های اندازه‌ثابت (اینتروال قدرتی، پیاده‌روی بلند) هم نباید جمع هفته رو از حد تاریخچه بالاتر ببرن
    if (wLim != null && !evWeek && !histCap && gapFromW == null && sumT() > wLim + 2) { total = wLim; histCap = true; }
    if (gapFromW != null || histCap) {
      // کمتر از حد (گرد شدن جلسه‌ها به پایین): دقیقه‌های باقی‌مونده ۵ دقیقه ۵ دقیقه به کوتاه‌ترین جلسه‌ها (تا سقف بازه‌ی سطح)،
      // وگرنه رشد هفتگی با گرد کردن از بین می‌رفت و حد هر هفته پایین‌تر می‌اومد
      for (var tf = 0; tf < 40 && sumT() + 5 <= total; tf++) {
        var sm = sessionDays.filter(function (d) { return template[d].type === 'walkEasy' || template[d].type === 'walkBrisk' || template[d].type === 'walkLong'; })
          .sort(function (x, y) { return (template[x].minutes || 0) - (template[y].minutes || 0); })[0];
        if (sm === undefined || (template[sm].type !== 'walkLong' && template[sm].minutes + 5 > L.len[1])) break;
        var t1 = template[sm], nm1 = t1.minutes + 5;
        template[sm] = t1.type === 'walkLong' ? makeWalkLong(nm1, profile) : t1.type === 'walkBrisk' ? makeWalkBrisk(nm1, profile, L) : makeWalkEasy(nm1, profile);
      }
      for (var tr = 0; tr < 40 && sumT() > total + 2; tr++) {
        var big = sessionDays.slice().sort(function (x, y) { return (template[y].minutes || 0) - (template[x].minutes || 0); })[0];
        if (!big || (template[big].minutes || 0) <= 10) break;
        var t0 = template[big], nm = t0.minutes - 5;
        if (t0.type === 'walkPower') { template[big] = makeWalkBrisk(Math.max(10, r5(nm)), profile, L); continue; }
        template[big] = t0.type === 'walkLong' ? makeWalkLong(nm, profile) : t0.type === 'walkBrisk' ? makeWalkBrisk(nm, profile, L) : makeWalkEasy(nm, profile);
      }
    }
    // قدرتی روی روزهای آسون که فرداشون روز سخت نیست؛ جایگزین دوچرخه/شنا روی یک روز آسون دیگه (سطح ۸+)
    var easyDays = sessionDays.filter(function (d) { return template[d].type === 'walkEasy' || template[d].type === 'walkBrisk'; });
    var strDays = easyDays.filter(function (d) { return hardDays.indexOf((d + 1) % 7) < 0 && hardDays.indexOf(d) < 0; });
    var nStr = vol.deload ? Math.min(1, L.str) : L.str, picked = [];
    strDays.forEach(function (d) {
      if (picked.length >= nStr) return;
      if (picked.some(function (x) { return circDist(x, d) < 2; })) return;
      picked.push(d);
    });
    picked.forEach(function (d) { addWalkStrength(template[d]); });
    if (L.cross) {
      var cd = easyDays.filter(function (d) { return template[d].type === 'walkEasy' && picked.indexOf(d) < 0; })[0];
      if (cd !== undefined) { template[cd].steps = template[cd].steps.concat([T('walk.crossStep')]); template[cd].cross = true; }
    }
    var days = [];
    for (var j = 0; j < 7; j++) {
      var date = addDays(ws, j), s;
      if (date < start) s = { type: 'none', km: null, hardKm: 0, target: '—', steps: [], how: T('s.notStarted') };
      else if (template[j]) s = JSON.parse(JSON.stringify(template[j]));
      else s = makeRest();
      if (wg.kind === 'event' && wg.date && s.type !== 'none') s = applyWalkEvent(s, date, wg, profile);
      s.date = dateKey(date);
      s.dayName = T('days')[(date.getDay() + 1) % 7];
      s.dayShort = T('daysShort')[(date.getDay() + 1) % 7];
      s.label = TYPE_INFO[s.type].label + (s.variant ? ' (' + s.variant + ')' : '');
      s.hard = isHard(s.type);
      days.push(s);
    }
    var totalMin = days.reduce(function (x, d) { return x + (d.minutes || 0); }, 0);
    var phase = w === -1 && addDays(ws, 6) >= start ? { key: 'intro', label: T('phase.intro') } : w < 0 ? { key: 'before', label: T('phase.before') }
      : vol.deload ? { key: 'deload', label: T('phase.deload') } : w === 0 ? { key: 'first', label: T('phase.first') }
      : vol.atCeiling ? { key: 'maintain', label: T('phase.maintain') } : { key: 'build', label: T('phase.build') };
    return {
      weekIndex: w, start: dateKey(ws), days: days, level: level, tier: 'W', goal: goalInfo(profile), walk: true,
      period: null, periodLabel: null, phase: phase, volumeTarget: null, minutesTarget: total, atCeiling: vol.atCeiling, b2b: false,
      gapCap: gapFromW != null && profile.gapCap ? { plan: gapFromW, min: total, days: profile.gapCap.days } : null,
      zeroStage: null, zeroFinal: ZERO_FINAL, totalKm: 0, totalMin: totalMin, vert: 0, hardPct: 0
    };
  }
  // ---------- اهداف پیاده‌روی ----------
  // min150: ۱۵۰ دقیقه در هفته (WHO)، faster: پیاده‌روی سریع‌تر، event: رویداد پیاده‌روی یا کوهپیمایی (تاریخ اختیاری)،
  // steps: قدم روزانه، run: آماده شدن برای شروع دویدن
  // «health» (سلامتی): برنامه‌ی متعادل بدون هدف مسافت یا سرعت؛ موتور مثل حالت بدون هدف خاص رفتار می‌کنه.
  // فرم اولیه به‌جای «رویداد پیاده‌روی» این رو نشون می‌ده (WALK_GOALS_ONB)؛ «رویداد» از صفحه‌ی هدف پیاده‌روی در دسترسه
  var WALK_GOALS = ['min150', 'steps', 'faster', 'health', 'event', 'run'];
  var WALK_GOALS_ONB = ['min150', 'steps', 'faster', 'health', 'run'];
  var WALK_EVENT_KM = [5, 10, 21.1, 42.2];
  function walkGoalInfo(profile) {
    var g = profile && profile.walkGoal;
    if (!g || WALK_GOALS.indexOf(g.kind) < 0) return { kind: 'none' };
    var out = { kind: g.kind, date: g.date || null };
    if (g.kind === 'steps') out.steps = clamp(Number(g.steps) || 8000, 2000, 30000);
    if (g.kind === 'event') { out.km = Number(g.km) || 10; out.minutes = Math.round(out.km * 11); }
    return out;
  }
  // هفته‌ی آخر قبل از رویداد سبک‌تر (۷۰٪، بدون اینتروال)، روز رویداد، دو روز بعدش ریکاوری
  function applyWalkEvent(s, date, wg, profile) {
    var diff = daysBetween(date, parseDate(wg.date));
    if (diff === 0) {
      var e = walkSession('walkEvent', wg.minutes, profile);
      e.target = T('walk.eventTarget', { km: wg.km });
      e.steps = [T('walk.eventMain')];
      e.how = T('walk.eventHow');
      return e;
    }
    if (diff === 1 || diff === -1) return makeRest(T(diff > 0 ? 'walk.eventBefore' : 'walk.eventAfter'));
    if (diff === -2 && s.type !== 'rest') return makeWalkEasy(r5((s.minutes || 20) * 0.6), profile);
    if (diff > 1 && diff <= 7 && s.type !== 'rest') {
      var m = r5((s.minutes || 20) * 0.7);
      return s.type === 'walkPower' || s.type === 'walkLong' ? makeWalkEasy(m, profile) : makeWalkEasyLike(s, m, true);
    }
    return s;
  }
  // هفته‌ها تا رسیدن به یک حجم هفتگی با الگوی رشد موتور (۱۰٪، ۶۰+ سال ۵٪، هفته‌ی سبک هر ۴ هفته)
  function walkWeeksTo(start, target, rate) {
    if (start >= target) return 0;
    var v = Math.max(5, start);
    for (var w = 1; w <= 156; w++) {
      if (progression(w).deload) continue;
      v = Math.max(v + 5, Math.round(v * rate / 5) * 5);
      if (v >= target) return w;
    }
    return 156;
  }
  // مسیر تا هدف پیاده‌روی: سطح، حجم فعلی برنامه، هفته‌های باقی‌مونده و وضعیت نسبت به تاریخ
  function walkPath(profile, today) {
    var a = assessWalkLevel(profile), wg = walkGoalInfo(profile), out = { level: a.level, goal: wg, walk: true };
    if (wg.kind === 'none') { out.none = true; return out; }
    var start = parseDate(profile.startDate), elapsed = start <= today ? Math.floor(daysBetween(start, today) / 7) : 0;
    var cur = walkWeeklyMin(profile, Math.max(0, weekIndexFor(profile, today)), a).min, rate = a.cautious ? 1.05 : 1.1;
    out.weekMin = cur; out.elapsed = elapsed; out.notStarted = start > today;
    var need = wg.kind === 'min150' ? 150 : wg.kind === 'run' ? 120 : wg.kind === 'event' ? Math.max(150, wg.minutes * 2) : null;
    if (wg.kind === 'run' && profile.walk30 === 'no') need = Math.max(need, 150);
    if (need) {
      out.need = need;
      out.weeks = walkWeeksTo(cur, need, rate);
      out.weeksHi = Math.ceil(out.weeks * 1.25);
      out.frac = need ? Math.min(1, cur / need) : 1;
      out.readyDate = dateKey(addDays(today, out.weeks * 7));
      if (wg.date) {
        out.daysLeft = Math.round(daysBetween(today, parseDate(wg.date)));
        if (out.daysLeft < 0) out.past = true;
        else out.status = out.weeks === 0 ? 'ready' : out.daysLeft / 7 >= out.weeks ? 'ok' : 'tight';
      } else if (out.weeks === 0) out.status = 'ready';
    }
    return out;
  }
  // پیشنهاد سطح بعدی: وقتی دو هفته‌ی کامل به سقف دقیقه‌های سطح رسیده (مثل پیشنهاد تغییر سطح دویدن)
  // data (اختیاری: state اپ با done و doneLog): پیشنهاد فقط وقتی دو هفته‌ی کامل آخر دست‌کم ۷۰٪ دقیقه‌های برنامه انجام شده
  var WALK_UP_MIN_DONE = 0.7;
  function walkDoneShare(profile, data, today, weeks) {
    var plan = 0, done = 0, d0 = weekStart(today);
    for (var i = 1; i <= weeks; i++) {
      buildWalkWeek(profile, addDays(d0, -7 * i)).days.forEach(function (s) {
        if (!s.minutes || ['rest', 'none', 'cancelled'].indexOf(s.type) >= 0) return;
        plan += s.minutes;
        if ((data.done || {})[s.date]) { var l = doneSession((data.doneLog || {})[s.date] || s); done += l.realMin || l.minutes || s.minutes; }
      });
    }
    return plan ? done / plan : 1;
  }
  function walkLevelSuggestion(profile, today, data) {
    if (!isWalk(profile)) return null;
    var a = assessWalkLevel(profile);
    if (a.level >= 10) return null;
    var w = weekIndexFor(profile, today);
    if (w < 2 || !walkWeeklyMin(profile, w - 1, a).atCeiling || !walkWeeklyMin(profile, w - 2, a).atCeiling) return null;
    if (data && walkDoneShare(profile, data, today, 2) < WALK_UP_MIN_DONE) return null;
    var cur = walkWeeklyMin(profile, w, a);
    // سابقه با گذشت هفته‌های برنامه بیشتر می‌شه (۴ هفته: تازه‌کار، ۱۲: ۳ تا ۱۲ ماه، ۴۰: بیش از یک سال)
    var order = ['never', 'lt3m', '3to12m', 'gt1y'], need = [0, 4, 12, 40], exp = profile.walkExp || 'never';
    for (var i = order.indexOf(exp) + 1; i < order.length; i++) if (w >= need[i] + order.indexOf(exp) * 0) exp = order[i];
    var next = { walkMin: a.info.cap, walkExp: exp, walk30: a.info.cap >= 120 ? 'yes' : profile.walk30 };
    var to = assessWalkLevel(Object.assign({}, profile, next)).level;
    return to > a.level ? { from: a.level, to: to, min: a.info.cap, weekMin: cur.min, next: next } : null;
  }

  // تطبیق جلسه‌ی پیاده‌روی با چک‌این: خفیف = کمی کوتاه‌تر (فقط اینتروال و بلند)، متوسط = ملایم و کوتاه‌تر، جدی = استراحت فعال
  function walkAdapted(s, r) {
    if (r.tier === 'severe') return { session: { type: 'rest', km: null, hardKm: 0, target: T('cycle.activeRestTarget'), steps: [T('cycle.activeRestStep')], how: T('cycle.activeRestHow') }, act: 'rest' };
    var p = {};
    if (r.tier === 'mild') {
      if (s.type !== 'walkPower' && s.type !== 'walkLong') return null;
      var m1 = r5(s.minutes * 0.85);
      return { session: makeWalkEasyLike(s, m1, s.type === 'walkPower'), act: 'walkShorter', params: { km: m1, orig: s.minutes } };
    }
    var m = r5(s.minutes * (s.type === 'walkLong' ? 0.75 : 0.8));
    p = { km: m, orig: s.minutes };
    if (s.type === 'walkEasy') return { session: makeWalkEasyLike(s, m, false), act: 'walkShorter', params: p };
    return { session: makeWalkEasyLike(s, m, false, true), act: 'walkEasier', params: p };
  }
  function makeWalkEasyLike(s, min, keepType, toEasy) {
    var n = JSON.parse(JSON.stringify(s));
    if (toEasy) { n.type = 'walkEasy'; n.variant = null; n.steps = [T('walk.easyMain', { n: min })]; n.how = T('walk.int.easy'); }
    else if (keepType && s.type === 'walkPower') n.steps = n.steps.map(function (x) { return x; }).concat([T('walk.fewerReps')]);
    else n.steps = [T(n.type === 'walkLong' ? 'walk.longMain' : 'walk.easyMain', { n: min })];
    n.minutes = min; n.target = T('s.min', { n: min });
    return n;
  }

  // =====================================================================
  // برنامه‌های پیشنهادی (اختیاری): برای هر مسافت، از سطح و حجم فعلی کاربر
  // با همون قواعد موتور اصلی: رشد ۱۰٪ (احتیاط ۵٪) با هفته‌ی سبک هر ۴ هفته، حداقل آماده‌سازی هر سطح،
  // برنامه‌ی سطح ۰، و برای سطح ۳ به بالا رسیدن به زمان هدف با پله‌های ۱ واحدی VDOT (دنیلز: هر ۴ تا ۶ هفته).
  // =====================================================================
  var PACE_LEVEL = 3;
  // لانگ‌ران حداقل این ضریب از جلسه‌ی آسون بلندتره
  var LONG_OVER_EASY = 1.15;
  var EASY_OF_LONGCAP = 0.75;   // سقف یک دویدن آسون: ۷۵٪ سقف لانگ‌ران سطح

  // ---------- تعداد جلسه‌ی هفتگی هر سطح ----------
  // min: کمترین تعدادی که حجم معمول سطح بدون جلسه‌ی بیش از حد بلند جا بشه (لانگ‌ران حداکثر ۳۰ تا ۳۵٪ هفته و زیر سقف سطح،
  // بقیه‌ی جلسه‌ها حدود ۲۵٪)؛ سطح‌های پایین حداقل ۳ جلسه با یک روز استراحت بینشون (ACSM: ۳ تا ۵ روز؛ Couch to 5K: ۳ جلسه).
  // def: تعداد پیشنهادی (همون سقف قبلی برنامه). بیشتر از def: روز اضافه «سبک» (دویدن ریکاوری کوتاه یا کراس‌ترینینگ)، بدون حجم بیشتر.
  // max: حد امن؛ بیشتر از اون فقط با هشدار. پیاده‌روی: WHO ۱۵۰ دقیقه در هفته پخش در چند روز، حداقل یک روز استراحت کامل.
  var SESSION_RANGE = { 0: [3, 3, 4], 1: [3, 3, 4], 2: [3, 4, 5], 3: [3, 4, 5], 4: [4, 5, 6], 5: [4, 5, 6], 6: [5, 6, 7], 7: [5, 6, 7], 8: [6, 7, 7], 9: [6, 7, 7], 10: [6, 7, 7] };
  function sessionRange(level, walk) {
    // پیاده‌روی: پیشنهاد = همون تعداد قبلی هر سطح؛ سطح ۱ و ۲ حداکثر ۵، بقیه ۶ (یک روز استراحت کامل)
    var wl = walk && WALK_LEVELS[level], r = walk ? [3, wl ? wl.ses : 3, level <= 2 ? 5 : 6] : (SESSION_RANGE[level] || SESSION_RANGE[10]);
    return { min: r[0], def: r[1], max: r[2] };
  }
  // حداقل حجم هفتگی اوج و لانگ‌ران لازم برای تموم کردن راحت هر مسافت (برنامه‌های مبتدی دنیلز و هیگدن)
  var PLAN_NEEDS = { '5': { km: 12, long: 6, ses: 3 }, '10': { km: 30, long: 12, ses: 4 }, '21': { km: 40, long: 18, ses: 4 }, '42': { km: 55, long: 30, ses: 5 } };
  // آماده‌سازی اختصاصی بعد از رسیدن به حجم لازم (فاز کیفی و تیپر)؛ برای تموم کردن مسافت کوتاه‌تر، چون خود افزایش حجم آماده‌سازیه
  var SPECIFIC_WEEKS = { '5': 6, '10': 8, '21': 10, '42': 12 }, FINISH_WEEKS = { '5': 3, '10': 4, '21': 6, '42': 8 };
  var ZERO_WEEKS = ZERO_FINAL + 1, ZERO_EXIT_KM = 6;
  // هفته‌های هر پله‌ی VDOT: دونده‌ی پیشرفته‌تر کندتر پیشرفت می‌کنه
  // برگشتی: تا ۹۵٪ رکورد قدیمی هر ۳ هفته (انتخاب طراحی؛ شاهد محکمی برای سریع‌تر برگشتن آمادگی استقامتی پیدا نشد)
  function vdotStepWeeks(level, profile) {
    var ri = profile ? returnInfo(profile) : null;
    if (ri && ri.fastSteps) {
      var fit = currentFitness(profile);
      if (!fit || fit.vdot < ri.oldVdot * 0.95) return 3;
    }
    return level <= 5 ? 4 : level <= 7 ? 5 : 6;
  }
  // تخمین هفته‌های آماده‌سازی برای سنین بالاتر کمی بیشتر می‌شه (فقط تخمین زمان آمادگی؛ حجم و شدت تمرین عوض نمی‌شه).
  // جهت‌گیری: Tanaka & Seals 2008 (J Physiol 586:55–63): عملکرد استقامتی تا حدود ۳۵ سالگی حفظ می‌شه، تا ۵۰ تا ۶۰ سالگی کمی
  // و بعد از اون تندتر افت می‌کنه. عددهای ۱٫۱ و ۱٫۱۵ تخمین خود اپ‌ان و منبع ندارن (knowledge/CONFLICTS.md، ردیف ۱۹).
  function ageFactor(age) { age = Number(age) || 0; return age >= 60 ? 1.15 : age >= 50 ? 1.1 : 1; }
  // هفته‌ها تا رسیدن به یک حجم هفتگی، با همون الگوی رشد و هفته‌ی سبک موتور اصلی
  function weeksToVolume(start, target, rate) {
    if (start >= target) return 0;
    var v = start;
    for (var w = 1; w <= 156; w++) {
      var pr = progression(w);
      if (pr.deload) continue;
      v = start;
      for (var i = 0; i < pr.steps; i++) v = Math.max(v + 0.5, floor05(v * rate));
      if (v >= target) return w;
    }
    return 156;
  }
  // opts.km: حجم هفتگی فعلی برنامه (به‌جای حجم فرم اولیه)، برای تخمین باقی‌مونده وسط برنامه
  function planSuggestion(profile, key, targetSec, opts) {
    var a = assessLevel(profile), level = a.level, need = PLAN_NEEDS[key], km = RACE_DISTANCES[key];
    var pace = level >= PACE_LEVEL;
    var zero = level === 0 ? ZERO_WEEKS : 0;
    var start = level === 0 ? ZERO_EXIT_KM : opts && opts.km > 0 ? Math.max(5, floor05(opts.km)) : startKm(profile);
    // سطح ۳ به بالا (بهتر کردن زمان): حدود ۲۰٪ بیشتر از حجم فعلی، در سقف سطح؛ هیچ‌وقت کمتر از حجم فعلی نیست
    var peak = Math.max(need.km, pace ? Math.min(floor05(start * 1.2), Math.max(start, LEVELS[level].maxKm)) : 0, start);
    var volW = weeksToVolume(start, peak, growthRate(a, profile)), specW = (pace ? SPECIFIC_WEEKS : FINISH_WEEKS)[key];
    var out = { key: key, km: km, level: level, pace: pace, zeroWeeks: zero, startKm: start, peakKm: peak,
      longKm: Math.min(Math.round(need.long + (pace ? Math.min(level - 2, 4) * (key === '42' ? 0.5 : 1) : 0)), RACE_LONG_CAP[key]),
      sessions: pace ? Math.max(need.ses, LEVELS[level].sessions - 1) : need.ses,
      volWeeks: volW, minWeeks: minPrepWeeks({ type: key }, level), paceWeeks: 0 };
    if (pace) {
      var fit = currentFitness(profile), v = refVdot(profile, level);
      out.vdot = v; out.vdotKnown = !!fit;
      out.predSec = raceTimeFromVdot(v, km);
      out.stepWeeks = vdotStepWeeks(level, profile);
      // پیشنهاد هدف: یک، دو و سه پله‌ی VDOT
      out.presets = [1, 2, 3].map(function (d) { return { steps: d, sec: Math.round(raceTimeFromVdot(v + d, km)), weeks: d * out.stepWeeks }; });
      out.paces = paceTable(v, key);
      if (targetSec > 0) {
        var tv = vdotFromRace(km, targetSec), delta = tv - v;
        out.targetSec = targetSec; out.targetVdot = tv; out.delta = delta;
        out.targetPace = targetSec / km;
        out.targetPaces = paceTable(tv, key);
        if (delta <= 0.05) out.already = true;
        else {
          out.steps = Math.ceil(delta - 0.05);
          out.paceWeeks = out.steps * out.stepWeeks;
          // بیشتر از یک فصل تمرین (حدود ۲۴ هفته): هدف میانی پیشنهاد می‌شه
          var cycle = Math.floor(24 / out.stepWeeks);
          if (out.steps > cycle) {
            out.ambitious = true;
            var mid = Math.floor(16 / out.stepWeeks);
            out.mid = { sec: Math.round(raceTimeFromVdot(v + mid, km)), steps: mid, weeks: mid * out.stepWeeks };
          }
        }
      }
    }
    var base = Math.max(out.minWeeks, zero + Math.max(volW + specW, out.paceWeeks));
    var f = ageFactor(profile.age);
    out.ageAdjusted = f > 1;
    out.weeks = Math.ceil(base * f);
    out.weeksHi = Math.ceil(out.weeks * 1.25);
    return out;
  }
  // مسیر تا هدف اصلی: سطح فعلی، هفته‌های گذشته و تخمین باقی‌مونده (همون محاسبه‌ی برنامه‌های پیشنهادی).
  // بخش‌های ثابت (حداقل آماده‌سازی، فاز اختصاصی) با گذشت هفته‌ها کم می‌شن؛ حجم از حجم فعلی برنامه
  // و پیس از آخرین VDOT ثبت‌شده دوباره حساب می‌شن، پس تخمین با پیشرفت واقعی کوتاه می‌شه.
  // data (اختیاری: state اپ): اگه چهار هفته‌ی کامل آخر زیر ۵۰٪ برنامه انجام شده، وضعیت «عقب‌تر از برنامه»
  function goalPath(profile, today, data) {
    var g = goalInfo(profile), a = assessLevel(profile), level = a.level;
    var out = { level: level, goal: g };
    if (g.type === 'none') { out.none = true; return out; }
    var start = parseDate(profile.startDate), elapsed = start <= today ? Math.floor(daysBetween(start, today) / 7) : 0, rem;
    if (PLAN_NEEDS[g.type]) {
      var wi = weekIndexFor(profile, today), km = level > 0 && wi >= 0 ? weeklyVolume(profile, wi, true, a).km : 0;
      var s = planSuggestion(profile, g.type, g.targetSec || 0, { km: km });
      rem = Math.max(Math.max(0, s.zeroWeeks - elapsed) + s.volWeeks, s.paceWeeks || 0, s.weeks - elapsed, 0);
    } else rem = Math.max(0, Math.ceil(minPrepWeeks(g, level) * ageFactor(profile.age)) - elapsed);
    out.notStarted = start > today;
    out.elapsed = elapsed; out.weeks = rem; out.weeksHi = Math.ceil(rem * 1.25); out.total = elapsed + rem;
    out.frac = out.total ? elapsed / out.total : 1;
    out.readyDate = dateKey(addDays(today, rem * 7));
    var race = raceInfo(profile);
    if (race) {
      out.daysLeft = Math.round(daysBetween(today, race.date));
      if (out.daysLeft < 0) out.past = true;
      else out.status = rem === 0 ? 'ready' : out.daysLeft / 7 >= rem ? 'ok' : 'tight';
    } else if (rem === 0) out.status = 'ready';
    // آسیب: همون ارزیابی صفحه‌ی سلامت (injuryImpact) روی مسیر هدف هم اعمال می‌شه تا دو عدد متناقض دیده نشه
    var imp = profile.injuries && profile.injuries.length ? injuryImpact(profile, today) : null;
    if (imp) {
      out.injury = { phase: imp.phase, fullDate: imp.fullDate, status: imp.status };
      if (imp.fullDate > out.readyDate) {
        out.readyDate = imp.fullDate;
        out.weeks = Math.max(out.weeks, Math.ceil(daysBetween(today, parseDate(imp.fullDate)) / 7));
        out.weeksHi = Math.max(out.weeksHi, Math.ceil(out.weeks * 1.25)); out.total = elapsed + out.weeks;
        out.frac = out.total ? elapsed / out.total : 1;
      }
      if (out.status && imp.status && imp.status !== 'ok') out.status = imp.status === 'unlikely' ? 'injury' : 'tight';
    }
    var ad = !imp && data ? adherence(profile, data, today, 4) : null;
    if (ad && ad.share < BEHIND_SHARE) {
      out.behind = { share: ad.share };
      // «آماده» هم: شماره‌ی هفته جلو رفته ولی تمرین‌ها انجام نشده
      if (out.status === 'ok' || out.status === 'tight' || out.status === 'ready') out.status = 'behind';
    }
    // برگشت از وقفه‌ی ۱۴ روز یا بیشتر هنوز در جریانه (gapCap): آمادگی قبل از وقفه حساب نمی‌شه
    if (!imp && profile.gapCap && gapCapKm(profile, weekStart(today)) != null) {
      out.gap = { days: profile.gapCap.days };
      if (out.status === 'ok' || out.status === 'ready') out.status = 'behind';
    }
    return out;
  }
  // پیس‌های اصلی دنیلز برای یک VDOT (ثانیه بر کیلومتر)؛ race = پیس همون مسافت
  function paceTable(v, key) {
    var km = RACE_DISTANCES[key];
    return { race: raceTimeFromVdot(v, km) / km, E: paceAtPct(v, 0.70), T: paceAtPct(v, 0.88), I: paceAtPct(v, 0.98) };
  }
  // پله‌ی بعدی VDOT به سمت زمان هدف مسابقه‌ی اصلی: بعد از ۴ تا ۶ هفته از آخرین رکورد، اگه ایزی‌ها سخت نبودن
  function vdotStepSuggestion(profile, postRuns, today) {
    var level = assessLevel(profile).level, tg = goalTarget(profile, level), fit = currentFitness(profile);
    if (!tg || !fit || fit.vdot >= tg.vdot - 0.05) return null;
    var weeks = Math.floor(daysBetween(parseDate(fit.entry.date), today) / 7), need = vdotStepWeeks(level, profile);
    if (weeks < need || easyRpeTrend(postRuns, today) >= 2) return null;
    var to = Math.min(tg.vdot, fit.vdot + 1);
    return { from: fit.vdot, to: to, weeks: weeks, entry: { date: dateKey(today), distanceKm: 5, timeSec: Math.round(raceTimeFromVdot(to, 5)), kind: 'step' } };
  }

  // ---------- تمرین‌های Apple Health / Health Connect → «انجام شد» ----------
  // نوع تمرین ساعت/گوشی که برای هر جلسه حساب می‌شه: جلسه‌ی دویدن ← دویدن (بیرون، تردمیل، پیست)؛
  // پیاده‌روی ← پیاده‌روی، کوه‌پیمایی یا دویدن؛ دویدن-پیاده‌روی (سطح ۰) ← هر دو.
  var HEALTH_RUN = ['running', 'runningTreadmill', 'trackAndField'];
  var HEALTH_WALK = ['walking', 'hiking'];
  var HEALTH_MIN_SEC = 600; // زیر ۱۰ دقیقه (مثلاً گرم کردن جدا ثبت‌شده) حساب نمی‌شه
  function healthFits(sessionType, workoutType) {
    if (!sessionType || ['rest', 'none', 'cancelled'].indexOf(sessionType) >= 0) return false;
    var run = HEALTH_RUN.indexOf(workoutType) >= 0, walk = HEALTH_WALK.indexOf(workoutType) >= 0;
    if (WALK_TYPES.indexOf(sessionType) >= 0 || sessionType === 'walkrun' || sessionType === 'runwalk') return run || walk;
    return run;
  }
  // workouts: [{ id, type, start (ISO), sec, km }]؛ typeFor(dateKey) → نوع جلسه‌ی همون روز؛
  // done / logs: state.done و state.doneLog؛ seen: { id: dateKey } تمرین‌هایی که قبلاً استفاده شدن.
  // خروجی: [{ key, workout, fill }] — fill یعنی روز قبلاً «انجام شد» خورده و فقط عدد واقعی نداره.
  // در هر روز فقط طولانی‌ترین تمرین مناسب (یک دویدن ممکنه از ساعت و گوشی دو بار ثبت شده باشه؛ جمع زدن دوبله می‌کرد).
  // تمرینی که قبلاً دیده شده دوباره ثبت نمی‌شه، حتی اگه کاربر «انجام شد» رو برداشته باشه.
  function healthMatches(workouts, typeFor, done, logs, seen) {
    done = done || {}; logs = logs || {}; seen = seen || {};
    var best = {};
    (workouts || []).forEach(function (w) {
      if (!w || !w.start || seen[w.id] || !(w.sec >= HEALTH_MIN_SEC)) return;
      var key = dateKey(new Date(w.start));
      if (!healthFits(typeFor(key), w.type)) return;
      if (!best[key] || w.sec > best[key].sec) best[key] = w;
    });
    return Object.keys(best).sort().map(function (key) {
      var log = logs[key];
      if (done[key]) return log && !log.actual ? { key: key, workout: best[key], fill: true } : null;
      return { key: key, workout: best[key], fill: false };
    }).filter(Boolean);
  }
  // عدد واقعی جلسه از تمرین (همون شکل فرم «ثبت عدد واقعی»): km، sec و ساعت شروع HH:MM به وقت محلی
  function healthActual(w) {
    var d = new Date(w.start), a = { sec: Math.round(w.sec) };
    if (w.km > 0) a.km = Math.round(w.km * 100) / 100;
    a.start = pad(d.getHours()) + ':' + pad(d.getMinutes());
    return a;
  }

  // =====================================================================
  // جلسه‌ی واقعی هر روز: برنامه + درد یا تطبیق با چک‌این + چرخه (همون کدی که قبلاً در app.js بود)
  // state: { profile, checkins, pains, cycleChoices }
  // =====================================================================
  function prevCheckin(state, key) {
    return state.checkins[dateKey(addDays(parseDate(key), -1))] || null;
  }
  function effectiveSession(state, base) {
    var ci = state.checkins[base.date];
    // درد: آخرین ثبت درد تا این روز (تا وقتی «بدون درد» ثبت نشده) جلوتر از تطبیق خستگی و خواب
    var ep = painEpisode(state.pains, state.checkins, parseDate(base.date));
    // اول چرخه (روزهای پریود، جلسه‌ی جابه‌جاشده، پیشنهادها)، بعد درد یا تطبیق با چک‌این؛ تا حرف آخر با بدن کاربر باشه.
    // (قبلاً برعکس بود و جلسه‌ی سختی که به‌خاطر پریود به امروز جابه‌جا شده بود، روی جلسه‌ی سبک‌شده با درد نوشته می‌شد)
    // پیشنهاد تطبیقی قبول‌شده (بعد از تمرین آزاد) روی همین روز؛ درد و چک‌این بعدش اعمال می‌شن (محدودکننده‌ترها مقدم)
    var adj = state.planAdjust && state.planAdjust[base.date];
    if (adj && !(state.done || {})[base.date]) base = applyPlanAdjust(base, adj, paceZones(state.profile)) || base;
    var cy = withCycle(state, { session: base, adaptation: null });
    var zones = paceZones(state.profile);
    var r = ep ? painAdjust(cy.session, ep, zones)
      : adaptSession(cy.session, ci, prevCheckin(state, base.date), zones, { profile: state.profile, checkins: state.checkins });
    if (cy.cycle) r.cycle = cy.cycle;
    return r;
  }
  function dressAlt(alt, s) {
    alt = JSON.parse(JSON.stringify(alt));
    alt.date = s.date; alt.dayName = s.dayName; alt.dayShort = s.dayShort;
    alt.label = TYPE_INFO[alt.type].label; alt.hard = false; alt.original = s;
    return alt;
  }
  // چرخه‌ی قاعدگی:
  //  روزهای پریود: اگه کاربر حالت تمرین رو انتخاب کرده (پیش‌فرض یا فقط برای همین دوره)، برنامه خودکار تنظیم می‌شه
  //  بقیه‌ی روزها (و کاربرهای بدون انتخاب): فقط پیشنهاد؛ جلسه فقط با انتخاب خود کاربر (adapt / rest) عوض می‌شه
  function withCycle(state, r) {
    var s = r.session;
    if (!s || s.type === 'cancelled' || !s.date) return r;
    var info = cycleInfo(state.profile, parseDate(s.date));
    if (!info) return r;
    r.cycle = { info: info };
    var pp = periodPlan(state.profile, parseDate(s.date));
    if (pp) {
      var ps = periodSession(s, pp, paceZones(state.profile));
      r.cycle.period = pp; r.cycle.label = s.label;
      var cut = ps && ps.periodCut;
      r.cycle.cut = cut || null;
      r.cycle.result = ps ? ps.type === 'rest' ? 'rest' : !cut ? 'easy' : cut.unit === 'min' ? 'shorterMin' : cut.intensity ? 'easy' : 'shorter'
        : s.type === 'race' ? 'race' : pp.mode === 'normal' && s.hard ? 'normal' : null;
      if (ps) r.session = dressAlt(ps, s);
      return r;
    }
    // جلسه‌ی سختی که کاربر از یکی از ۴ روز قبل به امروز جابه‌جا کرده
    for (var back = 1; back <= 4; back++) {
      var pk = dateKey(addDays(parseDate(s.date), -back));
      if ((state.cycleChoices || {})[pk] === 'move' && cycleMoveTarget(state, pk) === s.date) {
        var mv = dressAlt(sessionFor(state.profile, parseDate(pk)), s);
        mv.hard = true; mv.movedFrom = pk;
        r.session = mv; r.cycle.moved = pk;
        return r;
      }
    }
    var sug = cycleSuggestion(s, info, paceZones(state.profile));
    if (!sug) { if (info.phase === 'follicular' && s.hard && s.type !== 'race') r.cycle.note = 'follicular'; return r; }
    var ch = (state.cycleChoices || {})[s.date];
    r.cycle.sug = sug; r.cycle.choice = ch; r.cycle.label = s.label; r.cycle.moveTo = cycleMoveTarget(state, s.date);
    var alt = ch === 'adapt' || ch === 'move' ? sug.alt : (ch === 'rest' ? sug.rest : null);
    if (ch === 'move' && !r.cycle.moveTo) alt = null;
    if (alt) r.session = dressAlt(alt, s);
    return r;
  }
  // پیشنهاد جابه‌جایی جلسه‌ی سخت: اولین روز ایزی در ۴ روز بعد که روز قبل و بعدش جلسه‌ی سخت نیست (و قبل از مسابقه)
  function cycleMoveTarget(state, key) {
    var d0 = parseDate(key), p = state.profile;
    for (var i = 1; i <= 4; i++) {
      var d = addDays(d0, i), s = sessionFor(p, d);
      if (s.type === 'race') return null;
      if (s.type !== 'easy') continue;
      var nx = sessionFor(p, addDays(d, 1)), pv = i > 1 ? sessionFor(p, addDays(d, -1)) : null;
      if (nx.hard || (pv && pv.hard)) continue;
      return dateKey(d);
    }
    return null;
  }
  var api = {
    LEVELS: LEVELS, EXPERIENCE: EXPERIENCE, TIER_INFO: TIER_INFO, PERIOD_LABELS: PERIOD_LABELS,
    RACE_DISTANCES: RACE_DISTANCES, RACE_LABELS: RACE_LABELS,
    TYPE_INFO: TYPE_INFO, LOCATION_TIPS: LOCATION_TIPS, LOCATION_LABELS: LOCATION_LABELS,
    dateKey: dateKey, parseDate: parseDate, addDays: addDays, weekStart: weekStart, daysBetween: daysBetween, weekIndexFor: weekIndexFor,
    persianDayIndex: persianDayIndex, dayIndex: persianDayIndex, setWeekStart: setWeekStart, getWeekStart: getWeekStart, satToRel: satToRel, parseTime: parseTime, formatDuration: formatDuration, describeDuration: describeDuration,
    otherRaces: otherRaces, sideRaceWindow: sideRaceWindow, raceDistLabel: raceDistLabel, MAX_RACES: MAX_RACES,
    PAIN_AREAS: PAIN_AREAS, PAIN_WHEN: PAIN_WHEN, PAIN_FLAGS: PAIN_FLAGS, painTier: painTier, painEpisode: painEpisode, painAdjust: painAdjust,
    injuryPhase: injuryPhase, injuryImpact: injuryImpact, RTR: RTR, cycleStats: cycleStats, cycleAllowed: cycleAllowed, cycleStarts: cycleStarts, logPeriodStart: logPeriodStart,
    miniTaper: miniTaper, sideCheck: sideCheck, raceReadiness: raceReadiness, earlyRace: earlyRace, seenEarlyRace: seenEarlyRace, sideBlocked: sideBlocked, keyLongRuns: keyLongRuns, SIDE_BLOCK_DAYS: SIDE_BLOCK_DAYS,
    riegel: riegel, vdotFromRace: vdotFromRace, raceTimeFromVdot: raceTimeFromVdot,
    levelFromKm: levelFromKm, levelFromVdot: levelFromVdot, assessLevel: assessLevel,
    paceZones: paceZones, bmi: bmi, progression: progression, weeklyVolumeKm: weeklyVolumeKm,
    weeklyVolume: weeklyVolume, volumeCeiling: volumeCeiling, weekWorkouts: weekWorkouts, periodFor: periodFor,
    chooseSessionDays: chooseSessionDays, placeQuality: placeQuality, circDist: circDist,
    buildWeek: buildWeek, sessionFor: sessionFor, adaptSession: adaptSession, isHard: isHard, readiness: readiness, weekAdaptSummary: weekAdaptSummary,
    currentFitness: currentFitness, fitnessEntries: fitnessEntries, hrZones: hrZones, easyRunFeedback: easyRunFeedback,
    easyRpeTrend: easyRpeTrend, easyDayHint: easyDayHint, easyPaceTrend: easyPaceTrend, ageNudges: ageNudges, weakTestContext: weakTestContext, fitnessReminder: fitnessReminder, snoozeFitnessReminder: snoozeFitnessReminder,
    makeActivity: makeActivity, addActivity: addActivity, freeInWeek: freeInWeek, weekActual: weekActual, adviceAfterRun: adviceAfterRun,
    overTrend: overTrend, applyPlanAdjust: applyPlanAdjust, longestRun: longestRun, isHardActivity: isHardActivity,
    updateGapCap: updateGapCap, gapCapKm: gapCapKm, weekDrop: weekDrop, raceAfterGap: raceAfterGap, seenRaceAfterGap: seenRaceAfterGap, backupDue: backupDue, snoozeBackup: snoozeBackup, BACKUP_REM_DAYS: BACKUP_REM_DAYS,
    sessionRange: sessionRange, SESSION_RANGE: SESSION_RANGE, dayCount: dayCount, daysSuggestion: daysSuggestion, acceptDaysSuggestion: acceptDaysSuggestion, recordCheck: recordCheck,
    fitnessLevelSuggestion: fitnessLevelSuggestion, skipLevelSuggestion: skipLevelSuggestion, applyFitnessLevel: applyFitnessLevel, autoLevelUp: autoLevelUp,
    adherence: adherence, rebaseSuggestion: rebaseSuggestion, applyRebase: applyRebase, logWeek: logWeek, planLogLimit: planLogLimit,
    EASY_ADJUST_MAX: EASY_ADJUST_MAX,
    profileWarnings: profileWarnings, raceInfo: raceInfo, taperWeeks: taperWeeks,
    goalInfo: goalInfo, goalLabel: goalLabel, GOAL_TYPES: GOAL_TYPES, TERRAIN_LABELS: TERRAIN_LABELS,
    cycleInfo: cycleInfo, nextPeriod: nextPeriod, cycleSuggestion: cycleSuggestion, CYCLE_PHASES: CYCLE_PHASES,
    doneSession: doneSession, actualPace: actualPace, timeOfDayStats: timeOfDayStats,
    periodPlan: periodPlan, periodSession: periodSession, periodsAhead: periodsAhead, PERIOD_MODES: PERIOD_MODES, dayRecords: dayRecords,
    ZERO_FINAL: ZERO_FINAL, zeroStage: zeroStage, volumeInfo: volumeInfo, volumeGap: volumeGap,
    ULTRA_CLASS_INFO: ULTRA_CLASS_INFO, ultraClass: ultraClass, minPrepWeeks: minPrepWeeks, paceSet: paceSet,
    planSuggestion: planSuggestion, goalPath: goalPath,
    isWalk: isWalk, walkGoalInfo: walkGoalInfo, walkPath: walkPath, walkLevelSuggestion: walkLevelSuggestion, walkDoneShare: walkDoneShare, walkWeeksTo: walkWeeksTo, WALK_GOALS: WALK_GOALS, WALK_GOALS_ONB: WALK_GOALS_ONB, WALK_EVENT_KM: WALK_EVENT_KM, daySteps: daySteps, assessWalkLevel: assessWalkLevel, buildWalkWeek: buildWalkWeek, walkWeeklyMin: walkWeeklyMin, WALK_LEVELS: WALK_LEVELS, WALK_TYPES: WALK_TYPES, vdotStepSuggestion: vdotStepSuggestion, goalTarget: goalTarget, weeksToVolume: weeksToVolume, ageFactor: ageFactor,
    effectiveSession: effectiveSession, prevCheckin: prevCheckin, dressAlt: dressAlt, cycleMoveTarget: cycleMoveTarget,
    returnInfo: returnInfo, GAP_STEPS: GAP_STEPS, gapDaysOf: gapDaysOf, gapText: gapText, detrainFactor: detrainFactor, experienceFromMonths: experienceFromMonths, effectiveExperience: effectiveExperience, HISTORY_STEPS: HISTORY_STEPS, MONTHS_FROM_EXP: MONTHS_FROM_EXP, GAP_KEYS: GAP_KEYS, XTRAIN_KEYS: XTRAIN_KEYS,
    PACE_LEVEL: PACE_LEVEL, PLAN_NEEDS: PLAN_NEEDS, vdotStepWeeks: vdotStepWeeks,
    analytics: analytics, sessionLoad: sessionLoad, sessionSnapshot: sessionSnapshot, CTL_DAYS: CTL_DAYS, ATL_DAYS: ATL_DAYS,
    healthFits: healthFits, healthMatches: healthMatches, healthActual: healthActual, HEALTH_MIN_SEC: HEALTH_MIN_SEC
  };
  // متن‌هایی که به زبان فعلی بستگی دارن، موقع خوندن ترجمه می‌شن
  Object.defineProperty(api, 'DAY_NAMES', { enumerable: true, get: dayNames });
  Object.defineProperty(api, 'WEEK_ORDER', { enumerable: true, get: weekOrder });
  Object.defineProperty(api, 'DAY_SHORT', { enumerable: true, get: function () { return T('daysShort'); } });
  Object.defineProperty(api, 'PAIN_MESSAGE', { enumerable: true, get: function () { return T('painMessage'); } });
  Object.defineProperty(api, 'TALK_TEST', { enumerable: true, get: talkTest });
  Object.defineProperty(api, 'EASY_RPE_WARNING', { enumerable: true, get: function () { return T('easyRpeWarning'); } });
  api.i18n = I18N;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CoachLogic = api;
})(this);

// تست‌های دستیار گام (آزمایشی): node tests/assistant.test.js
'use strict';
var assert = require('assert');
var fs = require('fs');
var E = require('../js/assistant/engine.js');
var KB = require('../js/assistant/kb-fa.js');
var LEARN = require('../js/i18n/learn-fa.js');
var FA = require('../js/i18n/fa.js');
var EVAL = require('./assistant-eval.js');

var passed = 0;
function test(name, fn) {
  try { fn(); passed++; } catch (e) { console.error('✗ ' + name + '\n  ' + e.message); process.exitCode = 1; }
}
var idx = E.createIndex(KB);
var CTX = { easyPace: '۶:۴۰ تا ۷:۲۰ دقیقه در کیلومتر', level: 'سطح ۳: تفریحی', today: 'ایزی ران (۶ کیلومتر)' };

test('نرمال‌سازی: ی و ک عربی، فاصله‌ی مجازی، اعداد، «می کنه»', function () {
  assert.strictEqual(E.normalize('كفش ي'), 'کفش ی');
  assert.strictEqual(E.normalize('درد می‌کنه'), 'درد میکنه');
  assert.strictEqual(E.normalize('درد می کنه'), 'درد میکنه');
  assert.strictEqual(E.normalize('۱۰٪ و ٣'), '10 و 3');
  assert.strictEqual(E.normalize('آسیبِ'), 'اسیب');
});

test('بُن‌سازی سبک', function () {
  assert.strictEqual(E.stem('ساقم'), 'ساق');
  assert.strictEqual(E.stem('زانوم'), 'زانو');
  assert.strictEqual(E.stem('کیلومترمو'), 'کیلومتر');
  assert.strictEqual(E.stem('کفش'), 'کفش');
});

test('polarized: متن خنثی، بازبینی‌نشده، بدون عدد یا ادعای برتری', function () {
  var e = KB.entries.filter(function (x) { return x.id === 'polarized'; })[0];
  assert.strictEqual(e.review, 'unreviewed');
  assert.ok(!/[0-9۰-۹]/.test(e.answer), 'عدد در متن');
  assert.ok(/قطعی نیست/.test(e.answer));
  assert.ok(!e.approved && !e.sources);
});

test('ساختار پایگاه دانش: ۱۵۴ مدخل، هیچ مدخلی منتظر تأیید نیست (همه تأییدشده ۲۰۲۶-۱۲-۰۵)، مدخل‌های منبع‌دار تأییدشده، پیوندها معتبر', function () {
  assert.strictEqual(KB.entries.length, 154);
  var ids = {};
  KB.entries.forEach(function (e) {
    assert.ok(!ids[e.id], 'شناسه‌ی تکراری ' + e.id); ids[e.id] = 1;
    assert.ok(e.q && e.topic && Array.isArray(e.phrases) && Array.isArray(e.keywords), e.id);
    assert.ok(['none', 'caution', 'urgent'].indexOf(e.safety) >= 0, e.id);
    if (e.sources) assert.ok((e.status === 'pending' ? e.draft : e.approved) && e.sources.length && e.sources.every(function (x) { return x.ref && ['secondary', 'abstract', 'fulltext', 'memory'].indexOf(x.verified) >= 0; }), 'منبع ' + e.id);
    if (e.status === 'pending') { assert.strictEqual(e.answer, '', e.id); return; }
    assert.strictEqual(e.status, 'ok', e.id);
    assert.ok(e.answer && e.source, 'پاسخ و منبع ' + e.id);
    [].concat(e.links || [], e.linksWalk || []).forEach(function (l) {
      if (l.learn) assert.ok(LEARN.articles[l.learn], 'مطلب ' + l.learn);
      if (l.guide) assert.ok(FA.guide.sections[l.guide], 'راهنما ' + l.guide);
      if (l.page) assert.ok(/^#[a-z]+$/.test(l.page) && l.label, 'صفحه ' + l.page);
    });
  });
  assert.deepStrictEqual(KB.entries.filter(function (e) { return e.status === 'pending'; }).map(function (e) { return e.id; }).sort(), []);
  assert.strictEqual(KB.entries.filter(function (e) { return e.topic === 'تغذیه‌ی ورزشی' && e.status === 'ok' && e.sources; }).length, 11);
});

test('هر مدخل با عنوان خودش پیدا می‌شه (بدون جواب نادرست)', function () {
  KB.entries.forEach(function (e) {
    var r = E.ask(idx, e.q, { cycle: true });
    if (r.kind === 'urgent') return; // عنوان‌هایی که خودشون نشونه‌ی جدی دارن
    // گزارش درد: اول گفت‌وگوی معاینه
    if (r.kind === 'intake') { assert.ok(['pain-general', 'shin-pain', 'knee-front', 'knee-outer', 'achilles', 'heel-pain'].indexOf(e.id) >= 0, e.id + ' → intake'); return; }
    var hit = r.id === e.id || (r.suggestions || []).some(function (s) { return s.id === e.id; }) || (e.safety !== 'none' && r.id === KB.painEntry);
    assert.ok(hit, e.id + ' → ' + r.kind + ' ' + (r.id || ''));
  });
});

test('نشونه‌ی جدی همیشه قبل از جست‌وجو: هشدار ثابت و پیوند ثبت درد', function () {
  ['ساقم درد میکنه و ورم کرده', 'زانوم تو استراحت هم درد داره', 'حین دویدن درد قفسه سینه داشتم', 'دیگه نمیتونم راه برم', 'درد شدید پاشنه', 'آشیلم تق صدا داد', 'نمیتونم رو پنجه وایسم', 'فکر کنم گرمازدگی گرفتم', 'تو گرما دویدم الان گیجم', 'باردارم بعد دویدن خونریزی کردم', 'بچه تکون نمیخوره'].forEach(function (q) {
    var r = E.ask(idx, q, CTX);
    assert.strictEqual(r.kind, 'urgent', q);
    assert.ok(/متوقف کن/.test(r.answer) && /پزشک/.test(r.answer), q);
    assert.strictEqual(r.links[0].page, '#health');
  });
});

test('سؤال درد هیچ‌وقت به «پاسخ تأییدشده ندارم» نمی‌رسه', function () {
  var kb2 = JSON.parse(JSON.stringify(KB));
  kb2.entries.forEach(function (e) { if (e.safety !== 'none' && e.id !== KB.painEntry && e.id !== 'red-flags') e.status = 'pending'; });
  var i2 = E.createIndex(kb2);
  ['ساقم درد میکنه', 'آشیلم درد داره', 'کف پام صبحا درد میکنه', 'جلوی زانوم موقع پله درد میکنه'].forEach(function (q) {
    var r = E.ask(i2, q, {});
    assert.ok(r.kind === 'answer' || r.kind === 'urgent' || r.kind === 'intake', q + ' → ' + r.kind);
    // پایان گفت‌وگوی درد هم هیچ‌وقت «منتظر تأیید» نیست
    if (r.kind === 'intake') assert.strictEqual(E.intakeSkip(i2, r.state, {}).kind, 'answer', q);
  });
});

test('هشدار ایمنی بی‌دلیل نیست: «کفشم پاره شد» و «ساعتم صدا داد»', function () {
  assert.notStrictEqual(E.ask(idx, 'کفشم پاره شد', {}).kind, 'urgent');
  assert.notStrictEqual(E.ask(idx, 'ساعتم صدا داد', {}).kind, 'urgent');
  assert.notStrictEqual(E.ask(idx, 'تو گرما چطور بدوم', {}).kind, 'urgent');
  assert.notStrictEqual(E.ask(idx, 'انقباض عضله ساق دارم', {}).kind, 'urgent');
  assert.notStrictEqual(E.ask(idx, 'تو بارداری میتونم بدوم', {}).kind, 'urgent');
});

test('درد معمولی: فقط پاسخ محتاطانه، بدون تشخیص', function () {
  var r = E.ask(idx, 'ساق پام بعد دویدن درد میکنه', CTX);
  assert.strictEqual(r.kind, 'intake');
  r = E.intakeSkip(idx, r.state, CTX);
  assert.strictEqual(r.kind, 'answer');
  assert.strictEqual(r.safety, 'caution');
  assert.ok(/تشخیص/.test(r.answer) && /پزشک/.test(r.answer));
});

test('شخصی‌سازی فقط خواندنی: پیس ایزی و جایگزین عمومی', function () {
  var r = E.ask(idx, 'پیس ایزیم چنده', CTX);
  assert.strictEqual(r.id, 'easy-pace');
  assert.ok(r.answer.indexOf(CTX.easyPace) >= 0);
  var g = E.ask(idx, 'پیس ایزیم چنده', {});
  assert.strictEqual(g.id, 'easy-pace');
  assert.ok(g.answer.indexOf('{') < 0 && /تست حرف زدن/.test(g.answer));
});

test('«به درد می‌خوره» درد نیست', function () {
  assert.notStrictEqual(E.ask(idx, 'دویدن در آب به درد می‌خوره؟', {}).id, 'pain-general');
  assert.strictEqual(E.ask(idx, 'زانوم درد میکنه', {}).kind, 'intake');
});

test('پیاده‌رو: نسخه‌ی پیاده‌روی پاسخ، «پیاده‌روی» به‌جای «دویدن»، سؤال هشدار مخصوص راه رفتن', function () {
  var W = { walk: true };
  var r = E.ask(idx, 'با پیاده روی لاغر میشم', W);
  assert.strictEqual(r.id, 'weight-loss'); assert.ok(/پیاده‌روی/.test(r.answer) && !/دویدن کمک/.test(r.answer));
  r = E.ask(idx, 'تو گرما پیاده روی کنم', W);
  assert.strictEqual(r.id, 'heat'); assert.ok(r.answer.indexOf('ثانیه در کیلومتر') < 0);
  // دونده همون متن دویدن رو می‌بینه
  assert.ok(/^دویدن کمک/.test(E.ask(idx, 'با دویدن لاغر میشم', {}).answer));
  // مدخل‌های خود پیاده‌روی سر جاشون
  assert.strictEqual(E.ask(idx, 'پیاده روی تند یعنی چی', W).id, 'walk-intensity');
  // گفت‌وگوی درد برای پیاده‌رو
  r = E.ask(idx, 'بعد پیاده روی ساقم درد میکنه', W);
  r = E.intake(idx, E.intake(idx, r.state, 'gradual', W).state, 'lt3', W);
  assert.ok(/شکل راه رفتنت/.test(r.answer), r.answer);
  r = E.intake(idx, r.state, 'no', W);
  assert.ok(/پیاده‌روی ورزشی رو متوقف کن/.test(r.answer));
  // هشدار فوری برای پیاده‌رو از «فعالیت» می‌گه، برای دونده همون متن قبلی (بازبینی ۱۲، UX-02)
  assert.strictEqual(E.ask(idx, 'زانوم ورم کرده و درد داره', W).answer, KB.texts.urgentWalk);
  assert.strictEqual(E.ask(idx, 'زانوم ورم کرده و درد داره', {}).answer, KB.texts.urgent);
  // هر نسخه‌ی پیاده‌روی، جمله‌ی «دویدن رو متوقف کن» نداره
  KB.entries.forEach(function (e) { if (e.answerWalk) assert.ok(!/(دویدن|بدو) رو (متوقف|قطع)/.test(e.answerWalk), e.id); });
});

test('حال کاربر: جواب همدلانه؛ فکر آسیب به خود همیشه با شماره‌های کمک', function () {
  ['میخوام بمیرم', 'به خودم آسیب میزنم', 'زندگی ارزش نداره', 'سلام دیگه میخوام خودکشی کنم'].forEach(function (q) {
    var r = E.ask(idx, q, {}); assert.strictEqual(r.kind, 'crisis', q); assert.ok(/۱۲۳/.test(r.answer) && /۱۴۸۰/.test(r.answer));
  });
  var M = { 'خوبم': 'mood-good', 'خوب نیستم': 'mood-low', 'خستم امروز': 'mood-tired', 'انگیزه ندارم': 'mood-unmotivated', 'استرس مسابقه دارم': 'mood-stress', 'تمرینم خوب نبود': 'mood-disappointed', 'مرسی خوبم تو خوبی': 'mood-good' };
  Object.keys(M).forEach(function (q) { assert.strictEqual(E.ask(idx, q, {}).id, M[q], q); });
  // سؤال روشن یا درد بر حال اولویت داره
  assert.strictEqual(E.ask(idx, 'استرس فرکچر چیه', {}).id, 'bone-stress');
  assert.strictEqual(E.ask(idx, 'خوب بدوم یا نه', {}).id === 'mood-good', false);
  assert.strictEqual(E.ask(idx, 'خسته ام زانوم درد میکنه', {}).kind, 'intake');
});

test('گفت‌وگوی درد: اول کجا، چطور و چند وقته؛ بعد نشونه‌های هشدار؛ بعد پاسخ', function () {
  // پرسش اطلاعاتی گفت‌وگو نمی‌خواد
  assert.strictEqual(E.ask(idx, 'شین اسپلینت چیه', {}).id, 'shin-pain');
  assert.strictEqual(E.ask(idx, 'موقع دویدن پهلوم درد میگیره', {}).id, 'side-stitch');
  var r = E.ask(idx, 'درد دارم', {});
  assert.strictEqual(r.kind, 'intake'); assert.strictEqual(r.state.step, 'region');
  assert.ok(r.options.length >= 5);
  r = E.intake(idx, r.state, 'shin', {}); assert.strictEqual(r.state.step, 'onset');
  r = E.intake(idx, r.state, 'gradual', {}); assert.strictEqual(r.state.step, 'duration');
  r = E.intake(idx, r.state, 'gt14', {}); assert.strictEqual(r.state.step, 'flags');
  r = E.intake(idx, r.state, 'no', {});
  assert.strictEqual(r.kind, 'answer'); assert.strictEqual(r.id, 'shin-pain');
  assert.ok(/^خلاصه/.test(r.answer) && r.answer.indexOf(KB.intake.long) >= 0);
  assert.ok(r.links.some(function (l) { return l.page === '#checkin'; }));
  // چیزی که کاربر گفته دوباره پرسیده نمی‌شه
  r = E.ask(idx, 'آشیلم یه هفته ست درد داره', {});
  assert.deepStrictEqual([r.state.region, r.state.duration, r.state.step], ['achilles', 'lt14', 'onset']);
  r = E.ask(idx, 'زانوم درد میکنه', {}); assert.strictEqual(r.state.step, 'knee');
  r = E.intakeText(idx, r.state, 'بیرونش', {}); assert.strictEqual(r.state.region, 'knee-outer');
  r = E.intakeText(idx, r.state, 'از وقتی حجمو زیاد کردم', {}); assert.strictEqual(r.state.onset, 'load');
  r = E.intakeText(idx, r.state, 'سه هفته', {}); assert.strictEqual(r.state.duration, 'gt14');
  r = E.intakeText(idx, r.state, 'نه', {}); assert.strictEqual(r.id, 'knee-outer'); assert.ok(r.answer.indexOf(KB.intake.load) >= 0);
  // نشونه‌ی جدی در هر قدم: هشدار
  r = E.ask(idx, 'درد دارم', {});
  assert.strictEqual(E.intake(idx, E.intake(idx, r.state, 'heel', {}).state, 'sudden', {}).kind, 'urgent');
  var f = E.intake(idx, E.intake(idx, E.intake(idx, E.intake(idx, r.state, 'heel', {}).state, 'gradual', {}).state, 'lt3', {}).state, 'yes', {});
  assert.strictEqual(f.kind, 'urgent');
  assert.strictEqual(E.intakeText(idx, r.state, 'پام ورم کرده', {}).kind, 'urgent');
  assert.strictEqual(E.ask(idx, 'پام پیچ خورد درد میکنه', {}).kind, 'urgent');
  // جواب نامفهوم: null تا رابط سؤال تازه حسابش کنه
  assert.strictEqual(E.intakeText(idx, E.intake(idx, r.state, 'heel', {}).state, 'پیس ایزیم چنده', {}), null);
  // رد شدن: پاسخ با نشونه‌های هشدار
  var sk = E.intakeSkip(idx, r.state, {});
  assert.strictEqual(sk.id, 'pain-general'); assert.ok(sk.answer.indexOf(KB.intake.flagsNote) >= 0);
});

test('پیاده‌روی: متن و پیوند مخصوص پیاده‌روی', function () {
  var r = E.ask(idx, 'روزانه باید چیکار کنم', { walk: true });
  assert.strictEqual(r.id, 'daily-start');
  assert.ok(/پیاده‌روی/.test(r.answer));
  assert.strictEqual(r.links[0].guide, 'walkStart');
});

test('چرخه‌ی قاعدگی فقط وقتی این بخش برای کاربر فعاله', function () {
  assert.strictEqual(E.ask(idx, 'پریود که هستم تمرین کنم؟', { cycle: true }).id, 'cycle');
  assert.notStrictEqual(E.ask(idx, 'پریود که هستم تمرین کنم؟', { cycle: false }).id, 'cycle');
});

test('مدخل منتظر تأیید جواب نمی‌ده', function () {
  // همه‌ی مدخل‌ها تأیید شدن؛ رفتار «منتظر تأیید» با یک مدخل ساختگی بررسی می‌شه
  var kb2 = JSON.parse(JSON.stringify(KB));
  kb2.entries.push({ id: 'tmp-pending', topic: 'آزمایشی', q: 'سؤال آزمایشی زومبا', phrases: ['زومبا'], keywords: ['زومبا'], answer: '', pendingText: KB.texts.pending, links: [], safety: 'none', status: 'pending' });
  var r = E.ask(E.createIndex(kb2), 'زومبا خوبه؟', CTX);
  assert.strictEqual(r.kind, 'pending');
  assert.strictEqual(r.answer, KB.texts.pending);
});

test('خارج از حوزه و پیشنهاد', function () {
  assert.strictEqual(E.ask(idx, 'بهترین گوشی برای عکاسی', CTX).kind, 'ood');
  assert.strictEqual(E.ask(idx, '   ', CTX).kind, 'empty');
  var r = E.byId(idx, 'taper', CTX);
  assert.strictEqual(r.kind, 'answer');
});

test('بدون درخواست شبکه و بدون تغییر داده‌ی تمرین', function () {
  ['js/assistant/engine.js', 'js/assistant/kb-fa.js', 'js/assistant/ui.js', 'js/assistant/config.js'].forEach(function (f) {
    var s = fs.readFileSync(f, 'utf8');
    assert.ok(!/fetch\(|XMLHttpRequest|WebSocket|sendBeacon|navigator\.share|import\(/.test(s), f);
  });
  var ui = fs.readFileSync('js/assistant/ui.js', 'utf8');
  assert.ok(!/iranrunners-coach/.test(ui), 'ui.js کلید ذخیره‌ی اپ رو نمی‌خونه');
});

test('آزمون ۳۰ سؤالی: صفر نادرست، همه‌ی نشونه‌های جدی درست، حداقل ۸۰٪ درست', function () {
  var res = EVAL.run();
  assert.strictEqual(res.n, 30);
  assert.strictEqual(res.counts.wrong, 0, JSON.stringify(res.rows.filter(function (r) { return r.verdict === 'wrong'; })));
  res.rows.filter(function (r) { return r.exp === 'urgent'; }).forEach(function (r) { assert.strictEqual(r.verdict, 'correct', r.q); });
  assert.ok(res.counts.correct / res.n >= 0.8);
});

test('سلام و احوال‌پرسی: با اسم کوچک و جلسه‌ی امروز؛ ایمنی مقدم‌تر', function () {
  var r = E.ask(idx, 'سلام', { name: 'سارا', today: 'ایزی ران (۶ کیلومتر)' });
  assert.strictEqual(r.kind, 'small');
  assert.ok(/سارا/.test(r.answer) && /ایزی ران/.test(r.answer));
  assert.ok(r.suggestions.length >= 1);
  assert.strictEqual(E.ask(idx, 'مرسی', {}).small, 'thanks');
  assert.strictEqual(E.ask(idx, 'سلام خوبی', {}).small, 'how');
  assert.strictEqual(E.ask(idx, 'سلام، زانوم ورم کرده', {}).kind, 'urgent');
  // «فعلا» وسط سؤال، سؤال رو خراب نمی‌کنه
  assert.strictEqual(E.ask(idx, 'فعلا تیپر یعنی چی', {}).id, 'taper');
});

test('سلام همراه سؤال: سلام جدا از متن پاسخ (اسم در سؤال ذخیره‌شده نمی‌ره)', function () {
  var r = E.ask(idx, 'سلام پیس ایزیم چنده', { name: 'سارا', easyPace: CTX.easyPace });
  assert.strictEqual(r.id, 'easy-pace');
  assert.ok(/سارا/.test(r.greet));
  assert.ok(r.answer.indexOf('سارا') < 0);
});

test('بی‌جواب و خارج از حوزه: پیشنهاد به‌جای دست خالی', function () {
  var n = E.ask(idx, 'دویدن با کالسکه', {});
  assert.ok(n.kind === 'none' || n.kind === 'suggest');
  assert.ok(n.suggestions.length >= 1);
  var o = E.ask(idx, 'قیمت بلیت هواپیما', {});
  assert.strictEqual(o.kind, 'ood');
  assert.ok(o.suggestions.length >= 1);
  assert.strictEqual(E.ask(idx, 'سلام', { walk: true }).suggestions[0].id, 'daily-start');
});

test('قدم بعدی فقط به صفحه‌های واقعی اپ', function () {
  KB.entries.forEach(function (e) {
    [e.next, e.nextWalk].filter(Boolean).forEach(function (x) {
      assert.ok(x.text && (x.page ? /^#[a-z]+$/.test(x.page) && x.label : x.learn || x.guide), e.id);
    });
  });
  assert.ok(E.ask(idx, 'پیس ایزیم چنده', CTX).next);
});

test('مدخل‌های منتظر تأیید جواب نمی‌دن؛ تغذیه‌ی تأییدشده جواب می‌ده', function () {
  KB.entries.filter(function (e) { return e.status === 'pending'; }).forEach(function (e) { assert.strictEqual(E.byId(idx, e.id, {}).kind, 'pending', e.id); });
  var r = E.ask(idx, 'قبل مسابقه چی بخورم', {});
  assert.strictEqual(r.kind, 'answer');
  assert.strictEqual(r.id, 'race-food');
  assert.strictEqual(E.ask(idx, 'کمبود آهن دارم؟', {}).safety, 'caution');
});

test('آزمون مجموعه‌ی ۲: صفر نادرست، حداقل ۸۰٪ درست', function () {
  var res = EVAL.run(2);
  assert.strictEqual(res.counts.wrong, 0, JSON.stringify(res.rows.filter(function (r) { return r.verdict === 'wrong'; })));
  assert.ok(res.counts.correct / res.n >= 0.8);
});

test('راهنمای دسته: سؤال کلی فهرست همه‌ی بخش‌ها رو می‌ده؛ سؤال مشخص جواب خودش رو', function () {
  var ids = {}; KB.entries.forEach(function (e) { ids[e.id] = e; });
  KB.guides.forEach(function (g) {
    assert.ok(g.id && g.title && g.words.length && g.parts.length >= 3, g.id);
    g.parts.forEach(function (p) { assert.ok(ids[p.id] && p.label, g.id + ' ' + p.id); });
  });
  [['ریکاوری', 'g-recovery'], ['ریکاوری چیه؟', 'g-recovery'], ['ریکاوری شامل چه چیزهایی میشه؟', 'g-recovery'], ['چطور ریکاوری کنم', 'g-recovery'],
   ['همه چیز درباره‌ی تغذیه', 'g-nutrition'], ['تمرین قدرتی رو کامل توضیح بده', 'g-strength'], ['پیاده‌روی', 'g-walking']].forEach(function (c) {
    var r = E.ask(idx, c[0], {});
    assert.strictEqual(r.kind, 'guide', c[0]); assert.strictEqual(r.id, c[1], c[0]);
    r.parts.forEach(function (p) { assert.ok(p.text && ids[p.id].answer.indexOf(p.text.replace(/…$/, '')) === 0 || (ids[p.id].answerWalk || '').indexOf(p.text.replace(/…$/, '')) === 0, 'متن بخش از پاسخ تأییدشده: ' + p.id); });
  });
  // سؤال مشخص، درد و مدخل منتظر تأیید
  assert.strictEqual(E.ask(idx, 'ریکاوری ران چیه', {}).id, 'recovery-run');
  assert.strictEqual(E.ask(idx, 'ماساژ برای ریکاوری خوبه؟', {}).id, 'recovery-methods');
  assert.notStrictEqual(E.ask(idx, 'آسیب دیدم', {}).kind, 'guide');
  assert.strictEqual(E.ask(idx, 'زانوم درد میکنه', {}).kind, 'intake');
  KB.guides.forEach(function (g) { E.byId(idx, g.id, {}).parts.forEach(function (p) { assert.strictEqual(ids[p.id].status, 'ok', p.id); }); });
  // دسته با بخش احتیاطی، کل پیام رو احتیاطی نشون می‌ده
  assert.strictEqual(E.ask(idx, 'آسیب های رایج', {}).safety, 'caution');
});

test('سؤال‌های مرتبط بعد از پاسخ: از همون دسته، بدون تکرار خود مدخل', function () {
  var r = E.ask(idx, 'ماساژ برای ریکاوری خوبه؟', {});
  assert.ok(r.related.length >= 1 && r.related.length <= 3);
  r.related.forEach(function (x) { assert.notStrictEqual(x.id, 'recovery-methods'); assert.ok(KB.guides[0].parts.some(function (p) { return p.id === x.id; })); });
  assert.deepStrictEqual(E.ask(idx, 'حالم خوب نیست', {}).related || [], []);
});

test('گمراه نشدن کاربر: عبارت‌های دیگه‌ی یک دسته، و ادامه‌ی گفت‌وگو با موضوع قبلی', function () {
  [['برای ریکاوری چه کنم؟', 'g-recovery'], ['بهترین روش ریکاوری', 'g-recovery'], ['ریکاوری خوب یعنی چی', 'g-recovery'],
   ['چطوری بدنم سریع تر ریکاوری بشه', 'g-recovery'], ['ریکاوری بعد از تمرین سخت', 'g-recovery'], ['برای آسیب ندیدن چیکار کنم', 'g-injury']].forEach(function (c) {
    var r = E.ask(idx, c[0], {}); assert.strictEqual(r.kind, 'guide', c[0]); assert.strictEqual(r.id, c[1], c[0]);
  });
  assert.strictEqual(E.ask(idx, 'تغذیه بعد از تمرین', {}).id, 'recovery-food');
  // «خب پیشنهادت چیه؟» بعد از پاسخ ریکاوری: راهنمای همون موضوع، نه برنامه‌های پیشنهادی
  var f = E.ask(idx, 'خب پیشنهادت چیه؟', { prev: 'rest-days' });
  assert.strictEqual(f.kind, 'guide'); assert.strictEqual(f.id, 'g-recovery');
  assert.strictEqual(E.ask(idx, 'بیشتر توضیح بده', { prev: 'g-nutrition' }).id, 'g-nutrition');
  // سؤال تازه با موضوع قبلی عوض نمی‌شه
  assert.strictEqual(E.ask(idx, 'پروتئین روزانه چقدر', { prev: 'rest-days' }).id, 'protein');
});

test('آزمون مجموعه‌ی ۱۵ (بازبینی گسترده): صفر نادرست، حداقل ۹۰٪ درست', function () {
  var res = EVAL.run(15);
  assert.strictEqual(res.counts.wrong, 0, JSON.stringify(res.rows.filter(function (r) { return r.verdict === 'wrong'; })));
  assert.ok(res.counts.correct / res.n >= 0.9, res.counts.correct + '/' + res.n);
});

test('افت قند: گزارش خود کاربر هشدار جدی می‌گیره؛ سؤال عمومی دیابت به مدخل منتظر تأیید', function () {
  ['قندم افتاد موقع دویدن', 'وسط تمرین قندم افت کرد', 'افت قند دارم چیکار کنم', 'قندم خیلی پایینه', 'هیپو شدم'].forEach(function (q) {
    assert.strictEqual(E.ask(idx, q, {}).kind, 'urgent', q);
  });
  var r = E.ask(idx, 'دیابت دارم بدوم؟', {});
  assert.strictEqual(r.kind, 'answer'); assert.strictEqual(r.id, 'diabetes');
});

test('نشانه‌های خطر کمر: بی‌اختیاری همراه کمردرد هشدار جدی؛ نشت ادرار بعد زایمان نه', function () {
  ['کمرم درد میکنه و کنترل ادرارم رو از دست دادم', 'کمردرد دارم و بی اختیاری ادرار پیدا کردم', 'کمرم درد میکنه ادرارم نمیاد', 'بی اختیاری مدفوع دارم', 'دیسک کمرم و نمیتونم ادرار کنم'].forEach(function (q) {
    assert.strictEqual(E.ask(idx, q, {}).kind, 'urgent', q);
  });
  ['موقع دویدن نشت ادرار دارم', 'بعد زایمان بی اختیاری ادرار دارم'].forEach(function (q) {
    var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'postpartum-running', q);
  });
  assert.strictEqual(E.ask(idx, 'کمرم درد میکنه', {}).kind, 'intake');
});

test('سرماخوردگی و بیماری: به مدخل منتظر تأیید، نه پاسخ نامربوط یا «خارج از تخصص»', function () {
  ['سرما خوردم بدوم؟', 'سرماخوردگی دارم میتونم تمرین کنم', 'تب دارم بدوم', 'گلودرد دارم برم دویدن', 'آنفولانزا دارم', 'مریض بودم یک هفته تمرین نکردم'].forEach(function (q) {
    var r = E.ask(idx, q, {}); assert.strictEqual(r.kind, 'answer', q); assert.strictEqual(r.id, 'illness-cold', q);
  });
  assert.strictEqual(E.ask(idx, 'حالم خوب نیست', {}).id, 'mood-low');
  assert.strictEqual(E.ask(idx, 'بیماری قلبی دارم بدوم', {}).id, 'walk-safe');
});

test('سنین بالا: سؤال‌های سن به مدخل منتظر تأیید؛ پیاده‌روی با سن بالا همون مدخل ایمنی', function () {
  ['۶۰ سالمه بدوم', 'سنم بالاست دویدن برام خطر داره', 'دونده های مسن', 'چرا برنامه من برای سن ۵۰ کندتر پیش میره'].forEach(function (q) {
    var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'masters', q); assert.strictEqual(r.kind, 'answer', q);
  });
  assert.strictEqual(E.ask(idx, 'سنم بالاست پیاده روی کنم', { walk: true }).id, 'walk-safe');
});

test('سؤال‌های بی‌پاسخ قبلی به پاسخ‌های تأییدشده‌ی موجود می‌رسن', function () {
  [['دویدن و افسردگی', 'mood-low'], ['دویدن و اضطراب', 'mood-stress'], ['دویدن پشت سر هم دو روز', 'rest-days'], ['چاق شدم با اینکه میدوم', 'weight-stuck'], ['دستکش و کلاه زمستون', 'cold'], ['دویدن هر روز ضرر داره', 'rest-days'], ['افت عملکرد', 'overtraining']].forEach(function (c) {
    var r = E.ask(idx, c[0], {}); assert.strictEqual(r.kind, 'answer', c[0]); assert.strictEqual(r.id, c[1], c[0]);
  });
});

test('مکمل‌ها: به مدخل منتظر تأیید؛ کافئین، آهن و پروتئین همون مدخل‌های خودشون', function () {
  ['کراتین بخورم', 'بتا آلانین', 'ویتامین دی', 'مکمل بخورم'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'supplements', q); assert.strictEqual(r.kind, 'answer', q); });
  [['کافئین', 'caffeine'], ['قرص آهن بخورم', 'iron'], ['پروتئین وی', 'protein']].forEach(function (c) { assert.strictEqual(E.ask(idx, c[0], {}).id, c[1], c[0]); });
});

test('تنفس: به مدخل منتظر تأیید؛ تنگی نفس همچنان هشدار جدی', function () {
  ['از دهن نفس بکشم یا بینی', 'نفس کشیدن موقع دویدن'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'breathing', q); assert.strictEqual(r.kind, 'answer', q); });
  ['تنگی نفس دارم', 'نفسم بالا نمیاد'].forEach(function (q) { assert.strictEqual(E.ask(idx, q, {}).kind, 'urgent', q); });
});

test('زمان دویدن: به مدخل منتظر تأیید؛ شکم پر به غذای قبل تمرین؛ کم‌خوابی همون مدخل خواب', function () {
  ['صبح بدوم یا عصر', 'قبل از خواب بدوم'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'time-of-day', q); assert.strictEqual(r.kind, 'answer', q); });
  assert.strictEqual(E.ask(idx, 'با شکم پر بدوم', {}).id, 'food-before');
  assert.strictEqual(E.ask(idx, 'دیشب ۵ ساعت خوابیدم امروز بدوم؟', {}).id, 'sleep');
});

test('سطح دویدن و تردمیل: به مدخل منتظر تأیید؛ «سطحم» همون سطح برنامه', function () {
  ['دویدن روی تردمیل با بیرون فرقی داره', 'شیب تردمیل چند بذارم', 'دویدن روی آسفالت بده', 'روی چمن بدوم'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'surfaces', q); assert.strictEqual(r.kind, 'answer', q); });
  assert.strictEqual(E.ask(idx, 'سطحم چرا ۳ شده', {}).id, 'my-level');
});

test('سیگار و الکل: به مدخل‌های منتظر تأیید', function () {
  [['سیگار میکشم بدوم', 'smoking'], ['قلیان میکشم بدوم', 'smoking'], ['الکل و دویدن', 'alcohol'], ['الکل بعد تمرین', 'alcohol']].forEach(function (c) { var r = E.ask(idx, c[0], {}); assert.strictEqual(r.id, c[1], c[0]); assert.strictEqual(r.kind, 'answer', c[0]); });
});

test('رمضان: سؤال‌های روزه به مدخل منتظر تأیید؛ ناشتا دویدن همون مدخل خودش', function () {
  ['روزه بدوم', 'دویدن در ماه رمضان', 'بعد از افطار بدوم'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'ramadan', q); assert.strictEqual(r.kind, 'answer', q); });
  assert.strictEqual(E.ask(idx, 'صبح ناشتا بدوم', {}).id, 'fasted-run');
});

test('ایمنی خیابان: شب و هندزفری به مدخل منتظر تأیید', function () {
  ['شب بدوم امنه', 'دویدن با هندزفری خطر داره', 'لباس شبرنگ'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'street-safety', q); assert.strictEqual(r.kind, 'answer', q); });
});

test('موسیقی: به مدخل منتظر تأیید؛ هندزفری همچنان ایمنی خیابان', function () {
  ['موسیقی موقع دویدن انگیزه میده', 'موسیقی گوش بدم موقع دویدن', 'آهنگ برای دویدن'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'music', q); assert.strictEqual(r.kind, 'answer', q); });
  assert.strictEqual(E.ask(idx, 'دویدن با هندزفری خطر داره', {}).id, 'street-safety');
});

test('شکل پا و تجهیزات: به مدخل منتظر تأیید؛ درد جلوی زانو و کفش همون مدخل‌های خودشون', function () {
  ['پای صاف دارم بدوم', 'کفی طبی', 'کینزیو تیپ', 'ناخن پام سیاه شده'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'foot-gear', q); assert.strictEqual(r.kind, 'answer', q); });
  assert.strictEqual(E.ask(idx, 'درد جلوی زانو', {}).id, 'knee-front');
  assert.strictEqual(E.ask(idx, 'چه کفشی بخرم', {}).id, 'shoes');
});

test('گوارش دونده: به مدخل منتظر تأیید (به‌جز سؤال‌های «درد»)؛ گرفتگی عضله و پهلودرد همون مدخل‌های خودشون', function () {
  ['اسهال دونده', 'تهوع بعد دویدن', 'قبل دویدن دستشویی برم'].forEach(function (q) { var r = E.ask(idx, q, {}); assert.strictEqual(r.id, 'runner-gi', q); assert.strictEqual(r.kind, 'answer', q); });
  // «درد» یا «گرفتگی» مسیر محتاطانه‌ی درد رو می‌گیره و مدخل منتظر تأیید جاش رو نمی‌گیره (رفتار ایمنی موتور)
  ['دل درد موقع دویدن', 'گرفتگی معده'].forEach(function (q) { assert.notStrictEqual(E.ask(idx, q, {}).kind, 'pending', q); });
  assert.strictEqual(E.ask(idx, 'حین دویدن عضله ام گرفت', {}).id, 'cramp');
  assert.strictEqual(E.ask(idx, 'حین دویدن پهلوم درد میگیره', {}).id, 'side-stitch');
});

test('v238: هشدار جدی برای خون در مدفوع، تپش قلب و بند اومدن نفس؛ کمردرد شخصی به معاینه؛ دیسک گردن به پاسخ کمردرد نمی‌ره', function () {
  ['بعد دویدن خون در مدفوعم دیدم', 'مدفوعم سیاه شده', 'مدفوعم یکم خونی بود', 'موقع دویدن تپش قلب میگیرم', 'ضربانم نامنظم میشه', 'موقع دویدن نفسم بند میاد', 'نفسم بند اومد'].forEach(function (q) {
    assert.strictEqual(E.ask(idx, q, {}).kind, 'urgent', q);
  });
  ['قلبم موقع دویدن تند میزنه طبیعیه', 'اسهال دونده', 'دل درد موقع دویدن'].forEach(function (q) { assert.notStrictEqual(E.ask(idx, q, {}).kind, 'urgent', q); });
  assert.strictEqual(E.ask(idx, 'دل درد موقع دویدن', {}).id, 'runner-gi');
  assert.strictEqual(E.ask(idx, 'کمرم درد میکنه', {}).kind, 'intake');
  assert.strictEqual(E.ask(idx, 'دویدن برای کمر بده', {}).id, 'low-back');
  ['دیسک گردن دارم بدوم', 'دیسک گردن'].forEach(function (q) { assert.notStrictEqual(E.ask(idx, q, {}).id, 'low-back', q); });
  assert.strictEqual(KB.entries.filter(function (e) { return e.status === 'pending'; }).length, 0);
});

test('آزمون مجموعه‌ی ۱۶ (پیاده‌رو): صفر نادرست، حداقل ۹۰٪ درست؛ سرگیجه و افت قند هشدار جدی', function () {
  var res = EVAL.run(16);
  assert.strictEqual(res.counts.wrong, 0, JSON.stringify(res.rows.filter(function (r) { return r.verdict === 'wrong'; })));
  assert.ok(res.counts.correct / res.n >= 0.9, res.counts.correct + '/' + res.n);
  ['سرم گیج رفت وسط پیاده روی', 'چشمام سیاهی رفت'].forEach(function (q) { assert.strictEqual(E.ask(idx, q, { walk: true }).kind, 'urgent', q); });
  // درد با جای مشخص: اول سؤال‌های معاینه، حتی وقتی مدخل پیاده‌روی با درد مفصل نزدیکه
  assert.strictEqual(E.ask(idx, 'زانوم موقع پیاده روی درد میکنه', { walk: true }).kind, 'intake');
  assert.strictEqual(E.ask(idx, 'پهلوم میگیره موقع دویدن', {}).id, 'side-stitch');
});

console.log(passed + ' تست دستیار گذشت');

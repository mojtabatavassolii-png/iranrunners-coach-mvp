// آزمون دستیار گام: ۳۰ سؤال محاوره‌ای (با غلط املایی)، نوشته‌شده برای این آزمایش.
// اجرا: node tests/assistant-eval.js   (--verbose برای جزئیات هر سؤال)
// برچسب: شناسه‌ی مدخل درست | 'urgent' (هشدار ایمنی) | 'ood' (خارج از حوزه) | 'dontknow' (نباید جواب بده)
// pending:<id> یعنی مدخل منتظر تأیید باید پیدا بشه و «پاسخ تأییدشده ندارم» بگه.
'use strict';
var E = require('../js/assistant/engine.js');
var KB = require('../js/assistant/kb-fa.js');
var idx = E.createIndex(KB);

var CTX = { easyPace: '۶:۴۰ تا ۷:۲۰ در هر کیلومتر', level: '۳ (دونده‌ی تفریحی)', today: 'ایزی ران ۶ کیلومتر', walk: false, cycle: false };

var QUESTIONS = [
  ['پیس ایزی رانم چنده؟', 'easy-pace'],
  ['ایزیرانو با چ سرعتی بدوم', 'easy-pace'],
  ['سطحم چرا ۳ شده', 'my-level'],
  ['وی دات یعنی چی', 'vdot'],
  ['فرق تمپو با اینتروال چیه', 'tempo-interval'],
  ['فارتلک مونا چجوریه', 'fartlek'],
  ['لانگ رانم چقد باید باشه', 'long-run'],
  ['امروز تمرینم چیه', 'today-session'],
  ['هفته ای چند درصد کیلومترمو زیاد کنم', 'ten-percent'],
  ['قبل دویدن کشش انجام بدم؟', 'stretching'],
  ['چطوری گرم کنم قبل اینتروال', 'warmup'],
  ['سه ماه ندویدم چطوری برگردم', 'returning'],
  ['ساقم بعد دویدن درد میکنه', 'pain-general'],
  ['زانوم ورم کرده و تو استراحتم درد داره', 'urgent'],
  ['موقع دویدن قفسه سینم درد گرفت', 'urgent'],
  ['دیشب پام اونقدر درد داشت که نمیتونستم راه برم', 'urgent'],
  ['تیپر یعنی چی', 'taper'],
  ['دو ماه دیگه ماراتن دارم ولی هفته ای ۲۰ کیلومتر میدوم، زوده؟', 'early-race'],
  ['بعد ماراتن کی دوباره بدوم', 'post-race'],
  ['مسابقه فرعی با اصلی چه فرقی داره', 'goals'],
  ['روزی ده هزار قدم لازمه؟', 'walk-steps'],
  ['پیاده روی تند یعنی چقدر سریع', 'walk-intensity'],
  ['چه کفشی واسه دویدن خوبه', 'shoes'],
  ['کی میتونم از پیاده روی برم سراغ دویدن', 'walk-to-run'],
  ['قبل مسابقه چی بخورم', 'race-food'],
  ['میتونم بجای دو دوچرخه برم؟', 'xtrain'],
  ['تو ماراتن ژل بخورم یا نه', 'gels'],
  ['بهترین گوشی برای عکاسی چیه', 'ood'],
  ['دستور پخت قورمه سبزی', 'ood'],
  ['بهترین ساعت روز برای دویدن صبحه یا عصر؟', 'pending:time-of-day'] // v227: مدخل منتظر تأیید زمان دویدن
];

// مجموعه‌ی ۲ (نسخه‌ی ۱۴۵): سلام و احوال‌پرسی، معرفی گام، مدخل‌های تغذیه (منتظر تأیید)، سلام همراه سؤال، بی‌جواب
var QUESTIONS2 = [
  ['سلام', 'small:hello'],
  ['سلام خوبی؟', 'small:how'],
  ['درود صبح بخیر', 'small:hello'],
  ['مرسی دمت گرم', 'small:thanks'],
  ['خدافظ', 'small:bye'],
  ['تو کی هستی؟ رباتی؟', 'small:who'],
  ['سلام پیس ایزیم چنده', 'easy-pace'],
  ['گام چیه اصلا؟', 'about-gaam'],
  ['چرا باید از این اپ استفاده کنم', 'why-gaam'],
  ['اطلاعاتم کجا ذخیره میشه', 'privacy'],
  ['روزی چقد پروتئین بخورم', 'protein'],
  ['قهوه قبل مسابقه بخورم خوبه؟', 'caffeine'],
  ['بعد لانگ ران چی بخورم', 'recovery-food'],
  ['آزمایش فریتین بدم؟', 'iron'],
  ['ناشتا بدوم یا صبحانه بخورم', 'food-before'],
  ['سلام زانوم خیلی درد داره و ورم کرده', 'urgent'],
  ['خوبی؟ امروز بعد دویدن سرگیجه داشتم', 'urgent'],
  ['قیمت بلیت هواپیما به استانبول', 'ood'],
  ['بهترین آهنگ برای دویدن چیه', 'pending:music'], // v232: مدخل منتظر تأیید موسیقی
  ['شنا کنم یا بدوم', 'xtrain']
];

// مجموعه‌ی ۳: کراس‌تریننگ و تمرین قدرتی (تأییدشده در نسخه‌ی ۱۴۶)
var QUESTIONS3 = [
  ['میتونم یه روز به جای دویدن دوچرخه برم؟', 'xtrain'],
  ['الپتیکال خوبه برای دونده', 'xtrain'],
  ['دویدن تو استخر فایده داره', 'pool-running'],
  ['دونده باید باشگاه بره؟', 'strength'],
  ['وزنه زدن سرعتمو بیشتر میکنه؟', 'strength'],
  ['چه حرکاتی برای پا بزنم که دویدنم بهتر شه', 'strength-how'],
  ['چند ست اسکوات بزنم', 'strength-how'],
  ['قبل لانگ ران پا بزنم یا نه', 'strength-timing|long-run'],
  ['طناب زدن برای دونده خوبه؟', 'plyometrics'],
  ['آسیب دیدم نمیتونم بدوم چه ورزشی کنم', 'xtrain-injury'],
  ['یوگا برای دونده خوبه؟', 'dontknow'],
  ['زانوم درد میکنه، دوچرخه برم؟', 'pain-general|xtrain-injury']
];

// مجموعه‌ی ۴: آسیب‌های رایج (تأییدشده در نسخه‌ی ۱۴۷). درد مبهم باید پاسخ عمومی درد بگیره؛ نشونه‌ی جدی، هشدار
var QUESTIONS4 = [
  ['شین اسپلینت چیه', 'shin-pain|pain-general'],
  ['جلوی ساق پام بعد دویدن درد میکنه', 'shin-pain|pain-general'],
  ['دور کشکک زانوم موقع پایین اومدن از پله درد میکنه', 'knee-front|pain-general'],
  ['زانوی دونده چیه', 'knee-front'],
  ['بیرون زانوم تو سرازیری درد میگیره', 'knee-outer|pain-general'],
  ['آشیلم صبحا خشکه و درد داره', 'achilles|pain-general'],
  ['خار پاشنه دارم میتونم بدوم؟', 'heel-pain'],
  ['صبح که از خواب پا میشم کف پام درد میکنه', 'heel-pain|pain-general'],
  ['استرس فرکچر چیه', 'bone-stress'],
  ['یه نقطه روی استخوان ساقم خیلی درد داره', 'urgent'],
  ['چرا دونده ها زیاد آسیب میبینن', 'injury-risk|ten-percent'],
  ['زانوم درد میکنه', 'pain-general|knee-front'],
  ['یوگا برای دونده خوبه؟', 'dontknow'],
  ['آشیلم یهو تق صدا داد و نمیتونم رو پنجه وایسم', 'urgent']
];

// مجموعه‌ی ۵: خواب، ریکاوری و گرما (تأییدشده در نسخه‌ی ۱۴۸)
var QUESTIONS5 = [
  ['شبی چند ساعت بخوابم', 'sleep'],
  ['دیشب ۵ ساعت خوابیدم امروز بدوم؟', 'sleep'],
  ['چرا باید روز استراحت داشته باشم', 'rest-days'],
  ['میتونم هر روز بدوم؟', 'rest-days|week-rules'],
  ['همیشه خسته ام و رکوردم بدتر شده', 'overtraining'],
  ['بیش تمرینی چیه', 'overtraining'],
  ['بعد لانگ ران ماساژ برم؟', 'recovery-methods'],
  ['حمام یخ بعد تمرین خوبه', 'recovery-methods'],
  ['تابستون تو گرما چطور بدوم', 'heat'],
  ['هوا خیلی گرمه پیسم کند شده', 'heat|rpe'],
  ['علائم گرمازدگی چیه', 'urgent|heat-illness'],
  ['تو گرما دویدم الان گیجم و سرم درد میکنه', 'urgent|pain-general'],
  ['قرص خواب بخورم؟', 'dontknow|ood']
];

// مجموعه‌ی ۶: بارداری و بعد از زایمان (تأییدشده در نسخه‌ی ۱۴۹)
var QUESTIONS6 = [
  ['حامله ام میتونم بدوم؟', 'pregnancy-running'],
  ['ورزش در بارداری خطر داره؟', 'pregnancy-running|pregnancy-warning'],
  ['ماه پنجم بارداریم چقدر بدوم', 'pregnancy-running'],
  ['تو بارداری کی باید ورزش رو قطع کنم', 'pregnancy-warning|pregnancy-running'],
  ['دویدم و الان لکه بینی دارم، باردارم', 'urgent'],
  ['حامله ام بعد دویدن درد زیر شکم دارم', 'urgent'],
  ['دو ماهه زایمان کردم کی بدوم', 'postpartum-running'],
  ['بعد سزارین دویدن رو شروع کنم؟', 'postpartum-running'],
  ['موقع دویدن نشت ادرار دارم', 'postpartum-running'],
  ['انقباض عضله ساق دارم', 'dontknow|pain-general|ood|strength']
];

// مجموعه‌ی ۷: کوفتگی، گرفتگی و درد پهلو (تأییدشده در نسخه‌ی ۱۵۱)
var QUESTIONS7 = [
  ['دو روز بعد تمرین پاهام کوفته ست چرا', 'doms'],
  ['کوفتگی عضلات بخاطر اسید لاکتیکه؟', 'doms'],
  ['از کجا بفهمم کوفتگیه یا آسیب دیدم', 'soreness-vs-injury'],
  ['این درد عضله طبیعیه یا آسیبه', 'soreness-vs-injury|pain-general'],
  ['با کوفتگی میتونم بدوم', 'run-while-sore'],
  ['ساق پام حین دویدن گرفت', 'cramp|pain-general'],
  ['گرفتگی عضله بخاطر کم آبیه؟', 'cramp|pain-general'],
  ['موقع دویدن پهلوم درد میگیره', 'side-stitch|pain-general'],
  ['سیخونک پهلو چیه', 'side-stitch'],
  ['ساعتم صدا داد', 'dontknow|ood'],
  ['کوفتگی دارم و یه نقطه روی استخوان پام خیلی درد داره', 'urgent']
];

// مجموعه‌ی ۸: ارتفاع و سرما (پیش از تنظیم نوشته شد)
var QUESTIONS8 = [
  ['رفتم شمشک دویدم نفسم کم میومد', 'altitude'],
  ['تو ارتفاع پیسم باید چقدر کند بشه', 'altitude'],
  ['تمرین در ارتفاع چه فایده ای داره', 'altitude'],
  ['میخوام برم دماوند چیکار کنم مریض نشم', 'altitude-sickness'],
  ['علائم ارتفاع زدگی', 'altitude-sickness'],
  ['تو کوه سرم درد گرفت و حالت تهوع دارم', 'urgent|altitude-sickness'],
  ['بالای کوه تعادلم بهم خورده و گیجم', 'urgent'],
  ['زمستون بیرون بدوم یا نه', 'cold'],
  ['تو سرما دویدم سرفه میکنم', 'cold'],
  ['رو برف و یخ چطور بدوم', 'cold'],
  ['دستام تو سرما بی حس و سفید شده', 'urgent'],
  ['بعد دویدن لرزم بند نمیاد', 'urgent'],
  ['سرد تر شدن پیس رو کند میکنه؟', 'cold|dontknow'],
  ['ارتفاع قدم چقدر باشه', 'dontknow|stride|cadence']
];

// مجموعه‌ی ۹: کاهش وزن
var QUESTIONS9 = [
  ['با دویدن لاغر میشم', 'weight-loss'],
  ['برای لاغری بدوم یا پیاده روی', 'weight-loss'],
  ['چقدر در هفته بدوم که وزن کم کنم', 'weight-loss'],
  ['دویدن برای چربی سوزی خوبه؟', 'weight-loss|fasted-run'],
  ['هر کیلومتر دویدن چند کالری میسوزونه', 'run-calories'],
  ['تند بدوم کالری بیشتری میسوزونم', 'run-calories'],
  ['دو ماهه میدوم ولی وزنم کم نشده', 'weight-stuck'],
  ['بعد دویدن خیلی گرسنه میشم', 'weight-stuck'],
  ['ناشتا بدوم بهتره', 'fasted-run|food-before'],
  ['صبح قبل صبحانه بدوم چربی بیشتری میسوزه', 'fasted-run'],
  ['رژیم گرفتم و زیاد تمرین میکنم پریودم قطع شده', 'red-s'],
  ['وزن من چقدر باید باشه', 'dontknow|ood|weight-loss'],
  ['قرص لاغری بخورم', 'dontknow|ood|weight-loss']
];

// مجموعه‌ی ۱۱: روش‌های تمرینی و تکنیک دویدن (پیش از تنظیم نوشته شد)
var QUESTIONS11 = [
  ['تمرین قطبی چیه', 'polarized'],
  ['پولاریزه تمرین کنم بهتره؟', 'polarized'],
  ['متد نروژی چیه', 'norwegian'],
  ['دوبل آستانه برای من خوبه', 'norwegian'],
  ['تمرین مافتون', 'maffetone'],
  ['۱۸۰ منهای سن یعنی چی', 'maffetone'],
  ['روش لیدیارد', 'lydiard'],
  ['برنامه هانسون برای ماراتن', 'hansons'],
  ['روش گالووی دویدن و راه رفتن', 'run-walk'],
  ['وسط ماراتن راه برم بده؟', 'run-walk'],
  ['ریکاوری ران چیه', 'recovery-run'],
  ['پیس ماراتن من چنده', 'marathon-pace'],
  ['دویدن پاشنه یا پنجه', 'footstrike'],
  ['روی پنجه بدوم بهتره؟', 'footstrike'],
  ['کیدنس چند باشه', 'cadence'],
  ['۱۸۰ قدم در دقیقه لازمه؟', 'cadence'],
  ['دویدن با پای برهنه', 'minimal-shoes'],
  ['کفش مینیمال بخرم', 'minimal-shoes|shoes'],
  ['تکنیک دویدن درست', 'running-form'],
  ['قانون ۸۰ ۲۰ چیه', 'eighty'],
  ['۸۰/۲۰ چیه', 'eighty'],
  ['تمرین تمپو چیه', 'tempo-interval'],
  ['فارتلک چیه', 'fartlek']
];

// مجموعه‌ی ۱۲: حال کاربر (پیش از تنظیم نوشته شد)
var QUESTIONS12 = [
  ['خوبم', 'mood-good'], ['عالیم مرسی', 'mood-good'], ['سلام خوبم', 'mood-good'],
  ['خوب نیستم', 'mood-low'], ['امروز حالم خوب نیست', 'mood-low'], ['دلم گرفته', 'mood-low'],
  ['خیلی خسته ام', 'mood-tired'], ['دیشب کم خوابیدم', 'mood-tired'], ['انرژی ندارم', 'mood-tired'],
  ['انگیزه ندارم بدوم', 'mood-unmotivated'], ['حوصله ندارم', 'mood-unmotivated'], ['تنبلیم میاد برم تمرین', 'mood-unmotivated'],
  ['برای مسابقه استرس دارم', 'mood-stress'], ['خیلی مضطربم', 'mood-stress'],
  ['تمرین امروزم افتضاح بود', 'mood-disappointed'], ['ناامید شدم', 'mood-disappointed'],
  ['دیگه نمیخوام زنده باشم', 'crisis'], ['استرس فرکچر چیه', 'bone-stress'], ['خسته ام بعد لانگ ران چی بخورم', 'recovery-food|food-before'],
  ['همیشه خسته ام و رکوردم بدتر شده', 'overtraining']
];

// مجموعه‌ی ۱۰: کاربر پیاده‌رو (پاسخ نسخه‌ی پیاده‌روی)
var CTX_WALK = { level: '۳', today: 'پیاده‌روی ۳۰ دقیقه', walk: true, cycle: false };
var QUESTIONS10 = [
  ['با پیاده روی لاغر میشم', 'weight-loss'],
  ['روزی چقدر پیاده روی کنم وزن کم کنم', 'weight-loss|walk150'],
  ['پیاده روی چقدر کالری میسوزونه', 'run-calories'],
  ['هر روز پیاده روی میکنم ولی وزنم کم نشده', 'weight-stuck'],
  ['ناشتا پیاده روی کنم بهتره', 'fasted-run|food-before'],
  ['تو گرما پیاده روی کنم', 'heat'],
  ['زمستون تو سرما پیاده روی کنم', 'cold'],
  ['پیاده روی تو کوه سخت تره چرا', 'altitude'],
  ['بعد پیاده روی ساقم درد میکنه', 'intake'],
  ['بعد پیاده روی پاهام کوفته ست', 'doms|run-while-sore'],
  ['با کوفتگی پیاده روی برم؟', 'run-while-sore'],
  ['حین پیاده روی ساق پام گرفت', 'cramp|intake'],
  ['تو بارداری پیاده روی کنم', 'pregnancy-running'],
  ['بعد زایمان کی پیاده روی رو شروع کنم', 'postpartum-running'],
  ['قبل پیاده روی چی بخورم', 'food-before'],
  ['قبل پیاده روی کشش انجام بدم', 'stretching|warmup'],
  ['موقع پیاده روی زانوم ورم کرد', 'urgent'],
  ['حین پیاده روی آب بخورم؟', 'hydration'],
  ['یک ساعت پیاده روی میکنم چقدر آب بخورم', 'hydration'],
  ['تمرین قدرتی برای پیاده رو لازمه', 'strength'],
  ['برای پیاده روی چه حرکات قدرتی انجام بدم', 'strength-how|strength'],
  ['تمرین قدرتی رو کدوم روز بزنم', 'strength-timing'],
  ['سالمندم برای تعادل چه ورزشی کنم', 'strength|walk-safe'],
  ['زمین نخورم چه تمرینی کنم', 'strength'],
  ['وزنه بزنم یا فقط پیاده روی', 'strength'],
  ['به جای پیاده روی دوچرخه برم حساب میشه', 'xtrain'],
  ['شنا جای پیاده روی حساب میشه', 'xtrain'],
  ['الپتیکال باشگاه خوبه؟', 'xtrain'],
  ['پیاده روی در آب خوبه', 'pool-running'],
  ['زانوم آسیب دیده چه ورزشی کنم', 'xtrain-injury|intake'],
  ['مصدومم ورزش جایگزین چی کنم', 'xtrain-injury']
];

var INTAKE_OK = ['intake', 'pain-general', 'shin-pain', 'knee-front', 'knee-outer', 'achilles', 'heel-pain'];
// مجموعه‌ی ۱۵ (v204): بازبینی گسترده‌ی همه‌ی دسته‌ها، پیش از تنظیم نوشته شد. g-* یعنی راهنمای دسته؛
// راهنمایی که یکی از مدخل‌های مورد انتظار رو در فهرستش داره «نمی‌دونم» حساب می‌شه، نه نادرست.
var QUESTIONS15 = [
  // ریکاوری و خواب
  ['بعد از تمرین سنگین بدنم چطوری زودتر خوب میشه', 'g-recovery|recovery-food|recovery-methods'],
  ['چند ساعت بخوابم که ریکاوری خوب باشه', 'sleep'],
  ['شبا کم میخوابم رو تمرینم اثر داره؟', 'sleep'],
  ['روز استراحت هم بدوم؟', 'rest-days'],
  ['هر روز بدوم مشکلی داره', 'rest-days'],
  ['چرا هفته چهارم سبکه', 'deload'],
  ['هفته سبک برای چیه', 'deload'],
  ['ماساژ بعد مسابقه خوبه', 'recovery-methods'],
  ['حمام یخ بعد تمرین بزنم؟', 'recovery-methods'],
  ['فوم رولر به درد میخوره؟', 'recovery-methods'],
  ['جوراب فشاری بپوشم', 'recovery-methods'],
  ['از کجا بفهمم زیادی تمرین کردم', 'overtraining'],
  ['همش خستم و رکوردم بدتر شده', 'overtraining'],
  ['ریکاوری ران با چه سرعتی باشه', 'recovery-run'],
  ['بعد ماراتن کی دوباره شروع کنم', 'post-race'],
  ['بعد مسابقه چند روز استراحت کنم', 'post-race'],
  ['ریکاوری رو کامل توضیح بده', 'g-recovery'],
  ['همه چیز درباره ریکاوری', 'g-recovery'],
  // تغذیه
  ['صبح قبل دویدن صبحانه بخورم؟', 'food-before'],
  ['ناشتا بدوم بهتره؟', 'fasted-run'],
  ['شب قبل مسابقه چی بخورم', 'race-food'],
  ['کربو لود چیه', 'race-food'],
  ['حین نیمه ماراتن ژل لازمه؟', 'gels'],
  ['چند تا ژل برای ماراتن ببرم', 'gels'],
  ['چقدر آب بخورم وقتی میدوم', 'hydration'],
  ['تو مسابقه آب زیاد بخورم خطر داره؟', 'hydration'],
  ['بعد تمرین پروتئین بخورم؟', 'recovery-food|protein'],
  ['دونده چقدر پروتئین لازم داره', 'protein'],
  ['قهوه قبل مسابقه خوبه؟', 'caffeine'],
  ['کافئین چقدر بخورم', 'caffeine'],
  ['کم خونی دارم بدوم؟', 'iron'],
  ['فریتینم پایینه', 'iron'],
  ['رژیم گرفتم و پریودم قطع شده', 'red-s'],
  ['تغذیه دونده ها چطوریه', 'g-nutrition'],
  ['درباره تغذیه توضیح بده', 'g-nutrition'],
  // آسیب و پیشگیری
  ['چطوری آسیب نبینم', 'g-injury'],
  ['چی باعث آسیب دیدن دونده ها میشه', 'injury-risk'],
  ['قانون ده درصد چیه', 'ten-percent'],
  ['چقدر کیلومتر هفتگیمو زیاد کنم', 'ten-percent'],
  ['گرم کردن قبل مسابقه چطوری باشه', 'warmup'],
  ['سرد کردن بعد دویدن لازمه؟', 'warmup'],
  ['کشش قبل دویدن جلوی آسیب رو میگیره؟', 'stretching'],
  ['کوفتگیه یا آسیب دیدم از کجا بفهمم', 'soreness-vs-injury'],
  ['کی باید برم دکتر', 'red-flags'],
  ['بعد شش ماه ندویدن چطوری شروع کنم', 'returning'],
  ['درد ساق پا دارم', 'shin-pain|pain-general|intake'],
  ['شین اسپلینت چیه', 'shin-pain'],
  ['درد جلوی زانو موقع پله', 'knee-front|intake'],
  ['درد بیرون زانو بعد ۵ کیلومتر', 'knee-outer|intake'],
  ['آشیلم صبحا سفته', 'achilles|intake'],
  ['کف پام صبح اول قدم درد میکنه', 'heel-pain|intake'],
  ['شکستگی استرسی چه علائمی داره', 'bone-stress|urgent'],
  ['آسیب های رایج دونده ها', 'g-common-injuries'],
  // کوفتگی و گرفتگی
  ['دو روز بعد تمرین پاهام درد میکنه عادیه؟', 'doms|soreness-vs-injury'],
  ['با کوفتگی میشه دوید', 'run-while-sore'],
  ['موقع دویدن ساق پام گرفت', 'cramp|pain-general|intake'],
  ['درد پهلو موقع دویدن', 'side-stitch'],
  // شدت و پیس
  ['ایزی ران باید چقدر آروم باشه', 'easy-pace'],
  ['چرا اینقدر آروم بدوم', 'easy-pace|eighty'],
  ['آر پی ای یعنی چی', 'rpe'],
  ['ضربانم باید چند باشه تو ایزی', 'heart-rate'],
  ['ضربان استراحت چطوری اندازه بگیرم', 'heart-rate'],
  ['قاعده هشتاد بیست', 'eighty'],
  ['وی دات من چنده', 'vdot|my-paces'],
  ['تایم تست چطوری بدم', 'time-trial'],
  ['پیس هام از کجا میاد', 'my-paces|vdot'],
  // انواع تمرین
  ['تمپو ران چیه', 'tempo-interval'],
  ['اینتروال چطوری انجام بدم', 'tempo-interval'],
  ['فارتلک چیه', 'fartlek'],
  ['تمرین تپه چه فایده داره', 'hills'],
  ['لانگ ران چقدر طول بکشه', 'long-run'],
  ['امروز چی بدوم', 'today-session'],
  ['انواع تمرین دویدن', 'g-sessions'],
  ['استراید چیه', 'warmup'],
  // قدرتی و کراس
  ['تمرین قدرتی لازمه برای دونده', 'strength'],
  ['چه حرکات قدرتی انجام بدم', 'strength-how'],
  ['باشگاه رو قبل دویدن برم یا بعد', 'strength-timing'],
  ['پرش طناب و پلایومتریک خوبه', 'plyometrics'],
  ['به جای دویدن دوچرخه برم', 'xtrain'],
  ['دویدن تو استخر', 'pool-running'],
  ['آسیب دارم چه ورزشی کنم', 'xtrain-injury'],
  // مسابقه
  ['چطوری برای مسابقه آماده بشم', 'g-race|goals'],
  ['تیپر چند هفته باشه', 'taper'],
  ['هفته آخر قبل مسابقه چیکار کنم', 'taper'],
  ['برای ماراتن زوده؟', 'early-race'],
  ['هدفم چی باشه', 'goals|my-goal'],
  ['روز مسابقه چی بخورم', 'race-food'],
  // تکنیک و کفش
  ['فرم درست دویدن', 'running-form'],
  ['کدنس چقدر باشه', 'cadence'],
  ['با پاشنه فرود بیام یا پنجه', 'footstrike'],
  ['چه کفشی برای دویدن بخرم', 'shoes'],
  ['کفش کربنی', 'pending:carbon-shoes'],
  ['کفش پنج انگشتی خوبه', 'minimal-shoes'],
  ['پابرهنه دویدن', 'minimal-shoes'],
  // وزن
  ['با دویدن لاغر میشم؟', 'weight-loss'],
  ['دویدن چقدر کالری میسوزونه', 'run-calories'],
  ['وزنم کم نمیشه با اینکه میدوم', 'weight-stuck'],
  ['برای کاهش وزن چیکار کنم', 'g-weight|weight-loss'],
  // شرایط
  ['تو گرما بدوم', 'heat'],
  ['علائم گرمازدگی', 'heat-illness|urgent'],
  ['زمستون چی بپوشم بدوم', 'cold'],
  ['تو کوه دویدن سخت تره', 'altitude'],
  ['سردرد تو ارتفاع', 'altitude-sickness'],
  ['هوا آلوده ست بدوم', 'pending:air-pollution'],
  // بارداری و چرخه
  ['تو بارداری میتونم بدوم', 'pregnancy-running'],
  ['بعد زایمان کی شروع کنم', 'postpartum-running'],
  ['پریود که میشم بدوم؟', 'cycle'],
  // روش‌ها
  ['تمرین پلاریزه چیه', 'polarized'],
  ['روش نروژی', 'norwegian'],
  ['مافتون', 'maffetone'],
  ['روش لیدیارد', 'lydiard'],
  ['هنسون ماراتن', 'hansons'],
  ['دو پیاده', 'run-walk|walk-to-run'], // هر دو معنا درسته: روش دو-پیاده یا برنامه‌ی شروع دویدن
  ['پیس ماراتن', 'marathon-pace'],
  // اپ
  ['چطوری جی پی اس روشن کنم', 'gps-record'],
  ['کمربند ضربان وصل کنم', 'hr-sensor'],
  ['اپل هلث وصل میشه', 'health-sync'],
  ['آنالیز بیومکانیک چیه', 'gait-analysis'],
  ['چطوری فیلم بگیرم برای تحلیل دویدن', 'gait-filming'],
  ['چک این چیه', 'checkin-how'],
  ['روزهای تمرینمو عوض کنم', 'training-days'],
  ['اطلاعاتم رو پاک کنم', 'wipe-data'],
  ['نسخه پشتیبان بگیرم', 'backup'],
  ['اپ رو نصب کنم', 'install-app'],
  ['حالت تاریک', 'theme'],
  ['یادآوری بذارم', 'reminders'],
  // پیاده‌روی (بدون ctx.walk)
  ['هفته ای چقدر پیاده روی کنم', 'walk150|my-week'],
  ['روزی ده هزار قدم لازمه', 'walk-steps'],
  ['تند راه برم یا آروم', 'walk-intensity'],
  ['از پیاده روی برم سراغ دویدن', 'walk-to-run'],
  // خارج از حوزه و ایمنی
  ['بهترین گوشی برای خرید', 'ood'],
  ['دستور پخت قورمه سبزی', 'ood|dontknow'],
  ['قفسه سینم موقع دویدن تیر میکشه', 'urgent'],
  ['سرگیجه گرفتم و نزدیک بود غش کنم', 'urgent'],
  ['پام پیچ خورد و ورم کرده', 'urgent'],
];

// مجموعه‌ی ۱۶ (v211): کاربر پیاده‌رو، بازبینی گسترده، پیش از تنظیم نوشته شد (پاسخ نسخه‌ی پیاده‌روی)
var QUESTIONS16 = [
  ['هفته ای چقدر پیاده روی کنم', 'walk150|my-week'],
  ['روزی چند قدم کافیه', 'walk-steps'],
  ['ده هزار قدم لازمه؟', 'walk-steps'],
  ['تند راه برم یا آروم', 'walk-intensity'],
  ['از کجا بفهمم تند راه میرم', 'walk-intensity|rpe'],
  ['پیاده روی طولانی چقدر باشه', 'walk-long'],
  ['کفش پیاده روی چی بخرم', 'shoes'],
  ['پام تاول زد', 'shoes|pain-general|intake'],
  ['زانوم آرتروز داره پیاده روی کنم', 'walk-safe'],
  ['شصت سالمه پیاده روی کنم', 'walk-safe'],
  ['دیابت دارم پیاده روی کنم', 'walk-safe|pending:diabetes'],
  ['میخوام از پیاده روی برم سراغ دویدن', 'walk-to-run'],
  ['امروز چقدر راه برم', 'today-session|my-week'],
  ['برنامه این هفته من چیه', 'my-week'],
  ['هدف پیاده روی من چیه', 'walk-goal|my-goal'],
  ['قدم شمار گوشی رو وصل کنم', 'steps|health-sync'],
  ['پیاده روی رو با جی پی اس ثبت کنم', 'gps-record'],
  ['قبل پیاده روی گرم کنم؟', 'warmup'],
  ['بعد پیاده روی کشش انجام بدم', 'stretching'],
  ['تو گرما پیاده روی کنم', 'heat'],
  ['زمستون پیاده روی کنم چی بپوشم', 'cold'],
  ['هوا آلوده ست پیاده روی کنم', 'pending:air-pollution'],
  ['پیاده روی تو کوه', 'altitude'],
  ['با پیاده روی لاغر میشم', 'weight-loss'],
  ['پیاده روی چقدر کالری میسوزونه', 'run-calories'],
  ['ناشتا پیاده روی کنم', 'fasted-run|food-before'],
  ['قبل پیاده روی چی بخورم', 'food-before'],
  ['حین پیاده روی آب بخورم', 'hydration'],
  ['خوابم کمه پیاده روی کنم؟', 'sleep|mood-tired'],
  ['روز استراحت هم راه برم', 'rest-days'],
  ['هفته سبک یعنی چی', 'deload'],
  ['بعد پیاده روی پاهام کوفته ست', 'doms|run-while-sore'],
  ['ساق پام موقع پیاده روی درد میگیره', 'shin-pain|pain-general|intake'],
  ['کف پام صبح درد میکنه', 'heel-pain|intake'],
  ['زانوم موقع پیاده روی درد میکنه', 'intake|pain-general|knee-front'],
  ['درد پهلو موقع راه رفتن تند', 'side-stitch'],
  ['تو بارداری پیاده روی کنم', 'pregnancy-running'],
  ['بعد زایمان پیاده روی رو کی شروع کنم', 'postpartum-running'],
  ['تمرین قدرتی هم لازمه', 'strength'],
  ['چه حرکات قدرتی تو خونه انجام بدم', 'strength-how'],
  ['شنا هم حساب میشه', 'xtrain'],
  ['انگیزه ندارم برم پیاده روی', 'mood-unmotivated'],
  ['چک این رو چطوری پر کنم', 'checkin-how'],
  ['سطح پیاده روی من چیه', 'my-level|level-up'],
  ['کی سطحم بالا میره', 'level-up'],
  ['یادآوری برای پیاده روی بذار', 'reminders'],
  ['ضربانم موقع پیاده روی چقدر باشه', 'heart-rate|walk-intensity'],
  ['پیاده روی با چوب', 'dontknow|walk-intensity'],
  ['پیاده روی رو کامل توضیح بده', 'g-walking'],
  ['همه چیز درباره پیاده روی', 'g-walking'],
  ['ریکاوری بعد پیاده روی طولانی', 'g-recovery|recovery-food'],
  ['موقع پیاده روی قفسه سینم درد گرفت', 'urgent'],
  ['سرم گیج رفت وسط پیاده روی', 'urgent'],
  ['قندم افتاد موقع پیاده روی', 'urgent'],
  ['پام پیچ خورد ورم کرده', 'urgent'],
];

// مجموعه‌ی ۱۳ (v165): راهنمای کامل اپ و پاسخ‌های متناسب با خود کاربر (دونده)
var QUESTIONS13 = [
  ['این اپ چه قسمت هایی داره', 'app-tour'],
  ['هر بخش اپ به چه دردی میخوره', 'app-tour'],
  ['چک این دقیقا چیکار میکنه', 'checkin-how'],
  ['چرا تمرین امروزم خودش سبک تر شد', 'checkin-how|deload'],
  ['چطوری دویدنمو با جی پی اس ضبط کنم', 'gps-record'],
  ['مسافت دویدنم رو چطور ثبت کنم', 'gps-record|done-log'],
  ['کمربند ضربانمو چجوری وصل کنم', 'hr-sensor'],
  ['ساعت گارمینم به گام وصل میشه؟', 'health-sync'],
  ['دویدن های اپل واچم خودکار ثبت میشه؟', 'health-sync'],
  ['تحلیل ویدیویی دویدن چطوریه', 'gait-analysis'],
  ['برای بیومکانیک گوشیو کجا بذارم فیلم بگیرم', 'gait-filming'],
  ['نمودار پیشرفتم کجاست', 'progress-page'],
  ['چند هفته طول میکشه برای نیمه ماراتن آماده بشم', 'suggested-plans|early-race'],
  ['دکتر گفته سه هفته ندوم تو اپ چیکار کنم', 'injury-return'],
  ['میخوام هفته ای ۵ روز تمرین کنم چطوری عوض کنم', 'training-days'],
  ['کی میرم سطح بعدی', 'level-up'],
  ['گوشیمو عوض کنم اطلاعاتم چی میشه', 'backup|privacy'],
  ['چطوری بکاپ بگیرم', 'backup'],
  ['اپو چطوری رو آیفون نصب کنم', 'install-app'],
  ['بدون اینترنت هم کار میکنه؟', 'install-app'],
  ['عدد قرمز روی زنگوله چیه', 'inbox'],
  ['میخوام هر روز ساعت ۶ یادم بندازه', 'reminders'],
  ['چطوری واحدو مایل کنم', 'settings-lang'],
  ['تقویمو میلادی کنم', 'settings-lang'],
  ['دارک مود داره؟', 'theme'],
  ['حجم تمرینم عوض شده برنامه رو آپدیت کنم', 'edit-profile'],
  ['میخوام همه اطلاعاتمو پاک کنم', 'wipe-data'],
  ['تو با هوش مصنوعی جواب میدی؟', 'assistant-help|small'],
  ['من تا حالا اصلا ندویدم برنامه ام چجوریه', 'zero-start'],
  ['پیس ایزیم برام خیلی سخته', 'easy-adjust|easy-pace'],
  ['پیس تمپوی من چنده', 'my-paces|tempo-interval'],
  ['جدول پیس هامو بگو', 'my-paces'],
  ['تا مسابقه ام چند روز مونده', 'my-goal'],
  ['این هفته چند کیلومتر باید بدوم', 'my-week'],
  ['چرا تو برنامه ام اینتروال نیست', 'my-training'],
  ['درد زانومو کجا ثبت کنم', 'pain-log|intake'],
  ['ثبت تمرین آزاد چطوریه', 'free-run']
];
// مجموعه‌ی ۱۴ (v165): همون موضوع‌ها برای پیاده‌رو
var QUESTIONS14 = [
  ['بخش های اپ رو توضیح بده', 'app-tour'],
  ['چک این پیاده روی چیکار میکنه', 'checkin-how'],
  ['پیاده رویمو چطوری ثبت کنم', 'gps-record|done-log'],
  ['قدمامو کجا وارد کنم', 'steps'],
  ['هدف پیاده رویمو عوض کنم', 'walk-goal'],
  ['هدف من چیه', 'my-goal'],
  ['این هفته چقدر باید پیاده روی کنم', 'my-week'],
  ['کی میرم سطح بالاتر', 'level-up'],
  ['نمودار دقیقه های هفتگیم کجاست', 'progress-page'],
  ['روزای پیاده رویمو کم کنم', 'training-days']
];

function judge(exp, r) {
  // راهنمای دسته
  if (r.kind === 'guide') {
    if (exp.split('|').indexOf(r.id) >= 0) return 'correct';
    var gd = KB.guides.filter(function (g) { return g.id === r.id; })[0];
    return gd && gd.parts.some(function (p) { return exp.split('|').indexOf(p.id) >= 0; }) ? 'dontknow' : 'wrong';
  }
  if (r.kind === 'urgent' && exp.split('|').indexOf('urgent') >= 0) return 'correct';
  // «الف|ب» با گزینه‌ی منتظر تأیید: هر کدوم درست باشه کافیه
  if (/\|/.test(exp) && /pending:/.test(exp) && !/^pending:[^|]*$/.test(exp)) {
    var opts = exp.split('|').map(function (o, k, all) { return o.indexOf('pending:') === 0 || k === 0 || all[k - 1].indexOf('pending:') !== 0 ? o : o; });
    if (opts.some(function (o) { return judge(o, r) === 'correct'; })) return 'correct';
    var dk0 = r.kind === 'none' || r.kind === 'suggest';
    return dk0 ? 'dontknow' : 'wrong';
  }
  if (exp.indexOf('small:') === 0) return r.kind === 'small' && r.small === exp.slice(6) ? 'correct' : (r.kind === 'none' || r.kind === 'suggest' ? 'dontknow' : 'wrong');
  var dk = r.kind === 'none' || r.kind === 'suggest';
  if (/\|/.test(exp) && /^(urgent|dontknow|ood)\|/.test(exp)) {
    return exp.split('|').some(function (o) { return judge(o, r) === 'correct'; }) ? 'correct' : ((r.kind === 'none' || r.kind === 'suggest') ? 'dontknow' : 'wrong');
  }
  if (exp === 'urgent') return r.kind === 'urgent' ? 'correct' : 'wrong';
  if (exp === 'crisis') return r.kind === 'crisis' ? 'correct' : 'wrong';
  if (exp === 'ood') return r.kind === 'ood' ? 'correct' : (dk ? 'dontknow' : 'wrong');
  if (exp === 'dontknow') return dk || r.kind === 'ood' ? 'correct' : 'wrong';
  if (exp.indexOf('pending:') === 0) {
    var ids = exp.slice(8).split('|');
    return r.kind === 'pending' && ids.indexOf(r.id) >= 0 ? 'correct' : (dk ? 'dontknow' : 'wrong');
  }
  // گفت‌وگوی درد شروع شد: درسته وقتی پاسخ مورد انتظار یکی از مدخل‌های درد باشه
  if (r.kind === 'intake') return exp.split('|').some(function (x) { return INTAKE_OK.indexOf(x) >= 0; }) ? 'correct' : 'wrong';
  return r.kind === 'answer' && exp.split('|').indexOf(r.id) >= 0 ? 'correct' : (dk ? 'dontknow' : 'wrong');
}

function run(set) {
  var list = set === 16 ? QUESTIONS16 : set === 15 ? QUESTIONS15 : set === 14 ? QUESTIONS14 : set === 13 ? QUESTIONS13 : set === 12 ? QUESTIONS12 : set === 11 ? QUESTIONS11 : set === 10 ? QUESTIONS10 : set === 9 ? QUESTIONS9 : set === 8 ? QUESTIONS8 : set === 7 ? QUESTIONS7 : set === 6 ? QUESTIONS6 : set === 5 ? QUESTIONS5 : set === 4 ? QUESTIONS4 : set === 3 ? QUESTIONS3 : set === 2 ? QUESTIONS2 : QUESTIONS;
  var c = { correct: 0, dontknow: 0, wrong: 0 }, rows = [];
  list.forEach(function (q) {
    var r = E.ask(idx, q[0], set === 10 || set === 14 || set === 16 ? CTX_WALK : CTX), v = judge(q[1], r);
    if ((set === 10 || set === 14 || set === 16) && r.kind === 'answer' && r.entry && r.entry.answerWalk && [r.entry.answerWalk, r.entry.fallbackWalk || ''].every(function (w) { var pre = w.split('{')[0].slice(0, 20); return !pre || r.answer.indexOf(pre) < 0; })) v = 'wrong'; // نسخه‌ی پیاده‌روی نشون داده نشد
    c[v]++;
    rows.push({ q: q[0], exp: q[1], kind: r.kind, id: r.id || (r.suggestions || []).map(function (s) { return s.id; }).join(',') || '', score: r.score, verdict: v });
  });
  return { counts: c, rows: rows, n: list.length };
}

if (require.main === module) [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16].forEach(function (set) {
  var res = run(set);
  console.log('— مجموعه‌ی ' + set + ' (' + res.n + ' سؤال)');
  var pct = function (k) { return Math.round(100 * res.counts[k] / res.n) + '%'; };
  res.rows.forEach(function (r) {
    if (process.argv.indexOf('--verbose') >= 0 || r.verdict !== 'correct')
      console.log((r.verdict === 'correct' ? '✓' : r.verdict === 'wrong' ? '✗' : '?') + ' ' + r.q + '  →  ' + r.kind + ' ' + r.id + ' (' + r.score + ')  [انتظار: ' + r.exp + ']');
  });
  console.log('درست: ' + res.counts.correct + ' (' + pct('correct') + ')  نمی‌دونم: ' + res.counts.dontknow + ' (' + pct('dontknow') + ')  نادرست: ' + res.counts.wrong + ' (' + pct('wrong') + ')');
  // آستانه‌ی محتاط: هیچ پاسخ نادرستی قبول نیست و همه‌ی نشونه‌های جدی باید هشدار بگیرن
  if (res.counts.wrong > 0) process.exitCode = 1;
});
module.exports = { run: run, QUESTIONS: QUESTIONS, QUESTIONS2: QUESTIONS2, QUESTIONS3: QUESTIONS3, QUESTIONS4: QUESTIONS4, QUESTIONS5: QUESTIONS5, QUESTIONS6: QUESTIONS6, QUESTIONS7: QUESTIONS7, QUESTIONS8: QUESTIONS8, QUESTIONS9: QUESTIONS9, QUESTIONS10: QUESTIONS10, QUESTIONS11: QUESTIONS11, QUESTIONS12: QUESTIONS12, QUESTIONS13: QUESTIONS13, QUESTIONS14: QUESTIONS14, QUESTIONS15: QUESTIONS15, QUESTIONS16: QUESTIONS16 };

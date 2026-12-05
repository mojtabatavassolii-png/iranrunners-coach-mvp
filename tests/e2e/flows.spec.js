// مسیرهای اصلی گام، هر کدوم با یک مرورگر خالی (اکانت آزمایشی تازه، بدون هیچ داده‌ی واقعی).
// هر تست یا موفقه یا ناموفق؛ در شکست، اسکرین‌شات و trace (از تنظیمات) و لاگ کنسول و خطاهای صفحه ضمیمه می‌شن.
'use strict';
const path = require('path');
const { test, expect } = require('@playwright/test');
const J = require('../../js/vendor/jalaali.js');

// ---------- ابزار ----------
// خطاهای جاوااسکریپت صفحه و پیام‌های خطای کنسول؛ هر خطای صفحه تست رو ناموفق می‌کنه
test.beforeEach(async ({ page }, info) => {
  info.pageErrors = [];
  info.consoleLog = [];
  page.on('pageerror', (e) => info.pageErrors.push(String(e && e.stack || e).slice(0, 800)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') info.consoleLog.push(m.type() + ': ' + m.text().slice(0, 400)); });
  // معرفی (انیمیشن لوگو) فقط در تست «ورود» بررسی می‌شه
  if (!info.title.startsWith('ورود')) await page.addInitScript(() => { try { sessionStorage.setItem('gaam-intro', '1'); } catch (e) { /* */ } });
});
test.afterEach(async ({}, info) => {
  if (info.consoleLog.length) await info.attach('console.txt', { body: info.consoleLog.join('\n'), contentType: 'text/plain' });
  if (info.pageErrors.length) await info.attach('page-errors.txt', { body: info.pageErrors.join('\n\n'), contentType: 'text/plain' });
  expect(info.pageErrors, 'خطای جاوااسکریپت در صفحه').toEqual([]);
});

const RUNNER = { first: 'تست', histIdx: 8, last: 20, avg: 20, goal: '10', goalInDays: 100, days: [0, 1, 2, 3, 4, 5, 6] };

function addDays(days) { const d = new Date(); d.setDate(d.getDate() + days); return d; }
function iso(d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
async function chip(page, name, value) { await page.locator(`label:has(> input[name="${name}"][value="${value}"])`).first().click(); }
// تاریخ: در تقویم شمسی سه فهرست روز / ماه / سال؛ وگرنه فیلد تاریخ مرورگر
async function setDate(page, id, d) {
  if (await page.locator('#' + id + '-jd').count()) {
    const j = J.toJalaali(d.getFullYear(), d.getMonth() + 1, d.getDate()), box = page.locator('#' + id + ' + .jdate');
    await box.locator('select[data-jd-part=y]').selectOption(String(j.jy));
    await box.locator('select[data-jd-part=m]').selectOption(String(j.jm));
    await box.locator('select[data-jd-part=d]').selectOption(String(j.jd));
  } else await page.fill('#' + id, iso(d));
  await expect(page.locator('#' + id)).toHaveValue(iso(d));
}
async function next(page) {
  await page.click('#onb-next');
  await expect(page.locator('#onb-errors')).toBeHidden();
}
async function enter(page) {
  await page.goto('./');
  await page.locator('#login-btn').click();
  await expect(page).toHaveURL(/#onboarding/);
}
// فرم اولیه‌ی کامل (۵ مرحله)
async function onboard(page, o) {
  o = Object.assign({}, RUNNER, o || {});
  await enter(page);
  await chip(page, 'activity', 'run');
  await page.fill('#fname', o.first); await page.fill('#lname', o.lname || 'آزمایشی');
  await next(page);
  await page.fill('#age', '33'); await page.fill('#height', '172'); await page.fill('#weight', '68');
  await next(page);
  // سابقه با اسلایدر (شماره‌ی پله: ۸ = ۸ ماه)؛ وقفه پیش‌فرض «همین الان می‌دوم»
  await page.locator('#hist').fill(String(o.histIdx));
  if (o.gapIdx) await page.locator('#gapr').fill(String(o.gapIdx));
  await page.fill('#lastkm', String(o.last)); await page.fill('#avgkm', String(o.avg));
  await chip(page, 'structured', 'no');
  await next(page);
  await expect(page.locator('#level-preview .level-card')).toBeVisible();
  await next(page);
  await page.selectOption('#gtype', o.goal);
  if (o.goal !== 'none' && o.goalInDays) await setDate(page, 'rdate', addDays(o.goalInDays));
  for (const d of o.days) await chip(page, 'days', String(d));
  await chip(page, 'locations', 'park');
  await page.click('#onb-next');
  await expect(page).toHaveURL(/#home/, { timeout: 15000 });
  await expect(page.locator('.hcard-today')).toBeVisible();
}

// ---------- ۱. ثبت‌نام ----------
test('ثبت‌نام: فرم اولیه‌ی ۵ مرحله‌ای و ساخت برنامه', async ({ page }) => {
  await onboard(page);
  await expect(page.locator('.home-head h1')).toBeVisible();
  await expect(page.locator('#tabbar')).toBeVisible();
});

// ---------- ۲. ورود ----------
test('ورود: معرفی، صفحه‌ی ورود و برگشت کاربر با برنامه', async ({ page, context }) => {
  await page.goto('./');
  // انیمیشن معرفی بار اول؛ صفحه‌ی ورود حداکثر ظرف ۱۰ ثانیه
  await expect(page.locator('#login-btn')).toBeVisible({ timeout: 10000 });
  await page.locator('#login-btn').click();
  await expect(page).toHaveURL(/#onboarding/);
  await page.close();
  // کاربر با برنامه: یک برگه‌ی تازه (نشست تازه) → ورود → مستقیم خانه
  const p1 = await context.newPage();
  await p1.addInitScript(() => { try { sessionStorage.setItem('gaam-intro', '1'); } catch (e) { /* */ } });
  await onboard(p1);
  const p2 = await context.newPage();
  await p2.goto('./');
  await p2.locator('#login-btn').click();
  await expect(p2).toHaveURL(/#home/);
  await expect(p2.locator('.hcard-today')).toBeVisible();
});

// ---------- ۳. چک‌لیست شروع ----------
test('چک‌لیست شروع: قدم‌ها و رفتن به چک‌این', async ({ page }) => {
  await onboard(page);
  const card = page.locator('.ob-check');
  await expect(card).toBeVisible();
  await expect(card).toContainText('۳ از ۵');
  // فقط موارد انجام‌نشده (۲ از ۵)
  await expect(card.locator('.ob-list > li')).toHaveCount(2);
  await expect(card.locator('.ob-list > li.is-done')).toHaveCount(0);
  await card.locator('a[href="#checkin"]').first().click();
  await expect(page).toHaveURL(/#checkin/);
  await expect(page.locator('#ci-form')).toBeVisible();
});

// ---------- ۴. انتخاب هدف ----------
test('انتخاب هدف: هدف اصلی در چک‌لیست و صفحه‌ی مسابقه و هدف', async ({ page }) => {
  await onboard(page, { goal: '21', goalInDays: 120 });
  // مورد انجام‌شده («هدف اول: نیمه‌ماراتن») در چک‌لیست خانه دیگه نمایش داده نمی‌شه؛ فقط کارهای مونده
  await expect(page.locator('.ob-check')).toBeVisible();
  await expect(page.locator('.ob-check')).not.toContainText('نیمه‌ماراتن');
  await expect(page.locator('.ob-check a[href="#race"]')).toHaveCount(0);
  await page.evaluate(() => { location.hash = '#race'; });
  await expect(page.locator('#app h1')).toBeVisible();
  await expect(page.locator('#app')).toContainText('نیمه‌ماراتن');
  await expect(page.locator('#app')).toContainText(/\d|[۰-۹]/);
});

// ---------- ۵. تمرین امروز ----------
test('تمرین امروز: کارت امروز و جزئیات در صفحه‌ی برنامه', async ({ page }) => {
  await onboard(page);
  const today = page.locator('.hcard-today');
  await expect(today.locator('.badge').first()).toBeVisible();
  await today.locator('[data-goto-today]').click();
  await expect(page).toHaveURL(/#plan/);
  await expect(page.locator('.week-grid')).toBeVisible();
  await expect(page.locator('.day.is-today')).toBeVisible();
  await expect(page.locator('.day-panel')).toBeVisible();
});

// ---------- ۶. ثبت چک‌این ----------
test('چک‌این: ثبت خستگی، خواب و بدون درد', async ({ page }) => {
  await onboard(page);
  await page.evaluate(() => { location.hash = '#checkin'; });
  await chip(page, 'fatigue', '2');
  await chip(page, 'sleep', '4');
  await page.fill('#ci-hours', '7');
  await chip(page, 'pain', 'no');
  await page.locator('#ci-form button[type=submit]').click();
  await expect(page).toHaveURL(/#home/);
  await expect(page.locator('.ht-checkin .pill-done')).toBeVisible();
});

// ---------- ۷. پروفایل ----------
test('پروفایل: اسم و بخش‌ها', async ({ page }) => {
  await onboard(page);
  await page.locator('#tabbar a[data-tab="profile"]').click();
  await expect(page).toHaveURL(/#profile/);
  // اسم در سلام صفحه‌ی امروز هم هست؛ منتظر خود صفحه‌ی پروفایل
  await expect(page.locator('#app .list-row').first()).toBeVisible();
  await expect(page.locator('#app')).toContainText('تست آزمایشی');
  expect(await page.locator('#app .list-row').count()).toBeGreaterThan(3);
});

// ---------- ۸. مسابقه و هدف ----------
test('مسابقه و هدف: افزودن هدف فرعی ۵ کیلومتر', async ({ page }) => {
  await onboard(page, { goal: '21', goalInDays: 150 });
  await page.evaluate(() => { location.hash = '#race'; });
  await page.locator('#race-add > summary').click();
  await page.fill('#ra-name', 'مسابقه‌ی آزمایشی');
  await page.locator('#race-add-form label:has(> input[name="dist"][value="5"])').click();
  await setDate(page, 'ra-date', addDays(60));
  await page.locator('#race-add-form button[type=submit]').click();
  // اگه هشدار تداخل اومد، «همین رو نگه دار»
  const keep = page.locator('[data-race-add-opt="keep"]');
  if (await keep.count()) await keep.first().click();
  await expect(page.locator('.race-list .race-item')).toHaveCount(1);
  await expect(page.locator('.race-list')).toContainText('مسابقه‌ی آزمایشی');
});

// ---------- ۹. آپلود ویدیوی بیومکانیک ----------
// کلیپ ساختگی ۳ ثانیه‌ای بدون آدم: انتظار اینه که تحلیل با یک نتیجه‌ی قابل فهم تموم بشه
// (گزارش «قابل ارزیابی نیست» یا پیام خطای فیلم)، نه گیر کردن یا خطای جاوااسکریپت
test('بیومکانیک: آپلود فیلم و پایان تحلیل با نتیجه‌ی قابل فهم', async ({ page }) => {
  test.setTimeout(6 * 60 * 1000);
  await onboard(page);
  await page.evaluate(() => { location.hash = '#gait'; });
  await page.locator('input[type=file][data-gait-file="side"]').setInputFiles(path.join(__dirname, 'synthetic-clip.mp4'));
  await page.locator('label:has(> input[data-gait-cond="side"][value="easy"])').click();
  const run = page.locator('[data-gait-run]');
  await expect(run).toBeEnabled();
  await run.click();
  // پایان: یا گزارش ساخته شده یا پیام خطای فیلم نشون داده شده
  await expect(page.locator('#gait-report, #app .form-errors').first()).toBeVisible({ timeout: 5 * 60 * 1000 });
  await expect(page.locator('#gait-stage')).toHaveCount(0);
});

// ---------- ۱۰. پشتیبان، حذف همه‌ی داده‌ها و بازگردانی ----------
test('پشتیبان: گرفتن فایل، حذف همه‌چیز و بازگردانی از صفحه‌ی ورود', async ({ page }, info) => {
  // منوی اشتراک گوشی در مرورگر بی‌سر باز نمی‌شه؛ مسیر دانلود فایل تست می‌شه
  await page.addInitScript(() => { try { navigator.canShare = () => false; } catch (e) { /* */ } });
  await onboard(page);
  await page.evaluate(() => { location.hash = '#checkin'; });
  await chip(page, 'fatigue', '2'); await chip(page, 'sleep', '4'); await chip(page, 'pain', 'no');
  await page.locator('#ci-form button[type=submit]').click();
  await expect(page).toHaveURL(/#home/);
  // گرفتن فایل پشتیبان
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.locator('#set-data > summary').click();
  const [dl] = await Promise.all([page.waitForEvent('download'), page.locator('[data-backup-export]').click()]);
  const file = info.outputPath('backup.json');
  await dl.saveAs(file);
  const b = JSON.parse(require('fs').readFileSync(file, 'utf8'));
  expect(b.app).toBe('gaam');
  expect(b.data.state.profile.name).toBe('تست');
  expect(Object.keys(b.data.state.checkins).length).toBe(1);
  // حذف همه‌ی داده‌ها → صفحه‌ی ورود، بدون هیچ داده‌ای
  await page.locator('#wipe').click();
  await page.locator('#confirm-ack').check();
  await page.locator('#confirm-yes').click();
  await expect(page.locator('#login-btn')).toBeVisible({ timeout: 15000 });
  expect(await page.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('iranrunners-coach-') === 0).length)).toBe(0);
  // بازگردانی از صفحه‌ی ورود
  // مسیر پوشه‌ی خروجی تست حروف فارسی داره و Chromium فایل با مسیر غیرلاتین رو انتخاب نمی‌کنه؛ محتوای فایل مستقیم داده می‌شه
  await page.locator('input[data-backup-file="login"]').setInputFiles({ name: 'gaam-backup.json', mimeType: 'application/json', buffer: require('fs').readFileSync(file) });
  await expect(page.locator('.login-import-box')).toBeVisible();
  await expect(page.locator('.login-import-text')).toContainText('تست');
  await page.locator('[data-backup-apply="login"]').click();
  await expect(page).toHaveURL(/#home/, { timeout: 15000 });
  await expect(page.locator('.ht-checkin .pill-done')).toBeVisible();
  // فایل نامعتبر: پیام خطا، بدون تغییر داده
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.locator('#set-data > summary').click();
  await page.locator('input[data-backup-file="settings"]').setInputFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') });
  await expect(page.locator('#set-data .backup-err')).toBeVisible();
  await expect(page.locator('#set-data .backup-confirm')).toBeHidden();
});

// ---------- ۱۱. اتصال به Health Connect (اپ نیتیو با Capacitor ساختگی) ----------
// افزونه‌های نیتیو در مرورگر نیستن؛ یک Capacitor ساختگی با یک دویدن امروز صبح و یک دوچرخه‌سواری
test('سلامت (نیتیو ساختگی): اتصال، ثبت خودکار دویدن امروز، برداشتن و ثبت نشدن دوباره', async ({ page }) => {
  // تاریخ ثابت: شنبه‌ی آینده ساعت ۱۰ (شروع هفته؛ با این برنامه روز اول همیشه جلسه داره، مستقل از روز اجرای تست)
  const fixed = addDays((6 + 7 - new Date().getDay()) % 7 || 7); fixed.setHours(10, 0, 0, 0);
  await page.clock.setFixedTime(fixed);
  await page.addInitScript(() => {
    const ok = (v) => Promise.resolve(v), prefs = {}, now = new Date();
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 30);
    window.__calls = [];
    window.Capacitor = { isNativePlatform: () => true, getPlatform: () => 'android', Plugins: {
      Preferences: { keys: () => ok({ keys: Object.keys(prefs) }), get: (o) => ok({ value: prefs[o.key] }), set: (o) => { prefs[o.key] = o.value; return ok(); }, remove: (o) => { delete prefs[o.key]; return ok(); } },
      Health: {
        isAvailable: () => ok({ available: true }),
        requestAuthorization: (o) => { __calls.push('auth'); return ok({ readAuthorized: o.read }); },
        queryWorkouts: () => { __calls.push('query'); return ok({ workouts: [
          { workoutType: 'running', duration: 1830, totalDistance: 5120, startDate: start.toISOString(), endDate: new Date(start.getTime() + 1830e3).toISOString(), platformId: 'w1', sourceName: 'Watch' },
          { workoutType: 'cycling', duration: 3600, totalDistance: 20000, startDate: start.toISOString(), endDate: start.toISOString(), platformId: 'w2' }] }); },
        openHealthConnectSettings: () => ok()
      } } };
  });
  await onboard(page);
  await page.evaluate(() => { location.hash = '#profile'; });
  await expect(page.locator('a.list-row[data-set-open="sync"]')).toContainText('Health Connect');
  await page.locator('a.list-row[data-set-open="sync"]').click();
  await expect(page.locator('#set-sync')).toHaveAttribute('open', '');
  await page.locator('[data-health-connect]').click();
  await expect(page.locator('.toast').last()).toContainText('۱ تمرین از Health Connect ثبت شد');
  await expect(page.locator('#set-sync [data-health-sync]')).toBeVisible();
  await page.locator('#set-sync').scrollIntoViewIfNeeded();
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('iranrunners-coach-mvp-v1')));
  const key = Object.keys(st.done)[0];
  expect(Object.keys(st.done).length).toBe(1);
  expect(st.doneLog[key].actual).toEqual({ sec: 1830, km: 5.12, start: '00:30' });
  expect(st.doneLog[key].src).toBe('health');
  // صفحه‌ی امروز: خط «ثبت‌شده» با منبع
  await page.evaluate(() => { location.hash = '#home'; });
  await page.locator('.hcard-today').scrollIntoViewIfNeeded();
  await page.evaluate(() => { location.hash = '#plan'; });
  await expect(page.locator('.actual-line').first()).toContainText('از Health Connect');
  // برداشتن «انجام شد» و همگام‌سازی دوباره: همون تمرین برنمی‌گرده
  await page.locator('[data-done="' + key + '"]').first().click();
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.locator('#set-sync [data-health-sync]').click();
  await expect(page.locator('.toast').last()).toContainText('تمرین تازه‌ای پیدا نشد');
  const st2 = await page.evaluate(() => JSON.parse(localStorage.getItem('iranrunners-coach-mvp-v1')));
  expect(st2.done[key]).toBeFalsy();
  // قطع اتصال
  await page.locator('#set-sync [data-health-off]').click();
  await expect(page.locator('#set-sync [data-health-connect]')).toBeVisible();
});

// ---------- پیاده‌روی: فرم با تایمر دقیقه، هدف «سلامتی»، آموزش فقط پیاده‌روی ----------
test('پیاده‌روی: فرم با تایمر، هدف سلامتی و آموزش مخصوص پیاده‌روی', async ({ page }) => {
  await enter(page);
  await chip(page, 'activity', 'walk');
  await page.fill('#fname', 'پیاده'); await page.fill('#lname', 'آزمایشی');
  await next(page);
  await page.fill('#age', '55'); await page.fill('#height', '170'); await page.fill('#weight', '80');
  await next(page);
  await chip(page, 'walkExp', '3to12m');
  // دقیقه‌ی هفتگی با تایمر (ساعت و دقیقه): ۱ ساعت و ۳۰ دقیقه = ۹۰ دقیقه، با صفحه‌کلید روی چرخ‌ها
  await page.locator('#walkmin-btn').click();
  const wh = page.locator('.tp-cols [data-unit="h"]'), wm = page.locator('.tp-cols [data-unit="m"]');
  await expect(wh).toBeVisible();
  await wh.focus(); await page.keyboard.press('Home'); await page.keyboard.press('ArrowDown');
  await wm.focus(); await page.keyboard.press('Home'); for (let i = 0; i < 3; i++) await page.keyboard.press('PageDown');
  await page.waitForTimeout(700);
  await page.locator('[data-tp-done]').click();
  await expect(page.locator('#walkmin')).toHaveValue('1:30');
  await expect(page.locator('#walkmin-read')).not.toBeEmpty();
  await chip(page, 'walk30', 'yes');
  await expect(page.locator('.onb-dot[data-goto-step="3"]')).toHaveAttribute('aria-label', /پیاده‌روی/);
  await next(page);
  await expect(page.locator('#level-preview .level-card')).toBeVisible();
  await next(page);
  await expect(page.locator('#walk-goal5')).toBeVisible();
  for (const d of [0, 2, 4, 6]) await chip(page, 'days', String(d));
  await chip(page, 'locations', 'park');
  await chip(page, 'walkGoal', 'health');
  await page.click('#onb-next');
  await expect(page).toHaveURL(/#home/, { timeout: 15000 });
  await expect(page.locator('.hcard-today')).toBeVisible();
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('iranrunners-coach-mvp-v1')));
  expect(st.profile.activity).toBe('walk');
  expect(Number(st.profile.walkMin)).toBe(90);
  expect(st.profile.walkGoal && st.profile.walkGoal.kind).toBe('health');
  // آموزش: مطالب و راهنمای پیاده‌روی هست، مطالب دویدن (مثل VDOT) و راهنمای دویدن نیست
  await page.evaluate(() => { location.hash = '#learn'; });
  await expect(page.locator('a.learn-item[href="#learn/walk150"]')).toBeVisible();
  await expect(page.locator('a.learn-item[data-guide="walkStart"]')).toBeVisible();
  await expect(page.locator('a.learn-item[href="#learn/vdot"]')).toHaveCount(0);
  await expect(page.locator('a.learn-item[data-guide="start"]')).toHaveCount(0);
  await page.locator('a.learn-item[data-guide="walkCheckin"]').click();
  await expect(page.locator('#g-walkCheckin')).toHaveAttribute('open', '');
  await expect(page.locator('#g-checkin')).toHaveCount(0);
});

// ---------- کارت‌های خانه: «زوده» برای ماراتن فرعی و پشتیبان ماهانه ----------
test('کارت‌های خانه: «زوده» برای ماراتن فرعی نزدیک و یادآوری پشتیبان ماهانه', async ({ page }) => {
  await page.addInitScript(() => { try { navigator.canShare = () => false; } catch (e) { /* */ } });
  await onboard(page, { last: 10, avg: 10, goal: 'none', days: [0, 2, 4] });
  // داده‌ی ساختگی: برنامه از ۴۰ روز پیش، ۶ چک‌این، ماراتن فرعی ۳۰ روز دیگه
  await page.evaluate(() => {
    const K = 'iranrunners-coach-mvp-v1', s = JSON.parse(localStorage.getItem(K)), C = window.CoachLogic;
    const today = new Date(); const t0 = C.parseDate(C.dateKey(today));
    s.profile.startDate = C.dateKey(C.addDays(t0, -40));
    for (let i = 0; i < 6; i++) s.checkins[C.dateKey(C.addDays(t0, -38 + i * 3))] = { fatigue: 2, sleep: 4, pain: false };
    s.profile.races = [{ id: 'm1', name: 'ماراتن آزمایشی', km: 42.195, date: C.dateKey(C.addDays(t0, 30)), kind: 'race', mode: 'race' }];
    localStorage.setItem(K, JSON.stringify(s));
  });
  await page.reload();
  await expect(page.locator('.early-race')).toBeVisible();
  await expect(page.locator('.early-race')).toContainText('ماراتن آزمایشی');
  await page.locator('[data-early-race]').click();
  await expect(page.locator('.early-race')).toHaveCount(0);
  // پشتیبان: «یک ماه بعد» کارت رو می‌بنده؛ گرفتن فایل تاریخ پشتیبان رو ثبت می‌کنه
  await expect(page.locator('.backup-rem')).toBeVisible();
  await page.locator('[data-backup-later]').click();
  await expect(page.locator('.backup-rem')).toHaveCount(0);
  await page.evaluate(() => { const K = 'iranrunners-coach-mvp-v1', s = JSON.parse(localStorage.getItem(K)); delete s.backupSnooze; localStorage.setItem(K, JSON.stringify(s)); });
  await page.reload();
  const dl = page.waitForEvent('download');
  await page.locator('.backup-rem [data-backup-export]').click();
  await dl;
  await expect(page.locator('.backup-rem')).toHaveCount(0);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('iranrunners-coach-mvp-v1')));
  expect(st.backupAt).toBeTruthy();
});

// ---------- ۱۲. ثبت دویدن با GPS (مرورگر؛ موقعیت ساختگی Playwright) ----------
// حرکت به سمت شمال، هر ثانیه ۶ متر؛ وسطش صفحه دوباره بار می‌شه (ثبت ناتموم باید برگرده)، بعد ذخیره
test('ثبت با GPS: شروع، بازگشت بعد از بستن صفحه، پایان و ذخیره در جلسه‌ی امروز', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'موقعیت ساختگی پیوسته فقط در Chromium مطمئنه');
  test.setTimeout(120000);
  const M = 111195;
  let lat = 35.7;
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: lat, longitude: 51.4, accuracy: 5 });
  // تایل‌های نقشه از سرورهای OpenStreetMap درخواست نمی‌شن: یک تصویر ۱×۱ ساختگی
  const tilePng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  await context.route('https://tile.openstreetmap.org/**', (rt) => rt.fulfill({ status: 200, contentType: 'image/png', body: tilePng }));
  async function walk(n) {
    for (let i = 0; i < n; i++) {
      await page.waitForTimeout(1000);
      lat += 6 / M;
      await context.setGeolocation({ latitude: lat, longitude: 51.4, accuracy: 5 });
    }
  }
  // روز ثابت (سه‌شنبه): بسته به روز هفته، امروزِ برنامه‌ی تازه ممکنه استراحت باشه و دکمه‌ی ثبت نداشته باشه
  // ساعت با همون سرعت جلو می‌ره، فقط روزش جابه‌جا می‌شه (زمان و مسافت ثبت درست می‌مونه)
  const shift = new Date('2026-11-17T09:00:00').getTime() - Date.now();
  await page.addInitScript((off) => {
    const R = Date;
    function D(...a) { return a.length ? new R(...a) : new R(R.now() + off); }
    D.prototype = R.prototype; D.now = () => R.now() + off; D.parse = R.parse; D.UTC = R.UTC;
    window.Date = D;
  }, shift);
  await onboard(page);
  await page.locator('.hcard-today .rec-entry').click();
  await expect(page).toHaveURL(/#record/);
  await page.locator('[data-rec="start"]').click();
  await walk(8);
  await expect.poll(async () => Number((await page.locator('#rec-km').innerText()).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace('٫', '.'))).toBeGreaterThan(0.02);
  // مسیر زنده: روی نقشه (Leaflet) یا شکل مسیر بدون نقشه
  // (خط عمودی روی نقشه پهنای صفر داره و «نمایان» حساب نمی‌شه؛ وجودش کافیه)
  await expect(page.locator('#rec-map .leaflet-overlay-pane path, #rec-route svg polyline')).not.toHaveCount(0);
  // صفحه بسته و باز شد: ثبت متوقف‌شده برمی‌گرده
  await page.reload();
  await expect(page.locator('.rec-card .alert')).toContainText('ناتموم');
  // خانه اعلان «ثبت متوقف شده» نداره؛ نقطه‌ی قرمز دکمه‌ی وسط («شروع») به همین ثبت برمی‌گرده
  await page.evaluate(() => { location.hash = '#home'; });
  await expect(page.locator('.hcard-today')).toBeVisible();
  await expect(page.locator('.rec-banner')).toHaveCount(0);
  await expect(page.locator('#tabbar')).toHaveClass(/is-rec-live/);
  await page.locator('#tabbar a[data-tab="record"]').click();
  await expect(page).toHaveURL(/#record/);
  await page.locator('[data-rec="resume"]').click();
  await walk(8);
  await page.locator('[data-rec="finish"]').click();
  await expect(page.locator('[data-rec="save"]')).toBeVisible();
  await page.locator('[data-rec="save"]').click();
  await expect(page).toHaveURL(/#plan/);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('iranrunners-coach-mvp-v1')));
  const key = Object.keys(st.done)[0];
  const a = st.doneLog[key].actual;
  expect(st.doneLog[key].src).toBe('gps');
  expect(a.km).toBeGreaterThan(0.06);
  expect(a.km).toBeLessThan(0.14);
  expect(a.sec).toBeGreaterThan(10);
  // شکل مسیر ذخیره شده (دو تکه: قبل و بعد از بستن صفحه) و ثبت زنده پاک شده
  expect(st.doneLog[key].route.segs.length).toBe(2);
  expect(await page.evaluate(() => localStorage.getItem('gaam-run-live'))).toBeNull();
  // فرم «بعد از دویدن» با عددهای ثبت‌شده باز می‌شه؛ بعد از بستنش خط «ثبت‌شده» با منبع
  const form = page.locator('[data-postrun-form="' + key + '"]');
  await expect(form).toBeVisible();
  await expect(form.locator('input[name=actKm]')).not.toHaveValue('');
  await page.locator('[data-postrun-cancel]').first().click();
  await expect(page.locator('.actual-line').first()).toContainText('با GPS گام');
  // مسیر ذخیره‌شده زیر عددها، و حذفش (دو مرحله)
  await expect(page.locator('.route-fig svg polyline')).toHaveCount(2);
  await page.locator('[data-route-del]').first().click();
  await page.locator('[data-route-del]').first().click();
  await expect(page.locator('.route-fig')).toHaveCount(0);
  const st2 = await page.evaluate(() => JSON.parse(localStorage.getItem('iranrunners-coach-mvp-v1')));
  expect(st2.doneLog[key].route).toBeUndefined();
  expect(st2.doneLog[key].actual.km).toBe(a.km);
});

// ---------- ۱۳. سنسور ضربان قلب بلوتوث حین ثبت (Web Bluetooth ساختگی) ----------
test('سنسور ضربان: اتصال، عدد زنده، ذخیره‌ی میانگین و بیشینه با دویدن', async ({ page, context, browserName }) => {
  test.skip(browserName !== 'chromium', 'موقعیت ساختگی پیوسته فقط در Chromium مطمئنه');
  test.setTimeout(120000);
  const M = 111195;
  let lat = 35.7;
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: lat, longitude: 51.4, accuracy: 5 });
  await page.addInitScript(() => {
    const ch = { addEventListener: (t, f) => { ch.f = f; }, startNotifications: () => Promise.resolve(ch) };
    const dev = { id: 'dev1', name: 'HRM-Test', addEventListener() {}, removeEventListener() {},
      gatt: { connected: true, disconnect() {}, connect: () => Promise.resolve({ getPrimaryService: () => Promise.resolve({ getCharacteristic: () => Promise.resolve(ch) }) }) } };
    Object.defineProperty(navigator, 'bluetooth', { value: { requestDevice: () => Promise.resolve(dev) } });
    // بسته‌ی استاندارد: پرچم ۰، ضربان ۸ بیتی
    window.__hr = (bpm) => ch.f && ch.f({ target: { value: new DataView(new Uint8Array([0, bpm]).buffer) } });
  });
  await onboard(page);
  await page.evaluate(() => { location.hash = '#record'; });
  await page.locator('[data-hr="connect"]').click();
  await page.evaluate(() => window.__hr(120));
  await expect(page.locator('#rec-hr')).toHaveText('۱۲۰');
  await page.locator('[data-rec="start"]').click();
  // ضربان کمتر از ۳۰ ثانیه ذخیره نمی‌شه؛ ۳۴ ثانیه: نصف اول ۱۴۰، نصف دوم ۱۶۰
  for (let i = 0; i < 34; i++) {
    await page.waitForTimeout(1000);
    lat += 6 / M;
    await context.setGeolocation({ latitude: lat, longitude: 51.4, accuracy: 5 });
    await page.evaluate((b) => window.__hr(b), i < 17 ? 140 : 160);
  }
  await expect(page.locator('#rec-hr')).toHaveText('۱۶۰');
  await page.locator('[data-rec="finish"]').click();
  await page.locator('[data-rec="save"]').click();
  await expect(page).toHaveURL(/#plan/);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('iranrunners-coach-mvp-v1')));
  const key = Object.keys(st.done)[0], hr = st.doneLog[key].hr;
  expect(hr.max).toBe(160);
  expect(hr.avg).toBeGreaterThanOrEqual(140);
  expect(hr.avg).toBeLessThanOrEqual(160);
  // دستگاه برای دفعه‌ی بعد (فقط شناسه و اسم)
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('gaam-hr-device')))).toEqual({ id: 'dev1', name: 'HRM-Test' });
  await page.locator('[data-postrun-cancel]').first().click();
  await expect(page.locator('.actual-line').first()).toContainText('ضربان میانگین');
});

// ---------- پیام‌ها: کل پیام قابل زدنه، بدون خط پیوند جدا ----------
test('پیام‌ها: زدن روی خود پیام به مقصدش می‌بره', async ({ page }) => {
  await onboard(page);
  // روز ساخت برنامه یادآوری تست فیتنس نمی‌آد (فقط پیام خوش‌آمد و برنامه‌ی ساخته‌شده)
  const keys = await page.evaluate(() => (JSON.parse(localStorage.getItem('iranrunners-coach-mvp-v1')).inbox || []).map((n) => n.key));
  expect(keys.some((k) => /^fit-/.test(k))).toBe(false);
  await page.locator('#bell').click();
  const msg = page.locator('#inbox a.nf-go').first();
  await expect(msg).toBeVisible();
  await expect(page.locator('#inbox .nf-act')).toHaveCount(0);
  const href = await msg.getAttribute('href');
  await msg.locator('.nf-body').click();
  await expect(page.locator('#inbox')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(href + '$'));
});

// ---------- ۱۴. دستیار گام (آزمایشی): پیش‌فرض خاموش، روشن از تنظیمات، پاسخ شخصی، هشدار ایمنی، ارسال با رضایت ----------
test('دستیار گام: تب نوار پایین، پاسخ، هشدار ایمنی و ذخیره‌ی سؤال فقط با رضایت', async ({ page }) => {
  await onboard(page);
  // پیش‌فرض روشن: «دستیار» جای «آموزش» در نوار پایین؛ آموزش در پروفایل
  await expect(page.locator('#tabbar a[data-tab="learn"]')).toHaveCount(0);
  await expect(page.locator('#tabbar #ga-btn')).toBeVisible();
  // تمام‌صفحه مثل بقیه‌ی صفحه‌ها: آدرس خودش، تب فعال، از زیر سربرگ تا بالای نوار پایین
  await page.locator('#ga-btn').click();
  await expect(page).toHaveURL(/#assistant$/);
  await expect(page.locator('#ga-chat')).toBeVisible();
  await expect(page.locator('#ga-btn')).toHaveClass(/is-active/);
  await expect(page.locator('#ga-btn')).toHaveAttribute('aria-current', 'page');
  const fitBox = await page.evaluate(() => {
    const pg = document.getElementById('ga-chat').getBoundingClientRect(), bar = document.getElementById('tabbar').getBoundingClientRect();
    // روی گوشی نوار پایین؛ روی دسکتاپ ستون کناری و پایین صفحه حده
    const limit = bar.width > bar.height ? bar.top : innerHeight;
    return { gap: limit - pg.bottom, h: pg.height, vh: innerHeight };
  });
  expect(fitBox.gap).toBeGreaterThanOrEqual(0);
  expect(fitBox.gap).toBeLessThan(40);
  expect(fitBox.h).toBeGreaterThan(fitBox.vh * 0.5);
  await page.locator('#tabbar a[data-tab="home"]').click();
  await expect(page.locator('#ga-chat')).toHaveCount(0);
  // دکمه‌ی برگشت مرورگر دوباره دستیار رو باز می‌کنه
  await page.goBack();
  await expect(page.locator('#ga-chat')).toBeVisible();
  await page.locator('#tabbar a[data-tab="home"]').click();
  await page.locator('#tabbar a[data-tab="profile"]').click();
  await page.locator('#app a.list-row[href="#learn"]').click();
  await expect(page).toHaveURL(/#learn/);
  await expect(page.locator('#tabbar a[data-tab="profile"]')).toHaveClass(/is-active/);
  // خط «سؤال داری؟» بالای آموزش، باز شدن گفت‌وگو
  await page.locator('.ga-learn-chip').click();
  const sheet = page.locator('#ga-chat');
  await expect(sheet).toBeVisible();
  // سلام با اسم کوچک کاربر و پیشنهاد موضوع
  await sheet.locator('.ga-in').fill('سلام');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-bot').last()).toContainText(RUNNER.first);
  await expect(sheet.locator('.ga-bot').last().locator('.ga-chip').first()).toBeVisible();
  // حس گفت‌وگو: اول «در حال نوشتن…»، بعد پاسخ کلمه‌به‌کلمه؛ با زدن روی پیام کامل می‌شه.
  // پاسخ بلند (حدود ۲ ثانیه نوشتن) و کلیک بی‌معطلی: پیام در حال نوشتن مدام بلندتر می‌شه و «ثابت» نیست
  // (تست دوره‌ای ۳۰ آبان روی WebKit: کلیک منتظر ثابت شدن موند تا نوشتن تموم شد و پیام عوض شد)
  await sheet.locator('.ga-in').fill('تمرین قطبی چیه');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-typing')).toBeVisible();
  await expect(sheet.locator('.ga-caret')).toBeVisible();
  await sheet.locator('[data-ga-skipanim]').click({ force: true });
  await expect(sheet.locator('.ga-caret')).toHaveCount(0);
  await expect(sheet.locator('.ga-bot').last()).toContainText('۸۰');
  // راهنمای دسته: سؤال کلی همه‌ی بخش‌ها رو با «توضیح کامل» نشون می‌ده؛ بعد از پاسخ، سؤال‌های مرتبط
  await sheet.locator('.ga-in').fill('ریکاوری شامل چه چیزهایی میشه؟');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-caret')).toHaveCount(0);
  const guide = sheet.locator('.ga-bot').last();
  await expect(guide.locator('.ga-guide li')).toHaveCount(10);
  await expect(guide.locator('.ga-guide li').first()).toContainText('خواب');
  await guide.locator('.ga-more').nth(5).click();
  await expect(sheet.locator('.ga-caret')).toHaveCount(0);
  await expect(sheet.locator('.ga-bot').last()).toContainText('ماساژ');
  await expect(sheet.locator('.ga-bot').last().locator('.ga-rel')).toBeVisible();
  await expect(sheet.locator('.ga-bot').last().locator('.ga-chip')).toHaveCount(3);
  // پاسخ شخصی: پیس ایزی خود کاربر (عدد از برنامه، نه جای‌نگهدار)
  await sheet.locator('.ga-in').fill('پیس ایزیم چنده؟');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-caret')).toHaveCount(0);
  const ans = sheet.locator('.ga-bot').last();
  await expect(ans).toContainText('ایزی');
  await expect(ans).not.toContainText('{');
  // بازخورد منفی → ارسال برای تیم فقط بعد از تیک رضایت
  await ans.locator('[data-ga-fb="n"]').click();
  await ans.locator('[data-ga-team]').click();
  await expect(ans.locator('[data-ga-save]')).toBeDisabled();
  await ans.locator('label:has([data-ga-ack])').click();
  await ans.locator('[data-ga-save]').click();
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('gaam-assistant')));
  expect(st.queue.length).toBe(1);
  expect(st.queue[0].q).toBe('پیس ایزیم چنده؟');
  // فقط سؤال، پاسخ، شناسه‌ی مدخل و تاریخ؛ بدون اسم یا داده‌ی تمرین
  expect(Object.keys(st.queue[0]).sort()).toEqual(['a', 'fb', 'id', 'kind', 'q', 't']);
  expect(JSON.stringify(st)).not.toContain('آزمایشی');
  // پاسخ‌های متناسب با خود کاربر: هدف، این هفته و نوع تمرین‌های سطحش (داده از برنامه، نه جای‌نگهدار)
  await sheet.locator('.ga-in').fill('تا مسابقه ام چند روز مونده');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-caret')).toHaveCount(0);
  await expect(sheet.locator('.ga-bot').last()).toContainText('۱۰ کیلومتر');
  await expect(sheet.locator('.ga-bot').last()).toContainText('روز مونده');
  await sheet.locator('.ga-in').fill('این هفته چند کیلومتر باید بدوم');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-caret')).toHaveCount(0);
  await expect(sheet.locator('.ga-bot').last()).toContainText('جلسه');
  await sheet.locator('.ga-in').fill('چرا تو برنامه ام اینتروال نیست');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-caret')).toHaveCount(0);
  await expect(sheet.locator('.ga-bot').last()).toContainText('برای سطح تو');
  await expect(sheet.locator('.ga-bot').last()).not.toContainText('{');
  // نشونه‌ی جدی: هشدار ثابت و پیوند ثبت درد
  await sheet.locator('.ga-in').fill('زانوم ورم کرده و تو استراحت هم درد داره');
  await sheet.locator('.ga-send').click();
  // هشدار فوری بدون مکث «در حال نوشتن» نشون داده می‌شه
  await expect(sheet.locator('.ga-typing')).toHaveCount(0);
  await expect(sheet.locator('.ga-urgent').last()).toContainText('متوقف کن');
  await expect(sheet.locator('.ga-urgent').last().locator('a[href="#health"]')).toBeVisible();
  // گزارش درد: اول سؤال‌های معاینه (کجا، چطور، چند وقته، نشونه‌های هشدار)، بعد پاسخ با خلاصه
  await sheet.locator('.ga-in').fill('زانوم درد میکنه');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-bot').last()).toContainText('کجای زانو');
  await sheet.locator('.ga-bot').last().locator('[data-ga-opt="knee-front"]').click();
  await expect(sheet.locator('.ga-bot').last()).toContainText('چطور شروع شد');
  // گزینه‌های سؤال قبلی دیگه فعال نیستن
  await expect(sheet.locator('[data-ga-opt="knee-front"]')).toHaveCount(0);
  await sheet.locator('.ga-bot').last().locator('[data-ga-opt="gradual"]').click();
  // جواب نوشتاری هم فهمیده می‌شه
  await sheet.locator('.ga-in').fill('سه هفته‌ست');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-bot').last()).toContainText('ورم');
  await sheet.locator('.ga-bot').last().locator('[data-ga-opt="no"]').click();
  const fin = sheet.locator('.ga-bot').last();
  await expect(fin).toContainText('خلاصه‌ی چیزی که گفتی: درد جلوی زانو');
  await expect(fin.locator('a[href="#checkin"]')).toBeVisible();
  await expect(fin.locator('[data-ga-fb="y"]')).toBeVisible();
  // نشونه‌ی هشدار وسط گفت‌وگو: هشدار
  await sheet.locator('.ga-in').fill('درد دارم');
  await sheet.locator('.ga-send').click();
  await sheet.locator('.ga-bot').last().locator('[data-ga-opt="heel"]').click();
  await sheet.locator('.ga-bot').last().locator('[data-ga-opt="sudden"]').click();
  await expect(sheet.locator('.ga-bot').last()).toHaveClass(/ga-urgent/);
  // خارج از حوزه
  await sheet.locator('.ga-in').fill('بهترین گوشی برای عکاسی چیه');
  await sheet.locator('.ga-send').click();
  await expect(sheet.locator('.ga-bot').last()).toContainText('خارج از تخصص');
  // پیوند مطلب، گفت‌وگو رو می‌بنده و صفحه رو باز می‌کنه
  await sheet.locator('.ga-in').fill('تیپر یعنی چی');
  await sheet.locator('.ga-send').click();
  await sheet.locator('.ga-bot').last().locator('.ga-link').first().click();
  await expect(page.locator('#ga-chat')).toHaveCount(0);
  await expect(page).toHaveURL(/#guide|#race|#learn/);
  // دستیار فقط کلید خودش رو می‌نویسه
  const keys = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.indexOf('assistant') >= 0));
  expect(keys).toEqual(['gaam-assistant']);
  // خاموش کردن از تنظیمات › آزمایشی: تب پنهان و نوار پایین ۴تایی؛ روشن کردن دوباره
  await page.evaluate(() => { location.hash = '#settings'; });
  await page.locator('#set-lab').evaluate((d) => { d.open = true; });
  // صفحه‌ی مدیریت پنهانه؛ ۵ بار زدن روی عنوان «آزمایشی» نشونش می‌ده (بازبینی ۱۲، UX-07)
  await expect(page.locator('[data-ga-admin]')).toHaveCount(0);
  await expect(page.locator('#set-lab > summary')).toContainText('روشن');
  for (let i = 0; i < 5; i++) await page.locator('#set-lab > summary').click();
  await page.locator('#set-lab').evaluate((d) => { d.open = true; });
  await expect(page.locator('[data-ga-admin]')).toBeVisible();
  await page.locator('label:has(#ga-toggle)').click();
  await expect(page.locator('#ga-btn')).toBeHidden();
  await expect(page.locator('#tabbar a:visible')).toHaveCount(4);
  await page.locator('#set-lab').evaluate((d) => { d.open = true; });
  await page.locator('label:has(#ga-toggle)').click();
  await expect(page.locator('#ga-btn')).toBeVisible();
});

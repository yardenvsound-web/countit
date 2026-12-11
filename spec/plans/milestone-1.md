# תוכנית: Milestone 1 — Walking Skeleton

מקורות: `MILESTONES.md` (Milestone 1), `ARCHITECTURE.md`, `DESIGN.md` (Style Guide), `tech-stack.md`.
מצב פתיחה: בתיקייה אין עדיין קוד ואין repo של git. יש רק `spec/`, `CLAUDE.md` ו-`.gitignore`.

## המטרה
התשתית רצה מקצה לקצה, בלי אף פיצ'ר: אתר סטטי ב-GitHub Pages, מסד Supabase עם שבע הטבלאות, הרשאות ונתוני דמה, ופונקציית Vercel שמחזירה `{ "ok": true }`. דף בדיקה זמני מוכיח ששלושתם מדברים זה עם זה.

## מה לא נכנס
אין מסך כניסה עובד, אין רשימת מוצרים אמיתית, אין Realtime, אין Storage ללוגו. הדפים הם שלד ריק בלבד.

---

## 1. קבצים ליצור

מבנה לפי `ARCHITECTURE.md` סעיף 7. קבצים שתוכנם שייך ל-Milestone מאוחר יותר נוצרים כ-stub עם הערה אחת באנגלית (`// Implemented in Milestone N`).

| קובץ | תוכן ב-Milestone 1 |
|---|---|
| `index.html` | שלד: `<html lang="he" dir="rtl">`, viewport, Google Fonts, `css/style.css`, כותרת H1 "כניסה לעסק" ושורת "Countit - ספירת מלאי משותפת". בלי טופס עובד |
| `products.html` | שלד: H1 "רשימת המוצרים" |
| `new-product.html` | שלד: H1 "הוספת מוצר חדש לעסק" |
| `admin.html` | שלד: H1 "ניהול העסק" |
| `status.html` | **דף בדיקה זמני** (יימחק ב-Milestone 2): שתי שורות סטטוס, "Supabase: מחובר / לא מחובר" ו-"Vercel: מחובר / לא מחובר" |
| `css/style.css` | RTL, מובייל קודם, משתני CSS לכל צבעי ה-Style Guide, גופנים Heebo (500, 700) ו-Assistant (400), סולם הטיפוגרפיה (H1 32/40 ... Caption 12/18), רקע `#F6FAF9`, טקסט Navy, ריווח 8pt, עמודה ממורכזת במחשב (max-width), כפתור ראשי / משני בסיסיים |
| `js/config.js` | `SUPABASE_URL`, `SUPABASE_ANON_KEY` (המפתח הציבורי בלבד), `API_BASE_URL` (כתובת פרויקט ה-Vercel) |
| `js/supabase.js` | יצירת הלקוח מ-supabase-js v2 (ESM מ-CDN jsDelivr) וייצוא שלו |
| `js/status.js` | הלוגיקה של דף הבדיקה (ראו סעיף 4) |
| `js/auth.js`, `js/products.js`, `js/new-product.js`, `js/admin.js`, `js/summary.js`, `js/import.js` | stub |
| `api/employees.js` | פונקציית Vercel (ראו סעיף 3) |
| `db/schema.sql` | שבע הטבלאות (ראו סעיף 2) |
| `db/policies.sql` | פונקציות העזר, הפעלת RLS והרשאות (ראו סעיף 2) |
| `db/seed.sql` | נתוני דמה (ראו סעיף 2) |
| `package.json` | `{ "name": "countit", "private": true, "type": "module" }`. בלי תלויות בשלב הזה |
| `.env.example` | שמות המשתנים של הפונקציה, בלי ערכים: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN`. מועתק פעם אחת ל-`.env` |
| `README.md` | בשלב הזה: מה הפרויקט, איך מריצים מקומית, ואיך מריצים את קובצי ה-SQL. (הוראות פתיחת עסק חדש — Milestone 2) |

`data/units.json` **לא** נוצר עכשיו: רשימת יחידות המידה המלאה לא מוגדרת ב-spec (DESIGN ו-ARCHITECTURE נותנים רק דוגמאות), והיא נדרשת רק ב-Milestone 3. נשאל עליה אז.

בסיום ה-Milestone מעדכנים ב-`CLAUDE.md` את "פקודות הרצה": הרצה — `python3 -m http.server 8000` (ופתיחת `http://localhost:8000`), בדיקות — אין.

---

## 2. מסד הנתונים (Supabase)

### `db/schema.sql`
- הפעלת `pgcrypto` (ל-`gen_random_uuid()` ולהצפנת סיסמאות הדמה).
- הטבלאות בדיוק לפי `ARCHITECTURE.md` סעיף 2, בסדר הזה: `businesses` (עם `current_count_id` ריק מותר, בלי FK בשלב הראשון) ← `profiles` ← `products` ← `product_prices` ← `counts` ← `count_items` ← `count_entries`, ואז `ALTER TABLE businesses ADD FOREIGN KEY (current_count_id) REFERENCES counts(id)` (קשר מעגלי).
- אילוצים: `businesses.slug` ייחודי; `profiles` ייחודי על `(business_id, username)`; `profiles.role` רק `owner` / `employee`; `counts.source` רק `manual` / `import`; `count_items` מפתח `(count_id, product_id)`; `product_prices` מפתח `product_id`.
- ברירות מחדל: `is_active = true`, `is_blocked = false`, `show_prices_to_employees = false`, `version = 1`, `source = 'manual'`, `created_at / updated_at = now()`.
- טריגר שמעדכן `updated_at` ב-`products`, `product_prices` ו-`count_items`.
- אינדקסים על `business_id` בכל טבלה, ועל `(count_id, user_id)` ב-`count_entries` (לספירת "כמה כל עובד ספר").
- **אין** ייחודיות על שם מוצר בעסק: ה-PRD מתיר "להקים בכל זאת".

### `db/policies.sql`
- פונקציות עזר `my_business_id()` ו-`is_owner()`: `SECURITY DEFINER`, `STABLE`, `search_path` קבוע, קוראות מ-`profiles` לפי `auth.uid()` ורק אם `is_active = true`.
- `ENABLE ROW LEVEL SECURITY` בכל שבע הטבלאות.
- `REVOKE ALL` מהתפקיד `anon` בכל הטבלאות (אורח לא מחובר לא קורא כלום).
- מדיניות לפי הטבלה ב-`ARCHITECTURE.md` סעיף 3:

| טבלה | קריאה | הוספה | עדכון |
|---|---|---|---|
| businesses | `id = my_business_id()` | אין | בעל העסק בלבד. הגבלת העמודות בהרשאת עמודות: `GRANT UPDATE (name, logo_path, current_count_id, show_prices_to_employees)` |
| profiles | `business_id = my_business_id()` | אין (רק service_role) | אין |
| products | העסק שלי | העסק שלי, `created_by = auth.uid()`, `is_blocked = false` | שתי מדיניות: בעל העסק — תמיד בעסק שלו; עובד — `is_blocked = false` גם לפני וגם אחרי |
| product_prices | בעל העסק, או עובד כש-`show_prices_to_employees = true` בעסק שלו | בעל העסק | בעל העסק |
| counts | העסק שלי | בעל העסק, בעסק שלו | אין |
| count_items | העסק שלי | העסק שלי, `count_id` = הספירה הנוכחית של העסק, המוצר לא חסום | אותו תנאי |
| count_entries | העסק שלי | העסק שלי, `user_id = auth.uid()` | אין |

- אין מדיניות מחיקה באף טבלה, כך שמחיקה חסומה לכולם.

### `db/seed.sql`
נתוני דמה בלבד, עם מזהים קבועים (UUID קבועים) ו-`ON CONFLICT DO NOTHING`, כך שהרצה חוזרת לא יוצרת כפילויות ולא מוחקת כלום.
- **שני עסקי דמה** (ראו "החלטות" למטה): "סופר מרקט אליהו" (`eliyahu`) ועסק שני (`carmel`).
- בכל עסק: בעל עסק אחד ו-3 עובדים. המשתמשים נוצרים ישירות ב-`auth.users` וב-`auth.identities` עם המייל הפנימי `<username>@<slug>.countit.local`, מאושרים מראש, וסיסמה מוצפנת ב-`crypt()`. סיסמת הדמה כתובה בהערה בראש הקובץ בלבד.
- שורה ב-`profiles` לכל משתמש.
- לפחות 10 מוצרים בכל עסק (כולל כמה עם "חלב" בשם, לבדיקה של Milestone 3, ומוצר אחד חסום), עם מחירים לחלק מהם.
- שתי ספירות בכל עסק: קודמת (לפני שבועיים) ונוכחית, ו-`current_count_id` מצביע על הנוכחית.
- `count_items` ו-`count_entries` תואמים זה לזה בשתי הספירות (סכום ההוספות = הכמות), מכמה עובדים שונים.

### איך מריצים את ה-SQL
סדר: `schema.sql` ← `policies.sql` ← `seed.sql`, על פרויקט ה-Supabase היחיד (ARCHITECTURE לא מגדיר מסד Production נפרד).
אם מחבר ה-Supabase זמין בסשן — אני מריץ ובודק דרכו. אחרת — אתה מדביק כל קובץ ב-SQL Editor שבדשבורד, ואני מדריך צעד אחר צעד.

---

## 3. `api/employees.js` (Vercel)
- `export default function handler(req, res)` (ESM, בזכות `"type": "module"`).
- **CORS:** קורא את `ALLOWED_ORIGIN` (רשימה מופרדת בפסיקים, כדי לאפשר גם את כתובת ה-GitHub Pages וגם `http://localhost:8000` לבדיקה מקומית). אם ה-Origin של הבקשה ברשימה — מחזיר אותו ב-`Access-Control-Allow-Origin`, עם `Vary: Origin`, `Allow-Methods: POST, OPTIONS`, `Allow-Headers: Authorization, Content-Type`.
- `OPTIONS` ← 204. `POST` ← 200 `{ "ok": true }`. כל שיטה אחרת ← 405 `{ "ok": false, "error": "שיטה לא נתמכת" }`.
- בשלב הזה לא נוגעת ב-Supabase ולא קוראת את `SUPABASE_SERVICE_ROLE_KEY`.

---

## 4. דף הבדיקה `status.html`
- **Supabase:** קריאת רשת אמיתית ל-`<SUPABASE_URL>/auth/v1/health` עם כותרת `apikey` = המפתח הציבורי. תשובה 200 ← "Supabase: מחובר".
- **Vercel:** `POST` אמיתי ל-`<API_BASE_URL>/api/employees` עם JSON ריק (הדפדפן שולח קודם OPTIONS, כך שגם CORS נבדק). תשובה `{ "ok": true }` ← "Vercel: מחובר".
- כשל ← "לא מחובר" באדום (Error Red) עם אייקון, וסיבה קצרה. הצלחה ← סימן V ו-Teal. מצב לא מועבר בצבע בלבד.

---

## 5. סדר העבודה

**שלב א' — קוד מקומי (בלי חשבונות):**
1. יצירת כל הקבצים מסעיף 1, ה-CSS וה-SQL.
2. הרצה מקומית (`python3 -m http.server 8000`) ובדיקה בדפדפן במידות טלפון ומחשב: עברית, RTL, גופנים נטענים.
3. בדיקת הפונקציה מקומית עם סקריפט בדיקה זמני (מחוץ לפרויקט): OPTIONS ← 204 עם כותרות CORS, POST ← `{ "ok": true }`, GET ← 405.

**שלב ב' — Supabase (אתה פותח את החשבון והפרויקט, אני מדריך):**
4. אתה יוצר פרויקט Supabase ושולח לי את כתובת הפרויקט ואת המפתח הציבורי (anon / publishable — הוא ציבורי מעצם הגדרתו). אני שם אותם ב-`js/config.js`.
5. הרצת שלושת קובצי ה-SQL ובדיקה: שבע טבלאות, RLS פעיל בכולן, מספרי השורות בנתוני הדמה, ובדיקה ש-`anon` לא מקבל שורות.
6. `status.html` מקומית ← "Supabase: מחובר".

**שלב ג' — GitHub ו-Vercel (דורש push — אעצור ואבקש אישור):**
7. אתה יוצר repo ריק ב-GitHub ושולח לי את הכתובת. אחרי אישורך: `git init`, commit ראשון, חיבור ל-repo ו-push.
8. אתה מפעיל GitHub Pages (ענף `main`, תיקיית השורש) — אני מדריך.
9. אתה מחבר את ה-repo ל-Vercel (Framework: Other) ומגדיר את שלושת משתני הסביבה: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `ALLOWED_ORIGIN` — אני מדריך.
10. אני מעדכן את `API_BASE_URL` ב-`js/config.js`, ואחרי אישורך עוד push.
11. בדיקת `status.html` באתר החי: שני הסטטוסים "מחובר".

**שלב ד' — בדיקה מול תנאי ההשלמה, ADRs, וסימון 🟡.**

---

## 6. ADRs שיתועדו ב-ARCHITECTURE.md במהלך הבנייה
- משתמשי הדמה נוצרים ישירות ב-`auth.users` מתוך `seed.sql` (ולא דרך הפונקציה, שעוד לא קיימת), כדי ש-seed יהיה קובץ אחד שרץ ב-SQL Editor.
- `API_BASE_URL` ב-`js/config.js`, כי האתר (GitHub Pages) והפונקציה (Vercel) בכתובות שונות.
- `ALLOWED_ORIGIN` כרשימה מופרדת בפסיקים, כדי לאפשר בדיקה מקומית.
- הגבלת עדכון `businesses` לעמודות מסוימות דרך הרשאת עמודות, כי RLS עובד על שורות בלבד.

---

## 7. בדיקה מול Definition of Done

| תנאי | איך בודקים |
|---|---|
| כתובת ה-GitHub Pages נפתחת בטלפון ובמחשב, בעברית ומימין לשמאל | פתיחה בדפדפן במידת טלפון (375px) ובמידת מחשב; בדיקה ש-`dir="rtl"` והגופנים Heebo / Assistant נטענו |
| דף בדיקה זמני מציג "Supabase: מחובר" ו-"Vercel: מחובר" אחרי קריאה אמיתית | `status.html` באתר החי, ובדיקה בלשונית הרשת שהקריאות יצאו באמת |
| שבע הטבלאות עם נתוני הדמה, ו-RLS פעיל בכולן | שאילתה על `pg_tables.rowsecurity` וספירת שורות בכל טבלה; וגם מבט בדשבורד |
| חיפוש בריפו לא מוצא את מפתח ה-service_role | חיפוש בכל קובצי הריפו (כולל היסטוריית git) אחרי `sb_secret_` ואחרי JWT עם `service_role`. `.env` ב-`.gitignore` |

---

## החלטות
**שני עסקי דמה ב-`seed.sql`** (הוחלט ב-10.12.2026). `MILESTONES.md` ביקש שניים ו-`ARCHITECTURE.md` ("נתוני דוגמה") כתב אחד; נבחרו שניים, כי Milestone 2 בודק שמשתמש של עסק א' לא רואה שורות של עסק ב'.

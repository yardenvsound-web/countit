# Countit

ספירת מלאי משותפת לעסקים קטנים ובינוניים. אתר סטטי (HTML, CSS, JavaScript) ב-GitHub Pages, נתונים ב-Supabase, ופונקציה אחת ב-Vercel.
המסמכים המלאים ב-`spec/`.

## הרצה מקומית
```bash
python3 dev/server.py
```
ואז לפתוח `http://localhost:8000/index.html?b=eliyahu` (קישור הכניסה של עסק דמה).

### הפונקציה של העובדים, מקומית
כשהאתר נפתח מ-`localhost`, הוספה ומחיקה של עובדים פונות לשרת מקומי ולא ל-Vercel (`js/config.js`). להרצה, מתיקיית הפרויקט:
```bash
npm install
node --env-file=.env dev/api-server.js
```
ב-`.env` צריכים להיות מלאים `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (של פרויקט ה-Development) ו-`ALLOWED_ORIGIN` שכולל `http://localhost:8000`. השרת עונה ב-`http://localhost:3000/api/employees`.

## הגדרות
- `js/config.js`: כתובת פרויקט Supabase, המפתח הציבורי (anon / publishable) וכתובת פרויקט ה-Vercel. רק ערכים ציבוריים.
- משתני הסביבה של הפונקציה (`api/employees.js`) מוגדרים ב-Vercel, ולהרצה מקומית ב-`.env`. הרשימה ב-`.env.example`. מפתח ה-service_role לעולם לא נכנס לריפו.
- עובדים מוסיפים, מוחקים ומשנים להם סיסמה מתוך "ניהול העסק" (בעל העסק בלבד). מחיקה משביתה את העובד וחוסמת את הכניסה שלו; השם נשאר בהיסטוריה.

## מסד הנתונים
ב-SQL Editor של Supabase, לפי הסדר:
1. `db/schema.sql`: הטבלאות.
2. `db/policies.sql`: פונקציות העזר והרשאות הטבלה (RLS).
3. `db/categories.sql`: סוג העסק, טבלת הקטגוריות והרשאותיה, והפונקציה לשינוי שם קטגוריה (Milestone 7).
4. `db/product-fields.sql`: שדות המוצר שבעל העסק מגדיר, והערכים שלהם במוצרים (Milestone 10, ADR-42).
5. `db/signup.sql`: הפונקציה שפותחת עסק אחרי אישור מייל בהרשמה עצמית.
6. `db/storage.sql`: מקום אחסון ללוגו של העסק, והרשאות (רק בעל העסק מעלה).
7. `db/branding.sql`: שם ולוגו העסק במסך הכניסה, לפי קוד העסק בקישור (Milestone 8, ADR-35).
8. `db/realtime.sql`: עדכון בלייב של כמויות ומוצרים במסכים הפתוחים (Milestone 9, ADR-39).
9. `db/performance.sql`: מדיניות אבטחה מהירה לעסק גדול (ADR-38).
10. `db/seed.sql`: נתוני דמה (שני עסקים, בעל עסק ו-3 עובדים בכל אחד). פרטי משתמשי הדמה בהערה בראש הקובץ.

### גיבוי לפני שינוי במסד
המסד משותף לעסקי הדמה ולעסקים האמיתיים (ADR-28), ובתוכנית החינמית אין גיבוי אוטומטי. לפני כל שינוי במבנה המסד מריצים מתיקיית הפרויקט:
```bash
node --env-file=.env dev/backup.js
```
הסקריפט רק קורא. הוא שומר את כל הטבלאות כקובצי JSON ב-`backups/<תאריך-שעה>/` (התיקייה לא עולה ל-GitHub) ומדפיס כמה שורות יש בכל טבלה. אחרי השינוי מריצים `node --env-file=.env dev/backup.js --counts` ומשווים את המספרים.

## משתמשי הדמה
הסיסמה של כל משתמשי הדמה כתובה בהערה בראש `db/seed.sql`.

| עסק | קישור כניסה | בעל העסק | עובדים |
|---|---|---|---|
| סופר מרקט אליהו | `index.html?b=eliyahu` | `eliyahu` | `yossi`, `dani`, `sara` |
| מאפיית הכרמל | `index.html?b=carmel` | `rina` | `avi`, `noa`, `omer` |

## פתיחת עסק חדש
בעל העסק פותח את העסק בעצמו:
1. במסך הכניסה לוחצים "פתיחת עסק חדש" (`signup.html`), וממלאים שם העסק, סוג העסק (רשות), שם, מייל וסיסמה (8 תווים לפחות).
2. מגיע מייל אישור. לחיצה על הקישור פותחת את העסק (קוד עסק אקראי, בעל עסק וספירה ראשונה) ומכניסה ישר ל"ניהול העסק".
3. שם מופיעים קוד העסק וקישור הכניסה לעובדים, עם כפתור העתקה.
4. בפעמים הבאות בעל העסק נכנס עם המייל והסיסמה, בלי קוד עסק.
5. בכניסה הראשונה ל"ניהול העסק" נכתבת רשימת הקטגוריות המוכנה של סוג העסק (`data/business-types.json`). סוג "אחר" לא מקבל רשימה.

## ייבוא וייצוא Excel (בעל העסק, "ניהול העסק" ← "ייבוא וייצוא")
- **הורדת תבנית ייבוא:** קובץ xlsx ריק עם העמודות הנכונות, ורשימות נפתחות של הקטגוריות והיחידות של העסק.
- **ייבוא מוצרים מקובץ Excel:** xlsx או csv, עד 1,000 שורות. נקרא הגיליון "מוצרים" (או הגיליון עם העמודה "שם מוצר"). אחרי תצוגה מקדימה, הייבוא יוצר את המוצרים החדשים, המחירים, יחידות המידה, הקטגוריות החדשות, וספירה מסוג "ייבוא" עם הכמויות. כשמתחילים לספור לוחצים "התחל ספירה מחדש".
- **ייצוא ספירה ל-Excel:** בוחרים ספירה, ומורד קובץ עם כל המוצרים, ועוד גיליון סיכום לפי קבוצה. אפשר לייבא אותו חזרה.
- הקבצים נקראים ונבנים בדפדפן בלבד, ולא נשמרים בשום מקום.

### הגדרות Supabase להרשמה (פעם אחת, בדשבורד)
- **Authentication ← Sign In / Providers:** "Allow new users to sign up" פעיל, ו-"Confirm email" פעיל.
- **Authentication ← URL Configuration:** Site URL = `https://yardenvsound-web.github.io/countit/`. ב-Redirect URLs: `https://yardenvsound-web.github.io/countit/**` ו-`http://localhost:8000/**`.
- **Authentication ← Emails ← Confirm signup:** תבנית בעברית עם הקישור `{{ .ConfirmationURL }}`. Supabase מאפשר לערוך את התבנית רק אחרי חיבור שירות שליחת מיילים (SMTP, הצעד הבא). עד אז נשלח מייל האישור הרגיל באנגלית, והוא עובד.
- **צעד פתוח לפני עסקים אמיתיים — שירות שליחת מיילים (SMTP):** שירות המיילים המובנה של Supabase שולח רק לכתובות של חברי הצוות בפרויקט, ועד כמה מיילים בשעה. לפני שעסקים אמיתיים נרשמים מחברים שירות כמו Resend (דורש דומיין מאומת) ב-Authentication ← Emails ← SMTP Settings. המפתח שלו נשמר רק בדשבורד, לא בריפו.

## פתיחה ידנית (חלופה)
מפעיל המערכת יכול עדיין לפתוח עסק ובעל עסק ידנית, בדשבורד של Supabase. בעל עסק כזה נכנס עם שם משתמש וקוד עסק, כמו עובד.

**1. בוחרים קוד עסק ושם משתמש לבעל העסק**
- קוד עסק: אותיות קטנות באנגלית, ספרות ומקף בלבד, ולא קיים כבר. למשל `pizza-haifa`.
- שם משתמש: אותיות קטנות באנגלית וספרות. למשל `moshe`.
- המייל הפנימי של המשתמש הוא `<שם משתמש>@<קוד עסק>.countit.local`. למשל `moshe@pizza-haifa.countit.local`. המייל לא אמיתי, ואף אחד לא מקבל אליו הודעות.

**2. SQL Editor: יוצרים את העסק**
```sql
insert into public.businesses (slug, name) values ('pizza-haifa', 'פיצה חיפה');
```

**3. Authentication ← Users ← Add user ← Create new user**
- Email: המייל הפנימי מצעד 1.
- Password: הסיסמה של בעל העסק.
- מסמנים **Auto Confirm User**, ולוחצים Create user.

**4. SQL Editor: מחברים את המשתמש לעסק ופותחים ספירה ראשונה**
מחליפים את שלושת הערכים בשורות `values`, ומריצים הכל יחד:
```sql
with input as (
  select 'pizza-haifa' as slug,   -- קוד העסק
         'moshe'       as username, -- שם המשתמש
         'משה'         as display_name -- השם שיופיע באפליקציה
),
owner as (
  insert into public.profiles (id, business_id, username, display_name, role)
  select u.id, b.id, i.username, i.display_name, 'owner'
  from input i
  join public.businesses b on b.slug = i.slug
  join auth.users u on u.email = i.username || '@' || i.slug || '.countit.local'
  returning id, business_id
),
first_count as (
  insert into public.counts (business_id, started_by, source)
  select business_id, id, 'manual' from owner
  returning id, business_id
)
update public.businesses b
set current_count_id = fc.id
from first_count fc
where b.id = fc.business_id
returning b.slug, b.name, b.current_count_id;
```
אם התוצאה ריקה, קוד העסק או המייל מצעד 3 לא תואמים. בודקים אותם ומריצים שוב.

**קטגוריות לעסק שנפתח ידנית (רשות)**
עסק שנפתח ידנית לא מקבל סוג עסק ולא רשימת קטגוריות. כדי לתת לו רשימה משלו, מריצים ב-SQL Editor קובץ קטגוריות ללקוח (לדוגמה `clients/<קוד>/categories.sql`: קבוצה, שם וסדר לכל קטגוריה) **לפני** הכניסה הראשונה של בעל העסק. בעל העסק יכול אחר כך לערוך אותה בכרטיס "קטגוריות" ב"ניהול העסק".

**5. שולחים לבעל העסק את קישור הכניסה**
`<כתובת האתר>/index.html?b=pizza-haifa`, יחד עם שם המשתמש והסיסמה.

**6. בודקים**
פותחים את הקישור ונכנסים. בסרגל העליון מופיעים שם העסק ו"שלום, [שם] (בעל העסק)", ובתפריט יש "ניהול העסק".

## שליחת מיילים
מייל האישור בהרשמה נשלח דרך Resend מהדומיין `yardenvapps.com` (פרטים ב-ADR-27 ב-`spec/ARCHITECTURE.md`). התבנית בעברית ב-`email/confirm-signup.html`; אחרי שינוי בה, מדביקים אותה מחדש ב-Supabase: Authentication ← Emails ← Templates ← Confirm signup.

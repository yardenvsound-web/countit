# Countit

ספירת מלאי משותפת לעסקים קטנים ובינוניים. אתר סטטי (HTML, CSS, JavaScript) ב-GitHub Pages, נתונים ב-Supabase, ופונקציה אחת ב-Vercel.
המסמכים המלאים ב-`spec/`.

## הרצה מקומית
```bash
python3 -m http.server 8000
```
ואז לפתוח `http://localhost:8000/index.html?b=eliyahu` (קישור הכניסה של עסק דמה).

## הגדרות
- `js/config.js`: כתובת פרויקט Supabase, המפתח הציבורי (anon / publishable) וכתובת פרויקט ה-Vercel. רק ערכים ציבוריים.
- משתני הסביבה של הפונקציה (`api/employees.js`) מוגדרים ב-Vercel בלבד. הרשימה ב-`.env.example`. מפתח ה-service_role לעולם לא נכנס לריפו.

## מסד הנתונים
ב-SQL Editor של Supabase, לפי הסדר:
1. `db/schema.sql`: הטבלאות.
2. `db/policies.sql`: פונקציות העזר והרשאות הטבלה (RLS).
3. `db/seed.sql`: נתוני דמה (שני עסקים, בעל עסק ו-3 עובדים בכל אחד). פרטי משתמשי הדמה בהערה בראש הקובץ.

## משתמשי הדמה
הסיסמה של כל משתמשי הדמה כתובה בהערה בראש `db/seed.sql`.

| עסק | קישור כניסה | בעל העסק | עובדים |
|---|---|---|---|
| סופר מרקט אליהו | `index.html?b=eliyahu` | `eliyahu` | `yossi`, `dani`, `sara` |
| מאפיית הכרמל | `index.html?b=carmel` | `rina` | `avi`, `noa`, `omer` |

## פתיחת עסק חדש
אין מסך הרשמה. מפעיל המערכת פותח עסק ובעל עסק ידנית, בדשבורד של Supabase. העובדים נוספים אחר כך על ידי בעל העסק.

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

**5. שולחים לבעל העסק את קישור הכניסה**
`<כתובת האתר>/index.html?b=pizza-haifa`, יחד עם שם המשתמש והסיסמה.

**6. בודקים**
פותחים את הקישור ונכנסים. בסרגל העליון מופיעים שם העסק ו"שלום, [שם] (בעל העסק)", ובתפריט יש "ניהול העסק".

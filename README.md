# Countit

ספירת מלאי משותפת לעסקים קטנים ובינוניים. אתר סטטי (HTML, CSS, JavaScript) ב-GitHub Pages, נתונים ב-Supabase, ופונקציה אחת ב-Vercel.
המסמכים המלאים ב-`spec/`.

## הרצה מקומית
```bash
python3 -m http.server 8000
```
ואז לפתוח `http://localhost:8000`. דף בדיקת החיבורים (זמני): `http://localhost:8000/status.html`.

## הגדרות
- `js/config.js`: כתובת פרויקט Supabase, המפתח הציבורי (anon / publishable) וכתובת פרויקט ה-Vercel. רק ערכים ציבוריים.
- משתני הסביבה של הפונקציה (`api/employees.js`) מוגדרים ב-Vercel בלבד. הרשימה ב-`.env.example`. מפתח ה-service_role לעולם לא נכנס לריפו.

## מסד הנתונים
ב-SQL Editor של Supabase, לפי הסדר:
1. `db/schema.sql`: הטבלאות.
2. `db/policies.sql`: פונקציות העזר והרשאות הטבלה (RLS).
3. `db/seed.sql`: נתוני דמה (שני עסקים, בעל עסק ו-3 עובדים בכל אחד). פרטי משתמשי הדמה בהערה בראש הקובץ.

## פתיחת עסק חדש
ההוראות ייכתבו ב-Milestone 2.

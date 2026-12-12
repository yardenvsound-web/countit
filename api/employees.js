// Vercel function: employee management (create / delete / set_password), owner only.
// Uses the service_role key from the environment; it never reaches the browser.
// The business is always taken from the caller's own profile, never from the request.
import { createClient } from "@supabase/supabase-js";

const MAX_BODY = 10 * 1024;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const USERNAME_RE = /^[a-z0-9._-]{2,30}$/;

function allowedOrigins() {
  return (process.env.ALLOWED_ORIGIN || "")
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
}

function applyCors(req, res) {
  const origin = req.headers.origin;
  if (origin && allowedOrigins().includes(origin)) {
    res.setHeader("Access-Control-Allow-Origin", origin);
  }
  res.setHeader("Vary", "Origin");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type");
  res.setHeader("Access-Control-Max-Age", "86400");
}

function send(res, status, payload) {
  res.statusCode = status;
  res.end(JSON.stringify(payload));
}

const fail = (res, status, error, field) =>
  send(res, status, field ? { ok: false, error, field } : { ok: false, error });

// Reads the JSON body ourselves (not Vercel's req.body), so the same code runs in dev/api-server.js
async function readJson(req) {
  if (req.body && typeof req.body === "object" && !Buffer.isBuffer(req.body)) return req.body;
  let raw = typeof req.body === "string" ? req.body : "";
  if (!raw) {
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > MAX_BODY) return null;
    }
  }
  if (raw.length > MAX_BODY) return null;
  try {
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : null;
  } catch {
    return null;
  }
}

const text = (value) => (typeof value === "string" ? value.trim() : "");

// Same rules as the browser form (js/admin.js). Returns [message, field] or null.
function validatePassword(password) {
  if (typeof password !== "string" || password.length < 8) return ["הסיסמה צריכה לפחות 8 תווים", "password"];
  if (password.length > 72) return ["הסיסמה ארוכה מדי (עד 72 תווים)", "password"];
  return null;
}

export function validateEmployee({ username, display_name, password }) {
  if (!display_name) return ["נא למלא שם תצוגה", "display_name"];
  if (display_name.length > 60) return ["שם התצוגה ארוך מדי (עד 60 תווים)", "display_name"];
  if (!username) return ["נא למלא שם משתמש", "username"];
  if (!USERNAME_RE.test(username)) {
    return ["שם משתמש: 2 עד 30 תווים, אותיות באנגלית, ספרות, נקודה, מקף או קו תחתון", "username"];
  }
  return validatePassword(password);
}

// Active employee of the owner's business, or null. Never reveals users of other businesses.
async function findEmployee(admin, owner, userId) {
  if (!UUID_RE.test(userId)) return null;
  const { data, error } = await admin.from("profiles")
    .select("id, role, is_active").eq("id", userId).eq("business_id", owner.business_id).maybeSingle();
  if (error) throw error;
  return data && data.role === "employee" ? data : null;
}

async function createEmployee(res, admin, owner, body) {
  const username = text(body.username).toLowerCase();
  const display_name = text(body.display_name);
  const password = body.password;
  const invalid = validateEmployee({ username, display_name, password });
  if (invalid) return fail(res, 400, invalid[0], invalid[1]);

  // Usernames stay taken after deletion: the inactive profile row keeps them
  const { data: taken, error: takenError } = await admin.from("profiles")
    .select("id").eq("business_id", owner.business_id).eq("username", username).maybeSingle();
  if (takenError) throw takenError;
  if (taken) return fail(res, 409, "שם המשתמש כבר קיים בעסק", "username");

  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email: `${username}@${owner.slug}.countit.local`,
    password,
    email_confirm: true, // no signup_business_name, so the sign-up trigger ignores this user
  });
  if (createError) {
    if (createError.code === "email_exists" || createError.status === 422) {
      return fail(res, 409, "שם המשתמש כבר קיים בעסק", "username");
    }
    throw createError;
  }

  const userId = created.user.id;
  const { error: profileError } = await admin.from("profiles").insert({
    id: userId, business_id: owner.business_id, username, display_name,
    role: "employee", is_active: true,
  });
  if (profileError) {
    // Do not leave an Auth user without a profile
    await admin.auth.admin.deleteUser(userId).catch((e) => console.error("rollback failed", e));
    if (profileError.code === "23505") return fail(res, 409, "שם המשתמש כבר קיים בעסק", "username");
    throw profileError;
  }

  return send(res, 200, { ok: true, employee: { id: userId, username, display_name } });
}

async function deleteEmployee(res, admin, owner, body) {
  const userId = text(body.user_id);
  if (!UUID_RE.test(userId)) return fail(res, 400, "בקשה לא תקינה");

  // Same answer for "other business" and "does not exist": nothing is revealed
  const target = await findEmployee(admin, owner, userId);
  if (!target) return fail(res, 404, "העובד לא נמצא");

  if (target.is_active) {
    const { error: updateError } = await admin.from("profiles")
      .update({ is_active: false }).eq("id", userId);
    if (updateError) throw updateError;
  }
  // Block sign-in for ~100 years. The row stays, so history keeps the name.
  const { error: banError } = await admin.auth.admin.updateUserById(userId, { ban_duration: "876000h" });
  if (banError) throw banError;

  return send(res, 200, { ok: true });
}

// The owner sets a new password for an active employee (no e-mail: employees have internal addresses)
async function setPassword(res, admin, owner, body) {
  const userId = text(body.user_id);
  if (!UUID_RE.test(userId)) return fail(res, 400, "בקשה לא תקינה");
  const invalid = validatePassword(body.password);
  if (invalid) return fail(res, 400, invalid[0], invalid[1]);

  const target = await findEmployee(admin, owner, userId);
  if (!target || !target.is_active) return fail(res, 404, "העובד לא נמצא");

  const { error } = await admin.auth.admin.updateUserById(userId, { password: body.password });
  if (error) throw error;
  return send(res, 200, { ok: true });
}

export default async function handler(req, res) {
  applyCors(req, res);

  if (req.method === "OPTIONS") {
    res.statusCode = 204;
    return res.end();
  }

  res.setHeader("Content-Type", "application/json; charset=utf-8");
  if (req.method !== "POST") return fail(res, 405, "שיטה לא נתמכת");

  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
    console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
    return fail(res, 500, "שגיאת שרת. נסו שוב מאוחר יותר");
  }

  try {
    const body = await readJson(req);
    if (!body) return fail(res, 400, "בקשה לא תקינה");

    const token = (req.headers.authorization || "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return fail(res, 401, "צריך להתחבר מחדש");

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: userData, error: userError } = await admin.auth.getUser(token);
    if (userError || !userData?.user) return fail(res, 401, "צריך להתחבר מחדש");

    const { data: profile, error: profileError } = await admin.from("profiles")
      .select("business_id, role, is_active, businesses(slug)")
      .eq("id", userData.user.id).maybeSingle();
    if (profileError) throw profileError;
    if (!profile || profile.role !== "owner" || !profile.is_active || !profile.businesses?.slug) {
      return fail(res, 403, "רק בעל העסק יכול לנהל עובדים");
    }
    const owner = { business_id: profile.business_id, slug: profile.businesses.slug };

    if (body.action === "create") return await createEmployee(res, admin, owner, body);
    if (body.action === "delete") return await deleteEmployee(res, admin, owner, body);
    if (body.action === "set_password") return await setPassword(res, admin, owner, body);
    return fail(res, 400, "בקשה לא תקינה");
  } catch (err) {
    console.error("employees error", err);
    return fail(res, 500, "הפעולה לא הצליחה. נסו שוב");
  }
}

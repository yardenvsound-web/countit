// Vercel cron function: once a day it runs one tiny read on the database, so the
// free Supabase project counts as active and is not paused after 7 idle days (ADR-29).
// Read-only: it counts businesses and returns no data.
import { createClient } from "@supabase/supabase-js";

export default async function handler(req, res) {
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  // When CRON_SECRET is set in Vercel, only Vercel's own cron call (which sends it) is accepted
  const secret = process.env.CRON_SECRET;
  if (secret && req.headers.authorization !== `Bearer ${secret}`) {
    res.statusCode = 401;
    return res.end(JSON.stringify({ ok: false }));
  }

  try {
    const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { error } = await admin.from("businesses").select("id", { count: "exact", head: true });
    if (error) throw error;
    res.statusCode = 200;
    res.end(JSON.stringify({ ok: true, at: new Date().toISOString() }));
  } catch (err) {
    console.error("keepalive failed:", err?.message || err);
    res.statusCode = 500;
    res.end(JSON.stringify({ ok: false }));
  }
}

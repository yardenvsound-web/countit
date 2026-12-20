// Read-only backup of all Countit tables to backups/<date-time>/<table>.json (kept on this computer only).
// Run from the project folder:  node --env-file=.env dev/backup.js
// Row counts only, no files:   node --env-file=.env dev/backup.js --counts
// Nightly (launchd, dev/nightly-backup.sh): --auto saves to backups/auto/<date-time>/ and keeps
// only the newest KEEP_AUTO there. Only folders inside backups/auto/ are ever deleted.
// Never writes to the database. Supabase Auth users are not included (managed by Supabase).
import { createClient } from "@supabase/supabase-js";
import { mkdirSync, writeFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";

// [table, order columns] — a stable order so paging does not skip or repeat rows
const TABLES = [
  ["businesses", ["id"]],
  ["profiles", ["id"]],
  ["products", ["id"]],
  ["product_prices", ["product_id"]],
  ["counts", ["id"]],
  ["count_items", ["count_id", "product_id"]],
  ["count_entries", ["id"]],
  ["categories", ["id"]], // exists from Milestone 7 on; skipped if missing
];
const PAGE = 1000;
const KEEP_AUTO = 14;

const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"].filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing in .env: ${missing.join(", ")}`);
  process.exit(1);
}

const countsOnly = process.argv.includes("--counts");
const auto = process.argv.includes("--auto");
const admin = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

function isMissingTable(error) {
  return error?.code === "42P01" || error?.code === "PGRST205";
}

async function readAll(table, order) {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    let query = admin.from(table).select("*");
    for (const column of order) query = query.order(column, { ascending: true });
    const { data, error } = await query.range(from, from + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

const stamp = new Date().toISOString().slice(0, 16).replace("T", "-").replace(":", "");
const autoRoot = join("backups", "auto");
const folder = auto ? join(autoRoot, stamp) : join("backups", stamp);
if (!countsOnly) mkdirSync(folder, { recursive: true });

let failed = false;
for (const [table, order] of TABLES) {
  try {
    if (countsOnly) {
      const { count, error } = await admin.from(table).select("*", { count: "exact", head: true });
      if (error) throw error;
      console.log(`${table.padEnd(16)} ${count}`);
      continue;
    }
    const rows = await readAll(table, order);
    writeFileSync(join(folder, `${table}.json`), JSON.stringify(rows, null, 1));
    console.log(`${table.padEnd(16)} ${rows.length}`);
  } catch (error) {
    if (isMissingTable(error)) {
      console.log(`${table.padEnd(16)} (no table yet)`);
      continue;
    }
    failed = true;
    console.error(`${table}: FAILED (${error.message || error.code})`);
  }
}

if (failed) {
  console.error("Backup incomplete.");
  process.exit(1);
}

// Nightly only, and only after a complete backup: keep the newest KEEP_AUTO folders in backups/auto/
if (auto) {
  const stamps = readdirSync(autoRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && /^\d{4}-\d{2}-\d{2}-\d{4}$/.test(entry.name))
    .map((entry) => entry.name)
    .sort();
  for (const old of stamps.slice(0, Math.max(0, stamps.length - KEEP_AUTO))) {
    rmSync(join(autoRoot, old), { recursive: true, force: true });
    console.log(`Removed old nightly backup ${old}`);
  }
}
console.log(countsOnly ? "Counts only, nothing saved." : `Saved to ${folder}/`);

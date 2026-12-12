// Local test server for the Vercel function (not deployed).
// Run from the project folder: node --env-file=.env dev/api-server.js
// The site on http://localhost:8000 calls it through API_BASE_URL in js/config.js.
import http from "node:http";
import handler from "../api/employees.js";

const PORT = 3000;
const missing = ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY", "ALLOWED_ORIGIN"]
  .filter((name) => !process.env[name]);
if (missing.length) {
  console.error(`Missing in .env: ${missing.join(", ")}`);
  process.exit(1);
}

http.createServer((req, res) => {
  if (new URL(req.url, "http://x").pathname !== "/api/employees") {
    res.statusCode = 404;
    return res.end();
  }
  handler(req, res);
}).listen(PORT, () => console.log(`Employees API on http://localhost:${PORT}/api/employees`));

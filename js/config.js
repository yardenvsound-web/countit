// Public configuration only. Never put secret keys (service_role / sb_secret_) in this file.
export const SUPABASE_URL = "https://fkzkcrwzpbjnpxfaqxys.supabase.co";
export const SUPABASE_ANON_KEY = "sb_publishable_4Kk4DwaOdl-tGnGE92k5Sg_p84WiWq4"; // public publishable key

// Vercel production URL. On a local copy of the site, the local test server (dev/api-server.js) is used.
const IS_LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
export const API_BASE_URL = IS_LOCAL ? "http://localhost:3000" : "https://countit-delta.vercel.app";

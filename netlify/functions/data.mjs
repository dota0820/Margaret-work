import { getStore } from "@netlify/blobs";
import { isAuthed, json, unauthorized } from "../lib/auth.mjs";

// GET /api/data?k=<key>  -> {exists, data}
// PUT /api/data?k=<key>  body JSON -> saves it
// Keys come from the pages (e.g. "claim-2026-11", "settings", "billion"); anything odd is made safe.
const safeKey = (k) => String(k || "").replace(/^data\/users\/[^/]+\//, "").replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);

export default async (req, context) => {
  if (!(await isAuthed(req, context))) return unauthorized();
  const key = safeKey(new URL(req.url).searchParams.get("k"));
  if (!key) return json({ error: "no key" }, 400);
  const store = getStore({ name: "appdata", consistency: "strong" });
  if (req.method === "GET") {
    const v = await store.get(key, { type: "json" });
    return json({ exists: v !== null, data: v });
  }
  if (req.method === "PUT") {
    let body;
    try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
    await store.setJSON(key, body);
    return json({ ok: true });
  }
  return json({ error: "method" }, 405);
};

export const config = { path: "/api/data", method: ["GET", "PUT"] };

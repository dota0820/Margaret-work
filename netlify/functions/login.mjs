import { pinHash, isAuthed, json } from "../lib/auth.mjs";

// POST {pin} -> sets the login cookie for a year. GET -> {ok} tells the page whether it is logged in.
export default async (req, context) => {
  if (req.method === "GET") return json({ ok: await isAuthed(req, context), configured: !!Netlify.env.get("APP_PIN") });
  const pin = Netlify.env.get("APP_PIN");
  if (!pin) return json({ error: "APP_PIN not set" }, 500);
  let body = {};
  try { body = await req.json(); } catch {}
  if (String(body.pin || "").trim() !== String(pin).trim()) {
    await new Promise((r) => setTimeout(r, 800)); // slow down guessing
    return json({ error: "wrong" }, 403);
  }
  context.cookies.set({
    name: "mpin", value: await pinHash(pin), path: "/", httpOnly: true, secure: true, sameSite: "Lax",
    expires: new Date(Date.now() + 365 * 24 * 3600 * 1000),
  });
  return json({ ok: true });
};

export const config = { path: "/api/login", method: ["GET", "POST"] };

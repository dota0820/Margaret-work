// Simple family PIN: APP_PIN env var; the browser keeps a hashed cookie after login.
const enc = new TextEncoder();

export async function pinHash(pin) {
  const buf = await crypto.subtle.digest("SHA-256", enc.encode(`margaret:${pin}`));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function isAuthed(req, context) {
  const pin = Netlify.env.get("APP_PIN");
  if (!pin) return false;
  const got = context.cookies.get("mpin");
  return !!got && got === (await pinHash(pin));
}

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });

export const unauthorized = () => json({ error: "login" }, 401);

import { isAuthed, json, unauthorized } from "../lib/auth.mjs";

// POST /api/read {prompt, images:[dataURL...]} -> {text}
// Uses OpenRouter with the key kept in the OPENROUTER_API_KEY environment variable (never sent to the browser).
export default async (req, context) => {
  if (!(await isAuthed(req, context))) return unauthorized();
  const key = Netlify.env.get("OPENROUTER_API_KEY");
  if (!key) return json({ code: "no_key", error: "OPENROUTER_API_KEY not set" }, 500);
  let body;
  try { body = await req.json(); } catch { return json({ code: "bad_request" }, 400); }
  const prompt = String(body.prompt || "").slice(0, 8000);
  const images = (Array.isArray(body.images) ? body.images : []).filter((u) => typeof u === "string" && u.startsWith("data:image/")).slice(0, 5);
  if (!prompt) return json({ code: "bad_request" }, 400);

  const model = Netlify.env.get("AI_MODEL") || "~anthropic/claude-haiku-latest";
  let res;
  try {
  res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      "HTTP-Referer": context.site?.url || "https://margaret-monthly-claim.netlify.app",
      "X-Title": "Margaret Work App",
    },
    body: JSON.stringify({
      model,
      max_tokens: 1500,
      temperature: 0,
      messages: [{ role: "user", content: [{ type: "text", text: prompt }, ...images.map((url) => ({ type: "image_url", image_url: { url } }))] }],
    }),
  });
  } catch (err) {
    return json({ code: "network", error: "Could not reach OpenRouter" }, 502);
  }
  const out = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = res.status === 401 ? "bad_key" : res.status === 402 ? "no_credit" : res.status === 429 ? "rate_limited" : "upstream_error";
    return json({ code, error: out?.error?.message || `OpenRouter ${res.status}` }, 502);
  }
  return json({ text: out?.choices?.[0]?.message?.content || "", model: out?.model });
};

export const config = { path: "/api/read", method: "POST" };

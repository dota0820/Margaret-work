import { getStore } from "@netlify/blobs";
import { isAuthed, json, unauthorized } from "../lib/auth.mjs";

// POST /api/photo (image body) -> {id, url}; GET /api/photo/:id -> the image; DELETE /api/photo/:id
export default async (req, context) => {
  if (!(await isAuthed(req, context))) return unauthorized();
  const store = getStore({ name: "photos", consistency: "strong" });
  const fromPath = new URL(req.url).pathname.replace(/\/+$/, "").split("/").pop();
  const id = String(context.params?.id || (fromPath !== "photo" ? fromPath : "") || "").replace(/[^A-Za-z0-9_-]/g, "");

  if (req.method === "POST") {
    const type = req.headers.get("content-type") || "image/jpeg";
    if (!type.startsWith("image/")) return json({ error: "not an image" }, 400);
    const data = await req.arrayBuffer();
    if (!data.byteLength || data.byteLength > 4_000_000) return json({ error: "size" }, 413);
    const newId = crypto.randomUUID().replace(/-/g, "");
    await store.set(newId, data, { metadata: { type } });
    return json({ id: newId, url: `/api/photo/${newId}` });
  }
  if (!id) return json({ error: "no id" }, 400);
  if (req.method === "DELETE") { await store.delete(id); return json({ ok: true }); }

  const entry = await store.getWithMetadata(id, { type: "arrayBuffer" });
  if (entry === null) return new Response("Not found", { status: 404 });
  return new Response(entry.data, {
    headers: { "content-type": entry.metadata?.type || "image/jpeg", "cache-control": "private, max-age=31536000, immutable" },
  });
};

export const config = { path: ["/api/photo", "/api/photo/:id"], method: ["GET", "POST", "DELETE"] };

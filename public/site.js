// Bridge: the two apps were written for Claude pages (claude.use("db") etc.).
// Here the same calls go to this website's own server, and "download" becomes Share / Save.
(() => {
  const toLogin = () => { location.href = "/?next=" + encodeURIComponent(location.pathname); };
  async function api(url, opts = {}) {
    const r = await fetch(url, { credentials: "same-origin", ...opts });
    if (r.status === 401) { toLogin(); throw { code: "not_granted" }; }
    return r;
  }

  const db = {
    doc(path) {
      const k = encodeURIComponent(path);
      return {
        async get() {
          const r = await api(`/api/data?k=${k}`);
          if (!r.ok) throw { code: "store_unavailable" };
          const j = await r.json();
          return { exists: !!j.exists, data: () => j.data ?? undefined };
        },
        async set(data) {
          const r = await api(`/api/data?k=${k}`, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify(data) });
          if (!r.ok) throw { code: "store_unavailable" };
        },
      };
    },
  };

  const user = { id: async () => "mom", isOwner: async () => true, canEdit: async () => true };

  const assets = {
    async upload(blob) {
      const r = await api("/api/photo", { method: "POST", headers: { "content-type": blob.type || "image/jpeg" }, body: blob });
      if (!r.ok) throw { code: r.status === 413 ? "too_large" : "store_unavailable" };
      return r.json();
    },
    async delete(id) { await api(`/api/photo/${encodeURIComponent(id)}`, { method: "DELETE" }); },
  };

  const toDataURL = (b) => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result); f.onerror = rej; f.readAsDataURL(b); });
  async function ask(prompt, opts = {}) {
    const imgs = opts.images ? Array.from(opts.images instanceof Blob ? [opts.images] : opts.images) : [];
    const r = await api("/api/read", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ prompt, images: await Promise.all(imgs.map(toDataURL)) }) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw { code: j.code || "upstream_error", message: j.error };
    return { text: j.text || "", truncated: false };
  }
  const sample = Object.assign((input, opts) => ask(typeof input === "string" ? input : input.map((m) => m.content).join("\n\n"), opts), {
    async json(input, opts) {
      const { text } = await sample(input, opts);
      const m = String(text).match(/\{[\s\S]*\}/);
      try { return JSON.parse(m ? m[0] : text); } catch { throw { code: "invalid_json", text }; }
    },
    async limits() { return { images: { maxCount: 4, mediaTypes: ["image/jpeg", "image/png", "image/webp"] } }; },
  });

  // ---- Share / Save sheet (replaces the download button) ----
  const css = `.shs{position:fixed;inset:0;z-index:100;background:rgba(8,20,35,.55);display:flex;align-items:flex-end;justify-content:center}
.shs>div{background:var(--bg,#fff);color:var(--ink,#10223a);width:min(520px,100%);border-radius:20px 20px 0 0;padding:20px max(16px,env(safe-area-inset-left)) calc(20px + env(safe-area-inset-bottom));font:16px/1.4 system-ui,sans-serif}
@media(min-width:700px){.shs{align-items:center}.shs>div{border-radius:20px}}
.shs b{display:block;font-size:18px;margin-bottom:4px}.shs p{margin:0 0 14px;color:#5a6b80;font-size:14px;word-break:break-all}
.shs button{display:block;width:100%;height:54px;border-radius:14px;border:0;font-size:17px;font-weight:700;margin-top:10px;cursor:pointer}
.shs .wa{background:#25d366;color:#fff}.shs .sv{background:#10223a;color:#fff}.shs .cx{background:transparent;color:#5a6b80;font-weight:500}`;
  const st = document.createElement("style"); st.textContent = css; document.head.appendChild(st);

  function sheet(filename, blob) {
    return new Promise((resolve, reject) => {
      const file = new File([blob], filename, { type: blob.type });
      const canShare = !!(navigator.canShare && navigator.canShare({ files: [file] }));
      const el = document.createElement("div"); el.className = "shs";
      el.innerHTML = `<div role="dialog" aria-modal="true"><b>文件做好了</b><p></p>${canShare ? '<button class="wa">分享（WhatsApp 等）</button>' : ""}<button class="sv">存到这台机</button><button class="cx">取消</button></div>`;
      el.querySelector("p").textContent = filename;
      const close = () => el.remove();
      el.addEventListener("click", async (e) => {
        const b = e.target.closest("button");
        if (!b && e.target === el) { close(); reject({ code: "declined" }); return; }
        if (!b) return;
        if (b.classList.contains("cx")) { close(); reject({ code: "declined" }); return; }
        if (b.classList.contains("wa")) {
          try { await navigator.share({ files: [file], title: filename }); close(); resolve({ shared: true }); }
          catch (err) { if (err && err.name === "AbortError") return; close(); reject({ code: "unavailable" }); }
          return;
        }
        const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = filename;
        document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
        close(); resolve({ saved: true });
      });
      document.body.appendChild(el);
    });
  }
  const MIME = { xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation" };
  const downloads = {
    async save({ filename, data }) {
      const ext = String(filename).split(".").pop().toLowerCase();
      const blob = data instanceof Blob ? data : new Blob([data], { type: MIME[ext] || "application/octet-stream" });
      return sheet(filename, blob);
    },
  };

  const caps = { db, user, assets, sample, downloads };
  window.claude = { use: async (name) => caps[name] || null };

  // Home link + login check on app pages
  if (location.pathname !== "/" && !location.pathname.endsWith("index.html")) {
    fetch("/api/login", { credentials: "same-origin" }).then((r) => r.json()).then((j) => { if (!j.ok) toLogin(); }).catch(() => {});
    document.addEventListener("DOMContentLoaded", () => {
      const a = document.createElement("a"); a.href = "/"; a.textContent = "‹ 主页"; a.className = "homelink";
      const s = document.createElement("style");
      s.textContent = `.homelink{display:block;padding:8px max(4vw,16px);padding-top:calc(8px + env(safe-area-inset-top));background:#10223a;color:#fff;font:600 15px system-ui;text-decoration:none}`;
      document.head.appendChild(s); document.body.prepend(a);
    });
  }
})();

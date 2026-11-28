// Japan Trip – shared family plan (Netlify Function + Netlify Blobs)
// URL: /api/plan
//   GET  → { version, updatedAt, by, plan }      (version 0 = nothing saved yet)
//   PUT  → body { plan, baseVersion, by, force? } → { ok, version, updatedAt }
//          409 { conflict:true, current } when someone saved a newer version first
// Needs the ACCESS_CODE environment variable (the same family password as the translator).
import { getStore } from "@netlify/blobs";

const MAX_BYTES = 3_000_000;
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

export async function handle(request, store, code) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "เว็บนี้ไม่ได้รับอนุญาต" }, 403);
  if (!code) return json({ error: "ยังไม่ได้ตั้ง ACCESS_CODE ใน Netlify" }, 500);
  if ((request.headers.get("X-Access-Code") || "").trim() !== code) return json({ error: "รหัสผ่านครอบครัวไม่ถูกต้อง" }, 401);

  const current = (await store.get("plan", { type: "json" })) || { version: 0, plan: null };

  if (request.method === "GET") return json(current);

  if (request.method === "PUT") {
    const text = await request.text();
    if (text.length > MAX_BYTES) return json({ error: "แผนใหญ่เกินไป" }, 413);
    let body;
    try { body = JSON.parse(text); } catch { return json({ error: "ข้อมูลไม่ถูกต้อง" }, 400); }
    const plan = body && body.plan;
    if (!plan || !Array.isArray(plan.days) || !Array.isArray(plan.hotels)) return json({ error: "รูปแบบแผนไม่ถูกต้อง" }, 400);
    if (!body.force && Number(body.baseVersion || 0) !== Number(current.version || 0)) {
      return json({ conflict: true, current }, 409);
    }
    const next = {
      version: Number(current.version || 0) + 1,
      updatedAt: new Date().toISOString(),
      by: String(body.by || "").slice(0, 20),
      plan,
    };
    await store.setJSON("plan", next);
    return json({ ok: true, version: next.version, updatedAt: next.updatedAt, by: next.by });
  }
  return json({ error: "ใช้ได้เฉพาะ GET หรือ PUT" }, 405);
}

export default async (request) => {
  const code = ((globalThis.Netlify && Netlify.env.get("ACCESS_CODE")) || process.env.ACCESS_CODE || "").trim();
  const store = getStore({ name: "japan-trip", consistency: "strong" });
  return handle(request, store, code);
};

export const config = { path: "/api/plan" };

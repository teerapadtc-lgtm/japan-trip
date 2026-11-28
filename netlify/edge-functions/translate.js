// Japan Trip – product photo translator + receipt reader (Netlify Edge Function)
// body.mode = "receipt" → reads a receipt for the wallet tab; otherwise translates a product label
// URL: /api/translate  (same site as the web app, so no CORS setup needed)
// The Gemini key stays on Netlify and never reaches the browser.
//
// Environment variables (Netlify → Site configuration → Environment variables):
//   GEMINI_API_KEY  (required)  key from https://aistudio.google.com/apikey
//   ACCESS_CODE     (recommended) family password; the app sends it in X-Access-Code
//   GEMINI_MODEL    (optional)  default: gemini-flash-lite-latest

const PROMPT = `You are a helpful shopping assistant for a Thai family travelling in Japan.
Read ALL Japanese (and English) text visible in the photo of a product, label, price tag or menu.
Answer ONLY with JSON in exactly this shape, with all *_th fields written in natural Thai:
{
  "product_name_ja": "product name as written on the item",
  "product_name_th": "Thai name / description of the product",
  "category": "short Thai category, e.g. ขนม, เครื่องดื่ม, ยา, เครื่องสำอาง, ของใช้",
  "summary_th": "2-3 sentences: what it is, flavour or purpose, how it is used or eaten",
  "key_points_th": ["important facts: ingredients, allergens (卵 乳 小麦 えび かに そば 落花生 etc.), how to use/dosage as printed, best-before 賞味期限 / use-by 消費期限, storage, size/quantity"],
  "warnings_th": ["only real cautions: allergens, alcohol, contains pork/beef, medicine age limits, needs refrigeration; empty array if none"],
  "translation_th": "line-by-line Thai translation of the main text on the label",
  "price_yen": number or null (the selling price shown, digits only),
  "price_includes_tax": true if 税込 / tax included, false if 税抜 / 本体価格 / tax excluded, null if unclear,
  "confidence": "high" | "medium" | "low"
}
Never invent information that is not visible; if something is unreadable, say so in Thai and lower the confidence.`;

const RECEIPT_PROMPT = `You read shop / restaurant / ticket receipts (レシート, 領収書) for a Thai family travelling in Japan.
Answer ONLY with JSON in exactly this shape:
{
  "store_ja": "store name as printed",
  "store_th": "short Thai-friendly name, e.g. เซเว่น (7-Eleven) สาขาซัปโปโร, ร้านราเมน Ichiran",
  "date": "YYYY-MM-DD" or null,
  "time": "HH:MM" (24h) or null,
  "currency": "JPY" (or "THB" if it is a Thai receipt),
  "total": number or null  (the final amount actually paid incl. tax: 合計 / お買上計 / ご請求額 — NOT お預り tendered cash, NOT お釣り change),
  "tax": number or null,
  "tax_free": true if 免税 / Tax-free is printed, else false,
  "payment": "cash" | "card" | "ic" | "app" | "unknown"  (現金=cash, クレジット/VISA/Master=card, 交通系/Suica/PASMO/ICOCA=ic, PayPay/楽天ペイ=app),
  "category": one of "food","snack","transport","car","hotel","ticket","shopping","gift","health","other"
     (restaurant meal=food, konbini drinks/sweets/cafe=snack, train/bus/taxi=transport, fuel/parking/toll=car, souvenirs=gift, drugstore medicine=health),
  "items": [ { "name_ja": "...", "name_th": "short Thai translation", "qty": number, "price": number } ]  (max 20 lines, price = line total in yen),
  "notes_th": "one short Thai sentence: discounts, points, anything unclear; empty string if nothing",
  "confidence": "high" | "medium" | "low"
}
Digits only for numbers (no commas or ¥). If the photo is not a receipt, set total to null and explain in notes_th. Never invent values that are not visible.`;

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });

export default async (request) => {
  if (request.method !== "POST") return json({ error: "ใช้ได้เฉพาะ POST" }, 405);

  // only accept calls from this same website
  const origin = request.headers.get("Origin");
  if (origin && origin !== new URL(request.url).origin) return json({ error: "เว็บนี้ไม่ได้รับอนุญาต" }, 403);

  const env = (k) => (globalThis.Netlify ? Netlify.env.get(k) : undefined);
  const key = (env("GEMINI_API_KEY") || "").trim();
  const code = env("ACCESS_CODE");
  if (!key) return json({ error: "ยังไม่ได้ใส่ GEMINI_API_KEY ใน Netlify" }, 500);
  if (code && request.headers.get("X-Access-Code") !== code) return json({ error: "รหัสผ่านครอบครัวไม่ถูกต้อง" }, 401);

  let body;
  try { body = await request.json(); } catch { return json({ error: "ข้อมูลที่ส่งมาไม่ถูกต้อง" }, 400); }
  const image = body && body.image;
  const mime = (body && body.mime) || "image/jpeg";
  if (!image || typeof image !== "string") return json({ error: "ไม่พบรูป" }, 400);
  if (image.length > 5_000_000) return json({ error: "รูปใหญ่เกินไป" }, 413);
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return json({ error: "ชนิดไฟล์ไม่รองรับ" }, 415);

  const model = env("GEMINI_MODEL") || "gemini-flash-lite-latest";
  let res;
  try {
    res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: body.mode === "receipt" ? RECEIPT_PROMPT : PROMPT }, { inline_data: { mime_type: mime, data: image } }] }],
        generationConfig: { temperature: 0.2, response_mime_type: "application/json" },
      }),
    });
  } catch {
    return json({ error: "ติดต่อ Gemini ไม่ได้" }, 502);
  }
  if (!res.ok) {
    let msg = "";
    try { const e = await res.json(); msg = (e.error && (e.error.message || e.error.status)) || ""; } catch {}
    msg = String(msg).replace(/AIza[0-9A-Za-z_\-]{10,}|AQ\.[0-9A-Za-z_\-.]{10,}/g, "[key]").slice(0, 220);
    if (res.status === 429) return json({ error: "ใช้งานเกินโควตาฟรีชั่วคราว รอ 1 นาทีแล้วลองใหม่", detail: msg }, 429);
    if (res.status === 404) return json({ error: `ไม่พบรุ่น ${model} ให้ตั้ง GEMINI_MODEL เป็น gemini-2.5-flash`, detail: msg }, 502);
    if (/API key|API_KEY|PERMISSION_DENIED|unregistered callers/i.test(msg) || res.status === 403)
      return json({ error: "คีย์ Gemini ใช้ไม่ได้ ตรวจ GEMINI_API_KEY อีกครั้ง", detail: msg }, 502);
    return json({ error: `Gemini ตอบกลับผิดพลาด (${res.status})`, detail: msg }, 502);
  }
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts || []).map((p) => p.text || "").join("").trim();
  try {
    return json(JSON.parse(text.replace(/^```json\s*|```$/g, "")));
  } catch {
    return json({ raw: text || "ไม่ได้รับคำตอบจาก AI" });
  }
};

export const config = { path: "/api/translate" };

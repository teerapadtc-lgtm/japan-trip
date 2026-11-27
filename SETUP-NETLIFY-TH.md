# ย้ายเว็บแอป Japan Trip ไป Netlify (รวมเครื่องแปลสินค้า)

ไม่ต้องใช้ Cloudflare แล้ว — เว็บแอปและเครื่องแปลอยู่บน Netlify ที่เดียวกัน

## ไฟล์ในโปรเจกต์
```
index.html
manifest.webmanifest
netlify.toml
icons/ (รูปโลโก้ 5 ไฟล์)
netlify/edge-functions/translate.js   ← เครื่องแปล (เก็บคีย์ Gemini ไว้ฝั่งเซิร์ฟเวอร์)
```

## 1) อัปโหลดไฟล์ทั้งหมดขึ้น GitHub
1. แตกไฟล์ zip
2. เข้า github.com/teerapadtc-lgtm/japan-trip → Add file → Upload files
3. ลากทุกอย่างในโฟลเดอร์ที่แตกออกมา (รวมโฟลเดอร์ `icons` และ `netlify`) วางลงหน้าเว็บ
4. Commit changes
5. ตรวจว่าใน repo มี `netlify.toml` และโฟลเดอร์ `netlify/edge-functions/translate.js`

## 2) เชื่อม Netlify กับ GitHub
1. สมัคร/ล็อกอิน https://app.netlify.com (กด Sign up with GitHub สะดวกสุด)
2. Add new project → Import an existing project → GitHub → อนุญาตสิทธิ์ → เลือก repo `japan-trip`
3. หน้า Build settings: Build command เว้นว่าง · Publish directory = `.`
4. กด Deploy แล้วรอ 1–2 นาที

## 3) ใส่คีย์และรหัสผ่าน
Project configuration → Environment variables → Add a variable
| Key | Value | หมายเหตุ |
|---|---|---|
| `GEMINI_API_KEY` | คีย์ Gemini (ควรขึ้นต้นด้วย AIza) | ติ๊ก Contains secret values ถ้ามี |
| `ACCESS_CODE` | รหัสผ่านครอบครัว | ติ๊ก Contains secret values ถ้ามี |

จากนั้นไปที่ Deploys → Trigger deploy → Deploy project (ต้อง deploy ใหม่ ค่าถึงจะมีผล)

## 4) ตั้งชื่อเว็บ (ไม่บังคับ)
Project configuration → Change project name เช่น `tong-japan-trip` → เว็บจะเป็น `https://tong-japan-trip.netlify.app`

## 5) ทดสอบ
- เปิด `https://ชื่อเว็บ.netlify.app/api/translate` ในเบราว์เซอร์ → ต้องเห็น `{"error":"ใช้ได้เฉพาะ POST"}` = เครื่องแปลทำงาน
- เปิดหน้าแอป → แท็บ แปล&เงิน → ตั้งค่าเครื่องแปล → ใส่แค่รหัสผ่านครอบครัว → บันทึก → ถ่ายรูปสินค้า → แปลเลย

## 6) ติดตั้งในมือถือ (ใช้ที่อยู่ Netlify)
- iPhone: Safari → Share → Add to Home Screen
- Android: Chrome → ⋮ → Install app / Add to Home screen
- ถ้าเคยติดตั้งจาก github.io ให้ลบไอคอนเก่าทิ้งก่อน (เครื่องแปลใช้ได้เฉพาะบนเว็บ Netlify)
- ข้อมูลแผนที่แก้ไว้ในเครื่องเดิมจะไม่ตามมา ให้ใช้ "คัดลอกโค้ดแผน" ในแท็บทีม&แชร์ จากเว็บเก่า แล้วไปนำเข้าในเว็บใหม่

## แก้ปัญหา
| อาการ | วิธีแก้ |
|---|---|
| รหัสผ่านครอบครัวไม่ถูกต้อง | รหัสในแอปไม่ตรงกับ ACCESS_CODE |
| ยังไม่ได้ใส่ GEMINI_API_KEY | ใส่ตัวแปรแล้วต้อง Trigger deploy ใหม่ |
| คีย์ Gemini ใช้ไม่ได้ | สร้างคีย์ใหม่ที่ aistudio.google.com/apikey |
| ไม่พบรุ่น ... | เพิ่มตัวแปร `GEMINI_MODEL` = `gemini-2.5-flash` แล้ว deploy ใหม่ |
| เกินโควตาฟรี | รอ 1 นาทีแล้วลองใหม่ |
| /api/translate ขึ้น Page not found | ตรวจว่ามีไฟล์ `netlify/edge-functions/translate.js` และ `netlify.toml` ใน GitHub ครบ |

หลังย้ายเสร็จ ลบ Worker ใน Cloudflare ได้ (Settings → Danger zone → Delete) และควรลบคีย์ Gemini เก่าที่เคยใช้ใน Cloudflare แล้วใช้คีย์ใหม่

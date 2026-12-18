# Qarz daftari (Node.js + MongoDB)

## Papka tuzilishi
- server.js — server (kirish, ro'yxatdan o'tish, qarzlarni saqlash)
- public/index.html — sahifa (HTML + CSS + JavaScript bitta faylda)
- package.json — kutubxonalar ro'yxati

## 1. MongoDB Atlas
1. cloud.mongodb.com da bepul klaster oching.
2. Database Access: yangi foydalanuvchi yarating (kuchli parol, huquq: "Read and write to any database" yoki faqat shu baza).
3. Network Access: Render'ning IP manzillari o'zgarib turgani uchun odatda 0.0.0.0/0 (hamma joydan) ruxsati kerak bo'ladi. Shu sababli parolni kuchli qiling va uni hech kimga bermang.
4. Connect > Drivers bo'limidan ulanish matnini (mongodb+srv://...) oling va <parol> o'rniga o'z parolingizni qo'ying.

## 2. GitHub
Shu papkadagi fayllarni (node_modules va .env dan tashqari) yangi repository'ga yuklang.

## 3. Render
1. render.com > New > Web Service > GitHub repository'ni tanlang.
2. Build Command: npm install
3. Start Command: npm start
4. Environment bo'limiga qo'shing:
   - MONGODB_URI = Atlas ulanish matni
   - JWT_SECRET = uzun tasodifiy matn (kamida 32 belgi). Hosil qilish: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
   - NODE_ENV = production
5. Deploy bosing. Tayyor bo'lgach, Render bergan manzilni oching.

## 4. Birinchi kirish
1. Manzilni oching, nom va parol yozib "Ro'yxatdan o'tish" ni bosing.
2. Agar boshqalar ro'yxatdan o'tmasin desangiz, Render'da ALLOW_REGISTER = false qo'shib, qayta deploy qiling.
3. Eski yozuvlaringiz shu brauzerda bo'lsa, tepada "Serverga ko'chirish" tugmasi chiqadi.

## Eslatmalar
- Kalitlarni (MONGODB_URI, JWT_SECRET) hech qachon GitHub'ga yuklamang, faqat Render Environment'da tursin.
- Ma'lumot har saqlashda butun ro'yxat sifatida yoziladi: ikki qurilmadan bir vaqtda o'zgartirsangiz, oxirgi saqlangani qoladi.
- Render bepul tarifida server uzoq ishlatilmasa uxlab qolishi mumkin; shartlarni Render sahifasidan tekshiring.

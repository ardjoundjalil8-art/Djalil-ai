# DJALIL AI — منصة الذكاء الاصطناعي المتكاملة

منصة ذكاء اصطناعي احترافية متكاملة بواجهة مستقبلية (أسود / أزرق / أحمر) ودعم كامل للغة العربية (RTL) والفرنسية والإنجليزية (LTR)، مبنية باستخدام React وTypeScript وExpress وFirebase وGemini API.

## التشغيل المحلي

1. ثبّت الحزم:
   ```bash
   npm install
   ```
2. أنشئ ملف `.env` انطلاقاً من `.env.example` وأضف مفتاح Gemini الخاص بك:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   ```
3. ابنِ الواجهة وشغّل الخادم:
   ```bash
   npm run build
   npm start
   ```
4. افتح المتصفح على `http://localhost:3000`.

## النشر على الإنترنت (Render.com مجاناً)

1. حمّل ملفات المشروع كملف ZIP من قائمة AI Studio (**Download app**).
2. فك الضغط وارفع المجلد إلى مستودع على **GitHub**.
3. ادخل إلى **Render.com** ← **New +** ← **Blueprint** (أو **Web Service**) واختر المستودع:
   - سيقرأ ملف `render.yaml` تلقائياً (`npm install && npm run build` و `npm start`).
   - أدخل قيمة `GEMINI_API_KEY` في متغيرات البيئة.
4. بعد النشر والحصول على رابطك (`https://...onrender.com`):
   - افتح **Firebase Console** ← **Authentication** ← **Settings** ← **Authorized domains**
   - أضف نطاق موقعك الجديد ليسمح بتسجيل الدخول عبر Google على الرابط الجديد.

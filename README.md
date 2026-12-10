# وفرة ماركت أونلاين — Wafra Market E-Commerce Storefront

مشروع واجهة المتجر الإلكتروني للعملاء (Standalone Customer-Facing E-Commerce Storefront) مبني باستخدام **Next.js 14 App Router** و **Tailwind CSS**، ويتصل مباشرة بقاعدة البيانات المركزية عبر واجهات REST API الخاصة بـ Backend وفرة ماركت، بدون أي مكتبات خاصة بأنظمة الكاشير المكتبية (بدون Tauri أو طابعات ESC/POS).

---

## 1. إعداد المتغيرات البيئية (`.env`)

قم بضبط رابط الـ Backend في ملف `.env` (أو انسخ `.env.example` إلى `.env`):

```env
NEXT_PUBLIC_API_URL=https://<your-backend-api-domain>/api
```

للتشغيل المحلي مع خادم الـ Backend:
```env
NEXT_PUBLIC_API_URL=http://localhost:4000/api
```

---

## 2. التشغيل والبناء

```bash
# تثبيت الحزم
npm install

# تشغيل بيئة التطوير (المنفذ 3000)
npm run dev

# فحص الأنواع وبناء نسخة الإنتاج
npm run typecheck
npm run build
npm run start
```

---

## 3. نقاط الاتصال بالـ Backend (`REST API`)

- **`GET /api/public/products`**: جلب الأصناف المتاحة أونلاين فقط (`isAvailableOnline = true` ومتوفرة بالمخزون `availableQuantity > 0`) مع قائمة الأقسام والبحث الفوري.
- **`GET /api/public/customers/lookup?phone=<phone>`**: التحقق الاختياري من رقم موبايل العميل لاسترجاع رصيد نقاط الولاء (`pointsBalance`) ورصيد محفظة الفكة (`walletBalance`) وقواعد الاستبدال الفعالة.
- **`POST /api/public/orders`**: إرسال طلب التوصيل وخصم المخزون بنظام الأقدم صلاحية (`FIFO`) مع تطبيق خصم نقاط الولاء أو محفظة الفكة وإصدار رقم الطلب (مثل `#ORD-1080`).


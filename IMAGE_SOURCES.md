# LuckySteel — Local Image Mapping

تمام تصاویر این نسخه از پکیج تصویری ارائه‌شده برای پروژه داخل خود پروژه ذخیره شده‌اند و UI دیگر برای تصاویر اصلی به CDN یا Wikimedia وابسته نیست.

## Mapping

| UI نقش | فایل محلی | کاربرد |
|---|---|---|
| Hero | `public/images/steel/hero.jpg` | نمای اصلی کارخانه فولاد |
| Rebar | `public/images/steel/rebar.jpg` | میلگرد |
| Beam | `public/images/steel/beam.jpg` | تیرآهن |
| Coil / Sheet | `public/images/steel/coil.jpg` | ورق و کویل |
| Pipe / Profile | `public/images/steel/pipe.jpg` | پروفیل و مقاطع توخالی |
| Bars | `public/images/steel/bars.jpg` | نبشی/ناودانی و مقاطع |
| Warehouse | `public/images/steel/warehouse.jpg` | انبار و موجودی |
| Vendor | `public/images/steel/vendor.jpg` | فروشنده/مدیریت انبار |
| Estimate | `public/images/steel/estimate.jpg` | برآورد پروژه و نقشه |
| Analytics | `public/images/steel/analytics.jpg` | تحلیل بازار و داشبورد |
| Procurement | `public/images/steel/procurement.jpg` | خرید و مذاکره سازمانی |
| Truck | `public/images/steel/truck.jpg` | حمل و لجستیک |
| Factory | `public/images/steel/factory.jpg` | کارخانه و تولید |
| Molten | `public/images/steel/molten.jpg` | تولید و ذوب فولاد |
| Plant | `public/images/steel/plant.jpg` | نمای صنعتی |
| Coils Truck | `public/images/steel/coils_truck.jpg` | حمل کویل |
| Angle | `public/images/steel/angle.jpg` | نبشی |
| Billets | `public/images/steel/billets.jpg` | شمش |

## اصل استفاده

- نام فایل‌ها در پروژه بر اساس نقش معنایی آن‌هاست.
- تصاویر در `public/images/steel/` نگهداری می‌شوند تا در build نهایی نیز همراه سایت deploy شوند.
- تصاویر قبلی خارجی برای محصولات اصلی از `src/main.js` حذف شده‌اند.
- SVGهای fallback قبلی همچنان برای حالت خطا باقی مانده‌اند.

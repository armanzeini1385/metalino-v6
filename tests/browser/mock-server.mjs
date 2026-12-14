import http from 'node:http';
import { randomUUID } from 'node:crypto';
import { isAdminRole } from '../../src/roles.js';

const NOW = '2026-11-25T20:00:00.000Z';
const PAST = '2026-11-20T10:00:00.000Z';
const ids = {
  customer: '11111111-1111-4111-8111-111111111111',
  vendor: '22222222-2222-4222-8222-222222222222',
  operations: '33333333-3333-4333-8333-333333333333',
  qc: '44444444-4444-4444-8444-444444444444',
  support: '55555555-5555-4555-8555-555555555555',
  admin: '66666666-6666-4666-8666-666666666666',
  superAdmin: '88888888-8888-4888-8888-888888888888',
  staff: '77777777-7777-4777-8777-777777777700',
};
const users = [
  { id: ids.customer, role: 'customer', email: 'customer.local@example.test', name: 'خریدار محلی' },
  { id: ids.vendor, role: 'vendor_owner', email: 'vendor.local@example.test', name: 'مالک فروشگاه محلی' },
  { id: '99999999-9999-4999-8999-999999999999', role: 'vendor_staff', email: 'vendorstaff.local@example.test', name: 'کاربر فروشگاه محلی' },
  { id: ids.operations, role: 'operations', email: 'operations.local@example.test', name: 'عملیات محلی' },
  { id: ids.qc, role: 'qc', email: 'qc.local@example.test', name: 'کنترل کیفیت محلی' },
  { id: ids.support, role: 'support', email: 'support.local@example.test', name: 'پشتیبانی محلی' },
  { id: ids.admin, role: 'admin', email: 'admin.local@example.test', name: 'مدیر محلی' },
  { id: ids.superAdmin, role: 'super_admin', email: 'superadmin.local@example.test', name: 'مدیر ارشد محلی' },
  { id: ids.staff, role: 'customer', email: 'staff.local@example.test', name: 'کارشناس محتوی محلی' },
];
const password = 'local-only-password';
const clone = value => JSON.parse(JSON.stringify(value));

const vendors = [
  { id: 'v1', name: 'کاتالوگ مرجع متالینو', city: 'تهران', status: 'active', verified: true, owner_id: ids.vendor, created_at: PAST },
  { id: 'v2', name: 'فولاد اصفهان', city: 'اصفهان', status: 'active', verified: true, owner_id: '77777777-7777-4777-8777-777777777777', created_at: PAST },
];
const products = [
  { id: 'p1', name: 'میلگرد آجدار A3', specification: 'قطر ۱۴ میلی‌متر — استاندارد A3', unit: 'ton', city: 'تهران', category_id: 'c1', vendor_id: 'v1', status: 'active', brand: 'ذوب‌آهن', sku: 'RB14-A3', created_at: PAST },
  { id: 'p2', name: 'تیرآهن دوفلزی', specification: '۱۲ متر — گرید ST37', unit: 'ton', city: 'اصفهان', category_id: 'c2', vendor_id: 'v2', status: 'active', brand: 'اصفهان', sku: 'IPN12-ST37', created_at: PAST },
  { id: 'p3', name: 'ورق گرم', specification: 'ضخامت ۸ میلی‌متر — ورق چکشی', unit: 'sheet', city: 'تهران', category_id: 'c3', vendor_id: 'v1', status: 'active', brand: 'بندر', sku: 'HR8', created_at: PAST },
];
const categories = [
  { id: 'c1', name: 'میلگرد' }, { id: 'c2', name: 'تیرآهن' }, { id: 'c3', name: 'ورق' },
  { id: 'c4', name: 'پروفیل' }, { id: 'c5', name: 'نبشی و ناودانی' }, { id: 'c6', name: 'لوله' },
  { id: 'c7', name: 'استیل' }, { id: 'c8', name: 'سیم و کابل' }
];
const prices = products.map((p, i) => ({ product_id: p.id, price: [60000000, 71000000, 12500000][i], currency: 'IRR', price_type: 'spot', valid_from: '2026-10-01T00:00:00.000Z', valid_to: null }));
prices.push({ product_id: 'p1', price: 58000000, currency: 'IRR', price_type: 'spot', valid_from: '2026-09-01T00:00:00.000Z', valid_to: '2026-10-01T00:00:00.000Z' });
const inventory = products.map((p, i) => ({ product_id: p.id, available_qty: [24, 18, 40][i], reserved_qty: 1 }));
const productSpecs = products.map((p, i) => ({ product_id: p.id, size_value: [14, 12, 8][i], size_unit: 'mm', size_label: p.specification, technical_number: p.sku, warehouse_city: p.city }));
products.push(
  { id: 'aaaaaaaa-0001-4000-8000-000000000001', name: 'پروفیل ساختاری دقیق', specification: 'قسمت آزمایشی دقیق', unit: 'kg', city: 'تهران', category_id: 'c1', vendor_id: 'v1', status: 'active', brand: 'آزمایش محلی', sku: 'STRUCT-1', created_at: PAST },
  { id: 'aaaaaaaa-0002-4000-8000-000000000002', name: 'لوله دقیق دوم', specification: 'قسمت دوم آزمایش دقیق', unit: 'meter', city: 'تهران', category_id: 'c1', vendor_id: 'v1', status: 'active', brand: 'آزمایش محلی', sku: 'STRUCT-2', created_at: PAST }
);
prices.push(...products.slice(-2).map((p, i) => ({ product_id: p.id, price: 100000 + i * 1000, currency: 'IRR', price_type: 'spot', valid_from: PAST, valid_to: null })));
inventory.push(...products.slice(-2).map(p => ({ product_id: p.id, available_qty: 100, reserved_qty: 0 })));
productSpecs.push(...products.slice(-2).map(p => ({ product_id: p.id, size_value: 1, size_unit: 'mm', size_label: p.specification, technical_number: p.sku, warehouse_city: p.city })));
products.push(
  { id: 'p4', name: 'پروفیل قوطی ۴۰×۴۰', specification: 'قوطی ساختمانی — ضخامت ۲ میلی‌متر', unit: 'meter', city: 'تهران', category_id: 'c4', vendor_id: 'v1', status: 'active', brand: 'پروفیل ایران', sku: 'BOX-4040', created_at: PAST },
  { id: 'p5', name: 'نبشی بال مساوی', specification: '۵۰×۵۰×۵ میلی‌متر', unit: 'meter', city: 'اصفهان', category_id: 'c5', vendor_id: 'v2', status: 'active', brand: 'اصفهان', sku: 'L5050', created_at: PAST },
  { id: 'p6', name: 'لوله مانیسمان', specification: 'قطر ۲ اینچ — شش‌متره', unit: 'meter', city: 'تهران', category_id: 'c6', vendor_id: 'v1', status: 'active', brand: 'بندر', sku: 'PIPE-2', created_at: PAST },
  { id: 'p7', name: 'ورق استیل ضدزنگ', specification: 'ضخامت ۱ میلی‌متر — سطح براق', unit: 'sheet', city: 'اصفهان', category_id: 'c7', vendor_id: 'v2', status: 'active', brand: 'استیل پارس', sku: 'SS-304', created_at: PAST },
  { id: 'p8', name: 'سیم مفتول گالوانیزه', specification: 'قطر ۸ میلی‌متر — قطر استاندارد', unit: 'kg', city: 'تهران', category_id: 'c8', vendor_id: 'v1', status: 'active', brand: 'بندر', sku: 'WIRE-8', created_at: PAST }
);
prices.push(...products.slice(-5).map((p, i) => ({ product_id: p.id, price: 8500000 + i * 1250000, currency: 'IRR', price_type: 'spot', valid_from: PAST, valid_to: null })));
inventory.push(...products.slice(-5).map((p, i) => ({ product_id: p.id, available_qty: 30 + i * 5, reserved_qty: 0 })));
productSpecs.push(...products.slice(-5).map(p => ({ product_id: p.id, size_value: 1, size_unit: 'mm', size_label: p.specification, technical_number: p.sku, warehouse_city: p.city })));
let quoteItems = [];

const orderSeed = [
  ['o-pending', 'ORD-1001', ids.customer, 'v1', 'pending', 210000000, 'تهران', 'p1', 3.5, 'ton', 60000000, 'خرید مجدد میلگرد برای پروژه محلی'],
  ['o-shipped', 'ORD-1002', ids.customer, 'v1', 'shipped', 210000000, 'تهران', 'p1', 3.5, 'ton', 60000000, 'سفارش ارسال‌شده برای تأیید خریدار'],
  ['o-delivered-direct', 'ORD-1003', ids.customer, 'v1', 'delivered', 140000000, 'تهران', 'p3', 10, 'sheet', 14000000, 'سفارش تحویل‌شده پرداخت مستقیم'],
  ['o-delivered-post', 'ORD-1004', ids.customer, 'v2', 'delivered', 142000000, 'اصفهان', 'p2', 2, 'ton', 71000000, 'سفارش تحویل‌شده تسویه پس از تحویل'],
  ['o-confirmed', 'ORD-2001', ids.customer, 'v2', 'confirmed', 284000000, 'اصفهان', 'p2', 4, 'ton', 71000000, 'آماده کنترل کیفیت'],
  ['o-quality', 'ORD-2002', ids.customer, 'v1', 'quality_check', 90000000, 'تهران', 'p3', 6, 'sheet', 15000000, 'در حال کنترل کیفیت'],
  ['o-loading', 'ORD-2003', ids.customer, 'v2', 'loading', 213000000, 'اصفهان', 'p2', 3, 'ton', 71000000, 'آماده ارسال'],
  ['o-cancelled', 'ORD-1005', ids.customer, 'v1', 'cancelled', 105000000, 'تهران', 'p1', 1.75, 'ton', 60000000, 'سفارش لغوشده پیش از حمل'],
  ['o-ops-shipped', 'ORD-2004', ids.customer, 'v1', 'shipped', 120000000, 'تهران', 'p3', 8, 'sheet', 15000000, 'ارسال بدون تأیید خریدار'],
  ['o-ops-delivered', 'ORD-2005', ids.customer, 'v2', 'delivered', 71000000, 'اصفهان', 'p2', 1, 'ton', 71000000, 'تحویل ثبت‌شده'],
  ['o-superadmin-cancel', 'ORD-3001', ids.superAdmin, 'v2', 'pending', 90000000, 'اصفهان', 'p2', 6, 'sheet', 15000000, 'سفارش آزمایشی لغو مدیر ارشد'],
];
let orders = orderSeed.map(([id, order_number, customer_id, vendor_id, status, total_amount, delivery_city, product_id, quantity, unit, unit_price, request_notes]) => ({
  id, order_number, customer_id, vendor_id, status, total_amount: String(total_amount), currency: 'IRR', delivery_city,
  eta: '2026-11-29T09:00:00.000Z', created_at: PAST, quote_id: product_id === 'p2' ? 'q1' : 'q2', branch_id: null,
  request_notes,
  ls_vendors: vendors.find(v => v.id === vendor_id),
  ls_quotes: { notes: request_notes },
  ls_order_items: [{ product_id, quantity: String(quantity), unit_price: String(unit_price), unit, ls_products: products.find(p => p.id === product_id) }],
  ls_order_status_history: [{ status: 'pending', note: 'ثبت سفارش محلی', created_at: PAST, created_by: ids.customer }, ...(status === 'pending' ? [] : [{ status, note: 'به‌روزرسانی وضعیت محلی', created_at: '2026-11-22T12:00:00.000Z', created_by: ids.operations }])],
}));
const quotes = [
  { id: 'q1', customer_id: ids.customer, vendor_id: 'v1', status: 'priced', request_mode: 'text', notes: 'درخواست ترکیبی تیرآهن و میلگرد', requested_at: PAST, expires_at: '2026-12-20T00:00:00.000Z' },
  { id: 'q2', customer_id: ids.customer, vendor_id: 'v1', status: 'priced', request_mode: 'text', notes: 'درخواست تک‌فروشنده میلگرد', requested_at: PAST, expires_at: '2026-12-20T00:00:00.000Z' },
  { id: 'q3', customer_id: ids.customer, vendor_id: 'v2', status: 'priced', request_mode: 'text', notes: 'درخواست مستقل تیرآهن برای خرید ترکیبی', requested_at: PAST, expires_at: '2026-12-20T00:00:00.000Z' },
];
const offers = [
  { id: 'offer-v1-q1', quote_id: 'q1', vendor_id: 'v1', status: 'submitted', total_amount: '210000000', currency: 'IRR', delivery_days: 3, notes: 'پیشنهاد فروشگاه تهران', valid_until: '2026-12-01T00:00:00.000Z', created_at: PAST, ls_quote_offer_items: [{ id: 'li1', product_id: 'p1', quantity: '3.5', unit_price: '60000000' }], ls_vendors: vendors[0] },
  { id: 'offer-v2-q1', quote_id: 'q1', vendor_id: 'v2', status: 'submitted', total_amount: '284000000', currency: 'IRR', delivery_days: 4, notes: 'پیشنهاد اصفهان', valid_until: '2026-12-01T00:00:00.000Z', created_at: PAST, ls_quote_offer_items: [{ id: 'li2', product_id: 'p2', quantity: '4', unit_price: '71000000' }], ls_vendors: vendors[1] },
  { id: 'offer-v1-q2', quote_id: 'q2', vendor_id: 'v1', status: 'submitted', total_amount: '210000000', currency: 'IRR', delivery_days: 2, notes: 'پیشنهاد خرید تک‌کالا', valid_until: '2026-12-01T00:00:00.000Z', created_at: PAST, ls_quote_offer_items: [{ id: 'li3', product_id: 'p1', quantity: '3.5', unit_price: '60000000' }], ls_vendors: vendors[0] },
  { id: 'offer-v2-q3', quote_id: 'q3', vendor_id: 'v2', status: 'submitted', total_amount: '284000000', currency: 'IRR', delivery_days: 4, notes: 'پیشنهاد مستقل اصفهان', valid_until: '2026-12-01T00:00:00.000Z', created_at: PAST, ls_quote_offer_items: [{ id: 'li4', product_id: 'p2', quantity: '4', unit_price: '71000000' }], ls_vendors: vendors[1] },
];
const assignments = [{ quote_id: 'q1', vendor_id: 'v1' }, { quote_id: 'q1', vendor_id: 'v2' }, { quote_id: 'q2', vendor_id: 'v1' }, { quote_id: 'q3', vendor_id: 'v2' }];
const part = (order_id, purchase_id) => ({ order_id, purchase_id, ls_orders: orders.find(o => o.id === order_id), ls_purchases_021: purchases.find(p => p.id === purchase_id) });
let purchases = [
  { id: 'pur-expert', customer_id: ids.customer, created_at: PAST, offers: ['offer-v1-q1'], checkout_method: 'expert_confirmation', deposit_percent: null, total_amount: '210000000', review_status: 'pending', review_note: null, reviewed_at: null, ls_purchase_parts_021: [{ order_id: 'o-pending', ls_orders: orders.find(o => o.id === 'o-pending') }] },
  { id: 'pur-credit', customer_id: ids.customer, created_at: PAST, offers: ['offer-v2-q1'], checkout_method: 'approved_credit', deposit_percent: null, total_amount: '284000000', review_status: 'pending', review_note: null, reviewed_at: null, ls_purchase_parts_021: [{ order_id: 'o-confirmed', ls_orders: orders.find(o => o.id === 'o-confirmed') }] },
  { id: 'pur-deposit', customer_id: ids.customer, created_at: PAST, offers: ['offer-v1-q2'], checkout_method: 'deposit', deposit_percent: '25', total_amount: '210000000', review_status: null, review_note: null, reviewed_at: null, ls_purchase_parts_021: [{ order_id: 'o-shipped', ls_orders: orders.find(o => o.id === 'o-shipped') }] },
  { id: 'pur-direct', customer_id: ids.customer, created_at: PAST, offers: ['offer-v1-q2'], checkout_method: 'direct_payment', deposit_percent: null, total_amount: '140000000', review_status: null, review_note: null, reviewed_at: null, ls_purchase_parts_021: [{ order_id: 'o-delivered-direct', ls_orders: orders.find(o => o.id === 'o-delivered-direct') }] },
  { id: 'pur-post', customer_id: ids.customer, created_at: PAST, offers: ['offer-v2-q1'], checkout_method: 'post_settlement', deposit_percent: null, total_amount: '142000000', review_status: null, review_note: null, reviewed_at: null, ls_purchase_parts_021: [{ order_id: 'o-delivered-post', ls_orders: orders.find(o => o.id === 'o-delivered-post') }] },
];
let payments = [
  { id: 'pay1', order_id: 'o-shipped', amount: '10000000', currency: 'IRR', method: 'bank_transfer', status: 'confirmed', paid_at: PAST, created_at: PAST, bank_reference: 'MOCK-BANK-100', tracking_code: null, ls_orders: orders.find(o => o.id === 'o-shipped') },
  { id: 'pay2', order_id: 'o-loading', amount: '50000000', currency: 'IRR', method: 'cash', status: 'pending', paid_at: null, created_at: PAST, bank_reference: null, tracking_code: null, ls_orders: orders.find(o => o.id === 'o-loading') },
];
let settlements = [
  { id: 'set1', vendor_id: 'v1', amount_requested: '50000000', amount_approved: null, status: 'requested', decision_note: null, bank_reference: null, paid_at: null, decided_at: null, created_at: PAST },
  { id: 'set2', vendor_id: 'v1', amount_requested: '20000000', amount_approved: '20000000', status: 'paid', decision_note: 'تسویه ثبت‌شده محلی', bank_reference: 'MOCK-SETTLE-22', paid_at: PAST, decided_at: PAST, created_at: PAST },
];
const profiles = users.map(u => ({ id: u.id, full_name: u.name, phone: '09120000000', role: u.role, avatar_url: null, created_at: PAST }));
const workspaceDefinitions = [
  { code: 'business', title: 'مدیریت کسب‌وکار', description: 'نمای سفارش‌ها و صف کار تحلیلی و مدیریتی', sort_order: 10 },
  { code: 'accounting', title: 'حسابداری', description: 'نمای پرداخت، استرداد و تسویه بدون اختیار تأیید مالی', sort_order: 20 },
  { code: 'credit', title: 'اعتبار', description: 'نمای امتیازهای راهنمای ثبت‌شده و پیگیری اعتبار', sort_order: 30 },
  { code: 'procurement', title: 'تدارکات', description: 'نمای استعلام‌ها و پیشنهادهای ثبت‌شده', sort_order: 40 },
  { code: 'catalog', title: 'کاتالوگ', description: 'نمای وضعیت کالاها و پیگیری تکمیل کاتالوگ', sort_order: 50 },
  { code: 'logistics', title: 'لجستیک', description: 'نمای ارسال‌ها بدون اختیار تغییر وضعیت سفارش', sort_order: 60 },
  { code: 'support', title: 'پشتیبانی', description: 'نمای یادداشت‌های داخلی سفارش و صف پیگیری', sort_order: 70 },
  { code: 'content_seo', title: 'محتوا و سئو', description: 'گردش محتوای فارسی، عربی و ترکیبی با بازبینی انسانی', sort_order: 80 },
];
const workspaceGrants = [
  { user_id: ids.staff, workspace: 'content_seo', capability: 'approve', expires_at: null, granted_by: ids.admin, granted_at: PAST, revoked_by: null, revoked_at: null, note: 'بازبینی محتوای محلی' },
  { user_id: ids.staff, workspace: 'accounting', capability: 'view', expires_at: null, granted_by: ids.admin, granted_at: PAST, revoked_by: null, revoked_at: null, note: null },
  { user_id: ids.staff, workspace: 'procurement', capability: 'operate', expires_at: null, granted_by: ids.admin, granted_at: PAST, revoked_by: null, revoked_at: null, note: null },
];
const workspaceTasks = [
  { id: 'aaaaaaaa-0460-4000-8000-000000000001', workspace: 'content_seo', title: 'بازبینی صفحه معرفی محصول', description: 'بررسی اصطلاحات تجاری پیش از انتشار', status: 'in_progress', priority: 'high', created_by: ids.staff, assigned_to: ids.staff, due_at: '2026-12-05T09:00:00.000Z', related_type: 'none', related_id: null, created_at: PAST, updated_at: PAST },
  { id: 'aaaaaaaa-0460-4000-8000-000000000002', workspace: 'accounting', title: 'تطبیق مشاهده‌ای پرداخت‌ها', description: 'فقط مشاهده؛ تأیید مالی در پنل جداگانه است', status: 'open', priority: 'normal', created_by: ids.admin, assigned_to: ids.staff, due_at: null, related_type: 'payment', related_id: 'pay1', created_at: PAST, updated_at: PAST },
];
const workspaceContent = [
  { id: 'bbbbbbbb-0460-4000-8000-000000000001', workspace: 'content_seo', locale: 'ar', source_locale: 'fa', content_type: 'page', title: 'صفحە comercialی para revisión', slug: 'commercial-page-ar', body: 'این متن آزمایشی عربی برای بررسی بازبینی انسانی محتوای تجاری قبل از انتشار ثبت شده است.', seo_title: 'صفحه تجاری برای بازبینی', seo_description: 'توضیح آزمایشی محتوای تجاری برای بررسی بازبینی انسانی', status: 'in_review', translation_reviewed: false, review_note: null, created_by: ids.staff, updated_by: ids.staff, reviewed_by: null, reviewed_at: null, published_by: null, published_at: null, created_at: PAST, updated_at: PAST },
  { id: 'bbbbbbbb-0460-4000-8000-000000000002', workspace: 'content_seo', locale: 'fa', source_locale: 'fa', content_type: 'blog', title: 'راهنمای انتخاب میلگرد', slug: 'rebar-guide-fa', body: 'این راهنمای آزمایشی برای بررسی گردش محتوا و انتشار پس از تأیید انسانی ثبت شده است.', seo_title: 'راهنمای انتخاب میلگرد', seo_description: 'نکات ثبت‌شده برای بررسی مشخصات میلگرد و واحد فروش', status: 'approved', translation_reviewed: false, review_note: 'اصطلاحات و مشخصات فنی بررسی شد.', created_by: ids.staff, updated_by: ids.admin, reviewed_by: ids.admin, reviewed_at: PAST, published_by: null, published_at: null, created_at: PAST, updated_at: PAST },
];
const aiAgentDefinitions = [
  { code: 'orchestrator', title: 'هماهنگ‌کننده', purpose: 'مسیر درخواست را تشخیص می‌دهد و در صورت نیاز به کارشناس مناسب ارجاع می‌دهد.', tools: ['catalog.search', 'price.history', 'workspace.dashboard', 'order.summary', 'vendor.summary'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'buyer', title: 'مشاور خرید', purpose: 'کاتالوگ و قیمت واقعی را برای تصمیم خرید بررسی و پیش‌نویس استعلام را پیشنهاد می‌کند.', tools: ['catalog.search', 'price.history', 'rfq.create'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'procurement', title: 'تدارکات', purpose: 'استعلام‌ها و صف تدارکات را تحلیل و کار پیگیری را با تأیید انسانی ثبت می‌کند.', tools: ['catalog.search', 'workspace.dashboard', 'task.create'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'market_intelligence', title: 'هوش بازار', purpose: 'تنها بر پایهٔ محصول، فروشنده و تاریخچهٔ قیمت ثبت‌شده تحلیل بازار ارائه می‌کند.', tools: ['catalog.search', 'price.history'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'seller', title: 'مشاور فروشنده', purpose: 'نمای فروشندهٔ مجاز و کاتالوگ واقعی را برای تصمیم‌های فروش خلاصه می‌کند.', tools: ['catalog.search', 'price.history', 'vendor.summary'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'finance', title: 'تحلیل مالی', purpose: 'رکوردهای محدود حسابداری را تحلیل می‌کند و هیچ پرداخت، بازگشت وجه یا تسویه‌ای را تأیید نمی‌کند.', tools: ['workspace.dashboard'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'logistics', title: 'لجستیک', purpose: 'محموله‌های مجاز را بررسی می‌کند و وضعیت سفارش یا ارسال را تغییر نمی‌دهد.', tools: ['workspace.dashboard', 'order.summary'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'support', title: 'پشتیبانی', purpose: 'یادداشت‌های داخلی مجاز را خلاصه و مسیر پیگیری را پیشنهاد می‌کند.', tools: ['workspace.dashboard', 'order.summary'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'seo_content', title: 'محتوا و سئو', purpose: 'محتوا و سئو را با منابع مجاز پیش‌نویس می‌کند؛ انتشار نیازمند تأیید انسانی و بازبینی ترجمه است.', tools: ['workspace.dashboard', 'content.publish'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'business_intelligence', title: 'هوش کسب‌وکار', purpose: 'شاخص‌های محدود کسب‌وکار را گزارش می‌کند و داده‌ای خارج از دسترسی کاربر نمی‌خواند.', tools: ['workspace.dashboard'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
  { code: 'quality_compliance', title: 'کیفیت و انطباق', purpose: 'نقاط بررسی کیفیت و انطباق را از سفارش و کاتالوگ مجاز استخراج می‌کند.', tools: ['catalog.search', 'order.summary'], model: 'local-contract-v1', approval_ttl_minutes: 30 },
];
const aiConversations = [];
const aiRuns = [];
const aiMessages = [];
const aiApprovals = [];
const aiIdempotency = new Map();
let aiExecutions = 0;

const financeSettings = [
  { key: 'refund_commission_mode', value: 'proportional' }, { key: 'settlement_min_amount', value: '10000000' },
  { key: 'settlement_min_days', value: '7' }, { key: 'checkout_deposit_percent', value: '25' },
  { key: 'platform_pricing_enabled', value: 'false' }, { key: 'platform_pricing_default_markup', value: '0' },
];
const appearance = {
  id: 1, primary_color: '#0B6B4F', accent_color: '#F28C28', background_color: '#FFFFFF',
  updated_by: null, updated_at: PAST
};
const moduleRegistry = [
  { key: 'core.market', title: 'بازار محصولات', route: 'products', permission: ['customer', 'admin', 'super_admin'], flag_key: null, phase: 1, status: 'live', sort_order: 10, description: 'کاتالوگ و مقایسه', enabled: null, scope: null, roles: null, rolled_out_percent: null },
  { key: 'core.companies', title: 'شرکت‌ها و شعب', route: 'companies', permission: ['customer', 'admin', 'super_admin'], flag_key: 'multi_company', phase: 2, status: 'beta', sort_order: 60, description: 'چند شرکت و شعبه', enabled: false, scope: 'global', roles: null, rolled_out_percent: 100 },
  { key: 'control.center', title: 'مرکز کنترل سازمانی', route: 'control', permission: ['super_admin'], flag_key: null, phase: 2, status: 'beta', sort_order: 90, description: 'مدیریت ماژول‌ها', enabled: null, scope: null, roles: null, rolled_out_percent: null },
  { key: 'marketing.content', title: 'مخزن محتوا', route: null, permission: ['admin', 'super_admin'], flag_key: 'marketing.content', phase: 6, status: 'beta', sort_order: 131, description: 'گردش محتوای چندزبانه', enabled: true, scope: 'global', roles: null, rolled_out_percent: 100 },
  { key: 'sales.crm', title: 'مدیریت ارتباط مشتری', route: null, permission: ['admin', 'super_admin'], flag_key: null, phase: 3, status: 'planned', sort_order: 100, description: 'فرم چندمرحله‌ای و پیگیری', enabled: null, scope: null, roles: null, rolled_out_percent: null }
];
const auditLogs = [
  { id: 'audit-1', actor_id: ids.superAdmin, action: 'module.flag.set', entity_type: 'ls_feature_flags', entity_id: null, metadata: { module: 'core.companies', next: { enabled: true } }, created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString() },
  { id: 'audit-2', actor_id: ids.admin, action: 'appearance.updated', entity_type: 'appearance', entity_id: null, metadata: { setting_id: 1 }, created_at: new Date(Date.now() - 90 * 60 * 1000).toISOString() },
  { id: 'audit-3', actor_id: ids.superAdmin, action: 'settings.restored', entity_type: 'appearance', entity_id: null, metadata: { restored_from_version: 1 }, created_at: new Date(Date.now() - 180 * 60 * 1000).toISOString() }
];
let settingsVersions = [
  { id: 2, setting_key: 'appearance', version: 2, action: 'save', actor_id: ids.admin, created_at: new Date(Date.now() - 45 * 60 * 1000).toISOString(), snapshot: { primary_color: '#0B6B4F', accent_color: '#F28C28', background_color: '#FFFFFF' } },
  { id: 1, setting_key: 'appearance', version: 1, action: 'seed', actor_id: null, created_at: new Date(Date.now() - 200 * 60 * 1000).toISOString(), snapshot: { primary_color: '#145A7A', accent_color: '#E67E22', background_color: '#F7FAFC' } }
];
const permissionActions = ['view', 'create', 'edit', 'delete', 'approve', 'export', 'publish'];
const platformSettings = new Map([
  ['ui.mode', { mode: 'original' }],
  ['pipeline.steps', { steps: [
    { key: 'placed', label: 'ثبت سفارش', maps_to: 'pending', enabled: true, internal: false },
    { key: 'credit', label: 'بررسی اعتبار', maps_to: 'pending', enabled: true, internal: true },
    { key: 'confirmed', label: 'تأیید سفارش', maps_to: 'confirmed', enabled: true, internal: false },
    { key: 'assigned', label: 'تخصیص فروشنده', maps_to: 'confirmed', enabled: true, internal: true },
    { key: 'qc_start', label: 'شروع کنترل کیفی', maps_to: 'quality_check', enabled: true, internal: false },
    { key: 'qc_done', label: 'تأیید کیفیت', maps_to: 'quality_check', enabled: true, internal: false },
    { key: 'staging', label: 'آماده‌سازی بارگیری', maps_to: 'loading', enabled: true, internal: false },
    { key: 'loading', label: 'بارگیری محموله', maps_to: 'loading', enabled: true, internal: false },
    { key: 'waybill', label: 'صدور بارنامه', maps_to: 'loading', enabled: true, internal: true },
    { key: 'left_warehouse', label: 'خروج از انبار', maps_to: 'shipped', enabled: true, internal: true },
    { key: 'on_road', label: 'حمل جاده‌ای', maps_to: 'shipped', enabled: true, internal: false },
    { key: 'arrived', label: 'رسیدن به مقصد', maps_to: 'shipped', enabled: true, internal: true },
    { key: 'delivered', label: 'تحویل محموله', maps_to: 'delivered', enabled: true, internal: false },
    { key: 'receipt', label: 'تأیید دریافت', maps_to: 'delivered', enabled: true, internal: false },
    { key: 'settlement', label: 'تسویه مالی', maps_to: 'delivered', enabled: true, internal: true },
    { key: 'archive', label: 'بایگانی پرونده', maps_to: 'delivered', enabled: true, internal: true }
  ] }],
  ['landing.config', { template: 'industrial', hero: 'split', sections: [
    { id: 'intro', enabled: true, order: 1, title: 'بازار فولاد، شفاف و قابل پیگیری', body: 'قیمت، موجودی و استعلام در یک محیط یکپارچه.' },
    { id: 'categories', enabled: true, order: 2, title: 'دسته‌بندی محصولات', body: 'میلگرد، تیرآهن، ورق و پروفیل.' },
    { id: 'trust', enabled: true, order: 3, title: 'کنترل کیفیت و مدارک', body: 'مسیر کیفیت و تحویل با سابقه وضعیت.' },
    { id: 'cta', enabled: true, order: 4, title: 'همین حالا استعلام بگیرید', body: 'ثبت درخواست قیمت رایگان است.' }
  ] }]
]);
const platformSettingMeta = new Map([...platformSettings.keys()].map(key => [key, { updated_at: PAST, updated_by: null }]));
let featureControls = [
  'dual_ui', 'landing_builder', 'org_structure', 'workforce_planning', 'kpi', 'legal', 'promotions', 'pipeline'
].map((feature_key, index) => ({ feature_key, enabled: true, access_level: feature_key === 'pipeline' ? 'authenticated' : 'roles', allowed_roles: ['admin', 'super_admin'], responsible_unit: index < 4 ? 'دفتر مدیریت' : null, mobile_enabled: true, desktop_enabled: true, updated_by: null, updated_at: PAST }));
const orgUnits = [
  { id: 'u-sales', name: 'واحد فروش', parent_id: null, manager_name: 'مدیر فروش', headcount_planned: 12, headcount_current: 8, description: 'فروش و ارتباط مشتری', sort_order: 10, active: true },
  { id: 'u-ops', name: 'واحد عملیات', parent_id: null, manager_name: 'مدیر عملیات', headcount_planned: 20, headcount_current: 15, description: 'کیفیت، بارگیری و حمل', sort_order: 20, active: true },
  { id: 'u-qc', name: 'کنترل کیفیت', parent_id: 'u-ops', manager_name: 'کارشناس کیفیت', headcount_planned: 5, headcount_current: 4, description: 'بازرسی محموله', sort_order: 30, active: true }
];
const orgPositions = [
  { id: 'p-1', unit_id: 'u-sales', title: 'کارشناس فروش', role: 'vendor_staff', level: 'mid', headcount: 4, direct_manager: 'مدیر فروش', active: true },
  { id: 'p-2', unit_id: 'u-qc', title: 'بازرس کیفیت', role: 'qc', level: 'senior', headcount: 2, direct_manager: 'کارشناس کیفیت', active: true }
];
const recruitingPlans = [
  { id: 'r-1', unit_id: 'u-sales', position_title: 'کارشناس فروش', headcount: 2, status: 'approved', priority: 'high', budget_min: 200000000, budget_max: 320000000, target_date: '2026-12-20', notes: null },
  { id: 'r-2', unit_id: 'u-ops', position_title: 'مسئول بارگیری', headcount: 1, status: 'proposed', priority: 'normal', budget_min: 150000000, budget_max: 240000000, target_date: '2027-01-15', notes: null }
];
const legalDocs = [
  { id: 'l-1', title: 'آیین‌نامه بازرسی محموله فولادی', category: 'regulation', doc_no: 'REG-12', version: 2, status: 'approved', effective_from: '2026-06-01', effective_to: null, content_length: 4210 },
  { id: 'l-2', title: 'الگوی قرارداد فروش عمده', category: 'contract', doc_no: 'CON-04', version: 1, status: 'draft', effective_from: '2026-12-01', effective_to: null, content_length: 1890 }
];
const discountRows = [
  { id: 'd-1', code: 'NOWRUZ15', title: 'کمپین نوروز', kind: 'percent', value: 15, starts_at: '2026-03-01T00:00:00.000Z', ends_at: '2026-04-05T00:00:00.000Z', status: 'active', margin_checked_pct: 18, redemptions: 3 }
];

const permissionRoles = ['customer', 'vendor_owner', 'vendor_staff', 'operations', 'support', 'qc', 'admin', 'super_admin'];
const permissionOverrides = new Map();
let notifications = [
  { id: 'notif-1', recipient_id: ids.customer, kind: 'order', title: 'سفارش شما تأیید شد', body: 'سفارش چندفروشنده در صف تأمین قرار گرفت.', link: '#/orders', metadata: { order_id: 'o-shipped' }, read_at: null, created_at: new Date(Date.now() - 20 * 60 * 1000).toISOString() },
  { id: 'notif-2', recipient_id: ids.customer, kind: 'document', title: 'مدرک شما بررسی شد', body: null, link: '#/documents', metadata: {}, read_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(), created_at: new Date(Date.now() - 4 * 60 * 60 * 1000).toISOString() },
  { id: 'notif-3', recipient_id: ids.admin, kind: 'finance', title: 'تسویه فروشنده در انتظار تأیید', body: null, link: '#/finance', metadata: {}, read_at: null, created_at: new Date(Date.now() - 30 * 60 * 1000).toISOString() },
  { id: 'notif-4', recipient_id: ids.customer, kind: 'payment', title: 'پرداخت شما ثبت شد', body: null, link: '#/orders', metadata: { order_id: 'o-shipped' }, read_at: null, created_at: new Date(Date.now() - 5 * 60 * 1000).toISOString() }
];
const control = {
  vendorFinanceMode: 'data', checkoutFailuresRemaining: 0, operationsError: false, purchasesError: false,
  largeOrders: false, largeDocumentOrders: false, documentFinalizeFailuresRemaining: 0,
  documentFinalizeLoseResponseRemaining: 0, documentStorageUploadFailuresRemaining: 0,
  demoActive: false, demoProductIds: [], demoVendorIds: []
};
const rpcCalls = [];
const restCalls = [];
const storageCalls = [];
let documents = [
  { id: 'doc1', owner_id: ids.customer, order_id: 'o-shipped', doc_type: 'waybill', file_name: 'بارنامه-محلی.pdf', storage_path: 'mock/doc1.pdf', mime_type: 'application/pdf', size_bytes: 1000, status: 'submitted', review_note: null, created_at: PAST },
  { id: 'doc2', owner_id: ids.vendor, order_id: 'o-shipped', doc_type: 'quality_cert', file_name: 'گواهی-مشترک.pdf', storage_path: 'mock/doc2.pdf', mime_type: 'application/pdf', size_bytes: 1000, status: 'approved', review_note: null, created_at: PAST },
  { id: 'doc3', owner_id: '77777777-7777-4777-8777-777777777777', order_id: 'o-delivered-post', doc_type: 'legal', file_name: 'مدرک-سفارش-دیگر.pdf', storage_path: 'mock/doc3.pdf', mime_type: 'application/pdf', size_bytes: 1000, status: 'submitted', review_note: null, created_at: PAST }
];
let documentEvents = [
  { id: 'event1', document_id: 'doc1', status: 'submitted', previous_status: null, note: 'ثبت مدرک', actor_id: ids.customer, created_at: PAST },
  { id: 'event2', document_id: 'doc2', status: 'submitted', previous_status: null, note: 'ثبت مدرک', actor_id: ids.vendor, created_at: PAST },
  { id: 'event3', document_id: 'doc2', status: 'approved', previous_status: 'submitted', note: null, actor_id: ids.admin, created_at: PAST },
  { id: 'event4', document_id: 'doc3', status: 'submitted', previous_status: null, note: 'ثبت مدرک', actor_id: '77777777-7777-4777-8777-777777777777', created_at: PAST }
];
const crmDaysAgo = n => new Date(Date.now() - n * 864e5).toISOString()
const crmHoursAgo = n => new Date(Date.now() - n * 36e5).toISOString()
const crmStaff = [
  { id: ids.operations, full_name: 'عملیات محلی', role: 'operations' },
  { id: ids.support, full_name: 'پشتیبانی محلی', role: 'support' },
  { id: ids.admin, full_name: 'مدیر محلی', role: 'admin' },
  { id: ids.superAdmin, full_name: 'مدیر ارشد محلی', role: 'super_admin' }
];
const crmLeads = [
  { id: 'lead-1', full_name: 'شرکت ساختمانی آرمان', phone: '09121234567', email: 'info@arman.test', country: 'ایران', city: 'تهران', activity_type: 'شرکت ساختمانی', business_type: 'شرکت ثبت‌شده', project_type: 'برج/ساختمان مسکونی', purchase_volume: '۴۰ تن در ماه', needed_products: ['میلگرد', 'تیرآهن'], tonnage: 40, purchase_timing: '1_month', delivery_location: 'تهران', budget: 2400000000, cooperation_type: 'قرارداد بلندمدت', preferred_contact: 'phone', source: 'signup_form', stage: 'negotiation', score: 86, owner_id: ids.operations, next_followup_at: crmHoursAgo(-20), activity_count: 4, customer_id: ids.customer, created_at: crmDaysAgo(12), updated_at: crmDaysAgo(1), notes: 'برای فاز دوم برج، تأمین میلگرد و تیرآهن', lost_reason: null },
  { id: 'lead-2', full_name: 'گروه صنعتی فولاد شرق', phone: '03133445566', email: 'buy@foladsharg.test', country: 'ایران', city: 'اصفهان', activity_type: 'تولیدی/کارخانه', business_type: 'شرکت ثبت‌شده', project_type: 'سوله/کارخانه', purchase_volume: '۳۰ تن', needed_products: ['ورق', 'پروفیل'], tonnage: 30, purchase_timing: 'immediate', delivery_location: 'اصفهان', budget: 1800000000, cooperation_type: 'خرید مستقیم', preferred_contact: 'whatsapp', source: 'calculator3d', stage: 'qualified', score: 74, owner_id: ids.support, next_followup_at: crmHoursAgo(-6), activity_count: 2, customer_id: null, created_at: crmDaysAgo(9), updated_at: crmDaysAgo(2), notes: null, lost_reason: null },
  { id: 'lead-3', full_name: 'پیمانکاری نوین سازه', phone: '09357778899', email: null, country: 'ایران', city: 'کرج', activity_type: 'پیمانکار', business_type: 'کسب‌وکار خرد', project_type: 'ساختمان تجاری', purchase_volume: '۱۲ تن', needed_products: ['میلگرد'], tonnage: 12, purchase_timing: '3_months', delivery_location: 'کرج', budget: 950000000, cooperation_type: null, preferred_contact: 'phone', source: 'call', stage: 'contacted', score: 61, owner_id: ids.operations, next_followup_at: crmDaysAgo(1), activity_count: 3, customer_id: null, created_at: crmDaysAgo(16), updated_at: crmDaysAgo(3), notes: null, lost_reason: null },
  { id: 'lead-4', full_name: 'برج‌سازی آسمان', phone: '02188776655', email: 'office@aseman.test', country: 'ایران', city: 'تهران', activity_type: 'شرکت ساختمانی', business_type: 'شرکت ثبت‌شده', project_type: 'برج/ساختمان مسکونی', purchase_volume: '۵۵ تن', needed_products: ['تیرآهن', 'ورق'], tonnage: 55, purchase_timing: '1_month', delivery_location: 'تهران', budget: 3100000000, cooperation_type: 'مشارکت در پروژه', preferred_contact: 'email', source: 'website', stage: 'proposal', score: 69, owner_id: ids.support, next_followup_at: crmHoursAgo(-40), activity_count: 5, customer_id: null, created_at: crmDaysAgo(21), updated_at: crmDaysAgo(2), notes: 'پیش‌فاکتور ارسال شد؛ منتظر پاسخ هیئت‌مدیره', lost_reason: null },
  { id: 'lead-5', full_name: 'کارخانه سازه گستر', phone: '04133221100', email: null, country: 'ایران', city: 'تبریز', activity_type: 'تولیدی/کارخانه', business_type: 'شرکت ثبت‌شده', project_type: 'تولید صنعتی', purchase_volume: null, needed_products: [], tonnage: null, purchase_timing: 'unknown', delivery_location: null, budget: null, cooperation_type: null, preferred_contact: 'phone', source: 'signup_form', stage: 'new', score: 38, owner_id: null, next_followup_at: null, activity_count: 0, customer_id: null, created_at: crmHoursAgo(5), updated_at: crmHoursAgo(5), notes: null, lost_reason: null },
  { id: 'lead-6', full_name: 'شرکت عمرانی پارس‌راه', phone: '07136667788', email: 'info@parsrah.test', country: 'ایران', city: 'شیراز', activity_type: 'پیمانکار', business_type: 'شرکت ثبت‌شده', project_type: 'زیرساخت/راه', purchase_volume: '۱۸ تن', needed_products: ['میلگرد', 'تسمه'], tonnage: 18, purchase_timing: '3_months', delivery_location: 'شیراز', budget: 640000000, cooperation_type: 'خرید مستقیم', preferred_contact: 'phone', source: 'referral', stage: 'new', score: 55, owner_id: null, next_followup_at: null, activity_count: 0, customer_id: null, created_at: crmHoursAgo(9), updated_at: crmHoursAgo(9), notes: null, lost_reason: null },
  { id: 'lead-7', full_name: 'مجتمع تجاری الوند', phone: '05138889900', email: 'info@alvand.test', country: 'ایران', city: 'مشهد', activity_type: 'شرکت ساختمانی', business_type: 'شرکت ثبت‌شده', project_type: 'ساختمان تجاری', purchase_volume: '۷۰ تن', needed_products: ['تیرآهن', 'پروفیل'], tonnage: 70, purchase_timing: 'immediate', delivery_location: 'مشهد', budget: 4200000000, cooperation_type: 'قرارداد بلندمدت', preferred_contact: 'phone', source: 'signup_form', stage: 'won', score: 91, owner_id: ids.admin, next_followup_at: null, activity_count: 7, customer_id: null, created_at: crmDaysAgo(38), updated_at: crmDaysAgo(4), notes: 'قرارداد بسته شد؛ تحویل مرحله‌ای', lost_reason: null },
  { id: 'lead-8', full_name: 'تولیدی صنعتی زاگرس', phone: '08333334455', email: null, country: 'ایران', city: 'کرمانشاه', activity_type: 'تولیدی/کارخانه', business_type: 'کسب‌وکار خرد', project_type: 'تولید صنعتی', purchase_volume: '۸ تن', needed_products: ['ورق'], tonnage: 8, purchase_timing: '6_months', delivery_location: 'کرمانشاه', budget: 500000000, cooperation_type: null, preferred_contact: 'sms', source: 'campaign', stage: 'lost', score: 33, owner_id: ids.operations, next_followup_at: null, activity_count: 1, customer_id: null, created_at: crmDaysAgo(30), updated_at: crmDaysAgo(10), notes: null, lost_reason: 'بودجهٔ پروژه تأمین نشد' },
  { id: 'lead-9', full_name: 'دفتر مهندسی آرا', phone: '02166554433', email: 'hello@ara.test', country: 'ایران', city: 'تهران', activity_type: 'مشاور/طراح', business_type: 'کسب‌وکار خرد', project_type: 'ساختمان تجاری', purchase_volume: '۱۵ تن', needed_products: ['قوطی', 'نبشی'], tonnage: 15, purchase_timing: '1_month', delivery_location: 'تهران', budget: 1200000000, cooperation_type: 'مشاوره', preferred_contact: 'email', source: 'campaign', stage: 'negotiation', score: 78, owner_id: ids.support, next_followup_at: crmHoursAgo(-60), activity_count: 3, customer_id: null, created_at: crmDaysAgo(14), updated_at: crmDaysAgo(1), notes: null, lost_reason: null },
  { id: 'lead-10', full_name: 'شرکت ساختمانی البرز', phone: '02833445566', email: null, country: 'ایران', city: 'قزوین', activity_type: 'شرکت ساختمانی', business_type: 'شرکت ثبت‌شده', project_type: 'برج/ساختمان مسکونی', purchase_volume: '۲۲ تن', needed_products: ['میلگرد'], tonnage: 22, purchase_timing: '3_months', delivery_location: 'قزوین', budget: 870000000, cooperation_type: null, preferred_contact: 'phone', source: 'manual', stage: 'contacted', score: 47, owner_id: ids.operations, next_followup_at: crmHoursAgo(-12), activity_count: 2, customer_id: null, created_at: crmDaysAgo(7), updated_at: crmDaysAgo(2), notes: null, lost_reason: null }
];
const crmActivities = [
  { id: 'act-1', lead_id: 'lead-1', kind: 'call_out', outcome: 'interested', note: 'تأیید مشخصات میلگرد A3 و زمان تحویل فاز اول', occurred_at: crmDaysAgo(1), actor_name: 'عملیات محلی', next_action_at: crmHoursAgo(-20) },
  { id: 'act-2', lead_id: 'lead-1', kind: 'meeting', outcome: 'done', note: 'جلسه در دفتر پروژه؛ درخواست پیش‌فاکتور رسمی', occurred_at: crmDaysAgo(4), actor_name: 'عملیات محلی', next_action_at: null },
  { id: 'act-3', lead_id: 'lead-1', kind: 'note', outcome: 'open', note: 'رقبا قیمت پایین‌تر داده‌اند؛ روی زمان تحویل و کیفیت تأکید شد', occurred_at: crmDaysAgo(7), actor_name: 'پشتیبانی محلی', next_action_at: null },
  { id: 'act-4', lead_id: 'lead-1', kind: 'call_in', outcome: 'answered', note: 'تماس اولیه از فرم ثبت‌نام', occurred_at: crmDaysAgo(12), actor_name: 'عملیات محلی', next_action_at: null },
  { id: 'act-5', lead_id: 'lead-2', kind: 'call_out', outcome: 'callback', note: 'درخواست ارسال لیست کامل مقاطع', occurred_at: crmDaysAgo(2), actor_name: 'پشتیبانی محلی', next_action_at: crmHoursAgo(-6) },
  { id: 'act-6', lead_id: 'lead-2', kind: 'email', outcome: 'done', note: 'ارسال کاتالوگ و شرایط پرداخت', occurred_at: crmDaysAgo(5), actor_name: 'پشتیبانی محلی', next_action_at: null }
];
const crmSegments = [
  { id: 'seg-1', name: 'خریداران عمده', member_count: 6, rule: { stages: ['qualified', 'proposal', 'negotiation'], min_budget: 1000000000 } },
  { id: 'seg-2', name: 'پیگیری فوری', member_count: 3, rule: { stages: ['new', 'contacted'], min_score: 40 } }
];
const crmFields = [
  { id: 'fld-1', key: 'industry_code', label: 'کد صنعت', type: 'select', options: ['A1', 'B2', 'C3'], required: false, active: true, sort_order: 10 },
  { id: 'fld-2', key: 'company_size', label: 'تعداد کارکنان', type: 'number', options: [], required: false, active: true, sort_order: 20 },
  { id: 'fld-3', key: 'source_channel', label: 'کانال آشنایی', type: 'text', options: [], required: false, active: false, sort_order: 30 }
];
const crmCustomValues = new Map();
function crmStatsPayload() {
  const by = {};
  for (const key of ['new', 'contacted', 'qualified', 'proposal', 'negotiation', 'won', 'lost', 'archived']) by[key] = crmLeads.filter(l => l.stage === key).length;
  const won = by.won;
  const closed = won + by.lost;
  const scores = crmLeads.map(l => Number(l.score) || 0);
  const openStages = ['new', 'contacted', 'qualified', 'proposal', 'negotiation'];
  return {
    total: crmLeads.length,
    won,
    conversion_rate: closed ? Math.round(won / closed * 1000) / 10 : 0,
    avg_score: scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : 0,
    new_30d: crmLeads.filter(l => new Date(l.created_at).getTime() > Date.now() - 30 * 864e5).length,
    followups_due: crmLeads.filter(l => l.next_followup_at && new Date(l.next_followup_at).getTime() < Date.now() && openStages.includes(l.stage)).length,
    open_value: crmLeads.filter(l => openStages.includes(l.stage)).reduce((s, l) => s + (Number(l.budget) || 0), 0),
    won_value: crmLeads.filter(l => l.stage === 'won').reduce((s, l) => s + (Number(l.budget) || 0), 0),
    orders_value: 1850000000,
    orders_linked: 2,
    by_stage: by
  };
}
const storageObjects = new Map([
  ['mock/doc1.pdf', { bucket_id: 'sazeyar-docs', name: 'mock/doc1.pdf', owner: ids.customer, metadata: { size: 1000, mimetype: 'application/pdf' }, body: Buffer.from('%PDF-local-mock') }],
  ['mock/doc2.pdf', { bucket_id: 'sazeyar-docs', name: 'mock/doc2.pdf', owner: ids.vendor, metadata: { size: 1000, mimetype: 'application/pdf' }, body: Buffer.from('%PDF-local-mock') }],
  ['mock/doc3.pdf', { bucket_id: 'sazeyar-docs', name: 'mock/doc3.pdf', owner: '77777777-7777-4777-8777-777777777777', metadata: { size: 1000, mimetype: 'application/pdf' }, body: Buffer.from('%PDF-local-mock') }]
]);
const checkoutByOffers = new Map();
let sequence = 0;
const nextId = prefix => `${prefix}-mock-${++sequence}`;

function token(user) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: user.id, role: 'authenticated', email: user.email, exp: 4102444800, aud: 'authenticated' })}.local-mock-signature`;
}
function userFromRequest(req) {
  const raw = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  try {
    const payload = JSON.parse(Buffer.from(raw.split('.')[1] || '', 'base64url').toString());
    return users.find(u => u.id === payload.sub) || null;
  } catch { return null; }
}
function activeWorkspaceGrants(user) {
  if (!user) return [];
  if (isAdminRole(user.role)) return workspaceDefinitions.map(workspace => ({ ...workspace, workspace: workspace.code, capability: 'approve', expires_at: null }));
  return workspaceGrants.filter(grant => grant.user_id === user.id && !grant.revoked_at && (!grant.expires_at || new Date(grant.expires_at).getTime() > Date.now()))
    .map(grant => ({ ...workspaceDefinitions.find(workspace => workspace.code === grant.workspace), ...grant }));
}
function workspaceCan(user, workspace, capability = 'view') {
  const rank = { view: 1, operate: 2, approve: 3 };
  return activeWorkspaceGrants(user).some(grant => grant.workspace === workspace && rank[grant.capability] >= rank[capability]);
}
function cors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'authorization,apikey,content-type,prefer,range,accept-profile,content-profile,x-client-info,x-supabase-api-version,x-retry-count,x-upsert,cache-control');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PATCH,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Range,Range');
}
function json(res, status, data, extra = {}) {
  cors(res);
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body), ...extra });
  res.end(body);
}
function error(res, status, message, code = 'MOCK_ERROR') { json(res, status, { code, message, details: null, hint: null }); }
async function rawBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  return Buffer.concat(chunks);
}
async function body(req) {
  const raw = await rawBody(req);
  if (!raw.length) return {};
  try { return JSON.parse(raw.toString()); } catch { return {}; }
}
function parseIn(value) {
  const clean = item => String(item ?? '').trim().replace(/^"|"$/g, '').replace(/^eq\./, '');
  const match = String(value || '').match(/^in\.\(([^)]*)\)$/);
  return match ? match[1].split(',').map(clean) : [clean(value)];
}
function enrich(table, row) {
  const out = clone(row);
  if (table === 'ls_products') {
    out.ls_categories = categories.find(c => c.id === row.category_id) || null;
    out.ls_vendors = vendors.find(v => v.id === row.vendor_id) || null;
    out.ls_product_prices = prices.filter(p => p.product_id === row.id);
    out.ls_inventory = inventory.filter(p => p.product_id === row.id);
  }
  if (table === 'ls_orders') {
    out.ls_vendors = vendors.find(v => v.id === row.vendor_id) || null;
    out.ls_quotes = quotes.find(q => q.id === row.quote_id) || { notes: row.request_notes };
    out.ls_order_items = (out.ls_order_items || []).map(item => ({ ...item, ls_products: products.find(p => p.id === item.product_id) || null }));
    out.ls_payments = payments.filter(p => p.order_id === row.id).map(({ ls_orders, ...p }) => p);
  }
  if (table === 'ls_payments') out.ls_orders = orders.find(o => o.id === row.order_id) || null;
  if (table === 'ls_quotes') {
    out.ls_quote_items = quoteItems.filter(item => item.quote_id === row.id).map(item => ({ ...item, ls_products: products.find(p => p.id === item.product_id) || null }));
    out.ls_quote_vendor_assignments = assignments.filter(item => item.quote_id === row.id);
  }
  if (table === 'ls_quote_items') out.ls_products = products.find(p => p.id === row.product_id) || null;
  if (table === 'ls_quote_offers') {
    out.ls_quote_offer_items = (out.ls_quote_offer_items || []).map(item => ({
      ...item,
      unit: item.unit || products.find(p => p.id === item.product_id)?.unit || null,
      ls_products: products.find(p => p.id === item.product_id) || null,
    }));
    out.ls_vendors = vendors.find(v => v.id === row.vendor_id) || null;
  }
  if (table === 'ls_purchases_021') {
    out.ls_purchase_parts_021 = (out.ls_purchase_parts_021 || []).map(p => ({
      order_id: p.order_id,
      ls_orders: orders.find(o => o.id === p.order_id) || null,
    }));
  }
  if (table === 'ls_purchase_parts_021') {
    out.ls_orders = orders.find(o => o.id === row.order_id) || null;
    out.ls_purchases_021 = purchases.find(p => p.id === row.purchase_id) || null;
  }
  if (table === 'ls_vendor_users') out.ls_vendors = vendors.find(v => v.id === row.vendor_id) || null;
  if (table === 'ls_branches') out.ls_companies = row.company_id ? { id: row.company_id, name: 'شرکت خریدار محلی' } : null;
  return out;
}
function canAccessOrder(user, orderId) {
  if (!user || !orderId) return false;
  if (isAdminRole(user.role)) return true;
  const order = orders.find(item => item.id === orderId);
  if (!order) return false;
  if (user.role === 'customer') return order.customer_id === user.id;
  return user.role.startsWith('vendor') && order.vendor_id === 'v1';
}
function visibleDocuments(user) {
  if (!user) return [];
  if (isAdminRole(user.role)) return documents;
  return documents.filter(doc => doc.owner_id === user.id || canAccessOrder(user, doc.order_id));
}
function rowsFor(table, user) {
  switch (table) {
    case 'ls_products': return products;
    case 'ls_vendors': return vendors;
    case 'ls_categories': return categories;
    case 'ls_profiles': return isAdminRole(user?.role) ? profiles : profiles.filter(p => p.id === user?.id);
    case 'ls_favorites': return [];
    case 'ls_product_specs': return productSpecs;
    case 'ls_orders': {
      if (!user) return [];
      let scoped = user.role === 'customer' ? orders.filter(o => o.customer_id === user.id) : user.role.startsWith('vendor') ? orders.filter(o => o.vendor_id === 'v1') : orders;
      if (control.largeOrders && user.role === 'customer') {
        const extra = Array.from({ length: 22 }, (_, index) => ({
          id: `o-page-${index}`, order_number: `PAGE-${String(index + 1).padStart(3, '0')}`, customer_id: ids.customer, vendor_id: 'v1', status: 'pending',
          total_amount: '1000000', currency: 'IRR', delivery_city: 'تهران', eta: null, created_at: new Date(Date.parse(PAST) + index * 1000).toISOString(),
          quote_id: null, branch_id: null, request_notes: 'رکورد آزمایشی صفحه‌بندی محلی', ls_vendors: vendors[0], ls_quotes: { notes: 'رکورد آزمایشی صفحه‌بندی محلی' },
          ls_order_items: [], ls_order_status_history: []
        }));
        scoped = [...scoped, ...extra]
      }
      if (control.largeDocumentOrders && user.role === 'customer') {
        const extra = Array.from({ length: 112 }, (_, index) => ({
          id: `o-doc-page-${index}`, order_number: `DOC-${String(index + 1).padStart(3, '0')}`, customer_id: ids.customer, vendor_id: 'v1', status: 'pending',
          total_amount: '1000000', currency: 'IRR', delivery_city: 'تهران', eta: null, created_at: new Date(Date.parse(PAST) + index * 1000).toISOString(),
          quote_id: null, branch_id: null, request_notes: 'رکورد آزمایشی جستجوی مدارک', ls_vendors: vendors[0], ls_quotes: { notes: 'رکورد آزمایشی جستجوی مدارک' },
          ls_order_items: [], ls_order_status_history: []
        }));
        scoped = [...scoped, ...extra]
      }
      return scoped
    }
    case 'ls_quotes':
      if (user?.role === 'customer') return quotes;
      if (user?.role === 'vendor_owner') return quotes.filter(q => assignments.some(a => a.quote_id === q.id && a.vendor_id === 'v1'));
      return isAdminRole(user?.role) ? quotes : [];
    case 'ls_quote_offers':
      if (!user) return [];
      if (user.role === 'customer') return offers.filter(offer => quotes.find(q => q.id === offer.quote_id)?.customer_id === user.id);
      if (user.role === 'vendor_owner') return offers.filter(offer => offer.vendor_id === 'v1');
      return isAdminRole(user.role) ? offers : [];
    case 'ls_quote_items': {
      if (!user) return [];
      if (user.role === 'customer') return quoteItems.filter(item => quotes.find(q => q.id === item.quote_id)?.customer_id === user.id);
      if (user.role === 'vendor_owner') return quoteItems.filter(item => quotes.find(q => q.id === item.quote_id && assignments.some(a => a.quote_id === q.id && a.vendor_id === 'v1')));
      return isAdminRole(user.role) ? quoteItems : [];
    }
    case 'ls_quote_offer_items':
      if (!user) return [];
      return offers.filter(offer => isAdminRole(user.role) || (user.role === 'customer' && quotes.find(q => q.id === offer.quote_id)?.customer_id === user.id) || (user.role === 'vendor_owner' && offer.vendor_id === 'v1')).flatMap(offer => offer.ls_quote_offer_items);
    case 'ls_quote_vendor_assignments': return assignments.filter(a => user?.role !== 'vendor_owner' || a.vendor_id === 'v1');
    case 'ls_vendor_users': return user?.role === 'vendor_owner' ? [{ vendor_id: 'v1', user_id: user.id, ls_vendors: vendors[0] }] : [];
    case 'ls_branches': return user ? [{ id: 'b1', name: 'شعبه مرکزی', city: 'تهران', company_id: 'co1', owner_id: user.id }] : [];
    case 'ls_companies': return user ? [{ id: 'co1', name: 'شرکت خریدار محلی', legal_name: 'شرکت خریدار محلی', national_id: 'MOCK', active: true, owner_id: user.id, created_at: PAST, updated_at: PAST }] : [];
    case 'ls_branch_members': return [];
    case 'ls_feature_flags': return [{ key: 'multi_company', enabled: true, updated_at: PAST }];
    case 'ls_purchases_021': return user?.role === 'customer' ? purchases : purchases;
    case 'ls_purchase_parts_021': return purchases.flatMap(p => (p.ls_purchase_parts_021 || []).map(x => ({ ...x, purchase_id: p.id })));
    case 'ls_payments': return payments;
    case 'ls_settlements': return settlements;
    case 'ls_refunds': return [];
    case 'ls_finance_settings': return financeSettings;
    case 'ls_ad_campaigns': return [];
    case 'ls_contact_requests': return [];
    case 'ls_credit_scores': return [];
    case 'ls_documents': return visibleDocuments(user);
    case 'ls_document_events': return documentEvents.filter(event => visibleDocuments(user).some(doc => doc.id === event.document_id));
    case 'ls_workspace_grants_046': return isAdminRole(user?.role) ? workspaceGrants : workspaceGrants.filter(grant => grant.user_id === user?.id);
    case 'ls_workspace_tasks_046': return isAdminRole(user?.role) ? workspaceTasks : workspaceTasks.filter(task => workspaceCan(user, task.workspace, 'view'));
    case 'ls_workspace_content_046': return isAdminRole(user?.role) ? workspaceContent : workspaceContent.filter(content => workspaceCan(user, content.workspace, 'view'));
    case 'ls_appearance_settings_049': return [appearance];
    default: return [];
  }
}
function rest(req, res, url, user) {
  const table = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1));
  restCalls.push({ table, user: user?.role || 'guest', query: Object.fromEntries(url.searchParams), accept: String(req.headers.accept || ''), at: new Date().toISOString() });
  if (table.startsWith('ls_workspace') && req.method !== 'GET') return error(res, 403, 'Workspace mutations require guarded RPCs');
  if (['ls_documents', 'ls_document_events'].includes(table) && req.method !== 'GET') return error(res, 403, 'Document mutations require guarded RPCs');
  if (table === 'ls_appearance_settings_049' && req.method !== 'GET') return error(res, 403, 'Appearance mutations require guarded RPCs');
  if (control.vendorFinanceMode === 'error' && ['ls_payments', 'ls_settlements'].includes(table)) {
    return error(res, 503, `Mock ${table} read failed`);
  }
  if (control.vendorFinanceMode === 'empty' && ['ls_payments', 'ls_settlements'].includes(table)) {
    return json(res, 200, [], { 'Content-Range': '*/0' });
  }
  let rows = rowsFor(table, user);
  for (const [key, value] of url.searchParams) {
    if (key === 'select' || key === 'order' || key === 'limit' || key === 'offset' || key === 'on_conflict' || key === 'columns') continue;
    if (key.endsWith('.count')) continue;
    if (String(value).startsWith('ilike.')) {
      const needle = String(value).slice(6).replace(/^%|%$/g, '').toLocaleLowerCase();
      rows = rows.filter(row => String(row[key] || '').toLocaleLowerCase().includes(needle));
    } else if (key.startsWith('in.')) {
      const column = key.slice(3);
      const values = parseIn(value);
      rows = rows.filter(row => {
        if (column.includes('.')) {
          const [relation, relatedColumn] = column.split('.');
          const embedded = row[relation];
          if (Array.isArray(embedded)) return embedded.some(item => values.includes(String(item?.[relatedColumn])));
          return values.includes(String(embedded?.[relatedColumn]));
        }
        return values.includes(String(row[column]));
      });
    } else if (key.includes('.')) {
      const [relation, column] = key.split('.');
      const values = parseIn(value);
      rows = rows.filter(row => {
        const embedded = row[relation];
        if (Array.isArray(embedded)) return embedded.some(item => values.includes(String(item?.[column])));
        return values.includes(String(embedded?.[column]));
      });
    } else if (String(value).startsWith('in.(')) {
      const values = parseIn(value);
      rows = rows.filter(row => values.includes(String(row[key])));
    } else {
      rows = rows.filter(row => String(row[key]) === String(value).replace(/^eq\./, ''));
    }
  }
  const order = url.searchParams.get('order');
  if (order) {
    const [column, opts] = order.split('.');
    rows.sort((a, b) => String(a[column] || '').localeCompare(String(b[column] || '')) * (opts === 'desc' ? -1 : 1));
  }
  const offset = Number(url.searchParams.get('offset') || 0);
  const limit = url.searchParams.has('limit') ? Number(url.searchParams.get('limit')) : rows.length;
  const total = rows.length;
  rows = rows.slice(offset, offset + limit).map(row => enrich(table, row));
  const accept = String(req.headers.accept || '');
  if (accept.includes('vnd.pgrst.object')) {
    if (rows.length !== 1) return error(res, 406, 'JSON object requested, multiple (or no) rows returned', 'PGRST116');
    return json(res, 200, rows[0], { 'Content-Range': `${offset}-${offset}/${total}` });
  }
  json(res, 200, rows, { 'Content-Range': rows.length ? `${offset}-${offset + rows.length - 1}/${total}` : `*/${total}`, Prefer: 'handling=strict' });
}
async function storage(req, res, url, user) {
  const uploadPrefix = '/storage/v1/object/sazeyar-docs/';
  const signPrefix = '/storage/v1/object/sign/sazeyar-docs/';
  const authenticatedPrefix = '/storage/v1/object/authenticated/sazeyar-docs/';
  if (url.pathname.startsWith(uploadPrefix) && req.method === 'POST') {
    const path = decodeURIComponent(url.pathname.slice(uploadPrefix.length));
    storageCalls.push({ action: 'upload', path, user: user?.role || 'guest', at: new Date().toISOString() });
    if (!user) return error(res, 403, 'Authentication required');
    if (control.documentStorageUploadFailuresRemaining > 0) {
      control.documentStorageUploadFailuresRemaining--;
      return error(res, 503, 'Network request failed before storage upload');
    }
    if (storageObjects.has(path)) return error(res, 409, 'The resource already exists');
    const raw = await rawBody(req);
    const mime = String(req.headers['content-type'] || '').split(';')[0];
    if (!raw.length || raw.length > 10 * 1024 * 1024 || !['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime)) return error(res, 400, 'Invalid storage payload');
    storageObjects.set(path, { bucket_id: 'sazeyar-docs', name: path, owner: user.id, metadata: { size: raw.length, mimetype: mime }, body: raw });
    return json(res, 200, { Key: path });
  }
  if (url.pathname.startsWith(signPrefix) && req.method === 'POST') {
    const path = decodeURIComponent(url.pathname.slice(signPrefix.length));
    storageCalls.push({ action: 'sign', path, user: user?.role || 'guest', at: new Date().toISOString() });
    const object = storageObjects.get(path);
    const registered = documents.some(doc => doc.storage_path === path);
    if (!user || !object || (object.owner !== user.id && !(registered && visibleDocuments(user).some(doc => doc.storage_path === path)))) return error(res, 403, 'Storage access denied');
    return json(res, 200, { signedURL: `/storage/v1/object/authenticated/sazeyar-docs/${encodeURIComponent(path)}?token=local-${randomUUID()}` });
  }
  if (url.pathname.startsWith(authenticatedPrefix) && req.method === 'GET') {
    const path = decodeURIComponent(url.pathname.slice(authenticatedPrefix.length));
    const object = storageObjects.get(path);
    if (!object) return error(res, 404, 'Storage object not found');
    cors(res);
    res.writeHead(200, { 'Content-Type': object.metadata.mimetype, 'Content-Length': object.body.length });
    return res.end(object.body);
  }
  if (url.pathname === '/storage/v1/object/sazeyar-docs' && req.method === 'DELETE') {
    const payload = await body(req);
    const paths = Array.isArray(payload.prefixes) ? payload.prefixes : [];
    storageCalls.push({ action: 'remove', paths, user: user?.role || 'guest', at: new Date().toISOString() });
    if (!user) return error(res, 403, 'Authentication required');
    if (paths.some(path => documents.some(doc => doc.storage_path === path))) return error(res, 403, 'Registered documents cannot be removed');
    const removed = paths.filter(path => {
      const object = storageObjects.get(path);
      if (!object || object.owner !== user.id) return false;
      storageObjects.delete(path);
      return true;
    });
    return json(res, 200, removed.map(path => ({ name: path })));
  }
  return error(res, 405, 'Storage method not supported in local mock');
}
function operationsOrders() {
  return orders.map(o => ({
    id: o.id, order_number: o.order_number, status: o.status, total_amount: o.total_amount, currency: o.currency,
    created_at: o.created_at, eta: o.eta, delivery_city: o.delivery_city, customer_name: profiles.find(p => p.id === o.customer_id)?.full_name,
    customer_phone: profiles.find(p => p.id === o.customer_id)?.phone, vendor_name: vendors.find(v => v.id === o.vendor_id)?.name,
    vendor_city: vendors.find(v => v.id === o.vendor_id)?.city, request_notes: o.request_notes,
    items: o.ls_order_items.map(i => ({ product_name: i.ls_products.name, quantity: i.quantity, unit: i.unit, unit_price: i.unit_price })),
    history: o.ls_order_status_history,
    shipments: o.status === 'shipped' || o.status === 'delivered' ? [{ status: 'in_transit', carrier: 'حمل‌ونقل محلی', tracking_code: `MOCK-${o.order_number}`, destination_city: o.delivery_city, created_at: PAST }] : [],
    support_notes: o.id === 'o-ops-shipped' ? [{ note: 'پیگیری تلفنی خریدار انجام شد.', author_name: 'پشتیبانی محلی', created_at: PAST }] : [],
    delivery_confirmation: o.status === 'delivered' ? { note: 'محموله کامل دریافت شد.', confirmed_at: PAST } : null,
  }));
}
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function decimalText(value) {
  return String(value ?? '').replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').trim();
}
function validateStructuredOffer(offer) {
  const quote = quotes.find(q => q.id === offer.quote_id);
  if (quote?.request_mode !== 'structured') return null;
  const requested = quoteItems.filter(item => item.quote_id === quote.id);
  const offered = offer.ls_quote_offer_items || [];
  if (quote.vendor_id !== offer.vendor_id) return 'فروشندهٔ پیشنهاد با درخواست تطبیق ندارد';
  if (!requested.length || requested.length > 100 || requested.length !== offered.length) return 'پیشنهاد باید دقیقاً همه اقلام درخواست را پوشش دهد';
  const requestedIds = new Set();
  for (const item of requested) {
    if (!UUID_PATTERN.test(item.id) || !UUID_PATTERN.test(item.product_id) || requestedIds.has(item.id)) return 'اقلام درخواست تکراری یا نامعتبر هستند';
    requestedIds.add(item.id);
  }
  const offeredIds = new Set();
  const offeredProducts = new Set();
  let amount = 0;
  for (const line of offered) {
    const request = requested.find(item => item.id === line.quote_item_id);
    const product = products.find(p => p.id === line.product_id);
    const quantity = decimalText(line.quantity);
    const price = decimalText(line.unit_price);
    if (!request || !UUID_PATTERN.test(line.quote_item_id) || offeredIds.has(line.quote_item_id) || offeredProducts.has(line.product_id)) return 'قلم پیشنهاد با درخواست تطبیق ندارد';
    if (!product || product.vendor_id !== offer.vendor_id || product.status !== 'active' || request.product_id !== line.product_id || decimalText(request.requested_quantity) !== quantity || request.requested_unit !== line.unit || product.unit !== line.unit) return 'کالا، واحد یا مقدار پیشنهاد با درخواست تطبیق ندارد';
    if (!/^\d{1,11}(\.\d{1,3})?$/.test(quantity) || !/[1-9]/.test(quantity) || !/^\d{1,16}(\.\d{1,2})?$/.test(price) || !/[1-9]/.test(price)) return 'مقدار یا قیمت واحد پیشنهاد معتبر نیست';
    offeredIds.add(line.quote_item_id);
    offeredProducts.add(line.product_id);
    amount += Math.round(Number(quantity) * Number(price) * 100) / 100;
  }
  amount = Math.round(amount * 100) / 100;
  if (Math.abs(amount - Number(offer.total_amount)) > 0.0001) return 'مبلغ پیشنهاد با مجموع اقلام تطبیق ندارد';
  return null;
}
function workspaceDashboard(user, workspace, limit = 20, offset = 0) {
  let source = [];
  if (workspace === 'business') source = orders.map(order => ({ id: order.id, kind: 'order', title: order.order_number, status: order.status, amount: order.total_amount, currency: order.currency, created_at: order.created_at, meta: { city: order.delivery_city, eta: order.eta } }));
  if (workspace === 'accounting') source = [
    ...payments.map(payment => ({ id: payment.id, kind: 'payment', title: orders.find(order => order.id === payment.order_id)?.order_number || payment.order_id, status: payment.status, amount: payment.amount, currency: payment.currency, created_at: payment.created_at, meta: { order_id: payment.order_id, method: payment.method } })),
    ...settlements.map(settlement => ({ id: settlement.id, kind: 'settlement', title: vendors.find(vendor => vendor.id === settlement.vendor_id)?.name || settlement.vendor_id, status: settlement.status, amount: settlement.amount_approved || settlement.amount_requested, currency: 'IRR', created_at: settlement.created_at, meta: { vendor_id: settlement.vendor_id, amount_requested: settlement.amount_requested } })),
  ];
  if (workspace === 'procurement') source = quotes.filter(quote => quote.status !== 'draft').map(quote => ({ id: quote.id, kind: 'rfq', title: `خریدار • ${quote.id.slice(0, 8)}`, status: quote.status, amount: null, currency: null, created_at: quote.requested_at, meta: { request_mode: quote.request_mode, excerpt: quote.notes.slice(0, 240), vendor_count: assignments.filter(item => item.quote_id === quote.id).length, offer_count: offers.filter(offer => offer.quote_id === quote.id).length } }));
  if (workspace === 'catalog') source = products.map(product => ({ id: product.id, kind: 'product', title: product.name, status: product.status, amount: null, currency: null, created_at: product.created_at, meta: { sku: product.sku, vendor: vendors.find(vendor => vendor.id === product.vendor_id)?.name, brand: product.brand, unit: product.unit } }));
  if (workspace === 'logistics') source = orders.filter(order => ['shipped', 'delivered'].includes(order.status)).map(order => ({ id: `shipment-${order.id}`, kind: 'shipment', title: order.order_number, status: 'in_transit', amount: null, currency: null, created_at: order.created_at, meta: { order_id: order.id, order_status: order.status, carrier: 'حمل‌ونقل محلی', tracking_code: `MOCK-${order.order_number}`, eta: order.eta } }));
  if (workspace === 'support') source = orders.flatMap(order => (operationsOrders().find(item => item.id === order.id)?.support_notes || []).map((note, index) => ({ id: `${order.id}-note-${index}`, kind: 'support_note', title: order.order_number, status: order.status, amount: null, currency: null, created_at: note.created_at, meta: { order_id: order.id, author: note.author_name, note: note.note } })));
  if (workspace === 'content_seo') source = workspaceContent.map(content => ({ id: content.id, kind: content.content_type, title: content.title, status: content.status, amount: null, currency: null, created_at: content.updated_at, meta: { locale: content.locale, slug: content.slug, translation_reviewed: content.translation_reviewed } }));
  source.sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || String(b.id).localeCompare(String(a.id)));
  const items = source.slice(offset, offset + limit);
  const tasks = workspaceTasks.filter(task => task.workspace === workspace);
  return { workspace, items, total: source.length, has_more: offset + items.length < source.length, tasks: { open: tasks.filter(task => task.status === 'open').length, in_progress: tasks.filter(task => task.status === 'in_progress').length, blocked: tasks.filter(task => task.status === 'blocked').length }, generated_at: new Date().toISOString() };
}
function rpc(req, res, url, user, payload) {
  const fn = decodeURIComponent(url.pathname.split('/').filter(Boolean).at(-1));
  rpcCalls.push({ fn, user: user?.role || 'guest', payload: clone(payload), at: new Date().toISOString() });
  if (control.operationsError && fn === 'ls_operations_workspace_037') return error(res, 503, 'Mock operations service unavailable');
  if (control.purchasesError && fn === 'ls_checkout_config_036') return error(res, 503, 'Mock checkout service unavailable');
  switch (fn) {
    case 'ls_demo_mode_070': return json(res, 200, { active: Boolean(control.demoActive) });
    case 'ls_demo_public_072': return json(res, 200, {
      active: Boolean(control.demoActive),
      product_ids: control.demoActive ? clone(control.demoProductIds) : [],
      vendor_ids: control.demoActive ? clone(control.demoVendorIds) : []
    });
    case 'ls_module_enabled_050': return json(res, 200, control.viewFlags?.[payload.p_key] !== false);
    case 'ls_list_modules_050': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      return json(res, 200, { modules: clone(moduleRegistry), can_manage: user.role === 'super_admin' });
    }
    case 'ls_set_module_flag_050': {
      if (user?.role !== 'super_admin') return error(res, 403, 'Super administrator access required');
      const module = moduleRegistry.find(item => item.key === payload.p_module_key);
      if (!module) return error(res, 404, 'Module not found');
      if (!module.flag_key) return error(res, 400, 'This module has no feature flag');
      module.enabled = Boolean(payload.p_enabled);
      if (payload.p_roles) { module.scope = 'roles'; module.roles = payload.p_roles; }
      else if (payload.p_percent !== null && payload.p_percent !== undefined) { module.scope = 'percent'; module.rolled_out_percent = payload.p_percent; }
      else { module.scope = 'global'; module.roles = null; module.rolled_out_percent = 100; }
      return json(res, 200, { module: module.key, flag: module.flag_key, enabled: module.enabled, roles: module.roles, rolled_out_percent: module.rolled_out_percent, updated_at: new Date().toISOString() });
    }
    case 'ls_search_audit_052': {
      if (user?.role !== 'super_admin') return error(res, 403, 'Super administrator access required');
      const limit = Math.min(Math.max(Number(payload.p_limit ?? 50), 1), 200);
      const offset = Math.max(Number(payload.p_offset ?? 0), 0);
      const term = String(payload.p_query || '').trim().toLowerCase();
      const action = String(payload.p_action || '').trim();
      const filtered = auditLogs.filter(row =>
        (!action || row.action === action) &&
        (!term
          || row.action.toLowerCase().includes(term)
          || String(row.entity_type || '').toLowerCase().includes(term)
          || JSON.stringify(row.metadata).toLowerCase().includes(term)));
      return json(res, 200, { total: filtered.length, limit, offset, rows: clone(filtered.slice(offset, offset + limit)) });
    }
    case 'ls_list_settings_versions_051': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      const limit = Math.min(Math.max(Number(payload.p_limit ?? 20), 1), 100);
      return json(res, 200, { setting_key: payload.p_key || 'appearance', versions: clone(settingsVersions.slice(0, limit)) });
    }
    case 'ls_restore_settings_051': {
      if (user?.role !== 'super_admin') return error(res, 403, 'Super administrator access required');
      const version = settingsVersions.find(item => String(item.id) === String(payload.p_version_id));
      if (!version) return error(res, 404, 'Settings version not found');
      if (payload.p_expected_updated_at && payload.p_expected_updated_at !== appearance.updated_at) return error(res, 409, 'Appearance changed concurrently');
      appearance.primary_color = version.snapshot.primary_color;
      appearance.accent_color = version.snapshot.accent_color;
      appearance.background_color = version.snapshot.background_color;
      appearance.updated_by = user.id;
      appearance.updated_at = new Date().toISOString();
      const nextVersion = Math.max(...settingsVersions.map(item => Number(item.version))) + 1;
      const nextId = Math.max(...settingsVersions.map(item => Number(item.id))) + 1;
      settingsVersions.unshift({ id: nextId, setting_key: 'appearance', version: nextVersion, action: 'restore', actor_id: user.id, created_at: appearance.updated_at, snapshot: clone(version.snapshot) });
      return json(res, 200, { restored_from_version: version.version, snapshot: { ...clone(version.snapshot), updated_at: appearance.updated_at } });
    }
    case 'ls_list_permissions_053': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      return json(res, 200, {
        actions: permissionActions,
        roles: permissionRoles,
        modules: moduleRegistry.map(mod => {
          const overrides = {};
          for (const [key, value] of permissionOverrides) {
            const [role, moduleKey, action] = key.split(':');
            if (moduleKey === mod.key) overrides[`${role}:${action}`] = clone(value);
          }
          return { key: mod.key, title: mod.title, permission: mod.permission, overrides };
        }),
        can_manage: user.role === 'super_admin'
      });
    }
    case 'ls_set_permission_053': {
      if (user?.role !== 'super_admin') return error(res, 403, 'Super administrator access required');
      const targetRole = String(payload.p_role || '');
      const action = String(payload.p_action || '');
      if (targetRole === 'super_admin') return error(res, 400, 'super_admin access cannot be restricted');
      if (!permissionRoles.includes(targetRole)) return error(res, 400, 'Unknown role');
      if (!permissionActions.includes(action)) return error(res, 400, 'Unknown permission action');
      const module = moduleRegistry.find(item => item.key === payload.p_module_key);
      if (!module) return error(res, 404, 'Module not found');
      const baseline = action === 'view' && module.permission.includes(targetRole);
      const allowed = payload.p_allowed === null || payload.p_allowed === undefined ? baseline : Boolean(payload.p_allowed);
      const updatedAt = new Date().toISOString();
      permissionOverrides.set(`${targetRole}:${module.key}:${action}`, { allowed, updated_at: updatedAt });
      auditLogs.unshift({ id: nextId('audit'), actor_id: user.id, action: 'rbac.permission.set', entity_type: 'ls_role_permissions_053', entity_id: null, metadata: { role: targetRole, module: module.key, action, baseline_allowed: baseline, allowed }, created_at: updatedAt });
      return json(res, 200, { role: targetRole, module: module.key, action, allowed, baseline, updated_at: updatedAt });
    }
    case 'ls_list_notifications_054': {
      if (!user) return error(res, 403, 'Authentication required');
      const limit = Math.min(Math.max(Number(payload.p_limit ?? 20), 1), 100);
      const unreadOnly = Boolean(payload.p_unread_only);
      const own = notifications.filter(row => row.recipient_id === user.id);
      const items = own.filter(row => !unreadOnly || !row.read_at)
        .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))
        .slice(0, limit);
      return json(res, 200, { unread: own.filter(row => !row.read_at).length, items: clone(items) });
    }
    case 'ls_mark_notification_054': {
      if (!user) return error(res, 403, 'Authentication required');
      const row = notifications.find(item => String(item.id) === String(payload.p_id) && item.recipient_id === user.id);
      if (!row) return error(res, 404, 'Notification not found');
      row.read_at = payload.p_read === false ? null : new Date().toISOString();
      return json(res, 200, { id: row.id, read_at: row.read_at });
    }
    case 'ls_mark_all_notifications_054': {
      if (!user) return error(res, 403, 'Authentication required');
      let changed = 0;
      const now = new Date().toISOString();
      notifications.forEach(row => { if (row.recipient_id === user.id && !row.read_at) { row.read_at = now; changed++; } });
      return json(res, 200, changed);
    }
    case 'ls_save_appearance_068':
    case 'ls_save_appearance_049': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      const colors = [payload.p_primary_color, payload.p_accent_color, payload.p_background_color];
      if (colors.some(color => !/^#[0-9A-Fa-f]{6}$/.test(String(color || '')))) return error(res, 400, 'Invalid appearance color');
      if (payload.p_expected_updated_at && payload.p_expected_updated_at !== appearance.updated_at) return error(res, 409, 'Appearance changed concurrently');
      appearance.primary_color = colors[0].toUpperCase();
      appearance.accent_color = colors[1].toUpperCase();
      appearance.background_color = colors[2].toUpperCase();
      if (fn === 'ls_save_appearance_068') appearance.tokens = clone(payload.p_tokens || {});
      appearance.updated_by = user.id;
      appearance.updated_at = new Date().toISOString();
      return json(res, 200, clone(appearance));
    }
    case 'ls_document_finalize': {
      if (!user) return error(res, 403, 'Authentication required');
      if (control.documentFinalizeFailuresRemaining > 0) {
        control.documentFinalizeFailuresRemaining--;
        return error(res, 503, 'Network request failed before document registration');
      }
      const orderId = payload.p_order_id || null;
      const path = String(payload.p_storage_path || '');
      const mime = String(payload.p_mime_type || '');
      const size = Number(payload.p_size_bytes);
      const object = storageObjects.get(path);
      if (!object) return error(res, 400, 'Storage object not found');
      if (object.owner !== user.id) return error(res, 403, 'Storage owner mismatch');
      if (!['application/pdf', 'image/jpeg', 'image/png', 'image/webp'].includes(mime) || object.metadata?.mimetype !== mime) return error(res, 400, 'MIME mismatch');
      if (!Number.isInteger(size) || size < 1 || size > 10 * 1024 * 1024 || Number(object.metadata?.size) !== size) return error(res, 400, 'Size mismatch');
      if (!/^(?:order\/[^/]+\/|[0-9a-f-]{36}\/)[^/]+\.(?:pdf|jpg|jpeg|png|webp)$/i.test(path)) return error(res, 400, 'Invalid storage path');
      if (orderId && (!path.startsWith(`order/${orderId}/`) || !canAccessOrder(user, orderId))) return error(res, 403, 'Order access denied');
      if (!orderId && !path.startsWith(`${user.id}/`)) return error(res, 400, 'Personal document path mismatch');
      const existing = documents.find(doc => doc.storage_path === path);
      if (existing) {
        const matches = existing.owner_id === user.id && (existing.order_id || null) === orderId
          && existing.doc_type === payload.p_doc_type && existing.file_name === payload.p_file_name
          && existing.mime_type === mime && Number(existing.size_bytes) === size;
        return matches ? json(res, 200, existing.id) : error(res, 409, 'Storage path already registered');
      }
      const doc = {
        id: randomUUID(), owner_id: user.id, order_id: orderId, doc_type: String(payload.p_doc_type || ''),
        file_name: String(payload.p_file_name || ''), storage_path: path, mime_type: mime, size_bytes: size,
        status: 'submitted', review_note: null, reviewed_by: null, reviewed_at: null, created_at: NOW
      };
      documents.unshift(doc);
      documentEvents.push({ id: randomUUID(), document_id: doc.id, status: 'submitted', previous_status: null, note: 'ثبت مدرک', actor_id: user.id, created_at: NOW });
      if (control.documentFinalizeLoseResponseRemaining > 0) {
        control.documentFinalizeLoseResponseRemaining--;
        return error(res, 503, 'Response lost after document registration');
      }
      return json(res, 200, doc.id);
    }
    case 'ls_doc_review': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Only an administrator may review documents');
      const doc = documents.find(item => item.id === payload.p_doc);
      if (!doc) return error(res, 404, 'Document not found');
      const next = String(payload.p_status || '');
      const note = String(payload.p_note || '').trim() || null;
      if (!['in_review', 'approved', 'rejected'].includes(next)) return error(res, 400, 'Invalid document status');
      if (note && note.length > 1000) return error(res, 400, 'Review note is too long');
      if (next === 'rejected' && (!note || note.length < 3)) return error(res, 400, 'Rejection reason is required');
      if (!['submitted', 'in_review'].includes(doc.status)) return error(res, 409, 'Terminal documents cannot be reviewed again');
      if (doc.status === next && (doc.review_note || null) === note) return json(res, 200, true);
      if (doc.status === 'in_review' && next === 'in_review') return error(res, 409, 'Invalid document transition');
      const previous = doc.status;
      Object.assign(doc, { status: next, review_note: note, reviewed_by: user.id, reviewed_at: NOW });
      documentEvents.push({ id: randomUUID(), document_id: doc.id, status: next, previous_status: previous, note, actor_id: user.id, created_at: NOW });
      return json(res, 200, true);
    }
    case 'ls_my_workspaces_046':
      if (!user) return error(res, 403, 'Authentication required');
      return json(res, 200, activeWorkspaceGrants(user).sort((a, b) => a.sort_order - b.sort_order).map(({ code, title, description, capability, expires_at, sort_order }) => ({ code, title, description, capability, expires_at, sort_order })));
    case 'ls_workspace_dashboard_046': {
      const workspace = String(payload.p_workspace || '');
      if (!workspaceCan(user, workspace, 'view')) return error(res, 403, 'Workspace view permission required');
      const limit = Math.max(1, Math.min(50, Number(payload.p_limit) || 20));
      const offset = Math.max(0, Math.min(10000, Number(payload.p_offset) || 0));
      return json(res, 200, workspaceDashboard(user, workspace, limit, offset));
    }
    case 'ls_workspace_grant_046': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Only an administrator may assign workspace access');
      if (!users.some(item => item.id === payload.p_user)) return error(res, 400, 'User profile not found');
      if (!['view', 'operate', 'approve'].includes(payload.p_capability) || !workspaceDefinitions.some(item => item.code === payload.p_workspace)) return error(res, 400, 'Invalid workspace or capability');
      const expiry = payload.p_expires_at || null;
      if (expiry && (new Date(expiry).getTime() <= Date.now() || new Date(expiry).getTime() > Date.now() + 5 * 366 * 86400000)) return error(res, 400, 'Workspace expiry must be in the future and within five years');
      const existing = workspaceGrants.find(grant => grant.user_id === payload.p_user && grant.workspace === payload.p_workspace);
      const record = { user_id: payload.p_user, workspace: payload.p_workspace, capability: payload.p_capability, expires_at: expiry, granted_by: user.id, granted_at: NOW, revoked_by: null, revoked_at: null, note: String(payload.p_note || '').slice(0, 500) || null };
      if (existing) Object.assign(existing, record); else workspaceGrants.push(record);
      return json(res, 200, true);
    }
    case 'ls_workspace_revoke_046': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Only an administrator may revoke workspace access');
      const grant = workspaceGrants.find(item => item.user_id === payload.p_user && item.workspace === payload.p_workspace);
      if (!grant) return error(res, 400, 'Workspace grant not found');
      if (grant.revoked_at) return json(res, 200, false);
      grant.revoked_by = user.id;
      grant.revoked_at = NOW;
      grant.note = String(payload.p_note || '').slice(0, 500) || null;
      return json(res, 200, true);
    }
    case 'ls_workspace_task_create_046': {
      if (!workspaceCan(user, payload.p_workspace, 'operate')) return error(res, 403, 'Workspace operation permission required');
      const title = String(payload.p_title || '').trim();
      const description = String(payload.p_description || '').trim();
      const priority = payload.p_priority || 'normal';
      if (title.length < 3 || title.length > 200 || description.length > 4000 || !['low', 'normal', 'high', 'urgent'].includes(priority)) return error(res, 400, 'Invalid task data');
      if (payload.p_assignee && !workspaceCan(users.find(item => item.id === payload.p_assignee), payload.p_workspace, 'operate')) return error(res, 400, 'Assignee does not have workspace operation permission');
      if (payload.p_due_at && new Date(payload.p_due_at).getTime() <= Date.now()) return error(res, 400, 'Task due date must be in the future');
      if ((payload.p_related_type || 'none') !== 'none' && !payload.p_related_id) return error(res, 400, 'Related record identifier is required');
      const task = { id: randomUUID(), workspace: payload.p_workspace, title, description, status: 'open', priority, created_by: user.id, assigned_to: payload.p_assignee || null, due_at: payload.p_due_at || null, related_type: payload.p_related_type || 'none', related_id: payload.p_related_id || null, created_at: NOW, updated_at: NOW };
      workspaceTasks.unshift(task);
      return json(res, 200, task.id);
    }
    case 'ls_workspace_task_update_046': {
      const task = workspaceTasks.find(item => item.id === payload.p_task);
      if (!task) return error(res, 400, 'Workspace task not found');
      if (!workspaceCan(user, task.workspace, 'operate')) return error(res, 403, 'Workspace operation permission required');
      const status = payload.p_status || task.status;
      const priority = payload.p_priority || task.priority;
      const assignee = payload.p_clear_assignee ? null : payload.p_assignee || task.assigned_to;
      const note = String(payload.p_note || '').trim();
      if (!['open', 'in_progress', 'blocked', 'done'].includes(status) || !['low', 'normal', 'high', 'urgent'].includes(priority) || note.length > 1000) return error(res, 400, 'Invalid task update');
      if (assignee && !workspaceCan(users.find(item => item.id === assignee), task.workspace, 'operate')) return error(res, 400, 'Assignee does not have workspace operation permission');
      if (status === task.status && priority === task.priority && assignee === task.assigned_to && !note) return error(res, 400, 'No task changes supplied');
      Object.assign(task, { status, priority, assigned_to: assignee, updated_at: NOW });
      return json(res, 200, true);
    }
    case 'ls_workspace_content_create_046': {
      if (!workspaceCan(user, 'content_seo', 'operate')) return error(res, 403, 'Content workspace operation permission required');
      const title = String(payload.p_title || '').trim();
      const body = String(payload.p_body || '').trim();
      const slug = String(payload.p_slug || '').trim();
      const seoTitle = String(payload.p_seo_title || '').trim();
      const seoDescription = String(payload.p_seo_description || '').trim();
      if (!['fa', 'ar', 'tr'].includes(payload.p_locale) || !['fa', 'ar', 'tr'].includes(payload.p_source_locale || 'fa') || !['page', 'product', 'seo_meta', 'blog'].includes(payload.p_content_type)) return error(res, 400, 'Invalid content locale or type');
      if (title.length < 3 || title.length > 200 || body.length < 20 || body.length > 20000 || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || slug.length > 160) return error(res, 400, 'Invalid content data');
      if ((seoTitle && (seoTitle.length < 3 || seoTitle.length > 160)) || (seoDescription && (seoDescription.length < 10 || seoDescription.length > 320))) return error(res, 400, 'Invalid SEO fields');
      if (workspaceContent.some(item => item.locale === payload.p_locale && item.slug === slug)) return error(res, 409, 'Content slug already exists');
      const content = { id: randomUUID(), workspace: 'content_seo', locale: payload.p_locale, source_locale: payload.p_source_locale || 'fa', content_type: payload.p_content_type, title, slug, body, seo_title: seoTitle || null, seo_description: seoDescription || null, status: 'draft', translation_reviewed: false, review_note: null, created_by: user.id, updated_by: user.id, reviewed_by: null, reviewed_at: null, published_by: null, published_at: null, created_at: NOW, updated_at: NOW };
      workspaceContent.unshift(content);
      return json(res, 200, content.id);
    }
    case 'ls_workspace_content_submit_046': {
      if (!workspaceCan(user, 'content_seo', 'operate')) return error(res, 403, 'Content workspace operation permission required');
      const content = workspaceContent.find(item => item.id === payload.p_content);
      if (!content) return error(res, 400, 'Content record not found');
      if (content.status !== 'draft') return error(res, 400, 'Only draft content can be submitted for review');
      content.status = 'in_review';
      content.updated_by = user.id;
      content.updated_at = NOW;
      return json(res, 200, true);
    }
    case 'ls_workspace_content_review_046': {
      if (!workspaceCan(user, 'content_seo', 'approve')) return error(res, 403, 'Content approval permission required');
      const content = workspaceContent.find(item => item.id === payload.p_content);
      const note = String(payload.p_note || '').trim();
      if (!content) return error(res, 400, 'Content record not found');
      if (content.status !== 'in_review') return error(res, 400, 'Only content awaiting review can be reviewed');
      if (!['approve', 'reject'].includes(payload.p_decision) || note.length < 5 || note.length > 2000) return error(res, 400, 'Invalid content review decision');
      if (payload.p_decision === 'approve' && content.locale !== 'fa' && !(content.translation_reviewed || payload.p_translation_reviewed)) return error(res, 400, 'Human review of translated commercial content is required');
      content.status = payload.p_decision === 'approve' ? 'approved' : 'draft';
      content.translation_reviewed = content.translation_reviewed || (content.locale !== 'fa' && Boolean(payload.p_translation_reviewed));
      content.review_note = note;
      content.reviewed_by = user.id;
      content.reviewed_at = NOW;
      content.updated_by = user.id;
      content.updated_at = NOW;
      return json(res, 200, true);
    }
    case 'ls_workspace_content_publish_046': {
      if (!workspaceCan(user, 'content_seo', 'approve')) return error(res, 403, 'Content approval permission required');
      const content = workspaceContent.find(item => item.id === payload.p_content);
      if (!content) return error(res, 400, 'Content record not found');
      if (content.status !== 'approved' || !content.reviewed_by || !content.reviewed_at) return error(res, 400, 'Content must be approved before publication');
      if (content.locale !== 'fa' && !content.translation_reviewed) return error(res, 400, 'Human review of translated commercial content is required');
      content.status = 'published';
      content.published_by = user.id;
      content.published_at = NOW;
      content.updated_by = user.id;
      content.updated_at = NOW;
      return json(res, 200, true);
    }
    case 'ls_product_price_history': {
      if (!user) return error(res, 403, 'Authentication required');
      const product = products.find(p => p.id === payload.p_product && p.status === 'active' && vendors.find(v => v.id === p.vendor_id)?.verified);
      if (!product) return json(res, 200, []);
      const limit = Math.max(1, Math.min(Number(payload.p_limit) || 60, 200));
      const rows = prices.filter(row => row.product_id === product.id && row.price_type === 'spot' && /^[A-Z]{3}$/.test(row.currency) && Number(row.price) > 0 && new Date(row.valid_from).getTime() <= Date.now() && (!row.valid_to || new Date(row.valid_to) > new Date(row.valid_from))).sort((a, b) => new Date(b.valid_from) - new Date(a.valid_from)).slice(0, limit);
      return json(res, 200, rows);
    }
    case 'ls_submit_quote':
    case 'ls_submit_structured_quote': {
      if (!user || (user.role !== 'customer' && !isAdminRole(user.role))) return error(res, 403, 'Only customers and administrators can submit RFQs');
      const notes = String(payload.p_notes || '').trim();
      const vendorIds = Array.isArray(payload.p_vendor_ids) ? payload.p_vendor_ids.filter(Boolean) : [];
      if (notes.length < 5 || notes.length > 20000 || !vendorIds.length) return error(res, 400, 'توضیحات و فروشندهٔ درخواست را بررسی کنید');
      if (new Set(vendorIds).size !== vendorIds.length || vendorIds.some(id => !vendors.some(v => v.id === id && v.status === 'active' && v.verified))) return error(res, 400, 'فروشندهٔ فعال و تأییدشده انتخاب کنید');
      const structured = fn === 'ls_submit_structured_quote';
      if (structured && vendorIds.length !== 1) return error(res, 400, 'استعلام دقیق فقط برای یک فروشنده ثبت می‌شود');
      const lines = Array.isArray(payload.p_lines) ? payload.p_lines : [];
      if (structured && (!lines.length || lines.length > 100)) return error(res, 400, 'بین یک تا صد قلم درخواست انتخاب کنید');
      const seen = new Set();
      const items = [];
      for (const line of lines) {
        const product = products.find(p => p.id === line.product_id);
        const quantity = decimalText(line.quantity);
        if (!UUID_PATTERN.test(line.product_id) || seen.has(line.product_id) || !product || product.vendor_id !== vendorIds[0] || product.status !== 'active' || !product.unit || !/^\d{1,11}(\.\d{1,3})?$/.test(quantity) || !/[1-9]/.test(quantity)) return error(res, 400, 'کالا، واحد و مقدار هر قلم درخواست را بررسی کنید');
        seen.add(line.product_id);
        items.push({ id: randomUUID(), quote_id: null, product_id: product.id, requested_quantity: quantity, requested_unit: product.unit, notes: String(line.notes || '').trim().slice(0, 2000) });
      }
      const id = randomUUID();
      const quote = { id, customer_id: user.id, vendor_id: vendorIds.length === 1 ? vendorIds[0] : null, status: 'submitted', request_mode: structured ? 'structured' : 'text', notes, requested_at: NOW, expires_at: '2026-12-31T00:00:00.000Z' };
      quotes.unshift(quote);
      items.forEach(item => { item.quote_id = id; quoteItems.push(item); });
      vendorIds.forEach(vendor_id => assignments.push({ quote_id: id, vendor_id }));
      return json(res, 200, id);
    }
    case 'ls_submit_itemized_offer': {
      if (!user || user.role !== 'vendor_owner') return error(res, 403, 'Only the assigned vendor can submit an offer');
      const quote = quotes.find(q => q.id === payload.p_quote);
      const vendor = vendors.find(v => v.id === payload.p_vendor);
      if (!quote || !vendor || vendor.id !== 'v1' || !assignments.some(a => a.quote_id === quote.id && a.vendor_id === vendor.id)) return error(res, 403, 'فروشگاه برای این درخواست مجاز نیست');
      if (offers.some(offer => offer.quote_id === quote.id && offer.vendor_id === vendor.id)) return error(res, 409, 'برای این درخواست قبلاً پیشنهاد ثبت شده است');
      const days = Number(payload.p_days);
      const lines = Array.isArray(payload.p_lines) ? payload.p_lines : [];
      if (!lines.length || lines.length > 100 || !Number.isInteger(days) || days < 1 || days > 365) return error(res, 400, 'زمان تحویل و اقلام پیشنهاد را بررسی کنید');
      const seen = new Set();
      let amount = 0;
      const items = lines.map(line => {
        const product = products.find(p => p.id === line.product_id);
        const quantity = decimalText(line.quantity);
        const price = decimalText(line.unit_price);
        if (!product || product.vendor_id !== vendor.id || product.status !== 'active' || seen.has(line.product_id) || !/^\d{1,11}(\.\d{1,3})?$/.test(quantity) || !/[1-9]/.test(quantity) || !/^\d{1,16}(\.\d{1,2})?$/.test(price) || !/[1-9]/.test(price)) return null;
        seen.add(line.product_id);
        amount += Number(quantity) * Number(price);
        return { id: randomUUID(), quote_item_id: quote.request_mode === 'structured' ? line.quote_item_id : null, product_id: product.id, quantity, unit_price: price, unit: product.unit };
      });
      if (items.some(item => !item)) return error(res, 400, 'کالا، مقدار و قیمت واحد هر ردیف را بررسی کنید');
      const offer = { id: randomUUID(), quote_id: quote.id, vendor_id: vendor.id, status: 'draft', total_amount: String(Math.round(amount * 100) / 100), currency: 'IRR', delivery_days: days, notes: String(payload.p_note || '').trim().slice(0, 2000), valid_until: '2026-12-20T00:00:00.000Z', created_at: NOW, ls_quote_offer_items: items };
      const mismatch = validateStructuredOffer(offer);
      if (mismatch) return error(res, 400, mismatch);
      offer.status = 'submitted';
      offers.unshift(offer);
      return json(res, 200, offer.id);
    }
    case 'ls_my_vendor_application':
      return json(res, 200, user?.role === 'vendor_owner' ? [{ id: 'app-v1', name: vendors[0].name, city: vendors[0].city, status: 'active' }] : []);
    case 'ls_checkout_config_036':
      return json(res, 200, { methods: ['direct_payment', 'proforma', 'expert_confirmation', 'post_settlement', 'deposit', 'approved_credit'], deposit_percent: 25 });
    case 'ls_checkout_single_036':
    case 'ls_checkout_021': {
      const offerIds = fn.endsWith('single_036') ? [payload.p_offer] : payload.p_offers;
      const key = JSON.stringify([...offerIds].sort()) + '|' + payload.p_method + '|' + payload.p_deposit_percent;
      if (control.checkoutFailuresRemaining > 0) {
        control.checkoutFailuresRemaining--;
        return error(res, 503, 'Network request failed');
      }
      if (checkoutByOffers.has(key)) return json(res, 200, checkoutByOffers.get(key));
      if (user?.role !== 'customer') return error(res, 403, 'Only customers can checkout');
      const selected = offerIds.map(id => offers.find(o => o.id === id)).filter(Boolean);
      if (selected.length !== offerIds.length || selected.some(offer => {
        const quote = quotes.find(q => q.id === offer.quote_id);
        return !quote || quote.customer_id !== user.id || offer.status !== 'submitted';
      })) return error(res, 409, 'پیشنهادهای انتخاب‌شده دیگر قابل خرید نیستند');
      const mismatch = selected.map(validateStructuredOffer).find(Boolean);
      if (mismatch) return error(res, 409, mismatch);
      const purchaseId = nextId('pur');
      const newOrders = selected.map(offer => {
        const orderId = nextId('order');
        const order = { id: orderId, order_number: `ORD-${orderId.slice(-6).toUpperCase()}`, customer_id: user.id, vendor_id: offer.vendor_id, status: 'confirmed', total_amount: offer.total_amount, currency: 'IRR', delivery_city: vendors.find(v => v.id === offer.vendor_id).city, eta: '2026-12-05T09:00:00.000Z', created_at: NOW, quote_id: offer.quote_id, branch_id: null, request_notes: offer.notes, ls_order_items: offer.ls_quote_offer_items.map(i => ({ offer_item_id: i.id || null, product_id: i.product_id, quantity: i.quantity, unit_price: i.unit_price, unit: i.unit || products.find(p => p.id === i.product_id)?.unit || 'ton', ls_products: products.find(p => p.id === i.product_id) })), ls_order_status_history: [{ status: 'confirmed', note: 'ثبت از mocked checkout', created_at: NOW, created_by: user.id }] };
        orders.unshift(order);
        return { order_id: orderId, ls_orders: order };
      });
      selected.forEach(offer => {
        offer.status = 'accepted';
        const quote = quotes.find(q => q.id === offer.quote_id);
        if (quote) quote.status = 'accepted';
      });
      const total = selected.reduce((sum, o) => sum + Number(o.total_amount), 0);
      purchases.unshift({ id: purchaseId, customer_id: user.id, created_at: NOW, offers: offerIds, checkout_method: payload.p_method, deposit_percent: payload.p_deposit_percent == null ? null : String(payload.p_deposit_percent), total_amount: String(total), review_status: ['expert_confirmation', 'approved_credit'].includes(payload.p_method) ? 'pending' : null, review_note: null, reviewed_at: null, ls_purchase_parts_021: newOrders });
      checkoutByOffers.set(key, purchaseId);
      return json(res, 200, purchaseId);
    }
    case 'ls_finance_record_payment': {
      const paymentId = nextId('pay');
      payments.unshift({ id: paymentId, order_id: payload.p_order, amount: String(payload.p_amount), currency: 'IRR', method: payload.p_method, status: 'pending', paid_at: payload.p_paid_at, created_at: NOW, bank_reference: payload.p_bank_reference || null, tracking_code: payload.p_tracking || null, ls_orders: orders.find(o => o.id === payload.p_order) });
      return json(res, 200, paymentId);
    }
    case 'ls_review_purchase_036': {
      const purchase = purchases.find(p => p.id === payload.p_purchase);
      if (!purchase) return error(res, 404, 'Purchase not found');
      purchase.review_status = payload.p_approve ? 'approved' : 'rejected';
      purchase.review_note = payload.p_note;
      purchase.reviewed_at = NOW;
      return json(res, 200, true);
    }
    case 'ls_finance_vendor_balance':
      if (control.vendorFinanceMode === 'error' && payload.p_vendor === 'v1') return error(res, 403, 'not allowed to read this vendor balance');
      return json(res, 200, control.vendorFinanceMode === 'empty' ? 0 : 125000000);
    case 'ls_finance_request_settlement': {
      const id = nextId('set');
      settlements.unshift({ id, vendor_id: payload.p_vendor, amount_requested: String(payload.p_amount), amount_approved: null, status: 'requested', decision_note: null, bank_reference: null, paid_at: null, decided_at: null, created_at: NOW });
      return json(res, 200, id);
    }
    case 'ls_operations_workspace_037': {
      if (!user || (!['operations', 'qc', 'support'].includes(user.role) && !isAdminRole(user.role))) return error(res, 403, 'Order workspace access denied');
      const adminView = isAdminRole(user.role);
      const orders = operationsOrders().map(order => ({
        ...order,
        customer_phone: adminView ? order.customer_phone : null,
        support_notes: adminView || user.role === 'support' ? order.support_notes : []
      }));
      return json(res, 200, { role: user.role, generated_at: NOW, orders });
    }
    case 'ls_operations_transition_037': {
      const order = orders.find(o => o.id === payload.p_order_id);
      if (!order) return error(res, 404, 'Order not found');
      const allowed = user.role === 'operations'
        ? order.status === 'pending' && payload.p_status === 'confirmed'
        : user.role === 'qc' && (
          (order.status === 'confirmed' && payload.p_status === 'quality_check')
          || (order.status === 'quality_check' && payload.p_status === 'loading')
        );
      if (!allowed) return error(res, 403, 'تغییر وضعیت انتخاب‌شده برای این نقش مجاز نیست');
      order.status = payload.p_status;
      order.ls_order_status_history.push({ status: payload.p_status, note: payload.p_note || '', created_at: NOW, created_by: user.id });
      return json(res, 200, order.id);
    }
    case 'ls_update_order_status': {
      const order = orders.find(o => o.id === payload.p_order_id);
      if (!order) return error(res, 404, 'Order not found');
      if (payload.p_status === 'delivered') return error(res, 403, 'تحویل نهایی فقط با تأیید خریدار ثبت می‌شود');
      if (!isAdminRole(user.role) || payload.p_status !== 'cancelled') return error(res, 403, 'تغییر وضعیت سفارش فقط برای عملیات یا کنترل کیفیت مجاز است');
      if (!['pending','confirmed','quality_check'].includes(order.status)) return error(res, 403, 'Terminal or dispatched order');
      const confirmed = payments.filter(p => p.order_id === order.id && ['confirmed','refunded'].includes(p.status));
      if (confirmed.some(p => Number(p.amount) > 0)) return error(res, 403, 'Finance reconciliation required before cancellation');
      order.status = 'cancelled';
      order.ls_order_status_history.push({ status: 'cancelled', note: payload.p_note || '', created_at: NOW, created_by: user.id });
      return json(res, 200, order.id);
    }
    case 'ls_operations_dispatch_037':
    case 'ls_dispatch_019': {
      const order = orders.find(o => o.id === payload.p_order);
      if (!order) return error(res, 404, 'Order not found');
      if (user.role !== 'operations' && !isAdminRole(user.role)) return error(res, 403, 'Dispatch not permitted');
      if (order.status !== 'loading') return error(res, 403, 'Already dispatched or not ready');
      order.status = 'shipped';
      order.ls_order_status_history.push({ status: 'shipped', note: 'ثبت ارسال از mocked operations', created_at: NOW, created_by: user.id });
      return json(res, 200, order.id);
    }
    case 'ls_order_support_note_037': {
      const order = orders.find(o => o.id === payload.p_order_id);
      if (!order) return error(res, 404, 'Order not found');
      return json(res, 200, true);
    }
    case 'ls_customer_delivery_context_037': {
      const order = orders.find(o => o.id === payload.p_order_id);
      const allowed = order?.customer_id === user?.id && order.status === 'shipped';
      return json(res, 200, { order_id: payload.p_order_id, order_number: order?.order_number, status: order?.status, can_confirm: allowed, confirmation: order?.status === 'delivered' ? { note: 'محموله کامل دریافت شد.', confirmed_at: NOW } : null, documents: allowed ? [{ id: 'doc1', file_name: 'بارنامه-محلی.pdf', doc_type: 'waybill', status: 'submitted' }] : [] });
    }
    case 'ls_customer_confirm_delivery_037': {
      const order = orders.find(o => o.id === payload.p_order_id);
      if (!order || order.customer_id !== user?.id || order.status !== 'shipped') return error(res, 403, 'Not allowed for this order');
      order.status = 'delivered';
      order.ls_order_status_history.push({ status: 'delivered', note: payload.p_note, created_at: NOW, created_by: user.id });
      return json(res, 200, { order_id: order.id, status: 'delivered', note: payload.p_note, confirmed_at: NOW });
    }
    case 'ls_customer_updates_020': return json(res, 200, orders.filter(o => o.customer_id === user?.id).flatMap(o => o.ls_order_status_history.map(h => ({ id: `${o.id}-${h.status}`, order_number: o.order_number, status: h.status, occurred_at: h.created_at }))).slice(0, 20));
    case 'ls_public_platform_057': return json(res, 200, Object.fromEntries([...platformSettings].map(([key, value]) => [key, clone(value)])));
    case 'ls_list_platform_settings_057': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      return json(res, 200, [...platformSettings].map(([key, value]) => ({ key, value: clone(value), updated_by: platformSettingMeta.get(key).updated_by, updated_at: platformSettingMeta.get(key).updated_at })));
    }
    case 'ls_save_platform_setting_057': {
      if (user?.role !== 'super_admin') return error(res, 403, 'Super administrator access required');
      if (!platformSettings.has(payload.p_key)) return error(res, 404, 'Unknown platform setting');
      platformSettings.set(payload.p_key, clone(payload.p_value));
      platformSettingMeta.set(payload.p_key, { updated_at: new Date().toISOString(), updated_by: user.id });
      auditLogs.unshift({ id: `audit-${auditLogs.length + 10}`, actor_id: user.id, action: 'platform.setting.saved', entity_type: 'ls_platform_settings_057', entity_id: null, metadata: { key: payload.p_key }, created_at: new Date().toISOString() });
      return json(res, 200, { key: payload.p_key, value: clone(payload.p_value), updated_at: platformSettingMeta.get(payload.p_key).updated_at });
    }
    case 'ls_restore_platform_setting_057': {
      if (user?.role !== 'super_admin') return error(res, 403, 'Super administrator access required');
      const version = settingsVersions.find(item => String(item.id) === String(payload.p_version_id));
      if (!version) return error(res, 404, 'Version not found');
      const key = version.setting_key;
      if (!platformSettings.has(key)) return error(res, 400, 'Version does not belong to a platform setting');
      platformSettings.set(key, clone(version.snapshot.value ?? version.snapshot));
      platformSettingMeta.set(key, { updated_at: new Date().toISOString(), updated_by: user.id });
      return json(res, 200, { key, restored_from_version: version.version });
    }
    case 'ls_list_features_057': {
      if (!user) return error(res, 401, 'Authentication required');
      return json(res, 200, clone(featureControls));
    }
    case 'ls_set_feature_control_057': {
      if (user?.role !== 'super_admin') return error(res, 403, 'Super administrator access required');
      const feature = featureControls.find(item => item.feature_key === payload.p_feature_key);
      if (!feature) return error(res, 404, 'Feature not found');
      Object.assign(feature, {
        enabled: Boolean(payload.p_enabled),
        access_level: payload.p_access_level,
        allowed_roles: payload.p_allowed_roles || [],
        responsible_unit: payload.p_responsible_unit || null,
        mobile_enabled: payload.p_mobile_enabled !== false,
        desktop_enabled: payload.p_desktop_enabled !== false,
        updated_by: user.id,
        updated_at: new Date().toISOString()
      });
      return json(res, 200, clone(feature));
    }
    case 'ls_org_tree_058': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      return json(res, 200, { units: clone(orgUnits), positions: clone(orgPositions), recruiting: clone(recruitingPlans) });
    }
    case 'ls_plan_workforce_058': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      const orders = Number(payload.p_monthly_orders), revenue = Number(payload.p_monthly_revenue), budget = Number(payload.p_monthly_budget);
      if (!(orders > 0 && revenue > 0 && budget > 0)) return error(res, 400, 'حجم سفارش، درآمد و بودجه باید بزرگ‌تر از صفر باشند');
      const byOrders = Math.ceil(orders / 120), byRevenue = Math.ceil(revenue / 20000000000), byBudget = Math.ceil(budget / 300000000);
      return json(res, 200, { suggested_headcount: Math.max(1, Math.min(byOrders, byRevenue, byBudget)), limit_by_orders: byOrders, limit_by_revenue: byRevenue, limit_by_budget: byBudget, assumptions: ['هر نفر تا ۱۲۰ سفارش ماهانه', 'هر نفر تا ۲۰ میلیارد ریال درآمد ماهانه', 'هر نفر تا ۳۰۰ میلیون ریال هزینه ماهانه'] });
    }
    case 'ls_kpi_report_058': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      return json(res, 200, { overall_score: 74, samples: 12, kpis: [
        { id: 'k-1', title: 'نرخ تکمیل سفارش', unit_label: 'عملیات', actual: 88, target: 95, score: 92, weight: 25, direction: 'higher', active: true },
        { id: 'k-2', title: 'نرخ لغو سفارش', unit_label: 'عملیات', actual: 6, target: 4, score: 67, weight: 20, direction: 'lower', active: true },
        { id: 'k-3', title: 'تحویل به‌موقع', unit_label: 'حمل', actual: 81, target: 90, score: 90, weight: 25, direction: 'higher', active: true }
      ], units: [
        { unit_label: 'عملیات', score: 82, rank: 1 },
        { unit_label: 'حمل', score: 58, rank: 2 }
      ], weak_units: [{ unit_label: 'حمل', score: 58 }], from: payload.p_from, to: payload.p_to });
    }
    case 'ls_legal_list_058': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      return json(res, 200, clone(legalDocs));
    }
    case 'ls_legal_conflicts_058': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      return json(res, 200, []);
    }
    case 'ls_list_discounts_058': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      return json(res, 200, clone(discountRows));
    }
    case 'ls_validate_discount_058': {
      if (!user) return error(res, 401, 'Authentication required');
      const discount = discountRows.find(item => item.code === String(payload.p_code || '').toUpperCase() && item.status === 'active');
      if (!discount) return json(res, 200, { valid: false, amount: 0, reason: 'کد فعالی با این نام پیدا نشد' });
      const subtotal = Number(payload.p_subtotal || 0);
      const amount = discount.kind === 'percent' ? Math.floor(subtotal * discount.value / 100) : discount.value;
      return json(res, 200, { valid: subtotal > 0, amount, reason: subtotal > 0 ? 'کد معتبر است' : 'مبلغ سبد باید بزرگ‌تر از صفر باشد' });
    }
    case 'ls_save_discount_058': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      const row = { id: `d-${discountRows.length + 1}`, code: String(payload.p_code || '').toUpperCase(), title: payload.p_title, kind: payload.p_kind, value: payload.p_value, starts_at: payload.p_starts_at, ends_at: payload.p_ends_at, status: 'draft', margin_checked_pct: null, redemptions: 0 };
      discountRows.unshift(row);
      return json(res, 200, clone(row));
    }
    case 'ls_set_discount_status_058': {
      if (!isAdminRole(user?.role)) return error(res, 403, 'Administrator access required');
      const discount = discountRows.find(item => item.id === payload.p_id);
      if (!discount) return error(res, 404, 'Discount not found');
      if (payload.p_status === 'active') {
        const price = Number(payload.p_sales_price || 0), cost = Number(payload.p_unit_cost || 0);
        if (!(price > 0) || !(cost >= 0)) return error(res, 400, 'قیمت فروش و بهای تمام‌شده معتبر لازم است');
        const margin = Math.round((price - cost) / price * 1000) / 10;
        if (margin < 15) return error(res, 400, `حاشیه سود ${margin}٪ کمتر از حداقل ۱۵٪ است`);
        discount.margin_checked_pct = margin;
      }
      discount.status = payload.p_status;
      return json(res, 200, clone(discount));
    }
    case 'ls_calc3d_estimate_065': {
      const i = clone(payload.p_input || {});
      const floors = Math.max(1, Math.min(40, Math.round(Number(i.floors) || 1)));
      const buildings = Math.max(1, Math.min(20, Math.round(Number(i.buildings) || 1)));
      const footprint = i.mode === 'area'
        ? Math.max(20, Number(i.area) || 220)
        : Math.max(3, Number(i.length) || 18) * Math.max(3, Number(i.width) || 12);
      const total = Math.round(footprint * floors * buildings * 10) / 10;
      const tonnage = Math.round(total * 0.045 * 10) / 10;
      const pricePerTon = 60000000;
      const steelTon = Math.round(tonnage * 0.6 * 10) / 10;
      return json(res, 200, {
        inputs: i,
        project_type: i.project_type,
        structure: i.structure || 'steel',
        facade: i.facade,
        environment: i.environment,
        buildings,
        units: i.units || null,
        area: { total, floors, buildings, footprint: Math.round(footprint * 10) / 10 },
        tonnage,
        coefficients_version: 3,
        materials: [
          { name: 'میلگرد آجدار', qty: steelTon, unit: 'ton' },
          { name: 'تیرآهن', qty: Math.round(tonnage * 0.25 * 10) / 10, unit: 'ton' },
          { name: 'ورق', qty: Math.round(tonnage * 0.15 * 10) / 10, unit: 'ton' }
        ],
        cost: {
          available: true,
          complete: true,
          total: Math.round(steelTon * pricePerTon),
          basis: 'میانگین قیمت ثبت‌شدهٔ بازار در آزمون محلی',
          lines: [{ name: 'میلگرد آجدار', qty_ton: steelTon, price_per_ton: pricePerTon, amount: Math.round(steelTon * pricePerTon), products: 2, last_price_at: NOW }]
        },
        products: [{ name: 'میلگرد آجدار A3', unit: 'ton', vendor: 'فولاد آزمون', city: 'تهران', price: pricePerTon, currency: 'IRR' }],
        review_items: ['بررسی خاک و فونداسیون توسط کارشناس'],
        disclaimer: 'این خروجی آزمون محلی است و تعهد فروش نیست.'
      });
    }
    case 'ls_calc3d_mine_065': return json(res, 200, []);
    case 'ls_calc3d_coeffs_view_065': return json(res, 200, { version: 3, coefficients: {}, updated_by: null });
    case 'ls_crm_staff_list_060': return json(res, 200, clone(crmStaff));
    case 'ls_crm_leads_list_060': {
      const f = payload.p_filters || {};
      let rows = crmLeads.slice();
      if (f.stage) rows = rows.filter(l => l.stage === f.stage);
      if (f.owner === 'me') rows = rows.filter(l => l.owner_id === user?.id);
      const term = String(f.q || '').trim().toLowerCase();
      if (term) rows = rows.filter(l => `${l.full_name} ${l.phone} ${l.city} ${l.email || ''} ${l.project_type || ''}`.toLowerCase().includes(term));
      return json(res, 200, clone(rows));
    }
    case 'ls_crm_stats_060': return json(res, 200, crmStatsPayload());
    case 'ls_crm_segments_list_060': return json(res, 200, clone(crmSegments));
    case 'ls_crm_custom_fields_list_060': return json(res, 200, clone(crmFields));
    case 'ls_crm_lead_detail_060': {
      const lead = crmLeads.find(l => l.id === payload.p_id);
      if (!lead) return error(res, 404, 'سرنخ پیدا نشد');
      const values = crmCustomValues.get(lead.id) || {};
      return json(res, 200, {
        lead: clone(lead),
        activities: clone(crmActivities.filter(a => a.lead_id === lead.id).sort((a, b) => new Date(b.occurred_at) - new Date(a.occurred_at))),
        orders: lead.customer_id ? [{ order_number: 'ORD-MOCK-104', status: 'تحویل‌شده', total_amount: 1850000000, created_at: crmDaysAgo(20) }] : [],
        customer_stats: lead.customer_id ? { order_count: 2, lifetime_value: 1850000000 } : null,
        custom_fields: crmFields.map(f => ({ ...clone(f), value: values[f.key] ?? null }))
      });
    }
    case 'ls_crm_lead_save_060': {
      const lead = crmLeads.find(l => l.id === payload.p_id);
      if (!lead) return error(res, 404, 'سرنخ پیدا نشد');
      Object.assign(lead, payload.p_payload || {}, { updated_at: new Date().toISOString() });
      return json(res, 200, { lead: clone(lead) });
    }
    case 'ls_crm_lead_activity_add_060': {
      const lead = crmLeads.find(l => l.id === payload.p_lead);
      if (!lead) return error(res, 404, 'سرنخ پیدا نشد');
      crmActivities.unshift({ id: nextId('act'), lead_id: lead.id, kind: payload.p_kind, outcome: payload.p_outcome, note: payload.p_note || null, occurred_at: new Date().toISOString(), actor_name: user?.name || 'کارشناس محلی', next_action_at: payload.p_next_action_at || null });
      lead.activity_count = (Number(lead.activity_count) || 0) + 1;
      if (payload.p_next_action_at) lead.next_followup_at = payload.p_next_action_at;
      return json(res, 200, { ok: true });
    }
    case 'ls_crm_lead_values_save_060': {
      crmCustomValues.set(payload.p_lead, { ...(crmCustomValues.get(payload.p_lead) || {}), ...(payload.p_values || {}) });
      return json(res, 200, { ok: true });
    }
    case 'ls_crm_segment_save_060': {
      const existing = crmSegments.find(s => s.id === payload.p_id);
      if (existing) Object.assign(existing, payload.p_payload || {});
      else crmSegments.push({ id: nextId('seg'), member_count: crmLeads.length, ...(payload.p_payload || {}) });
      return json(res, 200, { ok: true });
    }
    case 'ls_crm_segment_delete_060': {
      const index = crmSegments.findIndex(s => s.id === payload.p_id);
      if (index >= 0) crmSegments.splice(index, 1);
      return json(res, 200, { ok: true });
    }
    case 'ls_crm_custom_field_save_060': {
      const field = crmFields.find(f => f.id === payload.p_id);
      if (field) Object.assign(field, payload.p_payload || {});
      else crmFields.push({ id: nextId('fld'), key: payload.p_payload?.field_key, label: payload.p_payload?.label, type: payload.p_payload?.field_type, options: payload.p_payload?.options || [], required: Boolean(payload.p_payload?.required), active: true, sort_order: 100 });
      return json(res, 200, { ok: true });
    }
    case 'ls_crm_my_lead_060': {
      const lead = crmLeads.find(l => l.customer_id && l.customer_id === user?.id) || null;
      return json(res, 200, { lead: lead ? clone(lead) : null, custom_fields: clone(crmFields.filter(f => f.active)), custom_values: lead ? clone(crmCustomValues.get(lead.id) || {}) : {} });
    }
    case 'ls_crm_lead_submit_060': {
      const lead = crmLeads.find(l => l.customer_id && l.customer_id === user?.id);
      if (lead) Object.assign(lead, payload.p_payload || {}, { updated_at: new Date().toISOString() });
      else crmLeads.push({ id: nextId('lead'), customer_id: user?.id || null, stage: 'new', score: 40, source: 'signup_form', owner_id: null, activity_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), lost_reason: null, ...(payload.p_payload || {}) });
      return json(res, 200, { ok: true });
    }
    default: return json(res, 200, fn.includes('application') ? [] : true);
  }
}

function accessibleAgents(user) {
  if (!user) return [];
  const workspaces = new Set(activeWorkspaceGrants(user).map(grant => grant.workspace));
  return aiAgentDefinitions.filter(agent => {
    if (isAdminRole(user.role)) return true;
    if (user.role === 'qc' && agent.code === 'quality_compliance') return true;
    if (['vendor_owner', 'vendor_staff'].includes(user.role) && agent.code === 'seller') return true;
    if (['operations', 'support'].includes(user.role) && ['logistics', 'support'].includes(agent.code)) return true;
    if (['customer', 'authenticated'].includes(user.role) && ['orchestrator', 'buyer', 'market_intelligence'].includes(agent.code)) return true;
    if (workspaces.has('accounting') && agent.code === 'finance') return true;
    if (workspaces.has('procurement') && agent.code === 'procurement') return true;
    if (workspaces.has('business_management') && agent.code === 'business_intelligence') return true;
    if (workspaces.has('content_seo') && agent.code === 'seo_content') return true;
    return false;
  });
}

async function ai(req, res, url, user, payload) {
  if ((url.pathname === '/health' || url.pathname === '/ai/health') && req.method === 'GET') {
    return json(res, 200, { status: 'ok', service: 'ai-gateway', provider: 'local', provider_configured: true });
  }
  if (!user) return error(res, 401, 'Authentication required', 'unauthorized');
  const agents = accessibleAgents(user);
  if (url.pathname === '/ai/catalog' && req.method === 'GET') return json(res, 200, { agents, limits: { message_max: 4000, note_min: 5, note_max: 1000 } });
  if (url.pathname === '/ai/conversations' && req.method === 'GET') {
    return json(res, 200, { conversations: aiConversations.filter(conversation => conversation.user_id === user.id).map(conversation => ({
      ...conversation,
      last_message: aiRuns.find(run => run.conversation_id === conversation.id)?.message?.slice(0, 180) || null,
      run_count: aiRuns.filter(run => run.conversation_id === conversation.id).length,
    })) });
  }
  const conversationMatch = url.pathname.match(/^\/ai\/conversations\/([^/]+)$/);
  if (conversationMatch && req.method === 'GET') {
    const conversation = aiConversations.find(item => item.id === conversationMatch[1] && item.user_id === user.id);
    if (!conversation) return error(res, 404, 'Conversation not found', 'not_found');
    const runs = aiRuns.filter(run => run.conversation_id === conversation.id);
    const runIds = new Set(runs.map(run => run.id));
    return json(res, 200, {
      conversation,
      messages: aiMessages.filter(message => runIds.has(message.run_id)),
      runs,
      approvals: aiApprovals.filter(approval => runIds.has(approval.run_id)),
    });
  }
  if (url.pathname === '/ai/chat' && req.method === 'POST') {
    const agent = agents.find(item => item.code === payload.agent);
    const message = String(payload.message || '').trim();
    const locale = String(payload.locale || 'fa');
    const key = String(payload.idempotency_key || '');
    if (!agent) return error(res, 403, 'Agent is not available for this account', 'agent_forbidden');
    if (!message || message.length > 4000) return error(res, 400, 'Message length is invalid', 'invalid_message');
    if (!['fa', 'ar', 'tr'].includes(locale)) return error(res, 400, 'Unsupported locale', 'invalid_locale');
    if (!key || key.length > 100) return error(res, 400, 'Idempotency key is required', 'invalid_idempotency');
    const replayKey = `${user.id}:${key}`;
    if (aiIdempotency.has(replayKey)) {
      const replay = aiIdempotency.get(replayKey);
      return json(res, 200, { ...clone(replay), replay: true, approvals: [] });
    }
    let conversation = payload.conversation_id
      ? aiConversations.find(item => item.id === payload.conversation_id && item.user_id === user.id)
      : null;
    if (payload.conversation_id && (!conversation || conversation.agent_code !== agent.code)) return error(res, 403, 'Conversation ownership or agent mismatch', 'conversation_forbidden');
    if (!conversation) {
      conversation = { id: randomUUID(), user_id: user.id, agent_code: agent.code, title: message.slice(0, 100), created_at: NOW, updated_at: NOW, archived_at: null };
      aiConversations.unshift(conversation);
    }
    const citation = { chunk_id: 'aaaaaaaa-0470-4000-8000-000000000001', document_title: 'راهنمای آزمون محلی', source_name: 'سند ساختگی مرورگر', excerpt: 'این شاهد صرفاً برای آزمون نمایش است و اطلاعات واقعی یا سند تجاری محسوب نمی‌شود.', similarity: 1 };
    let action = null;
    if (message.includes('ثبت استعلام') && agent.tools.includes('rfq.create')) {
      action = { tool: 'rfq.create', payload: { vendor_ids: ['v1'], lines: [{ product_id: 'p1', quantity: '3.5', unit: 'ton' }], notes: message.slice(0, 500) }, summary: 'ثبت پیش‌نویس استعلام برای میلگرد آجدار A3', expires_at: '2026-12-01T09:00:00.000Z' };
    } else if (message.includes('کار پیگیری') && agent.tools.includes('task.create')) {
      action = { tool: 'task.create', payload: { title: 'پیگیری پیشنهادی دستیار محلی', description: message.slice(0, 1000), due_at: '2026-12-03T09:00:00.000Z' }, summary: 'ایجاد کار پیگیری در فضای کاری مجاز', expires_at: '2026-12-01T09:00:00.000Z' };
    } else if (message.includes('انتشار') && agent.tools.includes('content.publish')) {
      action = { tool: 'content.publish', payload: { content_id: 'aaaaaaaa-0460-4000-8000-000000000002', locale: 'fa' }, summary: 'انتشار محتوای تأییدشدهٔ محلی', expires_at: '2026-12-01T09:00:00.000Z' };
    }
    const output = {
      schema_version: '1.0',
      agent: agent.code,
      locale,
      grounding: 'supported',
      summary: action ? 'پیشنهادی برای تأیید انسانی آماده است.' : 'خلاصهٔ پاسخ قراردادی محلی',
      answer: `این پاسخ ساختگی و صرفاً برای آزمون مرورگر است. درخواست شما دربارهٔ «${message.slice(0, 120)}» دریافت شد و هیچ پرداخت، تغییر وضعیت سفارش، ارسال یا عملیات تجاری واقعی انجام نشد.`,
      confidence: 0.82,
      citations: [citation],
      actions: action ? [{ ...action, index: 0 }] : [],
      handoff: null,
    };
    const run = {
      id: randomUUID(), conversation_id: conversation.id, user_id: user.id, agent_code: agent.code, locale,
      status: action ? 'needs_approval' : 'completed', message, output,
      citations: action ? [] : [citation], tool_calls: [], error_code: null, attempts: 1, worker: 'browser-local-contract',
      input_tokens: message.length, output_tokens: 320, cost: '0', latency_ms: 15,
      created_at: NOW, started_at: NOW, completed_at: action ? null : NOW, lease_until: action ? '2026-11-25T20:05:00.000Z' : null,
      idempotency_key: key,
    };
    aiRuns.unshift(run);
    aiMessages.push({ id: randomUUID(), run_id: run.id, role: 'user', content: message, output: null, created_at: NOW });
    aiMessages.push({ id: randomUUID(), run_id: run.id, role: 'assistant', content: output.answer, output, created_at: NOW });
    const approvals = action ? [{ id: randomUUID(), run_id: run.id, action_index: 0, tool: action.tool, payload: action.payload, payload_hash: `mock-${run.id}`, summary: action.summary, status: 'pending', decision_note: null, decided_by: null, decided_at: null, expires_at: action.expires_at, execution_result: null, executed_by: null, executed_at: null, created_at: NOW }] : [];
    aiApprovals.unshift(...approvals);
    const result = { ...clone(run), approvals };
    aiIdempotency.set(replayKey, result);
    return json(res, 200, { ...result, replay: false });
  }
  const approvalMatch = url.pathname.match(/^\/ai\/approvals\/([^/]+)\/(decision|execute)$/);
  if (approvalMatch && req.method === 'POST') {
    const approval = aiApprovals.find(item => item.id === approvalMatch[1]);
    if (!approval) return error(res, 404, 'Approval not found', 'not_found');
    const run = aiRuns.find(item => item.id === approval.run_id);
    if (!run || run.user_id !== user.id) return error(res, 403, 'Approval is not owned by this account', 'forbidden');
    if (approvalMatch[2] === 'decision') {
      if (approval.status !== 'pending') return error(res, 409, 'Approval is not pending', 'invalid_status');
      const note = String(payload.note || '').trim();
      if (!['approve', 'reject'].includes(payload.decision) || note.length < 5 || note.length > 1000) return error(res, 400, 'Decision note is invalid', 'invalid_decision');
      approval.status = payload.decision === 'approve' ? 'approved' : 'rejected';
      approval.decision_note = note;
      approval.decided_by = user.id;
      approval.decided_at = NOW;
      if (payload.decision === 'reject') {
        run.status = 'denied';
        for (const sibling of aiApprovals.filter(item => item.run_id === run.id && item.status === 'pending')) {
          sibling.status = 'rejected'; sibling.decision_note = note; sibling.decided_by = user.id; sibling.decided_at = NOW;
        }
      } else run.status = 'awaiting_execution';
      return json(res, 200, approval);
    }
    if (approval.status !== 'approved') return error(res, 409, 'Approval must be approved before execution', 'not_approved');
    approval.status = 'executed';
    approval.executed_by = user.id;
    approval.executed_at = NOW;
    approval.execution_result = { local_mock: true, tool: approval.tool, message: 'عملیات آزمایشی ثبت شد؛ هیچ عملیات واقعی انجام نشد.' };
    run.status = 'completed';
    run.completed_at = NOW;
    run.output = { schema_version: '1.0', agent: run.agent_code, locale: run.locale, grounding: 'general', summary: approval.summary, answer: 'پس از تأیید انسانی، اجرای آزمایشی محلی ثبت شد.', confidence: 1, citations: [], actions: [], handoff: null };
    run.citations = [];
    const assistantMessage = aiMessages.find(message => message.run_id === run.id && message.role === 'assistant');
    if (assistantMessage) Object.assign(assistantMessage, { content: run.output.answer, output: run.output });
    else aiMessages.push({ id: randomUUID(), run_id: run.id, role: 'assistant', content: run.output.answer, output: run.output, created_at: NOW });
    aiExecutions += 1;
    return json(res, 200, approval);
  }
  const runMatch = url.pathname.match(/^\/ai\/runs\/([^/]+)$/);
  if (runMatch && req.method === 'GET') {
    const run = aiRuns.find(item => item.id === runMatch[1] && item.user_id === user.id);
    return run ? json(res, 200, run) : error(res, 404, 'Run not found', 'not_found');
  }
  if (url.pathname === '/ai/metrics' && req.method === 'GET') {
    if (!agents.some(agent => agent.code === 'business_intelligence')) return error(res, 403, 'Metrics workspace permission required', 'forbidden');
    return json(res, 200, { period: 'daily', total_runs: aiRuns.filter(run => run.user_id === user.id).length, completed_runs: aiRuns.filter(run => run.user_id === user.id && run.status === 'completed').length, needs_approval_runs: aiRuns.filter(run => run.user_id === user.id && run.status === 'needs_approval').length, input_tokens: aiRuns.filter(run => run.user_id === user.id).reduce((sum, run) => sum + run.input_tokens, 0), output_tokens: aiRuns.filter(run => run.user_id === user.id).reduce((sum, run) => sum + run.output_tokens, 0), cost_usd: 0, average_latency_ms: 15 });
  }
  if (url.pathname === '/ai/documents' && req.method === 'GET') return json(res, 200, []);
  return error(res, 404, 'AI endpoint not found in local mock', 'not_found');
}

export function createMockServer() {
  return http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    if (req.method === 'OPTIONS') { cors(res); res.writeHead(204); res.end(); return; }
    if (url.pathname === '/__health') return json(res, 200, { ok: true, service: 'deterministic-local-mock' });
    if (url.pathname === '/__control' && req.method === 'POST') {
      const payload = await body(req);
      if (payload.resetAppearance) Object.assign(appearance, {
        primary_color: '#0B6B4F', accent_color: '#F28C28', background_color: '#FFFFFF', updated_by: null, updated_at: PAST
      });
      delete payload.resetAppearance;
      if (payload.resetDemo) {
        control.demoActive = false; control.demoProductIds = []; control.demoVendorIds = [];
        delete payload.resetDemo;
      }
      Object.assign(control, payload);
      return json(res, 200, control);
    }
    if (url.pathname === '/__requests') return json(res, 200, { rpcCalls, restCalls, storageCalls, control: clone(control), aiExecutions, aiRuns: clone(aiRuns.map(({ id, user_id, agent_code, message, locale, status }) => ({ id, user_id, agent_code, message, locale, status }))) });
    if (url.pathname === '/__documents') return json(res, 200, { documents: clone(documents), events: clone(documentEvents), objects: [...storageObjects.values()].map(({ body, ...object }) => ({ ...object, size: body.length })) });
    if (url.pathname.startsWith('/auth/v1/token')) {
      const payload = await body(req);
      const user = users.find(u => u.email === payload.email && password === payload.password);
      if (!user) return error(res, 400, 'Invalid login credentials', 'invalid_credentials');
      return json(res, 200, { access_token: token(user), token_type: 'bearer', expires_in: 3600, expires_at: 4102444800, refresh_token: `mock-refresh-${user.role}`, user: { id: user.id, email: user.email, email_confirmed_at: PAST, phone: '', app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: { full_name: user.name }, created_at: PAST, updated_at: PAST, aud: 'authenticated', role: 'authenticated' } });
    }
    if (url.pathname === '/auth/v1/user') {
      const user = userFromRequest(req);
      return user ? json(res, 200, { id: user.id, email: user.email, app_metadata: {}, user_metadata: { full_name: user.name }, aud: 'authenticated', role: 'authenticated', created_at: PAST, updated_at: PAST }) : error(res, 401, 'Invalid JWT');
    }
    if (url.pathname === '/auth/v1/logout') return json(res, 200, {});
    if (url.pathname === '/health') return ai(req, res, url, userFromRequest(req), await body(req));
    if (url.pathname.startsWith('/ai/')) return ai(req, res, url, userFromRequest(req), await body(req));
    if (url.pathname.startsWith('/rest/v1/rpc/')) return rpc(req, res, url, userFromRequest(req), await body(req));
    if (url.pathname.startsWith('/rest/v1/')) return rest(req, res, url, userFromRequest(req));
    if (url.pathname.startsWith('/storage/v1/')) return storage(req, res, url, userFromRequest(req));
    return error(res, 404, 'Not found in local mock');
  });
}

if (import.meta.url === `file:///${process.argv[1]?.replace(/\\/g, '/')}`) {
  const port = Number(process.env.MOCK_PORT || 55432);
  createMockServer().listen(port, '127.0.0.1', () => console.log(`Local mock Supabase listening on http://127.0.0.1:${port}`));
}

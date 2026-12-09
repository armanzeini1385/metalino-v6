import { changeValue } from './productCommerce.js'
import { eligibleStores, offerLines, structuredRfqLines, structuredOfferLines, decimalText } from './offer.js'
import { CART_MAX_ITEMS, addCartItem, cartQuoteDraft, loadCart, normalizeCartQuantity, removeCartItem, saveCart, updateCartItem } from './cart.js'
import { PAGE_SIZE, pageModel } from './pagination.js'
import './tw.css'
import './inner.css'
import { supabase, isSupabaseConfigured } from './supabaseClient.js'
import { mountCompanies } from './companiesPage.js'
import { mountDocuments } from './documentsPage.js'
import { mountCredit } from './creditPage.js'
import { fav, loadFavorites, clearFavorites, heart, toggleFav, reorderDraft, favoritesPageHtml } from './buyerExtras.js'
import { loadProductSpecs, filterProducts } from './productSearch.js'
import './ux.css'
import './blog.css'
import './theme.css'
import { initUx, productsPageUx, productCardUx, priceInfo, stockInfo, uxSet, uxClear, uxClearAll, uxToggleFilters, uxToggleCompare, uxClearCompare, uxOpenCompare, uxCloseCompare, uxCompareOpen, uxRequestPrice } from './ux.js'
import { financePage, initFinance, loadFinance } from './financeAdmin.js'
import { mountStaffWorkspaces } from './staffWorkspaces.js'
import { mountAssistant } from './assistantPage.js'
import { images, imageFor, imageForProduct, kindFor } from './productImages.js'
import { photo, photoUrls, hasPhoto, applySharePhoto } from './realPhotos.js'
import { DEFAULT_APPEARANCE, applyAppearance, loadAppearance, appearancePanelHtml, bindAppearancePanel } from './appearance.js'
import { VALID_ROLES, isAdminRole } from './roles.js'
import { mountControlCenter } from './controlCenter.js'
import { mountContentStudio } from './contentStudio.js'
import { initPlatform, landingPageHtml, pipelineHtml, getHomeConfig } from './enterprise.js'
import './enterprise.css'
import { orderJourneyBlock, mountOrderJourney } from './orderJourney.js'
import './journey.css'
import { sceneBand, factory, network, gantry, shield, duskYard, construction, yardHero, freightHighway, beamYard, steelSite } from './scenes.js'
import { brandFull, brandMark, brandInverseFull, brandInverseMark } from './brand.js'
import './scene.css'
import { inboxBell, inboxPanel } from './notifications.js'
import { isMissingFunction, loadViewFlags, viewBlockedByFlag, moduleState } from './modules/flags.js'
import { ROUTES, routeBlock, routeAvailable, ACCOUNT_VIEWS, NAV_GROUPS } from './routes.js'
import { accountNavigationHtml, bindAccountNavigation } from './accountNavigation.js'
import { deskSidebarHtml, deskTopbarHtml, deskDrawerHtml, bindDeskShell } from './deskShell.js'
import './desk.css'
import { helpPageHtml, bindHelpPage } from './helpPage.js'
import './notifications.css'
import './control.css'
import './motion.css'
import './abidarya.css'
import './productModal3d.css'
import './contentStudio.css'
import './mobileDock.css'
import './welcomeQuiz.css'
import { installResponsiveTables } from './responsiveTables.js'
import { initMotionLayer } from './motion/motion.js'
import { mobileDockHtml } from './mobileDock.js'
import { mountWelcomeQuiz, shouldAutoShowQuiz } from './welcomeQuiz.js'
import './charts.css'
import { chartCard, areaChart, barChart, donutChart, progressRing, compareBars, sparkline, numberTable, chartPalette, chartDigits } from './charts.js'
installResponsiveTables()

import {showShipment} from './shipping.js';
import { mountCarriersAdmin, mountLogisticsPublic } from './logisticsPage.js'
import { mountCrmAdmin, mountCrmWizard } from './crmPage.js'
import { mountGuide, mountGuideHome, mountGuideBot } from './guidePage.js'
import { mountReports } from './reportsPage.js'
import { mountIntl } from './intlPage.js'
import { mountSupport } from './supportPage.js'
import { mountCalc3d } from './calc3dPage.js'
import { blogPosts, postBySlug } from './blogPosts.js'
import { initTour } from './tour.js'
import { promptDialog, confirmDialog, errorText, unitLabel } from './uiKit.js'
const money = n => new Intl.NumberFormat('fa-IR').format(Number(n || 0))
const normalizeDigits = value => String(value ?? '').replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/٫/g, '.').replace(/٬/g, '').replace(/\s+/g, ' ').trim()
const esc = v => String(v ?? '').replace(/[&<>'"]/g, m => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[m]))
const jsValue = v => esc(String(v ?? '').replace(/\\/g,'\\\\').replace(/'/g,'\\u0027').replace(/[\r\n]/g,' '))
const fallbackImage = type => images[type] || images.sections
const img = (src, type, alt) => `<img src="${esc(src)}" alt="${esc(alt)}"${photoUrls.has(src) ? ' data-real-photo="1"' : ''} loading="lazy" onerror="this.onerror=null;this.src='${jsValue(fallbackImage(type))}'">`

// Production catalog starts empty and is populated only from Supabase.
// Never present hard-coded sample products, prices, stock or vendors as live marketplace data.
let products = []
let vendors = []
const state = {
 view: /(?:^|[#&])type=recovery(?:&|$)/.test(location.hash||'')?'resetPassword':((location.hash||'#/home').replace('#/','') || 'home'),
 user:null, profile:null, role:'guest', workspaces:[], workspaceError:'', busy:false, darkMode:(localStorage.getItem('sazeyar.theme')==='dark'), pendingVendorApplication:null, authRole:'customer', mega:null, slide:0, homeTab:0, priceWatch:'', cart:loadCart(localStorage), query:'', category:'همه', fBrand:'', fCity:'', fMin:'', fMax:'', specMap:new Map(), selected:null, priceHistory:{}, authMode:'login', authLoading:false, authMessage:'', authNotice:'', authEmail:'', toast:null, estimate:null, compare:[], menuAccount:false, sessionChecked:false, catalogSource:'unconfigured', catalogError:'', rfqDraft:null, rfqPrefill:'', rfqSuccess:'', rfqMode:'text', rfqLines:[], selectedVendorIds:[], myVendorIds:[], vendorQuotes:[], myQuotes:[], myOffers:[], realOrders:[], orderDetail:null, pages:{orders:1,quotes:1,vendorQuotes:1,adminProfiles:1,adminVendors:1,contacts:1,campaigns:1}, totals:{orders:0,quotes:0,vendorQuotes:0,adminProfiles:0,adminVendors:0,contacts:0,campaigns:0}, dataLoading:false, operationalError:'', settings:(()=>{try{return {...{notifications:true,language:'fa'},...JSON.parse(localStorage.getItem('sazeyar.settings')||'{}')}}catch{return {notifications:true,language:'fa'}}})(), campaigns:[], campaignOwners:[], campaignSession:null, adminProfiles:[], adminVendors:[], contactRequests:[], branches:[], userDetail:null, showProductForm:false, editProductId:null, appearance:{...DEFAULT_APPEARANCE,updatedAt:null}, notifications:{items:[],unread:0,loaded:false,loading:false,open:false,error:null,missing:false}, demoMode:null, demoManifest:{active:false,products:new Set(),vendors:new Set()}
}
const isDemoProduct=p=>state.demoManifest.active&&state.demoManifest.products.has(String(p?.id??''));
const isDemoVendor=v=>state.demoManifest.active&&state.demoManifest.vendors.has(String(v?.id??''));
const demoTag=(text='نمایشی')=>`<span class="demo-tag">${text}</span>`;
const demoProductWarning='<div class="demo-warning" role="note"><b>محصول نمایشی</b><span>قیمت، موجودی و اطلاعات این محصول واقعی نیست و فقط برای نمایش قابلیت‌های سامانه ثبت شده است.</span></div>';
applyAppearance(state.appearance)
initMotionLayer()
document.documentElement.dataset.theme=state.darkMode?'dark':'light'
applySharePhoto()
const tour = initTour()

const iconPaths = {
 home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z"/><path d="M9 21v-7h6v7"/>',
 search:'<circle cx="11" cy="11" r="6.5"/><path d="m16 16 5 5"/>',
 lightbulb:'<path d="M9 18h6M10 22h4M8.2 14.5A7 7 0 1 1 15.8 14.5c-.8.6-1.3 1.5-1.5 2.5h-4.6c-.2-1-.7-1.9-1.5-2.5Z"/><path d="M12 3v1M4.9 5.9l.7.7M19.1 5.9l-.7.7"/>',
 sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42"/>',
 moon:'<path d="M20.9 13A8.5 8.5 0 0 1 11 3.1 8.5 8.5 0 1 0 20.9 13Z"/>',
 menu:'<path d="M4 7h16M4 12h16M4 17h16"/>', close:'<path d="m6 6 12 12M18 6 6 18"/>',
 chevron:'<path d="m7 10 5 5 5-5"/>', arrow:'<path d="M5 12h14M13 6l6 6-6 6"/>',
 box:'<path d="m3 7 9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7M12 11v10"/>',
 chart:'<path d="M4 19V5M4 19h16"/><path d="m7 15 3-4 3 2 4-6"/>',
 cart:'<path d="M3 4h2l2 11h10l3-8H6"/><circle cx="9" cy="20" r="1"/><circle cx="17" cy="20" r="1"/>',
 user:'<circle cx="12" cy="8" r="3"/><path d="M5 21c.8-4 3.1-6 7-6s6.2 2 7 6"/>',
 users:'<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c.5-4 2.5-6 6-6s5.5 2 6 6M15 14c3 0 5 2 6 6"/>',
 factory:'<path d="M3 21V9l6 3V8l6 3V5l6 3v13z"/><path d="M7 17h2M12 17h2M17 17h2"/>',
 scale:'<path d="M12 3v18M5 6h14M6 6l-3 7h6zM18 6l-3 7h6z"/>',
 spark:'<path d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2z"/>',
 truck:'<path d="M3 6h11v10H3zM14 10h4l3 3v3h-7z"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
 pin:'<path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0z"/><circle cx="12" cy="10" r="2.5"/>',
 check:'<path d="m5 12 4 4L19 6"/>', shield:'<path d="M12 3 20 7v5c0 5-3.3 8.2-8 10-4.7-1.8-8-5-8-10V7z"/><path d="m9 12 2 2 4-4"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>', gear:'<circle cx="12" cy="12" r="3"/><path d="M19 12a7 7 0 0 0-.1-1l2-1.2-2-3.4-2.1 1a8 8 0 0 0-1.7-1L15 4h-4l-.3 2.4a8 8 0 0 0-1.7 1l-2.1-1-2 3.4L6.9 11A7 7 0 0 0 7 12a7 7 0 0 0-.1 1l-2 1.2 2 3.4 2.1-1a8 8 0 0 0 1.7 1L11 20h4l.3-2.4a8 8 0 0 0 1.7-1l2.1 1 2-3.4-2-1.2A7 7 0 0 0 19 12z"/>',
 eye:'<path d="M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.7"/>',
 tag:'<path d="M20.5 13.4 13.4 20.5a1.9 1.9 0 0 1-2.7 0l-7-7V3.5h10l7.4 7.4a1.8 1.8 0 0 1 0 2.5z"/><circle cx="7.7" cy="7.7" r="1.3"/>',
 edit:'<path d="M4 20h4.6L20 8.6a2.1 2.1 0 0 0-3-3L5.6 17 4 20z"/><path d="m14.5 6 3.5 3.5"/>',
 archive:'<rect x="3" y="4" width="18" height="4.6" rx="1.4"/><path d="M5.2 8.6V20h13.6V8.6"/><path d="M10 12.6h4"/>'
}
const icon = n => `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${iconPaths[n]||iconPaths.box}</svg>`

function toast(msg,tone='success'){
 state.toast={message:String(msg||''),tone}
 const current=document.querySelector('#app > .toast')
 if(current)current.remove()
 const node=document.createElement('div')
 node.className=`toast toast--${tone==='error'?'error':tone==='warning'?'warning':'success'}`
 node.setAttribute('role',tone==='error'?'alert':'status')
 node.innerHTML=`${icon(tone==='error'?'close':'check')}<span>${esc(state.toast.message)}</span>`
 document.querySelector('#app')?.appendChild(node)
 clearTimeout(window.__toast)
 window.__toast=setTimeout(()=>{state.toast=null;document.querySelectorAll('#app > .toast').forEach(element=>element.remove())},3600)
}
document.addEventListener('sazeyar:toast',event=>toast(event.detail?.message,event.detail?.tone))
const validRoles=VALID_ROLES
function roleLabel(r){return ({customer:'مشتری',vendor_owner:'مدیر فروشگاه',vendor_staff:'کاربر فروشگاه',admin:'مدیر سیستم',super_admin:'مدیر ارشد',operations:'عملیات',support:'پشتیبانی',qc:'کنترل کیفیت'})[r]||'مهمان'}
function pageTitle(v){return ROUTES[v]?.title||'متالینو'}
function routeContext(){return {user:state.user,role:state.role,workspaces:state.workspaces,flags:moduleState.flags}}
function navCounts(){
 const open=(a,f)=>Array.isArray(a)?a.filter(f).length:0
 const live=o=>!['delivered','cancelled'].includes(o?.status)
 const c={orders:open(state.realOrders,live)}
 if(state.role==='customer')c.rfq=open(state.myQuotes,q=>q?.status==='priced')
 else if(state.role?.startsWith('vendor'))c.rfq=open(state.vendorQuotes,q=>q?.status==='submitted')
 return c
}
const STATUS_FA={draft:'پیش‌نویس',submitted:'ثبت‌شده',priced:'قیمت‌گذاری‌شده',accepted:'پذیرفته‌شده',expired:'منقضی‌شده',rejected:'ردشده',pending:'در انتظار تأیید',active:'فعال',approved:'تأییدشده',suspended:'معلق',paused:'متوقف',completed:'تکمیل‌شده',confirmed:'تأییدشده',quality_check:'کنترل کیفی',loading:'در حال بارگیری',shipped:'ارسال‌شده',delivered:'تحویل‌شده',cancelled:'لغوشده'}
function statusFa(v){return esc(STATUS_FA[v]||'وضعیت نامشخص')}
function dashboardNav(view){return accountNavigationHtml(view,routeContext(),navCounts())}

function logo(){
 const full = brandInverseFull || brandFull
 if(full)return `<button class="sy-brand" onclick="app.go('home')" aria-label="متالینو — صفحه اصلی"><img src="${full}" alt="متالینو" style="height:52px;width:auto;display:block"></button>`
 const markUrl = brandInverseMark || brandMark
 const mark = markUrl ? `<img src="${markUrl}" alt="" style="height:40px;width:40px;object-fit:contain;display:block">` : '<span class="sy-logo-mark"><b>م</b></span>'
 return `<button class="sy-brand" onclick="app.go('home')" aria-label="متالینو — صفحه اصلی">${mark}<span><strong>متالینو</strong><small>بازار آهن و مصالح ایران</small></span></button>`
}
const mobileBrand = () => brandFull ? `<div class="auth-mobile-brand"><button onclick="app.go('home')" aria-label="متالینو — صفحه اصلی"><img src="${brandFull}" alt="متالینو"></button></div>` : ''


import headRaw from './ref/header.html?raw'
import homeRaw from './ref/home.html?raw'
import footRaw from './ref/footer.html?raw'

const IMGMAP = { hero: photo('home-hero') || yardHero, beams: photo('home-detail') || beamYard, site: photo('home-category') || steelSite, truck: photo('home-transport') || freightHighway }
const homeNetworkBand = sceneBand({
 scene: network,
 eyebrow: 'شبکهٔ تأمین',
 title: 'یک تقاضا؛ چند انبار و فروشنده در یک مسیر',
 text: 'محصول را پیدا کنید، پیشنهاد فروشندگان را کنار هم ببینید و تا سفارش و حمل، همان مسیر را در پنل خود دنبال کنید. تصویر بالا نمایی از محوطهٔ فولادی است و جای عکس واقعی انبارها را می‌گیرد تا رسیدن عکس‌های مستند.',
 actions: '<a class="btn-light" href="#/products" data-go="products">دیدن بازار محصولات</a><a class="btn border border-forest-500 text-paper hover:bg-forest-800" href="#/vendors" data-go="vendors">فروشندگان تأییدشده</a>'
})
const fillImg = h => h.replace(/\{\{IMG_(\w+)\}\}/g, (_, k) => IMGMAP[k] || factory)
 .replace('{{SCENE_DUSK}}', photo('seller-yard') || duskYard)
 .replace('{{SCENE_NETWORK_BAND}}', homeNetworkBand)
const markRealPhoto = html => {
 for (const url of photoUrls) html = html.replaceAll(`src="${url}"`, `src="${url}" data-real-photo="1"`)
 return html
}
const refHead = markRealPhoto(fillImg(headRaw))
const refHome = markRealPhoto(fillImg(homeRaw).replace('<div class="mt-3 flex flex-wrap items-center gap-2">', '<div class="mt-3 flex flex-wrap items-center gap-2 hero-chips">').replace('<div class="relative mx-auto grid max-w-7xl gap-10 px-4 pb-16 pt-10 md:px-6 lg:grid-cols-12 lg:pt-16">', '<div class="relative mx-auto grid max-w-7xl gap-10 px-4 pb-16 pt-10 md:px-6 lg:grid-cols-12 lg:pt-16 hero-grid">').replace(/<a class="btn-primary shrink-0 !px-4 md:!px-6"[^>]*>(.*?)<\/a>/s, '<button type="submit" class="btn-primary shrink-0 !px-4 md:!px-6">$1</button>'))
const refFoot = markRealPhoto(fillImg(footRaw))

let heroChipsDefault = []
const heroTabs = [
  { ph: 'نیازتان را بنویسید؛ مثلاً «۲۰ تن میلگرد ۱۴ برای تهران»', chips: null },
  { ph: 'نام فروشنده یا شهر را بنویسید؛ مثلاً «فولاد اصفهان»', chips: ['فروشندگان تأییدشده تهران', 'تأمین‌کنندگان میلگرد اصفهان', 'فروشندهٔ ورق مشهد', 'فروشندهٔ سطح طلایی'] },
  { ph: 'شیوهٔ خرید را انتخاب کنید؛ «خرید مستقیم» یا «درخواست قیمت»', chips: ['خرید مستقیم کالای مشخص', 'درخواست قیمت برای پروژه', 'خرید با هماهنگی پرداخت', 'پیگیری سفارش'] }
]
const faqAnswers = [
  'قیمت‌ها از اطلاعات معتبر ثبت‌شده خوانده می‌شوند. اگر قیمت معتبری در دسترس نباشد، به‌جای عدد، پیام «قیمت ثبت نشده» نمایش داده می‌شود.',
  'در خرید مستقیم، کالا و فروشنده مشخص است و می‌توانید استعلام ثبت کنید. در درخواست قیمت، نیاز پروژه به چند فروشنده انتخاب‌شده ارسال می‌شود و پیشنهادهای مستقل را مقایسه می‌کنید.',
  'کرایه نهایی بر اساس مبدأ، مقصد، وزن بار و نوع خودرو توسط فروشنده اعلام می‌شود. تا زمان هماهنگی، مبلغ یا زمان تحویل فرضی نمایش داده نمی‌شود.',
  'فروشندهٔ تأییدشده فروشنده‌ای است که اطلاعات او بررسی و تأیید شده است. امتیاز، نظر مشتری یا سطح عضویت فقط در صورت ثبت نمایش داده می‌شود.',
  'وضعیت ارسال، مشخصات حمل و تحویل از بخش پیگیری سفارش و با توجه به مجوز حساب شما نمایش داده می‌شود.'
]

function panelLabel(){const r=state.role;return isAdminRole(r)?'مدیریت':r?.startsWith('vendor')?'پنل فروشنده':r==='customer'?'پنل خریدار':['operations','support','qc'].includes(r)?'مرکز عملیات':'حساب من'}
function applyBrandLogo (html, { inverse = false } = {}) {
  const full = inverse ? (brandInverseFull || brandFull) : brandFull
  const mark = inverse ? (brandInverseMark || brandMark) : brandMark
  if (!full && !mark) return html
  if (full) html = html.replace(/(<a aria-label="متالینو[^>]*data-go="home"[^>]*>)([\s\S]*?)(<\/a>)/, (m, open, inner, close) =>
    open + `<img src="${full}" alt="متالینو" style="height:clamp(32px,4.4vw,46px);width:auto;max-width:none;flex:none;display:block">` + close)
  if (mark) html = html.replace(/<svg viewBox="0 0 40 40"[\s\S]*?<\/svg>/g,
    `<img src="${mark}" alt="" style="height:36px;width:36px;object-fit:contain">`)
  return html
}
const HEADER_DESKTOP_WIDTH=900
const headerResizeObserver=new ResizeObserver(([entry])=>document.documentElement.style.setProperty('--header-h',`${entry.target.getBoundingClientRect().height}px`))
function panelDestination(){
 const preferredDest=isAdminRole(state.role)?'admin':state.pendingVendorApplication&&state.pendingVendorApplication.status!=='active'?'vendorOnboarding':state.role?.startsWith('vendor')?'vendor':state.role==='customer'?'customer':['operations','support','qc'].includes(state.role)?'operations':'settings'
 return routeAvailable(preferredDest,routeContext())?preferredDest:'settings'
}
function header(){
 const name=esc(state.profile?.full_name||state.user?.email?.split('@')[0]||'حساب من')
 const dest=panelDestination()
 const panel=`<a class="header-panel-link" href="#/${dest}" data-go="${dest}" aria-label="${panelLabel()} · ${name}"><span>${panelLabel()}</span><small class="header-account-name">${name}</small></a>`
 const logout='<button type="button" class="header-logout" onclick="app.signOut()">خروج از حساب</button>'
 const login='<a href="#/login" data-go="login" aria-label="ورود به حساب">ورود</a>'
 const signup='<a class="header-signup" href="#/signup" data-go="signup">ثبت‌نام</a>'
 const nav=[['market','قیمت روز'],['rfq','استعلام‌ها'],['vendors','فروشندگان'],['logistics','حمل و باربری'],['help','راهنمای خرید'],['orders','سفارش‌ها']].filter(([view])=>!state.user||routeAvailable(view,routeContext())).map(([view,label])=>`<a href="#/${view}" data-go="${view}" ${state.view===view?'aria-current="page"':''}>${label}</a>`).join('')
 const marketAvailable=!state.user||routeAvailable('products',routeContext())
 const rfqAvailable=!state.user||routeAvailable('rfq',routeContext())
 const categories=!marketAvailable?'':['میلگرد','تیرآهن','ورق','پروفیل','نبشی و ناودانی','لوله','استیل','سیم و کابل'].map(category=>`<a href="#/products" data-cat="${category}">${category}</a>`).join('')
 const search=`<form class="header-search" data-act="search" role="search" aria-label="جست‌وجوی محصولات">${icon('search')}<input id="headerSearch" name="q" type="search" maxlength="160" list="headerProductSuggestions" autocomplete="off" ${marketAvailable?'':'disabled'} placeholder="${marketAvailable?'نام کالا، برند یا سایز…':'بازار موقتاً غیرفعال است'}" aria-label="جست‌وجوی محصولات" value="${esc(state.query)}"><button type="submit" aria-label="جست‌وجو" ${marketAvailable?'':'disabled'}>جست‌وجو</button><datalist id="headerProductSuggestions">${[...new Set(products.map(product=>product.name))].slice(0,30).map(label=>`<option value="${esc(label)}"></option>`).join('')}</datalist></form>`
 const headerLogo=(state.darkMode&&brandInverseFull)||brandFull
 const values={BRAND:headerLogo?`<img src="${headerLogo}" alt="متالینو">`:'<strong>متالینو</strong>',SEARCH:search,ACCOUNT:state.user?panel+logout:login+signup,DRAWER_ACCOUNT:state.user?panel+logout:login+signup,DRAWER_AI:state.user&&routeAvailable('ai',routeContext())?'<a href="#/ai" data-go="ai" data-drawer-ai>دستیار هوش مصنوعی</a>':'',NAV:nav,CATEGORIES:categories,ICON_MENU:icon('menu'),ICON_CLOSE:icon('close'),ICON_CHEVRON:icon('chevron'),ICON_THEME:icon(state.darkMode?'sun':'moon'),THEME_LABEL:state.darkMode?'فعال‌کردن پوستهٔ روشن':'فعال‌کردن پوستهٔ تیره',DARK:String(state.darkMode)}
 values.MARKET_MENU=marketAvailable?`<button type="button" data-act="mega" aria-controls="mega" aria-expanded="false">بازار آهن ${icon('chevron')}</button>`:''
 values.ALL_PRODUCTS=marketAvailable?'<a href="#/products" data-go="products">همهٔ کالاها</a>':''
 values.MEGA_RFQ=rfqAvailable?'<a class="primary-button" href="#/rfq" data-go="rfq">ثبت استعلام</a>':''
 values.DRAWER_RFQ=rfqAvailable?'<a class="primary-button full" href="#/rfq" data-go="rfq">ثبت استعلام</a>':''
 return refHead.replace(/\{\{(\w+)\}\}/g,(_,key)=>values[key]||'')
}
function footer(){
 const lock = brandInverseFull || brandFull
 let f = applyBrandLogo(refFoot, { inverse: true })
 if (lock) f = f.replace('data-brand="lockup-inverse"></span>', `data-brand="lockup-inverse"><img src="${lock}" alt="متالینو — بازار آهن و مصالح ایران" style="height:clamp(36px,5vw,44px);width:auto;max-width:none;flex:none;display:block"><span class="mt-2 block text-[11px] font-medium text-forest-300">بازار آهن و مصالح ایران</span></span>`)
 return f
  .replace('قیمت روز آهن','قیمت روز').replace('درخواست قیمت عمده','استعلام‌ها').replace('پیگیری سفارش','سفارش‌ها و پیگیری').replace(/<li>\s*<a[^>]*>مدیریت مجموعه<\/a>\s*<\/li>/,'')
  .replace('۰۲۱-۹۱۰۰۴۵۲۰ — شنبه تا پنجشنبه ۸ تا ۲۰','اطلاعات تماس پس از تأیید مدیر نمایش داده می‌شود')
  .replace('تهران، خیابان ولیعصر، بالاتر از پارک ساعی، برج سپهر، طبقهٔ ۹','نشانی عملیاتی پس از تأیید مدیر نمایش داده می‌شود')
  .replace(/<div class="mt-6 flex gap-2">[\s\S]*?<\/div>/,'<a class="btn-light mt-6 self-start" href="#/contact" data-go="contact">تماس با متالینو</a>')
  .replace(/<div class="flex gap-3 lg:col-span-2 lg:flex-col">[\s\S]*?<\/div><\/div>/,'<div class="rounded-2xl border border-forest-800 bg-forest-900/60 p-4 text-sm leading-7 text-forest-200 lg:col-span-2">نماد اعتماد، عضویت‌های رسمی و اطلاعات تماس پس از تأیید مدیر نمایش داده می‌شوند.</div>')
  .replace(/<div class="mt-14 border-t border-forest-800 py-6">[\s\S]*?(?=<div class="flex flex-col gap-2 border-t border-forest-800 py-6)/,'<div class="mt-14 border-t border-forest-800 py-6"><p class="text-xs leading-6 text-forest-300">محدوده و شرایط ارسال برای هر سفارش با فروشنده هماهنگ می‌شود؛ پوشش ملی یا زمان تحویل ثابت اعلام نمی‌کنیم.</p></div>')
  .replace('<a href="#" class="hover:text-paper">قوانین و حریم خصوصی</a>','<span>قوانین و حریم خصوصی: در حال تکمیل</span>')
  .replace('<a href="#" class="hover:text-paper">رسیدگی به شکایات</a>','<a class="hover:text-paper" href="#/contact" data-go="contact">ثبت درخواست پیگیری</a>')
  .replace('قیمت‌ها توسط فروشندگان اعلام می‌شوند و زمان هر به‌روزرسانی کنار قیمت درج شده است.','قیمت‌های معتبر فروشنده نمایش داده می‌شوند؛ برای اطلاع از قیمت روز، استعلام ثبت کنید.')
}
const HOME_KEYWORDS = [
 ['hero','آهن را یکجا'],
 ['categories','از میلگرد تا ورق'],
 ['quickbuy','خریدهای ساده'],
 ['journey','مهمی برای شما'],
 ['prices','قیمتی بدون توضیح'],
 ['vendors','فقط یک نام و شماره'],
 ['freight','بدون کرایه'],
 ['multi_supplier','چند انبار و فروشنده'],
 ['trust','اعتماد از قیمت مهم'],
 ['seller','شما کالا دارید'],
 ['insights','قبل از خرید بدانید'],
 ['faq','پاسخ‌های کوتاه'],
 ['cta','بگذار اول متالینو']
]
function homeSectionId(el){
 if(el.matches('div')&&(el.classList.contains('border-y')||el.querySelector('[aria-label="نوار قیمت"]')))return 'ticker'
 const text=(el.querySelector('h1,h2,h3')?.textContent||'').replace(/\s+/g,' ')
 const hit=HOME_KEYWORDS.find(([,keyword])=>text.includes(keyword))
 return hit?hit[0]:null
}
function applyHomeLayout(doc){
 const config=getHomeConfig()
 const main=doc.querySelector('main')
 if(!config?.sections?.length||!main)return
 const wanted=new Map(config.sections.map(section=>[section.id,section]))
 const slots=[]
 for(const el of [...main.children]){
  const id=homeSectionId(el)
  if(!id){slots.push({el,key:slots.length});continue}
  const conf=wanted.get(id)
  if(conf&&!conf.enabled){el.remove();continue}
  el.dataset.homeSection=id
  slots.push({el,key:conf?conf.order:50+slots.length})
 }
 slots.sort((a,b)=>a.key-b.key)
 for(const slot of slots) main.appendChild(slot.el)
}
const priceDayLabel=value=>{try{const d=new Date(value);return Number.isNaN(d.getTime())?'ثبت نشده':d.toLocaleDateString('fa-IR-u-ca-persian',{day:'numeric',month:'short'})}catch{return 'ثبت نشده'}}
function priceWatchHtml(){
 const pool=products.filter(p=>Number(p.price)>0)
 if(!pool.length)return ''
 const picked=pool.find(p=>String(p.id)===String(state.priceWatch))||pool[0]
 const rows=(picked.priceRows||[]).slice().sort((a,b)=>new Date(a.from)-new Date(b.from))
 const history=rows.map(r=>({x:priceDayLabel(r.from),y:Number(r.price)})).filter(point=>point.y>0)
 const values=history.map(point=>point.y)
 const current=Number(picked.price)
 const avg=values.length?Math.round(values.reduce((a,b)=>a+b,0)/values.length):current
 const min=values.length?Math.min(...values):current
 const max=values.length?Math.max(...values):current
 const change=values.length>1&&values[0]>0?Math.round(((values[values.length-1]-values[0])/values[0])*1000)/10:null
 const peers=products.filter(p=>String(p.id)!==String(picked.id)&&p.cat===picked.cat&&p.unitCode===picked.unitCode&&Number(p.price)>0).sort((a,b)=>Number(a.price)-Number(b.price)).slice(0,6)
 const stats=`<div class="pw-stats"><div class="pw-stat"><span>قیمت جاری</span><b>${money(current)}</b><small>${esc(picked.unit||'واحد ثبت‌نشده')}</small></div><div class="pw-stat"><span>میانگین قیمت</span><b>${money(avg)}</b><small>${values.length?`${chartDigits(values.length)} قیمت ثبت‌شده`:'تنها قیمت جاری'}</small></div><div class="pw-stat"><span>کمترین</span><b>${money(min)}</b><small>در بازهٔ ثبت‌شده</small></div><div class="pw-stat"><span>بیشترین</span><b>${money(max)}</b><small>در بازهٔ ثبت‌شده</small></div></div>`
 const trendCard=chartCard({title:`روند قیمت ${picked.name}`,hint:values.length>1?'هر نقطه، یکی از قیمت‌های ثبت‌شدهٔ همین کالا به ترتیب تاریخ اعتبار است.':'برای این کالا تنها یک قیمت معتبر ثبت شده است، بنابراین جایگاه آن در برابر کالاهای هم‌دسته نمایش داده می‌شود.',badge:change===null?'تغییر ثبت نشده':`${change>=0?'↑':'↓'} ${chartDigits(Math.abs(change))}٪`,tone:change!==null&&change<0?'warn':'neutral',body:values.length>1?areaChart({series:[{label:'قیمت ثبت‌شده',color:chartPalette.primary,points:history}],format:v=>money(v)}):barChart({groups:[{label:picked.name,values:[{key:'price',y:current}]},...peers.map(p=>({label:p.name,values:[{key:'price',y:Number(p.price)}]}))].slice(0,7),series:[{key:'price',label:`قیمت (${esc(picked.unit||'ریال')})`,color:chartPalette.teal}],format:v=>money(v)}),footer:`<span>دسته: <b>${esc(picked.cat)}</b></span><span>واحد: <b>${esc(picked.unit||'ثبت نشده')}</b></span>${change===null?'':`<span>تغییر از نخستین قیمت تا اکنون: <b>${change>=0?'+':'−'}${chartDigits(Math.abs(change))}٪</b></span>`}`})
 const peerCard=values.length>1&&peers.length?chartCard({title:`مقایسه با کالاهای ${picked.cat}`,hint:'فقط کالاهای هم‌واحد و هم‌دسته؛ قیمت جاری هر کالا.',badge:`${chartDigits(peers.length+1)} کالا`,body:barChart({groups:[{label:picked.name,values:[{key:'price',y:current}]},...peers.map(p=>({label:p.name,values:[{key:'price',y:Number(p.price)}]}))],series:[{key:'price',label:`قیمت (${esc(picked.unit||'ریال')})`,color:chartPalette.accent}],format:v=>money(v)})}):''
 const options=pool.map(p=>`<option value="${jsValue(p.id)}" ${String(p.id)===String(picked.id)?'selected':''}>${esc(p.name)} — ${money(p.price)}</option>`).join('')
 return `<div class="pw"><div class="pw-head"><div><h3>نمودار قیمت</h3><p>یک کالا را انتخاب کنید؛ میانگین، کمترین، بیشترین و روند قیمت ثبت‌شدهٔ همان کالا نمایش داده می‌شود.</p></div><label class="pw-select"><span>انتخاب کالا</span><select onchange="app.priceWatchPick(this.value)" aria-label="انتخاب کالا برای نمودار قیمت">${options}</select></label></div>${stats}<div class="${peerCard?'ch-grid-2':''}">${trendCard}${peerCard}</div></div>`
}
function home(){
 const doc = new DOMParser().parseFromString(refHome, 'text/html');
 applyHomeLayout(doc)
 const firstFaq=doc.querySelector('[data-act="faq"][data-i="0"]')
 const firstFaqAnswer=firstFaq?.parentElement.querySelector(':scope > p')
 if(firstFaqAnswer)firstFaqAnswer.textContent=faqAnswers[0]
 const liveVendors = vendors.filter(v=>v.id && v.verified);
 const priceProducts = products.filter(p=>Number(p.price)>0).slice(0,8);
 const fmt = v => money(v);
 doc.querySelectorAll('[data-cat]').forEach(card=>{
  const countNode=card.querySelector('.num')
  if(!countNode)return
  const count=products.filter(p=>p.cat===card.dataset.cat).length
  countNode.textContent=state.catalogSource==='live'?`${fmt(count)} کالا`:'داده در دسترس نیست'
 })
 const emptyRow = '<li class="py-3 text-xs text-mute">اطلاعات قیمت دریافت نشد؛ برای قیمت روز استعلام بگیرید.</li>';
 const priceList = doc.querySelector('section.relative.overflow-hidden ul.divide-y');
 if(priceList){
  priceList.innerHTML = priceProducts.length ? priceProducts.slice(0,5).map(p=>`<li><a class="flex items-center gap-3 py-2 hover:text-forest-700" href="#/products" data-go="products"><span class="grid h-5 w-5 shrink-0 place-items-center text-forest-700">${icon(p.kind==='rebar'?'box':'factory')}</span><span class="min-w-0 flex-1 truncate text-xs font-medium">${esc(p.name)}</span>${isDemoProduct(p)?demoTag():''}<span class="text-left"><span class="block text-xs font-bold num">${fmt(p.price)}</span><span class="block text-[10px] text-mute">${esc(p.unit||'واحد نامشخص')}</span></span></a></li>`).join('') : emptyRow;
 }
 const stats = doc.querySelector('section.relative.overflow-hidden dl');
 if(stats){
  const cells=stats.querySelectorAll('div');
  if(cells[0]){cells[0].querySelector('dt').textContent='فروشندهٔ تأییدشده';cells[0].querySelector('dd').textContent=fmt(liveVendors.length)}
  if(cells[1]){cells[1].querySelector('dt').textContent='محصول ثبت‌شده';cells[1].querySelector('dd').textContent=fmt(products.length)}
  if(cells[2]){cells[2].querySelector('dt').textContent='میانگین زمان پاسخ';cells[2].querySelector('dd').textContent='—'}
 }
 const heroCaption=[...doc.querySelectorAll('section.relative.overflow-hidden p')].find(el=>el.textContent.includes('شادآباد'));
 if(heroCaption){ if(hasPhoto('home-hero')) heroCaption.remove(); else heroCaption.textContent='تصویر نمادین محوطهٔ فولادی' }
 const heroOverlay=[...doc.querySelectorAll('section.relative.overflow-hidden p')].find(el=>el.textContent.includes('قیمت با ساعت'));
 if(heroOverlay) heroOverlay.textContent='قیمت و موجودی ثبت‌شده در کاتالوگ';
 const heroUnit=[...doc.querySelectorAll('section.relative.overflow-hidden p')].find(el=>el.textContent.includes('کمترین قیمت'));
 if(heroUnit) heroUnit.textContent='قیمت ثبت‌شده و واحد کالا';
 const heroOffer=[...doc.querySelectorAll('section.relative.overflow-hidden span')].find(el=>el.textContent.includes('پیشنهاد قیمت رسید'));
 if(heroOffer){
  const labels=heroOffer.querySelectorAll('span span');
  if(labels[0])labels[0].textContent='قیمت‌های ثبت‌شده';
  if(labels[1])labels[1].textContent='برای جزئیات، محصول را بررسی کنید';
 }
 const ticker=doc.querySelector('[aria-label="نوار قیمت"] > div');
 if(ticker){
  const tickerItems=priceProducts.map(p=>`<span class="flex items-center gap-2 whitespace-nowrap text-sm"><span class="text-forest-200">${esc(p.name)}</span>${isDemoProduct(p)?demoTag():''}<span class="font-bold text-paper num">${fmt(p.price)}</span><span class="text-xs text-forest-200">${esc(p.unit||'واحد نامشخص')}</span></span>`).join('');
  const tickerEmpty='<span class="text-sm text-forest-200">قیمت معتبری در سامانه ثبت نشده است؛ برای قیمت روز استعلام بگیرید.</span>';
  ticker.innerHTML=`<div class="flex shrink-0 items-center gap-10 px-5">${tickerItems||tickerEmpty}</div><div class="flex shrink-0 items-center gap-10 px-5" aria-hidden="true">${tickerItems||tickerEmpty}</div>`;
 }
 const stalePriceCopy=[...doc.querySelectorAll('p')].find(el=>el.textContent.includes('قدیمی‌تر از ۲۴ ساعت'));
 if(stalePriceCopy)stalePriceCopy.textContent='زمان ثبت قیمت کنار کالا نمایش داده می‌شود. اگر زمان ثبت در دسترس نباشد، «زمان ثبت نامشخص» نمایش داده می‌شود.';
 const priceSection=[...doc.querySelectorAll('section')].find(sec=>sec.querySelector('h2')?.textContent.includes('هیچ قیمتی بدون توضیح نیست'));
 if(priceSection){
  const priceTable=priceSection.querySelector('table');
  if(priceTable){priceTable.dataset.rtStatic='1';priceTable.classList.add('home-price-table');priceTable.parentElement?.classList.add('home-price-wrap')}
  const trendHeader=priceSection.querySelector('thead th:nth-child(3)');if(trendHeader)trendHeader.textContent='سابقهٔ قیمت';
  const priceHeader=priceSection.querySelector('thead th:nth-child(2)');if(priceHeader)priceHeader.textContent='قیمت ثبت‌شده و واحد کالا';
  const body=priceSection.querySelector('tbody');
  if(body){body.innerHTML=priceProducts.length?priceProducts.map(p=>`<tr class="border-b border-line/60 last:border-0 hover:bg-paper/60"><td class="px-5 py-3.5"><span class="flex items-center gap-3"><span class="h-5 w-5 text-forest-700">${icon(p.kind==='rebar'?'box':'factory')}</span><span><span class="block font-bold">${esc(p.name)}</span>${isDemoProduct(p)?demoTag():''}<span class="text-xs text-mute">${esc(p.spec||'مشخصات ثبت نشده')}</span></span></span></td><td class="px-5 py-3.5 font-display font-black text-forest-900 num">${fmt(p.price)}<small class="block text-xs font-normal">${esc(p.unit||'واحد نامشخص')}</small></td><td class="px-5 py-3.5">${invPriceSeries(p).length>1?`<span class="flex items-center gap-2">${sparkline({values:invPriceSeries(p).reverse(),width:84,height:24,color:invPriceTrend(p)<0?chartPalette.coral:chartPalette.primary})}<span class="text-[11px] font-bold" style="color:${invPriceTrend(p)<0?'#c0453c':'#1f8a70'}">${invPriceTrend(p)>=0?'↑':'↓'} ${chartDigits(Math.abs(invPriceTrend(p)))}٪</span></span>`:'<span class="text-xs text-mute">تنها یک قیمت ثبت شده</span>'}</td><td class="px-5 py-3.5 text-xs">${esc(p.seller||'—')}<span class="block text-mute">${esc(p.city||'شهر ثبت نشده')}</span></td><td class="px-5 py-3.5"><span class="text-[11px] text-mute">زمان ثبت نامشخص</span></td><td class="px-5 py-3.5 text-left"><a class="price-cmp text-xs font-bold text-forest-700 hover:underline" href="#/products" data-go="products">مقایسه</a></td></tr>`).join(''):'<tr><td colspan="6" class="px-5 py-8 text-center text-sm text-mute">هنوز قیمت معتبر و قابل نمایش در سامانه ثبت نشده است.</td></tr>'}
 }
 const priceWatch=priceWatchHtml()
 const priceContainer=priceSection?priceSection.querySelector(':scope > div.mx-auto')||priceSection:null
 if(priceContainer&&priceWatch)priceContainer.insertAdjacentHTML('beforeend',priceWatch)
 const vendorSection=[...doc.querySelectorAll('section')].find(sec=>sec.querySelector('h2')?.textContent.includes('فقط یک نام و شماره تلفن نمی‌بینید'));
 if(vendorSection){
  const grid=vendorSection.querySelector('div.-mx-4.flex');
  if(grid){grid.innerHTML=liveVendors.length?liveVendors.slice(0,4).map(v=>`<article class="card group w-[280px] shrink-0 snap-start p-5 transition hover:-translate-y-0.5 hover:shadow-lift md:w-auto"><div class="flex items-center justify-between gap-2"><span class="grid h-11 w-11 place-items-center rounded-xl bg-forest-800 text-paper font-black">${esc((v.name||'ف').slice(0,1))}</span><span class="verified">${icon('shield')} تأییدشده</span></div><p class="mt-4 font-bold">${esc(v.name)}${isDemoVendor(v)?demoTag():''}</p><p class="mt-1 text-xs text-mute">${esc(v.city||'شهر ثبت نشده')}</p><div class="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-4 text-center"><div><span class="block font-bold">${fmt(v.products||0)}</span><span class="text-[10px] text-mute">محصول</span></div><div><span class="block font-bold">—</span><span class="text-[10px] text-mute">امتیاز</span></div><div><span class="block font-bold">—</span><span class="text-[10px] text-mute">زمان پاسخ</span></div></div><a class="btn-outline mt-4 w-full justify-center" href="#/vendors" data-go="vendors">مشاهده فروشنده</a></article>`).join(''):'<div class="card p-6 text-sm text-mute">فروشندهٔ تأییدشده‌ای برای نمایش از سامانه دریافت نشد.</div>'}
 }
 const sellerSection=[...doc.querySelectorAll('section')].find(sec=>sec.querySelector('h2')?.textContent.includes('شما کالا دارید'));
 if(sellerSection){
  const vendorSteps=[...sellerSection.querySelectorAll('li')];
  for(const [from,to] of [['تأیید سفارش','پیگیری سفارش'],['ارسال','پیگیری ارسال']]){
   const step=vendorSteps.find(el=>el.textContent.trim().endsWith(from));
   const label=step&&[...step.childNodes].find(node=>node.nodeType===Node.TEXT_NODE&&node.textContent.trim()===from);
   if(label)label.textContent=to;
  }
 }
 const quoteSection=[...doc.querySelectorAll('h3')].find(heading=>heading.textContent.includes('یک درخواست، چند قیمت، یک انتخاب'))?.closest('section');
 if(quoteSection){
  const rows=quoteSection.querySelector('.mt-4.space-y-2');
  if(rows){rows.innerHTML=priceProducts.slice(0,3).map((p,i)=>`<div class="flex items-center justify-between rounded-xl px-4 py-3 text-sm ${i%2===0?'bg-forest-800/70':'bg-paper text-forest-900'}"><span class="font-bold">${esc(p.seller||'فروشنده ثبت‌شده')} · ${esc(p.name)}</span>${isDemoProduct(p)?demoTag():''}<span class="font-display font-black num">${fmt(p.price)} ${esc(p.unit||'')}</span></div>`).join('')||'<div class="rounded-xl bg-forest-800/70 px-4 py-3 text-sm">پیشنهادی ثبت نشده است. قیمت‌های معتبر فروشندگان پس از ثبت، اینجا نمایش داده می‌شوند.</div>'}
 }
 const freightSection=[...doc.querySelectorAll('section')].find(sec=>sec.querySelector('h3')?.textContent.includes('قیمت آهن بدون کرایه'));
 if(freightSection){
  const freightCopy=freightSection.querySelector('p')
  if(freightCopy)freightCopy.textContent='مبدأ، مقصد و وزن بار را ثبت کنید تا فروشنده پس از بررسی، کرایهٔ نهایی، نوع خودرو و زمان تحویل را تأیید کند.'
  const freightGrid=freightSection.querySelector('.mt-4.grid.grid-cols-2.gap-px');
  if(freightGrid){const cells=freightGrid.children;const labels=[['هزینهٔ تقریبی حمل','پس از بررسی مسیر و بار توسط فروشنده'],['زمان تحویل','وابسته به مسیر و فروشنده'],['نوع خودرو','پس از بررسی مقدار و شرایط بار'],['مسافت جاده‌ای','پس از تعیین مبدأ و مقصد محاسبه می‌شود']];[...cells].forEach((cell,i)=>{if(labels[i])cell.innerHTML=i===0?`<span class="block text-mute text-xs">${labels[i][0]}</span><b id="transportPrice" class="mt-1 block text-sm" role="status" aria-live="polite">${labels[i][1]}</b>`:`<span class="block text-mute text-xs">${labels[i][0]}</span><b class="mt-1 block text-sm">${labels[i][1]}</b>`})}
 }
 const faqSection=[...doc.querySelectorAll('section')].find(sec=>sec.querySelector('h2')?.textContent.includes('پاسخ‌های کوتاه'))
 if(faqSection&&!faqSection.querySelector('[data-faq-all]')){
  const phoneLink=faqSection.querySelector('a[href^="tel:"]')
  if(phoneLink)phoneLink.insertAdjacentHTML('afterend','<a class="btn-outline mt-3" href="#/help" data-go="help" data-faq-all>همهٔ پرسش‌ها</a>')
 }
 const blogSection=[...doc.querySelectorAll('section')].find(section=>section.querySelector('h2')?.textContent.includes('قبل از خرید بدانید'))
 if(blogSection){
  blogSection.dataset.publicBlog='ready'
  const cards=blogPosts.slice(0,3).map(post=>`<article class="blog-card"><a class="blog-card-art" href="#/blog" onclick="event.preventDefault();app.openBlog('${post.slug}')" aria-label="${esc(post.title)}"><img src="${post.image}" alt="" loading="lazy"><span class="blog-card-date">${esc(post.date)}</span></a><div class="blog-card-body"><h3><a href="#/blog" onclick="event.preventDefault();app.openBlog('${post.slug}')">${esc(post.title)}</a></h3><p>${esc(post.excerpt)}</p><span class="blog-card-meta">${money(post.minutes)} دقیقه مطالعه</span></div></article>`).join('')
  blogSection.innerHTML=`<div class="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between"><div class="max-w-2xl"><span class="eyebrow">وبلاگ متالینو</span><h2 class="mt-3 font-display text-2xl font-black text-ink md:text-[2rem]">قبل از خرید بدانید</h2><p class="mt-2 text-sm leading-7 text-mute md:text-base">راهنمای انتخاب مقاطع، حمل و آماده‌سازی استعلام؛ برای وقتی که هنوز قصد خرید ندارید.</p></div><a class="btn-outline" href="#/blog" data-go="blog">همهٔ مطالب</a></div><div class="blog-grid">${cards}</div>`
 }
 const homeHtml=doc.querySelector('main')?.innerHTML||doc.body.innerHTML;
 return homeHtml.replace('امروز، ۱۱:۴۰','آخرین زمان ثبت').replace('انبار تأییدشده · شادآباد، تهران','تصویر شماتیک انبار فولادی');
}
function overlays(){return `${state.busy?`<div class="busy-overlay" role="status" aria-live="polite"><div class="busy-brand"><span class="busy-mark">م</span><span class="busy-spinner"></span></div><b>در حال پردازش درخواست شما…</b><small>لطفاً چند لحظه صبر کنید</small></div>`:''}${state.toast?`<div class="toast toast--${state.toast.tone==='error'?'error':state.toast.tone==='warning'?'warning':'success'}" role="${state.toast.tone==='error'?'alert':'status'}">${icon(state.toast.tone==='error'?'close':'check')}<span>${esc(state.toast.message)}</span></div>`:''}${state.selected?productModal():''}${state.cart.length?cartDock():''}`}
function panelActive(){return Boolean(state.user&&ROUTES[state.view]?.group)}
function deskShell(content){
 const name=state.profile?.full_name||state.user?.email?.split('@')[0]||'حساب من'
 const roleText=roleLabel(state.role)
 const ctx={...routeContext(),counts:navCounts(),view:state.view,icon,name,roleText}
 const groupLabel=NAV_GROUPS[ROUTES[state.view]?.group]||'پنل متالینو'
 return `<div class="dsk">${deskSidebarHtml(ctx)}<div class="dsk-body">${deskTopbarHtml({view:state.view,groupLabel,inbox:inboxBell(state),icon,dark:state.darkMode,panelDest:panelDestination(),panelLabel:panelLabel(),name})}<main id="mainContent" tabindex="-1" class="dsk-main">${demoBanner()}${dashboardNav(state.view)}${content}</main></div></div>${deskDrawerHtml(ctx)}${state.notifications.open?inboxPanel(state):''}${mobileDockHtml({...routeContext(),counts:navCounts(),view:state.view,icon})}${overlays()}`
}
function shell(content){
 const dock=mobileDockHtml({...routeContext(),counts:navCounts(),view:state.view,icon})
 if(panelActive())return deskShell(content)
 return `${header()}${dashboardNav(state.view)}${state.user?inboxBell(state):''}${state.user&&state.notifications.open?inboxPanel(state):''}${dock}<main id="mainContent" tabindex="-1" class="min-h-[60vh]">${demoBanner()}${content}</main>${footer()}${overlays()}`
}

function pageShell(eyebrow,title,text,actions=''){return `<section class="pg-head"><div class="pg-head-copy"><span class="eyebrow">${eyebrow}</span><h1>${title}</h1><p>${text}</p></div>${actions?`<div class="pg-head-actions">${actions}</div>`:''}</section>`}
const pageLabels={orders:'سفارش‌ها',quotes:'درخواست‌های من',vendorQuotes:'درخواست‌های فروشنده',adminProfiles:'حساب‌های کاربری',adminVendors:'فروشگاه‌ها',contacts:'درخواست‌های تماس',campaigns:'کمپین‌ها'}
function paginationHtml(key){
 const model=pageModel(state.totals[key]||0,state.pages[key])
 if(model.pageCount<=1)return ''
 return `<nav class="pagination" data-pagination="${esc(key)}" aria-label="صفحه‌بندی ${esc(pageLabels[key]||'فهرست')}"><span>${money(model.from)}–${money(model.to)} از ${money(model.count)}</span><button class="secondary-button" onclick="app.setPage('${esc(key)}',${model.page-1})" ${model.hasPrev?'':'disabled'}>قبلی</button><span class="page-position">صفحه ${money(model.page)} از ${money(model.pageCount)}</span><button class="secondary-button" onclick="app.setPage('${esc(key)}',${model.page+1})" ${model.hasNext?'':'disabled'}>بعدی</button></nav>`
}
async function setPage(key,page){
 if(!Object.hasOwn(state.pages,key)||state.dataLoading)return
 const model=pageModel(state.totals[key]||0,page)
 if(model.page===state.pages[key])return
 state.pages[key]=model.page
 await loadOperationalData()
 render()
}
async function fetchOperationalPage(build,key){
 let requested=state.pages[key]||1
 for(let attempt=0;attempt<2;attempt++){
  const offset=(requested-1)*PAGE_SIZE
  const result=await build(offset,offset+PAGE_SIZE-1)
  const model=pageModel(Number(result.count??0),requested)
  if(result.error||model.page===requested)return {...result,model}
  requested=model.page
  state.pages[key]=requested
 }
 return {data:[],error:new Error('صفحه‌بندی فهرست معتبر نبود'),count:0,model:pageModel(0,1)}
}
function blogCard(post){
 return `<article class="blog-card"><a class="blog-card-art" href="#/blog" onclick="event.preventDefault();app.openBlog('${post.slug}')" aria-label="${esc(post.title)}"><img src="${post.image}" alt="" loading="lazy"><span class="blog-card-date">${esc(post.date)}</span></a><div class="blog-card-body"><h3><a href="#/blog" onclick="event.preventDefault();app.openBlog('${post.slug}')">${esc(post.title)}</a></h3><p>${esc(post.excerpt)}</p><span class="blog-card-meta">${money(post.minutes)} دقیقه مطالعه</span></div></article>`
}
function blogPage(){
 const post=state.blogPost?postBySlug(state.blogPost):null
 if(post){
  return `${pageShell('وبلاگ متالینو',post.title,post.excerpt,`<button class="secondary-button" onclick="app.closeBlog()">بازگشت به فهرست مطالب</button>`)}<section class="content-section"><article class="blog-article"><figure class="blog-article-cover"><img src="${post.image}" alt="" loading="lazy"></figure><p class="blog-article-meta">${esc(post.date)} · ${money(post.minutes)} دقیقه مطالعه</p>${post.body.map(p=>`<p>${esc(p)}</p>`).join('')}<div class="blog-article-cta"><p>برای قیمت و موجودی به‌روز، از فروشندگان تأییدشده استعلام بگیرید.</p><button class="primary-button" onclick="app.go('rfq')">ثبت استعلام</button></div></article></section>`
 }
 return `${pageShell('وبلاگ متالینو','مطالب آموزشی','راهنمای خرید، حمل و استعلام فولاد؛ محتوای آموزشی متالینو.')}<section class="content-section"><div class="blog-grid blog-grid--page">${blogPosts.map(blogCard).join('')}</div></section>`
}
function notFoundPage(){return `${pageShell('صفحه پیدا نشد','این صفحه پیدا نشد','نشانی واردشده معتبر نیست یا صفحه جابه‌جا شده است.',`<button class="primary-button" onclick="app.go('home')">بازگشت به خانه</button><button class="secondary-button" onclick="app.go('products')">مشاهده بازار</button>`)}<section class="content-section"><div class="panel empty-state"><h3>مسیر موردنظر در دسترس نیست</h3><p>از منوی اصلی یا یکی از دکمه‌های بالا ادامه دهید.</p></div></section>`}

function productCard(p,o){return productCardUx(p,{compare:false,...(o&&typeof o==='object'?o:{})})}
function applyFilters(){return filterProducts(products.filter(p=>state.category==='همه'||p.cat===state.category),state.specMap,{query:state.query,brand:state.fBrand,city:state.fCity,sizeMin:state.fMin,sizeMax:state.fMax})}
function setFilter(k,v){uxSet(k,v)}
function productsPage(){const stripSlots=['category-rebar','category-beam','category-coil','category-pipe','category-profile','category-angle','category-sections','product-corrugated'];const stripImgs=stripSlots.map(photo).filter(Boolean);const strip=stripImgs.length?`<div class="catalog-strip catalog-strip--row" aria-hidden="true">${stripImgs.map(src=>`<img src="${src}" alt="" loading="lazy">`).join('')}</div>`:'';const head=`<div class="ux-pagehead-band"><section class="ux-pagehead"><div><span class="eyebrow">بازار محصولات</span><h1>بازار محصولات فولادی</h1><p>محصول را با نام، مشخصات، شهر انبار یا برند پیدا کنید و پیشنهادها را کنار هم ببینید.</p></div><div class="ux-pagehead-actions"><button class="secondary-button" onclick="app.go('market')">قیمت روز</button><button class="secondary-button" onclick="app.go('calc3d')">برآورد پروژه</button><button class="primary-button" onclick="app.go('rfq')">ثبت استعلام</button></div></section></div>${strip}`;return productsPageUx(head)}

function marketPage(){return `${pageShell('تحلیل بازار','تابلو بازار فولاد','یک نمای عملیاتی از قیمت، روند و موجودی؛ برای تصمیم‌گیری قبل از استعلام.') }${catalogNotice()}<section class="content-section"><div class="market-board"><div class="board-head"><b>محصول</b><b>قیمت</b><b>روند</b><b>موجودی</b><b>فروشنده</b></div>${products.map(p=>`<div class="board-row" role="button" tabindex="0" onclick="if(event.target.closest('.rt-more-btn'))return;app.openProduct('${jsValue(p.id)}')" onkeydown="if(event.target.closest('.rt-more-btn'))return;if(event.key==='Enter'||event.key===' '){event.preventDefault();app.openProduct('${jsValue(p.id)}')}"><span><strong>${esc(p.name)}</strong>${isDemoProduct(p)?demoTag():''}<small>${esc(p.spec)}</small></span><b>${p.price>0?money(p.price):'قیمت ثبت نشده'} <small>${p.price>0?esc(p.unit):''}</small></b><em class="${p.trend===null?'trend-na':p.trend>=0?'up':'down'}">${p.trend===null?'بدون سابقه':`${p.trend>=0?'+':''}${esc(p.trend)}%`}</em><span>${esc(p.stock)}</span><span>${esc(p.seller)}</span></div>`).join('')||'<p class="panel">محصول فعالی ثبت نشده است.</p>'}</div><div class="market-insights"><div class="insight-card"><span>روند قیمت</span><strong>—</strong><p>روند تاریخی قیمت در دسترس نیست.</p></div><div class="insight-card"><span>محصولات قابل نمایش</span><strong>${money(products.length)}</strong><p>${state.catalogSource==='live'?'اطلاعات ثبت‌شده':'اطلاعاتی دریافت نشد'}</p></div><div class="insight-card"><span>فروشندگان فعال</span><strong>${money(vendors.filter(v=>v.id).length)}</strong><p>فروشندگان تأییدشده</p></div></div></section>`}

function vendorsPage(){
 const live=vendors.filter(v=>v.id)
 return `${pageShell('فروشندگان ثبت‌شده','انتخاب تأمین‌کننده','فهرست فروشندگان فعال ثبت‌شده در سامانه. از این بخش می‌توانید محصولات هر فروشنده را ببینید یا برای او درخواست قیمت ثبت کنید.',`<button class="primary-button" onclick="app.go('rfq')">ثبت درخواست قیمت</button>`)}${catalogNotice()}<section class="content-section"><div class="vendor-grid">${live.length?live.map(v=>`<article class="vendor-card"><div class="vendor-head"><span class="vendor-avatar">${esc(v.name.slice(0,1))}</span><div><h3>${esc(v.name)}</h3><p>${icon('pin')}${esc(v.city||'—')}</p></div>${v.verified?`<span class="verified">${icon('shield')}تأییدشده</span>`:`<span class="status-pill">فعال</span>`}${isDemoVendor(v)?demoTag('فروشندهٔ نمایشی'):''}</div><div class="vendor-stats"><span><b>${money(v.products||0)}</b> محصول فعال</span><span><b>${esc(v.rating||'—')}</b> امتیاز</span></div><div class="vendor-focus">${esc(v.focus||'تأمین محصولات فولادی')}</div>${isDemoVendor(v)?'<p class="demo-note" role="note">این فروشنده و محصولاتش نمایشی‌اند؛ قیمت و موجودی واقعی نیست.</p>':''}<div class="vendor-footer"><button class="secondary-button" onclick="app.vendorProducts('${jsValue(v.id)}')">مشاهده محصولات</button><button class="primary-button" onclick="app.requestVendor('${jsValue(v.id)}')">درخواست قیمت از این فروشنده</button></div></article>`).join(''):`<div class="panel"><h3>فروشنده فعالی پیدا نشد</h3><p>فهرست فروشندگان دریافت نشد. لطفاً بعداً دوباره تلاش کنید.</p></div>`}</div></section>`
}
const unitName=u=>({piece:'شاخه',meter:'متر'}[u]||unitLabel(u))
const unitPriceName=u=>`ریال / ${unitName(u)}`
const quoteItems=q=>Array.isArray(q?.ls_quote_items)?q.ls_quote_items:[]
const requestLabel=q=>`درخواست ${q?.requested_at?new Date(q.requested_at).toLocaleDateString('fa-IR'):'ثبت‌شده'}`
const orderLabel=o=>o?.order_number||'سفارش ثبت‌شده'
const profileName=id=>state.adminProfiles?.find(profile=>profile.id===id)?.full_name||(state.user?.id===id?state.profile?.full_name:'')||'ثبت نشده'
function requestedLinesHtml(q){
 const items=quoteItems(q)
 if(!items.length)return ''
 return `<div class="request-lines"><b>اقلام دقیق درخواست</b>${items.map(item=>{const product=Array.isArray(item.ls_products)?item.ls_products[0]:item.ls_products;return `<span>${esc(product?.name||'کالای ثبت‌شده')} · ${money(item.requested_quantity)} ${esc(unitName(item.requested_unit))}${item.notes?` · ${esc(item.notes)}`:''}</span>`}).join('')}</div>`
}
function offeredLinesHtml(offer){
 const items=Array.isArray(offer?.ls_quote_offer_items)?offer.ls_quote_offer_items:[]
 if(!items.length)return ''
 return `<div class="request-lines"><b>اقلام پیشنهاد</b>${items.map(item=>`<span>${esc(item.product_name||item.ls_products?.name||'کالای ثبت‌شده')} · ${money(item.quantity)} ${esc(unitName(item.unit))} · ${money(item.unit_price)}</span>`).join('')}</div>`
}
function rfqVendorPicker(structured){
 const live=vendors.filter(v=>v.id&&v.status!=='inactive')
 const selected=new Set(state.selectedVendorIds.length?state.selectedVendorIds:(state.rfqDraft?.vendorIds||[]))
 if(!live.length)return '<div class="panel"><b>فهرست فروشندگان از سامانه در دسترس نیست.</b><p>درخواست عمومی ارسال نمی‌شود.</p></div>'
 return `<fieldset class="vendor-picker"><legend>${structured?'فروشندهٔ دریافت‌کننده درخواست دقیق':'فروشنده‌های دریافت‌کننده درخواست'} <small>(${structured?'فقط یک فروشنده':'حداقل یک مورد'})</small></legend><div class="vendor-picker-list">${live.map(v=>`<label class="vendor-choice"><input type="${structured?'radio':'checkbox'}" name="rfqVendor" value="${jsValue(v.id)}" ${selected.has(v.id)?'checked':''} ${structured?`onchange="app.setRfqVendor(this.value)"`:''}><span><b>${esc(v.name)}</b><small>${esc(v.city||'شهر ثبت نشده')}${v.verified?' · تأییدشده':''}</small></span></label>`).join('')}</div></fieldset>`
}
function structuredRfqEditor(){
 const vendorId=state.selectedVendorIds[0]||''
 const stock=products.filter(p=>p.vendorId===vendorId)
 if(!vendorId)return '<div class="panel"><b>ابتدا یک فروشنده انتخاب کنید.</b><p>اقلام دقیق را از کالاهای فعال همان فروشنده انتخاب کنید.</p></div>'
 if(!stock.length)return '<div class="panel"><b>کالای فعالی برای این فروشنده دریافت نشد.</b><p>فهرست را تازه کنید یا روش استعلام متنی را انتخاب کنید.</p></div>'
 const rows=state.rfqLines.length?state.rfqLines:[{id:'new',product_id:'',quantity:'',notes:''}]
 return `<div class="structured-lines"><div class="panel-head"><h3>اقلام دقیق درخواست</h3><button class="secondary-button" type="button" onclick="app.addRfqLine()">افزودن قلم</button></div>${rows.map((row,index)=>{const selected=stock.find(p=>p.id===row.product_id);return `<fieldset class="structured-line" data-rfq-line="${esc(row.id)}"><legend>قلم ${index+1}</legend><div class="form-grid"><label>کالا<select data-rfq-field="product_id" onchange="app.updateRfqLine('${jsValue(row.id)}','product_id',this.value)"><option value="">انتخاب کالا</option>${stock.map(p=>`<option value="${jsValue(p.id)}" ${row.product_id===p.id?'selected':''}>${esc(p.name)} — ${esc(p.spec)}</option>`).join('')}</select></label><label>مقدار<input data-rfq-field="quantity" inputmode="decimal" value="${esc(row.quantity)}" placeholder="مثلاً ۱۲.۵" onchange="app.updateRfqLine('${jsValue(row.id)}','quantity',this.value)"></label><label>واحد<input value="${esc(selected?unitName(selected.unitCode):'—')}" readonly></label><label>توضیح قلم<input data-rfq-field="notes" value="${esc(row.notes||'')}" maxlength="2000" onchange="app.updateRfqLine('${jsValue(row.id)}','notes',this.value)"></label></div><button class="link-button" type="button" onclick="app.removeRfqLine('${jsValue(row.id)}')">حذف قلم</button></fieldset>`}).join('')}</div>`
}
function preserveRfqDraftFields(){
 const product=document.querySelector('#rfqProduct'),qty=document.querySelector('#rfqQty'),city=document.querySelector('#rfqCity'),time=document.querySelector('#rfqTime'),note=document.querySelector('#rfqNote')
 if(!city&&!note&&!product&&!qty)return
 state.rfqDraft={...state.rfqDraft,product:product?.value??state.rfqDraft?.product??'',qty:qty?.value??state.rfqDraft?.qty??'',city:city?.value??state.rfqDraft?.city??'',time:time?.value??state.rfqDraft?.time??'فوری',note:note?.value??state.rfqDraft?.note??''}
}
function setRfqMode(mode){
 preserveRfqDraftFields()
 state.rfqMode=mode==='structured'?'structured':'text'
 if(state.rfqMode==='structured'){
  const eligible=state.selectedVendorIds.filter(id=>vendors.some(v=>v.id===id&&v.verified))
  state.selectedVendorIds=eligible.length===1?eligible:[]
  if(state.selectedVendorIds.length&&!state.rfqLines.length)state.rfqLines=[{id:crypto.randomUUID(),product_id:'',quantity:'',notes:''}]
 }else state.rfqLines=[]
 render()
}
function setRfqVendor(id){
 preserveRfqDraftFields()
 if(!vendors.some(v=>v.id===id&&v.verified))return toast('فروشندهٔ فعال و تأییدشده را انتخاب کنید','error')
 state.selectedVendorIds=[id]
 state.rfqLines=state.rfqLines.filter(line=>products.some(p=>p.id===line.product_id&&p.vendorId===id))
 if(!state.rfqLines.length)state.rfqLines=[{id:crypto.randomUUID(),product_id:'',quantity:'',notes:''}]
 render()
}
function updateRfqLine(id,field,value){
 if(!['product_id','quantity','notes'].includes(field))return
 const row=state.rfqLines.find(line=>line.id===id)
 if(row)row[field]=value
 if(field==='product_id'){
  const product=products.find(p=>p.id===value)
  const unit=document.querySelector(`[data-rfq-line="${CSS.escape(id)}"] input[readonly]`)
  if(unit)unit.value=product?unitName(product.unitCode):'—'
 }
}
function addRfqLine(){
 preserveRfqDraftFields()
 if(state.rfqLines.length>=100)return toast('حداکثر ۱۰۰ قلم مجاز است','error')
 state.rfqLines.push({id:crypto.randomUUID(),product_id:'',quantity:'',notes:''});render()
}
function removeRfqLine(id){preserveRfqDraftFields();state.rfqLines=state.rfqLines.filter(line=>line.id!==id);render()}
function rfqPage(){
 const d=state.rfqDraft||{};const structured=state.rfqMode==='structured'
 const vendorPicker=rfqVendorPicker(structured)
 const modePicker=`<div class="rfq-mode" role="group" aria-label="نوع درخواست"><button type="button" class="${!structured?'active':''}" onclick="app.setRfqMode('text')">استعلام متنی و چندفروشنده‌ای</button><button type="button" class="${structured?'active':''}" onclick="app.setRfqMode('structured')">استعلام دقیق با اقلام کاتالوگ</button></div>`
 const requestFields=structured?structuredRfqEditor():`<div class="form-grid"><label>کالا / مشخصات<input id="rfqProduct" list="rfqProductOptions" value="${esc(d.product||state.rfqPrefill)}" placeholder="نام کالا را انتخاب یا تایپ کنید" required><datalist id="rfqProductOptions">${products.map(p=>`<option value="${esc(p.name+' — '+p.spec)}"></option>`).join('')}</datalist></label><label>مقدار و واحد<input id="rfqQty" value="${esc(d.qty||'')}" placeholder="مثلاً ۴۲ تن" required></label></div>`
 const quotes=state.myQuotes||[]
 return `${pageShell('درخواست قیمت عمده','یک درخواست، چند قیمت، یک انتخاب.','درخواست را به فروشندگان انتخاب‌شده ارسال کنید و پیشنهادهای دریافتی را همین‌جا پیگیری کنید.')}<section class="content-section">${state.rfqSuccess?`<div class="panel success-panel"><h3>درخواست با موفقیت ثبت شد</h3><p>درخواست با موفقیت ثبت شده است. پیشنهادها پس از ثبت فروشندگان در همین صفحه ظاهر می‌شوند.</p></div>`:''}<div class="panel">${modePicker}${requestFields}<div class="form-grid"><label>شهر تحویل<input id="rfqCity" list="rfqCityOptions" value="${esc(d.city||'')}" placeholder="شهر را انتخاب یا تایپ کنید" required><datalist id="rfqCityOptions">${[...new Set(vendors.map(v=>v.city).filter(Boolean))].map(c=>`<option value="${esc(c)}"></option>`).join('')}</datalist></label><label>زمان موردنیاز<select id="rfqTime"><option ${d.time==='فوری'?'selected':''}>فوری</option><option ${d.time==='۱ تا ۳ روز'?'selected':''}>۱ تا ۳ روز</option><option ${d.time==='این هفته'?'selected':''}>این هفته</option></select></label></div><label>توضیحات پروژه<textarea id="rfqNote" placeholder="جزئیات مورد نیاز، استاندارد، برند یا شرایط پرداخت">${esc(d.note||'')}</textarea></label>${vendorPicker}<button class="primary-button" onclick="app.submitRfq()">ثبت و ارسال درخواست قیمت ${icon('arrow')}</button><p class="form-hint">درخواست شما برای بررسی ثبت می‌شود؛ اگر ثبت انجام نشد، پیام خطا نمایش داده می‌شود.</p></div><div class="panel"><div class="panel-head"><h3>درخواست‌های قبلی من</h3><button class="secondary-button" onclick="app.refreshOperationalData()">به‌روزرسانی</button></div>${state.dataLoading?'<p>در حال دریافت درخواست‌ها…</p>':quotes.length?quotes.map(q=>{const qOffers=(state.myOffers||[]).filter(o=>o.quote_id===q.id);return `<article class="request-record"><div><b>${esc(requestLabel(q))}</b><span class="status-pill">${statusFa(q.status)}</span></div><p>${esc(q.notes||'بدون توضیحات')}</p>${q.request_mode==='structured'?requestedLinesHtml(q):''}<small>تاریخ ثبت: ${esc(q.requested_at?new Date(q.requested_at).toLocaleString('fa-IR'):'—')}</small>${q.status==='draft'?`<button onclick="app.editDraft('${jsValue(q.id)}')">ویرایش توضیحات پیش‌نویس</button>`:''}${qOffers.length?`<div class="offer-list"><h4>پیشنهادهای دریافتی</h4>${qOffers.map(o=>`<div class="offer-card"><div><b>${esc(o.vendorName||'فروشنده')}</b><p>${orderAmount(o)} · ${money(o.delivery_days||0)} روز تحویل</p><small>${esc(o.notes||'')}</small>${offeredLinesHtml(o)}</div>${o.status==='accepted'?'<span class="status-pill">پذیرفته شد</span>':o.status==='submitted'&&['submitted','priced'].includes(q.status)&&o.ls_quote_offer_items?.length?`<label><input type="checkbox" data-purchase-offer data-vendor="${esc(o.vendor_id)}" name="${jsValue(q.id)}" value="${jsValue(o.id)}"> افزودن به خرید ترکیبی</label><button class="secondary-button" onclick="app.checkout(this)">ثبت پیشنهادهای علامت‌خورده</button><button class="primary-button" onclick="app.acceptOffer('${jsValue(o.id)}')">انتخاب پیشنهاد</button>`:'<small>قابل انتخاب نیست</small>'}</div>`).join('')}</div>`:'<p class="muted">هنوز پیشنهادی ثبت نشده است.</p>'}</article>`}).join(''):'<div class="empty-state"><h3>هنوز درخواستی ثبت نکرده‌اید</h3><p>پس از ثبت درخواست، سوابق آن اینجا نمایش داده می‌شوند.</p></div>'}</div>${paginationHtml('quotes')}</div></section>`
}
function ordersPage(){
 const rows=state.realOrders||[]
 const journeyHtml=state.dataLoading?'':orderJourneyBlock(rows,{statusFa,orderLabel,orderAmount,unitName,role:state.role,loggedIn:!!state.user})
 const errorHtml=state.operationalError?`<div class="sy-notice sy-notice-error" role="alert">${esc(state.operationalError)}</div>`:''
 let rowsHtml=''
 if(state.dataLoading) rowsHtml='<div class="panel">در حال دریافت سفارش‌ها از سامانه…</div>'
 else if(!rows.length) rowsHtml='<div class="panel empty-state"><h3>سفارشی ثبت نشده است</h3><p>پس از پذیرش پیشنهاد و ثبت سفارش، وضعیت آن اینجا نمایش داده می‌شود.</p><button class="primary-button" onclick="app.go(\'rfq\')">ثبت درخواست قیمت</button></div>'
 else rowsHtml=rows.map((o,idx)=>{
  const status=o.status||'pending'
  const items=(o.ls_order_items||[]).map(i=>{const prod=Array.isArray(i.ls_products)?i.ls_products[0]:i.ls_products;return `${prod?.name||'محصول'} · ${i.quantity||'—'} ${unitName(i.unit)}`}).map(esc).join('، ')
  const ven=Array.isArray(o.ls_vendors)?o.ls_vendors[0]:o.ls_vendors
  const quote=Array.isArray(o.ls_quotes)?o.ls_quotes[0]:o.ls_quotes
  const stepsHtml=pipelineHtml(o,state.role)
  const repeat=reorderDraft(o,products)
  const structuredReorder=repeat.structured&&vendors.some(vendor=>vendor.id===o.vendor_id&&vendor.verified)
  const canCancel=isAdminRole(state.role)&&['pending','confirmed','quality_check'].includes(status)
  const nextStatuses=canCancel?[['cancelled','لغو سفارش پس از بررسی مالی']]:[]
  const updateHtml=nextStatuses.length?`<div class="order-status-update"><label>وضعیت بعدی<select id="order-status-${jsValue(o.id)}">${nextStatuses.map(([value,label])=>`<option value="${value}">${label}</option>`).join('')}</select></label><button class="secondary-button" onclick="app.updateOrderStatus('${jsValue(o.id)}')">ثبت وضعیت</button></div>`:''
  const deliveryHtml=state.role==='customer'&&o.customer_id===state.user?.id&&status==='shipped'?`<button class="primary-button" onclick="app.confirmDelivery('${jsValue(o.id)}')">محصول را دریافت کردم</button>`:status==='shipped'?`<p class="form-hint">تحویل نهایی پس از تأیید دریافت توسط خریدار ثبت می‌شود.</p>`:''
  return `<article class="order-card" style="--ab-i:${Math.min(idx,8)}"><div class="order-top"><div><span class="order-id">${esc(orderLabel(o))}</span><h3>${esc(items||quote?.notes?.split('\n')[0]||'سفارش فولادی')}</h3><p>فروشنده: ${esc(ven?.name||'—')} · ${esc(o.delivery_city||'شهر ثبت نشده')}</p></div><span class="order-status" data-status="${esc(status)}">${statusFa(status)}</span></div><div class="steps">${stepsHtml}</div><div class="order-bottom"><span>${icon('clock')} ${o.eta?new Date(o.eta).toLocaleDateString('fa-IR'):'زمان تحویل ثبت نشده'} · مبلغ سفارش: ${orderAmount(o)}</span><button class="link-button" onclick="app.showOrderDetail('${jsValue(o.id)}')">جزئیات سفارش ${icon('arrow')}</button><button class="secondary-button" onclick="app.reorder('${jsValue(o.id)}')">خرید مجدد</button>${structuredReorder?`<button class="link-button" onclick="app.reorderStructured('${jsValue(o.id)}')">خرید مجدد دقیق</button>`:''}</div>${updateHtml}${deliveryHtml}</article>`
 }).join('')
 let detailHtml=''
 if(state.orderDetail){
  const o=state.orderDetail,assignedBranch=state.branches.find(b=>b.id===o.branch_id)
  const branchControl=state.role==='customer'&&o.status==='pending'&&state.branches.length?`<div class="order-status-update"><label>شعبهٔ این سفارش<select id="order-branch-${jsValue(o.id)}"><option value="">بدون شعبه</option>${state.branches.map(b=>{const company=Array.isArray(b.ls_companies)?b.ls_companies[0]:b.ls_companies;return `<option value="${jsValue(b.id)}" ${o.branch_id===b.id?'selected':''}>${esc(b.name)} · ${esc(company?.name||'شرکت ثبت‌شده')}</option>`}).join('')}</select></label><button class="secondary-button" onclick="app.assignOrderBranch('${jsValue(o.id)}')">ذخیره شعبه</button></div>`:assignedBranch?`<p>شعبه: ${esc(assignedBranch.name)}</p>`:''
  detailHtml=`<div class="modal-backdrop" onclick="if(event.target===this)app.closeOrderDetail()"><div class="cart-modal ab-detail-modal"><button class="modal-close" onclick="app.closeOrderDetail()">${icon('close')}</button><h2>جزئیات سفارش</h2><p>شماره: ${esc(orderLabel(o))}</p><p>وضعیت: ${statusFa(o.status)}</p><p>مبلغ سفارش: ${orderAmount(o)}</p><p>مبلغ سفارش به معنی وجه وصول‌شده نیست. پرداخت، استرداد و تسویه در بخش مالی و با توجه به مجوز حساب ثبت می‌شوند.</p><p>شهر تحویل: ${esc(o.delivery_city||'—')}</p>${branchControl}<button class="secondary-button" onclick="app.shipDetails('${jsValue(o.id)}')">مشخصات حمل و گیرنده</button><p>شرح درخواست: ${esc((Array.isArray(o.ls_quotes)?o.ls_quotes[0]:o.ls_quotes)?.notes||'—')}</p><p>تاریخ ثبت: ${esc(o.created_at?new Date(o.created_at).toLocaleString('fa-IR'):'—')}</p><h3>تاریخچه وضعیت</h3>${(o.ls_order_status_history||[]).sort((a,b)=>new Date(a.created_at)-new Date(b.created_at)).map(h=>`<div class="request-record"><b>${statusFa(h.status)}</b><small>${esc(new Date(h.created_at).toLocaleString('fa-IR'))}</small><p>عامل: ${esc(profileName(h.created_by))}</p><p>${esc(h.note||'')}</p></div>`).join('')||'<p>هنوز رویداد وضعیت ثبت نشده است.</p>'}</div></div>`
 }
 return `${pageShell('پیگیری سفارش','سفارش‌های شما','سفارش‌های ثبت‌شده و مرتبط با حساب خود را اینجا پیگیری کنید.',`<button class="secondary-button" onclick="app.refreshOperationalData()">به‌روزرسانی سفارش‌ها</button>`)}<section class="content-section">${errorHtml}${journeyHtml}<div class="orders-list">${rowsHtml}</div>${paginationHtml('orders')}</section>${detailHtml}`
}
function servicesPage(){const tools=[['box','برآورد پروژه','برآورد ساختمان با مدل سه‌بعدی، تخمین مصالح، تناژ و هزینهٔ واقعی فولاد.'],['scale','محاسبه وزن','وزن کل شاخه‌ها، مقدار و تن را سریع محاسبه کنید.'],['box','تبدیل واحد','تبدیل تن، کیلوگرم و تعداد شاخه برای استعلام.'],['chart','مقایسه محصول','دو یا چند محصول را از نظر قیمت و مشخصات کنار هم ببینید.'],['spark','دستیار خرید','سؤال خود را درباره محصول یا فرآیند خرید مطرح کنید.'],['truck','بررسی تحویل','شهر فروشنده، زمان تحویل و وضعیت سفارش را یکجا ببینید.'],['shield','کنترل کیفیت','چک‌لیست کنترل کیفیت برای سفارش‌های پروژه‌ای.']];return `${pageShell('ابزارها و عملیات','مرکز خدمات','ابزارهایی برای خرید دقیق‌تر و عملیات منظم‌تر.') }<section class="content-section"><div class="service-grid">${tools.map(t=>`<button class="service-card" onclick="app.tool('${t[1]}')"><span>${icon(t[0])}</span><h3>${t[1]}</h3><p>${t[2]}</p><b>باز کردن ابزار ${icon('arrow')}</b></button>`).join('')}</div></section><section class="content-section">${sceneBand({scene:construction,eyebrow:'از برآورد تا خرید',title:'نقشه و ابعاد را وارد کنید؛ فهرست مقاطع را بگیرید',text:'ابزار «برآورد پروژه» زیربنا، طبقات و نوع سازه را به برآورد تناژ و هزینهٔ اقلام فولادی تبدیل می‌کند و استعلام را به مسیر خرید وصل می‌کند.',actions:'<a class="btn-light" href="#/calc3d" data-go="calc3d">باز کردن برآورد پروژه</a>',split:'top'})}</section>`}

function estimatePage(){return `${pageShell('درخواست پروژه','آماده‌سازی استعلام پروژه','نوع پروژه و مقیاس آن را ثبت کنید تا یک چک‌لیست اقلام برای استعلام بسازید؛ این ابزار جایگزین برآورد نهایی طراح نیست.') }<section class="content-section"><div class="estimate-layout"><div class="form-card"><label>نوع پروژه<select id="estType"><option>ساختمان مسکونی</option><option>سوله صنعتی</option><option>اسکلت فلزی</option><option>پروژه زیرساختی</option></select></label><label>زیربنا / مساحت (متر مربع)<input id="estArea" type="number" min="1" step="0.01" placeholder="مثلاً ۲۵۰۰"></label><label>طبقات<input id="estFloors" type="number" min="1" step="1" placeholder="مثلاً ۵"></label><label>سطح سازه<select id="estLevel"><option>استاندارد</option><option>سنگین</option><option>سبک</option></select></label><button class="primary-button full" onclick="app.runEstimate()">ساخت چک‌لیست استعلام ${icon('spark')}</button></div><div class="estimate-result">${state.estimate?`<span class="eyebrow">چک‌لیست استعلام</span><h2>اقلام پیشنهادی برای بررسی</h2><div class="estimate-total"><span>مشخصات ثبت‌شده پروژه</span><b>${money(state.estimate.area)} متر · ${money(state.estimate.floors)} طبقه</b></div>${state.estimate.items.map(x=>`<div class="estimate-item"><span>${x.name}</span><b>${x.qty}</b></div>`).join('')}<p class="form-hint">مقدار، گرید، استاندارد و وزن نهایی باید توسط طراح یا متخصص مشخص و سپس از فروشنده استعلام شود.</p><button class="secondary-button full" onclick="app.go('rfq')">ثبت درخواست قیمت</button>`:`<div class="empty-state"><span>${icon('scale')}</span><h3>هنوز چک‌لیستی ساخته نشده است</h3><p>نوع و مقیاس پروژه را وارد کنید تا اقلام موردنیاز برای استعلام فهرست شود.</p></div>`}</div></div></section>`}

function authPage(mode){const signup=mode==='signup';return `<div class="auth-screen"><div class="auth-side"><div class="auth-scene" style="background-image:url('${network}')" aria-hidden="true"></div><div class="auth-side-inner">${logo()}<span class="eyebrow">متالینو · بازار آهن</span><h1>${signup?'یک حساب بسازید؛ بازار را یکپارچه ببینید.':'به مرکز خرید و عملیات فولاد وارد شوید.'}</h1><p>${signup?'برای خرید، فروشندگی یا مدیریت عملیات حساب خود را ایجاد کنید.':'قیمت، موجودی، استعلام و سفارش‌های خود را از یک محیط کنترل کنید.'}</p><div class="auth-benefits"><span>${icon('check')} بازار و قیمت</span><span>${icon('check')} استعلام و سفارش</span><span>${icon('check')} ابزارهای عملیاتی</span></div></div></div><div class="auth-card-wrap">${mobileBrand()}<div class="auth-card"><div class="auth-card-top"><div><span class="eyebrow">${signup?'ساخت حساب جدید':'خوش آمدید'}</span><h2>${signup?'ثبت‌نام':'ورود'}</h2><p>${signup?'اطلاعات خود را وارد کنید و نقش کاربری را انتخاب کنید.':'با ایمیل و رمز عبور وارد حساب خود شوید.'}</p></div><button class="icon-button" onclick="app.go('home')">${icon('close')}</button></div><div class="auth-tabs"><button class="${!signup?'active':''}" onclick="app.go('login')">ورود</button><button class="${signup?'active':''}" onclick="app.go('signup')">ثبت‌نام</button></div>${signup?`<label>نام و نام خانوادگی<input id="authName" autocomplete="name" placeholder="مثلاً آرمان زین‌پور"></label><div class="role-select"><button class="${state.authRole==='customer'?'active':''}" onclick="app.setAuthRole('customer')"><span>${icon('user')}</span><b>مشتری</b><small>خرید و مدیریت سفارش</small></button><button class="${state.authRole==='vendor_owner'?'active':''}" onclick="app.setAuthRole('vendor_owner')"><span>${icon('factory')}</span><b>فروشنده</b><small>فروش و مدیریت موجودی</small></button></div>`:''}<label>ایمیل<input id="authEmail" type="email" autocomplete="email" placeholder="name@company.com" value="${esc(state.authEmail||'')}"></label><label>رمز عبور<input id="authPassword" type="password" autocomplete="${signup?'new-password':'current-password'}" placeholder="حداقل ۶ کاراکتر"></label>${!signup?`<p class="auth-switch"><button onclick="app.requestPasswordReset()">رمز عبور را فراموش کرده‌اید؟</button></p>`:''}${state.authNotice?`<div class="auth-note">${esc(state.authNotice)}</div>`:''}${state.authMessage?`<div class="auth-error">${esc(state.authMessage)}</div>`:''}<button class="primary-button full auth-submit" onclick="app.${signup?'signUp':'signIn'}()" ${state.authLoading?'disabled':''}>${state.authLoading?'در حال پردازش…':signup?'ساخت حساب':'ورود به حساب'} ${icon('arrow')}</button><p class="auth-switch">${signup?'حساب دارید؟':'حساب ندارید؟'} <button onclick="app.go('${signup?'login':'signup'}')">${signup?'وارد شوید':'ثبت‌نام کنید'}</button></p><div class="auth-note">${isSupabaseConfigured?'ورود به حساب آنلاین فعال است.':'ورود به حساب موقتاً در دسترس نیست؛ لطفاً بعداً تلاش کنید.'}</div></div></div></div>`}

function resetPasswordPage(){
 const ready=Boolean(state.user&&supabase)
 return `<div class="auth-screen"><div class="auth-side"><div class="auth-scene" style="background-image:url('${network}')" aria-hidden="true"></div><div class="auth-side-inner">${logo()}<span class="eyebrow">امنیت حساب</span><h1>رمز عبور تازه، دسترسی دوباره.</h1><p>رمز جدید را فقط پس از باز کردن لینک بازیابی ارسال‌شده به ایمیل حساب تنظیم کنید.</p><div class="auth-benefits"><span>${icon('shield')} رمز قوی و یکتا</span><span>${icon('check')} بدون نمایش رمز در گفتگو</span><span>${icon('user')} فقط برای صاحب ایمیل</span></div></div></div><div class="auth-card-wrap">${mobileBrand()}<div class="auth-card"><div class="auth-card-top"><div><span class="eyebrow">بازیابی حساب</span><h2>تعیین رمز جدید</h2><p>${ready?'رمز تازه‌ای برای حساب خود انتخاب کنید.':'برای تنظیم رمز، لینک بازیابی ارسال‌شده به ایمیل را باز کنید.'}</p></div><button class="icon-button" onclick="app.go('home')">${icon('close')}</button></div>${ready?`<label>رمز جدید<input id="resetPassword" type="password" autocomplete="new-password" placeholder="حداقل ۸ کاراکتر"></label><label>تکرار رمز جدید<input id="resetPasswordConfirm" type="password" autocomplete="new-password" placeholder="همان رمز را دوباره وارد کنید"></label>`:''}${state.authNotice?`<div class="auth-note">${esc(state.authNotice)}</div>`:''}${state.authMessage?`<div class="auth-error">${esc(state.authMessage)}</div>`:''}${ready?`<button class="primary-button full auth-submit" onclick="app.updatePassword()" ${state.authLoading?'disabled':''}>${state.authLoading?'در حال ذخیره…':'ذخیره رمز جدید'} ${icon('arrow')}</button>`:`<button class="secondary-button full" onclick="app.go('login')">بازگشت به ورود</button>`}<p class="auth-switch"><button onclick="app.go('login')">بازگشت به صفحهٔ ورود</button></p><div class="auth-note">رمز جدید فقط در سامانهٔ احراز هویت ذخیره می‌شود و در این صفحه یا گفتگو نمایش داده نمی‌شود.</div></div></div></div>`
}
function vendorOnboardingPage(){
 const a=state.pendingVendorApplication||{};
 const approved=a.status==='active' || state.role==='vendor_owner' || state.role==='vendor_staff';
 return `${pageShell('درخواست فروشندگی','وضعیت عضویت فروشندگی','درخواست شما در سامانه پیگیری می‌شود. تا زمان تأیید مدیر، امکانات فروشندگی و انتشار کالا فعال نمی‌شوند.',`<button class="secondary-button" onclick="app.refreshVendorApplication()">بررسی دوباره وضعیت</button><button class="secondary-button" onclick="app.signOut()">خروج از حساب</button>`)}<section class="content-section"><div class="panel"><h3>${approved?'فروشگاه شما تأیید شده است':'در انتظار بررسی مدیر سامانه'}</h3><p>${approved?'دسترسی فروشندگی فعال شده است. وارد مرکز عملیات فروشنده شوید.':'حساب کاربری ساخته شده و درخواست فروشندگی ثبت شده است. پس از تأیید مدیر، پنل فروشنده و مدیریت کالا فعال می‌شود.'}</p><div class="request-record"><b>${esc(a.name||'نام فروشگاه')}</b><p>شهر: ${esc(a.city||'ثبت نشده')}</p><p>وضعیت: ${statusFa(a.status)}</p></div>${approved?'<button class="primary-button" onclick="app.go(\'vendor\')">ورود به پنل فروشنده</button>':'<button class="primary-button" onclick="app.go(\'settings\')">تکمیل اطلاعات حساب</button>'}</div></section>`
}
async function refreshVendorApplication(){
 if(!supabase||!state.user){toast('ابتدا وارد حساب شوید');return}
 const {data,error}=await supabase.rpc('ls_my_vendor_application');
 if(error){toast(`بررسی وضعیت ناموفق بود: ${errorText(error)}`);return}
 state.pendingVendorApplication=Array.isArray(data)?data[0]||null:data||null;
 await loadSession();
 if(state.role?.startsWith('vendor')){go('vendor');toast('فروشگاه تأیید شده؛ پنل فروشنده فعال شد.')}else{go('vendorOnboarding');toast('وضعیت درخواست به‌روزرسانی شد.')}
}

function vendorPage(){
 const reqs=state.vendorQuotes||[]
 const mine=state.myVendorIds||[]
 const demoVendor=mine.some(id=>isDemoVendor({id}))
 const relatedOrders=(state.realOrders||[]).filter(order=>mine.includes(order.vendor_id))
 const orderRows=relatedOrders.slice(0,5).map(order=>`<article class="request-record"><div><b>${esc(orderLabel(order))}</b><span class="status-pill">${statusFa(order.status)}</span></div><p>${esc(order.delivery_city||'شهر ثبت نشده')} · ${orderAmount(order)}</p><small>ثبت: ${esc(order.created_at?new Date(order.created_at).toLocaleString('fa-IR'):'—')}</small><button class="link-button" onclick="app.showOrderDetail('${jsValue(order.id)}')">جزئیات سفارش</button></article>`).join('')
 return `${pageShell('پنل فروشنده','مرکز عملیات فروشندگی','درخواست‌های تخصیص‌یافته، پیشنهاد قیمت، سفارش‌ها و کالاهای فروشگاه را مدیریت کنید.',`<button class="secondary-button" onclick="app.refreshOperationalData()">به‌روزرسانی اطلاعات</button><button class="primary-button" onclick="app.go('inventory')">مدیریت کالاها</button>`)}${demoVendor?'<div class="content-section"><div class="demo-warning" role="note"><b>فروشندهٔ نمایشی</b><span>این فروشگاه و محصولاتش نمایشی‌اند؛ قیمت، موجودی و اطلاعات تماس واقعی نیست.</span></div></div>':''}<section class="content-section"><div class="kpi-grid"><div class="kpi-card"><span>درخواست‌های تخصیص‌یافته</span><b>${money(state.totals.vendorQuotes)}</b><em>اطلاعات ثبت‌شده</em></div><div class="kpi-card"><span>سفارش‌های مرتبط</span><b>${money(state.totals.orders)}</b><em>اطلاعات ثبت‌شده</em></div><div class="kpi-card"><span>فروشگاه‌های متصل به حساب</span><b>${money(mine.length)}</b><em>اطلاعات ثبت‌شده</em></div></div>${mine.length?`<div class="panel"><h3>درخواست‌های قیمت دریافتی</h3>${reqs.length?reqs.map(q=>`<article class="request-record"><div><b>${esc(requestLabel(q))}</b><span class="status-pill">${statusFa(q.status)}</span></div><p>${esc(q.notes||'بدون توضیحات')}</p><small>ثبت: ${esc(q.requested_at?new Date(q.requested_at).toLocaleString('fa-IR'):'—')}</small>${q.eligibleStores.map(v=>offerForm(q,v)).join('')}</article>`).join(''):'<div class="empty-state"><h3>درخواست تخصیص‌یافته‌ای وجود ندارد</h3><p>درخواست‌های مشتری پس از تخصیص به این فروشگاه، اینجا نمایش داده می‌شوند.</p></div>'}${paginationHtml('vendorQuotes')}</div>`:`<div class="panel"><h3>فروشگاه هنوز به حساب شما متصل نشده است</h3><p>ثبت‌نام با نقش فروشنده به‌تنهایی فروشگاه تأییدشده ایجاد نمی‌کند. مدیر باید فروشگاه را تأیید و حساب شما را به آن متصل کند.</p><button class="secondary-button" onclick="app.go('settings')">مشاهده اطلاعات حساب</button></div>`}<div class="panel"><div class="panel-head"><h3>سفارش‌های فروشگاه</h3><button class="secondary-button" onclick="app.go('orders')">مشاهده همه</button></div><p>سفارش‌های فروشگاه‌های متصل به این حساب را اینجا ببینید؛ تغییر وضعیت از مرکز عملیات انجام می‌شود.</p><div data-vendor-orders>${state.dataLoading?'<p>در حال دریافت سفارش‌ها…</p>':orderRows||'<div class="empty-state">سفارشی برای فروشگاه‌های متصل ثبت نشده است.</div>'}</div>${paginationHtml('orders')}</div></section>`
}
import {openReview} from './productReview.js';
function reviewQueue(){return openReview({db:supabase,admin:isAdminRole(state.role),ids:state.myVendorIds,esc,toast,refresh:async()=>{await loadCatalog();render()}})}
function invPriceSeries(p){return (p.priceRows||[]).map(r=>Number(r.price)).filter(v=>Number.isFinite(v)&&v>0)}
function invPriceTrend(p){
 const rows=invPriceSeries(p)
 if(rows.length<2)return null
 const oldest=rows[rows.length-1]
 if(!(oldest>0))return null
 return Math.round(((rows[0]-oldest)/oldest)*1000)/10
}
function inventoryCardHtml(p,maxStock){
 const canEdit=isAdminRole(state.role)
 const trend=invPriceTrend(p)
 const series=invPriceSeries(p).reverse()
 const pct=maxStock>0&&p.stockKnown&&p.stockQty>0?Math.max(6,Math.min(100,Math.round((p.stockQty/maxStock)*100))):0
 return `<article class="inv-card" data-admin-row>
  <div class="inv-media">${img(p.image,p.kind,p.name)}<span class="st-badge ${statusTone(p.status)}">${statusFa(p.status)}</span></div>
  <div class="inv-body">
   <div class="inv-title"><b>${esc(p.name)}</b><small>${esc(p.spec)}</small></div>
   <div class="inv-chips"><span>${esc(p.cat)}</span>${p.brand?`<span>${esc(p.brand)}</span>`:''}<span>${icon('pin')}${esc(p.city)}</span></div>
   <div class="inv-price"><div class="inv-price-num"><strong>${p.price>0?money(p.price):'قیمت ثبت نشده'}</strong>${p.price>0?`<small>${esc(p.unit)}</small>`:''}</div>${series.length>1?sparkline({values:series,color:trend!==null&&trend<0?chartPalette.coral:chartPalette.primary}):''}</div>
   ${trend===null?'':`<p class="inv-trend ${trend>=0?'is-up':'is-down'}">${icon('chart')}<b>${trend>=0?'↑':'↓'} ${chartDigits(Math.abs(trend))}٪</b><span>${chartDigits(series.length)} قیمت ثبت‌شده</span></p>`}
   <div class="inv-stock"><div><span>موجودی آزاد</span><b>${esc(p.stock)}</b></div><div class="inv-meter"><i style="width:${pct}%"></i></div></div>
   <div class="inv-actions">
    <button class="inv-go" onclick="app.openProduct('${jsValue(p.id)}')">مشاهدهٔ کالا</button>
    <span class="inv-icons">
     <button class="inv-ico" title="قیمت جدید" aria-label="ثبت قیمت جدید برای ${esc(p.name)}" onclick="app.productValue('${jsValue(p.id)}','price',this)">${icon('tag')}</button>
     <button class="inv-ico" title="اصلاح موجودی آزاد" aria-label="اصلاح موجودی آزاد ${esc(p.name)}" onclick="app.productValue('${jsValue(p.id)}','stock',this)">${icon('box')}</button>
     <button class="inv-ico" title="گردش موجودی" aria-label="گردش موجودی ${esc(p.name)}" onclick="app.productValue('${jsValue(p.id)}','history',this)">${icon('clock')}</button>
     ${canEdit?`<button class="inv-ico" title="ویرایش کالا" aria-label="ویرایش ${esc(p.name)}" onclick="app.editProduct('${jsValue(p.id)}')">${icon('edit')}</button><button class="inv-ico is-danger" title="بایگانی کالا" aria-label="بایگانی ${esc(p.name)}" onclick="app.archiveProduct('${jsValue(p.id)}')">${icon('archive')}</button>`:''}
    </span>
   </div>
   ${canEdit?'':'<p class="inv-note">ویرایش کالای منتشرشده با مدیر است</p>'}
  </div>
 </article>`
}
function inventoryInsightsHtml(list){
 const byCat=new Map()
 list.forEach(p=>{const k=p.cat||'سایر';byCat.set(k,(byCat.get(k)||0)+1)})
 const cats=[...byCat.entries()].sort((a,b)=>b[1]-a[1]).slice(0,6)
 const byVendor=new Map()
 list.forEach(p=>{const k=p.seller||'فروشنده ثبت نشده';byVendor.set(k,(byVendor.get(k)||0)+1)})
 const sellers=[...byVendor.entries()].sort((a,b)=>b[1]-a[1]).slice(0,5).map(([label,value],i)=>({label,value,color:[chartPalette.primary,chartPalette.teal,chartPalette.accent,chartPalette.slate,chartPalette.amber][i%5]}))
 const catGroups=cats.map(([label])=>({label,values:[{key:'n',y:list.filter(p=>(p.cat||'سایر')===label).length}]}))
 return `<div class="ch-grid-2">${chartCard({title:'تعداد کالا به تفکیک دسته',hint:'بر پایهٔ کالاهای همین فهرست',badge:`${chartDigits(cats.length)} دسته`,body:barChart({groups:catGroups,series:[{key:'n',label:'کالا',color:chartPalette.primary}],height:200,format:'count'})})}${chartCard({title:'سهم فروشندگان از کالاهای فهرست',hint:'هر فروشگاهی که کالا در این صفحه دارد',body:sellers.length?compareBars({rows:sellers,format:'count'}):''})}</div>`
}
function inventoryStatsHtml(list){
 const priced=list.filter(p=>p.price>0).length
 const inStock=list.filter(p=>p.stockKnown&&p.stockQty>0).length
 const withTrend=list.filter(p=>invPriceTrend(p)!==null)
 const down=withTrend.filter(p=>invPriceTrend(p)<0).length
 return `<div class="stat-grid"><article class="stat-card"><div class="stat-top"><span class="stat-label">کالاهای این فهرست</span><span class="stat-icon">${icon('box')}</span></div><b class="stat-value">${money(list.length)}</b><span class="stat-hint">${chartDigits(new Set(list.map(p=>p.cat)).size)} دستهٔ متفاوت</span></article><article class="stat-card"><div class="stat-top"><span class="stat-label">دارای موجودی آزاد</span><span class="stat-icon">${icon('check')}</span></div><b class="stat-value">${money(inStock)}</b><span class="stat-hint"><b>${money(list.length-inStock)}</b> کالا بدون موجودی ثبت‌شده</span></article><article class="stat-card"><div class="stat-top"><span class="stat-label">قیمت‌گذاری‌شده</span><span class="stat-icon">${icon('tag')}</span></div><b class="stat-value">${money(priced)}</b><span class="stat-hint">${money(list.length-priced)} کالا بدون قیمت</span></article><article class="stat-card"><div class="stat-top"><span class="stat-label">کالاهای رونددار</span><span class="stat-icon">${icon('chart')}</span></div><b class="stat-value">${money(withTrend.length)}</b><span class="stat-hint"><b>${money(down)}</b> روند نزولی قیمت</span></article></div>`
}
function inventoryPage(){
 const own=products.filter(p=>isAdminRole(state.role)||(p.vendorId&&state.myVendorIds.includes(p.vendorId)));const inventoryVendors=isAdminRole(state.role)?vendors.filter(v=>v.id):vendors.filter(v=>state.myVendorIds.includes(v.id));const editing=products.find(p=>p.id===state.editProductId);const formVendor=editing?.vendorId||inventoryVendors[0]?.id||'';const maxStock=own.reduce((m,p)=>Math.max(m,p.stockKnown&&Number.isFinite(Number(p.stockQty))?Number(p.stockQty):0),0);
 return `${pageShell('مدیریت کالا','محصولات فروشگاه','ثبت، ویرایش و بایگانی کالاهای متعلق به فروشگاه‌های مجاز.',`<button class="primary-button" onclick="app.toggleProductForm()">${state.showProductForm?'بستن فرم':'افزودن محصول'}</button>`)}<section class="content-section"><div class="panel"><button onclick="app.reviewQueue()">صف پیش‌نویس‌ها و نتیجهٔ بررسی</button><div id="productReview"></div></div>${state.showProductForm?`<div class="panel"><h3>${editing?'ویرایش محصول':'ثبت محصول جدید'}</h3><div class="form-grid"><label>نام محصول<input id="newProductName" value="${esc(editing?.name||'')}" placeholder="میلگرد آجدار A3"></label><label>مشخصات فنی<input id="newProductSpec" value="${esc(editing?.spec||'')}" placeholder="قطر، استاندارد و طول"></label><label>واحد فروش<select id="newProductUnit" ${editing?'disabled':''}>${editing?`<option selected>${esc(unitName(editing.unit))}</option>`:''}<option value="kg" ${editing?.unit==='kg'?'selected':''}>کیلوگرم</option><option value="ton" ${editing?.unit==='ton'?'selected':''}>تن</option><option value="piece" ${editing?.unit==='piece'?'selected':''}>شاخه</option></select></label><label>قیمت هر واحد فروش (ریال؛ مثلاً ریال/کیلوگرم)<input id="newProductPrice" ${editing?'disabled':''} type="number" min="1" step="1" value="${editing?.price||''}" placeholder="قیمت هر کیلو، تن یا شاخه"></label><label>مقدار موجودی (بر اساس واحد فروش)<input id="newProductStock" ${editing?'disabled':''} type="number" min="0" step="0.001" value="${editing?Number(String(editing.stock).replace(/[^0-9.]/g,''))||0:''}" placeholder="مثلاً ۱۰"></label><label>فروشگاه<select id="newProductVendor" ${editing?'disabled':''}>${inventoryVendors.map(v=>`<option value="${jsValue(v.id)}" ${(editing?.vendorId||formVendor)===v.id?'selected':''}>${esc(v.name)}</option>`).join('')}</select></label></div><div class="quick-actions"><button class="primary-button" onclick="app.createProduct()">${editing?'ذخیره تغییرات':'ذخیره محصول در سامانه'}</button><button class="secondary-button" onclick="app.cancelProductEdit()">انصراف</button></div></div>`:''}${inventoryStatsHtml(own)}<div class="dsk-toolbar"><label class="dsk-searchbox">${icon('search')}<input type="search" data-admin-search="inventoryCards" placeholder="جست‌وجوی نام، دسته، برند یا شهر…" aria-label="جست‌وجوی کالاها"></label><span class="dsk-toolbar-count" data-admin-count="inventoryCards">${money(own.length)} کالا در این فهرست</span></div>${own.length?`<div class="inv-grid" id="inventoryCards">${own.map(p=>inventoryCardHtml(p,maxStock)).join('')}<div class="empty-state" data-admin-empty hidden><p>کالایی با این عبارت پیدا نشد.</p></div></div>${inventoryInsightsHtml(own)}`:'<div class="empty-state"><p>کالایی برای فروشگاه متصل به حساب پیدا نشد.</p></div>'}</section>`
}
function adsPage(){const campaigns=state.campaignSession===state.user?.id?state.campaigns:[];const campaignStatusFa={draft:'پیش‌نویس',pending:'در انتظار بررسی',active:'فعال',paused:'متوقف',completed:'پایان‌یافته'};const placementFa={home_banner:'صفحهٔ اصلی',category_banner:'صفحهٔ دسته‌بندی',product_page:'صفحهٔ محصول',search_results:'نتایج جستجو'};return `${pageShell('رشد و تبلیغات','کمپین‌های فروشگاه','کمپین‌های ثبت‌شده فروشگاه نمایش داده می‌شوند. ایجاد یا تغییر وضعیت فقط برای فروشگاه‌های مجاز امکان‌پذیر است.',`${isAdminRole(state.role)||(state.campaignSession===state.user?.id&&state.campaignOwners.length)?'<button class="primary-button" onclick="app.createCampaign()">ایجاد کمپین</button>':''}<button class="secondary-button" onclick="app.refreshOperationalData()">به‌روزرسانی</button>`)}<section class="content-section"><div class="ad-grid">${campaigns.length?campaigns.map(c=>`<article class="ad-card"><span class="ad-state">${esc(campaignStatusFa[c.status]||'وضعیت نامشخص')}</span><h3>${esc(c.name)}</h3><p>جایگاه: ${esc(placementFa[c.placement]||'ثبت نشده')}</p><p>بودجه: ${money(c.budget||0)}</p>${campaignActions(c).map(([k,label])=>`<button onclick="app.manageCampaign('${jsValue(c.id)}','${k}')">${label}</button>`).join('')}</article>`).join(''):'<div class="panel empty-state"><h3>کمپینی ثبت نشده است</h3><p>برای فروشگاه متصل به حساب، کمپین تازه‌ای ثبت کنید.</p></div>'}</div>${paginationHtml('campaigns')}</section>`}
function orderAmount(o){
 const raw=String(o.total_amount??'');
 if(!/^\d+(\.\d+)?$/.test(raw))return 'مبلغ نامشخص';
 const localized=raw.replace(/\d/g,d=>'۰۱۲۳۴۵۶۷۸۹'[d]).replace('.','٫');
 const code=String(o.currency||'').trim().toUpperCase();
 const currency={IRR:'ریال',IRT:'تومان',USD:'دلار',EUR:'یورو'}[code]||'واحد پول ثبت‌شده';
 return `${localized} ${currency}`;
}
function statusTone(status){return ['delivered','confirmed','completed','active','approved'].includes(status)?'tone-ok':['cancelled','rejected','expired','suspended'].includes(status)?'tone-bad':['pending','submitted','priced','quality_check','loading','draft'].includes(status)?'tone-warn':'tone-info'}
function adminPage(){
 const orders=state.realOrders||[]
 const allVendors=state.adminVendors||[]
 const contacts=state.contactRequests||[]
 const openOrders=orders.filter(order=>!['delivered','cancelled'].includes(order.status)).length
 const verifiedVendors=allVendors.filter(vendor=>vendor.verified).length
 const pendingVendors=allVendors.filter(vendor=>!vendor.verified).slice(0,4)
 const newContacts=contacts.filter(contact=>contact.status==='new').slice(0,4)
 const monthFmt=new Intl.DateTimeFormat('fa-IR',{month:'long'})
 const now=new Date()
 const months=[]
 for(let i=5;i>=0;i--){
  const start=new Date(now.getFullYear(),now.getMonth()-i,1)
  months.push({key:`${start.getFullYear()}-${start.getMonth()}`,label:monthFmt.format(start),count:0})
 }
 const monthIndex=new Map(months.map(month=>[month.key,month]))
 orders.forEach(order=>{
  if(!order.created_at)return
  const date=new Date(order.created_at)
  const bucket=monthIndex.get(`${date.getFullYear()}-${date.getMonth()}`)
  if(bucket)bucket.count++
 })
 const orderValue=order=>{const raw=String(order.total_amount??'');return /^\d+(\.\d+)?$/.test(raw)?Number(raw):0}
 const monthOrders=month=>orders.filter(order=>{if(!order.created_at)return false;const date=new Date(order.created_at);return !Number.isNaN(date.getTime())&&`${date.getFullYear()}-${date.getMonth()}`===month.key})
 const trendHtml=orders.length?`${areaChart({series:[{label:'سفارش',color:chartPalette.primary,points:months.map(month=>({x:month.label,y:month.count}))}],format:value=>money(value)})}${months.some(month=>monthOrders(month).length)?`<div class="dash-chart-sub"><b>مبلغ سفارش‌های هر ماه (ریال)</b>${barChart({groups:months.map(month=>({label:month.label,values:[{key:'amount',y:monthOrders(month).reduce((sum,order)=>sum+orderValue(order),0)}]})),series:[{key:'amount',label:'مبلغ',color:chartPalette.teal}],height:190,format:value=>money(value)})}</div>`:''}<p class="ch-hint">برها بر پایهٔ ${money(orders.length)} سفارش بارگذاری‌شده در فهرست جاری است؛ ستون‌های بدون سفارش صفر نمایش داده می‌شوند.</p>`:`<div class="chart-empty"><b>سفارشی برای نمایش روند نیست</b><span>با ثبت سفارش، روند ماهانه همین‌جا ساخته می‌شود.</span></div>`
 const dist=Object.keys(STATUS_FA).map(key=>[key,orders.filter(order=>order.status===key).length]).filter(([,count])=>count>0).sort((a,b)=>b[1]-a[1])
 const DIST_COLORS=[chartPalette.primary,chartPalette.teal,chartPalette.accent,chartPalette.slate,chartPalette.amber,chartPalette.coral]
 const distHtml=orders.length?`${donutChart({slices:dist.map(([key,count],index)=>({label:STATUS_FA[key],value:count,color:DIST_COLORS[index%DIST_COLORS.length]})),centerValue:money(orders.length),centerLabel:'سفارش'})}<ul class="ch-legend ch-legend--col">${dist.map(([key,count],index)=>`<li class="ch-legend-item"><i style="background:${DIST_COLORS[index%DIST_COLORS.length]}"></i>${esc(STATUS_FA[key])}<b>${money(count)} مورد · ${chartDigits(Math.round(count/orders.length*100))}٪</b></li>`).join('')}</ul><p class="ch-hint">سهم وضعیت‌ها بر پایهٔ ${money(orders.length)} سفارش بارگذاری‌شده در این صفحه.</p>`:`<div class="chart-empty"><b>داده‌ای برای توزیع وضعیت نیست</b><span>پس از ثبت سفارش، ترکیب وضعیت‌ها اینجا نمایش داده می‌شود.</span></div>`
 const recentHtml=orders.length?`<div class="dash-table-wrap"><table class="dash-table"><thead><tr><th>سفارش</th><th>شهر تحویل</th><th>وضعیت</th><th>تاریخ</th><th>مبلغ</th><th></th></tr></thead><tbody>${orders.slice(0,6).map(order=>{const vendor=Array.isArray(order.ls_vendors)?order.ls_vendors[0]:order.ls_vendors;return `<tr><td><b>${esc(orderLabel(order))}</b><small>${esc(vendor?.name||'فروشنده ثبت نشده')}</small></td><td>${esc(order.delivery_city||'ثبت نشده')}</td><td><span class="st-badge ${statusTone(order.status)}">${statusFa(order.status)}</span></td><td>${esc(order.created_at?new Date(order.created_at).toLocaleDateString('fa-IR'):'—')}</td><td>${orderAmount(order)}</td><td><button class="link-button" onclick="app.showOrderDetail('${jsValue(order.id)}')">جزئیات</button></td></tr>`}).join('')}</tbody></table></div>`:`<div class="chart-empty"><b>سفارشی ثبت نشده است</b><span>اولین سفارش پس از پذیرش پیشنهاد فروشنده اینجا نمایش داده می‌شود.</span></div>`
 const quick=[['finance','مالی','پرداخت‌ها، استردادها و تسویه','chart'],['users','کاربران و فروشندگان','حساب‌ها و تأیید فروشگاه','users'],['contactRequests','درخواست‌های تماس','پیگیری درخواست‌های ورودی','clock'],['inventory','محصولات و کاتالوگ','ثبت و ویرایش کالا','box'],['reports','گزارش‌های عملیات','گزارش روزانه و تلفنی','chart'],['orders','عملیات سفارش','پیگیری وضعیت سفارش‌ها','truck']].filter(([view])=>routeAvailable(view,routeContext()))
 const vendorAlertHtml=pendingVendors.length?`<div class="alert-list">${pendingVendors.map(vendor=>`<div class="alert-item"><span class="alert-dot" aria-hidden="true"></span><span class="alert-text"><b>${esc(vendor.name)}</b><small>${esc(vendor.city||'شهر ثبت نشده')} · در انتظار تأیید</small></span><button class="primary-button" onclick="app.approveVendor('${jsValue(vendor.id)}')">تأیید</button></div>`).join('')}</div><a class="link-button" href="#/users" data-go="users" style="font-size:.78rem">مشاهدهٔ همهٔ فروشگاه‌ها</a>`:`<div class="chart-empty"><b>فروشگاه در انتظار تأییدی نیست</b><span>درخواست‌های تازهٔ فروشندگی همین‌جا ظاهر می‌شوند.</span></div>`
 const contactAlertHtml=newContacts.length?`<div class="alert-list">${newContacts.map(contact=>`<div class="alert-item"><span class="alert-dot" aria-hidden="true"></span><span class="alert-text"><b>${esc(contact.full_name||'درخواست تماس')}</b><small>${esc(contact.topic||'موضوع ثبت نشده')} · ${esc(contact.phone||'')}</small></span></div>`).join('')}</div><a class="link-button" href="#/contactRequests" data-go="contactRequests" style="font-size:.78rem">پیگیری درخواست‌های تماس</a>`:`<div class="chart-empty"><b>درخواست تماس تازه‌ای نیست</b><span>درخواست‌های جدید فرم تماس اینجا نمایش داده می‌شوند.</span></div>`
 return `${pageShell('مدیریت متالینو','داشبورد مدیریت','نمای کلی کاربران، فروشگاه‌ها، سفارش‌ها و درخواست‌های ورودی؛ همه بر پایهٔ دادهٔ واقعی سامانه.',`<button class="secondary-button" onclick="app.refreshOperationalData()">تازه‌سازی داده‌ها</button><button class="primary-button" onclick="app.go('finance')">ورود به پنل مالی</button>`)}<section class="content-section">${state.operationalError?`<div class="sy-notice sy-notice-error" role="alert">${esc(state.operationalError)}</div>`:''}<div class="stat-grid"><article class="stat-card"><div class="stat-top"><span class="stat-label">حساب‌های کاربری</span><span class="stat-icon">${icon('users')}</span></div><b class="stat-value">${money(state.totals.adminProfiles)}</b><span class="stat-hint">${money(state.adminProfiles?.length)} حساب در فهرست بارگذاری‌شده</span></article><article class="stat-card"><div class="stat-top"><span class="stat-label">فروشگاه‌های ثبت‌شده</span><span class="stat-icon">${icon('factory')}</span></div><b class="stat-value">${money(state.totals.adminVendors)}</b><span class="stat-hint"><b>${money(verifiedVendors)}</b> فروشگاه تأییدشده در این صفحه</span></article><article class="stat-card"><div class="stat-top"><span class="stat-label">سفارش‌های ثبت‌شده</span><span class="stat-icon">${icon('truck')}</span></div><b class="stat-value">${money(state.totals.orders)}</b><span class="stat-hint"><b>${money(openOrders)}</b> سفارش باز در فهرست جاری</span></article><article class="stat-card"><div class="stat-top"><span class="stat-label">درخواست‌های تماس</span><span class="stat-icon">${icon('clock')}</span></div><b class="stat-value">${money(state.totals.contacts)}</b><span class="stat-hint"><b>${money(contacts.filter(contact=>contact.status==='new').length)}</b> درخواست جدید</span></article></div><div class="dash-grid cols-main"><div class="dsk-panel"><div class="dsk-panel-head"><div><h2>روند سفارش‌ها</h2><p>شش ماه اخیر بر پایهٔ سفارش‌های بارگذاری‌شده</p></div><button class="link-button" onclick="app.go('orders')">همهٔ سفارش‌ها</button></div>${trendHtml}</div><div class="dsk-panel"><div class="dsk-panel-head"><div><h2>ترکیب وضعیت سفارش‌ها</h2><p>سهم هر وضعیت در فهرست جاری</p></div></div>${distHtml}</div></div><div class="dash-grid cols-main"><div class="dsk-panel"><div class="dsk-panel-head"><div><h2>آخرین سفارش‌ها</h2><p>تازه‌ترین سفارش‌های ثبت‌شده در سامانه</p></div></div>${recentHtml}</div><div class="dsk-panel"><div class="dsk-panel-head"><div><h2>دسترسی سریع</h2><p>بخش‌های اصلی مرکز مدیریت</p></div></div><div class="qa-list">${quick.map(([view,label,text,glyph])=>`<a class="qa-item" href="#/${view}" data-go="${view}"><span class="qa-icon">${icon(glyph)}</span><span class="qa-text"><b>${esc(label)}</b><small>${esc(text)}</small></span>${icon('arrow')}</a>`).join('')}</div></div></div><div class="dash-grid cols-even"><div class="dsk-panel"><div class="dsk-panel-head"><div><h2>فروشگاه‌های در انتظار تأیید</h2><p>نیازمند بررسی مدیر</p></div>${pendingVendors.length?`<span class="st-badge tone-warn">${money(pendingVendors.length)} مورد</span>`:''}</div>${vendorAlertHtml}</div><div class="dsk-panel"><div class="dsk-panel-head"><div><h2>درخواست‌های تماس تازه</h2><p>ورودی‌های فرم تماس</p></div>${newContacts.length?`<span class="st-badge tone-info">${money(newContacts.length)} مورد</span>`:''}</div>${contactAlertHtml}</div></div></section>${appearancePanelHtml(state.appearance)}`
}
function usersPage(){
 const rows=state.adminProfiles||[]
 const vendors=state.adminVendors||[]
 const roleFa={customer:'خریدار',vendor_owner:'مالک فروشگاه',vendor_staff:'کارمند فروشگاه',admin:'مدیر',super_admin:'مدیر ارشد',operations:'عملیات',support:'پشتیبانی',qc:'کنترل کیفیت'}
 const roleName=role=>roleFa[role]||'نقش نامشخص'
 const content=rows.length?rows.map(u=>`<div class="table-row" data-admin-row><span><b>${esc(u.full_name||u.email||'کاربر')}</b><small>${esc(u.phone||'ثبت نشده')}</small></span><span>${esc(roleName(u.role))}</span><span class="st-badge tone-info">ثبت‌شده</span><span>${u.created_at?new Date(u.created_at).toLocaleDateString('fa-IR'):'—'}</span><button class="link-button" onclick="app.showUserDetail('${jsValue(u.id)}')">جزئیات</button></div>`).join(''):'<div class="empty-state"><p>کاربری قابل مشاهده نیست یا دسترسی مدیریتی این حساب تأیید نشده است.</p></div>'
 const detail=state.userDetail?`<div class="modal-backdrop" onclick="if(event.target===this)app.closeUserDetail()"><div class="cart-modal"><button class="modal-close" onclick="app.closeUserDetail()">${icon('close')}</button><h2>جزئیات حساب</h2><p>نام: ${esc(state.userDetail.full_name||'—')}</p><p>نقش: ${esc(roleName(state.userDetail.role))}</p><p>شماره تماس: ${esc(state.userDetail.phone||'ثبت نشده')}</p><p>تاریخ ایجاد: ${esc(state.userDetail.created_at?new Date(state.userDetail.created_at).toLocaleString('fa-IR'):'—')}</p></div></div>`:''
 const vendorRows=vendors.map(v=>`<div class="table-row" data-admin-row><span><b>${esc(v.name)}</b><small>${esc(v.city||'شهر ثبت نشده')}</small></span><span>${v.verified?`<span class="st-badge tone-ok">تأییدشده</span>`:`<span class="st-badge tone-warn">در انتظار تأیید</span>`}</span><span class="st-badge ${statusTone(v.status)}">${statusFa(v.status)}</span><span>${v.owner_id?esc(profileName(v.owner_id)):'مالک ندارد'}</span><span>${v.status==='active'&&v.verified?'<span class="st-badge tone-ok">فعال</span>':`<button class="primary-button" onclick="app.approveVendor('${jsValue(v.id)}')">تأیید فروشنده</button>`}</span></div>`).join('')
 return `${pageShell('کاربران و فروشندگان','مدیریت کاربران و تأیید فروشنده','حساب‌های کاربری و فروشگاه‌ها را بررسی و تأیید کنید. ارتقای نقش فقط توسط مدیر انجام می‌شود.',`<button class="secondary-button" onclick="app.refreshOperationalData()">به‌روزرسانی</button>`)}<section class="content-section"><div class="dsk-toolbar"><label class="dsk-searchbox">${icon('search')}<input type="search" data-admin-search="adminUsersTable" placeholder="جست‌وجوی نام، نقش یا شماره…" aria-label="جست‌وجوی کاربران"></label><span class="dsk-toolbar-count" data-admin-count="adminUsersTable">${money(rows.length)} حساب در این صفحه</span></div><h2 class="section-subtitle" style="margin-top:0">حساب‌های کاربری</h2><div class="table-card" id="adminUsersTable"><div class="table-head"><b>نام</b><b>نقش</b><b>وضعیت</b><b>تاریخ ایجاد</b><b></b></div>${content}<div class="empty-state" data-admin-empty hidden><p>حسابی با این عبارت پیدا نشد.</p></div></div>${paginationHtml('adminProfiles')}<h2 class="section-subtitle">فروشگاه‌ها و درخواست‌های فروشندگی</h2><div class="table-card"><div class="table-head"><b>فروشگاه</b><b>تأیید</b><b>وضعیت</b><b>مالک</b><b>عملیات</b></div>${vendorRows||'<div class="empty-state">فروشگاهی ثبت نشده است.</div>'}</div>${paginationHtml('adminVendors')}</section>${detail}`
}
function contactRequestsPage(){const rows=state.contactRequests||[];const fa={new:'جدید',in_progress:'در حال پیگیری',closed:'بسته‌شده'};return `${pageShell('درخواست‌های ورودی','صندوق درخواست تماس','درخواست‌های ثبت‌شده از فرم تماس. وضعیت پیگیری را برای هر درخواست تغییر دهید.',`<button class="secondary-button" onclick="app.refreshOperationalData()">به‌روزرسانی</button>`)}<section class="content-section"><div class="dsk-toolbar"><label class="dsk-searchbox">${icon('search')}<input type="search" data-admin-search="contactsTable" placeholder="جست‌وجوی نام، تلفن یا موضوع…" aria-label="جست‌وجوی درخواست‌های تماس"></label><span class="dsk-toolbar-count" data-admin-count="contactsTable">${money(rows.length)} درخواست در این صفحه</span></div><div class="table-card" id="contactsTable">${rows.length?rows.map(c=>`<article class="request-record" data-admin-row><div><b>${esc(c.full_name)}</b><span class="st-badge ${c.status==='new'?'tone-warn':c.status==='in_progress'?'tone-info':'tone-ok'}">${esc(fa[c.status]||'وضعیت نامشخص')}</span></div><p>تلفن: ${esc(c.phone)} · موضوع: ${esc(c.topic)}</p><p>${esc(c.message||'بدون توضیحات')}</p><small>${esc(c.created_at?new Date(c.created_at).toLocaleString('fa-IR'):'—')}</small><div class="quick-actions"><select id="contact-status-${jsValue(c.id)}" aria-label="وضعیت درخواست"><option value="new" ${c.status==='new'?'selected':''}>جدید</option><option value="in_progress" ${c.status==='in_progress'?'selected':''}>در حال پیگیری</option><option value="closed" ${c.status==='closed'?'selected':''}>بسته‌شده</option></select><button class="primary-button" onclick="app.updateContactStatus('${jsValue(c.id)}')">ذخیره وضعیت</button></div></article>`).join(''):'<div class="empty-state">درخواست تماسی ثبت نشده است.</div>'}<div class="empty-state" data-admin-empty hidden><p>درخواستی با این عبارت پیدا نشد.</p></div></div>${paginationHtml('contacts')}</section>`}
function settingsPage(){return `${pageShell('تنظیمات حساب','اطلاعات حساب کاربری','تغییر نام و اطلاعات مجاز حساب در سامانه ذخیره می‌شود.')}<section class="content-section"><div class="settings-card"><label>نام نمایشی<input id="settingName" value="${esc(state.profile?.full_name||'')}"></label><label>شماره تماس<input id="settingPhone" value="${esc(state.profile?.phone||'')}"></label><label>اعلان سفارش<select id="settingNotifications"><option value="on" ${state.settings.notifications?'selected':''}>فعال</option><option value="off" ${!state.settings.notifications?'selected':''}>غیرفعال</option></select></label><label>زبان رابط<select id="settingLanguage"><option value="fa" selected>فارسی</option></select></label><button class="primary-button" onclick="app.saveSettings()">ذخیره تنظیمات</button><button class="secondary-button" onclick="app.openWelcomeQuiz()">پرسش‌های خوش‌آمد را دوباره ببینید</button><button class="secondary-button" onclick="app.signOut()">خروج از حساب کاربری</button></div></section>`}
function customerPage(){return `${pageShell('پنل خریدار','خرید و پیگیری درخواست‌ها','درخواست‌های قیمت، پیشنهادهای فروشندگان و سفارش‌های خود را از یک پنل مستقل مدیریت کنید.',`<button class="primary-button" onclick="app.go('rfq')">ثبت درخواست جدید</button><button class="secondary-button" onclick="app.go('vendors')">انتخاب فروشنده</button>`)}<section class="content-section"><div class="kpi-grid"><div class="kpi-card"><span>درخواست‌های من</span><b>${money(state.totals.quotes)}</b><em>اطلاعات ثبت‌شده</em></div><div class="kpi-card"><span>پیشنهادهای دریافتی</span><b>${money((state.myOffers||[]).length)}</b><em>اطلاعات ثبت‌شده</em></div><div class="kpi-card"><span>سفارش‌های من</span><b>${money(state.totals.orders)}</b><em>اطلاعات ثبت‌شده</em></div></div><div class="dashboard-grid"><div class="panel"><h3>میان‌برهای خرید</h3><div class="quick-actions"><button class="secondary-button" onclick="app.go('favorites')">علاقه‌مندی‌های من</button><button class="secondary-button" onclick="app.go('companies')">شرکت‌ها و شعب</button><button class="secondary-button" onclick="app.go('documents')">مدارک من</button><button class="secondary-button" onclick="app.go('credit')">امتیاز اعتباری</button><button class="secondary-button" onclick="app.go('products')">جستجوی محصولات</button><button class="secondary-button" onclick="app.go('vendors')">انتخاب فروشندگان ثبت‌شده</button><button class="secondary-button" onclick="app.go('rfq')">درخواست‌های من و پیشنهادها</button><button class="secondary-button" onclick="app.go('orders')">پیگیری سفارش</button><button class="secondary-button" onclick="app.requestVendorAccount()">درخواست عضویت فروشندگی</button></div></div><div class="panel"><h3>آخرین درخواست‌ها</h3>${(state.myQuotes||[]).slice(0,3).map(q=>`<article class="request-record"><b>${esc(requestLabel(q))}</b><span class="status-pill">${statusFa(q.status)}</span><p>${esc(q.notes||'')}</p></article>`).join('')||'<p>هنوز درخواست ثبت نشده است.</p>'}</div></div></section>`}
function aboutPage(){return `${pageShell('درباره متالینو','زیرساخت دیجیتال بازار فولاد','متالینو برای ساختن یک جریان واحد بین تقاضا، عرضه و عملیات طراحی شده است.') }<section class="content-section"><div class="about-grid"><div class="about-image">${img(shield,'hero','محوطهٔ فولادی با تأکید بر کنترل کیفیت')}</div><div class="about-copy"><span class="eyebrow">رویکرد ما</span><h2>از جستجوی محصول تا تحویل، یک مسیر.</h2><p>تمرکز سامانه روی حذف اصطکاک‌های روزمره بازار است: پیدا کردن محصول درست، فهم قیمت، مقایسه فروشنده، استعلام، کنترل کیفیت، هماهنگی حمل و گزارش عملیات.</p><div class="stats-inline"><span><b>خریدار</b> استعلام و سفارش</span><span><b>فروشنده</b> کالا و عملیات</span><span><b>مدیر</b> نظارت و امور مالی</span></div></div></div></section>`}
function contactPage(){return `${pageShell('ارتباط با تیم متالینو','درخواست تماس','درخواست شما برای پیگیری ثبت می‌شود؛ اگر ثبت انجام نشد، پیام خطا نمایش داده می‌شود.')}<section class="content-section"><div class="contact-grid"><div class="contact-card"><h3>درخواست تماس</h3><label>نام و نام خانوادگی<input id="contactName" placeholder="نام و نام خانوادگی" required></label><label>شماره تماس<input id="contactPhone" type="tel" placeholder="09xxxxxxxxx" required></label><label>موضوع<select id="contactTopic"><option>همکاری سازمانی</option><option>فروشندگی</option><option>همکاری</option><option>پشتیبانی</option></select></label><label>توضیحات<textarea id="contactMessage" placeholder="توضیحات درخواست"></textarea></label><button class="primary-button full" onclick="app.submitContact()">ثبت درخواست تماس</button></div><div class="contact-side"><div>${icon('factory')}<b>دفتر و عملیات</b><p>اطلاعات تماس عملیاتی باید توسط مدیر سامانه تأیید شود.</p></div><div>${icon('clock')}<b>پاسخ‌گویی</b><p>درخواست شما پس از ثبت در صف پیگیری قرار می‌گیرد.</p></div><div>${icon('shield')}<b>حریم خصوصی</b><p>اطلاعات این فرم برای پیگیری درخواست استفاده می‌شود.</p></div></div></div></section>`}
function helpPage(){return helpPageHtml(pageShell)}

function priceHistoryHtml(id){
 const entry=state.priceHistory[id]||{status:'idle',rows:[]}
 if(entry.status==='loading')return '<p role="status" class="ph-note">در حال دریافت تاریخچهٔ قیمت…</p>'
 if(entry.status==='auth')return '<p class="ph-note">برای مشاهدهٔ تاریخچهٔ ثبت‌شدهٔ قیمت وارد حساب شوید.</p>'
 if(entry.status==='error')return `<p role="alert" class="ph-note ph-note--bad">${esc(entry.message||'تاریخچهٔ قیمت دریافت نشد.')}</p>`
 if(!entry.rows.length)return '<p class="ph-note">برای این کالا قیمت تاریخی ثبت‌شده‌ای وجود ندارد.</p>'
 const currency={IRR:'ریال',IRT:'تومان',USD:'دلار',EUR:'یورو'}
 const percent=new Intl.NumberFormat('fa-IR',{maximumFractionDigits:1})
 const day=value=>new Date(value).toLocaleDateString('fa-IR')
 const now=Date.now()
 const body=entry.rows.map((row,index)=>{
  const older=entry.rows[index+1]
  const base=older?Number(older.price):0
  const change=base>0?(Number(row.price)-base)/base*100:null
  const live=!row.valid_to||new Date(row.valid_to).getTime()>now
  const tone=change===null?'muted':change>0?'up':change<0?'down':'flat'
  const mark=change===null?'نخستین قیمت':change>0?`↑ ${percent.format(change)}٪`:change<0?`↓ ${percent.format(Math.abs(change))}٪`:'بدون تغییر'
  return `<tr class="table-row ph-row${live?' is-live':''}"><td class="ph-price"><span><b>${money(row.price)}</b><small>${esc(currency[row.currency]||'واحد پول ثبت‌شده')}</small></span><em class="ph-delta ph-delta--${tone}">${mark}</em></td><td class="ph-when"><b>${esc(day(row.valid_from))}</b><small>${row.valid_to?`تا ${esc(day(row.valid_to))}`:'تا اکنون'}</small></td><td class="ph-state"><span class="st-badge ${live?'tone-ok':'tone-muted'}">${live?'قیمت جاری':'منقضی'}</span></td></tr>`
 }).join('')
 return `<table class="ph-table" data-rt-static aria-label="تاریخچهٔ قیمت ثبت‌شدهٔ این کالا، از تازه‌ترین به کهنه‌ترین"><thead><tr class="table-head ph-head"><th scope="col">قیمت ثبت‌شده</th><th scope="col">بازهٔ اعتبار</th><th scope="col">وضعیت</th></tr></thead><tbody>${body}</tbody></table>`
}
function pm3dLite(){
 try{
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return true
  return (navigator.deviceMemory||8)<=4||(navigator.hardwareConcurrency||8)<=4
 }catch{return false}
}
function productModal(){
 const p=products.find(x=>x.id===state.selected);if(!p)return ''
 const pr=priceInfo(p),st=stockInfo(p),inCmp=state.compare.includes(p.id)
 return `<div class="modal-backdrop pm3d-backdrop" onclick="if(event.target===this)app.closeProduct()"><div class="pm3d${pm3dLite()?' pm3d--lite':''}" data-modal="product">
  <figure class="pm3d-visual" data-image-slot="product" data-pid="${esc(p.id)}">${img(p.image,p.kind,p.name)}<figcaption><span>${esc(p.cat)}</span><b>${esc(p.name)}</b></figcaption></figure>
  <div class="pm3d-card">
   <button class="modal-close pm3d-close" onclick="app.closeProduct()" aria-label="بستن جزئیات محصول">${icon('close')}</button>
   <div class="pm3d-head">
    <div class="pm3d-title"><span class="product-cat">${esc(p.cat)}</span>${isDemoProduct(p)?demoTag():''}<h2>${esc(p.name)}</h2></div>
    <span class="pm3d-thumb">${img(p.image,p.kind,p.name)}</span>
   </div>
   <p class="pm3d-spec">${esc(p.spec)}</p>
   ${isDemoProduct(p)?demoProductWarning:''}
   <div class="detail-grid"><span>قیمت<strong>${pr.kind==='priced'?`${pr.value} ${esc(pr.unit)}`:'قیمت ثبت نشده'}</strong></span><span>موجودی<strong>${esc(st.text)}</strong></span><span>فروشنده<strong>${esc(p.seller)}</strong></span><span>شهر انبار<strong>${esc(p.city)}</strong></span>${p.brand?`<span>برند<strong>${esc(p.brand)}</strong></span>`:''}</div>
   <section class="price-history"><h3>تاریخچهٔ قیمت ثبت‌شده</h3><div data-price-history="${jsValue(p.id)}">${priceHistoryHtml(p.id)}</div><p class="form-hint">قیمت‌ها بر اساس اطلاعات ثبت‌شده و بازهٔ اعتبار آن‌ها نمایش داده می‌شوند؛ درصد کنار هر قیمت، تغییر نسبت به قیمت پیشین است.</p></section>
   <div class="modal-actions"><button class="primary-button" onclick="app.addToCart('${jsValue(p.id)}');app.closeProduct()">${pr.kind==='priced'?'افزودن به استعلام':'درخواست قیمت'} ${icon('cart')}</button><button class="secondary-button" aria-pressed="${inCmp}" onclick="app.compareProduct('${jsValue(p.id)}')">${inCmp?'حذف از مقایسه':'افزودن به مقایسه'}</button></div>
  </div>
 </div></div>`
}
function cartDock(){return `<button class="cart-dock" onclick="app.openCart()"><span>${icon('cart')}</span><div><b>${state.cart.length} محصول در استعلام</b><small>مقادیر در همین مرورگر ذخیره می‌شوند</small></div>${icon('arrow')}</button>`}
function cartModal(){
 const draft=cartQuoteDraft(state.cart,products)
 const rows=state.cart.map(item=>{
  const p=products.find(product=>product.id===item.productId)
  return `<div class="cart-row"><span>${esc(p?.name||'کالای نامشخص')}<small>${esc(p?.spec||'در کاتالوگ فعلی پیدا نشد؛ آن را حذف کنید.')}</small></span><b>${p?.price>0?`${money(p.price)} ${esc(p.unit)}`:'استعلام'}</b><label class="cart-quantity"><span>مقدار</span><input data-cart-quantity inputmode="decimal" value="${esc(item.quantity)}" aria-label="مقدار ${esc(p?.name||'کالای انتخاب‌شده')}" onchange="app.updateCartQuantity('${jsValue(item.productId)}',this.value)"><small>${esc(p?unitName(p.unitCode):'—')}</small></label><button aria-label="حذف ${esc(p?.name||'کالای انتخاب‌شده')}" onclick="app.removeFromCart('${jsValue(item.productId)}')">${icon('close')}</button></div>`
 }).join('')
 return `<div class="modal-backdrop" onclick="if(event.target===this)app.closeCart()"><div class="cart-modal"><button class="modal-close" onclick="app.closeCart()">${icon('close')}</button><span class="eyebrow">سبد استعلام</span><h2>سبد استعلام</h2>${state.cart.length?rows:`<div class="empty-state"><span>${icon('cart')}</span><h3>سبد استعلام خالی است</h3><p>محصولات را از بازار انتخاب کنید.</p></div>`}${draft.missing?`<p class="form-hint" role="alert">${draft.missing} کالای سبد در کاتالوگ فعلی در دسترس نیست.</p>`:''}${state.cart.length?`<button class="primary-button full" onclick="app.submitQuote()" ${draft.missing?'disabled':''}>ثبت استعلام ${icon('arrow')}</button>`:''}<p class="form-hint">این سبد فقط در مرورگر شما ذخیره می‌شود و تا ثبت نهایی، سفارش یا رزرو موجودی ایجاد نمی‌کند.</p></div></div>`
}

function initMotion(){
  const nodes=[...document.querySelectorAll('.content-section,.pg-head')];
  nodes.forEach((el,i)=>{
    if(el.classList.contains('auth-card')) return;
    el.classList.add('sy-reveal');
    el.dataset.delay=String(Math.min(i%5,4));
  });
  if(!('IntersectionObserver' in window)){nodes.forEach(el=>el.classList.add('is-visible'));return}
  const observer=new IntersectionObserver((entries)=>{entries.forEach(entry=>{if(entry.isIntersecting){entry.target.classList.add('is-visible');observer.unobserve(entry.target)}})},{threshold:0,rootMargin:'0px 0px -35px 0px'});
  nodes.forEach(el=>observer.observe(el));
}

import {checkout,checkoutOffer,recordPayment,showPurchases} from './purchase.js';
import {mountUpdates} from './customerUpdates.js';
import {confirmOrderDelivery,mountOperationsPage} from './operationsPage.js';
import {mountVendorFinance} from './vendorFinance.js';
function enhanceModals(){
 const modal=document.querySelector('.modal-backdrop')
 if(!modal||modal.dataset.syEnhanced)return
 modal.dataset.syEnhanced='true'
 modal.setAttribute('role','dialog')
 modal.setAttribute('aria-modal','true')
 modal.setAttribute('aria-label',modal.querySelector('h2')?.textContent?.trim()||'پنجرهٔ متالینو')
 modal.tabIndex=-1
 const focusable=[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')]
 const card=modal.querySelector('.pm3d-card')
 if(card){card.tabIndex=-1;card.focus({preventScroll:true});return}
 ;(focusable[0]||modal).focus()
}
document.addEventListener('keydown',event=>{
 const drawer=$('#drawer')
 const drawerOpen=drawer&&!drawer.classList.contains('pointer-events-none')
 if(drawerOpen){
  if(event.key==='Escape'){event.preventDefault();setDrawer(false);return}
  if(event.key!=='Tab')return
  const panel=$('#drawerPanel')
  const focusable=[...panel.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null)
  if(!focusable.length){event.preventDefault();panel.focus();return}
  const first=focusable[0],last=focusable.at(-1)
  if(event.shiftKey&&(document.activeElement===first||document.activeElement===panel)){event.preventDefault();last.focus()}
  else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
  return
 }
 const modal=document.querySelector('.modal-backdrop')
 if(!modal)return
 if(event.key==='Escape'){
  event.preventDefault()
  if(state.selected)closeProduct()
  else if(state._cartModal)closeCart()
  else if(state.orderDetail)closeOrderDetail()
  else if(state.userDetail)closeUserDetail()
  return
 }
 if(event.key!=='Tab')return
 const focusable=[...modal.querySelectorAll('button:not([disabled]),a[href],input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el=>el.offsetParent!==null)
 if(!focusable.length){event.preventDefault();modal.focus();return}
 const first=focusable[0],last=focusable.at(-1)
 if(event.shiftKey&&(document.activeElement===first||document.activeElement===modal)){event.preventDefault();last.focus()}
 else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus()}
})
let operationsMount=null
let staffMount=null
let guideDockCleanup=null
let guideHomeCleanup=null
let assistantMount=null
let controlMount=null
let contentMount=null
let calc3dCleanup=null
let mapFreightCleanup=null
let orderJourneyCleanup=null
let appearanceUnbind=null
let accountNavigationCleanup=null
let deskCleanup=null
let helpCleanup=null
let quizMount=null
function openWelcomeQuiz(){
 if(quizMount)return
 quizMount=mountWelcomeQuiz({
  root:document.body,
  onOpen:()=>tour.close?.(),
  onClose:()=>{quizMount=null},
  onChoose:({view,prefs})=>{
   if(view==='rfq'){
    state.rfqMode='text';state.rfqLines=[];state.selectedVendorIds=[]
    state.rfqDraft={product:prefs.product||'',qty:prefs.qty||'',city:prefs.city||'',time:prefs.time||'فوری',note:prefs.note||'',vendorIds:[]}
    state.rfqPrefill=prefs.product||''
   }
   if(view==='products'&&prefs.product?.startsWith('نیاز به ')){
    const category=prefs.product.slice('نیاز به '.length)
    if(products.some(product=>product.cat===category))state.category=category
   }
   go(view)
  }
 })
}
function dockAssistant(){
 if(state.user)return go('ai')
 toast('برای گفت‌وگو با دستیار، ابتدا وارد حساب شوید.','warning')
 go('login')
}
function deskMenu(open){
 const drawer=document.getElementById('deskDrawer')
 if(!drawer)return
 const on=Boolean(open)
 drawer.classList.toggle('is-open',on)
 drawer.setAttribute('aria-hidden',on?'false':'true')
 document.body.classList.toggle('dsk-drawer-open',on)
 if(on)drawer.querySelector('.dsk-drawer-head .dsk-brand, .dsk-drawer-scroll a')?.focus?.({preventScroll:true})
}
function bindAdminSearch(){
 document.querySelectorAll('[data-admin-search]').forEach(input=>{
  const key=input.getAttribute('data-admin-search')
  const target=document.getElementById(key)
  if(!target)return
  const rows=[...target.querySelectorAll('[data-admin-row]')]
  if(!rows.length)return
  const empty=target.querySelector('[data-admin-empty]')
  const count=document.querySelector(`[data-admin-count="${key}"]`)
  const normalize=value=>String(value).replace(/ي/g,'ی').replace(/ك/g,'ک').trim().toLowerCase()
  const apply=()=>{
   const query=normalize(input.value)
   let visible=0
   rows.forEach(row=>{
    const hit=!query||normalize(row.textContent).includes(query)
    row.hidden=!hit
    if(hit)visible++
   })
   if(empty)empty.hidden=visible>0
   if(count)count.textContent=`${visible.toLocaleString('fa-IR')} نتیجه در این صفحه`
  }
  input.addEventListener('input',apply)
 })
}
function render(){
 if(!state.sessionChecked){document.querySelector('#app').innerHTML='<main class="content-section"><p>در حال آماده‌سازی حساب…</p></main>';return}
 setDrawer(false)
 applyAppearance(state.appearance)
 const blocked=routeBlock(state.view,routeContext())
 if(blocked){
  state.view=blocked==='login'?'login':'home'
  history.replaceState({},'',`#/${state.view}`)
  if(blocked!=='login')state.toast={message:({workspace:'این حساب فضای کاری تخصصی فعالی ندارد.',role:'این بخش برای نقش کاربری شما مجاز نیست.',module:'این بخش در حال حاضر توسط مدیر ارشد غیرفعال شده است.'})[blocked],tone:'warning'}
 }
 let body='';
 if(state.view==='login'||state.view==='signup') body=authPage(state.view)
 else if(state.view==='resetPassword') body=resetPasswordPage()
 else if(state.view==='landing') body=landingPageHtml()
 else if(state.view==='home') body=(state.user?'<div id="guideHomeRoot"></div>':'')+home()
 else if(state.view==='products') body=productsPage()
 else if(state.view==='market') body=marketPage()
 else if(state.view==='vendors') body=vendorsPage()
 else if(state.view==='customer') body=customerPage()+'<section class="content-section panel"><h2>خریدهای چندفروشنده‌ای من</h2><button onclick="app.purchases(this)">مشاهدهٔ خرید و وضعیت تحویل</button><p role="status"></p><ol></ol></section><section class="content-section panel" id="customer-updates" dir="rtl"><h2>تاریخچهٔ وضعیت سفارش‌های من</h2><ol></ol><p role="status"></p><button class="secondary-button">دریافت تاریخچه</button></section>'
 else if(state.view==='vendorOnboarding') body=vendorOnboardingPage()
 else if(state.view==='orders') body=ordersPage()
 else if(state.view==='operations') body=pageShell('عملیات سفارش','فضای کاری بر اساس نقش حساب','سفارش‌ها، تاریخچه و اقدامات مجاز با مجوز حساب نمایش داده می‌شوند.')+'<section class="content-section" id="operationsRoot"></section>'
 else if(state.view==='staff') body='<section class="content-section" id="staffRoot"></section>'
 else if(state.view==='vendorFinance') body='<section class="content-section" id="vendorFinanceRoot"></section>'
 else if(state.view==='credit') body=pageShell('اعتبار','امتیاز اعتباری','امتیاز راهنما و محاسبه‌شده است.')+'<div id="creditRoot"></div>'
 else if(state.view==='documents') body=pageShell('مدارک','مدارک من','بارگذاری و پیگیری وضعیت مدارک.')+'<div id="documentsRoot"></div>'
 else if(state.view==='companies') body=pageShell('شرکت‌ها','شرکت‌ها و شعب','مدیریت شرکت، شعبه‌ها و اعضای هر شعبه.')+'<div id="companiesRoot"></div>'
 else if(state.view==='favorites') body=favoritesPageHtml(products,{pageShell,productCard})
 else if(state.view==='rfq') body=rfqPage()
 else if(state.view==='services') body=servicesPage()
 else if(state.view==='estimate') body=estimatePage()
 else if(state.view==='logistics') body='<section class="content-section" id="logisticsRoot"></section>'
 else if(state.view==='mapfreight') body='<section class="content-section" id="mapFreightRoot"></section>'
 else if(state.view==='tickets') body='<section class="content-section" id="supportRoot"></section>'
 else if(state.view==='calc3d') body='<section id="calc3dRoot"></section>'
 else if(state.view==='carriers') body='<section class="content-section" id="carriersRoot"></section>'
 else if(state.view==='crm') body='<section class="content-section" id="crmRoot"></section>'
 else if(state.view==='crmform') body='<section class="content-section" id="crmFormRoot"></section>'
 else if(state.view==='reports') body='<section class="content-section" id="reportsRoot"></section>'
 else if(state.view==='intl') body='<section class="content-section" id="intlRoot"></section>'
 else if(state.view==='guide') body='<section class="content-section" id="guideRoot"></section>'
 else if(state.view==='ai') body='<section id="assistantRoot"></section>'
 else if(state.view==='content') body='<section class="content-section" id="contentRoot"></section>'
 else if(state.view==='control') body='<div id="controlRoot"></div>'
 else if(state.view==='about') body=aboutPage()
 else if(state.view==='contact') body=contactPage()
 else if(state.view==='help') body=helpPage()
 else if(state.view==='blog') body=blogPage()
 else if(state.view==='vendor') body=vendorPage()
 else if(state.view==='inventory') body=inventoryPage()
 else if(state.view==='ads') body=adsPage()
 else if(state.view==='admin') body=adminPage()
 else if(state.view==='finance') body=financePage()
 else if(state.view==='users') body=usersPage()
 else if(state.view==='contactRequests') body=contactRequestsPage()
 else if(state.view==='settings') body=settingsPage()
 else body=notFoundPage()
 const blogPostTitle=state.view==='blog'&&state.blogPost?postBySlug(state.blogPost)?.title:null
 document.title=blogPostTitle?`${blogPostTitle} | متالینو`:`${pageTitle(state.view)==='متالینو'?'صفحه پیدا نشد':pageTitle(state.view)} | متالینو`
 operationsMount?.destroy?.()
 staffMount?.destroy?.()
 assistantMount?.destroy?.()
 controlMount?.destroy?.()
 contentMount?.destroy?.()
 calc3dCleanup?.()
 mapFreightCleanup?.()
 orderJourneyCleanup?.()
 appearanceUnbind?.()
 accountNavigationCleanup?.()
 deskCleanup?.()
 helpCleanup?.(state.view !== 'help')
 guideDockCleanup?.()
 guideHomeCleanup?.()
 operationsMount=null
 staffMount=null
 assistantMount=null
 controlMount=null
 contentMount=null
 calc3dCleanup=null
 mapFreightCleanup=null
 orderJourneyCleanup=null
 appearanceUnbind=null
 guideDockCleanup=null
 guideHomeCleanup=null
 tour.beforeRender(state.view)
 document.querySelector('#app').innerHTML=(state.view==='login'||state.view==='signup'||state.view==='resetPassword')?body:shell(body);
 headerResizeObserver.disconnect()
 const currentHeader=document.querySelector('#siteHeader')
 if(currentHeader)headerResizeObserver.observe(currentHeader)
 accountNavigationCleanup=bindAccountNavigation(state.view,routeContext(),navCounts())
 deskCleanup=bindDeskShell()
 bindAdminSearch()
 document.body.classList.toggle('dsk-active',panelActive())
 helpCleanup=bindHelpPage()
 document.body.classList.toggle('has-mobile-dock',!['login','signup','resetPassword'].includes(state.view))
 if(state.view==='admin')appearanceUnbind=bindAppearancePanel({db:supabase,toast,getPalette:()=>state.appearance,getExpectedUpdatedAt:()=>state.appearance.updatedAt||null,onSaved:palette=>{state.appearance=palette}})
 if(state.view==='credit'&&state.user){const el=document.getElementById('creditRoot');if(el)mountCredit(supabase,state.user,el,isAdminRole(state.role))}
 if(state.view==='documents'&&state.user){const el=document.getElementById('documentsRoot');if(el)mountDocuments(supabase,state.user,el,isAdminRole(state.role))}
 if(state.view==='companies'&&state.user){const el=document.getElementById('companiesRoot');if(el)mountCompanies(supabase,state.user,el,isAdminRole(state.role))}
 if(state.view==='operations'&&state.user){const el=document.getElementById('operationsRoot');if(el)operationsMount=mountOperationsPage(supabase,state.user,el,state.role,{toast})}
 if(state.view==='logistics'){const el=document.getElementById('logisticsRoot');if(el)mountLogisticsPublic(supabase,el,{toast})}
 if(state.view==='mapfreight'){const el=document.getElementById('mapFreightRoot');if(el)import('./mapFreightPage.js').then(({mountMapFreight})=>{if(el.isConnected)mapFreightCleanup=mountMapFreight(supabase,el,{toast})}).catch(()=>toast('بارگذاری نقشه انجام نشد؛ صفحه را دوباره باز کنید.','error'))}
 if(state.view==='carriers'&&state.user){const el=document.getElementById('carriersRoot');if(el)mountCarriersAdmin(supabase,state.user,el,state.role,{toast})}
 if(state.view==='crm'&&state.user){const el=document.getElementById('crmRoot');if(el)mountCrmAdmin(supabase,state.user,el,state.role,{toast})}
 if(state.view==='crmform'&&state.user){const el=document.getElementById('crmFormRoot');if(el)mountCrmWizard(supabase,state.user,el,{toast})}
 if(state.view==='reports'&&state.user){const el=document.getElementById('reportsRoot');if(el)mountReports(supabase,state.user,el,state.role,{toast})}
 if(state.view==='intl'&&state.user){const el=document.getElementById('intlRoot');if(el)mountIntl(supabase,el,state.role)}
 if(state.view==='tickets'&&state.user){const el=document.getElementById('supportRoot');if(el)mountSupport(supabase,state.user,el,state.role,{toast})}
 if(state.view==='orders'){const el=document.getElementById('orderJourneyRoot');if(el)orderJourneyCleanup=mountOrderJourney(el,state.realOrders||[],{statusFa,orderLabel,orderAmount,unitName,role:state.role,loggedIn:!!state.user,onDetail:id=>showOrderDetail(id)})}
 if(state.view==='calc3d'){const el=document.getElementById('calc3dRoot');if(el)calc3dCleanup=mountCalc3d(supabase,state.user,state.profile,el,state.role,{toast})}
 if(state.view==='guide'&&state.user){const el=document.getElementById('guideRoot');if(el)mountGuide(supabase,state.user,el,state.role,{toast})}
 if(state.view==='home'&&state.user){const el=document.getElementById('guideHomeRoot');if(el)guideHomeCleanup=mountGuideHome(supabase,el,{toast})}
 if(state.view==='staff'&&state.user){const el=document.getElementById('staffRoot');if(el)staffMount=mountStaffWorkspaces(supabase,state.user,el,state.workspaces,{isAdmin:isAdminRole(state.role),toast})}
 if(state.view==='ai'&&state.user){const el=document.getElementById('assistantRoot');if(el)assistantMount=mountAssistant(supabase,state.user,el,state.role,{toast})}
 if(state.view==='control'&&state.user){const el=document.getElementById('controlRoot');if(el)controlMount=mountControlCenter(el,{db:supabase,role:state.role,toast,onAppearanceRestored:palette=>{state.appearance=palette}})}
 if(state.view==='content'&&state.user){const el=document.getElementById('contentRoot');if(el)contentMount=mountContentStudio(el,{db:supabase,toast,role:state.role})}
 if(state.view==='vendorFinance'&&state.user){const el=document.getElementById('vendorFinanceRoot');if(el)void mountVendorFinance(el,{db:supabase,render,toast,vendorIds:state.myVendorIds,vendors:state.adminVendors.length?state.adminVendors:vendors})}
 if(state._cartModal) document.querySelector('#app').insertAdjacentHTML('beforeend',cartModal())
 if(state.user&&!['login','signup','resetPassword'].includes(state.view)&&!viewBlockedByFlag('guide'))guideDockCleanup=mountGuideBot(supabase,{toast});
 enhanceModals()
 if(state.view==='customer')mountUpdates(document.querySelector('#customer-updates'),supabase);
 if(!quizMount&&!['login','signup','resetPassword'].includes(state.view)&&shouldAutoShowQuiz())openWelcomeQuiz()
 requestAnimationFrame(initMotion);
 tour.afterRender(state.view,{title:pageTitle(state.view),loggedIn:!!state.user})
 if(!heroChipsDefault.length) heroChipsDefault=[...document.querySelectorAll('[data-act="chip"]')].map(c=>c.textContent)
}

function catalogNotice(){if(state.catalogSource==='live')return '';const unavailable=state.catalogSource==='unconfigured';return `<div class="content-section"><div class="panel"><b>${unavailable?'بازار موقتاً در دسترس نیست':'اطلاعات بازار دریافت نشد'}</b><p>${unavailable?'بازار موقتاً در دسترس نیست؛ لطفاً بعداً دوباره تلاش کنید.':'دریافت اطلاعات بازار انجام نشد. لطفاً دوباره تلاش کنید یا برای قیمت روز استعلام ثبت کنید.'}</p>${!unavailable&&state.catalogError?`<small>${esc(errorText(state.catalogError))}</small>`:''}</div></div>`}
async function loadCatalog(){
 state.catalogError=''
 if(!supabase){products=[];vendors=[];state.catalogSource='unconfigured';return}
 try{
  const includeInventory=Boolean(state.user);
  const inventorySelect=includeInventory?',ls_inventory(available_qty)':'';
  const {data:rows,error}=await supabase.from('ls_products').select(`id,name,brand,specification,unit,city,category_id,vendor_id,attributes,ls_categories(name),ls_vendors(name,city,status,verified),ls_product_prices(price,valid_from,valid_to)${inventorySelect}`).eq('status','active').limit(100);
  if(error) throw error;
  const now=Date.now();
  const unitPriceName=u=>`ریال / ${unitName(u)}`;
  if(rows?.length) products=rows.filter(r=>{const v=Array.isArray(r.ls_vendors)?r.ls_vendors[0]:r.ls_vendors;return v?.status==='active'&&v?.verified===true}).map((r,i)=>{
   const cat=typeof r.ls_categories==='object'?(Array.isArray(r.ls_categories)?r.ls_categories[0]?.name:r.ls_categories?.name):'';
   const vendor=Array.isArray(r.ls_vendors)?r.ls_vendors[0]:r.ls_vendors;
   const valid=(r.ls_product_prices||[]).filter(x=>new Date(x.valid_from).getTime()<=now&&(!x.valid_to||new Date(x.valid_to).getTime()>now)).sort((a,b)=>new Date(b.valid_from)-new Date(a.valid_from));
   const stockRow=Array.isArray(r.ls_inventory)?r.ls_inventory[0]:r.ls_inventory;
   const kind=kindFor(cat||'',r.name||'');
   const stockQty=stockRow?.available_qty==null?null:Number(stockRow.available_qty),stockKnown=stockQty!==null&&Number.isFinite(stockQty);
   return {id:r.id,stockRestricted:!includeInventory,vendorId:r.vendor_id,status:r.status,name:r.name,brand:r.brand||'',spec:r.specification||'مشخصات ثبت نشده',cat:cat||'سایر',price:Number(valid[0]?.price||0),unit:unitPriceName(r.unit),unitCode:r.unit||'',seller:vendor?.name||'فروشنده ثبت نشده',city:r.city||vendor?.city||'—',trend:null,priceRows:valid.map(x=>({price:Number(x.price),from:x.valid_from,to:x.valid_to})),image:imageForProduct(r.attributes||{},cat||'',r.name||''),kind,stockQty,stockKnown,stock:!stockKnown?'موجودی ثبت نشده':stockQty>0?`${money(stockQty)} ${unitName(r.unit)} موجود`:'ناموجود'};
  }); else products=[];
  const {data:vendorRows,error:vendorError}=await supabase.from('ls_vendors').select('id,name,city,verified,status').eq('status','active').limit(100);
  if(vendorError)throw vendorError;
  vendors=(vendorRows||[]).map(v=>({id:v.id,name:v.name,city:v.city||'—',verified:Boolean(v.verified),products:products.filter(p=>p.vendorId===v.id).length,orders:0,rating:'—',delivery:'نیازمند هماهنگی',focus:'تأمین محصولات فولادی'}));
  try{state.specMap=await loadProductSpecs(supabase,products.map(p=>p.id))}catch(e){state.specMap=new Map();console.warn('specs',e)}
  state.catalogSource='live';
 }catch(err){products=[];vendors=[];state.catalogSource='error';state.catalogError=err;console.error('Live catalog load failed; sample catalog suppressed:',err)}
}
async function loadWorkspaces(){
 state.workspaceError=''
 if(!supabase||!state.user){state.workspaces=[];return state.workspaces}
 const userId=state.user.id
 try{
  const {data,error}=await supabase.rpc('ls_my_workspaces_046')
  if(state.user?.id!==userId)return state.workspaces
  if(error)throw error
  const capabilities=new Set(['view','operate','approve'])
  state.workspaces=(Array.isArray(data)?data:[]).filter(workspace=>workspace?.code&&capabilities.has(workspace.capability)).sort((a,b)=>(a.sort_order||0)-(b.sort_order||0))
 }catch(err){if(state.user?.id!==userId)return state.workspaces;state.workspaces=[];state.workspaceError=err;console.warn('Specialist workspaces are unavailable until migration 046 is installed.',err)}
 return state.workspaces
}
async function loadSession(){
 try {
  if(!supabase){state.user=null;state.profile=null;state.role='guest';return}
  const {data,error}=await supabase.auth.getSession();
  if(error) throw error;
  state.user=data.session?.user||null;state.profile=null;state.role='guest';state.workspaces=[];state.workspaceError='';state.notifications={items:[],unread:0,loaded:false,loading:false,open:false,error:null,missing:false};
  if(state.user){
   const {data:p,error:profileError}=await supabase.from('ls_profiles').select('id,full_name,phone,role,avatar_url').eq('id',state.user.id).maybeSingle();
   if(profileError) throw profileError;
   state.profile=p;state.role=validRoles.has(p?.role)?p.role:'guest';
   if(!p)state.authMessage='پروفایل این حساب هنوز در سامانه ثبت نشده است؛ دسترسی تا تکمیل پروفایل فعال نمی‌شود.';
   state.pendingVendorApplication=null;
   try {
    const {data:application,error:applicationError}=await supabase.rpc('ls_my_vendor_application');
    if(!applicationError && Array.isArray(application) && application.length) state.pendingVendorApplication=application[0];
    else if(!applicationError && application && !Array.isArray(application)) state.pendingVendorApplication=application;
   } catch(applicationErr) { console.warn('Vendor application status is unavailable until the marketplace workflow SQL is installed.',applicationErr); }
  }
  await Promise.all([
   loadWorkspaces(),
   loadCatalog(),
   state.user?loadFavorites(supabase,state.user.id):Promise.resolve(),
   loadOperationalData(),
   state.user?loadNotifications(true):Promise.resolve(),
   loadViewFlags(state.user?supabase:null)
  ])
 } catch(err){state.user=null;state.profile=null;state.role='guest';state.workspaces=[];state.workspaceError='';state.authMessage='بررسی نشست یا پروفایل انجام نشد. لطفاً دوباره وارد شوید؛ اگر مشکل ادامه داشت، با پشتیبانی تماس بگیرید.';console.error('Session/profile load failed:',err);await loadCatalog()}
 finally {state.sessionChecked=true}
}
async function signIn(){
 const email=document.querySelector('#authEmail')?.value.trim().toLowerCase()||'';
 const password=document.querySelector('#authPassword')?.value||'';
 state.authEmail=email;state.authNotice='';
 if(!email||!password){state.authMessage='ایمیل و رمز عبور را کامل کنید.';render();return}
 if(!supabase){state.authMessage='ورود به حساب موقتاً در دسترس نیست؛ لطفاً بعداً تلاش کنید.';render();return}
 state.authLoading=true;state.authMessage='';render();
 const {data,error}=await supabase.auth.signInWithPassword({email,password});
 if(error){state.authLoading=false;state.authMessage=error.message.toLowerCase().includes('invalid login credentials')?'ایمیل یا رمز عبور صحیح نیست. اگر هنوز حساب نساخته‌اید، از «ثبت‌نام» استفاده کنید.':errorText(error);render();return}
 state.user=data.user;await loadSession();state.authLoading=false;
 if(state.rfqDraft){go('rfq');toast('وارد شدید؛ درخواست را بررسی و ثبت کنید')}else if(isAdminRole(state.role))go('admin');else if(state.pendingVendorApplication && state.pendingVendorApplication.status!=='active')go('vendorOnboarding');else if(state.role?.startsWith('vendor'))go('vendor');else if(['operations','support','qc'].includes(state.role))go('operations');else go(state.role==='customer'?'customer':'home');
}
async function signUp(){
 const name=document.querySelector('#authName')?.value.trim()||'';
 const email=document.querySelector('#authEmail')?.value.trim().toLowerCase()||'';
 const password=document.querySelector('#authPassword')?.value||'';
 state.authEmail=email;state.authNotice='';
 if(!name||!email||password.length<6){state.authMessage='نام، ایمیل و رمز حداقل ۶ کاراکتری را کامل کنید.';render();return}
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){state.authMessage='فرمت ایمیل معتبر نیست.';render();return}
 if(!supabase){state.authMessage='ساخت حساب موقتاً در دسترس نیست؛ لطفاً بعداً تلاش کنید.';render();return}
 const requestedRole=state.authRole==='vendor_owner'?'vendor_owner':'customer';
 state.authLoading=true;state.authMessage='';render();
 try {
  const {data,error}=await supabase.auth.signUp({email,password,options:{data:{full_name:name,requested_role:'customer',signup_intent:requestedRole}}});
  if(error) throw error;
  if(data.session && data.user){
   state.user=data.user;
   await loadSession();
   if(requestedRole==='vendor_owner' && data.session){
    const vendorDetails=await promptDialog('اطلاعات فروشگاه',[
     {name:'name',label:'نام فروشگاه یا شرکت',value:name,required:true,maxlength:200},
     {name:'city',label:'شهر فروشگاه',required:true,maxlength:100},
     {name:'description',label:'توضیح کوتاه فعالیت',type:'textarea',maxlength:1000,placeholder:'محصولات یا حوزه فعالیت فروشگاه'}
    ],{description:'این اطلاعات برای بررسی درخواست فروشندگی استفاده می‌شود و تا تأیید مدیر، دسترسی فروشندگی فعال نیست.',confirmText:'ثبت درخواست'})
    if(!vendorDetails){
     state.authLoading=false;state.authMessage='حساب ساخته شد. برای تکمیل درخواست فروشندگی، وارد حساب شوید و از بخش درخواست فروشندگی اقدام کنید.';render();return;
    }
    const {data:applicationId,error:vendorApplicationError}=await supabase.rpc('ls_request_vendor_account',{p_name:vendorDetails.name.trim(),p_city:vendorDetails.city.trim(),p_description:vendorDetails.description?.trim()||null});
    if(vendorApplicationError) throw new Error(`حساب ساخته شد، اما درخواست فروشندگی ثبت نشد: ${errorText(vendorApplicationError)}`);
    const {data:applicationRows,error:applicationReadError}=await supabase.rpc('ls_my_vendor_application');
    if(applicationReadError) throw new Error(`درخواست فروشندگی ثبت شد، اما دریافت وضعیت آن ممکن نشد: ${errorText(applicationReadError)}`);
    state.pendingVendorApplication=Array.isArray(applicationRows)?applicationRows[0]:applicationRows;
   }
   state.authLoading=false;
   if(!state.user){
    state.authMessage='حساب ساخته شد، اما دریافت پروفایل کامل نشد. لطفاً دوباره وارد شوید؛ اگر مشکل ادامه داشت، با پشتیبانی تماس بگیرید.';
    render();
    return;
   }
   if(isAdminRole(state.role))go('admin');else if(state.role?.startsWith('vendor'))go('vendor');else if(requestedRole==='vendor_owner')go('vendorOnboarding');else go('crmform');
   toast(requestedRole==='vendor_owner'?'درخواست فروشندگی ثبت شد؛ پس از تأیید مدیر پنل کامل فروشنده فعال می‌شود.':'حساب شما با موفقیت ساخته شد.');
   return;
  }
  state.authLoading=false;
  state.authMessage=data.user
   ? (requestedRole==='vendor_owner'?'حساب ایجاد شد، اما تا تأیید ایمیل نمی‌توان درخواست فروشندگی را ثبت کرد. پس از ورود، از پنل خریدار «درخواست عضویت فروشندگی» را انتخاب کنید.':'حساب ایجاد شد، اما ورود به حساب انجام نشد. اگر ایمیل تأیید دریافت کرده‌اید، دوباره وارد شوید؛ در غیر این صورت با پشتیبانی تماس بگیرید.')
   : 'حساب ایجاد نشد؛ لطفاً دوباره تلاش کنید.';
  render();
 } catch(err){
  state.authLoading=false;
  const msg=String(err?.message||'');
  state.authMessage=/already registered|already been registered|user already registered/i.test(msg)
   ? 'این ایمیل قبلاً ثبت شده است؛ وارد حساب شوید.'
   : errorText(err);
  render();
 }
}
async function requestPasswordReset(){
 let email=document.querySelector('#authEmail')?.value.trim().toLowerCase()||state.authEmail||''
 if(!email){
  const values=await promptDialog('بازیابی رمز',[
   {name:'email',label:'ایمیل حساب',type:'email',required:true,maxlength:254}
  ],{description:'لینک تعیین رمز به همین ایمیل ارسال می‌شود؛ ایمیل باید قبلاً در سامانه ثبت شده باشد.',confirmText:'ارسال لینک'})
  email=values?.email?.trim().toLowerCase()||''
 }
 if(!email)return
 state.authEmail=email
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)){state.authMessage='فرمت ایمیل معتبر نیست.';render();return}
 if(!supabase){state.authMessage='بازیابی رمز موقتاً در دسترس نیست؛ لطفاً بعداً تلاش کنید.';render();return}
 state.authLoading=true;state.authMessage='';state.authNotice='';render()
 const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:location.origin+location.pathname})
 state.authLoading=false
 state.authNotice=error?`ارسال لینک انجام نشد: ${errorText(error)}`:'اگر این ایمیل در سامانه ثبت شده باشد، لینک تعیین رمز به آن ارسال شد. صندوق ورودی و پوشهٔ هرزنامه را بررسی کنید.'
 render()
}
async function updatePassword(){
 if(!supabase||!state.user){state.authMessage='لینک بازیابی معتبر نیست یا منقضی شده است؛ لطفاً لینک تازه بگیرید.';render();return}
 const password=document.querySelector('#resetPassword')?.value||''
 const confirmation=document.querySelector('#resetPasswordConfirm')?.value||''
 if(password.length<8){state.authMessage='رمز جدید باید حداقل ۸ کاراکتر باشد.';render();return}
 if(password!==confirmation){state.authMessage='تکرار رمز جدید با رمز واردشده یکسان نیست.';render();return}
 state.authLoading=true;state.authMessage='';state.authNotice='';render()
 const {error}=await supabase.auth.updateUser({password})
 state.authLoading=false
 if(error){state.authMessage=errorText(error);render();return}
 await loadSession()
 toast('رمز عبور به‌روزرسانی شد؛ اکنون با رمز جدید وارد شوید.')
 if(isAdminRole(state.role))go('admin');else if(state.role?.startsWith('vendor'))go('vendor');else if(['operations','support','qc'].includes(state.role))go('operations');else go(state.role==='customer'?'customer':'home')
}
async function submitRfq(){
 const structured=state.rfqMode==='structured'
 const draft={product:document.querySelector('#rfqProduct')?.value.trim()||'',qty:document.querySelector('#rfqQty')?.value.trim()||'',city:document.querySelector('#rfqCity')?.value.trim()||'',time:document.querySelector('#rfqTime')?.value||'فوری',note:document.querySelector('#rfqNote')?.value.trim()||'',vendorIds:[...document.querySelectorAll('input[name="rfqVendor"]:checked')].map(x=>x.value)}
 state.rfqDraft=draft;state.selectedVendorIds=draft.vendorIds
 if(!draft.city){toast('شهر تحویل را کامل کنید','error');return}
 if(!draft.vendorIds.length){toast('حداقل یک فروشنده فعال و تأییدشده را انتخاب کنید','error');return}
 if(structured&&draft.vendorIds.length!==1){toast('استعلام دقیق فقط برای یک فروشنده ثبت می‌شود','error');return}
 let lines=[]
 try{
  if(structured){
   const vendorId=draft.vendorIds[0]
   if(!vendors.some(v=>v.id===vendorId&&v.verified))throw new Error('فروشندهٔ انتخاب‌شده فعال و تأییدشده نیست')
   const rows=[...document.querySelectorAll('[data-rfq-line]')].map(element=>({product_id:element.querySelector('[data-rfq-field="product_id"]')?.value||'',quantity:element.querySelector('[data-rfq-field="quantity"]')?.value||'',notes:element.querySelector('[data-rfq-field="notes"]')?.value||''}))
   for(const row of rows){const product=products.find(p=>p.id===row.product_id);if(!product||product.vendorId!==vendorId||!product.unitCode)throw new Error('کالای هر قلم باید متعلق به فروشندهٔ انتخاب‌شده و دارای واحد معتبر باشد')}
   lines=structuredRfqLines(rows);state.rfqLines=rows
  }else if(!draft.product||!draft.qty)throw new Error('کالا و مقدار را کامل کنید')
 }catch(err){toast(errorText(err),'error');return}
 if(!state.user||!supabase){state.authMessage='برای ثبت درخواست، ابتدا وارد حساب کاربری شوید.';go('login');return}
 const notes=[structured?'نوع درخواست: دقیق':'نوع درخواست: متنی',structured?'':`کالا: ${draft.product}`,structured?'':`مقدار: ${draft.qty}`,`شهر تحویل: ${draft.city}`,`زمان موردنیاز: ${draft.time}`,draft.note?`توضیحات: ${draft.note}`:''].filter(Boolean).join('\n')
 try{
  state.busy=true;render()
  const {data,error}=structured
   ?await supabase.rpc('ls_submit_structured_quote',{p_notes:notes,p_vendor_ids:draft.vendorIds,p_lines:lines})
   :await supabase.rpc('ls_submit_quote',{p_notes:notes,p_vendor_ids:draft.vendorIds})
  if(error)throw error
  const quoteId=typeof data==='string'?data:data?.id
  if(!quoteId)throw new Error('درخواست ثبت شد، اما تأیید نهایی دریافت نشد. وضعیت درخواست‌ها را بررسی کنید.')
  state.rfqDraft=null;state.rfqPrefill='';state.selectedVendorIds=[];state.rfqLines=[];state.rfqMode='text';state.rfqSuccess=String(quoteId).slice(0,8).toUpperCase()
  if(state.cart.length){state.cart=[];saveCart(state.cart,localStorage)}
  await loadOperationalData();state.view='rfq';history.replaceState({},'', '#/rfq');render();toast('درخواست ثبت و به فروشنده‌های انتخاب‌شده ارسال شد.')
 }catch(err){console.error('RFQ submission failed:',err);toast(`ثبت درخواست ناموفق بود: ${errorText(err)}`,'error')}finally{state.busy=false;render()}
}
function submitQuote(){
 const draft=cartQuoteDraft(state.cart,products)
 if(!draft.selected.length){toast('سبد استعلام خالی است');return}
 if(draft.missing){toast('کالای نامشخص را از سبد حذف کنید تا استعلام کامل شود.','error');return}
 const productText=draft.selected.map(line=>`${line.product.name} — ${line.product.spec}`).join('، ')
 const qtyText=draft.selected.map(line=>{const unit=line.product.unitCode||line.product.unit||'';return `${line.quantity}${unit?` ${unitLabel(unit)}`:''}`}).join('، ')
 state.rfqPrefill=productText
 state.rfqDraft={product:productText,qty:qtyText,city:'',time:'فوری',note:'درخواست از سبد محصولات انتخاب‌شده با مقدارهای ثبت‌شده.',vendorIds:[]}
 state._cartModal=false;go('rfq')
}
function openBlog(slug){state.blogPost=slug;go('blog')}
function closeBlog(){state.blogPost=null;go('blog')}
function go(v){setDrawer(false);deskMenu(false);state.view=v;if(v!=='blog')state.blogPost=null;state.mega=null;state.authMessage='';history.pushState({},'',`#/${v}`);if(v==='staff')loadWorkspaces().then(()=>{render();if(!state.workspaces.length)toast('این حساب فضای کاری تخصصی فعالی ندارد.','warning')});else render();if(['customer','vendor','inventory','orders','rfq','users','admin','favorites','products'].includes(v)&&state.user&&!fav.loaded)loadFavorites(supabase,state.user.id).then(render);if(['customer','vendor','inventory','orders','rfq','users','admin'].includes(v))loadOperationalData().then(render);if(v==='finance'){loadOperationalData().then(render);loadFinance()};if(v==='vendorFinance')loadOperationalData().then(render);window.scrollTo({top:0,behavior:'smooth'})}
function filter(c){state.category=c;state.query='';go('products')}
function setQuery(q){setFilter('query',q)}
function runEstimate(){
 const area=Number(normalizeDigits(document.querySelector('#estArea')?.value||0)),floors=Number(normalizeDigits(document.querySelector('#estFloors')?.value||1))
 if(!Number.isFinite(area)||area<=0||!Number.isInteger(floors)||floors<=0){toast('مساحت و تعداد طبقات معتبر وارد کنید.','error');return}
 state.estimate={area,floors,items:[{name:'میلگرد و آرماتور',qty:'مقدار پس از تعیین نقشه'},{name:'تیرآهن و مقاطع فلزی',qty:'مقدار پس از تعیین نقشه'},{name:'ورق، اتصالات و متعلقات',qty:'مقدار پس از تعیین نقشه'}]}
 render()
}
async function tool(x){
 if(x==='برآورد پروژه'||x==='ماشین‌حساب سه‌بعدی'){go('calc3d');return}
 if(x==='محاسبه وزن'){
  const values=await promptDialog('محاسبه وزن کل',[
   {name:'weight',label:'وزن هر شاخه (کیلوگرم)',type:'number',min:'0.001',step:'0.001',required:true},
   {name:'count',label:'تعداد شاخه',type:'number',min:'1',step:'1',required:true}
  ],{description:'این ابزار فقط وزن اعلام‌شده شما را محاسبه می‌کند و وزن فنی کالا را تأیید نمی‌کند.',confirmText:'محاسبه'})
  if(!values)return
  const weight=Number(normalizeDigits(values.weight)),count=Number(normalizeDigits(values.count))
  if(!Number.isFinite(weight)||!Number.isInteger(count)||weight<=0||count<=0)return toast('وزن و تعداد شاخه باید عدد مثبت باشند.','error')
  toast(`وزن کل: ${money(weight*count)} کیلوگرم (${money(weight*count/1000)} تن)`)
 }
 else if(x==='تبدیل واحد'){
  const values=await promptDialog('تبدیل کیلوگرم و تن',[{name:'weight',label:'مقدار (کیلوگرم)',type:'number',min:'0',step:'0.001',required:true}],{description:'۱ تن برابر با ۱۰۰۰ کیلوگرم است.',confirmText:'تبدیل'})
  if(!values)return
  const weight=Number(normalizeDigits(values.weight))
  if(!Number.isFinite(weight)||weight<0)return toast('مقدار معتبر وارد کنید.','error')
  toast(`${money(weight)} کیلوگرم = ${money(weight/1000)} تن`)
 }
 else if(x==='مقایسه محصول'){go('products');toast('از کارت محصولات گزینه «مقایسه» را انتخاب کنید')}
 else if(x==='دستیار خرید'){go('ai')}
 else if(x==='بررسی تحویل'){go('orders')}
 else if(x==='کنترل کیفیت'){go('ai');toast('از کارشناس کیفیت و انطباق بخواهید نقاط بررسی سفارش مجاز را خلاصه کند.')}
 else toast(`ابزار «${x}» موقتاً در دسترس نیست. لطفاً بعداً دوباره تلاش کنید.`,'warning')
}
function persistCart(){
 if(!saveCart(state.cart,localStorage))toast('سبد در مرورگر ذخیره نشد؛ تنظیمات حریم خصوصی را بررسی کنید.','warning')
}
function addToCart(id){
 if(!products.some(product=>product.id===id))return toast('این کالا در کاتالوگ فعلی در دسترس نیست.','error')
 if(state.cart.some(item=>item.productId===id))return toast('این کالا از قبل در سبد استعلام است.')
 if(state.cart.length>=CART_MAX_ITEMS)return toast('حداکثر ۱۰۰ کالا در سبد مجاز است.','error')
 state.cart=addCartItem(state.cart,id)
 persistCart();render();toast('محصول با مقدار ۱ به سبد استعلام اضافه شد')
}
function updateCartQuantity(id,value){
 const quantity=normalizeCartQuantity(value)
 if(!quantity){toast('مقدار باید مثبت و حداکثر سه رقم اعشار باشد.','error');render();return}
 state.cart=updateCartItem(state.cart,id,quantity)
 persistCart();render()
}
function removeFromCart(id){state.cart=removeCartItem(state.cart,id);persistCart();render()}
function openCart(){state._cartModal=true;render()}function closeCart(){state._cartModal=false;render()}
let productOpenerId=null
async function openProduct(id){
 const opener=document.activeElement
 productOpenerId=opener?.classList?.contains('product-image')?opener.dataset.productId:null
 state.selected=id
 state.priceHistory[id]={status:'loading',rows:[]}
 render()
 if(!state.user||!supabase){state.priceHistory[id]={status:'auth',rows:[]};const target=document.querySelector(`[data-price-history="${CSS.escape(id)}"]`);if(target)target.innerHTML=priceHistoryHtml(id);return}
 const {data,error}=await supabase.rpc('ls_product_price_history',{p_product:id,p_limit:60})
 if(state.selected!==id)return
 state.priceHistory[id]=error?{status:'error',rows:[],message:errorText(error)}:{status:'ready',rows:Array.isArray(data)?data:[]}
 const target=document.querySelector(`[data-price-history="${CSS.escape(id)}"]`)
 if(target)target.innerHTML=priceHistoryHtml(id)
}
function closeProduct(){
 state.selected=null
 render()
 const opener=productOpenerId?[...document.querySelectorAll('.product-image')].find(button=>button.dataset.productId===productOpenerId):null
 productOpenerId=null
 opener?.focus()
}
function nextSlide(){state.slide=(state.slide+1)%3;render()}function prevSlide(){state.slide=(state.slide+2)%3;render()}function slideTo(i){state.slide=i;render()}
function focusSearch(){go('products');setTimeout(()=>document.querySelector('#productSearch')?.focus(),50)}
function toggleTheme(){state.darkMode=!state.darkMode;localStorage.setItem('sazeyar.theme',state.darkMode?'dark':'light');document.documentElement.dataset.theme=state.darkMode?'dark':'light';render()}
function setAuthRole(r){state.authRole=r;render()}
function toggleMenu(){setDrawer(!drawerOpen)}
function vendorProducts(id){const vendor=vendors.find(v=>v.id===id);state.query=vendor?.name||String(id);state.category='همه';go('products')}
function requestVendor(id){state.selectedVendorIds=[id];state.rfqDraft={...(state.rfqDraft||{}),vendorIds:[id]};go('rfq')}
function toggleProductForm(){state.showProductForm=!state.showProductForm;render()}

async function loadOperationalData(){
 const campaignUser=state.user?.id
 let owners=[]
 const errors=[]
 state.campaignSession=null;state.campaignOwners=[];state.campaigns=[];state.operationalError=''
 Object.keys(state.totals).forEach(key=>{state.totals[key]=0})
 if(!supabase||!state.user){state.myQuotes=[];state.myOffers=[];state.realOrders=[];state.vendorQuotes=[];state.myVendorIds=[];state.branches=[];state.operationalError='اطلاعات این حساب موقتاً در دسترس نیست.';return false}
 state.dataLoading=true
 state.realOrders=[];state.myQuotes=[];state.myOffers=[];state.vendorQuotes=[];state.myVendorIds=[];state.branches=[]
 try{
  const vendorRole=state.role?.startsWith('vendor')||isAdminRole(state.role)
  const [ordersPage,branchesRes,membersRes]=await Promise.all([
   fetchOperationalPage((from,to)=>supabase.from('ls_orders').select('id,order_number,customer_id,status,total_amount,currency,delivery_city,eta,created_at,vendor_id,quote_id,branch_id,ls_vendors(name,city),ls_quotes(notes),ls_order_items(offer_item_id,product_id,quantity,unit_price,unit,ls_products(name,specification)),ls_order_status_history(status,note,created_at,created_by)',{count:'exact'}).order('created_at',{ascending:false}).range(from,to),'orders'),
   supabase.from('ls_branches').select('id,name,city,company_id,ls_companies(name)').order('name',{ascending:true}).limit(100),
   vendorRole?supabase.from('ls_vendor_users').select('vendor_id,ls_vendors!inner(owner_id,status,verified)').eq('user_id',campaignUser).eq('ls_vendors.status','active').eq('ls_vendors.verified',true):Promise.resolve({data:[],error:null})
  ])
  if(!ordersPage.error){state.realOrders=ordersPage.data||[];state.totals.orders=ordersPage.model.count}else{errors.push(`سفارش‌ها: ${errorText(ordersPage.error)}`);console.warn('Orders load:',ordersPage.error.message)}
  if(!branchesRes.error)state.branches=branchesRes.data||[];else errors.push(`شعب: ${errorText(branchesRes.error)}`)
  if(membersRes.error)errors.push(`فروشگاه‌های متصل: ${errorText(membersRes.error)}`)
  const members=membersRes.error?[]:(membersRes.data||[])
  owners=state.role==='vendor_owner'?members.filter(member=>member.ls_vendors?.owner_id===campaignUser).map(member=>member.vendor_id):[]
  state.myVendorIds=[...new Set(members.map(member=>member.vendor_id))]
  if(state.role==='customer'){
   const quotePage=await fetchOperationalPage((from,to)=>supabase.from('ls_quotes').select('id,customer_id,vendor_id,status,request_mode,notes,requested_at,expires_at,ls_quote_items(id,product_id,requested_quantity,requested_unit,notes,ls_products(name,specification))',{count:'exact'}).eq('customer_id',campaignUser).order('requested_at',{ascending:false}).range(from,to),'quotes')
   if(quotePage.error){errors.push(`استعلام‌ها: ${errorText(quotePage.error)}`);state.myQuotes=[]}else{state.myQuotes=quotePage.data||[];state.totals.quotes=quotePage.model.count}
   const ids=state.myQuotes.map(quote=>quote.id)
   if(ids.length){
    const {data:offers,error}=await supabase.from('ls_quote_offers').select('id,quote_id,vendor_id,status,total_amount,currency,delivery_days,notes,valid_until,created_at,ls_quote_offer_items(id,quote_item_id,product_id,quantity,unit_price,unit,ls_products(name,specification)),ls_vendors(name,city)').in('quote_id',ids).order('created_at',{ascending:false})
    if(!error)state.myOffers=(offers||[]).map(offer=>({...offer,vendorName:(Array.isArray(offer.ls_vendors)?offer.ls_vendors[0]:offer.ls_vendors)?.name||'فروشنده'}))
    else{state.myOffers=[];errors.push(`پیشنهادها: ${errorText(error)}`);console.warn('Offers load:',error.message)}
   }
  }
  if(state.role?.startsWith('vendor')&&state.myVendorIds.length){
   const assignmentPage=await fetchOperationalPage((from,to)=>supabase.from('ls_quote_vendor_assignments').select('quote_id,vendor_id,created_at',{count:'exact'}).in('vendor_id',state.myVendorIds).order('created_at',{ascending:false}).range(from,to),'vendorQuotes')
   const assignments=assignmentPage.error?[]:(assignmentPage.data||[])
   if(assignmentPage.error)errors.push(`تخصیص استعلام‌ها: ${errorText(assignmentPage.error)}`)
   else state.totals.vendorQuotes=assignmentPage.model.count
   const ids=assignments.map(assignment=>assignment.quote_id)
   let allQuotes=[]
   if(ids.length){
    const {data,error}=await supabase.from('ls_quotes').select('id,customer_id,vendor_id,status,request_mode,notes,requested_at,expires_at,ls_quote_items(id,product_id,requested_quantity,requested_unit,notes,ls_products(name,specification))').in('id',ids)
    if(error)errors.push(`استعلام‌های فروشنده: ${errorText(error)}`)
    else allQuotes=data||[]
   }
   const byId=new Map(allQuotes.map(quote=>[quote.id,quote]))
   state.vendorQuotes=ids.map(id=>byId.get(id)).filter(Boolean).map(quote=>({...quote,eligibleStores:eligibleStores(quote,state.myVendorIds,assignments)}))
  }
  if(isAdminRole(state.role)){
   const [profilesPage,vendorsPage,contactsPage]=await Promise.all([
    fetchOperationalPage((from,to)=>supabase.from('ls_profiles').select('id,full_name,phone,role,created_at',{count:'exact'}).order('created_at',{ascending:false}).range(from,to),'adminProfiles'),
    fetchOperationalPage((from,to)=>supabase.from('ls_vendors').select('id,name,city,status,verified,owner_id',{count:'exact'}).order('created_at',{ascending:false}).range(from,to),'adminVendors'),
    fetchOperationalPage((from,to)=>supabase.from('ls_contact_requests').select('id,full_name,phone,topic,message,status,created_at',{count:'exact'}).order('created_at',{ascending:false}).range(from,to),'contacts')
   ])
   state.adminProfiles=profilesPage.error?[]:(profilesPage.data||[]);state.totals.adminProfiles=profilesPage.error?0:profilesPage.model.count
   state.adminVendors=vendorsPage.error?[]:(vendorsPage.data||[]);state.totals.adminVendors=vendorsPage.error?0:vendorsPage.model.count
   state.contactRequests=contactsPage.error?[]:(contactsPage.data||[]);state.totals.contacts=contactsPage.error?0:contactsPage.model.count
   if(profilesPage.error)errors.push(`کاربران: ${errorText(profilesPage.error)}`)
   if(vendorsPage.error)errors.push(`فروشندگان: ${errorText(vendorsPage.error)}`)
   if(contactsPage.error)errors.push(`تماس‌ها: ${errorText(contactsPage.error)}`)
  }else{state.adminProfiles=[];state.adminVendors=[];state.contactRequests=[]}
  if(isAdminRole(state.role)||state.myVendorIds.length){
   const campaignPage=await fetchOperationalPage((from,to)=>{
    let query=supabase.from('ls_ad_campaigns').select('id,vendor_id,name,placement,status,budget,starts_at,ends_at',{count:'exact'}).order('created_at',{ascending:false})
    if(!isAdminRole(state.role))query=query.in('vendor_id',state.myVendorIds)
    return query.range(from,to)
   },'campaigns')
   if(campaignPage.error)errors.push(`کمپین‌ها: ${errorText(campaignPage.error)}`)
   else{state.campaigns=campaignPage.data||[];state.totals.campaigns=campaignPage.model.count}
  }
  if(state.user?.id===campaignUser){state.campaignOwners=owners;state.campaignSession=campaignUser}
 }catch(err){errors.push(errorText(err));console.error('Operational data load failed:',err)}finally{state.dataLoading=false;if(errors.length)state.operationalError=`دریافت برخی اطلاعات انجام نشد: ${errors.join(' · ')}`}
 return errors.length===0
}
async function refreshOperationalData(){
 await loadCatalog()
 const loaded=await loadOperationalData()
 render()
 const catalogOk=state.catalogSource==='live'
 if(loaded&&catalogOk)toast('اطلاعات با موفقیت به‌روزرسانی شد')
 else toast(`تازه‌سازی کامل انجام نشد. ${state.operationalError||state.catalogError&&errorText(state.catalogError)||'دریافت اطلاعات بازار را دوباره بررسی کنید.'}`,'warning')
}
async function loadNotifications(silent=false){
 const box=state.notifications
 if(!supabase||!state.user||box.loading)return
 box.loading=true
 try{
  const {data,error}=await supabase.rpc('ls_list_notifications_054',{p_limit:20,p_unread_only:false})
  if(error)throw error
  box.items=Array.isArray(data?.items)?data.items:[]
  box.unread=Number(data?.unread||0)
  box.error=null;box.missing=false;box.loaded=true
 }catch(err){
  box.error=err;box.missing=isMissingFunction(err);box.loaded=true
  if(!box.missing)console.warn('Notifications are unavailable:',err)
 }
 box.loading=false
 if(!silent)render()
}
function toggleInbox(){state.notifications.open=!state.notifications.open;render();if(state.notifications.open&&!state.notifications.loaded)void loadNotifications()}
function closeInbox(){if(state.notifications.open){state.notifications.open=false;render()}}
function refreshNotifications(){void loadNotifications()}
async function markNotification(id){
 const box=state.notifications
 const item=box.items.find(row=>String(row.id)===String(id))
 if(!item||!supabase||item.read_at)return
 const {error}=await supabase.rpc('ls_mark_notification_054',{p_id:id,p_read:true})
 if(error){toast(`ثبت خوانده‌شدن انجام نشد: ${errorText(error)}`,'warning');return}
 item.read_at=new Date().toISOString()
 box.unread=Math.max(0,box.unread-1)
 render()
}
async function markAllNotifications(){
 const box=state.notifications
 if(!supabase||!box.unread)return
 const {data,error}=await supabase.rpc('ls_mark_all_notifications_054')
 if(error){toast(`علامت‌گذاری اعلان‌ها انجام نشد: ${errorText(error)}`,'warning');return}
 const now=new Date().toISOString()
 box.items=box.items.map(item=>({...item,read_at:item.read_at||now}))
 box.unread=0
 render()
 if(Number(data||0)>0)toast('همه اعلان‌ها خوانده‌شده شدند.')
}
async function signOut(){setDrawer(false);clearFavorites();if(!supabase){state.user=null;state.profile=null;state.role='guest';state.workspaces=[];go('home');return}const {error}=await supabase.auth.signOut();if(error){toast(`خروج انجام نشد: ${errorText(error)}`);return}state.user=null;state.profile=null;state.role='guest';state.workspaces=[];state.workspaceError='';state.pendingVendorApplication=null;state.myQuotes=[];state.myOffers=[];state.realOrders=[];state.vendorQuotes=[];state.myVendorIds=[];state.branches=[];state.view='home';history.replaceState({},'', '#/home');render();toast('با موفقیت از حساب خارج شدید')}
function offerForm(q,v){
 const quoteId=typeof q==='string'?q:q.id
 const structured=q.request_mode==='structured',items=quoteItems(q)
 const stock=products.filter(p=>p.vendorId===v)
 const fields=structured
  ?items.map(item=>{const product=Array.isArray(item.ls_products)?item.ls_products[0]:item.ls_products;return `<fieldset data-product="${jsValue(item.product_id)}" data-quote-item="${jsValue(item.id)}" data-quantity="${esc(item.requested_quantity)}"><legend>${esc(product?.name||'کالای ثبت‌شده')} — ${esc(product?.specification||'')}</legend><p>مقدار درخواستی: ${money(item.requested_quantity)} ${esc(unitName(item.requested_unit))}</p><label>قیمت واحد (${esc(unitName(item.requested_unit))})<input name="price" type="number" min="0.01" step="0.01" required></label></fieldset>`}).join('')
  :stock.map(p=>`<fieldset data-product="${jsValue(p.id)}"><legend>${esc(p.name)} — ${esc(p.spec)}</legend><label>مقدار<input name="qty" type="number" min="0.001" step="0.001"></label><label>قیمت واحد (${esc(p.unit)})<input name="price" type="number" min="0.01" step="0.01"></label></fieldset>`).join('')
 const unavailable=structured?!items.length:!stock.length
 return `<details><summary>پیشنهاد از ${esc(vendors.find(x=>x.id===v)?.name||'فروشگاه')}</summary>${unavailable?(structured?'اقلام دقیق این درخواست در دسترس نیست؛ فهرست را تازه کنید.':'کالای فعالی برای پیشنهاد در فهرست بارگذاری‌شده نیست.'):`<form onsubmit="event.preventDefault();app.submitOffer(this,'${jsValue(quoteId)}','${jsValue(v)}')"><p>${structured?'برای هر قلم درخواست فقط قیمت واحد را وارد کنید؛ مقدار و واحد قابل تغییر نیستند.':'فقط ردیف‌های مورد پیشنهاد را پر کنید.'}</p>${fields}<label>تحویل (روز)<input name="days" type="number" min="1" max="3650" value="3" required></label><label>شرایط پیشنهاد<textarea name="note" maxlength="2000"></textarea></label><button class="primary-button">ثبت پیشنهاد این فروشگاه</button></form>`}</details>`
}
async function submitOffer(form,quoteId,vendorId){
 const quote=state.vendorQuotes.find(q=>q.id===quoteId)
 if(!quote?.eligibleStores.includes(vendorId))return toast('فروشگاه برای این درخواست مجاز نیست','error')
 const button=form.querySelector('button');if(button.disabled)return;button.disabled=true
 try{
  const structured=quote.request_mode==='structured'
  const rows=[...form.querySelectorAll('[data-product]')].map(el=>({quote_item_id:el.dataset.quoteItem||'',product_id:el.dataset.product,quantity:structured?decimalText(el.dataset.quantity):el.querySelector('[name=qty]').value,unit_price:el.querySelector('[name=price]').value}))
  const lines=structured?structuredOfferLines(rows):offerLines(rows)
  const {error}=await supabase.rpc('ls_submit_itemized_offer',{p_quote:quoteId,p_vendor:vendorId,p_days:Number(form.elements.days.value),p_note:form.elements.note.value.trim(),p_lines:lines})
  if(error)throw error;await loadOperationalData();render();toast('پیشنهاد و اقلام ثبت شدند')
 }catch(e){toast(e.code==='23505'?'این فروشگاه قبلاً پیشنهاد ثبت کرده است':`ثبت پیشنهاد ناموفق بود: ${errorText(e)}`,'error')}finally{button.disabled=false}
}
async function acceptOffer(offerId){
 if(!supabase||!state.user){toast('ابتدا وارد حساب خریدار شوید.','warning');return null}
 return checkoutOffer(offerId,supabase,toast,async()=>{await loadOperationalData();render()})
}
async function confirmDelivery(id){
 const order=(state.realOrders||[]).find(row=>row.id===id)
 if(!order||state.role!=='customer'||order.customer_id!==state.user?.id)return toast('تأیید تحویل فقط برای خریدار این سفارش مجاز است.','error')
 await confirmOrderDelivery(supabase,order,{toast,onConfirmed:async()=>{await loadOperationalData();state.orderDetail=null;render()}})
}
function showOrderDetail(id){state.orderDetail=state.realOrders.find(o=>o.id===id)||null;render()}
function closeOrderDetail(){state.orderDetail=null;render()}
async function assignOrderBranch(id){
 if(!supabase||state.role!=='customer')return toast('تخصیص شعبه فقط برای خریدار مجاز است.','error')
 const branchId=document.querySelector(`#order-branch-${CSS.escape(id)}`)?.value||null
 const {error}=await supabase.rpc('ls_assign_order_branch',{p_order:id,p_branch:branchId})
 if(error){toast(`ذخیره شعبه ناموفق بود: ${errorText(error)}`,'error');return}
 await loadOperationalData();state.orderDetail=state.realOrders.find(o=>o.id===id)||null;render();toast('شعبهٔ سفارش ذخیره شد')
}
async function saveSettings(){if(!supabase||!state.user){toast('برای ذخیره تنظیمات وارد شوید');return}const full_name=document.querySelector('#settingName')?.value.trim()||'';const phone=document.querySelector('#settingPhone')?.value.trim()||null;const {data,error}=await supabase.from('ls_profiles').update({full_name,phone}).eq('id',state.user.id).select('id,full_name,phone,role,avatar_url').single();if(error){toast(`ذخیره تنظیمات ناموفق بود: ${errorText(error)}`);return}state.profile=data;state.settings.notifications=document.querySelector('#settingNotifications')?.value==='on';state.settings.language=document.querySelector('#settingLanguage')?.value||'fa';localStorage.setItem('sazeyar.settings',JSON.stringify(state.settings));render();toast('اطلاعات حساب و ترجیحات ذخیره شد')}
async function createProduct(){if(!supabase||!state.user){toast('ابتدا وارد حساب شوید');return}if(!state.myVendorIds.length&&!isAdminRole(state.role)){toast('حساب شما هنوز به فروشگاه تأییدشده متصل نیست');return}const name=document.querySelector('#newProductName')?.value.trim()||'';const spec=document.querySelector('#newProductSpec')?.value.trim()||'';const unit=document.querySelector('#newProductUnit')?.value||'kg';const price=Number(document.querySelector('#newProductPrice')?.value||0);const stock=Number(document.querySelector('#newProductStock')?.value||0);const vendorId=document.querySelector('#newProductVendor')?.value||state.myVendorIds[0]||'';if(!vendorId||!name||!spec||(!state.editProductId&&(price<=0||stock<0))){toast('فروشگاه، نام، مشخصات، قیمت و موجودی معتبر وارد کنید');return}let productId=state.editProductId;if(productId){const current=products.find(p=>p.id===productId);if(!current||(!isAdminRole(state.role)&&!state.myVendorIds.includes(current.vendorId))){toast('اجازه ویرایش این محصول را ندارید');return}const {error}=await supabase.from('ls_products').update({name,specification:spec,city:vendors.find(v=>v.id===current.vendorId)?.city||null}).eq('id',productId);if(error){toast(`ویرایش محصول ناموفق بود: ${errorText(error)}`);return}state.editProductId=null;state.showProductForm=false;await loadCatalog();render();toast('اطلاعات کالا بدون تغییر قیمت یا موجودی ذخیره شد');return}else{const {error}=await supabase.rpc('ls_create_stocked_product',{p_vendor:vendorId,p_name:name,p_spec:spec,p_unit:unit,p_price:price,p_stock:stock});if(error){toast(`ثبت محصول ناموفق بود: ${errorText(error)}`);return}}await loadCatalog();await loadOperationalData();state.showProductForm=false;state.editProductId=null;render();toast(isAdminRole(state.role)?'محصول ذخیره شد':'محصول در انتظار بررسی مدیر است')}
function editProduct(id){const p=products.find(x=>x.id===id);if(!p){toast('محصول پیدا نشد');return}if(!isAdminRole(state.role)){toast('ویرایش کالای منتشرشده با مدیر است');return}state.editProductId=id;state.showProductForm=true;render()}
function cancelProductEdit(){state.editProductId=null;state.showProductForm=false;render()}
async function archiveProduct(id){
 if(!supabase){toast('سرویس موقتاً در دسترس نیست؛ لطفاً بعداً تلاش کنید.','warning');return}
 const product=products.find(x=>x.id===id)
 if(!product||!isAdminRole(state.role)){toast('اجازه بایگانی این محصول را ندارید.','error');return}
 if(!await confirmDialog('بایگانی محصول',`محصول «${product.name}» از کاتالوگ فعال خارج می‌شود و در جست‌وجوی عمومی دیده نخواهد شد.`,{confirmText:'بایگانی محصول'}))return
 const {error}=await supabase.from('ls_products').update({status:'archived'}).eq('id',id)
 if(error){toast(`بایگانی محصول ناموفق بود: ${errorText(error)}`,'error');return}
 await loadCatalog();render();toast('محصول بایگانی شد')
}

function action(x){if(x==='مقایسه محصول'){go('products');return}toast(`این عملیات موقتاً در دسترس نیست: ${x}. لطفاً بعداً دوباره تلاش کنید.`)}
async function updateContactStatus(id){if(!supabase||!isAdminRole(state.role)){toast('این عملیات فقط برای مدیر مجاز است');return}const status=document.querySelector(`#contact-status-${CSS.escape(id)}`)?.value;if(!['new','in_progress','closed'].includes(status)){toast('وضعیت معتبر انتخاب کنید');return}const {error}=await supabase.from('ls_contact_requests').update({status}).eq('id',id);if(error){toast(`ذخیره وضعیت درخواست ناموفق بود: ${errorText(error)}`);return}await loadOperationalData();render();toast('وضعیت درخواست تماس ذخیره شد')}
async function approveVendor(id){
 if(!supabase||!isAdminRole(state.role)){toast('این عملیات فقط برای مدیر مجاز است.','error');return}
 if(!await confirmDialog('تأیید فروشگاه','فروشگاه تأیید می‌شود و دسترسی فروشندگی مالک حساب فعال خواهد شد. مدارک و اطلاعات فروشگاه را پیش از تأیید بررسی کنید.',{confirmText:'تأیید فروشگاه'}))return
 const {error}=await supabase.rpc('ls_admin_approve_vendor',{p_vendor_id:id})
 if(error){toast(`تأیید فروشنده ناموفق بود: ${errorText(error)}`,'error');return}
 await loadCatalog();await loadOperationalData();render();toast('فروشگاه تأیید و نقش مالک فعال شد')
}
async function requestVendorAccount(){
 if(!supabase||!state.user){toast('برای درخواست فروشندگی ابتدا وارد حساب شوید.','warning');return}
 const values=await promptDialog('درخواست عضویت فروشندگی',[
  {name:'name',label:'نام فروشگاه یا شرکت',value:state.profile?.full_name||'',required:true,maxlength:200},
  {name:'city',label:'شهر فروشگاه',required:true,maxlength:100},
  {name:'description',label:'توضیح کوتاه فعالیت',type:'textarea',maxlength:1000,placeholder:'محصولات یا حوزه فعالیت فروشگاه'}
 ],{description:'درخواست برای مدیر سامانه ارسال می‌شود و تا زمان تأیید، امکانات فروشندگی فعال نیست.',confirmText:'ثبت درخواست'})
 if(!values)return
 const {data,error}=await supabase.rpc('ls_request_vendor_account',{p_name:values.name.trim(),p_city:values.city.trim(),p_description:values.description?.trim()||null})
 if(error){toast(`ثبت درخواست فروشندگی ناموفق بود: ${errorText(error)}`,'error');return}
 await loadSession();go('vendorOnboarding');toast('درخواست فروشندگی ثبت شد و در انتظار بررسی است.')
}
function compareProduct(id){const wasIn=state.compare.includes(id);if(state.view!=='products'&&!wasIn){if(state.compare.length>=3){toast('حداکثر ۳ محصول را می‌توان هم‌زمان مقایسه کرد.','warning');return}state.compare.push(id);state.selected=null;go('products');toast('به مقایسه اضافه شد؛ محصول بعدی را انتخاب کنید.');return}uxToggleCompare(id);if(state.selected)render()}
function clearCompare(){uxClearCompare()}
function showUserDetail(id){state.userDetail=(state.adminProfiles||[]).find(u=>u.id===id)||null;render()}
function closeUserDetail(){state.userDetail=null;render()}
async function submitContact(){const full_name=document.querySelector('#contactName')?.value.trim()||'';const phone=document.querySelector('#contactPhone')?.value.trim()||'';const topic=document.querySelector('#contactTopic')?.value||'';const message=document.querySelector('#contactMessage')?.value.trim()||'';if(full_name.length<2||phone.length<7){toast('نام و شماره تماس معتبر وارد کنید','error');return}if(!supabase){toast('ثبت درخواست تماس موقتاً در دسترس نیست؛ لطفاً بعداً تلاش کنید.','warning');return}const {error}=await supabase.from('ls_contact_requests').insert({full_name,phone,topic,message:message||null});if(error){toast(`ثبت درخواست تماس ناموفق بود: ${errorText(error)}`,'error');return}render();toast('درخواست تماس در متالینو ثبت شد')}
async function createCampaign(){
 if(!supabase||!state.user){toast('ابتدا وارد حساب شوید.','warning');return}
 if(!state.myVendorIds.length&&!isAdminRole(state.role)){toast('حساب شما به فروشگاه متصل نیست.','warning');return}
 const available=isAdminRole(state.role)?(state.adminVendors.length?state.adminVendors:vendors):vendors.filter(v=>state.campaignOwners.includes(v.id))
 const options=available.filter(v=>v.status==='active'&&v.verified!==false).map(v=>({value:v.id,label:v.name}))
 if(!options.length){toast('فروشگاه فعال و تأییدشده‌ای برای ایجاد کمپین پیدا نشد.','warning');return}
 const values=await promptDialog('ایجاد کمپین',[
  {name:'vendor',label:'فروشگاه',type:'select',options,required:true},
  {name:'name',label:'نام کمپین',required:true,maxlength:200},
  {name:'placement',label:'جایگاه نمایش',type:'select',value:'category_featured',options:[{value:'category_featured',label:'دسته‌بندی‌های ویژه'},{value:'search_top',label:'بالای نتایج جست‌وجو'}],required:true}
 ],{description:'کمپین به‌صورت پیش‌نویس ساخته می‌شود و پس از بررسی فعال خواهد شد.',confirmText:'ساخت پیش‌نویس'})
 if(!values)return
 const {error}=await supabase.from('ls_ad_campaigns').insert({vendor_id:values.vendor,name:values.name.trim(),placement:values.placement,status:'draft'})
 if(error){toast(`ایجاد کمپین ناموفق بود: ${errorText(error)}`,'error');return}
 await loadOperationalData();render();toast('کمپین ایجاد شد')
}
function campaignActions(c){const admin=isAdminRole(state.role);if(!admin&&!state.campaignOwners.includes(c.vendor_id))return [];const out=[];if(admin||c.status==='draft')out.push(['edit','ویرایش'],['delete','حذف']);if(c.status==='draft')out.push(['pending','ارسال برای بررسی']);if(c.status==='active')out.push(['paused','توقف']);if(admin&&['paused','pending'].includes(c.status))out.push(['active','فعال‌سازی']);if(admin&&c.status==='pending')out.push(['draft','بازگشت برای اصلاح']);if(admin&&['active','paused'].includes(c.status))out.push(['completed','پایان کمپین']);return out}
async function manageCampaign(id,action){
 if(!state.user||state.campaignSession!==state.user.id)return
 const campaign=state.campaigns.find(x=>x.id===id)
 if(!campaign||!campaignActions(campaign).some(([key])=>key===action))return
 const table=supabase.from('ls_ad_campaigns');let query
 if(action==='delete'){
  if(!await confirmDialog('حذف کمپین',`کمپین «${campaign.name}» برای همیشه حذف می‌شود.`,{confirmText:'حذف کمپین'}))return
  query=table.delete()
 }else if(action==='edit'){
  const values=await promptDialog('ویرایش کمپین',[
   {name:'name',label:'نام کمپین',value:campaign.name,required:true,maxlength:200},
   {name:'placement',label:'جایگاه نمایش',value:campaign.placement,required:true,maxlength:100}
  ],{confirmText:'ذخیره تغییرات'})
  if(!values)return
  query=table.update({name:values.name.trim(),placement:values.placement.trim()})
 }else{
  const labels={pending:'ارسال برای بررسی',paused:'توقف کمپین',active:'فعال‌سازی کمپین',draft:'بازگشت به پیش‌نویس',completed:'پایان کمپین'}
  if(!await confirmDialog(labels[action]||'تغییر وضعیت',`وضعیت کمپین «${campaign.name}» تغییر خواهد کرد.`,{confirmText:'تأیید تغییر'}))return
  query=table.update({status:action})
 }
 const {data,error}=await query.eq('id',id).eq('vendor_id',campaign.vendor_id).eq('status',campaign.status).select('id').maybeSingle()
 await loadOperationalData();render();toast(error||!data?'تغییر ثبت نشد؛ وضعیت یا مجوز را بررسی کنید.':'تغییر ثبت شد',error||!data?'error':'success')
}
async function updateOrderStatus(id){
 const order=(state.realOrders||[]).find(o=>String(o.id)===String(id))
 if(!isAdminRole(state.role)||!order||!['pending','confirmed','quality_check'].includes(order.status)){toast('اجازه لغو این سفارش را ندارید.','error');return}
 const value=document.querySelector(`#order-status-${CSS.escape(id)}`)?.value
 if(value!=='cancelled'){toast('فقط لغو سفارش پس از بررسی مالی مجاز است.','warning');return}
 const note=await promptDialog('ثبت لغو سفارش',[{name:'note',label:'یادداشت بررسی و لغو',type:'textarea',maxlength:1000,placeholder:'دلیل لغو و نتیجه بررسی مالی؛ بدون اطلاعات حساس'}],{description:'اگر پرداخت تأییدشده‌ای وجود دارد، ابتدا باید بازگشت وجه کامل در بخش مالی ثبت شود.',confirmText:'ثبت لغو'})
 if(!note)return
 const result=await supabase.rpc('ls_update_order_status',{p_order_id:id,p_status:'cancelled',p_note:note.note?.trim()||''})
 if(!result)return
 const {error}=result
 if(error){const message=/finance reconciliation/i.test(error.message||'')?'ابتدا باید بازگشت وجه کامل همه پرداخت‌های تأییدشده را در بخش مالی ثبت کنید.':errorText(error);toast(`لغو سفارش ناموفق بود: ${message}`,'error');return}
 await loadOperationalData();render();toast('لغو سفارش و آزادسازی رزرو موجودی ثبت شد')
}
function transportEstimate(){
  const el=document.querySelector('#transportPrice')
  if(el)el.textContent='کرایه نهایی پس از تعیین مبدأ، مقصد، وزن بار و نوع خودرو توسط فروشنده اعلام می‌شود.'
}
document.documentElement.dataset.theme=state.darkMode?'dark':'light';
async function editDraft(id){
 const quote=state.myQuotes.find(x=>x.id===id&&x.status==='draft');if(!quote||!state.user)return
 const values=await promptDialog('ویرایش پیش‌نویس',[{name:'notes',label:'توضیحات درخواست',type:'textarea',value:quote.notes||'',maxlength:4000}],{description:'فقط توضیحات پیش‌نویس تغییر می‌کند و درخواست هنوز برای فروشندگان ارسال نشده است.',confirmText:'ذخیره پیش‌نویس'})
 if(!values)return
 const {data,error}=await supabase.from('ls_quotes').update({notes:values.notes.trim()}).eq('id',id).eq('customer_id',state.user.id).eq('status','draft').select('id').maybeSingle()
 if(error||!data)return toast(`پیش‌نویس تغییر نکرد: ${error?errorText(error):'اطلاعات را تازه کنید'}`,'error')
 await refreshOperationalData();toast('پیش‌نویس به‌روزرسانی شد')
}
initFinance({db:supabase,render:()=>render(),toast:(message,tone)=>toast(message,tone),getVendors:()=>state.adminVendors||[],getOrders:()=>state.realOrders||[]})
function reorder(id){
 const order=(state.realOrders||[]).find(row=>row.id===id)
 if(!order)return toast('سفارش پیدا نشد؛ فهرست را تازه کنید.','error')
 const result=reorderDraft(order,products)
 if(!result.total)return toast('این سفارش قلم قابل استعلام ندارد.','warning')
 state.rfqMode='text';state.rfqLines=[];state.rfqDraft=result.draft;state.rfqPrefill=result.draft.product
 state.selectedVendorIds=result.draft.vendorIds.filter(vendorId=>vendors.some(vendor=>vendor.id===vendorId&&vendor.verified))
 go('rfq')
 toast(result.missing?`پیش‌نویس خرید مجدد آماده شد؛ ${result.missing} کالای قبلی در کاتالوگ فعال نیست و باید دوباره استعلام شود.`:'پیش‌نویس خرید مجدد با مقدار و واحد قبلی آماده شد؛ قیمت و موجودی را دوباره تأیید کنید.',result.missing?'warning':'success')
}
function reorderStructured(id){
 const order=(state.realOrders||[]).find(row=>row.id===id)
 const result=order?reorderDraft(order,products):null
 if(!result?.structured||!vendors.some(vendor=>vendor.id===order.vendor_id&&vendor.verified))return toast('خرید مجدد دقیق فقط زمانی ممکن است که همه کالاها فعال و واحدهایشان تغییری نکرده باشد.','warning')
 state.rfqMode='structured';state.rfqDraft=result.draft;state.rfqPrefill=''
 state.rfqLines=result.lines.map(line=>({...line,id:crypto.randomUUID()}))
 state.selectedVendorIds=[order.vendor_id];go('rfq')
 toast('اقلام دقیق خرید مجدد آماده شد؛ قیمت و موجودی را دوباره تأیید کنید.')
}
async function toggleFavorite(id){const r=await toggleFav(supabase,state.user,id);render();toast(r.msg)}
initUx({state,getProducts:()=>products,esc,money,icon,img,jsValue,heart,fav,catalogNotice,applyFilters,toast,go,render,addToCart,openProduct,demoProduct:isDemoProduct})
window.app={render,openBlog,closeBlog,openWelcomeQuiz,dockAssistant,deskMenu,uxSet,uxClear,uxClearAll,uxToggleFilters,uxToggleCompare,uxClearCompare,uxOpenCompare,uxCloseCompare,uxCompareOpen,uxRequestPrice,setFilter,reorder,reorderStructured,toggleFav:toggleFavorite,checkout:b=>checkout(b,supabase,toast,async()=>{await loadOperationalData();render()}),purchases:b=>showPurchases(b,supabase,toast,async()=>{await loadOperationalData();render()}),recordPayment:id=>recordPayment(id,supabase,toast,async()=>{await loadOperationalData();render()}),confirmDelivery,shipDetails:id=>showShipment(supabase,id,state.user?.id,()=>state.user?.id),productValue:async(id,action,btn)=>{if(await changeValue(supabase,id,action,btn,toast)){await loadCatalog();render()}},reviewQueue,editDraft,toggleTheme,go,refreshVendorApplication,transportEstimate,filter,setQuery,openProduct,closeProduct,addToCart,updateCartQuantity,removeFromCart,openCart,setPage,closeCart,nextSlide,prevSlide,slideTo,priceWatchPick:v=>{state.priceWatch=v;render()},focusSearch,toggleMenu,signIn,signUp,signOut,requestPasswordReset,updatePassword,submitRfq,submitQuote,setRfqMode,setRfqVendor,updateRfqLine,addRfqLine,removeRfqLine,setAuthRole,runEstimate,tool,action,vendorProducts,requestVendor,refreshOperationalData,submitOffer,acceptOffer,showOrderDetail,closeOrderDetail,assignOrderBranch,saveSettings,toggleProductForm,createProduct,compareProduct,clearCompare,showUserDetail,closeUserDetail,submitContact,createCampaign,manageCampaign,updateOrderStatus,compareProduct,clearCompare,requestVendorAccount,approveVendor,updateContactStatus,editProduct,cancelProductEdit,archiveProduct,toggleInbox,closeInbox,refreshNotifications,markNotification,markAllNotifications}
window.addEventListener('hashchange',()=>{const v=(location.hash||'#/home').replace('#/','')||'home';if(state.view!==v){state.view=v;render()}})
window.addEventListener('popstate',()=>{const v=(location.hash||'#/home').replace('#/','')||'home';state.view=v;render()})
async function loadPlatformAppearance(){
 try{
  state.appearance=await loadAppearance(supabase)
  applyAppearance(state.appearance)
 }catch{
  state.appearance={...DEFAULT_APPEARANCE,updatedAt:null}
  applyAppearance(state.appearance)
 }
}
if(supabase)supabase.auth.onAuthStateChange(async(event)=>{if(event==='PASSWORD_RECOVERY'){state.view='resetPassword';state.authMessage='';state.authNotice='';history.replaceState({},'','#/resetPassword')}await loadSession();render()})
window.addEventListener('sazeyar:module-flags-changed',()=>{void loadViewFlags(state.user?supabase:null).then(()=>render())})
window.addEventListener('sazeyar:demo-changed',()=>{void Promise.all([loadDemoMode(),loadDemoManifest(),loadCatalog()]).then(()=>render())})
Promise.all([loadPlatformAppearance(),loadSession(),loadDemoMode(),loadDemoManifest(),initPlatform(supabase)]).finally(()=>render())

async function loadDemoMode(){
 if(!supabase){state.demoMode=null;return}
 try{
  const {data,error}=await supabase.rpc('ls_demo_mode_070')
  if(error)throw error
  state.demoMode=data&&typeof data==='object'?data:{active:false}
 }catch{state.demoMode={active:false}}
}
async function loadDemoManifest(){
 if(!supabase){state.demoManifest={active:false,products:new Set(),vendors:new Set()};return}
 try{
  const {data,error}=await supabase.rpc('ls_demo_public_072')
  if(error)throw error
  const manifest=Array.isArray(data)?(data[0]||{}):(data||{})
  state.demoManifest={active:Boolean(manifest.active),products:new Set((manifest.product_ids||[]).map(String)),vendors:new Set((manifest.vendor_ids||[]).map(String))}
 }catch{state.demoManifest={active:false,products:new Set(),vendors:new Set()}}
}

function demoBanner(){
 if(!state.demoMode?.active) return ''
 const canManage=state.role==='super_admin'
 return `<div class="demo-banner" role="status"><span class="demo-banner-badge">نمایشی</span><span>این محیط با دادهٔ نمایشی در حالت اوج فعالیت است؛ اطلاعات آن واقعی نیست.</span>${canManage?'<a class="demo-banner-link" href="#/control">مدیریت و پاک‌سازی</a>':''}</div>`
}


/* ───── interactions for the SazeYar markup (event delegation, bound once) ───── */
const $ = (sel, root=document) => root.querySelector(sel)
function setMega(open){
  const m=$('#mega'); if(!m) return
  open=Boolean(open)&&innerWidth>=HEADER_DESKTOP_WIDTH
  if(!open&&m.contains(document.activeElement)){
   const trigger=$('[data-act="mega"]')
   ;(trigger?.offsetParent!==null?trigger:$('#headerSearch'))?.focus({preventScroll:true})
  }
  m.classList.toggle('invisible',!open); m.classList.toggle('opacity-0',!open)
  m.classList.toggle('visible',open); m.classList.toggle('opacity-100',open)
  m.inert=!open
  const b=$('[data-act="mega"]'); if(b) b.setAttribute('aria-expanded',String(open))
}
let drawerReturnFocus=null
let drawerPreviousOverflow=''
let drawerPreviousHtmlOverflow=''
let drawerOpen=false
const drawerInertStates=new WeakMap()
function setDrawer(open){
 const drawer=$('#drawer'),panel=$('#drawerPanel')
 if(!drawer||!panel)return
 open=Boolean(open)&&innerWidth<HEADER_DESKTOP_WIDTH
 if(!open&&!drawerOpen)return
 const backdrop=drawer.querySelector(':scope > .mobile-drawer-backdrop')
 if(open&&!drawerOpen){
  drawerReturnFocus=$('[data-act="menu-open"]')
  drawerPreviousOverflow=document.body.style.overflow
  drawerPreviousHtmlOverflow=document.documentElement.style.overflow
  document.body.style.overflow='hidden'
  document.documentElement.style.overflow='hidden'
  document.querySelectorAll('header,main,footer,.role-nav,.site-skip,.mobile-dock,.notif-panel,.notif-toggle,.cart-dock,.guide-dock,.syt-launch').forEach(element=>{
   drawerInertStates.set(element,element.inert)
   element.inert=true
  })
 }
 drawerOpen=open
 document.body.classList.toggle('drawer-open',open)
 drawer.classList.toggle('pointer-events-none',!open)
 backdrop?.classList.toggle('opacity-0',!open)
 backdrop?.classList.toggle('opacity-100',open)
 panel.classList.toggle('translate-x-full',!open)
 panel.inert=!open
 panel.setAttribute('aria-hidden',String(!open))
 $('[data-act="menu-open"]')?.setAttribute('aria-expanded',String(open))
 if(open){
  panel.querySelector('[data-act="menu-close"]')?.focus({preventScroll:true})
  return
 }
 document.querySelectorAll('header,main,footer,.role-nav,.site-skip,.mobile-dock,.notif-panel,.notif-toggle,.cart-dock,.guide-dock,.syt-launch').forEach(element=>{
  if(!drawerInertStates.has(element))return
  element.inert=drawerInertStates.get(element)
  drawerInertStates.delete(element)
 })
 document.body.style.overflow=drawerPreviousOverflow
 document.documentElement.style.overflow=drawerPreviousHtmlOverflow
 if(drawerReturnFocus?.isConnected){
  const target=drawerReturnFocus.offsetParent!==null?drawerReturnFocus:$('#headerSearch')
  target?.focus({preventScroll:true})
 }
 drawerReturnFocus=null
}
window.addEventListener('resize',()=>{
 if(innerWidth>=HEADER_DESKTOP_WIDTH)setDrawer(false)
 else setMega(false)
})
function heroTab(i){
  const t=heroTabs[i]; if(!t) return
  document.querySelectorAll('[data-act="hero-tab"]').forEach(b=>{
    const on=Number(b.dataset.i)===i
    b.setAttribute('aria-selected',String(on))
    b.classList.toggle('bg-paper',on); b.classList.toggle('text-forest-800',on); b.classList.toggle('shadow-card',on)
    b.classList.toggle('text-mute',!on); b.classList.toggle('hover:text-ink',!on)
  })
  const q=$('#heroQ'); if(q) q.placeholder=t.ph
  if(t.chips){ document.querySelectorAll('[data-act="chip"]').forEach((c,k)=>{c.textContent=t.chips[k]||''}) }
  else { document.querySelectorAll('[data-act="chip"]').forEach((c,k)=>{c.textContent=heroChipsDefault[k]}) }
}
function faqToggle(btn){
  const wrap=btn.parentElement, open=btn.getAttribute('aria-expanded')==='true'
  document.querySelectorAll('[data-act="faq"]').forEach(b=>{
    const w=b.parentElement; w.querySelector(':scope > p')?.remove()
    b.setAttribute('aria-expanded','false')
    const ic=b.lastElementChild; if(ic) ic.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M5 12h14"></path><path d="M12 5v14"></path></svg>'
  })
  if(!open){
    btn.setAttribute('aria-expanded','true')
    btn.lastElementChild.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4" aria-hidden="true"><path d="M5 12h14"></path></svg>'
    const p=document.createElement('p'); p.className='animate-rise px-6 pb-6 text-sm leading-8 text-mute'
    p.textContent=faqAnswers[Number(btn.dataset.i)]||''; wrap.appendChild(p)
  }
}
document.addEventListener('click',e=>{
  const t=e.target
  const act=t.closest('[data-act]')
  if(act){
    const a=act.dataset.act
    if(a==='skip-content'){ e.preventDefault(); $('#mainContent')?.focus(); return }
    if(a==='mega'){ e.preventDefault(); setMega($('#mega')?.classList.contains('invisible')); return }
    if(a==='menu-open'){ setDrawer(true); return }
    if(a==='menu-close'){ setDrawer(false); return }
    if(a==='hero-tab'){ e.preventDefault(); heroTab(Number(act.dataset.i)); return }
    if(a==='chip'){ e.preventDefault(); const q=$('#heroQ'); if(q){q.value=act.textContent.trim();q.focus()}; return }
    if(a==='faq'){ e.preventDefault(); faqToggle(act); return }
  }
  const cat=t.closest('[data-cat]')
  if(cat){ e.preventDefault(); setMega(false); setDrawer(false); filter(cat.dataset.cat); return }
  const go_=t.closest('[data-go]')
  if(go_){ e.preventDefault(); setMega(false); setDrawer(false); go(go_.dataset.go); return }
  if(!t.closest('#mega')) setMega(false)
})
document.addEventListener('submit',e=>{
  const f=e.target.closest('form[data-act]'); if(!f) return
  e.preventDefault()
  const q=(new FormData(f).get('q')||$('#heroQ',f)?.value||'').toString().trim()
  state.query=q; state.category='همه'; setDrawer(false); go('products')
})
document.addEventListener('input',e=>{ if(e.target.matches('[data-act="transport"]')) transportEstimate() })
document.addEventListener('pointerover',e=>{
 if(e.pointerType==='mouse'&&matchMedia('(hover: hover)').matches&&e.target.closest('[data-act="mega"]'))setMega(true)
})
document.addEventListener('pointerout',e=>{
 const h=e.target.closest?.('#siteHeader')
 if(e.pointerType==='mouse'&&h&&!h.contains(e.relatedTarget))setMega(false)
})
document.addEventListener('focusout',e=>{
 const h=e.target.closest?.('#siteHeader')
 if(h&&!h.contains(e.relatedTarget))setMega(false)
})
document.addEventListener('keydown',e=>{
 if(e.key==='ArrowDown'&&e.target.closest('[data-act="mega"]')&&innerWidth>=HEADER_DESKTOP_WIDTH){
  e.preventDefault();setMega(true);$('#mega a')?.focus();return
 }
 if(e.key==='Escape'&&$('#mega')?.inert===false){
  e.preventDefault();setMega(false);$('[data-act="mega"]')?.focus()
 }
})
window.addEventListener('scroll',()=>{
  const h=$('#siteHeader'); if(!h) return
  const on=window.scrollY>8
  h.classList.toggle('border-transparent',!on); h.classList.toggle('border-line',on)
  h.classList.toggle('bg-paper',!on); h.classList.toggle('bg-paper/90',on); h.classList.toggle('backdrop-blur',on)
},{passive:true})

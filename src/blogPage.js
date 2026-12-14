import { blogPosts, postBySlug } from './blogPosts.js'
import { esc, faNumber, unitLabel } from './uiKit.js'
import { sectionLoaderHtml } from './loaders.js'
import { images, imageFor } from './productImages.js'

const KIND_LABEL = { edu: 'آموزشی', compare: 'مقایسه‌ای', practical: 'کاربردی' }
const PAGE_SIZE = 9

const dateFa = value => value
  ? new Intl.DateTimeFormat('fa-IR', { year: 'numeric', month: 'long', day: 'numeric' }).format(new Date(value))
  : ''
const coverFor = row => images[row.cover] || imageFor(row.category_name, row.title)
const priceFa = product => product.price == null
  ? 'استعلام قیمت'
  : `${faNumber(product.price)} ${product.currency === 'IRR' || !product.currency ? 'ریال' : product.currency}`

function ensureStyles() {
  if (document.getElementById('bl-styles')) return
  const style = document.createElement('style')
  style.id = 'bl-styles'
  style.textContent = `
#blogRoot .bl-tools{display:flex;flex-wrap:wrap;gap:.6rem;align-items:center;margin:0 0 .6rem}
#blogRoot .bl-search{flex:1 1 15rem;max-width:26rem}
#blogRoot .bl-search .mt-input{width:100%}
#blogRoot .bl-chips{display:flex;flex-wrap:wrap;gap:.4rem}
#blogRoot .bl-chips .mt-pill{cursor:pointer;font-family:inherit}
#blogRoot .bl-count{color:rgb(var(--mt-fg-3));font-size:.78rem;margin:0 0 1rem}
#blogRoot .bl-pager{display:flex;justify-content:center;align-items:center;gap:.5rem;margin-top:1.2rem;flex-wrap:wrap}
#blogRoot .bl-pager span{font-size:.8rem;color:rgb(var(--mt-fg-3))}
#blogRoot .bl-static{margin-top:2.4rem}
#blogRoot .bl-static-head{margin-bottom:1rem}
#blogRoot .bl-static-head h2{margin:0;font-size:1.15rem}
#blogRoot .bl-static-head p{margin:.2rem 0 0;color:rgb(var(--mt-fg-3));font-size:.82rem}
#blogRoot .bl-article-wrap{display:grid;gap:1.1rem;padding-bottom:2rem}
#blogRoot .bl-back{justify-self:start}
#blogRoot .bl-article-head{max-width:46rem;margin:0 auto;width:100%;display:grid;gap:.5rem;justify-items:start}
#blogRoot .bl-article-head h1{margin:0;font-size:clamp(1.35rem,2.6vw,1.9rem);line-height:1.6}
#blogRoot .bl-article-meta{margin:0;color:var(--color-mute);font-size:.82rem}
#blogRoot .bl-article-wrap .blog-article-cover{max-width:46rem;margin:0 auto;width:100%}
#blogRoot .bl-article-wrap .blog-article{max-width:46rem;margin:0 auto;width:100%}
#blogRoot .bl-products{max-width:60rem;margin:0 auto;width:100%}
#blogRoot .bl-product-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(13rem,1fr));gap:.75rem}
#blogRoot .bl-product{border:1px solid var(--color-line);border-radius:.8rem;padding:.8rem .9rem;display:grid;gap:.3rem;background:var(--t-surface);align-content:start}
#blogRoot .bl-product b{font-size:.88rem;line-height:1.7}
#blogRoot .bl-product small{color:var(--color-mute);font-size:.72rem}
#blogRoot .bl-price{font-weight:800;color:rgb(var(--mt-primary));font-size:.88rem}
#blogRoot .bl-product .mt-btn{justify-self:start;margin-top:.2rem}
#blogRoot .blog-article-cta{max-width:46rem;margin:0 auto;width:100%}
#blogRoot .bl-error{margin-bottom:1rem}
@media(max-width:640px){
  #blogRoot .bl-tools{flex-direction:column;align-items:stretch}
  #blogRoot .bl-search{max-width:none}
  #blogRoot .bl-product-grid{grid-template-columns:1fr 1fr}
}
`
  document.head.appendChild(style)
}

export function mountBlogPage(db, el, { slug = null, toast = () => {} } = {}) {
  ensureStyles()

  const S = {
    rows: [], total: 0, listBusy: !slug, listError: '',
    q: '', kind: '', category: '', page: 1,
    article: null, products: [], articleBusy: !!slug, articleError: ''
  }

  const rpc = async (fn, args) => {
    const { data, error } = await db.rpc(fn, args)
    if (error) throw new Error(error.message || 'دریافت اطلاعات با خطا مواجه شد.')
    return data
  }

  // ── list ────────────────────────────────────────────────────────────────
  const filtered = () => {
    const q = S.q.trim().toLowerCase()
    return S.rows.filter(row =>
      (!S.kind || row.kind === S.kind) &&
      (!S.category || row.category_slug === S.category) &&
      (!q || `${row.title} ${row.excerpt}`.toLowerCase().includes(q)))
  }

  const cardHtml = row => `<article class="blog-card">
    <a class="blog-card-art" href="#/blog" data-bl-open="${esc(row.slug)}" aria-label="${esc(row.title)}">
      <img src="${coverFor(row)}" alt="" loading="lazy">
      <span class="blog-card-date">${esc(KIND_LABEL[row.kind] || 'مطلب')}</span>
    </a>
    <div class="blog-card-body">
      <h3><a href="#/blog" data-bl-open="${esc(row.slug)}">${esc(row.title)}</a></h3>
      <p>${esc(row.excerpt)}</p>
      <span class="blog-card-meta">${row.category_name ? `${esc(row.category_name)} · ` : ''}${faNumber(row.minutes)} دقیقه مطالعه</span>
    </div>
  </article>`

  const staticCardHtml = post => `<article class="blog-card">
    <a class="blog-card-art" href="#/blog" data-bl-open="${esc(post.slug)}" aria-label="${esc(post.title)}">
      <img src="${post.image}" alt="" loading="lazy">
      <span class="blog-card-date">${esc(post.date)}</span>
    </a>
    <div class="blog-card-body">
      <h3><a href="#/blog" data-bl-open="${esc(post.slug)}">${esc(post.title)}</a></h3>
      <p>${esc(post.excerpt)}</p>
      <span class="blog-card-meta">${faNumber(post.minutes)} دقیقه مطالعه</span>
    </div>
  </article>`

  function syncCategories() {
    const select = el.querySelector('#blCat')
    if (!select) return
    const options = [...new Map(S.rows.filter(row => row.category_slug).map(row => [row.category_slug, row.category_name])).entries()]
    if (S.category && !options.some(([value]) => value === S.category)) S.category = ''
    select.innerHTML = `<option value="">همهٔ دسته‌ها</option>${options.map(([value, label]) => `<option value="${esc(value)}" ${S.category === value ? 'selected' : ''}>${esc(label)}</option>`).join('')}`
  }

  function syncStatic() {
    const box = el.querySelector('#blStatic')
    if (!box) return
    box.hidden = !(S.rows.length && !S.listError && !S.q && !S.kind && !S.category && S.page === 1)
  }

  function renderGrid() {
    const grid = el.querySelector('#blGrid')
    const count = el.querySelector('#blCount')
    const pager = el.querySelector('#blPager')
    if (!grid) return
    if (S.listBusy) {
      grid.innerHTML = `<div class="mt-empty">${sectionLoaderHtml('در حال دریافت مطالب وبلاگ…')}</div>`
      if (count) count.textContent = ''
      if (pager) pager.innerHTML = ''
      syncStatic()
      return
    }
    if (S.listError) {
      grid.innerHTML = `<div class="mt-empty"><b>دریافت مطالب انجام نشد</b><span>${esc(S.listError)}</span><button class="mt-btn mt-btn--outline mt-btn--sm" data-bl-retry>تلاش دوباره</button></div>`
      if (count) count.textContent = ''
      if (pager) pager.innerHTML = ''
      syncStatic()
      return
    }
    const rows = filtered()
    const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
    if (S.page > pageCount) S.page = pageCount
    const slice = rows.slice((S.page - 1) * PAGE_SIZE, S.page * PAGE_SIZE)
    syncStatic()
    grid.innerHTML = slice.length
      ? slice.map(cardHtml).join('')
      : `<div class="mt-empty"><b>مطلبی با این فیلترها پیدا نشد</b><span>عبارت جست‌وجو یا فیلتر دسته را تغییر دهید.</span></div>`
    if (count) count.textContent = rows.length ? `${faNumber(rows.length)} مطلب` : ''
    if (pager) {
      pager.innerHTML = pageCount > 1
        ? `<button class="mt-btn mt-btn--outline mt-btn--sm" data-bl-page="${S.page - 1}" ${S.page <= 1 ? 'disabled' : ''}>قبلی</button><span>صفحهٔ ${faNumber(S.page)} از ${faNumber(pageCount)}</span><button class="mt-btn mt-btn--outline mt-btn--sm" data-bl-page="${S.page + 1}" ${S.page >= pageCount ? 'disabled' : ''}>بعدی</button>`
        : ''
    }
  }

  function paintList() {
    const kinds = [['', 'همه'], ...Object.entries(KIND_LABEL)]
    el.innerHTML = `<section class="pg-head ml-head">
      <div class="pg-head-copy ml-head-copy">
        <span class="eyebrow ml-eyebrow">وبلاگ متالینو</span>
        <h1>مطالب آموزشی</h1>
        <p>راهنمای خرید، مقایسه و کاربرد مقاطع فولادی؛ مطالب متصل به محصولات واقعی بازار متالینو.</p>
      </div>
      <div class="pg-head-actions ml-head-actions"><button class="mt-btn mt-btn--primary" onclick="app.go('rfq')">ثبت استعلام</button></div>
    </section>
    <section class="content-section">
      <div class="bl-tools">
        <label class="bl-search"><input id="blQuery" class="mt-input" type="search" placeholder="جست‌وجو در مطالب…" value="${esc(S.q)}"></label>
        <div class="bl-chips" id="blKinds">${kinds.map(([value, label]) => `<button type="button" class="mt-pill${S.kind === value ? ' is-active' : ''}" data-bl-kind="${value}">${label}</button>`).join('')}</div>
        <select id="blCat" class="mt-select" aria-label="دستهٔ مطلب">
          <option value="">همهٔ دسته‌ها</option>
        </select>
      </div>
      <p class="bl-count" id="blCount"></p>
      <div class="blog-grid blog-grid--page" id="blGrid"></div>
      <nav class="bl-pager" id="blPager" aria-label="صفحه‌بندی مطالب"></nav>
      <section class="bl-static" id="blStatic" hidden><div class="bl-static-head"><h2>راهنمای پایهٔ خرید و حمل</h2><p>مطالب آرشیو متالینو برای آماده‌سازی استعلام</p></div><div class="blog-grid blog-grid--page">${blogPosts.map(staticCardHtml).join('')}</div></section>
    </section>`

    renderGrid()
    el.querySelector('#blQuery')?.addEventListener('input', event => {
      S.q = event.target.value
      S.page = 1
      renderGrid()
    })
    el.querySelector('#blKinds')?.addEventListener('click', event => {
      const chip = event.target.closest('[data-bl-kind]')
      if (!chip) return
      S.kind = chip.dataset.blKind
      S.page = 1
      el.querySelectorAll('#blKinds .mt-pill').forEach(item => item.classList.toggle('is-active', item === chip))
      renderGrid()
    })
    el.querySelector('#blCat')?.addEventListener('change', event => {
      S.category = event.target.value
      S.page = 1
      renderGrid()
    })
    el.querySelector('#blPager')?.addEventListener('click', event => {
      const btn = event.target.closest('[data-bl-page]')
      if (!btn || btn.disabled) return
      S.page = Number(btn.dataset.blPage) || 1
      renderGrid()
      document.querySelector('.bl-tools')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
    el.addEventListener('click', event => {
      const open = event.target.closest('[data-bl-open]')
      if (open) {
        event.preventDefault()
        if (window.app?.openBlog) window.app.openBlog(open.dataset.blOpen)
        return
      }
      if (event.target.closest('[data-bl-retry]')) {
        S.listError = ''
        S.listBusy = true
        renderGrid()
        loadList()
      }
    })
  }

  async function loadList() {
    try {
      const data = await rpc('ls_articles_list_084', { p_filters: { page: 1, page_size: 100 } })
      S.rows = Array.isArray(data?.rows) ? data.rows : []
      S.total = Number(data?.total || S.rows.length)
      S.listError = ''
    } catch (error) {
      S.listError = error.message || 'خطای شبکه'
    } finally {
      S.listBusy = false
      syncCategories()
      renderGrid()
    }
  }

  // ── article ─────────────────────────────────────────────────────────────
  function articleShell({ eyebrow, title, meta, cover, bodyParas, products, error }) {
    return `<section class="content-section">
      <div class="bl-article-wrap">
        <button class="mt-btn mt-btn--ghost mt-btn--sm bl-back" onclick="app.closeBlog()">بازگشت به فهرست مطالب</button>
        ${error ? `<div class="mt-surface mt-panel"><div class="mt-empty"><b>مطلب نمایش داده نشد</b><span>${esc(error)}</span><button class="mt-btn mt-btn--outline mt-btn--sm" onclick="app.closeBlog()">فهرست مطالب</button></div></div>` : `
        <header class="bl-article-head">
          <span class="mt-pill is-active">${esc(eyebrow)}</span>
          <h1>${esc(title)}</h1>
          <p class="bl-article-meta">${meta}</p>
        </header>
        <figure class="blog-article-cover"><img src="${cover}" alt="" loading="lazy"></figure>
        <article class="blog-article">${bodyParas}</article>
        ${products.length ? `<section class="bl-products mt-surface mt-panel">
          <div class="mt-panel-head"><div><h2>محصولات مرتبط</h2><p>قیمت‌های ثبت‌شدهٔ فروشندگان برای موضوع این مطلب</p></div><span class="mt-badge mt-badge--neutral">${faNumber(products.length)} محصول</span></div>
          <div class="bl-product-grid">${products.map(product => `<article class="bl-product">
            <b>${esc(product.name)}</b>
            <small>${esc(product.sku)}${product.category ? ` · ${esc(product.category)}` : ''} · ${unitLabel(product.unit)}</small>
            <span class="bl-price">${priceFa(product)}</span>
            <button class="mt-btn mt-btn--outline mt-btn--sm" onclick="app.go('rfq')">ثبت استعلام</button>
          </article>`).join('')}</div>
        </section>` : ''}
        <div class="blog-article-cta"><p>برای قیمت و موجودی به‌روز، از فروشندگان تأییدشده استعلام بگیرید.</p><button class="primary-button" onclick="app.go('rfq')">ثبت استعلام</button></div>`}
      </div>
    </section>`
  }

  function paintStaticArticle(post) {
    const meta = `${esc(post.date)} · ${faNumber(post.minutes)} دقیقه مطالعه`
    el.innerHTML = articleShell({
      eyebrow: 'راهنمای متالینو',
      title: post.title,
      meta,
      cover: post.image,
      bodyParas: post.body.map(paragraph => `<p>${esc(paragraph)}</p>`).join(''),
      products: []
    })
    document.title = `${post.title} | متالینو`
  }

  async function paintDbArticle() {
    el.innerHTML = `<section class="content-section"><div class="mt-empty">${sectionLoaderHtml('در حال دریافت مطلب…')}</div></section>`
    try {
      const data = await rpc('ls_article_get_084', { p_slug: slug })
      const article = data?.article
      if (!article) throw new Error('این مطلب یافت نشد.')
      S.article = article
      S.products = Array.isArray(data.products) ? data.products : []
      const metaParts = [
        article.category_name || '',
        KIND_LABEL[article.kind] || '',
        `${faNumber(article.minutes)} دقیقه مطالعه`,
        dateFa(article.published_at)
      ].filter(Boolean).map(esc)
      el.innerHTML = articleShell({
        eyebrow: article.category_name || 'مطلب متالینو',
        title: article.title,
        meta: metaParts.join(' · '),
        cover: coverFor(article),
        bodyParas: (Array.isArray(article.body) ? article.body : []).map(paragraph => `<p>${esc(paragraph)}</p>`).join(''),
        products: S.products
      })
      document.title = `${article.title} | متالینو`
    } catch (error) {
      el.innerHTML = articleShell({ eyebrow: 'مطلب', title: '', meta: '', cover: '', bodyParas: '', products: [], error: error.message || 'خطای دریافت مطلب' })
    }
  }

  // ── boot ────────────────────────────────────────────────────────────────
  if (slug) {
    const staticPost = postBySlug(slug)
    if (staticPost) paintStaticArticle(staticPost)
    else paintDbArticle()
    return { refresh: () => {} }
  }

  paintList()
  document.title = 'مطالب آموزشی | متالینو'
  loadList()
  return { refresh: () => { if (!el.isConnected) return; S.listBusy = true; renderGrid(); loadList() } }
}

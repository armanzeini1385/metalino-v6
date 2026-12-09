const KEEP_LABEL = /قیمت|موجودی|فروشنده|وضعیت|تأیید|نقش|اعتبار|عملیات|سطح|امتیاز|تلفن/

const isInteractive = el => Boolean(el.querySelector('button,a,select,input,textarea'))

function labelDivTables(root) {
  const containers = root.matches?.('.table-card, .market-board')
    ? [root, ...root.querySelectorAll('.table-card, .market-board')]
    : [...root.querySelectorAll('.table-card, .market-board')]
  containers.forEach(container => {
    const head = [...container.children].find(el => el.classList.contains('table-head') || el.classList.contains('board-head'))
    const rows = container.querySelectorAll(':scope > .table-row, :scope > .board-row')
    if (!head || !rows.length) return
    const labels = [...head.children].map(el => el.textContent.trim())
    rows.forEach(row => {
      if (row.dataset.rtReady) return
      const cells = [...row.children]
      const secondary = []
      cells.forEach((cell, i) => {
        if (labels[i] && !cell.dataset.label) cell.dataset.label = labels[i]
        if (i > 0 && labels[i] && !KEEP_LABEL.test(labels[i]) && !isInteractive(cell)) secondary.push(cell)
      })
      if (secondary.length) {
        const btn = document.createElement('button')
        btn.type = 'button'
        btn.className = 'rt-more-btn'
        btn.textContent = 'بیشتر'
        btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'نمایش جزئیات بیشتر')
        const last = cells[cells.length - 1]
        if (last && isInteractive(last) && last !== secondary[secondary.length - 1]) row.insertBefore(btn, last)
        else row.appendChild(btn)
        secondary.forEach(cell => cell.classList.add('rt-secondary'))
        btn.addEventListener('click', event => {
          event.stopPropagation()
          const open = row.classList.toggle('is-open')
          btn.setAttribute('aria-expanded', String(open))
          btn.textContent = open ? 'بستن' : 'بیشتر'
        })
      }
      row.dataset.rtReady = '1'
    })
  })
}

function labelTables(root) {
  const tables = root.matches?.('table:not(.rt-table):not([data-rt-static])')
    ? [root, ...root.querySelectorAll('table:not(.rt-table):not([data-rt-static])')]
    : [...root.querySelectorAll('table:not(.rt-table):not([data-rt-static])')]
  tables.forEach(table => {
    if (table.dataset.rtStatic) return
    const heads = [...table.querySelectorAll('thead th')]
    if (!heads.length) return
    const labels = heads.map(th => th.textContent.trim())
    table.classList.add('rt-table')
    table.querySelectorAll('tbody tr').forEach(row => {
      const cells = [...row.children]
      const secondary = []
      cells.forEach((cell, i) => {
        if (cell.tagName !== 'TD') return
        if (!cell.dataset.label && labels[i]) cell.dataset.label = labels[i]
        if (i > 0 && labels[i] && !KEEP_LABEL.test(labels[i]) && !isInteractive(cell)) secondary.push(cell)
      })
      if (!secondary.length) return
      const td = document.createElement('td')
      td.className = 'rt-toggle-cell'
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'rt-more-btn'
      btn.textContent = 'بیشتر'
      btn.setAttribute('aria-expanded', 'false'); btn.setAttribute('aria-label', 'نمایش جزئیات بیشتر')
      td.appendChild(btn)
      row.appendChild(td)
      secondary.forEach(cell => cell.classList.add('rt-secondary'))
      btn.addEventListener('click', event => {
        event.stopPropagation()
        const open = row.classList.toggle('is-open')
        btn.setAttribute('aria-expanded', String(open))
        btn.textContent = open ? 'بستن' : 'بیشتر'
      })
    })
  })
}

function scan(node) {
  if (!node || node.nodeType !== 1) return
  labelDivTables(node)
  labelTables(node)
  const container = node.closest?.('.table-card, .market-board')
  if (container) labelDivTables(container)
  const wrap = node.closest?.('.fin-table-wrap, .overflow-x-auto')
  if (wrap) labelTables(wrap)
}

let queued = false
const pending = new Set()

function flush() {
  queued = false
  pending.forEach(node => scan(node))
  pending.clear()
}

export function installResponsiveTables() {
  labelDivTables(document)
  labelTables(document)
  const observer = new MutationObserver(records => {
    records.forEach(record => record.addedNodes.forEach(node => pending.add(node)))
    if (!queued && pending.size) {
      queued = true
      requestAnimationFrame(flush)
    }
  })
  observer.observe(document.body, { childList: true, subtree: true })
}

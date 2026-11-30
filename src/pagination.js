export const PAGE_SIZE = 20

export function pageModel(total, requestedPage, pageSize = PAGE_SIZE) {
  const size = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : PAGE_SIZE
  const count = Math.max(0, Number(total) || 0)
  const pageCount = Math.max(1, Math.ceil(count / size))
  const requested = Number.isInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1
  const page = Math.min(requested, pageCount)
  const offset = (page - 1) * size
  return { page, pageCount, size, count, offset, from: count ? offset + 1 : 0, to: Math.min(offset + size, count), hasPrev: page > 1, hasNext: page < pageCount }
}

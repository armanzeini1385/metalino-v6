function stripPrefix(pathname, prefixes) {
  for (const prefix of prefixes) {
    if (pathname === prefix) return '/'
    if (pathname.startsWith(`${prefix}/`)) return pathname.slice(prefix.length)
  }
  return pathname
}

export async function toNodeRequest(request, { prefixes = [] } = {}) {
  const url = new URL(request.url)
  const headers = {}
  for (const [key, value] of request.headers) headers[key.toLowerCase()] = value
  if (!headers.host) headers.host = url.host
  const body = request.method === 'GET' || request.method === 'HEAD'
    ? new Uint8Array(0)
    : new Uint8Array(await request.arrayBuffer())
  return {
    method: request.method,
    url: `${stripPrefix(url.pathname, prefixes)}${url.search}`,
    headers,
    async *[Symbol.asyncIterator]() {
      if (body.length) yield body
    }
  }
}

export class NodeResponse {
  statusCode = 200
  headers = new Headers()
  body = null
  setHeader(name, value) {
    this.headers.set(name, String(value))
  }
  writeHead(status, headers = {}) {
    this.statusCode = status
    for (const [key, value] of Object.entries(headers)) this.headers.set(key, String(value))
  }
  end(body) {
    this.body = body ?? null
  }
}

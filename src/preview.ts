import { createReadStream, existsSync, statSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { extname, join, resolve, sep } from 'node:path'

const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json', '.css': 'text/css',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.mp4': 'video/mp4',
}

/** Serves a folder on this computer only. */
export async function serve(folder: string, port = 0): Promise<{ url: string, server: Server }> {
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('--port should be a number from 1 to 65535, such as --port 8081')
  const root = resolve(folder)
  const server = createServer((request, response) => {
    let path: string
    try {
      path = resolve(join(root, decodeURIComponent(new URL(request.url ?? '/', 'http://localhost').pathname)))
    } catch {
      return void response.writeHead(400).end()
    }
    if (path === root) path = join(root, 'index.html')
    if (!path.startsWith(root + sep) || !existsSync(path) || !statSync(path).isFile()) return void response.writeHead(404).end('Not found')
    const { size } = statSync(path), head = { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-cache', 'accept-ranges': 'bytes' }
    // Without this a browser can't jump to another place in a sound or a film.
    const [, from, to] = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '') ?? []
    if (!from) return void createReadStream(path).pipe(response.writeHead(200, { ...head, 'content-length': size }))
    const start = Number(from), end = Math.min(to ? Number(to) : Infinity, size - 1)
    if (start > end) return void response.writeHead(416, { 'content-range': `bytes */${size}` }).end()
    createReadStream(path, { start, end }).pipe(response.writeHead(206, { ...head, 'content-length': end - start + 1, 'content-range': `bytes ${start}-${end}/${size}` }))
  })
  await new Promise<void>((done, fail) => {
    server.once('error', (error: NodeJS.ErrnoException) => fail(error.code === 'EADDRINUSE' ? new Error(`Port ${port} is taken. Pick another with --port.`) : error))
    server.listen(port, '127.0.0.1', done)
  })
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, server }
}

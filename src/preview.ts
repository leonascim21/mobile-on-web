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
    response.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'content-length': statSync(path).size, 'cache-control': 'no-cache' })
    createReadStream(path).pipe(response)
  })
  await new Promise<void>((done, fail) => {
    server.once('error', (error: NodeJS.ErrnoException) => fail(error.code === 'EADDRINUSE' ? new Error(`Port ${port} is taken. Pick another with --port.`) : error))
    server.listen(port, '127.0.0.1', done)
  })
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}/`, server }
}

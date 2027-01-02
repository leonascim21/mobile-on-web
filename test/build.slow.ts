// Real builds. They need `mobile-on-web setup` and Chrome (or CHROME_PATH), and take minutes: npm run test:build
import { execFileSync, spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, beforeAll, expect, test } from 'vitest'
import { build } from '../src/build.ts'
import { findChrome } from '../src/chrome.ts'
import { serve } from '../src/preview.ts'

let folder: string, app: string
beforeAll(() => {
  folder = mkdtempSync(join(tmpdir(), 'mobile-on-web-'))
  app = join(folder, 'Todo')
  cpSync(new URL('../fixtures/TodoSwiftUI', import.meta.url).pathname, app, { recursive: true })
  // Apart from the builds of a real user, and from nothing each time.
  process.env.MOBILE_ON_WEB_TEST_BUILDS = join(folder, 'builds')
})
afterAll(() => rmSync(folder, { recursive: true }), 60_000)

const hashes = (path: string) => execFileSync('sh', ['-c', 'find . -type f -exec sha256sum {} + | sort'], { cwd: path, encoding: 'utf8' })

test('the same project gives the same demo, and stays as it was', async () => {
  const before = hashes(app)
  const first = await build(app)
  expect(first.check).toEqual({ state: 'ready', errors: [], warnings: [] })
  const demo = hashes(join(first.out, 'site'))
  rmSync(join(folder, 'builds'), { recursive: true })
  await build(app)
  expect(hashes(join(first.out, 'site'))).toBe(demo)
  expect(hashes(app)).toBe(before)
}, 3_000_000)

test('stops at an API with no browser version, says where, and leaves the last demo alone', async () => {
  writeFileSync(join(app, 'Todo/Extra.swift'), 'import SwiftUI\n\nlet a = 1\nlet b = Text("Hi").notInAnyBrowser()\n')
  const report = readFileSync(join(folder, 'Todo-web/REPORT.md'), 'utf8')
  await expect(build(app, { fast: true })).rejects.toThrow(/Todo\/Extra\.swift:4:20\n.*notInAnyBrowser/)
  expect(readFileSync(join(folder, 'Todo-web/REPORT.md'), 'utf8')).toBe(report)
  expect(existsSync(join(folder, 'Todo-web/site/app/Todo.wasm'))).toBe(true)
}, 1_000_000)

test('an app and its package are in the language of the address', async () => {
  rmSync(join(app, 'Todo/Extra.swift'), { force: true })
  const { out, check } = await build(app, { fast: true })
  expect(check).toEqual({ state: 'ready', errors: [], warnings: [] })
  const { url, server } = await serve(join(out, 'site'), 0)
  const wanted = {
    en: ['app | Add | 2 to-dos left | 1 to-do left | Tap a to-do to check it off.', 'kit | Add to the list | 3 things to do | leftToRight'],
    de: ['app | Hinzufügen | Noch 2 Aufgaben | Noch 1 Aufgabe | Tippe auf eine Aufgabe, um sie abzuhaken.', 'kit | Zur Liste hinzufügen | 3 Sachen zu tun | leftToRight'],
    // The package isn't in Arabic, so it stays in its own language.
    ar: ['app | إضافة | بقيت مهمتان | بقيت مهمة واحدة | المس مهمة لإنهائها', 'kit | Add to the list | 3 things to do | rightToLeft'],
  }
  for (const [language, lines] of Object.entries(wanted)) expect(await printed(`${url}app.html?lang=${language}`, lines[1]!), language).toEqual(expect.arrayContaining(lines))
  expect(await printed(`${url}app.html?args=-AppleLanguages%20(de)&lang=ar`, wanted.de[1]!)).toEqual(expect.arrayContaining(wanted.de))
  server.close()
}, 1_000_000)

/** Opens a page until the last lines are in its console, and gives what an app printed there. */
async function printed(url: string, ...last: string[]): Promise<string[]> {
  const chrome = spawn(findChrome()!, ['--headless=new', '--enable-logging=stderr', `--user-data-dir=${mkdtempSync(join(folder, 'chrome-'))}`,
    '--window-size=402,874', ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), url], { stdio: ['ignore', 'ignore', 'pipe'] })
  let lines: string[] = [], said = ''
  await new Promise<void>(resolve => {
    setTimeout(resolve, 60_000).unref()
    chrome.stderr.setEncoding('utf8').on('data', (text: string) => {
      // One message can have several lines, and come in parts.
      lines = [...(said += text).matchAll(/CONSOLE[^\]]*\] "([^]*?)", source:/g)].map(([, line]) => line!)
      if (last.every(one => lines.includes(one))) resolve()
    })
  })
  chrome.kill()
  await new Promise(resolve => chrome.once('close', resolve))
  return lines
}

test('an app reads its files and works with its own web pages', async () => {
  const parts = join(folder, 'Parts')
  cpSync(new URL('../fixtures/WebParts', import.meta.url).pathname, parts, { recursive: true })
  const { out, check } = await build(parts, { fast: true })
  expect(check).toEqual({ state: 'ready', errors: [], warnings: [] })
  const { url, server } = await serve(join(out, 'site'), 0)
  const shelf = 'shelf rgb(1, 2, 3) 30 12 29', room = await printed(`${url}app.html`, 'sum 5.5', shelf)
  expect(room).toEqual(expect.arrayContaining(['quotes ["First", "Second", "Third"]', 'welcome Hello from a file', 'missing nil', 'listed ["room.js"]',
    'version 1.2 com.example.parts', 'dice 1099511627776.0', 'hash 7963307380 false', 'time true', 'painted 2', 'finished', 'early 8', shelf]))
  expect(await printed(`${url}app.html?args=-tab%20note`, 'link https://example.com/more')).toContain('link https://example.com/more')
  // In the phone frame nobody has clicked the app yet, and it still has to move and play sound: an iPhone app on the screen is active.
  const framed = await printed(url, 'sum 5.5')
  expect(framed.filter(line => line.startsWith('phase')).at(-1)).toBe('phase active')
  server.close()
}, 1_000_000)

test('an app made in Interface Builder shows its screens, and its connections work', async () => {
  const garden = join(folder, 'Garden')
  cpSync(new URL('../fixtures/Storyboards', import.meta.url).pathname, garden, { recursive: true })
  const { out, check } = await build(garden, { fast: true })
  expect(check).toEqual({ state: 'ready', errors: [], warnings: [] })
  const report = readFileSync(join(out, 'REPORT.md'), 'utf8')
  for (const name of ['storyboard', '.xib']) expect(report).not.toContain(name)
  const { url, server } = await serve(join(out, 'site'), 0)
  const lines = (await printed(`${url}app.html?args=check`, 'checked')).filter(line => /^(ok|WRONG|checked)/.test(line))
  server.close()
  expect(lines.filter(line => line.startsWith('WRONG'))).toEqual([])
  expect(lines.at(-1)).toBe('checked')
  expect(lines).toContain('ok unwind')
}, 1_000_000)

test('an app keeps what its data models describe', async () => {
  const shelf = join(folder, 'Shelf')
  cpSync(new URL('../fixtures/Shelf', import.meta.url).pathname, shelf, { recursive: true })
  const { out, check } = await build(shelf, { fast: true })
  expect(check).toEqual({ state: 'ready', errors: [], warnings: [] })
  const site = join(out, 'site')
  expect(execFileSync('find', ['.', '-name', '*.xcdatamodel*'], { cwd: site, encoding: 'utf8' })).toBe('')
  // Two visits in one browser: the app again once it is there.
  writeFileSync(join(site, 'twice.html'), `<iframe src="app.html"></iframe><script>
    const frame = document.querySelector('iframe'), wait = setInterval(() => {
      if (frame.contentDocument.documentElement.dataset.state !== 'ready') return
      clearInterval(wait)
      frame.contentWindow.location.reload()
    }, 100)
  </script>`)
  const { url, server } = await serve(site, 0)
  const lines = await printed(`${url}twice.html`, 'shelf done with 2 notes')
  server.close()
  expect(lines.filter(line => /^WRONG/.test(line))).toEqual([])
  expect(lines).toEqual(expect.arrayContaining(['found 0 books', 'ok accessors', 'ok one book for one number', 'ok template', 'ok all models',
    'shelf done with 1 notes', 'found 2 books', 'ok the same books', 'ok ordered', 'ok a class of its own', 'ok colors', 'ok words', 'ok date', 'ok price 12.34', 'shelf done with 2 notes']))
}, 1_000_000)

test('a demo asks only the live servers of its settings, and none of them without', async () => {
  const asked: string[] = []
  const api = createServer((request, response) => {
    asked.push(`${request.method} ${request.url}`)
    if (request.url !== '/refused') response.setHeader('access-control-allow-origin', '*')
    if (request.url === '/echo') return void request.pipe(response)
    if (request.url !== '/events') return void response.end('"live"')
    response.write('data: 1\n\n')
    setTimeout(() => response.end('data: 2\n\n'), 300)
  }).on('upgrade', (request, socket) => {
    asked.push(`SOCKET ${request.url}`)
    const key = createHash('sha1').update(`${request.headers['sec-websocket-key']}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`).digest('base64')
    socket.on('error', () => {}).write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${key}\r\n\r\n\x81\x05hello`, 'latin1')
  })
  await new Promise<void>(resolve => { api.listen(0, '127.0.0.1', resolve) })
  const host = `127.0.0.1:${(api.address() as AddressInfo).port}`, query = `args=${encodeURIComponent(`-tab live -server http://${host}`)}`
  const parts = join(folder, 'Live')
  cpSync(new URL('../fixtures/WebParts', import.meta.url).pathname, parts, { recursive: true })
  const help = (answer: string) => `help rgb(1, 2, 3) undefined closed ${answer}`
  const open = async (live: string[], more = '') => {
    writeFileSync(join(parts, 'saved.json'), '"saved"')
    writeFileSync(join(parts, 'saved.bin'), new Uint8Array([1, 0, 2, 255]))
    // A page as somebody saved it: with scripts from elsewhere, also in a page in it, and one of its own that looks around.
    writeFileSync(join(parts, 'saved.html'), `<!DOCTYPE html><style>p { color: rgb(1, 2, 3) }</style><p>Help</p><script src="http://${host}/code.js"></script><img src="http://${host}/picture">
      <iframe srcdoc="<script src='http://${host}/code.js'></script>"></iframe><script>addEventListener('load', async () => {
        const asks = address => fetch(address).then(answer => answer.text(), () => 'closed'), color = getComputedStyle(document.querySelector('p')).color
        console.log('help', color, typeof RTCPeerConnection, await asks(new URL('/index.html', location)), await asks('http://${host}/json'))
      })</script>`)
    writeFileSync(join(parts, 'mobile-on-web.json'), JSON.stringify({ arguments: ['-tab', 'live', '-server', `http://${host}`], live, requests: Object.entries({ saved: 'json', bytes: 'bin', help: 'html' }).map(([name, kind]) => ({ url: `http://${host}/${name}`, file: `saved.${kind}` })) }))
    const { out } = await build(parts, { fast: true })
    // The check of a build asks nobody.
    expect(asked).toEqual([])
    // Nor what it asked with the port it had, which is another one each time.
    const report = readFileSync(join(out, 'REPORT.md'), 'utf8')
    expect(report).toContain('`GET https://your-site/index.html`')
    expect(report.includes(`\`GET http://${host}/json\``)).toBe(!live.length)
    const { url, server } = await serve(join(out, 'site'), 0)
    const lines = await printed(`${url}app.html?${query}${more}`, 'asked everything', help(live.length && !more ? '"live"' : 'closed'))
    server.close()
    return lines
  }
  const offline = ['json', 'refused', 'elsewhere', 'echo'].map(name => `${name} -1009 The Internet connection appears to be offline.`)
  for (const lines of [await open([]), await open([host], '&live=0')]) {
    expect(lines).toEqual(expect.arrayContaining([...offline, 'saved "saved"', 'bytes [1, 0, 2, 255]', 'asked everything', help('closed')]))
    expect(asked).toEqual([])
  }
  const lines = await open([host])
  expect(lines).toEqual(expect.arrayContaining(['json "live"', 'refused -1004 Could not connect to the server.', 'saved "saved"', 'bytes [1, 0, 2, 255]', offline[2], 'echo over', 'at once "live"', 'events one by one', 'socket hello', 'asked everything', help('"live"')]))
  expect(lines.join('\n')).toContain('Access-Control-Allow-Origin: http://127.0.0.1:')
  expect([...new Set(asked)].sort()).toEqual(['GET /events', 'GET /favicon.ico', 'GET /json', 'GET /picture', 'GET /refused', 'POST /echo', 'SOCKET /socket'])
  api.close()
}, 1_000_000)

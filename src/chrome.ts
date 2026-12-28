import { spawn } from 'node:child_process'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

export function findChrome(): string | undefined {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const names = ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']
  return [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ...(process.env.PATH ?? '').split(delimiter).flatMap(folder => names.map(name => join(folder, name))),
  ].find(path => existsSync(path))
}

export interface Check { state: 'ready' | 'failed' | 'timeout', errors: string[], warnings: string[] }

/** Opens a demo once at phone size, the way a visitor would, and takes a picture of the first screen. */
export async function tryOut(chrome: string, url: string, picture: string): Promise<Check> {
  const profile = mkdtempSync(join(tmpdir(), 'mobile-on-web-chrome-'))
  const child = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars',
    // Chrome refuses to start as root with its sandbox on, as in a container.
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  const closed = new Promise(resolve => child.once('close', resolve))
  try {
    const address = await new Promise<string>((resolve, reject) => {
      let text = ''
      child.stderr.setEncoding('utf8').on('data', chunk => {
        const found = /DevTools listening on (ws:\S+)/.exec(text += chunk)
        if (found) resolve(found[1]!)
      })
      child.once('error', reject)
      child.once('close', () => reject(new Error(`Chrome didn’t start:\n${text.trim().slice(-500)}`)))
      setTimeout(() => reject(new Error('Chrome didn’t start in time')), 30_000).unref()
    })
    const socket = new WebSocket(address)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('Couldn’t talk to Chrome')) })

    const errors: string[] = [], warnings: string[] = []
    const waiting = new Map<number, { resolve: (value: any) => void, reject: (error: Error) => void }>()
    let id = 0, session: string | undefined
    const send = (method: string, params: object = {}): Promise<any> => new Promise((resolve, reject) => {
      waiting.set(++id, { resolve, reject })
      socket.send(JSON.stringify({ id, method, params, sessionId: session }))
    })
    socket.onmessage = ({ data }) => {
      const { id: answered, result, error, method, params } = JSON.parse(String(data))
      if (answered) {
        const one = waiting.get(answered)
        waiting.delete(answered)
        if (error) one?.reject(new Error(error.message))
        else one?.resolve(result)
      } else if (method === 'Runtime.exceptionThrown') {
        const { exception, text } = params.exceptionDetails
        errors.push((exception?.description ?? text).split('\n')[0])
      } else if (method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(params.type)) {
        const text = params.args.map((one: any) => one.value ?? one.description ?? '').join(' ').split('\n')[0]
        ;(params.type === 'error' ? errors : warnings).push(text)
      } else if (method === 'Log.entryAdded' && params.entry.level === 'error') {
        errors.push(`${params.entry.text}${params.entry.url ? ` (${params.entry.url})` : ''}`)
      }
    }
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
    session = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId
    await send('Runtime.enable')
    await send('Log.enable')
    await send('Page.enable')
    await send('Emulation.setDeviceMetricsOverride', { width: 393, height: 852, deviceScaleFactor: 2, mobile: true })
    await send('Page.navigate', { url })
    let state: Check['state'] = 'timeout'
    for (const end = Date.now() + 60_000; Date.now() < end;) {
      await new Promise(resolve => setTimeout(resolve, 200))
      const { result } = await send('Runtime.evaluate', { expression: 'document.documentElement.dataset.state' })
      if (result.value) { state = result.value; break }
    }
    // Long enough for the first animations, and for a crash right after the first frame.
    await new Promise(resolve => setTimeout(resolve, 2000))
    const { result } = await send('Runtime.evaluate', { expression: 'document.documentElement.dataset.state' })
    if (result.value) state = result.value
    const { data } = await send('Page.captureScreenshot', { format: 'png' })
    writeFileSync(picture, Buffer.from(data, 'base64'))
    socket.close()
    return { state, errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
  } finally {
    child.kill()
    await closed
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
  }
}

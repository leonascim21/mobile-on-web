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

/** Opens a demo once at phone size, the way a visitor would, and takes a picture of the first screen. It gets `limit` to load. */
export async function tryOut(chrome: string, url: string, picture: string, limit = 60_000): Promise<Check> {
  const profile = mkdtempSync(join(tmpdir(), 'mobile-on-web-chrome-'))
  const child = spawn(chrome, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--hide-scrollbars',
    // Chrome refuses to start as root with its sandbox on, as in a container.
    ...(process.getuid?.() === 0 ? ['--no-sandbox'] : []), 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] })
  // Not 'close', which never comes when the command is a script and a program it started is still running.
  const ended = new Promise(resolve => child.once('exit', resolve).once('error', resolve))
  try {
    const address = await new Promise<string>((resolve, reject) => {
      let text = ''
      child.stderr.setEncoding('utf8').on('data', chunk => {
        const found = /DevTools listening on (ws:\S+)/.exec(text += chunk)
        if (found) resolve(found[1]!)
      })
      child.once('error', error => reject(new Error(`Chrome didn’t start:\n${error.message}`)))
      child.once('close', () => reject(new Error(`Chrome didn’t start:\n${text.trim().slice(-500)}`)))
      setTimeout(() => reject(new Error('Chrome didn’t start in time')), 30_000).unref()
    })
    const socket = new WebSocket(address)
    await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error('Couldn’t talk to Chrome')) })

    const errors: string[] = [], warnings: string[] = []
    const waiting = new Map<number, { resolve: (value: any) => void, reject: (error: Error) => void }>()
    let id = 0, session: string | undefined, crash = () => {}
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
      } else if (method === 'Inspector.targetCrashed') crash()
    }
    const visit = async (): Promise<Check['state']> => {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' })
      session = (await send('Target.attachToTarget', { targetId, flatten: true })).sessionId
      await send('Runtime.enable')
      await send('Log.enable')
      await send('Page.enable')
      await send('Inspector.enable')
      await send('Emulation.setDeviceMetricsOverride', { width: 402, height: 874, deviceScaleFactor: 2, mobile: true })
      await send('Page.navigate', { url })
      let state: Check['state'] = 'timeout'
      for (const end = Date.now() + limit; Date.now() < end;) {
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
      return state
    }
    // An app that never gives control back leaves Chrome without an answer, and so does a page that crashes.
    const stuck = new Promise<Check['state']>(resolve => {
      crash = () => { errors.push('The page crashed. It may have run out of memory'); resolve('failed') }
      socket.onclose = crash
      // Longer than the visit takes by itself, which has a limit of its own.
      setTimeout(resolve, limit + 10_000, 'timeout').unref()
    })
    const state = await Promise.race([visit(), stuck])
    socket.onclose = null
    // Killing such a script would leave its Chrome running, so that one is asked to stop first.
    session = undefined
    send('Browser.close').catch(() => {})
    socket.close()
    await Promise.race([ended, new Promise(resolve => setTimeout(resolve, 5000).unref())])
    return { state, errors: [...new Set(errors)], warnings: [...new Set(warnings)] }
  } finally {
    child.kill()
    await ended
    child.stderr.destroy()
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 })
  }
}

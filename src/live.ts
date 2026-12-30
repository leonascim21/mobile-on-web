/** A server the demo may talk to: its host as a browser writes it, or `*.` and a host for every name under that. */
export interface Live { host: string, cookies: boolean }

/** This computer itself, with any port. */
export const isLocal = (host: string) => /^(?:(?:[a-z0-9-]+\.)*localhost|127\.0\.0\.1)(?::\d+)?$/.test(host)

/**
 * The host as a browser writes it, or nothing for what isn't one. It becomes a part of the page's security
 * policy, so this is also what keeps out text that would change that.
 */
export function readHost(text: string): string | undefined {
  const [, star = '', rest] = /^(\*\.)?([^\s/\\?#@*:]+(?::\d+)?)$/.exec(text) ?? []
  if (!rest) return
  let host: string
  try { host = new URL(`https://${rest}`).host } catch { return }
  if (isLocal(host)) return star ? undefined : host
  // A browser never lets a policy name another address made of numbers.
  return /^(?:[a-z0-9-]+\.)+(?!\d+(?::|$))[a-z0-9-]+(?::\d+)?$/.test(host) ? star + host : undefined
}

/** Where anyone gets a name of their own, and so not only the app's own server is under it. */
const shared = ['github.io', 'gitlab.io', 'vercel.app', 'netlify.app', 'pages.dev', 'workers.dev', 'r2.dev', 'web.app', 'firebaseapp.com', 'firebaseio.com', 'run.app', 'appspot.com',
  'cloudfunctions.net', 'herokuapp.com', 'amazonaws.com', 'cloudfront.net', 'windows.net', 'azurewebsites.net', 'azurestaticapps.net', 'supabase.co', 'onrender.com', 'railway.app', 'fly.dev', 'deno.dev',
  'digitaloceanspaces.com', 'ondigitalocean.app', 'ngrok.io', 'ngrok.app', 'ngrok-free.app', 'trycloudflare.com', 'surge.sh', 'glitch.me', 'replit.app', 'blogspot.com', 'wordpress.com', 'myshopify.com']

/** Whether a wildcard stands for servers of just anyone: `*.vercel.app`, `*.co.uk`. */
export function isShared(host: string): boolean {
  const [, name] = /^\*\.([^:]+)/.exec(host) ?? []
  return !!name && (/^(?:com?|net?|org?|gov|gob|edu|ac|nom|ltd|plc)\.[a-z]{2}$/.test(name) || shared.some(one => name === one || name.endsWith(`.${one}`)))
}

/** Whether an entry stands for a host. */
export const reaches = ({ host: entry }: Live, host: string) => entry === host || (entry.startsWith('*') && host.endsWith(entry.slice(1)))

/** `https` doesn't stand for `wss` in a policy. */
const sourcesFor = (live: Live[]) => live.flatMap(({ host }) => [`https://${host}`, `wss://${host}`, ...isLocal(host) ? [`http://${host}`, `ws://${host}`] : []])

/** The demo page's security policy. Whatever is live, scripts and styles only come from the demo itself. A worker from a file would have no policy. */
export function policyFor(live: Live[]): string {
  const closed = "default-src 'self' data: blob:; script-src 'self' 'unsafe-inline' 'unsafe-eval'; style-src 'self' 'unsafe-inline'; worker-src data: blob:"
  if (!live.length) return closed
  return [closed, ...['connect', 'img', 'media', 'frame'].map(kind => `${kind}-src 'self' data: blob: ${sourcesFor(live).join(' ')}`)].join('; ')
}

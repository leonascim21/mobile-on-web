import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export interface Request { url: string, method: string, status: number, file: string }
export interface Config {
  name?: string
  target?: string
  /** The language it starts in, one of the app's. Without it, a visitor's own. */
  language?: string
  /** What Xcode would pass on launch, such as ["-screen", "home"]. */
  arguments: string[]
  /** App files to swap, or to leave out with null. Paths are from the project folder. */
  overrides: Map<string, string | null>
  /** Saved answers for the app's network requests. */
  requests: Request[]
}

export const configName = 'mobile-on-web.json'

/** Reads mobile-on-web.json from the project, or the file given. Files it names are next to it. */
export function readConfig(root: string, path?: string): Config {
  const file = path ? resolve(path) : join(root, configName)
  if (!existsSync(file)) {
    if (path) throw new Error(`There is no file at ${file}`)
    return { arguments: [], overrides: new Map(), requests: [] }
  }
  const wrong = (what: string) => new Error(`${file}: ${what}`)
  let json: Record<string, unknown>
  try {
    json = JSON.parse(readFileSync(file, 'utf8'))
  } catch (error) {
    throw wrong((error as Error).message)
  }
  const isObject = (value: unknown) => typeof value === 'object' && value !== null && !Array.isArray(value)
  if (!isObject(json)) throw wrong('there should be settings between { and }')
  const known = ['name', 'target', 'language', 'arguments', 'overrides', 'requests']
  const unknown = Object.keys(json).find(key => !known.includes(key))
  if (unknown) throw wrong(`there is no setting called "${unknown}". There is: ${known.join(', ')}`)

  const beside = (name: unknown, where: string): string => {
    if (typeof name !== 'string') throw wrong(`${where} should name a file`)
    const found = join(dirname(file), name)
    if (!existsSync(found)) throw wrong(`${where} names ${name}, which doesn’t exist`)
    return found
  }
  const text = (key: 'name' | 'target' | 'language') => {
    const value = json[key]
    if (value !== undefined && typeof value !== 'string') throw wrong(`"${key}" should be text`)
    return value
  }
  const launch = json.arguments ?? []
  if (!Array.isArray(launch) || launch.some(item => typeof item !== 'string')) throw wrong('"arguments" should be a list of texts')
  const overrides = json.overrides ?? {}
  if (!isObject(overrides)) throw wrong('"overrides" should have the files to replace between { and }')
  const requests = json.requests ?? []
  if (!Array.isArray(requests)) throw wrong('"requests" should be a list')

  return {
    name: text('name'), target: text('target'), language: text('language'), arguments: launch,
    overrides: new Map(Object.entries(overrides).map(([key, value]) =>
      [key, value === null ? null : beside(value, `the override of ${key}`)])),
    requests: requests.map((item, index) => {
      const where = `request ${index + 1}`
      if (typeof item?.url !== 'string') throw wrong(`${where} needs a "url"`)
      const fields = ['url', 'file', 'method', 'status'], other = Object.keys(item).find(key => !fields.includes(key))
      if (other) throw wrong(`${where} has no setting called "${other}". There is: ${fields.join(', ')}`)
      const { url, method = 'GET', status = 200 } = item
      if (typeof method !== 'string') throw wrong(`the "method" of ${where} should be text`)
      if (!Number.isInteger(status) || status < 200 || status > 599) throw wrong(`the "status" of ${where} should be a number from 200 to 599`)
      return { url, method, status, file: beside(item.file, where) }
    }),
  }
}

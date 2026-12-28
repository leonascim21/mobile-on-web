import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export interface Request { url: string, method: string, status: number, file: string }
export interface Config {
  name?: string
  target?: string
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
  const known = ['name', 'target', 'arguments', 'overrides', 'requests']
  const unknown = Object.keys(json).find(key => !known.includes(key))
  if (unknown) throw wrong(`there is no setting called "${unknown}". There is: ${known.join(', ')}`)

  const beside = (name: unknown, where: string): string => {
    if (typeof name !== 'string') throw wrong(`${where} should name a file`)
    const found = join(dirname(file), name)
    if (!existsSync(found)) throw wrong(`${where} names ${name}, which doesn’t exist`)
    return found
  }
  const text = (key: 'name' | 'target') => {
    const value = json[key]
    if (value !== undefined && typeof value !== 'string') throw wrong(`"${key}" should be text`)
    return value
  }
  const launch = json.arguments ?? []
  if (!Array.isArray(launch) || launch.some(item => typeof item !== 'string')) throw wrong('"arguments" should be a list of texts')
  const requests = json.requests ?? []
  if (!Array.isArray(requests)) throw wrong('"requests" should be a list')

  return {
    name: text('name'), target: text('target'), arguments: launch,
    overrides: new Map(Object.entries(json.overrides ?? {}).map(([key, value]) =>
      [key, value === null ? null : beside(value, `the override of ${key}`)])),
    requests: requests.map((item, index) => {
      const where = `request ${index + 1}`
      if (typeof item?.url !== 'string') throw wrong(`${where} needs a "url"`)
      return { url: item.url, method: item.method ?? 'GET', status: item.status ?? 200, file: beside(item.file, where) }
    }),
  }
}

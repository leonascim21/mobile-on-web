import { blank } from '../swift.ts'

/** What the system makes one of by itself, from the class alone. */
const made = /\b(?:UIApplicationDelegate|UISceneDelegate|UIWindowSceneDelegate)\b/

/**
 * A browser has no Objective-C to make an app's or a scene's delegate from its name, so its class has to promise
 * that one can be made from nothing. `class AppDelegate: UIResponder, UIApplicationDelegate` does as soon as nothing
 * can inherit from it, which nothing does in an app. One that has a class below it says so itself.
 * `@UIApplicationMain`, which looks the class up by its name, is today's `@main`.
 */
export function withDelegatesThatCanBeMade(files: Map<string, string | Uint8Array>): void {
  const swift = [...files].filter((entry): entry is [string, string] => entry[0].endsWith('.swift') && typeof entry[1] === 'string')
  if (!swift.some(([, text]) => made.test(text) || text.includes('@UIApplicationMain'))) return
  const codes = swift.map(([file, text]) => [file, blank(text)] as const)
  // What a protocol of the app's own asks for counts too.
  const asked = new Set(codes.flatMap(([, code]) => [...code.matchAll(/\bprotocol\s+(\w+)\s*:([^{]*)\{/g)].filter(match => made.test(match[2]!)).map(match => match[1]!)))
  const isMade = (list: string) => made.test(list) || list.split(/[,&]/).some(name => asked.has(name.trim()))
  const above = new Set(codes.flatMap(([, code]) => [...code.matchAll(/\bclass\s+\w+(?:\s*<[^>{]*>)?\s*:\s*([\w.]+)/g)].map(match => match[1]!.split('.').at(-1)!)))
  const extended = new Set(codes.flatMap(([, code]) => [...code.matchAll(/\bextension\s+(\w+)\s*:([^{]*)\{/g)].filter(match => isMade(match[2]!)).map(match => match[1]!)))
  for (const [file, code] of codes) {
    const changes: { at: number, length: number, text: string }[] = []
    for (const match of code.matchAll(/@UIApplicationMain\b/g)) changes.push({ at: match.index, length: match[0].length, text: '@main' })
    for (const match of code.matchAll(/((?:\b(?:public|open|internal|private|fileprivate|final)\s+)*)\bclass\s+(\w+)\s*(?::([^{]*))?\{/g)) {
      const [all, before, name, list = ''] = match as unknown as [string, string, string, string | undefined]
      if (/\bfinal\b/.test(before) || !(isMade(list) || extended.has(name))) continue
      if (!above.has(name)) {
        const open = /\bopen\b/.exec(before)
        if (open) changes.push({ at: match.index + open.index, length: 4, text: 'public' })
        changes.push({ at: match.index + before.length, length: 0, text: 'final ' })
      } else if (!/\brequired\b[^{;]*\binit\s*\(\s*\)/.test(code)) {
        const own = /\boverride(\s+(?:\w+\s+)*init\s*\(\s*\))/.exec(code.slice(match.index))
        if (own) changes.push({ at: match.index + own.index, length: 'override'.length, text: 'required' })
        else changes.push({ at: match.index + all.length, length: 0, text: ' required override init() { super.init() };' })
      }
    }
    const text = files.get(file) as string
    if (changes.length) files.set(file, changes.sort((a, b) => b.at - a.at).reduce((now, one) => now.slice(0, one.at) + one.text + now.slice(one.at + one.length), text))
  }
}

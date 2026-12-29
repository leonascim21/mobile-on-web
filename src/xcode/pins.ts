import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'

/** A package from the web at the commit Xcode chose for it. */
export interface Pin {
  identity: string
  url: string
  revision: string
  /** What people call that commit, if it has a name. */
  version?: string
}

/** A package's name as SwiftPM derives it from an address: the last part of it, in small letters. */
export const identityOf = (url: string) => basename(url.trim().replace(/\/+$/, '').replace(/\.git$/, '')).replace(/^.*:/, '').toLowerCase()

/** An address as others may see it: one of a private package can have a name and a token in it. */
export const publicUrl = (url: string) => url.replace(/^([a-z][\w+.-]*:\/\/)[^/]*@/i, '$1').replace(/^([a-z][\w+.-]*:\/\/[^?#]*)[?#].*$/i, '$1')

/** The pins of a Package.resolved, in any of the forms Xcode has written them in. */
export function readPins(text: string): Pin[] {
  const json = JSON.parse(text)
  const pins: Record<string, any>[] = json.object?.pins ?? json.pins ?? []
  return pins.flatMap(pin => {
    const url: unknown = pin.location ?? pin.repositoryURL, { revision, version, branch } = pin.state ?? {}
    if (typeof url !== 'string' || typeof revision !== 'string' || !/^[0-9a-f]{40,64}$/.test(revision)) return []
    return [{ identity: identityOf(url), url, revision, ...(version ?? branch ? { version: version ?? branch } : {}) }]
  })
}

/**
 * Where Xcode writes down the versions it uses: in the project, or in the workspace the project is opened with. A workspace
 * can be next to the project or in a folder around it, as far up as `root`.
 */
export function findResolved(xcodeproj: string, root: string): string | undefined {
  const inside = 'xcshareddata/swiftpm/Package.resolved'
  const places: string[] = []
  for (let folder = dirname(xcodeproj); ; folder = dirname(folder)) {
    const workspaces = readdirSync(folder).filter(name => name.endsWith('.xcworkspace')).sort()
    places.push(...workspaces.filter(name => names(join(folder, name), xcodeproj)).map(name => join(folder, name, inside)))
    if (folder === root || dirname(folder) === folder || !folder.startsWith(root)) break
  }
  // Someone who opens a workspace doesn't update the project's own file.
  return [...places, join(xcodeproj, 'project.xcworkspace', inside)].find(path => existsSync(path))
}

/** Whether a workspace has the project in it. */
function names(workspace: string, xcodeproj: string): boolean {
  const contents = join(workspace, 'contents.xcworkspacedata')
  return existsSync(contents) && readFileSync(contents, 'utf8').includes(`${basename(xcodeproj)}"`)
}

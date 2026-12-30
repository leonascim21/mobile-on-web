import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join, sep } from 'node:path'
import { pageStart } from '../shell/demo.js'
import { type Live, policyFor } from './live.ts'

/** What a browser shows as a page and runs the scripts of, by the names that servers know. */
const isHtml = /\.s?html?$/i, isXml = /\.(?:svg|xml|xht(?:ml)?|xslt?|rss|atom|rdf)$/i
/** What every server knows by its name, and so no browser takes for a page. A script or a style may even begin like one. */
const isOther = /\.(?:m?js|css|txt|json)$/i
/** How any other file begins that a browser may take for a page: some servers don't name a type they don't know, and then it goes by the content. */
const looksLikePage = /^\s*<[a-z!?]/i
/** What an XML file needs to run or load anything. Most pictures have nothing of it. */
const canAct = /<(?:[\w-]+:)?(?:script|foreignObject)|\son\w+\s*=|javascript:|<!ENTITY|<\?xml-stylesheet|(?:href|src)\s*=\s*["'](?!#|data:image)|url\(\s*(?:["']|&quot;)?(?!#|data:|["'])|@import/i
/** Up to the end of the first element's opening tag. */
const xmlStart = /^((?:\s|<\?[^]*?\?>|<!--[^]*?-->|<!DOCTYPE(?:[^[>"']|"[^"]*"|'[^']*'|\[[^]*?\]\s*(?=>))*>)*)(<[^\s/>!?]+(?:[^>"'/]|\/(?!>)|"[^"]*"|'[^']*')*>)/i

/** A page's text, as a browser would read it. */
function decode(bytes: Uint8Array): string {
  const start = Buffer.from(bytes.subarray(0, 1024)).toString('latin1')
  const name = /^\xFF\xFE/.test(start) ? 'utf-16le' : /^\xFE\xFF/.test(start) ? 'utf-16be' : /^\xEF\xBB\xBF/.test(start) ? 'utf-8' : /(?:charset|<\?xml[^>]*\sencoding)\s*=\s*["']?([\w-]+)/i.exec(start)?.[1] ?? 'utf-8'
  try { return new TextDecoder(name).decode(bytes) } catch { return new TextDecoder().decode(bytes) }
}

/**
 * The same page, closed in like the demo itself. It can be opened by itself or by any other page, and a page from a file has no
 * policy but the one in it. HTML is written by a script, because a browser asks for what it sees further down before a script runs.
 */
export function closedPage(name: string, bytes: Uint8Array, live: Live[]): string | undefined {
  const isNamed = isHtml.test(name) || isXml.test(name)
  // The rest can be a long video.
  if (!isNamed && !looksLikePage.test(decode(bytes.subarray(0, 4096)))) return
  const text = decode(bytes), policy = `http-equiv="Content-Security-Policy" content="${policyFor(live)}"`
  // How many folders of that name are in its path, besides the demo's own.
  const folders = `data-folders="${`/${name}`.split('/app/').length - 1}"`
  if (isHtml.test(name) || (!isNamed && !/^\s*<\?xml\s/.test(text))) {
    const type = /^(?:\s|<!--[^]*?-->)*(<!doctype[^>]*>)/i.exec(text)?.[1] ?? ''
    // With a byte order mark in front it would be plain text to a browser that goes by the content.
    return `${isNamed ? '\uFEFF' : '<!---->'}${type}<meta charset="utf-8"><meta ${policy}><script ${folders}>${pageStart}</script>`
      + `<script>document.currentScript.remove();document.write(${JSON.stringify(text).replaceAll('<', '\\u003c')})</script>`
  }
  if (!canAct.test(text)) return
  const [all, before, root] = xmlStart.exec(text) ?? []
  // Nothing in it that a browser could show either.
  if (!all) return '<none/>'
  return `${isNamed ? '\uFEFF' : '<?xml version="1.0"?>'}${before!.replace(/<\?xml(?:-stylesheet)?\s[^]*?\?>/gi, '')}${root}<head xmlns="http://www.w3.org/1999/xhtml"><meta ${policy}/><script ${folders}><![CDATA[${pageStart}]]></script></head>${text.slice(all.length)}`
}

/** Closes the web pages among a demo's files, and gives their names. As they were they are under `pages`, for who reads them. */
export function closePages(app: string, live: Live[]): string[] {
  const names = readdirSync(app, { recursive: true, encoding: 'utf8' }).map(name => name.split(sep).join('/')).filter(name => /^(?:assets|requests)\//.test(name) && !isOther.test(name)).sort()
  return names.filter(name => {
    let bytes: Uint8Array
    try { bytes = readFileSync(join(app, name)) } catch { return false } // A folder.
    const closed = closedPage(name, bytes, live)
    if (closed === undefined) return false
    mkdirSync(dirname(join(app, 'pages', name)), { recursive: true })
    writeFileSync(join(app, 'pages', `${name}.txt`), bytes)
    writeFileSync(join(app, name), closed)
    return true
  })
}

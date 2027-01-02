// The native half of react-native-static-server. The app can load what it serves, and so can its web views. Nobody else is there to ask.
import { disk, documents, isFile, lend, pathOf, serve, toText } from '../native/system/disk'
import { provide } from '../react-native/NativeModules'

let running
provide({
  FPStaticServer: {
    async start(port, root, isOnlyLocal) {
      if (running) return running.origin
      const folder = !root ? pathOf(documents) : /^(?:\/|file:)/.test(root) ? pathOf(root) : `${pathOf(documents)}/${root}`, number = Number(port) || 8080
      running = { port: number, origin: `http://${isOnlyLocal ? 'localhost' : '192.168.1.24'}:${number}` }
      serve(number, folder)
      return running.origin
    },
    stop() { if (running) serve(running.port); running = undefined },
    origin: async () => running?.origin ?? '', isRunning: async () => !!running,
  },
})

const addressIn = (address, from) => { try { const full = new URL(address, from).href; return isFile(full) && disk.isFile(pathOf(full)) ? full : undefined } catch { return undefined } }
const styled = (text, from) => text.replace(/url\((["']?)([^)"']+)\1\)/g, (all, _, address) => { const full = addressIn(address, from); return full ? `url("${lend(full)}")` : all })
// A page in a web view can’t ask the server itself, so the files that it names are put in their places first.
window.__withFiles = (html, url) => (!isFile(url) ? html : styled(html, url)
  .replace(/<link\b[^>]*\bhref\s*=\s*["']([^"']+\.css)[^>]*>/gi, (all, address) => { const full = addressIn(address, url); return full ? `<style>${styled(toText(disk.read(pathOf(full))), full)}</style>` : all })
  .replace(/(<script\b[^>]*?)\bsrc\s*=\s*["']([^"']+)["']([^>]*>)/gi, (all, before, address, after) => { const full = addressIn(address, url); return full ? `${before}${after}${toText(disk.read(pathOf(full))).replace(/<\/script/gi, '<\\/script')}` : all })
  .replace(/(<(?!a\b)[a-z][^>]*?\b(?:src|href|poster)\s*=\s*)(["'])([^"']+)\2/gi, (all, before, _, address) => { const full = addressIn(address, url); return full ? `${before}"${lend(full)}"` : all }))

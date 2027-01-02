import { Asset } from 'real:expo-asset'
import { add, bundle, caches, isFile, load, md5, toBytes } from '../native/system/disk'

export * from 'real:expo-asset'

// On a phone a loaded asset is a file, which the app can read, copy and share.
const loaded = new Map(), { downloadAsync } = Asset.prototype
async function toFile({ uri, type }) {
  const own = /^app\/[^?]*?(assets\/[^?]*)/.exec(uri)?.[1].replace(/\.[0-9a-f]{32}(?=\.)/, '')
  const { bytes, status } = await load(uri)
  if (status >= 400) throw new Error(`Unable to download asset from url: ${uri}`)
  return own ? add(bundle, bytes, decodeURIComponent(own)) : add(caches, bytes, `ExponentAsset-${md5(toBytes(uri))}.${type}`)
}
Asset.prototype.downloadAsync = async function () {
  await downloadAsync.call(this)
  // The browser loads fonts itself, from their address.
  if (isFile(this.uri) || /^(?:ttf|otf|woff2?)$/.test(this.type)) return this
  if (!loaded.has(this.uri)) loaded.set(this.uri, toFile(this).catch(() => this.uri))
  this.localUri = await loaded.get(this.uri)
  return this
}

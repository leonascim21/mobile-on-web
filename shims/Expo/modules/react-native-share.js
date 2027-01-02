// Sharing: the sheet of iOS, in which only "Copy" and "Save to Files" really do something.
import Clipboard from '../native/ExpoClipboard'
import { provide } from '../react-native/NativeModules'
import { addBlob, endingOf, fromBase64, temporary } from '../native/system/disk'
import { download } from '../native/system/files'
import { share, shareFile } from '../native/system/share'
import { writeMail, writeMessage } from '../native/system/write'

const activities = { AirDrop: 'AirDrop', Messages: 'Message', Mail: 'Mail', Copy: 'CopyToPasteboard', 'Save to Files': 'SaveToFiles' }
const activityOf = name => (name in activities ? `com.apple.UIKit.activity.${activities[name]}` : `com.apple.mobile${name.toLowerCase()}.SharingExtension`)
/** Files that are written out in their address become files of the phone. */
async function fileOf(url, name) {
  const [, type = 'text/plain', code, data] = /^data:([^;,]*)[^,]*?(;base64)?,(.*)$/s.exec(url) ?? []
  if (data === undefined) return url
  return addBlob(temporary, new Blob([code ? fromBase64(data) : decodeURIComponent(data)], { type }), `${(name ?? 'file').replace(/\.\w+$/, '')}.${endingOf(type)}`)
}
async function open({ urls = [], url, filenames = [], message, title, subject, activityItemSources: [source] = [], saveToFiles }) {
  const text = message ?? (source?.item?.default?.type === 'text' ? source.item.default.content : undefined), all = []
  if (!urls.length) urls = [url ?? (source?.item?.default?.type === 'url' ? source.item.default.content : undefined)].filter(Boolean)
  for (const [index, one] of urls.entries()) all.push(await fileOf(one, filenames[index]))
  const isFile = /^(?:file:|\/)/.test(all[0] ?? ''), save = () => { for (const one of all) download(one) }
  if (saveToFiles) { save(); return { success: true, message: activityOf('Save to Files') } }
  const copied = [text, ...isFile ? [] : all].filter(Boolean).join(' ')
  const actions = [['Copy', 'copy', () => { if (copied) Clipboard.setStringAsync(copied) }], ...isFile ? [['Save to Files', 'folder', save]] : []]
  const name = await (isFile ? shareFile(all[0], { actions, ...all.length > 1 && { title: `${all.length} Documents` } }) : share({ title: source?.linkMetadata?.title ?? title ?? subject ?? text ?? all[0] ?? '', under: all[0]?.replace(/^https?:\/\/(?:www\.)?|[/?#].*$/g, '') ?? 'Plain Text', actions }))
  return name ? { success: true, message: activityOf(name) } : { success: false, message: 'User did not share' }
}
provide({
  RNShare: {
    getConstants: () => ({}), open, isPackageInstalled: async () => false, isBase64File: async url => url.startsWith('data:'),
    async shareSingle({ social, urls = [], message = '', subject, recipient, email = recipient }) {
      const files = []
      for (const one of urls) files.push(await fileOf(one))
      if (social === 'email') return { success: await writeMail({ to: [email ?? ''].flat().filter(Boolean), subject, body: message, files }) === 'sent', message: '' }
      if (social === 'sms') return { success: await writeMessage({ to: [recipient].filter(Boolean), body: [message, ...files].join(' ') }) === 'sent', message: '' }
      throw Object.assign(new Error('Not installed'), { code: 'com.rnshare' })
    },
  },
})

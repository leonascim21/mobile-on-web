import { glass } from '../made-for'
import { onPull } from './pull'
import { css, h, present, slideOver } from './system'

css(`
.ios-share { display: flex; flex-direction: column; width: ${glass ? 'calc(100% - 12px); margin: auto 6px 6px; border-radius: 38px; padding-bottom: 20px' : '100%; margin-top: auto; border-radius: 10px 10px 0 0; padding-bottom: calc(20px + env(safe-area-inset-bottom))'}; max-width: 600px; max-height: calc(100% - 70px); background: #f2f2f7f2; -webkit-backdrop-filter: blur(25px) saturate(1.8); backdrop-filter: blur(25px) saturate(1.8); transform: translateY(110%); transition: transform .45s cubic-bezier(.32, .72, 0, 1); touch-action: none }
.dark .ios-share { background: #1c1c1ef2 }
.shown .ios-share { transform: translateY(var(--pulled, 0)) }
.shown .ios-share.pulled { transition: none }
.leaving .ios-share { transform: translateY(110%); transition-duration: .3s }
.ios-share header { display: flex; align-items: center; gap: 12px; padding: ${glass ? '18px 18px 16px' : '16px'}; text-align: start }
.ios-share .preview { flex: none; display: grid; place-content: center; width: 48px; height: 48px; border-radius: 10px; overflow: hidden; background: #fff; color: #8e8e93 }
.dark .ios-share .preview { background: #2c2c2e }
.ios-share .preview img { width: 48px; height: 48px; object-fit: cover }
.ios-share .what { flex: 1; min-width: 0 }
.ios-share .what * { overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
.ios-share h2 { margin: 0; font-size: 15px; line-height: 20px; font-weight: 600 }
.ios-share p { margin: 0; font-size: 13px; line-height: 18px; color: var(--gray) }
.ios-share .close { flex: none; display: grid; place-content: center; width: ${glass ? 44 : 30}px; height: ${glass ? 44 : 30}px; border-radius: 50%; background: #7878802e; ${glass ? '' : 'color: #7f7f83'} }
.ios-share .apps { display: flex; gap: 8px; padding: 14px ${glass ? 10 : 8}px 16px; border: solid #3c3c432e; border-width: .5px 0; overflow-x: auto; touch-action: pan-x }
.ios-share .apps button { flex: none; width: 76px; font-size: 11px; line-height: 14px }
.ios-share .apps svg { display: block; width: 60px; height: 60px; margin: 0 auto 7px; border-radius: ${glass ? 16 : 14}px }
.ios-share .actions { margin: 16px 16px 0; border-radius: ${glass ? 26 : 10}px; overflow: hidden; background: #fff }
.dark .ios-share .actions { background: #2c2c2e }
.ios-share .actions button { display: flex; align-items: center; justify-content: space-between; box-sizing: border-box; width: 100%; height: ${glass ? 52 : 44}px; padding: 0 16px; text-align: start }
.ios-share .actions button + button { border-top: .5px solid #3c3c4349 }
.dark .ios-share .actions button, .dark .ios-share .apps { border-color: #545458a6 }
.ios-share .actions svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round }
.ios-share button.pressed { background-color: #7878802e }
.ios-share .apps button.pressed { background: none; opacity: .5 }
`)

const app = (id, from, to, drawing) => `<svg viewBox="0 0 60 60"><defs><linearGradient id="share-${id}" x2="0" y2="1"><stop stop-color="${from}"/><stop offset="1" stop-color="${to}"/></linearGradient></defs><path fill="url(#share-${id})" d="M0 0h60v60H0z"/>${drawing}</svg>`
const line = drawing => `<svg viewBox="0 0 22 22">${drawing}</svg>`
const apple = name => `com.apple.UIKit.activity.${name}`
const apps = [
  { type: apple('AirDrop'), name: 'AirDrop', icon: app('airdrop', '#fff', '#eef3f8', '<g fill="none" stroke="#1e8bff" stroke-width="3" stroke-linecap="round"><path d="M24.5 37.5a8 8 0 1 1 11 0M19.5 42a15 15 0 1 1 21 0M14.5 46.5a22 22 0 1 1 31 0"/></g><path fill="#1e8bff" d="M30 33l11.5 14h-23z"/>') },
  { type: apple('Message'), name: 'Messages', icon: app('messages', '#67f26f', '#0cc42c', '<path fill="#fff" d="M30 13c-11 0-19.5 7-19.5 15.700 0 5 2.800 9.400 7.300 12.200-.3 2.300-1.5 4.400-3.200 5.800 3.400-.1 6.300-1.300 8.600-3.100 2.100.5 4.400.8 6.800.8 11 0 19.5-7 19.5-15.700S41 13 30 13z"/>') },
  { type: apple('Mail'), name: 'Mail', icon: app('mail', '#1e51ee', '#19d3fd', '<rect x="10" y="17" width="40" height="27" rx="4.5" fill="#fff"/><path d="M12 20l15 13.5a4.5 4.5 0 0 0 6 0L48 20M12 41.5l12.5-11.5M48 41.5L35.5 30" fill="none" stroke="#2b8df5" stroke-width="1.6"/>') },
  { type: 'com.apple.reminders.sharingextension', name: 'Reminders', icon: app('reminders', '#fff', '#f4f4f6', '<g fill="none" stroke="#c7c7cc" stroke-width="1.5"><path d="M24 17h26M24 30h26M24 43h26"/></g><circle cx="14" cy="17" r="4" fill="#1e8bff"/><circle cx="14" cy="30" r="4" fill="#ff453a"/><circle cx="14" cy="43" r="4" fill="#ff9f0a"/>') },
  { type: 'com.apple.mobilenotes.SharingExtension', name: 'Notes', icon: app('notes', '#fff', '#f4f4f6', '<path fill="#ffcf2e" d="M0 0h60v17H0z"/><path d="M0 21.5h60" stroke="#aeaeb2" stroke-width="1.5" stroke-dasharray="1.5 2.5"/><path d="M8 32h44M8 42h44" stroke="#d1d1d6" stroke-width="1.5"/>') },
]
const actions = [
  { type: apple('CopyToPasteboard'), name: 'Copy', icon: line('<rect x="3" y="3" width="11.5" height="13.5" rx="2.5"/><path d="M17.5 6.5a2 2 0 0 1 1.5 2v8a2.5 2.5 0 0 1-2.5 2.5H10a2 2 0 0 1-2-1.5"/>') },
  { type: apple('AddToReadingList'), name: 'Add to Reading List', isFor: 'url', icon: line('<circle cx="6" cy="13" r="3.5"/><circle cx="16" cy="13" r="3.5"/><path d="M9.5 12.5q1.5-1 3 0M2.5 12l2-6M19.5 12l-2-6"/>') },
  { type: apple('SaveToCameraRoll'), name: 'Save Image', isFor: 'image', icon: line('<path d="M11 2.5V14M7 10.5l4 4 4-4M6.5 7.5h-1A2.5 2.5 0 0 0 3 10v7a2.5 2.5 0 0 0 2.5 2.5h11A2.5 2.5 0 0 0 19 17v-7a2.5 2.5 0 0 0-2.5-2.5h-1"/>') },
  { type: 'com.apple.DocumentManagerUICore.SaveToFiles', name: 'Save to Files', isFor: 'file', icon: line('<path d="M2.5 16V6A1.5 1.5 0 0 1 4 4.5h4l2 2h8A1.5 1.5 0 0 1 19.5 8v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 16zM2.5 10h17"/>') },
]

const named = url => { try { const { hostname, pathname, protocol } = new URL(url); return /^https?:$/.test(protocol) ? hostname.replace(/^www\./, '') : decodeURIComponent(pathname.split('/').at(-1)) } catch { return url } }
/**
 * The system's share sheet, for `Share` and what else opens one. `url` can be that of a file, `image` a picture to show of it.
 * Resolves with the kind of what the visitor chose, or null. Only "Copy" really does something: the rest would leave the app.
 */
export const showShareSheet = ({ message, url, subject, image, excludedActivityTypes, style } = {}) => new Promise(resolve => {
  const isWeb = /^https?:/.test(url ?? ''), kind = isWeb ? 'url' : image ? 'image' : url ? 'file' : 'text'
  const allowed = ({ type, isFor }) => !excludedActivityTypes?.includes(type) && (!isFor || isFor === kind || (isFor === 'file' && kind === 'image'))
  const button = ({ type, name, icon }) => {
    const element = h('button', { type: 'button', innerHTML: icon })
    element.dataset.type = type
    const text = h('span', { textContent: name })
    if (type.endsWith('CopyToPasteboard') || actions.some(action => action.type === type)) element.prepend(text)
    else element.append(text)
    return element
  }
  const preview = h('div', { className: 'preview', innerHTML: image ? '' : line(isWeb ? '<circle cx="11" cy="11" r="8.5"/><path d="M14.5 7.5l-2 5-5 2 2-5z"/>' : '<path d="M5 2.5h7.5l4.5 4.5v12.5H5zM12.5 2.5V7H17M8 11h6M8 14.5h6"/>') }, image && h('img', { src: image, alt: '' }))
  const drawn = preview.querySelector('svg')
  if (drawn) Object.assign(drawn.style, { width: '26px', fill: 'none', stroke: 'currentColor', strokeWidth: 1.5, strokeLinejoin: 'round' })
  const card = h('div', { className: 'ios-share' },
    h('header', {}, preview, h('div', { className: 'what' }, h('h2', { textContent: subject || (url ? named(url) : message) || '' }), h('p', { textContent: isWeb ? named(url) : kind === 'text' ? 'Text' : kind === 'image' ? 'Image' : 'Document' })),
      h('button', { type: 'button', className: 'close', ariaLabel: 'Close', innerHTML: `<svg width="${glass ? 17 : 12}" height="${glass ? 17 : 12}" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="${glass ? 1.3 : 2}" stroke-linecap="round"><path d="M1 1l10 10M11 1L1 11"/></svg>` })),
    h('div', { className: 'apps' }, ...apps.filter(allowed).map(button)),
    h('div', { className: 'actions' }, ...actions.filter(allowed).map(button)))
  let done = false
  const pick = type => {
    if (done) return
    done = true
    if (type?.endsWith('CopyToPasteboard')) navigator.clipboard?.writeText([message, url].filter(Boolean).join(' ')).catch(() => {})
    stop()
    close().then(() => resolve(type))
  }
  const close = present(card, { style, label: 'Share', leave: 300, onOutside: () => pick(null), onKey: ({ key }) => key === 'Escape' && (pick(null), true) })
  const letGo = slideOver(card, element => pick(element.dataset.type ?? null))
  const stop = onPull(card, {
    canStart: () => true,
    onStart() { letGo(); card.classList.add('pulled') },
    onMove: by => card.style.setProperty('--pulled', `${by}px`),
    onEnd(by, speed) {
      card.classList.remove('pulled')
      if (by > card.offsetHeight / 3 || speed > 0.5) pick(null)
      else card.style.removeProperty('--pulled')
    },
  })
})

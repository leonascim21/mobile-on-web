import { glass } from '../made-for'
import { showShareSheet } from './shareSheet'
import { css, h, present, slideOver } from './system'

css(glass ? `
.ios-sheet { display: flex; flex-direction: column; width: 320px; max-width: calc(100% - 20px); max-height: calc(100% - 120px); padding: 16px; border-radius: 34px; transform: scale(1.1); opacity: 0; transition: transform .4s cubic-bezier(.2, 1.1, .3, 1), opacity .2s }
.shown .ios-sheet { transform: none; opacity: 1 }
.leaving .ios-sheet { transform: scale(.95); transition-duration: .2s }
.ios-sheet header { padding: 5px 14px 20px; text-align: center; font-size: 15px; line-height: 20px }
.ios-sheet h2, .ios-sheet p { margin: 0; font: inherit; white-space: pre-wrap }
.ios-sheet h2 + p { margin-top: 4px; color: var(--gray) }
.ios-sheet .options { display: flex; flex-direction: column; gap: 8px; overflow: auto; border-radius: 24px }
.ios-sheet .options + .cancel { margin-top: 8px }
.ios-sheet button { flex: none; padding: 0 16px }
.ios-sheet .destructive { color: var(--red) }
` : `
.ios-sheet { display: flex; flex-direction: column; gap: 8px; width: 100%; max-height: 100%; margin-top: auto; padding: 60px 8px max(8px, env(safe-area-inset-bottom)); text-align: center; transform: translateY(100%); transition: transform .4s cubic-bezier(.32, .72, 0, 1) }
.shown .ios-sheet { transform: none }
.leaving .ios-sheet { transform: translateY(100%); transition-duration: .25s }
.ios-sheet .options { border-radius: 13px; overflow: auto; background: #f5f5f5cc; -webkit-backdrop-filter: blur(25px) saturate(1.8); backdrop-filter: blur(25px) saturate(1.8) }
.dark .ios-sheet .options { background: #252525d1 }
.ios-sheet header { padding: 14px 16px; font-size: 13px; line-height: 18px; color: #3c3c4399 }
.dark .ios-sheet header { color: #ebebf599 }
.ios-sheet h2, .ios-sheet p { margin: 0; font: inherit; white-space: pre-wrap }
.ios-sheet h2 { font-weight: 600 }
.ios-sheet h2 + p { margin-top: 4px }
.ios-sheet button { display: block; flex: none; width: 100%; min-height: 57px; padding: 0 16px; font-size: 20px; line-height: 25px; color: var(--blue) }
.ios-sheet header + button, .ios-sheet .options button + button { border-top: .5px solid #3c3c4349 }
.dark .ios-sheet .options button { border-color: #545458a6 }
.ios-sheet button.pressed { background: var(--pressed) }
.ios-sheet .cancel { border-radius: 13px; background: #fff; font-weight: 600 }
.dark .ios-sheet .cancel { background: #1c1c1e }
.ios-sheet .cancel.pressed { background: #e5e5ea }
.dark .ios-sheet .cancel.pressed { background: #2c2c2e }
.ios-sheet .destructive { color: var(--red) }
`)

const shown = []
/** An action sheet as iOS draws it. `options` are `{ text, style, disabled, color }`. Resolves with the index of the chosen one, or that of "cancel", or -1. */
const showActionSheet = ({ title, message, options, tint, style }) => new Promise(resolve => {
  const cancel = options.findIndex(option => option.style === 'cancel')
  const elements = options.map(({ text, style: kind = 'default', disabled = false, color = kind === 'destructive' ? '' : tint }, index) => {
    const button = h('button', { type: 'button', disabled, className: `${glass ? 'ios-pill ' : ''}${kind}`, textContent: text ?? '', style: { color: color ?? '' } })
    button.dataset.index = index
    return button
  })
  const header = (title || message) && h('header', {}, title && h('h2', { textContent: title }), message && h('p', { textContent: message }))
  const others = elements.filter((_, index) => index !== cancel)
  const card = h('div', { className: glass ? 'ios-sheet ios-glass' : 'ios-sheet' }, glass && header, h('div', { className: 'options' }, !glass && header, ...others), elements[cancel])
  let done = false
  const pick = index => {
    if (done) return
    done = true
    shown.splice(shown.indexOf(pick), 1)
    close().then(() => resolve(index))
  }
  const dismiss = () => { if (cancel >= 0) pick(cancel) }
  const close = present(card, {
    style, label: title || message, leave: glass ? 200 : 250, onOutside: dismiss,
    onKey: ({ key }) => key === 'Escape' && (dismiss(), true),
  })
  // In iOS 18 what is above it belongs to it, for its movement.
  card.addEventListener('click', event => { if (event.target === card && !glass) dismiss() })
  slideOver(card, button => pick(Number(button.dataset.index)))
  shown.push(pick)
})

const need = (condition, text) => { if (!condition) throw new Error(text) }
export default {
  showActionSheetWithOptions(options, callback) {
    need(typeof options === 'object' && options !== null, 'Options must be a valid object')
    need(typeof callback === 'function', 'Must provide a valid callback')
    const { title, message, options: texts = [], cancelButtonIndex, destructiveButtonIndex, disabledButtonIndices = [], tintColor, cancelButtonTintColor, disabledButtonTintColor, userInterfaceStyle } = options
    const destructive = [destructiveButtonIndex].flat()
    showActionSheet({
      title, message, tint: tintColor, style: userInterfaceStyle || undefined,
      options: texts.map((text, index) => {
        const style = destructive.includes(index) ? 'destructive' : index === cancelButtonIndex ? 'cancel' : 'default', disabled = (disabledButtonIndices ?? []).includes(index)
        return { text, style, disabled, color: (disabled && disabledButtonTintColor) || (style === 'cancel' && cancelButtonTintColor) || undefined }
      }),
    }).then(index => { if (index >= 0) callback(index) })
  },
  showShareActionSheetWithOptions(options, failure, success) {
    need(typeof options === 'object' && options !== null, 'Options must be a valid object')
    need(typeof failure === 'function', 'Must provide a valid failureCallback')
    need(typeof success === 'function', 'Must provide a valid successCallback')
    showShareSheet({ ...options, style: options.userInterfaceStyle || undefined }).then(activity => success(activity !== null, activity))
  },
  // Without calling back, as the real one.
  dismissActionSheet: () => shown.at(-1)?.(-1),
}

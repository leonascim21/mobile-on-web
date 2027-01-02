import { glass } from '../made-for'
import { inputModes } from './keyboards'
import { css, h, present, slideOver } from './system'

css(glass ? `
.ios-alert { width: 320px; max-width: calc(100% - 20px); max-height: calc(100% - 120px); overflow: auto; padding: 21px 16px 16px; border-radius: 34px; transform: scale(1.1); opacity: 0; transition: transform .4s cubic-bezier(.2, 1.1, .3, 1), opacity .2s }
.shown .ios-alert { transform: none; opacity: 1 }
.leaving .ios-alert { transform: scale(.95); transition-duration: .2s }
.ios-alert h2 { margin: 0 14px; font: inherit; font-weight: 600; white-space: pre-wrap; overflow-wrap: break-word }
.ios-alert p { margin: 6px 14px 0; font-size: 15px; line-height: 20px; color: var(--gray); white-space: pre-wrap; overflow-wrap: break-word }
.ios-alert h2:empty, .ios-alert p:empty { display: none }
.ios-alert h2:empty + p { margin-top: 0 }
.ios-alert .fields { margin: 16px 0 0; border-radius: 12px; overflow: hidden; background: #fff; box-shadow: 0 0 0 .5px #0003 }
.dark .ios-alert .fields { background: #0006; box-shadow: 0 0 0 .5px #ffffff30 }
.ios-alert input { height: 40px; padding: 0 12px; font-size: 17px }
.ios-alert .buttons { display: flex; gap: 8px; margin-top: 19px }
.ios-alert .stacked { flex-direction: column }
.ios-alert button { flex: 1 1 0; min-width: 0; padding: 0 12px }
.ios-alert .stacked button { flex: none }
.ios-alert .buttons .preferred { background: var(--blue); color: #fff }
.ios-alert .preferred.pressed { filter: brightness(.85) }
.ios-alert .destructive { color: var(--red) }
.ios-alert .buttons .preferred.destructive { background: var(--red); color: #fff }
` : `
.ios-alert { display: flex; flex-direction: column; width: 270px; max-height: calc(100% - 100px); border-radius: 14px; overflow: hidden; background: #f2f2f2cc; -webkit-backdrop-filter: blur(25px) saturate(1.8); backdrop-filter: blur(25px) saturate(1.8); text-align: center; transform: scale(1.15); opacity: 0; transition: transform .35s cubic-bezier(.2, .9, .3, 1), opacity .2s }
.dark .ios-alert { background: #252525d1 }
.shown .ios-alert { transform: none; opacity: 1 }
.leaving .ios-alert { transform: none }
.ios-alert .text { padding: 19px 16px 20px; overflow: auto }
.ios-alert h2 { margin: 0; font: inherit; font-weight: 600; white-space: pre-wrap; overflow-wrap: break-word }
.ios-alert p { margin: 2px 0 0; font-size: 13px; line-height: 18px; white-space: pre-wrap; overflow-wrap: break-word }
.ios-alert h2:empty, .ios-alert p:empty { display: none }
.ios-alert .fields { margin-top: 16px; border-radius: 7px; overflow: hidden; background: #fff; box-shadow: 0 0 0 .5px #3c3c435c }
.dark .ios-alert .fields { background: #1c1c1e; box-shadow: 0 0 0 .5px #54545899 }
.ios-alert input { height: 30px; padding: 0 7px; font-size: 13px }
.ios-alert .buttons { flex: none; display: flex }
.ios-alert .stacked { flex-direction: column; max-height: 60%; overflow: auto }
.ios-alert button { flex: 1 0 44px; min-width: 0; min-height: 44px; padding: 0 8px; color: var(--blue); border-top: .5px solid #3c3c435c }
.ios-alert .stacked button { flex-basis: auto }
.ios-alert .buttons:not(.stacked) button + button { border-left: .5px solid #3c3c435c }
.dark .ios-alert button { border-color: #545458a6 !important }
.ios-alert button.pressed { background: var(--pressed) }
.ios-alert .strong { font-weight: 600 }
.ios-alert .destructive { color: var(--red) }
`)
css(`
.ios-alert input { display: block; box-sizing: border-box; width: 100%; margin: 0; border: 0; border-radius: 0; background: none; font-family: inherit; color: inherit; outline: none; caret-color: var(--blue); user-select: text; -webkit-user-select: text }
.ios-alert input::placeholder { color: inherit; opacity: .3 }
.ios-alert input + input { border-top: .5px solid #3c3c435c }
.ios-alert .secure { -webkit-text-security: disc }
.ios-alert .label { display: inline-block; max-width: 100%; vertical-align: top; overflow: hidden; text-overflow: ellipsis; white-space: nowrap }
`)

/**
 * An alert as iOS draws it. `buttons` are `{ text, style, isPreferred, disabled }`, `fields` are `{ placeholder, value, secure, inputMode }`.
 * Resolves with the index of the button and the texts of the fields, once the alert is gone.
 */
const showAlert = ({ title = '', message = '', buttons, fields = [], style }) => new Promise(resolve => {
  const order = buttons.map((_, index) => index)
  // Cancel is on the left of two and at the end of more.
  const cancel = buttons.findIndex(button => button.style === 'cancel'), preferred = buttons.findIndex(button => button.isPreferred)
  if (cancel >= 0 && buttons.length > 1) {
    order.splice(cancel, 1)
    if (buttons.length === 2) order.unshift(cancel)
    else order.push(cancel)
  }
  const strong = preferred >= 0 ? preferred : cancel
  const elements = order.map(index => {
    const { text, style: kind = 'default', disabled = false } = buttons[index]
    const button = h('button', { type: 'button', disabled, className: `${glass ? 'ios-pill ' : ''}${kind} ${index === preferred ? 'preferred' : ''} ${index === strong ? 'strong' : ''}` }, h('span', { className: 'label', textContent: text ?? '' }))
    button.dataset.index = index
    return button
  })
  const inputs = fields.map(({ placeholder = '', value = '', secure, inputMode = '' }) => h('input', { placeholder, value, className: secure ? 'secure' : '', inputMode, autocomplete: 'one-time-code', spellcheck: false, autocapitalize: 'off', enterKeyHint: 'done' }))
  const row = h('div', { className: 'buttons' }, ...elements)
  const text = [h('h2', { textContent: title }), h('p', { textContent: message }), inputs.length > 0 && h('div', { className: 'fields' }, ...inputs)]
  const card = glass ? h('div', { className: 'ios-alert ios-glass' }, ...text, row) : h('div', { className: 'ios-alert' }, h('div', { className: 'text' }, ...text), row)
  const pick = index => close().then(() => resolve({ index, values: inputs.map(input => input.value) }))
  const close = present(card, {
    style, role: 'alertdialog', label: [title, message].filter(Boolean).join('. '),
    onKey({ key, isComposing }) {
      if (isComposing) return false
      const chosen = key === 'Escape' ? cancel : key === 'Enter' && !document.activeElement?.closest('.ios-alert button')
        ? preferred >= 0 ? preferred : buttons.length === 1 ? 0 : inputs.length ? buttons.findIndex(button => button.style !== 'cancel') : -1 : -1
      if (chosen >= 0) pick(chosen)
      return chosen >= 0
    },
  })
  // Two stand next to each other if their texts fit.
  if (elements.length !== 2 || elements.some(({ firstChild }) => firstChild.scrollWidth > (glass ? 116 : 119))) row.classList.add('stacked')
  if (row.classList.contains('stacked') && elements.length === 2 && cancel >= 0) row.append(elements[0])
  slideOver(card, button => pick(Number(button.dataset.index)))
  inputs[0]?.focus({ preventScroll: true })
})

const kinds = { 'secure-text': [{ placeholder: 'Password', secure: true }], 'login-password': [{ placeholder: 'Login' }, { placeholder: 'Password', secure: true }], 'plain-text': [{}] }

export default class Alert {
  static alert(title, message, buttons, options) { Alert.prompt(title, message, buttons, 'default', undefined, undefined, options) }

  static prompt(title, message, callbackOrButtons, type = 'plain-text', defaultValue, keyboardType, options) {
    const given = Array.isArray(callbackOrButtons) ? callbackOrButtons : [], last = style => given.findLastIndex(button => button.style === style)
    const fields = (kinds[type] ?? []).map((field, index) => index ? field : { ...field, value: defaultValue ?? '', inputMode: inputModes[keyboardType] })
    // As in React Native: one of each kind, and a last one without a text is left out.
    let buttons = given.map(({ text, isPreferred }, index) => ({ index, text, isPreferred: !!isPreferred, style: index === last('cancel') ? 'cancel' : index === last('destructive') ? 'destructive' : 'default' }))
      .filter(({ text }, index) => text || index < given.length - 1)
    if (!buttons.length) buttons = fields.length ? [{ index: 0, text: 'OK' }, { index: 1, text: 'Cancel', style: 'cancel' }] : [{ index: 0, text: 'OK', style: 'cancel' }]
    const { userInterfaceStyle } = options ?? {}
    showAlert({ title: title ?? '', message: message ?? '', buttons, fields, style: userInterfaceStyle === 'light' || userInterfaceStyle === 'dark' ? userInterfaceStyle : undefined }).then(({ index, values }) => {
      const key = buttons[index].index, call = typeof callbackOrButtons === 'function' ? key === 0 && callbackOrButtons : given[key]?.onPress
      if (!fields.length) call?.()
      else if (call) call(type === 'login-password' ? { login: values[0], password: values[1] } : values[0])
    })
  }
}

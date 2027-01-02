// Stripe without Stripe: its sheets and card fields work, every payment goes through, and nothing is sent or charged.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { DeviceEventEmitter, processColor, StyleSheet } from 'react-native'
import { Apple } from '../native/ExpoAppleAuthentication'
import { name as appName } from '../native/system/app'
import { recognise } from '../native/system/face'
import { bottom, Glyph, Sheet, show } from '../native/system/ui'
import { scheme } from '../phone'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { brandOf, digitsOf, readCard, writeDate, writeNumber } from './cards'
import { money } from './products'

const emit = (name, event) => DeviceEventEmitter.emit(name, event)
const newId = kind => `${kind}_demo${Math.random().toString(36).slice(2, 14)}`
const failure = (code, message) => ({ error: { code, message, localizedMessage: message, declineCode: null, stripeErrorCode: null, type: null } })
const cancelled = what => failure('Canceled', `The ${what} has been canceled`)
const test = { number: '4242 4242 4242 4242', date: '12/34', code: '123', zip: '94107' }
const blank = { number: '', date: '', code: '', zip: '' }

const methodOf = (card = {}, billingDetails, type = 'Card') => ({
  id: newId('pm'), liveMode: false, customerId: null, paymentMethodType: type, billingDetails: { name: null, email: null, phone: null, ...billingDetails, address: { country: 'US', city: null, line1: null, line2: null, postalCode: null, state: null, ...billingDetails?.address } },
  Card: { brand: card.brand ?? 'Visa', country: 'US', expYear: 2000 + (card.expiryYear ?? 34), expMonth: card.expiryMonth ?? 12, fingerprint: null, funding: 'credit', last4: card.last4 ?? '4242', preferredNetwork: null, availableNetworks: [(card.brand ?? 'visa').toLowerCase()], threeDSecureUsage: { isSupported: true } },
  Ideal: {}, Fpx: {}, SepaDebit: {}, BacsDebit: {}, AuBecsDebit: {}, USBankAccount: {}, Upi: {},
})
const secrets = {}
const intentOf = (secret, paymentMethod, status = 'Succeeded') => (secrets[secret] = {
  id: String(secret).split('_secret_')[0], amount: 0, currency: 'usd', created: String(Date.now()), status, description: null, receiptEmail: null, canceledAt: null, clientSecret: secret, livemode: false, paymentMethodId: paymentMethod?.id ?? null, paymentMethod: paymentMethod ?? null, paymentMethodTypes: ['Card'],
  captureMethod: 'Automatic', confirmationMethod: 'Automatic', usage: 'OffSession', lastPaymentError: null, lastSetupError: null, shipping: null, nextAction: null,
})
const priceOf = (amount, currency = 'usd') => {
  const places = new Intl.NumberFormat('en-US', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits
  return money(amount / 10 ** places, currency)
}

const colors = { Visa: '#1a1f71', MasterCard: '#eb001b', AmericanExpress: '#006fcf', Discover: '#f58220', DinersClub: '#0079be', JCB: '#0b4ea2', UnionPay: '#e21836' }
const marks = { Visa: 'VISA', AmericanExpress: 'AMEX', Discover: 'DISC', DinersClub: 'DC', JCB: 'JCB', UnionPay: 'UP' }
/** A small card of a brand. */
const Mark = ({ brand, size = 32 }) => (
  <svg width={size} height={size * 0.66} viewBox="0 0 48 32" style={{ flex: 'none' }} aria-label={brand}>
    <rect x=".5" y=".5" width="47" height="31" rx="5" fill={brand === 'AmericanExpress' ? colors.AmericanExpress : brand === 'Unknown' ? '#8e8e93' : '#fff'} stroke="#0002" />
    {brand === 'Unknown' ? <path d="M0 8h48v6H0zM6 21h12v4H6z" fill="#fff" />
      : brand === 'MasterCard' ? <><circle cx="19" cy="16" r="9" fill="#eb001b" /><circle cx="29" cy="16" r="9" fill="#f79e1b" fillOpacity=".9" /></>
        : <text x="24" y="21" textAnchor="middle" fontSize="13" fontWeight="800" fontFamily="system-ui, sans-serif" fontStyle={brand === 'Visa' ? 'italic' : 'normal'} fill={brand === 'AmericanExpress' ? '#fff' : colors[brand]}>{marks[brand]}</text>}
  </svg>
)
const pictures = {}
/** The same as a picture, which comes as base64. */
function pictureOf(brand) {
  if (pictures[brand]) return pictures[brand]
  const canvas = Object.assign(document.createElement('canvas'), { width: 90, height: 60 }), pen = canvas.getContext('2d')
  pen.fillStyle = colors[brand] ?? '#000'
  pen.beginPath()
  pen.roundRect(0, 0, 90, 60, 8)
  pen.fill()
  Object.assign(pen, { fillStyle: '#fff', textAlign: 'center', font: 'bold 24px system-ui, sans-serif' }).fillText(marks[brand] ?? (brand === 'ApplePay' ? 'Pay' : 'MC'), 45, 39)
  return (pictures[brand] = canvas.toDataURL('image/png').split(',')[1])
}
const optionOf = card => (card === 'ApplePay' ? { label: 'Apple Pay', image: pictureOf('ApplePay'), paymentMethodType: 'apple_pay' } : { label: `•••• ${card.last4}`, image: pictureOf(card.brand), paymentMethodType: 'card' })

// The fields for a card, which go on to the next by themselves.

const order = ['number', 'date', 'code', 'zip'], names = { number: 'CardNumber', date: 'ExpiryDate', code: 'Cvc', zip: 'PostalCode' }
function useCard(start, { needsZip, onChange }) {
  const [value, set] = useState(start), inputs = useRef({}), details = readCard(value, { needsZip }), fields = needsZip ? order : order.slice(0, 3)
  const change = (name, typed) => {
    const { brand, code, length } = brandOf(digitsOf(name === 'number' ? typed : value.number))
    // Taking away the line between the month and the year takes the digit before it too.
    const text = name === 'number' ? writeNumber(typed) : name === 'date' ? writeDate(typed) : name === 'code' ? digitsOf(typed).slice(0, code) : typed.toUpperCase().slice(0, 10)
    const next = { ...value, [name]: text }, read = readCard(next, { needsZip })
    set(next)
    onChange?.(read, next)
    const isFull = { number: digitsOf(text).length === length && read.validNumber === 'Valid', date: text.length === 5 && read.validExpiryDate === 'Valid', code: text.length === code && brand !== 'Unknown' }[name]
    if (isFull && text.length > value[name].length) inputs.current[fields[fields.indexOf(name) + 1]]?.focus()
  }
  const field = (name, more = {}) => ({
    ref: element => { inputs.current[name] = element }, value: value[name], inputMode: name === 'zip' ? 'text' : 'numeric', autoComplete: 'off', 'aria-label': { number: 'Card number', date: 'Expiration date', code: 'Security code', zip: 'ZIP' }[name], ...more,
    onChange: event => change(name, event.target.value), onKeyDown: event => { if (event.key === 'Backspace' && !value[name]) inputs.current[fields[fields.indexOf(name) - 1]]?.focus() },
  })
  const isWrong = name => ({ number: details.validNumber, date: details.validExpiryDate, code: details.validCVC }[name] === 'Invalid')
  return { value, set, details, field, inputs, isWrong }
}
const css = color => (typeof color === 'number' ? `rgba(${color >>> 16 & 255},${color >>> 8 & 255},${color & 255},${(color >>> 24) / 255})` : color && typeof processColor(color) === 'number' ? css(processColor(color)) : color ?? undefined)

/** Stripe's two fields that stand in an app: in one line, or one below the other. */
const cardView = isForm => forwardRef(function Card({ style, cardStyle = {}, placeholders = {}, postalCodeEnabled = true, disabled, autofocus, dangerouslyGetFullCardDetails: isOpen, defaultValues, onCardChange, onFormComplete, onFocusChange, testID }, ref) {
  const needsZip = isForm || postalCodeEnabled, box = useRef(null), last = useRef(false), [focused, setFocused] = useState(null)
  const tell = (details, { number, code, zip }) => {
    chosen = details.complete ? { ...details, postalCode: zip } : null
    const told = { ...details, ...needsZip && { postalCode: zip }, ...isForm && { country: 'US' }, ...isOpen && { number: digitsOf(number), cvc: code } }, event = { nativeEvent: { ...told, card: told } }
    if (!isForm) return onCardChange?.(event)
    if (details.complete || last.current) onFormComplete?.(event)
    last.current = details.complete
  }
  const card = useCard({ ...blank, zip: defaultValues?.postalCode ?? '' }, { needsZip, onChange: tell }), { inputs, field, isWrong, details } = card
  useImperativeHandle(ref, () => Object.assign(box.current, {
    focus: () => inputs.current.number.focus(), blur: () => Object.values(inputs.current).forEach(one => one?.blur()), clear: () => { card.set(blank); tell(readCard(blank, { needsZip }), blank) },
  }))
  useEffect(() => { if (autofocus) inputs.current.number.focus(); return () => { chosen = null } }, [])
  const { fontSize = 17, fontFamily } = cardStyle, text = css(cardStyle.textColor) ?? 'inherit'
  const input = (name, holder, width) => (
    <input {...field(name, { placeholder: holder, disabled })} {...name === 'number' && isShort && { value: details.last4 }} onFocus={() => { setFocused(name); onFocusChange?.({ nativeEvent: { focusedField: names[name] } }) }} onBlur={event => { setFocused(null); if (!box.current?.contains(event.relatedTarget)) onFocusChange?.({ nativeEvent: { focusedField: null } }) }}
      style={{ width, flex: width ? 'none' : 1, minWidth: 0, border: 0, outline: 0, padding: 0, background: 'none', font: 'inherit', letterSpacing: 'inherit', color: isWrong(name) ? css(cardStyle.textErrorColor) ?? '#ff3b30' : text, caretColor: css(cardStyle.cursorColor) }} />
  )
  const view = StyleSheet.flatten(style) ?? {}, isDark = scheme() === 'dark', holders = { number: placeholders.number ?? (isForm ? 'Card number' : '4242 4242 4242 4242'), date: placeholders.expiration ?? 'MM/YY', code: placeholders.cvc ?? 'CVC', zip: placeholders.postalCode ?? 'ZIP' }
  const look = {
    ...view, display: 'flex', boxSizing: 'border-box', background: css(cardStyle.backgroundColor) ?? (isForm ? isDark ? '#1c1c1e' : '#fff' : 'transparent'), borderStyle: 'solid', borderColor: css(cardStyle.borderColor) ?? (isDark ? '#48484a' : '#c6c6c8'), borderWidth: cardStyle.borderWidth ?? (isForm ? 1 : 0), borderRadius: cardStyle.borderRadius ?? (isForm ? 8 : 5),
    color: isDark ? '#fff' : '#000', font: `${fontSize}px ${fontFamily ? `"${fontFamily}", ` : ''}-apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif`, letterSpacing: -0.43, '--holder': css(cardStyle.placeholderColor) ?? (isDark ? '#636366' : '#c5c5c7'),
  }
  const line = { display: 'flex', alignItems: 'center', gap: 10, padding: '0 14px', flex: 1, minHeight: 44, borderTop: `.5px solid ${look.borderColor}` }, brand = <Mark brand={details.validCVC === 'Incomplete' && card.value.code ? 'Unknown' : details.brand} />
  // A whole number makes room for the rest by its last digits, until it is edited.
  const isShort = !isForm && focused !== 'number' && details.validNumber === 'Valid'
  return (
    <div ref={box} data-testid={testID} style={{ ...look, ...isForm ? { flexDirection: 'column', overflow: 'hidden' } : { alignItems: 'center', gap: 8, padding: '0 10px' } }}>
      <style>{'input::placeholder { color: var(--holder); opacity: 1 }'}</style>
      {isForm ? (
        <>
          <div style={{ ...line, borderTop: 0 }}>{input('number', holders.number)}{brand}</div>
          <div style={line}>{input('date', holders.date)}{input('code', holders.code)}</div>
          <div style={line}>United States</div>
          <div style={line}>{input('zip', holders.zip)}</div>
        </>
      ) : <>{brand}{input('number', holders.number)}{input('date', holders.date, '3.1em')}{input('code', holders.code, '2.3em')}{needsZip && input('zip', holders.zip, isShort ? '3.4em' : '1.8em')}</>}
    </div>
  )
})
/** What was last typed into one of them, which is what a payment is made with. */
let chosen = null

// Apple Pay

const PayMark = ({ size, style }) => <span style={{ display: 'inline-flex', alignItems: 'center', gap: size * 0.06, fontSize: size, lineHeight: 1, fontWeight: 500, letterSpacing: -size * 0.03, ...style }}><Apple size={size * 0.95} />Pay</span>
function PaySheet({ leave, title, items, total, asksAddress }) {
  const [isDone, set] = useState(false), row = (name, value) => <div className="row" style={{ justifyContent: 'space-between', gap: 20 }}><span className="second" style={{ whiteSpace: 'nowrap' }}>{name}</span><span style={{ textAlign: 'right' }}>{value}</span></div>
  return (
    <>
      <div className="bar"><PayMark size={22} /><span /><button onClick={() => leave(false)} aria-label="Cancel"><Glyph name="close" /></button></div>
      <div className="body" style={{ padding: `4px 20px calc(${bottom} + 16px)` }}>
        <div className="group" style={{ margin: '0 0 12px', background: 'var(--fill)' }}>
          <div className="row"><Mark brand="Visa" size={44} /><span>Demo Card<br /><span className="second small">•••• 4242</span></span></div>
          {asksAddress && row('Ship to', 'Kate Bell, 165 Davis Street, Hillsborough')}
          {row('Contact', 'kate.bell@example.com')}
        </div>
        {items.map((item, index) => <div key={index} style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 4px' }} className="second small"><span>{item.label}</span>{item.isPending ? 'Amount Pending' : item.price}</div>)}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '8px 4px 16px' }}><span className="second">Pay {title}</span><b style={{ fontSize: 28, fontWeight: 600 }}>{total}</b></div>
        <button className="main" disabled={isDone} onClick={async () => { await recognise(); set(true); setTimeout(() => leave(true), 900) }} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>{isDone ? <><Glyph name="check" />Done</> : 'Pay with Face ID'}</button>
        <p className="second small" style={{ textAlign: 'center', margin: '10px 0 0' }}>This is a demo, and nothing is charged.</p>
      </div>
    </>
  )
}
function askApplePay({ cartItems = [], currencyCode = 'USD', requiredShippingAddressFields, title } = {}) {
  const items = cartItems.map(one => ({ ...one, price: money(Number(one.amount ?? 0), currencyCode) })), last = items.at(-1)
  return show(close => <Sheet close={close} kind="low" otherwise={false}>{leave => <PaySheet leave={leave} title={title ?? last?.label ?? appName} items={items.slice(0, -1)} total={last?.price ?? ''} asksAddress={requiredShippingAddressFields?.length > 0} />}</Sheet>)
}
const contact = { emailAddress: 'kate.bell@example.com', phoneNumber: '(555) 564-8583', name: { givenName: 'Kate', familyName: 'Bell' }, postalAddress: { street: '165 Davis Street', city: 'Hillsborough', state: 'CA', postalCode: '94010', country: 'United States', isoCountryCode: 'US' } }

// The payment sheet

let asked = {}, picked = null, answerIntent
/** With `intentConfiguration` the app's server makes the payment once the visitor pays, and is asked here. */
const askServer = method => new Promise(done => {
  const { intentConfiguration } = asked
  answerIntent = done
  if (intentConfiguration.confirmationTokenConfirmHandler) emit('onConfirmationTokenHandlerCallback', { confirmationToken: { id: newId('ctoken'), created: Date.now() / 1000, liveMode: false, paymentMethodPreview: { ...method, type: 'Card' }, returnURL: null, setupFutureUsage: null, shipping: null } })
  else emit('onConfirmHandlerCallback', { paymentMethod: method, shouldSavePaymentMethod: false })
})
async function settle(card) {
  const method = methodOf(card === 'ApplePay' ? {} : card, asked.defaultBillingDetails)
  if (asked.intentConfiguration) {
    const { error } = await askServer(method)
    if (error) return failure('Failed', error.localizedMessage ?? error.message ?? 'The payment failed.')
  } else await new Promise(done => setTimeout(done, 900))
  const secret = asked.paymentIntentClientSecret ?? asked.setupIntentClientSecret
  if (secret) intentOf(secret, method)
  return {}
}

function look({ appearance = {}, style }) {
  const isDark = style === 'alwaysDark' || (style !== 'alwaysLight' && scheme() === 'dark'), pick = all => all?.[isDark ? 'dark' : 'light'] ?? all ?? {}
  const all = pick(appearance.colors), button = pick(appearance.primaryButton?.colors), shapes = appearance.shapes ?? {}
  return {
    isDark, primary: css(all.primary) ?? '#007aff', back: css(all.background), cell: css(all.componentBackground), line: css(all.componentBorder), text: css(all.primaryText), fieldText: css(all.componentText), second: css(all.secondaryText), radius: shapes.borderRadius ?? 6, button: css(button.background) ?? css(all.primary) ?? '#007aff', buttonText: css(button.text) ?? '#fff', buttonRadius: appearance.primaryButton?.shapes?.borderRadius ?? shapes.borderRadius ?? 6, font: appearance.font?.family,
  }
}
function CardSheet({ leave, pay, label, title, applePay, options }) {
  const card = useCard(test, { needsZip: true }), [state, set] = useState('ready'), [problem, say] = useState(), { field, isWrong, details } = card
  const { isDark, back, cell, line, text, second, fieldText, radius, button, buttonText, buttonRadius, font } = look(options), edge = `1px solid ${line ?? 'var(--line)'}`
  const act = async what => {
    if (state !== 'ready') return
    set('busy')
    say()
    const { error } = await pay(what)
    if (error) { set('ready'); return error.code === 'Canceled' ? undefined : say(error.message) }
    set('done')
    setTimeout(() => leave(what), 700)
  }
  const input = (name, holder, style) => <input {...field(name, { placeholder: holder })} style={{ flex: 1, minWidth: 0, height: 46, padding: '0 12px', color: isWrong(name) ? 'var(--red)' : fieldText ?? 'inherit', ...style }} />
  const heading = words => <div style={{ fontSize: 13, lineHeight: '18px', fontWeight: 500, letterSpacing: -0.08, color: second ?? 'var(--second)', margin: '14px 0 6px' }}>{words}</div>, pane = { border: edge, borderRadius: radius, background: cell ?? 'var(--cell)', overflow: 'hidden' }, row = { display: 'flex', alignItems: 'center', borderTop: edge }
  return (
    <div className="body" style={{ padding: `18px 20px calc(${bottom} + 16px)`, background: back, color: text, fontFamily: font && `"${font}"`, '--holder': 'var(--third)' }}>
      <style>{'input::placeholder { color: var(--holder); opacity: 1 }'}</style>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <span style={{ fontSize: 11, lineHeight: '16px', fontWeight: 700, letterSpacing: 0.3, padding: '2px 6px', borderRadius: 4, background: '#ffdd93', color: '#a35200' }}>TEST MODE</span>
        <button aria-label="Close" onClick={() => leave(null)} disabled={state === 'busy'} style={{ width: 30, height: 30, borderRadius: 15, background: 'var(--fill)', display: 'grid', placeItems: 'center', color: 'var(--second)' }}><Glyph name="close" size={14} weight={3} /></button>
      </div>
      {applePay ? (
        <>
          <button aria-label="Apple Pay" onClick={() => act('ApplePay')} style={{ width: '100%', height: 48, borderRadius: buttonRadius, background: isDark ? '#fff' : '#000', color: isDark ? '#000' : '#fff', display: 'grid', placeItems: 'center' }}><PayMark size={20} /></button>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '18px 0 4px', fontSize: 13, color: second ?? 'var(--second)' }}><i style={{ flex: 1, height: 1, background: 'var(--line)' }} />Or pay with a card<i style={{ flex: 1, height: 1, background: 'var(--line)' }} /></div>
        </>
      ) : <b style={{ fontSize: 20, lineHeight: '25px', fontWeight: 700 }}>{title}</b>}
      {heading('Card information')}
      <div style={pane}>
        <div style={{ display: 'flex', alignItems: 'center', paddingRight: 12 }}>{input('number', 'Card number')}<Mark brand={details.brand} /></div>
        <div style={row}>{input('date', 'MM / YY')}{input('code', 'CVC', { borderLeft: edge })}</div>
      </div>
      {heading('Country or region')}
      <div style={pane}><div style={{ height: 46, padding: '0 12px', display: 'flex', alignItems: 'center' }}>United States</div><div style={row}>{input('zip', 'ZIP')}</div></div>
      {problem && <p role="alert" style={{ margin: '12px 0 0', fontSize: 14, lineHeight: '19px', color: 'var(--red)' }}>{problem}</p>}
      <button onClick={() => act(details)} disabled={!details.complete || state !== 'ready'} style={{ width: '100%', height: 48, marginTop: 24, borderRadius: buttonRadius, fontWeight: 600, background: state === 'done' ? '#24b47e' : button, color: buttonText, opacity: details.complete ? 1 : 0.6, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
        {state === 'done' ? <Glyph name="check" /> : state === 'busy' ? 'Processing…' : <>{label}{/^Pay/.test(label) && <Glyph name="lock" size={16} />}</>}
      </button>
      <p className="second small" style={{ textAlign: 'center', margin: '10px 0 0' }}>This is a demo, and nothing is charged.</p>
    </div>
  )
}
const askCard = (pay, more) => show(close => <Sheet close={close} kind="low" otherwise={null}>{leave => <CardSheet leave={leave} pay={pay} options={asked} {...more} />}</Sheet>)
async function payWith(what) {
  const { mode } = asked.intentConfiguration ?? {}
  if (what === 'ApplePay' && !await askApplePay({ title: asked.merchantDisplayName, currencyCode: mode?.currencyCode ?? 'USD', cartItems: asked.applePay?.cartItems ?? (mode?.amount ? [{ label: asked.merchantDisplayName, amount: mode.amount / 100 }] : []) })) return cancelled('payment')
  return settle(what)
}
async function presentPaymentSheet({ timeout } = {}) {
  const { intentConfiguration: { mode } = {}, customFlow, setupIntentClientSecret, applePay, primaryButtonLabel } = asked, isSetup = setupIntentClientSecret || (mode && !mode.amount)
  const label = primaryButtonLabel ?? (customFlow ? 'Continue' : isSetup ? 'Set up' : mode ? `Pay ${priceOf(mode.amount, mode.currencyCode)}` : 'Pay')
  const sheet = askCard(customFlow ? async () => ({}) : payWith, { label, title: isSetup ? 'Add your payment information' : 'Enter your payment details', applePay })
  const what = timeout ? await Promise.race([sheet, new Promise(done => setTimeout(done, timeout, 'timeout'))]) : await sheet
  if (what === 'timeout') return failure('Timeout', 'The payment has timed out')
  if (!what) return customFlow ? { didCancel: true, paymentOption: picked ? optionOf(picked) : undefined } : cancelled('payment flow')
  picked = what
  return { paymentOption: customFlow ? optionOf(what) : undefined, didCancel: false }
}

const confirm = key => async (secret, params, options) => {
  const typed = params?.paymentMethodData, type = params?.paymentMethodType ?? 'Card'
  if (type === 'Card' && !chosen && !typed?.paymentMethodId && !typed?.token) return failure('Failed', 'Card details not complete')
  await new Promise(done => setTimeout(done, 900))
  return { [key]: intentOf(secret, methodOf(chosen ?? {}, typed?.billingDetails, type), options?.status) }
}
const platformPay = async params => askApplePay(params?.applePay ?? params)
const contactOf = params => ((params?.applePay ?? params)?.requiredShippingAddressFields?.length ? { shippingContact: contact } : {})

provide({
  StripeSdk: silent({
    API_VERSIONS: { CORE: '2024-06-20', ISSUING: '2024-06-20' }, SYSTEM_INFO: { sdkVersion: '25.0.0', osVersion: '26.0', deviceType: 'iPhone18,1', appName, appVersion: '1.0', isNewArchitecture: true, reactNativeVersion: '' },
    addListener() {}, removeListeners() {}, handleURLCallback: async () => false,
    async initPaymentSheet(params) { asked = params; picked = params.customFlow && params.applePay ? 'ApplePay' : null; return { paymentOption: picked ? optionOf(picked) : undefined } },
    presentPaymentSheet, confirmPaymentSheetPayment: async () => (picked ? payWith(picked) : failure('Failed', 'No payment option has been chosen.')),
    intentCreationCallback: async result => { answerIntent?.(result); return null }, confirmationTokenCreationCallback: async result => { answerIntent?.(result); return null }, resetPaymentSheetCustomer: async () => { picked = null; return null },
    async createPaymentMethod(params) {
      const isCard = (params.paymentMethodType ?? 'Card') === 'Card'
      return isCard && !chosen && !params.paymentMethodData?.token ? failure('Failed', 'Card details not complete') : { paymentMethod: methodOf(chosen ?? {}, params.paymentMethodData?.billingDetails, params.paymentMethodType) }
    },
    createToken: async ({ type = 'Card', name = null } = {}) => (type === 'Card' && !chosen ? failure('Failed', 'Card details not complete') : { token: { id: newId('tok'), created: String(Date.now()), type, livemode: false, bankAccount: null, card: type === 'Card' ? { ...methodOf(chosen).Card, id: newId('card'), name, currency: null, address: { postalCode: chosen.postalCode, country: 'US' } } : null } }),
    createTokenForCVCUpdate: async () => ({ tokenId: newId('cvctok') }), createRadarSession: async () => ({ id: newId('rse') }),
    confirmPayment: confirm('paymentIntent'), confirmSetupIntent: confirm('setupIntent'),
    handleNextAction: async secret => ({ paymentIntent: secrets[secret] ?? intentOf(secret) }), handleNextActionForSetup: async secret => ({ setupIntent: secrets[secret] ?? intentOf(secret) }),
    retrievePaymentIntent: async secret => ({ paymentIntent: secrets[secret] ?? intentOf(secret, null, 'RequiresPaymentMethod') }), retrieveSetupIntent: async secret => ({ setupIntent: secrets[secret] ?? intentOf(secret, null, 'RequiresPaymentMethod') }),
    verifyMicrodeposits: async (isPayment, secret) => ({ [isPayment ? 'paymentIntent' : 'setupIntent']: intentOf(secret) }), collectBankAccount: async () => cancelled('bank account'), collectBankAccountToken: async () => cancelled('bank account'), collectFinancialConnectionsAccounts: async () => cancelled('bank account'),
    isPlatformPaySupported: async () => true, dismissPlatformPay: async () => false, openApplePaySetup: async () => ({}), canAddCardToWallet: async () => ({ canAddCard: false, details: { status: 'UNSUPPORTED_DEVICE' } }), isCardInWallet: async () => ({ isInWallet: false }),
    createPlatformPayPaymentMethod: async (params, wantsToken) => (!await platformPay(params) ? cancelled('payment') : { ...wantsToken ? { token: { id: newId('tok'), created: String(Date.now()), type: 'Card', livemode: false, card: methodOf().Card } } : { paymentMethod: methodOf({}, { name: 'Kate Bell' }) }, ...contactOf(params) }),
    confirmPlatformPay: async (secret, params, isPayment) => (!await platformPay(params) ? cancelled('payment') : { [isPayment ? 'paymentIntent' : 'setupIntent']: intentOf(secret, methodOf()), ...contactOf(params) }),
    initCustomerSheet: async params => { asked = params; return {} }, retrieveCustomerSheetPaymentOptionSelection: async () => (picked ? { paymentOption: optionOf(picked), paymentMethod: methodOf(picked) } : {}),
    async presentCustomerSheet() {
      const card = await askCard(async () => ({}), { label: 'Save', title: 'Save a new payment method' })
      if (card) picked = card
      return card ? { paymentOption: optionOf(card), paymentMethod: methodOf(card) } : { ...cancelled('customer sheet'), ...picked && { paymentOption: optionOf(picked), paymentMethod: methodOf(picked) } }
    },
    createEmbeddedPaymentElement: async (intentConfiguration, configuration) => { asked = { ...configuration, intentConfiguration }; picked = null; return null }, updateEmbeddedPaymentElement: async intentConfiguration => { asked = { ...asked, intentConfiguration }; return null },
    async confirmEmbeddedPaymentElement() {
      if (!picked) return { status: 'failed', error: 'No payment option has been chosen.' }
      const { error } = await payWith(picked)
      return error ? { status: error.code === 'Canceled' ? 'canceled' : 'failed', error: error.message } : { status: 'completed' }
    },
    clearEmbeddedPaymentOption: async () => { picked = null; emit('embeddedPaymentElementDidUpdatePaymentOption', { paymentOption: null }); return null },
    pollAndClearPendingStripeConnectUrls: async () => [], downloadAndShareFile: async () => ({ success: false, error: 'Nothing in this demo reaches Stripe.' }),
  }),
})

const words = ['', 'Buy with', 'Set up', 'Pay with', 'Donate with', 'Check out with', 'Book with', 'Subscribe with', 'Reload with', 'Add money with', 'Top up with', 'Order with', 'Rent with', 'Support with', 'Contribute with', 'Tip with', 'Continue with']
/** Where an address is asked for. */
function Address({ leave, defaultValues = {}, additionalFields = {}, sheetTitle = 'Shipping address', primaryButtonTitle = 'Save address' }) {
  const [value, set] = useState({ name: 'Kate Bell', line1: '165 Davis Street', line2: '', city: 'Hillsborough', state: 'CA', postalCode: '94010', phone: '(555) 564-8583', ...defaultValues.address, ...defaultValues.name && { name: defaultValues.name }, ...defaultValues.phone && { phone: defaultValues.phone } }), [isChecked, check] = useState(!!defaultValues.isCheckboxSelected)
  const row = (key, holder) => <div key={key} className="row"><input value={value[key] ?? ''} placeholder={holder} aria-label={holder} onChange={event => set({ ...value, [key]: event.target.value })} style={{ flex: 1, minWidth: 0 }} /></div>
  const { name, phone, line1, line2, city, state, postalCode } = value, isWhole = name && line1 && city && postalCode && (additionalFields.phoneNumber !== 'required' || phone)
  return (
    <>
      <div className="bar"><button onClick={() => leave(null)} aria-label="Cancel"><Glyph name="close" /></button><b>{sheetTitle}</b><span /></div>
      <div className="body" style={{ paddingBottom: bottom }}>
        <div className="group">{row('name', 'Full name')}{['optional', 'required'].includes(additionalFields.phoneNumber) && row('phone', 'Phone number')}</div>
        <div className="group"><div className="row">United States</div>{row('line1', 'Address line 1')}{row('line2', 'Address line 2')}{row('city', 'City')}{row('state', 'State')}{row('postalCode', 'ZIP')}</div>
        {additionalFields.checkboxLabel && <label style={{ display: 'flex', gap: 10, padding: '0 32px 16px' }}><input type="checkbox" checked={isChecked} onChange={event => check(event.target.checked)} />{additionalFields.checkboxLabel}</label>}
        <div style={{ padding: '0 16px' }}><button className="main" disabled={!isWhole} style={{ opacity: isWhole ? 1 : 0.5 }} onClick={() => leave({ name, phone, isCheckboxSelected: isChecked, address: { country: 'US', line1, line2, city, state, postalCode } })}>{primaryButtonTitle}</button></div>
      </div>
    </>
  )
}

provideViews({
  CardField: cardView(false), CardForm: cardView(true),
  StripeContainer: ({ style, children }) => <div style={{ display: 'flex', flexDirection: 'column', ...StyleSheet.flatten(style) }} onPointerDown={event => { if (!event.target.closest('input, button, [role=button]')) document.activeElement?.blur?.() }}>{children}</div>,
  ApplePayButton({ type = 0, buttonStyle = 3, buttonBorderRadius = 4, borderRadius = buttonBorderRadius, style }) {
    const isWhite = buttonStyle === 0 || buttonStyle === 1 || (buttonStyle === 3 && scheme() === 'dark')
    return <div role="img" aria-label={`${words[type] ?? ''} Apple Pay`.trim()} style={{ ...StyleSheet.flatten(style), minHeight: 30, boxSizing: 'border-box', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 5, whiteSpace: 'nowrap', borderRadius, background: isWhite ? '#fff' : '#000', color: isWhite ? '#000' : '#fff', border: buttonStyle === 1 ? '1px solid #000' : 0, font: '19px -apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif', letterSpacing: -0.4 }}>{words[type]}<PayMark size={20} /></div>
  },
  AddressSheetView({ visible, onSubmitAction, onErrorAction, ...more }) {
    useEffect(() => {
      if (visible) show(close => <Sheet close={close} grouped otherwise={null}>{leave => <Address leave={leave} {...more} />}</Sheet>).then(result => (result ? onSubmitAction?.({ nativeEvent: { result, ...result } }) : onErrorAction?.({ nativeEvent: cancelled('flow') })))
    }, [visible])
    return null
  },
  EmbeddedPaymentElementView: forwardRef(function Embedded({ style, configuration = {} }, ref) {
    const box = useRef(null), [name, set] = useState(null), { applePay } = configuration, { primary } = look(configuration)
    useImperativeHandle(ref, () => box.current)
    useEffect(() => {
      emit('embeddedPaymentElementDidUpdateHeight', { height: applePay ? 104 : 52 })
      const gone = DeviceEventEmitter.addListener('embeddedPaymentElementDidUpdatePaymentOption', ({ paymentOption }) => { if (!paymentOption) set(null) })
      return () => gone.remove()
    }, [])
    const choose = async kind => {
      const what = kind === 'ApplePay' ? kind : await askCard(async () => ({}), { label: 'Continue', title: 'Add card' })
      if (!what) return
      picked = what
      set(kind)
      emit('embeddedPaymentElementDidUpdatePaymentOption', { paymentOption: optionOf(what) })
      if (configuration.rowSelectionBehavior) emit('embeddedPaymentElementRowSelectionImmediateAction')
    }
    const row = (kind, title, mark) => (
      <button onClick={() => choose(kind)} role="radio" aria-checked={name === kind} style={{ display: 'flex', alignItems: 'center', gap: 12, width: '100%', height: 52, padding: 0, border: 0, background: 'none', color: 'inherit', font: '500 16px -apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif', cursor: 'pointer' }}>
        <span style={{ width: 18, height: 18, boxSizing: 'border-box', borderRadius: 9, border: name === kind ? `6px solid ${primary}` : '1.5px solid #c7c7cc' }} />{mark}{title}{kind === 'Card' && name === kind && <span style={{ opacity: 0.6, fontWeight: 400 }}>•••• {picked?.last4}</span>}
      </button>
    )
    return <div ref={box} role="radiogroup" style={{ ...StyleSheet.flatten(style), overflow: 'hidden', color: scheme() === 'dark' ? '#fff' : '#000' }}>{row('Card', 'Card', <Mark brand="Unknown" size={28} />)}{applePay && row('ApplePay', 'Apple Pay', <PayMark size={14} />)}</div>
  }),
})

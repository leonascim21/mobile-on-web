// RevenueCat's own screens. How a paywall looks is set up on its website, so this is a plain one with the same buttons.
import { forwardRef, useEffect, useRef, useState } from 'react'
import { DeviceEventEmitter, Linking } from 'react-native'
import { Icon, name as appName } from '../native/system/app'
import { bottom, dress, Glyph, Sheet, show, top } from '../native/system/ui'
import { scheme } from '../phone'
import { provide, provideViews } from '../react-native/NativeModules'
import { customerInfo, offering, purchase, tellInfo } from './react-native-purchases'
import { manage, owned } from './store'

const waiting = new Map()
let count = 0
/** Asks the app something, which answers by the number of the question. */
const ask = tell => new Promise(answer => { const requestId = `${++count}`; waiting.set(requestId, answer); tell(requestId) })
const answer = async (id, ...value) => { waiting.get(id)?.(value.length > 1 ? value : value[0]); waiting.delete(id); return null }

/** `tell` sends one of RevenueCat's events, and `leave` closes the paywall with what came of it. */
function Paywall({ options = {}, tell, leave, canClose, asks, compact }) {
  const offer = options.offering?.availablePackages ? options.offering : offering(options.offering?.identifier), [chosen, set] = useState(offer.availablePackages[0]), [isBusy, work] = useState(false)
  const own = async (event, more) => {
    const [result, text] = await ask(requestId => tell(event, { requestId, ...more }))
    return result === 'SUCCESS' ? customerInfo() : Promise.reject(Object.assign(new Error(text ?? ''), { code: result === 'CANCELLATION' ? '1' : '0' }))
  }
  const act = async run => { if (isBusy) return; work(true); try { await run() } finally { work(false) } }
  const buy = () => act(async () => {
    if (asks && !await ask(requestId => tell('onPurchasePackageInitiated', { packageBeingPurchased: chosen, requestId }))) return
    tell('onPurchaseStarted', { packageBeingPurchased: chosen })
    try {
      const done = options.hasPurchaseLogic ? { customerInfo: await own('onPerformPurchase', { packageBeingPurchased: chosen }), transaction: null } : await purchase(chosen.product.identifier)
      tell('onPurchaseCompleted', { customerInfo: done.customerInfo, storeTransaction: done.transaction })
      leave('PURCHASED')
    } catch (error) {
      if (error.code === '1') tell('onPurchaseCancelled', {})
      else tell('onPurchaseError', { error: { code: error.code, message: error.message, readableErrorCode: 'UnknownError', underlyingErrorMessage: '', userInfo: { readableErrorCode: 'UnknownError' } } })
    }
  })
  const restore = () => act(async () => {
    tell('onRestoreStarted', {})
    const info = options.hasPurchaseLogic ? await own('onPerformRestore').catch(() => null) : tellInfo()
    if (info) tell('onRestoreCompleted', { customerInfo: info })
    if (owned().length) leave('RESTORED')
  })
  const line = { background: 'none', border: 0, padding: 4, font: 'inherit', color: 'inherit', cursor: 'pointer' }
  return (
    <div style={{ font: '17px/22px -apple-system, BlinkMacSystemFont, "Demo Sans", system-ui, sans-serif', letterSpacing: -0.43, height: compact ? undefined : '100%', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', position: 'relative', background: '#fff', color: '#000', padding: `${compact ? '20px' : `calc(${top} + 20px)`} 20px calc(${bottom} + 10px)`, ...compact && { borderRadius: '20px 20px 0 0' } }}>
      {!compact && (
        <div style={{ flex: 1, minHeight: 0, overflow: 'auto', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', gap: 12 }}>
          <Icon size={100} />
          <b style={{ fontSize: 30, lineHeight: '36px', fontWeight: 700, letterSpacing: 0.3, marginTop: 12 }}>{appName} Pro</b>
          <span style={{ color: '#6b6b70' }}>Unlock everything in {appName}.</span>
        </div>
      )}
      <div role="radiogroup" style={{ display: 'grid', gap: 10 }}>
        {offer.availablePackages.map(one => {
          const isChosen = one.identifier === chosen.identifier, { title, priceString, pricePerMonthString, subscriptionPeriod } = one.product
          return (
            <button key={one.identifier} role="radio" aria-checked={isChosen} onClick={() => set(one)} style={{ ...line, display: 'flex', alignItems: 'center', gap: 12, textAlign: 'left', padding: '12px 14px', borderRadius: 16, boxShadow: `inset 0 0 0 ${isChosen ? 2 : 1}px ${isChosen ? '#007aff' : '#d1d1d6'}` }}>
              <span style={{ width: 22, height: 22, flex: 'none', borderRadius: 11, display: 'grid', placeItems: 'center', color: '#fff', background: isChosen ? '#007aff' : 'none', boxShadow: isChosen ? 'none' : 'inset 0 0 0 1.5px #c7c7cc' }}>{isChosen && <Glyph name="check" size={14} weight={3} />}</span>
              <span style={{ flex: 1, minWidth: 0 }}><b style={{ fontWeight: 600 }}>{{ ANNUAL: 'Yearly', MONTHLY: 'Monthly', WEEKLY: 'Weekly', LIFETIME: 'Lifetime' }[one.packageType] ?? title}</b><br /><span style={{ fontSize: 15, color: '#6b6b70' }}>{priceString}{subscriptionPeriod === 'P1Y' && ` (${pricePerMonthString}/mo)`}</span></span>
            </button>
          )
        })}
      </div>
      <button onClick={buy} style={{ ...line, height: 50, margin: '16px 0 8px', borderRadius: 25, background: '#007aff', color: '#fff', fontWeight: 600, opacity: isBusy ? 0.6 : 1 }}>Continue</button>
      <div style={{ display: 'flex', justifyContent: 'center', gap: 12, fontSize: 12, lineHeight: '16px', letterSpacing: 0, color: '#6b6b70' }}><button style={line} onClick={restore}>Restore purchases</button><button style={line} onClick={() => Linking.openURL('https://www.apple.com/legal/internet-services/itunes/dev/stdeula/')}>Terms</button></div>
      {canClose && !compact && <button aria-label="Close" onClick={() => leave('CANCELLED')} style={{ ...line, position: 'absolute', top: `calc(${top} + 8px)`, right: 16, width: 30, height: 30, borderRadius: 15, background: '#e9e9eb', color: '#6b6b70', display: 'grid', placeItems: 'center' }}><Glyph name="close" size={16} weight={2.6} /></button>}
    </div>
  )
}

const present = (id, ...more) => {
  // Older versions tell less, so this is the first of them that is one of the two.
  const canClose = more.find(one => typeof one === 'boolean'), [,,,, presentationId, asks] = more
  return show(close => (
    <Sheet close={close} otherwise="CANCELLED" style={{ '--safe-top': '0px' }}>{leave => (
      <div className="body"><Paywall options={{ offering: id ? { identifier: id } : undefined }} canClose={canClose} asks={asks} leave={leave} tell={(name, event) => DeviceEventEmitter.emit(`Paywalls-${name}`, { ...event, presentationId })} /></div>
    )}</Sheet>
  ))
}

/** What someone who pays can do about it. */
function Center({ leave, tell, canClose }) {
  const [mine, set] = useState(owned), refresh = () => set(owned())
  const row = (title, run) => <button className="row" onClick={run} style={{ color: 'var(--blue)' }}>{title}</button>
  return (
    <div className="body" style={{ paddingTop: 20, height: '100%', background: 'var(--grouped)' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 16px 20px' }}><b style={{ fontSize: 28, lineHeight: '34px', fontWeight: 700 }}>{mine.length ? 'How can we help?' : 'No subscriptions found'}</b>{canClose && <button className="round" aria-label="Close" onClick={() => leave()}><Glyph name="close" /></button>}</div>
      {mine.map(one => <div key={one.id} className="group"><div className="row"><Icon size={44} /><div><b style={{ fontWeight: 600 }}>{one.product.title}</b><div className="second small">{one.product.priceString}{one.ends && ` · ${one.cancelled ? 'Expires' : 'Renews'} ${new Date(one.ends).toLocaleDateString('en-US', { dateStyle: 'long' })}`}</div></div></div></div>)}
      <div className="group">
        {row('Missing purchase?', () => { tell('onManagementOptionSelected', { option: 'missing_purchase', url: null }); tell('onRestoreStarted', {}); tell('onRestoreCompleted', { customerInfo: tellInfo() }); refresh() })}
        {mine.some(one => one.ends) && row('Manage subscription', async () => { tell('onManagementOptionSelected', { option: 'cancel', url: null }); tell('onShowingManageSubscriptions', {}); await manage(); tellInfo(); refresh() })}
      </div>
    </div>
  )
}

provide({
  RNPaywalls: {
    presentPaywall: present,
    presentPaywallIfNeeded: async (entitlement, ...more) => (customerInfo().entitlements.active[entitlement] ? 'NOT_PRESENTED' : present(...more)),
    resolvePurchaseLogicResult: answer, resumePurchasePackageInitiated: answer, addListener() {}, removeListeners() {},
  },
  RNCustomerCenter: {
    presentCustomerCenter: async () => { await show(close => <Sheet close={close} grouped>{leave => <Center leave={leave} canClose tell={(name, event) => DeviceEventEmitter.emit(name, event)} />}</Sheet>); return null },
    addListener() {}, removeListeners() {},
  },
})

/** The events of a view are its properties. */
const teller = props => (name, event) => props[name]?.({ nativeEvent: event })
const place = ({ style }) => Object.assign({ display: 'flex', flexDirection: 'column', position: 'relative' }, ...[style].flat(Infinity).filter(Boolean))
provideViews({
  PaywallView: forwardRef((props, ref) => <div ref={ref} style={{ ...place(props), minHeight: 0 }}><div style={{ flex: 1, minHeight: 0 }}><Paywall options={props.options ?? {}} tell={teller(props)} asks={!!props.onPurchasePackageInitiated} canClose={props.options?.displayCloseButton} leave={() => props.onDismiss?.({ nativeEvent: {} })} /></div></div>),
  RCPaywallFooterView: function Footer(props) {
    const box = useRef(null)
    useEffect(() => {
      const observer = new ResizeObserver(() => props.onMeasure?.({ nativeEvent: { measurements: { height: box.current.offsetHeight } } }))
      observer.observe(box.current)
      return () => observer.disconnect()
    }, [])
    return <div style={place(props)}><div ref={box}><Paywall compact options={props.options ?? {}} tell={teller(props)} leave={() => props.onDismiss?.({ nativeEvent: {} })} /></div></div>
  },
  CustomerCenterView: props => <div className={dress()} data-scheme={scheme()} style={{ inset: 'auto', zIndex: 'auto', ...place(props), minHeight: 0 }}><Center leave={() => props.onDismiss?.()} canClose={props.shouldShowCloseButton} tell={teller(props)} /></div>,
})

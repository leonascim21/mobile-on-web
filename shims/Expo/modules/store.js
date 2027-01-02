// The App Store of a demo: its products are made up from their ids, and buying one costs nothing. What was bought stays so on the next visit.
import { useState } from 'react'
import { kept } from '../native/base'
import { Icon, name as appName } from '../native/system/app'
import { recognise } from '../native/system/face'
import { Bar, bottom, Glyph, Sheet, show } from '../native/system/ui'
import { endOf, perTime, productOf } from './products'

const account = 'kate.bell@example.com'
const known = {}
/** What an app once asked for as a subscription is one from then on. */
export const product = (id, isSubscription) => (isSubscription === undefined && known[id]) || (known[id] = productOf(String(id), { isSubscription, app: appName }))
export const purchases = () => kept.get('store', []).map(one => {
  // What nobody cancelled goes on.
  const next = { ...one }
  while (next.ends && !next.cancelled && next.ends < Date.now()) Object.assign(next, { at: next.ends, ends: endOf(next.ends, next.product.period) })
  return next
})
/** What the visitor has: everything that isn't used up or over. */
export const owned = () => purchases().filter(one => one.product.kind !== 'consumable' && !(one.ends < Date.now()))
const save = all => kept.set('store', all)

function Confirm({ leave, product: { title, kind, period, priceString, ...more } }) {
  const [isDone, set] = useDone(leave), isSubscription = kind === 'subscription'
  const line = (name, value) => <div className="row" style={{ justifyContent: 'space-between', gap: 20 }}><span className="second">{name}</span><span style={{ textAlign: 'right' }}>{value}</span></div>
  if (isDone) return (
    <div role="status" aria-label="Done" style={{ height: 300, display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 12, color: 'var(--blue)' }}>
      <span style={{ width: 64, height: 64, borderRadius: 32, border: '3px solid', display: 'grid', placeItems: 'center' }}><Glyph name="check" size={34} weight={2.4} /></span>Done
    </div>
  )
  return (
    <>
      <Bar title="App Store" onCancel={() => leave(false)} />
      <div className="body" style={{ padding: `4px 20px calc(${bottom} + 16px)` }}>
        <div style={{ display: 'flex', gap: 14, alignItems: 'center', marginBottom: 18 }}>
          <Icon size={60} />
          <div style={{ minWidth: 0 }}><b style={{ fontWeight: 600 }}>{title}</b><div className="second small">{appName}</div><div className="second small">{isSubscription ? 'Subscription' : 'In-App Purchase'}</div></div>
        </div>
        <div className="group" style={{ margin: '0 0 14px', background: 'var(--fill)' }}>
          {line(isSubscription ? 'Starting today' : 'Price', perTime({ period, priceString, ...more }))}
          {line('Account', account)}
        </div>
        <p className="second small" style={{ margin: '0 4px 18px' }}>{isSubscription && 'Cancel at any time in Settings at least a day before it renews. '}This is a demo, and nothing is charged.</p>
        <button className="main" onClick={async () => { await recognise(); set() }}>{isSubscription ? 'Subscribe' : 'Purchase'}</button>
      </div>
    </>
  )
}
function useDone(leave) {
  const [isDone, set] = useState(false)
  return [isDone, () => { set(true); setTimeout(() => leave(true), 1100) }]
}

let asking
/** What the purchase is, or nothing if the visitor closed the sheet. One at a time, as on a phone. */
export async function buy(wanted) {
  if (asking) return null
  asking = show(close => <Sheet close={close} kind="low" otherwise={false}>{leave => <Confirm leave={leave} product={wanted} />}</Sheet>)
  const isBought = await asking
  asking = undefined
  if (!isBought) return null
  const at = Date.now(), purchase = { id: String(2e15 + at), product: wanted, at, first: at, ends: wanted.period ? endOf(at, wanted.period) : null }
  // Another subscription takes the place of the one before, and something that lasts is only bought once.
  save([...purchases().filter(one => !(wanted.period ? one.product.period : wanted.kind === 'nonConsumable' && one.product.id === wanted.id)), purchase])
  return purchase
}

/** The page of iOS where subscriptions are cancelled. */
export const manage = () => show(close => (
  <Sheet close={close} grouped>{leave => <Subscriptions leave={leave} />}</Sheet>
))
function Subscriptions({ leave }) {
  const [all, set] = useState(() => owned().filter(one => one.ends)), date = at => new Date(at).toLocaleDateString('en-US', { day: 'numeric', month: 'long', year: 'numeric' })
  const change = (id, cancelled) => { save(purchases().map(one => (one.id === id ? { ...one, cancelled } : one))); set(owned().filter(one => one.ends)) }
  return (
    <>
      <Bar title="Subscriptions" done="Done" onDone={() => leave()} />
      <div className="body" style={{ paddingBottom: bottom }}>
        {all.map(one => (
          <div key={one.id} className="group" style={{ marginTop: 8 }}>
            <div className="row"><Icon size={48} /><div><b style={{ fontWeight: 600 }}>{appName}</b><div className="small">{one.product.title}</div><div className="second small">{one.cancelled ? 'Expires' : 'Renews'} {date(one.ends)}</div></div></div>
            <div className="row" style={{ justifyContent: 'space-between' }}><span>{one.product.title}</span><span className="second">{perTime(one.product)}</span></div>
            <button className="row" onClick={() => change(one.id, !one.cancelled)} style={{ color: one.cancelled ? 'var(--blue)' : 'var(--red)', justifyContent: 'center' }}>{one.cancelled ? 'Renew Subscription' : 'Cancel Subscription'}</button>
          </div>
        ))}
        {!all.length && <p className="second" style={{ textAlign: 'center', padding: '120px 40px' }}>You have no active subscriptions.</p>}
      </div>
    </>
  )
}

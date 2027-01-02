// The notifications of the app: what is to come, what was there, and the banner that shows one.
import { useEffect, useRef, useState } from 'react'
import { glass } from '../../made-for'
import { CodedError, kept, native } from '../base'
import { lend } from './disk'
import { isRegistered, run } from './tasks'
import { Icon, name as appName } from './app'
import { show, top, useSlide } from './ui'
import { next, parts, repeats } from './when'

// Other packages show notifications too, in an app that may not have Expo's.
let version = '999.0.0'
try { version = require('expo-notifications/package.json').version } catch { /* It isn't there. */ }

export const emitter = native('ExpoNotificationsEmitter', {
  getLastNotificationResponse: () => last, getLastNotificationResponseAsync: async () => last,
  clearLastNotificationResponse() { last = null }, clearLastNotificationResponseAsync: async () => { last = null },
})
export const handler = native('ExpoNotificationsHandlerModule', { async handleNotificationAsync(id, behaviour) { asked.get(id)?.(behaviour) } })

let last = null
/** What the app is asked about right now: whether a notification shows while it is open. */
const asked = new Map()
/** By name: `{ content, trigger, since }`, in the phone's storage too. */
const planned = new Map(kept.get('notifications', [])), timers = new Map()
const save = () => kept.set('notifications', [...planned])
export const presented = []
export const categories = new Map()
export const background = new Set()
/** How other packages show their own while the app is open: each gives `{ shouldShowBanner, … }`, or nothing for one that isn't its own. */
export const deciders = new Set()

// Seconds at first, and milliseconds since 58.1.11.
const [major, minor, patch] = version.split(/\D/).map(Number), older = major < 58 || (major === 58 && minor * 100 + patch < 111)
const sound = one => (one === null || one === undefined || one === false ? null : one === true || one === 'default' ? 'default' : one === 'defaultCritical' ? one : 'custom')
function written({ title = null, subtitle = null, body = null, data = {}, badge = null, sound: noise = 'default', attachments = [], categoryIdentifier = null, threadIdentifier = null, launchImageName = null, interruptionLevel = 'active', image }) {
  return { title, subtitle, body, data: data ?? {}, badge, sound: sound(noise), attachments: attachments ?? [], categoryIdentifier, threadIdentifier, targetContentIdentifier: null, launchImageName, interruptionLevel, ...image && { image } }
}
function triggerOf(trigger) {
  if (!trigger || trigger.type === 'channel') return null
  if (trigger.type === 'push') return { class: 'UNPushNotificationTrigger', repeats: false, ...trigger }
  if (trigger.type === 'timeInterval') return { type: 'timeInterval', class: 'UNTimeIntervalNotificationTrigger', repeats: trigger.repeats, seconds: trigger.seconds }
  const date = new Date(trigger.timestamp), dateComponents = trigger.type === 'date' ? { year: date.getFullYear(), month: date.getMonth() + 1, day: date.getDate(), hour: date.getHours(), minute: date.getMinutes(), second: date.getSeconds() } : parts(trigger)
  return { type: 'calendar', class: 'UNCalendarNotificationTrigger', repeats: repeats(trigger), dateComponents: { calendar: null, timeZone: null, isLeapMonth: false, ...dateComponents } }
}
const request = (identifier, content, trigger) => ({ identifier, content: written(content), trigger: triggerOf(trigger) })

export async function present(identifier, content, trigger) {
  const notification = { request: request(identifier, content, trigger), date: older ? Date.now() / 1000 : Date.now() }
  emitter.emit('onDidReceiveNotification', notification)
  for (const task of background) if (isRegistered(task)) run(task, { notification, data: notification.request.content.data, aps: {} })
  let behaviour
  for (const decide of deciders) behaviour ??= await decide(notification)
  const isDecided = !!behaviour
  // An app that doesn't say gets to see it all the same: on a phone one would leave the app, and that isn't possible here.
  behaviour ??= { shouldShowBanner: true, shouldShowList: true }
  if (!isDecided && handler.listenerCount('onHandleNotification')) {
    behaviour = await new Promise(done => {
      asked.set(identifier, done)
      handler.emit('onHandleNotification', { id: identifier, notification })
      setTimeout(() => { if (asked.get(identifier) === done) { handler.emit('onHandleNotificationTimeout', { id: identifier, notification }); done({}) } }, 3000)
    })
    asked.delete(identifier)
  }
  const { shouldShowAlert, shouldShowBanner = shouldShowAlert, shouldShowList = shouldShowAlert, shouldSetBadge } = behaviour, { badge, title, subtitle, body } = notification.request.content
  if (shouldSetBadge && typeof badge === 'number') kept.set('badge', badge)
  if (shouldShowList || shouldShowBanner) { dismiss(identifier); presented.push(notification) }
  if (shouldShowBanner && (title || subtitle || body)) banner(notification)
}
export function dismiss(identifier) {
  const at = presented.findIndex(one => one.request.identifier === identifier)
  if (at >= 0) presented.splice(at, 1)
}
function respond(notification, actionIdentifier, userText) {
  dismiss(notification.request.identifier)
  last = { notification, actionIdentifier, ...userText !== undefined && { userText } }
  emitter.emit('onDidReceiveNotificationResponse', last)
}

// A browser's timer can't wait for longer than 24 days.
const longest = 2 ** 31 - 1
function arm(identifier) {
  clearTimeout(timers.get(identifier))
  const one = planned.get(identifier), due = one && next(one.trigger, one.since, Date.now())
  if (!due) { planned.delete(identifier); timers.delete(identifier); save(); return }
  const wait = due - Date.now()
  timers.set(identifier, setTimeout(() => {
    if (wait > longest) return arm(identifier)
    // A computer that slept wakes up long after it was due. It isn't told of each time that it missed.
    if (repeats(one.trigger)) one.since = Date.now() - due > 60000 ? Date.now() : due
    else planned.delete(identifier)
    save()
    present(identifier, one.content, one.trigger)
    if (planned.has(identifier)) arm(identifier)
  }, Math.min(Math.max(wait, 0), longest)))
}
// What was due while nobody had the demo open is over. What repeats goes on from now.
for (const [identifier, one] of planned) {
  if (repeats(one.trigger)) one.since = Math.max(one.since, Date.now())
  else if (next(one.trigger, one.since) < Date.now()) { planned.delete(identifier); continue }
  arm(identifier)
}
save()

export function schedule(identifier, content, trigger) {
  if (trigger?.type === 'timeInterval' && trigger.repeats && trigger.seconds < 60) throw new CodedError('ERR_NOTIFICATIONS_FAILED_TO_SCHEDULE', 'Failed to schedule notification, time interval must be at least 60 if repeating')
  if (!trigger || trigger.type === 'channel') { present(identifier, content, trigger); return identifier }
  planned.set(identifier, { content, trigger, since: Date.now() })
  save()
  arm(identifier)
  return identifier
}
export const allPlanned = () => [...planned].map(([identifier, { content, trigger }]) => request(identifier, content, trigger))
/** When one comes next, or the next time. */
export const dueOf = identifier => { const one = planned.get(identifier); return one ? next(one.trigger, one.since, Date.now()) : null }
export function cancel(identifier) { clearTimeout(timers.get(identifier)); timers.delete(identifier); planned.delete(identifier); save() }
export const cancelAll = () => { for (const identifier of [...planned.keys()]) cancel(identifier) }

const look = glass ? { borderRadius: 26, background: 'var(--glass)', backdropFilter: 'blur(24px) saturate(180%)' } : { borderRadius: 22, background: 'var(--glass)', backdropFilter: 'blur(40px) saturate(180%)' }
function Banner({ close, notification }) {
  const { title, subtitle, body, categoryIdentifier, attachments, image } = notification.request.content, { actions = [], options = {} } = categories.get(categoryIdentifier) ?? {}
  const [shown, leave] = useSlide(close), [isOpen, open] = useState(false), [writing, write] = useState(), [text, type] = useState(''), from = useRef(null), card = useRef(null), timer = useRef()
  const rest = time => { clearTimeout(timer.current); timer.current = setTimeout(leave, time) }, picture = image ?? attachments[0]?.url ?? attachments[0]?.uri
  useEffect(() => { rest(5500); return () => clearTimeout(timer.current) }, [])
  useEffect(() => { if (isOpen) clearTimeout(timer.current) }, [isOpen])
  const act = (action, reply) => { leave(); respond(notification, action, reply) }
  const expand = () => { if (actions.length) open(true) }
  const move = event => {
    if (!from.current) return
    const by = event.clientY - from.current.y
    if (Math.abs(by) < 4 && !from.current.moved) return
    from.current.moved = true
    clearTimeout(from.current.hold)
    card.current.style.transition = 'none'
    card.current.style.transform = `translateY(${by > 0 ? Math.sqrt(by) * 2.5 : by}px)`
  }
  const end = event => {
    const start = from.current
    from.current = null
    clearTimeout(start?.hold)
    card.current.style.transition = card.current.style.transform = ''
    if (!start || event.type === 'pointercancel') return
    const by = event.clientY - start.y
    if (!start.moved) { if (!start.held) act('expo.modules.notifications.actions.DEFAULT') } else if (by < -16) { leave(); if (options.customDismissAction) emitter.emit('onDidReceiveNotificationResponse', last = { notification, actionIdentifier: 'com.apple.UNNotificationDismissActionIdentifier' }) } else if (by > 24) expand()
  }
  const button = { width: '100%', minHeight: 50, padding: '0 20px', textAlign: 'center', borderTop: '.5px solid var(--line)' }
  return (
    <div style={{ position: 'absolute', left: 8, right: 8, top: `calc(${top} - 2px)`, maxWidth: 420, margin: '0 auto', transition: 'transform .42s cubic-bezier(.3, 1.15, .5, 1)', transform: shown ? 'none' : 'translateY(calc(-100% - 90px))' }}>
      <div ref={card} role="alert" aria-label={[appName, title, body].filter(Boolean).join(', ')} style={{ ...look, boxShadow: '0 8px 32px rgba(0,0,0,.18), inset 0 0 0 .5px rgba(255,255,255,.35)', cursor: 'pointer', touchAction: 'none', transition: 'transform .25s', pointerEvents: 'auto', overflow: 'hidden' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '12px 14px' }}
          onPointerDown={event => { event.currentTarget.setPointerCapture(event.pointerId); from.current = { y: event.clientY, hold: setTimeout(() => { if (from.current) from.current.held = true; expand() }, 450) } }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}>
          <Icon size={38} />
          <div style={{ flex: 1, minWidth: 0, fontSize: 15, lineHeight: '20px', letterSpacing: -0.2 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <b style={{ fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title ?? appName}</b>
              <span className="second" style={{ fontSize: 13, flex: 'none' }}>now</span>
            </div>
            {subtitle && <b style={{ fontWeight: 600, display: 'block' }}>{subtitle}</b>}
            {body && <span style={{ display: '-webkit-box', WebkitBoxOrient: 'vertical', WebkitLineClamp: isOpen ? 12 : 4, overflow: 'hidden', whiteSpace: 'pre-line' }}>{body}</span>}
          </div>
          {picture && <img src={/^file:/.test(picture) ? lend(picture) : picture} alt="" style={{ width: 38, height: 38, borderRadius: 6, objectFit: 'cover' }} />}
        </div>
        {isOpen && !writing && actions.map(({ identifier, buttonTitle, textInput, options: own }) => (
          <button key={identifier} onClick={() => (textInput ? write(identifier) : act(identifier))} style={{ ...button, color: own?.isDestructive ? 'var(--red)' : 'var(--label)' }}>{buttonTitle}</button>
        ))}
        {writing && (
          <form onSubmit={event => { event.preventDefault(); act(writing, text) }} style={{ display: 'flex', gap: 8, padding: 10, borderTop: '.5px solid var(--line)' }}>
            <input autoFocus aria-label="Reply" value={text} placeholder={actions.find(one => one.identifier === writing).textInput.placeholder} onChange={event => type(event.target.value)} style={{ flex: 1, minWidth: 0, height: 36, borderRadius: 18, padding: '0 14px', background: 'var(--fill)' }} />
            <button style={{ color: 'var(--blue)', fontWeight: 600, padding: '0 8px' }}>{actions.find(one => one.identifier === writing).textInput.submitButtonTitle}</button>
          </form>
        )}
      </div>
    </div>
  )
}
let line = Promise.resolve()
/** One after the other. */
const banner = notification => { line = line.then(() => show(close => <Banner close={close} notification={notification} />, { through: true })) }

import { kept, native, newId, numbers } from './base'
import { present } from './system/notifications'

let token = kept.get('pushToken')
if (!token) { const next = numbers(Date.now()); kept.set('pushToken', token = Array.from({ length: 64 }, () => Math.floor(next() * 16).toString(16)).join('')) }
const expoToken = `ExponentPushToken[${token.slice(0, 22)}]`

// Expo's own server gives an app the token for its pushes. Here the phone answers in its place, and what the app sends to itself arrives.
const ask = window.fetch, answer = data => new Response(JSON.stringify({ data }), { headers: { 'content-type': 'application/json' } })
window.fetch = Object.assign(async (input, options) => {
  const [, what] = /^https:\/\/exp\.host\/--\/api\/v2\/push\/(\w+)/.exec(input?.url ?? input) ?? []
  if (!what) return ask(input, options)
  if (what === 'getExpoPushToken') return answer({ expoPushToken: expoToken })
  const body = JSON.parse(options?.body ?? '{}'), messages = [body].flat()
  if (what === 'send') {
    for (const { to, title, subtitle, body: text, data, badge, sound, categoryId } of messages) if ([to].flat().includes(expoToken)) setTimeout(() => present(newId(), { title, subtitle, body: text, data, badge, sound, categoryIdentifier: categoryId }, { type: 'push', payload: { body: data, aps: { alert: { title, subtitle, body: text } } } }), 600)
    const tickets = messages.map(() => ({ status: 'ok', id: newId() }))
    return answer(Array.isArray(body) ? tickets : tickets[0])
  }
  return answer(what === 'getReceipts' ? Object.fromEntries((body.ids ?? []).map(id => [id, { status: 'ok' }])) : {})
}, ask)

export default native('ExpoPushTokenManager', { getDevicePushTokenAsync: async () => token, unregisterForNotificationsAsync: async () => {} })

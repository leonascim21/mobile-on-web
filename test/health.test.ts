import { expect, test, vi } from 'vitest'

let health: Record<string, (...told: unknown[]) => void>
vi.mock('../shims/Expo/react-native/NativeModules', () => ({ provide: (modules: { AppleHealthKit: typeof health }) => { health = modules.AppleHealthKit } }))
// @ts-expect-error It is plain JavaScript, which Metro loads.
await import('../shims/Expo/modules/react-native-health.js')

const ask = (name: string, options: object) => new Promise<{ startDate: string }[]>(done => health[name]!(options, (_: null, found: { startDate: string }[]) => done(found)))

test('has the newest of a very long time', async () => {
  const [newest] = await ask('getHeartRateSamples', { startDate: '2015-01-01T00:00:00.000Z', limit: 1 })
  expect(Date.now() - +new Date(newest!.startDate)).toBeLessThan(2 * 36e5)
})

test('has every day once, in the order that is asked for', async () => {
  const days = { startDate: '2026-03-01T12:00:00.000Z', endDate: '2026-04-09T12:00:00.000Z' }
  const newest = (await ask('getDailyStepCountSamples', days)).map(one => one.startDate), oldest = (await ask('getDailyStepCountSamples', { ...days, ascending: true })).map(one => one.startDate)
  expect(new Set(newest).size).toBe(40)
  expect(newest).toEqual([...newest].sort().reverse())
  expect(oldest).toEqual([...newest].reverse())
})

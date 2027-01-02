// Made-up days of someone who moves a little, always the same for the same day, and what the app itself saves.
import { provide } from '../react-native/NativeModules'

const day = 864e5
const some = seed => { const one = Math.sin(seed * 127.1) * 43758.5453; return one - Math.floor(one) }
const midnight = time => new Date(time).setHours(0, 0, 0, 0)
/** Everything between two dates, newest first unless it is asked for the other way around. Of a very long time only the newest. */
const range = ({ startDate, endDate, date, ascending, limit } = {}, each) => {
  const last = new Date(endDate ?? date ?? Date.now()).getTime(), first = startDate ? new Date(startDate).getTime() : midnight(last), all = []
  for (let at = midnight(last); at >= midnight(first) && all.length < 2000; at = midnight(at - 0.5 * day)) all.push(...each(at).filter(one => +new Date(one.endDate) >= first && +new Date(one.startDate) <= last).reverse())
  if (ascending) all.reverse()
  return limit ? all.slice(0, limit) : all
}
const sample = (value, from, length, more) => ({ id: `${from}-${value}`, value, startDate: new Date(from).toISOString(), endDate: new Date(from + length).toISOString(), sourceName: 'Health', sourceId: 'com.apple.Health', ...more })

const saved = {}
/** What adds up over a day: how much on average, and how round it is. */
const amounts = { Steps: [7400, 0], WalkingRunning: [5600, 1], Cycling: [0, 1], Swimming: [0, 1], Flights: [9, 0], Active: [430, 0], Basal: [1580, 0], Exercise: [34, 0], Stand: [620, 0], Water: [0, 2] }
const perDay = kind => options => range(options, at => {
  const [average, digits] = amounts[kind], share = at === midnight(Date.now()) ? (Date.now() - at) / day : 1
  return [sample(+(average * (0.6 + 0.8 * some(at / day)) * share).toFixed(digits), at, day - 1000)]
})
const sum = kind => options => { const all = perDay(kind)(options); return { ...all.at(-1), value: +all.reduce((one, { value }) => one + value, 0).toFixed(1), startDate: all.at(-1)?.startDate ?? new Date().toISOString(), endDate: all[0]?.endDate ?? new Date().toISOString() } }
const hourly = (low, high, digits = 0) => options => range(options, at => Array.from({ length: 24 }, (_, hour) => sample(+(low + (high - low) * some(at / day + hour / 24) * (hour > 7 && hour < 22 ? 1 : 0.2)).toFixed(digits), at + hour * 36e5, 0)).filter(one => +new Date(one.startDate) < Date.now()))
const sleep = options => range(options, at => [sample('ASLEEP', at - 36e5 * (0.5 + some(at / day)), 36e5 * (7 + some(at / day + 0.3)))])
const body = { Weight: 154, Height: 70, Bmi: 22.1, BodyFatPercentage: 18, LeanBodyMass: 126, WaistCircumference: 32 }
const latest = (name, value) => () => saved[name]?.at(-1) ?? { value, startDate: new Date(midnight(Date.now())).toISOString(), endDate: new Date(midnight(Date.now())).toISOString() }

const answers = {
  isAvailable: () => true, initHealthKit: () => ({}), getBiologicalSex: () => ({ value: 'unknown' }), getBloodType: () => ({ value: 'unknown' }), getDateOfBirth: () => ({ value: '1994-05-12T00:00:00.000Z', age: new Date().getFullYear() - 1994 }), getInfo: () => ({}),
  getAuthStatus: ({ permissions: { read = [], write = [] } = {} } = {}) => ({ permissions: { read: read.map(() => 2), write: write.map(() => 2) } }),
  getStepCount: sum('Steps'), getDailyStepCountSamples: perDay('Steps'), getDistanceWalkingRunning: sum('WalkingRunning'), getDailyDistanceWalkingRunningSamples: perDay('WalkingRunning'), getDistanceCycling: sum('Cycling'), getDailyDistanceCyclingSamples: perDay('Cycling'),
  getDistanceSwimming: sum('Swimming'), getDailyDistanceSwimmingSamples: perDay('Swimming'), getFlightsClimbed: sum('Flights'), getDailyFlightsClimbedSamples: perDay('Flights'), getActiveEnergyBurned: perDay('Active'), getBasalEnergyBurned: perDay('Basal'),
  getAppleExerciseTime: perDay('Exercise'), getAppleStandTime: perDay('Stand'), getHeartRateSamples: hourly(56, 118), getRestingHeartRate: () => sample(58, midnight(Date.now()), 0), getRestingHeartRateSamples: options => range(options, at => [sample(57 + Math.round(3 * some(at)), at, 0)]),
  getWalkingHeartRateAverage: options => range(options, at => [sample(94 + Math.round(6 * some(at)), at, 0)]), getHeartRateVariabilitySamples: hourly(0.03, 0.09, 3), getRespiratoryRateSamples: hourly(13, 17, 1), getOxygenSaturationSamples: hourly(0.96, 0.99, 2), getSleepSamples: sleep,
  getActivitySummary: options => range(options, at => [{ activeEnergyBurned: 430, activeEnergyBurnedGoal: 500, appleExerciseTime: 34, appleExerciseTimeGoal: 30, appleStandHours: 10, appleStandHoursGoal: 12, startDate: new Date(at).toISOString() }]),
  getAnchoredWorkouts: () => ({ anchor: '', data: [] }), getWorkoutRouteSamples: () => ({ anchor: '', data: { id: '', sourceName: '', sourceId: '', start: '', end: '', locations: [] } }), setObserver: () => null,
  getWater: () => ({ value: (saved.Water ?? []).reduce((one, { value }) => one + value, 0) }),
  ...Object.fromEntries(Object.entries(body).map(([name, value]) => [`getLatest${name}`, latest(name, value)])), getLatestPeakFlow: latest('PeakFlow', 500), getLatestBloodAlcoholContent: latest('BloodAlcoholContent', 0),
}
// What the app saves, it finds again.
for (const name of ['Weight', 'Height', 'WaistCircumference', 'PeakFlow', 'LeanBodyMass', 'Bmi', 'Steps', 'WalkingRunningDistance', 'Food', 'Water', 'HeartRateSample', 'BloodGlucoseSample', 'CarbohydratesSample', 'MindfulSession', 'Workout', 'BloodAlcoholContent', 'BodyFatPercentage', 'BodyTemperature', 'InsulinDeliverySample']) {
  answers[`save${name}`] = options => { const one = { ...sample(options.value, +new Date(options.startDate ?? options.date ?? Date.now()), 0), ...options }; (saved[name.replace(/Sample$/, '')] ??= []).push(one); return one.id }
}
for (const name of ['Weight', 'Height', 'WaistCircumference', 'PeakFlow', 'Bmi', 'BodyFatPercentage', 'LeanBodyMass', 'EnergyConsumed', 'Protein', 'Fiber', 'TotalFat', 'Water', 'Vo2Max', 'BodyTemperature', 'BloodPressure', 'HeartbeatSeries', 'BloodGlucose', 'Carbohydrates', 'BloodAlcoholContent', 'Electrocardiogram', 'InsulinDelivery']) {
  answers[`get${name}Samples`] ??= ({ ascending } = {}) => (ascending ? [...saved[name] ?? []] : [...saved[name] ?? []].reverse())
}
for (const name of ['getSamples', 'getEnvironmentalAudioExposure', 'getHeadphoneAudioExposure', 'getClinicalRecords']) answers[name] = () => []
answers.getMindfulSession = () => saved.MindfulSession ?? []
for (const name of ['BloodGlucose', 'Carbohydrates', 'InsulinDelivery']) answers[`delete${name}Sample`] = id => { saved[name] = (saved[name] ?? []).filter(one => one.id !== id); return id }

provide({
  AppleHealthKit: {
    addListener() {}, removeListeners() {},
    // The options can be left out.
    ...Object.fromEntries(Object.entries(answers).map(([name, answer]) => [name, (...told) => { const done = told.find(one => typeof one === 'function'), options = typeof told[0] === 'function' ? {} : told[0]; setTimeout(() => done?.(null, answer(options))) }])),
  },
})

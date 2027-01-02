// The native half of FFmpeg's package. No film is changed in a demo: each command ends at once, with the code that FFmpeg has for what didn't work.
// What a film is like can be asked, as the browser knows that.
import { DeviceEventEmitter } from 'react-native'
import { filmOf } from '../kit/canvas'
import { disk, pathOf } from '../native/system/disk'
import { provide, silent } from '../react-native/NativeModules'

const sessions = new Map(), states = { created: 0, running: 1, failed: 2, completed: 3 }, sleep = time => new Promise(done => setTimeout(done, time))
let number = 0, kept = 10, level = 32
const start = (type, parts) => {
  const session = { sessionId: ++number, type, createTime: Date.now(), command: parts.map(one => (/\s/.test(one) ? `'${one}'` : one)).join(' '), parts, state: states.created, logs: [] }
  sessions.set(number, session)
  while (sessions.size > kept) sessions.delete(sessions.keys().next().value)
  return { ...session }
}
const find = id => { const session = sessions.get(id); if (!session) throw Object.assign(new Error('Session not found.'), { code: 'SESSION_NOT_FOUND' }); return session }
const log = (session, message) => { const one = { sessionId: session.sessionId, level: 16, message }; session.logs.push(one); DeviceEventEmitter.emit('FFmpegKitLogCallbackEvent', one) }

/** What FFprobe says about a film or a sound, as far as a browser knows it. */
async function probe(path) {
  const uri = await filmOf(path), film = Object.assign(document.createElement('video'), { preload: 'metadata', muted: true, src: uri })
  await new Promise((done, fail) => { film.onloadedmetadata = done; film.onerror = () => fail(new Error(`${path}: Invalid data found when processing input`)) })
  const { duration, videoWidth: width, videoHeight: height } = film, size = disk.isFile(pathOf(path)) ? disk.read(pathOf(path)).length : undefined
  film.src = ''
  const time = { start_time: '0.000000', duration: duration.toFixed(6) }
  return {
    format: { filename: path, nb_streams: 1, format_name: 'mov,mp4,m4a,3gp,3g2,mj2', ...time, ...size && { size: String(size), bit_rate: String(Math.round(size * 8 / duration)) } },
    streams: [width ? { index: 0, codec_type: 'video', width, height, display_aspect_ratio: `${width}:${height}`, ...time } : { index: 0, codec_type: 'audio', ...time }],
  }
}
async function run(id) {
  const session = find(id)
  Object.assign(session, { state: states.running, startTime: Date.now() })
  await sleep(80)
  try {
    if (session.type !== 3) throw new Error('Films and sounds aren’t changed in a demo.')
    session.mediaInformation = await probe(session.parts[session.parts.indexOf('-i') + 1] ?? session.parts.at(-1))
    session.returnCode = 0
  } catch (error) { log(session, error.message); session.returnCode = 1 }
  Object.assign(session, { state: states.completed, endTime: Date.now() })
  DeviceEventEmitter.emit('FFmpegKitCompleteCallbackEvent', { sessionId: id })
}
const async = id => { run(id).catch(() => {}) }, all = type => async () => [...sessions.values()].filter(one => !type || one.type === type).map(one => ({ ...one })), last = list => list.at(-1) ?? null

provide({ FFmpegKitReactNativeModule: silent({
  ffmpegSession: async parts => start(1, parts), ffprobeSession: async parts => start(2, parts), mediaInformationSession: async parts => start(3, parts),
  ffmpegSessionExecute: run, ffprobeSessionExecute: run, mediaInformationSessionExecute: run, asyncFFmpegSessionExecute: async, asyncFFprobeSessionExecute: async, asyncMediaInformationSessionExecute: async,
  abstractSessionGetEndTime: async id => find(id).endTime, abstractSessionGetDuration: async id => { const { startTime = 0, endTime = startTime } = find(id); return endTime - startTime }, abstractSessionGetState: async id => find(id).state, abstractSessionGetReturnCode: async id => find(id).returnCode,
  abstractSessionGetAllLogs: async id => find(id).logs, abstractSessionGetLogs: async id => find(id).logs, abstractSessionGetAllLogsAsString: async id => find(id).logs.map(one => one.message).join('\n'), abstractSessionGetFailStackTrace: async () => null, abstractSessionThereAreAsynchronousMessagesInTransmit: async () => false,
  ffmpegSessionGetAllStatistics: async () => [], ffmpegSessionGetStatistics: async () => [], getMediaInformation: async id => find(id).mediaInformation ?? null, mediaInformationJsonParserFrom: async text => JSON.parse(text), mediaInformationJsonParserFromWithError: async text => JSON.parse(text),
  getSession: async id => ({ ...find(id) }), getSessions: all(), getFFmpegSessions: all(1), getFFprobeSessions: all(2), getMediaInformationSessions: all(3), getLastSession: async () => last(await all()()), getLastCompletedSession: async () => last((await all()()).filter(one => one.state === states.completed)), getSessionsByState: async state => (await all()()).filter(one => one.state === state),
  clearSessions: async () => sessions.clear(), getSessionHistorySize: async () => kept, setSessionHistorySize: async size => { kept = size }, messagesInTransmit: async () => 0,
  getLogLevel: async () => level, setLogLevel: async next => { level = next }, getFFmpegVersion: async () => '6.0', isLTSBuild: async () => false, getBuildDate: async () => '20230918', getPlatform: async () => 'ios', getArch: async () => 'arm64', getPackageName: async () => 'https', getExternalLibraries: async () => [],
}) })

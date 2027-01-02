import { native } from './base'
import { Camera, current, permissions } from './system/camera'

const numbered = (...names) => Object.fromEntries(names.map((name, index) => [name, index]))
const call = name => async (...values) => current?.[name](...values.filter(one => one && typeof one === 'object'))
export default native('ExpoCameraLegacy', {
  ...permissions, isAvailableAsync: async () => true, getAvailableCameraTypesAsync: async () => ['front', 'back'], getAvailableVideoCodecsAsync: async () => ['avc1', 'hvc1', 'jpeg', 'apcn', 'ap4h'],
  Type: { front: 1, back: 2 }, FlashMode: numbered('off', 'on', 'auto', 'torch'), AutoFocus: numbered('off', 'on'), WhiteBalance: numbered('auto', 'sunny', 'cloudy', 'shadow', 'incandescent', 'fluorescent'),
  VideoQuality: { '2160p': 0, '1080p': 1, '720p': 2, '4:3': 3, '480p': 3 }, VideoStabilization: numbered('off', 'standard', 'cinematic', 'auto'), VideoCodec: { H264: 'avc1', HEVC: 'hvc1', JPEG: 'jpeg', AppleProRes422: 'apcn', AppleProRes4444: 'ap4h' },
  takePicture: call('takePicture'), record: call('record'), stopRecording: call('stopRecording'), pausePreview: call('pausePreview'), resumePreview: call('resumePreview'), getSupportedRatios: async () => ['4:3', '16:9'], getAvailablePictureSizes: async () => current?.getAvailablePictureSizes(),
})
export const views = { default: Camera }

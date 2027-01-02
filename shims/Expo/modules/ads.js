// Google's ads, which are boxes that say so.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { DeviceEventEmitter, View } from 'react-native'
import Image from '../react-native/Image'
import { provide, provideViews, silent } from '../react-native/NativeModules'
import { Glyph, Sheet, show, top } from '../native/system/ui'

const noAd = { code: 'no-fill', message: 'This demo has no ad of this kind.' }
const later = (work, time = 300) => setTimeout(work, time)

/** What Google draws on its test ads, in a few words of ours. */
function TestAd({ width, height }) {
  const isLow = height < 120
  return (
    <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(135deg, #f8fafd, #e8eef8)', color: '#1f2937', display: 'flex', flexDirection: isLow ? 'row' : 'column', alignItems: 'center', justifyContent: 'center', gap: isLow ? 12 : 18, font: `600 ${isLow ? 13 : 17}px/1.3 -apple-system, "Demo Sans", system-ui, sans-serif`, textAlign: isLow ? 'left' : 'center', padding: '0 14px', boxSizing: 'border-box', overflow: 'hidden', cursor: 'pointer' }}>
      <svg width={isLow ? 30 : 72} height={isLow ? 30 : 72} viewBox="0 0 32 32" style={{ flex: 'none' }}><rect width="32" height="32" rx="8" fill="#4f7df3" /><path d="M8 21v-9l12-4v17z" fill="#fff" /><path d="M23 12.5a5 5 0 0 1 0 8M10 21l1.5 5h3L13 22" stroke="#fff" strokeWidth="2" fill="none" strokeLinecap="round" /></svg>
      <span>This is a {Math.round(width)}×{Math.round(height)} test ad.</span>
      <span style={{ position: 'absolute', top: height > 600 ? `calc(${top} + 18px)` : 0, left: '50%', transform: 'translateX(-50%)', background: 'rgba(0,0,0,.55)', color: '#fff', font: '500 10px/14px -apple-system, "Demo Sans", system-ui, sans-serif', padding: '0 6px', borderRadius: '0 0 4px 4px' }}>Test Ad</span>
    </div>
  )
}

const fixed = { BANNER: [320, 50], FULL_BANNER: [468, 60], LARGE_BANNER: [320, 100], LEADERBOARD: [728, 90], MEDIUM_RECTANGLE: [300, 250], WIDE_SKYSCRAPER: [160, 600] }
function measure([size = 'BANNER'] = [], wide = window.innerWidth, high) {
  const [, width, height] = /^(\d+)x(\d+)$/.exec(size) ?? []
  if (width) return [+width, +height]
  if (fixed[size]) return fixed[size]
  if (size === 'FLUID') return [wide, 250]
  if (/^INLINE/.test(size)) return [wide, Math.min(high || 250, 250)]
  return [wide, Math.round(Math.min(90, Math.max(50, wide * (/^LARGE/.test(size) ? 0.25 : 0.15))))]
}
function Banner({ sizeConfig, sizes = sizeConfig?.sizes, unitId, onNativeEvent, style, testID }) {
  const [width, height] = measure(typeof sizes === 'string' ? sizes.split(',') : sizes, sizeConfig?.width, sizeConfig?.maxHeight), [isThere, set] = useState(false), tell = useRef()
  tell.current = onNativeEvent
  const say = (type, more) => tell.current?.({ nativeEvent: { type, ...more } })
  useEffect(() => {
    if (!unitId) return
    const timer = later(() => { set(true); say('onAdLoaded', { width, height }); say('onAdImpression') })
    return () => clearTimeout(timer)
  }, [unitId, width, height])
  return <View testID={testID} style={[{ overflow: 'hidden' }, style]}>{isThere && <div onClick={() => say('onAdClicked')} style={{ position: 'absolute', inset: 0 }}><TestAd {...{ width, height }} /></div>}</View>
}

function Full({ leave, seconds, onClick, onReward }) {
  const [left, set] = useState(seconds)
  useEffect(() => {
    if (!left) { if (seconds) onReward(); return }
    const timer = setTimeout(() => set(left - 1), 1000)
    return () => clearTimeout(timer)
  }, [left])
  const pill = { position: 'absolute', zIndex: 1, top: `calc(${top} + 10px)`, height: 34, borderRadius: 17, background: 'rgba(0,0,0,.55)', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }
  return (
    <div style={{ flex: 1, position: 'relative' }}>
      <div onClick={onClick}><TestAd width={window.innerWidth} height={window.innerHeight} /></div>
      {seconds > 0 && <span style={{ ...pill, left: 16, padding: '0 14px', fontSize: 14 }}>{left ? `Reward in ${left} seconds` : 'Reward granted'}</span>}
      <button aria-label="Close ad" onClick={() => leave()} style={{ ...pill, right: 16, width: 34 }}><Glyph name="close" size={16} weight={3} /></button>
    </div>
  )
}
/** The module of one kind of ad that covers the app. `isPaid` is whether its visitor gets something for looking. */
function full(name, type, isPaid) {
  const ads = new Map(), tell = (requestId, kind, data, error) => { const { adUnitId } = ads.get(requestId) ?? {}; if (adUnitId) DeviceEventEmitter.emit(`rnapp_google_mobile_ads_${type}_event`, { eventName: `google_mobile_ads_${type}_event`, adUnitId, requestId, body: { type: kind, data, error } }) }
  const reward = { type: 'Reward', amount: 10 }
  return silent({
    [`${name}Load`]: (requestId, adUnitId) => { ads.set(requestId, { adUnitId }); later(() => tell(requestId, isPaid ? 'rewarded_loaded' : 'loaded', isPaid ? reward : undefined)) },
    async [`${name}Show`](requestId, adUnitId) {
      if (!ads.has(requestId)) throw Object.assign(new Error(`The ad isn’t loaded: ${adUnitId}`), { code: 'not-ready' })
      const end = show(close => <Sheet close={close} kind="full" locked>{leave => <Full leave={leave} seconds={isPaid ? 5 : 0} onClick={() => tell(requestId, 'clicked')} onReward={() => tell(requestId, 'rewarded_earned_reward', reward)} />}</Sheet>)
      tell(requestId, 'opened')
      // Older versions don’t know this one.
      try { tell(requestId, 'impression') } catch {}
      end.then(() => tell(requestId, 'closed'))
      return null
    },
    [`${name}Destroy`]: requestId => { ads.delete(requestId) },
  })
}
const without = (name, type) => silent({ [`${name}Load`]: (requestId, adUnitId) => { later(() => DeviceEventEmitter.emit(`rnapp_google_mobile_ads_${type}_event`, { eventName: `google_mobile_ads_${type}_event`, adUnitId, requestId, body: { type: 'error', error: noAd } })) } })

const picture = (width, height, draw) => { const canvas = Object.assign(document.createElement('canvas'), { width, height }); draw(canvas.getContext('2d')); return canvas.toDataURL() }
let pictures
const drawn = () => pictures ??= {
  icon: picture(96, 96, c => { c.fillStyle = '#4f7df3'; c.fillRect(0, 0, 96, 96); c.fillStyle = '#fff'; c.beginPath(); c.arc(48, 48, 24, 0, 7); c.fill() }),
  large: picture(600, 314, c => { const colours = c.createLinearGradient(0, 0, 600, 314); colours.addColorStop(0, '#4f7df3'); colours.addColorStop(1, '#9b5de5'); c.fillStyle = colours; c.fillRect(0, 0, 600, 314); c.fillStyle = 'rgba(255,255,255,.25)'; for (const [x, y, size] of [[120, 260, 130], [430, 90, 90], [520, 280, 60]]) { c.beginPath(); c.arc(x, y, size, 0, 7); c.fill() } }),
}
const consent = { status: 'NOT_REQUIRED', canRequestAds: true, privacyOptionsRequirementStatus: 'NOT_REQUIRED', isConsentFormAvailable: false }, agreed = async () => consent
const listeners = new Set(), tellNative = (responseId, type) => { for (const one of listeners) one({ responseId, type }) }
let count = 0
provide({
  RNAppModule: silent({ eventsGetListeners: async () => ({}), metaGetAll: async () => ({}), jsonGetAll: async () => ({}), preferencesGetAll: async () => ({}), NATIVE_FIREBASE_APPS: [], FIREBASE_RAW_JSON: '{}' }),
  RNGoogleMobileAdsModule: silent({ sdkVersion: '12.14.0', backend: 'classic', initialize: async () => [{ name: 'GADMobileAds', description: 'Ready', state: 1 }] }),
  RNGoogleMobileAdsInterstitialModule: full('interstitial', 'interstitial'), RNGoogleMobileAdsAppOpenModule: full('appOpen', 'app_open'), RNGoogleMobileAdsRewardedModule: full('rewarded', 'rewarded', true), RNGoogleMobileAdsRewardedInterstitialModule: full('rewardedInterstitial', 'rewarded_interstitial', true),
  RNGoogleMobileAdsIconAdModule: without('iconAd', 'icon_ad'), RNGoogleMobileAdsSwipeableInterstitialAdModule: without('swipeableInterstitial', 'swipeable_interstitial'), RNGoogleMobileAdsPictureInPictureModule: without('pictureInPicture', 'picture_in_picture'),
  RNGoogleMobileAdsPoolModule: silent({ poolStart: async () => ({ started: false, effectiveBufferSize: 0 }), poolGetAvailability: async () => ({ available: false, observedCount: 0 }), poolPoll: async () => ({ filled: false }) }),
  RNGoogleMobileAdsNativeModule: silent({
    load: async () => ({ responseId: `demo-${++count}`, advertiser: 'Test Ad', headline: 'Test Ad: Garden Puzzle', body: 'A made-up game for this demo.', callToAction: 'Install', price: 'FREE', store: 'App Store', starRating: 4.5, icon: { url: drawn().icon, scale: 2 }, images: [{ url: drawn().large, scale: 2 }], mediaContent: { aspectRatio: 1.91, hasVideoContent: false, duration: 0 }, extras: null, responseInfo: null }),
    loadMultiFormat: async () => ({ format: 'none', error: noAd }), loadCustomNative: async () => { throw Object.assign(new Error(noAd.message), noAd) }, onAdEvent: listener => { listeners.add(listener); return { remove: () => listeners.delete(listener) } },
  }),
  RNGoogleMobileAdsConsentModule: { requestInfoUpdate: agreed, showForm: agreed, showPrivacyOptionsForm: agreed, loadAndShowConsentFormIfRequired: agreed, getConsentInfo: agreed, getTCString: async () => null, getGppString: async () => null, getGdprApplies: async () => false, getPurposeConsents: async () => '', getPurposeLegitimateInterests: async () => '', reset() {} },
})

/** An ad that the app draws itself: what of it was given to the ad can be tapped. */
const NativeAd = forwardRef(function NativeAd({ responseId, children, ...rest }, ref) {
  const box = useRef(null), now = useRef(), taps = useRef(new WeakSet())
  now.current = responseId
  useImperativeHandle(ref, () => Object.assign(box.current, {
    registerAsset(kind, node) {
      if (!node?.addEventListener || taps.current.has(node)) return
      taps.current.add(node)
      node.style.cursor = 'pointer'
      node.addEventListener('click', () => tellNative(now.current, 'clicked'))
    },
  }), [])
  useEffect(() => { const timer = later(() => tellNative(responseId, 'impression'), 1000); return () => clearTimeout(timer) }, [responseId])
  return <View ref={box} {...rest}>{children}</View>
})
provideViews({
  RNGoogleMobileAdsBannerView: Banner, RNGoogleMobileAdsMultiFormatBannerView: Banner, RNGoogleMobileAdsNativeView: NativeAd, RNGoogleMobileAdsIconAdView: ({ children, style }) => <View style={style}>{children}</View>, RNGoogleMobileAdsSwipeableInterstitialAdView: ({ style }) => <View style={style} />,
  RNGoogleMobileAdsMediaView: forwardRef(({ resizeMode = 'cover', style }, ref) => <Image ref={ref} source={{ uri: drawn().large }} resizeMode={resizeMode} style={style} />),
})

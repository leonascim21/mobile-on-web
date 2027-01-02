// Asking for a review, and leaving the app.
import reviews from '../native/ExpoStoreReview'
import { Icon, name } from '../native/system/app'
import { show } from '../native/system/ui'
import { provide, silent } from '../react-native/NativeModules'

const requestReview = async () => { await reviews.requestReview(); return 'true' }
provide({
  RNInAppReviewIOS: silent({ isAvailable: true, requestReview }), RNStoreReview: silent({ requestReview }),
  // Without `preferInApp` it opens the App Store, which has nothing about a demo.
  RNRate: silent({ async rate(options, tell) { await requestReview(); tell(true) } }),
})

// Nothing is behind an app that closes itself, so all that stays is its icon, which opens it again.
const Home = () => (
  <button aria-label={`Open ${name}`} onClick={() => window.location.reload()} style={{ position: 'absolute', inset: 0, width: '100%', background: 'linear-gradient(160deg, #30475e, #10161f)', color: '#fff', display: 'grid', placeContent: 'center', justifyItems: 'center', gap: 8, fontSize: 13 }}>
    <Icon size={64} /><span>{name}</span>
  </button>
)
provide({ RNExitApp: silent({ exitApp() { show(() => <Home />) } }) })

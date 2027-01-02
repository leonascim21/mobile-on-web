import { native } from './base'

// No other app is there that could share something.
export default native('ExpoShareIntentModule', { getShareIntent: async () => {}, clearShareIntent() {}, hasShareIntent: () => false })

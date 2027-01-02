// react-native-version-check asks the App Store which version is the newest. That is the one in the demo.
import { app } from './app'

class AppStoreProvider {
  async getVersion() { return { version: app.version, storeUrl: 'https://apps.apple.com/' } }
}
export default new AppStoreProvider()

import React
import React_RCTAppDelegate
import UIKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?
  var factory: RCTReactNativeFactory?

  func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
    factory = RCTReactNativeFactory(delegate: ReactNativeDelegate())
    window = UIWindow(frame: UIScreen.main.bounds)
    factory?.startReactNative(withModuleName: "TrailsApp", in: window, launchOptions: launchOptions)
    return true
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func bundleURL() -> URL? { RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index") }
}

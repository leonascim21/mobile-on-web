import UIKit

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool { true }
}

/// Its window and first screen come from Main.storyboard, which Info.plist names.
class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        note("the window is there: \(window?.rootViewController is UITabBarController)")
        if ProcessInfo.processInfo.arguments.contains("check") { Task { await check(window!) } }
    }
}

/// What happened, in order.
var notes: [String] = []
func note(_ text: String) { notes.append(text) }

struct Plant {
    var name: String, kind: String, symbol: String, water = 1
}

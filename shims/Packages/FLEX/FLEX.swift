// A browser stand-in for FLEX, which is in Objective-C and looks into an app while it runs. Here there is
// nothing of that: nothing opens.
import UIKit

public typealias FLEXCustomContentViewerFuture = (Data) -> UIViewController?
public typealias FLEXGlobalsEntryFuture = () -> Any
public typealias FLEXGlobalsEntryViewControllerFuture = () -> UIViewController?

open class FLEXExplorerToolbar: UIView {}
open class FLEXWindow: UIWindow {}

/// The menu of FLEX, which is empty.
open class FLEXGlobalsViewController: UITableViewController {
    open override func viewDidLoad() {
        super.viewDidLoad()
        title = "FLEX"
    }
}

open class FLEXNavigationController: UINavigationController {}

@preconcurrency @MainActor
open class FLEXManager: NSObject {
    open class var shared: FLEXManager { one }
    private static let one = FLEXManager()
    /// Older apps still call it by this name.
    open class func sharedManager() -> FLEXManager { one }

    open private(set) var isHidden = true
    public let toolbar = FLEXExplorerToolbar()
    open func showExplorer() {}
    open func showExplorer(from scene: UIWindowScene) {}
    open func hideExplorer() {}
    open func toggleExplorer() {}
    open func dismissAnyPresentedTools(_ completion: (() -> Void)? = nil) { completion?() }
    open func presentTool(_ viewControllerFuture: @escaping () -> UINavigationController, completion: (() -> Void)? = nil) {}
    open func presentEmbeddedTool(_ viewController: UIViewController, completion: ((UINavigationController) -> Void)? = nil) {}
    open func presentObjectExplorer(_ object: Any, completion: ((UINavigationController) -> Void)? = nil) {}

    open var defaultSqliteDatabasePassword = ""
    open var isNetworkDebuggingEnabled = false
    open var networkResponseCacheByteLimit: UInt = 25 * 1024 * 1024
    open var networkRequestHostDenylist: [String] = []
    open var simulatorShortcutsEnabled = false

    open func registerGlobalEntry(withName entryName: String, objectFutureBlock: @escaping FLEXGlobalsEntryFuture) {}
    open func registerGlobalEntry(withName entryName: String, viewControllerFutureBlock: @escaping FLEXGlobalsEntryViewControllerFuture) {}
    open func registerGlobalEntry(withName entryName: String, action rowSelectedAction: @escaping (UITableViewController) -> Void) {}
    open func clearGlobalEntries() {}
    open func registerSimulatorShortcut(withKey key: String, modifiers: UIKeyModifierFlags, action: @escaping () -> Void, description: String) {}
    open func setCustomViewerForContentType(_ contentType: String, viewControllerFutureBlock: @escaping FLEXCustomContentViewerFuture) {}
}

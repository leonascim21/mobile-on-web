// A browser stand-in for IQKeyboardManager, which is in Objective-C. It moves what the keyboard would cover,
// and the page's keyboard covers nothing, so this only remembers what it is told.
import UIKit

public enum IQAutoToolbarManageBehaviour: Int, Sendable { case bySubviews = 0, byTag, byPosition }
public enum IQPreviousNextDisplayMode: UInt, Sendable { case `default` = 0, alwaysHide, alwaysShow }
public enum IQEnableMode: UInt, Sendable { case `default` = 0, enabled, disabled }

public let kIQDoneButtonToolbarTag = -1002
public let kIQPreviousNextButtonToolbarTag = -1005

@preconcurrency @MainActor
open class IQKeyboardManager: NSObject {
    private static let one = IQKeyboardManager()
    open class func shared() -> IQKeyboardManager { one }

    open var isEnabled = false
    open var keyboardDistanceFromTextField: CGFloat = 10
    open func reloadLayoutIfNeeded() {}
    open var isKeyboardShowing: Bool { false }
    open var movedDistance: CGFloat { 0 }
    open var movedDistanceChanged: ((CGFloat) -> Void)?

    open var isEnableAutoToolbar = true
    open var toolbarManageBehaviour = IQAutoToolbarManageBehaviour.bySubviews
    open var shouldToolbarUsesTextFieldTintColor = false
    open var toolbarTintColor: UIColor?
    open var toolbarBarTintColor: UIColor?
    open var previousNextDisplayMode = IQPreviousNextDisplayMode.default
    open var toolbarPreviousBarButtonItemImage: UIImage?
    open var toolbarNextBarButtonItemImage: UIImage?
    open var toolbarDoneBarButtonItemImage: UIImage?
    open var toolbarPreviousBarButtonItemText: String?
    open var toolbarPreviousBarButtonItemAccessibilityLabel: String?
    open var toolbarNextBarButtonItemText: String?
    open var toolbarNextBarButtonItemAccessibilityLabel: String?
    open var toolbarDoneBarButtonItemText: String?
    open var toolbarDoneBarButtonItemAccessibilityLabel: String?
    open var shouldShowToolbarPlaceholder = true
    open var placeholderFont: UIFont?
    open var placeholderColor: UIColor?
    open var placeholderButtonColor: UIColor?
    open func reloadInputViews() {}

    open var overrideKeyboardAppearance = false
    open var keyboardAppearance = UIKeyboardAppearance.default
    open var shouldResignOnTouchOutside = false
    public let resignFirstResponderGesture = UITapGestureRecognizer()
    @discardableResult open func resignFirstResponder() -> Bool { UIApplication.shared.keyWindow?.endEditing(true) ?? false }
    open var canGoPrevious: Bool { false }
    open var canGoNext: Bool { false }
    @discardableResult open func goPrevious() -> Bool { false }
    @discardableResult open func goNext() -> Bool { false }

    open var shouldPlayInputClicks = true
    open var layoutIfNeededOnUpdate = false
    public let disabledDistanceHandlingClasses = NSMutableSet()
    public let enabledDistanceHandlingClasses = NSMutableSet()
    public let disabledToolbarClasses = NSMutableSet()
    public let enabledToolbarClasses = NSMutableSet()
    public let toolbarPreviousNextAllowedClasses = NSMutableSet()
    public let disabledTouchResignedClasses = NSMutableSet()
    public let enabledTouchResignedClasses = NSMutableSet()
    public let touchResignedGestureIgnoreClasses = NSMutableSet()

    open func registerTextFieldViewClass(_ aClass: AnyClass, didBeginEditingNotificationName: String, didEndEditingNotificationName: String) {}
    open func unregisterTextFieldViewClass(_ aClass: AnyClass, didBeginEditingNotificationName: String, didEndEditingNotificationName: String) {}
    open var enableDebugging = false
    open func registerAllNotifications() {}
    open func unregisterAllNotifications() {}
}

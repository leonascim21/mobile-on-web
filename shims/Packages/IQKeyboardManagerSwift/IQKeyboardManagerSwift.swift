@_exported import Foundation
@_exported import UIKit

// It moves a screen up when the keyboard would cover a text field. In a browser there is no keyboard on the page, and a
// phone's browser moves the page itself. So what is set here is kept, and only a tap outside a field does something.

public enum IQEnableMode: Int { case `default`, enabled, disabled }
public enum IQPreviousNextDisplayMode: Int { case `default`, alwaysHide, alwaysShow }
public enum IQAutoToolbarManageBehaviour: Int { case bySubviews, byTag, byPosition }
public typealias IQAutoToolbarManageBehavior = IQAutoToolbarManageBehaviour
public let kIQUseDefaultKeyboardDistance = CGFloat.greatestFiniteMagnitude

public final class IQBarButtonItemConfiguration {
    public var title: String?
    public var image: UIImage?
    public var systemItem: UIBarButtonItem.SystemItem?
    public var action: Selector?
    public var accessibilityLabel: String?
    public init(title: String, action: Selector? = nil) { self.title = title; self.action = action }
    public init(image: UIImage, action: Selector? = nil) { self.image = image; self.action = action }
    public init(systemItem: UIBarButtonItem.SystemItem, action: Selector? = nil) { self.systemItem = systemItem; self.action = action }
    public init(barButtonSystemItem: UIBarButtonItem.SystemItem, action: Selector? = nil) { systemItem = barButtonSystemItem; self.action = action }
}

public final class IQToolbarPlaceholderConfiguration {
    public var showPlaceholder = true
    public var font: UIFont?
    public var color: UIColor?
    public var buttonColor: UIColor?
    public init() {}
}

public final class IQToolbarConfiguration {
    public var manageBehavior = IQAutoToolbarManageBehaviour.bySubviews
    public var manageBehaviour: IQAutoToolbarManageBehaviour { get { manageBehavior } set { manageBehavior = newValue } }
    public var useTextFieldTintColor = false
    public var useTextInputViewTintColor = false
    public var tintColor: UIColor?
    public var barTintColor: UIColor?
    public var previousNextDisplayMode = IQPreviousNextDisplayMode.default
    public var previousBarButtonConfiguration: IQBarButtonItemConfiguration?
    public var nextBarButtonConfiguration: IQBarButtonItemConfiguration?
    public var doneBarButtonConfiguration: IQBarButtonItemConfiguration?
    public let placeholderConfiguration = IQToolbarPlaceholderConfiguration()
    public init() {}
}

public final class IQKeyboardConfiguration {
    public var overrideAppearance = false
    public var appearance = UIKeyboardAppearance.default
    public init() {}
}

@MainActor
public final class IQKeyboardManager: NSObject {
    nonisolated(unsafe) public static let shared = IQKeyboardManager()

    public var enable = false
    public var isEnabled: Bool { get { enable } set { enable = newValue } }
    public var keyboardDistanceFromTextField: CGFloat = 10
    public var keyboardDistance: CGFloat { get { keyboardDistanceFromTextField } set { keyboardDistanceFromTextField = newValue } }
    public var movedDistance: CGFloat { 0 }
    public var movedDistanceChanged: ((CGFloat) -> Void)?
    public var layoutIfNeededOnUpdate = false
    public var enableDebugging = false
    public var isDebuggingEnabled: Bool { get { enableDebugging } set { enableDebugging = newValue } }

    public var enableAutoToolbar = true
    public var enableToolbarManager: Bool { get { enableAutoToolbar } set { enableAutoToolbar = newValue } }
    public let toolbarConfiguration = IQToolbarConfiguration()
    public var toolbarManageBehaviour: IQAutoToolbarManageBehaviour { get { toolbarConfiguration.manageBehavior } set { toolbarConfiguration.manageBehavior = newValue } }
    public var shouldToolbarUsesTextFieldTintColor: Bool { get { toolbarConfiguration.useTextFieldTintColor } set { toolbarConfiguration.useTextFieldTintColor = newValue } }
    public var toolbarTintColor: UIColor? { get { toolbarConfiguration.tintColor } set { toolbarConfiguration.tintColor = newValue } }
    public var toolbarBarTintColor: UIColor? { get { toolbarConfiguration.barTintColor } set { toolbarConfiguration.barTintColor = newValue } }
    public var previousNextDisplayMode: IQPreviousNextDisplayMode { get { toolbarConfiguration.previousNextDisplayMode } set { toolbarConfiguration.previousNextDisplayMode = newValue } }
    public var shouldShowToolbarPlaceholder: Bool { get { toolbarConfiguration.placeholderConfiguration.showPlaceholder } set { toolbarConfiguration.placeholderConfiguration.showPlaceholder = newValue } }
    public var placeholderFont: UIFont? { get { toolbarConfiguration.placeholderConfiguration.font } set { toolbarConfiguration.placeholderConfiguration.font = newValue } }
    public var placeholderColor: UIColor? { get { toolbarConfiguration.placeholderConfiguration.color } set { toolbarConfiguration.placeholderConfiguration.color = newValue } }
    public var placeholderButtonColor: UIColor? { get { toolbarConfiguration.placeholderConfiguration.buttonColor } set { toolbarConfiguration.placeholderConfiguration.buttonColor = newValue } }
    public var toolbarPreviousBarButtonItemImage: UIImage?
    public var toolbarPreviousBarButtonItemText: String?
    public var toolbarNextBarButtonItemImage: UIImage?
    public var toolbarNextBarButtonItemText: String?
    public var toolbarDoneBarButtonItemImage: UIImage?
    public var toolbarDoneBarButtonItemText: String?
    public var toolbarDoneBarButtonItemAccessibilityLabel: String?

    public let keyboardConfiguration = IQKeyboardConfiguration()
    public var overrideKeyboardAppearance: Bool { get { keyboardConfiguration.overrideAppearance } set { keyboardConfiguration.overrideAppearance = newValue } }
    public var keyboardAppearance: UIKeyboardAppearance { get { keyboardConfiguration.appearance } set { keyboardConfiguration.appearance = newValue } }
    public var shouldPlayInputClicks = true
    public var playInputClicks: Bool { get { shouldPlayInputClicks } set { shouldPlayInputClicks = newValue } }

    public var shouldResignOnTouchOutside = false
    public var resignOnTouchOutside: Bool { get { shouldResignOnTouchOutside } set { shouldResignOnTouchOutside = newValue } }
    public private(set) lazy var resignFirstResponderGesture: UITapGestureRecognizer = {
        let tap = UITapGestureRecognizer(target: self, action: #selector(tapped(_:)))
        tap.cancelsTouchesInView = false
        tap.delegate = self
        return tap
    }()

    public var disabledDistanceHandlingClasses: [UIViewController.Type] = []
    public var enabledDistanceHandlingClasses: [UIViewController.Type] = []
    public var disabledToolbarClasses: [UIViewController.Type] = []
    public var enabledToolbarClasses: [UIViewController.Type] = []
    public var toolbarPreviousNextAllowedClasses: [UIView.Type] = []
    public var disabledTouchResignedClasses: [UIViewController.Type] = []
    public var enabledTouchResignedClasses: [UIViewController.Type] = []
    public var touchResignedGestureIgnoreClasses: [UIView.Type] = [UIControl.self, UINavigationBar.self]

    public private(set) weak var textFieldView: UIView?
    public var keyboardShowing: Bool { textFieldView != nil }
    public var canGoPrevious: Bool { neighbour(-1) != nil }
    public var canGoNext: Bool { neighbour(1) != nil }

    nonisolated private override init() {
        super.init()
        for name in [UITextField.textDidBeginEditingNotification, UITextView.textDidBeginEditingNotification] {
            NotificationCenter.default.addObserver(forName: name, object: nil, queue: nil) { [weak self] note in
                let field = note.object as? UIView
                MainActor.assumeIsolated { self?.began(field) }
            }
        }
        for name in [UITextField.textDidEndEditingNotification, UITextView.textDidEndEditingNotification] {
            NotificationCenter.default.addObserver(forName: name, object: nil, queue: nil) { [weak self] _ in MainActor.assumeIsolated { self?.ended() } }
        }
    }

    private func began(_ field: UIView?) {
        textFieldView = field
        let mode = field?.shouldResignOnTouchOutsideMode ?? .default, controller = field?.controller
        var isOn = mode == .default ? shouldResignOnTouchOutside : mode == .enabled
        if mode == .default, let controller {
            if disabledTouchResignedClasses.contains(where: { controller.isKind(of: $0) }) { isOn = false }
            if enabledTouchResignedClasses.contains(where: { controller.isKind(of: $0) }) { isOn = true }
        }
        if isOn { field?.window?.addGestureRecognizer(resignFirstResponderGesture) }
    }

    private func ended() {
        textFieldView = nil
        resignFirstResponderGesture.view?.removeGestureRecognizer(resignFirstResponderGesture)
    }

    @objc private func tapped(_ tap: UITapGestureRecognizer) { resignFirstResponder() }

    @discardableResult public func resignFirstResponder() -> Bool { textFieldView?.resignFirstResponder() ?? false }
    @discardableResult public func goPrevious() -> Bool { neighbour(-1)?.becomeFirstResponder() ?? false }
    @discardableResult public func goNext() -> Bool { neighbour(1)?.becomeFirstResponder() ?? false }
    public func reloadLayoutIfNeeded() {}
    public func reloadInputViews() {}
    public func registerAllNotifications() {}
    public func unregisterAllNotifications() {}

    private func neighbour(_ step: Int) -> UIView? {
        guard let field = textFieldView, let parent = field.superview else { return nil }
        let fields = parent.subviews.filter { ($0 is UITextField || $0 is UITextView) && !$0.isHidden && $0.isUserInteractionEnabled }
        guard let index = fields.firstIndex(where: { $0 === field }), fields.indices.contains(index + step) else { return nil }
        return fields[index + step]
    }
}

extension IQKeyboardManager: UIGestureRecognizerDelegate {
    public func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith otherGestureRecognizer: UIGestureRecognizer) -> Bool { false }
    public func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldReceive touch: UITouch) -> Bool {
        guard let view = touch.view else { return true }
        return !(view is UITextInput) && !touchResignedGestureIgnoreClasses.contains { view.isKind(of: $0) }
    }
}

/// Goes to the next field when return is pressed.
@MainActor
public final class IQKeyboardReturnKeyHandler: NSObject, UITextFieldDelegate {
    public weak var delegate: (any UITextFieldDelegate & UITextViewDelegate)?
    public var lastTextFieldReturnKeyType = UIReturnKeyType.default
    public var lastTextInputViewReturnKeyType: UIReturnKeyType { get { lastTextFieldReturnKeyType } set { lastTextFieldReturnKeyType = newValue } }
    private var fields: [UITextField] = []

    public override init() { super.init() }
    public init(controller: UIViewController) {
        super.init()
        addResponderFromView(controller.view)
    }
    public func addResponderFromView(_ view: UIView) {
        for one in view.subviews { if one is UITextField { addTextFieldView(one) } else { addResponderFromView(one) } }
    }
    public func addTextFieldView(_ view: UIView) {
        guard let field = view as? UITextField, !fields.contains(where: { $0 === field }) else { return }
        fields.append(field)
        field.delegate = self
        for one in fields { one.returnKeyType = one === fields.last ? lastTextFieldReturnKeyType : .next }
    }
    public func removeTextFieldView(_ view: UIView) { fields.removeAll { $0 === view } }
    public func removeResponderFromView(_ view: UIView) { fields.removeAll { $0.isDescendant(of: view) } }

    public func textFieldShouldReturn(_ textField: UITextField) -> Bool {
        guard delegate?.textFieldShouldReturn(textField) ?? true else { return false }
        guard let index = fields.firstIndex(where: { $0 === textField }), index + 1 < fields.count else { return textField.resignFirstResponder() }
        return fields[index + 1].becomeFirstResponder()
    }
    public func textFieldShouldBeginEditing(_ textField: UITextField) -> Bool { delegate?.textFieldShouldBeginEditing(textField) ?? true }
    public func textFieldDidBeginEditing(_ textField: UITextField) { delegate?.textFieldDidBeginEditing(textField) }
    public func textFieldShouldEndEditing(_ textField: UITextField) -> Bool { delegate?.textFieldShouldEndEditing(textField) ?? true }
    public func textFieldDidEndEditing(_ textField: UITextField) { delegate?.textFieldDidEndEditing(textField) }
    public func textFieldShouldClear(_ textField: UITextField) -> Bool { delegate?.textFieldShouldClear(textField) ?? true }
    public func textField(_ textField: UITextField, shouldChangeCharactersIn range: NSRange, replacementString string: String) -> Bool {
        delegate?.textField(textField, shouldChangeCharactersIn: range, replacementString: string) ?? true
    }
}

/// A text view with a placeholder.
open class IQTextView: UITextView {
    private let shown = UILabel()
    open var placeholder: String? { didSet { shown.text = placeholder; refresh() } }
    open var attributedPlaceholder: NSAttributedString? { didSet { shown.attributedText = attributedPlaceholder; refresh() } }
    open var placeholderTextColor: UIColor? { didSet { shown.textColor = placeholderTextColor } }
    open override var text: String! { didSet { refresh() } }

    public override init(frame: CGRect, textContainer: NSTextContainer?) {
        super.init(frame: frame, textContainer: textContainer)
        prepare()
    }
    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        prepare()
    }

    private func prepare() {
        shown.numberOfLines = 0
        shown.textColor = .placeholderText
        addSubview(shown)
        NotificationCenter.default.addObserver(forName: UITextView.textDidChangeNotification, object: self, queue: nil) { [weak self] _ in MainActor.assumeIsolated { self?.refresh() } }
    }
    private func refresh() {
        shown.isHidden = !(text ?? "").isEmpty
        setNeedsLayout()
    }
    open override func layoutSubviews() {
        super.layoutSubviews()
        shown.font = font ?? .systemFont(ofSize: 12)
        let edge = textContainerInset, width = bounds.width - edge.left - edge.right - 10
        shown.frame = CGRect(x: edge.left + 5, y: edge.top, width: width, height: shown.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude)).height)
    }
}

/// Holds fields that belong together.
open class IQPreviousNextView: UIView {}

private final class Choices {
    var distance = kIQUseDefaultKeyboardDistance, ignoresSwitching = false, mode = IQEnableMode.default, hidesPlaceholder = false, placeholder: String?
}
@MainActor private var choicesKey: UInt8 = 0

extension UIView {
    fileprivate var controller: UIViewController? {
        var next: UIResponder? = self
        while let one = next { if let found = one as? UIViewController { return found }; next = one.next }
        return nil
    }
    private var own: Choices {
        if let known = objc_getAssociatedObject(self, &choicesKey) as? Choices { return known }
        let own = Choices()
        objc_setAssociatedObject(self, &choicesKey, own, .OBJC_ASSOCIATION_RETAIN)
        return own
    }
    public var keyboardDistanceFromTextField: CGFloat { get { own.distance } set { own.distance = newValue } }
    public var ignoreSwitchingByNextPrevious: Bool { get { own.ignoresSwitching } set { own.ignoresSwitching = newValue } }
    public var shouldResignOnTouchOutsideMode: IQEnableMode { get { own.mode } set { own.mode = newValue } }
    public var shouldHideToolbarPlaceholder: Bool { get { own.hidesPlaceholder } set { own.hidesPlaceholder = newValue } }
    public var toolbarPlaceholder: String? { get { own.placeholder } set { own.placeholder = newValue } }

    // The bar is above the keyboard, and there is none.
    public func addDoneOnKeyboardWithTarget(_ target: AnyObject?, action: Selector, shouldShowPlaceholder: Bool = false, titleAccessibilityLabel: String? = nil) {}
    public func addDoneOnKeyboardWithTarget(_ target: AnyObject?, action: Selector, titleText: String?, titleAccessibilityLabel: String? = nil) {}
    public func addRightButtonOnKeyboardWithText(_ text: String, target: AnyObject?, action: Selector, shouldShowPlaceholder: Bool = false, titleAccessibilityLabel: String? = nil) {}
    public func addRightButtonOnKeyboardWithImage(_ image: UIImage, target: AnyObject?, action: Selector, shouldShowPlaceholder: Bool = false, titleAccessibilityLabel: String? = nil) {}
    public func addPreviousNextDoneOnKeyboardWithTarget(_ target: AnyObject?, previousAction: Selector, nextAction: Selector, doneAction: Selector, shouldShowPlaceholder: Bool = false, titleAccessibilityLabel: String? = nil) {}
    public func addKeyboardToolbarWithTarget(target: AnyObject?, titleText: String?, titleAccessibilityLabel: String? = nil, rightBarButtonConfiguration: IQBarButtonItemConfiguration?, previousBarButtonConfiguration: IQBarButtonItemConfiguration? = nil, nextBarButtonConfiguration: IQBarButtonItemConfiguration? = nil) {}

    public var iq: IQViewChoices { get { IQViewChoices(view: self) } set {} }
}

/// The same choices, as newer versions have them.
@MainActor
public struct IQViewChoices {
    fileprivate let view: UIView
    public var distanceFromKeyboard: CGFloat { get { view.keyboardDistanceFromTextField } nonmutating set { view.keyboardDistanceFromTextField = newValue } }
    public var ignoreSwitchingByNextPrevious: Bool { get { view.ignoreSwitchingByNextPrevious } nonmutating set { view.ignoreSwitchingByNextPrevious = newValue } }
    public var resignOnTouchOutsideMode: IQEnableMode { get { view.shouldResignOnTouchOutsideMode } nonmutating set { view.shouldResignOnTouchOutsideMode = newValue } }
    public var hidePlaceholder: Bool { get { view.shouldHideToolbarPlaceholder } nonmutating set { view.shouldHideToolbarPlaceholder = newValue } }
    public var placeholder: String? { get { view.toolbarPlaceholder } nonmutating set { view.toolbarPlaceholder = newValue } }
}

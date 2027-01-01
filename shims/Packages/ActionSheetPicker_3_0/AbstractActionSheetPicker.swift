// The browser's version of ActionSheetPicker-3.0, which is in Objective-C: a wheel that comes up from the
// bottom, with Cancel and Done above it.
import UIKit

public enum ActionType: Int, Sendable { case value = 0, selector, block }
public enum TapAction: Int, Sendable { case none = 0, success, cancel }
public typealias ActionBlock = () -> Void

@preconcurrency @MainActor
open class AbstractActionSheetPicker: NSObject {
    open var windowLevel = UIWindow.Level.alert
    open var tag = 0
    open var borderWidth: Int32 = 0
    open var toolbar: UIToolbar!
    open var title: String! { didSet { titleLabel.text = title } }
    open var pickerView: UIView!
    open var viewSize: CGSize { sheet?.bounds.size ?? UIScreen.main.bounds.size }
    /// Each with its title and what it does.
    open var customButtons: [Any]! { buttons }
    open var hideCancel = false
    open var presentFromRect = CGRect.zero
    open var titleTextAttributes: [AnyHashable: Any]!
    open var attributedTitle: NSAttributedString!
    open var pickerTextAttributes: [AnyHashable: Any]! = [:]
    open var pickerBackgroundColor: UIColor!
    open var toolbarBackgroundColor: UIColor!
    open var toolbarButtonsColor: UIColor!
    open var pickerBlurRadius: NSNumber!
    open var popoverBackgroundViewClass: AnyClass!
    open var supportedInterfaceOrientations = UIInterfaceOrientationMask.all
    open var tapDismissAction = TapAction.none
    open var popoverDisabled = false

    private weak var target: AnyObject?
    private let successAction: Selector?, cancelAction: Selector?, origin: Any?
    private struct Button { let title: String, act: () -> Void }
    private var buttons: [Button] = []
    private var cancelButton = UIBarButtonItem(barButtonSystemItem: .cancel), doneButton = UIBarButtonItem(barButtonSystemItem: .done)
    private let titleLabel = UILabel()
    private var sheet: Sheet?

    public init!(target: Any!, successAction: Selector!, cancelAction cancelActionOrNil: Selector!, origin: Any!) {
        self.target = target.map { $0 as AnyObject }
        self.successAction = successAction
        cancelAction = cancelActionOrNil
        self.origin = origin
    }

    // MARK: For subclasses

    open func configuredPickerView() -> UIView! { nil }

    open func notifyTarget(_ target: Any!, didSucceedWithAction successAction: Selector!, origin: Any!) {
        if let target, let successAction { successAction._send(to: target as AnyObject, passing: origin) }
    }

    open func notifyTarget(_ target: Any!, didCancelWithAction cancelAction: Selector!, origin: Any!) {
        if let target, let cancelAction { cancelAction._send(to: target as AnyObject, passing: origin) }
    }

    /// Goes to the value of a button the app added.
    func select(_ value: Any?) {}

    open func setTextColor(_ textColor: UIColor!) { pickerTextAttributes = (pickerTextAttributes ?? [:]).merging([NSAttributedString.Key.foregroundColor: textColor as Any]) { $1 } }

    // MARK: Buttons

    open func addCustomButton(withTitle title: String!, value: Any!) { buttons.append(Button(title: title ?? "") { [weak self] in self?.select(value) }) }
    open func addCustomButton(withTitle title: String!, actionBlock block: ActionBlock!) { buttons.append(Button(title: title ?? "") { block?() }) }
    open func addCustomButton(withTitle title: String!, target: Any!, selector: Selector!) {
        let target = target.map { $0 as AnyObject }
        buttons.append(Button(title: title ?? "") { [weak target] in if let target, let selector { selector._send(to: target, passing: nil) } })
    }
    open func setCancelButton(_ button: UIBarButtonItem!) { if let button { cancelButton = button } }
    open func setDoneButton(_ button: UIBarButtonItem!) { if let button { doneButton = button } }

    /// The same button, for this to hear of it.
    private func item(_ given: UIBarButtonItem, system: UIBarButtonItem.SystemItem, _ act: @escaping () -> Void) -> UIBarButtonItem {
        if let control = given.customView as? UIControl {
            control.addTarget(nil, action: { _ in act() }, for: .touchUpInside)
            return given
        }
        let item = given.systemItem != nil || (given.title == nil && given.image == nil && given.customView == nil) ? UIBarButtonItem(systemItem: given.systemItem ?? system, primaryAction: UIAction { _ in act() })
            : UIBarButtonItem(title: given.title, image: given.image, primaryAction: UIAction(title: given.title ?? "", image: given.image) { _ in act() })
        item.tintColor = given.tintColor ?? toolbarButtonsColor
        return item
    }

    // MARK: Showing

    open func show() {
        guard sheet == nil, let window = UIApplication.shared.windows.last(where: { $0.isKeyWindow }) ?? UIApplication.shared.windows.last, let picker = configuredPickerView() else { return }
        pickerView = picker
        let bar = UIToolbar(frame: CGRect(x: 0, y: 0, width: window.bounds.width, height: 44))
        toolbar = bar
        if let toolbarBackgroundColor { bar.barTintColor = toolbarBackgroundColor }
        if let titleTextAttributes, let title {
            titleLabel.attributedText = NSAttributedString(string: title, attributes: Self.attributes(titleTextAttributes))
        } else if let attributedTitle {
            titleLabel.attributedText = attributedTitle
        } else {
            titleLabel.text = title
            titleLabel.font = .boldSystemFont(ofSize: 16)
        }
        titleLabel.sizeToFit()
        var items = hideCancel ? [] : [item(cancelButton, system: .cancel) { [weak self] in self?.cancel() }]
        items += buttons.map { button in UIBarButtonItem(title: button.title, primaryAction: UIAction(title: button.title) { _ in button.act() }) }
        items += [UIBarButtonItem(barButtonSystemItem: .flexibleSpace), UIBarButtonItem(customView: titleLabel), UIBarButtonItem(barButtonSystemItem: .flexibleSpace)]
        items.append(item(doneButton, system: .done) { [weak self] in self?.succeed() })
        bar.items = items
        let sheet = Sheet(picker: picker, bar: bar, color: pickerBackgroundColor ?? .systemBackground)
        // It stays for as long as it shows, also when the app keeps nothing.
        sheet.owner = self
        sheet.tappedOutside = { [weak self] in
            switch self?.tapDismissAction {
            case .success: self?.succeed()
            case .cancel: self?.cancel()
            default: break
            }
        }
        self.sheet = sheet
        sheet.rise(in: window)
    }

    private func succeed() {
        notifyTarget(target, didSucceedWithAction: successAction, origin: origin)
        leave()
    }

    private func cancel() {
        notifyTarget(target, didCancelWithAction: cancelAction, origin: origin)
        leave()
    }

    private func leave() {
        sheet?.sink()
        sheet = nil
    }

    open func hideWithCancelAction() { cancel() }

    static func attributes(_ given: [AnyHashable: Any]?) -> [NSAttributedString.Key: Any] {
        var all: [NSAttributedString.Key: Any] = [:]
        for (key, value) in given ?? [:] {
            if let key = key.base as? NSAttributedString.Key ?? (key.base as? String).map(NSAttributedString.Key.init(rawValue:)) { all[key] = value }
        }
        return all
    }

    /// A row of a wheel as the app wants its text.
    func text(_ row: Any) -> NSAttributedString {
        if let row = row as? NSAttributedString { return row }
        return NSAttributedString(string: row as? String ?? "\(row)", attributes: Self.attributes(pickerTextAttributes))
    }
}

/// The dark behind, and what comes up in front of it.
private final class Sheet: UIView {
    var owner: AbstractActionSheetPicker?
    var tappedOutside: (() -> Void)?
    private let front = UIView(), picker: UIView, bar: UIToolbar

    init(picker: UIView, bar: UIToolbar, color: UIColor) {
        (self.picker, self.bar) = (picker, bar)
        super.init(frame: .zero)
        front.backgroundColor = color
        front.addSubview(picker)
        front.addSubview(bar)
        addSubview(front)
        accessibilityViewIsModal = true
        let tap = UITapGestureRecognizer()
        tap.cancelsTouchesInView = false
        tap.addTarget { [weak self] tap in
            if let self, !front.frame.contains(tap.location(in: self)) { tappedOutside?() }
        }
        addGestureRecognizer(tap)
    }

    required init?(coder: NSCoder) { nil }

    private var height: CGFloat { 44 + 216 + safeAreaInsets.bottom }

    override func layoutSubviews() {
        super.layoutSubviews()
        front.frame = CGRect(x: 0, y: bounds.height - height, width: bounds.width, height: height)
        bar.frame = CGRect(x: 0, y: 0, width: bounds.width, height: 44)
        picker.frame = CGRect(x: 0, y: 44, width: bounds.width, height: 216)
    }

    func rise(in window: UIWindow) {
        frame = window.bounds
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        window.addSubview(self)
        layoutIfNeeded()
        front.transform = CGAffineTransform(translationX: 0, y: height)
        UIView.animate(withDuration: 0.3, delay: 0, options: .curveEaseOut) { [self] in
            backgroundColor = UIColor(white: 0, alpha: 0.4)
            front.transform = .identity
        }
    }

    func sink() {
        isUserInteractionEnabled = false
        UIView.animate(withDuration: 0.3, delay: 0, options: .curveEaseIn) { [self] in
            backgroundColor = .clear
            front.transform = CGAffineTransform(translationX: 0, y: height)
        } completion: { [self] _ in
            removeFromSuperview()
            owner = nil
        }
    }
}

// The browser's version of UITextView+Placeholder, which is in Objective-C: grey words in a text view that is empty.
import UIKit

nonisolated(unsafe) private var key = 0

@MainActor
private final class Placeholder: NSObject {
    let view = UITextView()
    var color: UIColor?
    /// Has colours and fonts of its own.
    var isAttributed = false
    nonisolated(unsafe) private var watching: [any NSObjectProtocol] = []

    init(for textView: UITextView) {
        super.init()
        view.isUserInteractionEnabled = false
        view.backgroundColor = .clear
        view.isAccessibilityElement = false
        watching = [NotificationCenter.default.addObserver(forName: UITextView.textDidChangeNotification, object: textView, queue: .main) { [weak self, weak textView] _ in
            MainActor.assumeIsolated { if let textView { self?.follow(textView) } }
        }]
        look(textView)
    }

    /// Text the app sets and a change of size are told by nobody.
    private func look(_ textView: UITextView) {
        watching.append(textView.observe(\.text) { [weak self] textView, _ in MainActor.assumeIsolated { self?.follow(textView) } })
        watching.append(textView.observe(\.bounds) { [weak self] textView, _ in MainActor.assumeIsolated { self?.follow(textView) } })
    }

    func follow(_ textView: UITextView) {
        guard (textView.text ?? "").isEmpty else { return view.removeFromSuperview() }
        if !isAttributed {
            view.font = textView.font ?? .systemFont(ofSize: 12)
            view.textColor = color ?? UITextView.defaultPlaceholderColor()
        }
        view.textAlignment = textView.textAlignment
        view.textContainerInset = textView.textContainerInset
        view.textContainer.lineFragmentPadding = textView.textContainer.lineFragmentPadding
        view.frame = CGRect(origin: .zero, size: textView.bounds.size)
        if view.superview !== textView { textView.insertSubview(view, at: 0) }
    }

    deinit { for one in watching where !(one is NSKeyValueObservation) { NotificationCenter.default.removeObserver(one) } }
}

extension UITextView {
    private var own: Placeholder {
        if let known = objc_getAssociatedObject(self, &key) as? Placeholder { return known }
        let new = Placeholder(for: self)
        objc_setAssociatedObject(self, &key, new, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
        return new
    }

    public class func defaultPlaceholderColor() -> UIColor! { .placeholderText }
    public var placeholderTextView: UITextView! { own.view }
    public var placeholder: String! {
        get { own.view.text }
        set {
            own.isAttributed = false
            own.view.text = newValue
            own.follow(self)
        }
    }
    public var attributedPlaceholder: NSAttributedString! {
        get { own.view.attributedText }
        set {
            own.isAttributed = newValue != nil
            own.view.attributedText = newValue
            own.follow(self)
        }
    }
    public var placeholderColor: UIColor! {
        get { own.color ?? Self.defaultPlaceholderColor() }
        set {
            own.color = newValue
            own.follow(self)
        }
    }
}

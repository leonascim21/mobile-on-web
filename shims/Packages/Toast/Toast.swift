// The browser's version of the pod Toast, which is in Objective-C: a short message over any view.
import UIKit

nonisolated(unsafe) public let CSToastPositionTop: String! = "CSToastPositionTop"
nonisolated(unsafe) public let CSToastPositionCenter: String! = "CSToastPositionCenter"
nonisolated(unsafe) public let CSToastPositionBottom: String! = "CSToastPositionBottom"

open class CSToastStyle: NSObject {
    open var backgroundColor: UIColor! = UIColor.black.withAlphaComponent(0.8)
    open var titleColor: UIColor! = .white
    open var messageColor: UIColor! = .white
    open var maxWidthPercentage: CGFloat = 0.8 { didSet { maxWidthPercentage = min(max(maxWidthPercentage, 0), 1) } }
    open var maxHeightPercentage: CGFloat = 0.8 { didSet { maxHeightPercentage = min(max(maxHeightPercentage, 0), 1) } }
    open var horizontalPadding: CGFloat = 10
    open var verticalPadding: CGFloat = 10
    open var cornerRadius: CGFloat = 10
    open var titleFont: UIFont! = .boldSystemFont(ofSize: 16)
    open var messageFont: UIFont! = .systemFont(ofSize: 16)
    open var titleAlignment = NSTextAlignment.left
    open var messageAlignment = NSTextAlignment.left
    open var titleNumberOfLines = 0
    open var messageNumberOfLines = 0
    open var displayShadow = false
    open var shadowColor: UIColor! = .black
    open var shadowOpacity: CGFloat = 0.8
    open var shadowRadius: CGFloat = 6
    open var shadowOffset = CGSize(width: 4, height: 4)
    open var imageSize = CGSize(width: 80, height: 80)
    open var activitySize = CGSize(width: 100, height: 100)
    open var fadeDuration: TimeInterval = 0.2

    /// `CSToastStyle(defaultStyle: ())`, as Swift reads `initWithDefaultStyle`.
    public init!(defaultStyle: ()) {}
}

@preconcurrency @MainActor
open class CSToastManager: NSObject {
    private static var style: CSToastStyle! = CSToastStyle(defaultStyle: ())
    private static var tapToDismiss = true, queue = false, duration: TimeInterval = 3
    private static var position: Any! = CSToastPositionBottom

    open class func setSharedStyle(_ sharedStyle: CSToastStyle!) { style = sharedStyle }
    open class func sharedStyle() -> CSToastStyle! { style }
    open class func setTapToDismissEnabled(_ tapToDismissEnabled: Bool) { tapToDismiss = tapToDismissEnabled }
    open class func isTapToDismissEnabled() -> Bool { tapToDismiss }
    open class func setQueueEnabled(_ queueEnabled: Bool) { queue = queueEnabled }
    open class func isQueueEnabled() -> Bool { queue }
    open class func setDefaultDuration(_ duration: TimeInterval) { self.duration = duration }
    open class func defaultDuration() -> TimeInterval { duration }
    /// One of the three names, or an `NSValue` with a point.
    open class func setDefaultPosition(_ position: Any!) { if position is String || position is NSValue || position is CGPoint { self.position = position } }
    open class func defaultPosition() -> Any! { position }
}

/// What a view knows of its own toasts.
@MainActor
private final class Toasts: NSObject {
    struct Waiting { let toast: UIView, duration: TimeInterval, position: Any?, completion: ((Bool) -> Void)? }
    struct Shown { let toast: UIView, leaving: DispatchWorkItem, completion: ((Bool) -> Void)? }
    var shown: [Shown] = [], waiting: [Waiting] = []
    var activity: UIView?

    nonisolated(unsafe) private static var key = 0

    static func of(_ view: UIView) -> Toasts {
        if let known = objc_getAssociatedObject(view, &key) as? Toasts { return known }
        let new = Toasts()
        objc_setAssociatedObject(view, &key, new, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
        return new
    }
}

extension UIView {
    public func makeToast(_ message: String!) {
        makeToast(message, duration: CSToastManager.defaultDuration(), position: CSToastManager.defaultPosition(), style: nil)
    }

    public func makeToast(_ message: String!, duration: TimeInterval, position: Any!) { makeToast(message, duration: duration, position: position, style: nil) }

    public func makeToast(_ message: String!, duration: TimeInterval, position: Any!, style: CSToastStyle!) {
        guard let toast = toastView(forMessage: message, title: nil, image: nil, style: style) else { return }
        showToast(toast, duration: duration, position: position, completion: nil)
    }

    public func makeToast(_ message: String!, duration: TimeInterval, position: Any!, title: String!, image: UIImage!, style: CSToastStyle!, completion: ((Bool) -> Void)!) {
        guard let toast = toastView(forMessage: message, title: title, image: image, style: style) else { completion?(false); return }
        showToast(toast, duration: duration, position: position, completion: completion)
    }

    public func toastView(forMessage message: String!, title: String!, image: UIImage!, style: CSToastStyle!) -> UIView! {
        guard message != nil || title != nil || image != nil else { return nil }
        let style: CSToastStyle = style ?? CSToastManager.sharedStyle()
        let across = style.horizontalPadding, down = style.verticalPadding
        let toast = UIView()
        toast.autoresizingMask = [.flexibleLeftMargin, .flexibleRightMargin, .flexibleTopMargin, .flexibleBottomMargin]
        toast.backgroundColor = style.backgroundColor
        toast.layer.cornerRadius = style.cornerRadius
        if style.displayShadow {
            toast.layer.shadowColor = style.shadowColor?.cgColor
            toast.layer.shadowOpacity = Float(style.shadowOpacity)
            toast.layer.shadowRadius = style.shadowRadius
            toast.layer.shadowOffset = style.shadowOffset
        }
        var left = across, height: CGFloat = 0
        if let image {
            let picture = UIImageView(image: image)
            picture.contentMode = .scaleAspectFit
            picture.frame = CGRect(origin: CGPoint(x: across, y: down), size: style.imageSize)
            toast.addSubview(picture)
            left = picture.frame.maxX + across
            height = picture.frame.maxY
        }
        let room = CGSize(width: max(0, bounds.width * style.maxWidthPercentage - (image == nil ? 0 : style.imageSize.width)), height: bounds.height * style.maxHeightPercentage)
        var labels: [UILabel] = [], top = down, width: CGFloat = 0
        for (text, font, color, alignment, lines) in [(title, style.titleFont, style.titleColor, style.titleAlignment, style.titleNumberOfLines),
                                                      (message, style.messageFont, style.messageColor, style.messageAlignment, style.messageNumberOfLines)] {
            guard let text else { continue }
            let label = UILabel()
            label.text = text
            label.font = font
            label.textColor = color
            label.textAlignment = alignment
            label.numberOfLines = lines
            label.lineBreakMode = .byTruncatingTail
            let size = label.sizeThatFits(room)
            label.frame = CGRect(x: left, y: top, width: min(size.width.rounded(.up), room.width), height: min(size.height.rounded(.up), room.height))
            top = label.frame.maxY + down
            width = max(width, label.frame.width)
            toast.addSubview(label)
            labels.append(label)
        }
        // The text's place is as wide as the longest line, so that it can be at either side of it.
        for label in labels { label.frame.size.width = width }
        if let last = labels.last { height = max(height, last.frame.maxY) }
        if image != nil, labels.count == 1 { labels[0].frame.origin.y = max(down, (height + down - labels[0].frame.height) / 2) }
        toast.frame = CGRect(x: 0, y: 0, width: labels.isEmpty ? left : left + width + across, height: height + down)
        toast.accessibilityLabel = [title, message].compactMap { $0 }.joined(separator: " ")
        return toast
    }

    // MARK: Showing

    public func showToast(_ toast: UIView!) {
        showToast(toast, duration: CSToastManager.defaultDuration(), position: CSToastManager.defaultPosition(), completion: nil)
    }

    public func showToast(_ toast: UIView!, duration: TimeInterval, position: Any!, completion: ((Bool) -> Void)!) {
        guard let toast else { return }
        let toasts = Toasts.of(self)
        if CSToastManager.isQueueEnabled(), !toasts.shown.isEmpty {
            toasts.waiting.append(.init(toast: toast, duration: duration, position: position, completion: completion))
            return
        }
        toast.center = middle(of: toast, at: position)
        toast.alpha = 0
        if CSToastManager.isTapToDismissEnabled() {
            toast.addGestureRecognizer(ToastTap { [weak self, weak toast] in if let toast { self?.take(toast, byTap: true) } })
            toast.isUserInteractionEnabled = true
        }
        addSubview(toast)
        let leaving = DispatchWorkItem { [weak self, weak toast] in MainActor.assumeIsolated { if let toast { self?.take(toast, byTap: false) } } }
        toasts.shown.append(.init(toast: toast, leaving: leaving, completion: completion))
        let fade = CSToastManager.sharedStyle().fadeDuration
        UIView.animate(withDuration: fade, delay: 0, options: [.curveEaseOut, .allowUserInteraction]) { toast.alpha = 1 }
        DispatchQueue.main.asyncAfter(deadline: .now() + fade + duration, execute: leaving)
    }

    private func take(_ toast: UIView, byTap: Bool) {
        let toasts = Toasts.of(self)
        guard let index = toasts.shown.firstIndex(where: { $0.toast === toast }) else { return }
        let one = toasts.shown[index]
        one.leaving.cancel()
        UIView.animate(withDuration: CSToastManager.sharedStyle().fadeDuration, delay: 0, options: [.curveEaseIn, .beginFromCurrentState]) { toast.alpha = 0 } completion: { [weak self] _ in
            // Asked twice, it goes once.
            guard toasts.shown.contains(where: { $0.toast === toast }) else { return }
            toasts.shown.removeAll { $0.toast === toast }
            toast.removeFromSuperview()
            one.completion?(byTap)
            if let self, toasts.shown.isEmpty, !toasts.waiting.isEmpty {
                let next = toasts.waiting.removeFirst()
                showToast(next.toast, duration: next.duration, position: next.position, completion: next.completion)
            }
        }
    }

    public func hideToast() { hideToast(Toasts.of(self).shown.first?.toast) }
    public func hideToast(_ toast: UIView!) { if let toast { take(toast, byTap: false) } }
    public func hideAllToasts() { hideAllToasts(false, clearQueue: true) }
    public func hideAllToasts(_ includeActivity: Bool, clearQueue: Bool) {
        if clearQueue { clearToastQueue() }
        for one in Toasts.of(self).shown { take(one.toast, byTap: false) }
        if includeActivity { hideToastActivity() }
    }
    public func clearToastQueue() { Toasts.of(self).waiting.removeAll() }

    // MARK: Activity

    public func makeToastActivity(_ position: Any!) {
        let toasts = Toasts.of(self)
        guard toasts.activity == nil else { return }
        let style: CSToastStyle = CSToastManager.sharedStyle()
        let box = UIView(frame: CGRect(origin: .zero, size: style.activitySize))
        box.center = middle(of: box, at: position)
        box.backgroundColor = style.backgroundColor
        box.alpha = 0
        box.autoresizingMask = [.flexibleLeftMargin, .flexibleRightMargin, .flexibleTopMargin, .flexibleBottomMargin]
        box.layer.cornerRadius = style.cornerRadius
        let wheel = UIActivityIndicatorView(style: .large)
        wheel.color = .white
        wheel.center = CGPoint(x: box.bounds.midX, y: box.bounds.midY)
        box.addSubview(wheel)
        wheel.startAnimating()
        toasts.activity = box
        addSubview(box)
        UIView.animate(withDuration: style.fadeDuration, delay: 0, options: .curveEaseOut) { box.alpha = 1 }
    }

    public func hideToastActivity() {
        let toasts = Toasts.of(self)
        guard let box = toasts.activity else { return }
        toasts.activity = nil
        UIView.animate(withDuration: CSToastManager.sharedStyle().fadeDuration, delay: 0, options: [.curveEaseIn, .beginFromCurrentState]) { box.alpha = 0 } completion: { _ in box.removeFromSuperview() }
    }

    private func middle(of toast: UIView, at position: Any?) -> CGPoint {
        let edge = CSToastManager.sharedStyle().verticalPadding, half = toast.frame.height / 2
        if let point = (position as? NSValue)?.cgPointValue ?? position as? CGPoint { return point }
        let name = (position as? String)?.lowercased()
        if name == CSToastPositionTop.lowercased() { return CGPoint(x: bounds.midX, y: bounds.minY + half + edge + safeAreaInsets.top) }
        if name == CSToastPositionCenter.lowercased() { return CGPoint(x: bounds.midX, y: bounds.midY) }
        return CGPoint(x: bounds.midX, y: bounds.maxY - half - edge - safeAreaInsets.bottom)
    }
}

private final class ToastTap: UITapGestureRecognizer {
    init(_ act: @escaping @MainActor () -> Void) {
        super.init()
        addTarget { _ in act() }
    }
}

// The browser's version of JGProgressHUD, which is in Objective-C: a box over a view with something that
// moves, a text and details.
import UIKit

public enum JGProgressHUDPosition: UInt, Sendable { case center = 0, topLeft, topCenter, topRight, centerLeft, centerRight, bottomLeft, bottomCenter, bottomRight }
public enum JGProgressHUDStyle: UInt, Sendable { case extraLight = 0, light, dark }
public enum JGProgressHUDInteractionType: UInt, Sendable { case blockAllTouches = 0, blockTouchesOnHUDView, blockNoTouches }
public enum JGProgressHUDParallaxMode: UInt, Sendable { case device = 0, alwaysOn, alwaysOff }

@preconcurrency @MainActor
public protocol JGProgressHUDDelegate: NSObjectProtocol {
    func progressHUD(_ progressHUD: JGProgressHUD, willPresentIn view: UIView)
    func progressHUD(_ progressHUD: JGProgressHUD, didPresentIn view: UIView)
    func progressHUD(_ progressHUD: JGProgressHUD, willDismissFrom view: UIView)
    func progressHUD(_ progressHUD: JGProgressHUD, didDismissFrom view: UIView)
}

extension JGProgressHUDDelegate {
    public func progressHUD(_ progressHUD: JGProgressHUD, willPresentIn view: UIView) {}
    public func progressHUD(_ progressHUD: JGProgressHUD, didPresentIn view: UIView) {}
    public func progressHUD(_ progressHUD: JGProgressHUD, willDismissFrom view: UIView) {}
    public func progressHUD(_ progressHUD: JGProgressHUD, didDismissFrom view: UIView) {}
}

@preconcurrency @MainActor
open class JGProgressHUDShadow: NSObject {
    public let color: UIColor, offset: CGSize, radius: CGFloat, opacity: Float
    public init(color: UIColor, offset: CGSize, radius: CGFloat, opacity: Float) { (self.color, self.offset, self.radius, self.opacity) = (color, offset, radius, opacity) }
}

// MARK: Coming and going

@preconcurrency @MainActor
open class JGProgressHUDAnimation: NSObject {
    open internal(set) weak var progressHUD: JGProgressHUD?
    private var isShowing = false
    public override init() {}
    open func show() { isShowing = true }
    open func hide() { isShowing = false }
    open func animationFinished() { progressHUD?.didMove(isShown: isShowing) }
}

@preconcurrency @MainActor
open class JGProgressHUDFadeAnimation: JGProgressHUDAnimation {
    open var duration: TimeInterval = 0.4
    open var animationOptions: UIView.AnimationOptions = .curveEaseInOut

    open override func show() {
        super.show()
        progressHUD?.alpha = 0
        progressHUD?.isHidden = false
        UIView.animate(withDuration: duration, delay: 0, options: animationOptions) { self.progressHUD?.alpha = 1 } completion: { _ in self.animationFinished() }
    }

    open override func hide() {
        super.hide()
        UIView.animate(withDuration: duration, delay: 0, options: animationOptions.union(.beginFromCurrentState)) { self.progressHUD?.alpha = 0 } completion: { _ in self.animationFinished() }
    }
}

@preconcurrency @MainActor
open class JGProgressHUDFadeZoomAnimation: JGProgressHUDAnimation {
    open var shrinkAnimationDuaration: TimeInterval = 0.2
    open var expandAnimationDuaration: TimeInterval = 0.1
    open var expandScale = CGSize(width: 1.1, height: 1.1)
    private var small: CGAffineTransform { CGAffineTransform(scaleX: 0.1, y: 0.1) }
    private var big: CGAffineTransform { CGAffineTransform(scaleX: expandScale.width, y: expandScale.height) }

    open override func show() {
        super.show()
        guard let hud = progressHUD else { return }
        hud.alpha = 0
        hud.hudView.transform = small
        UIView.animate(withDuration: shrinkAnimationDuaration, delay: 0, options: .curveEaseOut) { [self] in
            hud.alpha = 1
            hud.hudView.transform = big
        } completion: { [self] _ in
            UIView.animate(withDuration: expandAnimationDuaration, delay: 0, options: .curveEaseIn) { hud.hudView.transform = .identity } completion: { _ in self.animationFinished() }
        }
    }

    open override func hide() {
        super.hide()
        guard let hud = progressHUD else { return }
        UIView.animate(withDuration: expandAnimationDuaration, delay: 0, options: .curveEaseOut) { hud.hudView.transform = self.big } completion: { [self] _ in
            UIView.animate(withDuration: shrinkAnimationDuaration, delay: 0, options: .curveEaseIn) {
                hud.alpha = 0
                hud.hudView.transform = self.small
            } completion: { _ in self.animationFinished() }
        }
    }
}

// MARK: The HUD

@preconcurrency @MainActor
open class JGProgressHUD: UIView {
    open var style: JGProgressHUDStyle { didSet { restyle() } }
    open private(set) weak var targetView: UIView?
    open weak var delegate: (any JGProgressHUDDelegate)?
    public let hudView = UIView()
    open var contentView: UIView { blur.contentView }
    public let textLabel = UILabel(), detailTextLabel = UILabel()
    open var indicatorView: JGProgressHUDIndicatorView? = JGProgressHUDIndeterminateIndicatorView() {
        didSet {
            guard indicatorView !== oldValue else { return }
            oldValue?.removeFromSuperview()
            if let indicatorView {
                contentView.addSubview(indicatorView)
                indicatorView.setUpFor(style, vibrancyEnabled: vibrancyEnabled)
            }
            setNeedsLayout()
            layOutAnimated()
        }
    }
    open var shadow: JGProgressHUDShadow? {
        didSet {
            hudView.layer.shadowColor = shadow?.color.cgColor
            hudView.layer.shadowOffset = shadow?.offset ?? .zero
            hudView.layer.shadowRadius = shadow?.radius ?? 0
            hudView.layer.shadowOpacity = shadow?.opacity ?? 0
        }
    }
    open var position = JGProgressHUDPosition.center { didSet { setNeedsLayout() } }
    open var animation: JGProgressHUDAnimation = JGProgressHUDFadeAnimation() { didSet { animation.progressHUD = self } }
    open var interactionType = JGProgressHUDInteractionType.blockAllTouches
    open var parallaxMode = JGProgressHUDParallaxMode.device
    open var square = false { didSet { setNeedsLayout() } }
    open var vibrancyEnabled = false
    open var cornerRadius: CGFloat = 10 { didSet { restyle() } }
    open var contentInsets = UIEdgeInsets(top: 20, left: 20, bottom: 20, right: 20) { didSet { setNeedsLayout() } }
    open var marginInsets: UIEdgeInsets { get { layoutMargins } set { layoutMargins = newValue } }
    open var layoutChangeAnimationDuration: TimeInterval = 0.3
    open var isVisible: Bool { targetView != nil && !isLeaving }
    open var progress: Float { get { indicatorView?.progress ?? 0 } set { setProgress(newValue, animated: false) } }
    open func setProgress(_ progress: Float, animated: Bool) { indicatorView?.setProgress(min(max(progress, 0), 1), animated: animated) }
    open var minimumDisplayTime: TimeInterval = 0
    open var voiceOverEnabled = true
    open var tapOnHUDViewBlock: ((JGProgressHUD) -> Void)?
    open var tapOutsideBlock: ((JGProgressHUD) -> Void)?

    private let blur = UIVisualEffectView(effect: nil)
    private var isLeaving = false, shownAt: Date?, afterwards: [() -> Void] = [], isAutomatic = false
    private var generation = 0

    public init(style: JGProgressHUDStyle) {
        self.style = style
        super.init(frame: .zero)
        setUp()
    }

    public convenience init(automaticStyle: ()) {
        self.init(style: UITraitCollection.current.userInterfaceStyle == .dark ? .dark : .extraLight)
        isAutomatic = true
    }

    open class func withAutomaticStyle() -> JGProgressHUD { JGProgressHUD(automaticStyle: ()) }

    public required init?(coder: NSCoder) {
        style = .extraLight
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        layoutMargins = UIEdgeInsets(top: 20, left: 20, bottom: 20, right: 20)
        blur.clipsToBounds = true
        addSubview(hudView)
        hudView.addSubview(blur)
        textLabel.font = .boldSystemFont(ofSize: 17)
        detailTextLabel.font = .systemFont(ofSize: 14)
        for label in [textLabel, detailTextLabel] {
            label.numberOfLines = 0
            label.textAlignment = .center
            contentView.addSubview(label)
        }
        if let indicatorView { contentView.addSubview(indicatorView) }
        animation.progressHUD = self
        let tap = UITapGestureRecognizer()
        tap.cancelsTouchesInView = false
        tap.addTarget { [weak self] tap in
            guard let self else { return }
            if hudView.bounds.contains(tap.location(in: hudView)) { tapOnHUDViewBlock?(self) } else { tapOutsideBlock?(self) }
        }
        addGestureRecognizer(tap)
        restyle()
    }

    private func restyle() {
        let ink: UIColor = style == .dark ? .white : .black
        blur.effect = UIBlurEffect(style: style == .dark ? .dark : style == .light ? .light : .extraLight)
        blur.layer.cornerRadius = cornerRadius
        textLabel.textColor = ink
        detailTextLabel.textColor = ink
        indicatorView?.setUpFor(style, vibrancyEnabled: vibrancyEnabled)
        setNeedsLayout()
    }

    open override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        if isAutomatic { style = traitCollection.userInterfaceStyle == .dark ? .dark : .extraLight }
    }

    private func layOutAnimated() {
        guard isVisible else { return }
        UIView.animate(withDuration: layoutChangeAnimationDuration) { self.layoutIfNeeded() }
    }

    open override func layoutSubviews() {
        super.layoutSubviews()
        let room = CGRect(x: layoutMargins.left, y: layoutMargins.top, width: max(0, bounds.width - layoutMargins.left - layoutMargins.right), height: max(0, bounds.height - layoutMargins.top - layoutMargins.bottom))
        let widest = max(0, min(room.width, 340) - contentInsets.left - contentInsets.right)
        func size(_ label: UILabel) -> CGSize {
            guard !(label.text ?? "").isEmpty else { return .zero }
            let size = label.sizeThatFits(CGSize(width: widest, height: room.height))
            return CGSize(width: min(widest, size.width.rounded(.up)), height: size.height.rounded(.up))
        }
        let parts: [(UIView, CGSize)] = ((indicatorView.map { [($0 as UIView, $0.intrinsicContentSize)] } ?? []) + [(textLabel, size(textLabel)), (detailTextLabel, size(detailTextLabel))]).filter { $0.1.height > 0 }
        let gap: CGFloat = 8
        var inner = CGSize(width: parts.map(\.1.width).max() ?? 0, height: parts.reduce(0) { $0 + $1.1.height } + gap * CGFloat(max(0, parts.count - 1)))
        var top = contentInsets.top
        let tall = inner.height
        if square { inner = CGSize(width: max(inner.width, inner.height), height: max(inner.width, inner.height)) }
        top += (inner.height - tall) / 2
        let whole = CGSize(width: inner.width + contentInsets.left + contentInsets.right, height: inner.height + contentInsets.top + contentInsets.bottom)
        for (view, size) in parts {
            view.frame = CGRect(x: contentInsets.left + (inner.width - size.width) / 2, y: top, width: size.width, height: size.height)
            top += size.height + gap
        }
        var middle = CGPoint(x: room.midX, y: room.midY)
        switch position {
        case .topLeft, .centerLeft, .bottomLeft: middle.x = room.minX + whole.width / 2
        case .topRight, .centerRight, .bottomRight: middle.x = room.maxX - whole.width / 2
        default: break
        }
        switch position {
        case .topLeft, .topCenter, .topRight: middle.y = room.minY + whole.height / 2
        case .bottomLeft, .bottomCenter, .bottomRight: middle.y = room.maxY - whole.height / 2
        default: break
        }
        hudView.bounds = CGRect(origin: .zero, size: whole)
        hudView.center = CGPoint(x: middle.x.rounded(), y: middle.y.rounded())
        blur.frame = hudView.bounds
        hudView.layer.shadowPath = UIBezierPath(roundedRect: hudView.bounds, cornerRadius: cornerRadius).cgPath
    }

    open override func point(inside point: CGPoint, with event: UIEvent?) -> Bool {
        switch interactionType {
        case .blockAllTouches: super.point(inside: point, with: event)
        case .blockTouchesOnHUDView: hudView.frame.contains(point)
        case .blockNoTouches: false
        }
    }

    // MARK: Showing

    open func show(in view: UIView) { show(in: view, animated: true) }

    open func show(in view: UIView, animated: Bool) {
        generation += 1
        if isLeaving { finishLeaving() }
        guard targetView == nil else { return }
        targetView = view
        frame = view.bounds
        view.addSubview(self)
        shownAt = Date()
        layoutIfNeeded()
        delegate?.progressHUD(self, willPresentIn: view)
        guard animated else {
            alpha = 1
            return didMove(isShown: true)
        }
        animation.show()
    }

    open func show(in view: UIView, animated: Bool, afterDelay delay: TimeInterval) {
        generation += 1
        let now = generation
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [self] in if now == generation { show(in: view, animated: animated) } }
    }

    open func dismiss() { dismiss(animated: true) }

    open func dismiss(animated: Bool) {
        // One that is still to come doesn't.
        generation += 1
        guard let view = targetView, !isLeaving else { return }
        if minimumDisplayTime > 0, let shownAt {
            let left = minimumDisplayTime - Date().timeIntervalSince(shownAt)
            if left > 0 { return dismiss(afterDelay: left, animated: animated) }
        }
        isLeaving = true
        delegate?.progressHUD(self, willDismissFrom: view)
        if animated { animation.hide() } else { finishLeaving() }
    }

    open func dismiss(afterDelay delay: TimeInterval) { dismiss(afterDelay: delay, animated: true) }
    open func dismiss(afterDelay delay: TimeInterval, animated: Bool) { dismiss(afterDelay: delay, animated: animated, completion: nil) }
    open func dismiss(afterDelay delay: TimeInterval, animated: Bool, completion dismissCompletion: (() -> Void)? = nil) {
        if let dismissCompletion { perform(afterDismiss: dismissCompletion) }
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) { [self] in dismiss(animated: animated) }
    }

    open func perform(afterDismiss dismissCompletion: @escaping () -> Void) { afterwards.append(dismissCompletion) }

    func didMove(isShown: Bool) {
        if !isShown { return finishLeaving() }
        if let targetView, !isLeaving { delegate?.progressHUD(self, didPresentIn: targetView) }
    }

    private func finishLeaving() {
        guard isLeaving, let view = targetView else { return }
        isLeaving = false
        targetView = nil
        removeFromSuperview()
        delegate?.progressHUD(self, didDismissFrom: view)
        let all = afterwards
        afterwards = []
        for one in all { one() }
    }

    open class func allProgressHUDs(in view: UIView) -> [JGProgressHUD] { view.subviews.compactMap { $0 as? JGProgressHUD } }
    open class func allProgressHUDs(inViewHierarchy view: UIView) -> [JGProgressHUD] { allProgressHUDs(in: view) + view.subviews.flatMap { allProgressHUDs(inViewHierarchy: $0) } }
}

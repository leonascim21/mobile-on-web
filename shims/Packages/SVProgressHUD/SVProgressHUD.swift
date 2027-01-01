// The browser's version of SVProgressHUD, which is in Objective-C: one HUD over the front window, with a
// spinner, a progress ring or an image, and a text.
import UIKit

public enum SVProgressHUDStyle: Int, Sendable { case light = 0, dark, custom, automatic }
public enum SVProgressHUDMaskType: UInt, Sendable { case none = 1, clear, black, gradient, custom }
public enum SVProgressHUDAnimationType: UInt, Sendable { case flat = 0, native }

public typealias SVProgressHUDShowCompletion = () -> Void
public typealias SVProgressHUDDismissCompletion = () -> Void

public let SVProgressHUDStatusUserInfoKey = "SVProgressHUDStatusUserInfoKey"

extension Notification.Name {
    public static let SVProgressHUDDidReceiveTouchEvent = Notification.Name("SVProgressHUDDidReceiveTouchEventNotification")
    public static let SVProgressHUDDidTouchDownInside = Notification.Name("SVProgressHUDDidTouchDownInsideNotification")
    public static let SVProgressHUDWillDisappear = Notification.Name("SVProgressHUDWillDisappearNotification")
    public static let SVProgressHUDDidDisappear = Notification.Name("SVProgressHUDDidDisappearNotification")
    public static let SVProgressHUDWillAppear = Notification.Name("SVProgressHUDWillAppearNotification")
    public static let SVProgressHUDDidAppear = Notification.Name("SVProgressHUDDidAppearNotification")
}

@preconcurrency @MainActor
open class SVProgressHUD: UIView {
    private static let shared = SVProgressHUD(frame: .zero)

    // MARK: Look

    open var defaultStyle = SVProgressHUDStyle.automatic { didSet { restyle() } }
    open var defaultMaskType = SVProgressHUDMaskType.none { didSet { restyle() } }
    open var defaultAnimationType = SVProgressHUDAnimationType.flat { didSet { restyle() } }
    open var containerView: UIView?
    open var minimumSize = CGSize.zero { didSet { setNeedsLayout() } }
    open var ringThickness: CGFloat = 2 { didSet { restyle() } }
    open var ringRadius: CGFloat = 18 { didSet { restyle() } }
    open var ringNoTextRadius: CGFloat = 24 { didSet { restyle() } }
    open var cornerRadius: CGFloat = 14 { didSet { restyle() } }
    open var font = UIFont.preferredFont(forTextStyle: .subheadline) { didSet { restyle() } }
    open var foregroundColor = UIColor.black { didSet { restyle() } }
    open var foregroundImageColor: UIColor? { didSet { restyle() } }
    open var backgroundLayerColor = UIColor(white: 0, alpha: 0.4) { didSet { restyle() } }
    open var imageViewSize = CGSize(width: 28, height: 28) { didSet { setNeedsLayout() } }
    open var shouldTintImages = true { didSet { restyle() } }
    open var infoImage = UIImage(systemName: "info.circle") ?? UIImage()
    open var successImage = UIImage(systemName: "checkmark") ?? UIImage()
    open var errorImage = UIImage(systemName: "xmark") ?? UIImage()
    /// Only app extensions use it.
    open var viewForExtension = UIView()
    open var graceTimeInterval: TimeInterval = 0
    open var minimumDismissTimeInterval: TimeInterval = 5
    open var maximumDismissTimeInterval: TimeInterval = .greatestFiniteMagnitude
    open var offsetFromCenter = UIOffset.zero { didSet { setNeedsLayout() } }
    open var fadeInAnimationDuration: TimeInterval = 0.15
    open var fadeOutAnimationDuration: TimeInterval = 0.15
    open var maxSupportedWindowLevel = UIWindow.Level.normal
    /// A browser can't do either.
    open var hapticsEnabled = false
    open var motionEffectEnabled = true

    open class var imageBundle: Bundle { .main }

    /// The colour of the HUD, not of the view, which covers the whole container.
    open override var backgroundColor: UIColor? {
        get { hudColor }
        set { hudColor = newValue ?? .white; restyle() }
    }
    private var hudColor = UIColor.white
    private var customBlur: UIBlurEffect?

    // MARK: Parts

    private let hud = UIVisualEffectView(effect: nil), dimmer = Dimmer(), label = UILabel(), picture = UIImageView()
    private let spinner = SpinningRing(), wheel = UIActivityIndicatorView(style: .large), track = Ring(), ring = Ring()

    private enum Content { case activity, progress(Float), image(UIImage) }
    private var content = Content.activity
    private var status: String?
    /// How often `show()` was called for `popActivity()` to count back.
    private var activities = 0
    private var isShown = false
    private var showing: DispatchWorkItem?, leaving: DispatchWorkItem?
    /// Goes up when the HUD is shown again, so that a fade that is still running doesn't take it away.
    private var generation = 0

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        accessibilityIdentifier = "SVProgressHUD"
        hud.clipsToBounds = true
        label.numberOfLines = 0
        label.textAlignment = .center
        picture.contentMode = .scaleAspectFit
        addSubview(dimmer)
        addSubview(hud)
        for view in [label, picture, spinner, wheel, track, ring] { hud.contentView.addSubview(view) }
        for name in [UIResponder.keyboardWillShowNotification, UIResponder.keyboardWillHideNotification] {
            NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) { [weak self] note in
                let frame = (note.userInfo?[UIResponder.keyboardFrameEndUserInfoKey] as? NSValue)?.cgRectValue ?? .zero
                MainActor.assumeIsolated {
                    guard let self else { return }
                    self.keyboard = name == UIResponder.keyboardWillShowNotification ? frame.height : 0
                    UIView.animate(withDuration: 0.25) { self.setNeedsLayout(); self.layoutIfNeeded() }
                }
            }
        }
        restyle()
    }

    private var keyboard: CGFloat = 0

    private var isDark: Bool { defaultStyle == .dark || (defaultStyle == .automatic && traitCollection.userInterfaceStyle == .dark) }

    private func restyle() {
        let ink = defaultStyle == .custom ? foregroundColor : isDark ? .white : .black
        if defaultStyle == .custom {
            hud.effect = customBlur
            hud.backgroundColor = hudColor
        } else {
            hud.effect = UIBlurEffect(style: isDark ? .dark : .light)
            hud.backgroundColor = (isDark ? UIColor.black : .white).withAlphaComponent(0.6)
        }
        hud.layer.cornerRadius = cornerRadius
        label.font = font
        label.textColor = ink
        picture.tintColor = foregroundImageColor ?? ink
        wheel.color = ink
        for one in [ring, track] { one.thickness = ringThickness }
        spinner.thickness = ringThickness
        spinner.color = ink
        ring.color = ink
        track.color = ink.withAlphaComponent(0.1)
        dimmer.kind = defaultMaskType
        dimmer.color = defaultMaskType == .custom ? backgroundLayerColor : UIColor(white: 0, alpha: 0.4)
        if case .image(let image) = content { picture.image = shouldTintImages ? image.withRenderingMode(.alwaysTemplate) : image }
        setNeedsLayout()
    }

    open override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        restyle()
    }

    open override func layoutSubviews() {
        super.layoutSubviews()
        let gap: CGFloat = 12, hasText = !(status ?? "").isEmpty
        let radius = hasText ? ringRadius : ringNoTextRadius
        var above = CGSize.zero
        switch content {
        case .image: above = imageViewSize
        case .activity where defaultAnimationType == .native: above = wheel.sizeThatFits(.zero)
        default: above = CGSize(width: 2 * radius + ringThickness, height: 2 * radius + ringThickness)
        }
        let text = hasText ? label.sizeThatFits(CGSize(width: 200, height: 300)) : .zero
        let inner = CGSize(width: max(above.width, text.width.rounded(.up)), height: above.height + (hasText && above.height > 0 ? 8 : 0) + min(300, text.height.rounded(.up)))
        let size = CGSize(width: max(minimumSize.width, inner.width + 2 * gap), height: max(minimumSize.height, inner.height + 2 * gap))
        dimmer.frame = bounds
        hud.bounds = CGRect(origin: .zero, size: size)
        // A little above the middle, as in the library.
        hud.center = CGPoint(x: bounds.midX + offsetFromCenter.horizontal, y: ((bounds.height - keyboard) * 0.45 + offsetFromCenter.vertical).rounded())
        dimmer.middle = hud.center
        let top = ((size.height - inner.height) / 2).rounded()
        let place = CGRect(x: (size.width - above.width) / 2, y: top, width: above.width, height: above.height)
        for view in [picture, spinner, wheel, track, ring] { view.frame = place }
        label.frame = CGRect(x: gap, y: top + inner.height - text.height, width: size.width - 2 * gap, height: text.height)
    }

    open override func point(inside point: CGPoint, with event: UIEvent?) -> Bool { defaultMaskType != .none && isShown }

    open override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent?) {
        NotificationCenter.default.post(name: .SVProgressHUDDidReceiveTouchEvent, object: self, userInfo: info)
        if let touch = touches.first, hud.frame.contains(touch.location(in: self)) {
            NotificationCenter.default.post(name: .SVProgressHUDDidTouchDownInside, object: self, userInfo: info)
        }
    }

    private var info: [AnyHashable: Any]? { status.map { [SVProgressHUDStatusUserInfoKey: $0] } }

    // MARK: Showing

    /// Over everything in the front window, unless the app chose a view for it.
    private var place: UIView? {
        if let containerView { return containerView }
        let windows = UIApplication.shared.windows.filter { !$0.isHidden && $0.alpha > 0 && $0.windowLevel >= .normal && $0.windowLevel <= maxSupportedWindowLevel }
        return windows.last { $0.isKeyWindow } ?? windows.last
    }

    private func present(_ content: Content, status: String?, for duration: TimeInterval? = nil) {
        self.content = content
        self.status = status
        generation += 1
        leaving?.cancel()
        label.text = status
        // Each image and text is read out once, as the library asks VoiceOver to.
        accessibilityLabel = status
        var isActivity = false, isProgress = false
        switch content {
        case .activity: isActivity = true
        case .progress(let done):
            isProgress = true
            ring.end = CGFloat(min(max(done, 0), 1))
            activities = max(activities, 1)
        case .image: activities = 0
        }
        spinner.isTurning = isActivity && defaultAnimationType == .flat
        if isActivity && defaultAnimationType == .native { wheel.startAnimating() } else { wheel.stopAnimating() }
        track.isHidden = !isProgress
        ring.isHidden = !isProgress
        picture.isHidden = isActivity || isProgress
        restyle()
        if let place, superview !== place || place.subviews.last !== self {
            frame = place.bounds
            place.addSubview(self)
        }
        // Entering a window can bring the app's `appearance()`.
        layoutIfNeeded()
        if !isShown, showing == nil {
            if graceTimeInterval > 0, duration == nil {
                alpha = 0
                let wait = DispatchWorkItem { [weak self] in MainActor.assumeIsolated { self?.appear() } }
                showing = wait
                DispatchQueue.main.asyncAfter(deadline: .now() + graceTimeInterval, execute: wait)
            } else {
                appear()
            }
        } else if isShown {
            alpha = 1
            hud.transform = .identity
        }
        if let duration {
            showing?.cancel()
            if !isShown { appear() }
            let leave = DispatchWorkItem { [weak self] in MainActor.assumeIsolated { self?.disappear(nil) } }
            leaving = leave
            DispatchQueue.main.asyncAfter(deadline: .now() + min(duration, 86_400), execute: leave)
        }
    }

    private func appear() {
        showing = nil
        isShown = true
        let now = generation
        NotificationCenter.default.post(name: .SVProgressHUDWillAppear, object: self, userInfo: info)
        UIView.performWithoutAnimation { alpha = 0; hud.transform = CGAffineTransform(scaleX: 1 / 1.5, y: 1 / 1.5) }
        UIView.animate(withDuration: fadeInAnimationDuration, delay: 0, options: .curveEaseIn) { [self] in
            alpha = 1
            hud.transform = .identity
        } completion: { [weak self] _ in
            guard let self, now <= generation, isShown else { return }
            NotificationCenter.default.post(name: .SVProgressHUDDidAppear, object: self, userInfo: info)
        }
    }

    private func disappear(_ completion: SVProgressHUDDismissCompletion?) {
        activities = 0
        showing?.cancel()
        showing = nil
        leaving?.cancel()
        guard superview != nil, isShown else {
            removeFromSuperview()
            completion?()
            return
        }
        NotificationCenter.default.post(name: .SVProgressHUDWillDisappear, object: self, userInfo: info)
        isShown = false
        let now = generation
        UIView.animate(withDuration: fadeOutAnimationDuration, delay: 0, options: .curveEaseOut) { [self] in
            alpha = 0
            hud.transform = CGAffineTransform(scaleX: 1 / 1.3, y: 1 / 1.3)
        } completion: { [weak self] _ in
            if let self, now == generation {
                let told = info
                removeFromSuperview()
                spinner.isTurning = false
                wheel.stopAnimating()
                status = nil
                NotificationCenter.default.post(name: .SVProgressHUDDidDisappear, object: self, userInfo: told)
            }
            completion?()
        }
    }

    // MARK: What apps call

    open class func setDefaultStyle(_ style: SVProgressHUDStyle) { shared.defaultStyle = style }
    open class func setDefaultMaskType(_ maskType: SVProgressHUDMaskType) { shared.defaultMaskType = maskType }
    open class func setDefaultAnimationType(_ type: SVProgressHUDAnimationType) { shared.defaultAnimationType = type }
    open class func setContainerView(_ containerView: UIView?) { shared.containerView = containerView }
    open class func setMinimumSize(_ minimumSize: CGSize) { shared.minimumSize = minimumSize }
    open class func setRingThickness(_ ringThickness: CGFloat) { shared.ringThickness = ringThickness }
    open class func setRingRadius(_ radius: CGFloat) { shared.ringRadius = radius }
    open class func setRingNoTextRadius(_ radius: CGFloat) { shared.ringNoTextRadius = radius }
    open class func setCornerRadius(_ cornerRadius: CGFloat) { shared.cornerRadius = cornerRadius }
    open class func setBorderColor(_ color: UIColor) { shared.hud.layer.borderColor = color.cgColor }
    open class func setBorderWidth(_ width: CGFloat) { shared.hud.layer.borderWidth = width }
    open class func setFont(_ font: UIFont) { shared.font = font }
    open class func setForegroundColor(_ color: UIColor) { shared.foregroundColor = color; setDefaultStyle(.custom) }
    open class func setForegroundImageColor(_ color: UIColor?) { shared.foregroundImageColor = color; setDefaultStyle(.custom) }
    open class func setBackgroundColor(_ color: UIColor) { shared.hudColor = color; setDefaultStyle(.custom) }
    open class func setHudViewCustomBlurEffect(_ blurEffect: UIBlurEffect?) { shared.customBlur = blurEffect; setDefaultStyle(.custom) }
    open class func setBackgroundLayerColor(_ color: UIColor) { shared.backgroundLayerColor = color }
    open class func setImageViewSize(_ size: CGSize) { shared.imageViewSize = size }
    open class func setShouldTintImages(_ shouldTintImages: Bool) { shared.shouldTintImages = shouldTintImages }
    open class func setInfoImage(_ image: UIImage) { shared.infoImage = image }
    open class func setSuccessImage(_ image: UIImage) { shared.successImage = image }
    open class func setErrorImage(_ image: UIImage) { shared.errorImage = image }
    open class func setViewForExtension(_ view: UIView) { shared.viewForExtension = view }
    open class func setGraceTimeInterval(_ interval: TimeInterval) { shared.graceTimeInterval = interval }
    open class func setMinimumDismissTimeInterval(_ interval: TimeInterval) { shared.minimumDismissTimeInterval = interval }
    open class func setMaximumDismissTimeInterval(_ interval: TimeInterval) { shared.maximumDismissTimeInterval = interval }
    open class func setFadeInAnimationDuration(_ duration: TimeInterval) { shared.fadeInAnimationDuration = duration }
    open class func setFadeOutAnimationDuration(_ duration: TimeInterval) { shared.fadeOutAnimationDuration = duration }
    open class func setMaxSupportedWindowLevel(_ windowLevel: UIWindow.Level) { shared.maxSupportedWindowLevel = windowLevel }
    open class func setHapticsEnabled(_ hapticsEnabled: Bool) { shared.hapticsEnabled = hapticsEnabled }
    open class func setMotionEffectEnabled(_ motionEffectEnabled: Bool) { shared.motionEffectEnabled = motionEffectEnabled }

    open class func show() { show(withStatus: nil) }
    open class func show(withStatus status: String?) {
        shared.activities += 1
        shared.present(.activity, status: status)
    }
    open class func showProgress(_ progress: Float) { showProgress(progress, status: nil) }
    open class func showProgress(_ progress: Float, status: String?) {
        if progress < 0 { show(withStatus: status) } else { shared.present(.progress(progress), status: status) }
    }
    open class func setStatus(_ status: String?) {
        shared.status = status
        shared.label.text = status
        shared.setNeedsLayout()
    }
    open class func showInfo(withStatus status: String?) { show(shared.infoImage, status: status) }
    open class func showSuccess(withStatus status: String?) { show(shared.successImage, status: status) }
    open class func showError(withStatus status: String?) { show(shared.errorImage, status: status) }
    open class func show(_ image: UIImage, status: String?) { shared.present(.image(image), status: status, for: displayDuration(for: status)) }

    open class func setOffsetFromCenter(_ offset: UIOffset) { shared.offsetFromCenter = offset }
    open class func resetOffsetFromCenter() { setOffsetFromCenter(.zero) }

    open class func popActivity() {
        if shared.activities > 0 { shared.activities -= 1 }
        if shared.activities == 0 { dismiss() }
    }
    open class func dismiss() { dismiss(withDelay: 0, completion: nil) }
    open class func dismiss(completion: SVProgressHUDDismissCompletion?) { dismiss(withDelay: 0, completion: completion) }
    open class func dismiss(withDelay delay: TimeInterval) { dismiss(withDelay: delay, completion: nil) }
    open class func dismiss(withDelay delay: TimeInterval, completion: SVProgressHUDDismissCompletion?) {
        guard delay > 0 else { return shared.disappear(completion) }
        let now = shared.generation
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            // Something new to show stays.
            if now == shared.generation { shared.disappear(completion) }
        }
    }
    @discardableResult open class func isVisible() -> Bool { shared.isShown && shared.superview != nil }
    @discardableResult open class func displayDuration(for string: String?) -> TimeInterval {
        min(max(Double(string?.count ?? 0) * 0.06 + 0.5, shared.minimumDismissTimeInterval), shared.maximumDismissTimeInterval)
    }
}

/// What is behind the HUD: nothing, one colour, or a shade that is darkest at the edges.
private final class Dimmer: UIView {
    var kind = SVProgressHUDMaskType.none { didSet { refresh() } }
    var color = UIColor.clear { didSet { refresh() } }
    var middle = CGPoint.zero { didSet { if middle != oldValue { place() } } }
    private let shade = CAGradientLayer()

    override init(frame: CGRect) {
        super.init(frame: frame)
        isUserInteractionEnabled = false
        shade.type = .radial
        shade.colors = [UIColor(white: 0, alpha: 0).cgColor, UIColor(white: 0, alpha: 0.75).cgColor]
        layer.addSublayer(shade)
    }

    required init?(coder: NSCoder) { nil }

    private func refresh() {
        backgroundColor = kind == .black || kind == .custom ? color : .clear
        shade.isHidden = kind != .gradient
        place()
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        place()
    }

    private func place() {
        guard !shade.isHidden, bounds.width > 0, bounds.height > 0 else { return }
        shade.frame = bounds
        let start = CGPoint(x: middle.x / bounds.width, y: middle.y / bounds.height), radius = max(bounds.width, bounds.height)
        shade.startPoint = start
        shade.endPoint = CGPoint(x: start.x + radius / bounds.width, y: start.y + radius / bounds.height)
    }
}

/// A circle, or as much of it as `end` says, from the top.
private final class Ring: UIView {
    var thickness: CGFloat = 2 { didSet { line.lineWidth = thickness; draw() } }
    var color = UIColor.black { didSet { line.strokeColor = color.cgColor } }
    var end: CGFloat = 1 { didSet { line.strokeEnd = end } }
    let line = CAShapeLayer()

    override init(frame: CGRect) {
        super.init(frame: frame)
        line.fillColor = nil
        line.lineCap = .round
        layer.addSublayer(line)
    }

    required init?(coder: NSCoder) { nil }

    override func layoutSubviews() {
        super.layoutSubviews()
        draw()
    }

    private func draw() {
        line.frame = bounds
        line.path = UIBezierPath(arcCenter: CGPoint(x: bounds.midX, y: bounds.midY), radius: max(0, (min(bounds.width, bounds.height) - thickness) / 2),
                                 startAngle: -.pi / 2, endAngle: 1.5 * .pi, clockwise: true).cgPath
    }
}

/// A ring that fades out along the way and goes round.
private final class SpinningRing: UIView {
    var thickness: CGFloat = 2 { didSet { setNeedsLayout() } }
    var color = UIColor.black { didSet { fade.colors = [color.withAlphaComponent(0).cgColor, color.cgColor] } }
    var isTurning = false {
        didSet {
            isHidden = !isTurning
            guard isTurning != oldValue else { return }
            if isTurning { turn() } else { fade.removeAnimation(forKey: "turn") }
        }
    }
    private let fade = CAGradientLayer(), ring = CAShapeLayer()

    override init(frame: CGRect) {
        super.init(frame: frame)
        isHidden = true
        fade.type = .conic
        fade.startPoint = CGPoint(x: 0.5, y: 0.5)
        fade.endPoint = CGPoint(x: 0.5, y: 0)
        ring.fillColor = nil
        ring.strokeColor = UIColor.black.cgColor
        fade.mask = ring
        layer.addSublayer(fade)
    }

    required init?(coder: NSCoder) { nil }

    override func layoutSubviews() {
        super.layoutSubviews()
        fade.bounds = CGRect(origin: .zero, size: bounds.size)
        fade.position = CGPoint(x: bounds.midX, y: bounds.midY)
        ring.frame = fade.bounds
        ring.lineWidth = thickness
        ring.path = UIBezierPath(ovalIn: fade.bounds.insetBy(dx: thickness / 2, dy: thickness / 2)).cgPath
    }

    override func didMoveToWindow() {
        super.didMoveToWindow()
        if window != nil, isTurning { turn() }
    }

    private func turn() {
        let turn = CABasicAnimation(keyPath: "transform.rotation.z")
        turn.fromValue = 0
        turn.toValue = 2 * Double.pi
        turn.duration = 1
        turn.repeatCount = .infinity
        turn.isRemovedOnCompletion = false
        fade.add(turn, forKey: "turn")
    }
}

// The browser's version of MBProgressHUD, which is in Objective-C: a box in the middle of a view, with
// something that moves, a text, details and a button.
import UIKit

public let MBProgressMaxOffset: CGFloat = 1_000_000

public enum MBProgressHUDMode: Int, Sendable { case indeterminate = 0, determinate, determinateHorizontalBar, annularDeterminate, customView, text }
public enum MBProgressHUDAnimation: Int, Sendable { case fade = 0, zoom, zoomOut, zoomIn }
public enum MBProgressHUDBackgroundStyle: Int, Sendable { case solidColor = 0, blur }

public typealias MBProgressHUDCompletionBlock = () -> Void

@preconcurrency @MainActor
public protocol MBProgressHUDDelegate: NSObjectProtocol {
    func hudWasHidden(_ hud: MBProgressHUD)
}

extension MBProgressHUDDelegate {
    public func hudWasHidden(_ hud: MBProgressHUD) {}
}

@preconcurrency @MainActor
open class MBProgressHUD: UIView {
    open weak var delegate: (any MBProgressHUDDelegate)?
    open var completionBlock: MBProgressHUDCompletionBlock?
    open var graceTime: TimeInterval = 0
    open var minShowTime: TimeInterval = 0
    open var removeFromSuperViewOnHide = false
    open var mode = MBProgressHUDMode.indeterminate { didSet { if mode != oldValue { placeIndicator() } } }
    open var contentColor: UIColor? = UIColor.label.withAlphaComponent(0.7) { didSet { recolor() } }
    open var animationType = MBProgressHUDAnimation.fade
    open var offset = CGPoint.zero { didSet { place() } }
    open var margin: CGFloat = 20 { didSet { place() } }
    open var minSize = CGSize.zero { didSet { place() } }
    open var isSquare = false { didSet { place() } }
    /// Nothing here knows how the computer or phone is held.
    open var areDefaultMotionEffectsEnabled = false
    open var progress: Float = 0 { didSet { showProgress() } }
    open var progressObject: Progress? { didSet { if progressObject !== oldValue { follow() } } }
    open var customView: UIView? { didSet { if customView !== oldValue, mode == .customView { placeIndicator() } } }

    public let bezelView = MBBackgroundView(), backgroundView = MBBackgroundView()
    public let label: UILabel = HUDLabel(), detailsLabel: UILabel = HUDLabel(), button: UIButton = HUDButton(type: .custom)

    private let stack = UIStackView()
    private var indicator: UIView?
    private var places: [NSLayoutConstraint] = []
    private var isFinished = true
    private var shownAt: Date?
    private var grace: DispatchWorkItem?, later: DispatchWorkItem?
    /// Goes up with each showing and hiding, so that an old fade's end does nothing.
    private var generation = 0

    // MARK: Making one

    @discardableResult
    open class func showAdded(to view: UIView, animated: Bool) -> MBProgressHUD {
        let hud = MBProgressHUD(view: view)
        hud.removeFromSuperViewOnHide = true
        view.addSubview(hud)
        hud.show(animated: animated)
        return hud
    }

    @discardableResult
    open class func hide(for view: UIView, animated: Bool) -> Bool {
        guard let hud = forView(view) else { return false }
        hud.removeFromSuperViewOnHide = true
        hud.hide(animated: animated)
        return true
    }

    open class func forView(_ view: UIView) -> MBProgressHUD? {
        view.subviews.reversed().lazy.compactMap { $0 as? MBProgressHUD }.first { !$0.isFinished }
    }

    public convenience init(view: UIView) { self.init(frame: view.bounds) }

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        isOpaque = false
        backgroundColor = .clear
        alpha = 0
        autoresizingMask = [.flexibleWidth, .flexibleHeight]
        backgroundView.style = .solidColor
        backgroundView.frame = bounds
        backgroundView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        backgroundView.alpha = 0
        addSubview(backgroundView)

        bezelView.translatesAutoresizingMaskIntoConstraints = false
        bezelView.layer.cornerRadius = 5
        addSubview(bezelView)

        label.font = .boldSystemFont(ofSize: 16)
        label.textAlignment = .center
        detailsLabel.font = .boldSystemFont(ofSize: 12)
        detailsLabel.textAlignment = .center
        detailsLabel.numberOfLines = 0
        button.titleLabel?.font = .boldSystemFont(ofSize: 12)
        stack.axis = .vertical
        stack.alignment = .center
        stack.spacing = 4
        stack.translatesAutoresizingMaskIntoConstraints = false
        for part in [label, detailsLabel, button] {
            part.isHidden = true
            stack.addArrangedSubview(part)
        }
        bezelView.addSubview(stack)
        placeIndicator()
        place()
    }

    // MARK: Contents

    private func placeIndicator() {
        let next: UIView?
        switch mode {
        case .indeterminate:
            let wheel = UIActivityIndicatorView(style: .large)
            wheel.startAnimating()
            next = wheel
        case .determinate, .annularDeterminate:
            let round = MBRoundProgressView()
            round.isAnnular = mode == .annularDeterminate
            next = round
        case .determinateHorizontalBar: next = MBBarProgressView()
        case .customView: next = customView
        case .text: next = nil
        }
        if let indicator, indicator !== next {
            stack.removeArrangedSubview(indicator)
            indicator.removeFromSuperview()
        }
        indicator = next
        if let next {
            // One that is made with a frame and says no size of its own keeps the frame's size.
            if mode == .customView, next.intrinsicContentSize.width == UIView.noIntrinsicMetric, next.bounds.width > 0, next.translatesAutoresizingMaskIntoConstraints {
                next.widthAnchor.constraint(equalToConstant: next.bounds.width).isActive = true
                next.heightAnchor.constraint(equalToConstant: next.bounds.height).isActive = true
            }
            stack.insertArrangedSubview(next, at: 0)
        }
        recolor()
        showProgress()
        setNeedsLayout()
    }

    private func recolor() {
        guard let color = contentColor else { return }
        label.textColor = color
        detailsLabel.textColor = color
        button.setTitleColor(color, for: .normal)
        (button as? HUDButton)?.edge = color
        switch indicator {
        case let wheel as UIActivityIndicatorView where mode == .indeterminate: wheel.color = color
        case let round as MBRoundProgressView where mode != .customView:
            round.progressTintColor = color
            round.backgroundTintColor = color.withAlphaComponent(0.1)
        case let bar as MBBarProgressView where mode != .customView:
            bar.progressColor = color
            bar.lineColor = color
        default: indicator?.tintColor = color
        }
    }

    private func showProgress() {
        switch indicator {
        case let round as MBRoundProgressView: round.progress = progress
        case let bar as MBBarProgressView: bar.progress = progress
        default: break
        }
    }

    /// Reads the progress of `progressObject` for as long as the HUD is there.
    private func follow() {
        guard let progressObject, !isFinished else { return }
        progress = Float(progressObject.fractionCompleted)
        DispatchQueue.main.asyncAfter(deadline: .now() + 1.0 / 30) { [weak self, weak progressObject] in
            if let self, let progressObject, self.progressObject === progressObject { follow() }
        }
    }

    private func place() {
        NSLayoutConstraint.deactivate(places)
        // As far as the offset says, but always `margin` away from the edges.
        let middleX = bezelView.centerXAnchor.constraint(equalTo: centerXAnchor, constant: min(max(offset.x, -5000), 5000))
        let middleY = bezelView.centerYAnchor.constraint(equalTo: centerYAnchor, constant: min(max(offset.y, -5000), 5000))
        middleX.priority = UILayoutPriority(998)
        middleY.priority = UILayoutPriority(998)
        let hug = [stack.leadingAnchor.constraint(equalTo: bezelView.leadingAnchor, constant: margin), stack.topAnchor.constraint(equalTo: bezelView.topAnchor, constant: margin)]
        hug.forEach { $0.priority = UILayoutPriority(500) }
        places = hug + [
            middleX, middleY,
            bezelView.leadingAnchor.constraint(greaterThanOrEqualTo: leadingAnchor, constant: margin),
            bezelView.trailingAnchor.constraint(lessThanOrEqualTo: trailingAnchor, constant: -margin),
            bezelView.topAnchor.constraint(greaterThanOrEqualTo: topAnchor, constant: margin),
            bezelView.bottomAnchor.constraint(lessThanOrEqualTo: bottomAnchor, constant: -margin),
            stack.centerXAnchor.constraint(equalTo: bezelView.centerXAnchor),
            stack.centerYAnchor.constraint(equalTo: bezelView.centerYAnchor),
            stack.leadingAnchor.constraint(greaterThanOrEqualTo: bezelView.leadingAnchor, constant: margin),
            stack.topAnchor.constraint(greaterThanOrEqualTo: bezelView.topAnchor, constant: margin),
            bezelView.widthAnchor.constraint(greaterThanOrEqualToConstant: minSize.width),
            bezelView.heightAnchor.constraint(greaterThanOrEqualToConstant: minSize.height),
        ]
        if isSquare {
            let square = [bezelView.heightAnchor.constraint(greaterThanOrEqualTo: bezelView.widthAnchor), bezelView.widthAnchor.constraint(greaterThanOrEqualTo: bezelView.heightAnchor)]
            square.forEach { $0.priority = UILayoutPriority(997) }
            places += square
        }
        NSLayoutConstraint.activate(places)
        setNeedsLayout()
    }

    open override func didMoveToSuperview() {
        super.didMoveToSuperview()
        if let superview { frame = superview.bounds }
    }

    // MARK: Showing and hiding

    open func show(animated: Bool) {
        grace?.cancel()
        isFinished = false
        generation += 1
        guard graceTime > 0 else { return appear(animated) }
        let wait = DispatchWorkItem { [weak self] in
            MainActor.assumeIsolated { if self?.isFinished == false { self?.appear(animated) } }
        }
        grace = wait
        DispatchQueue.main.asyncAfter(deadline: .now() + graceTime, execute: wait)
    }

    private func appear(_ animated: Bool) {
        later?.cancel()
        shownAt = Date()
        alpha = 1
        follow()
        layoutIfNeeded()
        guard animated else {
            bezelView.alpha = 1
            bezelView.transform = .identity
            backgroundView.alpha = 1
            return
        }
        UIView.performWithoutAnimation {
            bezelView.alpha = 0
            bezelView.transform = size(of: animationType == .zoom ? .zoomIn : animationType, isStart: true)
        }
        UIView.animate(withDuration: 0.3, delay: 0, usingSpringWithDamping: 1, initialSpringVelocity: 0, options: .beginFromCurrentState) { [self] in
            bezelView.alpha = 1
            bezelView.transform = .identity
            backgroundView.alpha = 1
        }
    }

    private func size(of type: MBProgressHUDAnimation, isStart: Bool) -> CGAffineTransform {
        switch type {
        case .zoomIn: CGAffineTransform(scaleX: isStart ? 0.5 : 1.5, y: isStart ? 0.5 : 1.5)
        case .zoomOut, .zoom: CGAffineTransform(scaleX: isStart ? 1.5 : 0.5, y: isStart ? 1.5 : 0.5)
        case .fade: .identity
        }
    }

    open func hide(animated: Bool) {
        grace?.cancel()
        isFinished = true
        if minShowTime > 0, let shownAt {
            let left = minShowTime - Date().timeIntervalSince(shownAt)
            if left > 0 { return wait(left) { $0.disappear(animated) } }
        }
        disappear(animated)
    }

    open func hide(animated: Bool, afterDelay delay: TimeInterval) { wait(delay) { $0.hide(animated: animated) } }

    private func wait(_ delay: TimeInterval, then act: @escaping (MBProgressHUD) -> Void) {
        later?.cancel()
        // It isn't gone before that, also when nobody else keeps it.
        let work = DispatchWorkItem { [self] in act(self) }
        later = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delay, execute: work)
    }

    private func disappear(_ animated: Bool) {
        later?.cancel()
        later = nil
        generation += 1
        let now = generation, wasShown = shownAt != nil
        shownAt = nil
        guard animated, wasShown else {
            bezelView.alpha = 0
            backgroundView.alpha = 1
            return finish()
        }
        UIView.animate(withDuration: 0.3, delay: 0, usingSpringWithDamping: 1, initialSpringVelocity: 0, options: .beginFromCurrentState) { [self] in
            bezelView.alpha = 0
            bezelView.transform = size(of: animationType == .zoom ? .zoomOut : animationType, isStart: false)
            backgroundView.alpha = 0
        } completion: { [self] _ in
            if now == generation { finish() }
        }
    }

    private func finish() {
        guard isFinished else { return }
        alpha = 0
        if removeFromSuperViewOnHide { removeFromSuperview() }
        completionBlock?()
        delegate?.hudWasHidden(self)
    }
}

/// What the HUD's box and the screen behind it are made of: one colour, with or without a blur.
@preconcurrency @MainActor
open class MBBackgroundView: UIView {
    open var style = MBProgressHUDBackgroundStyle.blur { didSet { refresh() } }
    open var blurEffectStyle = UIBlurEffect.Style.systemThickMaterial { didSet { refresh() } }
    open var color: UIColor? = .clear { didSet { refresh() } }
    private let blur = UIVisualEffectView(effect: nil)

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        clipsToBounds = true
        blur.frame = bounds
        blur.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        insertSubview(blur, at: 0)
        refresh()
    }

    private func refresh() {
        blur.isHidden = style == .solidColor
        blur.effect = style == .blur ? UIBlurEffect(style: blurEffectStyle) : nil
        backgroundColor = color
    }
}

/// A circle that fills up like a pie, or a ring that closes.
@preconcurrency @MainActor
open class MBRoundProgressView: UIView {
    open var progress: Float = 0 { didSet { if progress != oldValue { redraw() } } }
    open var progressTintColor = UIColor(white: 1, alpha: 1) { didSet { redraw() } }
    open var backgroundTintColor = UIColor(white: 1, alpha: 0.1) { didSet { redraw() } }
    open var isAnnular = false { didSet { redraw() } }
    private let back = CAShapeLayer(), front = CAShapeLayer()

    public convenience init() { self.init(frame: CGRect(x: 0, y: 0, width: 37, height: 37)) }

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        backgroundColor = .clear
        isOpaque = false
        layer.addSublayer(back)
        layer.addSublayer(front)
        redraw()
    }

    open override var intrinsicContentSize: CGSize { CGSize(width: 37, height: 37) }

    open override func layoutSubviews() {
        super.layoutSubviews()
        redraw()
    }

    open override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        redraw()
    }

    private func redraw() {
        let middle = CGPoint(x: bounds.midX, y: bounds.midY), radius = max(0, min(bounds.width, bounds.height) / 2 - 1), done = CGFloat(min(max(progress, 0), 1))
        back.path = UIBezierPath(arcCenter: middle, radius: radius, startAngle: 0, endAngle: 2 * .pi, clockwise: true).cgPath
        back.lineWidth = 2
        back.fillColor = isAnnular ? nil : backgroundTintColor.resolvedColor(with: traitCollection).cgColor
        back.strokeColor = (isAnnular ? backgroundTintColor : progressTintColor).resolvedColor(with: traitCollection).cgColor
        // A line as wide as the circle's radius, half way to the middle, is the pie.
        let inner = max(0, radius - 1)
        front.path = done == 0 ? nil : UIBezierPath(arcCenter: middle, radius: isAnnular ? radius : inner / 2, startAngle: -.pi / 2, endAngle: -.pi / 2 + 2 * .pi * done, clockwise: true).cgPath
        front.lineWidth = isAnnular ? 2 : inner
        front.lineCap = isAnnular ? .square : .butt
        front.fillColor = nil
        front.strokeColor = progressTintColor.resolvedColor(with: traitCollection).cgColor
    }
}

/// A bar with an edge around it.
@preconcurrency @MainActor
open class MBBarProgressView: UIView {
    open var progress: Float = 0 { didSet { if progress != oldValue { redraw() } } }
    open var lineColor = UIColor.white { didSet { redraw() } }
    open var progressRemainingColor = UIColor.clear { didSet { redraw() } }
    open var progressColor = UIColor.white { didSet { redraw() } }
    private let edge = CAShapeLayer(), bar = CAShapeLayer(), hole = CAShapeLayer()

    public convenience init() { self.init(frame: CGRect(x: 0, y: 0, width: 120, height: 20)) }

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        backgroundColor = .clear
        isOpaque = false
        layer.addSublayer(edge)
        bar.mask = hole
        layer.addSublayer(bar)
        redraw()
    }

    open override var intrinsicContentSize: CGSize { CGSize(width: 120, height: 10) }

    open override func layoutSubviews() {
        super.layoutSubviews()
        redraw()
    }

    open override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        redraw()
    }

    private func redraw() {
        guard bounds.width > 8, bounds.height > 8 else { return }
        let outside = bounds.insetBy(dx: 1, dy: 1), inside = bounds.insetBy(dx: 4, dy: 4)
        edge.path = UIBezierPath(roundedRect: outside, cornerRadius: outside.height / 2).cgPath
        edge.lineWidth = 2
        edge.strokeColor = lineColor.resolvedColor(with: traitCollection).cgColor
        edge.fillColor = progressRemainingColor.resolvedColor(with: traitCollection).cgColor
        bar.path = UIBezierPath(rect: CGRect(x: inside.minX, y: inside.minY, width: inside.width * CGFloat(min(max(progress, 0), 1)), height: inside.height)).cgPath
        bar.fillColor = progressColor.resolvedColor(with: traitCollection).cgColor
        hole.path = UIBezierPath(roundedRect: inside, cornerRadius: inside.height / 2).cgPath
    }
}

/// Takes no place when it says nothing.
private final class HUDLabel: UILabel {
    override var text: String? { didSet { isHidden = (text ?? "").isEmpty } }
    override var attributedText: NSAttributedString? { didSet { isHidden = (attributedText?.string ?? "").isEmpty } }
}

private final class HUDButton: UIButton {
    var edge: UIColor? { didSet { layer.borderColor = edge?.cgColor } }

    override func setTitle(_ title: String?, for state: UIControl.State) {
        super.setTitle(title, for: state)
        isHidden = (self.title(for: .normal) ?? "").isEmpty
        layer.borderWidth = 1
    }

    override var intrinsicContentSize: CGSize {
        let size = super.intrinsicContentSize
        return CGSize(width: size.width + 20, height: size.height)
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        layer.cornerRadius = (bounds.height / 2).rounded(.up)
    }
}

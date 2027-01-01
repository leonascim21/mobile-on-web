// The browser's version of MJRefresh, which is in Objective-C: headers to pull a scroll view down by, and
// footers that load more.
import UIKit

public enum MJRefreshState: Int, Sendable { case idle = 1, pulling, refreshing, willRefresh, noMoreData }

public typealias MJRefreshComponentAction = () -> Void
public typealias MJRefreshComponentRefreshingBlock = () -> Void
public typealias MJRefreshComponentBeginRefreshingCompletionBlock = () -> Void
public typealias MJRefreshComponentEndRefreshingCompletionBlock = () -> Void

nonisolated(unsafe) private var headerKey = 0
nonisolated(unsafe) private var footerKey = 0
nonisolated(unsafe) private var trailerKey = 0

extension UIScrollView {
    /// Optional in new versions of the library and not in old ones: apps write both.
    public var mj_header: MJRefreshHeader! {
        get { objc_getAssociatedObject(self, &headerKey) as? MJRefreshHeader }
        set { swap(mj_header, for: newValue, &headerKey) }
    }
    public var mj_footer: MJRefreshFooter! {
        get { objc_getAssociatedObject(self, &footerKey) as? MJRefreshFooter }
        set { swap(mj_footer, for: newValue, &footerKey) }
    }
    public var mj_trailer: MJRefreshTrailer! {
        get { objc_getAssociatedObject(self, &trailerKey) as? MJRefreshTrailer }
        set { swap(mj_trailer, for: newValue, &trailerKey) }
    }

    private func swap(_ old: MJRefreshComponent?, for new: MJRefreshComponent?, _ key: UnsafeRawPointer) {
        guard old !== new else { return }
        old?.removeFromSuperview()
        objc_setAssociatedObject(self, key, new, .OBJC_ASSOCIATION_RETAIN_NONATOMIC)
        if let new { insertSubview(new, at: 0) }
    }
}

@preconcurrency @MainActor
open class MJRefreshComponent: UIView {
    open var fastAnimationDuration: TimeInterval = 0.25
    open var slowAnimationDuration: TimeInterval = 0.4
    @discardableResult open func setAnimationDisabled() -> Self {
        fastAnimationDuration = 0
        slowAnimationDuration = 0
        return self
    }

    // MARK: Who is told

    open var refreshingBlock: MJRefreshComponentAction?
    open weak var refreshingTarget: AnyObject?
    open var refreshingAction: Selector!
    open var beginRefreshingCompletionBlock: MJRefreshComponentAction?
    open var endRefreshingAnimateCompletionBlock: MJRefreshComponentAction? {
        get { endRefreshingAnimationBeginAction }
        set { endRefreshingAnimationBeginAction = newValue }
    }
    open var endRefreshingAnimationBeginAction: MJRefreshComponentAction?
    open var endRefreshingCompletionBlock: MJRefreshComponentAction?

    open func setRefreshingTarget(_ target: Any, refreshingAction action: Selector) {
        refreshingTarget = target as AnyObject
        refreshingAction = action
    }

    open func executeRefreshingCallback() {
        DispatchQueue.main.async { [self] in
            refreshingBlock?()
            if let refreshingTarget, let refreshingAction { _ = refreshingAction._send(to: refreshingTarget, passing: self) }
            beginRefreshingCompletionBlock?()
        }
    }

    // MARK: State

    open var state = MJRefreshState.idle {
        didSet {
            guard state != oldValue else { return }
            stateDidChange(from: oldValue)
            setNeedsLayout()
        }
    }
    /// What a header or footer does then. A subclass of the app overrides `state` itself.
    func stateDidChange(from old: MJRefreshState) {}

    open var isRefreshing: Bool { state == .refreshing || state == .willRefresh }

    open func beginRefreshing() {
        UIView.animate(withDuration: fastAnimationDuration) { self.alpha = 1 }
        pullingPercent = 1
        if window != nil { state = .refreshing } else if state != .refreshing { state = .willRefresh }
    }
    open func beginRefreshing(completionBlock: @escaping () -> Void) {
        beginRefreshingCompletionBlock = completionBlock
        beginRefreshing()
    }
    open func endRefreshing() { DispatchQueue.main.async { self.state = .idle } }
    open func endRefreshing(completionBlock: @escaping () -> Void) {
        endRefreshingCompletionBlock = completionBlock
        endRefreshing()
    }

    open var pullingPercent: CGFloat = 0 { didSet { if !isRefreshing, isAutomaticallyChangeAlpha { alpha = pullingPercent } } }
    open var isAutoChangeAlpha: Bool { get { isAutomaticallyChangeAlpha } set { isAutomaticallyChangeAlpha = newValue } }
    open var isAutomaticallyChangeAlpha = false { didSet { if !isRefreshing { alpha = isAutomaticallyChangeAlpha ? pullingPercent : 1 } } }

    @discardableResult public func autoChangeTransparency(_ isAutoChange: Bool) -> Self { isAutomaticallyChangeAlpha = isAutoChange; return self }
    @discardableResult public func afterBeginningAction(_ action: @escaping MJRefreshComponentAction) -> Self { beginRefreshingCompletionBlock = action; return self }
    @discardableResult public func endingAnimationBeginningAction(_ action: @escaping MJRefreshComponentAction) -> Self { endRefreshingAnimationBeginAction = action; return self }
    @discardableResult public func afterEndingAction(_ action: @escaping MJRefreshComponentAction) -> Self { endRefreshingCompletionBlock = action; return self }
    @discardableResult public func link(to scrollView: UIScrollView) -> Self {
        if let header = self as? MJRefreshHeader { scrollView.mj_header = header }
        if let footer = self as? MJRefreshFooter { scrollView.mj_footer = footer }
        if let trailer = self as? MJRefreshTrailer { scrollView.mj_trailer = trailer }
        return self
    }

    // MARK: The scroll view

    open private(set) weak var scrollView: UIScrollView?
    /// The insets without what this adds while it refreshes.
    open internal(set) var scrollViewOriginalInset = UIEdgeInsets.zero
    /// What this added to them, to take away again.
    var added: CGFloat = 0
    private var watching: [NSKeyValueObservation] = []
    nonisolated(unsafe) private var language: (any NSObjectProtocol)?

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        prepare()
        language = NotificationCenter.default.addObserver(forName: .MJRefreshDidChangeLanguage, object: nil, queue: .main) { [weak self] _ in
            MainActor.assumeIsolated { self?.i18nDidChange() }
        }
    }

    deinit { if let language { NotificationCenter.default.removeObserver(language) } }

    open func prepare() {
        autoresizingMask = .flexibleWidth
        backgroundColor = .clear
    }
    open func placeSubviews() {}
    open func i18nDidChange() { setNeedsLayout() }
    open func scrollViewContentOffsetDidChange(_ change: [AnyHashable: Any]?) {}
    open func scrollViewContentSizeDidChange(_ change: [AnyHashable: Any]?) {}
    open func scrollViewPanStateDidChange(_ change: [AnyHashable: Any]?) {}

    open override func layoutSubviews() {
        placeSubviews()
        super.layoutSubviews()
    }

    open override func willMove(toSuperview newSuperview: UIView?) {
        super.willMove(toSuperview: newSuperview)
        watching.forEach { $0.invalidate() }
        watching = []
        leave()
        scrollView = nil
        guard let scroll = newSuperview as? UIScrollView else { return }
        scrollView = scroll
        scrollViewOriginalInset = scroll.mj_inset
        join(scroll)
        watching = [
            scroll.observe(\.contentOffset, options: [.old, .new]) { [weak self] _, change in
                let change = Self.dictionary(change.oldValue, change.newValue)
                MainActor.assumeIsolated { self?.offsetDidChange(change) }
            },
            scroll.observe(\.contentSize, options: [.old, .new]) { [weak self] _, change in
                let change = Self.dictionary(change.oldValue, change.newValue)
                MainActor.assumeIsolated { self?.scrollViewContentSizeDidChange(change) }
            },
        ]
        // The offset is only looked at now and then; a finger is followed all the way.
        scroll.panGestureRecognizer.addTarget { [weak self, weak scroll] _ in
            guard let self, let scroll, scrollView === scroll, isUserInteractionEnabled else { return }
            offsetDidChange(nil)
            scrollViewPanStateDidChange(nil)
        }
    }

    private nonisolated static func dictionary(_ old: Any?, _ new: Any?) -> [AnyHashable: Any] { ["old": old as Any, "new": new as Any] }

    private func offsetDidChange(_ change: [AnyHashable: Any]?) {
        if isUserInteractionEnabled, !isHidden { scrollViewContentOffsetDidChange(change) }
    }

    /// A header or footer takes its place, and gives it back.
    func join(_ scroll: UIScrollView) {
        mj_w = scroll.bounds.width
        mj_x = -scroll.mj_insetL
        scroll.alwaysBounceVertical = true
    }
    func leave() {}

    open override func didMoveToSuperview() {
        super.didMoveToSuperview()
        if scrollView != nil { scrollViewContentSizeDidChange(nil) }
    }

    open override func didMoveToWindow() {
        super.didMoveToWindow()
        if window != nil, state == .willRefresh { DispatchQueue.main.async { if self.state == .willRefresh { self.state = .refreshing } } }
    }

    /// Text in the grey of the library.
    func makeLabel() -> UILabel {
        let label = UILabel()
        label.font = .boldSystemFont(ofSize: 14)
        label.textColor = UIColor(red: 90 / 255, green: 90 / 255, blue: 90 / 255, alpha: 1)
        label.textAlignment = .center
        label.backgroundColor = .clear
        addSubview(label)
        return label
    }
}

/// An arrow that turns, and a wheel in its place while something loads.
@MainActor
struct Signs {
    let arrow: UIImageView, wheel: UIActivityIndicatorView
    /// How the arrow is turned until one has pulled far enough.
    let rest: CGAffineTransform, turned: CGAffineTransform

    init(in view: UIView, image: UIImage, rest: CGAffineTransform = .identity, turned: CGAffineTransform = CGAffineTransform(rotationAngle: 0.000001 - .pi)) {
        arrow = UIImageView(image: image.withRenderingMode(.alwaysTemplate))
        arrow.tintColor = .darkGray
        arrow.frame.size = CGSize(width: 22, height: 22)
        arrow.contentMode = .scaleAspectFit
        arrow.transform = rest
        wheel = UIActivityIndicatorView(style: .medium)
        wheel.hidesWhenStopped = true
        (self.rest, self.turned) = (rest, turned)
        view.addSubview(arrow)
        view.addSubview(wheel)
    }

    func place(at middle: CGPoint) {
        arrow.center = middle
        wheel.center = middle
    }

    func show(_ state: MJRefreshState, from old: MJRefreshState, fast: TimeInterval, slow: TimeInterval) {
        switch state {
        case .idle where old == .refreshing:
            arrow.transform = rest
            UIView.animate(withDuration: slow) { wheel.alpha = 0 } completion: { _ in
                wheel.alpha = 1
                wheel.stopAnimating()
                arrow.isHidden = false
            }
        case .idle, .pulling:
            wheel.stopAnimating()
            arrow.isHidden = false
            UIView.animate(withDuration: fast) { arrow.transform = state == .pulling ? turned : rest }
        case .refreshing:
            wheel.alpha = 1
            wheel.startAnimating()
            arrow.isHidden = true
        case .noMoreData:
            wheel.stopAnimating()
            arrow.isHidden = true
        case .willRefresh: break
        }
    }
}

/// Pictures for each state, which play while something loads.
@MainActor
final class Pictures {
    let view = UIImageView()
    private var images: [MJRefreshState: [UIImage]] = [:], durations: [MJRefreshState: TimeInterval] = [:]

    init(in parent: UIView) { parent.addSubview(view) }

    /// The height they need.
    func set(_ all: [Any], duration: TimeInterval?, for state: MJRefreshState) -> CGFloat {
        let all = all.compactMap { $0 as? UIImage }
        images[state] = all
        durations[state] = duration ?? Double(all.count) * 0.1
        return all.first?.size.height ?? 0
    }

    func pull(_ percent: CGFloat, in state: MJRefreshState) {
        guard state == .idle, let all = images[.idle], !all.isEmpty else { return }
        view.stopAnimating()
        view.image = all[min(all.count - 1, max(0, Int(CGFloat(all.count) * percent)))]
    }

    func show(_ state: MJRefreshState) {
        view.isHidden = state == .noMoreData
        guard state == .pulling || state == .refreshing else { return view.stopAnimating() }
        guard let all = images[state], let first = all.first else { return }
        view.stopAnimating()
        if all.count == 1 {
            view.image = first
        } else {
            view.animationImages = all
            view.animationDuration = durations[state] ?? 0
            view.startAnimating()
        }
    }
}

import UIKit

@preconcurrency @MainActor
open class MJRefreshFooter: MJRefreshComponent {
    open var ignoredScrollViewContentInsetBottom: CGFloat = 0 { didSet { scrollViewContentSizeDidChange(nil) } }
    open var isAutomaticallyHidden = false

    public convenience init(refreshingBlock: @escaping MJRefreshComponentAction) {
        self.init()
        self.refreshingBlock = refreshingBlock
    }

    public convenience init(refreshingTarget target: Any, refreshingAction action: Selector) {
        self.init()
        setRefreshingTarget(target, refreshingAction: action)
    }

    open override func prepare() {
        super.prepare()
        mj_h = MJRefreshFooterHeight
    }

    open func endRefreshingWithNoMoreData() { DispatchQueue.main.async { self.state = .noMoreData } }
    open func noticeNoMoreData() { endRefreshingWithNoMoreData() }
    open func resetNoMoreData() { DispatchQueue.main.async { self.state = .idle } }
}

// MARK: Below the content, loading when one gets there

@preconcurrency @MainActor
open class MJRefreshAutoFooter: MJRefreshFooter {
    open var isAutomaticallyRefresh = true
    open var appearencePercentTriggerAutoRefresh: CGFloat { get { triggerAutomaticallyRefreshPercent } set { triggerAutomaticallyRefreshPercent = newValue } }
    /// How much of the footer must be seen for it to load.
    open var triggerAutomaticallyRefreshPercent: CGFloat = 1
    /// How often one swipe can load. -1 is as often as one likes.
    open var autoTriggerTimes = 1 { didSet { left = autoTriggerTimes } }
    private var left = 1, last = CGFloat.zero

    override func join(_ scroll: UIScrollView) {
        super.join(scroll)
        last = scroll.contentOffset.y
        if !isHidden { makeRoom() }
    }

    override func leave() {
        super.leave()
        giveBack()
    }

    private func makeRoom() {
        giveBack()
        added = mj_h
        scrollView?.contentInset.bottom += added
    }

    private func giveBack() {
        scrollView?.contentInset.bottom -= added
        added = 0
    }

    open override var isHidden: Bool {
        didSet {
            guard isHidden != oldValue, scrollView != nil else { return }
            if isHidden {
                state = .idle
                giveBack()
            } else {
                makeRoom()
                scrollViewContentSizeDidChange(nil)
            }
        }
    }

    open override func scrollViewContentSizeDidChange(_ change: [AnyHashable: Any]?) {
        super.scrollViewContentSizeDidChange(change)
        guard let scroll = scrollView else { return }
        let y = scroll.contentSize.height + ignoredScrollViewContentInsetBottom
        if mj_y != y { mj_y = y }
    }

    open override func scrollViewContentOffsetDidChange(_ change: [AnyHashable: Any]?) {
        super.scrollViewContentOffsetDidChange(change)
        guard let scroll = scrollView else { return }
        let before = last
        last = scroll.contentOffset.y
        guard state == .idle, isAutomaticallyRefresh, mj_y != 0, window != nil, scroll.mj_insetT + scroll.contentSize.height > scroll.bounds.height, last > before else { return }
        if last >= scroll.contentSize.height - scroll.bounds.height + mj_h * triggerAutomaticallyRefreshPercent + scroll.mj_insetB - mj_h - 0.5 { trigger() }
    }

    open override func scrollViewPanStateDidChange(_ change: [AnyHashable: Any]?) {
        super.scrollViewPanStateDidChange(change)
        guard let scroll = scrollView, !isHidden else { return }
        switch scroll.panGestureRecognizer.state {
        case .began: left = autoTriggerTimes
        case .ended where state == .idle && scroll.mj_insetT + scroll.contentSize.height <= scroll.bounds.height && scroll.panGestureRecognizer.translation(in: scroll).y < 0:
            // Less than a screen of content: pulled up, it loads too.
            trigger()
        default: break
        }
    }

    private func trigger() {
        if let scroll = scrollView, scroll.isDragging || scroll.isDecelerating, autoTriggerTimes != -1 {
            guard left > 0 else { return }
            left -= 1
        }
        beginRefreshing()
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        if state == .refreshing {
            executeRefreshingCallback()
        } else if old == .refreshing {
            endRefreshingAnimationBeginAction?()
            endRefreshingCompletionBlock?()
        }
    }
}

@preconcurrency @MainActor
open class MJRefreshAutoStateFooter: MJRefreshAutoFooter {
    open var labelLeftInset: CGFloat = MJRefreshLabelLeftInset { didSet { setNeedsLayout() } }
    open private(set) lazy var stateLabel: UILabel! = makeLabel()
    open var isRefreshingTitleHidden = false { didSet { refreshTitle() } }
    private var titles: [MJRefreshState: String] = [:]

    @discardableResult open func setTitle(_ title: String, for state: MJRefreshState) -> Self {
        titles[state] = title
        refreshTitle()
        return self
    }

    private func refreshTitle() {
        stateLabel.text = isRefreshingTitleHidden && state == .refreshing ? nil : titles[state]
        setNeedsLayout()
    }

    open override func prepare() {
        super.prepare()
        i18nDidChange()
        stateLabel.isUserInteractionEnabled = true
        let tap = UITapGestureRecognizer()
        tap.addTarget { [weak self] _ in if let self, state == .idle { beginRefreshing() } }
        stateLabel.addGestureRecognizer(tap)
    }

    open override func i18nDidChange() {
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshAutoFooterIdleText), for: .idle)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshAutoFooterRefreshingText), for: .refreshing)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshAutoFooterNoMoreDataText), for: .noMoreData)
        super.i18nDidChange()
    }

    open override func placeSubviews() {
        super.placeSubviews()
        if stateLabel.constraints.isEmpty { stateLabel.frame = bounds }
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        refreshTitle()
    }

    var beside: CGPoint { CGPoint(x: mj_w / 2 - (stateLabel.text == nil ? 0 : stateLabel.mj_textWidth() / 2 + labelLeftInset), y: mj_h / 2) }
}

@preconcurrency @MainActor
open class MJRefreshAutoNormalFooter: MJRefreshAutoStateFooter {
    open private(set) lazy var loadingView: UIActivityIndicatorView! = {
        let wheel = UIActivityIndicatorView(style: .medium)
        wheel.hidesWhenStopped = true
        addSubview(wheel)
        return wheel
    }()
    open var activityIndicatorViewStyle: UIActivityIndicatorView.Style { get { loadingView.style } set { loadingView.style = newValue } }

    open override func placeSubviews() {
        super.placeSubviews()
        loadingView.center = beside
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        if state == .refreshing { loadingView.startAnimating() } else { loadingView.stopAnimating() }
    }
}

@preconcurrency @MainActor
open class MJRefreshAutoGifFooter: MJRefreshAutoStateFooter {
    private lazy var pictures = Pictures(in: self)
    open var gifView: UIImageView! { pictures.view }

    @discardableResult open func setImages(_ images: [Any], duration: TimeInterval, for state: MJRefreshState) -> Self {
        mj_h = max(mj_h, pictures.set(images, duration: duration, for: state))
        return self
    }
    @discardableResult open func setImages(_ images: [Any], for state: MJRefreshState) -> Self {
        mj_h = max(mj_h, pictures.set(images, duration: nil, for: state))
        return self
    }

    open override func prepare() {
        super.prepare()
        labelLeftInset = 20
    }

    open override func placeSubviews() {
        super.placeSubviews()
        gifView.contentMode = stateLabel.text == nil ? .center : .right
        gifView.frame = stateLabel.text == nil ? bounds : CGRect(x: 0, y: 0, width: max(0, beside.x), height: mj_h)
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        pictures.show(state)
        gifView.isHidden = state != .refreshing
    }
}

// MARK: Out of sight, pulled up by the end of the content

@preconcurrency @MainActor
open class MJRefreshBackFooter: MJRefreshFooter {
    /// How much longer the content is than what one sees of it.
    private var excess: CGFloat {
        guard let scroll = scrollView else { return 0 }
        return scroll.contentSize.height - (scroll.bounds.height - scrollViewOriginalInset.top - scrollViewOriginalInset.bottom)
    }
    /// The offset from which on the footer shows.
    private var start: CGFloat { max(excess, 0) - scrollViewOriginalInset.top }

    open override func scrollViewContentSizeDidChange(_ change: [AnyHashable: Any]?) {
        super.scrollViewContentSizeDidChange(change)
        guard let scroll = scrollView else { return }
        let y = scroll.contentSize.height - min(excess, 0) + ignoredScrollViewContentInsetBottom
        if mj_y != y { mj_y = y }
    }

    open override func layoutSubviews() {
        super.layoutSubviews()
        scrollViewContentSizeDidChange(nil)
    }

    open override func scrollViewContentOffsetDidChange(_ change: [AnyHashable: Any]?) {
        super.scrollViewContentOffsetDidChange(change)
        guard let scroll = scrollView, state != .refreshing, window != nil else { return }
        scrollViewOriginalInset = scroll.mj_inset
        let offset = scroll.contentOffset.y
        if scroll.isDragging {
            guard offset > start else { return }
            pullingPercent = (offset - start) / mj_h
            guard state != .noMoreData else { return }
            if state == .idle, offset > start + mj_h { state = .pulling } else if state == .pulling, offset <= start + mj_h { state = .idle }
        } else if state == .pulling {
            beginRefreshing()
        }
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        guard let scroll = scrollView else { return }
        if state == .refreshing {
            scrollViewOriginalInset = scroll.mj_inset
            // Content shorter than the screen gets the rest of the screen too, so that the footer stays above the edge.
            added = mj_h - min(excess, 0)
            let target = start + mj_h
            UIView.animate(withDuration: fastAnimationDuration, delay: 0, options: .beginFromCurrentState) { [self] in
                scroll.contentInset.bottom += added
                scroll.contentOffset.y = target
            } completion: { [weak self] _ in self?.executeRefreshingCallback() }
        } else if old == .refreshing {
            endRefreshingAnimationBeginAction?()
            UIView.animate(withDuration: slowAnimationDuration, delay: 0, options: .beginFromCurrentState) { [self] in
                scroll.contentInset.bottom -= added
                added = 0
                if isAutomaticallyChangeAlpha { alpha = 0 }
            } completion: { [weak self] _ in
                self?.pullingPercent = 0
                self?.endRefreshingCompletionBlock?()
            }
        }
    }

    override func leave() {
        super.leave()
        scrollView?.contentInset.bottom -= added
        added = 0
    }
}

@preconcurrency @MainActor
open class MJRefreshBackStateFooter: MJRefreshBackFooter {
    open var labelLeftInset: CGFloat = MJRefreshLabelLeftInset { didSet { setNeedsLayout() } }
    open private(set) lazy var stateLabel: UILabel! = makeLabel()
    private var titles: [MJRefreshState: String] = [:]

    @discardableResult open func setTitle(_ title: String, for state: MJRefreshState) -> Self {
        titles[state] = title
        stateLabel.text = titles[self.state]
        setNeedsLayout()
        return self
    }
    open func title(for state: MJRefreshState) -> String { titles[state] ?? "" }

    open override func prepare() {
        super.prepare()
        i18nDidChange()
    }

    open override func i18nDidChange() {
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshBackFooterIdleText), for: .idle)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshBackFooterPullingText), for: .pulling)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshBackFooterRefreshingText), for: .refreshing)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshBackFooterNoMoreDataText), for: .noMoreData)
        super.i18nDidChange()
    }

    open override func placeSubviews() {
        super.placeSubviews()
        if stateLabel.constraints.isEmpty { stateLabel.frame = bounds }
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        stateLabel.text = titles[state]
    }

    var beside: CGPoint { CGPoint(x: mj_w / 2 - (stateLabel.isHidden ? 0 : stateLabel.mj_textWidth() / 2 + labelLeftInset), y: mj_h / 2) }
}

@preconcurrency @MainActor
open class MJRefreshBackNormalFooter: MJRefreshBackStateFooter {
    private lazy var signs = Signs(in: self, image: Bundle.mj_arrowImage(), rest: CGAffineTransform(rotationAngle: 0.000001 - .pi), turned: .identity)
    open var arrowView: UIImageView! { signs.arrow }
    open var loadingView: UIActivityIndicatorView! { signs.wheel }
    open var activityIndicatorViewStyle: UIActivityIndicatorView.Style { get { signs.wheel.style } set { signs.wheel.style = newValue } }

    open override func placeSubviews() {
        super.placeSubviews()
        signs.place(at: beside)
        signs.arrow.tintColor = stateLabel.textColor
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        signs.show(state, from: old, fast: fastAnimationDuration, slow: slowAnimationDuration)
    }
}

@preconcurrency @MainActor
open class MJRefreshBackGifFooter: MJRefreshBackStateFooter {
    private lazy var pictures = Pictures(in: self)
    open var gifView: UIImageView! { pictures.view }

    @discardableResult open func setImages(_ images: [Any], duration: TimeInterval, for state: MJRefreshState) -> Self {
        mj_h = max(mj_h, pictures.set(images, duration: duration, for: state))
        return self
    }
    @discardableResult open func setImages(_ images: [Any], for state: MJRefreshState) -> Self {
        mj_h = max(mj_h, pictures.set(images, duration: nil, for: state))
        return self
    }

    open override func prepare() {
        super.prepare()
        labelLeftInset = 20
    }

    open override var pullingPercent: CGFloat { didSet { pictures.pull(pullingPercent, in: state) } }

    open override func placeSubviews() {
        super.placeSubviews()
        gifView.contentMode = stateLabel.isHidden ? .center : .right
        gifView.frame = stateLabel.isHidden ? bounds : CGRect(x: 0, y: 0, width: max(0, beside.x), height: mj_h)
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        pictures.show(state)
    }
}

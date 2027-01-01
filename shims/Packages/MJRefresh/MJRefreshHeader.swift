import UIKit

@preconcurrency @MainActor
open class MJRefreshHeader: MJRefreshComponent {
    /// Under which name the time of the last refresh is kept.
    open var lastUpdatedTimeKey: String = MJRefreshHeaderLastUpdatedTimeKey { didSet { timeDidChange() } }
    open var lastUpdatedTime: Date? { UserDefaults.standard.object(forKey: lastUpdatedTimeKey) as? Date }
    open var ignoredScrollViewContentInsetTop: CGFloat = 0 { didSet { setNeedsLayout() } }
    open var isCollectionViewAnimationBug = false

    public convenience init(refreshingBlock: @escaping MJRefreshComponentAction) {
        self.init()
        self.refreshingBlock = refreshingBlock
    }

    public convenience init(refreshingTarget target: Any, refreshingAction action: Selector) {
        self.init()
        setRefreshingTarget(target, refreshingAction: action)
    }

    func timeDidChange() {}

    open override func prepare() {
        super.prepare()
        mj_h = MJRefreshHeaderHeight
    }

    open override func placeSubviews() {
        super.placeSubviews()
        let y = -mj_h - ignoredScrollViewContentInsetTop
        if mj_y != y { mj_y = y }
    }

    open override func scrollViewContentOffsetDidChange(_ change: [AnyHashable: Any]?) {
        super.scrollViewContentOffsetDidChange(change)
        guard let scroll = scrollView, state != .refreshing, window != nil else { return }
        scrollViewOriginalInset = scroll.mj_inset
        let start = -scrollViewOriginalInset.top, offset = scroll.contentOffset.y
        if scroll.isDragging {
            guard offset <= start else { return }
            pullingPercent = (start - offset) / mj_h
            if state == .idle, offset < start - mj_h { state = .pulling } else if state == .pulling, offset >= start - mj_h { state = .idle }
        } else if state == .pulling {
            beginRefreshing()
        } else if offset <= start {
            pullingPercent = min(pullingPercent, (start - offset) / mj_h)
        }
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        guard let scroll = scrollView else { return }
        if state == .idle, old == .refreshing {
            UserDefaults.standard.set(Date(), forKey: lastUpdatedTimeKey)
            timeDidChange()
            endRefreshingAnimationBeginAction?()
            UIView.animate(withDuration: slowAnimationDuration, delay: 0, options: .beginFromCurrentState) { [self] in
                narrow(scroll)
                if isAutomaticallyChangeAlpha { alpha = 0 }
            } completion: { [weak self] _ in
                guard let self else { return }
                pullingPercent = 0
                endRefreshingCompletionBlock?()
            }
        } else if state == .refreshing {
            scrollViewOriginalInset = scroll.mj_inset
            added = mj_h
            UIView.animate(withDuration: fastAnimationDuration, delay: 0, options: .beginFromCurrentState) { [self] in
                let offset = scroll.contentOffset.y
                scroll.contentInset.top += added
                scroll.adjustedContentInsetDidChange()
                // Only one who looks at the top sees it come.
                scroll.contentOffset.y = offset <= -scrollViewOriginalInset.top + 1 ? -scrollViewOriginalInset.top - mj_h : offset
            } completion: { [weak self] _ in self?.executeRefreshingCallback() }
        }
    }

    override func leave() {
        super.leave()
        if let scrollView { narrow(scrollView) }
    }

    /// The room for the header goes, and only what stood in it moves.
    private func narrow(_ scroll: UIScrollView) {
        let offset = scroll.contentOffset.y
        scroll.contentInset.top -= added
        added = 0
        // The list may still move by the difference at its next layout: here that is now.
        scroll.adjustedContentInsetDidChange()
        let place = max(offset, -scroll.adjustedContentInset.top)
        if scroll.contentOffset.y != place { scroll.contentOffset.y = place }
    }
}

@preconcurrency @MainActor
open class MJRefreshStateHeader: MJRefreshHeader {
    open var lastUpdatedTimeText: ((Date?) -> String)? { didSet { timeDidChange() } }
    open private(set) lazy var lastUpdatedTimeLabel: UILabel! = makeLabel()
    open private(set) lazy var stateLabel: UILabel! = makeLabel()
    open var labelLeftInset: CGFloat = MJRefreshLabelLeftInset { didSet { setNeedsLayout() } }
    private var titles: [MJRefreshState: String] = [:]

    @discardableResult open func setTitle(_ title: String, for state: MJRefreshState) -> Self {
        titles[state] = title
        stateLabel.text = titles[self.state]
        setNeedsLayout()
        return self
    }

    @discardableResult public func modifyLastUpdatedTimeText(_ handler: @escaping (Date?) -> String) -> Self { lastUpdatedTimeText = handler; return self }

    open override func prepare() {
        super.prepare()
        i18nDidChange()
    }

    open override func i18nDidChange() {
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshHeaderIdleText), for: .idle)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshHeaderPullingText), for: .pulling)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshHeaderRefreshingText), for: .refreshing)
        timeDidChange()
        super.i18nDidChange()
    }

    override func timeDidChange() {
        guard !lastUpdatedTimeLabel.isHidden else { return }
        if let lastUpdatedTimeText {
            lastUpdatedTimeLabel.text = lastUpdatedTimeText(lastUpdatedTime)
        } else {
            let first = Bundle.mj_localizedString(forKey: MJRefreshHeaderLastTimeText)
            if let time = lastUpdatedTime {
                let isToday = Calendar.current.isDateInToday(time), format = DateFormatter()
                let isThisYear = Calendar.current.component(.year, from: time) == Calendar.current.component(.year, from: Date())
                format.dateFormat = isToday ? "HH:mm" : isThisYear ? "MM-dd HH:mm" : "yyyy-MM-dd HH:mm"
                lastUpdatedTimeLabel.text = first + (isToday ? Bundle.mj_localizedString(forKey: MJRefreshHeaderDateTodayText) + " " : "") + format.string(from: time)
            } else {
                lastUpdatedTimeLabel.text = first + Bundle.mj_localizedString(forKey: MJRefreshHeaderNoneLastDateText)
            }
        }
        setNeedsLayout()
    }

    open override func placeSubviews() {
        super.placeSubviews()
        guard !stateLabel.isHidden else { return }
        // Those who placed the labels themselves keep their places.
        if stateLabel.constraints.isEmpty { stateLabel.frame = lastUpdatedTimeLabel.isHidden ? bounds : CGRect(x: 0, y: 0, width: mj_w, height: mj_h / 2) }
        if !lastUpdatedTimeLabel.isHidden, lastUpdatedTimeLabel.constraints.isEmpty { lastUpdatedTimeLabel.frame = CGRect(x: 0, y: mj_h / 2, width: mj_w, height: mj_h / 2) }
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        stateLabel.text = titles[state]
        timeDidChange()
    }

    /// Left of the texts, or in the middle when they are hidden.
    var beside: CGPoint {
        let width = stateLabel.isHidden ? 0 : max(stateLabel.mj_textWidth(), lastUpdatedTimeLabel.isHidden ? 0 : lastUpdatedTimeLabel.mj_textWidth())
        return CGPoint(x: mj_w / 2 - (stateLabel.isHidden ? 0 : width / 2 + labelLeftInset), y: mj_h / 2)
    }
}

@preconcurrency @MainActor
open class MJRefreshNormalHeader: MJRefreshStateHeader {
    private lazy var signs = Signs(in: self, image: Bundle.mj_arrowImage())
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
open class MJRefreshGifHeader: MJRefreshStateHeader {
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
        let isAlone = stateLabel.isHidden && lastUpdatedTimeLabel.isHidden
        gifView.contentMode = isAlone ? .center : .right
        gifView.frame = isAlone ? bounds : CGRect(x: 0, y: 0, width: max(0, beside.x), height: mj_h)
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        pictures.show(state)
    }
}

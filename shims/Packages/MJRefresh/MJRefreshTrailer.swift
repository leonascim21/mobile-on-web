import UIKit

/// At the right of a row that scrolls sideways. It tells the app and goes back at once.
@preconcurrency @MainActor
open class MJRefreshTrailer: MJRefreshComponent {
    open var ignoredScrollViewContentInsetRight: CGFloat = 0 { didSet { scrollViewContentSizeDidChange(nil) } }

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
        autoresizingMask = .flexibleHeight
        mj_w = MJRefreshTrailWidth
    }

    override func join(_ scroll: UIScrollView) {
        mj_h = scroll.bounds.height
        mj_y = 0
        scroll.alwaysBounceHorizontal = true
    }

    private var excess: CGFloat {
        guard let scroll = scrollView else { return 0 }
        return scroll.contentSize.width - (scroll.bounds.width - scroll.mj_insetL - scroll.mj_insetR)
    }

    open override func scrollViewContentSizeDidChange(_ change: [AnyHashable: Any]?) {
        super.scrollViewContentSizeDidChange(change)
        guard let scroll = scrollView else { return }
        let x = scroll.contentSize.width - min(excess, 0) + ignoredScrollViewContentInsetRight
        if mj_x != x { mj_x = x }
    }

    open override func scrollViewContentOffsetDidChange(_ change: [AnyHashable: Any]?) {
        super.scrollViewContentOffsetDidChange(change)
        guard let scroll = scrollView, state != .refreshing, window != nil else { return }
        let start = max(excess, 0) - scroll.mj_insetL, offset = scroll.contentOffset.x
        if scroll.isDragging {
            guard offset > start else { return }
            pullingPercent = (offset - start) / mj_w
            guard state != .noMoreData else { return }
            if state == .idle, offset > start + mj_w { state = .pulling } else if state == .pulling, offset <= start + mj_w { state = .idle }
        } else if state == .pulling {
            beginRefreshing()
        }
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        if state == .refreshing {
            executeRefreshingCallback()
            state = .idle
        } else if old == .refreshing {
            pullingPercent = 0
            endRefreshingCompletionBlock?()
        }
    }
}

@preconcurrency @MainActor
open class MJRefreshStateTrailer: MJRefreshTrailer {
    open private(set) lazy var stateLabel: UILabel! = makeLabel()
    private var titles: [MJRefreshState: String] = [:]

    @discardableResult open func setTitle(_ title: String, for state: MJRefreshState) -> Self {
        titles[state] = title
        stateLabel.text = titles[self.state]
        setNeedsLayout()
        return self
    }

    open override func prepare() {
        super.prepare()
        // One letter below the other.
        stateLabel.numberOfLines = 0
        stateLabel.font = .boldSystemFont(ofSize: 12)
        i18nDidChange()
    }

    open override func i18nDidChange() {
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshTrailerIdleText), for: .idle)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshTrailerPullingText), for: .pulling)
        setTitle(Bundle.mj_localizedString(forKey: MJRefreshTrailerPullingText), for: .refreshing)
        super.i18nDidChange()
    }

    open override func placeSubviews() {
        super.placeSubviews()
        if stateLabel.constraints.isEmpty { stateLabel.frame = CGRect(x: 0, y: mj_h / 2, width: mj_w, height: mj_h / 2) }
        stateLabel.contentMode = .top
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        stateLabel.text = titles[state]
    }
}

@preconcurrency @MainActor
open class MJRefreshNormalTrailer: MJRefreshStateTrailer {
    private lazy var signs = Signs(in: self, image: Bundle.mj_trailArrowImage())
    open var arrowView: UIImageView! { signs.arrow }

    open override func placeSubviews() {
        super.placeSubviews()
        signs.place(at: CGPoint(x: mj_w / 2, y: stateLabel.isHidden ? mj_h / 2 : mj_h / 2 - 24))
        signs.arrow.tintColor = stateLabel.textColor
    }

    override func stateDidChange(from old: MJRefreshState) {
        super.stateDidChange(from: old)
        if state != .refreshing { signs.show(state, from: old == .refreshing ? .pulling : old, fast: fastAnimationDuration, slow: slowAnimationDuration) }
    }
}

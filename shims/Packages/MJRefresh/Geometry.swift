import UIKit

public let MJRefreshLabelLeftInset: CGFloat = 25
public let MJRefreshHeaderHeight: CGFloat = 54
public let MJRefreshFooterHeight: CGFloat = 44
public let MJRefreshTrailWidth: CGFloat = 60
public let MJRefreshFastAnimationDuration: CGFloat = 0.25
public let MJRefreshSlowAnimationDuration: CGFloat = 0.4

extension UIView {
    public var mj_x: CGFloat { get { frame.origin.x } set { frame.origin.x = newValue } }
    public var mj_y: CGFloat { get { frame.origin.y } set { frame.origin.y = newValue } }
    public var mj_w: CGFloat { get { frame.width } set { frame.size.width = newValue } }
    public var mj_h: CGFloat { get { frame.height } set { frame.size.height = newValue } }
    public var mj_size: CGSize { get { frame.size } set { frame.size = newValue } }
    public var mj_origin: CGPoint { get { frame.origin } set { frame.origin = newValue } }
}

extension UIScrollView {
    /// With the safe area, as the library counts it. Setting a side keeps the safe area out again.
    public var mj_inset: UIEdgeInsets { adjustedContentInset }
    public var mj_insetT: CGFloat { get { mj_inset.top } set { contentInset.top += newValue - mj_inset.top } }
    public var mj_insetB: CGFloat { get { mj_inset.bottom } set { contentInset.bottom += newValue - mj_inset.bottom } }
    public var mj_insetL: CGFloat { get { mj_inset.left } set { contentInset.left += newValue - mj_inset.left } }
    public var mj_insetR: CGFloat { get { mj_inset.right } set { contentInset.right += newValue - mj_inset.right } }
    public var mj_offsetX: CGFloat { get { contentOffset.x } set { contentOffset.x = newValue } }
    public var mj_offsetY: CGFloat { get { contentOffset.y } set { contentOffset.y = newValue } }
    public var mj_contentW: CGFloat { get { contentSize.width } set { contentSize.width = newValue } }
    public var mj_contentH: CGFloat { get { contentSize.height } set { contentSize.height = newValue } }

    public func mj_totalDataCount() -> Int {
        switch self {
        case let table as UITableView: (0..<table.numberOfSections).reduce(0) { $0 + table.numberOfRows(inSection: $1) }
        case let grid as UICollectionView: (0..<grid.numberOfSections).reduce(0) { $0 + grid.numberOfItems(inSection: $1) }
        default: 0
        }
    }
}

extension UILabel {
    public func mj_textWidth() -> CGFloat {
        guard !(text ?? "").isEmpty else { return 0 }
        return sizeThatFits(CGSize(width: CGFloat.greatestFiniteMagnitude, height: .greatestFiniteMagnitude)).width.rounded(.up)
    }
}

import UIKit

nonisolated(unsafe) public let MJRefreshHeaderLastUpdatedTimeKey: String! = "MJRefreshHeaderLastUpdatedTimeKey"
nonisolated(unsafe) public let MJRefreshHeaderIdleText: String! = "MJRefreshHeaderIdleText"
nonisolated(unsafe) public let MJRefreshHeaderPullingText: String! = "MJRefreshHeaderPullingText"
nonisolated(unsafe) public let MJRefreshHeaderRefreshingText: String! = "MJRefreshHeaderRefreshingText"
nonisolated(unsafe) public let MJRefreshTrailerIdleText: String! = "MJRefreshTrailerIdleText"
nonisolated(unsafe) public let MJRefreshTrailerPullingText: String! = "MJRefreshTrailerPullingText"
nonisolated(unsafe) public let MJRefreshAutoFooterIdleText: String! = "MJRefreshAutoFooterIdleText"
nonisolated(unsafe) public let MJRefreshAutoFooterRefreshingText: String! = "MJRefreshAutoFooterRefreshingText"
nonisolated(unsafe) public let MJRefreshAutoFooterNoMoreDataText: String! = "MJRefreshAutoFooterNoMoreDataText"
nonisolated(unsafe) public let MJRefreshBackFooterIdleText: String! = "MJRefreshBackFooterIdleText"
nonisolated(unsafe) public let MJRefreshBackFooterPullingText: String! = "MJRefreshBackFooterPullingText"
nonisolated(unsafe) public let MJRefreshBackFooterRefreshingText: String! = "MJRefreshBackFooterRefreshingText"
nonisolated(unsafe) public let MJRefreshBackFooterNoMoreDataText: String! = "MJRefreshBackFooterNoMoreDataText"
nonisolated(unsafe) public let MJRefreshHeaderLastTimeText: String! = "MJRefreshHeaderLastTimeText"
nonisolated(unsafe) public let MJRefreshHeaderDateTodayText: String! = "MJRefreshHeaderDateTodayText"
nonisolated(unsafe) public let MJRefreshHeaderNoneLastDateText: String! = "MJRefreshHeaderNoneLastDateText"

extension Notification.Name {
    public static let MJRefreshDidChangeLanguage = Notification.Name("MJRefreshDidChangeLanguageNotification")
}

/// In English, and in Chinese for those who read Chinese.
private let texts: [String: (english: String, chinese: String)] = [
    "MJRefreshHeaderIdleText": ("Pull down to refresh", "下拉刷新"),
    "MJRefreshHeaderPullingText": ("Release to refresh", "松开刷新"),
    "MJRefreshHeaderRefreshingText": ("Loading…", "正在刷新…"),
    "MJRefreshTrailerIdleText": ("Slide to see more", "滑动查看更多"),
    "MJRefreshTrailerPullingText": ("Release to see more", "松开查看更多"),
    "MJRefreshAutoFooterIdleText": ("Tap or pull up to load more", "点击或上拉加载更多"),
    "MJRefreshAutoFooterRefreshingText": ("Loading…", "正在加载…"),
    "MJRefreshAutoFooterNoMoreDataText": ("No more data", "没有更多了"),
    "MJRefreshBackFooterIdleText": ("Pull up to load more", "上拉加载更多"),
    "MJRefreshBackFooterPullingText": ("Release to load more", "松开加载更多"),
    "MJRefreshBackFooterRefreshingText": ("Loading…", "正在加载…"),
    "MJRefreshBackFooterNoMoreDataText": ("No more data", "没有更多了"),
    "MJRefreshHeaderLastTimeText": ("Last updated: ", "最后更新："),
    "MJRefreshHeaderDateTodayText": ("Today", "今天"),
    "MJRefreshHeaderNoneLastDateText": ("Never", "无记录"),
]

@preconcurrency @MainActor
open class MJRefreshConfig: NSObject {
    open class var `default`: MJRefreshConfig { shared }
    private static let shared = MJRefreshConfig()

    /// Not the one of the browser: "en", "zh-Hans" …
    open var languageCode: String? { didSet { if languageCode != oldValue { NotificationCenter.default.post(name: .MJRefreshDidChangeLanguage, object: self) } } }
    open var i18nFilename: String?
    open var i18nBundle: Bundle?
}

extension Bundle {
    @preconcurrency @MainActor
    public class func mj_arrowImage() -> UIImage { UIImage(systemName: "arrow.down") ?? UIImage() }
    @preconcurrency @MainActor
    public class func mj_trailArrowImage() -> UIImage { UIImage(systemName: "arrow.left") ?? UIImage() }
    @preconcurrency @MainActor
    public class func mj_localizedString(forKey key: String) -> String { mj_localizedString(forKey: key, value: nil) }
    @preconcurrency @MainActor
    public class func mj_localizedString(forKey key: String, value: String?) -> String {
        let config = MJRefreshConfig.default
        let own = (config.i18nBundle ?? .main).localizedString(forKey: key, value: nil, table: config.i18nFilename)
        if own != key, !own.isEmpty { return own }
        guard let text = texts[key] else { return value ?? key }
        return (config.languageCode ?? Locale.preferredLanguages.first ?? "en").hasPrefix("zh") ? text.chinese : text.english
    }
}

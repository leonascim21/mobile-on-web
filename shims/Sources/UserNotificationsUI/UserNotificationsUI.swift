// A browser stand-in for Apple's UserNotificationsUI. Its extensions are not part of a demo, so nothing calls them.
@_exported import UIKit
@_exported import UserNotifications

public enum UNNotificationContentExtensionMediaPlayPauseButtonType: UInt, Sendable { case none = 0, `default`, overlay }
public enum UNNotificationContentExtensionResponseOption: UInt, Sendable { case doNotDismiss = 0, dismiss, dismissAndForwardAction }

@preconcurrency @MainActor
public protocol UNNotificationContentExtension: AnyObject {
    func didReceive(_ notification: UNNotification)
    @preconcurrency func didReceive(
        _ response: UNNotificationResponse, completionHandler completion: @escaping @Sendable (UNNotificationContentExtensionResponseOption) -> Void
    )
    var mediaPlayPauseButtonType: UNNotificationContentExtensionMediaPlayPauseButtonType { get }
    var mediaPlayPauseButtonFrame: CGRect { get }
    var mediaPlayPauseButtonTintColor: UIColor { get }
    func mediaPlay()
    func mediaPause()
}
extension UNNotificationContentExtension {
    @preconcurrency public func didReceive(
        _ response: UNNotificationResponse, completionHandler completion: @escaping @Sendable (UNNotificationContentExtensionResponseOption) -> Void
    ) { completion(.dismissAndForwardAction) }
    public var mediaPlayPauseButtonType: UNNotificationContentExtensionMediaPlayPauseButtonType { .none }
    public var mediaPlayPauseButtonFrame: CGRect { .zero }
    public var mediaPlayPauseButtonTintColor: UIColor { .tintColor }
    public func mediaPlay() {}
    public func mediaPause() {}
}

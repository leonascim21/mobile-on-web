// A browser stand-in for Apple's AppTrackingTransparency. Tracking is denied without asking, as on an iPhone
// whose owner has turned off "Allow Apps to Request to Track".
@_exported import Foundation

open class ATTrackingManager: NSObject {
    public enum AuthorizationStatus: UInt, Sendable { case notDetermined = 0, restricted, denied, authorized }

    open class var trackingAuthorizationStatus: AuthorizationStatus { .denied }

    @preconcurrency open class func requestTrackingAuthorization(completionHandler completion: @escaping @Sendable (AuthorizationStatus) -> Void) {
        DispatchQueue.main.async { completion(.denied) }
    }
    @discardableResult
    open class func requestTrackingAuthorization() async -> AuthorizationStatus { .denied }
}

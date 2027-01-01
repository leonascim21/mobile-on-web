// A browser stand-in for Apple's AdSupport. The advertising identifier is all zeros, as on an iPhone
// where tracking isn't allowed.
@_exported import Foundation

open class ASIdentifierManager: NSObject {
    private nonisolated(unsafe) static let one = ASIdentifierManager()

    open class func shared() -> ASIdentifierManager { one }
    open var advertisingIdentifier: UUID { UUID(uuid: (0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)) }
    open var isAdvertisingTrackingEnabled: Bool { false }
}

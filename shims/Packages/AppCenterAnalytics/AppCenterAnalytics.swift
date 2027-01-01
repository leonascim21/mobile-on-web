// A browser stand-in for App Center's analytics. No event is sent.
import AppCenter
import Foundation

public struct Flags: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let `default` = Flags(rawValue: 1), normal = Flags(rawValue: 1), critical = Flags(rawValue: 2)
}

public final class EventProperties: NSObject {
    public func setEventProperty(_ value: String, forKey key: String) {}
    public func setEventProperty(_ value: Double, forKey key: String) {}
    public func setEventProperty(_ value: Int64, forKey key: String) {}
    public func setEventProperty(_ value: Bool, forKey key: String) {}
    public func setEventProperty(_ value: Date, forKey key: String) {}
}
public typealias MSEventProperties = EventProperties

public final class Analytics: ServiceAbstract {
    public class func trackEvent(_ eventName: String) {}
    public class func trackEvent(_ eventName: String, withProperties properties: [String: String]?) {}
    public class func trackEvent(_ eventName: String, withProperties properties: [String: String]?, flags: Flags) {}
    public class func trackEvent(_ eventName: String, withTypedProperties properties: EventProperties?) {}
    public class func trackEvent(_ eventName: String, withTypedProperties properties: EventProperties?, flags: Flags) {}
    public class func pause() {}
    public class func resume() {}
    public class var transmissionInterval: UInt { get { 3 } set {} }
    public class func enableManualSessionTracker() {}
    public class func startSession() {}
}
public typealias MSAnalytics = Analytics

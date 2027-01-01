// A browser stand-in for App Center, which is in Objective-C and was closed in 2025. Nothing is started or
// sent. Its classes begin with MS up to version 3.
import Foundation

public enum LogLevel: UInt, Sendable { case verbose = 2, debug, info, warning, error, assert, none = 99 }
public typealias MSLogLevel = LogLevel

/// What `AppCenter.start` takes: `[Analytics.self, Crashes.self]`.
open class ServiceAbstract: NSObject {
    open class var enabled: Bool { get { false } set {} }
    open class func setEnabled(_ isEnabled: Bool) {}
}

public final class AppCenter: NSObject {
    public class func start(withAppSecret appSecret: String?, services: [AnyClass]) {}
    public class func start(_ appSecret: String?, withServices services: [AnyClass]) {}
    public class func start(services: [AnyClass]) {}
    public class func startService(_ service: AnyClass) {}
    public class func startFromLibrary(services: [AnyClass]) {}
    public class func configure() {}
    public class func configure(withAppSecret appSecret: String?) {}
    public class var isConfigured: Bool { false }
    public class var enabled: Bool { get { false } set {} }
    public class func setEnabled(_ isEnabled: Bool) {}
    public class var networkRequestsAllowed: Bool { get { false } set {} }
    public class var logLevel: LogLevel { get { .none } set {} }
    public class func setLogLevel(_ logLevel: LogLevel) {}
    public class var logUrl: String? { get { nil } set {} }
    public class func setLogUrl(_ logUrl: String?) {}
    public class var userId: String? { get { nil } set {} }
    public class func setUserId(_ userId: String?) {}
    public class var countryCode: String? { get { nil } set {} }
    public class func setCountryCode(_ countryCode: String?) {}
    public class func setMaxStorageSize(_ sizeInBytes: Int, completionHandler: @escaping (Bool) -> Void) { completionHandler(true) }
    public class var installId: UUID { UUID(uuid: (0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0)) }
    public class var sdkVersion: String { "" }
}
public typealias MSAppCenter = AppCenter

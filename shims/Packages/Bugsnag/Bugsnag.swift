// A browser stand-in for Bugsnag, which is in Objective-C. Nothing is reported.
import Foundation

public enum BSGSeverity: UInt, Sendable { case error = 0, warning, info }
public enum BSGBreadcrumbType: UInt, Sendable { case error = 0, log, navigation, process, request, state, user, manual }
public typealias BugsnagOnErrorBlock = (BugsnagEvent) -> Bool
public typealias BugsnagOnSessionBlock = (BugsnagSession) -> Bool
public typealias BugsnagOnBreadcrumbBlock = (BugsnagBreadcrumb) -> Bool

/// Values the app adds, which it can read again.
open class BugsnagMetadataStore: NSObject {
    private var sections: [String: [AnyHashable: Any]] = [:]
    open func addMetadata(_ metadata: [AnyHashable: Any], section sectionName: String) { sections[sectionName, default: [:]].merge(metadata) { $1 } }
    open func addMetadata(_ metadata: Any?, key: String, section sectionName: String) { sections[sectionName, default: [:]][key] = metadata }
    open func getMetadata(section sectionName: String) -> [AnyHashable: Any]? { sections[sectionName] }
    open func getMetadata(section sectionName: String, key: String) -> Any? { sections[sectionName]?[key] }
    open func clearMetadata(section sectionName: String) { sections[sectionName] = nil }
    open func clearMetadata(section sectionName: String, key: String) { sections[sectionName]?[key] = nil }
}

open class BugsnagUser: NSObject {
    public let id: String?, name: String?, email: String?
    init(id: String? = nil, name: String? = nil, email: String? = nil) { (self.id, self.name, self.email) = (id, name, email) }
}

open class BugsnagBreadcrumb: NSObject {
    open var message = ""
    open var type = BSGBreadcrumbType.manual
    open var metadata: [AnyHashable: Any] = [:]
    public let timestamp: Date? = Date()
}

open class BugsnagFeatureFlag: NSObject {
    public let name: String, variant: String?
    public init(name: String) { self.name = name; variant = nil }
    public init(name: String, variant: String?) { (self.name, self.variant) = (name, variant) }
}

open class BugsnagSession: NSObject {
    open var id = ""
    open var startedAt = Date()
}

open class BugsnagError: NSObject {
    open var errorClass: String?
    open var errorMessage: String?
}

open class BugsnagLastRunInfo: NSObject {
    public let consecutiveLaunchCrashes: UInt = 0
    public let crashed = false, crashedDuringLaunch = false
}

/// What a report would hold. Nobody makes one.
open class BugsnagEvent: BugsnagMetadataStore {
    open var context: String?
    open var errors: [BugsnagError] = []
    open var groupingHash: String?
    open var severity = BSGSeverity.warning
    open var unhandled = false
    open var user = BugsnagUser()
    open var apiKey: String?
    open var breadcrumbs: [BugsnagBreadcrumb] = []
    open var originalError: Any?
    open func setUser(_ userId: String?, withEmail email: String?, andName name: String?) { user = BugsnagUser(id: userId, name: name, email: email) }
}

open class BugsnagErrorTypes: NSObject {
    open var appHangs = true, ooms = true, thermalKills = true, unhandledExceptions = true, signals = true, cppExceptions = true, machExceptions = true, unhandledRejections = true
}

open class BugsnagEndpointConfiguration: NSObject {
    open var notify = "", sessions = ""
    public init(notify: String, sessions: String) { (self.notify, self.sessions) = (notify, sessions) }
}

open class BugsnagConfiguration: BugsnagMetadataStore, _FieldCopying {
    open var apiKey: String
    open var releaseStage: String?
    open var enabledReleaseStages: Set<String>?
    open var redactedKeys: Set<AnyHashable>?
    open var discardClasses: Set<AnyHashable>?
    open var context: String?
    open var appVersion: String?
    open var bundleVersion: String?
    open var appType: String?
    open var autoDetectErrors = true
    open var autoTrackSessions = true
    open var attemptDeliveryOnCrash = false
    open var persistUser = true
    open var launchDurationMillis: UInt = 5000
    open var sendLaunchCrashesSynchronously = true
    open var appHangThresholdMillis: UInt = 0
    open var reportBackgroundAppHangs = false
    open var maxBreadcrumbs: UInt = 100
    open var maxPersistedEvents: UInt = 32
    open var maxPersistedSessions: UInt = 128
    open var enabledErrorTypes = BugsnagErrorTypes()
    open var endpoints = BugsnagEndpointConfiguration(notify: "", sessions: "")
    open private(set) var user = BugsnagUser()

    public init(_ apiKey: String) { self.apiKey = apiKey }
    /// The app's own settings are for the real one.
    open class func loadConfig() -> BugsnagConfiguration { BugsnagConfiguration("") }
    open func setUser(_ userId: String?, withEmail email: String?, andName name: String?) { user = BugsnagUser(id: userId, name: name, email: email) }
    @discardableResult open func addOnSendError(block: @escaping BugsnagOnErrorBlock) -> NSObjectProtocol { NSObject() }
    @discardableResult open func addOnSession(block: @escaping BugsnagOnSessionBlock) -> NSObjectProtocol { NSObject() }
    @discardableResult open func addOnBreadcrumb(block: @escaping BugsnagOnBreadcrumbBlock) -> NSObjectProtocol { NSObject() }
    open func addFeatureFlag(name: String) {}
    open func addFeatureFlag(name: String, variant: String?) {}
}

open class BugsnagClient: BugsnagMetadataStore {
    open var context: String?
    open private(set) var user = BugsnagUser()
    open var lastRunInfo: BugsnagLastRunInfo? { nil }
    open var breadcrumbs: [BugsnagBreadcrumb] { [] }
    open func setUser(_ userId: String?, withEmail email: String?, andName name: String?) { user = BugsnagUser(id: userId, name: name, email: email) }
    open func notifyError(_ error: any Error) {}
    open func notifyError(_ error: any Error, block: BugsnagOnErrorBlock?) {}
    open func notify(_ exception: NSException) {}
    open func notify(_ exception: NSException, block: BugsnagOnErrorBlock?) {}
    open func leaveBreadcrumb(withMessage message: String) {}
    open func leaveBreadcrumb(_ message: String, metadata: [AnyHashable: Any]?, type: BSGBreadcrumbType) {}
    open func markLaunchCompleted() {}
    open func startSession() {}
    open func pauseSession() {}
    @discardableResult open func resumeSession() -> Bool { false }
}

public final class Bugsnag: NSObject {
    nonisolated(unsafe) private static let client = BugsnagClient()
    nonisolated(unsafe) private static var hasStarted = false

    @discardableResult public class func start() -> BugsnagClient {
        hasStarted = true
        return client
    }
    @discardableResult public class func start(withApiKey apiKey: String) -> BugsnagClient { start() }
    @discardableResult public class func start(with configuration: BugsnagConfiguration) -> BugsnagClient { start() }
    public class func isStarted() -> Bool { hasStarted }
    public class var lastRunInfo: BugsnagLastRunInfo? { nil }
    public class func appDidCrashLastLaunch() -> Bool { false }
    public class func markLaunchCompleted() {}

    public class func notifyError(_ error: any Error) {}
    public class func notifyError(_ error: any Error, block: BugsnagOnErrorBlock?) {}
    public class func notify(_ exception: NSException) {}
    public class func notify(_ exception: NSException, block: BugsnagOnErrorBlock?) {}

    public class func leaveBreadcrumb(withMessage message: String) {}
    public class func leaveBreadcrumb(forNotificationName notificationName: String) {}
    public class func leaveBreadcrumb(_ message: String, metadata: [AnyHashable: Any]?, type: BSGBreadcrumbType) {}
    public class func breadcrumbs() -> [BugsnagBreadcrumb] { [] }
    public class func startSession() {}
    public class func pauseSession() {}
    @discardableResult public class func resumeSession() -> Bool { false }
    public class func setContext(_ context: String?) { client.context = context }
    public class func context() -> String? { client.context }
    public class func user() -> BugsnagUser { client.user }
    public class func setUser(_ userId: String?, withEmail email: String?, andName name: String?) { client.setUser(userId, withEmail: email, andName: name) }
    public class func addFeatureFlag(name: String) {}
    public class func addFeatureFlag(name: String, variant: String?) {}
    public class func addFeatureFlags(_ featureFlags: [BugsnagFeatureFlag]) {}
    public class func clearFeatureFlag(name: String) {}
    public class func clearFeatureFlags() {}

    public class func addMetadata(_ metadata: [AnyHashable: Any], section sectionName: String) { client.addMetadata(metadata, section: sectionName) }
    public class func addMetadata(_ metadata: Any?, key: String, section sectionName: String) { client.addMetadata(metadata, key: key, section: sectionName) }
    public class func getMetadata(section sectionName: String) -> [AnyHashable: Any]? { client.getMetadata(section: sectionName) }
    public class func getMetadata(section sectionName: String, key: String) -> Any? { client.getMetadata(section: sectionName, key: key) }
    public class func clearMetadata(section sectionName: String) { client.clearMetadata(section: sectionName) }
    public class func clearMetadata(section sectionName: String, key: String) { client.clearMetadata(section: sectionName, key: key) }
    @discardableResult public class func addOnSession(block: @escaping BugsnagOnSessionBlock) -> NSObjectProtocol { NSObject() }
    @discardableResult public class func addOnBreadcrumb(block: @escaping BugsnagOnBreadcrumbBlock) -> NSObjectProtocol { NSObject() }
}

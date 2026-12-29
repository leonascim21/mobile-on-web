// A browser stand-in for Firebase Crashlytics. What an app reports goes nowhere.
@_exported import FirebaseCore

public final class StackFrame: NSObject {
    public init(symbol: String, file: String, line: Int) {}
    public init(address: UInt) {}
}

public final class ExceptionModel: NSObject {
    public var stackTrace: [StackFrame] = []
    public init(name: String, reason: String) {}
}

public final class Crashlytics: NSObject, @unchecked Sendable {
    private static let one = Crashlytics()
    private var isEnabled = true
    public class func crashlytics() -> Crashlytics { one }

    public func log(_ msg: String) {}
    public func log(format: String, arguments: CVaListPointer) {}
    public func setCustomValue(_ value: Any?, forKey key: String) {}
    public func setCustomKeysAndValues(_ keysAndValues: [AnyHashable: Any]) {}
    public func setUserID(_ userID: String?) {}
    public func record(error: any Error) {}
    public func record(error: any Error, userInfo: [String: Any]?) {}
    public func record(exceptionModel: ExceptionModel) {}
    public func didCrashDuringPreviousExecution() -> Bool { false }
    public func setCrashlyticsCollectionEnabled(_ enabled: Bool) { isEnabled = enabled }
    public func isCrashlyticsCollectionEnabled() -> Bool { isEnabled }
    public func checkForUnsentReports(completion: @escaping (Bool) -> Void) { completion(false) }
    public func checkForUnsentReports() async -> Bool { false }
    public func sendUnsentReports() {}
    public func deleteUnsentReports() {}
}

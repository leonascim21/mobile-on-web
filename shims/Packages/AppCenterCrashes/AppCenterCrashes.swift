// A browser stand-in for App Center's crash reports. There never is one.
import AppCenter
import Foundation

public enum UserConfirmation: UInt, Sendable { case dontSend = 0, send, always }
public typealias MSUserConfirmation = UserConfirmation

open class ErrorReport: NSObject {
    open var incidentIdentifier: String? { nil }
    open var reporterKey: String? { nil }
    open var signal: String? { nil }
    open var exceptionName: String? { nil }
    open var exceptionReason: String? { nil }
    open var appStartTime: Date? { nil }
    open var appErrorTime: Date? { nil }
}
public typealias MSErrorReport = ErrorReport

open class ErrorAttachmentLog: NSObject {
    public init?(filename: String?, attachmentBinary: Data, contentType: String) {}
    public init?(filename: String?, attachmentText: String) {}
    open class func attachment(withText text: String, filename: String?) -> ErrorAttachmentLog? { ErrorAttachmentLog(filename: filename, attachmentText: text) }
    open class func attachment(withBinary data: Data, filename: String?, contentType: String) -> ErrorAttachmentLog? { ErrorAttachmentLog(filename: filename, attachmentBinary: data, contentType: contentType) }
}
public typealias MSErrorAttachmentLog = ErrorAttachmentLog

public protocol CrashesDelegate: NSObjectProtocol {
    func crashes(_ crashes: Crashes, shouldProcess errorReport: ErrorReport) -> Bool
    func attachments(with crashes: Crashes, for errorReport: ErrorReport) -> [ErrorAttachmentLog]?
    func crashes(_ crashes: Crashes, willSend errorReport: ErrorReport)
    func crashes(_ crashes: Crashes, didSucceedSending errorReport: ErrorReport)
    func crashes(_ crashes: Crashes, didFailSending errorReport: ErrorReport, withError error: (any Error)?)
}

extension CrashesDelegate {
    public func crashes(_ crashes: Crashes, shouldProcess errorReport: ErrorReport) -> Bool { true }
    public func attachments(with crashes: Crashes, for errorReport: ErrorReport) -> [ErrorAttachmentLog]? { nil }
    public func crashes(_ crashes: Crashes, willSend errorReport: ErrorReport) {}
    public func crashes(_ crashes: Crashes, didSucceedSending errorReport: ErrorReport) {}
    public func crashes(_ crashes: Crashes, didFailSending errorReport: ErrorReport, withError error: (any Error)?) {}
}
public typealias MSCrashesDelegate = CrashesDelegate

public final class Crashes: ServiceAbstract {
    public class var hasCrashedInLastSession: Bool { false }
    public class var hasReceivedMemoryWarningInLastSession: Bool { false }
    public class var lastSessionCrashReport: ErrorReport? { nil }
    public class var delegate: (any CrashesDelegate)? { get { nil } set {} }
    public class func setDelegate(_ delegate: (any CrashesDelegate)?) {}
    public class var userConfirmationHandler: (([ErrorReport]) -> Bool)? { get { nil } set {} }
    public class func setUserConfirmationHandler(_ userConfirmationHandler: (([ErrorReport]) -> Bool)?) {}
    public class func notify(with userConfirmation: UserConfirmation) {}
    public class func generateTestCrash() {}
    public class func disableMachExceptionHandler() {}
    @discardableResult public class func trackError(_ error: any Error, properties: [String: String]?, attachments: [ErrorAttachmentLog]?) -> String { "" }
}
public typealias MSCrashes = Crashes

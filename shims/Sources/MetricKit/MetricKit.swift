// A browser stand-in for Apple's MetricKit. The system makes no reports about a web page, as it makes none
// about an app in the iPhone simulator, so nothing is ever delivered, and signposts aren't measured.
@_exported import Foundation
@_exported import os

@preconcurrency
public protocol MXMetricManagerSubscriber: AnyObject {
    func didReceive(_ payloads: [MXMetricPayload])
    func didReceive(_ payloads: [MXDiagnosticPayload])
}

extension MXMetricManagerSubscriber {
    public func didReceive(_ payloads: [MXMetricPayload]) {}
    public func didReceive(_ payloads: [MXDiagnosticPayload]) {}
}

open class MXMetricManager: NSObject {
    private nonisolated(unsafe) static let manager = MXMetricManager()
    private nonisolated(unsafe) static var launchTasks: Set<MXLaunchTaskID> = []

    open class var shared: MXMetricManager { manager }
    open var pastPayloads: [MXMetricPayload] { [] }
    open var pastDiagnosticPayloads: [MXDiagnosticPayload] { [] }
    open func add(_ subscriber: any MXMetricManagerSubscriber) {}
    open func remove(_ subscriber: any MXMetricManagerSubscriber) {}
    open class func makeLogHandle(category: String) -> OSLog {
        OSLog(subsystem: Bundle.main.bundleIdentifier ?? "", category: category)
    }

    /// Launches aren't measured, but a task that is started twice or never started is the error it is on an iPhone.
    open class func extendLaunchMeasurement(forTaskID taskID: MXLaunchTaskID) throws {
        guard launchTasks.insert(taskID).inserted else { throw MXError(.launchTaskDuplicated) }
    }
    open class func finishExtendedLaunchMeasurement(forTaskID taskID: MXLaunchTaskID) throws {
        guard launchTasks.remove(taskID) != nil else { throw MXError(.launchTaskUnknown) }
    }
}

public struct MXLaunchTaskID: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
}

public let MXErrorDomain = MXError.errorDomain

public struct MXError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case launchTaskInvalidID = 0, launchTaskMaxCount, launchTaskPastDeadline, launchTaskDuplicated, launchTaskUnknown, launchTaskInternalFailure

        /// Lets `catch MXError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? MXError)?.code == code }
    }
    public static var errorDomain: String { "MXErrorDomain" }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }

    public static var launchTaskInvalidID: Code { .launchTaskInvalidID }
    public static var launchTaskMaxCount: Code { .launchTaskMaxCount }
    public static var launchTaskPastDeadline: Code { .launchTaskPastDeadline }
    public static var launchTaskDuplicated: Code { .launchTaskDuplicated }
    public static var launchTaskUnknown: Code { .launchTaskUnknown }
    public static var launchTaskInternalFailure: Code { .launchTaskInternalFailure }
}

public func mxSignpost(
    _ type: OSSignpostType, dso: UnsafeRawPointer? = nil, log: OSLog, name: StaticString, signpostID: OSSignpostID = .exclusive,
    _ format: StaticString = "", _ arguments: [any CVarArg] = []
) {}
public func mxSignpostAnimationIntervalBegin(
    dso: UnsafeRawPointer? = nil, log: OSLog, name: StaticString, signpostID: OSSignpostID = .exclusive,
    _ format: StaticString = "", _ arguments: [any CVarArg] = []
) {}

// MARK: - MetricManager

public final class MetricManager: Sendable {
    public let enabledStateReportingDomains: Set<StateReportingDomain>
    public init(enabledStateReportingDomains: Set<StateReportingDomain>) { self.enabledStateReportingDomains = enabledStateReportingDomains }
    public convenience init() { self.init(enabledStateReportingDomains: []) }

    /// These wait for ever, as no report is made.
    public var metricReports: some AsyncSequence<MetricReport, Never> { AsyncStream { _ in } }
    public var diagnosticReports: some AsyncSequence<DiagnosticReport, Never> { AsyncStream { _ in } }

    public static func logHandle(category: String) -> OSLog { MXMetricManager.makeLogHandle(category: category) }

    /// Runs the task. How long the launch takes isn't measured.
    @MainActor
    public func trackLaunchTask<Result, Failure: Error>(
        id: LaunchTaskID, onTrackingError: ((LaunchTaskError) -> Void)? = nil, _ operation: () throws(Failure) -> Result
    ) throws(Failure) -> Result { try operation() }
    @MainActor
    public func trackLaunchTask<Result, Failure: Error>(
        id: LaunchTaskID, onTrackingError: ((LaunchTaskError) -> Void)? = nil, _ operation: () async throws(Failure) -> Result
    ) async throws(Failure) -> Result { try await operation() }

    public struct LaunchTaskError: Error, Sendable {
        public enum Reason: Int, Sendable { case invalidID = 0, maxCountExceeded, pastDeadline, duplicateTask, taskUnknown, internalFailure }
        public let taskID: LaunchTaskID
        public let reason: Reason
    }

    public struct ReportedState: Codable, Hashable, Sendable {
        public let domain: String
        public let label: String
        public let duration: Measurement<UnitDuration>
    }
}

public struct LaunchTaskID: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
}

public struct StateReportingDomain: RawRepresentable, Codable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
}

// A browser stand-in for Apple's ExposureNotification. A web page can't exchange codes with the phones
// around it, so it is as if the visitor had met nobody: switching it on succeeds without a question, a
// check finds no exposure, and there are no keys of the visitor's own to share.
@_exported import Foundation

public typealias ENAttenuation = UInt8
public typealias ENIntervalNumber = UInt32
public typealias ENRiskLevel = UInt8
public typealias ENRiskLevelValue = UInt8
public typealias ENRiskScore = UInt8
public typealias ENErrorHandler = ((any Error)?) -> Void
public typealias ENActivityHandler = (ENActivityFlags) -> Void
public typealias ENDetectExposuresHandler = (ENExposureDetectionSummary?, (any Error)?) -> Void
public typealias ENDiagnosisKeysAvailableHandler = ([ENTemporaryExposureKey]) -> Void
public typealias ENGetDiagnosisKeysHandler = ([ENTemporaryExposureKey]?, (any Error)?) -> Void
public typealias ENGetExposureInfoHandler = ([ENExposureInfo]?, (any Error)?) -> Void
public typealias ENGetExposureWindowsHandler = ([ENExposureWindow]?, (any Error)?) -> Void
public typealias ENGetUserTraveledHandler = (Bool, (any Error)?) -> Void

public enum ENAuthorizationStatus: Int, Sendable { case unknown = 0, restricted, notAuthorized, authorized }
public enum ENStatus: Int, Sendable { case unknown = 0, active, disabled, bluetoothOff, restricted, paused, unauthorized }

public struct ENActivityFlags: OptionSet, Sendable {
    public let rawValue: UInt32
    public init(rawValue: UInt32) { self.rawValue = rawValue }
    public static let reserved1 = Self(rawValue: 1 << 0)
    public static let reserved2 = Self(rawValue: 1 << 1)
    public static let periodicRun = Self(rawValue: 1 << 2)
    public static let preAuthorizedKeyReleaseNotificationTapped = Self(rawValue: 1 << 3)
}

/// Does something a moment later. A page has one thread, so anything can be handed over.
private func later(_ queue: DispatchQueue, _ work: @escaping () -> Void) {
    nonisolated(unsafe) let work = work
    queue.async { work() }
}

open class ENManager: NSObject {
    // The visitor answers for the whole app. A page has one thread.
    nonisolated(unsafe) private static var isAuthorized = false
    nonisolated(unsafe) private static var isOn = false
    private var isActivated = false, isInvalidated = false

    open class var authorizationStatus: ENAuthorizationStatus { isAuthorized ? .authorized : .unknown }
    open var exposureNotificationEnabled: Bool { isActivated && Self.isOn }
    open var exposureNotificationStatus: ENStatus { isActivated ? (Self.isOn ? .active : .disabled) : .unknown }
    open var dispatchQueue = DispatchQueue.main
    open var activityHandler: ENActivityHandler?
    open var invalidationHandler: (() -> Void)?
    open var diagnosisKeysAvailableHandler: ENDiagnosisKeysAvailableHandler?
    public override init() { super.init() }

    /// Answers a moment later, with what is wrong if something is.
    private func answer(needsToBeOn: Bool = false, _ work: @escaping ((any Error)?) -> Void) {
        later(dispatchQueue) { [self] in
            if isInvalidated { return work(ENError(.invalidated)) }
            if !isActivated { return work(ENError(.apiMisuse)) }
            work(needsToBeOn && !Self.isOn ? ENError(.notEnabled) : nil)
        }
    }
    private func finished() -> Progress {
        let progress = Progress(totalUnitCount: 1)
        progress.completedUnitCount = 1
        return progress
    }

    @preconcurrency open func activate(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later(dispatchQueue) { [self] in
            guard !isInvalidated else { return completionHandler(ENError(.invalidated)) }
            isActivated = true
            completionHandler(nil)
        }
    }
    open func invalidate() {
        guard !isInvalidated else { return }
        isInvalidated = true
        isActivated = false
        later(dispatchQueue) { [self] in
            invalidationHandler?()
            (invalidationHandler, activityHandler, diagnosisKeysAvailableHandler) = (nil, nil, nil)
        }
    }
    @preconcurrency open func setExposureNotificationEnabled(_ enabled: Bool, completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        answer { error in
            if error == nil {
                Self.isOn = enabled
                if enabled { Self.isAuthorized = true }
            }
            completionHandler(error)
        }
    }

    // MARK: Exposures

    @discardableResult
    open func detectExposures(configuration: ENExposureConfiguration, diagnosisKeyURLs: [URL], completionHandler: @escaping ENDetectExposuresHandler) -> Progress {
        answer(needsToBeOn: true) { error in completionHandler(error == nil ? ENExposureDetectionSummary() : nil, error) }
        return finished()
    }
    @discardableResult
    open func detectExposures(configuration: ENExposureConfiguration, completionHandler: @escaping ENDetectExposuresHandler) -> Progress {
        detectExposures(configuration: configuration, diagnosisKeyURLs: [], completionHandler: completionHandler)
    }
    @discardableResult
    open func getExposureInfo(summary: ENExposureDetectionSummary, userExplanation: String, completionHandler: @escaping ENGetExposureInfoHandler) -> Progress {
        answer(needsToBeOn: true) { error in completionHandler(error == nil ? [] : nil, error) }
        return finished()
    }
    @discardableResult
    open func getExposureWindows(summary: ENExposureDetectionSummary, completionHandler: @escaping ENGetExposureWindowsHandler) -> Progress {
        answer(needsToBeOn: true) { error in completionHandler(error == nil ? [] : nil, error) }
        return finished()
    }

    // MARK: The visitor's own keys

    @preconcurrency open func getDiagnosisKeys(completionHandler: @escaping @Sendable ([ENTemporaryExposureKey]?, (any Error)?) -> Void) {
        answer(needsToBeOn: true) { error in completionHandler(error == nil ? [] : nil, error) }
    }
    @preconcurrency open func getTestDiagnosisKeys(completionHandler: @escaping @Sendable ([ENTemporaryExposureKey]?, (any Error)?) -> Void) {
        getDiagnosisKeys(completionHandler: completionHandler)
    }
    @preconcurrency open func preAuthorizeDiagnosisKeys(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        answer(needsToBeOn: true) { completionHandler($0) }
    }
    @preconcurrency open func requestPreAuthorizedDiagnosisKeys(completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        answer(needsToBeOn: true) { [self] error in
            completionHandler(error)
            if error == nil { diagnosisKeysAvailableHandler?([]) }
        }
    }
    @preconcurrency open func getUserTraveled(completionHandler: @escaping @Sendable (Bool, (any Error)?) -> Void) {
        answer(needsToBeOn: true) { completionHandler(false, $0) }
    }

    // MARK: With async

    private nonisolated(nonsending) func wait(_ start: (@escaping @Sendable ((any Error)?) -> Void) -> Void) async throws {
        try await withCheckedThrowingContinuation { (done: CheckedContinuation<Void, any Error>) in
            start { error in if let error { done.resume(throwing: error) } else { done.resume() } }
        }
    }
    nonisolated(nonsending) open func activate() async throws { try await wait { activate(completionHandler: $0) } }
    nonisolated(nonsending) open func setExposureNotificationEnabled(_ enabled: Bool) async throws {
        try await wait { setExposureNotificationEnabled(enabled, completionHandler: $0) }
    }
    nonisolated(nonsending) open func diagnosisKeys() async throws -> [ENTemporaryExposureKey] {
        try await wait { done in getDiagnosisKeys { done($1) } }
        return []
    }
    nonisolated(nonsending) open func testDiagnosisKeys() async throws -> [ENTemporaryExposureKey] { try await diagnosisKeys() }
    nonisolated(nonsending) open func preAuthorizeDiagnosisKeys() async throws { try await wait { preAuthorizeDiagnosisKeys(completionHandler: $0) } }
    nonisolated(nonsending) open func requestPreAuthorizedDiagnosisKeys() async throws {
        try await wait { requestPreAuthorizedDiagnosisKeys(completionHandler: $0) }
    }
    nonisolated(nonsending) open func userTraveled() async throws -> Bool {
        try await wait { done in getUserTraveled { done($1) } }
        return false
    }
}

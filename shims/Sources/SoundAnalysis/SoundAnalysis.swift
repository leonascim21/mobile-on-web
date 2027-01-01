// A browser stand-in for Apple's SoundAnalysis. The model that knows sounds is a part of iOS, so listening goes on
// without recognizing anything, and analyzing a file says that it failed.
@_exported import AVFoundation
@_exported import CoreMedia
@_exported import Foundation
#if canImport(CoreML)
@_exported import CoreML
#endif

public protocol SNRequest: NSObjectProtocol {}
public protocol SNResult: NSObjectProtocol {}

@preconcurrency
public protocol SNResultsObserving: NSObjectProtocol {
    func request(_ request: any SNRequest, didProduce result: any SNResult)
    func request(_ request: any SNRequest, didFailWithError error: any Error)
    func requestDidComplete(_ request: any SNRequest)
}
extension SNResultsObserving {
    public func request(_ request: any SNRequest, didFailWithError error: any Error) {}
    public func requestDidComplete(_ request: any SNRequest) {}
}

public enum SNTimeDurationConstraint: Hashable, Sendable {
    case enumeratedDurations([CMTime])
    case durationRange(CMTimeRange)
}

public struct SNClassifierIdentifier: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let version1 = SNClassifierIdentifier(rawValue: "SNClassifierIdentifierVersion1")
}

open class SNClassifySoundRequest: NSObject, SNRequest {
    open var overlapFactor = 0.5
    open var windowDuration = CMTime(seconds: 3, preferredTimescale: 48000)
    open var windowDurationConstraint: SNTimeDurationConstraint {
        .durationRange(CMTimeRange(start: CMTime(seconds: 0.5, preferredTimescale: 48000), duration: CMTime(seconds: 14.5, preferredTimescale: 48000)))
    }
    open var knownClassifications: [String] { [] }
    public init(classifierIdentifier: SNClassifierIdentifier) throws {
        guard classifierIdentifier == .version1 else { throw SNError(.invalidModel) }
        super.init()
    }
    #if canImport(CoreML)
    public init(mlModel: MLModel) throws { super.init() }
    #endif
}

open class SNClassification: NSObject, @unchecked Sendable {
    public let identifier: String
    public let confidence: Double
    init(identifier: String, confidence: Double) {
        self.identifier = identifier
        self.confidence = confidence
        super.init()
    }
}
open class SNClassificationResult: NSObject, SNResult, @unchecked Sendable {
    override init() { super.init() }
    open var classifications: [SNClassification] { [] }
    open var timeRange: CMTimeRange { .invalid }
    open func classification(forIdentifier identifier: String) -> SNClassification? { nil }
}

/// The requests of an analyzer. It keeps their observers no longer than the app does.
private struct Observed {
    let request: any SNRequest
    weak var observer: (any SNResultsObserving)?
}

open class SNAudioStreamAnalyzer: NSObject {
    private var requests: [Observed] = []
    public init(format: AVAudioFormat) { super.init() }
    open func add(_ request: any SNRequest, withObserver observer: any SNResultsObserving) throws {
        remove(request)
        requests.append(Observed(request: request, observer: observer))
    }
    open func remove(_ request: any SNRequest) { requests.removeAll { $0.request === request } }
    open func removeAllRequests() { requests = [] }
    open func analyze(_ audioBuffer: AVAudioBuffer, atAudioFramePosition audioFramePosition: AVAudioFramePosition) {}
    open func completeAnalysis() {
        for one in requests { one.observer?.requestDidComplete(one.request) }
    }
}

open class SNAudioFileAnalyzer: NSObject, @unchecked Sendable {
    private var requests: [Observed] = []
    public init(url: URL) throws {
        guard FileManager.default.fileExists(atPath: url.path) else { throw SNError(.invalidFile) }
        super.init()
    }
    open func add(_ request: any SNRequest, withObserver observer: any SNResultsObserving) throws {
        remove(request)
        requests.append(Observed(request: request, observer: observer))
    }
    open func remove(_ request: any SNRequest) { requests.removeAll { $0.request === request } }
    open func removeAllRequests() { requests = [] }
    open func analyze() {
        for one in requests { one.observer?.request(one.request, didFailWithError: SNError(.operationFailed)) }
    }
    @preconcurrency open func analyze(completionHandler: @escaping @Sendable (Bool) -> Void) {
        DispatchQueue.main.async {
            self.analyze()
            completionHandler(false)
        }
    }
    open func analyze() async -> Bool {
        await withCheckedContinuation { answer in analyze { answer.resume(returning: $0) } }
    }
    open func cancelAnalysis() {}
}

// MARK: - Errors

public let SNErrorDomain = SNError.errorDomain

public struct SNError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unknownError = 1, operationFailed = 2, invalidFormat = 3, invalidModel = 4, invalidFile = 5

        /// Lets `catch SNError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? SNError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.SoundAnalysis" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: SNError, b: SNError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var unknownError: Code { .unknownError }
    public static var operationFailed: Code { .operationFailed }
    public static var invalidFormat: Code { .invalidFormat }
    public static var invalidModel: Code { .invalidModel }
    public static var invalidFile: Code { .invalidFile }
}

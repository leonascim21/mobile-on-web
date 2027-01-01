// A browser stand-in for Apple's SensitiveContentAnalysis. The model that finds nudity is a part of iOS, so this is a
// phone where the warning is switched off, as on most: the policy is `.disabled` and nothing is found.
@_exported import AVFoundation
@_exported import CoreGraphics
@_exported import CoreVideo
@_exported import Foundation

public enum SCSensitivityAnalysisPolicy: Int, Sendable { case disabled = 0, simpleInterventions, descriptiveInterventions }

open class SCSensitivityAnalysis: NSObject, @unchecked Sendable {
    public struct ContentType: RawRepresentable, Hashable, Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
        public static let sexuallyExplicit = ContentType(rawValue: "sexuallyExplicit")
        public static let goreOrViolence = ContentType(rawValue: "goreOrViolence")
    }
    override init() { super.init() }
    open var isSensitive: Bool { false }
    open var detectedTypes: Set<ContentType> { [] }
    open var shouldIndicateSensitivity: Bool { false }
    open var shouldInterruptVideo: Bool { false }
    open var shouldMuteAudio: Bool { false }
}

open class SCSensitivityAnalyzer: NSObject, @unchecked Sendable {
    public final class VideoAnalysisHandler: @unchecked Sendable {
        public final var progress = Progress(totalUnitCount: 1)
        public final func hasSensitiveContent() async throws -> SCSensitivityAnalysis {
            progress.completedUnitCount = 1
            return SCSensitivityAnalysis()
        }
    }
    public override init() { super.init() }
    open var analysisPolicy: SCSensitivityAnalysisPolicy { .disabled }
    open func analyzeImage(_ image: CGImage) async throws -> SCSensitivityAnalysis { SCSensitivityAnalysis() }
    open func analyzeImage(at fileURL: URL) async throws -> SCSensitivityAnalysis { SCSensitivityAnalysis() }
    @preconcurrency open func analyzeImage(_ image: CGImage, completionHandler: @escaping @Sendable (SCSensitivityAnalysis?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(SCSensitivityAnalysis(), nil) }
    }
    @preconcurrency open func analyzeImage(at fileURL: URL, completionHandler: @escaping @Sendable (SCSensitivityAnalysis?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(SCSensitivityAnalysis(), nil) }
    }
    open func videoAnalysis(forFileAt fileURL: URL) -> VideoAnalysisHandler { VideoAnalysisHandler() }
}

open class SCVideoStreamAnalyzer: NSObject {
    public enum StreamDirection: Int, Sendable { case outgoing = 1, incoming = 2 }
    private let changes = AsyncThrowingStream.makeStream(of: SCSensitivityAnalysis.self)
    public init(participantUUID: String, streamDirection: StreamDirection) throws { super.init() }
    open var analysis: SCSensitivityAnalysis? { nil }
    /// Goes on without a word until the analysis is ended.
    public var analysisChanges: some AsyncSequence<SCSensitivityAnalysis, any Error> { changes.stream }
    open func beginAnalysis(of captureDeviceInput: AVCaptureDeviceInput) throws {}
    open func analyze(_ pixelBuffer: CVPixelBuffer) {}
    open func continueStream() {}
    open func endAnalysis() { changes.continuation.finish() }
}

// A browser stand-in for Apple's ReplayKit. A web page can't record itself without asking for the whole
// screen, so a recorder isn't available: starting one fails with ReplayKit's own error.
@_exported import UIKit
@_exported import CoreMedia

public let RPRecordingErrorDomain = "com.apple.ReplayKit.RPRecordingErrorDomain"
public let RPVideoSampleOrientationKey = "RPVideoSampleOrientation"
public let RPApplicationInfoBundleIdentifierKey = "RPApplicationInfoBundleIdentifier"

public enum RPRecordingErrorCode: Int, Sendable {
    case codeSuccessful = 0
    case unknown = -5800, userDeclined = -5801, disabled = -5802, failedToStart = -5803, failed = -5804
    case insufficientStorage = -5805, interrupted = -5806, contentResize = -5807, broadcastInvalidSession = -5808
    case systemDormancy = -5809, entitlements = -5810, activePhoneCall = -5811, failedToSave = -5812, carPlay = -5813
    case failedApplicationConnectionInvalid = -5814, failedApplicationConnectionInterrupted = -5815
    case failedNoMatchingApplicationContext = -5816, failedMediaServicesFailure = -5817, videoMixingFailure = -5818
    case broadcastSetupFailed = -5819, failedToObtainURL = -5820, failedIncorrectTimeStamps = -5821
    case failedToProcessFirstSample = -5822, failedAssetWriterFailedToSave = -5823, failedNoAssetWriter = -5824
    case failedAssetWriterInWrongState = -5825, failedAssetWriterExportFailed = -5826, failedToRemoveFile = -5827
    case failedAssetWriterExportCanceled = -5828, attemptToStopNonRecording = -5829, attemptToStartInRecordingState = -5830
    case photoFailure = -5831, recordingInvalidSession = -5832, failedToStartCaptureStack = -5833, invalidParameter = -5834
    case filePermissions = -5835, exportClipToURLInProgress = -5836

    fileprivate func error(_ message: String) -> NSError {
        NSError(domain: RPRecordingErrorDomain, code: rawValue, userInfo: [NSLocalizedDescriptionKey: message])
    }
    fileprivate static var cannotStart: NSError { failedToStart.error("Recording failed to start") }
    fileprivate static var isNotRecording: NSError { attemptToStopNonRecording.error("Attempted to stop recording while not recording") }
    fileprivate static var cannotBroadcast: NSError { broadcastSetupFailed.error("Broadcasting isn’t available on this device") }
}

public enum RPSampleBufferType: Int, Sendable { case video = 1, audioApp, audioMic }
public enum RPCameraPosition: Int, Sendable { case front = 1, back }

/// Answers a moment later, as the system would.
private func later(_ answer: (() -> Void)?) {
    nonisolated(unsafe) let answer = answer
    DispatchQueue.main.async { answer?() }
}

// MARK: - Recording

@preconcurrency
public protocol RPScreenRecorderDelegate: AnyObject {
    func screenRecorder(_ screenRecorder: RPScreenRecorder, didStopRecordingWithError error: any Error, previewViewController: RPPreviewViewController?)
    func screenRecorder(_ screenRecorder: RPScreenRecorder, didStopRecordingWith previewViewController: RPPreviewViewController?, error: (any Error)?)
    func screenRecorderDidChangeAvailability(_ screenRecorder: RPScreenRecorder)
}

extension RPScreenRecorderDelegate {
    public func screenRecorder(_ screenRecorder: RPScreenRecorder, didStopRecordingWithError error: any Error, previewViewController: RPPreviewViewController?) {}
    public func screenRecorder(_ screenRecorder: RPScreenRecorder, didStopRecordingWith previewViewController: RPPreviewViewController?, error: (any Error)?) {}
    public func screenRecorderDidChangeAvailability(_ screenRecorder: RPScreenRecorder) {}
}

open class RPScreenRecorder: NSObject {
    private nonisolated(unsafe) static let one = RPScreenRecorder()
    fileprivate override init() { super.init() }

    open class func shared() -> RPScreenRecorder { one }
    open weak var delegate: (any RPScreenRecorderDelegate)?
    open var isAvailable: Bool { false }
    open var isRecording: Bool { false }
    open var isMicrophoneEnabled = false
    open var isCameraEnabled = false
    open var cameraPosition = RPCameraPosition.front
    open var cameraPreviewView: UIView? { nil }

    open func startRecording(withMicrophoneEnabled microphoneEnabled: Bool, handler: (((any Error)?) -> Void)? = nil) {
        isMicrophoneEnabled = microphoneEnabled
        startRecording(handler: handler)
    }
    open func startRecording(handler: (((any Error)?) -> Void)? = nil) { later { handler?(RPRecordingErrorCode.cannotStart) } }
    open func startRecording() async throws { throw RPRecordingErrorCode.cannotStart }

    open func stopRecording(handler: ((RPPreviewViewController?, (any Error)?) -> Void)? = nil) { later { handler?(nil, RPRecordingErrorCode.isNotRecording) } }
    @discardableResult
    open func stopRecording() async throws -> RPPreviewViewController { throw RPRecordingErrorCode.isNotRecording }
    @preconcurrency open func stopRecording(withOutput url: URL, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { later { completionHandler?(RPRecordingErrorCode.isNotRecording) } }
    open func stopRecording(withOutput url: URL) async throws { throw RPRecordingErrorCode.isNotRecording }

    open func discardRecording(handler: @escaping () -> Void) { later(handler) }
    open func discardRecording() async {}

    @preconcurrency open func startCapture(
        handler captureHandler: ((CMSampleBuffer, RPSampleBufferType, (any Error)?) -> Void)?,
        completionHandler: (@Sendable ((any Error)?) -> Void)? = nil
    ) { later { completionHandler?(RPRecordingErrorCode.cannotStart) } }
    open func startCapture(handler captureHandler: ((CMSampleBuffer, RPSampleBufferType, (any Error)?) -> Void)?) async throws { throw RPRecordingErrorCode.cannotStart }
    open func stopCapture(handler: (((any Error)?) -> Void)? = nil) { later { handler?(RPRecordingErrorCode.isNotRecording) } }
    open func stopCapture() async throws { throw RPRecordingErrorCode.isNotRecording }

    @preconcurrency open func startClipBuffering(completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { later { completionHandler?(RPRecordingErrorCode.cannotStart) } }
    open func startClipBuffering() async throws { throw RPRecordingErrorCode.cannotStart }
    @preconcurrency open func stopClipBuffering(completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { later { completionHandler?(RPRecordingErrorCode.isNotRecording) } }
    open func stopClipBuffering() async throws { throw RPRecordingErrorCode.isNotRecording }
    @preconcurrency open func exportClip(to url: URL, duration: TimeInterval, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) { later { completionHandler?(RPRecordingErrorCode.isNotRecording) } }
    open func exportClip(to url: URL, duration: TimeInterval) async throws { throw RPRecordingErrorCode.isNotRecording }
}

@preconcurrency
public protocol RPPreviewViewControllerDelegate: AnyObject {
    func previewControllerDidFinish(_ previewController: RPPreviewViewController)
    func previewController(_ previewController: RPPreviewViewController, didFinishWithActivityTypes activityTypes: Set<String>)
}

extension RPPreviewViewControllerDelegate {
    public func previewControllerDidFinish(_ previewController: RPPreviewViewController) {}
    public func previewController(_ previewController: RPPreviewViewController, didFinishWithActivityTypes activityTypes: Set<String>) {}
}

/// Shows a finished recording. As there never is one, no app gets this from a recorder.
@preconcurrency @MainActor
open class RPPreviewViewController: UIViewController {
    open weak var previewControllerDelegate: (any RPPreviewViewControllerDelegate)?
}

// MARK: - Broadcasting

@preconcurrency
public protocol RPBroadcastActivityViewControllerDelegate: AnyObject {
    func broadcastActivityViewController(_ broadcastActivityViewController: RPBroadcastActivityViewController, didFinishWith broadcastController: RPBroadcastController?, error: (any Error)?)
}

@preconcurrency @MainActor
open class RPBroadcastActivityViewController: UIViewController {
    open weak var delegate: (any RPBroadcastActivityViewControllerDelegate)?

    open class func load(handler: @escaping (RPBroadcastActivityViewController?, (any Error)?) -> Void) {
        later { handler(nil, RPRecordingErrorCode.cannotBroadcast) }
    }
    open class func load(withPreferredExtension preferredExtension: String?, handler: @escaping (RPBroadcastActivityViewController?, (any Error)?) -> Void) {
        load(handler: handler)
    }
    @discardableResult
    open class func load() async throws -> RPBroadcastActivityViewController { throw RPRecordingErrorCode.cannotBroadcast }
    @discardableResult
    open class func load(withPreferredExtension preferredExtension: String?) async throws -> RPBroadcastActivityViewController { throw RPRecordingErrorCode.cannotBroadcast }
}

@preconcurrency
public protocol RPBroadcastControllerDelegate: AnyObject {
    func broadcastController(_ broadcastController: RPBroadcastController, didFinishWithError error: (any Error)?)
    func broadcastController(_ broadcastController: RPBroadcastController, didUpdateServiceInfo serviceInfo: [String: any NSCoding & NSObjectProtocol])
    func broadcastController(_ broadcastController: RPBroadcastController, didUpdateBroadcast broadcastURL: URL)
}

extension RPBroadcastControllerDelegate {
    public func broadcastController(_ broadcastController: RPBroadcastController, didFinishWithError error: (any Error)?) {}
    public func broadcastController(_ broadcastController: RPBroadcastController, didUpdateServiceInfo serviceInfo: [String: any NSCoding & NSObjectProtocol]) {}
    public func broadcastController(_ broadcastController: RPBroadcastController, didUpdateBroadcast broadcastURL: URL) {}
}

open class RPBroadcastController: NSObject {
    open weak var delegate: (any RPBroadcastControllerDelegate)?
    open var isBroadcasting: Bool { false }
    open var isPaused: Bool { false }
    open var broadcastURL: URL { URL(string: "about:blank")! }
    open var serviceInfo: [String: any NSCoding & NSObjectProtocol]? { nil }
    open var broadcastExtensionBundleID: String? { nil }

    open func startBroadcast(handler: @escaping ((any Error)?) -> Void) { later { handler(RPRecordingErrorCode.cannotBroadcast) } }
    open func startBroadcast() async throws { throw RPRecordingErrorCode.cannotBroadcast }
    open func pauseBroadcast() {}
    open func resumeBroadcast() {}
    open func finishBroadcast(handler: @escaping ((any Error)?) -> Void) { later { handler(RPRecordingErrorCode.isNotRecording) } }
    open func finishBroadcast() async throws { throw RPRecordingErrorCode.isNotRecording }
}

/// The button that starts a broadcast of the whole screen. There is nothing to broadcast to, so a tap does nothing.
@preconcurrency @MainActor
open class RPSystemBroadcastPickerView: UIView {
    open var preferredExtension: String?
    open var showsMicrophoneButton = true

    public override init(frame: CGRect) {
        super.init(frame: frame)
        let button = UIButton(type: .system)
        button.setImage(UIImage(systemName: "record.circle"), for: .normal)
        button.frame = bounds
        button.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        addSubview(button)
    }
    public required init?(coder: NSCoder) { nil }
}

// MARK: - Broadcast extensions, which a page never starts

open class RPBroadcastHandler: NSObject {
    open func updateServiceInfo(_ serviceInfo: [String: any NSCoding & NSObjectProtocol]) {}
    open func updateBroadcast(_ broadcastURL: URL) {}
}

open class RPBroadcastSampleHandler: RPBroadcastHandler {
    open func broadcastStarted(withSetupInfo setupInfo: [String: NSObject]?) {}
    open func broadcastPaused() {}
    open func broadcastResumed() {}
    open func broadcastFinished() {}
    open func broadcastAnnotated(withApplicationInfo applicationInfo: [AnyHashable: Any]) {}
    open func processSampleBuffer(_ sampleBuffer: CMSampleBuffer, with sampleBufferType: RPSampleBufferType) {}
    open func finishBroadcastWithError(_ error: any Error) {}
}

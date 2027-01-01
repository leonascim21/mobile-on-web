import UIKit

// Cameras, of which there are none.

public enum HMCameraStreamState: UInt, Sendable { case starting = 1, streaming, stopping, notStreaming }
public enum HMCameraAudioStreamSetting: UInt, Sendable { case muted = 1, incomingAudioAllowed, bidirectionalAudioAllowed }

open class HMCameraProfile: HMAccessoryProfile, @unchecked Sendable {
    open var streamControl: HMCameraStreamControl? { nil }
    open var snapshotControl: HMCameraSnapshotControl? { nil }
    open var settingsControl: HMCameraSettingsControl? { nil }
    open var speakerControl: HMCameraAudioControl? { nil }
    open var microphoneControl: HMCameraAudioControl? { nil }
}

open class HMCameraControl: NSObject, @unchecked Sendable { override init() { super.init() } }

open class HMCameraAudioControl: HMCameraControl, @unchecked Sendable {
    open var mute: HMCharacteristic? { nil }
    open var volume: HMCharacteristic? { nil }
}

open class HMCameraSettingsControl: HMCameraControl, @unchecked Sendable {
    open var nightVision: HMCharacteristic? { nil }
    open var currentHorizontalTilt: HMCharacteristic? { nil }
    open var targetHorizontalTilt: HMCharacteristic? { nil }
    open var currentVerticalTilt: HMCharacteristic? { nil }
    open var targetVerticalTilt: HMCharacteristic? { nil }
    open var opticalZoom: HMCharacteristic? { nil }
    open var digitalZoom: HMCharacteristic? { nil }
    open var imageRotation: HMCharacteristic? { nil }
    open var imageMirroring: HMCharacteristic? { nil }
}

open class HMCameraSource: NSObject, @unchecked Sendable {
    open var aspectRatio: Double { 16 / 9 }
    override init() { super.init() }
}

open class HMCameraStream: HMCameraSource, @unchecked Sendable {
    open var audioStreamSetting: HMCameraAudioStreamSetting { .muted }
    @preconcurrency open func updateAudioStreamSetting(_ audioStreamSetting: HMCameraAudioStreamSetting, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.accessoryNotReachable)
        }
    }
    open func updateAudioStreamSetting(_ audioStreamSetting: HMCameraAudioStreamSetting) async throws { try await finish { updateAudioStreamSetting(audioStreamSetting, completionHandler: $0) } }
}

open class HMCameraSnapshot: HMCameraSource, @unchecked Sendable {
    open var captureDate: Date { Date() }
}

@preconcurrency
public protocol HMCameraStreamControlDelegate: NSObjectProtocol {
    func cameraStreamControlDidStartStream(_ cameraStreamControl: HMCameraStreamControl)
    func cameraStreamControl(_ cameraStreamControl: HMCameraStreamControl, didStopStreamWithError error: (any Error)?)
}

extension HMCameraStreamControlDelegate {
    public func cameraStreamControlDidStartStream(_ cameraStreamControl: HMCameraStreamControl) {}
    public func cameraStreamControl(_ cameraStreamControl: HMCameraStreamControl, didStopStreamWithError error: (any Error)?) {}
}

open class HMCameraStreamControl: HMCameraControl, @unchecked Sendable {
    open weak var delegate: (any HMCameraStreamControlDelegate)?
    open var streamState: HMCameraStreamState { .notStreaming }
    open var cameraStream: HMCameraStream? { nil }
    open func startStream() {
        DispatchQueue.main.async { [self] in delegate?.cameraStreamControl(self, didStopStreamWithError: HMError(.accessoryNotReachable)) }
    }
    open func stopStream() {}
}

@preconcurrency
public protocol HMCameraSnapshotControlDelegate: NSObjectProtocol {
    func cameraSnapshotControl(_ cameraSnapshotControl: HMCameraSnapshotControl, didTake snapshot: HMCameraSnapshot?, error: (any Error)?)
    func cameraSnapshotControlDidUpdateMostRecentSnapshot(_ cameraSnapshotControl: HMCameraSnapshotControl)
}

extension HMCameraSnapshotControlDelegate {
    public func cameraSnapshotControl(_ cameraSnapshotControl: HMCameraSnapshotControl, didTake snapshot: HMCameraSnapshot?, error: (any Error)?) {}
    public func cameraSnapshotControlDidUpdateMostRecentSnapshot(_ cameraSnapshotControl: HMCameraSnapshotControl) {}
}

open class HMCameraSnapshotControl: HMCameraControl, @unchecked Sendable {
    open weak var delegate: (any HMCameraSnapshotControlDelegate)?
    open var mostRecentSnapshot: HMCameraSnapshot? { nil }
    open func takeSnapshot() {
        DispatchQueue.main.async { [self] in delegate?.cameraSnapshotControl(self, didTake: nil, error: HMError(.accessoryNotReachable)) }
    }
}

/// Shows what a camera sees. It stays black.
open class HMCameraView: UIView {
    open var cameraSource: HMCameraSource?
    public override init(frame: CGRect = .zero) {
        super.init(frame: frame)
        backgroundColor = .black
    }
    public required init?(coder: NSCoder) { nil }
}

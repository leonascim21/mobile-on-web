// A browser stand-in for Apple's LockedCameraCapture. A web page has no Lock Screen to open the camera from:
// nothing is ever captured there, so there is nothing for the app to bring in.
@_exported import SwiftUI

public let NSUserActivityTypeLockedCameraCapture = "NSUserActivityTypeLockedCameraCapture"

public final class LockedCameraCaptureManager: Sendable {
    public enum SessionContentUpdate: Sendable { case initial(urls: [URL]), added(url: URL), removed(url: URL) }

    public static let shared = LockedCameraCaptureManager()
    init() {}

    public var sessionContentURLs: [URL] { [] }
    /// Says once that there is nothing, and then waits.
    public var sessionContentUpdates: some AsyncSequence<SessionContentUpdate, Never> {
        AsyncStream { $0.yield(SessionContentUpdate.initial(urls: [])) }
    }
    public func invalidateSessionContent(at url: URL) async throws {}
    public func beginDelayingAppearance() {}
    public func endDelayingAppearance() {}
}

/// A capture that was started from the Lock Screen. A page never gets one.
public final class LockedCameraCaptureSession: Sendable {
    public enum ApplicationLaunchError: Error, LocalizedError, CustomNSError, Sendable {
        case unknown, applicationNotFound, authenticationFailed

        public static var errorDomain: String { "LockedCameraCapture.LockedCameraCaptureSession.ApplicationLaunchError" }
        public var errorCode: Int {
            switch self {
            case .unknown: 0
            case .applicationNotFound: 1
            case .authenticationFailed: 2
            }
        }
        public var failureReason: String? {
            switch self {
            case .unknown: "The app couldn’t be opened."
            case .applicationNotFound: "The app wasn’t found."
            case .authenticationFailed: "The device wasn’t unlocked."
            }
        }
    }

    init() {}
    public var sessionContentURL: URL { FileManager.default.temporaryDirectory }
    public func openApplication(for userActivity: NSUserActivity) async throws { throw ApplicationLaunchError.applicationNotFound }
    public func invalidateSessionContent() async throws {}
}

@preconcurrency @MainActor
public protocol LockedCameraCaptureExtensionScene {}

@preconcurrency @MainActor
public protocol LockedCameraCaptureExtension {
    associatedtype Body: LockedCameraCaptureExtensionScene
    var body: Body { get }
}

@preconcurrency @MainActor
public struct LockedCameraCaptureUIScene<Content: View>: LockedCameraCaptureExtensionScene {
    public let session = LockedCameraCaptureSession()
    let content: (LockedCameraCaptureSession) -> Content
    public init(content: @escaping (LockedCameraCaptureSession) -> Content) { self.content = content }
}

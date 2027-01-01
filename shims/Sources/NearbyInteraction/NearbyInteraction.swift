// A browser stand-in for Apple's NearbyInteraction. A web page can't measure where another device is, like an iPhone
// without the chip for it: `isSupported` is false, and a session that is run all the same ends at once.
@_exported import ARKit
@_exported import Foundation

public protocol NIDeviceCapability {
    var supportsPreciseDistanceMeasurement: Bool { get }
    var supportsDirectionMeasurement: Bool { get }
    var supportsCameraAssistance: Bool { get }
    var supportsExtendedDistanceMeasurement: Bool { get }
    var supportsDLTDOAMeasurement: Bool { get }
}
private struct Nothing: NIDeviceCapability {
    var supportsPreciseDistanceMeasurement: Bool { false }
    var supportsDirectionMeasurement: Bool { false }
    var supportsCameraAssistance: Bool { false }
    var supportsExtendedDistanceMeasurement: Bool { false }
    var supportsDLTDOAMeasurement: Bool { false }
}

/// Only a session makes one, or an archive of one, and there is no session that does.
open class NIDiscoveryToken: NSObject, NSSecureCoding, NSCopying, @unchecked Sendable {
    public required init?(coder: NSCoder) { return nil }
    open func encode(with coder: NSCoder) {}
    open class var supportsSecureCoding: Bool { true }
    open func copy(with zone: NSZone? = nil) -> Any { self }
    open var deviceCapabilities: any NIDeviceCapability { Nothing() }
}

// MARK: - Session

@preconcurrency
public protocol NISessionDelegate: AnyObject {
    func session(_ session: NISession, didUpdate nearbyObjects: [NINearbyObject])
    func session(_ session: NISession, didRemove nearbyObjects: [NINearbyObject], reason: NINearbyObject.RemovalReason)
    func sessionWasSuspended(_ session: NISession)
    func sessionSuspensionEnded(_ session: NISession)
    func session(_ session: NISession, didInvalidateWith error: any Error)
    func session(_ session: NISession, didGenerateShareableConfigurationData shareableConfigurationData: Data, for object: NINearbyObject)
    func session(_ session: NISession, didUpdateAlgorithmConvergence convergence: NIAlgorithmConvergence, for object: NINearbyObject?)
    func sessionDidStartRunning(_ session: NISession)
}
extension NISessionDelegate {
    public func session(_ session: NISession, didUpdate nearbyObjects: [NINearbyObject]) {}
    public func session(_ session: NISession, didRemove nearbyObjects: [NINearbyObject], reason: NINearbyObject.RemovalReason) {}
    public func sessionWasSuspended(_ session: NISession) {}
    public func sessionSuspensionEnded(_ session: NISession) {}
    public func session(_ session: NISession, didInvalidateWith error: any Error) {}
    public func session(_ session: NISession, didGenerateShareableConfigurationData shareableConfigurationData: Data, for object: NINearbyObject) {}
    public func session(_ session: NISession, didUpdateAlgorithmConvergence convergence: NIAlgorithmConvergence, for object: NINearbyObject?) {}
    public func sessionDidStartRunning(_ session: NISession) {}
}

open class NISession: NSObject, @unchecked Sendable {
    open class var isSupported: Bool { false }
    open class var deviceCapabilities: any NIDeviceCapability { Nothing() }
    open weak var delegate: (any NISessionDelegate)?
    open var delegateQueue: DispatchQueue?
    open var discoveryToken: NIDiscoveryToken? { nil }
    open private(set) var configuration: NIConfiguration?
    private var hasEnded = false

    public override init() { super.init() }
    open func run(_ configuration: NIConfiguration) {
        guard !hasEnded else { return }
        self.configuration = configuration
        hasEnded = true
        (delegateQueue ?? .main).async { [weak self] in
            guard let self else { return }
            delegate?.session(self, didInvalidateWith: NIError(.unsupportedPlatform))
        }
    }
    open func pause() {}
    open func invalidate() { hasEnded = true }
    open func setARSession(_ session: ARSession) {}
    open func worldTransform(for object: NINearbyObject) -> simd_float4x4? { nil }
}

// MARK: - Configurations

open class NIConfiguration: NSObject, _FieldCopying, @unchecked Sendable {
    override init() { super.init() }
}

open class NINearbyPeerConfiguration: NIConfiguration, @unchecked Sendable {
    public let peerDiscoveryToken: NIDiscoveryToken
    open var isCameraAssistanceEnabled = false
    open var isExtendedDistanceMeasurementEnabled = false
    public init(peerToken: NIDiscoveryToken) {
        peerDiscoveryToken = peerToken
        super.init()
    }
}

/// Its data can't be read without the chip.
open class NINearbyAccessoryConfiguration: NIConfiguration, @unchecked Sendable {
    public let accessoryDiscoveryToken: NIDiscoveryToken
    open var isCameraAssistanceEnabled = false
    public init(data: Data) throws { throw NIError(.unsupportedPlatform) }
    public init(accessoryData: Data, bluetoothPeerIdentifier identifier: UUID) throws { throw NIError(.unsupportedPlatform) }
}

// MARK: - What a session would find

open class NINearbyObject: NSObject, NSCopying, @unchecked Sendable {
    public enum RemovalReason: Int, Sendable { case timeout = 0, peerEnded }
    public enum VerticalDirectionEstimate: Int, Sendable { case unknown = 0, same, above, below, aboveOrBelow }
    public let discoveryToken: NIDiscoveryToken
    init(discoveryToken: NIDiscoveryToken) {
        self.discoveryToken = discoveryToken
        super.init()
    }
    open var distance: Float? { nil }
    open var direction: simd_float3? { nil }
    open var horizontalAngle: Float? { nil }
    open var verticalDirectionEstimate: VerticalDirectionEstimate { .unknown }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

public enum NIAlgorithmConvergenceStatus: Hashable, Sendable {
    case unknown
    case notConverged([Reason])
    case converged

    public struct Reason: RawRepresentable, Hashable, Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
        public static let insufficientHorizontalSweep = Reason(rawValue: "InsufficientHorizontalSweep")
        public static let insufficientVerticalSweep = Reason(rawValue: "InsufficientVerticalSweep")
        public static let insufficientMovement = Reason(rawValue: "InsufficientMovement")
        public static let insufficientLighting = Reason(rawValue: "InsufficientLighting")
        public static let insufficientSignalStrength = Reason(rawValue: "InsufficientSignalStrength")
        public var localizedDescription: String? { nil }
    }
}
open class NIAlgorithmConvergence: NSObject, @unchecked Sendable {
    override init() { super.init() }
    open var status: NIAlgorithmConvergenceStatus { .unknown }
}

// MARK: - Errors

public let NIErrorDomain = NIError.errorDomain

public struct NIError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unsupportedPlatform = -5889, invalidConfiguration = -5888, sessionFailed = -5887, resourceUsageTimeout = -5886
        case activeSessionsLimitExceeded = -5885, userDidNotAllow = -5884, invalidARConfiguration = -5883
        case accessoryPeerDeviceUnavailable = -5882, incompatiblePeerDevice = -5881
        case activeExtendedDistanceSessionsLimitExceeded = -5880

        /// Lets `catch NIError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? NIError)?.code == code }
    }
    public static var errorDomain: String { "com.apple.NearbyInteraction" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: NIError, b: NIError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var unsupportedPlatform: Code { .unsupportedPlatform }
    public static var invalidConfiguration: Code { .invalidConfiguration }
    public static var sessionFailed: Code { .sessionFailed }
    public static var resourceUsageTimeout: Code { .resourceUsageTimeout }
    public static var activeSessionsLimitExceeded: Code { .activeSessionsLimitExceeded }
    public static var userDidNotAllow: Code { .userDidNotAllow }
    public static var invalidARConfiguration: Code { .invalidARConfiguration }
    public static var accessoryPeerDeviceUnavailable: Code { .accessoryPeerDeviceUnavailable }
    public static var incompatiblePeerDevice: Code { .incompatiblePeerDevice }
    public static var activeExtendedDistanceSessionsLimitExceeded: Code { .activeExtendedDistanceSessionsLimitExceeded }
}

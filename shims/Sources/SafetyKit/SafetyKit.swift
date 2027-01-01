// A browser stand-in for Apple's SafetyKit. A page can't feel a crash or place an emergency call, so crash detection
// is not available and a call fails.
@_exported import CoreLocation
@_exported import Foundation

public enum SAAuthorizationStatus: Int, Sendable { case notDetermined = 0, denied, authorized }

@preconcurrency
public protocol SACrashDetectionDelegate: AnyObject {
    func crashDetectionManager(_ crashDetectionManager: SACrashDetectionManager, didDetect event: SACrashDetectionEvent)
}
extension SACrashDetectionDelegate {
    public func crashDetectionManager(_ crashDetectionManager: SACrashDetectionManager, didDetect event: SACrashDetectionEvent) {}
}

open class SACrashDetectionEvent: NSObject {
    public enum Response: Int, Sendable { case attempted = 0, disabled }
    public let date: Date
    public let response: Response
    public let location: CLLocation?
    init(date: Date, response: Response, location: CLLocation?) {
        self.date = date
        self.response = response
        self.location = location
        super.init()
    }
}

open class SACrashDetectionManager: NSObject {
    open class var isAvailable: Bool { false }
    open weak var delegate: (any SACrashDetectionDelegate)?
    open var authorizationStatus: SAAuthorizationStatus { .denied }
    @preconcurrency open func requestAuthorization(completionHandler handler: @escaping @Sendable (SAAuthorizationStatus, (any Error)?) -> Void) {
        DispatchQueue.main.async { handler(.denied, SAError(.notAllowed)) }
    }
    open func requestAuthorization() async throws -> SAAuthorizationStatus { throw SAError(.notAllowed) }
}

@preconcurrency
public protocol SAEmergencyResponseDelegate: AnyObject {
    func emergencyResponseManager(
        _ emergencyResponseManager: SAEmergencyResponseManager, didUpdateVoiceCallStatus voiceCallStatus: SAEmergencyResponseManager.VoiceCallStatus
    )
}
extension SAEmergencyResponseDelegate {
    public func emergencyResponseManager(
        _ emergencyResponseManager: SAEmergencyResponseManager, didUpdateVoiceCallStatus voiceCallStatus: SAEmergencyResponseManager.VoiceCallStatus
    ) {}
}

open class SAEmergencyResponseManager: NSObject {
    public enum VoiceCallStatus: Int, Sendable { case dialing = 0, active, disconnected, failed }
    open weak var delegate: (any SAEmergencyResponseDelegate)?
    @preconcurrency open func dialVoiceCall(toPhoneNumber phoneNumber: String, completionHandler handler: @escaping @Sendable (Bool, (any Error)?) -> Void) {
        DispatchQueue.main.async { handler(false, SAError(.operationFailed)) }
    }
    open func dialVoiceCall(toPhoneNumber phoneNumber: String) async throws -> Bool { throw SAError(.operationFailed) }
}

public let SAErrorDomain = SAError.errorDomain

public struct SAError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case notAuthorized = 1, notAllowed = 2, invalidArgument = 3, operationFailed = 4

        /// Lets `catch SAError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? SAError)?.code == code }
    }
    public static var errorDomain: String { "SAErrorDomain" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: SAError, b: SAError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var notAuthorized: Code { .notAuthorized }
    public static var notAllowed: Code { .notAllowed }
    public static var invalidArgument: Code { .invalidArgument }
    public static var operationFailed: Code { .operationFailed }
}

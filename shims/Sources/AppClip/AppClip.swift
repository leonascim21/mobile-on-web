// A browser stand-in for Apple's AppClip. A web page is not an App Clip, so nothing was scanned or tapped to open it.
@_exported import CoreLocation
@_exported import Foundation

open class APActivationPayload: NSObject, @unchecked Sendable {
    override init() { super.init() }
    open var url: URL? { nil }
    @preconcurrency open func confirmAcquired(in region: CLRegion, completionHandler: @escaping @Sendable (Bool, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(false, APActivationPayloadError(.disallowed)) }
    }
    open func confirmAcquired(in region: CLRegion) async throws -> Bool { throw APActivationPayloadError(.disallowed) }
}

extension NSUserActivity {
    public var appClipActivationPayload: APActivationPayload? { nil }
}

public let APActivationPayloadErrorDomain = APActivationPayloadError.errorDomain

public struct APActivationPayloadError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case disallowed = 1, doesNotMatch = 2

        /// Lets `catch APActivationPayloadError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? APActivationPayloadError)?.code == code }
    }
    public static var errorDomain: String { "APActivationPayloadErrorDomain" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: APActivationPayloadError, b: APActivationPayloadError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var disallowed: Code { .disallowed }
    public static var doesNotMatch: Code { .doesNotMatch }
}

// A browser stand-in for Apple's DeviceCheck. A web page has no Apple device to vouch for, as an iPhone
// simulator hasn't: `isSupported` is false, and asking all the same ends with `featureUnsupported`.
@_exported import Foundation

open class DCDevice: NSObject {
    // A page has one thread.
    nonisolated(unsafe) private static let device = DCDevice()
    open class var current: DCDevice { device }
    open var isSupported: Bool { false }

    @preconcurrency open func generateToken(completionHandler completion: @escaping @Sendable (Data?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completion(nil, DCError(.featureUnsupported)) }
    }
    nonisolated(nonsending) open func generateToken() async throws -> Data { throw DCError(.featureUnsupported) }
}

open class DCAppAttestService: NSObject {
    nonisolated(unsafe) private static let service = DCAppAttestService()
    open class var shared: DCAppAttestService { service }
    open var isSupported: Bool { false }

    @preconcurrency open func generateKey(completionHandler: @escaping @Sendable (String?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(nil, DCError(.featureUnsupported)) }
    }
    @preconcurrency open func attestKey(_ keyId: String, clientDataHash: Data, completionHandler: @escaping @Sendable (Data?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(nil, DCError(.featureUnsupported)) }
    }
    @preconcurrency open func generateAssertion(_ keyId: String, clientDataHash: Data, completionHandler: @escaping @Sendable (Data?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(nil, DCError(.featureUnsupported)) }
    }
    nonisolated(nonsending) open func generateKey() async throws -> String { throw DCError(.featureUnsupported) }
    nonisolated(nonsending) open func attestKey(_ keyId: String, clientDataHash: Data) async throws -> Data { throw DCError(.featureUnsupported) }
    nonisolated(nonsending) open func generateAssertion(_ keyId: String, clientDataHash: Data) async throws -> Data { throw DCError(.featureUnsupported) }
}

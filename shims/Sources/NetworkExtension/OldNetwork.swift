import Foundation

// The connections NetworkExtension had before the Network framework. Two of its classes have the names of
// types of Network, `NWEndpoint` and `NWPath`. Apps mean Network's, so the old ones have other names here.

open class _NetworkExtensionEndpoint: NSObject, NSCopying {
    override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

open class NWHostEndpoint: _NetworkExtensionEndpoint {
    open private(set) var hostname: String
    open private(set) var port: String
    public init(hostname: String, port: String) {
        self.hostname = hostname
        self.port = port
    }
    open override var description: String { "\(hostname):\(port)" }
    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? NWHostEndpoint else { return false }
        return other.hostname == hostname && other.port == port
    }
    open override var hash: Int { hostname.hashValue ^ port.hashValue }
}

open class NWBonjourServiceEndpoint: _NetworkExtensionEndpoint {
    open private(set) var name: String
    open private(set) var type: String
    open private(set) var domain: String
    public init(name: String, type: String, domain: String) {
        self.name = name
        self.type = type
        self.domain = domain
    }
}

public enum NWPathStatus: Int, Sendable { case invalid = 0, satisfied, unsatisfied, satisfiable }
open class _NetworkExtensionPath: NSObject {
    open var status: NWPathStatus { .unsatisfied }
    open var isExpensive: Bool { false }
    open var isConstrained: Bool { false }
    open func isEqual(to path: _NetworkExtensionPath) -> Bool { path.status == status }
    override init() { super.init() }
}

open class NWTLSParameters: NSObject {
    open var tlsSessionID: Data?
    open var sslCipherSuites: Set<NSNumber>?
    open var minimumSSLProtocolVersion = 0
    open var maximumSSLProtocolVersion = 0
    public override init() { super.init() }
}

public enum NWTCPConnectionState: Int, Sendable { case invalid = 0, connecting, waiting, connected, disconnected, cancelled }
public enum NWUDPSessionState: Int, Sendable { case invalid = 0, waiting, preparing, ready, failed, cancelled }

/// The network can't be reached this way.
private let offline = NSError(domain: "NWTCPConnectionErrorDomain", code: 1)

/// A connection that never leaves the page.
open class NWTCPConnection: NSObject {
    open private(set) var endpoint: _NetworkExtensionEndpoint
    open private(set) var state = NWTCPConnectionState.disconnected
    open var isViable: Bool { false }
    open var hasBetterPath: Bool { false }
    open var error: (any Error)? { offline }
    open var localAddress: _NetworkExtensionEndpoint? { nil }
    open var remoteAddress: _NetworkExtensionEndpoint? { nil }
    open var connectedPath: _NetworkExtensionPath? { nil }
    open var txtRecord: Data? { nil }
    init(endpoint: _NetworkExtensionEndpoint) { self.endpoint = endpoint }
    public init(upgradeFor connection: NWTCPConnection) { endpoint = connection.endpoint }
    open func readMinimumLength(_ minimum: Int, maximumLength maximum: Int, completionHandler completion: @escaping (Data?, (any Error)?) -> Void) { later { completion(nil, offline) } }
    open func readLength(_ length: Int, completionHandler completion: @escaping (Data?, (any Error)?) -> Void) { later { completion(nil, offline) } }
    open func write(_ data: Data, completionHandler completion: @escaping ((any Error)?) -> Void) { later { completion(offline) } }
    open func writeClose() {}
    open func cancel() { state = .cancelled }
}

@preconcurrency
public protocol NWTCPConnectionAuthenticationDelegate: NSObjectProtocol {
    func shouldEvaluateTrust(for connection: NWTCPConnection) -> Bool
    func evaluateTrust(for connection: NWTCPConnection, peerCertificateChain: [Any], completionHandler completion: @escaping (SecTrust) -> Void)
    func shouldProvideIdentity(for connection: NWTCPConnection) -> Bool
}

extension NWTCPConnectionAuthenticationDelegate {
    public func shouldEvaluateTrust(for connection: NWTCPConnection) -> Bool { false }
    public func evaluateTrust(for connection: NWTCPConnection, peerCertificateChain: [Any], completionHandler completion: @escaping (SecTrust) -> Void) {}
    public func shouldProvideIdentity(for connection: NWTCPConnection) -> Bool { false }
}

open class NWUDPSession: NSObject {
    open private(set) var endpoint: _NetworkExtensionEndpoint
    open private(set) var state = NWUDPSessionState.failed
    open var isViable: Bool { false }
    open var hasBetterPath: Bool { false }
    open var resolvedEndpoint: _NetworkExtensionEndpoint? { nil }
    open var currentPath: _NetworkExtensionPath? { nil }
    open var maximumDatagramLength: Int { 0 }
    init(endpoint: _NetworkExtensionEndpoint) { self.endpoint = endpoint }
    public init(upgradeFor session: NWUDPSession) { endpoint = session.endpoint }
    open func tryNextResolvedEndpoint() {}
    open func setReadHandler(_ handler: @escaping ([Data]?, (any Error)?) -> Void, maxDatagrams: Int) { later { handler(nil, offline) } }
    open func writeDatagram(_ datagram: Data, completionHandler: @escaping ((any Error)?) -> Void) { later { completionHandler(offline) } }
    open func writeMultipleDatagrams(_ datagramArray: [Data], completionHandler: @escaping ((any Error)?) -> Void) { later { completionHandler(offline) } }
    open func cancel() { state = .cancelled }
}

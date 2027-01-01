import Foundation
import Network

// What an app's network extension is made of. A demo has no extensions, so nobody calls these: they are
// here for the app to compile, and for apps that also use them in the app itself.

public enum NEProviderStopReason: Int, Sendable {
    case none = 0, userInitiated, providerFailed, noNetworkAvailable, unrecoverableNetworkChange, providerDisabled, authenticationCanceled
    case configurationFailed, idleTimeout, configurationDisabled, configurationRemoved, superceded, userLogout, userSwitch, connectionFailed
    case sleep, appUpdate, internalError
}
public enum NETrafficDirection: Int, Sendable { case any = 0, inbound, outbound }
public enum NETunnelProviderRoutingMethod: Int, Sendable { case destinationIP = 1, sourceApplication, networkRule }

/// The network can't be reached this way.
private let offline = NEAppProxyFlowError(.notConnected)

open class NEProvider: NSObject {
    open var defaultPath: _NetworkExtensionPath? { nil }
    public override init() { super.init() }
    @preconcurrency open func sleep(completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
    nonisolated(nonsending) open func sleep() async {}
    open func wake() {}
    open func createTCPConnection(to remoteEndpoint: _NetworkExtensionEndpoint, enableTLS: Bool, tlsParameters TLSParameters: NWTLSParameters?, delegate: Any?) -> NWTCPConnection {
        NWTCPConnection(endpoint: remoteEndpoint)
    }
    open func createUDPSession(to remoteEndpoint: _NetworkExtensionEndpoint, from localEndpoint: NWHostEndpoint?) -> NWUDPSession { NWUDPSession(endpoint: remoteEndpoint) }
    @preconcurrency open func displayMessage(_ message: String, completionHandler: @escaping @Sendable (Bool) -> Void) { later { completionHandler(false) } }
    /// Only for a system extension of a Mac.
    open class func startSystemExtensionMode() {}
}

// MARK: - Tunnels

open class NETunnelProvider: NEProvider {
    open var protocolConfiguration: NEVPNProtocol { settings }
    private let settings = NETunnelProviderProtocol()
    open var routingMethod: NETunnelProviderRoutingMethod { .destinationIP }
    open var appRules: [NEAppRule]? { nil }
    open var reasserting = false
    @preconcurrency open func setTunnelNetworkSettings(_ tunnelNetworkSettings: NETunnelNetworkSettings?, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) {
        later { completionHandler?(nil) }
    }
    nonisolated(nonsending) open func setTunnelNetworkSettings(_ tunnelNetworkSettings: NETunnelNetworkSettings?) async throws {}
    @preconcurrency open func handleAppMessage(_ messageData: Data, completionHandler: (@Sendable (Data?) -> Void)? = nil) { completionHandler?(nil) }
    nonisolated(nonsending) open func handleAppMessage(_ messageData: Data) async -> Data? { nil }
}

open class NEPacketTunnelProvider: NETunnelProvider {
    open private(set) var packetFlow = NEPacketTunnelFlow()
    open var virtualInterface: NWInterface? { nil }
    @preconcurrency open func startTunnel(options: [String: Any]? = nil, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { completionHandler(nil) }
    nonisolated(nonsending) open func startTunnel(options: [String: Any]? = nil) async throws {}
    @preconcurrency open func stopTunnel(with reason: NEProviderStopReason, completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
    nonisolated(nonsending) open func stopTunnel(with reason: NEProviderStopReason) async {}
    open func cancelTunnelWithError(_ error: (any Error)?) {}
    open func createTCPConnectionThroughTunnel(to remoteEndpoint: _NetworkExtensionEndpoint, enableTLS: Bool, tlsParameters TLSParameters: NWTLSParameters?, delegate: Any?) -> NWTCPConnection {
        NWTCPConnection(endpoint: remoteEndpoint)
    }
    open func createUDPSessionThroughTunnel(to remoteEndpoint: _NetworkExtensionEndpoint, from localEndpoint: NWHostEndpoint?) -> NWUDPSession { NWUDPSession(endpoint: remoteEndpoint) }
}

open class NEPacket: NSObject, NSCopying {
    open private(set) var data: Data
    open private(set) var protocolFamily: sa_family_t
    open var direction: NETrafficDirection { .any }
    open var metadata: NEFlowMetaData? { nil }
    public init(data: Data, protocolFamily: sa_family_t) {
        self.data = data
        self.protocolFamily = protocolFamily
    }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

/// No packet ever comes in, so whoever reads keeps waiting. What is written goes nowhere.
open class NEPacketTunnelFlow: NSObject {
    public override init() { super.init() }
    @preconcurrency open func readPackets(completionHandler: @escaping @Sendable ([Data], [NSNumber]) -> Void) {}
    open func readPackets() async -> ([Data], [NSNumber]) {
        await wait()
        return ([], [])
    }
    @discardableResult
    open func writePackets(_ packets: [Data], withProtocols protocols: [NSNumber]) -> Bool { true }
    @preconcurrency open func readPacketObjects(completionHandler: @escaping @Sendable ([NEPacket]) -> Void) {}
    nonisolated(nonsending) open func readPacketObjects() async -> [NEPacket] {
        await wait()
        return []
    }
    @discardableResult
    open func writePacketObjects(_ packets: [NEPacket]) -> Bool { true }
    /// Until the task that reads is cancelled.
    private nonisolated(nonsending) func wait() async { while !Task.isCancelled { try? await Task.sleep(for: .seconds(3600)) } }
}

// MARK: - Proxies

open class NEFlowMetaData: NSObject, NSCopying {
    open var sourceAppSigningIdentifier: String { "" }
    open var sourceAppUniqueIdentifier: Data { Data() }
    open var filterFlowIdentifier: UUID? { nil }
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

open class NEAppProxyFlow: NSObject {
    open var metaData: NEFlowMetaData { NEFlowMetaData() }
    open var remoteHostname: String? { nil }
    open var isBound: Bool { false }
    open var interface: NWInterface?
    override init() { super.init() }
    @preconcurrency open func open(withLocalEndpoint localEndpoint: NWHostEndpoint?, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { later { completionHandler(offline) } }
    nonisolated(nonsending) open func open(withLocalEndpoint localEndpoint: NWHostEndpoint?) async throws { throw offline }
    open func open(withLocalFlowEndpoint localEndpoint: NWEndpoint?, completionHandler: @escaping ((any Error)?) -> Void) { later { completionHandler(offline) } }
    nonisolated(nonsending) open func open(withLocalFlowEndpoint localEndpoint: NWEndpoint?) async throws { throw offline }
    open func closeReadWithError(_ error: (any Error)?) {}
    open func closeWriteWithError(_ error: (any Error)?) {}
    open func setMetadata(on parameters: NWParameters) {}
}

open class NEAppProxyTCPFlow: NEAppProxyFlow {
    open var remoteEndpoint: _NetworkExtensionEndpoint { NWHostEndpoint(hostname: "", port: "0") }
    open var remoteFlowEndpoint: NWEndpoint { .hostPort(host: "", port: .any) }
    open func readData(completionHandler: @escaping (Data?, (any Error)?) -> Void) { later { completionHandler(nil, offline) } }
    @preconcurrency open func write(_ data: Data, withCompletionHandler completionHandler: @escaping @Sendable ((any Error)?) -> Void) { later { completionHandler(offline) } }
    nonisolated(nonsending) open func write(_ data: Data) async throws { throw offline }
}

open class NEAppProxyUDPFlow: NEAppProxyFlow {
    open var localEndpoint: _NetworkExtensionEndpoint? { nil }
    open var localFlowEndpoint: NWEndpoint? { nil }
    open func readDatagrams(completionHandler: @escaping ([Data]?, [_NetworkExtensionEndpoint]?, (any Error)?) -> Void) { later { completionHandler(nil, nil, offline) } }
    open func readDatagrams(completionHandler: @escaping ([(Data, NWEndpoint)]?, (any Error)?) -> Void) { later { completionHandler(nil, offline) } }
    nonisolated(nonsending) open func readDatagrams() async -> ([(Data, NWEndpoint)]?, (any Error)?) { (nil, offline) }
    @preconcurrency open func writeDatagrams(_ datagrams: [Data], sentBy remoteEndpoints: [_NetworkExtensionEndpoint], completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        later { completionHandler(offline) }
    }
    nonisolated(nonsending) open func writeDatagrams(_ datagrams: [Data], sentBy remoteEndpoints: [_NetworkExtensionEndpoint]) async throws { throw offline }
    open func writeDatagrams(_ array: [(Data, NWEndpoint)], completionHandler: @escaping ((any Error)?) -> Void) { later { completionHandler(offline) } }
    nonisolated(nonsending) open func writeDatagrams(_ array: [(Data, NWEndpoint)]) async throws { throw offline }
}

public protocol NEAppProxyUDPFlowHandling {
    func handleNewUDPFlow(_ flow: NEAppProxyUDPFlow, initialRemoteFlowEndpoint remoteEndpoint: NWEndpoint) -> Bool
}

open class NEAppProxyProvider: NETunnelProvider {
    @preconcurrency open func startProxy(options: [String: Any]? = nil, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { completionHandler(nil) }
    nonisolated(nonsending) open func startProxy(options: [String: Any]? = nil) async throws {}
    @preconcurrency open func stopProxy(with reason: NEProviderStopReason, completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
    nonisolated(nonsending) open func stopProxy(with reason: NEProviderStopReason) async {}
    open func cancelProxyWithError(_ error: (any Error)?) {}
    open func handleNewFlow(_ flow: NEAppProxyFlow) -> Bool { false }
    open func handleNewUDPFlow(_ flow: NEAppProxyUDPFlow, initialRemoteEndpoint remoteEndpoint: _NetworkExtensionEndpoint) -> Bool { false }
}

open class NEDNSProxyProvider: NEProvider {
    open var systemDNSSettings: [NEDNSSettings]? { nil }
    @preconcurrency open func startProxy(options: [String: Any]? = nil, completionHandler: @escaping @Sendable ((any Error)?) -> Void) { completionHandler(nil) }
    nonisolated(nonsending) open func startProxy(options: [String: Any]? = nil) async throws {}
    @preconcurrency open func stopProxy(with reason: NEProviderStopReason, completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
    nonisolated(nonsending) open func stopProxy(with reason: NEProviderStopReason) async {}
    open func cancelProxyWithError(_ error: (any Error)?) {}
    open func handleNewFlow(_ flow: NEAppProxyFlow) -> Bool { false }
    open func handleNewUDPFlow(_ flow: NEAppProxyUDPFlow, initialRemoteEndpoint remoteEndpoint: _NetworkExtensionEndpoint) -> Bool { false }
}

open class NEAppPushProvider: NEProvider {
    open var providerConfiguration: [String: Any]? { nil }
    open func start() {}
    open func start(completionHandler: @escaping ((any Error)?) -> Void) { completionHandler(nil) }
    @preconcurrency open func stop(with reason: NEProviderStopReason, completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
    nonisolated(nonsending) open func stop(with reason: NEProviderStopReason) async {}
    open func handleTimerEvent() {}
    open func reportIncomingCall(userInfo: [AnyHashable: Any] = [:]) {}
    open func reportPushToTalkMessage(userInfo: [AnyHashable: Any] = [:]) {}
    open func unmatchEthernet() {}
}

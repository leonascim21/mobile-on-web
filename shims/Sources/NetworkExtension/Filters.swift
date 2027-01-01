import Foundation
import Network

// What an app's content filter is made of. As with the other extensions, nobody calls it in a demo.

public let NEFilterFlowBytesMax = UInt64.max
public let NEFilterProviderRemediationMapRemediationURLs = "NEFilterProviderRemediationMapRemediationURLs"
public let NEFilterProviderRemediationMapRemediationButtonTexts = "NEFilterProviderRemediationMapRemediationButtonTexts"
public let NEFilterProviderRemediationURLFlowURL = "NE_FLOW_URL"
public let NEFilterProviderRemediationURLFlowURLHostname = "NE_FLOW_HOSTNAME"
public let NEFilterProviderRemediationURLOrganization = "NE_ORGANIZATION"
public let NEFilterProviderRemediationURLUsername = "NE_USERNAME"

public enum NEFilterAction: Int, Sendable { case invalid = 0, allow, drop, remediate, filterData }

open class NEFilterProvider: NEProvider {
    open private(set) var filterConfiguration = NEFilterProviderConfiguration()
    @preconcurrency open func startFilter(completionHandler: @escaping @Sendable ((any Error)?) -> Void) { completionHandler(nil) }
    nonisolated(nonsending) open func startFilter() async throws {}
    @preconcurrency open func stopFilter(with reason: NEProviderStopReason, completionHandler: @escaping @Sendable () -> Void) { completionHandler() }
    nonisolated(nonsending) open func stopFilter(with reason: NEProviderStopReason) async {}
    open func handle(_ report: NEFilterReport) {}
}

open class NEFilterDataProvider: NEFilterProvider {
    open func handleNewFlow(_ flow: NEFilterFlow) -> NEFilterNewFlowVerdict { .allow() }
    open func handleInboundData(from flow: NEFilterFlow, readBytesStartOffset offset: Int, readBytes: Data) -> NEFilterDataVerdict { .allow() }
    open func handleOutboundData(from flow: NEFilterFlow, readBytesStartOffset offset: Int, readBytes: Data) -> NEFilterDataVerdict { .allow() }
    open func handleInboundDataComplete(for flow: NEFilterFlow) -> NEFilterDataVerdict { .allow() }
    open func handleOutboundDataComplete(for flow: NEFilterFlow) -> NEFilterDataVerdict { .allow() }
    open func handleRemediation(for flow: NEFilterFlow) -> NEFilterRemediationVerdict { .allow() }
    open func handleRulesChanged() {}
}

open class NEFilterControlProvider: NEFilterProvider {
    public final var remediationMap: [String: [String: Any]]?
    public final var urlAppendStringMap: [String: String]?
    @preconcurrency open func handleNewFlow(_ flow: NEFilterFlow, completionHandler: @escaping @Sendable (NEFilterControlVerdict) -> Void) { completionHandler(.allow(withUpdateRules: false)) }
    nonisolated(nonsending) open func handleNewFlow(_ flow: NEFilterFlow) async -> NEFilterControlVerdict { .allow(withUpdateRules: false) }
    @preconcurrency open func handleRemediation(for flow: NEFilterFlow, completionHandler: @escaping @Sendable (NEFilterControlVerdict) -> Void) { completionHandler(.allow(withUpdateRules: false)) }
    nonisolated(nonsending) open func handleRemediation(for flow: NEFilterFlow) async -> NEFilterControlVerdict { .allow(withUpdateRules: false) }
    open func notifyRulesChanged() {}
}

// MARK: - What is filtered

open class NEFilterFlow: NSObject, NSCopying {
    open private(set) var identifier = UUID()
    open var url: URL? { nil }
    open var direction: NETrafficDirection { .any }
    open var sourceAppUniqueIdentifier: Data? { nil }
    open var sourceAppIdentifier: String? { nil }
    open var sourceAppVersion: String? { nil }
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

open class NEFilterBrowserFlow: NEFilterFlow {
    open var parentURL: URL? { nil }
    open var request: URLRequest? { nil }
    open var response: URLResponse? { nil }
}

open class NEFilterSocketFlow: NEFilterFlow {
    open var remoteEndpoint: _NetworkExtensionEndpoint? { nil }
    open var remoteFlowEndpoint: NWEndpoint? { nil }
    open var remoteHostname: String? { nil }
    open var localEndpoint: _NetworkExtensionEndpoint? { nil }
    open var localFlowEndpoint: NWEndpoint? { nil }
    open var socketFamily: Int32 { 0 }
    open var socketType: Int32 { 0 }
    open var socketProtocol: Int32 { 0 }
}

open class NEFilterReport: NSObject, NSCopying {
    public enum Event: Int, Sendable { case newFlow = 1, dataDecision, flowClosed }
    open var flow: NEFilterFlow? { nil }
    open var action: NEFilterAction { .invalid }
    open var event: Event { .newFlow }
    open var bytesInboundCount: Int { 0 }
    open var bytesOutboundCount: Int { 0 }
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

// MARK: - What to do with it

open class NEFilterVerdict: NSObject, NSCopying {
    open var shouldReport = false
    override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

open class NEFilterNewFlowVerdict: NEFilterVerdict {
    open class func allow() -> NEFilterNewFlowVerdict { NEFilterNewFlowVerdict() }
    open class func drop() -> NEFilterNewFlowVerdict { NEFilterNewFlowVerdict() }
    open class func needRules() -> NEFilterNewFlowVerdict { NEFilterNewFlowVerdict() }
    open class func filterDataVerdict(withFilterInbound filterInbound: Bool, peekInboundBytes: Int, filterOutbound: Bool, peekOutboundBytes: Int) -> NEFilterNewFlowVerdict { NEFilterNewFlowVerdict() }
    open class func remediateVerdict(withRemediationURLMapKey remediationURLMapKey: String, remediationButtonTextMapKey: String) -> NEFilterNewFlowVerdict { NEFilterNewFlowVerdict() }
    open class func urlAppendStringVerdict(withMapKey urlAppendMapKey: String) -> NEFilterNewFlowVerdict { NEFilterNewFlowVerdict() }
}

open class NEFilterDataVerdict: NEFilterVerdict {
    override init() { super.init() }
    public init(passBytes: Int, peekBytes: Int) { super.init() }
    open class func allow() -> NEFilterDataVerdict { NEFilterDataVerdict() }
    open class func drop() -> NEFilterDataVerdict { NEFilterDataVerdict() }
    open class func needRules() -> NEFilterDataVerdict { NEFilterDataVerdict() }
    open class func remediateVerdict(withRemediationURLMapKey remediationURLMapKey: String?, remediationButtonTextMapKey: String?) -> NEFilterDataVerdict { NEFilterDataVerdict() }
}

open class NEFilterControlVerdict: NEFilterNewFlowVerdict {
    open class func allow(withUpdateRules updateRules: Bool) -> NEFilterControlVerdict { NEFilterControlVerdict() }
    open class func drop(withUpdateRules updateRules: Bool) -> NEFilterControlVerdict { NEFilterControlVerdict() }
    open class func updateRules() -> NEFilterControlVerdict { NEFilterControlVerdict() }
}

open class NEFilterRemediationVerdict: NEFilterVerdict {
    open class func allow() -> NEFilterRemediationVerdict { NEFilterRemediationVerdict() }
    open class func drop() -> NEFilterRemediationVerdict { NEFilterRemediationVerdict() }
    open class func needRules() -> NEFilterRemediationVerdict { NEFilterRemediationVerdict() }
}

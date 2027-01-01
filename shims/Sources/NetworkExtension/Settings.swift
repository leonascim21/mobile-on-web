import Foundation

// What an app sets, and reads back. Each can be copied, as on a phone.

public enum NEVPNIKEAuthenticationMethod: Int, Sendable { case none = 0, certificate, sharedSecret }
public enum NEVPNIKEv2EncryptionAlgorithm: Int, Sendable {
    case algorithmDES = 1, algorithm3DES, algorithmAES128, algorithmAES256, algorithmAES128GCM, algorithmAES256GCM, algorithmChaCha20Poly1305
}
public enum NEVPNIKEv2IntegrityAlgorithm: Int, Sendable { case SHA96 = 1, SHA160, SHA256, SHA384, SHA512 }
public enum NEVPNIKEv2DiffieHellmanGroup: Int, Sendable {
    case groupInvalid = 0, group1 = 1, group2 = 2, group5 = 5, group14 = 14, group15, group16, group17, group18, group19, group20, group21
    case group31 = 31, group32
}
public enum NEVPNIKEv2PostQuantumKeyExchangeMethod: Int, Sendable { case methodNone = 0, method36 = 36, method37 }
public enum NEVPNIKEv2DeadPeerDetectionRate: Int, Sendable { case none = 0, low, medium, high }
public enum NEVPNIKEv2CertificateType: Int, Sendable { case RSA = 1, ECDSA256, ECDSA384, ECDSA521, ed25519, RSAPSS }
public enum NEVPNIKEv2TLSVersion: Int, Sendable { case versionDefault = 0, version1_0, version1_1, version1_2, version1_3 }
public enum NEOnDemandRuleAction: Int, Sendable { case connect = 1, disconnect, evaluateConnection, ignore }
public enum NEOnDemandRuleInterfaceType: Int, Sendable { case any = 0, wiFi = 2, cellular }
public enum NEEvaluateConnectionRuleAction: Int, Sendable { case connectIfNeeded = 1, neverConnect }
public enum NEDNSProtocol: Int, Sendable { case cleartext = 1, TLS, HTTPS }

/// How to reach a VPN.
open class NEVPNProtocol: NSObject, NSCopying {
    open var serverAddress: String?
    open var username: String?
    open var passwordReference: Data?
    open var identityReference: Data?
    open var identityData: Data?
    open var identityDataPassword: String?
    open var disconnectOnSleep = false
    open var proxySettings: NEProxySettings?
    open var includeAllNetworks = false
    open var excludeLocalNetworks = false
    open var excludeCellularServices = true
    open var excludeAPNs = true
    open var excludeDeviceCommunication = true
    open var enforceRoutes = false
    open var sliceUUID: String?
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEVPNProtocol()
        fill(copy)
        return copy
    }
    func fill(_ copy: NEVPNProtocol) {
        copy.serverAddress = serverAddress
        copy.username = username
        copy.passwordReference = passwordReference
        copy.identityReference = identityReference
        copy.identityData = identityData
        copy.identityDataPassword = identityDataPassword
        copy.disconnectOnSleep = disconnectOnSleep
        copy.proxySettings = proxySettings
        copy.includeAllNetworks = includeAllNetworks
        copy.excludeLocalNetworks = excludeLocalNetworks
        copy.excludeCellularServices = excludeCellularServices
        copy.excludeAPNs = excludeAPNs
        copy.excludeDeviceCommunication = excludeDeviceCommunication
        copy.enforceRoutes = enforceRoutes
        copy.sliceUUID = sliceUUID
    }
}

/// For a VPN that an extension of the app handles.
open class NETunnelProviderProtocol: NEVPNProtocol {
    open var providerConfiguration: [String: Any]?
    open var providerBundleIdentifier: String?
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NETunnelProviderProtocol()
        fill(copy)
        return copy
    }
    override func fill(_ copy: NEVPNProtocol) {
        super.fill(copy)
        guard let copy = copy as? NETunnelProviderProtocol else { return }
        copy.providerConfiguration = providerConfiguration
        copy.providerBundleIdentifier = providerBundleIdentifier
    }
}

open class NEDNSProxyProviderProtocol: NEVPNProtocol {
    open var providerConfiguration: [String: Any]?
    open var providerBundleIdentifier: String?
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEDNSProxyProviderProtocol()
        fill(copy)
        return copy
    }
    override func fill(_ copy: NEVPNProtocol) {
        super.fill(copy)
        guard let copy = copy as? NEDNSProxyProviderProtocol else { return }
        copy.providerConfiguration = providerConfiguration
        copy.providerBundleIdentifier = providerBundleIdentifier
    }
}

open class NEVPNProtocolIPSec: NEVPNProtocol {
    open var authenticationMethod = NEVPNIKEAuthenticationMethod.none
    open var useExtendedAuthentication = false
    open var sharedSecretReference: Data?
    open var localIdentifier: String?
    open var remoteIdentifier: String?
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEVPNProtocolIPSec()
        fill(copy)
        return copy
    }
    override func fill(_ copy: NEVPNProtocol) {
        super.fill(copy)
        guard let copy = copy as? NEVPNProtocolIPSec else { return }
        copy.authenticationMethod = authenticationMethod
        copy.useExtendedAuthentication = useExtendedAuthentication
        copy.sharedSecretReference = sharedSecretReference
        copy.localIdentifier = localIdentifier
        copy.remoteIdentifier = remoteIdentifier
    }
}

open class NEVPNProtocolIKEv2: NEVPNProtocolIPSec {
    open private(set) var ikeSecurityAssociationParameters: NEVPNIKEv2SecurityAssociationParameters = NEVPNIKEv2SecurityAssociationParameters()
    open private(set) var childSecurityAssociationParameters: NEVPNIKEv2SecurityAssociationParameters = NEVPNIKEv2SecurityAssociationParameters()
    open var serverCertificateIssuerCommonName: String?
    open var serverCertificateCommonName: String?
    open var certificateType = NEVPNIKEv2CertificateType.RSA
    open var minimumTLSVersion = NEVPNIKEv2TLSVersion.versionDefault
    open var maximumTLSVersion = NEVPNIKEv2TLSVersion.versionDefault
    open var deadPeerDetectionRate = NEVPNIKEv2DeadPeerDetectionRate.medium
    open var useConfigurationAttributeInternalIPSubnet = false
    open var disableMOBIKE = false
    open var disableRedirect = false
    open var enablePFS = false
    open var enableRevocationCheck = false
    open var strictRevocationCheck = false
    open var enableFallback = false
    open var allowPostQuantumKeyExchangeFallback = false
    open var mtu = 1280
    open var ppkConfiguration: NEVPNIKEv2PPKConfiguration?
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEVPNProtocolIKEv2()
        fill(copy)
        return copy
    }
    override func fill(_ copy: NEVPNProtocol) {
        super.fill(copy)
        guard let copy = copy as? NEVPNProtocolIKEv2 else { return }
        copy.ikeSecurityAssociationParameters = ikeSecurityAssociationParameters
        copy.childSecurityAssociationParameters = childSecurityAssociationParameters
        copy.serverCertificateIssuerCommonName = serverCertificateIssuerCommonName
        copy.serverCertificateCommonName = serverCertificateCommonName
        copy.certificateType = certificateType
        copy.minimumTLSVersion = minimumTLSVersion
        copy.maximumTLSVersion = maximumTLSVersion
        copy.deadPeerDetectionRate = deadPeerDetectionRate
        copy.useConfigurationAttributeInternalIPSubnet = useConfigurationAttributeInternalIPSubnet
        copy.disableMOBIKE = disableMOBIKE
        copy.disableRedirect = disableRedirect
        copy.enablePFS = enablePFS
        copy.enableRevocationCheck = enableRevocationCheck
        copy.strictRevocationCheck = strictRevocationCheck
        copy.enableFallback = enableFallback
        copy.allowPostQuantumKeyExchangeFallback = allowPostQuantumKeyExchangeFallback
        copy.mtu = mtu
        copy.ppkConfiguration = ppkConfiguration
    }
}

open class NEVPNIKEv2SecurityAssociationParameters: NSObject, NSCopying {
    open var encryptionAlgorithm = NEVPNIKEv2EncryptionAlgorithm.algorithmAES256
    open var integrityAlgorithm = NEVPNIKEv2IntegrityAlgorithm.SHA256
    open var diffieHellmanGroup = NEVPNIKEv2DiffieHellmanGroup.group14
    open var postQuantumKeyExchangeMethods: [NEVPNIKEv2PostQuantumKeyExchangeMethod] = []
    open var lifetimeMinutes: Int32 = 60
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEVPNIKEv2SecurityAssociationParameters()
        copy.encryptionAlgorithm = encryptionAlgorithm
        copy.integrityAlgorithm = integrityAlgorithm
        copy.diffieHellmanGroup = diffieHellmanGroup
        copy.postQuantumKeyExchangeMethods = postQuantumKeyExchangeMethods
        copy.lifetimeMinutes = lifetimeMinutes
        return copy
    }
}

open class NEVPNIKEv2PPKConfiguration: NSObject, NSCopying {
    open private(set) var identifier: String
    open private(set) var keychainReference: Data
    open var isMandatory = true
    public init(identifier: String, keychainReference: Data) {
        self.identifier = identifier
        self.keychainReference = keychainReference
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEVPNIKEv2PPKConfiguration(identifier: identifier, keychainReference: keychainReference)
        copy.isMandatory = isMandatory
        return copy
    }
}

/// When to switch a VPN on or off. A demo keeps the rules, but only the app switches its VPN.
open class NEOnDemandRule: NSObject, NSCopying {
    open var dnsSearchDomainMatch: [String]?
    open var dnsServerAddressMatch: [String]?
    open var interfaceTypeMatch = NEOnDemandRuleInterfaceType.any
    open var ssidMatch: [String]?
    open var probeURL: URL?
    open var action: NEOnDemandRuleAction { .connect }
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEOnDemandRule()
        fill(copy)
        return copy
    }
    func fill(_ copy: NEOnDemandRule) {
        copy.dnsSearchDomainMatch = dnsSearchDomainMatch
        copy.dnsServerAddressMatch = dnsServerAddressMatch
        copy.interfaceTypeMatch = interfaceTypeMatch
        copy.ssidMatch = ssidMatch
        copy.probeURL = probeURL
    }
}

open class NEOnDemandRuleConnect: NEOnDemandRule {
    open override var action: NEOnDemandRuleAction { .connect }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEOnDemandRuleConnect()
        fill(copy)
        return copy
    }
}

open class NEOnDemandRuleDisconnect: NEOnDemandRule {
    open override var action: NEOnDemandRuleAction { .disconnect }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEOnDemandRuleDisconnect()
        fill(copy)
        return copy
    }
}

open class NEOnDemandRuleIgnore: NEOnDemandRule {
    open override var action: NEOnDemandRuleAction { .ignore }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEOnDemandRuleIgnore()
        fill(copy)
        return copy
    }
}

open class NEOnDemandRuleEvaluateConnection: NEOnDemandRule {
    open var connectionRules: [NEEvaluateConnectionRule]?
    open override var action: NEOnDemandRuleAction { .evaluateConnection }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEOnDemandRuleEvaluateConnection()
        fill(copy)
        return copy
    }
    override func fill(_ copy: NEOnDemandRule) {
        super.fill(copy)
        guard let copy = copy as? NEOnDemandRuleEvaluateConnection else { return }
        copy.connectionRules = connectionRules
    }
}

open class NEEvaluateConnectionRule: NSObject, NSCopying {
    open private(set) var matchDomains: [String]
    open private(set) var action: NEEvaluateConnectionRuleAction
    open var useDNSServers: [String]?
    open var probeURL: URL?
    public init(matchDomains: [String], andAction action: NEEvaluateConnectionRuleAction) {
        self.matchDomains = matchDomains
        self.action = action
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEEvaluateConnectionRule(matchDomains: matchDomains, andAction: action)
        copy.useDNSServers = useDNSServers
        copy.probeURL = probeURL
        return copy
    }
}

open class NEProxyServer: NSObject, NSCopying {
    open private(set) var address: String
    open private(set) var port: Int
    open var authenticationRequired = false
    open var username: String?
    open var password: String?
    public init(address: String, port: Int) {
        self.address = address
        self.port = port
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEProxyServer(address: address, port: port)
        copy.authenticationRequired = authenticationRequired
        copy.username = username
        copy.password = password
        return copy
    }
}

open class NEProxySettings: NSObject, NSCopying {
    open var autoProxyConfigurationEnabled = false
    open var proxyAutoConfigurationURL: URL?
    open var proxyAutoConfigurationJavaScript: String?
    open var httpEnabled = false
    open var httpServer: NEProxyServer?
    open var httpsEnabled = false
    open var httpsServer: NEProxyServer?
    open var excludeSimpleHostnames = false
    open var exceptionList: [String]?
    open var matchDomains: [String]?
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEProxySettings()
        copy.autoProxyConfigurationEnabled = autoProxyConfigurationEnabled
        copy.proxyAutoConfigurationURL = proxyAutoConfigurationURL
        copy.proxyAutoConfigurationJavaScript = proxyAutoConfigurationJavaScript
        copy.httpEnabled = httpEnabled
        copy.httpServer = httpServer
        copy.httpsEnabled = httpsEnabled
        copy.httpsServer = httpsServer
        copy.excludeSimpleHostnames = excludeSimpleHostnames
        copy.exceptionList = exceptionList
        copy.matchDomains = matchDomains
        return copy
    }
}

open class NEDNSSettings: NSObject, NSCopying {
    open private(set) var servers: [String]
    open var searchDomains: [String]?
    open var domainName: String?
    open var matchDomains: [String]?
    open var matchDomainsNoSearch = false
    open var allowFailover = false
    open var dnsProtocol: NEDNSProtocol { .cleartext }
    public init(servers: [String]) {
        self.servers = servers
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEDNSSettings(servers: servers)
        fill(copy)
        return copy
    }
    func fill(_ copy: NEDNSSettings) {
        copy.searchDomains = searchDomains
        copy.domainName = domainName
        copy.matchDomains = matchDomains
        copy.matchDomainsNoSearch = matchDomainsNoSearch
        copy.allowFailover = allowFailover
    }
}

open class NEDNSOverTLSSettings: NEDNSSettings {
    open var serverName: String?
    open var identityReference: Data?
    open override var dnsProtocol: NEDNSProtocol { .TLS }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEDNSOverTLSSettings(servers: servers)
        fill(copy)
        return copy
    }
    override func fill(_ copy: NEDNSSettings) {
        super.fill(copy)
        guard let copy = copy as? NEDNSOverTLSSettings else { return }
        copy.serverName = serverName
        copy.identityReference = identityReference
    }
}

open class NEDNSOverHTTPSSettings: NEDNSSettings {
    open var serverURL: URL?
    open var identityReference: Data?
    open override var dnsProtocol: NEDNSProtocol { .HTTPS }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEDNSOverHTTPSSettings(servers: servers)
        fill(copy)
        return copy
    }
    override func fill(_ copy: NEDNSSettings) {
        super.fill(copy)
        guard let copy = copy as? NEDNSOverHTTPSSettings else { return }
        copy.serverURL = serverURL
        copy.identityReference = identityReference
    }
}

open class NEIPv4Route: NSObject, NSCopying {
    open private(set) var destinationAddress: String
    open private(set) var destinationSubnetMask: String
    open var gatewayAddress: String?
    open class func `default`() -> NEIPv4Route { NEIPv4Route(destinationAddress: "0.0.0.0", subnetMask: "0.0.0.0") }
    public init(destinationAddress: String, subnetMask destinationSubnetMask: String) {
        self.destinationAddress = destinationAddress
        self.destinationSubnetMask = destinationSubnetMask
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEIPv4Route(destinationAddress: destinationAddress, subnetMask: destinationSubnetMask)
        copy.gatewayAddress = gatewayAddress
        return copy
    }
}

open class NEIPv4Settings: NSObject, NSCopying {
    open private(set) var addresses: [String]
    open private(set) var subnetMasks: [String]
    open var includedRoutes: [NEIPv4Route]?
    open var excludedRoutes: [NEIPv4Route]?
    public init(addresses: [String], subnetMasks: [String]) {
        self.addresses = addresses
        self.subnetMasks = subnetMasks
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEIPv4Settings(addresses: addresses, subnetMasks: subnetMasks)
        copy.includedRoutes = includedRoutes
        copy.excludedRoutes = excludedRoutes
        return copy
    }
}

open class NEIPv6Route: NSObject, NSCopying {
    open private(set) var destinationAddress: String
    open private(set) var destinationNetworkPrefixLength: NSNumber
    open var gatewayAddress: String?
    open class func `default`() -> NEIPv6Route { NEIPv6Route(destinationAddress: "::", networkPrefixLength: 0) }
    public init(destinationAddress: String, networkPrefixLength destinationNetworkPrefixLength: NSNumber) {
        self.destinationAddress = destinationAddress
        self.destinationNetworkPrefixLength = destinationNetworkPrefixLength
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEIPv6Route(destinationAddress: destinationAddress, networkPrefixLength: destinationNetworkPrefixLength)
        copy.gatewayAddress = gatewayAddress
        return copy
    }
}

open class NEIPv6Settings: NSObject, NSCopying {
    open private(set) var addresses: [String]
    open private(set) var networkPrefixLengths: [NSNumber]
    open var includedRoutes: [NEIPv6Route]?
    open var excludedRoutes: [NEIPv6Route]?
    public init(addresses: [String], networkPrefixLengths: [NSNumber]) {
        self.addresses = addresses
        self.networkPrefixLengths = networkPrefixLengths
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEIPv6Settings(addresses: addresses, networkPrefixLengths: networkPrefixLengths)
        copy.includedRoutes = includedRoutes
        copy.excludedRoutes = excludedRoutes
        return copy
    }
}

open class NETunnelNetworkSettings: NSObject, NSCopying {
    open private(set) var tunnelRemoteAddress: String
    open var dnsSettings: NEDNSSettings?
    open var proxySettings: NEProxySettings?
    public init(tunnelRemoteAddress: String) {
        self.tunnelRemoteAddress = tunnelRemoteAddress
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NETunnelNetworkSettings(tunnelRemoteAddress: tunnelRemoteAddress)
        fill(copy)
        return copy
    }
    func fill(_ copy: NETunnelNetworkSettings) {
        copy.dnsSettings = dnsSettings
        copy.proxySettings = proxySettings
    }
}

open class NEPacketTunnelNetworkSettings: NETunnelNetworkSettings {
    open var ipv4Settings: NEIPv4Settings?
    open var ipv6Settings: NEIPv6Settings?
    open var mtu: NSNumber?
    open var tunnelOverheadBytes: NSNumber?
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEPacketTunnelNetworkSettings(tunnelRemoteAddress: tunnelRemoteAddress)
        fill(copy)
        return copy
    }
    override func fill(_ copy: NETunnelNetworkSettings) {
        super.fill(copy)
        guard let copy = copy as? NEPacketTunnelNetworkSettings else { return }
        copy.ipv4Settings = ipv4Settings
        copy.ipv6Settings = ipv6Settings
        copy.mtu = mtu
        copy.tunnelOverheadBytes = tunnelOverheadBytes
    }
}

open class NEAppRule: NSObject, NSCopying {
    open private(set) var matchSigningIdentifier: String
    open var matchPath: String?
    open var matchDomains: [Any]?
    public init(signingIdentifier matchSigningIdentifier: String) {
        self.matchSigningIdentifier = matchSigningIdentifier
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEAppRule(signingIdentifier: matchSigningIdentifier)
        copy.matchPath = matchPath
        copy.matchDomains = matchDomains
        return copy
    }
}

open class NEFilterProviderConfiguration: NSObject, NSCopying {
    open var filterBrowsers = false
    open var filterSockets = false
    open var vendorConfiguration: [String: Any]?
    open var serverAddress: String?
    open var username: String?
    open var organization: String?
    open var passwordReference: Data?
    open var identityReference: Data?
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEFilterProviderConfiguration()
        copy.filterBrowsers = filterBrowsers
        copy.filterSockets = filterSockets
        copy.vendorConfiguration = vendorConfiguration
        copy.serverAddress = serverAddress
        copy.username = username
        copy.organization = organization
        copy.passwordReference = passwordReference
        copy.identityReference = identityReference
        return copy
    }
}

open class NERelay: NSObject, NSCopying {
    open var http3RelayURL: URL?
    open var http2RelayURL: URL?
    open var dnsOverHTTPSURL: URL?
    open var rawPublicKeys: [Data]?
    open var additionalHTTPHeaderFields: [String: String] = [:]
    open var identityData: Data?
    open var identityDataPassword: String?
    open var syntheticDNSAnswerIPv4Prefix: String?
    open var syntheticDNSAnswerIPv6Prefix: String?
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NERelay()
        copy.http3RelayURL = http3RelayURL
        copy.http2RelayURL = http2RelayURL
        copy.dnsOverHTTPSURL = dnsOverHTTPSURL
        copy.rawPublicKeys = rawPublicKeys
        copy.additionalHTTPHeaderFields = additionalHTTPHeaderFields
        copy.identityData = identityData
        copy.identityDataPassword = identityDataPassword
        copy.syntheticDNSAnswerIPv4Prefix = syntheticDNSAnswerIPv4Prefix
        copy.syntheticDNSAnswerIPv6Prefix = syntheticDNSAnswerIPv6Prefix
        return copy
    }
}

open class NEPrivateLTENetwork: NSObject, NSCopying {
    open var mobileCountryCode = ""
    open var mobileNetworkCode = ""
    open var trackingAreaCode: String?
    public override init() { super.init() }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = NEPrivateLTENetwork()
        copy.mobileCountryCode = mobileCountryCode
        copy.mobileNetworkCode = mobileNetworkCode
        copy.trackingAreaCode = trackingAreaCode
        return copy
    }
}

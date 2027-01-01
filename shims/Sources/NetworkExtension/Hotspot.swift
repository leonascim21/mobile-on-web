import Foundation

/// Joins Wi-Fi networks. The visitor is taken to say no each time.
open class NEHotspotConfigurationManager: NSObject {
    // A page has one thread.
    nonisolated(unsafe) private static let only = NEHotspotConfigurationManager()
    open class var shared: NEHotspotConfigurationManager { only }

    @preconcurrency open func apply(_ configuration: NEHotspotConfiguration, completionHandler: (@Sendable ((any Error)?) -> Void)? = nil) {
        let problem = configuration.problem ?? .userDenied
        later { completionHandler?(NSError(domain: NEHotspotConfigurationErrorDomain, code: problem.rawValue, userInfo: [
            NSLocalizedDescriptionKey: problem == .userDenied ? "User denied." : "Invalid configuration.",
        ])) }
    }
    nonisolated(nonsending) open func apply(_ configuration: NEHotspotConfiguration) async throws { try await finish { apply(configuration, completionHandler: $0) } }
    open func removeConfiguration(forSSID SSID: String) {}
    open func removeConfiguration(forHS20DomainName domainName: String) {}
    @preconcurrency open func getConfiguredSSIDs(completionHandler: @escaping @Sendable ([String]) -> Void) { later { completionHandler([]) } }
    open func configuredSSIDs() async -> [String] { [] }
}

/// A network to join.
open class NEHotspotConfiguration: NSObject, _FieldCopying {
    open private(set) var ssid = ""
    open private(set) var ssidPrefix = ""
    open var joinOnce = false
    open var hidden = false
    open var lifeTimeInDays: NSNumber = 365
    private var passphrase: String?, isWEP = false, isPasspoint = false

    public init(ssid SSID: String) { ssid = SSID }
    public init(ssid SSID: String, passphrase: String, isWEP: Bool) {
        ssid = SSID
        self.passphrase = passphrase
        self.isWEP = isWEP
    }
    public init(ssid SSID: String, eapSettings: NEHotspotEAPSettings) { ssid = SSID }
    public init(hs20Settings: NEHotspotHS20Settings, eapSettings: NEHotspotEAPSettings) { isPasspoint = true }
    public init(ssidPrefix SSIDPrefix: String) { ssidPrefix = SSIDPrefix }
    public init(ssidPrefix SSIDPrefix: String, passphrase: String, isWEP: Bool) {
        ssidPrefix = SSIDPrefix
        self.passphrase = passphrase
        self.isWEP = isWEP
    }

    /// What iOS finds wrong before it asks.
    var problem: NEHotspotConfigurationError? {
        if isPasspoint { return nil }
        if ssid.isEmpty && ssidPrefix.isEmpty || ssid.utf8.count > 32 { return .invalidSSID }
        if !ssidPrefix.isEmpty && !(3...32).contains(ssidPrefix.utf8.count) { return .invalidSSIDPrefix }
        guard let length = passphrase?.utf8.count else { return nil }
        if isWEP { return [5, 10, 13, 26].contains(length) ? nil : .invalidWEPPassphrase }
        return (8...64).contains(length) ? nil : .invalidWPAPassphrase
    }
}

/// How to sign in to a company's network.
open class NEHotspotEAPSettings: NSObject, _FieldCopying {
    public enum EAPType: Int, Sendable { case EAPTLS = 13, EAPTTLS = 21, EAPPEAP = 25, EAPFAST = 43 }
    public enum TLSVersion: Int, Sendable { case _1_0 = 0, _1_1, _1_2 }
    public enum TTLSInnerAuthenticationType: Int, Sendable {
        case eapttlsInnerAuthenticationPAP = 0, eapttlsInnerAuthenticationCHAP, eapttlsInnerAuthenticationMSCHAP
        case eapttlsInnerAuthenticationMSCHAPv2, eapttlsInnerAuthenticationEAP
    }
    open var supportedEAPTypes: [NSNumber] = []
    open var username = ""
    open var password = ""
    open var outerIdentity = ""
    open var trustedServerNames: [String] = []
    open var isTLSClientCertificateRequired = false
    open var preferredTLSVersion = TLSVersion._1_2
    open var ttlsInnerAuthenticationType = TTLSInnerAuthenticationType.eapttlsInnerAuthenticationEAP
    public override init() { super.init() }
    @discardableResult
    open func setTrustedServerCertificates(_ certificates: [Any]) -> Bool { !certificates.isEmpty }
}

open class NEHotspotHS20Settings: NSObject, _FieldCopying {
    open private(set) var domainName: String
    open var isRoamingEnabled: Bool
    open var roamingConsortiumOIs: [String] = []
    open var naiRealmNames: [String] = []
    open var mccAndMNCs: [String] = []
    public init(domainName: String, roamingEnabled: Bool) {
        self.domainName = domainName
        isRoamingEnabled = roamingEnabled
    }
}

// MARK: - The network the device is on

public enum NEHotspotNetworkSecurityType: Int, Sendable { case open = 0, WEP, personal, enterprise, unknown }
public enum NEHotspotHelperConfidence: Int, Sendable { case none = 0, low, high }

/// A Wi-Fi network. A web page can't know which one the device is on.
open class NEHotspotNetwork: NSObject {
    open var ssid: String { "" }
    open var bssid: String { "" }
    open var signalStrength: Double { 0 }
    open var isSecure: Bool { false }
    open var didAutoJoin: Bool { false }
    open var didJustJoin: Bool { false }
    open var isChosenHelper: Bool { false }
    open var securityType: NEHotspotNetworkSecurityType { .unknown }
    public override init() { super.init() }

    @preconcurrency open class func fetchCurrent(completionHandler: @escaping @Sendable (NEHotspotNetwork?) -> Void) { later { completionHandler(nil) } }
    nonisolated(nonsending) open class func fetchCurrent() async -> NEHotspotNetwork? { nil }
    open func setConfidence(_ confidence: NEHotspotHelperConfidence) {}
    open func setPassword(_ password: String) {}
}

// MARK: - Helping others join

public enum NEHotspotHelperCommandType: Int, Sendable { case none = 0, filterScanList, evaluate, authenticate, presentUI, maintain, logoff }
public enum NEHotspotHelperResult: Int, Sendable {
    case success = 0, failure, uiRequired, commandNotRecognized, authenticationRequired, unsupportedNetwork, temporaryFailure
}
public typealias NEHotspotHelperHandler = (NEHotspotHelperCommand) -> Void
public let kNEHotspotHelperOptionDisplayName = "kNEHotspotHelperOptionDisplayName"

/// Only apps that Apple allows to may help, so this one isn't.
open class NEHotspotHelper: NSObject {
    open class func register(options: [String: Any]? = nil, queue: DispatchQueue, handler: @escaping NEHotspotHelperHandler) -> Bool { false }
    open class func supportedNetworkInterfaces() -> [Any]? { nil }
    @discardableResult
    open class func logoff(_ network: NEHotspotNetwork) -> Bool { false }
}

open class NEHotspotHelperCommand: NSObject {
    open var commandType: NEHotspotHelperCommandType { .none }
    open var network: NEHotspotNetwork? { nil }
    open var networkList: [NEHotspotNetwork]? { nil }
    open func createResponse(_ result: NEHotspotHelperResult) -> NEHotspotHelperResponse { NEHotspotHelperResponse() }
    override init() { super.init() }
}

open class NEHotspotHelperResponse: NSObject {
    open func setNetwork(_ network: NEHotspotNetwork) {}
    open func setNetworkList(_ networkList: [NEHotspotNetwork]) {}
    open func deliver() {}
    override init() { super.init() }
}

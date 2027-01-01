// A browser stand-in for Apple's CFNetwork, what Foundation doesn't have of it: proxy settings, error codes, names,
// the header for a password, and hosts. The browser looks up names itself and tells a page no address, so finding out
// about a host fails.
@_exported import Foundation

/// What a Copy function hands back. Core Foundation's values are Swift values here, which `Unmanaged` can't hold.
public struct _CFNetworkReturn<Value> {
    let value: Value
    public func takeRetainedValue() -> Value { value }
    public func takeUnretainedValue() -> Value { value }
    public func retain() -> Self { self }
    public func release() {}
    public func autorelease() -> Self { self }
}

/// Stands for CoreFoundation's CFStreamError.
public struct _CFNetworkStreamError: Sendable {
    public var domain: CFIndex
    public var error: Int32
    public init(domain: CFIndex = 0, error: Int32 = 0) {
        self.domain = domain
        self.error = error
    }
}

// MARK: - Proxies

/// The settings of a phone on Wi-Fi without a proxy or VPN. A page can't see what the browser uses.
public func CFNetworkCopySystemProxySettings() -> _CFNetworkReturn<CFDictionary>? {
    var settings: CFDictionary = ["FTPPassive": 1, "ExceptionsList": ["*.local", "169.254/16"]]
    settings["__SCOPED__"] = ["en0": settings]
    return _CFNetworkReturn(value: settings)
}

/// The proxy that the settings name for the address, or that there is none.
public func CFNetworkCopyProxiesForURL(_ url: CFURL, _ proxySettings: CFDictionary) -> _CFNetworkReturn<CFArray> {
    func proxy(_ name: String, _ type: CFString) -> CFDictionary? {
        guard (proxySettings[name + "Enable"] as? NSNumber)?.boolValue ?? (proxySettings[name + "Enable"] as? Bool) ?? (proxySettings[name + "Enable"] as? Int == 1),
              let host = proxySettings[name + "Proxy"] as? String else { return nil }
        var proxy: CFDictionary = [kCFProxyTypeKey: type, kCFProxyHostNameKey: host]
        proxy[kCFProxyPortNumberKey] = proxySettings[name + "Port"]
        return proxy
    }
    // A proxy for encrypted addresses is an ordinary HTTP proxy that is asked for a tunnel.
    let found = url.scheme?.lowercased() == "https" ? proxy("HTTPS", kCFProxyTypeHTTPS) : proxy("HTTP", kCFProxyTypeHTTP)
    return _CFNetworkReturn(value: [found ?? proxy("SOCKS", kCFProxyTypeSOCKS) ?? [kCFProxyTypeKey: kCFProxyTypeNone]])
}

public let kCFNetworkProxiesHTTPEnable: CFString = "HTTPEnable"
public let kCFNetworkProxiesHTTPPort: CFString = "HTTPPort"
public let kCFNetworkProxiesHTTPProxy: CFString = "HTTPProxy"
public let kCFNetworkProxiesProxyAutoConfigEnable: CFString = "ProxyAutoConfigEnable"
public let kCFNetworkProxiesProxyAutoConfigURLString: CFString = "ProxyAutoConfigURLString"
public let kCFNetworkProxiesProxyAutoConfigJavaScript: CFString = "ProxyAutoConfigJavaScript"

public let kCFProxyTypeKey: CFString = "kCFProxyTypeKey"
public let kCFProxyHostNameKey: CFString = "kCFProxyHostNameKey"
public let kCFProxyPortNumberKey: CFString = "kCFProxyPortNumberKey"
public let kCFProxyUsernameKey: CFString = "kCFProxyUsernameKey"
public let kCFProxyPasswordKey: CFString = "kCFProxyPasswordKey"
public let kCFProxyAutoConfigurationURLKey: CFString = "kCFProxyAutoConfigurationURLKey"
public let kCFProxyAutoConfigurationJavaScriptKey: CFString = "kCFProxyAutoConfigurationJavaScriptKey"
public let kCFProxyAutoConfigurationHTTPResponseKey: CFString = "kCFProxyAutoConfigurationHTTPResponseKey"
public let kCFProxyTypeNone: CFString = "kCFProxyTypeNone"
public let kCFProxyTypeHTTP: CFString = "kCFProxyTypeHTTP"
public let kCFProxyTypeHTTPS: CFString = "kCFProxyTypeHTTPS"
public let kCFProxyTypeSOCKS: CFString = "kCFProxyTypeSOCKS"
public let kCFProxyTypeFTP: CFString = "kCFProxyTypeFTP"
public let kCFProxyTypeAutoConfigurationURL: CFString = "kCFProxyTypeAutoConfigurationURL"
public let kCFProxyTypeAutoConfigurationJavaScript: CFString = "kCFProxyTypeAutoConfigurationJavaScript"

// MARK: - Hosts

public final class CFHost: Hashable {
    fileprivate let name: String?
    fileprivate let address: Data?
    fileprivate var client: CFHostClientCallBack?
    fileprivate var context = CFHostClientContext()
    fileprivate var search = 0

    fileprivate init(name: String?, address: Data?) {
        self.name = name
        self.address = address
    }
    public static func == (a: CFHost, b: CFHost) -> Bool { a === b }
    public func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(self)) }
}

public enum CFHostInfoType: Int32, Sendable { case addresses = 0, names, reachability }

public typealias CFHostClientCallBack = (CFHost, CFHostInfoType, UnsafePointer<_CFNetworkStreamError>?, UnsafeMutableRawPointer?) -> Void

public struct CFHostClientContext {
    public var version: CFIndex = 0
    public var info: UnsafeMutableRawPointer?
    public var retain: ((UnsafeRawPointer?) -> UnsafeRawPointer?)?
    public var release: ((UnsafeRawPointer?) -> Void)?
    public var copyDescription: ((UnsafeRawPointer?) -> Unmanaged<NSString>?)?
    public init() {}
    public init(
        version: CFIndex, info: UnsafeMutableRawPointer?, retain: ((UnsafeRawPointer?) -> UnsafeRawPointer?)?,
        release: ((UnsafeRawPointer?) -> Void)?, copyDescription: ((UnsafeRawPointer?) -> Unmanaged<NSString>?)?
    ) {
        self.version = version
        self.info = info
        self.retain = retain
        self.release = release
        self.copyDescription = copyDescription
    }
}

public func CFHostCreateWithName(_ allocator: CFAllocator?, _ hostname: CFString) -> Unmanaged<CFHost> {
    .passRetained(CFHost(name: hostname, address: nil))
}
public func CFHostCreateWithAddress(_ allocator: CFAllocator?, _ addr: CFData) -> Unmanaged<CFHost> {
    .passRetained(CFHost(name: nil, address: addr))
}
public func CFHostCreateCopy(_ alloc: CFAllocator?, _ host: CFHost) -> Unmanaged<CFHost> {
    .passRetained(CFHost(name: host.name, address: host.address))
}

/// With a client the failure is told to it a moment later, without one the function itself says it.
@discardableResult
public func CFHostStartInfoResolution(_ theHost: CFHost, _ info: CFHostInfoType, _ error: UnsafeMutablePointer<_CFNetworkStreamError>?) -> Bool {
    let failure = _CFNetworkStreamError(domain: CFIndex(kCFStreamErrorDomainNetDB), error: 8)
    guard theHost.client != nil else {
        error?.pointee = failure
        return false
    }
    theHost.search += 1
    nonisolated(unsafe) let host = theHost
    let search = theHost.search
    DispatchQueue.main.async {
        guard host.search == search, let client = host.client else { return }
        withUnsafePointer(to: failure) { client(host, info, $0, host.context.info) }
    }
    return true
}
public func CFHostCancelInfoResolution(_ theHost: CFHost, _ info: CFHostInfoType) { theHost.search += 1 }

/// What the host was made with is known, the rest never.
public func CFHostGetAddressing(_ theHost: CFHost, _ hasBeenResolved: UnsafeMutablePointer<Bool>?) -> _CFNetworkReturn<CFArray>? {
    hasBeenResolved?.pointee = theHost.address != nil
    return theHost.address.map { _CFNetworkReturn(value: [$0]) }
}
public func CFHostGetNames(_ theHost: CFHost, _ hasBeenResolved: UnsafeMutablePointer<Bool>?) -> _CFNetworkReturn<CFArray>? {
    hasBeenResolved?.pointee = theHost.name != nil
    return theHost.name.map { _CFNetworkReturn(value: [$0]) }
}
public func CFHostGetReachability(_ theHost: CFHost, _ hasBeenResolved: UnsafeMutablePointer<Bool>?) -> _CFNetworkReturn<CFData>? {
    hasBeenResolved?.pointee = false
    return nil
}

@discardableResult
public func CFHostSetClient(_ theHost: CFHost, _ clientCB: CFHostClientCallBack?, _ clientContext: UnsafeMutablePointer<CFHostClientContext>?) -> Bool {
    if theHost.client != nil { theHost.context.release?(theHost.context.info) }
    theHost.client = clientCB
    theHost.context = clientCB == nil ? CFHostClientContext() : clientContext?.pointee ?? CFHostClientContext()
    if let kept = theHost.context.retain?(theHost.context.info) { theHost.context.info = UnsafeMutableRawPointer(mutating: kept) }
    return true
}
public func CFHostScheduleWithRunLoop(_ theHost: CFHost, _ runLoop: CFRunLoop, _ runLoopMode: CFString) {}
public func CFHostUnscheduleFromRunLoop(_ theHost: CFHost, _ runLoop: CFRunLoop, _ runLoopMode: CFString) {}

// MARK: - Passwords

public let kCFHTTPAuthenticationSchemeBasic: CFString = "Basic"
public let kCFHTTPAuthenticationSchemeDigest: CFString = "Digest"
public let kCFHTTPAuthenticationSchemeNTLM: CFString = "NTLM"
public let kCFHTTPAuthenticationSchemeKerberos: CFString = "Kerberos"
public let kCFHTTPAuthenticationSchemeNegotiate: CFString = "Negotiate"
public let kCFHTTPAuthenticationUsername: CFString = "kCFHTTPAuthenticationUsername"
public let kCFHTTPAuthenticationPassword: CFString = "kCFHTTPAuthenticationPassword"
public let kCFHTTPAuthenticationAccountDomain: CFString = "kCFHTTPAuthenticationAccountDomain"

/// Adds the header for a name and password. Only the basic scheme needs nothing from the server to make it.
@discardableResult
public func CFHTTPMessageAddAuthentication(
    _ request: CFHTTPMessage, _ authenticationFailureResponse: CFHTTPMessage?, _ username: CFString, _ password: CFString,
    _ authenticationScheme: CFString?, _ forProxy: Bool
) -> Bool {
    guard CFHTTPMessageIsRequest(request), authenticationScheme == nil || authenticationScheme == kCFHTTPAuthenticationSchemeBasic else { return false }
    let value = "Basic " + Data((username + ":" + password).utf8).base64EncodedString()
    CFHTTPMessageSetHeaderFieldValue(request, forProxy ? "Proxy-Authorization" : "Authorization", value)
    return true
}

// MARK: - Streams

public let kCFStreamErrorDomainHTTP: Int32 = 4
public let kCFStreamErrorDomainFTP: Int32 = 6
public let kCFStreamErrorDomainNetServices: Int32 = 10
public let kCFStreamErrorDomainMach: Int32 = 11
public let kCFStreamErrorDomainNetDB: Int32 = 12
public let kCFStreamErrorDomainSystemConfiguration: Int32 = 13

public enum CFStreamErrorHTTP: Int32, Sendable { case parseFailure = -1, redirectionLoop = -2, badURL = -3 }

public let kCFStreamNetworkServiceTypeBackground: CFString = "kCFStreamNetworkServiceTypeBackground"
public let kCFStreamNetworkServiceTypeCallSignaling: CFString = "kCFStreamNetworkServiceTypeCallSignaling"
public let kCFStreamNetworkServiceTypeResponsiveData: CFString = "kCFStreamNetworkServiceTypeResponsiveData"
public let kCFStreamNetworkServiceTypeVideo: CFString = "kCFStreamNetworkServiceTypeVideo"
public let kCFStreamNetworkServiceTypeVoIP: CFString = "kCFStreamNetworkServiceTypeVoIP"
public let kCFStreamNetworkServiceTypeVoice: CFString = "kCFStreamNetworkServiceTypeVoice"

public let kCFStreamPropertyConnectionIsCellular = Stream.PropertyKey("kCFStreamPropertyConnectionIsCellular")
public let kCFStreamPropertyNoCellular = Stream.PropertyKey("kCFStreamPropertyNoCellular")
public let kCFStreamPropertyProxyLocalBypass = Stream.PropertyKey("kCFStreamPropertyProxyLocalBypass")
public let kCFStreamPropertySocketRemoteHost = Stream.PropertyKey("kCFStreamPropertySocketRemoteHost")
public let kCFStreamPropertySocketExtendedBackgroundIdleMode = Stream.PropertyKey("kCFStreamPropertySocketExtendedBackgroundIdleMode")
public let kCFStreamPropertyHTTPAttemptPersistentConnection = Stream.PropertyKey("kCFStreamPropertyHTTPAttemptPersistentConnection")
public let kCFStreamPropertyHTTPFinalRequest = Stream.PropertyKey("kCFStreamPropertyHTTPFinalRequest")
public let kCFStreamPropertyHTTPFinalURL = Stream.PropertyKey("kCFStreamPropertyHTTPFinalURL")
public let kCFStreamPropertyHTTPProxy = Stream.PropertyKey("kCFStreamPropertyHTTPProxy")
public let kCFStreamPropertyHTTPProxyHost = Stream.PropertyKey("HTTPProxy")
public let kCFStreamPropertyHTTPProxyPort = Stream.PropertyKey("HTTPPort")
public let kCFStreamPropertyHTTPSProxyHost = Stream.PropertyKey("HTTPSProxy")
public let kCFStreamPropertyHTTPSProxyPort = Stream.PropertyKey("HTTPSPort")
public let kCFStreamPropertyHTTPRequestBytesWrittenCount = Stream.PropertyKey("kCFStreamPropertyHTTPRequestBytesWrittenCount")
public let kCFStreamPropertyHTTPResponseHeader = Stream.PropertyKey("kCFStreamPropertyHTTPResponseHeader")
public let kCFStreamPropertyHTTPShouldAutoredirect = Stream.PropertyKey("kCFStreamPropertyHTTPShouldAutoredirect")

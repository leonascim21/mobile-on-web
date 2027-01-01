// The browser's version of the pod Reachability, which is in Objective-C. A browser says whether it is online,
// not how, so online is always Wi-Fi.
import Foundation
import SystemConfiguration

extension Notification.Name {
    public static let reachabilityChanged = Notification.Name("kReachabilityChangedNotification")
}

public enum NetworkStatus: Int, Sendable { case NotReachable = 0, ReachableViaWWAN, ReachableViaWiFi }

public typealias NetworkReachable = (Reachability?) -> Void
public typealias NetworkUnreachable = (Reachability?) -> Void

open class Reachability: NSObject, @unchecked Sendable {
    open var reachableBlock: NetworkReachable!
    open var unreachableBlock: NetworkUnreachable!
    open var reachableOnWWAN = true
    private let target: SCNetworkReachability

    public init!(reachabilityRef ref: SCNetworkReachability!) {
        guard let ref else { return nil }
        target = ref
    }

    public convenience init!(hostname: String!) { self.init(reachabilityRef: hostname.flatMap { SCNetworkReachabilityCreateWithName(nil, $0) }) }
    public convenience init!(hostName hostname: String!) { self.init(hostname: hostname) }
    /// Whichever address it is, only the page's own connection counts.
    public convenience init!(address hostAddress: UnsafeMutableRawPointer!) { self.init(hostname: "localhost") }
    open class func forInternetConnection() -> Reachability! { Reachability(hostname: "localhost") }
    open class func forLocalWiFi() -> Reachability! { Reachability(hostname: "localhost") }

    deinit { stopNotifier() }

    @discardableResult open func startNotifier() -> Bool {
        // The target keeps the callback, so that may not keep this.
        guard SCNetworkReachabilitySetCallback(target, { [weak self] _, _, _ in self?.tell() }, nil) else { return false }
        return SCNetworkReachabilitySetDispatchQueue(target, .main)
    }

    open func stopNotifier() {
        _ = SCNetworkReachabilitySetCallback(target, nil, nil)
        _ = SCNetworkReachabilitySetDispatchQueue(target, nil)
    }

    private func tell() {
        if isReachable() { reachableBlock?(self) } else { unreachableBlock?(self) }
        NotificationCenter.default.post(name: .reachabilityChanged, object: self)
    }

    open func isReachable() -> Bool { reachabilityFlags().contains(.reachable) }
    open func isReachableViaWWAN() -> Bool { false }
    open func isReachableViaWiFi() -> Bool { isReachable() }
    open func isConnectionRequired() -> Bool { false }
    open func connectionRequired() -> Bool { false }
    open func isConnectionOnDemand() -> Bool { false }
    open func isInterventionRequired() -> Bool { false }
    open func currentReachabilityStatus() -> NetworkStatus { isReachable() ? .ReachableViaWiFi : .NotReachable }
    open func reachabilityFlags() -> SCNetworkReachabilityFlags {
        var flags = SCNetworkReachabilityFlags()
        return SCNetworkReachabilityGetFlags(target, &flags) ? flags : []
    }
    open func currentReachabilityString() -> String! { isReachable() ? "WiFi" : "No Connection" }
    open func currentReachabilityFlags() -> String! { isReachable() ? "-R -------" : "-- -------" }
}

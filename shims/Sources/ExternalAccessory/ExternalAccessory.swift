// A browser stand-in for Apple's ExternalAccessory. A web page can't talk to anything that is plugged in or paired,
// so no accessory is ever connected or found.
import CoreData
@_exported import Foundation
@_exported import UIKit

public let EAConnectionIDNone = 0
public let EAAccessoryKey = "EAAccessoryKey"
public let EAAccessorySelectedKey = "EAAccessorySelectedKey"

extension NSNotification.Name {
    public static let EAAccessoryDidConnect = NSNotification.Name("EAAccessoryDidConnectNotification")
    public static let EAAccessoryDidDisconnect = NSNotification.Name("EAAccessoryDidDisconnectNotification")
}

@preconcurrency
public protocol EAAccessoryDelegate: AnyObject {
    func accessoryDidDisconnect(_ accessory: EAAccessory)
}
extension EAAccessoryDelegate {
    public func accessoryDidDisconnect(_ accessory: EAAccessory) {}
}

open class EAAccessory: NSObject, @unchecked Sendable {
    override init() { super.init() }
    open var isConnected: Bool { false }
    open var connectionID: Int { EAConnectionIDNone }
    open var manufacturer: String { "" }
    open var name: String { "" }
    open var modelNumber: String { "" }
    open var serialNumber: String { "" }
    open var firmwareRevision: String { "" }
    open var hardwareRevision: String { "" }
    open var protocolStrings: [String] { [] }
    open weak var delegate: (any EAAccessoryDelegate)?
}

public typealias EABluetoothAccessoryPickerCompletion = @Sendable ((any Error)?) -> Void

open class EAAccessoryManager: NSObject, @unchecked Sendable {
    private static let one = EAAccessoryManager()
    override init() { super.init() }
    open class func shared() -> EAAccessoryManager { one }
    open var connectedAccessories: [EAAccessory] { [] }
    open func registerForLocalNotifications() {}
    open func unregisterForLocalNotifications() {}
    @preconcurrency open func showBluetoothAccessoryPicker(withNameFilter predicate: NSPredicate?, completion: EABluetoothAccessoryPickerCompletion? = nil) {
        DispatchQueue.main.async { completion?(EABluetoothAccessoryPickerError(.resultNotFound)) }
    }
    open func showBluetoothAccessoryPicker(withNameFilter predicate: NSPredicate?) async throws { throw EABluetoothAccessoryPickerError(.resultNotFound) }
}

open class EASession: NSObject {
    /// Only an accessory that is connected can have a session.
    public init?(accessory: EAAccessory, forProtocol protocolString: String) { return nil }
    open var accessory: EAAccessory? { nil }
    open var protocolString: String? { nil }
    open var inputStream: InputStream? { nil }
    open var outputStream: OutputStream? { nil }
}

// MARK: - Accessories that aren't set up yet

public struct EAWiFiUnconfiguredAccessoryProperties: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let propertySupportsAirPlay = EAWiFiUnconfiguredAccessoryProperties(rawValue: 1)
    public static let propertySupportsAirPrint = EAWiFiUnconfiguredAccessoryProperties(rawValue: 2)
    public static let propertySupportsHomeKit = EAWiFiUnconfiguredAccessoryProperties(rawValue: 4)
}

open class EAWiFiUnconfiguredAccessory: NSObject, @unchecked Sendable {
    override init() { super.init() }
    open var name: String { "" }
    open var manufacturer: String { "" }
    open var model: String { "" }
    open var ssid: String { "" }
    open var macAddress: String { "" }
    open var properties: EAWiFiUnconfiguredAccessoryProperties { [] }
}

public enum EAWiFiUnconfiguredAccessoryBrowserState: Int, Sendable { case wiFiUnavailable = 0, stopped, searching, configuring }
public enum EAWiFiUnconfiguredAccessoryConfigurationStatus: Int, Sendable { case success = 0, userCancelledConfiguration, failed }

@preconcurrency
public protocol EAWiFiUnconfiguredAccessoryBrowserDelegate: AnyObject {
    func accessoryBrowser(_ browser: EAWiFiUnconfiguredAccessoryBrowser, didUpdate state: EAWiFiUnconfiguredAccessoryBrowserState)
    func accessoryBrowser(_ browser: EAWiFiUnconfiguredAccessoryBrowser, didFindUnconfiguredAccessories accessories: Set<EAWiFiUnconfiguredAccessory>)
    func accessoryBrowser(_ browser: EAWiFiUnconfiguredAccessoryBrowser, didRemoveUnconfiguredAccessories accessories: Set<EAWiFiUnconfiguredAccessory>)
    func accessoryBrowser(
        _ browser: EAWiFiUnconfiguredAccessoryBrowser, didFinishConfiguringAccessory accessory: EAWiFiUnconfiguredAccessory,
        with status: EAWiFiUnconfiguredAccessoryConfigurationStatus
    )
}

/// It says that it searches, and goes on without finding anything.
open class EAWiFiUnconfiguredAccessoryBrowser: NSObject, @unchecked Sendable {
    open weak var delegate: (any EAWiFiUnconfiguredAccessoryBrowserDelegate)?
    open var unconfiguredAccessories: Set<EAWiFiUnconfiguredAccessory> { [] }
    private let queue: DispatchQueue

    public init(delegate: (any EAWiFiUnconfiguredAccessoryBrowserDelegate)?, queue: DispatchQueue?) {
        self.delegate = delegate
        self.queue = queue ?? .main
        super.init()
    }
    private func tell(_ state: EAWiFiUnconfiguredAccessoryBrowserState) {
        queue.async { [weak self] in
            guard let self else { return }
            delegate?.accessoryBrowser(self, didUpdate: state)
        }
    }
    open func startSearchingForUnconfiguredAccessories(matching predicate: NSPredicate?) { tell(.searching) }
    open func stopSearchingForUnconfiguredAccessories() { tell(.stopped) }
    open func configureAccessory(_ accessory: EAWiFiUnconfiguredAccessory, withConfigurationUIOn viewController: UIViewController) {
        queue.async { [weak self] in
            guard let self else { return }
            delegate?.accessoryBrowser(self, didFinishConfiguringAccessory: accessory, with: .failed)
        }
    }
}

// MARK: - Errors

public let EABluetoothAccessoryPickerErrorDomain = EABluetoothAccessoryPickerError.errorDomain

public struct EABluetoothAccessoryPickerError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case alreadyConnected = 0, resultNotFound = 1, resultCancelled = 2, resultFailed = 3

        /// Lets `catch EABluetoothAccessoryPickerError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? EABluetoothAccessoryPickerError)?.code == code }
    }
    public static var errorDomain: String { "EABluetoothAccessoryPickerErrorDomain" }
    public let code: Code
    private let info: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        info = userInfo
    }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { info }
    public static func == (a: EABluetoothAccessoryPickerError, b: EABluetoothAccessoryPickerError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }

    public static var alreadyConnected: Code { .alreadyConnected }
    public static var resultNotFound: Code { .resultNotFound }
    public static var resultCancelled: Code { .resultCancelled }
    public static var resultFailed: Code { .resultFailed }
}

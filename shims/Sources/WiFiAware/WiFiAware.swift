// A browser stand-in for Apple's WiFiAware. A web page can't find devices nearby over Wi-Fi, so it is not
// among the supported features, as on an older iPhone, and no device is paired. The services an app names
// in its Info.plist are there, for the code that counts on them.
@_exported import Foundation
import Network

public struct WACapabilities: Sendable {
    public enum Feature: String, CaseIterable, Codable, Sendable { case wifiAware }
    public static var supportedFeatures: Set<Feature> { [] }
    public static var maximumConnectableDevices: Int { 0 }
    public static var maximumPublishableServices: Int { 0 }
    public static var maximumSubscribableServices: Int { 0 }
}

// MARK: - Services

public protocol WAService: Codable, CustomStringConvertible, Hashable, Identifiable, Sendable {
    static var allServices: [String: Self] { get }
    var name: String { get }
}

/// The names of the Info.plist's services that can be used that way.
private func services(_ use: String) -> [String] {
    let all = Bundle.main.infoDictionary?["WiFiAwareServices"] as? [String: Any] ?? [:]
    return all.filter { ($0.value as? [String: Any])?[use] != nil }.map(\.key)
}

public struct WAPublishableService: WAService {
    public static var allServices: [String: WAPublishableService] {
        Dictionary(uniqueKeysWithValues: services("Publishable").map { ($0, WAPublishableService(name: $0)) })
    }
    public let name: String
    public var id: String { name }
    public var description: String { name }
}

public struct WASubscribableService: WAService {
    public static var allServices: [String: WASubscribableService] {
        Dictionary(uniqueKeysWithValues: services("Subscribable").map { ($0, WASubscribableService(name: $0)) })
    }
    public let name: String
    public var id: String { name }
    public var description: String { name }
}

// MARK: - Devices

public struct WAPairedDevice: Codable, CustomStringConvertible, Hashable, Identifiable, Sendable {
    public typealias Devices = [ID: WAPairedDevice]
    public struct PairingInfo: Codable, CustomStringConvertible, Hashable, Sendable {
        public let pairingName: String
        public let vendorName: String
        public let modelName: String
        public var description: String { "\(pairingName) (\(vendorName) \(modelName))" }
    }
    public let id: UInt64
    public let name: String?
    public let pairingInfo: PairingInfo?
    public var description: String { name ?? pairingInfo?.pairingName ?? "\(id)" }

    public static var allDevices: DevicesSequence { DevicesSequence() }
    public static func allDevices(matching: Predicate<WAPairedDevice>) -> DevicesSequence { DevicesSequence() }

    /// The paired devices, again each time one is added or removed. There are none, and none is added.
    public struct DevicesSequence: AsyncSequence {
        public typealias Element = Devices
        public final class AsyncIterator: AsyncIteratorProtocol {
            private var isFirst = true
            public func next() async throws -> Devices? {
                if isFirst {
                    isFirst = false
                    return [:]
                }
                while !Task.isCancelled { try? await Task.sleep(for: .seconds(3600)) }
                return nil
            }
        }
        public func makeAsyncIterator() -> AsyncIterator { AsyncIterator() }
        public func current() async throws -> Devices? { [:] }
    }
}

public struct WAEndpoint: CustomStringConvertible, Hashable, Sendable {
    public let device: WAPairedDevice
    public var publishedService: WAPublishableService? { nil }
    public var subscribedService: WASubscribableService? { nil }
    public var description: String { device.description }
}

// MARK: - Offering and looking for a service

public struct WAPublisherListener: Sendable {
    public struct Devices: Sendable {
        public static let allPairedDevices = Devices()
        public static let userSpecifiedDevices = Devices()
        public static func selected(_ pairedDevices: WAPairedDevice.Devices) -> Devices { Devices() }
        public static func selected(_ pairedDevices: some Sequence<WAPairedDevice>) -> Devices { Devices() }
        public static func matching(_ pairedDevicesFilter: Predicate<WAPairedDevice>) -> Devices { Devices() }
    }
    public struct DatapathParameters: Sendable {
        public static let defaults = DatapathParameters()
        public static let realtime = DatapathParameters()
    }
    public struct Action: Sendable {
        let service: WAPublishableService?
        public static func connecting(to myPublishingService: WAPublishableService, from pairedDevices: Devices, datapath wifiAware: DatapathParameters? = nil) -> Action {
            Action(service: myPublishingService)
        }
        public static func addingConnections(from pairedDevices: Devices) -> Action { Action(service: nil) }
    }
    let action: Action
    public static func wifiAware(_ action: Action) -> WAPublisherListener { WAPublisherListener(action: action) }
}

public struct WASubscriberBrowser: Sendable {
    public typealias Endpoint = WAEndpoint
    public struct Devices: Sendable {
        public static let allPairedDevices = Devices()
        public static let userSpecifiedDevices = Devices()
        public static func selected(_ pairedDevices: WAPairedDevice.Devices) -> Devices { Devices() }
        public static func selected(_ pairedDevices: some Sequence<WAPairedDevice>) -> Devices { Devices() }
        public static func matching(_ pairedDevicesFilter: Predicate<WAPairedDevice>) -> Devices { Devices() }
    }
    public struct Action: Sendable {
        let service: WASubscribableService
        public static func connecting(to pairedDevices: Devices, from mySubscribingService: WASubscribableService) -> Action { Action(service: mySubscribingService) }
    }
    let action: Action
    public static func wifiAware(_ action: Action) -> WASubscriberBrowser { WASubscriberBrowser(action: action) }
}

public enum WAPerformanceMode: String, CaseIterable, Codable, Sendable { case bulk, realtime }

public struct WAParameters: Sendable {
    public static let defaults = WAParameters()
    public static let realtime = WAParameters(performanceMode: .realtime)
    public var performanceMode: WAPerformanceMode
    public init(performanceMode: WAPerformanceMode = .bulk) { self.performanceMode = performanceMode }
}

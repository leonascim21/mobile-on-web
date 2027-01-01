import Foundation

// There are no accessories in this home. These are here for the code that would show them.

@preconcurrency
public protocol HMAccessoryDelegate: NSObjectProtocol {
    func accessoryDidUpdateName(_ accessory: HMAccessory)
    func accessoryDidUpdateReachability(_ accessory: HMAccessory)
    func accessoryDidUpdateServices(_ accessory: HMAccessory)
    func accessory(_ accessory: HMAccessory, didUpdateNameFor service: HMService)
    func accessory(_ accessory: HMAccessory, didUpdateAssociatedServiceTypeFor service: HMService)
    func accessory(_ accessory: HMAccessory, service: HMService, didUpdateValueFor characteristic: HMCharacteristic)
    func accessory(_ accessory: HMAccessory, didAdd profile: HMAccessoryProfile)
    func accessory(_ accessory: HMAccessory, didRemove profile: HMAccessoryProfile)
    func accessory(_ accessory: HMAccessory, didUpdateFirmwareVersion firmwareVersion: String)
}

extension HMAccessoryDelegate {
    public func accessoryDidUpdateName(_ accessory: HMAccessory) {}
    public func accessoryDidUpdateReachability(_ accessory: HMAccessory) {}
    public func accessoryDidUpdateServices(_ accessory: HMAccessory) {}
    public func accessory(_ accessory: HMAccessory, didUpdateNameFor service: HMService) {}
    public func accessory(_ accessory: HMAccessory, didUpdateAssociatedServiceTypeFor service: HMService) {}
    public func accessory(_ accessory: HMAccessory, service: HMService, didUpdateValueFor characteristic: HMCharacteristic) {}
    public func accessory(_ accessory: HMAccessory, didAdd profile: HMAccessoryProfile) {}
    public func accessory(_ accessory: HMAccessory, didRemove profile: HMAccessoryProfile) {}
    public func accessory(_ accessory: HMAccessory, didUpdateFirmwareVersion firmwareVersion: String) {}
}

open class HMAccessory: NSObject, @unchecked Sendable {
    open weak var delegate: (any HMAccessoryDelegate)?
    open var name: String { "" }
    public let uniqueIdentifier = UUID()
    open var category: HMAccessoryCategory { HMAccessoryCategory() }
    open var home: HMHome? { nil }
    open var room: HMRoom? { nil }
    open var services: [HMService] { [] }
    open var profiles: [HMAccessoryProfile] { [] }
    open var cameraProfiles: [HMCameraProfile]? { nil }
    open var isReachable: Bool { false }
    open var isBlocked: Bool { false }
    open var isBridged: Bool { false }
    open var isVendorAccessory: Bool { false }
    open var supportsIdentify: Bool { false }
    open var bridgedAccessories: [HMAccessory] { [] }
    open var uniqueIdentifiersForBridgedAccessories: [UUID]? { nil }
    open var manufacturer: String? { nil }
    open var model: String? { nil }
    open var firmwareVersion: String? { nil }
    open var matterNodeID: UInt64? { nil }
    open var hapInstanceID: UInt64? { nil }
    public override init() { super.init() }
    @preconcurrency open func updateName(_ name: String, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.accessoryNotReachable)
        }
    }
    open func updateName(_ name: String) async throws { try await finish { updateName(name, completionHandler: $0) } }
    @preconcurrency open func identify(completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) { answer(completion) { throw HMError(.accessoryNotReachable) } }
    open func identify() async throws { try await finish { identify(completionHandler: $0) } }
}

open class HMAccessoryCategory: NSObject, @unchecked Sendable {
    open var categoryType: String { HMAccessoryCategoryTypeOther }
    open var localizedDescription: String { "Other" }
    override init() { super.init() }
}

open class HMService: NSObject, @unchecked Sendable {
    open var name: String { "" }
    public let uniqueIdentifier = UUID()
    open var serviceType: String { HMServiceTypeAccessoryInformation }
    open var associatedServiceType: String? { nil }
    open var localizedDescription: String { "" }
    open var accessory: HMAccessory? { nil }
    open var characteristics: [HMCharacteristic] { [] }
    open var linkedServices: [HMService]? { nil }
    open var isPrimaryService: Bool { false }
    open var isUserInteractive: Bool { false }
    open var matterEndpointID: UInt16? { nil }
    public override init() { super.init() }
    @preconcurrency open func updateName(_ name: String, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.accessoryNotReachable)
        }
    }
    open func updateName(_ name: String) async throws { try await finish { updateName(name, completionHandler: $0) } }
    @preconcurrency open func updateAssociatedServiceType(_ serviceType: String?, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.accessoryNotReachable)
        }
    }
    open func updateAssociatedServiceType(_ serviceType: String?) async throws { try await finish { updateAssociatedServiceType(serviceType, completionHandler: $0) } }
}

open class HMCharacteristic: NSObject, @unchecked Sendable {
    public let uniqueIdentifier = UUID()
    open var characteristicType: String { HMCharacteristicTypeName }
    open var localizedDescription: String { "" }
    open var properties: [String] { [] }
    open var metadata: HMCharacteristicMetadata? { nil }
    open var value: Any? { nil }
    open var service: HMService? { nil }
    open var isNotificationEnabled: Bool { false }
    public override init() { super.init() }
    @preconcurrency open func readValue(completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) { answer(completion) { throw HMError(.accessoryNotReachable) } }
    open func readValue() async throws { try await finish { readValue(completionHandler: $0) } }
    @preconcurrency open func writeValue(_ value: Any?, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.accessoryNotReachable)
        }
    }
    open func writeValue(_ value: Any?) async throws { try await finish { writeValue(value, completionHandler: $0) } }
    @preconcurrency open func enableNotification(_ enable: Bool, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.accessoryNotReachable)
        }
    }
    open func enableNotification(_ enable: Bool) async throws { try await finish { enableNotification(enable, completionHandler: $0) } }
    @preconcurrency open func updateAuthorizationData(_ data: Data?, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) {
            throw HMError(.accessoryNotReachable)
        }
    }
    open func updateAuthorizationData(_ data: Data?) async throws { try await finish { updateAuthorizationData(data, completionHandler: $0) } }
}

open class HMCharacteristicMetadata: NSObject, @unchecked Sendable {
    open var format: String? { nil }
    open var units: String? { nil }
    open var manufacturerDescription: String? { nil }
    open var minimumValue: NSNumber? { nil }
    open var maximumValue: NSNumber? { nil }
    open var stepValue: NSNumber? { nil }
    open var maxLength: NSNumber? { nil }
    open var validValues: [NSNumber]? { nil }
    public override init() { super.init() }
}

open class HMAccessoryProfile: NSObject, @unchecked Sendable {
    public let uniqueIdentifier = UUID()
    open var accessory: HMAccessory? { nil }
    open var services: [HMService] { [] }
    override init() { super.init() }
}

@preconcurrency
public protocol HMNetworkConfigurationProfileDelegate: NSObjectProtocol {
    func profileDidUpdateNetworkAccessMode(_ profile: HMNetworkConfigurationProfile)
}

extension HMNetworkConfigurationProfileDelegate {
    public func profileDidUpdateNetworkAccessMode(_ profile: HMNetworkConfigurationProfile) {}
}

open class HMNetworkConfigurationProfile: HMAccessoryProfile, @unchecked Sendable {
    open weak var delegate: (any HMNetworkConfigurationProfileDelegate)?
    open var isNetworkAccessRestricted: Bool { false }
}

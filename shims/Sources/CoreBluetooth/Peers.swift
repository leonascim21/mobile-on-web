import Foundation

// MARK: - Identifiers

/// A Bluetooth identifier of 16, 32 or 128 bits. A short one is equal to the long one it stands for.
open class CBUUID: NSObject, NSCopying {
    open var data: Data { Data(bytes) }
    private let bytes: [UInt8]

    /// A text that is no identifier stops an app on an iPhone. Here it gives an empty one, which fits nothing.
    public init(string theString: String) {
        let digits = Array(theString.filter { $0 != "-" }.utf8)
        let isRight = theString.count == 36 ? UUID(uuidString: theString) != nil : digits.count == theString.count && (digits.count == 4 || digits.count == 8)
        let values = digits.compactMap { Character(UnicodeScalar($0)).hexDigitValue }
        bytes = isRight && values.count == digits.count ? stride(from: 0, to: values.count, by: 2).map { UInt8(values[$0] * 16 + values[$0 + 1]) } : []
    }
    public init(data theData: Data) { bytes = [UInt8](theData) }
    public init(nsuuid theUUID: UUID) { bytes = withUnsafeBytes(of: theUUID.uuid) { Array($0) } }

    open var uuidString: String {
        let text = bytes.map { ($0 < 16 ? "0" : "") + String($0, radix: 16, uppercase: true) }.joined()
        guard bytes.count == 16 else { return text }
        var parts: [Substring] = [], rest = text[...]
        for length in [8, 4, 4, 4, 12] {
            parts.append(rest.prefix(length))
            rest = rest.dropFirst(length)
        }
        return parts.joined(separator: "-")
    }

    /// All 128 bits. The last twelve bytes are the same for every short identifier.
    private var whole: [UInt8] {
        guard bytes.count == 2 || bytes.count == 4 else { return bytes }
        return Array(repeating: 0, count: 4 - bytes.count) + bytes + [0, 0, 0x10, 0, 0x80, 0, 0, 0x80, 0x5F, 0x9B, 0x34, 0xFB]
    }
    open override func isEqual(_ object: Any?) -> Bool { (object as? CBUUID)?.whole == whole }
    open override var hash: Int { whole.hashValue }
    open override var description: String { uuidString }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

public let CBUUIDCharacteristicExtendedPropertiesString = "2900"
public let CBUUIDCharacteristicUserDescriptionString = "2901"
public let CBUUIDClientCharacteristicConfigurationString = "2902"
public let CBUUIDServerCharacteristicConfigurationString = "2903"
public let CBUUIDCharacteristicFormatString = "2904"
public let CBUUIDCharacteristicAggregateFormatString = "2905"
public let CBUUIDL2CAPPSMCharacteristicString = "ABDD3056-28FA-441D-A470-55A75A52553A"

// MARK: - Services

/// What a service, a characteristic and a descriptor have in common.
open class CBAttribute: NSObject {
    open var uuid: CBUUID { identifier }
    private let identifier: CBUUID
    init(uuid: CBUUID) { identifier = uuid }
}

open class CBService: CBAttribute {
    public internal(set) weak var peripheral: CBPeripheral?
    public let isPrimary: Bool
    var _includedServices: [CBService]?
    var _characteristics: [CBCharacteristic]?
    open var includedServices: [CBService]? { _includedServices }
    open var characteristics: [CBCharacteristic]? { _characteristics }
    init(uuid: CBUUID, isPrimary: Bool) {
        self.isPrimary = isPrimary
        super.init(uuid: uuid)
    }
}

open class CBMutableService: CBService {
    public init(type UUID: CBUUID, primary isPrimary: Bool) { super.init(uuid: UUID, isPrimary: isPrimary) }
    open override var includedServices: [CBService]? { get { _includedServices } set { _includedServices = newValue } }
    open override var characteristics: [CBCharacteristic]? {
        get { _characteristics }
        set {
            _characteristics = newValue
            newValue?.forEach { $0.service = self }
        }
    }
}

public struct CBCharacteristicProperties: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let broadcast = CBCharacteristicProperties(rawValue: 1)
    public static let read = CBCharacteristicProperties(rawValue: 1 << 1)
    public static let writeWithoutResponse = CBCharacteristicProperties(rawValue: 1 << 2)
    public static let write = CBCharacteristicProperties(rawValue: 1 << 3)
    public static let notify = CBCharacteristicProperties(rawValue: 1 << 4)
    public static let indicate = CBCharacteristicProperties(rawValue: 1 << 5)
    public static let authenticatedSignedWrites = CBCharacteristicProperties(rawValue: 1 << 6)
    public static let extendedProperties = CBCharacteristicProperties(rawValue: 1 << 7)
    public static let notifyEncryptionRequired = CBCharacteristicProperties(rawValue: 1 << 8)
    public static let indicateEncryptionRequired = CBCharacteristicProperties(rawValue: 1 << 9)
}

public struct CBAttributePermissions: OptionSet, Hashable, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let readable = CBAttributePermissions(rawValue: 1)
    public static let writeable = CBAttributePermissions(rawValue: 1 << 1)
    public static let readEncryptionRequired = CBAttributePermissions(rawValue: 1 << 2)
    public static let writeEncryptionRequired = CBAttributePermissions(rawValue: 1 << 3)
}

public enum CBCharacteristicWriteType: Int, Sendable { case withResponse = 0, withoutResponse }

open class CBCharacteristic: CBAttribute {
    public internal(set) weak var service: CBService?
    var _properties: CBCharacteristicProperties
    var _value: Data?
    var _descriptors: [CBDescriptor]?
    open var properties: CBCharacteristicProperties { _properties }
    open var value: Data? { _value }
    open var descriptors: [CBDescriptor]? { _descriptors }
    open var isNotifying: Bool { false }
    init(uuid: CBUUID, properties: CBCharacteristicProperties, value: Data?) {
        _properties = properties
        _value = value
        super.init(uuid: uuid)
    }
}

open class CBMutableCharacteristic: CBCharacteristic {
    open var permissions: CBAttributePermissions
    open var subscribedCentrals: [CBCentral]? { [] }
    public init(type UUID: CBUUID, properties: CBCharacteristicProperties, value: Data?, permissions: CBAttributePermissions) {
        self.permissions = permissions
        super.init(uuid: UUID, properties: properties, value: value)
    }
    open override var properties: CBCharacteristicProperties { get { _properties } set { _properties = newValue } }
    open override var value: Data? { get { _value } set { _value = newValue } }
    open override var descriptors: [CBDescriptor]? {
        get { _descriptors }
        set {
            _descriptors = newValue
            newValue?.forEach { $0.characteristic = self }
        }
    }
}

open class CBDescriptor: CBAttribute {
    public internal(set) weak var characteristic: CBCharacteristic?
    public let value: Any?
    init(uuid: CBUUID, value: Any?) {
        self.value = value
        super.init(uuid: uuid)
    }
}

open class CBMutableDescriptor: CBDescriptor {
    public init(type UUID: CBUUID, value: Any?) { super.init(uuid: UUID, value: value) }
}

// MARK: - Peers

// No device is ever near, so an app never gets one of these.
open class CBPeer: NSObject, NSCopying {
    public let identifier: UUID
    init(identifier: UUID) { self.identifier = identifier }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

open class CBCentral: CBPeer {
    open var maximumUpdateValueLength: Int { 20 }
}

public enum CBPeripheralState: Int, Sendable { case disconnected = 0, connecting, connected, disconnecting }

@preconcurrency
public protocol CBPeripheralDelegate: AnyObject {
    func peripheralDidUpdateName(_ peripheral: CBPeripheral)
    func peripheral(_ peripheral: CBPeripheral, didModifyServices invalidatedServices: [CBService])
    func peripheralDidUpdateRSSI(_ peripheral: CBPeripheral, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didReadRSSI RSSI: NSNumber, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didDiscoverIncludedServicesFor service: CBService, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didDiscoverDescriptorsFor characteristic: CBCharacteristic, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor descriptor: CBDescriptor, error: (any Error)?)
    func peripheral(_ peripheral: CBPeripheral, didWriteValueFor descriptor: CBDescriptor, error: (any Error)?)
    func peripheralIsReady(toSendWriteWithoutResponse peripheral: CBPeripheral)
    func peripheral(_ peripheral: CBPeripheral, didOpen channel: CBL2CAPChannel?, error: (any Error)?)
}

extension CBPeripheralDelegate {
    public func peripheralDidUpdateName(_ peripheral: CBPeripheral) {}
    public func peripheral(_ peripheral: CBPeripheral, didModifyServices invalidatedServices: [CBService]) {}
    public func peripheralDidUpdateRSSI(_ peripheral: CBPeripheral, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didReadRSSI RSSI: NSNumber, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didDiscoverServices error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didDiscoverIncludedServicesFor service: CBService, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didDiscoverCharacteristicsFor service: CBService, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor characteristic: CBCharacteristic, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didWriteValueFor characteristic: CBCharacteristic, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didUpdateNotificationStateFor characteristic: CBCharacteristic, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didDiscoverDescriptorsFor characteristic: CBCharacteristic, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didUpdateValueFor descriptor: CBDescriptor, error: (any Error)?) {}
    public func peripheral(_ peripheral: CBPeripheral, didWriteValueFor descriptor: CBDescriptor, error: (any Error)?) {}
    public func peripheralIsReady(toSendWriteWithoutResponse peripheral: CBPeripheral) {}
    public func peripheral(_ peripheral: CBPeripheral, didOpen channel: CBL2CAPChannel?, error: (any Error)?) {}
}

open class CBPeripheral: CBPeer {
    open weak var delegate: (any CBPeripheralDelegate)?
    open var name: String? { nil }
    open var state: CBPeripheralState { .disconnected }
    open var services: [CBService]? { nil }
    open var canSendWriteWithoutResponse: Bool { false }
    open var ancsAuthorized: Bool { false }
    open func readRSSI() {}
    open func discoverServices(_ serviceUUIDs: [CBUUID]?) {}
    open func discoverIncludedServices(_ includedServiceUUIDs: [CBUUID]?, for service: CBService) {}
    open func discoverCharacteristics(_ characteristicUUIDs: [CBUUID]?, for service: CBService) {}
    open func discoverDescriptors(for characteristic: CBCharacteristic) {}
    open func readValue(for characteristic: CBCharacteristic) {}
    open func readValue(for descriptor: CBDescriptor) {}
    open func writeValue(_ data: Data, for characteristic: CBCharacteristic, type: CBCharacteristicWriteType) {}
    open func writeValue(_ data: Data, for descriptor: CBDescriptor) {}
    open func maximumWriteValueLength(for type: CBCharacteristicWriteType) -> Int { type == .withResponse ? 512 : 20 }
    open func setNotifyValue(_ enabled: Bool, for characteristic: CBCharacteristic) {}
    open func openL2CAPChannel(_ PSM: CBL2CAPPSM) {}
}

public typealias CBL2CAPPSM = UInt16

open class CBL2CAPChannel: NSObject {
    public let peer: CBPeer!, inputStream: InputStream!, outputStream: OutputStream!, psm: CBL2CAPPSM
    init(peer: CBPeer, inputStream: InputStream, outputStream: OutputStream, psm: CBL2CAPPSM) {
        self.peer = peer
        self.inputStream = inputStream
        self.outputStream = outputStream
        self.psm = psm
    }
}

open class CBATTRequest: NSObject {
    public let central: CBCentral, characteristic: CBCharacteristic, offset: Int
    open var value: Data?
    init(central: CBCentral, characteristic: CBCharacteristic, offset: Int) {
        self.central = central
        self.characteristic = characteristic
        self.offset = offset
    }
}

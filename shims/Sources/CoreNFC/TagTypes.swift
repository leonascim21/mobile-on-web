import Foundation

public enum NFCNDEFStatus: UInt, Sendable { case notSupported = 1, readWrite, readOnly }
public enum NFCMiFareFamily: UInt, Sendable { case unknown = 1, ultralight, plus, desfire }

// MARK: - ISO 7816

/// A command for a smart card.
open class NFCISO7816APDU: NSObject, NSCopying {
    public let instructionClass: UInt8
    public let instructionCode: UInt8
    public let p1Parameter: UInt8
    public let p2Parameter: UInt8
    public let data: Data?
    public let expectedResponseLength: Int

    public init(instructionClass: UInt8, instructionCode: UInt8, p1Parameter: UInt8, p2Parameter: UInt8, data: Data, expectedResponseLength: Int) {
        self.instructionClass = instructionClass
        self.instructionCode = instructionCode
        self.p1Parameter = p1Parameter
        self.p2Parameter = p2Parameter
        self.data = data
        self.expectedResponseLength = expectedResponseLength
    }

    /// Reads the bytes of a command, with short or long lengths.
    public init?(data: Data) {
        let bytes = [UInt8](data)
        guard bytes.count >= 4 else { return nil }
        let rest = bytes[4...]
        func number(_ part: ArraySlice<UInt8>, zero: Int) -> Int {
            let value = part.reduce(0) { $0 << 8 | Int($1) }
            return value == 0 ? zero : value
        }
        var body: ArraySlice<UInt8>?, expected = -1
        if rest.count == 1 {
            expected = number(rest, zero: 256)
        } else if rest.count == 3, rest.first == 0 {
            expected = number(rest.dropFirst(), zero: 65536)
        } else if let first = rest.first {
            let isLong = first == 0 && rest.count > 3
            let length = isLong ? number(rest.dropFirst().prefix(2), zero: 0) : Int(first), after = rest.dropFirst(isLong ? 3 : 1)
            let tail = after.dropFirst(length)
            guard length > 0, after.count >= length, tail.isEmpty || tail.count == (isLong ? 2 : 1) else { return nil }
            body = after.prefix(length)
            if !tail.isEmpty { expected = number(tail, zero: isLong ? 65536 : 256) }
        }
        (instructionClass, instructionCode, p1Parameter, p2Parameter) = (bytes[0], bytes[1], bytes[2], bytes[3])
        self.data = body.map { Data($0) }
        expectedResponseLength = expected
    }
    open func copy(with zone: NSZone? = nil) -> Any { self }
}

public struct NFCISO7816ResponseAPDU: Sendable {
    public var payload: Data?
    public var statusWord1: UInt8
    public var statusWord2: UInt8
    public init(payload: Data?, statusWord1: UInt8, statusWord2: UInt8) {
        self.payload = payload
        self.statusWord1 = statusWord1
        self.statusWord2 = statusWord2
    }
}

// MARK: - FeliCa

public enum NFCFeliCaEncryptionId: Int, Sendable { case AES = 0x4F, AES_DES = 0x41 }
public enum NFCFeliCaPollingRequestCode: Int, Sendable { case noRequest = 0, systemCode, communicationPerformance }
public enum NFCFeliCaPollingTimeSlot: Int, Sendable { case max1 = 0, max2 = 1, max4 = 3, max8 = 7, max16 = 15 }

public typealias PollingRequestCode = NFCFeliCaPollingRequestCode
public typealias PollingTimeSlot = NFCFeliCaPollingTimeSlot
public typealias EncryptionId = NFCFeliCaEncryptionId

public struct NFCFeliCaStatusFlag: Sendable {
    public var statusFlag1: Int
    public var statusFlag2: Int
}
public struct NFCFeliCaPollingResponse: Sendable {
    public var manufactureParameter: Data
    public var requestData: Data?
}
public struct NFCFeliCaRequestSpecificationVersionResponse: Sendable {
    public var statusFlag1: Int
    public var statusFlag2: Int
    public var basicVersion: Data?
    public var optionVersion: Data?
}
/// Apple spells it this way.
public struct NFCFeliCaRequsetServiceV2Response: Sendable {
    public var statusFlag1: Int
    public var statusFlag2: Int
    public var encryptionIdentifier: NFCFeliCaEncryptionId
    public var nodeKeyVersionListAES: [Data]?
    public var nodeKeyVersionListDES: [Data]?
}

// MARK: - ISO 15693

public struct NFCISO15693RequestFlag: OptionSet, Sendable {
    public let rawValue: UInt8
    public init(rawValue: UInt8) { self.rawValue = rawValue }
    public static let dualSubCarriers = Self(rawValue: 1 << 0)
    public static let highDataRate = Self(rawValue: 1 << 1)
    public static let protocolExtension = Self(rawValue: 1 << 3)
    public static let select = Self(rawValue: 1 << 4)
    public static let address = Self(rawValue: 1 << 5)
    public static let option = Self(rawValue: 1 << 6)
    public static let commandSpecificBit8 = Self(rawValue: 1 << 7)
}
public typealias RequestFlag = NFCISO15693RequestFlag

public struct NFCISO15693ResponseFlag: OptionSet, Sendable {
    public let rawValue: UInt8
    public init(rawValue: UInt8) { self.rawValue = rawValue }
    public static let error = Self(rawValue: 1 << 0)
    public static let responseBufferValid = Self(rawValue: 1 << 1)
    public static let finalResponse = Self(rawValue: 1 << 2)
    public static let protocolExtension = Self(rawValue: 1 << 3)
    public static let blockSecurityStatusBit5 = Self(rawValue: 1 << 4)
    public static let blockSecurityStatusBit6 = Self(rawValue: 1 << 5)
    public static let waitTimeExtension = Self(rawValue: 1 << 6)
}

public struct NFCISO15693MultipleBlockSecurityStatus: Sendable { public var blockSecurityStatus: [Int] }
public struct NFCISO15693SystemInfo: Sendable {
    public var uniqueIdentifier: Data
    public var dataStorageFormatIdentifier: Int
    public var applicationFamilyIdentifier: Int
    public var blockSize: Int
    public var totalBlocks: Int
    public var icReference: Int
}

open class NFCTagCommandConfiguration: NSObject, _FieldCopying {
    open var maximumRetries = 0
    open var retryInterval: TimeInterval = 0
    public override init() { super.init() }
}

open class NFCISO15693CustomCommandConfiguration: NFCTagCommandConfiguration {
    open var manufacturerCode: Int
    open var customCommandCode: Int
    open var requestParameters: Data
    public init(manufacturerCode: Int, customCommandCode: Int, requestParameters: Data?, maximumRetries: Int, retryInterval: TimeInterval) {
        self.manufacturerCode = manufacturerCode
        self.customCommandCode = customCommandCode
        self.requestParameters = requestParameters ?? Data()
        super.init()
        self.maximumRetries = maximumRetries
        self.retryInterval = retryInterval
    }
    public convenience init(manufacturerCode: Int, customCommandCode: Int, requestParameters: Data?) {
        self.init(manufacturerCode: manufacturerCode, customCommandCode: customCommandCode, requestParameters: requestParameters, maximumRetries: 0, retryInterval: 0)
    }
}

open class NFCISO15693ReadMultipleBlocksConfiguration: NFCTagCommandConfiguration {
    open var range: NSRange
    open var chunkSize: Int
    public init(range: NSRange, chunkSize: Int, maximumRetries: Int, retryInterval: TimeInterval) {
        self.range = range
        self.chunkSize = chunkSize
        super.init()
        self.maximumRetries = maximumRetries
        self.retryInterval = retryInterval
    }
    public convenience init(range: NSRange, chunkSize: Int) { self.init(range: range, chunkSize: chunkSize, maximumRetries: 0, retryInterval: 0) }
}

// The part of Apple's CryptoTokenKit that works without a smart card: reading and writing the records that
// cards and documents consist of, each a tag, a length and a value. Card readers are left out.
@_exported import Foundation

public typealias TKTLVTag = UInt64

/// One record. Its subclasses are the three ways to write it down.
open class TKTLVRecord: NSObject {
    public let tag: TKTLVTag
    public let value: Data
    /// The whole record, with its tag and length.
    public let data: Data

    init(tag: TKTLVTag, value: Data, data: Data) {
        self.tag = tag
        self.value = value
        self.data = data
    }

    /// Reads a record that is all there is.
    public required convenience init?(from data: Data) {
        var rest = [UInt8](data)[...]
        guard let (tag, value) = Self.read(&rest), rest.isEmpty else { return nil }
        self.init(tag: tag, value: Data(value), data: data)
    }

    /// Reads records that follow each other.
    open class func sequenceOfRecords(from data: Data) -> [TKTLVRecord]? {
        var rest = [UInt8](data)[...], records: [TKTLVRecord] = []
        while !rest.isEmpty {
            let start = rest
            guard read(&rest) != nil, let record = self.init(from: Data(start[start.startIndex..<rest.startIndex])) else { return nil }
            records.append(record)
        }
        return records
    }

    class func read(_ rest: inout ArraySlice<UInt8>) -> (TKTLVTag, ArraySlice<UInt8>)? { nil }
    /// Cuts the first bytes off.
    static func take(_ count: Int, from rest: inout ArraySlice<UInt8>) -> ArraySlice<UInt8>? {
        guard count >= 0, rest.count >= count else { return nil }
        defer { rest = rest.dropFirst(count) }
        return rest.prefix(count)
    }
    static func number(_ bytes: ArraySlice<UInt8>) -> UInt64 { bytes.reduce(0) { $0 << 8 | UInt64($1) } }
    static func bytes(_ number: UInt64) -> [UInt8] {
        let all = (0..<8).reversed().map { UInt8(truncatingIfNeeded: number >> ($0 * 8)) }
        return Array(all.drop { $0 == 0 })
    }
}

/// The way of BER and DER, as in certificates: tags and lengths take as many bytes as they need.
open class TKBERTLVRecord: TKTLVRecord {
    public init(tag: TKTLVTag, value: Data) {
        let count = Self.bytes(UInt64(value.count))
        let length = value.count < 0x80 ? [UInt8(value.count)] : [0x80 | UInt8(count.count)] + count
        super.init(tag: tag, value: value, data: Self.data(forTag: tag) + Data(length) + value)
    }
    public convenience init(tag: TKTLVTag, records: [TKTLVRecord]) { self.init(tag: tag, value: records.reduce(Data()) { $0 + $1.data }) }
    override init(tag: TKTLVTag, value: Data, data: Data) { super.init(tag: tag, value: value, data: data) }

    open class func data(forTag tag: TKTLVTag) -> Data { Data(tag == 0 ? [0] : bytes(tag)) }

    override class func read(_ rest: inout ArraySlice<UInt8>) -> (TKTLVTag, ArraySlice<UInt8>)? {
        guard let first = take(1, from: &rest) else { return nil }
        var tag = number(first)
        if first.first! & 0x1F == 0x1F {
            repeat {
                guard tag <= .max >> 8, let next = take(1, from: &rest) else { return nil }
                tag = tag << 8 | number(next)
            } while tag & 0x80 != 0
        }
        guard var length = take(1, from: &rest).map(number) else { return nil }
        if length >= 0x80 {
            // More than four bytes can't be a real length, and 0x80 leaves it open, which DER doesn't allow.
            guard (0x81...0x84).contains(length), let more = take(Int(length & 0x7F), from: &rest) else { return nil }
            length = number(more)
        }
        guard length <= UInt64(rest.count), let value = take(Int(length), from: &rest) else { return nil }
        return (tag, value)
    }
}

/// The way of the bytes a card greets with: tag and length share a byte.
open class TKCompactTLVRecord: TKTLVRecord {
    public init(tag: UInt8, value: Data) {
        super.init(tag: TKTLVTag(tag), value: value, data: Data([tag << 4 | UInt8(truncatingIfNeeded: value.count) & 0x0F]) + value)
    }
    override init(tag: TKTLVTag, value: Data, data: Data) { super.init(tag: tag, value: value, data: data) }

    override class func read(_ rest: inout ArraySlice<UInt8>) -> (TKTLVTag, ArraySlice<UInt8>)? {
        guard let first = take(1, from: &rest)?.first, let value = take(Int(first & 0x0F), from: &rest) else { return nil }
        return (TKTLVTag(first >> 4), value)
    }
}

/// A byte for the tag, and one or three for the length.
open class TKSimpleTLVRecord: TKTLVRecord {
    public init(tag: UInt8, value: Data) {
        let length = value.count < 0xFF ? [UInt8(value.count)] : [0xFF, UInt8(truncatingIfNeeded: value.count >> 8), UInt8(truncatingIfNeeded: value.count)]
        super.init(tag: TKTLVTag(tag), value: value, data: Data([tag] + length) + value)
    }
    override init(tag: TKTLVTag, value: Data, data: Data) { super.init(tag: tag, value: value, data: data) }

    override class func read(_ rest: inout ArraySlice<UInt8>) -> (TKTLVTag, ArraySlice<UInt8>)? {
        guard let head = take(2, from: &rest) else { return nil }
        var length = Int(head.last!)
        if length == 0xFF {
            guard let long = take(2, from: &rest) else { return nil }
            length = Int(number(long))
        }
        return take(length, from: &rest).map { (TKTLVTag(head.first!), $0) }
    }
}

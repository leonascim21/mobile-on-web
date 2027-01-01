import Foundation

public typealias MIDITimeStamp = UInt64

/// Apple's structs are packed to 4 bytes, which Swift does for a time that is kept in two halves.
struct Time: Sendable {
    var low: UInt32, high: UInt32
    var value: MIDITimeStamp {
        get { UInt64(high) << 32 | UInt64(low) }
        set { (low, high) = (UInt32(truncatingIfNeeded: newValue), UInt32(newValue >> 32)) }
    }
    init(_ value: MIDITimeStamp) { (low, high) = (UInt32(truncatingIfNeeded: value), UInt32(value >> 32)) }
}

// MARK: - Bytes

public struct MIDIPacket: Sendable {
    private var time: Time
    public var length: UInt16
    public var data: _CoreMIDIBytes
    // Two bytes that make it as big as Apple's.
    private var end: UInt16 = 0
    public var timeStamp: MIDITimeStamp {
        get { time.value }
        set { time.value = newValue }
    }
    public init() { self.init(timeStamp: 0, length: 0, data: noBytes) }
    public init(timeStamp: MIDITimeStamp, length: UInt16, data: _CoreMIDIBytes) {
        time = Time(timeStamp)
        self.length = length
        self.data = data
    }
    static let head = MemoryLayout<MIDIPacket>.offset(of: \.data)!

    public struct ByteCollection: RandomAccessCollection {
        private let bytes: UnsafeBufferPointer<UInt8>
        public init(_ p: UnsafePointer<MIDIPacket>) {
            bytes = UnsafeBufferPointer(start: (UnsafeRawPointer(p) + MIDIPacket.head).assumingMemoryBound(to: UInt8.self), count: Int(p.pointee.length))
        }
        public init?(_ p: UnsafePointer<MIDIPacket>?) {
            guard let p else { return nil }
            self.init(p)
        }
        public var startIndex: Int { 0 }
        public var endIndex: Int { bytes.count }
        public subscript(index: Int) -> UInt8 { bytes[index] }
    }
    public struct ByteSequence: Sequence {
        let bytes: ByteCollection
        public var count: Int { bytes.count }
        public func makeIterator() -> IndexingIterator<ByteCollection> { bytes.makeIterator() }
    }

    public class Builder {
        private let memory: UnsafeMutableRawPointer
        private let packet: UnsafeMutablePointer<MIDIPacket>
        public let capacity: Int
        public init(maximumNumberMIDIBytes: Int) {
            capacity = maximumNumberMIDIBytes
            memory = zeroed(Swift.max(MIDIPacket.head + capacity, MemoryLayout<MIDIPacket>.size))
            packet = memory.assumingMemoryBound(to: MIDIPacket.self)
        }
        deinit { memory.deallocate() }
        public var count: Int { Int(packet.pointee.length) }
        public var timeStamp: Int {
            get { Int(truncatingIfNeeded: packet.pointee.timeStamp) }
            set { packet.pointee.timeStamp = UInt64(newValue) }
        }
        public func append(_ midiBytes: UInt8...) {
            guard count + midiBytes.count <= capacity else { return }
            (memory + MIDIPacket.head + count).copyMemory(from: midiBytes, byteCount: midiBytes.count)
            packet.pointee.length += UInt16(midiBytes.count)
        }
        public func withUnsafePointer<Result>(_ body: (UnsafePointer<MIDIPacket>) -> Result) -> Result { body(packet) }
        public func withUnsafeMutableMIDIPacketPointer<Result>(_ body: (inout UnsafeMutableMIDIPacketPointer) -> Result) -> Result {
            var pointer = UnsafeMutableMIDIPacketPointer(packet)
            return body(&pointer)
        }
    }
}

extension UnsafePointer where Pointee == MIDIPacket {
    public func bytes() -> MIDIPacket.ByteCollection { MIDIPacket.ByteCollection(self) }
    public func sequence() -> MIDIPacket.ByteSequence { MIDIPacket.ByteSequence(bytes: bytes()) }
}

public struct MIDIPacketList: Sendable {
    public var numPackets: UInt32
    public var packet: MIDIPacket
    public init() { self.init(numPackets: 0, packet: MIDIPacket()) }
    public init(numPackets: UInt32, packet: MIDIPacket) {
        self.numPackets = numPackets
        self.packet = packet
    }
    static let head = MemoryLayout<MIDIPacketList>.offset(of: \.packet)!
    static func first(_ list: UnsafePointer<MIDIPacketList>) -> UnsafePointer<MIDIPacket> {
        (UnsafeRawPointer(list) + head).assumingMemoryBound(to: MIDIPacket.self)
    }
    public static func sizeInBytes(pktList: UnsafePointer<MIDIPacketList>) -> Int {
        guard let last = Array(pktList.unsafeSequence()).last else { return head }
        return UnsafeRawPointer(last) + MIDIPacket.head + Int(last.pointee.length) - UnsafeRawPointer(pktList)
    }

    public struct UnsafeSequence: Sequence {
        let list: UnsafePointer<MIDIPacketList>
        public var count: Int { Int(list.pointee.numPackets) }
        public func makeIterator() -> AnyIterator<UnsafePointer<MIDIPacket>> {
            var left = count, next = MIDIPacketList.first(list)
            return AnyIterator {
                guard left > 0 else { return nil }
                left -= 1
                defer { if left > 0 { next = UnsafePointer(MIDIPacketNext(next)) } }
                return next
            }
        }
    }

    public class Builder {
        private var list: UnsafeMutableMIDIPacketListPointer
        private let memory: UnsafeMutableRawPointer
        public init(byteSize: Int) {
            let size = Swift.max(byteSize, MIDIPacketList.head + MIDIPacket.head)
            memory = zeroed(size + spare)
            list = UnsafeMutableMIDIPacketListPointer(memory.assumingMemoryBound(to: MIDIPacketList.self), byteSize: size)
        }
        deinit { memory.deallocate() }
        public var count: Int { list.count }
        public func clear() { list.clear() }
        @discardableResult public func append(timestamp: MIDITimeStamp, data: [UInt8]) -> UnsafePointer<MIDIPacket>? { list.append(timestamp: timestamp, data: data) }
        public func withUnsafePointer<Result>(_ body: (UnsafePointer<MIDIPacketList>) -> Result) -> Result { body(UnsafePointer(list.list)) }
        public func withUnsafeMutableMIDIPacketListPointer<Result>(_ body: (inout UnsafeMutableMIDIPacketListPointer) -> Result) -> Result { body(&list) }
    }
}

extension UnsafePointer where Pointee == MIDIPacketList {
    public func unsafeSequence() -> MIDIPacketList.UnsafeSequence { MIDIPacketList.UnsafeSequence(list: self) }
}

/// Apps copy a packet out of its list whole, so a list has room behind it for the most that a packet can be.
let spare = MemoryLayout<MIDIPacketList>.size + MemoryLayout<MIDIEventList>.size
func zeroed(_ size: Int) -> UnsafeMutableRawPointer {
    let memory = UnsafeMutableRawPointer.allocate(byteCount: size, alignment: 8)
    memory.initializeMemory(as: UInt8.self, repeating: 0, count: size)
    return memory
}

public func MIDIPacketNext(_ pkt: UnsafePointer<MIDIPacket>) -> UnsafeMutablePointer<MIDIPacket> {
    let end = UnsafeRawPointer(pkt) + MIDIPacket.head + Int(pkt.pointee.length)
    return UnsafeMutableRawPointer(mutating: end.alignedUp(toMultipleOf: 4)).assumingMemoryBound(to: MIDIPacket.self)
}
public func MIDIPacketListInit(_ pktlist: UnsafeMutablePointer<MIDIPacketList>) -> UnsafeMutablePointer<MIDIPacket> {
    pktlist.pointee.numPackets = 0
    return UnsafeMutablePointer(mutating: MIDIPacketList.first(pktlist))
}
private func add(
    _ list: UnsafeMutablePointer<MIDIPacketList>, _ size: Int, _ current: UnsafeMutablePointer<MIDIPacket>, _ time: MIDITimeStamp,
    _ bytes: UnsafeBufferPointer<UInt8>
) -> UnsafeMutablePointer<MIDIPacket>? {
    let isFirst = list.pointee.numPackets == 0, there = Int(isFirst ? 0 : current.pointee.length)
    let isSysEx = bytes.first.map { $0 == 0xF0 || $0 < 0x80 } ?? false
    // Messages of the same time go into one packet, except for the long ones.
    if !isFirst, !isSysEx, current.pointee.timeStamp == time, current.pointee.data.0 != 0xF0, there + bytes.count <= 256 {
        let end = UnsafeMutableRawPointer(current) + MIDIPacket.head + there
        guard end + bytes.count <= UnsafeMutableRawPointer(list) + size else { return nil }
        end.copyMemory(from: UnsafeRawPointer(bytes.baseAddress!), byteCount: bytes.count)
        current.pointee.length = UInt16(there + bytes.count)
        return current
    }
    let next = UnsafeMutableRawPointer(isFirst ? current : MIDIPacketNext(current))
    guard bytes.count <= 0xFFFF, next + MIDIPacket.head + bytes.count <= UnsafeMutableRawPointer(list) + size else { return nil }
    // Only the head and the data: the list may have no room for a whole packet.
    next.copyMemory(from: [UInt32(truncatingIfNeeded: time), UInt32(time >> 32)], byteCount: 8)
    next.storeBytes(of: UInt16(bytes.count), toByteOffset: 8, as: UInt16.self)
    if let start = bytes.baseAddress { (next + MIDIPacket.head).copyMemory(from: UnsafeRawPointer(start), byteCount: bytes.count) }
    list.pointee.numPackets += 1
    return next.assumingMemoryBound(to: MIDIPacket.self)
}
/// Apple's answer to a list that is full is a null pointer, which Swift has no way to show. Here it is the last packet.
@discardableResult public func MIDIPacketListAdd(
    _ pktlist: UnsafeMutablePointer<MIDIPacketList>, _ listSize: Int, _ curPacket: UnsafeMutablePointer<MIDIPacket>, _ time: MIDITimeStamp,
    _ nData: Int, _ data: UnsafePointer<UInt8>
) -> UnsafeMutablePointer<MIDIPacket> {
    add(pktlist, listSize, curPacket, time, UnsafeBufferPointer(start: data, count: nData)) ?? curPacket
}

public struct UnsafeMutableMIDIPacketPointer: RandomAccessCollection, MutableCollection {
    private let packet: UnsafeMutablePointer<MIDIPacket>
    private var bytes: UnsafeMutablePointer<UInt8> { (UnsafeMutableRawPointer(packet) + MIDIPacket.head).assumingMemoryBound(to: UInt8.self) }
    public init(_ p: UnsafeMutablePointer<MIDIPacket>) { packet = p }
    public init?(_ p: UnsafeMutablePointer<MIDIPacket>?) {
        guard let p else { return nil }
        packet = p
    }
    public var count: Int {
        get { Int(packet.pointee.length) }
        nonmutating set { packet.pointee.length = UInt16(newValue) }
    }
    public var timeStamp: Int {
        get { Int(truncatingIfNeeded: packet.pointee.timeStamp) }
        nonmutating set { packet.pointee.timeStamp = UInt64(newValue) }
    }
    public var startIndex: Int { 0 }
    public var endIndex: Int { count }
    public subscript(index: Int) -> UInt8 {
        get { bytes[index] }
        nonmutating set { bytes[index] = newValue }
    }
}

public struct UnsafeMutableMIDIPacketListPointer: Sequence {
    let list: UnsafeMutablePointer<MIDIPacketList>
    public let listSizeInBytes: Int
    public private(set) var lastPacket: UnsafeMutablePointer<MIDIPacket>?
    public init(_ p: UnsafeMutablePointer<MIDIPacketList>, byteSize: Int) {
        list = p
        listSizeInBytes = byteSize
        clear()
    }
    public init?(_ p: UnsafeMutablePointer<MIDIPacketList>?, byteSize: Int) {
        guard let p else { return nil }
        self.init(p, byteSize: byteSize)
    }
    public var count: Int { Int(list.pointee.numPackets) }
    public mutating func clear() {
        list.pointee.numPackets = 0
        lastPacket = nil
    }
    @discardableResult public mutating func append(timestamp: MIDITimeStamp, data: [UInt8]) -> UnsafePointer<MIDIPacket>? {
        let current = lastPacket ?? UnsafeMutablePointer(mutating: MIDIPacketList.first(list))
        guard let added = data.withUnsafeBufferPointer({ add(list, listSizeInBytes, current, timestamp, $0) }) else { return nil }
        lastPacket = added
        return UnsafePointer(added)
    }
    public func makeIterator() -> AnyIterator<UnsafeMutableMIDIPacketPointer> {
        let packets = UnsafePointer(list).unsafeSequence().makeIterator()
        return AnyIterator { packets.next().map { UnsafeMutableMIDIPacketPointer(UnsafeMutablePointer(mutating: $0)) } }
    }
}

import Foundation

public enum MIDIProtocolID: Int32, Sendable { case _1_0 = 1, _2_0 = 2 }

public struct MIDIEventPacket: Sendable {
    private var time: Time
    public var wordCount: UInt32
    public var words: _CoreMIDIWords
    public var timeStamp: MIDITimeStamp {
        get { time.value }
        set { time.value = newValue }
    }
    public init() { self.init(timeStamp: 0, wordCount: 0, words: noWords) }
    public init(timeStamp: MIDITimeStamp, wordCount: UInt32, words: _CoreMIDIWords) {
        time = Time(timeStamp)
        self.wordCount = wordCount
        self.words = words
    }
    static let head = MemoryLayout<MIDIEventPacket>.offset(of: \.words)!

    public struct WordCollection: RandomAccessCollection {
        private let words: UnsafeBufferPointer<UInt32>
        public init(_ p: UnsafePointer<MIDIEventPacket>) {
            words = UnsafeBufferPointer(start: (UnsafeRawPointer(p) + MIDIEventPacket.head).assumingMemoryBound(to: UInt32.self), count: Int(p.pointee.wordCount))
        }
        public init?(_ p: UnsafePointer<MIDIEventPacket>?) {
            guard let p else { return nil }
            self.init(p)
        }
        public var startIndex: Int { 0 }
        public var endIndex: Int { words.count }
        public subscript(index: Int) -> UInt32 { words[index] }
    }
    public struct WordSequence: Sequence {
        let words: WordCollection
        public var count: Int { words.count }
        public func makeIterator() -> IndexingIterator<WordCollection> { words.makeIterator() }
    }

    public class Builder {
        private let memory: UnsafeMutableRawPointer
        private let packet: UnsafeMutablePointer<MIDIEventPacket>
        public let capacity: Int
        public init(maximumNumberMIDIWords: Int) {
            capacity = maximumNumberMIDIWords
            memory = zeroed(Swift.max(MIDIEventPacket.head + capacity * 4, MemoryLayout<MIDIEventPacket>.size))
            packet = memory.assumingMemoryBound(to: MIDIEventPacket.self)
        }
        deinit { memory.deallocate() }
        public var count: Int { Int(packet.pointee.wordCount) }
        public var timeStamp: Int {
            get { Int(truncatingIfNeeded: packet.pointee.timeStamp) }
            set { packet.pointee.timeStamp = UInt64(newValue) }
        }
        public func append(_ midiWords: UInt32...) {
            guard count + midiWords.count <= capacity else { return }
            (memory + MIDIEventPacket.head + count * 4).copyMemory(from: midiWords, byteCount: midiWords.count * 4)
            packet.pointee.wordCount += UInt32(midiWords.count)
        }
        public func withUnsafePointer<Result>(_ body: (UnsafePointer<MIDIEventPacket>) -> Result) -> Result { body(packet) }
        public func withUnsafeMutableMIDIEventPacketPointer<Result>(_ body: (inout UnsafeMutableMIDIEventPacketPointer) -> Result) -> Result {
            var pointer = UnsafeMutableMIDIEventPacketPointer(packet)
            return body(&pointer)
        }
    }
}

extension UnsafePointer where Pointee == MIDIEventPacket {
    public func words() -> MIDIEventPacket.WordCollection { MIDIEventPacket.WordCollection(self) }
    public func sequence() -> MIDIEventPacket.WordSequence { MIDIEventPacket.WordSequence(words: words()) }
}

public struct MIDIEventList: Sendable {
    public var `protocol`: MIDIProtocolID
    public var numPackets: UInt32
    public var packet: MIDIEventPacket
    public init() { self.init(protocol: ._1_0, numPackets: 0, packet: MIDIEventPacket()) }
    public init(protocol: MIDIProtocolID, numPackets: UInt32, packet: MIDIEventPacket) {
        self.protocol = `protocol`
        self.numPackets = numPackets
        self.packet = packet
    }
    static let head = MemoryLayout<MIDIEventList>.offset(of: \.packet)!
    static func first(_ list: UnsafePointer<MIDIEventList>) -> UnsafePointer<MIDIEventPacket> {
        (UnsafeRawPointer(list) + head).assumingMemoryBound(to: MIDIEventPacket.self)
    }
    public static func sizeInBytes(pktList: UnsafePointer<MIDIEventList>) -> Int {
        guard let last = Array(pktList.unsafeSequence()).last else { return head }
        return UnsafeRawPointer(MIDIEventPacketNext(last)) - UnsafeRawPointer(pktList)
    }

    public struct UnsafeSequence: Sequence {
        let list: UnsafePointer<MIDIEventList>
        public var count: Int { Int(list.pointee.numPackets) }
        public func makeIterator() -> AnyIterator<UnsafePointer<MIDIEventPacket>> {
            var left = count, next = MIDIEventList.first(list)
            return AnyIterator {
                guard left > 0 else { return nil }
                left -= 1
                defer { if left > 0 { next = UnsafePointer(MIDIEventPacketNext(next)) } }
                return next
            }
        }
    }

    public class Builder {
        private var list: UnsafeMutableMIDIEventListPointer
        private let memory: UnsafeMutableRawPointer
        /// The size counts the words of the whole list, with the words of its head.
        public init(inProtocol: MIDIProtocolID, wordSize: Int) {
            let size = Swift.max(wordSize * 4, MIDIEventList.head + MIDIEventPacket.head)
            memory = zeroed(size + spare)
            list = UnsafeMutableMIDIEventListPointer(memory.assumingMemoryBound(to: MIDIEventList.self), wordSize: size / 4, inProtocol: inProtocol)
        }
        deinit { memory.deallocate() }
        public var count: Int { list.count }
        public func clear() { list.clear() }
        @discardableResult public func append(timestamp: MIDITimeStamp, words: [UInt32]) -> UnsafePointer<MIDIEventPacket>? {
            list.append(timestamp: timestamp, words: words)
        }
        public func withUnsafePointer<Result>(_ body: (UnsafePointer<MIDIEventList>) -> Result) -> Result { body(UnsafePointer(list.list)) }
        public func withUnsafeMutableMIDIEventListPointer<Result>(_ body: (inout UnsafeMutableMIDIEventListPointer) -> Result) -> Result { body(&list) }
    }
}

extension UnsafePointer where Pointee == MIDIEventList {
    public func unsafeSequence() -> MIDIEventList.UnsafeSequence { MIDIEventList.UnsafeSequence(list: self) }
}

public func MIDIEventPacketNext(_ pkt: UnsafePointer<MIDIEventPacket>) -> UnsafeMutablePointer<MIDIEventPacket> {
    UnsafeMutableRawPointer(mutating: UnsafeRawPointer(pkt) + MIDIEventPacket.head + Int(pkt.pointee.wordCount) * 4).assumingMemoryBound(to: MIDIEventPacket.self)
}
public func MIDIEventListInit(_ evtlist: UnsafeMutablePointer<MIDIEventList>, _ protocol: MIDIProtocolID) -> UnsafeMutablePointer<MIDIEventPacket> {
    evtlist.pointee.protocol = `protocol`
    evtlist.pointee.numPackets = 0
    return UnsafeMutablePointer(mutating: MIDIEventList.first(evtlist))
}
private func add(
    _ list: UnsafeMutablePointer<MIDIEventList>, _ size: Int, _ current: UnsafeMutablePointer<MIDIEventPacket>, _ time: MIDITimeStamp,
    _ words: UnsafeBufferPointer<UInt32>
) -> UnsafeMutablePointer<MIDIEventPacket>? {
    let isFirst = list.pointee.numPackets == 0, there = Int(isFirst ? 0 : current.pointee.wordCount)
    guard words.count <= 64 else { return nil }
    if !isFirst, current.pointee.timeStamp == time, there + words.count <= 64 {
        let end = UnsafeMutableRawPointer(current) + MIDIEventPacket.head + there * 4
        guard end + words.count * 4 <= UnsafeMutableRawPointer(list) + size else { return nil }
        if let start = words.baseAddress { end.copyMemory(from: UnsafeRawPointer(start), byteCount: words.count * 4) }
        current.pointee.wordCount = UInt32(there + words.count)
        return current
    }
    let next = UnsafeMutableRawPointer(isFirst ? current : MIDIEventPacketNext(current))
    guard next + MIDIEventPacket.head + words.count * 4 <= UnsafeMutableRawPointer(list) + size else { return nil }
    next.copyMemory(from: [UInt32(truncatingIfNeeded: time), UInt32(time >> 32), UInt32(words.count)], byteCount: 12)
    if let start = words.baseAddress { (next + MIDIEventPacket.head).copyMemory(from: UnsafeRawPointer(start), byteCount: words.count * 4) }
    list.pointee.numPackets += 1
    return next.assumingMemoryBound(to: MIDIEventPacket.self)
}
/// The last packet again when the list is full, as with the lists of bytes.
@discardableResult public func MIDIEventListAdd(
    _ evtlist: UnsafeMutablePointer<MIDIEventList>, _ listSize: Int, _ curPacket: UnsafeMutablePointer<MIDIEventPacket>, _ time: MIDITimeStamp,
    _ wordCount: Int, _ words: UnsafePointer<UInt32>
) -> UnsafeMutablePointer<MIDIEventPacket> {
    add(evtlist, listSize, curPacket, time, UnsafeBufferPointer(start: words, count: wordCount)) ?? curPacket
}

public struct UnsafeMutableMIDIEventPacketPointer: RandomAccessCollection, MutableCollection {
    private let packet: UnsafeMutablePointer<MIDIEventPacket>
    private var words: UnsafeMutablePointer<UInt32> { (UnsafeMutableRawPointer(packet) + MIDIEventPacket.head).assumingMemoryBound(to: UInt32.self) }
    public init(_ p: UnsafeMutablePointer<MIDIEventPacket>) { packet = p }
    public init?(_ p: UnsafeMutablePointer<MIDIEventPacket>?) {
        guard let p else { return nil }
        packet = p
    }
    public var count: Int {
        get { Int(packet.pointee.wordCount) }
        nonmutating set { packet.pointee.wordCount = UInt32(newValue) }
    }
    public var timeStamp: Int {
        get { Int(truncatingIfNeeded: packet.pointee.timeStamp) }
        nonmutating set { packet.pointee.timeStamp = UInt64(newValue) }
    }
    public var startIndex: Int { 0 }
    public var endIndex: Int { count }
    public subscript(index: Int) -> UInt32 {
        get { words[index] }
        nonmutating set { words[index] = newValue }
    }
}

public struct UnsafeMutableMIDIEventListPointer: Sequence {
    let list: UnsafeMutablePointer<MIDIEventList>
    public let listSizeInBytes: Int
    public private(set) var lastPacket: UnsafeMutablePointer<MIDIEventPacket>?
    public init(_ p: UnsafeMutablePointer<MIDIEventList>, wordSize: Int, inProtocol: MIDIProtocolID) {
        list = p
        listSizeInBytes = wordSize * 4
        list.pointee.protocol = inProtocol
        clear()
    }
    public init?(_ p: UnsafeMutablePointer<MIDIEventList>?, wordSize: Int) {
        guard let p else { return nil }
        self.init(p, wordSize: wordSize, inProtocol: p.pointee.protocol)
    }
    public var midiProtocol: MIDIProtocolID { list.pointee.protocol }
    public var count: Int { Int(list.pointee.numPackets) }
    public mutating func clear() {
        list.pointee.numPackets = 0
        lastPacket = nil
    }
    @discardableResult public mutating func append(timestamp: MIDITimeStamp, words: [UInt32]) -> UnsafePointer<MIDIEventPacket>? {
        let current = lastPacket ?? UnsafeMutablePointer(mutating: MIDIEventList.first(list))
        guard let added = words.withUnsafeBufferPointer({ add(list, listSizeInBytes, current, timestamp, $0) }) else { return nil }
        lastPacket = added
        return UnsafePointer(added)
    }
    public func makeIterator() -> AnyIterator<UnsafeMutableMIDIEventPacketPointer> {
        let packets = UnsafePointer(list).unsafeSequence().makeIterator()
        return AnyIterator { packets.next().map { UnsafeMutableMIDIEventPacketPointer(UnsafeMutablePointer(mutating: $0)) } }
    }
}

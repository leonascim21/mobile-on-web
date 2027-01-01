import Foundation

public typealias MIDIMessage_32 = UInt32
public struct MIDIMessage_64: Sendable {
    public var word0: UInt32
    public var word1: UInt32
    public init() { (word0, word1) = (0, 0) }
    public init(word0: UInt32, word1: UInt32) { (self.word0, self.word1) = (word0, word1) }
}

public typealias MIDIUInteger2 = UInt8
public typealias MIDIUInteger4 = UInt8
public typealias MIDIUInteger7 = UInt8
public typealias MIDIUInteger14 = UInt16
public typealias MIDIUInteger28 = UInt32
public typealias MIDIChannelNumber = MIDIUInteger4

public enum MIDIMessageType: UInt32, Sendable {
    case utility = 0, system, channelVoice1, sysEx, channelVoice2, data128
    case flexData = 0xD, unknownF = 0xF, invalid = 0xFF
    public static var stream: MIDIMessageType { .unknownF }
}
public enum MIDICVStatus: UInt32, Sendable {
    case registeredPNC = 0, assignablePNC, registeredControl, assignableControl, relRegisteredControl, relAssignableControl, perNotePitchBend
    case noteOff = 8, noteOn, polyPressure, controlChange, programChange, channelPressure, pitchBend, perNoteMgmt
}
public enum MIDISystemStatus: UInt32, Sendable {
    case statusStartOfExclusive = 0xF0, statusMTC, statusSongPosPointer, statusSongSelect
    case statusTuneRequest = 0xF6, statusEndOfExclusive, statusTimingClock
    case statusStart = 0xFA, statusContinue, statusStop
    case statusActiveSending = 0xFE, statusSystemReset
    public static var statusActiveSensing: MIDISystemStatus { .statusActiveSending }
}
public enum MIDISysExStatus: UInt32, Sendable {
    case complete = 0, start, `continue`, end
    case mixedDataSetHeader = 8, mixedDataSetPayload
}
public enum MIDINoteAttribute: UInt8, Sendable { case none = 0, manufacturerSpecific, profileSpecific, pitch }

public func MIDIMessageTypeForUPWord(_ word: UInt32) -> MIDIMessageType { MIDIMessageType(rawValue: word >> 28) ?? .invalid }

// MARK: - MIDI 1.0

public func MIDI1UPChannelVoiceMessage(_ group: UInt8, _ status: UInt8, _ channel: UInt8, _ data1: UInt8, _ data2: UInt8) -> MIDIMessage_32 {
    UInt32(0x20 | group & 0xF) << 24 | UInt32(status << 4 | channel & 0xF) << 16 | UInt32(data1 & 0x7F) << 8 | UInt32(data2 & 0x7F)
}
public func MIDI1UPNoteOff(_ group: UInt8, _ channel: UInt8, _ noteNumber: UInt8, _ velocity: UInt8) -> MIDIMessage_32 {
    MIDI1UPChannelVoiceMessage(group, 0x8, channel, noteNumber, velocity)
}
public func MIDI1UPNoteOn(_ group: UInt8, _ channel: UInt8, _ noteNumber: UInt8, _ velocity: UInt8) -> MIDIMessage_32 {
    MIDI1UPChannelVoiceMessage(group, 0x9, channel, noteNumber, velocity)
}
public func MIDI1UPPolyPressure(_ group: UInt8, _ channel: UInt8, _ noteNumber: UInt8, _ pressure: UInt8) -> MIDIMessage_32 {
    MIDI1UPChannelVoiceMessage(group, 0xA, channel, noteNumber, pressure)
}
public func MIDI1UPControlChange(_ group: UInt8, _ channel: UInt8, _ index: UInt8, _ data: UInt8) -> MIDIMessage_32 {
    MIDI1UPChannelVoiceMessage(group, 0xB, channel, index, data)
}
public func MIDI1UPProgramChange(_ group: UInt8, _ channel: UInt8, _ program: UInt8) -> MIDIMessage_32 {
    MIDI1UPChannelVoiceMessage(group, 0xC, channel, program, 0)
}
public func MIDI1UPChannelPressure(_ group: UInt8, _ channel: UInt8, _ value: UInt8) -> MIDIMessage_32 {
    MIDI1UPChannelVoiceMessage(group, 0xD, channel, value, 0)
}
public func MIDI1UPPitchBend(_ group: UInt8, _ channel: UInt8, _ lsb: UInt8, _ msb: UInt8) -> MIDIMessage_32 {
    MIDI1UPChannelVoiceMessage(group, 0xE, channel, lsb, msb)
}
public func MIDI1UPSystemCommon(_ group: UInt8, _ status: UInt8, _ byte1: UInt8, _ byte2: UInt8) -> MIDIMessage_32 {
    UInt32(0x10 | group & 0xF) << 24 | UInt32(status) << 16 | UInt32(byte1 & 0x7F) << 8 | UInt32(byte2 & 0x7F)
}
public func MIDI1UPSysEx(
    _ group: UInt8, _ status: UInt8, _ bytesUsed: UInt8, _ byte1: UInt8, _ byte2: UInt8, _ byte3: UInt8, _ byte4: UInt8, _ byte5: UInt8, _ byte6: UInt8
) -> MIDIMessage_64 {
    let head = UInt32(0x30 | group & 0xF) << 24 | UInt32(status << 4 | bytesUsed) << 16
    return MIDIMessage_64(
        word0: head | UInt32(byte1 & 0x7F) << 8 | UInt32(byte2 & 0x7F),
        word1: UInt32(byte3 & 0x7F) << 24 | UInt32(byte4 & 0x7F) << 16 | UInt32(byte5 & 0x7F) << 8 | UInt32(byte6 & 0x7F)
    )
}
public let kMIDI1UPMaxSysexSize: UInt8 = 6
public func MIDI1UPSysExArray(_ group: UInt8, _ status: UInt8, _ begin: UnsafePointer<UInt8>!, _ end: UnsafePointer<UInt8>!) -> MIDIMessage_64 {
    let count = min(max(0, end - begin), 6), bytes = (0..<6).map { $0 < count ? begin[$0] : 0 }
    return MIDI1UPSysEx(group, status, UInt8(count), bytes[0], bytes[1], bytes[2], bytes[3], bytes[4], bytes[5])
}

// MARK: - MIDI 2.0

public func MIDI2ChannelVoiceMessage(_ group: UInt8, _ status: UInt8, _ channel: UInt8, _ index: UInt16, _ value: UInt32) -> MIDIMessage_64 {
    MIDIMessage_64(word0: UInt32(0x40 | group & 0xF) << 24 | UInt32(status << 4 | channel & 0xF) << 16 | UInt32(index), word1: value)
}
public func MIDI2NoteOn(
    _ group: UInt8, _ channel: UInt8, _ noteNumber: UInt8, _ attributeType: UInt8, _ attributeData: UInt16, _ velocity: UInt16
) -> MIDIMessage_64 {
    MIDI2ChannelVoiceMessage(group, 0x9, channel, UInt16(noteNumber) << 8 | UInt16(attributeType), UInt32(velocity) << 16 | UInt32(attributeData))
}
public func MIDI2NoteOff(
    _ group: UInt8, _ channel: UInt8, _ noteNumber: UInt8, _ attributeType: UInt8, _ attributeData: UInt16, _ velocity: UInt16
) -> MIDIMessage_64 {
    MIDI2ChannelVoiceMessage(group, 0x8, channel, UInt16(noteNumber) << 8 | UInt16(attributeType), UInt32(velocity) << 16 | UInt32(attributeData))
}
public func MIDI2PolyPressure(_ group: UInt8, _ channel: UInt8, _ noteNumber: UInt8, _ value: UInt32) -> MIDIMessage_64 {
    MIDI2ChannelVoiceMessage(group, 0xA, channel, UInt16(noteNumber) << 8, value)
}
public func MIDI2ControlChange(_ group: UInt8, _ channel: UInt8, _ index: UInt8, _ value: UInt32) -> MIDIMessage_64 {
    MIDI2ChannelVoiceMessage(group, 0xB, channel, UInt16(index) << 8, value)
}
public func MIDI2ProgramChange(
    _ group: UInt8, _ channel: UInt8, _ bankIsValid: Bool, _ program: UInt8, _ bank_msb: UInt8, _ bank_lsb: UInt8
) -> MIDIMessage_64 {
    MIDI2ChannelVoiceMessage(group, 0xC, channel, bankIsValid ? 1 : 0, UInt32(program) << 24 | UInt32(bank_msb) << 8 | UInt32(bank_lsb))
}
public func MIDI2ChannelPressure(_ group: UInt8, _ channel: UInt8, _ value: UInt32) -> MIDIMessage_64 { MIDI2ChannelVoiceMessage(group, 0xD, channel, 0, value) }
public func MIDI2PitchBend(_ group: UInt8, _ channel: UInt8, _ value: UInt32) -> MIDIMessage_64 { MIDI2ChannelVoiceMessage(group, 0xE, channel, 0, value) }
public func MIDI2PerNotePitchBend(_ group: UInt8, _ channel: UInt8, _ noteNumber: UInt8, _ value: UInt32) -> MIDIMessage_64 {
    MIDI2ChannelVoiceMessage(group, 0x6, channel, UInt16(noteNumber) << 8, value)
}
public func MIDI2RegisteredControl(_ group: UInt8, _ channel: UInt8, _ bank: UInt8, _ index: UInt8, _ value: UInt32) -> MIDIMessage_64 {
    MIDI2ChannelVoiceMessage(group, 0x2, channel, UInt16(bank) << 8 | UInt16(index), value)
}
public func MIDI2AssignableControl(_ group: UInt8, _ channel: UInt8, _ bank: UInt8, _ index: UInt8, _ value: UInt32) -> MIDIMessage_64 {
    MIDI2ChannelVoiceMessage(group, 0x3, channel, UInt16(bank) << 8 | UInt16(index), value)
}

// MARK: - From one to the other

/// The words of the messages in a packet, message by message.
func messages(_ words: [UInt32]) -> [[UInt32]] {
    var found: [[UInt32]] = [], at = 0
    while at < words.count {
        let size = [1, 1, 1, 2, 2, 4, 1, 1, 2, 2, 2, 3, 3, 4, 4, 4][Int(words[at] >> 28)]
        found.append(Array(words[at..<min(at + size, words.count)]))
        at += size
    }
    return found
}

/// Bytes as they go through a cable, in the words of MIDI 1.0. A long message can go on in the next packet.
struct ByteReader {
    private var long: [UInt8]?
    private var hasBegun = false
    private mutating func put(_ isEnd: Bool) -> [UInt32] {
        guard let bytes = long else { return [] }
        let status: MIDISysExStatus = hasBegun ? (isEnd ? .end : .continue) : (isEnd ? .complete : .start)
        let message = bytes.withUnsafeBufferPointer { bytes in
            bytes.baseAddress.map { MIDI1UPSysExArray(0, UInt8(status.rawValue), $0, $0 + bytes.count) }
        } ?? MIDI1UPSysEx(0, UInt8(status.rawValue), 0, 0, 0, 0, 0, 0, 0)
        hasBegun = !isEnd
        long = isEnd ? nil : []
        return [message.word0, message.word1]
    }
    mutating func read(_ bytes: [UInt8]) -> [UInt32] {
        var words: [UInt32] = [], at = 0
        while at < bytes.count {
            let byte = bytes[at]
            at += 1
            func data(_ offset: Int) -> UInt8 { at + offset < bytes.count ? bytes[at + offset] : 0 }
            switch byte {
            case 0xF0: (long, hasBegun) = ([], false)
            case 0xF7: words += put(true)
            case 0..<0x80:
                if long?.count == 6 { words += put(false) }
                long?.append(byte)
            case 0x80..<0xF0:
                words.append(MIDI1UPChannelVoiceMessage(0, byte >> 4, byte & 0xF, data(0), byte >> 4 == 0xC || byte >> 4 == 0xD ? 0 : data(1)))
                at += byte >> 4 == 0xC || byte >> 4 == 0xD ? 1 : 2
            default:
                let size = byte == 0xF2 ? 2 : byte == 0xF1 || byte == 0xF3 ? 1 : 0
                words.append(MIDI1UPSystemCommon(0, byte, size > 0 ? data(0) : 0, size > 1 ? data(1) : 0))
                at += size
            }
        }
        if long?.isEmpty == false { words += put(false) }
        return words
    }
}

/// The bytes of a message in words. What only MIDI 2.0 has is left out.
func bytes(_ message: [UInt32]) -> [UInt8] {
    let word = asFirst(message)[0], status = UInt8(truncatingIfNeeded: word >> 16), one = UInt8(truncatingIfNeeded: word >> 8), two = UInt8(truncatingIfNeeded: word)
    switch MIDIMessageTypeForUPWord(word) {
    case .channelVoice1: return status >> 4 == 0xC || status >> 4 == 0xD ? [status, one] : [status, one, two]
    case .system: return status == 0xF2 ? [status, one, two] : status == 0xF1 || status == 0xF3 ? [status, one] : [status]
    case .sysEx where message.count == 2:
        let all = [one, two] + stride(from: 24, through: 0, by: -8).map { UInt8(truncatingIfNeeded: message[1] >> $0) }
        let part = Array(all.prefix(Int(status & 0xF)))
        return (status >> 4 < 2 ? [0xF0] : []) + part + (status >> 4 == 0 || status >> 4 == 3 ? [0xF7] : [])
    default: return []
    }
}

/// A MIDI 2.0 message in the coarser steps of MIDI 1.0, when there is one like it.
func asFirst(_ message: [UInt32]) -> [UInt32] {
    guard message.count == 2, MIDIMessageTypeForUPWord(message[0]) == .channelVoice2 else { return message }
    let status = UInt8(message[0] >> 20 & 0xF), channel = UInt8(message[0] >> 16 & 0xF), group = UInt8(message[0] >> 24 & 0xF)
    let index = UInt8(message[0] >> 8 & 0x7F), value = UInt8(message[1] >> 25)
    switch status {
    case 0x9: return [MIDI1UPNoteOn(group, channel, index, max(1, value))]
    case 0x8, 0xA, 0xB: return [MIDI1UPChannelVoiceMessage(group, status, channel, index, value)]
    case 0xC: return [MIDI1UPProgramChange(group, channel, UInt8(message[1] >> 24 & 0x7F))]
    case 0xD: return [MIDI1UPChannelPressure(group, channel, value)]
    case 0xE: return [MIDI1UPPitchBend(group, channel, UInt8(message[1] >> 18 & 0x7F), value)]
    default: return [0]
    }
}

/// A MIDI 1.0 message in the finer steps of MIDI 2.0. The middle stays the middle, and the most stays the most.
func asSecond(_ message: [UInt32]) -> [UInt32] {
    guard message.count == 1, MIDIMessageTypeForUPWord(message[0]) == .channelVoice1 else { return message }
    func finer(_ value: UInt32, _ from: UInt32) -> UInt32 {
        let middle = UInt32(1) << (from - 1)
        if value <= middle { return value << (32 - from) }
        return UInt32(0x8000_0000 + UInt64(value - middle) * 0x7FFF_FFFF / UInt64(middle - 1))
    }
    let status = UInt8(message[0] >> 20 & 0xF), channel = UInt8(message[0] >> 16 & 0xF), group = UInt8(message[0] >> 24 & 0xF)
    let one = message[0] >> 8 & 0x7F, two = message[0] & 0x7F, made: MIDIMessage_64
    switch status {
    case 0x9 where two > 0: made = MIDI2NoteOn(group, channel, UInt8(one), 0, 0, UInt16(finer(two, 7) >> 16))
    case 0x8, 0x9: made = MIDI2NoteOff(group, channel, UInt8(one), 0, 0, UInt16(finer(two, 7) >> 16))
    case 0xC: made = MIDI2ProgramChange(group, channel, false, UInt8(one), 0, 0)
    case 0xD: made = MIDI2ChannelPressure(group, channel, finer(one, 7))
    case 0xE: made = MIDI2PitchBend(group, channel, finer(two << 7 | one, 14))
    default: made = MIDI2ChannelVoiceMessage(group, status, channel, UInt16(one) << 8, finer(two, 7))
    }
    return [made.word0, made.word1]
}

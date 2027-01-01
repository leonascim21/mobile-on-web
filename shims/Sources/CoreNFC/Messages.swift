import Foundation

/// What the type of a record means.
public enum NFCTypeNameFormat: UInt8, Sendable { case empty = 0, nfcWellKnown, media, absoluteURI, nfcExternal, unknown, unchanged }

/// One record of a message.
open class NFCNDEFPayload: NSObject, NSSecureCoding {
    open var typeNameFormat: NFCTypeNameFormat
    open var type: Data
    open var identifier: Data
    open var payload: Data
    private var chunkSize = 0

    public required init(format: NFCTypeNameFormat, type: Data, identifier: Data, payload: Data) {
        typeNameFormat = format
        self.type = type
        self.identifier = identifier
        self.payload = payload
    }
    public convenience init(format: NFCTypeNameFormat, type: Data, identifier: Data, payload: Data, chunkSize: Int) {
        self.init(format: format, type: type, identifier: identifier, payload: payload)
        self.chunkSize = chunkSize
    }

    open class var supportsSecureCoding: Bool { true }
    public required init?(coder: NSCoder) {
        guard let format = NFCTypeNameFormat(rawValue: UInt8(truncatingIfNeeded: coder.decodeInteger(forKey: "format"))),
              let type = coder.decodeObject(forKey: "type") as? Data, let identifier = coder.decodeObject(forKey: "identifier") as? Data,
              let payload = coder.decodeObject(forKey: "payload") as? Data else { return nil }
        typeNameFormat = format
        self.type = type
        self.identifier = identifier
        self.payload = payload
    }
    open func encode(with coder: NSCoder) {
        coder.encode(Int(typeNameFormat.rawValue), forKey: "format")
        coder.encode(type, forKey: "type")
        coder.encode(identifier, forKey: "identifier")
        coder.encode(payload, forKey: "payload")
    }

    // MARK: Links and texts

    /// How links begin that a record shortens to one byte, in the order the NFC Forum numbered them.
    private static let beginnings = [
        "", "http://www.", "https://www.", "http://", "https://", "tel:", "mailto:", "ftp://anonymous:anonymous@", "ftp://ftp.", "ftps://",
        "sftp://", "smb://", "nfs://", "ftp://", "dav://", "news:", "telnet://", "imap:", "rtsp://", "urn:", "pop:", "sip:", "sips:", "tftp:",
        "btspp://", "btl2cap://", "btgoep://", "tcpobex://", "irdaobex://", "file://", "urn:epc:id:", "urn:epc:tag:", "urn:epc:pat:",
        "urn:epc:raw:", "urn:epc:", "urn:nfc:",
    ]

    open class func wellKnownTypeURIPayload(string uri: String) -> Self? {
        guard !uri.isEmpty else { return nil }
        let (number, beginning) = beginnings.enumerated().filter { uri.hasPrefix($1) }.max { $0.element.count < $1.element.count } ?? (0, "")
        return self.init(format: .nfcWellKnown, type: Data("U".utf8), identifier: Data(), payload: Data([UInt8(number)]) + Data(uri.dropFirst(beginning.count).utf8))
    }
    open class func wellKnownTypeURIPayload(url: URL) -> Self? { wellKnownTypeURIPayload(string: url.absoluteString) }
    open class func wellKnownTypeTextPayload(string text: String, locale: Locale) -> Self? {
        let language = Data((locale.language.languageCode?.identifier ?? "en").utf8.prefix(63))
        return self.init(format: .nfcWellKnown, type: Data("T".utf8), identifier: Data(), payload: Data([UInt8(language.count)]) + language + Data(text.utf8))
    }
    /// The name it had at first.
    open class func wellKnowTypeTextPayload(string text: String, locale: Locale) -> Self? { wellKnownTypeTextPayload(string: text, locale: locale) }

    /// The link, if the record is one.
    open func wellKnownTypeURIPayload() -> URL? {
        guard typeNameFormat == .nfcWellKnown, type == Data("U".utf8), let first = payload.first else { return nil }
        let beginning = Self.beginnings.indices.contains(Int(first)) ? Self.beginnings[Int(first)] : ""
        return URL(string: beginning + String(decoding: payload.dropFirst(), as: UTF8.self))
    }
    /// The text and its language, if the record is a text.
    open func wellKnownTypeTextPayload() -> (String?, Locale?) {
        guard typeNameFormat == .nfcWellKnown, type == Data("T".utf8), let first = payload.first else { return (nil, nil) }
        let length = Int(first & 0x3F), text = payload.dropFirst(1 + length)
        guard payload.count > length else { return (nil, nil) }
        let language = String(decoding: payload.dropFirst().prefix(length), as: UTF8.self)
        return (first & 0x80 == 0 ? String(decoding: text, as: UTF8.self) : String(data: Data(text), encoding: .utf16), Locale(identifier: language))
    }

    // MARK: Bytes

    func bytes(isFirst: Bool, isLast: Bool) -> [UInt8] {
        // A record in chunks says its type and name once, and `unchanged` after that.
        let size = chunkSize > 0 ? chunkSize : max(payload.count, 1), all = [UInt8](payload)
        let chunks = stride(from: 0, to: max(all.count, 1), by: size).map { Array(all[$0..<min($0 + size, all.count)]) }
        var bytes: [UInt8] = []
        for (number, chunk) in chunks.enumerated() {
            let isShort = chunk.count < 256, starts = number == 0, ends = number == chunks.count - 1
            let kind = starts ? [UInt8](type) : [], name = starts ? [UInt8](identifier) : []
            var head = starts ? typeNameFormat.rawValue : NFCTypeNameFormat.unchanged.rawValue
            if isFirst && starts { head |= 0x80 }
            if isLast && ends { head |= 0x40 }
            if !ends { head |= 0x20 }
            if isShort { head |= 0x10 }
            if !name.isEmpty { head |= 0x08 }
            bytes += [head, UInt8(truncatingIfNeeded: kind.count)]
            bytes += isShort ? [UInt8(chunk.count)] : [24, 16, 8, 0].map { UInt8(truncatingIfNeeded: chunk.count >> $0) }
            if !name.isEmpty { bytes.append(UInt8(truncatingIfNeeded: name.count)) }
            bytes += kind + name + chunk
        }
        return bytes
    }
}

/// The records a tag holds.
open class NFCNDEFMessage: NSObject, NSSecureCoding {
    open var records: [NFCNDEFPayload]
    public init(records: [NFCNDEFPayload]) { self.records = records }
    /// The name it had at first.
    public convenience init(NDEFRecords records: [NFCNDEFPayload]) { self.init(records: records) }

    /// Reads the bytes of a message.
    public convenience init?(data: Data) {
        guard let records = Self.records(in: [UInt8](data)) else { return nil }
        self.init(records: records)
    }

    open class var supportsSecureCoding: Bool { true }
    public required init?(coder: NSCoder) {
        guard let records = (coder.decodeObject(forKey: "message") as? Data).flatMap({ Self.records(in: [UInt8]($0)) }) else { return nil }
        self.records = records
    }
    open func encode(with coder: NSCoder) { coder.encode(Data(bytes), forKey: "message") }

    /// How many bytes the message takes on a tag.
    open var length: Int { bytes.count }

    private var bytes: [UInt8] {
        records.enumerated().flatMap { $1.bytes(isFirst: $0 == 0, isLast: $0 == records.count - 1) }
    }

    private static func records(in bytes: [UInt8]) -> [NFCNDEFPayload]? {
        var records: [NFCNDEFPayload] = [], rest = bytes[...], isUnfinished = false
        func take(_ count: Int) -> [UInt8]? {
            guard count >= 0, rest.count >= count else { return nil }
            defer { rest = rest.dropFirst(count) }
            return Array(rest.prefix(count))
        }
        func number(_ count: Int) -> Int? { take(count).map { $0.reduce(0) { $0 << 8 | Int($1) } } }
        while !rest.isEmpty {
            guard let head = number(1), let format = NFCTypeNameFormat(rawValue: UInt8(head & 0x07)), let kindLength = number(1),
                  let length = number(head & 0x10 != 0 ? 1 : 4), let nameLength = head & 0x08 != 0 ? number(1) : 0,
                  let kind = take(kindLength), let name = take(nameLength), let payload = take(length) else { return nil }
            if isUnfinished {
                guard format == .unchanged, let last = records.last else { return nil }
                last.payload += Data(payload)
            } else {
                records.append(NFCNDEFPayload(format: format, type: Data(kind), identifier: Data(name), payload: Data(payload)))
            }
            isUnfinished = head & 0x20 != 0
            if head & 0x40 != 0 { break }
        }
        return records.isEmpty || isUnfinished ? nil : records
    }
}

extension NSUserActivity {
    /// The message of the tag that opened the app. None ever does, and then it is one empty record.
    public var ndefMessagePayload: NFCNDEFMessage {
        NFCNDEFMessage(records: [NFCNDEFPayload(format: .empty, type: Data(), identifier: Data(), payload: Data())])
    }
}

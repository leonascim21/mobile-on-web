// A browser stand-in for Apple's ShazamKit. Shazam's catalog of songs can't be asked from a web page, so listening
// ends with no match and the error for that. An app's own catalog matches a signature that it holds, not a recording.
@_exported import AVFoundation
@_exported import Foundation
import Observation
@_exported import MusicKit

public let SHErrorDomain = "com.apple.ShazamKit"
public struct SHError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case invalidAudioFormat = 100, audioDiscontinuity = 101, signatureInvalid = 200, signatureDurationInvalid = 201, matchAttemptFailed = 202
        case customCatalogInvalid = 300, customCatalogInvalidURL = 301, mediaLibrarySyncFailed = 400, internalError = 500, mediaItemFetchFailed = 600
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? SHError)?.code == code }
    }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static var errorDomain: String { SHErrorDomain }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo.merging([NSLocalizedDescriptionKey: localizedDescription]) { first, _ in first } }
    public var localizedDescription: String {
        switch code {
        case .matchAttemptFailed: "Songs can’t be looked up."
        case .signatureInvalid, .signatureDurationInvalid: "The signature isn’t valid."
        case .customCatalogInvalid, .customCatalogInvalidURL: "The catalog can’t be read."
        default: "ShazamKit couldn’t do that."
        }
    }
    public static func == (a: SHError, b: SHError) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public static var invalidAudioFormat: Code { .invalidAudioFormat }
    public static var audioDiscontinuity: Code { .audioDiscontinuity }
    public static var signatureInvalid: Code { .signatureInvalid }
    public static var signatureDurationInvalid: Code { .signatureDurationInvalid }
    public static var matchAttemptFailed: Code { .matchAttemptFailed }
    public static var customCatalogInvalid: Code { .customCatalogInvalid }
    public static var customCatalogInvalidURL: Code { .customCatalogInvalidURL }
    public static var mediaLibrarySyncFailed: Code { .mediaLibrarySyncFailed }
    public static var internalError: Code { .internalError }
    public static var mediaItemFetchFailed: Code { .mediaItemFetchFailed }
}

// MARK: - Signatures

/// A number for some bytes that is the same in every visit, unlike a hash value.
private func folded(_ bytes: some Sequence<UInt8>) -> UInt64 {
    bytes.reduce(14695981039346656037) { ($0 ^ UInt64($1)) &* 1099511628211 }
}

open class SHSignature: NSObject, NSSecureCoding, NSCopying, @unchecked Sendable {
    public class var supportsSecureCoding: Bool { true }
    /// What a signature made here starts with, before its length in seconds.
    private static let mark = Data("signature:".utf8)
    open var dataRepresentation: Data { data }
    open var duration: TimeInterval { length }
    private let data: Data
    private let length: TimeInterval

    public init(dataRepresentation: Data) throws {
        guard !dataRepresentation.isEmpty else { throw SHError(.signatureInvalid) }
        data = dataRepresentation
        // The length of a signature that Apple's tools made can't be read.
        length = Self.length(in: dataRepresentation) ?? 0
        super.init()
    }
    public required init?(coder: NSCoder) {
        guard let data = coder.decodeObject(of: Data.self, forKey: "data"), !data.isEmpty else { return nil }
        self.data = data
        length = Self.length(in: data) ?? 0
        super.init()
    }
    init(length: TimeInterval, digest: UInt64) {
        self.length = length
        data = Self.mark + Data("\(length):\(digest)".utf8)
        super.init()
    }
    private static func length(in data: Data) -> TimeInterval? {
        guard data.starts(with: mark) else { return nil }
        return String(decoding: data.dropFirst(mark.count), as: UTF8.self).split(separator: ":").first.flatMap { Double($0) }
    }
    open func encode(with coder: NSCoder) { coder.encode(data, forKey: "data") }
    open func copy(with zone: NSZone? = nil) -> Any { self }

    public func slices(from start: TimeInterval, duration: TimeInterval, stride: TimeInterval? = nil) throws -> Slices {
        guard start >= 0, duration > 0, (stride ?? duration) > 0 else { throw SHError(.signatureDurationInvalid) }
        let digest = folded(data)
        return Slices(list: Swift.stride(from: start, to: length, by: stride ?? duration).map {
            SHSignature(length: min(duration, length - $0), digest: digest &+ UInt64($0 * 1000))
        })
    }
    public struct Slices: AsyncSequence, Sendable {
        public typealias Element = SHSignature
        let list: [SHSignature]
        public struct Iterator: AsyncIteratorProtocol {
            var rest: IndexingIterator<[SHSignature]>
            public mutating func next() async -> SHSignature? { rest.next() }
        }
        public func makeAsyncIterator() -> Iterator { Iterator(rest: list.makeIterator()) }
    }
}

open class SHSignatureGenerator: NSObject {
    private var length: TimeInterval = 0
    private var digest: UInt64 = 14695981039346656037

    open func append(_ buffer: AVAudioPCMBuffer, at time: AVAudioTime?) throws {
        guard buffer.format.sampleRate > 0 else { throw SHError(.invalidAudioFormat) }
        length += Double(buffer.frameLength) / buffer.format.sampleRate
        for sample in buffer._samples() { digest = (digest ^ UInt64(sample.bitPattern)) &* 1099511628211 }
    }
    open func signature() -> SHSignature { SHSignature(length: length, digest: digest) }

    @preconcurrency open class func generateSignature(from asset: AVAsset, completionHandler: @escaping @Sendable (SHSignature?, (any Error)?) -> Void) {
        let name = (asset as? AVURLAsset)?.url.absoluteString ?? ""
        let digest = folded(name.utf8)
        Task { @MainActor in
            let seconds = (try? await asset.load(.duration))?.seconds ?? 0
            guard seconds.isFinite, seconds > 0 else { return completionHandler(nil, SHError(.signatureInvalid)) }
            completionHandler(SHSignature(length: seconds, digest: digest), nil)
        }
    }
    open class func signature(from asset: AVAsset) async throws -> SHSignature {
        try await withCheckedThrowingContinuation { answer in
            generateSignature(from: asset) { signature, error in
                if let signature { answer.resume(returning: signature) } else { answer.resume(throwing: error ?? SHError(.signatureInvalid)) }
            }
        }
    }
}

// MARK: - Songs

public struct SHMediaItemProperty: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let shazamID = SHMediaItemProperty("sh_shazamID")
    public static let title = SHMediaItemProperty("sh_title")
    public static let subtitle = SHMediaItemProperty("sh_subtitle")
    public static let artist = SHMediaItemProperty("sh_artist")
    public static let webURL = SHMediaItemProperty("sh_webURL")
    public static let appleMusicID = SHMediaItemProperty("sh_appleMusicID")
    public static let appleMusicURL = SHMediaItemProperty("sh_appleMusicURL")
    public static let artworkURL = SHMediaItemProperty("sh_artworkURL")
    public static let videoURL = SHMediaItemProperty("sh_videoURL")
    public static let genres = SHMediaItemProperty("sh_genres")
    public static let explicitContent = SHMediaItemProperty("sh_explicitContent")
    public static let ISRC = SHMediaItemProperty("sh_ISRC")
    public static let matchOffset = SHMediaItemProperty("sh_matchOffset")
    public static let frequencySkew = SHMediaItemProperty("sh_frequencySkew")
    public static let confidence = SHMediaItemProperty("sh_confidence")
    public static let timeRanges = SHMediaItemProperty("sh_timeRanges")
    public static let frequencySkewRanges = SHMediaItemProperty("sh_frequencySkewRanges")
    public static let creationDate = SHMediaItemProperty("sh_creationDate")
}

open class SHMediaItem: NSObject, NSSecureCoding, NSCopying, Identifiable, @unchecked Sendable {
    public class var supportsSecureCoding: Bool { true }
    let properties: [SHMediaItemProperty: Any]
    public let id = UUID()

    init(all properties: [SHMediaItemProperty: Any]) {
        self.properties = properties
        super.init()
    }
    public convenience init(properties: [SHMediaItemProperty: Any]) { self.init(all: properties) }
    public required init?(coder: NSCoder) {
        guard let values = coder.decodeObject(forKey: "properties") as? [String: Any] else { return nil }
        properties = Dictionary(uniqueKeysWithValues: values.map { (SHMediaItemProperty($0.key), $0.value) })
        super.init()
    }
    open func encode(with coder: NSCoder) { coder.encode(Dictionary(uniqueKeysWithValues: properties.map { ($0.key.rawValue, $0.value) }), forKey: "properties") }
    open func copy(with zone: NSZone? = nil) -> Any { self }

    open var shazamID: String? { properties[.shazamID] as? String }
    open var title: String? { properties[.title] as? String }
    open var subtitle: String? { properties[.subtitle] as? String }
    open var artist: String? { properties[.artist] as? String }
    open var genres: [String] { properties[.genres] as? [String] ?? [] }
    open var appleMusicID: String? { properties[.appleMusicID] as? String }
    open var appleMusicURL: URL? { properties[.appleMusicURL] as? URL }
    open var webURL: URL? { properties[.webURL] as? URL }
    open var artworkURL: URL? { properties[.artworkURL] as? URL }
    open var videoURL: URL? { properties[.videoURL] as? URL }
    open var explicitContent: Bool { properties[.explicitContent] as? Bool ?? false }
    open var isrc: String? { properties[.ISRC] as? String }
    open var creationDate: Date? { properties[.creationDate] as? Date }
    public var timeRanges: [Range<TimeInterval>] { properties[.timeRanges] as? [Range<TimeInterval>] ?? [] }
    public var frequencySkewRanges: [Range<Float>] { properties[.frequencySkewRanges] as? [Range<Float>] ?? [] }
    /// None: Apple Music isn't available.
    public var songs: [Song] { [] }
    public subscript(key: SHMediaItemProperty) -> Any { properties[key] as Any }

    @preconcurrency open class func fetch(shazamID: String, completionHandler: @escaping @Sendable (SHMediaItem?, (any Error)?) -> Void) {
        DispatchQueue.main.async { completionHandler(nil, SHError(.mediaItemFetchFailed)) }
    }
    open class func fetch(shazamID: String) async throws -> SHMediaItem { throw SHError(.mediaItemFetchFailed) }
}

open class SHMatchedMediaItem: SHMediaItem, @unchecked Sendable {
    open var matchOffset: TimeInterval { properties[.matchOffset] as? TimeInterval ?? 0 }
    open var predictedCurrentMatchOffset: TimeInterval { matchOffset }
    open var frequencySkew: Float { properties[.frequencySkew] as? Float ?? 0 }
    open var confidence: Float { properties[.confidence] as? Float ?? 1 }
}

open class SHMatch: NSObject, NSSecureCoding, @unchecked Sendable {
    public class var supportsSecureCoding: Bool { true }
    public let mediaItems: [SHMatchedMediaItem]
    public let querySignature: SHSignature
    init(items: [SHMediaItem], signature: SHSignature) {
        mediaItems = items.map { SHMatchedMediaItem(all: $0.properties) }
        querySignature = signature
        super.init()
    }
    public required init?(coder: NSCoder) {
        guard let items = coder.decodeObject(forKey: "mediaItems") as? [SHMatchedMediaItem],
              let signature = coder.decodeObject(of: SHSignature.self, forKey: "querySignature") else { return nil }
        mediaItems = items
        querySignature = signature
        super.init()
    }
    open func encode(with coder: NSCoder) {
        coder.encode(mediaItems, forKey: "mediaItems")
        coder.encode(querySignature, forKey: "querySignature")
    }
}

// MARK: - Catalogs

open class SHCatalog: NSObject, @unchecked Sendable {
    override init() { super.init() }
    open var minimumQuerySignatureDuration: TimeInterval { 1 }
    open var maximumQuerySignatureDuration: TimeInterval { 12 }
}

open class SHCustomCatalog: SHCatalog, @unchecked Sendable {
    private struct Reference: Codable {
        let signature: Data
        var items: [[String: String]]
    }
    private var references: [(signature: Data, items: [SHMediaItem])] = []
    /// A catalog that Apple's tools made, as it came.
    private var original = Data()

    public override init() { super.init() }
    public init(dataRepresentation: Data) throws {
        super.init()
        try add(dataRepresentation)
    }
    open func addReferenceSignature(_ signature: SHSignature, representing mediaItems: [SHMediaItem]) throws {
        references.append((signature.dataRepresentation, mediaItems))
    }
    open func add(from customCatalogURL: URL) throws {
        guard let data = try? Data(contentsOf: customCatalogURL) else { throw SHError(.customCatalogInvalidURL) }
        try add(data)
    }
    open var dataRepresentation: Data {
        if references.isEmpty, !original.isEmpty { return original }
        // The texts of a song are kept; its other properties aren't.
        let list = references.map { reference in
            Reference(signature: reference.signature, items: reference.items.map { item in
                item.properties.reduce(into: [:]) { texts, property in
                    texts[property.key.rawValue] = property.value as? String ?? (property.value as? URL)?.absoluteString
                }
            })
        }
        return (try? JSONEncoder().encode(list)) ?? Data()
    }
    open func write(to destinationURL: URL) throws { try dataRepresentation.write(to: destinationURL) }

    private func add(_ data: Data) throws {
        guard !data.isEmpty else { throw SHError(.customCatalogInvalid) }
        guard let list = try? JSONDecoder().decode([Reference].self, from: data) else { return original = data }
        references += list.map { reference in
            (reference.signature, reference.items.map { texts in
                SHMediaItem(all: Dictionary(uniqueKeysWithValues: texts.map { name, text in
                    (SHMediaItemProperty(name), (name.hasSuffix("URL") ? URL(string: text) : nil) as Any? ?? text)
                }))
            })
        }
    }
    func match(_ signature: SHSignature) -> SHMatch? {
        references.first { $0.signature == signature.dataRepresentation }.map { SHMatch(items: $0.items, signature: signature) }
    }
}

// MARK: - Matching

public protocol SHSessionDelegate: NSObjectProtocol {
    func session(_ session: SHSession, didFind match: SHMatch)
    func session(_ session: SHSession, didNotFindMatchFor signature: SHSignature, error: (any Error)?)
}
extension SHSessionDelegate {
    public func session(_ session: SHSession, didFind match: SHMatch) {}
    public func session(_ session: SHSession, didNotFindMatchFor signature: SHSignature, error: (any Error)?) {}
}

open class SHSession: NSObject, @unchecked Sendable {
    public let catalog: SHCatalog
    open weak var delegate: (any SHSessionDelegate)?
    private var heard = SHSignatureGenerator()
    private var listeners: [UUID: AsyncStream<Result>.Continuation] = [:]

    @frozen
    public enum Result: Sendable { case match(SHMatch), noMatch(SHSignature), error(any Error, SHSignature) }

    public override convenience init() { self.init(catalog: SHCatalog()) }
    public init(catalog: SHCatalog) {
        self.catalog = catalog
        super.init()
    }

    open func match(_ signature: SHSignature) {
        DispatchQueue.main.async { self.tell(self.look(for: signature)) }
    }
    /// Listens for some seconds, as a phone does, and then says that nothing was found.
    open func matchStreamingBuffer(_ buffer: AVAudioPCMBuffer, at time: AVAudioTime?) {
        guard (try? heard.append(buffer, at: time)) != nil else { return }
        let signature = heard.signature()
        guard signature.duration >= 3 else { return }
        heard = SHSignatureGenerator()
        match(signature)
    }
    public func result(from signature: SHSignature) async -> Result { look(for: signature) }

    func look(for signature: SHSignature) -> Result {
        guard let own = catalog as? SHCustomCatalog else { return .error(SHError(.matchAttemptFailed), signature) }
        return own.match(signature).map { .match($0) } ?? .noMatch(signature)
    }
    private func tell(_ result: Result) {
        listeners.values.forEach { $0.yield(result) }
        switch result {
        case .match(let match): delegate?.session(self, didFind: match)
        case .noMatch(let signature): delegate?.session(self, didNotFindMatchFor: signature, error: nil)
        case .error(let error, let signature): delegate?.session(self, didNotFindMatchFor: signature, error: error)
        }
    }

    public var results: Results {
        Results {
            let id = UUID()
            var values = AsyncStream<Result> { continuation in
                self.listeners[id] = continuation
                continuation.onTermination = { _ in self.listeners[id] = nil }
            }.makeAsyncIterator()
            return { await values.next() }
        }
    }
    public struct Results: AsyncSequence, @unchecked Sendable {
        public typealias Element = SHSession.Result
        let start: () -> () async -> SHSession.Result?
        public struct Iterator: AsyncIteratorProtocol {
            let following: () async -> SHSession.Result?
            public mutating func next() async -> SHSession.Result? { await following() }
        }
        public func makeAsyncIterator() -> Iterator { Iterator(following: start()) }
    }
}

/// Listens by itself on a phone. Here it doesn't ask for the microphone, and finds nothing after some seconds.
public final class SHManagedSession: Observable, @unchecked Sendable {
    @frozen
    public enum State: Hashable, Sendable { case idle, prerecording, matching }

    private let session: SHSession
    private let registrar = ObservationRegistrar()
    private var current = State.idle
    private var listening: Task<Void, any Error>?

    public init() { session = SHSession() }
    public init(catalog: SHCatalog) { session = SHSession(catalog: catalog) }
    @MainActor public var state: State {
        registrar.access(self, keyPath: \.state)
        return current
    }
    @MainActor private func become(_ state: State) { registrar.withMutation(of: self, keyPath: \.state) { current = state } }

    public func prepare() async { await become(.prerecording) }
    public func cancel() { listening?.cancel() }
    public func result() async -> SHSession.Result {
        await become(.matching)
        let task = Task { try await Task.sleep(nanoseconds: 3_000_000_000) }
        listening = task
        await withTaskCancellationHandler { _ = try? await task.value } onCancel: { task.cancel() }
        await become(.idle)
        return session.look(for: SHSignature(length: 3, digest: 0))
    }
    public var results: SHSession.Results {
        SHSession.Results {
            {
                let result = await self.result()
                return Task.isCancelled || self.listening?.isCancelled ?? false ? nil : result
            }
        }
    }
}

// MARK: - The library, which lasts as long as the demo is open

public final class SHLibrary: Observable, @unchecked Sendable {
    public static let `default` = SHLibrary()
    private let registrar = ObservationRegistrar()
    private var list: [SHMediaItem] = []
    @MainActor public var items: [SHMediaItem] {
        registrar.access(self, keyPath: \.items)
        return list
    }
    @MainActor private func change(_ list: [SHMediaItem]) { registrar.withMutation(of: self, keyPath: \.items) { self.list = list } }
    public func addItems(_ items: [SHMediaItem]) async throws { await change(items + list) }
    public func removeItems(_ items: [SHMediaItem]) async throws { await change(list.filter { item in !items.contains { $0 === item } }) }
}

open class SHMediaLibrary: NSObject, @unchecked Sendable {
    private static let shared = SHMediaLibrary()
    open class var `default`: SHMediaLibrary { shared }
    @preconcurrency open func add(_ mediaItems: [SHMediaItem], completionHandler: @escaping @Sendable ((any Error)?) -> Void) {
        Task { @MainActor in
            try? await SHLibrary.default.addItems(mediaItems)
            completionHandler(nil)
        }
    }
    open func add(_ mediaItems: [SHMediaItem]) async throws { try await SHLibrary.default.addItems(mediaItems) }
}

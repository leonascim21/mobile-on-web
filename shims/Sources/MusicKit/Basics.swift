// What MusicKit's items are made of, and how they are read from the JSON of Apple Music's API.
import CoreGraphics
import Foundation

@frozen
public struct MusicItemID: RawRepresentable, Codable, Hashable, ExpressibleByStringLiteral, CustomStringConvertible, Sendable {
    public var rawValue: String
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(stringLiteral value: String) { rawValue = value }
    public var description: String { rawValue }
}

public protocol MusicItem: Sendable { var id: MusicItemID { get } }
public protocol MusicPropertyContainer {
    func with(_ properties: [PartialMusicAsyncProperty<Self>]) async throws -> Self
    func with(_ properties: [PartialMusicAsyncProperty<Self>], preferredSource: MusicPropertySource) async throws -> Self
    func with(_ properties: PartialMusicAsyncProperty<Self>..., preferredSource: MusicPropertySource) async throws -> Self
}
extension MusicPropertyContainer {
    public func with(_ properties: [PartialMusicAsyncProperty<Self>]) async throws -> Self { throw MusicTokenRequestError.permissionDenied }
    public func with(_ properties: [PartialMusicAsyncProperty<Self>], preferredSource: MusicPropertySource) async throws -> Self { try await with(properties) }
    public func with(_ properties: PartialMusicAsyncProperty<Self>..., preferredSource: MusicPropertySource) async throws -> Self { try await with(properties) }
}
public protocol FilterableMusicItem: MusicItem { associatedtype FilterType }
public protocol PlayableMusicItem: MusicItem { var playParameters: PlayParameters? { get } }
public protocol PickableMusicItem: MusicItem, Codable, Hashable {}
public protocol MusicCatalogSearchable: MusicItem {}
public protocol MusicCatalogChartRequestable: MusicItem {}
public protocol MusicCatalogTopLevelResourceRequesting: MusicItem {}
public protocol MusicLibraryAddable: MusicItem {}
public protocol MusicLibrarySearchable: MusicItem {}
public protocol MusicLibrarySectionRequestable: Identifiable {}
public protocol MusicPersonalRecommendationItem: MusicItem {}
public protocol MusicPlaylistAddable: MusicItem {}
public protocol MusicRecentlyPlayedRequestable: MusicItem {}
public protocol MusicLibraryRequestable: MusicItem {
    associatedtype LibraryFilter
    associatedtype LibrarySortProperties
}

public enum MusicPropertySource: Codable, CaseIterable, Hashable, Sendable { case catalog, library }
public class AnyMusicProperty: Hashable, @unchecked Sendable {
    let name: String
    init(_ name: String) { self.name = name }
    public static func == (a: AnyMusicProperty, b: AnyMusicProperty) -> Bool { type(of: a) == type(of: b) && a.name == b.name }
    public func hash(into hasher: inout Hasher) { hasher.combine(name) }
}
public class PartialMusicProperty<Root>: AnyMusicProperty, @unchecked Sendable {}
public class PartialMusicAsyncProperty<Root>: PartialMusicProperty<Root>, @unchecked Sendable {}
public class MusicAttributeProperty<Root, Value>: PartialMusicProperty<Root>, @unchecked Sendable {}
public class MusicExtendedAttributeProperty<Root, Value>: PartialMusicAsyncProperty<Root>, @unchecked Sendable {}
public class MusicRelationshipProperty<Root, RelatedMusicItemType>: PartialMusicAsyncProperty<Root>, @unchecked Sendable where RelatedMusicItemType: MusicItem, RelatedMusicItemType: Decodable {}

// MARK: - Collections

public struct MusicItemCollection<MusicItemType: MusicItem>: RandomAccessCollection, ExpressibleByArrayLiteral, Sendable, CustomStringConvertible, CustomDebugStringConvertible {
    private var items: [MusicItemType]
    public let title: String?

    public init<S: Sequence>(_ elements: S) where S.Element == MusicItemType {
        items = Array(elements)
        title = nil
    }
    public init(arrayLiteral elements: MusicItemType...) { self.init(elements) }

    public var startIndex: Int { items.startIndex }
    public var endIndex: Int { items.endIndex }
    public subscript(position: Int) -> MusicItemType { items[position] }
    public static func += (collection: inout Self, nextBatchCollection: Self) { collection.items += nextBatchCollection.items }

    /// The rest of a list is on Apple's server, which can't be asked.
    public var hasNextBatch: Bool { false }
    public func nextBatch(limit: Int? = nil) async throws -> MusicItemCollection? { nil }
    public var description: String { "MusicItemCollection<\(MusicItemType.self)>(\(items))" }
    public var debugDescription: String { description }
}
extension MusicItemCollection: Equatable where MusicItemType: Equatable {}
extension MusicItemCollection: Hashable where MusicItemType: Hashable {}
private enum CollectionKey: String, CodingKey { case data, title }
extension MusicItemCollection: Decodable where MusicItemType: Decodable {
    public init(from decoder: any Decoder) throws {
        if let values = try? decoder.container(keyedBy: CollectionKey.self) {
            items = try values.decode([MusicItemType].self, forKey: .data)
            title = try values.decodeIfPresent(String.self, forKey: .title)
        } else {
            items = try [MusicItemType](from: decoder)
            title = nil
        }
    }
}
extension MusicItemCollection: Encodable where MusicItemType: Encodable {
    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: CollectionKey.self)
        try values.encode(items, forKey: .data)
        try values.encodeIfPresent(title, forKey: .title)
    }
}

// MARK: - Details

public struct Artwork: Codable, Hashable, Sendable, CustomStringConvertible, CustomDebugStringConvertible {
    public let maximumWidth: Int
    public let maximumHeight: Int
    public let alternateText: String?
    let template: String?
    let colors: [String: String]
    public var backgroundColor: CGColor? { color("bgColor") }
    public var primaryTextColor: CGColor? { color("textColor1") }
    public var secondaryTextColor: CGColor? { color("textColor2") }
    public var tertiaryTextColor: CGColor? { color("textColor3") }
    public var quaternaryTextColor: CGColor? { color("textColor4") }

    public func url(width: Int, height: Int) -> URL? {
        template.flatMap { URL(string: $0.replacingOccurrences(of: "{w}", with: "\(width)").replacingOccurrences(of: "{h}", with: "\(height)").replacingOccurrences(of: "{f}", with: "jpg")) }
    }
    private func color(_ name: String) -> CGColor? {
        guard let text = colors[name], let value = UInt32(text, radix: 16) else { return nil }
        return CGColor(red: Double(value >> 16 & 255) / 255, green: Double(value >> 8 & 255) / 255, blue: Double(value & 255) / 255, alpha: 1)
    }

    init(_ value: JSON) {
        template = value["url"]?.string
        maximumWidth = value["width"]?.number.map { Int($0) } ?? 0
        maximumHeight = value["height"]?.number.map { Int($0) } ?? 0
        alternateText = value["alternateText"]?.string
        colors = ["bgColor", "textColor1", "textColor2", "textColor3", "textColor4"].reduce(into: [:]) { $0[$1] = value[$1]?.string }
    }
    public init(from decoder: any Decoder) throws { self.init(try JSON(from: decoder)) }
    public func encode(to encoder: any Encoder) throws {
        var values = colors.mapValues { JSON.string($0) }
        values["url"] = template.map { .string($0) }
        values["width"] = .number(Double(maximumWidth))
        values["height"] = .number(Double(maximumHeight))
        values["alternateText"] = alternateText.map { .string($0) }
        try JSON.object(values).encode(to: encoder)
    }
    public var description: String { "Artwork(\(maximumWidth)×\(maximumHeight))" }
    public var debugDescription: String { description }
}

public struct EditorialNotes: Codable, Hashable, Sendable, CustomStringConvertible, CustomDebugStringConvertible {
    public let name: String?
    public let short: String?
    public let standard: String?
    public let tagline: String?
    init(_ value: JSON) {
        name = value["name"]?.string
        short = value["short"]?.string
        standard = value["standard"]?.string
        tagline = value["tagline"]?.string
    }
    public var description: String { "EditorialNotes(\(short ?? standard ?? ""))" }
    public var debugDescription: String { description }
}

public struct PlayParameters: Codable, Hashable, Sendable {
    let value: JSON
    init(_ value: JSON) { self.value = value }
    public init(from decoder: any Decoder) throws { value = try JSON(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try value.encode(to: encoder) }
}

public struct PreviewAsset: Codable, Hashable, Sendable, CustomStringConvertible, CustomDebugStringConvertible {
    public let artwork: Artwork?
    public let hlsURL: URL?
    public let url: URL?
    private enum CodingKeys: String, CodingKey { case artwork, hlsURL = "hlsUrl", url }
    init(_ value: JSON) {
        artwork = value["artwork"].map(Artwork.init)
        hlsURL = value["hlsUrl"]?.string.flatMap { URL(string: $0) }
        url = value["url"]?.string.flatMap { URL(string: $0) }
    }
    public var description: String { "PreviewAsset(\(url?.absoluteString ?? ""))" }
    public var debugDescription: String { description }
}

public enum AudioVariant: String, Codable, CaseIterable, Hashable, Sendable, CustomStringConvertible {
    case dolbyAtmos = "dolby-atmos", dolbyAudio = "dolby-audio", highResolutionLossless = "hi-res-lossless", lossless, lossyStereo = "lossy-stereo", spatialAudio = "spatial"
    public var description: String { rawValue }
}
public enum ContentRating: Codable, Hashable, Sendable {
    case clean, explicit
    init?(stored: String) {
        switch stored {
        case "clean": self = .clean
        case "explicit": self = .explicit
        default: return nil
        }
    }
}

// MARK: - Reading

indirect enum JSON: Codable, Hashable, Sendable {
    case null, bool(Bool), number(Double), string(String), array([JSON]), object([String: JSON])

    subscript(name: String) -> JSON? { if case .object(let values) = self { values[name] } else { nil } }
    var string: String? { if case .string(let value) = self { value } else { nil } }
    var number: Double? { if case .number(let value) = self { value } else { nil } }
    var bool: Bool? { if case .bool(let value) = self { value } else { nil } }
    var array: [JSON]? { if case .array(let value) = self { value } else { nil } }

    init(from decoder: any Decoder) throws {
        let value = try decoder.singleValueContainer()
        if value.decodeNil() { self = .null }
        else if let bool = try? value.decode(Bool.self) { self = .bool(bool) }
        else if let number = try? value.decode(Double.self) { self = .number(number) }
        else if let string = try? value.decode(String.self) { self = .string(string) }
        else if let array = try? value.decode([JSON].self) { self = .array(array) }
        else { self = .object(try value.decode([String: JSON].self)) }
    }
    func encode(to encoder: any Encoder) throws {
        var value = encoder.singleValueContainer()
        switch self {
        case .null: try value.encodeNil()
        case .bool(let bool): try value.encode(bool)
        case .number(let number): try value.encode(number)
        case .string(let string): try value.encode(string)
        case .array(let array): try value.encode(array)
        case .object(let object): try value.encode(object)
        }
    }
}

/// An item as Apple Music's API writes it: `{"id", "type", "attributes": {…}, "relationships": {…}}`.
struct Fields: Codable, Hashable, Sendable {
    var id: String
    var type: String
    var value: JSON
    /// The kind of the item, the same for the catalog and the library.
    var kind: String { type.hasPrefix("library-") ? String(type.dropFirst(8)) : type }

    init?(_ value: JSON) {
        guard let id = value["id"]?.string else { return nil }
        self.id = id
        type = value["type"]?.string ?? ""
        self.value = value
    }
    init(from decoder: any Decoder) throws {
        guard let fields = Fields(try JSON(from: decoder)) else {
            throw DecodingError.dataCorrupted(.init(codingPath: decoder.codingPath, debugDescription: "A music item has no id."))
        }
        self = fields
    }
    func encode(to encoder: any Encoder) throws { try value.encode(to: encoder) }

    private func attribute(_ name: String) -> JSON? { value["attributes"]?[name] }
    func string(_ name: String) -> String? { attribute(name)?.string }
    func number(_ name: String) -> Double? { attribute(name)?.number }
    func bool(_ name: String) -> Bool? { attribute(name)?.bool }
    func strings(_ name: String) -> [String]? { attribute(name)?.array?.compactMap(\.string) }
    func url(_ name: String) -> URL? { string(name).flatMap { URL(string: $0) } }
    func notes(_ name: String) -> EditorialNotes? { attribute(name).map(EditorialNotes.init) }
    var artwork: Artwork? { attribute("artwork").map(Artwork.init) }
    var playParameters: PlayParameters? { attribute("playParams").map(PlayParameters.init) }
    var audioVariants: [AudioVariant]? { strings("audioVariants")?.compactMap(AudioVariant.init) }
    var previews: [PreviewAsset]? { attribute("previews")?.array?.map(PreviewAsset.init) }

    /// A day ("2024-05-31"), a year ("2024"), or a full time.
    func date(_ name: String) -> Date? {
        guard let text = string(name) else { return nil }
        if text.contains("T") { return ISO8601DateFormatter().date(from: text) }
        let parts = text.split(separator: "-").compactMap { Int($0) }
        guard let year = parts.first else { return nil }
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
        return calendar.date(from: DateComponents(year: year, month: parts.count > 1 ? parts[1] : 1, day: parts.count > 2 ? parts[2] : 1))
    }
    func items<Item: _MusicKitItem>(_ name: String) -> MusicItemCollection<Item>? {
        let list = value["relationships"]?[name]?["data"] ?? value["views"]?[name]?["data"]
        return (list?.array).map { MusicItemCollection($0.compactMap { Fields($0).map(Item.init(fields:)) }) }
    }
}

protocol _MusicKitItem: MusicItem {
    var fields: Fields { get }
    init(fields: Fields)
}

// MusicKit's requests. Without access to Apple Music each throws the error for that.
import Foundation

private func denied<Answer>() async throws -> Answer {
    await Task.yield()
    throw MusicTokenRequestError.permissionDenied
}
private typealias Kinds = [ObjectIdentifier]

// MARK: - Any address of the API

public struct MusicDataRequest: Hashable, Sendable {
    public let urlRequest: URLRequest
    public init(urlRequest: URLRequest) { self.urlRequest = urlRequest }
    public func response() async throws -> MusicDataResponse { try await denied() }
    public static var currentCountryCode: String { get async throws { try await denied() } }
    nonisolated(unsafe) public static var tokenProvider: any MusicUserTokenProvider & MusicDeveloperTokenProvider = DefaultMusicTokenProvider()

    public struct Error: Swift.Error, Sendable, CustomStringConvertible {
        public enum Source: Hashable, Sendable { case parameter(String) }
        public let status: Int
        public let code: Int
        public let title: String
        public let detailText: String
        public let id: String
        public let source: Source?
        public let originalResponse: MusicDataResponse
        public var description: String { "\(title): \(detailText)" }
    }
}
public struct MusicDataResponse: Hashable, @unchecked Sendable {
    public let data: Data
    public let urlResponse: HTTPURLResponse
}

// MARK: - The catalog

public struct MusicCatalogSearchRequest: Hashable, @unchecked Sendable {
    public let term: String
    public let types: [any MusicCatalogSearchable.Type]
    public var includeTopResults = false
    public var limit: Int?
    public var offset: Int?
    public init(term: String, types: [any MusicCatalogSearchable.Type]) {
        self.term = term
        self.types = types
    }
    public func response() async throws -> MusicCatalogSearchResponse { try await denied() }
    public static func == (a: Self, b: Self) -> Bool { a.term == b.term && a.types.map { ObjectIdentifier($0) } == b.types.map { ObjectIdentifier($0) } && a.limit == b.limit && a.offset == b.offset && a.includeTopResults == b.includeTopResults }
    public func hash(into hasher: inout Hasher) { hasher.combine(term) }
}
public struct MusicCatalogSearchResponse: Codable, Hashable, Sendable {
    public let albums: MusicItemCollection<Album>
    public let artists: MusicItemCollection<Artist>
    public let curators: MusicItemCollection<Curator>
    public let musicVideos: MusicItemCollection<MusicVideo>
    public let playlists: MusicItemCollection<Playlist>
    public let radioShows: MusicItemCollection<RadioShow>
    public let recordLabels: MusicItemCollection<RecordLabel>
    public let songs: MusicItemCollection<Song>
    public let stations: MusicItemCollection<Station>
    public let topResults: MusicItemCollection<TopResult>

    public enum TopResult: MusicItem, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
        case album(Album), artist(Artist), curator(Curator), musicVideo(MusicVideo), playlist(Playlist), radioShow(RadioShow), recordLabel(RecordLabel), song(Song), station(Station)

        var fields: Fields {
            switch self {
            case .album(let item): item.fields
            case .artist(let item): item.fields
            case .curator(let item): item.fields
            case .musicVideo(let item): item.fields
            case .playlist(let item): item.fields
            case .radioShow(let item): item.fields
            case .recordLabel(let item): item.fields
            case .song(let item): item.fields
            case .station(let item): item.fields
            }
        }
        init?(any fields: Fields) {
            switch fields.kind {
            case Album.type: self = .album(Album(fields: fields))
            case Artist.type: self = .artist(Artist(fields: fields))
            case Curator.type: self = .curator(Curator(fields: fields))
            case MusicVideo.type: self = .musicVideo(MusicVideo(fields: fields))
            case Playlist.type: self = .playlist(Playlist(fields: fields))
            case RadioShow.type: self = .radioShow(RadioShow(fields: fields))
            case RecordLabel.type: self = .recordLabel(RecordLabel(fields: fields))
            case Song.type: self = .song(Song(fields: fields))
            case Station.type: self = .station(Station(fields: fields))
            default: return nil
            }
        }
        init(fields: Fields) { self = Self(any: fields) ?? .station(Station(fields: fields)) }
        public var id: MusicItemID { MusicItemID(fields.id) }
        public var artwork: Artwork? { fields.artwork }
        public var title: String { fields.string("name") ?? "" }
        public init(from decoder: any Decoder) throws { self.init(fields: try Fields(from: decoder)) }
        public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
        public var description: String { "TopResult(id: \"\(id)\", title: \"\(title)\")" }
        public var debugDescription: String { description }
    }
}

public struct MusicCatalogSearchSuggestionsRequest: Sendable {
    public let term: String
    public let typesForTopResults: [any MusicCatalogSearchable.Type]
    public var limit: Int?
    public init(term: String, includingTopResultsOfTypes types: [any MusicCatalogSearchable.Type] = []) {
        self.term = term
        typesForTopResults = types
    }
    public func response() async throws -> MusicCatalogSearchSuggestionsResponse { try await denied() }
}
public struct MusicCatalogSearchSuggestionsResponse: Codable, Hashable, Sendable {
    public typealias TopResult = MusicCatalogSearchResponse.TopResult
    public struct Suggestion: Codable, Hashable, Identifiable, Sendable {
        public let displayTerm: String
        public let searchTerm: String
        public var id: String { searchTerm }
    }
    public let suggestions: [Suggestion]
    public let topResults: MusicItemCollection<TopResult>
}

public struct MusicCatalogResourceRequest<MusicItemType: MusicItem & Decodable>: Sendable {
    public var limit: Int?
    public var options: [MusicCatalogResourceRequestOption] = []
    public var properties: [PartialMusicAsyncProperty<MusicItemType>] = []
    public init() where MusicItemType: MusicCatalogTopLevelResourceRequesting {}
    public init<Value>(matching keyPath: KeyPath<MusicItemType.FilterType, Value>, equalTo value: Value) where MusicItemType: FilterableMusicItem {}
    public init<Value>(matching keyPath: KeyPath<MusicItemType.FilterType, Value>, memberOf values: [Value]) where MusicItemType: FilterableMusicItem {}
    public func response() async throws -> MusicCatalogResourceResponse<MusicItemType> { try await denied() }
}
public struct MusicCatalogResourceRequestOption: Hashable, Sendable {
    let name: String
    public static let findEquivalents = MusicCatalogResourceRequestOption(name: "findEquivalents")
}
public struct MusicCatalogResourceResponse<MusicItemType: MusicItem & Decodable>: Sendable {
    public let items: MusicItemCollection<MusicItemType>
    public func item(for id: MusicItemID) -> MusicItemType? { items.first { $0.id == id } }
}
extension MusicCatalogResourceResponse: Equatable where MusicItemType: Equatable {}
extension MusicCatalogResourceResponse: Hashable where MusicItemType: Hashable {}
extension MusicCatalogResourceResponse: Decodable {}
extension MusicCatalogResourceResponse: Encodable where MusicItemType: Encodable {}

public enum MusicCatalogChartKind: Codable, CaseIterable, Hashable, Sendable { case mostPlayed, cityTop, dailyGlobalTop }
public struct MusicCatalogChart<MusicItemType: MusicCatalogChartRequestable>: Identifiable, Sendable {
    public let id: String
    public let title: String
    public let kind: MusicCatalogChartKind
    public let items: MusicItemCollection<MusicItemType>
}
extension MusicCatalogChart: Equatable where MusicItemType: Equatable {}
extension MusicCatalogChart: Hashable where MusicItemType: Hashable {}
extension MusicCatalogChart: Decodable where MusicItemType: Decodable {}
extension MusicCatalogChart: Encodable where MusicItemType: Encodable {}
public struct MusicCatalogChartsRequest: Hashable, Sendable {
    public let genre: Genre?
    public let kinds: [MusicCatalogChartKind]
    public let types: [any MusicCatalogChartRequestable.Type]
    public var limit: Int?
    public var offset: Int?
    public init(genre: Genre? = nil, kinds: [MusicCatalogChartKind] = [.mostPlayed], types: [any MusicCatalogChartRequestable.Type]) {
        self.genre = genre
        self.kinds = kinds
        self.types = types
    }
    public func response() async throws -> MusicCatalogChartsResponse { try await denied() }

    public static func == (a: Self, b: Self) -> Bool {
        a.genre == b.genre && a.kinds == b.kinds && a.limit == b.limit && a.offset == b.offset && a.types.map { ObjectIdentifier($0) } == b.types.map { ObjectIdentifier($0) }
    }
    public func hash(into hasher: inout Hasher) {
        hasher.combine(genre)
        hasher.combine(kinds)
        hasher.combine(types.map { ObjectIdentifier($0) })
        hasher.combine(limit)
        hasher.combine(offset)
    }
}
public struct MusicCatalogChartsResponse: Codable, Hashable, Sendable {
    public let albumCharts: [MusicCatalogChart<Album>]
    public let musicVideoCharts: [MusicCatalogChart<MusicVideo>]
    public let playlistCharts: [MusicCatalogChart<Playlist>]
    public let songCharts: [MusicCatalogChart<Song>]
}

// MARK: - The library

public protocol MusicLibraryRequestFilterValueEquatable {}
public protocol MusicLibraryRequestFilterValueMembershipComparable {}
extension String: MusicLibraryRequestFilterValueEquatable, MusicLibraryRequestFilterValueMembershipComparable {}
extension Bool: MusicLibraryRequestFilterValueEquatable {}
extension Int: MusicLibraryRequestFilterValueEquatable, MusicLibraryRequestFilterValueMembershipComparable {}
extension Date: MusicLibraryRequestFilterValueEquatable, MusicLibraryRequestFilterValueMembershipComparable {}
extension MusicItemID: MusicLibraryRequestFilterValueEquatable, MusicLibraryRequestFilterValueMembershipComparable {}

public struct MusicLibraryRequest<MusicItemType: MusicLibraryRequestable>: Sendable {
    public var limit = 0
    public var offset = 0
    public var includeOnlyDownloadedContent = false
    public init() {}
    public func response() async throws -> MusicLibraryResponse<MusicItemType> { try await denied() }
    public mutating func filter(text: String) {}
    public mutating func filter(matching keyPath: KeyPath<MusicItemType.LibraryFilter, String>, contains text: String) {}
    public mutating func filter(matching keyPath: KeyPath<MusicItemType.LibraryFilter, String?>, contains text: String) {}
    public mutating func filter<Related: MusicItem>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, MusicItemCollection<Related>?>, contains relatedItem: Related) {}
    public mutating func filter<Value: MusicLibraryRequestFilterValueEquatable>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, Value>, equalTo value: Value) {}
    public mutating func filter<Value: MusicLibraryRequestFilterValueEquatable>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, Value?>, equalTo value: Value?) {}
    public mutating func filter<Value: MusicLibraryRequestFilterValueMembershipComparable>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, Value>, memberOf values: [Value]) {}
    public mutating func filter<Value: MusicLibraryRequestFilterValueMembershipComparable>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, Value?>, memberOf values: [Value?]) {}
    public mutating func sort<Value>(by keyPath: KeyPath<MusicItemType.LibrarySortProperties, Value>, ascending: Bool) {}
}
public struct MusicLibraryResponse<MusicItemType: MusicItem>: Sendable { public let items: MusicItemCollection<MusicItemType> }
extension MusicLibraryResponse: Equatable where MusicItemType: Equatable {}
extension MusicLibraryResponse: Hashable where MusicItemType: Hashable {}

@dynamicMemberLookup
public struct MusicLibrarySection<SectionType: MusicLibrarySectionRequestable, MusicItemType: MusicItem>: Identifiable {
    let section: SectionType
    public let items: MusicItemCollection<MusicItemType>
    public var id: SectionType.ID { section.id }
    public subscript<T>(dynamicMember keyPath: KeyPath<SectionType, T>) -> T { section[keyPath: keyPath] }
}
extension MusicLibrarySection: Sendable where SectionType: Sendable {}
extension MusicLibrarySection: Equatable where SectionType: Equatable, MusicItemType: Equatable {}
extension MusicLibrarySection: Hashable where SectionType: Hashable, MusicItemType: Hashable {}
public struct MusicLibrarySectionedRequest<SectionType: MusicLibrarySectionRequestable, MusicItemType: MusicLibraryRequestable>: Sendable {
    public var limit = 0
    public var offset = 0
    public var includeOnlyDownloadedContent = false
    public init() {}
    public func response() async throws -> MusicLibrarySectionedResponse<SectionType, MusicItemType> { try await denied() }
    public mutating func filterItems(text: String) {}
    public mutating func filterItems(matching keyPath: KeyPath<MusicItemType.LibraryFilter, String>, contains text: String) {}
    public mutating func filterItems(matching keyPath: KeyPath<MusicItemType.LibraryFilter, String?>, contains text: String) {}
    public mutating func filterItems<Related: MusicItem>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, MusicItemCollection<Related>?>, contains relatedItem: Related) {}
    public mutating func filterItems<Value: MusicLibraryRequestFilterValueEquatable>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, Value>, equalTo value: Value) {}
    public mutating func filterItems<Value: MusicLibraryRequestFilterValueEquatable>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, Value?>, equalTo value: Value?) {}
    public mutating func filterItems<Value: MusicLibraryRequestFilterValueMembershipComparable>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, Value>, memberOf values: [Value]) {}
    public mutating func filterItems<Value: MusicLibraryRequestFilterValueMembershipComparable>(matching keyPath: KeyPath<MusicItemType.LibraryFilter, Value?>, memberOf values: [Value?]) {}
    public mutating func filterSections(text: String) where SectionType: MusicLibraryRequestable {}
    public mutating func filterSections(matching keyPath: KeyPath<SectionType.LibraryFilter, String>, contains text: String) where SectionType: MusicLibraryRequestable {}
    public mutating func filterSections(matching keyPath: KeyPath<SectionType.LibraryFilter, String?>, contains text: String) where SectionType: MusicLibraryRequestable {}
    public mutating func filterSections<Value: MusicLibraryRequestFilterValueEquatable>(matching keyPath: KeyPath<SectionType.LibraryFilter, Value>, equalTo value: Value) where SectionType: MusicLibraryRequestable {}
    public mutating func filterSections<Value: MusicLibraryRequestFilterValueEquatable>(matching keyPath: KeyPath<SectionType.LibraryFilter, Value?>, equalTo value: Value?) where SectionType: MusicLibraryRequestable {}
    public mutating func filterSections<Value: MusicLibraryRequestFilterValueMembershipComparable>(matching keyPath: KeyPath<SectionType.LibraryFilter, Value>, memberOf values: [Value]) where SectionType: MusicLibraryRequestable {}
    public mutating func filterSections<Value: MusicLibraryRequestFilterValueMembershipComparable>(matching keyPath: KeyPath<SectionType.LibraryFilter, Value?>, memberOf values: [Value?]) where SectionType: MusicLibraryRequestable {}
    public mutating func sortItems<Value>(by keyPath: KeyPath<MusicItemType.LibrarySortProperties, Value>, ascending: Bool) {}
    public mutating func sortSections<Value>(by keyPath: KeyPath<SectionType.LibrarySortProperties, Value>, ascending: Bool) where SectionType: MusicLibraryRequestable {}
}
public struct MusicLibrarySectionedResponse<SectionType: MusicLibrarySectionRequestable, MusicItemType: MusicItem> { public let sections: [MusicLibrarySection<SectionType, MusicItemType>] }
extension MusicLibrarySectionedResponse: Sendable where SectionType: Sendable {}
public struct TitledSection: MusicLibrarySectionRequestable, Hashable, Sendable {
    public let title: String
    public var id: MusicItemID { MusicItemID(title) }
}

public struct MusicLibrarySearchRequest: Hashable, @unchecked Sendable {
    public let term: String
    public let types: [any MusicLibrarySearchable.Type]
    public var includeTopResults = false
    public var limit = 25
    public init(term: String, types: [any MusicLibrarySearchable.Type]) {
        self.term = term
        self.types = types
    }
    public func response() async throws -> MusicLibrarySearchResponse { try await denied() }
    public static func == (a: Self, b: Self) -> Bool { a.term == b.term && a.types.map { ObjectIdentifier($0) } == b.types.map { ObjectIdentifier($0) } && a.limit == b.limit && a.includeTopResults == b.includeTopResults }
    public func hash(into hasher: inout Hasher) { hasher.combine(term) }
}
public struct MusicLibrarySearchResponse: Hashable, Sendable {
    public let albums: MusicItemCollection<Album>
    public let artists: MusicItemCollection<Artist>
    public let musicVideos: MusicItemCollection<MusicVideo>
    public let playlists: MusicItemCollection<Playlist>
    public let songs: MusicItemCollection<Song>
    public let topResults: MusicItemCollection<TopResult>

    public enum TopResult: MusicItem, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
        case album(Album), artist(Artist), musicVideo(MusicVideo), playlist(Playlist), song(Song)

        var fields: Fields {
            switch self {
            case .album(let item): item.fields
            case .artist(let item): item.fields
            case .musicVideo(let item): item.fields
            case .playlist(let item): item.fields
            case .song(let item): item.fields
            }
        }
        init?(any fields: Fields) {
            switch fields.kind {
            case Album.type: self = .album(Album(fields: fields))
            case Artist.type: self = .artist(Artist(fields: fields))
            case MusicVideo.type: self = .musicVideo(MusicVideo(fields: fields))
            case Playlist.type: self = .playlist(Playlist(fields: fields))
            case Song.type: self = .song(Song(fields: fields))
            default: return nil
            }
        }
        init(fields: Fields) { self = Self(any: fields) ?? .song(Song(fields: fields)) }
        public var id: MusicItemID { MusicItemID(fields.id) }
        public var artwork: Artwork? { fields.artwork }
        public var title: String { fields.string("name") ?? "" }
        public init(from decoder: any Decoder) throws { self.init(fields: try Fields(from: decoder)) }
        public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
        public var description: String { "TopResult(id: \"\(id)\", title: \"\(title)\")" }
        public var debugDescription: String { description }
    }
}

// MARK: - For the person

public struct MusicRecentlyPlayedRequest<MusicItemType: MusicRecentlyPlayedRequestable & Decodable>: Sendable {
    public var limit: Int?
    public var offset: Int?
    public init() {}
    public func response() async throws -> MusicRecentlyPlayedResponse<MusicItemType> { try await denied() }
}
public struct MusicRecentlyPlayedResponse<MusicItemType: MusicItem>: Sendable { public let items: MusicItemCollection<MusicItemType> }
extension MusicRecentlyPlayedResponse: Equatable where MusicItemType: Equatable {}
extension MusicRecentlyPlayedResponse: Hashable where MusicItemType: Hashable {}
extension MusicRecentlyPlayedResponse: Decodable where MusicItemType: Decodable {}
extension MusicRecentlyPlayedResponse: Encodable where MusicItemType: Encodable {}
public typealias MusicRecentlyPlayedContainerRequest = MusicRecentlyPlayedRequest<RecentlyPlayedMusicItem>
public typealias MusicRecentlyPlayedContainerResponse = MusicRecentlyPlayedResponse<RecentlyPlayedMusicItem>
public enum RecentlyPlayedMusicItem: MusicRecentlyPlayedRequestable, PlayableMusicItem, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    case album(Album), playlist(Playlist), station(Station)

    var fields: Fields {
        switch self {
        case .album(let item): item.fields
        case .playlist(let item): item.fields
        case .station(let item): item.fields
        }
    }
    init?(any fields: Fields) {
        switch fields.kind {
        case Album.type: self = .album(Album(fields: fields))
        case Playlist.type: self = .playlist(Playlist(fields: fields))
        case Station.type: self = .station(Station(fields: fields))
        default: return nil
        }
    }
    init(fields: Fields) { self = Self(any: fields) ?? .station(Station(fields: fields)) }
    public var id: MusicItemID { MusicItemID(fields.id) }
    public var artwork: Artwork? { fields.artwork }
    public var title: String { fields.string("name") ?? "" }
    public var subtitle: String? { fields.string("artistName") }
    public var playParameters: PlayParameters? { fields.playParameters }
    public init(from decoder: any Decoder) throws { self.init(fields: try Fields(from: decoder)) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "RecentlyPlayedMusicItem(id: \"\(id)\", title: \"\(title)\")" }
    public var debugDescription: String { description }
}

public struct MusicPersonalRecommendationsRequest: Hashable, Sendable {
    public var limit: Int?
    public var offset: Int?
    public init() {}
    public init<S: Sequence>(refreshing recommendations: S) where S.Element == MusicPersonalRecommendation {}
    public func response() async throws -> MusicPersonalRecommendationsResponse { try await denied() }
}
public struct MusicPersonalRecommendationsResponse: Codable, Hashable, Sendable { public let recommendations: MusicItemCollection<MusicPersonalRecommendation> }
public struct MusicPersonalRecommendation: MusicItem, Codable, Hashable, Identifiable {
    public let id: MusicItemID
    public let title: String?
    public let reason: String?
    public let nextRefreshDate: Date?
    public let items: MusicItemCollection<Item>
    public var albums: MusicItemCollection<Album> { .init(items.compactMap { if case .album(let item) = $0 { item } else { nil } }) }
    public var playlists: MusicItemCollection<Playlist> { .init(items.compactMap { if case .playlist(let item) = $0 { item } else { nil } }) }
    public var stations: MusicItemCollection<Station> { .init(items.compactMap { if case .station(let item) = $0 { item } else { nil } }) }
    public var types: [any MusicPersonalRecommendationItem.Type] { [Album.self, Playlist.self, Station.self] }

    public enum Item: MusicItem, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
        case album(Album), playlist(Playlist), station(Station)

        var fields: Fields {
            switch self {
            case .album(let item): item.fields
            case .playlist(let item): item.fields
            case .station(let item): item.fields
            }
        }
        init?(any fields: Fields) {
            switch fields.kind {
            case Album.type: self = .album(Album(fields: fields))
            case Playlist.type: self = .playlist(Playlist(fields: fields))
            case Station.type: self = .station(Station(fields: fields))
            default: return nil
            }
        }
        init(fields: Fields) { self = Self(any: fields) ?? .station(Station(fields: fields)) }
        public var id: MusicItemID { MusicItemID(fields.id) }
        public var artwork: Artwork? { fields.artwork }
        public var title: String { fields.string("name") ?? "" }
        public var subtitle: String? { fields.string("artistName") }
        public init(from decoder: any Decoder) throws { self.init(fields: try Fields(from: decoder)) }
        public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
        public var description: String { "Item(id: \"\(id)\", title: \"\(title)\")" }
        public var debugDescription: String { description }
    }
}

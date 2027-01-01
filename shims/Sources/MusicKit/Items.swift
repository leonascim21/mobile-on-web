// The items of MusicKit. Each keeps what Apple Music's API says of it, and reads its properties from that.
import Foundation

public struct Album: FilterableMusicItem, MusicCatalogChartRequestable, MusicCatalogSearchable, MusicLibraryAddable, MusicLibraryRequestable, MusicLibrarySearchable, MusicLibrarySectionRequestable, MusicPersonalRecommendationItem, MusicPlaylistAddable, PlayableMusicItem, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "albums"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = AlbumFilter
    public typealias LibraryFilter = LibraryAlbumFilter
    public typealias LibrarySortProperties = LibraryAlbumSortProperties
    public var appearsOn: MusicItemCollection<Playlist>? { fields.items("appears-on") }
    public var artistName: String { fields.string("artistName") ?? "" }
    public var artists: MusicItemCollection<Artist>? { fields.items("artists") }
    public var artistURL: URL? { fields.url("artistUrl") }
    public var artwork: Artwork? { fields.artwork }
    public var audioVariants: [AudioVariant]? { fields.audioVariants }
    public var contentRating: ContentRating? { fields.string("contentRating").flatMap(ContentRating.init(stored:)) }
    public var copyright: String? { fields.string("copyright") }
    public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
    public var genreNames: [String] { fields.strings("genreNames") ?? [] }
    public var genres: MusicItemCollection<Genre>? { fields.items("genres") }
    public var isAppleDigitalMaster: Bool? { fields.bool("isMasteredForItunes") }
    public var isCompilation: Bool? { fields.bool("isCompilation") }
    public var isComplete: Bool? { fields.bool("isComplete") }
    public var isSingle: Bool? { fields.bool("isSingle") }
    public var lastPlayedDate: Date? { fields.date("lastPlayedDate") }
    public var libraryAddedDate: Date? { fields.date("dateAdded") }
    public var otherVersions: MusicItemCollection<Album>? { fields.items("other-versions") }
    public var playParameters: PlayParameters? { fields.playParameters }
    public var recordLabelName: String? { fields.string("recordLabel") }
    public var recordLabels: MusicItemCollection<RecordLabel>? { fields.items("record-labels") }
    public var relatedAlbums: MusicItemCollection<Album>? { fields.items("related-albums") }
    public var relatedVideos: MusicItemCollection<MusicVideo>? { fields.items("related-videos") }
    public var releaseDate: Date? { fields.date("releaseDate") }
    public var title: String { fields.string("name") ?? "" }
    public var trackCount: Int { fields.number("trackCount").map { Int($0) } ?? 0 }
    public var tracks: MusicItemCollection<Track>? { fields.items("tracks") }
    public var upc: String? { fields.string("upc") }
    public var url: URL? { fields.url("url") }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "Album(id: \"\(id)\", title: \"\(title)\")" }
    public var debugDescription: String { description }
}

public struct Artist: FilterableMusicItem, MusicCatalogSearchable, MusicLibraryRequestable, MusicLibrarySearchable, MusicLibrarySectionRequestable, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "artists"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = ArtistFilter
    public typealias LibraryFilter = LibraryArtistFilter
    public typealias LibrarySortProperties = LibraryArtistSortProperties
    public var albums: MusicItemCollection<Album>? { fields.items("albums") }
    public var appearsOnAlbums: MusicItemCollection<Album>? { fields.items("appears-on-albums") }
    public var artwork: Artwork? { fields.artwork }
    public var compilationAlbums: MusicItemCollection<Album>? { fields.items("compilation-albums") }
    public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
    public var featuredAlbums: MusicItemCollection<Album>? { fields.items("featured-albums") }
    public var featuredPlaylists: MusicItemCollection<Playlist>? { fields.items("featured-playlists") }
    public var fullAlbums: MusicItemCollection<Album>? { fields.items("full-albums") }
    public var genreNames: [String]? { fields.strings("genreNames") }
    public var genres: MusicItemCollection<Genre>? { fields.items("genres") }
    public var latestRelease: Album? { fields.items("latest-release")?.first }
    public var libraryAddedDate: Date? { fields.date("dateAdded") }
    public var liveAlbums: MusicItemCollection<Album>? { fields.items("live-albums") }
    public var musicVideos: MusicItemCollection<MusicVideo>? { fields.items("music-videos") }
    public var name: String { fields.string("name") ?? "" }
    public var playlists: MusicItemCollection<Playlist>? { fields.items("playlists") }
    public var similarArtists: MusicItemCollection<Artist>? { fields.items("similar-artists") }
    public var singles: MusicItemCollection<Album>? { fields.items("singles") }
    public var station: Station? { fields.items("station")?.first }
    public var topMusicVideos: MusicItemCollection<MusicVideo>? { fields.items("top-music-videos") }
    public var topSongs: MusicItemCollection<Song>? { fields.items("top-songs") }
    public var url: URL? { fields.url("url") }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "Artist(id: \"\(id)\", name: \"\(name)\")" }
    public var debugDescription: String { description }
}

public struct Curator: FilterableMusicItem, MusicCatalogSearchable, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "curators"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = CuratorFilter
    public var artwork: Artwork? { fields.artwork }
    public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
    public var kind: Curator.Kind { fields.type.hasPrefix("apple") ? .editorial : .external }
    public var name: String { fields.string("name") ?? "" }
    public var playlists: MusicItemCollection<Playlist>? { fields.items("playlists") }
    public var url: URL? { fields.url("url") }
    public enum Kind: Codable, Hashable, Sendable { case editorial, external }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "Curator(id: \"\(id)\", name: \"\(name)\")" }
    public var debugDescription: String { description }
}

public struct Genre: FilterableMusicItem, MusicCatalogTopLevelResourceRequesting, MusicLibraryRequestable, MusicLibrarySectionRequestable, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "genres"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = GenreFilter
    public typealias LibraryFilter = LibraryGenreFilter
    public typealias LibrarySortProperties = LibraryGenreSortProperties
    public var libraryAddedDate: Date? { fields.date("dateAdded") }
    public var name: String { fields.string("name") ?? "" }
    public var parent: Genre? { nil }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "Genre(id: \"\(id)\", name: \"\(name)\")" }
    public var debugDescription: String { description }
}

public struct MusicVideo: FilterableMusicItem, MusicCatalogChartRequestable, MusicCatalogSearchable, MusicLibraryAddable, MusicLibraryRequestable, MusicLibrarySearchable, MusicPlaylistAddable, MusicRecentlyPlayedRequestable, PickableMusicItem, PlayableMusicItem, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "music-videos"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = MusicVideoFilter
    public typealias LibraryFilter = LibraryMusicVideoFilter
    public typealias LibrarySortProperties = LibraryMusicVideoSortProperties
    public var albums: MusicItemCollection<Album>? { fields.items("albums") }
    public var albumTitle: String? { fields.string("albumName") }
    public var artistName: String { fields.string("artistName") ?? "" }
    public var artists: MusicItemCollection<Artist>? { fields.items("artists") }
    public var artistURL: URL? { fields.url("artistUrl") }
    public var artwork: Artwork? { fields.artwork }
    public var contentRating: ContentRating? { fields.string("contentRating").flatMap(ContentRating.init(stored:)) }
    public var duration: TimeInterval? { fields.number("durationInMillis").map { $0 / 1000 } }
    public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
    public var endTime: TimeInterval? { fields.number("endTimeInMillis").map { $0 / 1000 } }
    public var genreNames: [String] { fields.strings("genreNames") ?? [] }
    public var genres: MusicItemCollection<Genre>? { fields.items("genres") }
    public var has4K: Bool? { fields.bool("has4K") }
    public var hasHDR: Bool? { fields.bool("hasHDR") }
    public var isPreview: Bool { fields.bool("isPreview") ?? false }
    public var isrc: String? { fields.string("isrc") }
    public var lastPlayedDate: Date? { fields.date("lastPlayedDate") }
    public var libraryAddedDate: Date? { fields.date("dateAdded") }
    public var moreByArtist: MusicItemCollection<MusicVideo>? { fields.items("more-by-artist") }
    public var moreInGenre: MusicItemCollection<MusicVideo>? { fields.items("more-in-genre") }
    public var playCount: Int? { fields.number("playCount").map { Int($0) } }
    public var playParameters: PlayParameters? { fields.playParameters }
    public var previewAssets: [PreviewAsset]? { fields.previews }
    public var releaseDate: Date? { fields.date("releaseDate") }
    public var songs: MusicItemCollection<Song>? { fields.items("songs") }
    public var startTime: TimeInterval? { fields.number("startTimeInMillis").map { $0 / 1000 } }
    public var title: String { fields.string("name") ?? "" }
    public var trackNumber: Int? { fields.number("trackNumber").map { Int($0) } }
    public var url: URL? { fields.url("url") }
    public var workName: String? { fields.string("workName") }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "MusicVideo(id: \"\(id)\", title: \"\(title)\")" }
    public var debugDescription: String { description }
}

public struct Playlist: FilterableMusicItem, MusicCatalogChartRequestable, MusicCatalogSearchable, MusicLibraryAddable, MusicLibraryRequestable, MusicLibrarySearchable, MusicLibrarySectionRequestable, MusicPersonalRecommendationItem, MusicPlaylistAddable, PlayableMusicItem, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "playlists"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = PlaylistFilter
    public typealias LibraryFilter = LibraryPlaylistFilter
    public typealias LibrarySortProperties = LibraryPlaylistSortProperties
    public var artwork: Artwork? { fields.artwork }
    public var curator: Curator? { fields.items("curator")?.first }
    public var curatorName: String? { fields.string("curatorName") }
    public var entries: MusicItemCollection<Playlist.Entry>? { fields.items("entries") }
    public var featuredArtists: MusicItemCollection<Artist>? { fields.items("featured-artists") }
    public var isChart: Bool? { fields.bool("isChart") }
    public var kind: Playlist.Kind? { fields.string("playlistType").flatMap(Playlist.Kind.init(stored:)) }
    public var lastModifiedDate: Date? { fields.date("lastModifiedDate") }
    public var lastPlayedDate: Date? { fields.date("lastPlayedDate") }
    public var libraryAddedDate: Date? { fields.date("dateAdded") }
    public var moreByCurator: MusicItemCollection<Playlist>? { fields.items("more-by-curator") }
    public var name: String { fields.string("name") ?? "" }
    public var playParameters: PlayParameters? { fields.playParameters }
    public var radioShow: RadioShow? { fields.items("radio-show")?.first }
    public var shortDescription: String? { fields.notes("description")?.short }
    public var standardDescription: String? { fields.notes("description")?.standard }
    public var tracks: MusicItemCollection<Track>? { fields.items("tracks") }
    public var url: URL? { fields.url("url") }
    public enum Kind: Codable, Hashable, Sendable {
        case editorial, external, personalMix, replay, userShared
        init?(stored: String) {
            switch stored {
            case "editorial": self = .editorial
            case "external": self = .external
            case "personal-mix": self = .personalMix
            case "replay": self = .replay
            case "user-shared": self = .userShared
            default: return nil
            }
        }
    }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "Playlist(id: \"\(id)\", name: \"\(name)\")" }
    public var debugDescription: String { description }
}

public struct RadioShow: FilterableMusicItem, MusicCatalogSearchable, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "apple-curators"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = RadioShowFilter
    public var artwork: Artwork? { fields.artwork }
    public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
    public var hostName: String? { fields.string("hostName") }
    public var name: String { fields.string("name") ?? "" }
    public var playlists: MusicItemCollection<Playlist>? { fields.items("playlists") }
    public var url: URL? { fields.url("url") }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "RadioShow(id: \"\(id)\", name: \"\(name)\")" }
    public var debugDescription: String { description }
}

public struct RecordLabel: FilterableMusicItem, MusicCatalogSearchable, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "record-labels"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = RecordLabelFilter
    public var artwork: Artwork? { fields.artwork }
    public var latestReleases: MusicItemCollection<Album>? { fields.items("latest-releases") }
    public var name: String { fields.string("name") ?? "" }
    public var shortDescription: String? { fields.notes("description")?.short }
    public var standardDescription: String? { fields.notes("description")?.standard }
    public var topReleases: MusicItemCollection<Album>? { fields.items("top-releases") }
    public var url: URL? { fields.url("url") }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "RecordLabel(id: \"\(id)\", name: \"\(name)\")" }
    public var debugDescription: String { description }
}

public struct Song: FilterableMusicItem, MusicCatalogChartRequestable, MusicCatalogSearchable, MusicLibraryAddable, MusicLibraryRequestable, MusicLibrarySearchable, MusicPlaylistAddable, MusicRecentlyPlayedRequestable, PickableMusicItem, PlayableMusicItem, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "songs"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = SongFilter
    public typealias LibraryFilter = LibrarySongFilter
    public typealias LibrarySortProperties = LibrarySongSortProperties
    public var albums: MusicItemCollection<Album>? { fields.items("albums") }
    public var albumTitle: String? { fields.string("albumName") }
    public var artistName: String { fields.string("artistName") ?? "" }
    public var artists: MusicItemCollection<Artist>? { fields.items("artists") }
    public var artistURL: URL? { fields.url("artistUrl") }
    public var artwork: Artwork? { fields.artwork }
    public var attribution: String? { fields.string("attribution") }
    public var audioVariants: [AudioVariant]? { fields.audioVariants }
    public var composerName: String? { fields.string("composerName") }
    public var composers: MusicItemCollection<Artist>? { fields.items("composers") }
    public var contentRating: ContentRating? { fields.string("contentRating").flatMap(ContentRating.init(stored:)) }
    public var discNumber: Int? { fields.number("discNumber").map { Int($0) } }
    public var duration: TimeInterval? { fields.number("durationInMillis").map { $0 / 1000 } }
    public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
    public var endTime: TimeInterval? { fields.number("endTimeInMillis").map { $0 / 1000 } }
    public var genreNames: [String] { fields.strings("genreNames") ?? [] }
    public var genres: MusicItemCollection<Genre>? { fields.items("genres") }
    public var hasLyrics: Bool { fields.bool("hasLyrics") ?? false }
    public var isAppleDigitalMaster: Bool? { fields.bool("isMasteredForItunes") }
    public var isrc: String? { fields.string("isrc") }
    public var lastPlayedDate: Date? { fields.date("lastPlayedDate") }
    public var libraryAddedDate: Date? { fields.date("dateAdded") }
    public var movementCount: Int? { fields.number("movementCount").map { Int($0) } }
    public var movementName: String? { fields.string("movementName") }
    public var movementNumber: Int? { fields.number("movementNumber").map { Int($0) } }
    public var musicVideos: MusicItemCollection<MusicVideo>? { fields.items("music-videos") }
    public var playCount: Int? { fields.number("playCount").map { Int($0) } }
    public var playParameters: PlayParameters? { fields.playParameters }
    public var previewAssets: [PreviewAsset]? { fields.previews }
    public var releaseDate: Date? { fields.date("releaseDate") }
    public var startTime: TimeInterval? { fields.number("startTimeInMillis").map { $0 / 1000 } }
    public var station: Station? { fields.items("station")?.first }
    public var title: String { fields.string("name") ?? "" }
    public var trackNumber: Int? { fields.number("trackNumber").map { Int($0) } }
    public var url: URL? { fields.url("url") }
    public var workName: String? { fields.string("workName") }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "Song(id: \"\(id)\", title: \"\(title)\")" }
    public var debugDescription: String { description }
}

public struct Station: FilterableMusicItem, MusicCatalogSearchable, MusicPersonalRecommendationItem, MusicRecentlyPlayedRequestable, PlayableMusicItem, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    let fields: Fields
    init(fields: Fields) { self.fields = fields }
    static let type = "stations"
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias FilterType = StationFilter
    public var artwork: Artwork? { fields.artwork }
    public var contentRating: ContentRating? { fields.string("contentRating").flatMap(ContentRating.init(stored:)) }
    public var duration: TimeInterval? { fields.number("durationInMillis").map { $0 / 1000 } }
    public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
    public var episodeNumber: Int? { fields.number("episodeNumber").map { Int($0) } }
    public var isLive: Bool { fields.bool("isLive") ?? false }
    public var name: String { fields.string("name") ?? "" }
    public var playParameters: PlayParameters? { fields.playParameters }
    public var stationProviderName: String? { fields.string("stationProviderName") }
    public var url: URL? { fields.url("url") }
    public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "Station(id: \"\(id)\", name: \"\(name)\")" }
    public var debugDescription: String { description }
}

public enum Track: MusicLibraryAddable, MusicLibraryRequestable, MusicPlaylistAddable, MusicPropertyContainer, MusicRecentlyPlayedRequestable, PickableMusicItem, PlayableMusicItem, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
    case musicVideo(MusicVideo), song(Song)

    var fields: Fields {
        switch self {
        case .musicVideo(let item): item.fields
        case .song(let item): item.fields
        }
    }
    init?(any fields: Fields) {
        switch fields.kind {
        case MusicVideo.type: self = .musicVideo(MusicVideo(fields: fields))
        case Song.type: self = .song(Song(fields: fields))
        default: return nil
        }
    }
    init(fields: Fields) { self = Self(any: fields) ?? .song(Song(fields: fields)) }
    public var id: MusicItemID { MusicItemID(fields.id) }
    public typealias LibraryFilter = LibraryTrackFilter
    public typealias LibrarySortProperties = LibraryTrackSortProperties
    public var albums: MusicItemCollection<Album>? { fields.items("albums") }
    public var albumTitle: String? { fields.string("albumName") }
    public var artistName: String { fields.string("artistName") ?? "" }
    public var artists: MusicItemCollection<Artist>? { fields.items("artists") }
    public var artistURL: URL? { fields.url("artistUrl") }
    public var artwork: Artwork? { fields.artwork }
    public var contentRating: ContentRating? { fields.string("contentRating").flatMap(ContentRating.init(stored:)) }
    public var discNumber: Int? { fields.number("discNumber").map { Int($0) } }
    public var duration: TimeInterval? { fields.number("durationInMillis").map { $0 / 1000 } }
    public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
    public var endTime: TimeInterval? { fields.number("endTimeInMillis").map { $0 / 1000 } }
    public var genreNames: [String] { fields.strings("genreNames") ?? [] }
    public var genres: MusicItemCollection<Genre>? { fields.items("genres") }
    public var isrc: String? { fields.string("isrc") }
    public var lastPlayedDate: Date? { fields.date("lastPlayedDate") }
    public var libraryAddedDate: Date? { fields.date("dateAdded") }
    public var playCount: Int? { fields.number("playCount").map { Int($0) } }
    public var playParameters: PlayParameters? { fields.playParameters }
    public var previewAssets: [PreviewAsset]? { fields.previews }
    public var releaseDate: Date? { fields.date("releaseDate") }
    public var startTime: TimeInterval? { fields.number("startTimeInMillis").map { $0 / 1000 } }
    public var title: String { fields.string("name") ?? "" }
    public var trackNumber: Int? { fields.number("trackNumber").map { Int($0) } }
    public var url: URL? { fields.url("url") }
    public var workName: String? { fields.string("workName") }
    public init(from decoder: any Decoder) throws { self.init(fields: try Fields(from: decoder)) }
    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
    public var description: String { "Track(id: \"\(id)\", title: \"\(title)\")" }
    public var debugDescription: String { description }
}

extension Playlist {
    public struct Entry: MusicLibraryAddable, MusicLibraryRequestable, MusicPlaylistAddable, PlayableMusicItem, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
        public typealias LibraryFilter = LibraryPlaylistEntryFilter
        public typealias LibrarySortProperties = LibraryPlaylistEntrySortProperties
        let fields: Fields
        init(fields: Fields) { self.fields = fields }
        static let type = "library-playlist-entries"
        public var id: MusicItemID { MusicItemID(fields.id) }
        public var item: Item? { Item(any: fields) }
        public var position: Int { fields.number("position").map { Int($0) } ?? 0 }
        public var albumTitle: String? { fields.string("albumName") }
        public var artistName: String { fields.string("artistName") ?? "" }
        public var artistURL: URL? { fields.url("artistUrl") }
        public var artwork: Artwork? { fields.artwork }
        public var contentRating: ContentRating? { fields.string("contentRating").flatMap(ContentRating.init(stored:)) }
        public var duration: TimeInterval? { fields.number("durationInMillis").map { $0 / 1000 } }
        public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
        public var genreNames: [String] { fields.strings("genreNames") ?? [] }
        public var isrc: String? { fields.string("isrc") }
        public var lastPlayedDate: Date? { fields.date("lastPlayedDate") }
        public var libraryAddedDate: Date? { fields.date("dateAdded") }
        public var playCount: Int? { fields.number("playCount").map { Int($0) } }
        public var playParameters: PlayParameters? { fields.playParameters }
        public var previewAssets: [PreviewAsset]? { fields.previews }
        public var releaseDate: Date? { fields.date("releaseDate") }
        public var title: String { fields.string("name") ?? "" }
        public var url: URL? { fields.url("url") }
        public init(from decoder: any Decoder) throws { fields = try Fields(from: decoder) }
        public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
        public var description: String { "Entry(id: \"\(id)\", title: \"\(title)\")" }
        public var debugDescription: String { description }

    public enum Item: PlayableMusicItem, MusicPropertyContainer, _MusicKitItem, Codable, Hashable, Identifiable, CustomStringConvertible, CustomDebugStringConvertible {
        case musicVideo(MusicVideo), song(Song)

        var fields: Fields {
            switch self {
            case .musicVideo(let item): item.fields
            case .song(let item): item.fields
            }
        }
        init?(any fields: Fields) {
            switch fields.kind {
            case MusicVideo.type: self = .musicVideo(MusicVideo(fields: fields))
            case Song.type: self = .song(Song(fields: fields))
            default: return nil
            }
        }
        init(fields: Fields) { self = Self(any: fields) ?? .song(Song(fields: fields)) }
        public var id: MusicItemID { MusicItemID(fields.id) }
        public var albumTitle: String? { fields.string("albumName") }
        public var artistName: String { fields.string("artistName") ?? "" }
        public var artistURL: URL? { fields.url("artistUrl") }
        public var artwork: Artwork? { fields.artwork }
        public var contentRating: ContentRating? { fields.string("contentRating").flatMap(ContentRating.init(stored:)) }
        public var duration: TimeInterval? { fields.number("durationInMillis").map { $0 / 1000 } }
        public var editorialNotes: EditorialNotes? { fields.notes("editorialNotes") }
        public var genreNames: [String] { fields.strings("genreNames") ?? [] }
        public var isrc: String? { fields.string("isrc") }
        public var lastPlayedDate: Date? { fields.date("lastPlayedDate") }
        public var libraryAddedDate: Date? { fields.date("dateAdded") }
        public var playCount: Int? { fields.number("playCount").map { Int($0) } }
        public var playParameters: PlayParameters? { fields.playParameters }
        public var previewAssets: [PreviewAsset]? { fields.previews }
        public var releaseDate: Date? { fields.date("releaseDate") }
        public var title: String { fields.string("name") ?? "" }
        public var url: URL? { fields.url("url") }
        public init(from decoder: any Decoder) throws { self.init(fields: try Fields(from: decoder)) }
        public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
        public var description: String { "Item(id: \"\(id)\", title: \"\(title)\")" }
        public var debugDescription: String { description }
    }
    }
}

// MARK: - What `with(_:)` can ask for

extension PartialMusicProperty where Root == Artist {
    public static var albums: MusicRelationshipProperty<Artist, Album> { .init("albums") }
    public static var appearsOnAlbums: MusicRelationshipProperty<Artist, Album> { .init("appearsOnAlbums") }
    public static var compilationAlbums: MusicRelationshipProperty<Artist, Album> { .init("compilationAlbums") }
    public static var featuredAlbums: MusicRelationshipProperty<Artist, Album> { .init("featuredAlbums") }
    public static var featuredPlaylists: MusicRelationshipProperty<Artist, Playlist> { .init("featuredPlaylists") }
    public static var fullAlbums: MusicRelationshipProperty<Artist, Album> { .init("fullAlbums") }
    public static var genres: MusicRelationshipProperty<Artist, Genre> { .init("genres") }
    public static var latestRelease: MusicRelationshipProperty<Artist, Album> { .init("latestRelease") }
    public static var liveAlbums: MusicRelationshipProperty<Artist, Album> { .init("liveAlbums") }
    public static var musicVideos: MusicRelationshipProperty<Artist, MusicVideo> { .init("musicVideos") }
    public static var playlists: MusicRelationshipProperty<Artist, Playlist> { .init("playlists") }
    public static var similarArtists: MusicRelationshipProperty<Artist, Artist> { .init("similarArtists") }
    public static var singles: MusicRelationshipProperty<Artist, Album> { .init("singles") }
    public static var station: MusicRelationshipProperty<Artist, Station> { .init("station") }
    public static var topMusicVideos: MusicRelationshipProperty<Artist, MusicVideo> { .init("topMusicVideos") }
    public static var topSongs: MusicRelationshipProperty<Artist, Song> { .init("topSongs") }
}
extension PartialMusicProperty where Root == Song {
    public static var albums: MusicRelationshipProperty<Song, Album> { .init("albums") }
    public static var artists: MusicRelationshipProperty<Song, Artist> { .init("artists") }
    public static var artistURL: MusicExtendedAttributeProperty<Song, URL> { .init("artistURL") }
    public static var audioVariants: MusicExtendedAttributeProperty<Song, [AudioVariant]> { .init("audioVariants") }
    public static var composers: MusicRelationshipProperty<Song, Artist> { .init("composers") }
    public static var genres: MusicRelationshipProperty<Song, Genre> { .init("genres") }
    public static var musicVideos: MusicRelationshipProperty<Song, MusicVideo> { .init("musicVideos") }
    public static var station: MusicRelationshipProperty<Song, Station> { .init("station") }
}
extension PartialMusicProperty where Root == MusicVideo {
    public static var albums: MusicRelationshipProperty<MusicVideo, Album> { .init("albums") }
    public static var artists: MusicRelationshipProperty<MusicVideo, Artist> { .init("artists") }
    public static var artistURL: MusicExtendedAttributeProperty<MusicVideo, URL> { .init("artistURL") }
    public static var genres: MusicRelationshipProperty<MusicVideo, Genre> { .init("genres") }
    public static var moreByArtist: MusicRelationshipProperty<MusicVideo, MusicVideo> { .init("moreByArtist") }
    public static var moreInGenre: MusicRelationshipProperty<MusicVideo, MusicVideo> { .init("moreInGenre") }
    public static var songs: MusicRelationshipProperty<MusicVideo, Song> { .init("songs") }
}
extension PartialMusicProperty where Root == Album {
    public static var appearsOn: MusicRelationshipProperty<Album, Playlist> { .init("appearsOn") }
    public static var artists: MusicRelationshipProperty<Album, Artist> { .init("artists") }
    public static var artistURL: MusicExtendedAttributeProperty<Album, URL> { .init("artistURL") }
    public static var audioVariants: MusicExtendedAttributeProperty<Album, [AudioVariant]> { .init("audioVariants") }
    public static var genres: MusicRelationshipProperty<Album, Genre> { .init("genres") }
    public static var otherVersions: MusicRelationshipProperty<Album, Album> { .init("otherVersions") }
    public static var recordLabels: MusicRelationshipProperty<Album, RecordLabel> { .init("recordLabels") }
    public static var relatedAlbums: MusicRelationshipProperty<Album, Album> { .init("relatedAlbums") }
    public static var relatedVideos: MusicRelationshipProperty<Album, MusicVideo> { .init("relatedVideos") }
    public static var tracks: MusicRelationshipProperty<Album, Track> { .init("tracks") }
}
extension PartialMusicProperty where Root == Playlist {
    public static var curator: MusicRelationshipProperty<Playlist, Curator> { .init("curator") }
    public static var entries: MusicRelationshipProperty<Playlist, Playlist.Entry> { .init("entries") }
    public static var featuredArtists: MusicRelationshipProperty<Playlist, Artist> { .init("featuredArtists") }
    public static var moreByCurator: MusicRelationshipProperty<Playlist, Playlist> { .init("moreByCurator") }
    public static var radioShow: MusicRelationshipProperty<Playlist, RadioShow> { .init("radioShow") }
    public static var tracks: MusicRelationshipProperty<Playlist, Track> { .init("tracks") }
}
extension PartialMusicProperty where Root == RecordLabel {
    public static var latestReleases: MusicRelationshipProperty<RecordLabel, Album> { .init("latestReleases") }
    public static var topReleases: MusicRelationshipProperty<RecordLabel, Album> { .init("topReleases") }
}
extension PartialMusicProperty where Root == Curator {
    public static var playlists: MusicRelationshipProperty<Curator, Playlist> { .init("playlists") }
}
extension PartialMusicProperty where Root == RadioShow {
    public static var playlists: MusicRelationshipProperty<RadioShow, Playlist> { .init("playlists") }
}

// MARK: - What a request can filter and sort by

public protocol AlbumFilter {
    var id: MusicItemID { get }
    var upc: String? { get }
}
public protocol ArtistFilter {
    var id: MusicItemID { get }
}
public protocol CuratorFilter {
    var id: MusicItemID { get }
}
public protocol GenreFilter {
    var id: MusicItemID { get }
}
public protocol LibraryAlbumFilter {
    var artistName: String { get }
    var artists: MusicItemCollection<Artist>? { get }
    var genres: MusicItemCollection<Genre>? { get }
    var id: MusicItemID { get }
    var isCompilation: Bool? { get }
    var title: String { get }
}
public protocol LibraryAlbumSortProperties {
    var artistName: String { get }
    var lastPlayedDate: Date? { get }
    var libraryAddedDate: Date? { get }
    var releaseDate: Date? { get }
    var title: String { get }
    var trackCount: Int { get }
}
public protocol LibraryArtistFilter {
    var genres: MusicItemCollection<Genre>? { get }
    var id: MusicItemID { get }
    var name: String { get }
    var playlists: MusicItemCollection<Playlist>? { get }
}
public protocol LibraryArtistSortProperties {
    var albumCount: Int? { get }
    var libraryAddedDate: Date? { get }
    var name: String { get }
}
public protocol LibraryGenreFilter {
    var id: MusicItemID { get }
    var name: String { get }
}
public protocol LibraryGenreSortProperties {
    var libraryAddedDate: Date? { get }
    var name: String { get }
}
public protocol LibraryMusicVideoFilter {
    var albums: MusicItemCollection<Album>? { get }
    var albumTitle: String? { get }
    var artistName: String? { get }
    var artists: MusicItemCollection<Artist>? { get }
    var genres: MusicItemCollection<Genre>? { get }
    var id: MusicItemID { get }
    var title: String { get }
}
public protocol LibraryMusicVideoSortProperties {
    var albumTitle: String? { get }
    var artistName: String? { get }
    var duration: TimeInterval? { get }
    var lastPlayedDate: Date? { get }
    var libraryAddedDate: Date? { get }
    var playCount: Int? { get }
    var title: String { get }
    var trackNumber: Int? { get }
}
public protocol LibraryPlaylistEntryFilter {
    var id: MusicItemID { get }
}
public protocol LibraryPlaylistEntrySortProperties {}
public protocol LibraryPlaylistFilter {
    var id: MusicItemID { get }
    var name: String { get }
}
public protocol LibraryPlaylistSortProperties {
    var lastPlayedDate: Date? { get }
    var libraryAddedDate: Date? { get }
    var name: String { get }
}
public protocol LibrarySongFilter {
    var albums: MusicItemCollection<Album>? { get }
    var albumTitle: String? { get }
    var artistName: String? { get }
    var artists: MusicItemCollection<Artist>? { get }
    var composerName: String? { get }
    var genres: MusicItemCollection<Genre>? { get }
    var id: MusicItemID { get }
    var title: String { get }
}
public protocol LibrarySongSortProperties {
    var albumTitle: String? { get }
    var artistName: String? { get }
    var composerName: String? { get }
    var discNumber: Int? { get }
    var duration: TimeInterval? { get }
    var lastPlayedDate: Date? { get }
    var libraryAddedDate: Date? { get }
    var playCount: Int? { get }
    var title: String { get }
    var trackNumber: Int? { get }
}
public protocol LibraryTrackFilter {
    var albums: MusicItemCollection<Album>? { get }
    var albumTitle: String? { get }
    var artistName: String? { get }
    var artists: MusicItemCollection<Artist>? { get }
    var genres: MusicItemCollection<Genre>? { get }
    var id: MusicItemID { get }
    var title: String { get }
}
public protocol LibraryTrackSortProperties {
    var albumTitle: String? { get }
    var artistName: String? { get }
    var discNumber: Int? { get }
    var duration: TimeInterval? { get }
    var lastPlayedDate: Date? { get }
    var libraryAddedDate: Date? { get }
    var playCount: Int? { get }
    var title: String { get }
    var trackNumber: Int? { get }
}
public protocol MusicVideoFilter {
    var id: MusicItemID { get }
    var isrc: String? { get }
}
public protocol PlaylistFilter {
    var id: MusicItemID { get }
}
public protocol RadioShowFilter {
    var id: MusicItemID { get }
}
public protocol RecordLabelFilter {
    var id: MusicItemID { get }
}
public protocol SongFilter {
    var id: MusicItemID { get }
    var isrc: String? { get }
}
public protocol StationFilter {
    var id: MusicItemID { get }
}

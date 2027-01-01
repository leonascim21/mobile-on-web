// MusicKit's players. They keep a queue and its settings, and playing it throws: there is no access to Apple Music.
import Combine
import Foundation
import Observation

public class MusicPlayer: @unchecked Sendable {
    public final let state = State()
    init() {}

    public var isPreparedToPlay: Bool { false }
    public var playbackTime: TimeInterval = 0
    public func prepareToPlay() async throws { throw MusicTokenRequestError.permissionDenied }
    public func play() async throws { throw MusicTokenRequestError.permissionDenied }
    public func pause() {}
    public func stop() { playbackTime = 0 }
    public func restartCurrentEntry() { playbackTime = 0 }
    public func skipToNextEntry() async throws { activeQueue.move(by: 1) }
    public func skipToPreviousEntry() async throws { activeQueue.move(by: -1) }
    public func beginSeekingForward() {}
    public func beginSeekingBackward() {}
    public func endSeeking() {}
    var activeQueue: Queue { Queue([]) }

    public enum PlaybackStatus: Hashable, Sendable { case stopped, playing, paused, interrupted, seekingForward, seekingBackward }
    public enum RepeatMode: Hashable, Sendable { case none, one, all }
    public enum ShuffleMode: Hashable, Sendable { case off, songs }
    public enum Transition: Hashable, Sendable {
        case none, crossfade(options: CrossfadeOptions)
        public static let crossfade = Transition.crossfade(options: CrossfadeOptions())
        public static func crossfade(duration: TimeInterval?) -> Transition { .crossfade(options: CrossfadeOptions(duration: duration)) }
        public struct CrossfadeOptions: Hashable, Sendable {
            public var duration: TimeInterval?
            public init(duration: TimeInterval? = nil) { self.duration = duration }
        }
    }

    public class State: ObservableObject, Observable, @unchecked Sendable {
        public let objectWillChange = ObservableObjectPublisher()
        public var playbackStatus: PlaybackStatus { .stopped }
        public var audioVariant: AudioVariant? { nil }
        public var playbackRate: Float = 0 { willSet { objectWillChange.send() } }
        public var repeatMode: RepeatMode? { willSet { objectWillChange.send() } }
        public var shuffleMode: ShuffleMode? { willSet { objectWillChange.send() } }
    }

    public class Queue: ObservableObject, Observable, Hashable, ExpressibleByArrayLiteral, @unchecked Sendable {
        public let objectWillChange = ObservableObjectPublisher()
        private let registrar = ObservationRegistrar()
        private var stored: [Entry]
        private var current: String?

        var list: [Entry] {
            get {
                registrar.access(self, keyPath: \.list)
                return stored
            }
            set {
                objectWillChange.send()
                registrar.withMutation(of: self, keyPath: \.list) {
                    stored = newValue
                    if !stored.contains(where: { $0.id == current }) { current = stored.first?.id }
                }
            }
        }
        public var currentEntry: Entry? {
            get {
                registrar.access(self, keyPath: \.currentEntry)
                return stored.first { $0.id == current }
            }
            set {
                objectWillChange.send()
                registrar.withMutation(of: self, keyPath: \.currentEntry) { current = newValue?.id }
            }
        }
        public var affectsListeningHistory = true

        func move(by step: Int) {
            guard let index = stored.firstIndex(where: { $0.id == current }), stored.indices.contains(index + step) else { return }
            currentEntry = stored[index + step]
        }

        public required init<S: Sequence>(_ entries: S, startingAt startEntry: S.Element? = nil) where S.Element == Entry {
            stored = Array(entries)
            current = (startEntry ?? stored.first)?.id
        }
        public required convenience init<S: Sequence, PlayableMusicItemType: PlayableMusicItem>(for playableItems: S, startingAt startPlayableItem: S.Element? = nil) where PlayableMusicItemType == S.Element {
            let entries = playableItems.map { Entry($0) }
            self.init(entries, startingAt: startPlayableItem.flatMap { start in entries.first { $0.musicItem.id == start.id } })
        }
        public required convenience init(album: Album, startingAt startTrack: Track) { self.init(for: album.tracks ?? [startTrack], startingAt: startTrack) }
        public required convenience init(playlist: Playlist, startingAt startPlaylistEntry: Playlist.Entry) {
            self.init(for: playlist.entries ?? [startPlaylistEntry], startingAt: startPlaylistEntry)
        }
        public required convenience init(arrayLiteral elements: any PlayableMusicItem...) { self.init(elements.map { Entry($0) }) }

        public enum EntryInsertionPosition: Hashable, Sendable { case afterCurrentEntry, tail }
        public func insert<S: Sequence>(_ entries: S, position: EntryInsertionPosition) async throws where S.Element == Entry {
            let index = position == .tail ? nil : stored.firstIndex { $0.id == current }
            list.insert(contentsOf: Array(entries), at: index.map { $0 + 1 } ?? stored.count)
        }
        public func insert(_ entry: Entry, position: EntryInsertionPosition) async throws { try await insert([entry], position: position) }
        public func insert<Item: PlayableMusicItem>(_ playableItem: Item, position: EntryInsertionPosition) async throws { try await insert([Entry(playableItem)], position: position) }
        public func insert<S: Sequence, Item: PlayableMusicItem>(_ playableItems: S, position: EntryInsertionPosition) async throws where Item == S.Element {
            try await insert(playableItems.map { Entry($0) }, position: position)
        }

        public static func == (a: Queue, b: Queue) -> Bool { a === b }
        public func hash(into hasher: inout Hasher) { hasher.combine(ObjectIdentifier(self)) }

        public struct Entry: Identifiable, Hashable, Sendable, CustomStringConvertible {
            public let id = UUID().uuidString
            public let startTime: TimeInterval?
            public let endTime: TimeInterval?
            let musicItem: any PlayableMusicItem
            private var fields: Fields? { (musicItem as? any _MusicKitItem)?.fields }

            public init(_ playableMusicItem: any PlayableMusicItem, startTime: TimeInterval? = nil, endTime: TimeInterval? = nil) {
                musicItem = playableMusicItem
                self.startTime = startTime
                self.endTime = endTime
            }
            public var item: Item? { fields.flatMap(Item.init(any:)) }
            /// What an entry stands for never changes later.
            public var isTransient: Bool { false }
            public var transientItem: (any PlayableMusicItem)? { item == nil ? musicItem : nil }
            public var title: String { fields?.string("name") ?? "" }
            public var subtitle: String? { fields?.string("artistName") ?? fields?.string("curatorName") }
            public var artwork: Artwork? { fields?.artwork }
            public var description: String { "MusicPlayer.Queue.Entry(id: \"\(id)\", title: \"\(title)\")" }
            public static func == (a: Entry, b: Entry) -> Bool { a.id == b.id }
            public func hash(into hasher: inout Hasher) { hasher.combine(id) }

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
                    public var playParameters: PlayParameters? { fields.playParameters }
                    public init(from decoder: any Decoder) throws { self.init(fields: try Fields(from: decoder)) }
                    public func encode(to encoder: any Encoder) throws { try fields.encode(to: encoder) }
                    public var description: String { "Item(id: \"\(id)\")" }
                    public var debugDescription: String { description }
                }
        }
    }
}

public class ApplicationMusicPlayer: MusicPlayer, @unchecked Sendable {
    public static let shared = ApplicationMusicPlayer()
    public var queue: Queue = []
    public var transition = Transition.none
    override var activeQueue: MusicPlayer.Queue { queue }

    public class Queue: MusicPlayer.Queue, @unchecked Sendable {
        public var entries: Entries {
            get { Entries(list) }
            set { list = Array(newValue) }
        }
        public struct Entries: RandomAccessCollection, MutableCollection, RangeReplaceableCollection, ExpressibleByArrayLiteral, Hashable, Sendable {
            private var list: [MusicPlayer.Queue.Entry] = []
            public init() {}
            public init(arrayLiteral elements: MusicPlayer.Queue.Entry...) { list = elements }
            public var startIndex: Int { list.startIndex }
            public var endIndex: Int { list.endIndex }
            public subscript(position: Int) -> MusicPlayer.Queue.Entry {
                get { list[position] }
                set { list[position] = newValue }
            }
            public mutating func replaceSubrange<C: Collection>(_ subrange: Range<Int>, with newElements: C) where C.Element == MusicPlayer.Queue.Entry {
                list.replaceSubrange(subrange, with: newElements)
            }
        }
    }
}

public class SystemMusicPlayer: MusicPlayer, @unchecked Sendable {
    public static let shared = SystemMusicPlayer()
    public var queue: MusicPlayer.Queue = []
    override var activeQueue: MusicPlayer.Queue { queue }
}

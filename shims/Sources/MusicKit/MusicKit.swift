// A browser stand-in for Apple's MusicKit. Apple Music gives a web page no songs without an Apple Music key, so
// access is declined when the app asks: requests throw the error for that, and the players have nothing to play.
// The items can still be read from JSON in the form of Apple Music's API.
@_exported import Combine
@_exported import CoreGraphics
@_exported import Foundation
@_exported import SwiftUI

public struct MusicAuthorization {
    public enum Status: String, Hashable, Sendable, CustomStringConvertible {
        case notDetermined, denied, restricted, authorized
        public var description: String { rawValue }
    }
    nonisolated(unsafe) private static var isAsked = false
    public static var currentStatus: Status { isAsked ? .denied : .notDetermined }
    public static func request() async -> Status {
        await Task.yield()
        isAsked = true
        return .denied
    }
}

public enum MusicTokenRequestError: String, Error, LocalizedError, Hashable, Sendable, CustomStringConvertible {
    case unknown, permissionDenied, privacyAcknowledgementRequired, developerTokenRequestFailed, userNotSignedIn, userTokenRequestFailed, userTokenRevoked
    public var description: String { rawValue }
    public var errorDescription: String? { self == .permissionDenied ? "Access to Apple Music isn’t allowed." : "Apple Music isn’t available." }
}

public struct MusicTokenRequestOptions: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let ignoreCache = MusicTokenRequestOptions(rawValue: 1)
}
public protocol MusicDeveloperTokenProvider: Sendable { func developerToken(options: MusicTokenRequestOptions) async throws -> String }
open class MusicUserTokenProvider: @unchecked Sendable {
    public init() {}
    public func userToken(for developerToken: String, options: MusicTokenRequestOptions) async throws -> String { throw MusicTokenRequestError.permissionDenied }
}
public typealias MusicTokenProvider = MusicUserTokenProvider & MusicDeveloperTokenProvider
open class DefaultMusicTokenProvider: MusicUserTokenProvider, MusicDeveloperTokenProvider, @unchecked Sendable {
    public override init() {}
    open func developerToken(options: MusicTokenRequestOptions) async throws -> String { throw MusicTokenRequestError.developerTokenRequestFailed }
}

// MARK: - The subscription

public struct MusicSubscription: Hashable, Sendable, CustomStringConvertible {
    public let canPlayCatalogContent: Bool
    public let canBecomeSubscriber: Bool
    public let hasCloudLibraryEnabled: Bool
    public enum Error: String, Swift.Error, LocalizedError, Hashable, Sendable, CustomStringConvertible {
        case unknown, permissionDenied, privacyAcknowledgementRequired
        public var description: String { rawValue }
        public var errorDescription: String? { "The Apple Music subscription can’t be read." }
    }
    public static var current: MusicSubscription { get async throws { throw Error.permissionDenied } }
    public static var subscriptionUpdates: Updates { Updates() }

    /// Without access there is no subscription to tell of.
    public struct Updates: AsyncSequence, Sendable {
        public typealias Element = MusicSubscription
        public struct Iterator: AsyncIteratorProtocol {
            public mutating func next() async -> MusicSubscription? {
                for await _ in AsyncStream(Void.self, { _ in }) {}
                return nil
            }
        }
        public func makeAsyncIterator() -> Iterator { Iterator() }
    }
    public var description: String { "MusicSubscription(canPlayCatalogContent: \(canPlayCatalogContent))" }
}

public struct MusicSubscriptionOffer {
    public struct Action: RawRepresentable, Hashable, Sendable, CustomStringConvertible {
        public let rawValue: String
        public init(_ rawValue: String) { self.rawValue = rawValue }
        public init(rawValue: String) { self.rawValue = rawValue }
        public static let subscribe = Action("subscribe")
        public var description: String { rawValue }
    }
    public struct MessageIdentifier: RawRepresentable, Hashable, Sendable, CustomStringConvertible {
        public let rawValue: String
        public init(_ rawValue: String) { self.rawValue = rawValue }
        public init(rawValue: String) { self.rawValue = rawValue }
        public static let join = MessageIdentifier("join")
        public static let addMusic = MessageIdentifier("addMusic")
        public static let playMusic = MessageIdentifier("playMusic")
        public var description: String { rawValue }
    }
    public struct Options: Hashable, Sendable, CustomStringConvertible {
        public var action: Action
        public var messageIdentifier: MessageIdentifier
        public var itemID: MusicItemID?
        public var affiliateToken: String?
        public var campaignToken: String?
        public static let `default` = Options()
        public init(action: Action = .subscribe, messageIdentifier: MessageIdentifier = .join, itemID: MusicItemID? = nil, affiliateToken: String? = nil, campaignToken: String? = nil) {
            self.action = action
            self.messageIdentifier = messageIdentifier
            self.itemID = itemID
            self.affiliateToken = affiliateToken
            self.campaignToken = campaignToken
        }
        public var description: String { "MusicSubscriptionOffer.Options(action: \(action))" }
    }
}

private struct OfferSheet: ViewModifier {
    @Binding var isPresented: Bool
    let onLoadCompletion: ((any Error)?) -> Void
    func body(content: Content) -> some View {
        content.task(id: isPresented) {
            guard isPresented else { return }
            onLoadCompletion(MusicSubscription.Error.permissionDenied)
            isPresented = false
        }
    }
}
extension View {
    /// The offer can't be loaded: the app hears of it, and nothing is shown.
    @MainActor
    public func musicSubscriptionOffer(
        isPresented: Binding<Bool>, options: MusicSubscriptionOffer.Options = .default, onLoadCompletion: @escaping ((any Error)?) -> Void = { _ in }
    ) -> some View { modifier(OfferSheet(isPresented: isPresented, onLoadCompletion: onLoadCompletion)) }
}

@MainActor @preconcurrency
public struct ArtworkImage: View {
    private let artwork: Artwork
    private let width: CGFloat?, height: CGFloat?
    public nonisolated init(_ artwork: Artwork, width: CGFloat) { self.init(artwork, w: width, h: nil) }
    public nonisolated init(_ artwork: Artwork, height: CGFloat) { self.init(artwork, w: nil, h: height) }
    public nonisolated init(_ artwork: Artwork, width: CGFloat, height: CGFloat) { self.init(artwork, w: width, h: height) }
    private nonisolated init(_ artwork: Artwork, w: CGFloat?, h: CGFloat?) {
        self.artwork = artwork
        // The other side follows the picture's shape.
        let shape = artwork.maximumWidth > 0 && artwork.maximumHeight > 0 ? CGFloat(artwork.maximumWidth) / CGFloat(artwork.maximumHeight) : 1
        width = w ?? h.map { $0 * shape }
        height = h ?? w.map { $0 / shape }
    }
    public var body: some View {
        AsyncImage(url: artwork.url(width: Int((width ?? 0) * 2), height: Int((height ?? 0) * 2))) { image in
            image.resizable().scaledToFill()
        } placeholder: {
            artwork.backgroundColor.map { Color(cgColor: $0) } ?? Color.gray.opacity(0.2)
        }
        .frame(width: width, height: height)
        .clipped()
        .accessibilityLabel(artwork.alternateText ?? "")
    }
}

// MARK: - The library

public final class MusicLibrary: Sendable {
    public static let shared = MusicLibrary()
    public enum Error: String, Swift.Error, LocalizedError, Hashable, Sendable, CustomStringConvertible {
        case unknown, permissionDenied, unableToAddItem, itemAlreadyAdded, playlistNotInLibrary, createPlaylistFailed, editPlaylistFailed, addToPlaylistFailed
        public var description: String { rawValue }
        public var errorDescription: String? { "The music library can’t be changed." }
    }
    public func add<Item: MusicLibraryAddable>(_ item: Item) async throws { throw Error.permissionDenied }
    @discardableResult
    public func add<Item: MusicPlaylistAddable>(_ item: Item, to playlist: Playlist) async throws -> Playlist { throw Error.permissionDenied }
    @discardableResult
    public func createPlaylist(name: String, description: String? = nil, authorDisplayName: String? = nil) async throws -> Playlist { throw Error.permissionDenied }
    @discardableResult
    public func createPlaylist<S: Sequence>(name: String, description: String? = nil, authorDisplayName: String? = nil, items: S) async throws -> Playlist where S.Element: MusicPlaylistAddable {
        throw Error.permissionDenied
    }
    @discardableResult
    public func edit(_ playlist: Playlist, name: String? = nil, description: String? = nil, authorDisplayName: String? = nil) async throws -> Playlist { throw Error.permissionDenied }
    @discardableResult
    public func edit<S: Sequence>(_ playlist: Playlist, name: String? = nil, description: String? = nil, authorDisplayName: String? = nil, items: S) async throws -> Playlist
    where S.Element: MusicPlaylistAddable { throw Error.permissionDenied }
}

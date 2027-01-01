// A browser stand-in for Apple's JournalingSuggestions. Suggestions come from what an iPhone knows of a day, so the
// picker opens and has none.
@_exported import CoreLocation
@_exported import Foundation
@_exported import HealthKit
@_exported import SwiftUI

public protocol JournalingSuggestionAsset {
    associatedtype JournalingSuggestionContent: JournalingSuggestionAsset = Self
}

public struct JournalingSuggestion: Hashable {
    public let title: String
    public let date: DateInterval?
    public let items: [ItemContent]
    public func content<Content: JournalingSuggestionAsset>(forType content: Content.Type) async -> [Content] { [] }
    public static func == (a: JournalingSuggestion, b: JournalingSuggestion) -> Bool { a.title == b.title && a.date == b.date }
    public func hash(into hasher: inout Hasher) {
        hasher.combine(title)
        hasher.combine(date)
    }

    public struct ItemContent: Identifiable {
        public let id: UUID
        public var representations: [any JournalingSuggestionAsset.Type]
        public func hasContent<Content: JournalingSuggestionAsset>(ofType content: Content.Type) -> Bool { false }
        public func content<Content: JournalingSuggestionAsset>(forType content: Content.Type) async throws -> Content? { nil }
    }

    public struct Contact: JournalingSuggestionAsset {
        public var name: String
        public let photo: URL?
    }
    public struct EventPoster: JournalingSuggestionAsset {
        public var title: AttributedString
        public var image: URL?
        public var placeName: String?
        public var eventStart: Date?
        public var eventEnd: Date?
        public var isHost: Bool?
    }
    public struct GenericMedia: JournalingSuggestionAsset {
        public var title: String?
        public var artist: String?
        public var album: String?
        public var appIcon: URL?
        public var date: Date?
    }
    public struct LivePhoto: JournalingSuggestionAsset {
        public var image: URL
        public var video: URL
        public var date: Date?
    }
    public struct Location: JournalingSuggestionAsset {
        public var place: String?
        public var city: String?
        public var location: CLLocation?
        public var date: Date?
        public var isWorkLocation: Bool?
    }
    public struct LocationGroup: JournalingSuggestionAsset {
        public var locations: [Location]
    }
    public struct MotionActivity: JournalingSuggestionAsset {
        public struct MovementType: Codable, Hashable, Sendable {
            let name: String
            public static let walking = MovementType(name: "walking")
            public static let running = MovementType(name: "running")
            public static let runningWalking = MovementType(name: "runningWalking")
        }
        public var steps: Int
        public var icon: URL?
        public var date: DateInterval?
        public var movementType: MovementType?
    }
    public struct Photo: JournalingSuggestionAsset {
        public var photo: URL
        public var date: Date?
    }
    public struct Podcast: JournalingSuggestionAsset {
        public var episode: String?
        public var show: String?
        public var artwork: URL?
        public var date: Date?
    }
    public struct Reflection: JournalingSuggestionAsset {
        public var prompt: String
        public var color: Color?
    }
    public struct Song: JournalingSuggestionAsset {
        public var song: String?
        public var artist: String?
        public var album: String?
        public var artwork: URL?
        public var date: Date?
    }
    public struct Video: JournalingSuggestionAsset {
        public var url: URL
        public var date: Date?
    }
    public struct Workout: JournalingSuggestionAsset {
        public struct Details: JournalingSuggestionAsset {
            public var activeEnergyBurned: HKQuantity?
            public var averageHeartRate: HKQuantity?
            public var distance: HKQuantity?
            public var date: DateInterval?
            public var localizedName: String?
        }
        public var details: Details?
        public var icon: URL?
        public var route: [CLLocation]?
    }
    public struct WorkoutGroup: JournalingSuggestionAsset {
        public var activeEnergyBurned: HKQuantity?
        public var averageHeartRate: HKQuantity?
        public var duration: TimeInterval?
        public var icon: URL?
        public var workouts: [Workout]
    }
}

extension UIImage: JournalingSuggestionAsset {}

public struct JournalingSuggestionPresentationToken: Hashable, Sendable {
    let suggestionIdentifier: UUID?
    public init(suggestionIdentifier: UUID?) { self.suggestionIdentifier = suggestionIdentifier }
}

public struct JournalingSuggestionsPicker<Label: View>: View {
    private let label: Label
    @State private var isOpen = false

    public init(@ViewBuilder label: () -> Label, onCompletion: @escaping (JournalingSuggestion) async -> Void) { self.label = label() }
    public init(_ title: LocalizedStringKey, onCompletion: @escaping (JournalingSuggestion) async -> Void) where Label == Text { label = Text(title) }
    @_disfavoredOverload
    public init<S: StringProtocol>(_ title: S, onCompletion: @escaping (JournalingSuggestion) async -> Void) where Label == Text { label = Text(title) }

    public var body: some View {
        Button { isOpen = true } label: { label }
            .sheet(isPresented: $isOpen) {
                NavigationStack {
                    ContentUnavailableView("No Suggestions", systemImage: "sparkles", description: Text("Suggestions about your day appear here."))
                        .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { isOpen = false } } }
                }
            }
    }
}

extension View {
    public func journalingSuggestionsPicker(isPresented: Binding<Bool>, onCompletion: @escaping (JournalingSuggestion) async -> Void) -> some View {
        journalingSuggestionsPicker(isPresented: isPresented, journalingSuggestionToken: nil, onCompletion: onCompletion)
    }
    public func journalingSuggestionsPicker(
        isPresented: Binding<Bool>, journalingSuggestionToken: JournalingSuggestionPresentationToken?,
        onCompletion: @escaping (JournalingSuggestion) async -> Void
    ) -> some View {
        sheet(isPresented: isPresented) {
            NavigationStack {
                ContentUnavailableView("No Suggestions", systemImage: "sparkles", description: Text("Suggestions about your day appear here."))
                    .toolbar { ToolbarItem(placement: .cancellationAction) { Button("Cancel") { isPresented.wrappedValue = false } } }
            }
        }
    }
}

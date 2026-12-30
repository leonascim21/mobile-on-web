import Foundation
import Observation

public struct Todo: Identifiable, Hashable, Sendable {
    public let id = UUID()
    public var title: String
    public var isDone: Bool
    public init(title: String, isDone: Bool = false) {
        self.title = title
        self.isDone = isDone
    }
}

@Observable
public final class TodoList {
    public var items: [Todo]
    public var left: Int { items.count { !$0.isDone } }
    public init(items: [Todo]) { self.items = items }

    /// The package's own texts.
    public static var add: String { String(localized: "Add", bundle: .module) }
    public var things: String { .localizedStringWithFormat(NSLocalizedString("things", bundle: .module, comment: ""), items.count) }
}

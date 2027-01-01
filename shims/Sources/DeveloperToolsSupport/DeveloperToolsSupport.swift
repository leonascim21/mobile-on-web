// A browser version of Apple's DeveloperToolsSupport: the names of an app's pictures and colours, which are
// SwiftUI's here, and what Xcode reads for its previews and its library, which nothing reads in a page.
@_exported import struct SwiftUI.ImageResource
@_exported import struct SwiftUI.ColorResource
@_exported import struct SwiftUI.Preview
@_exported import struct SwiftUI.PreviewTrait
@_exported import enum SwiftUI.PreviewLayout

public struct PreviewUnavailable: Error { public init() {} }

public protocol LibraryContentProvider {
    associatedtype ModifierBase = Any
    @LibraryContentBuilder var views: [LibraryItem] { get }
    @LibraryContentBuilder func modifiers(base: ModifierBase) -> [LibraryItem]
}

extension LibraryContentProvider {
    public var views: [LibraryItem] { [] }
    public func modifiers(base: ModifierBase) -> [LibraryItem] { [] }
}

public struct LibraryItem {
    public struct Category: Sendable {
        public static let control = Category()
        public static let effect = Category()
        public static let layout = Category()
        public static let other = Category()
    }
    /// The snippet is never made: only Xcode's library would show it.
    public init<SnippetExpressionType>(
        _ snippet: @autoclosure () -> SnippetExpressionType, visible: Bool = true, title: String? = nil,
        category: Category = .other, matchingSignature: String? = nil
    ) {}
}

@resultBuilder
public struct LibraryContentBuilder {
    public static func buildExpression(_ item: LibraryItem) -> [LibraryItem] { [item] }
    public static func buildExpression(_ items: [LibraryItem]) -> [LibraryItem] { items }
    public static func buildBlock(_ segments: [LibraryItem]...) -> [LibraryItem] { segments.flatMap { $0 } }
}

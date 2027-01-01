import Foundation
import SwiftUI

/// How a text should be spoken (`text[range].accessibilitySpeechSpellsOutCharacters = true`). A browser reads the text as
/// it likes, so these are only kept. SwiftUI has the one for how urgent an announcement is.
extension AttributeScopes {
    public struct AccessibilityAttributes: AttributeScope {
        public let accessibilityHeadingLevel: HeadingLevelAttribute
        public let accessibilitySpeechAdjustedPitch: AdjustedPitchAttribute
        public let accessibilitySpeechAnnouncementsQueued: QueueAnnouncementAttribute
        public let accessibilitySpeechIncludesPunctuation: IncludesPunctuationAttribute
        public let accessibilitySpeechPhoneticNotation: IPANotationAttribute
        public let accessibilitySpeechSpellsOutCharacters: SpellOutAttribute
        public let accessibilitySpeechSSML: SpeechSSMLAttribute
        public let accessibilityTextCustom: TextCustomAttribute
        public let accessibilityTextualContext: TextualContextAttribute

        @frozen public enum HeadingLevelAttribute: CodableAttributedStringKey {
            public enum HeadingLevel: Int, Codable, Hashable, Sendable { case unspecified = 0, h1, h2, h3, h4, h5, h6 }
            public typealias Value = HeadingLevel
            public static let name = "UIAccessibilityTextAttributeHeadingLevel"
        }
        @frozen public enum AdjustedPitchAttribute: CodableAttributedStringKey {
            public typealias Value = Double
            public static let name = "UIAccessibilitySpeechAttributePitch"
        }
        @frozen public enum QueueAnnouncementAttribute: CodableAttributedStringKey {
            public typealias Value = Bool
            public static let name = "UIAccessibilitySpeechAttributeQueueAnnouncement"
        }
        @frozen public enum IncludesPunctuationAttribute: CodableAttributedStringKey {
            public typealias Value = Bool
            public static let name = "UIAccessibilitySpeechAttributePunctuation"
        }
        @frozen public enum IPANotationAttribute: CodableAttributedStringKey {
            public typealias Value = String
            public static let name = "UIAccessibilitySpeechAttributeIPANotation"
        }
        @frozen public enum SpellOutAttribute: CodableAttributedStringKey {
            public typealias Value = Bool
            public static let name = "UIAccessibilitySpeechAttributeSpellOut"
        }
        @frozen public enum SpeechSSMLAttribute: CodableAttributedStringKey {
            public typealias Value = String
            public static let name = "AXSpeechAttributeSSML"
        }
        @frozen public enum TextCustomAttribute: CodableAttributedStringKey {
            public typealias Value = [String]
            public static let name = "UIAccessibilityTextAttributeCustom"
        }
        @frozen public enum TextualContextAttribute: CodableAttributedStringKey {
            public enum TextualContext: String, Codable, Hashable, Sendable { case console, fileSystem, messaging, narrative, sourceCode, spreadsheet, wordProcessing }
            public typealias Value = TextualContext
            public static let name = "UIAccessibilityTextAttributeContext"
        }
    }
    public var accessibility: AccessibilityAttributes.Type { AccessibilityAttributes.self }
}

extension AttributeDynamicLookup {
    public subscript<T: AttributedStringKey>(dynamicMember keyPath: KeyPath<AttributeScopes.AccessibilityAttributes, T>) -> T { self[T.self] }
}

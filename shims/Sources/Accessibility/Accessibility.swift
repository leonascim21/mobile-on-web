// A browser stand-in for Apple's Accessibility. Announcements, custom content and chart descriptions are the ones
// SwiftUI has here: a screen reader hears the announcements. The settings are those of an iPhone where nothing
// was changed, and a web page can't open the Settings app.
@_exported import Foundation
@_exported import CoreGraphics
@_exported import enum SwiftUI.AccessibilityNotification
@_exported import enum SwiftUI.AXCustomContentImportance
@_exported import protocol SwiftUI.AXDataAxisDescriptor
@_exported import class SwiftUI.AXNumericDataAxisDescriptor
@_exported import class SwiftUI.AXCategoricalDataAxisDescriptor
@_exported import struct SwiftUI.AXDataPointValue
@_exported import class SwiftUI.AXDataPoint
@_exported import class SwiftUI.AXDataSeriesDescriptor
@_exported import class SwiftUI.AXChartDescriptor
import SwiftUI

// MARK: - Notifications

extension AccessibilityNotification.LayoutChanged {
    /// A browser moves its focus by itself, so the element isn't used.
    public init(_ element: Any?) { self.init() }
}

extension AccessibilityNotification.ScreenChanged {
    public init(_ element: Any?) { self.init() }
}

extension AccessibilityNotification.PageScrolled {
    public init(_ announcement: NSAttributedString) { self.init(announcement.string) }
    public init(_ announcement: AttributedString) { self.init(String(announcement.characters)) }
}

// MARK: - Charts

/// An element that describes itself as a chart.
public protocol AXChart: NSObjectProtocol {
    var accessibilityChartDescriptor: AXChartDescriptor? { get set }
}

extension AXNumericDataAxisDescriptor {
    public convenience init(
        attributedTitle: NSAttributedString, range: ClosedRange<Double>, gridlinePositions: [Double],
        valueDescriptionProvider: @escaping (Double) -> String
    ) {
        self.init(title: attributedTitle.string, range: range, gridlinePositions: gridlinePositions, valueDescriptionProvider: valueDescriptionProvider)
    }
}

extension AXCategoricalDataAxisDescriptor {
    public convenience init(attributedTitle: NSAttributedString, categoryOrder: [String]) {
        self.init(title: attributedTitle.string, categoryOrder: categoryOrder)
    }
}

extension AXDataAxisDescriptor {
    public var attributedTitle: NSAttributedString {
        get { NSAttributedString(string: title) }
        set { title = newValue.string }
    }
}

extension AXDataPoint {
    public var attributedLabel: NSAttributedString? {
        get { label.map { NSAttributedString(string: $0) } }
        set { label = newValue?.string }
    }
}

extension AXDataSeriesDescriptor {
    public convenience init(attributedName: NSAttributedString, isContinuous: Bool, dataPoints: [AXDataPoint]) {
        self.init(name: attributedName.string, isContinuous: isContinuous, dataPoints: dataPoints)
    }
    public var attributedName: NSAttributedString {
        get { NSAttributedString(string: name) }
        set { name = newValue.string }
    }
}

extension AXChartDescriptor {
    // SwiftUI has the one that says everything.
    @_disfavoredOverload
    public convenience init(
        title: String? = nil, summary: String? = nil, xAxis: any AXDataAxisDescriptor, yAxis: AXNumericDataAxisDescriptor? = nil,
        additionalAxes: [any AXDataAxisDescriptor] = [], series: [AXDataSeriesDescriptor] = []
    ) {
        self.init(title: title, summary: summary, xAxis: xAxis, yAxis: yAxis, additionalAxes: additionalAxes, series: series as [AXDataSeriesDescriptor])
    }
    public convenience init(
        attributedTitle: NSAttributedString? = nil, summary: String? = nil, xAxis: any AXDataAxisDescriptor, yAxis: AXNumericDataAxisDescriptor? = nil,
        additionalAxes: [any AXDataAxisDescriptor] = [], series: [AXDataSeriesDescriptor] = []
    ) {
        self.init(title: attributedTitle?.string, summary: summary, xAxis: xAxis, yAxis: yAxis, additionalAxes: additionalAxes, series: series)
    }
    public var attributedTitle: NSAttributedString? {
        get { title.map { NSAttributedString(string: $0) } }
        set { title = newValue?.string }
    }
}

/// The sound VoiceOver makes of a value that changes. Without VoiceOver there is none.
open class AXLiveAudioGraph: NSObject {
    open class func start() {}
    open class func updateValue(_ value: Double) {}
    open class func stop() {}
}

// MARK: - Custom content

public typealias AXCustomContentReturnBlock = () -> [AXCustomContent]?

open class AXCustomContent: NSObject, NSCopying, NSSecureCoding {
    public typealias Importance = AXCustomContentImportance

    open var label: String { attributedLabel.string }
    open var value: String { attributedValue.string }
    open private(set) var attributedLabel: NSAttributedString
    open private(set) var attributedValue: NSAttributedString
    open var importance: Importance = .default

    public init(attributedLabel label: NSAttributedString, attributedValue value: NSAttributedString) {
        attributedLabel = label
        attributedValue = value
        super.init()
    }
    public convenience init(label: String, value: String) {
        self.init(attributedLabel: NSAttributedString(string: label), attributedValue: NSAttributedString(string: value))
    }
    public required init?(coder: NSCoder) { nil }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}

    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = AXCustomContent(attributedLabel: attributedLabel, attributedValue: attributedValue)
        copy.importance = importance
        return copy
    }
}

extension AXCustomContentImportance: @retroactive RawRepresentable {
    public init?(rawValue: UInt) {
        switch rawValue {
        case 0: self = .default
        case 1: self = .high
        default: return nil
        }
    }
    public var rawValue: UInt { self == .high ? 1 : 0 }
}

@preconcurrency
public protocol AXCustomContentProvider: NSObjectProtocol {
    var accessibilityCustomContent: [AXCustomContent]! { get set }
    var accessibilityCustomContentBlock: AXCustomContentReturnBlock? { get set }
}

extension AXCustomContentProvider {
    public var accessibilityCustomContentBlock: AXCustomContentReturnBlock? {
        get { nil }
        set {}
    }
}

// MARK: - Settings

public struct AccessibilitySettings {
    public init() {}

    public enum Feature: Int, Hashable, Sendable {
        case personalVoiceAllowAppsToRequestToUse = 1, allowAppsToAddAudioToCalls, assistiveTouch, assistiveTouchDevices, dwellControl, captionStyles
    }

    public static func canOpenSettings(for feature: Feature) -> Bool { false }
    public static func openSettings(for feature: Feature) async throws { throw SettingsUnavailable() }

    public static var animatedImagesEnabled: Bool { true }
    public static var isAssistiveAccessEnabled: Bool { false }
    public static var isApplicationAccessibilityEnabled: Bool { false }
    public static var isReduceHighlightingEffectsEnabled: Bool { false }
    public static var prefersActionSliderAlternative: Bool { false }
    public static var prefersHorizontalTextLayout: Bool { false }
    public static var prefersNonBlinkingTextInsertionIndicator: Bool { false }
    public static var showBordersEnabled: Bool { false }

    public static let animatedImagesEnabledDidChangeNotification = Notification.Name("AXAnimatedImagesEnabledDidChangeNotification")
    public static let applicationAccessibilityEnabledDidChangeNotification = Notification.Name("AXApplicationAccessibilityEnabledDidChangeNotification")
    public static let reduceHighlightingEffectsEnabledDidChangeNotification = Notification.Name("AXReduceHighlightingEffectsEnabledDidChangeNotification")
    public static let prefersActionSliderAlternativeDidChangeNotification = Notification.Name("AXPrefersActionSliderAlternativeDidChangeNotification")
    public static let prefersHorizontalTextLayoutDidChangeNotification = Notification.Name("AXPrefersHorizontalTextLayoutDidChangeNotification")
    public static let prefersNonBlinkingTextInsertionIndicatorDidChangeNotification = Notification.Name("AXPrefersNonBlinkingTextInsertionIndicatorDidChangeNotification")
    public static let showBordersEnabledStatusDidChangeNotification = Notification.Name("AXShowBordersEnabledStatusDidChangeNotification")
}

struct SettingsUnavailable: LocalizedError {
    var errorDescription: String? { "The Settings app isn’t available on this device." }
}

public func AXAnimatedImagesEnabled() -> Bool { AccessibilitySettings.animatedImagesEnabled }
public func AXPrefersHorizontalTextLayout() -> Bool { AccessibilitySettings.prefersHorizontalTextLayout }

// MARK: - Assistive technologies

public struct AccessibilityTechnology: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }

    public static let automation = AccessibilityTechnology(rawValue: "automation")
    public static let fullKeyboardAccess = AccessibilityTechnology(rawValue: "fullKeyboardAccess")
    public static let hoverText = AccessibilityTechnology(rawValue: "hoverText")
    public static let speakScreen = AccessibilityTechnology(rawValue: "speakScreen")
    public static let switchControl = AccessibilityTechnology(rawValue: "switchControl")
    public static let voiceControl = AccessibilityTechnology(rawValue: "voiceControl")
    public static let voiceOver = AccessibilityTechnology(rawValue: "voiceOver")
    public static let zoom = AccessibilityTechnology(rawValue: "zoom")
}

/// What an assistive technology asks of an app. A browser doesn't say which one asks, so there never is a request.
open class AccessibilityRequest: NSObject {
    open class var current: AccessibilityRequest? { nil }
    open private(set) var technology: AccessibilityTechnology
    public required init?(coder: NSCoder) { nil }
}

public struct AXMFiHearingDevice {
    public struct Ear: OptionSet, Sendable {
        public let rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let left = Ear(rawValue: 1 << 1)
        public static let right = Ear(rawValue: 1 << 2)
        public static let both: Ear = [.left, .right]
    }
    public static func streamingEar() -> Ear { [] }
    public static func pairedDeviceIdentifiers() -> [UUID] { [] }
    public static func supportsBidirectionalStreaming() -> Bool { false }
    public static let streamingEarDidChangeNotification = Notification.Name("AXMFiHearingDeviceStreamingEarDidChangeNotification")
    public static let pairedUUIDsDidChangeNotification = Notification.Name("AXMFiHearingDevicePairedUUIDsDidChangeNotification")
}

// MARK: - Switching features on for a while

public let AXFeatureOverrideSessionErrorDomain = AXFeatureOverrideSessionError.errorDomain

public struct AXFeatureOverrideSessionError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case undefined = 0, appNotEntitled, overrideIsAlreadyActive, overrideNotFoundForUUID

        /// Lets `catch AXFeatureOverrideSessionError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? AXFeatureOverrideSessionError)?.code == code }
    }
    public static var errorDomain: String { "AXFeatureOverrideSessionErrorDomain" }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }

    public static var undefined: Code { .undefined }
    public static var appNotEntitled: Code { .appNotEntitled }
    public static var overrideIsAlreadyActive: Code { .overrideIsAlreadyActive }
    public static var overrideNotFoundForUUID: Code { .overrideNotFoundForUUID }
}

open class AXFeatureOverrideSession: NSObject {
    public struct Options: OptionSet, Sendable {
        public let rawValue: UInt
        public init(rawValue: UInt) { self.rawValue = rawValue }
        public static let grayscale = Options(rawValue: 1 << 0)
        public static let invertColors = Options(rawValue: 1 << 1)
        public static let voiceControl = Options(rawValue: 1 << 2)
        public static let voiceOver = Options(rawValue: 1 << 3)
        public static let zoom = Options(rawValue: 1 << 4)
    }
}

/// Apple has to allow an app to do this, and says so to one it hasn't.
open class AXFeatureOverrideSessionManager: NSObject {
    private nonisolated(unsafe) static let manager = AXFeatureOverrideSessionManager()
    open class var sharedInstance: AXFeatureOverrideSessionManager { manager }
    open func beginOverrideSession(
        enabling enableOptions: AXFeatureOverrideSession.Options = [], disabling disableOptions: AXFeatureOverrideSession.Options = []
    ) throws -> AXFeatureOverrideSession { throw AXFeatureOverrideSessionError(.appNotEntitled) }
    open func end(_ session: AXFeatureOverrideSession) throws { throw AXFeatureOverrideSessionError(.overrideNotFoundForUUID) }
}

// MARK: - Colors

/// The nearest of the common color names, in English.
public func AXNameFromColor(_ color: CGColor) -> String {
    let parts = color.components ?? []
    guard let first = parts.first else { return "" }
    let (red, green, blue) = parts.count >= 3 ? (parts[0], parts[1], parts[2]) : (first, first, first)
    if let alpha = parts.count == 2 || parts.count == 4 ? parts.last : nil, alpha == 0 { return "transparent" }
    let high = max(red, green, blue), low = min(red, green, blue), light = (high + low) / 2, range = high - low
    if range < 0.08 { return light < 0.06 ? "black" : light > 0.95 ? "white" : light < 0.35 ? "dark gray" : light > 0.7 ? "light gray" : "gray" }
    var hue = high == red ? (green - blue) / range : high == green ? 2 + (blue - red) / range : 4 + (red - green) / range
    hue = (hue * 60).truncatingRemainder(dividingBy: 360)
    if hue < 0 { hue += 360 }
    let names: [(CGFloat, String)] = [(14, "red"), (43, light < 0.4 ? "brown" : "orange"), (68, "yellow"), (165, "green"), (195, "cyan"), (255, "blue"), (290, "purple"), (345, "pink"), (360, "red")]
    let name = names.first { hue <= $0.0 }!.1
    return light < 0.25 ? "dark \(name)" : light > 0.78 ? "light \(name)" : name
}

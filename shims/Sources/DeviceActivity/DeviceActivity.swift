// A browser stand-in for Apple's DeviceActivity: it remembers what is being watched and never reports
// anything, because a web page can't see other apps being used.
import Foundation
import ManagedSettings

public struct DeviceActivityName: RawRepresentable, Hashable, Codable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
}

public struct DeviceActivityEvent: Hashable, Sendable {
    public struct Name: RawRepresentable, Hashable, Codable, Sendable {
        public let rawValue: String
        public init(rawValue: String) { self.rawValue = rawValue }
        public init(_ rawValue: String) { self.rawValue = rawValue }
    }
    public var applications: Set<ApplicationToken>
    public var categories: Set<ActivityCategoryToken>
    public var webDomains: Set<WebDomainToken>
    public var threshold: DateComponents
    public var includesPastActivity: Bool
    public init(
        applications: Set<ApplicationToken> = [], categories: Set<ActivityCategoryToken> = [],
        webDomains: Set<WebDomainToken> = [], threshold: DateComponents, includesPastActivity: Bool = false
    ) {
        self.applications = applications
        self.categories = categories
        self.webDomains = webDomains
        self.threshold = threshold
        self.includesPastActivity = includesPastActivity
    }
}

public struct DeviceActivitySchedule: Hashable, Sendable {
    public var intervalStart: DateComponents
    public var intervalEnd: DateComponents
    public var repeats: Bool
    public var warningTime: DateComponents?
    public init(intervalStart: DateComponents, intervalEnd: DateComponents, repeats: Bool, warningTime: DateComponents? = nil) {
        self.intervalStart = intervalStart
        self.intervalEnd = intervalEnd
        self.repeats = repeats
        self.warningTime = warningTime
    }
}

public final class DeviceActivityCenter: @unchecked Sendable {
    public enum MonitoringError: Error, Hashable {
        case excessiveActivities, intervalTooLong, intervalTooShort, invalidDateComponents, unauthorized
    }

    // Every center sees the same activities, as on a phone. A page has one thread.
    nonisolated(unsafe) private static var watched: [DeviceActivityName: (DeviceActivitySchedule, [DeviceActivityEvent.Name: DeviceActivityEvent])] = [:]

    public init() {}
    public var activities: [DeviceActivityName] { Self.watched.keys.sorted { $0.rawValue < $1.rawValue } }

    public func startMonitoring(
        _ activity: DeviceActivityName, during schedule: DeviceActivitySchedule,
        events: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
    ) throws { Self.watched[activity] = (schedule, events) }

    public func stopMonitoring(_ activities: [DeviceActivityName] = []) {
        if activities.isEmpty { Self.watched = [:] } else { activities.forEach { Self.watched[$0] = nil } }
    }
    public func schedule(for activity: DeviceActivityName) -> DeviceActivitySchedule? { Self.watched[activity]?.0 }
    public func events(for activity: DeviceActivityName) -> [DeviceActivityEvent.Name: DeviceActivityEvent] { Self.watched[activity]?.1 ?? [:] }
}

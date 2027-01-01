// A browser stand-in for Apple's AlarmKit. An app can ask, set, pause and cancel its alarms and timers, and
// sees them count down. But a web page can't ring by itself: one that is due ends as if it was stopped at once.
@_exported import SwiftUI
@_exported import ActivityKit
@_exported import AppIntents

// MARK: - Alarms

/// Foundation's `Locale.Weekday`, which the browser's Foundation doesn't have yet.
public enum _AlarmKitWeekday: String, Codable, CaseIterable, Hashable, Sendable {
    case sunday = "sun", monday = "mon", tuesday = "tue", wednesday = "wed", thursday = "thu", friday = "fri", saturday = "sat"
}

public struct Alarm: Codable, Identifiable, Sendable {
    public struct CountdownDuration: Codable, Hashable, Sendable {
        public var preAlert: TimeInterval?
        public var postAlert: TimeInterval?
        public init(preAlert: TimeInterval?, postAlert: TimeInterval?) {
            self.preAlert = preAlert
            self.postAlert = postAlert
        }
    }

    public enum Schedule: Codable, Hashable, Sendable {
        case fixed(Date), relative(Relative)

        public struct Relative: Codable, Hashable, Sendable {
            public struct Time: Codable, Hashable, Sendable {
                public var hour: Int
                public var minute: Int
                public init(hour: Int, minute: Int) {
                    self.hour = hour
                    self.minute = minute
                }
            }
            public enum Recurrence: Codable, Hashable, Sendable { case never, weekly([_AlarmKitWeekday]) }

            public var time: Time
            public var repeats: Recurrence
            public init(time: Time, repeats: Recurrence = .never) {
                self.time = time
                self.repeats = repeats
            }

            fileprivate var weekdays: [_AlarmKitWeekday] {
                if case .weekly(let days) = repeats { days } else { [] }
            }
        }
    }

    public enum State: Codable, Hashable, Sendable { case scheduled, countdown, paused, alerting }

    public let id: UUID
    public var schedule: Schedule?
    public var countdownDuration: CountdownDuration?
    public internal(set) var state: State
}

/// An alarm the manager keeps, with when it is due or, when paused, how long it has left.
private struct Kept: Codable {
    var alarm: Alarm
    var due: Date?
    var left: TimeInterval?

    var isRepeating: Bool {
        if case .relative(let relative)? = alarm.schedule { !relative.weekdays.isEmpty } else { false }
    }

    /// The next moment its schedule names.
    func next(after now: Date) -> Date? {
        switch alarm.schedule {
        case nil: return nil
        case .fixed(let date)?: return date
        case .relative(let relative)?:
            let calendar = Calendar.current
            let days = relative.weekdays.compactMap { _AlarmKitWeekday.allCases.firstIndex(of: $0) }.map { $0 + 1 }
            for offset in 0...7 {
                guard let day = calendar.date(byAdding: .day, value: offset, to: now),
                      let date = calendar.date(bySettingHour: relative.time.hour, minute: relative.time.minute, second: 0, of: day) else { continue }
                if date > now, days.isEmpty || days.contains(calendar.component(.weekday, from: date)) { return date }
            }
            return nil
        }
    }
}

// MARK: - The manager

public final class AlarmManager: @unchecked Sendable {
    public enum AuthorizationState: Codable, Hashable, Sendable { case notDetermined, denied, authorized }
    public enum AlarmError: Error, Hashable, Sendable { case maximumLimitReached }

    public struct AlarmConfiguration<Metadata: AlarmMetadata> {
        let countdownDuration: Alarm.CountdownDuration?
        let schedule: Alarm.Schedule?

        public init(
            countdownDuration: Alarm.CountdownDuration? = nil, schedule: Alarm.Schedule? = nil, attributes: AlarmAttributes<Metadata>,
            appEntityIdentifier: EntityIdentifier? = nil, stopIntent: (any LiveActivityIntent)? = nil,
            secondaryIntent: (any LiveActivityIntent)? = nil, sound: AlertConfiguration.AlertSound = .default
        ) {
            self.countdownDuration = countdownDuration
            self.schedule = schedule
        }
        public static func alarm(
            schedule: Alarm.Schedule? = nil, attributes: AlarmAttributes<Metadata>, appEntityIdentifier: EntityIdentifier? = nil,
            stopIntent: (any LiveActivityIntent)? = nil, secondaryIntent: (any LiveActivityIntent)? = nil, sound: AlertConfiguration.AlertSound = .default
        ) -> AlarmConfiguration { AlarmConfiguration(schedule: schedule, attributes: attributes) }
        public static func timer(
            duration: TimeInterval, attributes: AlarmAttributes<Metadata>, appEntityIdentifier: EntityIdentifier? = nil,
            stopIntent: (any LiveActivityIntent)? = nil, secondaryIntent: (any LiveActivityIntent)? = nil, sound: AlertConfiguration.AlertSound = .default
        ) -> AlarmConfiguration { AlarmConfiguration(countdownDuration: .init(preAlert: duration, postAlert: nil), attributes: attributes) }
    }

    public struct AlarmUpdates: AsyncSequence {
        public typealias Element = [Alarm]
        let stream: AsyncStream<[Alarm]>
        public struct Iterator: AsyncIteratorProtocol {
            var base: AsyncStream<[Alarm]>.Iterator
            public mutating func next() async -> [Alarm]? { await base.next() }
        }
        public func makeAsyncIterator() -> Iterator { Iterator(base: stream.makeAsyncIterator()) }
    }
    public struct AlarmAuthorizationStateUpdates: AsyncSequence {
        public typealias Element = AuthorizationState
        let stream: AsyncStream<AuthorizationState>
        public struct Iterator: AsyncIteratorProtocol {
            var base: AsyncStream<AuthorizationState>.Iterator
            public mutating func next() async -> AuthorizationState? { await base.next() }
        }
        public func makeAsyncIterator() -> Iterator { Iterator(base: stream.makeAsyncIterator()) }
    }

    public static let shared = AlarmManager()

    private static let alarmsKey = "_AlarmKit.alarms"
    private static let authorizationKey = "_AlarmKit.isAuthorized"
    private var kept: [Kept] = []
    private var wait: Task<Void, Never>?
    private var alarmListeners: [UUID: AsyncStream<[Alarm]>.Continuation] = [:]
    private var authorizationListeners: [UUID: AsyncStream<AuthorizationState>.Continuation] = [:]

    private init() {
        authorizationState = UserDefaults.standard.bool(forKey: Self.authorizationKey) ? .authorized : .notDetermined
        if let data = UserDefaults.standard.data(forKey: Self.alarmsKey), let saved = try? JSONDecoder().decode([Kept].self, from: data) { kept = saved }
        _ = endDue()
        waitForNext()
    }

    public private(set) var authorizationState: AuthorizationState
    public func requestAuthorization() async throws -> AuthorizationState {
        if authorizationState == .notDetermined {
            authorizationState = .authorized
            UserDefaults.standard.set(true, forKey: Self.authorizationKey)
            authorizationListeners.values.forEach { $0.yield(.authorized) }
        }
        return authorizationState
    }
    public var authorizationUpdates: some AsyncSequence<AuthorizationState, Never> {
        let (stream, continuation) = AsyncStream.makeStream(of: AuthorizationState.self)
        let id = UUID()
        authorizationListeners[id] = continuation
        continuation.onTermination = { [weak self] _ in self?.authorizationListeners[id] = nil }
        return stream
    }

    public var alarms: [Alarm] {
        get throws {
            if endDue() { changed() }
            return kept.map(\.alarm)
        }
    }
    public var alarmUpdates: some AsyncSequence<[Alarm], Never> {
        let (stream, continuation) = AsyncStream.makeStream(of: [Alarm].self)
        let id = UUID()
        alarmListeners[id] = continuation
        continuation.onTermination = { [weak self] _ in self?.alarmListeners[id] = nil }
        return stream
    }

    @discardableResult
    public func schedule<Metadata: AlarmMetadata>(id: Alarm.ID, configuration: AlarmConfiguration<Metadata>) async throws -> Alarm {
        guard try await requestAuthorization() == .authorized else { throw Self.error("Alarms aren’t allowed") }
        guard !kept.contains(where: { $0.alarm.id == id }) else { throw Self.error("An alarm with this identifier exists already") }
        let preAlert = configuration.countdownDuration?.preAlert
        guard configuration.schedule != nil || preAlert != nil else { throw Self.error("An alarm needs a schedule or a countdown") }
        let now = Date()
        var new = Kept(alarm: Alarm(
            id: id, schedule: configuration.schedule, countdownDuration: configuration.countdownDuration,
            state: configuration.schedule == nil ? .countdown : .scheduled))
        new.due = configuration.schedule == nil ? now + (preAlert ?? 0) : new.next(after: now)
        kept.append(new)
        changed()
        return new.alarm
    }

    /// Starts the countdown now: again after an alert, or before the alarm is due.
    public func countdown(id: Alarm.ID) throws {
        try change(id) { kept in
            guard let duration = kept.alarm.countdownDuration?.postAlert ?? kept.alarm.countdownDuration?.preAlert else { return false }
            kept.alarm.state = .countdown
            kept.due = Date() + duration
            return true
        }
    }
    public func pause(id: Alarm.ID) throws {
        try change(id) { kept in
            guard kept.alarm.state == .countdown, let due = kept.due else { return false }
            kept.alarm.state = .paused
            kept.left = max(0, due.timeIntervalSinceNow)
            kept.due = nil
            return true
        }
    }
    public func resume(id: Alarm.ID) throws {
        try change(id) { kept in
            guard kept.alarm.state == .paused, let left = kept.left else { return false }
            kept.alarm.state = .countdown
            kept.due = Date() + left
            kept.left = nil
            return true
        }
    }
    /// Ends this alert. A repeating alarm waits for its next day, any other is gone.
    public func stop(id: Alarm.ID) throws {
        try change(id) { $0.alarm.state = .alerting; return true }
    }
    public func cancel(id: Alarm.ID) throws {
        guard let index = kept.firstIndex(where: { $0.alarm.id == id }) else { throw Self.error("No alarm has this identifier") }
        kept.remove(at: index)
        changed()
    }

    private func change(_ id: Alarm.ID, _ body: (inout Kept) -> Bool) throws {
        guard let index = kept.firstIndex(where: { $0.alarm.id == id }) else { throw Self.error("No alarm has this identifier") }
        guard body(&kept[index]) else { throw Self.error("The alarm can’t do this now") }
        _ = endDue()
        changed()
    }

    /// Ends the alarms that are due, or that were stopped. True if there were any.
    private func endDue() -> Bool {
        let now = Date()
        var hasEnded = false
        kept = kept.compactMap { one in
            guard one.alarm.state == .alerting || (one.due.map { $0 <= now } ?? false) else { return one }
            hasEnded = true
            guard one.isRepeating else { return nil }
            var again = one
            again.alarm.state = .scheduled
            again.due = one.next(after: now)
            return again
        }
        return hasEnded
    }

    private func changed() {
        UserDefaults.standard.set(try? JSONEncoder().encode(kept), forKey: Self.alarmsKey)
        let alarms = kept.map(\.alarm)
        alarmListeners.values.forEach { $0.yield(alarms) }
        waitForNext()
    }

    private func waitForNext() {
        wait?.cancel()
        guard let due = kept.compactMap(\.due).min() else { return }
        // A browser's timer can't wait for weeks at once.
        let seconds = min(max(0, due.timeIntervalSinceNow), 3600)
        wait = Task { [weak self] in
            try? await Task.sleep(for: .seconds(seconds))
            guard !Task.isCancelled, let self else { return }
            if endDue() { changed() } else { waitForNext() }
        }
    }

    private static func error(_ message: String) -> NSError {
        NSError(domain: "com.apple.AlarmKit.Alarm", code: 0, userInfo: [NSLocalizedDescriptionKey: message])
    }
}

// MARK: - What an alert shows

public protocol AlarmMetadata: Codable, Hashable, Sendable {}

/// A colour as text, to be saved with an alarm.
private struct SavedColor: Codable {
    let resolved: Color.Resolved
    init(_ color: Color) { resolved = color.resolve(in: EnvironmentValues()) }
    init(from decoder: any Decoder) throws { resolved = try Color.Resolved(from: decoder) }
    func encode(to encoder: any Encoder) throws { try resolved.encode(to: encoder) }
}

public struct AlarmButton: Codable, Sendable {
    public var text: LocalizedStringResource
    public var textColor: Color
    public var systemImageName: String
    public init(text: LocalizedStringResource, textColor: Color, systemImageName: String) {
        self.text = text
        self.textColor = textColor
        self.systemImageName = systemImageName
    }

    private enum CodingKeys: String, CodingKey { case text, textColor, systemImageName }
    public init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        text = try values.decode(LocalizedStringResource.self, forKey: .text)
        textColor = Color(try values.decode(SavedColor.self, forKey: .textColor).resolved)
        systemImageName = try values.decode(String.self, forKey: .systemImageName)
    }
    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: CodingKeys.self)
        try values.encode(text, forKey: .text)
        try values.encode(SavedColor(textColor), forKey: .textColor)
        try values.encode(systemImageName, forKey: .systemImageName)
    }
}

public struct AlarmPresentation: Codable, Sendable {
    public struct Alert: Codable, Sendable {
        public enum SecondaryButtonBehavior: Codable, Hashable, Sendable { case countdown, custom }
        public var title: LocalizedStringResource
        public var stopButton: AlarmButton
        public var secondaryButton: AlarmButton?
        public var secondaryButtonBehavior: SecondaryButtonBehavior?
        public init(title: LocalizedStringResource, stopButton: AlarmButton, secondaryButton: AlarmButton? = nil, secondaryButtonBehavior: SecondaryButtonBehavior? = nil) {
            self.title = title
            self.stopButton = stopButton
            self.secondaryButton = secondaryButton
            self.secondaryButtonBehavior = secondaryButtonBehavior
        }
        public init(title: LocalizedStringResource, secondaryButton: AlarmButton? = nil, secondaryButtonBehavior: SecondaryButtonBehavior? = nil) {
            self.init(
                title: title, stopButton: AlarmButton(text: "Stop", textColor: .white, systemImageName: "stop.circle"),
                secondaryButton: secondaryButton, secondaryButtonBehavior: secondaryButtonBehavior)
        }
    }
    public struct Countdown: Codable, Sendable {
        public var title: LocalizedStringResource
        public var pauseButton: AlarmButton?
        public init(title: LocalizedStringResource, pauseButton: AlarmButton? = nil) {
            self.title = title
            self.pauseButton = pauseButton
        }
    }
    public struct Paused: Codable, Sendable {
        public var title: LocalizedStringResource
        public var resumeButton: AlarmButton
        public init(title: LocalizedStringResource, resumeButton: AlarmButton) {
            self.title = title
            self.resumeButton = resumeButton
        }
    }

    public var alert: Alert
    public var countdown: Countdown?
    public var paused: Paused?
    public init(alert: Alert, countdown: Countdown? = nil, paused: Paused? = nil) {
        self.alert = alert
        self.countdown = countdown
        self.paused = paused
    }
}

public struct AlarmPresentationState: Codable, Hashable, Sendable {
    public enum Mode: Codable, Hashable, Sendable {
        case alert(Alert), countdown(Countdown), paused(Paused)

        public struct Alert: Codable, Hashable, Sendable {
            public var time: Alarm.Schedule.Relative.Time
            public init(time: Alarm.Schedule.Relative.Time) { self.time = time }
        }
        public struct Countdown: Codable, Hashable, Sendable {
            public var totalCountdownDuration: TimeInterval
            public var previouslyElapsedDuration: TimeInterval
            public var startDate: Date
            public var fireDate: Date
            public init(totalCountdownDuration: TimeInterval, previouslyElapsedDuration: TimeInterval, startDate: Date, fireDate: Date) {
                self.totalCountdownDuration = totalCountdownDuration
                self.previouslyElapsedDuration = previouslyElapsedDuration
                self.startDate = startDate
                self.fireDate = fireDate
            }
        }
        public struct Paused: Codable, Hashable, Sendable {
            public var totalCountdownDuration: TimeInterval
            public var previouslyElapsedDuration: TimeInterval
            public init(totalCountdownDuration: TimeInterval, previouslyElapsedDuration: TimeInterval) {
                self.totalCountdownDuration = totalCountdownDuration
                self.previouslyElapsedDuration = previouslyElapsedDuration
            }
        }
    }
    public var alarmID: Alarm.ID
    public var mode: Mode
    public init(alarmID: Alarm.ID, mode: Mode) {
        self.alarmID = alarmID
        self.mode = mode
    }
}

public struct AlarmAttributes<Metadata: AlarmMetadata>: ActivityAttributes, Codable, Sendable {
    public typealias ContentState = AlarmPresentationState
    public var presentation: AlarmPresentation
    public var metadata: Metadata?
    public var tintColor: Color
    public init(presentation: AlarmPresentation, metadata: Metadata? = nil, tintColor: Color) {
        self.presentation = presentation
        self.metadata = metadata
        self.tintColor = tintColor
    }

    private enum CodingKeys: String, CodingKey { case presentation, metadata, tintColor }
    public init(from decoder: any Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        presentation = try values.decode(AlarmPresentation.self, forKey: .presentation)
        metadata = try values.decodeIfPresent(Metadata.self, forKey: .metadata)
        tintColor = Color(try values.decode(SavedColor.self, forKey: .tintColor).resolved)
    }
    public func encode(to encoder: any Encoder) throws {
        var values = encoder.container(keyedBy: CodingKeys.self)
        try values.encode(presentation, forKey: .presentation)
        try values.encodeIfPresent(metadata, forKey: .metadata)
        try values.encode(SavedColor(tintColor), forKey: .tintColor)
    }
}

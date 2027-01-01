import CoreData
import Foundation

// Scenes and automations are kept, but nothing starts them: a phone needs a home hub for that, too.

open class HMAction: NSObject, @unchecked Sendable {
    public let uniqueIdentifier = UUID()
    init(_nothing: Void) { super.init() }
}

/// Sets a characteristic to a value.
open class HMCharacteristicWriteAction<TargetValueType: NSCopying>: HMAction, @unchecked Sendable {
    public let characteristic: HMCharacteristic
    open private(set) var targetValue: TargetValueType
    public init(characteristic: HMCharacteristic, targetValue: TargetValueType) {
        self.characteristic = characteristic
        self.targetValue = targetValue
        super.init(_nothing: ())
    }
    @preconcurrency open func updateTargetValue(_ targetValue: TargetValueType, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in self.targetValue = targetValue }
    }
    open func updateTargetValue(_ targetValue: TargetValueType) async throws { self.targetValue = targetValue }
}

/// A scene.
open class HMActionSet: NSObject, @unchecked Sendable {
    open private(set) var name: String
    public let uniqueIdentifier = UUID()
    public let actionSetType: String
    public private(set) final var actions: Set<HMAction> = []
    open var isExecuting: Bool { false }
    open internal(set) var lastExecutionDate: Date?
    private weak var home: HMHome?
    init(name: String, type: String, home: HMHome) {
        self.name = name
        actionSetType = type
        self.home = home
    }
    @preconcurrency open func updateName(_ name: String, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.name = try checked(name, among: (home?.actionSets ?? []).filter { $0 !== self }.map(\.name))
        }
    }
    open func updateName(_ name: String) async throws { try await finish { updateName(name, completionHandler: $0) } }
    @preconcurrency open func addAction(_ action: HMAction, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard actions.insert(action).inserted else { throw HMError(.alreadyExists) }
        }
    }
    open func addAction(_ action: HMAction) async throws { try await finish { addAction(action, completionHandler: $0) } }
    @preconcurrency open func removeAction(_ action: HMAction, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard actions.remove(action) != nil else { throw HMError(.notFound) }
        }
    }
    open func removeAction(_ action: HMAction) async throws { try await finish { removeAction(action, completionHandler: $0) } }
}

/// An automation.
open class HMTrigger: NSObject, @unchecked Sendable {
    open internal(set) var name: String
    public let uniqueIdentifier = UUID()
    open private(set) var isEnabled = false
    open internal(set) var actionSets: [HMActionSet] = []
    open var lastFireDate: Date? { nil }
    weak var home: HMHome?
    init(_name: String) { name = _name }
    @preconcurrency open func updateName(_ name: String, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.name = try checked(name, among: (home?.triggers ?? []).filter { $0 !== self }.map(\.name))
        }
    }
    open func updateName(_ name: String) async throws { try await finish { updateName(name, completionHandler: $0) } }
    @preconcurrency open func enable(_ enable: Bool, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard home != nil else { throw HMError(.objectNotAssociatedToAnyHome) }
            guard !enable || !actionSets.isEmpty else { throw HMError(.noRegisteredActionSets) }
            isEnabled = enable
        }
    }
    open func enable(_ enable: Bool) async throws { try await finish { self.enable(enable, completionHandler: $0) } }
    @preconcurrency open func addActionSet(_ actionSet: HMActionSet, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard !actionSets.contains(actionSet) else { throw HMError(.alreadyExists) }
            actionSets.append(actionSet)
        }
    }
    open func addActionSet(_ actionSet: HMActionSet) async throws { try await finish { addActionSet(actionSet, completionHandler: $0) } }
    @preconcurrency open func removeActionSet(_ actionSet: HMActionSet, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            guard actionSets.contains(actionSet) else { throw HMError(.notFound) }
            actionSets.removeAll { $0 == actionSet }
        }
    }
    open func removeActionSet(_ actionSet: HMActionSet) async throws { try await finish { removeActionSet(actionSet, completionHandler: $0) } }
}

/// Starts at a time.
open class HMTimerTrigger: HMTrigger, @unchecked Sendable {
    open private(set) var fireDate: Date
    open private(set) var recurrence: DateComponents?
    open private(set) var timeZone: TimeZone?
    open private(set) var recurrenceCalendar: Calendar?
    public init(name: String, fireDate: Date, recurrence: DateComponents?) {
        self.fireDate = fireDate
        self.recurrence = recurrence
        super.init(_name: name)
    }
    public init(name: String, fireDate: Date, timeZone: TimeZone?, recurrence: DateComponents?, recurrenceCalendar: Calendar?) {
        self.fireDate = fireDate
        self.timeZone = timeZone
        self.recurrence = recurrence
        self.recurrenceCalendar = recurrenceCalendar
        super.init(_name: name)
    }
    @preconcurrency open func updateFireDate(_ fireDate: Date, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.fireDate = fireDate
        }
    }
    open func updateFireDate(_ fireDate: Date) async throws { try await finish { updateFireDate(fireDate, completionHandler: $0) } }
    @preconcurrency open func updateTimeZone(_ timeZone: TimeZone?, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.timeZone = timeZone
        }
    }
    open func updateTimeZone(_ timeZone: TimeZone?) async throws { try await finish { updateTimeZone(timeZone, completionHandler: $0) } }
    @preconcurrency open func updateRecurrence(_ recurrence: DateComponents?, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.recurrence = recurrence
        }
    }
    open func updateRecurrence(_ recurrence: DateComponents?) async throws { try await finish { updateRecurrence(recurrence, completionHandler: $0) } }
}

public enum HMEventTriggerActivationState: UInt, Sendable {
    case disabled = 0, disabledNoHomeHub, disabledNoCompatibleHomeHub, disabledNoLocationServicesAuthorization, enabled
}

/// Starts when something happens.
open class HMEventTrigger: HMTrigger, @unchecked Sendable {
    open private(set) var events: [HMEvent]
    open private(set) var endEvents: [HMEvent]
    open private(set) var recurrences: [DateComponents]?
    open private(set) var predicate: NSPredicate?
    open private(set) var executeOnce = false
    open var triggerActivationState: HMEventTriggerActivationState { isEnabled ? .disabledNoHomeHub : .disabled }

    public init(name: String, events: [HMEvent], end endEvents: [HMEvent]?, recurrences: [DateComponents]?, predicate: NSPredicate?) {
        self.events = events
        self.endEvents = endEvents ?? []
        self.recurrences = recurrences
        self.predicate = predicate
        super.init(_name: name)
    }
    public convenience init(name: String, events: [HMEvent], predicate: NSPredicate?) {
        self.init(name: name, events: events, end: nil, recurrences: nil, predicate: predicate)
    }

    @preconcurrency open func updateEvents(_ events: [HMEvent], completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.events = events
        }
    }
    open func updateEvents(_ events: [HMEvent]) async throws { try await finish { updateEvents(events, completionHandler: $0) } }
    @preconcurrency open func updateEndEvents(_ endEvents: [HMEvent], completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.endEvents = endEvents
        }
    }
    open func updateEndEvents(_ endEvents: [HMEvent]) async throws { try await finish { updateEndEvents(endEvents, completionHandler: $0) } }
    @preconcurrency open func updateRecurrences(_ recurrences: [DateComponents]?, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.recurrences = recurrences
        }
    }
    open func updateRecurrences(_ recurrences: [DateComponents]?) async throws { try await finish { updateRecurrences(recurrences, completionHandler: $0) } }
    @preconcurrency open func updatePredicate(_ predicate: NSPredicate?, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.predicate = predicate
        }
    }
    open func updatePredicate(_ predicate: NSPredicate?) async throws { try await finish { updatePredicate(predicate, completionHandler: $0) } }
    @preconcurrency open func updateExecuteOnce(_ executeOnce: Bool, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in
            self.executeOnce = executeOnce
        }
    }
    open func updateExecuteOnce(_ executeOnce: Bool) async throws { try await finish { updateExecuteOnce(executeOnce, completionHandler: $0) } }
    @preconcurrency open func addEvent(_ event: HMEvent, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in events.append(event) }
    }
    @preconcurrency open func removeEvent(_ event: HMEvent, completionHandler completion: @escaping @Sendable ((any Error)?) -> Void) {
        answer(completion) { [self] in events.removeAll { $0 == event } }
    }

    // MARK: Conditions

    private class func compare(_ key: String, _ type: NSComparisonPredicate.Operator, _ value: Any?) -> NSPredicate {
        NSComparisonPredicate(leftExpression: NSExpression(forKeyPath: key), rightExpression: NSExpression(forConstantValue: value), modifier: .direct, type: type)
    }
    private class func both(_ one: NSPredicate, _ other: NSPredicate) -> NSPredicate { NSCompoundPredicate(andPredicateWithSubpredicates: [one, other]) }

    open class func predicateForEvaluatingTrigger(_ characteristic: HMCharacteristic, relatedBy operatorType: NSComparisonPredicate.Operator, toValue value: Any) -> NSPredicate {
        both(compare(HMCharacteristicKeyPath, .equalTo, characteristic), compare(HMCharacteristicValueKeyPath, operatorType, value))
    }
    open class func predicateForEvaluatingTrigger(occurringBefore dateComponents: DateComponents) -> NSPredicate { compare("time", .lessThan, dateComponents) }
    open class func predicateForEvaluatingTrigger(occurringOn dateComponents: DateComponents) -> NSPredicate { compare("time", .equalTo, dateComponents) }
    open class func predicateForEvaluatingTrigger(occurringAfter dateComponents: DateComponents) -> NSPredicate { compare("time", .greaterThan, dateComponents) }
    open class func predicateForEvaluatingTriggerOccurringBetweenDate(with firstDateComponents: DateComponents, secondDateWith secondDateWithComponents: DateComponents) -> NSPredicate {
        both(predicateForEvaluatingTrigger(occurringAfter: firstDateComponents), predicateForEvaluatingTrigger(occurringBefore: secondDateWithComponents))
    }
    open class func predicateForEvaluatingTrigger(occurringBefore significantEvent: String, applyingOffset offset: DateComponents?) -> NSPredicate {
        compare(significantEvent, .lessThan, offset ?? DateComponents())
    }
    open class func predicateForEvaluatingTrigger(occurringAfter significantEvent: String, applyingOffset offset: DateComponents?) -> NSPredicate {
        compare(significantEvent, .greaterThan, offset ?? DateComponents())
    }
    open class func predicateForEvaluatingTriggerOccurring(beforeSignificantEvent significantEvent: HMSignificantTimeEvent) -> NSPredicate {
        predicateForEvaluatingTrigger(occurringBefore: significantEvent.significantEvent.rawValue, applyingOffset: significantEvent.offset)
    }
    open class func predicateForEvaluatingTriggerOccurring(afterSignificantEvent significantEvent: HMSignificantTimeEvent) -> NSPredicate {
        predicateForEvaluatingTrigger(occurringAfter: significantEvent.significantEvent.rawValue, applyingOffset: significantEvent.offset)
    }
    open class func predicate(forEvaluatingTriggerOccurringBetweenSignificantEvent firstSignificantEvent: HMSignificantTimeEvent, secondSignificantEvent: HMSignificantTimeEvent) -> NSPredicate {
        both(predicateForEvaluatingTriggerOccurring(afterSignificantEvent: firstSignificantEvent), predicateForEvaluatingTriggerOccurring(beforeSignificantEvent: secondSignificantEvent))
    }
    open class func predicateForEvaluatingTrigger(withPresence presenceEvent: HMPresenceEvent) -> NSPredicate { compare(HMPresenceKeyPath, .equalTo, presenceEvent) }
}

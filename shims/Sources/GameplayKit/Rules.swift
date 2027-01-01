import Foundation

// Facts, questions and answers are `any NSObjectProtocol` in Apple's GameplayKit. Texts and numbers aren't objects of that
// kind here, so anything is accepted.

open class GKRule: NSObject {
    /// Rules with a higher one go first.
    open var salience = 0
    private var test: (GKRuleSystem) -> Bool = { _ in false }
    private var act: (GKRuleSystem) -> Void = { _ in }

    public override init() { super.init() }
    public convenience init(blockPredicate predicate: @escaping (GKRuleSystem) -> Bool, action: @escaping (GKRuleSystem) -> Void) {
        self.init()
        test = predicate
        act = action
    }
    public convenience init(predicate: NSPredicate, assertingFact fact: Any, grade: Float) {
        self.init(blockPredicate: { predicate.holds(in: $0) }, action: { $0.assertFact(fact, grade: grade) })
    }
    public convenience init(predicate: NSPredicate, retractingFact fact: Any, grade: Float) {
        self.init(blockPredicate: { predicate.holds(in: $0) }, action: { $0.retractFact(fact, grade: grade) })
    }
    open func evaluatePredicate(in system: GKRuleSystem) -> Bool { test(system) }
    open func performAction(in system: GKRuleSystem) { act(system) }
}

open class GKNSPredicateRule: GKRule {
    open private(set) var predicate: NSPredicate
    public init(predicate: NSPredicate) {
        self.predicate = predicate
        super.init()
    }
    open override func evaluatePredicate(in system: GKRuleSystem) -> Bool { predicate.holds(in: system) }
}

extension NSPredicate {
    /// `$name` in the predicate is the value for that name in the system's state.
    fileprivate func holds(in system: GKRuleSystem) -> Bool {
        var variables: [String: Any] = [:]
        for case let key as String in system.state.allKeys { variables[key] = system.state[key] }
        return evaluate(with: system, substitutionVariables: variables)
    }
}

open class GKRuleSystem: NSObject {
    open private(set) var rules: [GKRule] = []
    open private(set) var agenda: [GKRule] = []
    open private(set) var executed: [GKRule] = []
    open private(set) var state = NSMutableDictionary()
    private var grades: [(fact: Any, grade: Float)] = []
    private var changes = 0

    public override init() { super.init() }

    open func add(_ rule: GKRule) { add([rule]) }
    open func add(_ rules: [GKRule]) {
        self.rules += rules
        agenda = sorted(agenda + rules)
    }
    open func removeAllRules() { (rules, agenda, executed) = ([], [], []) }
    // Rules that are as important as each other keep their order.
    private func sorted(_ rules: [GKRule]) -> [GKRule] {
        rules.enumerated().sorted { ($0.element.salience, $1.offset) > ($1.element.salience, $0.offset) }.map(\.element)
    }

    /// Each rule is used once until `reset()`. When one changes a fact, the rules before it get another chance.
    open func evaluate() {
        var at = 0
        while at < agenda.count {
            let rule = agenda[at], before = changes
            guard rule.evaluatePredicate(in: self) else {
                at += 1
                continue
            }
            agenda.removeAll { $0 === rule }
            executed.append(rule)
            rule.performAction(in: self)
            if changes != before { at = 0 }
        }
    }
    open func reset() {
        agenda = sorted(rules)
        executed = []
        grades = []
        state.removeAllObjects()
    }

    open var facts: [Any] { grades.map(\.fact) }
    open func grade(forFact fact: Any) -> Float { place(of: fact).map { grades[$0].grade } ?? 0 }
    open func assertFact(_ fact: Any) { assertFact(fact, grade: 1) }
    open func assertFact(_ fact: Any, grade: Float) { change(fact, by: grade) }
    open func retractFact(_ fact: Any) { retractFact(fact, grade: 1) }
    open func retractFact(_ fact: Any, grade: Float) { change(fact, by: -grade) }

    /// "And": all of the facts are at least this true.
    open func minimumGrade(forFacts facts: [Any]) -> Float { facts.map { place(of: $0).map { grades[$0].grade } ?? 0 }.min() ?? 0 }
    /// "Or": one of the facts is this true.
    open func maximumGrade(forFacts facts: [Any]) -> Float { facts.map { place(of: $0).map { grades[$0].grade } ?? 0 }.max() ?? 0 }

    private func change(_ fact: Any, by amount: Float) {
        let at = place(of: fact), old = at.map { grades[$0].grade }, new = min(1, max(0, (old ?? 0) + amount))
        guard new != old, old != nil || new > 0 else { return }
        changes += 1
        if let at {
            if new == 0 { grades.remove(at: at) } else { grades[at].grade = new }
        } else { grades.append((fact, new)) }
    }
    private func place(of fact: Any) -> Int? { grades.firstIndex { isSame($0.fact, fact) } }
}

/// Facts, questions and answers are any object or a plain value: a text is equal to the same text as an object.
func isSame(_ a: Any, _ b: Any) -> Bool {
    func object(_ value: Any) -> Any {
        switch value {
        case let text as NSString: String(describing: text)
        case let number as NSNumber: number.doubleValue
        case let number as Int: Double(number)
        case let number as Float: Double(number)
        case let truth as Bool: truth ? 1.0 : 0.0
        default: value
        }
    }
    let first = object(a), second = object(b)
    if let first = first as? AnyHashable, let second = second as? AnyHashable, first == second { return true }
    return (first as? NSObject)?.isEqual(second) ?? false
}

// MARK: - Decision trees

open class GKDecisionNode: NSObject {
    fileprivate enum Way { case value(NSNumber), predicate(NSPredicate), weight(Int), same(Any) }
    fileprivate let attribute: Any
    fileprivate var branches: [(way: Way, node: GKDecisionNode)] = []

    fileprivate init(_ attribute: Any) { self.attribute = attribute }

    @discardableResult
    open func createBranch(value: NSNumber, attribute: Any) -> GKDecisionNode { branch(.value(value), attribute) }
    @discardableResult
    open func createBranch(predicate: NSPredicate, attribute: Any) -> GKDecisionNode { branch(.predicate(predicate), attribute) }
    @discardableResult
    open func createBranch(weight: Int, attribute: Any) -> GKDecisionNode { branch(.weight(weight), attribute) }

    fileprivate func branch(_ way: Way, _ attribute: Any) -> GKDecisionNode {
        let node = GKDecisionNode(attribute)
        branches.append((way, node))
        return node
    }
}

open class GKDecisionTree: NSObject, NSSecureCoding {
    open private(set) var rootNode: GKDecisionNode?
    open var randomSource = GKRandomSource.sharedRandom()

    public init(attribute: Any) { rootNode = GKDecisionNode(attribute) }

    /// Learns from examples which question to ask first: the one whose answers say most about the action.
    public init(examples: [[Any]], actions: [Any], attributes: [Any]) {
        super.init()
        let known = zip(examples, actions).filter { $0.0.count >= attributes.count }.map { (answers: $0.0, action: $0.1) }
        guard !known.isEmpty else { return }

        func groups<T>(_ items: [T], by key: (T) -> Any) -> [(key: Any, items: [T])] {
            var groups: [(key: Any, items: [T])] = []
            for item in items {
                if let at = groups.firstIndex(where: { isSame($0.key, key(item)) }) { groups[at].items.append(item) } else { groups.append((key(item), [item])) }
            }
            return groups
        }
        typealias Example = (answers: [Any], action: Any)
        func disorder(_ examples: [Example]) -> Double {
            groups(examples) { $0.action }.reduce(0) { sum, group in
                let share = Double(group.items.count) / Double(examples.count)
                return sum - share * log(share)
            }
        }
        func attribute(for examples: [Example], _ left: [Int]) -> (Any, question: Int?) {
            let actions = groups(examples) { $0.action }
            let common = actions.max { $0.items.count < $1.items.count }!.key
            let useful = left.filter { question in groups(examples) { $0.answers[question] }.count > 1 }
            guard actions.count > 1, !useful.isEmpty else { return (common, nil) }
            let best = useful.min { a, b in
                func rest(_ question: Int) -> Double { groups(examples) { $0.answers[question] }.reduce(0) { $0 + Double($1.items.count) * disorder($1.items) } }
                return rest(a) < rest(b)
            }!
            return (attributes[best], best)
        }
        func grow(_ node: GKDecisionNode, _ examples: [Example], _ question: Int?, _ left: [Int]) {
            guard let question else { return }
            let others = left.filter { $0 != question }
            for group in groups(examples, by: { $0.answers[question] }) {
                let (next, asked) = attribute(for: group.items, others)
                grow(node.branch(.same(group.key), next), group.items, asked, others)
            }
        }
        let all = Array(attributes.indices), (first, question) = attribute(for: known, all)
        rootNode = GKDecisionNode(first)
        grow(rootNode!, known, question, all)
    }

    // A tree in a file is in a form that only GameplayKit on a device can read.
    public init(url: URL, error: (any Error)?) {}
    public required init?(coder: NSCoder) { nil }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}
    @discardableResult
    open func export(to url: URL, error: (any Error)?) -> Bool { false }

    open func findAction(forAnswers answers: [AnyHashable: Any]) -> Any? {
        guard var node = rootNode else { return nil }
        while !node.branches.isEmpty {
            let answer = answers.first { isSame($0.key.base, node.attribute) }?.value
            guard let next = choose(node.branches, answer) else { return nil }
            node = next
        }
        return node.attribute
    }

    private func choose(_ branches: [(way: GKDecisionNode.Way, node: GKDecisionNode)], _ answer: Any?) -> GKDecisionNode? {
        var total = 0
        for case (.weight(let weight), _) in branches { total += max(0, weight) }
        if total > 0 {
            var place = randomSource.nextInt(upperBound: total)
            for case (.weight(let weight), let node) in branches {
                if place < max(0, weight) { return node }
                place -= max(0, weight)
            }
        }
        guard let answer else { return nil }
        for (way, node) in branches {
            switch way {
            case .value(let value): if isSame(value, answer) { return node }
            case .predicate(let predicate): if predicate.evaluate(with: answer) { return node }
            case .same(let value): if isSame(value, answer) { return node }
            case .weight: continue
            }
        }
        // An answer no example had: the nearest number.
        guard let number = answer as? NSNumber else { return nil }
        return branches.compactMap { branch -> (Double, GKDecisionNode)? in
            guard case .same(let value) = branch.way, let near = value as? NSNumber else { return nil }
            return (abs(near.doubleValue - number.doubleValue), branch.node)
        }.min { $0.0 < $1.0 }?.1
    }
}

import Foundation
import simd

public protocol GKAgentDelegate: NSObjectProtocol {
    func agentWillUpdate(_ agent: GKAgent)
    func agentDidUpdate(_ agent: GKAgent)
}
extension GKAgentDelegate {
    public func agentWillUpdate(_ agent: GKAgent) {}
    public func agentDidUpdate(_ agent: GKAgent) {}
}

/// Something that moves by itself toward its goals.
open class GKAgent: GKComponent {
    open weak var delegate: (any GKAgentDelegate)?
    open var behavior: GKBehavior?
    open var mass: Float = 1
    open var radius: Float = 0.5
    open var speed: Float = 0
    open var maxAcceleration: Float = 1
    open var maxSpeed: Float = 1

    public override init() { super.init() }
    public required init?(coder: NSCoder) { super.init(coder: coder) }

    // Goals see both kinds of agent in three dimensions.
    var place: SIMD3<Float> { .zero }
    var facing: SIMD3<Float> { SIMD3(1, 0, 0) }
    var moving: SIMD3<Float> { facing * speed }
    func go(to place: SIMD3<Float>, facing: SIMD3<Float>) {}

    fileprivate func step(_ seconds: TimeInterval) {
        delegate?.agentWillUpdate(self)
        var velocity = moving
        if let behavior {
            let push = limited(behavior.push(on: self, seconds) / max(mass, 1e-6), maxAcceleration)
            velocity = limited(velocity + push * Float(seconds), maxSpeed)
        }
        speed = simd_length(velocity)
        go(to: place + velocity * Float(seconds), facing: speed > 1e-6 ? velocity / speed : facing)
        delegate?.agentDidUpdate(self)
    }
}

private func limited(_ vector: SIMD3<Float>, _ most: Float) -> SIMD3<Float> {
    let length = simd_length(vector)
    return length > most ? vector * (max(0, most) / length) : vector
}
private func direction(_ vector: SIMD3<Float>) -> SIMD3<Float> {
    let length = simd_length(vector)
    return length > 1e-6 ? vector / length : .zero
}

open class GKAgent2D: GKAgent {
    open var position: SIMD2<Float> = .zero
    /// Around the z-axis: at 0 the agent faces right.
    open var rotation: Float = 0
    open var velocity: SIMD2<Float> { SIMD2(cos(rotation), sin(rotation)) * speed }
    open override func update(deltaTime seconds: TimeInterval) { step(seconds) }

    override var place: SIMD3<Float> { SIMD3(position, 0) }
    override var facing: SIMD3<Float> { SIMD3(cos(rotation), sin(rotation), 0) }
    override func go(to place: SIMD3<Float>, facing: SIMD3<Float>) {
        position = SIMD2(place.x, place.y)
        if simd_dot(facing, self.facing) < 0.999999 { rotation = atan2(facing.y, facing.x) }
    }
}

open class GKAgent3D: GKAgent {
    open var position: SIMD3<Float> = .zero
    open var rightHanded = true
    open var rotation = simd_float3x3(1)
    open var velocity: SIMD3<Float> { facing * speed }
    open override func update(deltaTime seconds: TimeInterval) { step(seconds) }

    override var place: SIMD3<Float> { position }
    override var facing: SIMD3<Float> { rightHanded ? -rotation.columns.2 : rotation.columns.2 }
    override func go(to place: SIMD3<Float>, facing: SIMD3<Float>) {
        position = place
        guard simd_dot(facing, self.facing) < 0.999999 else { return }
        let back = rightHanded ? -facing : facing
        let right = direction(simd_cross(abs(back.y) > 0.999 ? SIMD3(0, 0, 1) : SIMD3(0, 1, 0), back))
        rotation = simd_float3x3(right, simd_cross(back, right), back)
    }
}

// MARK: - Goals

open class GKGoal: NSObject, NSCopying {
    private let push: (GKAgent, TimeInterval) -> SIMD3<Float>
    private init(_ push: @escaping (GKAgent, TimeInterval) -> SIMD3<Float>) { self.push = push }
    open func copy(with zone: NSZone? = nil) -> Any { GKGoal(push) }
    func push(on agent: GKAgent, _ seconds: TimeInterval) -> SIMD3<Float> { push(agent, seconds) }

    /// The change that makes the agent go that way as fast as it can.
    private static func toward(_ way: SIMD3<Float>, _ agent: GKAgent) -> SIMD3<Float> { direction(way) * agent.maxSpeed - agent.moving }

    public convenience init(toSeekAgent agent: GKAgent) {
        self.init { me, _ in Self.toward(agent.place - me.place, me) }
    }
    public convenience init(toFleeAgent agent: GKAgent) {
        self.init { me, _ in Self.toward(me.place - agent.place, me) }
    }
    public convenience init(toReachTargetSpeed targetSpeed: Float) {
        self.init { me, _ in me.facing * (targetSpeed - me.speed) }
    }
    public convenience init(toWander speed: Float) {
        var turn: Float = 0
        self.init { me, seconds in
            turn = max(-1, min(1, turn + .random(in: -4...4) * Float(min(seconds, 0.1))))
            let ahead = me.facing, side = simd_cross(SIMD3(0, 0, 1), ahead)
            return (ahead * cos(turn) + (side == .zero ? SIMD3(1, 0, 0) : side) * sin(turn)) * speed - me.moving
        }
    }
    public convenience init(toInterceptAgent target: GKAgent, maxPredictionTime: TimeInterval) {
        self.init { me, _ in
            let time = min(simd_distance(target.place, me.place) / max(me.speed, me.maxSpeed, 1e-6), Float(maxPredictionTime))
            return Self.toward(target.place + target.moving * time - me.place, me)
        }
    }

    // MARK: Staying clear

    public convenience init(toAvoid agents: [GKAgent], maxPredictionTime: TimeInterval) {
        self.init { me, _ in
            Self.avoid(me, agents.filter { $0 !== me }.map { ($0.place, $0.moving, $0.radius) }, Float(maxPredictionTime))
        }
    }
    public convenience init(toAvoidAgents agents: [GKAgent], maxPredictionTime: TimeInterval) { self.init(toAvoid: agents, maxPredictionTime: maxPredictionTime) }
    public convenience init(toAvoid obstacles: [GKObstacle], maxPredictionTime: TimeInterval) {
        self.init { me, _ in
            Self.avoid(me, obstacles.compactMap { obstacle in
                switch obstacle {
                case let circle as GKCircleObstacle: return (SIMD3(circle.position, 0), .zero, circle.radius)
                case let sphere as GKSphereObstacle: return (sphere.position, .zero, sphere.radius)
                case let polygon as GKPolygonObstacle where !polygon.points.isEmpty:
                    // The circle around it.
                    let center = polygon.points.reduce(.zero, +) / Float(polygon.points.count)
                    return (SIMD3(center, 0), .zero, polygon.points.map { simd_distance($0, center) }.max() ?? 0)
                default: return nil
                }
            }, Float(maxPredictionTime))
        }
    }
    public convenience init(toAvoidObstacles obstacles: [GKObstacle], maxPredictionTime: TimeInterval) { self.init(toAvoid: obstacles, maxPredictionTime: maxPredictionTime) }

    /// Turns away from the first thing the agent would run into.
    private static func avoid(_ me: GKAgent, _ things: [(place: SIMD3<Float>, moving: SIMD3<Float>, radius: Float)], _ most: Float) -> SIMD3<Float> {
        var first = Float.infinity, away = SIMD3<Float>.zero
        for thing in things {
            let offset = me.place - thing.place, speed = me.moving - thing.moving, room = me.radius + thing.radius
            let square = simd_length_squared(speed), time = square > 1e-9 ? min(max(0, -simd_dot(offset, speed) / square), most) : 0
            let nearest = offset + speed * time
            guard simd_length(nearest) < room, time < first else { continue }
            first = time
            away = direction(nearest)
            // Straight at it: to one side.
            if simd_length(nearest) < room * 0.01 { away = direction(simd_cross(SIMD3(0, 0, 1), me.facing)) }
        }
        return away * me.maxAcceleration
    }

    // MARK: Groups

    private static func near(_ me: GKAgent, _ agents: [GKAgent], _ maxDistance: Float, _ maxAngle: Float) -> [GKAgent] {
        agents.filter { other in
            let offset = other.place - me.place, distance = simd_length(offset)
            return other !== me && distance <= maxDistance && (distance < 1e-6 || acos(max(-1, min(1, simd_dot(offset / distance, me.facing)))) <= maxAngle)
        }
    }
    public convenience init(toSeparateFrom agents: [GKAgent], maxDistance: Float, maxAngle: Float) {
        self.init { me, _ in
            let near = Self.near(me, agents, maxDistance, maxAngle)
            return near.isEmpty ? .zero : Self.toward(near.reduce(.zero) { $0 + (me.place - $1.place) / max(simd_distance_squared(me.place, $1.place), 1e-6) }, me)
        }
    }
    public convenience init(toSeparateFromAgents agents: [GKAgent], maxDistance: Float, maxAngle: Float) { self.init(toSeparateFrom: agents, maxDistance: maxDistance, maxAngle: maxAngle) }
    public convenience init(toAlignWith agents: [GKAgent], maxDistance: Float, maxAngle: Float) {
        self.init { me, _ in
            let near = Self.near(me, agents, maxDistance, maxAngle)
            return near.isEmpty ? .zero : (direction(near.reduce(.zero) { $0 + $1.facing }) - me.facing) * max(me.speed, me.maxSpeed / 2)
        }
    }
    public convenience init(toAlignWithAgents agents: [GKAgent], maxDistance: Float, maxAngle: Float) { self.init(toAlignWith: agents, maxDistance: maxDistance, maxAngle: maxAngle) }
    public convenience init(toCohereWith agents: [GKAgent], maxDistance: Float, maxAngle: Float) {
        self.init { me, _ in
            let near = Self.near(me, agents, maxDistance, maxAngle)
            return near.isEmpty ? .zero : Self.toward(near.reduce(.zero) { $0 + $1.place } / Float(near.count) - me.place, me)
        }
    }
    public convenience init(toCohereWithAgents agents: [GKAgent], maxDistance: Float, maxAngle: Float) { self.init(toCohereWith: agents, maxDistance: maxDistance, maxAngle: maxAngle) }

    // MARK: Paths

    public convenience init(toFollow path: GKPath, maxPredictionTime: TimeInterval, forward: Bool) {
        self.init { me, _ in
            let soon = max(me.speed, me.maxSpeed / 2) * Float(maxPredictionTime), now = path.nearest(to: me.place)
            let later = path.nearest(to: me.place + me.facing * soon)
            let isRight = (later.along - now.along > 0) == forward && later.along != now.along
            if isRight, later.distance < path.radius { return Self.toward(me.moving == .zero ? path.point(along: now.along + (forward ? soon : -soon)) - me.place : me.moving, me) }
            return Self.toward(path.point(along: now.along + (forward ? 1 : -1) * max(soon, path.radius * 0.5, 1e-3)) - me.place, me)
        }
    }
    public convenience init(toFollowPath path: GKPath, maxPredictionTime: TimeInterval, forward: Bool) { self.init(toFollow: path, maxPredictionTime: maxPredictionTime, forward: forward) }
    public convenience init(toStayOn path: GKPath, maxPredictionTime: TimeInterval) {
        self.init { me, _ in
            let later = path.nearest(to: me.place + me.moving * Float(maxPredictionTime))
            return later.distance < path.radius ? .zero : Self.toward(later.point - me.place, me)
        }
    }
    public convenience init(toStayOnPath path: GKPath, maxPredictionTime: TimeInterval) { self.init(toStayOn: path, maxPredictionTime: maxPredictionTime) }
}

open class GKPath: NSObject {
    open var radius: Float
    open var isCyclical: Bool
    private let points: [SIMD3<Float>]

    private init(_ points: [SIMD3<Float>], _ radius: Float, _ cyclical: Bool) {
        self.points = points
        self.radius = radius
        isCyclical = cyclical
    }
    public convenience init(points: [SIMD2<Float>], radius: Float, cyclical: Bool) { self.init(points.map { SIMD3($0, 0) }, radius, cyclical) }
    public convenience init(points: [SIMD3<Float>], radius: Float, cyclical: Bool) { self.init(points, radius, cyclical) }
    public convenience init(graphNodes: [GKGraphNode], radius: Float) {
        self.init(graphNodes.compactMap { node in
            switch node {
            case let node as GKGraphNode2D: SIMD3(node.position, 0)
            case let node as GKGraphNode3D: node.position
            case let node as GKGridGraphNode: SIMD3(Float(node.gridPosition.x), Float(node.gridPosition.y), 0)
            default: nil
            }
        }, radius, false)
    }
    open var numPoints: Int { points.count }
    open func float2(at index: Int) -> SIMD2<Float> { SIMD2(points[index].x, points[index].y) }
    open func float3(at index: Int) -> SIMD3<Float> { points[index] }
    open func point(at index: Int) -> SIMD2<Float> { float2(at: index) }

    private var sides: [(from: SIMD3<Float>, to: SIMD3<Float>, length: Float)] {
        guard let first = points.first else { return [] }
        let ends = Array(points.dropFirst()) + (isCyclical || points.count == 1 ? [first] : [])
        return zip(points, ends).map { ($0, $1, simd_distance($0, $1)) }
    }
    /// The nearest place on the path, how far along the path that is, and how far away.
    func nearest(to place: SIMD3<Float>) -> (point: SIMD3<Float>, along: Float, distance: Float) {
        var best = (point: place, along: Float(0), distance: Float.infinity), along: Float = 0
        for side in sides {
            let part = side.length > 0 ? max(0, min(1, simd_dot(place - side.from, side.to - side.from) / (side.length * side.length))) : 0
            let point = side.from + (side.to - side.from) * part, distance = simd_distance(point, place)
            if distance < best.distance { best = (point, along + part * side.length, distance) }
            along += side.length
        }
        return best
    }
    func point(along: Float) -> SIMD3<Float> {
        let sides = sides, total = sides.reduce(0) { $0 + $1.length }
        guard let last = sides.last, total > 0 else { return points.first ?? .zero }
        var left = isCyclical ? along - total * (along / total).rounded(.down) : max(0, min(total, along))
        for side in sides {
            if left <= side.length, side.length > 0 { return side.from + (side.to - side.from) * (left / side.length) }
            left -= side.length
        }
        return last.to
    }
}

// MARK: - Behaviors

open class GKBehavior: NSObject, NSCopying, Sequence {
    fileprivate var goals: [(goal: GKGoal, weight: Float)] = []

    public override init() { super.init() }
    public convenience init(goal: GKGoal, weight: Float) {
        self.init()
        setWeight(weight, for: goal)
    }
    public convenience init(goals: [GKGoal]) {
        self.init()
        for goal in goals { setWeight(1, for: goal) }
    }
    public convenience init(goals: [GKGoal], andWeights weights: [NSNumber]) {
        self.init()
        for (goal, weight) in zip(goals, weights) { setWeight(weight.floatValue, for: goal) }
    }
    public convenience init(weightedGoals: [GKGoal: NSNumber]) {
        self.init()
        for (goal, weight) in weightedGoals { setWeight(weight.floatValue, for: goal) }
    }
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = GKBehavior()
        copy.goals = goals
        return copy
    }

    open var goalCount: Int { goals.count }
    open func setWeight(_ weight: Float, for goal: GKGoal) {
        if let at = goals.firstIndex(where: { $0.goal === goal }) { goals[at].weight = weight } else { goals.append((goal, weight)) }
    }
    open func weight(for goal: GKGoal) -> Float { goals.first { $0.goal === goal }?.weight ?? 0 }
    open func remove(_ goal: GKGoal) { goals.removeAll { $0.goal === goal } }
    open func removeAllGoals() { goals = [] }
    open subscript(idx: Int) -> GKGoal { goals[idx].goal }
    open subscript(goal: GKGoal) -> NSNumber! {
        get { goals.first { $0.goal === goal }.map { NSNumber(value: $0.weight) } }
        set { if let newValue { setWeight(newValue.floatValue, for: goal) } else { remove(goal) } }
    }
    public func makeIterator() -> IndexingIterator<[GKGoal]> { goals.map(\.goal).makeIterator() }

    func push(on agent: GKAgent, _ seconds: TimeInterval) -> SIMD3<Float> { goals.reduce(.zero) { $0 + $1.goal.push(on: agent, seconds) * $1.weight } }
}

open class GKCompositeBehavior: GKBehavior {
    private var behaviors: [(behavior: GKBehavior, weight: Float)] = []

    public convenience init(behaviors: [GKBehavior]) {
        self.init()
        for behavior in behaviors { setWeight(1, for: behavior) }
    }
    public convenience init(behaviors: [GKBehavior], andWeights weights: [NSNumber]) {
        self.init()
        for (behavior, weight) in zip(behaviors, weights) { setWeight(weight.floatValue, for: behavior) }
    }
    open override func copy(with zone: NSZone? = nil) -> Any {
        let copy = GKCompositeBehavior()
        (copy.goals, copy.behaviors) = (goals, behaviors)
        return copy
    }

    open var behaviorCount: Int { behaviors.count }
    open func setWeight(_ weight: Float, for behavior: GKBehavior) {
        if let at = behaviors.firstIndex(where: { $0.behavior === behavior }) { behaviors[at].weight = weight } else { behaviors.append((behavior, weight)) }
    }
    open func weight(for behavior: GKBehavior) -> Float { behaviors.first { $0.behavior === behavior }?.weight ?? 0 }
    open func remove(_ behavior: GKBehavior) { behaviors.removeAll { $0.behavior === behavior } }
    open func removeAllBehaviors() { behaviors = [] }
    @_disfavoredOverload
    open subscript(idx: Int) -> GKBehavior { behaviors[idx].behavior }
    open subscript(behavior: GKBehavior) -> NSNumber {
        get { NSNumber(value: weight(for: behavior)) }
        set { setWeight(newValue.floatValue, for: behavior) }
    }

    override func push(on agent: GKAgent, _ seconds: TimeInterval) -> SIMD3<Float> {
        behaviors.reduce(super.push(on: agent, seconds)) { $0 + $1.behavior.push(on: agent, seconds) * $1.weight }
    }
}

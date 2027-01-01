// A browser version of Apple's GameplayKit: states, entities, rules, paths, agents, strategists, random numbers and
// noise, all calculated for real. A seed gives the same numbers on each run, but not the numbers an iPhone gives.
// Scene files (.sks) can't be read here, so a scene from a file is nil.
@_exported import Foundation
@_exported import SceneKit
@_exported import SpriteKit
@_exported import simd

public var GK_VERSION: Int32 { 80_000_000 }

// MARK: - States

open class GKState: NSObject {
    open internal(set) weak var stateMachine: GKStateMachine?
    public override init() { super.init() }
    open func isValidNextState(_ stateClass: AnyClass) -> Bool { true }
    open func didEnter(from previousState: GKState?) {}
    open func update(deltaTime seconds: TimeInterval) {}
    open func willExit(to nextState: GKState) {}
}

open class GKStateMachine: NSObject {
    open private(set) var currentState: GKState?
    private var states: [ObjectIdentifier: GKState] = [:]

    public init(states: [GKState]) {
        super.init()
        for state in states {
            self.states[ObjectIdentifier(type(of: state))] = state
            state.stateMachine = self
        }
    }

    open func state<StateType: GKState>(forClass stateClass: StateType.Type) -> StateType? { states[ObjectIdentifier(stateClass)] as? StateType }

    open func canEnterState(_ stateClass: AnyClass) -> Bool {
        states[ObjectIdentifier(stateClass)] != nil && currentState?.isValidNextState(stateClass) ?? true
    }

    @discardableResult
    open func enter(_ stateClass: AnyClass) -> Bool {
        guard canEnterState(stateClass), let next = states[ObjectIdentifier(stateClass)] else { return false }
        let previous = currentState
        previous?.willExit(to: next)
        currentState = next
        next.didEnter(from: previous)
        return true
    }

    open func update(deltaTime sec: TimeInterval) { currentState?.update(deltaTime: sec) }
}

// MARK: - Entities and components

open class GKComponent: NSObject, NSCopying, NSSecureCoding {
    open internal(set) weak var entity: GKEntity?
    public override init() { super.init() }
    public required init?(coder: NSCoder) { super.init() }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}
    /// A component can only make a copy of itself in its own class, so this one is itself.
    open func copy(with zone: NSZone? = nil) -> Any { self }
    open func didAddToEntity() {}
    open func willRemoveFromEntity() {}
    open func update(deltaTime seconds: TimeInterval) {}
}

open class GKEntity: NSObject, NSCopying, NSSecureCoding {
    open private(set) var components: [GKComponent] = []
    public override init() { super.init() }
    public required init?(coder: NSCoder) { super.init() }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = GKEntity()
        for component in components { if let one = component.copy() as? GKComponent, one !== component { copy.addComponent(one) } }
        return copy
    }

    /// An entity has one component of each class: a second one takes the place of the first.
    open func addComponent(_ component: GKComponent) {
        if component.entity === self, components.contains(where: { $0 === component }) { return }
        if let old = component.entity { old.take(component) }
        if let same = components.first(where: { type(of: $0) == type(of: component) }) { take(same) }
        components.append(component)
        component.entity = self
        component.didAddToEntity()
    }

    open func component<ComponentType: GKComponent>(ofType componentClass: ComponentType.Type) -> ComponentType? {
        let found = components.first { type(of: $0) == componentClass } ?? components.first { $0 is ComponentType }
        return found as? ComponentType
    }

    open func removeComponent<ComponentType: GKComponent>(ofType componentClass: ComponentType.Type) {
        if let component = component(ofType: componentClass) { take(component) }
    }

    private func take(_ component: GKComponent) {
        component.willRemoveFromEntity()
        components.removeAll { $0 === component }
        component.entity = nil
    }

    open func update(deltaTime seconds: TimeInterval) {
        for component in components { component.update(deltaTime: seconds) }
    }
}

open class GKComponentSystem<ComponentType: GKComponent>: NSObject, Sequence {
    open private(set) var components: [ComponentType] = []
    open private(set) var componentClass: AnyClass

    public init(componentClass cls: AnyClass) { componentClass = cls }

    open subscript(idx: Int) -> ComponentType { components[idx] }
    open func classForGenericArgument(at index: Int) -> AnyClass { ComponentType.self }
    public func makeIterator() -> IndexingIterator<[ComponentType]> { components.makeIterator() }

    open func addComponent(_ component: ComponentType) {
        if !components.contains(where: { $0 === component }) { components.append(component) }
    }
    open func addComponent(foundIn entity: GKEntity) { found(in: entity).forEach(addComponent) }
    open func removeComponent(_ component: ComponentType) { components.removeAll { $0 === component } }
    open func removeComponent(foundIn entity: GKEntity) { found(in: entity).forEach(removeComponent) }
    open func update(deltaTime seconds: TimeInterval) {
        for component in components { component.update(deltaTime: seconds) }
    }

    private func found(in entity: GKEntity) -> [ComponentType] {
        entity.components.compactMap { ObjectIdentifier(type(of: $0)) == ObjectIdentifier(componentClass) ? $0 as? ComponentType : nil }
    }
}

// `GKComponentSystem(componentClass: MoveComponent.self)` doesn't name the type of its components, which is then any component.
extension GKComponentSystem where ComponentType == GKComponent {
    public convenience init(componentClass cls: GKComponent.Type) { self.init(componentClass: cls as AnyClass) }
}

// MARK: - SpriteKit and SceneKit

/// A node of the scene as a component of an entity. It follows the entity's agent, or leads it, as the agent's delegate.
open class GKSKNodeComponent: GKComponent, GKAgentDelegate {
    // SpriteKit's nodes belong to the main actor and GameplayKit doesn't, but a page has only one thread.
    open nonisolated(unsafe) var node: SKNode {
        didSet {
            if owner(of: oldValue) === entity { setOwner(of: oldValue, nil) }
            setOwner(of: node, entity)
        }
    }
    public init(node: SKNode) {
        self.node = node
        super.init()
    }
    public required init?(coder: NSCoder) {
        node = MainActor.assumeIsolated { SKNode() }
        super.init(coder: coder)
    }
    open override func didAddToEntity() { setOwner(of: node, entity) }
    open override func willRemoveFromEntity() { setOwner(of: node, nil) }

    open func agentWillUpdate(_ agent: GKAgent) {
        guard let agent = agent as? GKAgent2D else { return }
        nonisolated(unsafe) let node = node
        let (position, rotation) = MainActor.assumeIsolated { (node.position, node.zRotation) }
        agent.position = SIMD2(Float(position.x), Float(position.y))
        agent.rotation = Float(rotation)
    }
    open func agentDidUpdate(_ agent: GKAgent) {
        guard let agent = agent as? GKAgent2D else { return }
        nonisolated(unsafe) let node = node
        let position = CGPoint(x: CGFloat(agent.position.x), y: CGFloat(agent.position.y)), rotation = CGFloat(agent.rotation)
        MainActor.assumeIsolated {
            node.position = position
            node.zRotation = rotation
        }
    }
}

open class GKSCNNodeComponent: GKComponent, GKAgentDelegate {
    open private(set) var node: SCNNode
    public init(node: SCNNode) {
        self.node = node
        super.init()
    }
    public required init?(coder: NSCoder) {
        node = SCNNode()
        super.init(coder: coder)
    }
    open override func didAddToEntity() { node.entity = entity }
    open override func willRemoveFromEntity() { node.entity = nil }

    open func agentWillUpdate(_ agent: GKAgent) {
        guard let agent = agent as? GKAgent3D else { return }
        agent.position = node.simdPosition
        agent.rotation = simd_float3x3(node.simdOrientation)
    }
    open func agentDidUpdate(_ agent: GKAgent) {
        guard let agent = agent as? GKAgent3D else { return }
        node.simdPosition = agent.position
        node.simdOrientation = simd_quatf(agent.rotation)
    }
}

/// The entity each node belongs to, kept beside the nodes and only as long as both exist.
private struct Owner {
    weak var node: AnyObject?
    weak var entity: GKEntity?
}
private nonisolated(unsafe) var owners: [ObjectIdentifier: Owner] = [:]

private func owner(of node: AnyObject) -> GKEntity? {
    guard let owner = owners[ObjectIdentifier(node)], owner.node === node else { return nil }
    return owner.entity
}
private func setOwner(of node: AnyObject, _ entity: GKEntity?) {
    if owners.count > 64, owners.count.nonzeroBitCount == 1 { owners = owners.filter { $0.value.node != nil && $0.value.entity != nil } }
    owners[ObjectIdentifier(node)] = entity.map { Owner(node: node, entity: $0) }
}

extension SKNode {
    public weak var entity: GKEntity? {
        get { owner(of: self) }
        set { setOwner(of: self, newValue) }
    }

    /// An obstacle around the frame of each node, turned with it.
    public class func obstacles(fromNodeBounds nodes: [SKNode]) -> [GKPolygonObstacle] {
        nodes.map { node in
            let turn = node.zRotation
            node.zRotation = 0
            let frame = node.calculateAccumulatedFrame(), center = node.position
            node.zRotation = turn
            return GKPolygonObstacle(points: [(frame.minX, frame.minY), (frame.maxX, frame.minY), (frame.maxX, frame.maxY), (frame.minX, frame.maxY)].map { corner in
                let x = corner.0 - center.x, y = corner.1 - center.y
                return SIMD2(Float(center.x + x * cos(turn) - y * sin(turn)), Float(center.y + x * sin(turn) + y * cos(turn)))
            })
        }
    }
    /// SpriteKit has no physics here, so no node has a body.
    public class func obstacles(fromNodePhysicsBodies nodes: [SKNode]) -> [GKPolygonObstacle] { [] }
    /// The shape in a picture can't be read here: its frame is taken.
    public class func obstacles(fromSpriteTextures sprites: [SKNode], accuracy: Float) -> [GKPolygonObstacle] { obstacles(fromNodeBounds: sprites.filter { $0 is SKSpriteNode }) }
}

extension SCNNode {
    public weak var entity: GKEntity? {
        get { owner(of: self) }
        set { setOwner(of: self, newValue) }
    }
}

// MARK: - Scenes

@preconcurrency
public protocol GKSceneRootNodeType: AnyObject {}
extension SKScene: GKSceneRootNodeType {}
extension SCNScene: GKSceneRootNodeType {}

open class GKScene: NSObject, NSCopying, NSSecureCoding {
    open private(set) var entities: [GKEntity] = []
    open private(set) var graphs: [String: GKGraph] = [:]
    open var rootNode: (any GKSceneRootNodeType)?

    public override init() { super.init() }
    public required init?(coder: NSCoder) { nil }
    public convenience init?(fileNamed filename: String) {
        print("GameplayKit: \(filename) can't be read in a browser.")
        return nil
    }
    public convenience init?(fileNamed filename: String, rootNode: any GKSceneRootNodeType) { self.init(fileNamed: filename) }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}
    open func copy(with zone: NSZone? = nil) -> Any {
        let copy = GKScene()
        copy.entities = entities
        copy.graphs = graphs
        copy.rootNode = rootNode
        return copy
    }

    open func addEntity(_ entity: GKEntity) { if !entities.contains(where: { $0 === entity }) { entities.append(entity) } }
    open func removeEntity(_ entity: GKEntity) { entities.removeAll { $0 === entity } }
    open func addGraph(_ graph: GKGraph, name: String) { graphs[name] = graph }
    open func removeGraph(_ name: String) { graphs[name] = nil }
}

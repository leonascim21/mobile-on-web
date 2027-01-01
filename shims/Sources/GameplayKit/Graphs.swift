import Foundation
import simd

open class GKGraphNode: NSObject, NSSecureCoding {
    open private(set) var connectedNodes: [GKGraphNode] = []

    public override init() { super.init() }
    public required init?(coder: NSCoder) { super.init() }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}

    open func addConnections(to nodes: [GKGraphNode], bidirectional: Bool) {
        for node in nodes where node !== self {
            if !connectedNodes.contains(where: { $0 === node }) { connectedNodes.append(node) }
            if bidirectional { node.addConnections(to: [self], bidirectional: false) }
        }
    }
    /// Connects two nodes that aren't connected yet.
    fileprivate func meet(_ node: GKGraphNode) {
        connectedNodes.append(node)
        node.connectedNodes.append(self)
    }
    open func removeConnections(to nodes: [GKGraphNode], bidirectional: Bool) {
        connectedNodes.removeAll { connected in nodes.contains { $0 === connected } }
        if bidirectional { for node in nodes { node.removeConnections(to: [self], bidirectional: false) } }
    }

    open func cost(to node: GKGraphNode) -> Float { 1 }
    open func estimatedCost(to node: GKGraphNode) -> Float { node === self ? 0 : 1 }

    open func findPath(from startNode: GKGraphNode) -> [GKGraphNode] { startNode.findPath(to: self) }

    /// The cheapest way (A*), with both ends. Empty when there is none.
    open func findPath(to goalNode: GKGraphNode) -> [GKGraphNode] {
        var open = Heap(), costs: [ObjectIdentifier: Float] = [ObjectIdentifier(self): 0], from: [ObjectIdentifier: GKGraphNode] = [:], done: Set<ObjectIdentifier> = []
        open.push(self, estimatedCost(to: goalNode))
        while let node = open.pop() {
            if node === goalNode {
                var path = [node]
                while let previous = from[ObjectIdentifier(path[path.count - 1])] { path.append(previous) }
                return path.reversed()
            }
            guard done.insert(ObjectIdentifier(node)).inserted, let sofar = costs[ObjectIdentifier(node)] else { continue }
            for next in node.connectedNodes where !done.contains(ObjectIdentifier(next)) {
                let cost = sofar + max(0, node.cost(to: next))
                if let known = costs[ObjectIdentifier(next)], known <= cost { continue }
                costs[ObjectIdentifier(next)] = cost
                from[ObjectIdentifier(next)] = node
                open.push(next, cost + next.estimatedCost(to: goalNode))
            }
        }
        return []
    }
}

/// The nodes to look at next, the most promising first.
private struct Heap {
    private var items: [(node: GKGraphNode, cost: Float, turn: Int)] = [], turn = 0

    private func isBefore(_ a: Int, _ b: Int) -> Bool { (items[a].cost, items[a].turn) < (items[b].cost, items[b].turn) }
    mutating func push(_ node: GKGraphNode, _ cost: Float) {
        turn += 1
        items.append((node, cost, turn))
        var at = items.count - 1
        while at > 0, isBefore(at, (at - 1) / 2) {
            items.swapAt(at, (at - 1) / 2)
            at = (at - 1) / 2
        }
    }
    mutating func pop() -> GKGraphNode? {
        guard !items.isEmpty else { return nil }
        items.swapAt(0, items.count - 1)
        let first = items.removeLast().node
        var at = 0
        while true {
            var least = at
            for child in [2 * at + 1, 2 * at + 2] where child < items.count && isBefore(child, least) { least = child }
            if least == at { return first }
            items.swapAt(at, least)
            at = least
        }
    }
}

open class GKGraphNode2D: GKGraphNode {
    open var position: SIMD2<Float>
    public init(point: SIMD2<Float>) {
        position = point
        super.init()
    }
    public required init?(coder: NSCoder) {
        position = .zero
        super.init(coder: coder)
    }
    open class func node(withPoint point: SIMD2<Float>) -> GKGraphNode2D { GKGraphNode2D(point: point) }
    open override func cost(to node: GKGraphNode) -> Float { (node as? GKGraphNode2D).map { simd_distance(position, $0.position) } ?? super.cost(to: node) }
    open override func estimatedCost(to node: GKGraphNode) -> Float { (node as? GKGraphNode2D).map { simd_distance(position, $0.position) } ?? 0 }
}

open class GKGraphNode3D: GKGraphNode {
    open var position: SIMD3<Float>
    public init(point: SIMD3<Float>) {
        position = point
        super.init()
    }
    public required init?(coder: NSCoder) {
        position = .zero
        super.init(coder: coder)
    }
    open class func node(withPoint point: SIMD3<Float>) -> GKGraphNode3D { GKGraphNode3D(point: point) }
    open override func cost(to node: GKGraphNode) -> Float { (node as? GKGraphNode3D).map { simd_distance(position, $0.position) } ?? super.cost(to: node) }
    open override func estimatedCost(to node: GKGraphNode) -> Float { (node as? GKGraphNode3D).map { simd_distance(position, $0.position) } ?? 0 }
}

open class GKGridGraphNode: GKGraphNode {
    open private(set) var gridPosition: SIMD2<Int32>
    public init(gridPosition: SIMD2<Int32>) {
        self.gridPosition = gridPosition
        super.init()
    }
    public required init?(coder: NSCoder) {
        gridPosition = .zero
        super.init(coder: coder)
    }
    private func distance(to node: GKGraphNode) -> Float? {
        (node as? GKGridGraphNode).map { simd_length(SIMD2<Float>(gridPosition &- $0.gridPosition)) }
    }
    open override func cost(to node: GKGraphNode) -> Float { distance(to: node) ?? super.cost(to: node) }
    open override func estimatedCost(to node: GKGraphNode) -> Float { distance(to: node) ?? 0 }
}

// MARK: - Graphs

open class GKGraph: NSObject, NSCopying, NSSecureCoding {
    var all: [GKGraphNode] = []
    private var members: Set<ObjectIdentifier> = []

    open var nodes: [GKGraphNode]? { all }

    public override init() { super.init() }
    public init(nodes: [GKGraphNode]) {
        super.init()
        add(nodes)
    }
    public convenience init(_ nodes: [GKGraphNode]) { self.init(nodes: nodes) }
    public required init?(coder: NSCoder) { super.init() }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}
    /// Another graph with the same nodes.
    open func copy(with zone: NSZone? = nil) -> Any { GKGraph(nodes: all) }

    func contains(_ node: GKGraphNode) -> Bool { members.contains(ObjectIdentifier(node)) }

    open func add(_ nodes: [GKGraphNode]) { for node in nodes where members.insert(ObjectIdentifier(node)).inserted { all.append(node) } }
    open func remove(_ nodes: [GKGraphNode]) {
        let gone = Set(nodes.map(ObjectIdentifier.init)).intersection(members)
        guard !gone.isEmpty else { return }
        for node in all {
            if gone.contains(ObjectIdentifier(node)) {
                node.removeConnections(to: node.connectedNodes, bidirectional: true)
            } else if node.connectedNodes.contains(where: { gone.contains(ObjectIdentifier($0)) }) {
                node.removeConnections(to: node.connectedNodes.filter { gone.contains(ObjectIdentifier($0)) }, bidirectional: false)
            }
        }
        all.removeAll { gone.contains(ObjectIdentifier($0)) }
        members.subtract(gone)
    }
    open func connectToLowestCostNode(node: GKGraphNode, bidirectional: Bool) {
        if let nearest = all.filter({ $0 !== node }).min(by: { node.cost(to: $0) < node.cost(to: $1) }) { nearest.addConnections(to: [node], bidirectional: bidirectional) }
        add([node])
    }
    open func findPath(from startNode: GKGraphNode, to endNode: GKGraphNode) -> [GKGraphNode] { startNode.findPath(to: endNode) }
}

/// Without Objective-C a class can't be made from its name alone, so the nodes are always the framework's own.
private func warn(_ asked: AnyClass, _ made: AnyClass) {
    if ObjectIdentifier(asked) != ObjectIdentifier(made) { print("GameplayKit: a graph can't make nodes of \(asked) in a browser. Add them with add(_:).") }
}

open class GKGridGraph<NodeType: GKGridGraphNode>: GKGraph {
    open private(set) var gridOrigin: SIMD2<Int32> = .zero
    open private(set) var gridWidth = 0
    open private(set) var gridHeight = 0
    open private(set) var diagonalsAllowed = false
    private var grid: [GKGridGraphNode?] = []

    public init(fromGridStartingAt position: SIMD2<Int32>, width: Int32, height: Int32, diagonalsAllowed: Bool, nodeClass: AnyClass) {
        warn(nodeClass, GKGridGraphNode.self)
        super.init()
        gridOrigin = position
        gridWidth = Int(max(0, width))
        gridHeight = Int(max(0, height))
        self.diagonalsAllowed = diagonalsAllowed
        grid = Array(repeating: nil, count: gridWidth * gridHeight)
        for y in 0..<Int32(gridHeight) { add((0..<Int32(gridWidth)).map { GKGridGraphNode(gridPosition: position &+ SIMD2($0, y)) }) }
        // Each pair is connected once, without asking whether it is.
        let ways: [SIMD2<Int32>] = diagonalsAllowed ? [SIMD2(1, 0), SIMD2(0, 1), SIMD2(1, 1), SIMD2(-1, 1)] : [SIMD2(1, 0), SIMD2(0, 1)]
        for case let node? in grid {
            for way in ways { if let at = place(node.gridPosition &+ way), let near = grid[at] { node.meet(near) } }
        }
    }
    public convenience init(fromGridStartingAt position: SIMD2<Int32>, width: Int32, height: Int32, diagonalsAllowed: Bool) {
        self.init(fromGridStartingAt: position, width: width, height: height, diagonalsAllowed: diagonalsAllowed, nodeClass: GKGridGraphNode.self)
    }
    public override init(nodes: [GKGraphNode]) { super.init(nodes: nodes) }
    public required init?(coder: NSCoder) { super.init(coder: coder) }
    open func classForGenericArgument(at index: Int) -> AnyClass { NodeType.self }

    private func place(_ position: SIMD2<Int32>) -> Int? {
        let (x, y) = (Int(position.x) - Int(gridOrigin.x), Int(position.y) - Int(gridOrigin.y))
        return x >= 0 && y >= 0 && x < gridWidth && y < gridHeight ? y * gridWidth + x : nil
    }
    open func node(atGridPosition position: SIMD2<Int32>) -> NodeType? { place(position).flatMap { grid[$0] as? NodeType } }
    open func connectToAdjacentNodes(node: GKGridGraphNode) {
        for y in Int32(-1)...1 {
            for x in Int32(-1)...1 where (x != 0 || y != 0) && (diagonalsAllowed || x == 0 || y == 0) {
                if let at = place(node.gridPosition &+ SIMD2(x, y)), let near = grid[at] { node.addConnections(to: [near], bidirectional: true) }
            }
        }
    }
    open override func add(_ nodes: [GKGraphNode]) {
        super.add(nodes)
        for case let node as GKGridGraphNode in nodes { if let at = place(node.gridPosition), grid[at] == nil { grid[at] = node } }
    }
    open override func remove(_ nodes: [GKGraphNode]) {
        super.remove(nodes)
        for case let node as GKGridGraphNode in nodes { if let at = place(node.gridPosition), grid[at] === node { grid[at] = nil } }
    }
}

// `GKGridGraph(fromGridStartingAt: ...)` doesn't name the type of its nodes, and neither may the graphs below.
extension GKGridGraph where NodeType == GKGridGraphNode {
    public convenience init(fromGridStartingAt position: SIMD2<Int32>, width: Int32, height: Int32, diagonalsAllowed: Bool) {
        self.init(fromGridStartingAt: position, width: width, height: height, diagonalsAllowed: diagonalsAllowed, nodeClass: GKGridGraphNode.self)
    }
}

// MARK: - Obstacles

open class GKObstacle: NSObject {}

open class GKCircleObstacle: GKObstacle {
    open var radius: Float
    open var position: SIMD2<Float> = .zero
    public init(radius: Float) { self.radius = radius }
}

open class GKSphereObstacle: GKObstacle {
    open var radius: Float
    open var position: SIMD3<Float> = .zero
    public init(radius: Float) { self.radius = radius }
}

open class GKPolygonObstacle: GKObstacle, NSSecureCoding {
    let points: [SIMD2<Float>]
    public init(points: [SIMD2<Float>]) { self.points = points }
    public required init?(coder: NSCoder) { nil }
    open class var supportsSecureCoding: Bool { true }
    open func encode(with coder: NSCoder) {}
    open var vertexCount: Int { points.count }
    open func vertex(at index: Int) -> SIMD2<Float> { points[index] }

    /// The polygon grown by `radius` on all sides, or with a negative one made smaller.
    func outline(_ radius: Float) -> [SIMD2<Float>] {
        var points = points
        let area = points.indices.reduce(Float(0)) { $0 + cross(points[$1], points[($1 + 1) % points.count]) }
        if area < 0 { points.reverse() }
        guard points.count > 1 else {
            guard let point = points.first, radius > 0 else { return points }
            return [SIMD2(-1, -1), SIMD2(1, -1), SIMD2(1, 1), SIMD2(-1, 1)].map { point + $0 * radius }
        }
        return points.indices.flatMap { at -> [SIMD2<Float>] in
            let point = points[at], before = points[(at + points.count - 1) % points.count], after = points[(at + 1) % points.count]
            guard point != before, point != after else { return [] }
            func outward(_ side: SIMD2<Float>) -> SIMD2<Float> { simd_normalize(SIMD2(side.y, -side.x)) }
            let first = outward(point - before), second = outward(after - point)
            let turn = atan2(cross(first, second), simd_dot(first, second))
            // A sharp corner is cut off, so that it doesn't reach far out.
            let count: Float = turn > 1.6 && radius > 0 ? 2 : 1, step = turn / count / 2
            return stride(from: step, to: step * count * 2, by: step * 2).map { angle in
                point + SIMD2(first.x * cos(angle) - first.y * sin(angle), first.x * sin(angle) + first.y * cos(angle)) * radius / max(0.2, cos(step))
            } + (step == 0 ? [point + first * radius] : [])
        }
    }
}

private func cross(_ a: SIMD2<Float>, _ b: SIMD2<Float>) -> Float { a.x * b.y - a.y * b.x }

/// Whether two lines cross between their ends. Lines that only touch don't.
private func isCrossing(_ a: SIMD2<Float>, _ b: SIMD2<Float>, _ c: SIMD2<Float>, _ d: SIMD2<Float>) -> Bool {
    let c1 = cross(b - a, c - a), c2 = cross(b - a, d - a), d1 = cross(d - c, a - c), d2 = cross(d - c, b - c)
    return ((c1 > 0 && c2 < 0) || (c1 < 0 && c2 > 0)) && ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0))
}

private struct Shape {
    let points: [SIMD2<Float>]

    /// A little smaller than the outline with the nodes, so that a way along the side is free.
    init(_ obstacle: GKPolygonObstacle, _ radius: Float) {
        let all = obstacle.points, low = all.reduce(all.first ?? .zero, simd_min), high = all.reduce(all.first ?? .zero, simd_max)
        points = obstacle.outline(radius - max(radius, simd_length(high - low)) * 1e-3)
    }
    func contains(_ point: SIMD2<Float>) -> Bool {
        var inside = false
        for at in points.indices {
            let a = points[at], b = points[(at + 1) % points.count]
            if (a.y > point.y) != (b.y > point.y), point.x < (b.x - a.x) * (point.y - a.y) / (b.y - a.y) + a.x { inside.toggle() }
        }
        return inside
    }
    func blocks(_ a: SIMD2<Float>, _ b: SIMD2<Float>) -> Bool {
        points.indices.contains { isCrossing(a, b, points[$0], points[($0 + 1) % points.count]) } || contains((a + b) / 2) || contains(a) || contains(b)
    }
}

open class GKObstacleGraph<NodeType: GKGraphNode2D>: GKGraph {
    open private(set) var obstacles: [GKPolygonObstacle] = []
    open private(set) var bufferRadius: Float = 0
    private var corners: [ObjectIdentifier: [GKGraphNode2D]] = [:], shapes: [ObjectIdentifier: Shape] = [:]
    private var locks: [(GKGraphNode, GKGraphNode)] = []

    public init(obstacles: [GKPolygonObstacle], bufferRadius: Float, nodeClass: AnyClass) {
        warn(nodeClass, GKGraphNode2D.self)
        super.init()
        self.bufferRadius = max(0, bufferRadius)
        addObstacles(obstacles)
    }
    public convenience init(obstacles: [GKPolygonObstacle], bufferRadius: Float) { self.init(obstacles: obstacles, bufferRadius: bufferRadius, nodeClass: GKGraphNode2D.self) }
    public override init(nodes: [GKGraphNode]) { super.init(nodes: nodes) }
    public required init?(coder: NSCoder) { super.init(coder: coder) }
    open func classForGenericArgument(at index: Int) -> AnyClass { NodeType.self }

    open func nodes(for obstacle: GKPolygonObstacle) -> [NodeType] { (corners[ObjectIdentifier(obstacle)] ?? []).compactMap { $0 as? NodeType } }

    open func addObstacles(_ obstacles: [GKPolygonObstacle]) {
        let new = obstacles.filter { shapes[ObjectIdentifier($0)] == nil }
        for obstacle in new {
            self.obstacles.append(obstacle)
            shapes[ObjectIdentifier(obstacle)] = Shape(obstacle, bufferRadius)
        }
        let walls = new.compactMap { shapes[ObjectIdentifier($0)] }
        for case let node as GKGraphNode2D in all {
            let cut = node.connectedNodes.filter { other in
                guard let other = other as? GKGraphNode2D, !isLocked(node, other) else { return false }
                return walls.contains { $0.blocks(node.position, other.position) }
            }
            if !cut.isEmpty { node.removeConnections(to: cut, bidirectional: false) }
        }
        for obstacle in new {
            let nodes = obstacle.outline(bufferRadius).map { GKGraphNode2D(point: $0) }
            corners[ObjectIdentifier(obstacle)] = nodes
            for node in nodes { connect(node, Array(shapes.values)) }
        }
    }
    open func removeObstacles(_ obstacles: [GKPolygonObstacle]) {
        for obstacle in obstacles where shapes.removeValue(forKey: ObjectIdentifier(obstacle)) != nil {
            self.obstacles.removeAll { $0 === obstacle }
            remove(corners.removeValue(forKey: ObjectIdentifier(obstacle)) ?? [])
        }
        for case let node as GKGraphNode2D in all { connect(node, Array(shapes.values)) }
    }
    open func removeAllObstacles() { removeObstacles(obstacles) }

    open func connectUsingObstacles(node: NodeType) { connect(node, Array(shapes.values)) }
    open func connectUsingObstacles(node: NodeType, ignoring obstaclesToIgnore: [GKPolygonObstacle]) {
        connect(node, shapes.filter { shape in !obstaclesToIgnore.contains { ObjectIdentifier($0) == shape.key } }.map(\.value))
    }
    open func connectUsingObstacles(node: NodeType, ignoringBufferRadiusOf obstaclesBufferRadiusToIgnore: [GKPolygonObstacle]) {
        connect(node, obstacles.compactMap { obstacle in
            obstaclesBufferRadiusToIgnore.contains { $0 === obstacle } ? Shape(obstacle, 0) : shapes[ObjectIdentifier(obstacle)]
        })
    }
    /// Connects the node to all others it can see.
    private func connect(_ node: GKGraphNode2D, _ walls: [Shape]) {
        for case let other as GKGraphNode2D in all where other !== node && !isLocked(node, other) {
            if !walls.contains(where: { $0.blocks(node.position, other.position) }) { node.addConnections(to: [other], bidirectional: true) }
        }
        add([node])
    }

    /// A locked connection stays as it is when obstacles come and go.
    open func lockConnection(from startNode: NodeType, to endNode: NodeType) { if !isConnectionLocked(from: startNode, to: endNode) { locks.append((startNode, endNode)) } }
    open func unlockConnection(from startNode: NodeType, to endNode: NodeType) { locks.removeAll { $0.0 === startNode && $0.1 === endNode } }
    open func isConnectionLocked(from startNode: NodeType, to endNode: NodeType) -> Bool { isLocked(startNode, endNode) }
    private func isLocked(_ a: GKGraphNode, _ b: GKGraphNode) -> Bool { locks.contains { $0.0 === a && $0.1 === b } }
}

extension GKObstacleGraph where NodeType == GKGraphNode2D {
    public convenience init(obstacles: [GKPolygonObstacle], bufferRadius: Float) { self.init(obstacles: obstacles, bufferRadius: bufferRadius, nodeClass: GKGraphNode2D.self) }
}

// MARK: - Meshes

public struct GKTriangle: BitwiseCopyable, Sendable {
    public var points: (SIMD3<Float>, SIMD3<Float>, SIMD3<Float>)
    public init() { points = (.zero, .zero, .zero) }
    public init(points: (SIMD3<Float>, SIMD3<Float>, SIMD3<Float>)) { self.points = points }
}

public struct GKMeshGraphTriangulationMode: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let vertices = GKMeshGraphTriangulationMode(rawValue: 1 << 0)
    public static let centers = GKMeshGraphTriangulationMode(rawValue: 1 << 1)
    public static let edgeMidpoints = GKMeshGraphTriangulationMode(rawValue: 1 << 2)
}

/// The free space between obstacles as triangles.
open class GKMeshGraph<NodeType: GKGraphNode2D>: GKGraph {
    open private(set) var obstacles: [GKPolygonObstacle] = []
    open private(set) var bufferRadius: Float = 0
    open var triangulationMode: GKMeshGraphTriangulationMode = [.vertices, .centers]
    private var low: SIMD2<Float> = .zero, high: SIMD2<Float> = .zero
    private var triangles: [[SIMD2<Float>]] = []

    public init(bufferRadius: Float, minCoordinate min: SIMD2<Float>, maxCoordinate max: SIMD2<Float>, nodeClass: AnyClass) {
        warn(nodeClass, GKGraphNode2D.self)
        super.init()
        self.bufferRadius = Swift.max(0, bufferRadius)
        (low, high) = (simd_min(min, max), simd_max(min, max))
    }
    public convenience init(bufferRadius: Float, minCoordinate min: SIMD2<Float>, maxCoordinate max: SIMD2<Float>) {
        self.init(bufferRadius: bufferRadius, minCoordinate: min, maxCoordinate: max, nodeClass: GKGraphNode2D.self)
    }
    public override init(nodes: [GKGraphNode]) { super.init(nodes: nodes) }
    public required init?(coder: NSCoder) { super.init(coder: coder) }
    open func classForGenericArgument(at index: Int) -> AnyClass { NodeType.self }

    open func addObstacles(_ obstacles: [GKPolygonObstacle]) { self.obstacles += obstacles.filter { new in !self.obstacles.contains { $0 === new } } }
    open func removeObstacles(_ obstacles: [GKPolygonObstacle]) { self.obstacles.removeAll { old in obstacles.contains { $0 === old } } }

    open var triangleCount: Int { triangles.count }
    open func triangle(at index: Int) -> GKTriangle {
        let points = triangles[index].map { SIMD3($0, 0) }
        return GKTriangle(points: (points[0], points[1], points[2]))
    }

    /// Takes the shortest lines first between the corners, as long as they don't cross one another or an obstacle.
    open func triangulate() {
        remove(all)
        triangles = []
        let walls = obstacles.map { Shape($0, bufferRadius) }
        var corners = [low, SIMD2(high.x, low.y), high, SIMD2(low.x, high.y)]
        for corner in obstacles.flatMap({ $0.outline(bufferRadius) }) where !corners.contains(corner) && simd_clamp(corner, low, high) == corner && !walls.contains(where: { $0.contains(corner) }) {
            corners.append(corner)
        }
        var lines: [(a: Int, b: Int, length: Float)] = []
        for a in corners.indices { for b in corners.indices where b > a { lines.append((a, b, simd_distance(corners[a], corners[b]))) } }
        var taken: [(a: Int, b: Int, length: Float)] = [], near = Array(repeating: Set<Int>(), count: corners.count)
        for line in lines.sorted(by: { $0.length < $1.length }) {
            let (a, b) = (corners[line.a], corners[line.b])
            guard line.length > 0, !walls.contains(where: { $0.blocks(a, b) }), !taken.contains(where: { isCrossing(a, b, corners[$0.a], corners[$0.b]) }),
                  !corners.contains(where: { $0 != a && $0 != b && abs(cross(b - a, $0 - a)) / line.length < line.length * 1e-4 && simd_dot($0 - a, $0 - b) < 0 }) else { continue }
            taken.append(line)
            near[line.a].insert(line.b)
            near[line.b].insert(line.a)
        }

        var made: [SIMD2<Float>: GKGraphNode2D] = [:]
        func node(_ point: SIMD2<Float>) -> GKGraphNode2D {
            if let node = made[point] { return node }
            let node = GKGraphNode2D(point: point)
            made[point] = node
            add([node])
            return node
        }
        for a in corners.indices {
            for b in near[a] where b > a {
                for c in near[a].intersection(near[b]) where c > b {
                    let points = [corners[a], corners[b], corners[c]], center = (points[0] + points[1] + points[2]) / 3
                    let isEmpty = !corners.indices.contains { $0 != a && $0 != b && $0 != c && Self.isInside(corners[$0], points) }
                    guard isEmpty, !walls.contains(where: { $0.contains(center) }) else { continue }
                    triangles.append(points)
                    var nodes: [GKGraphNode2D] = []
                    if triangulationMode.contains(.vertices) { nodes += points.map(node) }
                    if triangulationMode.contains(.centers) { nodes.append(node(center)) }
                    if triangulationMode.contains(.edgeMidpoints) { nodes += (0..<3).map { node((points[$0] + points[($0 + 1) % 3]) / 2) } }
                    for one in nodes { one.addConnections(to: nodes, bidirectional: true) }
                }
            }
        }
        // Triangles with a side in common have no node in common when there are only nodes in their centers.
        if triangulationMode == .centers {
            for (at, one) in triangles.enumerated() {
                for other in triangles[(at + 1)...] where one.filter(other.contains).count == 2 {
                    node((one[0] + one[1] + one[2]) / 3).addConnections(to: [node((other[0] + other[1] + other[2]) / 3)], bidirectional: true)
                }
            }
        }
    }
    private static func isInside(_ point: SIMD2<Float>, _ corners: [SIMD2<Float>]) -> Bool {
        let sides = (0..<3).map { cross(corners[($0 + 1) % 3] - corners[$0], point - corners[$0]) }
        return sides.allSatisfy { $0 > 0 } || sides.allSatisfy { $0 < 0 }
    }

    /// Connects the node to all others it can see.
    open func connectUsingObstacles(node: NodeType) {
        let walls = obstacles.map { Shape($0, bufferRadius) }
        for case let other as GKGraphNode2D in all where other !== node && !walls.contains(where: { $0.blocks(node.position, other.position) }) {
            node.addConnections(to: [other], bidirectional: true)
        }
        add([node])
    }
}

extension GKMeshGraph where NodeType == GKGraphNode2D {
    public convenience init(bufferRadius: Float, minCoordinate min: SIMD2<Float>, maxCoordinate max: SIMD2<Float>) {
        self.init(bufferRadius: bufferRadius, minCoordinate: min, maxCoordinate: max, nodeClass: GKGraphNode2D.self)
    }
}

import Foundation
import simd

public struct GKQuad: BitwiseCopyable, Sendable {
    public var quadMin: SIMD2<Float>, quadMax: SIMD2<Float>
    public init() { (quadMin, quadMax) = (.zero, .zero) }
    public init(quadMin: SIMD2<Float>, quadMax: SIMD2<Float>) { (self.quadMin, self.quadMax) = (quadMin, quadMax) }
}

public struct GKBox: BitwiseCopyable, Sendable {
    public var boxMin: SIMD3<Float>, boxMax: SIMD3<Float>
    public init() { (boxMin, boxMax) = (.zero, .zero) }
    public init(boxMin: SIMD3<Float>, boxMax: SIMD3<Float>) { (self.boxMin, self.boxMax) = (boxMin, boxMax) }
}

/// A part of space that divides into halves on each side as it gets filled. A flat one is as deep as 0.
private final class Cell {
    let low: SIMD3<Float>, high: SIMD3<Float>
    var elements: [(object: AnyObject, low: SIMD3<Float>, high: SIMD3<Float>)] = []
    var parts: [Cell] = []

    init(_ low: SIMD3<Float>, _ high: SIMD3<Float>) { (self.low, self.high) = (low, high) }

    static func touch(_ low: SIMD3<Float>, _ high: SIMD3<Float>, _ otherLow: SIMD3<Float>, _ otherHigh: SIMD3<Float>) -> Bool {
        low.x <= otherHigh.x && low.y <= otherHigh.y && low.z <= otherHigh.z && high.x >= otherLow.x && high.y >= otherLow.y && high.z >= otherLow.z
    }
    func holds(_ low: SIMD3<Float>, _ high: SIMD3<Float>) -> Bool { simd_clamp(low, self.low, self.high) == low && simd_clamp(high, self.low, self.high) == high }

    /// The smallest cell that has all of it.
    func add(_ object: AnyObject, _ low: SIMD3<Float>, _ high: SIMD3<Float>, _ least: Float) -> Cell {
        let size = self.high - self.low
        if parts.isEmpty, max(size.x, size.y, size.z) / 2 >= max(least, 1e-4) {
            let middle = (self.low + self.high) / 2
            for corner in 0..<(size.z > 0 ? 8 : 4) {
                let side = SIMD3<Float>(corner & 1 == 0 ? 0 : 1, corner & 2 == 0 ? 0 : 1, corner & 4 == 0 ? 0 : 1)
                let from = simd_mix(self.low, middle, side)
                parts.append(Cell(from, simd_mix(middle, self.high, side)))
            }
        }
        if let part = parts.first(where: { $0.holds(low, high) }) { return part.add(object, low, high, least) }
        elements.append((object, low, high))
        return self
    }
    func remove(_ object: AnyObject) -> Bool {
        if let at = elements.firstIndex(where: { $0.object === object }) {
            elements.remove(at: at)
            return true
        }
        return parts.contains { $0.remove(object) }
    }
    func find(_ low: SIMD3<Float>, _ high: SIMD3<Float>, _ found: inout [AnyObject]) {
        for element in elements where Self.touch(element.low, element.high, low, high) { found.append(element.object) }
        for part in parts where Self.touch(part.low, part.high, low, high) { part.find(low, high, &found) }
    }
    /// The smallest cell at a point.
    func leaf(at point: SIMD3<Float>) -> Cell { parts.first { $0.holds(point, point) }?.leaf(at: point) ?? self }
}

open class GKQuadtreeNode: NSObject {
    fileprivate let cell: Cell
    fileprivate init(_ cell: Cell) { self.cell = cell }
    open var quad: GKQuad { GKQuad(quadMin: SIMD2(cell.low.x, cell.low.y), quadMax: SIMD2(cell.high.x, cell.high.y)) }
}

open class GKQuadtree<ElementType: AnyObject>: NSObject {
    private let root: Cell, least: Float
    public init(boundingQuad quad: GKQuad, minimumCellSize minCellSize: Float) {
        root = Cell(SIMD3(simd_min(quad.quadMin, quad.quadMax), 0), SIMD3(simd_max(quad.quadMin, quad.quadMax), 0))
        least = minCellSize
    }
    @discardableResult
    open func add(_ element: ElementType, at point: SIMD2<Float>) -> GKQuadtreeNode { add(element, in: GKQuad(quadMin: point, quadMax: point)) }
    @discardableResult
    open func add(_ element: ElementType, in quad: GKQuad) -> GKQuadtreeNode { GKQuadtreeNode(root.add(element, SIMD3(quad.quadMin, 0), SIMD3(quad.quadMax, 0), least)) }
    /// Everything that touches the smallest cell at the point.
    open func elements(at point: SIMD2<Float>) -> [ElementType] {
        let leaf = root.leaf(at: SIMD3(point, 0))
        return elements(in: GKQuad(quadMin: SIMD2(leaf.low.x, leaf.low.y), quadMax: SIMD2(leaf.high.x, leaf.high.y)))
    }
    open func elements(in quad: GKQuad) -> [ElementType] {
        var found: [AnyObject] = []
        root.find(SIMD3(quad.quadMin, 0), SIMD3(quad.quadMax, 0), &found)
        return found.compactMap { $0 as? ElementType }
    }
    @discardableResult
    open func remove(_ element: ElementType) -> Bool { root.remove(element) }
    @discardableResult
    open func remove(_ data: ElementType, using node: GKQuadtreeNode) -> Bool { node.cell.remove(data) }
}

open class GKOctreeNode: NSObject {
    fileprivate let cell: Cell
    fileprivate init(_ cell: Cell) { self.cell = cell }
    open var box: GKBox { GKBox(boxMin: cell.low, boxMax: cell.high) }
}

open class GKOctree<ElementType: AnyObject>: NSObject {
    private let root: Cell, least: Float
    public init(boundingBox box: GKBox, minimumCellSize minCellSize: Float) {
        root = Cell(simd_min(box.boxMin, box.boxMax), simd_max(box.boxMin, box.boxMax))
        least = minCellSize
    }
    @discardableResult
    open func add(_ element: ElementType, at point: SIMD3<Float>) -> GKOctreeNode { add(element, in: GKBox(boxMin: point, boxMax: point)) }
    @discardableResult
    open func add(_ element: ElementType, in box: GKBox) -> GKOctreeNode { GKOctreeNode(root.add(element, box.boxMin, box.boxMax, least)) }
    open func elements(at point: SIMD3<Float>) -> [ElementType] {
        let leaf = root.leaf(at: point)
        return elements(in: GKBox(boxMin: leaf.low, boxMax: leaf.high))
    }
    open func elements(in box: GKBox) -> [ElementType] {
        var found: [AnyObject] = []
        root.find(box.boxMin, box.boxMax, &found)
        return found.compactMap { $0 as? ElementType }
    }
    @discardableResult
    open func remove(_ element: ElementType) -> Bool { root.remove(element) }
    @discardableResult
    open func remove(_ element: ElementType, using node: GKOctreeNode) -> Bool { node.cell.remove(element) }
}

public enum GKRTreeSplitStrategy: Int, Sendable { case halve = 0, linear, quadratic, reduceOverlap }

/// Finds what a real R-tree finds. It looks at every rectangle, which is fast enough for a demo.
open class GKRTree<ElementType: AnyObject>: NSObject {
    open var queryReserve = 0
    private var elements: [(object: ElementType, low: SIMD2<Float>, high: SIMD2<Float>)] = []
    public init(maxNumberOfChildren: Int) {}
    open func addElement(_ element: ElementType, boundingRectMin: SIMD2<Float>, boundingRectMax: SIMD2<Float>, splitStrategy: GKRTreeSplitStrategy) {
        elements.append((element, boundingRectMin, boundingRectMax))
    }
    open func removeElement(_ element: ElementType, boundingRectMin: SIMD2<Float>, boundingRectMax: SIMD2<Float>) {
        if let at = elements.firstIndex(where: { $0.object === element && $0.low == boundingRectMin && $0.high == boundingRectMax }) { elements.remove(at: at) }
    }
    open func elements(inBoundingRectMin rectMin: SIMD2<Float>, rectMax: SIMD2<Float>) -> [ElementType] {
        elements.filter { $0.low.x <= rectMax.x && $0.low.y <= rectMax.y && $0.high.x >= rectMin.x && $0.high.y >= rectMin.y }.map(\.object)
    }
}

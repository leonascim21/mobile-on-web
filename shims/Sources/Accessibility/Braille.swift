import Foundation
import CoreGraphics

/// The pins of a Braille display. None is connected, so an app is never asked to draw on one.
open class AXBrailleMap: NSObject, _FieldCopying {
    open private(set) var dimensions: CGSize
    public required init?(coder: NSCoder) { nil }
    open func setHeight(_ status: Float, at point: CGPoint) {}
    open func height(at point: CGPoint) -> Float { 0 }
    open func present(_ image: CGImage) {}
    open subscript(point: CGPoint) -> Float {
        get { height(at: point) }
        set { setHeight(newValue, at: point) }
    }
}

@preconcurrency
public protocol AXBrailleMapRenderer: NSObjectProtocol {
    var accessibilityBrailleMapRenderRegion: CGRect { get set }
    var accessibilityBrailleMapRenderer: (AXBrailleMap) -> Void { get set }
}

extension AXBrailleMapRenderer {
    public var accessibilityBrailleMapRenderRegion: CGRect {
        get { .zero }
        set {}
    }
    public var accessibilityBrailleMapRenderer: (AXBrailleMap) -> Void {
        get { { _ in } }
        set {}
    }
}

// MARK: - Formulas

/// A formula in parts that VoiceOver could read. It is only kept here.
open class AXMathExpression: NSObject, @unchecked Sendable {}

@preconcurrency
public protocol AXMathExpressionProvider: NSObjectProtocol {
    func accessibilityMathExpression() -> AXMathExpression?
}

public class _AccessibilityMathContent: AXMathExpression, @unchecked Sendable {
    public let content: String
    public init(content: String) { self.content = content }
}
public final class AXMathExpressionNumber: _AccessibilityMathContent, @unchecked Sendable {}
public final class AXMathExpressionIdentifier: _AccessibilityMathContent, @unchecked Sendable {}
public final class AXMathExpressionOperator: _AccessibilityMathContent, @unchecked Sendable {}
public final class AXMathExpressionText: _AccessibilityMathContent, @unchecked Sendable {}

public class _AccessibilityMathGroup: AXMathExpression, @unchecked Sendable {
    public let expressions: [AXMathExpression]
    public init(expressions: [AXMathExpression]) { self.expressions = expressions }
}
public final class AXMathExpressionRow: _AccessibilityMathGroup, @unchecked Sendable {}
public final class AXMathExpressionTable: _AccessibilityMathGroup, @unchecked Sendable {}
public final class AXMathExpressionTableRow: _AccessibilityMathGroup, @unchecked Sendable {}
public final class AXMathExpressionTableCell: _AccessibilityMathGroup, @unchecked Sendable {}

public final class AXMathExpressionFenced: AXMathExpression, @unchecked Sendable {
    public let expressions: [AXMathExpression], openString: String, closeString: String
    public init(expressions: [AXMathExpression], openString: String, closeString: String) {
        self.expressions = expressions
        self.openString = openString
        self.closeString = closeString
    }
    public convenience init(expressions: [AXMathExpression], open openString: String, close closeString: String) {
        self.init(expressions: expressions, openString: openString, closeString: closeString)
    }
}

public final class AXMathExpressionFraction: AXMathExpression, @unchecked Sendable {
    // Apple's spelling.
    public let numeratorExpression: AXMathExpression, denimonatorExpression: AXMathExpression
    public init(numeratorExpression: AXMathExpression, denimonatorExpression: AXMathExpression) {
        self.numeratorExpression = numeratorExpression
        self.denimonatorExpression = denimonatorExpression
    }
}

public final class AXMathExpressionRoot: AXMathExpression, @unchecked Sendable {
    public let radicandExpressions: [AXMathExpression], rootIndexExpression: AXMathExpression
    public init(radicandExpressions: [AXMathExpression], rootIndexExpression: AXMathExpression) {
        self.radicandExpressions = radicandExpressions
        self.rootIndexExpression = rootIndexExpression
    }
}

public final class AXMathExpressionSubSuperscript: AXMathExpression, @unchecked Sendable {
    public let baseExpression: AXMathExpression, subscriptExpressions: [AXMathExpression], superscriptExpressions: [AXMathExpression]
    public init(baseExpression: [AXMathExpression], subscriptExpressions: [AXMathExpression], superscriptExpressions: [AXMathExpression]) {
        self.baseExpression = baseExpression.count == 1 ? baseExpression[0] : AXMathExpressionRow(expressions: baseExpression)
        self.subscriptExpressions = subscriptExpressions
        self.superscriptExpressions = superscriptExpressions
    }
}

public final class AXMathExpressionUnderOver: AXMathExpression, @unchecked Sendable {
    public let baseExpression: AXMathExpression, underExpression: AXMathExpression, overExpression: AXMathExpression
    public init(baseExpression: AXMathExpression, underExpression: AXMathExpression, overExpression: AXMathExpression) {
        self.baseExpression = baseExpression
        self.underExpression = underExpression
        self.overExpression = overExpression
    }
}

public final class AXMathExpressionMultiscript: AXMathExpression, @unchecked Sendable {
    public let baseExpression: AXMathExpression, prescriptExpressions: [AXMathExpressionSubSuperscript], postscriptExpressions: [AXMathExpressionSubSuperscript]
    public init(baseExpression: AXMathExpression, prescriptExpressions: [AXMathExpressionSubSuperscript], postscriptExpressions: [AXMathExpressionSubSuperscript]) {
        self.baseExpression = baseExpression
        self.prescriptExpressions = prescriptExpressions
        self.postscriptExpressions = postscriptExpressions
    }
}

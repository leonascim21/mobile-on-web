// The browser's version of HMSegmentedControl, which is in Objective-C: words or images in a row, with a line,
// a box or an arrow at the one that is chosen.
import UIKit

public typealias IndexChangeBlock = (UInt) -> Void
public typealias HMTitleFormatterBlock = (HMSegmentedControl, String, UInt, Bool) -> NSAttributedString

public enum HMSegmentedControlSelectionStyle: Int, Sendable { case textWidthStripe = 0, fullWidthStripe, box, arrow }
public enum HMSegmentedControlSelectionIndicatorLocation: Int, Sendable {
    case top = 0, bottom, none
    public static var up: Self { .top }
    public static var down: Self { .bottom }
}
public enum HMSegmentedControlSegmentWidthStyle: Int, Sendable { case fixed = 0, dynamic }
public struct HMSegmentedControlBorderType: OptionSet, Sendable {
    public let rawValue: Int
    public init(rawValue: Int) { self.rawValue = rawValue }
    public static let top = Self(rawValue: 1), left = Self(rawValue: 2), bottom = Self(rawValue: 4), right = Self(rawValue: 8)
}
public enum HMSegmentedControlType: Int, Sendable { case text = 0, images, textImages }
public enum HMSegmentedControlImagePosition: Int, Sendable { case behindText = 0, leftOfText, rightOfText, aboveText, belowText }

/// `UInt(bitPattern: -1)`: none is chosen.
public let HMSegmentedControlNoSegment = UInt.max

@preconcurrency @MainActor
open class HMSegmentedControl: UIControl {
    open var sectionTitles: [String]? { didSet { rebuild() } }
    open var sectionImages: [UIImage]? { didSet { rebuild() } }
    open var sectionSelectedImages: [UIImage]? { didSet { rebuild() } }
    open var indexChangeBlock: IndexChangeBlock?
    open var titleFormatter: HMTitleFormatterBlock? { didSet { rebuild() } }
    open var titleTextAttributes: [AnyHashable: Any]! = [:] { didSet { rebuild() } }
    open var selectedTitleTextAttributes: [AnyHashable: Any]! = [:] { didSet { rebuild() } }
    open var selectionIndicatorColor = UIColor(red: 52 / 255, green: 181 / 255, blue: 229 / 255, alpha: 1) { didSet { refresh() } }
    open var selectionIndicatorBoxColor: UIColor {
        get { boxColor ?? selectionIndicatorColor }
        set { boxColor = newValue; refresh() }
    }
    open var verticalDividerColor = UIColor.black { didSet { refresh() } }
    open var selectionIndicatorBoxOpacity: CGFloat = 0.2 { didSet { refresh() } }
    open var verticalDividerWidth: CGFloat = 1 { didSet { setNeedsLayout() } }
    open var type = HMSegmentedControlType.text { didSet { rebuild() } }
    open var selectionStyle = HMSegmentedControlSelectionStyle.textWidthStripe { didSet { refresh() } }
    open var segmentWidthStyle = HMSegmentedControlSegmentWidthStyle.fixed { didSet { setNeedsLayout() } }
    open var selectionIndicatorLocation = HMSegmentedControlSelectionIndicatorLocation.top {
        didSet { if selectionIndicatorLocation == .none { selectionIndicatorHeight = 0 }; refresh() }
    }
    open var borderType: HMSegmentedControlBorderType = [] { didSet { setNeedsLayout() } }
    open var imagePosition = HMSegmentedControlImagePosition.behindText { didSet { rebuild() } }
    open var textImageSpacing: CGFloat = 0 { didSet { rebuild() } }
    open var borderColor = UIColor.black { didSet { refresh() } }
    open var borderWidth: CGFloat = 1 { didSet { setNeedsLayout() } }
    open var isUserDraggable = true { didSet { scroll.isScrollEnabled = isUserDraggable } }
    open var isTouchEnabled = true
    open var isVerticalDividerEnabled = false { didSet { rebuild() } }
    open var shouldStretchSegmentsToScreenSize = false { didSet { setNeedsLayout() } }
    open var selectedSegmentIndex: UInt {
        get { selected }
        set { setSelectedSegmentIndex(newValue, animated: false) }
    }
    open var selectionIndicatorHeight: CGFloat = 5 { didSet { setNeedsLayout() } }
    open var selectionIndicatorEdgeInsets = UIEdgeInsets.zero { didSet { setNeedsLayout() } }
    open var segmentEdgeInset = UIEdgeInsets(top: 0, left: 5, bottom: 0, right: 5) { didSet { setNeedsLayout() } }
    open var enlargeEdgeInset = UIEdgeInsets.zero
    open var shouldAnimateUserSelection = true

    private let scroll = UIScrollView(), box = UIView(), stripe = UIView(), arrow = CAShapeLayer()
    private var segments: [Segment] = [], dividers: [UIView] = []
    private let borders = [UIView(), UIView(), UIView(), UIView()]
    private var selected: UInt = 0, boxColor: UIColor?

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    public convenience init(sectionTitles sectiontitles: [String]) {
        self.init(frame: .zero)
        sectionTitles = sectiontitles
    }

    public convenience init(sectionImages: [UIImage], sectionSelectedImages: [UIImage]) {
        self.init(frame: .zero)
        type = .images
        self.sectionImages = sectionImages
        self.sectionSelectedImages = sectionSelectedImages
    }

    public convenience init(sectionImages: [UIImage], sectionSelectedImages: [UIImage], titlesForSections sectiontitles: [String]) {
        self.init(frame: .zero)
        type = .textImages
        self.sectionImages = sectionImages
        self.sectionSelectedImages = sectionSelectedImages
        sectionTitles = sectiontitles
    }

    private func setUp() {
        backgroundColor = .white
        scroll.showsHorizontalScrollIndicator = false
        scroll.showsVerticalScrollIndicator = false
        scroll.scrollsToTop = false
        for view in [box, stripe] {
            view.isUserInteractionEnabled = false
            scroll.addSubview(view)
        }
        stripe.layer.addSublayer(arrow)
        addSubview(scroll)
        for border in borders { addSubview(border) }
        refresh()
    }

    // MARK: Parts

    private var count: Int { type == .images ? sectionImages?.count ?? 0 : sectionTitles?.count ?? 0 }

    private func rebuild() {
        for view in segments { view.removeFromSuperview() }
        for view in dividers { view.removeFromSuperview() }
        segments = (0..<count).map { index in
            let segment = Segment()
            segment.tapped = { [weak self] in self?.choose(index) }
            scroll.addSubview(segment)
            return segment
        }
        dividers = isVerticalDividerEnabled ? (0..<max(0, count - 1)).map { _ in UIView() } : []
        for view in dividers { scroll.addSubview(view) }
        refresh()
    }

    private func refresh() {
        for (index, segment) in segments.enumerated() {
            let isOn = selected == UInt(index), images = isOn ? sectionSelectedImages ?? sectionImages : sectionImages
            segment.label.attributedText = type == .images ? nil : title(index, isOn: isOn)
            segment.picture.image = type == .text ? nil : images.flatMap { $0.indices.contains(index) ? $0[index] : nil }
            segment.position = imagePosition
            segment.space = textImageSpacing
            segment.accessibilityLabel = type == .images ? nil : sectionTitles?[index]
            segment.accessibilityTraits = isOn ? [.button, .selected] : .button
            segment.setNeedsLayout()
        }
        box.backgroundColor = selectionIndicatorBoxColor.withAlphaComponent(selectionIndicatorBoxOpacity)
        stripe.backgroundColor = selectionStyle == .arrow ? .clear : selectionIndicatorColor
        arrow.fillColor = selectionIndicatorColor.resolvedColor(with: traitCollection).cgColor
        for view in dividers { view.backgroundColor = verticalDividerColor }
        for view in borders { view.backgroundColor = borderColor }
        setNeedsLayout()
    }

    private func title(_ index: Int, isOn: Bool) -> NSAttributedString {
        let text = sectionTitles?[index] ?? ""
        if let titleFormatter { return titleFormatter(self, text, UInt(index), isOn) }
        var attributes: [NSAttributedString.Key: Any] = [.font: UIFont.systemFont(ofSize: 19), .foregroundColor: UIColor.black]
        func add(_ more: [AnyHashable: Any]?) {
            for (key, value) in more ?? [:] {
                if let key = key.base as? NSAttributedString.Key ?? (key.base as? String).map(NSAttributedString.Key.init(rawValue:)) { attributes[key] = value }
            }
        }
        add(titleTextAttributes)
        if isOn { add(selectedTitleTextAttributes) }
        return NSAttributedString(string: text, attributes: attributes)
    }

    // MARK: Places

    open override func layoutSubviews() {
        super.layoutSubviews()
        scroll.frame = bounds
        guard !segments.isEmpty else {
            box.isHidden = true
            stripe.isHidden = true
            return
        }
        let needed = segments.map { $0.sizeThatFits(.zero).width + segmentEdgeInset.left + segmentEdgeInset.right }
        var widths = needed
        if segmentWidthStyle == .fixed {
            // All as wide as the widest, and together at least as wide as the control.
            widths = needed.map { _ in max(bounds.width / CGFloat(needed.count), needed.max()!) }
        } else if shouldStretchSegmentsToScreenSize, needed.reduce(0, +) < bounds.width {
            let more = (bounds.width - needed.reduce(0, +)) / CGFloat(needed.count)
            widths = needed.map { $0 + more }
        }
        var x: CGFloat = 0
        for (index, segment) in segments.enumerated() {
            segment.frame = CGRect(x: x, y: segmentEdgeInset.top, width: widths[index], height: bounds.height - segmentEdgeInset.top - segmentEdgeInset.bottom)
            x += widths[index]
            if dividers.indices.contains(index) { dividers[index].frame = CGRect(x: x - verticalDividerWidth / 2, y: selectionIndicatorHeight * 2, width: verticalDividerWidth, height: max(0, bounds.height - selectionIndicatorHeight * 4)) }
        }
        scroll.contentSize = CGSize(width: x, height: bounds.height)
        placeIndicator()
        let sides: [(HMSegmentedControlBorderType, CGRect)] = [
            (.top, CGRect(x: 0, y: 0, width: bounds.width, height: borderWidth)), (.left, CGRect(x: 0, y: 0, width: borderWidth, height: bounds.height)),
            (.bottom, CGRect(x: 0, y: bounds.height - borderWidth, width: bounds.width, height: borderWidth)), (.right, CGRect(x: bounds.width - borderWidth, y: 0, width: borderWidth, height: bounds.height)),
        ]
        for (view, (side, frame)) in zip(borders, sides) {
            view.isHidden = !borderType.contains(side)
            view.frame = frame
        }
    }

    private func placeIndicator() {
        guard segments.indices.contains(Int(truncatingIfNeeded: selected)) else {
            box.isHidden = true
            stripe.isHidden = true
            return
        }
        let segment = segments[Int(selected)]
        box.isHidden = selectionStyle != .box
        stripe.isHidden = selectionIndicatorLocation == .none
        box.frame = CGRect(x: segment.frame.minX, y: 0, width: segment.frame.width, height: bounds.height)
        var width = segment.frame.width
        if selectionStyle == .arrow { width = selectionIndicatorHeight * 2 } else if selectionStyle == .textWidthStripe { width = min(width, segment.sizeThatFits(.zero).width) }
        let edges = selectionIndicatorEdgeInsets
        stripe.frame = CGRect(x: segment.frame.midX - width / 2 + edges.left, y: selectionIndicatorLocation == .top ? edges.top : bounds.height - selectionIndicatorHeight - edges.bottom,
                              width: max(0, width - (selectionStyle == .arrow ? 0 : edges.left + edges.right)), height: selectionIndicatorHeight)
        arrow.isHidden = selectionStyle != .arrow
        guard selectionStyle == .arrow else { return }
        let size = stripe.bounds.size, isTop = selectionIndicatorLocation == .top, path = UIBezierPath()
        path.move(to: CGPoint(x: 0, y: isTop ? 0 : size.height))
        path.addLine(to: CGPoint(x: size.width, y: isTop ? 0 : size.height))
        path.addLine(to: CGPoint(x: size.width / 2, y: isTop ? size.height : 0))
        path.close()
        arrow.path = path.cgPath
    }

    open override var intrinsicContentSize: CGSize {
        let sizes = segments.map { $0.sizeThatFits(.zero) }
        return CGSize(width: UIView.noIntrinsicMetric, height: (sizes.map(\.height).max() ?? 0) + 2 * selectionIndicatorHeight + segmentEdgeInset.top + segmentEdgeInset.bottom)
    }

    // MARK: Choosing

    private func choose(_ index: Int) {
        guard isTouchEnabled, isEnabled, UInt(index) != selected else { return }
        setSelectedSegmentIndex(UInt(index), animated: shouldAnimateUserSelection)
        sendActions(for: .valueChanged)
        indexChangeBlock?(UInt(index))
    }

    open func setSelectedSegmentIndex(_ index: UInt, animated: Bool) {
        let hadOne = selected != HMSegmentedControlNoSegment
        selected = index
        refresh()
        guard window != nil, !segments.isEmpty else { return }
        if animated, hadOne {
            UIView.animate(withDuration: 0.15, delay: 0, options: .curveLinear) { self.placeIndicator() }
        }
        layoutIfNeeded()
        guard segments.indices.contains(Int(truncatingIfNeeded: index)), scroll.contentSize.width > scroll.bounds.width else { return }
        // The chosen one comes to the middle.
        let x = min(max(segments[Int(index)].frame.midX - bounds.width / 2, 0), scroll.contentSize.width - bounds.width)
        scroll.setContentOffset(CGPoint(x: x, y: 0), animated: animated)
    }
}

/// A title, an image, or both.
private final class Segment: UIView {
    let label = UILabel(), picture = UIImageView()
    var position = HMSegmentedControlImagePosition.behindText, space: CGFloat = 0
    var tapped: (() -> Void)?

    override init(frame: CGRect) {
        super.init(frame: frame)
        label.textAlignment = .center
        label.numberOfLines = 0
        picture.contentMode = .center
        addSubview(picture)
        addSubview(label)
        isAccessibilityElement = true
        let tap = UITapGestureRecognizer()
        tap.addTarget { [weak self] _ in self?.tapped?() }
        addGestureRecognizer(tap)
    }

    required init?(coder: NSCoder) { nil }

    private var sizes: (text: CGSize, image: CGSize) {
        let text = (label.attributedText?.length ?? 0) == 0 ? .zero : label.sizeThatFits(CGSize(width: CGFloat.greatestFiniteMagnitude, height: .greatestFiniteMagnitude))
        return (CGSize(width: text.width.rounded(.up), height: text.height.rounded(.up)), picture.image?.size ?? .zero)
    }

    override func sizeThatFits(_ size: CGSize) -> CGSize {
        let (text, image) = sizes
        return switch position {
        case .behindText: CGSize(width: max(text.width, image.width), height: max(text.height, image.height))
        case .leftOfText, .rightOfText: CGSize(width: text.width + image.width + (text == .zero || image == .zero ? 0 : space), height: max(text.height, image.height))
        case .aboveText, .belowText: CGSize(width: max(text.width, image.width), height: text.height + image.height + (text == .zero || image == .zero ? 0 : space))
        }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        let (text, image) = sizes, all = sizeThatFits(.zero)
        let left = (bounds.width - all.width) / 2, top = (bounds.height - all.height) / 2
        func middle(_ size: CGSize) -> CGPoint { CGPoint(x: (bounds.width - size.width) / 2, y: (bounds.height - size.height) / 2) }
        var textAt = middle(text), imageAt = middle(image)
        switch position {
        case .behindText: break
        case .leftOfText: imageAt.x = left; textAt.x = left + all.width - text.width
        case .rightOfText: textAt.x = left; imageAt.x = left + all.width - image.width
        case .aboveText: imageAt.y = top; textAt.y = top + all.height - text.height
        case .belowText: textAt.y = top; imageAt.y = top + all.height - image.height
        }
        label.frame = CGRect(origin: textAt, size: text)
        picture.frame = CGRect(origin: imageAt, size: image)
    }
}

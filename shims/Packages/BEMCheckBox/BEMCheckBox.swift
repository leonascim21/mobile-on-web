// The browser's version of BEMCheckBox, which is in Objective-C: a box or a circle with a tick that draws itself.
import UIKit

public enum BEMBoxType: Int, Sendable { case circle = 0, square }
public enum BEMAnimationType: Int, Sendable { case stroke = 0, fill, bounce, flat, oneStroke, fade }

@preconcurrency @MainActor
public protocol BEMCheckBoxDelegate: NSObjectProtocol {
    func didTap(_ checkBox: BEMCheckBox)
    func animationDidStop(for checkBox: BEMCheckBox)
}

extension BEMCheckBoxDelegate {
    public func didTap(_ checkBox: BEMCheckBox) {}
    public func animationDidStop(for checkBox: BEMCheckBox) {}
}

@preconcurrency @MainActor
open class BEMCheckBox: UIControl {
    open weak var delegate: (any BEMCheckBoxDelegate)?
    open var on: Bool { get { isOn } set { setOn(newValue, animated: false) } }
    open var lineWidth: CGFloat = 2 { didSet { reload() } }
    open var cornerRadius: CGFloat = 3 { didSet { reload() } }
    open var animationDuration: CGFloat = 0.5
    open var hideBox = false { didSet { reload() } }
    open var onTintColor = UIColor(red: 0, green: 122 / 255, blue: 1, alpha: 1) { didSet { reload() } }
    open var onFillColor = UIColor.clear { didSet { reload() } }
    open var offFillColor = UIColor.clear { didSet { reload() } }
    open var onCheckColor = UIColor(red: 0, green: 122 / 255, blue: 1, alpha: 1) { didSet { reload() } }
    open override var tintColor: UIColor! { get { offColor } set { offColor = newValue ?? .lightGray; reload() } }
    open internal(set) weak var group: BEMCheckBoxGroup?
    open var boxType = BEMBoxType.circle { didSet { reload() } }
    open var onAnimationType = BEMAnimationType.stroke
    open var offAnimationType = BEMAnimationType.stroke
    open var minimumTouchSize = CGSize(width: 44, height: 44)

    private var isOn = false, offColor = UIColor.lightGray
    /// The box when it is off, what covers it when it is on, and the tick.
    private let off = CAShapeLayer(), box = CAShapeLayer(), check = CAShapeLayer()
    private var changes = 0

    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }

    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }

    private func setUp() {
        backgroundColor = .clear
        for one in [off, box, check] { layer.addSublayer(one) }
        check.fillColor = nil
        check.lineCap = .round
        check.lineJoin = .round
        isAccessibilityElement = true
        accessibilityTraits = .button
        let tap = UITapGestureRecognizer()
        tap.addTarget { [weak self] _ in self?.wasTapped() }
        addGestureRecognizer(tap)
        reload()
    }

    private func wasTapped() {
        // The last one of a group that needs one stays.
        guard isEnabled, !(isOn && group?.mustHaveSelection ?? false && group?.selectedCheckBox === self) else { return }
        setOn(!isOn, animated: true)
        delegate?.didTap(self)
        sendActions(for: .valueChanged)
    }

    open func setOn(_ on: Bool, animated: Bool) {
        guard on != isOn else { return }
        isOn = on
        changes += 1
        reload()
        if on { group?.didTurnOn(self) }
        guard animated, window != nil, animationDuration > 0 else { return }
        play(on ? onAnimationType : offAnimationType, forward: on)
        let now = changes
        DispatchQueue.main.asyncAfter(deadline: .now() + Double(animationDuration)) { [weak self] in
            guard let self, now == changes else { return }
            showWhatIsOn()
            delegate?.animationDidStop(for: self)
        }
    }

    open func reload() {
        for one in [off, box, check] { one.removeAllAnimations() }
        let side = min(bounds.width, bounds.height), whole = CGRect(x: bounds.midX - side / 2, y: bounds.midY - side / 2, width: side, height: side)
        let inside = whole.insetBy(dx: lineWidth / 2, dy: lineWidth / 2)
        let middle = CGPoint(x: bounds.midX, y: bounds.midY)
        for one in [off, box, check] {
            one.bounds = bounds
            one.position = middle
            one.lineWidth = lineWidth
        }
        let edge = boxType == .circle
            ? UIBezierPath(arcCenter: middle, radius: max(0, side - lineWidth) / 2, startAngle: -.pi / 4, endAngle: 1.75 * .pi, clockwise: true)
            : UIBezierPath(roundedRect: inside, cornerRadius: cornerRadius)
        off.path = edge.cgPath
        box.path = edge.cgPath
        off.strokeColor = hideBox ? nil : offColor.resolvedColor(with: traitCollection).cgColor
        off.fillColor = offFillColor.resolvedColor(with: traitCollection).cgColor
        box.strokeColor = hideBox ? nil : onTintColor.resolvedColor(with: traitCollection).cgColor
        box.fillColor = onFillColor.resolvedColor(with: traitCollection).cgColor
        check.strokeColor = onCheckColor.resolvedColor(with: traitCollection).cgColor
        // In a square it reaches further out than in a circle.
        let reach = boxType == .square ? side * 0.62 : side * 0.5, tick = UIBezierPath()
        tick.move(to: CGPoint(x: middle.x - reach * 0.46, y: middle.y + reach * 0.04))
        tick.addLine(to: CGPoint(x: middle.x - reach * 0.1, y: middle.y + reach * 0.38))
        tick.addLine(to: CGPoint(x: middle.x + reach * 0.5, y: middle.y - reach * 0.34))
        check.path = tick.cgPath
        showWhatIsOn()
        accessibilityValue = isOn ? "1" : "0"
    }

    private func showWhatIsOn() {
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        box.isHidden = !isOn
        check.isHidden = !isOn
        CATransaction.commit()
    }

    private func play(_ type: BEMAnimationType, forward: Bool) {
        box.isHidden = false
        check.isHidden = false
        func move(_ layer: CALayer, _ key: String, from: Double = 0) {
            let one = CABasicAnimation(keyPath: key)
            one.fromValue = forward ? from : 1
            one.toValue = forward ? 1 : from
            one.duration = Double(animationDuration)
            one.timingFunction = CAMediaTimingFunction(name: .easeInEaseOut)
            one.fillMode = .forwards
            one.isRemovedOnCompletion = false
            layer.add(one, forKey: key)
        }
        switch type {
        case .stroke, .oneStroke:
            move(box, "strokeEnd")
            move(check, "strokeEnd")
            if onFillColor != .clear { move(box, "opacity") }
        case .fill:
            move(box, "transform.scale")
            move(check, "opacity")
        case .bounce:
            move(box, "opacity")
            let one = CAKeyframeAnimation(keyPath: "transform.scale")
            one.values = forward ? [0, 1.3, 0.9, 1] : [1, 1.3, 0]
            one.duration = Double(animationDuration)
            one.fillMode = .forwards
            one.isRemovedOnCompletion = false
            check.add(one, forKey: "transform.scale")
        case .flat:
            move(box, "opacity")
            move(check, "transform.scale.y")
        case .fade:
            move(box, "opacity")
            move(check, "opacity")
        }
    }

    open override func layoutSubviews() {
        super.layoutSubviews()
        if off.bounds != bounds { reload() }
    }

    open override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        reload()
    }

    /// At least as big as a finger.
    open override func point(inside point: CGPoint, with event: UIEvent?) -> Bool {
        bounds.insetBy(dx: min(0, (bounds.width - minimumTouchSize.width) / 2), dy: min(0, (bounds.height - minimumTouchSize.height) / 2)).contains(point)
    }
}

/// Check boxes of which one can be on.
@preconcurrency @MainActor
open class BEMCheckBoxGroup: NSObject {
    public let checkBoxes = NSHashTable<AnyObject>.weakObjects()
    private var all: [BEMCheckBox] { checkBoxes.allObjects.compactMap { $0 as? BEMCheckBox } }
    open var selectedCheckBox: BEMCheckBox? {
        get { all.first { $0.on } }
        set {
            if let newValue { newValue.setOn(true, animated: false) } else { all.forEach { $0.setOn(false, animated: false) } }
        }
    }
    open var mustHaveSelection = false { didSet { if mustHaveSelection, selectedCheckBox == nil { all.first?.setOn(true, animated: false) } } }

    public override init() { super.init() }
    public convenience init(checkBoxes: [BEMCheckBox]?) {
        self.init()
        checkBoxes?.forEach { addCheckBox(toGroup: $0) }
    }

    open func addCheckBox(toGroup checkBox: BEMCheckBox) {
        checkBox.group?.removeCheckBox(fromGroup: checkBox)
        if checkBox.on { all.forEach { $0.setOn(false, animated: false) } }
        checkBoxes.add(checkBox)
        checkBox.group = self
        if mustHaveSelection, selectedCheckBox == nil { checkBox.setOn(true, animated: false) }
    }

    open func removeCheckBox(fromGroup checkBox: BEMCheckBox) {
        checkBoxes.remove(checkBox)
        checkBox.group = nil
    }

    func didTurnOn(_ checkBox: BEMCheckBox) { for one in all where one !== checkBox { one.setOn(false, animated: true) } }
}

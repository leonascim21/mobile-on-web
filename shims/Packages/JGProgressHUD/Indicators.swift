import UIKit

@preconcurrency @MainActor
open class JGProgressHUDIndicatorView: UIView {
    open private(set) var contentView: UIView?
    open var progress: Float = 0 { didSet { if progress != oldValue { progressDidChange(animated: false) } } }

    public init(contentView: UIView?) {
        self.contentView = contentView
        super.init(frame: contentView.map { CGRect(origin: .zero, size: $0.bounds.size) } ?? CGRect(x: 0, y: 0, width: 50, height: 50))
        if let contentView { addSubview(contentView) }
    }

    public override init(frame: CGRect) { super.init(frame: frame) }
    public required init?(coder: NSCoder) { super.init(coder: coder) }

    open func setProgress(_ progress: Float, animated: Bool) {
        guard animated else { self.progress = progress; return }
        UIView.animate(withDuration: 0.25) { self.progress = progress }
    }
    func progressDidChange(animated: Bool) {}

    open func setUpFor(_ style: JGProgressHUDStyle, vibrancyEnabled: Bool) {}
    open func setNeedsAccessibilityUpdate() {}
    open func updateAccessibilityIfNeeded() {}
    open func updateAccessibility() {}

    open override var intrinsicContentSize: CGSize {
        guard let contentView else { return bounds.size }
        let own = contentView.intrinsicContentSize
        return own.width > 0 && own.height > 0 && contentView.bounds.isEmpty ? own : contentView.bounds.size
    }

    open override func layoutSubviews() {
        super.layoutSubviews()
        contentView?.center = CGPoint(x: bounds.midX, y: bounds.midY)
    }
}

@preconcurrency @MainActor
open class JGProgressHUDIndeterminateIndicatorView: JGProgressHUDIndicatorView {
    private var wheel: UIActivityIndicatorView? { contentView as? UIActivityIndicatorView }

    public init() {
        let wheel = UIActivityIndicatorView(style: .large)
        wheel.frame.size = wheel.sizeThatFits(.zero)
        wheel.startAnimating()
        super.init(contentView: wheel)
    }

    public required init?(coder: NSCoder) { super.init(coder: coder) }
    open override func setUpFor(_ style: JGProgressHUDStyle, vibrancyEnabled: Bool) { setColor(style == .dark ? .white : .black) }
    open func setColor(_ color: UIColor) { wheel?.color = color }
}

@preconcurrency @MainActor
open class JGProgressHUDImageIndicatorView: JGProgressHUDIndicatorView {
    private var isOurs = false

    public init(image: UIImage) { super.init(contentView: UIImageView(image: image)) }
    public required init?(coder: NSCoder) { super.init(coder: coder) }

    /// A sign that has the colour of the text.
    init(symbol: String) {
        let picture = UIImageView(image: UIImage(systemName: symbol)?.withRenderingMode(.alwaysTemplate))
        picture.contentMode = .scaleAspectFit
        picture.frame.size = CGSize(width: 33, height: 33)
        super.init(contentView: picture)
        isOurs = true
    }

    open override func setUpFor(_ style: JGProgressHUDStyle, vibrancyEnabled: Bool) { if isOurs { contentView?.tintColor = style == .dark ? .white : .black } }
}

@preconcurrency @MainActor
open class JGProgressHUDSuccessIndicatorView: JGProgressHUDImageIndicatorView {
    public init() { super.init(symbol: "checkmark") }
    public required init?(coder: NSCoder) { super.init(coder: coder) }
}

@preconcurrency @MainActor
open class JGProgressHUDErrorIndicatorView: JGProgressHUDImageIndicatorView {
    public init() { super.init(symbol: "xmark") }
    public required init?(coder: NSCoder) { super.init(coder: coder) }
}

@preconcurrency @MainActor
open class JGProgressHUDRingIndicatorView: JGProgressHUDIndicatorView {
    open var ringBackgroundColor = UIColor.black { didSet { redraw() } }
    open var ringColor = UIColor.white { didSet { redraw() } }
    open var roundProgressLine = false { didSet { redraw() } }
    open var ringWidth: CGFloat = 3 { didSet { redraw() } }
    private let back = CAShapeLayer(), front = CAShapeLayer()

    public init() {
        super.init(contentView: nil)
        layer.addSublayer(back)
        layer.addSublayer(front)
        redraw()
    }

    public required init?(coder: NSCoder) { super.init(coder: coder) }

    open override func setUpFor(_ style: JGProgressHUDStyle, vibrancyEnabled: Bool) {
        ringColor = style == .dark ? .white : .black
        ringBackgroundColor = style == .dark ? .black : style == .light ? UIColor(white: 0.85, alpha: 1) : UIColor(white: 0.92, alpha: 1)
    }

    override func progressDidChange(animated: Bool) { front.strokeEnd = CGFloat(progress) }

    private func redraw() {
        let path = UIBezierPath(arcCenter: CGPoint(x: bounds.midX, y: bounds.midY), radius: max(0, min(bounds.width, bounds.height) / 2 - ringWidth / 2), startAngle: -.pi / 2, endAngle: 1.5 * .pi, clockwise: true).cgPath
        for (line, color) in [(back, ringBackgroundColor), (front, ringColor)] {
            line.path = path
            line.fillColor = nil
            line.lineWidth = ringWidth
            line.strokeColor = color.cgColor
        }
        front.lineCap = roundProgressLine ? .round : .butt
        front.strokeEnd = CGFloat(progress)
    }
}

@preconcurrency @MainActor
open class JGProgressHUDPieIndicatorView: JGProgressHUDIndicatorView {
    open var color = UIColor.white { didSet { redraw() } }
    open var fillColor = UIColor(white: 0.2, alpha: 1) { didSet { redraw() } }
    private let back = CAShapeLayer(), front = CAShapeLayer()

    public init() {
        super.init(contentView: nil)
        layer.addSublayer(back)
        layer.addSublayer(front)
        redraw()
    }

    public required init?(coder: NSCoder) { super.init(coder: coder) }

    open override func setUpFor(_ style: JGProgressHUDStyle, vibrancyEnabled: Bool) {
        color = style == .dark ? UIColor(white: 0.9, alpha: 1) : UIColor(white: 0.3, alpha: 1)
        fillColor = style == .dark ? UIColor(white: 0.2, alpha: 1) : UIColor(white: 0.85, alpha: 1)
    }

    override func progressDidChange(animated: Bool) { front.strokeEnd = CGFloat(progress) }

    private func redraw() {
        let middle = CGPoint(x: bounds.midX, y: bounds.midY), radius = max(0, min(bounds.width, bounds.height) / 2 - 2)
        back.path = UIBezierPath(arcCenter: middle, radius: radius, startAngle: 0, endAngle: 2 * .pi, clockwise: true).cgPath
        back.fillColor = fillColor.cgColor
        back.strokeColor = color.cgColor
        back.lineWidth = 2
        // A line half way to the middle, as wide as the circle's radius.
        front.path = UIBezierPath(arcCenter: middle, radius: (radius - 3) / 2, startAngle: -.pi / 2, endAngle: 1.5 * .pi, clockwise: true).cgPath
        front.fillColor = nil
        front.strokeColor = color.cgColor
        front.lineWidth = radius - 3
        front.strokeEnd = CGFloat(progress)
    }
}

// The browser's version of DZNEmptyDataSet, which is in Objective-C: what a table, collection or scroll
// view shows while it has nothing to show.
import UIKit

/// The same once more for those who also write `!` behind the result, which is again another method.
@preconcurrency @MainActor
public protocol _DZNOlderEmptyDataSetSource {
    func title(forEmptyDataSet scrollView: UIScrollView!) -> NSAttributedString!
    func description(forEmptyDataSet scrollView: UIScrollView!) -> NSAttributedString!
    func image(forEmptyDataSet scrollView: UIScrollView!) -> UIImage!
    func imageTintColor(forEmptyDataSet scrollView: UIScrollView!) -> UIColor!
    func imageAnimation(forEmptyDataSet scrollView: UIScrollView!) -> CAAnimation!
    func buttonTitle(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> NSAttributedString!
    func buttonImage(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> UIImage!
    func buttonBackgroundImage(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> UIImage!
    func backgroundColor(forEmptyDataSet scrollView: UIScrollView!) -> UIColor!
    func customView(forEmptyDataSet scrollView: UIScrollView!) -> UIView!
}

extension _DZNOlderEmptyDataSetSource {
    public func title(forEmptyDataSet scrollView: UIScrollView!) -> NSAttributedString! { nil }
    public func description(forEmptyDataSet scrollView: UIScrollView!) -> NSAttributedString! { nil }
    public func image(forEmptyDataSet scrollView: UIScrollView!) -> UIImage! { nil }
    public func imageTintColor(forEmptyDataSet scrollView: UIScrollView!) -> UIColor! { nil }
    public func imageAnimation(forEmptyDataSet scrollView: UIScrollView!) -> CAAnimation! { nil }
    public func buttonTitle(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> NSAttributedString! { nil }
    public func buttonImage(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> UIImage! { nil }
    public func buttonBackgroundImage(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> UIImage! { nil }
    public func backgroundColor(forEmptyDataSet scrollView: UIScrollView!) -> UIColor! { nil }
    public func customView(forEmptyDataSet scrollView: UIScrollView!) -> UIView! { nil }
}

/// Apps write these methods with `UIScrollView` or with `UIScrollView!`, as older versions of Swift asked
/// them to. Here that makes two methods, so each is there twice, and the first asks the second.
@preconcurrency @MainActor
public protocol DZNEmptyDataSetSource: NSObjectProtocol, _DZNOlderEmptyDataSetSource {
    func title(forEmptyDataSet scrollView: UIScrollView) -> NSAttributedString?
    func description(forEmptyDataSet scrollView: UIScrollView) -> NSAttributedString?
    func image(forEmptyDataSet scrollView: UIScrollView) -> UIImage?
    func imageTintColor(forEmptyDataSet scrollView: UIScrollView) -> UIColor?
    func imageAnimation(forEmptyDataSet scrollView: UIScrollView) -> CAAnimation?
    func buttonTitle(forEmptyDataSet scrollView: UIScrollView, for state: UIControl.State) -> NSAttributedString?
    func buttonImage(forEmptyDataSet scrollView: UIScrollView, for state: UIControl.State) -> UIImage?
    func buttonBackgroundImage(forEmptyDataSet scrollView: UIScrollView, for state: UIControl.State) -> UIImage?
    func backgroundColor(forEmptyDataSet scrollView: UIScrollView) -> UIColor?
    func customView(forEmptyDataSet scrollView: UIScrollView) -> UIView?
    func offset(forEmptyDataSet scrollView: UIScrollView) -> CGPoint
    func verticalOffset(forEmptyDataSet scrollView: UIScrollView) -> CGFloat
    func spaceHeight(forEmptyDataSet scrollView: UIScrollView) -> CGFloat
    func title(forEmptyDataSet scrollView: UIScrollView!) -> NSAttributedString?
    func description(forEmptyDataSet scrollView: UIScrollView!) -> NSAttributedString?
    func image(forEmptyDataSet scrollView: UIScrollView!) -> UIImage?
    func imageTintColor(forEmptyDataSet scrollView: UIScrollView!) -> UIColor?
    func imageAnimation(forEmptyDataSet scrollView: UIScrollView!) -> CAAnimation?
    func buttonTitle(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> NSAttributedString?
    func buttonImage(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> UIImage?
    func buttonBackgroundImage(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> UIImage?
    func backgroundColor(forEmptyDataSet scrollView: UIScrollView!) -> UIColor?
    func customView(forEmptyDataSet scrollView: UIScrollView!) -> UIView?
    func offset(forEmptyDataSet scrollView: UIScrollView!) -> CGPoint
    func verticalOffset(forEmptyDataSet scrollView: UIScrollView!) -> CGFloat
    func spaceHeight(forEmptyDataSet scrollView: UIScrollView!) -> CGFloat
}

extension DZNEmptyDataSetSource {
    public func title(forEmptyDataSet scrollView: UIScrollView) -> NSAttributedString? { title(forEmptyDataSet: Optional(scrollView)) }
    public func description(forEmptyDataSet scrollView: UIScrollView) -> NSAttributedString? { description(forEmptyDataSet: Optional(scrollView)) }
    public func image(forEmptyDataSet scrollView: UIScrollView) -> UIImage? { image(forEmptyDataSet: Optional(scrollView)) }
    public func imageTintColor(forEmptyDataSet scrollView: UIScrollView) -> UIColor? { imageTintColor(forEmptyDataSet: Optional(scrollView)) }
    public func imageAnimation(forEmptyDataSet scrollView: UIScrollView) -> CAAnimation? { imageAnimation(forEmptyDataSet: Optional(scrollView)) }
    public func buttonTitle(forEmptyDataSet scrollView: UIScrollView, for state: UIControl.State) -> NSAttributedString? { buttonTitle(forEmptyDataSet: Optional(scrollView), for: state) }
    public func buttonImage(forEmptyDataSet scrollView: UIScrollView, for state: UIControl.State) -> UIImage? { buttonImage(forEmptyDataSet: Optional(scrollView), for: state) }
    public func buttonBackgroundImage(forEmptyDataSet scrollView: UIScrollView, for state: UIControl.State) -> UIImage? { buttonBackgroundImage(forEmptyDataSet: Optional(scrollView), for: state) }
    public func backgroundColor(forEmptyDataSet scrollView: UIScrollView) -> UIColor? { backgroundColor(forEmptyDataSet: Optional(scrollView)) }
    public func customView(forEmptyDataSet scrollView: UIScrollView) -> UIView? { customView(forEmptyDataSet: Optional(scrollView)) }
    public func offset(forEmptyDataSet scrollView: UIScrollView) -> CGPoint { offset(forEmptyDataSet: Optional(scrollView)) }
    public func verticalOffset(forEmptyDataSet scrollView: UIScrollView) -> CGFloat { verticalOffset(forEmptyDataSet: Optional(scrollView)) }
    public func spaceHeight(forEmptyDataSet scrollView: UIScrollView) -> CGFloat { spaceHeight(forEmptyDataSet: Optional(scrollView)) }
    private var older: any _DZNOlderEmptyDataSetSource { self }
    public func title(forEmptyDataSet scrollView: UIScrollView!) -> NSAttributedString? { older.title(forEmptyDataSet: scrollView) }
    public func description(forEmptyDataSet scrollView: UIScrollView!) -> NSAttributedString? { older.description(forEmptyDataSet: scrollView) }
    public func image(forEmptyDataSet scrollView: UIScrollView!) -> UIImage? { older.image(forEmptyDataSet: scrollView) }
    public func imageTintColor(forEmptyDataSet scrollView: UIScrollView!) -> UIColor? { older.imageTintColor(forEmptyDataSet: scrollView) }
    public func imageAnimation(forEmptyDataSet scrollView: UIScrollView!) -> CAAnimation? { older.imageAnimation(forEmptyDataSet: scrollView) }
    public func buttonTitle(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> NSAttributedString? { older.buttonTitle(forEmptyDataSet: scrollView, for: state) }
    public func buttonImage(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> UIImage? { older.buttonImage(forEmptyDataSet: scrollView, for: state) }
    public func buttonBackgroundImage(forEmptyDataSet scrollView: UIScrollView!, for state: UIControl.State) -> UIImage? { older.buttonBackgroundImage(forEmptyDataSet: scrollView, for: state) }
    public func backgroundColor(forEmptyDataSet scrollView: UIScrollView!) -> UIColor? { older.backgroundColor(forEmptyDataSet: scrollView) }
    public func customView(forEmptyDataSet scrollView: UIScrollView!) -> UIView? { older.customView(forEmptyDataSet: scrollView) }
    public func offset(forEmptyDataSet scrollView: UIScrollView!) -> CGPoint { .zero }
    public func verticalOffset(forEmptyDataSet scrollView: UIScrollView!) -> CGFloat { 0 }
    public func spaceHeight(forEmptyDataSet scrollView: UIScrollView!) -> CGFloat { 0 }
}

@preconcurrency @MainActor
public protocol DZNEmptyDataSetDelegate: NSObjectProtocol {
    func emptyDataSetShouldFade(in scrollView: UIScrollView) -> Bool
    func emptyDataSetShouldBeForced(toDisplay scrollView: UIScrollView) -> Bool
    func emptyDataSetShouldDisplay(_ scrollView: UIScrollView) -> Bool
    func emptyDataSetShouldAllowTouch(_ scrollView: UIScrollView) -> Bool
    func emptyDataSetShouldAllowScroll(_ scrollView: UIScrollView) -> Bool
    func emptyDataSetShouldAnimateImageView(_ scrollView: UIScrollView) -> Bool
    func emptyDataSetDidTap(_ scrollView: UIScrollView)
    func emptyDataSetDidTapButton(_ scrollView: UIScrollView)
    func emptyDataSet(_ scrollView: UIScrollView, didTap view: UIView)
    func emptyDataSet(_ scrollView: UIScrollView, didTap button: UIButton)
    func emptyDataSetWillAppear(_ scrollView: UIScrollView)
    func emptyDataSetDidAppear(_ scrollView: UIScrollView)
    func emptyDataSetWillDisappear(_ scrollView: UIScrollView)
    func emptyDataSetDidDisappear(_ scrollView: UIScrollView)
    func emptyDataSetShouldFade(in scrollView: UIScrollView!) -> Bool
    func emptyDataSetShouldBeForced(toDisplay scrollView: UIScrollView!) -> Bool
    func emptyDataSetShouldDisplay(_ scrollView: UIScrollView!) -> Bool
    func emptyDataSetShouldAllowTouch(_ scrollView: UIScrollView!) -> Bool
    func emptyDataSetShouldAllowScroll(_ scrollView: UIScrollView!) -> Bool
    func emptyDataSetShouldAnimateImageView(_ scrollView: UIScrollView!) -> Bool
    func emptyDataSetDidTap(_ scrollView: UIScrollView!)
    func emptyDataSetDidTapButton(_ scrollView: UIScrollView!)
    func emptyDataSet(_ scrollView: UIScrollView!, didTap view: UIView!)
    func emptyDataSet(_ scrollView: UIScrollView!, didTap button: UIButton!)
    func emptyDataSetWillAppear(_ scrollView: UIScrollView!)
    func emptyDataSetDidAppear(_ scrollView: UIScrollView!)
    func emptyDataSetWillDisappear(_ scrollView: UIScrollView!)
    func emptyDataSetDidDisappear(_ scrollView: UIScrollView!)
}

extension DZNEmptyDataSetDelegate {
    public func emptyDataSetShouldFade(in scrollView: UIScrollView) -> Bool { emptyDataSetShouldFade(in: Optional(scrollView)) }
    public func emptyDataSetShouldBeForced(toDisplay scrollView: UIScrollView) -> Bool { emptyDataSetShouldBeForced(toDisplay: Optional(scrollView)) }
    public func emptyDataSetShouldDisplay(_ scrollView: UIScrollView) -> Bool { emptyDataSetShouldDisplay(Optional(scrollView)) }
    public func emptyDataSetShouldAllowTouch(_ scrollView: UIScrollView) -> Bool { emptyDataSetShouldAllowTouch(Optional(scrollView)) }
    public func emptyDataSetShouldAllowScroll(_ scrollView: UIScrollView) -> Bool { emptyDataSetShouldAllowScroll(Optional(scrollView)) }
    public func emptyDataSetShouldAnimateImageView(_ scrollView: UIScrollView) -> Bool { emptyDataSetShouldAnimateImageView(Optional(scrollView)) }
    public func emptyDataSetDidTap(_ scrollView: UIScrollView) { emptyDataSetDidTap(Optional(scrollView)) }
    public func emptyDataSetDidTapButton(_ scrollView: UIScrollView) { emptyDataSetDidTapButton(Optional(scrollView)) }
    public func emptyDataSet(_ scrollView: UIScrollView, didTap view: UIView) { emptyDataSet(Optional(scrollView), didTap: Optional(view)) }
    public func emptyDataSet(_ scrollView: UIScrollView, didTap button: UIButton) { emptyDataSet(Optional(scrollView), didTap: Optional(button)) }
    public func emptyDataSetWillAppear(_ scrollView: UIScrollView) { emptyDataSetWillAppear(Optional(scrollView)) }
    public func emptyDataSetDidAppear(_ scrollView: UIScrollView) { emptyDataSetDidAppear(Optional(scrollView)) }
    public func emptyDataSetWillDisappear(_ scrollView: UIScrollView) { emptyDataSetWillDisappear(Optional(scrollView)) }
    public func emptyDataSetDidDisappear(_ scrollView: UIScrollView) { emptyDataSetDidDisappear(Optional(scrollView)) }
    public func emptyDataSetShouldFade(in scrollView: UIScrollView!) -> Bool { true }
    public func emptyDataSetShouldBeForced(toDisplay scrollView: UIScrollView!) -> Bool { false }
    public func emptyDataSetShouldDisplay(_ scrollView: UIScrollView!) -> Bool { true }
    public func emptyDataSetShouldAllowTouch(_ scrollView: UIScrollView!) -> Bool { true }
    public func emptyDataSetShouldAllowScroll(_ scrollView: UIScrollView!) -> Bool { false }
    public func emptyDataSetShouldAnimateImageView(_ scrollView: UIScrollView!) -> Bool { false }
    public func emptyDataSetDidTap(_ scrollView: UIScrollView!) {}
    public func emptyDataSetDidTapButton(_ scrollView: UIScrollView!) {}
    public func emptyDataSet(_ scrollView: UIScrollView!, didTap view: UIView!) {}
    public func emptyDataSet(_ scrollView: UIScrollView!, didTap button: UIButton!) {}
    public func emptyDataSetWillAppear(_ scrollView: UIScrollView!) {}
    public func emptyDataSetDidAppear(_ scrollView: UIScrollView!) {}
    public func emptyDataSetWillDisappear(_ scrollView: UIScrollView!) {}
    public func emptyDataSetDidDisappear(_ scrollView: UIScrollView!) {}
}

nonisolated(unsafe) private var key = 0

extension UIScrollView {
    public var emptyDataSetSource: (any DZNEmptyDataSetSource)? {
        get { emptyDataSet?.source }
        set {
            if emptyDataSet == nil, newValue != nil { objc_setAssociatedObject(self, &key, EmptyDataSet(self), .OBJC_ASSOCIATION_RETAIN_NONATOMIC) }
            emptyDataSet?.source = newValue
            emptyDataSet?.start()
        }
    }
    public var emptyDataSetDelegate: (any DZNEmptyDataSetDelegate)? {
        get { emptyDataSet?.delegate }
        set {
            if emptyDataSet == nil, newValue != nil { objc_setAssociatedObject(self, &key, EmptyDataSet(self), .OBJC_ASSOCIATION_RETAIN_NONATOMIC) }
            emptyDataSet?.delegate = newValue
        }
    }
    public var isEmptyDataSetVisible: Bool { emptyDataSet?.isVisible ?? false }
    public func reloadEmptyDataSet() { emptyDataSet?.reload() }

    private var emptyDataSet: EmptyDataSet? { objc_getAssociatedObject(self, &key) as? EmptyDataSet }
}

@MainActor
private final class EmptyDataSet: NSObject {
    weak var source: (any DZNEmptyDataSetSource)?
    weak var delegate: (any DZNEmptyDataSetDelegate)?
    private weak var scrollView: UIScrollView?
    private var view: EmptyView?
    private var isWatching = false, seen: CGSize?, wasEmpty = false

    init(_ scrollView: UIScrollView) { self.scrollView = scrollView }

    var isVisible: Bool { view.map { !$0.isHidden && $0.superview != nil } ?? false }

    /// The library is told when the scroll view loads its data. This can't be, so it looks often: always
    /// while there is nothing, else when the content has another size.
    func start() {
        guard !isWatching else { return }
        isWatching = true
        DispatchQueue.main.async { [weak self] in self?.look() }
    }

    private func look() {
        guard let scrollView, source != nil else {
            isWatching = false
            return hide()
        }
        if scrollView.window != nil, wasEmpty || seen != scrollView.contentSize { reload(asksAgain: seen != scrollView.contentSize) }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.1) { [weak self] in self?.look() }
    }

    private var count: Int {
        switch scrollView {
        case let table as UITableView: (0..<table.numberOfSections).reduce(0) { $0 + table.numberOfRows(inSection: $1) }
        case let grid as UICollectionView: (0..<grid.numberOfSections).reduce(0) { $0 + grid.numberOfItems(inSection: $1) }
        default: 0
        }
    }

    /// `asksAgain` is also for the app's own view, which is a new one each time.
    func reload(asksAgain: Bool = true) {
        guard let scrollView, let source, scrollView.bounds.height > 0 else { return }
        seen = scrollView.contentSize
        wasEmpty = count == 0
        guard (delegate?.emptyDataSetShouldDisplay(scrollView) ?? true) && wasEmpty || delegate?.emptyDataSetShouldBeForced(toDisplay: scrollView) ?? false else { return hide() }

        let isNew = !isVisible, view = self.view ?? EmptyView()
        self.view = view
        if isNew { delegate?.emptyDataSetWillAppear(scrollView) }
        if isNew || asksAgain { view.custom = source.customView(forEmptyDataSet: scrollView) }
        if view.custom == nil {
            view.show(title: source.title(forEmptyDataSet: scrollView), detail: source.description(forEmptyDataSet: scrollView),
                      image: source.image(forEmptyDataSet: scrollView), tint: source.imageTintColor(forEmptyDataSet: scrollView),
                      space: source.spaceHeight(forEmptyDataSet: scrollView))
            for state in [UIControl.State.normal, .highlighted] {
                view.setButton(title: source.buttonTitle(forEmptyDataSet: scrollView, for: state), image: source.buttonImage(forEmptyDataSet: scrollView, for: state),
                               background: source.buttonBackgroundImage(forEmptyDataSet: scrollView, for: state), for: state)
            }
        }
        let offset = source.offset(forEmptyDataSet: scrollView)
        view.offset = CGPoint(x: offset.x, y: offset.y + source.verticalOffset(forEmptyDataSet: scrollView))
        view.backgroundColor = source.backgroundColor(forEmptyDataSet: scrollView) ?? .clear
        view.isUserInteractionEnabled = delegate?.emptyDataSetShouldAllowTouch(scrollView) ?? true
        scrollView.isScrollEnabled = delegate?.emptyDataSetShouldAllowScroll(scrollView) ?? false
        let inset = scrollView.adjustedContentInset
        let frame = CGRect(origin: CGPoint(x: -inset.left, y: -inset.top), size: scrollView.bounds.size)
        if view.frame != frame { view.frame = frame }

        if view.superview !== scrollView {
            view.tapped = { [weak self] view in
                guard let self, let delegate, let scrollView = self.scrollView else { return }
                delegate.emptyDataSet(scrollView, didTap: view)
                delegate.emptyDataSetDidTap(scrollView)
            }
            view.buttonTapped = { [weak self] button in
                guard let self, let delegate, let scrollView = self.scrollView else { return }
                delegate.emptyDataSet(scrollView, didTap: button)
                delegate.emptyDataSetDidTapButton(scrollView)
            }
            // A table's rows and headers stay above it.
            if scrollView is UITableView || scrollView is UICollectionView { scrollView.insertSubview(view, at: 0) } else { scrollView.addSubview(view) }
        }
        view.isHidden = false
        view.setNeedsLayout()
        let moves = delegate?.emptyDataSetShouldAnimateImageView(scrollView) ?? false
        view.animate(moves ? source.imageAnimation(forEmptyDataSet: scrollView) : nil)
        guard isNew else { return }
        if delegate?.emptyDataSetShouldFade(in: scrollView) ?? true {
            view.content.alpha = 0
            UIView.animate(withDuration: 0.25) { view.content.alpha = 1 }
        }
        delegate?.emptyDataSetDidAppear(scrollView)
    }

    private func hide() {
        guard isVisible, let view else { return }
        if let scrollView { delegate?.emptyDataSetWillDisappear(scrollView) }
        view.removeFromSuperview()
        self.view = nil
        guard let scrollView else { return }
        scrollView.isScrollEnabled = true
        delegate?.emptyDataSetDidDisappear(scrollView)
    }
}

/// An image, a title, a text and a button, one below the other in the middle, or the app's own view.
private final class EmptyView: UIView {
    let content = UIView()
    var offset = CGPoint.zero
    var tapped: ((UIView) -> Void)?, buttonTapped: ((UIButton) -> Void)?
    var custom: UIView? {
        didSet {
            guard custom !== oldValue else { return }
            oldValue?.removeFromSuperview()
            if let custom {
                custom.translatesAutoresizingMaskIntoConstraints = true
                content.addSubview(custom)
            }
        }
    }
    private let picture = UIImageView(), title = UILabel(), detail = UILabel(), button = UIButton(type: .custom)
    private var space: CGFloat = 11

    init() {
        super.init(frame: .zero)
        addSubview(content)
        title.font = .systemFont(ofSize: 27)
        detail.font = .systemFont(ofSize: 17)
        for label in [title, detail] {
            label.textColor = UIColor(white: 0.6, alpha: 1)
            label.textAlignment = .center
            label.numberOfLines = 0
        }
        detail.lineBreakMode = .byWordWrapping
        picture.contentMode = .scaleAspectFit
        for view in [picture, title, detail, button] { content.addSubview(view) }
        button.addTarget(nil, action: { [weak self] _ in if let self { buttonTapped?(button) } }, for: .touchUpInside)
        let tap = UITapGestureRecognizer()
        tap.addTarget { [weak self] _ in if let self { tapped?(self) } }
        addGestureRecognizer(tap)
    }

    required init?(coder: NSCoder) { nil }

    func show(title: NSAttributedString?, detail: NSAttributedString?, image: UIImage?, tint: UIColor?, space: CGFloat) {
        if self.title.attributedText != title { self.title.attributedText = title }
        if self.detail.attributedText != detail { self.detail.attributedText = detail }
        picture.image = tint == nil ? image : image?.withRenderingMode(.alwaysTemplate)
        if let tint { picture.tintColor = tint }
        self.space = space > 0 ? space : 11
    }

    func setButton(title: NSAttributedString?, image: UIImage?, background: UIImage?, for state: UIControl.State) {
        button.setAttributedTitle(title, for: state)
        button.setImage(image, for: state)
        button.setBackgroundImage(background, for: state)
    }

    func animate(_ animation: CAAnimation?) {
        guard let animation else { return picture.layer.removeAnimation(forKey: "empty") }
        if picture.layer.animation(forKey: "empty") == nil { picture.layer.add(animation, forKey: "empty") }
    }

    override func layoutSubviews() {
        super.layoutSubviews()
        content.frame = bounds
        let hasButton = button.attributedTitle(for: .normal) != nil || button.image(for: .normal) != nil
        picture.isHidden = custom != nil || picture.image == nil
        title.isHidden = custom != nil || (title.attributedText?.length ?? 0) == 0
        detail.isHidden = custom != nil || (detail.attributedText?.length ?? 0) == 0
        button.isHidden = custom != nil || !hasButton
        if let custom {
            var size = custom.bounds.size
            if size.width == 0 || size.height == 0 { size = custom.systemLayoutSizeFitting(UIView.layoutFittingCompressedSize) }
            custom.frame = CGRect(x: bounds.midX - size.width / 2 + offset.x, y: bounds.midY - size.height / 2 + offset.y, width: size.width, height: size.height)
            return
        }
        let edge = min(20, bounds.width / 16).rounded(), width = bounds.width - 2 * edge
        let parts: [UIView] = [picture, title, detail, button].filter { !$0.isHidden }
        let sizes = parts.map { part -> CGSize in
            if part === picture { return picture.image!.size }
            let size = part.sizeThatFits(CGSize(width: width, height: .greatestFiniteMagnitude))
            return CGSize(width: width, height: size.height.rounded(.up))
        }
        var y = bounds.midY + offset.y - (sizes.reduce(0) { $0 + $1.height } + space * CGFloat(max(0, parts.count - 1))) / 2
        for (part, size) in zip(parts, sizes) {
            part.frame = CGRect(x: bounds.midX - size.width / 2 + offset.x, y: y.rounded(), width: size.width, height: size.height)
            y += size.height + space
        }
    }
}

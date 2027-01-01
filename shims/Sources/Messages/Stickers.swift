import UIKit

open class MSSticker: NSObject, @unchecked Sendable {
    public let imageFileURL: URL
    public let localizedDescription: String
    let image: UIImage
    /// The image has to be there, and at most 500 KB big.
    public init(contentsOfFileURL fileURL: URL, localizedDescription: String) throws {
        guard fileURL.isFileURL else { throw failure(.improperFileURL, MSStickersErrorDomain) }
        guard let data = try? Data(contentsOf: fileURL) else { throw failure(.fileNotFound, MSStickersErrorDomain) }
        guard data.count <= 500 * 1024 else { throw failure(.stickerFileImproperFileSize, MSStickersErrorDomain) }
        guard let image = UIImage(data: data) else { throw failure(.stickerFileImproperFileFormat, MSStickersErrorDomain) }
        imageFileURL = fileURL
        self.localizedDescription = localizedDescription
        self.image = image
        super.init()
    }
}

@preconcurrency @MainActor
open class MSStickerView: UIView {
    open var sticker: MSSticker? { didSet { update() } }
    private let picture = UIImageView()

    public init(frame: CGRect, sticker: MSSticker?) {
        self.sticker = sticker
        super.init(frame: frame)
        setUp()
    }
    public override init(frame: CGRect) {
        super.init(frame: frame)
        setUp()
    }
    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        setUp()
    }
    private func setUp() {
        picture.contentMode = .scaleAspectFit
        addSubview(picture)
        isAccessibilityElement = true
        update()
    }
    private func update() {
        picture.image = sticker?.image
        accessibilityLabel = sticker?.localizedDescription
    }
    open override func layoutSubviews() {
        super.layoutSubviews()
        picture.frame = bounds
    }
    open var animationDuration: TimeInterval { picture.animationDuration }
    open func startAnimating() { picture.startAnimating() }
    open func stopAnimating() { picture.stopAnimating() }
    open func isAnimating() -> Bool { picture.isAnimating }
}

// MARK: - The browser

public enum MSStickerSize: Int, Sendable {
    case small = 0, regular, large
    var columns: Int { 4 - rawValue }
}

@preconcurrency @MainActor
public protocol MSStickerBrowserViewDataSource: AnyObject {
    func numberOfStickers(in stickerBrowserView: MSStickerBrowserView) -> Int
    func stickerBrowserView(_ stickerBrowserView: MSStickerBrowserView, stickerAt index: Int) -> MSSticker
}

@preconcurrency @MainActor
open class MSStickerBrowserView: UIView {
    public let stickerSize: MSStickerSize
    open weak var dataSource: (any MSStickerBrowserViewDataSource)?
    private let scroll = UIScrollView()
    private var stickers: [MSStickerView] = []
    private var hasLoaded = false

    public init(frame: CGRect, stickerSize: MSStickerSize) {
        self.stickerSize = stickerSize
        super.init(frame: frame)
        addSubview(scroll)
    }
    public override convenience init(frame: CGRect) { self.init(frame: frame, stickerSize: .regular) }
    public required init?(coder: NSCoder) {
        stickerSize = .regular
        super.init(coder: coder)
        addSubview(scroll)
    }

    open var contentOffset: CGPoint {
        get { scroll.contentOffset }
        set { scroll.contentOffset = newValue }
    }
    open var contentInset: UIEdgeInsets {
        get { scroll.contentInset }
        set { scroll.contentInset = newValue }
    }
    open func setContentOffset(_ contentOffset: CGPoint, animated: Bool) { scroll.setContentOffset(contentOffset, animated: animated) }

    open func reloadData() {
        hasLoaded = true
        stickers.forEach { $0.removeFromSuperview() }
        let count = dataSource?.numberOfStickers(in: self) ?? 0
        stickers = (0..<count).compactMap { index in dataSource.map { MSStickerView(frame: .zero, sticker: $0.stickerBrowserView(self, stickerAt: index)) } }
        stickers.forEach(scroll.addSubview)
        setNeedsLayout()
    }
    open override func layoutSubviews() {
        super.layoutSubviews()
        if !hasLoaded, dataSource != nil { reloadData() }
        scroll.frame = bounds
        let columns = stickerSize.columns, gap: CGFloat = 12, side = max(0, (bounds.width - gap * CGFloat(columns + 1)) / CGFloat(columns))
        for (index, sticker) in stickers.enumerated() {
            sticker.frame = CGRect(
                x: gap + CGFloat(index % columns) * (side + gap), y: gap + CGFloat(index / columns) * (side + gap), width: side, height: side
            )
        }
        scroll.contentSize = CGSize(width: bounds.width, height: gap + CGFloat((stickers.count + columns - 1) / columns) * (side + gap))
    }
}

@preconcurrency @MainActor
open class MSStickerBrowserViewController: UIViewController, MSStickerBrowserViewDataSource {
    public let stickerBrowserView: MSStickerBrowserView
    open var stickerSize: MSStickerSize { stickerBrowserView.stickerSize }
    public init(stickerSize: MSStickerSize) {
        stickerBrowserView = MSStickerBrowserView(frame: .zero, stickerSize: stickerSize)
        super.init(nibName: nil, bundle: nil)
    }
    public required init?(coder: NSCoder) {
        stickerBrowserView = MSStickerBrowserView(frame: .zero, stickerSize: .regular)
        super.init(coder: coder)
    }
    open override func viewDidLoad() {
        super.viewDidLoad()
        stickerBrowserView.frame = view.bounds
        stickerBrowserView.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        stickerBrowserView.dataSource = self
        view.addSubview(stickerBrowserView)
    }
    open func numberOfStickers(in stickerBrowserView: MSStickerBrowserView) -> Int { 0 }
    /// An app that says it has stickers has its own version of this.
    open func stickerBrowserView(_ stickerBrowserView: MSStickerBrowserView, stickerAt index: Int) -> MSSticker {
        fatalError("stickerBrowserView(_:stickerAt:) must be overridden")
    }
}

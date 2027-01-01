// A browser stand-in for Apple's CoreAudioKit. The two Bluetooth MIDI screens open and find nobody. A view for an
// audio unit is an ordinary, empty view controller, because no audio unit runs in a page.
@_exported import UIKit

/// The screen that looks for Bluetooth instruments. A page finds none, so it goes on searching.
@preconcurrency @MainActor
open class CABTMIDICentralViewController: UITableViewController {
    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public override init(nibName: String? = nil, bundle: Bundle? = nil) {
        super.init(style: .insetGrouped)
        title = "Bluetooth MIDI Devices"
    }
    public required init?(coder: NSCoder) {
        super.init(coder: coder)
        title = "Bluetooth MIDI Devices"
    }
    open override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { 1 }
    open override func tableView(_ tableView: UITableView, titleForHeaderInSection section: Int) -> String? { "Devices" }
    open override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = UITableViewCell(style: .default, reuseIdentifier: nil)
        cell.textLabel?.text = "Searching…"
        cell.textLabel?.textColor = .secondaryLabel
        cell.selectionStyle = .none
        let spinner = UIActivityIndicatorView(style: .medium)
        spinner.startAnimating()
        cell.accessoryView = spinner
        return cell
    }
}

/// The screen that makes the phone itself visible to other devices. Its switch moves, but nothing sees the page.
@preconcurrency @MainActor
open class CABTMIDILocalPeripheralViewController: UIViewController {
    private let status = UILabel()

    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public override init(nibName: String? = nil, bundle: Bundle? = nil) {
        super.init(nibName: nibName, bundle: bundle)
        title = "Bluetooth MIDI Device"
    }
    public required init?(coder: NSCoder) { super.init(coder: coder) }

    open override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemGroupedBackground
        let name = UILabel()
        name.text = "Advertise MIDI Service"
        name.setContentHuggingPriority(.defaultLow, for: .horizontal)
        let toggle = UISwitch()
        toggle.addAction(UIAction { [weak self, weak toggle] _ in
            self?.status.text = toggle?.isOn == true ? "Now discoverable. Not connected." : "Not discoverable."
        }, for: .valueChanged)
        let row = UIStackView(arrangedSubviews: [name, toggle])
        row.alignment = .center
        row.isLayoutMarginsRelativeArrangement = true
        row.layoutMargins = UIEdgeInsets(top: 8, left: 16, bottom: 8, right: 16)
        row.backgroundColor = .secondarySystemGroupedBackground
        row.layer.cornerRadius = 10
        status.text = "Not discoverable."
        status.font = .preferredFont(forTextStyle: .footnote)
        status.textColor = .secondaryLabel
        let all = UIStackView(arrangedSubviews: [row, status])
        all.axis = .vertical
        all.spacing = 8
        all.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(all)
        NSLayoutConstraint.activate([
            all.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 20),
            all.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 16),
            all.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -16),
        ])
    }
}

// MARK: - Audio units

@preconcurrency @MainActor
open class AUViewController: UIViewController {
    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public override init(nibName: String? = nil, bundle: Bundle? = nil) { super.init(nibName: nibName, bundle: bundle) }
    public required init?(coder: NSCoder) { super.init(coder: coder) }
}

@preconcurrency @MainActor
open class AUGenericViewController: UIViewController {
    public convenience init() { self.init(nibName: nil, bundle: nil) }
    public override init(nibName: String? = nil, bundle: Bundle? = nil) { super.init(nibName: nibName, bundle: bundle) }
    public required init?(coder: NSCoder) { super.init(coder: coder) }
}

open class AUAudioUnitViewConfiguration: NSObject, NSSecureCoding, @unchecked Sendable {
    public let width: CGFloat
    public let height: CGFloat
    public let hostHasController: Bool

    public init(width: CGFloat, height: CGFloat, hostHasController: Bool) {
        self.width = width
        self.height = height
        self.hostHasController = hostHasController
        super.init()
    }
    public required init?(coder: NSCoder) {
        width = coder.decodeDouble(forKey: "width")
        height = coder.decodeDouble(forKey: "height")
        hostHasController = coder.decodeBool(forKey: "hostHasController")
        super.init()
    }
    open func encode(with coder: NSCoder) {
        coder.encode(Double(width), forKey: "width")
        coder.encode(Double(height), forKey: "height")
        coder.encode(hostHasController, forKey: "hostHasController")
    }
    open class var supportsSecureCoding: Bool { true }
    open override func isEqual(_ object: Any?) -> Bool {
        guard let other = object as? AUAudioUnitViewConfiguration else { return false }
        return width == other.width && height == other.height && hostHasController == other.hostHasController
    }
    open override var hash: Int { Int(width) &* 31 &+ Int(height) }
}

// MARK: - Sound between apps

@preconcurrency @MainActor
open class CAInterAppAudioSwitcherView: UIView {
    open var isShowingAppNames = false
    open func contentWidth() -> CGFloat { 0 }
}

/// Another app never plays through this one, so it is never connected.
@preconcurrency @MainActor
open class CAInterAppAudioTransportView: UIView {
    open var isEnabled = true
    open var isPlaying: Bool { false }
    open var isRecording: Bool { false }
    open var isConnected: Bool { false }
    open var labelColor: UIColor = .label
    open var currentTimeLabelFont: UIFont = .systemFont(ofSize: 17)
    open var rewindButtonColor: UIColor = .label
    open var playButtonColor: UIColor = .label
    open var pauseButtonColor: UIColor = .label
    open var recordButtonColor: UIColor = .red
}

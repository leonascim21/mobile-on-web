// A browser stand-in for Apple's PassKit. This is a phone without cards: it could pay, but no payment is made.
// A pass the app makes or downloads is read and can be added, but it is only kept until the page is closed.
@_exported import Contacts
@_exported import SwiftUI
@_exported import UIKit
import Compression

// MARK: - Passes

public enum PKPassType: UInt, Sendable {
    case barcode = 0, secureElement = 1, any = 0xFFFF_FFFF
    public static var payment: PKPassType { .secureElement }
}

open class PKObject: NSObject {}

open class PKPassRelevantDate: NSObject {
    public let date: Date?
    public let interval: DateInterval?
    init(date: Date?, interval: DateInterval?) {
        self.date = date
        self.interval = interval
        super.init()
    }
}

/// A pass, read from the `pass.json` of its file. Its signature isn't checked.
open class PKPass: PKObject, @unchecked Sendable {
    private let values: [String: Any]
    private let picture: UIImage?

    public override init() {
        values = [:]
        picture = nil
        super.init()
    }
    public init(data: Data) throws {
        let files = PassFile(data)
        guard let json = files.contents(of: "pass.json"), let values = try? JSONSerialization.jsonObject(with: json) as? [String: Any],
              values["passTypeIdentifier"] is String, values["serialNumber"] is String
        else {
            throw PKPassKitError(.invalidDataError, userInfo: [NSLocalizedDescriptionKey: "The pass cannot be read because it isn’t valid."])
        }
        self.values = values
        picture = ["icon@3x.png", "icon@2x.png", "icon.png"].lazy.compactMap { files.contents(of: $0) }.first.flatMap { UIImage(data: $0) }
        super.init()
    }

    private func text(_ key: String) -> String { values[key] as? String ?? "" }
    private static func date(_ value: Any?) -> Date? {
        guard let text = value as? String else { return nil }
        let formatter = ISO8601DateFormatter()
        if let date = formatter.date(from: text) { return date }
        // Passes may leave out the seconds: 2030-01-31T10:00+01:00.
        guard let time = text.firstIndex(of: "T"), let zone = text[time...].firstIndex(where: { "+-Z".contains($0) }) else { return nil }
        return formatter.date(from: text[..<zone] + ":00" + text[zone...])
    }

    open var passType: PKPassType { .barcode }
    open var passTypeIdentifier: String { text("passTypeIdentifier") }
    open var serialNumber: String { text("serialNumber") }
    open var organizationName: String { text("organizationName") }
    open var localizedDescription: String { text("description") }
    open var localizedName: String {
        for (style, name) in [("boardingPass", "Boarding Pass"), ("coupon", "Coupon"), ("eventTicket", "Event Ticket"), ("storeCard", "Store Card")] where values[style] != nil { return name }
        return "Pass"
    }
    open var icon: UIImage { picture ?? UIImage() }
    open var authenticationToken: String? { values["authenticationToken"] as? String }
    open var webServiceURL: URL? { (values["webServiceURL"] as? String).flatMap { URL(string: $0) } }
    open var userInfo: [AnyHashable: Any]? { values["userInfo"] as? [String: Any] }
    open var relevantDate: Date? { Self.date(values["relevantDate"]) }
    open var relevantDates: [PKPassRelevantDate] {
        (values["relevantDates"] as? [[String: Any]] ?? []).map {
            let start = Self.date($0["startDate"]), end = Self.date($0["endDate"])
            return PKPassRelevantDate(date: Self.date($0["date"]), interval: start.flatMap { start in end.map { DateInterval(start: start, end: max(start, $0)) } })
        }
    }
    open var passURL: URL? { nil }
    open var isRemotePass: Bool { false }
    open var deviceName: String { MainActor.assumeIsolated { UIDevice.current.name } }
    open var paymentPass: PKPaymentPass? { nil }
    open var secureElementPass: PKSecureElementPass? { nil }

    open func localizedValue(forFieldKey key: String) -> Any? {
        for style in ["boardingPass", "coupon", "eventTicket", "storeCard", "generic"] {
            for case let fields as [[String: Any]] in ((values[style] as? [String: Any]) ?? [:]).values {
                if let field = fields.first(where: { $0["key"] as? String == key }) { return field["value"] }
            }
        }
        return nil
    }

    fileprivate func isSame(as other: PKPass) -> Bool { passTypeIdentifier == other.passTypeIdentifier && serialNumber == other.serialNumber }
}

/// The files in a pass, which is a zip archive.
private struct PassFile {
    private var files: [String: (start: Int, size: Int, fullSize: Int, isPacked: Bool)] = [:]
    private let bytes: [UInt8]

    init(_ data: Data) {
        bytes = [UInt8](data)
        // The archive's list is at its end, after a mark of 22 bytes and maybe a comment.
        guard bytes.count >= 22, let end = stride(from: bytes.count - 22, through: max(0, bytes.count - 65_557), by: -1).first(where: { number($0, 4) == 0x0605_4B50 }) else { return }
        var entry = number(end + 16, 4)
        for _ in 0..<number(end + 10, 2) {
            guard number(entry, 4) == 0x0201_4B50 else { return }
            let nameEnd = entry + 46 + number(entry + 28, 2), local = number(entry + 42, 4)
            guard nameEnd <= bytes.count, number(local, 4) == 0x0403_4B50 else { return }
            let name = String(decoding: bytes[(entry + 46)..<nameEnd], as: UTF8.self)
            let start = local + 30 + number(local + 26, 2) + number(local + 28, 2)
            files[name] = (start, number(entry + 20, 4), number(entry + 24, 4), number(entry + 10, 2) == 8)
            entry = nameEnd + number(entry + 30, 2) + number(entry + 32, 2)
        }
    }

    /// The number of so many bytes at a place, or 0 outside the archive.
    private func number(_ index: Int, _ count: Int) -> Int {
        guard index >= 0, index <= bytes.count - count else { return 0 }
        return Int(truncatingIfNeeded: (0..<count).reduce(UInt64(0)) { $0 | UInt64(bytes[index + $1]) << (8 * UInt64($1)) })
    }

    func contents(of name: String) -> Data? {
        guard let file = files[name], file.start >= 0, file.size >= 0, file.fullSize >= 0, file.fullSize < 50_000_000,
              file.start <= bytes.count, file.size <= bytes.count - file.start else { return nil }
        let packed = Array(bytes[file.start..<(file.start + file.size)])
        guard file.isPacked else { return Data(packed) }
        guard file.fullSize > 0 else { return Data() }
        var full = [UInt8](repeating: 0, count: file.fullSize)
        let count = full.withUnsafeMutableBufferPointer { out in
            packed.withUnsafeBufferPointer { compression_decode_buffer(out.baseAddress!, out.count, $0.baseAddress!, $0.count, nil, COMPRESSION_ZLIB) }
        }
        return count == file.fullSize ? Data(full) : nil
    }
}

/// A card for paying, or a key. This phone has none.
open class PKSecureElementPass: PKPass, @unchecked Sendable {
    public enum PassActivationState: Int, Sendable { case activated = 0, requiresActivation, activating, suspended, deactivated }
    open override var passType: PKPassType { .secureElement }
    open var primaryAccountIdentifier: String { "" }
    open var primaryAccountNumberSuffix: String { "" }
    open var deviceAccountIdentifier: String { "" }
    open var deviceAccountNumberSuffix: String { "" }
    open var devicePassIdentifier: String? { nil }
    open var pairedTerminalIdentifier: String? { nil }
    open var passActivationState: PassActivationState { .deactivated }
}

public enum PKPaymentPassActivationState: UInt, Sendable { case activated = 0, requiresActivation, activating, suspended, deactivated }
open class PKPaymentPass: PKSecureElementPass, @unchecked Sendable {
    open var activationState: PKPaymentPassActivationState { .deactivated }
}

// MARK: - The library

public typealias PKSuppressionRequestToken = Int
public enum PKPassLibraryAddPassesStatus: Int, Sendable { case didAddPasses = 0, shouldReviewPasses, didCancelAddPasses }
public enum PKAutomaticPassPresentationSuppressionResult: UInt, Sendable { case notSupported = 0, alreadyPresenting, denied, cancelled, success }

public struct PKPassLibraryNotificationName: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public static let PKPassLibraryDidChange = PKPassLibraryNotificationName("PKPassLibraryDidChangeNotification")
    public static let PKPassLibraryRemotePaymentPassesDidChange = PKPassLibraryNotificationName("PKPassLibraryRemotePaymentPassesDidChangeNotification")
}

public struct PKPassLibraryNotificationKey: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let addedPassesUserInfoKey = PKPassLibraryNotificationKey(rawValue: "PKPassLibraryAddedPassesUserInfo")
    public static let replacementPassesUserInfoKey = PKPassLibraryNotificationKey(rawValue: "PKPassLibraryReplacementPassesUserInfo")
    public static let removedPassInfosUserInfoKey = PKPassLibraryNotificationKey(rawValue: "PKPassLibraryRemovedPassInfosUserInfo")
    public static let passTypeIdentifierUserInfoKey = PKPassLibraryNotificationKey(rawValue: "PKPassLibraryPassTypeIdentifierUserInfo")
    public static let recoveredPassesUserInfoKey = PKPassLibraryNotificationKey(rawValue: "PKPassLibraryRecoveredPassesUserInfo")
    public static let serialNumberUserInfoKey = PKPassLibraryNotificationKey(rawValue: "PKPassLibrarySerialNumberUserInfo")
}

/// The passes the app added since the page was opened.
open class PKPassLibrary: NSObject, @unchecked Sendable {
    public enum Capability: Int, Sendable { case backgroundAddPasses = 0 }
    public enum AuthorizationStatus: Int, Sendable { case notDetermined = 0, denied, authorized, restricted }

    private nonisolated(unsafe) static var kept: [PKPass] = []
    public override init() { super.init() }

    open class func isPassLibraryAvailable() -> Bool { true }
    open func passes() -> [PKPass] { Self.kept }
    open func passes(of passType: PKPassType) -> [PKPass] { passType == .secureElement ? [] : Self.kept }
    open func passes(withReaderIdentifier readerIdentifier: String) -> Set<PKSecureElementPass> { [] }
    open func pass(withPassTypeIdentifier identifier: String, serialNumber: String) -> PKPass? {
        Self.kept.first { $0.passTypeIdentifier == identifier && $0.serialNumber == serialNumber }
    }
    open func containsPass(_ pass: PKPass) -> Bool { Self.kept.contains { $0.isSame(as: pass) } }
    open var remoteSecureElementPasses: [PKSecureElementPass] { [] }
    open func remotePaymentPasses() -> [PKPaymentPass] { [] }

    @preconcurrency open func addPasses(_ passes: [PKPass], withCompletionHandler completion: (@Sendable (PKPassLibraryAddPassesStatus) -> Void)? = nil) {
        Self.add(passes)
        DispatchQueue.main.async { completion?(.didAddPasses) }
    }
    @discardableResult
    open func addPasses(_ passes: [PKPass]) async -> PKPassLibraryAddPassesStatus {
        Self.add(passes)
        return .didAddPasses
    }
    @discardableResult
    open func replacePass(with pass: PKPass) -> Bool {
        guard containsPass(pass) else { return false }
        Self.add([pass])
        return true
    }
    open func removePass(_ pass: PKPass) {
        guard containsPass(pass) else { return }
        Self.kept.removeAll { $0.isSame(as: pass) }
        Self.tell(.removedPassInfosUserInfoKey, [[
            PKPassLibraryNotificationKey.passTypeIdentifierUserInfoKey: pass.passTypeIdentifier,
            PKPassLibraryNotificationKey.serialNumberUserInfoKey: pass.serialNumber,
        ]])
    }

    static func add(_ passes: [PKPass]) {
        for pass in passes {
            if let index = kept.firstIndex(where: { $0.isSame(as: pass) }) {
                kept[index] = pass
                tell(.replacementPassesUserInfoKey, [pass])
            } else {
                kept.append(pass)
                tell(.addedPassesUserInfoKey, [pass])
            }
        }
    }
    private static func tell(_ key: PKPassLibraryNotificationKey, _ value: Any) {
        NotificationCenter.default.post(
            name: Notification.Name(PKPassLibraryNotificationName.PKPassLibraryDidChange.rawValue), object: nil, userInfo: [key: value])
    }

    // Cards can't be added in a page.
    open func openPaymentSetup() {}
    open func openPaymentSetup(merchantIdentifier: String) {}
    open func present(_ pass: PKPaymentPass) {}
    open func present(_ pass: PKSecureElementPass) {}
    open func canAddPaymentPass(withPrimaryAccountIdentifier primaryAccountIdentifier: String) -> Bool { false }
    open func canAddSecureElementPass(primaryAccountIdentifier: String) -> Bool { false }
    open func canAddFelicaPass() -> Bool { false }
    open var isSecureElementPassActivationAvailable: Bool { false }
    open func isPaymentPassActivationAvailable() -> Bool { false }
    @preconcurrency open func activate(_ secureElementPass: PKSecureElementPass, activationData: Data, completion: (@Sendable (Bool, (any Error)?) -> Void)? = nil) {
        DispatchQueue.main.async { completion?(false, PKPassKitError(.notEntitledError)) }
    }
    open func authorizationStatus(for capability: Capability) -> AuthorizationStatus { .denied }
    @preconcurrency open func requestAuthorization(for capability: Capability, completion: @escaping @Sendable (AuthorizationStatus) -> Void) {
        DispatchQueue.main.async { completion(.denied) }
    }
    @discardableResult
    open func requestAuthorization(for capability: Capability) async -> AuthorizationStatus { .denied }

    @discardableResult
    open class func requestAutomaticPassPresentationSuppression(responseHandler: @escaping (PKAutomaticPassPresentationSuppressionResult) -> Void) -> PKSuppressionRequestToken {
        nonisolated(unsafe) let responseHandler = responseHandler
        DispatchQueue.main.async { responseHandler(.notSupported) }
        return 0
    }
    open class func endAutomaticPassPresentationSuppression(withRequestToken requestToken: PKSuppressionRequestToken) {}
    open class func isSuppressingAutomaticPassPresentation() -> Bool { false }
}

// MARK: - Adding passes

@preconcurrency
public protocol PKAddPassesViewControllerDelegate: AnyObject {
    func addPassesViewControllerDidFinish(_ controller: PKAddPassesViewController)
}

extension PKAddPassesViewControllerDelegate {
    public func addPassesViewControllerDidFinish(_ controller: PKAddPassesViewController) { controller.dismiss(animated: true) }
}

/// Shows the passes by name, to add them or not.
@preconcurrency @MainActor
open class PKAddPassesViewController: UIViewController {
    open weak var delegate: (any PKAddPassesViewControllerDelegate)?
    private let passes: [PKPass]
    /// Told whether the passes were added, for the SwiftUI button.
    var onFinish: ((Bool) -> Void)?

    open nonisolated class func canAddPasses() -> Bool { true }

    public init?(passes: [PKPass]) {
        guard !passes.isEmpty else { return nil }
        self.passes = passes
        super.init(nibName: nil, bundle: nil)
    }
    public convenience init?(pass: PKPass) { self.init(passes: [pass]) }
    public init(issuerData: Data, signature: Data) throws { throw PKPassKitError(.notEntitledError) }
    public required init?(coder: NSCoder) { nil }

    open override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        let column = UIStackView()
        column.axis = .vertical
        column.spacing = 12
        for pass in passes {
            let name = UILabel()
            name.font = .preferredFont(forTextStyle: .title2)
            name.text = pass.organizationName
            name.numberOfLines = 0
            let detail = UILabel()
            detail.textColor = .secondaryLabel
            detail.text = pass.localizedDescription
            column.addArrangedSubview(name)
            column.addArrangedSubview(detail)
            column.setCustomSpacing(24, after: detail)
        }
        let isNew = passes.contains { !PKPassLibrary().containsPass($0) }
        let add = UIButton(configuration: .filled(), primaryAction: UIAction(title: isNew ? "Add" : "Update") { [weak self] _ in self?.finish(adding: true) })
        let cancel = UIButton(type: .system, primaryAction: UIAction(title: "Cancel") { [weak self] _ in self?.finish(adding: false) })
        column.addArrangedSubview(add)
        column.addArrangedSubview(cancel)
        column.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(column)
        NSLayoutConstraint.activate([
            column.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor, constant: 32),
            column.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            column.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
        ])
    }

    private func finish(adding: Bool) {
        if adding { PKPassLibrary.add(passes) }
        onFinish?(adding)
        if let delegate { delegate.addPassesViewControllerDidFinish(self) } else if onFinish == nil { dismiss(animated: true) }
    }
}

// MARK: - Adding cards

public struct PKEncryptionScheme: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let ECC_V2 = PKEncryptionScheme(rawValue: "ECC_V2")
    public static let RSA_V2 = PKEncryptionScheme(rawValue: "RSA_V2")
}
public enum PKAddPaymentPassStyle: Int, Sendable { case payment = 0, access }

open class PKLabeledValue: NSObject {
    public let label: String
    public let value: String
    public init(label: String, value: String) {
        self.label = label
        self.value = value
        super.init()
    }
}

open class PKAddPaymentPassRequestConfiguration: NSObject {
    public let encryptionScheme: PKEncryptionScheme
    open var style = PKAddPaymentPassStyle.payment
    open var cardholderName: String?
    open var primaryAccountSuffix: String?
    open var cardDetails: [PKLabeledValue] = []
    open var localizedDescription: String?
    open var primaryAccountIdentifier: String?
    open var paymentNetwork: PKPaymentNetwork?
    open var productIdentifiers: Set<String> = []
    open var requiresFelicaSecureElement = false
    public init?(encryptionScheme: PKEncryptionScheme) {
        self.encryptionScheme = encryptionScheme
        super.init()
    }
}

open class PKAddPaymentPassRequest: NSObject {
    open var encryptedPassData: Data?
    open var activationData: Data?
    open var ephemeralPublicKey: Data?
    open var wrappedKey: Data?
    public override init() { super.init() }
}

@preconcurrency
public protocol PKAddPaymentPassViewControllerDelegate: AnyObject {
    @preconcurrency func addPaymentPassViewController(_ controller: PKAddPaymentPassViewController, generateRequestWithCertificateChain certificates: [Data], nonce: Data, nonceSignature: Data, completionHandler handler: @escaping @Sendable (PKAddPaymentPassRequest) -> Void)
    func addPaymentPassViewController(_ controller: PKAddPaymentPassViewController, didFinishAdding pass: PKPaymentPass?, error: (any Error)?)
}

@preconcurrency @MainActor
open class PKAddPaymentPassViewController: _PassKitClosingViewController {
    open weak var delegate: (any PKAddPaymentPassViewControllerDelegate)?
    open nonisolated class func canAddPaymentPass() -> Bool { false }
    public init?(requestConfiguration configuration: PKAddPaymentPassRequestConfiguration, delegate: (any PKAddPaymentPassViewControllerDelegate)?) {
        self.delegate = delegate
        super.init(nibName: nil, bundle: nil)
    }
    public required init?(coder: NSCoder) { nil }
    override func close() { delegate?.addPaymentPassViewController(self, didFinishAdding: nil, error: PKAddPaymentPassError.unsupported) }
}

open class PKAddSecureElementPassConfiguration: NSObject {
    open var issuerIdentifier: String?
    open var localizedDescription: String?
}

@preconcurrency
public protocol PKAddSecureElementPassViewControllerDelegate: AnyObject {
    func addSecureElementPassViewController(_ controller: PKAddSecureElementPassViewController, didFinishAddingSecureElementPasses passes: [PKSecureElementPass]?, error: (any Error)?)
}

@preconcurrency @MainActor
open class PKAddSecureElementPassViewController: _PassKitClosingViewController {
    open weak var delegate: (any PKAddSecureElementPassViewControllerDelegate)?
    open nonisolated class func canAddSecureElementPass(configuration: PKAddSecureElementPassConfiguration) -> Bool { false }
    public init?(configuration: PKAddSecureElementPassConfiguration, delegate: (any PKAddSecureElementPassViewControllerDelegate)?) {
        self.delegate = delegate
        super.init(nibName: nil, bundle: nil)
    }
    public required init?(coder: NSCoder) { nil }
    override func close() {
        delegate?.addSecureElementPassViewController(self, didFinishAddingSecureElementPasses: nil, error: PKAddSecureElementPassError(.deviceNotSupportedError))
    }
}

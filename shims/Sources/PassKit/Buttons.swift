// The buttons to pay and to add a pass, in UIKit and SwiftUI: plain ones with a text, without any logo.
import SwiftUI
import UIKit

public enum PKPaymentButtonStyle: Int, Sendable { case white = 0, whiteOutline, black, automatic }
public enum PKPaymentButtonType: Int, Sendable {
    case plain = 0, buy, setUp, inStore, donate, checkout, book, subscribe, reload, addMoney, topUp, order, rent, support
    case contribute, tip, `continue`

    var title: String {
        switch self {
        case .plain, .inStore: "Pay"
        case .buy: "Buy"
        case .setUp: "Set Up"
        case .donate: "Donate"
        case .checkout: "Check Out"
        case .book: "Book"
        case .subscribe: "Subscribe"
        case .reload: "Reload"
        case .addMoney: "Add Money"
        case .topUp: "Top Up"
        case .order: "Order"
        case .rent: "Rent"
        case .support: "Support"
        case .contribute: "Contribute"
        case .tip: "Tip"
        case .continue: "Continue"
        }
    }
}

@preconcurrency @MainActor
open class PKPaymentButton: UIButton {
    private let style: PKPaymentButtonStyle
    open var cornerRadius: CGFloat = 4 { didSet { layer.cornerRadius = cornerRadius } }

    public init(paymentButtonType type: PKPaymentButtonType, paymentButtonStyle style: PKPaymentButtonStyle) {
        self.style = style
        super.init(frame: CGRect(x: 0, y: 0, width: 140, height: 30))
        paint(type.title, isDark: style == .black || style == .automatic, isAutomatic: style == .automatic, hasOutline: style == .whiteOutline)
        layer.cornerRadius = cornerRadius
    }
    public convenience init(type: PKPaymentButtonType, style: PKPaymentButtonStyle) { self.init(paymentButtonType: type, paymentButtonStyle: style) }
    public convenience init(paymentButtonType type: PKPaymentButtonType, paymentButtonStyle style: PKPaymentButtonStyle, disableCardArt: Bool) {
        self.init(paymentButtonType: type, paymentButtonStyle: style)
    }
    public convenience init(type: PKPaymentButtonType, style: PKPaymentButtonStyle, disableCardArt: Bool) {
        self.init(paymentButtonType: type, paymentButtonStyle: style)
    }
    public convenience init() { self.init(paymentButtonType: .plain, paymentButtonStyle: .black) }
    public override convenience init(frame: CGRect) {
        self.init()
        self.frame = frame
    }
    public required init?(coder: NSCoder) {
        style = .black
        super.init(coder: coder)
        paint(PKPaymentButtonType.plain.title, isDark: true, isAutomatic: false, hasOutline: false)
        layer.cornerRadius = cornerRadius
    }

    open override var intrinsicContentSize: CGSize { CGSize(width: max(140, super.intrinsicContentSize.width + 32), height: 30) }
}

public enum PKAddPassButtonStyle: Int, Sendable { case black = 0, blackOutline }

@preconcurrency @MainActor
open class PKAddPassButton: UIButton {
    open var addPassButtonStyle: PKAddPassButtonStyle { didSet { restyle() } }

    public init(addPassButtonStyle style: PKAddPassButtonStyle) {
        addPassButtonStyle = style
        super.init(frame: CGRect(x: 0, y: 0, width: 160, height: 44))
        restyle()
    }
    public required init?(coder: NSCoder) {
        addPassButtonStyle = .black
        super.init(coder: coder)
        restyle()
    }
    private func restyle() {
        paint("Add to Wallet", isDark: true, isAutomatic: false, hasOutline: addPassButtonStyle == .blackOutline)
        layer.cornerRadius = 8
    }

    open override var intrinsicContentSize: CGSize { CGSize(width: max(160, super.intrinsicContentSize.width + 32), height: 44) }
}

extension UIButton {
    fileprivate func paint(_ title: String, isDark: Bool, isAutomatic: Bool, hasOutline: Bool) {
        let ground = isAutomatic ? UIColor.label : isDark ? .black : .white
        let text = isAutomatic ? UIColor.systemBackground : isDark ? .white : .black
        setTitle(title, for: .normal)
        setTitleColor(text, for: .normal)
        setTitleColor(text.withAlphaComponent(0.4), for: .highlighted)
        titleLabel?.font = .systemFont(ofSize: 17, weight: .medium)
        backgroundColor = ground
        layer.borderColor = (isDark ? UIColor.lightGray : UIColor.black).cgColor
        layer.borderWidth = hasOutline ? 1 : 0
    }
}

// MARK: - SwiftUI

public struct PayWithApplePayButtonLabel: Sendable {
    let type: PKPaymentButtonType
    public static let plain = PayWithApplePayButtonLabel(type: .plain)
    public static let buy = PayWithApplePayButtonLabel(type: .buy)
    public static let setUp = PayWithApplePayButtonLabel(type: .setUp)
    public static let inStore = PayWithApplePayButtonLabel(type: .inStore)
    public static let donate = PayWithApplePayButtonLabel(type: .donate)
    public static let checkout = PayWithApplePayButtonLabel(type: .checkout)
    public static let book = PayWithApplePayButtonLabel(type: .book)
    public static let subscribe = PayWithApplePayButtonLabel(type: .subscribe)
    public static let reload = PayWithApplePayButtonLabel(type: .reload)
    public static let addMoney = PayWithApplePayButtonLabel(type: .addMoney)
    public static let topUp = PayWithApplePayButtonLabel(type: .topUp)
    public static let order = PayWithApplePayButtonLabel(type: .order)
    public static let rent = PayWithApplePayButtonLabel(type: .rent)
    public static let support = PayWithApplePayButtonLabel(type: .support)
    public static let contribute = PayWithApplePayButtonLabel(type: .contribute)
    public static let tip = PayWithApplePayButtonLabel(type: .tip)
    public static let `continue` = PayWithApplePayButtonLabel(type: .continue)
}

public struct PayWithApplePayButtonStyle: Sendable {
    let style: PKPaymentButtonStyle
    public static let automatic = PayWithApplePayButtonStyle(style: .automatic)
    public static let black = PayWithApplePayButtonStyle(style: .black)
    public static let white = PayWithApplePayButtonStyle(style: .white)
    public static let whiteOutline = PayWithApplePayButtonStyle(style: .whiteOutline)
}
public struct AddPassToWalletButtonStyle: Sendable {
    let hasOutline: Bool
    public static let black = AddPassToWalletButtonStyle(hasOutline: false)
    public static let blackOutline = AddPassToWalletButtonStyle(hasOutline: true)
}

private struct PayStyleKey: EnvironmentKey { static let defaultValue = PayWithApplePayButtonStyle.automatic }
private struct AddStyleKey: EnvironmentKey { static let defaultValue = AddPassToWalletButtonStyle.black }
extension EnvironmentValues {
    fileprivate var payStyle: PayWithApplePayButtonStyle {
        get { self[PayStyleKey.self] }
        set { self[PayStyleKey.self] = newValue }
    }
    fileprivate var addStyle: AddPassToWalletButtonStyle {
        get { self[AddStyleKey.self] }
        set { self[AddStyleKey.self] = newValue }
    }
}

/// How both buttons look: a filled bar with a text, which takes the size it is given.
private struct Bar: View {
    let title: String
    let ground: Color
    let text: Color
    var outline: Color?
    var action: () -> Void

    var body: some View {
        Button {
            action()
        } label: {
            Text(title)
                .font(.system(size: 17, weight: .medium))
                .foregroundStyle(text)
                .padding(.horizontal, 16)
                .frame(minWidth: 100, maxWidth: .infinity, minHeight: 30, idealHeight: 44, maxHeight: .infinity)
                .background(ground, in: RoundedRectangle(cornerRadius: 6))
                .overlay { if let outline { RoundedRectangle(cornerRadius: 6).strokeBorder(outline) } }
                .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
    }
}

public enum PayWithApplePayButtonPaymentAuthorizationPhase {
    case willAuthorize
    case didAuthorize(payment: PKPayment, resultHandler: (PKPaymentAuthorizationResult) -> Void)
    case didFinish
}

@MainActor @preconcurrency
public struct PayWithApplePayButton<Fallback: View>: View {
    private let label: PayWithApplePayButtonLabel
    private nonisolated(unsafe) let action: () -> Void
    @Environment(\.payStyle) private var style

    /// This phone could pay, so the fallback isn't shown.
    public nonisolated init(_ label: PayWithApplePayButtonLabel = .plain, action: @escaping () -> Void, @ViewBuilder fallback: () -> Fallback) {
        self.label = label
        self.action = action
    }
    /// The sheet of a request closes without a payment.
    public nonisolated init(
        _ label: PayWithApplePayButtonLabel = .plain, request: PKPaymentRequest,
        onPaymentAuthorizationChange: @escaping (PayWithApplePayButtonPaymentAuthorizationPhase) -> Void, @ViewBuilder fallback: () -> Fallback
    ) {
        self.init(label, action: { onPaymentAuthorizationChange(.didFinish) }, fallback: fallback)
    }
    public nonisolated init(
        _ label: PayWithApplePayButtonLabel = .plain, request: PKPaymentRequest,
        onPaymentAuthorizationChange: @escaping (PayWithApplePayButtonPaymentAuthorizationPhase) -> Void,
        onMerchantSessionRequested: @escaping () async -> PKPaymentRequestMerchantSessionUpdate, @ViewBuilder fallback: () -> Fallback
    ) {
        self.init(label, action: { onPaymentAuthorizationChange(.didFinish) }, fallback: fallback)
    }

    public var body: some View {
        switch style.style {
        case .automatic: Bar(title: label.type.title, ground: .primary, text: Color(uiColor: .systemBackground), action: action)
        case .black: Bar(title: label.type.title, ground: .black, text: .white, action: action)
        case .white: Bar(title: label.type.title, ground: .white, text: .black, action: action)
        case .whiteOutline: Bar(title: label.type.title, ground: .white, text: .black, outline: .black, action: action)
        }
    }
}

extension PayWithApplePayButton where Fallback == EmptyView {
    public nonisolated init(_ label: PayWithApplePayButtonLabel = .plain, action: @escaping () -> Void) {
        self.init(label, action: action, fallback: { EmptyView() })
    }
    public nonisolated init(
        _ label: PayWithApplePayButtonLabel = .plain, request: PKPaymentRequest,
        onPaymentAuthorizationChange: @escaping (PayWithApplePayButtonPaymentAuthorizationPhase) -> Void
    ) {
        self.init(label, request: request, onPaymentAuthorizationChange: onPaymentAuthorizationChange, fallback: { EmptyView() })
    }
    public nonisolated init(
        _ label: PayWithApplePayButtonLabel = .plain, request: PKPaymentRequest,
        onPaymentAuthorizationChange: @escaping (PayWithApplePayButtonPaymentAuthorizationPhase) -> Void,
        onMerchantSessionRequested: @escaping () async -> PKPaymentRequestMerchantSessionUpdate
    ) {
        self.init(label, request: request, onPaymentAuthorizationChange: onPaymentAuthorizationChange, fallback: { EmptyView() })
    }
}

/// Shows the sheet to add passes, or does what the app gave it to do.
@MainActor @preconcurrency
public struct AddPassToWalletButton<Fallback: View>: View {
    private let passes: [PKPass]
    private nonisolated(unsafe) let onCompletion: (Bool) -> Void
    private nonisolated(unsafe) let action: (() -> Void)?
    @State private var isAdding = false
    @Environment(\.addStyle) private var style

    public nonisolated init(_ passes: [PKPass], onCompletion: @escaping (Bool) -> Void, @ViewBuilder fallback: () -> Fallback) {
        self.passes = passes
        self.onCompletion = onCompletion
        action = nil
    }
    fileprivate nonisolated init(doing action: @escaping () -> Void) {
        passes = []
        onCompletion = { _ in }
        self.action = action
    }

    public var body: some View {
        Bar(title: "Add to Wallet", ground: .black, text: .white, outline: style.hasOutline ? Color(white: 0.65) : nil) {
            if let action { action() } else if passes.isEmpty { onCompletion(false) } else { isAdding = true }
        }
        .sheet(isPresented: $isAdding) {
            AddPassesSheet(passes: passes) { isAdded in
                isAdding = false
                onCompletion(isAdded)
            }
        }
    }
}

extension AddPassToWalletButton where Fallback == EmptyView {
    public nonisolated init(action: @escaping () -> Void) { self.init(doing: action) }
    public nonisolated init(_ passes: [PKPass], onCompletion: @escaping (Bool) -> Void) {
        self.init(passes, onCompletion: onCompletion, fallback: { EmptyView() })
    }
}

private struct AddPassesSheet: UIViewControllerRepresentable {
    let passes: [PKPass]
    let onFinish: (Bool) -> Void
    func makeUIViewController(context: Context) -> UIViewController {
        guard let controller = PKAddPassesViewController(passes: passes) else { return UIViewController() }
        controller.onFinish = onFinish
        return controller
    }
    func updateUIViewController(_ controller: UIViewController, context: Context) {}
}

extension View {
    public nonisolated func payWithApplePayButtonStyle(_ style: PayWithApplePayButtonStyle) -> some View { environment(\.payStyle, style) }
    public nonisolated func addPassToWalletButtonStyle(_ style: AddPassToWalletButtonStyle) -> some View { environment(\.addStyle, style) }

    // Never called: the sheet closes before anything is chosen.
    public nonisolated func onApplePayCouponCodeChange(perform action: @escaping (String) async -> PKPaymentRequestCouponCodeUpdate) -> some View { self }
    public nonisolated func onApplePayPaymentMethodChange(perform action: @escaping (PKPaymentMethod) async -> PKPaymentRequestPaymentMethodUpdate) -> some View { self }
    public nonisolated func onApplePayShippingContactChange(perform action: @escaping (PKContact) async -> PKPaymentRequestShippingContactUpdate) -> some View { self }
    public nonisolated func onApplePayShippingMethodChange(perform action: @escaping (PKShippingMethod) async -> PKPaymentRequestShippingMethodUpdate) -> some View { self }
}

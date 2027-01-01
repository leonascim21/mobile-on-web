// The payment sheet. This is a phone that could pay, with no card added: the sheet closes as if the person
// cancelled it, and no payment is ever made.
import UIKit

@preconcurrency
public protocol PKPaymentAuthorizationControllerDelegate: AnyObject {
    @MainActor func paymentAuthorizationControllerDidFinish(_ controller: PKPaymentAuthorizationController)
    @MainActor func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didAuthorizePayment payment: PKPayment, handler completion: @escaping (PKPaymentAuthorizationResult) -> Void)
    @preconcurrency @MainActor func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didAuthorizePayment payment: PKPayment, completion: @escaping @Sendable (PKPaymentAuthorizationStatus) -> Void)
    @MainActor func paymentAuthorizationControllerWillAuthorizePayment(_ controller: PKPaymentAuthorizationController)
    @MainActor func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didRequestMerchantSessionUpdate handler: @escaping (PKPaymentRequestMerchantSessionUpdate) -> Void)
    @MainActor func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didChangeCouponCode couponCode: String, handler completion: @escaping (PKPaymentRequestCouponCodeUpdate) -> Void)
    @MainActor func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didSelectShippingMethod shippingMethod: PKShippingMethod, handler completion: @escaping (PKPaymentRequestShippingMethodUpdate) -> Void)
    @MainActor func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didSelectShippingContact contact: PKContact, handler completion: @escaping (PKPaymentRequestShippingContactUpdate) -> Void)
    @MainActor func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didSelectPaymentMethod paymentMethod: PKPaymentMethod, handler completion: @escaping (PKPaymentRequestPaymentMethodUpdate) -> Void)
    @MainActor func presentationWindow(for controller: PKPaymentAuthorizationController) -> UIWindow?
}

extension PKPaymentAuthorizationControllerDelegate {
    @MainActor public func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didAuthorizePayment payment: PKPayment, handler completion: @escaping (PKPaymentAuthorizationResult) -> Void) {
        completion(PKPaymentAuthorizationResult(status: .failure, errors: nil))
    }
    @preconcurrency @MainActor public func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didAuthorizePayment payment: PKPayment, completion: @escaping @Sendable (PKPaymentAuthorizationStatus) -> Void) { completion(.failure) }
    @MainActor public func paymentAuthorizationControllerWillAuthorizePayment(_ controller: PKPaymentAuthorizationController) {}
    @MainActor public func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didRequestMerchantSessionUpdate handler: @escaping (PKPaymentRequestMerchantSessionUpdate) -> Void) {}
    @MainActor public func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didChangeCouponCode couponCode: String, handler completion: @escaping (PKPaymentRequestCouponCodeUpdate) -> Void) {}
    @MainActor public func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didSelectShippingMethod shippingMethod: PKShippingMethod, handler completion: @escaping (PKPaymentRequestShippingMethodUpdate) -> Void) {}
    @MainActor public func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didSelectShippingContact contact: PKContact, handler completion: @escaping (PKPaymentRequestShippingContactUpdate) -> Void) {}
    @MainActor public func paymentAuthorizationController(_ controller: PKPaymentAuthorizationController, didSelectPaymentMethod paymentMethod: PKPaymentMethod, handler completion: @escaping (PKPaymentRequestPaymentMethodUpdate) -> Void) {}
    @MainActor public func presentationWindow(for controller: PKPaymentAuthorizationController) -> UIWindow? { nil }
}

open class PKPaymentAuthorizationController: NSObject {
    open weak var delegate: (any PKPaymentAuthorizationControllerDelegate)?

    open class func canMakePayments() -> Bool { true }
    open class func canMakePayments(usingNetworks supportedNetworks: [PKPaymentNetwork]) -> Bool { false }
    open class func canMakePayments(usingNetworks supportedNetworks: [PKPaymentNetwork], capabilities capabilties: PKMerchantCapability) -> Bool { false }
    open class func supportsDisbursements() -> Bool { false }
    open class func supportsDisbursements(using supportedNetworks: [PKPaymentNetwork]) -> Bool { false }
    open class func supportsDisbursements(using supportedNetworks: [PKPaymentNetwork], capabilities capabilties: PKMerchantCapability) -> Bool { false }

    public init(paymentRequest request: PKPaymentRequest) { super.init() }
    public convenience init(disbursementRequest request: PKDisbursementRequest) { self.init(paymentRequest: PKPaymentRequest()) }

    open func present(completion: ((Bool) -> Void)? = nil) {
        nonisolated(unsafe) let completion = completion
        nonisolated(unsafe) let controller = self
        Task { @MainActor in
            completion?(true)
            controller.finish()
        }
    }
    @discardableResult
    open func present() async -> Bool {
        nonisolated(unsafe) let controller = self
        Task { @MainActor in controller.finish() }
        return true
    }
    /// The controller stays until it has said that it is finished, as the sheet would keep it.
    @MainActor private func finish() {
        delegate?.paymentAuthorizationControllerDidFinish(self)
    }
    open func dismiss(completion: (() -> Void)? = nil) {
        nonisolated(unsafe) let completion = completion
        Task { @MainActor in completion?() }
    }
    open func dismiss() async {}
}

@preconcurrency
public protocol PKPaymentAuthorizationViewControllerDelegate: AnyObject {
    func paymentAuthorizationViewControllerDidFinish(_ controller: PKPaymentAuthorizationViewController)
    @preconcurrency func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didAuthorizePayment payment: PKPayment, handler completion: @escaping @Sendable (PKPaymentAuthorizationResult) -> Void)
    @preconcurrency func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didAuthorizePayment payment: PKPayment, completion: @escaping @Sendable (PKPaymentAuthorizationStatus) -> Void)
    func paymentAuthorizationViewControllerWillAuthorizePayment(_ controller: PKPaymentAuthorizationViewController)
    @preconcurrency func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didRequestMerchantSessionUpdate handler: @escaping @Sendable (PKPaymentRequestMerchantSessionUpdate) -> Void)
    @preconcurrency func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didChangeCouponCode couponCode: String, handler completion: @escaping @Sendable (PKPaymentRequestCouponCodeUpdate) -> Void)
    @preconcurrency func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didSelect shippingMethod: PKShippingMethod, handler completion: @escaping @Sendable (PKPaymentRequestShippingMethodUpdate) -> Void)
    @preconcurrency func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didSelectShippingContact contact: PKContact, handler completion: @escaping @Sendable (PKPaymentRequestShippingContactUpdate) -> Void)
    @preconcurrency func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didSelect paymentMethod: PKPaymentMethod, handler completion: @escaping @Sendable (PKPaymentRequestPaymentMethodUpdate) -> Void)
}

extension PKPaymentAuthorizationViewControllerDelegate {
    @preconcurrency public func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didAuthorizePayment payment: PKPayment, handler completion: @escaping @Sendable (PKPaymentAuthorizationResult) -> Void) {
        completion(PKPaymentAuthorizationResult(status: .failure, errors: nil))
    }
    @preconcurrency public func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didAuthorizePayment payment: PKPayment, completion: @escaping @Sendable (PKPaymentAuthorizationStatus) -> Void) { completion(.failure) }
    public func paymentAuthorizationViewControllerWillAuthorizePayment(_ controller: PKPaymentAuthorizationViewController) {}
    @preconcurrency public func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didRequestMerchantSessionUpdate handler: @escaping @Sendable (PKPaymentRequestMerchantSessionUpdate) -> Void) {}
    @preconcurrency public func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didChangeCouponCode couponCode: String, handler completion: @escaping @Sendable (PKPaymentRequestCouponCodeUpdate) -> Void) {}
    @preconcurrency public func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didSelect shippingMethod: PKShippingMethod, handler completion: @escaping @Sendable (PKPaymentRequestShippingMethodUpdate) -> Void) {}
    @preconcurrency public func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didSelectShippingContact contact: PKContact, handler completion: @escaping @Sendable (PKPaymentRequestShippingContactUpdate) -> Void) {}
    @preconcurrency public func paymentAuthorizationViewController(_ controller: PKPaymentAuthorizationViewController, didSelect paymentMethod: PKPaymentMethod, handler completion: @escaping @Sendable (PKPaymentRequestPaymentMethodUpdate) -> Void) {}
}

@preconcurrency @MainActor
open class PKPaymentAuthorizationViewController: _PassKitClosingViewController {
    open weak var delegate: (any PKPaymentAuthorizationViewControllerDelegate)?

    open nonisolated class func canMakePayments() -> Bool { true }
    open nonisolated class func canMakePayments(usingNetworks supportedNetworks: [PKPaymentNetwork]) -> Bool { false }
    open nonisolated class func canMakePayments(usingNetworks supportedNetworks: [PKPaymentNetwork], capabilities capabilties: PKMerchantCapability) -> Bool { false }
    open nonisolated class func supportsDisbursements() -> Bool { false }
    open nonisolated class func supportsDisbursements(using supportedNetworks: [PKPaymentNetwork]) -> Bool { false }
    open nonisolated class func supportsDisbursements(using supportedNetworks: [PKPaymentNetwork], capabilities: PKMerchantCapability) -> Bool { false }

    public init?(paymentRequest request: PKPaymentRequest) { super.init(nibName: nil, bundle: nil) }
    public init(disbursementRequest request: PKDisbursementRequest) { super.init(nibName: nil, bundle: nil) }
    public required init?(coder: NSCoder) { nil }

    override func close() { delegate?.paymentAuthorizationViewControllerDidFinish(self) }
}

/// A sheet that can't do its work: once shown, it says so and closes, if the app didn't close it.
@preconcurrency @MainActor
open class _PassKitClosingViewController: UIViewController {
    private var hasClosed = false
    func close() {}

    open override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        guard !hasClosed else { return }
        hasClosed = true
        closeOnceShown()
    }

    /// This appears as it starts to slide up. What an app does once `present` is through comes first, as on an iPhone.
    private func closeOnceShown() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.05) { [self] in
            guard viewIfLoaded?.window != nil, !isBeingDismissed else { return }
            guard !isBeingPresented else { closeOnceShown(); return }
            close()
            if viewIfLoaded?.window != nil, !isBeingDismissed { dismiss(animated: true) }
        }
    }
}

// What an app fills in to ask for a payment, and what it would be given.
import Contacts
import Foundation

public struct PKPaymentNetwork: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public init(_ rawValue: String) { self.rawValue = rawValue }
    public static let amex = PKPaymentNetwork("AmEx")
    public static let bancomat = PKPaymentNetwork("Bancomat")
    public static let bancontact = PKPaymentNetwork("Bancontact")
    public static let bankAxept = PKPaymentNetwork("BankAxept")
    public static let barcode = PKPaymentNetwork("Barcode")
    public static let carteBancaire = PKPaymentNetwork("CarteBancaire")
    public static let carteBancaires = PKPaymentNetwork("CarteBancaires")
    public static let cartesBancaires = PKPaymentNetwork("CartesBancaires")
    public static let chinaUnionPay = PKPaymentNetwork("ChinaUnionPay")
    public static let conecs = PKPaymentNetwork("Conecs")
    public static let dankort = PKPaymentNetwork("Dankort")
    public static let discover = PKPaymentNetwork("Discover")
    public static let eftpos = PKPaymentNetwork("Eftpos")
    public static let elCorteIngles = PKPaymentNetwork("ElCorteIngles")
    public static let elcard = PKPaymentNetwork("Elcard")
    public static let electron = PKPaymentNetwork("Electron")
    public static let elo = PKPaymentNetwork("Elo")
    public static let girocard = PKPaymentNetwork("Girocard")
    public static let himyan = PKPaymentNetwork("Himyan")
    public static let humo = PKPaymentNetwork("Humo")
    public static let idCredit = PKPaymentNetwork("iD")
    public static let interac = PKPaymentNetwork("Interac")
    public static let jaywan = PKPaymentNetwork("Jaywan")
    public static let JCB = PKPaymentNetwork("JCB")
    public static let maal = PKPaymentNetwork("Maal")
    public static let mada = PKPaymentNetwork("Mada")
    public static let maestro = PKPaymentNetwork("Maestro")
    public static let masterCard = PKPaymentNetwork("MasterCard")
    public static let meeza = PKPaymentNetwork("Meeza")
    public static let mir = PKPaymentNetwork("Mir")
    public static let myDebit = PKPaymentNetwork("myDebit")
    public static let nanaco = PKPaymentNetwork("Nanaco")
    public static let NAPAS = PKPaymentNetwork("NAPAS")
    public static let pagoBancomat = PKPaymentNetwork("PagoBancomat")
    public static let payPak = PKPaymentNetwork("PayPak")
    public static let postFinance = PKPaymentNetwork("PostFinance")
    public static let privateLabel = PKPaymentNetwork("PrivateLabel")
    public static let quicPay = PKPaymentNetwork("QUICPay")
    public static let ruPay = PKPaymentNetwork("RuPay")
    public static let suica = PKPaymentNetwork("Suica")
    public static let tmoney = PKPaymentNetwork("Tmoney")
    public static let uzCard = PKPaymentNetwork("UzCard")
    public static let verve = PKPaymentNetwork("Verve")
    public static let visa = PKPaymentNetwork("Visa")
    public static let vPay = PKPaymentNetwork("VPay")
    public static let waon = PKPaymentNetwork("Waon")
}

public struct PKMerchantCapability: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let threeDSecure = PKMerchantCapability(rawValue: 1)
    public static let emv = PKMerchantCapability(rawValue: 2)
    public static let credit = PKMerchantCapability(rawValue: 4)
    public static let debit = PKMerchantCapability(rawValue: 8)
    public static let instantFundsOut = PKMerchantCapability(rawValue: 128)
    public static var capability3DS: PKMerchantCapability { .threeDSecure }
    public static var capabilityEMV: PKMerchantCapability { .emv }
    public static var capabilityCredit: PKMerchantCapability { .credit }
    public static var capabilityDebit: PKMerchantCapability { .debit }
}

public struct PKContactField: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let postalAddress = PKContactField(rawValue: "post")
    public static let emailAddress = PKContactField(rawValue: "email")
    public static let phoneNumber = PKContactField(rawValue: "phone")
    public static let name = PKContactField(rawValue: "name")
    public static let phoneticName = PKContactField(rawValue: "phoneticName")
}

public struct PKAddressField: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let postalAddress = PKAddressField(rawValue: 1)
    public static let phone = PKAddressField(rawValue: 2)
    public static let email = PKAddressField(rawValue: 4)
    public static let name = PKAddressField(rawValue: 8)
    public static let all: PKAddressField = [.postalAddress, .phone, .email, .name]
}

public enum PKShippingType: UInt, Sendable { case shipping = 0, delivery, storePickup, servicePickup }
public enum PKShippingContactEditingMode: UInt, Sendable {
    case available = 1, storePickup
    public static var enabled: PKShippingContactEditingMode { .available }
}

// MARK: - Items

public enum PKPaymentSummaryItemType: UInt, Sendable { case final = 0, pending }

open class PKPaymentSummaryItem: NSObject {
    open var label = ""
    open var amount = NSDecimalNumber.zero
    open var type = PKPaymentSummaryItemType.final

    public override init() { super.init() }
    public convenience init(label: String, amount: NSDecimalNumber) { self.init(label: label, amount: amount, type: .final) }
    public convenience init(label: String, amount: NSDecimalNumber, type: PKPaymentSummaryItemType) {
        self.init()
        self.label = label
        self.amount = amount
        self.type = type
    }
}

/// Foundation's `NSCalendar.Unit`, which the browser's Foundation doesn't have yet.
public struct _PassKitCalendarUnit: OptionSet, Sendable {
    public let rawValue: UInt
    public init(rawValue: UInt) { self.rawValue = rawValue }
    public static let year = _PassKitCalendarUnit(rawValue: 4)
    public static let month = _PassKitCalendarUnit(rawValue: 8)
    public static let day = _PassKitCalendarUnit(rawValue: 16)
    public static let hour = _PassKitCalendarUnit(rawValue: 32)
    public static let minute = _PassKitCalendarUnit(rawValue: 64)
    public static let weekOfYear = _PassKitCalendarUnit(rawValue: 8192)
}

open class PKRecurringPaymentSummaryItem: PKPaymentSummaryItem {
    open var startDate: Date?
    open var intervalUnit = _PassKitCalendarUnit.month
    open var intervalCount = 1
    open var endDate: Date?
}
open class PKDeferredPaymentSummaryItem: PKPaymentSummaryItem { open var deferredDate = Date() }
open class PKAutomaticReloadPaymentSummaryItem: PKPaymentSummaryItem { open var thresholdAmount = NSDecimalNumber.zero }
open class PKDisbursementSummaryItem: PKPaymentSummaryItem {}
open class PKInstantFundsOutFeeSummaryItem: PKPaymentSummaryItem {}

open class PKDateComponentsRange: NSObject, _SelfCopying {
    public let startDateComponents: DateComponents
    public let endDateComponents: DateComponents
    public init?(start startDateComponents: DateComponents, end endDateComponents: DateComponents) {
        self.startDateComponents = startDateComponents
        self.endDateComponents = endDateComponents
        super.init()
    }
}

open class PKShippingMethod: PKPaymentSummaryItem {
    open var identifier: String?
    open var detail: String?
    open var dateComponentsRange: PKDateComponentsRange?
}

open class PKContact: NSObject {
    open var name: PersonNameComponents?
    open var postalAddress: CNPostalAddress?
    open var phoneNumber: CNPhoneNumber?
    open var emailAddress: String?
    open var supplementarySubLocality: String?
    public override init() { super.init() }
}

// MARK: - Agreements

open class PKRecurringPaymentRequest: NSObject {
    open var paymentDescription: String
    open var regularBilling: PKRecurringPaymentSummaryItem
    open var trialBilling: PKRecurringPaymentSummaryItem?
    open var billingAgreement: String?
    open var managementURL: URL
    open var tokenNotificationURL: URL?
    public init(paymentDescription: String, regularBilling: PKRecurringPaymentSummaryItem, managementURL: URL) {
        self.paymentDescription = paymentDescription
        self.regularBilling = regularBilling
        self.managementURL = managementURL
        super.init()
    }
}

open class PKDeferredPaymentRequest: NSObject {
    open var paymentDescription: String
    open var deferredBilling: PKDeferredPaymentSummaryItem
    open var billingAgreement: String?
    open var managementURL: URL
    open var tokenNotificationURL: URL?
    open var freeCancellationDate: Date?
    open var freeCancellationDateTimeZone: TimeZone?
    public init(paymentDescription: String, deferredBilling: PKDeferredPaymentSummaryItem, managementURL: URL) {
        self.paymentDescription = paymentDescription
        self.deferredBilling = deferredBilling
        self.managementURL = managementURL
        super.init()
    }
}

open class PKAutomaticReloadPaymentRequest: NSObject {
    open var paymentDescription: String
    open var automaticReloadBilling: PKAutomaticReloadPaymentSummaryItem
    open var billingAgreement: String?
    open var managementURL: URL
    open var tokenNotificationURL: URL?
    public init(paymentDescription: String, automaticReloadBilling: PKAutomaticReloadPaymentSummaryItem, managementURL: URL) {
        self.paymentDescription = paymentDescription
        self.automaticReloadBilling = automaticReloadBilling
        self.managementURL = managementURL
        super.init()
    }
}

open class PKPaymentTokenContext: NSObject {
    open var merchantIdentifier: String
    open var externalIdentifier: String
    open var merchantName: String
    open var merchantDomain: String?
    open var amount: NSDecimalNumber
    public init(merchantIdentifier: String, externalIdentifier: String, merchantName: String, merchantDomain: String?, amount: NSDecimalNumber) {
        self.merchantIdentifier = merchantIdentifier
        self.externalIdentifier = externalIdentifier
        self.merchantName = merchantName
        self.merchantDomain = merchantDomain
        self.amount = amount
        super.init()
    }
}

open class PKPaymentOrderDetails: NSObject {
    open var orderTypeIdentifier: String
    open var orderIdentifier: String
    open var webServiceURL: URL
    open var authenticationToken: String
    public init(orderTypeIdentifier: String, orderIdentifier: String, webServiceURL: URL, authenticationToken: String) {
        self.orderTypeIdentifier = orderTypeIdentifier
        self.orderIdentifier = orderIdentifier
        self.webServiceURL = webServiceURL
        self.authenticationToken = authenticationToken
        super.init()
    }
}

// MARK: - Requests

open class PKPaymentRequest: NSObject {
    public struct MerchantCategoryCode: RawRepresentable, Hashable, Sendable {
        public let rawValue: Int16
        public init(rawValue: Int16) { self.rawValue = rawValue }
        public init(_ rawValue: Int16) { self.rawValue = rawValue }
    }
    public enum ApplePayLaterAvailability: Hashable, Sendable {
        public enum Reason: Hashable, Sendable { case itemIneligible, recurringTransaction }
        case available, unavailable(Reason)
    }

    open var merchantIdentifier = ""
    open var countryCode = ""
    open var currencyCode = ""
    open var supportedNetworks: [PKPaymentNetwork] = []
    open var merchantCapabilities: PKMerchantCapability = []
    open var merchantCategoryCode: MerchantCategoryCode?
    open var paymentSummaryItems: [PKPaymentSummaryItem] = []
    open var supportedCountries: Set<String>?
    open var requiredBillingContactFields: Set<PKContactField> = []
    open var requiredShippingContactFields: Set<PKContactField> = []
    open var requiredBillingAddressFields: PKAddressField = []
    open var requiredShippingAddressFields: PKAddressField = []
    open var billingContact: PKContact?
    open var shippingContact: PKContact?
    open var shippingMethods: [PKShippingMethod]?
    open var shippingType = PKShippingType.shipping
    open var shippingContactEditingMode = PKShippingContactEditingMode.available
    open var supportsCouponCode = false
    open var couponCode: String?
    open var applicationData: Data?
    open var attributionIdentifier: String?
    open var isDelegatedRequest = false
    open var unsupportedPrimaryAccountIdentifiers: [String] = []
    open var multiTokenContexts: [PKPaymentTokenContext] = []
    open var recurringPaymentRequest: PKRecurringPaymentRequest?
    open var automaticReloadPaymentRequest: PKAutomaticReloadPaymentRequest?
    open var deferredPaymentRequest: PKDeferredPaymentRequest?
    open var applePayLaterAvailability = ApplePayLaterAvailability.available
    public override init() { super.init() }

    /// The cards that could be added to a phone.
    open class func availableNetworks() -> [PKPaymentNetwork] { [.amex, .discover, .JCB, .masterCard, .visa, .chinaUnionPay, .maestro, .electron, .vPay] }

    private static func error(_ code: PKPaymentError.Code, _ message: String?, _ field: PKContactField?, _ key: String? = nil) -> any Error {
        var info: [String: Any] = [:]
        info[NSLocalizedDescriptionKey] = message
        info[PKPaymentErrorKey.contactFieldUserInfoKey.rawValue] = field?.rawValue
        info[PKPaymentErrorKey.postalAddressUserInfoKey.rawValue] = key
        return PKPaymentError(code, userInfo: info)
    }
    open class func paymentContactInvalidError(withContactField field: PKContactField, localizedDescription: String?) -> any Error {
        error(.shippingContactInvalidError, localizedDescription, field)
    }
    open class func paymentShippingAddressInvalidError(withKey postalAddressKey: String, localizedDescription: String?) -> any Error {
        error(.shippingContactInvalidError, localizedDescription, .postalAddress, postalAddressKey)
    }
    open class func paymentBillingAddressInvalidError(withKey postalAddressKey: String, localizedDescription: String?) -> any Error {
        error(.billingContactInvalidError, localizedDescription, .postalAddress, postalAddressKey)
    }
    open class func paymentShippingAddressUnserviceableError(withLocalizedDescription localizedDescription: String?) -> any Error {
        error(.shippingAddressUnserviceableError, localizedDescription, .postalAddress)
    }
    open class func paymentCouponCodeInvalidError(localizedDescription: String?) -> any Error { error(.couponCodeInvalidError, localizedDescription, nil) }
    open class func paymentCouponCodeExpiredError(localizedDescription: String?) -> any Error { error(.couponCodeExpiredError, localizedDescription, nil) }
}

public struct PKPaymentErrorKey: RawRepresentable, Hashable, Sendable {
    public let rawValue: String
    public init(rawValue: String) { self.rawValue = rawValue }
    public static let contactFieldUserInfoKey = PKPaymentErrorKey(rawValue: "PKPaymentErrorContactField")
    public static let postalAddressUserInfoKey = PKPaymentErrorKey(rawValue: "PKPaymentErrorPostalAddress")
}

open class PKDisbursementRequest: NSObject {
    open var merchantIdentifier = ""
    open var currency = Locale.Currency("USD")
    open var region = Locale.Region("US")
    open var supportedNetworks: [PKPaymentNetwork] = []
    open var merchantCapabilities: PKMerchantCapability = []
    open var summaryItems: [PKPaymentSummaryItem] = []
    open var requiredRecipientContactFields: [PKContactField] = []
    open var recipientContact: PKContact?
    open var supportedRegions: [Locale.Region]?
    open var applicationData: Data?
    open var isDelegatedRequest = false
    open var unsupportedPrimaryAccountIdentifiers: [String] = []
    public override init() { super.init() }
    public convenience init(
        merchantIdentifier: String, currency: Locale.Currency, region: Locale.Region, supportedNetworks: [PKPaymentNetwork],
        merchantCapabilities: PKMerchantCapability, summaryItems: [PKPaymentSummaryItem]
    ) {
        self.init()
        self.merchantIdentifier = merchantIdentifier
        self.currency = currency
        self.region = region
        self.supportedNetworks = supportedNetworks
        self.merchantCapabilities = merchantCapabilities
        self.summaryItems = summaryItems
    }
    open class func disbursementContactInvalidError(withContactField field: PKContactField, localizedDescription: String?) -> any Error {
        var info: [String: Any] = ["PKDisbursementErrorContactField": field.rawValue]
        info[NSLocalizedDescriptionKey] = localizedDescription
        return PKDisbursementError(.recipientContactInvalidError, userInfo: info)
    }
    open class func disbursementCardUnsupportedError() -> any Error { PKDisbursementError(.unsupportedCardError) }
}

// MARK: - A payment

public enum PKPaymentMethodType: UInt, Sendable { case unknown = 0, debit, credit, prepaid, store, eMoney }

/// The card of a payment. A page never makes a payment, so an app only gets these from its own tests.
open class PKPaymentMethod: NSObject {
    open var displayName: String? { nil }
    open var network: PKPaymentNetwork? { nil }
    open var type: PKPaymentMethodType { .unknown }
    open var secureElementPass: PKSecureElementPass? { nil }
    open var paymentPass: PKPaymentPass? { nil }
    open var billingAddress: CNContact? { nil }
    public override init() { super.init() }
}
open class PKPaymentToken: NSObject {
    private let method = PKPaymentMethod()
    open var paymentMethod: PKPaymentMethod { method }
    open var transactionIdentifier: String { "" }
    open var paymentData: Data { Data() }
    open var paymentInstrumentName: String { "" }
    open var paymentNetwork: String { "" }
    public override init() { super.init() }
}
open class PKPayment: NSObject {
    private let ownToken = PKPaymentToken()
    open var token: PKPaymentToken { ownToken }
    open var billingContact: PKContact? { nil }
    open var shippingContact: PKContact? { nil }
    open var shippingMethod: PKShippingMethod? { nil }
    public override init() { super.init() }
}

// MARK: - The app's answers

public enum PKPaymentAuthorizationStatus: Int, Sendable {
    case success = 0, failure, invalidBillingPostalAddress, invalidShippingPostalAddress, invalidShippingContact
    case pinRequired, pinIncorrect, pinLockout
}

open class PKPaymentAuthorizationResult: NSObject {
    open var status: PKPaymentAuthorizationStatus
    open var errors: [any Error]!
    open var orderDetails: PKPaymentOrderDetails?
    public init(status: PKPaymentAuthorizationStatus, errors: [any Error]?) {
        self.status = status
        self.errors = errors
        super.init()
    }
}

open class PKPaymentRequestUpdate: NSObject {
    open var status = PKPaymentAuthorizationStatus.success
    open var paymentSummaryItems: [PKPaymentSummaryItem]
    open var shippingMethods: [PKShippingMethod] = []
    open var multiTokenContexts: [PKPaymentTokenContext]? = []
    open var recurringPaymentRequest: PKRecurringPaymentRequest?
    open var automaticReloadPaymentRequest: PKAutomaticReloadPaymentRequest?
    open var deferredPaymentRequest: PKDeferredPaymentRequest?
    public init(paymentSummaryItems: [PKPaymentSummaryItem]) {
        self.paymentSummaryItems = paymentSummaryItems
        super.init()
    }
}
open class PKPaymentRequestShippingContactUpdate: PKPaymentRequestUpdate {
    open var errors: [any Error]!
    public init(errors: [any Error]?, paymentSummaryItems: [PKPaymentSummaryItem], shippingMethods: [PKShippingMethod]) {
        self.errors = errors
        super.init(paymentSummaryItems: paymentSummaryItems)
        self.shippingMethods = shippingMethods
    }
    public override init(paymentSummaryItems: [PKPaymentSummaryItem]) { super.init(paymentSummaryItems: paymentSummaryItems) }
}
open class PKPaymentRequestShippingMethodUpdate: PKPaymentRequestUpdate {}
open class PKPaymentRequestPaymentMethodUpdate: PKPaymentRequestUpdate {
    open var errors: [any Error]!
    public init(errors: [any Error]?, paymentSummaryItems: [PKPaymentSummaryItem]) {
        self.errors = errors
        super.init(paymentSummaryItems: paymentSummaryItems)
    }
    public override init(paymentSummaryItems: [PKPaymentSummaryItem]) { super.init(paymentSummaryItems: paymentSummaryItems) }
}
open class PKPaymentRequestCouponCodeUpdate: PKPaymentRequestUpdate {
    open var errors: [any Error]!
    public init(errors: [any Error]?, paymentSummaryItems: [PKPaymentSummaryItem], shippingMethods: [PKShippingMethod]) {
        self.errors = errors
        super.init(paymentSummaryItems: paymentSummaryItems)
        self.shippingMethods = shippingMethods
    }
    public override init(paymentSummaryItems: [PKPaymentSummaryItem]) { super.init(paymentSummaryItems: paymentSummaryItems) }
}

open class PKPaymentMerchantSession: NSObject {
    public init(dictionary: [AnyHashable: Any]) { super.init() }
}
open class PKPaymentRequestMerchantSessionUpdate: NSObject {
    open var status: PKPaymentAuthorizationStatus
    open var session: PKPaymentMerchantSession?
    public init(status: PKPaymentAuthorizationStatus, merchantSession session: PKPaymentMerchantSession?) {
        self.status = status
        self.session = session
        super.init()
    }
}

// The names of AddressBook's properties, labels and keys.
import Foundation

public typealias ABPropertyID = Int32
public typealias ABPropertyType = UInt32
public typealias ABRecordID = Int32
public typealias ABRecordType = UInt32
public typealias ABMultiValueIdentifier = Int32
public typealias ABSourceType = Int32
public typealias ABPersonSortOrdering = UInt32
public typealias ABPersonCompositeNameFormat = UInt32
public struct ABPersonImageFormat: RawRepresentable, Hashable, Sendable {
    public var rawValue: UInt32
    public init(rawValue: UInt32) { self.rawValue = rawValue }
    public init(_ rawValue: UInt32) { self.rawValue = rawValue }
}

public let kABPersonType = 0, kABGroupType = 1, kABSourceType = 2
public let kABRecordInvalidID: Int32 = -1, kABPropertyInvalidID: Int32 = -1, kABMultiValueInvalidIdentifier: Int32 = -1
public let kABMultiValueMask: Int32 = 256
public let kABInvalidPropertyType = 0, kABStringPropertyType = 1, kABIntegerPropertyType = 2, kABRealPropertyType = 3
public let kABDateTimePropertyType = 4, kABDictionaryPropertyType = 5
public let kABMultiStringPropertyType = 257, kABMultiIntegerPropertyType = 258, kABMultiRealPropertyType = 259
public let kABMultiDateTimePropertyType = 260, kABMultiDictionaryPropertyType = 261
public let kABPersonSortByFirstName = 0, kABPersonSortByLastName = 1
public let kABPersonCompositeNameFormatFirstNameFirst = 0, kABPersonCompositeNameFormatLastNameFirst = 1
public let kABPersonImageFormatThumbnail = ABPersonImageFormat(0), kABPersonImageFormatOriginalSize = ABPersonImageFormat(2)
public let kABOperationNotPermittedByStoreError = 0, kABOperationNotPermittedByUserError = 1
public let kABSourceTypeLocal = 0, kABSourceTypeExchange = 1, kABSourceTypeMobileMe = 2, kABSourceTypeCardDAV = 4
public let kABGroupNameProperty: ABPropertyID = 0
public let kABSourceNameProperty: ABPropertyID = 0
public let kABSourceTypeProperty: ABPropertyID = 1
public let kABPersonFirstNameProperty: ABPropertyID = 0
public let kABPersonLastNameProperty: ABPropertyID = 1
public let kABPersonMiddleNameProperty: ABPropertyID = 6
public let kABPersonPrefixProperty: ABPropertyID = 20
public let kABPersonSuffixProperty: ABPropertyID = 21
public let kABPersonNicknameProperty: ABPropertyID = 19
public let kABPersonFirstNamePhoneticProperty: ABPropertyID = 7
public let kABPersonLastNamePhoneticProperty: ABPropertyID = 8
public let kABPersonMiddleNamePhoneticProperty: ABPropertyID = 9
public let kABPersonOrganizationProperty: ABPropertyID = 10
public let kABPersonJobTitleProperty: ABPropertyID = 18
public let kABPersonDepartmentProperty: ABPropertyID = 11
public let kABPersonEmailProperty: ABPropertyID = 4
public let kABPersonBirthdayProperty: ABPropertyID = 17
public let kABPersonNoteProperty: ABPropertyID = 14
public let kABPersonCreationDateProperty: ABPropertyID = 15
public let kABPersonModificationDateProperty: ABPropertyID = 16
public let kABPersonAddressProperty: ABPropertyID = 5
public let kABPersonDateProperty: ABPropertyID = 12
public let kABPersonKindProperty: ABPropertyID = 24
public let kABPersonPhoneProperty: ABPropertyID = 3
public let kABPersonInstantMessageProperty: ABPropertyID = 13
public let kABPersonURLProperty: ABPropertyID = 22
public let kABPersonRelatedNamesProperty: ABPropertyID = 23
public let kABPersonSocialProfileProperty: ABPropertyID = 46
public let kABPersonAlternateBirthdayProperty: ABPropertyID = 48
public let kABPersonKindPerson: CFNumber! = 0
public let kABPersonKindOrganization: CFNumber! = 1

public let ABAddressBookErrorDomain: CFString! = "ABAddressBookErrorDomain"
public let kABPersonPhoneMobileLabel: CFString! = "_$!<Mobile>!$_"
public let kABPersonPhoneIPhoneLabel: CFString! = "iPhone"
public let kABPersonPhoneMainLabel: CFString! = "_$!<Main>!$_"
public let kABPersonPhoneHomeFAXLabel: CFString! = "_$!<HomeFAX>!$_"
public let kABPersonPhoneWorkFAXLabel: CFString! = "_$!<WorkFAX>!$_"
public let kABPersonPhoneOtherFAXLabel: CFString! = "_$!<OtherFAX>!$_"
public let kABPersonPhonePagerLabel: CFString! = "_$!<Pager>!$_"
public let kABWorkLabel: CFString! = "_$!<Work>!$_"
public let kABHomeLabel: CFString! = "_$!<Home>!$_"
public let kABOtherLabel: CFString! = "_$!<Other>!$_"
public let kABPersonAnniversaryLabel: CFString! = "_$!<Anniversary>!$_"
public let kABPersonHomePageLabel: CFString! = "_$!<HomePage>!$_"
public let kABPersonFatherLabel: CFString! = "_$!<Father>!$_"
public let kABPersonMotherLabel: CFString! = "_$!<Mother>!$_"
public let kABPersonParentLabel: CFString! = "_$!<Parent>!$_"
public let kABPersonBrotherLabel: CFString! = "_$!<Brother>!$_"
public let kABPersonSisterLabel: CFString! = "_$!<Sister>!$_"
public let kABPersonChildLabel: CFString! = "_$!<Child>!$_"
public let kABPersonFriendLabel: CFString! = "_$!<Friend>!$_"
public let kABPersonSpouseLabel: CFString! = "_$!<Spouse>!$_"
public let kABPersonPartnerLabel: CFString! = "_$!<Partner>!$_"
public let kABPersonAssistantLabel: CFString! = "_$!<Assistant>!$_"
public let kABPersonManagerLabel: CFString! = "_$!<Manager>!$_"
public let kABPersonAddressStreetKey: CFString! = "Street"
public let kABPersonAddressCityKey: CFString! = "City"
public let kABPersonAddressStateKey: CFString! = "State"
public let kABPersonAddressZIPKey: CFString! = "ZIP"
public let kABPersonAddressCountryKey: CFString! = "Country"
public let kABPersonAddressCountryCodeKey: CFString! = "CountryCode"
public let kABPersonInstantMessageServiceKey: CFString! = "service"
public let kABPersonInstantMessageUsernameKey: CFString! = "username"
public let kABPersonSocialProfileURLKey: CFString! = "url"
public let kABPersonSocialProfileServiceKey: CFString! = "service"
public let kABPersonSocialProfileUsernameKey: CFString! = "username"
public let kABPersonSocialProfileUserIdentifierKey: CFString! = "identifier"
public let kABPersonAlternateBirthdayCalendarIdentifierKey: CFString! = "calendarIdentifier"
public let kABPersonAlternateBirthdayEraKey: CFString! = "era"
public let kABPersonAlternateBirthdayYearKey: CFString! = "year"
public let kABPersonAlternateBirthdayMonthKey: CFString! = "month"
public let kABPersonAlternateBirthdayIsLeapMonthKey: CFString! = "isLeapMonth"
public let kABPersonAlternateBirthdayDayKey: CFString! = "day"
public let kABPersonInstantMessageServiceYahoo: CFString! = "Yahoo"
public let kABPersonInstantMessageServiceJabber: CFString! = "Jabber"
public let kABPersonInstantMessageServiceMSN: CFString! = "MSN"
public let kABPersonInstantMessageServiceICQ: CFString! = "ICQ"
public let kABPersonInstantMessageServiceAIM: CFString! = "AIM"
public let kABPersonInstantMessageServiceQQ: CFString! = "QQ"
public let kABPersonInstantMessageServiceGoogleTalk: CFString! = "GoogleTalk"
public let kABPersonInstantMessageServiceSkype: CFString! = "Skype"
public let kABPersonInstantMessageServiceFacebook: CFString! = "Facebook"
public let kABPersonInstantMessageServiceGaduGadu: CFString! = "GaduGadu"
public let kABPersonSocialProfileServiceTwitter: CFString! = "twitter"
public let kABPersonSocialProfileServiceSinaWeibo: CFString! = "sinaweibo"
public let kABPersonSocialProfileServiceGameCenter: CFString! = "gamecenter"
public let kABPersonSocialProfileServiceFacebook: CFString! = "facebook"
public let kABPersonSocialProfileServiceMyspace: CFString! = "myspace"
public let kABPersonSocialProfileServiceLinkedIn: CFString! = "linkedin"
public let kABPersonSocialProfileServiceFlickr: CFString! = "flickr"

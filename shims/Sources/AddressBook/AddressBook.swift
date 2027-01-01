// A browser stand-in for Apple's AddressBook, which Contacts replaced. Access to the contacts is denied, so there is
// no address book to read. Records an app makes for itself can be filled in and read.
@_exported import Foundation

public typealias ABAddressBook = CFTypeRef
public typealias ABRecord = CFTypeRef
public typealias ABMultiValue = CFTypeRef
public typealias ABMutableMultiValue = CFTypeRef

/// `Unmanaged` for the browser's Core Foundation, whose strings, arrays and data are values.
public struct _AddressBookUnmanaged<Value> {
    let value: Value
    public func takeRetainedValue() -> Value { value }
    public func takeUnretainedValue() -> Value { value }
    public func retain() -> _AddressBookUnmanaged { self }
    public func autorelease() -> _AddressBookUnmanaged { self }
    public func release() {}
}
public typealias _AddressBookError = UnsafeMutablePointer<Unmanaged<CFError>?>?

private final class Book { var records: [Record] = [] }
private final class Record {
    let type: Int
    var values: [ABPropertyID: Any] = [:]
    var image: Data?
    var members: [Record] = []
    init(type: Int) { self.type = type }

    func text(_ property: ABPropertyID) -> String? { values[property] as? String }
    var name: String? {
        guard type == kABPersonType else { return text(kABGroupNameProperty) }
        let names = [kABPersonFirstNameProperty, kABPersonLastNameProperty].compactMap(text)
        return names.isEmpty ? text(kABPersonOrganizationProperty) : names.joined(separator: " ")
    }
}
private final class Values {
    var items: [(value: Any, label: String?, id: ABMultiValueIdentifier)] = []
    let type: ABPropertyType
    init(type: ABPropertyType) { self.type = type }
    func contains(_ index: Int) -> Bool { items.indices.contains(index) }
}

private func refused() -> CFError {
    NSError(domain: "ABAddressBookErrorDomain", code: kABOperationNotPermittedByUserError, userInfo: [NSLocalizedDescriptionKey: "Access to the contacts isn’t allowed."])
}

// MARK: - The address book

public enum ABAuthorizationStatus: CFIndex, Sendable { case notDetermined = 0, restricted, denied, authorized }
public typealias ABAddressBookRequestAccessCompletionHandler = (Bool, CFError?) -> Void
public typealias ABExternalChangeCallback = (ABAddressBook?, CFDictionary?, UnsafeMutableRawPointer?) -> Void

public func ABAddressBookGetAuthorizationStatus() -> ABAuthorizationStatus { .denied }
public func ABAddressBookRequestAccessWithCompletion(_ addressBook: ABAddressBook!, _ completion: ABAddressBookRequestAccessCompletionHandler!) {
    nonisolated(unsafe) let completion = completion
    DispatchQueue.main.async { completion?(false, refused()) }
}
/// Nil, with an error: access is denied.
public func ABAddressBookCreateWithOptions(_ options: CFDictionary!, _ error: _AddressBookError) -> Unmanaged<ABAddressBook>! {
    error?.pointee = Unmanaged.passRetained(refused())
    return nil
}
public func ABAddressBookCreate() -> Unmanaged<ABAddressBook>! { Unmanaged.passRetained(Book()) }
public func ABAddressBookSave(_ addressBook: ABAddressBook!, _ error: _AddressBookError) -> Bool {
    error?.pointee = Unmanaged.passRetained(refused())
    return false
}
public func ABAddressBookHasUnsavedChanges(_ addressBook: ABAddressBook!) -> Bool { !((addressBook as? Book)?.records.isEmpty ?? true) }
public func ABAddressBookRevert(_ addressBook: ABAddressBook!) { (addressBook as? Book)?.records = [] }
public func ABAddressBookAddRecord(_ addressBook: ABAddressBook!, _ record: ABRecord!, _ error: _AddressBookError) -> Bool {
    guard let book = addressBook as? Book, let record = record as? Record else { return false }
    book.records.append(record)
    return true
}
public func ABAddressBookRemoveRecord(_ addressBook: ABAddressBook!, _ record: ABRecord!, _ error: _AddressBookError) -> Bool {
    guard let book = addressBook as? Book, let record = record as? Record else { return false }
    book.records.removeAll { $0 === record }
    return true
}
public func ABAddressBookRegisterExternalChangeCallback(_ addressBook: ABAddressBook!, _ callback: ABExternalChangeCallback!, _ context: UnsafeMutableRawPointer!) {}
public func ABAddressBookUnregisterExternalChangeCallback(_ addressBook: ABAddressBook!, _ callback: ABExternalChangeCallback!, _ context: UnsafeMutableRawPointer!) {}
public func ABAddressBookCopyLocalizedLabel(_ label: CFString!) -> _AddressBookUnmanaged<CFString>! {
    guard let label else { return nil }
    guard label.hasPrefix("_$!<"), label.hasSuffix(">!$_") else { return .init(value: label) }
    return .init(value: label.dropFirst(4).dropLast(4).lowercased())
}

// Nothing of a phone's contacts is in these lists.
public func ABAddressBookGetPersonCount(_ addressBook: ABAddressBook!) -> CFIndex { 0 }
public func ABAddressBookGetGroupCount(_ addressBook: ABAddressBook!) -> CFIndex { 0 }
public func ABAddressBookGetPersonWithRecordID(_ addressBook: ABAddressBook!, _ recordID: ABRecordID) -> Unmanaged<ABRecord>! { nil }
public func ABAddressBookGetGroupWithRecordID(_ addressBook: ABAddressBook!, _ recordID: ABRecordID) -> Unmanaged<ABRecord>! { nil }
public func ABAddressBookGetSourceWithRecordID(_ addressBook: ABAddressBook!, _ sourceID: ABRecordID) -> Unmanaged<ABRecord>! { nil }
public func ABAddressBookCopyDefaultSource(_ addressBook: ABAddressBook!) -> Unmanaged<ABRecord>! { Unmanaged.passRetained(Record(type: kABSourceType)) }
public func ABAddressBookCopyArrayOfAllPeople(_ addressBook: ABAddressBook!) -> _AddressBookUnmanaged<CFArray>! { .init(value: []) }
public func ABAddressBookCopyArrayOfAllPeopleInSource(_ addressBook: ABAddressBook!, _ source: ABRecord!) -> _AddressBookUnmanaged<CFArray>! { .init(value: []) }
public func ABAddressBookCopyArrayOfAllPeopleInSourceWithSortOrdering(_ addressBook: ABAddressBook!, _ source: ABRecord!, _ sortOrdering: ABPersonSortOrdering) -> _AddressBookUnmanaged<CFArray>! { .init(value: []) }
public func ABAddressBookCopyPeopleWithName(_ addressBook: ABAddressBook!, _ name: CFString!) -> _AddressBookUnmanaged<CFArray>! { .init(value: []) }
public func ABAddressBookCopyArrayOfAllGroups(_ addressBook: ABAddressBook!) -> _AddressBookUnmanaged<CFArray>! { .init(value: []) }
public func ABAddressBookCopyArrayOfAllGroupsInSource(_ addressBook: ABAddressBook!, _ source: ABRecord!) -> _AddressBookUnmanaged<CFArray>! { .init(value: []) }
public func ABAddressBookCopyArrayOfAllSources(_ addressBook: ABAddressBook!) -> _AddressBookUnmanaged<CFArray>! { .init(value: []) }

// MARK: - Records

public func ABRecordGetRecordID(_ record: ABRecord!) -> ABRecordID { kABRecordInvalidID }
public func ABRecordGetRecordType(_ record: ABRecord!) -> ABRecordType { ABRecordType((record as? Record)?.type ?? kABPersonType) }
public func ABRecordCopyValue(_ record: ABRecord!, _ property: ABPropertyID) -> _AddressBookUnmanaged<Any>! {
    (record as? Record)?.values[property].map { .init(value: $0) }
}
@discardableResult
public func ABRecordSetValue(_ record: ABRecord!, _ property: ABPropertyID, _ value: Any!, _ error: _AddressBookError) -> Bool {
    guard let record = record as? Record else { return false }
    record.values[property] = value
    return true
}
@discardableResult
public func ABRecordRemoveValue(_ record: ABRecord!, _ property: ABPropertyID, _ error: _AddressBookError) -> Bool { ABRecordSetValue(record, property, nil, error) }
public func ABRecordCopyCompositeName(_ record: ABRecord!) -> _AddressBookUnmanaged<CFString>! { (record as? Record)?.name.map { .init(value: $0) } }

public func ABPersonCreate() -> Unmanaged<ABRecord>! { Unmanaged.passRetained(Record(type: kABPersonType)) }
public func ABPersonCreateInSource(_ source: ABRecord!) -> Unmanaged<ABRecord>! { ABPersonCreate() }
public func ABPersonCopySource(_ person: ABRecord!) -> Unmanaged<ABRecord>! { nil }
public func ABPersonCopyArrayOfAllLinkedPeople(_ person: ABRecord!) -> _AddressBookUnmanaged<CFArray>! { .init(value: [person as Any]) }
public func ABPersonHasImageData(_ person: ABRecord!) -> Bool { (person as? Record)?.image != nil }
public func ABPersonCopyImageData(_ person: ABRecord!) -> _AddressBookUnmanaged<CFData>! { (person as? Record)?.image.map { .init(value: $0) } }
public func ABPersonCopyImageDataWithFormat(_ person: ABRecord!, _ format: ABPersonImageFormat) -> _AddressBookUnmanaged<CFData>! { ABPersonCopyImageData(person) }
@discardableResult
public func ABPersonSetImageData(_ person: ABRecord!, _ imageData: CFData!, _ error: _AddressBookError) -> Bool {
    guard let person = person as? Record else { return false }
    person.image = imageData
    return true
}
@discardableResult
public func ABPersonRemoveImageData(_ person: ABRecord!, _ error: _AddressBookError) -> Bool { ABPersonSetImageData(person, nil, error) }
public func ABPersonGetSortOrdering() -> ABPersonSortOrdering { ABPersonSortOrdering(kABPersonSortByFirstName) }
public func ABPersonGetCompositeNameFormat() -> ABPersonCompositeNameFormat { ABPersonCompositeNameFormat(kABPersonCompositeNameFormatFirstNameFirst) }
public func ABPersonGetCompositeNameFormatForRecord(_ record: ABRecord!) -> ABPersonCompositeNameFormat { ABPersonGetCompositeNameFormat() }
public func ABPersonCopyCompositeNameDelimiterForRecord(_ record: ABRecord!) -> _AddressBookUnmanaged<CFString>! { .init(value: " ") }
public func ABPersonComparePeopleByName(_ person1: ABRecord!, _ person2: ABRecord!, _ ordering: ABPersonSortOrdering) -> ComparisonResult {
    ((person1 as? Record)?.name ?? "").localizedCaseInsensitiveCompare((person2 as? Record)?.name ?? "")
}
public func ABPersonGetTypeOfProperty(_ property: ABPropertyID) -> ABPropertyType {
    let type = switch property {
    case kABPersonPhoneProperty, kABPersonEmailProperty, kABPersonURLProperty, kABPersonRelatedNamesProperty: kABMultiStringPropertyType
    case kABPersonAddressProperty, kABPersonInstantMessageProperty, kABPersonSocialProfileProperty: kABMultiDictionaryPropertyType
    case kABPersonDateProperty: kABMultiDateTimePropertyType
    case kABPersonBirthdayProperty, kABPersonCreationDateProperty, kABPersonModificationDateProperty: kABDateTimePropertyType
    case kABPersonKindProperty: kABIntegerPropertyType
    case kABPersonAlternateBirthdayProperty: kABDictionaryPropertyType
    default: kABStringPropertyType
    }
    return ABPropertyType(type)
}

public func ABGroupCreate() -> Unmanaged<ABRecord>! { Unmanaged.passRetained(Record(type: kABGroupType)) }
public func ABGroupCreateInSource(_ source: ABRecord!) -> Unmanaged<ABRecord>! { ABGroupCreate() }
public func ABGroupCopySource(_ group: ABRecord!) -> Unmanaged<ABRecord>! { nil }
public func ABGroupCopyArrayOfAllMembers(_ group: ABRecord!) -> _AddressBookUnmanaged<CFArray>! { (group as? Record).map { .init(value: $0.members) } }
public func ABGroupAddMember(_ group: ABRecord!, _ person: ABRecord!, _ error: _AddressBookError) -> Bool {
    guard let group = group as? Record, let person = person as? Record else { return false }
    group.members.append(person)
    return true
}
public func ABGroupRemoveMember(_ group: ABRecord!, _ member: ABRecord!, _ error: _AddressBookError) -> Bool {
    guard let group = group as? Record, let index = group.members.firstIndex(where: { $0 === member }) else { return false }
    group.members.remove(at: index)
    return true
}

// MARK: - Several values with labels

public func ABMultiValueCreateMutable(_ type: ABPropertyType) -> Unmanaged<ABMutableMultiValue>! { Unmanaged.passRetained(Values(type: type)) }
public func ABMultiValueCreateMutableCopy(_ multiValue: ABMultiValue!) -> Unmanaged<ABMutableMultiValue>! {
    guard let values = multiValue as? Values else { return nil }
    let copy = Values(type: values.type)
    copy.items = values.items
    return Unmanaged.passRetained(copy)
}
public func ABMultiValueGetPropertyType(_ multiValue: ABMultiValue!) -> ABPropertyType { (multiValue as? Values)?.type ?? 0 }
public func ABMultiValueGetCount(_ multiValue: ABMultiValue!) -> CFIndex { (multiValue as? Values)?.items.count ?? 0 }
public func ABMultiValueCopyArrayOfAllValues(_ multiValue: ABMultiValue!) -> _AddressBookUnmanaged<CFArray>! {
    guard let values = multiValue as? Values, !values.items.isEmpty else { return nil }
    return .init(value: values.items.map(\.value))
}
public func ABMultiValueCopyValueAtIndex(_ multiValue: ABMultiValue!, _ index: CFIndex) -> _AddressBookUnmanaged<Any>! {
    guard let values = multiValue as? Values, values.contains(index) else { return nil }
    return .init(value: values.items[index].value)
}
public func ABMultiValueCopyLabelAtIndex(_ multiValue: ABMultiValue!, _ index: CFIndex) -> _AddressBookUnmanaged<CFString>! {
    guard let values = multiValue as? Values, values.contains(index) else { return nil }
    return values.items[index].label.map { .init(value: $0) }
}
public func ABMultiValueGetIdentifierAtIndex(_ multiValue: ABMultiValue!, _ index: CFIndex) -> ABMultiValueIdentifier {
    guard let values = multiValue as? Values, values.contains(index) else { return kABMultiValueInvalidIdentifier }
    return values.items[index].id
}
public func ABMultiValueGetIndexForIdentifier(_ multiValue: ABMultiValue!, _ identifier: ABMultiValueIdentifier) -> CFIndex {
    (multiValue as? Values)?.items.firstIndex { $0.id == identifier } ?? -1
}
@discardableResult
public func ABMultiValueAddValueAndLabel(_ multiValue: ABMutableMultiValue!, _ value: Any!, _ label: CFString!, _ outIdentifier: UnsafeMutablePointer<ABMultiValueIdentifier>!) -> Bool {
    ABMultiValueInsertValueAndLabelAtIndex(multiValue, value, label, ABMultiValueGetCount(multiValue), outIdentifier)
}
@discardableResult
public func ABMultiValueInsertValueAndLabelAtIndex(
    _ multiValue: ABMutableMultiValue!, _ value: Any!, _ label: CFString!, _ index: CFIndex, _ outIdentifier: UnsafeMutablePointer<ABMultiValueIdentifier>!
) -> Bool {
    guard let values = multiValue as? Values, let value, index >= 0, index <= values.items.count else { return false }
    let id = (values.items.map(\.id).max() ?? -1) + 1
    values.items.insert((value, label, id), at: index)
    outIdentifier?.pointee = id
    return true
}
@discardableResult
public func ABMultiValueRemoveValueAndLabelAtIndex(_ multiValue: ABMutableMultiValue!, _ index: CFIndex) -> Bool {
    guard let values = multiValue as? Values, values.contains(index) else { return false }
    values.items.remove(at: index)
    return true
}
@discardableResult
public func ABMultiValueReplaceValueAtIndex(_ multiValue: ABMutableMultiValue!, _ value: Any!, _ index: CFIndex) -> Bool {
    guard let values = multiValue as? Values, let value, values.contains(index) else { return false }
    values.items[index].value = value
    return true
}
@discardableResult
public func ABMultiValueReplaceLabelAtIndex(_ multiValue: ABMutableMultiValue!, _ label: CFString!, _ index: CFIndex) -> Bool {
    guard let values = multiValue as? Values, values.contains(index) else { return false }
    values.items[index].label = label
    return true
}

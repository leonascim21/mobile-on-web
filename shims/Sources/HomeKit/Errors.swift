import Foundation

public let HMErrorDomain = HMError.errorDomain
/// The accessories that failed, in an error’s `userInfo`.
public let HMUserFailedAccessoriesKey = "HMUserFailedAccessoriesKey"
public typealias HMErrorBlock = ((any Error)?) -> Void

public struct HMError: CustomNSError, Hashable, @unchecked Sendable {
    public enum Code: Int, Sendable {
        case unexpectedError = -1, alreadyExists = 1, notFound, invalidParameter, accessoryNotReachable
        case readOnlyCharacteristic, writeOnlyCharacteristic, notificationNotSupported, operationTimedOut
        case accessoryPoweredOff, accessDenied, objectAssociatedToAnotherHome, objectNotAssociatedToAnyHome
        case objectAlreadyAssociatedToHome, accessoryIsBusy, operationInProgress, accessoryOutOfResources
        case insufficientPrivileges, accessoryPairingFailed, invalidDataFormatSpecified, nilParameter
        case unconfiguredParameter, invalidClass, operationCancelled, roomForHomeCannotBeInZone, noActionsInActionSet
        case noRegisteredActionSets, missingParameter, fireDateInPast, roomForHomeCannotBeUpdated, actionInAnotherActionSet
        case objectWithSimilarNameExistsInHome, homeWithSimilarNameExists, renameWithSimilarName
        case cannotRemoveNonBridgeAccessory, nameContainsProhibitedCharacters, nameDoesNotStartWithValidCharacters
        case userIDNotEmailAddress, userDeclinedAddingUser, userDeclinedRemovingUser, userDeclinedInvite
        case userManagementFailed, recurrenceTooSmall, invalidValueType, valueLowerThanMinimum, valueHigherThanMaximum
        case stringLongerThanMaximum, homeAccessNotAuthorized, operationNotSupported, maximumObjectLimitReached
        case accessorySentInvalidResponse, stringShorterThanMinimum, genericError, securityFailure, communicationFailure
        case messageAuthenticationFailed, invalidMessageSize, accessoryDiscoveryFailed, clientRequestError
        case accessoryResponseError, nameDoesNotEndWithValidCharacters, accessoryIsBlocked, invalidAssociatedServiceType
        case actionSetExecutionFailed, actionSetExecutionPartialSuccess, actionSetExecutionInProgress
        case accessoryOutOfCompliance, dataResetFailure, notificationAlreadyEnabled, recurrenceMustBeOnSpecifiedBoundaries
        case dateMustBeOnSpecifiedBoundaries, cannotActivateTriggerTooFarInFuture, recurrenceTooLarge
        case readWritePartialSuccess, readWriteFailure, notSignedIntoiCloud, keychainSyncNotEnabled
        case cloudDataSyncInProgress, networkUnavailable, addAccessoryFailed, missingEntitlement
        case cannotUnblockNonBridgeAccessory, deviceLocked, cannotRemoveBuiltinActionSet, locationForHomeDisabled
        case notAuthorizedForLocationServices, referToUserManual, invalidOrMissingAuthorizationData
        case bridgedAccessoryNotReachable, notAuthorizedForMicrophoneAccess, incompatibleNetwork, noHomeHub
        case noCompatibleHomeHub, incompatibleAccessory, objectWithSimilarNameExists = 95, ownershipFailure
        case maximumAccessoriesOfTypeInHome, wiFiCredentialGenerationFailed, enterpriseNetworkNotSupported
        case timedOutWaitingForAccessory, accessoryCommunicationFailure, failedToJoinNetwork, accessoryIsSuspended
        case homeUpgradeRequired, partialCommunicationFailure

        /// Lets `catch HMError.x` match.
        public static func ~= (code: Code, error: any Error) -> Bool { (error as? HMError)?.code == code }
    }
    public static var errorDomain: String { "HMErrorDomain" }
    public let code: Code
    public let userInfo: [String: Any]
    public init(_ code: Code, userInfo: [String: Any] = [:]) {
        self.code = code
        self.userInfo = userInfo
    }
    public static func == (a: Self, b: Self) -> Bool { a.code == b.code }
    public func hash(into hasher: inout Hasher) { hasher.combine(code) }
    public var errorCode: Int { code.rawValue }
    public var errorUserInfo: [String: Any] { userInfo }

    public static var unexpectedError: Code { .unexpectedError }
    public static var alreadyExists: Code { .alreadyExists }
    public static var notFound: Code { .notFound }
    public static var invalidParameter: Code { .invalidParameter }
    public static var accessoryNotReachable: Code { .accessoryNotReachable }
    public static var readOnlyCharacteristic: Code { .readOnlyCharacteristic }
    public static var writeOnlyCharacteristic: Code { .writeOnlyCharacteristic }
    public static var notificationNotSupported: Code { .notificationNotSupported }
    public static var operationTimedOut: Code { .operationTimedOut }
    public static var accessoryPoweredOff: Code { .accessoryPoweredOff }
    public static var accessDenied: Code { .accessDenied }
    public static var objectAssociatedToAnotherHome: Code { .objectAssociatedToAnotherHome }
    public static var objectNotAssociatedToAnyHome: Code { .objectNotAssociatedToAnyHome }
    public static var objectAlreadyAssociatedToHome: Code { .objectAlreadyAssociatedToHome }
    public static var accessoryIsBusy: Code { .accessoryIsBusy }
    public static var operationInProgress: Code { .operationInProgress }
    public static var accessoryOutOfResources: Code { .accessoryOutOfResources }
    public static var insufficientPrivileges: Code { .insufficientPrivileges }
    public static var accessoryPairingFailed: Code { .accessoryPairingFailed }
    public static var invalidDataFormatSpecified: Code { .invalidDataFormatSpecified }
    public static var nilParameter: Code { .nilParameter }
    public static var unconfiguredParameter: Code { .unconfiguredParameter }
    public static var invalidClass: Code { .invalidClass }
    public static var operationCancelled: Code { .operationCancelled }
    public static var roomForHomeCannotBeInZone: Code { .roomForHomeCannotBeInZone }
    public static var noActionsInActionSet: Code { .noActionsInActionSet }
    public static var noRegisteredActionSets: Code { .noRegisteredActionSets }
    public static var missingParameter: Code { .missingParameter }
    public static var fireDateInPast: Code { .fireDateInPast }
    public static var roomForHomeCannotBeUpdated: Code { .roomForHomeCannotBeUpdated }
    public static var actionInAnotherActionSet: Code { .actionInAnotherActionSet }
    public static var objectWithSimilarNameExistsInHome: Code { .objectWithSimilarNameExistsInHome }
    public static var homeWithSimilarNameExists: Code { .homeWithSimilarNameExists }
    public static var renameWithSimilarName: Code { .renameWithSimilarName }
    public static var cannotRemoveNonBridgeAccessory: Code { .cannotRemoveNonBridgeAccessory }
    public static var nameContainsProhibitedCharacters: Code { .nameContainsProhibitedCharacters }
    public static var nameDoesNotStartWithValidCharacters: Code { .nameDoesNotStartWithValidCharacters }
    public static var userIDNotEmailAddress: Code { .userIDNotEmailAddress }
    public static var userDeclinedAddingUser: Code { .userDeclinedAddingUser }
    public static var userDeclinedRemovingUser: Code { .userDeclinedRemovingUser }
    public static var userDeclinedInvite: Code { .userDeclinedInvite }
    public static var userManagementFailed: Code { .userManagementFailed }
    public static var recurrenceTooSmall: Code { .recurrenceTooSmall }
    public static var invalidValueType: Code { .invalidValueType }
    public static var valueLowerThanMinimum: Code { .valueLowerThanMinimum }
    public static var valueHigherThanMaximum: Code { .valueHigherThanMaximum }
    public static var stringLongerThanMaximum: Code { .stringLongerThanMaximum }
    public static var homeAccessNotAuthorized: Code { .homeAccessNotAuthorized }
    public static var operationNotSupported: Code { .operationNotSupported }
    public static var maximumObjectLimitReached: Code { .maximumObjectLimitReached }
    public static var accessorySentInvalidResponse: Code { .accessorySentInvalidResponse }
    public static var stringShorterThanMinimum: Code { .stringShorterThanMinimum }
    public static var genericError: Code { .genericError }
    public static var securityFailure: Code { .securityFailure }
    public static var communicationFailure: Code { .communicationFailure }
    public static var messageAuthenticationFailed: Code { .messageAuthenticationFailed }
    public static var invalidMessageSize: Code { .invalidMessageSize }
    public static var accessoryDiscoveryFailed: Code { .accessoryDiscoveryFailed }
    public static var clientRequestError: Code { .clientRequestError }
    public static var accessoryResponseError: Code { .accessoryResponseError }
    public static var nameDoesNotEndWithValidCharacters: Code { .nameDoesNotEndWithValidCharacters }
    public static var accessoryIsBlocked: Code { .accessoryIsBlocked }
    public static var invalidAssociatedServiceType: Code { .invalidAssociatedServiceType }
    public static var actionSetExecutionFailed: Code { .actionSetExecutionFailed }
    public static var actionSetExecutionPartialSuccess: Code { .actionSetExecutionPartialSuccess }
    public static var actionSetExecutionInProgress: Code { .actionSetExecutionInProgress }
    public static var accessoryOutOfCompliance: Code { .accessoryOutOfCompliance }
    public static var dataResetFailure: Code { .dataResetFailure }
    public static var notificationAlreadyEnabled: Code { .notificationAlreadyEnabled }
    public static var recurrenceMustBeOnSpecifiedBoundaries: Code { .recurrenceMustBeOnSpecifiedBoundaries }
    public static var dateMustBeOnSpecifiedBoundaries: Code { .dateMustBeOnSpecifiedBoundaries }
    public static var cannotActivateTriggerTooFarInFuture: Code { .cannotActivateTriggerTooFarInFuture }
    public static var recurrenceTooLarge: Code { .recurrenceTooLarge }
    public static var readWritePartialSuccess: Code { .readWritePartialSuccess }
    public static var readWriteFailure: Code { .readWriteFailure }
    public static var notSignedIntoiCloud: Code { .notSignedIntoiCloud }
    public static var keychainSyncNotEnabled: Code { .keychainSyncNotEnabled }
    public static var cloudDataSyncInProgress: Code { .cloudDataSyncInProgress }
    public static var networkUnavailable: Code { .networkUnavailable }
    public static var addAccessoryFailed: Code { .addAccessoryFailed }
    public static var missingEntitlement: Code { .missingEntitlement }
    public static var cannotUnblockNonBridgeAccessory: Code { .cannotUnblockNonBridgeAccessory }
    public static var deviceLocked: Code { .deviceLocked }
    public static var cannotRemoveBuiltinActionSet: Code { .cannotRemoveBuiltinActionSet }
    public static var locationForHomeDisabled: Code { .locationForHomeDisabled }
    public static var notAuthorizedForLocationServices: Code { .notAuthorizedForLocationServices }
    public static var referToUserManual: Code { .referToUserManual }
    public static var invalidOrMissingAuthorizationData: Code { .invalidOrMissingAuthorizationData }
    public static var bridgedAccessoryNotReachable: Code { .bridgedAccessoryNotReachable }
    public static var notAuthorizedForMicrophoneAccess: Code { .notAuthorizedForMicrophoneAccess }
    public static var incompatibleNetwork: Code { .incompatibleNetwork }
    public static var noHomeHub: Code { .noHomeHub }
    public static var noCompatibleHomeHub: Code { .noCompatibleHomeHub }
    public static var incompatibleAccessory: Code { .incompatibleAccessory }
    public static var objectWithSimilarNameExists: Code { .objectWithSimilarNameExists }
    public static var ownershipFailure: Code { .ownershipFailure }
    public static var maximumAccessoriesOfTypeInHome: Code { .maximumAccessoriesOfTypeInHome }
    public static var wiFiCredentialGenerationFailed: Code { .wiFiCredentialGenerationFailed }
    public static var enterpriseNetworkNotSupported: Code { .enterpriseNetworkNotSupported }
    public static var timedOutWaitingForAccessory: Code { .timedOutWaitingForAccessory }
    public static var accessoryCommunicationFailure: Code { .accessoryCommunicationFailure }
    public static var failedToJoinNetwork: Code { .failedToJoinNetwork }
    public static var accessoryIsSuspended: Code { .accessoryIsSuspended }
    public static var homeUpgradeRequired: Code { .homeUpgradeRequired }
    public static var partialCommunicationFailure: Code { .partialCommunicationFailure }
}

import Foundation

public let kCFErrorDomainCFNetwork: CFString = "kCFErrorDomainCFNetwork"

public enum CFNetworkErrors: Int32, Sendable {
    case cfHostErrorHostNotFound = 1, cfHostErrorUnknown = 2
    case cfsocksErrorUnknownClientVersion = 100, cfsocksErrorUnsupportedServerVersion = 101
    case cfsocks4ErrorRequestFailed = 110, cfsocks4ErrorIdentdFailed = 111, cfsocks4ErrorIdConflict = 112
    case cfsocks4ErrorUnknownStatusCode = 113
    case cfsocks5ErrorBadState = 120, cfsocks5ErrorBadResponseAddr = 121, cfsocks5ErrorBadCredentials = 122
    case cfsocks5ErrorUnsupportedNegotiationMethod = 123, cfsocks5ErrorNoAcceptableMethod = 124
    case cfftpErrorUnexpectedStatusCode = 200
    case cfErrorHTTPAuthenticationTypeUnsupported = 300, cfErrorHTTPBadCredentials = 301, cfErrorHTTPConnectionLost = 302
    case cfErrorHTTPParseFailure = 303, cfErrorHTTPRedirectionLoopDetected = 304, cfErrorHTTPBadURL = 305
    case cfErrorHTTPProxyConnectionFailure = 306, cfErrorHTTPBadProxyCredentials = 307
    case cfErrorPACFileError = 308, cfErrorPACFileAuth = 309
    case cfErrorHTTPSProxyConnectionFailure = 310
    case cfStreamErrorHTTPSProxyFailureUnexpectedResponseToCONNECTMethod = 311
    case cfurlErrorBackgroundSessionInUseByAnotherProcess = -996, cfurlErrorBackgroundSessionWasDisconnected = -997
    case cfurlErrorUnknown = -998, cfurlErrorCancelled = -999, cfurlErrorBadURL = -1000, cfurlErrorTimedOut = -1001
    case cfurlErrorUnsupportedURL = -1002, cfurlErrorCannotFindHost = -1003, cfurlErrorCannotConnectToHost = -1004
    case cfurlErrorNetworkConnectionLost = -1005, cfurlErrorDNSLookupFailed = -1006, cfurlErrorHTTPTooManyRedirects = -1007
    case cfurlErrorResourceUnavailable = -1008, cfurlErrorNotConnectedToInternet = -1009, cfurlErrorRedirectToNonExistentLocation = -1010
    case cfurlErrorBadServerResponse = -1011, cfurlErrorUserCancelledAuthentication = -1012, cfurlErrorUserAuthenticationRequired = -1013
    case cfurlErrorZeroByteResource = -1014, cfurlErrorCannotDecodeRawData = -1015, cfurlErrorCannotDecodeContentData = -1016
    case cfurlErrorCannotParseResponse = -1017, cfurlErrorInternationalRoamingOff = -1018, cfurlErrorCallIsActive = -1019
    case cfurlErrorDataNotAllowed = -1020, cfurlErrorRequestBodyStreamExhausted = -1021
    case cfurlErrorAppTransportSecurityRequiresSecureConnection = -1022, cfurlErrorFileDoesNotExist = -1100
    case cfurlErrorFileIsDirectory = -1101, cfurlErrorNoPermissionsToReadFile = -1102, cfurlErrorDataLengthExceedsMaximum = -1103
    case cfurlErrorFileOutsideSafeArea = -1104, cfurlErrorSecureConnectionFailed = -1200, cfurlErrorServerCertificateHasBadDate = -1201
    case cfurlErrorServerCertificateUntrusted = -1202, cfurlErrorServerCertificateHasUnknownRoot = -1203
    case cfurlErrorServerCertificateNotYetValid = -1204, cfurlErrorClientCertificateRejected = -1205
    case cfurlErrorClientCertificateRequired = -1206, cfurlErrorCannotLoadFromNetwork = -2000, cfurlErrorCannotCreateFile = -3000
    case cfurlErrorCannotOpenFile = -3001, cfurlErrorCannotCloseFile = -3002, cfurlErrorCannotWriteToFile = -3003
    case cfurlErrorCannotRemoveFile = -3004, cfurlErrorCannotMoveFile = -3005, cfurlErrorDownloadDecodingFailedMidStream = -3006
    case cfurlErrorDownloadDecodingFailedToComplete = -3007
    case cfhttpCookieCannotParseCookieFile = -4000
    case cfNetServiceErrorUnknown = -72000, cfNetServiceErrorCollision = -72001, cfNetServiceErrorNotFound = -72002
    case cfNetServiceErrorInProgress = -72003, cfNetServiceErrorBadArgument = -72004, cfNetServiceErrorCancel = -72005
    case cfNetServiceErrorInvalid = -72006, cfNetServiceErrorTimeout = -72007, cfNetServiceErrorDNSServiceFailure = -73000
}

// What an error says about itself.
public let kCFURLErrorFailingURLErrorKey: CFString = "NSErrorFailingURLKey"
public let kCFURLErrorFailingURLStringErrorKey: CFString = "NSErrorFailingURLStringKey"
public let kCFGetAddrInfoFailureKey: CFString = "kCFGetAddrInfoFailureKey"
public let kCFSOCKSStatusCodeKey: CFString = "kCFSOCKSStatusCodeKey"
public let kCFSOCKSVersionKey: CFString = "kCFSOCKSVersionKey"
public let kCFSOCKSNegotiationMethodKey: CFString = "kCFSOCKSNegotiationMethodKey"
public let kCFDNSServiceFailureKey: CFString = "kCFDNSServiceFailureKey"
public let kCFFTPStatusCodeKey: CFString = "kCFFTPStatusCodeKey"

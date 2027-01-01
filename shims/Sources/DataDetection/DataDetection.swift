// A browser version of Apple's DataDetection. It finds what has a clear form in a text: links, email addresses,
// phone numbers, amounts of money, measurements, and dates written in numbers or with an English month.
// Postal addresses, flights, parcels and payment names need Apple's own detector, and aren't found.
@_exported import Foundation

public enum DataDetector {
    public struct MatchType: OptionSet, Codable, Hashable, Sendable {
        public let rawValue: Int
        public init(rawValue: Int) { self.rawValue = rawValue }
        public static let link = MatchType(rawValue: 1)
        public static let emailAddress = MatchType(rawValue: 2)
        public static let phoneNumber = MatchType(rawValue: 4)
        public static let postalAddress = MatchType(rawValue: 8)
        public static let calendarEvent = MatchType(rawValue: 16)
        public static let moneyAmount = MatchType(rawValue: 32)
        public static let measurement = MatchType(rawValue: 64)
        public static let flightNumber = MatchType(rawValue: 128)
        public static let shipmentTrackingNumber = MatchType(rawValue: 256)
        public static let paymentIdentifier = MatchType(rawValue: 512)
        public static let all = MatchType(rawValue: 1023)
    }

    public struct Options: Codable, Hashable, Sendable {
        /// The day that a date without a year is near to. Today when nil.
        public var documentDate: Date?
        public var documentTimeZone: TimeZone?
        public var documentRegion: Locale.Region?
        public var documentLanguageCode: Locale.LanguageCode?
        public init() {}
    }

    public struct Match: Codable, Hashable, Sendable {
        public enum HighlightStyle: Codable, Hashable, Sendable { case hidden, regular, url }

        public let range: Range<String.Index>?
        public let details: SemanticDetails
        public var preferredHighlightStyle: HighlightStyle { if case .link = details { .url } else { .regular } }

        init(range: Range<String.Index>?, details: SemanticDetails) {
            self.range = range
            self.details = details
        }
        private enum CodingKeys: String, CodingKey { case details }
        /// A place in a text means nothing without the text, so it isn't saved.
        public init(from decoder: any Decoder) throws {
            range = nil
            details = try decoder.container(keyedBy: CodingKeys.self).decode(SemanticDetails.self, forKey: .details)
        }
        public func encode(to encoder: any Encoder) throws {
            var values = encoder.container(keyedBy: CodingKeys.self)
            try values.encode(details, forKey: .details)
        }

        public enum SemanticDetails: Codable, Hashable, Sendable {
            case link(Link), emailAddress(EmailAddress), phoneNumber(PhoneNumber), postalAddress(PostalAddress)
            case calendarEvent(CalendarEvent), moneyAmount(MoneyAmount), measurement(Measurement)
            case flightNumber(FlightNumber), shipmentTrackingNumber(ShipmentTrackingNumber), paymentIdentifier(PaymentIdentifier)

            public struct Link: Codable, Hashable, Sendable { public let url: URL }
            public struct EmailAddress: Codable, Hashable, Sendable {
                public let emailAddress: String
                public let label: String?
            }
            public struct PhoneNumber: Codable, Hashable, Sendable {
                public let phoneNumber: String
                public let label: String?
            }
            public struct PostalAddress: Codable, Hashable, Sendable {
                public let fullAddress: String
                public let street: String?
                public let city: String?
                public let state: String?
                public let postalCode: String?
                public let region: String?
                public let regionCode: Locale.Region?
                public let label: String?
            }
            public struct CalendarEvent: Codable, Hashable, Sendable {
                public let allDay: Bool
                public let startDate: Date?
                public let startTimeZone: TimeZone?
                public let endDate: Date?
                public let endTimeZone: TimeZone?
            }
            public struct MoneyAmount: Codable, Hashable, Sendable {
                public let amount: Decimal
                public let currency: Locale.Currency
            }
            public struct Measurement: Codable, Hashable, Sendable {
                public let value: Double
                let symbol: String
                public var possibleDimensions: [Dimension] { units[symbol].map { [$0] } ?? [] }
                /// The value in another unit of the same kind.
                public func measurement<D: Dimension>(in dimension: D) -> Foundation.Measurement<D> {
                    guard let unit = possibleDimensions.lazy.compactMap({ $0 as? D }).first else { return .init(value: value, unit: dimension) }
                    return Foundation.Measurement(value: value, unit: unit).converted(to: dimension)
                }
            }
            public struct FlightNumber: Codable, Hashable, Sendable {
                public let airlineCode: String
                public let flightNumber: Int
            }
            public struct ShipmentTrackingNumber: Codable, Hashable, Sendable {
                public let carrier: String
                public let trackingNumber: String
                public let trackingURL: URL?
            }
            public struct PaymentIdentifier: Codable, Hashable, Sendable {
                public enum PaymentSystem: Codable, Hashable, Sendable { case unifiedPaymentsInterface }
                public let identifier: String
                public let type: PaymentSystem
            }
        }
    }
}

extension StringProtocol {
    /// What is found in the text, in its order.
    public func dataDetectorMatches(_ types: DataDetector.MatchType = .all, options: DataDetector.Options = DataDetector.Options()) -> some AsyncSequence<DataDetector.Match, Never> {
        let text = String(self)
        // A match's place is in this text, which may be a part of a longer one.
        let start = startIndex, whole = self as? Substring
        let matches = Finder(text: text, options: options).matches(types).map { match in
            guard let whole, let range = match.range else { return match }
            let lower = whole.index(start, offsetBy: text.distance(from: text.startIndex, to: range.lowerBound))
            return DataDetector.Match(range: lower..<whole.index(lower, offsetBy: text.distance(from: range.lowerBound, to: range.upperBound)), details: match.details)
        }
        return AsyncStream { continuation in
            matches.forEach { continuation.yield($0) }
            continuation.finish()
        }
    }
}

// MARK: - Finding

private let units: [String: Dimension] = [
    "km": UnitLength.kilometers, "m": UnitLength.meters, "cm": UnitLength.centimeters, "mm": UnitLength.millimeters,
    "mi": UnitLength.miles, "miles": UnitLength.miles, "ft": UnitLength.feet, "feet": UnitLength.feet, "yd": UnitLength.yards, "inches": UnitLength.inches,
    "kg": UnitMass.kilograms, "g": UnitMass.grams, "mg": UnitMass.milligrams, "lb": UnitMass.pounds, "lbs": UnitMass.pounds, "oz": UnitMass.ounces,
    "l": UnitVolume.liters, "L": UnitVolume.liters, "ml": UnitVolume.milliliters, "mL": UnitVolume.milliliters,
    "°C": UnitTemperature.celsius, "°F": UnitTemperature.fahrenheit,
    "km/h": UnitSpeed.kilometersPerHour, "mph": UnitSpeed.milesPerHour,
]
private let currencies = ["$": "USD", "US$": "USD", "€": "EUR", "£": "GBP", "¥": "JPY", "₹": "INR", "₩": "KRW", "₽": "RUB", "₺": "TRY"]
private let months = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]

private struct Finder {
    let text: String
    let options: DataDetector.Options

    func matches(_ types: DataDetector.MatchType) -> [DataDetector.Match] {
        var found: [DataDetector.Match] = []
        // What is found first keeps its place: a date isn't a phone number, too.
        func keep(_ type: DataDetector.MatchType, _ matches: () -> [DataDetector.Match]) {
            for match in matches() {
                guard let range = match.range, !found.contains(where: { $0.range?.overlaps(range) ?? false }) else { continue }
                found.append(match)
            }
        }
        keep([.link, .emailAddress], links)
        keep(.calendarEvent, dates)
        keep(.moneyAmount, money)
        keep(.phoneNumber, phoneNumbers)
        keep(.measurement, measurements)
        return found.filter { types.contains($0.details.type) }.sorted { $0.range!.lowerBound < $1.range!.lowerBound }
    }

    /// The parts of every place a pattern fits. The first part is the whole.
    private func all(_ pattern: String) -> [(range: Range<String.Index>, parts: [String?])] {
        guard let expression = try? NSRegularExpression(pattern: pattern) else { return [] }
        return expression.matches(in: text, options: [], range: NSRange(text.startIndex..., in: text)).compactMap { result in
            guard let range = Range(result.range, in: text) else { return nil }
            return (range, (0..<result.numberOfRanges).map { Range(result.range(at: $0), in: text).map { String(text[$0]) } })
        }
    }

    private func links() -> [DataDetector.Match] {
        guard let detector = try? NSDataDetector(types: NSTextCheckingResult.CheckingType.link.rawValue) else { return [] }
        return detector.matches(in: text, options: [], range: NSRange(text.startIndex..., in: text)).compactMap { result in
            guard let url = result.url, let range = Range(result.range, in: text) else { return nil }
            guard url.absoluteString.hasPrefix("mailto:") else { return .init(range: range, details: .link(.init(url: url))) }
            let address = String(url.absoluteString.dropFirst(7))
            return .init(range: range, details: .emailAddress(.init(emailAddress: address, label: nil)))
        }
    }

    private func phoneNumbers() -> [DataDetector.Match] {
        all(#"(?<![\w.,/+-])(?:\+\d{1,3}[ .-]?)?(?:\(\d{1,5}\)[ .-]?)?\d{2,5}(?:[ .-]\d{2,5}){0,5}(?![\w/-])"#).compactMap { match in
            let number = match.parts[0]!, digits = number.filter(\.isNumber)
            guard (7...15).contains(digits.count) else { return nil }
            let groups = number.split { " .-".contains($0) }.map(\.count)
            // Other rows of digits are too often something else.
            guard "+(0".contains(number.first!) && groups.count + (number.first == "+" ? 1 : 0) > 1 || groups == [3, 3, 4] || groups == [1, 3, 3, 4] else { return nil }
            return .init(range: match.range, details: .phoneNumber(.init(phoneNumber: number, label: nil)))
        }
    }

    private func money() -> [DataDetector.Match] {
        let codes = "USD|EUR|GBP|JPY|CHF|CAD|AUD|NZD|CNY|INR|SEK|NOK|DKK|PLN|CZK|BRL|MXN|KRW|TRY"
        let signs = #"US\$|[$€£¥₹₩₽₺]"#, number = #"\d(?:[\d.,]*\d)?"#
        let before = all("(?<![\\w$])(\(signs)|\(codes)) ?(\(number))").map { ($0.range, $0.parts[1], $0.parts[2]) }
        let after = all("(?<![\\w.,$])(\(number)) ?([€£₽₺]|(?:\(codes))\\b)").map { ($0.range, $0.parts[2], $0.parts[1]) }
        return (before + after).compactMap { range, sign, amount in
            guard let sign, let amount, let value = Decimal(string: plain(amount)) else { return nil }
            return .init(range: range, details: .moneyAmount(.init(amount: value, currency: Locale.Currency(currencies[sign] ?? sign))))
        }
    }

    private func measurements() -> [DataDetector.Match] {
        let names = units.keys.sorted { $0.count > $1.count }.joined(separator: "|")
        return all("(?<![\\w.,$])(-?\\d(?:[\\d.,]*\\d)?) ?(\(names))(?![\\w/²³])").compactMap { match in
            guard let number = match.parts[1], let symbol = match.parts[2], let value = Double(plain(number)) else { return nil }
            return .init(range: match.range, details: .measurement(.init(value: value, symbol: symbol)))
        }
    }

    /// A number with a point before its fraction and nothing between its thousands.
    private func plain(_ number: String) -> String {
        guard let last = number.lastIndex(where: { ".,".contains($0) }) else { return number }
        let mark = number[last], fraction = number[number.index(after: last)...]
        let isFraction = fraction.count != 3 || (mark == "." && !number[..<last].contains(",") && number.filter { $0 == "." }.count == 1 && number.first == "0")
        guard isFraction, number.filter({ $0 == mark }).count == 1 else { return number.filter { !".,".contains($0) } }
        return number[..<last].filter { !".,".contains($0) } + "." + fraction
    }

    private func dates() -> [DataDetector.Match] {
        let time = #"(?:(?:,| at|T)? ?(\d{1,2}):(\d{2})(?::\d{2})? ?([AaPp][Mm])?\b)?"#
        let month = #"((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*)\.?"#
        let isMonthFirst = (options.documentRegion?.identifier ?? Locale.current.region?.identifier) == "US"
        func number(_ part: String?) -> Int? { part.flatMap { Int($0) } }
        func named(_ part: String?) -> Int? { part.flatMap { months.firstIndex(of: String($0.prefix(3)).lowercased()) }.map { $0 + 1 } }
        func made(_ range: Range<String.Index>, _ year: Int?, _ month: Int?, _ day: Int?, _ time: ArraySlice<String?>) -> DataDetector.Match? {
            guard let month, let day, (1...12).contains(month), (1...31).contains(day) else { return nil }
            let zone = options.documentTimeZone
            var calendar = Calendar(identifier: .gregorian)
            calendar.timeZone = zone ?? .current
            let time = Array(time)
            var hour = number(time[0])
            if let half = time[2]?.lowercased(), let given = hour { hour = given % 12 + (half == "pm" ? 12 : 0) }
            let near = options.documentDate ?? Date()
            func date(_ year: Int) -> Date? {
                calendar.date(from: DateComponents(year: year, month: month, day: day, hour: hour ?? 0, minute: number(time[1]) ?? 0))
            }
            let thisYear = calendar.component(.year, from: near)
            // Without a year, it is the nearest such day.
            let start = year.map { date($0 < 100 ? 2000 + $0 : $0) } ?? (thisYear - 1...thisYear + 1).compactMap(date).min { abs($0.timeIntervalSince(near)) < abs($1.timeIntervalSince(near)) }
            guard let start, calendar.component(.day, from: start) == day else { return nil }
            return .init(range: range, details: .calendarEvent(.init(allDay: hour == nil, startDate: start, startTimeZone: zone, endDate: nil, endTimeZone: nil)))
        }
        let whole = all(#"(?<![\w-])(\d{4})-(\d{2})-(\d{2})"# + time + "(?![\\w-])").compactMap { made($0.range, number($0.parts[1]), number($0.parts[2]), number($0.parts[3]), $0.parts[4...6]) }
        let slashed = all(#"(?<![\w./-])(\d{1,2})([./])(\d{1,2})\2(\d{4})"# + time + "(?![\\w/-])").compactMap { match in
            let isFirst = isMonthFirst && match.parts[2] == "/"
            return made(match.range, number(match.parts[4]), number(match.parts[isFirst ? 1 : 3]), number(match.parts[isFirst ? 3 : 1]), match.parts[5...7])
        }
        let monthFirst = all("\\b" + month + #" (\d{1,2})(?:st|nd|rd|th)?(?:,? (\d{4}))?"# + time + "(?!\\w)").compactMap { made($0.range, number($0.parts[3]), named($0.parts[1]), number($0.parts[2]), $0.parts[4...6]) }
        let dayFirst = all(#"(?<![\w.,])(\d{1,2})(?:st|nd|rd|th|\.)? "# + month + #"(?:,? (\d{4}))?"# + time + "(?!\\w)").compactMap { made($0.range, number($0.parts[3]), named($0.parts[2]), number($0.parts[1]), $0.parts[4...6]) }
        return whole + slashed + dayFirst + monthFirst
    }
}

extension DataDetector.Match.SemanticDetails {
    fileprivate var type: DataDetector.MatchType {
        switch self {
        case .link: .link
        case .emailAddress: .emailAddress
        case .phoneNumber: .phoneNumber
        case .postalAddress: .postalAddress
        case .calendarEvent: .calendarEvent
        case .moneyAmount: .moneyAmount
        case .measurement: .measurement
        case .flightNumber: .flightNumber
        case .shipmentTrackingNumber: .shipmentTrackingNumber
        case .paymentIdentifier: .paymentIdentifier
        }
    }
}

// MARK: - The older classes, which only Apple's own views give

open class DDMatch: NSObject { open var matchedString: String { "" } }
open class DDMatchLink: DDMatch { open var url: URL { URL(string: "about:blank")! } }
open class DDMatchEmailAddress: DDMatch {
    open var emailAddress: String { "" }
    open var label: String? { nil }
}
open class DDMatchPhoneNumber: DDMatch {
    open var phoneNumber: String { "" }
    open var label: String? { nil }
}
open class DDMatchMoneyAmount: DDMatch {
    open var amount: Double { 0 }
    open var currency: String { "" }
}
open class DDMatchFlightNumber: DDMatch {
    open var airline: String { "" }
    open var flightNumber: String { "" }
}
open class DDMatchShipmentTrackingNumber: DDMatch {
    open var carrier: String { "" }
    open var trackingNumber: String { "" }
}
open class DDMatchPostalAddress: DDMatch {
    open var street: String? { nil }
    open var city: String? { nil }
    open var state: String? { nil }
    open var postalCode: String? { nil }
    open var country: String? { nil }
}
open class DDMatchCalendarEvent: DDMatch {
    open var isAllDay: Bool { false }
    open var startDate: Date? { nil }
    open var startTimeZone: TimeZone? { nil }
    open var endDate: Date? { nil }
    open var endTimeZone: TimeZone? { nil }
}

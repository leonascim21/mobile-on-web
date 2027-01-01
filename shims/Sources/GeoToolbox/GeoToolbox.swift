// A browser version of Apple's GeoToolbox: a place as one or more descriptions of it, which is only a value.
@_exported import CoreLocation
import AppIntents
import MapKit

public struct PlaceDescriptor: Equatable, Hashable, Codable, @unchecked Sendable, CustomStringConvertible {
    public enum PlaceRepresentation: Equatable, Hashable, Codable, @unchecked Sendable {
        case address(String)
        case coordinate(CLLocationCoordinate2D)
        case deviceLocation(CLLocation)
    }
    public enum SupportingPlaceRepresentation: Equatable, Hashable, Codable, Sendable {
        case serviceIdentifiers([String: String])
    }

    public let representations: [PlaceRepresentation]
    public let commonName: String?
    public let supportingRepresentations: [SupportingPlaceRepresentation]

    public init(representations: [PlaceRepresentation], commonName: String?, supportingRepresentations: [SupportingPlaceRepresentation] = []) {
        self.representations = representations
        self.commonName = commonName
        self.supportingRepresentations = supportingRepresentations
    }

    public init?(item: MKMapItem) {
        var representations: [PlaceRepresentation] = []
        if let address = item.address?.fullAddress { representations.append(.address(address)) }
        if CLLocationCoordinate2DIsValid(item.location.coordinate) { representations.append(.coordinate(item.location.coordinate)) }
        guard !representations.isEmpty else { return nil }
        self.init(representations: representations, commonName: item.name)
    }

    public var address: String? {
        for case .address(let address) in representations { return address }
        return nil
    }

    public var coordinate: CLLocationCoordinate2D? {
        for one in representations {
            switch one {
            case .coordinate(let coordinate): return coordinate
            case .deviceLocation(let location): return location.coordinate
            case .address: continue
            }
        }
        return nil
    }

    public func serviceIdentifier(for serviceProvider: String) -> String? {
        for case .serviceIdentifiers(let identifiers) in supportingRepresentations {
            if let identifier = identifiers[serviceProvider] { return identifier }
        }
        return nil
    }

    public var description: String { commonName ?? address ?? coordinate.map { "\($0.latitude), \($0.longitude)" } ?? "" }
}

extension PlaceDescriptor: _IntentValue, CustomLocalizedStringResourceConvertible {
    public var localizedStringResource: LocalizedStringResource { "\(description)" }
}

// A coordinate and a location can't be compared or written by themselves.
extension PlaceDescriptor.PlaceRepresentation {
    private struct Place: Codable, Hashable {
        var latitude: Double, longitude: Double
        var altitude = 0.0, horizontalAccuracy = 0.0, verticalAccuracy = 0.0, course = 0.0, speed = 0.0, timestamp = Date(timeIntervalSinceReferenceDate: 0)

        init(_ coordinate: CLLocationCoordinate2D) {
            latitude = coordinate.latitude
            longitude = coordinate.longitude
        }
        init(_ location: CLLocation) {
            self.init(location.coordinate)
            altitude = location.altitude
            horizontalAccuracy = location.horizontalAccuracy
            verticalAccuracy = location.verticalAccuracy
            course = location.course
            speed = location.speed
            timestamp = location.timestamp
        }
        var coordinate: CLLocationCoordinate2D { CLLocationCoordinate2D(latitude: latitude, longitude: longitude) }
        var location: CLLocation {
            CLLocation(coordinate: coordinate, altitude: altitude, horizontalAccuracy: horizontalAccuracy, verticalAccuracy: verticalAccuracy, course: course, speed: speed, timestamp: timestamp)
        }
    }
    private enum Written: Codable, Hashable { case address(String), coordinate(Place), deviceLocation(Place) }
    private var written: Written {
        switch self {
        case .address(let address): .address(address)
        case .coordinate(let coordinate): .coordinate(Place(coordinate))
        case .deviceLocation(let location): .deviceLocation(Place(location))
        }
    }

    public static func == (a: Self, b: Self) -> Bool { a.written == b.written }
    public func hash(into hasher: inout Hasher) { hasher.combine(written) }
    public func encode(to encoder: any Encoder) throws { try written.encode(to: encoder) }
    public init(from decoder: any Decoder) throws {
        switch try Written(from: decoder) {
        case .address(let address): self = .address(address)
        case .coordinate(let place): self = .coordinate(place.coordinate)
        case .deviceLocation(let place): self = .deviceLocation(place.location)
        }
    }
}

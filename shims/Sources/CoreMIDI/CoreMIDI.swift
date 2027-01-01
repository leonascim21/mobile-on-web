// A browser stand-in for Apple's CoreMIDI. MIDI works inside of the app: its virtual sources and destinations get what
// is sent to them, and its ports get what the sources they are connected to play. No instrument is ever plugged in.
@_exported import Foundation

public typealias MIDIObjectRef = UInt32
public typealias MIDIClientRef = MIDIObjectRef
public typealias MIDIPortRef = MIDIObjectRef
public typealias MIDIDeviceRef = MIDIObjectRef
public typealias MIDIEntityRef = MIDIObjectRef
public typealias MIDIEndpointRef = MIDIObjectRef
public typealias MIDISetupRef = MIDIObjectRef
public typealias MIDIUniqueID = Int32

public typealias MIDINotifyProc = (UnsafePointer<MIDINotification>, UnsafeMutableRawPointer?) -> Void
public typealias MIDINotifyBlock = (UnsafePointer<MIDINotification>) -> Void
public typealias MIDIReadProc = (UnsafePointer<MIDIPacketList>, UnsafeMutableRawPointer?, UnsafeMutableRawPointer?) -> Void
public typealias MIDIReadBlock = (UnsafePointer<MIDIPacketList>, UnsafeMutableRawPointer?) -> Void
public typealias MIDIReceiveBlock = (UnsafePointer<MIDIEventList>, UnsafeMutableRawPointer?) -> Void

public enum MIDIObjectType: Int32, Sendable {
    case other = -1, device, entity, source, destination
    case externalDevice = 0x10, externalEntity, externalSource, externalDestination
}
public let kMIDIObjectType_ExternalMask = MIDIObjectType.externalDevice

/// A name or a list that an object has is a Swift value here, which Swift's own `Unmanaged` can't hold. Files that import
/// CoreMIDI get this one in its place, which does the same for objects.
public struct Unmanaged<Instance> {
    let value: Instance
    public func takeRetainedValue() -> Instance { value }
    public func takeUnretainedValue() -> Instance { value }
}
extension Unmanaged: Sendable where Instance: Sendable {}
extension Unmanaged where Instance: AnyObject {
    public static func passRetained(_ value: Instance) -> Unmanaged<Instance> {
        _ = Swift.Unmanaged.passRetained(value)
        return Unmanaged(value: value)
    }
    public static func passUnretained(_ value: Instance) -> Unmanaged<Instance> { Unmanaged(value: value) }
    public static func fromOpaque(_ value: UnsafeRawPointer) -> Unmanaged<Instance> {
        Unmanaged(value: Swift.Unmanaged<Instance>.fromOpaque(value).takeUnretainedValue())
    }
    public func toOpaque() -> UnsafeMutableRawPointer { Swift.Unmanaged.passUnretained(value).toOpaque() }
    public func retain() -> Unmanaged<Instance> { Unmanaged.passRetained(value) }
    public func release() { Swift.Unmanaged.passUnretained(value).release() }
    public func takeRetainedValue() -> Instance { Swift.Unmanaged.passUnretained(value).takeRetainedValue() }
}
/// An app's `Unmanaged<CFString>` is built as one of `AnyObject`. What it holds is still a name.
extension Unmanaged where Instance == AnyObject {
    public func takeRetainedValue() -> CFString { value as? String ?? "" }
    public func takeUnretainedValue() -> CFString { value as? String ?? "" }
}

// MARK: - What there is

private enum Reader {
    case bytes(MIDIReadBlock)
    case words(MIDIProtocolID, MIDIReceiveBlock)
}

private final class Object {
    enum Kind { case client, input, output, source, destination }
    let ref: MIDIObjectRef, kind: Kind, client: MIDIClientRef
    var reader: Reader?
    var notify: MIDINotifyBlock?
    var properties: [String: Any] = [:]
    var bytes = ByteReader()
    var connections: [(source: MIDIEndpointRef, refCon: UnsafeMutableRawPointer?)] = []
    var refCons: (UnsafeMutableRawPointer?, UnsafeMutableRawPointer?)
    init(_ ref: MIDIObjectRef, _ kind: Kind, _ client: MIDIClientRef) { (self.ref, self.kind, self.client) = (ref, kind, client) }
    var type: MIDIObjectType { kind == .source ? .source : kind == .destination ? .destination : .other }
    var isEndpoint: Bool { kind == .source || kind == .destination }
}

// A page has one thread.
private nonisolated(unsafe) var objects: [MIDIObjectRef: Object] = [:]
private nonisolated(unsafe) var order: [MIDIObjectRef] = []
private nonisolated(unsafe) var lastRef: MIDIObjectRef = 0

private func make(_ kind: Object.Kind, _ client: MIDIClientRef, _ name: String) -> Object {
    lastRef += 1
    let object = Object(lastRef, kind, client)
    object.properties[kMIDIPropertyName] = name
    objects[lastRef] = object
    order.append(lastRef)
    if object.isEndpoint {
        object.properties[kMIDIPropertyDisplayName] = name
        object.properties[kMIDIPropertyUniqueID] = Int32.random(in: 1 ... .max)
        object.properties[kMIDIPropertyProtocolID] = MIDIProtocolID._1_0.rawValue
        object.properties[kMIDIPropertyOffline] = Int32(0)
        object.properties[kMIDIPropertyPrivate] = Int32(0)
        tellChange(object, .msgObjectAdded)
    }
    return object
}
private func dispose(_ ref: MIDIObjectRef, _ kinds: [Object.Kind], _ otherwise: OSStatus) -> OSStatus {
    guard let object = objects[ref], kinds.contains(object.kind) else { return otherwise }
    objects[ref] = nil
    order.removeAll { $0 == ref }
    for port in objects.values { port.connections.removeAll { $0.source == ref } }
    if object.isEndpoint { tellChange(object, .msgObjectRemoved) }
    return noErr
}
private func all(_ kind: Object.Kind) -> [MIDIObjectRef] { order.filter { objects[$0]?.kind == kind } }
private func client(_ ref: MIDIClientRef) -> Object? { objects[ref].flatMap { $0.kind == .client ? $0 : nil } }

// MARK: - Notifications

public enum MIDINotificationMessageID: Int32, Sendable {
    case msgSetupChanged = 1, msgObjectAdded, msgObjectRemoved, msgPropertyChanged, msgThruConnectionsChanged, msgSerialPortOwnerChanged, msgIOError
    case msgInternalStart = 0x1000
}
public struct MIDINotification: Sendable {
    public var messageID: MIDINotificationMessageID
    public var messageSize: UInt32
    public init(messageID: MIDINotificationMessageID, messageSize: UInt32) { (self.messageID, self.messageSize) = (messageID, messageSize) }
}
public struct MIDIObjectAddRemoveNotification: Sendable {
    public var messageID: MIDINotificationMessageID
    public var messageSize: UInt32
    public var parent: MIDIObjectRef
    public var parentType: MIDIObjectType
    public var child: MIDIObjectRef
    public var childType: MIDIObjectType
    public init(
        messageID: MIDINotificationMessageID, messageSize: UInt32, parent: MIDIObjectRef, parentType: MIDIObjectType, child: MIDIObjectRef,
        childType: MIDIObjectType
    ) {
        (self.messageID, self.messageSize) = (messageID, messageSize)
        (self.parent, self.parentType, self.child, self.childType) = (parent, parentType, child, childType)
    }
}
public struct MIDIObjectPropertyChangeNotification {
    public var messageID: MIDINotificationMessageID
    public var messageSize: UInt32
    public var object: MIDIObjectRef
    public var objectType: MIDIObjectType
    public var propertyName: Unmanaged<AnyObject>
    public init(
        messageID: MIDINotificationMessageID, messageSize: UInt32, object: MIDIObjectRef, objectType: MIDIObjectType, propertyName: Unmanaged<AnyObject>
    ) {
        (self.messageID, self.messageSize) = (messageID, messageSize)
        (self.object, self.objectType, self.propertyName) = (object, objectType, propertyName)
    }
}
public struct MIDIIOErrorNotification: Sendable {
    public var messageID: MIDINotificationMessageID
    public var messageSize: UInt32
    public var driverDevice: MIDIDeviceRef
    public var errorCode: OSStatus
}

private func tell<Message>(_ message: Message) {
    nonisolated(unsafe) let message = message
    DispatchQueue.main.async {
        for listener in order.compactMap({ client($0)?.notify }) {
            withUnsafePointer(to: message) { listener(UnsafeRawPointer($0).assumingMemoryBound(to: MIDINotification.self)) }
        }
    }
}
private func tellChange(_ object: Object, _ id: MIDINotificationMessageID) {
    tell(MIDIObjectAddRemoveNotification(
        messageID: id, messageSize: UInt32(MemoryLayout<MIDIObjectAddRemoveNotification>.size), parent: 0, parentType: .other, child: object.ref,
        childType: object.type
    ))
    tell(MIDINotification(messageID: .msgSetupChanged, messageSize: UInt32(MemoryLayout<MIDINotification>.size)))
}

// MARK: - Clients and ports

@discardableResult public func MIDIClientCreate(
    _ name: CFString, _ notifyProc: MIDINotifyProc?, _ notifyRefCon: UnsafeMutableRawPointer?, _ outClient: UnsafeMutablePointer<MIDIClientRef>
) -> OSStatus { MIDIClientCreateWithBlock(name, outClient, notifyProc.map { proc in { proc($0, notifyRefCon) } }) }
@discardableResult public func MIDIClientCreateWithBlock(
    _ name: CFString, _ outClient: UnsafeMutablePointer<MIDIClientRef>, _ notifyBlock: MIDINotifyBlock?
) -> OSStatus {
    let made = make(.client, 0, name)
    made.notify = notifyBlock
    outClient.pointee = made.ref
    return noErr
}
@discardableResult public func MIDIClientDispose(_ client: MIDIClientRef) -> OSStatus {
    guard dispose(client, [.client], kMIDIInvalidClient) == noErr else { return kMIDIInvalidClient }
    for one in objects.values where one.client == client { _ = dispose(one.ref, [one.kind], noErr) }
    return noErr
}

private func create(_ kind: Object.Kind, _ owner: MIDIClientRef, _ name: String, _ reader: Reader?, _ out: UnsafeMutablePointer<MIDIObjectRef>) -> OSStatus {
    guard client(owner) != nil else { return kMIDIInvalidClient }
    let made = make(kind, owner, name)
    made.reader = reader
    if case .words(let version, _) = reader, made.isEndpoint { made.properties[kMIDIPropertyProtocolID] = version.rawValue }
    out.pointee = made.ref
    return noErr
}
@discardableResult public func MIDIInputPortCreate(
    _ client: MIDIClientRef, _ portName: CFString, _ readProc: @escaping MIDIReadProc, _ refCon: UnsafeMutableRawPointer?, _ outPort: UnsafeMutablePointer<MIDIPortRef>
) -> OSStatus { create(.input, client, portName, .bytes { readProc($0, refCon, $1) }, outPort) }
@discardableResult public func MIDIInputPortCreateWithBlock(
    _ client: MIDIClientRef, _ portName: CFString, _ outPort: UnsafeMutablePointer<MIDIPortRef>, _ readBlock: @escaping MIDIReadBlock
) -> OSStatus { create(.input, client, portName, .bytes(readBlock), outPort) }
@discardableResult public func MIDIInputPortCreateWithProtocol(
    _ client: MIDIClientRef, _ portName: CFString, _ protocol: MIDIProtocolID, _ outPort: UnsafeMutablePointer<MIDIPortRef>,
    _ receiveBlock: @escaping MIDIReceiveBlock
) -> OSStatus { create(.input, client, portName, .words(`protocol`, receiveBlock), outPort) }
@discardableResult public func MIDIOutputPortCreate(_ client: MIDIClientRef, _ portName: CFString, _ outPort: UnsafeMutablePointer<MIDIPortRef>) -> OSStatus {
    create(.output, client, portName, nil, outPort)
}
@discardableResult public func MIDIPortDispose(_ port: MIDIPortRef) -> OSStatus { dispose(port, [.input, .output], kMIDIInvalidPort) }

@discardableResult public func MIDIPortConnectSource(_ port: MIDIPortRef, _ source: MIDIEndpointRef, _ connRefCon: UnsafeMutableRawPointer?) -> OSStatus {
    guard let input = objects[port], input.kind == .input else { return kMIDIInvalidPort }
    guard let from = objects[source], from.isEndpoint else { return kMIDIUnknownEndpoint }
    guard from.kind == .source else { return kMIDIWrongEndpointType }
    input.connections.removeAll { $0.source == source }
    input.connections.append((source, connRefCon))
    return noErr
}
@discardableResult public func MIDIPortDisconnectSource(_ port: MIDIPortRef, _ source: MIDIEndpointRef) -> OSStatus {
    guard let input = objects[port], input.kind == .input else { return kMIDIInvalidPort }
    guard input.connections.contains(where: { $0.source == source }) else { return kMIDINoConnection }
    input.connections.removeAll { $0.source == source }
    return noErr
}

// MARK: - Endpoints

@discardableResult public func MIDISourceCreate(_ client: MIDIClientRef, _ name: CFString, _ outSrc: UnsafeMutablePointer<MIDIEndpointRef>) -> OSStatus {
    create(.source, client, name, nil, outSrc)
}
@discardableResult public func MIDISourceCreateWithProtocol(
    _ client: MIDIClientRef, _ name: CFString, _ protocol: MIDIProtocolID, _ outSrc: UnsafeMutablePointer<MIDIEndpointRef>
) -> OSStatus {
    let status = create(.source, client, name, nil, outSrc)
    if status == noErr { objects[outSrc.pointee]?.properties[kMIDIPropertyProtocolID] = `protocol`.rawValue }
    return status
}
@discardableResult public func MIDIDestinationCreate(
    _ client: MIDIClientRef, _ name: CFString, _ readProc: @escaping MIDIReadProc, _ refCon: UnsafeMutableRawPointer?, _ outDest: UnsafeMutablePointer<MIDIEndpointRef>
) -> OSStatus { create(.destination, client, name, .bytes { readProc($0, refCon, $1) }, outDest) }
@discardableResult public func MIDIDestinationCreateWithBlock(
    _ client: MIDIClientRef, _ name: CFString, _ outDest: UnsafeMutablePointer<MIDIEndpointRef>, _ readBlock: @escaping MIDIReadBlock
) -> OSStatus { create(.destination, client, name, .bytes(readBlock), outDest) }
@discardableResult public func MIDIDestinationCreateWithProtocol(
    _ client: MIDIClientRef, _ name: CFString, _ protocol: MIDIProtocolID, _ outDest: UnsafeMutablePointer<MIDIEndpointRef>,
    _ readBlock: @escaping MIDIReceiveBlock
) -> OSStatus { create(.destination, client, name, .words(`protocol`, readBlock), outDest) }
@discardableResult public func MIDIEndpointDispose(_ endpt: MIDIEndpointRef) -> OSStatus { dispose(endpt, [.source, .destination], kMIDIUnknownEndpoint) }

public func MIDIGetNumberOfSources() -> Int { all(.source).count }
public func MIDIGetSource(_ sourceIndex0: Int) -> MIDIEndpointRef {
    let sources = all(.source)
    return sources.indices.contains(sourceIndex0) ? sources[sourceIndex0] : 0
}
public func MIDIGetNumberOfDestinations() -> Int { all(.destination).count }
public func MIDIGetDestination(_ destIndex0: Int) -> MIDIEndpointRef {
    let destinations = all(.destination)
    return destinations.indices.contains(destIndex0) ? destinations[destIndex0] : 0
}

@discardableResult public func MIDIEndpointSetRefCons(_ endpt: MIDIEndpointRef, _ ref1: UnsafeMutableRawPointer?, _ ref2: UnsafeMutableRawPointer?) -> OSStatus {
    guard let endpoint = objects[endpt], endpoint.isEndpoint else { return kMIDIUnknownEndpoint }
    endpoint.refCons = (ref1, ref2)
    return noErr
}
/// An endpoint of an app is a part of no device.
@discardableResult public func MIDIEndpointGetEntity(_ inEndpoint: MIDIEndpointRef, _ outEntity: UnsafeMutablePointer<MIDIEntityRef>?) -> OSStatus {
    outEntity?.pointee = 0
    return objects[inEndpoint]?.isEndpoint == true ? kMIDIObjectNotFound : kMIDIUnknownEndpoint
}

// There are no devices.
public func MIDIGetNumberOfDevices() -> Int { 0 }
public func MIDIGetDevice(_ deviceIndex0: Int) -> MIDIDeviceRef { 0 }
public func MIDIGetNumberOfExternalDevices() -> Int { 0 }
public func MIDIGetExternalDevice(_ deviceIndex0: Int) -> MIDIDeviceRef { 0 }
public func MIDIDeviceGetNumberOfEntities(_ device: MIDIDeviceRef) -> Int { 0 }
public func MIDIDeviceGetEntity(_ device: MIDIDeviceRef, _ entityIndex0: Int) -> MIDIEntityRef { 0 }
public func MIDIEntityGetNumberOfSources(_ entity: MIDIEntityRef) -> Int { 0 }
public func MIDIEntityGetSource(_ entity: MIDIEntityRef, _ sourceIndex0: Int) -> MIDIEndpointRef { 0 }
public func MIDIEntityGetNumberOfDestinations(_ entity: MIDIEntityRef) -> Int { 0 }
public func MIDIEntityGetDestination(_ entity: MIDIEntityRef, _ destIndex0: Int) -> MIDIEndpointRef { 0 }
@discardableResult public func MIDIEntityGetDevice(_ inEntity: MIDIEntityRef, _ outDevice: UnsafeMutablePointer<MIDIDeviceRef>?) -> OSStatus {
    outDevice?.pointee = 0
    return kMIDIObjectNotFound
}

// MARK: - Sending

private typealias Packet = (time: MIDITimeStamp, words: [UInt32], bytes: [UInt8])

private func copy(_ list: UnsafePointer<MIDIPacketList>, _ sender: MIDIObjectRef) -> [Packet] {
    guard let sender = objects[sender] else { return [] }
    return list.unsafeSequence().map { packet in
        let bytes = Array(packet.bytes())
        return (packet.pointee.timeStamp, sender.bytes.read(bytes), bytes)
    }
}
private func copy(_ list: UnsafePointer<MIDIEventList>) -> [Packet] {
    list.unsafeSequence().map { packet in
        let words = Array(packet.words())
        return (packet.pointee.timeStamp, words, messages(words).flatMap(bytes))
    }
}

/// Hands over what was sent, each packet at its time.
private func deliver(_ packets: [Packet], to reader: Reader, _ refCon: UnsafeMutableRawPointer?) {
    let now = mach_absolute_time()
    let later = packets.filter { $0.time > now }
    for packet in later {
        nonisolated(unsafe) let (reader, refCon) = (reader, refCon)
        DispatchQueue.main.asyncAfter(deadline: .now() + Double(packet.time - now) / 1_000_000_000) { hand([packet], to: reader, refCon) }
    }
    let current = packets.filter { $0.time <= now }
    nonisolated(unsafe) let (reader, refCon) = (reader, refCon)
    if !current.isEmpty { DispatchQueue.main.async { hand(current, to: reader, refCon) } }
}
private func hand(_ packets: [Packet], to reader: Reader, _ refCon: UnsafeMutableRawPointer?) {
    let now = mach_absolute_time()
    switch reader {
    case .bytes(let block):
        // A packet that came as words can have nothing in it that bytes can say.
        let packets = packets.filter { !$0.bytes.isEmpty }
        guard !packets.isEmpty else { return }
        let list = MIDIPacketList.Builder(byteSize: 4 + packets.reduce(0) { $0 + 14 + $1.bytes.count })
        for packet in packets { list.append(timestamp: packet.time == 0 ? now : packet.time, data: packet.bytes) }
        list.withUnsafePointer { block($0, refCon) }
    case .words(let version, let block):
        let packets = packets.map { ($0.time, messages($0.words).flatMap(version == ._1_0 ? asFirst : asSecond)) }.filter { !$0.1.isEmpty }
        guard !packets.isEmpty else { return }
        let list = MIDIEventList.Builder(inProtocol: version, wordSize: 2 + packets.reduce(0) { $0 + ($1.1.count / 60 + 1) * 3 + $1.1.count })
        for (time, words) in packets {
            // No message is cut in two, and 60 is a multiple of every size but three.
            var part: [UInt32] = []
            for message in messages(words) {
                if part.count + message.count > 60 {
                    list.append(timestamp: time == 0 ? now : time, words: part)
                    part = []
                }
                part += message
            }
            list.append(timestamp: time == 0 ? now : time, words: part)
        }
        list.withUnsafePointer { block($0, refCon) }
    }
}
private func send(_ packets: [Packet], _ port: MIDIPortRef, _ dest: MIDIEndpointRef) -> OSStatus {
    guard objects[port]?.kind == .output else { return kMIDIInvalidPort }
    guard let destination = objects[dest], destination.isEndpoint else { return kMIDIUnknownEndpoint }
    guard destination.kind == .destination else { return kMIDIWrongEndpointType }
    if let reader = destination.reader { deliver(packets, to: reader, destination.refCons.0) }
    return noErr
}
private func receive(_ packets: [Packet], _ src: MIDIEndpointRef) -> OSStatus {
    guard let source = objects[src], source.isEndpoint else { return kMIDIUnknownEndpoint }
    guard source.kind == .source else { return kMIDIWrongEndpointType }
    for port in order.compactMap({ objects[$0] }) {
        guard let reader = port.reader, let connection = port.connections.first(where: { $0.source == src }) else { continue }
        deliver(packets, to: reader, connection.refCon)
    }
    return noErr
}
@discardableResult public func MIDISend(_ port: MIDIPortRef, _ dest: MIDIEndpointRef, _ pktlist: UnsafePointer<MIDIPacketList>) -> OSStatus {
    send(copy(pktlist, port), port, dest)
}
@discardableResult public func MIDISendEventList(_ port: MIDIPortRef, _ dest: MIDIEndpointRef, _ evtlist: UnsafePointer<MIDIEventList>) -> OSStatus {
    send(copy(evtlist), port, dest)
}
@discardableResult public func MIDIReceived(_ src: MIDIEndpointRef, _ pktlist: UnsafePointer<MIDIPacketList>) -> OSStatus { receive(copy(pktlist, src), src) }
@discardableResult public func MIDIReceivedEventList(_ src: MIDIEndpointRef, _ evtlist: UnsafePointer<MIDIEventList>) -> OSStatus { receive(copy(evtlist), src) }
@discardableResult public func MIDIFlushOutput(_ dest: MIDIEndpointRef) -> OSStatus { noErr }
@discardableResult public func MIDIRestart() -> OSStatus { noErr }

// MARK: - Properties

private func get<Value>(_ obj: MIDIObjectRef, _ name: String, _ type: Value.Type, _ give: (Value) -> Void) -> OSStatus {
    guard let object = objects[obj] else { return kMIDIObjectNotFound }
    guard let value = object.properties[name] else { return kMIDIUnknownProperty }
    guard let value = value as? Value else { return kMIDIWrongPropertyType }
    give(value)
    return noErr
}
private func set(_ obj: MIDIObjectRef, _ name: String, _ value: Any?) -> OSStatus {
    guard let object = objects[obj] else { return kMIDIObjectNotFound }
    if name == kMIDIPropertyUniqueID, let id = value as? Int32, objects.values.contains(where: { $0 !== object && $0.properties[name] as? Int32 == id }) {
        return kMIDIIDNotUnique
    }
    object.properties[name] = value
    if name == kMIDIPropertyName { object.properties[kMIDIPropertyDisplayName] = value }
    if object.isEndpoint {
        tell(MIDIObjectPropertyChangeNotification(
            messageID: .msgPropertyChanged, messageSize: UInt32(MemoryLayout<MIDIObjectPropertyChangeNotification>.size), object: obj,
            objectType: object.type, propertyName: Unmanaged(value: name as AnyObject)
        ))
    }
    return noErr
}
@discardableResult public func MIDIObjectGetIntegerProperty(_ obj: MIDIObjectRef, _ propertyID: CFString, _ outValue: UnsafeMutablePointer<Int32>) -> OSStatus {
    get(obj, propertyID, Int32.self) { outValue.pointee = $0 }
}
@discardableResult public func MIDIObjectSetIntegerProperty(_ obj: MIDIObjectRef, _ propertyID: CFString, _ value: Int32) -> OSStatus { set(obj, propertyID, value) }
@discardableResult public func MIDIObjectGetStringProperty(
    _ obj: MIDIObjectRef, _ propertyID: CFString, _ str: UnsafeMutablePointer<Unmanaged<AnyObject>?>
) -> OSStatus { get(obj, propertyID, String.self) { str.pointee = Unmanaged(value: $0 as AnyObject) } }
@discardableResult public func MIDIObjectSetStringProperty(_ obj: MIDIObjectRef, _ propertyID: CFString, _ str: CFString) -> OSStatus { set(obj, propertyID, str) }
@discardableResult public func MIDIObjectGetDataProperty(
    _ obj: MIDIObjectRef, _ propertyID: CFString, _ outData: UnsafeMutablePointer<Unmanaged<CFData>?>
) -> OSStatus { get(obj, propertyID, Data.self) { outData.pointee = Unmanaged(value: $0) } }
@discardableResult public func MIDIObjectSetDataProperty(_ obj: MIDIObjectRef, _ propertyID: CFString, _ data: CFData) -> OSStatus { set(obj, propertyID, data) }
@discardableResult public func MIDIObjectGetDictionaryProperty(
    _ obj: MIDIObjectRef, _ propertyID: CFString, _ outDict: UnsafeMutablePointer<Unmanaged<CFDictionary>?>
) -> OSStatus { get(obj, propertyID, [String: Any].self) { outDict.pointee = Unmanaged(value: $0) } }
@discardableResult public func MIDIObjectSetDictionaryProperty(_ obj: MIDIObjectRef, _ propertyID: CFString, _ dict: CFDictionary) -> OSStatus {
    set(obj, propertyID, dict)
}
@discardableResult public func MIDIObjectGetProperties(_ obj: MIDIObjectRef, _ outProperties: UnsafeMutablePointer<Unmanaged<CFDictionary>?>, _ deep: Bool) -> OSStatus {
    guard let object = objects[obj] else { return kMIDIObjectNotFound }
    outProperties.pointee = Unmanaged(value: object.properties)
    return noErr
}
@discardableResult public func MIDIObjectRemoveProperty(_ obj: MIDIObjectRef, _ propertyID: CFString) -> OSStatus {
    guard let object = objects[obj] else { return kMIDIObjectNotFound }
    return object.properties[propertyID] == nil ? kMIDIUnknownProperty : set(obj, propertyID, nil)
}
@discardableResult public func MIDIObjectFindByUniqueID(
    _ inUniqueID: MIDIUniqueID, _ outObject: UnsafeMutablePointer<MIDIObjectRef>?, _ outObjectType: UnsafeMutablePointer<MIDIObjectType>?
) -> OSStatus {
    guard let found = objects.values.first(where: { $0.properties[kMIDIPropertyUniqueID] as? Int32 == inUniqueID }) else { return kMIDIObjectNotFound }
    outObject?.pointee = found.ref
    outObjectType?.pointee = found.type
    return noErr
}

// MARK: - The network

public let MIDINetworkBonjourServiceType = "_apple-midi._udp"
public let MIDINetworkNotificationContactsDidChange = "MIDINetworkNotificationContactsDidChange"
public let MIDINetworkNotificationSessionDidChange = "MIDINetworkNotificationSessionDidChange"

public enum MIDINetworkConnectionPolicy: UInt, Sendable { case noOne = 0, hostsInContactList, anyone }

open class MIDINetworkHost: NSObject, @unchecked Sendable {
    public let name: String, address: String, port: Int, netServiceName: String?, netServiceDomain: String?
    private init(_ name: String, _ address: String, _ port: Int, _ service: String?, _ domain: String?) {
        (self.name, self.address, self.port, netServiceName, netServiceDomain) = (name, address, port, service, domain)
        super.init()
    }
    public convenience init(name: String, address: String, port: Int) { self.init(name, address, port, nil, nil) }
    public convenience init(name: String, netServiceName: String, netServiceDomain: String) { self.init(name, "", 0, netServiceName, netServiceDomain) }
    open func hasSameAddress(as other: MIDINetworkHost) -> Bool {
        address == other.address && port == other.port && netServiceName == other.netServiceName && netServiceDomain == other.netServiceDomain
    }
}
open class MIDINetworkConnection: NSObject, @unchecked Sendable {
    public let host: MIDINetworkHost
    public init(host: MIDINetworkHost) {
        self.host = host
        super.init()
    }
}
/// It can be switched on, but no page can open it to the network.
open class MIDINetworkSession: NSObject, @unchecked Sendable {
    private static let one = MIDINetworkSession()
    private var known: Set<MIDINetworkHost> = []
    override init() { super.init() }
    open class func `default`() -> MIDINetworkSession { one }
    open var isEnabled = false
    open var connectionPolicy = MIDINetworkConnectionPolicy.noOne
    open var networkPort: Int { 0 }
    open var networkName: String { "iPhone" }
    open var localName: String { "Session 1" }
    open func contacts() -> Set<MIDINetworkHost> { known }
    @discardableResult open func addContact(_ contact: MIDINetworkHost) -> Bool { known.insert(contact).inserted }
    @discardableResult open func removeContact(_ contact: MIDINetworkHost) -> Bool { known.remove(contact) != nil }
    open func connections() -> Set<MIDINetworkConnection> { [] }
    @discardableResult open func addConnection(_ connection: MIDINetworkConnection) -> Bool { false }
    @discardableResult open func removeConnection(_ connection: MIDINetworkConnection) -> Bool { false }
    open func sourceEndpoint() -> MIDIEndpointRef { 0 }
    open func destinationEndpoint() -> MIDIEndpointRef { 0 }
}

import Metal

open class MPSMatrixDescriptor: NSObject {
    open var rows: Int
    open var columns: Int
    open var rowBytes: Int
    open var dataType: MPSDataType
    public let matrices: Int
    public let matrixBytes: Int

    public init(rows: Int, columns: Int, matrices: Int, rowBytes: Int, matrixBytes: Int, dataType: MPSDataType) {
        self.rows = rows
        self.columns = columns
        self.matrices = matrices
        self.rowBytes = rowBytes
        self.matrixBytes = matrixBytes
        self.dataType = dataType
        super.init()
    }
    public convenience init(rows: Int, columns: Int, rowBytes: Int, dataType: MPSDataType) {
        self.init(rows: rows, columns: columns, matrices: 1, rowBytes: rowBytes, matrixBytes: rows * rowBytes, dataType: dataType)
    }
    public convenience init(dimensions rows: Int, columns: Int, rowBytes: Int, dataType: MPSDataType) {
        self.init(rows: rows, columns: columns, rowBytes: rowBytes, dataType: dataType)
    }
    /// The size of a row that starts where a graphics processor reads fast.
    open class func rowBytes(forColumns columns: Int, dataType: MPSDataType) -> Int { ((columns * dataType.bits + 7) / 8 + 15) / 16 * 16 }
    open class func rowBytes(fromColumns columns: Int, dataType: MPSDataType) -> Int { rowBytes(forColumns: columns, dataType: dataType) }
}

open class MPSVectorDescriptor: NSObject {
    open var length: Int
    open var dataType: MPSDataType
    public let vectors: Int
    public let vectorBytes: Int

    public init(length: Int, vectors: Int, vectorBytes: Int, dataType: MPSDataType) {
        self.length = length
        self.vectors = vectors
        self.vectorBytes = vectorBytes
        self.dataType = dataType
        super.init()
    }
    public convenience init(length: Int, dataType: MPSDataType) {
        self.init(length: length, vectors: 1, vectorBytes: length * dataType.bits / 8, dataType: dataType)
    }
    open class func vectorBytes(forLength length: Int, dataType: MPSDataType) -> Int { MPSMatrixDescriptor.rowBytes(forColumns: length, dataType: dataType) }
}

open class MPSMatrix: NSObject {
    public let device: any MTLDevice
    public let data: any MTLBuffer
    public let offset: Int
    public let rows: Int
    public let columns: Int
    public let matrices: Int
    public let rowBytes: Int
    public let matrixBytes: Int
    public let dataType: MPSDataType

    public init(buffer: any MTLBuffer, offset: Int, descriptor: MPSMatrixDescriptor) {
        device = buffer.device
        data = buffer
        self.offset = offset
        rows = descriptor.rows
        columns = descriptor.columns
        matrices = descriptor.matrices
        rowBytes = descriptor.rowBytes
        matrixBytes = descriptor.matrixBytes
        dataType = descriptor.dataType
        super.init()
    }
    public convenience init(buffer: any MTLBuffer, descriptor: MPSMatrixDescriptor) { self.init(buffer: buffer, offset: 0, descriptor: descriptor) }
    public convenience init(device: any MTLDevice, descriptor: MPSMatrixDescriptor) {
        self.init(buffer: device.makeBuffer(length: descriptor.matrices * descriptor.matrixBytes, options: [])!, descriptor: descriptor)
    }
    open func resourceSize() -> Int { data.allocatedSize }
    open func synchronize(on commandBuffer: any MTLCommandBuffer) {}
}

open class MPSVector: NSObject {
    public let device: any MTLDevice
    public let data: any MTLBuffer
    public let offset: Int
    public let length: Int
    public let vectors: Int
    public let vectorBytes: Int
    public let dataType: MPSDataType

    public init(buffer: any MTLBuffer, offset: Int, descriptor: MPSVectorDescriptor) {
        device = buffer.device
        data = buffer
        self.offset = offset
        length = descriptor.length
        vectors = descriptor.vectors
        vectorBytes = descriptor.vectorBytes
        dataType = descriptor.dataType
        super.init()
    }
    public convenience init(buffer: any MTLBuffer, descriptor: MPSVectorDescriptor) { self.init(buffer: buffer, offset: 0, descriptor: descriptor) }
    public convenience init(device: any MTLDevice, descriptor: MPSVectorDescriptor) {
        self.init(buffer: device.makeBuffer(length: descriptor.vectors * descriptor.vectorBytes, options: [])!, descriptor: descriptor)
    }
    open func resourceSize() -> Int { data.allocatedSize }
    open func synchronize(on commandBuffer: any MTLCommandBuffer) {}
}

open class MPSMatrixMultiplication: MPSKernel {
    open var resultMatrixOrigin = MTLOrigin(x: 0, y: 0, z: 0)
    open var leftMatrixOrigin = MTLOrigin(x: 0, y: 0, z: 0)
    open var rightMatrixOrigin = MTLOrigin(x: 0, y: 0, z: 0)
    open var batchStart = 0
    open var batchSize = Int.max
    public init(
        device: any MTLDevice, transposeLeft: Bool, transposeRight: Bool, resultRows: Int, resultColumns: Int, interiorColumns: Int, alpha: Double, beta: Double
    ) { super.init(device: device) }
    public init(device: any MTLDevice, resultRows: Int, resultColumns: Int, interiorColumns: Int) { super.init(device: device) }
    open func encode(commandBuffer: any MTLCommandBuffer, leftMatrix: MPSMatrix, rightMatrix: MPSMatrix, resultMatrix: MPSMatrix) {}
}

open class MPSMatrixUnaryKernel: MPSKernel {
    open var sourceMatrixOrigin = MTLOrigin(x: 0, y: 0, z: 0)
    open var resultMatrixOrigin = MTLOrigin(x: 0, y: 0, z: 0)
    open var batchStart = 0
    open var batchSize = Int.max
}

open class MPSMatrixBinaryKernel: MPSKernel {
    open var primarySourceMatrixOrigin = MTLOrigin(x: 0, y: 0, z: 0)
    open var secondarySourceMatrixOrigin = MTLOrigin(x: 0, y: 0, z: 0)
    open var resultMatrixOrigin = MTLOrigin(x: 0, y: 0, z: 0)
    open var batchStart = 0
    open var batchSize = Int.max
}

open class MPSMatrixVectorMultiplication: MPSMatrixBinaryKernel {
    public init(device: any MTLDevice, transpose: Bool, rows: Int, columns: Int, alpha: Double, beta: Double) { super.init(device: device) }
    public init(device: any MTLDevice, rows: Int, columns: Int) { super.init(device: device) }
    open func encode(commandBuffer: any MTLCommandBuffer, inputMatrix: MPSMatrix, inputVector: MPSVector, resultVector: MPSVector) {}
}

open class MPSMatrixSoftMax: MPSMatrixUnaryKernel {
    open var sourceRows = Int.max
    open var sourceColumns = Int.max
    open func encode(commandBuffer: any MTLCommandBuffer, inputMatrix: MPSMatrix, resultMatrix: MPSMatrix) {}
}

open class MPSMatrixFindTopK: MPSMatrixUnaryKernel {
    open var sourceRows = Int.max
    open var sourceColumns = Int.max
    open var indexOffset = 0
    open var numberOfTopKValues: Int
    public init(device: any MTLDevice, numberOfTopKValues: Int) {
        self.numberOfTopKValues = numberOfTopKValues
        super.init(device: device)
    }
    open func encode(commandBuffer: any MTLCommandBuffer, inputMatrix: MPSMatrix, resultIndexMatrix: MPSMatrix, resultValueMatrix: MPSMatrix) {}
}

open class MPSMatrixDecompositionCholesky: MPSMatrixUnaryKernel {
    public init(device: any MTLDevice, lower: Bool, order: Int) { super.init(device: device) }
    open func encode(commandBuffer: any MTLCommandBuffer, sourceMatrix: MPSMatrix, resultMatrix: MPSMatrix, status: (any MTLBuffer)?) {}
}

open class MPSMatrixSolveCholesky: MPSMatrixBinaryKernel {
    public init(device: any MTLDevice, upper: Bool, order: Int, numberOfRightHandSides: Int) { super.init(device: device) }
    open func encode(commandBuffer: any MTLCommandBuffer, sourceMatrix: MPSMatrix, rightHandSideMatrix: MPSMatrix, solutionMatrix: MPSMatrix) {}
}

// MARK: - Arrays with many dimensions

/// The first dimension is the one whose values are next to each other, so a shape is the sizes the other way round.
open class MPSNDArrayDescriptor: NSObject, _FieldCopying {
    open var dataType: MPSDataType
    open var preferPackedRows = false
    private var sizes: [Int]
    open var numberOfDimensions: Int {
        get { sizes.count }
        set { sizes = Array((sizes + Array(repeating: 1, count: 16)).prefix(max(0, min(newValue, 16)))) }
    }

    public init(dataType: MPSDataType, shape: [NSNumber]) {
        self.dataType = dataType
        sizes = shape.reversed().map(\.intValue)
        super.init()
    }
    public init(dataType: MPSDataType, dimensionCount numberOfDimensions: Int, dimensionSizes: UnsafeMutablePointer<Int>) {
        self.dataType = dataType
        sizes = (0..<max(0, numberOfDimensions)).map { dimensionSizes[$0] }
        super.init()
    }
    open func length(ofDimension dimensionIndex: Int) -> Int { sizes.indices.contains(dimensionIndex) ? sizes[dimensionIndex] : 1 }
    open func getShape() -> [NSNumber] { sizes.reversed().map { NSNumber(value: $0) } }
    open func reshape(withShape shape: [NSNumber]) { sizes = shape.reversed().map(\.intValue) }
    open func transposeDimension(_ dimensionIndex: Int, withDimension dimensionIndex2: Int) {
        guard sizes.indices.contains(dimensionIndex), sizes.indices.contains(dimensionIndex2) else { return }
        sizes.swapAt(dimensionIndex, dimensionIndex2)
    }
}

open class MPSNDArray: NSObject {
    open var label: String?
    public let device: any MTLDevice
    private let kept: MPSNDArrayDescriptor
    open var dataType: MPSDataType { kept.dataType }
    open var dataTypeSize: Int { kept.dataType.bits / 8 }
    open var numberOfDimensions: Int { kept.numberOfDimensions }
    open var parent: MPSNDArray? { nil }

    public init(device: any MTLDevice, descriptor: MPSNDArrayDescriptor) {
        self.device = device
        kept = descriptor
        super.init()
    }
    public convenience init(device: any MTLDevice, scalar value: Double) {
        self.init(device: device, descriptor: MPSNDArrayDescriptor(dataType: .float32, shape: [1]))
    }
    open func descriptor() -> MPSNDArrayDescriptor { kept }
    open func length(ofDimension dimensionIndex: Int) -> Int { kept.length(ofDimension: dimensionIndex) }
    open func readBytes(_ buffer: UnsafeMutableRawPointer, strideBytes strideBytesPerDimension: UnsafeMutablePointer<Int>?) {}
    open func writeBytes(_ buffer: UnsafeMutableRawPointer, strideBytes strideBytesPerDimension: UnsafeMutablePointer<Int>?) {}
    open func resourceSize() -> Int { 0 }
    open func synchronize(on commandBuffer: any MTLCommandBuffer) {}
}

import UIKit

// MARK: One of some rows

public typealias ActionStringDoneBlock = (ActionSheetStringPicker?, Int, Any?) -> Void
public typealias ActionStringCancelBlock = (ActionSheetStringPicker?) -> Void

@preconcurrency @MainActor
open class ActionSheetStringPicker: AbstractActionSheetPicker, UIPickerViewDelegate, UIPickerViewDataSource {
    open var onActionSheetDone: ActionStringDoneBlock!
    open var onActionSheetCancel: ActionStringCancelBlock!
    private let rows: [Any]
    private var selected: Int

    public init!(title: String!, rows data: [Any]!, initialSelection index: Int, target: Any!, successAction: Selector!, cancelAction cancelActionOrNil: Selector!, origin: Any!) {
        rows = data ?? []
        selected = index
        super.init(target: target, successAction: successAction, cancelAction: cancelActionOrNil, origin: origin)
        self.title = title
    }

    public convenience init!(title: String!, rows strings: [Any]!, initialSelection index: Int, doneBlock: ActionStringDoneBlock!, cancel cancelBlockOrNil: ActionStringCancelBlock!, origin: Any!) {
        self.init(title: title, rows: strings, initialSelection: index, target: nil, successAction: nil, cancelAction: nil, origin: origin)
        onActionSheetDone = doneBlock
        onActionSheetCancel = cancelBlockOrNil
    }

    @discardableResult
    open class func show(withTitle title: String!, rows data: [Any]!, initialSelection index: Int, target: Any!, successAction: Selector!, cancelAction cancelActionOrNil: Selector!, origin: Any!) -> ActionSheetStringPicker! {
        let picker = ActionSheetStringPicker(title: title, rows: data, initialSelection: index, target: target, successAction: successAction, cancelAction: cancelActionOrNil, origin: origin)
        picker?.show()
        return picker
    }

    @discardableResult
    open class func show(withTitle title: String!, rows strings: [Any]!, initialSelection index: Int, doneBlock: ActionStringDoneBlock!, cancel cancelBlock: ActionStringCancelBlock!, origin: Any!) -> ActionSheetStringPicker! {
        let picker = ActionSheetStringPicker(title: title, rows: strings, initialSelection: index, doneBlock: doneBlock, cancel: cancelBlock, origin: origin)
        picker?.show()
        return picker
    }

    open override func configuredPickerView() -> UIView! {
        let wheel = UIPickerView()
        wheel.dataSource = self
        wheel.delegate = self
        if rows.indices.contains(selected) { wheel.selectRow(selected, inComponent: 0, animated: false) } else { selected = 0 }
        return wheel
    }

    override func select(_ value: Any?) {
        guard let row = value as? Int ?? (value as? NSNumber)?.intValue, rows.indices.contains(row) else { return }
        selected = row
        (pickerView as? UIPickerView)?.selectRow(row, inComponent: 0, animated: true)
    }

    open override func notifyTarget(_ target: Any!, didSucceedWithAction successAction: Selector!, origin: Any!) {
        if let onActionSheetDone { return onActionSheetDone(self, rows.isEmpty ? -1 : selected, rows.isEmpty ? nil : rows[selected]) }
        if let target, let successAction { successAction._send(to: target as AnyObject, passing: NSNumber(value: selected), and: origin) }
    }

    open override func notifyTarget(_ target: Any!, didCancelWithAction cancelAction: Selector!, origin: Any!) {
        if let onActionSheetCancel { return onActionSheetCancel(self) }
        super.notifyTarget(target, didCancelWithAction: cancelAction, origin: origin)
    }

    open func numberOfComponents(in pickerView: UIPickerView) -> Int { 1 }
    open func pickerView(_ pickerView: UIPickerView, numberOfRowsInComponent component: Int) -> Int { rows.count }
    open func pickerView(_ pickerView: UIPickerView, attributedTitleForRow row: Int, forComponent component: Int) -> NSAttributedString? { text(rows[row]) }
    open func pickerView(_ pickerView: UIPickerView, didSelectRow row: Int, inComponent component: Int) { selected = row }
}

// MARK: One of each wheel

public typealias ActionMultipleStringDoneBlock = (ActionSheetMultipleStringPicker?, [Any]?, Any?) -> Void
public typealias ActionMultipleStringCancelBlock = (ActionSheetMultipleStringPicker?) -> Void

@preconcurrency @MainActor
open class ActionSheetMultipleStringPicker: AbstractActionSheetPicker, UIPickerViewDelegate, UIPickerViewDataSource {
    open var onActionSheetDone: ActionMultipleStringDoneBlock!
    open var onActionSheetCancel: ActionMultipleStringCancelBlock!
    private let wheels: [[Any]]
    private var selected: [Int]

    public init!(title: String!, rows data: [Any]!, initialSelection indexes: [Any]!, target: Any!, successAction: Selector!, cancelAction cancelActionOrNil: Selector!, origin: Any!) {
        wheels = (data ?? []).map { $0 as? [Any] ?? [] }
        let given = (indexes ?? []).map { $0 as? Int ?? ($0 as? NSNumber)?.intValue ?? 0 }
        selected = wheels.enumerated().map { place, rows in given.indices.contains(place) && rows.indices.contains(given[place]) ? given[place] : 0 }
        super.init(target: target, successAction: successAction, cancelAction: cancelActionOrNil, origin: origin)
        self.title = title
    }

    public convenience init!(title: String!, rows strings: [Any]!, initialSelection indexes: [Any]!, doneBlock: ActionMultipleStringDoneBlock!, cancel cancelBlockOrNil: ActionMultipleStringCancelBlock!, origin: Any!) {
        self.init(title: title, rows: strings, initialSelection: indexes, target: nil, successAction: nil, cancelAction: nil, origin: origin)
        onActionSheetDone = doneBlock
        onActionSheetCancel = cancelBlockOrNil
    }

    @discardableResult
    open class func show(withTitle title: String!, rows data: [Any]!, initialSelection indexes: [Any]!, target: Any!, successAction: Selector!, cancelAction cancelActionOrNil: Selector!, origin: Any!) -> ActionSheetMultipleStringPicker! {
        let picker = ActionSheetMultipleStringPicker(title: title, rows: data, initialSelection: indexes, target: target, successAction: successAction, cancelAction: cancelActionOrNil, origin: origin)
        picker?.show()
        return picker
    }

    @discardableResult
    open class func show(withTitle title: String!, rows strings: [Any]!, initialSelection indexes: [Any]!, doneBlock: ActionMultipleStringDoneBlock!, cancel cancelBlock: ActionMultipleStringCancelBlock!, origin: Any!) -> ActionSheetMultipleStringPicker! {
        let picker = ActionSheetMultipleStringPicker(title: title, rows: strings, initialSelection: indexes, doneBlock: doneBlock, cancel: cancelBlock, origin: origin)
        picker?.show()
        return picker
    }

    open override func configuredPickerView() -> UIView! {
        let view = UIPickerView()
        view.dataSource = self
        view.delegate = self
        for (place, row) in selected.enumerated() where !wheels[place].isEmpty { view.selectRow(row, inComponent: place, animated: false) }
        return view
    }

    private var values: [Any] { zip(wheels, selected).compactMap { rows, row in rows.isEmpty ? nil : rows[row] } }

    open override func notifyTarget(_ target: Any!, didSucceedWithAction successAction: Selector!, origin: Any!) {
        if let onActionSheetDone { return onActionSheetDone(self, selected, values) }
        if let target, let successAction { successAction._send(to: target as AnyObject, passing: values, and: origin) }
    }

    open override func notifyTarget(_ target: Any!, didCancelWithAction cancelAction: Selector!, origin: Any!) {
        if let onActionSheetCancel { return onActionSheetCancel(self) }
        super.notifyTarget(target, didCancelWithAction: cancelAction, origin: origin)
    }

    open func numberOfComponents(in pickerView: UIPickerView) -> Int { wheels.count }
    open func pickerView(_ pickerView: UIPickerView, numberOfRowsInComponent component: Int) -> Int { wheels[component].count }
    open func pickerView(_ pickerView: UIPickerView, attributedTitleForRow row: Int, forComponent component: Int) -> NSAttributedString? { text(wheels[component][row]) }
    open func pickerView(_ pickerView: UIPickerView, didSelectRow row: Int, inComponent component: Int) { selected[component] = row }
}

// MARK: A date

public typealias ActionDateDoneBlock = (ActionSheetDatePicker?, Any?, Any?) -> Void
public typealias ActionDateCancelBlock = (ActionSheetDatePicker?) -> Void

@preconcurrency @MainActor
open class ActionSheetDatePicker: AbstractActionSheetPicker {
    open var minimumDate: Date!
    open var maximumDate: Date!
    open var minuteInterval = 0
    open var locale: Locale!
    open var calendar: Calendar!
    open var timeZone: TimeZone!
    open var countDownDuration: TimeInterval = 0
    open var datePickerStyle = UIDatePickerStyle.wheels
    open var onActionSheetDone: ActionDateDoneBlock!
    open var onActionSheetCancel: ActionDateCancelBlock!
    private let mode: UIDatePicker.Mode
    private var selected: Date

    public init!(title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, minimumDate: Date!, maximumDate: Date!, target: Any!, action: Selector!, cancelAction: Selector!, origin: Any!) {
        mode = datePickerMode
        selected = selectedDate ?? Date()
        super.init(target: target, successAction: action, cancelAction: cancelAction, origin: origin)
        self.title = title
        self.minimumDate = minimumDate
        self.maximumDate = maximumDate
    }

    public convenience init!(title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, target: Any!, action: Selector!, origin: Any!) {
        self.init(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, minimumDate: nil, maximumDate: nil, target: target, action: action, cancelAction: nil, origin: origin)
    }

    public convenience init!(title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, minimumDate: Date!, maximumDate: Date!, target: Any!, action: Selector!, origin: Any!) {
        self.init(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, minimumDate: minimumDate, maximumDate: maximumDate, target: target, action: action, cancelAction: nil, origin: origin)
    }

    public convenience init!(title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, target: Any!, action: Selector!, origin: Any!, cancelAction: Selector!) {
        self.init(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, minimumDate: nil, maximumDate: nil, target: target, action: action, cancelAction: cancelAction, origin: origin)
    }

    public convenience init!(title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, doneBlock: ActionDateDoneBlock!, cancel cancelBlock: ActionDateCancelBlock!, origin view: UIView!) {
        self.init(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, minimumDate: nil, maximumDate: nil, target: nil, action: nil, cancelAction: nil, origin: view)
        onActionSheetDone = doneBlock
        onActionSheetCancel = cancelBlock
    }

    private class func shown(_ picker: ActionSheetDatePicker?) -> ActionSheetDatePicker? {
        picker?.show()
        return picker
    }

    @discardableResult
    open class func show(withTitle title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, target: Any!, action: Selector!, origin: Any!) -> ActionSheetDatePicker! {
        shown(ActionSheetDatePicker(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, target: target, action: action, origin: origin))
    }

    @discardableResult
    open class func show(withTitle title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, target: Any!, action: Selector!, origin: Any!, cancelAction: Selector!) -> ActionSheetDatePicker! {
        shown(ActionSheetDatePicker(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, target: target, action: action, origin: origin, cancelAction: cancelAction))
    }

    @discardableResult
    open class func show(withTitle title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, minimumDate: Date!, maximumDate: Date!, target: Any!, action: Selector!, origin: Any!) -> ActionSheetDatePicker! {
        shown(ActionSheetDatePicker(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, minimumDate: minimumDate, maximumDate: maximumDate, target: target, action: action, origin: origin))
    }

    @discardableResult
    open class func show(withTitle title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, doneBlock: ActionDateDoneBlock!, cancel cancelBlock: ActionDateCancelBlock!, origin view: UIView!) -> ActionSheetDatePicker! {
        shown(ActionSheetDatePicker(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, doneBlock: doneBlock, cancel: cancelBlock, origin: view))
    }

    @discardableResult
    open class func show(withTitle title: String!, datePickerMode: UIDatePicker.Mode, selectedDate: Date!, minimumDate: Date!, maximumDate: Date!, doneBlock: ActionDateDoneBlock!, cancel cancelBlock: ActionDateCancelBlock!, origin view: UIView!) -> ActionSheetDatePicker! {
        let picker = ActionSheetDatePicker(title: title, datePickerMode: datePickerMode, selectedDate: selectedDate, doneBlock: doneBlock, cancel: cancelBlock, origin: view)
        picker?.minimumDate = minimumDate
        picker?.maximumDate = maximumDate
        return shown(picker)
    }

    open override func configuredPickerView() -> UIView! {
        let wheel = UIDatePicker()
        wheel.datePickerMode = mode
        wheel.preferredDatePickerStyle = datePickerStyle
        wheel.minimumDate = minimumDate
        wheel.maximumDate = maximumDate
        if minuteInterval > 0 { wheel.minuteInterval = minuteInterval }
        if let locale { wheel.locale = locale }
        if let calendar { wheel.calendar = calendar }
        if let timeZone { wheel.timeZone = timeZone }
        if mode == .countDownTimer { wheel.countDownDuration = countDownDuration } else { wheel.date = selected }
        wheel.addTarget(nil, action: { [weak self, weak wheel] _ in if let wheel { self?.eventForDatePicker(wheel) } }, for: .valueChanged)
        return wheel
    }

    open func eventForDatePicker(_ sender: Any!) {
        guard let wheel = sender as? UIDatePicker else { return }
        selected = wheel.date
        countDownDuration = wheel.countDownDuration
    }

    open func getHeight() -> CGFloat { 216 }

    override func select(_ value: Any?) {
        guard let wheel = pickerView as? UIDatePicker, let date = value as? Date else { return }
        wheel.setDate(date, animated: true)
        selected = date
    }

    open override func notifyTarget(_ target: Any!, didSucceedWithAction successAction: Selector!, origin: Any!) {
        let value: Any = mode == .countDownTimer ? NSNumber(value: countDownDuration) : selected
        if let onActionSheetDone { return onActionSheetDone(self, value, origin) }
        if let target, let successAction { successAction._send(to: target as AnyObject, passing: value, and: origin) }
    }

    open override func notifyTarget(_ target: Any!, didCancelWithAction cancelAction: Selector!, origin: Any!) {
        if let onActionSheetCancel { return onActionSheetCancel(self) }
        super.notifyTarget(target, didCancelWithAction: cancelAction, origin: origin)
    }
}

// MARK: Wheels of the app's own

@preconcurrency @MainActor
public protocol ActionSheetCustomPickerDelegate: UIPickerViewDataSource, UIPickerViewDelegate {
    func actionSheetPicker(_ actionSheetPicker: AbstractActionSheetPicker!, configurePickerView pickerView: UIPickerView!)
    func actionSheetPickerDidSucceed(_ actionSheetPicker: AbstractActionSheetPicker!, origin: Any!)
    func actionSheetPickerDidCancel(_ actionSheetPicker: AbstractActionSheetPicker!, origin: Any!)
}

extension ActionSheetCustomPickerDelegate {
    public func actionSheetPicker(_ actionSheetPicker: AbstractActionSheetPicker!, configurePickerView pickerView: UIPickerView!) {}
    public func actionSheetPickerDidSucceed(_ actionSheetPicker: AbstractActionSheetPicker!, origin: Any!) {}
    public func actionSheetPickerDidCancel(_ actionSheetPicker: AbstractActionSheetPicker!, origin: Any!) {}
}

@preconcurrency @MainActor
open class ActionSheetCustomPicker: AbstractActionSheetPicker {
    /// Kept: apps make one only for this.
    open var delegate: (any ActionSheetCustomPickerDelegate)!
    private let first: [Any]

    public init!(title: String!, delegate: (any ActionSheetCustomPickerDelegate)!, showCancelButton: Bool, origin: Any!, initialSelections: [Any]!) {
        first = initialSelections ?? []
        super.init(target: nil, successAction: nil, cancelAction: nil, origin: origin)
        self.title = title
        self.delegate = delegate
        hideCancel = !showCancelButton
    }

    public convenience init!(title: String!, delegate: (any ActionSheetCustomPickerDelegate)!, showCancelButton: Bool, origin: Any!) {
        self.init(title: title, delegate: delegate, showCancelButton: showCancelButton, origin: origin, initialSelections: nil)
    }

    @discardableResult
    open class func show(withTitle title: String!, delegate: (any ActionSheetCustomPickerDelegate)!, showCancelButton: Bool, origin: Any!) -> ActionSheetCustomPicker! {
        show(withTitle: title, delegate: delegate, showCancelButton: showCancelButton, origin: origin, initialSelections: nil)
    }

    @discardableResult
    open class func show(withTitle title: String!, delegate: (any ActionSheetCustomPickerDelegate)!, showCancelButton: Bool, origin: Any!, initialSelections: [Any]!) -> ActionSheetCustomPicker! {
        let picker = ActionSheetCustomPicker(title: title, delegate: delegate, showCancelButton: showCancelButton, origin: origin, initialSelections: initialSelections)
        picker?.show()
        return picker
    }

    open override func configuredPickerView() -> UIView! {
        let view = UIPickerView()
        view.dataSource = delegate
        view.delegate = delegate
        delegate?.actionSheetPicker(self, configurePickerView: view)
        for (place, row) in first.enumerated() { view.selectRow(row as? Int ?? (row as? NSNumber)?.intValue ?? 0, inComponent: place, animated: false) }
        return view
    }

    open override func notifyTarget(_ target: Any!, didSucceedWithAction successAction: Selector!, origin: Any!) { delegate?.actionSheetPickerDidSucceed(self, origin: origin) }
    open override func notifyTarget(_ target: Any!, didCancelWithAction cancelAction: Selector!, origin: Any!) { delegate?.actionSheetPickerDidCancel(self, origin: origin) }
}

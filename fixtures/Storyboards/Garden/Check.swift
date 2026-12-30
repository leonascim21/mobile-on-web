import UIKit

/// Goes through the app as a hand would, when it is started with `check`, and prints what doesn't look right.
@MainActor func check(_ window: UIWindow) async {
    func pause() async { try? await Task.sleep(nanoseconds: 700_000_000) }
    func check(_ name: String, _ isRight: Bool, _ found: Any? = nil) { print("\(isRight ? "ok" : "WRONG") \(name)\(isRight ? "" : found.map { " (\($0))" } ?? "")") }
    func press(_ item: UIBarButtonItem?) { if let item, let action = item.action { _ = UIApplication.shared.sendAction(action, to: item.target, from: item, for: nil) } }
    func find<View: UIView>(_ type: View.Type, in view: UIView, where isRight: (View) -> Bool = { _ in true }) -> View? {
        if let view = view as? View, isRight(view) { return view }
        for one in view.subviews { if let found = find(type, in: one, where: isRight) { return found } }
        return nil
    }

    await pause()
    check("window first", notes.first == "the window is there: true", notes)
    let tabs = window.rootViewController as! UITabBarController, navigation = tabs.viewControllers![0] as! UINavigationController
    let plants = navigation.viewControllers[0] as! PlantsController
    check("tabs", tabs.viewControllers?.map { $0.tabBarItem.title ?? "" } == ["Plants", "Settings"], tabs.viewControllers?.map { $0.tabBarItem.title ?? "" })
    check("title", plants.navigationItem.title == "Plants" && navigation.navigationBar.prefersLargeTitles)
    check("storyboard", plants.storyboard != nil)
    check("header outlet", plants.countLabel.text == "3 plants")
    let first = plants.tableView.cellForRow(at: IndexPath(row: 0, section: 0)) as? PlantCell, second = plants.tableView.cellForRow(at: IndexPath(row: 1, section: 0)) as? PlantCell
    check("prototype cells", first?.shown == "Fern, Shade" && second?.shown == "Basil, Sun" && first !== second, first?.shown)
    check("row height", first?.frame.height == 60, first?.frame)

    plants.performSegue(withIdentifier: "open", sender: second)
    await pause()
    guard let detail = navigation.topViewController as? DetailController else { return check("detail", false, navigation.topViewController) }
    check("detail", detail.title == "Plant" && detail.plant.name == "Basil", detail.plant)
    check("order of a segue", Array(notes.dropFirst()) == ["prepare open", "detail loads true"], notes)
    check("system and named colors", detail.view.backgroundColor == .systemBackground && detail.badge.backgroundColor != nil)
    check("inspectables", detail.badge.ring == 3 && detail.badge.ringColor == .systemYellow && detail.badge.note == "From the storyboard" && detail.badge.corner == 12 && detail.badge.layer.masksToBounds, detail.badge.note)
    check("layout", detail.badge.frame.width == 80 && abs(detail.badge.frame.midX - detail.view.bounds.midX) < 1 && detail.badgeHeight.constant == 80, detail.badge.frame)
    check("stars", detail.stars.map(\.tag) == [1, 2, 3])
    detail.stars[1].sendActions(for: .touchUpInside)
    check("action with a sender", detail.stars.map(\.isSelected) == [true, true, false], detail.stars.map(\.isSelected))
    check("slider", detail.amountLabel.text == "150 ml", detail.amountLabel.text)
    detail.amountSlider.value = 200
    detail.amountSlider.sendActions(for: .valueChanged)
    check("private action in an extension", detail.amountLabel.text == "200 ml", detail.amountLabel.text)
    let water = find(UIButton.self, in: detail.view) { $0.configuration?.title == "Water" }
    water?.sendActions(for: .touchUpInside)
    check("action without a sender", detail.watered == 1)
    let note = detail.notesTable.cellForRow(at: IndexPath(row: 1, section: 0)) as? NoteCell
    check("cell of a xib", note?.noteLabel.text == "Note 2" && note?.noteLabel.textColor == .systemIndigo, note?.noteLabel.text)
    check("gesture", detail.badge.gestureRecognizers?.count == 1)
    navigation.popViewController(animated: false)
    await pause()

    press(plants.navigationItem.rightBarButtonItem)
    await pause()
    guard let adding = plants.presentedViewController as? UINavigationController ?? tabs.presentedViewController as? UINavigationController, let add = adding.viewControllers.first as? AddController else { return check("modal", false, notes) }
    check("modal", adding.modalPresentationStyle == .fullScreen && add.navigationItem.title == "New plant")
    check("asked first", notes.suffix(2) == ["may add", "prepare add"], notes)
    check("disabled item", add.navigationItem.rightBarButtonItem?.isEnabled == false)
    let field = find(UITextField.self, in: add.view)!
    check("field", field.placeholder?.isEmpty == false && field.borderStyle == .roundedRect && field.returnKeyType == .done && field.delegate === add)
    field.text = "Mint"
    field.sendActions(for: .editingChanged)
    check("enabled item", add.navigationItem.rightBarButtonItem?.isEnabled == true)
    press(add.navigationItem.rightBarButtonItem)
    await pause()
    check("unwind", notes.last == "back save" && plants.plants.last?.name == "Mint" && plants.presentedViewController == nil && plants.countLabel.text == "4 plants", notes)

    tabs.selectedIndex = 1
    await pause()
    let settings = (tabs.viewControllers![1] as! UINavigationController).viewControllers[0] as! SettingsController, table = settings.tableView!
    check("static table", table.numberOfSections == 2 && table.numberOfRows(inSection: 0) == 2 && table.numberOfRows(inSection: 1) == 1)
    check("section texts", settings.tableView(table, titleForHeaderInSection: 0)?.isEmpty == false && settings.tableView(table, titleForFooterInSection: 0) == "Water in the morning.")
    check("static cell", settings.timeCell.textLabel?.text == "Time" && settings.timeCell.detailTextLabel?.text == "9:00" && settings.reminders.isOn)
    settings.reminders.isOn = false
    settings.reminders.sendActions(for: .valueChanged)
    check("outlet into a static cell", settings.timeCell.detailTextLabel?.text == "Off")

    let about = settings.storyboard!.instantiateInitialViewController() as? UITabBarController
    check("another one each time", about != nil && about !== tabs)
    let more = MoreController.fresh()
    check("not loaded yet", more.titleLabel == nil && !more.isViewLoaded)
    more.view.frame = CGRect(x: 0, y: 0, width: 300, height: 600)
    more.view.layoutIfNeeded()
    check("attributed text", more.titleLabel.attributedText?.string == "More about plants", more.titleLabel.text)
    check("multiplier", more.tint.frame.width == 150, more.tint.frame)

    let layers = window.subviews.count, start = UIStoryboard(name: "Steps", bundle: nil).instantiateInitialViewController() as! FirstStep
    settings.present(start, animated: false)
    await pause()
    check("the outermost container presents", tabs.presentedViewController === start && start.presentingViewController === tabs)
    check("outlets with names of their own", start.value?.text == "First" && start.switch?.isOn == true && start.key == "steps")
    let spinner = find(SpinnerView.self, in: start.view)
    check("properties for Interface Builder alone", spinner?.kind == 1 && spinner?.layer.borderWidth == 2, spinner?.layer.borderWidth)
    func tap(_ title: String, in screen: UIViewController?) { screen.flatMap { find(UIButton.self, in: $0.view) { $0.title(for: .normal) == title } }?.sendActions(for: .touchUpInside) }
    tap("Count", in: start)
    check("private action in another file", start.taps == 1)
    tap("Hint", in: start)
    await pause()
    check("popover", start.presentedViewController?.popoverPresentationController?.delegate === start && start.presentedViewController?.view.frame.width == 200, start.presentedViewController?.view.frame)
    start.dismiss(animated: false)
    tap("Next", in: start)
    await pause()
    tap("Close", in: start.presentedViewController)
    check("action called dismiss", start.presentedViewController == nil && tabs.presentedViewController === start && window.subviews.count == layers + 1)
    tap("Next", in: start)
    await pause()
    tap("Next", in: start.presentedViewController)
    await pause()
    let last = start.presentedViewController?.presentedViewController
    check("view of another framework", last is LastStep && window.subviews.count == layers + 3)
    tap("Done", in: last)
    await pause()
    check("unwind over two screens", start.returns == 1 && start.presentedViewController == nil && window.subviews.count == layers + 1, window.subviews.count - layers)
    start.performSegue(withIdentifier: "second", sender: nil)
    tabs.dismiss(animated: false)
    check("dismiss from the bottom", tabs.presentedViewController == nil && window.subviews.count == layers, window.subviews.count - layers)
    print("checked")
}

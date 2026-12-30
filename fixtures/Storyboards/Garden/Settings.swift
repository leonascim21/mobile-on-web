import UIKit

class SettingsController: UITableViewController {
    @IBOutlet private(set) weak var reminders: UISwitch!
    @IBOutlet private(set) weak var timeCell: UITableViewCell!

    @IBAction func remindersChanged(_ sender: UISwitch) { timeCell.detailTextLabel?.text = sender.isOn ? "9:00" : "Off" }
}

/// Holds another controller in a part of its screen.
class AboutController: UIViewController {
    @IBOutlet weak var holder: UIView!
    private(set) var facts: FactsController?

    override func viewDidLoad() {
        super.viewDidLoad()
        note("about loads with facts \(facts != nil)")
    }

    override func prepare(for segue: UIStoryboardSegue, sender: Any?) {
        if let facts = segue.destination as? FactsController {
            facts.fact = "Ferns are older than dinosaurs."
            self.facts = facts
        }
    }

    @IBAction func help(_ sender: UIBarButtonItem) { present(HelpViewController(), animated: false) }
    @IBAction func more(_ sender: Any) { performSegue(withIdentifier: "more", sender: self) }
}

class FactsController: UIViewController {
    var fact = ""
    @IBOutlet private(set) weak var factLabel: UILabel!

    override func viewDidLoad() {
        super.viewDidLoad()
        factLabel.text = fact
    }
}

/// Its view is in HelpView.xib, which UIKit finds by the name.
class HelpViewController: UIViewController {
    @IBOutlet weak var helpLabel: UILabel!
    @IBAction private func close() { dismiss(animated: false) }
}

/// The first screen of a second storyboard.
class MoreController: UIViewController {
    static func fresh() -> MoreController { UIStoryboard(name: "More", bundle: nil).instantiateViewController(withIdentifier: "More") as! MoreController }
    @IBOutlet weak var titleLabel: UILabel!
    @IBOutlet weak var tint: UIView!
}

import UIKit

class PlantCell: UITableViewCell {
    @IBOutlet private weak var nameLabel: UILabel!
    @IBOutlet private weak var kindLabel: UILabel!
    @IBOutlet private var symbolView: UIImageView!

    override func awakeFromNib() {
        super.awakeFromNib()
        nameLabel.accessibilityIdentifier = "plant"
    }

    func show(_ plant: Plant) {
        nameLabel.text = plant.name
        kindLabel.text = plant.kind
        symbolView.image = UIImage(systemName: plant.symbol)
    }

    var shown: String { "\(nameLabel.text ?? ""), \(kindLabel.text ?? "")" }
}

class PlantsController: UITableViewController {
    @IBOutlet weak var countLabel: UILabel!
    private(set) var plants = [Plant(name: "Fern", kind: "Shade", symbol: "leaf"), Plant(name: "Basil", kind: "Sun", symbol: "sun.max"), Plant(name: "Ivy", kind: "Anywhere", symbol: "leaf.fill")]

    override func viewDidLoad() {
        super.viewDidLoad()
        count()
    }

    private func count() { countLabel.text = "\(plants.count) plants" }

    override func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { plants.count }

    override func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "Plant", for: indexPath) as! PlantCell
        cell.show(plants[indexPath.row])
        return cell
    }

    override func shouldPerformSegue(withIdentifier identifier: String, sender: Any?) -> Bool {
        note("may \(identifier)")
        return true
    }

    override func prepare(for segue: UIStoryboardSegue, sender: Any?) {
        note("prepare \(segue.identifier ?? "")")
        if let detail = segue.destination as? DetailController, let cell = sender as? UITableViewCell, let place = tableView.indexPath(for: cell) {
            detail.plant = plants[place.row]
        }
    }

    @IBAction func backToPlants(_ segue: UIStoryboardSegue) {
        note("back \(segue.identifier ?? "")")
        guard segue.identifier == "save", let name = (segue.source as? AddController)?.name else { return }
        plants.append(Plant(name: name, kind: "New", symbol: "sparkles"))
        count()
        tableView.reloadData()
    }
}

class AddController: UIViewController, UITextFieldDelegate {
    @IBOutlet private var nameField: UITextField!
    @IBOutlet private var saveItem: UIBarButtonItem!
    var name: String? { nameField.text }

    override func viewDidLoad() {
        super.viewDidLoad()
        saveItem.isEnabled = false
    }

    @IBAction private func changed(_ sender: UITextField) { saveItem.isEnabled = sender.text?.isEmpty == false }

    func textFieldShouldReturn(_ textField: UITextField) -> Bool { textField.resignFirstResponder() }
}

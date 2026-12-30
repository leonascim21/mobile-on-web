import UIKit

/// A view that Interface Builder shows with the values it is given there.
@IBDesignable
class BadgeView: UIView {
    @IBInspectable var ring: CGFloat = 0 { didSet { layer.borderWidth = ring } }
    @IBInspectable var ringColor: UIColor? { didSet { layer.borderColor = ringColor?.cgColor } }
    @IBInspectable var note: String?
    private(set) var taps = 0

    @IBAction private func tapped(_ sender: UITapGestureRecognizer) { taps += 1 }
}

extension UIView {
    @IBInspectable var corner: CGFloat {
        get { layer.cornerRadius }
        set { layer.cornerRadius = newValue }
    }
}

class DetailController: UIViewController {
    var plant = Plant(name: "", kind: "", symbol: "")
    @IBOutlet private weak var nameLabel: UILabel!
    @IBOutlet weak var amountLabel: UILabel!
    @IBOutlet weak var amountSlider: UISlider!
    @IBOutlet weak var badge: BadgeView!
    @IBOutlet weak var notesTable: UITableView!
    @IBOutlet weak var badgeHeight: NSLayoutConstraint!
    @IBOutlet var stars: [UIButton]!
    private(set) var watered = 0

    override func viewDidLoad() {
        super.viewDidLoad()
        note("detail loads \(nameLabel != nil)")
        nameLabel.text = plant.name
        notesTable.register(UINib(nibName: "NoteCell", bundle: nil), forCellReuseIdentifier: "Note")
        showAmount(amountSlider)
    }

    @IBAction func water() {
        watered += 1
        nameLabel.text = "\(plant.name), watered"
    }

    @IBAction func star(_ sender: UIButton) {
        for star in stars { star.isSelected = star.tag <= sender.tag }
    }
}

extension DetailController: UITableViewDataSource {
    @IBAction private func showAmount(_ sender: UISlider) { amountLabel.text = "\(Int(sender.value)) ml" }

    func tableView(_ tableView: UITableView, numberOfRowsInSection section: Int) -> Int { 2 }

    func tableView(_ tableView: UITableView, cellForRowAt indexPath: IndexPath) -> UITableViewCell {
        let cell = tableView.dequeueReusableCell(withIdentifier: "Note", for: indexPath) as! NoteCell
        cell.noteLabel.text = "Note \(indexPath.row + 1)"
        return cell
    }
}

final class NoteCell: UITableViewCell {
    @IBOutlet var noteLabel: UILabel!
}

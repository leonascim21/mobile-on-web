import SpriteKit
import UIKit

/// The first of three screens over each other. Its outlets are called as other things in Swift are.
class FirstStep: UIViewController, UIPopoverPresentationControllerDelegate {
    @IBOutlet private(set) weak var value: UILabel!
    @IBOutlet private(set) weak var `switch`: UISwitch!
    @IBInspectable var key: String = ""
    var taps = 0
    private(set) var returns = 0

    override func prepare(for segue: UIStoryboardSegue, sender: Any?) {
        guard segue.identifier == "hint" else { return }
        segue.destination.popoverPresentationController!.delegate = self
        segue.destination.preferredContentSize = CGSize(width: 200, height: 100)
    }

    func adaptivePresentationStyle(for controller: UIPresentationController) -> UIModalPresentationStyle { .none }

    @IBAction func backToStart(_ segue: UIStoryboardSegue) { returns += 1 }
}

class SecondStep: UIViewController {
    @IBAction func dismiss() { dismiss(animated: false) }
}

/// Its view is a game's, as in Xcode's template.
class LastStep: UIViewController {
    override func viewDidLoad() {
        super.viewDidLoad()
        let game = view as! SKView
        game.presentScene(SKScene(size: game.bounds.size))
    }
}

class SpinnerView: UIView {
    private(set) var kind = 0
    @available(*, unavailable, message: "This property is reserved for Interface Builder. Use 'kind' instead.")
    @IBInspectable var kindName: String {
        get { "\(kind)" }
        set { kind = newValue == "dots" ? 1 : 2 }
    }
}

extension UIView {
    @IBInspectable private var edge: CGFloat {
        get { layer.borderWidth }
        set { layer.borderWidth = newValue }
    }
}

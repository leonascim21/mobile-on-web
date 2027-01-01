// A browser stand-in for Apple's CarPlay. No car ever connects to a web page, so the scenes that an app makes for
// a car are never started. The templates compile and keep what the app puts in them.
@_exported import Foundation
@_exported import MapKit
@_exported import UIKit

public let CarPlayErrorDomain = "CarPlayErrorDomain"

// MARK: - The car's screen

/// Keeps the templates as a car would. Only the system makes one, when a car connects.
@preconcurrency @MainActor
open class CPInterfaceController: NSObject {
    open weak var delegate: (any CPInterfaceControllerDelegate)?
    open var prefersDarkUserInterfaceStyle = false
    public private(set) var templates: [CPTemplate] = []
    public private(set) var presentedTemplate: CPTemplate?
    override init() { super.init() }
    open var carTraitCollection: UITraitCollection { .current }
    open var rootTemplate: CPTemplate { templates.first ?? CPTemplate() }
    open var topTemplate: CPTemplate? { templates.last }

    private func change(_ list: [CPTemplate], _ animated: Bool, _ completion: ((Bool, (any Error)?) -> Void)?) {
        let old = topTemplate, new = list.last
        if old !== new {
            if let old { delegate?.templateWillDisappear(old, animated: animated) }
            if let new { delegate?.templateWillAppear(new, animated: animated) }
        }
        templates = list
        DispatchQueue.main.async {
            if old !== new {
                if let old { self.delegate?.templateDidDisappear(old, animated: animated) }
                if let new { self.delegate?.templateDidAppear(new, animated: animated) }
            }
            completion?(true, nil)
        }
    }
    open func setRootTemplate(_ rootTemplate: CPTemplate, animated: Bool, completion: ((Bool, (any Error)?) -> Void)? = nil) { change([rootTemplate], animated, completion) }
    open func pushTemplate(_ templateToPush: CPTemplate, animated: Bool, completion: ((Bool, (any Error)?) -> Void)? = nil) { change(templates + [templateToPush], animated, completion) }
    open func popTemplate(animated: Bool, completion: ((Bool, (any Error)?) -> Void)? = nil) { change(templates.count > 1 ? templates.dropLast() : templates, animated, completion) }
    open func popToRootTemplate(animated: Bool, completion: ((Bool, (any Error)?) -> Void)? = nil) { change(Array(templates.prefix(1)), animated, completion) }
    open func pop(to targetTemplate: CPTemplate, animated: Bool, completion: ((Bool, (any Error)?) -> Void)? = nil) {
        change(templates.firstIndex { $0 === targetTemplate }.map { Array(templates.prefix($0 + 1)) } ?? templates, animated, completion)
    }
    open func presentTemplate(_ templateToPresent: CPTemplate, animated: Bool, completion: ((Bool, (any Error)?) -> Void)? = nil) {
        presentedTemplate = templateToPresent
        DispatchQueue.main.async { completion?(true, nil) }
    }
    open func dismissTemplate(animated: Bool, completion: ((Bool, (any Error)?) -> Void)? = nil) {
        let isShown = presentedTemplate != nil
        presentedTemplate = nil
        DispatchQueue.main.async { completion?(isShown, nil) }
    }

    private func wait(_ start: (@escaping (Bool, (any Error)?) -> Void) -> Void) async -> Bool {
        await withCheckedContinuation { answer in start { isDone, _ in answer.resume(returning: isDone) } }
    }
    @discardableResult
    open func setRootTemplate(_ rootTemplate: CPTemplate, animated: Bool) async throws -> Bool { await wait { setRootTemplate(rootTemplate, animated: animated, completion: $0) } }
    @discardableResult
    open func pushTemplate(_ templateToPush: CPTemplate, animated: Bool) async throws -> Bool { await wait { pushTemplate(templateToPush, animated: animated, completion: $0) } }
    @discardableResult
    open func popTemplate(animated: Bool) async throws -> Bool { await wait { popTemplate(animated: animated, completion: $0) } }
    @discardableResult
    open func popToRootTemplate(animated: Bool) async throws -> Bool { await wait { popToRootTemplate(animated: animated, completion: $0) } }
    @discardableResult
    open func pop(to targetTemplate: CPTemplate, animated: Bool) async throws -> Bool { await wait { pop(to: targetTemplate, animated: animated, completion: $0) } }
    @discardableResult
    open func presentTemplate(_ templateToPresent: CPTemplate, animated: Bool) async throws -> Bool { await wait { presentTemplate(templateToPresent, animated: animated, completion: $0) } }
    @discardableResult
    open func dismissTemplate(animated: Bool) async throws -> Bool { await wait { dismissTemplate(animated: animated, completion: $0) } }
}

open class CPSessionConfiguration: NSObject {
    open weak var delegate: (any CPSessionConfigurationDelegate)?
    public init(delegate: any CPSessionConfigurationDelegate) {
        self.delegate = delegate
        super.init()
    }
    open var limitedUserInterfaces: CPLimitableUserInterface { [] }
    open var contentStyle: CPContentStyle { .light }
    open var supportsVideoPlayback: Bool { false }
}

@preconcurrency @MainActor
open class CPWindow: UIWindow {
    public let mapButtonSafeAreaLayoutGuide = UILayoutGuide()
    open weak var templateApplicationScene: CPTemplateApplicationScene?
}

// MARK: - Scenes

@preconcurrency @MainActor
open class CPTemplateApplicationScene: UIScene {
    public let interfaceController = CPInterfaceController()
    public let carWindow = CPWindow(frame: .zero)
    open var contentStyle: UIUserInterfaceStyle { .light }
}
@preconcurrency @MainActor
open class CPTemplateApplicationDashboardScene: UIScene {
    public let dashboardController = CPDashboardController()
    public let dashboardWindow = UIWindow(frame: .zero)
}
@preconcurrency @MainActor
open class CPTemplateApplicationInstrumentClusterScene: UIScene {
    public let instrumentClusterController = CPInstrumentClusterController()
    open var contentStyle: UIUserInterfaceStyle { .light }
}

public let CPTemplateApplicationSceneSessionRoleApplication = UISceneSession.Role.carTemplateApplication
extension UISceneSession.Role {
    public static let carTemplateApplication = UISceneSession.Role(rawValue: "CPTemplateApplicationSceneSessionRoleApplication")
    public static let carTemplateApplicationDashboard = UISceneSession.Role(rawValue: "CPTemplateApplicationDashboardSceneSessionRoleApplication")
    public static let carTemplateApplicationInstrumentCluster = UISceneSession.Role(rawValue: "CPTemplateApplicationInstrumentClusterSceneSessionRoleApplication")
}

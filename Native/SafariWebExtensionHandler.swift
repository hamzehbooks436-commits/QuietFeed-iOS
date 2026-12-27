import Foundation

final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    func beginRequest(with context: NSExtensionContext) {
        // The web extension handles all settings directly in Safari.
        context.completeRequest(returningItems: [], completionHandler: nil)
    }
}

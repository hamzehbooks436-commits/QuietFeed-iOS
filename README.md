# QuietFeed for iOS

A lightweight Safari extension for Instagram on iPhone and iPad, starting with iOS 16.4. It runs on the Instagram website in Safari. The Instagram app is outside its scope.

[Download the unsigned IPA](https://github.com/hamzehbooks436-commits/QuietFeed-iOS/releases/latest/download/QuietFeed-unsigned.ipa) · [Build history](https://github.com/hamzehbooks436-commits/QuietFeed-iOS/actions/workflows/ios.yml)

## Filters

Open Safari's page menu on instagram.com and choose QuietFeed. Each switch works independently and takes effect in open Instagram tabs. Reset restores these defaults.

| Switch | Default | Effect when enabled |
| --- | --- | --- |
| Block Reels | On | Redirect Reel pages to Home, prevent Reel link clicks and hide recognized Reel cards and shared previews. |
| Hide Reels tab | On | Remove the Reels navigation shortcut. |
| Hide Explore tab | On | Remove the Explore navigation shortcut. |
| Hide suggested posts | On | Hide labeled recommendations in the home feed. |
| Hide DMs | Off | Hide the messages shortcut and redirect direct-message pages to Home. |
| Hide stories | Off | Hide the stories tray and block story pages. |
| Hide regular feed posts | Off | Hide regular posts in the home feed. |

The extension watches for new cards and in-page route changes. It uses links, accessible labels and visible suggestion labels, including English, Arabic and French variants. Instagram can change these cues. A Reel with no identifying link or label, or a recommendation with an unfamiliar label, may stay visible. Filtering occurs on the page, so Instagram may still download media.

## Install

The [release IPA](https://github.com/hamzehbooks436-commits/QuietFeed-iOS/releases/latest) is **unsigned**. Sign the app and its embedded Safari extension with matching iOS provisioning profiles before installing. Keep the extension when signing. Both targets require their own bundle IDs, with the extension ID prefixed by the app ID.

To install from source on a Mac with Xcode and XcodeGen:

1. Run `xcodegen generate` in the repository and open `QuietFeed.xcodeproj`.
2. In Signing & Capabilities, select your team for both targets. Use unique bundle IDs such as `com.yourname.quietfeed` and `com.yourname.quietfeed.extension`.
3. Select the QuietFeed scheme and your iPhone as the destination, then run the app.
4. In Settings → Apps → Safari → Extensions, turn on QuietFeed. On earlier iOS versions start at Settings → Safari. Allow access to instagram.com and reload your Instagram tab.

Apple documents [signing for a physical device](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) and [enabling Safari web extensions](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension).

## Privacy

Only the seven boolean switches are saved in extension-local storage. QuietFeed checks page elements in memory and sends no requests to a server. It has no analytics, account login, browsing history log or sync service. Instagram manages its own website data.

## Build and tests

The macOS workflow generates the Xcode project from `project.yml`, builds for iOS, checks both arm64 executables and compares the packaged scripts and styles with the source and checks the icon dimensions. It creates an unsigned IPA under the workflow artifacts.

To run the local browser checks, install Playwright and its WebKit browser, then run `node tests/filters.cjs`. Use `node tests/filters.cjs --edge` for Microsoft Edge. The tests intercept requests with simulated pages and mock the extension storage API. They cover the popup, live changes, direct routes, dynamic posts and navigation.

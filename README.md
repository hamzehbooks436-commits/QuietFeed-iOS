# QuietFeed for iOS

A lightweight Safari extension for Instagram on iPhone and iPad, starting with iOS 16.4. It runs on the Instagram website in Safari. The Instagram app is outside its scope.

[Download the unsigned IPA](https://github.com/hamzehbooks436-commits/QuietFeed-iOS/releases/latest/download/QuietFeed-unsigned.ipa) · [Build history](https://github.com/hamzehbooks436-commits/QuietFeed-iOS/actions/workflows/ios.yml)

## Shared Reels

Reels blocking is permanent while QuietFeed is enabled. The Reels tab and recognized Reel cards are hidden. Opening the viewer, a profile's Reels grid, a copied URL or a direct link outside a conversation returns you to Home. Reset only affects the five switches below.

Tap an identifiable Reel link in an open DM conversation. QuietFeed opens a single video with Safari playback controls and a **Back to chat** button. It hides the surrounding feed, blocks swipe and keyboard navigation, and closes the viewer if Instagram changes the route, item or video source. Open the message again to watch it again after closing or reloading.

QuietFeed requires a direct Reel link and an incoming message marker in a conversation. Your own shares, ambiguous senders, redirects and unverified media stay blocked. This can also hide genuine shares when Instagram omits the sender or link.

## Filters

Open Safari's page menu on instagram.com and choose QuietFeed. Each switch works independently and takes effect in open Instagram tabs. Reset restores these defaults.

| Switch | Default | Effect when enabled |
| --- | --- | --- |
| Hide Explore tab | On | Remove the Explore navigation shortcut. |
| Hide suggested posts | On | Hide labeled recommendations in the home feed. |
| Hide DMs | Off | Hide the messages shortcut and redirect direct-message pages to Home. |
| Hide stories | Off | Hide the stories tray and block story pages. |
| Hide regular feed posts | Off | Hide regular posts in the home feed. |

The extension follows in-page navigation and newly loaded posts. It uses Instagram links, visible labels, icons and media elements. Ambiguous feed videos may be hidden. Instagram can change its markup, which can affect detection.

## Install

The [release IPA](https://github.com/hamzehbooks436-commits/QuietFeed-iOS/releases/latest) is **unsigned**. Sign the app and its embedded Safari extension with matching iOS provisioning profiles before installing. Keep the extension when signing. Both targets require their own bundle IDs, with the extension ID prefixed by the app ID.

To install from source on a Mac with Xcode and XcodeGen:

1. Run `xcodegen generate` in the repository and open `QuietFeed.xcodeproj`.
2. In Signing & Capabilities, select your team for both targets. Use unique bundle IDs such as `com.yourname.quietfeed` and `com.yourname.quietfeed.extension`.
3. Select the QuietFeed scheme and your iPhone as the destination, then run the app.
4. In Settings → Apps → Safari → Extensions, turn on QuietFeed. On earlier iOS versions start at Settings → Safari. Allow access to instagram.com and reload your Instagram tab.

Apple documents [signing for a physical device](https://developer.apple.com/documentation/xcode/running-your-app-on-simulated-or-physical-devices) and [enabling Safari web extensions](https://developer.apple.com/documentation/safariservices/running-your-safari-web-extension).

## Privacy

Only the five filter preferences are saved locally. To open a shared video across a page load, the extension keeps the Reel code and return path in memory for one tab until claimed or for up to ten seconds. The viewer uses them until you leave. QuietFeed sends no messages, links, or analytics to an outside service. Instagram handles its own page and media requests.

## Build and tests

The macOS workflow generates the Xcode project from `project.yml`, builds for iOS, checks both arm64 executables and compares the packaged scripts and styles with the source and checks the icon dimensions. It creates an unsigned IPA under the workflow artifacts.

To run the local browser checks, install Playwright and its WebKit browser, then run `node tests/filters.cjs`. Use `node tests/filters.cjs --edge` for Microsoft Edge. The tests intercept requests with simulated pages and mock the extension storage API. They exercise the actual background handler, one-time handoff, viewer isolation, navigation, recycled videos and all five preferences on simulated pages.

import SwiftUI

@main
struct QuietFeedApp: App {
    let ocean = Color(red: 0.02, green: 0.40, blue: 0.38)

    var body: some Scene {
        WindowGroup {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    Image("Sunrise")
                        .resizable().frame(width: 80, height: 80)
                        .clipShape(RoundedRectangle(cornerRadius: 19))
                    Text("QuietFeed").font(.largeTitle.bold())
                    Text("Set up your Instagram filters in Safari.")
                        .font(.title3)
                    VStack(alignment: .leading, spacing: 24) {
                        Label("Open Settings → Apps → Safari → Extensions. On older versions, Safari is directly in Settings.", systemImage: "gearshape")
                        Label("Turn on QuietFeed and allow access to instagram.com.", systemImage: "checkmark.circle")
                        Label("Open the Safari page menu and tap QuietFeed to adjust your filters.", systemImage: "switch.2")
                        Label("Reels stay blocked. Tap a shared Reel in a DM to watch just that video.", systemImage: "lock.fill")
                    }
                    .labelStyle(.titleAndIcon)
                    .lineSpacing(3)
                    Link(destination: URL(string: "https://www.instagram.com/")!) {
                        Text("Open Instagram").font(.headline)
                            .frame(maxWidth: .infinity).padding(.vertical, 7)
                    }
                    .buttonStyle(.borderedProminent).tint(ocean)
                    Text("Only your switches are saved on this device. QuietFeed collects no browsing activity.")
                        .font(.footnote).foregroundStyle(.secondary)
                }
                .padding(28).frame(maxWidth: 510, alignment: .leading)
            }
        }
    }
}

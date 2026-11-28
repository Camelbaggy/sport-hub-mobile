import SwiftUI
import WidgetKit

@main
struct SportHubWidgetBundle: WidgetBundle {
    var body: some Widget {
        SportHubWidget()
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) {
            SportHubLiveActivity()
        }
        #endif
    }
}

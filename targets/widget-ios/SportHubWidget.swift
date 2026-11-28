import SwiftUI
import WidgetKit

// MARK: - Timeline Entry & Provider

public struct SportHubEntry: TimelineEntry {
    public let date: Date
    public let payload: LiveFeedPayload

    public init(date: Date, payload: LiveFeedPayload) {
        self.date = date
        self.payload = payload
    }
}

public struct SportHubTimelineProvider: TimelineProvider {
    public typealias Entry = SportHubEntry

    public init() {}

    public func placeholder(in context: Context) -> SportHubEntry {
        SportHubEntry(date: Date(), payload: .placeholder)
    }

    public func getSnapshot(in context: Context, completion: @escaping (SportHubEntry) -> Void) {
        let payload = context.isPreview ? .placeholder : AppGroupStore.loadSnapshot()
        completion(SportHubEntry(date: Date(), payload: payload))
    }

    public func getTimeline(in context: Context, completion: @escaping (Timeline<SportHubEntry>) -> Void) {
        let now = Date()
        let nextRefresh = Calendar.current.date(byAdding: .minute, value: 15, to: now) ?? now.addingTimeInterval(900)
        let cachedPayload = AppGroupStore.loadSnapshot()

        guard let feedURL = AppGroupStore.loadLiveFeedURL() else {
            let entry = SportHubEntry(date: now, payload: cachedPayload)
            completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
            return
        }

        var request = URLRequest(url: feedURL)
        request.timeoutInterval = 8
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        URLSession.shared.dataTask(with: request) { data, response, error in
            var resolvedPayload = cachedPayload
            if error == nil,
               let http = response as? HTTPURLResponse,
               (200..<300).contains(http.statusCode),
               let data = data,
               data.count < 10_000,
               let decoded = try? JSONDecoder().decode(LiveFeedPayload.self, from: data) {
                resolvedPayload = decoded
                if let rawJSON = String(data: data, encoding: .utf8) {
                    AppGroupStore.saveSnapshotJSON(rawJSON)
                }
            }

            let entry = SportHubEntry(date: now, payload: resolvedPayload)
            completion(Timeline(entries: [entry], policy: .after(nextRefresh)))
        }.resume()
    }
}

// MARK: - Widget Views

private struct LiveStatusBadge: View {
    let status: LiveFeedStatus

    var body: some View {
        switch status {
        case .live:
            HStack(spacing: 4) {
                Circle()
                    .fill(SportHubPalette.liveRed)
                    .frame(width: 6, height: 6)
                Text("LIVE")
                    .font(.system(size: 9, weight: .bold))
                    .foregroundColor(SportHubPalette.liveText)
            }
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(SportHubPalette.liveRed.opacity(0.16))
            .overlay(
                Capsule()
                    .stroke(SportHubPalette.liveRed.opacity(0.40), lineWidth: 1)
            )
            .clipShape(Capsule())
        case .upcoming:
            Text("À VENIR")
                .font(.system(size: 9, weight: .semibold))
                .foregroundColor(SportHubPalette.textSecondary)
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(SportHubPalette.surfaceElevated)
                .overlay(
                    Capsule()
                        .stroke(SportHubPalette.border, lineWidth: 1)
                )
                .clipShape(Capsule())
        case .finished:
            Text("FINI")
                .font(.system(size: 9, weight: .semibold))
                .foregroundColor(SportHubPalette.textMuted)
                .padding(.horizontal, 6)
                .padding(.vertical, 2)
                .background(SportHubPalette.surfaceElevated)
                .overlay(
                    Capsule()
                        .stroke(SportHubPalette.border, lineWidth: 1)
                )
                .clipShape(Capsule())
        }
    }
}

private struct SmallWidgetView: View {
    let payload: LiveFeedPayload

    var body: some View {
        let topItem = payload.prioritizedItems.first

        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                if let item = topItem {
                    RoundedRectangle(cornerRadius: 2)
                        .fill(Color(hex: item.accentColor))
                        .frame(width: 4, height: 14)
                    Image(systemName: item.sport.systemImage)
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(Color(hex: item.accentColor))
                    Spacer()
                    LiveStatusBadge(status: item.status)
                } else {
                    RoundedRectangle(cornerRadius: 2)
                        .fill(SportHubPalette.primary)
                        .frame(width: 4, height: 14)
                    Text("Iriscore")
                        .font(.system(size: 12, weight: .bold))
                        .foregroundColor(SportHubPalette.textPrimary)
                    Spacer()
                }
            }

            Spacer(minLength: 0)

            if let item = topItem {
                let isMasked = payload.spoilerFree || payload.spoilerFreeSports.contains(item.sport.rawValue)

                Text(item.title)
                    .font(.system(size: 14, weight: .bold))
                    .foregroundColor(SportHubPalette.textPrimary)
                    .lineLimit(2)

                Text(item.subtitle)
                    .font(.system(size: 11, weight: .medium))
                    .foregroundColor(SportHubPalette.textSecondary)
                    .lineLimit(1)

                HStack {
                    Text(item.displayedValue(spoilerFree: payload.spoilerFree, spoilerFreeSports: payload.spoilerFreeSports))
                        .font(.system(size: isMasked ? 12 : 15, weight: .heavy, design: .rounded))
                        .monospacedDigit()
                        .foregroundColor(isMasked ? SportHubPalette.textMuted : SportHubPalette.textPrimary)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 4)
                        .background(SportHubPalette.surfaceElevated)
                        .overlay(
                            RoundedRectangle(cornerRadius: 8)
                                .stroke(SportHubPalette.border, lineWidth: 1)
                        )
                        .clipShape(RoundedRectangle(cornerRadius: 8))
                        .lineLimit(1)
                    Spacer()
                    if item.isFavorite {
                        Image(systemName: "star.fill")
                            .font(.system(size: 10))
                            .foregroundColor(SportHubPalette.cyclingAmber)
                    }
                }
            } else {
                Text("Aucun événement en cours")
                    .font(.system(size: 12, weight: .medium))
                    .foregroundColor(SportHubPalette.textMuted)
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(topItem?.resolvedDeepLinkURL ?? URL(string: "sporthub://"))
    }
}

private struct FeedRowView: View {
    let item: LiveFeedItem
    let spoilerFree: Bool
    let spoilerFreeSports: [String]

    var body: some View {
        let isMasked = spoilerFree || spoilerFreeSports.contains(item.sport.rawValue)

        Link(destination: item.resolvedDeepLinkURL) {
            HStack(spacing: 8) {
                RoundedRectangle(cornerRadius: 2)
                    .fill(Color(hex: item.accentColor))
                    .frame(width: 4, height: 28)

                VStack(alignment: .leading, spacing: 2) {
                    HStack(spacing: 4) {
                        if item.status == .live {
                            Circle()
                                .fill(SportHubPalette.liveRed)
                                .frame(width: 5, height: 5)
                        }
                        Text(item.title)
                            .font(.system(size: 12, weight: .bold))
                            .foregroundColor(SportHubPalette.textPrimary)
                            .lineLimit(1)
                    }

                    Text(item.subtitle)
                        .font(.system(size: 10, weight: .medium))
                        .foregroundColor(SportHubPalette.textSecondary)
                        .lineLimit(1)
                }

                Spacer(minLength: 4)

                Text(item.displayedValue(spoilerFree: spoilerFree, spoilerFreeSports: spoilerFreeSports))
                    .font(.system(size: 12, weight: isMasked ? .medium : .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundColor(isMasked ? SportHubPalette.textMuted : SportHubPalette.textPrimary)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(SportHubPalette.surfaceElevated)
                    .overlay(
                        RoundedRectangle(cornerRadius: 6)
                            .stroke(SportHubPalette.border, lineWidth: 1)
                    )
                    .clipShape(RoundedRectangle(cornerRadius: 6))
                    .lineLimit(1)
            }
            .padding(.horizontal, 8)
            .padding(.vertical, 5)
            .background(SportHubPalette.surface)
            .overlay(
                RoundedRectangle(cornerRadius: 10)
                    .stroke(SportHubPalette.border, lineWidth: 1)
            )
            .clipShape(RoundedRectangle(cornerRadius: 10))
        }
    }
}

private struct MediumWidgetView: View {
    let payload: LiveFeedPayload

    var body: some View {
        let items = Array(payload.prioritizedItems.prefix(3))

        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 6) {
                RoundedRectangle(cornerRadius: 2)
                    .fill(SportHubPalette.primary)
                    .frame(width: 4, height: 13)
                Text("Iriscore")
                    .font(.system(size: 12, weight: .heavy))
                    .foregroundColor(SportHubPalette.textPrimary)
                Spacer()
                if payload.counts.live > 0 {
                    LiveStatusBadge(status: .live)
                }
                if payload.spoilerFree {
                    Image(systemName: "eye.slash.fill")
                        .font(.system(size: 10))
                        .foregroundColor(SportHubPalette.textMuted)
                }
            }

            if items.isEmpty {
                Spacer()
                Text("Aucun événement en direct")
                    .font(.system(size: 12, weight: .medium))
                    .foregroundColor(SportHubPalette.textMuted)
                Spacer()
            } else {
                ForEach(items) { item in
                    FeedRowView(
                        item: item,
                        spoilerFree: payload.spoilerFree,
                        spoilerFreeSports: payload.spoilerFreeSports
                    )
                }
            }
        }
        .padding(12)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(items.first?.resolvedDeepLinkURL ?? URL(string: "sporthub://"))
    }
}

private struct LargeWidgetView: View {
    let payload: LiveFeedPayload

    var body: some View {
        let items = Array(payload.prioritizedItems.prefix(6))

        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 6) {
                RoundedRectangle(cornerRadius: 2)
                    .fill(SportHubPalette.primary)
                    .frame(width: 4, height: 14)
                Text("Iriscore")
                    .font(.system(size: 13, weight: .heavy))
                    .foregroundColor(SportHubPalette.textPrimary)

                Spacer()

                CountPill(
                    label: "\(payload.counts.live) LIVE",
                    color: payload.counts.live > 0 ? SportHubPalette.liveText : SportHubPalette.textMuted,
                    background: payload.counts.live > 0 ? SportHubPalette.liveRed.opacity(0.16) : SportHubPalette.surfaceElevated,
                    border: payload.counts.live > 0 ? SportHubPalette.liveRed.opacity(0.40) : SportHubPalette.border
                )
                CountPill(
                    label: "\(payload.counts.upcoming) À VENIR",
                    color: SportHubPalette.textSecondary,
                    background: SportHubPalette.surfaceElevated,
                    border: SportHubPalette.border
                )
            }

            if items.isEmpty {
                Spacer()
                Text("Aucun événement à afficher")
                    .font(.system(size: 13, weight: .medium))
                    .foregroundColor(SportHubPalette.textMuted)
                    .frame(maxWidth: .infinity, alignment: .center)
                Spacer()
            } else {
                VStack(spacing: 6) {
                    ForEach(items) { item in
                        FeedRowView(
                            item: item,
                            spoilerFree: payload.spoilerFree,
                            spoilerFreeSports: payload.spoilerFreeSports
                        )
                    }
                }
            }

            Spacer(minLength: 0)
        }
        .padding(14)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .widgetURL(items.first?.resolvedDeepLinkURL ?? URL(string: "sporthub://"))
    }
}

private struct CountPill: View {
    let label: String
    let color: Color
    let background: Color
    let border: Color

    var body: some View {
        Text(label)
            .font(.system(size: 9, weight: .bold))
            .monospacedDigit()
            .foregroundColor(color)
            .padding(.horizontal, 6)
            .padding(.vertical, 3)
            .background(background)
            .overlay(
                RoundedRectangle(cornerRadius: 6)
                    .stroke(border, lineWidth: 1)
            )
            .clipShape(RoundedRectangle(cornerRadius: 6))
    }
}

private struct SportHubWidgetEntryView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SportHubEntry

    var body: some View {
        Group {
            switch family {
            case .systemSmall:
                SmallWidgetView(payload: entry.payload)
            case .systemLarge:
                LargeWidgetView(payload: entry.payload)
            default:
                MediumWidgetView(payload: entry.payload)
            }
        }
        .widgetBackground(SportHubPalette.canvas)
    }
}

private extension View {
    @ViewBuilder
    func widgetBackground(_ color: Color) -> some View {
        if #available(iOS 17.0, *) {
            self.containerBackground(color, for: .widget)
        } else {
            self.background(color)
        }
    }
}

// MARK: - Widget Definition

public struct SportHubWidget: Widget {
    public let kind: String = "SportHubWidget"

    public init() {}

    public var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: SportHubTimelineProvider()) { entry in
            SportHubWidgetEntryView(entry: entry)
        }
        .configurationDisplayName("Iriscore")
        .description("Scores et directs multi-sports (Football, Cyclisme, Échecs).")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

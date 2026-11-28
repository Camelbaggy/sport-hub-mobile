import Foundation
import SwiftUI
#if canImport(ActivityKit)
import ActivityKit
#endif

// MARK: - Live Feed Wire Schema (matches src/widgets/types.ts 1:1)

public enum LiveFeedSport: String, Codable, Hashable, CaseIterable {
    case football
    case cycling
    case chess

    public var displayName: String {
        switch self {
        case .football: return "Football"
        case .cycling: return "Cyclisme"
        case .chess: return "Échecs"
        }
    }

    public var systemImage: String {
        switch self {
        case .football: return "soccerball"
        case .cycling: return "bicycle"
        case .chess: return "crown.fill"
        }
    }

    public var defaultAccentHex: String {
        switch self {
        case .football: return "#38BDF8"
        case .cycling: return "#F59E0B"
        case .chess: return "#A78BFA"
        }
    }
}

public enum LiveFeedStatus: String, Codable, Hashable {
    case live
    case upcoming
    case finished
}

public struct LiveFeedCounts: Codable, Hashable {
    public let live: Int
    public let upcoming: Int
    public let finished: Int

    public init(live: Int, upcoming: Int, finished: Int) {
        self.live = live
        self.upcoming = upcoming
        self.finished = finished
    }
}

public struct LiveFeedItem: Codable, Identifiable, Hashable {
    public let id: String
    public let sport: LiveFeedSport
    public let status: LiveFeedStatus
    public let title: String
    public let subtitle: String
    public let value: String?
    public let spoilerSafeValue: String
    public let timeLabel: String?
    public let accentColor: String
    public let deepLink: String
    public let isFavorite: Bool
    public let priority: Int

    public init(
        id: String,
        sport: LiveFeedSport,
        status: LiveFeedStatus,
        title: String,
        subtitle: String,
        value: String?,
        spoilerSafeValue: String,
        timeLabel: String?,
        accentColor: String,
        deepLink: String,
        isFavorite: Bool,
        priority: Int
    ) {
        self.id = id
        self.sport = sport
        self.status = status
        self.title = title
        self.subtitle = subtitle
        self.value = value
        self.spoilerSafeValue = spoilerSafeValue
        self.timeLabel = timeLabel
        self.accentColor = accentColor
        self.deepLink = deepLink
        self.isFavorite = isFavorite
        self.priority = priority
    }

    public func displayedValue(spoilerFree: Bool, spoilerFreeSports: [String]) -> String {
        let masked = spoilerFree || spoilerFreeSports.contains(sport.rawValue)
        if masked {
            return spoilerSafeValue
        }
        return value ?? spoilerSafeValue
    }

    public var resolvedDeepLinkURL: URL {
        URL(string: deepLink) ?? URL(string: "sporthub://")!
    }
}

public struct LiveFeedPayload: Codable, Hashable {
    public let version: Int
    public let generatedAt: String
    public let cacheTtlSeconds: Int
    public let spoilerFree: Bool
    public let spoilerFreeSports: [String]
    public let counts: LiveFeedCounts
    public let items: [LiveFeedItem]

    public init(
        version: Int,
        generatedAt: String,
        cacheTtlSeconds: Int,
        spoilerFree: Bool,
        spoilerFreeSports: [String],
        counts: LiveFeedCounts,
        items: [LiveFeedItem]
    ) {
        self.version = version
        self.generatedAt = generatedAt
        self.cacheTtlSeconds = cacheTtlSeconds
        self.spoilerFree = spoilerFree
        self.spoilerFreeSports = spoilerFreeSports
        self.counts = counts
        self.items = items
    }

    public var prioritizedItems: [LiveFeedItem] {
        items.sorted { lhs, rhs in
            if lhs.priority != rhs.priority {
                return lhs.priority > rhs.priority
            }
            if lhs.isFavorite != rhs.isFavorite {
                return lhs.isFavorite && !rhs.isFavorite
            }
            return lhs.id < rhs.id
        }
    }

    public static let placeholder = LiveFeedPayload(
        version: 1,
        generatedAt: "2026-01-01T12:00:00Z",
        cacheTtlSeconds: 30,
        spoilerFree: false,
        spoilerFreeSports: [],
        counts: LiveFeedCounts(live: 2, upcoming: 1, finished: 0),
        items: [
            LiveFeedItem(
                id: "placeholder-foot",
                sport: .football,
                status: .live,
                title: "PSG – Arsenal",
                subtitle: "LDC • 67'",
                value: "2 - 1",
                spoilerSafeValue: "En cours",
                timeLabel: "67'",
                accentColor: "#38BDF8",
                deepLink: "sporthub://football",
                isFavorite: true,
                priority: 100
            ),
            LiveFeedItem(
                id: "placeholder-cycling",
                sport: .cycling,
                status: .live,
                title: "Tour de France • É4",
                subtitle: "WT • 18 km",
                value: "Pogačar",
                spoilerSafeValue: "Étape en cours",
                timeLabel: "18 km",
                accentColor: "#F59E0B",
                deepLink: "sporthub://cycling",
                isFavorite: false,
                priority: 80
            ),
            LiveFeedItem(
                id: "placeholder-chess",
                sport: .chess,
                status: .upcoming,
                title: "Candidats • R7",
                subtitle: "FIDE • 15:00",
                value: "+0.4",
                spoilerSafeValue: "À venir",
                timeLabel: "15:00",
                accentColor: "#A78BFA",
                deepLink: "sporthub://chess",
                isFavorite: false,
                priority: 60
            )
        ]
    )
}

// MARK: - App Group Store

public enum AppGroupStore {
    public static let suiteName = "group.com.camelbaggy.sporthub"
    public static let snapshotKey = "sporthub_live_feed_v1"
    public static let liveFeedURLKey = "sporthub_live_feed_url_v1"

    private static var defaults: UserDefaults? {
        UserDefaults(suiteName: suiteName)
    }

    public static func loadSnapshot() -> LiveFeedPayload {
        guard let defaults = defaults else {
            return .placeholder
        }

        let decoder = JSONDecoder()

        if let rawString = defaults.string(forKey: snapshotKey),
           let data = rawString.data(using: .utf8),
           let decoded = try? decoder.decode(LiveFeedPayload.self, from: data) {
            return decoded
        }

        if let rawData = defaults.data(forKey: snapshotKey),
           let decoded = try? decoder.decode(LiveFeedPayload.self, from: rawData) {
            return decoded
        }

        return .placeholder
    }

    public static func saveSnapshotJSON(_ json: String) {
        defaults?.set(json, forKey: snapshotKey)
    }

    public static func loadLiveFeedURL() -> URL? {
        guard let raw = defaults?.string(forKey: liveFeedURLKey),
              !raw.isEmpty,
              let url = URL(string: raw) else {
            return nil
        }
        return url
    }
}

// MARK: - ActivityKit Attributes (matches LiveActivity*Data in src/widgets/types.ts)

#if canImport(ActivityKit)
@available(iOS 16.2, *)
public struct SportHubLiveActivityAttributes: ActivityAttributes {
    public struct FootballState: Codable, Hashable {
        public let matchId: String
        public let competition: String
        public let homeTeam: String
        public let awayTeam: String
        public let homeColor: String
        public let awayColor: String
        public let homeScore: Int
        public let awayScore: Int
        public let minute: String
        public let lastScorer: String?

        public init(
            matchId: String,
            competition: String,
            homeTeam: String,
            awayTeam: String,
            homeColor: String,
            awayColor: String,
            homeScore: Int,
            awayScore: Int,
            minute: String,
            lastScorer: String?
        ) {
            self.matchId = matchId
            self.competition = competition
            self.homeTeam = homeTeam
            self.awayTeam = awayTeam
            self.homeColor = homeColor
            self.awayColor = awayColor
            self.homeScore = homeScore
            self.awayScore = awayScore
            self.minute = minute
            self.lastScorer = lastScorer
        }
    }

    public struct ChessState: Codable, Hashable {
        public let gameId: String
        public let tournamentName: String
        public let whitePlayer: String
        public let blackPlayer: String
        public let whiteElo: Int?
        public let blackElo: Int?
        public let whiteClock: String?
        public let blackClock: String?
        public let evalText: String?
        public let evalWhitePct: Double?
        public let moveNumber: Int?

        public init(
            gameId: String,
            tournamentName: String,
            whitePlayer: String,
            blackPlayer: String,
            whiteElo: Int?,
            blackElo: Int?,
            whiteClock: String?,
            blackClock: String?,
            evalText: String?,
            evalWhitePct: Double?,
            moveNumber: Int?
        ) {
            self.gameId = gameId
            self.tournamentName = tournamentName
            self.whitePlayer = whitePlayer
            self.blackPlayer = blackPlayer
            self.whiteElo = whiteElo
            self.blackElo = blackElo
            self.whiteClock = whiteClock
            self.blackClock = blackClock
            self.evalText = evalText
            self.evalWhitePct = evalWhitePct
            self.moveNumber = moveNumber
        }
    }

    public struct CyclingState: Codable, Hashable {
        public let raceId: String
        public let raceName: String
        public let stageLabel: String
        public let leaderName: String?
        public let bestFrench: String?
        public let kmRemaining: Double?

        public init(
            raceId: String,
            raceName: String,
            stageLabel: String,
            leaderName: String?,
            bestFrench: String?,
            kmRemaining: Double?
        ) {
            self.raceId = raceId
            self.raceName = raceName
            self.stageLabel = stageLabel
            self.leaderName = leaderName
            self.bestFrench = bestFrench
            self.kmRemaining = kmRemaining
        }
    }

    public struct ContentState: Codable, Hashable {
        public let status: LiveFeedStatus
        public let spoilerFree: Bool
        public let title: String
        public let subtitle: String
        public let spoilerSafeTitle: String
        public let spoilerSafeBody: String
        public let deepLink: String
        public let updatedAt: String
        public let football: FootballState?
        public let chess: ChessState?
        public let cycling: CyclingState?

        public init(
            status: LiveFeedStatus,
            spoilerFree: Bool,
            title: String,
            subtitle: String,
            spoilerSafeTitle: String,
            spoilerSafeBody: String,
            deepLink: String,
            updatedAt: String,
            football: FootballState? = nil,
            chess: ChessState? = nil,
            cycling: CyclingState? = nil
        ) {
            self.status = status
            self.spoilerFree = spoilerFree
            self.title = title
            self.subtitle = subtitle
            self.spoilerSafeTitle = spoilerSafeTitle
            self.spoilerSafeBody = spoilerSafeBody
            self.deepLink = deepLink
            self.updatedAt = updatedAt
            self.football = football
            self.chess = chess
            self.cycling = cycling
        }
    }

    public let trackingId: String
    public let sport: LiveFeedSport
    public let deepLink: String

    public init(trackingId: String, sport: LiveFeedSport, deepLink: String) {
        self.trackingId = trackingId
        self.sport = sport
        self.deepLink = deepLink
    }
}
#endif

// MARK: - Unified Iriscore Design System Palette

public enum SportHubPalette {
    public static let canvas = Color(hex: "#0B0F17")
    public static let surface = Color(hex: "#151C28")
    public static let surfaceElevated = Color(hex: "#202B3D")
    public static let border = Color(hex: "#263248")
    public static let textPrimary = Color(hex: "#F1F5F9")
    public static let textSecondary = Color(hex: "#B3BFD3")
    public static let textMuted = Color(hex: "#94A3B8")
    public static let primary = Color(hex: "#38BDF8")
    public static let french = Color(hex: "#60A5FA")
    public static let liveRed = Color(hex: "#EF4444")
    public static let liveText = Color(hex: "#FCA5A5")
    public static let liveBg = Color(hex: "#450A0A")
    public static let footballAccent = Color(hex: "#38BDF8")
    public static let footballGreen = Color(hex: "#38BDF8")
    public static let cyclingAmber = Color(hex: "#F59E0B")
    public static let chessPurple = Color(hex: "#A78BFA")
}

public extension Color {
    init(hex: String) {
        let cleaned = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: cleaned).scanHexInt64(&int)
        let r, g, b, a: UInt64
        switch cleaned.count {
        case 6:
            (r, g, b, a) = ((int >> 16) & 0xFF, (int >> 8) & 0xFF, int & 0xFF, 255)
        case 8:
            (r, g, b, a) = ((int >> 24) & 0xFF, (int >> 16) & 0xFF, (int >> 8) & 0xFF, int & 0xFF)
        default:
            (r, g, b, a) = (56, 189, 248, 255)
        }
        self.init(
            .sRGB,
            red: Double(r) / 255.0,
            green: Double(g) / 255.0,
            blue: Double(b) / 255.0,
            opacity: Double(a) / 255.0
        )
    }
}

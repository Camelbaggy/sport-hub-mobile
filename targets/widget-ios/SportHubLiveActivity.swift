import SwiftUI
import WidgetKit
#if canImport(ActivityKit)
import ActivityKit

@available(iOS 16.2, *)
public struct SportHubLiveActivity: Widget {
    public init() {}

    public var body: some WidgetConfiguration {
        ActivityConfiguration(for: SportHubLiveActivityAttributes.self) { context in
            LockScreenLiveActivityView(
                attributes: context.attributes,
                state: context.state
            )
            .activityBackgroundTint(SportHubPalette.canvas)
            .activitySystemActionForegroundColor(SportHubPalette.textPrimary)
            .widgetURL(resolvedURL(attributes: context.attributes, state: context.state))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    ExpandedLeadingView(attributes: context.attributes, state: context.state)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    ExpandedTrailingView(attributes: context.attributes, state: context.state)
                }
                DynamicIslandExpandedRegion(.center) {
                    ExpandedCenterView(attributes: context.attributes, state: context.state)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    ExpandedBottomView(attributes: context.attributes, state: context.state)
                }
            } compactLeading: {
                CompactLeadingView(attributes: context.attributes, state: context.state)
            } compactTrailing: {
                CompactTrailingView(attributes: context.attributes, state: context.state)
            } minimal: {
                Image(systemName: context.attributes.sport.systemImage)
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(Color(hex: context.attributes.sport.defaultAccentHex))
            }
            .widgetURL(resolvedURL(attributes: context.attributes, state: context.state))
            .keylineTint(Color(hex: context.attributes.sport.defaultAccentHex))
        }
    }

    private func resolvedURL(
        attributes: SportHubLiveActivityAttributes,
        state: SportHubLiveActivityAttributes.ContentState
    ) -> URL {
        URL(string: state.deepLink)
            ?? URL(string: attributes.deepLink)
            ?? URL(string: "sporthub://")!
    }
}

// MARK: - Lock Screen / Banner View

@available(iOS 16.2, *)
private struct LockScreenLiveActivityView: View {
    let attributes: SportHubLiveActivityAttributes
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            if let football = state.football, attributes.sport == .football {
                FootballLockScreenView(football: football, state: state)
            } else if let chess = state.chess, attributes.sport == .chess {
                ChessLockScreenView(chess: chess, state: state)
            } else if let cycling = state.cycling, attributes.sport == .cycling {
                CyclingLockScreenView(cycling: cycling, state: state)
            } else {
                GenericLockScreenView(attributes: attributes, state: state)
            }
        }
        .padding(14)
        .background(SportHubPalette.canvas)
    }
}

@available(iOS 16.2, *)
private struct FootballLockScreenView: View {
    let football: SportHubLiveActivityAttributes.FootballState
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(football.competition.uppercased())
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(SportHubPalette.textMuted)
                Spacer()
                if state.status == .live {
                    HStack(spacing: 4) {
                        Circle()
                            .fill(SportHubPalette.liveRed)
                            .frame(width: 6, height: 6)
                        Text(football.minute)
                            .font(.system(size: 10, weight: .bold, design: .rounded))
                            .monospacedDigit()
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
                } else {
                    Text(football.minute)
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundColor(SportHubPalette.textMuted)
                }
            }

            HStack(spacing: 10) {
                HStack(spacing: 6) {
                    Circle()
                        .fill(Color(hex: football.homeColor))
                        .frame(width: 10, height: 10)
                    Text(football.homeTeam)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(SportHubPalette.textPrimary)
                        .lineLimit(1)
                }
                .frame(maxWidth: .infinity, alignment: .leading)

                Text(state.spoilerFree ? "• - •" : "\(football.homeScore) - \(football.awayScore)")
                    .font(.system(size: 20, weight: .heavy, design: .rounded))
                    .monospacedDigit()
                    .foregroundColor(SportHubPalette.textPrimary)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 4)
                    .background(SportHubPalette.surfaceElevated)
                    .overlay(
                        RoundedRectangle(cornerRadius: 8)
                            .stroke(SportHubPalette.border, lineWidth: 1)
                    )
                    .clipShape(RoundedRectangle(cornerRadius: 8))

                HStack(spacing: 6) {
                    Text(football.awayTeam)
                        .font(.system(size: 14, weight: .bold))
                        .foregroundColor(SportHubPalette.textPrimary)
                        .lineLimit(1)
                    Circle()
                        .fill(Color(hex: football.awayColor))
                        .frame(width: 10, height: 10)
                }
                .frame(maxWidth: .infinity, alignment: .trailing)
            }

            if state.spoilerFree {
                Text(state.spoilerSafeBody)
                    .font(.system(size: 11, weight: .medium))
                    .foregroundColor(SportHubPalette.textSecondary)
                    .lineLimit(1)
            } else if let scorer = football.lastScorer, !scorer.isEmpty {
                HStack(spacing: 4) {
                    Image(systemName: "soccerball")
                        .font(.system(size: 10))
                        .foregroundColor(SportHubPalette.footballAccent)
                    Text(scorer)
                        .font(.system(size: 11, weight: .medium))
                        .foregroundColor(SportHubPalette.textSecondary)
                        .lineLimit(1)
                }
            }
        }
    }
}

@available(iOS 16.2, *)
private struct ChessLockScreenView: View {
    let chess: SportHubLiveActivityAttributes.ChessState
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        let whitePct = max(5.0, min(95.0, chess.evalWhitePct ?? 50.0))

        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(chess.tournamentName.uppercased())
                    .font(.system(size: 10, weight: .bold))
                    .foregroundColor(SportHubPalette.textMuted)
                    .lineLimit(1)
                Spacer()
                if let move = chess.moveNumber {
                    Text("Coup \(move)")
                        .font(.system(size: 10, weight: .semibold))
                        .monospacedDigit()
                        .foregroundColor(SportHubPalette.chessPurple)
                }
            }

            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text(chess.whitePlayer)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(SportHubPalette.textPrimary)
                        .lineLimit(1)
                    if !state.spoilerFree, let clock = chess.whiteClock {
                        Text(clock)
                            .font(.system(size: 11, weight: .semibold, design: .monospaced))
                            .foregroundColor(SportHubPalette.textSecondary)
                    }
                }
                Spacer()
                if !state.spoilerFree, let evalText = chess.evalText {
                    Text(evalText)
                        .font(.system(size: 12, weight: .bold, design: .monospaced))
                        .foregroundColor(SportHubPalette.textPrimary)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(SportHubPalette.surfaceElevated)
                        .overlay(
                            RoundedRectangle(cornerRadius: 6)
                                .stroke(SportHubPalette.border, lineWidth: 1)
                        )
                        .clipShape(RoundedRectangle(cornerRadius: 6))
                } else if state.spoilerFree {
                    Text("En cours")
                        .font(.system(size: 11, weight: .semibold))
                        .foregroundColor(SportHubPalette.textMuted)
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 2) {
                    Text(chess.blackPlayer)
                        .font(.system(size: 13, weight: .bold))
                        .foregroundColor(SportHubPalette.textPrimary)
                        .lineLimit(1)
                    if !state.spoilerFree, let clock = chess.blackClock {
                        Text(clock)
                            .font(.system(size: 11, weight: .semibold, design: .monospaced))
                            .foregroundColor(SportHubPalette.textSecondary)
                    }
                }
            }

            if !state.spoilerFree {
                GeometryReader { proxy in
                    HStack(spacing: 0) {
                        Rectangle()
                            .fill(SportHubPalette.textPrimary)
                            .frame(width: proxy.size.width * (whitePct / 100.0))
                        Rectangle()
                            .fill(SportHubPalette.surfaceElevated)
                    }
                }
                .frame(height: 6)
                .overlay(
                    Capsule()
                        .stroke(SportHubPalette.border, lineWidth: 1)
                )
                .clipShape(Capsule())
            }
        }
    }
}

@available(iOS 16.2, *)
private struct CyclingLockScreenView: View {
    let cycling: SportHubLiveActivityAttributes.CyclingState
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(cycling.raceName)
                    .font(.system(size: 13, weight: .bold))
                    .foregroundColor(SportHubPalette.textPrimary)
                    .lineLimit(1)
                Spacer()
                if let km = cycling.kmRemaining {
                    Text("\(Int(km.rounded())) km")
                        .font(.system(size: 11, weight: .bold, design: .rounded))
                        .monospacedDigit()
                        .foregroundColor(SportHubPalette.cyclingAmber)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2)
                        .background(SportHubPalette.surfaceElevated)
                        .overlay(
                            Capsule()
                                .stroke(SportHubPalette.border, lineWidth: 1)
                        )
                        .clipShape(Capsule())
                }
            }

            Text(cycling.stageLabel)
                .font(.system(size: 11, weight: .medium))
                .foregroundColor(SportHubPalette.textSecondary)
                .lineLimit(1)

            if state.spoilerFree {
                Text(state.spoilerSafeBody)
                    .font(.system(size: 11, weight: .medium))
                    .foregroundColor(SportHubPalette.textMuted)
            } else {
                HStack(spacing: 12) {
                    if let leader = cycling.leaderName, !leader.isEmpty {
                        Label(leader, systemImage: "flag.checkered")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundColor(SportHubPalette.textPrimary)
                            .lineLimit(1)
                    }
                    Spacer()
                    if let fr = cycling.bestFrench, !fr.isEmpty {
                        Text("FR: \(fr)")
                            .font(.system(size: 11, weight: .semibold))
                            .foregroundColor(SportHubPalette.french)
                            .lineLimit(1)
                    }
                }
            }
        }
    }
}

@available(iOS 16.2, *)
private struct GenericLockScreenView: View {
    let attributes: SportHubLiveActivityAttributes
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(state.spoilerFree ? state.spoilerSafeTitle : state.title)
                .font(.system(size: 14, weight: .bold))
                .foregroundColor(SportHubPalette.textPrimary)
            Text(state.spoilerFree ? state.spoilerSafeBody : state.subtitle)
                .font(.system(size: 12, weight: .medium))
                .foregroundColor(SportHubPalette.textSecondary)
        }
    }
}

// MARK: - Dynamic Island Views

@available(iOS 16.2, *)
private struct CompactLeadingView: View {
    let attributes: SportHubLiveActivityAttributes
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        HStack(spacing: 4) {
            if let football = state.football, attributes.sport == .football {
                Circle()
                    .fill(Color(hex: football.homeColor))
                    .frame(width: 8, height: 8)
                Circle()
                    .fill(Color(hex: football.awayColor))
                    .frame(width: 8, height: 8)
            } else {
                Image(systemName: attributes.sport.systemImage)
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(Color(hex: attributes.sport.defaultAccentHex))
            }
        }
    }
}

@available(iOS 16.2, *)
private struct CompactTrailingView: View {
    let attributes: SportHubLiveActivityAttributes
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        if state.spoilerFree {
            Text("LIVE")
                .font(.system(size: 11, weight: .bold))
                .foregroundColor(SportHubPalette.liveRed)
        } else if let football = state.football, attributes.sport == .football {
            Text("\(football.homeScore)-\(football.awayScore)")
                .font(.system(size: 12, weight: .heavy, design: .rounded))
                .monospacedDigit()
                .foregroundColor(SportHubPalette.textPrimary)
        } else if let chess = state.chess, attributes.sport == .chess {
            Text(chess.evalText ?? "LIVE")
                .font(.system(size: 11, weight: .bold, design: .monospaced))
                .foregroundColor(SportHubPalette.chessPurple)
        } else if let cycling = state.cycling, attributes.sport == .cycling, let km = cycling.kmRemaining {
            Text("\(Int(km.rounded()))km")
                .font(.system(size: 11, weight: .bold, design: .rounded))
                .monospacedDigit()
                .foregroundColor(SportHubPalette.cyclingAmber)
        } else {
            Text("LIVE")
                .font(.system(size: 11, weight: .bold))
                .foregroundColor(SportHubPalette.liveRed)
        }
    }
}

@available(iOS 16.2, *)
private struct ExpandedLeadingView: View {
    let attributes: SportHubLiveActivityAttributes
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        if let football = state.football, attributes.sport == .football {
            HStack(spacing: 4) {
                Circle()
                    .fill(Color(hex: football.homeColor))
                    .frame(width: 8, height: 8)
                Text(football.homeTeam)
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(SportHubPalette.textPrimary)
                    .lineLimit(1)
            }
        } else {
            Image(systemName: attributes.sport.systemImage)
                .font(.system(size: 14, weight: .bold))
                .foregroundColor(Color(hex: attributes.sport.defaultAccentHex))
        }
    }
}

@available(iOS 16.2, *)
private struct ExpandedTrailingView: View {
    let attributes: SportHubLiveActivityAttributes
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        if let football = state.football, attributes.sport == .football {
            HStack(spacing: 4) {
                Text(football.awayTeam)
                    .font(.system(size: 12, weight: .bold))
                    .foregroundColor(SportHubPalette.textPrimary)
                    .lineLimit(1)
                Circle()
                    .fill(Color(hex: football.awayColor))
                    .frame(width: 8, height: 8)
            }
        } else if let cycling = state.cycling, attributes.sport == .cycling, let km = cycling.kmRemaining {
            Text("\(Int(km.rounded())) km")
                .font(.system(size: 12, weight: .bold, design: .rounded))
                .monospacedDigit()
                .foregroundColor(SportHubPalette.cyclingAmber)
        } else if let chess = state.chess, attributes.sport == .chess, !state.spoilerFree {
            Text(chess.evalText ?? "")
                .font(.system(size: 12, weight: .bold, design: .monospaced))
                .foregroundColor(SportHubPalette.chessPurple)
        } else {
            Text(state.status == .live ? "LIVE" : "")
                .font(.system(size: 11, weight: .bold))
                .foregroundColor(SportHubPalette.liveText)
        }
    }
}

@available(iOS 16.2, *)
private struct ExpandedCenterView: View {
    let attributes: SportHubLiveActivityAttributes
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        if let football = state.football, attributes.sport == .football {
            Text(state.spoilerFree ? "• - •" : "\(football.homeScore) - \(football.awayScore)")
                .font(.system(size: 18, weight: .heavy, design: .rounded))
                .monospacedDigit()
                .foregroundColor(SportHubPalette.textPrimary)
        } else {
            Text(state.spoilerFree ? state.spoilerSafeTitle : state.title)
                .font(.system(size: 13, weight: .bold))
                .foregroundColor(SportHubPalette.textPrimary)
                .lineLimit(1)
        }
    }
}

@available(iOS 16.2, *)
private struct ExpandedBottomView: View {
    let attributes: SportHubLiveActivityAttributes
    let state: SportHubLiveActivityAttributes.ContentState

    var body: some View {
        if let football = state.football, attributes.sport == .football {
            HStack {
                Text(football.competition)
                    .font(.system(size: 10, weight: .medium))
                    .foregroundColor(SportHubPalette.textSecondary)
                Spacer()
                Text(football.minute)
                    .font(.system(size: 10, weight: .bold, design: .rounded))
                    .monospacedDigit()
                    .foregroundColor(SportHubPalette.liveText)
            }
        } else if let chess = state.chess, attributes.sport == .chess, !state.spoilerFree {
            HStack {
                Text("\(chess.whitePlayer) \(chess.whiteClock ?? "")")
                    .font(.system(size: 10, weight: .medium))
                    .lineLimit(1)
                Spacer()
                Text("\(chess.blackClock ?? "") \(chess.blackPlayer)")
                    .font(.system(size: 10, weight: .medium))
                    .lineLimit(1)
            }
            .foregroundColor(SportHubPalette.textSecondary)
        } else if let cycling = state.cycling, attributes.sport == .cycling {
            HStack {
                Text(cycling.stageLabel)
                    .font(.system(size: 10, weight: .medium))
                    .lineLimit(1)
                Spacer()
                if !state.spoilerFree, let fr = cycling.bestFrench {
                    Text("FR: \(fr)")
                        .font(.system(size: 10, weight: .semibold))
                        .foregroundColor(SportHubPalette.french)
                }
            }
            .foregroundColor(SportHubPalette.textSecondary)
        } else {
            Text(state.spoilerFree ? state.spoilerSafeBody : state.subtitle)
                .font(.system(size: 10, weight: .medium))
                .foregroundColor(SportHubPalette.textSecondary)
                .lineLimit(1)
        }
    }
}
#endif

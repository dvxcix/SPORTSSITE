import SwiftUI

struct NativeAppContent: Codable, Equatable {
    enum Surface: String, CaseIterable, Identifiable {
        case feed, research, community, inbox, you

        var id: Self { self }
        var title: String { rawValue.capitalized }
    }

    enum CopySlot: String, CaseIterable, Identifiable {
        case tourGames, tourResearch, tourScan, tourCommunity, tourCreators, tourInbox
        case setupProfile, setupTeams, setupPrivacy, setupAlerts, signIn

        var id: Self { self }

        var label: String {
            switch self {
            case .tourGames: "Feed and live games"
            case .tourResearch: "Research"
            case .tourScan: "Scan Slip"
            case .tourCommunity: "Community"
            case .tourCreators: "Creator tools"
            case .tourInbox: "Inbox and You"
            case .setupProfile: "Profile"
            case .setupTeams: "Sports and teams"
            case .setupPrivacy: "Privacy"
            case .setupAlerts: "Notifications"
            case .signIn: "Sign in"
            }
        }

        var bundled: (title: String, message: String) {
            switch self {
            case .tourGames:
                ("Find picks and follow the game", "Tap Picks in Feed to see what members are playing. Open a score to follow the game play by play.")
            case .tourResearch:
                ("Compare before you pick", "Choose NBA or NFL, then a date and matchup. Open the Odds Board to see lines by sportsbook or tap a player for trends.")
            case .tourScan:
                ("Turn a screenshot into picks", "Open Compose and choose Scan Slip. Check the sportsbook and each line, then add the selections together.")
            case .tourCommunity:
                ("Find your game-day room", "Find a group in Browse. In your joined groups, open Rooms to chat or Picks to see what members are sharing.")
            case .tourCreators:
                ("Start your own community", "Start a free group or set up a paid membership for private picks. Connect Discord to manage member roles.")
            case .tourInbox:
                ("Make SlipSurge yours", "Inbox separates Activity and Messages. Open You to edit your profile, find your picks, or change alerts and appearance.")
            case .setupProfile:
                ("Make it yours", "Add the name and photo people will see on your picks and posts.")
            case .setupTeams:
                ("Follow your sports", "Choose the sports, teams, and players you want to see first.")
            case .setupPrivacy:
                ("Choose your privacy", "Decide who can see your profile and pick record.")
            case .setupAlerts:
                ("Stay in the loop", "Pick the updates you want. You can change them later in You.")
            case .signIn:
                ("Welcome back", "Sign in to join the conversation and get back to your research.")
            }
        }
    }

    struct Copy: Codable, Equatable {
        var title: String?
        var message: String?
    }

    struct Notice: Codable, Equatable, Identifiable {
        enum Icon: String, Codable, CaseIterable {
            case surge, news, basketball, football, baseball, community, gift

            var title: String { rawValue.capitalized }

            var symbol: String {
                switch self {
                case .surge: "bolt.fill"
                case .news: "megaphone.fill"
                case .basketball: "basketball.fill"
                case .football: "football.fill"
                case .baseball: "baseball.fill"
                case .community: "person.2.fill"
                case .gift: "gift.fill"
                }
            }
        }

        enum Accent: String, Codable, CaseIterable {
            case brand, blue, gold, purple
            var title: String { rawValue.capitalized }

            func color(_ palette: SlipPalette) -> Color {
                let light = palette == .light
                switch self {
                case .brand: return palette.accent
                case .blue: return Color(rgb: light ? 0x265FA1 : 0xA9D5FF)
                case .gold: return Color(rgb: light ? 0x80520F : 0xFFD098)
                case .purple: return Color(rgb: light ? 0x624194 : 0xD7B9FE)
                }
            }
        }

        enum Layout: String, Codable, CaseIterable {
            case compact, card
            var title: String { self == .compact ? "Compact" : "Card" }
        }

        let id: UUID
        var title = ""
        var message = ""
        var icon = Icon.surge
        var accent = Accent.brand
        var layout = Layout.card
        var destination: Destination?
        var startsAt: Date?
        var endsAt: Date?

        func isVisible(at date: Date) -> Bool {
            (startsAt.map { $0 <= date } ?? true) && (endsAt.map { date < $0 } ?? true)
        }
    }

    enum Destination: String, Codable, CaseIterable {
        case feed, research, nbaOdds, nflOdds, community, inbox, you, memberships, walkthrough

        var title: String {
            switch self {
            case .feed: "Open Feed"
            case .research: "Open Research"
            case .nbaOdds: "Open NBA Odds Board"
            case .nflOdds: "Open NFL Odds Board"
            case .community: "Open Community"
            case .inbox: "Open Inbox"
            case .you: "Open You"
            case .memberships: "View memberships"
            case .walkthrough: "Replay walkthrough"
            }
        }
    }

    var version = 1
    var copy: [String: Copy] = [:]
    var notices: [String: Notice] = [:]

    func text(_ slot: CopySlot) -> (title: String, message: String) {
        let original = slot.bundled
        let override = copy[slot.rawValue]
        return (override?.title ?? original.title, override?.message ?? original.message)
    }

    static func decoder() -> JSONDecoder {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { value in
            let string = try value.singleValueContainer().decode(String.self)
            guard let parsed = SidelineBoard.timestamp(string) else {
                throw DecodingError.dataCorrupted(.init(codingPath: value.codingPath, debugDescription: "Invalid app content date"))
            }
            return parsed
        }
        return decoder
    }

    static func encoder() -> JSONEncoder {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .iso8601
        return encoder
    }
}

@MainActor @Observable
final class NativeAppContentStore {
    private struct Stored: Codable {
        let content: NativeAppContent
        let receivedAt: Date
    }

    private let defaults: UserDefaults
    private let cacheKey = "nativeAppContent.published.v1"
    private let offlineLifetime: TimeInterval = 86_400
    private var receivedAt: Date?
    private var refreshing = false
    private(set) var content = NativeAppContent()

    init(defaults: UserDefaults = .standard) {
        self.defaults = defaults
        if let data = defaults.data(forKey: cacheKey),
           let previous = try? NativeAppContent.decoder().decode(Stored.self, from: data),
           previous.content.version == 1, Date.now.timeIntervalSince(previous.receivedAt) < offlineLifetime {
            content = previous.content
            receivedAt = previous.receivedAt
        }
    }

    func refresh() async {
        guard !refreshing else { return }
        refreshing = true
        defer { refreshing = false }
        do {
            let request = try SlipSurgeHTTP.request(host: SlipSurgeHTTP.site, path: "/api/mobile/app-content", timeout: 12)
            let data = try await SlipSurgeHTTP.send(request)
            let next = try NativeAppContent.decoder().decode(NativeAppContent.self, from: data)
            guard !Task.isCancelled, next.version == 1 else { return }
            let now = Date.now
            if content != next { content = next }
            receivedAt = now
            if let cached = try? NativeAppContent.encoder().encode(Stored(content: next, receivedAt: now)) {
                defaults.set(cached, forKey: cacheKey)
            }
        } catch {
            guard !Task.isCancelled, let receivedAt, Date.now.timeIntervalSince(receivedAt) >= offlineLifetime else { return }
            content = NativeAppContent()
            self.receivedAt = nil
            defaults.removeObject(forKey: cacheKey)
        }
    }
}

extension EnvironmentValues {
    @Entry var nativeAppContent = NativeAppContent()
    @Entry var openAppContentDestination: (@MainActor (NativeAppContent.Destination) -> Void)?
    @Entry var refreshAppContent: (@MainActor () async -> Void)?
}

import SwiftUI

struct NativeWelcome: View {
    enum Action { case feed, research, community, creators, inbox, signIn, createAccount }

    enum Scene: Int, CaseIterable, Identifiable {
        case games, research, scan, community, creators, inbox

        var id: Int { rawValue }

        var label: String {
            switch self {
            case .games: "Feed"
            case .research: "Research"
            case .scan: "Scan Slip"
            case .community: "Community"
            case .creators: "Create"
            case .inbox: "Inbox & You"
            }
        }

        var headline: String {
            switch self {
            case .games: "Find picks and follow the game"
            case .research: "Compare before you pick"
            case .scan: "Turn a screenshot into picks"
            case .community: "Find your game-day room"
            case .creators: "Start your own community"
            case .inbox: "Make SlipSurge yours"
            }
        }

        var detail: String {
            switch self {
            case .games: "Tap Picks in Feed to see what members are playing. Open a score to follow the game play by play."
            case .research: "Choose NBA or NFL, then a date and matchup. Open the Odds Board to see lines by sportsbook or tap a player for trends."
            case .scan: "Open Compose and choose Scan Slip. Check the sportsbook and each line, then add the selections together."
            case .community: "Find a group in Browse. In your joined groups, open Rooms to chat or Picks to see what members are sharing."
            case .creators: "Start a free group or set up a paid membership for private picks. Connect Discord to manage member roles."
            case .inbox: "Inbox separates Activity and Messages. Open You to edit your profile, find your picks, or change alerts and appearance."
            }
        }

        var practiceTitle: String {
            switch self {
            case .games: "Replay the next play"
            case .research: "Add a practice pick"
            case .scan: "Scan an example slip"
            case .community: "Try a reaction"
            case .creators: "Preview a free group"
            case .inbox: "Open an example message"
            }
        }

        var practiceResult: String {
            switch self {
            case .games: "Detroit adds a field goal. The score is 20–14."
            case .research: "Receiving yards added to the practice slip."
            case .scan: "A 6+ receptions pick is ready to add to the practice draft."
            case .community: "Your fire reaction is on the example message."
            case .creators: "The practice group is free and invite-only."
            case .inbox: "The example message is marked as read."
            }
        }

        var link: (title: String, action: Action) {
            switch self {
            case .games: ("Open Feed", .feed)
            case .research: ("Open Research", .research)
            case .scan: ("Open Feed", .feed)
            case .community: ("Browse communities", .community)
            case .creators: ("See creator options", .creators)
            case .inbox: ("Open Inbox", .inbox)
            }
        }
    }

    let isSignedIn: Bool
    var followsAccountSetup = false
    let choose: (Action) -> Void
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.dynamicTypeSize) private var textSize
    @State private var scene = Scene.games
    @State private var practiced: Set<Scene> = []

    var body: some View {
        GeometryReader { geometry in
            let wide = geometry.size.width >= 730 && !textSize.isAccessibilitySize
            let height = wide ? 302 : min(242, max(176, geometry.size.height * 0.30))
            VStack(spacing: 0) {
                header
                    .frame(maxWidth: wide ? 930 : 510)
                    .padding(.horizontal, 24)
                ScrollView {
                    Group {
                        if wide {
                            HStack(alignment: .center, spacing: 36) {
                                preview(height: height)
                                guide.frame(maxWidth: 370, alignment: .leading)
                            }
                        } else {
                            VStack(alignment: .leading, spacing: 14) {
                                if textSize.isAccessibilitySize {
                                    guide
                                } else {
                                    preview(height: height)
                                    guide
                                }
                            }
                        }
                    }
                    .frame(maxWidth: wide ? 930 : 510)
                    .padding(.horizontal, 24)
                    .padding(.vertical, 14)
                    .frame(minHeight: wide ? max(420, geometry.size.height - 190) : 0)
                    .frame(maxWidth: .infinity)
                }
                .scrollBounceBehavior(.basedOnSize)
                .id(textSize.isAccessibilitySize ? scene : nil)
                if textSize.isAccessibilitySize {
                    progress
                        .frame(maxWidth: 510)
                        .padding(.horizontal, 24)
                }
                controls
                    .frame(maxWidth: 510)
                    .padding(.horizontal, 24)
                    .padding(.vertical, 8)
            }
            .frame(maxWidth: .infinity)
        }
        .background { SlipBackdrop() }
        .environment(\.slipAppearance, .color)
        .foregroundStyle(SlipPalette.color.text)
        .tint(SlipPalette.color.accent)
        .accessibilityAddTraits(.isModal)
    }

    private var header: some View {
        HStack {
            SlipBrandLockup(width: 145)
            Spacer(minLength: 10)
            Button("Skip") { choose(.feed) }
                .font(.subheadline.weight(.semibold))
                .padding(.horizontal, 13)
                .frame(minHeight: 44)
                .background(.white.opacity(0.08), in: .capsule)
                .buttonStyle(SlipSurgePressStyle())
                .accessibilityLabel(followsAccountSetup ? "Skip walkthrough" : "Skip introduction")
        }
    }

    private func preview(height: CGFloat) -> some View {
        VStack(spacing: 8) {
            TabView(selection: $scene) {
                ForEach(Scene.allCases) { item in
                    WelcomeFeaturePreview(scene: item, active: item == scene, practiced: practiced.contains(item))
                        .tag(item)
                        .dynamicTypeSize(...DynamicTypeSize.large)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))
            .frame(height: height)
            .accessibilityHidden(true)

            progress
        }
    }

    private var progress: some View {
        HStack {
            if !textSize.isAccessibilitySize {
                Text("Practice").font(.caption)
            }
            Spacer()
            Text("\(scene.rawValue + 1) of \(Scene.allCases.count)")
                .font(.caption.weight(.medium))
                .monospacedDigit()
                .contentTransition(reduceMotion ? .identity : .numericText())
                .accessibilityLabel("Walkthrough progress")
                .accessibilityValue("Step \(scene.rawValue + 1) of \(Scene.allCases.count)")
        }
        .foregroundStyle(SlipPalette.color.text.opacity(0.73))
    }

    private var guide: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text(scene.label)
                .font(.subheadline.weight(.bold))
                .foregroundStyle(SlipPalette.color.accent)
                .contentTransition(reduceMotion ? .identity : .opacity)
            Text(scene.headline)
                .font(.system(.largeTitle, weight: .black))
                .accessibilityAddTraits(.isHeader)
                .fixedSize(horizontal: false, vertical: true)
                .contentTransition(reduceMotion ? .identity : .opacity)

            if textSize.isAccessibilitySize { practiceControl }
            Text(scene.detail)
                .font(.subheadline)
                .foregroundStyle(SlipPalette.color.text.opacity(0.80))
                .fixedSize(horizontal: false, vertical: true)
                .contentTransition(reduceMotion ? .identity : .opacity)
            if !textSize.isAccessibilitySize { practiceControl }
            else if practiced.contains(scene) {
                Text(scene.practiceResult).font(.subheadline).foregroundStyle(.secondary)
            }

            Button { choose(scene.link.action) } label: {
                Label(scene.link.title, slipSymbol: "arrow.up.right")
                    .font(.subheadline.weight(.semibold))
                    .frame(minHeight: 44)
            }
            .buttonStyle(SlipSurgePressStyle())
            .foregroundStyle(SlipPalette.color.accent)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private var practiceControl: some View {
        let complete = practiced.contains(scene)
        return Button {
            let current = scene
            withAnimation(reduceMotion ? nil : .smooth(duration: 0.24)) {
                if complete { practiced.remove(current) }
                else { practiced.insert(current) }
            }
        } label: {
            Label(complete ? "Reset practice" : scene.practiceTitle,
                  slipSymbol: complete ? "arrow.counterclockwise" : "hand.tap")
                .font(.subheadline.weight(.bold))
                .padding(.horizontal, 12)
                .frame(minHeight: 44)
                .background(.white.opacity(0.08), in: .capsule)
        }
        .buttonStyle(SlipSurgePressStyle())
        .accessibilityValue(complete ? scene.practiceResult : "")
        .sensoryFeedback(.selection, trigger: complete)
    }

    private var controls: some View {
        VStack(spacing: 3) {
            HStack(spacing: 12) {
                if scene != Scene.allCases.first {
                    Button("Back", slipSymbol: "chevron.backward") { move(to: scene.rawValue - 1) }
                        .font(.subheadline.weight(.bold))
                        .frame(minHeight: 48)
                        .buttonStyle(SlipSurgePressStyle())
                }
                Button {
                    if scene == Scene.allCases.last { choose(.feed) }
                    else { move(to: scene.rawValue + 1) }
                } label: {
                    Text(scene == Scene.allCases.last ? "Start exploring" : "Next")
                        .font(.headline)
                        .frame(maxWidth: .infinity, minHeight: 48)
                        .foregroundStyle(Color(rgb: 0x102000))
                        .background(SlipPalette.iconGradient, in: .capsule)
                }
                .buttonStyle(SlipSurgePressStyle())
            }

            if !isSignedIn {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 24) { accountActions }.fixedSize(horizontal: true, vertical: false)
                    VStack(spacing: 0) { accountActions }
                }
                .font(.subheadline.weight(.semibold))
                .buttonStyle(SlipSurgePressStyle())
            }
        }
    }

    @ViewBuilder private var accountActions: some View {
        Button("Sign in") { choose(.signIn) }.frame(minHeight: 44)
        Button("Join free") { choose(.createAccount) }
            .frame(minHeight: 44)
            .foregroundStyle(SlipPalette.color.accent)
    }

    private func move(to index: Int) {
        guard let next = Scene(rawValue: index) else { return }
        withAnimation(reduceMotion ? nil : .smooth(duration: 0.25)) { scene = next }
    }
}

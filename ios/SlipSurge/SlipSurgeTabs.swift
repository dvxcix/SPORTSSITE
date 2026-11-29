import SwiftUI

struct SlipSurgeTabs: View {
    let account: AccountStore
    @Binding var appearance: Appearance
    @Binding var incomingURL: URL?
    @Binding var notificationOpen: InboxNotificationOpen?
    @Environment(\.slipPalette) private var slipPalette
    @Environment(\.scenePhase) private var phase
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    enum Destination: String, CaseIterable {
        case feed = "Feed", research = "Research", community = "Community", inbox = "Inbox", you = "You"

        var glyph: SlipGlyph {
            switch self {
            case .feed: .feed
            case .research: .research
            case .community: .community
            case .inbox: .inbox
            case .you: .you
            }
        }
    }
    @State private var selected = Destination.feed
    @State private var announcements: SiteAnnouncements?
    @State private var appContent = NativeAppContentStore()
    @State private var dismissedBannerVersion: String?
    @State private var release: SiteAnnouncements.Release?
    @State private var dismissedReleases: Set<UUID> = []
    @State private var syncingReleases = Set<UUID>()
    @State private var closingRelease = false
    @State private var releaseOwner: UUID?
    @State private var sitePresentation: SitePresentation?
    @State private var spotlight: NativeSpotlight?
    @State private var profilePresentation: SitePresentation?
    @State private var pendingProfilePresentation: SitePresentation?
    @State private var researchPath: [ResearchPresentation] = []
    @State private var oddsFilterSheet: ResearchOddsFilterSheet?
    @State private var discoverDestination: DiscoverDestination?
    @State private var inboxSection = InboxSection.activity
    @State private var inboxNavigationRevision = 0
    @State private var opensAccountSettings = false
    @State private var opensAccountSetup = false
    @AppStorage("hasSeenNativeIntroduction") private var hasSeenNativeIntroduction = false
    @State private var launchReveal = true
    @State private var launchOpening = SlipLaunchReveal.Opening.cold
    @State private var returnedFromBackground = false
    @State private var suppressIntroduction = false
    @State private var replaysIntroduction = false
    @State private var opensIntroductionRegistration = false
    @State private var inboxUnread = InboxUnread()
    @State private var feedSelection: NativeFeedSelection?
    @State private var feedTopRequest = 0
    @State private var emojiLibrary = NativeEmojiLibrary()
    @State private var researchPreferences = MemberResearchPreferenceStore()
    @State private var resume = NativeResumeStore()
    @State private var choseDestination = false
    @State private var keyboardVisible = false
    @State private var socialDetails = SocialDetailVisibility()
    @State private var incomingNavigation = IncomingNavigation()

    private struct SitePresentation: Identifiable {
        let id = UUID()
        let target: NativeSiteLink
    }

    private struct ResearchPresentation: Hashable {
        let id = UUID()
        let link: ResearchDeepLink
    }

    private var canShowLaunch: Bool {
        incomingURL == nil && notificationOpen == nil &&
            !account.needsNewPassword && !account.needsVerification
    }

    private var showsPostSetupWalkthrough: Bool {
        guard let memberID = account.memberID, account.pendingSetupWalkthrough == memberID else { return false }
        return selected == .feed && !opensAccountSetup && !opensIntroductionRegistration &&
            profilePresentation == nil && sitePresentation == nil && spotlight == nil && release == nil
    }

    private var showsNativeWelcome: Bool {
        canShowLaunch && (showsPostSetupWalkthrough ||
            (!suppressIntroduction && (replaysIntroduction || !hasSeenNativeIntroduction)))
    }

    private var showsLaunchReveal: Bool {
        canShowLaunch && launchReveal && !reduceMotion
    }

    private var appSheet: Binding<SitePresentation?> {
        Binding(get: { release == nil ? sitePresentation : nil }, set: { if release == nil { sitePresentation = $0 } })
    }

    private var resumeBanner: NativeResumeOffer? {
        guard release == nil, sitePresentation == nil, profilePresentation == nil, spotlight == nil,
              let offer = resume.offer else { return nil }
        return NativeResumeOffer(offer: offer, open: {
            resume.select(offer)
            _ = routeLink(offer.url, track: false)
        }, dismiss: resume.dismiss)
    }

    private var tabContents: some View {
        TabView(selection: Binding(get: { selected }, set: selectTab)) {
            NavigationStack {
                FeedView(api: FeedAPI(account: account, userID: account.memberID), opensSelection: $feedSelection,
                    scrollToTopRequest: feedTopRequest, resumeOffer: resumeBanner, ultimateCampaign: announcements?.ultimateCampaign)
                    .environment(\.nativeResumeActive, selected == .feed && sitePresentation == nil)
            }
            .environment(\.socialTab, .feed)
            .toolbar(.hidden, for: .tabBar)
            .id(account.memberID)
            .tabItem { Label(Destination.feed.rawValue, glyph: Destination.feed.glyph.rawValue) }
            .tag(Destination.feed)

            NavigationStack(path: $researchPath) {
                ResearchHome(account: account)
                    .safeAreaInset(edge: .top, spacing: 0) {
                        if selected == .research, let resumeBanner { resumeBanner }
                    }
                    .navigationDestination(for: ResearchPresentation.self) { route in
                        let book = researchPreferences.read(for: account.memberID)?.preferences.primaryBook
                        LinkedResearchView(account: account, link: route.link, preferredBook: book)
                            .id(route.id)
                    }
            }
            .toolbar(.hidden, for: .tabBar)
            .id(account.memberID)
            .environment(\.nativeResumeActive, selected == .research && sitePresentation == nil)
            .tabItem { Label(Destination.research.rawValue, glyph: Destination.research.glyph.rawValue) }
            .tag(Destination.research)

            NavigationStack {
                DiscoverView(api: DiscoverAPI(account: account, userID: account.memberID),
                    opensDestination: $discoverDestination, opensJoined: true)
            }
            .environment(\.socialTab, .community)
            .toolbar(.hidden, for: .tabBar)
            .id(account.memberID)
            .tabItem { Label(Destination.community.rawValue, glyph: Destination.community.glyph.rawValue) }
            .tag(Destination.community)

            NavigationStack {
                InboxView(account: account, section: $inboxSection, notificationOpen: $notificationOpen,
                    active: selected == .inbox, unread: inboxUnread) { selectTab(.you) }
            }
            .environment(\.socialTab, .inbox)
            .toolbar(.hidden, for: .tabBar)
            .id(account.memberID)
            .id(inboxNavigationRevision)
            .tabItem { Label(Destination.inbox.rawValue, glyph: Destination.inbox.glyph.rawValue) }
            .badge(inboxUnread.total(for: account.memberID))
            .tag(Destination.inbox)

            NavigationStack {
                Group {
                    if let userID = account.memberID, !account.needsNewPassword, !account.needsVerification {
                        MemberProfileView(api: .init(account: account, userID: userID), target: userID.uuidString, isYouTab: true)
                            .navigationDestination(isPresented: $opensAccountSettings) {
                                AccountView(account: account, appearance: $appearance, replayIntroduction: replayIntroduction)
                            }
                            .toolbar {
                                ToolbarItem(placement: .topBarLeading) {
                                    Button("Account and settings", systemImage: "gearshape") { opensAccountSettings = true }.slipNativeIcon("gearshape")
                                        .tint(slipPalette == .color ? Color(rgb: 0xB9C5CC) : slipPalette.accent)
                                }
                            }
                    } else {
                        AccountView(account: account, appearance: $appearance, isYou: true)
                    }
                }
                .navigationDestination(isPresented: $opensAccountSetup) {
                    NativeOnboarding(account: account) {
                        opensAccountSetup = false
                        selectTab(.feed)
                    }
                }
            }
            .environment(\.socialTab, .you)
            .toolbar(.hidden, for: .tabBar)
            .id(account.user?.id)
            .tabItem { Label(Destination.you.rawValue, glyph: Destination.you.glyph.rawValue) }
            .tag(Destination.you)
        }
    }

    var body: some View {
        VStack(spacing: 0) {
            // Each NavigationStack gets the remaining height in both iPad layouts.
            tabContents.frame(maxWidth: .infinity, maxHeight: .infinity)
            if !keyboardVisible && !socialDetails.showsDetail(in: selected) {
                SlipSurgeTabBar(selection: selected, profile: account.memberID == nil ? nil : account.profileIdentity,
                    unread: inboxUnread.total(for: account.memberID), select: selectTab)
                    .frame(maxWidth: .infinity)
            }
        }
        .background { SlipBackdrop() }
        .tint(slipPalette.accent)
        .environment(socialDetails)
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in keyboardVisible = true }
        .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in keyboardVisible = false }
        .environment(\.nativeEmojiLibrary, emojiLibrary)
        .environment(\.memberResearchPreferences, researchPreferences)
        .environment(\.nativeResume, resume)
        .environment(\.incomingNavigation, incomingNavigation)
        .environment(\.presentOddsFilters, { oddsFilterSheet = $0 })
        .environment(\.presentNativeSpotlight, presentSpotlight)
        .environment(\.openURL, OpenURLAction(handler: openLink))
        .task { await emojiLibrary.refresh() }
        .onChange(of: phase) { _, current in if current == .active { Task { await emojiLibrary.refresh() } } }
        .safeAreaInset(edge: .top, spacing: 0) {
            VStack(spacing: 5) {
                if let banner = announcements?.banner, banner.isActive, !banner.message.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                   dismissedBannerVersion != banner.updatedAt {
                    SiteAnnouncementBanner(banner: banner) { dismissedBannerVersion = banner.updatedAt }
                        .environment(\.openURL, OpenURLAction(handler: openLink))
                }
            }
        }
        .accessibilityHidden(showsLaunchReveal || showsNativeWelcome)
        .allowsHitTesting(!showsLaunchReveal && !showsNativeWelcome)
        .overlay {
            if showsNativeWelcome {
                NativeWelcome(isSignedIn: account.user != nil, followsAccountSetup: showsPostSetupWalkthrough,
                    choose: finishIntroduction)
                    .accessibilityHidden(showsLaunchReveal)
                    .allowsHitTesting(!showsLaunchReveal)
                    .transition(.opacity)
            }
        }
        .overlay {
            if showsLaunchReveal {
                SlipLaunchReveal(opening: launchOpening, dismiss: endLaunchReveal).transition(.opacity)
            }
        }
        .sheet(item: releaseSheet, onDismiss: {
            closingRelease = false
            presentQueuedProfileOrRelease()
        }) { current in
            NavigationStack {
                ReleaseAnnouncementView(release: current, queueCount: remainingReleases.count) {
                    dismissRelease(current)
                }
                .navigationTitle("What’s New")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .cancellationAction) {
                        Button("Dismiss release", systemImage: "xmark") { dismissRelease(current) }.slipNativeIcon("xmark")
                            .labelStyle(.iconOnly)
                    }
                }
            }
            .environment(\.openURL, OpenURLAction(handler: openLink))
            .sheet(item: $sitePresentation) { site in siteSheet(site) }
        }
        .sheet(item: appSheet, onDismiss: presentQueuedProfileOrRelease) { site in siteSheet(site) }
        .sheet(item: $oddsFilterSheet) { sheet in sheet }
        .sheet(item: $spotlight, onDismiss: presentNextRelease) { feature in
            NativeFeatureSpotlight(spotlight: feature, account: account, appearance: $appearance) {
                spotlight = nil
                selectTab(.community)
                discoverDestination = .creators
            }
            .environment(\.presentNativeSpotlight, nil)
        }
        .fullScreenCover(item: $profilePresentation, onDismiss: presentNextRelease) { site in
            NavigationStack {
                NativeLinkedSiteView(account: account, target: site.target, appearance: $appearance)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Close profile", systemImage: "xmark") { profilePresentation = nil }.slipNativeIcon("xmark").labelStyle(.iconOnly)
                        }
                    }
            }
            .environment(\.openURL, OpenURLAction(handler: openLink))
            .environment(\.nativeEmojiLibrary, emojiLibrary)
        }
        .sheet(isPresented: $opensIntroductionRegistration) {
            NavigationStack { EmailAccountForm(account: account, flow: .registration) }
                .environment(\.openURL, OpenURLAction(handler: openLink))
        }
        .task { await account.restore() }
        .onChange(of: selected) { oddsFilterSheet = nil }
        .onChange(of: reduceMotion, initial: true) { _, reduced in
            if reduced { launchReveal = false }
        }
        .task(id: showsLaunchReveal) {
            guard showsLaunchReveal else { return }
            do { try await Task.sleep(for: launchOpening.hold) } catch { return }
            endLaunchReveal()
        }
        .task(id: account.memberID) { await account.refreshProfileIdentity() }
        .task(id: account.memberID) { await account.refreshMembershipAccess() }
        .task(id: account.memberID) { await resume.refresh(account: account, userID: account.memberID) }
        .task(id: account.memberID) { await applyLaunchPreference() }
        .task(id: InboxUnread.Scope(memberID: account.memberID, active: phase == .active)) {
            if phase == .active { await inboxUnread.observe(account: account) }
        }
        .task(id: account.memberID) {
            let userID = account.memberID
            alignReleaseOwner(userID)
            await refreshAnnouncements(for: userID)
            while !Task.isCancelled {
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
                if phase == .active { await refreshAnnouncements(for: userID) }
            }
        }
        .onChange(of: account.memberID) { _, memberID in
            if memberID != nil, notificationOpen != nil { presentInbox(section: .activity) }
        }
        .onChange(of: account.needsNewPassword) { _, ready in
            if ready {
                bypassIntroduction()
                selected = .you
            }
        }
        .onChange(of: account.user?.id) { _, signedIn in
            if signedIn != nil { opensIntroductionRegistration = false }
            if signedIn != nil, spotlight == nil, !account.onboardingComplete, !account.needsNewPassword, !account.needsVerification {
                bypassIntroduction()
                selected = .you
                opensAccountSetup = true
            }
        }
        .onChange(of: notificationOpen, initial: true) { _, request in
            guard request != nil else { return }
            incomingNavigation.receivedLink()
            spotlight = nil
            bypassIntroduction()
            presentInbox(section: .activity)
        }
        .onChange(of: incomingURL, initial: true) { routeIncomingURL() }
        .onChange(of: account.didRestoreAccount) { routeIncomingURL() }
        .onChange(of: phase) { _, phase in
            if phase == .active {
                if returnedFromBackground {
                    returnedFromBackground = false
                    launchOpening = .returnToApp
                    launchReveal = canShowLaunch && !reduceMotion
                }
                Task {
                    await account.restore()
                    await account.refreshMembershipAccess()
                    await account.refreshProfileIdentity()
                    await refreshAnnouncements(for: account.memberID)
                    await resume.refresh(account: account, userID: account.memberID)
                }
            } else if phase == .background {
                returnedFromBackground = true
                launchReveal = false
                Task { await resume.flush(account: account) }
            }
        }
        .task(id: phase == .active) {
            guard phase == .active else { return }
            while !Task.isCancelled {
                await appContent.refresh()
                do { try await Task.sleep(for: .seconds(60)) } catch { return }
            }
        }
        .environment(\.nativeAppContent, appContent.content)
        .environment(\.openAppContentDestination, openAppContent)
        .environment(\.refreshAppContent, { await appContent.refresh() })
    }

    private func endLaunchReveal() {
        withAnimation(reduceMotion ? nil : .easeOut(duration: 0.16)) { launchReveal = false }
        presentNextRelease()
    }

    private func bypassIntroduction() {
        suppressIntroduction = true
        launchReveal = false
        replaysIntroduction = false
    }

    private func replayIntroduction() {
        suppressIntroduction = false
        replaysIntroduction = true
        launchOpening = .cold
        launchReveal = true
    }

    private func finishIntroduction(_ action: NativeWelcome.Action) {
        if showsPostSetupWalkthrough { account.dismissSetupWalkthrough() }
        withAnimation(reduceMotion ? nil : .easeOut(duration: 0.22)) {
            hasSeenNativeIntroduction = true
            replaysIntroduction = false
            launchReveal = false
        }
        switch action {
        case .feed: selectTab(.feed)
        case .research: selectTab(.research)
        case .community:
            selectTab(.community)
            discoverDestination = .browseCommunities
        case .creators:
            selectTab(.community)
            presentSpotlight(.creators)
        case .inbox: selectTab(.inbox)
        case .signIn: selectTab(.you)
        case .createAccount:
            selectTab(.you)
            opensIntroductionRegistration = account.user == nil
        }
        presentNextRelease()
    }

    private func presentSpotlight(_ feature: NativeSpotlight) {
        guard release == nil, !closingRelease, sitePresentation == nil, profilePresentation == nil,
              spotlight == nil, !opensIntroductionRegistration else { return }
        spotlight = feature
    }

    private func selectTab(_ tab: Destination) {
        choseDestination = true
        if selected == .feed, tab == .feed, !socialDetails.showsDetail(in: .feed) { feedTopRequest += 1 }
        selected = tab
        switch tab {
        case .community: resume.record(.init(path: "/community", title: "Community"), account: account, interaction: true)
        case .you: resume.record(.init(path: "/account", title: "You"), account: account, interaction: true)
        case .feed, .research, .inbox: break
        }
    }

    private func openAppContent(_ destination: NativeAppContent.Destination) {
        switch destination {
        case .feed: selectTab(.feed)
        case .research:
            researchPath = []
            selectTab(.research)
        case .nbaOdds, .nflOdds:
            let path = destination == .nbaOdds ? "the-paint" : "the-sideline"
            if let link = URL(string: "slipsurge-app://site/\(path)?view=odds-board") {
                _ = routeLink(link, track: true)
            }
        case .community: selectTab(.community)
        case .inbox: presentInbox(section: .activity)
        case .you: selectTab(.you)
        case .memberships: sitePresentation = .init(target: .pricing)
        case .walkthrough: replayIntroduction()
        }
    }

    private var remainingReleases: [SiteAnnouncements.Release] {
        (announcements?.entries ?? []).filter { !dismissedReleases.contains($0.id) }
    }

    private var releaseSheet: Binding<SiteAnnouncements.Release?> {
        Binding(get: { release }, set: { next in
            if next == nil, let release { dismissRelease(release) }
        })
    }

    private func alignReleaseOwner(_ userID: UUID?) {
        guard releaseOwner != userID else { return }
        releaseOwner = userID
        dismissedReleases = userID.map { ReleaseDismissals.pending(for: $0) } ?? []
        if release != nil {
            closingRelease = true
            release = nil
        }
        announcements = nil
    }

    private func refreshAnnouncements(for userID: UUID?) async {
        guard account.memberID == userID else { return }
        alignReleaseOwner(userID)
        async let syncing: Void = syncReleaseDismissals(for: userID)
        if let result = try? await SiteAnnouncementsAPI(account: account, userID: userID).read(),
           !Task.isCancelled, account.memberID == userID, releaseOwner == userID {
            announcements = result
            presentNextRelease()
        }
        await syncing
    }

    private func presentNextRelease() {
        guard release == nil, !closingRelease, let userID = account.memberID, userID == releaseOwner,
              !opensAccountSetup, !FirstMemberStep.isActive(for: userID),
              sitePresentation == nil, profilePresentation == nil, spotlight == nil,
              oddsFilterSheet == nil, !opensIntroductionRegistration, !showsNativeWelcome, !showsLaunchReveal else { return }
        release = remainingReleases.first
    }

    private func presentQueuedProfileOrRelease() {
        if let pendingProfilePresentation {
            self.pendingProfilePresentation = nil
            profilePresentation = pendingProfilePresentation
        } else {
            presentNextRelease()
        }
    }

    private func dismissRelease(_ current: SiteAnnouncements.Release) {
        guard release?.id == current.id, let userID = account.memberID, userID == releaseOwner else { return }
        dismissedReleases.insert(current.id)
        ReleaseDismissals.enqueue(current.id, for: userID)
        closingRelease = true
        release = nil
        Task { await syncReleaseDismissals(for: userID) }
    }

    private func syncReleaseDismissals(for userID: UUID?) async {
        guard let userID, userID == account.memberID, !syncingReleases.contains(userID) else { return }
        syncingReleases.insert(userID)
        defer { syncingReleases.remove(userID) }
        let api = SiteAnnouncementsAPI(account: account, userID: userID)
        for id in ReleaseDismissals.pending(for: userID) {
            guard !Task.isCancelled, userID == account.memberID else { return }
            do {
                try await api.dismiss(id)
                ReleaseDismissals.confirm(id, for: userID)
            } catch let response as SlipSurgeHTTP.Status where response.code == 404 {
                ReleaseDismissals.confirm(id, for: userID)
            } catch {
                return
            }
        }
    }

    private func applyLaunchPreference() async {
        guard let userID = account.memberID else {
            researchPreferences.apply(nil, for: nil)
            return
        }
        guard let options = try? await MemberResearchPreferencesAPI(account: account, userID: userID).load(),
              !Task.isCancelled, account.memberID == userID else { return }
        guard researchPreferences.read(for: userID) == nil else { return }
        researchPreferences.apply(options, for: userID)
        if !choseDestination, selected == .feed, sitePresentation == nil, let url = options.launch {
            _ = routeLink(url, track: false)
        }
    }

    private func routeIncomingURL() {
        guard let url = incomingURL else { return }
        // Community's navigation stack is recreated when the saved account appears.
        if !account.didRestoreAccount, case .community = NativeSiteLink(url) { return }

        incomingNavigation.receivedLink()
        spotlight = nil
        bypassIntroduction()
        incomingURL = nil
        _ = openLink(url)
    }

    private func openLink(_ url: URL) -> OpenURLAction.Result {
        routeLink(url, track: true)
    }

    private func routeLink(_ url: URL, track: Bool) -> OpenURLAction.Result {
        if let link = ResearchDeepLink(url) {
            oddsFilterSheet = nil
            choseDestination = true
            pendingProfilePresentation = nil
            sitePresentation = nil
            profilePresentation = nil
            researchPath = [ResearchPresentation(link: link)]
            selected = .research
            if track, let target = NativeResumeLocation.destination(url) { resume.record(target, account: account, interaction: true) }
            return .handled
        }
        guard let link = NativeSiteLink(url) else { return .systemAction }
        oddsFilterSheet = nil
        choseDestination = true
        pendingProfilePresentation = nil
        if track, let target = NativeResumeLocation.destination(url) { resume.record(target, account: account, interaction: true) }
        switch link {
        case .profile where release == nil:
            let profile = SitePresentation(target: link)
            if sitePresentation == nil { profilePresentation = profile }
            else {
                pendingProfilePresentation = profile
                sitePresentation = nil
            }
        case .feed(let feed):
            sitePresentation = nil
            profilePresentation = nil
            feedSelection = feed
            selected = .feed
        case .account:
            sitePresentation = nil
            profilePresentation = nil
            opensAccountSettings = account.memberID != nil && url.path.split(separator: "/").last == "settings"
            selected = .you
        case .notifications, .messages:
            notificationOpen = nil
            presentInbox(section: link == .notifications ? .activity : .messages)
        case .launch:
            if let target = researchPreferences.read(for: account.memberID)?.launch {
                return routeLink(target, track: track)
            }
            sitePresentation = nil
            selected = .feed
        case .discover(.scores):
            profilePresentation = nil
            sitePresentation = .init(target: link)
        case .discover(let destination):
            sitePresentation = nil
            profilePresentation = nil
            discoverDestination = destination
            selected = .community
        case .community(let slug, let section) where !link.needsMember || account.memberID != nil:
            sitePresentation = nil
            profilePresentation = nil
            discoverDestination = .community(slug, section)
            selected = .community
        case .channels where account.memberID != nil:
            sitePresentation = nil
            profilePresentation = nil
            discoverDestination = .liveRooms
            selected = .community
        case .channel(let slug) where account.memberID != nil:
            sitePresentation = nil
            profilePresentation = nil
            discoverDestination = .liveRoom(slug)
            selected = .community
        default:
            sitePresentation = SitePresentation(target: link)
        }
        return .handled
    }

    private func presentInbox(section: InboxSection) {
        choseDestination = true
        oddsFilterSheet = nil
        sitePresentation = nil
        profilePresentation = nil
        pendingProfilePresentation = nil
        inboxNavigationRevision += 1
        inboxSection = section
        selected = .inbox
    }

    @ViewBuilder private func siteSheet(_ site: SitePresentation) -> some View {
        switch site.target {
        case .information(let page):
            InformationNavigation(page: page, account: account)
        default:
            NavigationStack {
                NativeLinkedSiteView(account: account, target: site.target, appearance: $appearance)
                    .toolbar {
                        ToolbarItem(placement: .cancellationAction) {
                            Button("Close", systemImage: "xmark") { sitePresentation = nil }.slipNativeIcon("xmark").labelStyle(.iconOnly)
                        }
                    }
            }
            .environment(\.openURL, OpenURLAction(handler: openLink))
            .environment(\.nativeEmojiLibrary, emojiLibrary)
            .environment(\.memberResearchPreferences, researchPreferences)
            .environment(\.presentNativeSpotlight, nil)
        }
    }

}

struct NativeResumeOffer: View {
    let offer: NativeResumeStore.Offer
    let open: () -> Void
    let dismiss: () -> Void
    @Environment(\.slipPalette) private var slipPalette

    var body: some View {
        let content = HStack(spacing: 4) {
            Button(action: open) {
                HStack(spacing: 9) {
                    SlipSymbol("clock.arrow.circlepath").font(.title3)
                        .foregroundStyle(slipPalette.accent)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Continue where you left off").font(.caption).foregroundStyle(.secondary)
                        Text(offer.title).font(.subheadline.weight(.semibold)).lineLimit(1)
                    }
                    Spacer(minLength: 2)
                    SlipSymbol("arrow.right").font(.caption.weight(.semibold)).accessibilityHidden(true)
                }
                .frame(minHeight: 45)
                .contentShape(.rect)
            }
            .buttonStyle(SlipSurgePressStyle())
            Button("Dismiss resume offer", slipSymbol: "xmark", action: dismiss)
                .labelStyle(.iconOnly).font(.caption.weight(.semibold))
                .buttonStyle(.borderless).frame(minWidth: 44, minHeight: 44)
        }
        .foregroundStyle(slipPalette.text).padding(.leading, 12).padding(.vertical, 3)
        Group {
            if #available(iOS 26, *) { content.glassEffect(.regular, in: .rect(cornerRadius: 18)) }
            else { content.background(.regularMaterial, in: .rect(cornerRadius: 18)) }
        }.padding(.horizontal, 14).padding(.vertical, 5)
    }
}

private struct ResearchHome: View {
    let account: AccountStore
    @Environment(\.slipPalette) private var slipPalette
    @Environment(\.dynamicTypeSize) private var textSize
    @Environment(\.memberResearchPreferences) private var preferences
    @State private var dugoutAvailable = false
    private var book: String? { preferences?.read(for: account.memberID)?.preferences.primaryBook }
    private var columns: [GridItem] {
        [GridItem(textSize.isAccessibilitySize ? .flexible() : .adaptive(minimum: 245), spacing: 12, alignment: .top)]
    }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 19) {
                NativeAppNoticeSlot(.research)
                LazyVGrid(columns: columns, spacing: 12) {
                    leagueCards
                }
                if let id = account.memberID {
                    Text("Tools").font(.headline).accessibilityAddTraits(.isHeader)
                    LazyVGrid(columns: columns, spacing: 12) { tools(for: id) }
                }
                if account.showsUltimateOffer {
                    UltimateSpotlightButton(account: account)
                }
            }
            .padding()
            .frame(maxWidth: 920)
            .frame(maxWidth: .infinity)
        }
        .navigationTitle("Research")
        .background { SlipBackdrop() }
        .foregroundStyle(slipPalette.text)
        .task(id: account.memberID) {
            guard let userID = account.memberID else { dugoutAvailable = false; return }
            let allowed = (try? await DugoutAPI(account: account, userID: userID).available()) == true
            if !Task.isCancelled, userID == account.memberID { dugoutAvailable = allowed }
        }
    }

    @ViewBuilder private var leagueCards: some View {
        leagueCard("NFL", color: Color(rgb: 0x5C9EE3)) {
            NavigationLink { sideline(.core) } label: {
                leagueTitle("The Sideline", league: "NFL", fallback: "football")
            }
            leagueShortcut("Odds Board", league: "NFL", glyph: .oddsBoard) { sideline(.oddsBoard) }
        }
        leagueCard("NBA", color: Color(rgb: 0xF19161)) {
            NavigationLink { court(.research) } label: {
                leagueTitle("The Court", league: "NBA", fallback: "basketball")
            }
            leagueShortcut("Odds Board", league: "NBA", glyph: .oddsBoard) { court(.oddsBoard) }
        }
        if let userID = account.memberID, dugoutAvailable {
            leagueCard("MLB", color: Color(rgb: 0x7899DF)) {
                NavigationLink { DugoutView(api: .init(account: account, userID: userID)) } label: {
                    leagueTitle("The Dugout", league: "MLB", fallback: "baseball")
                }
            }
        }
    }

    private func sideline(_ entry: SidelineView.Entry) -> SidelineView {
        SidelineView(api: account.memberID.map { SidelineAPI(scope: .member(account, $0)) } ?? SidelineAPI(), entry: entry, book: book)
    }

    private func court(_ entry: CourtView.Entry) -> CourtView {
        CourtView(scope: account.memberID.map { .member(account, $0) } ?? .preview, entry: entry, book: book)
    }

    @ViewBuilder private func tools(for id: UUID) -> some View {
        tool("Workspace", symbol: "square.grid.2x2", detail: "Watchlist, comparisons and notes") {
            ResearchLibraryView(api: ResearchLibraryAPI(account: account, userID: id))
        }
        tool("My Picks", symbol: "list.clipboard", detail: "Open picks and results") {
            MyPicksView(api: DiscoverAPI(account: account, userID: id))
        }
        tool("Matrix Marketplace", symbol: "storefront", detail: nil) {
            NativeMarketplaceView(api: .init(account: account, userID: id), userID: id, target: .init())
        }
    }

    private func leagueCard<Content: View>(_ league: String, color: Color,
        @ViewBuilder content: () -> Content) -> some View {
        VStack(alignment: .leading, spacing: 2, content: content)
            .buttonStyle(SlipSurgePressStyle())
            .padding(.horizontal, 14).padding(.vertical, 6)
            .background(alignment: .topLeading) {
                RoundedRectangle(cornerRadius: 16).fill(slipPalette.surface)
            }
            .overlay(alignment: .topLeading) {
                RoundedRectangle(cornerRadius: 16).strokeBorder(color.opacity(0.30)).allowsHitTesting(false)
            }
            .accessibilityElement(children: .contain)
            .accessibilityLabel("\(league) research")
    }

    private func leagueTitle(_ title: String, league: String, fallback: String) -> some View {
        HStack(spacing: 12) {
            ResearchArtwork(urls: LeagueArtwork.logo(league).map { [$0] } ?? [], fallback: fallback, pointSize: 46)
                .frame(width: 42, height: 42)
            VStack(alignment: .leading, spacing: 3) {
                Text(league).font(.caption.weight(.semibold)).foregroundStyle(slipPalette.secondaryText)
                Text(title).font(.title3.weight(.bold))
            }
            Spacer(minLength: 4)
            chevron
        }
        .padding(.vertical, 8)
        .frame(minHeight: 60)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    private func leagueShortcut<Destination: View>(_ title: String, league: String, glyph: SlipGlyph,
        @ViewBuilder destination: () -> Destination) -> some View {
        VStack(spacing: 0) {
            Divider()
            NavigationLink(destination: destination) {
                HStack {
                    Label(title, glyph: glyph.rawValue).font(.subheadline.weight(.semibold))
                    Spacer(minLength: 4)
                    chevron
                }
                .frame(minHeight: 44)
                .contentShape(.rect)
            }
            .accessibilityLabel("\(league) \(title)")
        }
    }

    private func tool<Destination: View>(_ title: String, symbol: String, detail: String?,
        @ViewBuilder destination: () -> Destination) -> some View {
        NavigationLink(destination: destination) {
            HStack(spacing: 11) {
                SlipGlyph.view(symbol, size: 23).frame(width: 37, height: 37)
                VStack(alignment: .leading, spacing: 3) {
                    Text(title).font(.subheadline.weight(.semibold))
                    if let detail { Text(detail).font(.caption).foregroundStyle(slipPalette.secondaryText) }
                }
                Spacer(minLength: 4)
                chevron
            }
            .padding(.horizontal, 12).padding(.vertical, 7)
            .frame(minHeight: 55)
            .background(slipPalette.surface, in: .rect(cornerRadius: 13))
            .contentShape(.rect)
        }
        .buttonStyle(SlipSurgePressStyle())
    }

    private var chevron: some View {
        SlipSymbol("chevron.right").font(.footnote.weight(.semibold))
            .foregroundStyle(.tertiary).accessibilityHidden(true)
    }
}

import SwiftUI

struct FeedComposerView: View {
    private enum Field: Hashable { case content, pollOption(Int), stake }
    private struct RungSlate: Hashable {
        let sport: String
        let day: String
    }
    struct Community {
        let id: UUID
        let name: String
        let preferredSport: String?
        let artwork: URL?
        let memberOnly: Bool
    }

    struct Page {
        let id: UUID
        let name: String
        let preferredSport: String?
        let artwork: URL?
    }

    let account: AccountStore
    let userID: UUID
    let allowMLB: Bool
    var startWithPick = false
    var initialPick: TrackedPickAPI.Leg? = nil
    var community: Community? = nil
    var page: Page? = nil
    var initialText = ""
    var preferredSport: String? = nil
    let onPost: () -> Void

    @Environment(\.dismiss) private var dismiss
    @Environment(\.slipPalette) private var slipPalette
    @FocusState private var focused: Field?
    @State private var draftID = UUID()
    @State private var content = ""
    @State private var kind = Kind.text
    @State private var sport = "NFL"
    @State private var audience = Audience.everyone
    @State private var spoiler = false
    @State private var image: URL?
    @State private var uploading = false
    @State private var pickBuilder = false
    @State private var scanningSlip = false
    @State private var editingPick: TrackedPickAPI.Leg?
    @State private var legs: [TrackedPickAPI.Leg] = []
    @State private var rungSlates: [RungSlate: TrackedPickAPI.Slate] = [:]
    @State private var wager = ""
    @State private var choices = ["", ""]
    @State private var duration = 24
    @State private var posting = false
    @State private var notice: String?
    @State private var priceReview: TrackedPickPriceReview?
    @State private var showsPriceReview = false
    @State private var attempted = false
    @State private var initialized = false

    private enum Kind: String, CaseIterable, Encodable {
        case text, analysis, poll, pick
        var label: String { self == .text ? "Post" : rawValue.capitalized }
    }

    private enum Audience: String, CaseIterable, Encodable {
        case everyone = "public"
        case followers
        case personal = "private"
        var label: String {
            switch self {
            case .everyone: "Public"
            case .followers: "Followers"
            case .personal: "Only me"
            }
        }
    }

    private struct Draft: Encodable {
        struct Poll: Encodable {
            let options: [String]
            let duration: Int
        }

        let id: UUID
        let content: String
        let kind: Kind
        let sport: String
        let visibility: Audience
        let spoiler: Bool
        let image: URL?
        let poll: Poll?
        let groupId: String?
        let pageId: String?
    }

    private var pollChoices: [String] {
        choices.map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }.filter { !$0.isEmpty }
    }

    private var canPost: Bool {
        guard !posting, !uploading, content.utf16.count <= 500 else { return false }
        switch kind {
        case .poll: return pollChoices.count >= 2 && pollChoices.allSatisfy { $0.utf16.count <= 80 }
        case .pick: return priceReview == nil && !legs.isEmpty && (wager.isEmpty || parsedWager != nil)
        case .text, .analysis: return image != nil || !content.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
        }
    }

    private var parsedWager: Double? {
        guard let amount = try? Double(wager, format: .number), amount.isFinite, amount > 0 else { return nil }
        return amount
    }

    private var personalAllowed: Bool { community == nil && page == nil && kind == .pick && legs.first?.sport == "NBA" }
    private var destination: String? { community?.id.uuidString.lowercased() }
    private var pageID: String? { page?.id.uuidString.lowercased() }
    private var finalAudience: Audience { community?.memberOnly == true ? .everyone : audience }
    private var rungRequests: Set<RungSlate> {
        Set(legs.compactMap {
            $0.market_side == TrackedPickAPI.Offer.Side.milestone.rawValue
                ? RungSlate(sport: $0.sport, day: $0.game_date) : nil
        })
    }

    var body: some View {
        NavigationStack {
            Form {
                if let name = community?.name ?? page?.name {
                    Section {
                        HStack(spacing: 8) {
                            ResearchArtwork(urls: [community?.artwork ?? page?.artwork].compactMap { $0 },
                                fallback: page == nil ? "person.2" : "star.fill")
                                .frame(width: 25, height: 25)
                            Text(name).font(.subheadline.weight(.semibold))
                        }
                    }
                }
                Section {
                    Picker("Post type", selection: $kind) {
                        ForEach(Kind.allCases, id: \.self) { Text($0.label).tag($0) }
                    }
                    if kind == .pick { audienceControl }
                    Button("Scan Slip", slipSymbol: "text.viewfinder") {
                        focused = nil
                        scanningSlip = true
                    }
                    .disabled(legs.count >= 30 || uploading)
                    .accessibilityIdentifier("composer-scan-slip")
                    TextEditor(text: $content)
                        .focused($focused, equals: .content)
                        .scrollContentBackground(.hidden)
                        .frame(minHeight: 110)
                        .overlay(alignment: .topLeading) {
                            if content.isEmpty {
                                Text("Write a post")
                                    .foregroundStyle(.secondary)
                                    .padding(.top, 8)
                                    .padding(.leading, 5)
                                    .allowsHitTesting(false)
                                    .accessibilityHidden(true)
                            }
                        }
                        .accessibilityLabel("Post text")
                } footer: {
                    Text("\(content.utf16.count) / 500")
                }
                .listRowBackground(slipPalette.surface)
                if kind == .poll {
                    Section("Poll options") {
                        ForEach(choices.indices, id: \.self) { index in
                            TextField("Option \(index + 1)", text: $choices[index])
                                .focused($focused, equals: .pollOption(index))
                        }
                        if choices.count < 4 {
                            Button("Add option", slipSymbol: "plus") { choices.append("") }
                        }
                        Picker("Duration", selection: $duration) {
                            ForEach([1, 6, 24, 48, 72], id: \.self) { Text("\($0) hours").tag($0) }
                        }
                    }
                }
                if kind == .pick {
                    Section(legs.count > 1 ? "\(legs.count)-leg parlay" : "Tracked pick") {
                        ForEach(legs) { leg in
                            VStack(alignment: .trailing, spacing: 3) {
                                Button {
                                    focused = nil
                                    editingPick = leg
                                } label: {
                                    HStack {
                                        ResearchArtwork(urls: LeagueArtwork.logo(leg.sport).map { [$0] } ?? [], fallback: "sportscourt")
                                            .frame(width: 25, height: 25)
                                        VStack(alignment: .leading, spacing: 4) {
                                            Text(leg.player_name).font(.subheadline.bold())
                                            Text(leg.displayLine).font(.caption).foregroundStyle(.secondary)
                                        }
                                        Spacer()
                                        ResearchToolBook(book: Sportsbook.normalized(leg.book), price: leg.odds)
                                        SlipSymbol("pencil").font(.caption).foregroundStyle(.secondary).accessibilityHidden(true)
                                    }
                                    .frame(minHeight: 44)
                                    .contentShape(.rect)
                                }
                                .buttonStyle(SlipSurgePressStyle())
                                .accessibilityHint("Edits this tracked leg")
                                let slate = rungSlates[.init(sport: leg.sport, day: leg.game_date)]
                                let rungs = TrackedPickRungs(for: leg, in: slate, excluding: legs)
                                if rungs.lower != nil || rungs.higher != nil {
                                    TrackedPickRungControls(leg: leg, rungs: rungs) { next in
                                        guard let index = legs.firstIndex(where: { $0.id == leg.id }) else { return }
                                        legs[index] = next
                                        notice = nil
                                    }
                                }
                            }
                        }
                        .onDelete { legs.remove(atOffsets: $0) }
                        Button(legs.isEmpty ? "Add a pick" : "Add a leg", slipSymbol: "plus.circle") {
                            focused = nil
                            pickBuilder = true
                        }
                            .disabled(legs.count >= 30)
                        if let first = legs.first, legs.allSatisfy({ Sportsbook.normalized($0.book) == Sportsbook.normalized(first.book) }) {
                            SportsbookSlipActions(book: Sportsbook.normalized(first.book),
                                selections: legs.map { "\($0.player_name) · \($0.displayLine)" },
                                source: .draft(legs), account: account, userID: userID)
                        }
                        TextField("Stake (optional)", text: $wager).keyboardType(.decimalPad)
                            .focused($focused, equals: .stake)
                    }
                }
                Section {
                    NativePhotoPicker(title: "Add photo", upload: { photo in
                        try await NativeMediaUpload.upload(photo, kind: .posts, account: account, userID: userID)
                    }, url: $image, uploading: $uploading)
                    NativeGIFPickerButton(account: account, userID: userID, uploadKind: .posts) { image = $0 }
                        .disabled(uploading || posting)
                    NativeEmojiButton {
                        let next = content.isEmpty ? $0 : content + " " + $0
                        if next.utf16.count <= 500 { content = next }
                        else { notice = "Shorten the post before adding emoji." }
                    }
                    if let image {
                        if NativeGIFSource.canPlay(image) {
                            NativeGIFPlayback(url: image, maxHeight: 170)
                        } else { ResearchArtwork(urls: [image], fallback: "photo").frame(maxHeight: 170) }
                        Button("Remove attachment", slipSymbol: "trash", role: .destructive) { self.image = nil }
                    }
                }
                .listRowBackground(slipPalette.surface)
                Section {
                    if kind != .pick {
                        let sports = ["NFL", "NBA", "NHL", "Soccer", "MMA", "CFB", "CBB"]
                        ResearchArtworkPicker(title: "Sport", options: (allowMLB ? ["MLB"] + sports : sports).map {
                            .init(id: $0, title: LeagueArtwork.label($0), url: LeagueArtwork.logo($0), icon: "sportscourt")
                        }, selection: $sport)
                    }
                    if kind != .pick { audienceControl }
                    Toggle("Contains a spoiler", isOn: $spoiler)
                }
                .listRowBackground(slipPalette.surface)
            }
            .scrollContentBackground(slipPalette == .color ? .hidden : .automatic)
            .background(slipPalette == .color ? slipPalette.background : Color.clear)
            .safeAreaInset(edge: .top, spacing: 0) {
                if let priceReview {
                    Button(priceReview.hasUnavailable ? "Review picks" : "Review new prices", slipSymbol: "arrow.trianglehead.clockwise") {
                        showsPriceReview = true
                    }
                    .buttonStyle(.bordered)
                    .controlSize(.large)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .padding(.horizontal, 16)
                    .padding(.vertical, 6)
                    .background(slipPalette.surface)
                } else if let notice { composerNotice(notice) }
            }
            .disabled(posting)
            .scrollDismissesKeyboard(.interactively)
            .keyboardDone { focused = nil }
            .navigationTitle("Compose")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                guard !initialized else { return }
                initialized = true
                content = initialText
                if let preferred = community?.preferredSport ?? page?.preferredSport ?? preferredSport,
                   ["NFL", "NBA", "NHL", "Soccer", "MMA", "CFB", "CBB"].contains(preferred) || allowMLB && preferred == "MLB" {
                    sport = preferred
                }
                if startWithPick && !attempted && legs.isEmpty {
                    kind = .pick
                    if let initialPick { legs = [initialPick]; sport = initialPick.sport }
                }
            }
            .onChange(of: personalAllowed) { _, allowed in if !allowed, audience == .personal { audience = .everyone } }
            .onChange(of: kind) { _, _ in
                notice = nil
                priceReview = nil
            }
            .onChange(of: legs) { _, _ in priceReview = nil }
            .task(id: rungRequests) { await loadRungSlates() }
            .sheet(isPresented: $showsPriceReview) {
                if let priceReview {
                    TrackedPickPriceReviewView(review: priceReview) {
                        guard let updated = priceReview.acceptedLegs(for: legs) else { return }
                        legs = updated
                        showsPriceReview = false
                        self.priceReview = nil
                        notice = "Prices updated. Tap Post when ready."
                    }
                }
            }
            .sheet(isPresented: $pickBuilder) {
                PickBuilderView(api: TrackedPickAPI(account: account, userID: userID), existing: legs, preferredSport: sport, allowMLB: allowMLB) { legs.append($0) }
            }
            .sheet(item: $editingPick) { leg in
                PickBuilderView(api: TrackedPickAPI(account: account, userID: userID),
                    existing: legs.filter { $0.id != leg.id }, preferredSport: leg.sport, allowMLB: allowMLB,
                    review: .init(source: nil, suggestion: leg, date: SlateDate.fromKey(leg.game_date),
                        book: Sportsbook.normalized(leg.book))) { updated in
                    if let index = legs.firstIndex(where: { $0.id == leg.id }) {
                        legs[index] = updated
                        notice = nil
                    }
                }
            }
            .sheet(isPresented: $scanningSlip) {
                ScanSlipReviewView(api: TrackedPickAPI(account: account, userID: userID), existing: legs,
                    preferredSport: sport, allowMLB: allowMLB) { imported, slate in
                    guard let first = legs.first ?? imported.first, legs.count + imported.count <= 30,
                          imported.allSatisfy({ $0.sport == first.sport && $0.book == first.book }),
                          Set((legs + imported).map(\.id)).count == legs.count + imported.count else { return }
                    sport = first.sport
                    kind = .pick
                    if let slate { rungSlates[.init(sport: slate.sport, day: slate.date)] = slate }
                    legs.append(contentsOf: imported)
                }
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }.disabled(posting || uploading)
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(posting ? "Posting…" : "Post") { Task { await submit() } }
                        .disabled(!canPost)
                }
            }
            .interactiveDismissDisabled(posting || uploading)
        }
    }

    private func loadRungSlates() async {
        let requested = rungRequests
        rungSlates = rungSlates.filter { requested.contains($0.key) }
        let api = TrackedPickAPI(account: account, userID: userID)
        for request in requested where rungSlates[request] == nil {
            guard let date = SlateDate.fromKey(request.day) else { continue }
            let slate = try? await api.games(sport: request.sport, date: date)
            guard !Task.isCancelled else { return }
            if rungRequests.contains(request), let slate, slate.date == request.day {
                rungSlates[request] = slate
            }
        }
    }

    private func composerNotice(_ message: String) -> some View {
        HStack(alignment: .top, spacing: 8) {
            Label {
                Text(verbatim: message).fixedSize(horizontal: false, vertical: true)
            } icon: {
                SlipSymbol("exclamationmark.circle").accessibilityHidden(true)
            }
            .font(.subheadline)
            .padding(.vertical, 10)
            .frame(maxWidth: .infinity, alignment: .leading)
            Button("Dismiss message", slipSymbol: "xmark") { notice = nil }
                .labelStyle(.iconOnly)
                .frame(width: 44, height: 44)
                .buttonStyle(SlipSurgePressStyle())
                .accessibilityLabel("Dismiss message")
                .accessibilityIdentifier("composer-message-dismiss")
        }
        .padding(.leading, 16)
        .padding(.trailing, 8)
        .foregroundStyle(slipPalette.text)
        .background(slipPalette.surface)
        .overlay(alignment: .bottom) { Divider() }
    }

    @ViewBuilder private var audienceControl: some View {
        if community?.memberOnly == true {
            Label("Community members", slipSymbol: "person.2")
        } else {
            Picker("Audience", selection: $audience) {
                ForEach(Audience.allCases.filter { $0 != .personal || personalAllowed }, id: \.self) {
                    Text($0.label).tag($0)
                }
            }
        }
    }

    private func submit() async {
        guard canPost else { return }
        focused = nil
        posting = true
        notice = nil
        defer { posting = false }
        if kind == .pick, let sport = legs.first?.sport {
            let api = TrackedPickAPI(account: account, userID: userID)
            let pick = TrackedPickAPI.Draft(draftId: draftID, sport: sport, content: content, legs: legs,
                visibility: finalAudience.rawValue, isSpoiler: spoiler, wager: parsedWager, imageUrl: image, groupId: destination, pageId: pageID)
            do {
                _ = try await api.post(pick)
                FirstMemberStep.completePick(for: userID)
                onPost()
                dismiss()
            } catch let response as SlipSurgeHTTP.Status where (400...429).contains(response.code) {
                struct Failure: Decodable { let error: String? }
                let message = (try? JSONDecoder().decode(Failure.self, from: response.data))?.error
                if response.code == 409, let message, TrackedPickPriceReview.isPriceConflict(message) {
                    if let updated = try? await api.reviewPrices(for: pick.legs), !updated.changedQuotes.isEmpty,
                       await account.memberID == userID {
                        priceReview = updated
                        showsPriceReview = true
                    } else {
                        notice = "The price changed. Open the affected pick to refresh it and try again."
                    }
                } else {
                    notice = message ?? "Check your pick and try again."
                }
            } catch {
                notice = "The post couldn’t be confirmed. Retry this draft to keep it from posting twice."
            }
            return
        }
        let draft = Draft(
            id: draftID, content: content, kind: kind, sport: sport, visibility: finalAudience, spoiler: spoiler, image: image,
            poll: kind == .poll ? .init(options: pollChoices, duration: duration) : nil, groupId: destination, pageId: pageID
        )
        do {
            let token = try await account.accessToken(for: userID)
            var request = try SlipSurgeHTTP.request(host: SlipSurgeHTTP.site, path: "/api/mobile/posts")
            request.httpMethod = "POST"
            request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
            request.setValue("application/json", forHTTPHeaderField: "Content-Type")
            request.httpBody = try JSONEncoder().encode(draft)
            attempted = true
            let response = try await SlipSurgeHTTP.send(request)
            struct Posted: Decodable { let id: UUID }
            guard try JSONDecoder().decode(Posted.self, from: response).id == draftID else {
                throw URLError(.cannotParseResponse)
            }
            onPost()
            dismiss()
        } catch let error as SlipSurgeHTTP.Status where error.code == 409 {
            notice = "This draft may already be posted. Check the feed before making a new post."
        } catch {
            notice = attempted ? "Couldn’t confirm the post. Retry this draft to avoid creating a duplicate." : "Your account could not be verified. Try again."
        }
    }
}

import SwiftUI
import UIKit

struct SportsbookSlipActions: View {
    enum Source {
        case draft([TrackedPickAPI.Leg])
        case post(UUID)
    }

    let book: String
    let selections: [String]
    let source: Source
    let account: AccountStore?
    let userID: UUID?
    @State private var showing = false

    var body: some View {
        Button { showing = true } label: {
            HStack(spacing: 8) {
                bookArtwork
                Text("Copy This Bet").font(.subheadline.weight(.semibold))
            }
            .frame(minHeight: 44)
            .contentShape(.rect)
        }
        .buttonStyle(SlipSurgePressStyle())
        .accessibilityIdentifier("sportsbook-copy-bet")
        .sheet(isPresented: $showing) {
            SlipSheet(book: book, selections: selections, source: source, account: account, userID: userID)
                .presentationDetents([.medium, .large])
                .presentationDragIndicator(.visible)
        }
    }

    @ViewBuilder private var bookArtwork: some View {
        if let asset = Sportsbook.artwork(book) {
            Image(asset).resizable().scaledToFit().frame(width: 24, height: 24).accessibilityHidden(true)
        } else {
            SlipSymbol("ticket").accessibilityHidden(true)
        }
    }

    private struct SlipSheet: View {
        let book: String
        let selections: [String]
        let source: Source
        let account: AccountStore?
        let userID: UUID?
        @Environment(\.dismiss) private var dismiss
        @Environment(\.openURL) private var openURL
        @State private var available = false
        @State private var requesting = false
        @State private var link: URL?
        @State private var feedback: String?
        @State private var copies = 0

        private var bookName: String { Sportsbook.name(book) }
        private var canRequestLink: Bool {
            guard userID != nil, book == "fanduel" || book == "draftkings" else { return false }
            if case let .draft(legs) = source {
                return legs.count <= 20 && legs.allSatisfy {
                    Sportsbook.normalized($0.book) == book && ($0.sport == "NBA" || $0.sport == "NFL")
                        && $0.numeric_line != nil
                }
            }
            return true
        }

        var body: some View {
            NavigationStack {
                List {
                    Section {
                        if available {
                            if requesting {
                                ProgressView("Finding this slip on \(bookName)…")
                                    .frame(minHeight: 44)
                            } else {
                                Button {
                                    if let link { openURL(link) }
                                    else { requesting = true }
                                } label: {
                                    HStack(spacing: 9) {
                                        if let asset = Sportsbook.artwork(book) {
                                            Image(asset).resizable().scaledToFit()
                                                .frame(width: 24, height: 24).accessibilityHidden(true)
                                        }
                                        Text("Open in \(bookName)")
                                        Spacer()
                                        SlipSymbol("arrow.up.right").accessibilityHidden(true)
                                    }
                                    .frame(minHeight: 44)
                                    .contentShape(.rect)
                                }
                                .accessibilityIdentifier("sportsbook-open")
                            }
                        }
                        if let link {
                            Button("Copy sportsbook link", slipSymbol: "link") {
                                copy(link.absoluteString, confirmation: "Link copied.")
                            }
                        }
                        Button("Copy selections", slipSymbol: "document.on.document") {
                            copy(([bookName] + selections).joined(separator: "\n"), confirmation: "Selections copied.")
                        }
                        .accessibilityIdentifier("sportsbook-copy-selections")
                    } footer: {
                        if let feedback { Text(feedback) }
                    }
                    Section("Selections") {
                        ForEach(Array(selections.enumerated()), id: \.offset) { _, selection in
                            Text(selection).font(.subheadline)
                        }
                    }
                }
                .navigationTitle(bookName)
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } }
                }
            }
            .sensoryFeedback(.success, trigger: copies)
            .task {
                guard canRequestLink else { return }
                available = await SportsbookSlipAPI.isAvailable()
            }
            .task(id: requesting) {
                guard requesting, let account, let userID else { return }
                defer { requesting = false }
                do {
                    let result = try await SportsbookSlipAPI.link(for: source, account: account, userID: userID)
                    try Task.checkCancellation()
                    link = result
                    if let result {
                        feedback = nil
                        openURL(result)
                    } else {
                        feedback = "This exact slip is unavailable at \(bookName)."
                    }
                } catch is CancellationError {
                    return
                } catch let error as SlipSurgeHTTP.Status where error.code == 429 {
                    feedback = "Try again in a few minutes."
                } catch {
                    guard !Task.isCancelled else { return }
                    feedback = "Couldn’t get a sportsbook link. Try again."
                }
            }
        }

        private func copy(_ value: String, confirmation: String) {
            UIPasteboard.general.string = value
            feedback = confirmation
            copies += 1
        }
    }
}

@MainActor
private enum SportsbookSlipAPI {
    static let path = "/api/mobile/picks/betslip"

    struct Selection: Encodable {
        let sport: String
        let game_pk: String
        let game_date: String
        let player_id: String
        let prop_key: String
        let numeric_line: Double?
        let market_side: String
        let book: String

        init(_ leg: TrackedPickAPI.Leg) {
            sport = leg.sport
            game_pk = leg.game_pk
            game_date = leg.game_date
            player_id = leg.player_id
            prop_key = leg.prop_key
            numeric_line = leg.numeric_line
            market_side = leg.market_side
            book = leg.book
        }
    }

    struct Input: Encodable {
        var postId: UUID?
        var legs: [Selection]?
    }

    static func isAvailable() async -> Bool {
        struct Availability: Decodable { let available: Bool }
        guard let request = try? SlipSurgeHTTP.request(host: SlipSurgeHTTP.site, path: path, timeout: 8),
              let data = try? await SlipSurgeHTTP.send(request) else { return false }
        return (try? JSONDecoder().decode(Availability.self, from: data))?.available == true
    }

    static func link(for source: SportsbookSlipActions.Source, account: AccountStore, userID: UUID) async throws -> URL? {
        let input: Input
        switch source {
        case .draft(let legs): input = Input(legs: legs.map(Selection.init))
        case .post(let id): input = Input(postId: id)
        }
        struct Result: Decodable { let url: URL? }
        var request = try SlipSurgeHTTP.request(host: SlipSurgeHTTP.site, path: path, timeout: 65)
        let token = try await account.accessToken(for: userID)
        request.httpMethod = "POST"
        request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(input)
        let data = try await SlipSurgeHTTP.send(request)
        guard account.memberID == userID, !Task.isCancelled else { throw CancellationError() }
        let result = try JSONDecoder().decode(Result.self, from: data)
        guard let url = result.url, url.scheme == "https", url.host() != nil else { return nil }
        return url
    }
}

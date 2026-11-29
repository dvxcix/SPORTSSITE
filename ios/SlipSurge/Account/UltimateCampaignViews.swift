import SwiftUI

struct UltimateCampaign: Decodable, Identifiable {
    let id: UUID
    let title: String
    let message: String
    let startsAt: String
    let endsAt: String

    func isActive(at date: Date = .now) -> Bool {
        guard let start = SidelineBoard.timestamp(startsAt), let end = SidelineBoard.timestamp(endsAt) else { return false }
        return start <= date && date < end
    }
}

struct UltimateCampaignPlacement<Fallback: View>: View {
    let campaign: UltimateCampaign
    let account: AccountStore
    let userID: UUID
    @ViewBuilder let fallback: () -> Fallback
    @AppStorage private var dismissedCampaign: String
    @Environment(\.slipPalette) private var palette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var phase
    @State private var terms: UltimateIntroTerms?
    @State private var showingOffer = false

    init(campaign: UltimateCampaign, account: AccountStore, userID: UUID, @ViewBuilder fallback: @escaping () -> Fallback) {
        self.campaign = campaign
        self.account = account
        self.userID = userID
        self.fallback = fallback
        _dismissedCampaign = AppStorage(wrappedValue: "", "nativeDismissedUltimateCampaign.\(userID.uuidString)")
    }

    private var canPresent: Bool {
        account.memberID == userID && account.canPurchaseAppleUltimate &&
            campaign.isActive() && dismissedCampaign != campaign.id.uuidString
    }

    var body: some View {
        Group {
            if canPresent, let terms {
                HStack(spacing: 0) {
                    Button {
                        guard canPresent else { return }
                        showingOffer = true
                    } label: {
                        HStack(spacing: 10) {
                            SlipSymbol("gift.fill")
                                .foregroundStyle(palette.accent)
                                .frame(width: 36, height: 36)
                                .background(palette.accent.opacity(0.12), in: .rect(cornerRadius: 11))
                                .accessibilityHidden(true)
                            VStack(alignment: .leading, spacing: 3) {
                                Text(campaign.title).font(.subheadline.weight(.bold)).foregroundStyle(palette.text)
                                Text(terms.headline).font(.caption.weight(.semibold)).foregroundStyle(palette.secondaryText)
                            }
                            Spacer(minLength: 4)
                            Image(systemName: "chevron.right").font(.caption.weight(.semibold)).accessibilityHidden(true)
                        }
                        .padding(8)
                        .frame(maxWidth: .infinity, minHeight: 52, alignment: .leading)
                        .contentShape(.rect)
                    }
                    .buttonStyle(SlipSurgePressStyle())
                    .accessibilityIdentifier("ultimate-campaign")
                    Button {
                        dismissedCampaign = campaign.id.uuidString
                    } label: {
                        Image(systemName: "xmark")
                            .frame(width: 44, height: 44)
                            .contentShape(.rect)
                    }
                    .accessibilityLabel("Dismiss Ultimate offer")
                    .buttonStyle(SlipSurgePressStyle())
                }
                .background(palette.surface, in: .rect(cornerRadius: 13))
                .transition(reduceMotion ? .identity : .opacity.combined(with: .offset(y: 5)))
                .padding(.horizontal, 14)
                .padding(.vertical, 8)
            } else {
                fallback()
            }
        }
        .animation(reduceMotion ? nil : .smooth(duration: 0.22), value: terms != nil && canPresent)
        .task(id: phase == .active && canPresent) {
            guard phase == .active, canPresent,
                  let product = try? await UltimateAppleSubscription.product() else { terms = nil; return }
            let loaded = await UltimateIntroTerms.eligible(for: product)
            guard !Task.isCancelled, canPresent else { return }
            terms = loaded
        }
        .sheet(isPresented: $showingOffer) {
            if let terms {
                UltimateCampaignSheet(title: campaign.title, message: campaign.message, terms: terms,
                    account: account, userID: userID)
            }
        }
    }
}

struct UltimateCampaignSheet: View {
    let title: String
    let message: String
    let terms: UltimateIntroTerms?
    var account: AccountStore? = nil
    var userID: UUID? = nil

    @Environment(\.dismiss) private var dismiss
    @Environment(\.slipPalette) private var palette
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var revealed = false

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    hero
                    if let terms {
                        VStack(alignment: .leading, spacing: 6) {
                            Text(terms.headline).font(.title2.weight(.heavy))
                            Text(terms.renewal).font(.subheadline).foregroundStyle(palette.secondaryText)
                        }
                        .accessibilityElement(children: .combine)
                    } else {
                        Text("Apple supplies the localized price and renewal terms when the introductory offer is available.")
                            .font(.subheadline).foregroundStyle(palette.secondaryText)
                    }
                    if let account, let userID {
                        NavigationLink {
                            MembershipBillingView(account: account, userID: userID,
                                refreshAccount: account.refreshMembershipAccess)
                        } label: {
                            Text("See Apple offer").frame(maxWidth: .infinity, minHeight: 48)
                        }
                        .buttonStyle(SlipSurgePrimaryButtonStyle())
                    }
                }
                .padding(20)
                .frame(maxWidth: 520)
                .frame(maxWidth: .infinity)
            }
            .background(palette.background)
            .navigationTitle("SlipSurge Ultimate")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Close") { dismiss() } }
            }
        }
        .foregroundStyle(palette.text)
        .presentationDragIndicator(.visible)
        .task {
            guard !reduceMotion else { return }
            await Task.yield()
            guard !Task.isCancelled else { return }
            withAnimation(.easeOut(duration: 0.34)) { revealed = true }
        }
    }

    private var hero: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label("Ultimate", slipSymbol: "bolt.fill")
                .font(.subheadline.weight(.heavy)).foregroundStyle(palette.accent)
            Text(title).font(.system(.largeTitle, weight: .black)).accessibilityAddTraits(.isHeader)
            if !message.isEmpty { Text(message).font(.body).foregroundStyle(palette.secondaryText) }
        }
        .fixedSize(horizontal: false, vertical: true)
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(20)
        .background {
            RoundedRectangle(cornerRadius: 24).fill(
                LinearGradient(colors: [palette.accent.opacity(0.18), palette.surface],
                    startPoint: .topLeading, endPoint: .bottomTrailing)
            )
            .overlay(alignment: .bottomTrailing) {
                SlipSymbol("gift.fill")
                    .font(.system(size: 99, weight: .black))
                    .foregroundStyle(palette.accent.opacity(0.075))
                    .rotationEffect(.degrees(-9))
                    .offset(x: 15, y: 12)
                    .accessibilityHidden(true)
            }
            .clipShape(.rect(cornerRadius: 24))
        }
        .overlay { RoundedRectangle(cornerRadius: 24).strokeBorder(palette.accent.opacity(0.15)) }
        .offset(y: revealed || reduceMotion ? 0 : 8)
        .opacity(revealed || reduceMotion ? 1 : 0.76)
    }
}

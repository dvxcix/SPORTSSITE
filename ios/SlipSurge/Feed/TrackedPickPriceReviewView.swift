import SwiftUI

struct TrackedPickPriceReviewView: View {
    let review: TrackedPickPriceReview
    let onAccept: () -> Void

    @Environment(\.dismiss) private var dismiss
    @Environment(\.slipPalette) private var slipPalette

    var body: some View {
        NavigationStack {
            List {
                Section {
                    Text(review.hasUnavailable
                         ? "Edit or remove unavailable legs in your draft."
                         : "Accept the new prices to update your draft. You can then tap Post again.")
                        .foregroundStyle(.secondary)
                }
                Section {
                    ForEach(review.changedQuotes) { quote in
                        VStack(alignment: .leading, spacing: 6) {
                            Text(quote.previous.player_name).font(.headline)
                            Text(quote.previous.displayLine).font(.subheadline)
                            Text(Sportsbook.name(quote.previous.book))
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                            LabeledContent("Previous price", value: ResearchFormat.price(quote.previous.odds))
                                .foregroundStyle(.secondary)
                            if let price = quote.currentPrice {
                                LabeledContent("New price", value: ResearchFormat.price(price))
                                    .fontWeight(.semibold)
                            } else {
                                Label("Price unavailable", systemImage: "exclamationmark.circle")
                            }
                        }
                        .font(.subheadline)
                        .monospacedDigit()
                        .padding(.vertical, 4)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .background(slipPalette.background)
            .foregroundStyle(slipPalette.text)
            .navigationTitle(review.hasUnavailable ? "Review picks" : "Prices changed")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Keep Editing") { dismiss() }
                }
            }
            .safeAreaInset(edge: .bottom) {
                if !review.hasUnavailable {
                    Button(review.changedQuotes.count == 1 ? "Accept New Price" : "Accept New Prices") {
                        onAccept()
                    }
                    .buttonStyle(SlipSurgePrimaryButtonStyle())
                    .padding(.horizontal)
                    .padding(.vertical, 12)
                    .background(slipPalette.background)
                }
            }
        }
    }
}

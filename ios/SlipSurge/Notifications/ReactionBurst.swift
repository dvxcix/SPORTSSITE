import SwiftUI

struct ReactionBurst: Equatable {
    let symbol: String
    let id = UUID()
    let startedAt = Date.now
}

private struct ReactionBurstEffect: ViewModifier {
    private static let duration: TimeInterval = 0.62
    let burst: ReactionBurst?
    let alignment: Alignment
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.slipPalette) private var slipPalette
    @State private var expiredID: UUID?

    func body(content: Content) -> some View {
        content.overlay(alignment: alignment) {
            if !reduceMotion, let burst, burst.id != expiredID {
                TimelineView(.animation) { context in
                    let elapsed = context.date.timeIntervalSince(burst.startedAt)
                    let progress = min(1, max(0, elapsed / Self.duration))
                    let direction = alignment == .trailing ? -1.0 : 1.0
                    artwork(burst.symbol)
                        .scaleEffect(0.9 + 0.32 * sin(progress * .pi))
                        .rotationEffect(.degrees(direction * 12 * progress))
                        .offset(x: direction * 14 * progress, y: -53 * progress)
                        .opacity(min(progress * 9, (1 - progress) * 4))
                }
                .allowsHitTesting(false)
                .accessibilityHidden(true)
                .task(id: burst.id) {
                    let elapsed = Date.now.timeIntervalSince(burst.startedAt)
                    try? await Task.sleep(for: .seconds(max(0, Self.duration - elapsed)))
                    if !Task.isCancelled { expiredID = burst.id }
                }
            }
        }
    }

    private func artwork(_ symbol: String) -> some View {
        ZStack {
            NativeReactionArtwork(symbol: symbol, size: 30)
            SlipSymbol("sparkle")
                .font(.caption.weight(.heavy))
                .offset(x: -17, y: 11)
            SlipSymbol("sparkle")
                .font(.caption2)
                .offset(x: 16, y: -9)
        }
        .foregroundStyle(slipPalette.accent)
    }
}

extension View {
    func reactionBurst(_ burst: ReactionBurst?, alignment: Alignment = .leading) -> some View {
        modifier(ReactionBurstEffect(burst: burst, alignment: alignment))
    }
}

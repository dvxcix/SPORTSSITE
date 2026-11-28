import SwiftUI

struct SlipLaunchReveal: View {
    enum Opening {
        case cold, returnToApp

        var hold: Duration { self == .cold ? .milliseconds(700) : .milliseconds(440) }
        var animation: Animation {
            self == .cold ? .spring(response: 0.42, dampingFraction: 0.78) : .easeOut(duration: 0.26)
        }
    }

    let opening: Opening
    let dismiss: () -> Void
    @State private var settled = false
    @Environment(\.slipPalette) private var palette

    var body: some View {
        Button(action: dismiss) {
            ZStack {
                if opening == .cold { Color(.launchBackground) }
                else { palette.background }
                VStack(spacing: 15) {
                    Image(.launchMark)
                        .resizable()
                        .scaledToFit()
                        .frame(width: opening == .cold ? 236 : 196, height: 70)
                        .scaleEffect(settled ? 1 : opening == .cold ? 0.74 : 0.88)
                        .offset(y: settled ? 0 : 8)
                        .accessibilityHidden(true)
                    Capsule()
                        .fill(palette.accent.opacity(0.18))
                        .overlay(alignment: .leading) {
                            Capsule()
                                .fill(LinearGradient(colors: [palette.accent.opacity(0.10), palette.accent],
                                    startPoint: .leading, endPoint: .trailing))
                                .frame(width: 48)
                                .offset(x: settled ? 55 : -44)
                        }
                        .frame(width: 100, height: 3)
                        .clipShape(.capsule)
                        .opacity(settled ? 1 : 0.25)
                        .accessibilityHidden(true)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .ignoresSafeArea()
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Open SlipSurge")
        .task {
            await Task.yield()
            guard !Task.isCancelled else { return }
            withAnimation(opening.animation) { settled = true }
        }
    }
}

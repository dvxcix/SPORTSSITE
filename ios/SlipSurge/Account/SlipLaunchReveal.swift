import SwiftUI

struct SlipLaunchReveal: View {
    let dismiss: () -> Void
    @State private var revealed = false

    var body: some View {
        Button(action: dismiss) {
            ZStack {
                Color(.launchBackground)
                VStack(spacing: 9) {
                    Image(.launchMark)
                        .resizable().scaledToFit()
                        .frame(width: 170, height: 50)
                        .scaleEffect(revealed ? 1.04 : 1)
                    Capsule()
                        .fill(SlipPalette.iconGradient)
                        .frame(width: 38, height: 2)
                        .scaleEffect(x: revealed ? 1 : 0.12, anchor: .leading)
                        .opacity(revealed ? 1 : 0)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .ignoresSafeArea()
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Open SlipSurge")
        .onAppear {
            withAnimation(.easeOut(duration: 0.32)) { revealed = true }
        }
    }
}

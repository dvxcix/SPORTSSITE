import SwiftUI

struct NativeProfileArtwork: View {
    let url: URL?
    let pointSize: CGFloat
    var initials: String? = nil
    var animated = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @Environment(\.scenePhase) private var phase
    @Environment(\.displayScale) private var scale
    @State private var clip: NativeGIFPlayback.Animation?

    private var allowedURL: URL? {
        url.flatMap { FeedPostCard.allowedMedia($0) ? $0 : nil }
    }

    var body: some View {
        ResearchArtwork(urls: allowedURL.map { [$0] } ?? [], fallback: nil, contentMode: .fill,
            fallbackText: initials, pointSize: pointSize)
            .overlay {
                if let clip, clip.url == allowedURL {
                    NativeGIFPlayback.AnimatedLayer(clip: clip, playing: animated && !reduceMotion && phase == .active, fills: true)
                }
            }
            .task(id: animated && !reduceMotion ? allowedURL : nil) {
                guard animated, !reduceMotion, let allowedURL, NativeGIFSource.canPlayProfileArtwork(allowedURL) else { return }
                let result = try? await NativeGIFPlayback.profileArtwork(allowedURL, pixels: Int(pointSize * scale))
                if !Task.isCancelled { clip = result }
            }
            .accessibilityHidden(true)
    }
}

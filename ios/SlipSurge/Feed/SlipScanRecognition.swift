import Foundation
import ImageIO
import Vision

enum SlipScanRecognition {
    nonisolated static func read(_ data: Data) async throws -> [String] {
        // Decode and recognize away from the UI. ImageIO applies the screenshot's orientation.
        let work = Task.detached(priority: .userInitiated) { () throws -> [String] in
            guard let source = CGImageSourceCreateWithData(data as CFData, nil),
                  let image = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                    kCGImageSourceCreateThumbnailFromImageAlways: true,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceThumbnailMaxPixelSize: 3_600,
                    kCGImageSourceShouldCache: false
                  ] as CFDictionary) else { throw URLError(.cannotDecodeContentData) }
            try Task.checkCancellation()
            let request = VNRecognizeTextRequest()
            request.recognitionLevel = .accurate
            request.usesLanguageCorrection = false
            try VNImageRequestHandler(cgImage: image).perform([request])
            try Task.checkCancellation()
            return lines(request.results ?? [])
        }
        return try await withTaskCancellationHandler {
            try await work.value
        } onCancel: {
            work.cancel()
        }
    }

    private nonisolated static func lines(_ observations: [VNRecognizedTextObservation]) -> [String] {
        struct Fragment {
            let text: String
            let box: CGRect
        }
        let fragments = observations.compactMap { observation -> Fragment? in
            guard let text = observation.topCandidates(1).first?.string else { return nil }
            return .init(text: text, box: observation.boundingBox)
        }.sorted { $0.box.midY > $1.box.midY }
        var rows: [[Fragment]] = []
        for fragment in fragments {
            if let first = rows.last?.first,
               abs(first.box.midY - fragment.box.midY) <= min(first.box.height, fragment.box.height) * 0.55 {
                rows[rows.count - 1].append(fragment)
            } else {
                rows.append([fragment])
            }
        }
        return rows.map { $0.sorted { $0.box.minX < $1.box.minX }.map(\.text).joined(separator: " ") }
    }
}

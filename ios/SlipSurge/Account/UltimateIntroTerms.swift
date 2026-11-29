import Foundation
import StoreKit

struct UltimateIntroTerms: Equatable {
    let headline: String
    let renewal: String

    @MainActor
    static func eligible(for product: Product) async -> Self? {
        guard product.id == UltimateAppleSubscription.productID,
              let subscription = product.subscription,
              let offer = subscription.introductoryOffer,
              await subscription.isEligibleForIntroOffer,
              let total = duration(offer.period, count: offer.periodCount) else { return nil }

        let headline: String
        switch offer.paymentMode {
        case .freeTrial:
            headline = "\(total) free"
        case .payUpFront:
            headline = "\(offer.displayPrice) for \(total)"
        case .payAsYouGo:
            if offer.periodCount == 1 {
                headline = "\(offer.displayPrice) for \(total)"
            } else {
                guard let interval = duration(offer.period, count: 1) else { return nil }
                headline = "\(offer.displayPrice) every \(interval) for \(total)"
            }
        default:
            return nil
        }
        return Self(headline: headline, renewal: "Then \(product.displayPrice) per month until canceled.")
    }

    private static func duration(_ period: Product.SubscriptionPeriod, count: Int) -> String? {
        guard count > 0, period.value > 0, count <= 1000, period.value <= 1000 else { return nil }
        let unit: NSCalendar.Unit
        var components = DateComponents()
        let total = period.value * count
        switch period.unit {
        case .day: unit = .day
            components.day = total
        case .week: unit = .weekOfMonth
            components.weekOfMonth = total
        case .month: unit = .month
            components.month = total
        case .year: unit = .year
            components.year = total
        @unknown default: return nil
        }
        let formatter = DateComponentsFormatter()
        formatter.allowedUnits = unit
        formatter.unitsStyle = .full
        return formatter.string(from: components)
    }
}

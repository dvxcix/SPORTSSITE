# iOS tracked pick price review

Task branch `codex/ios-parity-20261125` resumes Scan Slip checkpoint `83a1183fcc8311d1a1e716e89db85dcc7e0eb535`. Verified main `7ce73a5d05ddd5d09728f32f7135cfd3145d2ce5`. Vercel production deployment `dpl_Gpijg7YtTtgxmYSt1yGhcRYmAwqp` reported READY and the public privacy route returned HTTP 200. This change is iOS-only.

Build 23 remains installed on Devin’s iPad. The signed-in QA draft in that build holds the real Fanatics anytime touchdown offers for Bam Knight +230, Harrison Wallace III +525, and Hunter Long +1700 in WAS at ARI. Build 23 handles a price rejection with a composer banner and supports manually editing a leg. The draft was left open awaiting a real offer movement.

The follow-up source handles a price-specific 409 by reading the same authorized slate endpoint, matching the same game, player, market, line, side and sportsbook, and showing the previous and current prices. An unavailable or ambiguous offer requires editing the affected selection. Accepting prices updates the existing draft and waits for another explicit Post action using the same draft ID. The iPhone 18 Pro simulator build passed. The physical live price test and the new review UI checks are pending at this checkpoint.

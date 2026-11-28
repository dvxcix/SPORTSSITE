# SlipSurge iOS interactive first run

28 November 2026 CET. This continues `codex/ios-parity-20261125` from the TestFlight 19 handoff `581b02f7`. Devin’s iPad ran a separate signed development installation for the live QA.

## Product changes

- Each walkthrough page has a reversible practice action. The examples demonstrate a score update, adding a practice pick, reacting to a message, previewing a free invite-only group, and marking a message read. The walkthrough retains real destination links, Skip and replay. Practice interactions stay in view state. At accessibility text sizes, the practice action sits next to the heading and each new page starts at the top.
- Once the server confirms account setup, Feed offers the real Pick composer. A confirmed tracked pick advances the card to community setup, regardless of where the pick was composed. Creating a community first keeps only the pick step. Progress and dismissal are stored per member on the device.
- Signup offers Show Password and keyboard navigation. The pick audience selector sits before the caption. The community editor puts Done in the navigation bar while editing. The resized test found that the keyboard control could cover the Browse switch and that old What’s New sheets could interrupt the first pick. Release sheets wait until the first-run steps end or the member dismisses the card. Recent system accessibility settings govern motion in the walkthrough and confirmation transitions.

## Verified on Devin’s iPad

- Two fresh QA signups used the normal email flow. The account holder opened each verification email on the same iPad, and Account setup opened. Both accounts completed setup and reached Feed.
- The full-screen run used 756 × 1,158 pt. It saved a tracked NFL pick at Followers visibility with no stake and verified it in My Picks. Its unlisted free community returned the creation receipt.
- The resized run used 375 × 720 pt. It saved a second followers-only tracked NFL pick with no stake and verified it in My Picks. The Browse switch stayed off for its community, which returned its creation receipt. A subsequent launch found and opened that community from Joined, then restored the iPad to full-screen Feed.
- The iPhone simulator passed all five practice actions, Reset and completion at standard and accessibility text sizes. The current source also built for the physical iPad. The QA bundle, evidence and test credentials remain on the Mac outside Git.
- The branch reconciles with main `7ce73a5d`. The live Vercel production deployment and the web, brand and workflow trees match that checkpoint.

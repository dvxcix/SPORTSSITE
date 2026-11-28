# SlipSurge iOS interactive first run

28 November 2026 CET. This continues `codex/ios-parity-20261125` from the TestFlight 19 handoff at `581b02f7`. The signed iPad QA build is a separate installation from TestFlight 19.

## Product changes

- Each walkthrough page now has a reversible practice action. The examples demonstrate a score update, adding a practice pick, a reaction, an invite-only free group, and marking a message read. The tour keeps the real destination links, skip and replay. Example interactions are held in local view state.
- After the server completes account setup, Feed offers the real Pick composer. After the server confirms a tracked pick, the same card offers community setup. Progress, completion and dismissal are stored per member on the device.
- Any successful tracked pick composer advances the guidance, including outside Feed. Creating a community first keeps only the pick step. A short confirmation haptic marks a saved pick or community.
- Signup keeps a native Show Password control, a focus path and keyboard dismissal. The practice and Feed transitions respect Reduce Motion.

## Verification checkpoint

- The iPad signed development build reached the full-screen signup email confirmation. The verification email opened Account setup on the same iPad. The iPhone simulator passed all five practice actions, reset and completion. The full-screen account completed setup, posted a followers-only NFL pick with no stake, and showed the saved pick in My Picks. After the card hit-area fix, the creator button opened the editor and the unlisted free community returned its creation receipt. The resized new-account pass is next.
- Use the controlled scratch QA accounts on the separate development bundle. Verify with a followers-only pick and an unlisted free community. Keep signup emails, sign-in credentials, device logs and captures outside Git.
- Main and production Vercel match at `7ce73a5d`. This work changes only iOS.

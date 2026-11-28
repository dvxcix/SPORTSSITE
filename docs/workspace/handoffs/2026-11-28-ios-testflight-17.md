# SlipSurge iOS reconciliation and TestFlight 17

28 November 2026 CET. Work continues on `codex/ios-parity-20261125` from redesign checkpoint `81dac911`.

## Reconcile with the live source

- Use the live main checkpoint `7ce73a5d` as the web and Android baseline. Vercel reports production READY at that commit. The reconciliation is a two-parent merge on the iOS task branch.
- Resolve Hub conflicts using the current main versions and verify the complete `hub/`, `brand/`, and `.github/` trees match main. Verify the complete `ios/` tree matches the reviewed redesign. Keep both histories, iOS documentation, and the shared device handoffs. The already-applied play reaction migration remains recorded in the original history and handoff.
- Keep production web files, collectors, databases and Windows work in their existing workflows. No Vercel promotion or schema operation is part of this iOS release.

## Release and follow-up

- Archive and upload the reconciled redesign as SlipSurge LLC TestFlight 1.0 (17). Assign it to Internal QA and verify the production bundle installed on Devin’s iPad at full and compact widths.
- Continue the Color icon review on the reconciled task branch. Cover navigation, research, social controls, settings, sheets and menus using recognizable object colors, native controls and actual SlipSurge artwork.

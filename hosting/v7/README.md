# Wayline PersonalLive · V7

This is the hosted integration delta, not a standalone site. The GitHub Node workspace remains at the repository root. No credentials, user feed or device coordinates are included.

The base is the private Site source commit d5d3b899fda87887400540fcd56d8ac14cd6cb3f. From a clean checkout of that revision copy this directory's worker and upstream trees into the matching locations, copy V7-RUNBOOK.md, and run git apply with integrate.patch. The patch wires the personal entry, authenticated worker and test suite. With the locked upstream dependencies installed, run npm run build and node test.mjs at the Site root. Never mix this adapter into a public static deployment.

The existing private site provides authenticated owner identity, encrypted R2, the map service and a same-account feed. The linked task follows [V7-RUNBOOK.md](V7-RUNBOOK.md). Use the original restricted audience and service access. Do not expose the pulse or sync endpoints to a shared audience. Removing the scheduled task stops checks even if the UI is deployed. After deployment, verify both the pulse response and its persisted receipt before relying on checks.

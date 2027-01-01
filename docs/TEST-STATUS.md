<div align="center"><a href="../README.md"><img src="./assets/readme/document-strip.svg" width="680" alt="efem360 Google Master Hub"></a></div>

> **Current store status — 1 January 2027 (Türkiye time):** Mozilla Firefox and Opera initial submissions are in review; [Microsoft Edge listing](https://microsoftedge.microsoft.com/addons/detail/google-master-hub/ddppenlcdmkjojmkmgdhlnoohjgogmnh) is publicly available; the store displays version 0.1.0 and 51 languages. Public listing is separate from full native field acceptance. The dated test evidence below is the original verification snapshot and remains unchanged.


# Dev.1 verification status · 31 December 2026

[English](../README.md) · [Türkçe](../README.TR.md)

---


Actual cloud execution:
- Git blob identity ba54d6d2cec2c3d8f9a1e94c51bacaef180d6f57: verified.
- Native Chrome MV3 and Firefox MV3 package build: passed.
- JavaScript syntax: passed for panel, bridge, background and preferences.
- Ten controlled background security/storage tests: 10/10 passed; no user data transmitted.
- Local native-browser smoke: BLOCKED, not a pass. System Chromium executable absent; official Playwright download rejected with HTTP 403; available headless screenshot executable does not start an MV3 extension service worker. Full Chromium CI smoke is configured to run separately in the repository.
- Additional real Chromium rendering of the adapted panel with a mocked extension bridge (controlled local fixture, no native installation): 9/9 passed, all four tabs, original color, consent refusal/response and zero page errors. This is not native MV3 acceptance.
- Firefox, Microsoft Edge and Opera native acceptance: pending.
- Browser-store submission/public listing: not performed. No claim that Dev.1 is production-ready.

The public source repository documents a development baseline. Test fixture results are not evidence of live external service availability.

## Hosted CI evidence

Exact rights build `0b6cb588`: native Chromium 19/19 and background security 10/10 passed; this supersedes the initial local Chromium install blocker for the hosted fixture only. Firefox/Edge/Opera native acceptance and actual store visibility are separate. [Current CI](https://github.com/efem360/Google-Master-Hub/actions).


- [Native Chromium screenshot evidence](https://github.com/efem360/Google-Master-Hub/actions/runs/53034899252), 19/19; Firefox installed and 9 local checks passed before confirm timeout, overall gate incomplete. No cross-browser or store claim.

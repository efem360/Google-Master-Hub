# Google Master Hub — future guarded store updates

**Guarded delivery infrastructure.** The first Microsoft Edge listing is publicly verified; Firefox and Opera reviews remain pending. Existing packages and account credentials are not changed. A development package is not automatically a qualified stable release. No credential creation, Chrome registration fee, store upload or vendor request is performed by a pull request.

| Store | Supported future mechanism | Initial listing |
| --- | --- | --- |
| Mozilla Firefox | Official AMO v5 listed version submission: public GUID/current version/license verification, authenticated authors GET, multipart upload, bounded validation poll, existing add-on version create including source ZIP. | First listing/manual metadata must exist and be approved/public before this adapter can run. Manifest GUID is `google-master-hub@efem360`; confirm actual numeric AMO ID, never reuse YouTube Master Hub. |
| Microsoft Edge | Official Update REST API v1.1, exact GMH product `d609af73-824d-4089-a5d3-d1b5741ab1ff`, upload package, bounded operation status poll, publish draft, bounded status poll. | [Official Edge Add-ons listing](https://microsoftedge.microsoft.com/addons/detail/google-master-hub/ddppenlcdmkjojmkmgdhlnoohjgogmnh) is publicly available. The API is only for existing published products; future operation authentication must be verified separately. |
| Opera | Build verified Chromium candidate and owner-assisted package handoff, exact GMH package `311832` / extension ID `lhikdjmlkamhkfjibbhjgaohfhcaihac`. | Official developer dashboard only. No documented supported scoped publishing API found. No undocumented session-cookie/CSRF extraction, reuse or scraping. |
| Chrome | Verified developer ZIP only. | Official Chrome Web Store v2 API is available for subsequent updates after registered paid developer account, initial manually created published item, OAuth and project-specific identity. No such authorized account/item is established; no registration, OAuth or payment action. |

## Protected review and automatic update flow

1. Review this draft, including actual mock API contracts, archive parity and tamper-rejection tests. Merge only after independent approval. Enable main protection and protected stable release tags. Review the workflow itself and any runtime changes; GitHub environments require owner reviewers and no administrative bypass, with allowed protected stable tags. Do not weaken branch protections to run this.
2. Complete the first store listing and real public approval, separately verify the actual current published version and no pending, dirty draft or in-review submission. Keep existing attribution, metadata, locales and license. The Mozilla source archive includes exact tracked source, vendor provenance, build script, LICENSE and AUTHORS.
3. Create protected **gmh-firefox-store**, **gmh-edge-store**, **gmh-opera-store** environments. In the owner’s GitHub interface personally enter new or authorized existing vendor keys as environment secrets (never chat, source, public logs or general repo secrets): Mozilla `AMO_JWT_ISSUER`, `AMO_JWT_SECRET`; Edge `EDGE_CLIENT_ID`, `EDGE_API_KEY`. If an existing account-wide key is to be used, the owner must authorize its use specifically for this repository/environment. Do not automatically copy credentials from other repositories. Opera needs no secret.
4. Review exact tested release SHA on protected current main and the real hosted `ci.yml` push success (native Chromium and Firefox); verify actual separate native Edge/Opera acceptance for those targets, live behavior, security/privacy/license/performance, source provenance, user-approved changelog, package versions and store dashboard. The existing Dev.1 is not automatically eligible just because a package builds. Follow the project's approved development cadence before stable.
5. Individually set environment variables `GMH_APPROVED_SHA` (40 hex current main), `GMH_APPROVED_TAG` (exact `vX.Y.Z`), `GMH_RELEASE_CONFIRMATION=tested-native-security-privacy-license-owner-reviewed`, and `GMH_TEST_EVIDENCE` JSON:

```json
{"releaseSha":"<exact SHA>","releaseTag":"<exact tag>","chromium":"passed","firefox":"passed","edge":"passed","opera":"passed","security":"passed","privacy":"passed","license":"passed","performance":"passed","evidenceReference":"https://github.com/efem360/Google-Master-Hub/actions/runs/<actual run>"}
```

The evidence JSON is attestation, not a substitute for actual tests. Each environment additionally needs fresh `GMH_STORE_STATE` JSON: 
```json
{"productId":"<actual confirmed only this GMH product ID>","addonId":123456,"releaseSha":"<exact SHA>","releaseTag":"<exact tag>","currentVersion":"<verified published numeric version>","listingStatus":"approved-public","draftStatus":"none","verifiedAt":"<actual UTC timestamp>"}
```
`addonId` is required only for Mozilla and the example is a placeholder. Edge exact product GUID is hardcoded; Opera exact GMH package ID is `311832`, not YTMH 311788; any other package ID is rejected. The gate requires a strictly increasing numeric version and a dashboard check less than 30 minutes old. The original store draft remains untouched if not approved/public.

6. Only after reviewing exact approval and required environment protection, enable the appropriate repository variable `GMH_FIREFOX_DELIVERY_ENABLED=true`, `GMH_EDGE_DELIVERY_ENABLED=true` or `GMH_OPERA_DELIVERY_ENABLED=true`. Keep unused target flags disabled; enable only the explicitly authorized target with the required exact release approval and all guards in place. Publish a stable non-draft, non-prerelease GitHub Release at exact tag. Branch push, PR, manual dispatch, rerun, old SHA, mismatched product/GUID, stale dashboard, pending draft, wrong version or duplicate release run will not publish.
7. Job output confirms an API submission or verification operation, not public listing approval. Check each official listing/Partner Center afterward; actual reviewed/public version is separate. Clear exact SHA/tag, state and enable variable after verified completion. If upload/publish errors or times out, inspect the relevant vendor dashboard and operation IDs; do not create a repeat release event. POST calls are never automatically retried. No private provider response/logging; bounded GET polls only. The API docs differ on Edge certification note formatting; the adapter uses the JSON notes object documented in Microsoft's update guide/example; any vendor disagreement stops, not retry with a different payload.

## Read-only credential verification (optional, owner-approved only)

Use separate protected **gmh-firefox-probe** and **gmh-edge-probe** environments with required owner review and protected **main** restriction. Enter secrets directly as above. Set exact `GMH_PROBE_APPROVED_SHA`, repository flag `GMH_FIREFOX_PROBE_ENABLED=true` or `GMH_EDGE_PROBE_ENABLED=true`; dispatch workflow on reviewed current main and select target. The AMO author permission check is a single documented authenticated GET, discards private body. To inspect a specifically known submitted version instead, set optional `AMO_STATUS_VERSION` to its exact numeric version in the protected probe environment. The authenticated version-status GET is read-only; if it reports public, the independent unauthenticated current-version GET must match before reporting public availability. A pending or unknown status is never claimed as approval. After a real AMO update the adapter likewise performs a bounded one-shot read-only status check; failures never retry the submission. Edge has **no general product metadata/status endpoint** in the documented v1.1 Update API. It can check an actual existing GMH operation using `EDGE_PROBE_OPERATION_ID` and `EDGE_PROBE_OPERATION_KIND=upload` or `publication`; do not invent an ID, do not create an operation to obtain an ID; without a valid prior operation the probe remains blocked. HTTP 200 access proof is not store upload/publication approval. Disable probe flags, remove one-time SHA and revoke/rotate temporary credentials if appropriate after verification.

## Opera manual handoff

Download `gmh-opera-handoff-<SHA>`, verify hashes, confirm exact existing [GMH package 311832](https://addons.opera.com/developer/package/311832/?tab=general) in official dashboard, and upload only with authorized same-release review. No automatic sign-in, token or upload. Chromium archive equality is not actual Opera acceptance.

## Official documentation

- [AMO v5 add-ons and version submission](https://mozilla.github.io/addons-server/topics/api/addons.html), [license slugs](https://mozilla.github.io/addons-server/topics/api/licenses.html), [JWT authentication](https://mozilla.github.io/addons-server/topics/api/auth.html), [authors endpoint](https://mozilla.github.io/addons-server/topics/api/authors.html)
- [Edge Update API v1.1](https://learn.microsoft.com/microsoft-edge/extensions/update/api/using-addons-api?tabs=v1-1), [REST reference](https://learn.microsoft.com/microsoft-edge/extensions/update/api/addons-api-reference)
- [Opera publishing guide](https://help.opera.com/en/extensions/publishing-guidelines/), [testing](https://help.opera.com/en/extensions/testing/)
- [Chrome Web Store registration](https://developer.chrome.com/docs/webstore/register/), [Chrome Web Store API v2](https://developer.chrome.com/docs/webstore/using-api/)

Pinned Mozilla add-on ID: `3193636`; initial review version ID `6962316` is a separate object. Automation does not publish before the first approved public listing.

## Native CI parity and version-neutral packages

The CI artifacts are named by exact source SHA. Package ZIP filenames derive from the numeric package version, and both manifests must match it. Native Chromium, Firefox and Edge jobs build/test the exact current candidate; Firefox and Edge use checksum-verified CI artifacts. Edge uses an isolated WebDriver test-packed CRX and synthetic Google pages, not a store or live account. The release guard verifies all three named successful jobs in the same exact protected-main CI run, and rejects a missing/skipped/wrong-run job. The previously submitted 0.1.0 cannot be delivered again. Opera remains a documented manual handoff; the native controlled tests do not replace required field/performance acceptance or authorize store publication.

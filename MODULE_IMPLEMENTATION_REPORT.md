

---

# Phase 2A Addendum — Security and Backend Gap Closure

**Updated:** 2026-12-10  
**Scope:** Current source and `git diff` were inspected before changes. This addendum supersedes any earlier test status below where noted. No deployment, push, or `.env` file was created. Existing UI redesign files from the prior phase were left unchanged except frontend OTP-client wiring and the call hook payload needed to remain compatible with secured backend protocols.

## Previous-change verification

| Area | Verification / correction | Status |
|---|---|---|
| Firebase ID-token verification | `/user/sync` and `/user/login` only accept a token that `verifyFirebaseIdToken` checks via Firebase Identity Toolkit. No credentials were exercised, so live verification is not proven. | PARTIAL |
| Video upload | Auth middleware is before Multer; backend binds uploader/channel to authenticated account, validates title, uses randomized storage filename and caps uploads to 500 MiB. | PASS (source + syntax; no file upload execution) |
| History/likes/watch-later ownership | Controllers derive the owner from `req.authUser`; query routes require authentication. Guest `/history/views/:videoId` intentionally remains public because it only increments public video view count; it now validates the ID and responds instead of leaving the request hanging. | PASS (source + syntax; no DB/API integration run) |
| JWT / startup | No hard-coded JWT fallback. Backend validates non-placeholder JWT/OTP secrets and Mongo URL, connects to Mongo before listening, initializes required indexes, and fails startup without exposing connection URI. | PASS (source + syntax; real startup blocked by missing credentials) |
| CORS | Uses exact `CLIENT_URLS` origins plus localhost; Socket.IO shares the same policy. `TRUST_PROXY` is optional and must only be set behind a trusted proxy that overwrites forwarding headers. | PASS (source; deployment origin not exercised) |
| Duplicate middleware / route issues | Removed duplicate `bodyParser.json()` after Express JSON/urlencoded parsing. Restored unauthenticated guest view-count path. No duplicate route declarations found in inspected routes. | PASS (source + syntax) |
| Upload limit | Multer caps one file at 500 MiB, rejects non-video MIME submissions, writes random filenames under uploads, and API error handler returns a sanitized 413. MIME is client-provided, so media-content sniffing remains a gap. | PARTIAL |

## Phase 2A security changes

### OTP authentication
- Replaced `Math.random()` with `crypto.randomInt`; OTP codes are HMAC-SHA-256 hashed with separate `OTP_PEPPER` before Mongo persistence. Plain OTP is not stored or logged.
- Issued signed, 10-minute OTP challenge JWTs only after Firebase email/password credentials are accepted. The challenge binds user ID and random challenge ID; send/verify/complete-login accept the challenge instead of arbitrary user IDs or a client-selected channel.
- The server selects email for Tamil Nadu, Kerala, Karnataka, Andhra Pradesh, and Telangana and mobile elsewhere from an HTTPS IP-geolocation provider configured by `IP_GEOLOCATION_URL`. No client location or requested channel is trusted. Geolocation errors fail closed with 503.
- OTP lasts 5 minutes; resends have a 60-second database cooldown; a maximum of five verification attempts persists across resends for the same challenge; code verification and final login completion are single-use atomic updates. A process-local per-IP rate limiter is also applied.
- Missing Gmail/Twilio delivery configuration now fails closed. Removed old `[DEV MODE]` OTP logging and fake “sent” success. Legacy plaintext OTP values are unset and marked used at startup (OTP-session data only; no account/user data is removed); Mongo TTL cleanup expires old challenge records.
- **Provider limitation:** current email delivery is Nodemailer/Gmail, not Resend. Twilio is used for SMS. This phase did not silently substitute Resend or claim those provider requirements satisfied.

### Call signaling
- Socket identity continues to be derived from authenticated JWT/Firebase token at handshake; identity/presence registration cannot be set by client payload.
- Server now checks both users exist and are mutual friends before inviting, derives caller name from DB, generates opaque room UUID server-side, and ignores caller-provided room/name values.
- Accept/reject/cancel/end are checked against server-held call state and authenticated participant. Room token endpoint ignores client identity, requires an accepted call room and mints a Twilio token with the authenticated DB user ID. Calls expire for token authorization after one hour; ringing invitations expire after 30 seconds. Call invitations are throttled.
- Online presence is returned only to the viewer’s known friends. State is in process memory and requires a single backend instance or shared coordination to support horizontal scaling.
- **Provider limitation:** this remains Twilio Video, not LiveKit. No Twilio credentials or live call were tested.

### Remaining API security / validation
- Added route-specific request rate limits for sign-in/challenge, OTP, comments/translation, upload, download, friend operations, payments and call-token creation. Added 1 MiB JSON/form request limits and sanitized Express error responses.
- Comment and translation input lengths/language-code format are bounded; comment list and user lists are capped. Mongo object IDs are validated on affected history/like/watch/download routes.
- Free download quota now records an IST date and has a partial unique index to serialize concurrent free downloads. Path resolution rejects stored paths outside `uploads/`. The unique-index creation is awaited before server listen.
- Payment verification now uses constant-time HMAC compare, validates IDs/signature shape, fetches Razorpay order and payment server-side, requires captured payment/paid order, validates user/plan/amount/currency/order relationship, and persists unique payment/order records for replay/idempotency protection. Duplicate verification reconciles user plan without duplicate invoice after `invoiceSentAt` is recorded.
- Startup initializes OTP TTL, download quota, and payment unique indexes before listening. No production data/schema migration was run; index creation must be tested against a staging database before release.

## Files changed in Phase 2A

**Backend:**
- `server/.env.example`
- `server/Modals/Otp.js`, `server/Modals/download.js`, new `server/Modals/Payment.js`
- `server/controllers/auth.js`, `comment.js`, `download.js`, `friend.js`, `history.js`, `like.js`, `otp.js`, `payment.js`, `video.js`, `watchlater.js`
- `server/filehelper/filehelper.js`, `server/index.js`
- `server/middleware/rateLimit.js` (new)
- `server/routes/apiAuth.js`, `auth.js`, `comment.js`, `download.js`, `friend.js`, `history.js`, `like.js`, `otp.js`, `payment.js`, `video.js`, `videoCall.js`, `watchlater.js`
- `server/services/email.js`, `jwt.js`, `otp.js` (new), `sms.js`
- `server/socket/callSignaling.js`
- `server/package.json`, `server/package-lock.json`
- `server/tests/otp.test.js` and `server/tests/call-signaling.test.js` (new)

**Frontend protocol compatibility:**
- `yourtube/src/components/AuthDialog.tsx`
- `yourtube/src/hooks/useVideoCall.tsx`
- `yourtube/src/lib/authApi.ts`
- `yourtube/src/lib/otpApi.ts`

The existing redesign files and reports are present from the previous turn but were not otherwise modified in Phase 2A.

## Checks actually executed

| Check | Actual result | Status |
|---|---|---|
| Inspect package-lock mismatch | Confirmed `ffmpeg-static`, `ffprobe-static` and transitive entries were missing from lock although declared in `server/package.json`. Updated only lock resolution; no dependency was added/removed from package manifest in this lock repair. | PASS |
| Backend install | `npm ci --ignore-scripts --no-audit --no-fund` in `server/` completed successfully after lock repair (194 packages). Install scripts were intentionally disabled; native/downloaded FFmpeg binaries and media behavior were not verified. | PASS (dependency resolution); media install/runtime UNVERIFIED |
| Backend JS syntax | `find server -name '*.js' -not -path '*/node_modules/*' -print0 | xargs -0 -n1 node --check` (pipe used `xargs`; equivalent command was executed) exited 0 after final code edits. | PASS |
| Backend automated tests | `npm test` → Node test runner, 4 tests, 4 passed, 0 failed: OTP format/HMAC storage validation; challenge purpose/token validation; mocked IP-state-to-channel mapping; mocked socket signaling verifies mutual-friend invitation, server room generation, forged accept/end rejection, and participant token authorization. These are unit tests with mocked provider/DB/socket behavior, not production integration tests. | PASS (unit-level) |
| Frontend TypeScript | `npx tsc --noEmit` in `yourtube/` exited 0 after OTP API contract changes. | PASS |
| Diff whitespace | `git diff --check` exited 0. | PASS |
| Frontend production build | `npm run build` compiles code but fails at Next page-data collection with Firebase `auth/invalid-api-key`. No valid Firebase web config is available. | BLOCKED |
| Backend live startup / API tests | Not run against MongoDB because no real `DB_URL`, `JWT_SECRET`, `OTP_PEPPER`, or provider setup is configured. Startup now intentionally refuses placeholders/missing mandatory values. | BLOCKED |
| Firebase/Razorpay/email/SMS/geolocation/Twilio calls | No valid credentials or live endpoints were used. IP-geolocation unit test uses mocked `fetch`; no provider availability claim. | BLOCKED / UNVERIFIED |
| Real database indexes/migrations | `Otp.init`, `Download.init`, and `Payment.init` are now awaited by startup, but no Mongo database was available to build/test indexes. | BLOCKED |

## Required environment configuration

Add to `server/.env` (never commit it):
- `DB_URL` — real MongoDB URL; placeholders now cause startup failure.
- `JWT_SECRET` — unique random string at least 32 characters; placeholder strings rejected.
- `OTP_PEPPER` — separate unique random value at least 32 characters; placeholder strings rejected.
- `IP_GEOLOCATION_URL` — trusted HTTPS URL template containing `{ip}` and returning a state/region field. The sample is ipapi.co; provider is not tested. The client IP is disclosed to this provider.
- `TRUST_PROXY` — only configure for the actual trusted proxy topology (e.g. correctly configured hop count); otherwise proxy headers can falsify the region used for OTP channel policy.
- `CLIENT_URLS` — exact comma-separated deployed frontend origin(s).
- For actual OTP delivery, configure `EMAIL_USER`/`EMAIL_PASS` (current Gmail SMTP) and `TWILIO_ACCOUNT_SID`/`TWILIO_AUTH_TOKEN`/`TWILIO_PHONE_NUMBER`.
- `FIREBASE_API_KEY` and frontend `NEXT_PUBLIC_FIREBASE_*` remain required for Firebase functionality; Razorpay test keys and Twilio Video API keys are still needed for their services.

## Remaining blockers / security limits

1. **MFA coverage is not global:** the existing Google/Firebase account-sync route and Firebase client auto-sync paths still accept verified Firebase ID tokens directly. Password sign-in now uses the new OTP challenge, but full policy-level MFA for every Google/signup/session-resume path requires an auth-flow redesign and server-side session state. Do not treat all login methods as MFA-enforced yet.
2. IP-based OTP policy depends on a trusted proxy configuration and external geolocation provider accuracy/availability. Missing provider fails closed (OTP sign-in unavailable); unit mapping was mocked only.
3. Per-process rate-limit maps do not share limits across multiple backend instances. Use shared Redis/database limits in a horizontally scaled production deployment.
4. Socket call/presence state is in memory and not coordinated across backend instances. Calls currently require one signaling process; no LiveKit integration exists.
5. MongoDB indexes and migration behavior are unverified. Existing historical data could reveal index-build failures; stage and back up before rollout. Startup will now stop instead of serving if index creation fails.
6. Upload MIME type is client asserted; a real content-signature/ffprobe validation step and server-side upload quotas are still needed. FFmpeg install scripts were disabled during CI-style install, so transcoding was not tested.
7. Some remaining endpoints/flows need stronger business-level tests: concurrent comment vote aggregation/removal, free quota against a real Mongo unique index, payment replay with Razorpay sandbox, API ownership integration, phone-number verification, and call token issuing against Twilio.
8. Payment verification relies on Razorpay response shape/status and unique Mongo indexes; no sandbox credentials/API were used. Invoice provider remains Gmail/Nodemailer rather than Resend.
9. No database/Firebase, SMTP, Twilio, geolocation, or Razorpay integration was exercised. Production readiness is not established.

**Phase 2A overall: PARTIAL.** Security controls were implemented and syntax/type/unit checked. External credentials, MongoDB index behavior, full integration tests, and universal MFA remain blocked or unverified.

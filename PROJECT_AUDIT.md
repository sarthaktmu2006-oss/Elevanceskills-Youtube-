# YourTube Project Audit

**Audit date:** 2026-12-10  
**Scope:** Read-only source/configuration inspection of the checked-out repository. No application files or dependencies were changed.  
**Runtime evidence:** None. Neither app has `node_modules`; no build, test, browser session, database, or third-party credentials were exercised. Therefore source-level observations are distinguished from runtime verification below. `PASS` is reserved for verified runtime evidence; source appears implemented is described as `PARTIAL` or `UNVERIFIED`.

## Executive summary

The repository contains a Next.js/React frontend and an Express/Socket.IO + MongoDB backend. Most of the six requested feature areas have meaningful code, but none could be runtime-confirmed. Several critical security findings prevent production use: unauthenticated public user lookup/create/login paths; OTP send/verify endpoints lack caller identity, attempt limits, and rate limiting; video upload is unauthenticated; history/likes/watch-later endpoints trust caller-supplied user IDs; JWT uses a hard-coded fallback secret; and CORS is hard-coded rather than environment-driven. The stated Google Cloud Translation, IP geolocation, Resend, LiveKit, and Firebase security rules are not actually present as specified (translation uses external public services; city uses browser coordinates/Nominatim; email uses Nodemailer/Gmail; calls use Twilio Video; no Firebase rules file exists).

## 1. Project architecture and structure

### Frontend (`yourtube/`)
- Next.js Pages Router, React 19, TypeScript, Tailwind CSS v4. Source under `src/pages`, `src/components`, `src/context`, `src/hooks`, `src/lib`, and `src/styles`.
- Pages: `/` home, `/explore`, `/search`, `/watch/[id]`, `/channel/[id]`, `/history`, `/liked`, `/watch-later`, `/subscriptions`, `/plans`, `/profile/downloads`, plus Next's `/api/hello` example. `_app.tsx` and `_document.tsx` provide app shell/document setup.
- Major components include header/sidebar, video grid/cards/player/uploader, channel/profile views, comments, authentication/OTP dialogs, plan upgrade, download/history/liked/watch-later content, and `VideoCall/*` components.
- Integrations/utilities include Firebase client auth, Axios API client, socket.io client, Razorpay checkout, geolocation helpers, plans, comment validation, and gesture/call hooks.
- `next.config.ts` has a dev-origin allowlist containing localhost and private IP addresses; no Vercel configuration file is present. Backend URL falls back to localhost.

### Backend (`server/`)
- Express 5 HTTP server, Socket.IO signaling, Mongoose models and controllers; routes are mounted under `/user`, `/video`, `/like`, `/watch`, `/history`, `/comment`, `/api/download`, `/api/downloads`, `/api/payment`, `/api/otp`, `/api/auth`, `/api/video-call`, `/api/friends`.
- Models: user, OTP, comment, download, history, like, video, watch-later. Services cover Firebase REST verification, JWT, email, SMS, translation, and media processing; local uploads are served from `/uploads`.
- `server/package.json`: `npm start` uses nodemon; test script is a deliberate “no test specified” failure. `yourtube/package.json`: Next dev/build/start and `next lint` scripts.
- Deployment guide documents Vercel frontend and Render backend, but no Render/Vercel deployment manifest was found. Backend CORS allowlist is hard-coded in `server/index.js`, not derived from documented `CLIENT_URLS`.
- No Firebase rules, automated test/spec files, or root package manifest found. `.env.example` is backend-only; frontend Firebase/backend variables are documented in source and deployment guide but there is no frontend `.env.example`.

## 2. Pages, routes, and observed behavior

Frontend routes listed above are present as page source. The home page renders category tabs and a video grid. The watch page combines player, information, related videos and comments. Plans and profile downloads have dedicated pages. Source presence alone does not establish successful navigation, data loading, or mobile behavior.

Backend route inventory:
- `/user`: sync/login, authenticated `me`, profile update, phone update.
- `/api/auth`: signin and OTP-gated complete-login.
- `/api/otp`: send and verify OTP (both unprotected routes).
- `/video`: public upload and video listing.
- `/comment`: public list/translation; authenticated post/like/dislike/edit/delete.
- `/api/download/:videoId` and `/api/downloads/history`: authenticated download and download history.
- `/api/payment`: authenticated create order and verify payment.
- `/api/friends`: authenticated friend search/list/add/remove.
- `/api/video-call/token`: authenticated Twilio token generation.
- `/like`, `/watch`, `/history`: several routes use a URL user ID or video ID and are not protected by `authenticate`.
- Socket.IO handshake requires a validated JWT/Firebase token and derives identity server-side, but signaling event authorization is incomplete (see security section).

## 3. Six internship modules

### Module 1 — Advanced Comments
- Multilingual entry/display: **PARTIAL (code inspection)** — Unicode language-specific script heuristic and translation endpoint/client affordance exist. Detection is rudimentary and labels Latin script as English; this is not general language identification.
- Google Translation: **FAIL** — no Google Cloud Translation SDK/API integration. `server/services/translation.js` calls Lingva, MyMemory and optionally LibreTranslate. Public-provider availability and translations were not executed.
- Like/dislike: **PARTIAL (code inspection)** — authenticated endpoints track voter IDs and prevent duplicate toggles; dislike removes a comment when count reaches two. Database concurrency/race behavior is untested; no atomic update/transaction, and a concurrent toggle can lose updates.
- City detection: **PARTIAL (code inspection)** — browser geolocation plus OpenStreetMap Nominatim reverse geocoding returns city and client submits it. It is not IP geolocation; user can deny/location-spoof, and backend trusts submitted city.
- Special-character blocking: **PARTIAL (code inspection)** — server validates permitted Unicode letters/numbers/marks, whitespace and punctuation. This also blocks many legitimate symbols/emojis and is not sanitization for every input context.
- Automatic removal at two qualifying dislikes: **PARTIAL (code inspection)** — author cannot dislike own comment; any two distinct logged-in accounts trigger deletion. No anti-abuse controls prevent sockpuppet accounts; not runtime-tested.

### Module 2 — Video Downloads
- Download button and history: **PARTIAL (code inspection)** — UI/API/model/history route exist; backend streams local upload file and records history.
- Free one-per-day / paid unlimited: **PARTIAL (code inspection)** — controller counts downloads from IST midnight for free plan and allows paid plans. Check and insert are not atomic, so concurrent requests can exceed quota. Download source files on ephemeral Render disk are not durable; path resolution and filesystem access should be restricted to upload root.
- Profile Downloads section: **PARTIAL (code inspection)** — `/profile/downloads` page and content component exist; runtime rendering/data behavior unverified.

### Module 3 — Subscription System
- Plan prices/limits: **PARTIAL (code inspection)** — plan helpers define free ₹0/5 min, bronze ₹10/7 min, silver ₹50/10 min, gold ₹100/unlimited. Frontend/backend enforce/watch presentation require runtime checking; do not assume playback limits cannot be bypassed client-side.
- Razorpay test payment: **PARTIAL (code inspection), BLOCKED for live verification** — order creation and HMAC signature verification exist; verification fetches server-side order, checks notes/user/amount and updates plan. Credentials absent in repository template (placeholders); no live transaction was attempted. Payment replay/idempotency and verification of payment captured/status are not established in the inspected controller.
- Resend invoice emails: **FAIL** — email service is Nodemailer with Gmail SMTP (`EMAIL_USER`/`EMAIL_PASS`), not Resend. Invoice is best-effort after plan update.

### Module 4 — Context-Aware Theme and Authentication
- Theme window/state: **PARTIAL (code inspection)** — browser geolocation coordinates are matched against coarse bounding boxes for five target states; light mode is computed for 10:00–12:00 IST, dark otherwise. Geolocation denial defaults dark; coordinate-box overlap/border accuracy is not state-boundary-grade. Manual theme toggle suppresses automatic changes for the session. No runtime/timezone tests.
- Email OTP in five states, mobile OTP elsewhere: **PARTIAL / security-critical** — OTP APIs and UI exist, but `sendOtp` accepts a client-chosen `channel` and does not enforce region-based channel selection. OTP is generated using `Math.random`, stored in plaintext, and endpoint lacks rate/attempt limits. OTP send/verify do not require Firebase-authenticated caller or bind userId to authenticated identity. Email/SMS fall back to logging OTP to server console when credentials are absent.
- Resend and Twilio: **FAIL for Resend; PARTIAL for Twilio SMS** — Nodemailer/Gmail is used for email. Twilio SMS code exists but requires account credentials and has not been exercised. These providers are configuration-gated.

### Module 5 — Gesture Player
- **PARTIAL (code inspection)** — `useVideoGestures` implements two taps left/right for ±10 seconds, single center tap pause/resume, triple center next, triple left comments, and triple right attempts to close window then navigates to `about:blank` when browser blocks `window.close()`. Hook is wired from player source. Gesture interaction with native video controls, tap timing, browser policies, and touch devices was not tested. “Close website” cannot reliably close a user-opened browser tab; fallback blanks the page.

### Module 6 — VoIP
- Friends and calls: **PARTIAL (code inspection)** — friend CRUD, socket signaling, authenticated Twilio Video token endpoint and call UI/hook exist. Product asks for LiveKit; no LiveKit dependency/integration exists; implementation uses Twilio Video.
- Screen sharing: **PARTIAL (code inspection)** — screen-share code and controls are present, but actual support/runtime and remote track handling were not exercised.
- YouTube screen sharing: **UNVERIFIED / likely partial** — browser screen capture can share a selected tab/window, but source has no explicit YouTube-specific integration; cannot confirm permission and capture flow.
- Call recording saved locally: **PARTIAL (code inspection)** — browser `MediaRecorder` and download flow are present in `useVideoCall`; user must grant capture permissions and local recording is browser-generated. Runtime/browser support and whether the recording captures all requested streams were not verified.
- LiveKit integration: **FAIL** — package/service/token path is Twilio, not LiveKit.

## 4. Integration status

| Integration | Status | Evidence / limitation |
|---|---|---|
| React | PARTIAL | React 19 dependency and UI source exist; no build/runtime evidence. |
| Node.js | PARTIAL | ES module backend source and Node dependencies exist; no server start performed. |
| Express | PARTIAL | Express routes/server exist; unauthenticated and misconfigured route concerns below. |
| Firebase | PARTIAL / BLOCKED | Client Firebase auth and server REST token verification exist; runtime credentials/config absent. No Firebase security rules file because this app uses MongoDB for application data. |
| Vercel | UNVERIFIED | Deployment guide describes it; no deployment config or deployed URL verified in this audit. |
| Render | UNVERIFIED | Deployment guide describes it; no Render manifest/deployment verification. Local file storage is ephemeral on typical hosted instances. |
| Razorpay | PARTIAL / BLOCKED | SDK/order/signature logic present; `.env.example` placeholders only, no credentials or live/test execution. |
| Resend | FAIL | Not referenced; Nodemailer/Gmail SMTP instead. |
| Twilio | PARTIAL / BLOCKED | SMS service and Twilio Video token/call stack present; credentials not supplied or exercised. |
| Google Cloud Translation | FAIL | No Google Cloud Translation usage; alternate public translation providers only. |
| IP Geolocation | FAIL | Browser geolocation and Nominatim reverse geocoding are used instead; no IP-based geo service. |
| LiveKit | FAIL | No LiveKit dependency/API; Twilio Video is used. |
| MongoDB | PARTIAL / BLOCKED | Mongoose models and DB connection exist; `DB_URL` is placeholder in example and no database connection tested. |

## 5. Security audit

### Critical / high-priority findings
1. **Public account creation/login-by-email path:** `POST /user/login` and `POST /user/sync` are unprotected; inspect `controllers/auth.js`: login creates a Mongo user from an email alone when no ID token is supplied. If reachable, this enables account impersonation/creation without proving email ownership. Restrict/remove legacy route and require verified Firebase identity.
2. **OTP account takeover exposure:** `/api/otp/send` and `/verify` are public and trust arbitrary `userId`; `complete-login` only checks for any recently used OTP for that user, rather than an authenticated login challenge/session. OTP uses non-cryptographic `Math.random`, plaintext DB storage, no attempt throttling/lockout, no resend cooldown, and no per-IP/user rate limiting. Enforce server-selected channel/region and bind OTP flow to a short-lived challenge established after Firebase password auth.
3. **Unauthenticated uploads:** `POST /video/upload` has no authentication, ownership checks, size/type validation beyond upload middleware assumptions, or rate limiting. It can consume disk/CPU (FFmpeg) and publish arbitrary uploads. Review `filehelper.js` and apply limits, auth, content validation, quotas, safe storage.
4. **Broken object-level authorization:** `/history/:userId`, `/like/:userId`, `/watch/:userId` and associated mutation endpoints are unprotected and accept user IDs from caller. Other history/view writes are also unprotected. Add auth and always use `req.authUser`; enforce ownership.
5. **Weak JWT fallback:** `server/services/jwt.js` silently signs/verifies using literal `yourtube-dev-jwt-secret` if `JWT_SECRET` absent. Fail startup in production if secret missing; rotate any deployed secret.
6. **Signaling authorization:** socket handshake identity is authenticated, but call signaling accepts caller-provided `calleeId`, `callerId`, `peerId`, room name, and unrestricted accept/end events without verifying mutual friend relationship, call invitation, peer membership, or room binding. A connected user can forge signaling actions; room-name/token flow should be server-issued and bound to both participants.
7. **CORS/deployment mismatch:** allowlist is hard-coded, does not use `CLIENT_URLS`, and appears to omit documented current frontend origins. Can block legitimate deployment while config may accidentally expose other origins if changed unsafely. Socket CORS has same issue.
8. **Translation endpoint abuse:** public endpoint has no authentication, input length limits, provider timeout, or rate limiting; may proxy arbitrary-volume requests to external services.

### Additional observations
- No Firebase security rules exist; backend data is MongoDB, so authorization must be implemented in API (it is missing on some routes). Firebase client API key is public by design, but authentication/domain restrictions still belong in Firebase project configuration.
- Razorpay implementation correctly uses server HMAC SHA-256 and authenticated API route, fetches order metadata and checks account/amount. Improve constant-time signature comparison, verify payment status/captured state and currency, persist order/payment IDs with unique constraints, and make activation idempotent. Avoid logging key IDs/order identifiers unnecessarily.
- OTP records store cleartext codes, no TTL index/cleanup is evident, no maximum attempts, and `complete-login` can rely on any recent used OTP without identifying channel/challenge.
- `CLIENT_URLS` is documented but ignored. No rate limiting package/middleware found.
- Backend upload/static file and video lookup endpoints expose public media; validate that this is intended. File access uses local paths and must constrain resolved path under upload directory.
- Input validation is inconsistent. Comment validation is present; route IDs, upload metadata, translation target language/text bounds, friend actions and profile fields need uniform schemas/limits.
- `server/.env.example` contains placeholders, not actual credentials; no committed real secrets were found by the inspected references. Repository audit is not a complete secret-scanner run.

## 6. UI/UX audit (source inspection only)
- No browser/rendering pass was possible, so visual defects are not asserted as observed. Responsive breakpoints, route transitions, keyboard accessibility, and loading/error states require execution testing.
- Source contains many individual components and page-level layouts; no unified design-system audit or screenshot comparison was possible. `components/ui` has Radix wrappers but app-specific buttons/layouts may still differ.
- Theme initializes dark and waits for geolocation; denial/loading behavior can leave default dark and there is no explicit user-facing location failure explanation. Manual toggle permanently suspends automatic context updates for current mount.
- Async services and pages need runtime review for empty/error states and graceful backend-down handling. The frontend depends on a configured backend URL; fallback to `localhost:5000` is unusable for a deployed browser unless properly configured.
- `next.config.ts` hardcoded dev-origin IPs/localhost can be inadequate for hosted preview origins. Deployment guide must be checked against actual Vercel/Render config.
- Gesture “close” navigates a normal tab to blank page, surprising and difficult to reverse; this is not equivalent to closing the app.
- Profile downloads, plans, comments, and call pages/components exist, but presence is not proof of complete flows.

## 7. Missing functionality / important gaps
- Requested Resend, Google Cloud Translation, IP geolocation, LiveKit: absent (alternatives used or no equivalent).
- No Firebase security rules; no automated tests; test scripts are placeholders.
- No frontend `.env.example` or deployment manifests; documented `CLIENT_URLS` does not drive CORS.
- OTP channel choice is not enforced by detected region; user-location and auth flow are not securely bound.
- No rate limiting across authentication, OTP, translation, upload, or payment routes.
- Durable object storage for uploads/downloads is not implemented; local disk is not reliable on ephemeral hosting.
- No demonstrated graceful recovery for concurrent download quota/payment activation; no monitoring/health-readiness probes beyond root text response.

## 8. Critical bugs and risk summary
- Unauthenticated email-only login/user creation enables impersonation (critical).
- Public OTP routes + userId trust + weak OTP generation/verification controls make account takeover plausible (critical).
- Public unauthenticated upload can exhaust server resources (high).
- User-ID-based history/like/watch routes allow data access/modification without access control (high).
- Hard-coded JWT secret fallback is unsafe in any misconfigured production deployment (high).
- Socket call events lack participant/friend/room authorization (high).
- Advertised modules do not match providers: Resend/GCP Translation/IP geo/LiveKit are not implemented.
- No tests/build/runtime evidence, no production credentials, and no persistence verification. Overall live production readiness is **not established**.

## 9. Recommended implementation order
1. **Contain security risk:** remove/restrict unauthenticated legacy login/sync; secure user-scoped routes and upload; bind OTP to verified sign-in and enforce channel policy; cryptographic OTP/hash/attempt limits/rate limiting; fail closed on missing JWT secret.
2. **Enforce API authorization and validation:** validate every route ID/body/file, ownership, friend relationship and call participants; secure signaling rooms and tokens; add CORS from a validated environment allowlist and security headers/body limits.
3. **Payment correctness:** persist orders/payment records, enforce idempotency/captured status/currency/signature validation, and test duplicate/replay/failure cases; then verify invoice delivery configuration.
4. **Storage and quotas:** move media to durable object storage, enforce safe paths and upload/download controls, and make daily quotas atomic.
5. **Clarify provider requirements:** either implement requested Resend, Google Cloud Translation, IP geolocation, and LiveKit or explicitly revise product specification; remove claims that alternatives satisfy those exact integrations.
6. **Build automated tests:** unit/integration tests for auth/OTP, ownership, comments/dislike threshold, IST quota, plan limits, Razorpay verification, gesture state machine, and call signaling.
7. **Execute deployment verification:** configure secrets and origins, build frontend, start backend against isolated test MongoDB, deploy staging, run end-to-end flows and inspect logs. Do not expose credentials in logs.
8. **UI/UX pass:** test all routes at mobile/tablet/desktop sizes; document loading/empty/error states, keyboard/accessibility, visual consistency and browser-permission behavior; then prioritize design changes.

## Verification boundary
This report is based on source and configuration files only. No dependency installation, file edits other than this requested report, API calls to external integrations, database access, browser interaction, application build, or automated/runtime test was performed. All conclusions labeled code-inspection reflect code paths found, not successful execution.

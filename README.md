# RedRelay API

Express and MongoDB backend for the RedRelay blood donation platform.

## Setup

Use Node.js 22+. Install dependencies with npm install, then configure the local ignored .env using .env.example:

- MONGODB_URI, MONGODB_DB and a unique BETTER_AUTH_SECRET of at least 32 characters.
- BETTER_AUTH_URL and CLIENT_ORIGIN, both http://localhost:3000 for the local reverse-proxied client.
- IMGBB_API_KEY for avatar uploads.
- SSLCOMMERZ_STORE_ID / SSLCOMMERZ_STORE_PASSWORD for **sandbox credentials only**. PAYMENT_CALLBACK_ORIGIN defaults to the client origin; use a public HTTPS callback origin in deployment.
- GEMINI_API_KEY and GEMINI_MODEL for the educational assistant. Use your chosen free-tier project/model and check quota before enabling public use.

Never commit .env or expose provider credentials in frontend code. Keep Atlas access restricted to approved network addresses, and TLS certificate validation enabled.

Run:

```bash
npm install
npm start
```

API health: http://localhost:5000/api/health

## API modules

- /api/auth: Better Auth email/password registration, login, sessions and JWT
- /api/users: protected profile, public donor search, admin-only account management
- /api/uploads/avatar: bounded JPEG, PNG or WebP profile image upload
- /api/requests: public pending requests, role-aware request CRUD and status transitions
- /api/dashboard/stats: admin and volunteer statistics
- /api/funds: authenticated sandbox checkout, verified funding history and payment status
- /api/chat: bounded educational Gemini questions, with rate limits and privacy guidance
- /api/contact: support message submission and admin-only inbox

JWT verification also checks the matching active session; role and status are server-owned. Payment is counted only after SSLCOMMERZ validates the amount, transaction ID, currency, status and risk. No real-money endpoint is used.

## Tests and diagnostics

```bash
npm test
npm run check
npm run diagnose:db
npm run smoke:live
npm run smoke:flows
npm run ai:models
```

Unit tests run without remote Atlas. Live smoke tests require an authorized working connection. They use synthetic accounts and clean those records up afterward; the avatar smoke test uploads a non-personal logo. The real authentication/ImgBB smoke test and donation lifecycle smoke test passed. A BDT 100 SSLCOMMERZ sandbox payment was verified by the gateway, returned to the client and persisted exactly once in MongoDB. AI provider runtime and deployed callback/IPN verification remain pending. Use npm run verify:payment -- <transaction-id> <expected-BDT-amount> for read-only verification. The model listing script prints identifiers, not secrets, and does not guarantee free quota.

Run npm run sync:locations to refresh the assignment geocode dataset in both repositories with the source license. Current dataset contains 64 districts and 497 listed upazilas.

Client repository: https://github.com/rafidhasansydney/redrelay-client


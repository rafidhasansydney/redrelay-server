# RedRelay API

Express and MongoDB backend for the RedRelay blood donation platform.

## Setup

1. Install Node.js 22+ and run `npm install`.
2. Copy `.env.example` to `.env` if needed. Set a MongoDB connection URI and a unique random Better Auth secret (32+ characters). Never commit these values. MongoDB Atlas (replica set) is expected by the configured auth adapter.
3. Set the allowed client origin and Better Auth public URL. Locally these are both `http://localhost:3000` when the client reverse-proxies API requests to the backend.
4. Run `npm run dev`. Check `http://localhost:5000/api/health`.

## Initial API

- GET /api/health - database connectivity
- /api/auth/* - Better Auth email/password registration, login, session and JWT routes
- GET /api/users/me - current profile; requires both a signed JWT and the matching persistent session

Registration uses server-owned donor and active defaults. Roles and status are checked server-side. The JWT is short-lived and the session is rechecked instead of trusting browser-selected roles.

The frontend auth connection, ImgBB upload, request management, funding and chatbot are upcoming milestones. This code needs to be tested with the configured database before deployment.

## Diagnostics and tests
Run npm run diagnose:db to test SRV lookup, verified TLS handshakes, and database ping without printing the URI or credentials. It does not change Atlas access rules or certificate validation. Run it from the ordinary user terminal if the coding sandbox has restricted network access.

Run npm test for isolated Better Auth registration, login, session, token verification, profile update, role escalation protection, blocked-user protection and logout tests. The memory adapter is used only within tests; production still requires MongoDB Atlas.

Run npm run sync:locations to import the assignment's Bangladesh geocode dataset from nuhil/bangladesh-geocode into both repositories, with its license. A small temporary location list is included until the full import succeeds; do not treat this as full Bangladesh coverage.

POST /api/uploads/avatar accepts verified JPEG, PNG or WebP files up to 3 MB from the frontend origin. The server keeps the ImgBB key private and rate-limits upload requests. Actual ImgBB and Atlas integrations require live testing.

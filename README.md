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

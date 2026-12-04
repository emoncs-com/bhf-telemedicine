# BHF — Telemedicine Marketplace for Bangladesh

BHF connects patients with **BMDC-verified doctors and partner hospitals** for video consultations, the way a food-delivery marketplace connects restaurants and customers. Patients book a slot, pay with bKash, Nagad or card, consult by video and receive a digital prescription that any pharmacy can verify.

**Live demo:** https://emoncs-com.github.io/bhf-telemedicine/

[![API security tests](https://github.com/emoncs-com/bhf-telemedicine/actions/workflows/api-tests.yml/badge.svg)](https://github.com/emoncs-com/bhf-telemedicine/actions/workflows/api-tests.yml)

> The live site is a portfolio demo. It runs entirely in the browser with fictional doctors and hospitals, and takes no real payments. The production API with all security controls is in [`server/`](server).

| Light | Dark |
| --- | --- |
| ![Home page, light theme](docs/home.png) | ![Home page, dark theme](docs/home-dark.png) |

## Try it

Open the demo, click **Sign in**, and choose a demo account:

| Role | What to try |
| --- | --- |
| Patient | Book a doctor, pay with the test gateway, join the live call, download a prescription |
| Doctor | Join today's consultation, write a prescription, mark it complete, edit weekly hours and fee |
| Hospital | See the hospital's doctors, appointments and payouts |
| Admin | Approve or reject new doctors after a BMDC check, refund payments, read the audit log |

Pharmacies can check a prescription at **Verify prescription** (demo code `BHF7K2M9QX`).

## Features

- **Four roles** with separate dashboards: patient, doctor, hospital admin, platform admin
- **Doctor verification:** new doctors stay hidden until an admin checks their BMDC number
- **Booking:** weekly schedules in Bangladesh time, 10-minute slot holds, no double-booking
- **Escrow payments:** money is held until the consultation is completed, then split into doctor payout and platform commission; cancellations are refunded
- **Video consultation** in a private, unguessable room that opens 10 minutes before the start
- **Digital prescriptions** with a public verification code that shows only patient initials
- **Hospital partnerships:** hospital-level commission and a scoped hospital panel
- **Audit log** of bookings, payments, approvals and record views
- **Bangla and English interface**, with Bangla numbers and dates
- **Family profiles:** book for parents, children or a spouse from one account
- **Report uploads:** patients share PDFs and images with the doctor of that appointment
- **Reviews and ratings** after a completed consultation, one per appointment
- **Notifications** in the app and by email, plus a reminder an hour before each consultation
- **Email verification and password reset** with single-use, expiring links
- **SSLCommerz hosted checkout** (bKash, Nagad, cards) in sandbox mode
- **Light and dark themes** (follows the system setting, remembers your choice) and subtle motion that switches off for people who prefer reduced motion

| Patient dashboard (Bangla) | Doctor: patient's reports | Admin: doctor verification |
| --- | --- | --- |
| ![](docs/patient-dashboard-bangla.png) | ![](docs/consultation-reports.png) | ![](docs/admin-verification.png) |

| Patient dashboard | Admin: doctor verification | Prescription |
| --- | --- | --- |
| ![](docs/patient-dashboard.png) | ![](docs/admin-verification.png) | ![](docs/prescription.png) |

## Security

Health records and payments are high-value targets, so the API is built defensively and every control below is covered by tests in [`server/tests`](server/tests/api.test.js), run on every push by GitHub Actions against MongoDB 7.

**Accounts**
- Passwords hashed with bcrypt (cost 12) and a password policy
- Account lock after 5 failed sign-ins; rate limiting on auth endpoints
- Same error and timing for unknown email and wrong password (no account discovery)
- 15-minute access tokens held in memory; rotating refresh tokens in `httpOnly` cookies, stored hashed
- Admin and hospital-admin accounts cannot be self-registered

**Authorization**
- Role and ownership checked on the server for every request
- Other people's records return 404, so ids cannot be probed
- Suspending a user ends access immediately

**Payments**
- Price is always read from the database; any extra field from the browser is rejected
- Gateway notifications accepted only with a valid HMAC-SHA256 signature (constant-time compare) and an exact amount match
- Idempotent processing: a replayed notification cannot confirm twice
- Late payments for an expired hold are refunded automatically
- SSLCommerz payments are confirmed only through the gateway's validation API (status, transaction id, amount, currency, risk level); the browser redirect and IPN body are never trusted alone
- Refunds go through the gateway's refund API; a refund is claimed atomically so it can never be sent twice
- All status changes use conditional updates, so two requests cannot both release or refund

**Medical files**
- File type checked by its signature bytes (PDF, PNG, JPEG), not its name; 5 MB limit
- Encrypted at rest with AES-256-GCM
- Readable only by the owner and the doctor of the linked appointment; every download is logged

**Account recovery**
- Verification and reset links are random, single-use and expiring, stored only as SHA-256 hashes
- "Forgot password" answers the same way whether or not the email exists
- A password reset signs the account out of every device

**Platform**
- Strict `zod` validation on every body and query blocks NoSQL injection
- Helmet security headers, CORS allowlist, JSON body size limit, Content Security Policy on the site
- Errors never return stack traces
- `npm audit` runs in CI

## Tech stack

| Part | Technology |
| --- | --- |
| Frontend | React 19, React Router, Tailwind CSS 4, Vite |
| API | Node.js, Express 5, Mongoose, zod, JWT, bcrypt |
| Database | MongoDB (unique partial index prevents double-booking) |
| Video | Jitsi (WebRTC) |
| Payments | Gateway-agnostic flow for bKash, Nagad, SSLCommerz, with a signed test gateway |
| CI/CD | GitHub Actions: API tests + GitHub Pages deploy |

```
bhf-telemedicine/
├── client/   React app (demo mode by default, live mode with VITE_API_URL)
├── server/   Express API, models, security middleware, tests
└── .github/  CI for tests and deployment
```

## Run locally

**API** (needs MongoDB 7+)

```bash
cd server
cp .env.example .env          # set JWT_SECRET and PAYMENT_WEBHOOK_SECRET (openssl rand -hex 32)
npm install
ADMIN_EMAIL=you@example.com ADMIN_PASSWORD='a-long-password' npm run seed
npm run dev                    # http://localhost:4000
npm test                       # needs MONGO_URI
```

**Frontend**

```bash
cd client
npm install
npm run dev                                          # demo mode
VITE_API_URL=http://localhost:4000 npm run dev       # against the real API
```

## Roadmap

1. **Portfolio MVP** (version 1)
2. **Version 2** (this version): Bangla interface, family profiles, report uploads, reviews, notifications, account recovery, SSLCommerz sandbox
3. **Pilot:** a few real doctors, live bKash / SSLCommerz, SMS reminders, published terms and privacy policy
4. **Hospital partnerships:** hospital onboarding, payouts, referrals for admission and tests
5. **Growth:** mobile app, AI symptom helper, lab tests and medicine delivery

Before handling real patient data, BHF needs a legal review under Bangladesh's Personal Data Protection Ordinance 2025.

## Author

Built by **Emon Mahmud** — [GitHub](https://github.com/emoncs-com) · [Portfolio](https://emoncs-com.github.io)

## License

MIT

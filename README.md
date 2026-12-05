# MamaCare Uganda

MamaCare Uganda is a mobile-first, production-ready maternal and childcare marketplace serving **Kampala, Wakiso, and Mukono**. It connects families with verified newborn care specialists, nannies, postpartum doulas, night/maternity nurses, mother's helpers, and vetted care agencies.

MamaCare is a neutral marketplace—not an employer or care agency. The database starts empty except for lookup tables (`districts`, `service_categories`, `badge_types`, and default `platform_settings`).

---

## Repository Structure

- `/` (`src/`, `index.html`, `vite.config.ts`, `package.json`): React + Vite + TypeScript + Tailwind CSS frontend (for Cloudflare Pages).
- `/api`: Cloudflare Worker REST API built with Hono + Zod (`src/`), `wrangler.toml`, and D1 SQL migrations (`migrations/`).
- `/server.ts`: Node.js bridge server running the exact same Hono API against `node:sqlite` + local R2-emulated storage + Vite SPA middleware on port 3000 for local development and single-container previews.

---

## Environment Variables

Copy `.env.example` to `.env` for local development (never commit secrets):

| Variable | Where Used | Purpose |
|---|---|---|
| `ADMIN_EMAIL` | API / Worker | The user who registers with this email automatically gets the `admin` role |
| `APP_URL` | API / Worker | Frontend origin URL (used for CORS, password reset links, payment redirects) |
| `VITE_API_URL` | Frontend (`Pages`) | Worker base URL (leave blank when same-origin, e.g. `https://api.mamacare.ug` in production) |
| `VITE_WHATSAPP_SUPPORT_NUMBER` | Frontend | Support WhatsApp number without `+` (e.g. `256700000000`) |
| `WHATSAPP_SUPPORT_NUMBER` | API / Worker | Support WhatsApp number returned by `/api/lookups` |
| `RESEND_API_KEY` | API / Worker | Resend API key for password reset and booking notification emails |
| `RESEND_FROM_EMAIL` | API / Worker | Verified sender email address |
| `AFRICASTALKING_API_KEY` | API / Worker | Optional Africa's Talking key for phone OTP (if omitted, OTP is skipped cleanly) |
| `AFRICASTALKING_USERNAME` | API / Worker | Africa's Talking username |
| `FLW_SECRET_KEY` | API / Worker | Flutterwave Uganda Mobile Money secret key (if omitted, manual payment mode is shown) |
| `FLW_WEBHOOK_HASH` | API / Worker | Flutterwave webhook verification hash (`verif-hash`) |
| `SESSION_SECRET` | API / Worker | Secret key for HMAC-signed short-lived document URLs |

---

## Local Setup

### Option A: Single-Command Full-Stack Dev (Port 3000)

```bash
cp .env.example .env
# Set ADMIN_EMAIL in .env to your admin email address
npm install
npm run dev
```

This initializes `data/mamacare.db`, applies `api/migrations/0001_init.sql` and `api/migrations/0002_seed_lookups.sql`, and starts both the Hono API and Vite app at `http://localhost:3000`.

### Option B: Cloudflare Worker (`wrangler`) + Vite Local Dev

```bash
# Terminal 1: API Worker + Local D1
cd api
npm install
npm run db:migrate:local
npm run dev

# Terminal 2: Frontend
VITE_API_URL=http://localhost:8787 npm run dev
```

---

## Step-by-Step Deployment (Cloudflare Pages + Worker + D1 + R2)

1. **Create D1 database & R2 buckets**
   ```bash
   cd api
   npx wrangler d1 create mamacare-uganda-db
   npx wrangler r2 bucket create mamacare-private-docs
   npx wrangler r2 bucket create mamacare-public-media
   ```
   Copy the returned `database_id` into `api/wrangler.toml`.

2. **Apply SQL migrations to D1**
   ```bash
   cd api
   npx wrangler d1 migrations apply mamacare-uganda-db --remote
   ```

3. **Configure Worker secrets and deploy**
   ```bash
   cd api
   npx wrangler secret put SESSION_SECRET
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put FLW_SECRET_KEY
   npx wrangler secret put FLW_WEBHOOK_HASH
   # Optional SMS OTP:
   npx wrangler secret put AFRICASTALKING_API_KEY
   npx wrangler secret put AFRICASTALKING_USERNAME

   npm run deploy
   ```
   Update `APP_URL` and `ADMIN_EMAIL` in `api/wrangler.toml` `[vars]` to match your production Pages URL and admin email.

4. **Deploy Frontend to Cloudflare Pages**
   ```bash
   VITE_API_URL=https://mamacare-uganda-api.<your-subdomain>.workers.dev npm run build
   npx wrangler pages deploy dist --project-name=mamacare-uganda
   ```
   Also set `VITE_API_URL` and `VITE_WHATSAPP_SUPPORT_NUMBER` in Cloudflare Pages project environment variables if using Git integration.

---

## Manual End-to-End Test Checklist

1. **Create Admin Account**: Set `ADMIN_EMAIL` in `.env`, open `/signup`, register with that exact email. Confirm you land on `/admin`. Sign out and confirm `"You have signed out"` appears and top bar shows `Sign In` and `Create Account`.
2. **Create Family Account**: Register with `"I need care"`, accept all three checkboxes, save your Family Care Profile (district, private address, child age, budget).
3. **Create Provider Account**: Sign out, register a new user with `"I provide care"`, verify the unverified banner `"You'll start receiving bookings once your profile is verified."` appears. Complete Profile & Rates, add a Service Package, upload Government ID + Live Selfie (+ CPR/License if applicable), and add 2 References.
4. **Verify Search Gate**: While signed out or signed in as Family, visit `/browse` and confirm the unverified provider does **not** appear yet.
5. **Admin Verifies Provider**: Sign in as Admin, open `/admin` → `Provider Verification`. View documents via signed URLs, approve documents and both references, and verify the provider becomes approved with badges (`ID Verified`, `References Checked`).
6. **Family Searches & Books**: Sign in as Family, search in `/browse` (confirm `"Why this match"` line and badges with tooltips appear). Open provider profile, confirm scope-of-practice notice is visible, and send a booking request. Confirm family address and phone remain masked.
7. **Provider Accepts**: Sign in as Provider, open `/bookings`, open the booking, click **Accept Booking**.
8. **Payment & Confirmation**:
   - Sign in as Family and open the booking payment section (shows `"Online payment not yet enabled — pay on confirmation"` when Flutterwave keys are unset, or MTN MoMo/Airtel Money prompt when configured).
   - Sign in as Admin → `Bookings & Payments`, enter a reference number, and click **Record Manual Payment** (or trigger Flutterwave webhook). Confirm booking moves to `confirmed` and contact details / address unlock.
9. **Completion & Review**: Provider clicks **Start Care Session** then **Mark Completed**. Family submits a 1–5 star review on the completed booking and verifies it appears on the provider's public profile.
10. **Safety Report & Emergency**: Open a booking or provider profile, submit a safety report, and test the **Emergency Alert (999 / 112)** button. Confirm it appears under Admin `Reports & Disputes`.
11. **Sign Out**: Click **Sign Out** from top nav or mobile drawer and confirm session ends and redirects to `/`.

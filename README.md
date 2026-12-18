# Expo Lead Scanner (MERN)

Mobile web app for exhibitions: take a photo of a visitor's visiting card or scan their QR code, and their details are filled in automatically and saved to MongoDB.

- **Visiting card or exhibition badge**: photo → name, designation, company, mobile, phone, email, website, address
  - **AI reader** (when `ANTHROPIC_API_KEY` is set on the server): Claude reads the photo. Handles badges, logos, angled or busy photos; skips the event's own details on a badge.
  - **Free reader** (no key): OCR in the phone's browser (Tesseract.js) with badge-aware parsing. Works best on a clear, close photo.
  - A QR code in the same photo is read too, and its details are added.
- **QR code**: vCard, MECARD, BIZCARD, badge QR (JSON, `Name: …` lines, or fields joined with `|` such as `PQR212984|NAME|COMPANY|MD`), `tel:` / `mailto:` / website links. Many exhibition badges only carry a registration ID in the QR; the app says so and the printed name/company are read from the photo instead.
- Every result opens in an editable form before saving. The form shows what the QR code said in plain words, and all text found on the card (under the photo, with a Copy button).
- The card photo is saved with the lead, compressed to 1280 px JPEG (usually 100-250 KB). Tap it to see it full screen.
- Hot / Warm / Cold interest, follow-up status, quick notes, exhibition name, who captured it
- Duplicate warning (same email or same phone number, in any format)
- Leads list with search and filters, Call / WhatsApp / Email / save to phone contacts
- Excel (CSV) export, team summary per staff member
- OCR files are served from your own server, so card reading works without internet

## Stack

| Part | Tech |
|---|---|
| Database | MongoDB (Mongoose) |
| API | Node + Express 5, JWT in an httpOnly cookie |
| Frontend | React 19 + Vite |
| Card reading | tesseract.js (runs in the browser) |
| QR | zxing-wasm (ZXing-C++), reads small dense badge QR codes; the decoder is bundled, no internet needed |

## Setup

Needs Node 20+ and MongoDB running.

```bash
npm run setup          # installs server and client packages
cp .env.example .env   # then set APP_PASSWORD and JWT_SECRET
npm run dev            # API on :5000, app on :5173
```

Open http://localhost:5173. Each staff member signs in with their own name plus the team password (`APP_PASSWORD`).

### On phones (same Wi-Fi)

Vite prints a `Network:` address, for example `http://192.168.1.20:5173`. Open it on the phone.

- **Card scanning works over plain HTTP**: it uses the phone's own camera app.
- **Live camera QR scanning needs HTTPS.** Run `npm run dev:https` and open `https://<laptop-ip>:5173`. Accept the certificate warning once. Over plain HTTP, the QR button takes a photo instead, which also works.
- If the phone cannot connect, allow Node.js through Windows Firewall (private networks).

## Production

```bash
npm run build   # builds the React app into client/dist
npm start       # Express serves the API and the app on PORT (default 5000)
```

Put it behind HTTPS (nginx or a host with SSL) so live QR scanning works on every phone. Card photos are stored inside MongoDB (`cardimages` collection), so backing up the database backs up everything.

## Deploy on Render

Render has no MongoDB, so use a free **MongoDB Atlas** cluster:

1. Atlas → create a free M0 cluster → **Database Access**: add a user → **Network Access**: allow `0.0.0.0/0` (Render's IPs change).
2. Copy the connection string and add the database name, e.g.
   `mongodb+srv://USER:PASSWORD@cluster0.xxxxx.mongodb.net/expo_leads?retryWrites=true&w=majority`

Then on Render, either:

- **Blueprint (easiest):** New → Blueprint → pick this repo. `render.yaml` sets everything up; enter `MONGO_URI` and `APP_PASSWORD` when asked. `JWT_SECRET` is generated for you.
- **Or manually:** New → Web Service → this repo, with
  - Build command: `npm run render-build`
  - Start command: `npm start`
  - Environment: `MONGO_URI`, `APP_PASSWORD`, `JWT_SECRET` (long random string), `NODE_VERSION=22`, and optionally `ANTHROPIC_API_KEY` for the AI card reader

Render gives the app an `https://….onrender.com` address, so the live QR camera works on phones. On the free plan the service sleeps after 15 minutes without visits and takes about a minute to wake up; open the link before visitors arrive, or use a paid plan during the exhibition.

## Project layout

```
server/
  index.js            Express app, serves client/dist in production
  config.js           reads .env
  models/Lead.js      lead schema, indexes, duplicate keys
  routes/auth.js      login / logout / me
  models/CardImage.js card photos (stored in MongoDB)
  routes/leads.js     CRUD, search, stats, events, CSV export, card photo
  routes/scan.js      AI card/badge reading (Claude), when ANTHROPIC_API_KEY is set
  middleware/auth.js  JWT check, blocks cross-site requests
client/
  scripts/copy-ocr-assets.js  copies OCR engine + English data into public/ocr
  src/lib/parseCard.js        card text → fields
  src/lib/parseQr.js          QR formats → fields
  src/lib/ocr.js              tesseract worker (free reader)
  src/lib/qr.js               QR code from a photo or a camera frame (ZXing-C++ WebAssembly)
  src/components/             Scan, LeadForm, Leads, Settings, QR scanner
```

## API

All routes need the login cookie (except login). Requests that change data must send `X-Requested-With: expo-app`.

| Method | Route | |
|---|---|---|
| POST | `/api/auth/login` | `{ staffName, password }` |
| GET | `/api/auth/me` | current user |
| POST | `/api/auth/logout` | |
| GET | `/api/leads?q=&interest=&status=&event=&limit=` | list |
| GET | `/api/leads/stats?event=` | totals, today, per staff |
| GET | `/api/leads/events` | exhibition names used |
| GET | `/api/leads/export.csv?…` | Excel export, same filters as the list |
| POST | `/api/leads` | create; `image` = JPEG data URL; returns 409 with `duplicate` unless `force: true` |
| PUT | `/api/leads/:id` | update |
| DELETE | `/api/leads/:id` | delete (and its photo) |
| GET | `/api/health` | health check (no login) |
| GET | `/api/scan/status` | `{ ai }`: is the AI card reader on |
| POST | `/api/scan/card` | `{ image }` JPEG data URL → `{ fields, rawText }` |
| GET | `/api/leads/:id/image` | card photo |

## Card reading accuracy

The free reader handles clear, printed cards well, but it misses text on glossy, dark, decorative or sideways cards and on badge photos with a busy background. Staff should check the form before saving (use **Rotate** for sideways cards).

For reliable results, turn on the AI reader: set `ANTHROPIC_API_KEY` (from console.anthropic.com → API Keys) on the server and restart. The model defaults to `claude-opus-5-5`; set `AI_MODEL` to use another one. Each scan is one API request with the photo (`server/routes/scan.js`), billed to that key. If the AI request fails, the app falls back to the free reader automatically. Settings → *Card reader* shows which reader is active.

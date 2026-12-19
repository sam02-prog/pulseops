# PulseOps Lite

API uptime monitor and incident dashboard built with the MERN stack (MongoDB, Express, React, Node.js).

PulseOps Lite monitors HTTP/API endpoints, records response latency over time, opens one incident per failure (no duplicate alerts), and lets engineers acknowledge and resolve incidents from a simple dashboard.

---

## 1. Project Overview

Small teams run many APIs and web services. Without simple monitoring, they learn about downtime only after users complain. Big monitoring tools cost money and take time to set up. PulseOps Lite gives a small team one simple place to see if an API is up, how slow it is, and what broke.

PulseOps Lite solves this with a small, security-first tool:

- Add HTTP endpoints to monitor.
- A background worker pings active endpoints and records latency.
- Each check is classified as `UP`, `SLOW`, or `DOWN`.
- A failed check opens an incident. Repeated failures increase `failureCount` on the same incident instead of creating duplicates.
- Engineers acknowledge incidents, add root-cause notes, and mark them resolved.

---

## 2. Features

### Must have (P0)

- **Monitor management**: create, view, edit, pause/resume, and delete monitors (name, URL, check interval, expected HTTP status).
- **Health check engine**: background worker pings active URLs, measures latency in ms, enforces a timeout, caps response size, and classifies each check as `UP`, `DOWN`, or `SLOW`. Includes a manual **Check now** button.
- **Smart incident suppression**: when a monitor fails, an incident is created. If an `OPEN` or `ACKNOWLEDGED` incident already exists for that monitor, no new incident is created. The existing incident's `failureCount` is increased instead.
- **Incident lifecycle**: filter incidents by `OPEN`, `ACKNOWLEDGED`, `RESOLVED`; acknowledge; add root-cause notes; resolve.
- **Observability**: dashboard KPIs (total monitors, up, down, slow, average latency), a latency trend chart (Recharts) for the selected monitor, and a recent health log table.
- **Delete cascade**: deleting a monitor also deletes its health logs and incidents.

### Nice to have (P1)

- **JWT authentication**: signup and login with bcryptjs password hashing. Each user sees only their own monitors and incidents.

---

## 3. Tech Stack

| Layer | Technology |
|---|---|
| Frontend | React 18, Vite, React Router, Axios, Recharts |
| Backend | Node.js, Express 4, Zod |
| Database | MongoDB with Mongoose |
| Auth | JSON Web Tokens (`jsonwebtoken`), `bcryptjs` |
| Security | Helmet, CORS allow-list, express-rate-limit, SSRF URL guard |

---

## 4. Architecture and Folder Structure

```
pulseops-lite/
├── backend/
│   ├── src/
│   │   ├── config/        # db.js (Mongoose connection), env.js (startup validation)
│   │   ├── models/        # Monitor.js, HealthLog.js, Incident.js, User.js
│   │   ├── controllers/   # monitorController.js, incidentController.js, authController.js
│   │   ├── routes/        # monitorRoutes.js, incidentRoutes.js, authRoutes.js
│   │   ├── services/      # healthChecker.js (pinging + deduplication logic)
│   │   ├── middleware/    # errorHandler.js, validate.js, rateLimiter.js, auth.js
│   │   ├── utils/         # urlGuard.js (SSRF protection)
│   │   ├── app.js         # Express app, routes, CORS, security middleware
│   │   └── server.js      # App bootstrap + graceful shutdown
│   ├── .env.example       # Safe template (no real credentials)
│   └── package.json
├── frontend/
│   ├── src/
│   │   ├── api/           # axios client with baseURL and error interceptor
│   │   ├── components/    # MonitorForm.jsx, LatencyChart.jsx, IncidentTable.jsx, StatusBadge.jsx
│   │   ├── context/       # AuthContext.jsx
│   │   ├── pages/         # Dashboard.jsx, Incidents.jsx, Login.jsx
│   │   └── App.jsx
│   ├── .env.example
│   └── package.json
├── .gitignore
└── README.md
```

Request flow: `route -> validate middleware -> controller -> service/model -> MongoDB`.

---

## 5. Database Schema

### Monitor

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId (ref User) | Owner, required |
| `name` | String | Required |
| `url` | String | Required, checked by SSRF guard |
| `method` | String | `GET` or `HEAD`, default `GET` |
| `intervalSec` | Number | Default 60, min 30, max 3600 |
| `expectedStatus` | Number | Default 200 |
| `isPaused` | Boolean | Default `false` |
| `currentStatus` | Enum | `UP`, `DOWN`, `SLOW`, `UNKNOWN` |
| `lastCheckedAt` | Date | Null until first check |
| `lastLatencyMs` | Number | Null until first check |

Indexes: `{ isPaused: 1, currentStatus: 1 }`, `{ userId: 1, createdAt: -1 }`.

### HealthLog

| Field | Type | Notes |
|---|---|---|
| `monitorId` | ObjectId (ref Monitor) | Required |
| `status` | Enum | `UP`, `DOWN`, `SLOW` |
| `statusCode` | Number | Null on network error |
| `latencyMs` | Number | Required |
| `errorMessage` | String | Null when OK |
| `checkedAt` | Date | Default now |

Indexes: `{ monitorId: 1, checkedAt: -1 }`, plus a TTL index on `checkedAt` that expires logs after 7 days.

### Incident

| Field | Type | Notes |
|---|---|---|
| `monitorId` | ObjectId (ref Monitor) | Required |
| `status` | Enum | `OPEN`, `ACKNOWLEDGED`, `RESOLVED` |
| `reason` | String | Required |
| `failureCount` | Number | Default 1, increased on each repeated failure |
| `notes` | String | Root-cause notes |
| `startedAt` | Date | Default now |
| `acknowledgedAt` | Date | Set on acknowledge |
| `resolvedAt` | Date | Set on resolve |

Indexes: `{ monitorId: 1, status: 1 }`, `{ status: 1, startedAt: -1 }`, plus a unique partial index on `{ monitorId: 1 }` for active statuses (`OPEN`, `ACKNOWLEDGED`). The unique index makes duplicate active incidents impossible, even under a race.

### User

| Field | Type | Notes |
|---|---|---|
| `name` | String | Optional |
| `email` | String | Required, unique, lowercase |
| `passwordHash` | String | bcrypt hash, hidden from queries by default |

---

## 6. REST API

All routes except `GET /api/health` and `/api/auth/*` need `Authorization: Bearer <token>`.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Server and MongoDB health check. Returns 200 with uptime when the database is connected, 503 otherwise. |
| POST | `/api/auth/signup` | Create an account. Returns a token. |
| POST | `/api/auth/login` | Login. Returns a token. |
| GET | `/api/auth/me` | Current user. |
| GET | `/api/monitors` | List the user's monitors plus summary counts (`total`, `up`, `down`, `slow`, `unknown`, `paused`, `activeIncidents`, `avgLatencyMs`). |
| POST | `/api/monitors` | Create a monitor after URL validation and SSRF check. Returns 201. Starts a first check in the background. |
| PATCH | `/api/monitors/:id` | Update config or toggle `isPaused`. |
| DELETE | `/api/monitors/:id` | Delete the monitor and cascade-delete its health logs and incidents. |
| POST | `/api/monitors/:id/check` | Run an immediate safe health check and return the new log entry. |
| GET | `/api/monitors/:id/logs` | Return the last 50 health logs for the latency chart (oldest to newest). |
| GET | `/api/incidents` | List incidents. Optional `?status=OPEN` filter. |
| PATCH | `/api/incidents/:id` | Acknowledge, add root-cause notes, or resolve an incident. |

Example: create a monitor

```bash
curl -X POST http://127.0.0.1:5000/api/monitors \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <TOKEN>" \
  -d '{"name":"httpbin","url":"https://httpbin.org/status/200","intervalSec":60,"expectedStatus":200}'
```

---

## 7. Security

- **SSRF protection (`utils/urlGuard.js`)**
  - Allows only `http:` and `https:` URLs.
  - Blocks `localhost`, `*.localhost`, `*.local`, `*.internal`, and `*.home.arpa`.
  - Blocks private and reserved IP ranges: `10/8`, `172.16/12`, `192.168/16`, `127/8`, `169.254/16`, `100.64/10`, multicast, and documentation ranges.
  - Blocks IPv6 loopback, link-local, unique-local, multicast, NAT64, and IPv4-mapped IPv6 addresses.
  - Resolves hostnames with DNS and blocks any domain that resolves to a restricted IP.
  - Redirects are not followed (`redirect: 'manual'`), so a redirect cannot reach an internal address.
  - URLs with embedded credentials are rejected.
- **Timeouts and response caps**: every outbound check has a 5s timeout (`REQUEST_TIMEOUT_MS`) and reads at most 64 KB of the response body (`MAX_RESPONSE_BYTES`), then cancels the stream.
- **Input validation**: Zod schemas on every POST and PATCH route. MongoDB ObjectIds are checked before querying, so bad IDs return 400, not 500.
- **Headers, CORS, and rate limits**: `helmet()`, CORS restricted to `CLIENT_ORIGIN` from `.env`, 100 requests per 15 minutes per IP on the API, 10 manual checks per minute, and 20 auth attempts per 15 minutes.
- **Secrets and safe errors**: `.env` is ignored by git. Startup validates environment variables in `config/env.js`. Error responses never include stack traces in production.
- **Passwords and tokens**: bcryptjs hashing (10 rounds), signed JWTs with an expiry, and per-user ownership checks on every monitor, log, and incident query.
- **Graceful shutdown**: `server.js` stops the scheduler, closes the HTTP server, and disconnects MongoDB on `SIGINT`/`SIGTERM`.

---

## 8. Setup and Run

Requirements: Node.js 18+, npm, and MongoDB (local or MongoDB Atlas).

### 1. Clone the repo

```bash
git clone https://github.com/sam02-prog/pulseops.git
cd pulseops
```

### 2. Backend

```bash
cd backend
npm install
cp .env.example .env   # then edit values (MONGODB_URI, JWT_SECRET)
npm start              # http://127.0.0.1:5000
```

Run the backend in its own terminal. Open `http://127.0.0.1:5000/api/health` and check that it shows `"db":"connected"`.

### 3. Frontend

```bash
cd frontend
npm install
cp .env.example .env   # VITE_API_BASE_URL=/api
npm run dev            # http://127.0.0.1:5173
```

Run the frontend in a second terminal. Open `http://127.0.0.1:5173` in your browser.

The Vite dev server proxies `/api` to `http://127.0.0.1:5000`.

> `.env` is not in the repo. Each person uses their own database and `JWT_SECRET`.

### Quick test flow

1. Sign up at `/login`.
2. Add monitor `https://httpbin.org/status/200`. Click **Check now**. Status becomes `UP` and the chart shows a point.
3. Add monitor `https://httpbin.org/status/500` and click **Check now**. Status becomes `DOWN` and one incident opens.
4. Click **Check now** again. The incident count stays one; `failureCount` becomes 2.
5. Try `http://localhost:3000` or `http://169.254.169.254/latest/meta-data`. The API rejects it with 400.
6. Open **Incidents**, acknowledge the incident, add notes, and resolve it.

---

## 9. Code0 Documentation

### Activity 1 - Schema and index design

- **Task**: Generate the Mongoose schemas and compound indexes for `HealthLog`, `Incident`, and `Monitor`.
- **How Code0 helped**: Drafted the field definitions, enum values, and index declarations from the PRD.
- **What I independently verified**: Checked that the index names and field types match the PRD tables, and that the unique partial index allows only one active incident per monitor while still allowing many resolved incidents.
- **Final outcome**: `HealthLog` has `{ monitorId: 1, checkedAt: -1 }` plus a 7-day TTL index; `Incident` has `{ monitorId: 1, status: 1 }` and the active-incident unique index.

### Activity 2 - Security: SSRF guard

- **Task**: Write `utils/urlGuard.js` to block private IP ranges and non-HTTP protocols.
- **How Code0 helped**: Proposed IPv4/IPv6 range checks, DNS resolution checks, and the blocked hostname list.
- **What I independently verified**: Tested `http://localhost:3000`, `http://127.0.0.1`, `http://169.254.169.254`, `http://[::1]`, `http://[::ffff:127.0.0.1]`, `file:///etc/passwd`, and a public URL. Also checked that redirects are disabled with `redirect: 'manual'`.
- **Final outcome**: Unsafe URLs return 400 with a clear message; public HTTP/HTTPS URLs pass.

### Activity 3 - Incident deduplication

- **Task**: In `services/healthChecker.js`, make repeated failures increase `failureCount` instead of opening duplicate incidents.
- **How Code0 helped**: Drafted the lookup for an active incident and the `$inc` update.
- **What I independently verified**: Checked the race path: if two checks create an incident at the same time, the unique partial index rejects the second insert and the code increments the existing incident instead. Active incidents auto-resolve when the monitor recovers.
- **Final outcome**: A failing monitor always has at most one `OPEN`/`ACKNOWLEDGED` incident, and its `failureCount` grows with each failed check.

### Activity 4 - Frontend chart timestamps

- **Task**: Format backend timestamps cleanly for the Recharts latency trend chart.
- **How Code0 helped**: Suggested the data mapping and tooltip label formatter for `LatencyChart.jsx`.
- **What I independently verified**: Checked that ISO timestamps from MongoDB render as short `HH:MM:SS` labels on the X axis and full local dates in the tooltip.
- **Final outcome**: `LatencyChart.jsx` renders the last 50 checks with readable time labels and millisecond values.

### Activity 5 - Fixing broken imports and structure

- **Task**: Fix the starter code's mismatched file names (`Healthlog.js` vs `HealthLog.js`), wrong field names, and missing controllers.
- **How Code0 helped**: Mapped the PRD folder structure to the existing files and pointed out the case-sensitive import error.
- **What I independently verified**: Started the server and imported every module to confirm no missing file errors remain.
- **Final outcome**: The code matches the PRD structure and starts without import errors.

---

## Screenshots

### Dashboard
![Dashboard](docs/screenshots/dashboard.png)

### Latency chart
![Latency chart](docs/screenshots/latency_chart.png)

### Incidents
![Incidents](docs/screenshots/incidents.png)

### SSRF rejection
![SSRF rejection](docs/screenshots/Rejection.png)
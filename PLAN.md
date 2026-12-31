# BriefReady — Plan & API Contract (Team Codetrix)

> Status: **Stage 1 complete — waiting for official build-window confirmation before starting Stage 2.**
> Stack: React + Vite + TypeScript, Node.js + Express (single Render free web service), **Microsoft Foundry prompt agent** (`briefready-analyst` on resource `<your-foundry-resource>`, project `<your-foundry-project>`, resource group `<your-resource-group>`, UAE North — Azure for Students), Azure SQL Database free offer (auth/sessions only). No AWS or Amplify.

## Safety & Isolation Boundary
- All Azure work targets the existing BriefReady Foundry resource **`<your-foundry-resource>`**, project **`<your-foundry-project>`**, in resource group **`<your-resource-group>`** (UAE North). Do **not** create duplicate resources.
- Never paste keys, passwords, client secrets, or connection strings into chat or commit them to Git.

## Team Ownership
- **Shubhangi:** AI agent (`server/ai.ts`, `BriefReady agent instructions.txt`), backend (with Aryan), `frameworks/technology.json`
- **Aryan Yadav:** Backend API & analysis logic (`server/`), `frameworks/writing-content.json`, `frameworks/media-production.json`
- **Muskan Sharma:** Frontend screens (`src/`), `frameworks/creative-design.json`, `frameworks/marketing.json`

## Environment Variables (`.env.example` — empty values only)
- `FOUNDRY_PROJECT_ENDPOINT` — Microsoft Foundry project endpoint for `<your-foundry-resource>` / `<your-foundry-project>` (resource group `<your-resource-group>`, UAE North)
- `FOUNDRY_AGENT_NAME` — `briefready-analyst`
- `DATABASE_URL` — Azure SQL Database free-offer connection string
- `SESSION_SECRET` — Secret for session signing/security
- Render only (service principal with least-privilege role, scoped to the BriefReady Foundry project — ask before creating!):
  - `AZURE_TENANT_ID`
  - `AZURE_CLIENT_ID`
  - `AZURE_CLIENT_SECRET`
- Local development uses `az login` via `DefaultAzureCredential` (no API keys).

## AI Agent Integration (`server/ai.ts`)
- Package APIs: `@azure/ai-projects` (`AIProjectClient`) + `@azure/identity` (`DefaultAzureCredential`).
- Invokes the Foundry prompt agent `briefready-analyst` through `openAIClient.responses.create(...)` with:
  - `agent_reference: { name: FOUNDRY_AGENT_NAME, type: "agent_reference" }`
  - `store: false` (no conversation history, no server-side response storage)
  - No API keys accepted by the agent
- Exact parameter shapes (e.g., `max_output_tokens`, sync vs async `getOpenAIClient()`) will be verified against the installed `@azure/ai-projects` TypeScript types in Stage 4.
- `BriefReady agent instructions.txt` will be stored in the repo, with a test verifying framework JSON category and field ids match it.

## Folder Structure (`briefready/`)
```text
briefready/
├── BUILD_LOG.md                   # Running log (prompts, AI assistance, bugs, lessons)
├── PLAN.md                        # This plan and API contract
├── README.md                      # Setup, limits & deploy guide (Stage 10)
├── .env.example                   # Empty env var template (NO real secrets)
├── .gitignore                     # Ignores node_modules, dist, .env, .env.*, !.env.example
├── .node-version                  # Pins 26.15.1 for Render
├── package.json                   # Scripts: dev, build, start, test
├── tsconfig.json
├── vite.config.ts                 # Proxies /api to Express during local dev
├── index.html
│
├── frameworks/                    # Editable JSON (no code changes needed)
│   ├── technology.json            # Shubhangi (Stage 2)
│   ├── writing-content.json       # Aryan (Stage 8)
│   ├── media-production.json      # Aryan (Stage 8)
│   ├── creative-design.json       # Muskan (Stage 8)
│   └── marketing.json             # Muskan (Stage 8)
│
├── server/                        # Backend (Node.js + Express)
│   ├── index.ts                   # Express app, security headers, serves dist/
│   ├── routes/
│   │   ├── auth.ts                # signup, login, logout, me, csrf
│   │   ├── upload.ts              # In-memory PDF/DOCX/PPTX/ZIP extraction
│   │   └── analyze.ts             # /api/analyze & /api/reply (re-masks all input)
│   ├── engine.ts                  # Quote check, frameworks, priorities, field keys
│   ├── privacy.ts                 # PII detection & deterministic masking (phone/email)
│   ├── ai.ts                      # ALL Azure model calls + JSON validation + 1 retry
│   ├── db.ts                      # Azure SQL pool (short idle timeout for auto-pause)
│   ├── auth.ts                    # Password hashing, sessions, CSRF, rate limit
│   └── types.ts                   # Shared API/domain types
│
├── src/                           # Frontend (React + Vite + TypeScript)
│   ├── main.tsx
│   ├── App.tsx
│   ├── api.ts                     # Typed fetch wrapper (attaches X-CSRF-Token)
│   ├── components/
│   │   ├── AuthForm.tsx
│   │   ├── SourcePanel.tsx
│   │   ├── CategoryChips.tsx
│   │   ├── BriefView.tsx
│   │   ├── ChecklistAndQuestions.tsx
│   │   └── ReplyPanel.tsx
│   └── styles.css
│
└── test/                          # All tests use fake AI (no cloud keys)
    ├── engine.test.ts
    ├── privacy.test.ts
    ├── ai.test.ts
    ├── upload.test.ts
    ├── auth.test.ts
    └── frameworks.test.ts
```

## `.gitignore` Secret Rules (Planned for Stage 2)
```gitignore
node_modules/
dist/
.env
.env.*
!.env.example
```
*(No real secrets, keys, passwords, or connection strings are ever committed.)*

## Field Identity Rule
Every field across all requests, responses, edits, and updates is identified by **`category` + `field` id** — never by `field` id alone, because field names like `deadline` exist in multiple categories.
- Structured objects include both `"category"` and `"field"` (plus optional `"fieldKey": "<category>:<field>"`).
- List fields (`userEditedFieldIds`, `updatedFields`) use the canonical composite string `"<category>:<field>"` (e.g., `"technology:deadline"`, `"creative-design:deadline"`).
- Backend rejects any unknown `(category, field)` pair not present in the loaded `frameworks/*.json` files.

## CSRF Protection
Uses a **server-side session synchronizer token** (plus `SameSite=Lax` cookie and `Origin` check):
1. **Issuance:**
   - When a session is created on `POST /api/auth/signup` or `POST /api/auth/login`, the server generates a new session ID **and** a new random CSRF token (`crypto.randomBytes(32).toString("base64url")`), stores both in the `sessions` table, sets the `HttpOnly; SameSite=Lax` (`Secure` in production) session cookie, and returns `{ user, csrfToken }` in the JSON response.
   - `GET /api/auth/me` also returns `{ user, csrfToken }` so the frontend can restore the token after a page refresh.
   - The frontend keeps `csrfToken` in memory only (not `localStorage`).
2. **Submission:**
   - Every authenticated state-changing request (`POST /api/auth/logout`, `POST /api/upload`, `POST /api/analyze`, `POST /api/reply`) must send the header:
     ```http
     X-CSRF-Token: <csrfToken>
     ```
3. **Verification:**
   - Server compares `X-CSRF-Token` against the active session's stored `csrf_token` using `crypto.timingSafeEqual`.
   - Missing or mismatched token returns `403`:
     ```json
     { "error": "Invalid or missing CSRF token.", "code": "CSRF_INVALID" }
     ```
   - `POST /api/auth/signup` and `POST /api/auth/login` (no session yet) require `Content-Type: application/json`, an allowed `Origin`/`Referer` check in production, and rate limiting.
   - `POST /api/auth/logout` destroys the session and its CSRF token and clears the cookie.

## Server-Side Re-Masking Guarantee
- Both `POST /api/analyze` and `POST /api/reply` **always mask all incoming text again on the server** — every `sources[].text` entry **and** `replyText` — using the backend's deterministic `maskPersonalData()` function before calling the AI model.
- The server never trusts any client-side masked flag or pre-masked text.
- **Quote verification runs strictly against that server-masked text.**
- Request text, reply text, and file text are never logged or stored.

## API Contract (`/api`)
Standard error shape:
```json
{ "error": "Human-readable message", "code": "ERROR_CODE" }
```

| Endpoint | Auth | CSRF | Request body | Response (`200` / `201`) |
| --- | --- | --- | --- | --- |
| `GET /api/health` | Public | No | — | `{ "ok": true }` (also wakes Render) |
| `POST /api/auth/signup` | Public | Origin + JSON | `{ "email": "...", "password": "..." }` | `{ "user": { "id": 1, "email": "..." }, "csrfToken": "..." }` + cookie |
| `POST /api/auth/login` | Public | Origin + JSON | `{ "email": "...", "password": "..." }` | `{ "user": { "id": 1, "email": "..." }, "csrfToken": "..." }` + cookie |
| `POST /api/auth/logout` | Cookie | `X-CSRF-Token` | — | `{ "ok": true }` |
| `GET /api/auth/me` | Cookie | No | — | `{ "user": { "id": 1, "email": "..." }, "csrfToken": "..." }` or `401` |
| `GET /api/frameworks` | Cookie | No | — | `{ "frameworks": [{ "category": "technology", "label": "Technology", "fields": [...] }] }` |
| `POST /api/upload` | Cookie | `X-CSRF-Token` | `multipart/form-data` (`files`) | `{ "sources": [{ "id": "src-1", "name": "brief.pdf", "text": "..." }], "warnings": [...] }` |
| `POST /api/analyze` | Cookie | `X-CSRF-Token` | `{ "sources": [{ "id": "s1", "name": "Pasted text", "text": "..." }], "categories"?: ["technology"] }` | Analysis response (below) |
| `POST /api/reply` | Cookie | `X-CSRF-Token` | `{ "sources": [...], "replyText": "...", "categories": ["technology"], "currentBrief": [...], "userEditedFieldIds": ["technology:deadline"] }` | Analysis response (below) + `updatedFields: ["technology:features"]` |

**Analysis response shape (`/api/analyze` and `/api/reply`):**
```json
{
  "maskedSources": [{ "id": "s1", "name": "Pasted text", "text": "...", "maskedCount": 1 }],
  "warnings": ["1 email address was masked before analysis."],
  "categories": ["technology"],
  "brief": [
    {
      "fieldKey": "technology:deadline",
      "category": "technology",
      "field": "deadline",
      "stage": "Requirement analysis",
      "label": "Deadline",
      "priority": 2,
      "status": "confirmed",
      "displayValue": "within 3 weeks",
      "quotes": [{ "text": "within 3 weeks", "sourceId": "s1", "sourceName": "Pasted text" }]
    }
  ],
  "checklist": [
    {
      "fieldKey": "technology:deadline",
      "category": "technology",
      "field": "deadline",
      "label": "Deadline",
      "status": "confirmed",
      "text": "within 3 weeks"
    }
  ],
  "questions": [
    {
      "fieldKey": "technology:budget",
      "category": "technology",
      "field": "budget",
      "priority": 2,
      "text": "What is your budget?"
    }
  ],
  "rejectedQuotes": [
    {
      "fieldKey": "technology:budget",
      "category": "technology",
      "field": "budget",
      "quote": "budget of 20000",
      "reason": "not_found_in_source"
    }
  ],
  "updatedFields": [],
  "meta": { "provider": "azure", "estimatedTokens": 620 }
}
```
*(In Stage 3, `POST /api/analyze` uses a fake AI response so frontend work can proceed without Azure keys.)*

## Stages
1. Check tools, review existing folder, propose folder structure & API format, Azure quota check guide (**Done — awaiting build-window confirmation**)
2. Engine, Technology framework (`orders?` bug fix included), `.gitignore`, and tests
3. Interface using fake AI response
4. Azure model integration (`server/ai.ts`, `.env.example`)
5. File upload (PDF, DOCX, PPTX, ZIP in memory)
6. Database & login (Azure SQL free offer, bcrypt/Argon2, sessions, CSRF, rate limit)
7. Deploy to Render (ask first!)
8. Other four category frameworks
9. Client reply update
10. Testing, security check, and README

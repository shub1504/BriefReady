# BriefReady — Plan & API Contract (Team Codetrix)

> Status: **Active — Quick mode & Saved mode hardened for deployment.**
> Stack: React + Vite + TypeScript, Node.js + Express (single Render free web service), **Microsoft Foundry prompt agent** (`briefready-analyst` on resource `<your-foundry-resource>`, project `<your-foundry-project>`, resource group `<your-resource-group>`, UAE North — Azure for Students), **Supabase** (Auth + Postgres with Row Level Security for Saved mode). No AWS or Amplify.

## Two User Modes
- **Quick mode (no sign-in):** `POST /api/analyze` and `POST /api/upload` stay open without login. Nothing is stored on the server, and refreshing clears the brief. Protected by per-IP rate limits (`app.set("trust proxy", 1)` for Render) and a global daily AI cap.
- **Saved mode (Google or email sign-in via Supabase):** Projects, shareable client forms, form submissions, and notifications are stored in Supabase Postgres. Signed-in user queries use `SUPABASE_ANON_KEY` + the user's Bearer JWT so **Supabase Row Level Security (`auth.uid() = user_id`)** enforces isolation at the database layer. `SUPABASE_SERVICE_ROLE_KEY` stays server-only and is used strictly for unauthenticated public form routes (`/api/public/forms/:token`).
- **Developer-only fallback:** `POST /api/auth/local` and `LocalJsonStore` (`data/briefready-store.json`) work **only** outside production when Supabase env vars are missing. When `NODE_ENV=production`, the server refuses to start without `SUPABASE_URL` and `SUPABASE_ANON_KEY`, and `/api/auth/local` is always disabled.

## Rate Limits (Quick Mode & Public Routes)
Configured in `backend/rateLimit.ts` (bounded in-memory windows, single Render free-tier instance — resets on restart/sleep; client IP read via `app.set("trust proxy", 1)`):
- `POST /api/analyze`: anonymous **6/min & 25/day** per IP; server-verified signed-in user **15/min & 80/day** per user; global **300 AI calls/UTC day** (`AI_DAILY_CAP`).
- `POST /api/upload`: anonymous **10/min** per IP; signed-in **20/min** per user (plus 2 concurrent worker threads).
- `POST /api/public/forms/:token/submit`: **10/min** per IP.

## Safety & Isolation Boundary
- All Azure work targets the existing BriefReady Foundry resource **`<your-foundry-resource>`**, project **`<your-foundry-project>`**, in resource group **`<your-resource-group>`** (UAE North). Do **not** create duplicate resources.
- Never paste keys, passwords, client secrets, or connection strings into chat or commit them to Git.

## Team Ownership
- **Shubhangi:** AI agent (`agent/ai.ts`, `agent/instructions.txt`), backend (with Aryan), `frameworks/technology.json`
- **Aryan Yadav:** Backend API & analysis logic (`backend/`), `frameworks/writing-content.json`, `frameworks/media-production.json`
- **Muskan Sharma:** Frontend screens (`frontend/src/`), `frameworks/creative-design.json`, `frameworks/marketing.json`

## Environment Variables (`.env.example` — empty values only)
- `FOUNDRY_PROJECT_ENDPOINT` — Microsoft Foundry project endpoint for `<your-foundry-resource>` / `<your-foundry-project>` (resource group `<your-resource-group>`, UAE North)
- `FOUNDRY_AGENT_NAME` — `briefready-analyst`
- `SUPABASE_URL` — Supabase project URL (required in production)
- `SUPABASE_ANON_KEY` — Supabase public anon key (required in production; enforces RLS)
- `SUPABASE_SERVICE_ROLE_KEY` — **Server-only** key used strictly for public client form routes (never sent to frontend)
- `SESSION_SECRET` — Secret for local dev demo token signing only (never used in production)
- Optional rate-limit overrides: `ANALYZE_ANON_PER_MIN`, `ANALYZE_ANON_PER_DAY`, `ANALYZE_AUTH_PER_MIN`, `ANALYZE_AUTH_PER_DAY`, `AI_DAILY_CAP`, `UPLOAD_ANON_PER_MIN`, `UPLOAD_AUTH_PER_MIN`, `FORM_SUBMIT_PER_MIN`
- Render only (service principal with least-privilege role, scoped to the BriefReady Foundry project — ask before creating!):
  - `AZURE_TENANT_ID`
  - `AZURE_CLIENT_ID`
  - `AZURE_CLIENT_SECRET`
- Local development uses `az login` via `DefaultAzureCredential` (no API keys).

## AI Agent Integration (`agent/ai.ts`)
- Package APIs: `@azure/ai-projects` (`AIProjectClient`) + `@azure/identity` (`DefaultAzureCredential`).
- Invokes the Foundry prompt agent `briefready-analyst` through `openAIClient.responses.create(...)` with:
  - `agent_reference: { name: FOUNDRY_AGENT_NAME, type: "agent_reference" }`
  - `store: false` (Foundry request setting, independent of saving a BriefReady project)
  - No API keys accepted by the agent
- Exact parameter shapes (e.g., `max_output_tokens`, sync vs async `getOpenAIClient()`) will be verified against the installed `@azure/ai-projects` TypeScript types in Stage 4.
- `agent/instructions.txt` will be stored in the repo, with a test verifying framework JSON category and field ids match it.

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
├── agent/                         # Server-side AI and document processing
│   ├── ai.ts                      # Foundry and sample agents, validation and retry
│   ├── instructions.txt           # Category-independent agent instructions
│   └── uploads/                   # In-memory file extraction (Stage 5)
│
├── frameworks/                    # Editable JSON (no code changes needed)
│   ├── technology.json            # Shubhangi (Stage 2)
│   ├── writing-content.json       # Aryan (Stage 8)
│   ├── media-production.json      # Aryan (Stage 8)
│   ├── creative-design.json       # Muskan (Stage 8)
│   └── marketing.json             # Muskan (Stage 8)
│
├── backend/                       # Backend (Node.js + Express)
│   ├── index.ts                   # Express app, security headers, serves dist/
│   ├── tsconfig.json              # Compiles backend and agent together
│   ├── env.ts                     # Loads root .env
│   ├── frameworks.ts              # Loads JSON definitions from frameworks/
│   ├── routes/
│   │   ├── auth.ts                # signup, login, logout, me, csrf
│   │   ├── upload.ts              # HTTP route for agent file processing
│   │   └── analyze.ts             # /api/analyze & /api/reply (re-masks all input)
│   ├── engine.ts                  # Quote check, frameworks, priorities, field keys
│   ├── privacy.ts                 # PII detection & deterministic masking (phone/email)
│   ├── db.ts                      # Azure SQL pool (short idle timeout for auto-pause)
│   ├── auth.ts                    # Password hashing, sessions, CSRF, rate limit
│   └── types.ts                   # Shared API/domain types
│
├── frontend/                      # React + Vite + TypeScript
│   ├── vite.config.ts             # Proxies /api to Express during local dev
│   ├── index.html
│   ├── public/
│   └── src/
│       ├── main.tsx
│       ├── App.tsx
│       ├── api.ts                 # Typed fetch wrapper (attaches X-CSRF-Token)
│       ├── types.ts
│       ├── components/
│       │   ├── AuthForm.tsx       # Planned
│       │   ├── SourcePanel.tsx
│       │   ├── LineArt.tsx
│       │   ├── BriefView.tsx
│       │   ├── ChecklistAndQuestions.tsx
│       │   └── ReplyPanel.tsx     # Planned
│       └── styles.css
│
└── test/                          # All tests use fake AI (no cloud keys)
    ├── engine.test.ts
    ├── privacy.test.ts
    ├── ai.test.ts
    ├── api.test.ts
    ├── instructions.test.ts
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
- Keep request bodies, document text, answers and private links out of logs. Temporary analysis does not save a brief. Only the explicit project and form actions below may persist project content.

## Proposed API contract (`/api`)

See README.md for currently implemented routes. Temporary analysis remains available without an account, including after accounts launch.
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
| `GET /api/frameworks` | Public | No | — | `{ "frameworks": [{ "category": "technology", "label": "Technology", "fields": [...] }] }` |
| `POST /api/upload` | Public | If authenticated | `multipart/form-data` (`files`) | `{ "documents": [{ "id": "...", "name": "brief.pdf", "parts": [{ "label": "Page 1", "text": "..." }] }] }` |
| `POST /api/analyze` | Public | If authenticated | `{ "sources": [{ "id": "s1", "name": "Pasted text", "text": "..." }], "categories"?: ["technology"] }` | Analysis response (below) |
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

## Next features | Proposed workflow

Files, the review workspace and PDF/DOCX export are implemented. See README.md for current limits. Client forms and response storage remain proposals.

**One project per analysis.** A user combines a message and files, reviews the draft, exports a client copy, and shares a questionnaire. The client submits answers through a link. The project owner reviews those answers before changing the brief.

### 1. Files and folders

- Add **Add files**, **Add folder**, and drag-and-drop to the request editor. Accept a folder tree or ZIP, individual files, pasted text, or a combination. Let the user analyze files without typing a message.
- Preserve relative paths in the source list so two files called `brief.pdf` remain distinguishable. Give each source a unique ID. Show a preview, status and remove action per file. Make failed, skipped and partially readable files visible before analysis. Ask before processing a partial set.
- First extraction milestone: text PDFs, DOCX, PPTX and TXT. Include the older binary DOC and PPT formats in a separate conversion milestone. Until supported, prompt users to save a modern copy. Flag scanned pages for OCR and locked files for an unlocked copy. Do not treat unreadable pages as empty requirements.
- Use `backend/routes/upload.ts` for multipart intake and `agent/uploads/` for extraction. Check actual file type and enforce size, count, expanded archive size, extraction time and path limits. Reject nested archives and never run document macros. Keep files and extracted text temporary. Treat document contents as client data, never as agent instructions.
- Feed extracted text into the existing `sources[]` analysis path. Keep filenames for display, use source IDs in model input, and preserve page, slide or paragraph references when available. Apply server masking and verify each quote against its source.
- Text-only analysis accepts **20 sources and 10,000 characters combined**. Document mode accepts 300 passages and 100,000 characters. Start with a visible limit and let users select files or pages. For longer folders, split by document sections, analyze bounded batches and merge by category and field. Deduplicate repeated facts, retain evidence and flag contradictory values for review. Never silently truncate or label a partial analysis complete.

**Acceptance check:** A pasted message, a PDF and a nested slide deck produce one brief. Selecting evidence opens the right location. Conflicting deadlines become a question. A corrupt file is named in the warning.

### 2. Review after Analyze

Show progress for reading files, analyzing the request and checking evidence. On success, focus the results and collapse the input into an editable **Sources** panel. Keep a clear way back to the request.

| Area | What the user sees |
| --- | --- |
| Overview | Editable project title, short summary, source coverage, and how many decisions block work |
| Draft brief | Plain-language sections with inline edits, filters for confirmed, unclear and missing details, and **Export brief** |
| Deliverables | A checklist linked to the edited draft, with completion progress |
| Questions | Editable questions grouped by what blocks work, what affects cost or timing, and what can wait. Include **Create client form** |
| Evidence | A side panel on desktop or a full-screen view on mobile showing the selected passage and its source |

Use the five frameworks to decide which sections appear. Keep manual edits distinct from confirmed facts. Flag outdated results if the input changes. Use the same current draft for the screen, checklist and export. Do not show a made-up confidence percentage.

**Acceptance check:** A user can find a blocker, inspect its evidence, edit a deliverable and see the change in the checklist without losing work when switching views.

### 3. Export a readable draft

Place **Export brief** beside **Copy brief**. Show a preview, then offer PDF for sharing and DOCX for editing. Build both from the same structured draft, including the latest edits. Start with PDF. Include a title, date, draft label and clear section headings. Show open decisions once. Omit field keys, raw quotes, internal notes, technical priority codes and file paths. Preserve a sample label for simulated output.

Example client copy for a hypothetical booking project

> **Appointment booking website | Draft for review**
>
> **Project goal**
>
> Customers should be able to book an appointment and pay online.
>
> **What we’ll deliver**
>
> A booking page and an online payment option.
>
> **Timing and budget**
>
> You requested delivery within three weeks. We still need to agree on the start date and budget.
>
> **What we need from you**
>
> Which payment provider should we use? When should the three weeks begin?

**Acceptance check:** The exported document matches the preview, handles long text and page breaks, and remains understandable without opening BriefReady. Missing details are never invented.

### 4. Temporary briefs and saved projects (proposed)

**Temporary is the default for every new brief, even when signed in.** Upload, analyze, edit, copy and export work without an account or database. Signing in, viewing the consent screen or canceling it must never save a brief.

| Action | Temporary brief | Saved project |
| --- | --- | --- |
| Analyze files, review evidence and edit | Yes, for the current session | Yes, while sources are available |
| Copy questions or export PDF and Word | Yes | Yes |
| Resume after closing the app | No | Yes, from My projects |
| Publish a client form and view responses | No | Yes, per project |

#### Start project

1. Offer **Start project** beside **Export brief** after analysis. If the user chooses it, sign them in without discarding their in-memory work. If they cancel, return to the current draft.
2. Ask for a project name. Show exactly which data will be kept and let the owner review or remove sensitive details. Brief fields can contain client wording, even when original documents are excluded.
3. Explain retention and deletion. Require an unchecked, project-specific acknowledgment followed by **Save project**. Provide **Keep temporary** as an equally visible exit. Signing in alone is never permission to save.
4. Create the project only on explicit confirmation. Record the owner, time and notice version. Save an allowlist of title, categories, structured brief values and statuses, manual edits, checklist state and questions. Never serialize the full analysis response. Exclude original uploads, filenames, full source text, evidence quotes and rejected quotes. After reopening, say that sources must be provided again to inspect evidence or rerun analysis.
5. Only switch to **Saved project** after the server confirms success. On failure retain the temporary workspace and export options. Show save status for later project edits. A new unrelated brief always starts temporary.
6. In **My projects**, let owners reopen, export and delete individual projects. Before deletion, explain the consequences and offer export. Revoke links immediately and remove the project, forms and responses under the stated deletion policy. Decide retention, inactivity and backup expiry periods before launch. Do not promise immediate backup removal.

#### Client forms inside a saved project

Saving a project never publishes it. A form belongs to exactly one project. Keep the owner dashboard and public questionnaire separate.



1. **Owner:** Select questions, edit wording, reorder, choose required fields, and preview the client view. Start with short text, long text, date, and choice fields. Offer “Not decided yet” where appropriate.
2. **Publish:** Freeze that version of the questions and their field mappings. Generate a revocable, expiring link the owner can copy into email or chat. Later edits create a new version. The form exposes only the approved title, introduction and questions.
3. **Client:** Open the mobile-friendly link without a BriefReady account. Explain before submission that answers will be stored, who can view them, how long they are kept and how to request deletion. Save only on explicit submission, with no partial-answer autosave. Show confirmation and prevent duplicate submissions on retry. Anyone with the link can respond, so do not imply verified identity.
4. **Owner:** Sign in, open **Forms → Responses**, and see awaiting response, submitted, expired or revoked forms. Open a submission to see the time, original questions and answers. Keep submissions separate. A public link cannot read answers.
5. **Later:** Offer a comparison with the current brief. Apply only answers the owner accepts, highlight conflicts and preserve manual edits. The initial release only needs submission and viewing.

**Project boundaries.** Require owner authentication and ownership checks for every project read, write, export, publication and response view. Protect authenticated writes against CSRF. Store form versions, questions, field mappings and submissions under the relevant project. Validate answers, rate-limit submission and use expiring, revocable links. Reject form creation without a saved project. Closing a form stops new submissions and leaves existing answers available to the owner.

**Temporary-mode checks.** Verify that anonymous and signed-in analysis, canceled consent and exports create no saved project. Test that saving project A does not persist temporary brief B. Confirm that deleting A invalidates its links and removes its answers without affecting any other project.

**Acceptance check:** A client on a different device submits a form. The owner sees it after signing out and back in. Another owner cannot access it. Expired or revoked links reject new submissions. Real external sharing requires a reachable hosted service. Test locally with two browser profiles first.

### Delivery order

1. Build the review screen and common draft view using sample mode. Reuse this view for PDF export.
2. Add file and folder selection, extraction and source tracing. Test mixed files, long requests, older formats and incomplete reads separately. Verify real document interpretation once Foundry access is available.
3. Finish print-ready PDF export, then editable DOCX.
4. Build owner sign-in and opt-in project saving first. Verify temporary mode, project isolation and deletion. Then add form publishing and submission storage. Test submission and retrieval before public deployment. Keep automatic brief updates out of the first release.

## Stages
1. Check tools, review existing folder, propose folder structure & API format, Azure quota check guide (**Done — awaiting build-window confirmation**)
2. Engine, Technology framework (`orders?` bug fix included), `.gitignore`, and tests
3. Interface using fake AI response
4. Azure model integration (`agent/ai.ts`, `.env.example`)
5. File upload (PDF, DOCX, PPTX, ZIP in memory)
6. Database & login (Azure SQL free offer, bcrypt/Argon2, sessions, CSRF, rate limit)
7. Deploy to Render (ask first!)
8. Other four category frameworks
9. Client reply update
10. Testing, security check, and README

# BriefReady (Team Codetrix)

BriefReady turns vague client requests into:
1. An editable **draft brief** grouped by stage (with **Confirmed**, **Unclear**, and **Missing** statuses, keeping **To be confirmed** visible).
2. A **deliverables checklist** synced to the brief.
3. A **priority-ordered list of client questions** (P1 → P2 → P3, first 7 visible and the rest under **More**).

Quotes must appear as whole words inside the **server-masked** source text before a point can be marked **Confirmed**. BriefReady does not invent requirements, dates, budgets, or features.

---

## Team Ownership (from `PLAN.md`)

- **Shubhangi:** AI agent (`server/ai.ts`, `BriefReady agent instructions.txt`), backend baseline (with Aryan), `frameworks/technology.json`
- **Aryan Yadav:** Backend API & analysis logic (`server/`), `frameworks/writing-content.json`, `frameworks/media-production.json`
- **Muskan Sharma:** Frontend screens (`src/`), `frameworks/creative-design.json`, `frameworks/marketing.json`

---

## Requirements

- **Node.js `26.15.1`** (pinned in `.node-version`; `engines`: `>=24.0.0 <27.0.0`)
- On Windows PowerShell, use **`npm.cmd`** if `npm.ps1` is blocked by execution policy.
- Optional (only for live Foundry calls): Azure CLI (`az login`) and access to the `briefready-analyst` prompt agent (`<your-foundry-resource>` / `<your-foundry-project>`, resource group `<your-resource-group>`, UAE North).

---

## How to Run Locally

```powershell
# 1. Install dependencies
npm.cmd install

# 2. Run automated tests (uses fake AI, no Azure access needed)
npm.cmd test

# 3. Typecheck
npm.cmd run typecheck

# 4. Build frontend (dist/) + backend (dist-server/)
npm.cmd run build

# 5. Start the app (serves UI + /api on http://localhost:3001)
npm.cmd start
```

For hot-reloading UI development, run the backend (`npm.cmd run dev:server`) and Vite (`npm.cmd run dev`) in two terminals (`vite.config.ts` proxies `/api` to port `3001`).

---

## Running Without Azure Access (`AI_PROVIDER=fake`)

You do **not** need Azure credentials or a Foundry endpoint to develop or test locally.

1. Copy `.env.example` to `.env` (`.env` is git-ignored):
   ```powershell
   Copy-Item .env.example .env
   ```
2. Set `AI_PROVIDER=fake` in your environment (or leave `FOUNDRY_PROJECT_ENDPOINT` and `FOUNDRY_AGENT_NAME` empty):
   ```powershell
   $env:AI_PROVIDER="fake"
   npm.cmd start
   ```
3. The UI displays a blue **Sample data (Fake AI)** banner so fake results are never mistaken for live agent output.

To use the live Microsoft Foundry agent locally, run `az login`, fill in `FOUNDRY_PROJECT_ENDPOINT` and `FOUNDRY_AGENT_NAME` in `.env` (never commit `.env`), unset `AI_PROVIDER=fake`, and run `npm.cmd start`. No API keys are used — authentication uses `DefaultAzureCredential` with `store: false`.

---

## How to Add a Category (Zero Code Changes)

1. Create a new JSON file in `frameworks/` (for example, `frameworks/event-planning.json`).
2. Follow this structure:
   ```json
   {
     "category": "event-planning",
     "label": "Event Planning",
     "fields": [
       {
         "id": "venue",
         "stage": "Logistics",
         "label": "Venue",
         "priority": 1,
         "question": "Where will the event take place?"
       },
       {
         "id": "catering",
         "stage": "Logistics",
         "label": "Catering details",
         "priority": 2,
         "question": "What catering is required?",
         "condition": { "pattern": "\\b(food|catering|menu)\\b" }
       }
     ]
   }
   ```
   - `priority`: `1` (work cannot start), `2` (affects time or cost), `3` (can decide later).
   - `condition` is optional (case-insensitive regex checked against the masked source text).
   - Optional `security` block (`{ "pattern": "...", "question": "..." }`) adds a P1 security question when matched.
3. Restart the server. `server/frameworks.ts` loads all `frameworks/*.json` files automatically, `server/ai.ts` sends the allowed category & field IDs dynamically in every prompt, and `BriefReady agent instructions.txt` stays category-agnostic.

*(See the temporary dummy-category test in `test/instructions.test.ts`.)*

---

## API Contract (`/api`)

Standard error response:
```json
{ "error": "Human-readable message", "code": "ERROR_CODE" }
```

| Endpoint | Status | Request / Notes |
| --- | --- | --- |
| `GET /api/health` | **Done** | Returns `{ "ok": true }` (also wakes Render) |
| `GET /api/frameworks` | **Done** | Returns `{ "aiMode": "foundry" \| "fake-sample", "frameworks": [...] }` |
| `POST /api/analyze` | **Done** | Body: `{ "sources": [{ "id", "name", "text" }], "categories"?: [...] }`. Always re-masks PII server-side, verifies quotes against masked text, validates AI JSON (1 retry on invalid JSON, no immediate retry on `429`), returns `maskedSources`, `warnings`, `categories`, `brief`, `checklist`, `questions`, `rejectedQuotes`, `updatedFields`, `meta`. Every field uses `category` + `field` (canonical `fieldKey`: `"<category>:<field>"`). |
| `POST /api/upload` | *Planned (Stage 5)* | In-memory PDF, DOCX, PPTX, ZIP text extraction with size/count/path limits |
| `POST /api/auth/signup`, `login`, `logout`, `GET /api/auth/me` | *Planned (Stage 6)* | Azure SQL free offer (`users`, `sessions`), password hashing, `HttpOnly; SameSite=Lax` cookie, `X-CSRF-Token` (`crypto.timingSafeEqual`) |
| `POST /api/reply` | *Planned (Stage 9)* | Client reply update that preserves `userEditedFieldIds` and marks contradictions as Unclear |

See `PLAN.md` for full payload examples and CSRF design.

---

## What Is Done vs What Is Left

### Done (Baseline)
- Engine (`server/engine.ts`): whole-word quote verification, `category:field` identity, `validateAiOutput`, P1–P3 sorting, top 7 + `"More"`, mixed confirmed+unclear preservation, single `"To be confirmed"` display, empty `categories: []` support for unrelated messages.
- Privacy masking (`server/privacy.ts`): deterministic email & phone masking (including bare `98765-43210` / `98765 43210` using context) while keeping dates/amounts/budget ranges (`budget 20000-30000`, `2026-12-31`, `15/01/2027`, `1,00,000`) unchanged.
- Microsoft Foundry prompt agent integration (`server/ai.ts`, `server/env.ts`, `BriefReady agent instructions.txt`): `@azure/ai-projects@2.12.0`, `@azure/identity@4.14.1`, `dotenv@18.0.10`, `DefaultAzureCredential`, `store: false`, `body.agent_reference`, 1 retry on invalid JSON, safe `429`/auth errors, no API keys, live test call passed on `<your-foundry-resource>` / `<your-foundry-project>`.
- Dynamic category loading (`server/frameworks.ts`) + `frameworks/technology.json` (with fixed `"in order to"` security regex).
- Baseline React + Vite + Express workspace (`src/`, `server/index.ts`, `server/routes/analyze.ts`), security headers, sample-data banner shown only when fake AI runs, readable quote lists, mobile-friendly CSS.
- `.gitignore` (`.env`, `.env.*`, `!.env.example`, `node_modules/`, `dist/`, `dist-server/`) and `.env.example`.
- Automated offline test suite (`test/*.test.ts`), `tsc --noEmit`, and production build.

*(Drafts for teammate review: `frameworks/creative-design.json`, `frameworks/marketing.json`, `frameworks/media-production.json`, and `frameworks/writing-content.json` are included as editable **drafts** with proposed default priorities for Aryan Yadav and Muskan Sharma to review and refine.)*

### Left
- **Stage 5:** In-memory PDF, DOCX, PPTX, and ZIP upload (size/count/path limits, `.doc`/`.ppt` warning).
- **Stage 6:** Azure SQL Database free offer (`users`, `sessions` with short idle timeout for auto-pause), password hashing (bcrypt/Argon2), CSRF enforcement (`X-CSRF-Token`), auth rate limiting. *(Email verification & password reset are out of scope.)*
- **Stage 7:** Render free web service deployment + Entra ID app registration / least-privilege role (`Foundry Agent Consumer` vs `Foundry User`, scoped to `<your-foundry-resource>` / `<your-foundry-project>`) + Azure SQL firewall setup.
- **Stage 9:** Client reply update (`POST /api/reply`), preserving user-edited fields and marking contradictions as Unclear.
- **Stage 10:** Final end-to-end QA (including live desktop & phone browser checks), security review, and Azure budget alert / credit monitoring check.
- **Known limits:** Briefs are not persisted (refreshing clears work); ambiguous bare numeric ranges like `98000-43000` with no context cannot be separated from phone numbers with 100% certainty.

---

## Secrets & Security Rules
- Never commit `.env`, `.env.*` (except `.env.example`), API keys, passwords, tokens, or connection strings.
- Never log or store client request text, reply text, or uploaded file text.
- Render all user/file text as plain text (no raw HTML).

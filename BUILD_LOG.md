# BriefReady Build Log

## 2026-12-31 — Stage 1: Tool Check, Existing Code Review, and Folder Structure

### Prompts used
- Initial BriefReady build prompt specifying Stages 1–8, non-negotiable rules, Technology and 4 other frameworks, AI JSON contract, security/cost guardrails, and AWS Amplify Your Ideas submission requirements (starting with Stage 1 only).

### What was done
- Checked local tools in Windows PowerShell 5.1:
  - Node.js `v26.15.1` (installed; runs `node --test test/*.test.ts` natively).
  - npm / npx `11.21.3` (installed; `npm.ps1`/`npx.ps1` blocked by PowerShell execution policy, `npm.cmd`/`npx.cmd` work).
  - Git `2.56.0.windows.2` (installed).
  - GitHub CLI (`gh`): not installed (optional).
  - AWS CLI: not installed (needed v2.35.0+ for `aws configure agent-toolkit` and `aws amplifygen3`).
  - AWS Agent Toolkit / `aws-amplify` skill: not installed yet in local skill folders (`~/.agents/skills`, `~/.gemini/skills`, `~/.gemini/antigravity/skills`, `~/.claude/skills`).
- Discovered and reviewed existing starter files in `briefready/`:
  - `package.json` (ESM + `node --test test/*.test.ts`)
  - `server/engine.ts` (`normalise`, `quoteExists`, `buildBrief`)
  - `frameworks/technology.json` (14 fields across 6 Pressman stages + security rule)
  - `test/engine.test.ts` (2 tests — ran and passed: 2/2 pass)
- Checked current AWS docs via web search for:
  - Installing AWS Agent Toolkit and `aws-amplify` skill (`aws configure agent-toolkit`, `aws agent-toolkit add-skill --skill-name aws-amplify`).
  - Amplify Gen 3 structure (`amplify.jsonc`, `aws amplifygen3`, Bedrock integration `aws amplifygen3 integration connect bedrock`).
  - Amplify Your Ideas Competition deadline (confirmed: Jan 15, 2027, 11:59 PM PT / Jan 16, 2027, 1:29 PM IST, tag `#workplace-efficiency`).

### Problems found
1. **PowerShell execution policy blocks `npm` and `npx` scripts** (`npm.ps1` cannot be loaded). Workaround: use `npm.cmd` and `npx.cmd`.
2. **AWS CLI and `aws-amplify` skill are missing.** Need user approval/installation before any AWS Amplify config or deployment steps.
3. **Existing security regex bug in `frameworks/technology.json`:** `orders?` matches the singular word `order`, which will falsely trigger the security question on phrases like `"in order to"`. Needs tightening in Stage 2.
4. **Architecture check needed for Vite + `/api` on Amplify Gen 3:** A plain Vite React SPA outputs static files (`dist`) without built-in Node.js `/api` routes. Amplify Gen 3 supports server-side `/api` compute via framework adapters (and bundles Postgres by default for backend data features). We must verify the exact recommended Gen 3 setup for Vite + `/api` without a database using the `aws-amplify` skill before Stage 4/5.

### "Aha" moments
- Reviewing the starter files before writing anything paid off immediately: `briefready/` already has a clean, passing TypeScript engine that runs directly in Node v26 without a build step, AND inspecting the regex caught the `"in order to"` false-trigger hiding inside `orders?` right in Stage 1.
- Keeping the code repo inside `briefready/briefready/` protects the surrounding Desktop reference files (PPTX, PDFs, PNGs, images) from accidentally being committed to GitHub.

## 2026-12-31 — Amplify Setup (from AWS `deploy-with-ai-agents.md`)

### Prompts used
- `Set up Amplify for me by following instructions: https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.md`

### What was done
- Verified AWS CLI `v2.44.11` is now installed (`C:\Program Files\Amazon\AWSCLIV2\aws.exe`).
- Fetched and read the official AWS guide `https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.md`.
- Checked AWS credentials with `aws sts get-caller-identity` → not signed in yet (`NoCredentials` — user needs to run `aws login`).
- Installed the `aws-amplify` skill via the AWS Agent Toolkit:
  - Command: `aws agent-toolkit add-skill --skill-name aws-amplify`
  - Result: `Installed aws-amplify (v3) to Universal (Codex, Devin, Gemini CLI, OpenCode, Windsurf) — ~/.agents\skills.`
- Read the installed `aws-amplify` v3 skill files (`SKILL.md`, `references/getting-started.md`, `references/core-routes.md`, `references/integration-aws.md`, `references/agent-workflows.md`).
- Stopped before `aws amplifygen3 create` / `deploy` because: (1) AWS CLI is not signed in yet, (2) creating cloud resources requires user confirmation, and (3) the frontend/API are not built yet (still heading into Stage 2).

### Problems found
- AWS CLI `help` tries to invoke `cat` on Windows PowerShell (`'cat' is not recognized`); workaround is reading the local skill references directly instead of relying on `help` pager output.
- Sandbox blocks network access and `~/.aws` reads; installing the skill required running outside the sandbox.

### "Aha" moments
- Reading the actual installed `aws-amplify` v3 skill (`references/getting-started.md`) solved the biggest open architecture question from Stage 1: **Amplify Gen 3 officially supports a Vite static site + Node.js `/api` server with NO database** via `@aws-amplifygen3/adapter-nodejs` (`--route /api --static-dir dist`, output `.amplify`)! Earlier generic web searches completely missed that adapter.
- The Bedrock integration docs (`references/integration-aws.md`) also caught two subtle traps early: (1) always pass `credentialProvider: fromNodeProviderChain()` with `@ai-sdk/amazon-bedrock` (or local SSO/profile auth fails), and (2) `BEDROCK_MODEL_ID` is only injected when `--arn` pins a model — and every preview URL is public by default until gated or rate-limited.

## 2026-12-31 — Pivot to Azure + Render (Stage 1 Re-run)

### Prompts used
- New BriefReady specification replacing the earlier AWS/Amplify version: React + Vite + TypeScript, Node.js + Express backend (serving built frontend), single Render free web service, Azure chat model (Azure for Students), Azure SQL Database free offer (auth/sessions only), Team Codetrix ownership (Shubhangi, Aryan Yadav, Muskan Sharma), Stages 1–10. Start with Stage 1 only.

### What was done (AI-assisted)
- Re-checked local tools: Node.js `v26.15.1`, `npm.cmd` `11.21.3`, Git `2.56.0.windows.2`, Azure CLI (`C:\Program Files\Microsoft SDKs\Azure\CLI2\wbin\az.cmd` found; version check inside sandbox blocked by read permission on `~/.azure/azureProfile.json`). GitHub CLI (`gh`) not installed; no `.git` repo yet inside `briefready/`.
- Re-verified existing starter files (`package.json`, `server/engine.ts`, `frameworks/technology.json`, `test/engine.test.ts`) and ran `node --test test/*.test.ts` → **2 passed, 0 failed**.
- Checked current official docs via web search for:
  - **Render:** Default Node.js version is `26.15.1` (for services created on/after Dec 21, 2026). Free web services sleep after 15 minutes idle (30–60s cold start) and share regional outbound IP ranges (found under Connect → Outbound).
  - **Azure OpenAI / Foundry (Node.js):** Official `openai` package supports the v1 endpoint (`baseURL: https://<resource>.openai.azure.com/openai/v1/`, `model: <deployment-name>`) with `apiKey` or Entra ID; legacy `AzureOpenAI` helper also exists with `apiVersion`.
  - **Azure for Students quota:** Checked in Microsoft Foundry portal (`ai.azure.com` → Management Center → Quota). Student subscriptions may have Tier 0 / low or 0 TPM on some models and are not eligible for quota increase requests.
  - **Azure SQL Database free offer:** Up to 10 free DBs/subscription; 100,000 vCore-seconds/month + 32 GB data + 32 GB backup per DB. Serverless auto-pauses after minimum 15 min idle *only if no active connections remain* (must close idle pool connections to avoid burning vCore-seconds).
- Proposed team-friendly folder structure and API contract; no feature code or cloud resources created.

### Problems & notes
- Earlier AWS/Amplify setup steps in this log are now **superseded** and will not be used in the app.
- Existing `frameworks/technology.json` still has the `orders?` regex bug (matches singular `"order"`, triggering falsely on `"in order to"`) — scheduled to fix in Stage 2.
- Confirm the official three-round event build window before starting Stage 2.

### Lessons / "Aha" moments
- Node.js `v26.15.1` locally matches Render's current default (`26.15.1`), which avoids version drift bugs on deploy.
- With Azure SQL free serverless, leaving persistent Node.js pool connections open prevents auto-pause and drains the 100,000 monthly vCore-seconds — we must configure idle timeouts carefully in Stage 6.

## 2026-12-31 — Stage 1 Plan & API Contract Revisions

### Prompts used
- Approved folder structure and API format with 4 changes: (1) `.gitignore` ignores `.env` and `.env.*` while keeping `!.env.example`; (2) identify every field by `category` + `field` id, including `userEditedFieldIds` and `updatedFields`; (3) specify CSRF token issuance and submission in the API format; (4) `/api/analyze` and `/api/reply` must re-mask all incoming text on the server and verify quotes against that masked text. Hold Stage 2 until build window is confirmed.

### What was done (AI-assisted)
- Created `PLAN.md` capturing the agreed team-separated folder structure, `.gitignore` secret rules, `category:field` composite identity rule, session synchronizer CSRF design (`X-CSRF-Token`, `crypto.timingSafeEqual`, `SameSite=Lax`, `Origin` check), server-side re-masking guarantee on `/api/analyze` and `/api/reply`, and full API contract.
- Did **not** start Stage 2 or modify any code/config files.

### Lessons / "Aha" moments
- Identifying fields strictly by `category` + `field` (canonical key `<category>:<field>`) prevents collisions on shared field names like `deadline` across Technology, Creative & Design, Media & Production, and Writing & Content.
- Re-masking unconditionally on the server guarantees PII protection and quote-check consistency even if a client skips or tampers with client-side masking.

## 2026-12-31 — Stage 1 Update: Microsoft Foundry Prompt Agent (`briefready-analyst`)

### Prompts used
- Updated BriefReady specification switching Section 7 to a **Microsoft Foundry prompt agent** (Foundry Agent Service) named `briefready-analyst` in a separate resource group `briefready-rg` (UAE North), using `@azure/ai-projects` + `@azure/identity` (`DefaultAzureCredential`), `FOUNDRY_PROJECT_ENDPOINT`, `FOUNDRY_AGENT_NAME`, `BriefReady agent instructions.txt`, and Render service principal (`AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` with Foundry User role). Start with Stage 1 only.

### What was done (AI-assisted)
- Read the installed `microsoft-foundry` skill (`SKILL.md`).
- Searched the workspace for `BriefReady agent instructions.txt` → **not found yet** (user needs to add it to the repo so we can add the framework-matching test).
- Checked current Microsoft docs via web search for:
  - `@azure/ai-projects` JS/TS invocation pattern: `AIProjectClient` + `DefaultAzureCredential` → `client.getOpenAIClient()` → `openAIClient.responses.create({ input, store: false }, { body: { agent_reference: { name, type: "agent_reference" } } })`.
  - Microsoft Foundry RBAC roles: `Foundry User` (formerly *Azure AI User*, role ID `53ca6127-db72-4b80-b1b0-d745d6d5456d`) and the even narrower runtime-only option `Foundry Agent Consumer` (both scoped to the project `/projects/<project-name>`).
- Updated `PLAN.md` to record the Foundry prompt agent env vars, and `server/ai.ts` contract while keeping all 4 previous revisions (`.gitignore`, `category:field` keys, CSRF synchronizer token, server-side re-masking).
- Did **not** start Stage 2, modify app code, or touch any Azure resources.

### Problems & notes
- `BriefReady agent instructions.txt` is not in the workspace yet.
- Exact `@azure/ai-projects` installed `.d.ts` types (sync vs async `getOpenAIClient`, `max_output_tokens`) will be double-checked in Stage 4.
- Still waiting for official event build-window confirmation before Stage 2.

### Lessons / "Aha" moments
- Found a newer, narrower built-in role in Microsoft Foundry docs: **Foundry Agent Consumer** (runtime invocation only), worth considering alongside **Foundry User** when creating the Render service principal later.
- Using `store: false` plus omitting any conversation ID ensures every analysis call is completely stateless and avoids storing client request text on Microsoft's servers.

## 2026-12-31 — Stage 2: Engine, Technology Framework, Privacy Masking, `.gitignore`, and Tests

### Prompts used
- Confirmed official build window: **31 Dec 2026, 10:00 AM IST – 2 Jan 2027, 8:00 AM IST** and `Start Stage 2: yes`.
- Stage 2 requirements: write the failing `"in order to"` test first, fix the `orders?` regex bug in `frameworks/technology.json`, finish the engine, add `.gitignore`, and run tests (fake AI only, no cloud access).

### What was done (AI-assisted)
1. **Test-first bug reproduction:** Added a test in `test/engine.test.ts` checking that innocent phrases (`"in order to"`, `"in order of"`, `"in order for"`) do not trigger the security rule. Ran `node --test test/*.test.ts` → **failed as expected** (`2 pass, 1 fail`: `"We want a simple brochure website in order to showcase our bakery portfolio."` falsely triggered `security`).
2. **Fixed `frameworks/technology.json`:** Tightened `security.pattern` to match genuine sensitive actions/data (`login`/`log in`, `sign up`/`signup`, `password`, `pay`/`payment`/`payments`, `checkout`, `personal data`/`info`, plural `orders`, `place/take/accept/submit an order`, `online/customer/food/menu order`, `order from/online/tracking/history/now/form/page/system`, `delivery`/`deliveries`, `contact form`, `enquiry`, `inquiry`, `upload`, `admin`) without matching `"in order to"` etc. Added `"label": "Technology"`.
3. **Created `.gitignore`:** Ignores `node_modules/`, `dist/`, `.env`, `.env.*`, while keeping `!.env.example`.
4. **Created `server/types.ts`:** Shared TypeScript contract matching `PLAN.md` (`fieldKey`, `category`, `field`, `AnalysisResult`, `RejectedQuote`, `MaskedSource`, etc.).
5. **Created `server/privacy.ts`:** Deterministic email & phone masking (`[EMAIL_REDACTED]`, `[PHONE_REDACTED]`), human-friendly warnings, avoids masking years/budgets/durations, and is idempotent on re-masking.
6. **Upgraded `server/engine.ts`:**
   - Added `fieldKey(category, field)` (`"<category>:<field>"`).
   - Added `splitQuestions(questions, 7)` for top 7 + `"More"`.
   - Added `validateAiOutput(raw, frameworks)` checking top-level shape, valid categories, allowed status (`"confirmed" | "unclear"` only), and dropping unknown `(category, field)` ids into `rejectedPoints`.
   - Added `analyzeSources(...)` which always re-masks incoming sources, verifies quotes strictly against the server-masked text (tracking `sourceId` + `sourceName`), evaluates optional `condition` patterns, marks `unclear`/`missing` as `"To be confirmed"`, builds checklist items, runs each framework's security rule, and sorts questions P1 → P2 → P3.
   - Kept legacy `buildBrief(...)` compatible with the starter tests.
7. **Expanded tests:** `test/engine.test.ts` (10 tests) and `test/privacy.test.ts` (4 tests).
8. Ran `node --test test/*.test.ts` → **14 passed, 0 failed** (no cloud access or keys used).

### Problems & notes
- None failing. Note: client reply update / contradiction handling is scheduled for Stage 9; `analyzeSources` already initializes `updatedFields: []` and tracks `sourceId`/`sourceName` so Stage 9 plugs in cleanly.
- `BriefReady agent instructions.txt` is still not in the repo (only needed before Stage 4's ID-matching test).

### Lessons / "Aha" moments
- Writing the failing `"in order to"` test first proved the bug existed before touching `technology.json` and caught multiple phrase variations (`"in order for"`, `"in order of"`, `"alphabetical order"`).
- Always verifying quotes strictly against the server-masked source prevents raw PII quotes from sneaking into the brief and guarantees the model and verifier always see the exact same text.

## 2026-12-31 — Stage 2 Checks + Stage 3: React/Vite/Express UI with Fake AI

### Prompts used
- Stage 2 micro-checks (test-first):
  1. Security question must trigger for `"customers can order cakes online"`, `"online ordering"`, and `"we take an order on the website"`, and still not for `"in order to"`.
  2. Masking must leave `"2026-12-31"`, `"15/01/2027"`, `"1,00,000"`, and `"budget 20000-30000"` unchanged.
  3. Preserve confirmed info in brief display when a field has both a confirmed quote and an unclear quote.
- Stage 3: Build React + Vite + TypeScript frontend + Express backend following `PLAN.md` API contract with fake AI clearly labelled as sample data, phone-friendly layout, real test/typecheck/build results, and local `git init` + commit in `briefready/` (no push).

### What was done (AI-assisted)
1. **Test-first Stage 2 checks:** Added the new security triggers and date/amount masking cases to `test/engine.test.ts` and `test/privacy.test.ts` → ran `node --test test/*.test.ts` → **12 pass, 2 fail** as expected:
   - `"customers can order cakes online"` did not trigger `security`.
   - `"budget 20000-30000"` falsely matched the bare `\d{5}-\d{5}` phone pattern.
2. **Fixed both bugs & mixed-status display:**
   - Tightened `frameworks/technology.json` `security.pattern` to match `\border(ing|s)?\b` except innocent idioms (`in order`, `in order to/for/of`, `alphabetical/chronological/reverse/sort order`, `out of order`).
   - Tightened `server/privacy.ts` `PHONE_REGEX` so bare `5-5` hyphenated ranges like `20000-30000` are never masked (keeping `+91-98765-43210`, `98765 43210`, `9123456789`, `(415) 555-0199`, `+1-415-555-0142`).
   - Updated `server/engine.ts` and `server/types.ts` so `quotes` carry their own `status` (`"confirmed"` or `"unclear"`) and `displayValue` preserves confirmed info alongside `(To be confirmed)` — e.g., `see menu (To be confirmed)`.
   - Re-ran tests → **14 passed, 0 failed**.
3. **Stage 3 backend (`server/`):**
   - Pinned Node `26.15.1` in `.node-version` and bounded `engines` (`>=24.0.0 <27.0.0`) in `package.json`.
   - Added `express`, `react`, `react-dom`, `vite`, `@vitejs/plugin-react`, `typescript`, and `@types/*` (`npm.cmd install`: 146 packages, 0 vulnerabilities).
   - Created `server/frameworks.ts`, `server/ai.ts` (fake AI clearly marked `provider: "fake-sample"`, `isSampleData: true`, extracts only exact substrings present in masked text), `server/routes/analyze.ts` (validates limits, always re-masks server-side before calling AI and verifying quotes), `server/index.ts` (security headers, serves `dist/` with Express 5 `/{*splat}` SPA fallback).
   - Created `test/api.test.ts` (3 HTTP integration tests covering health/frameworks/headers, server-side masking + sample flag + mixed confirmed/unclear preservation, and empty/oversized input rejection).
4. **Stage 3 frontend (`src/`):**
   - Created `index.html`, `vite.config.ts`, `tsconfig.json`, `tsconfig.server.json`, `src/types.ts`, `src/api.ts`, `src/main.tsx`, `src/App.tsx`, `src/styles.css`, and components `SourcePanel.tsx`, `BriefView.tsx`, `ChecklistAndQuestions.tsx`.
   - Clearly displays a **Sample data (Fake AI)** banner, side-by-side masked source text with vague-word + clickable quote highlighting, status text badges + colour, confirmed & unclear quotes separately, editable brief/checklist/questions with copy buttons, P1–P3 questions with top 7 + `"More"`, Clear button, refresh-loses-work note, and mobile-friendly responsive layout (`@media (max-width: 900px)`).
5. **Added `dist-server/` to `.gitignore`** alongside `node_modules/`, `dist/`, `.env`, `.env.*`, `!.env.example`.
6. **Ran verification commands:**
   - `npm.cmd test` → **17 passed, 0 failed**
   - `npm.cmd run typecheck` (`tsc --noEmit`) → **0 errors**
   - `npm.cmd run build` (`vite build && tsc -p tsconfig.server.json`) → **0 errors** (`dist/` + `dist-server/` built)

### Problems & notes
- `npm.cmd install` required running outside the sandbox (network access).
- npm 11 warned that `esbuild@0.25.12` postinstall script is not covered by `allowScripts`, though `vite build` succeeded cleanly.
- Browser visual screenshot check not run yet (no headless browser check performed in this turn); verified API routes & compiled production build directly.
- Stage 6 will add login/logout, Azure SQL sessions, and `X-CSRF-Token` enforcement on `/api/frameworks` and `/api/analyze`.

### Lessons / "Aha" moments
- Bare `\d{5}-\d{5}` in a phone regex clashes directly with Indian budget ranges like `20000-30000`; removing it while keeping spaced `5 5` and `+CC` formats cleanly protects both budgets and phone numbers.
- Keeping `status` on each quote object lets the UI show `"see menu"` (Confirmed) and `"delievery tracking"` (Unclear — To be confirmed) side by side without hiding confirmed requirements.

## 2026-12-31 — Pre-Stage 4 Checks: Real Foundry Names, Bare Indian Phone Masking, Instructions Draft, Browser Check

### Prompts used
- Real Azure Foundry names: resource `<your-foundry-resource>`, project `<your-foundry-project>`, resource group `<your-resource-group>`, UAE North. Do not create duplicate resources.
- Pre-Stage 4 checks: (1) test-first check that `98765-43210` and `98765 43210` (without `+91`) are masked while `"budget 20000-30000"` stays unchanged; report any case that cannot be separated reliably; (2) open app in a browser at desktop and phone widths and fix clear layout issues; (3) draft `BriefReady agent instructions.txt` if missing; (4) run tests, typecheck, build, commit locally (no push), and stop before Stage 4.

### What was done (AI-assisted)
1. **Updated `PLAN.md`:** Replaced `briefready-rg` with resource `<your-foundry-resource>`, project `<your-foundry-project>`, resource group `<your-resource-group>`, UAE North (no duplicate resources).
2. **Test-first privacy gap check:**
   - Added test in `test/privacy.test.ts` for `98765-43210`, `98765 43210`, bare `98765-43210 is the number`, and `budget 20000-30000` / `cost 50000-60000` / `price 15000-25000` / `budget 60000-70000`.
   - Ran `node --test test/privacy.test.ts` → **4 pass, 1 fail** (`98765-43210` was not masked).
   - Fixed `server/privacy.ts` with context-aware `shouldMaskPhoneMatch`: keeps money/budget/range context unmasked, masks phone-cue context and spaced `5 5`, keeps uncontextualized hyphen/dot round-thousand pairs (`60000-70000`) unmasked, and masks non-round `5-5` pairs (`98765-43210`).
   - Re-ran all checks → **18/18 tests pass**, `tsc --noEmit` 0 errors, `npm.cmd run build` 0 errors.
3. **Drafted `BriefReady agent instructions.txt`:** Derived from the BriefReady specification and `frameworks/technology.json` (all 14 Technology field IDs match exactly; other 4 categories marked as proposed IDs to confirm with Aryan & Muskan in Stage 8).
4. **Browser check attempted:** Started `node dist-server/server/index.js` on `http://localhost:3001` and invoked the browser inspector, which could **not** connect to Chrome because Chrome remote debugging is not enabled (`DevToolsActivePort` missing). Did not fabricate visual observations.
   - Code-level CSS audit applied safe polish in `src/styles.css`: `min-width: 0` on `.panel`, `overflow-wrap: anywhere` on `.source-text`/`.quote-chip`/`.rejected-list` (prevents unbroken-token overflow on phone screens), and desktop sticky `.source-panel` so clicked quote highlights stay visible beside long briefs.
   - Stopped the background server cleanly afterwards.

### Ambiguous masking cases (cannot separate with 100% certainty)
- **Round-thousand phone number with no cue:** e.g. `"98000-43000"` with no `"call"` / `"phone"` / `"+91"` cue is left unmasked because both sides end in `000` like a numeric range.
- **Non-round hyphenated ID/range with no cue:** e.g. `"ticket 54321-54399"` with no `"budget"`/`"cost"`/`"range"` word is masked as a phone number (safer default for PII).
- **Space-separated 5+5 numbers with no currency cue:** e.g. `"20000 30000"` without `"budget"`/`"INR"` would be masked.

### Lessons / "Aha" moments
- Pure regex cannot solve `98765-43210` vs `budget 20000-30000` cleanly — looking at ~30 characters of surrounding context plus round-thousands heuristics catches real-world Indian requests accurately while staying honest about edge cases.

## 2026-12-31 — Aligned `BriefReady agent instructions.txt` with `validateAiOutput` & `technology.json`

### Prompts used
- Ensure `BriefReady agent instructions.txt` matches the exact JSON accepted by `validateAiOutput` in `server/engine.ts` and the category/field IDs in `frameworks/technology.json` (data not instructions, exact quotes only, JSON only). Add a test verifying the IDs match, run tests, show the full file, and do not start Stage 4.

### What was done (AI-assisted)
- Tightened `BriefReady agent instructions.txt` so it lists **only** currently accepted category/field IDs (`category: "technology"` and its exact 14 field IDs) and removed the unimplemented Stage 8 draft categories (so the model cannot emit categories that `validateAiOutput` currently rejects).
- Specified exact `validateAiOutput` contract rules (`categories` non-empty array, `points` objects with `category`, `field`, `status` of `"confirmed"` or `"unclear"` only, `quote` string copied verbatim as whole words, JSON only).
- Added `test/instructions.test.ts` (3 tests): verifies exact category and ordered field ID match with `frameworks/technology.json`, parses the `EXAMPLE OUTPUT` block and validates it directly with `validateAiOutput`, and checks key extraction/safety rules.
- Did **not** start Stage 4.

## 2026-12-31 — Stage 4: Microsoft Foundry Prompt Agent Integration (`briefready-analyst`)

### Prompts used
- Model: `gpt-4.1-mini`, deployment `briefready-mini`, Global Standard, planned limit 20K TPM.
- Agent: `briefready-analyst` in `<your-foundry-resource>` / `<your-foundry-project>` (resource group `<your-resource-group>`, UAE North). Playground test succeeded with valid JSON & exact quotes. Local `.env` and `az login` ready.
- Commit pending instruction files locally, connect `server/ai.ts` with `DefaultAzureCredential`, `store: false`, no API keys, verify `.env` loading, validate + retry once on invalid JSON, friendly 429 message without immediate retry, hide "Sample data" banner when live, never show raw JSON, show all quotes as a readable list, make one real test call with invented bakery text, run tests/typecheck/build, commit locally (no push), and stop.

### What was done (AI-assisted)
1. **Committed pending instruction files locally (`2fff68d`)** after confirming `git check-ignore -v .env` matched `.gitignore:4:.env`.
2. **Installed & pinned exact SDK versions:**
   - `@azure/ai-projects@2.12.0`
   - `@azure/identity@4.14.1`
   - `dotenv@18.0.10`
   - Added `.env.example` with empty keys only (`FOUNDRY_PROJECT_ENDPOINT`, `FOUNDRY_AGENT_NAME`, `DATABASE_URL`, `SESSION_SECRET`, `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`).
3. **Inspected installed `.d.ts` definitions** (`@azure/ai-projects@2.12.0` and `openai`):
   - Confirmed `getOpenAIClient()` is **synchronous** (returns `OpenAI`, not a Promise).
   - Confirmed `store?: boolean | null` and `max_output_tokens?: number | null` exist on `responses.create(...)`.
4. **Added quiet `.env` loading (`server/env.ts`)** imported first in `server/index.ts` (`config({ quiet: true })`). Verified `aiMode=foundry hasEndpoint=true hasAgentName=true` without printing any secret value.
5. **Implemented real Foundry integration in `server/ai.ts`:**
   - Uses `AIProjectClient` + `DefaultAzureCredential` (no API keys), `store: false`, `max_output_tokens: 800`, and `body.agent_reference: { name, type: "agent_reference" }`.
   - Builds concise prompts containing **only** the selected category's field IDs, clearly fencing source text as DATA.
   - Validates JSON + schema via `validateAiOutput`; retries **once** on invalid JSON/schema; never retries `429` immediately; maps `429`/`401`/`403`/credential errors to friendly non-JSON `AiError` messages without leaking tokens or raw output.
   - Keeps `runFakeAnalysisAgent` for offline tests and unconfigured local previews (`AI_PROVIDER=fake` forces fake mode in `test/api.test.ts`).
6. **Updated Express & React UI:**
   - `GET /api/frameworks` returns `aiMode: "foundry" | "fake-sample"` (zero secrets/endpoints).
   - `src/App.tsx` displays the **"Sample data (Fake AI)"** banner **only** when fake AI is active, and shows `"Foundry Analyst Connected"` when live.
   - `src/components/BriefView.tsx` lists all confirmed and unclear quotes as a clean vertical readable list (`ul.quote-list`) with source chips.
7. **Added `test/ai.test.ts` (7 offline tests):** valid Foundry JSON, 1 retry on invalid JSON, failure after 2 invalid outputs with safe non-JSON message, no immediate retry on `429`, safe `403` mapping without leaking details, dropping unknown field IDs into `rejectedPoints`, and scoped category-only prompt generation.
8. **Ran ONE real live test call** against `briefready-analyst` (`<your-foundry-resource>` / `<your-foundry-project>`, UAE North) with invented bakery text (`"Call 98765-43210"` included):
   - First live attempt caught **`400 invalid_payload: The 'agent' property is deprecated. Use 'agent_reference' instead.`** (even though `@azure/ai-projects@2.12.0`'s bundled README still showed `body.agent`!).
   - Fixed `server/ai.ts` to use `body.agent_reference`, rebuilt, and re-ran → **`STATUS=OK`**, `provider=foundry`, `isSampleData=false`, `estimatedTokens=280`, `maskedCount=1`, `rejectedCount=0`, `securityQuestionPresent=true`, 3 verified fields (`technology:goal`, `technology:features`, `technology:deadline`).

### Problems & "Aha" moments
- **Huge real-world catch:** `@azure/ai-projects@2.12.0`'s own README showed `body: { agent: { name, type: "agent_reference" } }`, which the live UAE North Foundry API **rejected with `400 invalid_payload`**. Only making the real test call revealed that `body: { agent_reference: { name, type: "agent_reference" } }` is required.
- Checking the installed `.d.ts` also caught that `getOpenAIClient()` is synchronous (not `async`).
- Estimated token usage on the invented bakery call was only ~280 tokens, leaving plenty of headroom under the 20K TPM quota.

## 2026-12-31 — Stage 8 (Moved Before Stage 5): All 5 Category Frameworks, Auto-Detection, Generic AI, Single "To be confirmed"

### Prompts used
- Do Stage 8 before Stage 5: create the 4 missing framework JSON files from the original specification (no invented fields), remove any bakery-specific logic/rules, let the agent detect 1+ categories and show editable chips, update server/UI/instructions/tests for all 5 categories, keep token use low and measure request size, quote ONLY the users/audience noun for Target users, show `"To be confirmed"` only once per field, test 6 invented requests (video editing, blog writing, logo design, marketing campaign, mixed request, unrelated message), run tests/typecheck/build, commit locally (no push), show full instructions file, and stop.

### What was done (AI-assisted)
1. **Created the 4 missing framework JSON files** (all priorities outside Technology are proposed defaults for Aryan & Muskan to review):
   - `frameworks/creative-design.json` (11 fields, 6 stages)
   - `frameworks/marketing.json` (11 fields, 6 stages)
   - `frameworks/media-production.json` (11 fields across Requirements, Footage, Edit, Subtitles, Review, Delivery — conditional subtitle & filming fields)
   - `frameworks/writing-content.json` (10 fields across Requirements, Research, Outline, Draft, Revisions, Delivery — conditional SEO & publishing fields)
2. **Removed bakery-specific logic from `server/`** (verified with a new automated test scanning every `.ts` file under `server/` for `/bakery/i`):
   - Replaced the fake AI in `server/ai.ts` with a domain-agnostic multi-category detector + extractor covering all 5 categories, returning `categories: []` for unrelated messages and quoting only user/audience nouns (`customers`, `students`, etc.).
   - Updated `detectCategoriesGeneric` so phrases like `"blog posts ... for our website"` do not falsely trigger `technology`.
   - Used `matchAll` for confirmed `technology:features` so multiple features in one request are all preserved.
3. **Allowed empty `categories: []` for unrelated messages:**
   - Updated `validateAiOutput` and `analyzeSources` in `server/engine.ts` + `server/routes/analyze.ts`.
   - Updated `src/App.tsx` to start in **auto-detect mode** (no category pre-selected), show detected categories as editable chips, group multi-category stages with category labels (`BriefView.tsx`), and render a friendly empty-category message for unrelated inputs.
4. **Fixed `"To be confirmed"` duplication:**
   - Status badges now read `Confirmed` / `Unclear` / `Missing` and the unclear quote label reads `Unclear quote(s):`, so **`"To be confirmed"` appears exactly once** per unclear or missing brief card (in the field value itself).
5. **Updated `BriefReady agent instructions.txt`** with all 5 categories, exact field IDs, multi-category & unrelated-message rules, and `"quote ONLY the words naming the users or audience"`.
6. **Measured prompt/token size (`estimateTokens` ≈ chars/4):**
   - `BriefReady agent instructions.txt`: 4,772 chars (~1,193 est. tokens)
   - All-5-category auto-detect user prompt: 1,173 chars (~294 est. tokens)
   - Single-category (`technology`) user prompt: 618 chars (~155 est. tokens)
   - Plenty of headroom under 20K TPM.
7. **Tests added & updated:**
   - Added `test/frameworks.test.ts` (9 tests: all 5 load, zero bakery logic in `server/`, video editing + conditional subtitles, blog writing + conditional SEO, logo design, marketing campaign + audience noun, mixed multi-category with no `deadline` collision, unrelated message returning `[]`, compact prompt size check).
   - Updated `test/instructions.test.ts` to dynamically verify **all 5** `frameworks/*.json` files match `BriefReady agent instructions.txt`.
   - Updated `test/engine.test.ts` so `{ categories: [], points: [] }` is valid while non-array `categories` fails.
8. **Updated `src/components/SourcePanel.tsx`** example buttons to cover all 5 categories (Web app, Logo & packaging, Marketing campaign, Video editing, SEO blog posts).
9. **Verification:** `npm.cmd test` → **37 passed, 0 failed**; `tsc --noEmit` → **0 errors**; `npm.cmd run build` → **0 errors**.

### Problems & notes
- Caught that `"blog posts ... for our website"` would have falsely triggered `technology` in the generic fake AI detector; tightened the detector to look for build/create verbs before bare `"website"`.
- **Important reminder for Shubhangi:** Paste the updated 5-category `BriefReady agent instructions.txt` into `briefready-analyst` in the Foundry portal (`<your-foundry-resource>` / `<your-foundry-project>`) before running live multi-category requests!
- Note: live multi-category Foundry call was **not** run here because the portal agent still holds the 1-category instructions until Shubhangi pastes the updated file.

## 2026-12-31 — Handover Preparation (No Revert of `6f483ac` Without Confirmation)

### Prompts used
- Do not do Stage 8 (stop and report what changed before reverting anything; Shubhangi owns baseline AI integration + Technology framework only).
- Prepare handover: (1) fix Target users quote & repeated `"To be confirmed"`; (2) make categories dynamically addable via `frameworks/*.json` with zero AI/engine code changes and category-agnostic agent instructions (tested with a temporary dummy category in tests only); (3) write `README.md`; (4) run tests, typecheck, build, commit locally; (5) check ALL commits for secrets & personal files (do not push); show full updated instructions and stop.

### What was done (AI-assisted)
- **Did NOT revert commit `6f483ac`** — reported exact files created/modified in `6f483ac` so Shubhangi can decide whether to keep or revert the 4 non-Technology framework files before teammates take over.
- Verified **Target users quote** precision and single **`"To be confirmed"`** display were already fixed in `6f483ac`.
- Made **`BriefReady agent instructions.txt` completely category-agnostic** (removed all hardcoded category/field lists; allowed category and field IDs are injected dynamically by `buildAgentPrompt` in `server/ai.ts`).
- Replaced `test/instructions.test.ts` with 2 tests: verifies instructions do not hardcode any of the 5 category IDs & keep all required rules, and tests a **temporary dummy category** (`event-planning.json` in an OS temp dir, deleted in `finally`) end-to-end through `loadFrameworks` → `buildAgentPrompt` → `validateAiOutput` → `analyzeSources` with zero AI or engine code changes.
- Created **`README.md`** covering local run, `AI_PROVIDER=fake` without Azure, adding a category via JSON, API contract, done vs left, team ownership from `PLAN.md`, and security/privacy rules.
- Audited all commits in `git log` for secrets and personal files (no `.env`, no API keys/secrets, no Desktop personal files committed).

## 2027-01-01 — Analysis Accuracy Fixes, Title Limit Alignment, Gym Fixture & `MAX_OUTPUT_TOKENS` Check

### Prompts used
- Fix BriefReady analysis accuracy without test-specific logic: (1) add rules 12–14 (not needed items, approximate figures, approver name) to `agent/instructions.txt`; (2) align project title limit across `agent/instructions.txt`, `agent/ai.ts`, and `shared/titles.ts`; (3) test-first fix in `agent/sample.ts` for negation (`"we do not need a mobile app"`), approximate budgets (`"around 60000 rupees"`), and `<Name> will approve the work`; (4) add FitZone Gym request as an invented test fixture and run it once against the live Foundry agent; (5) test whether a long multi-page request gets cut off by `MAX_OUTPUT_TOKENS` (800) and report before changing it. Run tests, typecheck, build, commit locally (no push), and stop.

### What was done (AI-assisted)
1. **Test-first reproduction (`test/sample.test.ts`):** Added 4 tests before editing any code → **0 pass, 4 fail** (confirmed negated `"mobile app"` leaked into `goal`, `"around 60000 rupees"` stayed `missing`, and `"Priya Nair will approve the work"` stayed `missing`).
2. **Added rules 12–14 to `agent/instructions.txt`** (not needed/excluded items, approximate/hedged figures as `"unclear"`, named approver as `"confirmed"`).
3. **Aligned title limits via single source of truth (`shared/titles.ts`):** Exported `PROJECT_TITLE_MIN_WORDS = 2`, `PROJECT_TITLE_MAX_WORDS = 5`, `PROJECT_TITLE_MAX_CHARS = 46`; updated `groundedTitle` and `agent/ai.ts` to use those constants (matching `agent/instructions.txt` verbatim). Added matching check in `test/instructions.test.ts`.
4. **Fixed `agent/sample.ts` & generic `approver` regex in `frameworks/technology.json`:**
   - Widened `negationBefore` window (40 chars) and verbs (`do not need a`, `don't want`, `will not include`, `without`, `exclude`, etc.).
   - Added approximate budget pattern (`around`/`about`/`roughly`/`approx`/`up to`/`under`/`over`/`maybe` + number) and tightened `approxHedge` so phrases like `"about AI"` stay `confirmed` (caught by `test/titles.test.ts` returning `"To Be Confirmed Blog Posts"`!).
   - Updated `technology.json` `approver.confirmed` regex generically for `<First> [Last]` + common approval verbs (`will approve the work`, `will give final approval`, `will sign off`, etc.).
5. **Live Foundry test 1 — FitZone Gym fixture (`briefready-analyst`, `estTokens=878`, `rejectedQuotes=[]`, `projectTitle="FitZone Gym Booking Website"`, `securityTriggered=true`):**
   - `constraints` captured `"We do not need a mobile app right now"` (did not pollute `goal`/`features`).
   - `approver` captured `"Neha Kapoor"` (`confirmed`).
   - `users` captured `"members"` (noun only).
   - **Real agent quality observations (no code hacks added):** live agent still returned `status: "confirmed"` for `"around 60000 rupees"` (budget) and `"modern and simple"` (style), and missed duplicating `"Razorpay"` under `integrations` (placed under `features` only).
6. **Live Foundry test 2 — Long 5-page request truncation check (`MAX_OUTPUT_TOKENS = 800`, NOT changed yet):**
   - Input: 4,319 chars (`promptChars=6,121`, `input_tokens=2,014`).
   - Result: **`responseStatus: "incomplete"`**, **`incompleteDetails: { reason: "max_output_tokens" }`**, **`output_tokens: 800`**, `outputChars: 3,346`, `endsWithBrace: false`, **`validJson: false`** (`Unterminated string in JSON at position 3346`).
   - **Recommendation:** raise `MAX_OUTPUT_TOKENS` (e.g., `2000`–`2500`) and check `incomplete_details.reason === "max_output_tokens"` before retrying so truncated responses don't waste a second doomed call.
7. **Note on pre-existing test failures:** `test/projects-forms.test.ts` had 2 pre-existing env-sensitive failures (`actual: 'supabase', expected: 'local'`) because local `.env` enables Supabase; untouched here.

## 2027-01-01 — Deployment Security Hardening (Quick Mode + Saved Mode / Supabase)

### Prompts used
- Make BriefReady safe to deploy (tests first), keeping both Quick mode (no sign-in, nothing stored) and Saved mode (Supabase Google/email sign-in). Keep `/api/analyze` and `/api/upload` open without login, add per-IP limits + global daily AI cap + Render proxy IP handling, disable `/api/auth/local` in production and refuse to start without Supabase config, check Quick-mode storage (`frontend/src/draft.ts` and `PENDING_SAVE_KEY` redirect stash), verify `SUPABASE_SERVICE_ROLE_KEY` never reaches frontend and RLS protects user projects, and update `PLAN.md`/`README.md` for dual modes + Supabase. Run tests, typecheck, build, commit locally (no push), and stop.

### What was done (AI-assisted)
1. **Wrote `test/security.test.ts` first** (failed initially because `assertProductionConfig` didn't exist yet).
2. **Added `backend/rateLimit.ts`** (bounded in-memory fixed-window limiter, `Retry-After` headers, clear `429` messages, env overrides):
   - `/api/analyze`: anon 6/min & 25/day per IP; verified signed-in 15/min & 80/day per user; global `AI_DAILY_CAP` (300/UTC day). Applied *after* basic input validation.
   - `/api/upload`: anon 10/min per IP; verified signed-in 20/min per user.
   - `/api/public/forms/:token/submit`: 10/min per IP.
3. **Hardened Render proxy & production startup (`backend/index.ts`, `backend/config.ts`, `backend/auth.ts`, `backend/routes/auth.ts`):**
   - Set `app.set("trust proxy", 1)` so spoofed leftmost `X-Forwarded-For` headers cannot bypass per-IP limits.
   - Added `isProduction()` and `assertProductionConfig()` — refuses to start in production without `SUPABASE_URL` and `SUPABASE_ANON_KEY`.
   - Explicitly disabled `POST /api/auth/local`, `issueLocalSession()`, and `verifyLocalToken()` when `NODE_ENV=production`.
   - Added `optionalAuthUser(req)` so higher signed-in limits require a server-verified token (fake Bearer tokens stay on anonymous limits).
4. **Fixed Supabase RLS bypass (`backend/store.ts`):**
   - Found that `SupabaseStore.ownerClient()` used `SUPABASE_SERVICE_ROLE_KEY` whenever present, bypassing RLS for signed-in user requests.
   - Changed `ownerClient()` to **always** use `this.anonKey` + `Authorization: Bearer ${token}` so Postgres RLS (`auth.uid() = user_id`) enforces isolation on all 4 tables (`projects`, `project_forms`, `form_submissions`, `notifications`). Reserved `serviceClient()` strictly for unauthenticated public client form routes.
5. **Quick-mode storage audit (reported without changing `App.tsx`):**
   - `frontend/src/draft.ts`: clean (zero storage calls).
   - Quick mode backend routes: write no DB rows, no `data/` files, no request/file logs.
   - `localStorage`: only `briefready-theme` (`"dark"` / `"light"`).
   - `sessionStorage`: found `LOCAL_AUTH_KEY` (local demo auth token only) and **`PENDING_SAVE_KEY`** (`frontend/src/App.tsx` lines 276, 278, 444) — only written right before a **Google OAuth redirect** so a brief survives the redirect (15-min expiry, immediately removed on restore). Left untouched per instruction to report before changing.
6. **Updated `PLAN.md` and `README.md`** to describe Quick mode, Saved mode, Supabase (instead of Azure SQL), rate limits, production guards, and RLS isolation.

## 2027-01-01 — Pre-Deployment Security Hardening Pass

### Prompts used
- Full pre-deployment security hardening pass (tests first), keeping Quick mode & Saved mode working, keeping `PENDING_SAVE_KEY` as-is: route/static/WS inventory, sensitive-path & traversal probe, minimal `/api/config` & `/api/frameworks`, public form token entropy & scoping, HSTS/CSP/error-handling/no-CORS/no-source-maps, XSS check, `dist/` & git history secret scan, `npm audit`, and making the 2 `test/projects-forms.test.ts` tests independent of local `.env`. Commit locally, do not push or deploy.

### What was done (AI-assisted)
1. **Wrote `test/hardening.test.ts` first** → **2 passed, 5 failed** (caught every real gap below).
2. **Stripped internal regexes from `GET /api/frameworks`** (`backend/index.ts`) — returns only `{ id, stage, label, priority, question }` per field (no `confirmed`, `unclear`, `condition`, `detection`, `security`, or `workflow`).
3. **Blocked sensitive paths, dotfiles, traversal, and `.map` files** (`backend/index.ts`) — explicit middleware returns JSON `404` for dotfiles, `..`, `*.map`, `/server`, `/backend`, `/agent`, `/shared`, `/data`, `/supabase`, `/frameworks`, `/node_modules`, `/test`, `/package.json`, `/package-lock.json`, `/tsconfig.json`, `BUILD_LOG.md`, `PLAN.md`, `README.md`; SPA fallback ignores paths containing `.` in the final segment; `express.static` uses `{ dotfiles: "deny" }`.
4. **Added security headers & clean JSON error handlers** (`backend/index.ts`, `frontend/vite.config.ts`):
   - Added `Strict-Transport-Security: max-age=31536000; includeSubDomains` (production), `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Opener-Policy: same-origin` alongside existing `nosniff`, `DENY`, `no-referrer`, CSP, and no open CORS.
   - Added explicit JSON `400`/`413` body-parser error handler and final `500` error handler (no HTML error pages or stack traces).
   - Explicitly set `sourcemap: false` in `frontend/vite.config.ts`.
5. **Upgraded public form share tokens** (`backend/routes/projects.ts`) from `randomBytes(12)` (96-bit / 16 chars) to **`randomBytes(32)` (256-bit / 43 chars)**. Verified tokens are not listable, revocable (`isActive: false` → `410`, `regenerateLink: true` → old link `404`), and expose only form fields + `projectTitle` + `clientName`.
6. **Made `test/projects-forms.test.ts` independent of local `.env`** (clears `SUPABASE_*` inside `withTempServer` and restores in `finally`).
7. **Ran `npm.cmd audit` (read-only):** `found 0 vulnerabilities`.
8. **Scanned source & built `dist/`:** zero `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function`/WebSockets/open CORS/`.map`/secrets.
9. **Kept `PENDING_SAVE_KEY` untouched** in `frontend/src/App.tsx`.

## 2027-01-01 — Follow-Ups: `MAX_OUTPUT_TOKENS` 2400, Incomplete Check, Public Form Expiry

### Prompts used
- Do all relevant follow-ups and report changes without pushing to GitHub yet: raise `MAX_OUTPUT_TOKENS` to 2400 and handle `incomplete_details` truncation cleanly without wasting retries, and add optional `expires_at` (30-day default) to public form links with SQL migration.

### What was done (AI-assisted)
1. **Wrote failing tests first** in `test/ai.test.ts` and `test/hardening.test.ts` → **14 passed, 3 failed** as expected.
2. **Raised `MAX_OUTPUT_TOKENS` (`800` → `2400`) & truncation check (`agent/ai.ts`):**
   - Updated `FoundryInvoker` to return `{ text, incompleteReason }` (keeping plain `string` backwards-compatible).
   - When `response.status === "incomplete"` and `incomplete_details.reason === "max_output_tokens"`, `runFoundryAgent` stops immediately (**no wasted 2nd retry**) and throws `AiError` (`422`, `AI_OUTPUT_TRUNCATED`) with a clear user message.
3. **Added 30-day default `expiresAt` to public form links:**
   - Added `expiresAt?: string | null` on `ProjectForm` (`backend/types.ts`).
   - `backend/routes/projects.ts` defaults `expiresAt` to 30 days on create/regenerate and accepts explicit ISO timestamp or `null`.
   - `backend/routes/publicForms.ts` and `backend/store.ts` return `410 FORM_EXPIRED` on both `GET` and `POST /submit` once expired.
   - `supabase/schema.sql` includes `expires_at timestamptz` plus an idempotent `alter table public.project_forms add column if not exists expires_at timestamptz;` for existing Supabase databases.
   - Did **not** push to GitHub.
















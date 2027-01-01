# BriefReady

**Turning vague client requests into clear, actionable project briefs — and briefs that update themselves.**

Built by **Team Codetrix** · React 19 · Vite 6 · TypeScript · Node.js · Express 5 · Microsoft Foundry · Supabase

[Live Demo (Render)](https://briefready-tz7i.onrender.com) · [Problem Statement](#problem-statement) · [How It Works](#how-it-works) · [Setup Locally](#setup-locally) · [Deployment](#deployment-on-render) · [API Reference](#api-reference)

---

## Live Demo

**[https://briefready-tz7i.onrender.com](https://briefready-tz7i.onrender.com)**

Try **Quick Brief** instantly with no login required, or sign in with Google to unlock saved **Projects**, shareable **Client Forms**, automatic brief updates, and **Notifications**.

---

## Problem Statement

Freelancers, agencies, and small teams rarely receive clean project specifications. Instead, client requests arrive as scattered chats, vague emails, PDFs, slide decks, or voice-note transcripts like:

> *"I need a modern website for my business with a limited budget."*

Before any real work can begin, teams get stuck in the same cycle:

- **Critical details are missing** — deadlines, exact budgets, deliverables, approvals, and technical access go unstated.
- **Ambiguity causes scope creep** — words like *"modern"*, *"simple"*, or *"more leads"* mean different things to different people.
- **Endless follow-ups waste time** — freelancers manually list questions, copy answers from emails back into docs, and risk losing track of what changed.
- **Generic summarizers invent facts** — a raw AI summary hides what is actually confirmed versus assumed or still missing.

---

## Project Explanation

**BriefReady** bridges the gap between what a client *says* and what a team *needs to know*.

Drop in raw text, emails, PDFs, Word documents, PowerPoint decks, folders, or ZIP archives. BriefReady masks detected personal details, identifies **one or more project categories** from five domain playbooks, checks every extracted claim word-for-word against the source text, and produces:

- A **structured, editable brief** separating **Confirmed**, **Unclear**, and **Missing** requirements — plus conflicting dates/budgets.
- A **smart, non-generic project title** extracted from the brief (or synthesized from concrete deliverables instead of generic labels).
- A **deliverables checklist** you can tick off as work progresses.
- **Prioritized client questions** (`P1` blocks work, `P2` affects time or cost, `P3` can wait).
- **Client-ready tabular exports** in **PDF** and **Word (`.docx`)** featuring a 4-column specification table (`Specification | Confirmed | To be confirmed | Missing`), a 5-stat KPI strip, grouped open questions, and a sign-off block.

### Two Modes: Quick Brief vs. Projects

| Feature | Quick Brief (No Login) | Projects Mode (Google Sign-In) |
| --- | --- | --- |
| Sign-in required | **No** — works like iLovePDF | Yes — Supabase Google OAuth (or local preview sign-in) |
| Data persistence | **Stateless** — stays in the browser tab and clears on refresh | **Saved** in Supabase Postgres with Row Level Security (or local JSON fallback) |
| One brief per workspace | Single analysis session | One dedicated client request & full update timeline per project |
| Follow-up client info | Re-analyze manually | **Add client update** modal merges new emails or files into the brief |
| Shareable Client Forms | Not saved | **Generate form** from Questions, customize, publish & share `/form/:token` |
| Auto-updating brief & alerts | — | Client replies update mapped fields (`Updated from client`) & trigger **Notifications** |
| PDF & Word (`.docx`) export | Included | Included |

---

## Standout Feature: The Brief That Updates Itself

> *What if every unanswered question could turn into a confirmed project requirement automatically?*

Inside any saved Project, BriefReady converts AI-generated clarification questions into an interactive, shareable questionnaire:

1. **AI-Powered Form Generation** — Turn missing and unclear requirements into a tailored client form directly from the **Questions** tab. Edit, add, delete, reorder, change field types, and preview before publishing.
2. **One-Link Client Collaboration** — Send a unique `/form/<token>` link. Clients answer straight from their browser with **no login required**. Pause or regenerate links at any time.
3. **Automatic Brief Updates** — Submitted answers automatically update the mapped fields in the existing project draft — eliminating manual copy-pasting.
4. **Transparent Change Tracking** — Every client-provided change is visually tagged and recorded in the project timeline so you always know what changed and where it came from.
5. **Instant Notifications** — The freelancer receives an in-app notification summarizing each submission and which fields were updated.

```text
Identify Gaps → Generate Form → Collect Responses → Update Brief → Notify Freelancer
```

---

## Key Features

- **Multi-format document ingestion** — Paste text or upload PDF, DOCX, DOC, PPTX, PPT, TXT, folders, or ZIP archives (up to 20 files / 20 MiB per upload). Preview extracted text and exclude individual passages before running AI analysis.
- **Privacy-first masking & isolation** — Worker-thread extraction, heuristic PII masking (emails and phone numbers) before AI calls, numbered source labels in prompts, Microsoft Foundry calls with `store: false`, and Supabase RLS isolating each user's projects and notifications.
- **Multi-category routing & conditional playbooks** — Handles mixed requests (e.g., *logo + booking website* or *video editing* with incidental logo mentions) across five ordered JSON frameworks. Passive mentions and explicit exclusions (like *"filming completed"* or *"no subtitles"*) suppress irrelevant questions.
- **Verbatim quote verification & conflict detection** — Every extracted quote is checked word-for-word against the masked source text. Distinct deadlines or budgets in the same category are automatically flagged as unclear for review.
- **Smart project & form naming** — Detects explicit titles (`Client Brief:`, `Project Name:`, headings), rejects generic category-only names, falls back to deliverable-based names, and prevents duplicate project title collisions.
- **Editable workspace & dual themes** — Light-first editorial workspace with a persistent dark mode toggle, inline brief/question editing, source quote highlighting, and saved project timelines.
- **Tabular PDF & Word (`.docx`) export** — Generates polished client-facing documents with a 4-column specification table (`Specification | Confirmed | To be confirmed | Missing`), KPI summary strip, grouped open questions, and sign-off section.

---

## How It Works

```mermaid
flowchart TD
  A[Client request: text, files, folder, or ZIP] --> B{Files included?}
  B -->|Yes| C[Worker thread extracts text & passage labels]
  B -->|No| D[Validate input & mask PII]
  C --> D
  D --> E{Manual category?}
  E -->|Yes| F[Use selected categories]
  E -->|No| G[Detect categories & ignore incidental mentions]
  G -->|No match| H[Prompt user to choose category]
  H --> F
  G -->|Matches| I[Scope passages per category]
  F --> I
  I --> J[Activate ordered stages & conditional fields]
  J --> K[Extract evidence in bounded batches]
  K --> L[Verify quotes word-for-word & flag conflicts]
  L --> M[Generate smart title, brief, checklist & P1–P3 questions]
  M --> N[Quick Brief: edit & export PDF/DOCX]
  M --> O[Projects: save, share client form, auto-update & notify]
```

### Category Workflows

Each workflow lives as an editable JSON playbook in [`frameworks/`](frameworks/):

| Category | Definition | What it covers |
| --- | --- | --- |
| **Technology** | [`technology.json`](frameworks/technology.json) | Websites, apps, booking systems, dashboards, software — Communication, Requirements, Design, Construction, Testing, Deployment. Sensitive flows (login, payments, customer data) trigger a `P1` security question. |
| **Creative & Design** | [`creative-design.json`](frameworks/creative-design.json) | Logos, branding, packaging, print, illustrations — Communication, Requirements, Concept & moodboard, Design, Revisions, Final handoff. Skips print dimensions for logo-only work. |
| **Marketing** | [`marketing.json`](frameworks/marketing.json) | Campaigns, ads, lead generation, social media — Communication, Goals & audience, Strategy & channels, Content creation, Launch, Tracking & reporting. |
| **Media & Production** | [`media-production.json`](frameworks/media-production.json) | Videos, reels, shoots, editing, podcasts, animation — Requirements, Footage, Edit, Subtitles, Review, Delivery. Skips shoot logistics when editing supplied footage and skips captions when excluded. |
| **Writing & Content** | [`writing-content.json`](frameworks/writing-content.json) | Articles, blogs, scripts, website copy, newsletters — Requirements, Research, Outline, Draft, Revisions, Delivery. Website copy alone does not trigger development fields. |

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 6, TypeScript 5.8, custom CSS, DM Sans & Newsreader (`@fontsource-variable`), Lucide React |
| **Document Export** | `pdfmake` (PDF), `docx` (Word `.docx`) — lazy-loaded on export |
| **File Extraction** | Node `worker_threads`, `pdfjs-dist`, `word-extractor`, `yauzl`, `cfb`, `saxes`, `multer` |
| **Backend** | Node.js (24–26), Express 5, TypeScript, `dotenv` |
| **AI Analysis** | Microsoft Foundry via `@azure/ai-projects` & `@azure/identity` (`store: false`) + local offline Sample Mode analyzer |
| **Auth & Database** | Supabase (`@supabase/supabase-js`) — Google OAuth, Postgres & Row Level Security (plus local JSON fallback store) |
| **Testing** | Node built-in test runner (`node --test`) across 10 offline test suites |
| **Hosting** | Render ([briefready-tz7i.onrender.com](https://briefready-tz7i.onrender.com)) |

---

## Setup Locally

### Prerequisites

- **Node.js 24–26** with npm (pinned to `26.15.1` in [`.node-version`](.node-version)).
- On Windows PowerShell, use `npm.cmd` if execution policy blocks `npm.ps1`.

### 1. Clone and install

```bash
git clone https://github.com/shub1504/BriefReady.git
cd BriefReady
npm ci
```

### 2. Run in Sample Mode (fastest — zero API keys needed)

Use the built-in local rule-based analyzer with zero Azure or Supabase credentials required.

**Windows PowerShell:**

```powershell
$env:AI_PROVIDER = "fake"
npm.cmd run build
npm.cmd start
```

**macOS / Linux:**

```bash
export AI_PROVIDER=fake
npm run build
npm start
```

Open **[http://localhost:3001](http://localhost:3001)**. Look for the **Sample mode** badge in the header.

> **Try this sample request:**
>
> *Design a logo in SVG within 2 weeks. Build a booking website where customers can book appointments and pay online within 5 weeks.*
>
> Expect **Creative & Design** and **Technology** separated with distinct deadlines, a `P1` customer data protection question, and an editable draft ready for PDF/Word export.

### 3. Enable Microsoft Foundry AI (live extraction)

1. Copy [`.env.example`](.env.example) to `.env` in the repository root.
2. Set:
   ```env
   FOUNDRY_PROJECT_ENDPOINT=https://<your-foundry-endpoint>
   FOUNDRY_AGENT_NAME=briefready-analyst
   ```
3. Authenticate using `az login` (uses `DefaultAzureCredential`), **or** set `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, and `AZURE_CLIENT_SECRET` for a service principal.
4. Remove any `AI_PROVIDER=fake` override from your shell and `.env` (PowerShell: `Remove-Item Env:AI_PROVIDER -ErrorAction SilentlyContinue`), then rebuild and start.
5. Keep your remote Foundry agent prompt aligned with [`agent/instructions.txt`](agent/instructions.txt) (editing the local file does not publish it automatically).

> Longer multi-category documents may issue several sequential, billable Foundry requests. All calls pass `store: false` and retry once on malformed JSON output.

### 4. Enable Supabase (Auth, Projects, Forms & Notifications)

Without Supabase env vars, BriefReady automatically falls back to a local JSON store (`data/briefready-store.json`) and a local preview sign-in for offline testing. To connect real Supabase Auth and Postgres:

1. Create a Supabase project and run [`supabase/schema.sql`](supabase/schema.sql) in **SQL Editor**. This creates:
   - `projects`, `project_forms`, `form_submissions`, and `notifications`
   - Row Level Security (RLS) policies scoped to `auth.uid()`
   - Required Postgres `GRANT` statements for `authenticated` and `service_role`
2. In **Authentication → Providers**, enable **Google** and configure your OAuth client ID/secret.
3. In **Authentication → URL Configuration**, add your Site URL and Redirect URLs (e.g. `http://localhost:5173`, `http://localhost:3001`, and your Render URL).
4. Add these variables to `.env`:
   ```env
   SUPABASE_URL=https://<project-ref>.supabase.co
   SUPABASE_ANON_KEY=<your-publishable-or-anon-key>
   SUPABASE_SERVICE_ROLE_KEY=<your-secret-or-service-role-key>
   ```
   > **Note:** `SUPABASE_URL` must be the `https://` Project URL (not the `postgresql://` connection string), and `SUPABASE_SERVICE_ROLE_KEY` is required on the backend only so anonymous client form submissions can update the project and create owner notifications. Never commit `.env`.

### 5. Local development (hot reload)

Run the backend API and Vite dev server in two terminals:

```powershell
# Terminal 1 (API on :3001)
$env:AI_PROVIDER = "fake"   # omit to use Microsoft Foundry
npm.cmd run dev:server

# Terminal 2 (Vite UI on :5173, proxies /api to :3001)
npm.cmd run dev
```

Open **[http://localhost:5173](http://localhost:5173)**.

### 6. Typecheck, test, and build

```bash
npm run typecheck
npm test
npm run build
```

Tests run fully offline using sample inputs and mocked Foundry responses.

---

## Deployment on Render

The live deployment runs at **[https://briefready-tz7i.onrender.com](https://briefready-tz7i.onrender.com)**.

| Setting | Value |
| --- | --- |
| **Runtime** | Node.js (pinned via [`.node-version`](.node-version) → `26.15.1`) |
| **Build Command** | `npm ci && npm run build` |
| **Start Command** | `npm start` |
| **Health Check Path** | `/api/health` |

Set the following environment variables in Render (**Environment** tab):

- **AI Mode:** `FOUNDRY_PROJECT_ENDPOINT`, `FOUNDRY_AGENT_NAME`, plus `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET` (or set `AI_PROVIDER=fake` for demo-only mode).
- **Auth & Persistence:** `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (optional — omit for local JSON fallback on ephemeral disk).

Express serves both the compiled React frontend (`dist/`) and the same-origin `/api/*` endpoints from a single Render web service, with security headers and a Content-Security-Policy derived automatically from `SUPABASE_URL`.

---

## Document Limits

| Input / Limit | Current Behavior |
| --- | --- |
| **PDF** | Selectable text with page references, up to 250 pages (scanned PDFs need external OCR). |
| **DOCX / DOC** | Word body text (paragraph references for DOCX). Legacy `.doc` support is best effort. |
| **PPTX / PPT** | Slide text in presentation order where available. |
| **TXT** | UTF-8 plain text. |
| **Folder / ZIP** | Relative paths preserve duplicate filenames; up to 20 files per ZIP. No nested/encrypted archives. |
| **Upload budget** | 20 files, 12 MiB per file, 20 MiB total, 30s worker timeout, 40 MiB archive expansion budget. |
| **Preview budget** | Up to 100 documents and 500,000 characters. |
| **Analysis budget** | Pasted text up to 10,000 characters; document mode up to 300 selected passages / 100,000 characters. |

---

## API Reference

| Method & Endpoint | Auth | Purpose |
| --- | --- | --- |
| `GET /api/health` | Public | Health check (`{"ok":true}`). |
| `GET /api/config` | Public | Returns `aiMode`, `authMode` (`supabase` / `local`), and public Supabase client settings. |
| `GET /api/frameworks` | Public | Returns category IDs, labels, field definitions, and `aiMode`. |
| `POST /api/upload` | Public | Multipart form (`files`) returning extracted `documents[]`, passage labels, and warnings. |
| `POST /api/analyze` | Public | Analyzes pasted text or document passages; returns `projectTitle`, `workflows`, `brief`, `checklist`, `questions`, `rejectedQuotes`, `maskedSources`, and metadata. |
| `GET /api/auth/me` | Required | Returns the currently authenticated user. |
| `POST /api/auth/local` | Local mode | Issues a local preview session when Supabase env vars are not configured. |
| `GET /api/projects` | Required | Lists saved projects owned by the current user. |
| `POST /api/projects` | Required | Saves an analyzed brief as a new project. |
| `GET / PATCH / DELETE /api/projects/:id` | Required | Reads, updates (edits/checklist/title), or deletes a project. |
| `POST /api/projects/:id/update-info` | Required | Merges follow-up client text or uploaded documents into a saved project. |
| `POST /api/projects/:id/forms` | Required | Creates, customizes, toggles, or regenerates a project's shareable client form. |
| `GET /api/public/forms/:token` | Public | Loads an active client questionnaire link (no login required). |
| `POST /api/public/forms/:token/submit` | Public | Submits client answers, updates mapped project fields, and notifies the owner. |
| `GET /api/notifications` | Required | Lists notifications and unread count. |
| `PATCH /api/notifications/:id/read` | Required | Marks one notification as read. |
| `POST /api/notifications/read-all` | Required | Marks all notifications as read. |

---

## Repository Structure

```text
BriefReady/
├── agent/              # Microsoft Foundry adapter, local Sample Mode analyzer, prompt & file extractors
├── backend/            # Express 5 API, privacy masking, workflows, batching, store & auth
│   └── routes/         # analyze, auth, notifications, projects, publicForms, upload
├── frameworks/         # Five editable JSON category playbooks
├── frontend/           # React 19 + Vite 6 UI, custom CSS, SVG artwork, PDF & DOCX exporters
│   └── src/components/ # SourcePanel, BriefView, FormBuilder, PublicFormPage, ProjectsView, etc.
├── shared/             # Smart project & form naming rules shared by frontend and backend
├── supabase/           # Postgres schema, RLS policies, and required table GRANTs
└── test/               # 10 offline Node test suites
```

---

## Adding a Category Framework

Add a JSON file in [`frameworks/`](frameworks/) with a unique `category`, `label`, `detection` pattern (plus optional `ignore` regexes), ordered `workflow` stages, and `fields` (supporting optional `condition.pattern`, `condition.exclude`, `confirmed`, `unclear`, and `security` rules).

The loader validates definitions at startup. Add matching tests in [`test/`](test/) covering typical prompts, negative examples, mixed categories, conflicts, and missing fields.

---

## Team Codetrix

| Member | Focus Area |
| --- | --- |
| **Shubhangi Sharan** | Agent integration, backend baseline, and Technology framework |
| **Aryan Yadav** | Backend API, analysis engine, Writing & Media frameworks |
| **Muskan Sharma** | Frontend UI, Creative & Design and Marketing frameworks |

See [`PLAN.md`](PLAN.md) for earlier architecture notes and [`BUILD_LOG.md`](BUILD_LOG.md) for build history.

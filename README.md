# BriefReady

**Team Codetrix** · React, Vite, TypeScript, Node.js and Express

BriefReady turns a client message or a folder of project documents into an editable brief, a checklist and questions to ask the client. Each category has its own collection stages. A website and a video in the same request can have separate requirements, evidence and deadlines.

[Run locally](#run-locally) · [Use the workspace](#use-the-workspace) · [Category workflows](#category-workflows) · [Document limits](#document-limits) · [API](#api) · [Development](#development)

## Run locally

Run commands from the repository root. Use Node.js 24–26 with npm. The repository pins Node 26.15.1 in [.node-version](.node-version). On Windows, use `npm.cmd` if PowerShell blocks `npm.ps1`.

### Sample mode

No subscription, credentials or environment file is needed. Set the provider explicitly if a local `.env` already contains Foundry settings.

```powershell
npm.cmd ci
$env:AI_PROVIDER = "fake"
npm.cmd run build
npm.cmd start
```

Open [localhost:3001](http://localhost:3001). The **Sample mode** badge identifies the local rule-based analyzer. For a second preview, set `$env:PORT = "3002"` before starting. On macOS or Linux use `npm` and `export AI_PROVIDER=fake`.

**Try this request**

> Design a logo in SVG within 2 weeks. Build a booking website where customers can book appointments and pay online within 5 weeks.

Expect **Creative & Design** and **Technology**. Expand each category on the overview and check the two deadlines. The website should also prompt a question about protecting customer data. Try editing the goal in the draft and opening **Export brief** to see how your edit appears.

### Microsoft Foundry mode

1. Use an account with permission to invoke the existing project agent. If a teammate owns the project, ask them to grant project access to your own identity.
2. Start from [.env.example](.env.example) if you do not have a root `.env`. Set `FOUNDRY_PROJECT_ENDPOINT` and `FOUNDRY_AGENT_NAME`. The existing agent is named `briefready-analyst`.
3. For local Azure CLI authentication, sign in with `az login` in the appropriate tenant. The backend uses `DefaultAzureCredential`. The optional tenant, client and secret variables in the template support an authorized service identity.
4. Remove the sample override from both the environment and `.env`. In PowerShell, run `Remove-Item Env:AI_PROVIDER -ErrorAction SilentlyContinue`. Restart the backend.
5. Try a small, non-sensitive example. The Foundry badge reflects configuration. A successful analysis confirms access. If either project setting is empty, the app uses sample mode.

The live adapter sends masked passages and the relevant field definitions using the Azure AI Projects SDK. It uses `store: false` and allows one retry for malformed model output. Authentication errors and rate limits surface to the user. Longer documents and multiple categories can require several sequential, billable requests. Keep the remote prompt aligned with [agent/instructions.txt](agent/instructions.txt). Editing the local file does not publish it.

### Saved mode — Supabase (Projects, Client Forms & Notifications)

**Quick mode** works without any database or login (`POST /api/analyze` and `POST /api/upload` stay open, nothing is stored on the server, and refreshing clears the brief). *(Note: clicking Google sign-in from a Quick-mode brief temporarily stashes that draft in `sessionStorage` under `PENDING_SAVE_KEY` for up to 15 minutes solely to survive the OAuth redirect, then deletes it immediately.)*

To enable **Saved mode** (Google or email sign-in via Supabase Auth, persistent **Projects**, shareable **Client Forms**, and **Notifications**):

1. Create a Supabase project and open **SQL Editor**. Run [supabase/schema.sql](supabase/schema.sql) to create `projects`, `project_forms`, `form_submissions`, and `notifications` with Row Level Security policies.
2. In your Supabase Dashboard under **Authentication -> Providers**, enable **Google** (and Email if desired) and add your redirect URLs (e.g. `http://localhost:5173`, `http://localhost:3001`, and your Render URL).
3. Add these variables to your root `.env` (see [.env.example](.env.example)):
   - `SUPABASE_URL` (required in production)
   - `SUPABASE_ANON_KEY` (required in production; enforces Row Level Security for signed-in user requests)
   - `SUPABASE_SERVICE_ROLE_KEY` (**server-only**, never exposed to the frontend; used strictly for unauthenticated public client form routes)
4. Outside production, when those Supabase variables are omitted, BriefReady provides a **developer-only fallback** (`POST /api/auth/local` and `data/briefready-store.json`) for offline testing. **In production (`NODE_ENV=production`), the server refuses to start without `SUPABASE_URL` and `SUPABASE_ANON_KEY`, and `/api/auth/local` is always disabled.**

### Deployment safety & rate limits (Render)

Quick mode endpoints stay open without sign-in and are protected by bounded in-memory rate limits in [backend/rateLimit.ts](backend/rateLimit.ts) (`app.set("trust proxy", 1)` trusts Render's single reverse proxy so spoofed leftmost `X-Forwarded-For` headers cannot bypass limits; in-memory counters reset on restart/sleep):

| Endpoint | Anonymous (Quick mode) | Signed-in (server-verified JWT) | Global cap |
| --- | --- | --- | --- |
| `POST /api/analyze` | **6/min & 25/day** per IP | **15/min & 80/day** per user | **300 AI calls/UTC day** (`AI_DAILY_CAP`) |
| `POST /api/upload` | **10/min** per IP | **20/min** per user | Max 2 concurrent worker threads |
| `POST /api/public/forms/:token/submit` | **10/min** per IP | **10/min** per IP | — |

Exceeding a limit returns HTTP `429` with a clear message and a `Retry-After` header. All limits can be tuned with env vars (`ANALYZE_ANON_PER_MIN`, `ANALYZE_ANON_PER_DAY`, `ANALYZE_AUTH_PER_MIN`, `ANALYZE_AUTH_PER_DAY`, `AI_DAILY_CAP`, `UPLOAD_ANON_PER_MIN`, `UPLOAD_AUTH_PER_MIN`, `FORM_SUBMIT_PER_MIN`).

## Use the workspace

1. **Quick Brief (No account needed).** Paste an email or chat, choose an example, or use **Add files**, **Add folder** or drag and drop. Expand filenames to preview and include or exclude individual passages. Keep **Auto-detect category** or choose categories manually, then generate the brief. Quick Brief data stays only in your browser tab and is cleared on refresh—export PDF or Word before closing, or click **Save to Projects**.
2. **Review the overview and draft.** Analysis suggests a short project title such as *Bakery Booking Website*. A new form uses the same name, for example *Bakery Booking Website Questions*. You can edit both titles. Existing titles are preserved when clients send updates. Inspect coverage and stage progress, filter by status, edit any brief field, and click any source quote to view it highlighted in the masked source text.
3. **Track and clarify.** Tick off checklist items and monitor progress. Edit prioritized questions (P1 blocks work, P2 affects time/cost, P3 can wait) or copy them.
4. **Projects (Login required).** Sign in with Google (via Supabase) to save briefs into **Projects**. Each project stores one client request's full brief, edits, checklist, sources, and update timeline. Use **Add client update** inside any project to paste follow-up emails or files and merge new info into the brief.
5. **Client Forms & Notifications.** Inside a saved project's **Questions** tab, click **Generate form** to customize, reorder, add, or delete questions, preview the form, and share the `/form/<token>` link with your client. When the client submits the form, BriefReady automatically updates the mapped project brief fields and notifies you in the **Notifications** tab.
6. **Export.** Open **Export brief**, review the client copy and choose **Download PDF** or **Word (.docx)**.

The responsive interface defaults to a clean light workspace with a dark theme toggle stored in browser preferences.

## Category workflows

```mermaid
flowchart TD
  A[Client request] --> B{Files included?}
  B -->|Yes| C[Extract text and review passages]
  B -->|No| D[Validate and mask selected input]
  C --> D
  D --> E{Manual selection?}
  E -->|Yes| F[Use selected categories]
  E -->|No| G[Detect categories across sources]
  G -->|No match| H[Ask user to choose a category]
  H --> F
  G -->|Matches| I[Scope passages by category]
  F --> I
  I --> J[Activate stages and conditional fields]
  J --> K[Extract evidence in batches for each category]
  K --> L[Verify quotes and reconcile conflicting details]
  L --> M[Build brief, checklist and prioritized questions]
  M --> N[Review, edit and export]
```

The following sections describe what each workflow collects in order. Each heading links to the JSON file that defines the workflow.

### [Technology](frameworks/technology.json)

Signals include websites, web or mobile apps, booking systems, dashboards and software.

1. **Communication** — goal, users and decision maker.
2. **Requirement analysis** — screens, features, constraints, deadline and budget.
3. **Design and modelling** — visual direction and brand references.
4. **Construction** — content ownership and integrations.
5. **Testing** — what must work before approval.
6. **Deployment** — hosting, domain and ongoing maintenance.

Sensitive functionality such as login, payments, uploads or customer data adds a P1 access and protection question.

### [Creative & Design](frameworks/creative-design.json)

Signals include logos, branding, packaging, print materials and illustrations.

1. **Communication** — brand, tagline and audience.
2. **Requirements** — design items, deadline, budget and applicable physical or digital dimensions.
3. **Concept and moodboard** — visual references and palette.
4. **Design** — number of initial concepts.
5. **Feedback and revisions** — revision rounds and feedback owner.
6. **Final handoff** — output formats and approval criteria.

A logo-only request can skip production dimensions. Packaging, print and explicit size requirements activate them.

### [Marketing](frameworks/marketing.json)

Signals include campaigns, promotion, advertising, lead generation and social media management.

1. **Communication** — offer, product or service.
2. **Goals and audience** — measurable success, target audience and location.
3. **Strategy and channels** — platforms, total spend and paid or organic approach.
4. **Content creation** — who supplies copy, visuals and offers.
5. **Campaign launch** — start and end dates, approval and applicable account access.
6. **Tracking and reporting** — reporting frequency.

Execution requests can activate account access. Strategy-only requests can skip it. A vague target such as “more leads” prompts a measurable follow-up.

### [Media & Production](frameworks/media-production.json)

Signals include videos, reels, shoots, podcasts, animation, footage and subtitles.

1. **Requirements** — medium, quantity, deadline and budget.
2. **Footage** — source material and, for shoots, location, dates and crew.
3. **Edit** — runtime and editing style.
4. **Subtitles** — language and burned-in text or a separate file, when requested.
5. **Review** — acceptance criteria.
6. **Delivery** — platform or aspect ratio.

Editing supplied footage can skip shoot logistics. Explicit exclusions such as “no subtitles” suppress caption questions.

### [Writing & Content](frameworks/writing-content.json)

Signals include articles, blog posts, newsletters, scripts, website copy and product descriptions.

1. **Requirements** — format, quantity, budget and deadline.
2. **Research** — references and SEO keywords or research responsibility when applicable.
3. **Outline** — topic and audience.
4. **Draft** — length and tone.
5. **Revisions** — approval criteria and revision rounds.
6. **Delivery** — access, publishing schedule and owner when publication is in scope.

Writing for a website does not by itself imply website development or CMS access. Explicit publishing instructions activate delivery fields.

### How decisions are made

- Routing uses the masked text. Each framework defines detection patterns and optional phrases to ignore. Explicit selections take precedence. In live mode, if no local category matches, Foundry can suggest categories before extraction. An unmatched request returns an empty result and a manual category choice.
- Mixed requests use sentence and file context. Follow-up passages inherit the preceding matching category in the same document. Standalone untagged material and explicit project-wide constraints can be shared. Use separate sentences or files for different work and review the resulting assignments.
- Each active category has a separate extraction pass. Optional fields are filtered first. Empty stages disappear. The local analyzer recognizes a limited set of English phrases and labeled lines such as `Hosting: Azure` or `Tone: Conversational`. The Foundry prompt receives only the active category, fields and ordered stage goals during extraction.
- The server checks quotes against masked source text as whole words. Repeated matching evidence is deduplicated. Unknown fields and unverifiable quotes are rejected. Quote matching checks text presence, not semantic correctness. Review the evidence before sharing.
- **Confirmed** means a specific value has supporting evidence. **Unclear** means information is ambiguous, incomplete or potentially conflicting. Distinct deadline or budget values in the same category require review. **Missing** means no accepted evidence was found. The same field in two categories has separate identities, for example `technology:deadline` and `media-production:deadline`.
- **P1** blocks work. **P2** affects cost or timing. **P3** can wait. The server preserves collection order within each priority. Proposed edits stay separate from the original evidence.

## Document limits

| Input | Current behavior |
| --- | --- |
| PDF | Extract selectable text with page references, up to 250 pages. Scanned images need external OCR. |
| DOCX / DOC | Word body text, with paragraph references for DOCX. Legacy binary DOC support is best effort. |
| PPTX / PPT | Slide text in presentation order where available. Legacy PPT can include notes or older edits. Review the preview. |
| TXT | UTF-8 plain text. |
| Folder / ZIP | Relative paths distinguish similarly named files. A ZIP may contain up to 20 files. Nested or encrypted archives are unsupported. |
| One upload | 20 files, 12 MiB per file, 20 MiB total. Reader timeout 30 seconds, 40 MiB archive expansion budget. |
| Preview | Up to 100 documents and 500,000 characters. |
| Analysis | Pasted input up to 10,000 characters. Document mode up to 300 selected passages and 100,000 characters combined. Larger selections must be reduced. |

The server extracts file text in a worker and returns it for preview. The preview contains unmasked text. Excluding a passage keeps it out of subsequent analysis. Before agent calls, the backend masks detected email addresses and phone numbers, replaces source names with numbers in prompts and splits long input into bounded batches. Masking is heuristic and does not cover every kind of sensitive information. Remove secrets before uploading. No database stores raw files, text or results in the current app.

## API

The Express server serves the compiled UI and same-origin API. File processing and analysis are separate requests so the user can inspect the text first.

| Endpoint | Purpose |
| --- | --- |
| `GET /api/health` | Returns `{"ok":true}`. |
| `GET /api/config` | Returns runtime `aiMode`, `authMode` (`supabase` or `local`), and public Supabase client config. |
| `GET /api/frameworks` | Returns category IDs, labels, field definitions and `aiMode` (`fake-sample` or `foundry`). |
| `POST /api/upload` | Multipart form with repeated `files` entries. Returns `documents[]` with IDs, names, labeled text parts and optional warnings. |
| `POST /api/analyze` | Accepts selected sources, optional `categories` and optional `documents: true`. Returns a suggested `projectTitle` with the temporary analysis. Foundry can suggest it during extraction. Sample mode and older agents use local naming rules. |
| `GET /api/projects` | Authenticated list of saved projects owned by the signed-in user. |
| `POST /api/projects` | Authenticated creation of a saved project from analyzed brief state. |
| `GET / PATCH / DELETE /api/projects/:id` | Authenticated read, edit persistence, and deletion of a single project. |
| `POST /api/projects/:id/update-info` | Authenticated merge of follow-up client text or documents into an existing project brief. |
| `POST /api/projects/:id/forms` | Authenticated creation/customization of the project's client form from its Questions tab. |
| `GET /api/public/forms/:token` | Public read of an active client questionnaire link. |
| `POST /api/public/forms/:token/submit` | Public submission of client answers; auto-updates the linked project brief and creates an owner notification. |
| `GET /api/notifications` | Authenticated list of account notifications and unread count. |
| `PATCH /api/notifications/:id/read` & `POST /api/notifications/read-all` | Authenticated read status updates for notifications. |

Example analysis request

```json
{
  "sources": [
    { "id": "pasted-1", "name": "Client message", "text": "Edit three reels with English subtitles." }
  ]
}
```

Omit `categories` for automatic routing or pass an array such as `["media-production"]`. The response includes `workflows`, `categories`, `maskedSources`, `warnings`, `brief`, `checklist`, `questions`, `rejectedQuotes`, `updatedFields` and provider metadata. Each workflow identifies how it was chosen, the active stages, field keys, confirmation counts, blockers and next question key. Files and pasted text use the same evidence checks.

## Development

### Repository map

| Location | Responsibility |
| --- | --- |
| [frontend/](frontend/) | React 19, Vite, TypeScript, DM Sans, Lucide icons, responsive UI and original SVG artwork |
| [frontend/src/draft.ts](frontend/src/draft.ts) and [download.ts](frontend/src/download.ts) | Shared client copy, lazy-loaded PDF and Word generators |
| [backend/](backend/) | Express, request limits, privacy masking, validation, quote verification and question generation |
| [backend/workflows.ts](backend/workflows.ts) and [batches.ts](backend/batches.ts) | Detection, scope, conditional stages, batched extraction and workflow reports |
| [shared/](shared/) | Project and form naming rules used by the frontend and backend |
| [agent/](agent/) | Foundry adapter, local analyzer, prompt instructions and document readers |
| [frameworks/](frameworks/) | Five editable JSON workflows |
| [test/](test/) | Offline Node tests for routing, extraction, APIs, privacy, agent validation, exports and evidence handling |

The project shares a root `package.json`, lockfile and TypeScript configuration. Vite builds `dist/`. TypeScript compiles the backend and agent to `dist-server/`. Keep `frameworks/` available at runtime.

### Development commands

```powershell
# Terminal 1
$env:AI_PROVIDER = "fake"
npm.cmd run dev:server

# Terminal 2
npm.cmd run dev
```

Open [localhost:5173](http://localhost:5173). Vite proxies `/api` to port 3001. Stop any previous server on that port before starting a replacement. Restart the backend after changing JSON frameworks or environment settings.

```powershell
npm.cmd run typecheck
npm.cmd test
npm.cmd run build
```

Tests use local samples and mocked Foundry responses. Some tests open temporary localhost ports. Vite may warn about the size of the PDF generator and font chunks. They load on demand during PDF export.

### Add or change a category

Add a JSON file in `frameworks/`. Define a unique category ID, display label, detection rules, ordered stages and fields. Regular expressions use JSON escaping and case-insensitive matching. Use trusted, bounded patterns. For example, a minimal additional workflow could look like this.

```json
{
  "category": "event-planning",
  "label": "Event planning",
  "detection": { "pattern": "\\b(?:conference|event planning|workshop)\\b" },
  "workflow": [
    { "stage": "Logistics", "goal": "Agree on the venue." }
  ],
  "fields": [
    {
      "id": "venue",
      "stage": "Logistics",
      "label": "Venue",
      "priority": 1,
      "question": "Where will the event take place?"
    }
  ]
}
```

- Field IDs must be unique within a category. Each field belongs to one declared stage. The loader validates the definitions at startup.
- Use `detection.ignore` to remove incidental mentions before matching. A field can use `condition.pattern` and `condition.exclude` to model a branch. Optional `confirmed` and `unclear` patterns teach sample mode which exact phrases to collect. The optional `security` rule adds a P1 question.
- Add tests for typical requests, negative examples, mixed categories, conflicting details and missing information. Update the expected category inventory in the tests when adding a sixth framework.

## Project history and ownership

The first version combined pasted-text analysis, privacy masking, evidence verification and a local analyzer with a Microsoft Foundry adapter. The UI evolved into a responsive workspace with example requests and two themes. The repository was then separated into frontend, backend, agent and frameworks. Subsequent work added files and folders, the review dashboard, PDF and DOCX export, then the ordered category workflows documented above.

| Team member | Area |
| --- | --- |
| Shubhangi | Agent integration, backend baseline and technology framework |
| Aryan Yadav | Backend API, analysis, writing and media frameworks |
| Muskan Sharma | Frontend, design and marketing frameworks |

See [PLAN.md](PLAN.md) for earlier design notes and [BUILD_LOG.md](BUILD_LOG.md) for build history. Temporary Quick Briefs remain completely stateless without login, while Projects, customizable Client Forms, auto-updating brief answers, and Notifications use Supabase Auth + Postgres (or the local fallback store when Supabase credentials are omitted).

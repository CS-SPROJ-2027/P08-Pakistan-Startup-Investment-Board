# PSIB – Sprint-1

Pakistan Startup Investment Board, Sprint-1 code. It starts from the Phase 2 prototype (UC-001, 004, 005, 006, 010, 014, 015, 016) and adds the Sprint-1 use cases.

- `client/` – React + TypeScript (Vite) frontend
- `server/` – Node.js + TypeScript (Express) backend with a PostgreSQL database on Neon

## Live demo

https://psib-p08.onrender.com/

Demo accounts are listed in `Readme-Sprint.txt`.

## Requirements

- Node.js 20 or newer
- The project's PostgreSQL database on Neon (neon.tech)

## Setup

Create `server/.env` by copying the example file:

```
cd server
copy .env.example .env
```

Then set these values in `.env`. The Neon connection string comes from the Connect button in Neon; remove everything after `?`.

```
DATABASE_URL=postgresql://user:password@host/neondb
DATABASE_SSL=true
JWT_SECRET=any_long_random_text
JWT_EXPIRES_IN=8h
ADMIN_EMAIL=admin@psib.pk
ADMIN_PASSWORD=choose_an_admin_password
```

`npm run db:init` creates the tables and the admin account from these values.

## Running locally

1. Start the backend:

   ```
   cd server
   npm install
   npm run db:init
   npm run dev
   ```

   The API runs on http://localhost:5000

2. Start the frontend in another terminal:

   ```
   cd client
   npm install
   npm run dev
   ```

   Open http://localhost:5173. The home page should show "Server status: connected".

## Implemented use cases

- **UC-001 Register and Verify Account**: users register as founder, investor or incubator manager. New accounts are pending until the administrator approves or rejects them (with a reason). Only approved users can log in. Email verification and MFA are planned for a later sprint.
- **UC-004 Submit Startup Profile**: founders fill in team, sector, stage, traction, revenue in PKR, cap table and round details. The draft is autosaved every 30 seconds and when leaving the page, completeness updates while typing, and submitting checks all mandatory fields, sets the status to "Ready for review" and saves a new version. A warning is shown if the cap table does not add up to 100%.
- **UC-005 Upload Data Room Documents**: founders upload PDF, XLSX or DOCX files (max 25 MB) to a private data room, choosing the document type. Each file is checked, scanned for malware (a simple EICAR test check for the prototype), encrypted with AES-256 and stored as a new version. Revenue, burn, cash and headcount are read from XLSX files with the sheet and cell they came from; values with low confidence are marked "Verify" until the founder confirms or corrects them. PDF and DOCX files are marked "Not yet extracted". Quarantined files are only listed for the administrator. When "Financial statement" is selected, founders can download an XLSX template (six months, labels the extractor reads) so their numbers are read with full confidence.
- **UC-006 Run Readiness and Consistency Check**: founders run a check on their latest profile and data room documents. Rules in code (rubric v1) rate Team, Traction, Financials, Cap table and Fundraising from 0 to 5 and list the criteria met and missing; a category with no information shows "Not assessed". Consistency flags (cap table not 100%, profile revenue not matching the financial statement, missing documents) show severity and source file. If no document has been extracted, the report says "Documents not checked". Founders can explain a flag (investors see it on the startup page) or dispute a rating; the administrator overrides or keeps it with a reason, which is saved in the audit log.
- **UC-010 Manage Consent and Data Room Access**: founders choose which investor or incubator organisations can see their startup. Before sharing, the page shows exactly what the organisation will see. Sharing is only allowed when the profile is "Ready for review". Founders can revoke access at any time, and every grant and revoke is saved in the audit log and shown on the page.
- **UC-014 Review Shared Startups on Investor Dashboard**: investors and incubator managers see only the startups shared with their organisation (latest submitted version). They can filter by sector, stage, city and round size, sort the list, and see the result count. Opening a startup is saved in the audit log. If the founder removes access, the startup disappears from the list and a message is shown. Fit score and readiness come with later use cases (UC-006, UC-013).
- **UC-015 Compare Startups Side by Side**: investors and incubator managers tick 2 to 4 shared startups and compare them in one table: sector, stage, city, team size, customers, monthly revenue and round in PKR, the five readiness ratings and open flags. Missing values show "Not provided", never 0. The best value in each row is highlighted, rows can be sorted, and a startup can be removed from the table. The comparison can be saved to the organisation's shortlist, and each startup's founder sees it in the audit log. Fit score comes with UC-013 and the memo link with UC-016.
- **UC-016 Generate Diligence Memo**: investors and incubator managers open a one-page memo of a shared startup (team, market position, traction, financials, risks, red flags). Monthly values are read from the financial statement, and growth, gross margin, burn and runway are calculated in code. Risks and red flags come from rules (e.g. runway under 6 months, revenue falling two months in a row, revenue not matching the profile) and from the UC-006 flags. Every claim links to its source: clicking a cell link opens the spreadsheet with that cell highlighted. Values marked "Verify" are left out, and a section without data says "Insufficient data" and names the document needed. The summary paragraph is written by a local AI model (Ollama) from the memo's facts only; if Ollama is not running or its answer contains a number that is not in the facts, a rule-based summary is used instead. The memo is saved and only written again when the profile or data room changes.

## Optional: local AI model for the memo summary (UC-016)

Without this the memo still works and uses the rule-based summary.

1. Install Ollama from https://ollama.com (free).
2. Download the model once: `ollama pull llama3.2:3b` (about 2 GB).
3. Keep Ollama running (it starts in the background after install) and open a memo. Use "Write memo again" to rewrite a memo that was saved before Ollama was running.

`OLLAMA_URL` and `OLLAMA_MODEL` in `server/.env` can change the address or model.

## Sprint-1 use cases

- **UC-002 Set Up Program and Cohort** (Huzaif ur Rehman): incubator managers create a program with a name, intake dates, target sectors and stages, and criteria weights for the five rubric v1 categories (they must add up to 100%; the actual total is shown otherwise). The form is autosaved every 30 seconds and when the manager leaves, and an unfinished program is restored on return. Saving creates the program and its empty cohort together (in one database transaction), and the manager opens applications now or saves the program as a draft to open later. Programs are shared between managers of the same incubator only, and creating or opening a program is written to the audit log.
- **UC-022 Review Audit Log** (Abdullah Ahmad): the administrator opens the Audit Log and filters by startup, user, date range (in the administrator's own time zone) and action. Matching entries are shown newest first with user, time, action and startup; an entry can be opened for details, and the results exported as CSV. The administrator's own searches, views and exports are logged. Document downloads and spreadsheets opened from a memo are now logged too, and anyone who opens or downloads more than 20 documents within 10 minutes is shown as a bulk-download alert that opens the log filtered to that user. No role can edit or delete an entry: the API refuses and logs the attempt, and a database trigger blocks any UPDATE, DELETE or TRUNCATE on the audit log.
- **UC-003 Manage Investor Network** (Akbar Munj): incubator managers open Investor Network and add investor organisations (name, type, contact with an organisation email, preferred sectors and stages, ticket size range in PKR). A name that already exists (ignoring capitals) shows the existing record instead of a duplicate. Managers invite analysts by organisation email (same domain as the contact, no Gmail/Yahoo etc.); as email is not set up yet, the manager gets a single-use invitation link to send. Only a hash of the link is stored, and it expires after 14 days, after which the manager can resend it (the old link stops working). The analyst registers through the link as in UC-001, with the email, role (investor) and organisation taken from the invitation, and is linked to the organisation. The organisation shows New, Invited, Active (once an analyst is approved) or Inactive. Managers can edit an organisation, or deactivate it: its access to every shared startup is removed, open invitations are cancelled, founders can no longer share with it, and the action is logged.
- **UC-007 Receive and Rank Startup Applications** (Minaa Azmat): founders see open programs (status open and closing date not passed) under Programs, tick the box to share their profile with the incubator and apply. The application is blocked without that consent, if the profile is not "Ready for review", or if there is no readiness report. Applying gives the incubator access to the profile (removable on the Access page) and notifies its managers. Managers open a program's applications, ranked by fit score: the program's criteria weights applied to the readiness ratings saved with the application, scaled to 0-100, leaving out categories that are "Not assessed". They can filter by sector, stage and city, open an application to see how its score was worked out, and accept, waitlist or reject it. Accepted startups join the program's cohort, the founder is notified, and every application, decision and withdrawal is logged. Founders can withdraw an application until a decision is made. Notifications are shown on the Dashboard (in place of email for now).
- **MFA for administrators** (UC-022 precondition): after the password, administrators enter a 6-digit code from Google or Microsoft Authenticator. The first login shows a QR code to scan. The secret is stored encrypted, admin pages refuse a login without MFA, 5 wrong codes lock the code step for 15 minutes, and setup, wrong codes and admin logins are written to the audit log. If the phone is lost, `npm run mfa:reset -- admin@psib.pk` (in `server`) turns MFA off for that account so the next login shows a new QR code. `ADMIN_MFA=off` in `.env` turns MFA off, only for demos.

## Security

- **Rate limiting** (`server/src/middleware/rateLimiter.ts`): every address can send 1000 requests in 15 minutes. Login and MFA allow 10 failed attempts and registration allows 20 requests in 15 minutes. After that the server answers with status 429.
- **Security headers** (Helmet, in `server/src/app.ts`): Content-Security-Policy, Strict-Transport-Security, X-Frame-Options, X-Content-Type-Options and others are sent with every response, and `X-Powered-By` is removed.
- **CodeQL** (`.github/workflows/codeql.yml`): GitHub scans the code on every push to `main` and once a week.

## Tests

The Sprint-1 test cases run automatically with [Vitest](https://vitest.dev).

- **Server** (`server/tests`): the test cases from the test report (UC-001 to UC-022, same IDs) plus the security features. They start the app and send real requests to it, using a separate PostgreSQL database called `psib_test`, which is emptied at the start of every run. Create it once with `CREATE DATABASE psib_test;`. If your PostgreSQL user or password is not `postgres`/`postgres`, set `TEST_DATABASE_URL`, e.g. `TEST_DATABASE_URL=postgresql://postgres:yourpassword@localhost:5432/psib_test`. Never point it at the real database.
- **Client** (`client/tests`): each page is opened with a fake server (answers recorded from the real API in `tests/fixtures/api.json`) and the buttons are clicked, e.g. autosave, uploads, approving accounts and the admin MFA step.

```
cd server
npm test                # or npm run test:coverage for the coverage report
cd ../client
npm test
```

The **Build** workflow (`.github/workflows/build.yml`) runs both with coverage on every push and sends the results to SonarQube Cloud.

## Deployment (Render)

The live demo runs on Render as one web service (Node), deployed from the `main` branch. The server serves the built React app.

- Root Directory: `Development/Sprint-1` (the folder that holds this README)
- Build Command: `npm run build`
- Start Command: `npm start` (creates or updates the database tables, then starts the server)
- Environment variables: `DATABASE_URL`, `DATABASE_SSL=true`, `JWT_SECRET`, `JWT_EXPIRES_IN=8h`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`

Ollama does not run on Render, so the hosted memo always uses the rule-based summary.
On the free plan the site sleeps after about 15 minutes without visitors, so the first page load can take up to a minute.

# ResearchFlow

ResearchFlow is an academic research proposal management system. The current integration includes session-based authentication, proposals and revisions, institutional evaluations, coordinator decisions, and administration of users and institutions.

## Architecture

- **Backend:** PHP 8.4, Laravel 13, Eloquent, PostgreSQL 18, Sanctum.
- **Frontend:** React 19, TypeScript, Vite, Axios, React Router.
- **Authentication:** Sanctum stateful sessions and cookies with CSRF protection. No JWT or personal access-token flow is used by the SPA.
- **Repository directories:** `backend/` and `Projecto/`.

## Implemented

- Login, logout, current-session endpoint, active-account and session-version checks.
- User and role administration (`researcher`, `student`, `evaluator`, `coordinator`, `admin`).
- Researcher-owned proposals, draft editing, immutable submitted revisions, and corrections as new revisions.
- Institutional rubric v1.0, evaluator assignments, draft/submitted evaluations, coordinator decisions and history, and researcher feedback.
- Admin-managed institutions and coordinator designations; coordinator proposal access is restricted to active institutional scope.
- BR-01 readiness validation in `ProposalActivationReadinessService`.

The backend is authoritative for authorization, evaluation persistence, final score/verdict, and BR-01 readiness. The coordinator UI may display an informational readiness summary only.

## Not implemented / limitations

- There is no project activation endpoint or project module. A proposal that meets BR-01 remains pending implementation of projects; it is not shown as an active project.
- Projects, memberships, tasks, and confidential evidence do not exist in the backend. The real-mode deliverables page reports this limitation and makes no API requests. BR-02 is **not implemented**. Its demo data is isolated behind explicit browser demo-mode opt-in and is not authorization or persisted data.
- Admin institution and coordinator management is available in the UI. The backend has an endpoint to associate a proposal with an institution, but the admin UI does not yet provide proposal discovery/association.
- Documents, confidential evidence, and project collaboration flows are pending.

## Configuration and running locally

### Backend

1. Install PHP 8.4, Composer, PostgreSQL 18, and the PHP `pdo_pgsql` extension.
2. From `backend/`, copy `.env.example` to `.env`; set a unique database name, user and password for your local PostgreSQL instance. Do not commit `.env`.
3. Generate an application key and prepare the database:

   ```powershell
   Copy-Item .env.example .env
   php artisan key:generate
   php artisan migrate --seed
   ```

4. Start Laravel:

   ```powershell
   php artisan serve --host 127.0.0.1 --port 8000
   ```

The example configures PostgreSQL at `127.0.0.1:5432` and the local SPA origin `http://localhost:5173`. Sanctum stateful domains, CORS origin, cookie domain and HTTPS cookie settings must match the deployment origins. `migrate:fresh` drops tables; use it only against a disposable test database, never an institutional database.

The application does not seed a default administrator account. Provision the initial administrator through the institution's approved process.

### Frontend

1. From `Projecto/`, copy `.env.example` to `.env.local` if the backend is not at its local default.
2. Install dependencies and start Vite:

   ```powershell
   npm ci
   npm run dev -- --host 127.0.0.1 --port 5173
   ```

`VITE_API_BASE_URL` sets the backend origin and defaults to `http://localhost:8000`. Axios sends cookies and the CSRF token. Configure the Laravel CORS and Sanctum stateful-origin settings for the same SPA host.

## Authentication and authorization

- The SPA first requests `/sanctum/csrf-cookie`, then uses `/api/login`; authenticated requests include cookies and XSRF headers.
- Protected API routes require an active user and a current session version.
- Laravel policies and middleware enforce role plus resource scope. UI route guards are supplemental, not the security boundary.
- `admin` manages users, roles, institutions and coordinator designations; this does not grant academic roles or proposal/evaluation access.
- Researchers see their own proposals and published feedback. Evaluators see only assigned current revisions and their own evaluations. Coordinators operate only within active institutional assignments.
- Feedback is unavailable until a coordinator decision exists for the current submitted revision; researcher responses do not include evaluator identity.

## Rubric v1.0 and evaluations

The six weighted criteria are: problem framing (20%), objectives and scope (15%), theory and background (15%), methodology (25%), feasibility and planning (15%), and impact, ethics and responsibility (10%). Each uses scores 0–4: No presentado, Deficiente, Parcial, Satisfactorio, Excelente.

For criterion score `S_i` and weight `W_i`, `P_i = (S_i / 4) × W_i`; total `C` is the sum, with no intermediate rounding and a final two-decimal score. Suggested verdicts are favorable at 85–100, requires_changes at 70–84.99, and unfavorable below 70. Scores of 0–2 require observations. A verdict override requires justification. Submitted evaluations are immutable; the backend calculates and persists the official score and suggested verdict.

## Endpoints implemented

All `/api` endpoints except login require Sanctum authentication and a current session version.

| Area | Methods and paths |
|---|---|
| Auth | `POST /api/login`, `POST /api/logout`, `GET /api/me` |
| Users | `GET/POST /api/admin/users`, `PATCH /api/admin/users/{user}/roles`, `PATCH /api/admin/users/{user}/status` |
| Institutions | `GET/POST /api/admin/institutions`, `PATCH /api/admin/institutions/{institution}`, `POST /api/admin/institutions/{institution}/coordinators`, `GET /api/admin/coordinators/{coordinator}/institutions`, `DELETE /api/admin/institutions/{institution}/coordinators/{coordinator}`, `PATCH /api/admin/proposals/{proposal}/institution` |
| Proposals | `GET/POST /api/proposals`, `GET/PATCH /api/proposals/{proposal}`, `GET /api/proposals/{proposal}/status`, `GET/POST /api/proposals/{proposal}/revisions`, `GET /api/proposals/{proposal}/revisions/{revision}`, `POST .../{revision}/submit`, `POST .../{revision}/correction`, `POST /api/proposals/{proposal}/submit` |
| Evaluation | `GET /api/evaluation-rubrics/active`; evaluator assignment, evaluation read/draft/submit routes; coordinator revision assignment/list, evaluation, decision/history, and assignment cancellation routes; `GET /api/proposals/{proposal}/feedback` |

The complete evaluation payloads and permission/error behavior are documented in [backend/docs/api/evaluations-contract.md](./backend/docs/api/evaluations-contract.md). No project, task, evidence, or activation endpoint is implemented.

## BR-01 and BR-02

BR-01 requires at least two submitted favorable evaluations from distinct evaluators, all attached to the same current submitted revision, plus the latest coordinator decision for that revision being favorable. Backend tests cover duplicate evaluators, prior revisions, non-favorable and draft evaluations, and decision outcomes. This check is readiness only; activation awaits the real project module.

BR-02 depends on backend resources and policies for projects, active memberships, task assignment, evidence metadata/classification, and secure file storage. Access must be authorized server-side on every read/write and revoked immediately on membership or account changes. These resources and policies are not present and are not simulated in real mode.

## Validation

The integration was validated with:

- Backend: `php artisan test`, `php artisan route:list --path=api`, `php artisan migrate:status`.
- PostgreSQL: isolated PostgreSQL 18.2 cluster, clean `migrate:fresh --seed`, migration status, and full backend test suite.
- Frontend: `npm run lint` and `npm run build`.

Final results: 93 backend tests and 300 assertions passed on both SQLite test configuration and isolated PostgreSQL 18.2; all 15 migrations ran on the isolated PostgreSQL database; the API route list reported 38 routes; frontend lint and production build passed. The PostgreSQL run exposed and fixed two migration/runtime incompatibilities: ordering of the self-referencing revision foreign key, and `FOR UPDATE` on aggregate `MAX()` queries. No manual browser/API end-to-end testing is claimed.

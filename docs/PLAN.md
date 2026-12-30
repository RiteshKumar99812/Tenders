# TenderLens Completion Plan (Phases 0–7)

> **Non-negotiable rules enforced across all phases**
> 1. Never fake verification. `PASS` only from a real source or a named officer confirmation; otherwise `MANUAL_REQUIRED`. Remove fake government-portal screenshot generation (`evidence_gen.py`).
> 2. LLM only extracts and explains. Pass/fail and ranking live strictly in `backend/app/services/rules_engine.py`.
> 3. Never invent tender requirements (remove hardcoded `50` lakh turnover, `3` yr experience, and `IS 269:2015` defaults).
> 4. No secrets in code. Fail fast at startup if `SECRET_KEY` is missing.
> 5. Checklist must be confirmed by an officer before evaluation; running evaluation must never set `checklist_confirmed = True`.

---

## Reference Audit Notes
- **Spec (`docs/tenderlensppt.pdf`):** Not present inside the repo workspace; the full 8-page PDF presentation attached at the start of this session serves as the spec (4-stage pipeline: Extract → Verify → Comply → Recommend; 3 agents: Licence, Company, Price & Fraud; explainable verdicts; human-in-the-loop approval; `MANUAL_REQUIRED` fail-open).
- **Auth reference (`../NoteTube`):** Read-only inspection showed `../NoteTube` is a Vite + React frontend (`src/components/auth/*`, `src/services/api.ts`) with mock login and no FastAPI backend (`PendingSignup`, `UserSession`, `token_id`, OTP). We will implement the exact backend auth architecture specified in Phase 1 cleanly inside `backend/` while keeping clean dual-portal UI polish.

---

## Phase 0: Audit & PostgreSQL Startup (Current Blocker)

### Broken, Simulated, or Insecure in Current Codebase
| Area | File & Line | Finding |
|---|---|---|
| **SQLite active** | `backend/.env:10` | `database_url=sqlite:///./tenderlens.db` overrides PostgreSQL. |
| **Hardcoded secret fallback** | `backend/app/config.py:12` | `secret_key` has a hardcoded default instead of failing at startup when missing. |
| **Schema creation via `create_all`** | `backend/app/main.py:15` | Uses `Base.metadata.create_all(bind=engine)`; `alembic/versions/` is empty. |
| **Auto-seeding unconditionally** | `backend/app/main.py:18` | Always runs `seed_database(db)` on startup instead of gating on `SEED_DEMO=true`. |
| **Fake portal screenshots** | `backend/app/services/evidence_gen.py:33`, `vendor.py:299`, `verification_agents.py:61,180,414`, `seed.py:192` | Generates synthetic PNGs mimicking BIS/GST/GeM browser captures. |
| **Simulated verification agents** | `backend/app/services/verification_agents.py:23,156,320` | Uses `asyncio.sleep(0.05)` and reads local DB/vault instead of live TinyFish web agents; marks `PASS` without external proof. |
| **Invented NIT defaults** | `backend/app/services/ai_models.py:94,138,158`, `verification_agents.py:31` | Falls back to `IS 269:2015`, `50` lakh turnover, and `3` years experience when absent from NIT text. |
| **Evaluation auto-confirms checklist** | `backend/app/routers/evaluation.py:189` | Sets `tender.checklist_confirmed = True` when running evaluation, without checking prior confirmation. |
| **Auth / security holes** | `backend/app/routers/auth.py:116`, `user.py:10,33`, `main.py:33,42` | Public `/auth/register/govt`, `POST /users/` accepts `GOVT_OFFICER`, `GET /users/{id}` readable by any authenticated user, `/media` serves private uploaded documents without auth, `allow_origins=["*"]`. |
| **Missing auth hardening** | `backend/app/routers/auth.py`, `models.py` | No `PendingSignup` email OTP, resend cooldown, forgot/reset password, `UserSession` with `token_id` revocation, new-device email alert, rate limiting, or reCAPTCHA after 3 failures. |
| **Prefilled demo credentials** | `frontend/src/app/vendor/login/page.tsx:18-19,121-144`, `frontend/src/app/govt/login/page.tsx:17-18,112-121` | Hardcoded emails and passwords prefilled and displayed on login pages. |
| **AI layer mismatch** | `backend/app/services/ai_models.py` | Uses OpenAI + Gemini 2.5 Flash instead of Gemini (`GEMINI_MODEL`, default `gemini-3.8-flash`) for extraction + Groq (`GROQ_MODEL`, default `openai/gpt-oss-120b`) for explanations/coaching; lacks Pydantic output validation, retry/backoff, and explicit fallback/error labels. |
| **Docs upload & alerts** | `backend/app/routers/vendor.py` | No strict MIME/extension/size check, no vendor confirm step for AI-extracted claims, no daily scheduler for 60/30/7/0-day in-app + email alerts. |
| **Tests missing** | `backend/tests/` | No pytest suite exists yet. |

### PostgreSQL Connectivity Status
- Both `postgresql-x64-18` and `postgresql-x64-19` Windows services are **Running** (`localhost:5432`, `localhost:5433`).
- Connection attempt with `postgres`/`postgres` returned `FATAL: password authentication failed for user "postgres"` on both ports.
- Docker daemon is not running on this host.

---

## Phased Implementation Roadmap

### Phase 1: Auth & Security
- Remove hardcoded `SECRET_KEY` default in `config.py`; fail immediately at startup if missing/blank.
- Gate CORS strictly to `FRONTEND_URL` (no `*` with credentials).
- Add models & endpoints:
  - `PendingSignup` (hashed password, hashed OTP generated via `secrets.randbelow`, attempt counter, resend cooldown, expiry).
  - `POST /auth/signup/request-otp`, `POST /auth/signup/verify-otp`, `POST /auth/signup/resend-otp` (vendor self-signup only; identical responses whether email exists or not; never log OTP outside `ENV=local`).
  - `PasswordResetToken` + `POST /auth/forgot-password`, `POST /auth/reset-password` (limited attempts, generic response).
  - `UserSession` (`token_id` UUID `jti` embedded in JWT, device/IP/UA, `revoked_at`, `GET /auth/sessions`, `POST /auth/sessions/{token_id}/revoke`, email alert with one-click signed revoke link on new device).
  - Rate limiting + optional reCAPTCHA verification after 3 failed logins (skipped cleanly when `RECAPTCHA_SECRET_KEY` is unset).
- Close all listed holes:
  - Remove public `POST /auth/register/govt`.
  - Remove `GOVT_OFFICER` role acceptance from `POST /users/` (restrict to admin/CLI).
  - Restrict `GET /users/{id}` to self (or admin/govt where appropriate; never cross-user leakage).
  - Remove unauthenticated `/media` mount; serve documents/evidence via authenticated, role-and-ownership-checked download endpoints.
  - Add CLI script `backend/scripts/create_officer.py` (and optional admin-invite flow) for creating officers.
- Gate `seed_database()` strictly behind `SEED_DEMO=true`.
- Remove all prefilled demo passwords and demo-credential buttons from frontend login pages; add OTP verification & forgot/reset password screens.
- Commit: `phase-1: hardened auth, OTP signup, session revocation, and access controls`.

### Phase 2: Database Migrations
- Remove `Base.metadata.create_all(bind=engine)` from `backend/app/main.py`.
- Generate clean Alembic baseline + Phase 1 schema migrations in `backend/alembic/versions/` against PostgreSQL.
- Verify `alembic upgrade head` and `alembic downgrade`/`upgrade` round-trip.
- Commit: `phase-2: alembic migrations replacing create_all`.

### Phase 3: Documents & Alerts
- Enforce strict upload validation: PDF/JPG/PNG only (check extension + magic bytes), max size limit (10 MB), UUID-based safe filenames outside web root.
- Run AI extraction (with OCR fallback for scanned images/PDFs) to extract document number, issuer, issue date, expiry date; store extracted values separately from vendor-typed claims and require a **Confirm Extracted Fields** UI step.
- Remove fake `evidence_gen.py` screenshot calls completely.
- Add daily scheduled job (`APScheduler` / CLI worker) sending deduplicated alerts at **60, 30, 7 days and on expiry (0 days)** via both in-app notifications and SMTP email (`NotificationDeliveryLog` prevents duplicates).
- Commit: `phase-3: validated document vault, OCR extraction confirmation, and scheduled expiry alerts`.

### Phase 4: AI Provider Layer
- Single provider interface (`backend/app/services/ai_provider.py`):
  - **Gemini** (`GEMINI_MODEL`, default `gemini-3.8-flash`) for NIT rule extraction & document extraction.
  - **Groq** (`GROQ_MODEL`, default `openai/gpt-oss-120b`) for explanations & vendor coaching.
- Validate all outputs with Pydantic, retry with exponential backoff on rate limits (429/5xx), wrap untrusted document text with prompt-injection boundaries, and remove all invented defaults (`IS 269:2015`, `50` lakh, `3` yrs).
- Return explicit `provider_used`, `fallback_used`, and `error_detail` metadata so the UI always displays a visible warning/label when fallback or errors occur.
- Commit: `phase-4: unified Gemini/Groq AI provider with Pydantic validation and prompt safety`.

### Phase 5: Real Verification with TinyFish
- Read current docs at `docs.tinyfish.ai` before coding.
- Separate modules under `backend/app/services/verifiers/`: `bis.py`, `gst.py`, `mca.py`, `debarment.py`, `price.py` — run concurrently with `asyncio.gather`.
- Save status, `source_url`, timestamp, raw JSON, and **only real evidence returned by TinyFish**.
- Captcha, login wall, timeout, error, or ambiguous result strictly maps to `MANUAL_REQUIRED` (no captcha bypass).
- Add `VERIFICATION_MODE=live|demo`. Demo mode results carry a prominent **SIMULATED** label in UI and PDF exports.
- Add PostgreSQL TTL caching and per-evaluation max agent run cap to save credits.
- Enforce officer `checklist_confirmed == True` before running evaluation; never auto-confirm.
- Commit: `phase-5: TinyFish live verification modules, caching, caps, and simulated mode banner`.

### Phase 6: End-to-End Portals
- Complete every Vendor & Govt screen with loading, empty, and error states.
- Vendor improvement advice driven strictly from that bid's actual failed/flagged checks.
- Officer check override requires BOTH written reason AND proof file upload, recorded immutably in `audit_logs`, recomputing rankings via `rules_engine.py`.
- Commit: `phase-6: complete portal UX, failure-linked coaching, and audited overrides`.

### Phase 7: Tests & Documentation
- `pytest` suite covering auth/OTP/reset/session revocation, role & document ownership isolation, deterministic `rules_engine.py` (L1 and QCBS), expiry alerts (60/30/7/0 dedup), checklist confirmation gate, and TinyFish `MANUAL_REQUIRED` failure cases.
- Confirm `frontend` `npm run build` passes cleanly with zero errors.
- Update `README.md` and `backend/.env.example` with all variables and setup steps.
- Commit: `phase-7: pytest suite, production build verification, and updated docs`.

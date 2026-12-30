# TenderLens — Verified AI Public Procurement Platform

> **AI extracts and explains · Deterministic rules decide · Real sources or named officers verify · Human officers approve.**

---

## Core Architecture & Guarantees
1. **No fake verification:** `PASS` is allowed only from a real TinyFish public registry check or a named officer override (with mandatory written reason + uploaded proof file). Ambiguous, blocked, CAPTCHA, or offline results strictly return `MANUAL_REQUIRED`. Zero synthetic government-portal screenshots are generated.
2. **LLM never decides:** Pass/fail and L1/QCBS rankings live strictly in [`backend/app/services/rules_engine.py`](backend/app/services/rules_engine.py).
3. **No invented NIT defaults:** Only rules explicitly stated in the NIT are extracted (no hardcoded turnover, experience, or IS code defaults).
4. **No hardcoded secrets:** Backend fails fast at startup if `SECRET_KEY` is missing or shorter than 16 characters.
5. **Officer confirmation gate:** Evaluation returns `409 Conflict` until an officer explicitly confirms the checklist; running evaluation never auto-confirms it.

---

## Quick Start (PostgreSQL Required)

### 1. Backend
```powershell
cd backend
cp .env.example .env
# Fill in PostgreSQL credentials (DATABASE_PASSWORD), SECRET_KEY, and optional API keys

pip install -r requirements.txt
python -m alembic upgrade head

# Create an initial Government Officer (public officer registration is disabled!)
python scripts/create_officer.py --email officer@dept.gov.in --name "Officer Name" --department "CPWD" --officer-id "CPWD-001"

# Start API
python -m uvicorn app.main:app --reload --port 8000
```
- **Daily document expiry job (60/30/7/0 days, in-app + email, deduplicated):**
  ```powershell
  python scripts/run_expiry_alerts.py
  ```
- **Optional demo seed:** Set `SEED_DEMO=true`, `DEMO_OFFICER_PASSWORD=...`, and `DEMO_VENDOR_PASSWORD=...` in `.env` (demo checks are prominently marked **SIMULATED** in UI and PDF reports).

### 2. Frontend (Next.js + React + Tailwind)
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

---

## Environment Variables (`backend/.env.example`)
| Variable | Purpose | Where to get it |
|---|---|---|
| `DATABASE_*` / `DATABASE_URL` | PostgreSQL connection | Local PostgreSQL / pgAdmin / hosted Postgres |
| `SECRET_KEY` | HS256 JWT & HMAC signing (required) | Generate with `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
| `FRONTEND_URL` | Strict CORS allowlist | Your Next.js origin (e.g. `http://localhost:3000`) |
| `SMTP_HOST/PORT/USER/PASSWORD` | OTP, reset, new-device & expiry emails | Gmail App Password / Resend / Brevo / SES |
| `RECAPTCHA_SECRET_KEY` | Optional reCAPTCHA after 3 failed logins | Google reCAPTCHA Admin Console (pair with `NEXT_PUBLIC_RECAPTCHA_SITE_KEY` in `frontend/.env.local`) |
| `GEMINI_API_KEY` / `GEMINI_MODEL` | NIT & document extraction (default `gemini-3.8-flash`) | Google AI Studio |
| `GROQ_API_KEY` / `GROQ_MODEL` | Explanations & coaching (default `openai/gpt-oss-120b`) | Groq Console |
| `TINYFISH_API_KEY` | Live web agents (BIS, GST, MCA, Debarment) | https://agent.tinyfish.ai/api-keys |
| `VERIFICATION_MODE` | `live` or `demo` (demo stamps `SIMULATED`) | Set in `.env` |

---

## Testing & Verification
Tests **require a separate PostgreSQL test database** (`TEST_DATABASE_URL` whose name contains `test`). SQLite and your main `DATABASE_URL` are explicitly refused so tests can never drop your main database.
```powershell
cd backend
# Create a separate test DB once in Postgres, e.g.:
#   createdb tenderlens_test
$env:TEST_DATABASE_URL="postgresql+psycopg2://postgres:YOUR_PASSWORD@localhost:5432/tenderlens_test"
python -m pytest -v

cd ../frontend
npm run build
npm audit
```

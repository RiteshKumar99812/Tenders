# TenderLens — AI-Verified Public Procurement Platform

> **“Tenders should be won on proof, not on what vendors claim.”**
> AI understands · Deterministic rules decide · Human officers approve.

Built directly from the **TenderLens** presentation deck with **dual role-isolated portals** (Vendor Portal & Government Officer Evaluation Portal), **FastAPI + JWT/OAuth2 auth** matching the conventions in [`Sociall`](https://github.com/RiteshKumar99812/Sociall.git), **PostgreSQL + SQLAlchemy + Alembic**, a **multi-AI model orchestrator** (Gemini 2.5 Flash, OpenAI GPT-4o Mini, and built-in Local NLP Engine), and **Next.js + React + Tailwind CSS**.

---

## Quick Start (Local)

### 1. Backend (FastAPI)
```powershell
cd backend
# Install dependencies if needed:
# pip install -r requirements.txt

# Starts FastAPI on http://localhost:8000 (auto-seeds demo tenders, vendors & audit screenshot proofs!)
uvicorn app.main:app --reload --port 8000
```
- Swagger API docs: `http://localhost:8000/docs`
- **Database**: Primary configuration uses **PostgreSQL** (`database_hostname`, `database_port`, `database_username`, `database_password`, `database_name` — matching `Sociall`). For instant zero-setup local preview, `backend/.env` sets `database_url=sqlite:///./tenderlens.db`. To switch directly to PostgreSQL, comment out `database_url` in `backend/.env` and enter your Postgres password, OR run:
  ```powershell
  docker compose up -d db
  ```
- **Multi-AI Models (optional)**: Add `gemini_api_key=` or `openai_api_key=` in `backend/.env`. Without keys, the built-in **TenderLens Local NLP Engine** runs cleanly offline.

### 2. Frontend (Next.js + React + Tailwind)
```powershell
cd frontend
npm install
npm run dev
```
Open **`http://localhost:3000`**.

---

## Demo Accounts (Seeded Automatically)

| Portal | Email | Password | Highlights |
|---|---|---|---|
| **Government Officer** | `officer@pwd.gov.in` | `govt123` | Cement Bids workbench, fraud graph, NIT AI extract, PDF report export |
| **Vendor A (Expired BIS)** | `apex@apexinfra.in` | `vendor123` | Disqualified on BIS expiry, live expiry alerts, AI improvement roadmap |
| **Vendor B (Winner L1)** | `shree@bharatbuild.in` | `vendor123` | Qualified L1 bidder with verified vault & experience timeline |
| **Vendor C (Expiring Soon)** | `ops@deccanstone.in` | `vendor123` | Qualified L2 bidder with 28-day renewal warning |
| **Vendor D (Collusion Flag)** | `bids@deltaenterprise.in` | `vendor123` | Flagged for -21.2% price outlier & shared address/phone/director with Vendor A |

---

## Architecture Highlights

### Auth & Security Rules (from `Sociall` repository)
- `app/config.py`: `pydantic-settings` loading `.env` (`database_hostname`, `database_port`, `database_password`, `database_name`, `database_username`, `secret_key`, `algorithm`, `access_token_expire_minutes`).
- `app/utils.py`: `passlib.context.CryptContext(schemes=["bcrypt"], deprecated="auto")` with `Hash()` and `verify_password()`.
- `app/oauth2.py`: `OAuth2PasswordBearer(tokenUrl="login")`, HS256 JWT tokens with `exp`, `user_id`, and `role`.
- `app/routers/auth.py`: `POST /login` (OAuth2PasswordRequestForm returning `403` on invalid credentials), plus strict role-isolated `/auth/portal-login`, `/auth/register/vendor`, and `/auth/register/govt` preventing cross-portal sign-in.
- `app/routers/user.py`: `POST /users/` and `GET /users/{id}` matching `Sociall`.

### 4-Stage Evaluation Pipeline
1. **EXTRACT** — AI converts NIT text/PDF into structured compliance rules (`LICENCE_VALID`, `GST_ACTIVE`, `NOT_DEBARRED`, `MIN_TURNOVER`, `MIN_EXPERIENCE`, `DOC_REQUIRED`, `PRICE_BENCHMARK`, `NO_COLLUSION`).
2. **VERIFY** — Three parallel async agents (`asyncio.gather`) in `services/verification_agents.py`:
   - **Licence Agent** (BIS licence & IS code scope)
   - **Company Agent** (GSTIN/MCA status, debarment, turnover, experience)
   - **Price & Fraud Agent** (GeM benchmark deviation + cross-bid address/phone/director collusion graph)
   Each verification run generates a **PNG audit evidence screenshot** with URL bar, status pill, fields, finding, and SHA-256 integrity digest.
3. **COMPLY** — Deterministic Python rules engine (`services/rules_engine.py`), **never the LLM**, assigns pass/fail/flagged and computes L1 / QCBS rankings.
4. **RECOMMEND** — Explainable executive summary + Human-in-the-loop officer approval (Approve / Reject / Escalate with mandatory reason), downloadable **PDF Audit Report** (`reportlab`), and Vendor LinkedIn-style post-mortem improvement roadmaps.

### Key Portal Features
- **Vendor Portal**: Readiness score, Document Vault with expiry countdown & renewal alerts, Discover Tenders with **official GeM/CPPP apply links**, eligibility pre-check, **LinkedIn-style Vendor Profile** (public link at `/vendors/[id]`), Experience timeline, and **AI "Where Your Tender Failed & How to Improve"** coaching.
- **Government Officer Portal**: Command Center, Publish & Extract NIT, Evaluation Workbench with Proof Modal & Manual Override upload, interactive **Bid-Rigging Collusion Graph** SVG, Verified Vendor Registry, and Immutable Audit Trail.

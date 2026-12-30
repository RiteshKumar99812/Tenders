"""
TenderLens backend test suite.

SAFETY RULE:
Tests run strictly against a SEPARATE PostgreSQL test database specified via
`TEST_DATABASE_URL` (e.g. `postgresql+psycopg2://postgres:PASSWORD@localhost:5432/tenderlens_test`).
SQLite and the main `DATABASE_URL` database are explicitly refused so your main
database can NEVER be dropped or modified by tests.
"""
import asyncio
import os
import re
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path
from urllib.parse import urlparse

import pytest
from pydantic import ValidationError

TEST_DB_URL = os.environ.get("TEST_DATABASE_URL", "").strip()
MAIN_DB_URL = os.environ.get("DATABASE_URL", "").strip()


def _validate_test_db_url(url: str) -> None:
    if not url:
        raise RuntimeError(
            "TEST_DATABASE_URL is required and must point to a SEPARATE PostgreSQL test database "
            "(e.g. postgresql+psycopg2://postgres:PASS@localhost:5432/tenderlens_test)."
        )
    if not (url.startswith("postgresql://") or url.startswith("postgresql+psycopg2://")):
        raise RuntimeError(
            f"Refusing to run tests against non-PostgreSQL URL: {url.split('@')[0]}... "
            "Tests must run against PostgreSQL, not SQLite."
        )
    parsed_test = urlparse(url)
    test_db_name = (parsed_test.path or "").lstrip("/")
    if not test_db_name or "test" not in test_db_name.lower():
        raise RuntimeError(
            f"Refusing to run tests: database name '{test_db_name}' must contain 'test' "
            "to guarantee the main database is never dropped."
        )
    if MAIN_DB_URL and url == MAIN_DB_URL:
        raise RuntimeError("Refusing to run tests: TEST_DATABASE_URL matches DATABASE_URL.")


_validate_test_db_url(TEST_DB_URL)

TMP_DIR = tempfile.mkdtemp(prefix="tenderlens_test_")
os.environ["ENV"] = "local"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32-chars-minimum"
os.environ["DATABASE_URL"] = TEST_DB_URL
os.environ["STORAGE_DIR"] = str(Path(TMP_DIR) / "storage")
os.environ["SEED_DEMO"] = "false"
os.environ["VERIFICATION_MODE"] = "demo"
os.environ["GEMINI_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""
os.environ["TINYFISH_API_KEY"] = ""

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import httpx
from fastapi.testclient import TestClient
from app import models, utils
from app.config import Settings
from app.database import Base, SessionLocal, engine
from app.main import app
from app.services.ai_provider import _strict_local_extract_nit
from app.services.notification_service import scan_document_expiries
from app.services.rules_engine import evaluate_and_rank_bids
from app.services.security import rate_limiter
from app.services.verifiers.base import TinyFishAPIError, _raise_for_tinyfish_error, is_blocked_response
from app.services.verifiers.bis import verify_bis_licence
from app.services.verifiers.gst import verify_gstin


@pytest.fixture(autouse=True)
def reset_test_db():
    # Double-check engine URL is strictly the separate test database
    db_name = engine.url.database or ""
    assert "test" in db_name.lower(), f"Safety abort: refusing to reset database '{db_name}'"
    rate_limiter.reset_all()
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield


def _create_officer(email="officer@cpwd-example.gov.in", password="StrongPassword1!"):
    db = SessionLocal()
    u = models.User(
        email=email,
        password=utils.Hash(password),
        full_name="Test Officer",
        role="GOVT_OFFICER",
        department="CPWD",
        officer_id="OFF-1",
        email_verified=True,
    )
    db.add(u)
    db.commit()
    db.refresh(u)
    db.close()
    return u


def _create_vendor(email="v1@example.com", password="StrongPassword1!", name="Vendor One"):
    db = SessionLocal()
    u = models.User(
        email=email,
        password=utils.Hash(password),
        full_name=name,
        role="VENDOR",
        email_verified=True,
    )
    db.add(u)
    db.flush()
    vp = models.VendorProfile(user_id=u.id, company_name=name, gstin="27AABCA1234F1Z5")
    db.add(vp)
    db.commit()
    db.refresh(u)
    db.refresh(vp)
    db.close()
    return u, vp


def test_secret_key_required_and_min_length():
    with pytest.raises(ValidationError):
        Settings(_env_file=None, secret_key="")
    with pytest.raises(ValidationError):
        Settings(_env_file=None, secret_key="short")


def test_security_holes_closed():
    client = TestClient(app)
    assert client.post("/auth/register/govt", json={"email": "x@y.com", "password": "Password123!"}).status_code == 404
    assert client.get("/media/vendor_docs/secret.pdf").status_code == 404
    assert client.post(
        "/users/invite-officer",
        json={"email": "o@gov.in", "password": "Password123!", "full_name": "X", "department": "D", "officer_id": "1"},
    ).status_code == 401


def test_otp_signup_session_revocation_and_role_isolation(monkeypatch):
    sent = {}

    def fake_email(to_email, subject, body_text, log_body_on_local=False):
        sent["email"] = to_email
        sent["body"] = body_text
        return True, "captured"

    monkeypatch.setattr("app.routers.auth.send_email", fake_email)
    client = TestClient(app)

    r = client.post(
        "/auth/signup/request-otp",
        json={"email": "new@example.com", "password": "Password123!", "full_name": "New Vendor", "company_name": "NewCo Pvt Ltd"},
    )
    assert r.status_code == 202
    otp = re.search(r"\b(\d{6})\b", sent["body"]).group(1)

    assert client.post("/auth/signup/verify-otp", json={"email": "new@example.com", "otp_code": "000000"}).status_code == 400
    ok = client.post("/auth/signup/verify-otp", json={"email": "new@example.com", "otp_code": otp})
    assert ok.status_code == 201
    token = ok.json()["access_token"]
    hdr = {"Authorization": f"Bearer {token}"}

    # Session list & revoke
    sessions = client.get("/auth/sessions", headers=hdr)
    assert sessions.status_code == 200 and len(sessions.json()) == 1

    assert client.get("/api/analytics/govt-dashboard", headers=hdr).status_code == 403
    other_u, _ = _create_vendor("other@example.com")
    assert client.get(f"/users/{other_u.id}", headers=hdr).status_code == 403

    assert client.post("/auth/logout", headers=hdr).status_code == 200
    assert client.get("/auth/me", headers=hdr).status_code == 401


def test_officer_invite_screen_endpoint():
    _create_officer()
    client = TestClient(app)
    otok = client.post("/auth/portal-login", json={"email": "officer@cpwd-example.gov.in", "password": "StrongPassword1!", "portal": "GOVT_OFFICER"}).json()["access_token"]
    r = client.post(
        "/users/invite-officer",
        headers={"Authorization": f"Bearer {otok}"},
        json={
            "email": "second.officer@cpwd-example.gov.in",
            "password": "StrongPassword2!",
            "full_name": "Second Officer",
            "department": "CPWD",
            "officer_id": "OFF-2",
        },
    )
    assert r.status_code == 201
    assert r.json()["role"] == "GOVT_OFFICER"


def test_no_invented_nit_defaults():
    assert _strict_local_extract_nit("Supply of general office stationery items.").rules == []
    res2 = _strict_local_extract_nit("Must have active GST and minimum annual turnover of 80 lakh and 5 years experience.")
    types = {r.rule_type for r in res2.rules}
    assert types == {"GST_ACTIVE", "MIN_TURNOVER", "MIN_EXPERIENCE"}


def test_upload_validation_and_never_fake_pass():
    _create_vendor("u@example.com")
    client = TestClient(app)
    tok = client.post("/auth/portal-login", json={"email": "u@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    hdr = {"Authorization": f"Bearer {tok}"}

    assert client.post("/api/vendor/documents", headers=hdr, data={"doc_type": "BIS_LICENCE", "title": "Bad"}, files={"file": ("malware.exe", b"MZ1234", "application/octet-stream")}).status_code == 400
    assert client.post("/api/vendor/documents", headers=hdr, data={"doc_type": "BIS_LICENCE", "title": "Fake"}, files={"file": ("cert.pdf", b"NOT_PDF", "application/pdf")}).status_code == 400
    good = client.post("/api/vendor/documents", headers=hdr, data={"doc_type": "BIS_LICENCE", "title": "Real"}, files={"file": ("cert.pdf", b"%PDF-1.4\n%%EOF", "application/pdf")})
    assert good.status_code == 201 and good.json()["status"] == "MANUAL_REQUIRED"


def test_checklist_confirmation_gate_and_override():
    _create_officer()
    _create_vendor("b@example.com")
    client = TestClient(app)
    otok = client.post("/auth/portal-login", json={"email": "officer@cpwd-example.gov.in", "password": "StrongPassword1!", "portal": "GOVT_OFFICER"}).json()["access_token"]
    vtok = client.post("/auth/portal-login", json={"email": "b@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    ohdr = {"Authorization": f"Bearer {otok}"}
    vhdr = {"Authorization": f"Bearer {vtok}"}

    t = client.post(
        "/api/tenders/",
        headers=ohdr,
        json={
            "tender_ref": "T-GATE-001",
            "title": "Test Gate",
            "department": "CPWD",
            "official_apply_url": "https://gem.gov.in/",
            "nit_text": "Requires active GST registration.",
            "evaluation_method": "L1",
            "submission_deadline": (date.today() + timedelta(days=5)).isoformat(),
        },
    ).json()
    client.post(f"/api/tenders/{t['id']}/bids", headers=vhdr, json={"quoted_price": 100.0})

    # Move deadline to yesterday so evaluation deadline gate passes (while checklist gate still blocks)
    db = SessionLocal()
    t_row = db.query(models.Tender).filter(models.Tender.id == t["id"]).first()
    t_row.submission_deadline = date.today() - timedelta(days=1)
    db.commit()
    db.close()

    assert client.post(f"/api/evaluation/tenders/{t['id']}/run", headers=ohdr).status_code == 409
    assert client.get(f"/api/tenders/{t['id']}", headers=ohdr).json()["checklist_confirmed"] is False

    assert client.post(f"/api/tenders/{t['id']}/confirm-checklist", headers=ohdr).status_code == 200
    r_eval = client.post(f"/api/evaluation/tenders/{t['id']}/run", headers=ohdr)
    assert r_eval.status_code == 200
    chk = r_eval.json()["bids"][0]["checks"][0]
    assert chk["status"] == "MANUAL_REQUIRED" and chk["is_simulated"] is True

    assert client.post(f"/api/evaluation/checks/{chk['id']}/manual-proof", headers=ohdr, data={"new_status": "PASS", "notes": "No file"}).status_code == 422
    r_ok = client.post(
        f"/api/evaluation/checks/{chk['id']}/manual-proof",
        headers=ohdr,
        data={"new_status": "PASS", "notes": "Verified GSTIN active on portal ref #8821"},
        files={"file": ("proof.pdf", b"%PDF-1.4\n%%EOF", "application/pdf")},
    )
    assert r_ok.status_code == 200 and r_ok.json()["rank_label"] == "L1"


def test_rules_engine_l1_and_qcbs():
    class Dummy:
        def __init__(self, **kw):
            self.__dict__.update(kw)

    r1 = Dummy(id=1, is_mandatory=True, weight=60.0)
    r2 = Dummy(id=2, is_mandatory=False, weight=40.0)
    t_l1 = Dummy(evaluation_method="L1", tech_weight=70.0, fin_weight=30.0)
    b1 = Dummy(quoted_price=350.0, checks=[Dummy(rule_id=1, status="PASS"), Dummy(rule_id=2, status="PASS")])
    b2 = Dummy(quoted_price=300.0, checks=[Dummy(rule_id=1, status="FAIL"), Dummy(rule_id=2, status="PASS")])
    b3 = Dummy(quoted_price=320.0, checks=[Dummy(rule_id=1, status="MANUAL_REQUIRED"), Dummy(rule_id=2, status="PASS")])
    evaluate_and_rank_bids(t_l1, [b1, b2, b3], [r1, r2])
    assert b1.rank_label == "L1" and b2.status == "DISQUALIFIED" and b3.status == "MANUAL_REQUIRED"

    t_q = Dummy(evaluation_method="QCBS", tech_weight=70.0, fin_weight=30.0)
    q1 = Dummy(quoted_price=100.0, checks=[Dummy(rule_id=1, status="PASS"), Dummy(rule_id=2, status="FAIL")])
    q2 = Dummy(quoted_price=110.0, checks=[Dummy(rule_id=1, status="PASS"), Dummy(rule_id=2, status="PASS")])
    evaluate_and_rank_bids(t_q, [q1, q2], [r1, r2])
    assert q2.rank_label == "QCBS #1" and q1.rank_label == "QCBS #2"


def test_tinyfish_error_parsing_and_failure_cases():
    resp = httpx.Response(
        403,
        json={"error": {"code": "FORBIDDEN", "message": "Feature requires beta enrollment"}, "request_id": "req-123"},
    )
    with pytest.raises(TinyFishAPIError) as exc_info:
        _raise_for_tinyfish_error(resp)
    assert "403" in str(exc_info.value) and "FORBIDDEN" in str(exc_info.value) and "req-123" in str(exc_info.value)
    assert is_blocked_response({"result": {"blocked_reason": "CAPTCHA encountered"}}) is not None
    assert asyncio.run(verify_bis_licence("CM/L-123", "IS 269", "BIS", "R1", mode="demo")).status == "MANUAL_REQUIRED"
    assert asyncio.run(verify_gstin("27AABCA1234F1Z5", "GST", "R2", mode="live")).status == "MANUAL_REQUIRED"


def test_expiry_alerts_deduplication(monkeypatch):
    monkeypatch.setattr("app.services.notification_service.send_email", lambda *a, **kw: (True, "ok"))
    _, vp = _create_vendor("exp@example.com")
    db = SessionLocal()
    db.add(models.VendorDocument(vendor_id=vp.id, doc_type="BIS_LICENCE", title="Expiring soon", expiry_date=date.today() + timedelta(days=20), status="MANUAL_REQUIRED"))
    db.commit()
    first = scan_document_expiries(db)
    second = scan_document_expiries(db)
    assert first["in_app_sent"] == 1 and first["emails_sent"] == 1
    assert second["in_app_sent"] == 0 and second["emails_sent"] == 0
    db.close()


def test_public_vendor_profile_auth_and_redaction():
    _create_officer()
    u1, vp1 = _create_vendor("owner@example.com", name="Owner Corp")
    _create_vendor("viewer@example.com", name="Viewer Corp")

    db = SessionLocal()
    vp = db.query(models.VendorProfile).filter(models.VendorProfile.id == vp1.id).first()
    vp.pan = "ABCDE1234F"
    vp.contact_phone = "+91-9800011122"
    vp.registered_address = "123 Industrial Road, Pune"
    vp.directors = "Alice Doe, Bob Rao"
    vp.annual_turnover_lakhs = 250.0
    db.add(
        models.VendorDocument(
            vendor_id=vp.id,
            doc_type="BIS_LICENCE",
            title="BIS Cert",
            doc_number="CM/L-9988776",
            status="MANUAL_REQUIRED",
        )
    )
    db.commit()
    db.close()

    client = TestClient(app)
    # 1. Anonymous request MUST return 401
    assert client.get(f"/api/vendor/public/{vp1.id}").status_code == 401

    owner_tok = client.post("/auth/portal-login", json={"email": "owner@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    viewer_tok = client.post("/auth/portal-login", json={"email": "viewer@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    officer_tok = client.post("/auth/portal-login", json={"email": "officer@cpwd-example.gov.in", "password": "StrongPassword1!", "portal": "GOVT_OFFICER"}).json()["access_token"]

    sensitive_keys = {"pan", "contact_phone", "gstin", "registered_address", "directors", "annual_turnover_lakhs"}

    # 2. Other vendor sees redacted profile & NO doc_number
    rv = client.get(f"/api/vendor/public/{vp1.id}", headers={"Authorization": f"Bearer {viewer_tok}"})
    assert rv.status_code == 200
    assert rv.json()["is_redacted"] is True
    for k in sensitive_keys:
        assert k not in rv.json()["profile"]
    assert "doc_number" not in rv.json()["verified_credentials"][0]

    # 3. Owner sees all sensitive fields & doc_number
    ro = client.get(f"/api/vendor/public/{vp1.id}", headers={"Authorization": f"Bearer {owner_tok}"})
    assert ro.status_code == 200 and ro.json()["is_redacted"] is False
    for k in sensitive_keys:
        assert k in ro.json()["profile"]
    assert ro.json()["verified_credentials"][0]["doc_number"] == "CM/L-9988776"

    # 4. Officer sees all sensitive fields & doc_number
    rg = client.get(f"/api/vendor/public/{vp1.id}", headers={"Authorization": f"Bearer {officer_tok}"})
    assert rg.status_code == 200 and rg.json()["is_redacted"] is False
    for k in sensitive_keys:
        assert k in rg.json()["profile"]
    assert rg.json()["verified_credentials"][0]["doc_number"] == "CM/L-9988776"


def test_bid_and_evaluation_deadline_and_status_gates():
    _create_officer()
    _create_vendor("bidder1@example.com", name="Bidder 1")
    client = TestClient(app)
    otok = client.post("/auth/portal-login", json={"email": "officer@cpwd-example.gov.in", "password": "StrongPassword1!", "portal": "GOVT_OFFICER"}).json()["access_token"]
    vtok = client.post("/auth/portal-login", json={"email": "bidder1@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    ohdr, vhdr = {"Authorization": f"Bearer {otok}"}, {"Authorization": f"Bearer {vtok}"}

    # Tender with NO deadline cannot be evaluated
    t_nodl = client.post(
        "/api/tenders/",
        headers=ohdr,
        json={"tender_ref": "T-DL-0", "title": "No Deadline", "department": "CPWD", "official_apply_url": "https://gem.gov.in/", "nit_text": "Requires active GST."},
    ).json()
    client.post(f"/api/tenders/{t_nodl['id']}/confirm-checklist", headers=ohdr)
    client.post(f"/api/tenders/{t_nodl['id']}/bids", headers=vhdr, json={"quoted_price": 100.0})
    assert client.post(f"/api/evaluation/tenders/{t_nodl['id']}/run", headers=ohdr).status_code == 409

    # Tender with FUTURE deadline accepts bids, blocks evaluation
    t_fut = client.post(
        "/api/tenders/",
        headers=ohdr,
        json={"tender_ref": "T-DL-1", "title": "Future DL", "department": "CPWD", "official_apply_url": "https://gem.gov.in/", "nit_text": "Requires active GST.", "submission_deadline": (date.today() + timedelta(days=3)).isoformat()},
    ).json()
    client.post(f"/api/tenders/{t_fut['id']}/confirm-checklist", headers=ohdr)
    assert client.post(f"/api/tenders/{t_fut['id']}/bids", headers=vhdr, json={"quoted_price": 120.0}).status_code == 201
    assert client.post(f"/api/evaluation/tenders/{t_fut['id']}/run", headers=ohdr).status_code == 409

    # Tender with TODAY deadline also blocks evaluation ("only after the deadline")
    db = SessionLocal()
    row = db.query(models.Tender).filter(models.Tender.id == t_fut["id"]).first()
    row.submission_deadline = date.today()
    db.commit()
    db.close()
    assert client.post(f"/api/evaluation/tenders/{t_fut['id']}/run", headers=ohdr).status_code == 409

    # Tender with PAST deadline rejects new bids (400) and allows evaluation (200)
    _create_vendor("late@example.com", name="Late Bidder")
    ltok = client.post("/auth/portal-login", json={"email": "late@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    lhdr = {"Authorization": f"Bearer {ltok}"}
    db = SessionLocal()
    row = db.query(models.Tender).filter(models.Tender.id == t_fut["id"]).first()
    row.submission_deadline = date.today() - timedelta(days=1)
    db.commit()
    db.close()
    assert client.post(f"/api/tenders/{t_fut['id']}/bids", headers=lhdr, json={"quoted_price": 90.0}).status_code == 400
    assert client.post(f"/api/evaluation/tenders/{t_fut['id']}/run", headers=ohdr).status_code == 200

    # EVALUATED and AWARDED tenders reject bids (409)
    assert client.post(f"/api/tenders/{t_fut['id']}/bids", headers=lhdr, json={"quoted_price": 85.0}).status_code == 409
    db = SessionLocal()
    row = db.query(models.Tender).filter(models.Tender.id == t_fut["id"]).first()
    row.status = "AWARDED"
    row.submission_deadline = date.today() + timedelta(days=10)
    db.commit()
    db.close()
    assert client.post(f"/api/tenders/{t_fut['id']}/bids", headers=lhdr, json={"quoted_price": 85.0}).status_code == 409


def test_public_tender_apis_hide_internal_fields():
    _create_officer()
    _create_vendor("tv@example.com", name="Tender Viewer")
    client = TestClient(app)
    otok = client.post("/auth/portal-login", json={"email": "officer@cpwd-example.gov.in", "password": "StrongPassword1!", "portal": "GOVT_OFFICER"}).json()["access_token"]
    vtok = client.post("/auth/portal-login", json={"email": "tv@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    ohdr, vhdr = {"Authorization": f"Bearer {otok}"}, {"Authorization": f"Bearer {vtok}"}

    t = client.post(
        "/api/tenders/",
        headers=ohdr,
        json={"tender_ref": "T-PRIV-001", "title": "Private Fields Test", "department": "CPWD", "official_apply_url": "https://gem.gov.in/", "nit_text": "Requires active GST."},
    ).json()
    db = SessionLocal()
    row = db.query(models.Tender).filter(models.Tender.id == t["id"]).first()
    row.ai_summary = "Internal evaluation rationale"
    row.ai_error = "Internal upstream error"
    row.awarded_bid_id = 42
    db.commit()
    db.close()

    hidden = ("ai_summary", "ai_error", "awarded_bid_id")
    # Anonymous GET / and GET /{id}
    for resp in (client.get("/api/tenders/").json()[0], client.get(f"/api/tenders/{t['id']}").json()):
        for field in hidden:
            assert field not in resp

    # Vendor GET /, GET /{id}, and GET /vendor/discover
    for resp in (
        client.get("/api/tenders/", headers=vhdr).json()[0],
        client.get(f"/api/tenders/{t['id']}", headers=vhdr).json(),
        client.get("/api/tenders/vendor/discover", headers=vhdr).json()[0],
    ):
        for field in hidden:
            assert field not in resp

    # Officer GET / and GET /{id} DO include internal fields
    for resp in (client.get("/api/tenders/", headers=ohdr).json()[0], client.get(f"/api/tenders/{t['id']}", headers=ohdr).json()):
        for field in hidden:
            assert field in resp
        assert resp["ai_summary"] == "Internal evaluation rationale"
        assert resp["awarded_bid_id"] == 42


def test_expired_vault_bis_document_flags_licence_check():
    _create_officer()
    _, vp = _create_vendor("expbis@example.com", name="Expired BIS Vendor")
    db = SessionLocal()
    db.add(
        models.VendorDocument(
            vendor_id=vp.id,
            doc_type="BIS_LICENCE",
            title="Expired BIS Licence (TEST)",
            doc_number="CM/L-EXP-001",
            expiry_date=date.today() - timedelta(days=10),
            status="EXPIRED",
        )
    )
    db.commit()
    db.close()

    client = TestClient(app)
    otok = client.post("/auth/portal-login", json={"email": "officer@cpwd-example.gov.in", "password": "StrongPassword1!", "portal": "GOVT_OFFICER"}).json()["access_token"]
    vtok = client.post("/auth/portal-login", json={"email": "expbis@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    ohdr, vhdr = {"Authorization": f"Bearer {otok}"}, {"Authorization": f"Bearer {vtok}"}

    t = client.post(
        "/api/tenders/",
        headers=ohdr,
        json={
            "tender_ref": "T-EXP-BIS-01",
            "title": "Cement Tender",
            "department": "CPWD",
            "official_apply_url": "https://gem.gov.in/",
            "nit_text": "Requires valid BIS licence IS 269:2015.",
            "submission_deadline": (date.today() + timedelta(days=2)).isoformat(),
        },
    ).json()
    client.post(f"/api/tenders/{t['id']}/confirm-checklist", headers=ohdr)
    client.post(f"/api/tenders/{t['id']}/bids", headers=vhdr, json={"quoted_price": 340.0, "claimed_bis_licence": "CM/L-EXP-001"})

    db = SessionLocal()
    row = db.query(models.Tender).filter(models.Tender.id == t["id"]).first()
    row.submission_deadline = date.today() - timedelta(days=1)
    db.commit()
    db.close()

    res = client.post(f"/api/evaluation/tenders/{t['id']}/run", headers=ohdr)
    assert res.status_code == 200
    bid = res.json()["bids"][0]
    bis_chk = next(c for c in bid["checks"] if c["check_key"].startswith("bis_"))
    assert bis_chk["status"] == "FLAGGED"
    assert bis_chk["is_simulated"] is False
    assert "EXPIRED" in bis_chk["agent_finding"]
    assert bid["status"] == "FLAGGED"

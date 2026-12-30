import asyncio
import os
import sys
import tempfile
from datetime import date, timedelta
from pathlib import Path

import pytest
from pydantic import ValidationError

# Configure isolated test environment BEFORE importing app modules
TMP_DIR = tempfile.mkdtemp(prefix="tenderlens_test_")
os.environ["ENV"] = "local"
os.environ["SECRET_KEY"] = "test-secret-key-for-pytest-only-32-chars-minimum"
os.environ["DATABASE_URL"] = f"sqlite:///{Path(TMP_DIR) / 'test.db'}"
os.environ["STORAGE_DIR"] = str(Path(TMP_DIR) / "storage")
os.environ["SEED_DEMO"] = "false"
os.environ["VERIFICATION_MODE"] = "demo"
os.environ["GEMINI_API_KEY"] = ""
os.environ["GROQ_API_KEY"] = ""
os.environ["TINYFISH_API_KEY"] = ""

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient
from app import models, utils
from app.config import Settings
from app.database import Base, SessionLocal, engine
from app.main import app
from app.services.ai_provider import _strict_local_extract_nit
from app.services.notification_service import scan_document_expiries
from app.services.rules_engine import evaluate_and_rank_bids
from app.services.security import rate_limiter
from app.services.verifiers.bis import verify_bis_licence
from app.services.verifiers.gst import verify_gstin
from app.services.verifiers.base import is_blocked_response


@pytest.fixture(autouse=True)
def reset_db():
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
    # Public officer registration removed
    r1 = client.post("/auth/register/govt", json={"email": "x@y.com", "password": "Password123!"})
    assert r1.status_code == 404
    # Unauthenticated /media removed
    r2 = client.get("/media/vendor_docs/secret.pdf")
    assert r2.status_code == 404
    # Invite officer blocked without officer auth
    r3 = client.post(
        "/users/invite-officer",
        json={"email": "o@gov.in", "password": "Password123!", "full_name": "X", "department": "D", "officer_id": "1"},
    )
    assert r3.status_code == 401


def test_otp_signup_session_revocation_and_role_isolation(monkeypatch):
    sent = {}

    def fake_email(to_email, subject, body_text, log_body_on_local=False):
        sent["email"] = to_email
        sent["body"] = body_text
        return True, "captured"

    monkeypatch.setattr("app.routers.auth.send_email", fake_email)
    client = TestClient(app)

    # Request OTP
    r = client.post(
        "/auth/signup/request-otp",
        json={
            "email": "new@example.com",
            "password": "Password123!",
            "full_name": "New Vendor",
            "company_name": "NewCo Pvt Ltd",
        },
    )
    assert r.status_code == 202
    assert "otp" not in r.json().get("message", "").lower() or "verification OTP" in r.json()["message"]

    # Extract 6-digit OTP from fake email
    import re
    otp = re.search(r"\b(\d{6})\b", sent["body"]).group(1)

    # Wrong OTP increments attempts and fails
    bad = client.post("/auth/signup/verify-otp", json={"email": "new@example.com", "otp_code": "000000"})
    assert bad.status_code == 400

    # Valid OTP activates vendor & issues JWT with jti session
    ok = client.post("/auth/signup/verify-otp", json={"email": "new@example.com", "otp_code": otp})
    assert ok.status_code == 201
    token = ok.json()["access_token"]
    assert ok.json()["role"] == "VENDOR"
    hdr = {"Authorization": f"Bearer {token}"}

    # Vendor cannot access govt endpoints
    assert client.get("/api/analytics/govt-dashboard", headers=hdr).status_code == 403

    # Vendor cannot read another user's record
    other_u, _ = _create_vendor("other@example.com")
    assert client.get(f"/users/{other_u.id}", headers=hdr).status_code == 403

    # Logout revokes session so token stops working immediately!
    assert client.post("/auth/logout", headers=hdr).status_code == 200
    assert client.get("/auth/me", headers=hdr).status_code == 401


def test_no_invented_nit_defaults():
    res = _strict_local_extract_nit("Supply of general office stationery items for district HQ.")
    assert res.rules == []

    res2 = _strict_local_extract_nit("Must have active GST and minimum annual turnover of 80 lakh and 5 years experience.")
    types = {r.rule_type for r in res2.rules}
    assert "GST_ACTIVE" in types
    assert "MIN_TURNOVER" in types
    assert "MIN_EXPERIENCE" in types
    assert "LICENCE_VALID" not in types  # No IS code invented!
    to_rule = next(r for r in res2.rules if r.rule_type == "MIN_TURNOVER")
    assert float(to_rule.required_value) == 80.0
    exp_rule = next(r for r in res2.rules if r.rule_type == "MIN_EXPERIENCE")
    assert exp_rule.required_value == "5"


def test_upload_validation_and_never_fake_pass():
    _create_vendor("u@example.com")
    client = TestClient(app)
    tok = client.post("/auth/portal-login", json={"email": "u@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    hdr = {"Authorization": f"Bearer {tok}"}

    # Reject disallowed extension
    bad_ext = client.post(
        "/api/vendor/documents",
        headers=hdr,
        data={"doc_type": "BIS_LICENCE", "title": "Bad"},
        files={"file": ("malware.exe", b"MZ1234", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    # Reject fake PDF magic bytes
    bad_magic = client.post(
        "/api/vendor/documents",
        headers=hdr,
        data={"doc_type": "BIS_LICENCE", "title": "FakePDF"},
        files={"file": ("cert.pdf", b"NOT_A_REAL_PDF", "application/pdf")},
    )
    assert bad_magic.status_code == 400

    # Valid minimal PDF stays MANUAL_REQUIRED (never fakes PASS)
    good = client.post(
        "/api/vendor/documents",
        headers=hdr,
        data={"doc_type": "BIS_LICENCE", "title": "RealPDF"},
        files={"file": ("cert.pdf", b"%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF", "application/pdf")},
    )
    assert good.status_code == 201
    assert good.json()["status"] == "MANUAL_REQUIRED"
    assert good.json()["vendor_confirmed"] is False


def test_checklist_confirmation_gate_and_override():
    _create_officer()
    _, vp = _create_vendor("b@example.com")
    client = TestClient(app)
    otok = client.post("/auth/portal-login", json={"email": "officer@cpwd-example.gov.in", "password": "StrongPassword1!", "portal": "GOVT_OFFICER"}).json()["access_token"]
    vtok = client.post("/auth/portal-login", json={"email": "b@example.com", "password": "StrongPassword1!", "portal": "VENDOR"}).json()["access_token"]
    ohdr = {"Authorization": f"Bearer {otok}"}
    vhdr = {"Authorization": f"Bearer {vtok}"}

    # Create tender with explicit GST rule
    t = client.post(
        "/api/tenders/",
        headers=ohdr,
        json={
            "tender_ref": "T-GATE-001",
            "title": "Test Gate Tender",
            "department": "CPWD",
            "official_apply_url": "https://gem.gov.in/",
            "nit_text": "Requires active GST registration.",
            "evaluation_method": "L1",
        },
    ).json()
    assert t["checklist_confirmed"] is False
    client.post(f"/api/tenders/{t['id']}/bids", headers=vhdr, json={"quoted_price": 100.0})

    # Running evaluation BEFORE confirmation MUST fail with 409 and NOT auto-confirm!
    r_blocked = client.post(f"/api/evaluation/tenders/{t['id']}/run", headers=ohdr)
    assert r_blocked.status_code == 409
    assert client.get(f"/api/tenders/{t['id']}").json()["checklist_confirmed"] is False

    # Officer explicitly confirms -> now evaluation runs (demo mode -> MANUAL_REQUIRED + is_simulated)
    assert client.post(f"/api/tenders/{t['id']}/confirm-checklist", headers=ohdr).status_code == 200
    r_eval = client.post(f"/api/evaluation/tenders/{t['id']}/run", headers=ohdr)
    assert r_eval.status_code == 200
    chk = r_eval.json()["bids"][0]["checks"][0]
    assert chk["status"] == "MANUAL_REQUIRED"
    assert chk["is_simulated"] is True

    # Override WITHOUT file fails (422)
    r_no_file = client.post(
        f"/api/evaluation/checks/{chk['id']}/manual-proof",
        headers=ohdr,
        data={"new_status": "PASS", "notes": "Verified on GST site"},
    )
    assert r_no_file.status_code == 422

    # Override WITH real PDF + written reason succeeds and updates rank to L1!
    r_ok = client.post(
        f"/api/evaluation/checks/{chk['id']}/manual-proof",
        headers=ohdr,
        data={"new_status": "PASS", "notes": "Verified GSTIN active on portal ref #8821"},
        files={"file": ("proof.pdf", b"%PDF-1.4\n%%EOF", "application/pdf")},
    )
    assert r_ok.status_code == 200
    assert r_ok.json()["bid_status"] == "QUALIFIED"
    assert r_ok.json()["rank_label"] == "L1"


def test_rules_engine_l1_and_qcbs():
    class Dummy:
        def __init__(self, **kw):
            self.__dict__.update(kw)

    r1 = Dummy(id=1, is_mandatory=True, weight=60.0)
    r2 = Dummy(id=2, is_mandatory=False, weight=40.0)

    # L1 test
    t_l1 = Dummy(evaluation_method="L1", tech_weight=70.0, fin_weight=30.0)
    b1 = Dummy(quoted_price=350.0, checks=[Dummy(rule_id=1, status="PASS"), Dummy(rule_id=2, status="PASS")])
    b2 = Dummy(quoted_price=300.0, checks=[Dummy(rule_id=1, status="FAIL"), Dummy(rule_id=2, status="PASS")])
    b3 = Dummy(quoted_price=320.0, checks=[Dummy(rule_id=1, status="MANUAL_REQUIRED"), Dummy(rule_id=2, status="PASS")])
    evaluate_and_rank_bids(t_l1, [b1, b2, b3], [r1, r2])
    assert b1.status == "QUALIFIED" and b1.rank_label == "L1"
    assert b2.status == "DISQUALIFIED"
    assert b3.status == "MANUAL_REQUIRED"

    # QCBS test
    t_q = Dummy(evaluation_method="QCBS", tech_weight=70.0, fin_weight=30.0)
    q1 = Dummy(quoted_price=100.0, checks=[Dummy(rule_id=1, status="PASS"), Dummy(rule_id=2, status="FAIL")])  # tech=60, fin=100 -> 72
    q2 = Dummy(quoted_price=110.0, checks=[Dummy(rule_id=1, status="PASS"), Dummy(rule_id=2, status="PASS")])  # tech=100, fin=90.91 -> 97.27
    evaluate_and_rank_bids(t_q, [q1, q2], [r1, r2])
    assert q2.rank_label == "QCBS #1"
    assert q1.rank_label == "QCBS #2"


def test_tinyfish_failure_and_captcha_handling():
    assert is_blocked_response({"result": {"blocked_reason": "CAPTCHA encountered"}}) is not None
    assert is_blocked_response({"status": "error"}) is not None

    r_bis = asyncio.run(verify_bis_licence("CM/L-123", "IS 269", "BIS", "R1", mode="demo"))
    assert r_bis.status == "MANUAL_REQUIRED" and r_bis.is_simulated is True

    r_gst = asyncio.run(verify_gstin("27AABCA1234F1Z5", "GST", "R2", mode="live"))
    # No TINYFISH_API_KEY configured -> must fail open to MANUAL_REQUIRED!
    assert r_gst.status == "MANUAL_REQUIRED"


def test_expiry_alerts_deduplication(monkeypatch):
    monkeypatch.setattr("app.services.notification_service.send_email", lambda *a, **kw: (True, "ok"))
    _, vp = _create_vendor("exp@example.com")
    db = SessionLocal()
    db.add(
        models.VendorDocument(
            vendor_id=vp.id,
            doc_type="BIS_LICENCE",
            title="Expiring in 20 days",
            expiry_date=date.today() + timedelta(days=20),
            status="MANUAL_REQUIRED",
        )
    )
    db.commit()

    first = scan_document_expiries(db)
    second = scan_document_expiries(db)
    assert first["in_app_sent"] == 1 and first["emails_sent"] == 1
    assert second["in_app_sent"] == 0 and second["emails_sent"] == 0
    db.close()

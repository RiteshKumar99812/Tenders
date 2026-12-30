import json
import os
from datetime import date, datetime, timedelta, timezone
from sqlalchemy.orm import Session
from .. import models, utils
from .notification_service import log_audit, recompute_vendor_readiness, scan_document_expiries


async def seed_database(db: Session) -> None:
    """
    Runs ONLY when SEED_DEMO=true.
    Reads optional DEMO_OFFICER_PASSWORD / DEMO_VENDOR_PASSWORD from env (never hardcoded).
    NEVER generates fake portal screenshots or fake PASS verifications.
    """
    if db.query(models.User).count() > 0:
        return

    officer_pw = os.environ.get("DEMO_OFFICER_PASSWORD")
    vendor_pw = os.environ.get("DEMO_VENDOR_PASSWORD")
    if not officer_pw or not vendor_pw:
        print("SEED_DEMO=true skipped: set DEMO_OFFICER_PASSWORD and DEMO_VENDOR_PASSWORD in env.")
        return

    today = date.today()
    officer = models.User(
        email="officer@demo.tenderlens.local",
        password=utils.Hash(officer_pw),
        full_name="Demo Evaluation Officer",
        role="GOVT_OFFICER",
        department="Demo Public Works Dept",
        officer_id="DEMO-OFF-001",
        email_verified=True,
    )
    db.add(officer)
    db.flush()

    demos = [
        ("vendor.a@demo.tenderlens.local", "Apex Cement (Demo)", "27AABCA1234F1Z5", "Plot 42, MIDC Taloja, Navi Mumbai", "+91-9820111222", "Arjun Mehta, Vikram Kulkarni", today - timedelta(days=20), "EXPIRED"),
        ("vendor.b@demo.tenderlens.local", "BharatBuild Materials (Demo)", "07AAACB5678G1Z2", "Okhla Phase II, New Delhi", "+91-9811223344", "Sunita Sharma", today + timedelta(days=400), "MANUAL_REQUIRED"),
        ("vendor.c@demo.tenderlens.local", "Deccan Aggregates (Demo)", "36AAACD9012H1Z8", "Jubilee Hills, Hyderabad", "+91-9848055667", "Karthik Reddy", today + timedelta(days=25), "EXPIRING_SOON"),
        ("vendor.d@demo.tenderlens.local", "Delta Rapid Traders (Demo)", "27AABCD3456J1Z1", "Plot 42, MIDC Taloja, Navi Mumbai", "+91-9820111222", "Vikram Kulkarni", today + timedelta(days=180), "MANUAL_REQUIRED"),
    ]
    vps = []
    for email, cname, gstin, addr, phone, dirs, exp_dt, doc_st in demos:
        u = models.User(email=email, password=utils.Hash(vendor_pw), full_name=cname, role="VENDOR", email_verified=True)
        db.add(u)
        db.flush()
        vp = models.VendorProfile(
            user_id=u.id,
            company_name=cname,
            headline="Demo Supplier Record",
            category="Construction Materials",
            gstin=gstin,
            registered_address=addr,
            contact_phone=phone,
            directors=dirs,
            city="India",
            state="Demo",
            verification_status="PENDING",
        )
        db.add(vp)
        db.flush()
        db.add(
            models.VendorDocument(
                vendor_id=vp.id,
                doc_type="BIS_LICENCE",
                title="BIS Licence (Demo Claim)",
                doc_number=f"DEMO-{vp.id}",
                extracted_expiry_date=exp_dt,
                expiry_date=exp_dt,
                vendor_confirmed=True,
                status=doc_st,
                is_simulated=True,
                verification_notes="SIMULATED demo seed record — not verified on a live registry.",
            )
        )
        recompute_vendor_readiness(db, vp)
        vps.append(vp)

    tender = models.Tender(
        tender_ref="DEMO/GEM/2026/001",
        title="Supply of OPC 43 Grade Cement (SIMULATED DEMO TENDER)",
        department="Demo Public Works Dept",
        category="Construction Materials",
        portal_name="GeM",
        official_apply_url="https://gem.gov.in/",
        description="Illustrative tender mirroring TenderLens deck Slide 3. Rules are NOT auto-confirmed.",
        price_benchmark=368.0,
        price_unit="per bag",
        evaluation_method="L1",
        submission_deadline=today + timedelta(days=14),
        status="OPEN",
        checklist_confirmed=False,
        verification_mode_used="demo",
        created_by_id=officer.id,
    )
    db.add(tender)
    db.flush()

    for code, rtype, title, req in [
        ("R1", "LICENCE_VALID", "Valid BIS Licence (from NIT)", ""),
        ("R2", "GST_ACTIVE", "Active GSTIN", "ACTIVE"),
        ("R3", "NO_COLLUSION", "No Shared Address/Phone/Director", "UNIQUE_ENTITY"),
    ]:
        db.add(models.TenderRule(tender_id=tender.id, rule_code=code, rule_type=rtype, title=title, required_value=req))

    for vp, price in zip(vps, [340.0, 365.0, 372.0, 290.0]):
        db.add(models.Bid(tender_id=tender.id, vendor_id=vp.id, quoted_price=price, price_unit="per bag", claimed_gstin=vp.gstin, status="SUBMITTED"))

    log_audit(db, "DEMO_SEEDED", "SYSTEM", "seed", "Seeded demo data (SIMULATED, SEED_DEMO=true)", actor=officer)
    db.commit()
    scan_document_expiries(db)

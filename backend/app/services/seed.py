import asyncio
import json
from datetime import date, datetime, timedelta, timezone
from sqlalchemy.orm import Session
from .. import models, utils
from .ai_models import generate_tender_executive_summary, generate_vendor_improvement_plan
from .evidence_gen import generate_evidence_screenshot
from .notification_service import log_audit, recompute_vendor_readiness, scan_document_expiries
from .rules_engine import evaluate_and_rank_bids
from .verification_agents import run_all_agents_for_bid


async def seed_database(db: Session) -> None:
    """Seeds TenderLens with realistic Indian procurement demo data (idempotent)."""
    if db.query(models.User).count() > 0:
        return

    today = date.today()

    # 1. Government Officers
    officer = models.User(
        email="officer@pwd.gov.in",
        password=utils.Hash("govt123"),
        full_name="Rajeshwar Nair, IAS",
        phone_number="+91-11-23061234",
        role="GOVT_OFFICER",
        department="Central Public Works Department (CPWD)",
        officer_id="CPWD-PROC-2041",
    )
    db.add(officer)
    db.flush()

    # 2. Four Cement Vendors mirroring PPT Slide 3 + 1 IT QCBS Vendor
    vendors_spec = [
        {
            "email": "apex@apexinfra.in",
            "full_name": "Arjun Mehta",
            "phone": "+91-9820111222",
            "company_name": "Apex Cement & Infra Pvt Ltd",
            "headline": "OPC 43/53 Cement Supplier | Serving State PWD & Highway Projects",
            "about": "Mid-size construction materials supplier operating across Maharashtra and Gujarat with 7+ years of public works execution.",
            "category": "Construction Materials",
            "gstin": "27AABCA1234F1Z5",
            "cin": "U26940MH2018PTC309412",
            "address": "Plot 42, MIDC Industrial Estate, Taloja, Navi Mumbai",
            "city": "Navi Mumbai",
            "state": "Maharashtra",
            "directors": "Arjun Mehta, Vikram Kulkarni",
            "is_msme": True,
            "years": 7,
            "turnover": 185.0,
            "bis_doc": ("CM/L-7841209", "IS 269:2015", today - timedelta(days=760), today - timedelta(days=30), "EXPIRED"),
            "iso_doc": ("ISO-9001-MH-221", "ISO 9001:2015", today - timedelta(days=400), today + timedelta(days=45), "EXPIRING_SOON"),
            "exps": [
                ("OPC 43 Cement Supply — Pune Ring Road Pkg 2", "Maharashtra PWD", 112.0, 2024, "PWD/PN/2024/118"),
                ("Bulk Cement for District Hospital Annex", "NHM Maharashtra", 68.5, 2023, "NHM/2023/089"),
            ],
        },
        {
            "email": "shree@bharatbuild.in",
            "full_name": "Sunita Sharma",
            "phone": "+91-9811223344",
            "company_name": "BharatBuild Materials Ltd",
            "headline": "BIS-Certified OPC & PPC Cement Manufacturer | GeM Gold Verified Supplier",
            "about": "Leading MSME-partnered cement & building materials manufacturer with zero disqualification history across 14 CPWD and NHAI tenders.",
            "category": "Construction Materials",
            "gstin": "07AAACB5678G1Z2",
            "cin": "L26941DL2012PLC234890",
            "address": "Sector 18, Okhla Industrial Area Phase II, New Delhi",
            "city": "New Delhi",
            "state": "Delhi",
            "directors": "Sunita Sharma, Deepak Agarwal",
            "is_msme": True,
            "years": 12,
            "turnover": 640.0,
            "bis_doc": ("CM/L-9023411", "IS 269:2015", today - timedelta(days=200), today + timedelta(days=520), "VERIFIED"),
            "iso_doc": ("ISO-9001-DL-998", "ISO 9001:2015", today - timedelta(days=180), today + timedelta(days=340), "VERIFIED"),
            "exps": [
                ("OPC 53 Cement Supply — Delhi Metro Feeder Stations", "DMRC", 320.0, 2025, "DMRC/CIV/2025/44"),
                ("TMT & Cement Package — AIIMS Satellite Campus", "CPWD Delhi", 245.0, 2024, "CPWD/DL/2024/309"),
                ("Rural Highway Concrete Grade Supply", "PMGSY Haryana", 148.0, 2023, "PMGSY/HR/2023/12"),
            ],
        },
        {
            "email": "ops@deccanstone.in",
            "full_name": "Karthik Reddy",
            "phone": "+91-9848055667",
            "company_name": "Deccan Aggregates & Cement Co.",
            "headline": "ISO 9001 Certified Cement & Ready-Mix Supplier | South & Central India",
            "about": "Integrated cement grinding and aggregate supply enterprise delivering compliant bulk materials to smart city and railway tenders.",
            "category": "Construction Materials",
            "gstin": "36AAACD9012H1Z8",
            "cin": "U26942TG2015PTC098765",
            "address": "H.No 8-2-293, Jubilee Hills Road 36, Hyderabad",
            "city": "Hyderabad",
            "state": "Telangana",
            "directors": "Karthik Reddy, Lakshmi Narayanan",
            "is_msme": False,
            "years": 10,
            "turnover": 510.0,
            "bis_doc": ("CM/L-8834512", "IS 269:2015", today - timedelta(days=150), today + timedelta(days=28), "EXPIRING_SOON"),
            "iso_doc": ("ISO-9001-TS-410", "ISO 9001:2015", today - timedelta(days=250), today + timedelta(days=210), "VERIFIED"),
            "exps": [
                ("Bulk Cement Supply — Hyderabad Elevated Corridor", "HMDA", 275.0, 2024, "HMDA/2024/772"),
                ("Railway Sleeper Grade Cement Lot", "South Central Railway", 190.0, 2023, "SCR/2023/554"),
            ],
        },
        {
            "email": "bids@deltaenterprise.in",
            "full_name": "Vikram Kulkarni",
            "phone": "+91-9820111222",  # Shared phone with Vendor A!
            "company_name": "Delta Rapid Traders LLP",
            "headline": "Value Infrastructure Trading & Bulk Materials Logistics",
            "about": "Aggressive-pricing bulk materials trading firm supplying regional infrastructure contractors.",
            "category": "Construction Materials",
            "gstin": "27AABCD3456J1Z1",
            "cin": "AAB-8821",
            "address": "Plot 42, MIDC Industrial Estate, Taloja, Navi Mumbai",  # Shared address with Vendor A!
            "city": "Navi Mumbai",
            "state": "Maharashtra",
            "directors": "Vikram Kulkarni, Neha Desai",  # Shared director with Vendor A!
            "is_msme": True,
            "years": 4,
            "turnover": 95.0,
            "bis_doc": ("CM/L-7910023", "IS 269:2015", today - timedelta(days=90), today + timedelta(days=260), "VERIFIED"),
            "iso_doc": None,
            "exps": [
                ("Municipal Drain Repair Supply Lot", "Panvel Municipal Corp", 42.0, 2024, "PMC/2024/19"),
            ],
        },
        {
            "email": "cloud@kaveritech.in",
            "full_name": "Meera Iyer",
            "phone": "+91-9900114455",
            "company_name": "Kaveri GovCloud Systems Pvt Ltd",
            "headline": "CERT-In Empanelled Cloud & Cybersecurity Integrator | MeitY Partner",
            "about": "Specializes in sovereign cloud migrations, SOC monitoring, and DPDPA-compliant citizen portals for ministries.",
            "category": "IT & Cloud Services",
            "gstin": "29AAACK7788M1Z4",
            "cin": "U72200KA2017PTC104321",
            "address": "Outer Ring Road, Bellandur, Bengaluru",
            "city": "Bengaluru",
            "state": "Karnataka",
            "directors": "Meera Iyer, Sandeep Rao",
            "is_msme": True,
            "years": 8,
            "turnover": 420.0,
            "bis_doc": ("CM/L-IT-00192", "ISO 27001:2022", today - timedelta(days=120), today + timedelta(days=410), "VERIFIED"),
            "iso_doc": ("ISO-9001-KA-881", "ISO 9001:2015", today - timedelta(days=100), today + timedelta(days=390), "VERIFIED"),
            "exps": [
                ("State e-District Cloud Hosting & SOC", "e-Governance Karnataka", 210.0, 2025, "CEG/2025/09"),
                ("Digital Land Records API Modernization", "NIC State Cell", 155.0, 2024, "NIC/2024/112"),
            ],
        },
    ]

    vendor_profiles = []
    for vs in vendors_spec:
        u = models.User(
            email=vs["email"],
            password=utils.Hash("vendor123"),
            full_name=vs["full_name"],
            phone_number=vs["phone"],
            role="VENDOR",
        )
        db.add(u)
        db.flush()

        vp = models.VendorProfile(
            user_id=u.id,
            company_name=vs["company_name"],
            headline=vs["headline"],
            about=vs["about"],
            category=vs["category"],
            gstin=vs["gstin"],
            cin=vs["cin"],
            is_msme=vs["is_msme"],
            registered_address=vs["address"],
            city=vs["city"],
            state=vs["state"],
            contact_phone=vs["phone"],
            directors=vs["directors"],
            years_in_business=vs["years"],
            annual_turnover_lakhs=vs["turnover"],
            verification_status="VERIFIED",
        )
        db.add(vp)
        db.flush()

        # BIS doc
        b_num, b_code, b_from, b_to, b_status = vs["bis_doc"]
        bis_proof = generate_evidence_screenshot(
            filename_prefix=f"seed_bis_v{vp.id}",
            registry_title="BIS Licence Vault Verification",
            source_url=f"https://www.manakonline.in/MANAK/ApplicationLicenceSearch?cml={b_num}",
            status=b_status,
            fields={
                "Vendor": vp.company_name,
                "Licence No.": b_num,
                "IS / Standard": b_code,
                "Valid From": str(b_from),
                "Valid To": str(b_to),
            },
            finding="Active on public registry." if b_status == "VERIFIED" else ("Expiring soon — renewal alert triggered." if b_status == "EXPIRING_SOON" else f"EXPIRED on {b_to}."),
            confidence=0.98,
        )
        db.add(
            models.VendorDocument(
                vendor_id=vp.id,
                doc_type="BIS_LICENCE",
                doc_number=b_num,
                title=f"BIS Licence ({b_code})",
                issuing_authority="Bureau of Indian Standards (BIS)",
                product_code=b_code,
                issue_date=b_from,
                expiry_date=b_to,
                status=b_status,
                verification_notes="Seeded BIS verification check.",
                source_url=f"https://www.manakonline.in/MANAK/ApplicationLicenceSearch?cml={b_num}",
                proof_image_path=bis_proof,
                confidence=0.98,
                ai_model_used="TenderLens Local NLP Engine",
                verified_at=datetime.now(timezone.utc),
            )
        )

        # GST doc
        db.add(
            models.VendorDocument(
                vendor_id=vp.id,
                doc_type="GST_CERT",
                doc_number=vs["gstin"],
                title="GST Registration Certificate (REG-06)",
                issuing_authority="GST Council / CBIC India",
                issue_date=today - timedelta(days=600),
                expiry_date=today + timedelta(days=500),
                status="VERIFIED",
                verification_notes="GSTIN verified active.",
                source_url=f"https://services.gst.gov.in/services/searchtp?gstin={vs['gstin']}",
                confidence=0.99,
                ai_model_used="TenderLens Local NLP Engine",
                verified_at=datetime.now(timezone.utc),
            )
        )

        # Optional ISO doc
        if vs["iso_doc"]:
            i_num, i_code, i_from, i_to, i_status = vs["iso_doc"]
            db.add(
                models.VendorDocument(
                    vendor_id=vp.id,
                    doc_type="ISO_9001",
                    doc_number=i_num,
                    title=f"Quality Management ({i_code})",
                    issuing_authority="Accredited ISO Registrar",
                    product_code=i_code,
                    issue_date=i_from,
                    expiry_date=i_to,
                    status=i_status,
                    verification_notes="Quality certification verified.",
                    confidence=0.95,
                    ai_model_used="TenderLens Local NLP Engine",
                    verified_at=datetime.now(timezone.utc),
                )
            )

        for title, dept, val, yr, ref in vs["exps"]:
            db.add(
                models.VendorExperience(
                    vendor_id=vp.id,
                    project_title=title,
                    client_department=dept,
                    category=vs["category"],
                    contract_value_lakhs=val,
                    completion_year=yr,
                    status="COMPLETED",
                    work_order_ref=ref,
                )
            )

        recompute_vendor_readiness(db, vp)
        vendor_profiles.append(vp)

    db.flush()

    # 3. Tender 1: Slide 3 Cement Bids Case Study (L1)
    t_cement = models.Tender(
        tender_ref="GEM/2026/B/749201",
        title="Supply of 25,000 Bags OPC 43 Grade Cement (IS 269:2015)",
        department="Central Public Works Department (CPWD)",
        category="Construction Materials",
        portal_name="GeM",
        official_apply_url="https://gem.gov.in/view_contracts?bid=GEM/2026/B/749201",
        description="Bulk procurement of OPC 43 grade cement bags for regional highway culvert and government hospital expansion works.",
        nit_text="NIT mandates active BIS licence covering IS 269:2015, active GSTIN/MCA status, non-debarment affidavit, minimum average annual turnover of Rs 50 lakh, minimum 3 years experience in cement supply, ISO 9001 quality certificate, price sanity benchmark Rs 368 per bag, and strict anti-collusion compliance.",
        estimated_value_lakhs=92.0,
        emd_amount=184000.0,
        price_benchmark=368.0,
        price_unit="per bag",
        evaluation_method="L1",
        submission_deadline=today + timedelta(days=14),
        status="EVALUATED",
        checklist_confirmed=True,
        created_by_id=officer.id,
    )
    db.add(t_cement)
    db.flush()

    cement_rules = [
        ("R1", "LICENCE_VALID", "Valid BIS Licence covering IS 269:2015", "IS 269:2015", True, 25.0, "Clause 3.1"),
        ("R2", "GST_ACTIVE", "Active GSTIN & MCA Company Status", "ACTIVE", True, 15.0, "Clause 2.2"),
        ("R3", "NOT_DEBARRED", "No Active Debarment / Blacklisting", "NOT_DEBARRED", True, 15.0, "Clause 2.4"),
        ("R4", "MIN_TURNOVER", "Minimum Annual Turnover ≥ ₹50 Lakh", "50", True, 15.0, "Clause 4.1"),
        ("R5", "MIN_EXPERIENCE", "Minimum 3 Years Cement Supply Experience", "3", True, 10.0, "Clause 4.3"),
        ("R6", "DOC_REQUIRED", "Valid ISO 9001 Quality Certification", "ISO_9001", False, 10.0, "Clause 3.4"),
        ("R7", "PRICE_BENCHMARK", "Price Reasonableness vs GeM Benchmark (₹368/bag)", "-18% to +25%", False, 5.0, "Clause 5.2"),
        ("R8", "NO_COLLUSION", "No Shared Address / Phone / Director Across Bidders", "UNIQUE_ENTITY", False, 5.0, "Clause 6.1"),
    ]
    c_rule_objs = []
    for code, rtype, title, req_val, mand, wt, clause in cement_rules:
        ro = models.TenderRule(
            tender_id=t_cement.id,
            rule_code=code,
            rule_type=rtype,
            title=title,
            description=f"{title} verified deterministically from public registries.",
            required_value=req_val,
            is_mandatory=mand,
            weight=wt,
            source_clause=clause,
        )
        db.add(ro)
        c_rule_objs.append(ro)
    db.flush()

    # Exact illustrative prices from PPT Slide 3: A=340, B=365, C=372, D=290
    cement_bids_data = [
        (vendor_profiles[0], 340.0, "CM/L-7841209", "GEM-BID-A01"),  # Expired BIS -> Disqualified
        (vendor_profiles[1], 365.0, "CM/L-9023411", "GEM-BID-B02"),  # All pass -> Qualified L1
        (vendor_profiles[2], 372.0, "CM/L-8834512", "GEM-BID-C03"),  # All pass -> Qualified L2
        (vendor_profiles[3], 290.0, "CM/L-7910023", "GEM-BID-D04"),  # Low price + shares addr/phone/director with A -> Flagged
    ]
    cement_bids = []
    for vp, price, bis, pref in cement_bids_data:
        b = models.Bid(
            tender_id=t_cement.id,
            vendor_id=vp.id,
            quoted_price=price,
            price_unit="per bag",
            technical_proposal=f"Supply commitment from {vp.company_name} with delivery within 10 business days of work order.",
            claimed_bis_licence=bis,
            claimed_gstin=vp.gstin,
            claimed_turnover_lakhs=vp.annual_turnover_lakhs,
            claimed_years_exp=vp.years_in_business,
            portal_bid_ref=pref,
            status="SUBMITTED",
        )
        db.add(b)
        cement_bids.append(b)
    db.flush()

    # Run the real async verification agents + deterministic rules engine on the seeded Cement tender!
    vendor_map = {v.id: v for v in vendor_profiles}

    for b in cement_bids:
        v = vendor_map[b.vendor_id]
        docs = db.query(models.VendorDocument).filter(models.VendorDocument.vendor_id == v.id).all()
        outs = await run_all_agents_for_bid(b, v, docs, t_cement, cement_bids, vendor_map, c_rule_objs)
        for out in outs:
            chk = models.VerificationCheck(
                bid_id=b.id,
                rule_id=out["rule_id"],
                agent_name=out["agent_name"],
                check_key=out["check_key"],
                requirement_text=out["requirement_text"],
                vendor_claim=out["vendor_claim"],
                agent_finding=out["agent_finding"],
                status=out["status"],
                source_name=out["source_name"],
                source_url=out["source_url"],
                valid_from=out["valid_from"],
                valid_to=out["valid_to"],
                confidence=out["confidence"],
                raw_json=out["raw_json"],
            )
            db.add(chk)
            db.flush()
            if out.get("proof_path"):
                db.add(
                    models.EvidenceArtifact(
                        check_id=chk.id,
                        artifact_type="AGENT_SCREENSHOT",
                        file_path=out["proof_path"],
                        source_url=out["source_url"],
                        notes=f"Auto-captured by {out['agent_name']}",
                    )
                )
    db.flush()

    evaluate_and_rank_bids(t_cement, cement_bids, c_rule_objs)
    summary, model_used = generate_tender_executive_summary(t_cement, cement_bids, provider="local")
    t_cement.ai_summary = summary
    t_cement.ai_model_used = model_used
    for b in cement_bids:
        v = vendor_map[b.vendor_id]
        fb = generate_vendor_improvement_plan(v.company_name, t_cement.title, b.status, b.checks, provider="local")
        b.improvement_feedback = json.dumps(fb)
        failed_cnt = sum(1 for c in b.checks if c.status == "FAIL")
        flagged_cnt = sum(1 for c in b.checks if c.status == "FLAGGED")
        b.ai_verdict_summary = (
            f"{b.rank_label}: {sum(1 for c in b.checks if c.status == 'PASS')}/{len(b.checks)} checks passed"
            + (f", {failed_cnt} failed" if failed_cnt else "")
            + (f", {flagged_cnt} flagged" if flagged_cnt else "")
        )

    # 4. Tender 2: TMT Steel (Open for new bids!)
    t_steel = models.Tender(
        tender_ref="GEM/2026/B/812044",
        title="Procurement of 450 MT Fe-550D TMT Steel Bars (IS 1786:2008)",
        department="National Highways & Infrastructure Cell",
        category="Construction Materials",
        portal_name="GeM",
        official_apply_url="https://gem.gov.in/view_contracts?bid=GEM/2026/B/812044",
        description="High-strength earthquake-resistant TMT steel bars for flyover reinforcement works across NH-48.",
        nit_text="Requires BIS licence IS 1786:2008, active GSTIN, turnover >= Rs 150 lakh, 5 years experience.",
        estimated_value_lakhs=295.0,
        emd_amount=590000.0,
        price_benchmark=64500.0,
        price_unit="per MT",
        evaluation_method="L1",
        submission_deadline=today + timedelta(days=21),
        status="OPEN",
        checklist_confirmed=True,
        created_by_id=officer.id,
        ai_model_used="TenderLens Local NLP Engine",
        ai_summary="Open tender accepting vendor bids. Apply officially on GeM first, then record your bid packet for pre-evaluation.",
    )
    db.add(t_steel)
    db.flush()
    for code, rtype, title, req_val, mand, wt in [
        ("R1", "LICENCE_VALID", "Valid BIS Licence covering IS 1786:2008", "IS 1786:2008", True, 30.0),
        ("R2", "GST_ACTIVE", "Active GSTIN & MCA Company Status", "ACTIVE", True, 20.0),
        ("R3", "NOT_DEBARRED", "No Active Debarment", "NOT_DEBARRED", True, 15.0),
        ("R4", "MIN_TURNOVER", "Minimum Annual Turnover ≥ ₹150 Lakh", "150", True, 20.0),
        ("R5", "MIN_EXPERIENCE", "Minimum 5 Years Supply Experience", "5", True, 15.0),
    ]:
        db.add(models.TenderRule(tender_id=t_steel.id, rule_code=code, rule_type=rtype, title=title, required_value=req_val, is_mandatory=mand, weight=wt))

    # 5. Tender 3: CPPP Police-Station Electrification (inspired by PPT Slide 5 Assam case!)
    t_elec = models.Tender(
        tender_ref="CPPP/2026/ELEC/3309",
        title="Solar & LED Electrification of 24 District Police Stations",
        department="State Police Housing & Electrification Board",
        category="Electrical & Energy",
        portal_name="CPPP",
        official_apply_url="https://eprocure.gov.in/eprocure/app?tender=CPPP/2026/ELEC/3309",
        description="Turnkey solar backup, switchgear, and LED retrofit package with strict anti-bid-rigging checks.",
        nit_text="CPPP electrification tender requiring active GSTIN, turnover >= Rs 100 lakh, 4 years experience, anti-collusion graph check.",
        estimated_value_lakhs=410.0,
        emd_amount=820000.0,
        price_benchmark=17.0,
        price_unit="lakh / site",
        evaluation_method="QCBS",
        tech_weight=70.0,
        fin_weight=30.0,
        submission_deadline=today + timedelta(days=30),
        status="OPEN",
        checklist_confirmed=True,
        created_by_id=officer.id,
        ai_model_used="TenderLens Local NLP Engine",
        ai_summary="QCBS 70/30 evaluation with automated cross-bid collusion detection enabled.",
    )
    db.add(t_elec)
    db.flush()
    for code, rtype, title, req_val, mand, wt in [
        ("R1", "GST_ACTIVE", "Active GSTIN & MCA Company Status", "ACTIVE", True, 20.0),
        ("R2", "NOT_DEBARRED", "No Active Debarment", "NOT_DEBARRED", True, 20.0),
        ("R3", "MIN_TURNOVER", "Minimum Annual Turnover ≥ ₹100 Lakh", "100", True, 20.0),
        ("R4", "MIN_EXPERIENCE", "Minimum 4 Years Electrification Experience", "4", True, 20.0),
        ("R5", "NO_COLLUSION", "No Shared Address / Phone / Director Across Bidders", "UNIQUE_ENTITY", False, 20.0),
    ]:
        db.add(models.TenderRule(tender_id=t_elec.id, rule_code=code, rule_type=rtype, title=title, required_value=req_val, is_mandatory=mand, weight=wt))

    # 6. Tender 4: IT GovCloud QCBS Tender
    t_it = models.Tender(
        tender_ref="CPPP/2026/IT/9081",
        title="Sovereign Cloud Hosting & 24x7 SOC Monitoring Platform",
        department="Ministry of Electronics & Digital Governance",
        category="IT & Cloud Services",
        portal_name="CPPP",
        official_apply_url="https://eprocure.gov.in/eprocure/app?tender=CPPP/2026/IT/9081",
        description="Managed cloud infrastructure and cybersecurity operations center for state citizen service portals.",
        nit_text="QCBS 70:30 IT services tender requiring ISO 9001, turnover >= Rs 200 lakh, 5 years experience, active GSTIN.",
        estimated_value_lakhs=520.0,
        emd_amount=1040000.0,
        price_benchmark=480.0,
        price_unit="lakh / yr",
        evaluation_method="QCBS",
        tech_weight=70.0,
        fin_weight=30.0,
        submission_deadline=today + timedelta(days=18),
        status="OPEN",
        checklist_confirmed=True,
        created_by_id=officer.id,
        ai_model_used="TenderLens Local NLP Engine",
        ai_summary="Open QCBS tender for MeitY/CERT-In empanelled cloud providers.",
    )
    db.add(t_it)
    db.flush()
    for code, rtype, title, req_val, mand, wt in [
        ("R1", "GST_ACTIVE", "Active GSTIN & MCA Company Status", "ACTIVE", True, 20.0),
        ("R2", "DOC_REQUIRED", "Valid ISO 9001 Quality Certification", "ISO_9001", True, 25.0),
        ("R3", "MIN_TURNOVER", "Minimum Annual Turnover ≥ ₹200 Lakh", "200", True, 25.0),
        ("R4", "MIN_EXPERIENCE", "Minimum 5 Years Cloud/SOC Experience", "5", True, 20.0),
        ("R5", "NO_COLLUSION", "No Shared Entity Signals", "UNIQUE_ENTITY", False, 10.0),
    ]:
        db.add(models.TenderRule(tender_id=t_it.id, rule_code=code, rule_type=rtype, title=title, required_value=req_val, is_mandatory=mand, weight=wt))

    log_audit(db, "SYSTEM_SEEDED", "SYSTEM", "init", "Initialized TenderLens demo tenders, vendors, verification evidence proofs, and collusion signals.", actor=officer)
    db.commit()

    # Run expiry scan so Vendor A (expired BIS) & Vendor C (expiring soon) immediately get alerts!
    scan_document_expiries(db)

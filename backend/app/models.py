from sqlalchemy import (
    Boolean,
    Column,
    Date,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    func,
)
from sqlalchemy.sql.sqltypes import TIMESTAMP
from sqlalchemy.orm import relationship
from .database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password = Column(String(255), nullable=False)
    full_name = Column(String(200), nullable=False, default="")
    phone_number = Column(String(50), nullable=True)
    role = Column(String(30), nullable=False, default="VENDOR")  # "VENDOR" | "GOVT_OFFICER"
    department = Column(String(200), nullable=True)  # For govt officers
    officer_id = Column(String(100), nullable=True)  # For govt officers
    is_active = Column(Boolean, nullable=False, default=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    vendor_profile = relationship("VendorProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")


class VendorProfile(Base):
    __tablename__ = "vendor_profiles"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    company_name = Column(String(255), nullable=False)
    headline = Column(String(300), nullable=True)
    about = Column(Text, nullable=True)
    category = Column(String(120), nullable=False, default="Construction Materials")
    gstin = Column(String(30), nullable=True, index=True)
    cin = Column(String(40), nullable=True)
    pan = Column(String(20), nullable=True)
    udyam_number = Column(String(40), nullable=True)
    is_msme = Column(Boolean, nullable=False, default=False)
    registered_address = Column(String(500), nullable=True)
    city = Column(String(100), nullable=True)
    state = Column(String(100), nullable=True)
    contact_phone = Column(String(50), nullable=True)
    directors = Column(Text, nullable=True)  # Comma-separated or JSON list
    website = Column(String(300), nullable=True)
    years_in_business = Column(Integer, nullable=False, default=1)
    annual_turnover_lakhs = Column(Float, nullable=False, default=0.0)
    is_debarred = Column(Boolean, nullable=False, default=False)
    debarment_reason = Column(Text, nullable=True)
    verification_status = Column(String(40), nullable=False, default="PENDING")  # PENDING, VERIFIED, FLAGGED, REJECTED
    readiness_score = Column(Float, nullable=False, default=0.0)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    user = relationship("User", back_populates="vendor_profile")
    documents = relationship("VendorDocument", back_populates="vendor", cascade="all, delete-orphan")
    experiences = relationship("VendorExperience", back_populates="vendor", cascade="all, delete-orphan")
    bids = relationship("Bid", back_populates="vendor", cascade="all, delete-orphan")


class VendorDocument(Base):
    __tablename__ = "vendor_documents"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id", ondelete="CASCADE"), nullable=False)
    doc_type = Column(String(80), nullable=False)  # BIS_LICENCE, GST_CERT, MCA_INC, PAN, ISO_9001, BALANCE_SHEET, MSME_UDYAM, EXPERIENCE_CERT, EMD_PROOF
    doc_number = Column(String(120), nullable=True)
    title = Column(String(255), nullable=False)
    issuing_authority = Column(String(200), nullable=True)
    product_code = Column(String(100), nullable=True)  # e.g., IS 269:2015
    issue_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=True)
    file_path = Column(String(500), nullable=True)
    extracted_text = Column(Text, nullable=True)
    status = Column(String(40), nullable=False, default="PENDING")  # PENDING, VERIFIED, EXPIRING_SOON, EXPIRED, MANUAL_REQUIRED, REJECTED
    verification_notes = Column(Text, nullable=True)
    source_url = Column(String(500), nullable=True)
    proof_image_path = Column(String(500), nullable=True)
    confidence = Column(Float, nullable=True)
    ai_model_used = Column(String(100), nullable=True)
    verified_at = Column(TIMESTAMP(timezone=True), nullable=True)
    last_alert_sent_at = Column(TIMESTAMP(timezone=True), nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    vendor = relationship("VendorProfile", back_populates="documents")


class VendorExperience(Base):
    __tablename__ = "vendor_experiences"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id", ondelete="CASCADE"), nullable=False)
    project_title = Column(String(255), nullable=False)
    client_department = Column(String(255), nullable=False)
    category = Column(String(120), nullable=True)
    contract_value_lakhs = Column(Float, nullable=False, default=0.0)
    completion_year = Column(Integer, nullable=True)
    status = Column(String(50), nullable=False, default="COMPLETED")  # COMPLETED, ONGOING
    work_order_ref = Column(String(120), nullable=True)
    description = Column(Text, nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    vendor = relationship("VendorProfile", back_populates="experiences")


class Tender(Base):
    __tablename__ = "tenders"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    tender_ref = Column(String(120), nullable=False, unique=True, index=True)
    title = Column(String(300), nullable=False)
    department = Column(String(255), nullable=False)
    category = Column(String(120), nullable=False, default="Construction Materials")
    portal_name = Column(String(80), nullable=False, default="GeM")  # GeM, CPPP, eProcure, State Portal
    official_apply_url = Column(String(600), nullable=False)
    description = Column(Text, nullable=True)
    nit_text = Column(Text, nullable=True)
    nit_file_path = Column(String(500), nullable=True)
    estimated_value_lakhs = Column(Float, nullable=False, default=0.0)
    emd_amount = Column(Float, nullable=False, default=0.0)
    price_benchmark = Column(Float, nullable=True)  # Benchmark unit/lot price
    price_unit = Column(String(60), nullable=True, default="per unit")
    evaluation_method = Column(String(20), nullable=False, default="L1")  # L1 | QCBS
    tech_weight = Column(Float, nullable=False, default=70.0)  # For QCBS
    fin_weight = Column(Float, nullable=False, default=30.0)  # For QCBS
    submission_deadline = Column(Date, nullable=True)
    status = Column(String(40), nullable=False, default="OPEN")  # DRAFT, OPEN, CHECKLIST_CONFIRMED, UNDER_EVALUATION, EVALUATED, AWARDED, CLOSED
    checklist_confirmed = Column(Boolean, nullable=False, default=False)
    ai_model_used = Column(String(100), nullable=True)
    ai_summary = Column(Text, nullable=True)
    created_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    awarded_bid_id = Column(Integer, nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    rules = relationship("TenderRule", back_populates="tender", cascade="all, delete-orphan")
    bids = relationship("Bid", back_populates="tender", cascade="all, delete-orphan")


class TenderRule(Base):
    __tablename__ = "tender_rules"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    tender_id = Column(Integer, ForeignKey("tenders.id", ondelete="CASCADE"), nullable=False)
    rule_code = Column(String(40), nullable=False)
    rule_type = Column(String(60), nullable=False)  # DOC_REQUIRED, LICENCE_VALID, GST_ACTIVE, NOT_DEBARRED, MIN_TURNOVER, MIN_EXPERIENCE, PRICE_BENCHMARK, NO_COLLUSION, TECH_SPEC
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    required_value = Column(String(200), nullable=True)  # e.g., "BIS_LICENCE", "IS 269:2015", "50"
    is_mandatory = Column(Boolean, nullable=False, default=True)
    weight = Column(Float, nullable=False, default=10.0)
    source_clause = Column(String(120), nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    tender = relationship("Tender", back_populates="rules")


class Bid(Base):
    __tablename__ = "bids"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    tender_id = Column(Integer, ForeignKey("tenders.id", ondelete="CASCADE"), nullable=False)
    vendor_id = Column(Integer, ForeignKey("vendor_profiles.id", ondelete="CASCADE"), nullable=False)
    quoted_price = Column(Float, nullable=False)
    price_unit = Column(String(60), nullable=True, default="per unit")
    technical_proposal = Column(Text, nullable=True)
    claimed_bis_licence = Column(String(120), nullable=True)
    claimed_gstin = Column(String(30), nullable=True)
    claimed_turnover_lakhs = Column(Float, nullable=True)
    claimed_years_exp = Column(Integer, nullable=True)
    portal_bid_ref = Column(String(120), nullable=True)  # Ref ID from GeM/CPPP submission
    status = Column(String(40), nullable=False, default="SUBMITTED")  # SUBMITTED, VERIFIED, QUALIFIED, DISQUALIFIED, FLAGGED, AWARDED, REJECTED
    rank_label = Column(String(40), nullable=True)  # "L1", "L2", "QCBS #1", "Disqualified", "Flagged"
    technical_score = Column(Float, nullable=False, default=0.0)
    financial_score = Column(Float, nullable=False, default=0.0)
    composite_score = Column(Float, nullable=False, default=0.0)
    ai_verdict_summary = Column(Text, nullable=True)
    improvement_feedback = Column(Text, nullable=True)  # JSON or structured text for vendor LinkedIn coaching
    officer_decision = Column(String(40), nullable=True)  # APPROVED, REJECTED, FLAGGED_COMMITTEE
    officer_reason = Column(Text, nullable=True)
    decided_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    decided_at = Column(TIMESTAMP(timezone=True), nullable=True)
    submitted_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    tender = relationship("Tender", back_populates="bids")
    vendor = relationship("VendorProfile", back_populates="bids")
    checks = relationship("VerificationCheck", back_populates="bid", cascade="all, delete-orphan")


class VerificationCheck(Base):
    __tablename__ = "verification_checks"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    bid_id = Column(Integer, ForeignKey("bids.id", ondelete="CASCADE"), nullable=False)
    rule_id = Column(Integer, ForeignKey("tender_rules.id", ondelete="SET NULL"), nullable=True)
    agent_name = Column(String(80), nullable=False)  # LICENCE_AGENT, COMPANY_AGENT, PRICE_FRAUD_AGENT, RULES_ENGINE
    check_key = Column(String(120), nullable=False)
    requirement_text = Column(String(400), nullable=False)
    vendor_claim = Column(String(400), nullable=True)
    agent_finding = Column(Text, nullable=True)
    status = Column(String(40), nullable=False, default="PENDING")  # PASS, FAIL, FLAGGED, MANUAL_REQUIRED
    source_name = Column(String(120), nullable=True)
    source_url = Column(String(500), nullable=True)
    valid_from = Column(Date, nullable=True)
    valid_to = Column(Date, nullable=True)
    confidence = Column(Float, nullable=True)
    raw_json = Column(Text, nullable=True)
    checked_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    bid = relationship("Bid", back_populates="checks")
    evidence = relationship("EvidenceArtifact", back_populates="check", cascade="all, delete-orphan")


class EvidenceArtifact(Base):
    __tablename__ = "evidence_artifacts"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    check_id = Column(Integer, ForeignKey("verification_checks.id", ondelete="CASCADE"), nullable=False)
    artifact_type = Column(String(40), nullable=False, default="AGENT_SCREENSHOT")  # AGENT_SCREENSHOT, MANUAL_UPLOAD
    file_path = Column(String(500), nullable=False)
    source_url = Column(String(500), nullable=True)
    uploaded_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    notes = Column(Text, nullable=True)
    captured_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    check = relationship("VerificationCheck", back_populates="evidence")


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    notif_type = Column(String(50), nullable=False)  # DOC_EXPIRY, DOC_EXPIRED, BID_UPDATE, IMPROVEMENT_TIP, MANUAL_REVIEW, TENDER_MATCH
    severity = Column(String(20), nullable=False, default="INFO")  # INFO, WARNING, CRITICAL, SUCCESS
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    link_url = Column(String(400), nullable=True)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    user = relationship("User", back_populates="notifications")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    actor_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    actor_email = Column(String(255), nullable=True)
    actor_role = Column(String(40), nullable=True)
    action = Column(String(120), nullable=False)
    entity_type = Column(String(80), nullable=False)
    entity_id = Column(String(80), nullable=True)
    details = Column(Text, nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

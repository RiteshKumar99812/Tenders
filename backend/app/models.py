from sqlalchemy import (
    Boolean,
    Column,
    Date,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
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
    department = Column(String(200), nullable=True)
    officer_id = Column(String(100), nullable=True)
    is_active = Column(Boolean, nullable=False, default=True)
    email_verified = Column(Boolean, nullable=False, default=False)
    failed_login_count = Column(Integer, nullable=False, default=0)
    last_failed_login_at = Column(TIMESTAMP(timezone=True), nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    vendor_profile = relationship(
        "VendorProfile", back_populates="user", uselist=False, cascade="all, delete-orphan"
    )
    notifications = relationship(
        "Notification", back_populates="user", cascade="all, delete-orphan"
    )
    sessions = relationship(
        "UserSession", back_populates="user", cascade="all, delete-orphan"
    )


class PendingSignup(Base):
    __tablename__ = "pending_signups"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    email = Column(String(255), nullable=False, unique=True, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(200), nullable=False)
    phone_number = Column(String(50), nullable=True)
    company_name = Column(String(255), nullable=False)
    category = Column(String(120), nullable=False, default="Construction Materials")
    gstin = Column(String(30), nullable=True)
    cin = Column(String(40), nullable=True)
    registered_address = Column(String(500), nullable=True)
    city = Column(String(100), nullable=True)
    state = Column(String(100), nullable=True)
    is_msme = Column(Boolean, nullable=False, default=False)
    otp_hash = Column(String(255), nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    expires_at = Column(TIMESTAMP(timezone=True), nullable=False)
    last_sent_at = Column(TIMESTAMP(timezone=True), nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_hash = Column(String(255), nullable=False)
    attempts = Column(Integer, nullable=False, default=0)
    expires_at = Column(TIMESTAMP(timezone=True), nullable=False)
    used_at = Column(TIMESTAMP(timezone=True), nullable=True)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())


class UserSession(Base):
    __tablename__ = "user_sessions"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    token_id = Column(String(64), nullable=False, unique=True, index=True)  # JWT jti
    ip_address = Column(String(100), nullable=True)
    user_agent = Column(String(400), nullable=True)
    device_fingerprint = Column(String(128), nullable=True, index=True)
    is_new_device = Column(Boolean, nullable=False, default=False)
    expires_at = Column(TIMESTAMP(timezone=True), nullable=False)
    revoked_at = Column(TIMESTAMP(timezone=True), nullable=True)
    last_seen_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    user = relationship("User", back_populates="sessions")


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
    directors = Column(Text, nullable=True)
    website = Column(String(300), nullable=True)
    years_in_business = Column(Integer, nullable=False, default=0)
    annual_turnover_lakhs = Column(Float, nullable=False, default=0.0)
    is_debarred = Column(Boolean, nullable=False, default=False)
    debarment_reason = Column(Text, nullable=True)
    verification_status = Column(String(40), nullable=False, default="PENDING")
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
    doc_type = Column(String(80), nullable=False)
    # Vendor-typed claims (NOT treated as proof)
    doc_number = Column(String(120), nullable=True)
    title = Column(String(255), nullable=False)
    issuing_authority = Column(String(200), nullable=True)
    product_code = Column(String(100), nullable=True)
    issue_date = Column(Date, nullable=True)
    expiry_date = Column(Date, nullable=True)
    # AI-extracted values (pending vendor confirmation)
    extracted_doc_number = Column(String(120), nullable=True)
    extracted_authority = Column(String(200), nullable=True)
    extracted_product_code = Column(String(100), nullable=True)
    extracted_issue_date = Column(Date, nullable=True)
    extracted_expiry_date = Column(Date, nullable=True)
    vendor_confirmed = Column(Boolean, nullable=False, default=False)
    vendor_confirmed_at = Column(TIMESTAMP(timezone=True), nullable=True)
    # File metadata
    file_path = Column(String(500), nullable=True)
    original_filename = Column(String(255), nullable=True)
    mime_type = Column(String(100), nullable=True)
    file_size_bytes = Column(Integer, nullable=True)
    extracted_text = Column(Text, nullable=True)
    ocr_used = Column(Boolean, nullable=False, default=False)
    # Verification outcome — PASS ONLY from real source or named officer!
    status = Column(String(40), nullable=False, default="MANUAL_REQUIRED")
    verification_notes = Column(Text, nullable=True)
    source_url = Column(String(500), nullable=True)
    raw_verification_json = Column(Text, nullable=True)
    is_simulated = Column(Boolean, nullable=False, default=False)
    confidence = Column(Float, nullable=True)
    ai_model_used = Column(String(120), nullable=True)
    ai_fallback_used = Column(Boolean, nullable=False, default=False)
    ai_error = Column(Text, nullable=True)
    verified_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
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
    status = Column(String(50), nullable=False, default="COMPLETED")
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
    category = Column(String(120), nullable=False, default="General")
    portal_name = Column(String(80), nullable=False, default="GeM")
    official_apply_url = Column(String(600), nullable=False)
    description = Column(Text, nullable=True)
    nit_text = Column(Text, nullable=True)
    nit_file_path = Column(String(500), nullable=True)
    estimated_value_lakhs = Column(Float, nullable=False, default=0.0)
    emd_amount = Column(Float, nullable=False, default=0.0)
    price_benchmark = Column(Float, nullable=True)
    price_unit = Column(String(60), nullable=True, default="per unit")
    evaluation_method = Column(String(20), nullable=False, default="L1")
    tech_weight = Column(Float, nullable=False, default=70.0)
    fin_weight = Column(Float, nullable=False, default=30.0)
    submission_deadline = Column(Date, nullable=True)
    status = Column(String(40), nullable=False, default="OPEN")
    checklist_confirmed = Column(Boolean, nullable=False, default=False)
    checklist_confirmed_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    checklist_confirmed_at = Column(TIMESTAMP(timezone=True), nullable=True)
    ai_model_used = Column(String(120), nullable=True)
    ai_fallback_used = Column(Boolean, nullable=False, default=False)
    ai_error = Column(Text, nullable=True)
    ai_summary = Column(Text, nullable=True)
    verification_mode_used = Column(String(20), nullable=True)  # "live" | "demo"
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
    rule_type = Column(String(60), nullable=False)
    title = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)
    required_value = Column(String(200), nullable=True)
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
    portal_bid_ref = Column(String(120), nullable=True)
    status = Column(String(40), nullable=False, default="SUBMITTED")
    rank_label = Column(String(40), nullable=True)
    technical_score = Column(Float, nullable=False, default=0.0)
    financial_score = Column(Float, nullable=False, default=0.0)
    composite_score = Column(Float, nullable=False, default=0.0)
    ai_verdict_summary = Column(Text, nullable=True)
    ai_explanation_provider = Column(String(120), nullable=True)
    ai_explanation_fallback = Column(Boolean, nullable=False, default=False)
    improvement_feedback = Column(Text, nullable=True)
    officer_decision = Column(String(40), nullable=True)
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
    agent_name = Column(String(80), nullable=False)
    check_key = Column(String(120), nullable=False)
    requirement_text = Column(String(400), nullable=False)
    vendor_claim = Column(String(400), nullable=True)
    agent_finding = Column(Text, nullable=True)
    status = Column(String(40), nullable=False, default="MANUAL_REQUIRED")
    source_name = Column(String(120), nullable=True)
    source_url = Column(String(500), nullable=True)
    is_simulated = Column(Boolean, nullable=False, default=False)
    cached_hit = Column(Boolean, nullable=False, default=False)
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
    artifact_type = Column(String(40), nullable=False, default="TINYFISH_CAPTURE")  # TINYFISH_CAPTURE, TINYFISH_JSON, MANUAL_UPLOAD
    file_path = Column(String(500), nullable=False)
    source_url = Column(String(500), nullable=True)
    uploaded_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_simulated = Column(Boolean, nullable=False, default=False)
    notes = Column(Text, nullable=True)
    captured_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    check = relationship("VerificationCheck", back_populates="evidence")


class VerificationCache(Base):
    __tablename__ = "verification_cache"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    cache_key = Column(String(255), nullable=False, unique=True, index=True)
    agent_name = Column(String(80), nullable=False)
    source_url = Column(String(500), nullable=True)
    status = Column(String(40), nullable=False)
    finding = Column(Text, nullable=True)
    raw_json = Column(Text, nullable=True)
    is_simulated = Column(Boolean, nullable=False, default=False)
    expires_at = Column(TIMESTAMP(timezone=True), nullable=False)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    notif_type = Column(String(50), nullable=False)
    severity = Column(String(20), nullable=False, default="INFO")
    title = Column(String(255), nullable=False)
    message = Column(Text, nullable=False)
    link_url = Column(String(400), nullable=True)
    is_read = Column(Boolean, nullable=False, default=False)
    created_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())

    user = relationship("User", back_populates="notifications")


class NotificationDeliveryLog(Base):
    __tablename__ = "notification_delivery_logs"
    __table_args__ = (
        UniqueConstraint("document_id", "threshold_days", "channel", name="uq_doc_threshold_channel"),
    )

    id = Column(Integer, primary_key=True, index=True, nullable=False)
    document_id = Column(Integer, ForeignKey("vendor_documents.id", ondelete="CASCADE"), nullable=False)
    threshold_days = Column(Integer, nullable=False)  # 60, 30, 7, 0
    channel = Column(String(30), nullable=False)  # "IN_APP" | "EMAIL"
    delivered_at = Column(TIMESTAMP(timezone=True), nullable=False, server_default=func.now())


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

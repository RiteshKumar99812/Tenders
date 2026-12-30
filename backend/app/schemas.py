from datetime import date, datetime
from typing import Any, List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth & Users (Sociall-compatible schemas) ---
class Token(BaseModel):
    access_token: str
    token_type: str
    role: Optional[str] = None
    user_id: Optional[int] = None
    full_name: Optional[str] = None
    email: Optional[str] = None
    vendor_profile_id: Optional[int] = None


class TokenData(BaseModel):
    id: Optional[str] = None
    role: Optional[str] = None


class UserCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    full_name: Optional[str] = ""
    phone_number: Optional[str] = None
    role: str = "VENDOR"


class VendorRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    full_name: str
    phone_number: Optional[str] = None
    company_name: str
    category: str = "Construction Materials"
    gstin: Optional[str] = None
    cin: Optional[str] = None
    registered_address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    is_msme: bool = False
    years_in_business: int = 1
    annual_turnover_lakhs: float = 0.0


class GovtRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    full_name: str
    phone_number: Optional[str] = None
    department: str
    officer_id: str


class PortalLogin(BaseModel):
    email: EmailStr
    password: str
    portal: str  # "VENDOR" | "GOVT_OFFICER"


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    phone_number: Optional[str] = None
    role: str
    department: Optional[str] = None
    officer_id: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Vendor Profile & Experience ---
class ExperienceCreate(BaseModel):
    project_title: str
    client_department: str
    category: Optional[str] = None
    contract_value_lakhs: float = 0.0
    completion_year: Optional[int] = None
    status: str = "COMPLETED"
    work_order_ref: Optional[str] = None
    description: Optional[str] = None


class ExperienceOut(ExperienceCreate):
    id: int
    vendor_id: int
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VendorProfileUpdate(BaseModel):
    company_name: Optional[str] = None
    headline: Optional[str] = None
    about: Optional[str] = None
    category: Optional[str] = None
    gstin: Optional[str] = None
    cin: Optional[str] = None
    pan: Optional[str] = None
    udyam_number: Optional[str] = None
    is_msme: Optional[bool] = None
    registered_address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    contact_phone: Optional[str] = None
    directors: Optional[str] = None
    website: Optional[str] = None
    years_in_business: Optional[int] = None
    annual_turnover_lakhs: Optional[float] = None


class DocumentOut(BaseModel):
    id: int
    vendor_id: int
    doc_type: str
    doc_number: Optional[str] = None
    title: str
    issuing_authority: Optional[str] = None
    product_code: Optional[str] = None
    issue_date: Optional[date] = None
    expiry_date: Optional[date] = None
    days_remaining: Optional[int] = None
    file_path: Optional[str] = None
    status: str
    verification_notes: Optional[str] = None
    source_url: Optional[str] = None
    proof_image_url: Optional[str] = None
    confidence: Optional[float] = None
    ai_model_used: Optional[str] = None
    verified_at: Optional[datetime] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VendorProfileOut(BaseModel):
    id: int
    user_id: int
    company_name: str
    headline: Optional[str] = None
    about: Optional[str] = None
    category: str
    gstin: Optional[str] = None
    cin: Optional[str] = None
    pan: Optional[str] = None
    udyam_number: Optional[str] = None
    is_msme: bool
    registered_address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    contact_phone: Optional[str] = None
    directors: Optional[str] = None
    website: Optional[str] = None
    years_in_business: int
    annual_turnover_lakhs: float
    is_debarred: bool
    debarment_reason: Optional[str] = None
    verification_status: str
    readiness_score: float
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


# --- Tenders & Rules ---
class TenderRuleCreate(BaseModel):
    rule_code: str
    rule_type: str
    title: str
    description: Optional[str] = None
    required_value: Optional[str] = None
    is_mandatory: bool = True
    weight: float = 10.0
    source_clause: Optional[str] = None


class TenderRuleOut(TenderRuleCreate):
    id: int
    tender_id: int

    model_config = ConfigDict(from_attributes=True)


class TenderCreate(BaseModel):
    tender_ref: str
    title: str
    department: str
    category: str = "Construction Materials"
    portal_name: str = "GeM"
    official_apply_url: str
    description: Optional[str] = None
    nit_text: Optional[str] = None
    estimated_value_lakhs: float = 0.0
    emd_amount: float = 0.0
    price_benchmark: Optional[float] = None
    price_unit: Optional[str] = "per unit"
    evaluation_method: str = "L1"
    tech_weight: float = 70.0
    fin_weight: float = 30.0
    submission_deadline: Optional[date] = None
    ai_provider: Optional[str] = "auto"


class TenderOut(BaseModel):
    id: int
    tender_ref: str
    title: str
    department: str
    category: str
    portal_name: str
    official_apply_url: str
    description: Optional[str] = None
    nit_text: Optional[str] = None
    estimated_value_lakhs: float
    emd_amount: float
    price_benchmark: Optional[float] = None
    price_unit: Optional[str] = None
    evaluation_method: str
    tech_weight: float
    fin_weight: float
    submission_deadline: Optional[date] = None
    status: str
    checklist_confirmed: bool
    ai_model_used: Optional[str] = None
    ai_summary: Optional[str] = None
    awarded_bid_id: Optional[int] = None
    created_at: datetime
    rules: List[TenderRuleOut] = []
    bid_count: int = 0

    model_config = ConfigDict(from_attributes=True)


# --- Bids & Verification ---
class BidCreate(BaseModel):
    quoted_price: float
    price_unit: Optional[str] = "per unit"
    technical_proposal: Optional[str] = None
    claimed_bis_licence: Optional[str] = None
    claimed_gstin: Optional[str] = None
    claimed_turnover_lakhs: Optional[float] = None
    claimed_years_exp: Optional[int] = None
    portal_bid_ref: Optional[str] = None


class EvidenceOut(BaseModel):
    id: int
    check_id: int
    artifact_type: str
    image_url: str
    source_url: Optional[str] = None
    notes: Optional[str] = None
    captured_at: datetime

    model_config = ConfigDict(from_attributes=True)


class VerificationCheckOut(BaseModel):
    id: int
    bid_id: int
    rule_id: Optional[int] = None
    agent_name: str
    check_key: str
    requirement_text: str
    vendor_claim: Optional[str] = None
    agent_finding: Optional[str] = None
    status: str
    source_name: Optional[str] = None
    source_url: Optional[str] = None
    valid_from: Optional[date] = None
    valid_to: Optional[date] = None
    confidence: Optional[float] = None
    raw_json: Optional[str] = None
    checked_at: datetime
    evidence: List[EvidenceOut] = []

    model_config = ConfigDict(from_attributes=True)


class BidOut(BaseModel):
    id: int
    tender_id: int
    vendor_id: int
    vendor_name: Optional[str] = None
    vendor_city: Optional[str] = None
    vendor_gstin: Optional[str] = None
    vendor_is_msme: bool = False
    quoted_price: float
    price_unit: Optional[str] = None
    technical_proposal: Optional[str] = None
    claimed_bis_licence: Optional[str] = None
    claimed_gstin: Optional[str] = None
    claimed_turnover_lakhs: Optional[float] = None
    claimed_years_exp: Optional[int] = None
    portal_bid_ref: Optional[str] = None
    status: str
    rank_label: Optional[str] = None
    technical_score: float
    financial_score: float
    composite_score: float
    ai_verdict_summary: Optional[str] = None
    improvement_feedback: Optional[str] = None
    officer_decision: Optional[str] = None
    officer_reason: Optional[str] = None
    submitted_at: datetime
    checks: List[VerificationCheckOut] = []

    model_config = ConfigDict(from_attributes=True)


class OfficerDecision(BaseModel):
    decision: str  # "APPROVED" | "REJECTED" | "FLAGGED_COMMITTEE"
    reason: str = Field(..., min_length=5)


class NotificationOut(BaseModel):
    id: int
    notif_type: str
    severity: str
    title: str
    message: str
    link_url: Optional[str] = None
    is_read: bool
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AuditLogOut(BaseModel):
    id: int
    actor_email: Optional[str] = None
    actor_role: Optional[str] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class AIExtractRequest(BaseModel):
    nit_text: str
    category: str = "Construction Materials"
    evaluation_method: str = "L1"
    ai_provider: str = "auto"


class EvalRunRequest(BaseModel):
    ai_provider: str = "auto"

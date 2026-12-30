from datetime import date, datetime
from typing import Any, List, Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field


# --- Auth & Sessions ---
class Token(BaseModel):
    access_token: str
    token_type: str
    role: Optional[str] = None
    user_id: Optional[int] = None
    full_name: Optional[str] = None
    email: Optional[str] = None
    token_id: Optional[str] = None
    vendor_profile_id: Optional[int] = None


class TokenData(BaseModel):
    id: Optional[str] = None
    role: Optional[str] = None
    token_id: Optional[str] = None


class VendorSignupRequestOTP(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: str = Field(..., min_length=2)
    phone_number: Optional[str] = None
    company_name: str = Field(..., min_length=2)
    category: str = "Construction Materials"
    gstin: Optional[str] = None
    cin: Optional[str] = None
    registered_address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    is_msme: bool = False


class VerifyOTPRequest(BaseModel):
    email: EmailStr
    otp_code: str = Field(..., min_length=6, max_length=6)


class ResendOTPRequest(BaseModel):
    email: EmailStr


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    email: EmailStr
    reset_code: str = Field(..., min_length=6, max_length=64)
    new_password: str = Field(..., min_length=8)


class PortalLogin(BaseModel):
    email: EmailStr
    password: str
    portal: str  # "VENDOR" | "GOVT_OFFICER"
    recaptcha_token: Optional[str] = None


class UserSessionOut(BaseModel):
    token_id: str
    ip_address: Optional[str] = None
    user_agent: Optional[str] = None
    is_new_device: bool
    is_current: bool = False
    revoked_at: Optional[datetime] = None
    expires_at: datetime
    created_at: datetime


class OfficerUserCreate(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=8)
    full_name: str = Field(..., min_length=2)
    department: str = Field(..., min_length=2)
    officer_id: str = Field(..., min_length=2)
    phone_number: Optional[str] = None


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    phone_number: Optional[str] = None
    role: str
    department: Optional[str] = None
    officer_id: Optional[str] = None
    email_verified: bool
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


class DocumentConfirmRequest(BaseModel):
    doc_number: Optional[str] = None
    issuing_authority: Optional[str] = None
    product_code: Optional[str] = None
    issue_date: Optional[date] = None
    expiry_date: Optional[date] = None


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


class TenderRuleUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    required_value: Optional[str] = None
    is_mandatory: Optional[bool] = None
    weight: Optional[float] = None
    source_clause: Optional[str] = None


class TenderRuleOut(TenderRuleCreate):
    id: int
    tender_id: int

    model_config = ConfigDict(from_attributes=True)


class TenderCreate(BaseModel):
    tender_ref: str
    title: str
    department: str
    category: str = "General"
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


# --- Bids & Evaluation ---
class BidCreate(BaseModel):
    quoted_price: float = Field(..., gt=0)
    price_unit: Optional[str] = "per unit"
    technical_proposal: Optional[str] = None
    claimed_bis_licence: Optional[str] = None
    claimed_gstin: Optional[str] = None
    claimed_turnover_lakhs: Optional[float] = None
    claimed_years_exp: Optional[int] = None
    portal_bid_ref: Optional[str] = None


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


class AIExtractRequest(BaseModel):
    nit_text: str
    category: str = "General"
    evaluation_method: str = "L1"


class EvalRunRequest(BaseModel):
    verification_mode: Optional[str] = None  # optional override only when allowed by env


# --- Strict Pydantic Schemas for AI Provider Outputs (Phase 4) ---
class ExtractedRuleItem(BaseModel):
    rule_code: str
    rule_type: str  # LICENCE_VALID, GST_ACTIVE, NOT_DEBARRED, MIN_TURNOVER, MIN_EXPERIENCE, DOC_REQUIRED, PRICE_BENCHMARK, NO_COLLUSION, TECH_SPEC
    title: str
    description: Optional[str] = None
    required_value: Optional[str] = None
    is_mandatory: bool = True
    weight: float = 10.0
    source_clause: Optional[str] = None


class ExtractedNITChecklist(BaseModel):
    summary: str
    rules: List[ExtractedRuleItem] = Field(default_factory=list)


class ExtractedDocumentMetadata(BaseModel):
    doc_number: Optional[str] = None
    issuing_authority: Optional[str] = None
    product_code: Optional[str] = None
    issue_date: Optional[str] = None
    expiry_date: Optional[str] = None
    summary: str = ""


class AIExplanationOutput(BaseModel):
    summary: str
    key_points: List[str] = Field(default_factory=list)


class AICoachingOutput(BaseModel):
    summary: str
    issues: List[str] = Field(default_factory=list)
    recommended_actions: List[str] = Field(default_factory=list)

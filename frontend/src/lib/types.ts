export interface AIProvider {
  id: string;
  name: string;
  vendor: string;
  available: boolean;
  role: string;
}

export interface TenderRule {
  id: number;
  tender_id: number;
  rule_code: string;
  rule_type: string;
  title: string;
  description?: string;
  required_value?: string;
  is_mandatory: boolean;
  weight: number;
  source_clause?: string;
}

export interface Tender {
  id: number;
  tender_ref: string;
  title: string;
  department: string;
  category: string;
  portal_name: string;
  official_apply_url: string;
  description?: string;
  nit_text?: string;
  nit_download_url?: string | null;
  estimated_value_lakhs: number;
  emd_amount: number;
  price_benchmark?: number;
  price_unit?: string;
  evaluation_method: string;
  tech_weight: number;
  fin_weight: number;
  submission_deadline?: string;
  status: string;
  checklist_confirmed: boolean;
  checklist_confirmed_at?: string | null;
  verification_mode_used?: string | null;
  ai_model_used?: string;
  ai_fallback_used?: boolean;
  ai_error?: string | null;
  ai_summary?: string;
  awarded_bid_id?: number;
  created_at: string;
  rules: TenderRule[];
  bid_count: number;
  eligibility?: {
    match_percent: number;
    met: string[];
    missing: string[];
  };
  my_bid?: {
    id: number;
    status: string;
    rank_label?: string;
    quoted_price: number;
    officer_decision?: string;
  } | null;
}

export interface EvidenceArtifact {
  id: number;
  check_id: number;
  artifact_type: string;
  image_url: string;
  source_url?: string;
  is_simulated?: boolean;
  notes?: string;
  captured_at: string;
}

export interface VerificationCheck {
  id: number;
  bid_id: number;
  rule_id?: number;
  agent_name: string;
  check_key: string;
  requirement_text: string;
  vendor_claim?: string;
  agent_finding?: string;
  status: string;
  source_name?: string;
  source_url?: string;
  is_simulated?: boolean;
  cached_hit?: boolean;
  valid_from?: string;
  valid_to?: string;
  confidence?: number;
  raw_json?: string;
  checked_at: string;
  evidence: EvidenceArtifact[];
}

export interface Bid {
  id: number;
  tender_id: number;
  vendor_id: number;
  vendor_name?: string;
  vendor_city?: string;
  vendor_gstin?: string;
  vendor_is_msme: boolean;
  quoted_price: number;
  price_unit?: string;
  technical_proposal?: string;
  claimed_bis_licence?: string;
  claimed_gstin?: string;
  claimed_turnover_lakhs?: number;
  claimed_years_exp?: number;
  portal_bid_ref?: string;
  status: string;
  rank_label?: string;
  technical_score: number;
  financial_score: number;
  composite_score: number;
  ai_verdict_summary?: string;
  ai_explanation_provider?: string;
  ai_explanation_fallback?: boolean;
  improvement_feedback?: string;
  officer_decision?: string;
  officer_reason?: string;
  submitted_at: string;
  checks: VerificationCheck[];
}

export interface VendorDocument {
  id: number;
  vendor_id: number;
  doc_type: string;
  title: string;
  doc_number?: string;
  issuing_authority?: string;
  product_code?: string;
  issue_date?: string;
  expiry_date?: string;
  extracted_doc_number?: string | null;
  extracted_authority?: string | null;
  extracted_product_code?: string | null;
  extracted_issue_date?: string | null;
  extracted_expiry_date?: string | null;
  vendor_confirmed: boolean;
  days_remaining?: number | null;
  file_download_url?: string | null;
  original_filename?: string | null;
  mime_type?: string | null;
  file_size_bytes?: number | null;
  ocr_used?: boolean;
  status: string;
  verification_notes?: string;
  source_url?: string;
  is_simulated?: boolean;
  ai_model_used?: string;
  ai_fallback_used?: boolean;
  ai_error?: string | null;
  verified_at?: string;
  created_at: string;
}

export interface NotificationItem {
  id: number;
  notif_type: string;
  severity: string;
  title: string;
  message: string;
  link_url?: string;
  is_read: boolean;
  created_at: string;
}

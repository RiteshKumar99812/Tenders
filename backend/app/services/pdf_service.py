import io
from pathlib import Path
from typing import List
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def extract_text_from_file(file_path: str) -> str:
    """Extracts text from PDF (via PyMuPDF) or plain text files."""
    path = Path(file_path)
    if not path.exists():
        return ""
    suffix = path.suffix.lower()
    if suffix == ".pdf":
        try:
            import fitz  # PyMuPDF

            doc = fitz.open(str(path))
            chunks = [page.get_text("text") for page in doc]
            doc.close()
            return "\n".join(chunks).strip()
        except Exception:
            return ""
    if suffix in (".txt", ".md", ".csv", ".json"):
        try:
            return path.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            return ""
    return ""


def generate_evaluation_pdf(tender, bids: List, rules: List) -> bytes:
    """Builds a formal TenderLens Evaluation Audit Report PDF."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=0.6 * inch,
        leftMargin=0.6 * inch,
        topMargin=0.6 * inch,
        bottomMargin=0.6 * inch,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle(
        "TLTitle",
        parent=styles["Heading1"],
        fontSize=19,
        textColor=colors.HexColor("#1F2421"),
        spaceAfter=4,
    )
    accent_style = ParagraphStyle(
        "TLAccent",
        parent=styles["Normal"],
        fontSize=10,
        textColor=colors.HexColor("#E85527"),
        spaceAfter=14,
    )
    h2_style = ParagraphStyle(
        "TLH2",
        parent=styles["Heading2"],
        fontSize=12,
        textColor=colors.HexColor("#1F2421"),
        spaceBefore=12,
        spaceAfter=6,
    )
    normal = styles["Normal"]
    normal.fontSize = 9

    elements = [
        Paragraph("TENDERLENS — VERIFIED EVALUATION AUDIT REPORT", title_style),
        Paragraph(
            f"Ref: {tender.tender_ref}  |  Portal: {tender.portal_name}  |  Method: {tender.evaluation_method}",
            accent_style,
        ),
        Paragraph(f"<b>Tender:</b> {tender.title}", normal),
        Paragraph(f"<b>Department:</b> {tender.department}", normal),
        Paragraph(f"<b>Category:</b> {tender.category}  |  <b>Est. Value:</b> Rs. {tender.estimated_value_lakhs:,.1f} Lakh", normal),
        Paragraph(f"<b>Official Apply Link:</b> {tender.official_apply_url}", normal),
        Spacer(1, 10),
    ]

    if tender.ai_summary:
        elements.append(Paragraph("Executive Recommendation Summary", h2_style))
        elements.append(Paragraph(tender.ai_summary.replace("\n", "<br/>"), normal))

    # Ranked bids table
    elements.append(Paragraph("Ranked Bid Evaluation Matrix", h2_style))
    bid_rows = [["Rank", "Vendor", "Quoted Price", "Tech Score", "Composite", "Status", "Officer Decision"]]
    for b in bids:
        vendor_name = b.vendor.company_name if b.vendor else f"Vendor #{b.vendor_id}"
        bid_rows.append(
            [
                b.rank_label or "-",
                vendor_name[:28],
                f"Rs. {b.quoted_price:,.2f}",
                f"{b.technical_score:.1f}",
                f"{b.composite_score:.1f}",
                b.status,
                b.officer_decision or "Pending",
            ]
        )
    bid_table = Table(bid_rows, colWidths=[0.75 * inch, 1.85 * inch, 0.95 * inch, 0.75 * inch, 0.75 * inch, 0.95 * inch, 0.95 * inch])
    bid_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#242625")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F7F7F5")]),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("PADDING", (0, 0), (-1, -1), 5),
            ]
        )
    )
    elements.append(bid_table)

    # Compliance Checklist
    elements.append(Paragraph("Deterministic Compliance Checklist", h2_style))
    rule_rows = [["Code", "Type", "Requirement", "Required Value", "Mandatory"]]
    for r in rules:
        rule_rows.append(
            [
                r.rule_code,
                r.rule_type,
                r.title[:36],
                str(r.required_value or "-")[:22],
                "YES" if r.is_mandatory else "NO",
            ]
        )
    rule_table = Table(rule_rows, colWidths=[0.65 * inch, 1.2 * inch, 2.5 * inch, 1.5 * inch, 0.7 * inch])
    rule_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E85527")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E7EB")),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    elements.append(rule_table)

    # Detailed verification findings per bid
    elements.append(Paragraph("Explainable Verification Evidence Summary", h2_style))
    for b in bids:
        vendor_name = b.vendor.company_name if b.vendor else f"Vendor #{b.vendor_id}"
        elements.append(
            Paragraph(
                f"<b>{vendor_name}</b> — {b.status} ({b.rank_label or 'Unranked'}) | Claim: Rs. {b.quoted_price:,.2f}",
                normal,
            )
        )
        for chk in b.checks:
            elements.append(
                Paragraph(
                    f"&nbsp;&nbsp;• [{chk.status}] <b>{chk.agent_name}</b> — {chk.requirement_text}: {chk.agent_finding or ''}",
                    ParagraphStyle("Tiny", parent=normal, fontSize=7.5, textColor=colors.HexColor("#374151")),
                )
            )
        if b.officer_reason:
            elements.append(
                Paragraph(
                    f"&nbsp;&nbsp;<b>Officer Decision Note ({b.officer_decision}):</b> {b.officer_reason}",
                    ParagraphStyle("Off", parent=normal, fontSize=7.5, textColor=colors.HexColor("#9A3412")),
                )
            )
        elements.append(Spacer(1, 6))

    elements.append(Spacer(1, 12))
    elements.append(
        Paragraph(
            "Generated by TenderLens AI Verification Platform. AI understands, deterministic rules decide, human officers approve.",
            ParagraphStyle("Footer", parent=normal, fontSize=7.5, textColor=colors.HexColor("#6B7280")),
        )
    )

    doc.build(elements)
    buffer.seek(0)
    return buffer.read()

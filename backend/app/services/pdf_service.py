import io
from pathlib import Path
from typing import List, Tuple
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle


def extract_text_with_ocr(file_path: str) -> Tuple[str, bool]:
    """
    Extracts text from PDF (via PyMuPDF) or images. Falls back to OCR (pytesseract)
    for scanned PDFs/images when Tesseract is installed.
    Returns (extracted_text, ocr_used).
    """
    path = Path(file_path)
    if not path.exists():
        return "", False
    suffix = path.suffix.lower()
    text = ""
    ocr_used = False

    if suffix == ".pdf":
        try:
            import fitz

            doc = fitz.open(str(path))
            chunks = [page.get_text("text") for page in doc]
            text = "\n".join(chunks).strip()
            if len(text) < 40:
                try:
                    import pytesseract
                    from PIL import Image

                    ocr_chunks = []
                    for page in doc:
                        pix = page.get_pixmap(dpi=180)
                        img = Image.open(io.BytesIO(pix.tobytes("png")))
                        ocr_chunks.append(pytesseract.image_to_string(img))
                    ocr_text = "\n".join(ocr_chunks).strip()
                    if ocr_text:
                        text = ocr_text
                        ocr_used = True
                except Exception:
                    pass
            doc.close()
        except Exception:
            return "", False
    elif suffix in (".jpg", ".jpeg", ".png"):
        try:
            import pytesseract
            from PIL import Image

            img = Image.open(str(path))
            text = pytesseract.image_to_string(img).strip()
            ocr_used = bool(text)
        except Exception:
            return "", False

    return text, ocr_used


def extract_text_from_file(file_path: str) -> str:
    txt, _ = extract_text_with_ocr(file_path)
    return txt


def generate_evaluation_pdf(tender, bids: List, rules: List) -> bytes:
    """Builds a formal TenderLens Evaluation Audit Report PDF with SIMULATED warning banner if demo mode."""
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=0.55 * inch,
        leftMargin=0.55 * inch,
        topMargin=0.55 * inch,
        bottomMargin=0.55 * inch,
    )
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle("TLTitle", parent=styles["Heading1"], fontSize=18, textColor=colors.HexColor("#1F2421"), spaceAfter=4)
    accent_style = ParagraphStyle("TLAccent", parent=styles["Normal"], fontSize=9.5, textColor=colors.HexColor("#E85527"), spaceAfter=10)
    h2_style = ParagraphStyle("TLH2", parent=styles["Heading2"], fontSize=11.5, textColor=colors.HexColor("#1F2421"), spaceBefore=12, spaceAfter=6)
    normal = styles["Normal"]
    normal.fontSize = 9

    any_simulated = (tender.verification_mode_used == "demo") or any(
        any(c.is_simulated for c in b.checks) for b in bids
    )

    elements = []
    if any_simulated:
        banner = Table(
            [[Paragraph("<b>SIMULATED — DEMO VERIFICATION MODE</b><br/>Checks marked SIMULATED were NOT verified against live government registries.", ParagraphStyle("Sim", parent=normal, textColor=colors.white, fontSize=10, alignment=1))]],
            colWidths=[7.1 * inch],
        )
        banner.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#B91C1C")),
                    ("PADDING", (0, 0), (-1, -1), 10),
                    ("BOX", (0, 0), (-1, -1), 1.5, colors.HexColor("#7F1D1D")),
                ]
            )
        )
        elements.append(banner)
        elements.append(Spacer(1, 10))

    elements.extend(
        [
            Paragraph("TENDERLENS — VERIFIED EVALUATION AUDIT REPORT", title_style),
            Paragraph(
                f"Ref: {tender.tender_ref} | Portal: {tender.portal_name} | Method: {tender.evaluation_method} | Mode: {(tender.verification_mode_used or 'live').upper()}",
                accent_style,
            ),
            Paragraph(f"<b>Tender:</b> {tender.title}", normal),
            Paragraph(f"<b>Department:</b> {tender.department}", normal),
            Paragraph(f"<b>Official Apply Link:</b> {tender.official_apply_url}", normal),
            Paragraph(f"<b>Checklist Confirmed:</b> {'YES' if tender.checklist_confirmed else 'NO'}", normal),
            Spacer(1, 8),
        ]
    )

    if tender.ai_summary:
        label = "Executive Explanation"
        if tender.ai_fallback_used:
            label += " (LOCAL FALLBACK USED)"
        elements.append(Paragraph(label, h2_style))
        elements.append(Paragraph(tender.ai_summary.replace("\n", "<br/>"), normal))

    elements.append(Paragraph("Ranked Bid Evaluation Matrix", h2_style))
    bid_rows = [["Rank", "Vendor", "Quoted Price", "Tech", "Comp", "Status", "Officer Decision"]]
    for b in bids:
        vname = b.vendor.company_name if b.vendor else f"Vendor #{b.vendor_id}"
        bid_rows.append(
            [
                b.rank_label or "-",
                vname[:26],
                f"Rs. {b.quoted_price:,.2f}",
                f"{b.technical_score:.1f}",
                f"{b.composite_score:.1f}",
                b.status,
                b.officer_decision or "Pending",
            ]
        )
    bid_table = Table(bid_rows, colWidths=[0.85 * inch, 1.8 * inch, 0.95 * inch, 0.55 * inch, 0.55 * inch, 1.15 * inch, 1.1 * inch])
    bid_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#232624")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#D1D5DB")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F7F7F5")]),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    elements.append(bid_table)

    elements.append(Paragraph("Compliance Checklist (Officer-Confirmed Rules)", h2_style))
    rule_rows = [["Code", "Type", "Requirement", "Required Value", "Mandatory"]]
    for r in rules:
        rule_rows.append([r.rule_code, r.rule_type, r.title[:36], str(r.required_value or "-")[:22], "YES" if r.is_mandatory else "NO"])
    rt = Table(rule_rows, colWidths=[0.6 * inch, 1.2 * inch, 2.6 * inch, 1.6 * inch, 0.8 * inch])
    rt.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#E85527")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("FONTSIZE", (0, 0), (-1, -1), 7.5),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E5E7EB")),
                ("PADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    elements.append(rt)

    elements.append(Paragraph("Detailed Check Findings & Evidence Links", h2_style))
    tiny = ParagraphStyle("Tiny", parent=normal, fontSize=7.5, textColor=colors.HexColor("#374151"))
    for b in bids:
        vname = b.vendor.company_name if b.vendor else f"Vendor #{b.vendor_id}"
        elements.append(Paragraph(f"<b>{vname}</b> — {b.status} ({b.rank_label or 'Unranked'})", normal))
        for chk in b.checks:
            sim_tag = " [SIMULATED]" if chk.is_simulated else ""
            elements.append(
                Paragraph(
                    f"&nbsp;&nbsp;• [{chk.status}]{sim_tag} <b>{chk.agent_name}</b> — {chk.requirement_text}: {chk.agent_finding or ''} ({chk.source_url or 'no URL'})",
                    tiny,
                )
            )
        if b.officer_reason:
            elements.append(Paragraph(f"&nbsp;&nbsp;<b>Officer ({b.officer_decision}):</b> {b.officer_reason}", tiny))
        elements.append(Spacer(1, 5))

    doc.build(elements)
    buffer.seek(0)
    return buffer.read()

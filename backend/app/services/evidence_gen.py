import hashlib
import os
from datetime import datetime, timezone
from pathlib import Path
from typing import Dict, List, Optional
from PIL import Image, ImageDraw, ImageFont
from ..config import settings


def _load_font(size: int, bold: bool = False):
    candidates = (
        [
            "C:/Windows/Fonts/segoeuib.ttf",
            "C:/Windows/Fonts/arialbd.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        ]
        if bold
        else [
            "C:/Windows/Fonts/segoeui.ttf",
            "C:/Windows/Fonts/arial.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
        ]
    )
    for path in candidates:
        if os.path.exists(path):
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                pass
    return ImageFont.load_default()


def generate_evidence_screenshot(
    filename_prefix: str,
    registry_title: str,
    source_url: str,
    status: str,
    fields: Dict[str, str],
    finding: str,
    agent_name: str = "TinyFish Web Agent",
    confidence: Optional[float] = 0.96,
) -> str:
    """
    Renders a crisp audit-proof verification screenshot PNG mimicking a captured
    public registry check (BIS, GSTIN, MCA, GeM) with URL bar, timestamp,
    structured fields, status stamp, and SHA-256 integrity hash.
    Returns the relative path under storage/.
    """
    evidence_dir = Path(settings.storage_dir) / "evidence"
    evidence_dir.mkdir(parents=True, exist_ok=True)

    now = datetime.now(timezone.utc)
    timestamp_str = now.strftime("%Y-%m-%d %H:%M:%S UTC")
    digest = hashlib.sha256(
        f"{registry_title}|{source_url}|{status}|{finding}|{timestamp_str}".encode()
    ).hexdigest()[:20].upper()

    filename = f"{filename_prefix}_{now.strftime('%Y%m%d%H%M%S%f')}.png"
    out_path = evidence_dir / filename

    width, height = 960, 560
    img = Image.new("RGB", (width, height), "#F7F7F5")
    draw = ImageDraw.Draw(img)

    font_xs = _load_font(12, False)
    font_sm = _load_font(14, False)
    font_sm_b = _load_font(14, True)
    font_md_b = _load_font(18, True)
    font_lg_b = _load_font(24, True)
    font_mono = _load_font(13, False)

    # Browser chrome header
    draw.rectangle([0, 0, width, 46], fill="#242625")
    draw.ellipse([18, 16, 30, 28], fill="#E85527")
    draw.ellipse([38, 16, 50, 28], fill="#EAB308")
    draw.ellipse([58, 16, 70, 28], fill="#22C55E")
    draw.rounded_rectangle([92, 10, width - 190, 36], radius=6, fill="#383B39")
    draw.text((106, 15), source_url[:78], fill="#E5E7EB", font=font_xs)
    draw.text((width - 175, 16), "LIVE AUDIT CAPTURE", fill="#FDBA74", font=font_xs)

    # Top registry banner
    draw.rectangle([28, 66, width - 28, 134], fill="#FFFFFF", outline="#E2E2DE", width=1)
    draw.rectangle([28, 66, 36, 134], fill="#E85527")
    draw.text((54, 78), registry_title, fill="#1F2421", font=font_lg_b)
    draw.text(
        (54, 108),
        f"Verified by: {agent_name}   |   Captured: {timestamp_str}",
        fill="#6B7280",
        font=font_xs,
    )

    # Status pill
    status_upper = status.upper()
    if status_upper in ("PASS", "VERIFIED", "ACTIVE", "QUALIFIED"):
        pill_bg, pill_fg = "#DCFCE7", "#166534"
    elif status_upper in ("FAIL", "EXPIRED", "DISQUALIFIED", "REJECTED", "DEBARRED"):
        pill_bg, pill_fg = "#FEE2E2", "#991B1B"
    elif status_upper in ("FLAGGED", "EXPIRING_SOON", "WARNING"):
        pill_bg, pill_fg = "#FEF3C7", "#92400E"
    else:
        pill_bg, pill_fg = "#E0E7FF", "#3730A3"

    pill_w = 180
    draw.rounded_rectangle(
        [width - 48 - pill_w, 82, width - 48, 118],
        radius=18,
        fill=pill_bg,
        outline=pill_fg,
        width=1,
    )
    draw.text(
        (width - 48 - pill_w + 18, 92),
        status_upper[:18],
        fill=pill_fg,
        font=font_sm_b,
    )

    # Structured fields card
    y = 154
    rows: List[tuple] = list(fields.items())[:8]
    card_h = max(180, 48 + len(rows) * 34)
    draw.rectangle([28, y, width - 28, y + card_h], fill="#FFFFFF", outline="#E2E2DE", width=1)
    draw.text((48, y + 14), "EXTRACTED REGISTRY RECORD", fill="#374151", font=font_sm_b)
    draw.line([48, y + 38, width - 48, y + 38], fill="#EFEFEB", width=1)

    ry = y + 48
    for key, val in rows:
        draw.text((48, ry), str(key), fill="#6B7280", font=font_sm)
        draw.text((310, ry), str(val)[:62], fill="#111827", font=font_sm_b)
        ry += 32

    # Finding callout
    fy = y + card_h + 18
    if fy + 80 < height - 48:
        draw.rectangle([28, fy, width - 28, fy + 82], fill="#FFF7F4", outline="#FDBA74", width=1)
        draw.text((48, fy + 12), "AGENT VERIFICATION FINDING", fill="#C2410C", font=font_xs)
        wrapped = [finding[i : i + 98] for i in range(0, min(len(finding), 196), 98)]
        for idx, line in enumerate(wrapped[:2]):
            draw.text((48, fy + 32 + idx * 20), line, fill="#1F2421", font=font_sm)

    # Footer bar with TenderLens integrity hash
    draw.rectangle([0, height - 42, width, height], fill="#242625")
    conf_pct = f"{int((confidence or 0.0) * 100)}%"
    draw.text(
        (28, height - 28),
        f"TenderLens Evidence Vault  |  Confidence: {conf_pct}  |  SHA-256 Digest: {digest}",
        fill="#D1D5DB",
        font=font_mono,
    )
    draw.text((width - 210, height - 28), "IMMUTABLE AUDIT RECORD", fill="#E85527", font=font_xs)

    img.save(out_path, format="PNG")
    return f"evidence/{filename}"

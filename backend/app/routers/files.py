from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from .. import models, oauth2
from ..config import settings
from ..database import get_db

router = APIRouter(prefix="/api/files", tags=["Protected Files"])


def _safe_resolve(rel_path: str) -> Path:
    base = Path(settings.storage_dir).resolve()
    target = (base / rel_path).resolve()
    if not str(target).startswith(str(base)):
        raise HTTPException(status_code=403, detail="Invalid file path")
    if not target.exists() or not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    return target


@router.get("/documents/{doc_id}")
def download_vendor_document(
    doc_id: int,
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    """Authenticated, role & ownership checked download for vendor vault documents."""
    doc = db.query(models.VendorDocument).filter(models.VendorDocument.id == doc_id).first()
    if not doc or not doc.file_path:
        raise HTTPException(status_code=404, detail="Document file not found")

    if current_user.role == "VENDOR":
        vp = (
            db.query(models.VendorProfile)
            .filter(models.VendorProfile.user_id == current_user.id)
            .first()
        )
        if not vp or doc.vendor_id != vp.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to access another vendor's document.",
            )

    abs_path = _safe_resolve(doc.file_path)
    return FileResponse(
        path=str(abs_path),
        media_type=doc.mime_type or "application/octet-stream",
        filename=doc.original_filename or abs_path.name,
    )


@router.get("/evidence/{artifact_id}")
def download_evidence_artifact(
    artifact_id: int,
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    """Authenticated download for verification evidence artifacts (officer or owning vendor)."""
    ev = db.query(models.EvidenceArtifact).filter(models.EvidenceArtifact.id == artifact_id).first()
    if not ev:
        raise HTTPException(status_code=404, detail="Evidence artifact not found")

    if current_user.role == "VENDOR":
        chk = ev.check
        bid = chk.bid if chk else None
        vp = (
            db.query(models.VendorProfile)
            .filter(models.VendorProfile.user_id == current_user.id)
            .first()
        )
        if not bid or not vp or bid.vendor_id != vp.id:
            raise HTTPException(status_code=403, detail="Not authorized to access this evidence.")

    abs_path = _safe_resolve(ev.file_path)
    return FileResponse(path=str(abs_path), filename=abs_path.name)


@router.get("/nits/{tender_id}")
def download_tender_nit(
    tender_id: int,
    current_user: models.User = Depends(oauth2.get_current_user),
    db: Session = Depends(get_db),
):
    tender = db.query(models.Tender).filter(models.Tender.id == tender_id).first()
    if not tender or not tender.nit_file_path:
        raise HTTPException(status_code=404, detail="NIT file not found")
    abs_path = _safe_resolve(tender.nit_file_path)
    return FileResponse(path=str(abs_path), filename=abs_path.name)

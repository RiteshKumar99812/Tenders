"""Standalone daily job to scan document expiries and dispatch deduplicated in-app + email alerts."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.database import SessionLocal
from app.services.notification_service import scan_document_expiries


def main():
    db = SessionLocal()
    try:
        result = scan_document_expiries(db)
        print(f"Expiry alert scan completed: {result}")
    finally:
        db.close()


if __name__ == "__main__":
    main()

"""CLI tool to create a GOVT_OFFICER account securely (no public officer registration)."""
import argparse
import getpass
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app import models, utils
from app.database import SessionLocal


def main():
    parser = argparse.ArgumentParser(description="Create a TenderLens GOVT_OFFICER account")
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", required=True)
    parser.add_argument("--department", required=True)
    parser.add_argument("--officer-id", required=True)
    parser.add_argument("--phone", default=None)
    args = parser.parse_args()

    password = os.environ.get("OFFICER_PASSWORD") or getpass.getpass("Officer password (min 8 chars): ")
    if len(password) < 8:
        print("Error: password must be at least 8 characters.", file=sys.stderr)
        sys.exit(1)

    db = SessionLocal()
    try:
        email = args.email.strip().lower()
        if db.query(models.User).filter(models.User.email == email).first():
            print(f"Error: user with email {email} already exists.", file=sys.stderr)
            sys.exit(1)
        user = models.User(
            email=email,
            password=utils.Hash(password),
            full_name=args.name,
            phone_number=args.phone,
            role="GOVT_OFFICER",
            department=args.department,
            officer_id=args.officer_id,
            email_verified=True,
        )
        db.add(user)
        db.commit()
        print(f"Created GOVT_OFFICER #{user.id}: {user.email} ({user.department})")
    finally:
        db.close()


if __name__ == "__main__":
    main()

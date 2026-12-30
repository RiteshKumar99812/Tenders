import logging
import smtplib
from email.message import EmailMessage
from typing import Tuple
from ..config import settings

logger = logging.getLogger("tenderlens.email")


def send_email(to_email: str, subject: str, body_text: str, *, log_body_on_local: bool = False) -> Tuple[bool, str]:
    """
    Sends an email via SMTP when configured.
    Never logs OTPs or reset codes outside ENV=local.
    Returns (sent_ok, detail_message).
    """
    if settings.smtp_host and settings.smtp_user and settings.smtp_password:
        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = settings.email_from
            msg["To"] = to_email
            msg.set_content(body_text)

            with smtplib.SMTP(settings.smtp_host, settings.smtp_port, timeout=15) as server:
                if settings.smtp_use_tls:
                    server.starttls()
                server.login(settings.smtp_user, settings.smtp_password)
                server.send_message(msg)
            return True, "sent_smtp"
        except Exception as exc:
            logger.error("SMTP delivery failed to %s: %s", to_email, type(exc).__name__)
            return False, f"smtp_error:{type(exc).__name__}"

    if settings.is_local and log_body_on_local:
        logger.warning("[LOCAL DEV EMAIL] To=%s | Subject=%s\n%s", to_email, subject, body_text)
        return True, "logged_local_dev"

    # Never log sensitive body outside local dev
    logger.warning("Email not sent (SMTP not configured): To=%s | Subject=%s", to_email, subject)
    return False, "smtp_not_configured"

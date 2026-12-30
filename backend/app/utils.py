from passlib.context import CryptContext

# Follows Sociall repository password hashing convention (bcrypt via passlib)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def Hash(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)

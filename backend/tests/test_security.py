from app.core.security import hash_password, verify_password


def test_password_hash_is_not_plain_text() -> None:
    password = "Motorix-Example-Password-2026!"
    hashed = hash_password(password)

    assert hashed != password
    assert verify_password(password, hashed)
    assert not verify_password("wrong-password", hashed)

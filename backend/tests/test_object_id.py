import pytest
from fastapi import HTTPException

from app.core.object_id import parse_object_id


def test_parse_valid_object_id() -> None:
    value = "507f1f77bcf86cd799439011"
    assert str(parse_object_id(value)) == value


def test_reject_invalid_object_id() -> None:
    with pytest.raises(HTTPException) as error:
        parse_object_id("not-an-object-id")
    assert error.value.status_code == 400

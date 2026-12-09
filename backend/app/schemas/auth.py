import re
import uuid

from pydantic import BaseModel, ConfigDict, EmailStr, Field, computed_field, field_validator

_EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)

    @field_validator("name")
    @classmethod
    def _name(cls, value: str) -> str:
        value = " ".join(value.split())
        if not value:
            raise ValueError("Name must not be empty")
        return value

    @field_validator("email")
    @classmethod
    def _lower_email(cls, value: str) -> str:
        return value.lower()


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)

    @field_validator("email")
    @classmethod
    def _lower_email(cls, value: str) -> str:
        return value.lower()


class ProfileUpdate(BaseModel):
    """What a person tells us when joining through a link. Everything is optional so the name can be set alone."""

    name: str | None = Field(default=None, min_length=1, max_length=100)
    email: str | None = Field(default=None, max_length=254)
    phone: str | None = Field(default=None, max_length=30)

    @field_validator("name")
    @classmethod
    def _clean(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = " ".join(value.split())
        if not value:
            raise ValueError("Name must not be empty")
        return value

    @field_validator("email")
    @classmethod
    def _email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip().lower()
        if not _EMAIL.match(value):
            raise ValueError("Enter a valid email address")
        return value

    @field_validator("phone")
    @classmethod
    def _phone(cls, value: str | None) -> str | None:
        if value is None:
            return None
        digits = re.sub(r"[\s\-().]", "", value)
        if not re.fullmatch(r"\d{10}", digits):
            raise ValueError("Enter a 10-digit phone number")
        return digits


class OtpVerify(BaseModel):
    code: str = Field(min_length=1, max_length=10)


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    name: str
    contact_email: str | None = None
    phone: str | None = None
    phone_verified_at: object | None = Field(default=None, exclude=True)
    password_hash: str = Field(default="", exclude=True)

    @computed_field  # type: ignore[prop-decorator]
    @property
    def is_guest(self) -> bool:
        """True for people who joined through a link; organizers have an account (email + password)."""
        return self.password_hash == "!"

    @computed_field  # type: ignore[prop-decorator]
    @property
    def phone_verified(self) -> bool:
        return self.phone_verified_at is not None

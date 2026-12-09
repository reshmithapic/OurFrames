import uuid

from pydantic import BaseModel, Field, field_validator


def _clean_name(value: str) -> str:
    value = " ".join(value.split())
    if not value:
        raise ValueError("Name must not be empty")
    return value


class FolderCreate(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    parent_id: uuid.UUID | None = None

    _clean = field_validator("name")(_clean_name)


class FolderRename(BaseModel):
    name: str = Field(min_length=1, max_length=100)

    _clean = field_validator("name")(_clean_name)


class FolderOut(BaseModel):
    id: uuid.UUID
    parent_id: uuid.UUID | None
    name: str
    photo_count: int
    has_banner: bool


class FolderList(BaseModel):
    folders: list[FolderOut]
    root_photo_count: int

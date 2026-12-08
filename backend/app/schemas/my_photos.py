from typing import Literal

from pydantic import BaseModel

from app.schemas.photo import PhotoOut


class MyPhotoOut(BaseModel):
    photo: PhotoOut
    match_status: Literal["confirmed", "uncertain"]


class MyPhotoPage(BaseModel):
    items: list[MyPhotoOut]
    total: int
    limit: int
    offset: int
    counts: dict[str, int]  # {"confirmed": n, "uncertain": n}


class DecisionIn(BaseModel):
    decision: Literal["confirm", "reject"]

import uuid
from datetime import datetime

from pydantic import Field

from app.schemas.common import CleanInput, ORMModel


class ResumeRead(ORMModel):
    """Never includes the file bytes. The PDF is only available via the download endpoint."""

    id: uuid.UUID
    title: str
    original_filename: str
    file_size_bytes: int
    page_count: int
    is_default: bool
    created_at: datetime
    text_length: int = 0  # 0 -> probably a scanned (image-only) PDF


class ResumeDetail(ResumeRead):
    extracted_text: str


class ResumeUpdate(CleanInput):
    title: str = Field(min_length=1, max_length=200)

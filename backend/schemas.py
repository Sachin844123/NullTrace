"""Only previously assessed, human-provided records are accepted."""
import re
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", strict=True, allow_inf_nan=False)

    @field_validator("*", mode="before")
    @classmethod
    def clean(cls, value, info):
        if isinstance(value, str):
            if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ud800-\udfff]", value):
                raise ValueError("Unsupported characters")
            if info.field_name not in ("password", "current"):
                return value.strip()
        return value


Label = Annotated[str, Field(min_length=1, max_length=100, pattern=r"^[^\r\n\t]+$")]
Password = Annotated[str, Field(min_length=12, max_length=128)]
Summary = Annotated[str, Field(max_length=4000)]


class Credentials(Input):
    email: str = Field(max_length=254, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: Password

    @field_validator("email")
    @classmethod
    def normalize(cls, email):
        return email.casefold()


class Registration(Credentials):
    name: Label
    workspace: Label


class Member(Credentials):
    name: Label
    role: Literal["editor", "viewer"]


class PasswordChange(Input):
    current: Password
    password: Password


class RecordInput(Input):
    @field_validator("*")
    @classmethod
    def mask_common_credentials(cls, value):
        if not isinstance(value, str):
            return value
        return re.sub(
            r"""(?i)(\bbearer\s+|(?:password|token|api[_-]?key|secret)["']?\s*[:=]\s*["']?)[^\s"',;]+""",
            r"\1[redacted]",
            value,
        )


class NewRepository(RecordInput):
    name: Label
    language: str = Field(default="", max_length=80)
    description: Summary = ""


class ImportedFinding(RecordInput):
    title: str = Field(min_length=1, max_length=200)
    description: Summary = ""
    severity: Literal["Critical", "High", "Medium", "Low", "Info"]
    confidence: int = Field(ge=0, le=100)
    cwe: str = Field(default="", max_length=50)
    owasp: str = Field(default="", max_length=150)
    cvss: float | None = Field(default=None, ge=0, le=10)
    file: str = Field(min_length=1, max_length=512, pattern=r"^[^\r\n\t]+$")
    line: int = Field(ge=1, le=2_147_483_647)
    evidence: str = Field(min_length=1, max_length=4000)
    engine: Label
    recommendation: Summary = ""


class Import(RecordInput):
    repository_id: Label
    revision: str = Field(min_length=1, max_length=128)
    scope: Summary = ""
    methodology: Summary = ""
    findings: list[ImportedFinding] = Field(max_length=100)


class Update(RecordInput):
    status: Literal["Open", "Confirmed", "Under review", "Fixed",
                    "False positive", "Accepted risk"] | None = None
    note: str = Field(default="", max_length=1000)
    remediation: str | None = Field(default=None, max_length=8000)
    approve: bool = False
    version: int | None = Field(default=None, ge=1)

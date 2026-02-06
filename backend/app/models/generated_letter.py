from sqlalchemy import Column, Integer, String, DateTime, JSON, LargeBinary
from sqlalchemy.sql import func

from app.core.database import Base


class GeneratedLetter(Base):
    """
    Generated Letter model - stores generated letter PDFs with employee linkage.

    Each record represents a single letter generated for a specific employee.
    The PDF is stored as binary data (snapshot at generation time).

    Status flow:
    - not_issued: Letter generated and saved, but not yet issued to employee
    - issued: Letter has been issued (final, cannot edit)

    Note: No foreign key to letter_templates due to multi-tenant schema isolation.
    The template_id is stored for reference but not enforced by database constraint.
    """
    __tablename__ = "generated_letters"

    id = Column(Integer, primary_key=True, index=True)

    # Template reference (no FK due to multi-tenant schema isolation)
    template_id = Column(Integer, nullable=True)  # References letter_templates.id
    template_name = Column(String(255), nullable=False)  # Snapshot of template name

    # Employee information (from data source at generation time)
    employee_id = Column(String(100), nullable=False, index=True)  # e.g., "E001"
    employee_name = Column(String(255), nullable=False)  # Snapshot at generation time

    # Field values snapshot (all fields used in generation)
    # Format: {"emp_name": "John Smith", "dept_name": "Finance", "new_salary": "$85,000", ...}
    field_values = Column(JSON, default={})

    # PDF binary content
    pdf_data = Column(LargeBinary, nullable=True)
    pdf_filename = Column(String(255), nullable=True)  # e.g., "promotion_E001_20240115.pdf"

    # Status
    status = Column(String(20), default="not_issued")  # "not_issued" or "issued"

    # Timestamps
    generated_at = Column(DateTime(timezone=True), server_default=func.now())
    issued_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    def to_dict(self, include_pdf=False):
        result = {
            "id": self.id,
            "template_id": self.template_id,
            "template_name": self.template_name,
            "employee_id": self.employee_id,
            "employee_name": self.employee_name,
            "field_values": self.field_values or {},
            "pdf_filename": self.pdf_filename,
            "status": self.status,
            "generated_at": self.generated_at.isoformat() if self.generated_at else None,
            "issued_at": self.issued_at.isoformat() if self.issued_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if include_pdf and self.pdf_data:
            import base64
            result["pdf_data"] = base64.b64encode(self.pdf_data).decode("utf-8")
        return result

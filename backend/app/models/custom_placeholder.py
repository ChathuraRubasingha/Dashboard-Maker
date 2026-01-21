"""Custom Placeholder model for reusable placeholders across letter templates."""
from sqlalchemy import Column, Integer, String, DateTime, Text, Boolean
from sqlalchemy.sql import func
from app.core.database import Base


class CustomPlaceholder(Base):
    """
    Store custom placeholders that can be reused across letter templates.
    These are manual placeholders (not database-driven) that users define once
    and can use in multiple templates.
    """
    __tablename__ = "custom_placeholders"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), unique=True, nullable=False, index=True)  # e.g., "current_date", "signatory_name"
    display_name = Column(String(255), nullable=True)  # Human-readable name
    description = Column(Text, nullable=True)  # Optional description/help text
    scope = Column(String(20), default="global")  # "global" or "per_employee"
    input_type = Column(String(20), default="text")  # "text", "date", "textarea"
    default_value = Column(Text, nullable=True)  # Optional default value
    is_active = Column(Boolean, default=True)  # Soft delete support
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "display_name": self.display_name or self.name.replace("_", " ").title(),
            "description": self.description,
            "scope": self.scope,
            "input_type": self.input_type,
            "default_value": self.default_value,
            "is_active": self.is_active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

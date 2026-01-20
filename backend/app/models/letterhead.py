from sqlalchemy import Column, Integer, String, Text, DateTime, Boolean
from sqlalchemy.sql import func
from app.core.database import Base


class Letterhead(Base):
    """Model for storing reusable letterhead images"""
    __tablename__ = "letterheads"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    # Image stored as base64
    image_data = Column(Text, nullable=False)

    # Thumbnail for faster loading in picker (smaller base64)
    thumbnail_data = Column(Text, nullable=True)

    # Image dimensions
    width = Column(Integer, nullable=True)
    height = Column(Integer, nullable=True)

    # Metadata
    is_default = Column(Boolean, default=False)
    is_archived = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "image_data": self.image_data,
            "thumbnail_data": self.thumbnail_data,
            "width": self.width,
            "height": self.height,
            "is_default": self.is_default,
            "is_archived": self.is_archived,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

    def to_summary_dict(self):
        """Return summary without full image data for list views"""
        return {
            "id": self.id,
            "name": self.name,
            "description": self.description,
            "thumbnail_data": self.thumbnail_data,
            "width": self.width,
            "height": self.height,
            "is_default": self.is_default,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }

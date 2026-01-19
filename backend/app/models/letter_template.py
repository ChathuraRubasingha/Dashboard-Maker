from sqlalchemy import Column, Integer, String, Boolean, DateTime, Text, JSON
from sqlalchemy.sql import func

from app.core.database import Base


class LetterTemplate(Base):
    """
    Letter Template model - stores letter templates with placeholders.
    Supports database-driven placeholders (mapped to table columns) and
    manual placeholders (entered during generation).
    """
    __tablename__ = "letter_templates"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    # Letter content with placeholders like @{column_name}
    # Legacy format - single text content
    content = Column(Text, nullable=False, default="")

    # New block-based content structure
    # Format: [
    #   {"id": "uuid", "type": "text", "order": 0, "config": {...}, "canvasPosition": {...}},
    #   {"id": "uuid", "type": "image", "order": 1, "config": {...}},
    #   {"id": "uuid", "type": "divider", "order": 2, "config": {...}}
    # ]
    blocks = Column(JSON, default=[])

    # Text styling (fontSize, fontFamily, color, alignment, etc.)
    # Format: {
    #   fontSize: 14,
    #   fontFamily: "Arial",
    #   fontWeight: "normal",
    #   fontStyle: "normal",
    #   color: "#000000",
    #   textAlign: "left",
    #   lineHeight: 1.6,
    #   letterSpacing: 0
    # }
    style = Column(JSON, default={})

    # Data source configuration (Metabase database and table)
    database_id = Column(Integer, nullable=True)  # Metabase database ID
    table_id = Column(Integer, nullable=True)     # Metabase table ID
    table_name = Column(String(255), nullable=True)  # Table name for display

    # Visualization-based data source (for multi-table JOINs)
    # When data_source_type='visualization', use visualization_id instead of table_id
    data_source_type = Column(String(20), default='table')  # 'table' or 'visualization'
    visualization_id = Column(Integer, nullable=True)  # Reference to visualizations table

    # Placeholders detected in content
    # Format: [
    #   {"name": "emp_name", "type": "database", "column": "name"},
    #   {"name": "joining_date", "type": "manual", "scope": "global"},
    #   {"name": "custom_note", "type": "manual", "scope": "per_employee"}
    # ]
    # Types: "database" (auto-filled from query), "manual" (user enters during generation)
    # Scopes for manual: "global" (same for all), "per_employee" (different per employee)
    placeholders = Column(JSON, default=[])

    # Page settings for PDF generation
    # Format: {
    #   size: "A4",
    #   orientation: "portrait",
    #   margins: {top: 40, right: 40, bottom: 40, left: 40}
    # }
    page_settings = Column(JSON, default={
        "size": "A4",
        "orientation": "portrait",
        "margins": {"top": 40, "right": 40, "bottom": 40, "left": 40}
    })

    # Header/Footer settings for letterhead
    # Format: {
    #   headerImage: "base64...",
    #   headerHeight: 100,
    #   headerEnabled: true,
    #   footerImage: "base64...",
    #   footerHeight: 80,
    #   footerEnabled: true,
    #   showHeaderOnFirstPageOnly: false,
    #   showFooterOnFirstPageOnly: false
    # }
    header_footer = Column(JSON, default=None, nullable=True)

    # Metadata
    is_archived = Column(Boolean, default=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

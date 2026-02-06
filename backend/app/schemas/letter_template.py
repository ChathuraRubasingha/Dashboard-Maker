from pydantic import BaseModel, Field
from typing import Optional, List, Any, Dict
from datetime import datetime
from enum import Enum


class PlaceholderType(str, Enum):
    """Type of placeholder."""
    DATABASE = "database"  # Auto-filled from database query
    MANUAL = "manual"      # User enters during generation


class PlaceholderScope(str, Enum):
    """Scope for manual placeholders."""
    GLOBAL = "global"           # Same value for all letters
    PER_EMPLOYEE = "per_employee"  # Different value per employee


# Style structures (matching TextBlock frontend styles)
class TextStyle(BaseModel):
    """Text styling for the letter."""
    fontSize: Optional[int] = 14
    fontFamily: Optional[str] = "Arial"
    fontWeight: Optional[str] = "normal"  # normal, bold, 100-900
    fontStyle: Optional[str] = "normal"   # normal, italic
    textDecoration: Optional[str] = "none"  # none, underline, line-through
    textAlign: Optional[str] = "left"     # left, center, right, justify
    color: Optional[str] = "#000000"
    backgroundColor: Optional[str] = "transparent"
    lineHeight: Optional[float] = 1.6
    letterSpacing: Optional[int] = 0


class PageMargins(BaseModel):
    """Page margins for PDF."""
    top: int = 40
    right: int = 40
    bottom: int = 40
    left: int = 40


class PageSettings(BaseModel):
    """Page settings for PDF generation."""
    size: str = "A4"  # A4, Letter, Legal
    orientation: str = "portrait"  # portrait, landscape
    margins: PageMargins = Field(default_factory=PageMargins)


class HeaderFooterSettings(BaseModel):
    """Letterhead background image settings."""
    # New single background image format
    backgroundImage: Optional[str] = None  # Base64 encoded image or URL - full page background
    enabled: bool = False
    opacity: int = 100  # 0-100, allows content to be visible over the background
    # Content offset - extra space from top where content starts (to avoid overlapping letterhead header)
    contentTopOffset: int = 0  # Extra pixels to push content down from top margin
    # Legacy separate header/footer format (for backward compatibility)
    headerImage: Optional[str] = None  # Base64 encoded image or URL
    headerHeight: int = 100  # Height in pixels
    headerEnabled: bool = False
    footerImage: Optional[str] = None
    footerHeight: int = 80
    footerEnabled: bool = False
    showHeaderOnFirstPageOnly: bool = False
    showFooterOnFirstPageOnly: bool = False


# Block structures (matching frontend LetterBlock types)
class CanvasPosition(BaseModel):
    """Position for canvas mode blocks."""
    x: float = 50
    y: float = 100
    width: float = 400
    height: float = 200
    rotation: float = 0
    zIndex: int = 1


class LetterBlock(BaseModel):
    """A block in the letter (text, divider, or image)."""
    id: str
    type: str  # "text", "divider", "image"
    order: int
    config: Dict[str, Any]  # TextBlockConfig, DividerBlockConfig, or ImageBlockConfig
    canvasPosition: Optional[CanvasPosition] = None


class PlaceholderInputType(str, Enum):
    """Input type for manual placeholders (UI hint)."""
    TEXT = "text"
    DATE = "date"
    TEXTAREA = "textarea"


class Placeholder(BaseModel):
    """A placeholder in the letter content."""
    name: str  # e.g., "emp_name", "joining_date"
    type: PlaceholderType = PlaceholderType.DATABASE
    column: Optional[str] = None  # For database type: actual column name
    scope: Optional[PlaceholderScope] = None  # For manual type: global or per_employee
    inputType: Optional[PlaceholderInputType] = None  # For manual type: UI input type hint


# Request/Response schemas

class DataSourceType(str, Enum):
    """Type of data source for letter template."""
    TABLE = "table"              # Single table (original behavior)
    VISUALIZATION = "visualization"  # Visualization with JOINs


class LetterTemplateCreate(BaseModel):
    """Schema for creating a new letter template."""
    name: str = Field(..., min_length=1, max_length=255)
    description: Optional[str] = None
    content: str = ""
    blocks: Optional[List[LetterBlock]] = None  # New block-based content
    style: Optional[TextStyle] = None
    database_id: Optional[int] = None
    table_id: Optional[int] = None
    table_name: Optional[str] = None
    # Visualization-based data source
    data_source_type: Optional[DataSourceType] = DataSourceType.TABLE
    visualization_id: Optional[int] = None
    placeholders: Optional[List[Placeholder]] = None
    page_settings: Optional[PageSettings] = None
    header_footer: Optional[HeaderFooterSettings] = None


class LetterTemplateUpdate(BaseModel):
    """Schema for updating a letter template."""
    name: Optional[str] = Field(None, min_length=1, max_length=255)
    description: Optional[str] = None
    content: Optional[str] = None
    blocks: Optional[List[LetterBlock]] = None  # New block-based content
    style: Optional[TextStyle] = None
    database_id: Optional[int] = None
    table_id: Optional[int] = None
    table_name: Optional[str] = None
    # Visualization-based data source
    data_source_type: Optional[DataSourceType] = None
    visualization_id: Optional[int] = None
    placeholders: Optional[List[Placeholder]] = None
    page_settings: Optional[PageSettings] = None
    header_footer: Optional[HeaderFooterSettings] = None
    is_archived: Optional[bool] = None


class LetterTemplateResponse(BaseModel):
    """Schema for letter template response."""
    id: int
    name: str
    description: Optional[str]
    content: str
    blocks: Optional[List[Dict[str, Any]]] = None  # New block-based content
    style: Dict[str, Any]
    database_id: Optional[int]
    table_id: Optional[int]
    table_name: Optional[str]
    # Visualization-based data source
    data_source_type: Optional[str] = "table"
    visualization_id: Optional[int] = None
    placeholders: List[Dict[str, Any]]
    page_settings: Dict[str, Any]
    header_footer: Optional[Dict[str, Any]] = None
    is_archived: bool
    created_at: datetime
    updated_at: Optional[datetime]

    class Config:
        from_attributes = True


class LetterTemplateListResponse(BaseModel):
    """Schema for letter template list response (lightweight)."""
    id: int
    name: str
    description: Optional[str]
    table_name: Optional[str]
    placeholder_count: int = 0  # Number of placeholders
    is_archived: bool
    created_at: datetime
    updated_at: Optional[datetime]

    class Config:
        from_attributes = True


# Letter Generation schemas

class ManualPlaceholderValue(BaseModel):
    """Value for a manual placeholder."""
    placeholder_name: str
    value: str


class PerEmployeeValues(BaseModel):
    """Per-employee values for manual placeholders."""
    employee_id: str  # The ID used to identify the employee
    values: List[ManualPlaceholderValue]


class LetterGenerateRequest(BaseModel):
    """Request to generate letters."""
    template_id: int
    mode: str = "single"  # "single" or "bulk"

    # For single mode: one employee ID
    employee_id: Optional[str] = None

    # For bulk mode: list of employee IDs
    employee_ids: Optional[List[str]] = None

    # Column to use as employee identifier (e.g., "emp_id", "id")
    id_column: str = "id"

    # Global manual placeholder values (same for all letters)
    global_values: Optional[List[ManualPlaceholderValue]] = None

    # Per-employee manual placeholder values (different per employee)
    per_employee_values: Optional[List[PerEmployeeValues]] = None

    # Save to generated_letters database table
    save_to_db: bool = False
    status: Optional[str] = "not_issued"  # "not_issued" or "issued"


class LetterGenerateResponse(BaseModel):
    """Response after generating letters."""
    success: bool
    message: str
    job_id: Optional[str] = None  # For async bulk generation
    download_url: Optional[str] = None  # Direct download for single/small batch
    letter_count: int = 0


class LetterPreviewRequest(BaseModel):
    """Request for letter preview with sample data."""
    template_id: int
    sample_employee_id: Optional[str] = None
    id_column: str = "id"
    manual_values: Optional[List[ManualPlaceholderValue]] = None


class LetterPreviewResponse(BaseModel):
    """Response with letter preview."""
    content: str  # Letter content with placeholders replaced
    employee_data: Optional[Dict[str, Any]] = None  # Sample employee data used


class LetterPdfPreviewRequest(BaseModel):
    """Request for PDF preview generation."""
    template_id: int
    employee_id: str  # The ID of the employee/record to preview
    id_column: str = "id"
    global_values: Optional[List[ManualPlaceholderValue]] = None
    per_employee_values: Optional[List[ManualPlaceholderValue]] = None  # Values specific to this employee


class LetterPdfPreviewResponse(BaseModel):
    """Response with PDF preview as base64."""
    success: bool
    pdf_base64: Optional[str] = None  # Base64 encoded PDF data
    image_base64: Optional[str] = None  # Base64 encoded PNG image for clean preview
    filename: str = "preview.pdf"
    error: Optional[str] = None
    employee_data: Optional[Dict[str, Any]] = None  # The data used for the preview


class TableColumnInfo(BaseModel):
    """Information about a table column."""
    name: str
    display_name: str
    type: str  # text, integer, float, date, etc.


class TableColumnsResponse(BaseModel):
    """Response with available table columns."""
    database_id: int
    table_id: int
    table_name: str
    columns: List[TableColumnInfo]


class VisualizationColumnsResponse(BaseModel):
    """Response with available visualization columns (from query result)."""
    visualization_id: int
    visualization_name: str
    columns: List[TableColumnInfo]
